// Service prices, people served and the sources of changes in shelter spending.
import { loadJson } from '../lib/data.js';
import { byId } from '../lib/dom.js';
import { formatChange, formatDollars, formatNumber } from '../lib/format.js';
import { chartMotion, hover } from '../lib/ui.js';
import { newYorkMayors } from './mayors.js';
import { deflator, setStats } from './stats.js';

const FIRST_YEAR = 2017;
const PRICE_MARGIN = 6;
const PRICE_TOP = 8;
const PRICE_BOTTOM = 4;
const INFLATION_THRESHOLD = 0.03;
const WATERFALL_HEADROOM = 1.14;
const BILLION_THRESHOLD = 999.5e6;
const WHOLE_MILLION_THRESHOLD = 9.95e6;
const MILLION = 1e6;
const BILLION = 1e9;

const services = (await loadJson('units')).map(
  ({ k: id, n: name, p: prices, q: counts, f: factor, per }) => ({
    id,
    name,
    prices: factor > 1 ? prices.map((price) => price && price * factor) : prices,
    counts,
    per: per.replace(/, per (day|month|year)$/, ' a year'),
  }),
);
const years = services[0].counts.map((count, i) => FIRST_YEAR + i);
const lastIndex = years.length - 1;
const indices = years.map((year, i) => i);
const shelter = services.slice(0, 3);
const school = services.find(({ id }) => id === 'sch');

// The two pages share a year range. Each visible sparkline has its own price scale.
let start = 0;
let end = lastIndex;
let lastWidths = '';
const priceScales = new WeakMap();

const SHELTER_GROUP = [
  'Price per year',
  'soc',
  'ny.homelessness.price',
  ['fam', 'sgl', 'adf', 'fhe'],
];
const COST_COLUMNS = [
  [
    ['Schools', 'edu', 'ny.costs.schools', ['sch', 'chr']],
    ['Early childhood', 'debt', 'ny.costs.childhood', ['prk', 'tk3', 'ccc', 'ccf']],
  ],
  [
    ['Jail and detention', 'saf', 'ny.costs.jail', ['jal', 'juv']],
    ['Cash assistance', 'ben', 'ny.costs.cash', ['csh']],
    ['Ferry', 'env', 'ny.costs.ferry', ['fer']],
  ],
];
const colors = {};
for (const [, color, , ids] of [SHELTER_GROUP, ...COST_COLUMNS.flat()]) {
  for (const id of ids) colors[id] = color;
}

const SHORT_NAMES = {
  fam: 'Families with children',
  sgl: 'Single adults',
  adf: 'Adult families',
  sch: 'District schools',
  chr: 'Charter schools',
  ccc: 'Vouchers, centers',
  ccf: 'Vouchers, family care',
  csh: 'Households',
  jal: 'Jail',
  juv: 'Youth detention',
  fer: 'Staten Island Ferry',
  fhe: 'Rent vouchers',
};
const NOTES = { chr: 'Payments only', jal: 'Correction budget only' };
const COMPONENTS = [
  ['edu', 'More people', 'Fewer people'],
  ['saf', 'Inflation', 'Inflation'],
  ['soc', 'Above inflation', 'Below inflation'],
];

function formatSpending(amount) {
  const magnitude = Math.abs(amount);
  const prefix = amount < 0 ? '−$' : '$';
  if (magnitude >= BILLION_THRESHOLD) return prefix + (magnitude / BILLION).toFixed(1) + 'B';
  if (magnitude >= WHOLE_MILLION_THRESHOLD) return prefix + Math.round(magnitude / MILLION) + 'M';
  return prefix + (magnitude / MILLION).toFixed(1) + 'M';
}

function formatTotal(amount) {
  if (amount >= BILLION_THRESHOLD) return '$' + (amount / BILLION).toFixed(2) + 'B';
  return formatSpending(amount);
}

