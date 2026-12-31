import { Button, Dialog, Textarea } from "@folio/react";
import type { DiagramScene } from "@folio/diagram-core/model";
import { useEffect, useRef, useState } from "react";
import { importMermaid, renderSvg } from "./scene";
import { mermaidExample } from "./templates";

type Preview =
  | { source: string; scene: DiagramScene; url: string }
  | { source: string; error: string };

export function MermaidComposer({
  left,
  onClose,
  onApply,
}: {
  left?: number;
  onClose: () => void;
  onApply: (scene: DiagramScene) => Promise<void>;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [source, setSource] = useState(mermaidExample);
  const [preview, setPreview] = useState<Preview>();
  const [applying, setApplying] = useState(false);
  const [failure, setFailure] = useState("");
  const current = preview?.source === source ? preview : undefined;
  const error = failure || (current && "error" in current ? current.error : "");

  // The inserted elements are the ones the user reviewed. Never mount imported SVG as HTML.
  useEffect(() => {
    let live = true;
    let url: string | undefined;
    setPreview(undefined);
    if (!source.trim()) return;
    const timer = window.setTimeout(async () => {
      try {
        const scene = await importMermaid(source, { x: left ?? 80, y: 80 });
        if (!live) return;
        const svg = await renderSvg(scene, { skipFonts: true });
        if (!live) return;
        url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
        setPreview({ source, scene, url });
      } catch (reason) {
        if (live)
          setPreview({ source, error: reason instanceof Error ? reason.message : String(reason) });
      }
    }, 300);
    return () => {
      live = false;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, left]);

  async function apply() {
    if (applying || !current || !("scene" in current)) return;
    setApplying(true);
    try {
      await onApply(current.scene);
      onClose();
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : String(reason));
      setApplying(false);
    }
  }
  return (
    <Dialog
      open
      title={left === undefined ? "从 Mermaid 新建" : "从 Mermaid 插入"}
      onClose={onClose}
      initialFocusRef={input}
      closable={!applying}
      className="diagram-code-dialog"
    >
      <div className="diagram-composer">
        <Textarea
          ref={input}
          aria-label="Mermaid 代码"
          aria-invalid={!!error}
          aria-describedby={error ? "diagram-mermaid-error" : undefined}
          spellCheck={false}
          disabled={applying}
          value={source}
          onChange={(event) => {
            setFailure("");
            setSource(event.target.value);
          }}
          onKeyDown={(event) => {
            if (
              (event.metaKey || event.ctrlKey) &&
              event.key === "Enter" &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void apply();
            }
          }}
        />
        <div className="diagram-preview" aria-live="polite">
          {error ? (
            <p id="diagram-mermaid-error" className="diagram-dialog-error" role="alert">
              {error}
            </p>
          ) : current && "scene" in current ? (
            <img alt="画布预览" src={current.url} />
          ) : source.trim() ? (
            "正在生成预览…"
          ) : (
            "输入 Mermaid 代码后预览"
          )}
        </div>
      </div>
      <div className="diagram-dialog-actions">
        <Button variant="ghost" disabled={applying} onClick={onClose}>
          取消
        </Button>
        <Button
          variant="primary"
          disabled={applying || !current || !("scene" in current)}
          onClick={() => void apply()}
        >
          {left === undefined ? "创建画布" : "插入图形"}
        </Button>
      </div>
    </Dialog>
  );
}
