import { pwaBuildManifest } from "./pwa-build";
import { diagramAssets } from "./diagram-assets";
import { PWA_APPS } from "./src/pwa/apps";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite-plus";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
// Micromark's browser entity decoder uses document.createElement. Resolve its
// DOM-free implementation for both page and Worker so their semantics agree.
const entityDecoder = createRequire(require.resolve("micromark-util-decode-string")).resolve(
  "decode-named-character-reference",
);

// Keep the build timestamp in the service-worker source itself. A deployment
// with unchanged application chunks must still produce different sw.js bytes,
// otherwise an installed PWA has no signal that a new release is available.
const buildId = String(Date.now());
const { version } = require("../../package.json") as { version: string };
const release = { version, buildId, commit: process.env.GITHUB_SHA ?? null };
const readerWorkerAssets = new Set<string>();
const knowledgeWorkerAssets = new Set<string>();

const initialTheme: Plugin = {
  name: "folio-initial-theme",
  transformIndexHtml() {
    const children = readFileSync(new URL("./src/pwa/theme-bootstrap.js", import.meta.url), "utf8");
    return [{ tag: "script", children, injectTo: "head-prepend" }];
  },
};

export default defineConfig({
  resolve: { alias: { "decode-named-character-reference": entityDecoder } },
  plugins: [
    tailwindcss(),
    react(),
    initialTheme,
    pwaBuildManifest(readerWorkerAssets, knowledgeWorkerAssets),
    {
      name: "folio-release",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify(release) });
      },
    },
    diagramAssets(),
  ],
  define: {
    __FOLIO_APP_VERSION__: JSON.stringify(
      `v${version} · ${new Date(Number(buildId)).toISOString().replace(/[-:]/gu, "").replace("T", ".").slice(0, 15)}`,
    ),
    "globalThis.__FOLIO_READER_BUILD_ID__": JSON.stringify(buildId),
    "globalThis.__FOLIO_PWA_APPS__": JSON.stringify(PWA_APPS),
    "globalThis.__FOLIO_NOTES_BUILD_ID__": JSON.stringify(buildId),
  },
  build: {
    // The service workers read this stable manifest at install time to
    // precache their hashed entry graphs without hard-coding filenames.
    manifest: "build-manifest.json",
    rolldownOptions: {
      input: {
        index: new URL("./index.html", import.meta.url).pathname,
        ...Object.fromEntries(
          PWA_APPS.filter((app) => app.key !== "knowledge").map((app) => [
            `pwa-${app.key}`,
            new URL(`./pwa/${app.key}/index.html`, import.meta.url).pathname,
          ]),
        ),
        "pwa-assets-worker": new URL("./src/pwa/assets-worker.js", import.meta.url).pathname,
        "pwa-service-worker": new URL("./src/pwa/service-worker.js", import.meta.url).pathname,
        "service-worker": new URL("./src/service-worker.js", import.meta.url).pathname,
        notes: new URL("./notes/knowledge/index.html", import.meta.url).pathname,
        "notes-service-worker": new URL("./src/knowledge/service-worker.js", import.meta.url)
          .pathname,
      },
      output: {
        // Every page needs these. Left alone they become dozens of sub-2 KB
        // files, each paying for its own request. Only code that is already
        // loaded together is merged, so no page downloads more than before.
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: "icons", test: /node_modules[\\/]lucide-react[\\/]/u, minShareCount: 2 },
            {
              name: "router",
              test: /node_modules[\\/]@tanstack[\\/](?:react-)?(?:router|store|history)/u,
              minShareCount: 2,
            },
            {
              name: "base",
              test: /[\\/]packages[\\/](?:browser-storage|shell-contract)[\\/]src[\\/]/u,
              minShareCount: 2,
            },
            {
              name: "core",
              test: /[\\/]packages[\\/](?:core|storage-opfs)[\\/]src[\\/]/u,
              minShareCount: 2,
            },
          ],
        },
        entryFileNames: (chunk) =>
          chunk.name === "pwa-assets-worker"
            ? "assets/sw.js"
            : chunk.name === "pwa-service-worker"
              ? "pwa/sw.js"
              : chunk.name === "service-worker"
                ? "sw.js"
                : chunk.name === "notes-service-worker"
                  ? "notes/sw.js"
                  : "assets/[name]-[hash].js",
      },
    },
  },
  optimizeDeps: {
    // emscripten / onnxruntime 类模块不做 esbuild 预打包；wasm 路径由 locateFile 注入
    exclude: ["@sqlite.org/sqlite-wasm", "@huggingface/transformers"],
  },
  worker: {
    plugins: () => [
      {
        name: "folio-reader-offline-workers",
        generateBundle(_options, bundle) {
          const reader = Object.values(bundle).some(
            (entry) =>
              entry.type === "chunk" &&
              entry.isEntry &&
              /(?:reader-(?:parse|index|txt|image|import)|pdfReflow)\.worker\.ts$/u.test(
                entry.facadeModuleId ?? "",
              ),
          );
          if (reader) for (const name of Object.keys(bundle)) readerWorkerAssets.add(name);
          const knowledge = Object.values(bundle).some(
            (entry) =>
              entry.type === "chunk" &&
              entry.isEntry &&
              /\/knowledge\/(?:notes\/markdownAnalysis|relations\/relations)\.worker\.ts$/u.test(
                entry.facadeModuleId ?? "",
              ),
          );
          if (knowledge) for (const name of Object.keys(bundle)) knowledgeWorkerAssets.add(name);
        },
      },
    ],
    // transformers.js 在 worker 内动态 import 分包，需要 es 格式
    format: "es",
  },
  server: {
    // 持久化走查与 OPFS origin 固定，避免端口漂移导致缓存/项目不可见。
    port: 5199,
    strictPort: true,
    headers: {
      // §11：credentialless 保留 SharedArrayBuffer 隔离，同时允许行情 SDK 的 JSONP 搜索脚本。
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
  },
});
