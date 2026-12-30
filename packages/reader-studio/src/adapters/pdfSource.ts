import type { PDFDocumentLoadingTask, PDFPageProxy, PDFDocumentProxy } from "pdfjs-dist";

const CHUNK = 256 * 1024;

/** Blob URLs use PDF.js's non-HTTP loader, which cannot perform byte-range reads. */
export async function loadPdfSource(source: Blob | string, signal?: AbortSignal) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.mjs",
    import.meta.url,
  ).toString();
  signal?.throwIfAborted();
  const failed = Promise.withResolvers<never>();
  let task: PDFDocumentLoadingTask;
  if (typeof source === "string") {
    task = pdf.getDocument(source);
  } else if (source.size <= CHUNK) {
    const data = await source.arrayBuffer();
    signal?.throwIfAborted();
    task = pdf.getDocument({ data });
  } else {
    const header = new Uint8Array(await source.slice(0, CHUNK).arrayBuffer());
    signal?.throwIfAborted();
    const range = new pdf.PDFDataRangeTransport(source.size, header, true);
    let closed = false;
    range.abort = () => {
      closed = true;
    };
    range.requestDataRange = (begin, end) => {
      void source
        .slice(begin, end)
        .arrayBuffer()
        .then((data) => {
          if (closed) return;
          if (data.byteLength !== end - begin) throw new Error("PDF 数据不完整");
          range.onDataRange(begin, new Uint8Array(data));
        })
        .catch((reason: unknown) => {
          if (closed) return;
          // PDFDataRangeTransport has no error callback. Reject initial loading
          // and terminate any outstanding page requests on a lost source file.
          failed.reject(reason);
          void task.destroy().catch(() => {});
        });
    };
    task = pdf.getDocument({
      range,
      rangeChunkSize: CHUNK,
      disableAutoFetch: true,
      disableStream: true,
    });
  }

  const abort = () => failed.reject(signal?.reason);
  signal?.addEventListener("abort", abort, { once: true });
  try {
    return await Promise.race([task.promise, failed.promise]);
  } catch (reason) {
    if (!task.destroyed) await task.destroy().catch(() => {});
    throw reason;
  } finally {
    signal?.removeEventListener("abort", abort);
  }
}

// Share extraction between the text layer and the search/selection provider.
// PDF.js owns page proxies, so only cache the handful of most recent results.
type Text = ReturnType<PDFPageProxy["getTextContent"]>;
const documents = new WeakMap<PDFDocumentProxy, Map<PDFPageProxy, Text>>();
export function pdfPageText(document: PDFDocumentProxy, page: PDFPageProxy) {
  let textCache = documents.get(document);
  if (!textCache) {
    textCache = new Map();
    documents.set(document, textCache);
  }
  const pending = textCache.get(page);
  if (pending) return pending;
  const result = page.getTextContent();
  textCache.set(page, result);
  if (textCache.size > 6) textCache.delete(textCache.keys().next().value!);
  void result.catch(() => {
    if (textCache.get(page) === result) textCache.delete(page);
  });
  return result;
}
