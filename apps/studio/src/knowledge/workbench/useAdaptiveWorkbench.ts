import { useLayoutEffect, useRef, useState } from "react";
import { useModalViewport, type AdaptiveLayout } from "@folio/react";
import type { useWorkbench } from "./useWorkbench";
import { setContext } from "./workbench";

/** The route chooses the page; only the inspector changes presentation at a breakpoint. */
export function useAdaptiveWorkbench({
  layout,
  workbench,
  noteId,
  focusMode,
  creating,
  active,
  ready,
}: {
  layout: AdaptiveLayout;
  workbench: ReturnType<typeof useWorkbench>;
  noteId: string | undefined;
  focusMode: boolean;
  creating: boolean;
  active: boolean;
  ready: boolean;
}) {
  const mobile = layout === "compact";
  const contextDrawer = layout !== "expanded";
  const listOpen = !noteId && !creating;
  const libraryRef = useRef<HTMLElement>(null);
  const lastNote = useRef<string | undefined>(undefined);
  useModalViewport(libraryRef, active && ready && mobile && listOpen);
  useLayoutEffect(() => {
    const library = libraryRef.current;
    const frame = library?.parentElement;
    if (!library || !frame || !listOpen || !mobile || !ready || !active) return;
    // Measure from the viewport, including host controls and any status notice.
    const fit = () =>
      library.style.setProperty("--kn-list-top", frame.getBoundingClientRect().top + "px");
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    window.visualViewport?.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", fit);
      library.style.removeProperty("--kn-list-top");
    };
  }, [listOpen, ready, active, mobile]);
  // The document has a shorter toolbar and no mobile tab bar. The larger
  // hidden viewport can clamp a list that was scrolled all the way down.
  const scroll = useRef<{ element: HTMLElement; top: number } | undefined>(undefined);
  useLayoutEffect(() => {
    const library = libraryRef.current;
    if (!library || !listOpen || !ready || !active) return;
    const position = scroll.current;
    let restoring: ResizeObserver | undefined;
    if (position && library.contains(position.element)) {
      const { element, top } = position;
      // The host chrome can finish its size transition after this layout pass.
      restoring = new ResizeObserver(() => {
        element.scrollTop = top;
        if (element.scrollTop === top) restoring?.disconnect();
      });
      restoring.observe(element);
    }
    const remember = (event: Event) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.matches(".knowledge-result-list,.knowledge-note-list")
      ) {
        restoring?.disconnect();
        scroll.current = { element: event.target, top: event.target.scrollTop };
      }
    };
    library.addEventListener("scroll", remember, true);
    return () => {
      restoring?.disconnect();
      library.removeEventListener("scroll", remember, true);
    };
  }, [listOpen, ready, active]);
  const [opened, setOpened] = useState<{ id: string | undefined; open: boolean }>();
  const contextOpen =
    !focusMode &&
    !listOpen &&
    (opened && opened.id === noteId
      ? opened.open
      : !contextDrawer && workbench.state.context === "expanded");
  function setContextOpen(open: boolean) {
    setOpened({ id: noteId, open });
    if (!contextDrawer)
      workbench.setState((current) => setContext(current, open ? "expanded" : "hidden"));
  }
  useLayoutEffect(() => {
    if (!active || !ready) return;
    if (noteId) lastNote.current = noteId;
    if (listOpen && lastNote.current) {
      const library = libraryRef.current;
      if (!library || document.querySelector("[role=dialog][data-open]")) return;
      library.focus({ preventScroll: true });
      // After the inert subtree has been restored, put the keyboard cursor
      // back on the previous visible row. Never steal focus from a new input.
      const frame = requestAnimationFrame(() => {
        if (document.activeElement !== library && document.activeElement !== document.body) return;
        const previous = library.querySelector<HTMLElement>('[aria-current="page"]');
        const bounds = library.getBoundingClientRect();
        const box = previous?.getBoundingClientRect();
        if (box && box.top < bounds.bottom && box.bottom > bounds.top)
          previous?.focus({ preventScroll: true });
        if (!library.contains(document.activeElement)) library.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [active, ready, listOpen, noteId]);
  return {
    mobile,
    layout,
    listOpen,
    libraryRef,
    previousId: lastNote.current,
    contextDrawer,
    contextOpen,
    setContextOpen,
  };
}
