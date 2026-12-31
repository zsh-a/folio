import { Input, ChoiceSelect, Button } from "@folio/react";
import { Plus, X } from "lucide-react";
import { ModelCacheSummary, ModelStatusNote } from "./ModelStatus";
import { modelKeyForExecution, type MangaModelRecord } from "../models/model-registry";
import { useEffect, useRef } from "react";
import type { MangaModelCacheInfo } from "../models/model-cache";
import { OCR_MODEL_MANIFESTS, TRANSLATION_MODEL_MANIFESTS } from "../models/catalog";
import {
  type MangaAdapterExecution,
  type MangaCleanModelManifest,
  type MangaOcrAdapterResolution,
  type MangaState,
  type MangaTranslationAdapterResolution,
} from "../project/model";
import { fallbackLabel } from "./mangaPresentation";
import { manga } from "../project/store";

interface MangaSettingsProps {
  readonly state: MangaState;
  readonly modelCacheInfo: MangaModelCacheInfo | null;
  readonly modelRecords: ReadonlyArray<MangaModelRecord>;
  readonly modelActionKey: string | null;
  readonly online: boolean;
  readonly translationResolution: MangaTranslationAdapterResolution;
  readonly ocrResolution: MangaOcrAdapterResolution;
  readonly cleanManifest: MangaCleanModelManifest | undefined;
  readonly cleanFallback: boolean;
  /** Opened from a bubble to add a term: start at the glossary instead of the top. */
  readonly focusGlossary: boolean;
  readonly glossarySource: string;
  readonly glossaryTarget: string;
  readonly onRefreshModelCache: () => void;
  readonly onClearModelCache: () => void;
  readonly onPreloadModel: (execution: MangaAdapterExecution) => void;
  readonly onGlossarySourceChange: (value: string) => void;
  readonly onGlossaryTargetChange: (value: string) => void;
  readonly onAddGlossary: () => void;
}

