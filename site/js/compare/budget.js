// Spending, debt and property tax per resident.
import { dataset, cityNames, lastIndex, stateSchools } from '../cities.js';
import { formatChange, formatDollars } from '../lib/format.js';

const newYork = dataset.money['new-york'];
const FIRST_YEAR = newYork.y0;
const BASE_INDEX = 2013 - FIRST_YEAR;
const LAST_INDEX = lastIndex(newYork.v.schools);
const LAST_YEAR = FIRST_YEAR + LAST_INDEX;
const PARTS = ['schools', 'hospitals', 'health', 'police', 'fire', 'housing', 'parks'];
const groupKeys = dataset.groups.map(([key]) => 'g:' + key);

// Totals have their own quality flags. The interest group (g:debt) is distinct from debt owed.
function itemsFor(key) {
  if (key === 'total' || key === 'nohosp') return null;
  if (key.startsWith('i:')) return [key.slice(2)];
  return dataset.items.filter(([, , group]) => group === key.slice(2)).map(([item]) => item);
}

function amount(id, key, index) {
  const money = dataset.money[id];
  if (!money?.v || !Object.keys(money.v).length) return null;
  if (stateSchools(id) && (key === 'i:schools' || (key === 'g:edu' && !money.v.college[index])))
    return null;
  if (key === 'debt') return money.debt[index];
  if (key === 'property') return money.rev.property[index];
  const items = itemsFor(key);
  if (items?.some((item) => money.v[item][index] == null)) return null;
  const included =
    items ||
    dataset.items.map(([item]) => item).filter((item) => key !== 'nohosp' || item !== 'hospitals');
  return included.reduce((total, item) => total + money.v[item][index], 0);
}

// The total split by type, each type adding the items it has, as the total does.
function bands(id) {
  const money = dataset.money[id];
  return dataset.groups.map(([key, , color]) => [
    color,
    dataset.items
      .filter(([, , group]) => group === key)
      .reduce((sum, [item]) => sum + (money.v[item][LAST_INDEX] ?? 0), 0),
  ]);
}

function doubtful(id, key, index) {
  const flags = dataset.doubt?.[id];
  const year = FIRST_YEAR + index;
  if (key === 'property') return flags?.rev?.property?.includes(year);
  if (key === 'debt') return false;
  return (itemsFor(key) || ['total']).some((item) => flags?.items?.[item]?.includes(year));
}

function breaks(id, key) {
  if (key === 'debt') return [];
  const items = key === 'property' ? ['rev:property'] : itemsFor(key) || ['total'];
  return items.map((item) => dataset.breaks?.[id]?.[item]).filter((year) => year != null);
}

function exclusion(id, key) {
  if (doubtful(id, key, LAST_INDEX)) return dataset.doubt[id].note;
  if (key === 'debt' || key === 'property') return '';
  const flags = dataset.noRank?.[id];
  return (itemsFor(key) || ['total']).some((item) => flags?.items.includes(item)) ? flags.note : '';
}

function spendingChange(id, key) {
  const year = breaks(id, key).find((year) => 2013 < year && year <= LAST_YEAR);
  const uncertain = doubtful(id, key, BASE_INDEX) || doubtful(id, key, LAST_INDEX);
  const reason = year ? `Counted a new way from ${year}, so the years can’t be compared. ` : '';
  const why = reason + ((uncertain && dataset.doubt[id].note) || '');
  if (why) return { text: '–', tone: 'mute', why };
  const latest = amount(id, key, LAST_INDEX);
  const base = amount(id, key, BASE_INDEX);
  if (latest == null || !base) return { text: '–', tone: 'mute' };
  return { text: formatChange(latest / base - 1) };
}

