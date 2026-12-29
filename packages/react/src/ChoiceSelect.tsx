import { Select, SelectTrigger, SelectValue, SelectPopup, SelectItem } from "./coss/select";
import { useCallback, useState } from "react";
import "./choice.css";

export interface ChoiceOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

/** Single string choices. Keep native Select for HTML forms and optgroups. */
export function ChoiceSelect<T extends string>({
  label,
  value,
  options,
  onValueChange,
  disabled = false,
  className = "",
}: {
  label: string;
  value: T;
  options: readonly ChoiceOption<T>[];
  onValueChange: (next: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  // A body portal would be inert behind a native modal or lose a reader's paper palette.
  const [host, setHost] = useState<HTMLElement>();
  const attach = useCallback((node: HTMLElement | null) => {
    if (node)
      setHost(
        node.closest<HTMLElement>("dialog, [popover], [data-ui-overlay-host]") ??
          node.ownerDocument.body,
      );
  }, []);
  return (
    <Select<T>
      items={options}
      value={value}
      disabled={disabled}
      modal={false}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
    >
      <SelectTrigger ref={attach} aria-label={label} className={`ui-choice ${className}`.trim()}>
        <SelectValue />
      </SelectTrigger>
      <SelectPopup
        portalProps={{ container: host }}
        alignItemWithTrigger={false}
        aria-label={label}
      >
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            label={option.label}
            disabled={option.disabled ?? false}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}
