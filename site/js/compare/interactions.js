// Shared highlighting and focus across the rankings, charts and city controls.
import { byId } from '../lib/dom.js';
import { hover } from '../lib/ui.js';
import { redraw } from '../router.js';
import { selectedCity } from './selection.js';

// The control that triggered a redraw regains focus after its replacement is mounted.
let focusSelector = '';

export function update(action, selector = '') {
  hover.hide();
  focusSelector = selector;
  action();
  redraw();
}

export function restoreFocus(root) {
  const selector = focusSelector;
  focusSelector = '';
  if (!selector) return;
  // The router moves the filter into the navigation bar after ready returns.
  if (selector === '#cx-filter' || selector.startsWith('.cx-lay')) {
    queueMicrotask(() => byId('ctools').querySelector(selector)?.focus({ preventScroll: true }));
    return;
  }
  root.querySelector(selector)?.focus({ preventScroll: true });
}

export function highlight(id) {
  const active = id && id !== selectedCity ? id : null;
  const root = byId('ct');
  for (const mark of root.querySelectorAll('.lit')) {
    if (mark.dataset.c !== active) mark.classList.remove('lit');
  }
  if (!active) return;
  for (const mark of root.querySelectorAll(`[data-c="${active}"]`)) mark.classList.add('lit');

  const line = root.querySelector(`.cx-ln[data-c="${active}"]`);
  if (!line) return;
  if (line.dataset.gap) {
    const [side, start] = line.dataset.gap.split('-');
    root.querySelector(`.cx-gap[data-s="${side}"][data-start="${start}"]`)?.classList.add('lit');
  }
  // The selected line stays above the highlighted one.
  const selected = line.parentNode.querySelector('.on');
  if (line.nextElementSibling !== selected) line.parentNode.insertBefore(line, selected);
}

export function clearHighlight() {
  highlight();
  hover.hide();
}
