import { createContext, useContext, useRef, type ReactNode } from "react";
import { Menu, MenuTrigger, MenuPopup, MenuItem, MenuCheckboxItem } from "./coss/menu";
import { Popover, PopoverTrigger, PopoverPopup, type PopoverPrimitive } from "./coss/popover";
import { Ellipsis } from "lucide-react";
import "./action-menu.css";
import { IconButton, buttonStyles } from "./ui";

interface WorkspaceNavigation {
  expanded: boolean;
  controls: string;
  reveal: (source?: HTMLButtonElement, focus?: boolean) => void;
}

const WorkspaceContext = createContext<WorkspaceNavigation | null>(null);
export const WorkspaceNavigationProvider = WorkspaceContext.Provider;

/** App chrome shares one height, navigation entry and responsive control contract. */
export function AppToolbar({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <header className={`ui-app-toolbar ${className}`}>
      <WorkspaceTrigger />
      {children}
    </header>
  );
}

/** Hosts supply navigation; standalone apps keep their own chrome. */
export function WorkspaceTrigger({ className = "" }: { className?: string }) {
  const navigation = useContext(WorkspaceContext);
  if (!navigation) return null;
  return (
    <IconButton
      label="展开工作区导航"
      title="切换应用 · Alt+`"
      className={`ui-workspace-trigger ${className}`}
      data-workspace-trigger=""
      aria-controls={navigation.controls}
      aria-expanded={navigation.expanded}
      aria-keyshortcuts="Alt+`"
      onClick={(event) => navigation.reveal(event.currentTarget, true)}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    </IconButton>
  );
}

/** A local portal inherits the owning application's palette and stays inside native dialogs.
 * The native top layer escapes toolbar clipping. Base UI owns placement, dismissal and focus. */
function showLayer(element: HTMLDivElement | null) {
  if (element && !element.matches(":popover-open")) element.showPopover();
}

const position = {
  align: "end",
  positionMethod: "fixed",
  sideOffset: 8,
  collisionPadding: 8,
  className: "ui-action-positioner",
  popover: "manual",
  ref: showLayer,
} as const;

export function ActionMenu({
  label,
  children,
  className = "",
  icon,
  variant = "panel",
}: {
  label: string;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
  variant?: "panel" | "menu";
}) {
  const host = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useRef<PopoverPrimitive.Root.Actions>(null);
  const trigger = {
    ref: opener,
    className: buttonStyles({ iconOnly: true, variant: "ghost" }),
    title: label,
    "aria-label": label,
    children: icon ?? <Ellipsis size={18} />,
  };
  return (
    <span ref={host} className={`ui-action-menu ${className}`}>
      {variant === "menu" ? (
        <Menu
          modal={false}
          onOpenChange={(open, details) => {
            // A native dialog launched by this command snapshots focus before menu exit finishes.
            if (!open && (details.reason === "item-press" || details.reason === "escape-key"))
              opener.current?.focus({ preventScroll: true });
          }}
        >
          <MenuTrigger {...trigger} />
          <MenuPopup
            portalProps={{ container: host }}
            positionerProps={position}
            aria-label={label}
            className="ui-popover ui-action-menu-panel ui-menu ui-action-menu-commands"
          >
            {children}
          </MenuPopup>
        </Menu>
      ) : (
        <Popover actionsRef={panel}>
          <PopoverTrigger {...trigger} />
          <PopoverPopup
            portalProps={{ container: host }}
            positionerProps={position}
            aria-label={label}
            className="ui-popover ui-action-menu-panel"
            onClick={(event) => {
              // Panel fields stay open; a command button commits and dismisses.
              if (event.target instanceof Element && event.target.closest("button")) {
                opener.current?.focus({ preventScroll: true });
                panel.current?.close();
              }
            }}
          >
            {children}
          </PopoverPopup>
        </Popover>
      )}
    </span>
  );
}

interface ActionMenuItemProps {
  children: ReactNode;
  onClick: () => void;
  checked?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  title?: string;
}

export function ActionMenuItem({ checked, ...props }: ActionMenuItemProps) {
  const button = <button type="button" />;
  return checked === undefined ? (
    <MenuItem render={button} nativeButton {...props} />
  ) : (
    <MenuCheckboxItem render={button} nativeButton closeOnClick checked={checked} {...props} />
  );
}
