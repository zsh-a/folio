import { useMemo, useState, useEffect, useSyncExternalStore } from "react";
import { ArrowUp, Check, Feather } from "lucide-react";
import {
  Hint,
  useNavigation,
  useOptionalRuntime,
  useUpdateParticipant,
  type RuntimeServices,
} from "@folio/react";
import { workspaceServices } from "../workspace";
import { sideDraft } from "../side-notes/draft";

const PLACEHOLDER = "随手记下一个想法…";

export function QuickNote() {
  const services = useOptionalRuntime();
  if (services) return <NoteField services={services} />;
  return (
    <div className="desk-capture" aria-hidden="true">
      <div className="desk-paper">
        <Feather size={19} />
        <textarea rows={1} placeholder={PLACEHOLDER} disabled />
      </div>
    </div>
  );
}

function NoteField({ services }: { services: RuntimeServices }) {
  const store = workspaceServices(services).knowledge;
  const controller = useMemo(() => sideDraft(store, "home"), [store]);
  const { draft, saved, busy, locked, warning, error } = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  const navigation = useNavigation();
  const [receipt, showReceipt] = useState(false);
  useEffect(() => {
    showReceipt(!!saved);
    if (!saved) return;
    const timer = window.setTimeout(() => showReceipt(false), 4000);
    return () => window.clearTimeout(timer);
  }, [saved]);
  const ready = !!draft.body.trim() && !locked && !busy;
  useUpdateParticipant({
    blocked: () => (busy ? "随手记正在保存" : warning && draft.body ? "请先保存随手记" : null),
    save: () => store.flush(),
  });
  return (
    <section className="desk-capture" aria-label="随手记">
      <div className="desk-paper">
        <Feather size={19} aria-hidden />
        <textarea
          rows={1}
          value={draft.body}
          aria-label="随手记"
          placeholder={PLACEHOLDER}
          disabled={busy || locked}
          onChange={(e) => controller.edit({ body: e.target.value }, null)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") e.currentTarget.blur();
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && ready) {
              e.preventDefault();
              void controller.save();
            }
          }}
        />
        {draft.body ? (
          <Hint content="存入笔记 · Ctrl / ⌘ Enter">
            <button
              className="desk-send"
              aria-label="保存随手记"
              disabled={!ready}
              onClick={() => void controller.save()}
            >
              <ArrowUp size={18} />
            </button>
          </Hint>
        ) : (
          <kbd>{/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} ↵</kbd>
        )}
      </div>
      {receipt && saved && (
        <button
          className="desk-receipt"
          onClick={() => navigation.navigate("/knowledge?note=" + encodeURIComponent(saved.id))}
        >
          <Check size={15} />
          已存入笔记 · 打开
        </button>
      )}
      {(error || warning) && (
        <div role="alert">
          {error ?? warning}
          {locked && <button onClick={() => controller.restore()}>重试</button>}
        </div>
      )}
    </section>
  );
}
