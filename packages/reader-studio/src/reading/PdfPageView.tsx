import { mediaCache } from "../content/imageVariants";
import { MAX_PAGE_PIXELS, mediaPixelBudget } from "./mediaBudget";
import { memo, useEffect, useRef, useState } from "react";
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
import { clamp, readerErrorMessage } from "./readerPresentation";

type PdfPageStatus = "idle" | "loading" | "ready" | "error";

const prefetchMargin = 600;

export const PdfPageView = memo(function PdfPageView(props: {
  document: PDFDocumentProxy;
  book: ReaderBook;
  section: ReaderSection;
  active: boolean;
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
  const [nearViewport, setNearViewport] = useState(props.active);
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

  useEffect(() => {
    const element = pageShellRef.current;
    if (element === null) return;
    if (typeof IntersectionObserver === "undefined") {
      setNearViewport(true);
      return;
    }
    const root = element.closest<HTMLElement>(".reader-reading-scroll");
    const observer = new IntersectionObserver(
      (entries) => {
        setNearViewport(entries.some((entry) => entry.isIntersecting));
      },
      { root, rootMargin: `${prefetchMargin}px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    if (!nearViewport || contentWidth <= 0) {
      mediaCache.free(canvas);
      canvas.width = 0;
      canvas.height = 0;
      textStrings.current = [];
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
    setStatus("loading");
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
        const targetWidth = Math.max(1, contentWidth - 2);
        // Account for the visible strip, both prefetch margins and up to two
        // simultaneous back buffers. The vector text and link layers stay at CSS scale.
        const aspect = baseViewport.width / baseViewport.height;
        const pixelBudget = mediaPixelBudget(window.innerWidth);
        const pageHeight = targetWidth / aspect;
        const surfaces = 3 + Math.ceil((window.innerHeight + 2 * prefetchMargin) / pageHeight);
        const pagePixels = Math.min(MAX_PAGE_PIXELS, pixelBudget / surfaces);
        const deviceScale = Math.min(
          clamp(window.devicePixelRatio || 1, 1, 2),
          Math.sqrt(pagePixels / (targetWidth * pageHeight)),
        );
        const cssScale = targetWidth / baseViewport.width;
        const viewport = loadedPage.getViewport({ scale: cssScale * deviceScale });
        const context = buffer.getContext("2d");
        if (context === null) throw new Error("Canvas 2D 不可用");
        buffer.width = Math.ceil(viewport.width);
        buffer.height = Math.ceil(viewport.height);
        renderTask = loadedPage.render({ canvas: buffer, canvasContext: context, viewport });
        await renderTask.promise;
        if (cancelled) return;
        canvas.width = buffer.width;
        canvas.height = buffer.height;
        mediaCache.reserve(canvas);
        canvas.getContext("2d")?.drawImage(buffer, 0, 0);
        buffer.width = buffer.height = 0;
        setHasBitmap(true);
        const container = textRef.current;
        if (container !== null) {
          const { TextLayer } = await import("pdfjs-dist");
          if (cancelled) return;
          container.replaceChildren();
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
          textStrings.current = layer.textContentItemsStr;
          setHasText(layer.textContentItemsStr.some((text) => text.trim()));
          setTextRevision((value) => value + 1);
        }
        if (!cancelled) setStatus("ready");
      } catch (reason) {
        if (cancelled) return;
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
      textRef.current?.replaceChildren();
      page?.cleanup();
      buffer.width = 0;
      buffer.height = 0;
      if (!canvas.isConnected) canvas.width = canvas.height = 0;
    };
  }, [contentWidth, nearViewport, pageNumber, props.document, props.section, renderAttempt]);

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
      <div className="reader-pdf-page-meta">
        <span>{props.section.label}</span>
        {props.active && !hasText && status === "ready" && <strong>扫描页 · 无法搜索或选字</strong>}
      </div>
      <div
        className={`reader-pdf-canvas-shell is-${status} ${hasBitmap ? "has-preview" : ""}`}
        style={{ aspectRatio: ratio }}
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
    </section>
  );
});
