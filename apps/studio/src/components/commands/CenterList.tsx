import type { RefObject } from "react";
import { ArrowUpRight, AtSign, CornerDownLeft, FileSearch } from "lucide-react";
import type { CenterRow } from "./rows";
import { ResultRow } from "./ResultRow";

export function CenterList({
  rows,
  active,
  id,
  list,
  select,
  activate,
  commandMode,
}: {
  rows: readonly CenterRow[];
  active: number;
  id: string;
  list: RefObject<HTMLDivElement | null>;
  select: (index: number) => void;
  activate: (row: CenterRow) => void;
  commandMode: boolean;
}) {
  const documents = rows.every((row) => "result" in row);
  return (
    <div
      ref={list}
      id={id}
      className="studio-search-results command-center-list"
      role={documents ? "listbox" : "group"}
      aria-label="搜索结果"
    >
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
              : row.filter.id;
        return (
          <div key={key} role="presentation">
            {row.group && row.group !== rows[index - 1]?.group && (
              <div className="command-center-group">{row.group}</div>
            )}
            <button
              id={`${id}-${index}`}
              type="button"
              role={documents ? "option" : undefined}
              aria-selected={documents ? selected : undefined}
              data-selected={selected}
              data-result-index={index}
              data-command-id={command?.id}
              data-command-index={command ? index : undefined}
              className={`command-center-row${command ? " studio-command-row" : ""}`}
              onPointerMove={(event) => {
                if (event.pointerType === "mouse" && (event.movementX || event.movementY))
                  select(index);
              }}
              onFocus={() => select(index)}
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
            </button>
          </div>
        );
      })}
    </div>
  );
}
