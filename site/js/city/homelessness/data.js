// January counts, service outcomes and the years used for comparisons.
import {
  areaPeers,
  dataset,
  lastIndex,
  HOMELESS_BASE_YEAR,
  homelessTotal,
  crossesCountBreak,
} from '../../cities.js';
import { formatNumber } from '../../lib/format.js';
import { mayorAt } from '../../lib/mayors.js';

export const FIRST_YEAR = 2007;
export const LAST_YEAR = 2025;
export const YEAR_COUNT = LAST_YEAR - FIRST_YEAR + 1;
export { HOMELESS_BASE_YEAR as BASE_YEAR };
export const OUTCOME_START = 2015;
export const OUTCOME_END = 2024;
export const OUTCOME_YEARS = OUTCOME_END - OUTCOME_START + 1;
export const JANUARY = 0.07;
const CITY_IDS = dataset.order.map(([id]) => id);
export const OUTCOMES = [
  { key: 'exit', name: 'Left for permanent housing', format: percent, better: 1, points: true },
  { key: 'ret', name: 'Returned within two years', format: percent, better: -1, points: true },
  { key: 'days', name: 'Median days homeless', format: formatNumber, better: -1 },
  { key: 'first', name: 'Homeless for the first time', format: formatNumber, better: -1 },
];
export const BEDS = [
  ['es', 'Emergency shelter', 'edu'],
  ['th', 'Transitional', 'env'],
  ['rrh', 'Rapid rehousing', 'saf'],
  ['psh', 'Permanent supportive', 'ben'],
];

export function percent(value) {
  return Math.round(value) + '%';
}

export function counts(id) {
  const rows = dataset.homeless[id].rows;
  return rows?.length ? rows : null;
}
export { homelessTotal as total, crossesCountBreak as crosses };
export const serviceData = (id) => dataset.hmore?.[id];
export const peers = (id) => areaPeers(CITY_IDS, id, 'homeless');
export const otherCount = (id) => peers(id).length - 1;
export const countMayor = (id, year) => mayorAt(id, year, JANUARY);

export function earlierIndex(values, firstYear, latest) {
  return lastIndex(values.slice(0, Math.min(HOMELESS_BASE_YEAR - firstYear + 1, latest)));
}

export function trendColor(change, better = -1, threshold = 0.03) {
  if (Math.abs(change) < threshold) return 'mute';
  return change * better > 0 ? 'low' : 'hea';
}

export function tone(color) {
  const text =
    color === 'mute' ? 'var(--mute)' : `color-mix(in srgb,var(--${color}) 86%,var(--ink))`;
  return `style="color:${text}"`;
}
