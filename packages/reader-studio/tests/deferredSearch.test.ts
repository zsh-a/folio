import { describe, expect, it, vi } from "vitest";
import { MemoryStore } from "@folio/storage-opfs";
import { type ReaderBook, searchTextRanges } from "@folio/reader-core";
import {
  readSectionContent,
  attachReaderContent,
  releaseReaderContent,
  searchReaderContent,
  sectionContentReady,
} from "../src/content/readerContent";
import { createDemoBook } from "../src/state/model";
import { warmTextIndex } from "../src/search/deferredSearch";

function publication(count: number, text: (index: number) => string, hash = "a".repeat(64)) {
  const dispose = vi.fn();
  const read = vi.fn(async (index: number) => ({ text: text(index), dispose }));
  const book: ReaderBook = {
    ...createDemoBook(),
    id: "index-me",
    source: {
      name: "sample.pdf",
      format: "pdf",
      mime: "application/pdf",
      size: 4096,
      ref: { id: "reader/" + hash, storage: "opfs", mime: "application/pdf", size: 4096, hash },
    },
    sections: attachReaderContent(
      Array.from({ length: count }, (_, order) => ({
        id: "p-" + order,
        kind: "pdf-page",
        order,
        label: "第" + order + "页",
        text: "",
        contentInfo: { textLength: 0 },
      })),
      { read },
    ),
  };
  return { book, read, dispose };
}

describe("Deferred PDF and EPUB search", () => {
  it("indexes lazily, continues at the next match and reuses partial blocks on reopen", async () => {
    const store = new MemoryStore();
    const content = (i: number) => "😀 Ａ b Ｃ " + i + " 中文";
    const { book, read, dispose } = publication(201, content);
    const search = (limit: number) => searchReaderContent(book, "abc", undefined, limit, store);
    expect(await search(81)).toHaveLength(81);
    expect(read).toHaveBeenCalledTimes(81);
    const continued = await search(161);
    expect(continued[160]).toMatchObject({ sectionId: "p-160", matchStart: 3, matchLength: 5 });
    expect(read).toHaveBeenCalledTimes(161);
    expect(dispose).toHaveBeenCalledTimes(161);
    expect(book.sections.some(sectionContentReady)).toBe(false);
    const restored = publication(201, content);
    const hits = await searchReaderContent(restored.book, "200中文", undefined, 81, store);
    expect(hits).toHaveLength(1);
    expect(restored.read).toHaveBeenCalledTimes(40);
    expect(await searchReaderContent(restored.book, "missing", undefined, 81, store)).toEqual([]);
    expect(restored.read).toHaveBeenCalledTimes(40);
    releaseReaderContent(book);
    await expect(search(81)).rejects.toThrow("已关闭");
  });
  it("resumes repeated occurrences inside an EPUB chapter using the original UTF-16 offsets", async () => {
    const text = "😀 𐐀Ａ  BB \t 中文 ".repeat(190);
    const { book, read } = publication(2, () => text);
    const epub = { ...book, source: { ...book.source, format: "epub" as const } };
    const expected = searchTextRanges(text, "a bb", 190);
    for (const n of [81, 161, 241]) {
      const hits = await searchReaderContent(epub, "Ａ b b", undefined, n);
      expect(hits.map((hit) => [hit.matchStart, hit.matchLength])).toEqual(
        [...expected, ...expected].slice(0, n).map((m) => [m.start, m.length]),
      );
    }
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("ignores corrupt blocks and cache write failures without dropping results", async () => {
    const store = new MemoryStore();
    const { book } = publication(4, () => "one");
    await searchReaderContent(book, "one", undefined, 81, store);
    const [path] = await store.list();
    expect(path).toBeDefined();
    await store.put(path!, new TextEncoder().encode("invalid"));
    vi.spyOn(store, "put").mockRejectedValue(new Error("no space"));
    const restored = publication(4, () => "one");
    expect(await searchReaderContent(restored.book, "one", undefined, 81, store)).toHaveLength(4);
    expect(restored.read).toHaveBeenCalledTimes(4);
  });
  it("shares idle text with foreground search; aborting a search never publishes partial results", async () => {
    const store = new MemoryStore();
    const { book, read } = publication(90, () => "example");
    const controller = new AbortController();
    await warmTextIndex(book, store, controller.signal, readSectionContent);
    const warmed = read.mock.calls.length;
    expect(warmed).toBeGreaterThan(0);
    expect(warmed).toBeLessThan(90);
    read.mockImplementationOnce(async () => {
      controller.abort();
      return { text: "bad", dispose: vi.fn() };
    });
    await expect(
      searchReaderContent(book, "example", controller.signal, 81, store),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(await searchReaderContent(book, "example", undefined, 81, store)).toHaveLength(81);
    expect(read).toHaveBeenCalledTimes(82);
  });

  it("does not open known image-only books or claim a preserved snapshot uses the source text", async () => {
    const store = new MemoryStore();
    const { book, read } = publication(2, () => "page");
    const comic: ReaderBook = {
      ...book,
      source: { ...book.source, format: "epub" },
      rendition: { layout: "reflowable", direction: "ltr", spread: "auto", comic: true },
      sections: attachReaderContent(
        book.sections.map((section) => ({
          ...section,
          contentInfo: { textLength: 0, imageCount: 1 },
        })),
        { read },
      ),
    };
    expect(await searchReaderContent(comic, "needle", undefined, 81, store)).toEqual([]);
    expect(read).not.toHaveBeenCalled();
    await searchReaderContent(book, "page", undefined, 81, store);
    const archived = publication(2, () => "snapshot");
    expect(
      await searchReaderContent(
        { ...archived.book, preserveSectionSnapshot: true },
        "snapshot",
        undefined,
        81,
        store,
      ),
    ).toHaveLength(2);
    expect(archived.read).toHaveBeenCalledTimes(2);
  });
  it("keeps sparse PDF matches ordered even if a later page fails first", async () => {
    const { book } = publication(96, (i) => {
      if (i === 66) throw new Error("cannot read page");
      return i === 65 ? "needle needle needle needle" : "absent";
    });
    const hits = await searchReaderContent(book, "needle", undefined, 4);
    expect(hits.map((hit) => hit.matchStart)).toEqual([0, 7, 14, 21]);
    await expect(searchReaderContent(book, "needle", undefined, 5)).rejects.toThrow(
      "cannot read page",
    );
  });
  it("coalesces concurrent source reads and still returns independent result lists", async () => {
    const { book, read } = publication(24, (i) => "page " + i);
    const [a, b] = await Promise.all([
      searchReaderContent(book, "page 20"),
      searchReaderContent(book, "page 22"),
    ]);
    expect(a[0]?.sectionId).toBe("p-20");
    expect(b[0]?.sectionId).toBe("p-22");
    expect(read).toHaveBeenCalledTimes(24);
  });
});
