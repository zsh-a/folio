import { Button, IconButton, Textarea, WorkspaceTrigger } from "@folio/react";
import { currentTxtChapter } from "../content/txtChapters";
import {
  ALargeSmall,
  ChevronDown,
  Columns2,
  NotebookPen,
  ScrollText,
  Bookmark,
  BookOpen,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Search,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { sameLocator, type ReaderBook, type ReaderLocator } from "@folio/reader-core";
import { readerUsesPagedText, type ReaderSettings } from "../state/model";
import { getReaderState, reader } from "../state/store";
import { useReader } from "../state/useReader";
import type { ReaderFullscreenState } from "./useReaderPlatform";
import { ReaderSheet } from "./ReaderSheet";
import { useReaderMobile } from "./useReaderMobile";
import { ReaderSettingsSheet } from "./ReaderSettingsSheet";
import { ReaderNavigationButton, useReadingNavigation } from "../navigation/ReaderNavigation";

export function ReaderToolbar(props: {
  book: ReaderBook;
  libraryControlsRef: (element: HTMLDivElement | null) => void;
  settings: ReaderSettings;
  onShelf: () => void;
  fullscreen: ReaderFullscreenState;
  onFocusReading: () => void;
}) {
  const navigation = useReadingNavigation();
  const mobile = useReaderMobile();
  const sidebarOpen = useReader((state) => state.sidebarOpen);
  const activeSectionId = useReader((state) => state.activeSectionId);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const comic =
    props.settings.books?.[props.book.id]?.comic ??
    (props.book.source.format === "cbz" || props.book.rendition?.layout === "pre-paginated");
  const paged = readerUsesPagedText(props.book, props.settings);
  const changeLayout = () => {
    window.dispatchEvent(new Event("folio-reader-capture-progress"));
    reader.setSettings({ layout: paged ? "scroll" : "paged" });
  };
  const openSettings = () => {
    if (props.settings.layout === "paged")
      window.dispatchEvent(new Event("folio-reader-capture-progress"));
    setSettingsOpen(true);
  };
  const locator = useReader((state) => state.progressByBook[props.book.id]?.locator);
  const bookmarked = useReader((state) => {
    if (locator === undefined) return false;
    return (state.bookmarksByBook[props.book.id] ?? []).some((bookmark) =>
      sameLocator(bookmark.locator, locator),
    );
  });
  const current =
    currentTxtChapter(props.book, activeSectionId) ??
    props.book.sections.find((section) => section.id === activeSectionId) ??
    props.book.sections[0];
  const openBookSearch = () => {
    if (getReaderState().searchScope !== "book") reader.setSearchScope("book");
    reader.setSearchOpen(true);
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>(".reader-search input")?.focus(),
    );
  };
  return (
    <div className="reader-toolbar">
      <div className="reader-toolbar-title">
        <WorkspaceTrigger />
        {mobile ? (
          <button
            type="button"
            className="reader-mobile-book-title"
            aria-label={sidebarOpen ? "收起书库" : "打开书库"}
            aria-expanded={sidebarOpen}
            onClick={() => reader.toggleSidebar()}
          >
            <BookOpen className="reader-icon" />
            <span>
              <strong>{props.book.title}</strong>
            </span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        ) : (
          <>
            <Button
              variant="ghost"
              type="button"
              className="reader-sidebar-toggle"
              onClick={() => reader.toggleSidebar()}
              aria-expanded={sidebarOpen}
              aria-label={sidebarOpen ? "收起书库" : "打开书库"}
              title={sidebarOpen ? "收起书库" : "打开书库"}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="reader-icon" />
              ) : (
                <PanelLeftOpen className="reader-icon" />
              )}
              <span>书库</span>
            </Button>
            <button
              className="reader-title-link"
              onClick={props.onShelf}
              title={"管理书库 · " + props.book.title}
              aria-label="我的书库"
            >
              <strong>{props.book.title}</strong>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
            {current?.label && !current.label.includes(props.book.title) && (
              <button
                type="button"
                title={"目录 · " + current.label}
                className="reader-current-chapter"
                onClick={() => navigation.openPanel("toc")}
              >
                {current.label}
              </button>
            )}
          </>
        )}
      </div>
      <div className="reader-toolbar-actions reader-toolbar-actions-desktop">
        <ReaderNavigationButton book={props.book} />
        <Button
          variant="ghost"
          className="reader-notes-button"
          aria-expanded={(navigation.open || navigation.docked) && navigation.panel === "notes"}
          aria-label="打开本书笔记"
          title="本书笔记"
          onClick={() => navigation.openPanel("notes")}
        >
          {" "}
          <NotebookPen className="reader-icon" />
          <span>笔记</span>
        </Button>
        <IconButton
          type="button"
          label="在当前读物中搜索"
          title="搜索本书"
          onClick={openBookSearch}
        >
          <Search className="reader-icon" />
        </IconButton>
        <IconButton
          type="button"
          className={`reader-bookmark-toggle ${bookmarked ? "is-active" : ""}`}
          onClick={() => {
            window.dispatchEvent(new Event("folio-reader-capture-progress"));
            reader.toggleBookmark();
          }}
          aria-pressed={bookmarked}
          label={bookmarked ? "移除当前位置书签" : "标记当前位置"}
          title={bookmarked ? "移除当前位置书签" : "标记当前位置"}
        >
          <Bookmark className="reader-icon" fill={bookmarked ? "currentColor" : "none"} />
        </IconButton>
        <span className="reader-toolbar-divider" />
        {!comic && props.book.source.format !== "pdf" && (
          <Button
            variant="ghost"
            type="button"
            className="reader-layout-switch"
            onClick={changeLayout}
            aria-label={paged ? "切换到连续滚动" : "切换到分页阅读"}
            title={paged ? "切换到连续滚动" : "切换到分页阅读"}
          >
            {paged ? <ScrollText size={17} /> : <Columns2 size={17} />}
            <span>{paged ? "滚动" : "分页"}</span>
          </Button>
        )}
        {paged && (
          <IconButton
            type="button"
            label="专注阅读"
            title="专注阅读 · 点击正文中央恢复工具栏"
            onClick={props.onFocusReading}
          >
            <BookOpen className="reader-icon" />
          </IconButton>
        )}

        <Button
          variant="ghost"
          type="button"
          className="reader-type-button"
          aria-label="打开阅读设置"
          title="阅读设置"
          aria-expanded={settingsOpen}
          aria-controls="reader-mobile-settings"
          onClick={openSettings}
        >
          <ALargeSmall className="reader-icon" aria-hidden="true" />
          <span>排版</span>
        </Button>
        <IconButton
          type="button"
          className={`reader-fullscreen-toggle ${props.fullscreen.isFullscreen ? "is-active" : ""}`}
          onClick={() => void props.fullscreen.toggle()}
          disabled={!props.fullscreen.supported}
          label={props.fullscreen.isFullscreen ? "退出全屏" : "进入全屏"}
          aria-pressed={props.fullscreen.isFullscreen}
          title={
            props.fullscreen.supported
              ? props.fullscreen.isFullscreen
                ? "退出全屏（Esc）"
                : "进入全屏"
              : "当前浏览器不支持全屏"
          }
        >
          {props.fullscreen.isFullscreen ? (
            <Minimize2 className="reader-icon" />
          ) : (
            <Maximize2 className="reader-icon" />
          )}
        </IconButton>
      </div>
      <div className="reader-mobile-toolbar-actions" aria-label="常用阅读操作">
        <IconButton
          type="button"
          className="reader-mobile-toolbar-button"
          label="在当前读物中搜索"
          title="搜索本书"
          onClick={openBookSearch}
        >
          <Search className="reader-icon" />
        </IconButton>
        <IconButton
          type="button"
          className={`reader-mobile-toolbar-button ${settingsOpen ? "is-active" : ""}`}
          onClick={openSettings}
          aria-expanded={settingsOpen}
          aria-controls="reader-mobile-settings"
          label="打开阅读设置"
          title="打开阅读设置"
        >
          <ALargeSmall className="reader-icon" aria-hidden="true" />
        </IconButton>
      </div>
      <div className="reader-library-actions" ref={props.libraryControlsRef} />
      <ReaderSettingsSheet
        txt={props.book.source.format === "txt"}
        fixedLayout={props.book.source.format === "pdf"}
        comicMode={comic}
        id="reader-mobile-settings"
        open={settingsOpen}
        settings={props.settings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export function AnnotationComposer(props: {
  open: boolean;
  value: string;
  onChange: (value: string) => void;
  anchor: ReaderLocator | null;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <ReaderSheet open={props.open} onClose={props.onCancel} labelId="reader-note-title">
      <form className="reader-annotation-composer reader-note-sheet" onSubmit={props.onSubmit}>
        <div className="reader-annotation-composer-heading">
          <div>
            <strong id="reader-note-title">添加批注</strong>
          </div>
          <IconButton type="button" label="取消添加笔记" onClick={props.onCancel}>
            <X className="reader-icon" />
          </IconButton>
        </div>
        {props.anchor?.textAnchor?.exact && (
          <blockquote>{props.anchor.textAnchor.exact}</blockquote>
        )}
        <Textarea
          onKeyDown={(event) => {
            if (
              !event.nativeEvent.isComposing &&
              (event.metaKey || event.ctrlKey) &&
              event.key === "Enter"
            ) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          placeholder="写下你的想法、疑问或下一步…"
          maxLength={2_000}
          autoFocus
          aria-label="笔记内容"
        />
        <div className="reader-annotation-composer-footer">
          <span>{props.value.length} / 2000</span>
          <kbd className="ui-kbd">
            {/Mac|iPhone|iPad/u.test(navigator.platform) ? "⌘" : "Ctrl"} + Enter
          </kbd>
          <Button variant="primary" type="submit" disabled={!props.value.trim()}>
            保存笔记
          </Button>
        </div>
      </form>
    </ReaderSheet>
  );
}
