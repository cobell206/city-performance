// Arraignments, releases and rearrests by open case, charge and past record.
import { loadJson } from '../lib/data.js';
import { byId } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { chartMotion, hover } from '../lib/ui.js';
import { newYorkMayors } from './mayors.js';

const releases = await loadJson('release');
const arrests = await loadJson('open');
const offenses = Object.keys(arrests);
const YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
const LAST = YEARS.length - 1;
const YEAR_GAP = 5;
const BAR_HEIGHT = 64;
const SHORT_YEAR_WIDTH = 310;
const RECORD_BREAKPOINT = 1080;
const RECORD_LABEL_SPACE = 60;
const LINE_TOP = 22;
const LEFT_MARGIN = 34;
const RIGHT_MARGIN = 46;
const OPEN_BOTTOM = 26;
const RELEASE_BOTTOM = 6;
const OPEN_SCALE = 80;
const YEAR_LABEL_WIDTH = 420;
const OUTCOMES = ['Rearrested', 'Rearrested for a felony', 'Rearrested for a violent felony'];
const DECISIONS = [
  ['No conditions', 'ben'],
  ['With conditions', 'env'],
  ['Bail paid', 'saf'],
  ['Held', 'gov'],
];
const RECORDS = ['No past convictions', 'Past misdemeanors only', 'Past felony'];
const releaseChart = byId('rl');
const openChart = byId('ol');

// The selected filters, last flow and scales for the two hover cards.
let year = YEARS[LAST];
let charge = -1;
let outcome = 0;
let offense = offenses[0];
let shownFlow = '';
let releaseScale;
let openScale;
let lastSize = '';

const hasOpenCase = (row) => row[1] > 0;
const noOpenCase = (row) => row[1] === 0;
const percent = (count, total) => (total ? (count / total) * 100 : 0);
const formatPercent = (value) =>
  (value < 9.95 && value > 0 ? value.toFixed(1) : Math.round(value)) + '%';
const rearrestRate = (counts) => percent(counts.rearrested, counts.released);

function countsFor(selectedYear, matches) {
  const totals = Array(8).fill(0);
  for (const row of releases) {
    if (row[0] !== selectedYear || (charge >= 0 && row[2] !== charge) || !matches(row)) continue;
    for (let i = 0; i < totals.length; i++) totals[i] += row[i + 4];
  }
  const [arraigned, unconditional, conditional, bail, held] = totals;
  const released = unconditional + conditional + bail;
  return {
    arraigned,
    decisions: totals.slice(1, 5),
    released,
    decided: released + held,
    rearrested: totals[5 + outcome],
  };
}

function flow(counts) {
  return {
    arraigned: counts.arraigned,
    released: counts.released,
    held: counts.decisions[3],
    ended_or_no_decision: counts.arraigned - counts.decided,
    rearrested: counts.rearrested,
  };
}

function drawFlow(open, closed) {
  const key = [year, charge, outcome].join();
  if (key === shownFlow) return;
  shownFlow = key;
  byId('cl').show(
    {
      year,
      charge: ['', ', misdemeanor or less', ', other felony', ', violent felony charge'][
        charge + 1
      ],
      what: OUTCOMES[outcome],
      none: ['No rearrest', 'No felony rearrest', 'No violent felony rearrest'][outcome],
    },
    flow(open),
    flow(closed),
  );
}

function drawSummary(open, closed) {
  const qualifier = ['', ' for a felony', ' for a violent felony'][outcome];
  byId('jh').textContent = `Rearrested${qualifier} with a case already open`;
  byId('jv').textContent = formatPercent(rearrestRate(open));
  byId('j2h').textContent = 'With no open case';
  byId('j2').textContent = formatPercent(rearrestRate(closed));
  byId('rlh').textContent = OUTCOMES[outcome] + ' within 180 days';
}

function drawYears(open) {
  const peak = Math.max(...open.map((counts) => counts.released));
  const buttons = YEARS.map((value, i) => {
    const count = open[i].released;
    const label = releaseChart.clientWidth < SHORT_YEAR_WIDTH ? '’' + (value % 100) : value;
    return `<button data-y="${value}" aria-pressed="${value === year}"
      aria-label="${value}, ${formatNumber(count)} released with an open case"><i style="height:${(count / peak) * BAR_HEIGHT}px"></i>${label}</button>`;
  });
  byId('jy').innerHTML =
    buttons.join('') + newYorkMayors.columns(YEARS[0], YEARS.length, 0.5, YEAR_GAP);
}

