import { EditorState } from "@codemirror/state";
import { showTooltip, ViewPlugin, type EditorView } from "@codemirror/view";
import { editorFormats, inlineFormat, proseContext, runEditorEdit } from "./editorCommands";
import type { EditorTarget } from "./editorContext";

const symbols = {
  bold: "M6 12h8a4.5 4.5 0 0 0 0-9H6v18h9a4.5 4.5 0 0 0 0-9h-1",
  italic: "M10 4h10M4 20h10M15 4 9 20",
  strike: "M18 7c0-5-12-5-12 0 0 2 2 3 4 3m-7 2h18m-6 2c6 2 3 7-3 7-4 0-6-2-6-4",
  "inline-code": "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 1 0-7-7l-2 2m2.5 5.5a5 5 0 0 0-7.5-.5l-3 3a5 5 0 1 0 7 7l2-2",
};
function toolIcon(symbol: keyof typeof symbols) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", symbols[symbol]);
  svg.append(path);
  return svg;
}
function canFormat(state: EditorState) {
  const { from, to } = state.selection.main;
  return (
    !state.readOnly &&
    state.selection.ranges.length === 1 &&
    state.doc.lineAt(from).to >= to &&
    proseContext(state)
  );
}

export function selectionTools(openLink: (target: EditorTarget) => void) {
  function create(view: EditorView) {
    const dom = document.createElement("div");
    dom.className = "knowledge-selection-tools";
    dom.setAttribute("role", "group");
    dom.setAttribute("aria-label", "选区格式");
    function add(
      label: string,
      symbol: keyof typeof symbols,
      action: () => void,
      shortcut?: string,
    ) {
      const button = document.createElement("button");
      button.type = "button";
      button.title = shortcut
        ? label + " · " + (/Mac|iPhone|iPad/u.test(navigator.platform) ? "⌘" : "Ctrl+") + shortcut
        : label;
      button.setAttribute("aria-label", label);
      if (shortcut) {
        const key = shortcut.replace("⇧", "Shift+");
        button.setAttribute("aria-keyshortcuts", `Control+${key} Meta+${key}`);
      }
      button.append(toolIcon(symbol));
      if (symbol === "link") button.append("链接");
      button.onmousedown = (event) => event.preventDefault();
      button.onclick = () => {
        if (!view.composing && canFormat(view.state)) action();
      };
      dom.append(button);
    }
    for (const format of editorFormats) {
      add(
        format.label,
        format.id,
        () => runEditorEdit(view, inlineFormat(view.state, format.marker)),
        format.hint,
      );
    }
    add("插入链接", "link", () => {
      const { from, to } = view.state.selection.main;
      const { x, y } = dom.getBoundingClientRect();
      openLink({ view, doc: view.state.doc, from, to, pos: from, x, y });
    });
    return { dom };
  }
  const selection = showTooltip.compute(["selection", "doc", EditorState.readOnly], (state) => {
    const { from, to, empty } = state.selection.main;
    return empty || !canFormat(state) ? null : { pos: from, end: to, above: true, create };
  });
  const keyboard = ViewPlugin.define((view) => {
    const viewport = window.visualViewport;
    if (!viewport) return {};
    const host = view.dom.closest<HTMLElement>(".knowledge-app");
    const compact = () => host?.dataset.layout === "compact";
    let bar: HTMLElement | undefined;
    function hide() {
      if (!bar) return;
      bar.remove();
      bar = undefined;
      view.dom.style.removeProperty("max-height");
      view.dom.classList.remove("has-keyboard-tools");
    }
    function place() {
      if (
        !viewport ||
        !compact() ||
        viewport.scale !== 1 ||
        innerHeight - viewport.height < 110 ||
        !view.hasFocus ||
        !canFormat(view.state)
      ) {
        hide();
        return;
      }
      if (!bar) {
        bar = create(view).dom;
        bar.classList.add("knowledge-keyboard-tools");
        bar.setAttribute("aria-label", "键盘写作工具");
        document.body.append(bar);
        view.dom.classList.add("has-keyboard-tools");
      }
      bar.style.bottom = Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + "px";
      const top = bar.getBoundingClientRect().top;
      const height = top - view.dom.getBoundingClientRect().top;
      view.dom.style.maxHeight = Math.max(64, height) + "px";
      const caret = view.coordsAtPos(view.state.selection.main.head);
      if (caret && caret.bottom > top) view.scrollDOM.scrollTop += caret.bottom - top + 12;
    }
    let frame = 0;
    const schedule = () => {
      if (!bar && (!compact() || innerHeight - viewport.height < 110)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    viewport.addEventListener("resize", schedule);
    viewport.addEventListener("scroll", schedule);
    return {
      update(update) {
        if (
          update.focusChanged ||
          update.selectionSet ||
          update.docChanged ||
          update.startState.readOnly !== update.state.readOnly
        )
          schedule();
      },
      destroy() {
        cancelAnimationFrame(frame);
        viewport.removeEventListener("resize", schedule);
        viewport.removeEventListener("scroll", schedule);
        hide();
      },
    };
  });
  return [selection, keyboard];
}
