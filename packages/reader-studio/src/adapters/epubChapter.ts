import { TextWriter, Uint8ArrayWriter, type FileEntry } from "@zip.js/zip.js";
import type { ReaderSection } from "@folio/reader-core";
import { safeUrl, sanitizeHtml } from "./readerMarkup";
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
  if (entry.uncompressedSize > 256 * 1024) return entry.getData(new TextWriter());
  return new TextDecoder().decode(
    await entry.getData(new Uint8ArrayWriter(), { useWebWorkers: false }),
  );
}

/** Only unwrap simple image containers. A path, overlay, transform or clip can
 * carry part of the page and must remain in the original document. */
function unwrapPageImages(document: Document) {
  let aspect: number | undefined;
  for (const svg of document.querySelectorAll("svg")) {
    const embedded = svg.querySelectorAll("image");
    if (
      embedded.length !== 1 ||
      svg.matches("[transform], [clip-path], [mask]") ||
      svg.querySelector(":not(image, title, desc, g), [transform], [clip-path], [mask]")
    )
      continue;
    const source = embedded[0]?.getAttribute("href") ?? embedded[0]?.getAttribute("xlink:href");
    if (!source) continue;
    const image = document.createElement("img");
    image.setAttribute("src", source);
    image.setAttribute("alt", svg.querySelector("title")?.textContent ?? "");
    const box = svg
      .getAttribute("viewBox")
      ?.trim()
      .split(/[\s,]+/u);
    if (box?.length === 4) {
      const width = Number(box[2]),
        height = Number(box[3]);
      if (width > 0 && height > 0 && Number.isFinite(width + height)) aspect = width / height;
    }
    svg.replaceWith(image);
  }
  return aspect;
}

/** The metadata pass only needs ordered ZIP entries for image-only pages.
 * Never expose raw markup from the shortcut: display still runs the sanitizer. */
function imageOnlyPage(
  document: Document,
  files: Map<string, FileEntry>,
  base: string,
  aspect: number | undefined,
) {
  const body = document.body;
  if (
    body.textContent?.trim() ||
    body.querySelector(":not(div, section, article, main, p, span, figure, br, img, a), a[href]")
  )
    return;
  const images = [...body.querySelectorAll("img")];
  if (!images.length) return;
  const entries: FileEntry[] = [];
  for (const node of images) {
    const source = node.getAttribute("src")?.trim();
    if (!source || safeUrl(source) !== source) return;
    const entry = files.get(resolveArchivePath(base, source));
    if (!entry) return;
    entries.push(entry);
  }
  const first = images[0]!;
  const ratio =
    aspect ?? Number(first.getAttribute("width")) / Number(first.getAttribute("height"));
  return {
    entries,
    ...(images.length === 1 && ratio > 0 && Number.isFinite(ratio)
      ? { pageAspectRatio: ratio }
      : {}),
  };
}

export async function readEpubSection(
  files: Map<string, FileEntry>,
  item: { href: string; mediaType: string },
  order: number,
  resources: boolean,
  signal?: AbortSignal,
): Promise<{
  section: ReaderSection;
  imageOnly: boolean;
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
    const chapterBase = item.href.split("/").slice(0, -1).join("/");
    // Some image collections reference a raster directly from the spine.
    const direct = item.mediaType.startsWith("image/") && item.mediaType !== "image/svg+xml";
    const rawDocument = new DOMParser().parseFromString(
      direct ? "<img>" : await readArchiveText(entry),
      "text/html",
    );
    signal?.throwIfAborted();
    if (direct)
      rawDocument
        .querySelector("img")!
        .setAttribute("src", encodeURIComponent(item.href.split("/").pop()!));
    const aspect = unwrapPageImages(rawDocument);
    const metadata = {
      // A refreshed spine must not strand a saved locator.
      id: `epub:${item.href}`,
      order,
      kind: "text" as const,
      href: item.href,
    };
    const fallback = `Chapter ${order + 1}`;
    const page = imageOnlyPage(rawDocument, files, chapterBase, aspect);
    if (page && !resources) {
      return {
        section: {
          ...metadata,
          label: rawDocument.title.trim() || fallback,
          text: "",
          pageAspectRatio: page.pageAspectRatio,
        },
        imageOnly: true,
        imageEntries: page.entries,
        images: [],
        urls: [],
        bytes: 0,
      };
    }
    for (const style of rawDocument.querySelectorAll("style, link[rel=stylesheet]")) {
      const path = style.getAttribute("href");
      const resource = path === null ? undefined : files.get(resolveArchivePath(chapterBase, path));
      applyPublicationStyles(
        rawDocument,
        resource ? await readArchiveText(resource) : (style.textContent ?? ""),
      );
    }
    const parsed = sanitizeHtml(rawDocument.documentElement.outerHTML);
    const title = parsed.title ?? fallback;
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
      ...metadata,
      label: title,
      pageAspectRatio: page?.pageAspectRatio,
      text: parsed.text,
      html: htmlDocument.body?.innerHTML ?? parsed.html,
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
      imageOnly: page !== undefined,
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
