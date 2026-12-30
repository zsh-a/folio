import { useEffect, useState, useRef } from "react";
import type { ReaderBook } from "@folio/reader-core";
import { READER_PDF_DOCUMENT_EVENT, readerPdfDocument } from "../adapters/readerPdfAdapter";
import { readerRuntime } from "../runtime/readerRuntimeCore";
import { fileFromSource } from "../persistence/restore";
import { loadPdfSource } from "../adapters/pdfSource";
import { pdfRenderQueue } from "../reading/renderQueue";
import { mediaCache, sharedImage } from "../content/imageVariants";
import { thumbnailSource } from "../reading/thumbnailSource";

interface Props {
  book: ReaderBook;
  pageNumber: number;
  visible: boolean;
  cover?: boolean;
  width?: number;
  height?: number;
}

async function thumbnail(
  { book, pageNumber, cover }: Props,
  width: number,
  height: number,
  signal: AbortSignal,
) {
  let owned: import("pdfjs-dist").PDFDocumentProxy | undefined;
  let document = readerPdfDocument(book);
  const runtime = readerRuntime();
  if (!document && cover) {
    const source = book.source.objectUrl ?? (runtime && (await fileFromSource(runtime, book)));
    signal.throwIfAborted();
    if (source) document = owned = await loadPdfSource(source, signal);
  }
  if (!document) return;
  const canvas = window.document.createElement("canvas");
  try {
    const page = await document.getPage(pageNumber);
    try {
      signal.throwIfAborted();
      const bounds = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(width / bounds.width, height / bounds.height),
      });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const task = page.render({ canvas, viewport });
      const cancel = () => task.cancel();
      signal.addEventListener("abort", cancel, { once: true });
      try {
        await task.promise;
      } finally {
        signal.removeEventListener("abort", cancel);
      }
      signal.throwIfAborted();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.87),
      );
      if (blob) return { blob, width: canvas.width, height: canvas.height };
    } finally {
      page.cleanup();
    }
  } finally {
    canvas.width = canvas.height = 0;
    await owned?.destroy();
  }
}

export function PdfProgressThumbnail(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [documentVersion, setDocumentVersion] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading");
  useEffect(() => {
    if (status !== "fallback" || !props.visible) return;
    const ready = () => {
      if (readerPdfDocument(props.book)) setDocumentVersion((n) => n + 1);
    };
    window.addEventListener(READER_PDF_DOCUMENT_EVENT, ready);
    return () => window.removeEventListener(READER_PDF_DOCUMENT_EVENT, ready);
  }, [props.book, status, props.visible]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !props.visible) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.ceil((props.width ?? 60) * scale),
      height = Math.ceil((props.height ?? 76) * scale);
    const key = `pdf-${props.pageNumber}-${width}-${height}`;
    const controller = new AbortController();
    const { signal } = controller;
    setStatus("loading");
    const paint = async () => {
      const blob = await sharedImage(
        props.book.id + "\0" + key,
        signal,
        0,
        (request) => pdfRenderQueue(request, () => thumbnail(props, width, height, request)),
        thumbnailSource(props.book, key),
      );
      if (signal.aborted) return;
      if (!blob) return setStatus("fallback");
      const url = URL.createObjectURL(blob);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        signal.throwIfAborted();
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.style.width = Math.ceil(canvas.width / scale) + "px";
        canvas.style.height = Math.ceil(canvas.height / scale) + "px";
        mediaCache.reserve(canvas);
        canvas.getContext("2d")?.drawImage(image, 0, 0);
        setStatus("ready");
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    const frame = window.requestAnimationFrame(() => {
      void paint().catch(() => {
        if (!signal.aborted) setStatus("fallback");
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      controller.abort();
      mediaCache.free(canvas);
      canvas.width = canvas.height = 0;
    };
  }, [
    props.visible,
    props.cover,
    props.book,
    props.pageNumber,
    props.width,
    props.height,
    documentVersion,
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
