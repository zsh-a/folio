import { useState, useMemo } from "react";
import { searchKnowledge } from "@folio/knowledge-core/retrieval";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { localDay } from "../editor/format";
import type { WorkbenchState } from "./workbench";

export type LibraryView = "all" | "favorites" | "recent" | "quotes" | "inbox";
export function latestCitation(note: KnowledgeNote) {
  return note.citations.reduce<(typeof note.citations)[number] | undefined>(
    (last, item) => (last && last.savedAt >= item.savedAt ? last : item),
    undefined,
  );
}

export function useLibrary(
  notes: readonly KnowledgeNote[],
  records: Record<string, KnowledgeNote>,
  workbench: WorkbenchState,
) {
  const [summary, setSummary] = useState(true),
    [tag, setTag] = useState(""),
    [day, setDay] = useState(""),
    [collection, setCollection] = useState(""),
    [query, setQuery] = useState(""),
    [view, setView] = useState<LibraryView>("all");
  const listed = useMemo(() => {
    if (view === "favorites") {
      const favorites = new Set(workbench.favorites);
      return notes.filter((note) => favorites.has(note.id));
    }
    if (view === "recent")
      return workbench.recent.flatMap((id) => (Object.hasOwn(records, id) ? [records[id]!] : []));
    if (view === "quotes")
      return notes
        .filter((note) => note.citations.length > 0)
        .sort((a, b) => latestCitation(b)!.savedAt - latestCitation(a)!.savedAt);
    if (view === "inbox")
      return notes.filter(
        (note) => !note.collectionId && !note.tags.length && !note.path?.includes("/"),
      );
    return notes;
  }, [notes, records, view, workbench.favorites, workbench.recent]);
  const filtered = useMemo(() => {
    const scoped =
      !tag && !day && !collection
        ? listed
        : listed.filter(
            (item) =>
              (!tag || item.tags.includes(tag)) &&
              (!day || localDay(new Date(item.updatedAt)) === day) &&
              (!collection || item.collectionId === collection),
          );
    if (!query.trim()) return scoped;
    return searchKnowledge(scoped, query, { limit: notes.length }).hits.map(({ note }) => note);
  }, [listed, tag, day, query, collection, notes.length]);

  function clearFilters() {
    setTag("");
    setDay("");
    setSummary(true);
    setQuery("");
    setCollection("");
    setView("all");
  }
  return {
    summary,
    setSummary,
    tag,
    setTag,
    day,
    setDay,
    query,
    setQuery,
    collection,
    setCollection,
    view,
    setView,
    filtered,
    listed,
    clearFilters,
  };
}
