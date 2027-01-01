// Spending and revenue compared with other cities.
import { countCities, dataset, rankOf, stateSchools } from '../../cities.js';
import { formatDollars, ordinal } from '../../lib/format.js';
import { drawStrip, compactStrip } from '../../lib/strips.js';
import {
  FIRST_YEAR,
  selection,
  totalSpending,
  doubtful,
  revenueDoubtful,
  unranked,
} from './data.js';

function measures() {
  const { year } = selection;
  const k = year - FIRST_YEAR;
  return [
    {
      name: 'Total spending',
      value: (city) =>
        doubtful(city, 'total', year) || unranked(city, 'total') ? null : totalSpending(city, k),
    },
    {
      name: 'Police',
      value: (city) =>
        doubtful(city, 'police', year) ? null : dataset.money[city]?.v?.police?.[k],
    },
    {
      name: 'Schools',
      value: (city) =>
        doubtful(city, 'schools', year) || unranked(city, 'schools')
          ? null
          : dataset.money[city]?.v?.schools?.[k],
    },
    { name: 'Debt', value: (city) => dataset.money[city]?.debt?.[k] },
    {
      name: 'Property tax',
      value: (city) =>
        revenueDoubtful(city, 'rev:property', year)
          ? null
          : dataset.money[city]?.rev?.property?.[k],
    },
  ];
}

export function comparisonRows(id) {
  return measures()
    .map(({ name, value }, i) => {
      if (name === 'Schools' && stateSchools(id))
        return '<div class="cm-s"><span>Schools</span><span>State-run</span></div>';
      if (value(id) == null) return '';
      const rank = rankOf(id, value);
      return `<div class="cm-s"><span>${name}</span><svg class="cm-sv" data-k="${i}" role="img"></svg>
 <span class="cm-rk">${rank ? ordinal(rank) + ' of ' + countCities(value) : ''}</span></div>`;
    })
    .join('');
}

export function drawComparisons(root, id) {
  const metrics = measures();
  let width = 0;
  for (const svg of root.querySelectorAll('.cm-sv')) {
    if (!svg.clientWidth) continue;
    width = svg.clientWidth;
    const { name, value } = metrics[+svg.dataset.k];
    drawStrip(
      svg,
      id,
      {
        range: 'positive',
        name: name + ' per resident',
        value,
        format: formatDollars,
        unit: 'per resident',
      },
      { ...compactStrip, labelClass: 'cm-e' },
    );
  }
  return width;
}
