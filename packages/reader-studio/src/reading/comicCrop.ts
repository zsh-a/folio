import type { ReaderSection } from "@folio/reader-core";

interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

function inkRange(bins: Uint16Array) {
  const ink = (value: number, index: number) =>
    value > 0 && (bins[index - 1] ?? 0) + value + (bins[index + 1] ?? 0) >= 3;
  const first = bins.findIndex(ink);
  const last = bins.findLastIndex(ink);
  const padding = Math.ceil(bins.length * 0.015);
  const start = Math.max(0, first - padding);
  const end = Math.min(bins.length, last + 1 + padding);
  return [start / bins.length, (end - start) / bins.length] as const;
}

/** Conservative ink rectangle on an unfiltered, downsampled copy. Normalized
 * coordinates keep the same frame when the original replaces the preview. */
export function comicCropBounds({
  width,
  height,
  data,
}: Pick<ImageData, "width" | "height" | "data">): Crop | null {
  const rows = new Uint16Array(height);
  const columns = new Uint16Array(width);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      if (data[offset + 3]! < 128) continue;
      if (Math.min(data[offset]!, data[offset + 1]!, data[offset + 2]!) > 225) continue;
      columns[x]!++;
      rows[y]!++;
    }
  }
  const [x, w] = inkRange(columns);
  const [y, h] = inkRange(rows);
  // Do not enlarge a small chapter heading, or trim a few pixels of bleed.
  if (w < 0.4 || h < 0.4 || (w > 0.97 && h > 0.97)) return null;
  return { x, y, width: w, height: h };
}

const crops = new WeakMap<ReaderSection, Map<number, Crop | null>>();

export function comicCrop(
  section: ReaderSection,
  index: number,
  media: HTMLImageElement | HTMLCanvasElement,
): Crop | null {
  let entries = crops.get(section);
  if (!entries) {
    entries = new Map();
    crops.set(section, entries);
  }
  const cached = entries.get(index);
  if (cached !== undefined) return cached;
  const width = media instanceof HTMLImageElement ? media.naturalWidth : media.width;
  const height = media instanceof HTMLImageElement ? media.naturalHeight : media.height;
  if (!width || !height) return null;
  const ratio = Math.min(1, 384 / Math.max(width, height));
  const sample = document.createElement("canvas");
  sample.width = Math.max(1, Math.round(width * ratio));
  sample.height = Math.max(1, Math.round(height * ratio));
  const ctx = sample.getContext("2d");
  if (!ctx) return null;
  let crop = null;
  try {
    ctx.drawImage(media, 0, 0, sample.width, sample.height);
    crop = comicCropBounds(ctx.getImageData(0, 0, sample.width, sample.height));
  } catch {
    // Unreadable canvas pixels (e.g. a protected SVG) must not hide the artwork.
  }
  entries.set(index, crop);
  return crop;
}
