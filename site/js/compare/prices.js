// School, transit and wage series in the dollars of the last year shown.
import { dataset } from '../cities.js';
import { formatChange } from '../lib/format.js';

export const priceSeries = (key) => dataset.prices.find((series) => series.k === key);

export function price(key, id, year) {
  const series = priceSeries(key);
  return series.v[id]?.[year - series.y0] ?? null;
}

function adjustedPrice(key, id, year, lastYear) {
  const value = price(key, id, year);
  const { cpi } = dataset.costs;
  if (value == null || !cpi[year]) return null;
  return (value / cpi[year]) * cpi[lastYear];
}

export function priceChange(key, lastYear) {
  return {
    label: 'Since 2019',
    forCity(id) {
      const latest = adjustedPrice(key, id, lastYear, lastYear);
      const base = adjustedPrice(key, id, 2019, lastYear);
      if (latest != null && base == null && (key === 'school' || key === 'teach')) {
        const series = priceSeries(key);
        const start = series.y0 + series.v[id].findIndex((value) => value != null);
        if (start > 2019)
          return {
            text: '–',
            tone: 'mute',
            why: 'The school spending series starts in ' + start + '.',
          };
      }
      if (latest == null || !base) return { text: '–', tone: 'mute' };
      return { text: formatChange(latest / base - 1) };
    },
  };
}

export function priceTrend(key, title, firstYear, lastYear, format, unit, at) {
  const wages = !['school', 'teach', 'bus', 'rail'].includes(key);
  return {
    title: `${title}, ${firstYear} to ${lastYear}`,
    firstYear,
    lastYear,
    value: (id, year) =>
      wages && id === 'san-jose' ? null : adjustedPrice(key, id, year, lastYear),
    format,
    unit: `${unit}, ${lastYear} dollars`,
    fromZero: true,
    // A level, so its median moves when many cities with other prices join.
    level: true,
    at,
  };
}
