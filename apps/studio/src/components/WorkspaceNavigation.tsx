import {
  AdaptiveRegion,
  WorkspaceNavigationProvider,
  useMediaQuery,
  useRunningApps,
} from "@folio/react";
import { Link } from "@tanstack/react-router";
import {
  Command,
  LayoutGrid,
  House,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  NotebookPen,
  Search,
  Settings,
  X,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { currentPwa } from "../pwa/routing";
import {
  LAUNCH_PAD_APPS,
  MORE_TOOL_SECTIONS,
  launchShortcut,
  type RegisteredApp,
} from "../shell/registry";
import { workspaceTarget, type RecentWorkspace } from "../shell/recent-workspaces";
import { useStudio } from "../useStudio";

const SideNotes = lazy(() =>
  import("../side-notes/SideNotes").then(({ SideNotes }) => ({ default: SideNotes })),
);
const primary = { markets: "行情", reader: "阅读", knowledge: "知识库", diagram: "绘图" } as const;
const tools = MORE_TOOL_SECTIONS.flatMap((group) => group.apps);
const separate = currentPwa !== undefined && currentPwa.key !== "workspace";

export function WorkspaceNavigation({
  active,
  targets,
  writable,
  onOpenSearch,
  onOpenPalette,
  onSettings,
  children,
}: {
  active: string;
  targets: readonly RecentWorkspace[];
  writable: boolean;
  onOpenSearch: () => void;
  onOpenPalette: () => void;
  onSettings: () => void;
  children: ReactNode;
}) {
  const mobile = useMediaQuery("(width <= 45em)");
  const wide = useMediaQuery("(width >= 75em)");
  const [notes, setNotes] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const id = useId();
  const surface = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const activity = useRunningApps();
  const tasks = useStudio((s) => s.runningCount);
  const running = (key: string) => (key === "studio" ? tasks : (activity[key] ?? 0));
  const compact = active !== "home" && (separate || (mobile ? active === "reader" : collapsed));
  const showSide = wide && writable && !separate && (active === "reader" || active === "markets");
  const close = (restore = false) => {
    surface.current?.hidePopover();
    if (restore) opener.current?.focus({ preventScroll: true });
  };
  const toggle = (source?: HTMLButtonElement, focus = true) => {
    const panel = surface.current;
    if (!panel || document.querySelector("dialog:modal")) return;
    if (panel.matches(":popover-open")) return close(true);
    opener.current =
      source ??
      (compact
        ? ([...document.querySelectorAll<HTMLButtonElement>("[data-workspace-trigger]")].find(
            (el) => el.getClientRects().length,
          ) ?? null)
        : more.current);
    panel.showPopover();
    if (!compact && !mobile && more.current) {
      const top = more.current.getBoundingClientRect().top;
      panel.style.setProperty(
        "--launcher-y",
        Math.max(8, Math.min(top, window.innerHeight - panel.offsetHeight - 8)) + "px",
      );
    }
    if (focus) panel.querySelector<HTMLElement>("a,button")?.focus({ preventScroll: true });
  };
  const action = (fn: () => void) => {
    if (surface.current?.matches(":popover-open")) close(true);
    fn();
  };
  useLayoutEffect(() => {
    close();
  }, [active, compact, mobile]);
  const latest = useRef(toggle);
  latest.current = toggle;
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        document.querySelector("dialog:modal")
      )
        return;
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "Backquote") {
        event.preventDefault();
        latest.current();
      }
      if (event.key === "Escape" && surface.current?.matches(":popover-open")) {
        event.preventDefault();
        close(true);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const launch = (app: RegisteredApp, inBar = false) => {
    const title = app.displayTitle ?? app.title;
    const shortcut = launchShortcut(app.id);
    const count = running(app.id);
    return (
      <Link
        key={app.id}
        to={workspaceTarget(app, targets)}
        className={inBar ? "rail-action" : "launcher-link"}
        data-rail-app={app.id}
        data-tip={shortcut ? `${title}  ·  ${shortcut}` : title}
        aria-label={title}
        aria-current={active === app.id ? "page" : undefined}
        aria-keyshortcuts={shortcut}
        onClick={(event) => {
          if (active === app.id && !event.metaKey && !event.ctrlKey) event.preventDefault();
          close();
        }}
      >
        <app.icon className="rail-glyph" />
        <span>{inBar ? (primary[app.id as keyof typeof primary] ?? title) : title}</span>
        {count > 0 && <i className="rail-live" aria-label={`${count} 项任务运行中`} />}
      </Link>
    );
  };
  return (
    <WorkspaceNavigationProvider
      value={compact ? { expanded: open, controls: id, reveal: toggle } : null}
    >
      <div className="studio-shell-frame" data-app={active} data-compact={compact || undefined}>
        {!compact && (
          <nav className="workspace-rail" aria-label="工作区导航">
            <Link
              className="rail-action rail-brand"
              to="/"
              aria-label="返回工作区主页"
              aria-current={active === "home" ? "page" : undefined}
              data-tip="主页  ·  Alt+0"
              aria-keyshortcuts="Alt+0"
            >
              <svg
                viewBox="0 0 32 32"
                width="24"
                height="24"
                aria-hidden="true"
                fill="currentColor"
              >
                <path d="M4 8 27 3v6L10 13v14l-6 2Z" />
                <path d="m13 15 13-3v6l-13 3z" opacity=".72" />
              </svg>
            </Link>
            <button
              className="rail-action rail-desktop"
              data-tip="全局搜索  ·  Ctrl ⇧ F"
              aria-label="打开全局搜索"
              onClick={onOpenSearch}
            >
              <Search />
              <span>搜索</span>
            </button>
            <span className="rail-rule" />
            {LAUNCH_PAD_APPS.map((app) => launch(app, true))}
            <button
              className="rail-action rail-more"
              popoverTarget={id}
              ref={more}
              aria-label="展开工作区导航"
              aria-expanded={open}
              aria-controls={id}
              data-tip="更多工具  ·  Alt+`"
              data-selected={tools.some((app) => app.id === active) || undefined}
              onClick={(e) => {
                e.preventDefault();
                toggle(e.currentTarget, e.detail === 0);
              }}
            >
              <LayoutGrid />
              <span>更多</span>
              {tools.some((app) => running(app.id) > 0) && (
                <i className="rail-live" aria-label="有任务运行中" />
              )}
            </button>
            <span className="rail-space" />
            <button
              className="rail-action rail-desktop"
              data-tip="命令面板  ·  Ctrl K"
              aria-label="工作区命令面板"
              aria-keyshortcuts="Control+k Meta+k"
              onClick={onOpenPalette}
            >
              <Command />
            </button>
            {showSide && (
              <button
                className="rail-action rail-desktop"
                aria-pressed={notes}
                aria-label={notes ? "收起侧边笔记" : "打开侧边笔记"}
                data-tip="侧边笔记"
                onClick={() => setNotes(!notes)}
              >
                {notes ? <PanelRightClose /> : <NotebookPen />}
                <span>侧记</span>
              </button>
            )}
            {active !== "home" && (
              <button
                className="rail-action rail-desktop"
                data-tip="收起导航栏"
                aria-label="收起导航栏"
                onClick={() => setCollapsed(true)}
              >
                <PanelLeftClose />
                <span>收起</span>
              </button>
            )}
            <button
              className="rail-action rail-desktop"
              data-tip="设置"
              aria-label="工作区选项"
              onClick={onSettings}
            >
              <Settings />
              <span>设置</span>
            </button>
          </nav>
        )}
        <div
          className="ui-popover studio-navigation-surface"
          popover="auto"
          id={id}
          ref={surface}
          role="dialog"
          aria-label="更多工具"
          onToggle={(e) => setOpen(e.newState === "open")}
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            const { key } = event;
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) return;
            const links = Array.from(
              event.currentTarget.querySelectorAll<HTMLElement>(
                "a.launcher-link, button.launcher-link",
              ),
            );
            if (!links.length) return;
            event.preventDefault();
            const current = links.findIndex((link) => link === event.target);
            const next =
              key === "Home"
                ? 0
                : key === "End"
                  ? links.length - 1
                  : key === "ArrowDown"
                    ? (current + 1) % links.length
                    : current <= 0
                      ? links.length - 1
                      : current - 1;
            links[next]?.focus();
          }}
        >
          <div className="launcher-head">
            <Link to="/" onClick={() => close()} aria-label="工作区主页">
              <House size={17} />
              Folio
            </Link>
            <button
              aria-label="打开命令面板"
              title="命令面板"
              onClick={() => action(onOpenPalette)}
            >
              <Command />
            </button>
            {(compact || mobile) && (
              <button
                aria-label="打开全局搜索"
                title="全局搜索"
                onClick={() => action(onOpenSearch)}
              >
                <Search />
              </button>
            )}
            {(compact || mobile) && (
              <button aria-label="工作区选项" title="设置" onClick={() => action(onSettings)}>
                <Settings />
              </button>
            )}
            <button aria-label="收起工作区导航" onClick={() => close(true)}>
              <X />
            </button>
          </div>
          {compact && !separate && !mobile && (
            <button className="launcher-link" onClick={() => action(() => setCollapsed(false))}>
              <PanelLeftOpen size={17} />
              展开导航栏
            </button>
          )}
          <nav aria-label="切换应用" className="launcher-list">
            {compact && LAUNCH_PAD_APPS.map((app) => launch(app))}
            {MORE_TOOL_SECTIONS.filter(({ apps }) => apps.length).map(({ id, title, apps }) => (
              <section className="launcher-group" key={id}>
                <h3>{title}</h3>
                {apps.map((app) => launch(app))}
              </section>
            ))}
          </nav>
        </div>
        <AdaptiveRegion className="workspace-view">{children}</AdaptiveRegion>
        {showSide && notes && (
          <div className="workspace-side">
            <Suspense fallback={<span role="status">正在打开笔记…</span>}>
              <SideNotes key={active} active={active} onClose={() => setNotes(false)} />
            </Suspense>
          </div>
        )}
      </div>
    </WorkspaceNavigationProvider>
  );
}
