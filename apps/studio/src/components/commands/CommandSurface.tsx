import { Button, Command, CommandDialog, CommandDialogPopup, IconButton } from "@folio/react";
import { Search, AtSign, BookMarked, ChevronRight, X } from "lucide-react";
import type { ReactNode, RefObject } from "react";

export function CommandSurface({
  mode,
  research,
  input,
  onClose,
  text,
  onQuery,
  onHighlight,
  field,
  children,
}: {
  mode: "commands" | "search" | null;
  research: boolean;
  input: RefObject<HTMLInputElement | null>;
  onClose: () => void;
  text: string;
  onQuery: (value: string) => void;
  onHighlight: (index: number) => void;
  field: ReactNode;
  children: ReactNode;
}) {
  const title = mode === "search" ? "全局搜索" : "命令面板";
  return (
    <CommandDialog
      open={mode !== null}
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
  workspaceSearch,
  inLibrary,
  hasContent,
  queryMode,
  collections,
  onPrefix,
  onSearch,
  onLibrary,
}: {
  workspaceSearch: boolean;
  inLibrary: boolean;
  hasContent: boolean;
  queryMode: ReturnType<typeof import("./filters").parseQuery>["mode"];
  collections: number | null;
  onPrefix: (prefix: string) => void;
  onSearch: () => void;
  onLibrary: () => void;
}) {
  return (
    <div className="command-center-modes" role="group" aria-label="搜索方式">
      {(inLibrary || workspaceSearch) && (
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={!inLibrary && hasContent}
          onClick={onSearch}
        >
          <Search size={14} />
          工作区搜索
        </Button>
      )}
      {!inLibrary && (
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
