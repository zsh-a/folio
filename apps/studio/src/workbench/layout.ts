import { localStore } from "@folio/browser-storage";
/** Shared with commands so opening the shell never imports the Dock implementation. */
export const LAYOUT_KEY = "folio.studio.layout.v2";

export function resetLayout(): void {
  localStore.removeItem(LAYOUT_KEY);
  window.location.reload();
}
