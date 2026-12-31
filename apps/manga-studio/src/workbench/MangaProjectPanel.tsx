import { Button, ProgressBar, useMediaQuery } from "@folio/react";
import { ListChecks, Plus } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import type { MangaPage, MangaState } from "../project/model";
import { manga } from "../project/store";
import {
  executionLabel,
  fallbackLabel,
  isTranslated,
  stageName,
  stageTone,
  statusIcon,
  statusLabel,
} from "./mangaPresentation";

interface MangaProjectPanelProps {
  readonly state: MangaState;
  readonly fileInputRef: RefObject<HTMLInputElement | null>;
  readonly batchRunning: boolean;
  readonly activePageIndex: number;
  readonly pendingPages: number;
  readonly onImportFiles: (files: ReadonlyArray<File>) => void;
  readonly onRunQueue: () => void;
  readonly onOpenSettings: () => void;
}

function pageStatus(page: MangaPage): string {
  if (page.stages.some((stage) => stage.status === "running")) return "处理中";
  if (page.stages.some((stage) => stage.status === "error")) return "未完成";
  return isTranslated(page.stages) ? "已翻译" : "待翻译";
}

export function MangaProjectPanel({
  state,
  fileInputRef,
  batchRunning,
  activePageIndex,
  pendingPages,
  onImportFiles,
  onRunQueue,
  onOpenSettings,
}: MangaProjectPanelProps) {
  const mobile = useMediaQuery("(width <= 45em)");
  const busy = state.running || batchRunning;
  const batch = state.batch;
  const resumable = batch?.status === "paused" || batch?.status === "error";
  const showQueue = state.pages.length > 1 && !busy && (pendingPages > 0 || resumable);

  return (
    <aside className="manga-sidebar manga-sidebar-left" aria-label="页面与进度">
      <details className="manga-project-disclosure" open={!mobile}>
        <summary>
          <span>页面与进度</span>
          <span>
            第 {activePageIndex + 1} / {state.pages.length} 页
          </span>
        </summary>
        <div className="manga-project-content">
          <section className="manga-sidebar-section">
            <h2 className="manga-section-heading">
              页面 <span className="manga-count">{state.pages.length}</span>
            </h2>
            <div className="manga-page-queue" aria-label="漫画页面队列">
              {state.pages.map((page, index) => {
                const active = page.id === state.activePageId;
                return (
                  <button
                    type="button"
                    key={page.id}
                    className={`manga-page-card ${active ? "manga-page-card-active" : ""}`}
                    disabled={busy && !active}
                    aria-label={`选择第 ${index + 1} 页：${page.source.name}`}
                    aria-current={active ? "page" : undefined}
                    onClick={() => manga.selectPage(page.id)}
                  >
                    <img className="manga-page-thumb" src={page.source.objectUrl} alt="" />
                    <span className="manga-page-card-copy">
                      <span className="manga-page-card-name">{page.source.name}</span>
                      <span className="manga-page-card-detail">
                        {page.regions.length} 处文字 · {pageStatus(page)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="manga-import-card"
              disabled={busy}
              title="支持 PNG、JPG、WebP、CBZ、PDF 和 Folio 导出的 JSON"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const files = Array.from(event.dataTransfer.files);
                if (files.length > 0) onImportFiles(files);
              }}
            >
              <Plus className="size-4" /> 添加页面
            </button>
            {batch !== undefined && (
              <div className="manga-batch" data-batch-status={batch.status}>
                <span>
                  {batch.status === "running"
                    ? "正在逐页翻译"
                    : batch.status === "paused"
                      ? "逐页翻译已暂停"
                      : batch.status === "completed"
                        ? "逐页翻译已完成"
                        : (batch.error ?? "逐页翻译失败，请重试")}
                </span>
                <span className="manga-count">
                  {batch.completedPageIds.length}/{batch.pageIds.length}
                </span>
                {batch.status !== "completed" && (
                  <ProgressBar
                    label="逐页翻译进度"
                    value={
                      batch.pageIds.length === 0
                        ? 0
                        : batch.completedPageIds.length / batch.pageIds.length
                    }
                  />
                )}
              </div>
            )}
            {showQueue && (
              <Button type="button" className="manga-queue-button" onClick={onRunQueue}>
                <ListChecks className="size-4" />
                {batch?.status === "paused"
                  ? "继续逐页翻译"
                  : batch?.status === "error"
                    ? "重试逐页翻译"
                    : `翻译未完成的 ${pendingPages} 页`}
              </Button>
            )}
          </section>
          <PageProgress state={state} onOpenSettings={onOpenSettings} />
        </div>
      </details>
    </aside>
  );
}

/** One bar for the page; the nine steps stay a click away and open by themselves on failure. */
function PageProgress({
  state,
  onOpenSettings,
}: {
  readonly state: MangaState;
  readonly onOpenSettings: () => void;
}) {
  const done = state.stages.filter((stage) => stage.status === "done").length;
  const running = state.stages.find((stage) => stage.status === "running");
  const failed = state.stages.some((stage) => stage.status === "error");
  const fallbacks = [
    ...new Set(state.stages.map((stage) => fallbackLabel(stage.execution?.fallbackReason))),
  ].filter((label) => label.length > 0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  return (
    <section className="manga-sidebar-section manga-progress">
      <h2 className="manga-section-heading">
        本页进度
        <span className="manga-count">
          {done}/{state.stages.length}
        </span>
      </h2>
      <ProgressBar
        label="本页进度"
        value={(done + (running?.progress ?? 0)) / state.stages.length}
      />
      {fallbacks.map((label) => (
        <p key={label} className="manga-config-warning">
          {label}
        </p>
      ))}
      {fallbacks.length > 0 && (
        <Button type="button" size="sm" onClick={onOpenSettings}>
          调整翻译设置
        </Button>
      )}
      <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>处理步骤</summary>
        <div className="manga-stage-list">
          {state.stages.map((stage) => (
            <div
              key={stage.id}
              className={`manga-stage-row ${stageTone(stage.status)}`}
              data-artifact={stage.artifact?.id}
              data-execution={executionLabel(stage.execution)}
              title={stage.detail}
            >
              <span className="manga-stage-icon">{statusIcon(stage.status)}</span>
              <span>{stageName(stage)}</span>
              <span className="manga-stage-status">{statusLabel(stage.status)}</span>
              {stage.error !== undefined && <p className="manga-stage-error-text">{stage.error}</p>}
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
