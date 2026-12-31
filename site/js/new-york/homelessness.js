// Shelter populations, last known addresses, moves into and out of shelter, and borough totals.
import { loadJson } from '../lib/data.js';
import { byId } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { chartMotion, hover } from '../lib/ui.js';
import { newYorkMayors } from './mayors.js';

const data = await loadJson('homeless');
const months = data.m;
const addresses = data.am;
const flows = data.flow.map(([year, familiesIn, adultsIn, familiesOut, adultsOut]) => ({
  year,
  entering: familiesIn + adultsIn,
  leaving: familiesOut + adultsOut,
}));
const SHELTER_GROUPS = [
  ['Families with children', 'soc', 1],
  ['Single adults', 'edu', 2],
  ['Adult families', 'env', 3],
  ['Emergency centers', 'ben', 4],
];
const ADDRESS_GROUPS = [
  ['New York City', 'edu', 1],
  ['No confirmed city address, with share', 'soc', 2],
  ['Unknown', 'gov', 3],
];
const MONTH_NAMES =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const MONTHS_PER_YEAR = 12;
const LEFT_MARGIN = 40;
const TOP_MARGIN = 24;
const BOTTOM_MARGIN = 24;
const GUIDE_TOP = 20;
const FLOW_RIGHT = 8;
const AREA_LIMIT = 125000;
const AREA_TICK = 25000;
const FLOW_LIMIT = 60000;
const FLOW_TICK = 20000;
const SHELTER_LABEL_WIDTH = 560;
const COMPACT_WIDTH = 480;

const shelterChart = byId('hc');
const addressChart = byId('hd');
const flowChart = byId('hf');
const GUIDE_IDS = { hc: 'hl', hd: 'hdl', hf: 'hfl' };

// The pointer guides use the scales from the last visible layout.
let shelterScale;
let addressScale;
let flowScale;
let lastSize = 0;

const monthName = (date) => `${MONTH_NAMES[+date.slice(5) - 1]} ${date.slice(0, 4)}`;
const monthNumber = (date) => +date.slice(0, 4) * MONTHS_PER_YEAR + +date.slice(5);
const fractionalYear = (date) => +date.slice(0, 4) + (+date.slice(5) - 1) / MONTHS_PER_YEAR;
const shelterCount = (row) => row[1] + row[2] + row[3];
const totalCount = (row) => shelterCount(row) + (row[4] || 0);
const signedChange = (share) => (share < 0 ? '−' : '+') + Math.abs(Math.round(share * 100)) + '%';
const addressShare = (row) => Math.round((row[2] / shelterCount(row)) * 100) + '%';
const peak = months.reduce((highest, row) =>
  totalCount(row) > totalCount(highest) ? row : highest,
);
const firstAddress = monthNumber(addresses[0][0]);
const lastAddress = monthNumber(addresses.at(-1)[0]);
const gapEnd = addresses.findIndex(
  ([date], i) => i && monthNumber(date) - monthNumber(addresses[i - 1][0]) > 1,
);

function legend(groups) {
  return groups
    .map(
      ([name, color]) =>
        `<span><i style="background:var(--${color});width:12px"></i>${name}</span>`,
    )
    .join('');
}

function drawSummary() {
  const latest = months.at(-1);
  const baseline = months.find(([date]) => date === '2017-11');
  const asylum = data.asylum;
  const asylumMonth = months.find(([date]) => date === asylum.date);
  const share = Math.round((asylum.dhs / shelterCount(asylumMonth)) * 100);
  byId('hk').innerHTML = legend(SHELTER_GROUPS);
  byId('hmh').textContent = `People in shelter, ${monthName(latest[0])}`;
  byId('hmv').textContent = formatNumber(shelterCount(latest));
  byId('hml').textContent =
    `${signedChange(shelterCount(latest) / shelterCount(baseline) - 1)} since 2017`;
  byId('hma').textContent = formatNumber(asylum.dhs);
  byId('hmal').textContent = `asylum seekers, ${monthName(asylum.date)}, ${share}% of shelter`;
  byId('hms').textContent = formatNumber(data.street[2026]);
  byId('hmsl').textContent =
    `on the street, March 2026, from ${formatNumber(data.street[2017])} in 2017`;
}

