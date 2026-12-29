import type { ComponentProps } from "react";
import { useAdaptiveLayout } from "./AdaptiveLayout";
import { Dialog } from "./ui";
import "./adaptive-overlay.css";

type OverlayProps = Omit<ComponentProps<typeof Dialog>, "placement"> & { title: string };

/** A single surface keeps its form and selection mounted across presentation changes. */
export function AdaptiveOverlay({ className = "", anchorRef, ...props }: OverlayProps) {
  const layout = useAdaptiveLayout();
  return (
    <Dialog
      {...props}
      className={`ui-adaptive ${className}`.trim()}
      anchorRef={anchorRef}
      placement={layout === "compact" ? "sheet" : layout === "medium" ? "drawer" : "popover"}
    />
  );
}
