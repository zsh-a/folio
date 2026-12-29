import { type ReactNode, useState, useMemo, useRef, useLayoutEffect } from "react";
import {
  marketInstrumentName,
  type MarketInstrument,
  type QuoteSnapshot,
  type MarketRegion,
  type MarketLandscapeSnapshot,
  type HistoryRange,
} from "@folio/market-data";
import {
  Button,
  Dialog,
  ResourceViews,
  IconButton,
  ChoiceSelect,
  useAdaptiveLayout,
} from "@folio/react";
import {
  ChevronLeft,
  Maximize2,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChartCandlestick,
  Star,
  SlidersHorizontal,
  Percent,
} from "lucide-react";
import { SeriesChart, SeriesLegend } from "../components/SeriesChart";
import { alignPrices } from "../components/chartData";
import { DataStamp } from "../components/DataStamp";
import { price, signed, tone } from "../data/marketFormat";
import { useMarketHistory } from "../instrument/useMarketHistory";
import { BreadthSummary } from "./BreadthSummary";
import { ComparePicker } from "./ComparePicker";
import { QuoteCard } from "./QuoteCard";
import { useQuoteTrends, type QuoteTrendResource } from "./useQuoteTrends";

type Region = MarketRegion | "ALL";
type Range = HistoryRange | "5D";
const ranges = (["5D", "1M", "3M", "6M", "1Y", "3Y"] as const).map((id) => ({
  id,
  label: id === "1M" ? "20日" : id === "5D" ? "5日" : id,
}));
const regions = { ALL: "全部", CN: "A 股", HK: "港股", US: "美股", GLOBAL: "全球" };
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
  quotes: feed,
  landscape,
  groupName,
  openGroup,
  region,
  setRegion,
  watched,
  toggle,
  open,
}: {
  children: ReactNode;
  quotes: QuoteSnapshot[];
  landscape: MarketLandscapeSnapshot | null;
  groupName: string;
  openGroup: () => void;
  region: Region;
  setRegion: (r: Region) => void;
  watched: readonly string[];
  toggle: (id: string) => void;
  open: (i: MarketInstrument) => void;
}) {
  const compact = useAdaptiveLayout() === "compact";
  const [focus, setFocus] = useState(""),
    [compare, setCompare] = useState(""),
    [relative, setRelative] = useState(false),
    [range, setRange] = useState<Range>("1M"),
    [full, setFull] = useState(false);
  const [slider, setSlider] = useState(false);
  const [order, setOrder] = useState("default");
  const trends = useQuoteTrends(feed, true);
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
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const viewport = list.current;
    const target = viewport?.querySelector(".ma-quote-card.selected");
    if (!viewport || !target) return;
    const bounds = viewport.getBoundingClientRect(),
      item = target.getBoundingClientRect();
    if (item.top < bounds.top) viewport.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom) viewport.scrollTop += item.bottom - bounds.bottom;
  }, [q?.instrument.id, region, order]);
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
  const starred = !!q && watched.includes(q.instrument.id);
  const SortIcon = order === "default" ? ArrowUpDown : order === "rise" ? ArrowDown : ArrowUp;
  const sortAction =
    order === "default" ? "涨幅优先" : order === "rise" ? "跌幅优先" : "恢复默认排序";
  const panel = q ? (
    <section ref={panelRef} className="ma-focus">
      <div className="ma-asset-name">
        <h2 aria-live="polite">
          {marketInstrumentName(q.instrument)}
          <small>
            {q.instrument.symbol} · {q.instrument.currency}
          </small>
        </h2>
        {quotes.length > 1 && (
          <div className="ma-stepper">
            <Button
              variant="ghost"
              size="sm"
              className="ui-icon-btn"
              aria-label="上一个标的"
              title="上一个标的"
              onClick={() => move(-1)}
            >
              <ChevronLeft size={15} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="ui-icon-btn"
              aria-label="下一个标的"
              title="下一个标的"
              onClick={() => move(1)}
            >
              <ChevronRight size={15} />
            </Button>
          </div>
        )}
        <div className="ma-focus-actions">
          <IconButton
            label={starred ? "移出当前自选分组" : "加入当前自选分组"}
            title={(starred ? "移出" : "加入") + groupName}
            aria-pressed={starred}
            onClick={() => toggle(q.instrument.id)}
          >
            <Star size={17} fill={starred ? "currentColor" : "none"} />
          </IconButton>
          {!full && (
            <>
              <Button
                variant="ghost"
                className="ma-open-detail"
                aria-label="查看详情"
                title="查看详情"
                onClick={() => open(q.instrument)}
              >
                <ChartCandlestick size={16} />
                <span>查看详情</span>
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="ma-price">
        <strong>{price(q.price)}</strong>
        <div className="ma-return">
          <small>当日</small>
          <b className={tone(q.changePercent)}>{signed(q.changePercent)}</b>
        </div>
        {periodChange !== null && (
          <div className="ma-return">
            <small>{chart.dates.length} 个交易日</small>
            <b className={tone(periodChange)}>{signed(periodChange)}</b>
          </div>
        )}
        <dl className="ma-session-range">
          {(
            [
              ["昨收", q.previousClose],
              ["最高", q.high],
              ["最低", q.low],
            ] as const
          ).map(([name, n]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{n === null ? "—" : price(n)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="ma-between ma-chart-options">
        {compact ? (
          <ChoiceSelect
            label="走势区间"
            value={range}
            options={ranges.map(({ id, label }) => ({ value: id, label }))}
            onValueChange={setRange}
          />
        ) : (
          <ResourceViews
            label="走势区间"
            className="ma-range"
            views={ranges}
            value={range}
            onValueChange={setRange}
          />
        )}
        <div className="ma-chart-tools" data-compact={compact || undefined}>
          <ComparePicker quotes={quotes} current={q} other={other} onChange={setCompare} />
          {!other && (
            <IconButton
              size="sm"
              label="切换价格与收益率"
              title={percent ? "显示价格" : "显示收益率"}
              aria-pressed={percent}
              onClick={() => setRelative(!relative)}
            >
              <Percent size={15} />
            </IconButton>
          )}
          <IconButton
            size="sm"
            label="缩放时间轴"
            title="缩放时间轴"
            aria-pressed={slider}
            onClick={() => setSlider(!slider)}
          >
            <SlidersHorizontal size={15} />
          </IconButton>
          {!full && (
            <IconButton size="sm" label="全屏走势" title="全屏走势" onClick={() => setFull(true)}>
              <Maximize2 size={15} />
            </IconButton>
          )}
        </div>
      </div>
      {other && chart.dates.length >= 2 && <SeriesLegend lines={chart.lines} unit="%" />}
      {chart.dates.length >= 2 ? (
        <SeriesChart
          {...chart}
          slider={slider}
          change={periodChange}
          label="收盘价走势"
          unit={percent ? "%" : ""}
        />
      ) : (
        <div className="ma-timeseries ma-centered">
          {busy ? "正在加载走势…" : other ? "共同交易日不足" : "暂无历史收盘价"}
        </div>
      )}
      <div className="ma-between ma-plot-caption">
        <DataStamp quality={q.quality} source={q.source} at={q.receivedAt} />
        <small>
          {main.cached || second.cached ? "历史缓存 · " : ""}
          {other ? "共同交易日 · " : ""}
          {percent ? "本币区间涨跌" : "收盘价"}
          {chart.dates.length ? " · " + chart.dates.at(-1) : ""}
        </small>
      </div>
    </section>
  ) : (
    <div className="ma-timeseries ma-centered">该市场暂无报价</div>
  );
  return (
    <div className="ma-overview-grid ma-desk">
      {full ? (
        <Dialog open className="ma-chart-dialog" title="行情走势" onClose={() => setFull(false)}>
          {panel}
        </Dialog>
      ) : (
        panel
      )}
      <aside className="ma-assets" aria-label="全球主要资产">
        <header className="ma-between">
          <h2>
            主要资产 <small>{quotes.length}</small>
          </h2>
          <Button
            variant="ghost"
            size="sm"
            title={"当前自选分组：" + groupName}
            onClick={openGroup}
          >
            <Star size={13} />
            <span>{groupName}</span>
            <ChevronRight size={13} />
          </Button>
        </header>
        <ResourceViews
          label="市场区域"
          className="ma-regions"
          views={(Object.keys(regions) as Region[]).map((id) => ({ id, label: regions[id] }))}
          value={region}
          onValueChange={(next) => {
            setRegion(next);
            setFocus("");
            setCompare("");
          }}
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
            onClick={() => {
              if (q) setFocus(q.instrument.id);
              setOrder(order === "default" ? "rise" : order === "rise" ? "fall" : "default");
            }}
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
            choose(quotes[next]!.instrument.id);
          }}
        >
          {quotes.map((quote) => {
            const id = quote.instrument.id;
            return (
              <QuoteCard
                key={id}
                quote={quote}
                trend={trends.get(id)}
                selected={quote === q}
                watched={watched.includes(id)}
                groupName={groupName}
                onSelect={() => choose(id)}
                onWatch={() => toggle(id)}
              />
            );
          })}
        </div>
      </aside>
      {landscape && <BreadthSummary snapshot={landscape} />}
      {children}
    </div>
  );
}
