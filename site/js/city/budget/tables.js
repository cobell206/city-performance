// Per-resident spending, revenue and debt, with a trend for each line.
import { cityNote, countCities, dataset, rankOf, lastIndex, stateSchools } from '../../cities.js';
import { escapeHtml, formatDollars, ordinal } from '../../lib/format.js';
import { mayorTerms } from '../../lib/mayors.js';
import {
  FIRST_YEAR,
  LAST_YEAR,
  YEAR_COUNT,
  DEFAULT_BASE,
  MINIMUM_AMOUNT,
  GROUP_COLORS,
  selection,
  change,
  unranked,
  breakYear,
  unreliable,
  reason,
  reasonAttributes,
} from './data.js';

const TREND_WIDTH = 200;
const TREND_HEIGHT = 32;
const TREND_RANGE = 28;

function segments(values, breakAt) {
  const runs = [];
  let run = [];
  values.forEach((value, k) => {
    if (value == null || FIRST_YEAR + k === breakAt) {
      if (run.length) runs.push(run);
      run = [];
    }
    if (value != null) run.push(k);
  });
  if (run.length) runs.push(run);
  return runs;
}

function termLines(id, span) {
  return mayorTerms(id, FIRST_YEAR, FIRST_YEAR + span, 0)
    .filter((term) => term.x != null)
    .map((term) => {
      const x = ((Math.max(0, term.x - FIRST_YEAR) / span) * TREND_WIDTH).toFixed(1);
      return `<line x1="${x}" x2="${x}" y1="0" y2="${TREND_HEIGHT}"
 stroke="var(--mute)" vector-effect="non-scaling-stroke"/>`;
    })
    .join('');
}

function trendLabel(values) {
  const first = values.findIndex((value) => value != null);
  if (first < 0) return 'No figures';
  const last = lastIndex(values);
  return `${formatDollars(values[first])} in ${FIRST_YEAR + first}, ${formatDollars(values[last])} in ${FIRST_YEAR + last}`;
}

