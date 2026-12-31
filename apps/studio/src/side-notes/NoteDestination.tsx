import { noteTitle } from "@folio/knowledge-core/noteTitle";
import { useMemo, useState } from "react";
import { Check, ChevronDown, FilePlus2, SquarePen } from "lucide-react";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { Button, SearchChoices, SearchPopover } from "@folio/react";

interface Props {
  notes: Record<string, KnowledgeNote>;
  target: string;
  disabled: boolean;
  onChoose: (id: string) => void;
}

export function NoteDestination({ notes, target, disabled, onChoose }: Props) {
  const title = target
    ? notes[target]
      ? noteTitle(notes[target])
      : "原笔记已移除，请重新选择"
    : "新建笔记";
  return (
    <div className="side-notes-target">
      <span>写入</span>
      <SearchPopover
        label="选择写入位置"
        trigger={
          <Button
            variant="ghost"
            aria-label="写入笔记"
            disabled={disabled}
            title={title}
            data-note-id={target}
          >
            {target ? <SquarePen size={16} /> : <FilePlus2 size={16} />}
            <span>{title}</span>
            <ChevronDown size={15} />
          </Button>
        }
      >
        {(close) => (
          <Choices
            notes={notes}
            target={target}
            onChoose={(next) => {
              close();
              if (next !== target) onChoose(next);
            }}
          />
        )}
      </SearchPopover>
    </div>
  );
}

function Choices({ notes, target, onChoose }: Omit<Props, "disabled">) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(30);
  const recent = useMemo(
    () => Object.values(notes).sort((a, b) => b.updatedAt - a.updatedAt),
    [notes],
  );
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? recent.filter((note) =>
        [note.title, note.path, ...note.tags].some((term) => term?.toLowerCase().includes(needle)),
      )
    : recent;
  return (
    <>
      <SearchChoices
        items={matches.slice(0, limit)}
        selected={notes[target]}
        value={query}
        onValueChange={(value) => {
          setQuery(value);
          setLimit(30);
        }}
        onChoose={(note) => onChoose(note.id)}
        itemLabel={(note) => noteTitle(note)}
        label="查找已有笔记"
        listLabel="追加到已有笔记"
        placeholder="搜索标题、目录或标签…"
        clearable
        autoHighlight
        onReachEnd={() => {
          if (matches.length > limit) setLimit(limit + 30);
        }}
        beforeList={
          <button type="button" className="side-destination-new" onClick={() => onChoose("")}>
            <FilePlus2 size={16} />
            新建笔记{!target && <Check size={16} />}
          </button>
        }
      >
        {(note) => (
          <>
            <span>
              <strong>{noteTitle(note)}</strong>
              <small>
                {note.path ||
                  note.body.slice(0, 100).trim() ||
                  new Date(note.updatedAt).toLocaleString("zh-CN")}
              </small>
            </span>
          </>
        )}
      </SearchChoices>
      {!matches.length && (
        <p className="side-destination-empty" role="status">
          {needle ? "没有匹配的笔记" : "保存第一篇笔记后，可以在这里追加内容。"}
        </p>
      )}
      {matches.length > limit && (
        <Button size="sm" variant="ghost" onClick={() => setLimit(limit + 30)}>
          显示更多
        </Button>
      )}
    </>
  );
}
