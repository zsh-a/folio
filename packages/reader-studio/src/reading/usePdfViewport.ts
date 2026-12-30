import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createLocator, type ReaderBook } from "@folio/reader-core";
import { getReaderState, reader } from "../state/store";
import { setPdfMode, setPdfZoom } from "./pdfPreferences";
import { measurePdfContent } from "./pdfContentFit";
import { readerProbeTopOffset } from "./readingPosition";

export function fitPdfPage(width: number, height: number, aspectRatio: number): number {
  if (width <= 0 || height <= 0 || aspectRatio <= 0) return 1;
  return Math.max(0.01, Math.min(1, (height * aspectRatio) / width));
}

export function usePdfViewport(root: RefObject<HTMLDivElement | null>, ratio: number) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = root.current;
    const scroll = element?.closest<HTMLElement>(".reader-reading-scroll");
    if (!element || !scroll) return;
    const measure = () => {
      const footer = scroll.closest(".reader-reading-frame")?.querySelector(".reader-mobile-nav");
      const height = Math.max(
        1,
        scroll.clientHeight -
          readerProbeTopOffset(scroll) -
          (footer?.getBoundingClientRect().height ?? 0) -
          12,
      );
      const width = element.clientWidth;
      // A zoomed page grows toward the right. Retain the reading column's
      // right margin so a pointer anchor can pan equally in either direction.
      const gutter = Math.max(0, (scroll.clientWidth - width) / 2);
      element.style.setProperty("--pdf-pan-gutter", `${gutter}px`);
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(scroll);
    const studio = scroll.closest(".reader-studio");
    const mutations = new MutationObserver(measure);
    if (studio) mutations.observe(studio, { attributes: true, attributeFilter: ["class"] });
    window.visualViewport?.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      mutations.disconnect();
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [root]);
  return fitPdfPage(size.width, size.height, ratio);
}

