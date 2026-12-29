import { buttonStyles } from "@folio/react";
/**
 * 通用撤销提示。
 *
 * `showUndoToast(message, onUndo)` 供知识工作台的可撤销操作调用（重命名、移动等）。
 * 提示固定在底部居中，约 6 秒后自动消失，可点「撤销」立即回退。
 * 进出场过渡由 knowledge.css 的 @starting-style + allow-discrete 承担；
 * 原生操作使用与 React 一致的 coss 按钮样式。
 */

import "../knowledge.css";

const LIFETIME_MS = 6000;

interface ActiveToast {
  element: HTMLElement;
  timer: number;
}
let active: ActiveToast | null = null;

function removeSoon(element: HTMLElement) {
  element.inert = true;
  element.classList.remove("knowledge-undo-toast-show");
  const done = () => element.remove();
  element.addEventListener("transitionend", done, { once: true });
  window.setTimeout(done, 400);
}

function dismissActive(replacing = false) {
  const toast = active;
  active = null;
  if (!toast) return;
  window.clearTimeout(toast.timer);
  // 新提示占用同一位置，不能让旧的撤销操作在下方继续响应。
  if (replacing) toast.element.remove();
  else removeSoon(toast.element);
}

/** 显示一次可撤销的操作反馈；同一时刻只保留一条提示。 */
export function showUndoToast(message: string, onUndo: () => void): void {
  if (typeof document === "undefined") return;
  dismissActive(true);

  const element = document.createElement("div");
  element.className = "knowledge-undo-toast knowledge-undo-toast-show";
  element.setAttribute("role", "status");

  const text = document.createElement("span");
  text.className = "knowledge-undo-toast-message";
  text.textContent = message;

  const undo = document.createElement("button");
  undo.type = "button";
  undo.className = buttonStyles({
    variant: "ghost",
    size: "sm",
    className: "knowledge-undo-toast-action",
  });
  undo.textContent = "撤销";
  undo.addEventListener("click", () => {
    dismissActive();
    try {
      onUndo();
    } catch {
      /* 撤销失败由各操作自身的状态行反馈，提示不重开。 */
    }
  });

  element.append(text, undo);
  document.body.append(element);

  const toast: ActiveToast = { element, timer: 0 };
  const restart = () => {
    if (active !== toast) return;
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(dismissActive, LIFETIME_MS);
  };
  active = toast;
  // 悬停或聚焦时暂停自动消失，移开后重新计时。
  element.addEventListener("mouseenter", () => window.clearTimeout(toast.timer));
  element.addEventListener("mouseleave", restart);
  element.addEventListener("focusin", () => window.clearTimeout(toast.timer));
  element.addEventListener("focusout", restart);
  restart();
}
