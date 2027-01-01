// School spending, service prices, city workers and comparisons with other cities.
import { prices } from '../observations.js';
import { countCities, sharedReason, dataset, lastIndex, rankOf } from '../cities.js';
import { escapeHtml, formatChange, formatDollars, ordinal } from '../lib/format.js';
import { byId } from '../lib/dom.js';
import { mayorAt, mayorLines, mayorTerms } from '../lib/mayors.js';
import { chartMotion, hover } from '../lib/ui.js';
import { currentPage, views } from '../router.js';

import { notes } from './costs/notes.js';
import { staffTable } from './costs/staff.js';
import { drawStrips, comparisonCard } from './costs/strips.js';
import {
  FIRST_YEAR,
  YEAR_COUNT,
  SCHOOL_END,
  priceSeries,
  inflation,
  price,
  formatPrice,
} from './costs/prices.js';

const DESKTOP_WIDTH = 1080;
const MOBILE_WIDTH = 640;
const CHANGE_THRESHOLD = 0.03;
const SCHOOL_LABEL_HEIGHT = 26;
const MIN_BAR_SPACE = 60;
const SPARK_HEIGHT = 46;
const SPARK_MARGIN = 6;
const MAYOR_LABEL_WIDTH = 260;
const YEARS = Array.from({ length: YEAR_COUNT }, (_, k) => FIRST_YEAR + k);
const GROUPS = [
  {
    title: 'Schools',
    source: 'schools',
    color: 'edu',
    unit: 'per student a year',
    keys: ['school', 'teach'],
  },
  {
    title: 'Transit',
    source: 'transit',
    color: 'env',
    unit: '',
    keys: ['bus', 'rail', 'para', 'hour'],
  },
  {
    title: 'Average pay',
    source: 'pay',
    color: 'saf',
    unit: 'a year',
    keys: ['police', 'fire', 'worker'],
  },
];
const NAMES = {
  school: 'Total spending',
  teach: 'Teaching',
  bus: 'Bus',
  rail: 'Train',
  para: 'Trips for disabled riders',
  hour: 'Bus on the road',
  police: 'Police officer',
  fire: 'Firefighter',
  worker: 'City worker',
};
const UNITS = { bus: 'per trip', rail: 'per trip', para: 'per trip', hour: 'per hour' };

// The selected years carry across cities. Each card keeps its scales for hover.
let from = 0;
let to = YEAR_COUNT - 1;
let charts = [];
let lastSchoolWidth = 0;
let lastChartWidth = 0;
let lastCity = '';

function selectedRange(values) {
  const first = values.findIndex((value, k) => k >= from && k <= to && value != null);
  if (first < 0) return null;
  const last = values.findLastIndex((value, k) => k >= from && k <= to && value != null);
  return [first, last];
}

function mayorOffset(key) {
  if (key === 'school' || key === 'teach') return 0;
  if (['police', 'fire', 'worker'].includes(key)) return 0.2;
  return 0.5;
}

function changeColor(change, expected) {
  if (Math.abs(change - expected) < CHANGE_THRESHOLD) return '';
  return change > expected ? 'hea' : 'low';
}

function yearSpan(first, last) {
  if (first === last) return String(FIRST_YEAR + last);
  return `${FIRST_YEAR + first}–${String(FIRST_YEAR + last).slice(2)}`;
}

function priceRow(id, service, color) {
  const values = priceSeries(service, id);
  const range = selectedRange(values);
  const name = NAMES[service.k];
  if (!range)
    return `<div class="ck-r ck-no"><span><b>${name}</b></span><span>No data for these years</span></div>`;
  const [first, last] = range;
  const change = first < last ? values[last] / values[first] - 1 : null;
  const expected = inflation(first, last);
  const tone = change == null ? '' : changeColor(change, expected - 1);
  const style = tone
    ? ` style="font-weight:600;color:color-mix(in srgb,var(--${tone}) 86%,var(--ink))"`
    : '';
  const years = first !== from || last !== to ? `<small>${yearSpan(first, last)}</small>` : '';
  const unit = UNITS[service.k] ? `<small>${UNITS[service.k]}</small>` : '';
  const info = prices[service.k];
  const value = info.ranked((city) => priceSeries(service, city)[last], FIRST_YEAR + last);
  const rank = rankOf(id, value);
  const rankLabel = rank ? ordinal(rank) + ' of ' + countCities(value) : '–';
  const index = charts.length;
  charts.push({ service, values, first, last, color });
  const label =
    `${name}: ${formatPrice(values[first])} in ${FIRST_YEAR + first}, ` +
    `${formatPrice(values[last])} in ${FIRST_YEAR + last}. ` +
    `Inflation alone would make it ${formatPrice(values[first] * expected)}.`;
  return `<div class="ck-r">
 <span><b>${name}</b>${years}</span>
 <span><b class="gp1">${formatPrice(values[last])}</b>${unit}</span>
 <svg class="ck-g" data-i="${index}" data-mt="ck-g-${id}-${service.k}" role="img" aria-label="${label}"></svg>
 <span class="ck-n"><b${style}>${change == null ? '–' : formatChange(change)}</b><small>Change</small></span>
 <span class="ck-n"><b>${rankLabel}</b><small>Rank</small></span></div>`;
}

