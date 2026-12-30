import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { ReaderBook, ReaderLocator, ReaderSection } from "@folio/reader-core";
import { readSectionImage } from "../content/readerContent";
import { readerImage } from "../content/imageVariants";

interface Page {
  section: ReaderSection;
  index: number;
  count: number;
}
export function useComicPages(book: ReaderBook, locator?: ReaderLocator) {
  const pages = useMemo(
    () =>
      book.sections.flatMap((section) => {
        const count =
          section.contentInfo?.imageCount ??
          (section.imageUrl
            ? 1
            : section.html
              ? new DOMParser()
                  .parseFromString(section.html, "text/html")
                  .querySelectorAll("img[src]").length
              : 0);
        return Array.from({ length: count }, (_, index) => ({ section, index, count }));
      }),
    [book.sections],
  );
  const section = locator?.sectionId;
  const index = locator?.imageAnchor?.index ?? 0;
  const current = useMemo(
    () =>
      Math.max(
        0,
        pages.findIndex((page) => page.section.id === section && page.index === index),
      ),
    [pages, section, index],
  );
  return { pages, current };
}

function loadPage(bookId: string, page: Page, edge: number, signal: AbortSignal, preload = false) {
  return readerImage(
    bookId,
    `${page.section.id}:${page.index}`,
    edge,
    (request) => readSectionImage(page.section, page.index, request),
    signal,
    preload,
  );
}

/** Prefetch only the display variant of the adjacent spreads. Never pin their original images. */
export function useComicPreload(
  bookId: string,
  pages: Page[],
  current: number,
  spread: boolean,
  edge: number,
) {
  useEffect(() => {
    const controller = new AbortController();
    const step = spread ? 2 : 1;
    for (const item of [
      ...pages.slice(current + step, current + step * 2),
      ...pages.slice(Math.max(0, current - step), current),
    ])
      void loadPage(bookId, item, edge, controller.signal, true).catch(() => {
        /* A visible request retries. */
      });
    return () => controller.abort();
  }, [bookId, pages, current, spread, edge]);
}

export function ComicImage({
  bookId,
  page,
  edge,
  alt,
  style,
  onLoad,
}: {
  bookId: string;
  page: Page;
  /** Zero requests the unmodified source for zooming. */
  edge: number;
  alt: string;
  style?: CSSProperties | undefined;
  onLoad?: () => void;
}) {
  const [source, setSource] = useState<Blob>();
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    void loadPage(bookId, page, edge, controller.signal).then(
      (blob) => {
        if (controller.signal.aborted) return;
        if (blob) setSource(blob);
        else setFailed(true);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [bookId, page, edge, attempt]);

  // Retain the fitted preview while fetching the original for a zoom gesture.
  useEffect(() => {
    if (!source) return;
    const next = URL.createObjectURL(source);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [source]);
  if (failed)
    return edge === 256 ? (
      <span className="reader-comic-missing">无法预览</span>
    ) : (
      <button
        type="button"
        onClick={() => {
          setSource(undefined);
          setUrl(undefined);
          setAttempt((n) => n + 1);
        }}
      >
        图片加载失败，重试
      </button>
    );
  if (!url)
    return edge === 256 ? (
      <span className="reader-comic-missing" aria-hidden="true" />
    ) : (
      <span role="status">正在加载图片…</span>
    );
  return (
    <img
      decoding="async"
      src={url}
      alt={alt}
      draggable={false}
      style={style}
      onLoad={onLoad}
      onError={() => setFailed(true)}
    />
  );
}
