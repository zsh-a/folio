import { Hint } from "./Feedback";
import { Select, SelectTrigger, SelectValue, SelectPopup, SelectItem } from "./coss/select";
import { useOverlayHost } from "./overlayHost";
import "./choice.css";

export interface ChoiceOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

/** Typed scalar choices. Numeric selections are not coerced into form strings. */
export function ChoiceSelect<const T extends string | number>({
  id,
  title,
  label,
  onOpenChange,
  value,
  options,
  onValueChange,
  disabled = false,
  className = "",
}: {
  id?: string;
  title?: string;
  onOpenChange?: (open: boolean) => void;
  label: string;
  value: T;
  options: readonly ChoiceOption<T>[];
  className?: string;
} & (
  | { disabled?: boolean | undefined; onValueChange: (next: T) => void }
  | { disabled: true; onValueChange?: never }
)) {
  // Keep nested choices inside their owner’s focus boundary and reading palette.
  const [host, attach] = useOverlayHost();
  const trigger = (
    <SelectTrigger
      ref={attach}
      id={id}
      aria-label={label}
      data-value={value}
      className={`ui-choice ${className}`.trim()}
    >
      <SelectValue />
    </SelectTrigger>
  );
  return (
    <Select<T>
      items={options}
      value={value}
      disabled={disabled}
      modal={false}
      onOpenChange={onOpenChange}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next);
      }}
    >
      {title ? <Hint content={title}>{trigger}</Hint> : trigger}
      <SelectPopup
        portalProps={{ container: host }}
        alignItemWithTrigger={false}
        aria-label={label}
      >
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            data-value={option.value}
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
