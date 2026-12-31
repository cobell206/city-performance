// Fiscal-year comparisons in current dollars and fiscal 2026 dollars.
import { loadJson } from '../lib/data.js';
import { byId } from '../lib/dom.js';
import { formatChange } from '../lib/format.js';

const { defl: priceIndex } = await loadJson('budget');
const BASE_YEAR_INDEX = 9;
export const deflator = priceIndex
  .slice(0, BASE_YEAR_INDEX + 1)
  .map((index) => Math.round((index / priceIndex[BASE_YEAR_INDEX]) * 1e4) / 1e4);

export function setStats(prefix, comparing, nominalChange, realChange, year, later) {
  byId(prefix + '1').textContent = comparing ? formatChange(nominalChange) : '–';
  byId(prefix + '2').textContent = comparing ? formatChange(realChange) : '–';
  const label = later ? 'against fiscal ' : 'since fiscal ';
  byId(prefix + '1l').textContent = comparing ? label + year : 'no comparison year';
}
