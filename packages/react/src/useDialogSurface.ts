import { useLayoutEffect, useRef, type RefObject } from "react";

export type FocusTarget = { readonly current: HTMLElement | null };

/** Switching native top-layer modes must not remount an active editor. */
export function useDialogSurface(
  ref: RefObject<HTMLDialogElement | null>,
  open: boolean,
  popover: boolean,
  initialFocus?: FocusTarget,
  anchor?: FocusTarget,
) {
  const origin = useRef<HTMLElement | null>(null);
  const resume = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    const active = el.ownerDocument.activeElement;
    if (!origin.current && active instanceof HTMLElement) origin.current = active;
    const position = () => {
      const target = anchor?.current ?? origin.current;
      const rect = target?.getBoundingClientRect();
      const gap = 8;
      const { offsetWidth: w, offsetHeight: h } = el;
      const x = rect && rect.width ? rect.right - w : (innerWidth - w) / 2;
      const y =
        rect && rect.height
          ? rect.bottom + h + gap * 2 <= innerHeight
            ? rect.bottom + gap
            : rect.top - h - gap
          : (innerHeight - h) / 2;
      el.style.setProperty("--panel-x", Math.max(gap, Math.min(x, innerWidth - w - gap)) + "px");
      el.style.setProperty("--panel-y", Math.max(gap, Math.min(y, innerHeight - h - gap)) + "px");
    };
    let observer: ResizeObserver | undefined;
    if (popover) {
      el.popover = "auto";
      el.showPopover();
      position();
      observer = new ResizeObserver(position);
      observer.observe(el);
      window.addEventListener("resize", position);
      window.addEventListener("scroll", position, true);
    } else {
      el.showModal();
    }
    const focus = resume.current ?? initialFocus?.current;
    if (focus?.isConnected) focus.focus({ preventScroll: true });
    else if (popover) el.focus({ preventScroll: true });
    return () => {
      const focused = el.ownerDocument.activeElement;
      resume.current = focused instanceof HTMLElement && el.contains(focused) ? focused : null;
      if (popover) {
        observer?.disconnect();
        window.removeEventListener("resize", position);
        window.removeEventListener("scroll", position, true);
        if (el.matches(":popover-open")) el.hidePopover();
        el.removeAttribute("popover");
      } else if (el.open) el.close();
    };
  }, [ref, open, popover, initialFocus, anchor]);

  // Restore focus after the native surface closes, never during a layout switch.
  useLayoutEffect(() => {
    if (!open) return;
    return () => {
      const trigger = origin.current;
      const doc = trigger?.ownerDocument;
      if (trigger?.isConnected && (doc?.activeElement === doc?.body || resume.current))
        trigger.focus({ preventScroll: true });
      resume.current = null;
      origin.current = null;
    };
  }, [open]);
}
