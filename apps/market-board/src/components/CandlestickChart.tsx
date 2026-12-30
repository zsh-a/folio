import { Button, EmptyState, Skeleton, Spinner } from "@folio/react";
import { averageWindows, movingAverage, type AverageWindow } from "../instrument/movingAverage";
import type { MarketHistoryBar } from "@folio/market-data";
import { useMemo, useState, type PointerEvent } from "react";

const WIDTH = 920;
const HEIGHT = 260;
const PRICE_TOP = 14;
const PRICE_BOTTOM = 196;
const VOLUME_TOP = 216;
const VOLUME_BOTTOM = 252;
const MAX_CANDLES = 112;

interface DisplayBar extends MarketHistoryBar {
  readonly firstDate: string;
}

function displayBars(input: ReadonlyArray<MarketHistoryBar>): ReadonlyArray<DisplayBar> {
  if (input.length <= MAX_CANDLES) return input.map((bar) => ({ ...bar, firstDate: bar.date }));
  const size = Math.ceil(input.length / MAX_CANDLES);
  const result: DisplayBar[] = [];
  for (let index = 0; index < input.length; index += size) {
    const group = input.slice(index, index + size);
    const first = group[0];
    const last = group.at(-1);
    if (first === undefined || last === undefined) continue;
    result.push({
      firstDate: first.date,
      date: last.date,
      timestamp: last.timestamp,
      open: first.open,
      close: last.close,
      high: Math.max(...group.map((bar) => bar.high)),
      low: Math.min(...group.map((bar) => bar.low)),
      volume: group.reduce((sum, bar) => sum + bar.volume, 0),
      amount: null,
    });
  }
  return result;
}

function compact(value: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(
    value,
  );
}

function value(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: value >= 1_000 ? 1 : value >= 100 ? 2 : 3,
  }).format(value);
}

