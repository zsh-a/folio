/**
 * 启动失败屏的自救动作（纯 DOM，供 React 起来之前的引导错误用）。
 *
 * 典型故障是「陈旧壳 + 被改名/回收的分块」：Service Worker 保留窗口只覆盖
 * 上一版资产，连续部署后旧壳按旧名加载分块会拿到 SPA 兜底页，预载即炸。
 * 这类失败重试无用，必须能一键卸掉 Worker 与 Cache Storage 再刷新。
 * 只清 SW 与缓存：localStorage / IndexedDB 里的用户内容绝不动。
 */
import "./boot-recovery.css";

function action(label: string, run: () => void | Promise<void>): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", () => void run());
  return button;
}

/** Replace the page with a way out. The raw reason stays one click away. */
export function showBootFailure(container: HTMLElement, name: string, reason: unknown): void {
  const screen = document.createElement("div");
  screen.className = "folio-boot-failure";
  screen.setAttribute("role", "alert");
  const title = document.createElement("h1");
  title.textContent = `${name} 启动失败`;
  const hint = document.createElement("p");
  hint.textContent = "请先重试。仍然打不开时，清除缓存会重新下载最新版本，你的笔记和设置不受影响。";
  const actions = document.createElement("div");
  actions.className = "folio-boot-actions";
  const reset = action("清除缓存并重载", async () => {
    reset.disabled = true;
    try {
      for (const registration of await navigator.serviceWorker.getRegistrations())
        await registration.unregister();
      for (const key of await caches.keys()) await caches.delete(key);
    } finally {
      location.reload();
    }
  });
  actions.append(
    action("重试", () => location.reload()),
    reset,
  );
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "错误详情";
  const message = document.createElement("p");
  message.textContent = reason instanceof Error ? reason.message : String(reason);
  details.append(summary, message);
  screen.append(title, hint, actions, details);
  container.replaceChildren(screen);
}
