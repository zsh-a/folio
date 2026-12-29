import { localStore } from "@folio/browser-storage";
import { ProjectInUseError } from "@folio/runtime-browser/project-lease";
import { currentPwa } from "../pwa/routing";
import { pwaForApp } from "../pwa/apps";
import { syncInstallMetadata } from "../pwa/install";
import type { SearchDocument } from "@folio/core";
import { NavigationBridge } from "./NavigationBridge";
import {
  Toast,
  useNavigation,
  RuntimeActivity,
  RuntimeProvider,
  useRuntimeSession,
  useUpdateParticipant,
  useRunningApps,
} from "@folio/react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Suspense, useEffect, useLayoutEffect, useState } from "react";
import { CommandCenter, CommandProvider } from "../components/CommandCenter";
import { SettingsPanel } from "../components/SettingsPanel";
import { WorkspaceNavigation } from "../components/WorkspaceNavigation";
import { createRuntimeServices, createShellRuntime } from "../runtime";
import { SearchBridge } from "../search-bridge";
import { appIdFromPath, LAUNCH_PAD_APPS, MANIFESTS } from "./registry";
import { Home } from "./Home";
import { WorkspaceErrorBoundary } from "./WorkspaceErrorBoundary";
import { ResearchCaptureBridge } from "../research/CaptureBridge";
import { PLUGINS } from "./registry";
import { PluginHost } from "./PluginHost";
import { useStudio } from "../useStudio";
import { studio } from "../store";
import {
  readRecentWorkspaces,
  rememberWorkspace,
  workspaceTarget,
  RECENT_WORKSPACES_KEY,
} from "./recent-workspaces";

/**
 * OS 式 Shell 根布局（§12：URL 即状态）：
 * - `/` 启动台，其余路由由 `MANIFESTS` 注册表定义（见 `shell/registry.ts`），
 *   浏览器前进/后退天然可用。
 * - Keep-alive：进入过的 App 常驻挂载，切走仅 display:none——
 *   worker 内任务、视频播放、字幕编辑状态全部保留。
 * - Shell 启动时初始化共享 Runtime（scheduler / worker pool / OPFS），
 *   领域计算会话继承 Host 预算；应用激活状态与计算生命周期独立。
 */
export function Shell() {
  return (
    <NavigationBridge>
      <ShellContent />
    </NavigationBridge>
  );
}

const focusedPwa = currentPwa?.boot === "independent";
function canRunFocused(app: (typeof MANIFESTS)[number]) {
  return app.installation.boot === "independent" || app.installation.boot === "reader";
}
const focusedPlugins = MANIFESTS.filter((app) =>
  focusedPwa ? app.id === currentPwa?.key : canRunFocused(app),
).flatMap((app) => app.plugins ?? []);

