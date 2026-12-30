import {
  readerPdfDocument,
  registerReaderPdfDocument,
  unregisterReaderPdfDocument,
} from "../adapters/readerPdfAdapter";
import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { type ReaderBook } from "@folio/reader-core";
import { readerErrorMessage } from "./readerPresentation";
import { useReader } from "../state/useReader";
import { loadPdfSource } from "../adapters/pdfSource";
export function PdfDocumentBoundary(props: {
  book: ReaderBook;
  onImport: (files: ReadonlyArray<File>) => void;
  onReady?: (() => void) | undefined;
  children: (document: PDFDocumentProxy) => ReactNode;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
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
    <>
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
      {pdfDocument && props.children(pdfDocument)}
    </>
  );
}