function budgetMeasure(key, name, group, heading = name) {
  const isType = key.startsWith('g:') || key.startsWith('i:');
  return {
    key,
    name,
    group,
    heading: heading + ' per resident, ' + LAST_YEAR,
    unit: 'Per resident, ' + LAST_YEAR,
    source: isType ? 'compare.budget.type' : 'compare.budget.total',
    format: formatDollars,
    value: (id) => amount(id, key, LAST_INDEX) ?? null,
    missingFor: (id) =>
      (key === 'i:schools' || key === 'g:edu') && stateSchools(id) ? 'State-run' : '',
    bands: key === 'total' ? bands : undefined,
    exclusion: (id) => exclusion(id, key),
    change: { label: 'Since 2013', forCity: (id) => spendingChange(id, key) },
    trend: {
      title: `${name}, ${FIRST_YEAR} to ${LAST_YEAR}`,
      firstYear: FIRST_YEAR,
      lastYear: LAST_YEAR,
      value: (id, year) =>
        doubtful(id, key, year - FIRST_YEAR) ? null : (amount(id, key, year - FIRST_YEAR) ?? null),
      breaks: (id) => breaks(id, key),
      format: formatDollars,
      unit: 'per resident',
      fromZero: true,
      at: 0,
    },
  };
}

export const budget = {
  first: ['total', 'g:edu'],
  strips: '<span data-src="compare.budget.type">Spending, debt and property tax</span>',
  rows: ['total', ...groupKeys, 'debt', 'property'],
  measures: [
    budgetMeasure('total', 'Total spending', '', 'Local spending'),
    budgetMeasure('nohosp', 'Total without hospitals', '', 'Spending without hospitals'),
    ...dataset.groups.map(([key, name]) => budgetMeasure('g:' + key, name, 'Type')),
    ...PARTS.map((key) =>
      budgetMeasure('i:' + key, dataset.items.find(([item]) => item === key)[1], 'Part of a type'),
    ),
    budgetMeasure('debt', 'Debt', 'Borrowing and taxes'),
    budgetMeasure('property', 'Property tax', 'Borrowing and taxes'),
  ],
  tables: [
    ['Totals and types', ['total', 'nohosp', ...groupKeys]],
    [
      'Parts of a type, debt and property tax',
      [...PARTS.map((key) => 'i:' + key), 'debt', 'property'],
    ],
  ],
  notes: [
    'Spending is per resident in 2024 dollars. Change since 2013 is after inflation.',
    'A change shows – where a figure is counted a new way between the two years or one of the years is doubtful, ' +
      'and lines over time break there. The median’s line breaks in a year when several cities are first counted a ' +
      'new way, and part of its rise after that is the new counting. ' +
      'Doubtful figures are listed without a rank. Hover a city to see why. ' +
      'Total spending is counted a new way in ' +
      Object.entries(dataset.breaks || {})
        .filter(([id, years]) => cityNames[id] && years.total)
        .map(([id, years]) => cityNames[id] + ' (' + years.total + ')')
        .join(', ') +
      '.',
    ...Object.entries(dataset.doubt || {})
      .filter(([id]) => cityNames[id])
      .map(([id, flag]) => cityNames[id] + ': ' + flag.note),
    ...Object.entries(dataset.noRank || {})
      .filter(([id]) => cityNames[id])
      .map(([id, flag]) => cityNames[id] + ': ' + flag.note),
    'Hospital spending can serve patients from outside the city, so the total without hospitals compares better.',
    'Our calculation from the <a href="https://www.census.gov/programs-surveys/gov-finances.html">U.S. ' +
      'Census Bureau’s individual unit files</a>, with its Historical Finance Database for 2006 to 2011. ' +
      'Each figure is the city government plus its residents’ share of the county, school, college and special ' +
      'districts that serve them, shares by where people live. It counts direct spending, so nothing is counted ' +
      'twice, and leaves out power, water, transit and pensions. ' +
      'Dollars are 2024 dollars per resident, using Census population estimates and the consumer price index.',
    'Lines on the chart over time mark when a mayor took office, not cause; counties, school districts and states decide much of this.',
  ],
};
