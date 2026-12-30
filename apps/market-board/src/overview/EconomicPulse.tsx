import { useMemo, useState } from "react";
import { Button, ResourceViews } from "@folio/react";
import { ArrowUpRight } from "lucide-react";
import { bundledEconomicRepository as repo, queryEconomicTracks } from "@folio/market-data/economy";
import { Sparkline } from "../components/Sparkline";
import { SeriesChart, SeriesLegend } from "../components/SeriesChart";
import { MATRIX_METRICS } from "../research/presets";
import { price } from "../data/marketFormat";
const countries = ["CHN", "USA", "JPN", "DEU", "GBR", "FRA"];
const label = (id: string) => repo.countries.find((c) => c.id === id)?.name ?? id;
export default function EconomicPulse({ onOpen }: { onOpen: () => void }) {
  const [windowYears, setWindowYears] = useState("all");
  const [country, setCountry] = useState(countries[0]!);
  const [metric, setMetric] = useState("cycle:inflation");
  const rows = useMemo(
    () =>
      MATRIX_METRICS.slice(1).map(([metricId, name, freq]) => ({
        metricId,
        name,
        freq,
        tracks: queryEconomicTracks(repo, {
          metricId,
          countries,
          range: ["2020-01-01", repo.maxDate],
          cutoff: repo.maxDate,
        }),
      })),
    [],
  );
  const available = countries.filter((code) =>
    rows.some((r) => r.tracks.some((t) => t.series.country === code && t.reading)),
  );
  const row = rows.find((r) => r.metricId === metric)!;
  const latestReading = row.tracks.find((t) => t.series.country === country)?.reading;
  const chart = useMemo(() => {
    const tracks = row.tracks
      .filter((t) => t.reading)
      .toSorted(
        (a, b) => Number(b.series.country === country) - Number(a.series.country === country),
      )
      .slice(0, 4);
    const allDates = Array.from(new Set(tracks.flatMap((t) => t.plot.map((p) => p.date)))).sort();
    const end = allDates.at(-1);
    const start =
      end && windowYears !== "all"
        ? String(Number(end.slice(0, 4)) - Number(windowYears)) + end.slice(4)
        : "";
    const dates = allDates.filter((date) => date >= start);
    const lines = tracks.map((t) => {
      const data = new Map(t.plot.map((p) => [p.date, p.value]));
      return { name: label(t.series.country), values: dates.map((d) => data.get(d) ?? null) };
    });
    return { lines, dates };
  }, [row, country, windowYears]);
  return (
    <section className="ma-pulse ma-desk">
      <header className="ma-between ma-pulse-heading">
        <h1>全球经济脉搏</h1>
        <span>内置历史数据 · 非实时行情</span>
        <Button variant="ghost" onClick={onOpen}>
          深入研究 <ArrowUpRight size={16} />
        </Button>
      </header>
      <section className="ma-pulse-dashboard">
        <ResourceViews
          className="ma-economies"
          label="选择经济体"
          views={available.map((id) => ({ id, label: label(id) }))}
          value={country}
          onValueChange={setCountry}
        />
        <div className="ma-pulse-rows" role="group" aria-label={label(country) + "最新观测"}>
          {rows.map((r) => {
            const track = r.tracks.find((t) => t.series.country === country);
            const v = track?.reading;
            const samples =
              track?.plot
                .filter((p) => v && p.period <= v.period)
                .slice(-24)
                .map((p) => p.value) ?? [];
            // A gap must not be interpreted as a zero or joined to a distant observation.
            const latest = samples.slice(samples.lastIndexOf(null) + 1).filter((v) => v !== null);
            return (
              <button
                type="button"
                key={r.metricId}
                onClick={() => setMetric(r.metricId)}
                aria-pressed={metric === r.metricId}
              >
                <span>{r.name}</span>
                <strong>{v?.value != null ? price(v.value) + "%" : "—"}</strong>
                <small>{v?.period ?? "暂无观测"}</small>
                {latest.length >= 2 && <Sparkline values={latest} />}
              </button>
            );
          })}
        </div>
        <div className="ma-focus">
          <div className="ma-between ma-pulse-value">
            <div aria-live="polite">
              <h2>
                {label(country)} · {row.name}
                <small>{row.freq}</small>
              </h2>
              <strong>
                {latestReading?.value != null ? price(latestReading.value) + "%" : "—"}
              </strong>
              <small>{latestReading?.period ?? "暂无观测"}</small>
            </div>
            <ResourceViews
              label="经济指标区间"
              className="ma-range"
              value={windowYears}
              views={[
                { id: "1", label: "1年" },
                { id: "3", label: "3年" },
                { id: "all", label: "全部" },
              ]}
              onValueChange={setWindowYears}
            />
          </div>
          <SeriesLegend lines={chart.lines} unit="%" />
          <SeriesChart {...chart} label={row.name} unit="%" />
          <small>{[...new Set(row.tracks.map((t) => t.series.source.name))].join(" · ")}</small>
        </div>
      </section>
      <details className="ma-pulse-comparison">
        <summary>各经济体数据</summary>
        <div className="ma-matrix">
          <table>
            <thead>
              <tr>
                <th>各经济体最新观测</th>
                {rows.map((r) => (
                  <th key={r.metricId}>
                    <button
                      type="button"
                      aria-pressed={metric === r.metricId}
                      onClick={() => setMetric(r.metricId)}
                    >
                      {r.name} (%)
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {available.map((c) => (
                <tr key={c}>
                  <th>
                    <button
                      type="button"
                      aria-pressed={country === c}
                      onClick={() => setCountry(c)}
                    >
                      {label(c)}
                    </button>
                  </th>
                  {rows.map((r) => {
                    const v = r.tracks.find((t) => t.series.country === c)?.reading;
                    return (
                      <td key={r.metricId} className={metric === r.metricId ? "current" : ""}>
                        <button
                          type="button"
                          aria-label={
                            label(c) +
                            " · " +
                            r.name +
                            " " +
                            (v?.value != null ? price(v.value) + "% · " + v.period : "暂无观测")
                          }
                          aria-pressed={country === c && metric === r.metricId}
                          onClick={() => {
                            setCountry(c);
                            setMetric(r.metricId);
                          }}
                        >
                          {v?.value != null ? price(v.value) : "—"}
                          <small>{v?.period}</small>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