function priceCard(id, { title, source, color, unit, keys }) {
  const services = keys
    .map(price)
    .filter((service) => service && priceSeries(service, id).some((value) => value != null));
  if (!services.length && source !== 'pay') return '';
  const start = `<section class="card gp" style="--c:var(--${color})">`;
  const emptyChart = '<svg data-u="0" width="0" height="0" aria-hidden="true"></svg>';
  if (!services.length)
    return `${start}<h3 data-src="costs.pay">${title}</h3>
 <p class="aux" style="margin:0;padding:15px 20px">No reliable figure</p>${emptyChart}</section>`;
  const shared = sharedReason(id, prices[keys[0]].area);
  const subtitle = shared
    ? `<span>${escapeHtml(shared)}</span>`
    : unit && !services.some((service) => UNITS[service.k])
      ? `<span>${unit}</span>`
      : '';
  const before = charts.length;
  const rows = services.map((service) => priceRow(id, service, color)).join('');
  return `${start}<h3 data-src="costs.${source}">${title}${subtitle}</h3>
 <div class="ck-gh"><span></span><span>Price</span><span></span><span>Change</span><span>Rank</span></div>
 ${rows}${before === charts.length ? emptyChart : ''}</section>`;
}

function cards(id) {
  charts = [];
  const [schools, transit, pay] = GROUPS;
  return `<div>${priceCard(id, schools)}${priceCard(id, pay)}</div><div>${priceCard(id, transit)}</div>`;
}

function schoolChanges(values) {
  const range = selectedRange(values);
  if (!range) return ['–', '–', 'no data for these years'];
  const [first, last] = range;
  if (first === last) return ['–', '–', 'no comparison year'];
  const current = last === lastIndex(values) && last >= YEAR_COUNT - 2;
  return [
    formatChange(values[last] / values[first] - 1),
    formatChange(values[last] / values[first] / inflation(first, last) - 1),
    current ? 'since ' + (FIRST_YEAR + first) : `${FIRST_YEAR + first} to ${FIRST_YEAR + last}`,
  ];
}

function schoolYear(values) {
  const years = values.slice(0, SCHOOL_END + 1);
  const selected = years.findLastIndex((value, k) => value != null && k <= to);
  if (selected >= 0) return selected;
  return years.findIndex((value) => value != null);
}

function schoolBarHeight() {
  if (innerWidth > DESKTOP_WIDTH) return 236;
  if (innerWidth > MOBILE_WIDTH) return 100;
  return 72;
}

function schoolBars(id, adjusted, selected, first) {
  const maximum = Math.max(1, ...adjusted.filter((value) => value != null));
  const height = schoolBarHeight();
  return adjusted
    .map((total, k) => {
      if (k < first) return '';
      const year = FIRST_YEAR + k;
      const label = `<span>’${String(year).slice(2)}</span>`;
      if (total == null)
        return `<button type="button" disabled aria-label="${year}, no data">&nbsp;${label}</button>`;
      const pixels = ((total / maximum) * height).toFixed(1);
      return `<button type="button" data-k="${k}" data-tot="${total}" class="${k === selected ? 'ck-on' : ''}"
  aria-label="${year}, ${formatDollars(total)} in 2024 dollars">
  <i data-mh="ck-b-${id}-${k}" style="height:${pixels}px"></i>${label}</button>`;
    })
    .join('');
}

