import { useMemo, type MouseEvent } from "react";
import { Button, ResourceHeader, ResourceSearch, IconButton, Select } from "@folio/react";
import {
  CalendarDays,
  ChevronLeft,
  ScanSearch,
  Tags,
  LocateFixed,
  X,
  List,
  ListTree,
  Trash2,
  RefreshCw,
  Clock,
  FileText,
  Files,
  FolderPlus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Star,
} from "lucide-react";
import {
  setFolderExpanded,
  setSidebar,
  setSidebarWidth,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from "./workbench";
import { useLocateNote } from "./useLocateNote";
import { LibraryScope } from "./LibraryScope";
import { PanelResizer } from "./PanelResizer";
import { NoteResults } from "./NoteResults";
import { NoteFileTree, type TreeTarget } from "./NoteFileTree";
import type { KnowledgeWorkbench } from "./useKnowledgeWorkbench";
export function KnowledgeSidebar({ controller }: { controller: KnowledgeWorkbench }) {
  const {
    mobile,
    state,
    busy,
    tag,
    setTag,
    listed,
    summary,
    setSummary,
    setPanel,
    query,
    setQuery,
    collection,
    setCollection,
    listOpen,
    focusMode,
    setTreeMenu,
    treeEdit,
    setTreeEdit,
    setMoveTarget,
    view,
    setView,
    input,
    search,
    sidebarElement,
    note,
    workbench,
    sidebar,
    filtered,
    run,
    go,
    select,
    commitTreeEdit,
    dropMove,
    actions,
    create,
    openResult,
    clearFilters,
  } = controller;
  const locate = useLocateNote(controller);
  const tags = useMemo(
    () =>
      Array.from(new Set(listed.flatMap((item) => item.tags))).sort((a, b) => a.localeCompare(b)),
    [listed],
  );
  const favorites = useMemo(() => new Set(workbench.state.favorites), [workbench.state.favorites]);
  function openMenu(event: MouseEvent, target: TreeTarget) {
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    setTreeMenu({
      x: event.type === "click" ? bounds.right : event.clientX,
      y: event.type === "click" ? bounds.bottom : event.clientY,
      target,
    });
  }
  function expand() {
    workbench.setState((current) => setSidebar(current, "expanded"));
  }
  return (
    <aside
      ref={sidebarElement}
      className="knowledge-sidebar"
      aria-label="知识库导航"
      tabIndex={mobile ? -1 : undefined}
      inert={focusMode || (mobile ? !listOpen : sidebar === "hidden")}
    >
      {/* 图标栏：桌面收起后的窄形态（>bp-md 才显示）；rail 态下其余子元素整体隐藏。 */}
      <nav className="knowledge-sidebar-rail" aria-label="知识库快捷栏">
        <IconButton label="展开侧栏" onClick={expand}>
          <PanelLeftOpen size={18} />
        </IconButton>
        <IconButton
          label="筛选笔记"
          onClick={() => {
            expand();
            requestAnimationFrame(() => search.current?.focus());
          }}
        >
          <Search size={18} />
        </IconButton>
        <IconButton label="新建笔记" disabled={busy} onClick={() => void run(create)}>
          <Plus size={18} />
        </IconButton>
        <div className="knowledge-sidebar-rail-views" role="group" aria-label="笔记范围">
          <IconButton
            label="全部笔记"
            aria-pressed={view === "all"}
            onClick={() => {
              setView("all");
              expand();
            }}
          >
            <Files size={18} />
          </IconButton>
          <IconButton
            label="收藏笔记"
            aria-pressed={view === "favorites"}
            onClick={() => {
              setView("favorites");
              expand();
            }}
          >
            <Star size={18} />
          </IconButton>
          <IconButton
            label="最近笔记"
            aria-pressed={view === "recent"}
            onClick={() => {
              setView("recent");
              expand();
            }}
          >
            <Clock size={18} />
          </IconButton>
        </div>
        <IconButton
          label="隐藏侧栏"
          onClick={() => workbench.setState((current) => setSidebar(current, "hidden"))}
        >
          <PanelLeftClose size={18} />
        </IconButton>
      </nav>
      <div className="ui-panel-heading kn-library-heading">
        {mobile && (
          <IconButton
            label="收起列表"
            title={note ? "回到笔记" : "返回首页"}
            onClick={() => controller.setListOpen(false)}
          >
            <ChevronLeft size={23} />
          </IconButton>
        )}
        <Button
          className="kn-library-home"
          aria-label="知识首页"
          title="返回知识首页"
          variant="ghost"
          onClick={controller.openHome}
        >
          知识库
        </Button>
        {mobile && (
          <IconButton
            label="今日日记"
            title="今日日记"
            disabled={busy}
            onClick={() => void run(controller.openDaily)}
          >
            <CalendarDays size={19} />
          </IconButton>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="knowledge-create"
          aria-label="新建笔记"
          title="新建笔记"
          disabled={busy}
          onClick={() => void run(create)}
        >
          <Plus size={16} />
          新建
        </Button>
      </div>
      <div className="kn-search-row">
        <ResourceSearch
          ref={search}
          className="knowledge-search"
          aria-label="筛选笔记列表"
          placeholder="搜索笔记"
          value={query}
          onValueChange={setQuery}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "ArrowDown") {
              const target = sidebarElement.current?.querySelector<HTMLButtonElement>(
                '.knowledge-note-list [tabindex="0"]',
              );
              if (target) {
                event.preventDefault();
                target.focus();
              }
            } else if (event.key === "Enter" && query.trim() && filtered[0]) {
              event.preventDefault();
              openResult(filtered[0].id, true);
            }
          }}
        />
        <IconButton
          label="全库搜索与命令"
          aria-keyshortcuts="Control+O Meta+O"
          title="全库搜索与命令 · Ctrl/⌘+O"
          onClick={() => {
            controller.setSwitcher({ query });
          }}
        >
          <ScanSearch size={16} />
        </IconButton>
      </div>
      <LibraryScope controller={controller} />
      <ResourceHeader
        className="knowledge-sidebar-heading"
        title={
          <Select
            aria-label="筛选笔记集合"
            className="knowledge-select knowledge-scope-select"
            data-single={!Object.keys(state.collections).length || undefined}
            disabled={!Object.keys(state.collections).length}
            value={collection}
            onChange={(event) => setCollection(event.target.value)}
          >
            <option value="">
              {Object.keys(state.collections).length
                ? "全部集合"
                : view === "all" && !summary && !query
                  ? "笔记目录"
                  : "笔记列表"}
            </option>
            {Object.values(state.collections).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        }
        actions={
          <>
            {note && !mobile && (
              <IconButton
                label="定位当前笔记"
                title="在目录中定位当前笔记"
                onClick={locate}
                size="sm"
              >
                <LocateFixed size={15} />
              </IconButton>
            )}
            <IconButton
              label="新建目录"
              title="新建目录"
              size="sm"
              disabled={busy}
              onClick={() => {
                setQuery("");
                setTag("");
                setSummary(false);
                setView("all");
                setTreeEdit({ kind: "create", parent: "", path: "" });
              }}
            >
              <FolderPlus size={16} />
            </IconButton>
            <div className="knowledge-scope">
              {Boolean(tag || tags.length) && (
                <label title={tag || "筛选标签"} data-active={!!tag || undefined}>
                  <Tags size={15} />

                  <select
                    aria-label="筛选标签"
                    value={tag}
                    onChange={(event) => setTag(event.target.value)}
                  >
                    <option value="">全部标签</option>
                    {[...new Set(tag ? [tag, ...tags] : tags)].map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!query.trim() && view === "all" && (
                <IconButton
                  size="sm"
                  label={summary ? "目录视图" : "摘要视图"}
                  title={summary ? "切换到目录视图" : "切换到摘要视图"}
                  onClick={() => setSummary(!summary)}
                >
                  {summary ? <ListTree size={16} /> : <List size={16} />}
                </IconButton>
              )}
            </div>
          </>
        }
      />
      {tag && (
        <button
          className="kn-tag-filter"
          type="button"
          aria-label={`取消标签筛选：${tag}`}
          onClick={() => setTag("")}
        >
          <span>#{tag}</span>
          <X size={14} />
        </button>
      )}
      {query.trim() && (
        <div className="knowledge-result-count" role="status">
          {filtered.length} 篇匹配 · {collection ? state.collections[collection]?.name : "全部集合"}
        </div>
      )}
      <nav
        className="knowledge-note-list"
        aria-label="笔记列表"
        onKeyDown={(event) => {
          if (
            event.key !== "Escape" ||
            !query.trim() ||
            event.defaultPrevented ||
            event.nativeEvent.isComposing
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          search.current?.focus();
        }}
      >
        {summary || query.trim() || view !== "all" ? (
          filtered.length ? (
            <NoteResults
              notes={filtered}
              activeId={note?.id}
              query={query}
              favorites={favorites}
              onMenu={openMenu}
              onSelect={(id) => openResult(id)}
              onOpen={(id) => openResult(id, true)}
            />
          ) : null
        ) : filtered.length || state.folders.length || treeEdit ? (
          <NoteFileTree
            notes={filtered}
            activeId={note?.id}
            folders={state.folders}
            collapsedFolders={workbench.state.collapsedFolders}
            onToggleFolder={(path, expanded) =>
              workbench.setState((current) => setFolderExpanded(current, path, expanded))
            }
            editing={treeEdit}
            onSelect={(id) => go(() => select(id))}
            onOpen={(id) => go(() => select(id, true))}
            onMoveFolder={(folder) => setMoveTarget({ folder })}
            onEditCommit={(value) => void commitTreeEdit(value)}
            onEditCancel={() => setTreeEdit(null)}
            favorites={favorites}
            onMenu={openMenu}
            onDropMove={(payload, destination) => void dropMove(payload, destination)}
          />
        ) : null}
        {!listed.length &&
          !query &&
          !tag &&
          !collection &&
          view === "all" &&
          !treeEdit &&
          !state.folders.length && <p className="kn-empty-library">还没有笔记</p>}
        {!filtered.length &&
          !treeEdit &&
          Boolean(tag || query.trim() || view !== "all" || collection || listed.length) && (
            <div className="knowledge-list-empty" role="status">
              <FileText size={25} aria-hidden="true" />
              <strong>
                {tag
                  ? "没有符合当前筛选的笔记"
                  : query.trim()
                    ? `未找到与「${query.trim().slice(0, 30)}」匹配的笔记`
                    : view === "favorites"
                      ? "还没有收藏笔记"
                      : view === "recent"
                        ? "还没有最近记录"
                        : collection
                          ? "这个集合还没有笔记"
                          : "笔记会显示在这里"}
              </strong>
              {(query.trim() || view !== "all" || collection) && (
                <p>
                  {query.trim()
                    ? "试试其他关键词，或调整搜索范围。"
                    : view === "favorites"
                      ? "收藏常用笔记，之后可以在这里快速找到。"
                      : view === "recent"
                        ? "打开过的笔记会出现在这里。"
                        : "写下想法，也可以导入已有的 Markdown。"}
                </p>
              )}
              <div className="knowledge-list-empty-actions">
                {query && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setQuery("");
                      search.current?.focus();
                    }}
                  >
                    清除搜索
                  </Button>
                )}
                {(tag || collection || view !== "all") && (
                  <Button size="sm" variant="ghost" onClick={clearFilters}>
                    重置全部筛选
                  </Button>
                )}
                {query.trim() && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void run(() => create(query.trim()))}
                  >
                    {`以「${query.trim().slice(0, 10)}」新建`}
                  </Button>
                )}
              </div>
            </div>
          )}
      </nav>
      <footer className="knowledge-library-footer">
        <Button size="sm" variant="ghost" onClick={() => setPanel("trash")}>
          <Trash2 size={15} />
          回收站
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setPanel("sync")}>
          <RefreshCw size={14} />
          同步设置
        </Button>
      </footer>
      <input
        ref={input}
        type="file"
        accept=".md,.markdown,.txt"
        aria-label="导入 Markdown 笔记"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file)
            void run(async () => {
              await select(await actions.importMarkdown(file), true);
            });
        }}
      />
      <PanelResizer
        edge="right"
        variable="--w-sidebar-override"
        label="调整侧边栏宽度"
        width={workbench.state.sidebarWidth}
        min={SIDEBAR_MIN_WIDTH}
        max={SIDEBAR_MAX_WIDTH}
        getPanel={() => sidebarElement.current}
        onCommit={(width) => workbench.setState((current) => setSidebarWidth(current, width))}
      />
    </aside>
  );
}
