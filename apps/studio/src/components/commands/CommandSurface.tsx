import { Button, Command, CommandDialog, CommandDialogPopup, IconButton } from "@folio/react";
import { Search, AtSign, BookMarked, ChevronRight, X } from "lucide-react";
import { useRef, type ReactNode, type RefObject } from "react";

interface SurfaceContent {
  mode: "commands" | "search" | null;
  research: boolean;
  text: string;
  field: ReactNode;
  children: ReactNode;
}

export function CommandSurface({
  input,
  onClose,
  onQuery,
  onHighlight,
  ...content
}: SurfaceContent & {
  input: RefObject<HTMLInputElement | null>;
  onClose: () => void;
  onQuery: (value: string) => void;
  onHighlight: (index: number) => void;
}) {
  const open = content.mode !== null;
  // Closing resets the query at once. Keep the last view while the panel fades out,
  // so search results do not turn into the command list on their way.
  const shown = useRef(content);
  if (open) shown.current = content;
  const { mode, research, text, field, children } = shown.current;
  const title = mode === "search" ? "全局搜索" : "命令面板";
  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <CommandDialogPopup
        aria-label={title}
        className={`studio-command-center ${mode === "search" ? "studio-search-dialog" : "studio-command-palette"}${research ? " is-research" : ""}`}
        initialFocus={input}
      >
        <IconButton className="command-close" label="关闭" onClick={onClose}>
          <X size={16} />
        </IconButton>
        {research ? (
          children
        ) : (
          <Command value={text} onValueChange={onQuery} onHighlight={onHighlight}>
            {field}
            {children}
          </Command>
        )}
      </CommandDialogPopup>
    </CommandDialog>
  );
}

export function CommandModes({
  filters,
  inLibrary,
  queryMode,
  collections,
  onPrefix,
  onSearch,
  onLibrary,
}: {
  /** Shown in place of the prefixes while content is being searched. */
  filters: ReactNode;
  inLibrary: boolean;
  queryMode: ReturnType<typeof import("./filters").parseQuery>["mode"];
  collections: number | null;
  onPrefix: (prefix: string) => void;
  onSearch: () => void;
  onLibrary: () => void;
}) {
  return (
    <div className="command-center-modes" role="group" aria-label="搜索方式">
      {filters}
      {inLibrary && (
        <Button variant="ghost" size="sm" onClick={onSearch}>
          <Search size={14} />
          工作区搜索
        </Button>
      )}
      {!inLibrary && !filters && (
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onPrefix(">")}
            aria-pressed={queryMode === "commands"}
          >
            <ChevronRight size={15} />
            命令
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onPrefix("@")}
            aria-pressed={queryMode === "scopes" || queryMode === "scoped"}
          >
            <AtSign size={14} />
            范围
          </Button>
        </>
      )}
      {collections !== null && (
        <Button
          variant="ghost"
          size="sm"
          className="command-center-library"
          aria-label={`资料集合 · ${collections} 个集合`}
          aria-pressed={inLibrary}
          onClick={onLibrary}
        >
          <BookMarked size={14} />
          资料集合{collections > 0 && <span>{collections}</span>}
        </Button>
      )}
    </div>
  );
}
