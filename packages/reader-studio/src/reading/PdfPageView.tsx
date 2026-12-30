import { mediaCache } from "../content/imageVariants";
import { pdfRasterScale } from "./mediaBudget";
import { cachedPdfFrame, measurePdfFrame } from "./pdfSmartCrop";
import { PDF_PREFETCH, usePdfQuality } from "./usePdfQuality";
import "./pdf-smart-crop.css";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { searchTextRanges, type ReaderBook, type ReaderSection } from "@folio/reader-core";
import { Skeleton } from "@folio/react";
import { CircleAlert } from "lucide-react";
import { useSectionContent } from "../content/useSectionContent";
import { pdfPageText } from "../adapters/pdfSource";
import { pdfRenderQueue } from "./renderQueue";
import { readerSectionScrollPosition } from "./readingPosition";
import { reportPageRatio } from "./pdfGeometry";
import { usePageRatio } from "./usePageRatio";
import { PdfPageLinks } from "./PdfPageLinks";
import { readerErrorMessage } from "./readerPresentation";

type PdfPageStatus = "idle" | "loading" | "ready" | "error";

export const PdfPageView = memo(function PdfPageView(props: {
  document: PDFDocumentProxy;
  book: ReaderBook;
  section: ReaderSection;
  active: boolean;
  smart?: boolean;
  query?: string;
  citation?: { matchStart: number; matchLength: number } | null;
  navigationSequence?: number;
  matchStart?: number | undefined;
}) {
  const pageNumber = props.section.pageNumber ?? props.section.order + 1;
  const pageShellRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) return () => mediaCache.free(canvas);
  }, []);
  const textRef = useRef<HTMLDivElement>(null);
  const [textRevision, setTextRevision] = useState(0);
  const textStrings = useRef<ReadonlyArray<string>>([]);
  const focusedMatch = useRef("");
  const [hasText, setHasText] = useState(true);
  const [hasBitmap, setHasBitmap] = useState(false);
  const quality = usePdfQuality(pageShellRef, props.active);
  const nearViewport = quality !== "off";
  const [frame, setFrame] = useState(() => cachedPdfFrame(props.section));
  const crop = props.smart && frame;
  const textLayout = useRef<{
    section: ReaderSection;
    document: PDFDocumentProxy;
    width: number;
    smart: boolean | undefined;
  } | null>(null);
  const ratio = usePageRatio(
    props.section,
    props.book.sections[0]?.pageAspectRatio ?? 1 / Math.SQRT2,
  );
  useSectionContent(props.section, nearViewport || props.active);
  const [contentWidth, setContentWidth] = useState(0);
  const [status, setStatus] = useState<PdfPageStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [renderAttempt, setRenderAttempt] = useState(0);

  useEffect(() => {
    const element = pageShellRef.current;
    if (element === null) return;
    const updateWidth = () => {
      const width = element.clientWidth;
      if (width > 0) setContentWidth(width);
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (crop)
      pageShellRef.current?.dispatchEvent(
        new Event("folio-reader-content-ready", { bubbles: true }),
      );
  }, [crop]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    if (!nearViewport || contentWidth <= 0) {
      mediaCache.free(canvas);
      canvas.width = 0;
      canvas.height = 0;
      textStrings.current = [];
      textLayout.current = null;
      textRef.current?.replaceChildren();
      setHasBitmap(false);
      setStatus("idle");
      return;
    }
    let cancelled = false;
    const buffer = document.createElement("canvas");
    const controller = new AbortController();
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | undefined;
    let textLayer: { cancel: () => void } | undefined;
    let page: { cleanup: () => void } | undefined;
    const layout = textLayout.current;
    const sameLayout =
      layout?.section === props.section &&
      layout.document === props.document &&
      layout.width === contentWidth &&
      layout.smart === props.smart;
    if (!sameLayout) {
      textLayout.current = null;
      textRef.current?.replaceChildren();
      setStatus("loading");
    }
    setError(null);
    const render = async () => {
      try {
        const loadedPage = await props.document.getPage(pageNumber);
        page = loadedPage;
        if (cancelled) {
          loadedPage.cleanup();
          return;
        }
        const baseViewport = loadedPage.getViewport({ scale: 1 });
        reportPageRatio(props.section, baseViewport.width / baseViewport.height);
        // Desktop paper has a border. Compact and cropped paper are edge-to-edge.
        const shell = canvas.parentElement!;
        const targetWidth = Math.max(1, contentWidth - 2 * shell.clientLeft);
        const existing = props.smart ? cachedPdfFrame(props.section) : null;
        // Reserve modest headroom on the first render; the same unfiltered
        // bitmap supplies both the ink envelope and the reading surface.
        const width = targetWidth / (existing === undefined ? 0.78 : (existing?.width ?? 1));
        const height = (width * baseViewport.height) / baseViewport.width;
        const deviceScale = pdfRasterScale(
          width,
          height,
          window.innerWidth,
          window.innerHeight,
          window.devicePixelRatio || 1,
          PDF_PREFETCH,
          quality === "sharp",
          existing === undefined ? 0.75 : existing?.height,
        );
        const viewport = loadedPage.getViewport({
          scale: (width * deviceScale) / baseViewport.width,
        });
        if (sameLayout && canvas.width >= Math.ceil(viewport.width)) return;
        const context = buffer.getContext("2d");
        if (context === null) throw new Error("Canvas 2D 不可用");
        buffer.width = Math.ceil(viewport.width);
        buffer.height = Math.ceil(viewport.height);
        renderTask = loadedPage.render({ canvas: buffer, canvasContext: context, viewport });
        await renderTask.promise;
        if (cancelled) return;
        const bounds = props.smart
          ? measurePdfFrame(props.book.sections, props.section, buffer)
          : null;
        if (props.smart) setFrame(bounds);
        const cssScale = targetWidth / (bounds?.width ?? 1) / baseViewport.width;
        canvas.width = buffer.width;
        canvas.height = buffer.height;
        mediaCache.reserve(canvas);
        canvas.getContext("2d")?.drawImage(buffer, 0, 0);
        buffer.width = buffer.height = 0;
        setHasBitmap(true);
        const container = textRef.current;
        // A sharp bitmap replaces the preview without invalidating a live
        // selection, search highlight or link on the unchanged text layer.
        if (container !== null && !sameLayout) {
          const { TextLayer } = await import("pdfjs-dist");
          if (cancelled) return;
          container.style.setProperty("--total-scale-factor", String(cssScale));
          const layer = new TextLayer({
            textContentSource: await pdfPageText(props.document, loadedPage),
            container,
            viewport: loadedPage.getViewport({ scale: cssScale }),
          });
          textLayer = layer;
          if (cancelled) {
            layer.cancel();
            return;
          }
          await layer.render();
          if (cancelled) return;
          textLayout.current = {
            section: props.section,
            document: props.document,
            width: contentWidth,
            smart: props.smart,
          };
          textStrings.current = layer.textContentItemsStr;
          setHasText(layer.textContentItemsStr.some((text) => text.trim()));
          setTextRevision((value) => value + 1);
        }
        if (!cancelled) setStatus("ready");
      } catch (reason) {
        // A failed quality upgrade must not cover a usable preview.
        if (cancelled || sameLayout) return;
        setStatus("error");
        setError(readerErrorMessage(reason, "页面渲染失败"));
      } finally {
        page?.cleanup();
      }
    };
    void pdfRenderQueue(controller.signal, render, () => {
      const element = pageShellRef.current;
      if (!element) return 0;
      if (element.classList.contains("is-active")) return 3;
      const rect = element.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < window.innerHeight ? 2 : 1;
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      controller.abort();
      renderTask?.cancel();
      textLayer?.cancel();
      page?.cleanup();
      buffer.width = 0;
      buffer.height = 0;
      if (!canvas.isConnected) canvas.width = canvas.height = 0;
    };
  }, [
    contentWidth,
    nearViewport,
    quality,
    pageNumber,
    props.document,
    props.book.sections,
    props.section,
    props.smart,
    renderAttempt,
  ]);

  useEffect(() => {
    const container = textRef.current;
    if (container === null || status !== "ready") return;
    if (!props.citation && !props.query?.trim() && !container.querySelector("mark")) return;
    const spans = [...container.querySelectorAll<HTMLSpanElement>("span[role='presentation']")];
    const text = textStrings.current.join("");
    const ranges = props.citation
      ? [{ start: props.citation.matchStart, length: props.citation.matchLength }]
      : searchTextRanges(text, props.query ?? "", 1000);
    let offset = 0;
    let firstMatch = 0;
    let target: HTMLElement | undefined;
    spans.forEach((span, index) => {
      const value = textStrings.current[index] ?? "";
      span.replaceChildren();
      let cursor = 0;
      // Matches are ordered; a phrase may span multiple text nodes.
      while (
        firstMatch < ranges.length &&
        ranges[firstMatch]!.start + ranges[firstMatch]!.length <= offset
      )
        firstMatch++;
      for (let i = firstMatch; i < ranges.length; i++) {
        const range = ranges[i]!;
        if (range.start >= offset + value.length) break;
        const from = Math.max(0, range.start - offset);
        const to = Math.min(value.length, range.start + range.length - offset);
        if (from >= to) continue;
        span.append(document.createTextNode(value.slice(cursor, from)));
        const mark = document.createElement("mark");
        mark.textContent = value.slice(from, to);
        mark.dataset.readerSearchMatch = "true";
        if (props.citation || range.start === props.matchStart) {
          mark.className = "is-current";
          target ??= mark;
        }
        span.append(mark);
        cursor = to;
      }
      span.append(document.createTextNode(value.slice(cursor)));
      offset += value.length;
    });
    const focusKey = `${props.navigationSequence}:${props.query}:${props.matchStart}`;
    if (
      target !== undefined &&
      props.matchStart !== undefined &&
      focusedMatch.current !== focusKey
    ) {
      focusedMatch.current = focusKey;
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      // Centering a hit near the page top can leave the reading probe on
      // the preceding page, so Back would record the wrong forward target.
      const scroll = container.closest<HTMLElement>(".reader-reading-scroll");
      if (scroll) {
        const start = readerSectionScrollPosition(scroll, props.section.id);
        if (start && scroll.scrollTop < start.top)
          scroll.scrollTo({ top: start.top, behavior: "instant" });
      }
    }
  }, [
    props.query,
    props.citation,
    props.matchStart,
    props.section.id,
    props.section.text,
    props.navigationSequence,
    textRevision,
    status,
  ]);

  return (
    <section
      ref={pageShellRef}
      className={`reader-pdf-page ${props.active ? "is-active" : ""}`}
      data-reader-section={props.section.id}
      data-reader-section-index={props.section.order}
      aria-current={props.active ? "page" : undefined}
      aria-label={`PDF 第 ${pageNumber} 页`}
    >
      {!props.smart && (
        <div className="reader-pdf-page-meta">
          <span>{props.section.label}</span>
          {props.active && !hasText && status === "ready" && (
            <strong>扫描页 · 无法搜索或选字</strong>
          )}
        </div>
      )}
      {props.smart && props.active && !hasText && status === "ready" && (
        <span className="sr-only" role="status">
          扫描页 · 无法搜索或选字
        </span>
      )}
      <div
        className={`reader-pdf-frame${props.smart ? " is-smart" : ""}${crop ? " reader-pdf-crop" : ""}`}
        style={crop ? { aspectRatio: (ratio * crop.width) / crop.height } : undefined}
      >
        <div
          className={`reader-pdf-canvas-shell is-${status} ${hasBitmap ? "has-preview" : ""}`}
          style={
            crop
              ? {
                  width: `${100 / crop.width}%`,
                  height: `${100 / crop.height}%`,
                  left: `${(-100 * crop.x) / crop.width}%`,
                  top: `${(-100 * crop.y) / crop.height}%`,
                }
              : { aspectRatio: ratio }
          }
        >
          {status === "idle" && <span className="reader-pdf-placeholder">滚动到此处加载页面</span>}
          {status === "loading" && !hasBitmap && (
            <>
              <Skeleton className="reader-pdf-skeleton" />
              <span className="reader-media-loading">渲染中…</span>
            </>
          )}
          {status === "error" && (
            <div className="reader-media-error" role="alert">
              <CircleAlert className="reader-icon" />
              <span>{error ?? "页面加载失败"}</span>
              <button
                type="button"
                className="reader-media-retry"
                onClick={() => setRenderAttempt((attempt) => attempt + 1)}
              >
                重试本页
              </button>
            </div>
          )}
          <canvas ref={canvasRef} className="reader-pdf-canvas" />
          <div ref={textRef} className="reader-pdf-text-layer" />
          {props.navigationSequence !== undefined &&
            nearViewport &&
            (status === "ready" || hasBitmap) && (
              <PdfPageLinks document={props.document} book={props.book} pageNumber={pageNumber} />
            )}
        </div>
      </div>
    </section>
  );
});
