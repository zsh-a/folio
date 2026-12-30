import { bookReadingSettings, type ReaderState } from "./model";
import { useMemo, useSyncExternalStore } from "react";
import { reader } from "./store";

export function useReader<T>(selector: (state: ReaderState) => T): T {
  return useSyncExternalStore(
    reader.subscribe,
    () => selector(reader.getSnapshot()),
    () => selector(reader.getSnapshot()),
  );
}

export function useBookSettings(id: string) {
  const settings = useReader((s) => s.settings);
  return useMemo(() => bookReadingSettings(settings, id), [settings, id]);
}
