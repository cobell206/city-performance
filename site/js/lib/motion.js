// Chart entrances and transitions between successive renders.
import { byId } from './dom.js';
import { chartMotion, hover } from './ui.js';
import { plan } from './motion/plan.js';

const ENTRANCE_MARGIN = 64;
const MAX_FRAME_MS = 50;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Active cards retain their current values across redraws. Weak references let replaced cards go.
const active = new Map();
const seenCards = new WeakSet();
const seenServices = new Set();
let frame = 0;
let testTime = null;
let printing = false;
let nonprofitsReady = false;
const observer = new IntersectionObserver(onIntersection, { threshold: [0, 0.12] });

function current() {
  const view = document.querySelector('main > .grid:not([hidden])');
  if (view?.id === 'np' && !nonprofitsReady) return null;
  return view;
}

const cards = (root) => [...root.querySelectorAll('.card:not(#cl):not(.foot)')];
// Service sections are replaced wholesale when the date range changes.
const identity = (card) =>
  card.matches('.gp') ? 'service' + card.querySelector('svg').dataset.u : card;
function seenSet(key) {
  return typeof key === 'string' ? seenServices : seenCards;
}
const visible = (card) => {
  const bounds = card.getBoundingClientRect();
  return bounds.width > 0 && bounds.height > 0 && bounds.top < innerHeight && bounds.bottom > 0;
};

const disabled = () => reduced.matches || document.hidden || printing;

function settle(card) {
  const job = active.get(card);
  if (!job) return;
  active.delete(card);
  job.restore();
  if (!active.size && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

function clear() {
  for (const card of active.keys()) settle(card);
}

function tick(now) {
  frame = 0;
  if (disabled()) {
    clear();
    return;
  }
  for (const [card, job] of active) {
    if (job.held) continue;
    job.ms += Math.min(MAX_FRAME_MS, Math.max(0, now - job.last));
    job.last = now;
    if (job.ms >= job.duration) {
      settle(card);
      continue;
    }
    try {
      job.paint(job.ms);
    } catch (error) {
      settle(card);
      console.warn('Chart animation skipped', error);
    }
  }
  if ([...active.values()].some((job) => !job.held)) frame = requestAnimationFrame(tick);
}

function start(card, from, at = null) {
  if (document.hidden || printing) return; // Keep the entrance for when the page is visible.
  remember(card);
  if (disabled() || at === Infinity) return;
  try {
    const job = plan(card, from);
    if (job.duration <= (at ?? 0)) {
      job.restore();
      return;
    }
    active.set(card, job);
    job.ms = at ?? 0;
    job.held = at !== null;
    job.last = performance.now();
    job.paint(job.ms);
    if (!job.held && !frame) frame = requestAnimationFrame(tick);
  } catch (error) {
    settle(card);
    console.warn('Static chart shown', error);
  }
}

function remember(card) {
  const key = identity(card);
  seenSet(key).add(key);
}

function enter(card) {
  const key = identity(card);
  if (seenSet(key).has(key)) return;
  const bounds = card.getBoundingClientRect();
  if (
    bounds.height > 0 &&
    bounds.top < innerHeight - ENTRANCE_MARGIN &&
    bounds.bottom > ENTRANCE_MARGIN
  )
    start(card);
}

function onIntersection(entries) {
  for (const { target: card, isIntersecting } of entries) {
    if (isIntersecting) enter(card);
    else if (!active.get(card)?.held) settle(card);
  }
}

function watch() {
  observer.disconnect();
  const view = current();
  if (!view) return;
  const list = cards(view);
  for (const card of list) observer.observe(card);
  const onscreen = list.filter(visible);
  for (const card of onscreen) enter(card);
}

const subject = (card) =>
  (card.dataset.subject ?? '') + (card.querySelector('[data-subject]')?.dataset.subject ?? '');

function snapshot(view) {
  const before = new Map();
  for (const card of cards(view).filter(visible)) {
    try {
      before.set(identity(card), active.get(card)?.samples || plan(card, null, true).samples);
    } catch (error) {
      console.warn('Chart snapshot skipped', error);
    }
  }
  return before;
}

function change(id, render) {
  const view = byId(id);
  if (view.hidden || disabled()) {
    clear();
    render();
    return;
  }
  const subjects = new Map(cards(view).map((card) => [card, subject(card)]));
  hover.hide();
  testTime = null;
  const before = snapshot(view);
  clear();
  render();
  const list = cards(view).filter(visible);
  // A change of subject makes the old values incomparable.
  for (const card of list) {
    if ((subjects.get(card) ?? subject(card)) === subject(card))
      start(card, before.get(identity(card)));
    else remember(card);
  }
  if (id === 'cp' || id === 'hm') watch();
}

function layout() {
  clear();
  for (const measure of chartMotion.layouts) measure();
  if (testTime !== null) show(testTime);
  else watch();
}

function show(at) {
  clear();
  testTime = at;
  const view = current();
  if (!view) return;
  for (const card of cards(view)) start(card, null, at);
}

function open() {
  testTime = null;
  chartMotion.stop?.();
  layout();
}

Object.assign(chartMotion, {
  change,
  layout,
  open,
  ready() {
    nonprofitsReady = true;
    if (current()?.id === 'np') layout();
  },
});

window.motionTest = {
  finish() {
    chartMotion.stop?.();
    show(Infinity);
  },
  seek(ms) {
    chartMotion.stop?.();
    show(Math.max(0, Number(ms) || 0));
  },
};

addEventListener('beforeprint', () => {
  printing = true;
  clear();
  chartMotion.stop?.();
});
addEventListener('afterprint', () => {
  printing = false;
  testTime = null;
});
reduced.addEventListener('change', () => {
  clear();
  testTime = null;
  watch();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clear();
    chartMotion.stop?.();
  } else watch();
});
