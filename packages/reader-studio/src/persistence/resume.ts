import { localStore } from "@folio/browser-storage";
import { READER_SESSION_STORAGE_KEY } from "./storage";

/** Only read the small session mirror. Opening the home page must not boot Reader. */
export function lastReading() {
  try {
    const raw = localStore.getItem(READER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    const book = session?.activeBookId;
    if (session?.version !== 1 || typeof book !== "string" || !book) return null;
    const progress = session.progressByBook?.[book];
    const fraction = progress?.percentage;
    return {
      book,
      percentage:
        typeof fraction === "number" && fraction >= 0 && fraction <= 1
          ? Math.round(fraction * 100)
          : null,
    };
  } catch {
    return null;
  }
}
