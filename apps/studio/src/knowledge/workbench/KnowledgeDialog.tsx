import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Dialog } from "@folio/react";
import "./dialog.css";

/** Keep drafts mounted after first use and prevent dismissal during a sync or restore. */
export function KnowledgeDialog({
  open,
  title,
  onClose,
  children,
  error,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  error?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const visited = useRef(false);
  const [busy, setBusy] = useState(false);
  if (open) visited.current = true;
  if (!visited.current) return null;
  return (
    <Dialog
      open={open}
      dialogRef={ref}
      placement="sheet"
      title={title}
      closeLabel={`关闭${title}`}
      className="knowledge-dialog"
      fallbackFocus={() =>
        document.querySelector<HTMLElement>('[data-testid="knowledge-status"] button') ??
        document.querySelector<HTMLElement>('button[aria-label="更多操作"]')
      }
      closable={!busy}
      onClose={() => {
        if (!ref.current?.querySelector('[aria-busy="true"]')) onClose();
      }}
    >
      {open && <WatchActivity popup={ref} setBusy={setBusy} />}
      {error && (
        <p role="alert" className="knowledge-alert">
          {error}
        </p>
      )}
      {children}
    </Dialog>
  );
}

// The portal can mount after the trigger. Observe only after the popup ref is attached.
function WatchActivity({
  popup,
  setBusy,
}: {
  popup: RefObject<HTMLDivElement | null>;
  setBusy: (value: boolean) => void;
}) {
  useEffect(() => {
    const dialog = popup.current;
    if (!dialog) return;
    const updateBusy = () => setBusy(!!dialog.querySelector('[aria-busy="true"]'));
    updateBusy();
    const observer = new MutationObserver(updateBusy);
    observer.observe(dialog, { subtree: true, attributeFilter: ["aria-busy"], childList: true });
    return () => observer.disconnect();
  }, [popup, setBusy]);
  return null;
}
