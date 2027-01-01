// Homeless counts, changes since the last full count up to 2019, and housing outcomes.
import {
  dataset,
  cityNames,
  cityNote,
  HOMELESS_BASE_YEAR as BASE_YEAR,
  homelessBaseline as baseCount,
  homelessTotal as total,
  outsideShare,
  homelessRate,
  crossesCountBreak,
  latestFullCount,
  lastIndex,
} from '../cities.js';
import { signedPercent, formatNumber, formatChange } from '../lib/format.js';
import { allCities } from './selection.js';
import { countChange, changeTone, listNames, oneDecimal, wholePercent } from './values.js';

const COUNT_YEAR = 2025;
const OUTCOMES_START = 2015;
const OUTCOMES_END = 2024;
const countYear = (id) => latestFullCount(id)?.[0];
const previousCounts = allCities
  .filter((id) => countYear(id) === COUNT_YEAR - 1)
  .map((id) => cityNames[id]);
const yearLabel = (id) => (countYear(id) === COUNT_YEAR ? '' : countYear(id));
const breaks = (id) => (dataset.homeless[id]?.base ? [dataset.homeless[id]?.base] : []);

function countFor(id, year) {
  return dataset.homeless[id]?.rows?.find((row) => row[0] === year && row[2] != null);
}

function baseLabel(id) {
  const year = baseCount(id)?.[0];
  return year && year !== BASE_YEAR ? year : '';
}

function breakReason(id) {
  return (
    cityNote(id, 'homelessness').why || 'Counted a new way from ' + dataset.homeless[id]?.base + '.'
  );
}

function crossesBreak(id, year) {
  const base = baseCount(id)?.[0];
  return (
    dataset.homeless[id]?.base != null &&
    crossesCountBreak(id, Math.min(year, base), Math.max(year, base))
  );
}

function changeSinceBase(id, year, count) {
  const row = countFor(id, year);
  const base = baseCount(id);
  if (!row || !base || !count(base) || crossesBreak(id, year)) return null;
  return count(row) / count(base) - 1;
}

function changeLabel(id, count) {
  if (crossesBreak(id, countYear(id))) return { text: '–', tone: 'mute', why: breakReason(id) };
  const base = baseCount(id);
  return { ...countChange(count(latestFullCount(id)), base && count(base)), year: baseLabel(id) };
}

function countTrend(title, count) {
  return {
    title: (id) => `${title} against ${baseCount(id)?.[0] || BASE_YEAR}`,
    firstYear: 2007,
    lastYear: COUNT_YEAR,
    value: (id, year) => changeSinceBase(id, year, count),
    breaks,
    format: formatChange,
    unit: 'against the base year',
    baseYear: BASE_YEAR,
    at: 0.07,
    dotted: 4,
  };
}

function rate(key, name, heading, count, title) {
  return {
    key,
    name,
    heading: heading + ' per 10,000 residents, 2025',
    useCityYear: true,
    unit: 'Per 10,000 residents, 2025',
    source: 'compare.homelessness.total',
    format: oneDecimal,
    value: (id) => homelessRate(id, count),
    yearLabel,
    change: { label: 'Since 2019', what: 'People since', forCity: (id) => changeLabel(id, count) },
    trend: countTrend(title, count),
  };
}

function outcome(key, name, format) {
  const latest = (id) => lastIndex(dataset.hmore[id]?.[key] || []);
  return {
    key,
    name,
    group: 'Leaving homelessness',
    heading: name + ', 2024',
    useCityYear: true,
    unit: name + ', 2024',
    source: 'compare.homelessness.leaving',
    format,
    points: key !== 'days',
    value: (id) => dataset.hmore[id]?.[key]?.[latest(id)] ?? null,
    yearLabel: (id) => {
      const year = OUTCOMES_START + latest(id);
      return year === OUTCOMES_END ? '' : year;
    },
    trend: {
      title: name + ', 2015 to 2024',
      firstYear: OUTCOMES_START,
      lastYear: OUTCOMES_END,
      value: (id, year) => dataset.hmore[id]?.[key]?.[year - OUTCOMES_START] ?? null,
      format,
      unit: '',
      fromZero: true,
      at: 0.25,
    },
  };
}

