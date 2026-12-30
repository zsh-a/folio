import { describe, expect, it } from "vitest";
import { pdfContentBounds } from "../src/reading/pdfContentFit";

function sample(start: number, end: number) {
  const width = 200;
  const height = 280;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 40; y < 240; y += 12) {
    for (let x = start; x < end; x++) {
      const offset = 4 * (y * width + x);
      data.fill(16, offset, offset + 3);
    }
  }
  return { width, height, data };
}

describe("PDF content fit", () => {
  it("centers the original ink with a safety margin and ignores isolated scan noise", () => {
    const page = sample(30, 120);
    page.data[4] = 0;
    expect(pdfContentBounds(page)).toEqual({ center: 0.375, zoom: 2 });
  });
  it("leaves blank, transparent and full-bleed pages unchanged", () => {
    const blank = sample(0, 0);
    expect(pdfContentBounds(blank)).toBeNull();
    blank.data.fill(0);
    expect(pdfContentBounds(blank)).toBeNull();
    expect(pdfContentBounds(sample(0, 200))).toBeNull();
  });
  it("limits the scale of unusually narrow content", () => {
    expect(pdfContentBounds(sample(60, 63))?.zoom).toBe(2.5);
  });
});
