import { PdfDocumentBoundary } from "./PdfDocumentBoundary";
import { useRef } from "react";
import { usePageRatio } from "./usePageRatio";
import { type ReaderBook } from "@folio/reader-core";
import { useReader } from "../state/useReader";
import { PdfPageView } from "./PdfPageView";
import { PdfPageWindow } from "./PdfPageWindow";
import { usePdfControls } from "./PdfControls";

export function PdfReaderView(props: {
  book: ReaderBook;
  onImport: (files: ReadonlyArray<File>) => void;
  onReady?: () => void;
}) {
  const activeSectionId = useReader((state) => state.activeSectionId);
  const citation = useReader((state) => state.citation);
  const query = useReader((state) => state.query);
  const hit = useReader((state) => state.searchHits[state.searchActiveIndex]);
  const searchBookId = useReader((state) => state.searchBookId);
  const navigationSequence = useReader((state) => state.navigationSequence);
  const preferences = useReader((state) => state.settings.books?.[props.book.id]);
  const theme = useReader((state) => state.settings.theme);
  const color = preferences?.pdfColor ?? (theme === "night" ? "night" : "original");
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
  const { zoom, toolbar } = usePdfControls(rootRef, props.book, currentPage, ratio);
  return (
    <div className={`reader-pdf-view reader-pdf-color-${color}`} ref={rootRef}>
      {toolbar}
      <PdfDocumentBoundary
        key={props.book.id}
        book={props.book}
        onImport={props.onImport}
        onReady={props.onReady}
      >
        {(pdfDocument) => (
          <PdfPageWindow
            key={props.book.id}
            sections={props.book.sections}
            active={currentPage - 1}
            zoom={zoom}
          >
            {(section) => (
              <PdfPageView
                key={section.id}
                document={pdfDocument}
                book={props.book}
                section={section}
                active={section.id === activeSectionId}
                query={query}
                citation={
                  citation?.bookId === props.book.id && citation.sectionId === section.id
                    ? citation
                    : null
                }
                navigationSequence={navigationSequence}
                matchStart={
                  navigationSequence > 0 &&
                  searchBookId === props.book.id &&
                  hit?.bookId === props.book.id &&
                  hit.sectionId === section.id
                    ? hit.matchStart
                    : undefined
                }
              />
            )}
          </PdfPageWindow>
        )}
      </PdfDocumentBoundary>
    </div>
  );
}
