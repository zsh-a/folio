import { useEffect, useRef } from "react";
import { useLocationSnapshot, useNavigation, useRuntimeActivity } from "@folio/react";
import { createDemoBook } from "../state/model";
import { reader, getReaderState } from "../state/store";
import { useReader } from "../state/useReader";
import { shelfPreference } from "../library/shelfPreferences";

// Both the studio and the standalone reader keep their own base URL.
export function useReaderView() {
  const { pathname, search, revision } = useLocationSnapshot();
  const navigation = useNavigation();
  const foreground = useRuntimeActivity();
  const ready = useReader((state) => state.status === "ready");
  const params = new URLSearchParams(search);
  const action = params.get("action");
  const sample = action === "sample";
  const shelf =
    !params.has("book") &&
    (params.get("view") === "shelf" || (!search && shelfPreference("start") === "shelf"));
  const applied = useRef<number | null>(null);
  useEffect(() => {
    if (!ready || !foreground || applied.current === revision) return;
    applied.current = revision;
    if (shelf || sample) {
      if (getReaderState().searchOpen) reader.setSearchOpen(false);
      if (getReaderState().sidebarOpen) reader.toggleSidebar();
    }
    if (sample) {
      const demo = createDemoBook();
      // A personal backup need not contain the example. Never replace its library.
      reader.appendRestoredBooks([demo]);
      if (getReaderState().activeBookId !== demo.id) reader.openBook(demo.id);
      navigation.navigate(pathname + "?view=reading", true);
    }
  }, [ready, foreground, revision, shelf, sample, action, pathname, navigation]);

  return {
    shelf,
    sample: sample || params.get("view") === "reading",
    focus: params.get("view") === "focus",
    read: () => {
      navigation.navigate(pathname + "?view=focus");
    },
    openShelf: () => {
      window.dispatchEvent(new Event("folio-reader-capture-progress"));
      navigation.navigate(pathname + "?view=shelf");
    },
    resume: () => {
      navigation.navigate(pathname + "?view=reading", true);
    },
  };
}
