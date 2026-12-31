import { stageName, visibleStages } from "./stages";
import { useEffect, useRef, type ReactNode } from "react";
import { Textarea, Input, ChoiceSelect, Button, useLocationSearch } from "@folio/react";
import { resolveDocumentCitation } from "./documentCitation";
import {
  Check,
  ChevronRight,
  CircleAlert,
  FileArchive,
  FileCode2,
  FileImage,
  FileText,
  Play,
  ScanText,
  Sparkles,
  Trash2,
  WandSparkles,
  X,
} from "lucide-react";
import {
  documentOcrSettings,
  formatLabel,
  type DocumentCapability,
  type DocumentContentPackage,
  type DocumentContentStats,
  type DocumentFormat,
  type DocumentJob,
  type DocumentOcrAdapter,
  type DocumentOcrSettings,
  type DocumentStageState,
  type DocumentTranslationPackage,
  type DocumentTranslationStats,
} from "@folio/document-core";

function formatDuration(durationMs: number | undefined): string {
  if (durationMs === undefined) return "—";
  if (durationMs < 1_000) return `${durationMs} ms`;
  return `${(durationMs / 1_000).toFixed(1)} s`;
}

export function sourceIcon(format: DocumentFormat) {
  if (format === "image") return <FileImage className="document-icon" />;
  if (format === "epub" || format === "cbz") return <FileArchive className="document-icon" />;
  if (format === "markdown" || format === "html" || format === "docx" || format === "fb2") {
    return <FileCode2 className="document-icon" />;
  }
  return <FileText className="document-icon" />;
}

function capabilityLabel(capability: DocumentCapability): string {
  if (capability === "ready") return "可直接运行";
  if (capability === "adapter") return "需要本地模型";
  return "尚未接入";
}

const STATUS_NAMES: Record<DocumentStageState["status"], string> = {
  idle: "未开始",
  blocked: "未就绪",
  running: "处理中",
  done: "已完成",
  error: "失败",
};

/** What each step does, in the reader's terms; stored details describe the implementation. */
const STAGE_DETAILS: Record<DocumentStageState["id"], string> = {
  ingest: "文件保存到本机",
  normalize: "统一编码与章节信息",
  extract: "提取正文，用于搜索和导出",
  ocr: "在本机识别图片里的文字",
  translate: "核对随文档导入的译文",
  export: "生成 Markdown 或 JSON 文件",
};

function stageTone(stage: DocumentStageState): string {
  if (stage.status === "done") return "is-done";
  if (stage.status === "blocked") return "is-blocked";
  if (stage.status === "error") return "is-error";
  if (stage.status === "running") return "is-running";
  return "is-idle";
}

function stageIcon(stage: DocumentStageState) {
  if (stage.status === "done") return <Check className="document-icon" />;
  if (stage.id === "ocr") return <ScanText className="document-icon" />;
  if (stage.id === "translate") return <WandSparkles className="document-icon" />;
  return <span className="document-stage-dot" />;
}

export function ContentPackageCard(props: { stats: DocumentContentStats; children: ReactNode }) {
  const { textBlockCount, characterCount, pageCount } = props.stats;
  return (
    <section className="document-content-card" aria-label="提取结果">
      <h2>
        提取结果
        <small>
          {textBlockCount} 段 · {characterCount.toLocaleString("zh-CN")} 字
          {pageCount > 0 && ` · ${pageCount} 页`}
        </small>
      </h2>
      {props.children}
    </section>
  );
}

