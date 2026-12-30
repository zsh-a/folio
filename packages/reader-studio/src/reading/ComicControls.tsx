import { Button, ChoiceSelect, IconButton, Input, Switch } from "@folio/react";
import type { ReaderBook } from "@folio/reader-core";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronLeft, ChevronRight, Images, Minus, Plus, SlidersHorizontal, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { ComicLayout, ReaderSettings } from "../state/model";
import { useReader } from "../state/useReader";
import { ReaderSheet } from "../workbench/ReaderSheet";
import { ReaderSearchBar } from "../navigation/ReaderSearchBar";
import { ReaderHistoryBar } from "../navigation/ReaderHistoryBar";
import { ReaderJumpBack } from "../navigation/ReaderJumpBack";
import { useReaderMobile } from "../workbench/useReaderMobile";
import { ComicImage, type ComicPage } from "./ComicImage";

export type ComicPreferences = NonNullable<ReaderSettings["books"]>[string];
type Panel = "settings" | "pages" | null;
interface Controls {
  book: ReaderBook;
  pages: ComicPage[];
  current: number;
  start: number;
  end: number;
  layout: ComicLayout;
  fit: "page" | "width";
  rtl: boolean;
  crop: boolean;
  cover: boolean;
  zoom: number;
  panel: Panel;
  setPanel: (panel: Panel) => void;
  patch: (p: ComicPreferences) => void;
  toggle: () => void;
  step: (delta: number) => void;
  jump: (i: number) => void;
  onZoom: (scale: number) => void;
}
const layouts = [
  { value: "single", label: "单页" },
  { value: "spread", label: "双页" },
  { value: "scroll", label: "连续" },
  { value: "strip", label: "条漫" },
] as const;

