import { useReaderImports } from "./library/useReaderImports";
import { useReaderDocumentHandoff } from "./library/useReaderDocumentHandoff";
import { ImportPdfPreview } from "./library/ImportPdfPreview";
import { hasOpenOverlay } from "@folio/react";
import { currentTxtChapter } from "./content/txtChapters";
import { useAdaptiveLayout, useRuntimeActivity, SharedContentInbox } from "@folio/react";
import { readerUsesPagedText } from "./state/model";
import {
  hasDeferredContent,
  searchReaderContent,
  loadSectionContent,
  subscribeSectionContent,
} from "./content/readerContent";
import { createTextLocator } from "@folio/reader-core";
import {
  readerResearchDocuments,
  resolveResearchRange,
  resolveReaderCitation,
} from "./researchDocuments";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { SearchDocument } from "@folio/core";
import { useLocationSnapshot, useLocationSearch, useOptionalRuntime } from "@folio/react";
import {
  BootScreen,
  ReaderHeader,
  ReaderInstallHelp,
  ReaderRecoveryBanner,
} from "./workbench/ReaderChrome";
import { useReaderView } from "./workbench/useReaderView";
import { LibraryPanel } from "./library/ReaderLibrary";
import { ReaderWorkspace } from "./workbench/ReaderWorkspace";
import { activeBook } from "./state/model";
import { formatBadge } from "./reading/readerPresentation";
import { getReaderState, reader } from "./state/store";
import { useReader } from "./state/useReader";
import { useReaderPwaInstall } from "./workbench/useReaderPlatform";
import {
  useDebouncedPersist,
  useReaderBoot,
  useReaderPwaUpdate,
  useReaderSearch,
} from "./workbench/useReaderRuntime";
import "./styles.css";
import "./reading/reading-layout.css";
import "./workbench/reader-tools.css";
import "./reading/reader-surface.css";
import "./navigation/reader-progress.css";
import "./navigation/reader-navigation.css";
import "./library/reader-library.css";
import "./workbench/mobile.css";
import "./navigation/mobile-reading-bar.css";
import "./reading/pdf-reading.css";
import "./editorial.css";
import "./studio.css";
import { useReadingActivity } from "./insights/useReadingActivity";
import { connectReaderBrowserHistory } from "./navigation/browserHistory";
import { ReaderShortcutHelp } from "./workbench/ReaderShortcutHelp";

interface ReaderRouteSearch {
  readonly book?: string;
  readonly section?: string;
  readonly raw: string;
}

function parseReaderRouteSearch(value: string): ReaderRouteSearch {
  const params = new URLSearchParams(value);
  const book = params.get("book");
  const section = params.get("section");
  return {
    raw: value,
    ...(book === null ? {} : { book }),
    ...(section === null ? {} : { section }),
  };
}

