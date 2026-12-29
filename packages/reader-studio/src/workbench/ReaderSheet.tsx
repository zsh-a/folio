import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cycleDialogFocus, useAdaptiveLayout, useModalViewport } from "@folio/react";

/**
 * Native top-layer modality: inert background, focus containment and restoration.
 * 常驻 dialog 由 open 驱动——进入/退出都走 @starting-style + allow-discrete 动效;
 * 退出期间保留最后一帧内容,动效结束后再卸载。
 */
export function ReaderSheet(props: {
  open: boolean;
  children: ReactNode;
  onClose: () => void;
  labelId: string;
  className?: string;
  desktopInline?: boolean;
  keepMounted?: boolean;
  fallbackFocus?: () => HTMLElement | null;
}) {
  const layout = useAdaptiveLayout();
  const inline = layout === "expanded" && props.desktopInline === true;
  const ref = useRef<HTMLDialogElement>(null);
  useModalViewport(ref, props.open);
  const triggerRef = useRef<HTMLElement | null>(null);
  const frozenRef = useRef<ReactNode>(null);
  const [settled, setSettled] = useState(true);
  if (props.open && props.children != null) frozenRef.current = props.children;

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog === null || !props.open) return;
    triggerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSettled(false);
    return () => {
      dialog.close();
      const trigger = triggerRef.current?.getClientRects().length
        ? triggerRef.current
        : props.fallbackFocus?.();
      trigger?.focus({ preventScroll: true });
      // A removed book can still be connected during layout-effect cleanup.
      // Recheck after the DOM commit, without moving focus out of a new modal.
      queueMicrotask(() => {
        if (dialog.open || triggerRef.current?.getClientRects().length) return;
        const fallback = props.fallbackFocus?.();
        const activeDialog = document.activeElement?.closest("dialog:modal");
        if (fallback?.isConnected && (!activeDialog || activeDialog.contains(fallback)))
          fallback.focus({ preventScroll: true });
      });
    };
  }, [props.open]);

  // Keep the same editor, caret and scroll container while changing native modality.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !props.open) return;
    const present = () => {
      const focused = dialog.ownerDocument.activeElement;
      const resume = focused instanceof HTMLElement && dialog.contains(focused) ? focused : null;
      if (dialog.open) dialog.close();
      if (inline) dialog.show();
      else dialog.showModal();
      resume?.focus({ preventScroll: true });
    };
    // A nested rename or backup confirmation must stay on top during a resize.
    const nested = dialog.querySelector("dialog:modal");
    if (nested) {
      nested.addEventListener("close", present, { once: true });
      return () => nested.removeEventListener("close", present);
    }
    present();
  }, [props.open, inline]);

  // 退出动效结束后卸载内容;transitionend 提前到达则提前卸载,计时兜底。
  useEffect(() => {
    if (props.open) return;
    const timer = window.setTimeout(() => setSettled(true), 400);
    return () => window.clearTimeout(timer);
  }, [props.open]);

  const content =
    props.open || props.keepMounted ? props.children : settled || inline ? null : frozenRef.current;
  return (
    <dialog
      ref={ref}
      className={`reader-modal-layer ${props.className ?? "reader-mobile-sheet-layer"}`}
      data-presentation={
        inline
          ? "inline"
          : layout === "medium"
            ? "drawer"
            : layout === "compact"
              ? "sheet"
              : "popover"
      }
      aria-labelledby={props.labelId}
      aria-hidden={!props.open}
      inert={!props.open}
      onTransitionEnd={(event) => {
        if (!props.open && event.target === event.currentTarget) setSettled(true);
      }}
      onKeyDown={inline ? undefined : cycleDialogFocus}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        props.onClose();
      }}
      onClick={(event) => {
        if (!inline && event.target === event.currentTarget) props.onClose();
      }}
    >
      {content}
    </dialog>
  );
}