function decisionRow(label, counts) {
  const segments = counts.decisions.map((count, i) => {
    const [name, color] = DECISIONS[i];
    const share = percent(count, counts.decided);
    const needed = share < 9.5 ? 27 : 34;
    const fits = (share * byId('jd').clientWidth) / 100 >= needed;
    return { name, color, share, fits };
  });
  const notes = segments
    .filter(({ share, fits }) => share && !fits)
    .map(({ name, share }, i) => {
      const text = i ? name.toLowerCase() : name;
      return text + ' ' + (share < 1 ? formatPercent(share) : Math.round(share) + '%');
    });
  const bars = segments.map(
    ({ name, color, share, fits }) =>
      `<i style="width:${share}%;background:var(--${color})" title="${name} ${formatPercent(share)}">${fits ? Math.round(share) + '%' : ''}</i>`,
  );
  return `<div class="dr" title="${formatNumber(counts.decided)} cases">
    <p><b>${label}</b><span>${notes.join(', ')}</span></p>
    <div class="ds">${bars.join('')}</div>
  </div>`;
}

function shareRow(label, count, total) {
  const share = percent(count, total);
  return `<div class="dr" title="${formatNumber(count)} of ${formatNumber(total)}">
    <p><b>${label}</b></p>
    <div class="ds">
      <i style="width:${share}%;background:var(--soc)">${Math.round(share)}%</i>
      <i style="flex:1;background:var(--line)"></i>
    </div>
  </div>`;
}

function drawDecisions(open, closed) {
  byId('jk').innerHTML = DECISIONS.map(
    ([name, color]) => `<span><i style="background:var(--${color});width:12px"></i>${name}</span>`,
  ).join('');
  byId('jd').innerHTML = decisionRow('Open case', open) + decisionRow('No open case', closed);
  const label = ['rearrest', 'a felony rearrest', 'a violent felony rearrest'][outcome];
  byId('js').innerHTML =
    shareRow('All releases', open.released, open.released + closed.released) +
    shareRow('Releases that led to ' + label, open.rearrested, open.rearrested + closed.rearrested);
}

function recordRow({ name, closed, open }, position) {
  const low = Math.min(open, closed);
  const span = Math.abs(open - closed);
  const left = (value) => 'left:calc(' + position(value) + '% + 14px)';
  const right = (value) => 'right:calc(' + (100 - position(value)) + '% + 14px)';
  return `<div class="hr"><span>${name}</span>
    <div class="pt">
      <i style="left:${position(low)}%;width:${position(span)}%"></i>
      <u style="left:${position(closed)}%;background:var(--edu)"></u>
      <u style="left:${position(open)}%;background:var(--soc)"></u>
      <b style="${closed <= open ? right(closed) : left(closed)}">${formatPercent(closed)}</b>
      <b style="${open < closed ? right(open) : left(open)}">${formatPercent(open)}</b>
    </div>
  </div>`;
}

function drawRecords() {
  const rows = RECORDS.map((name, index) => ({
    name,
    closed: rearrestRate(countsFor(year, (row) => noOpenCase(row) && row[3] === index)),
    open: rearrestRate(countsFor(year, (row) => hasOpenCase(row) && row[3] === index)),
  }));
  const maximum = Math.max(1, ...rows.flatMap(({ closed, open }) => [closed, open]));
  const table = byId('rt');
  const width = table.clientWidth - (innerWidth > RECORD_BREAKPOINT ? 204 : 54);
  const padding = width > 70 ? width / (width - RECORD_LABEL_SPACE) : 1.3;
  const position = (value) => (value / maximum / padding) * 100;
  byId('rth').textContent = OUTCOMES[outcome] + ', by past record';
  table.innerHTML = rows.map((row) => recordRow(row, position)).join('');
}

function offenseRow(name, index) {
  const [total, open] = arrests[name][index];
  const share = percent(open, total);
  return `<button data-o="${name}" aria-pressed="${name === offense}">
    <b>${name}</b><span class="oa">${formatNumber(total)}</span><span class="oo">${formatNumber(open)}</span>
    <div class="ob"><i style="width:${share}%"></i></div>
    <span class="os">${formatPercent(share)}</span>
  </button>`;
}

