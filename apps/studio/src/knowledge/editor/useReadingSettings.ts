import { localStore } from "@folio/browser-storage";
import { useSyncExternalStore } from "react";
import {
  decodeReadingSettings,
  defaultReadingSettings,
  READING_SETTINGS_KEY,
  type ReadingSettings,
} from "./readingSettings";

function read() {
  try {
    return decodeReadingSettings(localStore.getItem(READING_SETTINGS_KEY));
  } catch {
    return defaultReadingSettings;
  }
}

// The note toolbar and the workspace preferences edit the same in-memory
// snapshot, including when the browser has denied persistent storage.
let snapshot = { settings: read(), error: "" };
const listeners = new Set<() => void>();
function publish(settings: ReadingSettings, error = "") {
  snapshot = { settings, error };
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function updateSettings(patch: Partial<ReadingSettings>) {
  const next = { ...snapshot.settings, ...patch };
  try {
    localStore.setItem(READING_SETTINGS_KEY, JSON.stringify({ version: 1, ...next }));
    publish(next);
  } catch {
    publish(next, "设置仅在本页生效，无法保存到浏览器。");
  }
}
const onStorage = (event: StorageEvent) => {
  if (event.key === READING_SETTINGS_KEY || event.key === null) publish(read());
};
window.addEventListener("storage", onStorage);
if (import.meta.hot)
  import.meta.hot.dispose(() => window.removeEventListener("storage", onStorage));

export function useReadingSettings() {
  const { settings, error } = useSyncExternalStore(subscribe, () => snapshot);
  return { settings, error, updateSettings };
}
