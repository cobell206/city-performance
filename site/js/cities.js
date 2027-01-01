// The figures for every city, and the questions most views ask of them. data/README.md describes the file.
import { loadJson } from './lib/data.js';

export const dataset = await loadJson('cities');
export const cityNames = Object.fromEntries(dataset.order);
export const cityCount = dataset.order.length;

// Index of the last known value in a yearly series, or -1
export function lastIndex(series) {
  for (let k = series.length - 1; k >= 0; k--) if (series[k] != null) return k;
  return -1;
}

export function crimeBreak(id, year) {
  const start = dataset.crime[id]?.crimeStart;
  return year < start
    ? cityNote(id, 'crime').breakReason || 'Comparisons start in ' + start + '.'
    : '';
}

// A dispute about one comparison leaves both counts and other endpoints intact.
export function crimeChangeReason(id, offense, since, year) {
  const boundary = crimeBreak(id, Math.min(since, year));
  if (boundary || year !== 2025) return boundary;
  return (
    dataset.crime[id]?.omitChange?.find((item) => item.offense === offense && item.since === since)
      ?.reason || ''
  );
}

export function crimeWarning(id) {
  return dataset.crime[id]?.policeCountsDiffer ? 'Police counts differ, see notes.' : '';
}

// A zero local school line can reflect state responsibility for the whole system.
export const stateSchools = (id) =>
  dataset.noRank?.[id]?.items.includes('schools') &&
  dataset.money[id]?.v?.schools?.every((v) => !v);

// Spending per resident on several items in year k
export function spendingTotal(id, items, k) {
  const money = dataset.money?.[id];
  return money?.v ? items.reduce((total, item) => total + (money.v[item]?.[k] || 0), 0) : null;
}

// A full homeless count has people in shelters and people outside. Rows are [year, sheltered, outside].
export const latestFullCount = (id) =>
  dataset.homeless?.[id]?.rows?.findLast((row) => row[2] != null);
export const HOMELESS_BASE_YEAR = 2019;
export const homelessBaseline = (id) =>
  dataset.homeless?.[id]?.rows?.findLast((row) => row[2] != null && row[0] <= HOMELESS_BASE_YEAR);
export const homelessTotal = (row) => row[1] + row[2];

export function outsideShare(row) {
  return row ? (row[2] / homelessTotal(row)) * 100 : null;
}

export function homelessRate(id, count) {
  const row = latestFullCount(id);
  return row ? (count(row) / dataset.homeless[id].pop) * 10_000 : null;
}

export function crossesCountBreak(id, start, end) {
  const boundary = dataset.homeless[id].base;
  return start < boundary && end >= boundary;
}

// The year a jail series is compared with. A new way of counting starts a separate series;
// otherwise it is the last average up to 2019.
export function jailBaseIndex(jail) {
  const end = lastIndex(jail.pop);
  const start =
    jail.base > 2019 ? jail.base - jail.y0 : lastIndex(jail.pop.slice(0, 2020 - jail.y0));
  if (jail.base > 2022 || start + jail.y0 < jail.base) return -1;
  return start >= 0 && start < end && jail.pop[start] != null ? start : -1;
}

export function jailChangeReason(id) {
  const jail = dataset.jail[id];
  if (!jail?.pop || lastIndex(jail.pop) < 0) return 'No yearly average.';
  const base = jailBaseIndex(jail);
  if (jail.base > 2022) return 'Comparable averages start in ' + jail.base + '.';
  if (base >= 0 && base + jail.y0 < 2017 && id !== 'denver' && id !== 'boston')
    return 'The last earlier average is before 2017.';
  return '';
}

// shareBoth covers only jail and homelessness. Schools and transit have their own owners.
const owners = {
  jail: { ...dataset.sharedArea, ...dataset.sharedJail },
  homelessness: { ...dataset.sharedArea, ...dataset.sharedHomeless },
  schools: dataset.sharedSchools,
  transit: dataset.sharedTransit,
};
export const sharedAreas = (topic) => owners[topic === 'homeless' ? 'homelessness' : topic] || {};
export const areaId = (id, topic) => sharedAreas(topic)[id] || id;

const rail = dataset.prices.find((series) => series.k === 'rail');

export function sharedReason(id, topic) {
  const owner = areaId(id, topic);
  if (id === owner) return '';
  const what =
    {
      schools: 'schools',
      transit: rail?.v[id]?.some((value) => value != null) ? 'transit' : 'buses',
      jail: 'jail',
      homelessness: 'homeless count',
    }[topic] || 'figures';
  return 'same ' + what + ' as ' + cityNames[owner];
}

export const areaPeers = (ids, id, topic) =>
  ids.filter((c) => c === id || (c === areaId(c, topic) && c !== areaId(id, topic)));
export const areaValue = (value, topic) => (id) => (areaId(id, topic) === id ? value(id) : null);

// Highlight the selected city in place of its district or agency.
export function stripValue(id, area, value, ranked) {
  const owner = areaId(id, area);
  return (city) => (city === id ? value(city) : city === owner ? null : ranked(city));
}

// Place among all cities, 1 = highest. value(id) may return null.
export function rankOf(id, value) {
  const own = value(id);
  if (own == null) return null;
  const above = dataset.order.filter(([other]) => {
    const theirs = value(other);
    return theirs != null && theirs > own;
  });
  return 1 + above.length;
}
export const countCities = (value) => dataset.order.filter(([id]) => value(id) != null).length;

// A city's caveats for a topic, as { text, ...named fields }
export function cityNote(id, topic) {
  const note = dataset.notes?.[id]?.[topic];
  return typeof note === 'string' ? { text: note } : note || {};
}

// The highest, the lowest and the closest cities in rank, in the order given
export function nearbyCities(ranked, id, limit = 10) {
  const at = ranked.indexOf(id);
  const peers = ranked.filter((c) => c !== id);
  if (peers.length <= limit + 2) return peers;
  const start = Math.max(0, Math.min(at - Math.floor(limit / 2), peers.length - limit));
  return peers.filter(
    (c, i) => i === 0 || i === peers.length - 1 || (i >= start && i < start + limit),
  );
}
