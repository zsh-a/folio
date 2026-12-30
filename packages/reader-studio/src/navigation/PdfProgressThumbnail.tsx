import { useEffect, useState, useRef } from "react";
import type { ReaderBook } from "@folio/reader-core";
import { READER_PDF_DOCUMENT_EVENT, readerPdfDocument } from "../adapters/readerPdfAdapter";
import { readerRuntime } from "../runtime/readerRuntimeCore";
import { fileFromSource } from "../persistence/restore";
import { createRenderQueue } from "../reading/renderQueue";

const thumbnailQueue = createRenderQueue(2);

interface PdfThumbnailCacheEntry {
  readonly image: ImageData;
  readonly cssWidth: number;
  readonly cssHeight: number;
}

const PDF_THUMBNAIL_WIDTH = 60;
const PDF_THUMBNAIL_HEIGHT = 76;

const pdfThumbnailCache = new WeakMap<ReaderBook, Map<string, PdfThumbnailCacheEntry>>();

function pdfThumbnailCacheFor(book: ReaderBook): Map<string, PdfThumbnailCacheEntry> {
  const cached = pdfThumbnailCache.get(book);
  if (cached !== undefined) return cached;
  const next = new Map<string, PdfThumbnailCacheEntry>();
  pdfThumbnailCache.set(book, next);
  return next;
}

function paintPdfThumbnail(canvas: HTMLCanvasElement, entry: PdfThumbnailCacheEntry): void {
  canvas.width = entry.image.width;
  canvas.height = entry.image.height;
  canvas.style.width = `${entry.cssWidth}px`;
  canvas.style.height = `${entry.cssHeight}px`;
  canvas.getContext("2d")?.putImageData(entry.image, 0, 0);
}

function rememberPdfThumbnail(book: ReaderBook, key: string, entry: PdfThumbnailCacheEntry): void {
  const cached = pdfThumbnailCacheFor(book);
  cached.delete(key);
  cached.set(key, entry);
  while (cached.size > 24) cached.delete(cached.keys().next().value!);
}

export function PdfProgressThumbnail(props: {
  book: ReaderBook;
  pageNumber: number;
  visible: boolean;
  cover?: boolean;
  width?: number;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [documentVersion, setDocumentVersion] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading");

  useEffect(() => {
    const handleDocumentReady = () => setDocumentVersion((version) => version + 1);
    window.addEventListener(READER_PDF_DOCUMENT_EVENT, handleDocumentReady);
    return () => window.removeEventListener(READER_PDF_DOCUMENT_EVENT, handleDocumentReady);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null || !props.visible) return;
    const deviceScale = Math.min(window.devicePixelRatio || 1, 2);
    const cacheKey = `${props.pageNumber}:${deviceScale}:${props.width ?? PDF_THUMBNAIL_WIDTH}:${props.height ?? PDF_THUMBNAIL_HEIGHT}`;
    const cached = pdfThumbnailCacheFor(props.book).get(cacheKey);
    if (cached !== undefined) {
      paintPdfThumbnail(canvas, cached);
      setStatus("ready");
      return;
    }
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | undefined;
    let page: { cleanup: () => void } | undefined;
    setStatus("loading");
    const render = async () => {
      let temporary: string | undefined;
      let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
      try {
        let document = readerPdfDocument(props.book);
        const runtime = readerRuntime();
        let source = props.book.source.objectUrl;
        if (!document && props.cover && !source && runtime) {
          const file = await fileFromSource(runtime, props.book);
          if (cancelled) return;
          if (file) {
            temporary = URL.createObjectURL(file);
            source = temporary;
          }
        }
        // Small PDFs release their parsing worker before the shelf is shown.
        // Load only a visible cover, under the same render budget as page thumbnails.
        if (!document && props.cover && source?.startsWith("blob:")) {
          const pdfjs = await import("pdfjs-dist");
          if (cancelled) return;
          pdfjs.GlobalWorkerOptions.workerSrc = new URL(
            "pdfjs-dist/build/pdf.worker.mjs",
            import.meta.url,
          ).toString();
          task = pdfjs.getDocument(source);
          document = await task.promise;
          if (cancelled) return;
        }
        if (!document) {
          setStatus("fallback");
          return;
        }
        const loadedPage = await document.getPage(props.pageNumber);
        page = loadedPage;
        if (cancelled) return;
        const baseViewport = loadedPage.getViewport({ scale: 1 });
        const cssScale = Math.min(
          (props.width ?? PDF_THUMBNAIL_WIDTH) / baseViewport.width,
          (props.height ?? PDF_THUMBNAIL_HEIGHT) / baseViewport.height,
        );
        const viewport = loadedPage.getViewport({ scale: cssScale * deviceScale });
        const context = canvas.getContext("2d");
        if (context === null) throw new Error("Canvas 2D 不可用");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = `${Math.ceil(viewport.width / deviceScale)}px`;
        canvas.style.height = `${Math.ceil(viewport.height / deviceScale)}px`;
        renderTask = loadedPage.render({ canvas, canvasContext: context, viewport });
        await renderTask.promise;
        if (cancelled) return;
        rememberPdfThumbnail(props.book, cacheKey, {
          image: context.getImageData(0, 0, canvas.width, canvas.height),
          cssWidth: Math.ceil(viewport.width / deviceScale),
          cssHeight: Math.ceil(viewport.height / deviceScale),
        });
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("fallback");
      } finally {
        page?.cleanup();
        if (temporary) URL.revokeObjectURL(temporary);
        await task?.destroy();
      }
    };
    const controller = new AbortController();
    const frame = window.requestAnimationFrame(
      () => void thumbnailQueue(controller.signal, render).catch(() => {}),
    );
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      controller.abort();
      renderTask?.cancel();
      page?.cleanup();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [
    documentVersion,
    props.book,
    props.pageNumber,
    props.visible,
    props.width,
    props.height,
    props.cover,
  ]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={`reader-progress-pdf-thumbnail is-${status}`}
        aria-hidden="true"
      />
      {!props.cover && status !== "ready" && (
        <span className="reader-progress-preview-page-number">{props.pageNumber}</span>
      )}
    </>
  );
}
