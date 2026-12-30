import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { firstMention } from "@folio/knowledge-core/mention";
import type { MarkdownFacts } from "@folio/knowledge-core/markdownAnalysis";
import { plainPreview } from "../discovery/plainPreview";

export type Candidate = Pick<KnowledgeNote, "id" | "title" | "tags" | "body" | "updatedAt">;
const words = new Intl.Segmenter("zh", { granularity: "word" });
const terms = new WeakMap<Candidate, Set<string>>();
function keywords(note: Candidate) {
  const saved = terms.get(note);
  if (saved) return saved;
  const tokens = new Set<string>();
  for (const { segment, isWordLike } of words.segment(
    (note.title + " " + plainPreview(note.body.slice(0, 500))).toLowerCase(),
  )) {
    if (
      isWordLike &&
      segment.length > 1 &&
      !["我们", "这个", "可以", "一个", "the", "and", "for"].includes(segment)
    )
      tokens.add(segment);
  }
  terms.set(note, tokens);
  return tokens;
}

export function suggestions<T extends Candidate>(
  notes: readonly T[],
  note: T,
  targets: (source: T) => readonly string[],
  prose: (source: T) => MarkdownFacts["mentionRanges"] | undefined,
  title: (id: string) => string | undefined,
) {
  const outgoing = new Set(targets(note));
  const mentions: { source: T; offset: number }[] = [];
  const related: { source: T; score: number; reason: string }[] = [];
  const tags = new Set(note.tags);
  const tokens = keywords(note);
  for (const source of notes) {
    const edges = targets(source);
    if (source.id === note.id || edges.includes(note.id)) continue;
    const ranges = prose(source);
    const offset = ranges ? firstMention(source.body, note.title, ranges) : -1;
    if (offset >= 0) {
      mentions.push({ source, offset });
      continue;
    }
    if (outgoing.has(source.id)) continue;
    const common = source.tags.filter((t) => tags.has(t));
    const shared = edges.filter((id) => outgoing.has(id));
    const matches: string[] = [];
    if (tokens.size) {
      const other = keywords(source);
      for (const token of tokens) if (other.has(token)) matches.push(token);
    }
    const score = common.length * 6 + shared.length * 4 + Math.min(3, matches.length);
    if (score < 2) continue;
    const reason = common.length
      ? common.map((t) => "#" + t).join(" · ")
      : shared.length
        ? "共同引用 · " + (title(shared[0]!) || "未命名笔记")
        : "共同词 · " + matches.slice(0, 3).join("、");
    related.push({ source, score, reason });
  }
  related.sort((a, b) => b.score - a.score || b.source.updatedAt - a.source.updatedAt);
  return { mentions, related: related.slice(0, 5) };
}
