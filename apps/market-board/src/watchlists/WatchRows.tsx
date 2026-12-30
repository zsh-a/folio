import { localStore } from "@folio/browser-storage";
import { marketInstrumentName, type QuoteSnapshot } from "@folio/market-data";
import {
  Checkbox,
  Button,
  ResourceSearch,
  Dialog,
  ChoiceSelect,
  ResourceViews,
} from "@folio/react";
import { ArrowUp, Star } from "lucide-react";
import { useRef, useState } from "react";
import { price, qualityLabel, signed, tone } from "../data/marketFormat";
import { useQuoteTrends } from "../overview/useQuoteTrends";
import { alignPrices, returnCorrelation } from "../components/chartData";
import { SeriesChart, SeriesLegend } from "../components/SeriesChart";
import { type WatchMode, sortOptions } from "./WatchTools";
import { Sparkline } from "../components/Sparkline";

export function WatchRows({
  compact,
  mode,
  sort,
  onSort,
  filter,
  onFilter,
  quotes,
  group,
  onMove,
  onOpen,
  onWatch,
}: {
  compact: boolean;
  mode: WatchMode;
  sort: string;
  onSort: (value: string) => void;
  filter: string;
  onFilter: (value: string) => void;
  quotes: QuoteSnapshot[];
  group: string;
  onMove: (from: string, to: string) => void;
  onOpen: (q: QuoteSnapshot) => void;
  onWatch: (id: string) => void;
}) {
  const [sessions, setSessions] = useState("20");
  const compare = !compact || mode === "compare";
  const edit = !compact || mode === "edit";
  const results = useRef<HTMLDivElement>(null);
  const [remove, setRemove] = useState<{ id: string; name: string } | null>(null);
  const trends = useQuoteTrends(quotes, true);
  const storageKey = "folio.market.compare." + group;
  const [ids, setIds] = useState<string[] | null>(() => {
    try {
      const saved = localStore.getItem(storageKey);
      return saved === null ? null : saved.split("|").slice(0, 6);
    } catch {
      return null;
    }
  });
  const [saved, setSaved] = useState("");
  const rows = quotes.map((q) => {
    const id = q.instrument.id,
      series = trends.get(id)?.series,
      points = series?.points ?? [];
    const change = points.length >= 2 ? 100 * (points.at(-1)!.close / points[0]!.close - 1) : null;
    return {
      id,
      q,
      points,
      name: marketInstrumentName(q.instrument),
      change,
      cached: series?.quality === "cached",
    };
  });
  const selected = (ids ?? rows.slice(0, 4).map((r) => r.id)).filter((id) =>
    rows.some((r) => r.id === id),
  );
  const comparison = compare
    ? rows
        .filter((r) => selected.includes(r.id))
        .map((row) => ({ ...row, points: row.points.slice(-Number(sessions)) }))
    : [];
  const chart = alignPrices(comparison, true);
  const ordered =
    sort === "manual"
      ? rows
      : rows.toSorted((a, b) =>
          sort === "day"
            ? b.q.changePercent - a.q.changePercent
            : (b.change ?? -Infinity) - (a.change ?? -Infinity),
        );
  const needle = filter.trim().toLowerCase();
  const visible = ordered.filter((r) =>
    (r.name + r.q.instrument.symbol + r.q.instrument.venue).toLowerCase().includes(needle),
  );
  if (!rows.length) return null;
  const toggleCompare = (id: string) => {
    setIds(selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id]);
    setSaved("");
  };
  const actions = (
    <>
      <small>对比 {selected.length}/6</small>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          setIds(selected.length ? [] : visible.slice(0, 6).map((row) => row.id));
          setSaved("");
        }}
      >
        {selected.length
          ? "清空勾选"
          : visible.length > 6
            ? "勾选前六项"
            : needle
              ? "勾选结果"
              : "全部勾选"}
      </Button>
      <Button
        variant={compact ? "primary" : "default"}
        size="sm"
        onClick={() => {
          try {
            localStore.setItem(storageKey, selected.join("|"));
            setSaved("已保存");
          } catch {
            setSaved("存储不可用");
          }
        }}
      >
        {saved || (compact ? "保存组合" : "保存对比组合")}
      </Button>
    </>
  );
  return (
    <div className="ma-watch-layout">
      <section className="ma-watch-table">
        {!compact && (
          <div className="ma-between ma-watch-controls">
            <ResourceSearch
              className="ma-group-filter"
              placeholder="查找名称或代码"
              aria-label="查找组内证券"
              value={filter}
              onValueChange={onFilter}
            />
            <div className="ma-tabs">
              <ChoiceSelect
                label="自选排序"
                value={sort}
                onValueChange={onSort}
                options={sortOptions}
              />
            </div>
          </div>
        )}
        {compact && (
          <div className="ma-quote-labels">
            <span>
              证券
              {sort !== "manual" && " · " + sortOptions.find((o) => o.value === sort)?.label + "↓"}
            </span>
            <span>近20日</span>
            <span>现价 / 当日</span>
          </div>
        )}
        <div className="ma-watch-heading" aria-hidden="true">
          <span>证券</span>
          <span>近20日</span>
          <span>现价 / 当日</span>
          <span>区间涨跌</span>
          <span>{sort === "manual" && !needle ? "排序 · " : ""}自选</span>
        </div>
        <div className="ma-watch-rows">
          {!visible.length && (
            <p className="ma-no-matches" role="status">
              没有匹配的证券{" "}
              <Button variant="ghost" onClick={() => onFilter("")}>
                清空筛选
              </Button>
            </p>
          )}
          {visible.map(({ q, id, points, name, change, cached }, i) => (
            <div
              key={id}
              draggable={edit && sort === "manual" && !needle}
              onDragStart={(e) => e.dataTransfer.setData("text/plain", id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                if (edit && sort === "manual" && !needle)
                  onMove(e.dataTransfer.getData("text/plain"), id);
              }}
            >
              {compare && (
                <label className="ma-select-quote">
                  <Checkbox
                    aria-label={"对比 " + name}
                    checked={selected.includes(id)}
                    disabled={!selected.includes(id) && selected.length >= 6}
                    onCheckedChange={() => toggleCompare(id)}
                  />
                </label>
              )}
              <button
                type="button"
                className="ma-watch-open"
                disabled={compact && compare && !selected.includes(id) && selected.length >= 6}
                aria-pressed={compact && compare ? selected.includes(id) : undefined}
                onClick={() => (compact && compare ? toggleCompare(id) : onOpen(q))}
              >
                <span>
                  <b>{name}</b>
                  <small>
                    {compact && q.quality === "demo" && q.instrument.market + " · "}
                    {q.instrument.symbol}
                    {q.quality !== "demo" && (
                      <span className="ma-watch-quality"> · {qualityLabel(q.quality)}</span>
                    )}
                  </small>
                </span>
                {points.length >= 2 ? (
                  <Sparkline values={points.map((p) => p.close)} positive={change! > 0} />
                ) : (
                  <small className="ma-no-trend">暂无走势</small>
                )}
                <strong>
                  {price(q.price)}
                  <small className={tone(q.changePercent)}>{signed(q.changePercent)}</small>
                </strong>
                <em className={tone(change)}>
                  {change === null ? "—" : signed(change)}
                  <small
                    className={points.length === 20 && !cached ? "ma-standard-period" : undefined}
                  >
                    {points.length ? points.length + " 日" + (cached ? " · 缓存" : "") : "暂无走势"}
                  </small>
                </em>
              </button>
              {edit && sort === "manual" && !needle && (
                <Button
                  variant="ghost"
                  className="ui-icon-btn"
                  aria-label={"上移 " + name}
                  disabled={!i}
                  onClick={() => onMove(id, ordered[i - 1]!.id)}
                >
                  <ArrowUp size={14} />
                </Button>
              )}
              {edit && (
                <Button
                  variant="ghost"
                  className="ui-icon-btn"
                  aria-label={"移除自选 " + name}
                  aria-pressed
                  onClick={() => setRemove({ id, name })}
                >
                  <Star size={16} />
                </Button>
              )}
            </div>
          ))}
        </div>
        {!compact && <div className="ma-compare-actions">{actions}</div>}
        {remove && (
          <Dialog open title="移除自选" onClose={() => setRemove(null)} className="ma-group-dialog">
            <p>从当前分组移除「{remove.name}」？其他分组不受影响。</p>
            <div className="ma-group-actions">
              <Button onClick={() => setRemove(null)}>取消</Button>
              <Button
                variant="danger"
                onClick={() => {
                  onWatch(remove.id);
                  setRemove(null);
                  setSaved("");
                }}
              >
                确认移除
              </Button>
            </div>
          </Dialog>
        )}
      </section>
      {comparison.length >= 2 && (
        <div className="ma-watch-compare" ref={results}>
          <section>
            <div className="ma-between">
              <h2>
                区间涨跌 <small>共同交易日 · 本币</small>
              </h2>
              <ResourceViews
                className="ma-range"
                label="自选对比区间"
                value={sessions}
                onValueChange={setSessions}
                views={["10", "20"].map((id) => ({ id, label: id + "日" }))}
              />
            </div>
            {chart.dates.length >= 2 ? (
              <>
                <SeriesLegend lines={chart.lines} unit="%" />
                <SeriesChart {...chart} label="自选本币涨跌对比" unit="%" />
              </>
            ) : (
              <p className="ma-caption">共同交易日不足，请检查勾选标的的历史走势。</p>
            )}
          </section>
          <section>
            <h2>收益相关性</h2>
            <div className="ma-matrix">
              <table>
                <thead>
                  <tr>
                    <th></th>
                    {comparison.map((r) => (
                      <th key={r.id}>{r.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparison.map((a) => (
                    <tr key={a.id}>
                      <th>{a.name}</th>
                      {comparison.map((b) => {
                        const data = returnCorrelation(a.points, b.points);
                        return (
                          <td
                            key={b.id}
                            title={data ? "样本数 " + data.n : "样本不足或无波动"}
                            style={{
                              background: data
                                ? "color-mix(in srgb,var(--color-" +
                                  (data.r >= 0 ? "accent" : "amber") +
                                  ") " +
                                  Math.round(38 * Math.abs(data.r)) +
                                  "%,transparent)"
                                : undefined,
                            }}
                          >
                            {data ? data.r.toFixed(2) : "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="ma-caption">
              <summary>相关性怎么算？</summary>
              按各标的最近 {sessions} 日中的两两共同收盘日计算本币收益率的皮尔逊相关系数。少于 5
              组或无波动时留空。
            </details>
          </section>
        </div>
      )}
      {compact && compare && (
        <div className="ma-compare-bar" role="group" aria-label="对比操作">
          {actions}
          <Button
            variant="ghost"
            size="sm"
            disabled={comparison.length < 2}
            onClick={() => results.current?.scrollIntoView({ block: "start" })}
          >
            看图
          </Button>
        </div>
      )}
    </div>
  );
}
