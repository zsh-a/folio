import { Button, ActionMenu, AppToolbar, AppTitle, useMediaQuery } from "@folio/react";
import {
  ArrowUpRight,
  Download,
  FileText,
  FileUp,
  PanelRight,
  Play,
  ScrollText,
  SlidersHorizontal,
  Square,
  WandSparkles,
} from "lucide-react";
import type { RefObject } from "react";
import type { MangaState } from "../project/model";
import { isTranslated } from "./mangaPresentation";

interface MangaHeaderProps {
  readonly state: MangaState;
  readonly fileInputRef: RefObject<HTMLInputElement | null>;
  readonly regionsOpen: boolean;
  readonly batchRunning: boolean;
  readonly documentHandoffBusy: boolean;
  readonly exporting: boolean;
  readonly resumableCurrentPage: boolean;
  readonly onOpenRegions: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenDiagnostics: () => void;
  readonly onImportFiles: (files: ReadonlyArray<File>) => void;
  readonly onHandoffDocument: () => void;
  readonly onCancelPage: () => void;
  readonly onCancelQueue: () => void;
  readonly onRunPage: () => void;
  readonly onExportPage: () => void;
}

export function MangaHeader({
  state,
  fileInputRef,
  regionsOpen,
  batchRunning,
  documentHandoffBusy,
  exporting,
  resumableCurrentPage,
  onOpenRegions,
  onOpenSettings,
  onOpenDiagnostics,
  onImportFiles,
  onHandoffDocument,
  onCancelPage,
  onCancelQueue,
  onRunPage,
  onExportPage,
}: MangaHeaderProps) {
  const mobile = useMediaQuery("(width <= 45em)");
  const busy = state.running || batchRunning;
  // Once every step is done, taking the page away is the next action; edits must not demote it.
  const translated = isTranslated(state.stages);
  const exportButton = (
    <Button
      type="button"
      variant={translated ? "primary" : "default"}
      disabled={busy || exporting}
      onClick={onExportPage}
    >
      <Download className="size-4" />
      {exporting ? "正在导出…" : "导出图片"}
    </Button>
  );
  const runButton = (
    <Button type="button" variant={translated ? "default" : "primary"} onClick={onRunPage}>
      <Play className="size-4" />
      {resumableCurrentPage ? "继续当前页" : "翻译当前页"}
    </Button>
  );
  return (
    <AppToolbar className="manga-header">
      <AppTitle icon={<WandSparkles />}>漫画翻译</AppTitle>
      <div className="manga-header-actions">
        <Button
          type="button"
          variant="ghost"
          iconOnly
          className="manga-regions-button"
          onClick={onOpenRegions}
          aria-label="文字列表"
          aria-expanded={regionsOpen}
        >
          <PanelRight className="size-4" />
        </Button>
        {batchRunning ? (
          <Button type="button" onClick={onCancelQueue}>
            <Square className="size-3.5" />
            暂停
          </Button>
        ) : state.running ? (
          <Button type="button" onClick={onCancelPage}>
            <Square className="size-3.5" />
            停止
          </Button>
        ) : (
          // A phone has room for one command: the next one. The other waits in the menu.
          (!mobile || !translated) && runButton
        )}
        {(!mobile || (translated && !busy)) && exportButton}
        <ActionMenu label="更多漫画操作">
          {mobile && !busy && (translated ? runButton : exportButton)}
          <Button type="button" variant="ghost" onClick={onOpenSettings}>
            <SlidersHorizontal className="size-4" />
            翻译设置
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy || documentHandoffBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp className="size-4" />
            导入文件
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy || documentHandoffBusy || state.source.ref === undefined}
            onClick={onHandoffDocument}
            aria-label="在文档识别中打开"
            title={state.source.ref === undefined ? "请先导入原始图片" : "在文档识别中打开"}
          >
            <FileText className="size-4" />
            {documentHandoffBusy ? "正在打开…" : "在文档识别中打开"}
            <ArrowUpRight className="size-3.5" />
          </Button>
          <Button type="button" variant="ghost" onClick={onOpenDiagnostics}>
            <ScrollText className="size-4" />
            运行详情
          </Button>
        </ActionMenu>
        <input
          ref={fileInputRef}
          type="file"
          aria-label="导入漫画图片或压缩包"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf,application/vnd.comicbook+zip,application/zip,application/json,.pdf,.cbz,.zip,.json"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            if (files.length > 0) onImportFiles(files);
            event.currentTarget.value = "";
          }}
        />
      </div>
    </AppToolbar>
  );
}