const formatDifference = (amount) => (amount >= 0 ? '+' : '') + formatSpending(amount);
const formatPrice = (price) => (price < 20 ? '$' + price.toFixed(2) : formatDollars(price));
const formatCount = (count) =>
  count >= 2 * MILLION ? (count / MILLION).toFixed(1) + ' million' : formatNumber(count);
const yearRange = (first, last) => `${years[first]}–${String(years[last]).slice(2)}`;
const inflation = (first, last) => deflator[first] / deflator[last];
const priceYears = (service) => indices.filter((i) => service.prices[i]);

// Student counts start later than prices. A spending comparison needs both.
function nearestYear(service, target, requireCount = false) {
  return priceYears(service)
    .filter((i) => !requireCount || service.counts[i])
    .sort((first, second) => Math.abs(first - target) - Math.abs(second - target))[0];
}

function spendingChange({ prices, counts }, first, last) {
  const initialCount = counts[first];
  const finalCount = counts[last];
  const initialPrice = prices[first];
  const finalPrice = prices[last];
  // Midpoint weights split the interaction between volume and price equally.
  const averageCount = (initialCount + finalCount) / 2;
  const volume = ((finalCount - initialCount) * (initialPrice + finalPrice)) / 2;
  const inflationCost = averageCount * initialPrice * (inflation(first, last) - 1);
  const aboveInflation = averageCount * (finalPrice - initialPrice) - inflationCost;
  return {
    initial: initialCount * initialPrice,
    final: finalCount * finalPrice,
    changes: [volume, inflationCost, aboveInflation],
  };
}

function drawSchool() {
  const available = priceYears(school);
  const first = available.find((i) => i >= start) ?? available.at(-1);
  const last = available.findLast((i) => i <= end) ?? available[0];
  const countYear = [last, last - 1, last + 1].find((i) => school.counts[i]);
  byId('uh').textContent = `District school student, per year, fiscal ${years[last]}`;
  byId('uv').textContent = formatPrice(school.prices[last]);
  let students = '';
  if (countYear != null) {
    students = formatCount(school.counts[countYear]) + ' students';
    if (countYear !== last) students += ' in fiscal ' + years[countYear];
  }
  byId('ul').textContent = students;
  const ratio = school.prices[last] / school.prices[first];
  setStats('u', last > first, ratio - 1, ratio / inflation(first, last) - 1, years[first]);
}

function shelterTotals(rows) {
  const totals = { initial: 0, final: 0, changes: [0, 0, 0] };
  for (const row of rows) {
    totals.initial += row.initial;
    totals.final += row.final;
    row.changes.forEach((value, i) => {
      totals.changes[i] += value;
    });
  }
  return totals;
}

function waterfallSteps({ initial, final, changes }) {
  const total = (amount, index) => ({
    level: amount,
    low: 0,
    high: amount,
    color: 'gov',
    label: 'Fiscal ' + years[index],
    text: formatSpending(amount),
    falling: false,
  });
  let level = initial;
  const steps = changes.map((amount, i) => {
    const [color, increase, decrease] = COMPONENTS[i];
    const before = level;
    level += amount;
    return {
      level,
      low: Math.min(before, level),
      high: Math.max(before, level),
      color,
      label: amount < 0 ? decrease : increase,
      text: start === end ? '–' : formatDifference(amount),
      falling: amount < 0,
    };
  });
  return [total(initial, start), ...steps, total(final, end)];
}

function drawWaterfall(totals) {
  const steps = waterfallSteps(totals);
  const maximum = Math.max(...steps.map(({ high }) => high)) * WATERFALL_HEADROOM;
  const height = (value) => ((value / maximum) * 100).toFixed(2);
  byId('wf').innerHTML = steps
    .map(({ level, low, high, color, label, text, falling }, i) => {
      const last = i === steps.length - 1;
      const connector = last ? '' : `<u style="bottom:${height(level)}%"></u>`;
      const total = !i || last ? ' class="ev"' : '';
      return `<div${total}>
      <div class="wp">
        ${connector}
        <i data-n="${Number(falling)}" style="bottom:${height(low)}%;height:${height(high - low)}%;background:var(--${color})"></i>
        <b style="bottom:calc(${height(high)}% + 5px)">${text}</b>
      </div>
      <span>${label}</span>
    </div>`;
    })
    .join('');
}

