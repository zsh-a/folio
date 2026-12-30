import { findTextMatches } from "@folio/core";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { searchKnowledge } from "@folio/knowledge-core/retrieval";
export interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  run: () => void | Promise<void>;
}
export type Result =
  | { kind: "note"; note: KnowledgeNote; offset: number }
  | { kind: "create"; title: string }
  | { kind: "action"; action: PaletteAction };
export function matchOffset(note: KnowledgeNote, query: string) {
  return query ? (findTextMatches(note.body, query, 1)[0]?.start ?? 0) : 0;
}

export function searchPalette(
  notes: readonly KnowledgeNote[],
  actions: readonly PaletteAction[],
  input: string,
) {
  const raw = input.trim();
  const command = raw.startsWith(">"),
    tag = raw.startsWith("#");
  const query = command || tag ? raw.slice(1).trim() : raw;
  const key = query.normalize("NFKC").toLowerCase();
  const choices = tag
    ? []
    : actions
        .filter((a) => !a.disabled && a.label.toLowerCase().includes(key))
        .sort(
          (a, b) => Number(b.label.toLowerCase() === key) - Number(a.label.toLowerCase() === key),
        );
  const hits = command
    ? []
    : tag
      ? notes
          .filter((n) => n.tags.some((t) => t.normalize("NFKC").toLowerCase().includes(key)))
          .slice(0, 30)
      : searchKnowledge(notes, query, { limit: 30 }).hits.map((h) => h.note);
  const results: Result[] = hits.map((note) => ({
    kind: "note",
    note,
    offset: tag ? 0 : matchOffset(note, query),
  }));
  if (raw && !command && !tag && !hits.length && !choices.length)
    results.push({ kind: "create", title: query });
  // Coss highlights the first row. Keep the visual order and Enter target identical.
  const commands = choices.map((action) => ({ kind: "action" as const, action }));
  const exact = key && choices[0]?.label.toLowerCase() === key;
  const [first, second] = exact ? [commands, results] : [results, commands];
  return {
    results: [...first, ...second],
    groups: [
      { rows: first, start: 0 },
      { rows: second, start: first.length },
    ].filter((group) => group.rows.length),
    query,
    tag,
    command,
  };
}