function sparkline(id, { values, color, key, breakKey, itemKey, total }) {
  const series = values.map((value, k) =>
    unreliable(id, breakKey, itemKey, FIRST_YEAR + k) ? null : value,
  );
  const span = series.length - 1;
  const peak = Math.max(...series.filter((value) => value != null), 1);
  const X = (k) => (k / span) * TREND_WIDTH;
  const Y = (value) => TREND_HEIGHT - 1 - (Math.max(0, value) / peak) * TREND_RANGE;
  const point = (k) => `${X(k).toFixed(1)},${Y(series[k]).toFixed(1)}`;
  const runs = segments(series, breakYear(id, breakKey));
  const area = runs
    .filter((run) => run.length > 1)
    .map(
      (run) =>
        `M${run.map(point).join('L')}L${X(run.at(-1))},${TREND_HEIGHT}L${X(run[0])},${TREND_HEIGHT}Z`,
    )
    .join('');
  const line = runs
    .map((run) => (run.length > 1 ? `M${run.map(point).join('L')}` : `M${point(run[0])}h.01`))
    .join('');
  return `<svg class="tl" viewBox="0 0 ${TREND_WIDTH} ${TREND_HEIGHT}" preserveAspectRatio="none"
 role="img" aria-label="${trendLabel(series)}" data-mt="cm-${id}-${total ? 't' : ''}${key}">
 <path d="${area}" fill="var(--${color})" opacity=".14"/>
 ${termLines(id, span)}
 <path d="${line}" fill="none" stroke="var(--${color})" stroke-width="2"
 stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

function tableHeader() {
  const { year, base } = selection;
  return `<div class="cm-r h cm-mr"><span></span><svg class="cm-mn" aria-hidden="true"></svg></div>
 <div class="cm-r h"><span></span><span>${FIRST_YEAR}–${String(LAST_YEAR).slice(2)}</span>
 <span>${year}</span><span>${year === base ? '' : 'Since ' + base}</span><span>Rank</span></div>`;
}

function tableAxis() {
  const ticks = [FIRST_YEAR, DEFAULT_BASE, LAST_YEAR].map(
    (year) =>
      `<i style="left:${((year - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * 100}%">${year}</i>`,
  );
  return `<div class="cm-r h cm-ax" aria-hidden="true"><span></span><span class="yx">${ticks.join('')}</span></div>`;
}

function tableRow(id, item) {
  const { year, base } = selection;
  const { name, values, breakKey, itemKey, color, total, get } = item;
  const k = year - FIRST_YEAR;
  if (itemKey === 'schools' && stateSchools(id))
    return `<div class="cm-r"><span class="cm-nm">${escapeHtml(name)}</span><span class="tl"></span>
    <span>State-run</span><b></b><span>–</span></div>`;
  const value = values[k];
  const suspect = unreliable(id, breakKey, itemKey, year);
  const warning = suspect ? reason(id, breakKey, itemKey, year, year) : '';
  const explanation = year === base ? '' : reason(id, breakKey, itemKey, base, year);
  const rank = rankOf(id, (city) => {
    if (
      unreliable(city, breakKey, itemKey, year) ||
      unranked(city, itemKey) ||
      unranked(city, breakKey)
    )
      return null;
    return get(city)?.[k];
  });
  const square = itemKey ? `<i class="cm-sq" style="background:var(--${color})"></i>` : '';
  let difference = '';
  if (year !== base) difference = explanation ? '–' : change(value, values[base - FIRST_YEAR]);
  return `<div class="cm-r${total ? ' cm-t' : ''}">
 <span class="cm-nm">${square}${escapeHtml(name)}</span>
 ${sparkline(id, item)}
 <span class="nw"${suspect ? ' style="color:var(--mute)"' : ''}${reasonAttributes(warning, name)}>${value == null ? '–' : formatDollars(value)}</span>
 <b${reasonAttributes(explanation, name)}>${difference}</b>
 <span>${rank == null || value < 1 || suspect ? '–' : ordinal(rank)}</span></div>`;
}

function table(id, items, total) {
  const k = selection.year - FIRST_YEAR;
  items.sort((left, right) => right.values[k] - left.values[k]);
  if (total) items.push(total);
  return tableHeader() + items.map((item) => tableRow(id, item)).join('') + tableAxis();
}

export function spendingTable(id) {
  const { v: spending } = dataset.money[id];
  const k = selection.year - FIRST_YEAR;
  const baseIndex = selection.base - FIRST_YEAR;
  const items = dataset.items
    .filter(([key]) => {
      if (key === 'schools' && stateSchools(id)) return true;
      const values = spending[key];
      if (Math.max(...values) < MINIMUM_AMOUNT) return false;
      return (
        values[k] == null || values[k] >= MINIMUM_AMOUNT || values[baseIndex] >= MINIMUM_AMOUNT
      );
    })
    .map(([key, name, group]) => ({
      key,
      name,
      color: GROUP_COLORS[group],
      values: spending[key],
      breakKey: key,
      itemKey: key,
      get: (city) => dataset.money[city]?.v?.[key],
    }));
  return table(id, items);
}

function revenueTotals(id) {
  const revenue = dataset.money[id]?.rev;
  if (!revenue) return null;
  return Array.from({ length: YEAR_COUNT }, (_, i) =>
    Object.values(revenue).reduce((sum, values) => sum + values[i], 0),
  );
}

export function revenueCard(id) {
  const revenue = dataset.money[id].rev;
  if (!revenue) return '';
  const items = dataset.revs
    .filter(([key]) => Math.max(...revenue[key]) >= MINIMUM_AMOUNT)
    .map(([key, name]) => ({
      key,
      name,
      color: 'gov',
      breakKey: 'rev:' + key,
      values: revenue[key],
      get: (city) => dataset.money[city]?.rev?.[key],
    }));
  const total = {
    key: id,
    name: 'Total',
    color: 'ink',
    breakKey: 'rev:total',
    values: revenueTotals(id),
    total: true,
    get: revenueTotals,
  };
  return `<div class="card"><div class="hd2">
 <h2 data-src="budget.revenue">Where the money comes from</h2><span class="aux">Per resident</span>
 </div>${table(id, items, total)}</div>`;
}

function debtFigures(id, values) {
  const { year, base } = selection;
  const k = year - FIRST_YEAR;
  const latest = lastIndex(values.slice(0, k + 1));
  const get = (city) => dataset.money[city]?.debt?.[k];
  const rank = values[k] == null ? null : rankOf(id, get);
  const figure = latest < 0 ? '–' : formatDollars(values[latest]);
  const date =
    latest >= 0 && latest !== k
      ? `<span><strong>${FIRST_YEAR + latest}</strong> latest figure</span>`
      : '';
  const difference =
    year === base || latest < 0 ? '–' : change(values[latest], values[base - FIRST_YEAR]);
  return `<div class="cm-dn"><b data-mn="cm-debt-${id}">${figure}</b>${date}
 <span><strong>${difference}</strong> since ${base}</span>
 ${rank ? `<span><strong>${ordinal(rank)}</strong> of ${countCities(get)}</span>` : ''}</div>
 <svg class="cm-mn" aria-hidden="true"></svg>
 ${sparkline(id, { values, key: 'debt', color: 'debt' })}`;
}

export function debtCard(id) {
  const values = dataset.money[id].debt || [];
  const note =
    cityNote(id, 'budget').debt || 'Left out: the source is far above the city’s own audits';
  const body =
    lastIndex(values) >= 0
      ? debtFigures(id, values)
      : `<div class="cm-dn"><b>–</b><span>${escapeHtml(note)}</span></div>`;
  return `<div class="card cm-debt"><div class="hd2"><h2 data-src="budget.debt">Debt per resident</h2></div>${body}</div>`;
}
