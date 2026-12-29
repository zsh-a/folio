import { describe, expect, it } from "vitest";
import { createCredentialStore, type SettingsStorage } from "../src/knowledge/sync/credentials";

function memory(): SettingsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}
describe("credential persistence", () => {
  it("keeps memory credentials out of storage", () => {
    const session = memory(),
      device = memory(),
      store = createCredentialStore({ session, device });
    store.save("github:a", "secret", "memory");
    expect(store.get("github:a").value).toBe("secret");
    expect(session.data.size + device.data.size).toBe(0);
    expect(createCredentialStore({ session, device }).get("github:a").value).toBe("");
  });
  it("reads an old tab credential without promoting it or writing it back", () => {
    const session = memory(),
      device = memory();
    const id = "github:a";
    session.setItem(
      "folio/credentials/v1/github%3Aa",
      JSON.stringify({ version: 1, value: "old" }),
    );
    const store = createCredentialStore({ session, device });
    const previous = store.get(id);
    expect(previous).toEqual({ value: "old", scope: "memory", error: null });
    expect(createCredentialStore({ session, device }).get(id).value).toBe("old");
    expect(createCredentialStore({ session: memory(), device }).get(id).value).toBe("");
    store.save(id, "replacement", "device");
    expect(session.data.size).toBe(0);
    // A failed repository change restores the original token for this page only.
    store.save(id, previous.value, previous.scope);
    expect(store.get(id)).toEqual(previous);
    expect(session.data.size + device.data.size).toBe(0);
  });
  it("removes previous copies on downgrade and deletion; isolates repositories", () => {
    const session = memory(),
      device = memory(),
      store = createCredentialStore({ session, device });
    store.save("github:a", "secret", "device");
    store.save("github:owner/repo", "token", "device");
    expect(createCredentialStore({ device }).get("github:a").value).toBe("secret");
    store.save("github:a", "secret", "memory");
    expect(createCredentialStore({ device }).get("github:a").value).toBe("");
    expect(session.data.size).toBe(0);
    store.save("github:owner/repo", "", "memory");
    expect(device.data.size).toBe(0);
  });
  it("fails visibly without disclosing the secret or claiming old copies were cleared", () => {
    const broken: SettingsStorage = {
      getItem: () => {
        throw new Error("secret");
      },
      setItem: () => {
        throw new Error("secret");
      },
      removeItem: () => {
        throw new Error("secret");
      },
    };
    const store = createCredentialStore({ device: broken });
    expect(store.get("test").error).toBeTruthy();
    const result = store.save("test", "private-key", "device");
    expect(result.scope).toBe("memory");
    expect(result.error).toContain("旧副本可能未清除");
    expect(result.error).not.toContain("secret");
    expect(result.value).toBe("private-key");
  });
  it("does not overwrite corrupted records on read", () => {
    const device = memory();
    device.setItem("folio/credentials/v1/test", "bad-json");
    expect(createCredentialStore({ device }).get("test").error).toBeTruthy();
    expect(device.getItem("folio/credentials/v1/test")).toBe("bad-json");
  });
});
