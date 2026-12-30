import { useEffect, useRef, type PointerEvent, type MouseEvent } from "react";
import type { TreeTarget } from "./NoteFileTree";

/** Keep long press on a library row separate from scrolling and native text selection. */
export function useLibraryHold(
  open: (x: number, y: number, target: TreeTarget, trigger: HTMLElement) => void,
) {
  const timer = useRef<number | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const held = useRef(false);
  function cancel() {
    window.clearTimeout(timer.current);
    start.current = null;
  }
  useEffect(() => cancel, []);
  return {
    onPointerDown(event: PointerEvent) {
      cancel();
      held.current = false;
      if (event.pointerType !== "touch" || !event.isPrimary || !(event.target instanceof Element))
        return;
      const row = event.target.closest<HTMLElement>("[data-library-note],[data-library-folder]");
      if (!row || event.target.closest("input,.ui-icon-btn")) return;
      const target: TreeTarget = row.dataset.libraryNote
        ? { kind: "note", id: row.dataset.libraryNote }
        : { kind: "folder", path: row.dataset.libraryFolder! };
      const x = event.clientX,
        y = event.clientY;
      start.current = { x, y };
      timer.current = window.setTimeout(() => {
        if (!row.isConnected) return;
        held.current = true;
        open(x, y, target, row);
      }, 500);
    },
    onPointerMove(event: PointerEvent) {
      const point = start.current;
      if (point && Math.hypot(event.clientX - point.x, event.clientY - point.y) > 9) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenuCapture(event: MouseEvent) {
      if (start.current || held.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    onClickCapture(event: MouseEvent) {
      if (held.current && event.detail) {
        held.current = false;
        event.preventDefault();
        event.stopPropagation();
        // Mobile Safari and Chromium can focus the row on release after the
        // long press. Keep keyboard navigation and Escape in the open menu.
        document
          .querySelector<HTMLButtonElement>(
            ".ui-context-menu[data-open] [role=menuitem]:not([data-disabled])",
          )
          ?.focus({ preventScroll: true });
      }
    },
  };
}
