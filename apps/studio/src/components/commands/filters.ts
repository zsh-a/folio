import type { SearchDocumentKind } from "@folio/core";
export type SearchFilterId =
  | "knowledge"
  | "research"
  | "all"
  | "app"
  | "file"
  | "task"
  | "reader"
  | "document"
  | "manga"
  | "market"
  | "media"
  | "diagram"
  | "dataset";

export interface SearchFilter {
  readonly id: SearchFilterId;
  readonly label: string;
  readonly kinds?: ReadonlyArray<SearchDocumentKind> | undefined;
}

export const FILTERS: ReadonlyArray<SearchFilter> = [
  { id: "all", label: "全部" },
  { id: "app", label: "工作区", kinds: ["app"] },
  { id: "knowledge", label: "个人笔记", kinds: ["knowledge-note"] },
  { id: "research", label: "资料集合", kinds: ["research-note", "research-excerpt"] },
  { id: "file", label: "文件", kinds: ["file"] },
  { id: "task", label: "任务", kinds: ["task"] },
  { id: "reader", label: "阅读器", kinds: ["reader-book", "reader-section"] },
  { id: "document", label: "文档", kinds: ["document"] },
  { id: "manga", label: "漫画", kinds: ["manga-page", "manga-region"] },
  { id: "diagram", label: "绘图", kinds: ["diagram"] },
  { id: "market", label: "市场", kinds: ["market-instrument"] },
  { id: "media", label: "媒体", kinds: ["media"] },
  { id: "dataset", label: "数据", kinds: ["dataset"] },
];

const aliases: Partial<Record<SearchFilterId, string[]>> = {
  app: ["应用", "apps"],
  knowledge: ["知识库", "笔记", "notes"],
  market: ["行情", "markets"],
  reader: ["书籍", "阅读"],
  research: ["集合", "摘录"],
  dataset: ["data", "表格"],
};

function names(item: SearchFilter) {
  return [item.id, item.label, ...(aliases[item.id] ?? [])];
}

/** A scope becomes active after a space or a click. Until then @ is an interactive picker. */
export function parseQuery(input: string, available: readonly SearchFilter[]) {
  const raw = input.trimStart();
  if (raw.startsWith(">")) return { mode: "commands" as const, query: raw.slice(1).trim() };
  if (!raw.startsWith("@")) return { mode: "mixed" as const, query: raw.trim() };
  const [label = ""] = raw.slice(1).split(/\s/u);
  const key = label.toLowerCase();
  const match = available.find((item) => names(item).includes(key));
  if (match && raw.length > label.length + 1)
    return { mode: "scoped" as const, query: raw.slice(label.length + 1).trim(), filter: match.id };
  const choices = available.filter((item) => names(item).some((name) => name.includes(key)));
  return { mode: "scopes" as const, choices, query: "" };
}
