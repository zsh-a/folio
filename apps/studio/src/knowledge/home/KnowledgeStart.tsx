import { Button, Input } from "@folio/react";
import { ArrowRight, FileUp, ArchiveRestore } from "lucide-react";
import { useState } from "react";
import type { KnowledgeWorkbench } from "../workbench/useKnowledgeWorkbench";

export function KnowledgeStart({ controller }: { controller: KnowledgeWorkbench }) {
  const { busy, run, create, input, setPanel, syncing } = controller;
  const [title, setTitle] = useState("");
  return (
    <section className="knowledge-empty">
      <h2>写下第一篇笔记</h2>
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
        <Button className="knowledge-create" type="submit" variant="primary" disabled={busy}>
          新建笔记 <ArrowRight size={16} />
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
