import {
  markdownFacts,
  WINDOWED_MARKDOWN_LENGTH,
  type MarkdownFacts,
  type NoteLink,
} from "@folio/knowledge-core/markdownAnalysis";

interface Snapshot {
  source: string;
  facts: MarkdownFacts;
}
type Range = { from: number; to: number };

// Offsets inside a Markdown link's destination are absolute too.
function shift<T extends Range>(range: T, by: number): T {
  if (!by) return range;
  const moved = { ...range, from: range.from + by, to: range.to + by };
  const link = moved as T & Partial<NoteLink>;
  if (link.destination) link.destination = shift(link.destination, by);
  return moved;
}

/** Reparse an independent prose window after an ordinary edit. The index is
 * produced by the full GFM parser, never by splitting raw text at headings.
 * Definitions and structural edits can affect otherwise untouched blocks. */
export function updateMarkdown(previous: Snapshot, source: string): MarkdownFacts | undefined {
  const { source: before, facts } = previous;
  const blocks = facts.readingBlocks;
  const delta = source.length - before.length;
  if (
    !blocks ||
    source.length < WINDOWED_MARKDOWN_LENGTH ||
    facts.definitionRanges.length ||
    Math.abs(delta) > 2048 ||
    source.includes("[^")
  )
    return;
  if (source === before) return facts;

  let point = 0;
  while (point < before.length && before.charCodeAt(point) === source.charCodeAt(point)) point++;
  const index = blocks.findIndex((block) => point < block.to);
  const current = index < 0 ? blocks.length - 1 : index;
  // Include the preceding block if a change touches a boundary or indentation.
  let first = current;
  if (point - blocks[current]!.from < 4 && first) first--;
  while (first > 0 && !before.slice(0, blocks[first]!.from).endsWith("\n\n")) first--;
  const from = blocks[first]!.from,
    to = blocks[current]!.to;
  const end = to + delta;
  if (end < point || to - from > 8192 || end - from > 8192 || end <= from) return;
  if (to !== before.length) {
    // In the middle only accept word edits within an existing prose line.
    // A fence, paragraph boundary or container change needs the full parser.
    let right = before.length;
    while (
      right > point &&
      right + delta > point &&
      before.charCodeAt(right - 1) === source.charCodeAt(right + delta - 1)
    )
      right--;
    if (right >= to || right + delta >= end || !before.slice(0, to).endsWith("\n\n")) return;
    const line = before.lastIndexOf("\n", point - 1) + 1;
    if (
      !/^[\p{L}\p{N}]/u.test(before.slice(line, point)) ||
      !/^[\p{L}\p{N}\p{M}]*$/u.test(before.slice(point, right) + source.slice(point, right + delta))
    )
      return;
    if (!facts.mentionRanges.some((r) => r.from < point && r.to >= right)) return;
  }
  const chunk = source.slice(from, end);
  const parsed = markdownFacts(chunk);
  if (parsed.definitionRanges.length) return;
  const old = markdownFacts(before.slice(from, to));
  const merge = <T extends Range>(all: T[], part: T[]): T[] => [
    ...all.filter((item) => item.to <= from),
    ...part.map((item) => shift(item, from)),
    ...all.filter((item) => item.from >= to).map((item) => shift(item, delta)),
  ];
  const headings = [
    ...facts.analysis.headings.filter((h) => h.from < from),
    ...parsed.analysis.headings.map((h) => ({ ...h, from: h.from + from })),
    ...facts.analysis.headings
      .filter((h) => h.from >= to)
      .map((h) => ({ ...h, from: h.from + delta })),
  ];
  const units = blocks.slice(first, current + 1).reduce((n, block) => n + block.units, 0);
  return {
    analysis: { headings, links: merge(facts.analysis.links, parsed.analysis.links) },
    attachments: merge(facts.attachments, parsed.attachments),
    editorLinks: merge(facts.editorLinks, parsed.editorLinks),
    mentionRanges: merge(facts.mentionRanges, parsed.mentionRanges),
    characters: facts.characters + parsed.characters - old.characters,
    definitionRanges: [],
    referenceDefinitions: "",
    readingBlocks: [
      ...blocks.slice(0, first),
      { from, to: end, units: Math.max(1, units + delta / 60) },
      ...blocks.slice(current + 1).map((block) => shift(block, delta)),
    ],
  };
}

/** Keep only compact facts for one foreground document, not its syntax tree. */
export function createAnalyzer() {
  let last: Snapshot | undefined;
  return (source: string, background = false) => {
    const result =
      (!background && last ? updateMarkdown(last, source) : undefined) ?? markdownFacts(source);
    if (!background) last = result.readingBlocks ? { source, facts: result } : undefined;
    return result;
  };
}
