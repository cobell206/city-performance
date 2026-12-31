// SVG traces, ribbons and markers for New York's charts.
import { chartMotion } from '../ui.js';

const FLOW_MS = 980;
const AREA_MS = 930;
const RATE_MS = 530;
const RATE_LEFT = 30;
const RATE_RIGHT = 38;
const RATE_STAGGER = 60;
const DOT_PADDING = 8;
const INFLATION_COORDINATES = 20;
const PEAK_RADIUS = 4;
const PEAK_MS = 150;
const SALARY_MS = 470;
const SALARY_FADE_MS = 320;
const MAX_SALARY_DELAY = 185;
const PRICE_STAGGER = 45;
const INFLATION_MS = 450;
const PRICE_MS = 510;
const PRICE_DELAY = 100;
const ARREST_MS = 700;
const SHELTER_FLOW_MS = 800;
const sweep = (time) => time * (1.45 - 0.45 * time);
const coordinate = /-?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi;
// Clips share one document-wide sequence across cards and redraws.
let clipId = 0;

export function trace(
  { track, entering, undo, save },
  key,
  svg,
  marks,
  left,
  right,
  delay,
  duration,
) {
  // A shared clip keeps adjacent marks continuous without moving their hit areas.
  let rect;
  if (
    !track(
      key,
      [1],
      entering ? [0] : null,
      ([progress]) => rect.setAttribute('width', (right - left) * progress),
      delay,
      duration,
      sweep,
    )
  )
    return;
  const make = (tag) => document.createElementNS(svg.namespaceURI, tag);
  const clip = make('clipPath');
  clip.id = 'motion-clip-' + ++clipId;
  rect = make('rect');
  rect.setAttribute('x', left);
  rect.setAttribute('height', svg.getAttribute('viewBox').split(' ')[3]);
  clip.append(rect);
  svg.append(clip);
  undo.push(() => clip.remove());
  for (const element of marks) {
    save(element, 'clip-path');
    element.setAttribute('clip-path', 'url(#' + clip.id + ')');
  }
}

function attribute({ track, save }, key, element, name, start, delay, duration) {
  const value = +element.getAttribute(name);
  const changed = track(
    key,
    [value],
    start == null ? null : [start],
    ([current]) => {
      element.setAttribute(name, current);
    },
    delay,
    duration,
  );
  if (changed) save(element, name);
}

function paintPath(element, template, values) {
  let i = 0;
  element.setAttribute(
    'd',
    template.replace(coordinate, () => values[i++]),
  );
}

function animatePath({ track, save }, key, element, start) {
  const template = element.getAttribute('d');
  const target = template.match(coordinate).map(Number);
  if (!element.hasAttribute('stroke-dasharray')) {
    const changed = track(key, target, start, (values) => paintPath(element, template, values));
    if (changed) save(element, 'd');
    return;
  }
  // Pad the inflation line at its first point to match longer date ranges.
  while (target.length < INFLATION_COORDINATES) target.unshift(target[0], target[1]);
  const changed = track(key, target, null, (values) => {
    let line = 'M' + values[0] + ',' + values[1];
    for (let i = 2; i < values.length; i += 2) line += 'L' + values[i] + ',' + values[i + 1];
    element.setAttribute('d', line);
  });
  if (changed) save(element, 'd');
}

// New and departing bands collapse at the seam between the two levels.
function seam(values, bottom) {
  const [x, y, firstControl, , secondControl, endY, endX] = values;
  const offset = bottom ? values[8] : 0;
  const start = y + offset;
  const end = endY + offset;
  return [
    x,
    start,
    firstControl,
    start,
    secondControl,
    end,
    endX,
    end,
    0,
    secondControl,
    end,
    firstControl,
    start,
    x,
    start,
  ];
}

const pairedKey = (key) => key.slice(0, -1) + (key.endsWith('+') ? '=' : '+');