export function CandlestickChart(props: {
  bars: ReadonlyArray<MarketHistoryBar>;
  line: boolean;
  averages: AverageWindow[];
  onAverages: (next: AverageWindow[]) => void;
  loading: boolean;
  onRetry?: () => void;
}) {
  const [size, setSize] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const count = Math.min(size ?? props.bars.length, props.bars.length);
  const start = Math.max(0, props.bars.length - count - offset);
  const bars = useMemo(() => {
    const window = props.bars.slice(start, start + count);
    return props.line
      ? window.map((bar) => ({ ...bar, firstDate: bar.date }))
      : displayBars(window);
  }, [props.bars, props.line, start, count]);
  const [reading, setReading] = useState<string | null>(null);
  const hoverIndex = reading
    ? bars.findIndex((b) => b.firstDate <= reading && reading <= b.date)
    : -1;
  const hovered = hoverIndex < 0 ? null : hoverIndex;
  const active = bars[hovered ?? bars.length - 1];
  function setHovered(index: number | null) {
    setReading(index === null ? null : (bars[index]?.date ?? null));
  }
  const curves = useMemo(
    () => props.averages.map((days) => ({ days, values: movingAverage(props.bars, days) })),
    [props.bars, props.averages],
  );
  const visibleAverages = useMemo(
    () =>
      curves.flatMap((curve) =>
        bars.map((bar) => curve.values.get(bar.date)).filter((v) => v !== undefined),
      ),
    [curves, bars],
  );
  const low = Math.min(
    ...bars.map((bar) => (props.line ? bar.close : bar.low)),
    ...visibleAverages,
  );
  const high = Math.max(
    ...bars.map((bar) => (props.line ? bar.close : bar.high)),
    ...visibleAverages,
  );
  const padding = Math.max((high - low) * 0.06, high * 0.002);
  const minimum = low - padding;
  const maximum = high + padding;
  const maxVolume = Math.max(...bars.map((bar) => bar.volume), 1);
  const step = WIDTH / Math.max(bars.length, 1);
  const candleWidth = Math.max(1.4, Math.min(6.5, step * 0.64));
  const y = (price: number) =>
    PRICE_TOP +
    ((maximum - price) / Math.max(maximum - minimum, 0.001)) * (PRICE_BOTTOM - PRICE_TOP);

  function points(get: (b: DisplayBar) => number | undefined) {
    return bars
      .flatMap((bar, i) => {
        const n = get(bar);
        return n == null ? [] : [(i + 0.5) * step + "," + y(n)];
      })
      .join(" ");
  }

  const onPointerMove = (event: PointerEvent<SVGSVGElement>): void => {
    if (bars.length === 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const relative = ((event.clientX - bounds.left) / bounds.width) * WIDTH;
    setHovered(Math.max(0, Math.min(bars.length - 1, Math.floor(relative / step))));
  };

  if (props.loading && bars.length === 0) {
    return (
      <div className="ma-candle-loading" aria-label="正在加载历史行情">
        <div className="ma-chart-placeholder" aria-hidden="true">
          {[35, 60, 45, 75, 50, 65, 40, 55].map((height, index) => (
            <Skeleton key={index} style={{ height: `${height}%` }} />
          ))}
        </div>
        <span className="ma-chart-loading-label">
          <Spinner size="sm" />
          正在加载历史行情
        </span>
      </div>
    );
  }

  if (bars.length === 0 || active === undefined) {
    return (
      <div className="ma-candle-empty">
        <EmptyState
          title="暂无历史行情"
          description="尝试其他时间区间，或重新连接数据源。"
          action={props.onRetry && <Button onClick={props.onRetry}>重新加载</Button>}
        />
      </div>
    );
  }

  return (
    <div className="ma-candle-wrap">
      <div className="ma-indicators" role="group" aria-label="移动平均线">
        {averageWindows.map((days) => {
          const enabled = props.averages.includes(days);
          const current = curves.find((curve) => curve.days === days)?.values.get(active.date);
          return (
            <Button
              key={days}
              size="sm"
              variant="ghost"
              title={days + " 个交易日收盘均线"}
              aria-pressed={enabled}
              disabled={props.bars.length < days && !enabled}
              onClick={() =>
                props.onAverages(
                  enabled ? props.averages.filter((n) => n !== days) : [...props.averages, days],
                )
              }
            >
              <i className={"ma-avg-" + days} />
              MA{days}
              {enabled && <small>{current == null ? "—" : value(current)}</small>}
            </Button>
          );
        })}
      </div>
      <div className="ma-candle-readout" aria-live="polite">
        <b>
          {active.firstDate === active.date ? active.date : `${active.firstDate} → ${active.date}`}
        </b>
        <span>开 {value(active.open)}</span>
        <span>高 {value(active.high)}</span>
        <span>低 {value(active.low)}</span>
        <span>收 {value(active.close)}</span>
        <span>量 {compact(active.volume)}</span>
      </div>
      <div className="ma-chart-grid">
        <svg
          className="ma-candle-chart"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          role="application"
          tabIndex={0}
          aria-label={
            props.line
              ? `${bars.length} 个收盘价，左右键逐日查看`
              : `${bars.length} 根 K 线，左右键逐根查看`
          }
          onKeyDown={(event) => {
            const end = bars.length - 1;
            if (!["Home", "End", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
            event.preventDefault();
            setHovered(
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? end
                  : Math.max(
                      0,
                      Math.min(end, (hovered ?? end) + (event.key === "ArrowLeft" ? -1 : 1)),
                    ),
            );
          }}
          onBlur={() => setHovered(null)}
          onPointerDown={onPointerMove}
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") setHovered(null);
          }}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const lineY = PRICE_TOP + ratio * (PRICE_BOTTOM - PRICE_TOP);
            return <line key={ratio} x1="0" x2={WIDTH} y1={lineY} y2={lineY} className="grid" />;
          })}
          {bars.map((bar, index) => {
            const center = index * step + step / 2;
            const open = y(bar.open);
            const close = y(bar.close);
            const direction =
              bar.close === bar.open ? "flat" : bar.close > bar.open ? "up" : "down";
            const volumeHeight = (bar.volume / maxVolume) * (VOLUME_BOTTOM - VOLUME_TOP);
            return (
              <g key={`${bar.date}:${index}`} className={direction}>
                {!props.line && (
                  <>
                    <line
                      x1={center}
                      x2={center}
                      y1={y(bar.high)}
                      y2={y(bar.low)}
                      className="wick"
                    />
                    <rect
                      x={center - candleWidth / 2}
                      y={Math.min(open, close)}
                      width={candleWidth}
                      height={Math.max(1.25, Math.abs(close - open))}
                      className="body"
                    />
                  </>
                )}
                <rect
                  x={center - candleWidth / 2}
                  y={VOLUME_BOTTOM - volumeHeight}
                  width={Math.min(step * 0.72, candleWidth)}
                  height={Math.max(0.75, volumeHeight)}
                  className="volume"
                />
              </g>
            );
          })}
          {props.line && <polyline className="ma-close-line" points={points((b) => b.close)} />}
          {curves.map((curve) => (
            <polyline
              key={curve.days}
              className={"ma-avg-" + curve.days}
              points={points((b) => curve.values.get(b.date))}
            />
          ))}
          {hovered !== null && (
            <>
              <line
                x1={0}
                x2={WIDTH}
                y1={y(active.close)}
                y2={y(active.close)}
                className="crosshair"
              />
              <line
                x1={hovered * step + step / 2}
                x2={hovered * step + step / 2}
                y1="0"
                y2={HEIGHT}
                className="crosshair"
              />
            </>
          )}
        </svg>
        <div className="ma-chart-prices" aria-hidden="true">
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
            <span key={ratio}>{value(maximum - ratio * (maximum - minimum))}</span>
          ))}
        </div>
        <div className="ma-chart-dates">
          <span>{bars[0]?.firstDate}</span>
          <span>{bars.at(-1)?.date}</span>
        </div>
      </div>
      {props.bars.length > 20 && (
        <div className="ma-chart-slider">
          <label>
            <span>{count} 日</span>
            <input
              aria-label={props.line ? "收盘线缩放" : "K 线缩放"}
              type="range"
              min={20}
              max={props.bars.length}
              value={count}
              onChange={(e) => {
                setSize(Number(e.target.value));
                setOffset(0);
                setHovered(null);
              }}
            />
          </label>
          {count < props.bars.length && (
            <label>
              <span>平移</span>
              <input
                aria-label={props.line ? "收盘线平移" : "K 线平移"}
                type="range"
                min={0}
                max={props.bars.length - count}
                value={start}
                onChange={(e) => {
                  setOffset(props.bars.length - count - Number(e.target.value));
                  setHovered(null);
                }}
              />
            </label>
          )}
          {count < props.bars.length && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSize(null);
                setOffset(0);
                setHovered(null);
              }}
            >
              重置
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