function describeCharts() {
  const first = months[0];
  const latest = months.at(-1);
  shelterChart.setAttribute(
    'aria-label',
    `Area chart of people in shelter by month: ${formatNumber(shelterCount(first))} in ${monthName(first[0])}, ` +
      `a peak of ${formatNumber(totalCount(peak))} in ${monthName(peak[0])} with emergency centers, ` +
      `${formatNumber(shelterCount(latest))} in ${monthName(latest[0])}.`,
  );
  const dates = [addresses[0], addresses[gapEnd - 1], addresses[gapEnd], addresses.at(-1)];
  const shares = dates.map((row) => `${addressShare(row)} in ${monthName(row[0])}`);
  addressChart.setAttribute(
    'aria-label',
    'Area chart of the last address people gave before shelter. No confirmed city address: ' +
      shares.join(', ') +
      '. Not published from July 2022 to May 2025.',
  );
  const start = flows[0];
  const end = flows.at(-1);
  flowChart.setAttribute(
    'aria-label',
    'Line chart by fiscal year. Families and single adults entering shelter: ' +
      `${formatNumber(start.entering)} in ${start.year}, ${formatNumber(end.entering)} in ${end.year}. ` +
      `Moving to permanent housing: ${formatNumber(start.leaving)} in ${start.year}, ` +
      `${formatNumber(end.leaving)} in ${end.year}.`,
  );
}

function drawBoroughs() {
  const [date, counts] = data.addr.at(-1);
  const baseline = data.addr[0][1];
  const rows = data.boro
    .map((name, i) => ({
      name,
      count: counts[i],
      change: counts[i] / baseline[i] - 1,
    }))
    .sort((first, second) => second.count - first.count);
  byId('hbd').textContent = monthName(date);
  byId('hb').innerHTML = rows
    .map(
      ({ name, count, change }) => `<div class="br">
    <span>${name}</span>
    <div class="sb"><i style="width:${(count / rows[0].count) * 100}%"></i></div>
    <span>${formatNumber(count)}</span>
    <span title="Since November 2017">${signedChange(change)}</span>
  </div>`,
    )
    .join('');
}

function chartScale(chart, limit, right = 0) {
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  const bottom = height - BOTTOM_MARGIN;
  const plotWidth = width - LEFT_MARGIN - right;
  const X = (fraction) => LEFT_MARGIN + fraction * plotWidth;
  const Y = (value) => bottom - (value / limit) * (bottom - TOP_MARGIN);
  return { width, height, bottom, plotWidth, X, Y };
}

function grid({ width, Y }, limit, tick) {
  let svg = '';
  for (let value = 0; value <= limit; value += tick) {
    const label = value ? value / 1000 + 'K' : 0;
    svg += `<line class="grid" x1="${LEFT_MARGIN}" x2="${width}" y1="${Y(value)}" y2="${Y(value)}"/>
      <text x="${LEFT_MARGIN - 8}" y="${Y(value) + 4}" text-anchor="end">${label}</text>`;
  }
  return svg;
}

function paintChart(chart, { width, height, bottom, plotWidth }, svg) {
  chart.setAttribute('viewBox', `0 0 ${width} ${height}`);
  chart.innerHTML =
    svg +
    `<line id="${GUIDE_IDS[chart.id]}" y1="${GUIDE_TOP}" y2="${bottom}" stroke="var(--mute)" visibility="hidden"/>
    <rect x="${LEFT_MARGIN}" width="${plotWidth}" height="${bottom}" fill="transparent"/>`;
}

function gradients(groups, prefix) {
  return groups
    .map(
      ([, color]) => `<linearGradient id="${prefix}${color}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="var(--${color})"/>
    <stop offset="1" stop-color="var(--${color})" stop-opacity=".62"/>
  </linearGradient>`,
    )
    .join('');
}

function stackedAreas(rows, groups, X, Y, prefix, strokeWidth) {
  const base = rows.map(() => 0);
  return groups
    .map(([, color, column]) => {
      const upper = [];
      const lower = [];
      rows.forEach((row, i) => {
        if (row[column] == null) return;
        const x = X(row, i).toFixed(1);
        lower.push(`${x},${Y(base[i]).toFixed(1)}`);
        base[i] += row[column];
        upper.push(`${x},${Y(base[i]).toFixed(1)}`);
      });
      const path = 'M' + upper.join('L') + 'L' + lower.reverse().join('L') + 'Z';
      return `<path d="${path}" fill="url(#${prefix}${color})"
      stroke="var(--card)" stroke-width="${strokeWidth}" stroke-linejoin="round"/>`;
    })
    .join('');
}

