import { expect, it, vi } from "vitest";
import { ImageCache, readerImage, releaseReaderImages } from "../src/content/imageVariants";
import { comicRasterPlan } from "../src/reading/mediaBudget";
import { comicPdfScale } from "../src/reading/comicPdf";

it("fits a DPR2 mobile PDF strip at rest and spends fewer pixels on nearby or fast-scrolling pages", () => {
  const plan = (visible: boolean, fast = false) =>
    comicRasterPlan(390, 585, 390, 2, 7, visible, fast);
  const full = plan(true);
  expect(full.edge).toBeGreaterThanOrEqual(1170);
  expect(plan(false).edge).toBeLessThan(full.edge);
  expect(plan(true, true).edge).toBeLessThan(full.edge);
  expect(plan(true).priority).toBeGreaterThan(plan(false).priority);
  const scale = comicPdfScale(500, 750, full.edge, full.pixels);
  expect(Math.ceil(500 * scale) * Math.ceil(750 * scale) * 7 * 4).toBeLessThan(36 * 1024 * 1024);
  expect(comicRasterPlan(780, 1170, 390, 2, 2, true, false).edge).toBeGreaterThan(full.edge);
});

it("accounts for live PDF canvases against the same budget as cached thumbnails", () => {
  const cache = new ImageCache(802);
  const canvas = { width: 10, height: 10 } as HTMLCanvasElement;
  const value = { blob: new Blob(["1"]), width: 10, height: 10 };
  cache.put("a", value);
  cache.put("b", value);
  cache.reserve(canvas);
  expect(cache.get("a")).toBeUndefined();
  expect(cache.get("b")).toBe(value);
  cache.free(canvas);
  cache.put("a", value);
  expect(cache.get("b")).toBe(value);
});

it("shares one extraction across visible and speculative requests without sharing cancellation", async () => {
  const wait = Promise.withResolvers<Blob>();
  const get = vi.fn((_signal: AbortSignal) => wait.promise);
  const prefetch = new AbortController();
  const first = readerImage("demo", "image", 0, get, prefetch.signal, true);
  const second = readerImage("demo", "image", 0, get, new AbortController().signal);
  prefetch.abort();
  await expect(first).rejects.toMatchObject({ name: "AbortError" });
  expect(get.mock.calls[0]![0].aborted).toBe(false);
  const original = new Blob(["raw"]);
  wait.resolve(original);
  expect(await second).toBe(original);
  expect(get).toHaveBeenCalledTimes(1);
});

it("aborts the underlying extraction when its final consumer departs", async () => {
  const get = vi.fn(
    (signal: AbortSignal) =>
      new Promise<Blob>((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      }),
  );
  const pending = readerImage("done", "pic", 0, get, new AbortController().signal);
  releaseReaderImages("done");
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(get.mock.calls[0]![0].aborted).toBe(true);
});
