import { registerShell, installResource } from "./shell-cache.js";
import kernelUrl from "../../../../crates/kernels/pkg/folio_kernels_bg.wasm?url";
import { receiveShare } from "./share-target";

// One script, separate registrations and caches; scope never comes from an untrusted URL.
const app = globalThis.__FOLIO_PWA_APPS__.find(
  (item) => item.key === new URL(globalThis.location.href).searchParams.get("app"),
);
if (!app || app.key === "knowledge" || !globalThis.registration.scope.endsWith(app.scope))
  throw new Error("Invalid PWA scope");
const BUILD_ID = globalThis.__FOLIO_READER_BUILD_ID__;
const SHELL = `pwa-${app.key}`;
const BUILD_MANIFEST = "/build-manifest.json";
const APP_SHELL = [
  app.startUrl,
  app.manifestUrl,
  ...[192, 512].map((size) => `/icons/${app.icon}-icon-${size}.png`),
];

function isRequiredAppAsset(url) {
  // Reader includes PDF resources for first-time offline imports. Other apps
  // defer PDF and local-model resources; Chinese fonts remain cached on demand.
  return (
    !/onnxruntime|transformers|MiSans-|noto-serif-sc-/u.test(url) &&
    (app.key === "reader" || !/pdf\.worker/u.test(url))
  );
}

function addAsset(urls, value) {
  if (typeof value !== "string") return;
  const normalized = `/assets/${value.replace(/^\/?assets\//, "")}`;
  if (isRequiredAppAsset(normalized)) urls.add(normalized);
}

function addManifestEntry(manifest, key, urls, visited, includeDynamic = false) {
  if (visited.has(key)) return;
  visited.add(key);
  const entry = manifest[key];
  if (entry === undefined || typeof entry !== "object" || entry === null) return;

  for (const field of ["file", "css", "assets"]) {
    const value = entry[field];
    addAsset(urls, value);
    if (Array.isArray(value)) {
      for (const asset of value) addAsset(urls, asset);
    }
  }
  const imports = includeDynamic
    ? [...(entry.imports ?? []), ...(entry.dynamicImports ?? [])]
    : entry.imports;
  if (!Array.isArray(imports)) return;
  for (const dependency of imports) {
    if (typeof dependency === "string")
      addManifestEntry(manifest, dependency, urls, visited, includeDynamic);
  }
}

async function shellUrls() {
  const manifest = await installResource(BUILD_MANIFEST, { cache: "no-store" }, (response) =>
    response.json(),
  );
  const urls = new Set(APP_SHELL);
  urls.add(BUILD_MANIFEST);
  const visited = new Set();
  // 只预缓存 App 独立入口的模块图；宿主 Studio 的其余应用保持按需加载。
  addManifestEntry(manifest, `pwa/${app.key}/index.html`, urls, visited);
  if (app.key !== "reader") {
    addManifestEntry(manifest, "src/studio-main.tsx", urls, visited);
    addManifestEntry(manifest, "knowledge-analysis-workers", urls, visited);
    addManifestEntry(manifest, "src/search/marketDocuments.ts", urls, visited);
    if (app.boot === "workspace")
      addManifestEntry(manifest, "src/workbench/Dock.tsx", urls, visited);
  }
  addManifestEntry(manifest, app.entry, urls, visited);
  if (app.precacheDynamicImports) addManifestEntry(manifest, app.entry, urls, new Set(), true);
  if (app.key === "reader") {
    // Import, indexing, metadata and backup are needed for the first offline import,
    // even when the user only visited the bundled sample book while online.
    addManifestEntry(manifest, "reader-offline-workers", urls, visited);
    for (const path of manifest["reader-text-resources"]?.assets ?? []) urls.add("/" + path);
    // A PDF shared while offline may be the first PDF this installation opens.
    for (const key of Object.keys(manifest)) {
      if (/\/pdf(?:\.worker)?\.mjs$|sqlite3-opfs-async-proxy/u.test(key))
        addManifestEntry(manifest, key, urls, visited);
    }
  }
  if (app.key === "diagram") {
    // Default native text and Mermaid text; other selectable font families cache on demand.
    for (const font of globalThis.__FOLIO_DIAGRAM_FONT_ASSETS__) urls.add(font);
  }
  // Vite emits workers as assets, so their nested wasm imports are not edges
  // in the page's static module graph. The shared compute kernel is boot-critical.
  if (app.key !== "reader") urls.add(kernelUrl);
  if (app.key === "markets") {
    // Analysis views are lazy; they must be ready for the first offline run.
    const views = manifest[app.entry]?.dynamicImports;
    if (Array.isArray(views)) {
      for (const view of views) addManifestEntry(manifest, view, urls, visited);
    }
  }
  return [...urls];
}

function appPath(url) {
  return url.pathname === app.scope.slice(0, -1) ? app.startUrl : url.pathname;
}

const { navigate, asset } = registerShell(SHELL, BUILD_ID, shellUrls);

globalThis.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    app.key === "reader" &&
    request.method === "POST" &&
    url.origin === globalThis.location.origin &&
    url.pathname === `${app.scope}share`
  ) {
    event.respondWith(receiveShare(request, "reader", app.startUrl));
    return;
  }
  if (request.method !== "GET" || url.origin !== globalThis.location.origin) return;

  if (request.mode === "navigate") {
    if (!url.pathname.startsWith(app.scope)) return;
    event.respondWith(navigate(request, appPath(url), app.startUrl));
    return;
  }
  event.respondWith(asset(request, appPath(url)));
});
