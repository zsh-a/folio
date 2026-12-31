import { Button } from "@folio/react";
import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import type { MangaState, TextRegion } from "../project/model";
import { manga } from "../project/store";
import { needsReview } from "./mangaPresentation";
import { RegionInspector } from "./RegionInspector";

/** The page's text in reading order. The selected entry opens in place for editing. */
export function MangaRegionPanel({
  state,
  onAddRegion,
  onAddTerm,
}: {
  readonly state: MangaState;
  readonly onAddRegion: () => void;
  readonly onAddTerm: (region: TextRegion) => void;
}) {
  const activeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [state.activeRegionId]);

  return (
    <section className="manga-sidebar-section manga-region-section">
      <div className="manga-section-heading">
        <h2>
          文字 <span className="manga-count">{state.regions.length}</span>
        </h2>
        <Button type="button" variant="ghost" size="sm" onClick={onAddRegion}>
          <Plus className="size-3.5" /> 添加区域
        </Button>
      </div>
      {state.regions.length === 0 ? (
        <p className="manga-empty">翻译当前页后，识别出的文字会列在这里。也可以手动添加区域。</p>
      ) : (
        <div className="manga-region-list">
          {state.regions.map((region) => {
            const active = region.id === state.activeRegionId;
            return (
              <div
                key={region.id}
                ref={active ? activeRef : undefined}
                className={`manga-region-item ${active ? "manga-region-item-active" : ""}`}
              >
                <button
                  type="button"
                  className="manga-region-row"
                  aria-expanded={active}
                  onClick={() => manga.setActiveRegion(region.id)}
                >
                  <span className="manga-region-index">
                    {region.label.replace(/^(?:BUBBLE|REVIEW) /u, "")}
                  </span>
                  <span className="manga-region-row-copy">
                    <strong>{region.translatedText || region.sourceText}</strong>
                    {!active && <small>{region.sourceText}</small>}
                  </span>
                  {needsReview(region) && <span className="manga-review-flag">需核对</span>}
                </button>
                {active && (
                  <RegionInspector
                    region={region}
                    glossary={state.glossary}
                    onAddTerm={() => onAddTerm(region)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
