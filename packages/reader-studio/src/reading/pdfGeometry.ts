import type { ReaderSection } from "@folio/reader-core";

// The manifest stays immutable. Geometry is learned when a page enters the
// render window, and is shared by fit-to-page and virtual scroll estimates.
type Geometry = { ratio?: number; listeners: Set<() => void> };
const measurements = new WeakMap<ReaderSection, Geometry>();

export function pageRatio(section: ReaderSection, fallback: number) {
  return measurements.get(section)?.ratio ?? section.pageAspectRatio ?? fallback;
}

function geometry(section: ReaderSection): Geometry {
  let entry = measurements.get(section);
  if (!entry) {
    entry = { listeners: new Set() };
    measurements.set(section, entry);
  }
  return entry;
}

export function reportPageRatio(section: ReaderSection, ratio: number) {
  if (pageRatio(section, 0) === ratio) return;
  const measurement = geometry(section);
  measurement.ratio = ratio;
  for (const notify of measurement.listeners) notify();
}

export function subscribePageRatio(section: ReaderSection, notify: () => void) {
  const { listeners } = geometry(section);
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
