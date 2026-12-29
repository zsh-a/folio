const NETWORK_TIMEOUT_MS = 2_000;
const INSTALL_TIMEOUT_MS = 60_000;

async function fetchWithTimeout(request, init = {}, timeoutMs = NETWORK_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export async function installResource(url, init, consume) {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), INSTALL_TIMEOUT_MS);
    let retryable = true;
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      const fallbackHtml =
        url.startsWith("/assets/") &&
        (response.headers.get("content-type") ?? "").includes("text/html");
      if (!response.ok || fallbackHtml) {
        retryable =
          !fallbackHtml &&
          (response.status === 408 || response.status === 429 || response.status >= 500);
        throw new Error(`Shell resource unavailable: ${url} (${response.status})`);
      }
      // Keep the deadline active until the body is parsed or written to cache,
      // not just until fetch resolves with response headers.
      return await consume(response);
    } catch (reason) {
      if (!retryable || attempt >= 2)
        throw new Error(`Shell resource download failed: ${url}`, { cause: reason });
    } finally {
      clearTimeout(timeout);
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
  }
}

function refreshAllowed() {
  return globalThis.navigator?.onLine !== false;
}

export function networkOnly(request) {
  return refreshAllowed()
    ? fetchWithTimeout(request).catch(() => Response.error())
    : Response.error();
}

// Document entry points select their own scope, share target and offline asset graph.
// Keep cache ownership and cross-generation compatibility in this one boundary.
export function registerShell(shell, buildId, shellUrls) {
  const prefix = `folio-${shell}-shell-`;
  const legacyPrefix = `bcr-${shell}-shell-`;
  const name = `${prefix}${buildId}`;

  async function otherGenerations() {
    return (await caches.keys())
      .filter((key) => key !== name && (key.startsWith(prefix) || key.startsWith(legacyPrefix)))
      .sort((a, b) => generation(b) - generation(a));
  }
  function generation(key) {
    return Number(/-shell-(\d+)$/u.exec(key)?.[1] ?? -1);
  }
  async function stageShell() {
    // Publish only a complete shell. Limit active downloads so browser queues do
    // not consume every request's deadline before it even reaches the network.
    await caches.delete(name);
    const cache = await caches.open(name);
    try {
      const urls = await shellUrls();
      let next = 0;
      let failed = false;
      const downloads = Array.from({ length: Math.min(6, urls.length) }, async () => {
        while (!failed && next < urls.length) {
          const url = urls[next++];
          try {
            await installResource(url, { cache: "reload" }, (response) =>
              cache.put(new Request(url), response),
            );
          } catch (reason) {
            failed = true;
            throw reason;
          }
        }
      });
      // Let in-flight writes settle before deleting a failed staging cache.
      const results = await Promise.allSettled(downloads);
      const failure = results.find((result) => result.status === "rejected");
      if (failure) throw failure.reason;
    } catch (reason) {
      await caches.delete(name);
      throw reason;
    }
  }

  async function matchCached(request, pathname) {
    const pathRequest = new Request(pathname);
    async function lookup(cacheName) {
      const cache = await caches.open(cacheName);
      return (
        (await cache.match(request, { ignoreVary: true })) ??
        cache.match(pathRequest, { ignoreSearch: true, ignoreVary: true })
      );
    }
    const current = await lookup(name);
    if (current !== undefined) return current;
    for (const key of await otherGenerations()) {
      const cached = await lookup(key);
      if (cached !== undefined) return cached;
    }
  }
  async function activate() {
    // Keep one previous release across both names for open tabs' lazy imports.
    const others = await otherGenerations();
    const previous = others.find((key) => generation(key) >= 0);
    await Promise.all(others.filter((key) => key !== previous).map((key) => caches.delete(key)));
    await globalThis.clients.claim();
  }
  // The running app flushes its state before explicitly approving replacement.
  globalThis.addEventListener("install", (event) => event.waitUntil(stageShell()));
  globalThis.addEventListener("message", (event) => {
    if (event.data?.type === "SKIP_WAITING") event.waitUntil(globalThis.skipWaiting());
  });
  globalThis.addEventListener("activate", (event) => event.waitUntil(activate()));

  async function navigate(request, pathname, shellPath) {
    const cached = await matchCached(request, pathname);
    if (cached !== undefined) return cached;
    const fallback = await matchCached(new Request(shellPath), shellPath);
    // Never write a newly deployed document into an older shell.
    return fallback ?? networkOnly(request);
  }
  async function asset(request, pathname) {
    const cached = await matchCached(request, pathname);
    if (cached !== undefined && !refreshAllowed()) return cached;
    const network = fetchWithTimeout(
      request,
      {},
      cached === undefined ? INSTALL_TIMEOUT_MS : NETWORK_TIMEOUT_MS,
    )
      .then(async (response) => {
        // SPA 兜底会以 200 + text/html 应答缺失的 /assets/ 请求；把它当失败，
        // 绝不写进缓存——写进去就是永久的「Unable to preload CSS/JS」。
        const type = response.headers.get("content-type") ?? "";
        const fallbackHtml = pathname.startsWith("/assets/") && type.includes("text/html");
        if (fallbackHtml) return cached ?? Response.error();
        if (response.ok) {
          const cache = await caches.open(name);
          await cache.put(request, response.clone());
        }
        return response;
      })
      .catch(() => cached ?? Response.error());
    return cached ?? network;
  }
  return { navigate, asset };
}
