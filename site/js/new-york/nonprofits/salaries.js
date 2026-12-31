// Salary and bonus against annual spending, with private-sector pay as a reference.
import { salaryTicks, spendingTicks } from '../../lib/axes.js';
import { overlaps } from '../../lib/math.js';
import { byId } from '../../lib/dom.js';
import { escapeHtml } from '../../lib/format.js';
import { chartMotion, hover } from '../../lib/ui.js';
import {
  state,
  LAST_YEAR,
  dollars,
  cityFunded,
  affiliatePaid,
  comparable,
  aboveMarket,
  marketSalary,
} from './data.js';

const NARROW_WIDTH = 600;
const LEFT = 44;
const TOP = 14;
const RIGHT = 8;
const BOTTOM = 40;
const MIN_SPENDING = 1000;
const MIN_SALARY = 50;
const MIN_CITY_PAYMENT = 1000;

const MAX_LABEL_LENGTH = 34;
const LABEL_GAP = 6;
const LABEL_HALF_HEIGHT = 9;
const SURVEY_MIN = 1e4;
const SURVEY_MAX = 1e6;

function eligible(organization) {
  return (
    cityFunded(organization) &&
    comparable(organization) &&
    organization.spending >= MIN_SPENDING &&
    organization.salary >= MIN_SALARY &&
    organization.payments[LAST_YEAR] >= MIN_CITY_PAYMENT
  );
}

function matchesPurpose(organization) {
  if (!state.purpose) return true;
  const match = organization.purposes.find(([name]) => name === state.purpose);
  return (match?.[1][LAST_YEAR] || 0) > 0;
}

function scales(rows, width, height) {
  const narrow = width < NARROW_WIDTH;
  const bottom = height - BOTTOM;
  const log = Math.log10;
  const minSpending = log(MIN_SPENDING);
  const maxSpending = log(Math.max(...rows.map((row) => row.spending)) * 1.6);
  const minSalary = log(MIN_SALARY);
  const maxSalary = log(Math.max(...rows.map((row) => row.salary)) * 1.25);
  const X = (amount) =>
    LEFT + ((log(amount) - minSpending) / (maxSpending - minSpending)) * (width - LEFT - RIGHT);
  const Y = (amount) =>
    bottom - ((log(amount) - minSalary) / (maxSalary - minSalary)) * (bottom - TOP);
  const radius = (row) => Math.max(3, Math.sqrt(row.payments[LAST_YEAR]) / (narrow ? 42 : 30));
  return { width, height, narrow, bottom, maxSpending, maxSalary, X, Y, radius };
}

function axes({ width, height, bottom, maxSpending, maxSalary, X, Y }) {
  let svg = '';
  for (const salary of salaryTicks(maxSalary)) {
    const y = Y(salary);
    svg +=
      `<line x1="${LEFT}" x2="${width}" y1="${y}" y2="${y}"/>` +
      `<text x="${LEFT - 8}" y="${y + 4}" text-anchor="end">${dollars(salary).replace('.0', '')}</text>`;
  }
  for (const spending of spendingTicks(maxSpending)) {
    svg += `<text x="${X(spending)}" y="${bottom + 20}" text-anchor="middle">${dollars(spending).replace('.0', '')}</text>`;
  }
  return (
    svg +
    (`<text x="${width}" y="${height - 2}" text-anchor="end">Yearly spending</text>` +
      `<text x="0" y="4">Top salary and bonus</text>`)
  );
}

function bubble(organization, { X, Y, radius }) {
  const active = matchesPurpose(organization);
  let fill = 'var(--line)';
  if (active) fill = aboveMarket(organization) ? 'var(--hea)' : 'var(--edu)';
  const selected =
    organization.id === state.selected ? ' style="stroke:var(--soc);stroke-width:3.5"' : '';
  return (
    `<circle cx="${X(organization.spending).toFixed(1)}" cy="${Y(organization.salary).toFixed(1)}"` +
    ` r="${radius(organization).toFixed(1)}" data-o="${escapeHtml(organization.id)}"` +
    ` fill="${fill}" fill-opacity="${active ? 0.6 : 0.5}"${selected}/>`
  );
}

function bubbles(rows, chart) {
  return [...rows]
    .sort(
      (first, second) =>
        matchesPurpose(first) - matchesPurpose(second) ||
        second.payments[LAST_YEAR] - first.payments[LAST_YEAR],
    )
    .map((organization) => bubble(organization, chart))
    .join('');
}

