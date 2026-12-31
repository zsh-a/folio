import {
  hasOpenOverlay,
  type ContextMenuAction,
  useAdaptiveLayout,
  useRuntime,
  useRuntimeActivity,
  useUpdateParticipant,
  protectLocalData,
} from "@folio/react";
import { useCommandSource, useHasCommandCenter } from "../../components/commands/context";
import { useCredential } from "../sync/useCredential";
import { knowledgeCredentialId } from "../sync/credential";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  FileText,
  Folder,
  FolderPlus,
  Pencil,
  Plus,
  SquareArrowOutUpRight,
  Star,
  Trash2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { workspaceServices } from "../../workspace";
import { KNOWLEDGE_PATH } from "../../shell/host-manifests";
import { pendingCount } from "@folio/knowledge-core/model";
import { noteMarkdown } from "@folio/knowledge-core/files";
import { writeMarkdownArchive } from "../storage/backup";
import { attachmentReferences } from "@folio/knowledge-core/attachmentModel";
import { createKnowledgeActions } from "../notes/actions";
import { useKnowledgeSync } from "../sync/useKnowledgeSync";
import { useAutoSync } from "../sync/useAutoSync";
import { type EditorHandle } from "../editor/NoteEditor";
import type { LocalSaveStatus } from "../sync/syncPopover";
import { matchOffset } from "../discovery/search";
import { useLibrary } from "./useLibrary";
import { EditorSessions } from "../editor/editorSessions";
import { resolveNoteLink, splitNoteTarget } from "@folio/knowledge-core/markdownAnalysis";
import { useRelations } from "../relations/useRelations";
import { useAdaptiveWorkbench } from "./useAdaptiveWorkbench";
import { useWorkbench } from "./useWorkbench";
import { openNote, revealFolder, toggleFavorite } from "./workbench";
import { knowledgePaletteActions } from "./knowledgePalette";
import { type TreeDrag, type TreeTarget } from "./NoteFileTree";
import { normalizeFolderPath, notePath, parentPath, pathKey } from "@folio/knowledge-core/paths";
import { showUndoToast } from "@folio/react";
import { type MoveTarget } from "./NoteMove";
export function useKnowledgeWorkbench() {
  const services = useRuntime(),
    active = useRuntimeActivity(),
    layout = useAdaptiveLayout(),
    navigate = useNavigate();
  const store = useMemo(() => workspaceServices(services).knowledge, [services]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [draftStatus, setDraftStatus] = useState<LocalSaveStatus | null>(null);
  useUpdateParticipant({
    blocked: () =>
      !ready || busy || store.syncing ? "笔记正在加载、保存或同步，请完成后再更新。" : null,
    save: () => store.flush(),
  });
  const [panel, setPanel] = useState<"sync" | "history" | "trash" | "restore" | "conflicts" | null>(
    null,
  );
  // 专注模式：外壳持有，命令面板与 Esc 才能开关；渲染成 data-focus-mode 供样式收起 chrome。
  const [focusMode, setFocusMode] = useState(false);
  const credential = useCredential(knowledgeCredentialId(state.sync.target));
  const token = credential.value;
  const [auto, setAuto] = useAutoSync(state.sync.target, setError);
  const [collectionName, setCollectionName] = useState(""),
    [addingCollection, setAddingCollection] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [treeMenu, setTreeMenu] = useState<{
    x: number;
    y: number;
    target: TreeTarget;
    trigger: HTMLElement;
  } | null>(null);
  const [treeEdit, setTreeEdit] = useState<{
    kind: "create" | "rename";
    parent: string;
    path: string;
  } | null>(null);
  const [folderDelete, setFolderDelete] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<MoveTarget | null>(null);
  const [sessions] = useState(() => new EditorSessions());
  const [switcher, setSwitcher] = useState<{ query: string; heading?: string } | null>(null);
  const [target, setTarget] = useState<{
    id: string;
    heading?: string;
    offset?: number;
    sequence: number;
  } | null>(null);
  const editor = useRef<EditorHandle>(null),
    input = useRef<HTMLInputElement>(null),
    search = useRef<HTMLInputElement>(null);
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  // Focus a real input during storage and route changes, including the first IME composition.
  const [creation, setCreation] = useState<{
    title: string;
    id?: string;
    composing?: boolean;
  } | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef(new Map<string, number>());
  const routeNoteId = useRouterState({
    select: (s) => (s.location.search as { note?: string }).note,
  });
  // Other workspaces own the URL while Notes is hidden. Keep the mounted
  // editor and its save guard until an active Notes route changes selection.
  const retainedNoteId = useRef(routeNoteId);
  useLayoutEffect(() => {
    if (active) retainedNoteId.current = routeNoteId;
  }, [active, routeNoteId]);
  const selectedId = active ? routeNoteId : retainedNoteId.current;
  const notes = useMemo(
    () =>
      Object.values(state.notes).sort(
        (a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id),
      ),
    [state.notes],
  );
  useEffect(() => {
    if (ready && notes.length > 0) void protectLocalData();
  }, [ready, notes.length]);
  const request = useRouterState({
    select: (s) => (s.location.search as { action?: string }).action,
  });
  const handled = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!active || !request) {
      handled.current = undefined;
      return;
    }
    if (!ready || handled.current === request) return;
    handled.current = request;
    const finish = (note?: string) =>
      navigate({ to: KNOWLEDGE_PATH, search: note ? { note } : {}, replace: true });
    if (request === "sync" || request === "restore") {
      setPanel(request);
      void finish(selectedId);
    } else if (request === "new") {
      setCreation({ title: "" });
      void (async () => {
        await editor.current?.flush();
        const id = await createKnowledgeActions(
          store,
          workspaceServices(services).research,
          async () => {},
        ).create(null);
        if (handled.current === request) {
          await finish(id);
          setCreation((current) => current && { ...current, id });
        } else setCreation(null);
      })().catch((reason) => {
        setCreation(null);
        setError(String(reason));
        if (handled.current === request) void finish(selectedId);
      });
    }
  }, [active, request, selectedId, ready, store, services, navigate]);
  const note =
    selectedId && Object.hasOwn(state.notes, selectedId) ? state.notes[selectedId] : undefined;
  const creating = creation && (!creation.id || creation.composing || !note) ? creation : null;
  useLayoutEffect(() => {
    if (!creation?.id || creating) return;
    if (note?.id === creation.id) editor.current?.startWriting(creation.title);
    setCreation(null);
  }, [creation, creating, note?.id]);

  const workbench = useWorkbench(ready ? note?.id : undefined);
  const adaptive = useAdaptiveWorkbench({
    layout,
    workbench,
    noteId: note?.id,
    focusMode,
    creating: !!creating,
    ready,
    active,
  });
  const { listOpen, contextOpen, setContextOpen } = adaptive;
  const toggleContext = () => {
    setFocusMode(false);
    setContextOpen(!contextOpen);
  };
  useLayoutEffect(() => {
    if (listOpen) setFocusMode(false);
  }, [listOpen]);
  useLayoutEffect(() => {
    if (active && note && content.current)
      content.current.scrollTop = scrollPositions.current.get(note.id) ?? 0;
  }, [active, note?.id]);
  useEffect(() => {
    let live = true;
    void store.ready.then(
      () => {
        if (live) {
          setError("");
          setReady(true);
        }
      },
      (reason) => {
        if (live) setError(String(reason));
      },
    );
    return () => {
      live = false;
    };
  }, [store]);
  const relations = useRelations(state.notes, note?.id);
  const library = useLibrary(notes, state.notes, workbench.state);
  const { query, collection, setQuery, setView, setTag } = library;
  const pending = pendingCount(state);
  const run = async (action: () => Promise<void>) => {
    if (busy || !ready) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };
  // 导航类动作不占全局忙碌位，双击打开标签不会被单击的进行中操作拦下。
  const go = (action: () => Promise<void>) => {
    void action().catch((reason) => setError(String(reason)));
  };
  const select = async (id: string, open = false) => {
    await editor.current?.flush();
    if (open) workbench.setState((current) => openNote(current, id));
    await navigate({ to: KNOWLEDGE_PATH, search: { note: id } });
    setConfirmDelete(null);
  };
  const flushEditor = useCallback(async () => {
    await editor.current?.flush();
  }, []);
  const treeToast = (links: number, undo: () => Promise<void>, text: string) =>
    showUndoToast(links ? `${text}并更新 ${links} 处链接` : text, () => {
      void run(undo);
    });
  async function commitTreeEdit(value: string) {
    const edit = treeEdit;
    setTreeEdit(null);
    const name = value.trim();
    if (!edit || !name) return;
    await run(async () => {
      if (edit.kind === "create") {
        const path = normalizeFolderPath(edit.parent ? `${edit.parent}/${name}` : name);
        await store.saveFolder(path);
        workbench.setState((current) => revealFolder(current, path));
        showUndoToast(`已新建目录「${name}」`, () => {
          void run(() => store.removeFolders([path]));
        });
      } else {
        const dest = normalizeFolderPath(
          parentPath(edit.path) ? `${parentPath(edit.path)}/${name}` : name,
        );
        if (pathKey(dest) === pathKey(edit.path)) return;
        const moved = await store.moveFolder(edit.path, dest);
        treeToast(moved.links, moved.undo, "已重命名目录");
      }
    });
  }
  async function dropMove(payload: TreeDrag, destination: string) {
    const snapshot = store.getSnapshot();
    await run(async () => {
      if (payload.kind === "folder") {
        const name = payload.path.split("/").at(-1)!;
        const dest = destination ? `${destination}/${name}` : name;
        if (
          pathKey(dest).startsWith(`${pathKey(payload.path)}/`) ||
          pathKey(dest) === pathKey(payload.path)
        )
          return;
        const moved = await store.moveFolder(payload.path, dest);
        treeToast(moved.links, moved.undo, "已移动目录");
      } else {
        const target = snapshot.notes[payload.id];
        if (!target) return;
        const dest = `${destination ? `${destination}/` : ""}${notePath(target).split("/").at(-1)!}`;
        if (pathKey(dest) === pathKey(notePath(target))) return;
        const moved = await store.moveNotes({ [payload.id]: dest });
        treeToast(moved.links, moved.undo, "已移动笔记");
      }
    });
  }
  async function removeFolder(path: string) {
    await run(async () => {
      const removed = await store.deleteFolder(path);
      treeToast(removed.links, removed.undo, "已删除目录");
    });
  }
  const treeItems = (target: TreeTarget): ContextMenuAction[] =>
    target.kind === "root"
      ? [
          {
            id: "add-folder",
            label: "新建目录",
            icon: <FolderPlus size={15} />,
            run: () => setTreeEdit({ kind: "create", parent: "", path: "" }),
          },
          {
            id: "add-note",
            label: "新建笔记",
            icon: <Plus size={15} />,
            run: () => void run(create),
          },
        ]
      : target.kind === "folder"
        ? [
            {
              id: "add-folder-note",
              label: "在此目录新建笔记",
              icon: <Plus size={15} />,
              disabled: busy,
              run: () => void run(() => create("", target.path)),
            },
            {
              id: "add-subfolder",
              label: "新建子目录",
              icon: <FolderPlus size={15} />,
              run: () => {
                workbench.setState((current) => revealFolder(current, target.path));
                setTreeEdit({ kind: "create", parent: target.path, path: "" });
              },
            },
            {
              id: "rename-folder",
              label: "重命名目录",
              icon: <Pencil size={15} />,
              run: () =>
                setTreeEdit({ kind: "rename", parent: parentPath(target.path), path: target.path }),
            },
            {
              id: "move-folder",
              label: "移动到…",
              icon: <Folder size={15} />,
              run: () => setMoveTarget({ folder: target.path }),
            },
            {
              id: "delete-folder",
              label: "删除目录",
              icon: <Trash2 size={15} />,
              danger: true,
              run: () => {
                const count = notes.filter((item) =>
                  pathKey(notePath(item)).startsWith(`${pathKey(target.path)}/`),
                ).length;
                if (count) setFolderDelete(target.path);
                else void removeFolder(target.path);
              },
            },
          ]
        : [
            {
              id: "open",
              label: "打开",
              icon: <FileText size={15} />,
              run: () =>
                go(async () => {
                  await select(target.id);
                }),
            },
            {
              id: "add-tab",
              label: "加入打开列表",
              icon: <SquareArrowOutUpRight size={15} />,
              run: () => go(() => select(target.id, true)),
            },
            {
              id: "rename",
              label: "重命名",
              icon: <Pencil size={15} />,
              run: () =>
                go(async () => {
                  if (target.id !== note?.id) await select(target.id);
                  requestAnimationFrame(() => editor.current?.editTitle());
                }),
            },
            {
              id: "move",
              label: "移动到…",
              icon: <Folder size={15} />,
              run: () => setMoveTarget({ noteId: target.id }),
            },
            {
              id: "favorite",
              label: workbench.state.favorites.includes(target.id) ? "取消收藏" : "收藏",
              icon: <Star size={15} />,
              run: () => workbench.setState((current) => toggleFavorite(current, target.id)),
            },
            {
              id: "delete",
              label: "删除",
              icon: <Trash2 size={15} />,
              danger: true,
              disabled: locked,
              run: () => setConfirmDelete(target.id),
            },
          ];
  const actions = useMemo(
    () => createKnowledgeActions(store, workspaceServices(services).research, flushEditor),
    [store, services.metadata, flushEditor],
  );
  const openDaily = async () => {
    await select(await actions.daily(), true);
    library.clearFilters();
  };
  const create = async (title = "", folder = "") => {
    setCreation({ title });
    try {
      const id = await actions.create(collection || null, title, folder);
      await select(id, true);
      if (folder) workbench.setState((current) => revealFolder(current, folder));
      setQuery("");
      setTag("");
      setView("all");
      if (folder) library.setSummary(false);
      setCreation((current) => current && { ...current, id });
    } catch (reason) {
      setCreation(null);
      throw reason;
    }
  };
  const openResult = (id: string, open = false) =>
    go(async () => {
      await select(id, open);
      const latest = store.getSnapshot().notes[id];
      if (query.trim() && latest)
        setTarget((old) => ({
          id,
          offset: matchOffset(latest, query),
          sequence: (old?.sequence ?? 0) + 1,
        }));
    });
  async function openLink(value: string, offset?: number) {
    await flushEditor();
    const matches = resolveNoteLink(Object.values(store.getSnapshot().notes), value, note?.id);
    const { name, heading } = splitNoteTarget(value);
    if (matches.length === 1) {
      await select(matches[0]!.id, true);
      setTarget((old) => ({
        id: matches[0]!.id,
        heading,
        ...(offset === undefined ? {} : { offset }),
        sequence: (old?.sequence ?? 0) + 1,
      }));
    } else {
      setSwitcher({ query: name, heading });
    }
  }
  // 同步钩子只请求“同步”入口；已有冲突时直达冲突面板，不再重复弹设置。
  const openSyncPanel = useCallback(
    (value: "sync") => {
      if (value === "sync" && store.getSnapshot().conflicts.length) setPanel("conflicts");
      else setPanel(value);
    },
    [store],
  );
  const { sync, syncing, syncFeedback, onConnected, onSyncFailure, onSyncProgress } =
    useKnowledgeSync({
      store,
      ready,
      token,
      auto,
      paused: panel === "sync",
      active,
      flush: flushEditor,
      setMessage,
      setPanel: openSyncPanel,
    });
  async function importResearch() {
    const count = await actions.importResearch();
    setMessage(`已导入资料集合中的 ${count} 条摘录；已有条目保留原笔记`);
  }
  async function exportAll() {
    download(await actions.exportBackup(), "folio-knowledge.zip");
  }
  async function exportNote() {
    await flushEditor();
    const saved = note ? store.getSnapshot().notes[note.id] : undefined;
    if (saved && attachmentReferences(saved.body).length) {
      download(
        await writeMarkdownArchive(
          {
            notes: { [saved.id]: saved },
            collections: state.collections,
            folders: [],
            attachments: store.getSnapshot().attachments,
          },
          store.attachments,
        ),
        `${saved.title || "未命名笔记"}.zip`,
      );
    } else if (saved)
      download(
        new Blob([noteMarkdown(saved)], { type: "text/markdown;charset=utf-8" }),
        `${saved.title || "未命名笔记"}.md`,
      );
  }
  async function exportMarkdown() {
    await flushEditor();
    download(
      await writeMarkdownArchive(store.getSnapshot(), store.attachments),
      "folio-knowledge-markdown.zip",
    );
  }

  const locked = !!note && state.conflicts.some((c) => c.kind === "note" && c.key === note.id);
  const favorite = !!note && workbench.state.favorites.includes(note.id);
  async function showHome() {
    setFocusMode(false);
    await navigate({ to: KNOWLEDGE_PATH, search: {} });
    if (content.current) content.current.scrollTop = 0;
  }
  const openHome = () =>
    go(async () => {
      await flushEditor();
      await showHome();
    });
  function toggleList() {
    if (note) openHome();
    else if (adaptive.previousId && Object.hasOwn(state.notes, adaptive.previousId))
      go(() => select(adaptive.previousId!));
    else search.current?.focus();
  }
  const embedded = useHasCommandCenter();
  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    const key = event.key.toLowerCase();
    const mod = event.ctrlKey || event.metaKey;
    if (
      mod &&
      (key === "o" || key === "k") &&
      document.querySelector(".knowledge-switcher[data-open]")
    ) {
      event.preventDefault();
      event.stopPropagation();
      setSwitcher(null);
      return;
    }
    if (hasOpenOverlay()) return;
    if (mod && (key === "o" || (key === "k" && !embedded))) {
      event.preventDefault();
      event.stopPropagation();
      setSwitcher({ query: "" });
      return;
    }
    if (
      mod &&
      key === "b" &&
      !event.altKey &&
      !event.shiftKey &&
      !(event.target instanceof Element && event.target.closest(".knowledge-body"))
    ) {
      event.preventDefault();
      event.stopPropagation();
      toggleList();
      return;
    }
    if (event.key === "Escape" && focusMode) {
      event.preventDefault();
      setFocusMode(false);
    }
  });
  useEffect(() => {
    if (!active || !ready) return;
    window.addEventListener("keydown", onShortcut, { capture: true });
    return () => window.removeEventListener("keydown", onShortcut, { capture: true });
  }, [active, ready]);
  const paletteActions = knowledgePaletteActions({
    note,
    locked,
    newTargetHint: collection
      ? `「${state.collections[collection]?.name ?? "所选集合"}」`
      : "「未归类」",
    tabCount: workbench.state.tabs.length,
    focusMode,
    toggleContext,
    setWorkbench: workbench.setState,
    setFocusMode,
    run,
    create,
    openDaily,
    editTitle: () => editor.current?.editTitle(),
    flushEditor,
    exportNote,
    importResearch,
    exportAll,
    openPanel: setPanel,
    toggleList,
    moveNote: (id) => setMoveTarget({ noteId: id }),
    confirmDelete: setConfirmDelete,
    importMarkdown: () => input.current?.click(),
  });

  useCommandSource("knowledge", active && ready, paletteActions, setError);
  return {
    draftStatus,
    setDraftStatus,
    services,
    active,
    ...adaptive,
    navigate,
    store,
    state,
    ready,
    setReady,
    error,
    setError,
    message,
    setMessage,
    busy,
    ...library,
    openDaily,
    openHome,
    panel,
    setPanel,
    focusMode,
    toggleContext,
    setFocusMode,
    token,
    auto,
    setAuto,
    collectionName,
    setCollectionName,
    addingCollection,
    setAddingCollection,
    confirmDelete,
    setConfirmDelete,
    treeMenu,
    setTreeMenu,
    treeEdit,
    setTreeEdit,
    folderDelete,
    setFolderDelete,
    moveTarget,
    setMoveTarget,
    sessions,
    switcher,
    setSwitcher,
    target,
    setTarget,
    editor,
    creating,
    updateCreation: (patch: { title?: string; composing?: boolean }) =>
      setCreation((current) => current && { ...current, ...patch }),
    input,
    search,
    toolbarSlot,
    setToolbarSlot,
    toolsOpen,
    setToolsOpen,
    content,
    scrollPositions,
    showHome,
    notes,
    note,
    workbench,
    relations,
    pending,
    run,
    go,
    select,
    flushEditor,
    commitTreeEdit,
    dropMove,
    removeFolder,
    treeItems,
    actions,
    create,
    openResult,
    openLink,
    sync,
    syncing,
    syncFeedback,
    onConnected,
    onSyncFailure,
    onSyncProgress,
    importResearch,
    exportAll,
    exportNote,
    exportMarkdown,
    locked,
    favorite,
    paletteActions,
  };
}

export type KnowledgeWorkbench = ReturnType<typeof useKnowledgeWorkbench>;

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}
