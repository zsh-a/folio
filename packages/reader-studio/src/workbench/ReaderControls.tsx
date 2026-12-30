import { Button, IconButton, Textarea, WorkspaceTrigger } from "@folio/react";
import { setPdfMode } from "../reading/pdfPreferences";
import { currentTxtChapter } from "../content/txtChapters";
import {
  FileScan,
  NotebookPen,
  ChevronDown,
  Scan,
  Bookmark,
  BookOpen,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Search,
} from "lucide-react";
import { type CSSProperties, type FormEvent } from "react";
import { sameLocator, type ReaderBook, type ReaderLocator } from "@folio/reader-core";
import { readerUsesComic, type ReaderSettings } from "../state/model";
import { getReaderState, reader } from "../state/store";
import { useReader } from "../state/useReader";

import { ReaderSheet } from "./ReaderSheet";
import { useReaderMobile } from "./useReaderMobile";
import { ReaderSettingsSheet } from "./ReaderSettingsSheet";
import {
  ReaderNavigationButton,
  ReadingTypeButton,
  FullscreenButton,
  useReadingNavigation,
} from "../navigation/ReaderNavigation";

export function ReaderToolbar(props: {
  book: ReaderBook;
  libraryControlsRef: (element: HTMLDivElement | null) => void;
  settings: ReaderSettings;
  onShelf: () => void;
  onFocusReading: () => void;
}) {
  const navigation = useReadingNavigation();
  const mobile = useReaderMobile();
  const sidebarOpen = useReader((state) => state.sidebarOpen);
  const activeSectionId = useReader((state) => state.activeSectionId);
  const searching = useReader((state) => Boolean(state.query.trim()));
  const comic = readerUsesComic(props.book, props.settings);
  const original = !comic &&
    props.book.source.format === "pdf" &&
    props.settings.books?.[props.book.id]?.pdfMode === "flow" && (
      <IconButton
        type="button"
        className={mobile ? "reader-mobile-toolbar-button" : ""}
        label="查看 PDF 原页"
        title="查看 PDF 原页"
        onClick={() => setPdfMode("original")}
      >
        <FileScan className="reader-icon" />
      </IconButton>
    );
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
    <div className="reader-toolbar ui-app-toolbar">
      <div className="reader-toolbar-title ui-location">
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
      <div className="reader-toolbar-actions reader-toolbar-actions-desktop ui-header-actions">
        {/* Keep the T shortcut available when mobile search replaces the footer. */}
        {(comic || mobile) && <ReaderNavigationButton />}
        {!mobile && original}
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
        {comic && !mobile && <ReadingTypeButton iconOnly />}
        {comic ? (
          <FullscreenButton />
        ) : (
          <IconButton
            label="专注阅读"
            aria-keyshortcuts="F"
            title="专注阅读 (F)"
            onClick={props.onFocusReading}
          >
            <Scan className="reader-icon" />
          </IconButton>
        )}
      </div>
      <div className="reader-mobile-toolbar-actions ui-header-actions" aria-label="常用阅读操作">
        {mobile && original}
        <IconButton
          type="button"
          className="reader-mobile-toolbar-button"
          label="在当前读物中搜索"
          title="搜索本书"
          onClick={openBookSearch}
        >
          <Search className="reader-icon" />
        </IconButton>
        {mobile &&
          (comic || searching ? (
            <ReadingTypeButton iconOnly />
          ) : (
            <IconButton
              className="reader-mobile-toolbar-button"
              label="打开本书笔记"
              title="本书笔记"
              onClick={() => navigation.openPanel("notes")}
            >
              <NotebookPen className="reader-icon" />
            </IconButton>
          ))}
      </div>
      <div className="reader-library-actions" ref={props.libraryControlsRef} />
      <ReaderSettingsSheet
        txt={props.book.source.format === "txt"}
        fixedLayout={props.book.source.format === "pdf"}
        comicMode={comic}
        id="reader-mobile-settings"
        open={navigation.settingsOpen}
        settings={props.settings}
        onClose={() => navigation.setSettingsOpen(false)}
      />
    </div>
  );
}

export function AnnotationComposer(props: {
  open: boolean;
  value: string;
  onChange: (value: string) => void;
  anchor: ReaderLocator | null;
  point: DOMRect | null;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <ReaderSheet open={props.open} onClose={props.onCancel} labelId="reader-note-title">
      <form
        className="reader-annotation-composer reader-note-sheet"
        onSubmit={props.onSubmit}
        style={
          props.point
            ? ({
                "--quote-x": props.point.left + props.point.width / 2 + "px",
                "--quote-y": props.point.bottom + "px",
              } as CSSProperties)
            : undefined
        }
        data-anchored={props.point ? true : undefined}
      >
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
          placeholder="写下想法…"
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