function benchmark({ X, Y, narrow, maxSpending }) {
  const line = (start, end, opacity) =>
    `<path d="M${X(start)},${Y(marketSalary(start))}L${X(end)},${Y(marketSalary(end))}"` +
    ` fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="6 5"` +
    ` stroke-opacity="${opacity}" pointer-events="none"/>`;
  const limit = 10 ** maxSpending;
  const end = Math.min(SURVEY_MAX, limit);
  let svg = line(SURVEY_MIN, MIN_SPENDING, 0.5) + line(SURVEY_MIN, end, 1);
  if (limit > end) svg += line(end, limit, 0.5);
  const label = narrow ? 'Private tech CEO' : 'Private tech CEO, salary and bonus';
  const width = label.length * 6.9;
  const x = narrow ? LEFT + 4 : X(SURVEY_MIN);
  const y = Y(marketSalary(SURVEY_MIN)) - 12;
  const bounds = narrow ? [x, y - 13, x + width, y + 5] : [x - width, y - 13, x, y + 5];
  svg +=
    `<text class="l" x="${x}" y="${y}" text-anchor="${narrow ? 'start' : 'end'}"` +
    ` pointer-events="none">${label}</text>`;
  return { svg, bounds };
}

function nameLabel(organization, chart, occupied, selected) {
  const width = organization.name.length * 7.2;
  const x = chart.X(organization.spending);
  const y = chart.Y(organization.salary);
  const gap = chart.radius(organization) + LABEL_GAP;
  const left = x + gap + width > chart.width;
  const start = left ? x - gap - width : x + gap;
  const bounds = [start, y - LABEL_HALF_HEIGHT, start + width, y + LABEL_HALF_HEIGHT];
  if (!selected && (start < LEFT || occupied.some((box) => overlaps(box, bounds)))) return '';
  occupied.push(bounds);
  return (
    `<text class="l" x="${left ? x - gap : x + gap}" y="${y + 4}"` +
    ` text-anchor="${left ? 'end' : 'start'}" pointer-events="none">${escapeHtml(organization.name)}</text>`
  );
}

function labels(rows, chart, bounds) {
  const selected = rows.find(({ id }) => id === state.selected);
  const occupied = [bounds];
  let svg = selected ? nameLabel(selected, chart, occupied, true) : '';
  const active = rows.filter(matchesPurpose);
  const topSalaries = [...active].sort((first, second) => second.salary - first.salary).slice(0, 2);
  const topPayments = [...active]
    .sort((first, second) => second.payments[LAST_YEAR] - first.payments[LAST_YEAR])
    .slice(0, chart.narrow ? 3 : 12);
  const limit = chart.narrow ? 3 : 11;
  let count = 0;
  for (const organization of [...topSalaries, ...topPayments]) {
    if (organization === selected || organization.name.length >= MAX_LABEL_LENGTH || count >= limit)
      continue;
    count++;
    svg += nameLabel(organization, chart, occupied, false);
  }
  return svg;
}

export function drawSalaries() {
  const svg = byId('dots');
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  if (!width || !state.organizations.length) return;
  const rows = state.organizations.filter(eligible);
  const chart = scales(rows, width, height);
  const salaries = rows
    .filter(matchesPurpose)
    .map((row) => row.salary)
    .sort((first, second) => first - second);
  const median = salaries[Math.floor(salaries.length / 2)] || 0;
  chartMotion.medians.set(svg, median ? chart.Y(median) : NaN);
  const above = rows.filter(aboveMarket).length;
  svg.setAttribute(
    'aria-label',
    `Scatter chart of salary and bonus by yearly spending. ` +
      `${above} of ${rows.length} comparable groups ` +
      `pay more than a private tech CEO at the same size.`,
  );
  const reference = benchmark(chart);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML =
    axes(chart) + bubbles(rows, chart) + reference.svg + labels(rows, chart, reference.bounds);
}

export function salaryHover(event) {
  const circle = event.target.closest('circle');
  const organization = circle && state.organizations.find(({ id }) => id === circle.dataset.o);
  if (!organization) return hover.hide();
  const rows = [['', 'With benefits', dollars(organization.compensation)]];
  if (affiliatePaid(organization)) {
    rows.push(['', 'Paid by', 'an affiliate']);
  } else if (comparable(organization)) {
    rows.push(['', 'Private tech CEO', 'about ' + dollars(marketSalary(organization.spending))]);
  }
  rows.push(['', 'Spends a year', dollars(organization.spending)]);
  rows.push(['', 'City money, 2026', dollars(organization.payments[LAST_YEAR])]);
  hover.show(
    {
      label: escapeHtml(organization.name),
      value: dollars(organization.salary),
      tone: aboveMarket(organization) ? 'hea' : '',
      unit: 'salary and bonus',
      rows,
    },
    event.clientX,
    event.clientY,
  );
}
