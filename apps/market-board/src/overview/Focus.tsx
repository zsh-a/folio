import { type ReactNode, useMemo, useRef, useState } from "react";
import {
  marketInstrumentName,
  type MarketInstrument,
  type QuoteSnapshot,
  type HistoryRange,
} from "@folio/market-data";
import { Button, Dialog, ResourceViews, IconButton, useAdaptiveLayout } from "@folio/react";
import {
  ChevronLeft,
  ChevronRight,
  Star,
  Maximize2,
  Percent,
  SlidersHorizontal,
} from "lucide-react";
import { SeriesChart, SeriesLegend } from "../components/SeriesChart";
import { alignPrices } from "../components/chartData";
import { DataStamp } from "../components/DataStamp";
import { price, signed, tone } from "../data/marketFormat";
import { useMarketHistory } from "../instrument/useMarketHistory";
import { ComparePicker } from "./ComparePicker";
import { WatchStrip } from "./WatchStrip";
import { QuoteList, type Region, type Order } from "./QuoteList";
import { useQuoteTrends, type QuoteTrendResource } from "./useQuoteTrends";
import type { WatchModel } from "../watchlists/useMarketWatchlists";

type Range = HistoryRange | "5D";
const ranges: readonly { id: Range; label: string }[] = [
  { id: "5D", label: "5日" },
  { id: "1M", label: "20日" },
  { id: "3M", label: "3月" },
  { id: "6M", label: "6月" },
  { id: "1Y", label: "1年" },
  { id: "3Y", label: "3年" },
];
function useSeries(
  quote: QuoteSnapshot | undefined,
  trend: QuoteTrendResource | undefined,
  range: Range,
) {
  const short = range === "1M" || range === "5D";
  const history = useMarketHistory(short ? undefined : quote, range === "5D" ? "1M" : range);
  const points = short ? trend?.series?.points : history.series?.bars;
  return {
    points,
    loading: short ? trend?.loading : history.loading,
    cached: (short ? trend : history)?.series?.quality === "cached",
  };
}
export function Focus({
  children,
  quotes: allQuotes,
  lists,
  openGroup,
  onSearch,
  region,
  setRegion,
  open,
}: {
  children: ReactNode;
  quotes: readonly QuoteSnapshot[];
  lists: WatchModel;
  openGroup: () => void;
  onSearch: () => void;
  region: Region;
  setRegion: (r: Region) => void;
  open: (i: MarketInstrument) => void;
}) {
  const { activeGroup, toggleWatch } = lists;
  const feed = allQuotes.filter((q) => region === "ALL" || q.instrument.market === region);
  const favorites = activeGroup.instrumentIds.flatMap((id) => {
    const q = allQuotes.find((item) => item.instrument.id === id);
    return q ? [q] : [];
  });
  const compact = useAdaptiveLayout() === "compact";
  const [focus, setFocus] = useState(""),
    [compare, setCompare] = useState(""),
    [relative, setRelative] = useState(false),
    [range, setRange] = useState<Range>("1M"),
    [full, setFull] = useState(false);
  const [slider, setSlider] = useState(false);
  const [order, setOrder] = useState<Order>("default");
  const trends = useQuoteTrends(
    [...feed, ...favorites.filter((item) => !feed.includes(item))],
    true,
  );
  const [cursor, setCursor] = useState<number | null>(null);
  const quotes =
    order === "default"
      ? feed
      : feed.toSorted((a, b) => (order === "rise" ? 1 : -1) * (b.changePercent - a.changePercent));
  const q = quotes.find((v) => v.instrument.id === focus) ?? quotes[0];
  const other = quotes.find((v) => v.instrument.id === compare && q !== v);
  const main = useSeries(q, q && trends.get(q.instrument.id), range);
  const second = useSeries(other, other && trends.get(other.instrument.id), range);
  const percent = !!other || relative;
  const chart = useMemo(
    () =>
      alignPrices(
        (q ? [q, ...(other ? [other] : [])] : []).map((quote, i) => {
          const points = (i ? second : main).points ?? [];
          return {
            name: marketInstrumentName(quote.instrument),
            points: range === "5D" ? points.slice(-5) : points,
          };
        }),
        percent,
      ),
    [q, other, main.points, second.points, percent, range],
  );
  const busy = main.loading || (other && second.loading);
  const panelRef = useRef<HTMLElement>(null);
  const choose = (id: string) => {
    const chart = panelRef.current;
    const viewport = chart?.closest(".ma-content");
    if (
      chart &&
      viewport &&
      chart.getBoundingClientRect().top < viewport.getBoundingClientRect().top
    ) {
      viewport.scrollTo({ top: 0 });
    }
    setFocus(id);
    if (compare === id) setCompare("");
  };
  const move = (step: number) => {
    if (!q || quotes.length < 2) return;
    const index = (quotes.indexOf(q) + step + quotes.length) % quotes.length;
    choose(quotes[index]!.instrument.id);
  };
  const values = chart.lines[0]?.values ?? [];
  const first = values[0],
    last = values.at(-1);
  const periodChange =
    values.length < 2 || first == null || last == null
      ? null
      : percent
        ? last
        : first
          ? (last / first - 1) * 100
          : null;
  const starred = !!q && activeGroup.instrumentIds.includes(q.instrument.id);
  const reading = cursor === null ? null : chart.lines[0]?.values[cursor];
  const panel = q ? (
    <section ref={panelRef} className="ma-focus">
      <div className="ma-asset-name">
        <div className="ma-symbol">
          {full ? (
            <h2>{marketInstrumentName(q.instrument)}</h2>
          ) : (
            <Button
              variant="ghost"
              className="ma-open-detail"
              aria-label="查看详情"
              title="查看详情"
              onClick={() => open(q.instrument)}
            >
              <span aria-live="polite">{marketInstrumentName(q.instrument)}</span>
              <ChevronRight size={17} />
            </Button>
          )}
          <small>
            {q.instrument.symbol} · {q.instrument.currency}
          </small>
        </div>
        <div className="ma-focus-actions">
          {quotes.length > 1 && (
            <div className="ma-stepper">
              <IconButton label="上一个标的" title="上一个标的" onClick={() => move(-1)}>
                <ChevronLeft size={16} />
              </IconButton>
              <IconButton label="下一个标的" title="下一个标的" onClick={() => move(1)}>
                <ChevronRight size={16} />
              </IconButton>
            </div>
          )}
          <IconButton
            label={starred ? "移出当前自选分组" : "加入当前自选分组"}
            title={(starred ? "移出" : "加入") + activeGroup.name}
            aria-pressed={starred}
            onClick={() => toggleWatch(q.instrument.id)}
          >
            <Star size={17} fill={starred ? "currentColor" : "none"} />
          </IconButton>
          {!full && (
            <IconButton label="全屏走势" title="全屏走势" onClick={() => setFull(true)}>
              <Maximize2 size={16} />
            </IconButton>
          )}
        </div>
      </div>
      <div className="ma-price">
        <strong>{price(q.price)}</strong>
        <span className={tone(q.changePercent)}>
          {q.previousClose !== null && (
            <span>
              {q.change > 0 ? "+" : ""}
              {Math.abs(q.price) >= 100 ? q.change.toFixed(2) : price(q.change)}
            </span>
          )}
          {signed(q.changePercent)}
        </span>
        <small>当日</small>
      </div>
      <div className="ma-chart-options">
        <div className="ma-range-result" aria-live="polite">
          {reading != null && cursor !== null ? (
            <>
              <small>{chart.dates[cursor]}</small>
              <b>{percent ? signed(reading) : price(reading)}</b>
            </>
          ) : periodChange !== null ? (
            <>
              <small>{chart.dates.length} 个交易日</small>
              <b className={tone(periodChange)}>{signed(periodChange)}</b>
            </>
          ) : null}
        </div>
        <div className="ma-chart-tools">
          <ComparePicker quotes={quotes} current={q} other={other} onChange={setCompare} />
          {!other && (
            <IconButton
              label="切换价格与收益率"
              title={percent ? "显示价格" : "显示收益率"}
              aria-pressed={percent}
              onClick={() => setRelative(!relative)}
            >
              <Percent size={15} />
            </IconButton>
          )}
          <IconButton
            label="缩放时间轴"
            title="缩放时间轴"
            aria-pressed={slider}
            onClick={() => setSlider(!slider)}
          >
            <SlidersHorizontal size={15} />
          </IconButton>
        </div>
      </div>
      {other && chart.dates.length >= 2 && <SeriesLegend lines={chart.lines} unit="%" />}
      {chart.dates.length >= 2 ? (
        <SeriesChart
          {...chart}
          label="收盘价走势"
          slider={slider}
          unit={percent ? "%" : ""}
          change={periodChange}
          onRead={setCursor}
        />
      ) : (
        <div className="ma-timeseries ma-centered" role="status">
          {busy ? "正在加载走势…" : other ? "共同交易日不足" : "暂无历史收盘价"}
        </div>
      )}
      <ResourceViews
        label="走势区间"
        className="ma-range"
        views={ranges}
        value={range}
        onValueChange={setRange}
      />
      <div className="ma-plot-caption">
        <DataStamp quality={q.quality} source={q.source} at={q.receivedAt} />
        <small>
          {main.cached || second.cached ? "历史缓存 · " : ""}
          {other ? "共同交易日 · " : ""}
          {percent ? "本币区间涨跌" : "收盘价"}
          {chart.dates.length ? " · " + chart.dates.at(-1) : ""}
        </small>
      </div>
      <dl className="ma-session-range">
        {(
          [
            ["昨收", q.previousClose],
            ["最高", q.high],
            ["最低", q.low],
          ] as const
        ).map(([label, n]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{n == null ? "—" : price(n)}</dd>
          </div>
        ))}
      </dl>
    </section>
  ) : (
    <div className="ma-timeseries ma-centered">该市场暂无报价</div>
  );
  return (
    <div className="ma-desk">
      <WatchStrip
        model={lists}
        quotes={favorites}
        trends={trends}
        selected={q?.instrument.id}
        onSelect={(quote) => {
          if (!feed.includes(quote)) setRegion("ALL");
          choose(quote.instrument.id);
        }}
        onGroup={openGroup}
        onSearch={onSearch}
      />
      {full ? (
        <Dialog open className="ma-chart-dialog" title="行情走势" onClose={() => setFull(false)}>
          {panel}
        </Dialog>
      ) : (
        panel
      )}
      <QuoteList
        model={lists}
        quotes={quotes}
        trends={trends}
        selected={q?.instrument.id}
        region={region}
        order={order}
        onSelect={choose}
        onActivate={(quote) => (compact ? open(quote.instrument) : choose(quote.instrument.id))}
        onRegion={(next) => {
          setRegion(next);
          setFocus("");
          setCompare("");
        }}
        onOrder={(next) => {
          if (q) setFocus(q.instrument.id);
          setOrder(next);
        }}
      />
      {children}
    </div>
  );
}
