// New York's adopted budget, with year playback and a selectable spending flow.
import { byId } from '../lib/dom.js';
import { escapeHtml } from '../lib/format.js';
import { chartMotion, hover } from '../lib/ui.js';
import { newYorkMayors } from './mayors.js';
import {
  years,
  entries,
  areaSpending,
  selection,
  comparing,
  value,
  current,
  baseline,
  dollars,
  difference,
  changeLabel,
} from './budget/data.js';
import { drawFlow } from './budget/flow.js';
import { drawDetails } from './budget/details.js';

const PLAYBACK_INTERVAL = 1300;
const LAST_YEAR = years.length - 1;
const flow = byId('flow');
const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');

// Playback and the width of the last rendered flow.
let timer = 0;
let renderedWidth = 0;

const change = (render) => chartMotion.change('budget', render);

function clearHover() {
  flow.classList.remove('hot');
  hover.hide();
}

function renderFlow() {
  clearHover();
  drawFlow(flow);
}

function renderBudget() {
  drawDetails();
  renderFlow();
}

function selectYear(year, base = selection.base) {
  selection.year = year;
  selection.base = base;
  byId('base').value = base;
  change(renderBudget);
}

function selectSubject(id) {
  selection.subject = id;
  change(drawDetails);
  byId('detail').scrollIntoView({
    behavior: reducedMotion.matches ? 'auto' : 'smooth',
    block: 'nearest',
  });
}

function stopPlayback() {
  clearInterval(timer);
  timer = 0;
  byId('play').setAttribute('aria-label', 'Play');
}

function advance() {
  if (document.hidden || !flow.clientWidth || flow.getBoundingClientRect().bottom <= 0) {
    return stopPlayback();
  }
  if (selection.year < LAST_YEAR) selectYear(selection.year + 1);
  if (selection.year === LAST_YEAR) stopPlayback();
}

function togglePlayback() {
  if (timer) return stopPlayback();
  byId('play').setAttribute('aria-label', 'Pause');
  selectYear(selection.year === LAST_YEAR ? 0 : selection.year + 1);
  timer = setInterval(advance, PLAYBACK_INTERVAL);
}

function wireControls() {
  const base = byId('base');
  base.innerHTML =
    '<option value="-1">Nothing</option>' +
    years.map((year, i) => `<option value="${i}">${year}</option>`).join('');
  base.value = selection.base;
  base.onchange = (event) => selectYear(selection.year, +event.target.value);
  chartMotion.stop = stopPlayback;
  byId('play').onclick = togglePlayback;
  byId('years').onclick = (event) => {
    const button = event.target.closest('[data-y]');
    if (!button) return;
    stopPlayback();
    const year = +button.dataset.y;
    selectYear(year);
    byId('years').children[year].focus({ preventScroll: true });
  };
  for (const [button, view] of [
    ['vA', 'agency'],
    ['vK', 'kind'],
  ]) {
    byId(button).onclick = () => {
      selection.view = view;
      byId('vA').setAttribute('aria-pressed', view === 'agency');
      byId('vK').setAttribute('aria-pressed', view === 'kind');
      change(renderFlow);
    };
  }
  byId('real').onchange = (event) => {
    selection.real = event.target.checked;
    change(renderBudget);
  };
  byId('movers').onclick = (event) => {
    const button = event.target.closest('[data-go]');
    if (button) selectSubject(button.dataset.go);
  };
}

function isHighlighted(mark, ids, id, entry) {
  if (ids.includes(' ')) return mark === ids || mark === id;
  const members = mark.split(' ');
  return (
    members.includes(id) ||
    (entry.type === 'area' && entries[members[0]].area === entry.area) ||
    (entry.area && mark === 'a:' + entry.area) ||
    id === 'all'
  );
}

function hoverRows(id, amount, base) {
  const rows = [];
  if (id !== 'all') {
    const share = (amount / current(entries.all.values)) * 100;
    rows.push(['', 'Share of budget', share.toFixed(1) + '%']);
  }
  rows.push(['', 'Mayor', newYorkMayors.atYear(years[selection.year], 0)]);
  if (comparing()) {
    const label = selection.base > selection.year ? 'Against ' : 'Since ';
    rows.push([
      '',
      label + years[selection.base],
      difference(amount - base),
      changeLabel(amount, base),
    ]);
  }
  return rows;
}

function hoverCard(id, area) {
  const entry = entries[id];
  let { name, values } = entry;
  if (area && selection.view === 'kind') {
    values = areaSpending[area + '>' + id.slice(2)];
    name = `${entries['a:' + area].name}: ${name.toLowerCase()}`;
  }
  const amount = current(values);
  return {
    label: escapeHtml(name),
    color: entry.area || area || 'gov',
    value: dollars(amount),
    unit: 'fiscal ' + years[selection.year],
    bars: {
      v: years.map((_, i) => value(values, i)),
      on: comparing() ? [selection.base, selection.year] : [selection.year],
      a: years[0],
      b: years.at(-1),
    },
    rows: hoverRows(id, amount, baseline(values)),
  };
}

function highlight(ids, x, y) {
  if (!ids) return clearHover();
  const id = ids.split(' ')[0];
  const area = ids.split(' a:')[1];
  flow.classList.add('hot');
  for (const mark of flow.querySelectorAll('[data-i]')) {
    mark.classList.toggle('on', isHighlighted(mark.dataset.i, ids, id, entries[id]));
  }
  const labels = [...flow.querySelectorAll('.on text,text.on')];
  hover.show(
    hoverCard(id, area),
    x,
    y,
    null,
    null,
    labels.map((label) => label.getBoundingClientRect()),
  );
}

function wireFlow() {
  flow.onpointermove = (event) => {
    const mark = event.target.closest('[data-i]');
    highlight(mark?.dataset.i, event.clientX, event.clientY);
  };
  flow.onpointerleave = clearHover;
  addEventListener('hashchange', clearHover);
  flow.addEventListener('focusin', (event) => {
    const mark = event.target.closest('[data-i]');
    if (!mark?.matches(':focus-visible')) return;
    const bounds = mark.getBoundingClientRect();
    highlight(mark.dataset.i, bounds.left, bounds.top + bounds.height / 2);
  });
  flow.addEventListener('focusout', clearHover);
  flow.onclick = (event) => {
    const mark = event.target.closest('[data-i]');
    if (mark) selectSubject(mark.dataset.i.split(' ')[0]);
  };
  flow.onkeydown = (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const mark = event.target.closest('[data-i]');
    if (!mark) return;
    event.preventDefault();
    selectSubject(mark.dataset.i);
  };
}

function measure() {
  const width = flow.clientWidth;
  if (!width || width === renderedWidth) return;
  renderedWidth = width;
  renderFlow();
  drawDetails();
}

wireControls();
wireFlow();
chartMotion.layouts.push(measure);
new ResizeObserver(() => {
  if (flow.clientWidth && flow.clientWidth !== renderedWidth) (chartMotion.layout || measure)();
}).observe(flow);
measure();
