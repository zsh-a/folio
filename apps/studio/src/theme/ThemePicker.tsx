import { useSyncExternalStore } from "react";
import { themeStore } from "./browser";
import "./theme.css";

// One miniature of the actual rail, list and document, reused across themes.
function ThemeSample({ tone }: { tone: "light" | "dark" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 150 84" data-sample={tone}>
      <rect width="150" height="84" fill="var(--sample-paper)" />
      <rect width="21" height="84" opacity=".09" />
      <rect x="21" width="43" height="84" opacity=".045" />
      <rect x="7" y="9" width="7" height="7" rx="2" fill="var(--sample-ink)" />
      {[26, 40, 54].map((y) => (
        <circle key={y} cx="10.5" cy={y} r="3" opacity=".35" />
      ))}
      <rect x="27" y="10" width="19" height="4" rx="2" opacity=".4" />
      <rect x="24" y="23" width="37" height="10" rx="3" fill="var(--sample-ink)" opacity=".2" />
      <path d="M29 28h21" stroke="var(--sample-ink)" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M29 41h26M29 53h15M29 65h20"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".2"
      />
      <rect x="76" y="16" width="32" height="6" rx="2" opacity=".72" />
      <path
        d="M78 35h58M78 44h50M78 53h56M78 62h33"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".2"
      />
    </svg>
  );
}

export function ThemePicker() {
  const { preference, error } = useSyncExternalStore(themeStore.subscribe, themeStore.getSnapshot);
  return (
    <fieldset className="studio-theme-picker">
      <legend>外观主题</legend>
      <div className="studio-theme-options">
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
              <input
                type="radio"
                name="folio-appearance"
                value={key}
                checked={preference === key}
                onChange={() => themeStore.set(key)}
              />
              {label}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="status" className="studio-theme-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}
