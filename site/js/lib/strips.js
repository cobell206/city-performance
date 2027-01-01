// Dot strips: one dot per city along a line, with the page's own city marked.
import { hover } from './ui.js';
import { cityNames, dataset, nearbyCities } from '../cities.js';

// Near-ties step into two side lanes. points = [[id, x]]; `own` stays on the line. Returns { id: dy }.
export function dotLanes(points, own, gap = 8, step = 5) {
  const offsets = {};
  const placed = [];
  const lanes = [0, step, -step];
  const mark = points.find(([id]) => id === own);
  if (mark) {
    offsets[own] = 0;
    placed.push([mark[1], 0, 11]);
  }
  const others = points.filter(([id]) => id !== own).sort((a, b) => a[1] - b[1]);
  for (const [id, x] of others) {
    const free = lanes.find((lane) =>
      placed.every((p) => p[1] !== lane || Math.abs(p[0] - x) >= Math.max(gap, p[2])),
    );
    const room = (lane) =>
      Math.min(...placed.filter((p) => p[1] === lane).map((p) => Math.abs(p[0] - x)));
    const lane = free ?? lanes.map((l) => [l, room(l)]).sort((a, b) => b[1] - a[1])[0][0];
    offsets[id] = lane;
    placed.push([x, lane, gap]);
  }
  return offsets;
}

// Dots for a strip `width` pixels wide: [[id, value, x, dy]]. rows = [[id, value]], X maps a value to pixels.
// Reserve the selected dot first. In crowded strips, fill nearby slots in five
// lanes, then assign them in value order so neighboring ranks never cross.
export function stripDots(rows, id, X, width, compact = false) {
  if (rows.length <= 20) {
    const offsets = dotLanes(
      rows.map(([city, value]) => [city, X(value)]),
      id,
    );
    return rows.map(([city, value]) => [city, value, X(value), offsets[city]]);
  }
  const own = rows.find(([city]) => city === id);
  const center = own && X(own[1]);
  const peers = rows.filter(([city]) => city !== id).sort((a, b) => a[1] - b[1]);
  const small = compact || rows.length > 60;
  const lanes = small ? [0, -4, 4, -8, 8] : [0, -5, 6, 11];
  const gap = Math.min(small ? 4 : 6, (Math.max(1, width - 32) * lanes.length) / rows.length);
  const slots = [];
  for (let x = 4; x <= width - 4; x += gap) {
    for (const y of lanes) {
      if (!own || Math.hypot(x - center, y) >= 11) slots.push([x, y]);
    }
  }
  const taken = peers.map(([, value]) => {
    const target = X(value);
    let best = 0;
    let shortest = Infinity;
    for (let i = 0; i < slots.length; i++) {
      const [x, y] = slots[i];
      if (x - target > shortest) break;
      const distance = Math.abs(x - target) + Math.abs(y) * 0.4;
      if (distance < shortest) {
        best = i;
        shortest = distance;
      }
    }
    return slots.splice(best, 1)[0] || [target, 0];
  });
  taken.sort((a, b) => a[0] - b[0]);
  const dots = peers.map(([city, value], i) => [city, value, ...taken[i]]);
  if (own) dots.push([id, own[1], center, 0]);
  return dots;
}

// The strip in words: the city, those near it, and both ends
function stripLabel(rows, id, format) {
  const ranked = rows.slice().sort((a, b) => b[1] - a[1]);
  const visible = new Set([
    id,
    ...nearbyCities(
      ranked.map(([city]) => city),
      id,
      9,
    ),
  ]);
  return ranked
    .filter(([city]) => visible.has(city))
    .map(([city, value]) => cityNames[city] + ' ' + format(value))
    .join(', ');
}

// SVG circles for every city but the page's own
function peerMarks(dots, id, baseline) {
  const dense = dots.length > 20;
  const radius = dots.length > 60 ? 2 : dense ? 3 : 3.5;
  return dots
    .filter((dot) => dot[0] !== id)
    .map(
      ([, , x, dy]) =>
        `<circle cx="${x.toFixed(1)}" cy="${baseline + dy}" r="${radius}" fill="var(--mute)" fill-opacity="${dense ? '.8' : '.6'}" stroke="var(--card)" stroke-width="${radius === 2 ? 0.6 : dense ? 1.2 : 1.5}"/>`,
    )
    .join('');
}

