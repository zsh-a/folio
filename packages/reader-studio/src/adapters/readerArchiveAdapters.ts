import { attachReaderContent, type SectionContent } from "../content/readerContent";
import { epubIndex, epubIndexCache, type EpubIndexSource } from "./epubIndex";
import {
  BlobReader,
  Uint8ArrayReader,
  ZipReader,
  type Entry,
  type FileEntry,
} from "@zip.js/zip.js";
import type { ReaderBook, ReaderOpenInput, ReaderSection, ReaderTocItem } from "@folio/reader-core";
import { makeBook } from "./readerAdapterShared";
import { escapeHtml } from "./readerMarkup";
import { firstLocalElement, localName, metadataValue } from "./readerXml";
import { epubPageSide, epubRendition } from "./epubRendition";
import { archiveImage, comicImages } from "./archiveImages";
import {
  normalizeArchivePath,
  resolveArchivePath,
  readArchiveText,
  readEpubSection,
  revokeObjectUrls,
} from "./epubChapter";

export { openCbz } from "./archiveImages";

function entryMap(entries: ReadonlyArray<Entry>): Map<string, FileEntry> {
  return new Map(
    entries
      .filter((entry): entry is FileEntry => !entry.directory)
      .map((entry) => [normalizeArchivePath(entry.filename), entry]),
  );
}

function archiveDirectory(path: string): string {
  return normalizeArchivePath(path).split("/").slice(0, -1).join("/");
}

function directChildren(element: Element, name: string): ReadonlyArray<Element> {
  return [...element.children].filter((child) => localName(child) === name);
}

function manifestHasProperty(properties: string, property: string): boolean {
  return properties
    .split(/\s+/u)
    .some((candidate) => candidate.toLocaleLowerCase() === property.toLocaleLowerCase());
}

function tocTarget(
  base: string,
  target: string | null,
  sectionsByHref: ReadonlyMap<string, ReaderSection>,
): { href?: string; sectionId?: string } {
  if (target === null || target.trim() === "") return {};
  const href = resolveArchivePath(base, target);
  const section = sectionsByHref.get(href);
  const hash = target.indexOf("#");
  return {
    href: hash < 0 ? href : `${href}${target.slice(hash)}`,
    ...(section === undefined ? {} : { sectionId: section.id }),
  };
}

function tocItem(
  id: string,
  label: string,
  target: { href?: string; sectionId?: string },
  children: ReadonlyArray<ReaderTocItem>,
): ReaderTocItem {
  return {
    id,
    label: label.trim() || "未命名条目",
    ...(target.sectionId === undefined ? {} : { sectionId: target.sectionId }),
    ...(target.href === undefined ? {} : { href: target.href }),
    ...(children.length === 0 ? {} : { children }),
  };
}

function parseEpubNavItems(
  list: Element,
  base: string,
  sectionsByHref: ReadonlyMap<string, ReaderSection>,
  prefix: string,
): ReadonlyArray<ReaderTocItem> {
  return directChildren(list, "li").flatMap((item, index) => {
    const anchor =
      directChildren(item, "a")[0] ??
      [...item.getElementsByTagName("*")].find((element) => localName(element) === "a");
    const nested = directChildren(item, "ol")[0];
    const children =
      nested === undefined
        ? []
        : parseEpubNavItems(nested, base, sectionsByHref, `${prefix}.${index + 1}`);
    const label = anchor?.textContent?.replace(/\s+/gu, " ").trim() ?? "";
    const target = tocTarget(base, anchor?.getAttribute("href") ?? null, sectionsByHref);
    if (label === "" && children.length === 0) return [];
    return [tocItem(`${prefix}.${index + 1}`, label, target, children)];
  });
}

function parseEpubNav(
  raw: string,
  navPath: string,
  sectionsByHref: ReadonlyMap<string, ReaderSection>,
): ReadonlyArray<ReaderTocItem> {
  const document = new DOMParser().parseFromString(raw, "text/html");
  const nav =
    [...document.getElementsByTagName("*")].find((element) => {
      if (localName(element) !== "nav") return false;
      const type = `${element.getAttribute("epub:type") ?? ""} ${element.getAttribute("type") ?? ""}`;
      return /(?:^|\s)toc(?:\s|$)/iu.test(type);
    }) ?? [...document.getElementsByTagName("*")].find((element) => localName(element) === "nav");
  const list =
    nav === undefined
      ? undefined
      : (directChildren(nav, "ol")[0] ??
        [...nav.getElementsByTagName("*")].find((element) => localName(element) === "ol"));
  return list === undefined
    ? []
    : parseEpubNavItems(list, archiveDirectory(navPath), sectionsByHref, "toc");
}

