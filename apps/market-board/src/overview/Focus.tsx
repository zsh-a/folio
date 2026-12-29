import { useState, useMemo, useRef, useLayoutEffect } from "react";
import {
  marketInstrumentName,
  type MarketInstrument,
  type QuoteSnapshot,
  type MarketRegion,
  type HistoryRange,
} from "@folio/market-data";
import { Button, Dialog } from "@folio/react";
import { ChevronLeft, Maximize2, ChevronRight, X } from "lucide-react";
import { SeriesChart, SeriesLegend } from "../components/SeriesChart";
import { alignPrices } from "../components/chartData";
import { DataStamp } from "../components/DataStamp";
import { price, signed, tone } from "../data/marketFormat";
import { useMarketHistory } from "../instrument/useMarketHistory";
import { QuoteCard } from "./QuoteCard";
import { useQuoteTrends, type QuoteTrendResource } from "./useQuoteTrends";

type Region = MarketRegion | "ALL";
type Range = HistoryRange | "5D";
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
  quotes,
  region,
  setRegion,
  watched,
  toggle,
  open,
}: {
  quotes: QuoteSnapshot[];
  region: Region;
  setRegion: (r: Region) => void;
  watched: readonly string[];
  toggle: (id: string) => void;
  open: (i: MarketInstrument) => void;
}) {
  const [focus, setFocus] = useState(""),
    [compare, setCompare] = useState(""),
    [relative, setRelative] = useState(false),
    [range, setRange] = useState<Range>("1M"),
    [full, setFull] = useState(false);
  const trends = useQuoteTrends(quotes, true);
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
  const choose = (id: string) => {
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
  }, [q?.instrument.id, region]);
  const move = (step: number) => {
    if (!q || quotes.length < 2) return;
    const index = (quotes.indexOf(q) + step + quotes.length) % quotes.length;
    choose(quotes[index]!.instrument.id);
  };
  const panel = q ? (
    <section className="ma-focus">
      <div className="ma-between">
        <div>
          <div className="ma-asset-name">
            <h2 aria-live="polite">
              {marketInstrumentName(q.instrument)}{" "}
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
          </div>
          <div className="ma-price">
            <strong>{price(q.price)}</strong>
            <span className={tone(q.changePercent)}>{signed(q.changePercent)}</span>
          </div>
        </div>
        {!full && (
          <div className="ma-tabs">
            <Button
              variant="ghost"
              className="ma-open-detail"
              aria-label="查看详情"
              title="查看详情"
              size="sm"
              onClick={() => open(q.instrument)}
            >
              <span>
                <span>查看</span>详情
              </span>
              <ChevronRight size={14} />
            </Button>
            <Button
              variant="ghost"
              className="ui-icon-btn"
              aria-label="全屏走势"
              title="全屏走势"
              onClick={() => setFull(true)}
            >
              <Maximize2 size={16} />
            </Button>
          </div>
        )}
      </div>
      <div className="ma-between ma-chart-options">
        <nav className="ma-tabs" aria-label="走势区间">
          {(["5D", "1M", "3M", "6M", "1Y", "3Y"] as const).map((r) => (
            <Button
              key={r}
              variant="ghost"
              size="sm"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
            >
              {r === "1M" ? "20日" : r === "5D" ? "5日" : r}
            </Button>
          ))}
        </nav>
        <div className="ma-tabs">
          <Button
            size="sm"
            variant="ghost"
            aria-label="切换价格与收益率"
            aria-pressed={percent}
            disabled={!!other}
            onClick={() => setRelative(!relative)}
          >
            {percent ? "收益率" : "价格"}
          </Button>
          <select
            aria-label="添加对比"
            value={other?.instrument.id ?? ""}
            onChange={(e) => setCompare(e.target.value)}
          >
            <option value="">{other ? "移除对比" : "＋ 对比"}</option>
            {quotes
              .filter((v) => v !== q)
              .map((v) => (
                <option key={v.instrument.id} value={v.instrument.id}>
                  {marketInstrumentName(v.instrument)}
                </option>
              ))}
          </select>
          {other && (
            <Button
              variant="ghost"
              className="ui-icon-btn"
              aria-label="移除对比"
              title="移除对比"
              onClick={() => setCompare("")}
            >
              <X size={14} />
            </Button>
          )}
        </div>
      </div>
      {chart.dates.length >= 2 ? (
        <>
          <SeriesChart {...chart} label="收盘价走势" unit={percent ? "%" : ""} />
          {other && <SeriesLegend lines={chart.lines} unit="%" />}
        </>
      ) : (
        <div className="ma-timeseries ma-centered">
          {busy ? "正在加载走势…" : other ? "共同交易日不足" : "暂无历史收盘价"}
        </div>
      )}
      <div className="ma-between">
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
        <nav className="ma-tabs" aria-label="市场区域">
          {(Object.keys(regions) as Region[]).map((r) => (
            <Button
              key={r}
              variant="ghost"
              size="sm"
              aria-pressed={r === region}
              onClick={() => {
                setRegion(r);
                setFocus("");
                setCompare("");
              }}
            >
              {regions[r]}
            </Button>
          ))}
        </nav>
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
                onSelect={() => choose(id)}
                onWatch={() => toggle(id)}
              />
            );
          })}
        </div>
      </aside>
    </div>
  );
}
