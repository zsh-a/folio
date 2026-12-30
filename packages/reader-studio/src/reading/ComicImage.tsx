import { thumbnailSource } from "./thumbnailSource";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReaderBook, ReaderLocator, ReaderSection } from "@folio/reader-core";
import { readSectionImage } from "../content/readerContent";
import { mediaCache, readerImage } from "../content/imageVariants";
import { PdfProgressThumbnail } from "../navigation/PdfProgressThumbnail";
import { comicCrop } from "./comicCrop";
import { renderComicPdf } from "./comicPdf";
import "./comic-surface.css";

export interface ComicPage {
  section: ReaderSection;
  index: number;
  count: number;
}

function imageCount(section: ReaderSection) {
  if (section.kind === "pdf-page") return 1;
  if (section.contentInfo?.imageCount !== undefined) return section.contentInfo.imageCount;
  if (section.imageUrl) return 1;
  if (!section.html) return 0;
  return new DOMParser().parseFromString(section.html, "text/html").querySelectorAll("img[src]")
    .length;
}

export function useComicPages(book: ReaderBook, locator?: ReaderLocator) {
  const pages = useMemo(
    () =>
      book.sections.flatMap((section) => {
        const count = imageCount(section);
        return Array.from({ length: count }, (_, index) => ({ section, index, count }));
      }),
    [book.sections],
  );
  const sectionId = locator?.sectionId;
  const index = locator?.imageAnchor?.index ?? 0;
  const current = useMemo(() => {
    const first = pages.findIndex((page) => page.section.id === sectionId);
    if (first < 0) return 0;
    return first + Math.min(index, pages[first]!.count - 1);
  }, [pages, sectionId, index]);
  return { pages, current };
}

function loadPage(
  book: ReaderBook,
  page: ComicPage,
  edge: number,
  signal: AbortSignal,
  preload = false,
) {
  return readerImage(
    book.id,
    `${page.section.id}:${page.index}`,
    edge,
    (request) => readSectionImage(page.section, page.index, request),
    signal,
    preload,
    edge === 256
      ? thumbnailSource(book, `image-${page.section.order}-${page.index}-256`)
      : undefined,
  );
}

/** Prefetch adjacent display variants, never the original image or PDF bitmap. */
export function useComicPreload(
  book: ReaderBook,
  pages: readonly ComicPage[],
  indexes: readonly number[],
  edge: number,
) {
  const targets = indexes.join(",");
  const preheat = useEffectEvent(async (page: ComicPage, signal: AbortSignal) => {
    if (page.section.kind === "pdf-page") await renderComicPdf(book, page.section, edge, signal);
    else if (edge > 0) await loadPage(book, page, edge, signal, true);
  });
  useEffect(() => {
    const controller = new AbortController();
    for (const target of indexes) {
      const page = pages[target];
      if (page)
        void preheat(page, controller.signal).catch(() => {
          /* A visible request retries. */
        });
    }
    return () => controller.abort();
  }, [book.id, pages, targets, edge]);
}

interface Props {
  book: ReaderBook;
  page: ComicPage;
  position: number;
  thumb?: boolean;
  priority?: number;
  pixels?: number;
  crop?: boolean;
  edge: number;
  alt: string;
  onSize?: (position: number, ratio: number, originalRatio: number) => void;
}

export function ComicImage(props: Props) {
  const { book, page, thumb } = props;
  return (
    <span className="reader-comic-surface">
      {thumb && page.section.kind === "pdf-page" ? (
        <PdfProgressThumbnail
          book={book}
          pageNumber={page.section.pageNumber ?? page.section.order + 1}
          width={props.edge / 2}
          height={props.edge / 2}
          visible
        />
      ) : (
        <Surface key={`${book.id}:${page.section.id}:${page.index}`} {...props} />
      )}
    </span>
  );
}

function Surface({
  book,
  page,
  edge,
  position,
  alt,
  onSize,
  crop,
  thumb,
  priority = 3,
  pixels,
}: Props) {
  const pdf = page.section.kind === "pdf-page";
  const canvas = useRef<HTMLCanvasElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [url, setUrl] = useState<string>();
  const [ratio, setRatio] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [bounds, setBounds] = useState<ReturnType<typeof comicCrop>>(null);
  useEffect(() => {
    const surface = canvas.current;
    if (surface)
      return () => {
        mediaCache.free(surface);
        surface.width = surface.height = 0;
      };
  }, []);
  const load = useEffectEvent(async (signal: AbortSignal) => {
    // A sharper previous surface can stay in the overscan window if it fits
    // the current budget. Avoid spending a render slot downsampling it.
    if (
      pdf &&
      canvas.current &&
      ratio &&
      priority < 2 &&
      canvas.current.width * canvas.current.height <= (pixels ?? 0) &&
      Math.max(canvas.current.width, canvas.current.height) >= edge
    )
      return;
    if (pdf && canvas.current) {
      const size = await renderComicPdf(
        book,
        page.section,
        edge,
        signal,
        canvas.current,
        priority,
        pixels,
      );
      signal.throwIfAborted();
      setRatio(size);
      return;
    }
    const blob = await loadPage(book, page, edge, signal, priority < 2);
    signal.throwIfAborted();
    if (!blob) throw new Error("找不到这张图片");
    const next = URL.createObjectURL(blob);
    const preview = new Image();
    const abort = () => preview.removeAttribute("src");
    signal.addEventListener("abort", abort, { once: true });
    try {
      preview.src = next;
      await preview.decode();
      signal.throwIfAborted();
      setUrl(next);
      setRatio(preview.naturalWidth / preview.naturalHeight);
    } catch (error) {
      URL.revokeObjectURL(next);
      throw error;
    } finally {
      signal.removeEventListener("abort", abort);
    }
  });
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    void load(controller.signal).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [page.section, edge, attempt]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  const report = useEffectEvent((value: number) => onSize?.(position, value, ratio));
  useLayoutEffect(() => {
    if (!ratio || thumb) return;
    const media = canvas.current ?? image.current;
    if (!media) return;
    const area = crop ? comicCrop(page.section, page.index, media) : null;
    setBounds(area);
    report(area ? (ratio * area.width) / area.height : ratio);
  }, [page, ratio, crop, position, thumb, url]);

  const style = bounds
    ? {
        width: `${100 / bounds.width}%`,
        height: `${100 / bounds.height}%`,
        transform: `translate(${-100 * bounds.x}%, ${-100 * bounds.y}%)`,
      }
    : undefined;
  return (
    <>
      {pdf ? (
        <canvas ref={canvas} role="img" aria-label={alt} style={style} />
      ) : url ? (
        <img
          ref={image}
          decoding="async"
          src={url}
          alt={alt}
          draggable={false}
          style={style}
          onError={() => setFailed(true)}
        />
      ) : null}
      {failed ? (
        thumb ? (
          <span className="reader-comic-missing">无法预览</span>
        ) : (
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            加载失败，重试
          </button>
        )
      ) : !thumb && !ratio ? (
        <span role="status">正在加载…</span>
      ) : null}
    </>
  );
}
