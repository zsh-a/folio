import {
  AppUpdateButton,
  AppUpdateInfo,
  Button,
  Dialog,
  Kbd,
  ResourceViews,
  StatusDot,
  formatBytes,
  useAppInstallation,
  useArtifactUsage,
  useMediaQuery,
  useNavigation,
  useRunningApps,
  useRuntime,
} from "@folio/react";
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Cloud,
  Command,
  Download,
  HardDrive,
  Info,
  Keyboard,
  Palette,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { defaultReadingSettings } from "../knowledge/editor/readingSettings";
import { useReadingSettings } from "../knowledge/editor/useReadingSettings";
import { PwaInstallDialog } from "../pwa/InstallControl";
import { pwaForApp, type PwaApp } from "../pwa/apps";
import { currentPwa } from "../pwa/routing";
import { LAUNCH_PAD_APPS, launchShortcut } from "../shell/registry";
import { BackgroundSettings } from "../theme/BackgroundSettings";
import { ThemePicker } from "../theme/ThemePicker";
import { useStudio } from "../useStudio";
import "./settings.css";

interface SettingsProps {
  open: boolean;
  active: string;
  onClose: () => void;
  onOpenPalette: () => void;
  onOpenSearch: () => void;
}

const sections = [
  { id: "appearance", label: "外观", compact: "外观", icon: Palette },
  { id: "reading", label: "阅读与编辑", compact: "阅读", icon: BookOpen },
  { id: "sync", label: "同步与备份", compact: "同步", icon: Cloud },
  { id: "storage", label: "存储与运行", compact: "存储", icon: HardDrive },
  { id: "keys", label: "快捷键", compact: "快捷键", icon: Keyboard },
  { id: "about", label: "关于 Folio", compact: "关于", icon: Info },
] as const;
type Section = (typeof sections)[number]["id"];
const modifier = /Mac|iPhone|iPad/u.test(navigator.platform) ? "⌘" : "Ctrl";

export function SettingsPanel(props: SettingsProps) {
  return props.open ? <Settings {...props} /> : null;
}

function Settings({ active, onClose, onOpenPalette, onOpenSearch }: SettingsProps) {
  const id = useId();
  const activeTab = useRef<HTMLButtonElement>(null);
  const horizontal = useMediaQuery("(width <= 40em)");
  const workspace = !!useRuntime().metadata;
  const [section, select] = useState<Section>("appearance");
  const [install, setInstall] = useState(false);
  const app = currentPwa ?? pwaForApp(active) ?? pwaForApp("workspace")!;
  const pages = sections.filter(
    ({ id: key }) => workspace || (key !== "sync" && key !== "reading"),
  );
  const activePage = pages.find((item) => item.id === section) ?? pages[0]!;
  const enter = (fn: () => void) => {
    onClose();
    fn();
  };
  if (install) return <PwaInstallDialog app={app} open onClose={onClose} />;
  return (
    <Dialog
      open
      onClose={onClose}
      title={
        <>
          <span>设置</span>
          <span aria-hidden="true">{activePage.label}</span>
        </>
      }
      initialFocusRef={activeTab}
      closeLabel="关闭设置"
      className="studio-settings"
      placement="sheet"
    >
      <div className="settings-rail">
        <div
          role="tablist"
          aria-label="设置分类"
          aria-orientation={horizontal ? "horizontal" : "vertical"}
        >
          {pages.map(({ id: key, label, compact, icon: Icon }, index) => (
            <button
              type="button"
              role="tab"
              id={id + "-" + key}
              ref={key === activePage.id ? activeTab : undefined}
              aria-label={label}
              aria-selected={key === activePage.id}
              aria-controls={id}
              tabIndex={key === activePage.id ? 0 : -1}
              key={key}
              onClick={(event) => {
                select(key);
                event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
              }}
              onKeyDown={(event) => {
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? pages.length - 1
                      : event.key === (horizontal ? "ArrowLeft" : "ArrowUp")
                        ? (index + pages.length - 1) % pages.length
                        : event.key === (horizontal ? "ArrowRight" : "ArrowDown")
                          ? (index + 1) % pages.length
                          : null;
                if (next === null) return;
                event.preventDefault();
                const tab =
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                    '[role="tab"]',
                  )[next];
                tab?.focus();
                tab?.click();
              }}
            >
              <Icon size={16} aria-hidden="true" />
              {horizontal ? compact : label}
            </button>
          ))}
        </div>
        <Button
          variant="ghost"
          aria-label="打开命令面板"
          title="打开命令面板"
          className="settings-command"
          onClick={() => enter(onOpenPalette)}
        >
          <Command size={16} aria-hidden="true" />
          <span>命令面板</span>
          <Kbd>{modifier} K</Kbd>
        </Button>
      </div>
      <section
        className="settings-page"
        role="tabpanel"
        tabIndex={0}
        id={id}
        aria-labelledby={id + "-" + activePage.id}
        key={activePage.id}
      >
        {activePage.id === "appearance" && (
          <>
            <ThemePicker />
            <BackgroundSettings />
          </>
        )}
        {activePage.id === "reading" && <ReadingPreferences />}
        {activePage.id === "sync" && <SyncLinks onClose={onClose} />}
        {activePage.id === "storage" && <StorageDetails />}
        {activePage.id === "keys" && <Shortcuts onSearch={() => enter(onOpenSearch)} />}
        {activePage.id === "about" && <About app={app} onInstall={() => setInstall(true)} />}
      </section>
    </Dialog>
  );
}

