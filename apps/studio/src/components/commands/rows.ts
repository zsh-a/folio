import type { SearchResult } from "@folio/core";
import type { Command } from "./useCommands";
import type { SearchFilter } from "./filters";

export type CenterRow =
  | { group: string; result: SearchResult }
  | { group: string; command: Command }
  | { group: string; filter: SearchFilter };

export function centerRows(
  mode: "commands" | "mixed" | "content",
  query: string,
  commands: readonly Command[],
  results: readonly SearchResult[],
  active: string,
): CenterRow[] {
  if (mode === "content") return results.map((result) => ({ result, group: "" }));
  const needle = query.normalize("NFKC").toLowerCase();
  const matched = commands.filter(
    (c) =>
      !needle ||
      [c.title, c.alias].some((text) => text?.normalize("NFKC").toLowerCase().includes(needle)),
  );
  const actions = matched.map((command) => ({ command, group: command.group ?? "计算工作台" }));
  if (mode === "commands") return actions;
  const used = new Set<string>();
  const content = results.flatMap((result) => {
    const doc = result.document;
    // Application launch commands already occupy a single row, with a shortcut.
    if (doc.kind === "app" && (!doc.id.startsWith("recent:") || !doc.route?.includes("?")))
      return [];
    const key = doc.route ?? doc.id;
    if (used.has(key)) return [];
    used.add(key);
    return [{ result, group: needle ? "搜索结果" : "继续工作" }];
  });
  const local = actions.filter(({ command }) => command.id.startsWith(active + ":"));
  const other = actions.filter(({ command }) => !command.id.startsWith(active + ":"));
  if (needle) {
    if (active === "knowledge") {
      const notes = content.filter(({ result }) => result.document.kind === "knowledge-note");
      return [
        ...local,
        ...notes,
        ...other,
        ...content.filter(({ result }) => result.document.kind !== "knowledge-note"),
      ];
    }
    return [...actions, ...content];
  }
  const preferred = other.filter(({ command }) => command.group === "常用操作");
  const launches = other.filter(({ command }) => command.group === "应用");
  const more = other.filter(({ command }) => !command.group);
  return [
    ...content.slice(0, 4),
    ...local.slice(0, 4),
    ...preferred,
    ...launches,
    ...local.slice(4),
    ...more,
  ];
}
