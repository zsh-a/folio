const COLORS = [
  "#21473f",
  "#a14332",
  "#293f61",
  "#594139",
  "#56384b",
  "#23536a",
  "#803e49",
  "#3d5040",
];

function seedOf(title: string) {
  return Array.from(title).reduce((sum, char) => (sum * 31 + char.codePointAt(0)!) >>> 0, 0);
}

export function jacketColor(title: string) {
  return COLORS[(seedOf(title) >>> 6) % COLORS.length]!;
}

/** The drawing of a generated cover. It depends on the title only, so every place agrees. */
export function BookJacket({ title }: { title: string }) {
  const seed = seedOf(title);
  const jacket = (seed >>> 11) % 5;
  return (
    <svg viewBox="0 0 160 134" preserveAspectRatio="xMidYMax slice" fill="none">
      {jacket === 3 ? (
        <g>
          <path d="M0 41Q70 30 97 134H0Z" fill="#e6a162" />
          <path d="M160 16Q72 41 38 134H160Z" fill="#eedab4" />
          <path d="M160 88Q99 83 70 134H160Z" fill="#233835" />
        </g>
      ) : jacket === 4 ? (
        <g>
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              stroke="#fae6c5"
              opacity={0.9 - i * 0.06}
              strokeWidth={3}
              d={`M${16 + i * 8} 134v-54a45 45 0 0 1 90 0v54`}
            />
          ))}
        </g>
      ) : (
        <circle cx={seed % 2 ? 112 : 47} cy="43" r="25" fill="#f6c579" opacity=".93" />
      )}
      {jacket === 0 ? (
        <g>
          <path d="M0 97L65 30L160 90V134H0Z" fill="#101f22" opacity=".8" />
          <path d="M0 116L124 52L160 94V134H0Z" fill="#f6d8a8" opacity=".65" />
          <path d="M0 80L160 128V134H0Z" fill="#172126" />
        </g>
      ) : (
        jacket < 3 &&
        Array.from({ length: 18 }, (_, i) => (
          <path
            key={i}
            d={
              jacket === 1
                ? `M-24 ${52 + i * 5} Q36 ${96 + i * 6} 82 ${59 + i * 4} T192 ${39 + i * 6}`
                : `M${i * 8 - 118} 151 A76 92 0 0 1 ${i * 8 + 34} 151`
            }
            stroke="#fae6c5"
            strokeWidth="1.2"
            opacity={0.96 - i * 0.027}
          />
        ))
      )}
    </svg>
  );
}
