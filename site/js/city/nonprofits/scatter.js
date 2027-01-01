// Salary and bonus by spending, with a private technology CEO benchmark.
import { salaryTicks, spendingTicks } from '../../lib/axes.js';
import { overlaps } from '../../lib/math.js';
import { escapeHtml } from '../../lib/format.js';
import { chartMotion, hover } from '../../lib/ui.js';
import {
  aboveMarket,
  comparable,
  formatThousands,
  marketSalary,
  marketSpending,
  matchesPurpose,
  paidByRelatedGroup,
  paymentTag,
  topPerson,
} from './records.js';

const COMPACT_WIDTH = 600;
const MAX_LABEL_LENGTH = 34;
const MIN_RADIUS = 3;
const LEFT = 44;
const RIGHT = 8;
const TOP = 14;
const BOTTOM = 40;
const MIN_SPENDING = 1000;
const MIN_SALARY = 50;
const MIN_FUNDING = 1000;
const SURVEY_MIN = 1e4;
const SURVEY_MAX = 1e6;

// The chart needs a new layout only when its width changes.
let lastWidth = 0;
export const needsLayout = (svg) => svg.clientWidth && svg.clientWidth !== lastWidth;

function canPlot(org) {
  return (
    comparable(org) &&
    org.spending >= MIN_SPENDING &&
    org.salary >= MIN_SALARY &&
    org.funding >= MIN_FUNDING
  );
}

export function scatterCard(records) {
  if (!records.some(canPlot)) {
    return `<div class="card s12"><h2 data-src="nonprofits.salary">Top salary and bonus</h2>
 <p>None of the returns on this list give enough comparable pay data to draw the chart.</p></div>`;
  }
  return `<div class="card s12"><div class="hd2">
 <h2 data-src="nonprofits.salary">Top salary and bonus by size of organization</h2>
 <div class="key">
 <span><i class="dot" style="background:var(--hea)"></i>Above a private tech CEO</span>
 <span><i class="dot" style="background:var(--edu)"></i>At or below</span></div></div>
 <svg id="cn-dots" role="img"
 aria-label="Scatter chart of top salary and bonus against yearly spending. The table above has the same figures."></svg></div>`;
}

function scales(records, width, height) {
  const bottom = height - BOTTOM;
  const log = Math.log10;
  const minX = log(MIN_SPENDING);
  const maxX = log(Math.max(...records.map((org) => org.spending)) * 1.6);
  const minY = log(MIN_SALARY);
  const maxY = log(
    Math.max(Math.max(...records.map((org) => org.salary)) * 1.25, marketSalary(SURVEY_MIN) * 1.3),
  );
  const X = (value) => LEFT + ((log(value) - minX) / (maxX - minX)) * (width - LEFT - RIGHT);
  const Y = (value) => bottom - ((log(value) - minY) / (maxY - minY)) * (bottom - TOP);
  const compact = width < COMPACT_WIDTH;
  const radius = (org) => Math.max(MIN_RADIUS, Math.sqrt(org.funding) / (compact ? 42 : 30));
  const benchmarkY = (x) =>
    Y(marketSalary(10 ** (minX + ((x - LEFT) / (width - LEFT - RIGHT)) * (maxX - minX))));
  return { width, height, bottom, maxX, maxY, X, Y, compact, radius, benchmarkY };
}

function axes({ X, Y, width, height, bottom, maxX, maxY }) {
  let markup = '';
  for (const value of salaryTicks(maxY)) {
    const label = formatThousands(value).replace('.0', '');
    markup += `<line x1="${LEFT}" x2="${width}" y1="${Y(value)}" y2="${Y(value)}"/>
  <text x="${LEFT - 8}" y="${Y(value) + 4}" text-anchor="end">${label}</text>`;
  }
  for (const value of spendingTicks(maxX)) {
    const label = formatThousands(value).replace('.0', '');
    markup += `<text x="${X(value)}" y="${bottom + 20}" text-anchor="middle">${label}</text>`;
  }
  return (
    markup +
    `<text x="${width}" y="${height - 2}" text-anchor="end">Yearly spending</text>
 <text x="0" y="4">Top salary and bonus</text>`
  );
}

function marks(records, { X, Y, radius }, purpose, selected) {
  const included = (org) => matchesPurpose(org, purpose);
  const ordered = [...records].sort(
    (first, second) => included(first) - included(second) || second.funding - first.funding,
  );
  return ordered
    .map((org) => {
      const active = included(org);
      let fill = 'var(--line)';
      if (active) fill = aboveMarket(org) ? 'var(--hea)' : 'var(--edu)';
      const stroke = org.key === selected ? ' style="stroke:var(--soc);stroke-width:3.5"' : '';
      return `<circle cx="${X(org.spending).toFixed(1)}" cy="${Y(org.salary).toFixed(1)}"
  r="${radius(org).toFixed(1)}" data-o="${escapeHtml(org.key)}" fill="${fill}"
  fill-opacity="${active ? 0.6 : 0.5}"${stroke}/>`;
    })
    .join('');
}

