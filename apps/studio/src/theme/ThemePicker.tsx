import { Radio, RadioGroup } from "@folio/react";
import { useSyncExternalStore } from "react";
import { themeStore } from "./browser";
import "./theme.css";

// One miniature of the actual rail, list and document, reused across themes.
function ThemeSample({ tone }: { tone: "light" | "dark" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 150 84" data-sample={tone}>
      <rect width="150" height="84" fill="var(--sample-paper)" />
      <rect x="14" y="3" width="133" height="78" rx="4" fill="var(--sample-surface)" />
      <rect x="14" y="3" width="36" height="78" rx="4" fill="var(--sample-paper)" opacity=".65" />
      <path d="M4 9l6-1.5V9l-4.5 1V14H4ZM7 11l3-.65V12l-3 .7Z" fill="var(--sample-ink)" />
      {[23, 33, 43, 53, 73].map((y) => (
        <rect key={y} x="5" y={y} width="4" height="4" rx="1.5" opacity=".35" />
      ))}
      <rect x="18" y="9" width="17" height="3" rx="1.5" opacity=".6" />
      <rect x="17" y="30" width="30" height="9" rx="2" fill="currentColor" opacity=".085" />
      <path
        d="M21 24h15M21 34h19M21 44h11M21 54h16"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity=".32"
      />
      <path d="M50 15H147" stroke="currentColor" opacity=".15" />
      <path
        d="M58 10h16m7 0h13m34 0h11"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity=".36"
      />
      <rect x="70" y="28" width="32" height="5" rx="2" opacity=".85" />
      <path
        d="M71 44h56m-56 8h49m-49 8h55"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".21"
      />
    </svg>
  );
}

export function ThemePicker() {
  const { preference, error } = useSyncExternalStore(themeStore.subscribe, themeStore.getSnapshot);
  return (
    <fieldset className="studio-theme-picker">
      <legend>外观主题</legend>
      <RadioGroup
        aria-label="外观主题"
        className="studio-theme-options"
        name="folio-appearance"
        value={preference}
        onValueChange={themeStore.set}
      >
        {(
          [
            ["system", "跟随系统"],
            ["light", "浅色"],
            ["dark", "深色"],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <span className="studio-theme-sample">
              {key !== "dark" && <ThemeSample tone="light" />}
              {key !== "light" && <ThemeSample tone="dark" />}
            </span>
            <span className="studio-theme-label">
              <Radio value={key} />
              {label}
            </span>
          </label>
        ))}
      </RadioGroup>
      {error && (
        <p role="status" className="studio-theme-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}
