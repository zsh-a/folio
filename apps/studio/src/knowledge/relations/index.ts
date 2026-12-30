import type { KnowledgeNote } from "@folio/knowledge-core/model";
import {
  createNoteResolver,
  linkKey,
  splitNoteTarget,
  type MarkdownFacts,
  type NoteLink,
} from "@folio/knowledge-core/markdownAnalysis";
import { notePath, pathKey, relativeNotePath } from "@folio/knowledge-core/paths";
import { suggestions } from "./suggestions";

export type IndexedBody = Pick<MarkdownFacts, "analysis" | "mentionRanges"> & { body: string };
interface Edge {
  source: KnowledgeNote;
  target: KnowledgeNote;
  link: NoteLink;
}

function emptyIndex(notes: readonly KnowledgeNote[]) {
  return {
    notes,
    resolve: createNoteResolver(notes),
    records: new Map(notes.map((n) => [n.id, n])),
    order: new Map(notes.map((n, i) => [n.id, i])),
    incoming: new Map<string, Edge[]>(),
    outgoing: new Map<string, Edge[]>(),
    prose: new Map<string, IndexedBody["mentionRanges"]>(),
    bodies: new Map<string, IndexedBody>(),
    watchers: new Map<string, Set<string>>(),
  };
}
export type Relations = ReturnType<typeof emptyIndex>;

// Subscribe unresolved and ambiguous references too. A move, creation or rename
// may make one resolve, or shadow a title with a relative path of higher priority.
// These are only invalidation keys; createNoteResolver decides the actual target.
function dependencies(note: KnowledgeNote, body: IndexedBody) {
  const keys = new Set<string>();
  for (const link of body.analysis.links) {
    const { name } = splitNoteTarget(link.target);
    if (!name) continue;
    const bare = name.replace(/\.md$/iu, "");
    keys.add("id:" + bare);
    keys.add("title:" + linkKey(name));
    keys.add("title:" + linkKey(bare));
    const relative = relativeNotePath(name, notePath(note));
    if (relative) {
      keys.add("path:" + pathKey(relative));
      if (!relative.includes("/")) keys.add("id:" + relative.slice(0, -3));
    }
    const root = relativeNotePath(name, "root.md");
    if (root) keys.add("path:" + pathKey(root));
  }
  return keys;
}

function invalidated(previous: Relations, next: Relations) {
  const dirty = new Set<string>();
  const dependents = (note: KnowledgeNote) => {
    const keys = ["id:" + note.id, "title:" + linkKey(note.title)];
    if (note.path) keys.push("path:" + pathKey(note.path));
    for (const key of keys) for (const id of previous.watchers.get(key) ?? []) dirty.add(id);
  };
  for (const before of previous.notes) {
    const after = next.records.get(before.id);
    if (after === before) continue;
    dirty.add(before.id);
    // Existing edges must point at the latest note even on body-only edits.
    for (const edge of previous.incoming.get(before.id) ?? []) dirty.add(edge.source.id);
    if (!after || before.title !== after.title || before.path !== after.path) {
      dependents(before);
      if (after) dependents(after);
    }
  }
  for (const note of next.notes) if (!previous.records.has(note.id)) dependents(note);
  return dirty;
}

/** Publish a new snapshot. Only touched adjacency lists and reference sets
 * are copied, so graph readers and an in-flight worker retain a stable view. */
