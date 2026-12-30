import { useMemo, type MouseEvent } from "react";
import { Button, ResourceSearch, IconButton } from "@folio/react";
import { FileText, ScanSearch } from "lucide-react";
import { setFolderExpanded } from "./workbench";
import { LibraryFilters } from "./LibraryFilters";
import { NoteResults } from "./NoteResults";
import { NoteFileTree, type TreeTarget } from "./NoteFileTree";
import type { KnowledgeWorkbench } from "./useKnowledgeWorkbench";
import { KnowledgeStart } from "../home/KnowledgeStart";
import { useLibraryHold } from "./useLibraryHold";

export function KnowledgeLibrary({ controller }: { controller: KnowledgeWorkbench }) {
  const {
    state,
    busy,
    tag,
    listed,
    summary,
    query,
    setQuery,
    collection,
    setTreeMenu,
    treeEdit,
    setTreeEdit,
    setMoveTarget,
    view,
    input,
    search,
    libraryRef,
    workbench,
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
  const favorites = useMemo(() => new Set(workbench.state.favorites), [workbench.state.favorites]);
  const hold = useLibraryHold((x, y, target, trigger) => setTreeMenu({ x, y, target, trigger }));
  function openMenu(event: MouseEvent, target: TreeTarget) {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const atButton = event.type === "click" || (!event.clientX && !event.clientY);
    if (!(event.currentTarget instanceof HTMLElement)) return;
    setTreeMenu({
      trigger: event.currentTarget,
      x: atButton ? rect.right : event.clientX,
      y: atButton ? rect.bottom : event.clientY,
      target,
    });
  }
  const empty =
    !controller.notes.length && !state.folders.length && !treeEdit && !collection && !query;
  return (
    <main
      className="knowledge-library"
      aria-label="笔记库"
      ref={libraryRef}
      tabIndex={-1}
      inert={!controller.listOpen}
    >
      {empty ? (
        <KnowledgeStart controller={controller} />
      ) : (
        <>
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
                  const target = libraryRef.current?.querySelector<HTMLButtonElement>(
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
          <LibraryFilters controller={controller} />
          <nav
            className="knowledge-note-list"
            aria-label="笔记列表"
            {...hold}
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
                  quotes={view === "quotes"}
                  activeId={controller.previousId}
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
                activeId={controller.previousId}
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
              Boolean(
                tag ||
                controller.day ||
                query.trim() ||
                view !== "all" ||
                collection ||
                listed.length,
              ) && (
                <div className="knowledge-list-empty" role="status">
                  <FileText size={25} aria-hidden="true" />
                  <strong>
                    {tag
                      ? "没有符合当前筛选的笔记"
                      : query.trim()
                        ? `未找到与「${query.trim().slice(0, 30)}」匹配的笔记`
                        : view === "quotes"
                          ? "还没有摘录"
                          : view === "inbox"
                            ? "没有待整理的笔记"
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
                            : view === "quotes"
                              ? "从阅读器保存的摘录会出现在这里。"
                              : view === "inbox"
                                ? "所有笔记都已整理。"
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
                    {(tag || controller.day || collection || view !== "all") && (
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
        </>
      )}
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
    </main>
  );
}
