import { localStore } from "@folio/browser-storage";
import type { MarketWatchlistGroup, MarketWatchlistState } from "@folio/market-data";

const WATCHLIST_KEY = "folio.market-atlas.watchlist.v2";
const LEGACY_WATCHLIST_KEY = "bcr.market-atlas.watchlist.v1";
const DEFAULT_WATCHLIST = ["CN:SSE:000300", "HK:HKEX:HSI", "US:INDEX:INX"];

const DEFAULT_WATCHLIST_GROUPS: ReadonlyArray<MarketWatchlistGroup> = [
  {
    id: "core",
    name: "核心资产",
    instrumentIds: DEFAULT_WATCHLIST,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: "macro",
    name: "宏观观察",
    instrumentIds: ["CN:SSE:000001", "US:INDEX:DJI", "GLOBAL:FUTURE:GC00Y"],
    createdAt: 0,
    updatedAt: 0,
  },
];

export const FALLBACK_WATCHLIST_GROUP = DEFAULT_WATCHLIST_GROUPS[0] as MarketWatchlistGroup;

function validWatchlistState(value: unknown): value is MarketWatchlistState {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<MarketWatchlistState>;
  return (
    candidate.version === 1 &&
    typeof candidate.activeGroupId === "string" &&
    Array.isArray(candidate.groups) &&
    candidate.groups.length > 0 &&
    candidate.groups.every(
      (group) =>
        typeof group === "object" &&
        group !== null &&
        typeof group.id === "string" &&
        typeof group.name === "string" &&
        Array.isArray(group.instrumentIds) &&
        group.instrumentIds.every((id: unknown) => typeof id === "string"),
    )
  );
}

function defaultWatchlists(now: number): MarketWatchlistState {
  return {
    version: 1,
    activeGroupId: "core",
    groups: DEFAULT_WATCHLIST_GROUPS.map((group) => ({ ...group, createdAt: now, updatedAt: now })),
  };
}

interface InitialWatchlists {
  state: MarketWatchlistState;
  migratedFrom?: string;
}

export function initialWatchlists(): InitialWatchlists {
  const fallback = defaultWatchlists(Date.now());
  try {
    const saved = localStore.getItem(WATCHLIST_KEY);
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (!validWatchlistState(parsed)) return { state: fallback };
      const activeGroupId = parsed.groups.some((group) => group.id === parsed.activeGroupId)
        ? parsed.activeGroupId
        : parsed.groups[0]!.id;
      return { state: { ...parsed, activeGroupId } };
    }
    const legacy = localStore.getItem(LEGACY_WATCHLIST_KEY);
    if (legacy !== null) {
      const ids: unknown = JSON.parse(legacy);
      if (Array.isArray(ids) && ids.every((id) => typeof id === "string")) {
        return {
          migratedFrom: legacy,
          state: {
            ...fallback,
            groups: fallback.groups.map((group) =>
              group.id === "core" ? { ...group, instrumentIds: ids } : group,
            ),
          },
        };
      }
    }
  } catch {
    // Keep unreadable data intact until there is an explicit edit.
  }
  return { state: fallback };
}

export function persistWatchlists(watchlists: MarketWatchlistState, initial: InitialWatchlists) {
  const migrating = watchlists === initial.state;
  if (migrating && initial.migratedFrom === undefined) return;
  try {
    if (
      migrating &&
      (localStore.getItem(WATCHLIST_KEY) !== null ||
        localStore.getItem(LEGACY_WATCHLIST_KEY) !== initial.migratedFrom)
    )
      return;
    const raw = JSON.stringify(watchlists);
    localStore.setItem(WATCHLIST_KEY, raw);
    if (
      migrating &&
      localStore.getItem(WATCHLIST_KEY) === raw &&
      localStore.getItem(LEGACY_WATCHLIST_KEY) === initial.migratedFrom
    ) {
      localStore.removeItem(LEGACY_WATCHLIST_KEY);
    }
  } catch {
    // Watchlist remains available for this session when persistent storage is blocked.
  }
}