function benchmark({ X, Y, maxX, maxY, compact }) {
  const end = Math.min(10 ** maxX, marketSpending(10 ** maxY));
  const limit = Math.min(SURVEY_MAX, 10 ** maxX);
  const segment = (
    start,
    stop,
    opacity,
  ) => `<path d="M${X(start)},${Y(marketSalary(start))}L${X(stop)},${Y(marketSalary(stop))}"
 fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="6 5"
 stroke-opacity="${opacity}" pointer-events="none"/>`;
  const label = compact ? 'Private tech CEO' : 'Private tech CEO, salary and bonus';
  const width = label.length * 6.9;
  const x = compact ? LEFT + 4 : X(SURVEY_MIN);
  const y = Y(marketSalary(SURVEY_MIN)) - 12;
  const box = compact ? [x, y - 13, x + width, y + 5] : [x - width, y - 13, x, y + 5];
  const svg =
    segment(SURVEY_MIN, MIN_SPENDING, 0.5) +
    segment(SURVEY_MIN, Math.min(limit, end), 1) +
    (end > limit ? segment(limit, end, 0.5) : '') +
    `<text class="l" x="${x}" y="${y}" text-anchor="${compact ? 'start' : 'end'}" pointer-events="none">${label}</text>`;
  return { svg, box };
}

function labels(records, selected, layout, benchmarkBox) {
  const { X, Y, radius, width, compact, benchmarkY } = layout;
  const boxes = [benchmarkBox];
  let markup = '';
  function place(org, required) {
    const textWidth = org.name.length * 7.2;
    const x = X(org.spending);
    const y = Y(org.salary);
    const gap = radius(org) + 6;
    const alignLeft = x + gap + textWidth > width;
    const left = alignLeft ? x - gap - textWidth : x + gap;
    const box = [left, y - 9, left + textWidth, y + 9];
    if (!required) {
      if (left < LEFT || boxes.some((other) => overlaps(other, box))) return;
      const points = [left, (left + left + textWidth) / 2, left + textWidth];
      if (points.some((point) => Math.abs(benchmarkY(point) - y) < 14)) return;
    }
    boxes.push(box);
    markup += `<text class="l" x="${alignLeft ? x - gap : x + gap}" y="${y + 4}"
  text-anchor="${alignLeft ? 'end' : 'start'}" pointer-events="none">${escapeHtml(org.name)}</text>`;
  }
  if (selected) place(selected, true);
  const topSalaries = [...records]
    .sort((first, second) => second.salary - first.salary)
    .slice(0, 2);
  const topFunding = [...records]
    .sort((first, second) => second.funding - first.funding)
    .slice(0, compact ? 3 : 12);
  const limit = compact ? 3 : 11;
  let attempts = 0;
  for (const org of [...topSalaries, ...topFunding]) {
    if (org === selected || org.name.length >= MAX_LABEL_LENGTH) continue;
    if (attempts >= limit) break;
    attempts++;
    place(org, false);
  }
  return markup;
}

export function drawScatter(svg, { records, purpose, selected }) {
  if (!svg?.clientWidth || !records.length) return;
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  lastWidth = width;
  const plotted = records.filter(canPlot);
  const layout = scales(plotted, width, height);
  const filtered = plotted.filter((org) => matchesPurpose(org, purpose));
  const salaries = filtered.map((org) => org.salary).sort((first, second) => first - second);
  const median = salaries[Math.floor(salaries.length / 2)];
  chartMotion.medians.set(svg, median ? layout.Y(median) : NaN);
  const above = plotted.filter(aboveMarket).length;
  svg.setAttribute(
    'aria-label',
    `Scatter chart of salary and bonus by yearly spending. ${above} of ${plotted.length} comparable groups ` +
      'pay more than a private tech CEO at the same size.',
  );
  const line = benchmark(layout);
  const current = plotted.find((org) => org.key === selected);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML =
    axes(layout) +
    marks(plotted, layout, purpose, selected) +
    line.svg +
    labels(filtered, current, layout, line.box);
}

function payComparison(org) {
  if (paidByRelatedGroup(org)) {
    const payer = paymentTag(topPerson(org)) || 'a related group';
    return [['', 'Paid by', payer.replace('Paid by ', '').replace('Partly paid by', 'partly by')]];
  }
  if (!comparable(org)) return [];
  return [['', 'Private tech CEO', 'about ' + formatThousands(marketSalary(org.spending))]];
}

export function wireScatter(svg, records, select) {
  svg.onclick = (event) => {
    const circle = event.target.closest('circle');
    if (circle) select(circle.dataset.o, true);
  };
  svg.onpointermove = (event) => {
    const circle = event.target.closest('circle');
    const org = circle && records.find((org) => org.key === circle.dataset.o);
    if (!org) {
      hover.hide();
      return;
    }
    hover.show(
      {
        label: escapeHtml(org.name),
        value: formatThousands(org.salary),
        tone: aboveMarket(org) ? 'hea' : '',
        unit: 'salary and bonus',
        rows: [
          ['', 'With benefits', formatThousands(org.topPay)],
          ...payComparison(org),
          ['', 'Spends a year', formatThousands(org.spending)],
          ['', 'Government money', formatThousands(org.funding)],
        ],
      },
      event.clientX,
      event.clientY,
    );
  };
  svg.onpointerleave = hover.hide;
}
