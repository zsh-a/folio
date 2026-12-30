import { useEffect } from "react";
import { activeBook, readerUsesComic } from "../state/model";
import { useReader } from "../state/useReader";
import type { ReaderRuntime } from "../runtime/readerRuntimeCore";
import { hasDeferredContent, readSectionContent } from "../content/readerContent";
import { canIndexText, warmTextIndex } from "./deferredSearch";

export function useIdleTextIndex(runtime: ReaderRuntime | null, paused: boolean) {
  const book = useReader(activeBook);
  const busy = useReader(
    (state) => Boolean(state.query.trim()) || !!(book && readerUsesComic(book, state.settings)),
  );
  useEffect(() => {
    if (
      !runtime ||
      paused ||
      busy ||
      !book ||
      !book.source.ref ||
      !canIndexText(book) ||
      !hasDeferredContent(book) ||
      !window.requestIdleCallback
    )
      return;
    const controller = new AbortController();
    const { signal } = controller;
    let generation = 0;
    let idle = 0,
      timer = 0;
    const schedule = (delay: number) => {
      window.clearTimeout(timer);
      window.cancelIdleCallback(idle);
      if (document.hidden || signal.aborted) return;
      timer = window.setTimeout(() => {
        idle = window.requestIdleCallback(() => {
          if (runtime.closing || signal.aborted || document.hidden) return;
          const current = generation;
          void warmTextIndex(book, runtime.binary, signal, readSectionContent)
            .then((more) => {
              if (more && current === generation) schedule(200);
            })
            .catch(() => {
              /* Foreground search retries and surfaces source errors. */
            });
        });
      }, delay);
    };
    const postpone = () => {
      generation++;
      schedule(1800);
    };
    for (const event of ["scroll", "pointerdown", "keydown", "visibilitychange"])
      document.addEventListener(event, postpone, { signal, capture: true, passive: true });
    postpone();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.cancelIdleCallback(idle);
    };
  }, [runtime, paused, busy, book]);
}
