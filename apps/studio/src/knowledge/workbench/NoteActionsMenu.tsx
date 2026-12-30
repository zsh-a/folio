import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { IconButton, Menu, MenuItem, MenuPopup, MenuTrigger } from "@folio/react";
import { ArrowLeft, ChevronRight, Folder, MoreHorizontal, Settings2 } from "lucide-react";

export interface NoteAction {
  label: string;
  icon: ReactNode;
  run(): void;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean;
  group?: "笔记库管理" | "应用设置";
  hidden?: boolean;
}

/** 笔记操作只有一个入口；Coss Menu负责点击外部关闭与 Esc 焦点返回。 */
export function NoteActionsMenu({ actions }: { actions: NoteAction[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [group, setGroup] = useState<NoteAction["group"]>(undefined);
  const previousGroup = useRef<NoteAction["group"]>(undefined);
  const visible = actions.filter((action) => !action.hidden && action.group === group);
  useLayoutEffect(() => {
    const element = menu.current;
    if (!element?.hasAttribute("data-open")) return;
    const buttons = [...element.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const returning = !group && previousGroup.current;
    (
      buttons.find((button) => returning && button.textContent?.trim() === returning) ?? buttons[0]
    )?.focus({ preventScroll: true });
    element.scrollTop = 0;
    previousGroup.current = group;
  }, [group]);
  return (
    <Menu
      modal={false}
      onOpenChange={(open, details) => {
        if (open) return;
        if (group && details.reason === "escape-key") {
          details.cancel();
          setGroup(undefined);
          return;
        }
        if (details.reason === "item-press" || details.reason === "escape-key")
          trigger.current?.focus({ preventScroll: true });
        previousGroup.current = undefined;
        setGroup(undefined);
      }}
    >
      <MenuTrigger render={<IconButton label="更多操作" size="sm" />} ref={trigger}>
        <MoreHorizontal size={18} />
      </MenuTrigger>
      <MenuPopup
        ref={menu}
        positionerProps={{ positionMethod: "fixed", collisionPadding: 8 }}
        align="end"
        sideOffset={8}
        className="ui-popover ui-menu knowledge-overflow-menu"
        aria-label="更多操作"
        onKeyDown={(event) => {
          if (group && event.key === "ArrowLeft") {
            event.preventDefault();
            setGroup(undefined);
          }
        }}
      >
        {group && (
          <MenuItem
            render={<button type="button" />}
            nativeButton
            closeOnClick={false}
            aria-label="返回更多操作"
            className="ui-menu-back"
            onClick={() => setGroup(undefined)}
          >
            <ArrowLeft size={16} />
            {group}
          </MenuItem>
        )}
        {visible.map((action) => (
          <MenuItem
            render={<button type="button" />}
            nativeButton
            key={action.label}
            disabled={action.disabled}
            className={
              `${action.danger ? "is-danger" : ""} ${action.separator ? "has-separator" : ""}`.trim() ||
              undefined
            }
            onClick={() => {
              trigger.current?.focus();
              action.run();
            }}
          >
            {action.icon}
            {action.label}
          </MenuItem>
        ))}
        {!group &&
          (["笔记库管理", "应用设置"] as const).map((name) => (
            <MenuItem
              render={<button type="button" />}
              nativeButton
              closeOnClick={false}
              key={name}
              className={name === "笔记库管理" ? "has-separator" : undefined}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  setGroup(name);
                }
              }}
              onClick={() => setGroup(name)}
            >
              {name === "笔记库管理" ? <Folder size={16} /> : <Settings2 size={16} />}
              {name}
              <ChevronRight size={16} className="knowledge-menu-chevron" />
            </MenuItem>
          ))}
      </MenuPopup>
    </Menu>
  );
}