// A competing writer owns the shared project, not every app in this origin.
async function openShell() {
  if (focusedPwa) return createShellRuntime();
  try {
    return await createRuntimeServices();
  } catch (error) {
    if (!(error instanceof ProjectInUseError)) throw error;
    return createShellRuntime();
  }
}
function ShellContent() {
  const navigation = useNavigation();
  const navigate = useNavigate();
  const location = useRouterState({ select: (s) => s.location });
  const pathname = location.pathname;
  const active = appIdFromPath(pathname);
  const href = `${pathname}${location.searchStr}${location.hash ? `#${location.hash}` : ""}`;
  const [recent, setRecent] = useState(() => {
    try {
      return readRecentWorkspaces(localStore.getItem(RECENT_WORKSPACES_KEY), MANIFESTS);
    } catch {
      return [];
    }
  });
  // Keep one position per app in this tab, independent of the five-entry home history.
  const [targets, setTargets] = useState(recent);
  useEffect(() => {
    if (active === "home" || new URLSearchParams(location.searchStr).has("action")) return;
    const entry = { appId: active, href, visitedAt: Date.now() };
    setRecent((items) => rememberWorkspace(items, entry));
    setTargets((items) => [entry, ...items.filter((item) => item.appId !== active)]);
  }, [active, href, location.searchStr]);
  useEffect(() => {
    try {
      localStore.setItem(RECENT_WORKSPACES_KEY, JSON.stringify(recent));
    } catch {
      // Recent navigation remains available for this session when storage is unavailable.
    }
  }, [recent]);
  const { services, error } = useRuntimeSession(openShell);
  const independent = !services?.metadata;
  useUpdateParticipant({
    blocked: () => (services === null ? "工作台尚未就绪，请稍后更新。" : null),
    save: async () => {},
  });
  const [homeSearch, setHomeSearch] = useState<HTMLDivElement | null>(null);
  const [surface, setSurface] = useState<"commands" | "search" | "settings" | "inline" | null>(
    null,
  );
  useLayoutEffect(() => {
    if (active !== "home" && surface === "inline") setSurface(null);
  }, [active, surface]);
  const openPalette = () => setSurface("commands");
  const openSearch = () => setSurface("search");
  const openSettings = () => setSurface("settings");
  const dismiss = () => setSurface(null);
  useLayoutEffect(() => {
    syncInstallMetadata(currentPwa ?? (active === "home" ? undefined : pwaForApp(active)));
  }, [active]);
  const [visited, setVisited] = useState<ReadonlyArray<string>>(active === "home" ? [] : [active]);

  useEffect(() => {
    if (active !== "home") {
      setVisited((list) => (list.includes(active) ? list : [...list, active]));
    }
  }, [active]);

  // ⌘K 命令面板；Alt+0 主页 / Alt+数字 切 App（⌘+数字被浏览器标签页占用）
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        document.querySelector("dialog[open]:not(.studio-command-center)")
      )
        return;
      const dismissLauncher = () =>
        document
          .querySelector<HTMLElement>(".studio-navigation-surface:popover-open")
          ?.hidePopover();
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        dismissLauncher();
        setSurface((current) => (current === "commands" ? null : "commands"));
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        dismissLauncher();
        setSurface((current) => (current === "search" ? null : "search"));
        return;
      }
      if (event.altKey && event.code === "Digit0") {
        event.preventDefault();
        dismiss();
        void navigate({ to: "/" });
        return;
      }
      if (event.altKey && /^Digit[1-9]$/.test(event.code)) {
        // Index the launch pad, not the full registry: what the pad numbers is
        // what the shortcut opens.
        const app = LAUNCH_PAD_APPS[Number(event.code.slice(5)) - 1];
        if (app !== undefined) {
          event.preventDefault();
          dismiss();
          if (app.id !== active) navigation.navigate(workspaceTarget(app, targets));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, navigation, targets, active]);

  const openSearchDocument = (document: SearchDocument): void => {
    const route = document.route;
    if (route === undefined || route.length === 0) return;
    navigation.navigate(route);
  };

  if (error !== null) return <div role="alert">Runtime 启动失败：{error}</div>;

  if (services === null) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="font-mono text-xs text-faint">正在打开 Folio…</p>
      </div>
    );
  }

  return (
    <RuntimeProvider services={services}>
      <RuntimeUpdateGuard />
      <FileImportFeedback />
      <ResearchCaptureBridge enabled={!independent}>
        <SearchBridge services={services} />
        <PluginHost plugins={independent ? focusedPlugins : PLUGINS} />
        <CommandProvider>
          <WorkspaceNavigation
            active={active}
            targets={targets}
            writable={!independent}
            onOpenPalette={openPalette}
            onOpenSearch={openSearch}
            onSettings={openSettings}
          >
            <div className={active === "home" ? "h-full min-h-0" : "hidden"}>
              <Home
                active={active === "home"}
                recent={recent}
                targets={targets}
                searchSlot={setHomeSearch}
                writable={!independent}
              />
            </div>
            {MANIFESTS.filter((app) => visited.includes(app.id)).map((app) => (
              <div
                key={app.id}
                className={app.id === active ? "relative isolate h-full min-h-0" : "hidden"}
              >
                {independent && !canRunFocused(app) ? (
                  <div
                    className="flex h-full flex-col items-center justify-center gap-4"
                    role="alert"
                  >
                    <p>此应用需要工作区写入权限。请关闭占用工作区的标签页后重新打开。</p>
                    <button
                      className="ui-btn ui-btn-primary"
                      onClick={() => window.location.reload()}
                    >
                      重新打开
                    </button>
                    <button className="ui-btn" onClick={() => void navigate({ to: "/" })}>
                      返回工作区
                    </button>
                  </div>
                ) : (
                  <WorkspaceErrorBoundary title={app.title}>
                    <Suspense
                      fallback={
                        <div className="flex h-full items-center justify-center">
                          <p className="font-mono text-xs text-faint">{app.title} 加载中…</p>
                        </div>
                      }
                    >
                      <RuntimeActivity active={app.id === active}>
                        <app.component />
                      </RuntimeActivity>
                    </Suspense>
                  </WorkspaceErrorBoundary>
                )}
              </div>
            ))}
          </WorkspaceNavigation>
          <CommandCenter
            mode={surface === "settings" ? null : surface}
            homeSearch={active === "home" ? homeSearch : null}
            onType={() => setSurface("inline")}
            active={active}
            recent={recent}
            targets={targets}
            onClose={dismiss}
            onNavigate={openSearchDocument}
            onSettings={openSettings}
          />
          <SettingsPanel
            open={surface === "settings"}
            active={active}
            onClose={dismiss}
            onOpenPalette={openPalette}
            onOpenSearch={openSearch}
          />
        </CommandProvider>
      </ResearchCaptureBridge>
    </RuntimeProvider>
  );
}

function RuntimeUpdateGuard() {
  const running = useRunningApps();
  useUpdateParticipant({
    blocked: () =>
      studio.getSnapshot().runningCount > 0 || Object.values(running).some((count) => count > 0)
        ? "仍有任务运行中，请完成后再更新。"
        : null,
    save: async () => {},
  });
  return null;
}

function FileImportFeedback() {
  const error = useStudio((state) => state.importError);
  return (
    <Toast
      notice={error ? { message: error, tone: "error" } : null}
      onDismiss={() => studio.setImportError(null)}
    />
  );
}
