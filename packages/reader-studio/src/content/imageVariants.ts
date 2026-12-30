import { publicationImageSize } from "../adapters/publicationStyles";
import { createRenderQueue } from "../reading/renderQueue";

export interface ImageVariant {
  blob: Blob;
  width: number;
  height: number;
}
export interface ResizeRequest {
  blob: Blob;
  edge: number;
  width?: number;
  height?: number;
}
type ReadImage = (signal: AbortSignal) => Promise<Blob | undefined>;

// Cache compressed variants, never original URLs. Include decoded pixels in
// the admission cost because a visible consumer can still pin them.
export class ImageCache {
  private entries = new Map<string, ImageVariant>();
  private bytes = 0;
  constructor(private readonly budget: number) {}
  get(key: string) {
    const value = this.entries.get(key);
    if (value) {
      this.entries.delete(key);
      this.entries.set(key, value);
    }
    return value;
  }
  private cost({ blob, width, height }: ImageVariant) {
    return blob.size + width * height * 4;
  }
  private remove(key: string, value: ImageVariant) {
    this.entries.delete(key);
    this.bytes -= this.cost(value);
  }
  put(key: string, value: ImageVariant) {
    const previous = this.entries.get(key);
    if (previous) this.remove(key, previous);
    const size = this.cost(value);
    if (size > this.budget) return;
    for (const [k, entry] of this.entries) {
      if (this.bytes + size <= this.budget && this.entries.size < 128) break;
      this.remove(k, entry);
    }
    this.entries.set(key, value);
    this.bytes += size;
  }
  release(bookId: string) {
    for (const [key, value] of this.entries)
      if (key.startsWith(bookId + "\0")) this.remove(key, value);
  }
}

// SVG and browsers without Worker-side image decoding use a local bitmap
// only while rasterizing. No source URL escapes to the thumbnail grid.
async function rasterize(
  { blob, edge }: ResizeRequest,
  signal: AbortSignal,
): Promise<ImageVariant> {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  const cancel = () => image.removeAttribute("src");
  signal.addEventListener("abort", cancel, { once: true });
  try {
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("图片画布不可用");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error("图片预览生成失败"))),
        "image/webp",
        edge <= 512 ? 0.8 : 0.92,
      ),
    );
    return { blob: result, width: canvas.width, height: canvas.height };
  } finally {
    signal.removeEventListener("abort", cancel);
    cancel();
    URL.revokeObjectURL(url);
  }
}

// One worker per lane. A page turn never waits for a grid of thumbnails.
function imageLane() {
  const enqueue = createRenderQueue(1);
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    worker?.terminate();
    worker = undefined;
  };
  async function resize(request: ResizeRequest, signal: AbortSignal) {
    if (
      typeof Worker !== "undefined" &&
      typeof OffscreenCanvas !== "undefined" &&
      request.blob.type !== "image/svg+xml"
    ) {
      clearTimeout(timer);
      let cancel: (() => void) | undefined;
      try {
        const task = (worker ??= new Worker(
          new URL("../workers/reader-image.worker.ts", import.meta.url),
          { type: "module" },
        ));
        const result = await new Promise<ImageVariant | null>((resolve, reject) => {
          cancel = () => {
            stop();
            reject(signal.reason);
          };
          signal.addEventListener("abort", cancel, { once: true });
          task.onmessage = (event: MessageEvent<ImageVariant | null>) => {
            resolve(event.data);
          };
          task.onerror = task.onmessageerror = (event: Event) => {
            event.preventDefault();
            stop();
            resolve(null);
          };
          task.postMessage(request);
        });
        if (result) return result;
      } catch {
        stop();
        signal.throwIfAborted();
      } finally {
        if (cancel) signal.removeEventListener("abort", cancel);
        if (worker) {
          worker.onmessage = worker.onerror = worker.onmessageerror = null;
          timer = setTimeout(stop, 15000);
        }
      }
    }
    return rasterize(request, signal);
  }
  return (key: string, edge: number, load: ReadImage, signal: AbortSignal, cache: ImageCache) =>
    enqueue(signal, async () => {
      const cached = cache.get(key);
      if (cached) return cached.blob;
      const blob = await load(signal);
      signal.throwIfAborted();
      if (!blob || !edge) return blob;
      // Keep animations and vector detail on the reading surface, not in previews.
      const original = blob.type === "image/gif" || blob.type === "image/svg+xml";
      if (edge > 512 && original) return blob;
      const size = original ? undefined : await publicationImageSize(blob);
      signal.throwIfAborted();
      try {
        const value =
          edge > 512 && size && Math.max(size.width, size.height) <= edge
            ? { ...size, blob }
            : await resize({ blob, edge, ...size }, signal);
        signal.throwIfAborted();
        cache.put(key, value);
        return value.blob;
      } catch (error) {
        signal.throwIfAborted();
        if (edge > 512) return blob;
        throw error;
      }
    });
}

const compact =
  typeof window !== "undefined" &&
  window.matchMedia("(pointer:coarse), (max-width: 720px)").matches;
const thumbnails = new ImageCache((compact ? 8 : 24) * 1024 * 1024);
const pages = new ImageCache((compact ? 32 : 96) * 1024 * 1024);
const visible = imageLane(),
  background = imageLane();

export function readerImage(
  bookId: string,
  resource: string,
  edge: number,
  load: ReadImage,
  signal: AbortSignal,
  prefetch = false,
) {
  signal.throwIfAborted();
  const key = bookId + "\0" + resource + ":" + edge;
  const small = edge > 0 && edge <= 512;
  const cache = small ? thumbnails : pages;
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached.blob);
  const lane = small || prefetch ? background : visible;
  return lane(key, edge, load, signal, cache);
}

export function releaseReaderImages(bookId: string) {
  thumbnails.release(bookId);
  pages.release(bookId);
}
