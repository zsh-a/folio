import { createLocator, type ReaderLocator } from "@folio/reader-core";
import type { ComicPage } from "./ComicImage";

export interface ComicSize {
  ratio: number;
  original: number;
}
export type ComicSizes = ReadonlyMap<number, ComicSize>;
export interface Spread {
  start: number;
  end: number;
}

// Use the same partition in both directions, including when turning from an
// unpaired last page or jumping straight to the second half of a spread.
export function comicSpreads(pages: ComicPage[], sizes: ComicSizes, cover: boolean, rtl: boolean) {
  const groups: Spread[] = [];
  const first = rtl ? "right" : "left";
  const side = (i: number) => pages[i]?.section.pageSide;
  const alone = (i: number) =>
    (i === 0 && cover) ||
    side(i) === "center" ||
    (sizes.get(i)?.original ?? pages[i]?.section.pageAspectRatio ?? 0) > 1;
  for (let i = 0; i < pages.length;) {
    const pair =
      i + 1 < pages.length &&
      !alone(i) &&
      !alone(i + 1) &&
      (!side(i) || side(i) === first) &&
      side(i + 1) !== first;
    const group = { start: i, end: i + Number(pair) };
    groups.push(group);
    if (pair) groups.push(group);
    i = group.end + 1;
  }
  return groups;
}

export function comicLocator(page: ComicPage, x = 0.5, y = 0): ReaderLocator {
  const anchor = { x, y };
  if (page.section.kind === "pdf-page")
    return { ...createLocator(page.section, y), pageAnchor: anchor };
  return {
    ...createLocator(page.section, (page.index + y) / page.count),
    imageAnchor: { index: page.index, ...anchor },
  };
}

export interface ComicFrame {
  index: number;
  left: number;
  top: number;
  width: number;
  height: number;
}
export function comicGeometry(
  pages: ComicPage[],
  sizes: ComicSizes,
  options: {
    start: number;
    end: number;
    viewportWidth: number;
    viewportHeight: number;
    rtl: boolean;
    zoom: number;
    continuous: boolean;
    strip: boolean;
    fitWidth: boolean;
  },
) {
  const { start, end, viewportWidth, viewportHeight, rtl, zoom, continuous, strip, fitWidth } =
    options;
  const ratio = (i: number) => sizes.get(i)?.ratio ?? pages[i]!.section.pageAspectRatio ?? 2 / 3;
  const frames: ComicFrame[] = [];
  const stageWidth = viewportWidth * zoom;
  if (continuous) {
    let top = 0;
    for (let i = 0; i < pages.length; i++) {
      const aspect = ratio(i);
      const width =
        strip || fitWidth ? stageWidth : Math.min(stageWidth, viewportHeight * aspect * zoom);
      const height = Math.max(1, Math.round(width / aspect));
      frames.push({ index: i, left: (stageWidth - width) / 2, top, width, height });
      top += height + (strip ? 0 : 12);
    }
    return { frames, width: stageWidth, height: Math.max(viewportHeight, top - (strip ? 0 : 12)) };
  }
  if (!pages[start]) return { frames, width: stageWidth, height: viewportHeight };
  const combined = ratio(start) + (end === start ? 0 : ratio(end));
  const height = fitWidth
    ? stageWidth / combined
    : Math.min(stageWidth / combined, viewportHeight * zoom);
  const width = height * combined;
  // Do not pad a zoomed portrait sheet out to the width of a landscape monitor.
  const contentWidth = Math.max(viewportWidth, width);
  let left = (contentWidth - width) / 2;
  for (let i = start; i <= end; i++) {
    const index = rtl ? end - (i - start) : i;
    const w = height * ratio(index);
    frames.push({ index, left, top: Math.max(0, (viewportHeight - height) / 2), width: w, height });
    left += w;
  }
  return { frames, width: contentWidth, height: Math.max(viewportHeight, height) };
}

export function pageAt(frames: ComicFrame[], y: number) {
  let low = 0,
    high = frames.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (frames[mid]!.top <= y) low = mid;
    else high = mid - 1;
  }
  return low;
}
