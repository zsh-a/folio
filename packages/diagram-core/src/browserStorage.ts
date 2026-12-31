import { openFolioDatabase } from "@folio/browser-storage/database";
import type { RuntimeMetadata } from "@folio/core";

/** Domain records use IDB transactions, so each window reads the durable current revision. */
export function createDiagramStorage(): RuntimeMetadata & { close: () => Promise<void> } {
  const database = openFolioDatabase({ name: "diagrams", store: "records" });
  void database.catch(() => undefined);
  async function batch(entries: ReadonlyArray<readonly [string, string | undefined]>) {
    const db = await database;
    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("records", "readwrite", { durability: "strict" });
      const records = transaction.objectStore("records");
      for (const [key, value] of entries) {
        if (value === undefined) records.delete(key);
        else records.put(value, key);
      }
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error("画布保存失败"));
      transaction.onerror = () => reject(transaction.error ?? new Error("画布保存失败"));
    });
  }
  return {
    close: async () => {
      (await database.catch(() => undefined))?.close();
    },
    async get(key) {
      const db = await database;
      return new Promise<string | undefined>((resolve, reject) => {
        const transaction = db.transaction("records", "readonly");
        const request = transaction.objectStore("records").get(key);
        transaction.oncomplete = () => {
          if (request.result !== undefined && typeof request.result !== "string")
            reject(new Error("本地画布记录损坏，原数据已保留"));
          else resolve(request.result as string | undefined);
        };
        transaction.onabort = () => reject(transaction.error ?? new Error("无法读取画布"));
        transaction.onerror = () => reject(transaction.error ?? new Error("无法读取画布"));
      });
    },
    set: (key, value) => batch([[key, value]]),
    batch,
  };
}
