import type { SearchDocument, SearchResult } from "@folio/core";
import type { Command } from "./useCommands";
import type { SearchFilter } from "./filters";

export type CenterRow =
  | { group: string; result: SearchResult }
  | { group: string; command: Command }
  | { group: string; filter: SearchFilter }
  | { group: string; more: { book: string; title: string; count: number; capped: boolean } };

/** The index returns at most this many results for one query. */
export const SEARCH_LIMIT = 200;
/** Hits of one book shown before the rest is folded behind a single row. */
const BOOK_HITS = 3;

/** Reader sections are indexed as `书名 · 正文 起–止`; people look for the book and its chapter. */
export function readerHit(document: SearchDocument) {
  if (document.kind !== "reader-section") return undefined;
  const book = new URL(document.route ?? "/", "https://workspace.invalid").searchParams.get("book");
  if (!book) return undefined;
  return {
    book,
    title: document.subtitle?.replace(/ · 正文 .*$/u, "") || document.title,
    // Files without headings are split into numbered blocks, which mean nothing to the reader.
    chapter: /^段落 \d+$/u.test(document.title) ? "" : document.title,
  };
}

function foldBooks(rows: CenterRow[], expanded: ReadonlySet<string>, capped: boolean): CenterRow[] {
  const books = new Map<string, { title: string; rows: CenterRow[] }>();
  const order: (CenterRow | string)[] = [];
  for (const row of rows) {
    const hit = "result" in row ? readerHit(row.result.document) : undefined;
    if (!hit) {
      order.push(row);
      continue;
    }
    const known = books.get(hit.book);
    if (known) known.rows.push(row);
    else {
      books.set(hit.book, { title: hit.title, rows: [row] });
      order.push(hit.book);
    }
  }
  return order.flatMap((item) => {
    if (typeof item !== "string") return [item];
    const { title, rows } = books.get(item)!;
    // One leftover hit takes the same space as the row that would hide it.
    if (expanded.has(item) || rows.length <= BOOK_HITS + 1) return rows;
    const count = rows.length - BOOK_HITS;
    return [
      ...rows.slice(0, BOOK_HITS),
      { group: rows[0]!.group, more: { book: item, title, count, capped } },
    ];
  });
}

export function centerRows(
  mode: "commands" | "mixed" | "content",
  query: string,
  commands: readonly Command[],
  results: readonly SearchResult[],
  active: string,
  expanded: ReadonlySet<string> = new Set(),
): CenterRow[] {
  const capped = results.length >= SEARCH_LIMIT;
  if (mode === "content")
    return foldBooks(
      results.map((result) => ({ result, group: "" })),
      expanded,
      capped,
    );
  const needle = query.normalize("NFKC").toLowerCase();
  const matched = commands.filter(
    (c) =>
      !needle ||
      [c.title, c.alias, c.keywords].some((text) =>
        text?.normalize("NFKC").toLowerCase().includes(needle),
      ),
  );
  const actions = matched.map((command) => ({ command, group: command.group ?? "计算工作台" }));
  if (mode === "commands") return actions;
  const used = new Set<string>();
  const found = results.flatMap((result) => {
    const doc = result.document;
    // Application launch commands already occupy a single row, with a shortcut.
    if (doc.kind === "app" && (!doc.id.startsWith("recent:") || !doc.route?.includes("?")))
      return [];
    const key = doc.route ?? doc.id;
    if (used.has(key)) return [];
    used.add(key);
    return [{ result, group: needle ? "搜索结果" : "继续工作" }];
  });
  const content = foldBooks(found, expanded, capped);
  const local = actions.filter(({ command }) => command.id.startsWith(active + ":"));
  const other = actions.filter(({ command }) => !command.id.startsWith(active + ":"));
  if (needle) {
    if (active === "knowledge") {
      const isNote = (row: CenterRow) =>
        "result" in row && row.result.document.kind === "knowledge-note";
      return [
        ...local,
        ...content.filter(isNote),
        ...other,
        ...content.filter((row) => !isNote(row)),
      ];
    }
    return [...actions, ...content];
  }
  const preferred = other.filter(({ command }) => command.group === "常用操作");
  const launches = other.filter(({ command }) => command.group === "应用");
  const more = other.filter(({ command }) => !command.group);
  return [
    ...content.slice(0, 4),
    ...local.slice(0, 4),
    ...preferred,
    ...launches,
    ...local.slice(4),
    ...more,
  ];
}
