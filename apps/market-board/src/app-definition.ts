import type { AppDefinition } from "@folio/shell-contract";

/** Pure application identity, shared by routes and installation/build metadata. */
export const definition = {
  id: "markets",
  title: "Market",
  displayTitle: "市场",
  path: "/markets",
  description: "查看自选走势、行业和全球经济指标",
  section: "research",
  installation: {
    name: "Folio Market Atlas",
    shortName: "市场",
    entry: "../market-board/src/App.tsx",
    boot: "independent",
  },
} as const satisfies AppDefinition;
