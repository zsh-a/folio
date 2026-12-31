import type { DataQuality, SessionState } from "@folio/market-data";

/** Two decimals without a negative zero. */
export function fixed(value: number): string {
  const text = value.toFixed(2);
  return Number(text) === 0 ? "0.00" : text;
}

export function signed(value: number): string {
  const text = fixed(value);
  return `${Number(text) > 0 ? "+" : ""}${text}%`;
}

export function price(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: Math.abs(value) >= 100 ? 2 : 3,
  }).format(value);
}

export function compact(value: number | null): string {
  if (value === null) return "—";
  return new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 }).format(
    value,
  );
}

export function receivedTime(value: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(value);
}

export function sessionLabel(state: SessionState): string {
  return {
    pre_market: "盘前",
    open: "交易中",
    lunch_break: "午间休市",
    after_hours: "盘后",
    closed: "休市",
    planned: "待开盘",
  }[state];
}

export function qualityLabel(quality: DataQuality): string {
  return {
    delayed: "延迟行情",
    partial: "部分行情",
    cached: "缓存行情",
    demo: "示例行情",
  }[quality];
}

export function tone(value: number | null) {
  return value === null || value === 0 ? "" : value > 0 ? "positive" : "negative";
}
