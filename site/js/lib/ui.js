// Chart hover cards, list pagination and segmented controls.
import { byId } from './dom.js';
import { EDGE, fitCard } from './layout.js';

const CROSSHAIR_GAP = 14;
const CHART_GAP = 6;
const POINTER_GAP = 18;
const POINTER_ABOVE = 14;
const POINTER_BELOW = 20;
const CHART_INSET = 4;
const CLIP_PENALTY = 200;
const DOT_RADIUS = 4.5;
const tip = byId('tip');

// The chart holding the current hover marks.
let markedChart = null;

function mark(chart, dots = []) {
  markedChart?.querySelector('.hp')?.remove();
  markedChart = chart;
  if (!chart || !dots.length) return;

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('class', 'hp');
  group.setAttribute('pointer-events', 'none');
  group.innerHTML = dots
    .map(
      ([x, y, color]) =>
        `<circle cx="${x}" cy="${y}" r="${DOT_RADIUS}" fill="var(--${color})"
      stroke="var(--card)" stroke-width="2"/>`,
    )
    .join('');
  chart.insertBefore(group, chart.lastElementChild);
}

function heading({ label, color, tone, value, unit }) {
  const swatch = color ? `<i style="background:var(--${color})"></i>` : '';
  const title = label ? `<h4>${swatch}${label}</h4>` : '';
  const style = tone ? ` style="color:color-mix(in srgb,var(--${tone}) 86%,var(--ink))"` : '';
  const suffix = unit ? `<small>${unit}</small>` : '';
  return title + `<strong${style}>${value}${suffix}</strong>`;
}

function history(bars, color) {
  if (!bars) return '';
  const maximum = Math.max(...bars.v, 1e-9);
  const columns = bars.v.map((value, k) => {
    const height = (Math.max(0, value) / maximum) * 100;
    const selected = bars.on.includes(k) ? 'on' : '';
    return `<i class="${selected}" style="height:${height}%;background:var(--${color})"></i>`;
  });
  return (
    `<div class="hb">${columns.join('')}</div>` +
    `<div class="hy"><span>${bars.a}</span><span>${bars.b}</span></div>`
  );
}

function rowMark(color) {
  if (color === 'dash') return '<i class="d"></i>';
  return `<i style="${color ? `background:var(--${color})` : ''}"></i>`;
}

function details(rows) {
  if (!rows?.length) return '';
  const plain = rows.every(([color]) => !color);
  const extraColumn = rows.some((row) => row[3]);
  const columns = (plain ? '' : 'auto ') + 'minmax(0,1fr) auto' + (extraColumn ? ' auto' : '');
  const entries = rows.map(([color, label, value, more]) => {
    const span = extraColumn && !more ? ' style="grid-column:span 2"' : '';
    const extra = more ? `<dd class="m">${more}</dd>` : '';
    return (plain ? '' : rowMark(color)) + `<dt>${label}</dt><dd${span}>${value}</dd>${extra}`;
  });
  return `<dl style="grid-template-columns:${columns}">${entries.join('')}</dl>`;
}

function chartPosition(chart, x, width, height) {
  const bounds = chart.getBoundingClientRect();
  const right = x + CROSSHAIR_GAP + width <= innerWidth - EDGE;
  const left = x - CROSSHAIR_GAP - width >= EDGE;
  if ((right || left) && bounds.height >= height) {
    const useLeft = left && (x > bounds.left + bounds.width / 2 || !right);
    return [
      useLeft ? x - CROSSHAIR_GAP - width : x + CROSSHAIR_GAP,
      fitCard(bounds.top + CHART_INSET, innerHeight - height),
    ];
  }
  const above = bounds.top - height - CHART_GAP;
  return [
    fitCard(x - width / 2, innerWidth - width),
    above >= EDGE ? above : fitCard(bounds.bottom + CHART_GAP, innerHeight - height),
  ];
}

function overlap(left, top, width, height, bounds) {
  const across = Math.max(0, Math.min(left + width, bounds.right) - Math.max(left, bounds.left));
  const down = Math.max(0, Math.min(top + height, bounds.bottom) - Math.max(top, bounds.top));
  return across * down;
}

