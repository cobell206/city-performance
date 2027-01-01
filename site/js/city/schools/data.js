// School measures and the years shared by the city charts.
import { median } from '../../lib/math.js';
import { prices, povertyFigures } from '../../observations.js';
import { dataset, lastIndex, areaId } from '../../cities.js';

export const REPORT_YEAR = 2024;
export const FIRST_YEAR = 2013;
export const TEST_START = 2003;
export const TEST_TIMING = 0.15;
export const MARGIN_FACTOR = 1.96;
export const YEARS = dataset.tests.years;
export const LATEST = YEARS.length - 1;
export const NATIONAL = dataset.tests.national;
export const LARGE_CITIES = dataset.tests.large;
export const SUBJECTS = [
  ['Math, grade 4', 'math4'],
  ['Math, grade 8', 'math8'],
  ['Reading, grade 4', 'read4'],
  ['Reading, grade 8', 'read8'],
];

const cityIds = dataset.order.map(([id]) => id);
const BASELINE = YEARS.indexOf(2019);
const spending = dataset.prices.find((price) => price.k === 'school');
const yearCount = REPORT_YEAR - FIRST_YEAR + 1;

export const school = (id) => dataset.schools[id];
export const tests = (id) => school(id)?.test || null;
export const lastTest = (id) => lastIndex(tests(id)?.avg || []);
export const score = (id) => tests(id)?.avg[LATEST] ?? null;
export const testedCities = cityIds.filter(
  (id) => areaId(id, 'schools') === id && score(id) != null,
);
export const margin = (id) => MARGIN_FACTOR * tests(id).se[LATEST];
export const poverty = povertyFigures.value;
export const pupilsPerTeacher = (id) => school(id)?.pupils ?? null;
export const spendingPerStudent = prices.school.value;
export const hasIncomeScores = (id) => tests(id)?.poor != null && tests(id).notpoor != null;

export function adjustedSpending(id) {
  const amount = spendingPerStudent(id);
  const price = school(id)?.price;
  return amount == null || !price ? null : amount / (price / 100);
}

export function scoreChange(values, k) {
  if (k <= BASELINE || values[k] == null || values[BASELINE] == null) return null;
  return values[k] - values[BASELINE];
}

export function changeStyle(change, errors, k) {
  const latest = errors?.[k];
  const baseline = errors?.[BASELINE];
  if (change == null || latest == null || baseline == null) return 'color:var(--mute)';
  const uncertainty = MARGIN_FACTOR * Math.sqrt(latest * latest + baseline * baseline);
  if (Math.abs(change) <= uncertainty) return 'color:var(--mute)';
  const color = change > 0 ? 'low' : 'hea';
  return `color:color-mix(in srgb,var(--${color}) 86%,var(--ink))`;
}

export function formatPoints(change) {
  if (change == null) return '–';
  const rounded = Math.round(change);
  if (rounded > 0) return '+' + rounded;
  if (rounded < 0) return '−' + Math.abs(rounded);
  return '0';
}

export const formatScore = (value) => String(Math.round(value));
export const formatPercent = (value) => Math.round(value) + '%';

export const rawSpending = (id) => spending.v[id]?.slice(0, yearCount) || [];
export const povertySeries = (id) => {
  const values = school(id)?.poverty || [];
  return values.slice(0, lastIndex(values) + 1);
};
export function spendingSeries(id) {
  const prices = dataset.costs.cpi;
  return Array.from({ length: yearCount }, (_, k) => {
    const year = FIRST_YEAR + k;
    const value = spending.v[id]?.[year - spending.y0];
    return value == null ? null : (value * prices[REPORT_YEAR]) / prices[year];
  });
}

export function completePeers(id, series) {
  const length = series(id).length;
  return cityIds.filter((city) => {
    if (areaId(city, 'schools') !== city || city === areaId(id, 'schools')) return false;
    const values = series(city);
    return (
      length && values.length >= length && values.slice(0, length).every((value) => value != null)
    );
  });
}

export function yearlyValues(id, series) {
  const own = series(id);
  const peers = completePeers(id, series).map(series);
  return [own, own.map((_, k) => median(peers.map((values) => values[k])))];
}
