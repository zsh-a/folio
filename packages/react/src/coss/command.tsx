"use client";

import { Dialog as CommandDialogPrimitive } from "@base-ui/react/dialog";
import type * as React from "react";
import { cn } from "./utils";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { useRef } from "react";
import { useModalViewport } from "../useModalViewport";
import "./command.css";

export const CommandDialog: typeof CommandDialogPrimitive.Root = CommandDialogPrimitive.Root;

export const CommandDialogPortal: typeof CommandDialogPrimitive.Portal =
  CommandDialogPrimitive.Portal;

export function CommandDialogBackdrop({
  className,
  ...props
}: CommandDialogPrimitive.Backdrop.Props): React.ReactElement {
  return (
    <CommandDialogPrimitive.Backdrop
      className={cn(
        "fixed inset-0 z-50 bg-black/32 backdrop-blur-sm transition-all duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-[-webkit-touch-callout:none]:absolute",
        className,
      )}
      data-slot="command-dialog-backdrop"
      {...props}
    />
  );
}

export function CommandDialogViewport({
  className,
  ...props
}: CommandDialogPrimitive.Viewport.Props): React.ReactElement {
  const viewport = useRef<HTMLDivElement>(null);
  useModalViewport(viewport, true);
  return (
    <CommandDialogPrimitive.Viewport
      ref={viewport}
      className={cn(
        "fixed inset-0 z-50 flex flex-col items-center px-4 py-[max(--spacing(4),4vh)] sm:py-[10vh]",
        className,
      )}
      data-slot="command-dialog-viewport"
      {...props}
    />
  );
}

export function CommandDialogPopup({
  className,
  children,
  portalProps,
  ...props
}: CommandDialogPrimitive.Popup.Props & {
  portalProps?: CommandDialogPrimitive.Portal.Props;
}): React.ReactElement {
  return (
    <CommandDialogPortal {...portalProps}>
      <CommandDialogBackdrop />
      <CommandDialogViewport>
        <CommandDialogPrimitive.Popup
          aria-modal="true"
          data-ui-overlay-host=""
          className={cn(
            "relative row-start-2 flex max-h-105 min-h-0 w-full min-w-0 max-w-xl -translate-y-[calc(1.25rem*var(--nested-dialogs))] scale-[calc(1-0.1*var(--nested-dialogs))] flex-col rounded-2xl border bg-popover not-dark:bg-clip-padding text-popover-foreground opacity-[calc(1-0.1*var(--nested-dialogs))] shadow-lg/5 outline-none transition-[scale,opacity,translate] duration-200 ease-in-out will-change-transform before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--radius-2xl)-1px)] before:shadow-[0_1px_--theme(--color-black/4%)] data-nested:data-ending-style:translate-y-8 data-nested:data-starting-style:translate-y-8 data-nested-dialog-open:origin-top data-ending-style:scale-98 data-starting-style:scale-98 data-ending-style:opacity-0 data-starting-style:opacity-0 **:data-[slot=scroll-area-viewport]:data-has-overflow-y:pe-1 dark:before:shadow-[0_-1px_--theme(--color-white/6%)]",
            className,
          )}
          data-slot="command-dialog-popup"
          {...props}
        >
          {children}
        </CommandDialogPrimitive.Popup>
      </CommandDialogViewport>
    </CommandDialogPortal>
  );
}

/** The application supplies ranked results; autocomplete owns virtual focus and selection. */
export function Command({
  value,
  onValueChange,
  onHighlight,
  children,
}: {
  value: string;
  onValueChange: (value: string) => void;
  onHighlight: (index: number) => void;
  children: React.ReactNode;
}) {
  return (
    <Autocomplete.Root<number>
      autoHighlight="always"
      keepHighlight
      inline
      open
      loopFocus={false}
      mode="none"
      value={value}
      onValueChange={(next, event) => {
        if (event.reason === "input-change" || event.reason === "input-clear") onValueChange(next);
      }}
      onItemHighlighted={(index) => {
        if (typeof index === "number") onHighlight(index);
      }}
    >
      {children}
    </Autocomplete.Root>
  );
}

export function CommandInput(
  props: Autocomplete.Input.Props & { ref?: React.Ref<HTMLInputElement> },
) {
  return (
    <Autocomplete.Input
      data-slot="command-input"
      autoComplete="off"
      spellCheck={false}
      onKeyDownCapture={(event) => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) event.stopPropagation();
      }}
      {...props}
    />
  );
}

export function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof Autocomplete.List>) {
  return (
    <Autocomplete.List
      className={cn("not-empty:scroll-py-2 not-empty:p-2", className)}
      data-slot="command-list"
      {...props}
    />
  );
}

export function CommandItem({
  className,
  index,
  ...props
}: Autocomplete.Item.Props & { index: number }) {
  return (
    <Autocomplete.Item
      index={index}
      value={index}
      className={cn(
        "relative flex cursor-pointer items-center gap-2 rounded-md py-1.5 outline-none select-none data-highlighted:bg-hover",
        className,
      )}
      data-slot="command-item"
      {...props}
    />
  );
}
