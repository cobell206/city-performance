// Spending against test scores, with error bars and space for nearby city names.
import { scale, ticks } from '../../lib/axes.js';
import { prices } from '../../observations.js';
import { areaId, cityNames, nearbyCities } from '../../cities.js';
import { formatDollars } from '../../lib/format.js';
import { hover } from '../../lib/ui.js';
import {
  adjustedSpending,
  formatScore,
  margin,
  score,
  spendingPerStudent,
  testedCities,
} from './data.js';
import { gridLines, WIDE_CHART } from './lines.js';

const TOP = 26;
const BOTTOM_MARGIN = 46;
const MARGINS = { left: 42, right: 26 };
const WIDE_MARGINS = { left: 50, right: 24 };
const MEDIUM_TICKS = 340;
const WIDE_TICKS = 520;
const HOVER_RADIUS = 34;
const NAME_LIMIT = 9;
const POINT_CLEARANCE = 8;
const CAP = 3.5;

function spendingScale(points, width) {
  const values = points.map((point) => point.spending);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padding = (max - min) * 0.05 || Math.max(1, Math.abs(values[0]) * 0.05);
  let intervals = 3;
  if (width > MEDIUM_TICKS) intervals = 4;
  if (width > WIDE_TICKS) intervals = 5;
  return scale(min - padding, max + padding, intervals);
}

function geometry(points, width, height) {
  const margins = width > WIDE_CHART ? WIDE_MARGINS : MARGINS;
  const left = margins.left;
  const right = width - margins.right;
  const bottom = height - BOTTOM_MARGIN;
  const spending = spendingScale(points, width);
  const scores = scale(
    Math.min(...testedCities.map((id) => score(id) - margin(id))) - 0.5,
    Math.max(...testedCities.map((id) => score(id) + margin(id))) + 0.5,
    5,
  );
  const X = (value) =>
    left + ((value - spending.min) / (spending.max - spending.min)) * (right - left);
  const Y = (value) => bottom - ((value - scores.min) / (scores.max - scores.min)) * (bottom - TOP);
  return { width, height, left, right, bottom, spending, scores, X, Y };
}

function axes(plot, title) {
  const { left, right, bottom, height, spending, scores, X, Y } = plot;
  const grid = gridLines(scores, left, right, Y, String);
  const labels = ticks(spending).map(
    (value) =>
      `<text x="${X(value).toFixed(1)}" y="${bottom + 20}" text-anchor="middle">${formatDollars(value)}</text>`,
  );
  return `${grid}${labels.join('')}
<text x="${left}" y="12" text-anchor="start" class="cs-at">Average test score</text>
<text x="${(left + right) / 2}" y="${height - 4}" text-anchor="middle" class="cs-at">${title}</text>`;
}

function errorBar(point, Y) {
  const { x, average, error, own } = point;
  const top = Y(average + error).toFixed(1);
  const bottom = Y(average - error).toFixed(1);
  const cap = (y) =>
    `<line x1="${(x - CAP).toFixed(1)}" x2="${(x + CAP).toFixed(1)}" y1="${y}" y2="${y}"/>`;
  return `<g stroke="var(--${own ? 'soc' : 'mute'})" stroke-opacity="${own ? 1 : 0.55}" stroke-width="${own ? 2.5 : 1.5}">
<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${bottom}" y2="${top}"/>
${cap(bottom)}${cap(top)}
</g>`;
}

