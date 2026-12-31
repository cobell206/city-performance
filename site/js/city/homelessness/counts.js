// Sheltered and outside counts, with separate endpoints for each series.
import { formatNumber } from '../../lib/format.js';
import { hover } from '../../lib/ui.js';
import { byId } from '../../lib/dom.js';
import { JANUARY, counts, crosses, countMayor } from './data.js';
import {
  mayorMarks,
  axisMarkup,
  guide,
  moveGuide,
  hideGuide,
  separateLabels,
  endLabel,
} from './charts.js';

const TICK_STEPS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
const FULL_LABELS = 480;
const WIDE_CHART = 700;
const MEDIUM_CHART = 420;
const NARROW_CHART = 360;
const LABEL_GAP_COUNTS = 19;
const RIGHT_WITH_DATES = 160;
const RIGHT_WITH_NAMES = 128;
const RIGHT_COMPACT = 84;
const RIGHT_MINIMUM = 64;
const YEAR_AXIS_HEIGHT = 28;
const SERIES = [
  { index: 1, color: 'edu', name: 'in shelters' },
  { index: 2, color: 'soc', name: 'outside' },
];

function rightMargin(width, missing) {
  if (width > FULL_LABELS) return missing ? RIGHT_WITH_DATES : RIGHT_WITH_NAMES;
  if (width > NARROW_CHART) return RIGHT_COMPACT;
  return RIGHT_MINIMUM;
}

function countScale(id, rows, svg) {
  const width = svg.clientWidth;
  const height = svg.clientHeight || 300;
  const left = width > MEDIUM_CHART ? 48 : 40;
  const margin = rightMargin(width, rows.at(-1)[2] == null);
  const right = width - margin;
  const bottom = height - YEAR_AXIS_HEIGHT;
  const first = rows[0][0];
  const last = rows.at(-1)[0];
  const X = (year) =>
    left + (first === last ? 0.5 : (year - first) / (last - first)) * (width - left - margin);
  const mayors = mayorMarks(id, first, last, X, 14, bottom, width, 14, JANUARY);
  const peak = Math.max(...rows.map((row) => Math.max(row[1], row[2] || 0)), 1);
  const step = TICK_STEPS.find((value) => peak / value <= 4) || 200000;
  const maximum = Math.ceil(peak / step) * step;
  const Y = (value) => bottom - (value / maximum) * (bottom - mayors.top);
  let interval = 6;
  if (width > MEDIUM_CHART) interval = 4;
  if (width > WIDE_CHART) interval = 2;
  return { width, height, left, right, bottom, first, last, X, Y, step, maximum, interval, mayors };
}

function countSeries(id, rows, { X, Y }, { index, color, name }, ends) {
  const points = rows.filter((row) => row[index] != null);
  const position = (row) => `${X(row[0]).toFixed(1)},${Y(row[index]).toFixed(1)}`;
  const fill = `var(--${color})`;
  let solid = '';
  let dashed = '';
  let dots = '';
  points.forEach((row, i) => {
    const before = points[i - 1];
    const after = points[i + 1];
    const previous = before && !crosses(id, before[0], row[0]);
    const next = after && !crosses(id, row[0], after[0]);
    if (previous) {
      const segment = `M${position(before)}L${position(row)}`;
      if (row[0] - before[0] === 1) solid += segment;
      else dashed += segment;
    }
    if ((!previous || row[0] - before[0] > 1) && (!next || after[0] - row[0] > 1))
      dots += `<circle cx="${X(row[0]).toFixed(1)}" cy="${Y(row[index]).toFixed(1)}" r="3.5" fill="${fill}"/>`;
  });
  const last = points.at(-1);
  if (last) {
    const y = Y(last[index]);
    ends.push({ x: X(last[0]), y, dotY: y, value: last[index], year: last[0], color: fill, name });
  }
  return `<path d="${dashed}" fill="none" stroke="${fill}" stroke-width="1.5" stroke-dasharray="4 4" opacity=".8"/>
 <path d="${solid}" fill="none" stroke="${fill}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${dots}`;
}

function countLabels(ends, { X, last, width }) {
  separateLabels(ends, LABEL_GAP_COUNTS);
  const sameYear = ends.every((end) => end.year === last);
  return ends
    .map((end) => {
      let label = formatNumber(end.value);
      if (width > FULL_LABELS) {
        const date = sameYear ? '' : ', ' + end.year;
        label += `<tspan dx="6" style="font-weight:500">${end.name}${date}</tspan>`;
      } else if (!sameYear) {
        label += `<tspan dx="5" style="font-weight:500">${end.year}</tspan>`;
      }
      return endLabel(end, X(last) + 10, label);
    })
    .join('');
}

function wireCounts(svg, id, rows, { X, Y }) {
  svg.onpointermove = (event) => {
    const bounds = svg.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const distance = (row) => Math.abs(X(row[0]) - x);
    const [year, sheltered, outside] = rows.reduce((best, row) =>
      distance(row) < distance(best) ? row : best,
    );
    const point = X(year);
    moveGuide(svg, '#ch-l', point);
    const mayor = countMayor(id, year);
    const details = [
      ['edu', 'In shelters', formatNumber(sheltered)],
      ['soc', 'Outside', outside == null ? 'No count' : formatNumber(outside)],
    ];
    if (mayor) details.push(['', 'Mayor', mayor]);
    const dots = [[point, Y(sheltered), 'edu']];
    if (outside != null) dots.push([point, Y(outside), 'soc']);
    hover.show({ value: year, rows: details }, bounds.left + point, event.clientY, svg, dots);
  };
  hideGuide(svg, '#ch-l');
}

export function drawCounts(id) {
  const svg = byId('ch-s');
  const rows = counts(id);
  if (!svg?.clientWidth || !rows) return;
  const scale = countScale(id, rows, svg);
  const { width, height, bottom, mayors } = scale;
  const ends = [];
  const lines = SERIES.map((series) => countSeries(id, rows, scale, series, ends)).join('');
  const label = rows
    .map(([year, sheltered, outside]) => {
      const detail = outside == null ? 'no outside count' : formatNumber(outside) + ' outside';
      return `${year}: ${formatNumber(sheltered)} in shelters, ${detail}`;
    })
    .join('. ');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-label', 'Homeless people by year. ' + label + '.');
  svg.innerHTML =
    axisMarkup({ ...scale, bottom: height, format: formatNumber }) +
    mayors.svg +
    lines +
    countLabels(ends, scale) +
    guide(width, height, mayors.top, bottom, 'id="ch-l"');
  wireCounts(svg, id, rows, scale);
}
