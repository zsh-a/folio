import { Excalidraw, MainMenu, CaptureUpdateAction, getSceneVersion } from "@excalidraw/excalidraw";
import type { AppState, BinaryFiles, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AppToolbar,
  ActionMenu,
  Button,
  Dialog,
  IconButton,
  Toast,
  useMediaQuery,
  useResearchCapture,
} from "@folio/react";
import {
  ArrowLeft,
  Ellipsis,
  NotebookPen,
  Code2,
  Download,
  FileCode2,
  FileImage,
  FolderOpen,
  LayoutTemplate,
  Link,
  Plus,
  Scan,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { themeStore } from "../theme/browser";
import { describeScene, nativeFile, type DiagramScene } from "@folio/diagram-core/model";
import type { DiagramDraft, DiagramStore } from "@folio/diagram-core/store";
import { layoutScene, renderPng, renderSvg } from "./scene";
import { DrawingTitle } from "./DrawingTitle";
import { MermaidComposer } from "./MermaidComposer";

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob),
    anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function DrawingEditor({
  draft,
  store,
  active,
  pending,
  onLibrary,
  onCreate,
  onImport,
  onOverview,
}: {
  draft: DiagramDraft;
  store: DiagramStore;
  active: boolean;
  pending: boolean;
  onLibrary: () => void;
  onCreate: () => void;
  onImport: () => void;
  onOverview: () => void;
}) {
  const research = useResearchCapture();
  const state = useSyncExternalStore(draft.subscribe, draft.getSnapshot),
    theme = useSyncExternalStore(themeStore.subscribe, themeStore.getSnapshot);
  const initial = useRef(state.document.scene),
    api = useRef<ExcalidrawImperativeAPI | null>(null);
  const [apiReady, setApiReady] = useState(false),
    [selection, setSelection] = useState<readonly string[]>([]);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [mermaid, setMermaid] = useState<{ left: number; revision: string } | null>(null),
    [deleting, setDeleting] = useState(false),
    [notice, setNotice] = useState("");
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const processing = busy || pending;
  const lastNarrow = useRef(false);
  const narrow = useMediaQuery("(width <= 45em)");
  const signature = useRef("");
  useEffect(() => {
    const flush = () => void draft.flush().catch(() => undefined);
    const unload = (event: BeforeUnloadEvent) => {
      if (!draft.getSnapshot().dirty) return;
      flush();
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", unload);
      flush();
    };
  }, [draft]);
  useEffect(() => {
    if (!active) return;
    store.current = { id: state.document.id, selection };
    return () => {
      if (store.current?.id === state.document.id) store.current = null;
    };
  }, [active, store, state.document.id, selection]);
  useEffect(() => {
    if (!apiReady) return;
    return draft.attachEditor((scene) => {
      api.current?.addFiles(Object.values(scene.files));
      api.current?.updateScene({
        elements: scene.elements,
        appState: scene.appState,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    });
  }, [draft, apiReady]);
  useEffect(() => {
    if (!active || !apiReady) return;
    const frame = requestAnimationFrame(() => {
      const canvas = api.current;
      if (!canvas) return;
      canvas.refresh();
      if (narrow && !lastNarrow.current && canvas.getSceneElements().length) {
        canvas.scrollToContent(undefined, { fitToContent: true, animate: false });
      }
      lastNarrow.current = narrow;
    });
    return () => cancelAnimationFrame(frame);
  }, [active, apiReady, narrow]);
  const onChange = useCallback(
    (elements: readonly ExcalidrawElement[], appState: AppState, files: BinaryFiles) => {
      const selected = Object.keys(appState.selectedElementIds).filter(
        (id) => appState.selectedElementIds[id],
      );
      setSelection((current) => (current.join("\0") === selected.join("\0") ? current : selected));
      const stamp = `${getSceneVersion(elements)}:${elements.length}:${appState.viewBackgroundColor}:${appState.gridSize}:${Object.keys(files).join(",")}`;
      if (signature.current === stamp) return;
      signature.current = stamp;
      // Selection, pan, zoom, theme and tool changes are transient; they never trigger a disk write.
      const scene: DiagramScene = {
        elements,
        appState: {
          viewBackgroundColor: appState.viewBackgroundColor,
          gridSize: appState.gridSize,
        },
        files,
      };
      draft.change({ scene });
    },
    [draft],
  );
  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }
  async function exportFile(format: "excalidraw" | "svg" | "png") {
    const document = draft.getSnapshot().document;
    const content =
      format === "excalidraw"
        ? new Blob([nativeFile(document)], { type: "application/json" })
        : format === "svg"
          ? new Blob([await renderSvg(document.scene)], { type: "image/svg+xml" })
          : await renderPng(document.scene);
    download(content, `${document.title.replace(/[\\/:*?"<>|]/g, "_")}.${format}`);
    setNotice("已导出图表");
  }
  async function copyReference() {
    const document = draft.getSnapshot().document;
    await navigator.clipboard.writeText(
      `[${document.title.replace(/[[\]]/g, "")}](/diagram?diagram=${document.id})`,
    );
    setNotice("已复制笔记引用");
  }
  async function saveToKnowledge() {
    if (!research) return;
    await draft.flush();
    const { id, title, revision, scene } = draft.getSnapshot().document;
    const summary = `图表：${title}（记录时版本 ${revision}，打开来源可查看最新内容）`;
    const labels = describeScene(scene)
      .map((item) => item.label.trim())
      .filter(Boolean);
    await research.createNote({
      title,
      source: "绘图",
      route: "/diagram?diagram=" + encodeURIComponent(id),
      summary,
      text: [summary, ...labels].join("\n"),
    });
  }
  async function layout() {
    const document = draft.getSnapshot().document,
      next = await layoutScene(document.scene, selection);
    draft.apply(next, document.revision);
    await draft.flush();
    fitCanvas();
  }
  function fitCanvas() {
    api.current?.scrollToContent(undefined, { fitToContent: true, animate: !reducedMotion });
  }
  function openMermaid() {
    setError("");
    const { scene, revision } = draft.getSnapshot().document;
    const right = scene.elements.reduce(
      (edge, element) => (element.isDeleted ? edge : Math.max(edge, element.x + element.width)),
      0,
    );
    setMermaid({ left: right + 80, revision });
  }
  return (
    <>
      <AppToolbar className="diagram-toolbar">
        <IconButton
          className="diagram-desktop-action"
          label="返回图表首页"
          title="返回图表首页"
          onClick={onOverview}
        >
          <ArrowLeft size={18} />
        </IconButton>
        <IconButton label="我的图表" title="我的图表" onClick={onLibrary}>
          <FolderOpen size={18} />
        </IconButton>
        <DrawingTitle draft={draft} state={state} />
        <span className="diagram-toolbar-spacer" />
        <Button
          variant="ghost"
          size="sm"
          className="diagram-desktop-action"
          aria-label="整理布局"
          title={selection.length ? "整理选中节点" : "整理全部节点"}
          disabled={processing || !apiReady}
          onClick={() => void run(layout)}
        >
          <LayoutTemplate size={16} />
          {selection.length ? "整理选中" : "整理布局"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="diagram-desktop-action"
          aria-label="从 Mermaid 插入"
          disabled={processing}
          onClick={openMermaid}
        >
          <Code2 size={17} /> Mermaid
        </Button>
        <IconButton label="适应画布" title="适应画布" disabled={!apiReady} onClick={fitCanvas}>
          <Scan size={17} />
        </IconButton>
        <ActionMenu
          label="图表操作"
          variant="menu"
          className="diagram-actions"
          icon={
            <>
              <span>导出与更多</span>
              <Ellipsis size={18} />
            </>
          }
        >
          <button
            type="button"
            role="menuitem"
            className="diagram-mobile-action"
            onClick={onOverview}
          >
            <ArrowLeft size={16} />
            返回图表首页
          </button>
          <button type="button" role="menuitem" disabled={processing} onClick={onCreate}>
            <Plus size={16} />
            新建图表
          </button>
          <button type="button" role="menuitem" disabled={processing} onClick={onImport}>
            <Upload size={16} />
            导入图表
          </button>
          <div className="ui-menu-separator" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="diagram-mobile-action"
            disabled={processing || !apiReady}
            onClick={() => void run(layout)}
          >
            <LayoutTemplate size={16} />
            整理布局
          </button>
          <button
            type="button"
            role="menuitem"
            className="diagram-mobile-action"
            disabled={processing}
            onClick={openMermaid}
          >
            <Code2 size={16} />
            从 Mermaid 插入
          </button>
          <button type="button" role="menuitem" disabled={!apiReady} onClick={fitCanvas}>
            <Scan size={16} />
            适应画布
          </button>
          <div className="ui-menu-separator" role="separator" />
          <button
            type="button"
            role="menuitem"
            disabled={processing}
            onClick={() => void run(() => exportFile("excalidraw"))}
          >
            <Download size={16} />
            下载可编辑文件
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={processing}
            onClick={() => void run(() => exportFile("svg"))}
          >
            <FileCode2 size={16} />
            导出 SVG
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={processing}
            onClick={() => void run(() => exportFile("png"))}
          >
            <FileImage size={16} />
            导出 PNG
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={processing}
            onClick={() => void run(copyReference)}
          >
            <Link size={16} />
            复制笔记引用
          </button>
          {research && (
            <button
              type="button"
              role="menuitem"
              disabled={processing}
              onClick={() => void run(saveToKnowledge)}
            >
              <NotebookPen size={16} />
              保存到知识库
            </button>
          )}
          <div className="ui-menu-separator" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="is-danger"
            disabled={processing}
            onClick={() => {
              setError("");
              setDeleting(true);
            }}
          >
            <Trash2 size={16} />
            删除图表
          </button>
        </ActionMenu>
      </AppToolbar>
      {(error || state.error) && (
        <div role="alert" className="diagram-alert">
          <span>{error || state.error}</span>
          {state.error && (
            <Button
              size="sm"
              onClick={() =>
                void run(async () => {
                  await draft.flush();
                })
              }
            >
              重试保存
            </Button>
          )}
          {error && (
            <IconButton label="关闭提示" onClick={() => setError("")}>
              <X size={15} />
            </IconButton>
          )}
        </div>
      )}
      <Toast
        notice={notice ? { message: notice, tone: "success" } : null}
        onDismiss={() => setNotice("")}
      />
      <div className="diagram-canvas" data-testid="diagram-canvas">
        <Excalidraw
          initialData={{
            ...initial.current,
            appState: {
              ...initial.current.appState,
              currentItemFontFamily: 2,
              currentItemRoughness: 0,
              currentItemStrokeColor: "#28394d",
              currentItemBackgroundColor: "transparent",
            },
            scrollToContent: true,
          }}
          excalidrawAPI={(value) => {
            api.current = value;
            setApiReady(true);
          }}
          onChange={onChange}
          theme={theme.resolved}
          langCode="zh-CN"
          name={state.document.title}
          handleKeyboardGlobally={false}
          viewModeEnabled={busy || !active}
          validateEmbeddable={() => false}
          UIOptions={{
            canvasActions: {
              loadScene: false,
              saveToActiveFile: false,
              export: false,
              saveAsImage: false,
              toggleTheme: false,
            },
          }}
        >
          <MainMenu>
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
            <MainMenu.DefaultItems.Help />
          </MainMenu>
        </Excalidraw>
      </div>
      {mermaid && (
        <MermaidComposer
          left={mermaid.left}
          onClose={() => setMermaid(null)}
          onApply={async (next) => {
            const { scene } = draft.getSnapshot().document;
            draft.apply(
              {
                ...scene,
                elements: [...scene.elements, ...next.elements],
                files: { ...scene.files, ...next.files },
              },
              mermaid.revision,
            );
            setMermaid(null);
            await run(() => draft.flush());
            api.current?.scrollToContent(next.elements, {
              fitToContent: true,
              animate: !reducedMotion,
            });
          }}
        />
      )}
      <Dialog open={deleting} onClose={() => setDeleting(false)} title="删除图表" closable={!busy}>
        <p>删除“{state.document.title}”？此操作会移除本机保存的图表。</p>
        {error && (
          <p className="diagram-dialog-error" role="alert">
            {error}
          </p>
        )}
        <div className="diagram-dialog-actions">
          <Button variant="ghost" disabled={busy} onClick={() => setDeleting(false)}>
            取消
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await store.remove(state.document.id, state.document.revision);
                setDeleting(false);
                onOverview();
              })
            }
          >
            删除图表
          </Button>
        </div>
      </Dialog>
    </>
  );
}
