// Jail averages and the years eligible for comparison.
import { dataset, jailBaseIndex, jailChangeReason, lastIndex } from './cities.js';
export const FIRST_YEAR = 2006;
export const LAST_YEAR = 2025;
export const YEAR_COUNT = LAST_YEAR - FIRST_YEAR + 1;
export const jailOf = (id) => dataset.jail[id];
const RECENT_YEAR = 2021;
export const latestIndex = (id) => lastIndex(jailOf(id)?.pop ?? []);
export const latestYear = (id) => (latestIndex(id) < 0 ? null : FIRST_YEAR + latestIndex(id));
export const isRecent = (id) => latestYear(id) >= RECENT_YEAR;
export const baseIndex = (id) => jailBaseIndex(jailOf(id));
export const baseYear = (id) => FIRST_YEAR + baseIndex(id);

export function populationChange(id) {
  const base = baseIndex(id);
  if (base < 0) return null;
  const { pop } = jailOf(id);
  return pop[latestIndex(id)] / pop[base] - 1;
}
export const recentChange = (id) =>
  isRecent(id) && !jailChangeReason(id) ? populationChange(id) : null;
