import { Button, IconButton, Input, ProgressBar } from "@folio/react";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { readerPdfDocument } from "../adapters/readerPdfAdapter";
import { PdfPageView } from "../reading/PdfPageView";
import type { ImportJob } from "../workbench/ReaderChrome";
import type { ImportPreview } from "./useReaderImports";
import "./import-preview.css";

/** The page renderer is shared with Reader, but navigation stays private until
 * the original file has a durable reference. No temporary IDs enter history. */
export function ImportPdfPreview({
  preview,
  job,
  onCancel,
}: {
  preview: ImportPreview;
  job: ImportJob;
  onCancel: () => void;
}) {
  const { book, onMove } = preview;
  const document = readerPdfDocument(book)!;
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const changePage = (next: number) => {
    if (!Number.isInteger(next) || next < 1 || next > book.sections.length) return;
    onMove({ page: next });
    setPage(next);
    viewport.current?.scrollTo({ top: 0, left: 0, behavior: "instant" });
  };
  const changeZoom = (next: number) => {
    onMove({ zoom: next });
    setZoom(next);
  };
  return (
    <main
      id="reader-content"
      aria-label="PDF 导入预览"
      className="reader-import-preview"
      onKeyDown={(event) => {
        if (
          event.target instanceof HTMLInputElement ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey
        )
          return;
        if (event.key === "ArrowRight") changePage(page + 1);
        if (event.key === "ArrowLeft") changePage(page - 1);
      }}
    >
      <header>
        <strong>{book.title}</strong>
        <span role="status">{job.progress === 1 ? "正在写入书架" : "正在校验文件"}</span>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={job.committing}>
          取消导入
        </Button>
      </header>
      <ProgressBar value={job.progress ?? 0} label="文件校验进度" />
      <div ref={viewport} tabIndex={0} className="reader-reading-scroll reader-pdf-view">
        <div className="reader-pdf-pages" style={{ width: `min(${zoom * 100}%, ${zoom * 970}px)` }}>
          <PdfPageView
            key={page}
            book={book}
            document={document}
            section={book.sections[page - 1]!}
            active
          />
        </div>
      </div>
      <footer>
        <IconButton label="上一页" disabled={page <= 1} onClick={() => changePage(page - 1)}>
          <ChevronLeft size={16} />
        </IconButton>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const input = event.currentTarget.querySelector("input")!;
            changePage(input.valueAsNumber);
            input.blur();
          }}
        >
          <Input
            key={page}
            aria-label="PDF 页码"
            type="number"
            inputMode="numeric"
            enterKeyHint="go"
            min={1}
            max={book.sections.length}
            required
            defaultValue={page}
            onBlur={(event) => {
              event.currentTarget.value = String(page);
            }}
          />
          <span>/ {book.sections.length}</span>
        </form>
        <IconButton
          label="下一页"
          disabled={page >= book.sections.length}
          onClick={() => changePage(page + 1)}
        >
          <ChevronRight size={16} />
        </IconButton>
        <IconButton label="缩小 PDF" disabled={zoom <= 0.5} onClick={() => changeZoom(zoom - 0.25)}>
          <Minus size={16} />
        </IconButton>
        <span>{zoom * 100}%</span>
        <IconButton label="放大 PDF" disabled={zoom >= 4} onClick={() => changeZoom(zoom + 0.25)}>
          <Plus size={16} />
        </IconButton>
      </footer>
    </main>
  );
}
