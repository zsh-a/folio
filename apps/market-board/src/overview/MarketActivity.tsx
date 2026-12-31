import { lazy, Suspense, useState } from "react";
import { Button, ResourceViews, Skeleton } from "@folio/react";
import { ArrowUpRight } from "lucide-react";
import type {
  MarketLandscapeSnapshot,
  MarketSectorPulse,
  MarketInstrument,
  MarketRankingItem,
} from "@folio/market-data";
import { SectorMap } from "../sectors/SectorMap";
import { RankingList } from "./RankingList";
import { DataStamp } from "../components/DataStamp";
import { BreadthSummary } from "./BreadthSummary";

const Pulse = lazy(() => import("./EconomicPulse"));
export function MarketActivity({
  snapshot,
  onOpen,
  onSector,
  onSectors,
  onMacro,
  withPulse,
}: {
  snapshot: MarketLandscapeSnapshot;
  onOpen: (instrument: MarketInstrument, ranking?: MarketRankingItem) => void;
  onSector: (sector: MarketSectorPulse) => void;
  onSectors: () => void;
  onMacro: () => void;
  withPulse: boolean;
}) {
  const [view, setView] = useState("sectors");
  return (
    <section className="ma-activity">
      <BreadthSummary snapshot={snapshot} />
      <div className="ma-activity-heading ma-between">
        <ResourceViews
          label="市场速览"
          views={[
            { id: "sectors", label: "行业动向" },
            { id: "ranking", label: "市场排行" },
            ...(withPulse ? [{ id: "pulse", label: "经济脉搏" }] : []),
          ]}
          value={view}
          onValueChange={setView}
        />
        {view === "sectors" && (
          <Button variant="ghost" size="sm" onClick={onSectors}>
            全部行业
            <ArrowUpRight size={15} />
          </Button>
        )}
      </div>
      {view === "sectors" ? (
        <>
          <SectorMap compactView sectors={snapshot.sectors.slice(0, 12)} onSelect={onSector} />
          <DataStamp
            source={snapshot.provider}
            quality={snapshot.quality}
            at={snapshot.receivedAt}
          />
        </>
      ) : view === "ranking" ? (
        <RankingList snapshot={snapshot} onOpen={onOpen} />
      ) : (
        <Suspense fallback={<Skeleton className="ma-skeleton-panel" />}>
          <Pulse onOpen={onMacro} />
        </Suspense>
      )}
    </section>
  );
}
