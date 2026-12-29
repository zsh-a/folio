import type {
  MarketAtlasSnapshot,
  MarketInstrument,
  QuoteSnapshot,
  MarketWatchlistGroup,
} from "@folio/market-data";
import {
  AdaptiveOverlay,
  Button,
  IconButton,
  Input,
  EmptyState,
  ResourceSearch,
  useAdaptiveLayout,
} from "@folio/react";
import { ListFilter, Pencil, Plus, Trash2, Search, Ellipsis, ChevronDown } from "lucide-react";
import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { DataStamp } from "../components/DataStamp";
import { WatchTools, type WatchMode, type WatchPanel } from "./WatchTools";
import { WatchRows } from "./WatchRows";
import type { WatchModel } from "./useMarketWatchlists";

type Panel =
  | { kind: "create" | "manage" }
  | { kind: "delete" | "rename"; group: MarketWatchlistGroup };
function GroupPanel({
  model,
  initial,
  anchor,
  close,
}: {
  model: WatchModel;
  initial: "manage" | "create";
  anchor: RefObject<HTMLButtonElement | null>;
  close: () => void;
}) {
  const [panel, setPanel] = useState<Panel>({ kind: initial });
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const cancel = useRef<HTMLButtonElement>(null);
  const groups = model.watchlists.groups;
  const key = value.trim().normalize("NFKC").toLowerCase();
  const normalize = (s: string) => s.normalize("NFKC").toLowerCase();
  const filtered = groups.filter((g) => normalize(g.name).includes(key));
  const duplicate = groups.some(
    (g) => normalize(g.name) === key && (panel.kind !== "rename" || g.id !== panel.group.id),
  );
  const title = {
    manage: "管理分组",
    create: "新建分组",
    rename: "重命名分组",
    delete: "删除分组",
  }[panel.kind];
  const edit = (next: Panel) => {
    setValue(next.kind === "rename" ? next.group.name : "");
    setPanel(next);
  };
  const back = () => (panel.kind === initial ? close() : edit({ kind: "manage" }));
  return (
    <AdaptiveOverlay
      key={panel.kind}
      anchorRef={anchor}
      open
      title={title}
      onClose={back}
      {...(panel.kind === "manage"
        ? {}
        : { initialFocusRef: panel.kind === "delete" ? cancel : input })}
      className="ma-group-dialog"
    >
      {panel.kind === "manage" ? (
        <>
          <Input
            ref={input}
            type="search"
            aria-label="查找分组"
            placeholder="查找分组"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <div className="ma-group-list">
            {!filtered.length && <p role="status">没有匹配的分组</p>}
            {filtered.map((g) => (
              <div key={g.id}>
                <button
                  type="button"
                  aria-pressed={g.id === model.activeGroup.id}
                  onClick={() => {
                    model.selectGroup(g.id);
                    close();
                  }}
                >
                  {g.name} <small>{g.instrumentIds.length} 项</small>
                </button>
                <Button
                  variant="ghost"
                  className="ui-icon-btn"
                  aria-label={"重命名 " + g.name}
                  title="重命名"
                  onClick={() => edit({ kind: "rename", group: g })}
                >
                  <Pencil size={15} />
                </Button>
                <Button
                  variant="ghost"
                  className="ui-icon-btn"
                  aria-label={"删除 " + g.name}
                  title={groups.length === 1 ? "至少保留一个分组" : "删除分组"}
                  disabled={groups.length === 1}
                  onClick={() => edit({ kind: "delete", group: g })}
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            ))}
          </div>
          {groups.length === 1 && <small>至少保留一个分组。</small>}
        </>
      ) : panel.kind === "delete" ? (
        <>
          <p>
            删除「{panel.group.name}」及其中的 {panel.group.instrumentIds.length}{" "}
            个自选标记？其他分组不受影响。
          </p>
          <div className="ma-group-actions">
            <Button ref={cancel} onClick={back}>
              取消
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                model.deleteGroup(panel.group.id);
                close();
              }}
            >
              确认删除分组
            </Button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!key || duplicate) return;
            if (panel.kind === "rename") model.renameGroup(panel.group.id, value.trim());
            else model.createGroup(value.trim());
            close();
          }}
        >
          <Input
            ref={input}
            aria-label="分组名称"
            aria-invalid={duplicate}
            value={value}
            placeholder="分组名称"
            onChange={(e) => setValue(e.target.value)}
          />
          {duplicate && (
            <p role="alert" className="ma-error">
              已有同名分组，请换一个名称。
            </p>
          )}
          <div className="ma-group-actions">
            <Button type="button" onClick={back}>
              取消
            </Button>
            <Button type="submit" variant="primary" disabled={!key || duplicate}>
              {panel.kind === "create" ? "创建" : "保存"}
            </Button>
          </div>
        </form>
      )}
    </AdaptiveOverlay>
  );
}