function shelterAxes({ width, height, bottom, X }) {
  const ticks = months.map(([date], i) => {
    const year = +date.slice(0, 4);
    if (!date.endsWith('-01') || (width <= SHELTER_LABEL_WIDTH && year % 3 !== 2)) return '';
    return `<text x="${X(i / (months.length - 1))}" y="${height - 3}" text-anchor="middle">${year}</text>`;
  });
  const first = fractionalYear(months[0][0]);
  const last = fractionalYear(months.at(-1)[0]);
  const position = (year) => X(((year - first) * MONTHS_PER_YEAR) / (months.length - 1));
  return (
    ticks.join('') +
    newYorkMayors.chartLines(first, last, position, GUIDE_TOP, bottom, width, 13, 0).svg
  );
}

function shelterLabels({ width, X, Y }) {
  // The centers opened in 2022, a year before they entered the count.
  const first = months.findIndex((row) => row[4] != null);
  const x = X(first / (months.length - 1));
  const y = Y(totalCount(months[first]));
  const prefix = width > COMPACT_WIDTH ? 'First counted ' : '';
  const peakX = X(months.indexOf(peak) / (months.length - 1));
  const peakY = Y(totalCount(peak));
  return `<line x1="${x}" x2="${x}" y1="${y - 4}" y2="${Y(shelterCount(months[first]))}"
    stroke="var(--mute)" stroke-dasharray="3 3"/>
    <text x="${x - 8}" y="${y + 12}" text-anchor="end">${prefix}August 2023</text>
    <circle cx="${peakX}" cy="${peakY}" r="4" fill="var(--ben)" stroke="var(--card)" stroke-width="2"/>
    <text x="${peakX - 10}" y="${peakY + 4}" text-anchor="end"
      style="fill:var(--ink);font-weight:600">${formatNumber(totalCount(peak))}</text>`;
}

function drawShelter() {
  if (!shelterChart.clientWidth) return;
  shelterScale = chartScale(shelterChart, AREA_LIMIT);
  const { X, Y } = shelterScale;
  const position = (row, i) => X(i / (months.length - 1));
  const svg =
    `<defs>${gradients(SHELTER_GROUPS, 'g')}</defs>` +
    grid(shelterScale, AREA_LIMIT, AREA_TICK) +
    shelterAxes(shelterScale) +
    stackedAreas(months, SHELTER_GROUPS, position, Y, 'g', 1.5) +
    shelterLabels(shelterScale);
  paintChart(shelterChart, shelterScale, svg);
}

const addressFraction = (month) => (month - firstAddress) / (lastAddress - firstAddress);

function addressAxes({ width, height, bottom, X }) {
  let svg = '';
  for (let year = 2018; year <= 2026; year++) {
    if (width <= COMPACT_WIDTH && year % 2) continue;
    const x = X(addressFraction(monthNumber(year + '-01')));
    svg += `<text x="${x}" y="${height - 3}" text-anchor="middle">${year}</text>`;
  }
  const position = (year) => X(addressFraction(year * MONTHS_PER_YEAR + 1));
  return (
    svg +
    newYorkMayors.chartLines(
      (firstAddress - 1) / MONTHS_PER_YEAR,
      (lastAddress - 1) / MONTHS_PER_YEAR,
      position,
      GUIDE_TOP,
      bottom,
      width,
      13,
      0,
    ).svg
  );
}

function publicationGap({ width, bottom }, position) {
  const left = position(addresses[gapEnd - 1]);
  const right = position(addresses[gapEnd]);
  const y = bottom * (width > COMPACT_WIDTH ? 0.5 : 0.72);
  return `<rect x="${left}" y="8" width="${right - left}" height="${bottom - 8}" fill="url(#hx)" opacity=".7"/>
    <text class="sh" style="font-weight:400;fill:var(--mute)"
      x="${(left + right) / 2}" y="${y}" text-anchor="middle">Not published</text>`;
}

function addressLabels({ width, Y }, position) {
  const labels = [
    [addresses[0], 'start'],
    [addresses[gapEnd - 1], 'end'],
  ];
  if (width > COMPACT_WIDTH) labels.push([addresses[gapEnd], 'start']);
  labels.push([addresses.at(-1), 'end']);
  return labels
    .map(
      ([row, anchor]) =>
        `<text class="sh" x="${position(row)}" y="${Y(shelterCount(row)) - 8}" text-anchor="${anchor}">${addressShare(row)}</text>`,
    )
    .join('');
}

