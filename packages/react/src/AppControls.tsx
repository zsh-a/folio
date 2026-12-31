import { Hint } from "./Feedback";
import { createContext, useContext, useRef, type ReactNode } from "react";
import { Menu, MenuTrigger, MenuPopup, MenuItem, MenuCheckboxItem } from "./coss/menu";
import {
  Popover,
  PopoverTrigger,
  PopoverPopup,
  type PopoverCreateHandle,
  type PopoverPrimitive,
} from "./coss/popover";
import { useOverlayHost } from "./overlayHost";
import { Ellipsis } from "lucide-react";
import "./action-menu.css";
import { IconButton, buttonStyles } from "./ui";

const WorkspaceContext = createContext<ReturnType<typeof PopoverCreateHandle> | null>(null);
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

/** One way to name an app: its icon and its Chinese name, as in the launcher. */
export function AppTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <strong className="ui-app-title">
      {icon}
      <span>{children}</span>
    </strong>
  );
}

/** Hosts supply navigation; standalone apps keep their own chrome. */
export function WorkspaceTrigger({ className = "" }: { className?: string }) {
  const navigation = useContext(WorkspaceContext);
  if (!navigation) return null;
  return (
    <PopoverTrigger
      handle={navigation}
      render={<IconButton label="展开工作区导航" />}
      title="切换应用 · Alt+`"
      className={`ui-workspace-trigger ${className}`}
      data-workspace-trigger=""
      aria-keyshortcuts="Alt+`"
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
    </PopoverTrigger>
  );
}

const position = {
  align: "end",
  positionMethod: "fixed",
  sideOffset: 8,
  collisionPadding: 8,
  className: "ui-action-positioner",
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
  const [host, attach] = useOverlayHost();
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useRef<PopoverPrimitive.Root.Actions>(null);
  const trigger = {
    ref: opener,
    className: buttonStyles({ iconOnly: true, variant: "ghost" }),
    "aria-label": label,
    children: icon ?? <Ellipsis size={18} />,
  };
  return (
    <span ref={attach} className={`ui-action-menu ${className}`}>
      {variant === "menu" ? (
        <Menu
          modal={false}
          onOpenChange={(open, details) => {
            // A command can open a dialog before the menu exit animation finishes.
            if (!open && (details.reason === "item-press" || details.reason === "escape-key"))
              opener.current?.focus({ preventScroll: true });
          }}
        >
          <Hint content={label}>
            <MenuTrigger {...trigger} />
          </Hint>
          <MenuPopup
            portalProps={host ? { container: host } : {}}
            positionerProps={position}
            aria-label={label}
            className="ui-popover ui-action-menu-panel ui-menu ui-action-menu-commands"
          >
            {children}
          </MenuPopup>
        </Menu>
      ) : (
        <Popover actionsRef={panel}>
          <Hint content={label}>
            <PopoverTrigger {...trigger} />
          </Hint>
          <PopoverPopup
            portalProps={host ? { container: host } : {}}
            positionerProps={position}
            aria-label={label}
            className="ui-popover ui-action-menu-panel"
            onClick={(event) => {
              // Panel fields stay open; a command button commits and dismisses.
              if (!(event.target instanceof Element)) return;
              const command = event.target.closest("button");
              if (
                command &&
                event.currentTarget.contains(command) &&
                !command.matches(
                  "[aria-haspopup], [role=switch], [role=checkbox], [role=radio], [role=combobox]",
                )
              ) {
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