export function DocumentBlockContextCard(props: {
  jobId: string;
  content: DocumentContentPackage;
  translation: DocumentTranslationPackage | undefined;
  focusBlockId?: string | undefined;
}) {
  const params = new URLSearchParams(useLocationSearch());
  const resolution =
    params.has("cite") && params.get("job") === props.jobId
      ? resolveDocumentCitation(props.jobId, props.content, props.translation, params)
      : undefined;
  const resolved =
    resolution?.status === "exact" || resolution?.status === "relocated" ? resolution : undefined;
  const focusRef = useRef<HTMLDivElement>(null);
  const routeCitation = params.get("cite");
  useEffect(() => {
    if (resolved) focusRef.current?.scrollIntoView({ block: "nearest" });
  }, [resolved?.blockId, routeCitation]);
  const renderedText = (text: string, blockId: string, field: string) => {
    if (!resolved || resolved.blockId !== blockId || resolved.field !== field) return text;
    return (
      <>
        {text.slice(0, resolved.hit.start)}
        <mark data-document-citation="true">
          {text.slice(resolved.hit.start, resolved.hit.end)}
        </mark>
        {text.slice(resolved.hit.end)}
      </>
    );
  };
  const focusBlockId = resolved?.blockId ?? (resolution ? undefined : props.focusBlockId);
  const translatedById = new Map(
    props.translation?.blocks.map((block) => [block.id, block.translatedText]) ?? [],
  );
  const focused =
    focusBlockId === undefined
      ? undefined
      : props.content.blocks.find((block) => block.id === focusBlockId);
  const blocks =
    focused === undefined
      ? props.content.blocks.slice(0, 3)
      : [focused, ...props.content.blocks.filter((block) => block.id !== focused.id).slice(0, 2)];
  return (
    <div className="document-block-context">
      {resolution && (
        <p role="status" data-document-citation-status={resolution.status}>
          {resolution.status === "exact"
            ? "可定位 · 来源版本一致"
            : resolution.status === "relocated"
              ? "内容已变化，已根据原文重新定位"
              : resolution.status === "ambiguous"
                ? "原文存在多处匹配，请核对保存的摘录"
                : "引用原文已修改或缺失，请核对保存的摘录"}
        </p>
      )}
      <div className="document-block-context-list">
        {blocks.map((block, index) => {
          const translated = translatedById.get(block.id);
          return (
            <div
              className={`document-block-context-item ${block.id === focused?.id ? "is-focused" : ""}`}
              key={block.id}
              ref={block.id === resolved?.blockId ? focusRef : undefined}
            >
              <span className="document-block-context-label">
                {String(index + 1).padStart(2, "0")} · {block.label}
              </span>
              <p>{renderedText(block.text, block.id, "original")}</p>
              {translated !== undefined && translated.length > 0 && (
                <p>{renderedText(translated, block.id, "translation")}</p>
              )}
            </div>
          );
        })}
      </div>
      {props.content.blocks.length > blocks.length && (
        <span className="document-block-context-more">
          另有 {props.content.blocks.length - blocks.length} 段已加入全局搜索
        </span>
      )}
    </div>
  );
}

export function DocumentOcrReviewCard(props: {
  content: DocumentContentPackage;
  drafts: Readonly<Record<string, string>>;
  saving: boolean;
  onChange: (id: string, value: string) => void;
  onSave: () => void;
}) {
  const blocks = props.content.blocks.slice(0, 5);
  const changed = blocks.some(
    (block) => props.drafts[block.id] !== undefined && props.drafts[block.id] !== block.text,
  );
  return (
    <section className="document-ocr-review" aria-label="OCR 文本审校">
      <h2>
        校对文字 <small>{props.content.blocks.length} 个区域</small>
      </h2>
      <p className="document-ocr-review-hint">只修改文字，区域位置不变；保存后需重新导出。</p>
      <div className="document-ocr-review-list">
        {blocks.map((block, index) => (
          <label className="document-ocr-review-item" key={block.id}>
            <span>
              {String(index + 1).padStart(2, "0")} · {block.label}
            </span>
            <small>
              {block.geometry === undefined
                ? "未记录位置"
                : `${Math.round(block.geometry.x)}%, ${Math.round(block.geometry.y)}% · ${Math.round(block.geometry.width)}×${Math.round(block.geometry.height)}%`}
              {block.confidence === undefined
                ? ""
                : ` · ${Math.round(block.confidence * 100)}% 置信度`}
            </small>
            <Textarea
              rows={2}
              value={props.drafts[block.id] ?? block.text}
              aria-label={`编辑 ${block.label} 的 OCR 文本`}
              onChange={(event) => props.onChange(block.id, event.target.value)}
            />
          </label>
        ))}
      </div>
      <Button
        type="button"
        variant="primary"
        className="document-ocr-review-save"
        onClick={props.onSave}
        disabled={!changed || props.saving}
      >
        {props.saving ? "保存中…" : changed ? "保存 OCR 修订" : "暂无未保存修改"}
      </Button>
      {props.content.blocks.length > blocks.length && (
        <span className="document-block-context-more">
          仅展示前 {blocks.length} 个区域；其余识别结果会完整保留
        </span>
      )}
    </section>
  );
}