function drawAddresses() {
  if (!addressChart.clientWidth) return;
  addressScale = chartScale(addressChart, AREA_LIMIT);
  const { X, Y } = addressScale;
  const position = ([date]) => X(addressFraction(monthNumber(date)));
  const definitions = `<defs>${gradients(ADDRESS_GROUPS, 'h')}
    <pattern id="hx" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line y2="7" stroke="var(--line)" stroke-width="3"/>
    </pattern>
  </defs>`;
  let svg =
    definitions +
    grid(addressScale, AREA_LIMIT, AREA_TICK) +
    addressAxes(addressScale) +
    publicationGap(addressScale, position);
  for (const period of [addresses.slice(0, gapEnd), addresses.slice(gapEnd)]) {
    svg += stackedAreas(period, ADDRESS_GROUPS, position, Y, 'h', 1);
  }
  paintChart(addressChart, addressScale, svg + addressLabels(addressScale, position));
}

function flowAxes({ width, height, bottom, X }) {
  const last = flows.length - 1;
  const ticks = flows.map(({ year }, i) => {
    if (width <= COMPACT_WIDTH && i % 3) return '';
    const anchor = i === last ? 'end' : 'middle';
    const offset = i === last ? ` dx="${FLOW_RIGHT}"` : '';
    return `<text x="${X(i / last)}" y="${height - 3}" text-anchor="${anchor}"${offset}>${year}</text>`;
  });
  const first = flows[0].year;
  const position = (year) => X((year - first) / last);
  return (
    ticks.join('') +
    newYorkMayors.chartLines(first, flows[last].year, position, GUIDE_TOP, bottom, width, 13, 0).svg
  );
}

function flowLine({ X, Y }, key, color) {
  const last = flows.length - 1;
  const points = flows.map((row, i) => `${X(i / last).toFixed(1)},${Y(row[key]).toFixed(1)}`);
  let svg = `<path d="M${points.join('L')}" fill="none" stroke="var(--${color})"
    stroke-width="2.5" stroke-linejoin="round"/>`;
  for (const i of [0, last]) {
    const value = flows[i][key];
    const x = X(i / last);
    const y = Y(value);
    const offset = key === 'entering' && !i ? -13 : 24;
    svg += `<circle cx="${x}" cy="${y}" r="4.5" fill="var(--${color})" stroke="var(--card)" stroke-width="2"/>
      <text class="e" style="fill:color-mix(in srgb,var(--${color}) 86%,var(--ink))"
        stroke="var(--card)" stroke-width="4" paint-order="stroke" stroke-linejoin="round"
        x="${x + (i ? 6 : -4)}" y="${y + offset}" text-anchor="${i ? 'end' : 'start'}">${formatNumber(value)}</text>`;
  }
  return svg;
}

function drawFlows() {
  if (!flowChart.clientWidth) return;
  flowScale = chartScale(flowChart, FLOW_LIMIT, FLOW_RIGHT);
  const svg =
    grid(flowScale, FLOW_LIMIT, FLOW_TICK) +
    flowAxes(flowScale) +
    flowLine(flowScale, 'entering', 'soc') +
    flowLine(flowScale, 'leaving', 'low');
  paintChart(flowChart, flowScale, svg);
}

function pointerFraction(event, bounds, scale) {
  return (event.clientX - bounds.left - LEFT_MARGIN) / scale.plotWidth;
}

function pointerIndex(event, bounds, scale, last) {
  const index = Math.round(pointerFraction(event, bounds, scale) * last);
  return Math.max(0, Math.min(last, index));
}

function showGuide(chart, x) {
  const guide = byId(GUIDE_IDS[chart.id]);
  guide.setAttribute('x1', x);
  guide.setAttribute('x2', x);
  guide.setAttribute('visibility', 'visible');
}

