// School spending, cost per trip and average pay.
import { dataset, lastIndex } from '../cities.js';
import { formatDollars } from '../lib/format.js';
import { price, priceSeries, priceChange, priceTrend } from './prices.js';

const dollarsAndCents = (value) => '$' + value.toFixed(2);

function trip(key, name, year) {
  return {
    key,
    name,
    group: 'Transit',
    heading: name + ', ' + year,
    unit: 'Per trip, ' + year,
    source: 'compare.costs.' + (key === 'rail' ? 'train' : key),
    format: dollarsAndCents,
    value: (id) => price(key, id, year),
    change: priceChange(key, year),
    trend: priceTrend(key, name, 2015, year, dollarsAndCents, 'per trip', 0.5),
  };
}

function wage(key, occupation) {
  const series = priceSeries(key);
  const payYear = (id) => series.y0 + lastIndex(series.v[id] || []);
  const name = occupation + ' pay';
  return {
    key,
    name,
    group: 'Average pay',
    heading: `Average ${occupation.toLowerCase()} pay, 2025`,
    useCityYear: true,
    yearLabel: (id) => (payYear(id) === 2025 ? '' : payYear(id)),
    unit: 'Average pay, latest year',
    source: 'compare.costs.pay',
    format: formatDollars,
    value: (id) => (id === 'san-jose' ? null : price(key, id, payYear(id))),
    trend: priceTrend(key, name, 2017, 2025, formatDollars, 'average pay', 0.2),
  };
}

export const costs = {
  first: ['school', 'bus'],
  newYork: 'cost-per-person',
  strips: '<span data-src="costs.services">All costs</span>',
  measures: [
    {
      key: 'school',
      name: 'School spending per student',
      group: 'Schools',
      heading: 'School spending per student, 2024',
      unit: 'Per student, 2024',
      source: 'compare.costs.school',
      format: formatDollars,
      value: (id) => dataset.costs.school.v[id][2024 - dataset.costs.school.y0],
      change: priceChange('school', 2024),
      trend: priceTrend(
        'school',
        'School spending per student',
        2013,
        2024,
        formatDollars,
        'per student',
        0,
      ),
    },
    trip('bus', 'Bus cost per trip', 2025),
    trip('rail', 'Train cost per trip', 2025),
    wage('police', 'Police officer'),
    wage('fire', 'Firefighter'),
    wage('worker', 'City worker'),
  ],
  notes: [
    'School figures are current spending in the district shown on each Schools page (Phoenix, San Jose, ' +
      'Indianapolis and Bakersfield are an average of the districts based there), from the <a ' +
      'href="https://www.census.gov/programs-surveys/school-finances.html">Census Annual Survey of School System ' +
      'Finances</a>. The summary table repeats Chicago’s 2024 figure for San Diego by mistake, so San Diego’s is ' +
      'worked out from the district file. New York’s own Costs page uses the city’s figures and a later year, so ' +
      'it differs slightly.',
    'Bus cost is operating cost divided by trips for the main transit agency, from the <a href="https://www.transit.dot.gov/ntd">National ' +
      'Transit Database</a>.',
    'Train trip is operating cost per trip for the main rail system, subway and light rail only (not available for ' +
      'San Antonio and Fort Worth). San Jose’s pay is left out because its figures look wrong. ' +
      'Average pay is March pay times 12 for full-time police officers, firefighters and all city workers, from the ' +
      'Census Bureau’s Annual Survey of Public Employment and Payroll. ' +
      'It includes overtime and back pay, so a busy month or a new contract can lift it. ' +
      'Austin’s police pay has been unusually high since 2023, and the survey doesn’t say why. ' +
      'Jacksonville’s 2025 pay is the Census Bureau’s estimate. ' +
      'Changes are after inflation, using the national price index from the Bureau of Labor Statistics.',
    'Charts over time are after inflation, in the dollars of their last year. Lines mark when a mayor took office, not cause.',
  ],
};
