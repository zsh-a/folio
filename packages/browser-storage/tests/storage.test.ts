import { describe, expect, it, vi } from "vitest";
import { webStorage } from "../src/storage";

function setup() {
  const data = new Map([
    ["bcr/theme", "dark"],
    ["bcr/other", "untouched"],
  ]);
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value);
    }),
    removeItem: (key: string) => {
      data.delete(key);
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
  };
  return { data, storage, adapter: webStorage(() => storage) };
}

describe("browser storage namespace", () => {
  it("moves only the requested record and reads the current value thereafter", () => {
    const { data, adapter } = setup();
    expect(adapter.getItem("folio/theme")).toBe("dark");
    expect(data.has("bcr/theme")).toBe(false);
    expect(data.get("bcr/other")).toBe("untouched");
    adapter.setItem("folio/theme", "light");
    expect(adapter.getItem("folio/theme")).toBe("light");
  });

  it("does not lose the source on quota failure or unconfirmed writes", () => {
    const { data, storage, adapter } = setup();
    storage.setItem
      .mockImplementationOnce(() => {
        throw new Error("quota");
      })
      .mockImplementationOnce(() => {});
    expect(adapter.getItem("folio/theme")).toBe("dark");
    expect(adapter.getItem("folio/theme")).toBe("dark");
    expect(data.get("bcr/theme")).toBe("dark");
    expect(adapter.getItem("folio/theme")).toBe("dark");
    expect(data.has("bcr/theme")).toBe(false);
  });

  it("does not overwrite the current copy or resurrect a cleared credential", () => {
    const { data, adapter } = setup();
    data.set("bcr/credentials/v1/test", "old");
    data.set("folio/credentials/v1/test", "new");
    expect(adapter.getItem("folio/credentials/v1/test")).toBe("new");
    adapter.removeItem("folio/credentials/v1/test");
    expect(adapter.getItem("folio/credentials/v1/test")).toBeNull();
  });
});
