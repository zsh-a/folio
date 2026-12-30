import { Button, IconButton, useAdaptiveLayout } from "@folio/react";
import { NavigationContent } from "./NavigationContent";
import { currentTxtChapter } from "../content/txtChapters";
import {
  ChevronLeft,
  ChevronRight,
  List,
  Maximize2,
  Minimize2,
  Columns2,
  ScrollText,
  ALargeSmall,
} from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { ReaderAnnotation, ReaderBook } from "@folio/reader-core";

import { getReaderState, reader } from "../state/store";
import { useReader } from "../state/useReader";
import { ReaderSheet } from "../workbench/ReaderSheet";
import { ReaderHistoryBar } from "./ReaderHistoryBar";
import { currentReaderTocItem } from "./navigation";
import { tocAncestors, tocBranches, visibleTocRows } from "./tocTree";
import { PdfMobileProgress } from "./PdfMobileProgress";
import { ReaderProgressScrubber } from "./ReaderProgressScrubber";
import { useReaderMobile } from "../workbench/useReaderMobile";
import { ReaderSearchBar } from "./ReaderSearchBar";
import { ReaderJumpBack } from "./ReaderJumpBack";

export type NavigationPanel = "clips" | "toc" | "pages" | "bookmarks" | "notes";
interface ReadingTools {
  onAnnotate: () => void;
  fullscreen: import("../workbench/useReaderPlatform").ReaderFullscreenState;
}
export interface NavigationState extends ReadingTools {
  settingsOpen: boolean;
  setSettingsOpen: (value: boolean) => void;
  excerpt: readonly ReaderAnnotation[] | null;
  setExcerpt: (value: readonly ReaderAnnotation[] | null) => void;
  panel: NavigationPanel;
  setPanel: (panel: NavigationPanel) => void;
  open: boolean;
  docked: boolean;
  openPanel: (panel: NavigationPanel) => void;
  floatPanel: () => void;
  close: () => void;
  query: string;
  setQuery: (value: string) => void;
  collapsed: ReadonlySet<string>;
  setCollapsed: (ids: ReadonlySet<string>) => void;
}
const NavigationContext = createContext<NavigationState | null>(null);
export function useReadingNavigation(): NavigationState {
  const state = useContext(NavigationContext);
  if (!state) throw new Error("Reader navigation requires ReaderNavigationProvider");
  return state;
}

function initialCollapsed(book: ReaderBook): ReadonlySet<string> {
  const items = book.toc ?? [];
  const current = currentReaderTocItem(
    book,
    visibleTocRows(items, new Set()).map((row) => row.item),
    getReaderState().activeSectionId,
  );
  const next = new Set(tocBranches(items));
  if (current) for (const id of tocAncestors(items, current.id)) next.delete(id);
  return next;
}

