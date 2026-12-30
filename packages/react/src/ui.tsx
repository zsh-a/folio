import { Hint } from "./Feedback";
import { Button as CossButton, buttonVariants } from "./coss/button";
import { Input as CossInput } from "./coss/input";
import { Textarea as CossTextarea } from "./coss/textarea";
import { Spinner as CossSpinner } from "./coss/spinner";
import { Kbd as CossKbd } from "./coss/kbd";
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import "./coss.css";
import "./ui.css";

/**
 * 统一控件原语——全产品唯一的控件套件。
 * 样式在 ui.css，视觉令牌在 tokens.css；圆角/间距/动效禁止字面量。
 */

export type ButtonVariant = "default" | "primary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const variants = {
  default: "outline",
  primary: "default",
  ghost: "ghost",
  danger: "destructive-outline",
} as const;

type ButtonOptions = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  className?: string;
};
function buttonProps({
  variant = "default",
  size = "md",
  iconOnly = false,
  className = "",
}: ButtonOptions) {
  const dimension = size === "md" ? "default" : size;
  const icon = size === "md" ? "icon" : size === "lg" ? "icon-lg" : "icon-sm";
  return {
    variant: variants[variant],
    size: iconOnly ? icon : dimension,
    className:
      `ui-btn ui-btn-${variant} ui-btn-${size}${iconOnly ? " ui-icon-btn" : ""} ${className}`.trim(),
  } as const;
}

/** The same coss variants for native links, file labels and non-React controls. */
export function buttonStyles(options: ButtonOptions = {}) {
  return buttonVariants(buttonProps(options));
}

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & ButtonOptions
>(function Button(
  { variant = "default", size = "md", iconOnly = false, className = "", title, ...props },
  ref,
) {
  const button = (
    <CossButton {...buttonProps({ variant, size, iconOnly, className })} ref={ref} {...props} />
  );
  return title ? <Hint content={title}>{button}</Hint> : button;
});

export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & ButtonOptions & { label: string }
>(function IconButton({ variant = "ghost", label, ...props }, ref) {
  return (
    <Button
      {...props}
      iconOnly
      variant={variant}
      data-slot="icon-button"
      aria-label={label}
      ref={ref}
    />
  );
});

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = "", ...props }, ref) {
    return (
      <CossInput
        nativeInput={props.type === "file"}
        ref={ref}
        className={`ui-input ${className}`.trim()}
        {...props}
      />
    );
  },
);

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className = "", ...props }, ref) {
  return <CossTextarea ref={ref} className={`ui-textarea ${className}`.trim()} {...props} />;
});

export { Dialog, Drawer, OverlaySurface } from "./OverlaySurface";

export type BadgeTone = "muted" | "accent" | "amber" | "danger" | "info" | "success";

export function Badge({ tone = "muted", children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`ui-badge ui-badge-${tone}`}>{children}</span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <CossKbd className="ui-kbd">{children}</CossKbd>;
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="ui-section-label">{children}</div>;
}

export function PanelEmpty({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="ui-panel-empty">
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

export function StatusDot({ status }: { status: string }) {
  return <span className={`ui-dot ui-dot-${status}`} />;
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  return (
    <div
      className="ui-progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      aria-label={label}
    >
      <div className="ui-progress-fill" style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

/** 唯一的旋转加载指示；结构占位用 Skeleton。 */
export function Spinner({
  size = "md",
  label = "加载中",
  className = "",
  style,
}: {
  size?: "sm" | "md";
  label?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <CossSpinner
      aria-label={label}
      style={style}
      className={`ui-spinner ${size === "sm" ? "ui-spinner-sm" : ""} ${className}`.trim()}
    />
  );
}

export function Skeleton({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" className={`ui-skeleton ${className}`.trim()} style={style} />;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
