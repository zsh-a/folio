import { useMemo, useRef, useState } from "react";
import {
  AdaptiveOverlay,
  Button,
  ChoiceSelect,
  IconButton,
  ResourceViews,
  useMediaQuery,
} from "@folio/react";
import { ChevronDown, FolderPlus, List, ListTree, SlidersHorizontal, X } from "lucide-react";
import type { KnowledgeWorkbench } from "./useKnowledgeWorkbench";
import { localDay } from "../editor/format";

const views = [
  { id: "all", label: "全部" },
  { id: "recent", label: "最近" },
  { id: "favorites", label: "收藏" },
  { id: "quotes", label: "摘录" },
  { id: "inbox", label: "待整理" },
] as const;

export function LibraryFilters({ controller: c }: { controller: KnowledgeWorkbench }) {
  const {
    view,
    setView,
    query,
    summary,
    setSummary,
    collection,
    setCollection,
    tag,
    setTag,
    day,
    setDay,
    state,
  } = c;
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const tags = useMemo(
    () =>
      Array.from(new Set(c.notes.flatMap((note) => note.tags))).sort((a, b) => a.localeCompare(b)),
    [c.notes],
  );
  const tree = !summary && !query.trim() && view === "all";
  function toggleTree() {
    if (!tree) {
      setView("all");
      c.setQuery("");
    }
    setSummary(tree);
  }
  return (
    <>
      <div className="kn-views">
        <ResourceViews label="笔记范围" views={views} value={view} onValueChange={setView} />
        <div className="kn-views-tools">
          {tree && (
            <IconButton
              label="新建目录"
              title="新建目录"
              onClick={() => c.setTreeEdit({ kind: "create", parent: "", path: "" })}
            >
              <FolderPlus size={17} />
            </IconButton>
          )}
          <IconButton
            label={tree ? "摘要视图" : "目录视图"}
            title={tree ? "按最近修改排列" : "按目录浏览"}
            onClick={toggleTree}
          >
            {tree ? <List size={17} /> : <ListTree size={17} />}
          </IconButton>
          <IconButton
            label="筛选笔记"
            title="集合、标签与日期"
            aria-haspopup="dialog"
            aria-expanded={open}
            ref={anchor}
            onClick={() => setOpen(true)}
          >
            <SlidersHorizontal size={16} />
          </IconButton>
        </div>
      </div>
      {Boolean(tag || day || collection || query.trim() || view === "inbox") && (
        <div className="kn-active-filters">
          {collection && (
            <Button
              variant="ghost"
              size="sm"
              aria-label="取消集合筛选"
              onClick={() => setCollection("")}
            >
              <span>{state.collections[collection]?.name ?? "集合未同步"}</span>
              <X size={14} />
            </Button>
          )}
          {tag && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`取消标签筛选：${tag}`}
              onClick={() => setTag("")}
            >
              <span>#{tag}</span>
              <X size={14} />
            </Button>
          )}
          {day && (
            <Button variant="ghost" size="sm" onClick={() => setDay("")}>
              {day}
              <X size={14} />
            </Button>
          )}
          {view === "inbox" && <span>根目录中未设置集合和标签的笔记</span>}
          {query.trim() && <span role="status">{c.filtered.length} 篇匹配</span>}
        </div>
      )}
      <AdaptiveOverlay
        title="筛选笔记"
        open={open}
        anchorRef={anchor}
        onClose={() => setOpen(false)}
        className="kn-filter-panel"
      >
        <div className="kn-filter-field">
          集合
          <ChoiceSelect
            label="筛选笔记集合"
            value={collection}
            onValueChange={setCollection}
            options={[
              { value: "", label: "全部集合" },
              ...Object.values(state.collections).map((item) => ({
                value: item.id,
                label: item.name,
              })),
            ]}
          />
        </div>
        <div className="kn-filter-field">
          标签
          <ChoiceSelect
            label="筛选标签"
            value={tag}
            onValueChange={setTag}
            options={[
              { value: "", label: "全部标签" },
              ...tags.map((name) => ({ value: name, label: "#" + name })),
            ]}
          />
        </div>
        {open && <Activity controller={c} />}
        <div className="kn-filter-actions">
          <Button
            variant="ghost"
            onClick={() => {
              setCollection("");
              setTag("");
              setDay("");
            }}
          >
            清除筛选
          </Button>
          <Button variant="primary" onClick={() => setOpen(false)}>
            查看 {c.filtered.length} 篇
          </Button>
        </div>
      </AdaptiveOverlay>
    </>
  );
}

function Activity({ controller: c }: { controller: KnowledgeWorkbench }) {
  const shortViewport = useMediaQuery("(height < 500px)");
  const days = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of c.notes) {
      const key = localDay(new Date(note.updatedAt));
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const today = new Date();
    return Array.from({ length: 24 * 7 }, (_, i) => {
      const date = new Date(today);
      date.setDate(date.getDate() - 23 * 7 - ((today.getDay() + 6) % 7) + i);
      const key = localDay(date);
      return { key, count: counts.get(key) ?? 0, future: date > today };
    });
  }, [c.notes]);
  return (
    <details className="kn-activity" open={!c.mobile && !shortViewport}>
      <summary>
        最后修改 · 最近 24 周 <ChevronDown size={14} />
      </summary>
      <div aria-label="笔记更新分布">
        {days.map((d) => {
          const label = d.key + " · " + d.count + " 篇";
          return (
            <button
              key={d.key}
              type="button"
              title={label}
              aria-label={label}
              hidden={d.future}
              disabled={!d.count}
              data-level={Math.min(d.count, 4)}
              aria-pressed={d.key === c.day}
              onClick={() => c.setDay(c.day === d.key ? "" : d.key)}
            />
          );
        })}
      </div>
      <footer>
        <span>{days[0]?.key.slice(5)}</span>
        <span>今天</span>
      </footer>
      {c.day && (
        <Button variant="ghost" onClick={() => c.setDay("")}>
          {c.day}
          <X size={14} />
        </Button>
      )}
    </details>
  );
}
