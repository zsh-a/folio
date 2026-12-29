// Only translate keys requested by an adapter. Never enumerate and rename an
// entire origin: a host can serve other apps, and session data belongs to a tab.
type FolioName = `folio${"." | "/" | ":" | "-"}${string}`;

export function isFolioName(key: string): key is FolioName {
  return /^folio[./:-]/u.test(key);
}

export function previousName(key: FolioName) {
  return "bcr" + key.slice("folio".length);
}

export function currentName(key: string) {
  return key.replace(/^bcr(?=[./:-])/u, "folio");
}
