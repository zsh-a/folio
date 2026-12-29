import type { SearchDocument } from "@folio/core";
import { useState } from "react";
import type { SearchFilter, SearchFilterId } from "./filters";

export function SearchFilters({
  documents,
  filters,
  filter,
  onSelect,
}: {
  documents: readonly SearchDocument[];
  filters: readonly SearchFilter[];
  filter: SearchFilterId;
  onSelect: (id: SearchFilterId) => void;
}) {
  const [showAllFilters, setShowAllFilters] = useState(false);
  const filterCount = (item: SearchFilter) =>
    documents.filter((document) => item.kinds === undefined || item.kinds.includes(document.kind))
      .length;
  const visibleFilters = filters.filter(
    (item) =>
      showAllFilters ||
      item.id === "all" ||
      item.id === "app" ||
      item.id === filter ||
      filterCount(item) > 0,
  );

  return (
    <div className="studio-search-filter-bar">
      <div
        className="studio-search-filters"
        role="tablist"
        aria-label="搜索范围"
        onKeyDown={(event) => {
          const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
          const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
          const next =
            event.key === "ArrowRight"
              ? (index + 1) % tabs.length
              : event.key === "ArrowLeft"
                ? (index - 1 + tabs.length) % tabs.length
                : event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? tabs.length - 1
                    : null;
          if (next === null) return;
          event.preventDefault();
          tabs[next]?.focus();
          tabs[next]?.click();
        }}
      >
        {visibleFilters.map((item) => {
          const count = filterCount(item);
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              tabIndex={filter === item.id ? 0 : -1}
              onClick={() => {
                onSelect(item.id);
              }}
              className={`studio-search-filter inline-flex shrink-0 items-center gap-1.5 rounded-sm px-2.5 text-sm transition-colors ${
                filter === item.id
                  ? "bg-accent-dim/55 text-accent"
                  : "text-faint hover:bg-overlay hover:text-text"
              }`}
            >
              {item.label}
              {count > 0 && (
                <span className="studio-search-filter-count font-mono text-xs">{count}</span>
              )}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="studio-search-filter-toggle"
        aria-expanded={showAllFilters}
        onClick={() => setShowAllFilters((value) => !value)}
      >
        {showAllFilters ? "收起" : "筛选"}
      </button>
    </div>
  );
}
