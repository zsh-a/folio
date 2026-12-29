// Worker scripts live under /assets/, outside every app's document scope.
// This non-application scope lets their nested imports/wasm use the same
// immutable assets already staged by each app, without a catch-all root SW.
const CACHE = "folio-worker-assets-v1";
const LEGACY = "bcr-worker-assets-v1";

async function migrateWorkerAssets() {
  if (!(await caches.has(LEGACY))) return;
  const previous = await caches.open(LEGACY);
  const current = await caches.open(CACHE);
  // Copy incrementally. If quota is exhausted, the old cache remains readable.
  for (const request of await previous.keys()) {
    if (await current.match(request)) continue;
    const response = await previous.match(request);
    if (response) await current.put(request, response);
  }
  await caches.delete(LEGACY);
}

globalThis.addEventListener("install", (event) => event.waitUntil(globalThis.skipWaiting()));
globalThis.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      globalThis.clients.claim(),
      migrateWorkerAssets().catch((error) => console.warn("离线资源缓存迁移未完成", error)),
    ]),
  );
});
globalThis.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const localAsset = url.origin === location.origin && url.pathname.startsWith("/assets/");
  if (request.method !== "GET" || !localAsset || request.mode === "navigate") return;
  event.respondWith(
    (async () => {
      const names = (await caches.keys()).filter(
        (name) =>
          name === CACHE ||
          name === LEGACY ||
          /^(?:folio|bcr)-(?:pwa-[a-z]+|reader|knowledge)-shell-\d+$/u.test(name),
      );
      for (const name of names) {
        const cached = await (await caches.open(name)).match(request);
        if (cached && !(cached.headers.get("content-type") ?? "").includes("text/html"))
          return cached;
      }
      const response = await fetch(request);
      if ((response.headers.get("content-type") ?? "").includes("text/html"))
        return Response.error();
      if (response.ok)
        await (await caches.open(CACHE)).put(request, response.clone()).catch(() => undefined);
      return response;
    })(),
  );
});
