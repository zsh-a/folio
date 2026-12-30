// Keep the root worker self-contained for existing classic registrations.
import { registerShell, installResource, networkOnly } from "./pwa/shell-cache.js?classic";
const BUILD_ID = globalThis.__FOLIO_READER_BUILD_ID__;
const SHELL = "reader";
const BUILD_MANIFEST = "/build-manifest.json";
const APP_SHELL = [
  "/",
  "/reader",
  "/manifest.webmanifest",
  "/icons/reader-icon-192.svg",
  "/icons/reader-icon-512.svg",
];

function isRequiredReaderAsset(url) {
  // These are loaded only by metadata warmup or PDF reading. Leaving them to
  // the runtime cache keeps PWA installation and first launch lightweight.
  return !/pdf\.worker|sqlite3(?:-opfs-async-proxy)?|\.wasm$|MiSans-|noto-serif-sc-/u.test(url);
}

function addAsset(urls, value) {
  if (typeof value !== "string") return;
  const normalized = `/assets/${value.replace(/^\/?assets\//, "")}`;
  if (isRequiredReaderAsset(normalized)) urls.add(normalized);
}

function addManifestEntry(manifest, key, urls, visited) {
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
  const imports = entry.imports;
  if (!Array.isArray(imports)) return;
  for (const dependency of imports) {
    if (typeof dependency === "string") addManifestEntry(manifest, dependency, urls, visited);
  }
}

async function shellUrls() {
  const manifest = await installResource(BUILD_MANIFEST, { cache: "no-store" }, (response) =>
    response.json(),
  );
  const urls = new Set(APP_SHELL);
  urls.add(BUILD_MANIFEST);
  const visited = new Set();
  // 工作区外壳在引导时按 URL 分流到 Reader 或 Studio；两条静态图都要随外壳
  // 原子预缓存。重度按需资产（PDF worker、sqlite 代理、wasm）仍走运行时缓存。
  addManifestEntry(manifest, "index.html", urls, visited);
  addManifestEntry(manifest, "src/reader-main.tsx", urls, visited);
  for (const path of manifest["reader-text-resources"]?.assets ?? []) urls.add("/" + path);
  addManifestEntry(manifest, "src/studio-main.tsx", urls, visited);
  addManifestEntry(manifest, "knowledge-analysis-workers", urls, visited);
  // These features leave the static entry graph but retain first-use offline support.
  addManifestEntry(manifest, "src/workbench/Dock.tsx", urls, visited);
  addManifestEntry(manifest, "src/search/marketDocuments.ts", urls, visited);
  return [...urls];
}

const { navigate, asset } = registerShell(SHELL, BUILD_ID, shellUrls);

globalThis.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== globalThis.location.origin) return;

  if (request.mode === "navigate") {
    // The Notes PWA owns /notes/ through its own scoped service worker. Until
    // that worker is registered this shell must stay out of the way: serving
    // the Studio SPA under a notes address would boot the wrong router.
    if (
      url.pathname === "/notes" ||
      url.pathname.startsWith("/notes/") ||
      url.pathname === "/pwa" ||
      url.pathname.startsWith("/pwa/")
    ) {
      event.respondWith(networkOnly(request));
      return;
    }
    event.respondWith(
      navigate(request, url.pathname, url.pathname.startsWith("/reader") ? "/reader" : "/"),
    );
    return;
  }
  event.respondWith(asset(request, url.pathname));
});
