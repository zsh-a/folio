/** A small shoreline print. The horizon dissolves into the page in either theme. */
export function Horizon() {
  return (
    <svg className="home-landscape" aria-hidden="true" viewBox="0 0 510 136" fill="currentColor">
      <defs>
        <linearGradient id="shore-fade">
          <stop stopColor="#fff" stopOpacity="0" />
          <stop offset=".34" stopColor="#fff" stopOpacity=".85" />
          <stop offset=".8" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="shore-print">
          <path fill="url(#shore-fade)" d="M0 0h510v136H0z" />
        </mask>
        <path
          id="shore-pine"
          d="M0 0l-2 6 1-1-3 6 2-1-4 8 3-2-5 9 7-1v4h2v-4l6 1-5-10 3 2-4-8 2 1-3-7 1 1z"
        />
      </defs>
      <g mask="url(#shore-print)">
        <circle cx="336" cy="46" r="23" fill="#e9a05b" />
        <path
          opacity=".13"
          d="M0 76l65-11 19 2 28-12 18 1 19-7 32 1 28-7 10 3 13-6 22 4 21-11 42 20 32 7 45-15 31-6 39-22 32 2 14-5v89H0Z"
        />
        <path
          opacity=".23"
          d="M0 90l71-18 43 6 49-16 25 4 27-7 33 6 37 9 31-2 26-10 22 1 50-9 62-24 34 7v67H0Z"
        />
        <path opacity=".37" d="M0 92l55-5 45-13 34-6 34 9 50 5 34 9 26 12H0z" />
        <path opacity=".52" d="M204 103l60-13 44-4 49-17 19 2 50-13 36-3 48-17v65z" />
        <path opacity=".82" d="M274 103q33-5 50-9l12 1 16-6 33-5 12-6 15 1 41-19 57-14v58Z" />
        <g opacity=".85">
          {[18, 11, 23, 15, 35, 26, 46, 32, 24, 53, 37, 29, 60, 48, 29].map((h, i) => (
            <use
              key={i}
              href="#shore-pine"
              transform={`translate(${354 + i * 8},${94 - i * 2.2 - h}) scale(${h / 28})`}
            />
          ))}
        </g>
        <path opacity=".74" d="M0 78l61 1 43 12 44 4 36 7H0z" />
        <g stroke="currentColor" strokeLinecap="round" fill="none">
          <path
            opacity=".42"
            d="M8 104h475m-324 4h51m34 0h14m28 2h124m-86 4h98m-219 1h54m-66 4h27m89 1h58m-26 4h52m-70 5h41"
          />
          <path
            strokeWidth="1.6"
            d="M154 29q5-1 10 4 2-6 9-8m11-7q4 0 7 3 2-4 7-5m-58 4q2 0 5 2 1-3 5-4"
          />
        </g>
        <path d="M225 101h26l-4 3h-18zM238 82v17h-11zm2 5 7 12h-7z" />
      </g>
    </svg>
  );
}
