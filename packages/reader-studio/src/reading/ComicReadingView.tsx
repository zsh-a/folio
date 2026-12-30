import { comicRasterPlan } from "./mediaBudget";
import { useComicMotion } from "./useComicMotion";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReaderBook } from "@folio/reader-core";
import { Button } from "@folio/react";
import { reader, getReaderState } from "../state/store";
import { useReader } from "../state/useReader";
import { ComicImage, useComicPages, useComicPreload } from "./ComicImage";
import { useComicGestures } from "./useComicGestures";
import { ComicControls, type ComicPreferences } from "./ComicControls";
import { comicGeometry, comicLocator, comicSpreads, pageAt, type ComicSize } from "./comicLayout";
import { clamp } from "./readerPresentation";

function useViewport() {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth,
        height = element.clientHeight;
      if (!width || !height) return;
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { viewport, ...size };
}

export function ComicReadingView({ book, toggle }: { book: ReaderBook; toggle: () => void }) {
  const preferences = useReader((s) => s.settings.books?.[book.id]);
  const locator = useReader((s) => s.progressByBook[book.id]?.locator);
  const navigation = useReader((s) => s.navigationSequence);
  const { pages, current } = useComicPages(book, locator);
  const { viewport, width, height } = useViewport();
  const [zoom, setZoom] = useState(1);
  const [panel, setPanel] = useState<"pages" | "settings" | null>(null);
  const [sizes, setSizes] = useState(() => new Map<number, ComicSize>());
  const [forward, setForward] = useState(true);
  const direction = preferences?.direction ?? book.rendition?.direction ?? "ltr";
  const rtl = direction === "rtl";
  const fit = preferences?.fit ?? "page";
  const layout =
    preferences?.comicLayout ??
    ((preferences?.spread ?? book.rendition?.spread === "both") ? "spread" : "single");
  const cover = preferences?.coverAlone ?? true;
  const crop = preferences?.comicCrop ?? false;
  const continuous = layout === "strip" || layout === "scroll";
  const spread = layout === "spread" && width >= 560 && width >= height * 1.1;
  const groups = useMemo(
    () => (spread ? comicSpreads(pages, sizes, cover, rtl) : []),
    [pages, sizes, spread, cover, rtl],
  );
  const { start, end } = groups[current] ?? { start: current, end: current };
  const from = continuous ? 0 : start,
    to = continuous ? pages.length - 1 : end;
  const stage = useMemo(
    () =>
      comicGeometry(pages, sizes, {
        start: from,
        end: to,
        zoom,
        viewportWidth: width,
        viewportHeight: height,
        rtl,
        continuous,
        strip: layout === "strip",
        fitWidth: fit === "width",
      }),
    [pages, sizes, from, to, zoom, width, height, rtl, continuous, layout, fit],
  );
  const { frames } = stage;
  // Imported and restored percentages are text/section based. Display the last
  // visible leaf, without replacing its precise locator with an end-of-page anchor.
  useEffect(() => {
    if (!pages[current] || !width) return;
    const progress = getReaderState().progressByBook[book.id];
    const percent = (end + 1) / pages.length;
    if (progress && progress.percentage !== percent) reader.setLocator(progress.locator, percent);
  }, [book.id, pages, width, end, current]);
  const motion = useComicMotion(continuous);
  const pendingScroll = useRef<number | null>(null);
  const cancelScroll = useCallback(() => {
    if (pendingScroll.current !== null) cancelAnimationFrame(pendingScroll.current);
    pendingScroll.current = null;
  }, []);
  const report = useCallback((i: number, ratio: number, original: number) => {
    if (!(ratio > 0 && Number.isFinite(ratio))) return;
    setSizes((old) => {
      const prev = old.get(i);
      if (prev?.ratio === ratio && prev.original === original) return old;
      return new Map(old).set(i, { ratio, original });
    });
  }, []);
  const patch = (value: ComicPreferences) => {
    const books = getReaderState().settings.books;
    reader.setSettings({ books: { ...books, [book.id]: { ...books?.[book.id], ...value } } });
    if (value.fit || value.comicLayout) setZoom(1);
  };
  const go = (i: number, remember = false) => {
    const page = pages[i];
    if (!page) return;
    cancelScroll();
    setForward(i >= current);
    setZoom(1);
    reader.seekLocator(comicLocator(page), ((groups[i]?.end ?? i) + 1) / pages.length, remember);
  };
  const step = (delta: number) => {
    if (delta > 0) go(end + 1);
    else if (start > 0) go(groups[start - 1]?.start ?? start - 1);
  };
  const probe = Math.min(140, height * 0.32);
  const prior = useRef<{ zoom: number; navigation: number } | null>(null);
  // Keep a normalized page point stable as page measurements arrive. A gesture
  // handles its own pivot; a seek takes precedence over a simultaneous zoom reset.
  useLayoutEffect(() => {
    const el = viewport.current;
    const previous = prior.current;
    prior.current = { zoom, navigation };
    if (!el || !height || !width || !frames.length) return;
    if (previous && previous.zoom !== zoom && previous.navigation === navigation) return;
    cancelScroll();
    const frame = continuous ? frames[current] : frames.find((f) => f.index === current);
    if (!frame) return;
    const anchor = locator?.pageAnchor ?? locator?.imageAnchor;
    const y = anchor?.y ?? 0;
    const x = anchor?.x ?? 0.5;
    const top = frame.top + (y > 0 ? frame.height * y - probe : 0);
    el.scrollTo({ left: frame.left + frame.width * x - width / 2, top, behavior: "instant" });
  }, [stage, navigation]);
  const capture = useCallback(() => {
    cancelScroll();
    const el = viewport.current;
    if (!el || !width || !height || !frames.length) return;
    const line = el.scrollTop + probe;
    const last =
      continuous && el.scrollHeight > height && el.scrollHeight - height - el.scrollTop < 1;
    const frame = continuous
      ? frames[last ? frames.length - 1 : pageAt(frames, line)]
      : frames.find((f) => f.index === current);
    if (!frame) return;
    const index = frame.index;
    const x = clamp((el.scrollLeft + width / 2 - frame.left) / frame.width, 0, 1);
    const y = clamp((line - frame.top) / frame.height, 0, 1);
    if (index !== current) setForward(index > current);
    const anchor = locator?.pageAnchor ?? locator?.imageAnchor;
    const fitted = !continuous && el.scrollHeight <= height + 1 && el.scrollWidth <= width + 1;
    // Fit-to-page doesn't move a previously saved point within the page.
    const target =
      fitted && anchor && locator
        ? locator
        : comicLocator(pages[index]!, fitted ? 0.5 : x, fitted ? 0 : y);
    reader.setLocator(target, ((continuous ? index : end) + 1) / pages.length);
  }, [
    cancelScroll,
    viewport,
    width,
    height,
    frames,
    continuous,
    pages,
    current,
    end,
    locator,
    probe,
  ]);
  useEffect(() => {
    window.addEventListener("folio-reader-capture-progress", capture);
    return () => {
      window.removeEventListener("folio-reader-capture-progress", capture);
      cancelScroll();
    };
  }, [capture, cancelScroll]);
  const onScroll = () => {
    if (viewport.current) motion.sample(viewport.current.scrollTop);
    if (pendingScroll.current === null) pendingScroll.current = requestAnimationFrame(capture);
  };
  const zoomAtCenter = useComicGestures(viewport, {
    zoom,
    setZoom,
    rtl,
    continuous,
    step,
    toggle,
    interact: cancelScroll,
    disabled: !!panel || !pages.length,
  });
  const currentFrame = frames[continuous ? current : 0];
  const visible =
    continuous && currentFrame
      ? frames.slice(
          pageAt(frames, currentFrame.top - height * 2),
          pageAt(frames, currentFrame.top + currentFrame.height + height * 2) + 1,
        )
      : frames;
  const point = locator?.pageAnchor ?? locator?.imageAnchor;
  const top = currentFrame
    ? Math.max(0, currentFrame.top + currentFrame.height * (point?.y ?? 0) - probe)
    : 0;
  const plan = (frame: (typeof frames)[number]) =>
    comicRasterPlan(
      frame.width,
      frame.height,
      width,
      window.devicePixelRatio,
      visible.length,
      !continuous || (frame.top < top + height + 80 && frame.top + frame.height > top - 80),
      motion.fast,
    );
  const next = end + 1;
  const adjacent = forward ? [next, next + 1, start - 1] : [start - 1, start - 2, next];
  useComicPreload(
    book,
    pages,
    continuous || !width ? [] : adjacent.filter((i) => i >= 0 && i < pages.length),
    currentFrame ? plan(currentFrame).edge : 1024,
  );

  if (!pages.length)
    return (
      <div className="reader-media-error">
        这本读物没有可单独浏览的图片。
        <Button onClick={() => patch({ comic: false })}>返回正文阅读</Button>
      </div>
    );
  return (
    <section className="reader-comic" aria-label="漫画阅读器">
      <div
        ref={viewport}
        className="reader-comic-viewport"
        tabIndex={0}
        onScroll={onScroll}
        style={{ touchAction: zoom > 1 ? "pan-x pan-y" : "pan-y" }}
        aria-label="漫画画面，轻触两侧翻页，轻触中央显示工具，双击缩放"
      >
        <div className="reader-comic-pages" style={{ width: stage.width, height: stage.height }}>
          {!!width &&
            visible.map((frame) => {
              const page = pages[frame.index]!;
              const { edge, priority, pixels } = plan(frame);
              const original =
                zoom > 1 && priority > 1 && !motion.fast && page.section.kind !== "pdf-page";
              return (
                <div
                  key={frame.index}
                  data-comic-index={frame.index}
                  className="reader-comic-frame"
                  style={{
                    width: frame.width,
                    height: frame.height,
                    top: frame.top,
                    left: frame.left,
                  }}
                >
                  <ComicImage
                    book={book}
                    page={page}
                    position={frame.index}
                    crop={crop}
                    edge={original ? 0 : edge}
                    priority={priority}
                    pixels={pixels}
                    alt={`第 ${frame.index + 1} 页 · ${page.section.label}`}
                    onSize={report}
                  />
                </div>
              );
            })}
        </div>
      </div>
      <ComicControls
        {...{
          book,
          pages,
          current,
          start,
          end,
          rtl,
          layout,
          fit,
          crop,
          cover,
          zoom,
          panel,
          setPanel,
          patch,
          step,
          toggle,
        }}
        onZoom={zoomAtCenter}
        jump={(index) => go(index, true)}
      />
    </section>
  );
}
