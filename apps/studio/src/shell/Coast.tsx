/** A two-ink landscape for the reading desk. No network assets or animation loop. */
export function Coast() {
  return (
    <svg
      className="desk-coast"
      viewBox="0 0 540 230"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <linearGradient id="coast-water" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--sea)" />
          <stop offset="1" stopColor="var(--bay)" />
        </linearGradient>
        <pattern id="coast-ripples" width="79" height="21" patternUnits="userSpaceOnUse">
          <path
            stroke="var(--sky)"
            opacity=".68"
            strokeWidth=".8"
            d="M2 2h15m5 0h7m10 1h31M12 8h24m22 1h12M-2 15h10m21 1h29m1 0h8m8-1h7"
          />
        </pattern>
        <pattern id="coast-hatch" width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 4 4 0" stroke="var(--sky)" opacity=".35" strokeWidth=".7" />
        </pattern>
        <path
          id="coast-pine"
          d="M0 0-1.1-20-4-4-14-6-9-9-12-9-6-15-11-14-6-19-9-19-5-24-7-23-3-30-5-29 0-44 4-31 2-31 7-25 4-26 10-19 5-20 10-15 6-16 13-10 9-10 15-5 3-4 1-17 1 0Z"
        />
        <g id="coast-bird" stroke="var(--cape)" strokeWidth="1.6" strokeLinecap="round">
          <path d="M0 0q6-.8 10 4Q13-2 20-3" />
        </g>
      </defs>
      <circle cx="300" cy="78" r="35" fill="var(--sun)" />
      <path
        fill="var(--haze)"
        d="M0 150V96l74-16 39 10 32-6 24 10 20 2 43 20 31 1 34 13 72-27 25 1 51-14 32 6 47-21 22 6v70Z"
      />
      <path
        fill="var(--sea)"
        d="M0 94l54 9 22-6 44 16 39 5 18 7 26-1 54 10 24 8H0ZM540 82l-55 15-12 9-33 4-22 8-43 3-48 18h213Z"
      />
      <path d="M0 139H540V230H0Z" fill="url(#coast-water)" />
      <path d="M0 139H540V230H0Z" fill="url(#coast-ripples)" />
      <g stroke="var(--sky)" strokeLinecap="round" strokeWidth="2.2">
        <path d="M281 141h39m-48 4h20m7 0h21m-50 4h9m7 0h31m-46 5h24m9 0h16m-23 5h13m-20 5h16m-3 6h12m-22 6h8m-18 8h14" />
      </g>
      <path fill="var(--bay)" d="m0 114 61 5 16-5 28 12 28 2 20 10 32 5 12 5H0Z" />
      <path
        fill="var(--cape)"
        d="M540 112 482 120 450 129 417 129 383 140 378 146 351 151 341 159 407 167 444 177 434 192 372 207 341 230H540Z"
      />
      <path fill="var(--haze)" d="M404 139 473 122 540 112v12l-68 7-39 9-42 3Z" />
      <path fill="var(--sky)" d="m421 130 4-54h13l5 54Z" />
      <path fill="var(--bay)" d="m432 77 5-1 6 54-7 1Z" />
      <path
        d="M422 76h19m-21 3h23m-16-5V65h10v9m-5-15v5m-4 28v4m-1 12v4"
        stroke="var(--cape)"
        strokeWidth="2"
      />
      <path d="m423 65 9-6 9 6Zm3 65v-9h4v9Z" fill="var(--cape)" />
      <path fill="var(--sky)" d="M395 126h24v9l-24 5Z" />
      <path fill="var(--sun)" d="m391 127 7-9h17l7 9Z" />
      <path d="M403 135v-5h4v5Z" fill="var(--cape)" />
      <use href="#coast-bird" transform="translate(188 61) rotate(-13)" />
      <use href="#coast-bird" transform="translate(226 44) scale(.7) rotate(8)" />
      <use href="#coast-bird" transform="translate(238 66) scale(.5)" />
      <path fill="var(--sky)" d="m243 157 17-35v35Zm20 0v-27l12 27Z" />
      <path d="M261 122v37m-20 1h36l-5 4h-25Z" stroke="var(--cape)" fill="var(--cape)" />
      <path
        fill="var(--ink)"
        d="m540 124-55 14-30 16 14 13-32 9-28 13-24 4-14 11-31 6-43 20h243Z"
      />
      <path d="M540 149 462 174 418 198 372 208 318 230h222Z" fill="url(#coast-hatch)" />
      <path
        d="m540 140-52 10m-10 17-32 11m-3 2-22 6m33-42 23-5m-100 12 32-6m-54 12 27 1m51 49-44 11"
        stroke="var(--sea)"
        strokeWidth="1.5"
      />
      <g fill="var(--ink)">
        {[
          [457, 136, 0.53],
          [466, 136, 0.78],
          [475, 135, 0.58],
          [489, 137, 1.05],
          [498, 133, 0.83],
          [510, 135, 1.55],
          [527, 132, 2],
          [540, 135, 1.4],
          [436, 184, 0.7],
          [452, 185, 0.55],
          [403, 202, 0.65],
          [415, 200, 0.89],
          [391, 206, 0.39],
          [354, 220, 0.48],
        ].map(([x, y, k]) => (
          <use key={x} href="#coast-pine" transform={`translate(${x} ${y}) scale(${k})`} />
        ))}
      </g>
    </svg>
  );
}
