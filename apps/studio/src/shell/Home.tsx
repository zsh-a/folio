import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Hint, Skeleton, useNavigation, useOptionalRuntime } from "@folio/react";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  ChevronLeft,
  FilePlus2,
  FileUp,
  PenTool,
  Search,
} from "lucide-react";
import { useFileImport } from "../workbench/useFileImport";
import { BookJacket, jacketColor } from "@folio/reader-studio/jacket";
import type { RecentWorkspace } from "./recent-workspaces";
import { deskRows, readPins, writePins, readingCard } from "./desk";
import { QuickNote } from "./QuickNote";

function stamp(when: number, today: Date) {
  const date = new Date(when);
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
}

export function Home({
  active,
  saved,
  recent,
  writable,
  onSearch,
}: {
  active: boolean;
  saved: boolean;
  recent: readonly RecentWorkspace[];
  writable: boolean;
  onSearch: () => void;
}) {
  const services = useOptionalRuntime();
  const ready = services !== null;
  const search = services?.search;
  const { navigate } = useNavigation();
  const { pick } = useFileImport();
  const root = useRef<HTMLElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const position = useRef(0);
  const [revision, refresh] = useState(0);
  const [pins, setPins] = useState(readPins);
  const [message, announce] = useState("");
  const [warning, warn] = useState("");
  useEffect(() => {
    if (active) return search?.subscribe(() => refresh((n) => n + 1));
  }, [active, search]);
  const documents = useMemo(
    () => (active ? (search?.documents() ?? []) : []),
    [search, active, revision],
  );
  const rows = useMemo(
    () => (ready ? deskRows(documents, saved ? pins : recent, saved) : []),
    [ready, documents, saved, pins, recent],
  );
  const reading = useMemo(() => readingCard(documents, recent), [documents, recent]);
  useLayoutEffect(() => {
    previous.current = null;
    position.current = 0;
    root.current?.scrollTo(0, 0);
  }, [saved]);
  useLayoutEffect(() => {
    if (!active || !root.current) return;
    root.current.scrollTop = position.current;
    if (previous.current?.isConnected) previous.current.focus({ preventScroll: true });
  }, [active]);
  function togglePin(entry: RecentWorkspace, title: string, pinned: boolean) {
    if (!pinned && pins.length >= 100) {
      warn("最多固定 100 项，请先取消一项。");
      return;
    }
    const next = pinned
      ? pins.filter((item) => item.href !== entry.href)
      : [{ ...entry, visitedAt: Date.now() }, ...pins];
    try {
      writePins(next);
      warn("");
    } catch {
      warn("固定项仅在本次会话可用。");
    }
    setPins(next);
    announce((pinned ? "已取消固定：" : "已固定：") + title);
  }
  const today = new Date();
  return (
    <main
      className="studio-home"
      ref={root}
      aria-labelledby="home-title"
      onScroll={(e) => {
        if (active) position.current = e.currentTarget.scrollTop;
      }}
      onFocusCapture={(e) => {
        if (!e.target.matches("textarea")) previous.current = e.target;
      }}
    >
      <div className="studio-home-inner">
        <header className="desk-head">
          {saved && (
            <Link className="desk-back" to="/" aria-label="返回首页">
              <ChevronLeft />
            </Link>
          )}
          <h1 id="home-title">{saved ? "已固定" : "今天"}</h1>
          {!saved && (
            <time dateTime={today.toLocaleDateString("sv-SE")}>
              {today.toLocaleDateString("zh-CN", { month: "long", day: "numeric" })} ·{" "}
              {today.toLocaleDateString("zh-CN", { weekday: "long" })}
            </time>
          )}
          <span className="desk-head-actions">
            <button className="desk-find" aria-label="搜索工作区" onClick={onSearch}>
              <Search size={19} />
            </button>
            {writable && (
              <button
                onClick={() => navigate("/knowledge?action=new")}
                aria-label="新建笔记"
                className="desk-add"
              >
                <FilePlus2 size={17} />
                <span>新建笔记</span>
              </button>
            )}
          </span>
        </header>
        {!saved && (
          <>
            {writable && <QuickNote />}
            {reading && (
              <button
                type="button"
                className="desk-reading"
                onClick={() => navigate(reading.route)}
              >
                <span
                  className="desk-cover"
                  aria-hidden="true"
                  style={{ backgroundColor: jacketColor(reading.title) }}
                >
                  <BookJacket title={reading.title} />
                </span>
                <span className="desk-book">
                  <span className="desk-kicker">继续阅读</span>
                  <strong>{reading.title}</strong>
                  <span className="desk-author">{reading.subtitle}</span>
                  {reading.percentage !== null && (
                    <span className="desk-progress">
                      <progress max="100" value={reading.percentage} aria-label="阅读进度" />
                      {reading.percentage}%
                    </span>
                  )}
                </span>
                <span className="desk-read-action">
                  <span>接着读</span>
                  <ArrowRight size={16} />
                </span>
              </button>
            )}
          </>
        )}
        <section className="desk-recent">
          {!saved && (
            <header>
              <h2>{rows.length || !ready ? "最近使用" : "快捷操作"}</h2>
              {rows.length > 0 && (
                <span>
                  {writable && (
                    <button onClick={pick}>
                      <FileUp />
                      导入文件
                    </button>
                  )}
                  <button onClick={() => navigate("/diagram?action=new")}>
                    <PenTool />
                    新建画布
                  </button>
                </span>
              )}
            </header>
          )}
          {warning && <p role="alert">{warning}</p>}
          <span role="status" className="sr-only">
            {message}
          </span>
          {!ready &&
            rows.length === 0 &&
            [58, 42, 50].map((width) => (
              <div className="desk-row is-loading" key={width} aria-hidden="true">
                <Skeleton style={{ width: `${width}%`, height: "1.1em" }} />
              </div>
            ))}
          {ready &&
            rows.length === 0 &&
            (saved ? (
              <div className="desk-empty">
                <Bookmark size={30} strokeWidth={1.4} />
                <h2>还没有固定的内容</h2>
                <p>在首页「最近使用」中点书签图标，常用的内容就会出现在这里。</p>
                <Link to="/">
                  返回首页 <ArrowRight size={16} />
                </Link>
              </div>
            ) : (
              <div className="desk-starters">
                {writable && (
                  <button onClick={pick}>
                    <FileUp />
                    <span>导入文件</span>
                    <ArrowUpRight />
                  </button>
                )}
                <button onClick={() => navigate("/diagram?action=new")}>
                  <PenTool />
                  <span>新建画布</span>
                  <ArrowUpRight />
                </button>
                <button onClick={() => navigate("/reader?view=shelf")}>
                  <BookOpen />
                  <span>打开书架</span>
                  <ArrowUpRight />
                </button>
              </div>
            ))}
          {rows.map(({ entry, document, app }) => {
            const pinned = pins.some((item) => item.href === entry.href);
            return (
              <div className="desk-row" key={entry.href}>
                <button
                  className="home-recent-link"
                  data-recent-app={app.id}
                  aria-label={"继续 " + document.title}
                  onClick={() => navigate(entry.href)}
                >
                  <app.icon />
                  <span>{document.title}</span>
                  <small>{app.displayTitle ?? app.title}</small>
                  <time>{stamp(entry.visitedAt, today)}</time>
                </button>
                <Hint content={pinned ? "取消固定" : "固定到工作区"}>
                  <button
                    className="desk-pin"
                    aria-label={(pinned ? "取消固定 " : "固定 ") + document.title}
                    aria-pressed={pinned}
                    onClick={() => togglePin(entry, document.title, pinned)}
                  >
                    <Bookmark size={16} fill={pinned ? "currentColor" : "none"} />
                  </button>
                </Hint>
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}
