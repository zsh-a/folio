import {
  Fragment,
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { searchTextRanges } from "@folio/reader-core";
import { useSectionContent } from "../content/useSectionContent";
import { cachedPdfReflow, loadPdfReflow, type PdfFlowBlock, type PdfFlowPage } from "./pdfReflow";
import { PdfPageView } from "./PdfPageView";
import { usePageRatio } from "./usePageRatio";
import "./pdf-flow.css";

type Props = ComponentProps<typeof PdfPageView> & { paged?: boolean };
type Match = { start: number; length: number };

/** Preserve the source string in the DOM, including repeated phrases. Latin
 * word gaps inferred at physical line breaks are visual, not source offsets. */
function renderBlock(
  text: string,
  block: PdfFlowBlock,
  matches: readonly Match[],
  current?: number,
) {
  const { start, end, breaks } = block;
  const ranges = matches.filter((m) => m.start < end && m.start + m.length > start);
  if (!ranges.length && !breaks.length) return text.slice(start, end);
  const points = new Set([start, end, ...breaks]);
  for (const m of ranges) {
    points.add(Math.max(start, m.start));
    points.add(Math.min(end, m.start + m.length));
  }
  const cuts = [...points].sort((a, b) => a - b);
  let i = 0;
  return cuts.slice(0, -1).map((from, j) => {
    while (ranges[i] && ranges[i]!.start + ranges[i]!.length <= from) i++;
    const value = text.slice(from, cuts[j + 1]);
    const hit = ranges[i];
    return (
      <Fragment key={from}>
        {breaks.includes(from) && <span className="reader-pdf-word-gap" aria-hidden="true" />}
        {hit && hit.start <= from ? (
          <mark
            data-reader-search-match="true"
            className={hit.start === current ? "is-current" : undefined}
          >
            {value}
          </mark>
        ) : (
          value
        )}
      </Fragment>
    );
  });
}

export const PdfFlowPageView = memo(function PdfFlowPageView(props: Props) {
  const { section, document, book, query, citation, matchStart, active, paged } = props;
  const pageNumber = section.pageNumber ?? section.order + 1;
  const content = useSectionContent(section);
  const root = useRef<HTMLElement>(null);
  const ratio = usePageRatio(section, book.sections[0]?.pageAspectRatio ?? 1 / Math.SQRT2);
  const [page, setPage] = useState<PdfFlowPage | null | undefined>(() =>
    cachedPdfReflow(document, pageNumber),
  );
  useEffect(() => {
    const controller = new AbortController();
    void loadPdfReflow(document, pageNumber, book, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setPage(result);
      },
      () => {
        if (!controller.signal.aborted) setPage(null);
      },
    );
    return () => controller.abort();
  }, [document, pageNumber, book]);
  const matches = useMemo(
    () =>
      citation
        ? [{ start: citation.matchStart, length: citation.matchLength }]
        : page && query?.trim()
          ? searchTextRanges(page.text, query, 1000)
          : [],
    [page, query, citation],
  );
  const current = citation?.matchStart ?? matchStart;
  // A search may target suppressed page furniture. Keep it reachable.
  const original =
    page === null ||
    !!(
      page &&
      current !== undefined &&
      !page.blocks.some((b) => b.start <= current && current < b.end)
    );
  useLayoutEffect(() => {
    if (page !== undefined && content.ready)
      root.current?.dispatchEvent(new Event("folio-reader-content-ready", { bubbles: true }));
  }, [content.ready, page, original, ratio]);
  if (original)
    return (
      <section
        ref={root}
        className="reader-pdf-flow-source"
        style={
          paged
            ? { maxWidth: `calc(var(--read-page-content-height, 70dvh) * ${ratio})` }
            : undefined
        }
      >
        <PdfPageView {...props} smart={!paged} />
      </section>
    );
  if (!page || !content.ready)
    return (
      <section
        ref={root}
        data-reader-section={section.id}
        data-reader-section-index={section.order}
        className="reader-pdf-flow-pending"
        style={{ aspectRatio: ratio }}
        aria-busy="true"
      >
        {active &&
          (content.error ? (
            <button type="button" onClick={content.retry}>
              重试加载
            </button>
          ) : (
            "正在排版…"
          ))}
      </section>
    );
  return (
    <section
      ref={root}
      className="reader-pdf-flow-page"
      data-reader-section={section.id}
      data-reader-section-index={section.order}
      aria-label={section.label}
      aria-current={active ? "page" : undefined}
      data-continued={page.continuesFromPrevious || undefined}
      data-continues={page.continuesToNext || undefined}
    >
      {page.blocks.map((block) => {
        const Tag = block.heading ? "h2" : "p";
        return (
          <Tag
            key={block.start}
            className="reader-prose"
            data-reader-text-start={block.start}
            data-reader-text-length={page.text.length}
            data-pdf-top={block.top}
            data-pdf-bottom={block.bottom}
          >
            {renderBlock(page.text, block, matches, current)}
          </Tag>
        );
      })}
    </section>
  );
});
