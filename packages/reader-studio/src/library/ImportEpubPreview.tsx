import { Button } from "@folio/react";
import type { ReaderBook } from "@folio/reader-core";
import { ComicImage } from "../reading/ComicImage";
import "./import-preview.css";

/** Show real artwork or a plain-text excerpt without assuming that the rest
 * of the publication uses the same layout as its opening chapter. */
export function ImportEpubPreview({ book, onCancel }: { book: ReaderBook; onCancel: () => void }) {
  const section = book.sections[0]!;
  return (
    <main id="reader-content" aria-label="EPUB 导入预览" className="reader-import-preview">
      <header>
        <strong>{book.title}</strong>
        <span role="status">正在整理章节</span>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          取消导入
        </Button>
      </header>
      <div className="reader-epub-opening">
        {section.kind === "image" ? (
          <ComicImage
            book={book}
            page={{ section, index: 0, count: 1 }}
            position={0}
            edge={window.innerWidth <= 860 ? 1024 : 2048}
            alt={section.label}
          />
        ) : (
          <p>{section.text.slice(0, 1600)}</p>
        )}
      </div>
    </main>
  );
}
