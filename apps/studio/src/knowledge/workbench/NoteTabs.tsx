import { noteTitle } from "@folio/knowledge-core/noteTitle";
import { AdaptiveOverlay, Button, IconButton } from "@folio/react";
import { Files, Pin, Search, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { adjacentNoteTab, visibleNoteTabs } from "./noteTabsModel";
import { closeNote, openNote, togglePinned, MAX_TABS } from "./workbench";
import type { KnowledgeWorkbench } from "./useKnowledgeWorkbench";

/** Preserve the user's working set without reserving a tab strip above the page. */
export function NoteTabs({ controller: c }: { controller: KnowledgeWorkbench }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const strip = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const { workbench, note, state } = c;
  const { tabs, pinned } = workbench.state;
  const ids = visibleNoteTabs(tabs, state.notes, note?.id);
  useLayoutEffect(() => {
    if (!open) return;
    strip.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [open, note?.id]);
  function close(id: string) {
    void c.run(async () => {
      await c.flushEditor();
      const next = adjacentNoteTab(ids, id);
      workbench.setState((current) => closeNote(current, id));
      c.sessions.delete(id);
      if (id === note?.id) {
        if (next) await c.select(next);
        else {
          setOpen(false);
          await c.showHome();
        }
      }
    });
  }
  // One open note leaves nothing to switch to; ⋯ and Ctrl/⌘+O still reach the others.
  if (ids.length < 2 && !open) return null;
  return (
    <>
      <IconButton
        ref={trigger}
        label="切换笔记"
        title="切换笔记 · Ctrl/⌘+O 搜索"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Files size={17} />
      </IconButton>
      <AdaptiveOverlay
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={trigger}
        title="切换笔记"
        className="kn-open-notes"
      >
        <nav
          ref={strip}
          className="knowledge-tabs"
          aria-label="打开的笔记"
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const buttons = [
              ...event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-note-tab]"),
            ];
            const i = buttons.indexOf(event.target as HTMLButtonElement);
            if (i < 0) return;
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? buttons.length - 1
                  : event.key === "ArrowUp" || event.key === "ArrowLeft"
                    ? (i + buttons.length - 1) % buttons.length
                    : event.key === "ArrowDown" || event.key === "ArrowRight"
                      ? (i + 1) % buttons.length
                      : -1;
            if (next < 0) return;
            event.preventDefault();
            buttons[next]?.focus();
          }}
        >
          {ids.map((id) => {
            const title = noteTitle(state.notes[id]!);
            const active = note?.id === id;
            const fixed = pinned.includes(id);
            const preview = !tabs.includes(id);
            return (
              <div
                className={`knowledge-tab ${active ? "active" : ""}`}
                data-preview={preview || undefined}
                key={id}
              >
                <Button
                  variant="ghost"
                  data-note-tab={id}
                  aria-label={title}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    setOpen(false);
                    c.go(() => c.select(id, true));
                  }}
                >
                  <span>{title}</span>
                  {preview && <small>预览</small>}
                </Button>
                <IconButton
                  className="knowledge-tab-pin"
                  label={`${fixed ? "取消固定" : "固定"}标签 ${title}`}
                  aria-pressed={fixed}
                  disabled={preview && pinned.length >= MAX_TABS}
                  onClick={() =>
                    workbench.setState((current) => togglePinned(openNote(current, id), id))
                  }
                >
                  <Pin size={14} fill={fixed ? "currentColor" : "none"} />
                </IconButton>
                <IconButton
                  className="knowledge-tab-close"
                  label={`关闭标签 ${title}`}
                  onClick={() => close(id)}
                >
                  <X size={15} />
                </IconButton>
              </div>
            );
          })}
        </nav>
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(false);
            c.setSwitcher({ query: "" });
          }}
        >
          <Search size={15} />
          搜索与切换笔记
        </Button>
      </AdaptiveOverlay>
    </>
  );
}
