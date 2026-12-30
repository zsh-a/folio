import { Fragment } from "react";
import { findTextMatches } from "@folio/core";

import { plainPreview } from "./plainPreview";
export { plainPreview };
export function excerpt(body: string, offset = 0, length = 145) {
  if (body.length <= length) return plainPreview(body);
  // Keep an alias with its target when a match falls inside a long [[id|label]].
  let from = Math.max(0, Math.min(body.length - length, offset - Math.floor(length / 4)));
  const prefix = body.slice(Math.max(0, from - 650), from);
  const start = prefix.lastIndexOf("[[");
  if (start > prefix.lastIndexOf("]]") && !prefix.slice(start).includes("\n"))
    from -= prefix.length - start;
  let to = from + length;
  const sample = body.slice(from, to);
  if (sample.lastIndexOf("[[") > sample.lastIndexOf("]]")) {
    const end = body.slice(to, to + 650).indexOf("]]");
    if (end !== -1) to += end + 2;
  }
  return (from ? "…" : "") + plainPreview(body.slice(from, to)) + (to < body.length ? "…" : "");
}
export function Highlight({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return text;
  const matches = findTextMatches(text, query, 12);
  if (!matches.length) return text;
  return (
    <>
      {matches.map(({ start, end }, i) => (
        <Fragment key={start}>
          {text.slice(matches[i - 1]?.end ?? 0, start)}
          <mark>{text.slice(start, end)}</mark>
        </Fragment>
      ))}
      {text.slice(matches.at(-1)!.end)}
    </>
  );
}