function ReadingPreferences() {
  const { settings, updateSettings, error } = useReadingSettings();
  return (
    <>
      <p
        className="settings-reading-sample"
        data-font={settings.font}
        data-size={settings.fontSize}
        data-line={settings.lineHeight}
      >
        笔记排版即时生效。
        <br />
        书籍请在阅读器中调整。
      </p>
      <div className="settings-row">
        阅读字体
        <ResourceViews
          label="阅读字体"
          value={settings.font}
          views={[
            { id: "sans", label: "MiSans" },
            { id: "serif", label: "衬线" },
          ]}
          onValueChange={(font) => updateSettings({ font })}
        />
      </div>
      <div className="settings-row">
        正文字号
        <ResourceViews
          label="正文字号"
          value={settings.fontSize}
          views={[
            { id: "small", label: "小" },
            { id: "standard", label: "标准" },
            { id: "large", label: "大" },
          ]}
          onValueChange={(fontSize) => updateSettings({ fontSize })}
        />
      </div>
      <div className="settings-row">
        行高
        <ResourceViews
          label="正文行高"
          value={settings.lineHeight}
          views={[
            { id: "compact", label: "紧凑" },
            { id: "standard", label: "标准" },
            { id: "loose", label: "宽松" },
          ]}
          onValueChange={(lineHeight) => updateSettings({ lineHeight })}
        />
      </div>
      <label className="settings-row">
        <span>
          打字机模式<small>输入时，当前行保持在屏幕中部。</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label="打字机模式"
          checked={settings.typewriter}
          onChange={(event) => updateSettings({ typewriter: event.target.checked })}
        />
      </label>
      <Button
        variant="ghost"
        className="settings-reset"
        onClick={() => updateSettings(defaultReadingSettings)}
      >
        <RotateCcw size={15} aria-hidden="true" />
        恢复默认排版
      </Button>
      {error && <p role="status">{error}</p>}
    </>
  );
}

function SyncLinks({ onClose }: { onClose: () => void }) {
  const navigation = useNavigation();
  function open(action: "sync" | "restore") {
    const location = navigation.getSnapshot();
    const params = new URLSearchParams({ action });
    const note =
      location.pathname === "/knowledge" && new URLSearchParams(location.search).get("note");
    if (note) params.set("note", note);
    onClose();
    navigation.navigate("/knowledge?" + params);
  }
  return (
    <>
      <div className="settings-intro">
        <p>笔记默认存于本机，可通过 GitHub 私有仓库跨设备同步。</p>
      </div>
      <button type="button" className="settings-row" onClick={() => open("sync")}>
        <span>
          知识库同步<small>管理 GitHub 仓库、访问令牌和自动同步。</small>
        </span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
      <button type="button" className="settings-row" onClick={() => open("restore")}>
        <span>
          恢复 ZIP 备份<small>选择知识库备份，预览后再合并。</small>
        </span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
      <p className="settings-help">备份入口：知识库 → 更多操作 → 导出知识库。</p>
    </>
  );
}