function Preferences({ layout, fit, rtl, crop, cover, patch, zoom, onZoom }: Controls) {
  return (
    <div className="comic-options">
      <div role="group" aria-label="漫画布局" className="comic-layout">
        {layouts.map(({ value, label }) => (
          <Button
            key={value}
            variant="ghost"
            aria-pressed={layout === value}
            onClick={() => patch({ comicLayout: value })}
          >
            {label}
          </Button>
        ))}
      </div>
      {layout === "spread" && (
        <div className="comic-pair-option">
          <label>
            封面单页
            <Switch checked={cover} onCheckedChange={(coverAlone) => patch({ coverAlone })} />
          </label>
          <p>宽屏并排显示，横幅独占一页。切换封面单页可调整配对。</p>
        </div>
      )}
      <div>
        <span>阅读方向</span>
        <ChoiceSelect
          label="漫画阅读方向"
          value={rtl ? "rtl" : "ltr"}
          options={[
            { value: "ltr", label: "从左向右" },
            { value: "rtl", label: "从右向左" },
          ]}
          onValueChange={(direction) => patch({ direction })}
        />
      </div>
      {layout !== "strip" && (
        <div>
          <span>画面适配</span>
          <ChoiceSelect
            label="漫画画面适配"
            value={fit}
            options={[
              { value: "page", label: "适合整页" },
              { value: "width", label: "适合宽度" },
            ]}
            onValueChange={(fit) => patch({ fit })}
          />
        </div>
      )}
      <label>
        自动裁边
        <Switch checked={crop} onCheckedChange={(comicCrop) => patch({ comicCrop })} />
      </label>
      <div>
        <span>缩放</span>
        <div className="comic-zoom">
          <IconButton
            label="缩小漫画"
            disabled={zoom <= 1}
            onClick={() => onZoom(Math.max(1, zoom - 0.5))}
          >
            <Minus size={16} />
          </IconButton>
          <output aria-label="漫画缩放比例">{Math.round(zoom * 100)}%</output>
          <IconButton
            label="放大漫画"
            disabled={zoom >= 4}
            onClick={() => onZoom(Math.min(4, zoom + 0.5))}
          >
            <Plus size={16} />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

function Gallery({ current, pages, book, jump, setPanel }: Controls) {
  const ref = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState(String(current + 1));
  const rows = useVirtualizer({
    count: Math.ceil(pages.length / 3),
    estimateSize: () => 160,
    getScrollElement: () => ref.current,
    overscan: 1,
  });
  useLayoutEffect(() => {
    rows.scrollToIndex(Math.floor(current / 3), { align: "center" });
  }, [rows, current]);
  const open = (i: number) => {
    jump(i);
    setPanel(null);
  };
  return (
    <>
      <form
        className="comic-jump"
        onSubmit={(e) => {
          e.preventDefault();
          const target = Number(input);
          if (Number.isInteger(target) && target >= 1 && target <= pages.length) open(target - 1);
        }}
      >
        <Input
          aria-label="跳到页码"
          type="number"
          inputMode="numeric"
          enterKeyHint="go"
          min={1}
          max={pages.length}
          required
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <span>/ {pages.length} 页</span>
        <Button type="submit" variant="primary">
          跳转
        </Button>
      </form>
      <div ref={ref} className="reader-comic-thumbnails">
        <div style={{ height: rows.getTotalSize(), position: "relative" }}>
          {rows.getVirtualItems().map((row) => (
            <div className="comic-thumb-row" key={row.key} style={{ top: row.start }}>
              {pages.slice(3 * row.index, 3 * row.index + 3).map((page, n) => {
                const index = 3 * row.index + n;
                return (
                  <button
                    type="button"
                    key={index}
                    aria-current={index === current ? "page" : undefined}
                    aria-label={`前往漫画第 ${index + 1} 页`}
                    onClick={() => open(index)}
                  >
                    <ComicImage book={book} page={page} position={index} edge={256} thumb alt="" />
                    <span>{index + 1}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function ComicControls(props: Controls) {
  const { start, end, rtl, pages, panel, setPanel, step, current, jump } = props;
  const mobile = useReaderMobile();
  const searching = useReader((state) => !!state.query.trim());
  const history = useReader(
    (state) => !!(state.navigationHistory.back.length || state.navigationHistory.forward.length),
  );
  const [preview, setPreview] = useState<number | null>(null);
  const sliding = useRef(false);
  const total = pages.length;
  const range =
    preview === null
      ? start === end
        ? String(start + 1)
        : `${start + 1}–${end + 1}`
      : String(preview);
  const label = `${range} / ${total} 页`;
  const Prev = rtl ? ChevronRight : ChevronLeft,
    Next = rtl ? ChevronLeft : ChevronRight;
  const close = () => setPanel(null);
  return (
    <>
      <button
        type="button"
        className="comic-counter"
        aria-label="显示漫画工具栏"
        onClick={props.toggle}
      >
        {range} / {total}
      </button>
      <div className="comic-dock">
        {!mobile && (history || searching) && <ReaderHistoryBar />}
        <nav
          aria-label={searching ? "搜索结果导航" : "漫画翻页"}
          className={`comic-navigation ${mobile ? "reader-mobile-nav" : ""} ${searching ? "is-search" : ""}`}
        >
          {mobile && searching ? (
            <ReaderSearchBar />
          ) : (
            <>
              <IconButton label="浏览漫画页" title="浏览漫画页" onClick={() => setPanel("pages")}>
                <Images size={18} />
              </IconButton>
              <div className="comic-steps" dir={rtl ? "rtl" : "ltr"}>
                <IconButton label="上一页" disabled={!start} onClick={() => step(-1)}>
                  <Prev size={18} />
                </IconButton>
                <button
                  className="comic-page-count"
                  aria-label={label}
                  type="button"
                  dir="ltr"
                  onClick={() => setPanel("pages")}
                >
                  {range}
                  <span> / {total}</span>
                </button>
                <IconButton label="下一页" disabled={end >= total - 1} onClick={() => step(1)}>
                  <Next size={18} />
                </IconButton>
              </div>
              <input
                aria-label="调整阅读进度"
                type="range"
                dir={rtl ? "rtl" : "ltr"}
                min="1"
                max={total}
                value={preview ?? current + 1}
                aria-valuetext={label}
                onChange={(e) => {
                  if (sliding.current) setPreview(e.currentTarget.valueAsNumber);
                  else jump(e.currentTarget.valueAsNumber - 1);
                }}
                onPointerDown={(e) => {
                  sliding.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerCancel={() => {
                  sliding.current = false;
                  setPreview(null);
                }}
                onPointerUp={(e) => {
                  sliding.current = false;
                  jump(e.currentTarget.valueAsNumber - 1);
                  setPreview(null);
                }}
              />
              <IconButton
                label="打开漫画画面设置"
                title="画面设置"
                onClick={() => setPanel("settings")}
              >
                <SlidersHorizontal size={18} />
              </IconButton>
            </>
          )}
          {mobile && <ReaderJumpBack />}
        </nav>
      </div>
      <ReaderSheet
        open={panel === "settings"}
        labelId="reader-comic-settings-title"
        onClose={close}
      >
        <section className="reader-mobile-sheet reader-comic-settings-sheet">
          <header className="comic-heading">
            <h2 id="reader-comic-settings-title">画面设置</h2>
            <IconButton label="关闭漫画画面设置" onClick={close}>
              <X size={17} />
            </IconButton>
          </header>
          <Preferences {...props} />
        </section>
      </ReaderSheet>
      <ReaderSheet open={panel === "pages"} labelId="reader-comic-pages-title" onClose={close}>
        <section className="reader-mobile-sheet reader-comic-pages-sheet">
          <header className="comic-heading">
            <h2 id="reader-comic-pages-title">浏览漫画页</h2>
            <IconButton label="关闭漫画页面" onClick={close}>
              <X size={17} />
            </IconButton>
          </header>
          {panel === "pages" && <Gallery {...props} />}
        </section>
      </ReaderSheet>
    </>
  );
}