export const homelessness = {
  first: ['per', 'share'],
  strips: '<span data-src="homelessness.compare">All measures</span>',
  area: (id) => dataset.homeless[id]?.covers || '',
  place: (id) =>
    !latestFullCount(id)
      ? ''
      : `${dataset.homeless[id]?.covers || 'City of ' + cityNames[id]}, ${formatNumber(total(latestFullCount(id)))} people`,
  measures: [
    rate('per', 'People per 10,000', 'Homeless people', total, 'People counted'),
    rate('un', 'Outside per 10,000', 'People outside', (row) => row[2], 'People outside'),
    rate('sh', 'In shelter per 10,000', 'People in shelter', (row) => row[1], 'People in shelter'),
    {
      key: 'share',
      name: 'Share sleeping outside',
      heading: 'Share sleeping outside, 2025',
      useCityYear: true,
      unit: 'Share of homeless people, 2025',
      source: 'compare.homelessness.total',
      format: wholePercent,
      points: true,
      value: (id) => outsideShare(latestFullCount(id)),
      yearLabel,
      trend: {
        title: 'Share sleeping outside, 2007 to 2025',
        firstYear: 2007,
        lastYear: COUNT_YEAR,
        breaks,
        value: (id, year) => {
          const row = countFor(id, year);
          return outsideShare(row);
        },
        format: wholePercent,
        unit: 'of homeless people',
        fromZero: true,
        at: 0.07,
        dotted: 4,
      },
    },
    {
      key: 'chg',
      name: 'Change since 2019',
      heading: 'Change in homeless people since 2019',
      unit: 'Change in people to the latest full count',
      source: 'compare.homelessness.total',
      format: signedPercent,
      signed: true,
      points: true,
      noZero: true,
      tone: (value) => changeTone(value / 100),
      value: (id) => {
        const share = changeSinceBase(id, countYear(id), total);
        return share == null ? null : share * 100;
      },
      exclusion: (id) => (crossesBreak(id, countYear(id)) ? breakReason(id) : ''),
      yearLabel: (id) =>
        [baseLabel(id) && 'since ' + baseLabel(id), yearLabel(id) && 'to ' + yearLabel(id)]
          .filter(Boolean)
          .join(' '),
      trend: countTrend('People counted', total),
    },
    outcome('exit', 'Left for permanent housing', wholePercent),
    outcome('ret', 'Returned within two years', wholePercent),
    outcome('days', 'Median days homeless', formatNumber),
    {
      key: 'ppl',
      name: 'People',
      source: 'compare.homelessness.total',
      format: formatNumber,
      tableOnly: true,
      value: (id) => (latestFullCount(id) ? total(latestFullCount(id)) : null),
      yearLabel,
    },
  ],
  tables: [['', ['per', 'un', 'sh', 'ppl', 'share', 'chg', 'exit', 'ret', 'days']]],
  notes: [
    ...allCities
      .filter((id) => dataset.homeless[id]?.base)
      .map((id) => cityNames[id] + '. ' + breakReason(id)),
    'Counts are usually taken on one night in January. Kern County surveyed people outside over three days in 2024 ' +
      'and 2025. ' +
      (previousCounts.length
        ? listNames(previousCounts) + ' last had full counts in ' + (COUNT_YEAR - 1) + '. '
        : '') +
      'The area counted can be wider than the city, so rates use the 2025 population of the area counted. ' +
      'New York and Chicago include asylum seekers in shelters, and Denver’s shelter count includes newly arrived ' +
      'migrants. Left for permanent housing is the share of people leaving shelter, transitional housing or rapid ' +
      'rehousing who went to permanent housing. Returned within two years is the share of people who left for ' +
      'permanent housing and became homeless again. Median days is the time spent in shelter or transitional housing. ' +
      'These are for the year to September 2024, from the same Continuum of Care reports.',
    'From <a href="https://www.hudexchange.info/programs/coc/coc-homeless-populations-and-subpopulations-reports/">HUD ' +
      'Continuum of Care counts</a>.',
    'A change compares the latest full count with 2019, or with the last full count before it, and names the year ' +
      'when it is another one. In the charts over time a year counts only when people outside were counted too, and ' +
      'dotted lines bridge the years between full counts. Lines mark when a mayor took office, not cause.',
  ],
};
