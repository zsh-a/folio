import { localStore } from "@folio/browser-storage";
import { useRef, useState } from "react";
import { BookOpen, Upload } from "lucide-react";
import { readerAcceptAttribute } from "@folio/reader-core";
import { useReader } from "../state/useReader";
import "./reader-welcome.css";

const WELCOME_KEY = "folio-reader-welcome-dismissed";
export function ReaderWelcome({ onImport }: { onImport: (files: readonly File[]) => void }) {
  const hasBooks = useReader((state) =>
    state.library.some((book) => book.id !== "demo-reading-space"),
  );
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStore.getItem(WELCOME_KEY) === "true";
    } catch {
      return false;
    }
  });
  const input = useRef<HTMLInputElement>(null);
  if (hasBooks || dismissed) return null;
  return (
    <section className="reader-welcome" aria-label="开始阅读">
      <svg viewBox="0 0 96 70" className="reader-welcome-art" aria-hidden="true" fill="none">
        <path d="M9 53 81 51 86 64 8 66Z" fill="#557595" />
        <path d="m11 54 57-1v10l-57 1Z" fill="#f2e3c5" />
        <path d="M13 54h53m-52 4h38" stroke="#bba184" strokeWidth=".8" />
        <path d="m14 42 64-3-1 11-64 2z" fill="#bf6644" />
        <path d="m70 41 7-.4-.5 7-7 .5z" fill="#f1d3aa" />
        <path d="M4 9q26-4 42 9Q63 2 89 6l6 32Q67 33 49 44 27 34 1 41Z" fill="#486d60" />
        <path d="M8 5Q28 1 46 16l2 24Q32 27 5 34Z" fill="#9ac8ac" />
        <path d="M86 1Q61 0 48 16l2 24q14-13 40-9Z" fill="#679983" />
        <path
          d="M14 13q16-4 25 4m-25 2q10-3 22 3m19-5q10-8 24-8m-24 14q8-8 24-8"
          stroke="#fff1d2"
          strokeWidth="1.8"
        />
        <path d="m65 4 8-2v23l-4-3-4 4Z" fill="#ffd689" />
      </svg>
      <div>
        <h2>从一本书开始</h2>
        <p>打开 EPUB、PDF 或 TXT，自动记住进度。</p>
      </div>
      <div className="reader-welcome-actions">
        <button
          type="button"
          className="ui-btn ui-btn-primary"
          onClick={() => input.current?.click()}
        >
          <Upload size={18} />
          导入第一本书
        </button>
        <button
          type="button"
          className="ui-btn ui-btn-ghost"
          onClick={() => {
            setDismissed(true);
            try {
              localStore.setItem(WELCOME_KEY, "true");
            } catch {
              /* Dismiss for this session. */
            }
          }}
        >
          <BookOpen size={18} />
          先读示例
        </button>
      </div>
      <input
        ref={input}
        hidden
        type="file"
        multiple
        accept={readerAcceptAttribute()}
        aria-label="导入第一本书的文件"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) onImport(files);
        }}
      />
    </section>
  );
}
