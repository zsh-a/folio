import { Textarea, Input, Button } from "@folio/react";
import { useId, useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import type { ReaderAnnotation, ReaderBookmark } from "@folio/reader-core";
import { ReaderSheet } from "../workbench/ReaderSheet";
import { reader } from "../state/store";

export function ReaderRecordEditor(props: {
  bookId: string;
  record: ReaderBookmark | ReaderAnnotation;
}) {
  const title = useId();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const annotation = "note" in props.record;
  const label = annotation ? "编辑笔记" : "重命名书签";
  return (
    <>
      <button
        type="button"
        className="reader-record-edit"
        aria-label={`${label} ${props.record.label}`}
        title={label}
        onClick={() => {
          setValue("note" in props.record ? props.record.note : props.record.label);
          setOpen(true);
        }}
      >
        <Pencil className="reader-icon" />
      </button>
      <ReaderSheet open={open} onClose={() => setOpen(false)} labelId={title}>
        <form
          className="reader-mobile-sheet reader-data-sheet rd-record-editor"
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (event.ctrlKey || event.metaKey) &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              event.currentTarget.requestSubmit();
            }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!value.trim()) return;
            if (annotation) reader.updateAnnotation(props.bookId, props.record.id, value);
            else reader.renameBookmark(props.bookId, props.record.id, value);
            setOpen(false);
          }}
        >
          <header className="reader-data-heading">
            <h2 id={title}>{label}</h2>
            <Button
              type="button"
              variant="ghost"
              size="lg"
              iconOnly
              aria-label={`关闭${label}`}
              onClick={() => setOpen(false)}
            >
              <X className="reader-icon" />
            </Button>
          </header>
          {"note" in props.record && props.record.locator.textAnchor?.exact && (
            <blockquote>{props.record.locator.textAnchor.exact}</blockquote>
          )}
          <label>
            {annotation ? "笔记内容" : "书签名称"}
            {annotation ? (
              <Textarea
                autoFocus
                aria-label="笔记内容"
                maxLength={2000}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            ) : (
              <Input
                autoFocus
                aria-label="书签名称"
                onFocus={(event) => event.currentTarget.select()}
                maxLength={160}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            )}
          </label>
          <footer>
            <small>
              {value.length} / {annotation ? 2000 : 160}
            </small>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button type="submit" variant="primary" size="lg" disabled={!value.trim()}>
              保存修改
            </Button>
          </footer>
        </form>
      </ReaderSheet>
    </>
  );
}

export function RemoveRecord({
  record,
  onRemove,
}: {
  record: ReaderBookmark | ReaderAnnotation;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const name = "note" in record ? "笔记" : "书签";
  const content = "note" in record ? record.note || record.locator.textAnchor?.exact : record.label;
  return (
    <>
      <button
        type="button"
        className="reader-mobile-saved-remove"
        aria-label={`移除${name} ${record.label}`}
        title={`移除${name}`}
        onClick={() => setOpen(true)}
      >
        <Trash2 size={16} />
      </button>
      <ReaderSheet open={open} labelId={id} onClose={() => setOpen(false)}>
        <section className="reader-mobile-sheet reader-data-sheet rd-record-editor">
          <h2 id={id}>移除这条{name}？</h2>
          <blockquote>{content}</blockquote>
          <footer>
            <Button type="button" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                setOpen(false);
                onRemove();
              }}
            >
              确认移除
            </Button>
          </footer>
        </section>
      </ReaderSheet>
    </>
  );
}
