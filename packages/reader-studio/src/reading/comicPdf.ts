import { MAX_PAGE_PIXELS } from "./mediaBudget";
import { mediaCache } from "../content/imageVariants";
import type { ReaderBook, ReaderSection } from "@folio/reader-core";
import { readerPdfDocument } from "../adapters/readerPdfAdapter";
import { reportPageRatio } from "./pdfGeometry";
import { pdfRenderQueue } from "./renderQueue";

export function comicPdfScale(
  width: number,
  height: number,
  edge: number,
  pixels = MAX_PAGE_PIXELS,
) {
  return Math.min(
    edge / Math.max(width, height),
    Math.sqrt(Math.min(MAX_PAGE_PIXELS, pixels) / (width * height)),
  );
}

/** Reuse the open document; preheating needs only the page dictionary.
 * Render into a detached canvas so an interrupted zoom retains the last bitmap. */
export function renderComicPdf(
  book: ReaderBook,
  section: ReaderSection,
  edge: number,
  signal: AbortSignal,
  canvas?: HTMLCanvasElement,
  priority = 2,
  pixels = MAX_PAGE_PIXELS,
) {
  return pdfRenderQueue(
    signal,
    async () => {
      const pdf = readerPdfDocument(book);
      if (!pdf) throw new Error("PDF 尚未就绪");
      const page = await pdf.getPage(section.pageNumber ?? section.order + 1);
      try {
        signal.throwIfAborted();
        const { width, height } = page.getViewport({ scale: 1 });
        const ratio = width / height;
        reportPageRatio(section, ratio);
        if (!canvas) return ratio;
        const viewport = page.getViewport({ scale: comicPdfScale(width, height, edge, pixels) });
        const buffer = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) throw new Error("画布不可用");
        buffer.width = Math.ceil(viewport.width);
        buffer.height = Math.ceil(viewport.height);
        const task = page.render({ canvas: buffer, viewport });
        const cancel = () => task.cancel();
        signal.addEventListener("abort", cancel, { once: true });
        try {
          await task.promise;
          signal.throwIfAborted();
          canvas.width = buffer.width;
          canvas.height = buffer.height;
          mediaCache.reserve(canvas);
          context.drawImage(buffer, 0, 0);
          return ratio;
        } finally {
          signal.removeEventListener("abort", cancel);
          buffer.width = buffer.height = 0;
        }
      } finally {
        page.cleanup();
      }
    },
    () => (canvas ? priority : -1),
  );
}
