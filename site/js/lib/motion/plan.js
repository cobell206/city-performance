// One card's interpolated values and the changes needed to restore its exact markup.
import { bars } from './bars.js';
import { numbers, values } from './numbers.js';
import { charts, trace } from './charts.js';

const CHANGE_MS = 420;
const BAR_MS = 465;
const COLUMN_MS = 485;
const TRACE_MS = 700;
const BAR_STAGGER = 14;
const MAX_BAR_DELAY = 14 * BAR_STAGGER;
const COLUMN_STAGGER = 18;
const TRACE_STAGGER = 30;
const MAX_TRACE_DELAY = 8 * TRACE_STAGGER;
const ease = (time) => 1 - (1 - time) ** 3;

function bar({ track, save, entering }, key, element, delay = 0, start = 0) {
  const width = parseFloat(element.style.width);
  if (!Number.isFinite(width)) return;
  const changed = track(
    key,
    [width],
    [start],
    ([value]) => {
      element.style.width = value + '%';
    },
    delay,
    entering ? BAR_MS : CHANGE_MS,
  );
  if (changed) save(element);
}

function createPlan(card, previous, reading) {
  const entering = !previous && !reading;
  const samples = new Map();
  const tracks = [];
  const undo = [];
  const all = (selector, root = card) =>
    [...root.querySelectorAll(selector)].filter(
      (element) => !element.closest('details:not([open])'),
    );

  function save(element, attribute = 'style') {
    const value = element.getAttribute(attribute);
    undo.push(() => {
      if (value == null) element.removeAttribute(attribute);
      else element.setAttribute(attribute, value);
    });
  }

  function track(key, to, start, apply, delay = 0, duration = CHANGE_MS, curve = ease) {
    samples.set(key, to);
    if (reading) return false;
    const from = previous?.get(key) ?? start;
    if (!from || from.length !== to.length || from.every((value, i) => value === to[i]))
      return false;
    const live = from.slice();
    samples.set(key, live);
    tracks.push({
      delay,
      duration,
      paint(time) {
        const progress = curve(time);
        for (let i = 0; i < to.length; i++) live[i] = from[i] + (to[i] - from[i]) * progress;
        apply(live);
      },
    });
    return true;
  }

  function restore() {
    for (let i = undo.length - 1; i >= 0; i--) undo[i]();
  }

  const context = {
    bar: (...args) => bar(context, ...args),
    card,
    previous,
    entering,
    samples,
    undo,
    tracks,
    all,
    save,
    track,
    restore,
    numbers: (...args) => numbers(context, ...args),
    trace: (...args) => trace(context, ...args),
  };
  return context;
}

function cityMarks({ bar, all, entering, track, save, numbers, trace }) {
  all('[data-mb]').forEach((element, i) =>
    bar(
      'mb' + element.dataset.mb,
      element,
      entering ? Math.min(i * BAR_STAGGER, MAX_BAR_DELAY) : 0,
    ),
  );
  all('[data-mh]').forEach((element, i) => {
    const height = parseFloat(element.style.height);
    if (
      height > 0 &&
      track(
        'mh' + element.dataset.mh,
        [height],
        [0],
        ([value]) => {
          element.style.transform = 'scaleY(' + value / height + ')';
        },
        entering ? i * COLUMN_STAGGER : 0,
        entering ? COLUMN_MS : CHANGE_MS,
      )
    ) {
      save(element);
      element.style.transformOrigin = 'bottom';
    }
  });
  all('[data-mn]').forEach((element) => numbers('mn' + element.dataset.mn, element));
  all('svg[data-mt][viewBox]').forEach((svg, i) =>
    trace(
      'mt' + svg.dataset.mt,
      svg,
      all('path,circle,.mt', svg),
      0,
      +svg.getAttribute('viewBox').split(' ')[2],
      Math.min(i * TRACE_STAGGER, MAX_TRACE_DELAY),
      entering ? TRACE_MS : CHANGE_MS,
    ),
  );
}

export function plan(card, previous, reading = false) {
  const context = createPlan(card, previous, reading);
  const { tracks, samples, restore } = context;
  try {
    bars(context);
    values(context);
    charts(context);
    cityMarks(context);
  } catch (error) {
    restore();
    throw error;
  }
  const duration = tracks.reduce((max, track) => Math.max(max, track.duration + track.delay), 0);
  return {
    samples,
    restore,
    duration,
    paint(elapsed) {
      for (const track of tracks)
        track.paint(Math.max(0, Math.min(1, (elapsed - track.delay) / track.duration)));
    },
  };
}
