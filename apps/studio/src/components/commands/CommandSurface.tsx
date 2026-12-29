import { Dialog, Kbd, useModalViewport } from "@folio/react";
import { X } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/** The home field and the global dialog share one query, selection and action model. */
export function CommandSurface({
  host,
  mode,
  research,
  input,
  onClose,
  field,
  children,
}: {
  host: HTMLDivElement | null;
  mode: "commands" | "search" | "inline" | null;
  research: boolean;
  input: RefObject<HTMLInputElement | null>;
  onClose: () => void;
  field: ReactNode;
  children: ReactNode;
}) {
  const inline = mode === "inline" && host !== null;
  const frame = useRef<HTMLDivElement>(null);
  useModalViewport(frame, inline);
  useLayoutEffect(() => {
    if (!inline) return;
    const outside = (event: Event) => {
      if (event.target instanceof Node && !frame.current?.contains(event.target)) onClose();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
    };
  }, [inline, onClose]);

  if (!host) {
    return (
      <Dialog
        open={mode !== null}
        onClose={onClose}
        title={mode === "search" ? "全局搜索" : "命令面板"}
        className={`studio-command-center ${mode === "search" ? "studio-search-dialog" : "studio-command-palette"}${research ? " is-research" : ""}`}
        initialFocusRef={input}
      >
        {field}
        {children}
      </Dialog>
    );
  }
  return createPortal(
    <div
      className="home-command"
      ref={frame}
      role="search"
      onKeyDown={(event) => {
        if (
          inline &&
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault();
          onClose();
          input.current?.focus();
        }
      }}
    >
      {field}
      {inline ? (
        <>
          <button
            className="home-command-clear"
            aria-label="清空搜索"
            onClick={() => {
              onClose();
              if (!window.matchMedia("(pointer: coarse)").matches) input.current?.focus();
            }}
          >
            <X size={18} />
          </button>
          <div className="home-results">{children}</div>
        </>
      ) : (
        <Kbd>{/Mac|iPhone|iPad/u.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</Kbd>
      )}
    </div>,
    host,
  );
}
