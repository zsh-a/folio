import type { ReaderBook } from "@folio/reader-core";
import { useRef, useState, type CSSProperties } from "react";
import { Button } from "@folio/react";
import { percent } from "../reading/readerPresentation";
import { reader } from "../state/store";
import { useReader } from "../state/useReader";
import { PdfProgressThumbnail } from "./PdfProgressThumbnail";
import { ReadingMarks } from "./ReaderProgressScrubber";
import "./pdf-mobile.css";

/** Scrub the original page index in either layout. Only the final destination
 * enters jump history, even on books with thousands of pages. */
export function PdfMobileProgress({
  book,
  current,
  expanded,
  onOpen,
}: {
  book: ReaderBook;
  current: number;
  expanded: boolean;
  onOpen: () => void;
}) {
  const progress = useReader((s) => s.progressByBook[book.id]?.percentage ?? 0);
  const color = useReader(
    (s) =>
      s.settings.books?.[book.id]?.pdfColor ??
      (s.settings.theme === "night" ? "night" : "original"),
  );
  const total = book.sections.length;
  const [draft, setDraft] = useState<number | null>(null);
  const pointer = useRef<number | null>(null);
  const shown = draft ?? current;
  const location = (shown - 1) / Math.max(1, total - 1);
  const jump = (page: number) => {
    const section = book.sections[page - 1];
    if (section && page !== current) reader.openBook(book.id, section.id);
  };
  const end = () => {
    pointer.current = null;
    setDraft(null);
  };
  return (
    <>
      {total > 1 && (
        <div
          className="reader-progress-range pdf-page-range"
          style={{ "--read-progress": `${location * 100}%` } as CSSProperties}
        >
          <div className="reader-progress-markers">
            <ReadingMarks book={book} />
          </div>
          <input
            type="range"
            min={1}
            max={total}
            step={1}
            value={shown}
            aria-label="调整进度"
            aria-valuetext={`第 ${shown} 页，共 ${total} 页`}
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              pointer.current = event.pointerId;
              event.currentTarget.setPointerCapture(event.pointerId);
              setDraft(event.currentTarget.valueAsNumber);
            }}
            onPointerUp={(event) => {
              if (pointer.current !== event.pointerId) return;
              end();
              jump(event.currentTarget.valueAsNumber);
            }}
            onPointerCancel={end}
            onLostPointerCapture={end}
            onChange={(event) => {
              // Keyboard and accessibility actions don't start pointer gestures.
              if (pointer.current === null) jump(event.currentTarget.valueAsNumber);
              else setDraft(event.currentTarget.valueAsNumber);
            }}
          />
          {draft !== null && (
            <div className={`pdf-seek-preview reader-pdf-color-${color}`} aria-hidden="true">
              <span className="reader-progress-preview-media">
                <PdfProgressThumbnail
                  book={book}
                  pageNumber={draft}
                  width={88}
                  height={114}
                  visible
                />
              </span>
              <span>{book.sections[draft - 1]?.label}</span>
            </div>
          )}
        </div>
      )}
      <Button
        variant="ghost"
        className="pdf-page-position"
        aria-label="调整阅读进度"
        aria-expanded={expanded}
        aria-haspopup="dialog"
        aria-controls="reader-mobile-navigation-sheet"
        data-page={current}
        onClick={onOpen}
      >
        <strong>{shown}</strong>
        <span>/</span>
        <span>{total}</span>
        <small>{percent(draft === null ? progress : location)}</small>
      </Button>
    </>
  );
}
