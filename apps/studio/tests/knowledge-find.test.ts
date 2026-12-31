import { describe, expect, it } from "vitest";
import { opensNoteFind } from "../src/knowledge/editor/noteFind";

const press = (key: string, keys: Partial<Record<"ctrl" | "meta" | "shift" | "alt", true>>) => ({
  key,
  ctrlKey: keys.ctrl ?? false,
  metaKey: keys.meta ?? false,
  shiftKey: keys.shift ?? false,
  altKey: keys.alt ?? false,
});

describe("find inside a note", () => {
  it("opens with the platform shortcut", () => {
    expect(opensNoteFind(press("f", { ctrl: true }), false)).toBe(true);
    expect(opensNoteFind(press("f", { meta: true }), true)).toBe(true);
    // Ctrl+F moves the caret on macOS.
    expect(opensNoteFind(press("f", { ctrl: true }), true)).toBe(false);
  });

  it("leaves the shifted shortcut to the workspace search", () => {
    expect(opensNoteFind(press("f", { ctrl: true, shift: true }), false)).toBe(false);
    expect(opensNoteFind(press("f", { meta: true, shift: true }), true)).toBe(false);
  });
});
