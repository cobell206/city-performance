// The map view of a comparison: one measure as a tower for each city, in place of the two rankings.
import { cityNames, dataset } from '../cities.js';
import { byId } from '../lib/dom.js';
import { loadJson } from '../lib/data.js';
import { escapeHtml } from '../lib/format.js';
import { cityIds, chooseCity, chooseLayout, selectedCity } from './selection.js';
import { statistics, isRanked } from './statistics.js';
import { clearHighlight, highlight, update } from './interactions.js';
import { card as cityCard } from './navigation.js';
import { menu } from './rankings.js';
import { ARROW_TURNS, phoneLabel, ZOOM_STEP } from './map/controls.js';
import { missingLabel } from './values.js';
import { hover } from '../lib/ui.js';

const TALLEST = 7.5;
// Washington’s total is twice most others, so totals get a taller scale.
const TALLEST_TOTAL = 10;
const FLAT = 0.05;
const MOVE_TIME = 550;
const DRAG_START = 4;
const TOUCH_REACH = 22;
const MOUSE_REACH = 3;
const still = matchMedia('(prefers-reduced-motion:reduce)');
const dark = matchMedia('(prefers-color-scheme:dark)');

// The canvas, the camera and the towers outlive each redraw of the page.
let model;
let loading;
let shown = {};
let current;

// ---- What the towers show

// A change has towers up and down, whichever cities are shown.
const isSigned = (measure) => Boolean(measure.signed);

// Test scores sit in a narrow range, so their towers start below the lowest score.
function floor(measure) {
  if (!measure.margin || !statistics(measure).lowest) return 0;
  const lowest = measure.value(statistics(measure).lowest);
  return Math.floor((lowest - 10) / 10) * 10;
}

function towerBands(measure, id, start, scale) {
  const value = measure.value(id);
  if (value == null) return [[FLAT, 'flat']];
  const faded = isRanked(measure, id) ? '' : ' faded';
  if (measure.bands) return measure.bands(id).map(([color, part]) => [part * scale, color + faded]);
  let color = id === selectedCity ? 'soc' : 'edu';
  if (isSigned(measure)) color = value > 0 ? 'hea' : 'low';
  return [[Math.max(FLAT, (Math.abs(value) - start) * scale), color + faded]];
}

export function towersFor(measure) {
  const start = floor(measure);
  const highest = Math.max(...cityIds.map((id) => Math.abs(measure.value(id) ?? 0)));
  const tallest = measure.bands ? TALLEST_TOTAL : TALLEST;
  const scale = tallest / (highest - start || 1);
  return Object.fromEntries(cityIds.map((id) => [id, towerBands(measure, id, start, scale)]));
}

// ---- Markup

function legend(topic, measure) {
  const { ranked, unranked, all } = statistics(measure);
  const items = [];
  if (measure.bands)
    items.push(...dataset.groups.map(([, name, color]) => [name, `var(--${color})`]));
  else if (isSigned(measure)) items.push(['Up', 'var(--hea)'], ['Down', 'var(--low)']);
  if (unranked.length) items.push(['Faded: not ranked', '', 'faded']);
  if (ranked.length + unranked.length < all.length) items.push(['Flat: no data', '', 'flat']);
  const start = floor(measure);
  const note = start ? `<span>Towers start at ${measure.format(start)}</span>` : '';
  return `<div class="cm-key">${items
    .map(
      ([name, color, kind = '']) =>
        `<span><i class="${kind}"${color ? ` style="background:${color}"` : ''}></i>${escapeHtml(name)}</span>`,
    )
    .join('')}${note}</div>`;
}

const ICONS = {
  in: 'M12 5v14M5 12h14',
  out: 'M5 12h14',
  reset: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v4.4h4.4',
};
const control = (key, label) =>
  `<button type="button" data-do="${key}" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[key]}"/></svg></button>`;

