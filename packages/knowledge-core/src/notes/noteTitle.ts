import type { KnowledgeNote } from "../session/model";

export const UNTITLED_NOTE = "未命名笔记";
const MAX_LENGTH = 48;

/** The name shown in lists. An untitled note is known by the first words of its body. */
export function noteTitle(note: Pick<KnowledgeNote, "title" | "body">): string {
  const title = note.title.trim();
  if (title && title !== UNTITLED_NOTE) return title;
  return bodyTitle(note.body) || UNTITLED_NOTE;
}

function bodyTitle(body: string): string {
  // Only the opening matters; long notes must not slow a list down.
  const lines = body.slice(0, 600).split("\n");
  let fence = false;
  for (const line of lines) {
    if (/^\s*(?:```|~~~)/u.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    const text = line
      .replace(/^\s*(?:(?:#{1,6}|>|[-*+]|\d+[.)])\s+)+(?:\[[ xX]\]\s+)?/u, "")
      .replace(/!\[[^\]]*\]\([^)]*\)/gu, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
      .replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/gu, "$1")
      .replace(/<[^>]+>/gu, "")
      .replace(/(\*\*|__|~~|`|\*)/gu, "")
      .trim();
    // Rules, table borders and other marks carry no words.
    if (!/[\p{L}\p{N}]/u.test(text)) continue;
    const characters = Array.from(text);
    return characters.length > MAX_LENGTH
      ? characters.slice(0, MAX_LENGTH).join("").trimEnd() + "…"
      : text;
  }
  return "";
}