export function App(props: { workspaceCollections?: boolean } = {}) {
  const layout = useAdaptiveLayout();
  const { runtime, error: runtimeError, recovery } = useReaderBoot();
  const hostServices = useOptionalRuntime();
  const inForeground = useRuntimeActivity();
  const pwaInstall = useReaderPwaInstall();
  const routeSearch = parseReaderRouteSearch(useLocationSearch());
  const status = useReader((state) => state.status);
  const stateError = useReader((state) => state.error);
  const active = useReader((state) => activeBook(state));
  const view = useReaderView();
  const settings = useReader((state) => state.settings);
  const library = useReader((state) => state.library);
  const searchOpen = useReader((state) => state.searchOpen);
  const sidebarOpen = useReader((state) => state.sidebarOpen);
  const searchRef = useRef<HTMLInputElement>(null);
  const [libraryControlsHost, setLibraryControlsHost] = useState<HTMLDivElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { importJob, preview, importFiles, retryFailedImports, cancelImport } = useReaderImports(
    runtime,
    setNotice,
  );
  useReadingActivity(view.shelf || preview ? undefined : active);
  const { handoffDocument, handoffRecovery, documentHandoffBusy } = useReaderDocumentHandoff(
    runtime,
    status,
    active,
    setNotice,
  );
  useReaderPwaUpdate(runtime, documentHandoffBusy || (importJob !== null && !importJob.settled));
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const touchY = useRef<number | null>(null);
  const [mobileChromeVisible, setMobileChromeVisible] = useState(true);
  const revealArmed = useRef(true);
  const toggleReadingTools = useCallback(() => {
    revealArmed.current = false;
    setMobileChromeVisible((visible) => !visible);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(".reader-reading-scroll")?.focus({ preventScroll: true }),
    );
  }, []);
  const immersive =
    view.focus || (routeSearch.book === active?.id && Boolean(active) && !routeSearch.section);
  useEffect(() => {
    const focus =
      immersive &&
      active &&
      !(
        settings.books?.[active.id]?.comic ??
        (active.source.format === "cbz" || active.rendition?.layout === "pre-paginated")
      );
    revealArmed.current = !focus;
    setMobileChromeVisible(!focus);
  }, [active?.id, immersive]);
  useEffect(() => {
    if (searchOpen || sidebarOpen) setMobileChromeVisible(true);
  }, [searchOpen, sidebarOpen]);

  const appliedRouteRef = useRef("");
  const citationNavigation = useLocationSnapshot().revision;
  const mobileSidebarInitializedRef = useRef(false);
  useEffect(() => {
    // Embedded Studio navigation is owned by its router; the lightweight
    // Reader and standalone entry use the browser stack directly.
    if (status !== "ready" || hostServices !== null) return;
    return connectReaderBrowserHistory();
  }, [status, hostServices]);

  useEffect(() => {
    document.title = view.shelf
      ? "书架 · Folio Reader"
      : active === undefined
        ? "Folio Reader"
        : `${active.title} · Folio Reader`;
  }, [active?.id, active?.title, view.shelf]);

  useEffect(() => {
    if (status !== "ready" || mobileSidebarInitializedRef.current) return;
    mobileSidebarInitializedRef.current = true;
    if (layout !== "expanded" && getReaderState().sidebarOpen) {
      reader.toggleSidebar();
    }
  }, [status, layout]);

  useEffect(() => {
    if (routeSearch.book === undefined) {
      appliedRouteRef.current = "";
      return;
    }
    if (status !== "ready") return;
    const routeKey = `${routeSearch.raw}|${citationNavigation}`;
    if (appliedRouteRef.current === routeKey) return;
    const book = library.find((candidate) => candidate.id === routeSearch.book);
    if (book === undefined) {
      setNotice("引用的读物不在本地书库中，请先恢复或导入原资料。");
      return;
    }
    const section = book.sections.find((item) => item.id === routeSearch.section);
    if (routeSearch.section && !section) {
      setNotice("引用的章节不存在，请检查原资料是否已更新。");
      return;
    }
    let cancelled = false;
    const sequence = getReaderState().navigationSequence;
    const release = subscribeSectionContent(section, () => {});
    const apply = async () => {
      if (section) await loadSectionContent(section);
      if (cancelled || getReaderState().navigationSequence !== sequence) return;
      appliedRouteRef.current = routeKey;
      reader.openBook(
        book.id,
        routeSearch.section,
        Boolean(routeSearch.section) || getReaderState().activeBookId !== book.id,
      );
      const params = new URLSearchParams(routeSearch.raw);
      if (section && params.has("cite")) {
        const resolved = resolveReaderCitation(book.id, section, params);
        if (resolved.status === "exact" || resolved.status === "relocated") {
          reader.seekLocator(createTextLocator(section, resolved.hit.start, resolved.hit.end));
          reader.showCitation({
            bookId: book.id,
            sectionId: section.id,
            snippet: section.text.slice(resolved.hit.start, resolved.hit.end),
            matchStart: resolved.hit.start,
            matchLength: resolved.hit.end - resolved.hit.start,
          });
          setNotice(
            resolved.status === "relocated" ? "来源内容已变化，已根据原文与前后文重新定位。" : null,
          );
        } else
          setNotice(
            resolved.status === "ambiguous"
              ? "原文存在多个匹配位置，无法唯一定位，请对照摘录核对。"
              : "引用正文已变化或缺失，已打开章节，请对照摘录核对。",
          );
      } else if (section && params.has("start")) {
        const range = resolveResearchRange(section.text, params);
        if (range) reader.setLocator(createTextLocator(section, range.start, range.end));
        else setNotice("引用正文已变化或尚未恢复，已打开章节；请对照集合中保存的原文。");
      }
    };
    void apply()
      .catch(() => {
        if (!cancelled) setNotice("引用正文加载失败，请重试打开引用。");
      })
      .finally(release);
    return () => {
      cancelled = true;
      release();
    };
  }, [status, routeSearch.book, routeSearch.section, routeSearch.raw, library, citationNavigation]);

  useEffect(() => {
    const search = hostServices?.search;
    if (search === undefined || runtime === null || status !== "ready") return;
    const records: SearchDocument[] = [];
    for (const book of library) {
      const bookBody = [book.author ?? "", book.language ?? "", ...book.tags]
        .filter(Boolean)
        .join(" ");
      records.push({
        id: `reader:book:${book.id}`,
        source: "reader",
        kind: "reader-book",
        title: book.title,
        subtitle: `${formatBadge(book.source.format)}${book.author === undefined ? "" : ` · ${book.author}`}`,
        ...(bookBody.length === 0 ? {} : { body: bookBody }),
        tags: ["reader", book.source.format, ...book.tags],
        route: `/reader?book=${encodeURIComponent(book.id)}`,
        updatedAt: book.updatedAt,
      });
      if (!hasDeferredContent(book)) records.push(...readerResearchDocuments(book));
    }
    search.replaceSource("reader", records);
    return search.registerQuerySource?.(
      "reader",
      async (query, signal) => {
        const documents: SearchDocument[] = [];
        for (const book of library) {
          if (!hasDeferredContent(book)) continue;
          const hits = await searchReaderContent(book, query, signal);
          for (const hit of hits) {
            const scope = JSON.stringify(["reader", book.id, hit.sectionId]);
            const params = new URLSearchParams({ book: book.id, section: hit.sectionId });
            documents.push({
              id: `reader:section:${book.id}:${hit.sectionId}:${hit.excerptStart}`,
              source: "reader",
              kind: "reader-section",
              title: currentTxtChapter(book, hit.sectionId)?.label ?? hit.label,
              subtitle: book.title,
              body: hit.excerpt,
              route: `/reader?${params}`,
              updatedAt: book.updatedAt,
              citation: { scope, unit: scope, version: hit.version, offset: hit.excerptStart },
            });
            if (documents.length >= 80) return documents;
          }
        }
        return documents;
      },
      (scope) => {
        try {
          const value = JSON.parse(scope);
          return (
            Array.isArray(value) &&
            value[0] === "reader" &&
            library.some((book) => book.id === value[1] && hasDeferredContent(book))
          );
        } catch {
          return false;
        }
      },
    );
  }, [hostServices?.search, runtime, status, library]);

  useEffect(() => {
    if (!inForeground || view.shelf || preview) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || hasOpenOverlay()) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "f") {
        event.preventDefault();
        if (getReaderState().searchScope !== "library") reader.setSearchScope("library");
        reader.setSearchOpen(true);
        window.setTimeout(() => searchRef.current?.focus(), 0);
      }
      if (event.key === "Escape") {
        if (document.fullscreenElement !== null) return;
        if (searchOpen) reader.setSearchOpen(false);
        else if (sidebarOpen) reader.toggleSidebar();
        else setMobileChromeVisible(true);
      }
      const editable =
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable='true']");
      if (
        editable ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      const key = event.key.toLocaleLowerCase();
      if (
        key === "f" &&
        document.querySelector(".reader-reading-scroll") &&
        !window.getSelection()?.toString()
      ) {
        event.preventDefault();
        if (searchOpen) reader.setSearchOpen(false);
        else toggleReadingTools();
      } else if (key === "?") {
        event.preventDefault();
        setShortcutHelpOpen(true);
      } else if (key === "b") {
        event.preventDefault();
        window.dispatchEvent(new Event("folio-reader-capture-progress"));
        reader.toggleBookmark();
      } else if (key === "t" || key === "s") {
        const button = document.querySelector<HTMLButtonElement>(
          key === "t" ? '[aria-label="打开阅读目录"]' : '[aria-label="打开阅读设置"]',
        );
        if (button) {
          event.preventDefault();
          setMobileChromeVisible(true);
          button.click();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inForeground, view.shelf, preview, searchOpen, sidebarOpen, toggleReadingTools]);

  const installReader = useCallback(async () => {
    setInstallHelpOpen(true);
  }, []);

  if (status === "booting" || runtime === null) {
    return <BootScreen error={runtimeError} />;
  }
  if (active === undefined) {
    return <BootScreen error={stateError ?? runtimeError ?? "没有可阅读的内容"} />;
  }
  return (
    <div
      onPointerMove={(e) => {
        if (e.clientY >= 42 && e.clientY <= innerHeight - 42) revealArmed.current = true;
        if (
          revealArmed.current &&
          e.pointerType === "mouse" &&
          !mobileChromeVisible &&
          !(
            e.target instanceof Element &&
            e.target.closest(
              ".reader-quiet-heading, .reader-quiet-workspace, .reader-mobile-chrome-reveal",
            )
          ) &&
          (e.clientY < 42 || e.clientY > innerHeight - 42)
        )
          setMobileChromeVisible(true);
      }}
      onTouchStart={(e) => {
        touchY.current =
          e.touches.length === 1 &&
          e.target instanceof Element &&
          e.target.closest(".reader-reading-scroll")
            ? e.touches[0]!.clientY
            : null;
      }}
      onTouchMove={(e) => {
        if (
          touchY.current === null ||
          e.touches.length !== 1 ||
          sidebarOpen ||
          searchOpen ||
          window.getSelection()?.toString()
        )
          return;
        const y = e.touches[0]!.clientY;
        if (Math.abs(touchY.current - y) < 38) return;
        setMobileChromeVisible(y > touchY.current);
        touchY.current = y;
      }}
      onWheel={(e) => {
        if (
          e.deltaY > 12 &&
          e.target instanceof Element &&
          e.target.closest(".reader-reading-scroll") &&
          !sidebarOpen &&
          !searchOpen &&
          !window.getSelection()?.toString()
        )
          setMobileChromeVisible(false);
        if (e.deltaY < -12) setMobileChromeVisible(true);
      }}
      data-ui-overlay-host=""
      data-reader-layout={layout}
      data-read-theme={settings.theme}
      className={`reader-studio ${readerUsesPagedText(active, settings) ? "reader-paged-session" : ""} ${mobileChromeVisible ? "mobile-chrome-visible" : "mobile-chrome-hidden"}`}
    >
      <ReaderEffects runtime={runtime} />
      <a className="reader-skip-link" href="#reader-content">
        {view.shelf ? "跳到书架" : "跳到正文"}
      </a>
      <ReaderHeader
        controlsHost={libraryControlsHost}
        book={active}
        onExit={() => window.location.assign("/")}
        onImport={(files) => void importFiles(files)}
        notice={preview ? null : notice}
        onDismissNotice={() => setNotice(null)}
        importJob={preview ? null : importJob}
        onCancelImport={cancelImport}
        onRetryFailed={retryFailedImports}
        onRecoverHandoff={handoffRecovery ? () => window.location.assign("/documents") : undefined}
        onOpenDocument={handoffDocument}
        documentHandoffBusy={documentHandoffBusy}
        onInstall={() => void installReader()}
        onShortcuts={() => setShortcutHelpOpen(true)}
      />
      <SharedContentInbox
        app="reader"
        onCancel={cancelImport}
        ready={runtime !== null && !(importJob && !importJob.settled)}
        onAccept={async (content) => {
          if (!(await importFiles(content.files)))
            throw new Error("部分文件未能导入，请检查文件后重试");
        }}
      />
      <ReaderShortcutHelp open={shortcutHelpOpen} onClose={() => setShortcutHelpOpen(false)} />
      <ReaderInstallHelp
        runtime={runtime}
        open={installHelpOpen}
        installed={pwaInstall.isInstalled}
        canInstall={pwaInstall.canInstall}
        onInstall={() => void pwaInstall.install()}
        onClose={() => setInstallHelpOpen(false)}
      />
      {recovery !== null && recovery.skippedBooks.length > 0 && (
        <ReaderRecoveryBanner recovery={recovery} />
      )}
      {preview && importJob ? (
        <ImportPdfPreview preview={preview} job={importJob} onCancel={cancelImport} />
      ) : view.shelf ? (
        <main
          className="reader-library-manager"
          id="reader-content"
          aria-labelledby="reader-library-manager-title"
        >
          <LibraryPanel
            mode="manage"
            runtime={runtime}
            onImport={(files) => void importFiles(files)}
            onRead={view.read}
            onClose={view.resume}
          />
        </main>
      ) : (
        <ReaderWorkspace
          sample={view.sample}
          onShelf={view.openShelf}
          onLibraryControlsMount={setLibraryControlsHost}
          searchRef={searchRef}
          workspaceCollections={props.workspaceCollections ?? false}
          runtime={runtime}
          onImport={(files) => void importFiles(files)}
          onNotice={setNotice}
          onToggleMobileChrome={toggleReadingTools}
        />
      )}
    </div>
  );
}

const ReaderEffects = memo(function ReaderEffects(props: {
  runtime: Parameters<typeof useDebouncedPersist>[0];
}) {
  useDebouncedPersist(props.runtime);
  useReaderSearch(props.runtime);
  return null;
});
