import { useClips } from "../capture/useClips";
import { ClipsPanel } from "../capture/ClipsPanel";
import { AnnotationPanel } from "./AnnotationPanel";
import { BookmarkPanel } from "./BookmarkPanel";
import {
  useResearchCapture,
  IconButton,
  ResourceSearch,
  Tabs,
  TabsList,
  TabsContent,
  TabsTrigger,
} from "@folio/react";
import { currentTxtChapter } from "../content/txtChapters";
import { VirtualSectionList } from "../reading/VirtualSectionList";
import { SECTION_WINDOW_THRESHOLD } from "../reading/VirtualPublicationSections";
import {
  Check,
  Search,
  LocateFixed,
  PanelRightClose,
  Pin,
  PinOff,
  X,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReaderAnnotation, ReaderBook, ReaderBookmark } from "@folio/reader-core";
import { percent } from "../reading/readerPresentation";
import { reader } from "../state/store";
import { useReader } from "../state/useReader";
import { ReaderTocTree } from "./ReaderTocTree";
import { visibleTocRows } from "./tocTree";
import { openReaderTocItem, resolveReaderTocTarget } from "./navigation";
import { useReaderMobile } from "../workbench/useReaderMobile";
import { readerUsesComic } from "../state/model";
import { PdfPageBrowser } from "./PdfPageBrowser";
import type { NavigationState, NavigationPanel } from "./ReaderNavigation";
const EMPTY_BOOKMARKS: ReadonlyArray<ReaderBookmark> = [];
const EMPTY_ANNOTATIONS: ReadonlyArray<ReaderAnnotation> = [];

