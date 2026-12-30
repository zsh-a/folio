import type { ReaderBook } from "@folio/reader-core";
import type { ThumbnailSource } from "../content/imageVariants";
import { readerRuntime } from "../runtime/readerRuntimeCore";

// Only the UI knows about the current runtime. A parser worker must never
// initialize the database and a custom snapshot is not a canonical source.
export function thumbnailSource(book: ReaderBook, key: string): ThumbnailSource | undefined {
  const hash = book.source.ref?.hash;
  const runtime = readerRuntime();
  if (!runtime || runtime.closing || runtime.disposed || !hash || book.preserveSectionSnapshot)
    return;
  return { store: runtime.binary, hash, key: "thumb-v1-" + key };
}
