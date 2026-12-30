import type { MarkdownFacts } from "@folio/knowledge-core/markdownAnalysis";
import type { Relations } from "./index";
import { suggestions, type Candidate } from "./suggestions";

interface References {
  id: string;
  targets: string[];
  ranges: MarkdownFacts["mentionRanges"] | undefined;
}
export interface DiscoveryDelta {
  active: string;
  order?: string[];
  removed: string[];
  records: Candidate[];
  references: References[];
}

// A body only crosses the worker boundary when it changes. Parser results for
// existing records send offsets and resolved IDs, never the source or its AST.
export function delta(
  previous: Relations | undefined,
  index: Relations,
  active: string,
): DiscoveryDelta {
  const removed: string[] = [];
  const records: Candidate[] = [];
  const references: References[] = [];
  if (previous && previous.notes !== index.notes)
    for (const note of previous.notes) if (!index.records.has(note.id)) removed.push(note.id);
  for (const note of index.notes) {
    const { id, title, body, tags, updatedAt } = note;
    if (previous?.records.get(id) !== note) records.push({ id, title, body, tags, updatedAt });
    const ranges = index.prose.get(id),
      outgoing = index.outgoing.get(id);
    if (!previous || previous.prose.get(id) !== ranges || previous.outgoing.get(id) !== outgoing)
      references.push({ id, ranges, targets: outgoing?.map((edge) => edge.target.id) ?? [] });
  }
  const orderChanged =
    previous?.notes.length !== index.notes.length ||
    (previous.notes !== index.notes && index.notes.some((n, i) => previous.notes[i]?.id !== n.id));
  return {
    active,
    records,
    removed,
    references,
    ...(orderChanged ? { order: index.notes.map((n) => n.id) } : {}),
  };
}

export class DiscoveryMirror {
  private records = new Map<string, Candidate>();
  private references = new Map<string, References>();
  private order: string[] = [];

  run(change: DiscoveryDelta) {
    if (change.order) this.order = change.order;
    for (const id of change.removed) {
      this.records.delete(id);
      this.references.delete(id);
    }
    for (const record of change.records) this.records.set(record.id, record);
    for (const entry of change.references) this.references.set(entry.id, entry);

    const active = this.records.get(change.active);
    if (!active) return { mentions: [], related: [] };
    const result = suggestions(
      this.order.map((id) => this.records.get(id)!),
      active,
      (source) => this.references.get(source.id)?.targets ?? [],
      (source) => this.references.get(source.id)?.ranges,
      (id) => this.records.get(id)?.title,
    );
    return {
      mentions: result.mentions.map(({ source, offset }) => ({ id: source.id, offset })),
      related: result.related.map(({ source, score, reason }) => ({
        id: source.id,
        score,
        reason,
      })),
    };
  }
}

export type DiscoveryResult = ReturnType<DiscoveryMirror["run"]>;
export function materialize(index: Relations, result: DiscoveryResult) {
  return {
    mentions: result.mentions.map(({ id, offset }) => ({ source: index.records.get(id)!, offset })),
    related: result.related.map(({ id, score, reason }) => ({
      source: index.records.get(id)!,
      score,
      reason,
    })),
  };
}
