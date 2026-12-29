import { useMemo, useSyncExternalStore } from "react";
import { ArrowUpRight, Check, Link2, NotebookPen, X } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import {
  Button,
  IconButton,
  Select,
  useNavigation,
  useRuntime,
  useUpdateParticipant,
} from "@folio/react";
import { activeBook, activeSection } from "@folio/reader-studio/model";
import { useReader } from "@folio/reader-studio/hooks";
import { manifest as markets } from "@folio/market-board/app-manifest";
import { NOTE_TITLE_MAX } from "@folio/knowledge-core/model";
import { workspaceServices } from "../workspace";
import { sideDraft, type Source, type SourceApp } from "./draft";
import "./side-notes.css";

interface Props {
  active: SourceApp;
  onClose: () => void;
}

export function SideNotes(props: Props) {
  return props.active === "reader" ? <ReaderNotes {...props} /> : <MarketNotes {...props} />;
}

function ReaderNotes(props: Props) {
  const book = useReader(activeBook);
  const section = useReader((state) => activeSection(book, state));
  const source =
    book && section
      ? {
          label: [book.title, section.label].filter(Boolean).join(" · "),
          route: "/reader?" + new URLSearchParams({ book: book.id, section: section.id }),
        }
      : null;
  return <Composer {...props} current={source} />;
}

function MarketNotes(props: Props) {
  const search = useRouterState({ select: (state) => state.location.search });
  // Do not copy unknown query fields into notes or synced metadata.
  const data = markets.validateSearch(search);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(data))
    if (value !== undefined) params.set(key, String(value));
  const label =
    data.view === "macro"
      ? "宏观研究"
      : data.view === "sectors"
        ? "行业洞察"
        : data.view === "watchlist"
          ? "自选"
          : "市场概览";
  const current = {
    label: [
      label,
      data.instrument ?? data.rFocus ?? data.indicator,
      data.rDate ?? data.debtQuarter ?? data.period,
    ]
      .filter(Boolean)
      .join(" · "),
    route: params.size ? "/markets?" + params : "/markets",
  };
  return <Composer {...props} current={current} />;
}

function Composer({ active, current, onClose }: Props & { current: Source | null }) {
  const store = workspaceServices(useRuntime()).knowledge;
  const navigation = useNavigation();
  const { notes } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const controller = useMemo(() => sideDraft(store, active), [store, active]);
  const { draft, busy, locked, warning, error, saved } = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  const targets = useMemo(
    () =>
      Object.values(notes)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((item) => (
          <option key={item.id} value={item.id}>
            {item.title || "未命名笔记"} ·{" "}
            {item.path ?? (item.body.slice(0, 24).trim() || item.id.slice(0, 8))}
          </option>
        )),
    [notes],
  );
  const note = notes[draft.target];
  const source = draft.source === undefined ? current : draft.source;
  const disabled = !!locked || busy;
  const canSave = !disabled && !!draft.body.trim() && (!draft.target || !!note);
  const shortcut = /Mac|iPhone|iPad/u.test(navigator.platform) ? "⌘" : "Ctrl";
  useUpdateParticipant({
    blocked: () =>
      busy
        ? "侧边笔记正在保存"
        : warning && (draft.body || draft.title)
          ? "请先保存侧边笔记"
          : null,
    save: () => store.flush(),
  });

  return (
    <aside
      className="side-notes"
      aria-label="侧边笔记"
      aria-busy={busy}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.defaultPrevented) return;
        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
          event.preventDefault();
          if (canSave) void controller.save();
        }
      }}
    >
      <header className="side-notes-head">
        <NotebookPen size={16} aria-hidden="true" />
        <h2>侧边笔记</h2>
        <IconButton label="关闭侧边笔记" onClick={onClose}>
          <X size={17} />
        </IconButton>
      </header>
      <div className="side-notes-main">
        <label className="side-notes-target">
          写入
          <Select
            aria-label="写入笔记"
            value={draft.target}
            disabled={disabled}
            onChange={(e) => controller.edit({ target: e.target.value }, current)}
          >
            <option value="">新建笔记</option>
            {draft.target && !note && (
              <option disabled value={draft.target}>
                笔记已移除，请重新选择
              </option>
            )}
            {targets.length > 0 && <optgroup label="追加到已有笔记">{targets}</optgroup>}
          </Select>
        </label>
        {note ? (
          <div className="side-notes-preview">
            <span>{note.body.slice(-120).trim().split("\n").at(-1) || "这篇笔记还没有正文"}</span>
          </div>
        ) : (
          <input
            className="side-notes-title"
            aria-label="侧边笔记标题"
            placeholder="标题（可选）"
            disabled={disabled}
            maxLength={NOTE_TITLE_MAX}
            value={draft.title}
            onChange={(e) => controller.edit({ title: e.target.value }, current)}
          />
        )}
        <textarea
          className="side-notes-text"
          aria-label="侧边笔记正文"
          placeholder={
            note ? "在笔记末尾追加…" : active === "reader" ? "记下阅读时的想法…" : "记下此刻的观察…"
          }
          disabled={disabled}
          value={draft.body}
          onChange={(e) => controller.edit({ body: e.target.value }, current)}
        />
        {(current || source) && (
          <label className="side-notes-source" title={source?.label ?? current?.label}>
            <input
              type="checkbox"
              disabled={disabled}
              aria-label="附上来源"
              checked={!!source}
              onChange={(e) =>
                controller.edit({ source: e.target.checked ? current : null }, current)
              }
            />
            <Link2 size={14} aria-hidden="true" />
            <span>{source?.label ?? current?.label}</span>
          </label>
        )}
        {warning && (
          <p role="alert" className="side-notes-warning">
            {warning}
          </p>
        )}
        {error && (
          <p role="alert" className="side-notes-error">
            {error}
          </p>
        )}
        {locked && <Button onClick={() => controller.restore()}>重试</Button>}
      </div>
      <footer className="side-notes-footer">
        {saved && note ? (
          <Button
            variant="ghost"
            onClick={() => navigation.navigate("/knowledge?note=" + encodeURIComponent(saved.id))}
          >
            <Check size={14} aria-hidden="true" />
            已保存 · 打开笔记
            <ArrowUpRight size={14} aria-hidden="true" />
          </Button>
        ) : (
          <span role="status">
            {busy ? "正在保存…" : !warning && (draft.title || draft.body) ? "已暂存草稿" : ""}
          </span>
        )}
        <Button
          variant="primary"
          title={`${shortcut}+Enter`}
          disabled={!canSave}
          onClick={() => void controller.save()}
        >
          {draft.target ? "追加到笔记" : "保存笔记"}
        </Button>
      </footer>
    </aside>
  );
}
