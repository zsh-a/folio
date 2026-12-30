import { describe, expect, it } from "vitest";
import { comicCropBounds } from "../src/reading/comicCrop";
import { comicPdfScale } from "../src/reading/comicPdf";

function panel(left: number, top: number, right: number, bottom: number) {
  const width = 200;
  const height = 300;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const offset = 4 * (y * width + x);
      data.fill(32, offset, offset + 3);
    }
  }
  return { width, height, data };
}

describe("comic page bounds", () => {
  it("trims asymmetric edges without losing ink or isolated captions", () => {
    const scan = panel(28, 36, 180, 238);
    scan.data[0] = 0; // Single fleck of dust.
    for (let x = 120; x < 128; x++) scan.data[4 * (260 * scan.width + x)] = 0;
    const rect = comicCropBounds(scan)!;
    expect(rect.x).toBeGreaterThan(0.08);
    expect(rect.x).toBeLessThan(0.14);
    expect(rect.x + rect.width).toBeGreaterThan(0.9);
    expect(rect.y).toBeGreaterThan(0.05);
    expect(rect.y).toBeLessThan(0.12);
    expect(rect.y + rect.height).toBeGreaterThan(0.87);
    expect(rect.y + rect.height).toBeLessThan(0.95);
  });
  it("preserves blank, transparent, sparse and full-bleed artwork", () => {
    expect(comicCropBounds(panel(0, 0, 0, 0))).toBeNull();
    const page = panel(20, 20, 160, 285);
    page.data.fill(0);
    expect(comicCropBounds(page)).toBeNull();
    expect(comicCropBounds(panel(50, 260, 87, 290))).toBeNull();
    expect(comicCropBounds(panel(0, 0, 200, 300))).toBeNull();
  });
});

it("caps PDF surface memory without changing page geometry", () => {
  expect(comicPdfScale(500, 1000, 1024)).toBeCloseTo(1.024);
  const scale = comicPdfScale(1200, 1200, 4096);
  expect((1200 * scale) ** 2).toBeLessThanOrEqual(4_000_000);
  expect(comicPdfScale(600, 10000, 4096)).toBeCloseTo(0.4096);
});
