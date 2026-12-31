// Yearly payments to all nonprofits and the purpose filter with trend lines.
import { byId } from '../../lib/dom.js';
import { escapeHtml, formatNumber } from '../../lib/format.js';
import { newYorkMayors } from '../mayors.js';
import { setStats, deflator } from '../stats.js';
import {
  state,
  YEARS,
  LAST_YEAR,
  DESKTOP_WIDTH,
  MIN_PAYMENT,
  value,
  comparing,
  dollars,
  changeLabel,
} from './data.js';

const PHONE_WIDTH = 640;
const DESKTOP_BAR_HEIGHT = 230;
const TABLET_BAR_HEIGHT = 106;
const PHONE_BAR_HEIGHT = 72;
const TREND_WIDTH = 200;
const TREND_HEIGHT = 31;
const TREND_RANGE = 27;
const FIRST_YEAR = YEARS[0];

function yearHeight() {
  if (innerWidth > DESKTOP_WIDTH) return DESKTOP_BAR_HEIGHT;
  if (innerWidth > PHONE_WIDTH) return TABLET_BAR_HEIGHT;
  return PHONE_BAR_HEIGHT;
}

function yearButtons(totals) {
  const maximum = Math.max(...totals);
  const height = yearHeight();
  const buttons = YEARS.map((year, i) => {
    const base = i === state.base && i !== state.year;
    const bar = (totals[i] / maximum) * height;
    return (
      `<button data-y="${i}" aria-pressed="${i === state.year}" class="${base ? 'base' : ''}"` +
      ` aria-label="Fiscal ${year}, ${dollars(totals[i])}"><i style="height:${bar}px"></i>’${String(year).slice(2)}</button>`
    );
  });
  return buttons.join('') + newYorkMayors.columns(FIRST_YEAR, YEARS.length, 0, 5);
}

export function drawTotals() {
  const { organizations, year, base } = state;
  const totals = YEARS.map((_, i) =>
    organizations.reduce((sum, organization) => sum + value(organization.payments, i), 0),
  );
  const count = organizations.filter(
    (organization) => organization.payments[year] >= MIN_PAYMENT,
  ).length;
  const nominal = organizations.reduce((sum, organization) => sum + organization.payments[year], 0);
  const prior = organizations.reduce(
    (sum, organization) => sum + (organization.payments[base] || 0),
    0,
  );
  const change = nominal / Math.max(1, prior) - 1;
  const real = ((1 + change) * deflator[year]) / (deflator[base] || 1) - 1;
  byId('nh').textContent = `Paid to nonprofits, fiscal ${YEARS[year]}`;
  byId('nv').textContent = dollars(totals[year]);
  byId('nl').textContent = `${formatNumber(count)} organizations`;
  setStats('n', comparing(), change, real, YEARS[base]);
  byId('nyears').innerHTML = yearButtons(totals);
}

function purposeTotals() {
  const totals = new Map();
  for (const organization of state.organizations) {
    for (const [name, values] of organization.purposes) {
      if (!totals.has(name))
        totals.set(
          name,
          YEARS.map(() => 0),
        );
      const trend = totals.get(name);
      values.forEach((_, i) => {
        trend[i] += value(values, i);
      });
    }
  }
  return [...totals].sort(
    ([first, firstTrend], [second, secondTrend]) =>
      (first === 'Other') - (second === 'Other') ||
      secondTrend[state.year] - firstTrend[state.year],
  );
}

function mayorLines() {
  return newYorkMayors
    .terms(FIRST_YEAR, YEARS[LAST_YEAR], 0)
    .filter((term) => term.x != null)
    .map((term) => {
      const x = (((term.x - FIRST_YEAR) / LAST_YEAR) * TREND_WIDTH).toFixed(1);
      return (
        `<line x1="${x}" x2="${x}" y1="0" y2="${TREND_HEIGHT}" stroke="var(--mute)"` +
        ` opacity=".7" vector-effect="non-scaling-stroke"/>`
      );
    })
    .join('');
}

function trendChart(trend, lines) {
  const maximum = Math.max(...trend);
  const points = trend
    .map((amount, i) => {
      const x = ((i / LAST_YEAR) * TREND_WIDTH).toFixed(1);
      const y = (TREND_HEIGHT - 1 - (amount / maximum) * TREND_RANGE).toFixed(1);
      return `${x},${y}`;
    })
    .join('L');
  const label = `${dollars(trend[0])} in ${FIRST_YEAR}, ${dollars(trend[LAST_YEAR])} in ${YEARS[LAST_YEAR]}`;
  return (
    `<svg class="tl" viewBox="0 0 ${TREND_WIDTH} ${TREND_HEIGHT}" preserveAspectRatio="none"` +
    ` role="img" aria-label="${label}">` +
    lines +
    `<path d="M${points}L${TREND_WIDTH},${TREND_HEIGHT}L0,${TREND_HEIGHT}Z" fill="var(--edu)" opacity=".14"/>` +
    `<path d="M${points}" fill="none" stroke="var(--edu)" stroke-width="2" vector-effect="non-scaling-stroke"/>` +
    `</svg>`
  );
}

function purposeButton([name, trend], maximum, lines) {
  const amount = trend[state.year];
  const base = trend[state.base];
  const retained = comparing() ? Math.min(amount, base) : amount;
  const width = (value) => (value / maximum) * 100;
  const change = comparing() ? ' ' + changeLabel(amount, base) : '';
  return (
    `<button data-p="${escapeHtml(name)}" aria-pressed="${name === state.purpose}">` +
    `<span>${escapeHtml(name)}</span>` +
    `<div class="sb">` +
    `<i style="width:${width(retained)}%;opacity:${comparing() ? 0.32 : 1}"></i>` +
    `<i style="width:${width(amount - retained)}%"></i>` +
    `</div>` +
    trendChart(trend, lines) +
    `<span><b>${dollars(amount)}</b>${change}</span>` +
    `</button>`
  );
}

export function drawPurposes() {
  const totals = purposeTotals();
  const maximum = Math.max(
    ...totals.map(([, trend]) => Math.max(trend[state.year], trend[state.base])),
  );
  const lines = mayorLines();
  const key = comparing()
    ? `<span><i style="opacity:.32"></i>${YEARS[state.base]} level</span><span><i></i>Added since</span>`
    : '';
  byId('nkey').innerHTML = key + '<span class="tk">Trend 2017–26</span>';
  byId('npur').className = state.purpose ? 'f' : '';
  byId('nclear').hidden = !state.purpose;
  byId('npur').innerHTML =
    `<div class="nph" aria-hidden="true">` +
    `<span></span><span></span>` +
    `<span class="tk">${newYorkMayors.columns(FIRST_YEAR, YEARS.length, 0, 0, 1)}</span><span></span>` +
    `</div>` +
    totals.map((row) => purposeButton(row, maximum, lines)).join('');
}
