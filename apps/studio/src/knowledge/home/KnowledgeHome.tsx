import { useMemo, useState } from "react";
import {
  FileUp,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Clock3,
  Inbox,
  PenLine,
  Star,
} from "lucide-react";
import { Button } from "@folio/react";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { noteWhen } from "../editor/format";
import { excerpt } from "../discovery/preview";
import type { KnowledgeWorkbench } from "../workbench/useKnowledgeWorkbench";
import "./home.css";

const scopeNames = { recent: "最近访问", favorites: "收藏", quotes: "最近摘录", inbox: "待整理" };
type Scope = keyof typeof scopeNames;
const icons = { recent: Clock3, favorites: Star, quotes: BookOpen, inbox: Inbox };
const localDate = new Intl.DateTimeFormat("sv-SE");
const dayKey = (date: Date) => localDate.format(date);

function activity(notes: readonly KnowledgeNote[]) {
  const counts = new Map<string, number>();
  for (const note of notes) {
    const key = dayKey(new Date(note.updatedAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const today = new Date();
  const days = Array.from({ length: 24 * 7 }, (_, i) => {
    const date = new Date(today);
    date.setDate(today.getDate() - 23 * 7 - ((today.getDay() + 6) % 7) + i);
    const key = dayKey(date);
    return { key, count: counts.get(key) ?? 0, future: date > today };
  });
  return days;
}

export function KnowledgeHome({ controller }: { controller: KnowledgeWorkbench }) {
  return controller.notes.length ? (
    <LibraryOverview controller={controller} />
  ) : (
    <KnowledgeStart controller={controller} />
  );
}

function LibraryOverview({ controller: c }: { controller: KnowledgeWorkbench }) {
  const [scope, setScope] = useState<Scope>("recent"),
    [day, setDay] = useState(""),
    [limit, setLimit] = useState(8);
  const { notes, state, workbench, select, go } = c;
  const { recent, favorites } = workbench.state;
  const days = useMemo(() => activity(notes), [notes]);
  const groups = useMemo(() => {
    const fromIds = (ids: string[]) =>
      ids.flatMap((id) => (Object.hasOwn(state.notes, id) ? [state.notes[id]!] : []));
    return {
      recent: fromIds(recent),
      favorites: fromIds(favorites),
      quotes: notes
        .filter((n) => n.citations.length)
        .sort(
          (a, b) =>
            Math.max(...b.citations.map((v) => v.savedAt)) -
            Math.max(...a.citations.map((v) => v.savedAt)),
        ),
      inbox: notes.filter((n) => !n.collectionId && !n.tags.length && !n.path?.includes("/")),
    };
  }, [state.notes, recent, favorites, notes]);
  const resume = groups.recent[0] ?? notes[0]!;
  const rows = day ? notes.filter((n) => dayKey(new Date(n.updatedAt)) === day) : groups[scope];
  const open = (n: KnowledgeNote) => go(() => select(n.id, true));
  return (
    <section className="kn-home">
      <header>
        <h1>知识库</h1>
        <Button variant="primary" disabled={c.busy} onClick={() => void c.run(c.create)}>
          <PenLine size={16} />
          写笔记
        </Button>
      </header>
      <div className="kn-overview">
        <button type="button" className="kn-resume" onClick={() => open(resume)}>
          <span>
            继续写作 <ArrowUpRight size={16} />
          </span>
          <strong>{resume.title || "未命名笔记"}</strong>
          <p>{excerpt(resume.body) || "开始写作…"}</p>
        </button>
        <section className="kn-activity" aria-label="笔记更新分布">
          <h2>
            最近 24 周 <small>按笔记最后修改日统计</small>
          </h2>
          <div>
            {days.map((d) => {
              const label = d.key + " · " + d.count + " 篇";
              return (
                <button
                  type="button"
                  key={d.key}
                  title={label}
                  aria-label={label}
                  disabled={!d.count}
                  hidden={d.future}
                  aria-pressed={d.key === day}
                  data-level={Math.min(4, d.count)}
                  onClick={() => {
                    setDay(day === d.key ? "" : d.key);
                    setLimit(8);
                  }}
                />
              );
            })}
          </div>
          <footer>
            <span>{days[0]!.key.slice(5)}</span>
            <span>今天</span>
          </footer>
        </section>
      </div>
      <nav aria-label="笔记分组">
        {(Object.keys(scopeNames) as Scope[]).map((key) => {
          const Icon = icons[key];
          return (
            <button
              type="button"
              key={key}
              aria-pressed={!day && scope === key}
              onClick={() => {
                setScope(key);
                setDay("");
                setLimit(8);
              }}
            >
              <Icon size={15} />
              {scopeNames[key]}
              <small>{groups[key].length}</small>
            </button>
          );
        })}
      </nav>
      {day && (
        <Button variant="ghost" onClick={() => setDay("")}>
          {day} · {rows.length} 篇 ×
        </Button>
      )}
      {!day && scope === "inbox" && (
        <p className="kn-hint">未设置集合或标签，且位于根目录的笔记。</p>
      )}
      {rows.slice(0, limit).map((note) => {
        const latest =
          scope === "quotes" && !day
            ? note.citations.reduce((a, b) => (a.savedAt > b.savedAt ? a : b))
            : null;
        return (
          <button type="button" className="kn-home-row" key={note.id} onClick={() => open(note)}>
            <span>
              <strong>{note.title || "未命名笔记"}</strong>
              <small>
                {latest
                  ? latest.title + " · " + latest.text
                  : excerpt(note.body) || note.tags.join(" · ")}
              </small>
            </span>
            <time>{noteWhen(latest?.savedAt ?? note.updatedAt)}</time>
            <ChevronRight size={15} />
          </button>
        );
      })}
      {!rows.length && (
        <p className="kn-hint">
          {
            {
              recent: "打开一篇笔记后，就能从这里继续。",
              favorites: "在笔记的「更多操作」中收藏常用笔记。",
              quotes: "从阅读或研究中保存的摘录会出现在这里。",
              inbox: "没有待整理的笔记。",
            }[scope]
          }
        </p>
      )}
      {rows.length > limit && (
        <Button variant="ghost" onClick={() => setLimit((v) => v + 12)}>
          查看更多
        </Button>
      )}
    </section>
  );
}

function KnowledgeStart({ controller }: { controller: KnowledgeWorkbench }) {
  const { busy, run, create, input } = controller;
  return (
    <section className="knowledge-empty">
      <svg
        className="knowledge-empty-art"
        aria-hidden="true"
        viewBox="0 0 160 112"
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <ellipse cx="81" cy="97" rx="69" ry="4" fill="currentColor" opacity=".07" />
        <g transform="rotate(-10 75 55)">
          <rect x="37" y="13" width="71" height="84" rx="7" fill="#ae5d37" />
          <rect x="40" y="13" width="67" height="81" rx="6" fill="#fff2d5" />
          <rect x="36" y="9" width="72" height="82" rx="6" fill="#e89b62" />
          <path d="M46 10v80" stroke="#b86234" strokeWidth="4" />
          <rect x="57" y="22" width="39" height="23" rx="3" fill="#fff2d5" />
          <path d="M64 30h24m-24 7h16" stroke="#c68455" strokeWidth="2" />
          <path d="M84 83h11v18l-6-4-5 4z" fill="#94422d" />
        </g>
        <path d="M100 82l30-59 9 5-30 58-11 10z" fill="#335776" />
        <path d="M100 82l9 4-11 10z" fill="#eac297" />
        <path d="M98 96l2-7 4 2z" fill="currentColor" />
        <path d="M130 23l3-6q3-5 8-2 4 2 2 7l-4 6z" fill="#dd8961" />
        <path d="M128 27l9 5" stroke="#f1d6a4" strokeWidth="3" />
      </svg>
      <h2>记下此刻的想法</h2>
      <p>笔记会自动保存在这台设备上。</p>
      <div className="knowledge-empty-actions">
        <Button variant="primary" disabled={busy} onClick={() => void run(create)}>
          <PenLine size={16} />
          写第一篇笔记
        </Button>
        <Button variant="default" onClick={() => input.current?.click()}>
          <FileUp size={16} />
          导入 Markdown
        </Button>
      </div>
    </section>
  );
}
