// Major crimes and calls by year, and arrests per 100 reports.
import { barHeight } from '../lib/layout.js';
import { loadJson } from '../lib/data.js';
import { byId } from '../lib/dom.js';
import { formatChange, formatNumber } from '../lib/format.js';
import { chartMotion, hover } from '../lib/ui.js';

const crime = await loadJson('crime');
const years = crime.y;
const FIRST_YEAR = 2006;
const LAST_YEAR = 2026;
const BASE_YEAR = 2019;
const CALLS_START = 2018;
const RAPE_DEFINITION_YEAR = 2024;
const baseIndex = years.indexOf(BASE_YEAR);
const lastIndex = years.length - 1;
const CHANGE_THRESHOLD = 3;
const SPARK_WIDTH = 200;
const SPARK_HEIGHT = 32;
const SPARK_RISE = 28;
const NARROW_SCREEN = 640;
const TABLET_SCREEN = 1080;
const WIDE_SCREEN = 1200;
const COMPACT_LABELS = 420;
const SPARSE_TICKS = 480;
const LEFT_MARGIN = 30;
const RIGHT_MARGIN = 132;
const COMPACT_RIGHT_MARGIN = 116;
const BOTTOM_MARGIN = 24;
const TOP_MARGIN = 26;
const LABEL_GAP = 18;
const ARREST_LIMIT = 90;
const ARREST_COLORS = ['debt', 'ben', 'saf', 'edu'];
const arrestChart = byId('xa');

// The selected year and the arrest chart's hover coordinates survive tab changes.
let selectedIndex = lastIndex;
let arrestScale;
let lastSize = '';

const totals = years.map((year, i) =>
  crime.rows.reduce((total, [name, counts]) => {
    if (name === 'Shootings' || name === 'All sexual assault') return total;
    return total + counts[i];
  }, 0),
);
const peak = Math.max(...totals);

function changeColor(value, baseline) {
  const percent = (value / baseline - 1) * 100;
  if (percent >= CHANGE_THRESHOLD) return 'hea';
  if (percent <= -CHANGE_THRESHOLD) return 'low';
  return 'mute';
}

function changeStyle(value, baseline, muted) {
  if (muted) return 'style="color:var(--mute)"';
  return `style="color:color-mix(in srgb,var(--${changeColor(value, baseline)}) 86%,var(--ink))"`;
}

// January inaugurations fall halfway between the two calendar years.
const MAYORS = [
  ['Bloomberg', 2002],
  ['de Blasio', 2014],
  ['Adams', 2022],
  ['Mamdani', 2026],
];
const yearFraction = (year) => (year - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR);
const terms = MAYORS.map(([name, year], i) => ({
  name,
  start: Math.max(0, yearFraction(year - 0.5)),
  end: MAYORS[i + 1] ? Math.min(1, yearFraction(MAYORS[i + 1][1] - 0.5)) : 1,
  boundary: year > FIRST_YEAR && year <= LAST_YEAR,
})).filter(({ start, end }) => end > 0 && start < 1);

function mayorNames(first) {
  const labels = terms
    .filter(({ end }) => end * (LAST_YEAR - FIRST_YEAR) > first - FIRST_YEAR)
    .map(({ name, start, end }) => {
      if (end - start < 0.12) return `<i class="hi" style="right:0">${name}</i>`;
      return `<i style="left:${(start * 100).toFixed(1)}%">${name}</i>`;
    });
  return `<span class="mn"><em>${FIRST_YEAR}–${String(LAST_YEAR).slice(2)}</em>${labels.join('')}</span>`;
}

function tableAxis(extraClass = '') {
  const ticks = [FIRST_YEAR, 2012, BASE_YEAR, LAST_YEAR].map(
    (year) => `<i style="left:${yearFraction(year) * 100}%">${year}</i>`,
  );
  return `<div class="cr ch0 yr${extraClass}" aria-hidden="true">
    <span></span><span class="yx">${ticks.join('')}</span>
  </div>`;
}

