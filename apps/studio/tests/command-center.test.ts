import { describe, expect, it } from "vitest";
import type { SearchResult } from "@folio/core";
import { appKeywords } from "../src/components/commands/filters";
import { centerRows, readerHit } from "../src/components/commands/rows";

const hit = (book: string, n: number, title = `第 ${n} 章`): SearchResult => ({
  document: {
    id: `${book}:${n}`,
    source: "reader",
    kind: "reader-section",
    title,
    subtitle: `《${book}》 · 正文 ${n}–${n + 9}`,
    route: `/reader?book=${book}&section=${n}`,
    updatedAt: 1,
  },
  score: 1,
  snippet: "",
  matchedTerms: [],
});
const note: SearchResult = {
  document: { id: "n", source: "knowledge", kind: "knowledge-note", title: "笔记", updatedAt: 1 },
  score: 1,
  snippet: "",
  matchedTerms: [],
};

describe("command center rows", () => {
  it("finds an app by its former or everyday name without showing it", () => {
    const shelf = {
      id: "go-reader",
      title: "打开 书架",
      keywords: appKeywords("reader"),
      icon: null,
      run: () => {},
    };
    expect(centerRows("mixed", "阅读器", [shelf], [], "home")).toHaveLength(1);
    expect(centerRows("mixed", "知识库", [shelf], [], "home")).toHaveLength(0);
    expect(appKeywords("documents")).toBe("");
  });

  it("names the book and its chapter instead of index positions", () => {
    expect(readerHit(hit("a", 2).document)).toEqual({
      book: "a",
      title: "《a》",
      chapter: "第 2 章",
    });
    expect(readerHit(hit("a", 125, "段落 125").document)?.chapter).toBe("");
    expect(readerHit(note.document)).toBeUndefined();
  });

  it("groups hits by book, folds the rest and expands on request", () => {
    const results = [hit("a", 1), hit("b", 1), note, ...[2, 3, 4, 5].map((n) => hit("a", n))];
    const rows = centerRows("content", "词", [], results, "");
    const ids = rows.map((row) =>
      "result" in row ? row.result.document.id : "more" in row ? row.more : "",
    );
    expect(ids).toEqual([
      "a:1",
      "a:2",
      "a:3",
      { book: "a", title: "《a》", count: 2, capped: false },
      "b:1",
      "n",
    ]);
    const open = centerRows("content", "词", [], results, "", new Set(["a"]));
    expect(open).toHaveLength(results.length);
    expect(open.some((row) => "more" in row)).toBe(false);
  });

  it("does not hide a single leftover hit behind a row of the same size", () => {
    const rows = centerRows(
      "content",
      "词",
      [],
      [1, 2, 3, 4].map((n) => hit("a", n)),
      "",
    );
    expect(rows).toHaveLength(4);
  });
});
