import { localStore } from "@folio/browser-storage";
import { Button } from "@folio/react";
import { useRef, useState } from "react";
import { ArrowRight, Plus } from "lucide-react";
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
  const [dropping, setDropping] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  if (hasBooks || dismissed) return null;
  return (
    <section
      className="reader-welcome"
      aria-label="开始阅读"
      data-dropping={dropping || undefined}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (
          !(
            event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
          )
        )
          setDropping(false);
      }}
      onDrop={() => setDropping(false)}
    >
      <svg viewBox="0 0 176 126" className="reader-welcome-art" aria-hidden="true" fill="none">
        <ellipse cx="90" cy="116" rx="78" ry="5" fill="#17342d" opacity=".09" />
        <g transform="rotate(-11 53 110)">
          <rect x="22" y="29" width="61" height="83" rx="3" fill="#a45939" />
          <path d="M23 34q0-3 3-3h55v79H24z" fill="#efcc98" />
          <path d="M26 49h41M26 53h26" stroke="#a45939" strokeWidth="2" />
        </g>
        <g transform="rotate(12 125 106)">
          <rect x="86" y="28" width="61" height="81" rx="3" fill="#23393b" />
          <rect x="87" y="30" width="57" height="77" rx="2" fill="#607c85" />
          <path d="M128 30h8v24l-4-3-4 3z" fill="#f9ce8d" />
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              d={`M98 ${73 + i * 4}Q122 ${62 + i * 4} 144 ${76 + i * 4}`}
              stroke="#e5e7d0"
            />
          ))}
        </g>
        <rect x="47" y="10" width="77" height="105" rx="4" fill="#143933" />
        <path d="M51 101H121V113H51a6 6 0 0 1 0-12" fill="#fff0d4" />
        <path d="M54 105H121M52 109H121" stroke="#d7be92" />
        <path d="M47 11q0-5 5-5h69q3 0 3 3v92H52q-5 0-5 6z" fill="#236456" />
        <circle cx="96" cy="40" r="16" fill="#f2b96b" />
        <path d="m48 77 21-25 13 8 23-14 19 10v45H48z" fill="#8bb59a" />
        <path d="M47 86Q85 53 124 83V101H51Q47 101 47 106Z" fill="#143933" />
        <path d="M47 72Q89 92 124 65V101H51Q47 101 47 106Z" fill="#184d42" />
        <path d="M55 6v95" stroke="#112f2b" opacity=".65" />
        <path d="M57 6v95" stroke="#a6d3bd" opacity=".5" />
        <path d="M65 105h9v17l-4-3-5 3z" fill="#cf633d" />
        <path
          d="M132 17l8-11m-1 17 13-5M29 13l7 8"
          stroke="#ba8947"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <div>
        <h2>{dropping ? "松开以添加读物" : "从一本书开始"}</h2>
        <p>
          <span>拖入或</span>打开 EPUB、PDF、TXT 等文件，进度自动保存到本机。
        </p>
        <div className="reader-welcome-actions">
          <Button variant="primary" onClick={() => input.current?.click()}>
            <Plus size={17} />
            导入第一本书
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setDismissed(true);
              try {
                localStore.setItem(WELCOME_KEY, "true");
              } catch {
                /* Dismiss for this session. */
              }
            }}
          >
            先读示例
            <ArrowRight size={16} />
          </Button>
        </div>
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
