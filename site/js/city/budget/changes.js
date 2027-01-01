// Changes in spending, with a common zero for increases and decreases.
import { dataset, stateSchools } from '../../cities.js';
import { escapeHtml, formatDollars } from '../../lib/format.js';
import { FIRST_YEAR, MINIMUM_AMOUNT, GROUP_COLORS, selection, reason } from './data.js';

const LABEL_SPACE = 64;

function signedDollars(value) {
  let sign = '';
  if (value >= 0.5) sign = '+';
  if (value <= -0.5) sign = '−';
  return sign + formatDollars(Math.abs(value));
}

function changeBar(id, { key, name, amount, color }, zero, span) {
  const width = (Math.abs(amount) / span) * 100;
  const left = amount < 0 ? zero - width : zero;
  const end = amount < 0 ? zero : zero + width;
  return `<div class="cm-mv"><span>${escapeHtml(name)}</span><div class="cm-mb">
 <div class="in" style="left:${zero > 0 ? LABEL_SPACE : 0}px;right:${LABEL_SPACE}px">
 <i data-mb="cm-m-${id}-${key}" style="left:${left}%;width:${width}%;background:var(--${color});${amount < 0 ? 'opacity:.45' : ''}"></i>
 <em style="left:calc(${end}% + 8px)">${signedDollars(amount)}</em>
 </div></div></div>`;
}

export function changes(id) {
  const { year, base } = selection;
  if (year === base) return '<p class="cm-no">Choose two different years.</p>';
  const items = [];
  const omitted = [];
  for (const [key, name, group] of dataset.items) {
    if (key === 'schools' && stateSchools(id)) continue;
    const values = dataset.money[id].v[key];
    const current = values[year - FIRST_YEAR];
    const previous = values[base - FIRST_YEAR];
    if (current == null || previous == null || reason(id, key, key, base, year)) {
      if (Math.max(...values) >= MINIMUM_AMOUNT) omitted.push(escapeHtml(name.toLowerCase()));
      continue;
    }
    items.push({ key, name, color: GROUP_COLORS[group], amount: current - previous });
  }
  items.sort((left, right) => right.amount - left.amount);
  const increase = Math.max(1, ...items.map((item) => item.amount));
  const decrease = Math.max(0, ...items.map((item) => -item.amount));
  const span = increase + decrease;
  const zero = (decrease / span) * 100;
  const bars = items.map((item) => changeBar(id, item, zero, span)).join('');
  if (!omitted.length) return bars;
  return (
    bars +
    `<p class="cm-no">Left out because they can’t be compared across these years: ${omitted.join(', ')}.</p>`
  );
}
