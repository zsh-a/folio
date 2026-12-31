import { thumbnailSource } from "../reading/thumbnailSource";
import type { ReaderBook } from "@folio/reader-core";
import { BookJacket, jacketColor } from "./BookJacket";
import { useEffect, useRef, useState } from "react";
import { readerRuntime } from "../runtime/readerRuntimeCore";
import { fileFromSource } from "../persistence/restore";
import { readerImage } from "../content/imageVariants";
import { PdfProgressThumbnail } from "../navigation/PdfProgressThumbnail";

export function BookCover({ book }: { book: ReaderBook }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [loadedCover, setLoadedCover] = useState<string>();
  const preferred = book.shelf?.cover ?? book.coverUrl;
  const format = book.source.format;
  const archive = !preferred && !!book.source.ref && (format === "epub" || format === "cbz");
  const pdf = !preferred && format === "pdf";
  const cover = preferred ?? loadedCover;
  useEffect(() => {
    if ((!pdf && !archive) || !ref.current) return;
    const observer = new IntersectionObserver(([item]) => setVisible(!!item?.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [pdf, archive]);
  useEffect(() => {
    const runtime = readerRuntime();
    if (!archive || !visible || !runtime) return;
    const controller = new AbortController();
    const { signal } = controller;
    let current: string | undefined;
    void readerImage(
      book.id,
      "cover",
      512,
      async (request) => {
        const { archiveCover } = await import("../adapters/readerArchiveAdapters");
        const file = await fileFromSource(runtime, book);
        if (!file || request.aborted) return;
        return archiveCover(file, format, request);
      },
      signal,
      false,
      thumbnailSource(book, "cover-512"),
    )
      .then((blob) => {
        if (!blob || signal.aborted) return;
        current = URL.createObjectURL(blob);
        setLoadedCover(current);
      })
      .catch(() => {
        /* Missing originals still have a title jacket. */
      });
    return () => {
      controller.abort();
      if (current) URL.revokeObjectURL(current);
      setLoadedCover(undefined);
    };
  }, [archive, format, visible, book]);
  return (
    <span
      aria-hidden="true"
      ref={ref}
      className="shelf-cover"
      data-long={book.title.length > 10 || undefined}
      style={{ backgroundColor: jacketColor(book.title) }}
    >
      {cover ? (
        <img src={cover} loading="lazy" decoding="async" alt="" />
      ) : (
        <>
          <b>{book.title}</b>
          <BookJacket title={book.title} />
          {book.author && <small>{book.author}</small>}
          {pdf && visible && (
            <PdfProgressThumbnail
              cover
              visible
              book={book}
              pageNumber={1}
              width={156}
              height={210}
            />
          )}
        </>
      )}
    </span>
  );
}
