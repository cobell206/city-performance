// Budget years, spending series and limits on comparisons.
import { dataset, spendingTotal } from '../../cities.js';
import { escapeHtml, formatChange } from '../../lib/format.js';

export const FIRST_YEAR = 2006;
export const LAST_YEAR =
  FIRST_YEAR + Math.max(...dataset.order.map(([id]) => dataset.money[id]?.pop?.length || 0)) - 1;
export const YEAR_COUNT = LAST_YEAR - FIRST_YEAR + 1;
export const DEFAULT_BASE = 2013;
export const MINIMUM_AMOUNT = 5;
const ITEM_KEYS = dataset.items.map(([key]) => key);
export const GROUP_COLORS = Object.fromEntries(
  dataset.groups.map(([key, , color]) => [key, color]),
);

// The selected years follow the visitor between cities.
export const selection = { year: LAST_YEAR, base: DEFAULT_BASE, playing: false };
export const totalSpending = (id, k) => spendingTotal(id, ITEM_KEYS, k);
export const change = (value, previous) =>
  value == null || !previous ? '–' : formatChange(value / previous - 1);
export const doubtful = (id, key, year) => dataset.doubt?.[id]?.items?.[key]?.includes(year);
export const revenueDoubtful = (id, key, year) =>
  key?.startsWith('rev:') && dataset.doubt?.[id]?.rev?.[key.slice(4)]?.includes(year);
export const unranked = (id, key) => dataset.noRank?.[id]?.items.includes(key);
export const breakYear = (id, key) => (key ? dataset.breaks?.[id]?.[key] : null);

export function crossesBreak(id, key, start, end) {
  const year = breakYear(id, key);
  return year != null && Math.min(start, end) < year && year <= Math.max(start, end);
}

export function unreliable(id, breakKey, itemKey, year) {
  return (itemKey && doubtful(id, itemKey, year)) || revenueDoubtful(id, breakKey, year);
}

export function reason(id, breakKey, itemKey, start, end) {
  const changed = crossesBreak(id, breakKey, start, end);
  const suspect =
    unreliable(id, breakKey, itemKey, start) || unreliable(id, breakKey, itemKey, end);
  const explanation = changed
    ? 'Counted a new way from ' + breakYear(id, breakKey) + ', so the years can’t be compared. '
    : '';
  return explanation + (suspect ? dataset.doubt?.[id]?.note || '' : '');
}

export function reasonAttributes(message, name) {
  return message
    ? ` tabindex="0" data-why="${escapeHtml(message)}" data-nm="${escapeHtml(name)}"`
    : '';
}
