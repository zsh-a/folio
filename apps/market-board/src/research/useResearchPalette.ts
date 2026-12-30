import { useSyncExternalStore } from "react";
import type { ChartPalette } from "../macro/chartStyle";

type Palette = ChartPalette & { positive: string; negative: string };
const FALLBACK: Palette = {
  positive: "#17674e",
  negative: "#b12b40",
  text: "#1b1b21",
  muted: "#646571",
  border: "#e6e6eb",
  surface: "#ffffff",
  colors: ["#5148c5", "#12617d", "#8d4b0c", "#b12b40", "#17674e", "#525360"],
};
const TOKENS = [
  "--color-accent",
  "--color-info",
  "--color-amber",
  "--color-danger",
  "--color-success",
  "--color-muted",
];
let snapshot = FALLBACK;
const subscribers = new Set<() => void>();
let cleanup: (() => void) | undefined;

export function resolveResearchColor(color: string): string {
  if (typeof document === "undefined") return color;
  const token = /^var\((--[\w-]+)\)$/u.exec(color)?.[1];
  return token
    ? getComputedStyle(document.documentElement).getPropertyValue(token).trim() || color
    : color;
}
function refresh() {
  const style = getComputedStyle(document.documentElement),
    read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const next = {
    positive: read("--ma-positive", FALLBACK.positive),
    negative: read("--ma-negative", FALLBACK.negative),
    text: read("--color-text", FALLBACK.text),
    muted: read("--color-faint", FALLBACK.muted),
    border: read("--color-border", FALLBACK.border),
    surface: read("--color-surface", FALLBACK.surface),
    colors: FALLBACK.colors.map((fallback, index) => read(TOKENS[index]!, fallback)),
  };
  if (JSON.stringify(next) === JSON.stringify(snapshot)) return;
  snapshot = next;
  subscribers.forEach((subscriber) => subscriber());
}
function subscribe(subscriber: () => void) {
  subscribers.add(subscriber);
  if (!cleanup) {
    const observer = new MutationObserver(refresh),
      scheme = matchMedia("(prefers-color-scheme: dark)");
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style", "data-market-rise"],
    });
    scheme.addEventListener("change", refresh);
    cleanup = () => {
      observer.disconnect();
      scheme.removeEventListener("change", refresh);
    };
    refresh();
  }
  return () => {
    subscribers.delete(subscriber);
    if (!subscribers.size) {
      cleanup?.();
      cleanup = undefined;
    }
  };
}
/** Every visible research chart shares one theme observer and one palette snapshot. */
export function useResearchPalette(): Palette {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => FALLBACK,
  );
}
