import { MemoryStore } from "@folio/storage-opfs";
import { expect, it, vi } from "vitest";
import {
  readDerived,
  writeDerived,
  trackDerivedSources,
  stopDerivedCache,
} from "../src/content/derivedCache";
const hash = "a".repeat(64);
const other = "b".repeat(64);
const bytes = Uint8Array.of(1, 2, 3);
it("isolates versions and publications and tolerates a missing or full cache", async () => {
  const store = new MemoryStore();
  await writeDerived(store, hash, "epub-v1.json", bytes);
  expect(await readDerived(store, hash, "epub-v1.json")).toEqual(bytes);
  expect(await readDerived(store, other, "epub-v1.json")).toBeUndefined();
  expect(await readDerived(store, hash, "epub-v2.json")).toBeUndefined();
  await writeDerived(store, hash, "../file", bytes);
  await writeDerived(store, "../other", "test", bytes);
  expect(await store.list()).toHaveLength(1);
  vi.spyOn(store, "put").mockRejectedValueOnce(new Error("full"));
  await writeDerived(store, other, "text-v1.1", bytes);
  expect(await readDerived(store, other, "text-v1.1")).toBeUndefined();
});
it("reclaims orphaned derivatives without deleting the source or another book's index", async () => {
  vi.useFakeTimers();
  const store = new MemoryStore();
  try {
    trackDerivedSources(store, [hash, other]);
    await store.put("artifacts/original", bytes);
    await writeDerived(store, hash, "thumb-v1.webp", bytes);
    await writeDerived(store, other, "epub-v1.json", bytes);
    trackDerivedSources(store, [other]);
    await vi.runAllTimersAsync();
    expect(await readDerived(store, hash, "thumb-v1.webp")).toBeUndefined();
    expect(await readDerived(store, other, "epub-v1.json")).toEqual(bytes);
    expect(await store.get("artifacts/original")).toEqual(bytes);
  } finally {
    stopDerivedCache(store);
    vi.useRealTimers();
  }
});
