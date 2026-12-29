import type { RegisteredApp } from "./registry";

/** Small objects for the four primary workspaces; tools use their registered outline icon. */
const glyphs: Record<string, React.ReactNode> = {
  markets: (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path fill="#9fcddd" d="M5 27l8-2v16l-8 2z" />
      <path fill="#548db3" d="M17 17l8-2v23l-8 2z" />
      <path fill="#80b4ce" d="M29 22l8-2v15l-8 2z" />
      <path fill="#24679a" d="M41 10l8-2v24l-8 2z" />
      <path
        stroke="var(--trend-line,#183953)"
        strokeWidth="3"
        fill="none"
        d="M5 20L20 8l12 5L44 3m-8 1 8-1v7"
      />
    </g>
  ),
  reader: (
    <g strokeLinejoin="round">
      <path fill="#47655b" d="M4 13q13-5 22 4 9-8 22-5v29q-11-3-22 4-10-7-22-3z" />
      <path fill="#90b8a2" d="M1 9q12-4 24 5v27Q14 33 1 37Z" />
      <path fill="#609880" d="M51 8q-13-4-24 6v27q11-9 24-5Z" />
      <path
        stroke="#e4f2db"
        strokeWidth="1.6"
        fill="none"
        d="M7 15q7-1 13 3M7 21q6-1 13 3m-13 3q5-1 9 1m16-10q5-5 13-4m-13 10q5-5 13-4m-13 10 7-4"
      />
      <path fill="#f8d39b" d="M38 7l7-1v15l-4-2-3 4Z" />
    </g>
  ),
  knowledge: (
    <g transform="rotate(-10 26 24)">
      <rect x="9" y="4" width="35" height="42" rx="5" fill="#9b5230" />
      <rect x="11" y="6" width="31" height="38" rx="4" fill="#fff3d5" />
      <rect x="8" y="2" width="36" height="39" rx="5" fill="#e49254" />
      <path fill="#ba622d" d="M14 2h3v39h-3z" />
      <path fill="#924528" d="M32 36h6v12l-3-2-3 2z" />
      <rect x="21" y="10" width="17" height="10" fill="#fff0d3" rx="1.5" />
      <path d="M24 14h11m-11 3h7" stroke="#cf7940" strokeWidth="1.5" />
    </g>
  ),
  diagram: (
    <g strokeLinejoin="round">
      <path d="M12 14l11 20 18-23M12 14l29-3" fill="none" stroke="#8476b7" strokeWidth="2" />
      <circle cx="11" cy="14" r="9" fill="#b8a5da" />
      <rect
        x="33"
        y="3"
        width="16"
        height="16"
        rx="4"
        fill="#7663aa"
        transform="rotate(12 41 11)"
      />
      <path d="M22 24l13 21H10Z" fill="#9581c7" />
      <path d="M37 28l13 6-6 2-3 7z" stroke="#4e4578" fill="#e5dffb" strokeWidth="2" />
    </g>
  ),
};
export function AppGlyph({ app }: { app: RegisteredApp }) {
  const shape = glyphs[app.id];
  return shape ? (
    <svg viewBox="0 0 52 50" width="48" height="46">
      {shape}
    </svg>
  ) : (
    <app.icon />
  );
}
