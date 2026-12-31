import { noteTitle } from "@folio/knowledge-core/noteTitle";
import { useMemo, useEffect, useRef, useState } from "react";
import {
  CommandDialog,
  CommandDialogPopup,
  Command,
  CommandInput,
  CommandItem,
  CommandList,
  IconButton,
  SectionLabel,
} from "@folio/react";
import { Search, X } from "lucide-react";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { searchPalette, type Result, type PaletteAction } from "./search";
import { Highlight, excerpt } from "./preview";
import { noteWhen } from "../editor/format";
import "./switcher.css";

export function NoteSwitcher({
  open,
  notes,
  initialQuery,
  onSelect,
  onCreate,
  onClose,
  actions,
}: {
  open: boolean;
  notes: readonly KnowledgeNote[];
  initialQuery: string;
  onSelect: (id: string, offset: number) => Promise<void>;
  onCreate: (title: string) => Promise<void>;
  onClose: () => void;
  actions: readonly PaletteAction[];
}) {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(""),
    [cursor, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const {
    results: rows,
    groups,
    query: keyword,
    command,
    tag,
  } = useMemo(
    () => searchPalette(open ? notes : [], open ? actions : [], open ? query : ""),
    [open, notes, actions, query],
  );
  const current = rows[cursor ?? 0] ?? rows[0];
  const hasPreview = rows.some((row) => row.kind === "note");
  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    setSelected(null);
    setError("");
    setBusy(false);
  }, [open, initialQuery]);
  async function run(action: () => void | Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      onClose();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }
  const openRow = (row: Result | undefined) => {
    if (!row) return;
    if (row.kind === "note") void run(() => onSelect(row.note.id, row.offset));
    else if (row.kind === "create") void run(() => onCreate(row.title));
    else void run(() => row.action.run());
  };
  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <CommandDialogPopup
        aria-label="命令面板"
        initialFocus={input}
        className="knowledge-switcher"
        data-compact={!hasPreview}
      >
        <Command
          value={query}
          onValueChange={(next) => {
            setQuery(next);
            setSelected(null);
            setError("");
          }}
          onHighlight={setSelected}
        >
          <div className="knowledge-switcher-search">
            <Search size={18} aria-hidden="true" />
            <CommandInput
              ref={input}
              aria-label="搜索笔记或操作"
              placeholder="标题、正文、路径、#标签 或 >命令"
              disabled={busy}
            />
            <IconButton label="关闭命令面板" size="sm" disabled={busy} onClick={onClose}>
              <X size={17} />
            </IconButton>
          </div>
          <div className="kn-finder" data-preview={hasPreview}>
            <CommandList className="knowledge-switcher-results" aria-label="搜索结果">
              {!rows.length && (
                <p>{command ? "未找到可用操作" : tag ? "没有匹配的标签" : "没有匹配的笔记"}</p>
              )}
              {groups.map(({ rows: items, start }) => {
                const isAction = items[0]?.kind === "action";
                return (
                  <div className="knowledge-switcher-group" key={isAction ? "actions" : "notes"}>
                    <SectionLabel>
                      {isAction ? "操作" : tag ? "标签匹配" : keyword ? "笔记" : "最近更新"}
                    </SectionLabel>
                    {items.map((row, index) => (
                      <CommandItem
                        index={start + index}
                        key={
                          row.kind === "note"
                            ? row.note.id
                            : row.kind === "action"
                              ? row.action.id
                              : "create"
                        }
                        disabled={busy}
                        onClick={() => openRow(row)}
                      >
                        {row.kind === "note" ? (
                          <>
                            <strong>
                              <Highlight text={noteTitle(row.note)} query={keyword} />
                            </strong>
                            <span>
                              <Highlight
                                text={
                                  tag
                                    ? row.note.tags.map((t) => "#" + t).join("  ")
                                    : excerpt(row.note.body, row.offset)
                                }
                                query={keyword}
                              />
                            </span>
                            {row.note.path && !row.note.path.includes(row.note.id) && (
                              <small>{row.note.path}</small>
                            )}
                          </>
                        ) : row.kind === "create" ? (
                          <>
                            <strong>创建「{row.title.slice(0, 30)}」</strong>
                            <span>用这个标题新建一篇笔记</span>
                          </>
                        ) : (
                          <>
                            <strong>{row.action.label}</strong>
                            {row.action.hint && <small>{row.action.hint}</small>}
                          </>
                        )}
                      </CommandItem>
                    ))}
                  </div>
                );
              })}
            </CommandList>

            {current?.kind === "note" && (
              <aside className="kn-preview" key={current.note.id} aria-label="笔记预览">
                <small>
                  {noteWhen(current.note.updatedAt)}
                  {current.note.path ? " · " + current.note.path : ""}
                </small>
                <h3>
                  <Highlight text={noteTitle(current.note)} query={keyword} />
                </h3>
                <div>
                  {current.note.tags.map((t) => (
                    <b key={t}>#{t}</b>
                  ))}
                </div>
                <p>
                  <Highlight
                    text={excerpt(current.note.body, current.offset, 900) || "暂无正文"}
                    query={keyword}
                  />
                </p>
              </aside>
            )}
            {hasPreview && current?.kind === "action" && (
              <aside className="kn-preview">
                <small>操作</small>
                <h3>{current.action.label}</h3>
                <p>{current.action.hint}</p>
              </aside>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <footer>
            <span role="status">{busy ? "正在处理…" : "↑↓ 选择 · Enter 打开 · Esc 关闭"}</span>
          </footer>
        </Command>
      </CommandDialogPopup>
    </CommandDialog>
  );
}
