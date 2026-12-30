import { TextWriter, type FileEntry } from "@zip.js/zip.js";
import type { ReaderSection } from "@folio/reader-core";
import { sanitizeHtml } from "./readerMarkup";
import { localName } from "./readerXml";
import { archiveImage } from "./archiveImages";
import { applyPublicationStyles, publicationImageSize } from "./publicationStyles";

export function normalizeArchivePath(path: string): string {
  const parts: string[] = [];
  for (const part of path.replaceAll("\\", "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

export function resolveArchivePath(base: string, target: string): string {
  const raw = target.split("#")[0] ?? "";
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // A malformed href should simply remain unresolved, never abort the whole book.
  }
  return normalizeArchivePath(`${base}/${decoded}`);
}

export function revokeObjectUrls(urls: ReadonlyArray<string>): void {
  for (const url of urls) URL.revokeObjectURL(url);
}

export async function readArchiveText(entry: FileEntry): Promise<string> {
  return entry.getData(new TextWriter());
}

export async function readEpubSection(
  files: Map<string, FileEntry>,
  item: { href: string },
  order: number,
  resources: boolean,
  signal?: AbortSignal,
): Promise<{
  section: ReaderSection;
  urls: string[];
  images: string[];
  imageEntries: FileEntry[];
  bytes: number;
}> {
  const entry = files.get(item.href)!;
  const allocatedUrls: string[] = [];
  const imageEntries: FileEntry[] = [];
  const imageResources = new Map<string, { url: string; width?: number; height?: number }>();
  try {
    signal?.throwIfAborted();
    const rawDocument = new DOMParser().parseFromString(await readArchiveText(entry), "text/html");
    const chapterBase = item.href.split("/").slice(0, -1).join("/");
    for (const style of rawDocument.querySelectorAll("style, link[rel=stylesheet]")) {
      const path = style.getAttribute("href");
      const resource = path === null ? undefined : files.get(resolveArchivePath(chapterBase, path));
      applyPublicationStyles(
        rawDocument,
        resource ? await readArchiveText(resource) : (style.textContent ?? ""),
      );
    }
    // Fixed-layout comics often wrap a single raster page in an SVG image.
    // Resolve it through the same local resource pipeline as ordinary img.
    for (const svg of rawDocument.querySelectorAll("svg")) {
      const embedded = svg.querySelectorAll("image");
      if (embedded.length !== 1 || svg.querySelector("path, text, rect, circle, polygon")) continue;
      const source = embedded[0]?.getAttribute("href") ?? embedded[0]?.getAttribute("xlink:href");
      if (!source) continue;
      const image = rawDocument.createElement("img");
      image.setAttribute("src", source);
      image.setAttribute("alt", svg.querySelector("title")?.textContent ?? "");
      svg.replaceWith(image);
    }
    const parsed = sanitizeHtml(rawDocument.documentElement.outerHTML);
    const title = parsed.title ?? `Chapter ${order + 1}`;
    const htmlDocument = new DOMParser().parseFromString(parsed.html, "text/html");
    for (const image of htmlDocument.querySelectorAll("img[src], svg image")) {
      const attribute = localName(image) === "image" ? "href" : "src";
      const source = image.getAttribute(attribute) ?? image.getAttribute("xlink:href");
      if (!source) continue;
      const imageEntry = files.get(resolveArchivePath(chapterBase, source));
      if (imageEntry === undefined) {
        image.removeAttribute(attribute);
        image.removeAttribute("xlink:href");
        continue;
      }
      // Comic pages address individual resources without loading all images in this chapter.
      if (attribute === "src") imageEntries.push(imageEntry);
      if (!resources) continue;
      let resource = imageResources.get(imageEntry.filename);
      if (!resource) {
        const blob = await archiveImage(imageEntry, signal);
        const url = URL.createObjectURL(blob);
        allocatedUrls.push(url);
        resource = { url, ...(await publicationImageSize(blob)) };
        imageResources.set(imageEntry.filename, resource);
      }
      image.setAttribute(attribute, resource.url);
      image.removeAttribute("xlink:href");
      image.setAttribute("data-reader-resource", imageEntry.filename);
      image.setAttribute("loading", "lazy");
      image.setAttribute("decoding", "async");
      if (resource.width && resource.height) {
        if (!image.hasAttribute("width")) image.setAttribute("width", String(resource.width));
        if (!image.hasAttribute("height")) image.setAttribute("height", String(resource.height));
      }
    }
    const section: ReaderSection = {
      // href is the semantic identity; keep it in the id so a refreshed
      // spine/order does not strand a saved Locator.
      id: `epub:${item.href}`,
      order,
      label: title,
      kind: "text",
      text: parsed.text,
      html: htmlDocument.body?.innerHTML ?? parsed.html,
      href: item.href,
    };
    signal?.throwIfAborted();
    const images = [...htmlDocument.querySelectorAll<HTMLImageElement>("img[src]")].map((image) =>
      image.getAttribute("src")!,
    );
    const imageBytes = [...imageResources.values()].reduce(
      (sum, image) => sum + (image.width ?? 1000) * (image.height ?? 1400) * 4,
      0,
    );
    return {
      section,
      urls: allocatedUrls,
      images,
      imageEntries,
      bytes: imageBytes + (section.text.length + (section.html?.length ?? 0)) * 2,
    };
  } catch (error) {
    revokeObjectUrls(allocatedUrls);
    throw error;
  }
}
