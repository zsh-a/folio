import { marketInstrumentName, type QuoteSnapshot } from "@folio/market-data";
import { Button, ChoiceSelect, IconButton } from "@folio/react";
import { ArrowUpRight, Plus, Star } from "lucide-react";
import type { WatchModel } from "../watchlists/useMarketWatchlists";
import type { QuoteTrendResource } from "./useQuoteTrends";
import { price, signed, tone, receivedTime, qualityLabel } from "../data/marketFormat";
import { Sparkline } from "../components/Sparkline";

export function WatchStrip({
  model,
  quotes,
  selected,
  trends,
  onSelect,
  onGroup,
  onSearch,
}: {
  model: WatchModel;
  quotes: QuoteSnapshot[];
  selected: string | undefined;
  trends: ReadonlyMap<string, QuoteTrendResource>;
  onSelect: (quote: QuoteSnapshot) => void;
  onGroup: () => void;
  onSearch: () => void;
}) {
  const { activeGroup, watchlists, selectGroup } = model;
  const missing = activeGroup.instrumentIds.length - quotes.length;
  return (
    <section className="ma-tape" aria-label="自选速览">
      <div className="ma-tape-group">
        <ChoiceSelect
          label="观察分组"
          options={watchlists.groups.map((g) => ({ value: g.id, label: g.name }))}
          value={activeGroup.id}
          onValueChange={selectGroup}
        />
        <Button variant="ghost" size="sm" aria-label="查看自选列表" onClick={onGroup}>
          <Star size={13} /> 自选 {activeGroup.instrumentIds.length}
          <ArrowUpRight size={13} />
        </Button>
      </div>
      <div className="ma-tape-list">
        {quotes.map((q) => {
          const { instrument } = q;
          const trend = trends.get(instrument.id)?.series;
          const values = trend?.points.map((p) => p.close) ?? [];
          const name = marketInstrumentName(instrument);
          const stamp = [
            instrument.symbol,
            qualityLabel(q.quality),
            q.source,
            receivedTime(q.receivedAt),
          ].join(" · ");
          return (
            <button
              key={instrument.id}
              type="button"
              title={stamp}
              aria-pressed={instrument.id === selected}
              onClick={() => onSelect(q)}
            >
              <span>{name}</span>
              <em className={tone(q.changePercent)}>{signed(q.changePercent)}</em>
              <strong>{price(q.price)}</strong>
              {values.length >= 2 && (
                <span
                  className="ma-tape-curve"
                  role="img"
                  aria-label={
                    (trend?.quality === "cached" ? "缓存" : "近") + values.length + "日收盘价"
                  }
                >
                  <Sparkline values={values} positive={values.at(-1)! >= values[0]!} />
                </span>
              )}
              <span className="ui-sr-only">{stamp}</span>
            </button>
          );
        })}
        {missing > 0 && (
          <Button variant="ghost" size="sm" onClick={onGroup}>
            {missing} 只待更新
          </Button>
        )}
        {!activeGroup.instrumentIds.length ? (
          <Button variant="ghost" onClick={onSearch}>
            <Plus size={16} />
            添加证券
          </Button>
        ) : (
          <IconButton label="添加自选证券" onClick={onSearch} title="添加自选证券">
            <Plus size={16} />
          </IconButton>
        )}
      </div>
    </section>
  );
}
