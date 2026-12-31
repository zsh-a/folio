import { stageName, visibleStages } from "./stages";
import { Alert, AlertAction, AlertTitle } from "@folio/react";
import { Button, ActionMenu, Toast, AppToolbar, AppTitle } from "@folio/react";
import { BookOpen, Download, Files, ImagePlus, RefreshCw, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useUpdateParticipant, useRuntime, useLocationSearch } from "@folio/react";
import {
  createDocumentJob,
  documentOcrSettings,
  type DocumentExportFormat,
  formatForName,
  formatLabel,
  markReadyStages,
  publishDocumentHandoff,
  type DocumentFormat,
  type DocumentHandoffRecord,
  type DocumentJob,
  type DocumentStageId,
} from "@folio/document-core";
import {
  ContentPackageCard,
  DocumentBlockContextCard,
  DocumentOcrReviewCard,
  JobCard,
  StageCard,
  StageInspector,
  TranslationReviewCard,
} from "./DocumentCards";
import { DEMO_JOB_ID, activeDocument, documents } from "./store";
import { useDocumentStudio } from "./useDocumentStudio";
import { useDocumentArtifacts } from "./useDocumentArtifacts";
import { useDocumentIntegration } from "./useDocumentIntegration";
import {
  cancelDocumentStage,
  canRunDocumentStage,
  importDocumentExportBundle,
  importDocumentFile,
  preloadDocumentOcrModel,
  runDocumentStage,
  exportDocumentPackage,
  saveDocumentOcrReview,
  saveDocumentTranslationReview,
} from "./runtime";
import "./styles.css";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

function canOpenInReader(format: DocumentFormat): boolean {
  return ["txt", "markdown", "html", "docx", "fb2", "epub", "pdf", "cbz"].includes(format);
}

function canOpenInManga(format: DocumentFormat): boolean {
  return format === "image";
}

function handoffStatusLabel(status: DocumentHandoffRecord["status"]): string {
  if (status === "consumed") return "已接收";
  if (status === "expired") return "需重试";
  return "待接收";
}

function formatHandoffTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function App() {
  const { metadata } = useRuntime();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void documents.connectMetadata(metadata).then(
      () => {
        if (active) setReady(true);
      },
      (reason: unknown) => {
        if (active) setError(String(reason));
      },
    );
    return () => {
      active = false;
    };
  }, [metadata]);
  if (error) return <p role="alert">文档目录读取失败，已停止写入：{error}</p>;
  if (!ready) return <p role="status">正在读取文档…</p>;
  return <DocumentInbox />;
}