export function ReaderNavigationProvider(
  props: ReadingTools & { book: ReaderBook; children: ReactNode },
) {
  const defaultPanel =
    props.book.source.format === "pdf" && !props.book.toc?.length ? "pages" : "toc";
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [excerpt, setExcerpt] = useState<readonly ReaderAnnotation[] | null>(null);
  const [panel, setPanel] = useState<NavigationPanel>(defaultPanel);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() =>
    initialCollapsed(props.book),
  );
  const pinned = useReader((state) => state.settings.tocPinned ?? false);
  const allowDocking = useAdaptiveLayout() === "expanded";
  useEffect(() => {
    setExcerpt(null);
    setPanel(defaultPanel);
    setOpen(false);
    setQuery("");
    setCollapsed(initialCollapsed(props.book));
  }, [props.book.id, props.book.toc, defaultPanel]);
  useEffect(() => {
    if (pinned && allowDocking) setOpen(false);
  }, [pinned, allowDocking]);
  const state: NavigationState = {
    excerpt,
    setExcerpt,
    settingsOpen,
    setSettingsOpen,
    onAnnotate: props.onAnnotate,
    fullscreen: props.fullscreen,
    panel,
    setPanel,
    open,
    docked: pinned && allowDocking,
    query,
    setQuery,
    collapsed,
    setCollapsed,
    openPanel: (next) => {
      setPanel(
        next === "toc" && props.book.source.format === "pdf" && !props.book.toc?.length
          ? "pages"
          : next,
      );
      if (next === "toc") {
        const current = currentReaderTocItem(
          props.book,
          visibleTocRows(props.book.toc ?? [], new Set()).map((row) => row.item),
          getReaderState().activeSectionId,
        );
        if (current)
          setCollapsed((previous) => {
            const expanded = new Set(previous);
            for (const id of tocAncestors(props.book.toc ?? [], current.id)) expanded.delete(id);
            return expanded;
          });
      }
      if (pinned && allowDocking) {
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>(
              next === "toc"
                ? '.reader-chapter-rail [aria-label="筛选章节"]'
                : '.reader-chapter-rail [role="tab"][aria-selected="true"]',
            )
            ?.focus(),
        );
      } else {
        if (getReaderState().sidebarOpen) reader.toggleSidebar();
        setOpen(true);
      }
    },
    close: () => setOpen(false),
    floatPanel: () => setOpen(true),
  };
  return (
    <NavigationContext.Provider value={state}>
      {props.children}
      <ReaderSheet
        open={open}
        onClose={state.close}
        labelId="reader-mobile-navigation-title"
        className="reader-navigation-layer"
        fallbackFocus={() => document.querySelector<HTMLElement>('[aria-label="打开阅读目录"]')}
      >
        <NavigationContent navigation={state} book={props.book} pinned={false} />
      </ReaderSheet>
    </NavigationContext.Provider>
  );
}

export function FullscreenButton() {
  const { fullscreen } = useReadingNavigation();
  const name = fullscreen.isFullscreen ? "退出全屏" : "进入全屏";
  return (
    <IconButton
      className="reader-fullscreen-toggle"
      label={name}
      title={fullscreen.supported ? name : "当前浏览器不支持全屏"}
      aria-pressed={fullscreen.isFullscreen}
      disabled={!fullscreen.supported}
      onClick={() => void fullscreen.toggle()}
    >
      {fullscreen.isFullscreen ? (
        <Minimize2 className="reader-icon" />
      ) : (
        <Maximize2 className="reader-icon" />
      )}
    </IconButton>
  );
}

export function ReadingTypeButton({ iconOnly = false }: { iconOnly?: boolean }) {
  const { settingsOpen, setSettingsOpen } = useReadingNavigation();
  return (
    <Button
      variant="ghost"
      iconOnly={iconOnly}
      className="reader-type-button"
      aria-label="打开阅读设置"
      title="阅读设置 (S)"
      aria-expanded={settingsOpen}
      aria-controls="reader-mobile-settings"
      onClick={() => {
        window.dispatchEvent(new Event("folio-reader-capture-progress"));
        setSettingsOpen(true);
      }}
    >
      <ALargeSmall className="reader-icon" aria-hidden="true" />
      {!iconOnly && <span>排版</span>}
    </Button>
  );
}

export function ReaderNavigationButton() {
  const navigation = useReadingNavigation();
  return (
    <Button
      variant="ghost"
      className="reader-index-button reader-mobile-nav-toc"
      aria-label="打开阅读目录"
      title="目录 (T)"
      aria-expanded={(navigation.open || navigation.docked) && navigation.panel !== "notes"}
      aria-controls={
        navigation.docked ? "reader-pinned-navigation" : "reader-mobile-navigation-sheet"
      }
      onClick={() => navigation.openPanel("toc")}
    >
      <List className="reader-icon" />
      <span>目录</span>
    </Button>
  );
}

