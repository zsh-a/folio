/** Reserve pixels for live pages and for the two in-flight PDF buffers. The
 * compressed-variant LRU borrows unused space, never the other way around. */
export const MAX_PAGE_PIXELS = 4_000_000;
export function mediaPixelBudget(width: number) {
  return (width <= 860 ? 12 : 32) * 1024 ** 2;
}

export interface RasterPlan {
  edge: number;
  priority: number;
  /** Hard cap even if the document has no reliable page geometry yet. */
  pixels: number;
}

export function comicRasterPlan(
  width: number,
  height: number,
  viewportWidth: number,
  dpr: number,
  mounted: number,
  inView: boolean,
  fast: boolean,
): RasterPlan {
  const budget = mediaPixelBudget(viewportWidth);
  const pixels = Math.min(MAX_PAGE_PIXELS, Math.floor(budget / (mounted + 2)));
  const desired = Math.ceil((Math.max(width, height) * Math.max(1, Math.min(dpr, 3))) / 128) * 128;
  const ratio = Math.max(width, height) / Math.max(1, Math.min(width, height));
  const cap = Math.min(4096, Math.floor(Math.sqrt(pixels * ratio)));
  // Nearby previews remain useful on a fast fling. Never request the original
  // for an image that is still outside the viewport.
  const preview = fast ? 768 : 896;
  return {
    edge: Math.max(640, Math.min(cap, inView && !fast ? desired : Math.min(preview, desired))),
    priority: inView ? 3 : 1,
    pixels,
  };
}

/** Keep the full original page in memory even when a crop clips the margins:
 * links and selectable PDF text are positioned in the original coordinates.
 * Reserve the two concurrent back buffers and partial pages at either end. */
export function pdfRasterScale(
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  dpr: number,
  prefetch: number,
  sharp: boolean,
  frameHeight = 1,
) {
  const visibleHeight = Math.max(1, height * frameHeight);
  const surfaces = 3 + Math.ceil((viewportHeight + 2 * prefetch) / visibleHeight);
  const pixels = Math.min(MAX_PAGE_PIXELS, mediaPixelBudget(viewportWidth) / surfaces);
  const edge = Math.max(width, height);
  const target = sharp ? Math.max(1, Math.min(dpr, 3)) : Math.min(1.25, 896 / edge);
  return Math.min(target, Math.sqrt(pixels / (width * height)), 8192 / edge);
}
