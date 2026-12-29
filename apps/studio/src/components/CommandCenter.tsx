import { isResearchResult, publishResearch, researchTarget } from "@folio/research-core/search";
import type { SearchDocument, SearchResult } from "@folio/core";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Search, ChevronRight, AtSign, BookMarked, X } from "lucide-react";
import {
  citationRoute,
  excerptFromResult,
  resultDocument,
  sameExcerpt,
  EMPTY_RESEARCH,
} from "@folio/research-core";
import { ResearchPanel } from "../research/components/ResearchPanel";
import { Button, IconButton, Kbd, Select, useRuntime } from "@folio/react";
import { workspaceServices } from "../workspace";
import type { RecentWorkspace } from "../shell/recent-workspaces";
import { StorageMaintenanceDialogs } from "../workbench/StorageMaintenanceDialogs";
import { useCommands } from "./commands/useCommands";
import { FILTERS, parseQuery, type SearchFilterId } from "./commands/filters";
import { centerRows, type CenterRow } from "./commands/rows";
import { useSearchResults } from "./commands/useSearchResults";
import { SearchFilters } from "./commands/SearchFilters";
import { CommandSurface } from "./commands/CommandSurface";
import { CenterList } from "./commands/CenterList";
import "./commands/center.css";
export { CommandProvider } from "./commands/context";

const emptyLibrary = () => EMPTY_RESEARCH;
const noSubscription = () => () => {};

