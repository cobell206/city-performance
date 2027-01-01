// Latest school, transit and pay observations. The cutoff is common to all filters.
import { dataset, lastIndex, sharedReason } from './cities.js';

const MAX_AGE = 3;

function observations(yearFor, area) {
  const years = Object.fromEntries(dataset.order.map(([id]) => [id, yearFor(id)]));
  const newest = Math.max(...Object.values(years).filter(Number.isFinite));
  const year = (id) => years[id];
  const exclusion = (id) =>
    sharedReason(id, area) ||
    (year(id) != null && newest - year(id) > MAX_AGE
      ? 'More than three years behind the latest figure.'
      : '');
  const ranked =
    (value, at = newest) =>
    (id) =>
      newest - at > MAX_AGE || exclusion(id) ? null : value(id);
  return { year, newest, exclusion, ranked, area };
}

function seriesYears(series, area) {
  const info = observations((id) => {
    const row = series.v[id] || [];
    const k = lastIndex(row);
    return k < 0 ? null : series.y0 + k;
  }, area);
  const value = (id) => (info.year(id) == null ? null : series.v[id][info.year(id) - series.y0]);
  return { ...info, value };
}

function coverage(key) {
  if (['school', 'teach'].includes(key)) return 'schools';
  if (['bus', 'rail', 'para', 'hour'].includes(key)) return 'transit';
}

export const prices = Object.fromEntries(
  dataset.prices.map((series) => [series.k, seriesYears(series, coverage(series.k))]),
);
export const pupils = observations((id) => dataset.schools[id]?.pupilsYear, 'schools');
export const povertyFigures = seriesYears(
  {
    y0: 2013,
    v: Object.fromEntries(dataset.order.map(([id]) => [id, dataset.schools[id]?.poverty])),
  },
  'schools',
);

export function dating(info, reference) {
  return {
    area: info.area,
    useCityYear: true,
    yearLabel: (id) => (info.year(id) === reference ? '' : info.year(id)),
    exclusion: info.exclusion,
  };
}