function dot({ x, y, own }) {
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${own ? 10 : 5.5}"
 fill="var(--${own ? 'soc' : 'mute'})" fill-opacity="${own ? 1 : 0.6}"
 stroke="var(--card)" stroke-width="${own ? 2.5 : 1.5}"/>`;
}

function intersects(first, second) {
  return (
    first[0] < second[2] && first[2] > second[0] && first[1] < second[3] && first[3] > second[1]
  );
}

function candidates(point, plot) {
  const { x, y, own, id } = point;
  const width = cityNames[id].length * (own ? 8.6 : 7.4);
  const offset = own ? 15 : 10;
  const center = Math.max(plot.left + 1, Math.min(plot.right - width, x - width / 2));
  const below = y + offset + 14;
  return [
    [x + offset, y + 5, 'start'],
    [x - offset, y + 5, 'end'],
    [center, y - offset - 3, 'start'],
    [center, below, 'start'],
    [x - 8, below, 'start'],
    [x - width + 8, below, 'start'],
  ].map(([labelX, labelY, anchor]) => {
    const left = anchor === 'end' ? labelX - width : labelX;
    return { x: labelX, y: labelY, anchor, box: [left, labelY - 14, left + width, labelY + 3] };
  });
}

function placeName(point, plot, points, placed) {
  const options = candidates(point, plot);
  for (const option of options) {
    const { box } = option;
    if (
      box[0] < plot.left - 2 ||
      box[2] > plot.width - 2 ||
      box[1] < TOP - 8 ||
      box[3] > plot.bottom + 2
    )
      continue;
    if (placed.some((other) => intersects(box, other))) continue;
    if (points.some((other) => other !== point && intersects(box, other.box))) continue;
    return option;
  }
  // The page's city keeps its label even when all positions overlap.
  if (point.own) return options[0].box[2] < plot.width - 2 ? options[0] : options[1];
}

function names(order, plot, id) {
  const ranked = [...order]
    .sort((first, second) => second.average - first.average)
    .map((point) => point.id);
  const visible = new Set([id, ...nearbyCities(ranked, id, NAME_LIMIT)]);
  const placed = [];
  let labels = '';
  for (const point of [...order].reverse()) {
    if (!visible.has(point.id)) continue;
    const position = placeName(point, plot, order, placed);
    if (!position) continue;
    placed.push(position.box);
    labels += `<text class="${point.own ? 'cs-me' : 'cs-nm'}"
 x="${position.x.toFixed(1)}" y="${position.y.toFixed(1)}"
 text-anchor="${position.anchor}">${cityNames[point.id]}</text>`;
  }
  return labels;
}

function bindHover(svg, points, label) {
  svg.onpointermove = (event) => {
    const { left, top } = svg.getBoundingClientRect();
    const x = event.clientX - left;
    const y = event.clientY - top;
    const distance = (point) => (point.x - x) ** 2 + (point.y - y) ** 2;
    const point = points.reduce((nearest, other) =>
      distance(other) < distance(nearest) ? other : nearest,
    );
    if (distance(point) > HOVER_RADIUS ** 2) return hover.hide();
    const color = point.own ? 'soc' : 'edu';
    const card = {
      label: cityNames[point.id],
      color,
      value: formatScore(point.average),
      unit: 'average score',
      rows: [
        ['', 'Margin of error', '±' + Math.round(point.error)],
        ['', label, formatDollars(point.spending)],
      ],
    };
    hover.show(card, left + point.x, event.clientY, svg, [[point.x, point.y, color]]);
  };
  svg.onpointerleave = hover.hide;
}

export function drawSpendingScatter(root, id, adjusted) {
  const svg = root.querySelector('#cs-sc');
  if (!svg?.clientWidth) return;
  id = areaId(id, 'schools');
  const value = prices.school.ranked(adjusted ? adjustedSpending : spendingPerStudent);
  const points = testedCities
    .map((city) => ({
      id: city,
      own: city === id,
      spending: value(city),
      average: score(city),
      error: margin(city),
    }))
    .filter((point) => point.spending != null);
  if (!points.length) {
    svg.innerHTML = '';
    return;
  }
  const plot = geometry(points, svg.clientWidth, svg.parentElement.clientHeight);
  const { width, height, left, right, bottom, X, Y } = plot;
  for (const point of points) {
    const x = X(point.spending);
    const y = Y(point.average);
    const gap = POINT_CLEARANCE;
    Object.assign(point, { x, y, box: [x - gap, y - gap, x + gap, y + gap] });
  }
  const order = [...points].sort((first, second) => first.own - second.own);
  const title = adjusted
    ? 'Spending per student, adjusted for local prices'
    : 'Spending per student';
  const summary = [...points]
    .sort((first, second) => second.average - first.average)
    .map(
      (point) =>
        `${cityNames[point.id]} ${formatDollars(point.spending)}, ${formatScore(point.average)}`,
    );
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.height = height + 'px';
  svg.setAttribute('aria-label', `${title} and average test score, 2024: ${summary.join('; ')}`);
  svg.innerHTML = `${axes(plot, title)}
${order.map((point) => errorBar(point, Y)).join('')}
${order.map(dot).join('')}
${names(order, plot, id)}
<rect x="${left}" y="0" width="${right - left}" height="${bottom + 4}" fill="transparent"/>`;
  bindHover(svg, points, adjusted ? 'Adjusted spending' : 'Spending');
}
