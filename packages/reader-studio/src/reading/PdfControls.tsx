import { ChoiceSelect, IconButton, Input } from "@folio/react";
import { ChevronLeft, ChevronRight, Crop, Minus, Plus } from "lucide-react";
import { useLayoutEffect, useEffect, useRef, useState, type RefObject } from "react";
import type { ReaderBook } from "@folio/reader-core";
import { getReaderState, reader } from "../state/store";
import { useReader } from "../state/useReader";
import { clamp } from "./readerPresentation";
import { usePdfViewport, usePdfGestures } from "./usePdfViewport";
import { measurePdfContent } from "./pdfContentFit";

const zoomSteps = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
type Scale = number | "width" | "page";

export function usePdfControls(
  root: RefObject<HTMLDivElement | null>,
  book: ReaderBook,
  currentPage: number,
  pageAspectRatio: number,
) {
  const preferences = useReader((state) => state.settings.books?.[book.id]);
  const mode = preferences?.pdfZoomMode ?? (preferences?.pdfZoom ? "custom" : "width");
  const fitted = usePdfViewport(root, pageAspectRatio);
  const zoom =
    mode === "width" ? 1 : mode === "page" ? fitted : clamp(preferences?.pdfZoom ?? 1, 0.1, 4);
  const [crop, setCrop] = useState<{ id: string; zoom: number } | null>(null);
  const cropped = mode === "custom" && crop?.id === book.id && zoom === crop.zoom;
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const setZoom = (value: Scale, center?: number) => {
    setNotice("");
    setCrop(
      typeof value === "number" && center !== undefined ? { id: book.id, zoom: value } : null,
    );
    window.dispatchEvent(new Event("folio-reader-capture-progress"));
    const locator = getReaderState().progressByBook[book.id]?.locator;
    const books = getReaderState().settings.books ?? {};
    reader.setSettings({
      books: {
        ...books,
        [book.id]: {
          ...books[book.id],
          pdfZoomMode: typeof value === "number" ? "custom" : value,
          ...(typeof value === "number" ? { pdfZoom: clamp(value, 0.1, 4) } : {}),
        },
      },
    });
    if (locator) {
      // Crop is a viewport operation only. Text, links and annotations retain
      // their original page coordinates, including the current vertical anchor.
      if (center !== undefined) {
        const y = locator.pageAnchor?.y ?? locator.progression;
        reader.seekLocator({ ...locator, pageAnchor: { x: center, y } });
      } else reader.seekLocator(locator);
    }
  };
  const toggleCrop = () => {
    if (cropped) {
      setZoom("width");
      return;
    }
    const page = root.current?.querySelector(
      ".reader-pdf-page.is-active .reader-pdf-canvas-shell.is-ready",
    );
    if (!page) return setNotice("页面正在加载，请稍后再试");
    const bounds = measurePdfContent(page);
    if (bounds) setZoom(bounds.zoom, bounds.center);
    else setNotice("此页没有明显白边");
  };
  usePdfGestures(root, book, zoom, setZoom);
  useLayoutEffect(() => {
    root.current?.dispatchEvent(new Event("folio-reader-content-ready", { bubbles: true }));
  }, [root, zoom]);

  const tools = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const scroll = root.current?.closest<HTMLElement>(".reader-reading-scroll");
    if (!scroll) return;
    const followHorizontalPan = () => {
      if (tools.current) tools.current.style.translate = `${scroll.scrollLeft}px 0`;
    };
    followHorizontalPan();
    scroll.addEventListener("scroll", followHorizontalPan, { passive: true });
    return () => scroll.removeEventListener("scroll", followHorizontalPan);
  }, [root]);

  const toolbar = (
    <div ref={tools} className="reader-pdf-tools" role="group" aria-label="PDF 页码与缩放">
      <PageControls key={book.id} book={book} current={currentPage} />
      <div className="reader-pdf-zoom">
        <IconButton
          className="reader-pdf-zoom-step"
          label="缩小 PDF"
          disabled={zoom <= 0.1}
          onClick={() => setZoom(zoom - 0.25)}
        >
          <Minus size={16} />
        </IconButton>
        <ChoiceSelect
          label="PDF 缩放"
          value={mode === "custom" ? String(zoom) : mode}
          onValueChange={(next) =>
            setZoom(next === "page" || next === "width" ? next : Number(next))
          }
          options={[
            { value: "width", label: "适合宽度" },
            { value: "page", label: "适合整页" },
            ...(mode === "custom" && !zoomSteps.includes(zoom)
              ? [zoom, ...zoomSteps]
              : zoomSteps
            ).map((step) => ({
              value: String(step),
              label: `${Math.round(step * 1000) / 10}%`,
            })),
          ]}
        />
        <IconButton
          className="reader-pdf-zoom-step"
          label="放大 PDF"
          disabled={zoom >= 4}
          onClick={() => setZoom(zoom + 0.25)}
        >
          <Plus size={16} />
        </IconButton>
      </div>
      <IconButton
        label="自动裁白边"
        title={cropped ? "恢复页面宽度" : "自动裁白边"}
        aria-pressed={cropped}
        onClick={toggleCrop}
      >
        <Crop size={16} />
      </IconButton>
      {notice && (
        <span role="status" className="reader-pdf-feedback">
          {notice}
        </span>
      )}
    </div>
  );
  return { zoom, toolbar };
}

function PageControls({ book, current }: { book: ReaderBook; current: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const total = book.sections.length;
  const goPage = (page: number) => {
    const section = book.sections[page - 1];
    if (section !== undefined) reader.openBook(book.id, section.id);
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const value = Number(draft ?? current);
        if (!Number.isInteger(value) || value < 1 || value > total) return;
        event.currentTarget.querySelector("input")?.blur();
        goPage(value);
      }}
    >
      <IconButton
        type="button"
        className="reader-pdf-page-step"
        label="PDF 上一页"
        disabled={current <= 1}
        onClick={() => goPage(current - 1)}
      >
        <ChevronLeft size={16} />
      </IconButton>
      <Input
        aria-label="PDF 页码"
        inputMode="numeric"
        type="number"
        min="1"
        max={total}
        required
        value={draft ?? String(current)}
        enterKeyHint="go"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={() => setDraft(null)}
      />
      <span className="reader-pdf-count">/ {total}</span>
      <IconButton
        type="button"
        className="reader-pdf-page-step"
        label="PDF 下一页"
        disabled={current >= total}
        onClick={() => goPage(current + 1)}
      >
        <ChevronRight size={16} />
      </IconButton>
    </form>
  );
}
