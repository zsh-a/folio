import { localStore } from "@folio/browser-storage";
const keys = { layout: "folio.reader.shelf.layout", start: "folio.reader.start" };

export function shelfPreference(name: keyof typeof keys) {
  try {
    return localStore.getItem(keys[name]);
  } catch {
    return null;
  }
}

export function saveShelfPreference(name: keyof typeof keys, value: string) {
  try {
    localStore.setItem(keys[name], value);
  } catch {
    // Private browsing may only allow a session-local choice.
  }
}
