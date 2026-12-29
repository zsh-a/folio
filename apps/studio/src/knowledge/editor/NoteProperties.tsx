import { useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton, Input, ChoiceSelect } from "@folio/react";
import {
  Clock3,
  Tags,
  Paperclip,
  X,
  Check,
  Plus,
  Undo2,
  Folder,
  Library,
  ChevronRight,
  TextCursorInput,
  CodeXml,
} from "lucide-react";
import type { KnowledgeCollection, KnowledgeNote } from "@folio/knowledge-core/model";
import { notePath, parentPath } from "@folio/knowledge-core/paths";
import type { NoteDraft } from "./draft";

export function NoteProperties({
  controller,
  tagEntry,
  onTagEntry,
  notes,
  collections,
  disabled,
  onMove,
  characters,
}: {
  controller: NoteDraft;
  tagEntry: string | null;
  onTagEntry: (text: string | null) => void;
  notes: readonly KnowledgeNote[];
  collections: KnowledgeCollection[];
  disabled: boolean;
  onMove: () => void;
  characters: number;
}) {
  const draft = controller.getSnapshot().note;
  const change = controller.change;
  const tagDraft = tagEntry ?? "";
  const tagEditing = tagEntry !== null;
  const tagInput = useRef<HTMLInputElement>(null);
  const [warning, setWarning] = useState("");
  const [removed, setRemoved] = useState<{ tag: string; index: number }>();
  const composing = useRef(false);
  const suggested = useMemo(() => {
    const frequency = new Map<string, number>();
    for (const note of notes) {
      if (note.id !== draft.id)
        for (const tag of note.tags) frequency.set(tag, (frequency.get(tag) ?? 0) + 1);
    }
    return [...frequency.keys()].sort((a, b) => frequency.get(b)! - frequency.get(a)!);
  }, [notes, draft.id]);
  const choices = suggested
    .filter(
      (tag) =>
        !draft.tags.includes(tag) &&
        tag.toLocaleLowerCase().includes(tagDraft.trim().toLocaleLowerCase()),
    )
    .slice(0, 6);
  useEffect(() => {
    if (tagEditing) tagInput.current?.focus();
  }, [tagEditing]);
  function add(value: string, index?: number) {
    if (disabled) return false;
    const tags = controller.getSnapshot().note.tags;
    const additions = [
      ...new Set(
        value
          .split(/[,，]/u)
          .map((t) => t.trim())
          .filter((t) => t && !tags.includes(t)),
      ),
    ];
    if (additions.some((t) => t.length > 100) || tags.length + additions.length > 100) {
      setWarning("每个标签最多 100 个字符，每篇笔记最多 100 个标签。");
      return false;
    }
    if (additions.length) {
      const next = tags.slice();
      next.splice(index ?? next.length, 0, ...additions);
      change({ tags: next });
      setRemoved(undefined);
    }
    setWarning("");
    onTagEntry("");
    return true;
  }
  function remove(tag: string) {
    const tags = controller.getSnapshot().note.tags;
    setRemoved({ tag, index: tags.indexOf(tag) });
    change({ tags: tags.filter((item) => item !== tag) });
  }
  return (
    <div className="knowledge-property-controls">
      <div className="kn-property-row">
        <h3>
          <Folder size={14} />
          目录
        </h3>
        <Button
          className="kn-move"
          title="移动笔记"
          aria-label="更改所在目录"
          disabled={disabled}
          variant="ghost"
          size="sm"
          onClick={onMove}
        >
          <span>{parentPath(notePath(draft)) || "根目录"}</span>
          <ChevronRight size={13} />
        </Button>
      </div>
      <div className="kn-property-row">
        <h3>
          <Library size={15} />
          集合
        </h3>
        <ChoiceSelect
          label="笔记所属集合"
          className="knowledge-collection-select"
          value={draft.collectionId ?? ""}
          disabled={disabled}
          onValueChange={(value) => change({ collectionId: value || null })}
          options={[
            { value: "", label: "未归类" },
            ...(draft.collectionId && !collections.some((c) => c.id === draft.collectionId)
              ? [{ value: draft.collectionId, label: "集合未同步" }]
              : []),
            ...collections.map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
      </div>
      <section className="kn-property-row kn-property-tags">
        <h3>
          <Tags size={15} />
          标签
        </h3>
        <div className="knowledge-tags">
          {draft.tags.map((tag) => (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              key={tag}
              className="knowledge-tag-chip"
              aria-label={`移除标签 ${tag}`}
              disabled={disabled}
              onClick={() => remove(tag)}
            >
              <span>{tag}</span>
              <X size={13} aria-hidden="true" />
            </Button>
          ))}
          {disabled && !draft.tags.length && <span className="kn-no-tags">无</span>}
          {!tagEditing && !disabled && (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className="knowledge-tag-add"
              aria-label="添加标签"
              disabled={disabled}
              onClick={() => onTagEntry("")}
            >
              <Plus size={14} />
              {!draft.tags.length && "添加"}
            </Button>
          )}
        </div>
        {tagEditing && (
          <div className="kn-tag-entry">
            <Input
              ref={tagInput}
              className="knowledge-tag-input"
              aria-label="笔记标签"
              placeholder="输入标签，回车添加"
              value={tagDraft}
              disabled={disabled}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              onChange={(event) => {
                const value = event.target.value;
                onTagEntry(value);
                setWarning("");
                if (!composing.current && /[,，]/u.test(value)) add(value);
              }}
              onKeyDown={(event) => {
                if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229)
                  return;
                if (event.key === "Enter") {
                  event.preventDefault();
                  add(tagDraft);
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  setWarning("");
                  onTagEntry(null);
                } else if (event.key === "Backspace" && !tagDraft && draft.tags.length) {
                  remove(draft.tags[draft.tags.length - 1]!);
                }
              }}
              onBlur={(event) => {
                if (
                  event.relatedTarget instanceof Element &&
                  event.relatedTarget.closest("[data-tag-choice]")
                )
                  return;
                if (add(tagDraft)) onTagEntry(null);
              }}
            />
            <IconButton
              size="sm"
              type="button"
              data-tag-choice=""
              label="确认添加标签"
              disabled={disabled || !tagDraft.trim()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                add(tagDraft);
                tagInput.current?.focus();
              }}
            >
              <Check size={16} />
            </IconButton>
          </div>
        )}
        {warning && <p role="alert">{warning}</p>}
        {removed && !disabled && (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className="kn-tag-undo"
            onClick={() => add(removed.tag, removed.index)}
          >
            <Undo2 size={14} />
            撤销移除「{removed.tag}」
          </Button>
        )}
        {!disabled && tagEditing && choices.length > 0 && (
          <div className="kn-tag-choices" role="group" aria-label="已有标签">
            {choices.map((tag) => (
              <Button
                variant="ghost"
                size="sm"
                type="button"
                key={tag}
                data-tag-choice=""
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  add(tag);
                  tagInput.current?.focus();
                }}
              >
                #{tag}
              </Button>
            ))}
          </div>
        )}
      </section>
      <dl className="kn-property-details">
        <dt>
          <Clock3 size={14} />
          修改
        </dt>
        <dd title={new Date(draft.updatedAt).toLocaleString("zh-CN")}>
          {new Date(draft.updatedAt).toLocaleString("zh-CN", {
            year: "numeric",
            month: "numeric",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </dd>
        <dt>
          <TextCursorInput size={14} />
          正文
        </dt>
        <dd>{characters.toLocaleString()} 字</dd>
        <dt>
          <CodeXml size={14} />
          源码
        </dt>
        <dd>{draft.body.length.toLocaleString()} 字符</dd>
      </dl>
    </div>
  );
}

export function NoteMetadata({
  note,
  collections,
  characters,
  attachments,
  onOpen,
}: {
  note: KnowledgeNote;
  collections: KnowledgeCollection[];
  characters: number;
  attachments: number;
  onOpen: (view: "properties" | "attachments") => void;
}) {
  const collection = collections.find((item) => item.id === note.collectionId)?.name;
  return (
    <>
      <time
        className="kn-updated"
        title="最后修改日期"
        dateTime={new Date(note.updatedAt).toISOString()}
      >
        {new Date(note.updatedAt).toLocaleDateString("zh-CN", { month: "short", day: "numeric" })}
      </time>
      <span className="knowledge-document-stats">
        {characters > 0 && <span>{characters.toLocaleString()} 字</span>}
        {attachments > 0 && (
          <button type="button" aria-label="查看笔记附件" onClick={() => onOpen("attachments")}>
            <Paperclip size={13} />
            {attachments} 个附件
          </button>
        )}
      </span>
      <button
        type="button"
        className="knowledge-metadata-summary"
        aria-label="编辑笔记属性"
        onClick={() => onOpen("properties")}
      >
        {!collection && !note.tags.length && <Plus size={13} aria-hidden="true" />}
        {collection && <span>{collection}</span>}
        {note.tags.length > 0 && (
          <span>
            {note.tags
              .slice(0, 3)
              .map((tag) => "#" + tag)
              .join("  ")}
          </span>
        )}
        {!collection && !note.tags.length && <span>添加属性</span>}
      </button>
    </>
  );
}