function draw() {
  const open = YEARS.map((value) => countsFor(value, hasOpenCase));
  const closed = YEARS.map((value) => countsFor(value, noOpenCase));
  const index = YEARS.indexOf(year);
  drawFlow(open[index], closed[index]);
  drawSummary(open[index], closed[index]);
  drawYears(open);
  drawDecisions(open[index], closed[index]);
  drawRecords();
  byId('oth').textContent = 'New arrests with a case already open, ' + year;
  byId('ot').innerHTML =
    '<div class="oh"><span>Arrested for</span><span>All arrests</span><span>Open case</span><span>Share</span></div>' +
    offenses.map((name) => offenseRow(name, index)).join('');
  drawOpenChart(index);
  drawReleaseChart(open.map(rearrestRate), closed.map(rearrestRate), index);
}

function chartAxes({ width, height, left, right, bottom, X, Y }, top, step, index, showYears) {
  let svg = newYorkMayors.chartLines(
    YEARS[0],
    YEARS[LAST],
    (value) => X(value - YEARS[0]),
    LINE_TOP,
    bottom,
    width,
    14,
    0.5,
  ).svg;
  for (let value = 0; value <= top; value += step) {
    svg += `<line x1="${left}" x2="${width - right}" y1="${Y(value)}" y2="${Y(value)}"/>
      <text x="${left - 6}" y="${Y(value) + 4}" text-anchor="end">${value}%</text>`;
  }
  if (showYears) {
    YEARS.forEach((value, i) => {
      if (width <= YEAR_LABEL_WIDTH && i % 2) return;
      const active = i === index ? ' class="e"' : '';
      svg += `<text x="${X(i)}" y="${height - 4}" text-anchor="middle"${active}>${value}</text>`;
    });
  }
  return (
    svg +
    `<line x1="${X(index)}" x2="${X(index)}" y1="${LINE_TOP}" y2="${bottom}"
    style="stroke:var(--mute)" stroke-dasharray="3 3"/>`
  );
}

