import { memo, useLayoutEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkKnowledgeLinks } from "@folio/knowledge-core/markdownAnalysis";
import {
  alignHeading,
  blockAt,
  onReveal,
  remarkDocumentOffsets,
  type ReadingBlocks,
} from "./readingAnchors";
import "./reading-window.css";

interface Presentation {
  components: Components;
  transformUrl: (value: string) => string;
  refs: unknown;
  assets: unknown;
  locked: boolean;
}

const Slice = memo(function Slice({
  source,
  from,
  components,
  transformUrl,
}: Presentation & {
  source: string;
  from: number;
}) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm, remarkKnowledgeLinks, [remarkDocumentOffsets, from]]}
      urlTransform={transformUrl}
      components={components}
    >
      {source}
    </Markdown>
  );
});

export function ReadingWindow({
  body,
  blocks,
  definitions,
  ...presentation
}: Presentation & {
  body: string;
  blocks: ReadingBlocks;
  definitions: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ width: 680, line: 28, margin: 0 });
  const virtual = useVirtualizer({
    count: blocks.length,
    getScrollElement: () => root.current?.closest<HTMLElement>(".knowledge-content") ?? null,
    scrollMargin: layout.margin,
    estimateSize: (i) =>
      Math.round(blocks[i]!.units * layout.line * Math.max(1, 520 / layout.width)),
    overscan: 2,
  });

  useLayoutEffect(() => {
    const element = root.current!;
    const viewport = element.closest<HTMLElement>(".knowledge-content")!;
    // The sidebar can become a drawer in two consecutive layouts. Keep
    // the original anchor until both the width and measured heights settle.
    let anchor: { index: number; fraction: number; bottom: boolean } | undefined;
    let height = viewport.clientHeight;
    let frame = 0;
    let width = 0,
      line = 0,
      margin = 0;
    const measure = () => {
      if (!element.clientWidth) return;
      const currentLine = parseFloat(getComputedStyle(element).lineHeight) || 28;
      const currentMargin = Math.round(
        element.getBoundingClientRect().top -
          viewport.getBoundingClientRect().top +
          viewport.scrollTop,
      );
      const resized = width !== element.clientWidth || line !== currentLine;
      if (width && resized && viewport.scrollTop > 0) {
        if (!anchor) {
          const top = viewport.scrollTop;
          const item = virtual.getVirtualItems().find((item) => item.end > top);
          if (item) {
            anchor = {
              index: item.index,
              fraction: (top - item.start) / Math.max(1, item.size),
              // Absolute children can already overflow after reflow. Use
              // the pre-resize layout extent, not the new scrollHeight.
              bottom: margin + element.offsetHeight - top - height < 32,
            };
          }
        }
        if (anchor) {
          const { index, fraction, bottom } = anchor;
          cancelAnimationFrame(frame);
          let attempts = 0;
          const align = () => {
            const target = element.querySelector<HTMLElement>(`[data-index="${index}"]`);
            if (bottom) viewport.scrollTop = viewport.scrollHeight;
            else if (!target)
              viewport.scrollTop = virtual.getOffsetForIndex(index, "start")?.[0] ?? 0;
            else {
              const box = target.getBoundingClientRect();
              viewport.scrollTop +=
                box.top - viewport.getBoundingClientRect().top + fraction * box.height;
            }
            if (++attempts < 5) frame = requestAnimationFrame(align);
            else anchor = undefined;
          };
          frame = requestAnimationFrame(align);
        }
      }
      height = viewport.clientHeight;
      if (!resized && margin === currentMargin) return;
      width = element.clientWidth;
      line = currentLine;
      margin = currentMargin;
      setLayout({ width, line, margin });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(viewport);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [virtual]);
  useLayoutEffect(() => {
    const element = root.current!;
    const viewport = element.closest<HTMLElement>(".knowledge-content")!;
    const limit = viewport.scrollHeight - viewport.clientHeight;
    const progress = limit > 0 ? viewport.scrollTop / limit : 0;
    virtual.measure();
    for (const el of element.children) virtual.measureElement(el);
    if (progress > 0) {
      element.style.height = virtual.getTotalSize() + "px";
      viewport.scrollTop = progress * (viewport.scrollHeight - viewport.clientHeight);
    }
  }, [virtual, layout, blocks]);

  useLayoutEffect(() => {
    const element = root.current!;
    const article = element.closest<HTMLElement>(".knowledge-prose")!;
    const viewport = element.closest<HTMLElement>(".knowledge-content")!;
    let frame = 0;
    const stop = onReveal(article, (target) => {
      cancelAnimationFrame(frame);
      const index = blockAt(blocks, target.offset);
      let tries = 0,
        settled = 0;
      const align = () => {
        if (alignHeading(article, target)) settled++;
        else {
          const y = virtual.getOffsetForIndex(index, "start")?.[0];
          if (y !== undefined) viewport.scrollTop = y;
        }
        if (++tries < 8 && settled < 3) frame = requestAnimationFrame(align);
      };
      align();
    });
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, [virtual, blocks]);

  return (
    <div className="knowledge-reading-window" ref={root} style={{ height: virtual.getTotalSize() }}>
      {virtual.getVirtualItems().map((item) => {
        const block = blocks[item.index]!;
        const source = body.slice(block.from, block.to);
        return (
          <div
            className="knowledge-reading-slice"
            data-index={item.index}
            data-from={block.from}
            key={item.key}
            ref={virtual.measureElement}
            style={{ top: item.start - layout.margin }}
          >
            <Slice
              {...presentation}
              from={block.from}
              source={definitions ? source + "\n\n" + definitions : source}
            />
          </div>
        );
      })}
    </div>
  );
}
