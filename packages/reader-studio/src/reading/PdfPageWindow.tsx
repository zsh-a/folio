import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ReaderSection } from "@folio/reader-core";
import type { PdfMode } from "../state/model";
import { pageRatio } from "./pdfGeometry";

interface WindowProps {
  sections: readonly ReaderSection[];
  active: number;
  zoom: number;
  mode: PdfMode;
  compact: boolean;
  children: (section: ReaderSection) => ReactNode;
}

export function PdfPageWindow(props: WindowProps) {
  if (props.sections.length > 24 || props.mode === "flow") return <VirtualPages {...props} />;
  return (
    <div
      className="reader-pdf-pages"
      aria-label="PDF 连续页面"
      style={{ width: `${props.zoom * 100}%` }}
    >
      {props.sections.map(props.children)}
    </div>
  );
}

/** Mount the jump destination in the same commit as the navigation request.
 * ReadingView can then use the real section, even for a distant link or bookmark. */
function VirtualPages({ sections, active, zoom, mode, compact, children }: WindowProps) {
  const root = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ width: 720, gap: 0, top: 0 });
  const getScrollElement = useCallback(
    () => root.current?.closest<HTMLElement>(".reader-reading-scroll") ?? null,
    [],
  );
  const firstRatio = sections[0]?.pageAspectRatio ?? 1 / Math.SQRT2;
  const virtualizer = useVirtualizer({
    count: sections.length,
    getScrollElement,
    scrollMargin: layout.top,
    gap: layout.gap,
    overscan: 2,
    // Until paragraphs are measured, budget about 800 full-width characters
    // at the default 18px / 1.75 leading, plus paragraph breaks.
    estimateSize: (index) =>
      mode === "flow"
        ? Math.ceil((800 * 18) / layout.width) * (18 * 1.75) + 100
        : (compact || mode === "smart" ? 0 : 40) +
          (layout.width - 2) / pageRatio(sections[index]!, firstRatio),
    rangeExtractor: useCallback(
      (range: Parameters<typeof defaultRangeExtractor>[0]) => {
        const indexes = defaultRangeExtractor(range);
        if (!indexes.includes(active)) indexes.push(active);
        return indexes.sort((a, b) => a - b);
      },
      [active],
    ),
  });

  useLayoutEffect(() => {
    const list = root.current;
    const scroll = getScrollElement();
    if (!list || !scroll) return;
    const measure = () => {
      const width = list.clientWidth;
      if (!width) return;
      const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
      const top = Math.round(
        list.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop,
      );
      setLayout((previous) =>
        previous.width === width && previous.gap === gap && previous.top === top
          ? previous
          : { width, gap, top },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    observer.observe(scroll);
    return () => observer.disconnect();
  }, [getScrollElement, zoom, mode, compact]);

  useLayoutEffect(() => {
    virtualizer.measure();
    for (const child of root.current?.children ?? []) virtualizer.measureElement(child);
    root.current?.dispatchEvent(new Event("folio-reader-content-ready", { bubbles: true }));
  }, [virtualizer, layout.width, sections, mode, compact]);

  return (
    <div
      ref={root}
      className="reader-pdf-pages"
      aria-label="PDF 连续页面"
      style={{ width: `${zoom * 100}%`, position: "relative", height: virtualizer.getTotalSize() }}
    >
      {virtualizer.getVirtualItems().map((item) => (
        <div
          key={item.key}
          data-index={item.index}
          ref={virtualizer.measureElement}
          style={{ position: "absolute", top: item.start - layout.top, left: 0, width: "100%" }}
        >
          {children(sections[item.index]!)}
        </div>
      ))}
    </div>
  );
}
