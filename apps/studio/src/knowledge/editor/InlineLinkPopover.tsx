import { useEffect, useMemo } from "react";
import { Button, Popover, PopoverPopup } from "@folio/react";
import { ExternalLink, Link, Unlink } from "lucide-react";
import { editorUnlink, safeEditorLink, targetValid, type EditorTarget } from "./editorContext";
import { runEditorEdit } from "./editorCommands";

import "./editorContext.css";

export function InlineLinkPopover({
  target,
  onClose,
  onOpenLink,
  onEditLink,
}: {
  target: EditorTarget | null;
  onClose: () => void;
  onEditLink: (target: EditorTarget) => void;
  onOpenLink?: ((target: string) => void) | undefined;
}) {
  const anchor = useMemo(
    () =>
      target && {
        getBoundingClientRect: () => new DOMRect(target.x, target.y, 0, 0),
        contextElement: target.view.contentDOM,
      },
    [target],
  );
  useEffect(() => {
    if (!target) return;
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [target, onClose]);
  const link = target?.link;
  if (!target || !link || !anchor) return null;
  return (
    <Popover
      open
      onOpenChange={(open, details) => {
        if (!open) {
          if (details.reason === "escape-key") target.view.focus();
          onClose();
        }
      }}
    >
      <PopoverPopup
        align="start"
        anchor={anchor}
        positionerProps={{ positionMethod: "fixed", collisionPadding: 8 }}
        aria-label="链接操作"
        className="ui-popover knowledge-inline-link-popover"
        initialFocus={target.keyboard}
        finalFocus={false}
      >
        <div className="knowledge-link-destination" title={link.url}>
          {link.url}
        </div>
        <div className="knowledge-inline-link-actions">
          <Button
            size="sm"
            variant="ghost"
            disabled={!safeEditorLink(link.url) || (link.internal && !onOpenLink)}
            onClick={() => {
              if (!targetValid(target, false)) return onClose();
              if (link.internal) onOpenLink?.(link.target);
              else window.open(link.url, "_blank", "noopener,noreferrer");
              onClose();
            }}
          >
            <ExternalLink size={14} />
            打开
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={target.view.state.readOnly}
            onClick={() => {
              if (targetValid(target)) {
                onEditLink(target);
                onClose();
              }
            }}
          >
            <Link size={14} />
            编辑
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={target.view.state.readOnly}
            onClick={() => {
              if (targetValid(target)) {
                const text = editorUnlink(target);
                runEditorEdit(target.view, {
                  changes: { from: link.from, to: link.to, insert: text },
                  selection: { anchor: link.from + text.length },
                  userEvent: "input",
                });
              }
              onClose();
            }}
          >
            <Unlink size={14} />
            移除链接
          </Button>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