/** Pinch previews use a compositor transform; commit one render when fingers lift. */
export function usePdfGestures(
  root: RefObject<HTMLDivElement | null>,
  book: ReaderBook,
  zoom: number,
  changeZoom: (value: number, center?: number) => void,
) {
  const latest = useRef({ zoom, changeZoom });
  latest.current = { zoom, changeZoom };
  useEffect(() => {
    const element = root.current;
    const scroll = element?.closest<HTMLElement>(".reader-reading-scroll");
    if (!element || !scroll) return;
    let gesture: {
      distance: number;
      zoom: number;
      scale: number;
      point: { x: number; y: number };
      canvas: HTMLElement;
      sectionId: string;
      x: number;
      y: number;
    } | null = null;
    let lastTap: { time: number; x: number; y: number } | undefined;
    let start: { x: number; y: number } | undefined;
    let suppressClick = false;
    let clickTimer = 0;
    let frame = 0;
    const blockClick = () => {
      window.dispatchEvent(new Event("folio-reader-pdf-gesture"));
      suppressClick = true;
      window.clearTimeout(clickTimer);
      clickTimer = window.setTimeout(() => {
        suppressClick = false;
      }, 400);
    };
    const click = (event: MouseEvent) => {
      if (suppressClick && (event.target as Element).closest(".reader-pdf-canvas-shell")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const capture = (point: { x: number; y: number }, canvas: HTMLElement) => {
      const rect = canvas.getBoundingClientRect();
      return {
        canvas,
        point,
        sectionId: canvas.closest<HTMLElement>("[data-reader-section]")!.dataset.readerSection!,
        x: (point.x - rect.left) / rect.width,
        y: (point.y - rect.top) / rect.height,
      };
    };
    const commit = (anchor: ReturnType<typeof capture>, next: number, center?: number) => {
      const section = book.sections.find((s) => s.id === anchor.sectionId);
      if (!section) return;
      latest.current.changeZoom(next, center);
      const sequence = getReaderState().navigationSequence;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (
          getReaderState().activeSectionId === null ||
          getReaderState().activeBookId !== book.id ||
          getReaderState().navigationSequence !== sequence
        )
          return;
        // Switching from a cropped viewport to manual zoom replaces the clip wrapper.
        const target = anchor.canvas.isConnected
          ? anchor.canvas
          : root.current?.querySelector<HTMLElement>(
              `[data-reader-section="${CSS.escape(section.id)}"] .reader-pdf-canvas-shell`,
            );
        if (!target) return;
        const rect = target.getBoundingClientRect();
        const bounds = scroll.getBoundingClientRect();
        const x =
          center ?? anchor.x + (bounds.left + bounds.width * 0.5 - anchor.point.x) / rect.width;
        const y =
          anchor.y + (bounds.top + readerProbeTopOffset(scroll) - anchor.point.y) / rect.height;
        reader.seekLocator({
          ...createLocator(section, Math.max(0, Math.min(1, y))),
          pageAnchor: { x, y },
        });
      });
    };
    const smartZoom = (canvas: HTMLElement, point: { x: number; y: number }) => {
      const anchor = capture(point, canvas);
      if (canvas.closest(".reader-pdf-crop")) {
        setPdfZoom("width");
        return;
      }
      if (latest.current.zoom > 1.01) {
        commit(anchor, 1);
        return;
      }
      const content = measurePdfContent(canvas);
      if (root.current?.dataset.compact && root.current.dataset.mode === "original" && content) {
        setPdfMode("smart");
        return;
      }
      commit(anchor, content?.zoom ?? 2, content?.center);
    };
    const mouseDown = (event: MouseEvent) => {
      // A double click in the page margins can select the nearest text line
      // even when the pointer is well outside it. Preserve native word selection
      // on actual text, but keep blank paper available for smart zoom.
      const target = event.target as Element;
      if (
        event.detail === 2 &&
        event.button === 0 &&
        target.closest(".reader-pdf-canvas-shell") &&
        !target.closest("a,button,input,select,span[role='presentation']")
      )
        event.preventDefault();
    };
    const doubleClick = (event: MouseEvent) => {
      const target = event.target as Element;
      const canvas = target.closest<HTMLElement>(".reader-pdf-canvas-shell");
      if (
        suppressClick ||
        event.button !== 0 ||
        !canvas ||
        target.closest("a,button,input,select,span[role='presentation']") ||
        window.getSelection()?.isCollapsed === false
      )
        return;
      event.preventDefault();
      blockClick();
      smartZoom(canvas, { x: event.clientX, y: event.clientY });
    };
    // Preview each trackpad burst in the compositor. A full relayout and
    // re-render happens only when the wheel settles, anchored at the pointer.
    let wheel: { anchor: ReturnType<typeof capture>; zoom: number; sequence: number } | undefined;
    let wheelTimer = 0;
    const finishWheel = (apply: boolean) => {
      window.clearTimeout(wheelTimer);
      if (!wheel) return;
      const { anchor, zoom, sequence } = wheel;
      wheel = undefined;
      anchor.canvas.style.transform = "";
      anchor.canvas.style.transformOrigin = "";
      if (
        apply &&
        anchor.canvas.isConnected &&
        getReaderState().navigationSequence === sequence &&
        getReaderState().activeBookId === book.id
      )
        commit(anchor, zoom);
    };
    const wheelZoom = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey) || gesture || !event.deltaY) return;
      const target = event.target as Element;
      const canvas = target.closest<HTMLElement>(".reader-pdf-canvas-shell");
      if (!canvas || target.closest("a,button,input,select")) return;
      event.preventDefault();
      event.stopPropagation();
      if (window.getSelection()?.isCollapsed === false) return;
      if (!wheel) {
        wheel = {
          anchor: capture({ x: event.clientX, y: event.clientY }, canvas),
          zoom: latest.current.zoom,
          sequence: getReaderState().navigationSequence,
        };
      }
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroll.clientHeight : 1;
      const factor = Math.exp(Math.max(-0.5, Math.min(0.5, -event.deltaY * unit * 0.002)));
      wheel.zoom = Math.max(0.1, Math.min(4, wheel.zoom * factor));
      const { anchor } = wheel;
      anchor.canvas.style.transformOrigin = `${anchor.x * 100}% ${anchor.y * 100}%`;
      anchor.canvas.style.transform = `scale(${wheel.zoom / latest.current.zoom})`;
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => finishWheel(true), 120);
    };
    const touchStart = (event: TouchEvent) => {
      finishWheel(false);
      const touch = event.touches[0];
      if (!touch) return;
      const canvas = (event.target as Element).closest<HTMLElement>(".reader-pdf-canvas-shell");
      if (!canvas || (event.target as Element).closest("a,button,input,select")) return;
      start = { x: touch.clientX, y: touch.clientY };
      if (event.touches.length !== 2) return;
      event.preventDefault();
      const second = event.touches[1]!;
      const point = {
        x: (touch.clientX + second.clientX) / 2,
        y: (touch.clientY + second.clientY) / 2,
      };
      if (window.getSelection()?.isCollapsed === false) return;
      gesture = {
        ...capture(point, canvas),
        distance: Math.max(
          1,
          Math.hypot(touch.clientX - second.clientX, touch.clientY - second.clientY),
        ),
        zoom: canvas.getBoundingClientRect().width / Math.max(1, element.clientWidth),
        scale: 1,
      };
      blockClick();
    };
    const touchMove = (event: TouchEvent) => {
      if (!gesture || event.touches.length !== 2) return;
      event.preventDefault();
      const [a, b] = event.touches;
      const next = Math.max(
        0.1,
        Math.min(
          4,
          (gesture.zoom * Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY)) /
            gesture.distance,
        ),
      );
      gesture.scale = next / gesture.zoom;
      gesture.canvas.style.transformOrigin = `${gesture.x * 100}% ${gesture.y * 100}%`;
      gesture.canvas.style.transform = `scale(${gesture.scale})`;
      blockClick();
    };
    const touchEnd = (event: TouchEvent) => {
      if (gesture) {
        event.preventDefault();
        const value = gesture;
        gesture = null;
        value.canvas.style.transform = "";
        value.canvas.style.transformOrigin = "";
        if (event.type !== "touchcancel") commit(value, value.zoom * value.scale);
        blockClick();
        lastTap = undefined;
        start = undefined;
        return;
      }
      const touch = event.changedTouches[0];
      if (
        event.type === "touchcancel" ||
        !touch ||
        !start ||
        event.touches.length ||
        Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 12
      ) {
        lastTap = undefined;
        return;
      }
      const canvas = (event.target as Element).closest<HTMLElement>(".reader-pdf-canvas-shell");
      if (
        !canvas ||
        (event.target as Element).closest("a,button") ||
        window.getSelection()?.isCollapsed === false
      )
        return;
      const time = performance.now();
      if (
        lastTap &&
        time - lastTap.time < 300 &&
        Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y) < 28
      ) {
        event.preventDefault();
        blockClick();
        smartZoom(canvas, { x: touch.clientX, y: touch.clientY });
        lastTap = undefined;
      } else lastTap = { time, x: touch.clientX, y: touch.clientY };
    };
    element.addEventListener("wheel", wheelZoom, { passive: false });
    element.addEventListener("mousedown", mouseDown);
    element.addEventListener("dblclick", doubleClick);
    element.addEventListener("touchstart", touchStart, { passive: false });
    element.addEventListener("touchmove", touchMove, { passive: false });
    element.addEventListener("touchend", touchEnd, { passive: false });
    element.addEventListener("touchcancel", touchEnd, { passive: false });
    element.addEventListener("click", click, true);
    return () => {
      finishWheel(false);
      element.removeEventListener("wheel", wheelZoom);
      element.removeEventListener("mousedown", mouseDown);
      element.removeEventListener("dblclick", doubleClick);
      element.removeEventListener("touchstart", touchStart);
      element.removeEventListener("touchmove", touchMove);
      element.removeEventListener("touchend", touchEnd);
      element.removeEventListener("touchcancel", touchEnd);
      element.removeEventListener("click", click, true);
      cancelAnimationFrame(frame);
      window.clearTimeout(clickTimer);
      if (gesture) {
        gesture.canvas.style.transform = "";
        gesture.canvas.style.transformOrigin = "";
      }
    };
  }, [root, book]);
}
