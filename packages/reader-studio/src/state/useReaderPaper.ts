import { useSyncExternalStore } from "react";
import type { ReaderSettings, ReaderTheme } from "./model";
import { useReader } from "./useReader";

export type ReaderPaper = Exclude<ReaderTheme, "auto">;

/** The host already resolves its own preference, the system included, on the root element. */
function hostPaper(): ReaderPaper {
  return document.documentElement.dataset["theme"] === "dark" ? "night" : "day";
}

function subscribeHost(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** The paper actually shown; `auto` follows the workspace. */
export function useReaderPaper(): ReaderPaper {
  const theme = useReader((state) => state.settings.theme);
  const host = useSyncExternalStore<ReaderPaper>(subscribeHost, hostPaper, () => "day");
  return theme === "auto" ? host : theme;
}

export function pdfPageColor(settings: ReaderSettings, bookId: string, paper: ReaderPaper) {
  return settings.books?.[bookId]?.pdfColor ?? (paper === "night" ? "night" : "original");
}

export function usePdfPageColor(bookId: string) {
  const paper = useReaderPaper();
  return useReader((state) => pdfPageColor(state.settings, bookId, paper));
}
