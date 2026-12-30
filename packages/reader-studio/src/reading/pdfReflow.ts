import type { ReaderBook } from "@folio/reader-core";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { pdfPageText } from "../adapters/pdfSource";
import { readDerived, writeDerived } from "../content/derivedCache";
import { readerRuntime } from "../runtime/readerRuntimeCore";
import { createRenderQueue } from "./renderQueue";
import { analyzePdfFlow, marginKey, type FlowInput, type PdfFlowPage } from "./pdfReflowLayout";
export type { PdfFlowPage, PdfFlowBlock } from "./pdfReflowLayout";

// Bound both PDF.js page decoding and messages to the layout worker. A fast
// scroll discards queued requests when the corresponding sections unmount.
const decode = createRenderQueue(2);
const layout = createRenderQueue(1);
const pages = new WeakMap<PDFDocumentProxy, Map<number, PdfFlowPage | null>>();
let worker: Worker | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
function stop() {
  worker?.terminate();
  worker = undefined;
}

async function analyze(request: FlowInput, signal: AbortSignal): Promise<PdfFlowPage | null> {
  if (typeof Worker === "undefined") return analyzePdfFlow(request);
  clearTimeout(idle);
  try {
    const active = (worker ??= new Worker(new URL("./pdfReflow.worker.ts", import.meta.url), {
      type: "module",
    }));
    return await new Promise<PdfFlowPage | null>((resolve, reject) => {
      active.onmessage = (event: MessageEvent<PdfFlowPage | null>) => resolve(event.data);
      active.onerror = active.onmessageerror = (event: Event) => {
        event.preventDefault();
        reject(new Error("PDF 排版线程不可用"));
      };
      active.postMessage(request);
    });
  } catch {
    stop();
    signal.throwIfAborted();
    return analyzePdfFlow(request);
  } finally {
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      idle = setTimeout(stop, 15000);
    }
  }
}

// PDF.js omits graphics from getTextContent. Don't offer a plausible but
// incomplete transcript when diagrams, photos or tables are present.
async function needsOriginal(page: PDFPageProxy) {
  // Hyperlinks and form widgets may not have painting operators. They
  // must stay clickable, so keep the annotated original in the page stream.
  const annotations = await page.getAnnotations({ intent: "display" });
  if (annotations.some(({ subtype }) => subtype === "Link" || subtype === "Widget")) return true;
  const { OPS } = await import("pdfjs-dist");
  const { fnArray, argsArray } = await page.getOperatorList();
  const graphics = new Set([
    OPS.paintXObject,
    OPS.paintImageXObject,
    OPS.paintImageXObjectRepeat,
    OPS.paintInlineImageXObject,
    OPS.paintInlineImageXObjectGroup,
    OPS.paintImageMaskXObject,
    OPS.paintImageMaskXObjectRepeat,
    OPS.paintImageMaskXObjectGroup,
    OPS.shadingFill,
    OPS.beginAnnotation,
  ]);
  let paths = 0;
  return fnArray.some((op, i) => {
    if (graphics.has(op)) return true;
    // A few simple rules may just separate the header and footer.
    if (op !== OPS.constructPath || argsArray[i]?.[0] === OPS.endPath) return false;
    return ++paths >= 4 || argsArray[i]?.[1]?.[0]?.length > 16;
  });
}

// Check one nearby same-side leaf to handle books with alternating running
// heads. No full-document pass, and do not fetch anything for ordinary margins.
async function sampleMargins(document: PDFDocumentProxy, number: number) {
  const other = [number + 2, number - 2, number + 1, number - 1].find(
    (n) => n >= 1 && n <= document.numPages,
  );
  if (!other) return [];
  const page = await document.getPage(other);
  try {
    const content = await pdfPageText(document, page);
    const top = page.view[3]!;
    const height = top - page.view[1]!;
    const labels = new Map<number, string>();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const y = (top - item.transform[5]) / height;
      if (y > 0.1 && y < 0.91) continue;
      const key = Math.round(y * 500);
      labels.set(key, (labels.get(key) ?? "") + item.str);
    }
    return Array.from(labels, ([y, line]) => (y < 250 ? "top:" : "bottom:") + marginKey(line));
  } finally {
    page.cleanup();
  }
}

