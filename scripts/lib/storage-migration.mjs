import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

// Use a fresh origin context before starting any app that opens these databases.
export async function verifyStorageMigration(browser, origin) {
  const page = await browser.newPage();
  const root = "/@fs" + fileURLToPath(new URL("../../", import.meta.url));
  try {
    await page.goto(origin + "/manifest.webmanifest");
    const result = await page.evaluate(async (base) => {
      const { openFolioDatabase } = await import(base + "packages/browser-storage/src/database.ts");
      const { localStore, sessionStore } = await import(
        base + "packages/browser-storage/src/storage.ts"
      );
      const { openMangaModelCache } = await import(
        base + "apps/manga-studio/src/models/model-cache.ts"
      );
      function seed(name, store, value, key) {
        return new Promise((resolve, reject) => {
          const request = indexedDB.open("bcr-" + name, 1);
          request.onupgradeneeded = () => {
            const table = request.result.createObjectStore(store, key ? {} : { keyPath: "id" });
            if (key) table.put(value, key);
            else table.put(value);
          };
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        });
      }
      const rows = async (schema) => {
        const db = await openFolioDatabase(schema);
        try {
          return await new Promise((resolve, reject) => {
            const request = db.transaction(schema.store).objectStore(schema.store).getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
        } finally {
          db.close();
        }
      };
      const agent = { name: "agent", store: "sessions" };
      const old = await seed("agent", "sessions", { draft: "保留" }, "archive");
      let blocked = false;
      try {
        await rows(agent);
      } catch {
        blocked = true;
      }
      old.close();
      const sessions = await Promise.all([rows(agent), rows(agent)]);
      (await seed("diagrams", "records", "画布", "drawing")).close();
      const drawings = await rows({ name: "diagrams", store: "records" });
      (
        await seed("share-inbox", "shares", {
          id: "sample",
          files: [new File(["摘录"], "note.txt")],
        })
      ).close();
      const shares = await rows({ name: "share-inbox", store: "shares", keyPath: "id" });
      const key = "reader-pending-capture";
      sessionStorage.setItem("bcr-" + key, "tab");
      localStorage.setItem("bcr/theme", "dark");
      const theme = localStore.getItem("folio/theme");
      const capture = sessionStore.getItem("folio-" + key);
      const model = new URL("/model/resolve/main/test.bin", location.origin).href;
      await (await caches.open("bcr-manga-models-v1")).put(model, new Response("stored"));
      const data = await (await (await openMangaModelCache()).match(model)).text();
      return {
        blocked,
        sessions,
        drawings,
        shared: await shares[0].files[0].text(),
        theme,
        capture,
        oldKeys: [
          localStorage.getItem("bcr/theme"),
          sessionStorage.getItem("bcr-" + key),
          localStorage.getItem("folio-" + key),
        ],
        data,
        oldCache: await caches.has("bcr-manga-models-v1"),
      };
    }, root);
    assert.deepEqual(result, {
      blocked: true,
      sessions: [[{ draft: "保留" }], [{ draft: "保留" }]],
      drawings: ["画布"],
      shared: "摘录",
      theme: "dark",
      capture: "tab",
      oldKeys: [null, null, null],
      data: "stored",
      oldCache: false,
    });
    await page.waitForFunction(
      async () => !(await indexedDB.databases()).some((db) => db.name.startsWith("bcr-")),
    );
  } finally {
    await page.close();
  }
}