function linePath(values, { X, Y }) {
  return values
    .map((value, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(value).toFixed(1))
    .join('');
}

function highlightedLine(values, scale, index, color) {
  const { X, Y, width, right } = scale;
  return `<path d="${linePath(values, scale)}" fill="none" stroke="var(--${color})"
    stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${X(index)}" cy="${Y(values[index])}" r="5"
      fill="var(--${color})" stroke="var(--card)" stroke-width="2"/>
    <text class="e" x="${width - right + 8}" y="${Y(values[LAST]) + 5}">${formatPercent(values[LAST])}</text>`;
}

function paintChart(chart, { width, height }, svg, label) {
  chart.setAttribute('aria-label', label);
  chart.setAttribute('viewBox', `0 0 ${width} ${height}`);
  chart.innerHTML = svg + `<rect width="${width}" height="${height}" fill="transparent"/>`;
}

const openShares = (name) => arrests[name].map(([total, open]) => percent(open, total));

function drawOpenChart(index) {
  byId('olh').textContent = offense + ', share by year';
  byId('ox').dataset.subject = offense;
  const width = openChart.clientWidth;
  const height = openChart.clientHeight;
  if (!width) return;
  const bottom = height - OPEN_BOTTOM;
  const X = (i) => LEFT_MARGIN + (i / LAST) * (width - LEFT_MARGIN - RIGHT_MARGIN);
  const Y = (value) => bottom - (value / OPEN_SCALE) * (bottom - LINE_TOP);
  openScale = { width, height, left: LEFT_MARGIN, right: RIGHT_MARGIN, bottom, X, Y };
  let svg = chartAxes(openScale, OPEN_SCALE, 20, index, true);
  for (const name of offenses) {
    if (name === offense) continue;
    svg += `<path d="${linePath(openShares(name), openScale)}" fill="none" stroke="var(--mute)"
      stroke-opacity=".3" stroke-width="1.5" stroke-linejoin="round"/>`;
  }
  const values = openShares(offense);
  svg += highlightedLine(values, openScale, index, 'soc');
  const label =
    `${offense}, share of arrests with a case already open. ` +
    YEARS.map((value, i) => `${value}: ${formatPercent(values[i])}`).join('. ') +
    '.';
  paintChart(openChart, openScale, svg, label);
}

function drawReleaseChart(open, closed, index) {
  const width = releaseChart.clientWidth;
  const height = releaseChart.clientHeight;
  if (!width) return;
  const peak = Math.max(...open, ...closed, 1);
  const step = [1, 2, 5, 10, 20].find((size) => peak / size <= 4) || 25;
  const top = Math.ceil(peak / step) * step;
  // Center the year buttons on the points, leaving room for the end labels.
  const margin = (width - LAST * YEAR_GAP) / (2 * YEARS.length);
  const left = Math.max(LEFT_MARGIN, margin);
  const right = Math.max(RIGHT_MARGIN, margin);
  const column = (width - left - right) / LAST;
  const bottom = height - RELEASE_BOTTOM;
  const X = (i) => left + i * column;
  const Y = (value) => bottom - (value / top) * (bottom - LINE_TOP);
  releaseScale = { width, height, left, right, bottom, X, Y };
  const halfButton = (column - YEAR_GAP) / 2;
  byId('jy').style.marginInline = `${left - halfButton}px ${right - halfButton}px`;
  const svg =
    chartAxes(releaseScale, top, step, index, false) +
    highlightedLine(closed, releaseScale, index, 'edu') +
    highlightedLine(open, releaseScale, index, 'soc');
  const label =
    `${OUTCOMES[outcome]} within 180 days. ` +
    YEARS.map(
      (value, i) =>
        `${value}: open case ${formatPercent(open[i])}, no open case ${formatPercent(closed[i])}`,
    ).join('. ') +
    '.';
  releaseChart.dataset.top = top;
  paintChart(releaseChart, releaseScale, svg, label);
}

function yearAtPointer(event, bounds, { left, right }) {
  const fraction = (event.clientX - bounds.left - left) / (bounds.width - left - right);
  return Math.max(0, Math.min(LAST, Math.round(fraction * LAST)));
}

function hoverRelease(event) {
  const bounds = releaseChart.getBoundingClientRect();
  const index = yearAtPointer(event, bounds, releaseScale);
  const value = YEARS[index];
  const open = rearrestRate(countsFor(value, hasOpenCase));
  const closed = rearrestRate(countsFor(value, noOpenCase));
  const { X, Y } = releaseScale;
  hover.show(
    {
      value,
      unit: OUTCOMES[outcome].toLowerCase(),
      rows: [
        ['soc', 'Open case', formatPercent(open)],
        ['edu', 'No open case', formatPercent(closed)],
        ['', 'Mayor', newYorkMayors.atYear(value, 0.5)],
      ],
    },
    bounds.left + X(index),
    0,
    releaseChart,
    [
      [X(index), Y(open), 'soc'],
      [X(index), Y(closed), 'edu'],
    ],
  );
}

function hoverOpen(event) {
  const bounds = openChart.getBoundingClientRect();
  const index = yearAtPointer(event, bounds, openScale);
  const [total, open] = arrests[offense][index];
  const share = percent(open, total);
  const { X, Y } = openScale;
  hover.show(
    {
      label: offense,
      color: 'soc',
      value: formatPercent(share),
      unit: YEARS[index],
      rows: [
        ['', 'All arrests', formatNumber(total)],
        ['', 'Open case', formatNumber(open)],
        ['', 'Mayor', newYorkMayors.atYear(YEARS[index], 0.5)],
      ],
    },
    bounds.left + X(index),
    0,
    openChart,
    [[X(index), Y(share), 'soc']],
  );
}

function wireControls() {
  const change = () => chartMotion.change('rr', draw);
  byId('jy').onclick = (event) => {
    const button = event.target.closest('[data-y]');
    if (!button) return;
    year = +button.dataset.y;
    change();
    byId('jy').querySelector(`[data-y="${year}"]`).focus({ preventScroll: true });
  };
  byId('jc').onchange = (event) => {
    charge = +event.target.value;
    change();
  };
  byId('jo').onchange = (event) => {
    outcome = +event.target.value;
    change();
  };
  byId('ot').onclick = (event) => {
    const button = event.target.closest('[data-o]');
    if (!button) return;
    offense = button.dataset.o;
    change();
    byId('ot').querySelector(`[data-o="${offense}"]`).focus({ preventScroll: true });
  };
  releaseChart.onpointermove = hoverRelease;
  openChart.onpointermove = hoverOpen;
  releaseChart.onpointerleave = hover.hide;
  openChart.onpointerleave = hover.hide;
}

const size = () =>
  releaseChart.clientWidth &&
  [
    releaseChart.clientWidth,
    releaseChart.clientHeight,
    openChart.clientWidth,
    openChart.clientHeight,
  ].join();

function measure() {
  const current = size();
  if (!current || current === lastSize) return;
  lastSize = current;
  draw();
  lastSize = size();
}

wireControls();
chartMotion.layouts.push(measure);
const observer = new ResizeObserver(() => {
  if (size() && size() !== lastSize) (chartMotion.layout || measure)();
});
observer.observe(releaseChart);
observer.observe(openChart);
draw();
lastSize = size();
