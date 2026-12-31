// Mayor labels and term markers for jail years with different reporting periods.
import { mayorAt, mayorTerms } from '../../lib/mayors.js';
import { FIRST_YEAR, LAST_YEAR, YEAR_COUNT, jailOf } from '../../jail.js';
const NAME_ROW_HEIGHT = 18;
const NAME_CHARACTER_WIDTH = 7.6;

// The middle of a federal year is January 1, while a calendar year uses July 1.
// A gap takes the reporting period of the nearest year with data.

function midpoint(id, k) {
  const { per, fed } = jailOf(id);
  if (per[k]?.startsWith('October')) return 0.25;
  for (let distance = 0; distance < YEAR_COUNT; distance++) {
    for (const index of [k - distance, k + distance]) {
      if (index >= 0 && index < YEAR_COUNT && fed[index] != null) return fed[index] ? 0 : 0.5;
    }
  }
  return 0.5;
}
const nearestMidpoint = (id, date) => {
  let best = 0.5;
  let shortest = Infinity;
  for (
    let k = Math.max(0, Math.floor(date) - FIRST_YEAR - 1);
    k <= Math.min(YEAR_COUNT - 1, Math.floor(date) - FIRST_YEAR + 1);
    k++
  ) {
    const offset = midpoint(id, k);
    const middle = FIRST_YEAR + k + offset;
    if (Math.abs(middle - date) < shortest) {
      shortest = Math.abs(middle - date);
      best = offset;
    }
  }
  return best;
};
const terms = (id) =>
  mayorTerms(id, FIRST_YEAR, LAST_YEAR, 0.5).map((term) =>
    term.x == null ? term : { ...term, x: term.from - nearestMidpoint(id, term.from) },
  );
export const mayorForYear = (id, k) => mayorAt(id, FIRST_YEAR + k, midpoint(id, k));

export function mayorLabels(id, X, top, bottom, right, size = 14) {
  const rowEnds = [-Infinity, -Infinity];
  let svg = '';
  let rows = 0;
  terms(id).forEach((term) => {
    const x =
      term.x == null
        ? X(FIRST_YEAR)
        : X(Math.max(FIRST_YEAR - 0.5, Math.min(LAST_YEAR + 0.5, term.x)));
    const width = term.name.length * size * 0.6;
    const left = term.x == null ? x : x + 5;
    if (term.x != null)
      svg += `<line class="my" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${top}" y2="${bottom}" stroke="var(--mute)"/>`;
    if (left + width > right) return;
    const row = [0, 1].find((index) => left >= rowEnds[index] + 10);
    if (row == null) return;
    rowEnds[row] = left + width;
    rows = Math.max(rows, row + 1);
    svg += `<text class="myn" x="${left.toFixed(1)}" y="${top - 5 - row * (size + 3)}"
      style="font-size:${size}px;fill:var(--mute)">${term.name}</text>`;
  });
  return { svg, rows };
}
export const mayorMarkers = (id) =>
  terms(id)
    .filter((term) => term.x != null)
    .map(
      (term) =>
        `<u class="cj-ml" style="left:${(((term.x - FIRST_YEAR + 0.5) / YEAR_COUNT) * 100).toFixed(2)}%"></u>`,
    )
    .join('');

export function drawMayorNames(root, id) {
  const labels = root.querySelector('.cj-mn');
  const bars = root.querySelector('.cj-y');
  if (!labels || !bars || !bars.clientWidth) return;
  const chartWidth = bars.clientWidth;
  const rowEnds = [-Infinity, -Infinity];
  let markup = '';
  let rows = 0;
  terms(id).forEach((term) => {
    const x = term.x == null ? 0 : ((term.x - FIRST_YEAR + 0.5) / YEAR_COUNT) * chartWidth + 4;
    const width = term.name.length * NAME_CHARACTER_WIDTH;
    const left = Math.min(x, Math.max(0, chartWidth - width));
    const row = [0, 1].find((index) => left >= rowEnds[index] + 8);
    if (row == null) return;
    rowEnds[row] = left + width;
    rows = Math.max(rows, row + 1);
    markup += `<i style="left:${left.toFixed(1)}px;top:${row * NAME_ROW_HEIGHT}px">${term.name}</i>`;
  });
  labels.style.height = rows * NAME_ROW_HEIGHT + 'px';
  labels.innerHTML = markup;
}
