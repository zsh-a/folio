import { expect, it } from "vitest";
import { comicCropBounds } from "../src/reading/comicCrop";
import { fitPdfFrame } from "../src/reading/pdfSmartCrop";
import { pdfRasterScale, mediaPixelBudget } from "../src/reading/mediaBudget";

it("trims all four sides without losing marginal ink and leaves illustrations intact", () => {
  const width = 320,
    height = 460;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const frame = () => fitPdfFrame(comicCropBounds({ width, height, data }), []);
  expect(frame()).toBeNull();
  for (let y = 55; y < 400; y += 12) {
    for (let x = 44; x < 286; x++) {
      const offset = (y * width + x) * 4;
      data.fill(0, offset, offset + 3);
    }
  }
  data[0] = 0; // isolated dust
  const f = frame()!;
  expect(f.x).toBeGreaterThan(0.08);
  expect(f.x).toBeLessThan(44 / width);
  expect(f.x + f.width).toBeGreaterThan(286 / width);
  expect(f.x + f.width).toBeLessThan(0.94);
  expect(f.y).toBeGreaterThan(0.07);
  expect(f.y).toBeLessThan(55 / height);
  expect(f.y + f.height).toBeGreaterThan(391 / height);
  expect(f.y + f.height).toBeLessThan(0.94);
  // A full bleed photograph must not lose edges.
  for (let i = 0; i < data.length; i += 4) data[i] = 130;
  expect(frame()).toBeNull();
  expect(fitPdfFrame({ x: 0.34, y: 0.1, width: 0.28, height: 0.7 }, [])).toBeNull();
});

it("uses neighboring text widths and only borrows centres from the same side of a binding", () => {
  const rect = (x: number, width: number) => ({ x, width, y: 0.05, height: 0.9 });
  const f = fitPdfFrame(rect(0.17, 0.72), [
    { offset: -1, frame: rect(0.03, 0.8) },
    { offset: -2, frame: rect(0.16, 0.8) },
    { offset: -4, frame: rect(0.16, 0.8) },
  ])!;
  expect(f.width).toBeCloseTo(26 / 32);
  expect(f.x + f.width / 2).toBeCloseTo(0.56);
  expect(f.x).toBeLessThan(0.17);
  expect(f.x + f.width).toBeGreaterThan(0.89);
});

it("keeps high-DPI reading crisper than previews within the mobile pixel budget", () => {
  const scale = (sharp: boolean) => pdfRasterScale(490, 630, 390, 844, 3.5, 600, sharp, 0.8);
  expect(scale(true)).toBeGreaterThan(2);
  expect(scale(true)).toBeLessThanOrEqual(3);
  expect(scale(false)).toBeLessThan(scale(true));
  const surfaces = 3 + Math.ceil((844 + 1200) / (630 * 0.8));
  expect(490 * 630 * scale(true) ** 2 * surfaces).toBeLessThanOrEqual(mediaPixelBudget(390) + 1);
  expect(pdfRasterScale(300, 380, 390, 844, 1, 600, true)).toBe(1);
  expect(pdfRasterScale(640, 12800, 390, 844, 3, 600, true) * 12800).toBeLessThanOrEqual(8192);
});
