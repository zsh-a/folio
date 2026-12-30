import { useEffect, useRef, useState } from "react";

/** Ignore discrete jumps and rotation. Downgrade only after two consecutive
 * fast scroll samples; delayed settling avoids oscillating every frame. */
export function useComicMotion(enabled: boolean) {
  const [fast, setFast] = useState(false);
  const movement = useRef({ time: 0, top: 0, count: 0, timer: 0 });
  useEffect(() => {
    const sample = movement.current;
    return () => window.clearTimeout(sample.timer);
  }, []);
  const sample = (top: number) => {
    if (!enabled) return;
    const state = movement.current;
    const now = performance.now();
    const elapsed = now - state.time;
    if (elapsed > 0 && elapsed < 100 && Math.abs(top - state.top) / elapsed > 2.5) {
      if (++state.count === 2) setFast(true);
    } else state.count = 0;
    state.time = now;
    state.top = top;
    if (state.count >= 2) {
      window.clearTimeout(state.timer);
      state.timer = window.setTimeout(() => {
        state.count = 0;
        setFast(false);
      }, 160);
    }
  };
  return { fast: enabled && fast, sample };
}
