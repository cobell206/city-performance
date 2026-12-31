// Budget totals, yearly bars, breakdowns and agency changes.
import { byId } from '../../lib/dom.js';
import { escapeHtml } from '../../lib/format.js';
import { newYorkMayors } from '../mayors.js';
import { setStats } from '../stats.js';
import {
  years,
  priceIndex,
  agencies,
  sources,
  spending,
  items,
  entries,
  itemLabel,
  selection,
  comparing,
  value,
  current,
  baseline,
  peak,
  color,
  dollars,
  difference,
  changeLabel,
} from './data.js';
import { WIDE_WIDTH } from './layout.js';

const PHONE_WIDTH = 640;
const TREND_BREAKPOINT = 1080;
const MAX_ROWS = 8;
const MAX_INCREASES = 8;
const MAX_DECREASES = 4;
const YEAR_BAR_HEIGHT = 106;
const PHONE_YEAR_BAR_HEIGHT = 72;
const TREND_HEIGHT = 290;
const COMPACT_TREND_HEIGHT = 220;
const CHANGE_LABEL_WIDTH = 66;
const agencyIds = agencies.map(([id]) => id);

function yearButtons(values) {
  const maximum = peak(values);
  const height = innerWidth > PHONE_WIDTH ? YEAR_BAR_HEIGHT : PHONE_YEAR_BAR_HEIGHT;
  const buttons = years.map((year, i) => {
    const amount = value(values, i);
    const bar = (amount / maximum) * height;
    const base = i === selection.base && i !== selection.year;
    return (
      `<button data-y="${i}" aria-pressed="${i === selection.year}" class="${base ? 'base' : ''}"` +
      ` aria-label="Fiscal ${year}, ${dollars(amount)}">` +
      `<i style="height:${bar}px"></i>’${String(year).slice(2)}</button>`
    );
  });
  return buttons.join('') + newYorkMayors.columns(years[0], years.length, 0, 5);
}

function drawSummary() {
  const { year, base } = selection;
  const { values } = entries.all;
  byId('h').textContent = `Adopted city budget, fiscal ${years[year]}`;
  byId('hv').textContent = dollars(current(values));
  const nominal = values[year] / values[base] - 1;
  const real = (values[year] * priceIndex[year]) / (values[base] * priceIndex[base]) - 1;
  setStats('b', comparing(), nominal, real, years[base], base > year);
  byId('years').innerHTML = yearButtons(values);
  const label = base > year ? 'Above ' + years[base] : 'Added since';
  byId('key').innerHTML = comparing()
    ? `<span><i style="opacity:.3"></i>${years[base]} level</span><span><i></i>${label}</span>`
    : '';
}

function trend(entry) {
  const maximum = Math.max(1, peak(entry.values));
  const height = innerWidth > TREND_BREAKPOINT ? TREND_HEIGHT : COMPACT_TREND_HEIGHT;
  const bars = years.map((year, i) => {
    const amount = Math.max(0, value(entry.values, i));
    const active = i === selection.year || i === selection.base;
    const style = `height:${(amount / maximum) * height}px;background:${color(entry)}`;
    return (
      `<div class="${active ? 'on' : ''}">` +
      `<b>${dollars(amount).replace('$', '')}</b><i style="${style}"></i>’${String(year).slice(2)}</div>`
    );
  });
  return bars.join('') + newYorkMayors.columns(years[0], years.length, 0, 4);
}

function drawSubject(entry) {
  byId('dh').textContent = entry.name;
  for (const id of ['detail', 'rows']) {
    byId(id).dataset.subject = selection.subject;
    byId(id).style.setProperty('--c', color(entry));
  }
  const amount = current(entry.values);
  const share = (amount / current(entries.all.values)) * 100;
  const absent = comparing() && Math.abs(baseline(entry.values)) <= 0.5;
  byId('dn').textContent = dollars(amount);
  byId('ds').textContent =
    `${share.toFixed(1)}% of the budget` + (absent ? `, none in ${years[selection.base]}` : '');
  byId('trend').innerHTML = trend(entry);
}

function revenueRows() {
  return sources.map(([, name, values]) => [name, values, '']);
}

function breakdown(entry) {
  const { subject } = selection;
  if (entry.type === 'agency') {
    const rows = items
      .filter(([agency]) => agency === subject)
      .map(([agency, code, values]) => [itemLabel(code, agency), values, entry.area]);
    return { title: 'Spending by type', source: 'type', rows };
  }
  if (entry.type === 'area') {
    const rows = agencies
      .filter((row) => row[2] === entry.area)
      .map(([id, name]) => [name, entries[id].values, entry.area]);
    return { title: 'Agencies', source: 'agency', rows };
  }
  if (entry.type === 'kind') {
    const rows = spending
      .filter((row) => row[1] === subject.slice(2))
      .map(([id, , values]) => [entries[id].name, values, entries[id].area]);
    return { title: 'Agencies', source: 'agency', rows };
  }
  return { title: 'Revenue', source: 'flow', rows: revenueRows() };
}

