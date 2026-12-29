/** A blue-hour lake print. Keep the paper transparent so it works over a custom background. */
const trees = [
  11, 16, 13, 23, 18, 27, 22, 38, 20, 30, 40, 31, 51, 37, 62, 40, 48, 70, 45, 34, 53, 39, 66, 47,
];

export function Horizon() {
  return (
    <svg className="home-landscape" aria-hidden="true" viewBox="0 0 510 136" fill="currentColor">
      <defs>
        <linearGradient id="shore-fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".32" stopColor="white" />
          <stop offset=".86" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="shore-water" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".2" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
        <mask id="shore-print">
          <path fill="url(#shore-fade)" d="M0 0h510v136H0z" />
        </mask>
        <mask id="moon-phase">
          <rect width="510" height="136" fill="white" />
          <circle className="shore-night" cx="331" cy="29" r="22" fill="black" />
        </mask>
        <path
          id="shore-pine"
          d="M0 0l-2 9 1-1-3 7 2-1-4 8 3-1-5 9 4-2-5 9 8-2v5h2v-5l8 2-6-11 3 2-4-9 3 1-4-8 2 1-2-6z"
        />
      </defs>
      <g mask="url(#shore-print)">
        <circle cx="322" cy="38" r="24" fill="var(--color-sun)" mask="url(#moon-phase)" />
        <g className="shore-night" fill="var(--color-sun)">
          <circle cx="272" cy="22" r="1.5" />
          <circle cx="297" cy="13" r="1" />
          <circle cx="375" cy="42" r="1" />
          <path d="M356 18l1 4 4 1-4 1-1 4-1-4-4-1 4-1z" />
        </g>
        <path
          opacity=".14"
          d="M0 74l50-19 14 2 26-12 6 2 38-18 23 11 10-2 36 19 71 20 58-28 18 6 24-7 35-25 11 4 39-18 51 31v58H0z"
        />
        <path
          opacity=".29"
          d="M14 96l96-43 30 7 34-12 11 1 40-29 22 17 10 1 29 20 23 3 25 8 28 29z"
        />
        <path
          opacity=".52"
          d="M225 20l-8 22 11-4 7 9 22 11-3-7 29 17 32 12-7-13-22-9-29-20-10-1z"
        />
        <path
          fill="var(--color-bg)"
          opacity=".86"
          d="M193 43l32-23-4 12-6-1-6 8-3-3zm33-20 21 14 10 1 14 10-17-6-4 2-8-5-3 2z"
        />
        <path opacity=".38" d="M0 83l66-24 28 6 31-5 51 13 25 10 56 9 34 6H0Z" />
        <path opacity=".46" d="M216 98l71-24 46-4 39-14 28 1 46-18 20 4 44-15v70z" />
        <path
          opacity=".67"
          d="M0 69l50 4 35 8 19-1 48 12 36 6H0Zm290 29 24-9 34-7 73-15 33-13 56-8v52Z"
        />
        <path d="M0 98h510v37H0Z" fill="url(#shore-water)" />
        <g className="shore-ink">
          <path d="M332 99l19-7 18-1 40-12 33-2 26-8 42-2v33Z" />
          {trees.map((h, i) => (
            <use
              key={i}
              href="#shore-pine"
              transform={`translate(${356 + i * 6.5},${96 - i * 1.15 - h}) scale(${h / 40})`}
            />
          ))}
          <path d="M0 86l38 3 31-1 9 3 28 2 18 6H0z" />
          <g stroke="currentColor" strokeLinecap="round" fill="none">
            <path
              opacity=".44"
              d="M8 102h126m41 1h30m46 4h17m85-4h140m-104 5h78m-47 6h53m-126 5h31m-16 4h15M64 109h95m-13 5h26m23 0h50m-28 5h12"
            />
            <path
              strokeWidth="1.6"
              d="M93 30q5-1 10 4 2-6 9-8m11-7q4 0 7 3 2-4 7-5m-58 4q2 0 5 2 1-3 5-4"
            />
          </g>
          <path d="M197 103h30l-6 4h-20zm17-25v23h-14zm2 7 8 16h-8z" />
        </g>
        <path
          d="M300 100h44m-39 4h27m-30 5h15m7 0h7m-14 5h20m-28 6h14"
          fill="none"
          stroke="var(--color-sun)"
          opacity=".85"
          strokeWidth="1.5"
        />
      </g>
    </svg>
  );
}
