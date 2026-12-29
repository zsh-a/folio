import type { RegisteredApp } from "./registry";

/** Duotone signs share the same weight and grid as the compact navigation. */
const glyphs: Record<string, React.ReactNode> = {
  markets: (
    <>
      <path d="M4 22V17L11 10L16 14L25 5V22Z" fill="currentColor" opacity=".13" stroke="none" />
      <path d="M3 18L11 10L16 14L25 5M18 5h7v7" />
      <path d="M4 23H25" opacity=".48" />
    </>
  ),
  reader: (
    <>
      <path d="M14 7Q9 3 3 5V22Q9 20 14 24Z" fill="currentColor" fillOpacity=".14" />
      <path d="M14 7Q19 3 25 5V22Q19 20 14 24Z" />
      <path d="M7 10l3 1m-3 4 3 1" opacity=".64" />
    </>
  ),
  knowledge: (
    <>
      <rect x="5" y="3" width="18" height="22" rx="3" />
      <path d="M5 6H10V23H5Z" fill="currentColor" opacity=".16" stroke="none" />
      <path d="M10 3V25M14 9H19M14 13H17" />
    </>
  ),
  diagram: (
    <>
      <rect x="4" y="5" width="15" height="15" rx="3" fill="currentColor" fillOpacity=".1" />
      <circle cx="18" cy="17" r="7" fill="var(--sign-bg)" />
      <circle cx="18" cy="17" r="7" fill="currentColor" fillOpacity=".18" />
    </>
  ),
};
export function AppGlyph({ app }: { app: RegisteredApp }) {
  return (
    <svg
      viewBox="0 0 28 28"
      width="25"
      height="25"
      stroke="currentColor"
      strokeWidth="1.85"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyphs[app.id] ?? <app.icon />}
    </svg>
  );
}
