import { useSyncExternalStore } from "react";
import type { ReaderSection } from "@folio/reader-core";

// The manifest stays immutable. Geometry is learned when a page enters the
// render window, and is shared by fit-to-page and virtual scroll estimates.
type Geometry = { ratio?: number; listeners: Set<() => void> };
const measurements = new WeakMap<ReaderSection, Geometry>();

export function pageRatio(section: ReaderSection, fallback: number) {
  return measurements.get(section)?.ratio ?? section.pageAspectRatio ?? fallback;
}

export function reportPageRatio(section: ReaderSection, ratio: number) {
  if (pageRatio(section, 0) === ratio) return;
  const measurement = measurements.get(section) ?? { listeners: new Set<() => void>() };
  measurements.set(section, { ratio, listeners: measurement.listeners });
  for (const notify of measurement.listeners) notify();
}

export function usePageRatio(section: ReaderSection, fallback: number) {
  return useSyncExternalStore(
    (notify) => {
      const measurement = measurements.get(section) ?? { listeners: new Set<() => void>() };
      measurements.set(section, measurement);
      measurement.listeners.add(notify);
      return () => {
        measurement.listeners.delete(notify);
      };
    },
    () => pageRatio(section, fallback),
  );
}
