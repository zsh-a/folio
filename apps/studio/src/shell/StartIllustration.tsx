/** Small diagrams of the actions available before the first recent document exists. */
export function StartIllustration({ action }: { action: "note" | "diagram" | "import" }) {
  return (
    <svg
      className="home-start-illustration"
      aria-hidden="true"
      viewBox="0 0 144 76"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {action === "note" ? (
        <>
          <g transform="rotate(-12 66 41)">
            <rect
              x="43"
              y="12"
              width="48"
              height="64"
              rx="5"
              fill="var(--color-overlay)"
              stroke="var(--color-border-strong)"
            />
          </g>
          <g transform="rotate(5 76 45)">
            <rect x="51" y="10" width="50" height="69" rx="5" fill="var(--color-surface)" />
            <path d="M61 24h18" strokeWidth="3" />
            <path d="M61 35h30M61 42h25M61 49h28M61 56h19M61 63h13" opacity=".4" />
            <path
              d="M80 64l2-8 23-27q3-3 6 0t0 6L88 61z"
              fill="var(--color-accent-dim)"
              stroke="var(--color-accent)"
            />
            <path d="M82 56l6 5m14-29 6 6" stroke="var(--color-accent)" />
          </g>
        </>
      ) : action === "diagram" ? (
        <>
          <path d="M52 38h19V20h22M71 38v20h22" strokeDasharray="3 3" />
          <rect x="25" y="26" width="31" height="22" rx="5" fill="var(--color-surface)" />
          <rect x="90" y="11" width="27" height="18" rx="9" fill="var(--color-overlay)" />
          <path
            d="M103 44l16 14-16 14-16-14z"
            fill="var(--color-accent-dim)"
            stroke="var(--color-accent)"
          />
          <path
            d="M49 43l5 18 4-6 8-2z"
            fill="currentColor"
            stroke="var(--color-surface)"
            strokeWidth="2"
          />
        </>
      ) : (
        <>
          <path d="M41 66l-3-44q0-4 4-4h17l7 6h34q4 0 4 4l-1 38" fill="var(--color-overlay)" />
          <g transform="rotate(12 78 33)">
            <path d="M58 56V9a3 3 0 013-3h30l9 10v40Z" fill="var(--color-surface)" />
            <path d="M91 6v10h9M67 22h20m-20 6h15" opacity=".52" />
          </g>
          <path
            d="M40 66l-6-28q-1-4 4-4h68q4 0 3 4l-6 28q-1 4-5 4H45q-4 0-5-4Z"
            fill="var(--color-surface)"
          />
          <path d="M72 61V44m-7 7 7-7 7 7" stroke="var(--color-accent)" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}