function largestRows(entry, rows) {
  const largest = rows
    .filter((row) => current(row[1]) > 0.5)
    .sort((first, second) => current(second[1]) - current(first[1]))
    .slice(0, MAX_ROWS);
  const rest = years.map(
    (_, i) => entry.values[i] - largest.reduce((sum, row) => sum + row[1][i], 0),
  );
  if (Math.abs(current(rest)) >= 1 && entry.type !== 'src') {
    const name = entry.type === 'agency' ? 'All other types' : 'Everything else';
    largest.push([name, rest, largest[0]?.[2] || '']);
  }
  return largest;
}

function rowChange(amount, base) {
  if (!comparing()) return '';
  if (base > 0.5 && amount > 0) return ' &nbsp;' + changeLabel(amount, base);
  return amount > 0.5 ? ' &nbsp;new' : '';
}

function rowMarkup([name, values, area], maximum) {
  const amount = current(values);
  const base = comparing() ? baseline(values) : amount;
  const retained = Math.max(0, Math.min(amount, base));
  const width = (value) => (Math.max(0, value) / maximum) * 100;
  const fill = area ? `var(--${area})` : 'var(--mute)';
  const opacity = comparing() ? 0.32 : 1;
  return (
    `<div class="row">` +
    `<span>${escapeHtml(name)}</span>` +
    `<span><b>${dollars(amount)}</b>${rowChange(amount, base)}</span>` +
    `<div class="t two">` +
    `<i style="width:${width(retained)}%;background:${fill};opacity:${opacity}"></i>` +
    `<i style="width:${width(amount - retained)}%;background:${fill}"></i>` +
    `</div>` +
    `</div>`
  );
}

function drawBreakdown(entry) {
  const { title, source, rows } = breakdown(entry);
  const largest = largestRows(entry, rows);
  const maximum = Math.max(1, ...largest.map((row) => current(row[1])));
  byId('rows').innerHTML =
    `<h2 style="margin-bottom:14px" data-src="ny.budget.${source}">${title}</h2>` +
    largest.map((row) => rowMarkup(row, maximum)).join('');
  const revenue = revenueRows().filter((row) => current(row[1]) > 1);
  const highest = Math.max(...revenue.map((row) => current(row[1])));
  byId('srcs').innerHTML = revenue.map((row) => rowMarkup(row, highest)).join('');
}

function biggestChanges() {
  const changes = agencyIds
    .map((id) => {
      const values = entries[id].values;
      return [id, current(values) - baseline(values)];
    })
    .sort((first, second) => second[1] - first[1]);
  const increases = changes.filter((row) => row[1] > 0).slice(0, MAX_INCREASES);
  const decreases = changes.filter((row) => row[1] < 0).slice(-MAX_DECREASES);
  return [...increases, ...decreases];
}

function changeBar([id, amount], span, zero) {
  const width = (Math.abs(amount) / span) * 100;
  const left = amount < 0 ? zero - width : zero;
  const right = amount < 0 ? zero : zero + width;
  const opacity = amount < 0 ? 'opacity:.45' : '';
  return (
    `<div class="mv">` +
    `<button data-go="${id}">${escapeHtml(entries[id].name)}</button>` +
    `<div>` +
    `<i style="left:${left}%;width:${width}%;background:${color(entries[id])};${opacity}"></i>` +
    `<span style="left:calc(${right}% + 8px)">${difference(amount)}</span>` +
    `</div>` +
    `</div>`
  );
}

function drawChanges() {
  const movers = byId('movers');
  movers.parentElement.hidden = !comparing();
  if (!comparing()) return;
  const changes = biggestChanges();
  const high = Math.max(1, ...changes.map((row) => row[1]));
  const low = Math.max(0, ...changes.map((row) => -row[1]));
  const width = Math.max(120, movers.clientWidth - (innerWidth > PHONE_WIDTH ? 162 : 134));
  const padding = CHANGE_LABEL_WIDTH / Math.max(40, width - CHANGE_LABEL_WIDTH);
  const span = (high + low) * (1 + padding);
  const zero = (low / span) * 100;
  movers.innerHTML = changes.map((row) => changeBar(row, span, zero)).join('');
}

function tableRow(id) {
  const { name, values } = entries[id];
  const amount = current(values);
  const base = baseline(values);
  const prior = comparing() ? `<td>${dollars(base)}</td>` : '';
  const change = comparing()
    ? `<td>${difference(amount - base)}</td><td>${changeLabel(amount, base)}</td>`
    : '';
  return `<tr><td>${escapeHtml(name)}</td>${prior}<td>${dollars(amount)}</td>${change}</tr>`;
}

function drawTable() {
  const prior = comparing() ? `<th>Fiscal ${years[selection.base]}</th>` : '';
  const change = comparing() ? '<th>Change</th><th>%</th>' : '';
  byId('tab').innerHTML =
    `<thead><tr>` +
    `<th>Agency or cost</th>${prior}<th>Fiscal ${years[selection.year]}</th>${change}` +
    `</tr></thead><tbody>${[...agencyIds, 'all'].map(tableRow).join('')}</tbody>`;
}

export function drawDetails() {
  drawSummary();
  const entry = entries[selection.subject];
  drawSubject(entry);
  drawBreakdown(entry);
  drawChanges();
  drawTable();
  const wide = byId('flow').clientWidth >= WIDE_WIDTH;
  byId('srcsec').hidden = wide;
  byId('fh').textContent = wide ? 'Revenue to spending' : 'Spending';
}
