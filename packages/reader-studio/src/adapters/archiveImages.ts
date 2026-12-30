import { BlobReader, BlobWriter, ZipReader, type Entry, type FileEntry } from "@zip.js/zip.js";
import type { ReaderOpenInput, ReaderSection } from "@folio/reader-core";
import { attachReaderContent } from "../content/readerContent";
import { makeBook } from "./readerAdapterShared";
import { publicationImageSize } from "./publicationStyles";

const IMAGE_EXTENSIONS = /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/iu;

function archiveMime(path: string): string {
  const extension = path.split(".").pop()?.toLocaleLowerCase() ?? "";
  if (extension === "svg") return "image/svg+xml";
  if (extension === "webp") return "image/webp";
  if (extension === "gif") return "image/gif";
  if (extension === "png") return "image/png";
  if (extension === "avif") return "image/avif";
  if (extension === "bmp") return "image/bmp";
  return "image/jpeg";
}

export function comicImages(entries: Entry[]) {
  return entries
    .filter(
      (entry): entry is FileEntry => !entry.directory && IMAGE_EXTENSIONS.test(entry.filename),
    )
    .sort((a, b) => a.filename.localeCompare(b.filename, undefined, { numeric: true }));
}

export async function archiveImage(
  entry: FileEntry | undefined,
  signal?: AbortSignal,
): Promise<Blob> {
  if (!entry) throw new Error("找不到这张图片");
  signal?.throwIfAborted();
  const blob = await entry.getData(
    new BlobWriter(archiveMime(entry.filename)),
    signal ? { signal } : {},
  );
  signal?.throwIfAborted();
  return blob;
}

/** ZIP size is not a useful upper bound on decoded pixels, even in a short comic. */
export async function openCbz(input: ReaderOpenInput) {
  const reader = new ZipReader(new BlobReader(input.file));
  try {
    const images = comicImages(await reader.getEntries());
    input.signal?.throwIfAborted();
    if (!images.length) throw new Error("CBZ 中没有可读图片");
    const sections = images.map((entry, order): ReaderSection => ({
      id: `page-${order + 1}`,
      order,
      label: `Page ${String(order + 1).padStart(3, "0")}`,
      kind: "image",
      text: "",
      imageAlt: entry.filename,
      contentInfo: { textLength: `Page ${order + 1}`.length, imageCount: 1 },
    }));
    return makeBook(
      input,
      attachReaderContent(sections, {
        budget: { bytes: 48 * 1024 * 1024, entries: 12 },
        image(index, _, signal) {
          return archiveImage(images[index], signal);
        },
        async read(index, signal, purpose) {
          const text = `Page ${index + 1}`;
          if (purpose === "text") return { text };
          const blob = await archiveImage(images[index], signal);
          const size = await publicationImageSize(blob);
          signal.throwIfAborted();
          const imageUrl = URL.createObjectURL(blob);
          return {
            text,
            imageUrl,
            bytes: (size?.width ?? 1000) * (size?.height ?? 1400) * 4 + blob.size,
            dispose: () => URL.revokeObjectURL(imageUrl),
          };
        },
        dispose: () => {
          void reader.close().catch(() => {});
        },
      }),
    );
  } catch (error) {
    await reader.close();
    throw error;
  }
}
