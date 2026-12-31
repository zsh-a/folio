import { useEffect, useRef, type ReactElement, type ReactNode } from "react";
import { ToastProvider, toastManager } from "./coss/toast";
import { Tooltip, TooltipTrigger, TooltipPopup, TooltipProvider } from "./coss/tooltip";

export function UIProvider({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider delay={450} closeDelay={60}>
      <ToastProvider>{children}</ToastProvider>
    </TooltipProvider>
  );
}

export function Hint({
  children,
  content,
  side = "top",
  disabled = false,
}: {
  children: ReactElement;
  content: string;
  side?: "top" | "bottom" | "left" | "right";
  disabled?: boolean;
}) {
  return (
    <Tooltip
      disabled={disabled}
      onOpenChange={(_open, details) => {
        // One Escape closes the hint and the sheet it sits in, not the hint alone.
        if (details.reason === "escape-key") details.allowPropagation();
      }}
    >
      <TooltipTrigger render={children} />
      <TooltipPopup role="tooltip" side={side} sideOffset={7}>
        {content}
      </TooltipPopup>
    </Tooltip>
  );
}

export type NoticeTone = "success" | "info" | "warning" | "error";
export interface Notice {
  readonly message: string;
  readonly tone: NoticeTone;
  readonly action?: { label: string; run(): void };
  readonly timeout?: number;
}

/** Tie each controlled message to its owner without restarting the timer on re-render. */
export function Toast({ notice, onDismiss }: { notice: Notice | null; onDismiss: () => void }) {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const action = useRef(notice?.action);
  action.current = notice?.action;
  const message = notice?.message,
    tone = notice?.tone,
    label = notice?.action?.label,
    timeout = notice?.timeout;
  useEffect(() => {
    if (message === undefined || !tone) return;
    let current = true;
    const id = toastManager.add({
      title: message,
      type: tone,
      priority: tone === "error" ? "high" : "low",
      timeout: timeout ?? (tone === "success" || tone === "info" ? 5000 : 0),
      actionProps: label
        ? {
            children: label,
            onClick: () => {
              if (!current) return;
              action.current?.run();
              toastManager.close(id);
            },
          }
        : undefined,
      onClose: () => {
        if (current) dismiss.current();
      },
    });
    return () => {
      current = false;
      toastManager.close(id);
    };
  }, [message, tone, label, timeout]);
  return null;
}

/** Replacing an undo message also replaces its action, so only the latest change is offered. */
export function showUndoToast(message: string, undo: () => void) {
  const id = "knowledge-undo";
  toastManager.add({
    id,
    title: message,
    type: "success",
    timeout: 6000,
    data: { action: "undo" },
    actionProps: {
      children: "撤销",
      onClick() {
        toastManager.close(id);
        undo();
      },
    },
  });
}

/** A single next action and a short explanation, shared across workspace empty states. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`ui-empty-state ${className}`}>
      {icon && (
        <span className="ui-empty-state-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {action && <div className="ui-empty-state-action">{action}</div>}
    </div>
  );
}
