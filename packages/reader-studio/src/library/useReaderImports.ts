import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { protectLocalData } from "@folio/react";
import {
  importReaderExportBundle,
  importReaderFile,
  indexBook,
  type ReaderRuntime,
} from "../runtime";
import { getReaderState, reader } from "../state/store";
import { readerImportErrorMessage } from "../reading/readerPresentation";
import { isAbortError, persistReaderSnapshot } from "../workbench/useReaderRuntime";
import type { ImportFailure, ImportJob } from "../workbench/ReaderChrome";
import type { ReaderBook } from "@folio/reader-core";
import { LARGE_IMPORT_BYTES } from "./importDigest";

interface PreviewPosition {
  page?: number;
  zoom?: number;
}
export interface ImportPreview {
  readonly book: ReaderBook;
  readonly onMove: (position: PreviewPosition) => void;
}

export function useReaderImports(
  runtime: ReaderRuntime | null,
  setNotice: Dispatch<SetStateAction<string | null>>,
) {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const importAbortRef = useRef<AbortController | null>(null);
  const importDismissRef = useRef<number | null>(null);
  const [importJob, setImportJob] = useState<ImportJob | null>(null);
  const cancelImport = useCallback(() => {
    importAbortRef.current?.abort();
  }, []);

  useEffect(
    () => () => {
      importAbortRef.current?.abort();
      if (importDismissRef.current !== null) window.clearTimeout(importDismissRef.current);
    },
    [],
  );

  const importFiles = useCallback(
    async (files: ReadonlyArray<File>) => {
      if (runtime === null || files.length === 0 || importAbortRef.current !== null) return false;
      if (importDismissRef.current !== null) {
        window.clearTimeout(importDismissRef.current);
        importDismissRef.current = null;
      }
      const controller = new AbortController();
      importAbortRef.current = controller;
      setImportJob({
        total: files.length,
        completed: 0,
        current: "",
        cancelled: false,
        settled: false,
        errors: 0,
        failedFiles: [],
      });
      let errors = 0;
      let completed = 0;
      let duplicates = 0;
      const failedFiles: ImportFailure[] = [];
      for (const file of files) {
        if (controller.signal.aborted) break;
        setImportJob(
          (previous) =>
            previous && { ...previous, current: file.name, progress: 0, committing: false },
        );
        const position: PreviewPosition = {};
        try {
          const isExportBundle =
            /\.json$/iu.test(file.name) ||
            file.type.toLocaleLowerCase().startsWith("application/json");
          const book = isExportBundle
            ? await importReaderExportBundle(runtime, file, controller.signal)
            : await importReaderFile(runtime, file, controller.signal, getReaderState().library, {
                onProgress(bytes) {
                  if (file.size >= LARGE_IMPORT_BYTES)
                    setImportJob((job) => job && { ...job, progress: bytes / file.size });
                },
                ...(files.length === 1 && {
                  onPreview(book: ReaderBook) {
                    setPreview({ book, onMove: (change) => Object.assign(position, change) });
                  },
                }),
              });
          controller.signal.throwIfAborted();
          setImportJob((job) => job && { ...job, committing: true });
          const added = reader.addBook(book);
          if (position.page || position.zoom) {
            const id = getReaderState().activeBookId!;
            if (position.page) reader.openBook(id, book.sections[position.page - 1]!.id, false);
            if (position.zoom) {
              const books = getReaderState().settings.books;
              reader.setSettings({
                books: {
                  ...books,
                  [id]: {
                    ...books?.[id],
                    pdfMode: "original",
                    pdfZoomMode: "custom",
                    pdfZoom: position.zoom,
                  },
                },
              });
            }
          }
          setPreview(null);
          await persistReaderSnapshot(runtime, { durableLibrary: true, strict: true });
          void protectLocalData();
          if (added) {
            await indexBook(runtime, book, controller.signal);
            setNotice(
              isExportBundle
                ? `${book.title} 已从 Export Bundle 加入书库`
                : `${book.title} 已加入书库`,
            );
          } else {
            duplicates++;
            setNotice(`${file.name} 已在书库`);
          }
        } catch (reason) {
          if (isAbortError(reason)) break;
          errors += 1;
          const message = readerImportErrorMessage(reason);
          failedFiles.push({ file, error: message });
          setNotice(message);
        } finally {
          setPreview(null);
          if (!controller.signal.aborted) completed += 1;
          setImportJob((previous) =>
            previous === null
              ? previous
              : {
                  ...previous,
                  completed: controller.signal.aborted ? previous.completed : completed,
                  current: "",
                  errors,
                  failedFiles: [...failedFiles],
                },
          );
        }
      }
      const cancelled = controller.signal.aborted;
      if (cancelled) {
        for (const file of files.slice(completed)) {
          if (!failedFiles.some((failure) => failure.file === file)) {
            failedFiles.push({ file, error: "导入已取消" });
          }
        }
      }
      setImportJob((previous) =>
        previous === null
          ? previous
          : {
              ...previous,
              completed,
              current: "",
              cancelled,
              settled: true,
              errors,
              failedFiles: [...failedFiles],
            },
      );
      importAbortRef.current = null;
      const importNotice = cancelled
        ? "导入已取消"
        : errors > 0
          ? `导入完成，${errors} 个文件失败`
          : duplicates > 0
            ? `导入完成 · ${duplicates} 个文件已在书库`
            : "导入完成";
      setNotice(importNotice);
      importDismissRef.current = window.setTimeout(
        () => {
          setNotice((current) => (current === importNotice ? null : current));
          setImportJob(null);
          importDismissRef.current = null;
        },
        cancelled && failedFiles.length > 0
          ? 12_000
          : cancelled
            ? 1800
            : errors > 0
              ? 12_000
              : 2400,
      );
      return !cancelled && errors === 0;
    },
    [runtime, setNotice],
  );

  const retryFailedImports = useCallback(() => {
    const files = importJob?.failedFiles.map((failure) => failure.file) ?? [];
    if (files.length === 0 || importAbortRef.current !== null) return;
    setImportJob(null);
    setNotice(`正在重试 ${files.length} 个失败文件`);
    void importFiles(files);
  }, [importFiles, importJob, setNotice]);

  useEffect(() => {
    const containsFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");
    const over = (event: DragEvent) => {
      if (containsFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!containsFiles(event)) return;
      if (event.defaultPrevented) return;
      event.preventDefault();
      if (!event.dataTransfer?.files.length) return;
      void importFiles([...event.dataTransfer.files]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [importFiles]);

  return { importJob, preview, importFiles, retryFailedImports, cancelImport };
}
