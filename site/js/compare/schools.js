// School spending, students and test results.
import { prices, dating, pupils, povertyFigures } from '../observations.js';
import { dataset, lastIndex, areaId } from '../cities.js';
import { signedNumber, formatDollars } from '../lib/format.js';
import { allCities } from './selection.js';
import { priceChange, priceTrend } from './prices.js';
import { oneDecimal, wholePercent } from './values.js';

const tests = dataset.tests;
const LATEST = tests.years.length - 1;
const BASE = tests.years.indexOf(2019);
const CONFIDENCE_95 = 1.96;
const results = (id) => dataset.schools[id]?.test;
const testIndex = (id, key) => lastIndex(results(id)?.[key] || []);
const formatScore = (value) => String(Math.round(value));

function testYear(id, key) {
  const index = testIndex(id, key);
  return index === LATEST ? '' : tests.years[index];
}

// Earlier results remain visible but don't enter the latest ranking.
function testResults(key, title, format) {
  return {
    test: true,
    useCityYear: true,
    points: true,
    format,
    value: (id) => results(id)?.[key][testIndex(id, key)] ?? null,
    yearLabel: (id) => testYear(id, key),
    exclusion: (id) => (testYear(id, key) ? 'No ' + tests.years[LATEST] + ' result.' : ''),
    exclusionLabel: 'earlier test',
    reference: ['U.S. average', tests.national[key][LATEST]],
    trend: {
      title,
      firstYear: 2003,
      lastYear: 2024,
      value: (id, year) => results(id)?.[key][tests.years.indexOf(year)] ?? null,
      format,
      unit: '',
      at: 0.15,
      // A level, so its median breaks when many districts join the sample.
      level: true,
      solid: 2,
      dotted: 3,
      missing: 'no test scores',
    },
  };
}

function scoreChange(id) {
  const { avg: averages, se: standardErrors } = results(id);
  if (averages[LATEST] == null) return null;
  if (averages[BASE] == null) return { text: '–', tone: 'mute' };
  const difference = averages[LATEST] - averages[BASE];
  const margin = CONFIDENCE_95 * Math.hypot(standardErrors[LATEST], standardErrors[BASE]);
  let tone = difference > 0 ? 'low' : 'hea';
  if (Math.abs(difference) <= margin) tone = 'mute';
  return { text: signedNumber(difference), tone };
}

function localSpending(id) {
  const spending = prices.school.value(id);
  const level = dataset.schools[id]?.price;
  return spending == null || !level ? null : spending / (level / 100);
}

// Local prices and students per teacher have only one observation.
const spendingTrend = {
  ...priceTrend('school', 'Spending per student', 2013, 2024, formatDollars, 'per student', 0),
  source: 'compare.schools.table',
};

