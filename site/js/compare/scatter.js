// Cities plotted on the two ranking measures, with margins of error and labels at the extremes.
import { overlaps } from '../lib/math.js';
import { cityNames } from '../cities.js';
import { escapeHtml } from '../lib/format.js';
import { hover } from '../lib/ui.js';
import { cityIds, selectedCity, chooseCity } from './selection.js';
import { isRanked } from './statistics.js';
import { axis, leftMargin, gridLines, emptyChart } from './axes.js';
import { highlight, clearHighlight, update } from './interactions.js';

const WIDE_CHART = 520;
const RIGHT_MARGIN = 22;
const TOP_MARGIN = 28;
const BOTTOM_MARGIN = 44;
const DENSE_THRESHOLD = 30;
const SELECTED_RADIUS = 8;
const PEER_RADIUS = 5;
const DENSE_RADIUS = 3.4;
const POINT_PADDING = 6;
const HIT_RADIUS = 30;
const pen = document.createElement('canvas').getContext('2d');
const LABEL_PENALTY = 10;

export function scatterCard([horizontal, vertical]) {
  const second = vertical.name[0].toLowerCase() + vertical.name.slice(1);
  const firstLabel = `<span data-src="${horizontal.source}">${escapeHtml(horizontal.name)}</span>`;
  const secondLabel = `<span data-src="${vertical.source}">${escapeHtml(second)}</span>`;
  return `<section class="card cx-half"><div class="hd2">
      <h2>${firstLabel} <span class="cx-and">and</span> ${secondLabel}</h2></div>
    <div class="cx-cv"><svg class="cx-xy" role="img"></svg></div></section>`;
}

function pointsFor(horizontal, vertical) {
  return cityIds
    .filter((id) => isRanked(horizontal, id) && isRanked(vertical, id))
    .map((id) => ({
      id,
      x: horizontal.value(id),
      y: vertical.value(id),
      xError: horizontal.margin?.(id) || 0,
      yError: vertical.margin?.(id) || 0,
    }));
}

function scale(points, coordinate, margin, selected, intervals) {
  const bounds = points.flatMap((point) => [
    point[coordinate] - point[margin],
    point[coordinate] + point[margin],
  ]);
  if (selected != null) bounds.push(selected);
  return axis(Math.min(...bounds), Math.max(...bounds), intervals);
}

function layout(points, [horizontalMeasure, verticalMeasure], width, height) {
  const ownX = isRanked(horizontalMeasure, selectedCity)
    ? horizontalMeasure.value(selectedCity)
    : null;
  const ownY = isRanked(verticalMeasure, selectedCity) ? verticalMeasure.value(selectedCity) : null;
  const horizontal = scale(points, 'x', 'xError', ownX, width > WIDE_CHART ? 5 : 3);
  const vertical = scale(points, 'y', 'yError', ownY, 4);
  const left = leftMargin(vertical.ticks, verticalMeasure.format);
  const right = RIGHT_MARGIN;
  const top = TOP_MARGIN;
  const bottom = height - BOTTOM_MARGIN;
  const X = (value) =>
    left + ((value - horizontal.min) / (horizontal.max - horizontal.min)) * (width - left - right);
  const Y = (value) =>
    bottom - ((value - vertical.min) / (vertical.max - vertical.min)) * (bottom - top);
  return { width, height, left, right, top, bottom, X, Y, horizontal, vertical, ownX, ownY };
}

const tickLabel = (measure, value) => measure.format(value).replace(/\.0+(?!\d)/, '');

function axes(plot, [horizontal, vertical]) {
  const { X, bottom, left, right, width, height } = plot;
  const grid = gridLines(plot, (value) => tickLabel(vertical, value));
  const labels = plot.horizontal.ticks.map((value, index, ticks) => {
    const text = tickLabel(horizontal, value);
    const alignRight = index === ticks.length - 1 && text.length > 3;
    const x = X(value) + (alignRight ? right : 0);
    return `<text x="${x.toFixed(1)}" y="${bottom + 19}" text-anchor="${alignRight ? 'end' : 'middle'}">${text}</text>`;
  });
  return `${grid}${labels.join('')}
    <text x="0" y="12">${escapeHtml(vertical.name)}</text>
    <text x="${(left + width - right) / 2}" y="${height - 3}" text-anchor="middle">${escapeHtml(horizontal.name)}</text>`;
}