function parseNcxItems(
  container: Element,
  base: string,
  sectionsByHref: ReadonlyMap<string, ReaderSection>,
  prefix: string,
): ReadonlyArray<ReaderTocItem> {
  return directChildren(container, "navPoint").flatMap((point, index) => {
    const label =
      firstLocalElement(point, "navLabel")?.textContent?.replace(/\s+/gu, " ").trim() ?? "";
    const content = firstLocalElement(point, "content");
    const target = tocTarget(base, content?.getAttribute("src") ?? null, sectionsByHref);
    const children = parseNcxItems(point, base, sectionsByHref, `${prefix}.${index + 1}`);
    if (label === "" && children.length === 0) return [];
    return [tocItem(`${prefix}.${index + 1}`, label, target, children)];
  });
}

async function epubToc(
  files: ReadonlyMap<string, FileEntry>,
  manifest: ReadonlyMap<
    string,
    { id: string; href: string; mediaType: string; properties: string }
  >,
  sections: ReadonlyArray<ReaderSection>,
): Promise<ReadonlyArray<ReaderTocItem>> {
  const sectionsByHref = new Map(
    sections.flatMap((section) =>
      section.href === undefined ? [] : [[section.href, section] as const],
    ),
  );
  const navItem = [...manifest.values()].find((item) =>
    manifestHasProperty(item.properties, "nav"),
  );
  if (navItem !== undefined) {
    const entry = files.get(navItem.href);
    if (entry !== undefined) {
      try {
        const items = parseEpubNav(await readArchiveText(entry), navItem.href, sectionsByHref);
        if (items.length > 0) return items;
      } catch {
        // A malformed navigation document should not make the publication unreadable.
      }
    }
  }
  const ncxItem = [...manifest.values()].find(
    (item) => item.mediaType.toLocaleLowerCase() === "application/x-dtbncx+xml",
  );
  if (ncxItem === undefined) return [];
  const entry = files.get(ncxItem.href);
  if (entry === undefined) return [];
  try {
    const document = new DOMParser().parseFromString(
      await readArchiveText(entry),
      "application/xml",
    );
    const navMap = firstLocalElement(document, "navMap");
    return navMap === undefined
      ? []
      : parseNcxItems(navMap, archiveDirectory(ncxItem.href), sectionsByHref, "toc");
  } catch {
    return [];
  }
}

async function epubPackage(entries: Entry[]) {
  const files = entryMap(entries);
  const container = files.get("META-INF/container.xml");
  if (container === undefined) throw new Error("EPUB 缺少 META-INF/container.xml");
  const containerDocument = new DOMParser().parseFromString(
    await readArchiveText(container),
    "application/xml",
  );
  const rootfile = [...containerDocument.getElementsByTagName("*")].find(
    (element) => localName(element) === "rootfile",
  );
  const packagePath = rootfile?.getAttribute("full-path");
  if (!packagePath) throw new Error("EPUB 未找到 OPF package");
  const packageEntry = files.get(normalizeArchivePath(packagePath));
  if (packageEntry === undefined) throw new Error(`EPUB OPF 不存在：${packagePath}`);
  const packageDocument = new DOMParser().parseFromString(
    await readArchiveText(packageEntry),
    "application/xml",
  );
  const packageBase = normalizeArchivePath(packagePath).split("/").slice(0, -1).join("/");
  const manifest = new Map<
    string,
    { id: string; href: string; mediaType: string; properties: string }
  >();
  for (const element of [...packageDocument.getElementsByTagName("*")].filter(
    (candidate) => localName(candidate) === "item",
  )) {
    const id = element.getAttribute("id");
    const href = element.getAttribute("href");
    if (id && href)
      manifest.set(id, {
        id,
        href: resolveArchivePath(packageBase, href),
        mediaType: element.getAttribute("media-type") ?? "",
        properties: element.getAttribute("properties") ?? "",
      });
  }
  return { files, manifest, packageDocument };
}

/** Open just the jacket, never extract a cover as part of opening a publication. */
export async function archiveCover(file: File, format: "epub" | "cbz", signal: AbortSignal) {
  const reader = new ZipReader(new BlobReader(file));
  try {
    const entries = await reader.getEntries();
    signal.throwIfAborted();
    if (format === "cbz") return await archiveImage(comicImages(entries)[0], signal);
    const { files, manifest } = await epubPackage(entries);
    const cover =
      [...manifest.values()].find((item) => item.properties.includes("cover-image")) ??
      [...manifest.values()].find(
        (item) => item.mediaType.startsWith("image/") && /cover/iu.test(item.href),
      );
    return cover ? await archiveImage(files.get(cover.href), signal) : undefined;
  } finally {
    await reader.close();
  }
}

