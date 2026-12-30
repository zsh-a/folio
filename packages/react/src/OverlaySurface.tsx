import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { X } from "lucide-react";
import {
  Dialog as CossDialog,
  DialogBackdrop,
  DialogClose,
  DialogPopup,
  DialogPortal,
  DialogTitle,
  DialogViewport,
} from "./coss/dialog";
import {
  Drawer as CossDrawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerPopup,
  DrawerPortal,
  DrawerTitle,
  DrawerViewport,
} from "./coss/drawer";
import { Button } from "./coss/button";
import { useModalViewport } from "./useModalViewport";

type FocusTarget = RefObject<HTMLElement | null>;
type Placement = "center" | "sheet" | "drawer" | "popover" | "inline";
type SurfaceProps = {
  open: boolean;
  onClose: () => void;
  placement: Placement;
  className: string;
  anchorRef?: FocusTarget | undefined;
  dialogRef?: RefObject<HTMLDivElement | null> | undefined;
  initialFocusRef?: FocusTarget | undefined;
  fallbackFocus?: (() => HTMLElement | null) | undefined;
  closable?: boolean | undefined;
  labelId?: string | undefined;
  keepMounted?: boolean | undefined;
  local?: boolean;
  children: ReactNode;
};

const Dismiss = createContext<(() => void) | undefined>(undefined);
export function useDismissDialog() {
  return useContext(Dismiss);
}

/** This hook runs inside the portal, after its content and anchor have mounted. */
function PlacementEffects({
  target,
  open,
  anchor,
}: {
  target: FocusTarget;
  open: boolean;
  anchor?: FocusTarget | undefined;
}) {
  useModalViewport(target, open);
  useLayoutEffect(() => {
    const popup = target.current;
    const trigger = anchor?.current;
    if (!popup || !trigger || !open) return;
    const place = () => {
      const rect = trigger.getBoundingClientRect();
      const gap = 8;
      const { offsetWidth: width, offsetHeight: height } = popup;
      const x = Math.max(gap, Math.min(rect.right, innerWidth - gap) - width);
      const y =
        rect.bottom + height + gap * 2 <= innerHeight
          ? rect.bottom + gap
          : Math.max(gap, rect.top - height - gap);
      popup.style.setProperty("--panel-x", x + "px");
      popup.style.setProperty("--panel-y", y + "px");
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(popup);
    observer.observe(trigger);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [target, anchor, open]);
  return null;
}

/**
 * An adaptive overlay stays in one Coss drawer tree at every width. Changing the
 * presentation alters modality and geometry without replacing the editor inside.
 * Reader surfaces can portal locally to inherit their own paper and desktop grid.
 */
export function OverlaySurface({
  open,
  onClose,
  placement,
  className,
  children,
  anchorRef,
  dialogRef,
  initialFocusRef,
  fallbackFocus,
  closable = true,
  labelId,
  keepMounted = false,
  local = false,
}: SurfaceProps) {
  const host = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const target = dialogRef ?? popup;
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
  }, [open]);
  const inline = placement === "inline";
  const anchored = placement === "popover" && !local;
  const modal = !inline && !anchored;
  const drawer = placement !== "center";
  const Root = drawer ? CossDrawer : CossDialog;
  const Portal = drawer ? DrawerPortal : DialogPortal;
  const Viewport = drawer ? DrawerViewport : DialogViewport;
  const Backdrop = drawer ? DrawerBackdrop : DialogBackdrop;
  const Popup = drawer ? DrawerPopup : DialogPopup;
  return (
    <Dismiss.Provider value={closable ? onClose : undefined}>
      {local && <div className="ui-overlay-host" ref={host} />}
      <Root
        open={open}
        modal={modal}
        disablePointerDismissal={!closable || inline}
        {...(drawer && {
          position: placement === "drawer" ? ("right" as const) : ("bottom" as const),
        })}
        onOpenChange={(next, details) => {
          if (next) return;
          if (!closable || (inline && details.reason !== "escape-key")) {
            details.cancel();
            return;
          }
          onClose();
        }}
      >
        <Portal
          container={local ? host : undefined}
          keepMounted={keepMounted}
          className="ui-overlay-portal"
        >
          {modal && <Backdrop className="ui-overlay-backdrop" />}
          <Viewport className="ui-overlay-viewport">
            <Popup
              ref={target}
              className={className}
              data-ui-overlay-host=""
              data-presentation={placement}
              data-base-ui-swipe-ignore={local || anchored || !closable ? "" : undefined}
              aria-modal={modal || undefined}
              {...(labelId ? { "aria-labelledby": labelId } : {})}
              initialFocus={inline ? false : () => initialFocusRef?.current ?? target.current}
              finalFocus={() => {
                // A new interaction may have moved focus during the exit transition.
                const active = document.activeElement;
                if (
                  active &&
                  active !== document.body &&
                  !target.current?.contains(active) &&
                  !active.hasAttribute("data-base-ui-focus-guard")
                )
                  return false;
                const trigger = anchorRef?.current ?? opener.current;
                if (
                  trigger?.isConnected &&
                  trigger.getClientRects().length &&
                  !trigger.closest("[data-closed], [inert]")
                )
                  return trigger;
                return fallbackFocus?.() ?? true;
              }}
            >
              {/* Drawer captures mouse presses to start a drag. Portalled controls must
                  receive their own pointerup, outside both the handle and scrolling body.
                  Keep this outlet mounted as the drawer changes presentation. */}
              {drawer && !local && (
                <div
                  className="ui-overlay-host"
                  data-ui-overlay-outlet=""
                  data-base-ui-swipe-ignore=""
                />
              )}
              {children}
            </Popup>
            <PlacementEffects
              target={target}
              open={open}
              anchor={anchored ? anchorRef : undefined}
            />
          </Viewport>
        </Portal>
      </Root>
    </Dismiss.Provider>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  placement = "center",
  className = "",
  closeLabel = "关闭",
  closable = true,
  initialFocusRef,
  anchorRef,
  dialogRef,
  fallbackFocus,
  children,
}: Omit<SurfaceProps, "placement" | "className" | "local" | "labelId" | "keepMounted"> & {
  placement?: Exclude<Placement, "inline">;
  title?: ReactNode;
  className?: string;
  closeLabel?: string;
}) {
  const Title = placement === "center" ? DialogTitle : DrawerTitle;
  const Close = placement === "center" ? DialogClose : DrawerClose;
  return (
    <OverlaySurface
      open={open}
      onClose={onClose}
      placement={placement}
      className={`ui-dialog ui-dialog-${placement} ${className}`.trim()}
      closable={closable}
      initialFocusRef={initialFocusRef}
      anchorRef={anchorRef}
      fallbackFocus={fallbackFocus}
      dialogRef={dialogRef}
      keepMounted
    >
      <div className="ui-dialog-frame">
        {title !== undefined && (
          <header className="ui-dialog-head">
            <Title className="ui-dialog-title">{title}</Title>
            <Close
              aria-label={closeLabel}
              data-base-ui-swipe-ignore=""
              onMouseDown={(event) => event.preventDefault()}
              disabled={!closable}
              render={
                <Button
                  size="icon"
                  variant="ghost"
                  className="ui-btn ui-btn-ghost ui-icon-btn ui-dialog-close"
                />
              }
            >
              <X size={16} aria-hidden="true" />
            </Close>
          </header>
        )}
        <div className="ui-dialog-body" data-base-ui-swipe-ignore="">
          {children}
        </div>
      </div>
    </OverlaySurface>
  );
}

export function Drawer(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  return <Dialog {...props} placement="drawer" />;
}