export function MobileReadingBar(props: {
  book: ReaderBook;
  pagination?: {
    columns?: number;
    physicalPages?: number;
    scopeLabel?: string;
    progressOnly?: boolean;
    page: number;
    pages: number;
    canPrevious: boolean;
    canNext: boolean;
    turn: (delta: number) => void;
  };
}) {
  const activeSectionId = useReader((state) => state.activeSectionId);
  const query = useReader((state) => state.query);
  const mobile = useReaderMobile();
  const navigation = useReadingNavigation();
  const pdf = mobile && props.book.source.format === "pdf" && !query.trim();
  const activeIndex = Math.max(
    0,
    props.book.sections.findIndex((section) => section.id === activeSectionId),
  );
  const chapter = currentTxtChapter(props.book, activeSectionId);
  const navigationIndex = chapter ? props.book.toc!.indexOf(chapter) : activeIndex;
  const navigationCount = chapter ? props.book.toc!.length : props.book.sections.length;
  const unit =
    props.book.source.format === "pdf"
      ? "页"
      : chapter || props.book.source.format !== "txt"
        ? "章"
        : "段";
  const openAdjacent = (delta: number) => {
    if (chapter && props.book.toc) {
      const adjacent = props.book.toc[props.book.toc.indexOf(chapter) + delta];
      if (adjacent?.sectionId) reader.openBook(props.book.id, adjacent.sectionId, false);
      return;
    }
    const target = props.book.sections[activeIndex + delta];
    if (target !== undefined) reader.openBook(props.book.id, target.id, false);
  };
  const position = props.pagination?.progressOnly
    ? "全书"
    : props.pagination
      ? props.pagination.columns === 2
        ? `${props.pagination.page * 2 + 1}–${Math.min(props.pagination.physicalPages ?? 1, props.pagination.page * 2 + 2)} / ${props.pagination.physicalPages} 页`
        : `${props.pagination.page + 1} / ${props.pagination.pages} 页`
      : `${navigationIndex + 1} / ${navigationCount} ${unit}`;
  const stepUnit = props.pagination ? "页" : unit;
  return (
    <>
      <nav
        data-pdf={
          (mobile && props.book.source.format === "pdf" && props.book.sections.length > 1) ||
          undefined
        }
        data-single={(!props.pagination && navigationCount === 1) || undefined}
        className={`reader-mobile-nav ${pdf ? "is-pdf" : mobile && query.trim() ? "is-search" : ""}`}
        aria-label={mobile && query.trim() ? "搜索结果导航" : "阅读导航"}
      >
        {mobile && query.trim() ? (
          <ReaderSearchBar />
        ) : (
          <>
            {!mobile ? (
              <div className="reader-navigation-start">
                <ReaderNavigationButton />
                <Button
                  variant="ghost"
                  className="reader-notes-button"
                  aria-expanded={
                    (navigation.open || navigation.docked) && navigation.panel === "notes"
                  }
                  aria-label="打开本书笔记"
                  title="本书笔记"
                  onClick={() => navigation.openPanel("notes")}
                >
                  笔记
                </Button>
              </div>
            ) : (
              <button
                type="button"
                className="reader-mobile-nav-toc"
                aria-label="目录"
                onClick={() => navigation.openPanel("toc")}
                aria-expanded={navigation.open || navigation.docked}
                aria-controls={
                  navigation.docked ? "reader-pinned-navigation" : "reader-mobile-navigation-sheet"
                }
              >
                <List className="reader-icon" />
                {!pdf && <span>目录</span>}
              </button>
            )}
            <button
              type="button"
              className="reader-mobile-nav-step"
              onClick={() => (props.pagination ? props.pagination.turn(-1) : openAdjacent(-1))}
              disabled={props.pagination ? !props.pagination.canPrevious : navigationIndex <= 0}
              aria-label={`上一${stepUnit}`}
              title={`上一${stepUnit}`}
            >
              <ChevronLeft className="reader-icon" />
              {mobile && !pdf && <span>上{stepUnit}</span>}
            </button>
            <div className="reader-mobile-nav-current">
              {pdf ? (
                <PdfMobileProgress
                  key={props.book.id}
                  book={props.book}
                  current={activeIndex + 1}
                  expanded={navigation.open && navigation.panel === "pages"}
                  onOpen={() => navigation.openPanel("pages")}
                />
              ) : (
                <ReaderProgressScrubber
                  book={props.book}
                  {...(mobile ? { detail: position } : {})}
                />
              )}
              {!mobile && <span className="reader-mobile-nav-current-meta">{position}</span>}
            </div>
            <button
              type="button"
              className="reader-mobile-nav-step"
              onClick={() => (props.pagination ? props.pagination.turn(1) : openAdjacent(1))}
              disabled={
                props.pagination
                  ? !props.pagination.canNext
                  : navigationIndex >= navigationCount - 1
              }
              aria-label={`下一${stepUnit}`}
              title={`下一${stepUnit}`}
            >
              <ChevronRight className="reader-icon" />
              {mobile && !pdf && <span>下{stepUnit}</span>}
            </button>
            {mobile && <ReadingTypeButton iconOnly={pdf} />}
            {!mobile && (
              <div className="reader-navigation-end">
                <ReaderHistoryBar />
                {props.book.source.format !== "pdf" && (
                  <Button
                    variant="ghost"
                    className="reader-layout-switch"
                    aria-label={props.pagination ? "切换到连续滚动" : "切换到分页阅读"}
                    title={props.pagination ? "切换到连续滚动" : "切换到分页阅读"}
                    onClick={() => {
                      window.dispatchEvent(new Event("folio-reader-capture-progress"));
                      reader.setSettings({ layout: props.pagination ? "scroll" : "paged" });
                    }}
                  >
                    {props.pagination ? (
                      <ScrollText className="reader-icon" />
                    ) : (
                      <Columns2 className="reader-icon" />
                    )}
                    <span>{props.pagination ? "滚动" : "分页"}</span>
                  </Button>
                )}
                <ReadingTypeButton />
                <FullscreenButton />
              </div>
            )}
          </>
        )}
        {mobile && <ReaderJumpBack />}
      </nav>
    </>
  );
}