export async function openEpub(
  input: ReaderOpenInput,
  source?: EpubIndexSource & { onPreview?: ((book: ReaderBook) => void) | undefined },
): Promise<ReaderBook> {
  input.signal?.throwIfAborted();
  const cache = await epubIndexCache(source);
  input.signal?.throwIfAborted();
  // Many small XHTML files in a compact archive otherwise require thousands
  // of asynchronous Blob reads. Keep warm and large archives file-backed.
  const reader = new ZipReader(
    !cache?.data && input.file.size <= 2 * 1024 * 1024
      ? new Uint8ArrayReader(new Uint8Array(await input.file.arrayBuffer()))
      : new BlobReader(input.file),
  );
  const allocatedUrls: string[] = [];
  let succeeded = false;
  let deferred = false;
  try {
    const { files, packageDocument, manifest } = await epubPackage(await reader.getEntries());
    const spine = firstLocalElement(packageDocument, "spine");
    const spineItems = spine ? directChildren(spine, "itemref") : [];
    const chapters = spineItems.flatMap((ref) => {
      const item = manifest.get(ref.getAttribute("idref") ?? "");
      if (!item || !files.has(item.href)) return [];
      return [{ item, pageSide: epubPageSide(ref.getAttribute("properties")) }];
    });
    const expandedSize = [...files.values()].reduce(
      (sum, entry) => sum + entry.uncompressedSize,
      0,
    );
    deferred =
      expandedSize >= 256 * 1024 ||
      spineItems.length > 32 ||
      [...manifest.values()].some((item) => item.mediaType.startsWith("image/"));
    const title = metadataValue(packageDocument, "title");
    const preview = (section: ReaderSection, image?: FileEntry) => {
      // Only share the first leaf, never the live ZIP or a partial table of
      // contents with the library. The real publication owns the archive.
      const opening = image
        ? attachReaderContent([{ ...section, kind: "image" }], {
            read: async () => ({ text: "" }),
            image: (_i, _j, signal) => archiveImage(image, signal),
          })
        : [{ ...section, html: undefined }];
      source?.onPreview?.(makeBook(input, opening, title ? { title } : {}));
    };
    const index = deferred
      ? await epubIndex(
          files,
          chapters,
          cache,
          input.signal,
          source?.onPreview ? preview : undefined,
        )
      : undefined;
    const sections: ReaderSection[] = index?.sections ?? [];
    let comic = index?.comic ?? true;
    if (!index) {
      for (const [order, { item, pageSide }] of chapters.entries()) {
        const chapter = await readEpubSection(files, item, order, true, input.signal);
        allocatedUrls.push(...chapter.urls);
        comic &&= chapter.imageOnly;
        sections.push(
          pageSide && chapter.imageEntries.length === 1
            ? { ...chapter.section, pageSide }
            : chapter.section,
        );
      }
    }
    if (sections.length === 0) throw new Error("EPUB spine 没有可读章节");

    const toc = await epubToc(files, manifest, sections);

    const author = metadataValue(packageDocument, "creator");
    const language = metadataValue(packageDocument, "language");
    const publicationSections = index
      ? attachReaderContent(sections, {
          budget: { bytes: 48 * 1024 * 1024, entries: 16 },
          image(position, imageIndex, signal) {
            const href = index.rows[position]?.images[imageIndex];
            return archiveImage(href === undefined ? undefined : files.get(href), signal);
          },
          async read(position, signal, purpose): Promise<SectionContent> {
            if (purpose === "text" && index.rows[position]!.imageOnly) return { text: "" };
            const metadata = sections[position]!;
            const chapter = await readEpubSection(
              files,
              chapters[position]!.item,
              metadata.order,
              purpose === "display",
              signal,
            );
            return {
              text: chapter.section.text,
              html: chapter.section.html,
              images: chapter.images,
              bytes: chapter.bytes,
              dispose: () => revokeObjectUrls(chapter.urls),
            };
          },
          dispose: () => {
            void reader.close().catch(() => {});
          },
        })
      : sections;
    const book = makeBook(input, publicationSections, {
      ...(title === undefined ? {} : { title }),
      ...(author === undefined ? {} : { author }),
      ...(language === undefined ? {} : { language }),
      ...(toc.length === 0 ? {} : { toc }),
    });
    succeeded = true;
    const meta = (property: string) =>
      [...packageDocument.getElementsByTagName("*")]
        .find((node) => node.getAttribute("property") === property)
        ?.textContent?.trim();
    return {
      ...book,
      rendition: epubRendition(
        meta("rendition:layout"),
        spine?.getAttribute("page-progression-direction"),
        meta("rendition:spread"),
        comic,
      ),
    };
  } finally {
    if (!succeeded) revokeObjectUrls(allocatedUrls);
    if (!succeeded || !deferred) await reader.close();
  }
}

