import { Spinner, StatusDot } from "@folio/react";
import { Check, CircleAlert } from "lucide-react";
import type {
  MangaAdapterExecution,
  MangaSettings,
  MangaSource,
  StageState,
  TextRegion,
} from "../project/model";

export function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function statusLabel(status: string): string {
  if (status === "done") return "完成";
  if (status === "running") return "处理中";
  if (status === "error") return "失败";
  return "";
}

export function isTranslated(stages: ReadonlyArray<StageState>): boolean {
  return stages.every((stage) => stage.status === "done");
}

/** Editing a bubble marks it reviewed, which settles a low recognition score. */
export function needsReview(region: TextRegion): boolean {
  return region.confidence < 0.7 && region.status !== "reviewed";
}

/**
 * Translated text size in source-image pixels, shared by the canvas and the PNG export.
 * Limits scale with the page so a large scan does not end up with tiny text.
 */
export function regionFontSize(
  region: TextRegion,
  source: Pick<MangaSource, "width" | "height">,
  settings: Pick<MangaSettings, "fontSize">,
): number {
  const height = (region.height / 100) * source.height;
  const width = (region.width / 100) * source.width;
  // One line per bubble: a CJK character is about one em wide, a Latin one about half.
  const ems = [...region.translatedText].reduce(
    (sum, char) => sum + (char.charCodeAt(0) < 0x2e80 ? 0.55 : 1),
    0,
  );
  return Math.max(
    source.width * 0.012,
    Math.min(
      source.width * 0.0386 * settings.fontSize,
      height * 0.38 * settings.fontSize,
      (width * 0.84) / Math.max(1, ems),
    ),
  );
}

/** Labels are saved with each project; only their display is translated. */
const STAGE_NAMES: Record<string, string> = {
  import: "导入",
  normalize: "整理图像",
  detect: "查找文字",
  ocr: "识别文字",
  "reading-order": "阅读顺序",
  translate: "翻译",
  "remove-text": "清除原文",
  typeset: "排版",
  export: "导出",
};
export function stageName(stage: { readonly id: string; readonly label: string }): string {
  return STAGE_NAMES[stage.id] ?? stage.label;
}

export function regionName(label: string): string {
  return label.replace(/^BUBBLE /u, "气泡 ").replace(/^REVIEW /u, "待审 ");
}

export function statusIcon(status: string) {
  if (status === "done") return <Check className="size-3.5" />;
  if (status === "running") return <Spinner size="sm" label="运行中" />;
  if (status === "error") return <CircleAlert className="size-3.5" />;
  return <StatusDot status="idle" />;
}

export function stageTone(status: string): string {
  if (status === "done") return "manga-stage-done";
  if (status === "running") return "manga-stage-running";
  if (status === "error") return "manga-stage-error";
  return "manga-stage-idle-text";
}

export function fallbackLabel(reason: MangaAdapterExecution["fallbackReason"]): string {
  if (reason === "language-unsupported") return "模型不支持当前语言，改为人工审校";
  if (reason === "webgpu-unavailable") return "GPU 不可用，改用兼容模式";
  if (reason === "webgpu-init-failed") return "GPU 启动失败，改用兼容模式";
  if (reason === "model-missing") return "缺少模型，当前为示例结果";
  if (reason === "missing-input") return "缺少图片，当前为示例结果";
  if (reason === "adapter-not-ready") return "模型不可用，当前为示例结果";
  return "";
}

export function executionLabel(execution: MangaAdapterExecution | undefined): string {
  if (execution === undefined) return "";
  const phase =
    execution.phase === "loading-model"
      ? "加载模型"
      : execution.phase === "running"
        ? "执行中"
        : execution.phase === "completed"
          ? "已完成"
          : execution.phase === "queued"
            ? "排队"
            : "";
  const cache = execution.cache === undefined ? "" : `CACHE ${execution.cache.toUpperCase()}`;
  const telemetry = execution.telemetry;
  const lines = telemetry === undefined ? "" : `LINES ${telemetry.completed}/${telemetry.total}`;
  const glossary =
    telemetry?.glossaryExactHits === undefined ? "" : `GLOSSARY ${telemetry.glossaryExactHits}`;
  const batch = telemetry?.batchSize === undefined ? "" : `BATCH ${telemetry.batchSize}`;
  return [
    execution.effectiveAdapter,
    execution.effectiveDevice.toUpperCase(),
    phase,
    cache,
    lines,
    glossary,
    batch,
    fallbackLabel(execution.fallbackReason),
  ]
    .filter((value) => value.length > 0)
    .join(" · ");
}
