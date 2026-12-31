import type { SearchFilter, SearchFilterId } from "./filters";

export function SearchFilters({
  searching,
  counts,
  filters,
  filter,
  onSelect,
}: {
  /** Matching documents for the query, or everything stored while nothing is typed. */
  searching: boolean;
  counts: ReadonlyMap<SearchFilterId, number>;
  filters: readonly SearchFilter[];
  filter: SearchFilterId;
  onSelect: (id: SearchFilterId) => void;
}) {
  // An empty scope is a dead end. If nothing matches at all, keep every way out visible.
  const found = (counts.get("all") ?? 0) > 0;
  const visibleFilters = filters.filter(
    (item) => !found || item.id === "all" || item.id === filter || (counts.get(item.id) ?? 0) > 0,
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
          const count = counts.get(item.id) ?? 0;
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
                  ? "bg-overlay text-text"
                  : "text-faint hover:bg-overlay hover:text-text"
              }`}
            >
              {item.label}
              {searching && count > 0 && (
                <span className="studio-search-filter-count text-xs tabular-nums">{count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
