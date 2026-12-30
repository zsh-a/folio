type Waiting = { priority: () => number; start: () => void };

/** Give visible pages precedence over prefetch and thumbnails. Recheck the
 * priority when a slot opens: the viewport may have moved while rendering. */
export function createRenderQueue(limit = 2) {
  let active = 0;
  const waiting = new Set<Waiting>();

  function release() {
    active--;
    let next: Waiting | undefined;
    for (const job of waiting) {
      if (!next || job.priority() > next.priority()) next = job;
    }
    next?.start();
  }

  return async function render<T>(
    signal: AbortSignal,
    operation: () => Promise<T>,
    priority: () => number = () => 0,
  ): Promise<T> {
    signal.throwIfAborted();
    if (active < limit) active++;
    else {
      await new Promise<void>((resolve, reject) => {
        const job = {
          priority,
          start() {
            waiting.delete(job);
            signal.removeEventListener("abort", abort);
            active++;
            resolve();
          },
        };
        const abort = () => {
          waiting.delete(job);
          reject(signal.reason);
        };
        waiting.add(job);
        signal.addEventListener("abort", abort, { once: true });
      });
    }
    try {
      signal.throwIfAborted();
      return await operation();
    } finally {
      release();
    }
  };
}

export const pdfRenderQueue = createRenderQueue(2);
