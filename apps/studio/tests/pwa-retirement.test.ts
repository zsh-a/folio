import { afterEach, describe, expect, it, vi } from "vitest";
import { retireQuantShell } from "../src/pwa/retire-quant";

function environment() {
  const origin = "https://folio.example";
  const markers = new Map<string, string>();
  const registration = {
    scope: origin + "/pwa/quant/",
    active: { scriptURL: origin + "/pwa/sw.js?app=quant" },
    unregister: vi.fn(async () => true),
  };
  const getRegistration = vi.fn(async () => registration);
  const remove = vi.fn(async () => true);
  vi.stubGlobal("location", { origin });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => markers.get(key),
    setItem: (key: string, value: string) => markers.set(key, value),
  });
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration } });
  vi.stubGlobal("caches", {
    keys: async () => [
      "folio-pwa-quant-shell-120",
      "bcr-pwa-quant-shell-1",
      "folio-pwa-markets-shell-99",
    ],
    delete: remove,
  });
  return { getRegistration, registration, remove };
}

afterEach(() => vi.unstubAllGlobals());

describe("retired PWA cleanup", () => {
  it("does not repeat a successful cleanup across app launches", async () => {
    const { registration, getRegistration, remove } = environment();
    await retireQuantShell();
    await retireQuantShell();
    expect(getRegistration).toHaveBeenCalledTimes(1);
    expect(registration.unregister).toHaveBeenCalledTimes(1);
    expect(remove.mock.calls).toEqual([["folio-pwa-quant-shell-120"], ["bcr-pwa-quant-shell-1"]]);
  });
  it("retries on failure and never unregisters a parent scope", async () => {
    const { registration, getRegistration, remove } = environment();
    registration.scope = "https://folio.example/";
    remove.mockRejectedValueOnce(new Error("busy"));
    await expect(retireQuantShell()).rejects.toThrow("busy");
    await retireQuantShell();
    expect(getRegistration).toHaveBeenCalledTimes(2);
    expect(registration.unregister).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(3);
  });
  it("leaves unrelated scripts at the same scope alone", async () => {
    const { registration, remove } = environment();
    registration.active.scriptURL += "-other";
    await retireQuantShell();
    expect(registration.unregister).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
