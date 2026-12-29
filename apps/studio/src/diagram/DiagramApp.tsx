import "./assets";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AppToolbar,
  Button,
  AdaptiveOverlay,
  IconButton,
  useRuntime,
  useRuntimeActivity,
  useNavigation,
  useLocationSearch,
  useUpdateParticipant,
} from "@folio/react";
import { FolderOpen, Shapes, Upload, X } from "lucide-react";
import { workspaceServices } from "../workspace";
import type { DiagramDraft } from "@folio/diagram-core/store";
import { DrawingEditor } from "./DrawingEditor";
import { DrawingLibrary, Starters, type Starter } from "./DrawingLibrary";
import { MermaidComposer } from "./MermaidComposer";
import { createGraph, importFile } from "./scene";
import { architectureTemplate, flowTemplate } from "./templates";
import "@excalidraw/excalidraw/index.css";
import "./diagram.css";
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function DiagramApp() {
  const runtime = useRuntime(),
    active = useRuntimeActivity(),
    navigation = useNavigation(),
    search = useLocationSearch();
  const store = useMemo(() => workspaceServices(runtime).diagrams, [runtime]);
  const items = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [draft, setDraft] = useState<DiagramDraft | null>(null),
    [busy, setBusy] = useState(false);
  const [library, setLibrary] = useState(false),
    [composer, setComposer] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const params = new URLSearchParams(search);
  const id = params.get("diagram");
  const newCanvas = active && params.get("action") === "new";
  const creating = useRef(false);
  useEffect(() => {
    if (!newCanvas) {
      creating.current = false;
      return;
    }
    if (!ready || creating.current) return;
    creating.current = true;
    setBusy(true);
    setError("");
    void store
      .create("未命名图表")
      .then(
        (next) => {
          if (creating.current)
            navigation.navigate(
              `/diagram?diagram=${encodeURIComponent(next.getSnapshot().document.id)}`,
              true,
            );
        },
        (reason) => {
          setError(message(reason));
          if (creating.current) navigation.navigate("/diagram", true);
        },
      )
      .finally(() => setBusy(false));
  }, [ready, store, navigation, newCanvas]);
  const select = useCallback(
    (id: string) => {
      navigation.navigate(`/diagram?diagram=${encodeURIComponent(id)}`);
      setLibrary(false);
    },
    [navigation],
  );
  useEffect(() => {
    let live = true;
    void store.ready.then(
      () => {
        if (live) setReady(true);
      },
      (reason) => {
        if (live) setError(message(reason));
      },
    );
    return () => {
      live = false;
    };
  }, [store]);
  useEffect(() => {
    if (!active || !ready) return;
    if (!id) {
      setDraft(null);
      return;
    }
    if (draft?.getSnapshot().document.id === id) return;
    setDraft(null);
    setError("");
    let live = true;
    void store.open(id).then(
      (value) => {
        if (live) setDraft(value);
      },
      (reason) => {
        if (live) setError(message(reason));
      },
    );
    return () => {
      live = false;
    };
  }, [id, store, active, ready]);
  useUpdateParticipant({
    blocked: () => (busy ? "绘图正在处理，请稍后更新。" : null),
    save: () => store.flush(),
  });
  async function create(template: Starter = "blank") {
    if (template === "mermaid") {
      setComposer(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const scene =
        template !== "blank"
          ? await createGraph(template === "flow" ? flowTemplate : architectureTemplate)
          : undefined;
      const next = await store.create(
        template === "flow" ? "流程图" : template === "architecture" ? "系统架构" : "未命名图表",
        scene,
      );
      select(next.getSnapshot().document.id);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const next = await store.create(
        file.name.replace(/\.excalidraw$/i, "") || "导入的图表",
        await importFile(file),
      );
      select(next.getSnapshot().document.id);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="diagram-app" aria-label="绘图工作区" aria-busy={busy}>
      {draft ? (
        <DrawingEditor
          key={draft.getSnapshot().document.id}
          draft={draft}
          store={store}
          active={active}
          pending={busy}
          onLibrary={() => setLibrary((value) => !value)}
          onCreate={() => void create()}
          onImport={() => fileInput.current?.click()}
          onOverview={() => navigation.navigate("/diagram")}
        />
      ) : (
        <AppToolbar className="diagram-toolbar">
          <Shapes size={19} />
          <strong className="diagram-app-label">绘图</strong>
          <span className="diagram-toolbar-spacer" />
          <Button variant="ghost" size="sm" onClick={() => setLibrary(true)}>
            <FolderOpen size={16} />
            我的图表
          </Button>
        </AppToolbar>
      )}
      <input
        ref={fileInput}
        type="file"
        accept=".excalidraw,application/json"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void upload(file);
        }}
      />
      <AdaptiveOverlay
        open={library}
        onClose={() => setLibrary(false)}
        title="我的图表"
        closeLabel="关闭图表列表"
        className="diagram-library"
      >
        <DrawingLibrary
          items={items}
          selected={id}
          disabled={!ready || busy}
          onSelect={select}
          onCreate={() => void create()}
        />
      </AdaptiveOverlay>
      {error && (
        <div role="alert" className="diagram-alert">
          {error}
          <IconButton
            label="关闭提示"
            onClick={() => {
              setError("");
              if (!draft && id) navigation.navigate("/diagram", true);
            }}
          >
            <X size={15} />
          </IconButton>
        </div>
      )}
      {!draft &&
        (newCanvas || (id && !error) || !ready ? (
          !error && (
            <p className="diagram-loading" role="status">
              正在打开画布…
            </p>
          )
        ) : (
          <section className="diagram-welcome" aria-labelledby="diagram-heading">
            <div className="diagram-index">
              <div className="diagram-list-header">
                <h1 id="diagram-heading">新建图表</h1>
                <Button
                  variant="default"
                  aria-label="导入图表"
                  title="导入 .excalidraw"
                  disabled={busy}
                  onClick={() => fileInput.current?.click()}
                >
                  <Upload size={16} /> 导入图表
                </Button>
              </div>
              <Starters disabled={busy} onCreate={(type) => void create(type)} />
              {busy && <p role="status">正在准备画布…</p>}
              {items.length > 0 && (
                <DrawingLibrary items={items} onSelect={select} disabled={busy} />
              )}
            </div>
          </section>
        ))}
      {composer && (
        <MermaidComposer
          onClose={() => setComposer(false)}
          onApply={async (scene) => {
            setBusy(true);
            try {
              const next = await store.create("Mermaid 图表", scene);
              select(next.getSnapshot().document.id);
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </main>
  );
}