export function ChapterRail(props: { book: ReaderBook }) {
  const navigation = useReadingNavigation();
  const width = useReader((state) => state.settings.navigationWidth ?? 304);
  const [resizing, setResizing] = useState(false);
  const start = useRef({ x: 0, width, value: width });
  return (
    <aside className={`reader-chapter-rail ${resizing ? "is-resizing" : ""}`} aria-label="章节目录">
      <div
        className="reader-navigation-resize"
        role="separator"
        aria-label="调整阅读侧栏宽度"
        aria-orientation="vertical"
        aria-valuemin={260}
        aria-valuemax={380}
        aria-valuenow={width}
        tabIndex={0}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = { x: event.clientX, width, value: width };
          setResizing(true);
        }}
        onPointerMove={(event) => {
          if (!resizing) return;
          const next = Math.round(
            Math.max(260, Math.min(380, start.current.width + start.current.x - event.clientX)),
          );
          start.current.value = next;
          event.currentTarget
            .closest<HTMLElement>(".reader-workspace")
            ?.style.setProperty("--reader-navigation-width", `${next}px`);
        }}
        onPointerUp={() => {
          if (resizing) reader.setSettings({ navigationWidth: start.current.value });
          setResizing(false);
        }}
        onPointerCancel={(event) => {
          event.currentTarget
            .closest<HTMLElement>(".reader-workspace")
            ?.style.setProperty("--reader-navigation-width", `${width}px`);
          reader.setSettings({ navigationWidth: width });
          setResizing(false);
        }}
        onKeyDown={(event) => {
          const next =
            event.key === "ArrowLeft"
              ? width + 16
              : event.key === "ArrowRight"
                ? width - 16
                : event.key === "Home"
                  ? 260
                  : event.key === "End"
                    ? 380
                    : null;
          if (next !== null) {
            event.preventDefault();
            reader.setSettings({ navigationWidth: Math.max(260, Math.min(380, next)) });
          }
        }}
      />
      <NavigationContent navigation={navigation} book={props.book} pinned />
    </aside>
  );
}
