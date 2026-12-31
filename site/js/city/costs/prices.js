// Prices aligned to the common year range, with inflation measured by the national CPI.
import { dataset } from '../../cities.js';
import { formatDollars } from '../../lib/format.js';

export const FIRST_YEAR = 2013;
export const YEAR_COUNT = 13;
export const SCHOOL_END = 2024 - FIRST_YEAR;
export const price = (key) => dataset.prices.find((service) => service.k === key);
export const inflation = (first, last) =>
  dataset.costs.cpi[FIRST_YEAR + last] / dataset.costs.cpi[FIRST_YEAR + first];

export function priceSeries(service, id) {
  const values = Array(YEAR_COUNT).fill(null);
  const series = service.v[id] || [];
  series.forEach((value, i) => {
    const k = service.y0 + i - FIRST_YEAR;
    if (value != null && k >= 0 && k < YEAR_COUNT) values[k] = value;
  });
  return values;
}
export const formatPrice = (value) => (value < 20 ? '$' + value.toFixed(2) : formatDollars(value));
