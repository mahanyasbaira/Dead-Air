// Decision label measurement. Pure, no DOM: widths are estimates for 13 px IBM Plex Sans,
// so the layout can keep labels clear of lines without measuring text in a browser.
// Internal to the replay folder; not exported from the kit's entries.

/** Average advance of 13 px IBM Plex Sans, rounded up, in view units. */
export const SANS_CHAR = 7.2;
/** IBM Plex Mono is 0.6 em per character; 13 px gives 7.8. */
export const MONO_CHAR = 7.8;
export const LABEL_LINE = 16;
export const LABEL_CHARS = 32;
/** From the label's first baseline: ascent above it, descent below the last line. */
const ASCENT = 11;
const DESCENT = 4;

/** Splits on spaces into lines of at most `max` characters. A longer word gets a line of its own. */
export function wrapLabel(text: string, max: number = LABEL_CHARS): string[] {
  const words = text.split(/\s+/).filter((w) => w !== "");
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line === "") line = w;
    else if (line.length + 1 + w.length <= max) line = `${line} ${w}`;
    else {
      lines.push(line);
      line = w;
    }
  }
  lines.push(line);
  return lines;
}

export function labelWidth(lines: readonly string[]): number {
  return Math.max(0, ...lines.map((l) => l.length)) * SANS_CHAR;
}

/** Height from the top of the first line to the bottom of the last. */
export function labelHeight(lineCount: number): number {
  return ASCENT + DESCENT + (lineCount - 1) * LABEL_LINE;
}

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * The box a decision label occupies. `y` is the label's centre line (the node's y when
 * it has not moved); the first baseline sits 4 units below it, as the view draws it.
 */
export function labelBox(label: string, x: number, y: number, side: "left" | "right"): Box {
  const lines = wrapLabel(label);
  const w = labelWidth(lines);
  const baseline = y + 4;
  return {
    x0: side === "right" ? x : x - w,
    x1: side === "right" ? x + w : x,
    y0: baseline - ASCENT,
    y1: baseline + DESCENT + (lines.length - 1) * LABEL_LINE,
  };
}

/** True when the segment from (ax, ay) to (bx, by) touches the box. Liang–Barsky clipping. */
export function segmentHitsBox(ax: number, ay: number, bx: number, by: number, b: Box): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const edges: [number, number][] = [
    [-dx, ax - b.x0],
    [dx, b.x1 - ax],
    [-dy, ay - b.y0],
    [dy, b.y1 - ay],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return true;
}
