import { textVersion } from "@folio/core";
import {
  normalizeSearchText,
  makeSearchSnippet,
  normalizeSearchQuery,
  searchTextRanges,
  type ReaderBook,
  type ReaderSection,
  type SearchTextRange,
} from "@folio/reader-core";
import type { BinaryStore } from "@folio/storage-opfs";
import { readDerived, writeDerived } from "../content/derivedCache";
import type { ContentSearchHit, SectionContent } from "../content/readerContent";

type Read = (section: ReaderSection, signal?: AbortSignal) => Promise<SectionContent>;
type Row = { id: string; text: string; normalized: string };
interface Block {
  rows: Row[];
  cost: number;
  dirty: boolean;
  loading?: Promise<void>;
  writing?: Promise<void>;
  pending?: { signal: AbortSignal | undefined; value: Promise<void> } | undefined;
}
interface Cursor {
  bookId: string;
  query: string;
  hits: ContentSearchHit[];
  next: number;
  skipped: number;
}
interface Index {
  blockSize: number;
  blocks: Map<number, symbol>;
  warm: number;
  cursor?: Cursor;
}

// The LRU must not hold references to a publication, its File, or its PDF.js handle.
const indexes = new WeakMap<ReaderBook["sections"], Index>();
const cache = new Map<symbol, Block>();
// EPUB chapter bodies vary by orders of magnitude. Use the persisted lengths
// to limit the usual block to roughly 1 MiB of source + normalized text.
function chunkSize(book: ReaderBook) {
  if (book.source.format !== "epub") return 64;
  let largest = 1;
  for (const section of book.sections)
    largest = Math.max(largest, section.contentInfo?.textLength ?? 0);
  return Math.max(1, Math.min(64, Math.floor((256 * 1024) / largest)));
}
const locale = new Intl.Collator().resolvedOptions().locale;
const budget = 12 * 1024 * 1024;
let used = 0;
function evict(key: symbol) {
  const block = cache.get(key);
  if (block) used -= block.cost;
  cache.delete(key);
}
function retain(key: symbol, block: Block) {
  evict(key);
  block.cost = block.rows.reduce(
    (sum, row) => sum + (row.id.length + row.text.length + row.normalized.length) * 2 + 96,
    0,
  );
  if (block.cost > budget) return;
  while (cache.size >= 128 || used + block.cost > budget) evict(cache.keys().next().value!);
  cache.set(key, block);
  used += block.cost;
}
export function releaseTextIndex(book: ReaderBook) {
  const index = indexes.get(book.sections);
  if (!index) return;
  for (const key of index.blocks.values()) evict(key);
  indexes.delete(book.sections);
}
function indexFor(book: ReaderBook) {
  let index = indexes.get(book.sections);
  if (!index) {
    index = { blockSize: chunkSize(book), blocks: new Map(), warm: 0 };
    indexes.set(book.sections, index);
  }
  return index;
}

function restore(bytes: Uint8Array, book: ReaderBook, first: number, blockSize: number): Row[] {
  try {
    const rows: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (
      Array.isArray(rows) &&
      rows.length <= blockSize &&
      rows.every(
        (row, i) =>
          row &&
          typeof row.id === "string" &&
          row.id === book.sections[first + i]?.id &&
          typeof row.text === "string" &&
          typeof row.normalized === "string",
      )
    )
      return rows;
  } catch {
    // Invalid derived data is a cache miss, never a publication failure.
  }
  return [];
}

async function extract(section: ReaderSection, read: Read, signal?: AbortSignal): Promise<Row> {
  const content = await read(section, signal);
  try {
    signal?.throwIfAborted();
    const { text } = content;
    return { id: section.id, text, normalized: normalizeSearchText(text) };
  } finally {
    content.dispose?.();
  }
}

// Only extend a contiguous prefix. A scarce match may be hundreds of PDF.js
// messages away: overlap a few page reads, but always publish in document order.
// An error beyond the requested page is retried only if the search reaches it.
async function extend(
  block: Block,
  sections: readonly ReaderSection[],
  read: Read,
  signal?: AbortSignal,
) {
  const pending = block.pending;
  if (pending) {
    try {
      return await pending.value;
    } catch (reason) {
      if (!pending.signal?.aborted) throw reason;
      signal?.throwIfAborted();
      return extend(block, sections, read, signal);
    }
  }
  const value = Promise.allSettled(sections.map((section) => extract(section, read, signal))).then(
    (results) => {
      signal?.throwIfAborted();
      for (const [offset, result] of results.entries()) {
        if (result.status === "rejected") {
          if (!offset) throw result.reason;
          break;
        }
        block.rows.push(result.value);
        block.dirty = true;
      }
    },
  );
  block.pending = { value, signal };
  try {
    await value;
  } finally {
    if (block.pending?.value === value) block.pending = undefined;
  }
}

