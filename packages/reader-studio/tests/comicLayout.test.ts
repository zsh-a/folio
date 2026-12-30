import { describe, expect, it } from "vitest";
import { comicGeometry, comicLocator, comicSpreads, pageAt } from "../src/reading/comicLayout";
import type { ComicPage } from "../src/reading/ComicImage";

function pages(n: number): ComicPage[] {
  return Array.from({ length: n }, (_, order) => ({
    index: 0,
    count: 1,
    section: { id: String(order), order, kind: "image", label: String(order), text: "" },
  }));
}
describe("Comic layouts", () => {
  it("never repeats or skips the last page of even and odd spreads", () => {
    for (const count of [7, 8])
      for (const cover of [true, false]) {
        const groups = comicSpreads(pages(count), new Map(), cover, false);
        const forward: number[] = [];
        for (let i = 0; i < count; i = groups[i]!.end + 1) forward.push(i);
        const reverse: number[] = [];
        for (let i = count - 1; i >= 0; i = groups[i]!.start - 1) reverse.push(groups[i]!.start);
        expect(forward).toEqual(reverse.reverse());
        expect(groups[0]!.end).toBe(cover ? 0 : 1);
        expect(groups[count - 1]!.end).toBe(count - 1);
      }
  });
  it("respects wide pages and explicit right-to-left pair boundaries", () => {
    const book = pages(6);
    book[1] = { ...book[1]!, section: { ...book[1]!.section, pageSide: "right" } };
    const groups = comicSpreads(book, new Map([[3, { ratio: 1.8, original: 2 }]]), false, true);
    expect(groups.map((g) => g.start)).toEqual([0, 1, 1, 3, 4, 4]);
  });
  it("uses a continuous pixel grid and locates the same section at a page boundary", () => {
    const book = pages(1000);
    const { frames } = comicGeometry(book, new Map(), {
      start: 0,
      end: 0,
      viewportWidth: 391,
      viewportHeight: 800,
      rtl: false,
      zoom: 1,
      continuous: true,
      strip: true,
      fitWidth: true,
    });
    expect(frames[720]!.top + frames[720]!.height).toBe(frames[721]!.top);
    expect(pageAt(frames, frames[721]!.top)).toBe(721);
  });
  it("keeps PDF and image anchors distinct", () => {
    const page = pages(1)[0]!;
    expect(comicLocator(page, 0.3, 0.4).imageAnchor).toEqual({ index: 0, x: 0.3, y: 0.4 });
    const pdf = comicLocator(
      { ...page, section: { ...page.section, kind: "pdf-page", pageNumber: 1 } },
      0.3,
      0.4,
    );
    expect(pdf.pageAnchor).toEqual({ x: 0.3, y: 0.4 });
    expect(pdf.imageAnchor).toBeUndefined();
  });
});
