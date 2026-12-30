/** start/end and breaks address the original, trimmed reader search text. We
 * never mutate that string: removed running heads leave gaps in the offsets. */
export interface PdfFlowBlock {
  start: number;
  end: number;
  heading: boolean;
  top: number;
  bottom: number;
  /** Insert visual spaces at these Latin line wraps without shifting offsets. */
  breaks: number[];
}
export interface PdfFlowPage {
  text: string;
  blocks: PdfFlowBlock[];
  continuesFromPrevious: boolean;
  continuesToNext: boolean;
}

interface Fragment {
  str: string;
  transform: number[];
  width: number;
  height: number;
  dir: string;
}

export interface FlowInput {
  text: string;
  view: readonly number[];
  items: Fragment[];
  margins: string[];
}

interface Line {
  start: number;
  end: number;
  left: number;
  right: number;
  y: number;
  em: number;
}

const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const space = /\s+/gu;
const pageLabel = /^(?:[-—·•]?(?:第?\d{1,5}页?|[ivxlcdm]{1,7})[-—·•]?|page\d+)$/iu;
const chapter =
  /^(?:第[一二三四五六七八九十百零〇\d]+(?:部分|[章节讲部篇卷])|chapter\s+\d+\b|[一二三四五六七八九十]+、)/iu;
const terminal = /[。！？.!?…：:][”’」』"')）]*$/u;
const math = /[∫∑∏√∂∇∝∈∞∮≈≠]|[A-Za-z0-9()]\s*=\s*[-+\w(]/u;

export function marginKey(value: string) {
  return value.replace(space, "").replace(/\d+/gu, "#");
}

/** Preserve source order rather than sorting arbitrary text runs: a second
 * column, overprinted OCR, or an equation is safer in its original layout. */
function linesFor(input: FlowInput, width: number) {
  const lines: Line[] = [];
  const raw = input.items.map((item) => item.str).join("");
  let offset = raw.trimStart().length - raw.length;
  for (const item of input.items) {
    const start = offset + item.str.length - item.str.trimStart().length;
    const end = offset + item.str.trimEnd().length;
    offset += item.str.length;
    if (start >= end) continue;
    const [a, b, c, d, x, baseline] = item.transform;
    const em = item.height;
    if (
      item.dir !== "ltr" ||
      ![a, b, c, d, x, baseline, item.width, em].every(Number.isFinite) ||
      a! <= 0 ||
      d! <= 0 ||
      em <= 0 ||
      Math.abs(b!) > em * 0.1 ||
      Math.abs(c!) > em * 0.3
    )
      return;
    const left = x! - input.view[0]!;
    const right = left + item.width;
    const y = input.view[3]! - baseline!;
    const last = lines.at(-1);
    if (!last || Math.abs(y - last.y) > Math.max(last.em, em) * 0.45) {
      lines.push({ start, end, left, right, y, em });
      continue;
    }
    const gap = left - last.right;
    if (gap < -0.55 * em || gap > Math.max(width * 0.045, 2.3 * em)) return;
    last.end = end;
    last.right = Math.max(right, last.right);
    last.em = Math.max(em, last.em);
  }
  return lines;
}

function needsSpace(text: string, before: number, after: number) {
  if (before !== after) return false;
  return (
    /[\p{Script=Latin}\d,.;:!?)]/u.test(text[before - 1]!) &&
    /[\p{Script=Latin}\d(]/u.test(text[after]!)
  );
}

export function analyzePdfFlow(input: FlowInput): PdfFlowPage | null {
  const { text, view, margins } = input;
  const width = view[2]! - view[0]!;
  const height = view[3]! - view[1]!;
  if (!(width > 0 && height > 0) || !text || text.includes("\u0000") || text.includes("\uFFFD"))
    return null;
  const rows = linesFor(input, width);
  if (!rows?.length || rows.length > 300) return null;

  const value = (line: Line) => text.slice(line.start, line.end);
  // Suppress only at the outer edge, with matching evidence on another page.
  const lines = rows.filter((line) => {
    if (line.y > height * 0.1 && line.y < height * 0.91) return true;
    const label = value(line).replace(space, "");
    if (pageLabel.test(label)) return false;
    const edge = line.y < height * 0.5 ? "top:" : "bottom:";
    return (
      rows.length < 4 ||
      chapter.test(value(line)) ||
      label.length > 42 ||
      !margins.includes(edge + marginKey(label))
    );
  });
  if (!lines.length) return null;
  const em = median(lines.map((line) => line.em));
  const advances = lines.slice(1).map((line, i) => line.y - lines[i]!.y);
  if (
    advances.some((v) => v < em * 0.55) ||
    lines.some(
      (line) =>
        line.y < 0 ||
        line.y > height ||
        math.test(value(line)) ||
        /(?:\s{4,}|\t).*(?:\s{4,}|\t)/u.test(value(line)),
    )
  )
    return null;
  const step = Math.min(median(advances) || 1.5 * em, 2.3 * em);
  const left = Math.min(...lines.map((line) => line.left));
  const right = Math.max(...lines.map((line) => line.right));
  const indented = (line: Line) => line.left > left + 0.85 * em;
  const short = (line: Line) => right - line.right > Math.max(1.6 * em, (right - left) * 0.09);
  const blocks: PdfFlowBlock[] = [];

  for (const [i, line] of lines.entries()) {
    const previous = lines[i - 1];
    const title = value(line);
    const heading =
      title.length <= 72 &&
      (line.em > em * 1.16 ||
        (chapter.test(title) && !terminal.test(title)) ||
        (short(line) &&
          indented(line) &&
          !terminal.test(title) &&
          Math.abs(line.left + line.right - width) < 1.5 * em &&
          (!previous || line.y - previous.y > step * 1.25)));
    const bottom = Math.min(1, (line.y + line.em * 0.22) / height);
    const last = blocks.at(-1);
    if (
      !previous ||
      !last ||
      last.heading ||
      heading ||
      line.y - previous.y > Math.min(1.32 * step, 2.3 * em) ||
      (indented(line) && line.left - previous.left > em * 0.85) ||
      (short(previous) &&
        (terminal.test(value(previous)) || previous.right - previous.left < (right - left) * 0.68))
    ) {
      blocks.push({
        start: line.start,
        end: line.end,
        heading,
        top: Math.max(0, (line.y - line.em * 0.85) / height),
        bottom,
        breaks: [],
      });
    } else {
      if (needsSpace(text, last.end, line.start)) last.breaks.push(line.start);
      last.end = line.end;
      last.bottom = bottom;
    }
  }
  const first = lines[0]!,
    last = lines.at(-1)!;
  return {
    text,
    blocks,
    continuesFromPrevious: !blocks[0]!.heading && first.y < height * 0.25 && !indented(first),
    continuesToNext:
      !blocks.at(-1)!.heading &&
      last.y > height * 0.72 &&
      !short(last) &&
      !terminal.test(value(last)),
  };
}