// A partially searched block is itself reusable. A query hitting its limit
// after the first page never has to extract the other 63 pages to fill it.
async function visitBlock(
  book: ReaderBook,
  index: Index,
  store: BinaryStore | undefined,
  first: number,
  read: Read,
  signal: AbortSignal | undefined,
  visit: (row: Row, i: number) => boolean,
  mode: "idle" | "scan" | "lookup",
) {
  signal?.throwIfAborted();
  const { blockSize } = index;
  const key = index.blocks.get(first) ?? Symbol();
  index.blocks.set(first, key);
  const hash = book.source.ref?.hash;
  const path = `text-v1-${locale}-${book.source.format}-${blockSize}-${book.sections.length}-${first}`;
  let block = cache.get(key);
  if (!block) {
    const fresh: Block = { rows: [], cost: 0, dirty: false };
    if (store && hash)
      fresh.loading = readDerived(store, hash, path).then((data) => {
        if (data) fresh.rows = restore(data, book, first, blockSize);
      });
    block = fresh;
    retain(key, block);
  }
  await block.loading;
  signal?.throwIfAborted();
  const end = Math.min(first + blockSize, book.sections.length);
  try {
    for (let i = first; i < end; i++) {
      signal?.throwIfAborted();
      if (!block.rows[i - first]) {
        const stop = Math.min(end, i + (mode === "scan" ? 4 : 1));
        await extend(block, book.sections.slice(i, stop), read, signal);
        signal?.throwIfAborted();
      }
      if (!visit(block.rows[i - first]!, i)) break;
    }
  } finally {
    if (indexes.get(book.sections) === index) {
      retain(key, block);
      // Avoid rewriting the same growing block after every short idle slice.
      const ready = mode !== "idle" || block.rows.length === end - first;
      if (store && hash && ready && block.dirty && block.cost <= budget && !signal?.aborted) {
        block.dirty = false;
        const bytes = new TextEncoder().encode(JSON.stringify(block.rows));
        block.writing = Promise.resolve(block.writing).then(() =>
          writeDerived(store, hash, path, bytes),
        );
        if (mode === "idle") await block.writing;
      }
    }
  }
  return block;
}

export function canIndexText(book: ReaderBook) {
  return (
    !book.preserveSectionSnapshot && (book.source.format === "pdf" || book.source.format === "epub")
  );
}

// Warm just a handful of rows per idle slice. Defer to an explicit search,
// which may stop at its hit limit or be invoked before the first idle period.
export async function warmTextIndex(
  book: ReaderBook,
  store: BinaryStore,
  signal: AbortSignal,
  read: Read,
) {
  const index = indexFor(book);
  const { blockSize } = index;
  const start = performance.now();
  const limit = Math.min(index.warm + 8, book.sections.length);
  if (index.warm >= book.sections.length) return false;
  const first = Math.floor(index.warm / blockSize) * blockSize;
  await visitBlock(
    book,
    index,
    store,
    first,
    read,
    signal,
    (_row, i) => {
      if (i < index.warm) return true;
      index.warm = i + 1;
      return index.warm < limit && performance.now() - start < 12;
    },
    "idle",
  );
  return index.warm < book.sections.length;
}

export function occurrence(
  book: ReaderBook,
  section: ReaderSection,
  text: string,
  range: SearchTextRange,
  version: string,
): ContentSearchHit {
  const excerptStart = Math.max(0, range.start - 80);
  return {
    bookId: book.id,
    sectionId: section.id,
    label: section.label,
    score: 1,
    matchStart: range.start,
    matchLength: range.length,
    ...makeSearchSnippet(text, range.start, range.length),
    excerpt: text.slice(excerptStart, range.start + range.length + 80),
    excerptStart,
    version,
  };
}

export async function searchDeferredText(
  book: ReaderBook,
  query: string,
  signal: AbortSignal | undefined,
  limit: number,
  store: BinaryStore | undefined,
  read: Read,
) {
  if (limit <= 0) return [];
  const needle = normalizeSearchQuery(query);
  const index = indexFor(book);
  const { blockSize } = index;
  const old = index.cursor;
  const cursor: Cursor =
    old?.query === needle && old.bookId === book.id
      ? { ...old, hits: old.hits.slice(0, limit) }
      : { bookId: book.id, query: needle, hits: [], next: 0, skipped: 0 };
  const { hits } = cursor;
  if (hits.length >= limit) return hits;
  let lastYield = performance.now();
  let writing: Promise<void> | undefined;
  while (cursor.next < book.sections.length && hits.length < limit) {
    const first = Math.floor(cursor.next / blockSize) * blockSize;
    const scan =
      book.source.format === "pdf" &&
      first > 0 &&
      hits.length * 4 < first &&
      limit - hits.length >= 4;
    const block = await visitBlock(
      book,
      index,
      store,
      first,
      read,
      signal,
      (row, i) => {
        if (i < cursor.next) return true;
        if (row.normalized.includes(needle)) {
          const remaining = limit - hits.length;
          const ranges = searchTextRanges(row.text, query, cursor.skipped + remaining + 1);
          const version = textVersion(row.text);
          for (const range of ranges.slice(cursor.skipped, cursor.skipped + remaining)) {
            hits.push(occurrence(book, book.sections[i]!, row.text, range, version));
          }
          if (ranges.length > cursor.skipped + remaining) {
            cursor.skipped += remaining;
            return false;
          }
        }
        cursor.skipped = 0;
        cursor.next = i + 1;
        return hits.length < limit;
      },
      scan ? "scan" : "lookup",
    );
    // Reading the following block overlaps the last OPFS write. Keep at
    // most two writes in flight and finish them before reporting results.
    await writing;
    writing = block.writing;
    if (
      performance.now() - lastYield >= 16 &&
      hits.length < limit &&
      cursor.next < book.sections.length
    ) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      lastYield = performance.now();
    }
  }
  await writing;
  signal?.throwIfAborted();
  if (hits.length <= 2048 && (!old || old.query !== needle || hits.length >= old.hits.length))
    index.cursor = { ...cursor, hits: hits.slice() };
  return hits;
}
