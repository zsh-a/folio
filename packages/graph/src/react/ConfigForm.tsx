import { Checkbox, ChoiceSelect, Input } from "@folio/react";
import type { ConfigField, OperationDef } from "../model";

/**
 * 节点配置表单：由 OperationDef.config 声明式字段自动生成，不手写表单。
 * 样式只依赖 --color-* 设计变量。
 */
export function ConfigForm(props: {
  readonly op: OperationDef;
  readonly value: Record<string, unknown>;
  readonly onChange: (patch: Record<string, unknown>) => void;
}) {
  const fields = props.op.config ?? [];
  if (fields.length === 0) {
    return (
      <div style={{ fontSize: "var(--text-xs)", color: "var(--color-faint)" }}>
        该节点无可配置项
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {fields.map((field) => (
        <Field
          key={field.key}
          field={field}
          value={props.value[field.key] ?? field.default}
          onChange={(v) => props.onChange({ [field.key]: v })}
        />
      ))}
    </div>
  );
}

function Field(props: {
  readonly field: ConfigField;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
}) {
  const { field, value } = props;
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--color-faint)" }}>{field.label}</span>
      {field.kind === "boolean" ? (
        <Checkbox checked={value === true} onCheckedChange={props.onChange} />
      ) : field.kind === "select" ? (
        <ChoiceSelect
          value={typeof value === "string" ? value : ""}
          onValueChange={(next) => props.onChange(next)}
          label={field.label}
          options={field.options ?? []}
        />
      ) : field.kind === "number" ? (
        <Input
          type="number"
          value={typeof value === "number" ? value : Number(value ?? field.default)}
          onChange={(e) => props.onChange(e.target.valueAsNumber)}
        />
      ) : (
        <Input
          type="text"
          value={typeof value === "string" ? value : ""}
          onChange={(e) => props.onChange(e.target.value)}
        />
      )}
    </label>
  );
}
