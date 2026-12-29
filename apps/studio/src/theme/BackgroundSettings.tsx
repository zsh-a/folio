import { buttonStyles, Button } from "@folio/react";
import { useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ImagePlus } from "lucide-react";
import { backgroundStore } from "./backgroundBrowser";
import { prepareBackground } from "./background";
import "./background.css";

export function BackgroundSettings() {
  const { value, error } = useSyncExternalStore(
    backgroundStore.subscribe,
    backgroundStore.getSnapshot,
  );
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState("");
  const [shade, setShade] = useState<number | null>(null);
  const locked = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState("");

  async function upload(file: File) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setFailure("");
    setMessage("");
    try {
      const image = await prepareBackground(file);
      if (
        backgroundStore.save({
          image,
          name: file.name.slice(0, 200),
          shade: backgroundStore.getSnapshot().value?.shade ?? 65,
        })
      ) {
        setShade(null);
        setMessage("背景已保存到此浏览器");
      }
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : "无法设置背景");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  function commitShade() {
    if (value && shade !== null) {
      setMessage("");
      backgroundStore.save({ ...value, shade });
      setShade(null);
    }
  }
  return (
    <section className="studio-background-settings" aria-label="背景设置">
      <header>
        <h3>工作区背景</h3>
        <p>应用于首页与知识库，仅保存在这台设备上。</p>
      </header>
      <fieldset disabled={busy} aria-busy={busy}>
        <label
          className="studio-background-upload"
          data-dragging={dragging || undefined}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = busy ? "none" : "copy";
            if (!busy) setDragging(true);
          }}
          onDragLeave={(event) => {
            if (
              !(
                event.relatedTarget instanceof Node &&
                event.currentTarget.contains(event.relatedTarget)
              )
            )
              setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setDragging(false);
            const [file] = event.dataTransfer.files;
            if (file) void upload(file);
          }}
          style={
            {
              backgroundImage: value ? `url("${value.image}")` : undefined,
              "--workspace-shade": `${shade ?? value?.shade ?? 65}%`,
            } as CSSProperties
          }
        >
          <span className={buttonStyles({ size: "sm" })}>
            <ImagePlus size={16} aria-hidden="true" />
            {dragging
              ? "松开以设置背景"
              : busy
                ? "正在处理图片…"
                : value
                  ? "更换图片"
                  : "选择本地图片"}
          </span>
          {!value && !dragging && <span className="background-drop-hint">或将图片拖到这里</span>}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="背景图片"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
        <div className="studio-background-meta">
          <small>{value?.name || "JPG、PNG 或 WebP，最大 10 MB"}</small>
          {(value || error) && (
            <Button
              variant="ghost"
              onClick={() => {
                setFailure("");
                setMessage("");
                if (backgroundStore.save(null)) {
                  setShade(null);
                  setMessage("已恢复主题默认背景");
                }
              }}
            >
              恢复默认背景
            </Button>
          )}
        </div>
        {value && (
          <label className="studio-background-shade">
            遮罩强度
            <input
              aria-label="背景遮罩强度"
              type="range"
              min="40"
              max="90"
              step="5"
              value={shade ?? value.shade}
              onChange={(event) => setShade(Number(event.target.value))}
              onPointerUp={commitShade}
              onKeyUp={commitShade}
              onBlur={commitShade}
            />
            <output>{shade ?? value.shade}%</output>
          </label>
        )}
      </fieldset>
      {(failure || error) && <p role="alert">{failure || error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