function docxBlockText(element: Element): string {
  let text = "";
  for (const descendant of element.getElementsByTagName("*")) {
    const name = localName(descendant);
    if (name === "t") text += descendant.textContent ?? "";
    else if (name === "tab") text += "\t";
    else if (name === "br" || name === "cr") text += "\n";
  }
  return text.replace(/\u00a0/gu, " ").trim();
}

function docxHeadingLevel(paragraph: Element): number | undefined {
  const style = [...paragraph.getElementsByTagName("*")]
    .find((element) => localName(element) === "pStyle")
    ?.getAttribute("w:val")
    ?.trim();
  const match = /^heading([1-6])$/iu.exec(style ?? "");
  return match === null ? undefined : Number(match[1]);
}

function docxTableText(table: Element): string {
  const rows = [...table.getElementsByTagName("*")].filter(
    (element) => localName(element) === "tr",
  );
  return rows
    .map((row) =>
      [...row.getElementsByTagName("*")]
        .filter((element) => localName(element) === "tc")
        .map((cell) => docxBlockText(cell))
        .join("\t"),
    )
    .filter(Boolean)
    .join("\n");
}

/** WordprocessingML is a ZIP package; keep the first adapter text-first and
 * deliberately omit drawings instead of creating broken external URLs. */
export async function openDocx(input: ReaderOpenInput): Promise<ReaderBook> {
  const reader = new ZipReader(new BlobReader(input.file));
  try {
    const entries = await reader.getEntries();
    const files = entryMap(entries);
    const documentEntry = files.get("word/document.xml");
    if (documentEntry === undefined) throw new Error("DOCX 缺少 word/document.xml");
    const document = new DOMParser().parseFromString(
      await readArchiveText(documentEntry),
      "application/xml",
    );
    if (document.querySelector("parsererror")) throw new Error("DOCX XML 无法解析");
    const body = firstLocalElement(document, "body");
    if (body === undefined) throw new Error("DOCX 没有可读正文");
    const sections: ReaderSection[] = [];
    let firstHeading: string | undefined;
    for (const block of body.children) {
      if (input.signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const kind = localName(block);
      const text = kind === "tbl" ? docxTableText(block) : docxBlockText(block);
      if (!text) continue;
      const headingLevel = kind === "p" ? docxHeadingLevel(block) : undefined;
      if (headingLevel !== undefined && firstHeading === undefined) firstHeading = text;
      const label =
        headingLevel !== undefined
          ? text
          : kind === "tbl"
            ? `表格 ${sections.length + 1}`
            : `段落 ${sections.length + 1}`;
      const escaped = escapeHtml(text).replace(/\n/gu, "<br />");
      sections.push({
        id: `docx:${sections.length + 1}`,
        order: sections.length,
        label,
        kind: "text",
        text,
        html:
          headingLevel === undefined
            ? `<p>${escaped}</p>`
            : `<h${headingLevel}>${escaped}</h${headingLevel}>`,
      });
    }
    if (sections.length === 0) throw new Error("DOCX 没有可读正文");

    const coreEntry = files.get("docProps/core.xml");
    let title: string | undefined;
    let author: string | undefined;
    let language: string | undefined;
    if (coreEntry !== undefined) {
      const core = new DOMParser().parseFromString(
        await readArchiveText(coreEntry),
        "application/xml",
      );
      title = firstLocalElement(core, "title")?.textContent?.trim() || undefined;
      author = firstLocalElement(core, "creator")?.textContent?.trim() || undefined;
      language = firstLocalElement(core, "language")?.textContent?.trim() || undefined;
    }
    const metadata: { title?: string; author?: string; language?: string } = {};
    const resolvedTitle = title ?? firstHeading;
    if (resolvedTitle !== undefined) metadata.title = resolvedTitle;
    if (author !== undefined) metadata.author = author;
    if (language !== undefined) metadata.language = language;
    return makeBook(input, sections, metadata);
  } finally {
    await reader.close();
  }
}
