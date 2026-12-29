const DONE = "folio/migrations/retired-quant-v1";

/** Only retire our exact worker. getRegistration may instead return the root scope. */
export async function retireQuantShell(): Promise<void> {
  try {
    if (localStorage.getItem(DONE) === "1") return;
  } catch {
    // A site can have access to service workers but not local storage.
  }
  const scope = new URL("/pwa/quant/", location.origin).href;
  const registration = await navigator.serviceWorker.getRegistration(scope);
  if (registration?.scope === scope) {
    const expected = new URL("/pwa/sw.js?app=quant", location.origin).href;
    const workers = [registration.active, registration.waiting, registration.installing];
    if (!workers.some(Boolean) || workers.some((worker) => worker && worker.scriptURL !== expected))
      return;
    if (!(await registration.unregister())) return;
  }
  for (const name of await caches.keys()) {
    if (/^(?:bcr|folio)-pwa-quant-shell-/u.test(name)) await caches.delete(name);
  }
  // A failed cleanup must remain retryable on the next successful registration.
  try {
    localStorage.setItem(DONE, "1");
  } catch {
    // Cleanup is idempotent even when the completion marker cannot be stored.
  }
}
