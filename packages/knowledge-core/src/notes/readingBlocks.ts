import type { Root, RootContent } from "mdast";

export const WINDOWED_MARKDOWN_LENGTH = 16_384;

export interface ReadingBlock {
  readonly from: number;
  readonly to: number;
  readonly units: number;
}

function unitsFor(node: RootContent, length: number) {
  const lines = (node.position?.end.line ?? 1) - (node.position?.start.line ?? 1) + 1;
  switch (node.type) {
    case "definition":
      return 0;
    case "heading":
      return 2.3;
    case "code":
      return 1 + Math.max(1, lines - 2) * 0.85;
    case "list":
      return node.children.length * 1.25 + 0.5;
    case "table":
      return node.children.length * 1.5 + 1;
    default:
      return Math.max(1, Math.ceil(length / 60)) + 0.55;
  }
}

/** Offsets, not a second AST, cross the worker boundary. Top-level containers
 * are indivisible so Markdown list continuations, table rows, quotes, and
 * code fences always stay together. Keep line indentation in the next slice. */
export function readingBlocks(source: string, tree: Root): ReadingBlock[] | undefined {
  if (source.length < WINDOWED_MARKDOWN_LENGTH) return;
  const blocks: ReadingBlock[] = [];
  let from = 0,
    units = 0;
  for (const node of tree.children) {
    const start = node.position?.start.offset,
      end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    const lineStart = start - (node.position!.start.column - 1);
    if (units > 0 && (lineStart - from >= 960 || units >= 34)) {
      blocks.push({ from, to: lineStart, units });
      from = lineStart;
      units = 0;
    }
    units += unitsFor(node, end - start);
  }
  if (!blocks.length) return;
  blocks.push({ from, to: source.length, units: Math.max(1, units) });
  return blocks;
}