function cachePage(book: ReaderBook | undefined, number: number) {
  const hash = book?.source.ref?.hash;
  if (!hash || book?.preserveSectionSnapshot) return;
  const runtime = readerRuntime();
  if (!runtime || runtime.closing || runtime.disposed) return;
  return { store: runtime.binary, hash, key: "pdf-flow-v1-" + number + ".json" };
}

// Persistent entries contain only source ranges, not prose or markup. Always
// render the canonical string from this PDF, even on a derived-cache hit.
function restore(bytes: Uint8Array, text: string): PdfFlowPage | undefined {
  if (bytes.byteLength > 128 * 1024) return;
  try {
    const { length, blocks, continuesFromPrevious, continuesToNext } = JSON.parse(
      new TextDecoder().decode(bytes),
    );
    if (
      length !== text.length ||
      typeof continuesFromPrevious !== "boolean" ||
      typeof continuesToNext !== "boolean" ||
      !Array.isArray(blocks) ||
      !blocks.length ||
      blocks.length > 300
    )
      return;
    let cursor = 0;
    for (const { start, end, heading, top, bottom, breaks } of blocks) {
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < cursor ||
        end <= start ||
        end > length ||
        typeof heading !== "boolean" ||
        !Number.isFinite(top) ||
        !Number.isFinite(bottom) ||
        top < 0 ||
        bottom <= top ||
        bottom > 1 ||
        !Array.isArray(breaks)
      )
        return;
      let prev = start;
      for (const offset of breaks) {
        if (!Number.isInteger(offset) || offset <= prev || offset >= end) return;
        prev = offset;
      }
      cursor = end;
    }
    return { text, blocks, continuesFromPrevious, continuesToNext };
  } catch {
    return;
  }
}

async function read(
  document: PDFDocumentProxy,
  number: number,
  book: ReaderBook | undefined,
  signal: AbortSignal,
) {
  const page = await document.getPage(number);
  try {
    signal.throwIfAborted();
    if (page.rotate !== 0) return null;
    const content = await pdfPageText(document, page);
    const items = content.items.filter((item) => "str" in item);
    if (items.length > 8000) return null;
    const text = items
      .map((item) => item.str)
      .join("")
      .trim();
    if (!text || text.length > 40000) return null;
    signal.throwIfAborted();

    const cache = cachePage(book, number);
    if (cache) {
      const data = await readDerived(cache.store, cache.hash, cache.key);
      const cached = data && restore(data, text);
      if (cached) return cached;
    }
    signal.throwIfAborted();
    if (await needsOriginal(page)) return null;
    signal.throwIfAborted();
    const view = page.view;
    const height = view[3]! - view[1]!;
    const hasMarginalText = items.some((item) => {
      const y = (view[3]! - item.transform[5]) / height;
      return (y <= 0.1 || y >= 0.91) && /\p{L}/u.test(item.str);
    });
    const margins = hasMarginalText ? await sampleMargins(document, number) : [];
    const result = await layout(signal, () => analyze({ text, view, items, margins }, signal));
    signal.throwIfAborted();
    if (result && cache) {
      const { text: source, ...offsets } = result;
      const data = new TextEncoder().encode(JSON.stringify({ ...offsets, length: source.length }));
      void writeDerived(cache.store, cache.hash, cache.key, data);
    }
    return result;
  } finally {
    page.cleanup();
  }
}

export function cachedPdfReflow(document: PDFDocumentProxy, pageNumber: number) {
  return pages.get(document)?.get(pageNumber);
}

export async function loadPdfReflow(
  document: PDFDocumentProxy,
  pageNumber: number,
  book?: ReaderBook,
  signal = new AbortController().signal,
): Promise<PdfFlowPage | null> {
  signal.throwIfAborted();
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > document.numPages)
    return null;
  let cache = pages.get(document);
  if (!cache) {
    cache = new Map();
    pages.set(document, cache);
  }
  const hit = cache.get(pageNumber);
  if (hit !== undefined) return hit;
  try {
    const result = await decode(signal, () => read(document, pageNumber, book, signal));
    signal.throwIfAborted();
    cache.set(pageNumber, result);
    if (cache.size > 16) cache.delete(cache.keys().next().value!);
    return result;
  } catch {
    signal.throwIfAborted();
    return null;
  }
}