export function updateRelations(
  previous: Relations,
  notes: readonly KnowledgeNote[],
  updates: ReadonlyMap<string, IndexedBody>,
): Relations {
  const changed = notes !== previous.notes;
  const base = changed ? emptyIndex(notes) : previous;
  const dirty = changed ? invalidated(previous, base) : new Set<string>();
  for (const [id, body] of updates) {
    if (base.records.get(id)?.body === body.body) dirty.add(id);
  }
  if (!dirty.size && !changed) return previous;
  const next: Relations = {
    ...base,
    incoming: new Map(previous.incoming),
    outgoing: new Map(previous.outgoing),
    prose: new Map(previous.prose),
    bodies: new Map(previous.bodies),
    watchers: new Map(previous.watchers),
  };
  const targets = new Set<string>();
  function subscribe(key: string, id: string, add: boolean) {
    let set = next.watchers.get(key);
    if (!set || set === previous.watchers.get(key)) {
      set = new Set(set);
      next.watchers.set(key, set);
    }
    if (add) set.add(id);
    else set.delete(id);
    if (!set.size) next.watchers.delete(key);
  }
  for (const id of dirty) {
    const before = previous.records.get(id);
    const entry = previous.bodies.get(id);
    for (const edge of previous.outgoing.get(id) ?? []) targets.add(edge.target.id);
    next.outgoing.delete(id);
    const source = next.records.get(id);
    const candidate = updates.get(id);
    const body = source && candidate?.body === source.body ? candidate : entry;
    if (
      entry &&
      before &&
      (!source || source.path !== before.path || body !== entry || source.body !== entry.body)
    ) {
      for (const key of dependencies(before, entry)) subscribe(key, id, false);
      next.bodies.delete(id);
      next.prose.delete(id);
    }
    if (!source || !body || source.body !== body.body) continue;
    if (!next.bodies.has(id)) {
      for (const key of dependencies(source, body)) subscribe(key, id, true);
      next.bodies.set(id, body);
      next.prose.set(id, body.mentionRanges);
    }
    const seen = new Set<string>();
    const edges: Edge[] = [];
    for (const link of body.analysis.links) {
      const hits = next.resolve(link.target, id);
      const target = hits[0];
      if (hits.length !== 1 || !target || target.id === id || seen.has(target.id)) continue;
      seen.add(target.id);
      targets.add(target.id);
      edges.push({ source, target, link });
    }
    if (edges.length) next.outgoing.set(id, edges);
  }
  // Keep original publication order, not asynchronous parse completion order.
  if (changed) {
    let last = -1;
    for (const note of notes) {
      const order = previous.order.get(note.id);
      if (order === undefined) continue;
      if (order < last) {
        for (const id of previous.incoming.keys()) targets.add(id);
        break;
      }
      last = order;
    }
  }
  for (const id of targets)
    next.incoming.set(
      id,
      (previous.incoming.get(id) ?? []).filter((edge) => !dirty.has(edge.source.id)),
    );
  for (const id of dirty)
    for (const edge of next.outgoing.get(id) ?? []) next.incoming.get(edge.target.id)!.push(edge);
  for (const id of targets) {
    const edges = next.incoming.get(id)!;
    if (!edges.length) next.incoming.delete(id);
    else edges.sort((a, b) => next.order.get(a.source.id)! - next.order.get(b.source.id)!);
  }
  return next;
}

export function buildRelations(
  notes: readonly KnowledgeNote[],
  cache: ReadonlyMap<string, IndexedBody>,
) {
  return updateRelations(emptyIndex(notes), notes, cache);
}

export function discover(index: Relations, note: KnowledgeNote) {
  return suggestions(
    index.notes,
    note,
    (source) => index.outgoing.get(source.id)?.map((edge) => edge.target.id) ?? [],
    (source) => index.prose.get(source.id),
    (id) => index.records.get(id)?.title,
  );
}
export function neighborhood(index: Relations, root: KnowledgeNote, depth: number) {
  const nodes = [{ note: root, level: 0 }];
  const ids = new Set([root.id]);
  let truncated = false;
  for (const { note, level } of nodes) {
    if (level === depth) break;
    const neighbors = [
      ...(index.incoming.get(note.id) ?? []).map((e) => e.source),
      ...(index.outgoing.get(note.id) ?? []).map((e) => e.target),
    ];
    for (const next of neighbors) {
      if (ids.has(next.id)) continue;
      if (nodes.length >= 11) {
        truncated = true;
        break;
      }
      ids.add(next.id);
      nodes.push({ note: next, level: level + 1 });
    }
  }
  const edges = nodes.flatMap(({ note }) =>
    (index.outgoing.get(note.id) ?? []).filter((e) => ids.has(e.target.id)),
  );
  return { nodes, edges, truncated };
}
