import { CommandList, CommandItem } from "@folio/react";
import { ArrowUpRight, AtSign, ChevronDown, CornerDownLeft, FileSearch } from "lucide-react";
import type { CenterRow } from "./rows";
import { ResultRow } from "./ResultRow";

export function CenterList({
  rows,
  active,
  activate,
  commandMode,
}: {
  rows: readonly CenterRow[];
  active: number;
  activate: (row: CenterRow) => void;
  commandMode: boolean;
}) {
  return (
    <CommandList className="studio-search-results command-center-list" aria-label="搜索结果">
      {!rows.length && (
        <div className="command-center-empty" role="status">
          <FileSearch size={22} aria-hidden />
          <p>{commandMode ? "没有匹配的命令" : "没有找到匹配内容"}</p>
          <small>
            {commandMode
              ? "试试输入操作名称，或删除 > 搜索内容。"
              : "试试文件名、章节标题、股票代码或字幕中的关键词。"}
          </small>
        </div>
      )}
      {rows.map((row, index) => {
        const command = "command" in row ? row.command : undefined;
        const selected = index === active;
        const key =
          "result" in row
            ? `${row.result.document.id}:${row.result.match?.start ?? "meta"}`
            : "command" in row
              ? row.command.id
              : "more" in row
                ? `more:${row.more.book}`
                : row.filter.id;
        return (
          <div key={key} role="presentation">
            {row.group && row.group !== rows[index - 1]?.group && (
              <div className="command-center-group">{row.group}</div>
            )}
            <CommandItem
              index={index}
              data-selected={selected}
              data-result-index={index}
              data-command-id={command?.id}
              data-command-index={command ? index : undefined}
              className={`command-center-row${command ? " studio-command-row" : ""}`}
              onClick={() => activate(row)}
            >
              {"result" in row ? (
                <ResultRow result={row.result} />
              ) : "command" in row ? (
                <>
                  <span className="command-center-icon">{row.command.icon}</span>
                  <span className="command-center-copy">
                    <span className="command-center-title">{row.command.title}</span>
                    {row.command.alias &&
                      row.command.id.startsWith("go-") &&
                      row.command.alias !== row.command.title && (
                        <span className="command-center-subtitle">
                          {row.command.alias.replace(/^打开 /u, "")}
                        </span>
                      )}
                  </span>
                  {row.command.hint && (
                    <span className="command-center-hint">{row.command.hint}</span>
                  )}
                </>
              ) : "more" in row ? (
                <>
                  <span className="command-center-icon">
                    <ChevronDown size={16} />
                  </span>
                  <span className="command-center-copy command-center-more">
                    《{row.more.title}》还有 {row.more.count}
                    {row.more.capped && "+"} 处
                  </span>
                </>
              ) : (
                <>
                  <span className="command-center-icon">
                    <AtSign size={16} />
                  </span>
                  <span className="command-center-copy">{row.filter.label}</span>
                  <span className="command-center-hint">@{row.filter.id}</span>
                </>
              )}
              <span className="command-center-enter" aria-hidden>
                {selected ? <CornerDownLeft size={14} /> : <ArrowUpRight size={14} />}
              </span>
            </CommandItem>
          </div>
        );
      })}
    </CommandList>
  );
}
