// Reported crime rates and police staffing.
import { crimeChangeReason, dataset } from '../cities.js';
import { formatChange, formatNumber } from '../lib/format.js';
import { statistics } from './statistics.js';
import { countChange, oneDecimal } from './values.js';

const YEAR = 2025;
const BASE_YEAR = 2019;
const VIOLENT_CRIMES = ['HOM', 'ROB', 'ASS'];
const allOffenses = dataset.offenses.map(([key]) => key);
const officers = dataset.officers;
const LAST_INDEX = officers.v['new-york'].length - 1;

function reportCount(id, key, year) {
  const crime = dataset.crime[id];
  if (!crime) return null;
  let offenses = [key];
  if (key === 'all') offenses = allOffenses;
  if (key === 'vio') offenses = VIOLENT_CRIMES;
  const counts = offenses.map((offense) => crime.v?.[offense]?.[year - crime.y0]);
  if (counts.some((count) => count == null)) return null;
  return counts.reduce((total, count) => total + count, 0);
}

function rate(id, key) {
  const crime = dataset.crime[id];
  const reports = reportCount(id, key, YEAR);
  const population = crime?.pop?.[YEAR - crime.y0];
  if (reports == null || !population) return null;
  return (reports / population) * 100_000;
}

// The violent total is withheld when the components with a disputed comparison make up at least half
// of its reports in the later year. The reason shown is that of the largest such component.
export function violentChangeReason(id, since, year) {
  const later = Math.max(since, year);
  const disputed = VIOLENT_CRIMES.map((offense) => ({
    reason: crimeChangeReason(id, offense, since, year),
    reports: reportCount(id, offense, later) ?? 0,
  })).filter((part) => part.reason);
  const total = reportCount(id, 'vio', later);
  if (!disputed.length || total == null) return '';
  const share = disputed.reduce((sum, part) => sum + part.reports, 0);
  if (share * 2 < total) return '';
  return disputed.reduce((a, b) => (b.reports > a.reports ? b : a)).reason;
}

export function crimeMeasure(key, name) {
  const total = key === 'all';
  const offense = total ? 'ALL' : key;
  const reason =
    key === 'vio'
      ? violentChangeReason
      : (id, since, year) => crimeChangeReason(id, offense, since, year);
  const previous = (id) => (dataset.crime[id]?.crimeStart ? '' : reason(id, YEAR - 1, YEAR));
  return {
    key,
    name,
    crimeCounts: true,
    previousOmission: (id) => {
      const why = previous(id);
      return why ? '– since ' + (YEAR - 1) + '. ' + why : '';
    },
    group: total ? '' : 'Crime',
    heading: (total ? 'Crimes' : name) + ' per 100,000 residents, ' + YEAR,
    unit: 'Per 100,000 residents, ' + YEAR,
    source: total ? 'compare.crime.total' : 'compare.crime.type',
    format: (value) => (value < 100 ? oneDecimal(value) : formatNumber(value)),
    value: (id) => rate(id, key),
    change: {
      label: 'Since ' + BASE_YEAR,
      what: 'Reports since',
      forCity: (id) => {
        const why = reason(id, BASE_YEAR, YEAR);
        return why
          ? { text: '–', tone: 'mute', why }
          : countChange(reportCount(id, key, YEAR), reportCount(id, key, BASE_YEAR));
      },
    },
    trend: {
      title: (total ? 'Reports of all six crimes' : name + ' reports') + ' against ' + BASE_YEAR,
      firstYear: 2006,
      lastYear: YEAR,
      value: (id, year) => {
        if (reason(id, BASE_YEAR, year)) return null;
        const reports = reportCount(id, key, year);
        const base = reportCount(id, key, BASE_YEAR);
        return reports == null || !base ? null : reports / base - 1;
      },
      breaks: (id) => (previous(id) ? [YEAR] : []),
      breakReason: previous,
      format: formatChange,
      unit: 'against ' + BASE_YEAR,
      baseYear: BASE_YEAR,
      at: 0.5,
    },
  };
}

// A missing final year falls back to the year before for the ranking and its median.
const officerIndex = (id) => (officers.v[id]?.[LAST_INDEX] != null ? LAST_INDEX : LAST_INDEX - 1);

function officerChange(id) {
  const latest = officerIndex(id);
  let base = latest - 10;
  while (base >= 0 && officers.v[id][base] == null) base--;
  if (base < 0) return { text: '–', tone: 'mute' };
  const year = officers.y0 + base;
  return {
    text: formatChange(officers.v[id][latest] / officers.v[id][base] - 1),
    year: year === 2015 ? '' : year,
  };
}

export function officerMeasure() {
  const measure = {
    key: 'off',
    name: 'Police officers',
    group: 'Police',
    heading: 'Police officers per 10,000 residents, ' + YEAR,
    useCityYear: true,
    unit: 'Per 10,000 residents, ' + YEAR,
    source: 'compare.crime.officers',
    format: oneDecimal,
    value: (id) => officers.v[id]?.[officerIndex(id)] ?? null,
    yearLabel: (id) => (officerIndex(id) === LAST_INDEX ? '' : officers.y0 + officerIndex(id)),
    change: { label: 'Since 2015', forCity: officerChange },
    trend: {
      title: `Police officers, ${officers.y0} to ${officers.y0 + LAST_INDEX}`,
      firstYear: officers.y0,
      lastYear: officers.y0 + LAST_INDEX,
      value: (id, year) => officers.v[id]?.[year - officers.y0] ?? null,
      format: (value) => (value % 1 ? oneDecimal(value) : String(value)),
      unit: 'per 10,000 residents',
      fromZero: true,
      at: 0.83,
      get end() {
        const { median, ranked } = statistics(measure);
        return [median, ranked.length];
      },
    },
  };
  return measure;
}

export const crime = {
  first: ['all', 'HOM'],
  strips: '<span data-src="crime.compare">Crime and police</span>',
  measures: [
    crimeMeasure('all', 'All six crimes'),
    ...dataset.offenses.map(([key, name]) => crimeMeasure(key, name)),
    officerMeasure(),
  ],
  notes: [
    'California supplies Long Beach theft and car theft from 2020 and Oakland aggravated assault and car theft ' +
      'from 2022. Miami’s murder row counts police homicides from 2020. ' +
      'Tucson’s 2025 reports are incomplete. Tampa’s 2025 figures are missing except for murder.',
    'Rates are reported crimes per 100,000 residents of the area the police department covers. That is the city ' +
      'almost everywhere, but Las Vegas police also cover much of Clark County, about 1.7 million people. ' +
      'Change since 2019 is in the number of reports.',
    'From the <a href="https://cde.ucr.cjis.gov/">FBI Crime Data Explorer</a>. ' +
      'Officers are from the FBI police employee data. Rates compare poorly across cities where people commute in or ' +
      'report differently, and the FBI itself warns against ranking cities by them. ' +
      'New York’s counting changed in 2023, which adds to the rise in car theft and hides part of the fall in ' +
      'burglary. Jacksonville’s counts come from its Sheriff’s Office for some crimes and changed method in 2021, so ' +
      'its change since 2019 is not a clean trend. Columbus says about a decade of its reports never reached the ' +
      'FBI, so its assault figures are too low. Its own Crime page uses the police department’s figures, covers ' +
      'January to September and leaves out petty theft, so its change is smaller. ' +
      'Missing or clearly incomplete FBI figures were replaced with the police department’s own where comparable, ' +
      'including Chicago’s murders and aggravated assaults since 2022. ' +
      'Others show No data.',
    'Lines on the chart over time mark when a mayor took office, not cause; courts, counties and states decide much of this.',
  ],
};