export function TranslationReviewCard(props: {
  package: DocumentTranslationPackage;
  stats: DocumentTranslationStats;
  drafts: Readonly<Record<string, string>>;
  saving: boolean;
  onChange: (id: string, value: string) => void;
  onSave: () => void;
}) {
  const blocks = props.package.blocks.slice(0, 5);
  const changed = blocks.some(
    (block) =>
      props.drafts[block.id] !== undefined && props.drafts[block.id] !== block.translatedText,
  );
  return (
    <section className="document-translation-review" aria-label="译文审校">
      <h2>
        校对译文
        <small>
          {props.package.targetLanguage} · 已确认 {props.stats.translatedCount}，待校对{" "}
          {props.stats.reviewCount}
        </small>
      </h2>
      <div className="document-translation-review-list">
        {blocks.map((block, index) => (
          <label className="document-translation-review-item" key={block.id}>
            <span>
              {String(index + 1).padStart(2, "0")} · {block.label}
            </span>
            <small>{block.text}</small>
            <Textarea
              rows={2}
              value={props.drafts[block.id] ?? block.translatedText}
              aria-label={`编辑 ${block.label} 的译文`}
              onChange={(event) => props.onChange(block.id, event.target.value)}
            />
          </label>
        ))}
      </div>
      <Button
        type="button"
        variant="primary"
        className="document-review-save"
        onClick={props.onSave}
        disabled={!changed || props.saving}
      >
        {props.saving ? "保存中…" : changed ? "保存人工修订" : "暂无未保存修改"}
      </Button>
      {props.package.blocks.length > blocks.length && (
        <span className="document-block-context-more">
          仅展示前 {blocks.length} 段，其余译文会完整保留
        </span>
      )}
    </section>
  );
}

export function JobCard(props: {
  job: DocumentJob;
  active: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const stages = visibleStages(props.job);
  const done = stages.filter((stage) => stage.status === "done").length;
  return (
    <div className={`document-job-card ${props.active ? "is-active" : ""}`}>
      <button
        type="button"
        className="document-job-select"
        onClick={props.onSelect}
        aria-current={props.active ? "page" : undefined}
      >
        <span className="document-job-icon">{sourceIcon(props.job.format)}</span>
        <span className="document-job-copy">
          <strong>{props.job.name}</strong>
          <span>
            {formatLabel(props.job.format)} ·{" "}
            {done === stages.length ? "处理完成" : `已完成 ${done}/${stages.length} 步`}
          </span>
        </span>
      </button>
      <Button
        type="button"
        variant="ghost"
        iconOnly
        className="document-job-remove"
        aria-label={`移除 ${props.job.name}`}
        onClick={props.onRemove}
      >
        <Trash2 className="document-icon" />
      </Button>
    </div>
  );
}

export function StageCard(props: {
  stage: DocumentStageState;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`document-stage-card ${stageTone(props.stage)}`}
      onClick={props.onToggle}
      aria-expanded={props.expanded}
    >
      <span className="document-stage-icon">{stageIcon(props.stage)}</span>
      <span className="document-stage-copy">
        <strong>{stageName(props.stage)}</strong>
        <span>{STAGE_DETAILS[props.stage.id]}</span>
      </span>
      <span className="document-stage-status">{STATUS_NAMES[props.stage.status]}</span>
      <ChevronRight className="document-icon document-stage-next" />
    </button>
  );
}

const DOCUMENT_OCR_MODELS: Readonly<Record<DocumentOcrAdapter, string>> = {
  "vision.onnx": "Xenova/trocr-small-printed",
  "manga.onnx": "onnx-community/manga-ocr-base-ONNX",
};

function DocumentOcrSettingsCard(props: {
  settings: DocumentOcrSettings;
  onChange: (patch: Partial<DocumentOcrSettings>) => void;
  disabled?: boolean;
  onPreload?: (() => void) | undefined;
  preloading?: boolean;
}) {
  const modelLabel =
    props.settings.adapter === "manga.onnx" ? "Manga OCR / 日文" : "TrOCR / Latin 印刷体";
  const languageMismatch =
    (props.settings.adapter === "manga.onnx" && props.settings.sourceLanguage !== "ja") ||
    (props.settings.adapter === "vision.onnx" && props.settings.sourceLanguage !== "en");
  return (
    <section className="document-ocr-settings" aria-label="视觉 OCR 设置">
      <label>
        <span>识别模型</span>
        <ChoiceSelect
          label="文档 OCR 模型"
          value={props.settings.adapter}
          disabled={props.disabled}
          onValueChange={(next) => {
            const adapter = next;
            props.onChange({
              adapter,
              model: DOCUMENT_OCR_MODELS[adapter],
              sourceLanguage: adapter === "manga.onnx" ? "ja" : "en",
            });
          }}
          options={[
            { value: "vision.onnx", label: "TrOCR / Latin 印刷体" },
            { value: "manga.onnx", label: "Manga OCR / 日本語" },
          ]}
        />
      </label>
      <label>
        <span>源语言</span>
        <ChoiceSelect
          label="文档 OCR 源语言"
          value={props.settings.sourceLanguage}
          disabled={props.disabled}
          onValueChange={(next) => props.onChange({ sourceLanguage: next })}
          options={[
            { value: "en", label: "English / Latin" },
            { value: "ja", label: "日本語 / Japanese" },
          ]}
        />
      </label>
      <label>
        <span>运行设备</span>
        <ChoiceSelect
          label="文档 OCR 运行设备"
          value={props.settings.device}
          disabled={props.disabled}
          onValueChange={(next) => props.onChange({ device: next })}
          options={[
            { value: "auto", label: "Auto / 自动降级" },
            { value: "webgpu", label: "WebGPU / 优先 GPU" },
            { value: "wasm", label: "WASM / 兼容模式" },
          ]}
        />
      </label>
      <label>
        <span>模型地址</span>
        <Input
          aria-label="文档 OCR 模型地址"
          value={props.settings.model}
          disabled={props.disabled}
          onChange={(event) => props.onChange({ model: event.target.value })}
          spellCheck={false}
        />
      </label>
      <p>
        {modelLabel} 把整页当作一个区域识别；首次运行会下载模型并保存在浏览器中。
        密集气泡、竖排混排或多页文件请改用漫画翻译。
      </p>
      {props.onPreload !== undefined && (
        <Button
          type="button"
          className="document-ocr-preload"
          onClick={props.onPreload}
          disabled={props.disabled || props.preloading}
        >
          <Sparkles className="document-icon" />
          {props.preloading ? "正在下载模型…" : "提前下载模型"}
        </Button>
      )}
      {languageMismatch && (
        <p className="document-ocr-settings-warning">
          当前模型主要支持 {props.settings.adapter === "manga.onnx" ? "日文" : "Latin 英文"}；
          语言不匹配时无法运行，请切换模型或源语言。
        </p>
      )}
    </section>
  );
}

