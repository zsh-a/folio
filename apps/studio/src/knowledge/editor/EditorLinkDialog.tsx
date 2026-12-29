import { useId, useMemo, useRef, useState } from "react";
import { ArrowUpRight, FileText, Link2 } from "lucide-react";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { Button, Dialog, Input, SearchChoices } from "@folio/react";
import {
  editorLinkMarkdown,
  safeEditorLink,
  targetValid,
  type EditorTarget,
} from "./editorContext";
import { runEditorEdit } from "./editorCommands";

/** Both the context menu and inline tools share the same source-preserving edit path. */
export function EditorLinkDialog({
  target,
  notes,
  currentId,
  onClose,
}: {
  target: EditorTarget;
  notes: readonly KnowledgeNote[];
  currentId: string;
  onClose: () => void;
}) {
  const selected = target.doc.sliceString(target.from, target.to);
  const external = /^(https?:\/\/|mailto:)/iu;
  const prefill = external.test(selected.trim()) && safeEditorLink(selected) ? selected.trim() : "";
  const linked = target.link?.internal ? notes.find((n) => n.id === target.link?.url) : undefined;
  const [label, setLabel] = useState(target.link?.label ?? selected);
  const [url, setUrl] = useState(linked?.title || target.link?.url || prefill);
  const [noteId, setNoteId] = useState(linked?.id);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const resultsId = useId();
  const candidates = useMemo(() => {
    const query = url.trim().toLocaleLowerCase();
    if (noteId || /^(?:[a-z][a-z\d+.-]*:|\/)/iu.test(query)) return [];
    const matches = notes.filter(
      (n) =>
        n.id !== currentId &&
        n.title.trim() &&
        (n.title.toLocaleLowerCase().includes(query) ||
          n.path?.toLocaleLowerCase().includes(query)),
    );
    return matches
      .sort(
        (a, b) =>
          Number(b.title.toLocaleLowerCase() === query) -
            Number(a.title.toLocaleLowerCase() === query) || b.updatedAt - a.updatedAt,
      )
      .slice(0, 4);
  }, [notes, currentId, noteId, url]);
  function choose(note: KnowledgeNote) {
    setNoteId(note.id);
    setUrl(note.title);
    if (!label.trim()) setLabel(note.title);
    setError("");
    input.current?.focus();
  }
  const composing = useRef(false);
  return (
    <Dialog
      open
      initialFocusRef={input}
      title={target.link ? "编辑链接" : "插入链接"}
      onClose={onClose}
      className="knowledge-link-dialog"
    >
      <form
        className="knowledge-link-form"
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (composing.current ||
              event.nativeEvent.isComposing ||
              event.nativeEvent.keyCode === 229)
          )
            event.preventDefault();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (composing.current) return;
          if (!targetValid(target)) return setError("正文或选区已变化，请重新选择后操作。");
          const destination = noteId ?? url.trim();
          if (noteId && !notes.some((note) => note.id === noteId))
            return setError("目标笔记已不存在，请重新选择。");
          if (!safeEditorLink(destination)) {
            input.current?.focus();
            return setError("请输入笔记名称、路径或有效的 http、https、mailto 地址。");
          }
          try {
            const markdown = editorLinkMarkdown(
              target,
              label.trim() || (noteId ? url : ""),
              destination,
            );
            const from = target.link?.from ?? target.from,
              to = target.link?.to ?? target.to;
            runEditorEdit(target.view, {
              changes: { from, to, insert: markdown },
              selection: { anchor: from + markdown.length },
              userEvent: "input",
              scrollIntoView: true,
            });
            onClose();
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
          }
        }}
      >
        <div className="kn-link-target">
          <SearchChoices
            inputRef={input}
            label="链接目标"
            visibleLabel
            listLabel="关联笔记"
            required
            errorId={error ? resultsId + "-error" : undefined}
            icon={noteId ? <FileText size={16} /> : <Link2 size={16} />}
            placeholder="输入网址，或查找笔记…"
            value={url}
            items={candidates}
            itemLabel={(note) => note.title}
            onValueChange={(value) => {
              setUrl(value);
              setNoteId(undefined);
              setError("");
            }}
            onChoose={choose}
          >
            {(note) => (
              <>
                <FileText size={15} />
                <span>{note.title}</span>
                {note.path && <small>{note.path}</small>}
                <ArrowUpRight size={14} />
              </>
            )}
          </SearchChoices>
        </div>
        <label>
          显示文字
          <Input
            aria-label="链接显示文字"
            placeholder="留空使用链接目标"
            value={label}
            onChange={(event) => {
              setLabel(event.target.value);
              setError("");
            }}
          />
        </label>
        {error && (
          <p role="alert" id={resultsId + "-error"} className="knowledge-alert">
            {error}
          </p>
        )}
        <div className="knowledge-dialog-actions">
          <Button type="button" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" variant="primary" disabled={target.view.state.readOnly}>
            {target.link ? "保存链接" : "插入链接"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
