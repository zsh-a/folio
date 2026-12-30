import { describe, expect, it } from "vitest";
import { comicGesture } from "../src/reading/useComicGestures";

describe("comic gestures", () => {
  const normal = { zoom: 1, continuous: false, rtl: false };
  const rtl = { ...normal, rtl: true };
  const zoomed = { ...normal, zoom: 2 };
  const strip = { ...normal, continuous: true };

  it("maps a tap and an opposite swipe to the same logical page", () => {
    for (const options of [normal, rtl]) {
      const next = options.rtl ? -1 : 1;
      expect(comicGesture(options, 0.92, 0, 1, 80)).toBe(next);
      expect(comicGesture(options, 0.1, -120, 12, 240)).toBe(next);
      expect(comicGesture(options, 0.1, 0, 0, 80)).toBe(-next);
      expect(comicGesture(options, 0.9, 120, 12, 240)).toBe(-next);
      expect(comicGesture(options, 0.49, 0, 1, 80)).toBe("toggle");
    }
  });

  it("does not interpret zoomed panning, vertical scrolling or a hold as navigation", () => {
    expect(comicGesture(strip, 0.9, -110, 8, 100)).toBeNull();
    expect(comicGesture(normal, 0.9, -110, 96, 100)).toBeNull();
    expect(comicGesture(normal, 0.9, 0, 22, 100)).toBeNull();
    expect(comicGesture(normal, 0.9, 0, 0, 650)).toBeNull();
    expect(comicGesture(zoomed, 0.9, -110, 1, 120)).toBeNull();
    expect(comicGesture(zoomed, 0.9, 0, 1, 100)).toBe("toggle");
  });
});
