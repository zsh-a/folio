import type { ComponentProps, ReactNode } from "react";
import {
  Button,
  IconButton,
  ResourceViews,
  Spinner,
  useAdaptiveLayout,
  WorkspaceTrigger,
} from "@folio/react";
import { RefreshCw, Search, Settings2, X } from "lucide-react";
import { MarketSearch } from "./search/MarketSearch";

export const marketViews = [
  { id: "overview", label: "观察台", short: "观察" },
  { id: "watchlist", label: "自选", short: "自选" },
  { id: "sectors", label: "行业洞察", short: "行业" },
  { id: "macro", label: "宏观研究", short: "宏观" },
] as const;
export type MarketView = (typeof marketViews)[number]["id"];

export function DemoSwitch({ onSwitch }: { onSwitch: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="ma-demo-action"
      aria-label="退出演示"
      title="当前为示例行情，点击退出演示"
      onClick={onSwitch}
    >
      示例行情
      <X size={13} />
    </Button>
  );
}

export function MarketHeader({
  view,
  onView,
  onSource,
  onRefresh,
  refreshing,
  demoAction,
  hide,
  ...search
}: Omit<ComponentProps<typeof MarketSearch>, "collapsed" | "macro"> & {
  view: MarketView;
  onView: (v: MarketView) => void;
  onSource: () => void;
  onRefresh: (() => void) | null;
  refreshing: boolean;
  demoAction: ReactNode;
  hide: boolean;
}) {
  const compact = useAdaptiveLayout() === "compact";
  const compactWatch = compact && view === "watchlist";
  return (
    <header className="ma-header ui-app-toolbar" inert={hide}>
      <div className="ma-wordmark ui-location">
        <WorkspaceTrigger />
        {!compact && <b>市场</b>}
      </div>
      <ResourceViews
        className="ma-view-nav"
        label="市场视图"
        views={marketViews.map(({ id, label, short }) => ({ id, label: compact ? short : label }))}
        value={view}
        onValueChange={onView}
      />
      <MarketSearch {...search} collapsed={compact} macro={view === "macro"} />
      {!compactWatch && (
        <div className="ma-header-actions ui-header-actions">
          {compact && (
            <IconButton
              label={view === "macro" ? "搜索宏观研究" : "搜索证券"}
              onClick={() => search.discovery.setSearchOpen(true)}
            >
              <Search size={18} />
            </IconButton>
          )}
          {view !== "macro" && (
            <>
              {!compact && demoAction}
              {!compact && onRefresh && (
                <IconButton
                  label="刷新行情"
                  className="ma-refresh"
                  title="刷新行情"
                  disabled={refreshing}
                  onClick={onRefresh}
                >
                  {refreshing ? <Spinner size="sm" /> : <RefreshCw size={16} />}
                </IconButton>
              )}
              {compact && search.demo ? (
                <Button
                  variant="ghost"
                  className="ma-demo-action"
                  aria-label="示例行情，数据来源与市场时段"
                  onClick={onSource}
                >
                  示例
                </Button>
              ) : (
                <IconButton
                  label="数据来源与市场时段"
                  title="数据来源与市场时段"
                  onClick={onSource}
                >
                  <Settings2 size={17} />
                </IconButton>
              )}
            </>
          )}
        </div>
      )}
    </header>
  );
}
