// These three databases have one object store each. Import only while creating
// the destination: another tab's existing Folio records always take priority.
type Schema =
  | { name: "agent"; store: "sessions"; keyPath?: never }
  | { name: "diagrams"; store: "records"; keyPath?: never }
  | { name: "share-inbox"; store: "shares"; keyPath: "id" };
type Rows = { keys: IDBValidKey[]; values: unknown[] };

function open(
  name: string,
  version: number,
  upgrade: (db: IDBDatabase, tx: IDBTransaction, oldVersion: number) => void,
) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    let blocked = false;
    const request = indexedDB.open(name, version);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("请关闭其他标签页后重试存储迁移"));
    };
    request.onupgradeneeded = (event) => {
      const tx = request.transaction!;
      if (blocked) return tx.abort();
      upgrade(request.result, tx, event.oldVersion);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) return db.close();
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

function readRows(db: IDBDatabase, store: string): Promise<Rows> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store);
    const table = tx.objectStore(store);
    const keys = table.getAllKeys();
    const values = table.getAll();
    tx.oncomplete = () => resolve({ keys: keys.result, values: values.result });
    tx.onabort = () => reject(tx.error);
  });
}

async function openStore({ name, store, keyPath }: Schema) {
  const target = "folio-" + name;
  const source = "bcr-" + name;
  let rows: Rows | undefined;
  const databases = await indexedDB.databases?.();
  if (
    !databases ||
    (!databases.some((db) => db.name === target) && databases.some((db) => db.name === source))
  ) {
    // The old client opens v1. A version change closes old connections before
    // copying and prevents a racing v1 writer. Abort creation on a clean origin.
    let absent = false;
    const legacy = await open(source, 2, (db, tx, version) => {
      if (version === 0) {
        absent = true;
        tx.abort();
      } else if (db.objectStoreNames.length !== 1 || !db.objectStoreNames.contains(store))
        tx.abort();
    }).catch((error) => {
      if (!absent) throw error;
    });
    if (legacy) {
      try {
        if (legacy.objectStoreNames.length !== 1 || !legacy.objectStoreNames.contains(store))
          throw new Error("旧版存储结构不匹配，原记录已保留");
        rows = await readRows(legacy, store);
      } finally {
        legacy.close();
      }
    }
  }

  let copied = false;
  const db = await open(target, 1, (database, tx) => {
    const table = database.createObjectStore(store, keyPath ? { keyPath } : undefined);
    if (!rows) return;
    const { keys, values } = rows;
    for (const [i, value] of values.entries()) {
      if (keyPath) table.add(value);
      else table.add(value, keys[i]);
    }
    // IDB.add is atomic in this versionchange transaction, including File data.
    const check = table.getAllKeys();
    check.onsuccess = () => {
      if (
        check.result.length !== keys.length ||
        check.result.some((key, i) => indexedDB.cmp(key, keys[i]!) !== 0)
      )
        tx.abort();
      else copied = true;
    };
  });
  // onsuccess follows commit; never remove the source after an abort or merge.
  if (copied) {
    const deletion = indexedDB.deleteDatabase(source);
    deletion.onerror = () => console.warn("旧版数据库清理未完成", source);
  }
  return db;
}

export async function openFolioDatabase(schema: Schema): Promise<IDBDatabase> {
  return globalThis.navigator?.locks
    ? navigator.locks.request("folio:migrate:" + schema.name, () => openStore(schema))
    : openStore(schema);
}
