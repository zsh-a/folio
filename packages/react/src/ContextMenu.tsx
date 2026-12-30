import { Fragment, useMemo, useRef, type ReactNode } from "react";
import {
  ContextMenu as CossContextMenu,
  ContextMenuItem,
  ContextMenuPopup,
} from "./coss/context-menu";
import { overlayHost } from "./overlayHost";

export interface ContextMenuAction {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  separated?: boolean;
  /** Navigate within this surface without dismissing it. */
  submenu?: boolean;
  keepOpen?: boolean;
  run: () => void;
}

/** Editor and library controllers supply a frozen pointer or caret anchor. */
export function ContextMenu(props: {
  label: string;
  title?: string;
  x: number;
  y: number;
  trigger: HTMLElement;
  actions: ReadonlyArray<ContextMenuAction>;
  page?: string;
  onBack?: () => void;
  onClose: () => void;
}) {
  const { x, y, trigger, onClose } = props;
  // Escape returns to the opener. A command can move focus to a new
  // editor or dialog, which the menu's deferred focus must not override.
  const returnToTrigger = useRef(false);
  const anchor = useMemo(
    () => ({
      getBoundingClientRect: () => new DOMRect(x, y, 0, 0),
      contextElement: trigger,
    }),
    [x, y, trigger],
  );
  return (
    <CossContextMenu
      open
      onOpenChange={(open, details) => {
        if (open) return;
        returnToTrigger.current = details.reason === "escape-key";
        onClose();
      }}
    >
      <ContextMenuPopup
        anchor={anchor}
        onBackdropPress={onClose}
        align="start"
        portalProps={{ container: overlayHost(trigger) }}
        finalFocus={() => (returnToTrigger.current && trigger.isConnected ? trigger : false)}
        aria-label={props.label}
        className="ui-popover ui-menu ui-context-menu"
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" && props.onBack) {
            event.preventDefault();
            props.onBack();
          }
        }}
      >
        {props.title && (
          <div className="ui-context-menu-title" title={props.title}>
            {props.title}
          </div>
        )}
        {props.actions.map((action) => (
          <Fragment key={action.id}>
            {action.separated && <div role="separator" className="ui-menu-separator" />}
            <ContextMenuItem
              render={<button type="button" />}
              nativeButton
              disabled={action.disabled}
              label={action.label}
              data-action={action.id}
              aria-haspopup={action.submenu ? "menu" : undefined}
              closeOnClick={!action.submenu && !action.keepOpen}
              className={action.danger ? "is-danger" : undefined}
              onKeyDown={(event) => {
                if (action.submenu && event.key === "ArrowRight") {
                  event.preventDefault();
                  action.run();
                }
              }}
              onClick={action.run}
            >
              {action.icon}
              <span>{action.label}</span>
              {action.shortcut && <kbd aria-hidden="true">{action.shortcut}</kbd>}
              {action.submenu && (
                <span className="ui-context-menu-arrow" aria-hidden="true">
                  ›
                </span>
              )}
            </ContextMenuItem>
          </Fragment>
        ))}
      </ContextMenuPopup>
    </CossContextMenu>
  );
}
