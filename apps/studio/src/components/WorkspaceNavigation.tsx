import {
  AdaptiveRegion,
  Hint,
  WorkspaceNavigationProvider,
  Popover,
  PopoverCreateHandle,
  PopoverPopup,
  PopoverTrigger,
  PopoverClose,
  useMediaQuery,
  useRunningApps,
} from "@folio/react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Command,
  Bookmark,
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
const primary = { knowledge: "笔记", reader: "书架", markets: "市场", diagram: "画布" } as const;
const sections = Object.keys(primary).map((id) => LAUNCH_PAD_APPS.find((app) => app.id === id)!);
const tools = MORE_TOOL_SECTIONS.flatMap((group) => group.apps);
// A narrow launcher belongs to the viewport edge, not the last active toolbar.
const bottomEdge = {
  getBoundingClientRect: () => new DOMRect(0, window.innerHeight, window.innerWidth, 0),
};
const separate = currentPwa !== undefined && currentPwa.key !== "workspace";

export function WorkspaceNavigation({
  active,
  targets,
  writable,
  dialogOpen,
  onOpenSearch,
  onOpenPalette,
  onSettings,
  children,
}: {
  active: string;
  targets: readonly RecentWorkspace[];
  writable: boolean;
  dialogOpen: boolean;
  onOpenSearch: () => void;
  onOpenPalette: () => void;
  onSettings: () => void;
  children: ReactNode;
}) {
  const saved = useRouterState({ select: (state) => state.location.hash === "saved" });
  const shelf = useRouterState({ select: (state) => state.location.search.view === "shelf" });
  const mobile = useMediaQuery("(width <= 45em)");
  const wide = useMediaQuery("(width >= 75em)");
  const [notes, setNotes] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [launcher] = useState(() => PopoverCreateHandle());
  const firstLink = useRef<HTMLAnchorElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const activity = useRunningApps();
  const tasks = useStudio((s) => s.runningCount);
  const running = (key: string) => (key === "studio" ? tasks : (activity[key] ?? 0));
  const compact = active !== "home" && (separate || (mobile && active === "reader" && !shelf));
  const wideRail = useMediaQuery("(width >= 1180px)");
  // Reserve the same text column while reading tools are shown or hidden.
  const reading = active === "reader" && !shelf;
  const full = wideRail && !collapsed && !reading;
  const desk = !mobile && !compact;
  const showSide = wide && writable && !separate && (active === "reader" || active === "markets");
  const close = () => launcher.close();
  const action = (fn: () => void) => {
    close();
    fn();
  };
  useLayoutEffect(() => {
    launcher.close();
  }, [active, compact, mobile, full, saved, dialogOpen, launcher]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        !event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.code !== "Backquote" ||
        document.querySelector('[role="dialog"][aria-modal="true"][data-open]')
      )
        return;
      const trigger = compact
        ? Array.from(document.querySelectorAll<HTMLButtonElement>("[data-workspace-trigger]")).find(
            (el) => el.getClientRects().length,
          )
        : more.current;
      if (!trigger) return;
      event.preventDefault();
      if (launcher.isOpen) launcher.close();
      else launcher.open(trigger.id);
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [compact, launcher]);
  const launch = (app: RegisteredApp, inBar = false) => {
    const title = app.displayTitle ?? app.title;
    const shortcut = launchShortcut(app.id);
    const count = running(app.id);
    const to =
      app.id === "reader"
        ? "/reader?view=shelf"
        : app.id === "knowledge"
          ? app.path
          : workspaceTarget(app, targets);
    return (
      <Hint
        key={app.id}
        content={shortcut ? `${title}  ·  ${shortcut}` : title}
        side="right"
        disabled={!desk || full || !inBar}
      >
        <Link
          to={to}
          className={inBar ? "rail-action" : "launcher-link"}
          data-rail-app={app.id}
          aria-label={title}
          aria-current={active === app.id ? "page" : undefined}
          aria-keyshortcuts={shortcut}
          onClick={(event) => {
            if (
              active === app.id &&
              app.id !== "reader" &&
              app.id !== "knowledge" &&
              !event.metaKey &&
              !event.ctrlKey
            )
              event.preventDefault();
            close();
          }}
        >
          <app.icon className="rail-glyph" />
          <span>{inBar ? (primary[app.id as keyof typeof primary] ?? title) : title}</span>
          {count > 0 && <i className="rail-live" aria-label={`${count} 项任务运行中`} />}
        </Link>
      </Hint>
    );
  };
  return (
    <WorkspaceNavigationProvider value={compact ? launcher : null}>
      <div
        className="studio-shell-frame"
        data-app={active}
        data-compact={compact || undefined}
        data-expanded={(desk && full) || undefined}
      >
        {!compact && (
          <nav className="workspace-rail" aria-label="工作区导航">
            {desk && (
              <>
                <div className="rail-head">
                  <Link
                    to="/"
                    className="rail-brand"
                    activeOptions={{ exact: true, includeHash: true }}
                    aria-label="返回工作区主页"
                  >
                    <svg
                      width="26"
                      height="28"
                      viewBox="0 0 26 28"
                      aria-hidden="true"
                      fill="currentColor"
                    >
                      <path d="M3 5.8C3 4.8 3.6 4.1 4.6 3.9L22 .9V6L8.1 8.4V25L3 26Z" />
                      <path opacity=".75" d="M10.5 11.1 23 9v5.2l-7.6 1.3v6.9l-4.9 1Z" />
                    </svg>
                    <strong>Folio</strong>
                  </Link>
                  <Hint content="收起导航栏">
                    <button
                      type="button"
                      aria-label="收起导航栏"
                      onClick={() => setCollapsed(true)}
                    >
                      <PanelLeftClose />
                    </button>
                  </Hint>
                </div>
                <Hint content="搜索" side="right" disabled={!desk || full}>
                  <button
                    className="rail-action rail-find"
                    aria-label="打开全局搜索"
                    onClick={onOpenSearch}
                  >
                    <Search />
                    <span>搜索</span>
                    <kbd>{/Mac/i.test(navigator.platform) ? "⌘" : "Ctrl"} ⇧ F</kbd>
                  </button>
                </Hint>
              </>
            )}
            <Hint content="首页" side="right" disabled={!desk || full}>
              <Link
                className="rail-action"
                to="/"
                activeOptions={{ exact: true, includeHash: true }}
                aria-label="首页"
                aria-keyshortcuts="Alt+0"
                aria-current={active === "home" && !saved ? "page" : undefined}
              >
                <House />
                <span>首页</span>
              </Link>
            </Hint>
            {desk && (
              <>
                <Hint content="已固定" side="right" disabled={!desk || full}>
                  <Link
                    className="rail-action"
                    to="/"
                    hash="saved"
                    activeOptions={{ exact: true, includeHash: true }}
                    aria-label="已固定"
                    aria-current={active === "home" && saved ? "page" : undefined}
                  >
                    <Bookmark />
                    <span>已固定</span>
                  </Link>
                </Hint>
                <span className="rail-group">工作空间</span>
              </>
            )}
            {sections.filter((app) => desk || app.id !== "diagram").map((app) => launch(app, true))}
            <Hint content="工具箱  ·  Alt+`" side="right" disabled={!desk || full}>
              <PopoverTrigger
                className="rail-action rail-more"
                handle={launcher}
                ref={more}
                aria-label="展开工作区导航"
                data-selected={
                  tools.some((app) => app.id === active) ||
                  (!desk && active === "diagram") ||
                  undefined
                }
              >
                <LayoutGrid />
                <span>{desk ? "工具箱" : "更多"}</span>
                {tools.some((app) => running(app.id) > 0) && (
                  <i className="rail-live" aria-label="有任务运行中" />
                )}
              </PopoverTrigger>
            </Hint>
            {desk && (
              <>
                <span className="rail-space" />
                {showSide && (
                  <Hint content="侧边笔记" side="right" disabled={!desk || full}>
                    <button
                      className="rail-action"
                      aria-pressed={notes}
                      aria-label={notes ? "收起侧边笔记" : "打开侧边笔记"}
                      onClick={() => setNotes(!notes)}
                    >
                      {notes ? <PanelRightClose /> : <NotebookPen />}
                      <span>侧边笔记</span>
                    </button>
                  </Hint>
                )}
                {wideRail && collapsed && !reading && (
                  <Hint content="展开导航栏" side="right" disabled={!desk || full}>
                    <button
                      className="rail-action"
                      aria-label="展开导航栏"
                      onClick={() => setCollapsed(false)}
                    >
                      <PanelLeftOpen />
                    </button>
                  </Hint>
                )}
                <Hint content="命令面板" side="right" disabled={!desk || full}>
                  <button
                    className="rail-action"
                    aria-label="工作区命令面板"
                    aria-keyshortcuts="Control+k Meta+k"
                    onClick={onOpenPalette}
                  >
                    <Command />
                    <span>命令面板</span>
                    <kbd>{/Mac/i.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>
                  </button>
                </Hint>
                <Hint content="设置" side="right" disabled={!desk || full}>
                  <button className="rail-action" aria-label="工作区选项" onClick={onSettings}>
                    <Settings />
                    <span>设置</span>
                  </button>
                </Hint>
              </>
            )}
          </nav>
        )}
        <Popover handle={launcher} modal={mobile}>
          <PopoverPopup
            className="ui-popover studio-navigation-surface"
            aria-label="更多工具"
            side={mobile ? "top" : "right"}
            align={mobile ? "center" : "start"}
            sideOffset={mobile ? 0 : 8}
            initialFocus={firstLink}
            positionerProps={{ positionMethod: "fixed", collisionPadding: mobile ? 0 : 8 }}
            anchor={mobile ? bottomEdge : undefined}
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
              <Link ref={firstLink} to="/" onClick={() => close()} aria-label="工作区主页">
                <House size={17} />
                Folio
              </Link>
              <Hint content="命令面板">
                <button aria-label="打开命令面板" onClick={() => action(onOpenPalette)}>
                  <Command />
                </button>
              </Hint>
              {(compact || mobile) && (
                <Hint content="全局搜索">
                  <button aria-label="打开全局搜索" onClick={() => action(onOpenSearch)}>
                    <Search />
                  </button>
                </Hint>
              )}
              {(compact || mobile) && (
                <Hint content="设置">
                  <button aria-label="工作区选项" onClick={() => action(onSettings)}>
                    <Settings />
                  </button>
                </Hint>
              )}
              <PopoverClose aria-label="收起工作区导航">
                <X />
              </PopoverClose>
            </div>
            <nav aria-label="切换应用" className="launcher-list">
              {compact
                ? sections.map((app) => launch(app))
                : mobile && launch(sections.find((app) => app.id === "diagram")!)}
              {mobile && (
                <Link
                  className="launcher-link"
                  to="/"
                  hash="saved"
                  activeOptions={{ exact: true, includeHash: true }}
                  onClick={() => close()}
                >
                  <Bookmark />
                  <span>已固定</span>
                </Link>
              )}
              {MORE_TOOL_SECTIONS.filter(({ apps }) => apps.length).map(({ id, title, apps }) => (
                <section className="launcher-group" key={id}>
                  <h3>{title}</h3>
                  {apps.map((app) => launch(app))}
                </section>
              ))}
            </nav>
          </PopoverPopup>
        </Popover>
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
