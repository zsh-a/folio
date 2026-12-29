import { Kbd, StatusDot, useRunningApps, useRuntime, useNavigation } from "@folio/react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ChevronDown,
  FilePlus2,
  Import,
  PenTool,
  Search,
  LayoutGrid,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Horizon } from "./Horizon";
import { useFileImport } from "../workbench/useFileImport";
import { useStudio } from "../useStudio";
import { recentWorkspaceDocument, type RecentWorkspace } from "./recent-workspaces";
import {
  LAUNCH_PAD_APPS,
  MORE_TOOL_SECTIONS,
  MANIFESTS,
  launchShortcut,
  type RegisteredApp,
} from "./registry";

export function Home({
  active,
  recent,
  onOpenPalette,
  writable,
}: {
  active: boolean;
  onOpenPalette: () => void;
  writable: boolean;
  recent: readonly RecentWorkspace[];
}) {
  const { pick } = useFileImport();
  const root = useRef<HTMLElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const lastFocusTop = useRef<number | null>(null);
  const scroll = useRef(0);
  const { search } = useRuntime();
  const navigation = useNavigation();
  const [revision, refresh] = useState(0);
  useEffect(() => {
    if (active) return search?.subscribe(() => refresh((value) => value + 1));
  }, [active, search]);
  const documents = useMemo(
    () => (active ? (search?.documents() ?? []) : []),
    [active, search, revision],
  );
  useLayoutEffect(() => {
    if (!active || !root.current) return;
    root.current.scrollTop = scroll.current;
    if (lastFocus.current?.isConnected && lastFocusTop.current !== null) {
      root.current.scrollTop +=
        lastFocus.current.getBoundingClientRect().top - lastFocusTop.current;
    }
    if (lastFocus.current?.isConnected) lastFocus.current.focus({ preventScroll: true });
  }, [active]);
  const recentItems = recent.flatMap((entry) => {
    const app = MANIFESTS.find((item) => item.id === entry.appId);
    return app ? [{ entry, app, document: recentWorkspaceDocument(entry, app, documents) }] : [];
  });
  const studioRunning = useStudio((state) => state.runningCount);
  const activity = useRunningApps();
  const runningCount = (id: string) => (id === "studio" ? studioRunning : (activity[id] ?? 0));
  const moreTools = MORE_TOOL_SECTIONS.flatMap((group) => group.apps);
  const moreRunning = moreTools.reduce((count, app) => count + runningCount(app.id), 0);

  function appLink(app: RegisteredApp, auxiliary = false) {
    const running = runningCount(app.id);
    const shortcut = launchShortcut(app.id);
    const title = app.displayTitle ?? app.title;
    return (
      <Link
        key={app.id}
        to={app.path}
        className={auxiliary ? "home-tool-link" : "home-app-card"}
        aria-label={`打开 ${title}`}
        aria-keyshortcuts={shortcut}
        title={shortcut === undefined ? app.title : `${app.title}（${shortcut}）`}
        data-app-id={app.id}
      >
        <span className="home-app-icon" aria-hidden="true">
          <app.icon />
        </span>
        <span className="home-app-copy">
          <span className="home-app-title">{title}</span>
          <span className="home-app-description">{app.description}</span>
          {running > 0 && (
            <span className="home-app-activity" role="status">
              <StatusDot status="running" />
              {running} 项任务运行中
            </span>
          )}
        </span>
        <span className="home-app-access" aria-hidden="true">
          {auxiliary && <ArrowUpRight size={15} />}
          {shortcut !== undefined && <Kbd>{shortcut}</Kbd>}
        </span>
      </Link>
    );
  }

  return (
    <main
      ref={root}
      className="studio-home"
      aria-labelledby="home-title"
      onScroll={(event) => {
        if (active) scroll.current = event.currentTarget.scrollTop;
      }}
      onFocusCapture={(event) => {
        lastFocus.current = event.target;
        lastFocusTop.current = event.target.getBoundingClientRect().top;
      }}
      onClickCapture={(event) => {
        const target = (event.target as HTMLElement).closest<HTMLElement>("a,button,summary");
        if (target) {
          lastFocus.current = target;
          lastFocusTop.current = target.getBoundingClientRect().top;
        }
      }}
    >
      <div className="studio-home-inner">
        <header className="home-heading">
          <h1 id="home-title">Folio</h1>
          <Horizon />
        </header>
        <button
          className="home-search"
          onClick={onOpenPalette}
          aria-label="搜索或执行命令"
          aria-keyshortcuts="Control+k Meta+k"
        >
          <Search size={20} />
          <span>搜索内容或执行命令…</span>
          <Kbd>{/Mac|iPhone|iPad/u.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</Kbd>
        </button>
        <div className="home-actions">
          {writable && (
            <button onClick={() => navigation.navigate("/knowledge?action=new")}>
              <FilePlus2 />
              新建笔记
            </button>
          )}
          <button onClick={() => navigation.navigate("/diagram?action=new")}>
            <PenTool />
            新建画布
          </button>
          {writable && (
            <button onClick={pick}>
              <Import />
              导入文件
            </button>
          )}
        </div>
        {recentItems.length ? (
          <section className="home-recent" aria-labelledby="home-recent-title">
            <h2 id="home-recent-title">继续工作</h2>
            {recentItems.map(({ entry, app, document }) => {
              const title = app.displayTitle ?? app.title;
              const time = new Date(entry.visitedAt);
              return (
                <button
                  key={entry.href}
                  type="button"
                  className="home-recent-link"
                  onClick={() => navigation.navigate(entry.href)}
                  aria-label={`继续 ${document.title}`}
                  title={`${document.title} · ${time.toLocaleString()}`}
                  data-recent-app={entry.appId}
                >
                  <span className="home-app-icon" aria-hidden="true">
                    <app.icon />
                  </span>
                  <span className="home-app-title">{document.title}</span>
                  {document.title !== title && <span className="home-recent-kind">{title}</span>}
                  <time dateTime={time.toISOString()}>
                    {time.toDateString() === new Date().toDateString()
                      ? time.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
                      : time.toLocaleDateString("zh-CN", { month: "short", day: "numeric" })}
                  </time>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </button>
              );
            })}
          </section>
        ) : (
          <nav className="home-workspaces" aria-label="常用应用">
            <h2>常用应用</h2>
            {LAUNCH_PAD_APPS.map((app) => appLink(app))}
          </nav>
        )}
        <details className="home-more-tools">
          <summary>
            <LayoutGrid size={16} aria-hidden="true" />
            <span className="home-more-label">{recentItems.length ? "全部应用" : "更多工具"}</span>

            {moreRunning > 0 && (
              <span className="home-app-activity" role="status">
                <StatusDot status="running" />
                {moreRunning} 项运行中
              </span>
            )}
            <ChevronDown className="home-more-chevron" aria-hidden="true" />
          </summary>
          <div className="home-tool-groups">
            {recentItems.length > 0 && (
              <section>
                <h2>常用应用</h2>
                <div className="home-tool-list">
                  {LAUNCH_PAD_APPS.map((app) => appLink(app, true))}
                </div>
              </section>
            )}
            {MORE_TOOL_SECTIONS.filter((group) => group.apps.length > 0).map((group) => (
              <section key={group.id} aria-labelledby={`home-${group.id}`}>
                <h2 id={`home-${group.id}`}>{group.title}</h2>
                <div className="home-tool-list">{group.apps.map((app) => appLink(app, true))}</div>
              </section>
            ))}
          </div>
        </details>
      </div>
    </main>
  );
}
