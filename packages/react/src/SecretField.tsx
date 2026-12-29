import { Button } from "./ui";
import { useId, useState } from "react";

/** Existing secrets are never rendered into an input; null means retain the saved value. */
export function SecretField({
  label,
  saved,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  saved: boolean;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="folio-secret-field">
      {saved && value === null ? <span>{label}</span> : <label htmlFor={id}>{label}</label>}
      {saved && value === null ? (
        <div className="folio-secret-row">
          <span>密钥已配置</span>
          <Button
            type="button"

            onClick={() => {
              setVisible(false);
              onChange("");
            }}
          >
            替换密钥
          </Button>
        </div>
      ) : (
        <div className="folio-secret-row">
          <input
            id={id}
            className="ui-input"
            aria-label={label}
            type={visible ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            value={value ?? ""}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
          <Button
            type="button"

            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            {visible ? "隐藏" : "显示"}
          </Button>
          {saved && (
            <Button
              type="button"

              onClick={() => {
                setVisible(false);
                onChange(null);
              }}
            >
              保留原密钥
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
