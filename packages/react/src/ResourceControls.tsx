import { Hint } from "./Feedback";
import { ToggleGroup, ToggleGroupItem } from "./coss/toggle-group";
import { InputPrimitive } from "./coss/input";
import { Button } from "./coss/button";
import { Search, X } from "lucide-react";
import { forwardRef, useRef, type InputHTMLAttributes, type ReactNode } from "react";

interface ResourceSearchProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "size"
> {
  value: string;
  onValueChange: (value: string) => void;
  clearLabel?: string;
  inputClassName?: string;
}

/** A full-width search field. The whole field owns focus; clearing preserves scope and focus. */
export const ResourceSearch = forwardRef<HTMLInputElement, ResourceSearchProps>(
  function ResourceSearch(
    {
      value,
      onValueChange,
      clearLabel = "清除搜索",
      className = "",
      inputClassName = "",
      onKeyDown,
      ...props
    },
    ref,
  ) {
    const input = useRef<HTMLInputElement | null>(null);
    return (
      <div className={`ui-resource-search ${className}`.trim()}>
        <Search size={16} aria-hidden="true" />
        <InputPrimitive
          {...props}
          ref={(element: HTMLInputElement | null) => {
            input.current = element;
            if (typeof ref === "function") ref(element);
            else if (ref) ref.current = element;
          }}
          className={inputClassName}
          type="search"
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (
              !event.defaultPrevented &&
              !props.readOnly &&
              !event.nativeEvent.isComposing &&
              event.key === "Escape" &&
              value
            ) {
              event.preventDefault();
              event.stopPropagation();
              onValueChange("");
            }
          }}
        />
        {value && (
          <Hint content={clearLabel}>
            <Button
              variant="ghost"
              size="icon-xs"
              type="button"
              aria-label={clearLabel}
              disabled={props.disabled || props.readOnly}
              onClick={() => {
                onValueChange("");
                input.current?.focus();
              }}
            >
              <X size={14} aria-hidden="true" />
            </Button>
          </Hint>
        )}
      </div>
    );
  },
);

/** Quiet view selectors share arrow-key navigation across resource lists and context panels. */
export function ResourceViews<T extends string>({
  label,
  views,
  value,
  onValueChange,
  className = "",
}: {
  label: string;
  views: readonly { id: T; label: string; preview?: ReactNode; count?: number }[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
}) {
  return (
    <ToggleGroup<T>
      className={`ui-resource-views ${className}`.trim()}
      aria-label={label}
      value={[value]}
      onValueChange={([next]) => {
        // A view is required: pressing the selected item cannot clear it.
        if (next !== undefined) onValueChange(next);
      }}
    >
      {views.map((view) => {
        const item = (
          <ToggleGroupItem
            key={view.id}
            value={view.id}
            aria-label={view.preview ? view.label : undefined}
            tabIndex={view.id === value ? 0 : -1}
            onFocus={(event) => {
              if (view.id !== value && event.currentTarget.matches(":focus-visible")) {
                onValueChange(view.id);
              }
            }}
          >
            {view.preview ?? view.label}
            {view.count !== undefined && <span>{view.count}</span>}
          </ToggleGroupItem>
        );
        return view.preview ? (
          <Hint key={view.id} content={view.label}>
            {item}
          </Hint>
        ) : (
          item
        );
      })}
    </ToggleGroup>
  );
}
