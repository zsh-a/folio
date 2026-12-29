// Only keys requested by a Folio adapter are eligible. Never sweep an origin:
// other tools may share it, and session data must stay in its original tab.
function previous(key: string): string | undefined {
  return /^folio[./:-]/u.test(key) ? "bcr" + key.slice(5) : undefined;
}

export function webStorage(resolve: () => Storage) {
  return {
    get length() {
      return resolve().length;
    },
    key(index: number) {
      const key = resolve().key(index);
      return key?.replace(/^bcr(?=[./:-])/u, "folio") ?? null;
    },
    getItem(key: string): string | null {
      const storage = resolve();
      const current = storage.getItem(key);
      const old = previous(key);
      if (current !== null || !old) return current;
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
      const old = previous(key);
      // Never resurrect a cleared draft or credential on the next read.
      if (old) storage.removeItem(old);
      storage.removeItem(key);
    },
  };
}

// Accessing the Storage getter can itself throw in a restricted browser.
export const localStore = webStorage(() => globalThis.localStorage);
export const sessionStore = webStorage(() => globalThis.sessionStorage);
