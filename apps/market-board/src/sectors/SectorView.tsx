import { useState } from "react";
import type { MarketLandscapeSnapshot, MarketSectorPulse } from "@folio/market-data";
import { Button, EmptyState, ResourceSearch, ChoiceSelect, ResourceViews } from "@folio/react";
import { DataStamp } from "../components/DataStamp";
import { compact, tone, signed } from "../data/marketFormat";
import { SectorMap, metrics, sectorValue } from "./SectorMap";
import { Flow } from "./Flow";

export function SectorView({
  snapshot,
  onSelect,
  flow,
  onRefresh,
}: {
  snapshot: MarketLandscapeSnapshot;
  onSelect: (s: MarketSectorPulse) => void;
  flow: boolean;
  onRefresh: (() => void) | null;
}) {
  const [showChart, setShowChart] = useState(true);
  const [query, setQuery] = useState(""),
    [equal, setEqual] = useState(false),
    [metric, setMetric] = useState<keyof typeof metrics>("changePercent");
  const columns = {
    name: "行业",
    ...metrics,
    mainNetInflowPercent: "净流入占比",
    totalMarketCap: "总市值",
  };
  type Key = keyof typeof columns;
  const [sort, setSort] = useState<Key>(flow ? "mainNetInflow" : "changePercent"),
    [asc, setAsc] = useState(false);
  const sectors = snapshot.sectors.filter((s) =>
    (s.name + s.code).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const ordered = sectors.toSorted((a, b) => {
    const x = a[sort],
      y = b[sort];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return (
      (asc ? 1 : -1) * (typeof x === "string" ? x.localeCompare(String(y), "zh") : x - Number(y))
    );
  });
  return (
    <section>
      <div className="ma-sector-toolbar">
        <ResourceSearch
          value={query}
          aria-label="搜索行业"
          placeholder="行业名称或代码"
          onValueChange={setQuery}
        />
        {!flow && (
          <nav className="ma-tabs" aria-label="行业热力图">
            <ChoiceSelect
              label="面积权重"
              value={equal ? "equal" : "cap"}
              options={[
                { value: "cap", label: "总市值" },
                { value: "equal", label: "等面积" },
              ]}
              onValueChange={(next) => setEqual(next === "equal")}
            />
            <ResourceViews
              label="行业指标"
              views={(Object.keys(metrics) as (keyof typeof metrics)[]).map((id) => ({
                id,
                label: metrics[id],
              }))}
              value={metric}
              onValueChange={(key) => {
                setMetric(key);
                setSort(key);
                setAsc(false);
              }}
            />
          </nav>
        )}
        {sectors.length > 0 && (
          <Button variant="ghost" onClick={() => setShowChart(!showChart)}>
            {showChart ? "收起图表" : "展开图表"}
          </Button>
        )}
      </div>
      {!sectors.length ? (
        snapshot.sectors.length ? (
          <EmptyState
            title="没有匹配的行业"
            description="试试其他名称或代码。"
            action={<Button onClick={() => setQuery("")}>清除搜索</Button>}
          />
        ) : (
          <EmptyState
            title="行业行情暂不可用"
            description="数据源这次没有返回行业数据，可以稍后重试。"
            action={onRefresh && <Button onClick={onRefresh}>重新获取</Button>}
          />
        )
      ) : !showChart ? null : flow ? (
        <Flow sectors={sectors} onSelect={onSelect} />
      ) : (
        <SectorMap sectors={sectors} onSelect={onSelect} metric={metric} equal={equal} />
      )}
      <div className="ma-between">
        <h2>行业明细 · {sectors.length}</h2>
        <DataStamp source={snapshot.provider} quality={snapshot.quality} at={snapshot.receivedAt} />
      </div>
      <div className="ma-matrix" hidden={!sectors.length}>
        <table>
          <thead>
            <tr>
              {(Object.keys(columns) as Key[]).map((k) => (
                <th key={k} aria-sort={sort !== k ? "none" : asc ? "ascending" : "descending"}>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSort(k);
                      setAsc(sort === k ? !asc : false);
                    }}
                  >
                    {columns[k]}
                    {sort === k ? (asc ? " ↑" : " ↓") : ""}
                  </Button>
                </th>
              ))}
              <th>领涨股</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((s) => (
              <tr key={s.code}>
                <th>
                  <Button variant="ghost" onClick={() => onSelect(s)}>
                    {s.name}
                  </Button>
                </th>
                <td className={tone(s.changePercent)}>{signed(s.changePercent)}</td>
                <td className={tone(s.mainNetInflow)}>{compact(s.mainNetInflow)}</td>
                <td>{sectorValue(s, "turnoverRate")}</td>
                <td>{s.mainNetInflowPercent === null ? "—" : signed(s.mainNetInflowPercent)}</td>
                <td>{compact(s.totalMarketCap)}</td>
                <td>{s.leader?.name ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
