import { afterEach, describe, expect, it, vi } from "vitest";
import { createReaderRuntime } from "../src/runtime/readerRuntimeCore";
import {
  closeReaderRuntime,
  persistReaderSnapshot,
} from "../src/persistence/readerPersistenceQueue";
import { reader } from "../src/state/store";
import { createDemoBook, DEFAULT_READER_SETTINGS } from "../src/state/model";

afterEach(() => vi.unstubAllGlobals());

describe("Reader writer ownership", () => {
  it("keeps the lease through final persistence, blocks late mirrors, and allows reopening", async () => {
    const held = new Set<string>();
    const readerLocks = ["folio:project:reader", "bcr:project:reader"];
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {
      locks: {
        request: async (
          name: string,
          _options: unknown,
          callback: (lock: object | null) => Promise<void>,
        ) => {
          if (held.has(name)) return callback(null);
          held.add(name);
          try {
            await callback({ name });
          } finally {
            held.delete(name);
          }
        },
      },
    });
    const local = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => local.get(key) ?? null,
      setItem: (key: string, value: string) => {
        local.set(key, value);
      },
    });
    const runtime = await createReaderRuntime();
    reader.hydrate([createDemoBook()], {}, DEFAULT_READER_SETTINGS);
    await expect(createReaderRuntime()).rejects.toThrow("其他页面");
    let release!: () => void;
    let entered!: () => void;
    const writing = new Promise<void>((done) => {
      entered = done;
    });
    const blocked = new Promise<void>((done) => {
      release = done;
    });
    runtime.meta = {
      kvSet: async () => {
        entered();
        await blocked;
      },
      close: async () => {},
    } as never;
    const closing = closeReaderRuntime(runtime);
    await writing;
    expect([...held]).toEqual(readerLocks);
    await expect(createReaderRuntime()).rejects.toThrow("其他页面");
    const mirror = local.get("folio.reader.session.v1");
    reader.setSettings({ fontSize: 28 });
    await expect(persistReaderSnapshot(runtime, { strict: true })).rejects.toThrow("不可写");
    expect(local.get("folio.reader.session.v1")).toBe(mirror);
    release();
    await closing;
    expect(held.size).toBe(0);
    const reopened = await createReaderRuntime();
    expect([...held]).toEqual(readerLocks);
    await reopened.dispose?.();
    expect(held.size).toBe(0);
  });
});
