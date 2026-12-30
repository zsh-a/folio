export interface PdfContentFit {
  zoom: number;
  center: number;
}

/** Find a conservative horizontal ink envelope on a small copy of the unfiltered page. */
export function pdfContentBounds({
  width,
  height,
  data,
}: Pick<ImageData, "width" | "height" | "data">): PdfContentFit | null {
  const ink = new Uint16Array(width);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = 4 * (y * width + x);
      const darkest = Math.min(data[offset]!, data[offset + 1]!, data[offset + 2]!);
      if (data[offset + 3]! > 128 && darkest < 215) ink[x]!++;
    }
  }
  // Keep thin rules and punctuation but ignore isolated dust on a scanned page.
  let left = width,
    right = -1;
  for (let x = 0; x < width; x++) {
    if (ink[x] === 0 || (ink[x - 1] ?? 0) + ink[x]! + (ink[x + 1] ?? 0) < 3) continue;
    left = Math.min(x, left);
    right = x;
  }
  if (right <= left) return null;
  const padding = Math.ceil(width * 0.025);
  left = Math.max(0, left - padding);
  right = Math.min(width, right + 1 + padding);
  // Never crop a full-bleed page or zoom a sparse title page into a single word.
  const zoom = Math.min(2.5, width / (right - left));
  return zoom < 1.04 ? null : { zoom, center: (left + right) / (2 * width) };
}

export function measurePdfContent(shell: Element): PdfContentFit | null {
  const canvas = shell.querySelector<HTMLCanvasElement>("canvas.reader-pdf-canvas");
  if (!canvas?.width || !canvas.height) return null;
  const copy = document.createElement("canvas");
  const ratio = Math.min(1, 320 / Math.max(canvas.width, canvas.height));
  copy.width = Math.max(1, Math.round(canvas.width * ratio));
  copy.height = Math.max(1, Math.round(canvas.height * ratio));
  const ctx = copy.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(canvas, 0, 0, copy.width, copy.height);
  return pdfContentBounds(ctx.getImageData(0, 0, copy.width, copy.height));
}