function sparkSection(points, color) {
  const start = points[0].split(',')[0];
  const end = points.at(-1).split(',')[0];
  const path = 'M' + points.join('L');
  return {
    area: `<path d="${path}L${end},${SPARK_HEIGHT}L${start},${SPARK_HEIGHT}Z"
      fill="var(--${color})" opacity=".14"/>`,
    line: `<path d="${path}" fill="none" stroke="var(--${color})"
      stroke-width="2" vector-effect="non-scaling-stroke"/>`,
  };
}

function sparkGuides(first) {
  let guides = '';
  if (first > FIRST_YEAR) {
    const end = yearFraction(first) * SPARK_WIDTH;
    guides += `<line x1="0" x2="${end}" y1="31.5" y2="31.5"
      stroke="var(--line)" vector-effect="non-scaling-stroke"/>`;
  }
  for (const term of terms) {
    if (!term.boundary || term.start * (LAST_YEAR - FIRST_YEAR) <= first - FIRST_YEAR) continue;
    const x = (term.start * SPARK_WIDTH).toFixed(1);
    guides += `<line x1="${x}" x2="${x}" y1="0" y2="${SPARK_HEIGHT}"
      stroke="var(--mute)" vector-effect="non-scaling-stroke"/>`;
  }
  return guides;
}

