import { useCallback, useSyncExternalStore } from "react";
import type { ReaderSection } from "@folio/reader-core";
import { pageRatio, subscribePageRatio } from "./pdfGeometry";

export function usePageRatio(section: ReaderSection, fallback: number) {
  const subscribe = useCallback(
    (notify: () => void) => subscribePageRatio(section, notify),
    [section],
  );
  return useSyncExternalStore(subscribe, () => pageRatio(section, fallback));
}
