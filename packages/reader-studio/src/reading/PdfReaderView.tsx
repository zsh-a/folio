import { useRef } from "react";
import type { ReaderBook, ReaderSection } from "@folio/reader-core";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useReader } from "../state/useReader";
import { pdfReadingMode } from "../state/model";
import { useReaderMobile } from "../workbench/useReaderMobile";
import { PdfDocumentBoundary } from "./PdfDocumentBoundary";
import { usePageRatio } from "./usePageRatio";
import { PdfPageView } from "./PdfPageView";
import { PdfFlowPageView } from "./PdfFlowPageView";
import { PdfPageWindow } from "./PdfPageWindow";
import { usePdfControls } from "./PdfControls";
import "./pdf-mobile.css";

interface PageProps {
  book: ReaderBook;
  section: ReaderSection;
  document: PDFDocumentProxy;
  paged?: boolean;
}

/** Both faces use the same source page, search offsets and citation target. */
export function PdfSection({ book, section, document, paged }: PageProps) {
  const mobile = useReaderMobile();
  const mode = useReader((state) => pdfReadingMode(state.settings, book.id, mobile));
  const active = useReader((state) => state.activeSectionId === section.id);
  const query = useReader((state) => state.query);
  const citation = useReader(({ citation }) =>
    citation?.bookId === book.id && citation.sectionId === section.id ? citation : null,
  );
  const navigationSequence = useReader((state) => state.navigationSequence);
  const matchStart = useReader((state) => {
    const hit = state.searchHits[state.searchActiveIndex];
    return navigationSequence > 0 &&
      state.searchBookId === book.id &&
      hit?.bookId === book.id &&
      hit.sectionId === section.id
      ? hit.matchStart
      : undefined;
  });
  const props = {
    document,
    book,
    section,
    active,
    query,
    citation,
    navigationSequence,
    matchStart,
  };
  return mode === "flow" ? (
    <PdfFlowPageView {...props} paged={!!paged} />
  ) : (
    <PdfPageView {...props} smart={mode === "smart"} />
  );
}

export function PdfReaderView(props: {
  book: ReaderBook;
  onImport: (files: ReadonlyArray<File>) => void;
  onReady?: () => void;
}) {
  const activeSectionId = useReader((state) => state.activeSectionId);
  const settings = useReader((state) => state.settings);
  const mobile = useReaderMobile();
  const mode = pdfReadingMode(settings, props.book.id, mobile);
  const color =
    settings.books?.[props.book.id]?.pdfColor ??
    (settings.theme === "night" ? "night" : "original");
  const rootRef = useRef<HTMLDivElement>(null);
  const currentPage =
    Math.max(
      0,
      props.book.sections.findIndex((section) => section.id === activeSectionId),
    ) + 1;
  const ratio = usePageRatio(
    props.book.sections[currentPage - 1]!,
    props.book.sections[0]?.pageAspectRatio ?? 1 / Math.SQRT2,
  );
  const { zoom, toolbar } = usePdfControls(
    rootRef,
    props.book,
    currentPage,
    ratio,
    mode === "original",
  );
  return (
    <div
      className={`reader-pdf-view reader-pdf-color-${color}`}
      ref={rootRef}
      data-mode={mode}
      data-compact={mobile || undefined}
      data-zoom={zoom}
      data-page={currentPage}
    >
      {!mobile && mode === "original" && toolbar}
      <PdfDocumentBoundary
        key={props.book.id}
        book={props.book}
        onImport={props.onImport}
        onReady={props.onReady}
      >
        {(document) => (
          <PdfPageWindow
            key={props.book.id}
            sections={props.book.sections}
            active={currentPage - 1}
            zoom={zoom}
            mode={mode}
            compact={mobile}
          >
            {(section) => (
              <PdfSection
                key={section.id}
                document={document}
                book={props.book}
                section={section}
              />
            )}
          </PdfPageWindow>
        )}
      </PdfDocumentBoundary>
    </div>
  );
}
