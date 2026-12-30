import { describe, expect, it } from "vitest";
import type { ReaderBook } from "@folio/reader-core";
import { epubPageSide, epubRendition } from "../src/adapters/epubRendition";
import { persistBook } from "../src/persistence/codec";
import { decodeReaderBackup } from "../src/persistence/readerBackup";
import { DEFAULT_READER_SETTINGS } from "../src/state/model";

const book: ReaderBook = {
  id: "comic",
  title: "Images",
  importedAt: 10,
  updatedAt: 10,
  tags: [],
  source: { format: "epub", name: "images.epub", mime: "application/epub+zip", size: 100 },
  rendition: epubRendition(undefined, "rtl", "landscape", true),
  sections: [
    {
      id: "epub:cover.xhtml",
      kind: "text",
      label: "封面",
      text: "",
      order: 0,
      contentInfo: { imageCount: 1, textLength: 0, readingWeight: 1000 },
      pageAspectRatio: 0.75,
      pageSide: "right",
    },
  ],
};

function decoded(input: unknown) {
  const hash = "a".repeat(64);
  return decodeReaderBackup({
    format: "folio-reader-backup",
    version: 1,
    createdAt: 1,
    books: [{ book: input, source: { hash, path: `sources/${hash}`, size: 100 } }],
    progressByBook: {},
    bookmarksByBook: {},
    annotationsByBook: {},
    settings: DEFAULT_READER_SETTINGS,
  }).books[0]!.book;
}

describe("EPUB reading metadata", () => {
  it("uses the page content for comics, not fixed layout alone", () => {
    expect(book.rendition).toEqual({
      layout: "reflowable",
      comic: true,
      direction: "rtl",
      spread: "both",
    });
    expect(epubRendition("pre-paginated", null, "none", false)).toEqual({
      layout: "pre-paginated",
      direction: "ltr",
      spread: "none",
      comic: false,
    });
  });
  it("retains physical sides even in a right-to-left book", () => {
    expect(epubPageSide("rendition:layout-pre-paginated page-spread-left")).toBe("left");
    expect(epubPageSide("page-spread-right")).toBe("right");
    expect(epubPageSide("rendition:page-spread-center")).toBe("center");
    expect(epubPageSide("not-page-spread-right")).toBeUndefined();
    const restored = decoded(persistBook(book));
    expect(restored.rendition).toEqual(book.rendition);
    expect(restored.sections[0]).toMatchObject({ pageSide: "right", pageAspectRatio: 0.75 });
  });
  it("projects only validated hints from backups", () => {
    const restored = decoded({
      ...book,
      rendition: { ...book.rendition, comic: "false", resource: "remote" },
      sections: [{ ...book.sections[0], pageSide: "up" }],
    });
    expect(restored.rendition).toEqual({ direction: "rtl", layout: "reflowable", spread: "both" });
    expect(restored.sections[0]?.pageSide).toBeUndefined();
    expect(decoded({ ...book, rendition: { direction: "up" } }).rendition).toBeUndefined();
  });
});
