import { AdaptiveOverlay, Button, IconButton, ResourceViews, Kbd } from "@folio/react";
import {
  CodeXml,
  Info,
  Keyboard,
  Paperclip,
  SlidersHorizontal,
  TextCursorInput,
} from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { themeStore } from "../../theme/browser";
import { useReadingSettings } from "./useReadingSettings";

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
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const appearance = useSyncExternalStore(themeStore.subscribe, themeStore.getSnapshot);
  const { settings, updateSettings, error } = useReadingSettings();
  const label = mobile && view === "read" ? "阅读设置" : "更多写作工具";
  function run(action: () => void) {
    setOpen(false);
    action();
  }
  return (
    <div className="knowledge-mode-controls" data-view={view}>
      <div className="knowledge-segmented" role="group" aria-label="视图模式">
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={view === "edit"}
          title={view === "source" ? "退出源码，返回实时预览" : undefined}
          onClick={() => onView("edit")}
        >
          编辑
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={view === "read"}
          onClick={() => onView("read")}
        >
          阅读
        </Button>
      </div>
      <div className="knowledge-tools">
        <IconButton
          label={label}
          title={label}
          ref={trigger}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {view === "source" ? <CodeXml size={18} /> : <SlidersHorizontal size={18} />}
        </IconButton>
        <AdaptiveOverlay
          title="写作与阅读设置"
          anchorRef={trigger}
          open={open}
          onClose={() => setOpen(false)}
          className="knowledge-tools-menu"
        >
          {mobile && (
            <Button variant="ghost" onClick={() => run(onOpenInfo)}>
              <Info size={16} />
              {view === "read" ? "阅读目录" : "大纲、链接与属性"}
            </Button>
          )}
          {view !== "read" && (
            <>
              <Button variant="ghost" disabled={disabled} onClick={() => run(onAttach)}>
                <Paperclip size={16} />
                插入附件
              </Button>
              <details className="knowledge-tools-section">
                <summary>插入模板</summary>
                <div className="knowledge-tools-list">
                  {templates.length ? (
                    templates.map((template) => (
                      <Button
                        variant="ghost"
                        disabled={disabled}
                        key={template.id}
                        onClick={() => run(() => onTemplate(template))}
                      >
                        {template.title || "未命名模板"}
                      </Button>
                    ))
                  ) : (
                    <p className="knowledge-hint">给笔记打上「模板」标签后可在此插入。</p>
                  )}
                </div>
              </details>
              <div className="ui-menu-separator" />
            </>
          )}
          <Button
            variant="ghost"
            aria-pressed={view === "source"}
            onClick={() => run(() => onView(view === "source" ? "edit" : "source"))}
          >
            <CodeXml size={16} />
            源码
          </Button>
          {view !== "read" && (
            <Button
              variant="ghost"
              aria-pressed={settings.typewriter}
              onClick={() => updateSettings({ typewriter: !settings.typewriter })}
            >
              <TextCursorInput size={16} />
              打字机模式
            </Button>
          )}
          <div className="ui-menu-separator" />
          <div className="knowledge-tools-row">
            <span>外观</span>
            <ResourceViews
              label="阅读外观"
              value={appearance.preference}
              onValueChange={(value) => themeStore.set(value)}
              views={[
                { id: "light", label: "浅色" },
                { id: "dark", label: "深色" },
                { id: "system", label: "跟随系统" },
              ]}
            />
          </div>
          <div className="knowledge-tools-row">
            <span>阅读字体</span>
            <ResourceViews
              label="阅读字体"
              value={settings.font}
              onValueChange={(font) => updateSettings({ font })}
              views={[
                { id: "sans", label: "MiSans" },
                { id: "serif", label: "衬线" },
              ]}
            />
          </div>
          <div className="knowledge-tools-row">
            <span>字号</span>
            <ResourceViews
              label="正文字号"
              value={settings.fontSize}
              onValueChange={(fontSize) => updateSettings({ fontSize })}
              views={[
                { id: "small", label: "小" },
                { id: "standard", label: "标准" },
                { id: "large", label: "大" },
              ]}
            />
          </div>
          <div className="knowledge-tools-row">
            <span>行高</span>
            <ResourceViews
              label="正文行高"
              value={settings.lineHeight}
              onValueChange={(lineHeight) => updateSettings({ lineHeight })}
              views={[
                { id: "compact", label: "紧凑" },
                { id: "standard", label: "标准" },
                { id: "loose", label: "宽松" },
              ]}
            />
          </div>
          {error && (
            <p className="knowledge-hint" role="status">
              {error}
            </p>
          )}
          {appearance.error && (
            <p className="knowledge-hint" role="status">
              {appearance.error}
            </p>
          )}
          {!mobile && (
            <>
              <div className="ui-menu-separator" />
              <details className="knowledge-tools-section">
                <summary>
                  <Keyboard size={16} />
                  快捷键
                </summary>
                {shortcuts.map(([name, key]) => (
                  <div key={name} className="knowledge-tools-row">
                    <span>{name}</span>
                    <Kbd>{key}</Kbd>
                  </div>
                ))}
              </details>
            </>
          )}
        </AdaptiveOverlay>
      </div>
    </div>
  );
}
