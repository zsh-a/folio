import { thumbnailSource } from "../reading/thumbnailSource";
import type { ReaderBook } from "@folio/reader-core";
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
  const colors = [
    "#21473f",
    "#a14332",
    "#293f61",
    "#594139",
    "#56384b",
    "#23536a",
    "#803e49",
    "#3d5040",
  ];
  const seed = Array.from(book.title).reduce(
    (sum, char) => (sum * 31 + char.codePointAt(0)!) >>> 0,
    0,
  );
  const color = colors[(seed >>> 6) % colors.length];
  const jacket = (seed >>> 11) % 5;
  return (
    <span
      aria-hidden="true"
      ref={ref}
      className="shelf-cover"
      data-long={book.title.length > 10 || undefined}
      style={{ backgroundColor: color }}
    >
      {cover ? (
        <img src={cover} loading="lazy" decoding="async" alt="" />
      ) : (
        <>
          <b>{book.title}</b>
          <svg viewBox="0 0 160 134" preserveAspectRatio="xMidYMax slice" fill="none">
            {jacket === 3 ? (
              <g>
                <path d="M0 41Q70 30 97 134H0Z" fill="#e6a162" />
                <path d="M160 16Q72 41 38 134H160Z" fill="#eedab4" />
                <path d="M160 88Q99 83 70 134H160Z" fill="#233835" />
              </g>
            ) : jacket === 4 ? (
              <g>
                {Array.from({ length: 9 }, (_, i) => (
                  <path
                    key={i}
                    stroke="#fae6c5"
                    opacity={0.9 - i * 0.06}
                    strokeWidth={3}
                    d={`M${16 + i * 8} 134v-54a45 45 0 0 1 90 0v54`}
                  />
                ))}
              </g>
            ) : (
              <circle cx={seed % 2 ? 112 : 47} cy="43" r="25" fill="#f6c579" opacity=".93" />
            )}
            {jacket === 0 ? (
              <g>
                <path d="M0 97L65 30L160 90V134H0Z" fill="#101f22" opacity=".8" />
                <path d="M0 116L124 52L160 94V134H0Z" fill="#f6d8a8" opacity=".65" />
                <path d="M0 80L160 128V134H0Z" fill="#172126" />
              </g>
            ) : (
              jacket < 3 &&
              Array.from({ length: 18 }, (_, i) => (
                <path
                  key={i}
                  d={
                    jacket === 1
                      ? `M-24 ${52 + i * 5} Q36 ${96 + i * 6} 82 ${59 + i * 4} T192 ${39 + i * 6}`
                      : `M${i * 8 - 118} 151 A76 92 0 0 1 ${i * 8 + 34} 151`
                  }
                  stroke="#fae6c5"
                  strokeWidth="1.2"
                  opacity={0.96 - i * 0.027}
                />
              ))
            )}
          </svg>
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
