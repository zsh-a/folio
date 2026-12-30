import type { MarkdownFacts } from "@folio/knowledge-core/markdownAnalysis";
import type { Root, RootContent } from "mdast";

export type ReadingBlocks = NonNullable<MarkdownFacts["readingBlocks"]>;

export function blockAt(blocks: ReadingBlocks, offset: number) {
  let left = 0;
  let right = blocks.length;
  while (left < right) {
    const middle = (left + right) >>> 1;
    if (blocks[middle]!.from <= offset) left = middle + 1;
    else right = middle;
  }
  return Math.max(0, left - 1);
}

// Run after remarkKnowledgeLinks, which needs the local slice for escaped syntax.
// Include both end points: saving a remote image verifies the original source range.
export function remarkDocumentOffsets(base: number) {
  function visit(node: Root | RootContent) {
    const position = node.position;
    if (position && position.start.offset !== undefined && position.end.offset !== undefined) {
      const from = base + position.start.offset;
      node.position = {
        start: { ...position.start, offset: from },
        end: { ...position.end, offset: base + position.end.offset },
      };
      if (node.type === "heading" && node.data?.hProperties)
        node.data.hProperties.id = `note-heading-${from}`;
    }
    if ("children" in node) node.children.forEach(visit);
  }
  return visit;
}

interface Destination {
  offset: number;
  top?: number;
}

const revealEvent = "folio:note-heading";

export function onReveal(article: HTMLElement, reveal: (target: Destination) => void) {
  const handle = (event: Event) => reveal((event as CustomEvent<Destination>).detail);
  article.addEventListener(revealEvent, handle);
  return () => article.removeEventListener(revealEvent, handle);
}

export function alignHeading(article: HTMLElement, target: Destination) {
  const node = article.querySelector<HTMLElement>(`#note-heading-${target.offset}`);
  if (!node) return false;
  const viewport = article.closest<HTMLElement>(".knowledge-content");
  if (viewport && target.top !== undefined)
    viewport.scrollTop += node.getBoundingClientRect().top - target.top;
  else node.scrollIntoView({ block: "start" });
  return true;
}

/** Resolve the source position first; a heading need not currently be in the DOM. */
export function revealReadingHeading(article: HTMLElement | null, offset: number, top?: number) {
  if (!article) return;
  const target = { offset, ...(top !== undefined ? { top } : {}) };
  if (!alignHeading(article, target))
    article.dispatchEvent(new CustomEvent(revealEvent, { detail: target }));
}
