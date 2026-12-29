import type { MarketWatchlistGroup } from "@folio/market-data";
import { useCallback, useEffect, useState } from "react";
import { FALLBACK_WATCHLIST_GROUP, initialWatchlists, persistWatchlists } from "./storage";

export function useMarketWatchlists() {
  const [initial] = useState(initialWatchlists);
  const [watchlists, setWatchlists] = useState(initial.state);
  const [storageError, setStorageError] = useState(false);
  const activeGroup =
    watchlists.groups.find((group) => group.id === watchlists.activeGroupId) ??
    watchlists.groups[0] ??
    FALLBACK_WATCHLIST_GROUP;
  const save = useCallback(
    () => setStorageError(persistWatchlists(watchlists, initial) === false),
    [watchlists, initial],
  );
  useEffect(save, [save]);

  const updateGroup = (
    id: string,
    change: Partial<Pick<MarketWatchlistGroup, "instrumentIds" | "name">>,
  ) => {
    setWatchlists((state) => ({
      ...state,
      groups: state.groups.map((group) =>
        group.id === id ? { ...group, ...change, updatedAt: Date.now() } : group,
      ),
    }));
  };
  const toggleWatch = (instrumentId: string, group = activeGroup): void => {
    const ids = group.instrumentIds;
    updateGroup(group.id, {
      instrumentIds: ids.includes(instrumentId)
        ? ids.filter((id) => id !== instrumentId)
        : [...ids, instrumentId],
    });
  };
  const selectGroup = (id: string): void => {
    setWatchlists((state) =>
      state.groups.some((group) => group.id === id) ? { ...state, activeGroupId: id } : state,
    );
  };
  const createGroup = (name: string) => {
    const now = Date.now();
    const group: MarketWatchlistGroup = {
      id: crypto.randomUUID(),
      name,
      instrumentIds: [],
      createdAt: now,
      updatedAt: now,
    };
    setWatchlists((state) => ({
      ...state,
      activeGroupId: group.id,
      groups: [...state.groups, group],
    }));
  };
  const deleteGroup = (id: string) => {
    setWatchlists((state) => {
      const groups = state.groups.filter((g) => g.id !== id);
      if (!groups.length) return state;
      return {
        ...state,
        groups,
        activeGroupId: state.activeGroupId === id ? groups[0]!.id : state.activeGroupId,
      };
    });
  };
  const moveWatch = (from: string, to: string) => {
    const ids = [...activeGroup.instrumentIds];
    const i = ids.indexOf(from),
      j = ids.indexOf(to);
    if (i < 0 || j < 0 || i === j) return;
    ids.splice(i, 1);
    ids.splice(j, 0, from);
    updateGroup(activeGroup.id, { instrumentIds: ids });
  };
  return {
    moveWatch,
    watchlists,
    activeGroup,
    storageError,
    save,
    toggleWatch,
    selectGroup,
    createGroup,
    deleteGroup,
    renameGroup: (id: string, name: string) => updateGroup(id, { name }),
  } as const;
}

export type WatchModel = ReturnType<typeof useMarketWatchlists>;
