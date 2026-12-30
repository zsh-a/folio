import { ChoiceSelect } from "@folio/react";
import { createElement, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";

// CodeMirror owns the widget node. Keep the choice mounted for its lifetime,
// including moves caused by scrolling or changing the active selection.
const mounts = new WeakMap<HTMLElement, Root>();

export function widgetChoice<T extends string>(
  widget: HTMLElement,
  props: ComponentProps<typeof ChoiceSelect<T>>,
) {
  const slot = document.createElement("span");
  const root = createRoot(slot);
  mounts.set(widget, root);
  root.render(createElement(ChoiceSelect<T>, props));
  return slot;
}

export function destroyWidgetChoice(widget: HTMLElement) {
  const root = mounts.get(widget);
  mounts.delete(widget);
  // A React commit can synchronously destroy the whole editor.
  if (root) queueMicrotask(() => root.unmount());
}
