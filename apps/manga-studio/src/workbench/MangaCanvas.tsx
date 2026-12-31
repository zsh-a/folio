import { ChoiceSelect, Button } from "@folio/react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useState, type CSSProperties } from "react";
import type { MangaState, OutputMode } from "../project/model";
import { manga } from "../project/store";
import { regionFontSize, regionName } from "./mangaPresentation";

export function MangaCanvas({ state }: { readonly state: MangaState }) {
  const [zoom, setZoom] = useState(1);

  return (
    <main className="manga-main">
      <div className="manga-main-toolbar">
        <div className="manga-view-tabs" role="tablist" aria-label="页面预览模式">
          {(
            [
              ["translated", "译文"],
              ["clean", "清除文字"],
              ["original", "原图"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={state.outputMode === mode}
              className={
                state.outputMode === mode
                  ? "manga-view-tab manga-view-tab-active"
                  : "manga-view-tab"
              }
              onClick={() => manga.setOutputMode(mode as OutputMode)}
            >
              {label}
            </button>
          ))}
        </div>
        <ChoiceSelect
          className="manga-view-select"
          label="漫画视图"
          value={state.outputMode}
          onValueChange={(next) => manga.setOutputMode(next)}
          options={[
            { value: "translated", label: "译文" },
            { value: "clean", label: "清除文字" },
            { value: "original", label: "原图" },
          ]}
        />
        <div className="manga-canvas-tools">
          <Button
            type="button"
            variant="ghost"
            iconOnly
            aria-label="缩小页面"
            onClick={() => setZoom((value) => Math.max(0.5, Number((value - 0.1).toFixed(1))))}
          >
            <Minus className="size-4" />
          </Button>
          <span className="manga-zoom-value">{Math.round(zoom * 100)}%</span>
          <Button
            type="button"
            variant="ghost"
            iconOnly
            aria-label="放大页面"
            onClick={() => setZoom((value) => Math.min(3, Number((value + 0.1).toFixed(1))))}
          >
            <Plus className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            iconOnly
            aria-label="重置缩放"
            onClick={() => setZoom(1)}
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="manga-canvas-area">
        <div className="manga-canvas-scroll">
          <div
            className="manga-page-stage"
            style={
              {
                "--page-ratio": state.source.width / state.source.height,
                "--page-zoom": zoom,
              } as CSSProperties
            }
          >
            <div className="manga-page-art">
              <img src={state.source.objectUrl} alt="正在翻译的漫画页面" draggable={false} />
              {state.outputMode !== "original" &&
                state.regions.map((region) => (
                  <button
                    type="button"
                    key={region.id}
                    className={`manga-region manga-region-${state.outputMode} ${
                      region.id === state.activeRegionId ? "manga-region-active" : ""
                    }`}
                    style={{
                      left: `${region.x}%`,
                      top: `${region.y}%`,
                      width: `${region.width}%`,
                      height: `${region.height}%`,
                      transform: `rotate(${region.rotation}deg)`,
                    }}
                    onClick={() => manga.setActiveRegion(region.id)}
                    aria-label={`${regionName(region.label)}，${region.translatedText}`}
                  >
                    <span className="manga-region-tag">{regionName(region.label)}</span>
                    {state.outputMode === "translated" && (
                      <span
                        className="manga-region-copy"
                        style={{
                          fontSize: `${(regionFontSize(region, state.source, state.settings) / state.source.width) * 100}cqw`,
                        }}
                      >
                        {region.translatedText}
                      </span>
                    )}
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
