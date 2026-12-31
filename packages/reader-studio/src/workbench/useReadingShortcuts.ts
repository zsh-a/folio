import { hasOpenOverlay, useRuntimeActivity } from "@folio/react";
import { useEffect, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { reader, getReaderState } from "../state/store";
import { useReader } from "../state/useReader";

export function useReadingShortcuts({
  reading,
  searchRef,
  toggleReadingTools,
  setShortcutHelpOpen,
  setMobileChromeVisible,
  mobileChromeVisible,
}: {
  reading: boolean;
  searchRef: RefObject<HTMLInputElement | null>;
  toggleReadingTools: () => void;
  setShortcutHelpOpen: (value: boolean) => void;
  setMobileChromeVisible: (value: boolean) => void;
  mobileChromeVisible: boolean;
}) {
  const inForeground = useRuntimeActivity();
  const searchOpen = useReader((state) => state.searchOpen);
  const sidebarOpen = useReader((state) => state.sidebarOpen);
  useEffect(() => {
    if (!inForeground || !reading) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || hasOpenOverlay()) return;
      // With Shift the shortcut searches the whole workspace.
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        event.key.toLocaleLowerCase() === "f"
      ) {
        event.preventDefault();
        if (getReaderState().searchScope !== "library") reader.setSearchScope("library");
        reader.setSearchOpen(true);
        window.setTimeout(() => searchRef.current?.focus(), 0);
      }
      if (event.key === "Escape") {
        if (document.fullscreenElement !== null) return;
        if (searchOpen) reader.setSearchOpen(false);
        else if (sidebarOpen) reader.toggleSidebar();
        else setMobileChromeVisible(true);
      }
      const editable =
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable='true']");
      if (
        editable ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      const key = event.key.toLocaleLowerCase();
      if (
        key === "f" &&
        document.querySelector(".reader-reading-scroll, .reader-comic-viewport") &&
        !window.getSelection()?.toString()
      ) {
        event.preventDefault();
        if (searchOpen) reader.setSearchOpen(false);
        else toggleReadingTools();
      } else if (key === "?") {
        event.preventDefault();
        setShortcutHelpOpen(true);
      } else if (key === "b") {
        event.preventDefault();
        window.dispatchEvent(new Event("folio-reader-capture-progress"));
        reader.toggleBookmark();
      } else if (key === "t" || key === "s") {
        const button = document.querySelector<HTMLButtonElement>(
          key === "t" ? '[aria-label="打开阅读目录"]' : '[aria-label="打开阅读设置"]',
        );
        if (button) {
          event.preventDefault();
          setMobileChromeVisible(true);
          button.click();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    inForeground,
    reading,
    searchOpen,
    sidebarOpen,
    toggleReadingTools,
    searchRef,
    setShortcutHelpOpen,
    setMobileChromeVisible,
  ]);

  return (event: ReactKeyboardEvent) => {
    // A tooltip left over from the focus button can consume Escape before
    // the window shortcut runs. Real overlays own their own Escape key.
    if (
      reading &&
      inForeground &&
      event.key === "Escape" &&
      !mobileChromeVisible &&
      !searchOpen &&
      !sidebarOpen &&
      !document.fullscreenElement &&
      !hasOpenOverlay()
    )
      setMobileChromeVisible(true);
  };
}
