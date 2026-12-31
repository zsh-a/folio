import { isResearchResult, publishResearch, researchTarget } from "@folio/research-core/search";
import type { SearchDocument, SearchResult } from "@folio/core";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Search, X } from "lucide-react";
import {
  citationRoute,
  excerptFromResult,
  resultDocument,
  sameExcerpt,
  EMPTY_RESEARCH,
} from "@folio/research-core";
import { ResearchPanel } from "../research/components/ResearchPanel";
import { ChoiceSelect, Button, IconButton, CommandInput, Kbd, useRuntime } from "@folio/react";
import { workspaceServices } from "../workspace";
import type { RecentWorkspace } from "../shell/recent-workspaces";
import { StorageMaintenanceDialogs } from "../workbench/StorageMaintenanceDialogs";
import { useCommands } from "./commands/useCommands";
import { FILTERS, parseQuery, type SearchFilterId } from "./commands/filters";
import { centerRows, type CenterRow } from "./commands/rows";
import { useSearchResults } from "./commands/useSearchResults";
import { SearchFilters } from "./commands/SearchFilters";
import { CommandSurface, CommandModes } from "./commands/CommandSurface";
import { CenterList } from "./commands/CenterList";
import "./commands/center.css";
export { CommandProvider } from "./commands/context";

const emptyLibrary = () => EMPTY_RESEARCH;
const noSubscription = () => () => {};

export function CommandCenter(props: {
  mode: "commands" | "search" | null;
  active: string;
  recent: readonly RecentWorkspace[];
  targets: readonly RecentWorkspace[];
  onClose: () => void;
  onNavigate: (document: SearchDocument) => void;
  onSettings: () => void;
}) {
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
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const input = useRef<HTMLInputElement>(null);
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
  const { counts, results } = useSearchResults({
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
          expanded,
        );
  const row = rows[active];
  const selectedResult = row && "result" in row ? row.result : undefined;
  const changeText = (next: string) => {
    setText(next);
    setActive(0);
    setExpanded(new Set());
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
    setExpanded(new Set());
  }, [open]);
  useLayoutEffect(() => {
    if (open && view === "search") input.current?.focus({ preventScroll: true });
  }, [open, view, props.mode]);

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
    } else if ("more" in item) {
      setExpanded((books) => new Set(books).add(item.more.book));
      input.current?.focus();
    } else openResult(item.result);
  };

  return (
    <>
      <CommandSurface
        mode={props.mode}
        research={view === "research"}
        input={input}
        onClose={props.onClose}
        text={text}
        onQuery={changeText}
        onHighlight={setActive}
        field={
          view === "search" && (
            <div className="command-center-field">
              <Search size={20} aria-hidden />
              <CommandInput
                ref={input}
                placeholder={
                  props.mode === "search" ? "搜索工具、笔记、文件…" : "搜索内容或输入命令…"
                }
                aria-label={props.mode === "search" ? "全局搜索" : "搜索命令"}
              />
              {text && (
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
        <CommandModes
          filters={
            view === "search" && contentMode && open ? (
              <SearchFilters
                searching={query.trim().length > 0}
                counts={counts}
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
            ) : null
          }
          inLibrary={view === "research"}
          queryMode={parsed.mode}
          collections={research ? library.collections.length : null}
          onPrefix={insertPrefix}
          onSearch={() => {
            setView("search");
            if (!contentMode) changeText(query);
            input.current?.focus();
          }}
          onLibrary={() => {
            setFocus(undefined);
            setView("research");
          }}
        />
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
            {contentMode && filter === "research" && (
              <label className="flex items-center gap-2 px-4 py-2 text-xs text-muted">
                集合范围
                <ChoiceSelect
                  label="集合搜索范围"
                  className="min-w-0 flex-1"
                  value={scope}
                  onValueChange={(next) => {
                    setScope(next);
                    setActive(0);
                  }}
                  options={[
                    { value: "", label: "全部集合" },
                    ...library.collections.map((item) => ({ value: item.id, label: item.name })),
                  ]}
                />
              </label>
            )}

            <CenterList
              rows={rows}
              active={active}
              activate={activate}
              commandMode={parsed.mode === "commands"}
            />
            <div className="command-center-status">
              <span role="status" aria-live="polite">
                {rows.filter((item) => !("more" in item)).length} 项
              </span>
              <span className="command-keymap">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> 选择
                <Kbd>Enter</Kbd> 打开
                <Kbd>Esc</Kbd> 关闭
              </span>
            </div>
            {research &&
              // Saving needs a destination; 资料集合 above is where the first one is made.
              library.collections.length > 0 &&
              selectedResult?.document.kind !== "app" &&
              selectedResult?.document.body?.trim() &&
              citationRoute(selectedResult?.document.route) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
                  <span className="text-xs text-faint">保存正文到</span>
                  <ChoiceSelect
                    label="摘录目标集合"
                    value={selectedCollection?.id ?? ""}
                    onValueChange={(next) => setCollectionId(next)}
                    className="min-w-0 flex-1"
                    options={library.collections.map((item) => ({
                      value: item.id,
                      label: item.name,
                    }))}
                  />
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
