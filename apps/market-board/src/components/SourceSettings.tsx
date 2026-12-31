import { localStore } from "@folio/browser-storage";
import type { MarketAtlasSnapshot, MarketLandscapeSnapshot } from "@folio/market-data";
import { Button, AdaptiveOverlay, useRuntimeActivity } from "@folio/react";
import { useEffect, useState } from "react";
import { Session } from "../overview/Session";
import { DataStamp } from "./DataStamp";
const colorKey = "folio.market.red";
/** Mainland convention: red rises. An explicit earlier choice always wins. */
function initialColor() {
  try {
    return localStore.getItem(colorKey) !== "false";
  } catch {
    return true;
  }
}
export function SourceSettings({
  open,
  onClose,
  demo,
  onSwitch,
  onRefresh,
  refreshing,
  snapshot,
  landscape,
  atlasError,
  landError,
}: {
  open: boolean;
  onClose: () => void;
  demo: boolean;
  onSwitch: () => void;
  onRefresh: (() => void) | null;
  refreshing: boolean;
  snapshot: MarketAtlasSnapshot | null;
  landscape: MarketLandscapeSnapshot | null;
  atlasError: string;
  landError: string;
}) {
  const active = useRuntimeActivity();
  const [red, setRed] = useState(initialColor);
  useEffect(() => {
    if (!active) return;
    // Drawers are portalled outside the workspace.
    const root = document.documentElement;
    root.dataset.marketRise = red ? "red" : "green";
    return () => {
      delete root.dataset.marketRise;
    };
  }, [red, active]);
  function choose(value: boolean) {
    setRed(value);
    try {
      localStore.setItem(colorKey, String(value));
    } catch {
      /* Session only. */
    }
  }
  return (
    <AdaptiveOverlay open={open} onClose={onClose} title="行情设置" className="ma-source-dialog">
      <div className="ma-color-choice" role="group" aria-label="涨跌颜色">
        <span>涨跌颜色</span>
        <Button variant="ghost" size="sm" aria-pressed={red} onClick={() => choose(true)}>
          红涨绿跌
        </Button>
        <Button variant="ghost" size="sm" aria-pressed={!red} onClick={() => choose(false)}>
          绿涨红跌
        </Button>
      </div>
      <div className="ma-tabs">
        {onRefresh && (
          <Button onClick={onRefresh} disabled={refreshing}>
            {refreshing ? "正在刷新…" : "刷新行情"}
          </Button>
        )}
        <Button onClick={onSwitch}>{demo ? "退出演示" : "查看演示"}</Button>
      </div>
      {snapshot && (
        <div className="ma-sessions">
          {snapshot.sessions.map((session, index) => (
            <Session key={session.city} session={session} index={index + 1} />
          ))}
        </div>
      )}
      {(
        [
          ["主要资产行情", snapshot, atlasError],
          ["行业与市场分布", landscape, landError],
        ] as const
      ).map(([title, data, error]) => (
        <section key={title}>
          <h3>{title}</h3>
          {data ? (
            <>
              <DataStamp source={data.provider} quality={data.quality} at={data.receivedAt} />
              {data.errors.map((issue, i) => (
                <p className="ma-caption" key={i}>
                  {issue}
                </p>
              ))}
            </>
          ) : (
            <p className="ma-caption">{error || "尚未获取"}</p>
          )}
        </section>
      ))}
      <p className="ma-caption">各模块分别标注来源与数据时间。</p>
    </AdaptiveOverlay>
  );
}
