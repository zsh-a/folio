import type { SearchDocument } from "@folio/core";
import type { AppDefinition } from "@folio/shell-contract";

export const RECENT_WORKSPACES_KEY = "folio:recent-workspaces:v1";

export interface RecentWorkspace {
  readonly appId: string;
  readonly href: string;
  readonly visitedAt: number;
}

const identityParams: Record<string, string> = {
  reader: "book",
  knowledge: "note",
  diagram: "diagram",
  studio: "file",
  documents: "job",
  media: "source",
  markets: "instrument",
};

export function workspaceIdentity(appId: string, href: string) {
  const key = identityParams[appId];
  const value = key && new URL(href, "https://workspace.invalid").searchParams.get(key);
  return value ? `${appId}:${value}` : appId;
}

/** Only canonical, registered local routes may be restored from browser storage. */
export function readRecentWorkspaces(
  raw: string | null,
  apps: readonly AppDefinition[],
  limit = 5,
): readonly RecentWorkspace[] {
  try {
    const values: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(values)) return [];
    const seen = new Set<string>();
    return values
      .filter((value): value is RecentWorkspace => {
        if (!value || typeof value !== "object") return false;
        const { appId, href, visitedAt } = value;
        const app = apps.find((item) => item.id === appId);
        if (
          !app ||
          typeof href !== "string" ||
          !Number.isFinite(visitedAt) ||
          visitedAt <= 0 ||
          !Number.isFinite(new Date(visitedAt).getTime())
        )
          return false;
        let url: URL;
        try {
          url = new URL(href, "https://workspace.invalid");
        } catch {
          return false;
        }
        if (
          !href.startsWith("/") ||
          url.origin !== "https://workspace.invalid" ||
          url.searchParams.has("action") ||
          (url.pathname !== app.path && !url.pathname.startsWith(`${app.path}/`)) ||
          seen.has(workspaceIdentity(appId, href))
        )
          return false;
        seen.add(workspaceIdentity(appId, href));
        return true;
      })
      .sort((a, b) => b.visitedAt - a.visitedAt)
      .slice(0, limit);
  } catch {
    return [];
  }
}

/** Switching apps resumes a resource, never a transient creation or settings action. */
export function workspaceTarget(app: AppDefinition, recent: readonly RecentWorkspace[]) {
  return recent.find((entry) => entry.appId === app.id)?.href ?? app.path;
}

export function rememberWorkspace(
  previous: readonly RecentWorkspace[],
  entry: RecentWorkspace,
): readonly RecentWorkspace[] {
  const id = workspaceIdentity(entry.appId, entry.href);
  return [
    entry,
    ...previous.filter((item) => {
      if (item.appId !== entry.appId) return true;
      const previousId = workspaceIdentity(item.appId, item.href);
      return previousId !== item.appId && previousId !== id;
    }),
  ].slice(0, 5);
}

/** Every section of a book shares its identity; resuming names the book, not a passage. */
function resource(matches: readonly SearchDocument[]) {
  return matches.find((item) => item.kind !== "reader-section") ?? matches[0];
}

export function recentWorkspaceDocument(
  entry: RecentWorkspace,
  app: AppDefinition,
  documents: readonly SearchDocument[],
): SearchDocument {
  const id = workspaceIdentity(entry.appId, entry.href);
  const document =
    documents.find(
      (item) => item.kind !== "app" && item.kind !== "reader-section" && item.route === entry.href,
    ) ??
    (id !== entry.appId
      ? resource(
          documents.filter(
            (item) =>
              item.route?.startsWith(app.path + "?") &&
              workspaceIdentity(entry.appId, item.route) === id,
          ),
        )
      : undefined);
  return {
    id: `recent:${id}`,
    source: "workspace",
    kind: "app",
    title: document?.title ?? app.displayTitle ?? app.title,
    subtitle: document ? (app.displayTitle ?? app.title) : "返回上次访问的位置",
    route: entry.href,
    updatedAt: entry.visitedAt,
  };
}
