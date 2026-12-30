import type { BinaryStore } from "@folio/storage-opfs";

// Separate namespace: neither originals nor portable snapshots depend on this cache.
const ROOT = "reader/derived-v1/";
const MAX_ENTRY = 8 * 1024 * 1024;
const BUDGET = 128 * 1024 * 1024;
const SOURCE = /^[a-f0-9]{64}$/u;
const KEY = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,179}$/u;
const states = new WeakMap<BinaryStore, CacheState>();
interface CacheState {
  sources: Set<string>;
  touched: Map<string, number>;
  written: number;
  timer?: ReturnType<typeof setTimeout> | undefined;
  trimming?: boolean;
}

function pathFor(hash: string | undefined, key: string) {
  return hash && SOURCE.test(hash) && KEY.test(key) ? ROOT + hash + "/" + key : undefined;
}

export async function readDerived(store: BinaryStore, hash: string | undefined, key: string) {
  const path = pathFor(hash, key);
  if (!path) return;
  try {
    let data: Uint8Array | undefined;
    if (store.getBlob) {
      const file = await store.getBlob(path);
      if (!file || file.size > MAX_ENTRY) return;
      data = new Uint8Array(await file.arrayBuffer());
    } else data = await store.get(path);
    if (!data || data.byteLength > MAX_ENTRY) return;
    states.get(store)?.touched.set(path, Date.now());
    return data;
  } catch {
    return;
  }
}

export async function writeDerived(
  store: BinaryStore,
  hash: string | undefined,
  key: string,
  bytes: Uint8Array,
) {
  const path = pathFor(hash, key);
  if (!path || bytes.byteLength > MAX_ENTRY) return;
  try {
    await store.put(path, bytes);
    const state = states.get(store);
    if (state) {
      state.touched.set(path, Date.now());
      state.written += bytes.byteLength;
      if (state.written >= BUDGET / 8) scheduleTrim(store, state);
    }
  } catch {
    // A full disk must never make a source document unreadable.
  }
}

function scheduleTrim(store: BinaryStore, state: CacheState) {
  if (state.timer || state.trimming) return;
  state.timer = setTimeout(() => {
    state.timer = undefined;
    void trim(store, state)
      .catch(() => {})
      .finally(() => {
        state.trimming = false;
      });
  }, 5000);
}

// Sweep after startup and book removal, not on every page turn. Inspect file
// handles, never the full bytes. The most recently used entries survive first.
async function trim(store: BinaryStore, state: CacheState) {
  state.trimming = true;
  state.written = 0;
  const entries = [];
  for (const path of await store.list(ROOT)) {
    const [hash, key] = path.slice(ROOT.length).split("/");
    if (!key || pathFor(hash, key) !== path || !hash) continue;
    const touched = state.touched.get(path);
    if (states.get(store) !== state) return;
    if (!state.sources.has(hash)) {
      // An import can write a manifest just before adding the book to the shelf.
      if (!touched) await store.delete(path);
      continue;
    }
    const blob = await store.getBlob?.(path);
    const size = blob?.size ?? (await store.size(path));
    if (size === undefined) continue;
    entries.push({
      path,
      size,
      used: touched ?? (blob && "lastModified" in blob ? Number(blob.lastModified) : 0),
    });
  }
  entries.sort((a, b) => b.used - a.used);
  let bytes = 0;
  for (const entry of entries) {
    if (states.get(store) !== state) return;
    if (bytes + entry.size <= BUDGET) {
      bytes += entry.size;
      continue;
    }
    if ((state.touched.get(entry.path) ?? 0) > entry.used) continue;
    await store.delete(entry.path);
    state.touched.delete(entry.path);
  }
}

export function trackDerivedSources(store: BinaryStore, hashes: Iterable<string>) {
  const sources = new Set(hashes);
  let state = states.get(store);
  if (!state) {
    state = { sources, written: 0, touched: new Map() };
    states.set(store, state);
  } else {
    const previous = state.sources;
    state.sources = sources;
    if (!Array.from(previous).some((hash) => !sources.has(hash))) return;
    for (const path of state.touched.keys()) {
      if (!sources.has(path.slice(ROOT.length, ROOT.length + 64))) state.touched.delete(path);
    }
  }
  scheduleTrim(store, state);
}

export function stopDerivedCache(store: BinaryStore) {
  const state = states.get(store);
  if (state?.timer) clearTimeout(state.timer);
  states.delete(store);
}