function schoolCard(id) {
  const values = priceSeries(price('school'), id);
  const selected = schoolYear(values);
  if (selected < 0) return '';
  const adjusted = values
    .slice(0, SCHOOL_END + 1)
    .map((value, k) =>
      value == null
        ? null
        : (value * dataset.costs.cpi[FIRST_YEAR + SCHOOL_END]) / dataset.costs.cpi[FIRST_YEAR + k],
    );
  const first = adjusted.findIndex((value) => value != null);
  const bars = schoolBars(id, adjusted, selected, first);
  const [change, realChange, period] = schoolChanges(values);
  return `<div class="card big s12 lead ck-big">
 <div><h1 id="ck-h" data-src="costs.total">School spending per student, ${FIRST_YEAR + selected}</h1>
 <b id="ck-v" data-mn="ck-n-${id}">${formatDollars(values[selected])}</b>
 <p class="ld"><span><strong id="ck-s1">${change}</strong> <span id="ck-s1l">${period}</span></span>
 <span><strong id="ck-s2">${realChange}</strong> <span>after inflation</span></span></p></div>
 <div class="ly"><div class="ck-yw"><svg class="ck-ml" aria-hidden="true"></svg>
 <div id="ck-yrs" class="yrs" style="grid-template-columns:repeat(${adjusted.length - first},minmax(0,1fr))"
 role="group" aria-label="School spending per student by year">${bars}</div></div></div></div>`;
}

function controls() {
  const options = YEARS.map((year, i) => `<option value="${i}">${year}</option>`).join('');
  return `<div class="s12 sect"><h2 data-src="costs.services">Price by service</h2>
 <div class="yy">
 <label><span class="aux">From</span><select id="ck-a" aria-label="From year">${options}</select></label>
 <label><span class="aux">to</span><select id="ck-b" aria-label="To year">${options}</select></label></div>
 <div class="key">
 <span><i style="height:0;background:none;border-top:2px dashed var(--mute);border-radius:0;vertical-align:middle"></i>If it had matched inflation</span>
 <span><i style="background:var(--hea);width:12px"></i>Rose faster</span>
 <span><i style="background:var(--low);width:12px"></i>Rose slower</span></div></div>`;
}

function html({ id }) {
  const items = notes(id)
    .map((note) => `<li>${note}</li>`)
    .join('');
  return `${schoolCard(id)}
 ${controls()}
 <div id="ck-cards" class="s12 ck-cards">${cards(id)}</div>
 ${staffTable(id)}
 ${comparisonCard(id)}
 <div class="card s12 foot"><details><summary>Notes and sources</summary>
 <ul class="notes">${items}</ul></details></div>`;
}

function sparkMayors(id, indices, offset, X, width) {
  const start = FIRST_YEAR + indices[0];
  const end = FIRST_YEAR + indices.at(-1);
  const yearX = (year) => X(year - FIRST_YEAR);
  if (width < MAYOR_LABEL_WIDTH) {
    const svg = mayorTerms(id, start, end, offset)
      .filter((term) => term.x != null)
      .map((term) => {
        const x = yearX(term.x).toFixed(1);
        return `<line class="my" x1="${x}" x2="${x}" y1="0" y2="${SPARK_HEIGHT}" stroke="var(--mute)"/>`;
      })
      .join('');
    return { svg, height: SPARK_HEIGHT };
  }
  const rows = mayorLines(id, start, end, yearX, 20, 20, width, 13, offset).rows;
  const padding = rows ? rows * 16 + 4 : 0;
  const height = SPARK_HEIGHT + padding;
  const { svg } = mayorLines(id, start, end, yearX, padding, height, width, 13, offset);
  return { svg, height };
}

function sparkPaths({ values, first }, indices, X, Y, baseline) {
  const runs = [];
  for (const k of indices) {
    if (values[k - 1] == null) runs.push([]);
    runs.at(-1).push(k);
  }
  const path = (indices, value) =>
    indices
      .map((k, i) => (i ? 'L' : 'M') + X(k).toFixed(1) + ',' + Y(value(k)).toFixed(1))
      .join('');
  const actual = (k) => values[k];
  const area = runs
    .filter((run) => run.length > 1)
    .map((run) => `${path(run, actual)}L${X(run.at(-1))},${baseline}L${X(run[0])},${baseline}Z`)
    .join('');
  const line = runs.map((run) => path(run, actual) + (run.length === 1 ? 'h.01' : '')).join('');
  const expected = path(
    indices.filter((k) => k >= first),
    (k) => values[first] * inflation(first, k),
  );
  return { area, line, expected };
}

