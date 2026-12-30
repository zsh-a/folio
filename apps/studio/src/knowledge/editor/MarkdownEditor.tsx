import type { DraftEdit } from "./draft";
import { editorSource } from "./editorSource";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Compartment, EditorState, Transaction } from "@codemirror/state";
import { EditorLinkDialog } from "./EditorLinkDialog";
import { selectionTools } from "./selectionTools";
import { EditorView, placeholder as placeholderExtension } from "@codemirror/view";
import {
  externalDocumentChange,
  knowledgeEditorExtensions,
  typewriterMode,
} from "./markdownEditor";
import { EditorSessions } from "./editorSessions";
import { noteEditing, type SlashContext } from "./noteEditing";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { livePreview } from "./livePreview";
import { liveSyntaxNavigation } from "./liveSelection";
import { attachmentEditing } from "../attachments/attachmentEditing";
import type { KnowledgeStore } from "@folio/knowledge-core/store";
import type { AttachmentReference } from "@folio/knowledge-core/attachmentModel";
import { editorContextMenu, type EditorTarget } from "./editorContext";
import { EditorContextMenu } from "./EditorContextMenu";
import { inlineLinkTools } from "./inlineLinkTools";
import { InlineLinkPopover } from "./InlineLinkPopover";
import { tableEditingKeys } from "./tableCommands";
import { runEditorEdit } from "./editorCommands";
import { liveAnalysis } from "./liveAnalysis";

export interface MarkdownEditorHandle {
  reveal(offset: number): void;
  insert(text: string): void;
  /** 聚焦编辑器但不移动光标（模式切换回到编辑时用）。 */
  focus(): void;
  pickAttachment(image?: boolean, range?: { from: number; to: number; expected: string }): void;
  insertFiles(files: File[], range?: { from: number; to: number; expected: string }): void;
  flushAttachments(): Promise<void>;
  replaceRange(
    from: number,
    to: number,
    text: string,
    expected: string,
    expectedDocument?: string,
  ): boolean;
}

/**
 * Markdown source editor.
 *
 * React owns the value: `value` is the source of truth and `onChange` reports
 * every edit upward, exactly like the textarea it replaces. The CodeMirror view
 * is built once per note; external changes (draft restore, sync merge) are
 * dispatched into it, so ordinary typing never round-trips through React.
 */
