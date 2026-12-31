import {
  useDeferredValue,
  useMemo,
  useEffect,
  useLayoutEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ListChecks, Heading2, Paperclip, Quote, X } from "lucide-react";
import { type KnowledgeNote, type KnowledgeCollection } from "@folio/knowledge-core/model";
import { MarkdownEditor, type MarkdownEditorHandle } from "./MarkdownEditor";
import type { EditorSessions } from "./editorSessions";
import { analyzeMarkdownAsync } from "../notes/markdownAnalysisClient";
import { linkKey, WINDOWED_MARKDOWN_LENGTH } from "@folio/knowledge-core/markdownAnalysis";
import type { Relations } from "../relations";
import { NoteContext } from "./NoteContext";
import { NoteProperties, NoteMetadata } from "./NoteProperties";
import { PanelResizer } from "../workbench/PanelResizer";
import { CONTEXT_MAX_WIDTH, CONTEXT_MIN_WIDTH } from "../workbench/workbench";
import { fillTemplate } from "./format";
import type { KnowledgeStore } from "@folio/knowledge-core/store";
import { useNoteDraft } from "./useNoteDraft";
import { useViewPosition } from "./useOutlineFollow";
import { NoteRename } from "./NoteRename";
import type { LiveRename } from "./liveRename";
import { useReadingSettings } from "./useReadingSettings";
import {
  Button,
  IconButton,
  AdaptiveOverlay,
  useAdaptiveLayout,
  useNavigation,
  useUpdateParticipant,
} from "@folio/react";
import { useNoteAttachments } from "../attachments/useNoteAttachments";
import { NoteAttachmentOverlays } from "../attachments/NoteAttachmentOverlays";
import { NoteAttachmentList } from "../attachments/NoteAttachmentList";
import { AttachmentDocumentPreview } from "../attachments/AttachmentDocumentPreview";
import { isPlainTextAttachment } from "@folio/knowledge-core/attachmentPlainText";
import type { LocalSaveStatus } from "../sync/syncPopover";
import { WritingTools } from "./WritingTools";
import { useMarkdownFacts } from "./useMarkdownFacts";
import { revealReadingHeading, NoteReadingView } from "./NoteReadingView";

export interface EditorHandle {
  startWriting(title: string): void;
  editTitle(): void;
  flush(): Promise<void>;
}

type EditorView = "edit" | "source" | "read";