export function NavigationContent(props: {
  book: ReaderBook;
  pinned: boolean;
  navigation: NavigationState;
}) {
  const titleId = props.pinned
    ? "reader-pinned-navigation-title"
    : "reader-mobile-navigation-title";
  const { navigation } = props;
  const { panel, setPanel, query, setQuery, collapsed, setCollapsed } = navigation;
  const onClose = () => {
    if (props.pinned) reader.setSettings({ tocPinned: false });
    else navigation.close();
  };
  const onNavigate = () => {
    if (!props.pinned) navigation.close();
  };
  const mobile = useReaderMobile();
  const comic = useReader((state) => readerUsesComic(props.book, state.settings));
  const contentRef = useRef<HTMLElement>(null);
  const tocPinned = useReader((state) => state.settings.tocPinned ?? false);
  const activeSectionId = useReader((state) => state.activeSectionId);
  const progress = useReader((state) => state.progressByBook[props.book.id]?.percentage ?? 0);

  const bookmarks = useReader((state) => state.bookmarksByBook[props.book.id] ?? EMPTY_BOOKMARKS);
  const annotations = useReader(
    (state) => state.annotationsByBook[props.book.id] ?? EMPTY_ANNOTATIONS,
  );
  const research = useResearchCapture();
  const clips = useClips(props.book.id);
  const chapter = currentTxtChapter(props.book, activeSectionId);
  const current =
    props.book.sections.find((section) => section.id === activeSectionId) ?? props.book.sections[0];
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const hasToc = props.book.toc !== undefined && props.book.toc.length > 0;
  const [recenter, setRecenter] = useState(0);
  const matches = useMemo(() => {
    if (!normalizedQuery) return { count: 0 };
    if (hasToc) {
      const items = visibleTocRows(props.book.toc!, new Set(), normalizedQuery)
        .map(({ item }) => item)
        .filter((item) => item.label.toLocaleLowerCase().includes(normalizedQuery));
      return {
        count: items.length,
        item: items.find((item) => resolveReaderTocTarget(props.book, item)),
      };
    }
    const sections = props.book.sections.filter((section) =>
      section.label.toLocaleLowerCase().includes(normalizedQuery),
    );
    return { count: sections.length, section: sections[0] };
  }, [props.book, hasToc, normalizedQuery]);
  const locate = () => {
    // Reveal the current chapter even when its parent branch was folded by hand.
    setQuery("");
    navigation.openPanel("toc");
    setRecenter((n) => n + 1);
    requestAnimationFrame(() =>
      contentRef.current
        ?.querySelector<HTMLElement>('[aria-current="page"]')
        ?.scrollIntoView({ block: "center" }),
    );
  };
  useEffect(() => {
    if (panel !== "toc" || normalizedQuery) return;
    const frame = requestAnimationFrame(() =>
      contentRef.current
        ?.querySelector<HTMLElement>('[aria-current="page"]')
        ?.scrollIntoView({ block: "nearest" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [activeSectionId, panel, normalizedQuery]);
  const navigateToSection = (sectionId: string) => {
    reader.openBook(props.book.id, sectionId);
    onNavigate();
  };
  const tocCount = useMemo(
    () =>
      props.book.toc?.length
        ? visibleTocRows(props.book.toc, new Set()).length
        : props.book.sections.length,
    [props.book],
  );
  const tabs: ReadonlyArray<{
    id: NavigationPanel;
    label: string;
    count: number;
  }> = [
    ...(props.book.source.format !== "pdf" || hasToc
      ? [{ id: "toc" as const, label: "目录", count: tocCount }]
      : []),
    ...(props.book.source.format === "pdf"
      ? [{ id: "pages" as const, label: "页面", count: props.book.sections.length }]
      : []),
    { id: "bookmarks", label: "书签", count: bookmarks.length },
    { id: "notes", label: "笔记", count: annotations.length },
    ...(research ? [{ id: "clips" as const, label: "摘录", count: clips.length }] : []),
  ];
  return (
    <section
      ref={contentRef}
      id={props.pinned ? "reader-pinned-navigation" : "reader-mobile-navigation-sheet"}
      className={`reader-navigation-sheet ${props.pinned ? "is-pinned" : "reader-mobile-sheet"}`}
      aria-labelledby={titleId}
    >
      <div className="reader-mobile-sheet-heading">
        <div>
          <strong id={titleId} title={props.book.title}>
            {props.book.title}
          </strong>
        </div>
        {navigation.fullscreen.supported && (
          <IconButton
            className="reader-full-mobile"
            label={navigation.fullscreen.isFullscreen ? "退出全屏" : "进入全屏"}
            onClick={() => {
              onNavigate();
              void navigation.fullscreen.toggle();
            }}
          >
            {navigation.fullscreen.isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </IconButton>
        )}
        <IconButton
          className="reader-pin-toc"
          label={tocPinned ? "取消固定目录" : "固定目录侧栏"}
          title={tocPinned ? "取消固定目录" : "固定目录侧栏"}
          aria-pressed={tocPinned}
          onClick={() => {
            reader.setSettings({ tocPinned: !tocPinned });
            if (props.pinned) navigation.floatPanel();
            else navigation.close();
          }}
        >
          {tocPinned ? <PinOff className="reader-icon" /> : <Pin className="reader-icon" />}
        </IconButton>
        <IconButton onClick={onClose} label="关闭阅读导航">
          {props.pinned ? (
            <PanelRightClose className="reader-icon" />
          ) : (
            <X className="reader-icon" />
          )}
        </IconButton>
      </div>
      <Tabs
        className="reader-navigation-tabs"
        value={panel}
        onValueChange={(value) => setPanel(value as NavigationPanel)}
      >
        <TabsList className="reader-index-tabs" aria-label="阅读导航分类">
          {tabs.map((tab) => (
            <TabsTrigger value={tab.id} key={tab.id}>
              {tab.label}
              {tab.count > 0 && <small>{tab.count}</small>}
            </TabsTrigger>
          ))}
        </TabsList>
        {panel === "pages" && (
          <TabsContent className="reader-mobile-sheet-content" value="pages">
            <PdfPageBrowser
              book={props.book}
              activeSectionId={activeSectionId}
              onNavigate={navigateToSection}
              {...(mobile && !comic ? { onHistoryNavigate: onNavigate } : {})}
            />
          </TabsContent>
        )}
        {panel === "toc" && (
          <TabsContent className="reader-mobile-sheet-content" value="toc">
            <div className="rd-chapter-head">
              <ResourceSearch
                aria-label="筛选章节"
                clearLabel="清空目录筛选"
                value={query}
                placeholder="查找章节"
                onValueChange={setQuery}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    contentRef.current
                      ?.querySelector<HTMLButtonElement>(
                        ".reader-mobile-sheet-scroll [data-reader-toc-section]:not(:disabled)",
                      )
                      ?.focus();
                  } else if (event.key === "Enter" && normalizedQuery) {
                    event.preventDefault();
                    if (matches.item) {
                      openReaderTocItem(props.book, matches.item);
                      onNavigate();
                    } else if (matches.section) navigateToSection(matches.section.id);
                  }
                }}
              />
              <div className="rd-toc-position">
                <span role="status">
                  {normalizedQuery
                    ? matches.count + " 个匹配"
                    : percent(progress) + " · " + (chapter?.label ?? current?.label ?? "正文")}
                </span>
                <button type="button" onClick={locate} aria-label="定位当前章节">
                  <LocateFixed size={15} />
                  当前
                </button>
              </div>
            </div>
            <div className="reader-mobile-sheet-scroll">
              {hasToc ? (
                <ReaderTocTree
                  key={recenter}
                  book={props.book}
                  items={props.book.toc!}
                  activeSectionId={activeSectionId}
                  query={normalizedQuery}
                  onNavigate={onNavigate}
                  collapsed={collapsed}
                  onCollapsedChange={setCollapsed}
                />
              ) : props.book.sections.length > SECTION_WINDOW_THRESHOLD ? (
                <VirtualSectionList
                  key={recenter}
                  sections={props.book.sections}
                  activeSectionId={activeSectionId}
                  query={normalizedQuery}
                  onNavigate={navigateToSection}
                />
              ) : (
                <div className="reader-mobile-section-list">
                  {props.book.sections
                    .filter((section) =>
                      section.label.toLocaleLowerCase().includes(normalizedQuery),
                    )
                    .map((section) => (
                      <button
                        type="button"
                        key={section.id}
                        className={section.id === activeSectionId ? "is-active" : ""}
                        aria-current={section.id === activeSectionId ? "page" : undefined}
                        data-reader-toc-section={section.id}
                        onClick={() => navigateToSection(section.id)}
                      >
                        <span>{String(section.order + 1).padStart(2, "0")}</span>
                        <strong>{section.label}</strong>
                        {section.id === activeSectionId && <Check className="reader-icon" />}
                      </button>
                    ))}
                </div>
              )}
              {normalizedQuery && !matches.count && (
                <div className="reader-mobile-sheet-empty">
                  <Search className="reader-icon" />
                  <span>没有匹配的章节</span>
                </div>
              )}
            </div>
          </TabsContent>
        )}
        {panel === "bookmarks" && (
          <TabsContent className="reader-mobile-sheet-content" value="bookmarks">
            <BookmarkPanel book={props.book} bookmarks={bookmarks} onNavigate={onNavigate} />
          </TabsContent>
        )}
        {panel === "notes" && (
          <TabsContent className="reader-mobile-sheet-content" value="notes">
            <AnnotationPanel
              key={props.book.id}
              book={props.book}
              annotations={annotations}
              clips={clips}
              onNavigate={onNavigate}
              onAnnotate={navigation.onAnnotate}
              onCapture={navigation.setExcerpt}
              onClips={() => setPanel("clips")}
            />
          </TabsContent>
        )}
        {panel === "clips" && (
          <TabsContent className="reader-mobile-sheet-content" value="clips">
            <ClipsPanel book={props.book} clips={clips} onNavigate={onNavigate} />
          </TabsContent>
        )}
      </Tabs>
    </section>
  );
}
