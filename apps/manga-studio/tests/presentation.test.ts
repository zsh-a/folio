import { describe, expect, it } from "vitest";
import type { TextRegion } from "../src/project/model";
import { needsReview, regionFontSize } from "../src/workbench/mangaPresentation";

const region: TextRegion = {
  id: "a",
  label: "BUBBLE 01",
  x: 0,
  y: 0,
  width: 30,
  height: 10,
  rotation: 0,
  writingMode: "horizontal-tb",
  sourceText: "はい",
  translatedText: "好的",
  confidence: 0.4,
  status: "needs-review",
};

describe("manga region presentation", () => {
  it("scales lettering with the page and fits long lines into the bubble", () => {
    const page = { width: 880, height: 1240 };
    const size = regionFontSize(region, page, { fontSize: 1 });
    const scan = regionFontSize(region, { width: 3520, height: 4960 }, { fontSize: 1 });
    expect(scan / size).toBeCloseTo(4);
    const long = { ...region, translatedText: "这是一句比较长的译文放在同一行里" };
    const fitted = regionFontSize(long, page, { fontSize: 1 });
    expect(fitted * 16).toBeLessThanOrEqual(0.3 * page.width);
    expect(regionFontSize(region, page, { fontSize: 0.7 })).toBeLessThan(size);
  });

  it("stops asking for a check once someone has edited the text", () => {
    expect(needsReview(region)).toBe(true);
    expect(needsReview({ ...region, status: "reviewed" })).toBe(false);
    expect(needsReview({ ...region, confidence: 0.9 })).toBe(false);
  });
});
