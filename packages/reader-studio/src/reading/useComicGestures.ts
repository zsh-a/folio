import { useLayoutEffect, useRef, type RefObject } from "react";

interface Options {
  zoom: number;
  setZoom: (scale: number) => void;
  rtl: boolean;
  continuous: boolean;
  step: (delta: number) => void;
  toggle: () => void;
  interact: () => void;
  disabled: boolean;
}
type Point = { x: number; y: number };
const tapSlop = 12;

export function comicGesture(
  { zoom, rtl, continuous }: Pick<Options, "zoom" | "rtl" | "continuous">,
  position: number,
  dx: number,
  dy: number,
  elapsed: number,
) {
  const forward = rtl ? -1 : 1;
  if (Math.hypot(dx, dy) <= tapSlop && elapsed < 450) {
    if (zoom > 1 || (position > 0.3 && position < 0.7)) return "toggle";
    return position < 0.5 ? -forward : forward;
  }
  if (
    !continuous &&
    zoom === 1 &&
    elapsed < 900 &&
    Math.abs(dx) >= 55 &&
    Math.abs(dx) > Math.abs(dy) * 1.35
  ) {
    return dx < 0 ? forward : -forward;
  }
  return null;
}

function isControl(event: Event) {
  return (
    event.target instanceof Element &&
    event.target.closest("button,input,a,textarea,select,[role=button]")
  );
}

function capture(root: HTMLElement, point: Point) {
  // A finger may land in the gutter between pages. Pin the nearest page,
  // not a fraction of the estimated height of an entire virtual strip.
  let page: HTMLElement | undefined;
  let distance = Infinity;
  for (const item of root.querySelectorAll<HTMLElement>("[data-comic-index]")) {
    const rect = item.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const delta = Math.hypot(
      Math.max(rect.left - point.x, 0, point.x - rect.right),
      Math.max(rect.top - point.y, 0, point.y - rect.bottom),
    );
    if (delta < distance) {
      page = item;
      distance = delta;
      if (!delta) break;
    }
  }
  if (!page) return;
  const rect = page.getBoundingClientRect();
  return {
    index: Number(page.dataset.comicIndex),
    x: (point.x - rect.left) / rect.width,
    y: (point.y - rect.top) / rect.height,
    point,
  };
}

type Anchor = NonNullable<ReturnType<typeof capture>>;
function restore(root: HTMLElement, anchor: Anchor) {
  const page = root.querySelector<HTMLElement>(`[data-comic-index="${anchor.index}"]`);
  if (!page) return;
  const rect = page.getBoundingClientRect();
  root.scrollBy({
    left: rect.left + rect.width * anchor.x - anchor.point.x,
    top: rect.top + rect.height * anchor.y - anchor.point.y,
    behavior: "instant",
  });
}

function pinchPoints({ touches }: TouchEvent) {
  const [a, b] = touches;
  if (!a || !b) return;
  return {
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
    distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  };
}

const clampZoom = (scale: number) => Math.min(4, Math.max(1, scale));

