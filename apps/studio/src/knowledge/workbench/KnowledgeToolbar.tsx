import { useMemo, useState } from "react";
import { PwaInstallDialog } from "../../pwa/PwaInstallDialog";
import { pwaForApp } from "../../pwa/apps";
import { AppToolbar, Button, IconButton } from "@folio/react";
import {
  ArchiveRestore,
  BookOpenText,
  CalendarDays,
  SlidersHorizontal,
  ChevronLeft,
  Download,
  Folder,
  FolderPlus,
  History,
  LocateFixed,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { SyncStatus } from "../sync/syncPopover";
import { pendingSyncItems } from "../sync/syncFeedback";
import { toggleFavorite } from "./workbench";
import { locateNote } from "./useLocateNote";
import { NoteTabs } from "./NoteTabs";
import { NoteActionsMenu } from "./NoteActionsMenu";
import type { KnowledgeWorkbench } from "./useKnowledgeWorkbench";

export function KnowledgeToolbar({ controller }: { controller: KnowledgeWorkbench }) {
  const [installationOpen, setInstallationOpen] = useState(false);
  const {
    mobile,
    busy,
    setPanel,
    focusMode,
    setFocusMode,
    setAddingCollection,
    setConfirmDelete,
    setTreeEdit,
    setMoveTarget,
    setSwitcher,
    input,
    showHome,
    note,
    workbench,
    run,
    go,
    flushEditor,
    create,
    sync,
    syncing,
    importResearch,
    exportAll,
    exportNote,
    exportMarkdown,
    locked,
    favorite,
  } = controller;
  return (
    <>
      <AppToolbar className="knowledge-toolbar">
        {installationOpen && (
          <PwaInstallDialog
            app={pwaForApp("knowledge")!}
            open
            onClose={() => setInstallationOpen(false)}
            onBackup={exportAll}
          />
        )}
        {controller.listOpen ? (
          <>
            <h1>笔记</h1>
            <Button
              variant="ghost"
              className="kn-daily"
              aria-label="今日日记"
              title="今日日记"
              disabled={busy}
              onClick={() => void run(controller.openDaily)}
            >
              <CalendarDays size={17} />
              {!mobile && "今日日记"}
            </Button>
            {(controller.notes.length > 0 ||
              controller.state.folders.length > 0 ||
              !!controller.treeEdit ||
              !!controller.collection ||
              !!controller.query) && (
              <Button
                className="knowledge-create"
                variant="primary"
                aria-label="新建笔记"
                disabled={busy}
                onClick={() => void run(create)}
              >
                <Plus size={16} />
                {mobile ? "新建" : "新建笔记"}
              </Button>
            )}
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              className="kn-back"
              aria-label="返回笔记库"
              title="返回笔记库 · Ctrl/⌘+B"
              onClick={controller.openHome}
            >
              <ChevronLeft size={19} />
              笔记
            </Button>
          </>
        )}
        {(!mobile || (!controller.listOpen && !focusMode)) && <NoteTabs controller={controller} />}
        {controller.listOpen && <KnowledgeSaveStatus controller={controller} />}
        {note && (
          <>
            <div ref={controller.setToolbarSlot} className="knowledge-document-toolbar" />
            {!mobile && (
              <IconButton
                className="knowledge-context-action"
                label={controller.contextOpen ? "收起上下文栏" : "展开上下文栏"}
                title="大纲、链接与属性"
                aria-pressed={controller.contextOpen}
                onClick={controller.toggleContext}
              >
                {controller.contextOpen ? (
                  <PanelRightClose size={17} />
                ) : (
                  <PanelRightOpen size={17} />
                )}
              </IconButton>
            )}
            {focusMode && (
              <IconButton
                label="退出专注模式"
                title="退出专注模式"
                onClick={() => setFocusMode(false)}
              >
                <Minimize2 size={17} />
              </IconButton>
            )}
          </>
        )}
        <NoteActionsMenu
          actions={[
            {
              label: "安装与离线",
              group: "应用设置",
              icon: <Download size={15} />,
              run: () => setInstallationOpen(true),
            },
            {
              label: "写作工具",
              icon: <SlidersHorizontal size={15} />,
              hidden: !note,
              run: () => controller.setToolsOpen(true),
            },
            {
              hidden: !note,
              label: focusMode ? "退出专注模式" : "专注模式",
              icon: <Maximize2 size={15} />,
              run: () => setFocusMode(!focusMode),
            },
            {
              label: "新建笔记",
              // While writing on a desktop this is the only visible way to start another note.
              ...(note && !mobile ? {} : { group: "笔记库管理" as const }),
              icon: <Plus size={15} />,
              disabled: busy,
              run: () => void run(create),
            },
            {
              label: "搜索与切换笔记",
              group: "笔记库管理",
              icon: <Search size={15} />,
              run: () => setSwitcher({ query: "" }),
            },
            {
              label: "新建目录",
              group: "笔记库管理",
              icon: <FolderPlus size={15} />,
              run: () =>
                go(async () => {
                  await flushEditor();
                  if (note) await showHome();
                  controller.clearFilters();
                  controller.setSummary(false);
                  setTreeEdit({ kind: "create", parent: "", path: "" });
                }),
            },
            {
              group: "笔记库管理",
              label: "新建集合",
              icon: <Plus size={15} />,
              run: () =>
                go(async () => {
                  await flushEditor();
                  if (note) await showHome();
                  setAddingCollection(true);
                }),
            },
            {
              label: "导入 Markdown",
              group: "笔记库管理",
              icon: <Upload size={15} />,
              separator: true,
              run: () => input.current?.click(),
            },
            {
              label: "从资料集合导入",
              group: "笔记库管理",
              icon: <BookOpenText size={15} />,
              disabled: busy,
              run: () => void run(importResearch),
            },
            {
              label: "导出全部笔记",
              group: "笔记库管理",
              icon: <Download size={15} />,
              disabled: busy,
              run: () => void run(exportAll),
            },
            {
              label: "恢复 ZIP 备份",
              group: "笔记库管理",
              icon: <Upload size={15} />,
              disabled: busy || syncing,
              run: () => setPanel("restore"),
            },
            {
              label: "导出 Markdown 附件包",
              group: "笔记库管理",
              icon: <Download size={15} />,
              disabled: busy,
              run: () => void run(exportMarkdown),
            },
            {
              label: favorite ? "取消收藏" : "收藏当前笔记",
              icon: <Star size={15} />,
              hidden: !note,
              separator: true,
              run: () => note && workbench.setState((current) => toggleFavorite(current, note.id)),
            },
            {
              label: "定位当前笔记",
              icon: <LocateFixed size={15} />,
              hidden: !note,
              run: () => locateNote(controller),
            },
            {
              label: "移动笔记",
              icon: <Folder size={15} />,
              hidden: !note,
              disabled: locked,
              run: () => note && setMoveTarget({ noteId: note.id }),
            },
            {
              label: "导出这篇笔记",
              ...(mobile ? { group: "笔记库管理" as const } : {}),
              icon: <Download size={15} />,
              hidden: !note,
              disabled: busy,
              run: () => void run(exportNote),
            },
            {
              label: "版本历史",
              icon: <History size={15} />,
              run: () => setPanel("history"),
            },
            {
              label: "回收站",
              // 正文页的菜单只放这篇笔记的操作，避免与「删除」并排混淆。
              ...(note ? { group: "笔记库管理" as const, separator: true } : {}),
              icon: <ArchiveRestore size={15} />,
              run: () => setPanel("trash"),
            },
            {
              label: "同步设置",
              group: "应用设置",
              icon: <Settings2 size={15} />,
              separator: true,
              run: () => setPanel("sync"),
            },
            {
              label: "立即同步",
              group: "应用设置",
              icon: <RefreshCw size={15} />,
              disabled: syncing || busy,
              run: () => void sync(),
            },
            {
              label: "删除",
              icon: <Trash2 size={15} />,
              separator: true,
              danger: true,
              hidden: !note,
              disabled: locked,
              run: () => note && setConfirmDelete(note.id),
            },
          ]}
        />
      </AppToolbar>
    </>
  );
}

export function KnowledgeSaveStatus({ controller }: { controller: KnowledgeWorkbench }) {
  const pendingItems = useMemo(() => pendingSyncItems(controller.state), [controller.state]);
  const local =
    controller.draftStatus?.noteId === controller.note?.id
      ? (controller.draftStatus ?? undefined)
      : undefined;
  return (
    <div className="knowledge-status" data-testid="knowledge-status">
      <SyncStatus
        facts={{
          error: "",
          conflicts: controller.state.conflicts.length,
          hasTarget: !!controller.state.sync.target,
          pending: controller.pending,
          lastSyncedAt: controller.state.sync.lastSyncedAt,
          syncing: controller.syncing,
          hasToken: !!controller.token.trim(),
          feedback: controller.syncFeedback,
          ...(local ? { local } : {}),
        }}
        auto={controller.auto}
        target={controller.state.sync.target}
        pendingItems={pendingItems}
        onToggleAuto={controller.setAuto}
        onSync={() => void controller.sync()}
        onRetrySave={() => void controller.run(controller.flushEditor)}
        onOpenSettings={() => controller.setPanel("sync")}
        onViewConflicts={() => controller.setPanel("conflicts")}
      />
    </div>
  );
}
