import { expect, it, vi } from "vitest";
import { ImageCache, readerImage, releaseReaderImages } from "../src/content/imageVariants";
import {
  attachReaderContent,
  readSectionImage,
  releaseReaderContent,
  sectionContentReady,
} from "../src/content/readerContent";
import { createDemoBook } from "../src/state/model";

it("charges decoded pixels plus encoded bytes and evicts the least recently used variant", () => {
  const cache = new ImageCache(802);
  const entry = { blob: new Blob(["x"]), width: 10, height: 10 };
  cache.put("a", entry);
  cache.put("b", entry);
  expect(cache.get("a")).toBe(entry);
  cache.put("c", entry);
  expect(cache.get("b")).toBeUndefined();
  cache.put("huge", { ...entry, width: 4096 });
  expect(cache.get("huge")).toBeUndefined();
  expect(cache.get("a")).toBe(entry);
  expect(cache.get("c")).toBe(entry);
});

it("reads one picture in a chapter without subscribing to or materializing its full content", async () => {
  const book = createDemoBook();
  const read = vi.fn();
  const image = vi.fn(async () => new Blob(["picture"]));
  const sections = attachReaderContent(book.sections, { read, image });
  const signal = new AbortController().signal;
  await readSectionImage(sections[0]!, 5, signal);
  expect(image).toHaveBeenCalledWith(0, 5, signal);
  expect(read).not.toHaveBeenCalled();
  expect(sectionContentReady(sections[0]!)).toBe(false);
  releaseReaderContent({ ...book, sections });
  await expect(readSectionImage(sections[0]!, 5, signal)).rejects.toThrow("出版物已关闭");
});

it("drops obsolete background requests before opening the source and lets zoom bypass them", async () => {
  const abort = new AbortController();
  const page = new AbortController();
  let done!: () => void;
  const wait = new Promise<void>((resolve) => {
    done = resolve;
  });
  const first = readerImage(
    "a",
    "p1",
    256,
    async () => {
      await wait;
      return undefined;
    },
    page.signal,
  );
  const read = vi.fn();
  const pending = readerImage("a", "p2", 256, read, abort.signal);
  const rejected = expect(pending).rejects.toThrow();
  abort.abort();
  await rejected;
  expect(read).not.toHaveBeenCalled();
  const original = new Blob(["original"]);
  try {
    await expect(readerImage("a", "p2", 0, async () => original, page.signal)).resolves.toBe(
      original,
    );
  } finally {
    done();
    await first;
  }
});

it("reuses a fitted image, isolates zoom, and drops only the released book", async () => {
  const data = atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  );
  const png = new Blob([Uint8Array.from(data, (c) => c.charCodeAt(0))], { type: "image/png" });
  const load = vi.fn(async () => png);
  const read = (id: string, edge = 1024) =>
    readerImage(id, "p1", edge, load, new AbortController().signal);
  await read("a");
  await read("a");
  await read("ab");
  expect(load).toHaveBeenCalledTimes(2);
  await read("a", 0);
  expect(load).toHaveBeenCalledTimes(3);
  releaseReaderImages("a");
  await read("a");
  await read("ab");
  expect(load).toHaveBeenCalledTimes(4);
  releaseReaderImages("a");
  releaseReaderImages("ab");
});
