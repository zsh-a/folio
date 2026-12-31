import { describe, expect, it } from "vitest";
import { noteTitle, UNTITLED_NOTE } from "../src/notes/noteTitle";

describe("noteTitle", () => {
  it("keeps a title the writer chose", () => {
    expect(noteTitle({ title: " 读书笔记 ", body: "正文" })).toBe("读书笔记");
  });

  it.each([
    ["\n\n今夜的海岸线\n第二行", "今夜的海岸线"],
    ["## 三月计划", "三月计划"],
    ["- [ ] 买**牛奶**", "买牛奶"],
    ["> 1. 见 [官网](https://example.com)", "见 官网"],
    ["参考 [[note-1|另一篇]]", "参考 另一篇"],
    ["```ts\nconst a = 1;\n```\n---\n之后的文字", "之后的文字"],
  ])("names an untitled note after its first words: %j", (body, expected) => {
    expect(noteTitle({ title: "", body })).toBe(expected);
    expect(noteTitle({ title: UNTITLED_NOTE, body })).toBe(expected);
  });

  it("shortens long lines without splitting a character", () => {
    const title = noteTitle({ title: "", body: "🌊海".repeat(40) });
    expect(Array.from(title)).toHaveLength(49);
    expect(title.endsWith("🌊海…")).toBe(true);
  });

  it("falls back when there are no words", () => {
    expect(noteTitle({ title: "", body: "---\n***" })).toBe(UNTITLED_NOTE);
  });
});
