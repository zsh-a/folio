import type { MarkdownFacts } from "./markdownAnalysis";

export function firstMention(body: string, title: string, ranges: MarkdownFacts["mentionRanges"]) {
  if (title.trim().length < 2 || /[\]|\r\n[*_~`<>&\\]/u.test(title)) return -1;
  let offset = body.indexOf(title);
  for (const { from, to } of ranges) {
    if (offset === -1) return -1;
    if (offset < from) offset = body.indexOf(title, from);
    while (offset >= from && offset + title.length <= to) {
      if (!/[!\\[]/u.test(body[offset - 1] ?? "") && body[offset + title.length] !== "]")
        return offset;
      offset = body.indexOf(title, offset + 1);
    }
  }
  return -1;
}
