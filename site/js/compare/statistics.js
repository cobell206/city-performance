// Rankings and medians for the selected group of cities.
import { median } from '../lib/math.js';
import { ordinal } from '../lib/format.js';
import { cityIds } from './selection.js';

// Multiple charts ask for the same ranking until the group changes.
const rankings = new WeakMap();

export function statistics(measure) {
  const cached = rankings.get(measure);
  if (cached?.cityIds === cityIds) return cached;

  const ranked = [];
  const unranked = [];
  const missing = [];
  for (const id of cityIds) {
    if (measure.value(id) == null) missing.push(id);
    else if (measure.exclusion?.(id)) unranked.push(id);
    else ranked.push(id);
  }
  const descending = (first, second) => measure.value(second) - measure.value(first);
  ranked.sort(descending);
  unranked.sort(descending);
  const result = {
    cityIds,
    ranked,
    unranked,
    all: [...ranked, ...unranked, ...missing],
    median: median(ranked.map(measure.value)),
    highest: ranked[0],
    lowest: ranked.at(-1),
  };
  rankings.set(measure, result);
  return result;
}

export function isRanked(measure, id) {
  return statistics(measure).ranked.includes(id);
}

export function rank(measure, id) {
  if (!isRanked(measure, id)) return 0;
  const value = measure.value(id);
  return 1 + statistics(measure).ranked.filter((other) => measure.value(other) > value).length;
}

export function rankText(measure, id) {
  return ordinal(rank(measure, id)) + ' of ' + statistics(measure).ranked.length;
}

export function tiedCities(measure, id) {
  if (!isRanked(measure, id)) return [];
  return (measure.tied?.(id) || []).filter((other) => isRanked(measure, other));
}
