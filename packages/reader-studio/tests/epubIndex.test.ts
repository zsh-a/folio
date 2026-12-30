import { describe, expect, it, vi } from "vitest";
import { BlobReader, BlobWriter, TextReader, ZipReader, ZipWriter } from "@zip.js/zip.js";
import { MemoryStore } from "@folio/storage-opfs";
import { epubIndex, epubIndexCache } from "../src/adapters/epubIndex";
import * as chapters from "../src/adapters/epubChapter";

const spine = ["a.xhtml", "b.xhtml"].map((href) => ({
  item: { href, mediaType: "application/xhtml+xml" },
  pageSide: "left" as const,
}));
const hash = "5".repeat(64);
async function fixture() {
  const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
  for (const name of ["a.xhtml", "b.xhtml", "cover.jpg"]) {
    await writer.add(name, new TextReader("test"), { level: 0 });
  }
  const archive = new ZipReader(new BlobReader(await writer.close()));
  const files = new Map(
    (await archive.getEntries())
      .filter((entry) => !entry.directory)
      .map((entry) => [entry.filename, entry]),
  );
  const describe = vi
    .spyOn(chapters, "readEpubSection")
    .mockImplementation(async (_, item, order) => ({
      section: {
        id: "epub:" + item.href,
        href: item.href,
        order,
        kind: "text",
        label: "Section " + order,
        text: order ? "Text" : "",
        pageAspectRatio: 2 / 3,
      },
      imageOnly: order === 0,
      imageEntries: order ? [] : [files.get("cover.jpg")!],
      urls: [],
      images: [],
      bytes: 0,
    }));
  const source = { store: new MemoryStore(), hash };
  return {
    files,
    source,
    describe,
    async close() {
      describe.mockRestore();
      await archive.close();
    },
  };
}

describe("rebuildable EPUB spine", () => {
  it("reuses descriptors without retaining body markup or decoded images", async () => {
    const f = await fixture();
    try {
      const first = await epubIndex(f.files, spine, await epubIndexCache(f.source));
      const restored = await epubIndex(f.files, spine, await epubIndexCache(f.source));
      expect(restored).toEqual(first);
      expect(restored.comic).toBe(false);
      expect(restored.sections[0]).toMatchObject({
        id: "epub:a.xhtml",
        pageSide: "left",
        contentInfo: { imageCount: 1 },
        pageAspectRatio: 2 / 3,
      });
      expect(restored.sections[1]).toMatchObject({
        label: "Section 1",
        text: "",
        contentInfo: { textLength: 4 },
      });
      expect(restored.rows[0]?.images).toEqual(["cover.jpg"]);
      expect(f.describe).toHaveBeenCalledTimes(2);
      await epubIndex(f.files, spine, await epubIndexCache({ ...f.source, hash: "d".repeat(64) }));
      expect(f.describe).toHaveBeenCalledTimes(4);
    } finally {
      await f.close();
    }
  });

  it("rebuilds on stale order, corrupt cache or a mismatched resource", async () => {
    const f = await fixture();
    try {
      await epubIndex(f.files, spine, await epubIndexCache(f.source));
      const key = (await f.source.store.list())[0]!;
      await f.source.store.put(key, new Uint8Array([0xff]));
      await epubIndex(f.files, spine, await epubIndexCache(f.source));
      const reversed = await epubIndex(
        f.files,
        [...spine].reverse(),
        await epubIndexCache(f.source),
      );
      expect(reversed.sections[0]?.href).toBe("b.xhtml");
      const raw = new TextEncoder().encode(
        JSON.stringify({
          hash,
          chapters: reversed.rows.map((row) => ({ ...row, images: ["missing"] })),
        }),
      );
      await f.source.store.put(key, raw);
      const repaired = await epubIndex(
        f.files,
        [...spine].reverse(),
        await epubIndexCache(f.source),
      );
      expect(repaired.rows[0]?.images).toEqual(["cover.jpg"]);
      expect(f.describe).toHaveBeenCalledTimes(8);
    } finally {
      await f.close();
    }
  });

  it("does not publish a cancelled index", async () => {
    const f = await fixture();
    const controller = new AbortController();
    try {
      controller.abort();
      await expect(
        epubIndex(f.files, spine, await epubIndexCache(f.source), controller.signal),
      ).rejects.toMatchObject({
        name: "AbortError",
      });
      expect(f.describe).not.toHaveBeenCalled();
      expect(await f.source.store.list()).toEqual([]);
    } finally {
      await f.close();
    }
  });
});
