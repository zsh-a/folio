import { describe, expect, it } from "vitest";
import { draftStorageKey, NoteDraft, type DraftStorage } from "../src/knowledge/editor/draft";
import { KnowledgeStore } from "@folio/knowledge-core/store";
import { newNote } from "@folio/knowledge-core/model";

async function setup(body = "original") {
  const data = new Map<string, string>(),
    drafts = new Map<string, string>();
  let write = async () => {};
  const store = new KnowledgeStore({
    get: async (key) => data.get(key),
    set: async (key, value) => {
      await write();
      data.set(key, value);
    },
  });
  const note = { ...newNote("Test"), body };
  await store.saveNote(note, null);
  const storage: DraftStorage = {
    getItem: (key) => drafts.get(key) ?? null,
    setItem: (key, value) => {
      drafts.set(key, value);
    },
    removeItem: (key) => {
      drafts.delete(key);
    },
  };
  return {
    store,
    note,
    storage,
    drafts,
    controller: new NoteDraft(note, store, storage),
    onWrite: (next: () => Promise<void>) => {
      write = next;
    },
  };
}

describe("note draft controller", () => {
  it("waits for durable writes and drains edits made during a save", async () => {
    const s = await setup(),
      gate = Promise.withResolvers<void>(),
      started = Promise.withResolvers<void>();
    s.onWrite(async () => {
      started.resolve();
      await gate.promise;
    });
    s.controller.change({ body: "first" });
    const saving = s.controller.flush();
    await started.promise;
    expect(s.controller.getSnapshot().dirty).toBe(true);
    s.controller.change({ body: "second" });
    expect(s.controller.flush()).toBe(saving);
    gate.resolve();
    await Promise.all([saving, s.controller.flush()]);
    expect(s.store.getSnapshot().notes[s.note.id]?.body).toBe("second");
    expect(s.controller.getSnapshot().dirty).toBe(false);
    expect(s.drafts.size).toBe(0);
  });

  it("retains failed drafts, restores them and retries without losing the base", async () => {
    const s = await setup();
    s.controller.change({ body: "unsaved" });
    s.onWrite(async () => {
      throw new Error("disk full");
    });
    await expect(s.controller.flush()).rejects.toThrow("disk full");
    expect(s.controller.getSnapshot()).toMatchObject({
      dirty: true,
      status: "保存失败 · 草稿保留",
    });
    const restored = new NoteDraft(s.note, s.store, s.storage);
    expect(restored.getSnapshot().note.body).toBe("unsaved");
    s.onWrite(async () => {});
    await restored.flush();
    expect(s.store.getSnapshot().notes[s.note.id]?.body).toBe("unsaved");
  });

  it("does not replace a dirty draft when a remote snapshot arrives", async () => {
    const s = await setup();
    s.controller.change({ body: "local" });
    s.controller.receive({ ...s.note, body: "remote" });
    expect(s.controller.getSnapshot().note.body).toBe("local");
    s.controller.setLocked(true);
    await expect(s.controller.flush()).rejects.toThrow("冲突");
    expect(() => s.controller.change({ body: "blocked" })).toThrow("冲突");
  });

  it("blocks editing rather than overwriting an unreadable recovery copy", async () => {
    const s = await setup();
    s.storage.setItem(`folio/knowledge-draft/v1/${s.note.id}`, "broken");
    const draft = new NoteDraft(s.note, s.store, s.storage);
    expect(draft.editable).toBe(false);
    expect(() => draft.change({ body: "replacement" })).toThrow("无法读取");
    expect(s.drafts.values().next().value).toBe("broken");
  });
});

