// Lines on time charts where a mayor took office.
// Every yearly value is measured at some point of its year. `at` is that point: 0 = January 1,
// .5 = the middle (a whole calendar year), .83 = the end of October. School and fiscal years
// labelled Y run from mid Y-1 to mid Y, so their middle is at 0.
import { dataset } from '../cities.js';

const SEVEN_MONTHS = 7 / 12;
const mayorsOf = (id) => dataset.mayors?.[id] || [];

// [{ name, x, from, to }] for a chart of the years first to last. x is on a scale where year Y's value
// sits at Y; it is null for whoever was in office at the start, who gets a name and no line.
export function mayorTerms(id, first, last, at = 0.5) {
  const mayors = mayorsOf(id);
  const start = first + at - 0.5;
  const end = last + at + 0.5;
  let opening = mayors.findLastIndex(([, from]) => from <= start);
  // whoever leaves within the first seven months shown is left out; the next name starts the chart
  if (opening >= 0 && mayors[opening + 1] && mayors[opening + 1][1] - start < SEVEN_MONTHS)
    opening++;

  const terms = [];
  mayors.forEach(([name, from], k) => {
    const to = mayors[k + 1] ? mayors[k + 1][1] : 1e4;
    if (to <= start || from >= end || k < opening) return;
    const inOffice =
      from <= start || (k === opening && opening >= 0 && from < start + SEVEN_MONTHS);
    terms.push({ name, x: inOffice ? null : from - at, from, to });
  });
  return terms;
}

export const mayorAt = (id, year, at = 0.5) =>
  mayorsOf(id).findLast(([, from]) => from <= year + at)?.[0] || '';

// SVG for a chart whose year-to-pixel function is X: a line for every term, names above in at most two rows.
// `right` is the last pixel a name may use and `size` the font size in pixels.
// Returns { svg, rows }: leave rows * (size + 3) pixels free above `top`.
export function mayorLines(id, first, last, X, top, bottom, right, size = 14, at = 0.5) {
  const terms = mayorTerms(id, first, last, at);
  const rowEnds = [-1e9, -1e9];
  const line = (x, y1, y2) =>
    `<line class="my" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y1}" y2="${y2}" stroke="var(--mute)"/>`;
  const style = `style="font-size:${size}px;fill:var(--mute)"`;
  let svg = '';
  let rows = 0;

  terms.forEach((term, k) => {
    const opening = term.x == null;
    const x = opening ? X(first) : X(Math.max(first - 0.5, Math.min(last + 0.5, term.x)));
    const width = term.name.length * size * 0.6;
    const left = opening ? x : x + 5;
    if (!opening) svg += line(x, top, bottom);

    if (left + width > right) {
      // The last name goes left of its line, with the line drawn up to it. Any other name without
      // room is left out: the line stays, and the hover card names the mayor.
      const from = x - 5 - width;
      const fits = k === terms.length - 1 && !opening && rowEnds[0] - size * 0.6 < x;
      const row = fits ? [0, 1].find((r) => from >= rowEnds[r] + 5 && from >= X(first)) : null;
      if (row == null) return;
      rows = Math.max(rows, row + 1);
      const y = top - 5 - row * (size + 3);
      if (bottom > top) svg += line(x, y - size * 0.75, top);
      svg += `<text class="myn" x="${(x - 5).toFixed(1)}" y="${y}" text-anchor="end" ${style}>${term.name}</text>`;
      return;
    }

    const row = [0, 1].find((r) => left >= rowEnds[r] + 10);
    if (row == null) return;
    rowEnds[row] = left + width;
    rows = Math.max(rows, row + 1);
    svg += `<text class="myn" x="${left.toFixed(1)}" y="${top - 5 - row * (size + 3)}" ${style}>${term.name}</text>`;
  });
  return { svg, rows };
}
