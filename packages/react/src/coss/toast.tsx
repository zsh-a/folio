"use client";

import { Toast } from "@base-ui/react/toast";
import {
  CircleAlertIcon,
  CircleCheckIcon,
  InfoIcon,
  LoaderCircleIcon,
  XIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type React from "react";
import "./toast.css";
import { buttonVariants } from "./button";

const TOAST_ICONS = {
  error: CircleAlertIcon,
  info: InfoIcon,
  loading: LoaderCircleIcon,
  success: CircleCheckIcon,
  warning: TriangleAlertIcon,
} as const;

type ToastData = { action?: "undo" };
export const toastManager = Toast.createToastManager<ToastData>();

function Toasts() {
  const { toasts } = Toast.useToastManager<ToastData>();
  return (
    <Toast.Portal data-slot="toast-portal">
      <Toast.Viewport aria-label="通知" className="ui-toast-viewport" data-slot="toast-viewport">
        {toasts.map((toast) => {
          const Icon = TOAST_ICONS[toast.type as keyof typeof TOAST_ICONS] ?? InfoIcon;
          return (
            <Toast.Root
              key={toast.id}
              toast={toast}
              swipeDirection={["right", "down"]}
              role={toast.priority === "high" ? "alertdialog" : "status"}
              data-tone={toast.type}
              data-toast-action={toast.data?.action}
              className="ui-toast"
            >
              <Toast.Content className="ui-toast-body">
                <Icon className="ui-toast-symbol" size={18} aria-hidden="true" />
                <Toast.Title className="ui-toast-message" data-slot="toast-title" />
                {toast.actionProps && (
                  <Toast.Action
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                    data-slot="toast-action"
                  />
                )}
                <Toast.Close
                  aria-hidden={false}
                  className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                  aria-label="关闭提示"
                >
                  <XIcon size={15} aria-hidden="true" />
                </Toast.Close>
              </Toast.Content>
            </Toast.Root>
          );
        })}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  return (
    <Toast.Provider toastManager={toastManager}>
      {children}
      <Toasts />
    </Toast.Provider>
  );
}