export function mapCard(topic, measure) {
  return `<section class="card cx-main cm">
    <div class="cm-head"><h2 data-src="${measure.source}">${escapeHtml(measure.unit)}</h2>
      <select id="cx-0" aria-label="Shown on the map">${menu(topic, measure)}</select></div>
    <div class="cm-view" tabindex="0" role="group"
      aria-label="Map with a tower for each city, showing ${escapeHtml(measure.name)}. Arrow keys turn it, plus and minus zoom.">
      <p class="cm-wait">Loading the map</p>
      <div class="cm-tag" hidden></div>
      <div class="cm-tools">${control('in', 'Zoom in')}${control('out', 'Zoom out')}${control('reset', 'Reset the view')}</div>
    </div>
    ${legend(topic, measure)}</section>`;
}

// ---- Drawing

function colorReader(view) {
  const probe = view.appendChild(document.createElement('i'));
  const read = (value) => {
    probe.style.color = value;
    const { color } = getComputedStyle(probe);
    // Mixed colors come back as color(srgb r g b), which the 3D library can't read.
    const parts = color.match(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/);
    return parts ? `rgb(${parts.slice(1).map((part) => Math.round(part * 255))})` : color;
  };
  const mixed = new Map();
  return {
    read,
    tower(name) {
      if (!mixed.has(name)) mixed.set(name, read(`var(--cm-${name.replace(' ', '-')})`));
      return mixed.get(name);
    },
    done: () => probe.remove(),
  };
}

// Heights glide from what was last shown to the new measure.
function blend(from, to, progress) {
  const result = {};
  for (const id of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const before = from[id] || [];
    const after = to[id] || [];
    result[id] = Array.from({ length: Math.max(before.length, after.length) }, (_, band) => {
      const start = before[band]?.[0] ?? 0;
      const end = after[band]?.[0] ?? 0;
      return [start + (end - start) * progress, (after[band] ?? before[band])[1]];
    });
  }
  return result;
}

const ease = (time) => 1 - (1 - time) ** 3;
let frame = 0;
let motions = [];

function animate(step) {
  if (still.matches) {
    step(1);
    draw();
    return;
  }
  motions.push({ step, start: performance.now() });
  draw();
}

function draw() {
  frame ||= requestAnimationFrame(paint);
}

function paint(now) {
  frame = 0;
  if (!current || !model?.canvas.isConnected) {
    motions = [];
    return;
  }
  motions = motions.filter(({ step, start }) => {
    const time = Math.min(1, Math.max(0, now - start) / MOVE_TIME);
    step(ease(time));
    return time < 1;
  });
  model.render();
  placeTag();
  current.view.querySelector('[data-do="reset"]').disabled = !model.orbit.moved;
  if (motions.length) draw();
}

function placeTag() {
  const tag = current.view.querySelector('.cm-tag');
  const value = current.measure.value(selectedCity);
  const selected = model.locate(selectedCity);
  const { top } = selected;
  const { clientWidth: width, clientHeight: height } = model.canvas;
  tag.hidden = top[0] < 0 || top[0] > width || top[1] < 0 || top[1] > height;
  if (tag.hidden) return;
  const year =
    value != null && current.measure.useCityYear && current.measure.yearLabel?.(selectedCity);
  const text =
    value == null
      ? missingLabel(current.measure, selectedCity)
      : current.measure.format(value) + (year ? ' · ' + year : '');
  const markup = `${escapeHtml(cityNames[selectedCity])} <b>${text}</b>`;
  if (tag.dataset.text !== markup) tag.innerHTML = tag.dataset.text = markup;
  const tools = current.view.querySelector('.cm-tools');
  let position;
  if (width < 600 && tools.offsetTop >= height && model.orbit.zoom === 1) {
    position = phoneLabel(
      selected,
      cityIds.map(model.locate),
      width,
      height,
      tag.offsetWidth,
      tag.offsetHeight,
    );
  } else {
    const half = tag.offsetWidth / 2 + 6;
    const lift = width < 600 ? 34 / model.orbit.zoom : 0;
    const y = Math.max(tag.offsetHeight + 10, top[1] - lift);
    const right = y - 8 > tools.offsetTop ? tools.offsetLeft : width;
    const x = Math.max(half, Math.min(right - half, top[0]));
    position = { x, bottom: y - 8, under: false, stem: Math.max(0, top[1] - y), shift: top[0] - x };
  }
  const { x, bottom, under, stem, shift } = position;
  tag.classList.toggle('below', under);
  tag.style.setProperty('--stem', stem + 'px');
  tag.style.setProperty('--shift', shift + 'px');
  tag.style.transform = `translate(${x.toFixed(1)}px,${bottom.toFixed(1)}px) translate(-50%,-100%)`;
}

