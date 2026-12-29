import { localStore, sessionStore } from "@folio/browser-storage";
import { createCredentialStore, type SettingsStorage } from "@folio/agent";

// Resolve storage lazily: accessing window.localStorage itself can throw.
export function browserSettingsStorage(kind: "localStorage" | "sessionStorage"): SettingsStorage {
  return kind === "sessionStorage" ? sessionStore : localStore;
}
export function createBrowserCredentials() {
  return createCredentialStore({
    session: browserSettingsStorage("sessionStorage"),
    device: browserSettingsStorage("localStorage"),
  });
}
