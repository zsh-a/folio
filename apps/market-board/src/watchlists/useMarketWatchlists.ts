import type { MarketWatchlistGroup } from "@folio/market-data";
import { useEffect, useState } from "react";
import { FALLBACK_WATCHLIST_GROUP, initialWatchlists, persistWatchlists } from "./storage";

export function useMarketWatchlists() {
  const [initial] = useState(initialWatchlists);
  const [watchlists, setWatchlists] = useState(initial.state);
  const [newGroupName, setNewGroupName] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);
  const activeGroup =
    watchlists.groups.find((group) => group.id === watchlists.activeGroupId) ??
    watchlists.groups[0] ??
    FALLBACK_WATCHLIST_GROUP;

  useEffect(() => persistWatchlists(watchlists, initial), [watchlists, initial]);

  const toggleWatch = (instrumentId: string): void => {
    setWatchlists((state) => ({
      ...state,
      groups: state.groups.map((group) =>
        group.id !== state.activeGroupId
          ? group
          : {
              ...group,
              instrumentIds: group.instrumentIds.includes(instrumentId)
                ? group.instrumentIds.filter((item) => item !== instrumentId)
                : [...group.instrumentIds, instrumentId],
              updatedAt: Date.now(),
            },
      ),
    }));
  };

  const selectGroup = (id: string): void => {
    setWatchlists((state) =>
      state.groups.some((group) => group.id === id) ? { ...state, activeGroupId: id } : state,
    );
  };

  const createGroup = (): void => {
    const name = newGroupName.trim();
    if (name.length === 0) return;
    const baseId = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    setWatchlists((state) => {
      const now = Date.now();
      const group: MarketWatchlistGroup = {
        id: `${baseId || "group"}-${now.toString(36)}`,
        name,
        instrumentIds: [],
        createdAt: now,
        updatedAt: now,
      };
      return { ...state, activeGroupId: group.id, groups: [...state.groups, group] };
    });
    setNewGroupName("");
    setCreatingGroup(false);
  };

  const moveWatch = (from: string, to: string) => {
    const ids = [...activeGroup.instrumentIds];
    const i = ids.indexOf(from),
      j = ids.indexOf(to);
    if (i < 0 || j < 0 || i === j) return;
    ids.splice(i, 1);
    ids.splice(j, 0, from);
    setWatchlists({
      ...watchlists,
      groups: watchlists.groups.map((g) =>
        g === activeGroup ? { ...g, instrumentIds: ids, updatedAt: Date.now() } : g,
      ),
    });
  };
  return {
    moveWatch,
    watchlists,
    activeGroup,
    newGroupName,
    creatingGroup,
    setNewGroupName,
    setCreatingGroup,
    toggleWatch,
    selectGroup,
    createGroup,
  } as const;
}
