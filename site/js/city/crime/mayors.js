// Mayor labels above the crime bars and offense histories.
import { mayorTerms } from '../../lib/mayors.js';
import { FIRST_YEAR, LAST_YEAR, LAST, MOBILE_WIDTH, YEAR_COUNT } from './data.js';

const BAR_GAP = 3;
const NAME_SIZE = 14;
const ROW_HEIGHT = 17;
const NAME_GAP = 8;

// Text measurements use the same font as the city page.
let pen;

function textWidth(name, size) {
  pen ??= document.createElement('canvas').getContext('2d');
  pen.font = `500 ${size}px ${getComputedStyle(document.body).fontFamily}`;
  return pen.measureText(name).width + 2;
}

export function timelineTerms(id) {
  return mayorTerms(id, FIRST_YEAR, LAST_YEAR).map(({ name, x }) => ({
    name,
    fraction: x == null ? 0 : Math.max(0, (x - FIRST_YEAR) / LAST),
    line: x != null,
  }));
}

// A line to the bars must also clear names on the rows below.
function layoutNames(terms, width, size, checkLines) {
  const items = [];
  let rows = 0;
  for (const term of terms) {
    const length = textWidth(term.name, size);
    const start = term.line ? term.position + 5 : term.position;
    const atEnd = start + length > width;
    const x = atEnd ? width - length : start;
    let row = 0;
    while (
      items.some((item) => item.row === row && item.x + item.length + NAME_GAP > x) ||
      (checkLines &&
        term.line &&
        items.some((item) => item.row > row && item.x + item.length > term.position - 4))
    ) {
      row++;
    }
    items.push({ ...term, x, length, row, atEnd });
    rows = Math.max(rows, row + 1);
  }
  return { items, rows };
}

function drawTableNames(svg, id) {
  const width = svg?.clientWidth;
  if (!width) return;
  const terms = timelineTerms(id).map((term) => ({ ...term, position: term.fraction * width }));
  const { items, rows } = layoutNames(terms, width, NAME_SIZE, false);
  svg.style.height = rows * ROW_HEIGHT + 'px';
  svg.innerHTML = items
    .map(
      (item) =>
        `<i style="left:${item.x.toFixed(1)}px;top:${item.row * ROW_HEIGHT}px">${item.name}</i>`,
    )
    .join('');
}

function barTerms(id, width) {
  const column = (width + BAR_GAP) / YEAR_COUNT;
  return mayorTerms(id, FIRST_YEAR, LAST_YEAR).map(({ name, x }) => {
    const offset = x == null ? 0 : x - FIRST_YEAR + 0.5;
    if (offset <= 0) return { name, position: 0, line: false };
    const k = Math.floor(offset);
    const fraction = offset - k;
    const position =
      k * column + fraction * (column - BAR_GAP) - (fraction < 0.1 ? BAR_GAP / 2 : 0);
    return { name, position, line: true };
  });
}

function drawBarNames(container, bars, id) {
  const width = bars?.clientWidth;
  if (!container || !width) return;
  const size = innerWidth > MOBILE_WIDTH ? NAME_SIZE : 12;
  const spacing = size + 4;
  const { items, rows } = layoutNames(barTerms(id, width), width, size, true);
  container.parentElement.style.paddingTop = rows * spacing + 6 + 'px';
  container.style.fontSize = size + 'px';
  container.innerHTML = items
    .map((item) => {
      const top = (item.row + (item.atEnd ? 1 : 0)) * spacing;
      const line = item.line
        ? `<b style="left:${item.position.toFixed(1)}px;top:${top}px"></b>`
        : '';
      return `${line}<i style="left:${item.x.toFixed(1)}px;top:${item.row * spacing}px">${item.name}</i>`;
    })
    .join('');
}

export function drawMayorNames(root, id) {
  drawTableNames(root.querySelector('.cc-mn'), id);
  drawBarNames(root.querySelector('.cc-my'), root.querySelector('#cc-y'), id);
}
