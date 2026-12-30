import { describe, expect, it } from "vitest";
import { unified } from "unified";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { remarkKnowledgeLinks } from "@folio/knowledge-core/markdownAnalysis";
import { blockAt, remarkDocumentOffsets } from "../src/knowledge/editor/readingAnchors";

describe("windowed note reading", () => {
  it("finds the owning block at an exact boundary or in a long section", () => {
    const blocks = [
      { from: 0, to: 27, units: 2 },
      { from: 27, to: 99, units: 4 },
    ];
    expect([0, 26, 27, 45, 98].map((offset) => blockAt(blocks, offset))).toEqual([0, 0, 1, 1, 1]);
  });

  it("rebases repeated headings and image actions to document UTF-16 positions", () => {
    const before = "# 同名🙂\n\n";
    const source =
      "# 同名🙂\n\n[[note|别名]] ![图](attachment:picture)\n\n[参考][ref]\n\n[ref]: target.md";
    const tree = unified().use(remarkParse).use(remarkGfm).parse(source);
    remarkKnowledgeLinks()(tree, { value: source });
    remarkDocumentOffsets(before.length)(tree);
    const heading = tree.children[0]!;
    const paragraph = tree.children[1]!;
    if (heading.type !== "heading" || paragraph.type !== "paragraph")
      throw new Error("unexpected Markdown shape");
    expect(heading.data?.hProperties?.id).toBe(`note-heading-${before.length}`);
    expect(
      paragraph.children.some(
        (node) => node.type === "link" && node.url === "#knowledge-link=note",
      ),
    ).toBe(true);
    const position = paragraph.children.find((node) => node.type === "image")!.position!;
    expect((before + source).slice(position.start.offset, position.end.offset)).toBe(
      "![图](attachment:picture)",
    );
    expect(tree.children[2]).toMatchObject({
      type: "paragraph",
      children: [{ type: "linkReference", identifier: "ref" }],
    });
  });
});