function paintTheme() {
  const reader = colorReader(current.view);
  model.paint({
    top: reader.read('var(--cm-top)'),
    stripe: reader.read('var(--cm-stripe)'),
    base: reader.read('var(--cm-base)'),
    plate: reader.read('var(--soc)'),
  });
  const colored = (towers) =>
    Object.fromEntries(
      Object.entries(towers).map(([id, bands]) => [
        id,
        bands.map(([height, name]) => [height, reader.tower(name)]),
      ]),
    );
  const target = colored(towersFor(current.measure));
  reader.done();
  return target;
}

function showTowers(moving) {
  const from = shown;
  const to = paintTheme();
  const city = selectedCity;
  const step = (progress) => {
    shown = blend(from, to, progress);
    model.build(shown, city);
  };
  if (moving) animate(step);
  else {
    step(1);
    draw();
  }
}

// ---- Picking, turning and zooming

// The closest tower under the pointer, or the one nearest to a finger.
function cityAt([x, y], reach) {
  const hit = model.pick(cityIds, x, y);
  if (hit) return hit;
  let best;
  for (const id of cityIds) {
    const { foot, top, halfWidth, distance } = model.locate(id);
    const length = foot[1] - top[1] || 1;
    const along = Math.min(1, Math.max(0, (foot[1] - y) / length));
    const centerX = foot[0] + (top[0] - foot[0]) * along;
    const centerY = foot[1] - length * along;
    const gap = Math.max(0, Math.hypot(x - centerX, y - centerY) - halfWidth);
    if (gap > reach) continue;
    const score = gap * 1000 + distance;
    if (!best || score < best.score) best = { id, score };
  }
  return best?.id;
}

function bindPointer(view, { topic, measure }) {
  const pointers = new Map();
  let dragged = false;
  // Only a press with the main button, or a touch, can choose a city.
  let chooses = false;
  const local = (event) => {
    const box = view.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const normal = ([x, y]) => [
    (x / view.clientWidth) * 2 - 1,
    1 - (y / model.canvas.clientHeight) * 2,
  ];
  const middle = () => {
    const points = [...pointers.values()];
    return [0, 1].map((axis) => points.reduce((sum, at) => sum + at[axis], 0) / points.length);
  };
  const spread = () => {
    const [first, second] = [...pointers.values()];
    return Math.hypot(first[0] - second[0], first[1] - second[1]);
  };

  view.onpointerdown = (event) => {
    if (event.target.closest('.cm-tools')) return;
    if (!pointers.size) {
      dragged = false;
      chooses = event.button === 0;
    }
    pointers.set(event.pointerId, local(event));
    // A release outside the map still reaches it.
    view.setPointerCapture(event.pointerId);
  };
  view.onpointermove = (event) => {
    const before = pointers.get(event.pointerId);
    const at = local(event);
    if (!before) {
      if (event.pointerType !== 'touch') inspect(event, at);
      return;
    }
    const moved = [at[0] - before[0], at[1] - before[1]];
    if (!dragged && pointers.size === 1 && Math.hypot(...moved) < DRAG_START) return;
    if (!dragged) {
      dragged = true;
      clearHighlight();
      view.classList.add('held');
    }
    if (pointers.size === 1) {
      pointers.set(event.pointerId, at);
      if (event.shiftKey || event.buttons === 2) model.orbit.pan(normal(before), normal(at));
      else model.orbit.turn(-moved[0] * 0.006, moved[1] * 0.005);
    } else {
      const from = middle();
      const width = spread();
      pointers.set(event.pointerId, at);
      const to = middle();
      model.orbit.pan(normal(from), normal(to));
      model.orbit.zoomBy(spread() / (width || 1), model.orbit.ground(...normal(to)));
    }
    draw();
  };
  const release = (event) => {
    if (!pointers.delete(event.pointerId) || pointers.size) return;
    view.classList.remove('held');
    if (dragged || !chooses || event.type !== 'pointerup') return;
    const at = local(event);
    if (at[0] < 0 || at[1] < 0 || at[0] > view.clientWidth || at[1] > model.canvas.clientHeight)
      return;
    const id = cityAt(at, event.pointerType === 'mouse' ? MOUSE_REACH : TOUCH_REACH);
    if (id && id !== selectedCity) update(() => chooseCity(id), '.cm-view');
  };
  view.onpointerup = view.onpointercancel = view.onlostpointercapture = release;
  view.onpointerleave = clearHighlight;
  view.oncontextmenu = (event) => event.preventDefault();
  // A trackpad pinch arrives as a wheel turn with Control held. Plain scrolling moves the page.
  view.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      hover.hide();
      const place = model.orbit.ground(...normal(local(event)));
      model.orbit.zoomBy(Math.exp(-event.deltaY * 0.01), place);
      draw();
    },
    { passive: false },
  );

  function inspect(event, at) {
    const id = event.target.closest('.cm-tools') ? null : cityAt(at, MOUSE_REACH);
    view.classList.toggle('over', Boolean(id));
    if (!id) {
      clearHighlight();
      return;
    }
    highlight(id);
    const { top, halfWidth } = model.locate(id);
    const box = view.getBoundingClientRect();
    const tower = new DOMRect(
      box.left + top[0] - halfWidth,
      box.top + top[1],
      halfWidth * 2,
      event.clientY - box.top - top[1],
    );
    const tag = view.querySelector('.cm-tag');
    hover.show(
      cityCard(topic, [measure], id),
      event.clientX,
      event.clientY,
      null,
      [],
      [tower],
      tag.getBoundingClientRect(),
    );
  }
}

