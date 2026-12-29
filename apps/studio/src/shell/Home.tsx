import { Button, Kbd, StatusDot, useRunningApps, useRuntime, useNavigation } from "@folio/react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ChevronDown,
  FilePlus2,
  Import,
  PenTool,
  History,
  LayoutGrid,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppGlyph } from "./AppGlyph";
import { Horizon } from "./Horizon";
import { useFileImport } from "../workbench/useFileImport";
import { useStudio } from "../useStudio";
import {
  recentWorkspaceDocument,
  workspaceTarget,
  type RecentWorkspace,
} from "./recent-workspaces";
import {
  LAUNCH_PAD_APPS,
  MORE_TOOL_SECTIONS,
  MANIFESTS,
  launchShortcut,
  type RegisteredApp,
} from "./registry";

const summaries: Record<string, string> = {
  markets: "行情与宏观研究",
  reader: "电子书与文档",
  knowledge: "笔记与双向链接",
  diagram: "画布与流程图",
};

export function Home({
  active,
  recent,
  targets,
  searchSlot,
  writable,
}: {
  active: boolean;
  searchSlot: (node: HTMLDivElement | null) => void;
  writable: boolean;
  recent: readonly RecentWorkspace[];
  targets: readonly RecentWorkspace[];
}) {
  const today = new Date();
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
    // A plain launcher route is already available in the row above.
    if (!app || (entry.href === app.path && LAUNCH_PAD_APPS.includes(app))) return [];
    return [{ entry, app, document: recentWorkspaceDocument(entry, app, documents) }];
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
        to={workspaceTarget(app, targets)}
        className={auxiliary ? "home-tool-link" : "home-app-card"}
        aria-label={`打开 ${title}`}
        aria-keyshortcuts={shortcut}
        title={shortcut === undefined ? app.title : `${app.title}（${shortcut}）`}
        data-app-id={app.id}
      >
        <span className="home-app-icon" aria-hidden="true">
          {auxiliary ? <app.icon /> : <AppGlyph app={app} />}
        </span>
        <span className="home-app-copy">
          <span className="home-app-title">{title}</span>
          {!auxiliary && (
            <span className="home-app-description">{summaries[app.id] ?? app.description}</span>
          )}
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
          <div className="home-signature">
            <h1 id="home-title">Folio</h1>
            <time dateTime={today.toLocaleDateString("sv-SE")}>
              {today.toLocaleDateString("zh-CN", { month: "long", day: "numeric" })}{" "}
              {today.toLocaleDateString("zh-CN", { weekday: "long" })}
            </time>
          </div>
          <Horizon />
        </header>
        <div className="home-search" ref={searchSlot} />
        <div className="home-desk">
          <div className="home-launcher">
            <nav className="home-workspaces" aria-label="常用应用">
              <h2>常用应用</h2>
              <div className="home-apps">{LAUNCH_PAD_APPS.map((app) => appLink(app))}</div>
            </nav>
            <details
              className="home-more-tools"
              onToggle={(event) => {
                if (event.currentTarget.open)
                  event.currentTarget.scrollIntoView({ block: "nearest" });
              }}
            >
              <summary>
                <LayoutGrid size={16} aria-hidden="true" />
                <span className="home-more-label">更多工具</span>

                {moreRunning > 0 && (
                  <span className="home-app-activity" role="status">
                    <StatusDot status="running" />
                    {moreRunning} 项运行中
                  </span>
                )}
                <ChevronDown className="home-more-chevron" aria-hidden="true" />
              </summary>
              <div className="home-tool-groups">
                {MORE_TOOL_SECTIONS.filter((group) => group.apps.length > 0).map((group) => (
                  <section key={group.id} aria-labelledby={`home-${group.id}`}>
                    <h2 id={`home-${group.id}`}>{group.title}</h2>
                    <div className="home-tool-list">
                      {group.apps.map((app) => appLink(app, true))}
                    </div>
                  </section>
                ))}
              </div>
            </details>
          </div>
          <div className="home-activity">
            <section className="home-actions">
              <h2>快速操作</h2>
              {writable && (
                <Button
                  variant="ghost"
                  onClick={() => navigation.navigate("/knowledge?action=new")}
                >
                  <FilePlus2 />
                  新建笔记
                  <ArrowUpRight aria-hidden size={16} />
                </Button>
              )}
              <Button variant="ghost" onClick={() => navigation.navigate("/diagram?action=new")}>
                <PenTool />
                新建画布
                <ArrowUpRight aria-hidden size={16} />
              </Button>
              {writable && (
                <Button variant="ghost" onClick={pick}>
                  <Import />
                  导入文件
                  <ArrowUpRight aria-hidden size={16} />
                </Button>
              )}
            </section>
            {recentItems.length > 0 && (
              <section className="home-recent" aria-labelledby="home-recent-title">
                <h2 id="home-recent-title">
                  <History size={15} />
                  继续工作
                </h2>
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
                      {document.title !== title && (
                        <span className="home-recent-kind">{title}</span>
                      )}
                      <time dateTime={time.toISOString()}>
                        {time.toDateString() === today.toDateString()
                          ? time.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
                          : time.toLocaleDateString("zh-CN", { month: "short", day: "numeric" })}
                      </time>
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </button>
                  );
                })}
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