export function CommandCenter(props: {
  mode: "commands" | "search" | "inline" | null;
  homeSearch: HTMLDivElement | null;
  onType: () => void;
  active: string;
  recent: readonly RecentWorkspace[];
  targets: readonly RecentWorkspace[];
  onClose: () => void;
  onNavigate: (document: SearchDocument) => void;
  onSettings: () => void;
}) {
  const inline = props.homeSearch !== null && (props.mode === "inline" || props.mode === null);
  const open = props.mode !== null;
  const { commands, storageMaintenance } = useCommands(
    props.active,
    props.onSettings,
    props.targets,
  );
  const services = useRuntime();
  const search = services.search;
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<SearchFilterId>("all");
  const [active, setActive] = useState(0);

  const input = useRef<HTMLInputElement>(null);
  const resultsList = useRef<HTMLDivElement>(null);
  const keyboardSelection = useRef(false);
  const resultsId = useId();

  const [view, setView] = useState<"search" | "research">("search");
  const research = useMemo(
    () => (services.metadata ? workspaceServices(services).research : undefined),
    [services],
  );
  const library = useSyncExternalStore(
    research?.subscribe ?? noSubscription,
    research?.getSnapshot ?? emptyLibrary,
  );
  const [scope, setScope] = useState("");
  const [focus, setFocus] = useState<{
    excerpt: string;
    field: "note" | "text";
    start?: number;
    end?: number;
    exact?: string;
  }>();
  const [collectionId, setCollectionId] = useState("");
  const [researchReady, setResearchReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let live = true;
    setResearchReady(false);
    if (!research) return;
    void research.ready.then(
      () => {
        if (live) setResearchReady(true);
      },
      (reason) => {
        if (live) setMessage(String(reason));
      },
    );
    return () => {
      live = false;
    };
  }, [research]);
  useEffect(() => {
    if (!search || !researchReady) return;
    let live = true;
    void search.ready.then(() => {
      if (live) publishResearch(search, library);
    });
    return () => {
      live = false;
    };
  }, [search, researchReady, library]);
  useEffect(() => {
    if (scope && !library.collections.some((item) => item.id === scope)) setScope("");
  }, [library, scope]);
  const selectedCollection =
    library.collections.find((item) => item.id === collectionId) ?? library.collections[0];
  const run = (action: () => Promise<void>) => {
    if (busy || !researchReady) return;
    setBusy(true);
    setMessage("正在保存…");
    void action()
      .then(
        () => setMessage("已保存到本地"),
        (reason) => setMessage(`保存失败：${String(reason)}`),
      )
      .finally(() => setBusy(false));
  };

  const filters = FILTERS.filter(
    (item) => services.metadata || !["knowledge", "research"].includes(item.id),
  );
  const parsed = parseQuery(text, filters);
  const filter = parsed.mode === "scoped" ? parsed.filter : selected;
  const query = parsed.query;
  const contentMode =
    parsed.mode === "scoped" || (props.mode === "search" && parsed.mode === "mixed");
  const { documents, results } = useSearchResults({
    enabled: open && view === "search" && (contentMode || parsed.mode === "mixed"),
    filter,
    query,
    recent: props.recent,
    scope,
    researchReady,
    onError: setMessage,
  });
  const rows: CenterRow[] =
    parsed.mode === "scopes"
      ? parsed.choices.map((choice) => ({ filter: choice, group: "选择搜索范围" }))
      : centerRows(
          contentMode ? "content" : parsed.mode === "commands" ? "commands" : "mixed",
          query,
          commands,
          results,
          props.active,
        );
  const row = rows[active];
  const selectedResult = row && "result" in row ? row.result : undefined;
  const changeText = (next: string) => {
    setText(next);
    setActive(0);
  };
  const insertPrefix = (prefix: string) => {
    const activePrefix = parsed.mode === "commands" ? ">" : parsed.mode === "mixed" ? "" : "@";
    changeText(activePrefix === prefix ? query : prefix + query);
    input.current?.focus();
  };
  useLayoutEffect(() => {
    if (open) return;
    setText("");
    setSelected("all");
    setScope("");
    setFocus(undefined);
    setView("search");
    setActive(0);
  }, [open]);
  useLayoutEffect(() => {
    if (open && view === "search") input.current?.focus({ preventScroll: true });
  }, [open, view, props.mode]);

  useLayoutEffect(() => {
    if (!open || !keyboardSelection.current) return;
    resultsList.current
      ?.querySelector<HTMLElement>(`[data-result-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
    keyboardSelection.current = false;
  }, [active, open]);

  useLayoutEffect(() => {
    if (resultsList.current) resultsList.current.scrollTop = 0;
  }, [text, filter, open]);

  useEffect(() => {
    setActive((value) => Math.min(Math.max(0, rows.length - 1), value));
  }, [rows.length]);

  const openResult = (result: SearchResult | undefined): void => {
    if (result === undefined) return;
    if (isResearchResult(result.document)) {
      const target = researchTarget(result.document);
      if (
        !target ||
        !library.collections
          .find((item) => item.id === target.collection)
          ?.excerpts.some((item) => item.id === target.excerpt)
      ) {
        setMessage("该摘录已不存在，请重新搜索");
        return;
      }
      setCollectionId(target.collection);
      setFocus({
        excerpt: target.excerpt,
        field: target.field,
        ...(result.match
          ? {
              start: target.offset + result.match.start,
              end: target.offset + result.match.end,
              exact: result.document.body?.slice(result.match.start, result.match.end) ?? "",
            }
          : {}),
      });
      setView("research");
      return;
    }
    props.onNavigate(resultDocument(result));
    props.onClose();
  };

  const activate = (item: CenterRow) => {
    if ("filter" in item) {
      changeText("@" + item.filter.label + " ");
      input.current?.focus();
    } else if ("command" in item) {
      props.onClose();
      item.command.run();
    } else openResult(item.result);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (!open && event.key === "ArrowDown") {
      event.preventDefault();
      props.onType();
      return;
    }
    if (!open) {
      if (event.key === "Escape") event.currentTarget.blur();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      props.onClose();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      keyboardSelection.current = true;
      setActive((value) => Math.min(Math.max(0, rows.length - 1), value + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      keyboardSelection.current = true;
      setActive((value) => Math.max(0, value - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (row) activate(row);
    }
  };

  return (
    <>
      <CommandSurface
        host={inline && view === "search" ? props.homeSearch : null}
        mode={props.mode}
        research={view === "research"}
        input={input}
        onClose={props.onClose}
        field={
          view === "search" && (
            <div className="command-center-field">
              <Search size={20} aria-hidden />
              <input
                ref={input}
                value={open ? text : ""}
                onChange={(event) => {
                  const next = event.target.value;
                  if (inline && !next) props.onClose();
                  else if (!open) props.onType();
                  changeText(next);
                }}
                onKeyDown={onKeyDown}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  inline
                    ? "搜索笔记、文件或执行命令…"
                    : props.mode === "search"
                      ? "搜索工具、笔记、文件…"
                      : "搜索内容或输入命令…"
                }
                aria-label={
                  inline ? "搜索或执行命令" : props.mode === "search" ? "全局搜索" : "搜索命令"
                }
                aria-controls={open ? resultsId : undefined}
                aria-autocomplete="list"
                aria-activedescendant={open && row ? `${resultsId}-${active}` : undefined}
              />
              {!inline && text && (
                <IconButton
                  label="清空搜索"
                  size="sm"
                  onClick={() => {
                    changeText("");
                    input.current?.focus();
                  }}
                >
                  <X size={15} />
                </IconButton>
              )}
            </div>
          )
        }
      >
        <div className="command-center-modes">
          {(view === "research" || props.mode === "search") && (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              aria-pressed={view === "search" && contentMode}
              onClick={() => {
                setView("search");
                if (!contentMode) changeText(query);
                input.current?.focus();
              }}
            >
              <Search size={14} />
              工作区搜索
            </Button>
          )}
          {view === "search" && (
            <>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => insertPrefix(">")}
                aria-pressed={parsed.mode === "commands"}
              >
                <ChevronRight size={15} />
                命令
              </Button>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => insertPrefix("@")}
                aria-pressed={parsed.mode === "scopes" || parsed.mode === "scoped"}
              >
                <AtSign size={14} />
                范围
              </Button>
            </>
          )}
          {research && (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              aria-pressed={view === "research"}
              onClick={() => {
                setFocus(undefined);
                setView("research");
              }}
            >
              <BookMarked size={14} />
              资料集合{library.collections.length > 0 && <span>{library.collections.length}</span>}
            </Button>
          )}
        </div>
        {message && (
          <p role="status" className="px-4 py-2 text-xs text-muted">
            {message}
          </p>
        )}
        {view === "research" && research ? (
          <ResearchPanel
            library={library}
            search={search}
            store={research}
            selected={selectedCollection?.id ?? ""}
            focus={focus}
            onSelect={(id) => {
              setFocus(undefined);
              setCollectionId(id);
            }}
            busy={busy || !researchReady}
            run={run}
            onOpen={(item) => {
              props.onNavigate({
                id: item.documentId,
                title: item.title,
                source: "research",
                kind: "document",
                route: item.route,
                updatedAt: item.savedAt,
              });
              props.onClose();
            }}
          />
        ) : (
          <>
            {contentMode && open && (
              <SearchFilters
                documents={documents}
                filters={filters}
                filter={filter}
                onSelect={(id) => {
                  if (props.mode === "search") {
                    setSelected(id);
                    changeText(query);
                  } else
                    changeText("@" + filters.find((item) => item.id === id)!.label + " " + query);
                }}
              />
            )}
            {contentMode && filter === "research" && (
              <label className="flex items-center gap-2 px-4 py-2 text-xs text-muted">
                集合范围
                <Select
                  aria-label="集合搜索范围"
                  className="min-w-0 flex-1"
                  value={scope}
                  onChange={(event) => {
                    setScope(event.target.value);
                    setActive(0);
                  }}
                >
                  <option value="">全部集合</option>
                  {library.collections.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              </label>
            )}

            <CenterList
              rows={rows}
              active={active}
              id={resultsId}
              list={resultsList}
              select={setActive}
              activate={activate}
              commandMode={parsed.mode === "commands"}
            />
            <div className="command-center-status">
              <span role="status" aria-live="polite">
                {rows.length} 项
              </span>
              <span className="command-keymap">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> 选择
                <Kbd>Enter</Kbd> 打开
                <Kbd>Esc</Kbd> 关闭
              </span>
            </div>
            {research &&
              selectedResult?.document.kind !== "app" &&
              selectedResult?.document.body?.trim() &&
              citationRoute(selectedResult?.document.route) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
                  <span className="text-xs text-faint">保存正文到</span>
                  <Select
                    aria-label="摘录目标集合"
                    value={selectedCollection?.id ?? ""}
                    onChange={(event) => setCollectionId(event.target.value)}
                    className="min-w-0 flex-1"
                  >
                    {!selectedCollection && <option value="">请先创建资料集合</option>}
                    {library.collections.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="primary"
                    disabled={
                      busy ||
                      !researchReady ||
                      !selectedCollection ||
                      !selectedResult?.document.body?.trim() ||
                      !citationRoute(selectedResult?.document.route)
                    }
                    onClick={() => {
                      const result = selectedResult;
                      if (!result || !selectedCollection) return;
                      const excerpt = excerptFromResult(result, Date.now());
                      run(() =>
                        research.update((current) => ({
                          ...current,
                          collections: current.collections.map((item) =>
                            item.id !== selectedCollection.id ||
                            item.excerpts.some((saved) => sameExcerpt(saved, excerpt))
                              ? item
                              : { ...item, excerpts: [...item.excerpts, excerpt] },
                          ),
                        })),
                      );
                    }}
                  >
                    保存当前结果
                  </Button>
                </div>
              )}
          </>
        )}
      </CommandSurface>
      <StorageMaintenanceDialogs controller={storageMaintenance} />
    </>
  );
}
