import type { ReaderSection } from "@folio/reader-core";
import { comicCropBounds } from "./comicCrop";

type Frame = NonNullable<ReturnType<typeof comicCropBounds>>;
const frames = new WeakMap<ReaderSection, Frame | null>();

export function cachedPdfFrame(section: ReaderSection) {
  return frames.get(section);
}

function median(samples: number[]) {
  const sorted = samples.sort((a, b) => a - b);
  return (
    (sorted[Math.floor(sorted.length / 2)]! + sorted[Math.floor((sorted.length - 1) / 2)]!) / 2
  );
}

/**
 * Expand, never shrink, the detected rectangle. Both sides of the binding
 * share a column width but may have different horizontal centres; only borrow
 * centres from the same side. Freeze each decision to avoid jumps on revisit.
 */
export function fitPdfFrame(
  ink: Frame | null,
  neighbors: { frame: Frame; offset: number }[],
): Frame | null {
  if (!ink || ink.width < 0.5) return null;
  const widths = [ink.width];
  const centers = [ink.x + ink.width / 2];
  for (const { frame, offset } of neighbors) {
    if (Math.abs(frame.width - ink.width) > 0.12) continue;
    widths.push(frame.width);
    if (offset % 2 === 0) centers.push(frame.x + frame.width / 2);
  }
  // Avoid a different magnification on every page for minor scan jitter.
  const width = Math.min(1, Math.ceil(Math.max(ink.width, median(widths)) * 32) / 32);
  const min = Math.max(0, ink.x + ink.width - width);
  const max = Math.min(ink.x, 1 - width);
  const x = Math.max(min, Math.min(max, median(centers) - width / 2));
  return { ...ink, x, width };
}

export function measurePdfFrame(
  sections: readonly ReaderSection[],
  section: ReaderSection,
  canvas: HTMLCanvasElement,
) {
  const stored = frames.get(section);
  if (stored !== undefined) return stored;
  const scale = Math.min(1, 448 / Math.max(canvas.width, canvas.height));
  const sample = document.createElement("canvas");
  sample.width = Math.max(1, Math.round(canvas.width * scale));
  sample.height = Math.max(1, Math.round(canvas.height * scale));
  const context = sample.getContext("2d");
  if (!context) return null;
  const neighbors = [];
  for (let offset = -4; offset <= 4; offset++) {
    const other = sections[section.order + offset];
    const frame = other && frames.get(other);
    if (frame) neighbors.push({ frame, offset });
  }
  let frame = null;
  try {
    context.drawImage(canvas, 0, 0, sample.width, sample.height);
    const bounds = comicCropBounds(context.getImageData(0, 0, sample.width, sample.height));
    frame = fitPdfFrame(bounds, neighbors);
  } catch {
    // Unreadable pixels are not a reason to block a readable original.
  }
  frames.set(section, frame);
  return frame;
}