function pointerPosition(x, y, width, height, avoid, label) {
  const right = x + POINTER_GAP;
  const left = x - POINTER_GAP - width;
  const above = y - height - POINTER_ABOVE;
  const below = y + POINTER_BELOW;
  let best = Infinity;
  let position;
  const corners = [
    [right, above],
    [right, below],
    [left, above],
    [left, below],
  ];
  if (label?.width) {
    // Let the card clear the selected map label even at the edge of the window.
    for (const side of [right, left]) {
      corners.push(
        [side, Math.min(above, label.top - height - EDGE)],
        [side, Math.max(below, label.bottom + EDGE)],
      );
    }
  }
  // Favor the corner that covers the least text, keeping the first choice on ties.
  for (const [targetLeft, targetTop] of corners) {
    const fittedLeft = fitCard(targetLeft, innerWidth - width);
    const fittedTop = fitCard(targetTop, innerHeight - height);
    const shift = Math.abs(fittedLeft - targetLeft) + Math.abs(fittedTop - targetTop);
    const covered = avoid.reduce(
      (area, bounds) => area + overlap(fittedLeft, fittedTop, width, height, bounds),
      0,
    );
    const coversLabel = label && overlap(fittedLeft, fittedTop, width, height, label);
    const cost = shift * CLIP_PENALTY + covered + (coversLabel ? 1e6 : 0);
    if (cost < best - 1) {
      best = cost;
      position = [fittedLeft, fittedTop];
    }
  }
  return position;
}

export const hover = {
  show(content, x, y, chart, dots, avoid = [], label) {
    if (document.documentElement.hasAttribute('data-srcon')) return;
    tip.innerHTML = heading(content) + history(content.bars, content.color) + details(content.rows);
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const [left, top] = chart
      ? chartPosition(chart, x, width, height)
      : pointerPosition(x, y, width, height, avoid, label);
    tip.classList.toggle('jump', !tip.classList.contains('on'));
    tip.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    tip.classList.add('on');
    mark(chart, dots);
  },
  hide() {
    tip.classList.remove('on');
    mark(null);
  },
};

function pageButton(direction, label, path, enabled) {
  const arrow = `<svg width="10" height="16" viewBox="0 0 10 16" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
    aria-hidden="true"><path d="${path}"/></svg>`;
  return `<button type="button" class="pb" data-d="${direction}" aria-label="${label}"${enabled ? '' : ' disabled'}>${arrow}</button>`;
}

export function pager(element, count, page, go, size = 10) {
  element.hidden = count <= size;
  const first = page * size;
  const last = Math.min(count, first + size);
  const status = `${(first + 1).toLocaleString('en-US')} to ${last.toLocaleString('en-US')} of ${count.toLocaleString('en-US')}`;
  element.innerHTML =
    `<span role="status">${status}</span>` +
    pageButton(-1, 'Previous page', 'M8 2 2 8l6 6', page) +
    pageButton(1, 'Next page', 'm2 2 6 6-6 6', first + size < count);

  element.onclick = (event) => {
    const button = event.target.closest('[data-d]');
    if (!button || button.disabled) return;
    const direction = button.dataset.d;
    go(page + Number(direction));
    // The page change can replace the entire list and its controls.
    const controls = byId(element.id);
    const next =
      controls?.querySelector(`[data-d="${direction}"]:not(:disabled)`) ||
      controls?.querySelector('[data-d]:not(:disabled)');
    next?.focus({ preventScroll: true });
  };
}

export function segmentedButtons(names, selected) {
  const buttons = names.map(
    ([key, name]) =>
      `<button type="button" data-part="${key}" aria-pressed="${key === selected}">${name}</button>`,
  );
  return `<div class="seg" role="group" aria-label="What to show">${buttons.join('')}</div>`;
}

// Renderers write the final chart even when motion is disabled.
export const chartMotion = {
  change: (id, render) => render(),
  ready: () => {},
  open: () => chartMotion.layouts.forEach((measure) => measure()),
  layouts: [],
  medians: new WeakMap(),
};
