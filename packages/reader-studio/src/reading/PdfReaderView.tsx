import {
  readerPdfDocument,
  registerReaderPdfDocument,
  unregisterReaderPdfDocument,
} from "../adapters/readerPdfAdapter";
import { usePageRatio } from "./pdfGeometry";
import { CircleAlert } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { type ReaderBook } from "@folio/reader-core";
import { readerErrorMessage } from "./readerPresentation";
import { useReader } from "../state/useReader";
import { PdfPageView } from "./PdfPageView";
import { loadPdfSource } from "../adapters/pdfSource";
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
  const fileInput = useRef<HTMLInputElement>(null);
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
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const sourceUrl = props.book.source.objectUrl;
  const sourceIssue = useReader((state) => state.sourceErrorsByBook[props.book.id]);
  const sourcePending =
    sourceUrl === undefined && props.book.source.ref !== undefined && !sourceIssue;
  useEffect(() => {
    let cancelled = false;
    let opened: PDFDocumentProxy | undefined;
    const controller = new AbortController();
    setPdfDocument(null);
    setLoading(true);
    setError(null);
    if (sourceUrl === undefined) {
      if (!sourcePending) {
        setError("PDF 源文件缺失或无法读取，请重新导入原 PDF；已有进度、书签和笔记会保留。");
        setLoading(false);
      }
      return () => {
        cancelled = true;
      };
    }
    const load = async () => {
      try {
        const shared = readerPdfDocument(props.book);
        if (shared) {
          setPdfDocument(shared);
          setLoading(false);
          props.onReady?.();
          return;
        }
        const document = await loadPdfSource(sourceUrl, controller.signal);
        opened = document;
        if (cancelled) {
          await document.destroy();
          return;
        }
        registerReaderPdfDocument(props.book, document);
        setPdfDocument(document);
        setLoading(false);
        props.onReady?.();
      } catch (reason) {
        if (cancelled) return;
        setError(readerErrorMessage(reason, "PDF 打开失败"));
        setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
      if (opened !== undefined) {
        unregisterReaderPdfDocument(props.book, opened);
        void opened.destroy();
      } else controller.abort();
    };
  }, [props.book.id, sourcePending, sourceUrl, loadAttempt]);

  return (
    <div className={`reader-pdf-view reader-pdf-color-${color}`} ref={rootRef}>
      {toolbar}
      {loading && (
        <div className="reader-media-loading" role="status">
          {sourcePending ? "恢复 PDF…" : "打开 PDF…"}
        </div>
      )}
      {error !== null && (
        <div className="reader-media-error" role="alert">
          <CircleAlert className="reader-icon" />
          <span>{error}</span>
          <button
            type="button"
            className="reader-media-retry"
            onClick={() =>
              sourceUrl === undefined
                ? fileInput.current?.click()
                : setLoadAttempt((attempt) => attempt + 1)
            }
          >
            {sourceUrl === undefined ? "重新导入 PDF" : "重试"}
          </button>
        </div>
      )}
      <input
        ref={fileInput}
        className="ui-sr-only"
        type="file"
        accept=".pdf,application/pdf"
        aria-label="恢复 PDF 源文件"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          props.onImport(files);
        }}
      />
      {pdfDocument !== null && (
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
    </div>
  );
}
