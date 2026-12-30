import type { ReaderBook } from "@folio/reader-core";
import { MemoryStore } from "@folio/storage-opfs";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { describe, it, expect, vi } from "vitest";
import { loadPdfReflow } from "../src/reading/pdfReflow";
import { analyzePdfFlow } from "../src/reading/pdfReflowLayout";
import { readDerived, writeDerived } from "../src/content/derivedCache";

const store = new MemoryStore();
vi.mock("../src/runtime/readerRuntimeCore", () => ({ readerRuntime: () => ({ binary: store }) }));
vi.mock("pdfjs-dist", () => ({ OPS: { paintImageXObject: 1, constructPath: 2, endPath: 3 } }));

const view = [0, 0, 500, 750];
const line = (str: string, y: number, left = 40, width = 420, em = 12) => ({
  str,
  dir: "ltr",
  width,
  height: em,
  transform: [em, 0, 0, em, left, 750 - y],
});
type Item = ReturnType<typeof line>;
function analyze(items: Item[], margins: string[] = []) {
  return analyzePdfFlow({
    text: items
      .map((i) => i.str)
      .join("")
      .trim(),
    view,
    items,
    margins,
  });
}

describe("PDF text flow", () => {
  it("rebuilds CJK paragraphs and keeps UTF-16 positions across a split heading and a running header", () => {
    const page = analyze(
      [
        line("   经济讲义", 37, 40, 80),
        line("第", 110, 40, 20, 20),
        line("十一讲", 110, 60, 60, 20),
        line("  从这里开始🙂", 173, 64, 396),
        line("继续这个段落。", 194, 40, 140),
        line("又一段。", 222, 64, 120),
        line("第 11 页   ", 717),
      ],
      ["top:经济讲义"],
    )!;
    expect(page.text).toBe("经济讲义第十一讲  从这里开始🙂继续这个段落。又一段。第 11 页");
    expect(page.blocks.map((b) => page.text.slice(b.start, b.end))).toEqual([
      "第十一讲",
      "从这里开始🙂继续这个段落。",
      "又一段。",
    ]);
    expect(page.blocks.map((b) => b.heading)).toEqual([true, false, false]);
    expect(page.blocks[1]!.top).toBeCloseTo((173 - 12 * 0.85) / 750);
    expect(page.blocks[1]!.bottom).toBeCloseTo((194 + 12 * 0.22) / 750);
    expect(page.continuesFromPrevious).toBe(false);
    expect(page.continuesToNext).toBe(false);
  });
  it("identifies missing Latin word boundaries without changing the search text", () => {
    const page = analyze([
      line("beginning with a word", 105),
      line("and a hyphen-", 124),
      line("ated word ", 143),
      line("in a sentence.", 162, 40, 160),
    ])!;
    expect(page.text).toBe("beginning with a wordand a hyphen-ated word in a sentence.");
    expect(page.blocks).toHaveLength(1);
    expect(page.blocks[0]!.breaks).toEqual([page.text.indexOf("and a")]);
    expect(page.continuesFromPrevious).toBe(true);
  });
  it("recognizes continuation at natural page edges and leaves nonrepeated text in place", () => {
    const page = analyze(
      Array.from({ length: 30 }, (_, i) => line("正文第" + i + "行", 65 + i * 20)),
    )!;
    expect(page.blocks).toHaveLength(1);
    expect(page.blocks[0]!.start).toBe(0);
    expect(page.continuesFromPrevious).toBe(true);
    expect(page.continuesToNext).toBe(true);
  });
  it("keeps columns, tables, vertical text, math and missing text in the original canvas", () => {
    const pages = [
      [line("左", 120, 40, 90), line("右", 120, 250, 90)],
      [line("左", 120), line("一", 140), line("右", 120), line("二", 140)],
      [line("item    qty     price", 120)],
      [line("y = x + 1", 145)],
      [{ ...line("直排", 145), dir: "ttb" }],
      [line("  ", 145)],
    ];
    for (const items of pages) expect(analyze(items)).toBeNull();
  });
});

function sampleDocument(ops: number[] = []) {
  const getOperatorList = vi.fn(async () => ({ fnArray: ops, argsArray: ops.map(() => [1]) }));
  const getPage = vi.fn(async (number: number) => ({
    rotate: 0,
    view,
    cleanup: vi.fn(),
    getOperatorList,
    getAnnotations: async () => [],
    getTextContent: async () => ({
      items: [
        line("副标题", 30),
        line("本页第" + number + "段。", 140),
        line("接着读", 162),
        line("结束。", 184),
      ],
    }),
  }));
  const document = { numPages: 642, getPage } as unknown as PDFDocumentProxy;
  return { document, getPage, getOperatorList };
}

describe("PDF on-demand analyzer", () => {
  it("checks at most one neighboring leaf and reuses the layout, not another book's text", async () => {
    const { document, getPage } = sampleDocument();
    const page = await loadPdfReflow(document, 11);
    expect(page?.blocks).toHaveLength(1);
    expect(page?.blocks[0]?.start).toBe("副标题".length);
    expect(await loadPdfReflow(document, 11)).toBe(page);
    expect(getPage.mock.calls).toEqual([[11], [13]]);
    expect((await loadPdfReflow(sampleDocument().document, 21))?.text).toContain("21");
  });
  it("falls back on artwork even when a caption is extractable; honors cancellation", async () => {
    for (const ops of [[1], [2, 2, 2, 2]]) {
      const { document, getPage } = sampleDocument(ops);
      expect(await loadPdfReflow(document, 11)).toBeNull();
      await expect(
        loadPdfReflow(document, 10, undefined, AbortSignal.abort()),
      ).rejects.toMatchObject({ name: "AbortError" });
      expect(getPage).toHaveBeenCalledTimes(1);
    }
  });
  it("reuses a versioned source-scoped range cache, then rebuilds corrupt entries", async () => {
    const hash = "a".repeat(64);
    const book = { source: { ref: { hash } } } as ReaderBook;
    const page = await loadPdfReflow(sampleDocument().document, 11, book);
    const key = "pdf-flow-v1-11.json";
    const bytes = await readDerived(store, hash, key);
    expect(bytes).toBeDefined();
    expect(new TextDecoder().decode(bytes)).not.toContain("本页");
    const second = sampleDocument();
    expect(await loadPdfReflow(second.document, 11, book)).toEqual(page);
    expect(second.getOperatorList).not.toHaveBeenCalled();
    await writeDerived(store, hash, key, new TextEncoder().encode('{"blocks":[{"start":-1}]}'));
    const third = sampleDocument();
    expect(await loadPdfReflow(third.document, 11, book)).toEqual(page);
    expect(third.getOperatorList).toHaveBeenCalledOnce();
  });
});
