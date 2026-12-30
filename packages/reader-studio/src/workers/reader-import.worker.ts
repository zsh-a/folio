import { hashReadableStream } from "@folio/core/content-hash";

// The browser clones a File reference, not a file-sized Uint8Array. Read in
// the worker and report only progress plus the canonical content identity.
self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  let lastUpdate = 0;
  try {
    const hash = await hashReadableStream(file.stream(), {
      onProgress(bytes) {
        const now = performance.now();
        if (now - lastUpdate < 100 && bytes !== file.size) return;
        lastUpdate = now;
        self.postMessage({ bytes });
      },
    });
    self.postMessage({ hash });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
