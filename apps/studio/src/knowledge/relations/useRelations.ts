import { useEffect, useMemo, useState } from "react";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { buildRelations, updateRelations, type IndexedBody } from "./index";
import { analyzeMarkdownAsync } from "../notes/markdownAnalysisClient";

/** The active body joins editor analysis at foreground priority. Background
 * work uses a small queue so unmounting a vault never has to drain all notes. */
export function useRelations(records: Record<string, KnowledgeNote>, activeId?: string) {
  const notes = useMemo(() => Object.values(records), [records]);
  const [index, setIndex] = useState(() => buildRelations(notes, new Map()));
  if (index.notes !== notes) setIndex(updateRelations(index, notes, new Map()));
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let batch = new Map<string, IndexedBody>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const publish = () => {
      clearTimeout(timer);
      timer = undefined;
      if (!batch.size || signal.aborted) return;
      const updates = batch;
      batch = new Map();
      setIndex((previous) => updateRelations(previous, previous.notes, updates));
    };
    const parse = async (note: KnowledgeNote) => {
      const active = note.id === activeId;
      try {
        const facts = await analyzeMarkdownAsync(note.body, signal, !active);
        if (signal.aborted) return;
        batch.set(note.id, {
          body: note.body,
          analysis: facts.analysis,
          mentionRanges: facts.mentionRanges,
        });
        if (active) publish();
        else timer ??= setTimeout(publish, 100);
      } catch {
        // A malformed or cancelled document must not block other relationships.
      }
    };
    const scan = async () => {
      const active = activeId ? index.records.get(activeId) : undefined;
      if (active && !index.bodies.has(active.id)) await parse(active);
      const missing = notes.filter((n) => n !== active && !index.bodies.has(n.id));
      for (let i = 0; i < missing.length && !signal.aborted; i += 8)
        await Promise.all(missing.slice(i, i + 8).map(parse));
      publish();
    };
    void scan();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
    // Published analysis does not restart the scan. An edit or navigation does.
  }, [notes, activeId]);
  return index;
}
