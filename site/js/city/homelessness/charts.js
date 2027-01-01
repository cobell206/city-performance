// Shared axes, mayor labels and pointer guides for the yearly charts.
import { mayorLines } from '../../lib/mayors.js';
import { hover } from '../../lib/ui.js';

const GRID_MARGIN = 8;
const YEAR_MARGIN = 5;
const END_RADIUS = 4.5;
const LINE_WIDTH = 2.5;
export const LABEL_GAP = 18;

export function mayorMarks(id, first, last, X, minimum, bottom, width, size, at, showNames = true) {
  // The names determine how much space to reserve above the plot.
  const { rows } = mayorLines(id, first, last, X, 200, bottom, width, size, at);
  const top = Math.max(minimum, rows ? rows * (size + 3) + 8 : 0);
  const { svg } = mayorLines(id, first, last, X, top, bottom, width, size, at);
  return { top, svg: showNames ? svg : svg.replace(/<text class="myn"[^>]*>.*?<\/text>/g, '') };
}

export function axisMarkup({
  left,
  right,
  bottom,
  first,
  last,
  X,
  Y,
  step,
  maximum,
  interval,
  format,
  fromEnd,
}) {
  let markup = '';
  const limit = fromEnd ? maximum + 1e-9 : maximum;
  for (let value = 0; value <= limit; value += step) {
    const y = Y(value);
    markup += `<line class="ch-g" x1="${left}" x2="${right}" y1="${y}" y2="${y}"/>
 <text x="${left - GRID_MARGIN}" y="${y + 5}" text-anchor="end">${format(value)}</text>`;
  }
  for (let year = first; year <= last; year++) {
    const distance = fromEnd ? last - year : year - first;
    if (distance % interval) continue;
    markup += `<text x="${X(year)}" y="${bottom - YEAR_MARGIN}" text-anchor="middle">${year}</text>`;
  }
  return markup;
}

export function guide(width, height, top, bottom, attribute = 'class="ch-hl"') {
  return `<line ${attribute} y1="${top}" y2="${bottom}" stroke="var(--mute)" stroke-dasharray="3 3" visibility="hidden"/>
 <rect width="${width}" height="${height}" fill="transparent"/>`;
}

export function moveGuide(svg, selector, x) {
  const line = svg.querySelector(selector);
  line.setAttribute('x1', x);
  line.setAttribute('x2', x);
  line.setAttribute('visibility', 'visible');
}

export function hideGuide(svg, selector = '.ch-hl') {
  svg.onpointerleave = () => {
    hover.hide();
    svg.querySelector(selector)?.setAttribute('visibility', 'hidden');
  };
}

export function separateLabels(ends, gap = LABEL_GAP) {
  ends.sort((left, right) => left.y - right.y);
  ends.forEach((end, i) => {
    if (i) end.y = Math.max(end.y, ends[i - 1].y + gap);
  });
}

export function endLabel(end, x, label) {
  const { color } = end;
  return `<circle cx="${end.x}" cy="${end.dotY}" r="${END_RADIUS}" fill="${color}" stroke="var(--card)" stroke-width="2"/>
 <text class="ch-e" x="${x}" y="${end.y + 5}" style="fill:color-mix(in srgb,${color} 86%,var(--ink))">${label}</text>`;
}

export function linePaths(values, X, Y, color, extra = '', cut, isolated) {
  const points = [];
  values.forEach((value, k) => {
    if (value != null)
      points.push({ index: k, point: `${X(k).toFixed(1)},${Y(value).toFixed(1)}` });
  });
  let solid = '';
  let dashed = '';
  points.forEach(({ index, point }, i) => {
    const before = points[i - 1];
    const after = points[i + 1];
    const previous =
      before &&
      before.index !== isolated &&
      index !== isolated &&
      !(before.index < cut && index >= cut);
    const next =
      after &&
      after.index !== isolated &&
      index !== isolated &&
      !(index < cut && after.index >= cut);
    if (previous) {
      const segment = `M${before.point}L${point}`;
      if (index - before.index === 1) solid += segment;
      else dashed += segment;
    }
    if ((!previous || index - before.index > 1) && (!next || after.index - index > 1))
      solid += `M${point}${extra ? 'h.6' : 'h0'}`;
  });
  return `<path d="${dashed}" fill="none" stroke="${color}" stroke-width="1.5"
 stroke-dasharray="4 4" opacity=".8" stroke-linecap="round" ${extra}/>
 <path d="${solid}" fill="none" stroke="${color}" stroke-width="${extra ? 2 : LINE_WIDTH}"
 stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
}
