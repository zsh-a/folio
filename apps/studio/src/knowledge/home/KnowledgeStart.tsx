import { Button, Input } from "@folio/react";
import { ArrowRight, FileUp, ArchiveRestore } from "lucide-react";
import { useState } from "react";
import type { KnowledgeWorkbench } from "../workbench/useKnowledgeWorkbench";

export function KnowledgeStart({ controller }: { controller: KnowledgeWorkbench }) {
  const { busy, run, create, input, setPanel, syncing } = controller;
  const [title, setTitle] = useState("");
  return (
    <section className="knowledge-empty">
      <svg
        className="knowledge-empty-art"
        viewBox="0 0 132 100"
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <g transform="rotate(-12 54 57)">
          <rect x="26" y="15" width="62" height="76" rx="6" fill="var(--color-accent)" />
          <rect
            x="28"
            y="16"
            width="58"
            height="71"
            rx="4"
            fill="var(--color-accent-dim)"
            stroke="var(--color-accent)"
          />
          <path d="M40 16v70M50 34h22M50 42h15" stroke="var(--color-accent)" strokeWidth="2" />
          <path d="M63 77h10v17l-5-4-5 4Z" fill="currentColor" />
        </g>
        <path d="M53 74q8-8 12-4t10-1" stroke="currentColor" strokeWidth="2" />
        <g transform="rotate(36 96 42)" stroke="currentColor" strokeWidth="2">
          <rect x="90" y="7" width="12" height="52" rx="4" fill="currentColor" />
          <path d="M90 57v10l6 12 6-12V57Z" fill="var(--color-surface)" />
          <path d="M96 67v10m-7-63h-4v21" />
          <path d="M91 49h10" stroke="var(--color-surface)" />
        </g>
      </svg>
      <h1>记下此刻的想法</h1>
      <p>笔记会自动保存在这台设备上。</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void run(() => create(title.trim()));
        }}
      >
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.nativeEvent.isComposing || event.keyCode === 229))
              event.preventDefault();
          }}
          aria-label="第一篇笔记的标题"
          maxLength={500}
          placeholder="笔记标题（可选）"
        />
        <Button type="submit" variant="primary" disabled={busy}>
          写第一篇笔记 <ArrowRight size={16} />
        </Button>
      </form>
      <div className="knowledge-empty-actions">
        <Button variant="ghost" disabled={busy} onClick={() => input.current?.click()}>
          <FileUp size={16} />
          导入 Markdown
        </Button>
        <Button variant="ghost" disabled={busy || syncing} onClick={() => setPanel("restore")}>
          <ArchiveRestore size={16} />
          恢复备份
        </Button>
      </div>
    </section>
  );
}
