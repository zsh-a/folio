import { localStore } from "@folio/browser-storage";
import { marketInstrumentName, type QuoteSnapshot } from "@folio/market-data";
import { Button, ResourceSearch, Dialog, ChoiceSelect } from "@folio/react";
import { ArrowUp, Star } from "lucide-react";
import { useState } from "react";
import { price, qualityLabel, signed, tone } from "../data/marketFormat";
import { useQuoteTrends } from "../overview/useQuoteTrends";
import { alignPrices, returnCorrelation } from "../components/chartData";
import { SeriesChart, SeriesLegend } from "../components/SeriesChart";
import { Sparkline } from "../components/Sparkline";

export function WatchRows({
  quotes,
  group,
  onMove,
  onOpen,
  onWatch,
}: {
  quotes: QuoteSnapshot[];
  group: string;
  onMove: (from: string, to: string) => void;
  onOpen: (q: QuoteSnapshot) => void;
  onWatch: (id: string) => void;
}) {
  const [filter, setFilter] = useState("");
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
  const [sort, setSort] = useState("manual"),
    [saved, setSaved] = useState("");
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
  const comparison = rows.filter((r) => selected.includes(r.id));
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
  return (
    <div className="ma-watch-layout">
      <section className="ma-watch-table">
        <div className="ma-between ma-watch-controls">
          <ResourceSearch
            className="ma-group-filter"
            placeholder="查找名称或代码"
            aria-label="查找组内证券"
            value={filter}
            onValueChange={setFilter}
          />
          <div className="ma-tabs">
            <ChoiceSelect
              label="自选排序"
              value={sort}
              onValueChange={setSort}
              options={[
                { value: "manual", label: "自定义顺序" },
                { value: "day", label: "当日涨跌" },
                { value: "period", label: "区间涨跌" },
              ]}
            />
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
          </div>
          <Button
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
            {saved || "保存对比组合"}
          </Button>
        </div>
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
              <Button variant="ghost" onClick={() => setFilter("")}>
                清空筛选
              </Button>
            </p>
          )}
          {visible.map(({ q, id, points, name, change, cached }, i) => (
            <div
              key={id}
              draggable={sort === "manual" && !needle}
              onDragStart={(e) => e.dataTransfer.setData("text/plain", id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                if (sort === "manual" && !needle) onMove(e.dataTransfer.getData("text/plain"), id);
              }}
            >
              <input
                type="checkbox"
                aria-label={"对比 " + name}
                checked={selected.includes(id)}
                disabled={!selected.includes(id) && selected.length >= 6}
                onChange={(e) => {
                  setIds(e.target.checked ? [...selected, id] : selected.filter((v) => v !== id));
                  setSaved("");
                }}
              />
              <button type="button" className="ma-watch-open" onClick={() => onOpen(q)}>
                <span>
                  <b>{name}</b>
                  <small>
                    {q.instrument.symbol}
                    {q.quality !== "demo" ? " · " + qualityLabel(q.quality) : ""}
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
              {sort === "manual" && !needle && (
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
              <Button
                variant="ghost"
                className="ui-icon-btn"
                aria-label={"移除自选 " + name}
                aria-pressed
                onClick={() => setRemove({ id, name })}
              >
                <Star size={16} />
              </Button>
            </div>
          ))}
        </div>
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
        <div className="ma-watch-compare">
          <section>
            <div className="ma-between">
              <h2>区间涨跌</h2>
              <small>共同交易日 · 本币</small>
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
            <p className="ma-caption">
              近 20 日按两两共同收盘日计算本币收益率的皮尔逊相关系数。少于 5 组或无波动时留空。
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