export function NoteEditor({
  note,
  store,
  collections,
  locked,
  editorRef,
  sessions,
  notes,
  relations,
  onOpenLink,
  target,
  focusMode,
  contextOpen,
  contextDrawer: narrow,
  onContextOpenChange,
  onMove,
  contextWidth,
  onContextWidthChange,
  toolbarSlot,
  toolsOpen,
  onToolsOpen,
  onSaveStatusChange,
  saveStatus,
  citations,
}: {
  note: KnowledgeNote;
  store: KnowledgeStore;
  collections: KnowledgeCollection[];
  locked: boolean;
  editorRef: Ref<EditorHandle>;
  sessions: EditorSessions;
  notes: readonly KnowledgeNote[];
  relations: Relations;
  onOpenLink: (target: string, offset?: number) => void;
  target: { id: string; heading?: string; offset?: number; sequence: number } | null;
  /** 专注模式由外壳持有，以便命令面板与 Esc 也能开关。 */
  focusMode: boolean;
  /** 上下文栏形态与宽度由外壳（工作台偏好）持有，刷新后保持。 */
  contextOpen: boolean;
  contextDrawer: boolean;
  onContextOpenChange: (open: boolean) => void;
  onMove: () => void;
  contextWidth: number | null;
  onContextWidthChange: (width: number | null) => void;
  /** 编辑/阅读切换与写作设置挂到应用工具栏，正文区不再重复一条工具栏。 */
  toolbarSlot: HTMLElement | null;
  toolsOpen: boolean;
  onToolsOpen: (open: boolean) => void;
  onSaveStatusChange?: (status: LocalSaveStatus) => void;
  saveStatus: ReactNode;
  citations?: ReactNode;
}) {
  const navigation = useNavigation();
  const mobile = useAdaptiveLayout() === "compact";
  const [tagEntry, setTagEntry] = useState<string | null>(null);
  const [contextView, setContextView] = useState<
    "outline" | "links" | "properties" | "attachments"
  >("outline");
  const snapshot = useNoteDraft(note, store, locked);
  const { controller, note: draft, error } = snapshot;
  const renamePending = snapshot.proposedTitle !== null;
  useLayoutEffect(() => {
    onSaveStatusChange?.({
      noteId: note.id,
      dirty: snapshot.dirty,
      error,
      renamePending,
    });
  }, [onSaveStatusChange, note.id, snapshot.dirty, error, renamePending]);
  const { flush, change, initialError } = controller;
  const [view, setView] = useState<EditorView>("edit");
  function selectView(next: EditorView) {
    if (view !== next) saveViewPosition();
    setView(next);
  }
  const { settings } = useReadingSettings();
  const [navigationError, setNavigationError] = useState("");
  const source = useRef<MarkdownEditorHandle>(null);
  const reading = useRef<HTMLElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const rename = useRef<LiveRename>(null);
  const deferred = useDeferredValue(draft.body);
  const body = view === "read" ? draft.body : deferred;
  const { source: analyzedBody, facts } = useMarkdownFacts(body, view === "read");
  const pending =
    view === "read" && body.length >= WINDOWED_MARKDOWN_LENGTH && analyzedBody !== body;
  const { analysis, attachments: refs, characters } = facts;
  const saveViewPosition = useViewPosition(host, analysis.headings, analyzedBody, view, pending);
  const attachments = useNoteAttachments(controller, store);
  const { attachmentStatus, setAttachmentStatus, openAttachment, menuAttachment } = attachments;
  async function flushForNavigation() {
    await source.current?.flushAttachments();
    await rename.current?.settle();
    await controller.flushForNavigation();
  }
  useUpdateParticipant({
    blocked: () => (attachmentStatus.busy ? "附件正在保存，请完成后再更新。" : null),
    save: flushForNavigation,
  });
  useImperativeHandle(
    editorRef,
    () => ({
      flush: flushForNavigation,
      editTitle() {
        setView("edit");
        requestAnimationFrame(() =>
          host.current?.querySelector<HTMLTextAreaElement>(".knowledge-title")?.focus(),
        );
      },
      startWriting(title) {
        if (title) controller.changeTitle(title);
        host.current
          ?.querySelector<HTMLElement>(".knowledge-title")
          ?.focus({ preventScroll: true });
      },
    }),
    [controller],
  );

  function reveal(offset: number) {
    if (view === "read") revealReadingHeading(reading.current, offset);
    else source.current?.reveal(offset);
  }
  useEffect(() => {
    if (!target || target.id !== note.id) return;
    const abort = new AbortController();
    const heading = target.heading;
    let frame = 0;
    const revealTarget = async () => {
      const body = controller.getSnapshot().note.body;
      const found = heading
        ? (await analyzeMarkdownAsync(body, abort.signal)).analysis.headings.find(
            (item) => linkKey(item.text) === linkKey(heading),
          )
        : undefined;
      if (abort.signal.aborted || controller.getSnapshot().note.body !== body) return;
      if (heading && !found) {
        setNavigationError(`未找到标题「${heading}」，笔记内容可能已更新。`);
        return;
      }
      setNavigationError("");
      setView("edit");
      frame = requestAnimationFrame(() =>
        source.current?.reveal(found?.from ?? target.offset ?? 0),
      );
    };
    void revealTarget().catch(() => {
      if (!abort.signal.aborted) setNavigationError("无法定位标题，请稍后重试");
    });
    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
    };
  }, [target, note.id, controller]);

  // The optional reading face stays out of the default entry graph. Both
  // fonts are self-hosted; an unavailable subset can use the system fallback.
  useEffect(() => {
    if (settings.font === "serif" && view !== "source")
      void import("@fontsource-variable/noto-serif-sc/wght.css").catch(() => {});
  }, [settings.font, view]);

  const templates = useMemo(
    () =>
      notes.filter(
        (item) =>
          item.id !== note.id && item.tags.some((tag) => tag === "模板" || tag === "template"),
      ),
    [notes, note.id],
  );
  const attachmentCount = useMemo(() => new Set(refs.map((ref) => ref.id)).size, [refs]);
  const file =
    attachmentCount === 1 && characters === 0
      ? store.getSnapshot().attachments?.[refs[0]!.id]
      : undefined;
  const filePreview =
    file && analyzedBody === body && isPlainTextAttachment(file) && view !== "source" ? file : null;
  const properties = (
    <NoteProperties
      key={draft.id}
      tagEntry={tagEntry}
      onTagEntry={setTagEntry}
      notes={notes}
      controller={controller}
      onMove={() => {
        if (narrow) onContextOpenChange(false);
        onMove();
      }}
      collections={collections}
      disabled={locked || !!initialError || view === "read"}
      characters={characters}
    />
  );
  const context = (
    <NoteContext
      note={draft}
      store={store}
      canLink={!locked && !initialError && view !== "read"}
      analysis={analysis}
      body={analyzedBody}
      mode={view}
      relations={relations}
      onReveal={(offset) => {
        if (analyzedBody !== controller.getSnapshot().note.body) return;
        if (narrow) {
          onContextOpenChange(false);
          // Reveal after the drawer restores its trigger focus.
          requestAnimationFrame(() => reveal(offset));
        } else reveal(offset);
      }}
      onOpen={(target, offset) => {
        if (narrow) onContextOpenChange(false);
        onOpenLink(target, offset);
      }}
      view={contextView}
      onViewChange={setContextView}
      properties={properties}
      attachmentCount={attachmentCount}
      attachments={
        <NoteAttachmentList
          refs={refs}
          assets={store.getSnapshot().attachments ?? {}}
          disabled={locked || !!initialError || view === "read"}
          onAdd={() => {
            setView("edit");
            source.current?.pickAttachment();
          }}
          onOpen={openAttachment}
          onMenu={menuAttachment}
        />
      }
      onClose={() => onContextOpenChange(false)}
    />
  );

  return (
    <div
      className="knowledge-document"
      data-view={view}
      ref={host}
      onClickCapture={(event) => {
        if (!(event.target instanceof Element) || event.button !== 0) return;
        const link = event.target.closest<HTMLElement>("[data-link-target], a");
        const href = link?.dataset.linkTarget ?? link?.getAttribute("href");
        if (!href?.startsWith("/diagram?")) return;
        if (link?.dataset.linkTarget && !event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        event.stopPropagation();
        navigation.navigate(href);
      }}
      style={
        {
          "--w-context-override": contextWidth === null ? undefined : `${contextWidth}px`,
        } as CSSProperties
      }
    >
      {toolbarSlot &&
        createPortal(
          <WritingTools
            toolsOpen={toolsOpen}
            onToolsOpen={onToolsOpen}
            view={view}
            mobile={mobile}
            disabled={locked || !!initialError}
            templates={templates}
            onView={(next) => {
              selectView(next);
              if (next === "edit") requestAnimationFrame(() => source.current?.focus());
            }}
            onOpenInfo={() => {
              if (view === "read") setContextView("outline");
              onContextOpenChange(true);
            }}
            onAttach={() => source.current?.pickAttachment()}
            onTemplate={(template) => {
              selectView("edit");
              source.current?.insert(fillTemplate(template.body, draft.title));
            }}
          />,
          toolbarSlot,
        )}
      <section
        className="knowledge-editor"
        aria-label="笔记编辑器"
        data-reading-font={settings.font}
        data-reading-size={settings.fontSize}
        data-reading-line={settings.lineHeight}
        data-source={view === "source" ? "on" : undefined}
        data-file-preview={!!filePreview || undefined}
      >
        <div className="knowledge-editor-head">
          <NoteRename
            controller={controller}
            snapshot={snapshot}
            store={store}
            renameRef={rename}
            onStartBody={() => source.current?.focus()}
            readOnly={view === "read"}
          />
        </div>
        <div className="knowledge-editor-meta">
          <NoteMetadata
            note={draft}
            collections={collections}
            characters={characters}
            attachments={attachmentCount}
            onOpen={(next) => {
              setContextView(next);
              onContextOpenChange(true);
            }}
          />
          {saveStatus}
        </div>
        {citations}
        {error && (
          <div role="alert" className="knowledge-alert">
            {error}
            {!initialError && (
              <Button variant="ghost" size="sm" onClick={() => void flush().catch(() => undefined)}>
                重试保存
              </Button>
            )}
          </div>
        )}
        {navigationError && (
          <p role="status" className="knowledge-hint">
            {navigationError}
          </p>
        )}
        {attachmentStatus.message && (
          <div
            className="knowledge-attachment-status"
            data-error={attachmentStatus.error || undefined}
            role={attachmentStatus.error ? "alert" : "status"}
          >
            <Paperclip size={14} />
            {attachmentStatus.message}
            {attachmentStatus.error && (
              <IconButton
                label="关闭附件提示"
                size="sm"
                onClick={() => setAttachmentStatus({ message: "", busy: false, error: false })}
              >
                <X size={14} />
              </IconButton>
            )}
          </div>
        )}
        {/* The hidden editor keeps the undo history for explicit attachment actions in reading view. */}
        <div className="knowledge-editor-source" hidden={view === "read"}>
          <MarkdownEditor
            sessionId={note.id}
            sessions={sessions}
            notes={notes}
            onOpenLink={onOpenLink}
            editorRef={source}
            live={view !== "source"}
            typewriter={settings.typewriter}
            slashContext={() => ({ id: note.id, title: draft.title })}
            attachmentStore={store}
            onOpenAttachment={openAttachment}
            onAttachmentMenu={menuAttachment}
            onAttachmentStatus={(message, busy, error = false) =>
              setAttachmentStatus({ message, busy, error })
            }
            label="笔记正文"
            placeholder="开始写作，输入 / 插入内容"
            value={draft.body}
            readOnly={locked || !!initialError}
            maxLength={500_000}
            onChange={(body, edits) => change({ body }, edits)}
          />
          {view === "edit" && !draft.body && !locked && !initialError && !focusMode && (
            <div className="kn-insert" role="group" aria-label="快速插入">
              <Button variant="ghost" size="sm" onClick={() => source.current?.insert("## ")}>
                <Heading2 size={15} />
                小标题
              </Button>
              <Button variant="ghost" size="sm" onClick={() => source.current?.insert("- [ ] ")}>
                <ListChecks size={15} />
                待办
              </Button>
              <Button variant="ghost" size="sm" onClick={() => source.current?.insert("> ")}>
                <Quote size={15} />
                引用
              </Button>
              <Button variant="ghost" size="sm" onClick={() => source.current?.pickAttachment()}>
                <Paperclip size={15} />
                附件
              </Button>
            </div>
          )}
        </div>
        {view === "read" && (
          <article ref={reading} className="knowledge-prose">
            <NoteReadingView
              resolve={(value) => relations.resolve(value, note.id)}
              body={body}
              pending={pending}
              facts={facts}
              store={store}
              locked={locked}
              onOpenAttachment={openAttachment}
              onMenuAttachment={menuAttachment}
              onOpenLink={onOpenLink}
              onSaveImage={(file, range) => {
                setView("edit");
                source.current?.insertFiles([file], range);
              }}
            />
          </article>
        )}
        {filePreview && (
          <AttachmentDocumentPreview asset={filePreview} storage={store.attachments} />
        )}
      </section>
      {narrow ? (
        <AdaptiveOverlay
          open={contextOpen && !focusMode}
          onClose={() => onContextOpenChange(false)}
          title="笔记信息"
          className="knowledge-context-drawer"
        >
          {contextOpen && !focusMode && context}
        </AdaptiveOverlay>
      ) : (
        contextOpen && !focusMode && context
      )}
      <PanelResizer
        edge="left"
        variable="--w-context-override"
        label="调整上下文栏宽度"
        width={contextWidth}
        min={CONTEXT_MIN_WIDTH}
        max={CONTEXT_MAX_WIDTH}
        getPanel={() =>
          host.current?.querySelector<HTMLElement>(":scope > .knowledge-context") ?? null
        }
        onCommit={onContextWidthChange}
      />
      <NoteAttachmentOverlays
        attachments={attachments}
        source={source}
        store={store}
        flushForNavigation={flushForNavigation}
        locked={locked}
        initialError={initialError}
        setView={setView}
      />
    </div>
  );
}