function StorageDetails() {
  const usage = useArtifactUsage();
  const workspace = !!useRuntime().metadata;
  const total = useStudio((s) => s.tasks.length);
  const activity = useRunningApps();
  const running =
    useStudio((s) => s.runningCount) + Object.values(activity).reduce((sum, n) => sum + n, 0);
  const pool = Math.max(1, (navigator.hardwareConcurrency ?? 2) - 1);
  return (
    <>
      <div className="settings-row">
        <span>
          本地文件<small>仅统计工作区生成和导入的文件。</small>
        </span>
        <Button
          onClick={usage.refresh}
          aria-label="刷新本地 Artifact 容量"
          disabled={usage.status === "loading"}
        >
          <RefreshCw size={15} aria-hidden="true" />
          刷新
        </Button>
      </div>
      <div aria-live="polite">
        {usage.status === "ready" && usage.usage ? (
          <div className="settings-row">
            文件占用
            <span>
              {formatBytes(usage.usage.totalBytes)} · {usage.usage.totalObjects} 个对象
            </span>
          </div>
        ) : (
          <p role="status">
            {usage.status === "error" ? "暂时无法读取存储用量，请刷新重试。" : "正在读取存储用量…"}
          </p>
        )}
      </div>
      <div className="settings-row">
        进行中的任务
        <span className="settings-activity">
          <StatusDot status={running ? "running" : "idle"} />
          {running} 项
        </span>
      </div>
      {workspace && (
        <>
          <div className="settings-row">
            工作台任务记录<span>{total} 项</span>
          </div>
          <div className="settings-row">
            工作台并发上限<span>WASM · {pool} 个工作线程</span>
          </div>
        </>
      )}
    </>
  );
}

function Shortcuts({ onSearch }: { onSearch: () => void }) {
  return (
    <>
      <div className="settings-row">
        命令面板<Kbd>{modifier} K</Kbd>
      </div>
      <button type="button" className="settings-row" aria-label="打开全局搜索" onClick={onSearch}>
        <span>
          全局搜索 <ArrowUpRight size={14} aria-hidden="true" />
        </span>
        <Kbd>{modifier} ⇧ F</Kbd>
      </button>
      <div className="settings-row">
        返回首页<Kbd>Alt 0</Kbd>
      </div>
      {LAUNCH_PAD_APPS.map((app) => (
        <div className="settings-row" key={app.id}>
          {app.displayTitle ?? app.title}
          <Kbd>{launchShortcut(app.id)?.replace("+", " ")}</Kbd>
        </div>
      ))}
    </>
  );
}

function About({ app, onInstall }: { app: PwaApp; onInstall: () => void }) {
  const installation = useAppInstallation(app);
  return (
    <section aria-label="应用安装">
      <div className="settings-row">
        <div>
          <AppUpdateInfo />
          <span className="settings-build">当前版本 {__FOLIO_APP_VERSION__}</span>
        </div>
        <AppUpdateButton />
      </div>
      <div className="settings-row">
        <span>
          {app.name}
          <small>从桌面打开，支持离线使用。</small>
        </span>
        {installation.standalone || installation.installedThisSession ? (
          <span>已安装</span>
        ) : (
          <Button onClick={onInstall}>
            <Download size={16} aria-hidden="true" />
            安装{app.shortName}
          </Button>
        )}
      </div>
      <a
        className="settings-row"
        href="https://github.com/zsh-a/folio/releases"
        target="_blank"
        rel="noreferrer"
      >
        更新记录 <ArrowUpRight size={16} aria-hidden="true" />
      </a>
    </section>
  );
}
