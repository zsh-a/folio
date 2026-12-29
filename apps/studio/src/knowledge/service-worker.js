import { registerShell, installResource } from "../pwa/shell-cache.js";
import kernelUrl from "../../../../crates/kernels/pkg/folio_kernels_bg.wasm?url";
import { receiveShare } from "../pwa/share-target";
const BUILD_ID = globalThis.__FOLIO_NOTES_BUILD_ID__;
const SHELL = "knowledge";
const BUILD_MANIFEST = "/build-manifest.json";
const APP_SHELL = [
  "/notes/",
  "/notes/knowledge/",
  "/notes/manifest.webmanifest",
  "/icons/knowledge-icon-192.png",
  "/icons/knowledge-icon-512.png",
];

function isRequiredNotesAsset(url) {
  // Notes 的 runtime 启动即加载 sqlite 及其 OPFS 代理，属于关键路径，必须随
  // 外壳预缓存；只有阅读 / 媒体域的重资源（PDF worker、本地模型）
  // 不在知识库启动图里，留给运行时缓存。
  // 中文字库按可见字符分片请求，再由 fetch handler 缓存；预缓存全部
  // 分片会下载整套字库，抵消 unicode-range 与按需衬线字体的作用。
  return !/pdf\.worker|onnxruntime|transformers|MiSans-|noto-serif-sc-/u.test(url);
}

function addAsset(urls, value) {
  if (typeof value !== "string") return;
  const normalized = `/assets/${value.replace(/^\/?assets\//, "")}`;
  if (isRequiredNotesAsset(normalized)) urls.add(normalized);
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
  // 只预缓存 Notes 独立入口的模块图；宿主 Studio 的其余应用保持按需加载。
  addManifestEntry(manifest, "notes/knowledge/index.html", urls, visited);
  addManifestEntry(manifest, "knowledge-analysis-workers", urls, visited);
  // Export and restore must work even when their first use is offline.
  addManifestEntry(manifest, "src/knowledge/storage/backupArchive.ts", urls, visited);
  urls.add(kernelUrl);
  return [...urls];
}

function notesPath(url) {
  // 目录型地址与无斜杠变体都归一到预缓存的 shell 键上。
  if (url.pathname === "/notes") return "/notes/";
  if (url.pathname === "/notes/knowledge") return "/notes/knowledge/";
  return url.pathname;
}

const { navigate, asset } = registerShell(SHELL, BUILD_ID, shellUrls);

globalThis.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method === "POST" &&
    url.origin === globalThis.location.origin &&
    url.pathname === "/notes/share"
  ) {
    event.respondWith(receiveShare(request, "knowledge", "/notes/knowledge/"));
    return;
  }
  if (request.method !== "GET" || url.origin !== globalThis.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(navigate(request, notesPath(url), "/notes/knowledge/"));
    return;
  }
  event.respondWith(asset(request, notesPath(url)));
});
