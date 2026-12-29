import type { SearchDocument, SearchResult } from "@folio/core";
import { useRuntime } from "@folio/react";
import { useEffect, useMemo, useState } from "react";
import { isResearchResult, researchSource } from "@folio/research-core/search";
import { recentWorkspaceDocument, type RecentWorkspace } from "../../shell/recent-workspaces";
import { MANIFESTS, LAUNCH_PAD_APPS } from "../../shell/registry";
import { prepareMarketSearch } from "../../search/marketSearch";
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
      const recent = history.flatMap((entry) => {
        const app = MANIFESTS.find((item) => item.id === entry.appId);
        return app ? [recentWorkspaceDocument(entry, app, documents)] : [];
      });
      const updated = documents
        .filter(
          (document) =>
            document.kind !== "app" &&
            document.kind !== "market-instrument" &&
            document.updatedAt > 0 &&
            (!isResearchResult(document) || researchReady),
        )
        .slice(0, 4);
      const apps = [
        ...LAUNCH_PAD_APPS,
        ...MANIFESTS.filter((app) => !LAUNCH_PAD_APPS.includes(app)),
      ].flatMap((app) => documents.filter((document) => document.id === `app:${app.id}`));
      const routes = new Set<string>();
      return [...recent, ...updated, ...apps]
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
          .search(trimmed, { ...options, limit: 60 })
          .filter((result) => !isResearchResult(result.document) || researchReady);
  }, [enabled, query, search, selectedFilter, documents, filter, scope, researchReady, history]);

  return { documents, results };
}