function changeCells(changes, sameYear) {
  return changes.map((value) => `<td>${sameYear ? '–' : formatDifference(value)}</td>`).join('');
}

function drawShelter() {
  const rows = shelter.map((service) => spendingChange(service, start, end));
  drawWaterfall(shelterTotals(rows));
  const headings = [
    'Fiscal ' + years[start],
    ...COMPONENTS.map((item) => item[1]),
    'Fiscal ' + years[end],
  ];
  const header = headings.map((label) => `<th scope="col">${label}</th>`).join('');
  const body = rows.map(
    ({ initial, final, changes }, i) => `<tbody>
    <tr><th colspan="5" scope="rowgroup">${shelter[i].name.replace(' in shelter', '')}</th></tr>
    <tr><td>${formatTotal(initial)}</td>${changeCells(changes, start === end)}<td>${formatTotal(final)}</td></tr>
  </tbody>`,
  );
  byId('wg').innerHTML = `<thead><tr>${header}</tr></thead>` + body.join('');
}

function comparisonYears(service) {
  return {
    first: nearestYear(service, start),
    last: nearestYear(service, end),
    countStart: nearestYear(service, start, true),
    countEnd: nearestYear(service, end, true),
  };
}

function serviceNote(service, { first, last, countStart, countEnd }) {
  const notes = [];
  if (first !== start || last !== end)
    notes.push(first === last ? 'Fiscal ' + years[last] : yearRange(first, last));
  if (NOTES[service.id]) notes.push(NOTES[service.id]);
  if (countStart !== first && countStart !== countEnd)
    notes.push('Served since ' + years[countStart]);
  return notes.length ? `<small>${notes.join('. ')}</small>` : '';
}

function priceChange(prices, first, last) {
  const change = prices[last] / prices[first] - 1;
  const difference = change - (inflation(first, last) - 1);
  let style = '';
  if (first !== last && Math.abs(difference) >= INFLATION_THRESHOLD) {
    const color = difference > 0 ? 'hea' : 'low';
    style = ` style="font-weight:600;color:color-mix(in srgb,var(--${color}) 86%,var(--ink))"`;
  }
  return `<span class="gn"><b${style}>${first === last ? '–' : formatChange(change)}</b><small>Change</small></span>`;
}

function countChange(counts, { first, last, countStart, countEnd }) {
  const different = countStart !== first || countEnd !== last;
  const title = different ? ` title="${yearRange(countStart, countEnd)}"` : '';
  const change =
    countStart === countEnd ? '–' : formatChange(counts[countEnd] / counts[countStart] - 1);
  return `<span class="gn"${title}><b>${change}</b><small>Served</small></span>`;
}

function serviceRow(service, commonUnit) {
  const comparison = comparisonYears(service);
  const { first, last } = comparison;
  const { id, name, prices, counts, per } = service;
  const unit = commonUnit ? '' : `<small>${per.replace(' a year', '')}</small>`;
  const adjusted = prices[first] * inflation(first, last);
  const label =
    `${name}: ${formatPrice(prices[first])} in fiscal ${years[first]}, ` +
    `${formatPrice(prices[last])} in fiscal ${years[last]}. Inflation alone would make it ${formatPrice(adjusted)}.`;
  return `<div class="gr">
    <span><b>${SHORT_NAMES[id] || name}</b>${serviceNote(service, comparison)}</span>
    <span><b class="gp1">${formatPrice(prices[last])}</b>${unit}</span>
    <svg data-u="${services.indexOf(service)}" role="img" aria-label="${label}"></svg>
    ${priceChange(prices, first, last)}
    ${countChange(counts, comparison)}
  </div>`;
}

