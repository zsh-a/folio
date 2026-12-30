import { useLayoutEffect, useRef } from "react";
import type { MarketRegion, QuoteSnapshot } from "@folio/market-data";
import { Button, ResourceViews } from "@folio/react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { QuoteCard } from "./QuoteCard";
import type { QuoteTrendResource } from "./useQuoteTrends";
import type { WatchModel } from "../watchlists/useMarketWatchlists";

export type Region = MarketRegion | "ALL";
export type Order = "default" | "rise" | "fall";
const regions = { ALL: "全部", CN: "A 股", HK: "港股", US: "美股", GLOBAL: "全球" };

export function QuoteList({
  quotes,
  selected,
  trends,
  model,
  region,
  order,
  onRegion,
  onOrder,
  onSelect,
  onActivate,
}: {
  quotes: readonly QuoteSnapshot[];
  selected: string | undefined;
  trends: ReadonlyMap<string, QuoteTrendResource>;
  model: WatchModel;
  region: Region;
  order: Order;
  onRegion: (region: Region) => void;
  onOrder: (next: Order) => void;
  onSelect: (id: string) => void;
  onActivate: (q: QuoteSnapshot) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const SortIcon = order === "default" ? ArrowUpDown : order === "rise" ? ArrowDown : ArrowUp;
  const sortAction =
    order === "default" ? "涨幅优先" : order === "rise" ? "跌幅优先" : "恢复默认排序";
  useLayoutEffect(() => {
    const viewport = list.current;
    const target = viewport?.querySelector(".ma-quote-card.selected");
    if (!viewport || !target) return;
    const bounds = viewport.getBoundingClientRect(),
      item = target.getBoundingClientRect();
    if (item.top < bounds.top) viewport.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom) viewport.scrollTop += item.bottom - bounds.bottom;
  }, [selected, region, order]);
  return (
    <aside className="ma-assets" aria-label="全球主要资产">
      <ResourceViews
        label="市场区域"
        className="ma-regions"
        views={(Object.keys(regions) as Region[]).map((id) => ({ id, label: regions[id] }))}
        value={region}
        onValueChange={onRegion}
      />
      <div className="ma-quote-columns">
        <span>标的</span>
        <span className="ma-period">近20日</span>
        <span>现价</span>
        <Button
          variant="ghost"
          size="sm"
          aria-label={"资产排序：" + sortAction}
          title={sortAction}
          onClick={() =>
            onOrder(order === "default" ? "rise" : order === "rise" ? "fall" : "default")
          }
        >
          涨跌幅
          <SortIcon size={13} />
        </Button>
      </div>
      <div
        ref={list}
        className="ma-quote-grid"
        key={region}
        onKeyDown={(event) => {
          if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
          const options = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(".ma-quote-main"),
          );
          const index = options.indexOf(event.target as HTMLButtonElement);
          if (index < 0) return;
          event.preventDefault();
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? options.length - 1
                : (index + (event.key === "ArrowUp" ? -1 : 1) + options.length) % options.length;
          options[next]?.focus();
          onSelect(quotes[next]!.instrument.id);
        }}
      >
        {quotes.map((quote) => {
          const id = quote.instrument.id;
          return (
            <QuoteCard
              key={id}
              quote={quote}
              trend={trends.get(id)}
              selected={id === selected}
              watched={model.activeGroup.instrumentIds.includes(id)}
              groupName={model.activeGroup.name}
              onSelect={() => onActivate(quote)}
              onWatch={() => model.toggleWatch(id)}
            />
          );
        })}
      </div>
    </aside>
  );
}