function disappearing({ previous, samples, undo, track }, ribbons) {
  if (!previous) return;
  for (const key of previous.keys()) {
    if (!key.startsWith('link:') || ribbons.has(key)) continue;
    const mate = ribbons.get(pairedKey(key));
    if (!mate) continue;
    const ghost = mate.cloneNode(false);
    const template = mate.getAttribute('d');
    const target = seam(template.match(coordinate).map(Number), key.endsWith('+'));
    const alpha = previous.get('alpha' + key) ?? [0.26];
    samples.set('alpha' + key, alpha);
    ghost.setAttribute('fill-opacity', alpha[0]);
    mate.before(ghost);
    undo.push(() => ghost.remove());
    track(key, target, null, (values) => paintPath(ghost, template, values));
  }
}

function sankey(context, svg) {
  const { all, trace, previous, entering, track, save, numbers } = context;
  const paths = all('path', svg);
  const nodes = all('.nd', svg);
  const start = +nodes[0].firstElementChild.getAttribute('x');
  const end = nodes.at(-1).firstElementChild;
  trace(
    'flow',
    svg,
    [...paths, ...nodes.map((group) => group.firstElementChild)],
    start,
    +end.getAttribute('x') + +end.getAttribute('width'),
    0,
    FLOW_MS,
  );
  const ribbons = new Map();
  for (const element of paths) {
    const key =
      'link:' + element.dataset.i + (element.getAttribute('fill-opacity') === '.92' ? '+' : '=');
    ribbons.set(key, element);
  }
  for (const [key, element] of ribbons) {
    const neighbor = previous?.get(pairedKey(key));
    const values = neighbor || element.getAttribute('d').match(coordinate).map(Number);
    animatePath(
      context,
      key,
      element,
      entering ? null : seam(values, neighbor && key.endsWith('+')),
    );
    const alpha = +element.getAttribute('fill-opacity');
    if (
      track('alpha' + key, [alpha], null, ([opacity]) =>
        element.setAttribute('fill-opacity', opacity),
      )
    )
      save(element, 'fill-opacity');
  }
  disappearing(context, ribbons);
  for (const group of nodes) {
    const key = 'node' + group.dataset.i;
    all('rect,text', group).forEach((element, i) => {
      for (const prop of ['x', 'y', 'height'])
        if (element.hasAttribute(prop)) attribute(context, key + i + prop, element, prop);
    });
    numbers(key, group.querySelector('.v,.big'));
  }
}

function shelter({ all, trace, track, save, entering }, svg) {
  const peak = svg.querySelector('circle');
  const label = peak.nextElementSibling;
  const x = +peak.getAttribute('cx');
  const left = +svg.lastElementChild.getAttribute('x');
  const width = +svg.lastElementChild.getAttribute('width');
  trace('area', svg, all('path', svg), left, left + width, 0, AREA_MS);
  const hit = (AREA_MS * (1.45 - Math.sqrt(1.45 ** 2 - (1.8 * (x - left)) / width))) / 0.9;
  if (
    track(
      'peak',
      [1],
      entering ? [0] : null,
      ([progress]) => {
        peak.style.opacity = progress;
        label.style.opacity = progress;
        label.style.transform = 'translateY(' + (1 - progress) * 4 + 'px)';
        peak.setAttribute('r', PEAK_RADIUS * progress);
      },
      hit,
      PEAK_MS,
    )
  ) {
    save(peak);
    save(peak, 'r');
    save(label);
  }
}

function salaries(context, svg) {
  const { all, save, entering } = context;
  const y = chartMotion.medians.get(svg);
  if (!Number.isFinite(y)) return;
  if (entering) {
    save(svg, 'class');
    svg.classList.add('settling');
  }
  for (const dot of all('circle', svg)) {
    const key = 'salary' + dot.dataset.o;
    const distance = Math.abs(+dot.getAttribute('cy') - y);
    attribute(context, key, dot, 'cy', y, Math.min(MAX_SALARY_DELAY, distance * 0.65), SALARY_MS);
    attribute(context, key + 'a', dot, 'fill-opacity', 0.05, 0, SALARY_FADE_MS);
  }
}

function lineHeight(points, x, clampToLine) {
  if (clampToLine && points.length <= 2) return points[1];
  let k = 2;
  while (k < points.length - 2 && points[k] < x) k += 2;
  let fraction = (x - points[k - 2]) / (points[k] - points[k - 2]);
  if (clampToLine) {
    if (points[k] === points[k - 2]) fraction = 0;
    else fraction = Math.max(0, Math.min(1, fraction));
  }
  return points[k - 1] + fraction * (points[k + 1] - points[k - 1]);
}

