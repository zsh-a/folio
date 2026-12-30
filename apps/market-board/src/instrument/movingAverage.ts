import type { MarketHistoryBar } from "@folio/market-data";

export const averageWindows = [5, 20, 60] as const;
export type AverageWindow = (typeof averageWindows)[number];

/** Averages always use daily bars, before visual grouping and viewport clipping. */
export function movingAverage(input: readonly MarketHistoryBar[], days: AverageWindow) {
  let sum = 0;
  const samples = new Map<string, number>();
  for (let i = 0; i < input.length; i++) {
    const bar = input[i]!;
    sum += bar.close;
    if (i >= days) sum -= input[i - days]!.close;
    if (i + 1 >= days) samples.set(bar.date, sum / days);
  }
  return samples;
}
