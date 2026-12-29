import { useLayoutEffect, useRef, useState } from "react";
import { useModalViewport, type AdaptiveLayout } from "@folio/react";
import { setContext } from "./workbench";
import type { useWorkbench } from "./useWorkbench";

/** The library and the document are two faces of the same workspace on a phone.
 * Only a fresh entry without a deep link starts at the list. Changing the available
 * width must not change the open document, switch the mode or claim input focus.
 */
export function useAdaptiveWorkbench({
  layout,
  workbench,
  noteId,
  selectedId,
  focusMode,
  creating,
  home,
  ready,
  active,
}: {
  layout: AdaptiveLayout;
  workbench: ReturnType<typeof useWorkbench>;
  noteId: string | undefined;
  selectedId: string | undefined;
  focusMode: boolean;
  creating: boolean;
  home: boolean;
  ready: boolean;
  active: boolean;
}) {
  const mobile = layout === "compact";
  const contextDrawer = layout !== "expanded";
  const [showList, setListOpen] = useState<boolean | null>(null);
  const listOpen =
    mobile && !focusMode && !creating && (showList ?? (!!noteId && !selectedId && !home));
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const sidebarElement = useRef<HTMLElement>(null);
  useModalViewport(sidebarElement, listOpen && active && ready);
  const lastPage = useRef<boolean | null>(null);
  const lastRoute = useRef(selectedId);
  useLayoutEffect(() => {
    if (lastRoute.current !== selectedId) {
      lastRoute.current = selectedId;
      setListOpen(mobile && !selectedId && !home ? null : false);
    }
  }, [selectedId, mobile, home]);
  const [opened, setOpened] = useState<{ id: string | undefined; open: boolean }>();
  const contextOpen =
    !focusMode &&
    !listOpen &&
    (opened && opened.id === noteId
      ? opened.open
      : !contextDrawer && workbench.state.context === "expanded");
  function setContextOpen(open: boolean) {
    if (open) setListOpen(false);
    setOpened({ id: noteId, open });
    if (!contextDrawer)
      workbench.setState((current) => setContext(current, open ? "expanded" : "hidden"));
  }
  useLayoutEffect(() => {
    if (!active || !ready) return;
    if (!mobile || focusMode) {
      lastPage.current = null;
      if (!mobile && showList === null) setListOpen(false);
      return;
    }
    const previous = lastPage.current;
    lastPage.current = listOpen;
    if (previous === null || previous === listOpen || creating) return;
    if (listOpen) {
      const panel = sidebarElement.current;
      if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    } else if (
      document.activeElement === document.body ||
      sidebarElement.current?.contains(document.activeElement)
    ) {
      sidebarToggle.current?.focus({ preventScroll: true });
    }
  }, [listOpen, mobile, active, ready, creating, focusMode, showList]);

  return {
    mobile,
    layout,
    listOpen,
    setListOpen,
    sidebarToggle,
    sidebarElement,
    contextDrawer,
    contextOpen,
    setContextOpen,
  };
}
