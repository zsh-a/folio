import { Input } from "./coss/input";
import { Combobox, ComboboxItem, ComboboxPrimitive } from "./coss/combobox";
import { Popover, PopoverTrigger, PopoverPopup } from "./coss/popover";
import { useOverlayHost } from "./overlayHost";
import { Search, X } from "lucide-react";
import { useRef, useState, type ReactElement, type ReactNode, type Ref } from "react";
import "./search-choices.css";

/** The host supplies ranked matches. Text input and committing a choice are separate operations. */
export function SearchChoices<T extends { id: string }>({
  items,
  value,
  selected,
  onValueChange,
  onChoose,
  label,
  listLabel,
  placeholder,
  inputRef,
  itemLabel,
  icon,
  beforeList,
  children,
  autoHighlight = false,
  onReachEnd,
  visibleLabel,
  required,
  errorId,
  clearable = false,
}: {
  items: readonly T[];
  value: string;
  selected?: T | undefined;
  onValueChange: (text: string) => void;
  onChoose: (item: T) => void;
  label: string;
  listLabel: string;
  placeholder: string;
  inputRef?: Ref<HTMLInputElement>;
  itemLabel: (item: T) => string;
  icon?: ReactNode;
  beforeList?: ReactNode;
  children: (item: T) => ReactNode;
  autoHighlight?: boolean;
  onReachEnd?: () => void;
  visibleLabel?: boolean;
  clearable?: boolean;
  required?: boolean;
  errorId?: string | undefined;
}) {
  const composing = useRef(false);
  return (
    <Combobox<T>
      inline
      open
      items={items}
      filter={null}
      autoHighlight={autoHighlight}
      onItemHighlighted={(item, details) => {
        if (item && details.reason === "keyboard" && details.index === items.length - 1)
          onReachEnd?.();
      }}
      value={selected ?? null}
      inputValue={value}
      isItemEqualToValue={(a, b) => a.id === b.id}
      itemToStringLabel={itemLabel}
      itemToStringValue={(item) => item.id}
      onValueChange={(item) => {
        if (item) onChoose(item);
      }}
      onInputValueChange={(text, details) => {
        if (
          details.reason === "input-change" ||
          details.reason === "input-clear" ||
          details.reason === "clear-press"
        )
          onValueChange(text);
      }}
    >
      {visibleLabel && <ComboboxPrimitive.Label>{label}</ComboboxPrimitive.Label>}
      <ComboboxPrimitive.InputGroup className="ui-choice-field">
        {icon ?? <Search size={16} aria-hidden />}
        <ComboboxPrimitive.Input
          render={<Input nativeInput className="ui-input" />}
          ref={inputRef}
          aria-label={label}
          placeholder={placeholder}
          required={required}
          aria-invalid={!!errorId}
          aria-describedby={errorId}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onKeyDown={(event) => {
            if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) {
              event.preventBaseUIHandler();
              return;
            }
            if (clearable && value && event.key === "Escape") {
              event.preventBaseUIHandler();
              event.preventDefault();
              event.stopPropagation();
              onValueChange("");
            }
          }}
        />
        {clearable && value && (
          <ComboboxPrimitive.Clear aria-label="清除搜索">
            <X size={15} />
          </ComboboxPrimitive.Clear>
        )}
      </ComboboxPrimitive.InputGroup>
      {beforeList}
      <ComboboxPrimitive.List className="ui-choice-list" aria-label={listLabel}>
        {(item: T, index: number) => (
          <ComboboxItem className="ui-choice-row" index={index} key={item.id} value={item}>
            {children(item)}
          </ComboboxItem>
        )}
      </ComboboxPrimitive.List>
    </Combobox>
  );
}

/** Portal to the nearest overlay host, not the scrollable search row. */
export function SearchPopover({
  label,
  trigger,
  children,
}: {
  label: string;
  trigger: ReactElement;
  children: (close: () => void) => ReactNode;
}) {
  const [host, attach] = useOverlayHost();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger} />
      <div ref={attach} style={{ display: "contents" }} />
      <PopoverPopup
        portalProps={host ? { container: host } : {}}
        positionerProps={{ className: "ui-search-positioner", positionMethod: "fixed" }}
        sideOffset={6}
        align="end"
        aria-label={label}
        className="ui-search-popover"
        onKeyDown={(event) => event.stopPropagation()}
      >
        {children(() => setOpen(false))}
      </PopoverPopup>
    </Popover>
  );
}