export function useComicGestures(viewport: RefObject<HTMLDivElement | null>, options: Options) {
  const latest = useRef(options);
  latest.current = options;
  const pending = useRef<Anchor | undefined>(undefined);
  const commit = (root: HTMLElement, scale: number, anchor?: Anchor) => {
    scale = clampZoom(scale);
    if (scale === latest.current.zoom) {
      if (anchor) restore(root, anchor);
      return;
    }
    pending.current = anchor;
    latest.current.setZoom(scale);
  };
  useLayoutEffect(() => {
    if (viewport.current && pending.current) restore(viewport.current, pending.current);
    pending.current = undefined;
  }, [viewport, options.zoom]);

  useLayoutEffect(() => {
    const root = viewport.current;
    if (!root || options.disabled) return;

    let start:
      | { id: number; x: number; y: number; left: number; top: number; time: number }
      | undefined;
    let tap: Point | undefined;
    let tapTimer = 0;
    const clearTap = () => {
      window.clearTimeout(tapTimer);
      tap = undefined;
    };

    // Preview the entire spread during a pinch or wheel burst. Rendering at
    // the new resolution happens once on release, not for every input sample.
    let preview:
      | { layer: HTMLElement; anchor: Anchor; scale: number; distance?: number }
      | undefined;
    let wheelTimer = 0;
    const begin = (point: Point) => {
      const layer = root.firstElementChild;
      const anchor = capture(root, point);
      if (!(layer instanceof HTMLElement) || !anchor) return;
      const rect = layer.getBoundingClientRect();
      layer.style.transformOrigin = `${point.x - rect.left}px ${point.y - rect.top}px`;
      preview = { layer, anchor, scale: latest.current.zoom };
    };
    const update = (scale: number, dx = 0, dy = 0) => {
      if (!preview) return;
      preview.scale = clampZoom(scale);
      preview.layer.style.transform = `translate(${dx}px,${dy}px) scale(${preview.scale / latest.current.zoom})`;
    };
    const finish = (apply: boolean, dx = 0, dy = 0) => {
      window.clearTimeout(wheelTimer);
      if (!preview) return;
      const { layer, anchor, scale } = preview;
      preview = undefined;
      layer.style.transform = "";
      layer.style.transformOrigin = "";
      if (apply && layer.isConnected) {
        anchor.point.x += dx;
        anchor.point.y += dy;
        commit(root, scale, anchor);
      }
    };
    const wheel = (event: WheelEvent) => {
      if (isControl(event) || preview?.distance) return;
      clearTap();
      latest.current.interact();
      if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      if (!preview) begin({ x: event.clientX, y: event.clientY });
      if (!preview) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? root.clientHeight : 1;
      update(preview.scale * Math.exp(-event.deltaY * unit * 0.002));
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => finish(true), 120);
    };
    const touchStart = (event: TouchEvent) => {
      const points = pinchPoints(event);
      if (!points || isControl(event)) return;
      event.preventDefault();
      clearTap();
      start = undefined;
      finish(false);
      moveX = moveY = 0;
      begin(points);
      if (preview) preview.distance = points.distance;
    };
    let moveX = 0;
    let moveY = 0;
    const touchMove = (event: TouchEvent) => {
      if (!preview?.distance) return;
      const points = pinchPoints(event);
      if (!points) return;
      event.preventDefault();
      moveX = points.x - preview.anchor.point.x;
      moveY = points.y - preview.anchor.point.y;
      update((latest.current.zoom * points.distance) / preview.distance, moveX, moveY);
    };
    const touchEnd = (event: TouchEvent) => {
      if (!preview?.distance) return;
      finish(event.type !== "touchcancel", moveX, moveY);
    };

    const down = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0 || isControl(event)) {
        start = undefined;
        clearTap();
        return;
      }
      finish(false);
      if (tap) window.clearTimeout(tapTimer);
      latest.current.interact();
      start = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        left: root.scrollLeft,
        top: root.scrollTop,
        time: performance.now(),
      };
      if (event.pointerType === "mouse") {
        event.preventDefault();
        root.focus({ preventScroll: true });
        root.setPointerCapture(event.pointerId);
      }
    };
    const move = (event: PointerEvent) => {
      if (
        !start ||
        event.pointerId !== start.id ||
        event.pointerType !== "mouse" ||
        latest.current.zoom <= 1
      )
        return;
      root.scrollLeft = start.left + start.x - event.clientX;
      root.scrollTop = start.top + start.y - event.clientY;
    };
    const cancel = () => {
      start = undefined;
      clearTap();
    };
    const up = (event: PointerEvent) => {
      if (!start || start.id !== event.pointerId) return;
      const origin = start;
      start = undefined;
      const point = { x: event.clientX, y: event.clientY };
      const action = comicGesture(
        latest.current,
        (point.x - root.getBoundingClientRect().left) / root.clientWidth,
        point.x - origin.x,
        point.y - origin.y,
        performance.now() - origin.time,
      );
      const double = tap && Math.hypot(tap.x - point.x, tap.y - point.y) < 28;
      clearTap();
      if (action === null) return;
      if (Math.hypot(point.x - origin.x, point.y - origin.y) > tapSlop) {
        if (action !== "toggle") latest.current.step(action);
      } else if (double) {
        commit(root, latest.current.zoom > 1 ? 1 : 2, capture(root, point));
      } else {
        tap = point;
        tapTimer = window.setTimeout(() => {
          tap = undefined;
          if (action === "toggle") latest.current.toggle();
          else latest.current.step(action);
        }, 265);
      }
    };
    const key = (event: KeyboardEvent) => {
      if (
        event.target !== root ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        latest.current.zoom > 1
      )
        return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      cancel();
      latest.current.interact();
      latest.current.step((event.key === "ArrowLeft") === latest.current.rtl ? 1 : -1);
    };
    const controller = new AbortController();
    const { signal } = controller;
    root.addEventListener("pointerdown", down, { signal });
    root.addEventListener("pointermove", move, { signal });
    root.addEventListener("pointercancel", cancel, { signal });
    root.addEventListener("pointerup", up, { signal });
    root.addEventListener("keydown", key, { signal });
    root.addEventListener("wheel", wheel, { passive: false, signal });
    root.addEventListener("touchstart", touchStart, { passive: false, signal });
    root.addEventListener("touchmove", touchMove, { passive: false, signal });
    root.addEventListener("touchend", touchEnd, { signal });
    root.addEventListener("touchcancel", touchEnd, { signal });
    return () => {
      controller.abort();
      clearTap();
      finish(false);
    };
  }, [viewport, options.disabled]);

  return (scale: number) => {
    const root = viewport.current;
    if (!root) return;
    options.interact();
    const rect = root.getBoundingClientRect();
    commit(
      root,
      scale,
      capture(root, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }),
    );
  };
}
