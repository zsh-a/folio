import { describe, it, expect, vi } from "vitest";
import { newNote, type KnowledgeNote } from "@folio/knowledge-core/model";
import { markdownFacts } from "@folio/knowledge-core/markdownAnalysis";
import {
  buildRelations,
  updateRelations,
  discover,
  type IndexedBody,
} from "../src/knowledge/relations";
import {
  delta,
  DiscoveryMirror,
  materialize,
  type DiscoveryDelta,
} from "../src/knowledge/relations/discoveryMirror";
import { DiscoveryClient } from "../src/knowledge/relations/useDiscovery";

const note = (id: string, title: string, body = "", path?: string): KnowledgeNote => ({
  ...newNote(title),
  id,
  body,
  ...(path ? { path } : {}),
});
function facts(...notes: KnowledgeNote[]) {
  return new Map<string, IndexedBody>(
    notes.map((n) => [n.id, { ...markdownFacts(n.body), body: n.body }]),
  );
}
const empty = new Map<string, IndexedBody>();
describe("incremental knowledge relationships", () => {
  it("indexes partial batches in vault order and ignores stale facts", () => {
    const a = note("a", "旅行", "[[计划]] [[计划]]"),
      b = note("b", "工作", "[[计划]]"),
      c = note("c", "计划");
    const notes = [a, b, c];
    const partial = buildRelations(notes, facts(b));
    const full = updateRelations(partial, notes, facts(a));
    expect(partial.incoming.get("c")?.map((e) => e.source.id)).toEqual(["b"]);
    expect(full.incoming.get("c")?.map((e) => e.source.id)).toEqual(["a", "b"]);
    const changed = updateRelations(full, [{ ...a, body: "普通正文" }, b, c], empty);
    expect(changed.incoming.get("c")?.map((e) => e.source.id)).toEqual(["b"]);
    expect(changed.outgoing.get("b")).toBe(full.outgoing.get("b"));
    expect(changed.prose.has("a")).toBe(false);
    expect(updateRelations(changed, changed.notes, facts(a))).toBe(changed);
  });

  it("re-resolves only relevant references on ambiguity, path shadowing, moves and removal", () => {
    const a = note("a", "阅读", "[[计划#标题]]", "work/阅读.md"),
      b = note("b", "计划"),
      c = note("c", "其他", "[[a]]");
    const first = buildRelations([a, b, c], facts(a, b, c));
    expect(first.outgoing.get("a")?.[0]?.target).toBe(b);
    const dup = note("dup", "计划");
    const ambiguous = updateRelations(first, [a, b, c, dup], empty);
    expect(ambiguous.incoming.has("b")).toBe(false);
    const shadow = { ...dup, path: "work/计划.md", title: "另一个标题" };
    const moved = updateRelations(ambiguous, [a, b, c, shadow], empty);
    expect(moved.outgoing.get("a")?.[0]?.target).toBe(shadow);
    const other = updateRelations(moved, [{ ...a, path: "home/阅读.md" }, b, c, shadow], empty);
    expect(other.outgoing.get("a")?.[0]?.target).toBe(b);
    expect(other.outgoing.get("c")?.[0]?.target.path).toBe("home/阅读.md");
    expect(updateRelations(moved, [a, b, c], empty).incoming.get("b")?.[0]?.source).toBe(a);
    const removed = updateRelations(moved, [b, c], empty);
    expect(removed.incoming.size).toBe(0);
    expect(removed.watchers.get("title:计划")).toBeUndefined();
  });

  it("applies corpus deltas without resending bodies and returns original note objects with UTF16 offsets", () => {
    const active = note("n", "阅读计划", "[[shared]]"),
      peer = note("peer", "同事", "[[shared]]"),
      reference = note("shared", "参考"),
      other = note("mention", "待办", "🙂 阅读计划");
    const notes = [active, peer, reference, other];
    const mirror = new DiscoveryMirror();
    const cold = buildRelations(notes, empty);
    mirror.run(delta(undefined, cold, active.id));
    const ready = updateRelations(cold, notes, facts(...notes));
    const update = delta(cold, ready, active.id);
    expect(update.records).toHaveLength(0);
    expect(update.order).toBeUndefined();
    const result = materialize(ready, mirror.run(update));
    expect(result).toEqual(discover(ready, active));
    expect(result.mentions[0]).toEqual({ source: other, offset: 3 });
    expect(result.related[0]?.source).toBe(peer);
    const rename = { ...reference, title: "书目" };
    const next = updateRelations(ready, [peer, active, rename], empty);
    const patch = delta(ready, next, active.id);
    expect(patch.records.map((n) => n.id)).toEqual(["shared"]);
    expect(patch.removed).toEqual(["mention"]);
    expect(materialize(next, mirror.run(patch))).toEqual(discover(next, active));
  });

  it("coalesces pending requests without publishing stale recommendations", () => {
    const worker = {
      postMessage: vi.fn<(d: DiscoveryDelta) => void>(),
      terminate: vi.fn(),
      onmessage: vi.fn(),
    };
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          return worker;
        }
      },
    );
    const client = new DiscoveryClient();
    try {
      const a = note("a", "计划"),
        b = note("b", "待办");
      const index = buildRelations([a, b], facts(a, b));
      const receive = vi.fn();
      client.request({ index, note: a, receive });
      client.request({ index, note: a, receive });
      client.request({ index, note: b, receive });
      worker.onmessage({ data: { mentions: [], related: [] } });
      expect(receive).not.toHaveBeenCalled();
      expect(worker.postMessage).toHaveBeenCalledTimes(2);
      expect(worker.postMessage.mock.calls[1]?.[0]).toMatchObject({ records: [], active: "b" });
      worker.onmessage({ data: { mentions: [], related: [] } });
      expect(receive).toHaveBeenCalledOnce();
    } finally {
      client.close();
      vi.unstubAllGlobals();
    }
  });
});