export const schools = {
  first: ['sp', 'score'],
  strips: '<span data-src="compare.schools.table">All measures</span>',
  measures: [
    {
      key: 'sp',
      name: 'Spending per student',
      heading: 'School spending per student, 2024',
      unit: 'Dollars per student, 2024',
      source: 'compare.schools.spending',
      format: formatDollars,
      ...dating(prices.school, 2024),
      value: prices.school.value,
      change: priceChange('school', 2024),
      trend: spendingTrend,
    },
    {
      key: 'adj',
      name: 'Spending at local prices',
      heading: 'School spending at local prices, 2024',
      unit: 'Dollars per student, 2024',
      source: 'compare.schools.spending',
      format: formatDollars,
      ...dating(prices.school, 2024),
      value: localSpending,
      trend: spendingTrend,
    },
    {
      key: 'teach',
      name: 'Teaching per student',
      heading: 'Teaching spending per student, 2024',
      unit: 'Dollars per student, 2024',
      source: 'compare.schools.table',
      format: formatDollars,
      ...dating(prices.teach, 2024),
      value: prices.teach.value,
      change: priceChange('teach', 2024),
      trend: priceTrend(
        'teach',
        'Teaching per student',
        2013,
        2024,
        formatDollars,
        'per student',
        0,
      ),
    },
    {
      key: 'pup',
      name: 'Students per teacher',
      heading: 'Students per teacher',
      unit: 'Students per teacher',
      source: 'compare.schools.table',
      format: oneDecimal,
      value: (id) => dataset.schools[id]?.pupils ?? null,
      ...dating(pupils),
      trend: spendingTrend,
    },
    {
      key: 'pov',
      name: 'Child poverty',
      heading: 'Children in poverty',
      unit: 'Children aged 5 to 17',
      source: 'compare.schools.table',
      format: wholePercent,
      points: true,
      ...dating(povertyFigures),
      value: povertyFigures.value,
      trend: {
        title: 'Child poverty, 2013 to ' + povertyFigures.newest,
        firstYear: 2013,
        lastYear: povertyFigures.newest,
        value: (id, year) => dataset.schools[id]?.poverty?.[year - 2013] ?? null,
        format: wholePercent,
        unit: 'of children aged 5 to 17',
        fromZero: true,
        at: 0.5,
      },
    },
    {
      key: 'score',
      name: 'Test score',
      heading: 'Average test score, 2024',
      unit: 'Average score, 2024',
      source: 'compare.schools.scores',
      ...testResults('avg', 'Average test score, 2003 to 2024', formatScore),
      noZero: true,
      margin: (id) => CONFIDENCE_95 * results(id).se[testIndex(id, 'avg')],
      tied: (id) => tests.same[id] || [],
      change: { label: 'Since 2019', points: true, forCity: scoreChange },
    },
    {
      key: 'basic',
      name: 'At or above Basic',
      heading: 'Students at or above Basic, 2024',
      unit: 'Share of students, 2024',
      source: 'compare.schools.scores',
      ...testResults('basic', 'Students at or above Basic, 2003 to 2024', wholePercent),
    },
  ],
  notes: [
    'Test scores are from the <a href="https://www.nationsreportcard.gov/">National Assessment of Educational ' +
      'Progress</a>, Trial Urban District Assessment: a sample of students in grades 4 and 8. ' +
      allCities.filter((id) => areaId(id, 'schools') === id && results(id)?.avg[LATEST] != null)
        .length +
      ' of these cities took part in 2024. Earlier scores are shown with their year and left out of the ranking. ' +
      'The score is the average of four tests (math and reading, grades 4 and 8). ' +
      'A scale score has no meaningful zero, so the axes do not start at zero. ' +
      'Bars show the margin of error; cities whose scores differ by less than the margin of error are marked as tied. ' +
      'A change since 2019 is grey when it is within the margin of error.',
    'Which schools count differs by city. Charter schools are included only when the district is accountable for ' +
      'them, so some trends are not like with like (see each city’s page). ' +
      'Scores closely follow family income, so they do not measure schools alone. ' +
      'So few cities cannot show that spending or poverty causes a score, and the chart does ' +
      'not draw a trend line.',
    'Each Schools page names the district or districts that serve the city. Figures for several districts are averaged. ' +
      'Current spending per student comes from the <a href="https://www.census.gov/programs-surveys/school-finances.html">Census ' +
      'Bureau, Annual Survey of School System Finances</a>, 2024. ' +
      'Its change since 2019 is after inflation. New York’s own Costs page uses the city’s figure and a later year, ' +
      'so it differs. Local prices are from the <a href="https://www.bea.gov/data/prices-inflation/regional-price-parities-state-and-metro-area">Bureau ' +
      'of Economic Analysis</a>, for the whole metropolitan area (Dallas and Fort Worth share one); spending at ' +
      'local prices is spending divided by price over 100, using the 2024 price level.',
    'Child poverty is the share of children aged 5 to 17 in poverty in the school district, from the Census ' +
      'Bureau’s Small Area Income and Poverty Estimates. Students per teacher is from the National Center for ' +
      'Education Statistics. Each figure shows its year. New York’s is the sum of its ' +
      '32 geographic districts and is the least certain.',
    'Charts of spending over time are in 2024 dollars. Dotted lines bridge 2020 and 2021, when no test was given. ' +
      'Spending at local prices and students per teacher have one year only, so the chart beside them shows spending ' +
      'per student. Lines on charts over time mark when a mayor took office, not cause; most school decisions are ' +
      'made by school districts and states.',
  ],
};
