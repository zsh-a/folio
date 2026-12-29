/** A two-ink coastal print. All geometry lives in the same 640 × 180 view box. */
const water = Array.from({ length: 128 }, (_, i) => {
  const depth = (i * 13) % 43;
  const x = (i * 97) % 599;
  const length = 3 + ((i * 61) % 42);
  return `M${x} ${130 + depth}h${length}`;
}).join("");

function Beacon() {
  return (
    <g strokeLinejoin="round">
      <path d="M456 95l6-66h15l7 66" fill="var(--chalk)" stroke="currentColor" strokeWidth="1.6" />
      <path d="M459 56l1.6-15h18l1.6 15zm-3 29 1.6-15h24l1.5 15z" fill="var(--color-sun)" />
      <path opacity=".26" d="M471 30h6l7 65h-11Z" />
      <path d="M456 33h26v-3h-26zm3-16h20l-9-7h-2zm2 0v13h3V17zm14 0v13h3V17zM468 4h2v8h-2z" />
      <path fill="var(--color-sun)" d="M464 19h11v10h-11z" />
      <path fill="var(--chalk)" d="M466 19h4v10h-4z" />
      <path
        stroke="currentColor"
        strokeWidth="1.2"
        fill="none"
        d="M456 30v-5h26v5m-22 0v-5m18 5v-5"
      />
      <path d="M465 62h3v5h-3zm-1 24h4v5h-4zM465 35h3v4h-3z" />
      <path d="M480 95V77h31v18" fill="var(--chalk)" stroke="currentColor" strokeWidth="1.3" />
      <path fill="var(--color-sun)" d="M476 79l7-9h23l9 9Z" />
      <path d="M503 79h8v15h-8zm-16 4h4v6h-4zm9 0h4v6h-4z" />
    </g>
  );
}
export function Horizon() {
  return (
    <svg className="home-landscape" aria-hidden="true" viewBox="0 0 640 180" fill="currentColor">
      <defs>
        <linearGradient id="coast-fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".2" stopColor="white" />
          <stop offset=".9" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="coast-depth" x2="0" y2="1">
          <stop offset="0" stopColor="white" />
          <stop offset=".73" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="coast-paper">
          <path d="M0 0h640v180H0z" fill="url(#coast-fade)" />
        </mask>
        <mask id="coast-water">
          <path d="M0 0h640v180H0z" fill="url(#coast-depth)" />
        </mask>
        <mask id="coast-moon">
          <circle cx="339" cy="65" r="38" fill="white" />
          <circle className="shore-night" cx="355" cy="50" r="34" fill="black" />
        </mask>
        <pattern
          id="coast-hatch"
          patternUnits="userSpaceOnUse"
          width="5"
          height="8"
          patternTransform="skewX(-26)"
        >
          <path d="M1 0v8" stroke="var(--chalk)" strokeWidth="1" opacity=".46" />
        </pattern>
        <path
          id="coast-fir"
          d="M0 0l-3 10 2-1-5 10 3-2-6 10 5-2-7 11 6-2-8 9 12-2v6h3v-6l10 2-7-10 6 2-8-10 5 1-5-10 4 2-6-10 2 1Z"
        />
        <path id="coast-gull" d="M0 0q9-2 16 5 4-10 16-11-11 3-15 15Q10 1 0 0Z" />
      </defs>
      <g mask="url(#coast-paper)">
        <g className="shore-night" fill="var(--color-sun)">
          <path d="M401 21l1 5 5 1-5 1-1 5-1-5-5-1 5-1zm-134 8 1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
          <circle cx="294" cy="22" r="1.5" />
          <circle cx="417" cy="54" r="1.4" />
          <circle cx="195" cy="54" r="1.6" />
          <path d="M461 24l-151 33 151-36Z" opacity=".26" />
        </g>
        <circle cx="339" cy="65" r="38" fill="var(--color-sun)" mask="url(#coast-moon)" />
        <path
          d="M258 55h61m-45 5h23m57 15h51m-46 3h11"
          fill="none"
          stroke="var(--color-bg)"
          strokeWidth="2"
          opacity=".85"
        />
        <use href="#coast-gull" transform="translate(176 52) rotate(-9) scale(.86)" />
        <use href="#coast-gull" transform="translate(211 38) rotate(7) scale(.66)" />
        <use href="#coast-gull" transform="translate(200 65) rotate(8) scale(.46)" />
        <path
          d="M0 122l57-20 28 2 25-12 18 2 29-8 25 11 18-2 16 5 32-12 18 1 22-10 24 9 10-2 29 12 19-1 52-28 35 6 56 24 44 14v15H0Z"
          opacity=".13"
        />
        <path
          d="M216 125l52-15 18-3 30-10 31 6 18-4 21-14 16-2 17-8 34 15 15-2 14 40H216Z"
          opacity=".24"
        />
        <path d="M0 128V86l46-15 32 10 21-2 33 14 22 1 17 7 14-2 52 19 43 10Z" opacity=".37" />
        <path d="M0 128v-24l73-10 25 10 26 2 15 6 26 2 27 9 38 5Z" opacity=".6" />
        <path d="M0 128h640v52H0Z" opacity=".18" mask="url(#coast-water)" />
        <g fill="none" stroke="currentColor" mask="url(#coast-water)">
          <path d="M0 128h640" opacity=".62" />
          <path d={water} opacity=".52" />
          <path
            d="M294 131h80m-62 3h31m-17 4h35m-50 4h30m-12 6h20m-25 5h13"
            stroke="var(--color-sun)"
            strokeWidth="2"
          />
        </g>
        <path
          d="M394 114l27-18 11 2 17-10 14-1 21 2 35-9 36 1 8-6 44-2 33-5v61H377Z"
          opacity=".73"
        />
        <Beacon />
        <g>
          <use href="#coast-fir" transform="translate(527 50) scale(.94)" />
          <use href="#coast-fir" transform="translate(542 20) scale(1.56)" />
          <use href="#coast-fir" transform="translate(561 35) scale(1.24)" />
          <use href="#coast-fir" transform="translate(573 53) scale(.82)" />
          <use href="#coast-fir" transform="translate(593 43) scale(1.15)" />
          <use href="#coast-fir" transform="translate(613 60) scale(.79)" />
        </g>
        <path d="M345 130l18-6 14 1 7-11 25-4 20-7 9 1 11-9 18-2 11-6 21 5 18-9 23-3 27 2 20-5 53 7v47l-94-1-13 3-42-2-20 2-9-4-15 2-32-3z" />
        <path
          d="M394 127l20-16 21-4 14-10 18-2-27 14-12 11-13 2-8 5zm74-2 21-31 29-8-31 20-6 11zm48 1 28-43 22 1-15 20-11 5-6 14z"
          fill="url(#coast-hatch)"
        />
        <path
          fill="none"
          stroke="var(--chalk)"
          opacity=".74"
          d="M370 127l33-11 6 1-12 6m50 2 7-8 18-11m37-5 14-10m15 35 20-14 10-15 20-8"
        />
        <path
          d="M398 134h175m-170 4h34m14 0h50m-92 4h62m31-4h65m-111 8h87m-78 5h38m-22 5h16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          opacity=".6"
        />
        <path d="M227 139h47l-8 6h-33zm25-47v44h-22z" />
        <path fill="var(--color-sun)" d="M255 99l15 37h-15z" />
        <path d="M218 146h58m-40 4h26m-14 4h8" fill="none" stroke="currentColor" opacity=".65" />
      </g>
    </svg>
  );
}