// A marker follows the live line even during a second filter change.
function follow({ track, samples, save }, key, dot, line, clampToLine) {
  const target = [+dot.getAttribute('cx'), +dot.getAttribute('cy')];
  const changed = track(key, target, null, ([x]) => {
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', lineHeight(samples.get(line), x, clampToLine));
  });
  if (!changed) return;
  save(dot, 'cx');
  save(dot, 'cy');
}

function prices(context, svg, i) {
  const { all, trace, previous, undo } = context;
  const key = 'service' + svg.dataset.u;
  const [area, dashed, line] = all('path', svg);
  const points = [...svg.children].filter((element) => element.tagName === 'circle');
  const width = +svg.lastElementChild.getAttribute('width');
  trace(key + 'cpi', svg, [dashed], 0, width, i * PRICE_STAGGER, INFLATION_MS);
  trace(
    key + 'price',
    svg,
    [area, line, ...points],
    0,
    width,
    PRICE_DELAY + i * PRICE_STAGGER,
    PRICE_MS,
  );
  animatePath(context, key + 'fill', area);
  animatePath(context, key + 'base', dashed);
  animatePath(context, key + 'line', line);
  // A one-year selection has just one endpoint. Keep both samples so
  // narrowing or widening the interval moves both markers continuously.
  if (points.length === 1 && previous?.has(key + '1')) {
    const copy = points[0].cloneNode(false);
    points[0].after(copy);
    points.push(copy);
    undo.push(() => copy.remove());
  }
  for (let k = 0; k < 2; k++) follow(context, key + k, points[k] || points[0], key + 'line', true);
}

function rates(context, svg) {
  const { all, trace, previous, samples, numbers } = context;
  // A new scale redraws in place: moving points against a changed axis would show false rates.
  const oldAxisTop = previous?.get('axisTop')?.[0];
  samples.set('axisTop', [+svg.dataset.top]);
  if (oldAxisTop !== undefined && oldAxisTop !== +svg.dataset.top) return;
  const guide = svg.querySelector('[stroke-dasharray]');
  const dots = all('circle', svg);
  const [withoutCases, withCases] = all('path', svg);
  const end = +svg.lastElementChild.getAttribute('width') - RATE_RIGHT;
  trace('noOpen', svg, [withoutCases, dots[0]], RATE_LEFT, end, 0, RATE_MS);
  trace('open', svg, [withCases, dots[1]], RATE_LEFT, end, RATE_STAGGER, RATE_MS);
  for (const property of ['x1', 'x2']) attribute(context, property, guide, property);
  [withoutCases, withCases].forEach((line, i) => {
    animatePath(context, 'line' + i, line);
    const label = dots[i].nextElementSibling;
    attribute(context, 'end' + i, label, 'y');
    numbers('rate' + i, label);
    follow(context, 'point' + i, dots[i], 'line' + i, false);
  });
}

function sweepChart({ all, trace }, svg, key, duration, includeDots) {
  const hit = svg.lastElementChild;
  const left = +hit.getAttribute('x');
  const marks = all('path', svg);
  if (includeDots) marks.push(...all('circle', svg));
  const right = left + +hit.getAttribute('width') + (includeDots ? DOT_PADDING : 0);
  trace(key, svg, marks, left, right, 0, duration);
}

export function charts(context) {
  const { card, all } = context;
  const svg = card.querySelector('#flow,#hc,#hd,#hf,#xa,#dots,#rl');
  if (svg?.hasAttribute('viewBox')) {
    switch (svg.id) {
      case 'flow':
        sankey(context, svg);
        break;
      case 'hc':
        shelter(context, svg);
        break;
      case 'hd':
        sweepChart(context, svg, 'area', AREA_MS, false);
        break;
      case 'hf':
        sweepChart(context, svg, 'inout', SHELTER_FLOW_MS, true);
        break;
      case 'xa':
        sweepChart(context, svg, 'arrests', ARREST_MS, true);
        break;
      case 'dots':
        salaries(context, svg);
        break;
      case 'rl':
        rates(context, svg);
        break;
    }
  }
  all('svg[data-u][viewBox]').forEach((chart, i) => prices(context, chart, i));
}
