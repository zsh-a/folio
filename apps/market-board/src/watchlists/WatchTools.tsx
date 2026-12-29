import { AdaptiveOverlay, Button, ChoiceSelect } from "@folio/react";
import {
  ChartNoAxesCombined,
  Check,
  FolderCog,
  FolderPlus,
  ListOrdered,
  RefreshCw,
  Search,
  Settings2,
} from "lucide-react";
import type { RefObject } from "react";
import type { WatchModel } from "./useMarketWatchlists";

export type WatchPanel = "groups" | "more" | "manage" | "create" | null;
export type WatchMode = "browse" | "compare" | "edit";
export const sortOptions = [
  { value: "manual", label: "自定义顺序" },
  { value: "day", label: "当日涨跌" },
  { value: "period", label: "区间涨跌" },
];
export function WatchTools({
  panel,
  setPanel,
  anchor,
  model,
  count,
  sort,
  onSort,
  onMode,
  onSearch,
  onSource,
  onRefresh,
  refreshing,
}: {
  panel: "groups" | "more";
  setPanel: (panel: WatchPanel) => void;
  anchor: RefObject<HTMLButtonElement | null>;
  model: WatchModel;
  count: number;
  sort: string;
  onSort: (value: string) => void;
  onMode: (mode: WatchMode) => void;
  onSearch: () => void;
  onSource: () => void;
  onRefresh: (() => void) | null;
  refreshing: boolean;
}) {
  const close = () => setPanel(null);
  const run = (fn: () => void) => {
    close();
    fn();
  };
  return (
    <AdaptiveOverlay
      open
      onClose={close}
      anchorRef={anchor}
      title={panel === "groups" ? "切换自选分组" : "自选操作"}
      className="ma-watch-tools"
    >
      {panel === "groups" ? (
        model.watchlists.groups.map((group) => (
          <Button
            key={group.id}
            variant="ghost"
            aria-pressed={group.id === model.activeGroup.id}
            onClick={() => run(() => model.selectGroup(group.id))}
          >
            <span>{group.name}</span>
            <small>{group.instrumentIds.length}</small>
            {group.id === model.activeGroup.id && <Check size={16} />}
          </Button>
        ))
      ) : (
        <>
          <Button variant="ghost" disabled={!count} onClick={() => run(() => onMode("compare"))}>
            <ChartNoAxesCombined />
            对比证券
          </Button>
          <Button variant="ghost" disabled={!count} onClick={() => run(onSearch)}>
            <Search />
            查找组内证券
          </Button>
          <Button variant="ghost" disabled={!count} onClick={() => run(() => onMode("edit"))}>
            <ListOrdered />
            调整顺序与移除
          </Button>
          <div className="ma-watch-order">
            排序
            <ChoiceSelect
              label="自选排序"
              value={sort}
              onValueChange={(value) => run(() => onSort(value))}
              options={sortOptions}
            />
          </div>
        </>
      )}
      <hr />
      <Button variant="ghost" onClick={() => setPanel("create")}>
        <FolderPlus />
        新建分组
      </Button>
      <Button variant="ghost" onClick={() => setPanel("manage")}>
        <FolderCog />
        管理分组
      </Button>
      {panel === "more" && (
        <>
          <hr />
          {onRefresh && (
            <Button variant="ghost" disabled={refreshing} onClick={() => run(onRefresh)}>
              <RefreshCw />
              刷新行情
            </Button>
          )}
          <Button variant="ghost" onClick={() => run(onSource)}>
            <Settings2 />
            数据来源与市场时段
          </Button>
        </>
      )}
    </AdaptiveOverlay>
  );
}
