// Jail averages and changes, with city crime and police figures alongside.
import {
  FIRST_YEAR,
  LAST_YEAR,
  jailOf,
  latestIndex,
  latestYear,
  baseYear,
  isRecent,
  recentChange,
} from '../jail.js';
import { dataset, cityNames, jailChangeReason } from '../cities.js';
import { signedPercent, formatNumber } from '../lib/format.js';
import { crimeMeasure, officerMeasure } from './crime.js';

function exclusion(id) {
  if (latestIndex(id) < 0) return 'No yearly average.';
  if (isRecent(id)) return '';
  return 'No official yearly average after ' + latestYear(id) + '.';
}

function populationChange(id) {
  const change = recentChange(id);
  return change == null ? null : change * 100;
}

function changeLabel(id) {
  const change = populationChange(id);
  if (change == null) return { text: '–', tone: 'mute', why: jailChangeReason(id), year: 2019 };
  return { text: signedPercent(change), year: baseYear(id) };
}

// A July-to-June average sits at January 1, a calendar year at July 1.
// Missing years borrow the nearest reporting period for mayor lines.
function reportingPoint(id, year) {
  if (!jailOf(id)?.fed) return 0.5;
  const { fed: federal, per: periods } = jailOf(id);
  const index = year - FIRST_YEAR;
  if (periods[index]?.startsWith('October')) return 0.25;
  for (let distance = 0; distance < federal.length; distance++) {
    for (const k of [index - distance, index + distance]) {
      if (k >= 0 && k < federal.length && federal[k] != null) return federal[k] ? 0 : 0.5;
    }
  }
  return 0.5;
}

function sourceNote(id, year) {
  if (latestIndex(id) < 0) return '';
  const { fed: federal, per: periods, src: sources } = jailOf(id);
  const index = year - FIRST_YEAR;
  const source = dataset.jailSrc?.[sources[index]]?.[1] || '';
  return `${federal[index] ? 'Federal figure' : 'Local or state figure'}, ${periods[index]}. ${source}`;
}

const rateTrend = {
  title: 'Jail rate, 2006 to 2025',
  firstYear: FIRST_YEAR,
  lastYear: LAST_YEAR,
  value: (id, year) => jailOf(id)?.rate?.[year - FIRST_YEAR] ?? null,
  format: formatNumber,
  unit: 'per 100,000 residents',
  fromZero: true,
  at: reportingPoint,
  breaks: (id) => (jailOf(id)?.base ? [jailOf(id).base] : []),
  note: sourceNote,
};

export const jailTopic = {
  first: ['rate', 'chg'],
  newYork: 'release',
  strips:
    '<span data-src="compare.jail.total">Jail</span>, <span data-src="crime.compare">crime and police</span>',
  place: (id) =>
    latestIndex(id) < 0
      ? ''
      : `${jailOf(id).place}, ${latestYear(id)}, ${jailOf(id).fed[latestIndex(id)] ? 'federal' : 'local or state'} figure`,
  area: (id) => (jailOf(id)?.place === cityNames[id] ? '' : jailOf(id)?.place),
  measures: [
    {
      key: 'rate',
      name: 'People in jail per 100,000',
      group: 'Jail',
      heading: 'People in jail per 100,000 residents',
      unit: 'Per 100,000 residents, latest year',
      source: 'compare.jail.total',
      format: formatNumber,
      exclusionLabel: 'no recent yearly average',
      value: (id) => jailOf(id)?.rate?.[latestIndex(id)] ?? null,
      exclusion,
      yearLabel: latestYear,
      change: { label: 'Change in people', what: 'People since', forCity: changeLabel },
      trend: rateTrend,
    },
    {
      key: 'chg',
      name: 'Change in people',
      group: 'Jail',
      heading: 'Change in people in jail',
      unit: 'Change in people',
      useCityYear: true,
      source: 'compare.jail.total',
      format: signedPercent,
      signed: true,
      points: true,
      noZero: true,
      value: populationChange,
      exclusion: jailChangeReason,
      yearLabel: (id) => 'since ' + baseYear(id),
      trend: rateTrend,
    },
    {
      ...crimeMeasure('vio', 'Violent crime'),
      group: 'Crime and police',
      source: 'crime.compare',
      ownArea: true,
    },
    { ...officerMeasure(), group: 'Crime and police', ownArea: true },
    {
      key: 'ppl',
      name: 'People in jail',
      source: 'compare.jail.total',
      format: formatNumber,
      tableOnly: true,
      value: (id) => jailOf(id)?.pop?.[latestIndex(id)] ?? null,
      exclusion,
      yearLabel: latestYear,
    },
  ],
  tables: [['', ['rate', 'ppl', 'chg', 'vio', 'off']]],
  notes: [
    'Jail figures usually cover the county. New York covers the five boroughs and Virginia Beach covers the city. ' +
      'Rates use the population of the area shown, from Census Bureau estimates for July 1.',
    'A count is the average number of people held each night over a year. Counts on one day are only on each city’s own page.',
    'Federal figures come from the Justice Department: the Bureau of Justice Statistics to 2010, then the inmate ' +
      'days that counties report when they apply for its State Criminal Alien Assistance Program, which count ' +
      'everyone held, whatever their citizenship.',
    'Federal years run July to June and are named for the year they end in; local ones are mostly January to ' +
      'December. All figures are self-reported.',
    'Lines mark when a mayor took office, not cause; most jails are run by a county.',
    'Each city shows its latest yearly average. A change is in the number of people held, against 2019 or the last ' +
      'yearly average before it. Baltimore and Boise start in 2021 because coverage or reporting periods changed. ' +
      'Tucson has no change because comparable averages start in 2023. ' +
      'Cities with no official yearly average from 2021 on are listed without a rank.',
    'Violent crime is murder, robbery and aggravated assault reported in 2025, and it and police officers cover ' +
      'the police department’s area, not the county, from the <a href="https://cde.ucr.cjis.gov/">FBI Crime Data Explorer</a>. ' +
      'The notes on the Crime page apply to them too.',
  ],
};
