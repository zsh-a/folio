import type { KnowledgeNote } from "../session/model";
import { notePath } from "../notes/paths";

const normalize = (value: string) =>
  value.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
const cache = new WeakMap<
  KnowledgeNote,
  { title: string; path: string; tags: string; body: string }
>();
function searchable(note: KnowledgeNote) {
  let value = cache.get(note);
  if (!value) {
    value = {
      title: normalize(note.title),
      path: normalize(notePath(note)),
      tags: normalize(note.tags.join(" ")),
      body: normalize(note.body),
    };
    cache.set(note, value);
  }
  return value;
}

/** Keyword ranking and normalization for the knowledge list. */
export function searchKnowledge(
  notes: readonly KnowledgeNote[],
  query: string,
  options: { collectionId?: string; offset?: number; limit?: number } = {},
) {
  const needle = normalize(query);
  const matches = notes
    .flatMap((note) => {
      if (options.collectionId && note.collectionId !== options.collectionId) return [];
      if (!needle) return [{ note, score: 0 }];
      const value = searchable(note);
      const score =
        value.title === needle
          ? 4
          : value.title.includes(needle) || value.path.includes(needle)
            ? 3
            : value.tags.includes(needle)
              ? 2
              : value.body.includes(needle)
                ? 1
                : 0;
      return score ? [{ note, score }] : [];
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.note.updatedAt - a.note.updatedAt ||
        a.note.id.localeCompare(b.note.id),
    );
  const offset = options.offset ?? 0,
    limit = options.limit ?? 20;
  return {
    total: matches.length,
    hits: matches.slice(offset, offset + limit),
    nextOffset: offset + limit < matches.length ? offset + limit : null,
  };
}
