import { notePath, parentPath } from "@folio/knowledge-core/paths";
import { revealFolder } from "./workbench";
import type { KnowledgeWorkbench } from "./useKnowledgeWorkbench";

export function locateNote(c: KnowledgeWorkbench) {
  const { note } = c;
  if (!note) return;
  c.go(async () => {
    await c.flushEditor();
    c.clearFilters();
    c.setSummary(false);
    c.workbench.setState((current) => revealFolder(current, parentPath(notePath(note))));
    await c.showHome();
    requestAnimationFrame(() => {
      const row = c.libraryRef.current?.querySelector<HTMLElement>(
        '.knowledge-file-note[aria-current="page"]',
      );
      row?.scrollIntoView({ block: "nearest" });
      row?.focus({ preventScroll: true });
    });
  });
}