export function WatchView({
  model,
  allQuotes,
  snapshot,
  openInstrument,
  onSearch,
  onRefresh,
  refreshing,
  onSource,
  demoAction,
}: {
  model: WatchModel;
  allQuotes: readonly QuoteSnapshot[];
  snapshot: MarketAtlasSnapshot | null;
  openInstrument: (instrument: MarketInstrument) => void;
  onSearch: () => void;
  onRefresh: (() => void) | null;
  refreshing: boolean;
  onSource: () => void;
  demoAction: ReactNode;
}) {
  const { watchlists, activeGroup, toggleWatch, moveWatch, selectGroup } = model;
  const compact = useAdaptiveLayout() === "compact";
  const [panel, setPanel] = useState<WatchPanel>(null);
  const [mode, setMode] = useState<WatchMode>("browse");
  const [sort, setSort] = useState("manual");
  const [filter, setFilter] = useState("");
  const [finding, setFinding] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const groupButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const manageButton = useRef<HTMLButtonElement>(null);
  const editing = compact && mode === "edit";
  useLayoutEffect(() => {
    if (finding) search.current?.focus();
  }, [finding]);
  const selectedTab = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    selectedTab.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    setFilter("");
    setFinding(false);
    setMode("browse");
    setSort("manual");
  }, [activeGroup.id]);
  const watched = activeGroup.instrumentIds.flatMap((id) => {
    const quote = allQuotes.find((q) => q.instrument.id === id);
    return quote ? [quote] : [];
  });
  return (
    <section className="ma-watch" data-mode={compact ? mode : "desktop"}>
      {compact ? (
        <div className="ma-watch-title">
          <Button
            variant="ghost"
            className="ma-switch-group"
            ref={groupButton}
            aria-label={"切换自选分组：" + activeGroup.name}
            onClick={() => setPanel("groups")}
          >
            <span>{activeGroup.name}</span>
            <ChevronDown size={16} />
          </Button>
          {demoAction}
          {mode !== "browse" ? (
            <Button variant="ghost" onClick={() => setMode("browse")}>
              完成
            </Button>
          ) : (
            <>
              <IconButton label="添加证券" onClick={onSearch}>
                <Plus size={21} />
              </IconButton>
              <IconButton label="更多自选操作" ref={more} onClick={() => setPanel("more")}>
                <Ellipsis size={20} />
              </IconButton>
            </>
          )}
        </div>
      ) : (
        <div className="ma-watchlist-groups">
          <nav aria-label="自选分组">
            {watchlists.groups.map((group) => (
              <Button
                key={group.id}
                ref={group.id === activeGroup.id ? selectedTab : undefined}
                variant="ghost"
                aria-pressed={group.id === activeGroup.id}
                onClick={() => selectGroup(group.id)}
              >
                {group.name}
                <small>{group.instrumentIds.length}</small>
              </Button>
            ))}
          </nav>
          <div className="ma-group-tools">
            <Button ref={manageButton} size="sm" variant="ghost" onClick={() => setPanel("manage")}>
              <ListFilter size={16} />
              管理分组
            </Button>
            <Button ref={createButton} size="sm" variant="ghost" onClick={() => setPanel("create")}>
              <Plus size={16} />
              新建分组
            </Button>
            {!!activeGroup.instrumentIds.length && (
              <Button variant="primary" onClick={onSearch}>
                <Search size={16} />
                搜索证券
              </Button>
            )}
          </div>
        </div>
      )}
      {(panel === "more" || panel === "groups") && (
        <WatchTools
          panel={panel}
          setPanel={setPanel}
          anchor={panel === "more" ? more : groupButton}
          model={model}
          count={watched.length}
          sort={sort}
          onSort={setSort}
          onSearch={() => setFinding(true)}
          onMode={setMode}
          onRefresh={onRefresh}
          onSource={onSource}
          refreshing={refreshing}
        />
      )}
      {(panel === "manage" || panel === "create") && (
        <GroupPanel
          initial={panel}
          anchor={panel === "create" ? createButton : manageButton}
          model={model}
          close={() => setPanel(null)}
        />
      )}
      {compact && !editing && (finding || filter) && (
        <div className="ma-watch-find">
          <ResourceSearch
            ref={search}
            aria-label="查找组内证券"
            placeholder="名称或代码"
            value={filter}
            onValueChange={setFilter}
          />
          <Button
            variant="ghost"
            onClick={() => {
              setFinding(false);
              setFilter("");
            }}
          >
            取消
          </Button>
        </div>
      )}
      <WatchRows
        compact={compact}
        mode={mode}
        sort={editing ? "manual" : sort}
        onSort={setSort}
        filter={editing ? "" : filter}
        onFilter={setFilter}
        quotes={watched}
        group={activeGroup.id}
        key={activeGroup.id}
        onMove={moveWatch}
        onOpen={(q) => openInstrument(q.instrument)}
        onWatch={toggleWatch}
      />
      {!activeGroup.instrumentIds.length && (
        <EmptyState
          title="开始整理你的研究标的"
          description="搜索证券，在详情中选择分组并加入自选。"
          action={
            <Button variant="primary" onClick={onSearch}>
              搜索证券
            </Button>
          }
        />
      )}
      {activeGroup.instrumentIds.length > watched.length && (
        <p className="ma-caption">
          {activeGroup.instrumentIds.length - watched.length} 只证券尚未取得行情。
          <Button variant="ghost" onClick={onSearch}>
            搜索证券
          </Button>
        </p>
      )}
      {snapshot && (
        <DataStamp source={snapshot.provider} quality={snapshot.quality} at={snapshot.receivedAt} />
      )}
    </section>
  );
}
