import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Drawer, IconButton } from "@folio/react";
import { ArrowLeft } from "lucide-react";

/** Mobile uses a routed page, not a modal: the underlying market keeps its scroll and selection. */
export function StockSurface({
  open,
  onClose,
  narrow,
  wide,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  narrow: boolean;
  wide: boolean;
  title: string;
  children: ReactNode;
}) {
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (open && narrow) back.current?.focus({ preventScroll: true });
  }, [open, narrow]);
  if (!narrow)
    return (
      <Drawer
        open={open}
        onClose={onClose}
        title={title}
        className={"ma-stock-detail" + (wide ? " wide" : "")}
      >
        {children}
      </Drawer>
    );
  if (!open) return null;
  return (
    <article
      className="ma-stock-detail compact ma-stock-page"
      aria-label="证券详情"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing)
          return;
        if (event.currentTarget.querySelector('[aria-expanded="true"]')) return;
        event.stopPropagation();
        onClose();
      }}
    >
      <header>
        <IconButton ref={back} label="返回市场" onClick={onClose}>
          <ArrowLeft size={20} />
        </IconButton>
        <h1>{title}</h1>
      </header>
      <div className="ma-stock-content">{children}</div>
    </article>
  );
}
