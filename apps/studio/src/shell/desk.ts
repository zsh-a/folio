import { localStore } from "@folio/browser-storage";
import type { SearchDocument } from "@folio/core";
import { lastReading } from "@folio/reader-studio/resume";
import {
  readRecentWorkspaces,
  recentWorkspaceDocument,
  workspaceIdentity,
  type RecentWorkspace,
} from "./recent-workspaces";
import { MANIFESTS } from "./registry";

const PIN_KEY = "folio:desk:pins";
export function readPins() {
  try {
    return readRecentWorkspaces(localStore.getItem(PIN_KEY), MANIFESTS, 100);
  } catch {
    return [];
  }
}

export function writePins(pins: readonly RecentWorkspace[]) {
  localStore.setItem(PIN_KEY, JSON.stringify(pins));
}

export function readingCard(
  documents: readonly SearchDocument[],
  recent: readonly RecentWorkspace[],
) {
  const current = lastReading();
  const target = recent.find((item) => item.appId === "reader" && item.href.includes("book="));
  const bookId =
    current?.book ?? (target && new URL(target.href, location.origin).searchParams.get("book"));
  const book = documents.find((d) => d.kind === "reader-book" && d.id === "reader:book:" + bookId);
  if (book && book.route && bookId !== "demo-reading-space")
    return {
      title: book.title,
      route: book.route,
      subtitle: book.subtitle,
      percentage: current?.percentage ?? null,
      sample: false,
    };
  return {
    title: "把时间还给阅读",
    route: "/reader?action=sample",
    subtitle: "Folio Reader Lab",
    percentage: null,
    sample: true,
  };
}

/** Merge visits and edits so that quick captures are present even before first opening. */
export function deskRows(
  documents: readonly SearchDocument[],
  recent: readonly RecentWorkspace[],
  saved: boolean,
) {
  const resources = new Map<string, SearchDocument>();
  const rows = new Map<string, RecentWorkspace>();
  for (const d of documents) {
    if (!d.route || d.id === "reader:book:demo-reading-space") continue;
    if (
      d.kind !== "knowledge-note" &&
      d.kind !== "reader-book" &&
      d.kind !== "diagram" &&
      d.kind !== "file" &&
      !(d.kind === "media" && d.id.startsWith("media:source:"))
    )
      continue;
    const app = MANIFESTS.find((app) => d.route!.startsWith(app.path + "?"));
    if (!app) continue;
    const key = workspaceIdentity(app.id, d.route);
    if (resources.has(key)) continue;
    resources.set(key, d);
    if (!saved) rows.set(key, { appId: app.id, href: d.route, visitedAt: d.updatedAt });
  }
  for (const entry of recent) {
    const app = MANIFESTS.find((app) => app.id === entry.appId);
    if (!app || entry.href === app.path || entry.href.includes("view=shelf")) continue;
    const key = workspaceIdentity(entry.appId, entry.href);
    if (!saved && !resources.has(key) && ["reader", "knowledge", "diagram"].includes(entry.appId))
      continue;
    const href = resources.get(key)?.route ?? entry.href;
    const visitedAt = saved
      ? entry.visitedAt
      : Math.max(rows.get(key)?.visitedAt ?? 0, entry.visitedAt);
    rows.set(key, { ...entry, href, visitedAt });
  }
  return Array.from(rows.values())
    .sort((a, b) => b.visitedAt - a.visitedAt)
    .slice(0, saved ? 100 : 10)
    .flatMap((entry) => {
      const app = MANIFESTS.find((app) => app.id === entry.appId);
      if (!app) return [];
      const document =
        resources.get(workspaceIdentity(entry.appId, entry.href)) ??
        recentWorkspaceDocument(entry, app, documents);
      return [{ entry, app, document }];
    });
}
