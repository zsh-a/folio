import { useCallback, useState } from "react";

/** Keep secondary surfaces in their modal or paper palette, outside clipping toolbars. */
export function overlayHost(element: HTMLElement) {
  const host = element.closest<HTMLElement>("[data-ui-overlay-host]");
  return (
    host?.querySelector<HTMLElement>(":scope > [data-ui-overlay-outlet]") ??
    host ??
    element.ownerDocument.body
  );
}

export function useOverlayHost() {
  const [host, setHost] = useState<HTMLElement>();
  const attach = useCallback((node: HTMLElement | null) => {
    if (node) setHost(overlayHost(node));
  }, []);
  return [host, attach] as const;
}

/** A secondary menu or panel owns shortcuts until it closes. Docked panels don't. */
export function hasOpenOverlay() {
  return Boolean(
    document.querySelector(
      ':is([role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"])[data-open]:not([data-presentation="inline"])',
    ),
  );
}
