import { hashReadableStream } from "@folio/core";

type DigestMessage = { bytes: number } | { hash: string } | { error: string };
export const LARGE_IMPORT_BYTES = 2 * 1024 * 1024;

export async function importDigest(
  file: File,
  signal?: AbortSignal,
  onProgress?: (bytes: number) => void,
): Promise<string> {
  signal?.throwIfAborted();
  if (file.size < LARGE_IMPORT_BYTES || typeof Worker === "undefined") {
    return hashReadableStream(file.stream(), { signal, ...(onProgress && { onProgress }) });
  }
  const worker = new Worker(new URL("../workers/reader-import.worker.ts", import.meta.url), {
    type: "module",
  });
  const digest = Promise.withResolvers<string>();
  const abort = () => digest.reject(signal?.reason);
  signal?.addEventListener("abort", abort, { once: true });
  try {
    worker.onmessage = ({ data }: MessageEvent<DigestMessage>) => {
      if ("bytes" in data) onProgress?.(data.bytes);
      else if ("error" in data) digest.reject(new Error(data.error));
      else digest.resolve(data.hash);
    };
    worker.onerror = () => digest.reject(new Error("文件校验未能启动，请重试"));
    worker.postMessage(file);
    return await digest.promise;
  } finally {
    signal?.removeEventListener("abort", abort);
    worker.terminate();
  }
}
