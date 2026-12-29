import type { SearchDocumentKind, SearchResult } from "@folio/core";
import { isResearchResult } from "@folio/research-core/search";
import { MANIFESTS } from "../../shell/registry";
import {
  Activity,
  AudioWaveform,
  BookOpen,
  Database,
  FileText,
  Globe2,
  LayoutGrid,
  Shapes,
  TerminalSquare,
  WandSparkles,
} from "lucide-react";
function iconFor(kind: SearchDocumentKind, id: string) {
  if (kind === "diagram") return <Shapes className="size-4" />;
  if (kind === "knowledge-note") return <BookOpen className="size-4" />;
  if (kind === "research-note" || kind === "research-excerpt")
    return <BookOpen className="size-4" />;
  if (kind === "app") {
    const app = MANIFESTS.find(
      (app) => id === `app:${app.id}` || id.startsWith(`recent:${app.id}`),
    );
    return app ? <app.icon className="size-4" /> : <LayoutGrid className="size-4" />;
  }
  if (kind === "file" || kind === "document") return <FileText className="size-4" />;
  if (kind === "task") return <TerminalSquare className="size-4" />;
  if (kind === "reader-book" || kind === "reader-section") {
    return <BookOpen className="size-4" />;
  }
  if (kind === "manga-page" || kind === "manga-region") return <WandSparkles className="size-4" />;
  if (kind === "market-instrument") return <Globe2 className="size-4" />;
  if (kind === "media") return <AudioWaveform className="size-4" />;
  if (kind === "dataset") return <Database className="size-4" />;
  return <Activity className="size-4" />;
}

function kindLabel(kind: SearchDocumentKind): string {
  if (kind === "diagram") return "绘图";
  if (kind === "knowledge-note") return "个人笔记";
  if (kind === "research-note") return "笔记";
  if (kind === "research-excerpt") return "摘录";
  if (kind === "app") return "工作区";
  if (kind === "file") return "文件";
  if (kind === "task") return "任务";
  if (kind === "reader-book" || kind === "reader-section") return "阅读器";
  if (kind === "document") return "文档";
  if (kind === "manga-page" || kind === "manga-region") return "漫画";
  if (kind === "market-instrument") return "行情";
  if (kind === "media") return "字幕";
  if (kind === "dataset") return "数据";
  return "内容";
}

export function ResultRow({ result }: { result: SearchResult }) {
  const document = result.document;
  const kind = document.id.startsWith("recent:") ? document.subtitle : kindLabel(document.kind);
  const summary =
    document.kind === "app"
      ? result.matchedTerms.length
        ? document.subtitle
        : undefined
      : document.subtitle;
  const snippet =
    result.matchedTerms.length &&
    document.kind !== "app" &&
    result.snippet !== document.title &&
    result.snippet !== summary
      ? result.snippet
      : "";
  return (
    <>
      <span className="command-center-icon">{iconFor(document.kind, document.id)}</span>
      <span className="command-center-copy">
        <span className="command-center-title">{document.title}</span>
        {summary && summary !== kind && <span className="command-center-subtitle">{summary}</span>}
        {isResearchResult(result.document) && (
          <span className="mt-1 block text-xs text-accent">
            {result.match
              ? result.document.kind === "research-note"
                ? "命中已保存笔记"
                : "命中摘录正文"
              : "命中标题或集合信息"}{" "}
            · 打开笔记
          </span>
        )}
        {result.match && result.document.citation && (
          <span className="mt-1 block text-xs text-muted">
            命中：
            <mark className="bg-accent-dim text-accent">
              {result.document.body?.slice(result.match.start, result.match.end)}
            </mark>{" "}
            · 位置 {result.document.citation.offset + result.match.start + 1}
          </span>
        )}
        {snippet && <span className="mt-1 line-clamp-2 text-sm text-faint">{snippet}</span>}
      </span>

      <span className="command-center-hint">{kind}</span>
    </>
  );
}
