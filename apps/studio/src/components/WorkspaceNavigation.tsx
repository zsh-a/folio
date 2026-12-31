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
import { localStore } from "@folio/browser-storage";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Command,
  Bookmark,
  LayoutGrid,
  House,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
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
const COLLAPSED_KEY = "folio:rail-collapsed";
function readCollapsed() {
  try {
    return localStore.getItem(COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}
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
  const [collapsed, setCollapsed] = useState(readCollapsed);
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
  const collapse = (value: boolean) => {
    setCollapsed(value);
    try {
      localStore.setItem(COLLAPSED_KEY, String(value));
    } catch {
      // The choice still holds for this visit.
    }
  };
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
                    {/* The wordmark is outlined so the shell never waits for a display font. */}
                    <svg
                      className="rail-wordmark"
                      width="54"
                      height="27"
                      viewBox="0 0 54 27"
                      aria-hidden="true"
                      fill="currentColor"
                    >
                      <path d="M12.7 9.2 12.6 12.9 12.7 16.5H11.6L11.1 13.6L4.9 13.6V12.2L11.1 12.1L11.6 9.2ZM14.7 2.9H15L16.1 9L15.4 9.1L12.6 4.6L14.3 5.1H4.5V3.7H13ZM6.7 3.7V20.7L8.7 21.5V22H1V21.5L3 20.7V5L1 4.3V3.7ZM22.1 21.2Q22.9 21.2 23.5 20.7Q24.1 20.2 24.5 19.2Q24.8 18.1 24.8 16.5Q24.8 14.6 24.5 13.4Q24.2 12.1 23.5 11.5Q22.9 10.9 22 10.9Q21.1 10.9 20.5 11.3Q19.9 11.8 19.5 12.8Q19.2 13.9 19.2 15.5Q19.2 17.4 19.5 18.6Q19.9 19.9 20.5 20.5Q21.2 21.2 22.1 21.2ZM21.9 22.3Q20.1 22.3 18.7 21.5Q17.3 20.8 16.5 19.4Q15.7 18 15.7 16.1Q15.7 14.3 16.5 12.8Q17.4 11.3 18.8 10.5Q20.2 9.7 22.1 9.7Q24 9.7 25.4 10.5Q26.8 11.3 27.5 12.6Q28.3 14 28.3 15.9Q28.3 17.7 27.5 19.2Q26.7 20.7 25.2 21.5Q23.8 22.3 21.9 22.3ZM33.1 20.8 34.9 21.5V22H28.1V21.5L29.8 20.8V5.9Q29.7 5.6 29.4 5.4Q29.1 5.2 28.7 5Q28.3 4.7 27.8 4.5V4L32.9 2.6H33.3L33.1 5.3ZM37.7 6.7Q36.8 6.7 36.3 6.1Q35.7 5.5 35.7 4.7Q35.7 3.8 36.3 3.2Q36.8 2.7 37.7 2.7Q38.7 2.7 39.2 3.2Q39.8 3.8 39.8 4.7Q39.8 5.5 39.2 6.1Q38.7 6.7 37.7 6.7ZM39.6 9.7 39.5 12.3V20.9L41.2 21.5V22H34.5V21.5L36.2 20.8V12.6Q36 12.4 35.8 12.2Q35.5 12 35.1 11.8Q34.8 11.6 34.4 11.4V10.9L39.2 9.7ZM47.4 21.2Q48.2 21.2 48.8 20.7Q49.4 20.2 49.8 19.2Q50.1 18.1 50.1 16.5Q50.1 14.6 49.8 13.4Q49.4 12.1 48.8 11.5Q48.2 10.9 47.2 10.9Q46.4 10.9 45.8 11.3Q45.2 11.8 44.8 12.8Q44.5 13.9 44.5 15.5Q44.5 17.4 44.8 18.6Q45.2 19.9 45.8 20.5Q46.4 21.2 47.4 21.2ZM47.2 22.3Q45.3 22.3 43.9 21.5Q42.5 20.8 41.8 19.4Q41 18 41 16.1Q41 14.3 41.8 12.8Q42.7 11.3 44.1 10.5Q45.5 9.7 47.4 9.7Q49.3 9.7 50.7 10.5Q52.1 11.3 52.8 12.6Q53.6 14 53.6 15.9Q53.6 17.7 52.8 19.2Q51.9 20.7 50.5 21.5Q49.1 22.3 47.2 22.3Z" />
                    </svg>
                  </Link>
                  <Hint content="收起导航栏">
                    <button type="button" aria-label="收起导航栏" onClick={() => collapse(true)}>
                      <PanelLeftClose />
                    </button>
                  </Hint>
                </div>
                <Hint content="搜索与命令  ·  Ctrl/⌘ K" side="right" disabled={!desk || full}>
                  <button
                    className="rail-action rail-find"
                    aria-label="搜索与命令"
                    aria-keyshortcuts="Control+k Meta+k"
                    onClick={onOpenPalette}
                  >
                    <Search />
                    <span>搜索</span>
                    <kbd>{/Mac/i.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>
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
                      {notes ? <PanelRightClose /> : <PanelRightOpen />}
                      <span>侧边笔记</span>
                    </button>
                  </Hint>
                )}
                {wideRail && collapsed && !reading && (
                  <Hint content="展开导航栏" side="right" disabled={!desk || full}>
                    <button
                      className="rail-action"
                      aria-label="展开导航栏"
                      onClick={() => collapse(false)}
                    >
                      <PanelLeftOpen />
                    </button>
                  </Hint>
                )}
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
