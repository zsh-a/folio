import { LibraryBig, LayoutGrid, List, Star, X } from "lucide-react";
import type { ReaderBook } from "@folio/reader-core";
import type { ReaderReadingStatus } from "../state/model";
import { ReaderSheet } from "../workbench/ReaderSheet";
import { saveShelfPreference } from "./shelfPreferences";
import { type KeyboardEvent, useState, type Dispatch, type SetStateAction } from "react";

export type LibrarySortMode = "recent" | "title" | "progress" | "imported" | "favorite";
export type ShelfFilter = ReaderReadingStatus | "wanted" | "all";

export function ShelfOptions({
  filter,
  setFilter,
  sortMode,
  setSortMode,
  grid,
  setGrid,
  favoritesOnly,
  setFavoritesOnly,
  managing,
  toggleManage,
}: {
  filter: ShelfFilter;
  setFilter: (filter: ShelfFilter) => void;
  sortMode: LibrarySortMode;
  setSortMode: (mode: LibrarySortMode) => void;
  grid: boolean;
  setGrid: (grid: boolean) => void;
  favoritesOnly: boolean;
  setFavoritesOnly: (value: boolean) => void;
  managing: boolean;
  toggleManage: () => void;
}) {
  return (
    <div className="reader-shelf-options">
      <div className="reader-library-toolbar">
        <nav aria-label="阅读状态筛选" className="rd-filter">
          {(
            [
              ["all", "全部"],
              ["reading", "在读"],
              ["wanted", "想读"],
              ["unread", "未读"],
              ["finished", "读完"],
            ] as const
          ).map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        <select
          aria-label="书库排序"
          value={sortMode}
          onChange={(event) => setSortMode(event.target.value as LibrarySortMode)}
        >
          <option value="recent">最近阅读</option>
          <option value="title">标题</option>
          <option value="progress">阅读进度</option>
          <option value="imported">最近添加</option>
          <option value="favorite">收藏优先</option>
        </select>
      </div>
      <div className="reader-library-management">
        <button
          type="button"
          className="ui-btn"
          aria-label={grid ? "列表视图" : "网格视图"}
          onClick={() => {
            saveShelfPreference("layout", grid ? "list" : "grid");
            setGrid(!grid);
          }}
        >
          {grid ? <List size={18} /> : <LayoutGrid size={18} />}
        </button>
        <label className="rd-favorite" title="仅收藏">
          <input
            aria-label="仅收藏"
            type="checkbox"
            checked={favoritesOnly}
            onChange={(event) => setFavoritesOnly(event.target.checked)}
          />
          <Star size={16} fill={favoritesOnly ? "currentColor" : "none"} />
        </label>
        <button
          type="button"
          className="ui-btn ui-btn-default"
          aria-pressed={managing}
          onClick={toggleManage}
        >
          {managing ? "完成选择" : "批量管理"}
        </button>
      </div>
    </div>
  );
}

export function BatchSelection({
  selectedBooks,
  sortedLibrary,
  setSelected,
  onRemove,
}: {
  selectedBooks: readonly ReaderBook[];
  sortedLibrary: readonly ReaderBook[];
  setSelected: Dispatch<SetStateAction<ReadonlySet<string>>>;
  onRemove: () => void;
}) {
  const [batchConfirm, setBatchConfirm] = useState(false);
  return (
    <>
      <div className="reader-library-batch">
        <span role="status">已选择 {selectedBooks.length} 本</span>
        <button
          type="button"
          className="ui-btn ui-btn-default"
          disabled={!sortedLibrary.length}
          onClick={() =>
            setSelected((current) => new Set([...current, ...sortedLibrary.map((book) => book.id)]))
          }
        >
          选择当前列表
        </button>
        <button
          type="button"
          className="ui-btn ui-btn-default"
          disabled={!selectedBooks.length}
          onClick={() => setSelected(new Set())}
        >
          取消选择
        </button>
        <button
          type="button"
          className="ui-btn ui-btn-default"
          disabled={!selectedBooks.length}
          onClick={() => setBatchConfirm(true)}
        >
          移除所选…
        </button>
      </div>
      <ReaderSheet
        open={batchConfirm}
        labelId="reader-batch-remove-title"
        onClose={() => setBatchConfirm(false)}
      >
        <section className="reader-mobile-sheet reader-data-sheet">
          <header className="reader-data-heading">
            <h2 id="reader-batch-remove-title">移除 {selectedBooks.length} 本读物？</h2>
            <button
              type="button"
              className="ui-btn ui-icon-btn ui-btn-ghost ui-btn-lg"
              aria-label="关闭批量移除"
              onClick={() => setBatchConfirm(false)}
            >
              <X className="reader-icon" />
            </button>
          </header>
          <p>将从本机书库移除以下读物，以及它们的阅读进度、书签和笔记。</p>
          <ul className="reader-batch-remove-list">
            {selectedBooks.map((book) => (
              <li key={book.id}>{book.title}</li>
            ))}
          </ul>
          <div className="reader-data-actions">
            <button
              type="button"
              className="ui-btn ui-btn-lg ui-btn-default"
              onClick={() => setBatchConfirm(false)}
            >
              取消
            </button>
            <button
              type="button"
              className="ui-btn ui-btn-lg ui-btn-primary"
              disabled={!selectedBooks.length}
              onClick={() => {
                onRemove();
                setSelected(new Set());
                setBatchConfirm(false);
              }}
            >
              确认移除所选读物
            </button>
          </div>
        </section>
      </ReaderSheet>
    </>
  );
}

export function QuickShelf({
  favoritesOnly,
  onFilter,
  onShelf,
}: {
  favoritesOnly: boolean;
  onFilter: (value: boolean) => void;
  onShelf: (() => void) | undefined;
}) {
  return (
    <div className="reader-quick-filter">
      <button type="button" aria-pressed={!favoritesOnly} onClick={() => onFilter(false)}>
        全部
      </button>
      <button type="button" aria-pressed={favoritesOnly} onClick={() => onFilter(true)}>
        <Star size={14} fill={favoritesOnly ? "currentColor" : "none"} />
        收藏
      </button>
      <button type="button" className="reader-shelf-open" onClick={onShelf}>
        <LibraryBig size={16} />
        管理书库
      </button>
    </div>
  );
}

export function moveShelfFocus(
  event: KeyboardEvent<HTMLDivElement>,
  search: HTMLInputElement | null,
) {
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    (event.key !== "ArrowUp" && event.key !== "ArrowDown")
  )
    return;
  const books = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
      ".reader-book-entry > button:first-child",
    ),
  ];
  const index = books.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === "ArrowUp" && index === 0) search?.focus();
  else books[index + (event.key === "ArrowUp" ? -1 : 1)]?.focus();
}
