import { marketInstrumentName } from "@folio/market-data";
import { useState } from "react";
import {
  Button,
  EmptyState,
  Spinner,
  ChoiceSelect,
  ResourceViews,
  useAdaptiveLayout,
} from "@folio/react";
import { Star, Maximize2, Minimize2, ChartCandlestick, Table2, ChartLine } from "lucide-react";
import type { HistoryRange, QuoteSnapshot, MarketHistoryBar } from "@folio/market-data";
import { StockSurface } from "./StockSurface";
import { type AverageWindow } from "./movingAverage";
import { CandlestickChart } from "../components/CandlestickChart";
import { DataStamp } from "../components/DataStamp";
import { useMarketHistory } from "./useMarketHistory";
import { useDividends } from "./useDividends";
import { compact, price, signed, tone } from "../data/marketFormat";

import type { WatchModel } from "../watchlists/useMarketWatchlists";
const periods = ["1M", "3M", "6M", "1Y", "3Y"] as const;
function HistoryTable({ bars }: { bars: readonly MarketHistoryBar[] }) {
  return (
    <div className="ma-history-grid" role="region" aria-label="历史日线明细" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {["交易日", "收盘", "开盘", "最高", "最低", "成交量", "成交额"].map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bars.toReversed().map((bar) => (
            <tr key={bar.date}>
              <th scope="row">{bar.date}</th>
              <td className={tone(bar.close - bar.open)}>{price(bar.close)}</td>
              <td>{price(bar.open)}</td>
              <td>{price(bar.high)}</td>
              <td>{price(bar.low)}</td>
              <td>{compact(bar.volume)}</td>
              <td>{compact(bar.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function StockDetail({
  open,
  quote,
  loading,
  error,
  onClose,
  model,
  onSearch,
}: {
  open: boolean;
  quote: QuoteSnapshot | undefined;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  model: WatchModel;
  onSearch: () => void;
}) {
  const narrow = useAdaptiveLayout() === "compact";
  const [groupId, setGroupId] = useState(model.activeGroup.id);
  const group = model.watchlists.groups.find((g) => g.id === groupId) ?? model.activeGroup;
  const watched = !!quote && group.instrumentIds.includes(quote.instrument.id);
  const [removed, setRemoved] = useState(false);
  const [plot, setPlot] = useState<"candles" | "line" | "table">("candles");
  const [averages, setAverages] = useState<AverageWindow[]>([]);
  const showPlot = (next: typeof plot) => {
    setTab("history");
    setPlot(next);
  };
  const [wide, setWide] = useState(false);
  const [range, setRange] = useState<HistoryRange>("1Y"),
    [tab, setTab] = useState<"history" | "dividends">("history");
  const history = useMarketHistory(
    open && !loading && tab === "history" ? quote : undefined,
    range,
  );
  const dividend = useDividends(
    open && !loading && tab === "dividends" && quote?.quality !== "demo"
      ? quote?.instrument
      : undefined,
  );
  const series =
    history.series?.instrument.id === quote?.instrument.id && history.series?.range === range
      ? history.series
      : null;
  const actions = dividend.series;
  const base = series?.bars[0]?.close;
  const gain =
    base && series && series.bars.length > 1 ? (series.bars.at(-1)!.close / base - 1) * 100 : null;
  const metrics = quote && (
    <dl className="ma-detail-metrics">
      {[
        ["昨收", quote.previousClose === null ? "—" : price(quote.previousClose)],
        ["最高", quote.high === null ? "—" : price(quote.high)],
        ["最低", quote.low === null ? "—" : price(quote.low)],
        ["币种", quote.instrument.currency],
        ["成交量", compact(quote.volume)],
        ["成交额", compact(quote.amount)],
      ].map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <StockSurface
      open={open}
      onClose={onClose}
      title={loading ? "加载证券…" : quote ? marketInstrumentName(quote.instrument) : "证券详情"}
      narrow={narrow}
      wide={wide}
    >
      {loading ? (
        <p className="ma-operation" role="status">
          <Spinner size="sm" />
          <span className="ma-operation-message">正在获取行情…</span>
        </p>
      ) : (
        quote && (
          <>
            <div className="ma-stock-heading">
              <div>
                <p className="ma-caption">
                  {quote.instrument.symbol} · {quote.instrument.venue}
                </p>
                <strong>{price(quote.price)}</strong>
                <em className={tone(quote.changePercent)}>
                  {signed(quote.changePercent)}
                  <small>当日</small>
                </em>
              </div>
              <div className="ma-stock-actions">
                <ChoiceSelect
                  label="目标自选分组"
                  value={group.id}
                  options={model.watchlists.groups.map(({ id, name }) => ({
                    value: id,
                    label: name,
                  }))}
                  onValueChange={(value) => {
                    setGroupId(value);
                    setRemoved(false);
                  }}
                />
                <Button
                  className="ma-watch-stock"
                  aria-label={narrow ? (watched ? "移除自选" : "加入自选") : undefined}
                  variant={watched ? "ghost" : "primary"}
                  aria-pressed={watched}
                  onClick={() => {
                    setRemoved(watched);
                    model.toggleWatch(quote.instrument.id, group);
                  }}
                >
                  <Star size={16} fill={watched ? "currentColor" : "none"} />
                  {!narrow && (watched ? "已自选" : "加入自选")}
                </Button>
                {!narrow && (
                  <Button
                    variant="ghost"
                    className="ui-icon-btn"
                    title={wide ? "收起" : "全屏"}
                    aria-label={wide ? "收起" : "全屏"}
                    onClick={() => setWide(!wide)}
                  >
                    {wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                  </Button>
                )}
              </div>
            </div>
            {removed && !watched && (
              <div className="ma-between" role="status">
                已从「{group.name}」移除
                <Button
                  size="sm"
                  onClick={() => {
                    model.toggleWatch(quote.instrument.id, group);
                    setRemoved(false);
                  }}
                >
                  撤销
                </Button>
              </div>
            )}
            {model.storageError && (
              <p role="alert" className="ma-error">
                未能保存自选更改。
                <Button size="sm" onClick={model.save}>
                  重试保存
                </Button>
              </p>
            )}
            <DataStamp
              source={quote.source}
              quality={quote.quality}
              at={quote.sourceTimestamp ?? quote.receivedAt}
            />
            <div className="ma-stock-tabs">
              <nav aria-label="证券详情视图">
                <Button
                  variant="ghost"
                  aria-pressed={tab === "history" && plot === "candles"}
                  onClick={() => showPlot("candles")}
                >
                  <ChartCandlestick size={16} />K 线
                </Button>
                <Button
                  variant="ghost"
                  aria-pressed={tab === "history" && plot === "line"}
                  onClick={() => showPlot("line")}
                >
                  <ChartLine size={16} />
                  收盘线
                </Button>
                <Button
                  variant="ghost"
                  aria-pressed={tab === "history" && plot === "table"}
                  onClick={() => showPlot("table")}
                >
                  <Table2 size={16} />
                  明细
                </Button>
                <Button
                  variant="ghost"
                  disabled={quote.quality === "demo"}
                  aria-pressed={tab === "dividends"}
                  onClick={() => setTab("dividends")}
                >
                  分红
                </Button>
              </nav>
              {tab === "history" && gain != null && (
                <span>
                  区间涨跌 <b className={tone(gain)}>{signed(gain)}</b>
                </span>
              )}
            </div>
            {tab === "history" ? (
              <>
                <ResourceViews
                  label="历史区间"
                  className="ma-range ma-stock-range"
                  views={periods.map((id) => ({
                    id,
                    label: id.slice(0, -1) + (id.endsWith("Y") ? "年" : "月"),
                  }))}
                  value={range}
                  onValueChange={setRange}
                />
                {plot === "table" && series?.bars.length ? (
                  <HistoryTable key={range} bars={series.bars} />
                ) : (
                  <CandlestickChart
                    key={range}
                    bars={series?.bars ?? []}
                    line={plot === "line"}
                    averages={averages}
                    onAverages={setAverages}
                    loading={history.loading}
                    onRetry={() => void history.refresh()}
                  />
                )}
                {series &&
                  !(
                    narrow &&
                    quote.quality === "demo" &&
                    series.quality === "demo" &&
                    Math.floor(series.receivedAt / 1000) === Math.floor(quote.receivedAt / 1000)
                  ) && (
                    <DataStamp
                      source={`${series.source} · 前复权日线 · ${series.bars.length} 条`}
                      quality={series.quality}
                      at={series.receivedAt}
                    />
                  )}
              </>
            ) : (
              <section data-dividend-ledger>
                {dividend.loading ? (
                  <p className="ma-operation" role="status">
                    <Spinner size="sm" />
                    <span className="ma-operation-message">正在加载分红记录…</span>
                  </p>
                ) : dividend.error ? (
                  <div role="alert" className="ma-error">
                    {dividend.error} <Button onClick={dividend.retry}>重新加载</Button>
                  </div>
                ) : actions && actions.events.length > 0 ? (
                  <>
                    <div className="ma-dividend-timeline">
                      {actions.events.map((event, index) => (
                        <article key={`${event.reportDate}:${index}`}>
                          <span>
                            <b>{event.description ?? "现金分红"}</b>
                            <small>
                              {event.reportDate ?? "日期未知"} · {event.status ?? "已披露"}
                            </small>
                          </span>
                          <strong>
                            {event.cashPerTen === null ? "—" : `${event.cashPerTen} 元 / 10 股`}
                          </strong>
                        </article>
                      ))}
                    </div>
                    <DataStamp
                      source={`${actions.source} · 参考分红记录`}
                      quality={actions.quality ?? "partial"}
                      at={actions.receivedAt}
                    />
                  </>
                ) : (
                  <EmptyState
                    title="暂无分红记录"
                    description={
                      quote.instrument.market === "CN"
                        ? "数据源未返回可用记录。"
                        : "当前分红数据源覆盖 A 股股票。"
                    }
                  />
                )}
              </section>
            )}
            {metrics}
          </>
        )
      )}
      {error && (
        <p className="ma-error" role="alert">
          {error} <Button onClick={onSearch}>重新搜索</Button>
        </p>
      )}
    </StockSurface>
  );
}
