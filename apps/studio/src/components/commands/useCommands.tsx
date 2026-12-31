import { useRuntime, useNavigation } from "@folio/react";
import { workspaceTarget, type RecentWorkspace } from "../../shell/recent-workspaces";
import { useNavigate } from "@tanstack/react-router";
import {
  Command as CommandIcon,
  Eraser,
  FilePlus2,
  House,
  LayoutGrid,
  Trash2,
  Settings,
  SquarePen,
  PenTool,
} from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { LAUNCH_PAD_APPS, MANIFESTS, launchShortcut } from "../../shell/registry";
import { resetLayout } from "../../workbench/layout";
import { useStorageMaintenance } from "../../workbench/useStorageMaintenance";
import { useFileImport } from "../../workbench/useFileImport";
import { studio } from "../../store";
import { useActiveCommands } from "./context";
import { appKeywords } from "./filters";

export interface Command {
  readonly id: string;
  readonly title: string;
  readonly hint?: string | undefined;
  readonly alias?: string;
  /** Matched by search but never shown. */
  readonly keywords?: string;
  readonly group?: string;
  readonly icon: ReactNode;
  readonly run: () => void;
}

export function useCommands(
  active: string,
  onSettings: () => void,
  targets: readonly RecentWorkspace[],
) {
  const services = useRuntime();
  const { pick } = useFileImport();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const contextual = useActiveCommands(active);
  const storageMaintenance = useStorageMaintenance();
  const commands = useMemo<ReadonlyArray<Command>>(
    () => [
      ...(contextual?.actions.flatMap((action) =>
        action.disabled
          ? []
          : [
              {
                id: `${contextual.app}:${action.id}`,
                title: action.label,
                group:
                  MANIFESTS.find((item) => item.id === contextual.app)?.displayTitle ?? "当前应用",
                hint: action.hint,
                icon: <CommandIcon size={16} />,
                run: () =>
                  void Promise.resolve(action.run()).catch((error: unknown) =>
                    contextual.onError(String(error)),
                  ),
              },
            ],
      ) ?? []),
      ...(!contextual && services.metadata
        ? [
            {
              id: "new-note",
              title: "新建笔记",
              group: "常用操作",
              icon: <SquarePen size={16} />,
              run: () => navigation.navigate("/knowledge?action=new"),
            },
          ]
        : []),
      {
        id: "new-canvas",
        title: "新建画布",
        group: "常用操作",
        icon: <PenTool size={16} />,
        run: () => navigation.navigate("/diagram?action=new"),
      },
      {
        id: "settings",
        title: "工作区设置",
        alias: "偏好设置 主题 外观",
        group: "常用操作",
        icon: <Settings size={16} />,
        run: onSettings,
      },
      {
        id: "go-home",
        group: "应用",
        title: "返回主页",
        hint: "Alt+0",
        icon: <House className="size-3.5" />,
        run: () => void navigate({ to: "/" }),
      },
      ...(services.metadata
        ? [
            {
              id: "import",
              group: "常用操作",
              title: "导入文件…",
              hint: "保存到本地工作台",
              icon: <FilePlus2 className="size-3.5" />,
              run: pick,
            },
            {
              id: "cleanup-artifacts",
              title: "清理未使用的本地文件",
              alias: "清理未追踪 Artifact",
              hint: "预览后确认",
              icon: <Trash2 className="size-3.5" />,
              run: storageMaintenance.startCleanup,
            },
            {
              id: "maintenance-retention",
              title: "整理过期缓存与历史",
              hint: "缓存保留 30 天 · 历史保留 90 天",
              icon: <Eraser className="size-3.5" />,
              run: storageMaintenance.startMaintenance,
            },
            {
              id: "clear-console",
              title: "清空控制台",
              icon: <Eraser className="size-3.5" />,
              run: () => studio.clearLogs(),
            },
            {
              id: "reset-layout",
              title: "重置工作台布局",
              hint: "清除布局缓存并刷新",
              icon: <LayoutGrid className="size-3.5" />,
              run: resetLayout,
            },
          ]
        : []),
      // Primary workspaces first, then auxiliary apps. All
      // registered capabilities remain searchable when their home cards are hidden.
      ...[...LAUNCH_PAD_APPS, ...MANIFESTS.filter((app) => !LAUNCH_PAD_APPS.includes(app))].map(
        (app) => {
          const shortcut = launchShortcut(app.id);
          return {
            id: `go-${app.id}`,
            group: "应用",
            title: `打开 ${app.displayTitle ?? app.paletteTitle ?? app.title}`,
            alias: `打开 ${app.paletteTitle ?? app.title}`,
            keywords: appKeywords(app.id),
            ...(shortcut === undefined ? {} : { hint: shortcut }),
            icon: <app.icon className="size-3.5" />,
            run: () => navigation.navigate(workspaceTarget(app, targets)),
          };
        },
      ),
    ],
    [
      contextual,
      targets,
      navigation,
      onSettings,
      services,
      pick,
      navigate,
      storageMaintenance.startCleanup,
      storageMaintenance.startMaintenance,
    ],
  );

  return { commands, storageMaintenance };
}