function labeledCities(points) {
  const labels = new Set([selectedCity]);
  for (const coordinate of ['x', 'y']) {
    const sorted = [...points].sort((first, second) => first[coordinate] - second[coordinate]);
    labels.add(sorted[0].id);
    labels.add(sorted.at(-1).id);
  }
  return labels;
}

function labelWidth(id) {
  pen.font = `${id === selectedCity ? 600 : 400} 14px ${getComputedStyle(document.body).fontFamily}`;
  return Math.ceil(pen.measureText(cityNames[id]).width) + 4;
}

// With only one ranked value the city gets a guide across the plot in place of a dot.
function singleValue(plot, placed) {
  const { ownX, ownY, left, right, top, bottom, width, X, Y } = plot;
  if ((ownX == null) === (ownY == null)) return '';
  const name = escapeHtml(cityNames[selectedCity]);
  const size = labelWidth(selectedCity) + 8;
  if (ownX != null) {
    const x = X(ownX);
    const flip = x + size > width;
    placed.push(flip ? [x - size, top - 12, x, top + 6] : [x, top - 12, x + size, top + 6]);
    return `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${top - 6}" y2="${bottom}" stroke="var(--soc)" stroke-width="2"/>
      <text class="e" x="${(flip ? x - 6 : x + 6).toFixed(1)}" y="${top + 3}" text-anchor="${flip ? 'end' : 'start'}">${name}</text>`;
  }
  const y = Y(ownY);
  placed.push([width - right - size, y - 19, width - right, y]);
  return `<line x1="${left}" x2="${width - right}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--soc)" stroke-width="2"/>
    <text class="e" x="${width - right}" y="${(y - 6).toFixed(1)}" text-anchor="end">${name}</text>`;
}

function mark({ id, x, y, xError, yError }, { X, Y }, dense) {
  const selected = id === selectedCity;
  const color = selected ? 'soc' : 'mute';
  const cx = X(x).toFixed(1);
  const cy = Y(y).toFixed(1);
  const peerOpacity = dense ? 0.22 : 0.4;
  const peerRadius = dense ? DENSE_RADIUS : PEER_RADIUS;
  const opacity = selected ? 1 : peerOpacity;
  const radius = selected ? SELECTED_RADIUS : peerRadius;
  function bar(x1, x2, y1, y2) {
    return `<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}"
      stroke="var(--${color})" stroke-opacity="${opacity}" stroke-width="2"/>`;
  }
  let bars = '';
  if (yError) bars += bar(cx, cx, Y(y - yError).toFixed(1), Y(y + yError).toFixed(1));
  if (xError) bars += bar(X(x - xError).toFixed(1), X(x + xError).toFixed(1), cy, cy);
  return `${bars}<circle data-c="${id}" cx="${cx}" cy="${cy}" r="${radius}"
    fill="var(--${color})" fill-opacity="${selected ? 1 : 0.65}" stroke="var(--card)" stroke-width="${selected ? 2.5 : 1.5}"/>`;
}

function candidates(x, y, gap) {
  return [
    [x + gap, y + 5, 'start'],
    [x - gap, y + 5, 'end'],
    [x, y - gap - 2, 'middle'],
    [x, y + gap + 12, 'middle'],
    [x + gap - 3, y - 7, 'start'],
    [x + gap - 3, y + 17, 'start'],
    [x - gap + 3, y - 7, 'end'],
    [x - gap + 3, y + 17, 'end'],
  ];
}

function labelPosition(point, plot, placed, boxes) {
  const { id } = point;
  const width = labelWidth(id);
  const gap = id === selectedCity ? 12 : 9;
  const options = candidates(plot.X(point.x), plot.Y(point.y), gap);
  if (id === selectedCity) {
    const left = Math.max(plot.left, Math.min(plot.X(point.x) - width / 2, plot.width - width));
    options.push([left, plot.Y(point.y) - 14, 'start'], [left, plot.Y(point.y) + 24, 'start']);
  }
  let best = null;
  for (const [x, y, anchor] of options) {
    let left = x;
    if (anchor === 'end') left -= width;
    if (anchor === 'middle') left -= width / 2;
    const box = [left, y - 13, left + width, y + 3];
    if (
      left < plot.left ||
      left + width > plot.width ||
      box[1] < plot.top - 10 ||
      box[3] > plot.bottom + 2
    )
      continue;
    const labels = placed.filter((other) => overlaps(box, other)).length;
    const marks = boxes.filter((other) => other.id !== id && overlaps(box, other.bounds)).length;
    const penalty = labels * LABEL_PENALTY + marks;
    if (!best || penalty < best.penalty) best = { penalty, x, y, anchor, box };
    if (!penalty) break;
  }
  return best;
}

