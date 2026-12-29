import { Button, ResourceSearch } from "@folio/react";
import type { DiagramSummary } from "@folio/diagram-core/model";
import { ArrowUpRight, FilePenLine, Plus } from "lucide-react";
import { useRef, useState } from "react";

const templates = [
  { id: "blank", name: "空白画布", art: <path d="M80 32v32M64 48h32" strokeWidth="2" /> },
  {
    id: "flow",
    name: "流程图",
    art: (
      <>
        <path d="M37 48h43V23h34M80 48v25h34m-4-54 5 4-5 4m0 42 5 4-5 4" />
        <rect x="8" y="39" width="34" height="18" rx="9" fill="#c2dfd4" />
        <path d="M80 31l21 17-21 17-21-17Z" fill="#ffe1ac" />
        <rect x="117" y="13" width="34" height="20" rx="5" fill="#c2dfd4" />
        <rect x="117" y="63" width="34" height="20" rx="5" fill="#e5eef2" />
      </>
    ),
  },
  {
    id: "architecture",
    name: "系统架构",
    art: (
      <>
        <path d="M26 23h25v25H32m19 0v25H26m25-25h79m-8-5 6 5-6 5" />
        <rect x="8" y="12" width="34" height="22" rx="5" fill="#dce6ff" />
        <rect x="8" y="62" width="34" height="22" rx="5" fill="#dce6ff" />
        <rect x="65" y="32" width="35" height="32" rx="6" fill="#9bb9f2" />
        <path d="M123 37v23c0 8 30 8 30 0V37Z" fill="#f6cf9d" />
        <ellipse cx="138" cy="37" rx="15" ry="5" fill="#ffe8be" />
      </>
    ),
  },
  {
    id: "mermaid",
    name: "Mermaid",
    art: (
      <>
        <rect x="24" y="14" width="112" height="68" rx="8" fill="#e8e3fb" />
        <path d="M24 31h112m-88 14h34M60 55h42m-42 10h20M33 22h2m5 0h2m5 0h2" strokeWidth="3" />
        <path d="M89 45h15M89 65h26" stroke="#956cbe" strokeWidth="3" />
      </>
    ),
  },
] as const;
export type Starter = (typeof templates)[number]["id"];
export function Starters({
  disabled,
  onCreate,
}: {
  disabled: boolean;
  onCreate: (type: Starter) => void;
}) {
  return (
    <div
      className="diagram-starters"
      role="group"
      aria-label="画布模板"
      onKeyDown={(event) => {
        const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!step || event.altKey || event.metaKey || event.ctrlKey) return;
        const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
        const current = buttons.findIndex((button) => button === event.target);
        if (current < 0) return;
        event.preventDefault();
        buttons[(current + step + buttons.length) % buttons.length]?.focus();
      }}
    >
      {templates.map(({ id, name, art }) => (
        <button key={id} type="button" disabled={disabled} onClick={() => onCreate(id)}>
          <svg
            aria-hidden="true"
            viewBox="0 0 160 96"
            fill="none"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            {art}
          </svg>
          <span>{name}</span>
        </button>
      ))}
    </div>
  );
}

export function DrawingLibrary({
  items,
  selected,
  onSelect,
  onCreate,
  disabled,
}: {
  items: readonly DiagramSummary[];
  selected?: string | null;
  onSelect: (id: string) => void;
  onCreate?: () => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const needle = query.trim().toLowerCase();
  const visible = items.filter((item) => item.title.toLowerCase().includes(needle));
  return (
    <>
      <div className="diagram-list-header">
        {!onCreate && <h2>最近编辑</h2>}
        <ResourceSearch
          ref={search}
          className="diagram-library-resource-search"
          aria-label="搜索图表"
          placeholder="搜索图表…"
          value={query}
          onValueChange={setQuery}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.nativeEvent.isComposing &&
              needle &&
              visible[0] &&
              !disabled
            )
              onSelect(visible[0].id);
          }}
        />
      </div>
      {onCreate && (
        <Button variant="default" onClick={onCreate} disabled={disabled}>
          <Plus size={16} />
          新建图表
        </Button>
      )}
      <nav aria-label="图表列表" className="diagram-list">
        {visible.map((item) => (
          <button
            type="button"
            key={item.id}
            title={item.title}
            disabled={disabled}
            aria-current={selected === item.id ? "page" : undefined}
            onClick={() => onSelect(item.id)}
          >
            <FilePenLine size={18} />
            <strong>{item.title}</strong>
            <time>
              {new Date(item.updatedAt).toLocaleString("zh-CN", {
                month: "numeric",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        ))}
        {!visible.length && (
          <div className="diagram-library-empty" role="status">
            <p>
              {needle
                ? `未找到与「${query.trim().slice(0, 30)}」匹配的图表`
                : "新建的图表会保存在这里。"}
            </p>
            {needle && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}
              >
                清除搜索
              </Button>
            )}
          </div>
        )}
      </nav>
    </>
  );
}