describe("incremental recovery", () => {
  const body = "中文🙂".repeat(6000);
  it("coalesces typing, preserves UTF-16 multi-range changes, and synchronously recovers every key", async () => {
    const s = await setup(body);
    const key = draftStorageKey(s.note.id);
    const expectCurrent = () =>
      expect(new NoteDraft(s.note, s.store, s.storage).getSnapshot().note).toEqual(
        s.controller.getSnapshot().note,
      );
    s.controller.change({ body: "首" + body + "末" }, [
      { from: 0, to: 0, insert: "首" },
      { from: body.length, to: body.length, insert: "末" },
    ]);
    expectCurrent();
    const checkpoint = [...s.drafts.entries()].find(([k]) => k !== key)!;
    const initial = s.controller.getSnapshot().note.body;
    for (const insert of ["z", "zh", "中", "中文", ""]) {
      const previous = s.controller.getSnapshot().note.body;
      s.controller.change({ body: initial + insert }, [
        { from: initial.length, to: previous.length, insert },
      ]);
      expectCurrent();
      expect(s.drafts.get(checkpoint[0])).toBe(checkpoint[1]);
      expect(s.drafts.get(key)!.length).toBeLessThan(512);
    }
    s.controller.changeTitle("待确认");
    await s.controller.flush();
    const saved = s.store.getSnapshot().notes[s.note.id]!;
    const reopened = new NoteDraft(saved, s.store, s.storage);
    expect(reopened.getSnapshot()).toMatchObject({
      proposedTitle: "待确认",
      dirty: false,
      note: { body: initial },
    });
    reopened.cancelRename();
    expect(s.drafts.size).toBe(0);
  });

  it("survives a failed checkpoint commit, then recovers the next edit against the original base", async () => {
    const s = await setup(body);
    const key = draftStorageKey(s.note.id);
    const set = s.storage.setItem;
    const recover = () => new NoteDraft(s.note, s.store, s.storage).getSnapshot();
    s.controller.change({ body: body + "A" }, [
      { from: body.length, to: body.length, insert: "A" },
    ]);
    s.storage.setItem = (k, v) => {
      if (k === key) throw new Error("quota");
      set(k, v);
    };
    s.controller.change({ tags: ["new"] });
    expect(s.controller.getSnapshot().error).toContain("草稿备份失败");
    expect(recover()).toMatchObject({ note: { body: body + "A", tags: [] } });
    s.storage.setItem = set;
    s.controller.change({ body: body + "AB" }, [
      { from: body.length + 1, to: body.length + 1, insert: "B" },
    ]);
    expect(recover()).toMatchObject({ note: { body: body + "AB", tags: ["new"] } });
    await s.controller.flush();
    expect(s.drafts.size).toBe(0);
  });

  it("checkpoints the captured merge base when editing overlaps a durable save", async () => {
    const s = await setup(body);
    const gate = Promise.withResolvers<void>();
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    let calls = 0;
    s.onWrite(async () => {
      calls++;
      if (calls === 1) {
        first.resolve();
        await gate.promise;
      } else {
        second.resolve();
        throw new Error("disk full");
      }
    });
    s.controller.change({ body: body + "A" }, [
      { from: body.length, to: body.length, insert: "A" },
    ]);
    const drain = s.controller.flush();
    await first.promise;
    s.controller.change({ body: body + "AB" }, [
      { from: body.length + 1, to: body.length + 1, insert: "B" },
    ]);
    gate.resolve();
    await second.promise;
    await expect(drain).rejects.toThrow("disk full");
    const saved = s.store.getSnapshot().notes[s.note.id]!;
    expect(saved.body).toBe(body + "A");
    const restored = new NoteDraft(saved, s.store, s.storage);
    expect(restored.getSnapshot().note.body).toBe(body + "AB");
    s.onWrite(async () => {});
    await restored.flushForNavigation();
    expect(s.store.getSnapshot().notes[s.note.id]!.body).toBe(body + "AB");
    expect(s.drafts.size).toBe(0);
  });

  it("compacts bounded journals and never replays against a missing checkpoint", async () => {
    const s = await setup(body);
    for (let i = 0; i < 260; i++) {
      s.controller.change({ body: "新" + s.controller.getSnapshot().note.body.slice(0, -1) }, [
        { from: 0, to: 0, insert: "新" },
        { from: body.length - 1, to: body.length, insert: "" },
      ]);
    }
    const recover = () => new NoteDraft(s.note, s.store, s.storage);
    expect(recover().getSnapshot().note).toEqual(s.controller.getSnapshot().note);
    expect(s.drafts.size).toBe(2);
    const key = draftStorageKey(s.note.id);
    s.storage.removeItem([...s.drafts.keys()].find((k) => k !== key)!);
    expect(recover().editable).toBe(false);
    expect(s.drafts.has(key)).toBe(true);
  });

  it("takes a complete snapshot when a patch doesn't describe the supplied body", async () => {
    const s = await setup(body);
    s.controller.change({ body: body + "X" }, [{ from: 0, to: 0, insert: "X" }]);
    expect(new NoteDraft(s.note, s.store, s.storage).getSnapshot().note.body).toBe(body + "X");
  });
});
