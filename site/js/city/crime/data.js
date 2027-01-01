// Annual FBI counts, rates and peer medians for the crime charts.
import { dataset } from '../../cities.js';
import { formatChange, formatNumber } from '../../lib/format.js';

export const FIRST_YEAR = 2006;
export const LAST_YEAR = 2025;
export const LAST = LAST_YEAR - FIRST_YEAR;
export const YEAR_COUNT = LAST + 1;
export const BASELINE = 2019 - FIRST_YEAR;
export const AXIS_YEARS = [FIRST_YEAR, 2012, 2019, LAST_YEAR];
export const MOBILE_WIDTH = 640;
const RATE_UNIT = 100000;
const CHANGE_THRESHOLD = 3;
const MIN_PEERS = 5;
const offenses = dataset.offenses.map(([key]) => key);

export const formatCount = (value) => (value == null ? '–' : formatNumber(value));
export const officers = (id) => dataset.officers?.v?.[id] || null;

export function change(current, previous) {
  if (current == null || !previous) return null;
  return formatChange(current / previous - 1);
}

export function changeColor(current, previous) {
  if (current == null || !previous) return 'mute';
  const percent = (current / previous - 1) * 100;
  if (percent >= CHANGE_THRESHOLD) return 'hea';
  if (percent <= -CHANGE_THRESHOLD) return 'low';
  return 'mute';
}

function count(id, keys, k) {
  const values = dataset.crime[id]?.v;
  if (!values || keys.some((key) => values[key]?.[k] == null)) return null;
  return keys.reduce((total, key) => total + values[key][k], 0);
}

export const majorCrimes = (id, k) => count(id, offenses, k);

export function reportedRate(id, key) {
  const crime = dataset.crime[id];
  const value = crime?.v?.[key]?.[LAST];
  const population = crime?.pop?.[LAST];
  return value == null || !population ? null : (value / population) * RATE_UNIT;
}

// Interpolate between census years to avoid steps at the FBI's population revisions.
function populationAt(id, year) {
  const population = dataset.crime[id].pop;
  const start = year <= 2020 ? 2010 : 2020;
  const end = year <= 2020 ? 2020 : LAST_YEAR;
  const first = population[start - FIRST_YEAR];
  const last = population[end - FIRST_YEAR];
  return first + ((last - first) * (year - start)) / (end - start);
}

export function groupRates(id, keys) {
  return Array.from({ length: YEAR_COUNT }, (_, k) => {
    const value = count(id, keys, k);
    if (value == null) return null;
    return (value / populationAt(id, FIRST_YEAR + k)) * RATE_UNIT;
  });
}

export function peerMedians(id, series) {
  const peers = dataset.order.filter(([city]) => city !== id).map(([city]) => series(city));
  return Array.from({ length: YEAR_COUNT }, (_, k) => {
    const values = peers
      .map((peer) => peer?.[k])
      .filter((value) => value != null)
      .sort((x, y) => x - y);
    if (values.length < MIN_PEERS) return null;
    return (values[(values.length - 1) >> 1] + values[values.length >> 1]) / 2;
  });
}
