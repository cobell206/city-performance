// Mayor names over the year buttons and group trends.
import { mayorTerms } from '../../lib/mayors.js';
import { FIRST_YEAR, LAST_YEAR, YEAR_COUNT, JANUARY } from './data.js';

const YEAR_GAP = 3;
const NAME_GAP = 8;
const FONT_SIZE = 14;
const COMPACT_FONT = 12;
const COMPACT_WIDTH = 640;

function placeNames(id, width, size, X) {
  const ends = [-Infinity, -Infinity];
  let rows = 0;
  const names = mayorTerms(id, FIRST_YEAR, LAST_YEAR, JANUARY).map((term) => {
    const line = term.x != null;
    const left = line ? X(term.x) : 0;
    const span = term.name.length * size * 0.6;
    const x = Math.max(0, Math.min(left + (line ? 5 : 0), width - span));
    const row = [0, 1].find((index) => x >= ends[index] + NAME_GAP);
    if (row != null) {
      ends[row] = x + span;
      rows = Math.max(rows, row + 1);
    }
    return { name: term.name, line, left, x, row };
  });
  return { names, rows };
}

function yearPosition(year, column) {
  const offset = year - FIRST_YEAR + 0.5;
  const k = Math.floor(offset);
  const fraction = offset - k;
  return k * column + fraction * (column - YEAR_GAP) - (fraction < 0.1 ? 1.5 : 0);
}

function mayorLabel({ name, x, row }, step) {
  if (row == null) return '';
  return `<i style="left:${x.toFixed(1)}px;top:${row * step}px">${name}</i>`;
}

export function drawYearMayors(root, id) {
  const width = root.querySelector('.ch-y')?.clientWidth;
  const labels = root.querySelector('.ch-my');
  if (!width || !labels) return;
  const column = (width + YEAR_GAP) / YEAR_COUNT;
  const size = innerWidth > COMPACT_WIDTH ? FONT_SIZE : COMPACT_FONT;
  const step = size + 4;
  const { names, rows } = placeNames(id, width, size, (year) => yearPosition(year, column));
  labels.parentElement.style.paddingTop = (rows ? rows * step + 6 : 0) + 'px';
  labels.style.fontSize = size + 'px';
  labels.innerHTML = names
    .map((term) => {
      const top = (term.row ?? 0) * step;
      const line = term.line ? `<b style="left:${term.left.toFixed(1)}px;top:${top}px"></b>` : '';
      return line + mayorLabel(term, step);
    })
    .join('');
}

export function drawGroupMayors(labels, id) {
  const width = labels.clientWidth;
  const X = (year) => ((year - FIRST_YEAR) / (YEAR_COUNT - 1)) * width;
  const { names, rows } = placeNames(id, width, FONT_SIZE, X);
  const step = FONT_SIZE + 3;
  labels.style.height = rows * step + 'px';
  labels.innerHTML = names.map((term) => mayorLabel(term, step)).join('');
}
