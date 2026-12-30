import { useLayoutEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  ChevronDown,
  Copy,
  Highlighter,
  MessageSquarePlus,
  Quote,
  X,
} from "lucide-react";
import type { ReaderLocator } from "@folio/reader-core";
import { reader } from "../state/store";
import { inks } from "./useReaderMarks";
import "./selection-tools.css";

export function SelectionTools(props: {
  locator: ReaderLocator;
  onNote: (locator: ReaderLocator) => void;
  onQuickSave?: (() => void) | undefined;
  openNote?: (() => void) | undefined;
  openCollection?: (() => void) | undefined;
  onNotice: (text: string) => void;
  onDismiss: () => void;
  busy: boolean;
}) {
  const [palette, setPalette] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = bar.current;
    const pane = element?.closest(".reader-main");
    if (!element || !pane) return;
    const position = () => {
      const selection = window.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return;
      const bounds = pane.getBoundingClientRect();
      const range = selection.getRangeAt(0).getBoundingClientRect();
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      const x = Math.max(
        bounds.left + 4 + width / 2,
        Math.min(bounds.right - 4 - width / 2, range.left + range.width / 2),
      );
      const y = range.top - height - 12;
      // Native touch selection handles occupy both ends of the quote.
      const touch = matchMedia("(pointer: coarse)").matches;
      const top = bounds.top + 60;
      const bottom = bounds.bottom - height - 76;
      element.style.left = (touch ? bounds.left + bounds.width / 2 : x) + "px";
      element.style.top =
        (touch
          ? range.bottom + 38 < bottom
            ? bottom
            : top
          : Math.max(top, Math.min(bottom, y >= top ? y : range.bottom + 12))) + "px";
      element.style.bottom = "auto";
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(pane);
    observer.observe(element);
    document.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("scroll", position, true);
    };
  }, [props.locator]);
  const highlight = (ink: keyof typeof inks) => {
    reader.addAnnotation("", props.locator, ink);
    props.onDismiss();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.locator.textAnchor?.exact ?? "");
      props.onDismiss();
      props.onNotice("已复制选段");
    } catch {
      props.onNotice("无法访问剪贴板，请使用系统复制");
    }
  };
  return (
    <div
      ref={bar}
      className="reader-selection-capture reader-selection-actions"
      role="group"
      aria-label="选段操作"
      onPointerDown={(event) => event.preventDefault()}
    >
      {palette ? (
        <>
          {(Object.keys(inks) as Array<keyof typeof inks>).map((ink) => (
            <button
              key={ink}
              data-ink={ink}
              aria-label={inks[ink] + "标记"}
              onClick={() => highlight(ink)}
            >
              <span />
              {inks[ink]}
            </button>
          ))}
          <button aria-label="返回选段操作" onClick={() => setPalette(false)}>
            <X size={16} />
          </button>
        </>
      ) : (
        <>
          <button
            title="高亮"
            aria-label="高亮"
            disabled={props.busy}
            onClick={() => highlight("amber")}
          >
            <Highlighter size={16} />
            <span>高亮</span>
          </button>
          <button
            aria-label="标记"
            title="选择高亮颜色"
            disabled={props.busy}
            onClick={() => setPalette(true)}
          >
            <span className="ink-picker" />
          </button>
          <button
            aria-label="写笔记"
            title="写批注"
            disabled={props.busy}
            onClick={() => {
              props.onNote(props.locator);
              props.onDismiss();
            }}
          >
            <MessageSquarePlus size={16} />
            <span>批注</span>
          </button>
          {props.onQuickSave && (
            <div className="reader-selection-save">
              <button
                className="reader-clip"
                aria-label="一键摘录"
                title="摘录到本书最近使用的笔记，首次摘录将新建笔记"
                disabled={props.busy}
                onClick={props.onQuickSave}
              >
                <Quote size={15} />
                {props.busy ? "…" : "摘录"}
              </button>
              <button
                className="reader-clip"
                aria-label="摘录到知识库"
                title="选择目标笔记或添加想法"
                disabled={props.busy}
                onClick={props.openNote}
              >
                <ChevronDown size={16} />
              </button>
            </div>
          )}
          <button
            aria-label="复制选段"
            title="复制选段"
            disabled={props.busy}
            onClick={() => void copy()}
          >
            <Copy size={16} />
          </button>
          {props.openCollection && (
            <button
              aria-label="加入资料集合"
              title="加入资料集合"
              disabled={props.busy}
              onClick={props.openCollection}
            >
              <BookmarkPlus size={16} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
