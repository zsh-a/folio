import { editorSource } from "./editorSource";
import { revealReadingHeading } from "./readingAnchors";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { EditorView } from "@codemirror/view";
import type { NoteHeading } from "@folio/knowledge-core/markdownAnalysis";

type Mode = "edit" | "source" | "read";
function headingPositions(
  scope: Element,
  headings: readonly NoteHeading[],
  body: string,
  mode: Mode,
  probe: number,
) {
  const seen: { from: number; top: number }[] = [];
  const editor = scope.querySelector<HTMLElement>(".cm-editor");
  const view = editor && editor.getClientRects().length ? EditorView.findFromDOM(editor) : null;
  if (mode !== "read" && view) {
    // Deferred outline analysis must never address offsets from an older document.
    if (editorSource(view.state.doc) !== body) return seen;
    const top = view.documentTop;
    const position = (index: number) => {
      const from = headings[index]!.from;
      return { from, top: top + view.lineBlockAt(from).top };
    };
    // Only the two neighbours of the probe can become the scroll anchor.
    let left = 0,
      right = headings.length;
    while (left < right) {
      const middle = (left + right) >>> 1;
      if (position(middle).top <= probe) left = middle + 1;
      else right = middle;
    }
    if (left) seen.push(position(left - 1));
    if (left < headings.length) seen.push(position(left));
  } else {
    // A long chapter can have no mounted heading. Its predecessor remains active.
    const first = scope.querySelector<HTMLElement>(".knowledge-reading-slice");
    if (first) {
      const offset = Number(first.dataset.from);
      const previous = headings.findLast((heading) => heading.from < offset);
      if (previous) seen.push({ from: previous.from, top: Number.NEGATIVE_INFINITY });
    }
    for (const node of scope.querySelectorAll('[id^="note-heading-"]')) {
      if (!node.getClientRects().length) continue;
      const from = Number(node.id.slice("note-heading-".length));
      if (Number.isFinite(from)) seen.push({ from, top: node.getBoundingClientRect().top });
    }
  }
  return seen;
}

// The editor scrolls inside CodeMirror; reading scrolls the document including its title.
// Preserve the visible heading and its offset, or the scroll fraction in unstructured notes.
export function useViewPosition(
  host: RefObject<HTMLElement | null>,
  headings: readonly NoteHeading[],
  body: string,
  mode: Mode,
  pending: boolean,
) {
  const saved = useRef<{
    progress: number;
    anchor: { from: number; top: number } | undefined;
  } | null>(null);
  const scroller = () =>
    mode === "read"
      ? host.current?.closest<HTMLElement>(".knowledge-content")
      : host.current?.querySelector<HTMLElement>(".cm-scroller");
  useLayoutEffect(() => {
    if (pending) return;
    const position = saved.current;
    saved.current = null;
    const element = scroller();
    if (!position || !element) return;
    const restore = () => {
      const { progress, anchor } = position;
      const article = host.current?.querySelector<HTMLElement>(".knowledge-prose");
      if (mode === "read" && anchor && article) {
        revealReadingHeading(article, anchor.from, anchor.top);
        return;
      }
      if (mode !== "read" && anchor) {
        const view = EditorView.findFromDOM(element);
        if (view && editorSource(view.state.doc) === body && anchor.from <= view.state.doc.length) {
          element.scrollTop += view.documentTop + view.lineBlockAt(anchor.from).top - anchor.top;
          return;
        }
      }
      element.scrollTop = progress * (element.scrollHeight - element.clientHeight);
    };
    restore();
    const frame = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(frame);
  }, [mode, pending]);
  return () => {
    const element = scroller();
    if (!element) return;
    const progress = element.scrollTop / Math.max(1, element.scrollHeight - element.clientHeight);
    const top = element.getBoundingClientRect().top;
    const anchor =
      host.current && progress > 0 && progress < 1
        ? headingPositions(host.current, headings, body, mode, top).find(
            (item) => item.top >= top && item.top < top + element.clientHeight,
          )
        : undefined;
    saved.current = { progress, anchor };
  };
}

/** Source positions remain stable when presentation hides prefixes or headings share text. */
export function useOutlineFollow(
  host: RefObject<HTMLElement | null>,
  headings: readonly NoteHeading[],
  body: string,
  mode: Mode,
) {
  const [current, setCurrent] = useState<number | null>(null);
  useEffect(() => {
    const scope = host.current?.closest(".knowledge-document");
    if (!scope || !headings.length) {
      setCurrent(null);
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const limit = window.innerHeight * 0.3;
      const seen = headingPositions(scope, headings, body, mode, limit);
      const above = seen.filter((item) => item.top <= limit);
      const active = above.length
        ? above.reduce((best, item) => (item.top >= best.top ? item : best))
        : seen.reduce<(typeof seen)[number] | null>(
            (best, item) => (!best || item.top < best.top ? item : best),
            null,
          );
      setCurrent(active?.from ?? null);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(scope);
    const content = scope.querySelector(".cm-content");
    if (content) resize.observe(content);
    schedule();
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    document.addEventListener("selectionchange", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      document.removeEventListener("scroll", schedule, true);
      document.removeEventListener("selectionchange", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [host, headings, body, mode]);
  return current;
}
