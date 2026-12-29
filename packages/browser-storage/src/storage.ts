import { currentName, isFolioName, previousName } from "./namespace";

export function webStorage(resolve: () => Storage) {
  return {
    get length() {
      return resolve().length;
    },
    key(index: number) {
      const key = resolve().key(index);
      return key === null ? null : currentName(key);
    },
    getItem(key: string): string | null {
      const storage = resolve();
      const current = storage.getItem(key);
      if (current !== null || !isFolioName(key)) return current;
      const old = previousName(key);
      const raw = storage.getItem(old);
      if (raw === null) return null;
      try {
        storage.setItem(key, raw);
        if (storage.getItem(key) === raw && storage.getItem(old) === raw) storage.removeItem(old);
      } catch {
        // A full quota can prevent a second copy. Continue reading the original.
      }
      return raw;
    },
    setItem(key: string, value: string) {
      resolve().setItem(key, value);
    },
    removeItem(key: string) {
      const storage = resolve();
      // Never resurrect a cleared draft or credential on the next read.
      if (isFolioName(key)) storage.removeItem(previousName(key));
      storage.removeItem(key);
    },
  };
}

// Accessing the Storage getter can itself throw in a restricted browser.
export const localStore = webStorage(() => globalThis.localStorage);
export const sessionStore = webStorage(() => globalThis.sessionStorage);