function hoverShelter(event) {
  const bounds = shelterChart.getBoundingClientRect();
  const last = months.length - 1;
  const index = pointerIndex(event, bounds, shelterScale, last);
  const row = months[index];
  const x = shelterScale.X(index / last);
  showGuide(shelterChart, x);
  const total = totalCount(row);
  const groups = SHELTER_GROUPS.filter(([, , column]) => row[column] != null);
  let runningTotal = 0;
  const dots = groups.map(([, color, column]) => {
    runningTotal += row[column];
    return [x, shelterScale.Y(runningTotal), color];
  });
  const rows = groups
    .map(([name, color, column]) => [
      color,
      name,
      formatNumber(row[column]),
      Math.round((row[column] / total) * 100) + '%',
    ])
    .reverse();
  rows.push(['', 'Mayor', newYorkMayors.atMonth(row[0])]);
  hover.show(
    {
      label: monthName(row[0]),
      value: formatNumber(total),
      unit: 'people',
      rows,
    },
    bounds.left + x,
    0,
    shelterChart,
    dots,
  );
}

function hoverAddress(event) {
  const bounds = addressChart.getBoundingClientRect();
  const fraction = pointerFraction(event, bounds, addressScale);
  const month = firstAddress + fraction * (lastAddress - firstAddress);
  const distance = (row) => Math.abs(monthNumber(row[0]) - month);
  const row = addresses.reduce((nearest, candidate) =>
    distance(candidate) < distance(nearest) ? candidate : nearest,
  );
  const reported = monthNumber(row[0]);
  if (Math.abs(reported - Math.round(month)) >= 1) {
    hover.show(
      { label: 'July 2022 to May 2025', value: 'Not published' },
      event.clientX,
      0,
      addressChart,
    );
    byId('hdl').setAttribute('visibility', 'hidden');
    return;
  }
  const { X, Y } = addressScale;
  const x = X(addressFraction(reported));
  showGuide(addressChart, x);
  const total = shelterCount(row);
  const share = (count) =>
    count / total < 0.005 ? '<1%' : Math.round((count / total) * 100) + '%';
  hover.show(
    {
      label: monthName(row[0]),
      value: formatNumber(total),
      unit: 'people',
      rows: [
        ['gov', 'Unknown', formatNumber(row[3]), share(row[3])],
        ['soc', 'No confirmed address', formatNumber(row[2]), share(row[2])],
        ['edu', 'New York City', formatNumber(row[1]), share(row[1])],
        ['', 'Mayor', newYorkMayors.atMonth(row[0])],
      ],
    },
    bounds.left + x,
    0,
    addressChart,
    [
      [x, Y(row[1]), 'edu'],
      [x, Y(row[1] + row[2]), 'soc'],
    ],
  );
}

function hoverFlow(event) {
  const bounds = flowChart.getBoundingClientRect();
  const last = flows.length - 1;
  const index = pointerIndex(event, bounds, flowScale, last);
  const { year, entering, leaving } = flows[index];
  const { X, Y } = flowScale;
  const x = X(index / last);
  showGuide(flowChart, x);
  hover.show(
    {
      value: 'Fiscal ' + year,
      rows: [
        ['soc', 'Entering shelter', formatNumber(entering)],
        ['low', 'Moving to housing', formatNumber(leaving)],
        ['', 'Mayor', newYorkMayors.atYear(year, 0)],
      ],
    },
    bounds.left + x,
    0,
    flowChart,
    [
      [x, Y(entering), 'soc'],
      [x, Y(leaving), 'low'],
    ],
  );
}

function wirePointers() {
  shelterChart.onpointermove = hoverShelter;
  addressChart.onpointermove = hoverAddress;
  flowChart.onpointermove = hoverFlow;
  for (const chart of [shelterChart, addressChart, flowChart]) {
    chart.onpointerleave = () => {
      hover.hide();
      byId(GUIDE_IDS[chart.id])?.setAttribute('visibility', 'hidden');
    };
  }
}

const size = () =>
  shelterChart.clientWidth &&
  [
    shelterChart.clientWidth,
    shelterChart.clientHeight,
    addressChart.clientWidth,
    addressChart.clientHeight,
    flowChart.clientWidth,
    flowChart.clientHeight,
  ].join('x');

function measure() {
  const current = size();
  if (!current || current === lastSize) return;
  lastSize = current;
  drawShelter();
  drawAddresses();
  drawFlows();
}

drawSummary();
byId('hak').innerHTML = legend(ADDRESS_GROUPS);
describeCharts();
drawBoroughs();
wirePointers();
chartMotion.layouts.push(measure);
const observer = new ResizeObserver(() => {
  if (size() && size() !== lastSize) (chartMotion.layout || measure)();
});
observer.observe(shelterChart);
observer.observe(addressChart);
observer.observe(flowChart);
measure();