function sparkline(values, first, muted) {
  const maximum = Math.max(...values);
  const points = values.map((value, i) => {
    const x = yearFraction(i + first) * SPARK_WIDTH;
    const y = SPARK_HEIGHT - 1 - (value / maximum) * SPARK_RISE;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const baseline = BASE_YEAR - first;
  const color = muted ? 'mute' : changeColor(values.at(-1), values[baseline]);
  const before = sparkSection(points.slice(0, baseline + 1), 'mute');
  const after = sparkSection(points.slice(baseline), color);
  const label = `${formatNumber(values[0])} in ${first}, ${formatNumber(values.at(-1))} in ${LAST_YEAR}`;
  return `<svg class="tl" viewBox="0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}"
    preserveAspectRatio="none" role="img" aria-label="${label}">
    ${before.area}${after.area}${sparkGuides(first)}${before.line}${after.line}
  </svg>`;
}

function yearLabel(index) {
  const tablet = innerWidth > NARROW_SCREEN && innerWidth <= TABLET_SCREEN;
  const interval = innerWidth > WIDE_SCREEN || tablet ? 2 : 4;
  const tick = (lastIndex - index) % interval === 0 && Math.abs(index - baseIndex) > 1;
  if (index === baseIndex || tick) return '’' + String(years[index]).slice(2);
  return '&nbsp;';
}

function yearButton(year, i) {
  const selected = i === selectedIndex;
  const highlight = i === baseIndex && !selected ? 'base' : '';
  const height = (totals[i] / peak) * barHeight();
  return `<button data-y="${i}" aria-pressed="${selected}" class="${highlight}"
    aria-label="${year}, ${formatNumber(totals[i])} major crimes"><i style="height:${height}px"></i>${yearLabel(i)}</button>`;
}

function crimeNote(values, redefined) {
  if (redefined) return '<small>redefined in 2024</small>';
  if (values[selectedIndex] === Math.min(...values)) return '<small>lowest year shown</small>';
  if (values[selectedIndex] === Math.max(...values)) return '<small>highest year shown</small>';
  return '';
}

function crimeRow([name, values]) {
  const year = years[selectedIndex];
  const value = values[selectedIndex];
  const previous = values[selectedIndex - 1];
  const rape = name === 'Rape';
  const redefined = rape && year >= RAPE_DEFINITION_YEAR;
  const mutePrevious = !selectedIndex || (redefined && year <= RAPE_DEFINITION_YEAR + 1);
  const sinceBase = selectedIndex === baseIndex ? '–' : formatChange(value / values[baseIndex] - 1);
  const sinceLast = selectedIndex ? formatChange(value / previous - 1) : '–';
  return `<div class="cr">
    <span>${name}${crimeNote(values, redefined)}</span>
    ${sparkline(values, FIRST_YEAR, rape)}
    <span class="nw">${formatNumber(value)}</span>
    <b ${changeStyle(value, values[baseIndex], redefined)}>${sinceBase}</b>
    <b class="sf" ${changeStyle(value, previous, mutePrevious)}>${sinceLast}</b>
  </div>`;
}

function drawCrimes() {
  const year = years[selectedIndex];
  const count = totals[selectedIndex];
  byId('xh').textContent = `Major crimes reported, January to September ${year}`;
  byId('xv').textContent = formatNumber(count);
  byId('x1').textContent =
    selectedIndex === baseIndex ? '–' : formatChange(count / totals[baseIndex] - 1);
  byId('x2').textContent = selectedIndex ? formatChange(count / totals[0] - 1) : '–';
  byId('xy').innerHTML = years.map(yearButton).join('');
  const previous = selectedIndex ? 'Since ' + years[selectedIndex - 1] : '';
  byId('xr').innerHTML =
    `<div class="cr ch0">
    <span></span>${mayorNames(FIRST_YEAR)}<span>${year}</span>
    <span>Since 2019</span><span>${previous}</span>
  </div>` +
    crime.rows.map(crimeRow).join('') +
    tableAxis();
}

function drawCalls() {
  const baseline = crime.cy.indexOf(BASE_YEAR);
  const rows = crime.calls.map(([name, values]) => {
    const value = values.at(-1);
    const previous = values.at(-2);
    return `<div class="cr cc">
      <span>${name}</span>${sparkline(values, CALLS_START)}
      <span class="nw">${formatNumber(value)}</span>
      <b ${changeStyle(value, values[baseline])}>${formatChange(value / values[baseline] - 1)}</b>
      <b class="sf" ${changeStyle(value, previous)}>${formatChange(value / previous - 1)}</b>
    </div>`;
  });
  byId('xc').innerHTML =
    `<div class="cr cc ch0">
    <span></span>${mayorNames(CALLS_START)}<span>2026</span><span>Since 2019</span><span>Since 2025</span>
  </div>` +
    rows.join('') +
    tableAxis(' cc');
}

function arrestAxes({ width, height, right, bottom, X, Y }) {
  const compact = width <= COMPACT_LABELS;
  let svg = '';
  for (const { name, start, boundary } of terms) {
    const x = LEFT_MARGIN + start * (width - LEFT_MARGIN - right);
    const lift = compact && name === 'Adams' ? 13 : 0;
    if (boundary)
      svg += `<line x1="${x}" x2="${x}" y1="${4 - lift}" y2="${bottom}" stroke="var(--mute)"/>`;
    const style = compact ? ' style="font-size:11px"' : '';
    svg += `<text x="${x + (boundary ? 6 : 0)}" y="${14 - lift}"${style}>${name}</text>`;
  }
  for (const value of [0, 30, 60, ARREST_LIMIT]) {
    svg += `<line class="grid" x1="${LEFT_MARGIN}" x2="${width - right}" y1="${Y(value)}" y2="${Y(value)}"/>
      <text x="${LEFT_MARGIN - 8}" y="${Y(value) + 4}" text-anchor="end">${value}</text>`;
  }
  const interval = width > SPARSE_TICKS ? 3 : 6;
  years.forEach((year, i) => {
    if ((year - 2008) % interval === 0)
      svg += `<text x="${X(i)}" y="${height - 3}" text-anchor="middle">${year}</text>`;
  });
  return svg;
}

function labelPositions(Y) {
  const labels = crime.arr.map(([, values], i) => ({ index: i, y: Y(values.at(-1)) }));
  labels.sort((first, second) => first.y - second.y);
  const positions = [];
  labels.forEach(({ index, y }, i) => {
    const previous = labels[i - 1];
    positions[index] = previous ? Math.max(y, positions[previous.index] + LABEL_GAP) : y;
  });
  return positions;
}

function arrestLine([name, values], color, labelY, { X, Y, width, right }) {
  const points = values.flatMap((value, i) => {
    if (value == null) return [];
    return X(i).toFixed(1) + ',' + Y(value).toFixed(1);
  });
  const last = values.at(-1);
  return `<path d="M${points.join('L')}" fill="none" stroke="var(--${color})"
    stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${X(lastIndex)}" cy="${Y(last)}" r="4.5"
      fill="var(--${color})" stroke="var(--card)" stroke-width="2"/>
    <text class="e" x="${width - right + 11}" y="${labelY + 5}"
      style="fill:color-mix(in srgb,var(--${color}) 86%,var(--ink))">${Math.round(last)}<tspan dx="6" style="font-weight:500">${name}</tspan></text>`;
}

function drawArrests() {
  const width = arrestChart.clientWidth;
  const height = arrestChart.clientHeight;
  if (!width) return;
  const right = width > COMPACT_LABELS ? RIGHT_MARGIN : COMPACT_RIGHT_MARGIN;
  const bottom = height - BOTTOM_MARGIN;
  const plotWidth = width - LEFT_MARGIN - right;
  const X = (i) => LEFT_MARGIN + (i / lastIndex) * plotWidth;
  const Y = (value) => bottom - (value / ARREST_LIMIT) * (bottom - TOP_MARGIN);
  arrestScale = { width, height, right, bottom, X, Y };
  const positions = labelPositions(Y);
  const lines = crime.arr.map((series, i) =>
    arrestLine(series, ARREST_COLORS[i], positions[i], arrestScale),
  );
  arrestChart.setAttribute('viewBox', `0 0 ${width} ${height}`);
  arrestChart.innerHTML =
    arrestAxes(arrestScale) +
    lines.join('') +
    `<line id="xl" y1="8" y2="${bottom}" stroke="var(--mute)" stroke-dasharray="3 3" visibility="hidden"/>
    <rect x="${LEFT_MARGIN}" width="${plotWidth}" height="${bottom}" fill="transparent"/>`;
}

function describeArrests() {
  const summary = crime.arr.map(
    ([name, values]) =>
      `${name}: ${Math.round(values[baseIndex])} in 2019, ${Math.round(values[baseIndex + 1])} in 2020, ${Math.round(values.at(-1))} in 2026`,
  );
  arrestChart.setAttribute(
    'aria-label',
    `Line chart of arrests per 100 reports, January to September of each year. ${summary.join('. ')}.`,
  );
}

function hoverArrests(event) {
  const bounds = arrestChart.getBoundingClientRect();
  const { width, right, X, Y } = arrestScale;
  const fraction = (event.clientX - bounds.left - LEFT_MARGIN) / (width - LEFT_MARGIN - right);
  const index = Math.max(0, Math.min(lastIndex, Math.round(fraction * lastIndex)));
  const x = X(index);
  const guide = byId('xl');
  guide.setAttribute('x1', x);
  guide.setAttribute('x2', x);
  guide.setAttribute('visibility', 'visible');
  const year = years[index];
  const mayor = MAYORS.findLast(([, start]) => start <= year)[0];
  const entries = crime.arr
    .map(([name, values], i) => ({ name, value: values[index], color: ARREST_COLORS[i] }))
    .filter(({ value }) => value != null)
    .sort((first, second) => second.value - first.value);
  const rows = entries.map(({ color, name, value }) => [color, name, Math.round(value)]);
  const dots = entries.map(({ color, value }) => [x, Y(value), color]);
  hover.show({ value: year, unit: mayor, rows }, bounds.left + x, 0, arrestChart, dots);
}

function wireControls() {
  arrestChart.onpointermove = hoverArrests;
  arrestChart.onpointerleave = () => {
    hover.hide();
    byId('xl')?.setAttribute('visibility', 'hidden');
  };
  byId('xy').onclick = (event) => {
    const button = event.target.closest('[data-y]');
    if (!button) return;
    selectedIndex = +button.dataset.y;
    chartMotion.change('xm', drawCrimes);
    byId('xy').children[selectedIndex].focus({ preventScroll: true });
  };
}

const size = () =>
  arrestChart.clientWidth && arrestChart.clientWidth + 'x' + arrestChart.clientHeight;

function measure() {
  const current = size();
  if (!current || current === lastSize) return;
  lastSize = current;
  drawCrimes();
  drawArrests();
}

describeArrests();
drawCalls();
wireControls();
chartMotion.layouts.push(measure);
new ResizeObserver(() => {
  if (size() && size() !== lastSize) (chartMotion.layout || measure)();
}).observe(arrestChart);
drawCrimes();
