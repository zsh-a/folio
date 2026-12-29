/** A stack of ink contours. Each sheet interpolates between the two ridge lines. */
function ridge(depth: number) {
  const t = depth;
  return `M-12 ${145 + 10 * t}
    C68 ${151 - 53 * t} 91 ${112 + 48 * t} 151 ${118 + 39 * t}
    S252 ${178 - 116 * t} 323 ${89 + 46 * t}
    S420 ${45 + 101 * t} 482 ${73 + 58 * t}
    S580 ${149 - 80 * t} 680 ${24 + 102 * t}`;
}

export function Horizon() {
  return (
    <svg className="home-landscape" aria-hidden="true" viewBox="0 0 672 192" fill="none">
      <defs>
        <linearGradient id="ridge-ink">
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset=".28" stopColor="currentColor" stopOpacity=".5" />
          <stop offset=".76" stopColor="currentColor" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ridge-sun" x2="0" y2="1">
          <stop stopColor="var(--color-sun)" />
          <stop offset="1" stopColor="var(--color-sun)" stopOpacity=".38" />
        </linearGradient>
      </defs>
      <circle cx="476" cy="57" r="35" fill="url(#ridge-sun)" />
      <path d={ridge(0) + " L680 192 H-12Z"} fill="var(--color-surface)" />
      <g stroke="url(#ridge-ink)" strokeWidth=".95">
        {Array.from({ length: 40 }, (_, i) => (
          <path key={i} d={ridge(i / 39)} opacity={0.92 - i / 94} />
        ))}
      </g>
    </svg>
  );
}
