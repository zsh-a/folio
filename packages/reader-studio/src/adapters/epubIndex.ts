import type { FileEntry } from "@zip.js/zip.js";
import { sectionReadingWeight, type ReaderSection } from "@folio/reader-core";
import type { BinaryStore } from "@folio/storage-opfs";
import { readDerived, writeDerived } from "../content/derivedCache";
import { normalizeArchivePath, readEpubSection } from "./epubChapter";

export interface EpubIndexSource {
  store: BinaryStore;
  hash: string;
}

interface SpineItem {
  item: { href: string; mediaType: string };
  pageSide: ReaderSection["pageSide"];
}

// Only descriptors cross the persistence boundary. The current package owns
// the spine, TOC, and file handles; rendered markup is never trusted to a cache.
interface Descriptor {
  href: string;
  label: string;
  textLength: number;
  weight: number;
  imageOnly: boolean;
  images: string[];
  ratio?: number;
}

const INDEX = "epub-v1.json";

function validDescriptor(
  raw: unknown,
  spine: SpineItem,
  files: ReadonlyMap<string, FileEntry>,
): raw is Descriptor {
  if (!raw || typeof raw !== "object") return false;
  const row = raw as Partial<Descriptor>;
  return (
    row.href === spine.item.href &&
    typeof row.label === "string" &&
    typeof row.textLength === "number" &&
    Number.isSafeInteger(row.textLength) &&
    row.textLength >= 0 &&
    typeof row.weight === "number" &&
    Number.isFinite(row.weight) &&
    row.weight > 0 &&
    typeof row.imageOnly === "boolean" &&
    (row.ratio === undefined || (Number.isFinite(row.ratio) && row.ratio > 0)) &&
    Array.isArray(row.images) &&
    (!row.imageOnly || (row.images.length > 0 && row.textLength === 0)) &&
    row.images.every((path: unknown) => typeof path === "string" && files.has(path))
  );
}

export async function epubIndexCache(source?: EpubIndexSource) {
  if (!source) return;
  return { ...source, data: await readDerived(source.store, source.hash, INDEX) };
}
type IndexCache = Awaited<ReturnType<typeof epubIndexCache>>;

function decodeIndex(
  cache: IndexCache,
  chapters: readonly SpineItem[],
  files: ReadonlyMap<string, FileEntry>,
): Descriptor[] | undefined {
  if (!cache?.data) return;
  const { data, hash } = cache;
  try {
    const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
    if (
      !value ||
      typeof value !== "object" ||
      !("hash" in value) ||
      value.hash !== hash ||
      !("chapters" in value)
    )
      return;
    const rows = value.chapters;
    if (
      Array.isArray(rows) &&
      rows.length === chapters.length &&
      rows.every((row, i) => validDescriptor(row, chapters[i]!, files))
    )
      return rows;
  } catch {
    // Eviction, interrupted writes or a bad record should not block reopening.
  }
}

type FirstChapter = (section: ReaderSection, image?: FileEntry) => void;

async function describe(
  files: Map<string, FileEntry>,
  { item }: SpineItem,
  order: number,
  signal?: AbortSignal,
  preview?: FirstChapter,
): Promise<Descriptor> {
  const { section, imageOnly, imageEntries } = await readEpubSection(
    files,
    item,
    order,
    false,
    signal,
  );
  if (order === 0 && (section.text.trim() || imageOnly))
    preview?.(section, imageOnly ? imageEntries[0] : undefined);
  return {
    href: item.href,
    label: section.label,
    imageOnly,
    images: imageEntries.map((entry) => normalizeArchivePath(entry.filename)),
    textLength: section.text.length,
    weight: imageOnly ? imageEntries.length * 1000 : sectionReadingWeight(section),
    ...(section.pageAspectRatio === undefined ? {} : { ratio: section.pageAspectRatio }),
  };
}

export async function epubIndex(
  files: Map<string, FileEntry>,
  chapters: readonly SpineItem[],
  cache: IndexCache,
  signal?: AbortSignal,
  preview?: FirstChapter,
) {
  const cached = decodeIndex(cache, chapters, files);
  signal?.throwIfAborted();
  const rows: Descriptor[] = cached ?? [];
  if (!cached) {
    // Multiple small local ZIP reads can overlap. Limit both batch count and the
    // combined decoded size; a long chapter is handled by itself.
    // Give the first chapter the decoder before queuing the remaining spine.
    // Don't flash a preview for short books or create a second ZIP session.
    if (preview && chapters.length >= 256) {
      rows.push(await describe(files, chapters[0]!, 0, signal, preview));
      signal?.throwIfAborted();
    }
    let start = rows.length;
    let yielded = performance.now();
    while (start < chapters.length) {
      let bytes = 0;
      const batch: Promise<Descriptor>[] = [];
      while (start < chapters.length && batch.length < 8) {
        const chapter = chapters[start]!;
        const size = files.get(chapter.item.href)!.uncompressedSize;
        if (batch.length && bytes + size > 512 * 1024) break;
        bytes += size;
        batch.push(describe(files, chapter, start, signal));
        start++;
      }
      rows.push(...(await Promise.all(batch)));
      if (performance.now() - yielded >= 16) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        yielded = performance.now();
      }
      signal?.throwIfAborted();
    }
    if (cache) {
      const bytes = new TextEncoder().encode(JSON.stringify({ hash: cache.hash, chapters: rows }));
      await writeDerived(cache.store, cache.hash, INDEX, bytes);
      signal?.throwIfAborted();
    }
  }
  const sections = rows.map(
    ({ href, label, ratio, images, textLength, weight }, order): ReaderSection => ({
      id: "epub:" + href,
      href,
      order,
      kind: "text",
      label,
      text: "",
      ...(ratio === undefined ? {} : { pageAspectRatio: ratio }),
      ...(images.length === 1 && chapters[order]!.pageSide
        ? { pageSide: chapters[order]!.pageSide }
        : {}),
      contentInfo: { textLength, imageCount: images.length, readingWeight: weight },
    }),
  );
  return { sections, rows, comic: rows.every((row) => row.imageOnly) };
}
