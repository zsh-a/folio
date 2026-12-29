import { Bookmark, BookmarkCheck } from "lucide-react";
import { useState } from "react";
import { Button, ChoiceSelect, ResourceSearch } from "@folio/react";
import {
  percentageForLocator,
  sameLocator,
  type ReaderBook,
  type ReaderBookmark,
} from "@folio/reader-core";
import { currentTxtChapter } from "../content/txtChapters";
import { ReaderRecordEditor, RemoveRecord } from "../library/ReaderRecordEditor";
import { percent } from "../reading/readerPresentation";
import { reader } from "../state/store";
import { useReader } from "../state/useReader";
import { ReaderBookmarkExport } from "./ReaderBookmarkExport";

export function BookmarkPanel({
  book,
  bookmarks,
  onNavigate,
}: {
  book: ReaderBook;
  bookmarks: readonly ReaderBookmark[];
  onNavigate: () => void;
}) {
  const locator = useReader((state) => state.progressByBook[book.id]?.locator);
  const [term, setTerm] = useState("");
  const [ordered, setOrdered] = useState(false);
  const marked = locator && bookmarks.some((b) => sameLocator(b.locator, locator));
  const query = term.trim().toLocaleLowerCase();
  const matches = bookmarks
    .map((record) => ({
      record,
      chapter: currentTxtChapter(book, record.locator.sectionId)?.label,
      position: percentageForLocator(book, record.locator),
    }))
    .filter(({ record, chapter }) =>
      [record.label, chapter].join(" ").toLocaleLowerCase().includes(query),
    )
    .sort((a, b) => (ordered ? a.position - b.position : b.record.createdAt - a.record.createdAt));
  const open = (id: string) => {
    reader.openBookmark(book.id, id);
    onNavigate();
  };
  return (
    <div className="reader-mobile-sheet-scroll rd-bookmarks">
      <div className="rd-record-tools">
        <Button type="button" variant="ghost" onClick={() => reader.toggleBookmark()}>
          {marked ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
          {marked ? "移除当前位置书签" : "标记当前位置"}
        </Button>
        <ReaderBookmarkExport book={book} bookmarks={bookmarks} />
      </div>
      {bookmarks.length ? (
        <>
          <ResourceSearch
            aria-label="搜索本书书签"
            placeholder="书签或章节名"
            value={term}
            onValueChange={setTerm}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "Enter" && matches[0]) {
                event.preventDefault();
                open(matches[0].record.id);
              }
            }}
          />
          <div className="rd-toc-position">
            <span role="status">{matches.length} 条书签</span>
            <ChoiceSelect
              label="书签排序"
              value={ordered ? "position" : "recent"}
              onValueChange={(value) => setOrdered(value === "position")}
              options={[
                { value: "recent", label: "最近标记" },
                { value: "position", label: "书中顺序" },
              ]}
            />
          </div>
          <div className="reader-mobile-saved-list">
            {!matches.length && <span className="rd-empty-result">没有匹配的书签</span>}
            {matches.map(({ record, chapter, position }) => (
              <div className="reader-mobile-saved-row" key={record.id}>
                <button
                  type="button"
                  className="reader-mobile-saved-item"
                  onClick={() => open(record.id)}
                >
                  <Bookmark
                    className="reader-icon"
                    fill={locator && sameLocator(locator, record.locator) ? "currentColor" : "none"}
                  />
                  <span>
                    <strong>{record.label}</strong>
                    <small>
                      {percent(position)}
                      {chapter && chapter !== record.label ? " · " + chapter : " · 全书"}
                    </small>
                  </span>
                </button>
                <ReaderRecordEditor bookId={book.id} record={record} />
                <RemoveRecord
                  record={record}
                  onRemove={() => reader.removeBookmark(book.id, record.id)}
                />
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="rd-empty-result">标记当前位置，稍后从这里继续阅读。</p>
      )}
    </div>
  );
}