function drawSpark(svg, id) {
  const chart = charts[+svg.dataset.i];
  const width = svg.clientWidth;
  if (!chart || !width) return;
  lastChartWidth = width;
  const { values, first, last, color, service } = chart;
  const indices = values.flatMap((value, k) => (value == null ? [] : [k]));
  const maximum = Math.max(
    ...indices.map((k) =>
      Math.max(values[k], k >= first ? values[first] * inflation(first, k) : 0),
    ),
  );
  const X = (k) => SPARK_MARGIN + (k / (YEAR_COUNT - 1)) * (width - 2 * SPARK_MARGIN);
  const mayors = sparkMayors(id, indices, mayorOffset(service.k), X, width);
  const height = mayors.height;
  const Y = (value) => height - 4 - (value / maximum) * (SPARK_HEIGHT - 12);
  const { area, line, expected } = sparkPaths(chart, indices, X, Y, height - 4);
  const gradient = 'ckg' + svg.dataset.i;
  const dots = [...new Set([first, last])]
    .map(
      (k) =>
        `<circle cx="${X(k)}" cy="${Y(values[k])}" r="4" fill="var(--${color})" ` +
        `stroke="var(--card)" stroke-width="2"/>`,
    )
    .join('');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.height = height + 'px';
  svg.innerHTML = `${mayors.svg}
 <linearGradient id="${gradient}" x1="0" y1="0" x2="0" y2="1">
 <stop stop-color="var(--${color})" stop-opacity=".34"/>
 <stop offset="1" stop-color="var(--${color})" stop-opacity=".03"/></linearGradient>
 <path d="${area}" fill="url(#${gradient})" stroke="none"/>
 <path d="${expected}" fill="none" stroke="var(--mute)" stroke-width="1.5" stroke-dasharray="4 4"/>
 <path d="${line}" fill="none" stroke="var(--${color})" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
 ${dots}<rect width="${width}" height="${height}" fill="transparent"/>`;
  chart.Y = Y;
}

function drawSparks(root, id) {
  for (const svg of root.querySelectorAll('.ck-g')) drawSpark(svg, id);
}

function drawSchoolMayors(root, id) {
  const wrapper = root.querySelector('.ck-yw');
  const bars = byId('ck-yrs');
  const svg = root.querySelector('.ck-ml');
  if (!wrapper || !bars?.clientWidth || !svg) return;
  const width = bars.clientWidth;
  lastSchoolWidth = width;
  const values = priceSeries(price('school'), id);
  const first = values.findIndex((value) => value != null);
  const start = FIRST_YEAR + first;
  const end = FIRST_YEAR + SCHOOL_END;
  const X = (year) => ((year - start + 0.5) / (SCHOOL_END + 1 - first)) * width;
  const rows = mayorLines(id, start, end, X, 40, 0, width, 14, 0).rows;
  const padding = rows ? rows * 17 + 4 : 0;
  wrapper.style.setProperty('--mt', padding + 'px');
  const height = wrapper.clientHeight;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.height = height + 'px';
  svg.innerHTML = mayorLines(id, start, end, X, padding, height, width, 14, 0).svg;
}

function fitSchoolBars() {
  const bars = byId('ck-yrs');
  if (!bars || innerWidth <= DESKTOP_WIDTH) return;
  const height = bars.clientHeight - SCHOOL_LABEL_HEIGHT;
  if (height < MIN_BAR_SPACE) return;
  const buttons = [...bars.querySelectorAll('button[data-tot]')];
  const maximum = Math.max(...buttons.map((button) => +button.dataset.tot));
  for (const button of buttons) {
    button.firstElementChild.style.height =
      ((button.dataset.tot / maximum) * height).toFixed(1) + 'px';
  }
}

function updateSchool(id) {
  if (!byId('ck-yrs')) return;
  const values = priceSeries(price('school'), id);
  const [change, realChange, period] = schoolChanges(values);
  const selected = schoolYear(values);
  byId('ck-s1').textContent = change;
  byId('ck-s2').textContent = realChange;
  byId('ck-s1l').textContent = period;
  byId('ck-h').textContent = 'School spending per student, ' + (FIRST_YEAR + selected);
  byId('ck-v').textContent = formatDollars(values[selected]);
  for (const button of byId('ck-yrs').querySelectorAll('button')) {
    button.classList.toggle('ck-on', +button.dataset.k === selected);
  }
}

