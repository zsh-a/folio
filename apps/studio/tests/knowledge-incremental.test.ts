import { expect, it, describe } from "vitest";
import { EditorState } from "@codemirror/state";
import { markdownFacts, type MarkdownFacts } from "@folio/knowledge-core/markdownAnalysis";
import { applyEditorChanges, editorSource } from "../src/knowledge/editor/editorSource";
import { createAnalyzer, updateMarkdown } from "../src/knowledge/notes/incrementalMarkdown";

const intro =
  "# 小节\n\n正文🙂测试 [[另页|标签]] 和 [链接](ref.md)\n\n![图片](attachment:p)\n\n\u0060\u0060\u0060js\nconst a = 4;\n\u0060\u0060\u0060\n\n";
const source = intro.repeat(260) + "结尾。";
function semantic({ readingBlocks: _, ...facts }: MarkdownFacts) {
  return facts;
}
describe("Markdown incremental documents", () => {
  it("replays disjoint changes against UTF-16 positions without destroying the original", () => {
    const before = EditorState.create({ doc: "中🙂文\nsecond" });
    const tr = before.update({
      changes: [
        { from: 1, to: 3, insert: "你好" },
        { from: 5, to: 8, insert: "sec\n" },
      ],
    });
    const { value, edits } = applyEditorChanges(before.doc, tr.newDoc, tr.changes);
    expect(edits).toEqual([
      { from: 1, to: 3, insert: "你好" },
      { from: 5, to: 8, insert: "sec\n" },
    ]);
    expect(value).toBe("中你好文\nsec\nond");
    expect(editorSource(tr.newDoc)).toBe(tr.newDoc.toString());
    expect(editorSource(before.doc)).toBe("中🙂文\nsecond");
  });
  it("matches full syntax, attachment and link positions after editing the middle and end", () => {
    const previous = { source, facts: markdownFacts(source) };
    const replacement = source.indexOf("正文", 10000) + 1;
    const next = source.slice(0, replacement) + "插入" + source.slice(replacement);
    const updated = updateMarkdown(previous, next);
    expect(updated).toBeDefined();
    expect(semantic(updated!)).toEqual(semantic(markdownFacts(next)));
    const end = next + "\n\n# 新标题\n\n[[结尾链接]]";
    const edited = updateMarkdown({ source: next, facts: updated! }, end);
    expect(semantic(edited!)).toEqual(semantic(markdownFacts(end)));
    expect(edited!.readingBlocks!.map((b) => end.slice(b.from, b.to)).join("")).toBe(end);
  });
  it("keeps footnotes in one document without disabling windows for code examples", () => {
    const text = "普通内容。\n\n".repeat(2500);
    expect(markdownFacts(text + "行内代码 `[^abc]`").readingBlocks?.length).toBeGreaterThan(1);
    expect(markdownFacts(text + "正文[^abc]\n\n[^abc]: 尾注").readingBlocks).toBeUndefined();
  });
  it("invalidates across structural edits and late link definitions", () => {
    const process = createAnalyzer();
    process(source);
    const edited = "\u0060\u0060\u0060\n" + source;
    expect(process(edited)).toEqual(markdownFacts(edited));
    const links = source + "\n\n[late]\n\n[late]: attachment:id";
    expect(updateMarkdown({ source, facts: markdownFacts(source) }, links)).toBeUndefined();
    expect(process(links).attachments.at(-1)?.id).toBe("id");
  });
});
