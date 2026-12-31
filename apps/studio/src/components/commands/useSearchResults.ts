import type { SearchDocument, SearchDocumentKind, SearchResult } from "@folio/core";
import { useRuntime } from "@folio/react";
import { useEffect, useMemo, useState } from "react";
import { isResearchResult, researchSource } from "@folio/research-core/search";
import { deskRows } from "../../shell/desk";
import type { RecentWorkspace } from "../../shell/recent-workspaces";
import { MANIFESTS, LAUNCH_PAD_APPS } from "../../shell/registry";
import { prepareMarketSearch } from "../../search/marketSearch";
import { SEARCH_LIMIT } from "./rows";
import { FILTERS, type SearchFilterId } from "./filters";

function recentResult(document: SearchDocument): SearchResult {
  return {
    document,
    score: 0,
    snippet: document.body ?? document.subtitle ?? document.title,
    matchedTerms: [],
  };
}

export function useSearchResults({
  enabled,
  filter,
  query,
  recent: history,
  scope,
  researchReady,
  onError,
}: {
  enabled: boolean;
  filter: SearchFilterId;
  query: string;
  recent: readonly RecentWorkspace[];
  scope: string;
  researchReady: boolean;
  onError: (message: string) => void;
}) {
  const { search } = useRuntime();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!enabled || !search) return;
    return search.subscribe(() => setRevision((value) => value + 1));
  }, [enabled, search]);

  useEffect(() => {
    if (!enabled || !search) return;
    let live = true;
    // Retry a transient catalog load failure when search is opened again.
    void prepareMarketSearch(search).catch(() => {
      if (live) onError("市场搜索暂时不可用，请重新打开搜索重试。");
    });
    return () => {
      live = false;
    };
  }, [enabled, search, onError]);

  const documents = useMemo(
    () => (enabled ? (search?.documents() ?? []) : []),
    [enabled, search, revision],
  );

  const selectedFilter = FILTERS.find((item) => item.id === filter) ?? FILTERS[0]!;
  const results = useMemo(() => {
    if (!enabled || search === undefined) return [];
    const options = {
      ...(selectedFilter.kinds ? { kinds: selectedFilter.kinds } : {}),
      ...(filter === "research" && scope ? { sources: [researchSource(scope)] } : {}),
    };
    const trimmed = query.trim();
    if (trimmed.length === 0 && filter === "all") {
      // The same list as the home page: visits merged with edits, without bundled samples.
      const recent = deskRows(documents, history, false).map((row) => row.document);
      const apps = [
        ...LAUNCH_PAD_APPS,
        ...MANIFESTS.filter((app) => !LAUNCH_PAD_APPS.includes(app)),
      ].flatMap((app) => documents.filter((document) => document.id === `app:${app.id}`));
      const routes = new Set<string>();
      return [...recent, ...apps]
        .filter((document) => {
          const key = document.route ?? document.id;
          if (routes.has(key)) return false;
          routes.add(key);
          return true;
        })
        .map(recentResult);
    }
    return trimmed.length === 0
      ? documents
          .filter((document) =>
            selectedFilter.kinds === undefined
              ? true
              : selectedFilter.kinds.includes(document.kind),
          )
          .filter(
            (document) =>
              (!isResearchResult(document) || researchReady) &&
              (!options.sources || options.sources.includes(document.source)),
          )
          .slice(0, 10)
          .map(recentResult)
      : search
          // Hits are folded per book, so one long text must not use up the page.
          .search(trimmed, { ...options, limit: SEARCH_LIMIT })
          .filter((result) => !isResearchResult(result.document) || researchReady);
  }, [enabled, query, search, selectedFilter, documents, filter, scope, researchReady, history]);

  const counts = useMemo(() => {
    const trimmed = query.trim();
    let matches: ReadonlyMap<SearchDocumentKind, number> | undefined;
    if (enabled && trimmed) matches = search?.countMatches?.(trimmed);
    else {
      // Before typing, a scope is worth offering when it holds anything at all.
      const stored = new Map<SearchDocumentKind, number>();
      for (const { kind } of documents) stored.set(kind, (stored.get(kind) ?? 0) + 1);
      matches = stored;
    }
    const total = (kinds: readonly SearchDocumentKind[]) =>
      kinds.reduce((sum, kind) => sum + (matches?.get(kind) ?? 0), 0);
    return new Map(
      FILTERS.map((item) => [item.id, total(item.kinds ?? [...(matches?.keys() ?? [])])] as const),
    );
  }, [enabled, search, query, documents, results]);

  return { counts, results };
}