function panel([title, color, source, ids]) {
  const group = ids.map((id) => services.find((service) => service.id === id));
  const commonUnit = group.every((service) => service.per === group[0].per);
  const unit = commonUnit ? `<span>${group[0].per}</span>` : '';
  const rows = group.map((service) => serviceRow(service, commonUnit));
  return `<section class="card gp" style="--c:var(--${color})">
    <h3 data-src="${source}">${title}${unit}</h3>
    <div class="gr gh">
      <span></span><span>Price</span><span class="tk">${newYorkMayors.columns(FIRST_YEAR, years.length, 0, 0, 1)}</span>
      <span>Change</span><span>Served</span>
    </div>
    ${rows.join('')}
  </section>`;
}

function spendingRow(service) {
  const first = nearestYear(service, start, true);
  const last = nearestYear(service, end, true);
  const { prices, counts, name } = service;
  const { changes } = spendingChange(service, first, last);
  const period = first === last ? years[last] : yearRange(first, last);
  return `<tr>
    <td>${name}</td><td>${period}</td>
    <td>${formatPrice(prices[first])}</td><td>${formatPrice(prices[last])}</td>
    <td>${formatCount(counts[first])}</td><td>${formatCount(counts[last])}</td>
    ${changeCells(changes, first === last)}
  </tr>`;
}

function draw() {
  drawSchool();
  drawShelter();
  byId('hcards').innerHTML = panel(SHELTER_GROUP);
  byId('cards').innerHTML = COST_COLUMNS.map(
    (groups) => `<div>${groups.map(panel).join('')}</div>`,
  ).join('');
  byId('utab').innerHTML = `<thead><tr>
    <th>Service</th><th>Years</th><th>First price</th><th>Last price</th>
    <th>First count</th><th>Last count</th><th>Spending from volume</th>
    <th>From inflation</th><th>From price above inflation</th>
  </tr></thead><tbody>${services.map(spendingRow).join('')}</tbody>`;
  drawLines();
}

const priceX = (i, width) => PRICE_MARGIN + (i / lastIndex) * (width - 2 * PRICE_MARGIN);

function mayorLines(X, height) {
  return newYorkMayors
    .terms(FIRST_YEAR, years[lastIndex], 0)
    .filter((term) => term.x != null)
    .map((term) => {
      const x = X(term.x - FIRST_YEAR).toFixed(1);
      return `<line x1="${x}" x2="${x}" y1="0" y2="${height}" stroke="var(--mute)" opacity=".7"/>`;
    })
    .join('');
}

function pricePaths(id, color, points, adjusted, left, right, bottom) {
  return `<linearGradient id="u${id}" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="var(--${color})" stop-opacity=".34"/>
      <stop offset="1" stop-color="var(--${color})" stop-opacity=".03"/>
    </linearGradient>
    <path d="${points}L${right},${bottom}L${left},${bottom}Z" fill="url(#u${id})"/>
    <path d="${adjusted}" fill="none" stroke="var(--mute)" stroke-width="1.5" stroke-dasharray="4 4"/>
    <path d="${points}" fill="none" stroke="var(--${color})" stroke-width="2.5" stroke-linejoin="round"/>`;
}