export function StageInspector(props: {
  stage: DocumentStageState;
  job: DocumentJob;
  onRun: () => void;
  onCancel: () => void;
  canRunStage: boolean;
  onOcrSettingsChange: (patch: Partial<DocumentOcrSettings>) => void;
  onPreloadOcr: () => void;
  ocrPreloading: boolean;
}) {
  const isDone = props.stage.status === "done";
  const isPlanned = props.stage.capability === "planned" && !isDone;
  const isRunning = props.stage.status === "running";
  const ocr =
    props.stage.id === "ocr" && props.job.format === "image"
      ? documentOcrSettings(props.job.ocr)
      : undefined;
  const canRun = props.canRunStage && !isRunning;
  const stageActionLabel = isDone
    ? `重新${stageName(props.stage)}`
    : `开始${stageName(props.stage)}`;
  return (
    <div className="document-stage-inspector">
      {props.stage.error !== undefined && (
        <div className="document-inspector-error" role="alert">
          <CircleAlert className="document-icon" />
          <span>{props.stage.error}</span>
        </div>
      )}
      {canRun && (
        <Button type="button" className="document-inspector-run" onClick={props.onRun}>
          <Play className="document-icon" />
          {stageActionLabel}
        </Button>
      )}
      {isRunning && (
        <Button
          type="button"
          variant="danger"
          className="document-inspector-cancel"
          onClick={props.onCancel}
        >
          <X className="document-icon" />
          停止{stageName(props.stage)}
        </Button>
      )}
      {ocr !== undefined && (
        <DocumentOcrSettingsCard
          settings={ocr}
          onChange={props.onOcrSettingsChange}
          disabled={isRunning}
          onPreload={props.onPreloadOcr}
          preloading={props.ocrPreloading}
        />
      )}
      {!canRun && !isRunning && !isDone && (
        <p className="document-inspector-hint">
          {isPlanned ? "需要的本地模型接入后即可使用。" : "先完成上一步，再回到这里。"}
        </p>
      )}
      <details className="document-stage-details">
        <summary>技术详情</summary>
        <dl>
          <div>
            <dt>文件格式</dt>
            <dd>{formatLabel(props.job.format)}</dd>
          </div>
          <div>
            <dt>运行条件</dt>
            <dd>{capabilityLabel(props.stage.capability)}</dd>
          </div>
          <div>
            <dt>进度</dt>
            <dd>{Math.round(props.stage.progress * 100)}%</dd>
          </div>
          <div>
            <dt>运行次数</dt>
            <dd>{props.stage.attempts ?? 0}</dd>
          </div>
          <div>
            <dt>用时</dt>
            <dd>{formatDuration(props.stage.durationMs)}</dd>
          </div>
          <div>
            <dt>运行方式</dt>
            <dd>{props.stage.execution?.runtime?.toUpperCase() ?? "—"}</dd>
          </div>
          <div>
            <dt>缓存</dt>
            <dd>{props.stage.execution?.cache?.toUpperCase() ?? "—"}</dd>
          </div>
          {props.stage.execution !== undefined && (
            <div>
              <dt>操作</dt>
              <dd title={props.stage.execution.operation}>{props.stage.execution.operation}</dd>
            </div>
          )}
          {props.stage.artifact !== undefined && (
            <div>
              <dt>结果</dt>
              <dd title={props.stage.artifact.id}>已保存</dd>
            </div>
          )}
        </dl>
      </details>
    </div>
  );
}
