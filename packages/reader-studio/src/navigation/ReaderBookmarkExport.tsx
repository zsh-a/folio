import { Button } from "@folio/react";
import { Download } from "lucide-react";
import type { ReaderBook, ReaderBookmark } from "@folio/reader-core";
import { downloadReaderBookmarks } from "./bookmarkExport";

export function ReaderBookmarkExport(props: {
  book: ReaderBook;
  bookmarks: ReadonlyArray<ReaderBookmark>;
}) {
  return (
    <Button
      type="button"
      className="reader-bookmark-export"
      aria-label="导出书签（JSON）"
      title="导出全部书签（JSON）"
      disabled={!props.bookmarks.length}
      onClick={() => downloadReaderBookmarks(props.book, props.bookmarks)}
    >
      <Download className="reader-icon" />
      导出
    </Button>
  );
}