function wireYears(root, id) {
  const start = byId('ck-a');
  const end = byId('ck-b');
  start.value = from;
  end.value = to;
  start.onchange = end.onchange = () => {
    from = +start.value;
    to = +end.value;
    if (from > to) [from, to] = [to, from];
    start.value = from;
    end.value = to;
    byId('ck-cards').innerHTML = cards(id);
    updateSchool(id);
    drawSparks(root, id);
  };
}

function wireSchool(id) {
  const bars = byId('ck-yrs');
  if (!bars) return;
  const tip = (button) => {
    const year = FIRST_YEAR + Number(button.dataset.k);
    return {
      label: String(year),
      value: formatDollars(+button.dataset.tot),
      unit: '2024 dollars per student',
      rows: [['', 'Mayor', mayorAt(id, year, 0) || '–']],
    };
  };
  bars.onpointermove = (event) => {
    const button = event.target.closest('[data-tot]');
    if (button) hover.show(tip(button), event.clientX, event.clientY);
    else hover.hide();
  };
  bars.onpointerleave = () => hover.hide();
  bars.onfocusin = (event) => {
    const button = event.target.closest('[data-tot]');
    if (!button?.matches(':focus-visible')) return;
    const bounds = button.getBoundingClientRect();
    hover.show(tip(button), bounds.left + bounds.width / 2, bounds.top);
  };
  bars.onfocusout = () => hover.hide();
}

function sparkTip(id, { values, first, color, service }, k) {
  const value = values[k];
  const rows = [];
  if (value != null && k > first)
    rows.push(['dash', 'At inflation', formatPrice(values[first] * inflation(first, k))]);
  rows.push(['', 'Mayor', mayorAt(id, FIRST_YEAR + k, mayorOffset(service.k)) || '–']);
  return {
    label: `${NAMES[service.k]}, ${FIRST_YEAR + k}`,
    color,
    value: value != null ? formatPrice(value) : 'Not reported',
    unit: value != null ? UNITS[service.k] || service.u || '' : '',
    rows,
  };
}

function wireSparks(id) {
  const box = byId('ck-cards');
  box.onpointermove = (event) => {
    const svg = event.target.closest('svg');
    const chart = svg && charts[+svg.dataset.i];
    if (!chart?.Y) {
      hover.hide();
      return;
    }
    const bounds = svg.getBoundingClientRect();
    const span = bounds.width - 2 * SPARK_MARGIN;
    const index = Math.round(
      ((event.clientX - bounds.left - SPARK_MARGIN) / span) * (YEAR_COUNT - 1),
    );
    const k = Math.max(0, Math.min(YEAR_COUNT - 1, index));
    const x = SPARK_MARGIN + (k / (YEAR_COUNT - 1)) * span;
    const value = chart.values[k];
    const marks = value != null ? [[x, chart.Y(value), chart.color]] : [];
    hover.show(
      sparkTip(id, chart, k),
      bounds.left + SPARK_MARGIN + (k / (YEAR_COUNT - 1)) * span,
      0,
      svg,
      marks,
    );
  };
  box.onpointerleave = () => hover.hide();
}

function ready({ root, id }) {
  drawSchoolMayors(root, id);
  fitSchoolBars();
  drawSparks(root, id);
  drawStrips(root, id);
  lastCity = id;
  wireYears(root, id);
  wireSchool(id);
  wireSparks(id);
}
views.city.costs = { html, ready };

function layout() {
  const page = currentPage();
  const root = byId('ct');
  if (page?.topic !== 'costs' || page.id === 'compare' || root.hidden) return;
  fitSchoolBars();
  const width = byId('ck-yrs')?.clientWidth;
  const changed = page.id !== lastCity;
  if ((width && width !== lastSchoolWidth) || changed) drawSchoolMayors(root, page.id);
  const sparkWidth = root.querySelector('.ck-g')?.clientWidth;
  if (sparkWidth && (sparkWidth !== lastChartWidth || changed)) {
    lastCity = page.id;
    drawSparks(root, page.id);
    drawStrips(root, page.id);
  }
}
chartMotion.layouts.push(layout);
new ResizeObserver(layout).observe(byId('ct'));