function DocumentInbox() {
  useUpdateParticipant({ blocked: () => null, save: documents.flush });
  useEffect(() => {
    function protect(event: BeforeUnloadEvent) {
      if (documents.hasUnsavedJobs()) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, []);
  const state = useDocumentStudio((snapshot) => snapshot);
  const active = activeDocument(state);
  const stages = visibleStages(active);
  const done = stages.filter((stage) => stage.status === "done").length;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const navigate = useNavigate();
  const services = useRuntime();
  const citationParams = new URLSearchParams(useLocationSearch());
  const artifacts = useDocumentArtifacts(active);
  const {
    contentRef: extractRef,
    contentPackage,
    contentStats,
    translationRef,
    translationPackage,
    translationStats,
    translationDrafts: reviewDrafts,
    setTranslationDrafts: setReviewDrafts,
    ocrDrafts: ocrReviewDrafts,
    setOcrDrafts: setOcrReviewDrafts,
  } = artifacts;
  const { routeBlockId, handoffHistory } = useDocumentIntegration(services, state.jobs);
  const [savingReview, setSavingReview] = useState(false);
  const [savingOcrReview, setSavingOcrReview] = useState(false);
  const [ocrPreloading, setOcrPreloading] = useState(false);
  const [exportBusy, setExportBusy] = useState<DocumentExportFormat | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [openStage, setOpenStage] = useState<DocumentStageId | null>(null);
  const jobs = state.jobs.filter((job) => job.id !== DEMO_JOB_ID);
  const empty = active.id === DEMO_JOB_ID;
  const running = stages.find((stage) => stage.status === "running");
  const failed = stages.find((stage) => stage.status === "error");
  const next = stages.find(
    (stage) => stage.status !== "done" && canRunDocumentStage(active, stage.id),
  );
  const sourceAvailable =
    active.sourceRef !== undefined || documents.sourceFile(active.id) !== undefined;
  const feedback = useMemo(
    () => (state.notice === null ? null : { message: state.notice, tone: state.noticeTone }),
    [state.notice, state.noticeTone],
  );

  const importFiles = async (files: ReadonlyArray<File>): Promise<void> => {
    for (const [index, file] of files.entries()) {
      const isExportBundle =
        /\.json$/iu.test(file.name) || file.type.toLocaleLowerCase().startsWith("application/json");
      if (isExportBundle) {
        try {
          const imported = await importDocumentExportBundle(services, file);
          documents.addJob(imported.job, imported.file);
          documents.setNotice(`${imported.job.name} 已从导出文件恢复`);
        } catch (reason) {
          documents.setNotice(
            `${file.name} 导入失败：${reason instanceof Error ? reason.message : String(reason)}`,
            "error",
          );
        }
        continue;
      }
      const format = formatForName(file.name, file.type);
      if (format === "unknown") {
        documents.setNotice(`${file.name}：暂不支持的格式`, "warning");
        continue;
      }
      let sourceTextPreview: string | undefined;
      if (["txt", "markdown", "html", "docx", "fb2"].includes(format)) {
        try {
          // Preview only the first window; the full source stays in the Worker data plane.
          sourceTextPreview = (await file.slice(0, 64 * 1024).text())
            .replace(/\s+/gu, " ")
            .trim()
            .slice(0, 240);
        } catch {
          sourceTextPreview = undefined;
        }
      }
      try {
        const sourceRef = await importDocumentFile(services, file);
        const sourceUrl = format === "image" ? URL.createObjectURL(file) : undefined;
        const job = markReadyStages(
          createDocumentJob({
            id: `document-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            format,
            size: file.size,
            sourceRef,
            sourceUrl,
            sourceTextPreview,
          }),
        );
        documents.addJob(job, file);
      } catch (reason) {
        documents.setNotice(
          `${file.name} 导入失败：${reason instanceof Error ? reason.message : String(reason)}`,
          "error",
        );
      }
    }
  };

  const removeJob = (job: DocumentJob) => {
    if (job.sourceUrl !== undefined) URL.revokeObjectURL(job.sourceUrl);
    documents.removeJob(job.id);
    setOpenStage(null);
  };

  const openImport = () => fileInputRef.current?.click();

  const refreshAvailableStages = () => {
    documents.replaceJob(markReadyStages(active));
    documents.setNotice("已刷新可运行的步骤。图片可在本机识别，复杂版面建议使用漫画翻译");
  };

  const runStage = (id: DocumentStageId) => void runDocumentStage(services, active, id);
  const cancelStage = (id: DocumentStageId) => void cancelDocumentStage(active.id, id);

  const saveReview = () => {
    if (translationPackage === undefined || savingReview) return;
    setSavingReview(true);
    void saveDocumentTranslationReview(services, active, translationPackage, reviewDrafts)
      .catch((reason: unknown) => {
        documents.setNotice(
          `人工修订保存失败：${reason instanceof Error ? reason.message : String(reason)}`,
          "error",
        );
      })
      .finally(() => setSavingReview(false));
  };

  const saveOcrReview = () => {
    if (contentPackage === undefined || savingOcrReview || active.format !== "image") return;
    setSavingOcrReview(true);
    void saveDocumentOcrReview(services, active, contentPackage, ocrReviewDrafts)
      .catch((reason: unknown) => {
        documents.setNotice(
          `OCR 修订保存失败：${reason instanceof Error ? reason.message : String(reason)}`,
          "error",
        );
      })
      .finally(() => setSavingOcrReview(false));
  };

  const preloadOcr = () => {
    if (ocrPreloading || active.format !== "image") return;
    setOcrPreloading(true);
    const settings = documentOcrSettings(active.ocr);
    void preloadDocumentOcrModel(services, settings)
      .then(() => documents.setNotice(`${settings.model} 已下载到本机`))
      .catch((reason: unknown) => {
        documents.setNotice(
          `识别模型下载失败：${reason instanceof Error ? reason.message : String(reason)}`,
          "error",
        );
      })
      .finally(() => setOcrPreloading(false));
  };

  const downloadExport = (format: DocumentExportFormat): void => {
    if (contentPackage === undefined || exportBusy !== null) return;
    const view = translationPackage === undefined ? "source" : "bilingual";
    setExportBusy(format);
    void exportDocumentPackage(services, active, contentPackage, translationPackage, format, view)
      .then(({ bytes, fileName, mime }) => {
        const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
        const anchor = window.document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
        documents.setNotice(`${fileName} 已导出并保存在本机`, "success");
      })
      .catch((reason: unknown) => {
        documents.setNotice(
          `${active.name} 导出失败：${reason instanceof Error ? reason.message : String(reason)}`,
          "error",
        );
      })
      .finally(() => setExportBusy(null));
  };

  const handoffReader = () => {
    const file = documents.sourceFile(active.id);
    if (file === undefined && active.sourceRef === undefined) {
      documents.setNotice(`${active.name} 的原文件不在当前标签页中，请重新导入后再阅读`);
      void navigate({ to: "/reader" });
      return;
    }
    const handoffId = publishDocumentHandoff({
      jobId: active.id,
      target: "reader",
      name: active.name,
      format: active.format,
      ...(file === undefined ? {} : { file }),
      size: active.size,
      ...(active.sourceRef === undefined ? {} : { sourceRef: active.sourceRef }),
      ...(extractRef === null ? {} : { contentRef: extractRef }),
      ...(translationRef === null ? {} : { translationRef }),
      ...(contentPackage === undefined ? {} : { content: contentPackage }),
      ...(translationPackage === undefined ? {} : { translation: translationPackage }),
    });
    documents.setNotice(`${active.name} 正在书架中打开`);
    void navigate({ to: "/reader", search: { document: handoffId } });
  };

  const handoffManga = () => {
    const file = documents.sourceFile(active.id);
    if (file === undefined && active.sourceRef === undefined) {
      documents.setNotice(`${active.name} 的原文件不在当前标签页中，请重新导入后再翻译`);
      void navigate({ to: "/manga" });
      return;
    }
    const handoffId = publishDocumentHandoff({
      jobId: active.id,
      target: "manga",
      name: active.name,
      format: active.format,
      ...(file === undefined ? {} : { file }),
      size: active.size,
      ...(active.sourceRef === undefined ? {} : { sourceRef: active.sourceRef }),
      ...(extractRef === null ? {} : { contentRef: extractRef }),
      ...(translationRef === null ? {} : { translationRef }),
      ...(contentPackage === undefined ? {} : { content: contentPackage }),
      ...(translationPackage === undefined ? {} : { translation: translationPackage }),
    });
    documents.setNotice(`${active.name} 正在漫画翻译中打开`);
    void navigate({ to: "/manga", search: { document: handoffId } });
  };

  const dropTarget = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setDragging(false);
      void importFiles([...event.dataTransfer.files]);
    },
  };

  return (
    <div className="document-studio" {...dropTarget} data-dragging={dragging || undefined}>
      <a className="document-skip-link" href="#document-canvas">
        跳到文档
      </a>
      <AppToolbar className="document-header">
        <AppTitle icon={<Files />}>文档识别</AppTitle>
        {!empty && (
          <Button type="button" className="document-header-button" onClick={openImport}>
            <Upload className="document-icon" />
            <span>导入文件</span>
          </Button>
        )}
      </AppToolbar>

      <input
        ref={fileInputRef}
        className="ui-sr-only"
        type="file"
        multiple
        accept=".txt,.md,.markdown,.mdown,.html,.htm,.docx,.fb2,.epub,.pdf,.cbz,.png,.jpg,.jpeg,.webp,.avif,.json,application/json"
        aria-label="导入文档或图片文件"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          void importFiles(files);
        }}
      />

      <main id="document-canvas" className="document-canvas" aria-label="文档">
        {citationParams.has("cite") &&
          citationParams.get("job") !== active.id &&
          !state.jobs.some((job) => job.id === citationParams.get("job")) && (
            <p className="document-notice" role="status">
              引用来源尚未载入或已移除，请恢复原资料后重试。
            </p>
          )}
        {citationParams.has("cite") &&
          citationParams.get("job") === active.id &&
          contentPackage === undefined && (
            <p className="document-notice" role="status">
              引用正文尚未载入或已不可用，请检查文档处理结果。
            </p>
          )}
        {state.saveError ? (
          <Alert variant="error" className="document-save-error">
            <AlertTitle>文档目录未保存：{state.saveError}</AlertTitle>
            <AlertAction>
              <Button
                type="button"
                onClick={() =>
                  void documents.flush().catch(() => {
                    /* saveError remains visible */
                  })
                }
              >
                重试
              </Button>
            </AlertAction>
          </Alert>
        ) : (
          <Toast notice={feedback} onDismiss={() => documents.setNotice(null)} />
        )}

        {empty ? (
          <button type="button" className="document-dropzone" onClick={openImport}>
            <Upload aria-hidden="true" />
            <strong>导入文档或图片</strong>
            <span>点击选择，或把文件拖到这里</span>
            <small>TXT、Markdown、HTML、EPUB、PDF、CBZ、图片，文件只保存在这台设备</small>
          </button>
        ) : (
          <>
            <header className="document-head">
              <div>
                <h1 title={active.name}>{active.name}</h1>
                <p>
                  {formatLabel(active.format)} · {formatBytes(active.size)} ·{" "}
                  {new Date(active.updatedAt).toLocaleString("zh-CN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  更新
                </p>
              </div>
              <ActionMenu label="更多文档操作">
                {contentPackage !== undefined && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => downloadExport("markdown")}
                      disabled={exportBusy !== null}
                    >
                      <Download className="document-icon" />
                      {exportBusy === "markdown" ? "导出中…" : "导出 Markdown"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => downloadExport("json")}
                      disabled={exportBusy !== null}
                    >
                      <Download className="document-icon" />
                      {exportBusy === "json" ? "导出中…" : "导出 JSON"}
                    </Button>
                  </>
                )}
                <Button type="button" variant="ghost" onClick={refreshAvailableStages}>
                  <RefreshCw className="document-icon" /> 重新检查步骤
                </Button>
                <Button type="button" variant="ghost" onClick={() => removeJob(active)}>
                  <Trash2 className="document-icon" /> 移除文档
                </Button>
              </ActionMenu>
            </header>

            <section className="document-next" aria-label="下一步">
              <div className="document-progress">
                <span role="status">
                  {running
                    ? `正在${stageName(running)}…`
                    : failed
                      ? `${stageName(failed)}失败`
                      : done === stages.length
                        ? "处理完成"
                        : `已完成 ${done}/${stages.length} 步`}
                </span>
                <progress
                  max={stages.length}
                  value={done + (running?.progress ?? 0)}
                  aria-label="处理进度"
                />
              </div>
              <div className="document-next-actions">
                {running ? (
                  <Button type="button" onClick={() => cancelStage(running.id)}>
                    停止
                  </Button>
                ) : (
                  next && (
                    <Button type="button" onClick={() => runStage(next.id)}>
                      {failed?.id === next.id ? "重试" : stageName(next)}
                    </Button>
                  )
                )}
                {sourceAvailable && canOpenInReader(active.format) && (
                  <Button type="button" variant="primary" onClick={handoffReader}>
                    <BookOpen className="document-icon" /> 在书架中打开
                  </Button>
                )}
                {sourceAvailable && canOpenInManga(active.format) && (
                  <Button type="button" variant="primary" onClick={handoffManga}>
                    <ImagePlus className="document-icon" /> 翻译这张图片
                  </Button>
                )}
                {!sourceAvailable && (
                  <Button type="button" variant="primary" onClick={openImport}>
                    重新导入原文件
                  </Button>
                )}
              </div>
              {failed?.error && (
                <p className="document-inspector-error" role="alert">
                  {failed.error}
                </p>
              )}
            </section>

            <details
              className="document-steps"
              open={stepsOpen}
              onToggle={(event) => setStepsOpen(event.currentTarget.open)}
            >
              <summary>处理步骤</summary>
              <section className="document-pipeline" aria-label="处理步骤">
                {stages.map((stage) => {
                  const expanded = openStage === stage.id;
                  return (
                    <div key={stage.id} className="document-stage">
                      <StageCard
                        stage={stage}
                        expanded={expanded}
                        onToggle={() => {
                          documents.selectStage(stage.id);
                          setOpenStage(expanded ? null : stage.id);
                        }}
                      />
                      {expanded && (
                        <StageInspector
                          stage={stage}
                          job={active}
                          onRun={() => runStage(stage.id)}
                          onCancel={() => cancelStage(stage.id)}
                          canRunStage={canRunDocumentStage(active, stage.id)}
                          onOcrSettingsChange={(patch) =>
                            documents.updateOcrSettings(active.id, patch)
                          }
                          onPreloadOcr={preloadOcr}
                          ocrPreloading={ocrPreloading}
                        />
                      )}
                    </div>
                  );
                })}
              </section>
            </details>

            {(active.sourceUrl !== undefined ||
              (contentPackage === undefined && active.sourceTextPreview !== undefined)) && (
              <section className="document-preview-card" aria-label="原文预览">
                <h2>原文</h2>
                {active.sourceUrl !== undefined ? (
                  <img src={active.sourceUrl} alt={`${active.name} 预览`} />
                ) : (
                  <p>{active.sourceTextPreview}</p>
                )}
              </section>
            )}
            {contentPackage !== undefined && contentStats !== undefined && (
              <ContentPackageCard stats={contentStats}>
                <DocumentBlockContextCard
                  jobId={active.id}
                  content={contentPackage}
                  translation={translationPackage}
                  focusBlockId={routeBlockId ?? undefined}
                />
              </ContentPackageCard>
            )}
            {contentPackage !== undefined && active.format === "image" && (
              <DocumentOcrReviewCard
                content={contentPackage}
                drafts={ocrReviewDrafts}
                saving={savingOcrReview}
                onChange={(id, value) =>
                  setOcrReviewDrafts((current) => ({ ...current, [id]: value }))
                }
                onSave={saveOcrReview}
              />
            )}
            {translationPackage !== undefined && translationStats !== undefined && (
              <TranslationReviewCard
                package={translationPackage}
                stats={translationStats}
                drafts={reviewDrafts}
                saving={savingReview}
                onChange={(id, value) =>
                  setReviewDrafts((current) => ({ ...current, [id]: value }))
                }
                onSave={saveReview}
              />
            )}
          </>
        )}

        {jobs.length > (empty ? 0 : 1) && (
          <section className="document-jobs" aria-label="全部文档">
            <h2>全部文档</h2>
            <div className="document-job-list">
              {jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  active={job.id === active.id}
                  onSelect={() => {
                    documents.selectJob(job.id);
                    setOpenStage(null);
                  }}
                  onRemove={() => removeJob(job)}
                />
              ))}
            </div>
          </section>
        )}
        {handoffHistory.length > 0 && (
          <details className="document-handoff-history">
            <summary>最近打开 · {Math.min(4, handoffHistory.length)}</summary>
            <div className="document-handoff-history-list">
              {handoffHistory.slice(0, 4).map((record) => (
                <div
                  className="document-handoff-record"
                  key={record.id}
                  data-handoff-status={record.status}
                >
                  <strong>{record.name}</strong>
                  <span>
                    {record.target === "reader"
                      ? "书架"
                      : record.target === "manga"
                        ? "漫画翻译"
                        : "文档识别"}{" "}
                    · {handoffStatusLabel(record.status)} ·{" "}
                    {formatHandoffTime(record.completedAt ?? record.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </details>
        )}
      </main>
    </div>
  );
}