export function nearestDot(dots, x, y, baseline) {
  const distance = (dot) => (dot[2] - x) ** 2 + (baseline + dot[3] - y) ** 2;
  return dots.reduce((nearest, dot) => (distance(dot) < distance(nearest) ? dot : nearest));
}

const INSET = 8;
const LABEL_CHARACTER_WIDTH = 8.4;
const cities = dataset.order.map(([id]) => id);

export const compactStrip = { height: 40, baseline: 26, labelGap: 13 };
export const tallStrip = { height: 48, baseline: 28, labelGap: 14, swatch: true };

function stripScale(rows, width, range) {
  const values = rows.map(([, value]) => value);
  const high = Math.max(...values);
  const span = width - 2 * INSET;
  if (range === 'peers') {
    const low = Math.min(...values);
    return (value) => INSET + ((value - low) / (high - low || 1)) * span * 0.96 + span * 0.02;
  }
  if (range === 'positive') {
    return (value) => INSET + (value / Math.max(high, 1e-9)) * span;
  }
  const low = range === 'signed' ? Math.min(0, ...values) : 0;
  return (value) => INSET + ((value - low) / (high - low || 1)) * span;
}

function bindHover(svg, id, dots, measure, layout) {
  const { baseline, swatch } = layout;
  svg.onpointermove = (event) => {
    const { left, top } = svg.getBoundingClientRect();
    const [city, value, x, offset] = nearestDot(
      dots,
      event.clientX - left,
      event.clientY - top,
      baseline,
    );
    const color = city === id ? 'soc' : 'gov';
    const unit = typeof measure.unit === 'function' ? measure.unit(city) : measure.unit;
    const card = { label: cityNames[city], value: measure.format(value), unit };
    if (swatch) card.color = color;
    hover.show(card, left + x, event.clientY, svg, [[x, baseline + offset, color]]);
  };
  svg.onpointerleave = hover.hide;
}

export function drawStrip(svg, id, measure, layout, peers = cities) {
  const width = svg.clientWidth;
  if (!width) return;
  const { name, format, value, range } = measure;
  const { height, baseline, labelGap, labelClass = 'e', indent = ' ' } = layout;
  const rows = peers.map((city) => [city, value(city)]).filter(([, amount]) => amount != null);
  const own = rows.find(([city]) => city === id);
  if (!own) {
    svg.innerHTML = '';
    return;
  }
  const X = stripScale(rows, width, range);
  const dots = stripDots(rows, id, X, width);
  const label = format(own[1]);
  const half = (label.length * LABEL_CHARACTER_WIDTH) / 2;
  const x = X(own[1]);
  const center = Math.max(half, Math.min(width - half, x));
  const zero =
    range === 'signed' && rows.some(([, amount]) => amount < 0)
      ? `<line x1="${X(0)}" x2="${X(0)}" y1="${baseline - 8}" y2="${baseline + 8}" stroke="var(--mute)"/>`
      : '';
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-label', name + ': ' + stripLabel(rows, id, format));
  svg.innerHTML = `<line x1="${INSET}" x2="${width - INSET}" y1="${baseline}" y2="${baseline}" stroke="var(--line)" stroke-width="2"/>
${indent}${zero}${peerMarks(dots, id, baseline)}
${indent}<circle cx="${x.toFixed(1)}" cy="${baseline}" r="8" fill="var(--soc)" stroke="var(--card)" stroke-width="2.5"/>
${indent}<text class="${labelClass}" x="${center.toFixed(1)}" y="${baseline - labelGap}" text-anchor="middle">${label}</text>
${indent}<rect width="${width}" height="${height}" fill="transparent"/>`;
  bindHover(svg, id, dots, measure, layout);
  return rows.length;
}
