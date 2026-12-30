import type { ReactNode } from "react";
import { OverlaySurface, useAdaptiveLayout } from "@folio/react";

/** Keep the reader's paper palette and the same controls when a side panel undocks. */
export function ReaderSheet(props: {
  open: boolean;
  children: ReactNode;
  onClose: () => void;
  labelId: string;
  className?: string;
  desktopInline?: boolean;
  keepMounted?: boolean;
  fallbackFocus?: () => HTMLElement | null;
}) {
  const layout = useAdaptiveLayout();
  return (
    <OverlaySurface
      open={props.open}
      onClose={props.onClose}
      labelId={props.labelId}
      className={`reader-modal-layer ${props.className ?? "reader-mobile-sheet-layer"}`}
      placement={
        layout === "compact"
          ? "sheet"
          : layout === "medium"
            ? "drawer"
            : props.desktopInline
              ? "inline"
              : "popover"
      }
      keepMounted={props.keepMounted}
      fallbackFocus={props.fallbackFocus}
      local
    >
      {props.children}
    </OverlaySurface>
  );
}
