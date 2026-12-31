// New York's court animation and its playback controls.
import { byId } from '../lib/dom.js';
import { formatNumber } from '../lib/format.js';
import { facade } from './court-animation/facade.js';
import { routes } from './court-animation/routes.js';
import { bed, drawStream } from './court-animation/stream.js';

const CASES_PER_DOT = 250;
const DECIMAL_PERCENT_LIMIT = 9.95;
const STEADY_TIME = 60;
const MAX_FRAME_SECONDS = 0.05;
const MAX_PIXEL_RATIO = 2;
const FRONT_SIDE_PADDING = 40;
const FRONT_TOP_PADDING = 96;
const FRONT_BOTTOM_PADDING = 44;
const PHONE_WIDTH = 760;
const root = byId('cl');
const find = (selector) => root.querySelector(selector);
const canvas = find('canvas');
const context = canvas.getContext('2d');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const scheme = matchMedia('(prefers-color-scheme: dark)');

// The case totals and cached canvas layers belong to the current filter and layout.
let totals;
let heldSlots;
let scene;

// Playback time is in seconds. A paused or hidden court has no running clock.
let time = STEADY_TIME;
let playing = !motion.matches;
let visible = false;
let frame = 0;
let lastFrame = null;

function share(count, total) {
  const percent = total ? (100 * count) / total : 0;
  return (
    (percent < DECIMAL_PERCENT_LIMIT && percent > 0 ? percent.toFixed(1) : Math.round(percent)) +
    '%'
  );
}

function labels(info) {
  const counts = totals;
  const setShare = (group, count, base) => {
    find('.cl-' + group + ' b').textContent = share(count, base);
  };
  byId('clh').textContent = 'Released and rearrested' + info.charge + ', ' + info.year;
  find('.cl-key').textContent = '% of previous step';
  setShare('in', counts.arraigned, counts.arraigned);
  setShare('held', counts.held, counts.arraigned);
  setShare('other', counts.ended_or_no_decision, counts.arraigned);
  setShare('released', counts.released, counts.arraigned);
  setShare('out', counts.released - counts.rearrested, counts.released);
  find('.cl-out span').textContent = info.none;
  find('.cl-result h3').textContent = info.what + ' within 180 days';
  find('.cl-rate').textContent = share(counts.rearrested, counts.released);
  canvas.setAttribute(
    'aria-label',
    formatNumber(counts.arraigned) +
      ' cases go through one court. Of ' +
      formatNumber(counts.released) +
      ' released, ' +
      formatNumber(counts.rearrested) +
      ' were ' +
      info.what.toLowerCase() +
      ' within 180 days. Returning cases stop at the court.',
  );
}

function layer(pixelRatio, x, y, width, height, draw) {
  const tile = document.createElement('canvas');
  tile.width = Math.ceil(width * pixelRatio);
  tile.height = Math.ceil(height * pixelRatio);
  const pen = tile.getContext('2d');
  pen.scale(pixelRatio, pixelRatio);
  pen.translate(-x, -y);
  draw(pen);
  return () => context.drawImage(tile, x, y, tile.width / pixelRatio, tile.height / pixelRatio);
}

function compose(width, height, pixelRatio) {
  const phone = matchMedia(`(max-width:${PHONE_WIDTH}px)`).matches;
  const mode = getComputedStyle(document.documentElement).colorScheme;
  const dark = mode === 'dark' || (mode !== 'light' && scheme.matches);
  const mute = getComputedStyle(find('.cl-key')).color;
  const blue = getComputedStyle(find('.cl-rate')).color;
  const paths = routes(width, height, phone);
  const { track, radius, court } = paths;
  const background = layer(pixelRatio, 0, 0, width, height, (pen) => {
    bed(pen, mute, track.in, radius * 12);
    bed(pen, mute, track.held, radius * 6.7, 0.85);
    bed(pen, mute, track.other, radius * 4.4, 0.52);
    bed(pen, mute, track.released, radius * 10);
    bed(pen, mute, track.out, radius * 9, 0.64);
    facade(pen, court, phone, dark, false);
  });
  const front = layer(
    pixelRatio,
    Math.floor(court.x - court.width / 2 - FRONT_SIDE_PADDING),
    Math.max(0, Math.floor(court.y - court.height / 2 - FRONT_TOP_PADDING)),
    court.width + 2 * FRONT_SIDE_PADDING,
    court.height + FRONT_TOP_PADDING + FRONT_BOTTOM_PADDING,
    (pen) => facade(pen, court, phone, dark, true),
  );
  return { context, width, height, phone, mute, blue, background, front, ...paths };
}

function draw() {
  if (!scene) return;
  context.clearRect(0, 0, scene.width, scene.height);
  context.lineCap = 'round';
  scene.background();
  drawStream(scene, time, totals, heldSlots);
  scene.front();
}

function layout() {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height || !totals) {
    scene = null;
    sync();
    return;
  }
  const pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  scene = compose(width, height, pixelRatio);
  draw();
  sync();
}

function tick(now) {
  const elapsed =
    lastFrame === null ? 0 : Math.min(MAX_FRAME_SECONDS, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  time += elapsed;
  draw();
  frame = requestAnimationFrame(tick);
}

function sync() {
  cancelAnimationFrame(frame);
  lastFrame = null;
  const action = playing ? 'Pause' : 'Play';
  find('.cl-play').setAttribute('aria-label', action);
  find('.cl-play').title = action;
  if (scene && visible && playing && !document.hidden) frame = requestAnimationFrame(tick);
}

find('.cl-play').onclick = () => {
  playing = !playing;
  sync();
};
find('.cl-again').onclick = () => {
  time = 0;
  playing = true;
  draw();
  sync();
};

motion.addEventListener('change', () => {
  playing = !motion.matches;
  if (!playing) time = STEADY_TIME;
  draw();
  sync();
});
scheme.addEventListener('change', layout);
document.addEventListener('visibilitychange', sync);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  sync();
}).observe(root);
new ResizeObserver(layout).observe(canvas);
window.addEventListener('resize', layout);

function restart() {
  if (location.hash !== '#release') return;
  playing = !motion.matches;
  time = playing ? 0 : STEADY_TIME;
  draw();
  sync();
}

addEventListener('hashchange', restart);
new MutationObserver(layout).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme'],
});
root.show = (info, open, none) => {
  totals = {};
  for (const key of Object.keys(open)) totals[key] = open[key] + none[key];
  heldSlots = Math.round(totals.held / CASES_PER_DOT);
  labels(info);
  const firstLayout = !scene;
  time = STEADY_TIME; // Both streams should be visible in the still frame.
  layout();
  if (firstLayout) restart();
};
