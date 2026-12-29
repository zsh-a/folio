/** Repository tokens stay outside workspace storage and exports. */
export type CredentialScope = "memory" | "device";
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export interface CredentialSnapshot {
  readonly value: string;
  readonly scope: CredentialScope;
  readonly error: string | null;
}
export function createCredentialStore(
  storage: {
    session?: Pick<SettingsStorage, "getItem" | "removeItem">;
    device?: SettingsStorage;
  } = {},
) {
  const cache = new Map<string, CredentialSnapshot>();
  const listeners = new Set<() => void>();
  const key = (id: string) => `folio/credentials/v1/${encodeURIComponent(id)}`;
  function get(id: string): CredentialSnapshot {
    const existing = cache.get(id);
    if (existing) return existing;
    let result: CredentialSnapshot = { value: "", scope: "memory", error: null };
    try {
      for (const scope of ["session", "device"] as const) {
        const raw = storage[scope]?.getItem(key(id));
        if (!raw) continue;
        const data: unknown = JSON.parse(raw);
        if (
          !data ||
          typeof data !== "object" ||
          !("version" in data) ||
          data.version !== 1 ||
          !("value" in data) ||
          typeof data.value !== "string"
        )
          throw new Error("Invalid credential record");
        // Read old tab tokens until the next save or clear. Never persist them on rollback.
        result = { value: data.value, scope: scope === "session" ? "memory" : scope, error: null };
        break;
      }
    } catch {
      result = { value: "", scope: "memory", error: "无法恢复凭据，请重新填写；未覆盖原存储。" };
    }
    cache.set(id, result);
    return result;
  }
  function save(id: string, value: string, scope: CredentialScope): CredentialSnapshot {
    if (scope !== "memory" && scope !== "device") throw new Error("无效的凭据保存范围");
    let failed = false;
    // Always attempt both removals. A downgrade must not leave the old device copy silently.
    for (const adapter of [storage.session, storage.device]) {
      try {
        adapter?.removeItem(key(id));
      } catch {
        failed = true;
      }
    }
    const trimmed = value.trim();
    if (!failed && trimmed && scope === "device") {
      try {
        const adapter = storage.device;
        if (!adapter) throw new Error("Storage unavailable");
        adapter.setItem(key(id), JSON.stringify({ version: 1, value: trimmed }));
      } catch {
        failed = true;
      }
    }
    const result: CredentialSnapshot = {
      value: trimmed,
      scope: failed || !trimmed ? "memory" : scope,
      error: failed
        ? "凭据仅本页可用：存储操作失败，旧副本可能未清除。请检查浏览器权限或清除本站数据后重试。"
        : null,
    };
    cache.set(id, result);
    for (const listener of listeners) listener();
    return result;
  }
  return {
    get,
    save,
    subscribe(this: void, listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
