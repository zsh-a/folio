import type { ChangeSet, Text } from "@codemirror/state";
import type { DraftEdit } from "./draft";

// The editor, outline and asynchronous analysis share immutable CM snapshots.
// A selection update must not reconstruct a long document.
const sources = new WeakMap<Text, string>();
export function editorSource(doc: Text) {
  let value = sources.get(doc);
  if (value === undefined) {
    value = doc.toString();
    sources.set(doc, value);
  }
  return value;
}

/** ChangeSet ranges refer to the previous document, including multi-range edits. */
export function applyEditorChanges(before: Text, after: Text, changes: ChangeSet) {
  const edits: DraftEdit[] = [];
  const previous = editorSource(before);
  let value = "",
    pos = 0;
  changes.iterChanges((from, to, _fromB, _toB, inserted) => {
    const insert = inserted.toString();
    value += previous.slice(pos, from) + insert;
    pos = to;
    edits.push({ from, to, insert });
  });
  value += previous.slice(pos);
  sources.set(after, value);
  return { value, edits };
}
