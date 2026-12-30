import { decodeNote, type KnowledgeNote } from "@folio/knowledge-core/model";

export type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** All offsets in one transaction are UTF-16 positions in the previous document. */
export interface DraftEdit {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
}

interface Recovery {
  base: KnowledgeNote;
  note: KnowledgeNote;
  proposedTitle: string | null;
}

interface Head {
  version: 2;
  slot: 0 | 1;
  stamp: string;
  edits: readonly DraftEdit[];
  updatedAt: number;
  proposedTitle: string | null;
}

const LARGE = 16_384;
const MAX_EDITS = 128;
const MAX_HEAD = 16_384;

function apply(body: string, edit: DraftEdit) {
  const { from, to, insert } = edit;
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    from > to ||
    to > body.length ||
    typeof insert !== "string"
  )
    throw new Error("草稿修改范围无效");
  return body.slice(0, from) + insert + body.slice(to);
}

/** Body is authoritative. An editor that replaced the document externally
 * may report a change against an older value, so checkpoint it on mismatch. */
function canAppend(previous: string, next: string, edits: readonly DraftEdit[]) {
  if (!edits.length) return previous === next;
  if (edits.length > MAX_EDITS) return false;
  let cursor = 0,
    expected = "",
    added = 0;
  for (const { from, to, insert } of edits) {
    added += insert.length;
    if (
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < cursor ||
      to < from ||
      to > previous.length ||
      added > MAX_HEAD
    )
      return false;
    expected += previous.slice(cursor, from) + insert;
    cursor = to;
  }
  return expected + previous.slice(cursor) === next;
}

/** The journal stores sequential splices. Reverse a multi-range transaction so
 * edits to its right don't invalidate the remaining offsets on the left. */
function append(history: readonly DraftEdit[], edits: readonly DraftEdit[]) {
  const next = history.slice();
  for (let index = edits.length - 1; index >= 0; index--) {
    const edit = edits[index]!;
    const last = next.at(-1);
    if (last && edit.from >= last.from && edit.to <= last.from + last.insert.length) {
      // Normal typing and IME composition often replace the last insertion.
      next[next.length - 1] = {
        ...last,
        insert: apply(last.insert, {
          from: edit.from - last.from,
          to: edit.to - last.from,
          insert: edit.insert,
        }),
      };
    } else next.push(edit);
  }
  return next;
}

/**
 * The existing draft key is the commit point. A checkpoint is immutable while
 * referenced. Stage compaction in the other slot, then replace the small head
 * with one synchronous write. A failed write leaves the last recovery intact.
 */
export class DraftJournal {
  private head?: Head;
  private saved?: Recovery;

  constructor(
    private key: string,
    private storage: DraftStorage,
  ) {}

  private slot(id: number) {
    return this.key + "/snapshot/" + id;
  }

  read(): Recovery | undefined {
    const raw = this.storage.getItem(this.key);
    if (raw === null) return;
    const data = JSON.parse(raw);
    if (data.version === undefined)
      return {
        base: decodeNote(data.base),
        note: decodeNote(data.note),
        proposedTitle: data.proposedTitle ?? null,
      };
    if (
      data.version !== 2 ||
      raw.length > MAX_HEAD ||
      (data.slot !== 0 && data.slot !== 1) ||
      typeof data.stamp !== "string" ||
      !Array.isArray(data.edits) ||
      data.edits.length > MAX_EDITS
    )
      throw new Error("草稿日志无效");
    const head: Head = data;
    const checkpoint = this.storage.getItem(this.slot(head.slot));
    if (!checkpoint) throw new Error("未找到草稿快照");
    const entry = JSON.parse(checkpoint);
    if (entry.stamp !== head.stamp) throw new Error("草稿快照不匹配");
    const base = decodeNote(entry.base);
    const initial = entry.note === undefined ? base : decodeNote(entry.note);
    const body = head.edits.reduce(apply, initial.body);
    const note = decodeNote({ ...initial, body, updatedAt: head.updatedAt });
    this.head = head;
    this.saved = { base, note, proposedTitle: head.proposedTitle };
    return this.saved;
  }

  private removeSnapshots(except?: number) {
    for (const id of [0, 1]) if (id !== except) this.storage.removeItem(this.slot(id));
  }

  clear() {
    this.storage.removeItem(this.key);
    this.reset();
  }

  private reset() {
    if (!this.head) return;
    delete this.saved;
    delete this.head;
    this.removeSnapshots();
  }

  write(next: Recovery, previous: KnowledgeNote, edits?: readonly DraftEdit[]) {
    const { base, note, proposedTitle } = next;
    if (Math.max(base.body.length, note.body.length) < LARGE) {
      this.storage.setItem(this.key, JSON.stringify(next));
      this.reset();
      return;
    }
    // A failed prior write or a new merge base invalidates the entire chain.
    const prior = this.saved?.base === base && this.saved.note === previous ? this.head : undefined;
    const changes = note === previous ? [] : edits;
    const head: Head = {
      version: 2,
      slot: this.head?.slot === 0 ? 1 : 0,
      stamp: prior?.stamp ?? crypto.randomUUID(),
      updatedAt: note.updatedAt,
      proposedTitle,
      edits: [],
    };
    if ((prior || previous === base) && changes && canAppend(previous.body, note.body, changes)) {
      const combined = append(prior?.edits ?? [], changes);
      if (combined.length <= MAX_EDITS) {
        const update = { ...head, slot: prior?.slot ?? head.slot, edits: combined };
        const raw = JSON.stringify(update);
        if (raw.length <= MAX_HEAD) {
          if (prior) {
            this.storage.setItem(this.key, raw);
            this.head = update;
            this.saved = next;
          } else this.commit(update, raw, next, base);
          return;
        }
      }
    }
    // No edit hint (e.g. tag changes), large paste or journal compaction.
    if (prior) head.stamp = crypto.randomUUID();
    this.commit(head, JSON.stringify(head), next, note);
  }

  private commit(head: Head, raw: string, next: Recovery, note: KnowledgeNote) {
    const { base } = next;
    const path = this.slot(head.slot);
    const checkpoint = { stamp: head.stamp, base, note: base === note ? undefined : note };
    this.storage.setItem(path, JSON.stringify(checkpoint));
    try {
      this.storage.setItem(this.key, raw);
    } catch (error) {
      this.storage.removeItem(path);
      throw error;
    }
    this.head = head;
    this.saved = next;
    this.removeSnapshots(head.slot);
  }
}
