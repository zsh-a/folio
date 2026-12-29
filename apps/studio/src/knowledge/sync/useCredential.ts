import { useSyncExternalStore } from "react";
import { localStore, sessionStore } from "@folio/browser-storage";
import { createCredentialStore } from "./credentials";

export const credentials = createCredentialStore({ session: sessionStore, device: localStore });

export function useCredential(id: string) {
  return useSyncExternalStore(
    credentials.subscribe,
    () => credentials.get(id),
    () => credentials.get(id),
  );
}
