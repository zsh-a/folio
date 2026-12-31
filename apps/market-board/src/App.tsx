import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  Button,
  EmptyState,
  Skeleton,
  Spinner,
  useAdaptiveLayout,
  useLocationSearch,
  useNavigation,
  useRuntimeActivity,
} from "@folio/react";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import type { MarketInstrument, MarketRankingItem, MarketSectorPulse } from "@folio/market-data";
import { ChevronRight, CloudOff } from "lucide-react";
import { Focus } from "./overview/Focus";
import { createDemoSnapshot, createDemoMarketLandscape } from "@folio/market-data";
import { useFeed } from "./data/useFeed";
import { atlasService, landscapeService } from "./data/marketServices";
import { SourceSettings } from "./components/SourceSettings";
import { MarketHeader, DemoSwitch, marketViews, type MarketView } from "./MarketHeader";
import { MarketActivity } from "./overview/MarketActivity";
import { SectorDetail } from "./sectors/SectorDetail";
import { SectorView } from "./sectors/SectorView";
import { WatchView } from "./watchlists/WatchView";
import { StockDetail } from "./instrument/StockDetail";
import { useMarketDiscovery } from "./search/useMarketDiscovery";
import { useMarketWatchlists } from "./watchlists/useMarketWatchlists";
import "./styles.css";

const MacroView = lazy(() => import("./macro/MacroWorkspace"));
const Pulse = lazy(() => import("./overview/EconomicPulse"));
const Rotation = lazy(() => import("./sectors/Rotation"));
const empty = [] as const;