function pointLabels(points, plot, labels, placed) {
  const boxes = points.map((point) => {
    const x = plot.X(point.x);
    const y = plot.Y(point.y);
    const pad = point.id === selectedCity ? SELECTED_RADIUS + 2 : POINT_PADDING;
    return { id: point.id, bounds: [x - pad, y - pad, x + pad, y + pad] };
  });
  let html = '';
  // Reserve space for the selected label first, even if it must overlap another mark.
  for (const point of [...points].reverse()) {
    if (!labels.has(point.id)) continue;
    const position = labelPosition(point, plot, placed, boxes);
    const selected = point.id === selectedCity;
    if (!position || (!selected && position.penalty)) continue;
    const { box, x, y, anchor } = position;
    placed.push(box);
    const name = escapeHtml(cityNames[point.id]);
    html += `<text class="${selected ? 'e' : 'h'}" x="${x.toFixed(1)}" y="${y.toFixed(1)}"
      text-anchor="${anchor}">${name}</text>`;
  }
  return html;
}

function chartMarkup(points, plot, pair) {
  const placed = [];
  const dense = points.length > DENSE_THRESHOLD;
  const ordered = [...points].sort(
    (first, second) => (first.id === selectedCity) - (second.id === selectedCity),
  );
  return `${axes(plot, pair)}
    ${singleValue(plot, placed)}
    ${ordered.map((point) => mark(point, plot, dense)).join('')}
    ${pointLabels(ordered, plot, labeledCities(points), placed)}
    <rect width="${plot.width}" height="${plot.bottom}" fill="transparent"/>`;
}

function nearestPoint(event, svg, points, { X, Y }) {
  const box = svg.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  const distance = (point) => (X(point.x) - x) ** 2 + (Y(point.y) - y) ** 2;
  const nearest = points.reduce((best, point) => (distance(point) < distance(best) ? point : best));
  return distance(nearest) < HIT_RADIUS ** 2 ? nearest : null;
}

function bindScatter(svg, points, plot, [horizontal, vertical]) {
  const near = (event) => nearestPoint(event, svg, points, plot);
  const margin = (value) => (value ? ' ±' + Math.round(value) : '');
  svg.onpointermove = (event) => {
    const point = near(event);
    if (!point) return clearHighlight();
    const { id, x, y, xError, yError } = point;
    const color = id === selectedCity ? 'soc' : 'edu';
    highlight(id);
    hover.show(
      {
        label: cityNames[id],
        color,
        value: horizontal.format(x) + margin(xError),
        unit: horizontal.name,
        rows: [['', vertical.name, vertical.format(y) + margin(yError)]],
      },
      svg.getBoundingClientRect().left + plot.X(x),
      event.clientY,
      svg,
      [[plot.X(x), plot.Y(y), color]],
    );
  };
  svg.onpointerleave = clearHighlight;
  svg.onclick = (event) => {
    const point = near(event);
    if (point && point.id !== selectedCity) update(() => chooseCity(point.id));
  };
}

export function drawScatter(svg, pair) {
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  if (!width || !height) return;
  const [horizontal, vertical] = pair;
  const points = pointsFor(horizontal, vertical);
  if (!points.length) return emptyChart(svg, width, height, 'No cities with both figures');
  const plot = layout(points, pair, width, height);
  const values = points.map(
    ({ id, x, y }) => `${cityNames[id]} ${horizontal.format(x)}, ${vertical.format(y)}`,
  );
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-label', `${horizontal.name} and ${vertical.name}: ${values.join('; ')}`);
  svg.innerHTML = chartMarkup(points, plot, pair);
  bindScatter(svg, points, plot, pair);
}