export function MarkdownEditor({
  value,
  onChange,
  label,
  placeholder,
  readOnly = false,
  maxLength,
  sessionId = "note",
  sessions,
  notes = [],
  onOpenLink,
  editorRef,
  live = false,
  typewriter = false,
  slashContext,
  attachmentStore,
  onOpenAttachment,
  onAttachmentMenu,
  onAttachmentStatus,
}: {
  value: string;
  onChange: (value: string, edits: readonly DraftEdit[]) => void;
  label: string;
  placeholder?: string;
  readOnly?: boolean;
  /** Mirrors the textarea cap: `decodeNote` rejects longer bodies on save. */
  maxLength?: number;
  /** Reports the current ranges, so callers can address an edit at the caret or selection. */
  sessionId?: string;
  sessions?: EditorSessions;
  notes?: readonly KnowledgeNote[];
  onOpenLink?: (target: string) => void;
  editorRef?: Ref<MarkdownEditorHandle>;
  live?: boolean;
  /** 打字机模式：光标行保持在视区约 60% 高度。 */
  typewriter?: boolean;
  /** / 插入面板展开模板变量所需的当前笔记信息。 */
  slashContext?: () => SlashContext;
  attachmentStore?: KnowledgeStore;
  onOpenAttachment?: (id: string) => void;
  onAttachmentMenu?: (ref: AttachmentReference, x: number, y: number) => void;
  onAttachmentStatus?: (message: string, busy: boolean, error?: boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [contextTarget, setContextTarget] = useState<EditorTarget | null>(null);
  const [selectionLink, setSelectionLink] = useState<EditorTarget | null>(null);
  const [inlineTarget, setInlineTarget] = useState<EditorTarget | null>(null);
  const closeInline = useCallback(() => setInlineTarget(null), []);
  // Read the latest callback without rebuilding the view on every render.
  const change = useRef(onChange);
  change.current = onChange;
  const latest = useRef({
    notes,
    onOpenLink,
    slashContext,
    typewriter,
    live,
    onOpenAttachment,
    onAttachmentMenu,
    onAttachmentStatus,
  });
  latest.current = {
    notes,
    onOpenLink,
    slashContext,
    typewriter,
    live,
    onOpenAttachment,
    onAttachmentMenu,
    onAttachmentStatus,
  };
  const attachments = useRef<ReturnType<typeof attachmentEditing> | null>(null);
  const editability = useRef(new Compartment());
  const presentation = useRef(new Compartment());
  useImperativeHandle(
    editorRef,
    () => ({
      reveal(offset) {
        const current = view.current;
        if (!current) return;
        current.dispatch({
          selection: { anchor: Math.min(Math.max(0, offset), current.state.doc.length) },
          scrollIntoView: true,
        });
        current.focus();
      },
      insert(text) {
        const current = view.current;
        if (!current || current.state.readOnly) return;
        current.dispatch(current.state.replaceSelection(text), {
          scrollIntoView: true,
          userEvent: "input",
        });
        current.focus();
      },
      focus() {
        view.current?.focus();
      },
      pickAttachment(image = false, range) {
        const current = view.current;
        if (!current) return;
        if (range) {
          if (current.state.sliceDoc(range.from, range.to) !== range.expected) return;
          current.dispatch({ selection: { anchor: range.from, head: range.to } });
        }
        attachments.current?.pick(current, image);
      },
      insertFiles(files, range) {
        const current = view.current;
        if (!current || current.state.readOnly) return;
        if (range) {
          if (current.state.sliceDoc(range.from, range.to) !== range.expected) return;
          current.dispatch({ selection: { anchor: range.from, head: range.to } });
        }
        attachments.current?.insert(current, files);
      },
      flushAttachments() {
        return attachments.current?.flush() ?? Promise.resolve();
      },
      replaceRange(from, to, text, expected, expectedDocument) {
        const current = view.current;
        if (
          !current ||
          current.state.readOnly ||
          from < 0 ||
          to > current.state.doc.length ||
          (expectedDocument !== undefined &&
            editorSource(current.state.doc) !== expectedDocument) ||
          current.state.sliceDoc(from, to) !== expected
        )
          return false;
        const expectedDoc = current.state
          .changes({ from, to, insert: text })
          .apply(current.state.doc);
        runEditorEdit(current, { changes: { from, to, insert: text }, userEvent: "input" });
        return current.state.doc.eq(expectedDoc);
      },
    }),
    [],
  );

  useEffect(() => {
    const parent = host.current;
    if (parent === null) return;
    const files = attachmentStore
      ? attachmentEditing({
          store: attachmentStore,
          open: (id) => latest.current.onOpenAttachment?.(id),
          menu: (ref, x, y) => latest.current.onAttachmentMenu?.(ref, x, y),
          status: (message, busy, error) =>
            latest.current.onAttachmentStatus?.(message, busy, error),
          live: () => latest.current.live,
        })
      : null;
    attachments.current = files;
    const config = {
      doc: value,
      extensions: [
        ...liveAnalysis(),
        ...knowledgeEditorExtensions((next, edits) => change.current(next, edits)),
        selectionTools(setSelectionLink),
        editorContextMenu(setContextTarget, () => setContextTarget(null)),
        inlineLinkTools(
          () => latest.current.live,
          setInlineTarget,
          () => setInlineTarget(null),
        ),
        ...noteEditing(
          () => latest.current.notes,
          (target) => latest.current.onOpenLink?.(target),
          () => latest.current.slashContext?.() ?? { id: "", title: "" },
          (current, image) => files?.pick(current, image),
        ),
        ...(files?.extension ?? []),
        typewriterMode(() => latest.current.typewriter),
        liveSyntaxNavigation(() => latest.current.live),
        tableEditingKeys(() => latest.current.live),
        presentation.current.of(
          live
            ? livePreview(
                (target) => latest.current.onOpenLink?.(target),
                () => latest.current.notes,
              )
            : [],
        ),
        editability.current.of([
          EditorView.editable.of(!readOnly),
          EditorState.readOnly.of(readOnly),
        ]),
        EditorView.contentAttributes.of({ "aria-label": label }),
        ...(placeholder === undefined ? [] : [placeholderExtension(placeholder)]),
        // Refuse edits that would push the body past the persisted limit,
        // matching the textarea's `maxLength` rather than failing on save.
        ...(maxLength === undefined
          ? []
          : [
              EditorState.transactionFilter.of((transaction) =>
                transaction.newDoc.length > maxLength ? [] : transaction,
              ),
            ]),
      ],
    };
    const restored = sessions?.restore(sessionId, value, config) ?? {
      state: EditorState.create(config),
      scroll: 0,
    };
    const created = new EditorView({ parent, state: restored.state });
    view.current = created;
    created.requestMeasure({
      read: () => restored.scroll,
      write: (scroll) => {
        created.scrollDOM.scrollTop = scroll;
      },
    });
    return () => {
      setContextTarget(null);
      setInlineTarget(null);
      files?.destroy();
      attachments.current = null;
      sessions?.save(sessionId, created.state, created.scrollDOM.scrollTop);
      created.destroy();
      view.current = null;
    };
    // Seeding from `value` is intentional: external updates are handled below,
    // and rebuilding on every keystroke would destroy the user's undo history.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see comment above.
  }, [label, placeholder, maxLength, sessionId, sessions, attachmentStore]);

  useEffect(() => {
    view.current?.dispatch({
      effects: editability.current.reconfigure([
        EditorView.editable.of(!readOnly),
        EditorState.readOnly.of(readOnly),
      ]),
    });
  }, [readOnly]);

  useEffect(() => {
    setInlineTarget(null);
    view.current?.dispatch({
      effects: presentation.current.reconfigure(
        live
          ? livePreview(
              (target) => latest.current.onOpenLink?.(target),
              () => latest.current.notes,
            )
          : [],
      ),
    });
    if (view.current) attachments.current?.refresh(view.current);
  }, [live]);

  useEffect(() => {
    const current = view.current;
    if (current === null || editorSource(current.state.doc) === value) return;
    // An external replacement is not a user edit: put the caret at the end
    // rather than restoring an offset that may no longer exist.
    current.dispatch({
      changes: { from: 0, to: current.state.doc.length, insert: value },
      selection: { anchor: value.length },
      scrollIntoView: false,
      annotations: [Transaction.addToHistory.of(false), externalDocumentChange.of(true)],
    });
  }, [value]);

  return (
    <>
      <div className="knowledge-body" ref={host} />
      {selectionLink && (
        <EditorLinkDialog
          notes={notes}
          currentId={sessionId}
          target={selectionLink}
          onClose={() => {
            setSelectionLink(null);
            view.current?.focus();
          }}
        />
      )}
      <InlineLinkPopover
        key={`inline-${sessionId}`}
        target={inlineTarget}
        onClose={closeInline}
        onEditLink={setSelectionLink}
        onOpenLink={onOpenLink}
      />
      <EditorContextMenu
        key={sessionId}
        target={contextTarget}
        readOnly={readOnly}
        onClose={() => setContextTarget(null)}
        onEditLink={setSelectionLink}
        onOpenLink={onOpenLink}
        onPick={
          attachmentStore
            ? (current, image) => attachments.current?.pick(current, image)
            : undefined
        }
        onFiles={
          attachmentStore
            ? (current, files) => attachments.current?.insert(current, files)
            : undefined
        }
      />
    </>
  );
}