/** The outline of the overview, so quotes land where the eye already is. */
function OverviewSkeleton() {
  return (
    <div className="ma-desk ma-overview-skeleton" aria-hidden="true">
      <div>
        <Skeleton className="ma-skeleton-title" />
        <Skeleton className="ma-skeleton-price" />
        <Skeleton className="ma-skeleton-chart" />
      </div>
      <div className="ma-skeleton-list">
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} />
        ))}
      </div>
    </div>
  );
}
export function App() {
  const [demo, setDemo] = useState(false);
  return <Workspace key={String(demo)} demo={demo} onDemo={() => setDemo(!demo)} />;
}
function Workspace({ demo, onDemo }: { demo: boolean; onDemo: () => void }) {
  const active = useRuntimeActivity();
  const navigation = useNavigation(),
    params = new URLSearchParams(useLocationSearch());
  const view: MarketView = marketViews.find((v) => v.id === params.get("view"))?.id ?? "overview";
  const compact = useAdaptiveLayout() === "compact";
  const layer = view === "sectors" ? (params.get("layer") ?? "map") : "map";
  const needAtlas = view === "overview" || view === "watchlist";
  const needLand = view === "overview" || (view === "sectors" && layer !== "rotation");
  const atlas = useFeed(atlasService, needAtlas && !demo, 60000);
  const land = useFeed(landscapeService, needLand && !demo, 120000);
  const samples = useMemo(
    () => (demo ? { atlas: createDemoSnapshot(), land: createDemoMarketLandscape() } : null),
    [demo],
  );
  const snapshot = samples?.atlas ?? atlas.snapshot;
  const landscape = samples?.land ?? land.snapshot;
  const refreshing = atlas.refreshing || land.refreshing;
  const missing = [
    needAtlas && !snapshot ? "资产行情" : "",
    needLand && !landscape ? "行业数据" : "",
  ]
    .filter(Boolean)
    .join("、");
  const refresh = () => Promise.all([atlas.refresh(), land.refresh()]);
  const discovery = useMarketDiscovery(
    snapshot?.quotes ?? empty,
    snapshot?.futures ?? empty,
    active && view !== "macro",
    demo,
  );
  const {
    allQuotes,
    region,
    searchingQuote,
    quoteError,
    searchRef,
    setRegion,
    setSearchOpen,
    selectSearchResult,
  } = discovery;
  const lists = useMarketWatchlists();
  const [sector, setSector] = useState<MarketSectorPulse | null>(null),
    [sourceOpen, setSourceOpen] = useState(false);
  useEffect(() => {
    if (!active) {
      setSector(null);
      setSourceOpen(false);
    }
  }, [active]);
  const stockId = view === "macro" ? null : params.get("instrument"),
    stockOpen = stockId !== null;
  const stockQuote = allQuotes.find((q) => q.instrument.id === stockId);

  const openInstrument = async (instrument: MarketInstrument, ranking?: MarketRankingItem) => {
    setSector(null);
    const current = new URLSearchParams(params);
    current.set("instrument", instrument.id);
    navigation.navigate("/markets?" + current.toString());
    const existing = allQuotes.find((q) => q.instrument.id === instrument.id);
    if (existing) {
      setSearchOpen(false);
      discovery.setQuoteError(null);
      return;
    }
    const fallback =
      ranking && landscape
        ? {
            instrument,
            price: ranking.price,
            change: 0,
            changePercent: ranking.changePercent,
            previousClose: null,
            high: null,
            low: null,
            volume: null,
            amount: ranking.amount,
            receivedAt: landscape.receivedAt,
            sourceTimestamp: null,
            quality: landscape.quality === "partial" ? ("delayed" as const) : landscape.quality,
            source: landscape.provider,
            sparkline: [],
          }
        : undefined;
    await selectSearchResult({ instrument, providerType: "stock" }, fallback);
  };
  const closeStock = () => {
    const current = new URLSearchParams(params);
    current.delete("instrument");
    navigation.navigate("/markets?" + current.toString(), true);
  };
  const moveView = (next: MarketView, sub = "") => {
    setSector(null);
    setSearchOpen(false);
    navigation.navigate(`/markets?view=${next}${sub}`);
  };

  const switchMode = () => {
    if (stockOpen) closeStock();
    onDemo();
  };
  const demoAction = demo && <DemoSwitch onSwitch={switchMode} />;
  const marketActivity = view === "overview" && landscape && (
    <MarketActivity
      snapshot={landscape}
      onOpen={openInstrument}
      onSector={setSector}
      onSectors={() => moveView("sectors")}
      onMacro={() => moveView("macro")}
      withPulse={!!snapshot}
    />
  );
  const detailPage = compact && stockOpen;
  const searchMarket = () => {
    setSearchOpen(true);
    searchRef.current?.focus();
  };
  const refreshMarket = !demo && (needAtlas || needLand) ? () => void refresh() : null;
  return (
    <div className="market-atlas" data-view={view} data-detail={detailPage ? "" : undefined}>
      <MarketHeader
        view={view}
        onView={moveView}
        hide={detailPage}
        discovery={discovery}
        onOpen={openInstrument}
        onSector={setSector}
        sectors={landscape?.sectors ?? empty}
        onSource={() => setSourceOpen(true)}
        onRefresh={refreshMarket}
        refreshing={refreshing}
        demoAction={demoAction}
        demo={demo}
      />
      <main
        key={view + layer}
        inert={detailPage}
        className={`ma-content${view === "macro" ? " ma-content-macro" : ""}`}
      >
        {lists.storageError && view !== "macro" && (
          <p role="alert" className="ma-error">
            自选更改仅在当前页面有效，未写入本机。
            <Button size="sm" onClick={lists.save}>
              重试保存
            </Button>
          </p>
        )}
        {view === "macro" && (
          <Suspense
            fallback={
              <p className="ma-operation" role="status">
                <Spinner size="sm" />
                正在加载全球宏观数据…
              </p>
            }
          >
            <MacroView />
          </Suspense>
        )}
        {!demo && missing && (
          <div className="ma-notice" role="status">
            {refreshing ? (
              <>
                <Spinner size="sm" />
                正在获取{missing}…
              </>
            ) : (
              <>
                <CloudOff size={16} aria-hidden="true" />
                <span>{missing}暂不可用</span>
              </>
            )}
            <Button size="sm" variant="primary" onClick={switchMode}>
              查看演示
              <ChevronRight size={14} />
            </Button>
          </div>
        )}
        {view === "sectors" && (
          <nav className="ma-tabs ma-subnav" aria-label="行业分析">
            {(
              [
                ["map", "行业全景"],
                ["flow", "资金流向"],
                ["rotation", "行业轮动"],
              ] as const
            ).map(([id, title]) => (
              <Button
                variant="ghost"
                key={id}
                aria-pressed={layer === id}
                onClick={() => moveView("sectors", id === "map" ? "" : "&layer=" + id)}
              >
                {title}
              </Button>
            ))}
          </nav>
        )}
        {view === "overview" && snapshot && (
          <Focus
            quotes={allQuotes}
            lists={lists}
            onSearch={searchMarket}
            openGroup={() => moveView("watchlist")}
            region={region}
            setRegion={setRegion}
            open={openInstrument}
          >
            {marketActivity}
          </Focus>
        )}
        {view === "sectors" && needLand && !landscape && refreshing && (
          <Skeleton className="ma-skeleton-panel" />
        )}
        {view === "sectors" && needLand && !landscape && !refreshing && (
          <EmptyState title="尚未取得行业快照" description="请刷新行情后重试。" />
        )}
        {view === "overview" &&
          !snapshot &&
          !atlas.error && (
            // The notice above already says what is on its way; this keeps its place.
            <OverviewSkeleton />
          )}
        {view === "overview" && !snapshot && atlas.error && (
          <Suspense fallback={<Skeleton className="ma-skeleton-panel" />}>
            <Pulse onOpen={() => moveView("macro")} />
          </Suspense>
        )}
        {view === "overview" && !snapshot && marketActivity}
        {view === "sectors" && layer === "rotation" && (
          <Suspense fallback={<Skeleton className="ma-skeleton-panel" />}>
            <Rotation demo={demo} />
          </Suspense>
        )}
        {view === "sectors" && layer !== "rotation" && landscape && (
          <SectorView
            flow={layer === "flow"}
            snapshot={landscape}
            onSelect={setSector}
            onRefresh={demo ? null : () => void refresh()}
          />
        )}
        {view === "watchlist" && (
          <WatchView
            demoAction={demoAction}
            onSource={() => setSourceOpen(true)}
            onRefresh={demo ? null : () => void refresh()}
            refreshing={refreshing}
            model={lists}
            allQuotes={allQuotes}
            snapshot={snapshot}
            openInstrument={openInstrument}
            onSearch={searchMarket}
          />
        )}
      </main>
      <SectorDetail
        demo={demo}
        sector={active ? sector : null}
        onClose={() => setSector(null)}
        onOpen={(instrument, ranking) => void openInstrument(instrument, ranking)}
      />
      <StockDetail
        key={stockId}
        open={active && stockOpen}
        quote={stockQuote}
        loading={searchingQuote !== null || (!demo && !stockQuote && !quoteError)}
        error={stockQuote ? null : demo ? "此证券不在演示行情中" : quoteError}
        onClose={closeStock}
        model={lists}
        onSearch={() => {
          closeStock();
          requestAnimationFrame(searchMarket);
        }}
      />
      <SourceSettings
        open={active && sourceOpen}
        onClose={() => setSourceOpen(false)}
        demo={demo}
        onSwitch={switchMode}
        snapshot={snapshot}
        landscape={landscape}
        onRefresh={compact ? refreshMarket : null}
        refreshing={refreshing}
        atlasError={atlas.error}
        landError={land.error}
      />
    </div>
  );
}
