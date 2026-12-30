import { Button, IconButton, Input } from "./ui";
import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/** A saved value never enters the DOM. Null keeps it; an empty string starts replacement. */
export function SecretField({
  label,
  action,
  saved,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  action?: ReactNode;
  saved: boolean;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const keep = saved && value === null;
  return (
    <div className="folio-secret-field">
      <div className="ui-field-heading">
        {keep ? <span>{label}</span> : <label htmlFor={id}>{label}</label>}
        {action}
      </div>
      {keep ? (
        <div className="folio-secret-saved">
          <span>密钥已配置</span>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setVisible(false);
              onChange("");
            }}
          >
            替换密钥
          </Button>
        </div>
      ) : (
        <>
          <div className="folio-secret-input">
            <Input
              id={id}
              aria-label={label}
              type={visible ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              value={value ?? ""}
              placeholder={placeholder}
              onChange={(event) => onChange(event.target.value)}
            />
            <IconButton
              type="button"
              size="sm"
              label={visible ? "隐藏" : "显示"}
              title={visible ? "隐藏" : "显示"}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={16} /> : <Eye size={16} />}
            </IconButton>
          </div>
          {saved && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setVisible(false);
                onChange(null);
              }}
            >
              保留原密钥
            </Button>
          )}
        </>
      )}
    </div>
  );
}
