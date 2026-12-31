import type { SearchDocumentKind, SearchResult } from "@folio/core";
import { isResearchResult } from "@folio/research-core/search";
import { MANIFESTS } from "../../shell/registry";
import { readerHit } from "./rows";
import {
  Activity,
  AudioWaveform,
  BookOpen,
  Database,
  FileText,
  Globe2,
  LayoutGrid,
  SquarePen,
  Shapes,
  TerminalSquare,
  WandSparkles,
} from "lucide-react";
function iconFor(kind: SearchDocumentKind, id: string) {
  if (kind === "diagram") return <Shapes className="size-4" />;
  if (kind === "knowledge-note") return <SquarePen className="size-4" />;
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
  if (kind === "diagram") return "画布";
  if (kind === "knowledge-note") return "笔记";
  if (kind === "research-note") return "集合笔记";
  if (kind === "research-excerpt") return "摘录";
  if (kind === "app") return "工作区";
  if (kind === "file") return "文件";
  if (kind === "task") return "任务";
  if (kind === "reader-book" || kind === "reader-section") return "书架";
  if (kind === "document") return "文档";
  if (kind === "manga-page" || kind === "manga-region") return "漫画";
  if (kind === "market-instrument") return "行情";
  if (kind === "media") return "字幕";
  if (kind === "dataset") return "数据";
  return "内容";
}

/** The passage around a hit, opening close enough to it that the mark stays in view. */
function passage(result: SearchResult) {
  const body = result.document.body;
  if (!result.match || !body) return undefined;
  const { start, end } = result.match;
  let from = Math.max(0, start - 18);
  if (/[\uDC00-\uDFFF]/u.test(body[from] ?? "")) from -= 1;
  let to = Math.min(body.length, end + 90);
  if (/[\uDC00-\uDFFF]/u.test(body[to] ?? "")) to += 1;
  const line = (text: string) => text.replace(/\s+/gu, " ");
  return {
    before: (from > 0 ? "…" : "") + line(body.slice(from, start)).trimStart(),
    hit: line(body.slice(start, end)),
    after: line(body.slice(end, to)).trimEnd() + (to < body.length ? "…" : ""),
  };
}

export function ResultRow({ result }: { result: SearchResult }) {
  const document = result.document;
  const kind = document.id.startsWith("recent:") ? document.subtitle : kindLabel(document.kind);
  const reading = readerHit(document);
  const title = reading?.title ?? document.title;
  const summary = reading
    ? reading.chapter
    : document.kind === "app" && !result.matchedTerms.length
      ? undefined
      : document.subtitle;
  const quote = result.matchedTerms.length && document.kind !== "app" ? passage(result) : undefined;
  const snippet =
    !quote &&
    result.matchedTerms.length &&
    document.kind !== "app" &&
    result.snippet !== title &&
    result.snippet !== summary
      ? result.snippet
      : "";
  return (
    <>
      <span className="command-center-icon">{iconFor(document.kind, document.id)}</span>
      <span className="command-center-copy">
        <span className="command-center-heading">
          <span className="command-center-title">{title}</span>
          {summary && summary !== kind && (
            <span className="command-center-subtitle">{summary}</span>
          )}
        </span>
        {isResearchResult(document) && (
          <span className="command-center-origin">
            {result.match
              ? document.kind === "research-note"
                ? "命中已保存笔记"
                : "命中摘录正文"
              : "命中标题或集合信息"}
          </span>
        )}
        {quote ? (
          <span className="command-center-quote">
            {quote.before}
            <mark>{quote.hit}</mark>
            {quote.after}
          </span>
        ) : (
          snippet && <span className="command-center-quote">{snippet}</span>
        )}
      </span>

      <span className="command-center-hint">{kind}</span>
    </>
  );
}
