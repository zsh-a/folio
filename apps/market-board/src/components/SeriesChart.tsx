import { useEffect, useRef } from "react";
import { init, use, type EChartsType } from "echarts/core";
import { LineChart } from "echarts/charts";
import { TooltipComponent, GridComponent, DataZoomComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { Line } from "./chartData";
import { useResearchPalette } from "../research/useResearchPalette";
import { fixed, price } from "../data/marketFormat";
use([LineChart, GridComponent, DataZoomComponent, TooltipComponent, SVGRenderer]);

export function SeriesChart({
  lines,
  dates,
  label,
  unit = "",
  onRead,
  slider = true,
  change,
}: {
  lines: Line[];
  dates: string[];
  label: string;
  unit?: string;
  onRead?: (index: number | null) => void;
  slider?: boolean;
  change?: number | null;
}) {
  const host = useRef<HTMLDivElement>(null),
    chart = useRef<EChartsType | null>(null);
  const cursor = useRef(-1);
  const palette = useResearchPalette();
  useEffect(() => {
    const element = host.current!;
    const instance = init(element, undefined, { renderer: "svg" });
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(element);
    chart.current = instance;
    if (onRead) {
      instance.on("updateAxisPointer", (event) => {
        const { axesInfo } = event as { axesInfo?: { axisDim: string; value: number }[] };
        const index = axesInfo?.find((axis) => axis.axisDim === "x")?.value;
        if (index != null) {
          cursor.current = index;
          onRead(index);
        }
      });
      instance.on("globalout", () => onRead(null));
    }
    return () => {
      resize.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, [onRead]);
  useEffect(() => {
    const { text, muted, surface, border, colors } = palette;
    const short = dates[0]?.slice(0, 4) === dates.at(-1)?.slice(0, 4);
    const multi = lines.length > 1;
    const stroke =
      multi || change == null
        ? colors[0]!
        : change > 0
          ? palette.positive
          : change < 0
            ? palette.negative
            : muted;
    cursor.current = -1;
    onRead?.(null);
    chart.current?.setOption(
      {
        animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        animationDuration: 260,
        animationEasing: "cubicOut",
        grid: { left: 8, right: 8, top: 15, bottom: slider ? 38 : 8, containLabel: true },
        color: multi ? colors : [stroke],
        textStyle: { fontFamily: '"IBM Plex Sans", sans-serif' },
        tooltip: {
          renderMode: "richText",
          trigger: "axis",
          confine: true,
          backgroundColor: surface,
          borderColor: border,
          textStyle: { color: text, fontSize: 13 },
          valueFormatter: (v: unknown) => (typeof v === "number" ? price(v) + unit : "—"),
          showContent: multi || !onRead,
          axisPointer: {
            type: "line",
            snap: true,
            lineStyle: { color: muted, type: "dashed", width: 1 },
            label: { show: false },
          },
        },
        dataZoom: [
          {
            type: "inside",
            zoomOnMouseWheel: "ctrl",
            moveOnMouseMove: slider,
            preventDefaultMouseMove: false,
            minValueSpan: 2,
          },
          {
            type: "slider",
            show: slider,
            height: 20,
            dataBackground: { lineStyle: { color: muted }, areaStyle: { color: border } },
            selectedDataBackground: {
              lineStyle: { color: stroke },
              areaStyle: { color: stroke, opacity: 0.08 },
            },
            handleStyle: { color: surface, borderColor: stroke },
            bottom: 2,
            borderColor: "transparent",
            showDetail: false,
            brushSelect: false,
            handleSize: 18,
            backgroundColor: surface,
            fillerColor: stroke + "0c",
            minValueSpan: 2,
          },
        ],
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: dates,
          axisTick: { show: false },
          axisLabel: {
            color: muted,
            hideOverlap: true,
            formatter: (v: string) => (short ? v.slice(5) : v.slice(0, 7)),
          },
          axisLine: { lineStyle: { color: border } },
        },
        yAxis: {
          scale: true,
          position: "right",
          splitNumber: 4,
          axisLabel: { color: muted, formatter: (v: number) => price(v) + unit },
          splitLine: { lineStyle: { color: border, type: "dashed" } },
        },
        series: lines.map((l, i) => ({
          name: l.name,
          type: "line",
          data: l.values,
          showSymbol: !multi,
          showAllSymbol: true,
          symbol: "circle",
          symbolSize: (_: unknown, p: { dataIndex: number }) =>
            p.dataIndex === dates.length - 1 ? 8 : 0,
          itemStyle: { borderColor: surface, borderWidth: 1.5 },
          lineStyle: { width: i ? 1.75 : 2.15, join: "round" },
          emphasis: { focus: "series" },
          areaStyle: multi
            ? undefined
            : {
                color: {
                  type: "linear",
                  x: 0,
                  y: 0,
                  x2: 0,
                  y2: 1,
                  colorStops: [
                    { offset: 0, color: stroke + "49" },
                    { offset: 1, color: stroke + "00" },
                  ],
                },
              },
        })),
      },
      true,
    );
  }, [palette, lines, dates, unit, change, slider, onRead]);
  return (
    <div
      className="ma-timeseries"
      ref={host}
      role="application"
      aria-label={label + "，左右键读数，双击还原"}
      tabIndex={0}
      onBlur={() => {
        onRead?.(null);
        chart.current?.dispatchAction({ type: "hideTip" });
      }}
      onDoubleClick={() => chart.current?.dispatchAction({ type: "dataZoom", start: 0, end: 100 })}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          onRead?.(null);
          chart.current?.dispatchAction({ type: "hideTip" });
          return;
        }
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        const end = dates.length - 1;
        cursor.current =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? end
              : Math.max(
                  0,
                  Math.min(
                    end,
                    (cursor.current < 0 ? end : cursor.current) + (e.key === "ArrowRight" ? 1 : -1),
                  ),
                );
        onRead?.(cursor.current);
        chart.current?.dispatchAction({
          type: "showTip",
          seriesIndex: 0,
          dataIndex: cursor.current,
        });
      }}
    />
  );
}
export function SeriesLegend({ lines, unit }: { lines: Line[]; unit: string }) {
  const { colors } = useResearchPalette();
  return (
    <div className="ma-legend">
      {lines.map((l, i) => {
        const v = l.values.findLast((v) => v !== null);
        return (
          <span key={i}>
            <i style={{ background: colors[i] }} />
            {l.name} <b>{v == null ? "—" : unit === "%" ? fixed(v) + unit : price(v) + unit}</b>
          </span>
        );
      })}
    </div>
  );
}
