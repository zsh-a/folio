import {
  Archive,
  BookOpen,
  Info,
  LibraryBig,
  Plus,
  Pencil,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { shelfPreference, saveShelfPreference } from "./shelfPreferences";
import { ReadingDesk } from "./ReadingDesk";

import { lazy, Suspense, useRef, useState } from "react";
import {
  Button,
  IconButton,
  ActionMenu,
  ActionMenuItem,
  ContextMenu,
  ResourceSearch,
  useAdaptiveLayout,
  type ContextMenuAction,
} from "@folio/react";
import { readerAcceptAttribute, type ReaderBook } from "@folio/reader-core";
import { readingStatus } from "../state/model";
import type { ReaderRuntime } from "../runtime";
import { reader } from "../state/store";
import { useReader } from "../state/useReader";
import { persistReaderSnapshot } from "../workbench/useReaderRuntime";
import {
  BatchSelection,
  ShelfOptions,
  QuickShelf,
  moveShelfFocus,
  type ShelfFilter,
  type LibrarySortMode,
} from "./ShelfOptions";
import { ReaderLibraryBook } from "./ReaderLibraryBook";
import { ReaderLibraryBookDialog, type BookDialogMode } from "./ReaderLibraryBookDialog";
const ReaderBackupPanel = lazy(() =>
  import("../persistence/ReaderBackupPanel").then((module) => ({
    default: module.ReaderBackupPanel,
  })),
);

export function LibraryPanel(props: {
  runtime: ReaderRuntime;
  onImport: (files: ReadonlyArray<File>) => void;
  onShelf?: () => void;
  mode?: "quick" | "manage";
  onClose?: () => void;
}) {
  const layout = useAdaptiveLayout();
  const library = useReader((state) => state.library);
  const activeBookId = useReader((state) => state.activeBookId);
  const sidebarOpen = useReader((state) => state.sidebarOpen);
  const progressByBook = useReader((state) => state.progressByBook);
  const fileInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dialogSequence = useRef(0);
  const full = props.mode === "manage";
  const [grid, setGrid] = useState(() => shelfPreference("layout") !== "list");
  const [startHere, setStartHere] = useState(() => shelfPreference("start") === "shelf");
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [sortMode, setSortMode] = useState<LibrarySortMode>("recent");
  const [filter, setFilter] = useState<ShelfFilter>("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [titleFilter, setTitleFilter] = useState("");
  const [managing, setManaging] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const sourceErrors = useReader((state) => state.sourceErrorsByBook);
  const [context, setContext] = useState<{
    id: string;
    x: number;
    y: number;
    trigger: HTMLElement;
  } | null>(null);
  const [bookDialog, setBookDialog] = useState<{
    id: string;
    mode: BookDialogMode;
    sequence: number;
  } | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const menuBook = library.find((book) => book.id === context?.id);
  const dialogBook = library.find((book) => book.id === bookDialog?.id) ?? null;
  const missingSource = (book: ReaderBook) =>
    Boolean(sourceErrors[book.id]) ||
    (book.source.format === "pdf" && !book.source.ref && !book.source.objectUrl);
  const openBook = (id: string) => {
    reader.openBook(id);
    props.onClose?.();
    if (sidebarOpen && layout !== "expanded") reader.toggleSidebar();
  };
  const showBookDialog = (id: string, mode: BookDialogMode, trigger?: HTMLElement) => {
    trigger?.focus({ preventScroll: true });
    setContext(null);
    setBookDialog({ id, mode, sequence: ++dialogSequence.current });
  };
  const menuActions: ContextMenuAction[] = menuBook
    ? [
        { id: "open", label: "打开读物", icon: <BookOpen />, run: () => openBook(menuBook.id) },
        {
          id: "favorite",
          label: menuBook.favorite ? "取消收藏" : "收藏读物",
          icon: <Star />,
          separated: true,
          run: () => reader.toggleFavorite(menuBook.id),
        },
        {
          id: "wanted",
          label: menuBook.shelf?.wanted ? "移出想读" : "加入想读",
          icon: <LibraryBig />,
          run: () => reader.updateShelf(menuBook.id, { wanted: !menuBook.shelf?.wanted }),
        },
        {
          id: "rename",
          label: "重命名…",
          icon: <Pencil />,
          shortcut: "F2",
          run: () => showBookDialog(menuBook.id, "rename"),
        },
        {
          id: "details",
          label: "读物详情",
          icon: <Info />,
          run: () => showBookDialog(menuBook.id, "details"),
        },
        {
          id: "remove",
          label: "移除读物…",
          icon: <Trash2 />,
          danger: true,
          separated: true,
          run: () => showBookDialog(menuBook.id, "remove"),
        },
      ]
    : [];
  const personal = library.filter((b) => !b.tags.includes("DEMO"));
  const sortedLibrary = personal
    .filter(
      (book) =>
        (filter === "all" ||
          (filter === "wanted"
            ? book.shelf?.wanted
            : readingStatus(progressByBook[book.id]?.percentage) === filter)) &&
        (!favoritesOnly || book.favorite) &&
        `${book.title}\n${book.author ?? ""}`
          .toLocaleLowerCase()
          .includes(titleFilter.trim().toLocaleLowerCase()),
    )
    .sort((left, right) => {
      if (sortMode === "title") return left.title.localeCompare(right.title, "zh-CN");
      if (sortMode === "imported") return right.importedAt - left.importedAt;
      if (sortMode === "favorite") {
        const difference = Number(Boolean(right.favorite)) - Number(Boolean(left.favorite));
        if (difference) return difference;
      }
      if (sortMode === "progress") {
        return (
          (progressByBook[right.id]?.percentage ?? 0) - (progressByBook[left.id]?.percentage ?? 0)
        );
      }
      return (
        (progressByBook[right.id]?.updatedAt ?? right.updatedAt) -
        (progressByBook[left.id]?.updatedAt ?? left.updatedAt)
      );
    });
  // Cards above the collection are shortcuts, never a second selection model.
  const browsing =
    full &&
    grid &&
    !managing &&
    !titleFilter.trim() &&
    sortMode === "recent" &&
    filter === "all" &&
    !favoritesOnly;
  const resume = browsing
    ? (sortedLibrary.find((b) => b.id === activeBookId) ??
      sortedLibrary.find((b) => (progressByBook[b.id]?.percentage ?? 0) > 0))
    : undefined;
  const visibleBooks = sortedLibrary.filter((b) => b !== resume);
  const searchBox = (
    <ResourceSearch
      ref={searchInput}
      className="reader-library-resource-search"
      aria-label="筛选书名或作者"
      placeholder="书名或作者"
      value={titleFilter}
      onValueChange={setTitleFilter}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.keyCode === 229 || !visibleBooks.length) return;
        if (event.key === "Enter" && titleFilter.trim() && !managing) {
          event.preventDefault();
          openBook(visibleBooks[0]!.id);
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          panelRef.current
            ?.querySelector<HTMLButtonElement>(".reader-book-entry > button")
            ?.focus();
        }
      }}
    />
  );
  const selectedBooks = library.filter((book) => selected.has(book.id));
  const toggleSelection = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <div
      ref={panelRef}
      data-grid={(full && grid) || undefined}
      className={`reader-library-panel ${full ? "reader-library-full" : "reader-library-quick"}`}
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        dragDepth.current++;
        setDragging(true);
      }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (!dragDepth.current) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        if (event.dataTransfer.files.length) {
          props.onImport([...event.dataTransfer.files]);
          props.onClose?.();
        }
      }}
    >
      <div className="reader-sidebar-heading">
        <div>
          <strong id={full ? "reader-library-manager-title" : "reader-library-title"}>
            {full ? "我的书房" : "书库"}
          </strong>
          <span className="reader-library-count">{personal.length} 本</span>
        </div>
        {full && searchBox}
        <Button
          variant={full ? "primary" : "ghost"}
          className={full ? "rd-import" : "ui-icon-btn"}
          aria-label="添加本地读物"
          title="添加本地读物"
          onClick={() => fileInput.current?.click()}
        >
          <Plus className="reader-icon" />
          {full && <span>导入</span>}
        </Button>
        <ActionMenu label="书库操作" variant="menu">
          {library.some((b) => b.tags.includes("DEMO")) && (
            <ActionMenuItem
              onClick={() => openBook(library.find((b) => b.tags.includes("DEMO"))!.id)}
            >
              <BookOpen />
              阅读示例
            </ActionMenuItem>
          )}
          <ActionMenuItem
            disabled={!activeBookId}
            onClick={() => {
              if (!activeBookId) return;
              const trigger =
                panelRef.current?.querySelector<HTMLElement>(
                  `.reader-book-entry[data-book-id="${CSS.escape(activeBookId)}"] > button`,
                ) ?? panelRef.current?.querySelector<HTMLElement>('[aria-label="书库操作"]');
              if (!trigger) return;
              const box = trigger.getBoundingClientRect();
              setContext({
                id: activeBookId,
                trigger,
                x: box.left + 16,
                y: box.top + Math.min(box.height, 44),
              });
            }}
          >
            <Info />
            管理当前读物
          </ActionMenuItem>
          <ActionMenuItem
            checked={startHere}
            onClick={() => {
              saveShelfPreference("start", startHere ? "resume" : "shelf");
              setStartHere(!startHere);
            }}
          >
            <LibraryBig />
            启动时打开书库
          </ActionMenuItem>
          <ActionMenuItem onClick={() => setBackupOpen(true)}>
            <Archive />
            备份与恢复
          </ActionMenuItem>
        </ActionMenu>
        <IconButton
          onClick={() => (full ? props.onClose?.() : reader.toggleSidebar())}
          label={full ? "关闭书库管理" : "收起书库"}
        >
          <X className="reader-icon" />
        </IconButton>
      </div>
      {full ? (
        <ShelfOptions
          {...{
            filter,
            setFilter,
            sortMode,
            setSortMode,
            grid,
            setGrid,
            favoritesOnly,
            setFavoritesOnly,
            managing,
          }}
          toggleManage={() => {
            setManaging(!managing);
            setSelected(new Set());
            setContext(null);
          }}
        />
      ) : (
        <>
          {searchBox}
          <QuickShelf
            favoritesOnly={favoritesOnly}
            onFilter={setFavoritesOnly}
            onShelf={props.onShelf}
          />
        </>
      )}
      {dragging && (
        <div className="reader-dropzone is-dragging">
          <Upload className="reader-dropzone-icon" />
          <strong>松开以添加读物</strong>
          <small>TXT · MD · HTML · DOCX · EPUB · PDF · CBZ</small>
        </div>
      )}
      <input
        ref={fileInput}
        hidden
        tabIndex={-1}
        type="file"
        multiple
        accept={readerAcceptAttribute()}
        aria-label="导入阅读文件"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          props.onImport(files);
          if (files.length) props.onClose?.();
        }}
      />
      <Suspense fallback={backupOpen ? <p role="status">正在打开备份工具…</p> : null}>
        <ReaderBackupPanel
          open={backupOpen}
          runtime={props.runtime}
          onClose={() => setBackupOpen(false)}
        />
      </Suspense>
      {managing && (
        <BatchSelection
          selectedBooks={selectedBooks}
          sortedLibrary={sortedLibrary}
          setSelected={setSelected}
          onRemove={() => {
            for (const book of selectedBooks) props.runtime.indexSession?.removeBook(book.id);
            reader.removeBooks(selectedBooks.map((book) => book.id));
            void persistReaderSnapshot(props.runtime, { durableLibrary: true });
          }}
        />
      )}
      <div
        className="reader-library-list"
        onKeyDown={(event) => moveShelfFocus(event, searchInput.current)}
      >
        {resume && (
          <ReadingDesk
            book={resume}
            progress={progressByBook[resume.id]}
            onOpen={() => openBook(resume.id)}
            onClose={() => props.onClose?.()}
            onMenu={(trigger) => {
              const box = trigger.getBoundingClientRect();
              setContext({ id: resume.id, trigger, x: box.left, y: box.bottom });
            }}
          />
        )}
        {(browsing || !full) && !personal.length && !titleFilter.trim() && (
          <button
            type="button"
            className="reader-shelf-import"
            onClick={() => fileInput.current?.click()}
          >
            <Plus size={22} />
            <strong>导入第一本书</strong>
            <span>选择文件，或拖到书架上</span>
          </button>
        )}
        {full && visibleBooks.length > 0 && (
          <h3>
            {titleFilter.trim()
              ? "搜索结果"
              : favoritesOnly
                ? "收藏"
                : resume
                  ? "更多读物"
                  : filter === "all"
                    ? "全部读物"
                    : "筛选结果"}{" "}
            · {visibleBooks.length}
          </h3>
        )}
        {visibleBooks.map((book) => (
          <ReaderLibraryBook
            key={book.id}
            book={book}
            active={book.id === activeBookId}
            progress={progressByBook[book.id]?.percentage ?? 0}
            full={full && grid}
            lastRead={progressByBook[book.id]?.updatedAt}
            managing={managing}
            selected={selected.has(book.id)}
            onSelect={() => toggleSelection(book.id)}
            onOpen={() => openBook(book.id)}
            missingSource={missingSource(book)}
            menuOpen={context?.id === book.id}
            onMenu={(trigger, x, y) => setContext({ id: book.id, trigger, x, y })}
            onRename={(trigger) => showBookDialog(book.id, "rename", trigger)}
          />
        ))}
        {sortedLibrary.length === 0 &&
          !((browsing || !full) && !personal.length && !titleFilter.trim()) && (
            <div className="reader-library-empty" role="status">
              <strong>
                {titleFilter.trim()
                  ? `未找到与「${titleFilter.trim().slice(0, 30)}」匹配的读物`
                  : "此分类还没有读物。"}
              </strong>
              {(titleFilter || favoritesOnly || filter !== "all") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setTitleFilter("");
                    if (!titleFilter) {
                      setFilter("all");
                      setFavoritesOnly(false);
                    }
                    searchInput.current?.focus();
                  }}
                >
                  {titleFilter ? "清除搜索" : "显示全部"}
                </Button>
              )}
            </div>
          )}
      </div>
      {context && menuBook && (
        <ContextMenu
          key={context.id}
          label="读物操作"
          title={menuBook.title}
          x={context.x}
          y={context.y}
          trigger={context.trigger}
          actions={menuActions}
          onClose={() => setContext(null)}
        />
      )}
      <ReaderLibraryBookDialog
        book={dialogBook}
        requestId={bookDialog?.sequence ?? 0}
        mode={bookDialog?.mode ?? "details"}
        progress={dialogBook ? (progressByBook[dialogBook.id]?.percentage ?? 0) : 0}
        missingSource={dialogBook ? missingSource(dialogBook) : false}
        onClose={() => setBookDialog(null)}
        fallbackFocus={() => searchInput.current}
        onRemove={(id) => {
          props.runtime.indexSession?.removeBook(id);
          reader.removeBook(id);
          void persistReaderSnapshot(props.runtime, { durableLibrary: true });
        }}
      />
    </div>
  );
}
