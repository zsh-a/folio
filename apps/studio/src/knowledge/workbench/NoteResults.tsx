import { noteTitle } from "@folio/knowledge-core/noteTitle";
import { useLayoutEffect, useRef, useState } from "react";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { IconButton, useAdaptiveLayout } from "@folio/react";
import type { MouseEvent } from "react";
import type { TreeTarget } from "./NoteFileTree";
import { Ellipsis, Star } from "lucide-react";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { matchOffset } from "../discovery/search";
import { Highlight, excerpt } from "../discovery/preview";
import { notePath } from "@folio/knowledge-core/paths";
import { latestCitation } from "./useLibrary";
import { noteWhen } from "../editor/format";

/** Search and recent views preserve their incoming order rather than re-sorting a folder tree. */
export function NoteResults({
  notes,
  quotes,
  favorites,
  onMenu,
  activeId,
  query,
  onSelect,
  onOpen,
}: {
  notes: readonly KnowledgeNote[];
  quotes: boolean;
  favorites: ReadonlySet<string>;
  onMenu: (event: MouseEvent, target: TreeTarget) => void;
  activeId?: string | undefined;
  query: string;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const compact = useAdaptiveLayout() === "compact";
  const scroll = useRef<HTMLDivElement>(null);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const selectedIndex = Math.max(
    0,
    notes.findIndex((note) => note.id === activeId),
  );
  const focused = focusIndex === null ? selectedIndex : Math.min(focusIndex, notes.length - 1);
  const virtualizer = useVirtualizer({
    count: notes.length,
    getScrollElement: () => scroll.current,
    estimateSize: () => (compact ? 92 : 84),
    getItemKey: (index) => notes[index]!.id,
    overscan: 5,
    rangeExtractor: (range) =>
      [...new Set([...defaultRangeExtractor(range), focused])]
        .filter((index) => index >= 0 && index < notes.length)
        .sort((a, b) => a - b),
  });
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [compact, virtualizer]);
  useLayoutEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
    setFocusIndex(null);
  }, [query]);
  useLayoutEffect(() => {
    if (focusIndex === null) return;
    scroll.current
      ?.querySelector<HTMLButtonElement>(`[data-result-index="${focused}"]`)
      ?.focus({ preventScroll: true });
  }, [focusIndex, focused]);
  return (
    <div ref={scroll} className="knowledge-result-list">
      <ul style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
        {virtualizer.getVirtualItems().map((row) => {
          const note = notes[row.index]!;
          const citation = quotes && !query ? latestCitation(note) : undefined;
          const preview = citation
            ? `${citation.title} · ${citation.text}`
            : excerpt(note.body, matchOffset(note, query));
          const when = citation?.savedAt ?? note.updatedAt;
          return (
            <li
              key={note.id}
              className="kn-result-row"
              onContextMenu={(event) => onMenu(event, { kind: "note", id: note.id })}
              style={{
                position: "absolute",
                insetInline: 0,
                top: 0,
                height: row.size,
                transform: `translateY(${row.start}px)`,
              }}
            >
              <button
                type="button"
                className="knowledge-result"
                data-library-note={note.id}
                data-result-index={row.index}
                aria-label={noteTitle(note)}
                aria-description={preview || notePath(note)}
                aria-current={activeId === note.id ? "page" : undefined}
                tabIndex={row.index === focused ? 0 : -1}
                title={notePath(note)}
                onClick={() => onSelect(note.id)}
                onDoubleClick={() => onOpen(note.id)}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === "Enter") {
                    event.preventDefault();
                    onOpen(note.id);
                    return;
                  }
                  if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const next =
                    event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? notes.length - 1
                        : Math.max(
                            0,
                            Math.min(
                              notes.length - 1,
                              row.index + (event.key === "ArrowDown" ? 1 : -1),
                            ),
                          );
                  virtualizer.scrollToIndex(next, { align: "auto" });
                  setFocusIndex(next);
                }}
              >
                <span className="knowledge-result-copy">
                  <span className="knowledge-result-title">
                    {favorites.has(note.id) && (
                      <Star
                        size={13}
                        fill="currentColor"
                        aria-hidden="true"
                        className="kn-favorite"
                      />
                    )}
                    <Highlight text={noteTitle(note)} query={query} />
                  </span>
                  {preview ? (
                    <span className="knowledge-result-preview">
                      <Highlight text={preview} query={query} />
                    </span>
                  ) : (
                    <span className="knowledge-result-preview">
                      {note.tags.map((tag) => "#" + tag).join("  ") || "暂无正文"}
                    </span>
                  )}
                </span>
                <span className="knowledge-result-meta">
                  <time dateTime={new Date(when).toISOString()}>{noteWhen(when)}</time>
                  {parentFolder(note) && <span>{parentFolder(note)}</span>}
                </span>
              </button>
              <IconButton
                label={`笔记操作：${noteTitle(note)}`}
                aria-haspopup="menu"
                onClick={(event) => onMenu(event, { kind: "note", id: note.id })}
              >
                <Ellipsis size={17} />
              </IconButton>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function parentFolder(note: KnowledgeNote) {
  const parts = notePath(note).split("/");
  return parts.length > 1 ? parts.slice(0, -1).join(" / ") : "";
}