function drawLine(svg) {
  const width = svg.clientWidth;
  if (!width) return;
  const height = svg.clientHeight;
  const service = services[+svg.dataset.u];
  const { prices, id } = service;
  const color = colors[id];
  const available = priceYears(service);
  const first = nearestYear(service, start);
  const last = nearestYear(service, end);
  const adjusted = (i) => prices[first] * inflation(first, i);
  const peak = Math.max(...available.map((i) => Math.max(prices[i], i >= first ? adjusted(i) : 0)));
  const bottom = height - PRICE_BOTTOM;
  const X = (i) => priceX(i, width);
  const Y = (price) => bottom - (price / peak) * (bottom - PRICE_TOP);
  const path = (points, value) =>
    points
      .map((i, index) => (index ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(value(i)).toFixed(1))
      .join('');
  const actual = path(available, (i) => prices[i]);
  const projected = path(
    available.filter((i) => i >= first),
    adjusted,
  );
  const dots = [...new Set([first, last])].map(
    (i) =>
      `<circle cx="${X(i)}" cy="${Y(prices[i])}" r="4" fill="var(--${color})" stroke="var(--card)" stroke-width="2"/>`,
  );
  priceScales.set(svg, Y);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML =
    mayorLines(X, height) +
    pricePaths(
      svg.dataset.u,
      color,
      actual,
      projected,
      X(available[0]),
      X(available.at(-1)),
      bottom,
    ) +
    dots.join('') +
    `<rect width="${width}" height="${height}" fill="transparent"/>`;
}

function drawLines() {
  for (const svg of document.querySelectorAll('#cards svg,#hcards svg')) drawLine(svg);
}

function hoverPrice(event) {
  const svg = event.target.closest('svg');
  if (!svg) {
    hover.hide();
    return;
  }
  const service = services[+svg.dataset.u];
  const bounds = svg.getBoundingClientRect();
  const fraction = (event.clientX - bounds.left - PRICE_MARGIN) / (bounds.width - 2 * PRICE_MARGIN);
  const index = Math.max(0, Math.min(lastIndex, Math.round(fraction * lastIndex)));
  const first = nearestYear(service, start);
  const color = colors[service.id];
  const price = service.prices[index];
  const count = service.counts[index];
  const rows = [['', 'Mayor', newYorkMayors.atYear(years[index], 0)]];
  if (price && index > first)
    rows.push([
      'dash',
      'At inflation',
      formatPrice(service.prices[first] * inflation(first, index)),
    ]);
  if (count) rows.push(['', 'Served', formatCount(count)]);
  const x = priceX(index, bounds.width);
  const dots = price ? [[x, priceScales.get(svg)(price), color]] : [];
  hover.show(
    {
      label: `${SHORT_NAMES[service.id] || service.name}, fiscal ${years[index]}`,
      color,
      value: price ? formatPrice(price) : 'Not reported',
      unit: price ? service.per : '',
      rows,
    },
    bounds.left + x,
    0,
    svg,
    dots,
  );
}

function syncYears() {
  byId('ua').value = byId('uc').value = start;
  byId('ub').value = byId('ud').value = end;
}

function changeYears(firstId, lastId) {
  start = +byId(firstId).value;
  end = +byId(lastId).value;
  if (start > end) [start, end] = [end, start];
  syncYears();
  chartMotion.change(byId('hm').hidden ? 'cp' : 'hm', draw);
}

function wireControls() {
  const options = years.map((year, i) => `<option value="${i}">Fiscal ${year}</option>`).join('');
  for (const id of ['ua', 'ub', 'uc', 'ud']) byId(id).innerHTML = options;
  syncYears();
  byId('ua').onchange = byId('ub').onchange = () => changeYears('ua', 'ub');
  byId('uc').onchange = byId('ud').onchange = () => changeYears('uc', 'ud');
  for (const id of ['cards', 'hcards']) {
    byId(id).onpointermove = hoverPrice;
    byId(id).onpointerleave = hover.hide;
  }
}

// A switch between two equally wide pages still exposes a different set of charts.
function widths() {
  const costs = byId('cards').clientWidth;
  const homelessness = byId('hcards').clientWidth;
  return costs + homelessness ? [costs, homelessness].join('|') : 0;
}

function measure() {
  const current = widths();
  if (!current || current === lastWidths) return;
  lastWidths = current;
  drawLines();
}

wireControls();
chartMotion.layouts.push(measure);
const observer = new ResizeObserver(() => {
  if (widths() && widths() !== lastWidths) (chartMotion.layout || measure)();
});
observer.observe(byId('cards'));
observer.observe(byId('hcards'));
draw();
lastWidths = widths();
