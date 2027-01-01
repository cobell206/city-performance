// Hover cards and keyboard and pointer navigation for the linked rankings.
import { cityNames } from '../cities.js';
import { escapeHtml } from '../lib/format.js';
import { hover } from '../lib/ui.js';
import { chooseCity, positions } from './selection.js';
import { statistics, isRanked, rankText, tiedCities } from './statistics.js';
import { baseYear, changeFor, ink, listNames, missingLabel, missingReason } from './values.js';
import { highlight, clearHighlight, update } from './interactions.js';

const rowSelector = (id, side) => `.cx-row[data-c="${id}"][data-s="${side}"]`;

function addMeasure(topic, rows, reasons, measure, id) {
  const value = measure.value(id);
  const ranked = isRanked(measure, id);
  const year = value != null && measure.yearLabel?.(id);
  const name = measure.name + (year ? ', ' + year : '');
  let text = value == null ? missingLabel(measure, id) : measure.format(value);
  if (value != null && measure.margin) text += ' ±' + Math.round(measure.margin(id));
  rows.push(['', name, text, ranked ? rankText(measure, id) : '–']);
  const change = changeFor(measure, id);
  if (change) {
    const label = (measure.change.what || 'Since') + ' ' + baseYear(measure, change);
    const amount = change.tone
      ? `<span style="color:${ink(change.tone)}">${change.text}</span>`
      : change.text;
    rows.push(['', label, amount]);
  }
  if (measure.reference && ranked)
    rows.push(['', measure.reference[0], measure.format(measure.reference[1])]);
  if (measure.tied && ranked) {
    const names = tiedCities(measure, id).map((city) => cityNames[city]);
    const peers = names.length
      ? `<span class="cx-peers">${escapeHtml(listNames(names))}</span>`
      : 'none';
    rows.push(['', 'Tied with', peers]);
  }
  const reason = value == null ? missingReason(topic.id, measure, id) : measure.exclusion?.(id);
  if (reason) reasons.add(reason);
  if (change?.why) reasons.add(change.why);
  const previous = value != null && measure.previousOmission?.(id);
  if (previous) reasons.add(previous);
}

export function card(topic, pair, id) {
  const rows = [];
  const reasons = new Set();
  for (const measure of pair) addMeasure(topic, rows, reasons, measure, id);
  const label = [topic.area?.(id), ...reasons].filter(Boolean).map(escapeHtml).join('<br>');
  return { label, value: cityNames[id], rows };
}

function inspect(event, root, topic, pair) {
  if (event.pointerType === 'touch') return;
  const target = event.target.closest('[data-c]');
  if (!target) return clearHighlight();
  const { c: id, s: side } = target.dataset;
  highlight(id);
  const content = card(topic, pair, id);
  if (side == null) {
    hover.show(content, event.clientX, event.clientY, null, []);
    return;
  }
  const box = target.getBoundingClientRect();
  const lines = root.querySelector('.cx-lines').getBoundingClientRect();
  hover.show(content, side === '0' ? box.right : box.left, event.clientY, null, [], [lines, box]);
}

function pick(id, side) {
  update(() => chooseCity(id), rowSelector(id, side));
}

function reveal(pair, side, at, direction) {
  const id = statistics(pair[side]).all[at];
  update(
    () => {
      positions[side] = { at, direction };
    },
    rowSelector(id, side),
  );
}

function activate(event, pair) {
  const gap = event.target.closest('.cx-gap');
  if (gap) {
    const { s: side, at, dir: direction } = gap.dataset;
    reveal(pair, side, +at, +direction);
    return;
  }
  const target = event.target.closest('[data-c]');
  if (target) pick(target.dataset.c, target.dataset.s || 0);
}

function navigate(event, root, pair) {
  const button = event.target.closest('.cx-row');
  if (!button) return;
  const id = button.dataset.c;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    const side = event.key === 'ArrowLeft' ? 0 : 1;
    const target = root.querySelector(rowSelector(id, side));
    if (target) target.focus();
    else reveal(pair, side, statistics(pair[side]).all.indexOf(id), 1);
    return;
  }
  const side = +button.dataset.s;
  const order = statistics(pair[side]).all;
  const index = order.indexOf(id);
  const next = {
    ArrowDown: order[index + 1],
    ArrowUp: order[index - 1],
    Home: order[0],
    End: order.at(-1),
  }[event.key];
  if (!next) return;
  event.preventDefault();
  pick(next, side);
}

export function bindRankings(root, topic, pair) {
  const bridge = root.querySelector('.cx-br');
  bridge.onpointermove = (event) => inspect(event, root, topic, pair);
  bridge.onpointerleave = clearHighlight;
  bridge.onclick = (event) => activate(event, pair);
  bridge.onkeydown = (event) => navigate(event, root, pair);
}
