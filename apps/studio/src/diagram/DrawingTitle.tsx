import { useEffect, useState } from "react";
import { AlertCircle, Check, CircleDot } from "lucide-react";
import type { DiagramDraft, DiagramDraftState } from "@folio/diagram-core/store";

export function DrawingTitle({ draft, state }: { draft: DiagramDraft; state: DiagramDraftState }) {
  const [title, setTitle] = useState(state.document.title);
  useEffect(() => setTitle(state.document.title), [state.document.title]);
  const saveLabel = state.error
    ? "保存失败"
    : state.saving
      ? "保存中…"
      : state.dirty
        ? "未保存"
        : "已保存";
  return (
    <>
      <input
        className="diagram-title"
        aria-label="图表名称"
        value={title}
        maxLength={200}
        onChange={(event) => setTitle(event.target.value)}
        onBlur={() => {
          if (title.trim() && title.trim() !== state.document.title)
            draft.change({ title: title.trim() });
          else setTitle(state.document.title);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            event.preventDefault();
            setTitle(state.document.title);
            event.currentTarget.select();
          }
        }}
      />
      <span
        className="diagram-save-state"
        role="status"
        aria-label={saveLabel}
        title={saveLabel}
        data-dirty={state.dirty}
        data-error={!!state.error}
      >
        {state.error ? (
          <AlertCircle size={14} aria-hidden="true" />
        ) : state.saving || state.dirty ? (
          <CircleDot size={14} aria-hidden="true" />
        ) : (
          <Check size={14} aria-hidden="true" />
        )}
        <span className="diagram-save-label">{saveLabel}</span>
      </span>
    </>
  );
}
