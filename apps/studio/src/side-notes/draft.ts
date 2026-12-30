import { localStore } from "@folio/browser-storage";
import { newNote, same, validId, type KnowledgeNote } from "@folio/knowledge-core/model";
import { withKnowledgeHistory } from "@folio/knowledge-core/stateTransitions";
import type { KnowledgeStore } from "@folio/knowledge-core/store";
import { citationRoute } from "@folio/research-core";
import { draftStorageKey, type DraftStorage } from "../knowledge/editor/draft";

export type SourceApp = "reader" | "markets";
type DraftContext = SourceApp | "home";
export type Source = { label: string; route: string };
interface Draft {
  target: string;
  title: string;
  body: string;
  // Missing: follow the page until typing starts. Null: intentionally detached.
  source?: Source | null;
}
interface Snapshot {
  draft: Draft;
  busy: boolean;
  saved?: KnowledgeNote;
  error?: string;
  warning?: string;
  locked?: boolean;
}

const blank = (): Draft => ({ target: "", title: "", body: "" });
function restore(raw: string, app: DraftContext): Draft {
  const data: unknown = JSON.parse(raw);
  if (
    !data ||
    typeof data !== "object" ||
    !("target" in data) ||
    (data.target !== "" && !validId(data.target)) ||
    !("title" in data) ||
    typeof data.title !== "string" ||
    !("body" in data) ||
    typeof data.body !== "string"
  )
    throw new Error("草稿格式不支持");
  const draft = { target: data.target, title: data.title, body: data.body };
  if (!("source" in data)) return draft;
  const source = data.source;
  if (source === null) return { ...draft, source };
  if (
    !source ||
    typeof source !== "object" ||
    !("route" in source) ||
    typeof source.route !== "string" ||
    citationRoute(source.route)?.split("?")[0] !== "/" + app ||
    !("label" in source) ||
    typeof source.label !== "string"
  )
    throw new Error("草稿来源无效");
  return { ...draft, source: { label: source.label, route: source.route } };
}

/** A domain can be unmounted while saving. Keep its draft and save barrier with the workspace. */
export class SideDraft {
  private key: string;
  private snapshot: Snapshot = { draft: blank(), busy: false };
  private listeners = new Set<() => void>();
  constructor(
    private store: KnowledgeStore,
    private app: DraftContext,
    private storage: DraftStorage = localStore,
  ) {
    this.key = "folio/side-notes/v1/" + app;
    this.restore();
  }
  restore() {
    let raw: string | null;
    try {
      raw = this.storage.getItem(this.key);
    } catch {
      this.publish({ ...this.snapshot, warning: "无法访问本机草稿，请在离开页面前保存笔记。" });
      return;
    }
    try {
      this.publish({ draft: raw === null ? blank() : restore(raw, this.app), busy: false });
    } catch {
      this.publish({
        ...this.snapshot,
        locked: true,
        error: "无法读取侧边草稿。已保留原内容，请检查浏览器存储后重试。",
      });
    }
  }
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => {
      this.listeners.delete(notify);
    };
  };
  getSnapshot = () => this.snapshot;
  private publish(next: Snapshot) {
    this.snapshot = next;
    for (const notify of this.listeners) notify();
  }
  edit(patch: Partial<Draft>, current: Source | null) {
    if (this.snapshot.busy || this.snapshot.locked) return;
    const draft = { ...this.snapshot.draft, ...patch };
    if (draft.source === undefined && (draft.title || draft.body)) draft.source = current;
    if (!draft.title && !draft.body && draft.source) delete draft.source;
    const next: Snapshot = { draft, busy: false };
    try {
      if (!draft.body && !draft.title) this.storage.removeItem(this.key);
      else this.storage.setItem(this.key, JSON.stringify(draft));
    } catch {
      next.warning = "草稿仅在本页保留，请在离开前保存笔记。";
    }
    this.publish(next);
  }
  async save() {
    const previous = this.snapshot;
    const draft = previous.draft;
    if (previous.busy || previous.locked || !draft.body.trim()) return;
    this.publish({ ...previous, busy: true });
    const entry = newNote(draft.title.trim() || draft.body.trim().split("\n", 1)[0]!.slice(0, 60));
    const id = draft.target || entry.id;
    let saved: KnowledgeNote | undefined;
    try {
      await this.store.ready.catch(() => this.store.retryInitialization());
      await this.store.update((state) => {
        const existing = state.notes[id];
        if (draft.target && !existing) throw new Error("原笔记已被移除，请重新选择。");
        this.store.assertNoteWritable(id);
        if (existing && this.storage.getItem(draftStorageKey(id)) !== null)
          throw new Error("笔记有未保存的草稿，请先在知识库中处理。");
        const base = existing ?? entry;
        const now = Date.now();
        const citations = [...base.citations];
        const source = draft.source;
        // Revisiting a chapter or market view does not create another copy of the same link.
        if (
          source &&
          !citations.some(
            (item) => item.route === source.route && item.text === source.label && !item.citation,
          )
        ) {
          citations.push({
            id: crypto.randomUUID(),
            documentId: source.route,
            route: source.route,
            source: this.app === "reader" ? "阅读位置" : "行情页面",
            title: source.label,
            text: source.label,
            note: "",
            savedAt: now,
          });
        }
        saved = {
          ...base,
          body: [base.body, draft.body].filter(Boolean).join("\n\n"),
          updatedAt: now,
          citations,
        };
        return withKnowledgeHistory(
          state,
          { ...state, notes: { ...state.notes, [id]: saved } },
          "侧边追加前版本",
        );
      });
    } catch (error) {
      // A missing receipt can mean the write already landed. Never blindly repeat an append.
      if (saved) await this.store.flush().catch(() => undefined);
      if (!saved || !same(this.store.getSnapshot().notes[id], saved)) {
        this.publish({
          ...previous,
          error: error instanceof Error ? error.message : "保存失败，请重试。",
        });
        return;
      }
    }
    const next: Snapshot = {
      draft: { ...blank(), target: this.app === "home" ? "" : id },
      busy: false,
      saved: saved!,
    };
    try {
      this.storage.removeItem(this.key);
    } catch {
      next.warning = "笔记已保存，但本机草稿未清除。重新打开后请勿重复保存。";
    }
    this.publish(next);
  }
}

const drafts = new WeakMap<KnowledgeStore, Partial<Record<DraftContext, SideDraft>>>();
export function sideDraft(store: KnowledgeStore, app: DraftContext) {
  const current = drafts.get(store) ?? {};
  drafts.set(store, current);
  return (current[app] ??= new SideDraft(store, app));
}
