import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, type KeyBinding } from "@codemirror/view";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/u.test(navigator.platform);

export function opensNoteFind(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">,
  mac = isMac,
): boolean {
  const mod = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  return mod && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "f";
}

// ⌘⇧F belongs to the workspace search, but macOS and Caps Lock report it as a lowercase
// "f", which CodeMirror also accepts for its own Mod-f.
const findKeys: readonly KeyBinding[] = searchKeymap.map((binding) =>
  binding.key === "Mod-f"
    ? {
        any: (view, event) => opensNoteFind(event) && openSearchPanel(view),
        scope: "editor search-panel",
      }
    : binding,
);

const phrases = {
  Find: "在笔记中查找",
  Replace: "替换为",
  next: "下一处",
  previous: "上一处",
  all: "全选",
  "match case": "区分大小写",
  regexp: "正则",
  "by word": "整词",
  replace: "替换",
  "replace all": "全部替换",
  close: "关闭查找",
  "current match": "当前匹配",
  "on line": "位于第",
  "replaced match on line $": "已替换第 $ 行的匹配",
  "replaced $ matches": "已替换 $ 处",
  "Go to line": "跳到行",
  go: "跳转",
};

const theme = EditorView.theme({
  "& .cm-panels-top": { borderBottom: "none" },
  ".cm-panel.cm-search": {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "var(--space-1)",
    marginBottom: "var(--space-4)",
    padding: "var(--space-2) var(--space-8) var(--space-2) var(--space-2)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    backgroundColor: "var(--color-surface)",
    font: "400 var(--text-sm) var(--font-sans)",
  },
  ".cm-panel.cm-search br": { flexBasis: "100%", width: "0", content: '""' },
  ".cm-panel.cm-search :is(input, button, label)": { margin: "0", fontSize: "var(--text-sm)" },
  ".cm-panel.cm-search .cm-textfield": {
    flex: "1 1 160px",
    minWidth: "0",
    height: "var(--h-control)",
    padding: "0 var(--space-2)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-sm)",
    backgroundColor: "var(--color-bg)",
    color: "var(--color-text)",
  },
  ".cm-panel.cm-search .cm-button": {
    height: "var(--h-control)",
    padding: "0 var(--space-3)",
    border: "none",
    borderRadius: "var(--radius-sm)",
    backgroundImage: "none",
    backgroundColor: "transparent",
    color: "var(--color-text)",
    cursor: "pointer",
  },
  ".cm-panel.cm-search .cm-button:hover": { backgroundColor: "var(--color-hover)" },
  ".cm-panel.cm-search label": {
    display: "inline-flex",
    alignItems: "center",
    gap: "var(--space-1)",
    minHeight: "var(--h-control)",
    padding: "0 var(--space-1)",
    color: "var(--color-muted)",
  },
  ".cm-panel.cm-search [name=close]": {
    top: "var(--space-2)",
    right: "var(--space-2)",
    width: "var(--h-control)",
    height: "var(--h-control)",
    borderRadius: "var(--radius-sm)",
    color: "var(--color-muted)",
    fontSize: "var(--text-lg)",
    cursor: "pointer",
  },
  "& .cm-searchMatch": {
    backgroundColor: "color-mix(in srgb, var(--color-amber) 28%, transparent)",
  },
  "& .cm-searchMatch-selected": {
    backgroundColor: "color-mix(in srgb, var(--color-amber) 55%, transparent)",
  },
});

/** Find and replace inside one note. */
export function noteFind(): Extension {
  return [search({ top: true }), EditorState.phrases.of(phrases), theme, keymap.of(findKeys)];
}
