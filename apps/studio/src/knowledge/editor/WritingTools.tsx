import { Dialog, Button, IconButton, ResourceViews, Kbd, Switch } from "@folio/react";
import {
  BookOpen,
  CodeXml,
  LayoutTemplate,
  ListTree,
  Monitor,
  Moon,
  PanelRightOpen,
  SlidersHorizontal,
  Sun,
  Keyboard,
  Paperclip,
  TextCursorInput,
} from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { themeStore } from "../../theme/browser";
import { useReadingSettings } from "./useReadingSettings";
import { NoteTypography } from "./NoteTypography";
import "./writingTools.css";

type View = "edit" | "read" | "source";
const shortcuts = [
  ["关联笔记", "[["],
  ["插入内容", "/"],
  ["查找", "Ctrl/⌘ + F"],
  ["加粗", "Ctrl/⌘ + B"],
  ["斜体", "Ctrl/⌘ + I"],
  ["正文菜单", "Shift + F10"],
  ["系统菜单", "Shift + 右键"],
  ["退出专注模式", "Esc"],
];

export function WritingTools({
  mobile,
  view,
  onView,
  onOpenInfo,
  onAttach,
  templates,
  onTemplate,
  disabled,
}: {
  mobile: boolean;
  view: View;
  onView: (view: View) => void;
  onOpenInfo: () => void;
  onAttach: () => void;
  templates: readonly KnowledgeNote[];
  onTemplate: (template: KnowledgeNote) => void;
  disabled: boolean;
}) {
  const tools = useRef<HTMLButtonElement>(null);
  const typography = useRef<HTMLButtonElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<"tools" | "type" | null>(null);
  const { settings, updateSettings, error } = useReadingSettings();
  const placement = mobile ? "sheet" : "popover";
  const infoLabel = view === "read" ? "阅读目录" : "大纲、链接与属性";

  function run(action: () => void) {
    setPanel(null);
    action();
  }

  return (
    <div
      className="knowledge-mode-controls"
      data-view={view}
      onKeyDown={(event) => {
        if (panel && !mobile && event.key === "Escape") {
          event.stopPropagation();
          setPanel(null);
        }
      }}
    >
      {view !== "edit" && (
        <Button
          ref={edit}
          variant="ghost"
          className="kn-resume-edit"
          aria-label="编辑"
          title="回到写作"
          onClick={() => onView("edit")}
        >
          编辑
        </Button>
      )}
      {view !== "read" && (
        <>
          <IconButton
            label="更多写作工具"
            title="更多写作工具"
            ref={tools}
            aria-haspopup="dialog"
            aria-expanded={panel === "tools"}
            onClick={() => setPanel(panel === "tools" ? null : "tools")}
          >
            {view === "source" ? <CodeXml size={18} /> : <SlidersHorizontal size={17} />}
          </IconButton>
          <Dialog
            title="写作工具"
            anchorRef={tools}
            placement={placement}
            open={panel === "tools"}
            onClose={() => setPanel(null)}
            className="ui-adaptive kn-palette knowledge-tools-menu"
          >
            <div className="kn-modes">
              <Button
                variant="ghost"
                aria-label="只读阅读"
                onClick={() =>
                  run(() => {
                    onView("read");
                    requestAnimationFrame(() => edit.current?.focus({ preventScroll: true }));
                  })
                }
              >
                <BookOpen size={16} />
                阅读
              </Button>
              <Button
                variant="ghost"
                aria-pressed={view === "source"}
                onClick={() => run(() => onView(view === "source" ? "edit" : "source"))}
              >
                <CodeXml size={16} />
                源码
              </Button>
            </div>
            <Button variant="ghost" disabled={disabled} onClick={() => run(onAttach)}>
              <Paperclip size={16} />
              插入附件
            </Button>
            <details className="knowledge-tools-section" key={String(panel === "tools")}>
              <summary>
                <LayoutTemplate size={16} />
                插入模板
              </summary>
              <div className="knowledge-tools-list">
                {templates.length ? (
                  templates.map((template) => (
                    <Button
                      variant="ghost"
                      disabled={disabled}
                      key={template.id}
                      onClick={() => run(() => onTemplate(template))}
                    >
                      <span>{template.title || "未命名模板"}</span>
                    </Button>
                  ))
                ) : (
                  <p className="knowledge-hint">给笔记添加「模板」标签即可在这里选用。</p>
                )}
              </div>
            </details>
            <label className="kn-typewriter">
              <TextCursorInput size={16} />
              打字机模式
              <Switch
                aria-label="打字机模式"
                checked={settings.typewriter}
                onCheckedChange={(typewriter) => updateSettings({ typewriter })}
              />
            </label>
            {error && (
              <p className="knowledge-hint" role="status">
                {error}
              </p>
            )}
            {!mobile && (
              <details className="knowledge-tools-section" key={"keys-" + panel}>
                <summary>
                  <Keyboard size={16} />
                  快捷键
                </summary>
                {shortcuts.map(([name, key]) => (
                  <div key={name} className="kn-shortcut">
                    <span>{name}</span>
                    <Kbd>{key}</Kbd>
                  </div>
                ))}
              </details>
            )}
          </Dialog>
        </>
      )}
      {view !== "source" && (
        <>
          <IconButton
            label="阅读设置"
            title="字体与外观"
            ref={typography}
            aria-haspopup="dialog"
            aria-expanded={panel === "type"}
            onClick={() => setPanel(panel === "type" ? null : "type")}
          >
            <span className="kn-aa" aria-hidden="true">
              Aa
            </span>
          </IconButton>
          <Dialog
            title="阅读设置"
            anchorRef={typography}
            placement={placement}
            className="ui-adaptive kn-palette kn-typography"
            open={panel === "type"}
            onClose={() => setPanel(null)}
          >
            <Typography />
          </Dialog>
        </>
      )}
      {mobile && (
        <IconButton label={infoLabel} title={infoLabel} onClick={onOpenInfo}>
          {view === "read" ? <ListTree size={18} /> : <PanelRightOpen size={17} />}
        </IconButton>
      )}
    </div>
  );
}

function Typography() {
  const appearance = useSyncExternalStore(themeStore.subscribe, themeStore.getSnapshot);
  const { error } = useReadingSettings();
  return (
    <>
      <NoteTypography />
      <ResourceViews
        className="kn-appearance"
        label="阅读外观"
        value={appearance.preference}
        onValueChange={(value) => themeStore.set(value)}
        views={[
          {
            id: "light",
            label: "浅色",
            preview: (
              <>
                <Sun size={16} />
                浅色
              </>
            ),
          },
          {
            id: "dark",
            label: "深色",
            preview: (
              <>
                <Moon size={16} />
                深色
              </>
            ),
          },
          {
            id: "system",
            label: "跟随系统",
            preview: (
              <>
                <Monitor size={16} />
                自动
              </>
            ),
          },
        ]}
      />
      {(error || appearance.error) && (
        <p className="knowledge-hint" role="status">
          {error || appearance.error}
        </p>
      )}
    </>
  );
}
