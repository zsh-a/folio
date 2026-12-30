"use client";

import { useDirection } from "@base-ui/react/direction-provider";
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import type React from "react";
import { cn } from "./utils";

type DrawerPosition = "right" | "left" | "top" | "bottom";

const directionMap: Record<DrawerPosition, DrawerPrimitive.Root.Props["swipeDirection"]> = {
  bottom: "down",
  left: "left",
  right: "right",
  top: "up",
};

const rtlDirectionMap: typeof directionMap = {
  ...directionMap,
  left: "right",
  right: "left",
};

export const DrawerCreateHandle: typeof DrawerPrimitive.createHandle = DrawerPrimitive.createHandle;

export function Drawer({
  swipeDirection,
  position = "bottom",
  ...props
}: DrawerPrimitive.Root.Props & {
  position?: DrawerPosition;
}): React.ReactElement {
  const direction = useDirection();
  const defaultSwipeDirection =
    direction === "rtl" ? rtlDirectionMap[position] : directionMap[position];

  return (
    <DrawerPrimitive.Root swipeDirection={swipeDirection ?? defaultSwipeDirection} {...props} />
  );
}

export const DrawerPortal: typeof DrawerPrimitive.Portal = DrawerPrimitive.Portal;

export function DrawerClose(props: DrawerPrimitive.Close.Props): React.ReactElement {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

export function DrawerBackdrop({
  className,
  ...props
}: DrawerPrimitive.Backdrop.Props): React.ReactElement {
  return (
    <DrawerPrimitive.Backdrop
      className={cn(
        "fixed inset-0 z-50 bg-black/32 opacity-[calc(1-var(--drawer-swipe-progress))] backdrop-blur-sm transition-opacity duration-450 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:opacity-0 data-starting-style:opacity-0 data-ending-style:duration-[calc(var(--drawer-swipe-strength)*400ms)] data-swiping:duration-0 supports-[-webkit-touch-callout:none]:absolute",
        className,
      )}
      data-slot="drawer-backdrop"
      {...props}
    />
  );
}

export function DrawerTitle({
  className,
  ...props
}: DrawerPrimitive.Title.Props): React.ReactElement {
  return (
    <DrawerPrimitive.Title
      className={cn("font-bold font-heading text-xl leading-none", className)}
      data-slot="drawer-title"
      {...props}
    />
  );
}

export function DrawerViewport({
  className,
  ...props
}: DrawerPrimitive.Viewport.Props): React.ReactElement {
  return (
    <DrawerPrimitive.Viewport
      className={cn("fixed inset-0 z-50", className)}
      data-slot="drawer-viewport"
      {...props}
    />
  );
}

// Folio composes a single portal per surface so its contents survive a layout change.
export function DrawerPopup({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof DrawerPrimitive.Popup>): React.ReactElement {
  return (
    <DrawerPrimitive.Popup
      className={cn(
        "min-w-0 bg-popover text-popover-foreground outline-none transition-[transform,opacity] duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0",
        className,
      )}
      data-slot="drawer-popup"
      {...props}
    />
  );
}