export function MangaSettings({
  state,
  modelCacheInfo,
  modelRecords,
  modelActionKey,
  online,
  translationResolution,
  ocrResolution,
  cleanManifest,
  cleanFallback,
  focusGlossary,
  glossarySource,
  glossaryTarget,
  onRefreshModelCache,
  onClearModelCache,
  onPreloadModel,
  onGlossarySourceChange,
  onGlossaryTargetChange,
  onAddGlossary,
}: MangaSettingsProps) {
  const modelRecordFor = (execution: MangaAdapterExecution): MangaModelRecord | undefined => {
    const key = modelKeyForExecution(execution);
    return key === undefined ? undefined : modelRecords.find((record) => record.key === key);
  };
  const translationModelRecord = modelRecordFor(translationResolution.execution);
  const ocrModelRecord = modelRecordFor(ocrResolution.execution);
  const translationModel = translationResolution.execution.model;
  const ocrManifest = ocrResolution.manifest;
  const ocrIsLocal = state.settings.ocrAdapter !== "review.manual";
  const ocrSupportsLanguage = ocrResolution.execution.fallbackReason !== "language-unsupported";

  const glossaryRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (focusGlossary) glossaryRef.current?.scrollIntoView({ block: "start" });
  }, [focusGlossary]);

  return (
    <div className="manga-settings">
      <section className="manga-config-section">
        <h3>语言与翻译</h3>
        <label className="manga-config-wide">
          <span>原文语言（译为简体中文）</span>
          <ChoiceSelect
            label="原文语言"
            value={state.settings.sourceLanguage}
            onValueChange={(next) => manga.setSettings({ sourceLanguage: next })}
            options={[
              { value: "ja", label: "日本語" },
              { value: "en", label: "English" },
              { value: "ko", label: "한국어" },
            ]}
          />
        </label>
        <label className="manga-config-wide">
          <span>翻译引擎</span>
          <ChoiceSelect
            label="翻译引擎"
            value={state.settings.engine}
            onValueChange={(next) => manga.setSettings({ engine: next })}
            options={TRANSLATION_MODEL_MANIFESTS.map(({ id, label }) => ({ value: id, label }))}
          />
        </label>
        {state.settings.engine === "local" && (
          <>
            <div className="manga-model-note">
              <strong>{translationModel ?? "未选择模型"}</strong>
              <small>{translationResolution.effectiveManifest.detail}</small>
            </div>
            <ModelStatusNote
              record={translationModelRecord}
              execution={translationResolution.execution}
              disabled={modelActionKey !== null}
              onPreload={() => onPreloadModel(translationResolution.execution)}
              onClear={onClearModelCache}
            />
            {translationResolution.execution.fallbackReason !== undefined && (
              <small className="manga-config-help manga-config-warning">
                {fallbackLabel(translationResolution.execution.fallbackReason)}
              </small>
            )}
            <label className="manga-config-wide">
              <span>翻译设备</span>
              <ChoiceSelect
                label="翻译设备"
                value={state.settings.translationDevice}
                onValueChange={(next) => manga.setSettings({ translationDevice: next })}
                options={[
                  { value: "auto", label: "自动" },
                  { value: "webgpu", label: "优先使用 GPU" },
                  { value: "wasm", label: "兼容模式" },
                ]}
              />
            </label>
          </>
        )}
      </section>

      <section className="manga-config-section">
        <h3>文字识别</h3>
        <label className="manga-config-wide">
          <span>识别方式</span>
          <ChoiceSelect
            label="识别方式"
            value={state.settings.ocrAdapter}
            onValueChange={(next) => {
              const ocrAdapter = next;
              const manifest = OCR_MODEL_MANIFESTS.find((candidate) => candidate.id === ocrAdapter);
              manga.setSettings({
                ocrAdapter,
                ...(manifest?.model === undefined ? {} : { ocrModel: manifest.model }),
              });
            }}
            options={OCR_MODEL_MANIFESTS.map(({ id, label }) => ({ value: id, label }))}
          />
        </label>
        {ocrIsLocal && (
          <>
            <label className="manga-config-wide">
              <span>识别模型</span>
              <Input
                aria-label="识别模型"
                value={state.settings.ocrModel}
                onChange={(event) => manga.setSettings({ ocrModel: event.target.value })}
                spellCheck={false}
                aria-describedby="manga-ocr-model-help"
              />
              <small id="manga-ocr-model-help" className="manga-config-help">
                {ocrManifest.detail}
              </small>
            </label>
            <ModelStatusNote
              record={ocrModelRecord}
              execution={ocrResolution.execution}
              disabled={modelActionKey !== null}
              onPreload={() => onPreloadModel(ocrResolution.execution)}
              onClear={onClearModelCache}
            />
            {!ocrSupportsLanguage && (
              <small className="manga-config-help manga-config-warning">
                该模型不支持当前原文语言，建议改用手动录入。
              </small>
            )}
            <label className="manga-config-wide">
              <span>识别设备</span>
              <ChoiceSelect
                label="识别设备"
                value={state.settings.ocrDevice}
                onValueChange={(next) => manga.setSettings({ ocrDevice: next })}
                options={[
                  { value: "auto", label: "自动" },
                  { value: "webgpu", label: "优先使用 GPU" },
                  { value: "wasm", label: "兼容模式" },
                ]}
              />
            </label>
          </>
        )}
      </section>

      <section className="manga-config-section">
        <h3>排版</h3>
        <div className="manga-config-grid">
          <label>
            <span>原文清理</span>
            <ChoiceSelect
              label="原文清理模式"
              value={state.settings.cleanMode}
              onValueChange={(next) => manga.setSettings({ cleanMode: next })}
              options={[
                { value: "fill", label: "填充背景" },
                { value: "inpaint", label: "智能补全（实验）" },
              ]}
            />
          </label>
          <label>
            <span className="manga-range-label">
              字号 <b>{state.settings.fontSize.toFixed(1)}×</b>
            </span>
            <input
              className="manga-range"
              type="range"
              min="0.7"
              max="1.4"
              step="0.1"
              value={state.settings.fontSize}
              aria-label="译文字号缩放"
              onChange={(event) => manga.setSettings({ fontSize: Number(event.target.value) })}
            />
          </label>
        </div>
        <small
          className={cleanFallback ? "manga-config-help manga-config-warning" : "manga-config-help"}
        >
          {cleanFallback
            ? `${cleanManifest?.detail ?? "智能补全尚未接入"} · 本次改用填充背景`
            : cleanManifest?.detail}
        </small>
      </section>

      <section className="manga-config-section" ref={glossaryRef}>
        <h3>
          术语表 <span className="manga-count">{state.glossary.length}</span>
        </h3>
        <p className="manga-config-help">人名、招式等固定译法，翻译时优先采用。</p>
        <div className="manga-glossary-form">
          <label>
            <span>原文术语</span>
            <Input
              value={glossarySource}
              placeholder="例如：勇者"
              onChange={(event) => onGlossarySourceChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onAddGlossary();
                }
              }}
            />
          </label>
          <label>
            <span>固定译法</span>
            <Input
              value={glossaryTarget}
              placeholder="例如：勇者大人"
              onChange={(event) => onGlossaryTargetChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onAddGlossary();
                }
              }}
            />
          </label>
          <Button
            type="button"
            className="manga-glossary-add"
            disabled={glossarySource.trim().length === 0 || glossaryTarget.trim().length === 0}
            onClick={onAddGlossary}
          >
            <Plus className="size-3.5" /> 添加术语
          </Button>
        </div>
        <div className="manga-glossary-list">
          {state.glossary.map((entry) => (
            <div className="manga-glossary-entry" key={entry.id}>
              <Input
                value={entry.source}
                aria-label={`术语原文：${entry.source}`}
                onChange={(event) =>
                  manga.updateGlossaryEntry(entry.id, { source: event.target.value })
                }
              />
              <span className="manga-glossary-arrow" aria-hidden="true">
                →
              </span>
              <Input
                value={entry.target}
                aria-label={`术语译文：${entry.target}`}
                onChange={(event) =>
                  manga.updateGlossaryEntry(entry.id, { target: event.target.value })
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                iconOnly
                className="manga-glossary-remove"
                aria-label={`删除术语：${entry.source}`}
                onClick={() => manga.removeGlossaryEntry(entry.id)}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          ))}
        </div>
      </section>

      <details className="manga-config-section">
        <summary>模型文件</summary>
        <ModelCacheSummary
          info={modelCacheInfo}
          online={online}
          busy={modelActionKey !== null}
          onRefresh={onRefreshModelCache}
          onClear={onClearModelCache}
        />
      </details>
    </div>
  );
}
