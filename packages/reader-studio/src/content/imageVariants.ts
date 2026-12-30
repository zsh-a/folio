import { MAX_PAGE_PIXELS, mediaPixelBudget } from "../reading/mediaBudget";
import { readDerived, writeDerived } from "./derivedCache";
import type { BinaryStore } from "@folio/storage-opfs";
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
  private readonly live = new Map<HTMLCanvasElement, number>();
  private reserved = 0;
  constructor(private readonly budget: number | (() => number)) {}
  reserve(canvas: HTMLCanvasElement) {
    this.free(canvas);
    const pixels = canvas.width * canvas.height * 4;
    this.live.set(canvas, pixels);
    this.reserved += pixels;
    this.trim(0);
  }
  free(canvas: HTMLCanvasElement) {
    this.reserved -= this.live.get(canvas) ?? 0;
    this.live.delete(canvas);
  }
  private get available() {
    return (typeof this.budget === "number" ? this.budget : this.budget()) - this.reserved;
  }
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
    if (size > this.available) return;
    this.trim(size);
    this.entries.set(key, value);
    this.bytes += size;
  }
  private trim(size: number) {
    for (const [k, entry] of this.entries) {
      if (this.bytes + size <= this.available && this.entries.size < 128) break;
      this.remove(k, entry);
    }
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
  return (edge: number, load: ReadImage, signal: AbortSignal, priority: () => number) =>
    enqueue(
      signal,
      async () => {
        const blob = await load(signal);
        signal.throwIfAborted();
        if (!blob) return;
        // Keep animations and vector detail on the reading surface, not in previews.
        const original = blob.type === "image/gif" || blob.type === "image/svg+xml";
        if ((!edge || edge > 512) && original) return blob;
        const size = original ? undefined : await publicationImageSize(blob);
        signal.throwIfAborted();
        // Zoom requests the original. Keep huge raster scans within the same
        // pixel cap as PDF, without recompressing regular images.
        if (!edge) {
          if (!size || size.width * size.height <= MAX_PAGE_PIXELS) return blob;
          edge = Math.min(
            4096,
            Math.floor(
              Math.max(size.width, size.height) *
                Math.sqrt(MAX_PAGE_PIXELS / (size.width * size.height)),
            ),
          );
        }
        try {
          const value =
            edge > 512 && size && Math.max(size.width, size.height) <= edge
              ? { ...size, blob }
              : await resize({ blob, edge, ...size }, signal);
          signal.throwIfAborted();
          return value;
        } catch (error) {
          signal.throwIfAborted();
          if (edge > 512) return blob;
          throw error;
        }
      },
      priority,
    );
}

export const mediaCache = new ImageCache(
  () => mediaPixelBudget(typeof window === "undefined" ? 860 : window.innerWidth) * 4,
);
const visible = imageLane();
const background = imageLane();

export interface ThumbnailSource {
  store: BinaryStore;
  hash: string;
  key: string;
}

async function readThumbnail(source: ThumbnailSource): Promise<ImageVariant | undefined> {
  if (typeof createImageBitmap !== "function") return;
  const data = await readDerived(source.store, source.hash, source.key);
  if (!data?.length || data.byteLength > 1024 * 1024) return;
  try {
    const blob = new Blob([data.slice()], { type: "image/webp" });
    const bitmap = await createImageBitmap(blob);
    const { width, height } = bitmap;
    bitmap.close();
    if (width > 0 && height > 0 && width <= 512 && height <= 512) return { blob, width, height };
  } catch {
    // A corrupt derived file is a cache miss, not a failed page.
  }
}

interface SharedImage {
  controller: AbortController;
  result: Promise<Blob | undefined>;
  users: number;
  priority: number;
}
const pending = new Map<string, SharedImage>();

// Consumers have independent lifetimes. A foreground view can take over a
// speculative read without restarting ZIP extraction or inheriting its abort.
export function sharedImage(
  key: string,
  signal: AbortSignal,
  priority: number,
  create: (signal: AbortSignal, priority: () => number) => Promise<ImageVariant | Blob | undefined>,
  source?: ThumbnailSource,
) {
  signal.throwIfAborted();
  if (source) key += ":" + source.hash;
  const cached = mediaCache.get(key);
  if (cached) return Promise.resolve(cached.blob);
  let job = pending.get(key);
  if (!job) {
    const controller = new AbortController();
    const read = async () => {
      const taskSignal = controller.signal;
      const hit = source && (await readThumbnail(source));
      taskSignal.throwIfAborted();
      const value = hit ?? (await create(taskSignal, () => pending.get(key)?.priority ?? priority));
      taskSignal.throwIfAborted();
      if (!value || value instanceof Blob) return value;
      mediaCache.put(key, value);
      if (!hit && source && value.blob.type === "image/webp") {
        void value.blob
          .arrayBuffer()
          .then((data) => writeDerived(source.store, source.hash, source.key, new Uint8Array(data)))
          .catch(() => {});
      }
      return value.blob;
    };
    const result = read().finally(() => {
      if (pending.get(key) === job) pending.delete(key);
    });
    job = { controller, result, users: 0, priority };
    pending.set(key, job);
  }
  const task = job;
  task.priority = Math.max(priority, task.priority);
  task.users++;
  return new Promise<Blob | undefined>((resolve, reject) => {
    const leave = () => {
      signal.removeEventListener("abort", cancel);
      if (--task.users === 0 && pending.get(key) === task) {
        pending.delete(key);
        task.controller.abort();
      }
    };
    const cancel = () => {
      leave();
      reject(signal.reason);
    };
    signal.addEventListener("abort", cancel, { once: true });
    task.result.then(
      (value) => {
        if (!signal.aborted) {
          leave();
          resolve(value);
        }
      },
      (reason) => {
        if (!signal.aborted) {
          leave();
          reject(reason);
        }
      },
    );
  });
}

export function readerImage(
  bookId: string,
  resource: string,
  edge: number,
  load: ReadImage,
  signal: AbortSignal,
  prefetch = false,
  source?: ThumbnailSource,
) {
  const key = bookId + "\0" + resource + ":" + edge;
  const thumbnail = edge > 0 && edge <= 512;
  const lane = thumbnail || prefetch ? background : visible;
  return sharedImage(
    key,
    signal,
    prefetch ? 0 : thumbnail ? 1 : 2,
    (request, priority) => lane(edge, load, request, priority),
    thumbnail ? source : undefined,
  );
}

export function releaseReaderImages(bookId: string) {
  mediaCache.release(bookId);
  for (const [key, job] of pending)
    if (key.startsWith(bookId + "\0")) {
      pending.delete(key);
      job.controller.abort();
    }
}
