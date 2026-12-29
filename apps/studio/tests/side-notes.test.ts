import { describe, expect, it } from "vitest";
import { newNote } from "@folio/knowledge-core/model";
import { KnowledgeStore } from "@folio/knowledge-core/store";
import { draftStorageKey, type DraftStorage } from "../src/knowledge/editor/draft";
import { SideDraft } from "../src/side-notes/draft";

const source = { label: "书 · 章节", route: "/reader?book=book&section=chapter" };
function setup() {
  const drafts = new Map<string, string>();
  const storage: DraftStorage = {
    getItem: (key) => drafts.get(key) ?? null,
    setItem: (key, value) => {
      drafts.set(key, value);
    },
    removeItem: (key) => {
      drafts.delete(key);
    },
  };
  let saved: string | undefined,
    failure: "before" | "after" | null = null;
  const store = new KnowledgeStore({
    get: async () => saved,
    set: async (_key, value) => {
      if (failure === "before") throw new Error("disk full");
      saved = value;
      if (failure === "after") throw new Error("receipt lost");
    },
  });
  const open = () => new SideDraft(store, "reader", storage);
  return {
    drafts,
    store,
    storage,
    open,
    fail: (next: typeof failure) => {
      failure = next;
    },
  };
}

describe("side notes", () => {
  it("restores independent source-bound drafts and clears only the saved one", async () => {
    const { open, store, storage } = setup();
    const first = open();
    first.edit({ title: "想法", body: "内容" }, source);
    first.edit(
      { body: "内容 **Markdown**" },
      { label: "下一章", route: "/reader?book=book&section=next" },
    );
    new SideDraft(store, "markets", storage).edit({ body: "观察" }, null);
    const resumed = open();
    await resumed.save();
    const note = resumed.getSnapshot().saved!;
    expect(note.title).toBe("想法");
    expect(note.body).toBe("内容 **Markdown**");
    expect(note.citations[0]?.route).toBe(source.route);
    resumed.edit({ body: "补充" }, source);
    await resumed.save();
    expect(store.getSnapshot().notes[note.id]?.citations).toHaveLength(1);
    expect(open().getSnapshot().draft.body).toBe("");
    expect(new SideDraft(store, "markets", storage).getSnapshot().draft.body).toBe("观察");
  });
  it("appends to the latest version in the queue without overwriting concurrent edits", async () => {
    const { open, store } = setup(),
      previous = { ...newNote("研究"), body: "最初" };
    await store.saveNote(previous, null);
    const draft = open();
    draft.edit({ body: "侧记", target: previous.id, source: null }, source);
    const concurrent = store.saveNote({ ...previous, body: "已更新" }, previous);
    await Promise.all([concurrent, draft.save(), draft.save()]);
    expect(store.getSnapshot().notes[previous.id]?.body).toBe("已更新\n\n侧记");
    expect(store.getSnapshot().notes[previous.id]?.citations).toEqual([]);
    expect(store.getSnapshot().history[0]?.note.body).toBe("已更新");
  });
  it("leaves both drafts intact for dirty, conflicting or deleted notes", async () => {
    const { open, store, drafts } = setup(),
      note = { ...newNote("研究"), body: "原文" };
    await store.saveNote(note, null);
    const draft = open();
    draft.edit({ body: "侧记", target: note.id }, source);
    const unregister = store.registerDraft(note.id, () => true);
    await draft.save();
    expect(draft.getSnapshot().error).toContain("未保存草稿");
    unregister();
    drafts.set(draftStorageKey(note.id), "draft");
    await draft.save();
    expect(draft.getSnapshot().error).toContain("未保存");
    expect(drafts.get(draftStorageKey(note.id))).toBe("draft");
    drafts.delete(draftStorageKey(note.id));
    await store.update((state) => ({
      ...state,
      conflicts: [{ kind: "note", key: note.id, local: note, base: null, remote: null }],
    }));
    await draft.save();
    expect(draft.getSnapshot().error).toContain("同步冲突");
    expect(store.getSnapshot().notes[note.id]?.body).toBe("原文");
    await store.update((state) => ({ ...state, conflicts: [] }));
    await store.deleteNote(note.id);
    await draft.save();
    expect(draft.getSnapshot().error).toContain("移除");
    expect(open().getSnapshot().draft.body).toBe("侧记");
  });
  it("keeps failed saves recoverable and reconciles a lost acknowledgement", async () => {
    const { open, store, fail } = setup(),
      draft = open();
    draft.edit({ body: "侧记" }, null);
    fail("before");
    await draft.save();
    expect(draft.getSnapshot().error).toContain("disk full");
    const retry = open();
    expect(retry.getSnapshot().draft.body).toBe("侧记");
    fail("after");
    await retry.save();
    expect(retry.getSnapshot().saved?.body).toBe("侧记");
    expect(open().getSnapshot().draft.body).toBe("");
    expect(Object.keys(store.getSnapshot().notes)).toHaveLength(1);
  });
  it("does not replace corrupt local recovery data", async () => {
    const { open, drafts } = setup();
    drafts.set("folio/side-notes/v1/reader", "{");
    const draft = open();
    expect(draft.getSnapshot().locked).toBe(true);
    draft.edit({ body: "侧记" }, source);
    await draft.save();
    expect(drafts.get("folio/side-notes/v1/reader")).toBe("{");
  });
});