function bindControls(view) {
  const zoom = (factor) => animate(model.orbit.zoomTo(factor, model.places[selectedCity]));
  const act = {
    in: () => zoom(ZOOM_STEP),
    out: () => zoom(1 / ZOOM_STEP),
    reset: () => animate(model.orbit.reset()),
  };
  view.querySelector('.cm-tools').onclick = (event) => {
    const button = event.target.closest('button');
    if (button) act[button.dataset.do]();
  };
  view.onkeydown = (event) => {
    if (event.target !== view || event.metaKey || event.ctrlKey || event.altKey) return;
    const turn = ARROW_TURNS[event.key];
    const action = { '+': act.in, '=': act.in, '-': act.out, 0: act.reset }[event.key];
    if (!turn && !action) return;
    event.preventDefault();
    if (action) action();
    else {
      model.orbit.turn(...turn);
      draw();
    }
  };
}

// ---- Mounting

async function load() {
  const [{ createScene }, map] = await Promise.all([import('./map/scene.js'), loadJson('map')]);
  const scene = createScene(map);
  if (!scene) throw new Error('3D is not available');
  return Object.assign(scene, { places: map.cities });
}

const resize = new ResizeObserver(() => {
  if (!model || !current?.view.clientWidth) return;
  model.resize(model.canvas.clientWidth, model.canvas.clientHeight);
  draw();
});

function repaint() {
  if (model && current?.view.isConnected) showTowers(false);
}
dark.addEventListener('change', repaint);
new MutationObserver(repaint).observe(document.documentElement, {
  attributeFilter: ['data-theme'],
});

export async function mountMap(root, topic, measure) {
  const view = root.querySelector('.cm-view');
  current = { view, topic, measure };
  loading ||= load();
  try {
    model = await loading;
  } catch (error) {
    loading = null;
    console.info(error.message);
    // The rankings take over. The Map button stays on, so a click tries again.
    if (current.view === view && view.isConnected) update(() => chooseLayout('list'));
    return;
  }
  // The visitor may have moved on while the map was loading.
  if (!view.isConnected || byId('ct').hidden || current.view !== view) return;
  view.querySelector('.cm-wait').remove();
  view.prepend(model.canvas);
  model.resize(model.canvas.clientWidth, model.canvas.clientHeight);
  resize.disconnect();
  resize.observe(view);
  bindPointer(view, current);
  bindControls(view);
  showTowers(true);
}
