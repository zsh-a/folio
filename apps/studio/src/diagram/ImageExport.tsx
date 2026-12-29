import { Button, Dialog, Input, ResourceViews } from "@folio/react";
import type { DiagramDocument, DiagramScene } from "@folio/diagram-core/model";
import type { DiagramDraft } from "@folio/diagram-core/store";
import { Copy, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { renderPng, renderSvg, type ImageOptions } from "./scene";
import "./export.css";

type Format = "png" | "svg";
type Snapshot = { document: DiagramDocument; selection: readonly string[] };

export function download(blob: Blob, name: string, extension: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name.trim().replace(/[\\/:*?"<>|]/g, "_") + "." + extension;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function imageFile(scene: DiagramScene, format: Format, options?: ImageOptions) {
  return format === "png"
    ? renderPng(scene, options)
    : new Blob([await renderSvg(scene, options)], { type: "image/svg+xml" });
}

export function ImageExport({
  draft,
  selection,
  disabled,
  notify,
}: {
  draft: DiagramDraft;
  selection: readonly string[];
  disabled: boolean;
  notify: (message: string) => void;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const close = (message?: string) => {
    setSnapshot(undefined);
    if (message) notify(message);
  };
  return (
    <>
      <Button
        className="diagram-export-button"
        variant="primary"
        disabled={disabled}
        aria-label="导出图片"
        title="导出图片"
        onClick={() => setSnapshot({ document: draft.getSnapshot().document, selection })}
      >
        <Download size={16} />
        <span>导出</span>
      </Button>
      {snapshot && <ExportDialog {...snapshot} close={close} />}
    </>
  );
}

function ExportDialog({
  document,
  selection,
  close,
}: Snapshot & { close: (message?: string) => void }) {
  const [format, setFormat] = useState<Format>("png");
  const [scope, setScope] = useState(selection.length ? "selected" : "all");
  const [transparent, setTransparent] = useState(false);
  const [name, setName] = useState(document.title);
  const [preview, setPreview] = useState<{ blob: Blob; url: string }>();
  const [failure, setFailure] = useState("");
  const [copyError, setCopyError] = useState("");
  const [copying, setCopying] = useState(false);

  // The displayed blob is also the download. Drop stale work when changing scope or format.
  useEffect(() => {
    let live = true;
    let url: string | undefined;
    setPreview(undefined);
    setFailure("");
    setCopyError("");
    void imageFile(document.scene, format, {
      selection: scope === "selected" ? selection : [],
      transparent,
    }).then(
      (blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setPreview({ blob, url });
      },
      (error) => {
        if (live)
          setFailure(error instanceof Error ? error.message : "无法生成图像，请切换格式重试。");
      },
    );
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [scope, format, transparent, document, selection]);

  async function copy() {
    if (!preview || copying) return;
    setCopying(true);
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": preview.blob })]);
      close("已复制图片");
    } catch {
      setCopyError("无法写入剪贴板，请允许复制或直接下载。");
      setCopying(false);
    }
  }

  return (
    <Dialog
      open
      onClose={() => close()}
      title="导出图片"
      className="diagram-export-dialog"
      placement="sheet"
    >
      <div
        className="drawing-output"
        aria-busy={!preview && !failure}
        data-transparent={transparent}
      >
        {failure ? (
          <span role="alert">{failure}</span>
        ) : preview ? (
          <img src={preview.url} alt="导出预览" />
        ) : (
          <span role="status">正在生成预览…</span>
        )}
      </div>
      <fieldset disabled={copying} className="drawing-options">
        <div className="drawing-filename">
          <Input
            aria-label="导出文件名"
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <span>.{format}</span>
        </div>
        <div className="drawing-option">
          <span>格式</span>
          <ResourceViews<Format>
            label="图片格式"
            value={format}
            onValueChange={setFormat}
            views={[
              { id: "png", label: "PNG" },
              { id: "svg", label: "SVG" },
            ]}
          />
        </div>
        {selection.length > 0 && (
          <div className="drawing-option">
            <span>范围</span>
            <ResourceViews
              label="导出范围"
              value={scope}
              onValueChange={setScope}
              views={[
                { id: "all", label: "整张画布" },
                { id: "selected", label: "仅选中" },
              ]}
            />
          </div>
        )}
        <label className="drawing-option">
          <span>透明背景</span>
          <input
            type="checkbox"
            checked={transparent}
            onChange={(e) => setTransparent(e.target.checked)}
          />
        </label>
      </fieldset>
      {copyError && (
        <p role="alert" className="diagram-dialog-error">
          {copyError}
        </p>
      )}
      <div className="drawing-export-footer">
        <span role="status">
          {preview &&
            (preview.blob.size / 1024).toLocaleString("zh-CN", { maximumFractionDigits: 1 }) +
              " KB"}
        </span>
        {format === "png" &&
          !!navigator.clipboard?.write &&
          typeof ClipboardItem !== "undefined" && (
            <Button variant="ghost" disabled={!preview || copying} onClick={() => void copy()}>
              <Copy size={15} />
              复制图片
            </Button>
          )}
        <Button
          variant="primary"
          disabled={!preview || !name.trim() || copying}
          onClick={() => {
            if (!preview) return;
            download(preview.blob, name, format);
            close("已开始下载 " + format.toUpperCase());
          }}
        >
          下载 {format.toUpperCase()}
        </Button>
      </div>
    </Dialog>
  );
}
