// School measures ranked among cities with figures.
import { countCities, rankOf } from '../../cities.js';
import { formatDollars, ordinal } from '../../lib/format.js';
import { drawStrip, tallStrip } from '../../lib/strips.js';
import {
  adjustedSpending,
  formatPercent,
  formatScore,
  poverty,
  pupilsPerTeacher,
  REPORT_YEAR,
  school,
  score,
  spendingPerStudent,
} from './data.js';

const measures = [
  {
    name: 'Average test score',
    detail: '2024',
    value: score,
    format: formatScore,
    unit: 'average score',
  },
  {
    name: 'Spending per student',
    detail: '2024',
    value: spendingPerStudent,
    format: formatDollars,
    unit: 'per student',
  },
  {
    name: 'Price-adjusted spending',
    detail: 'at local prices, 2024',
    value: adjustedSpending,
    format: formatDollars,
    unit: 'per student, adjusted',
  },
  {
    name: 'Child poverty',
    detail: 'children aged 5 to 17, 2024',
    value: poverty,
    format: formatPercent,
    unit: 'of children in poverty',
  },
  {
    name: 'Students per teacher',
    detail: 'fall 2024',
    value: pupilsPerTeacher,
    format: (value) => value.toFixed(1),
    unit: 'students per teacher',
  },
];

export function stripsHtml(id) {
  return measures
    .map(({ name, detail, value }, k) => {
      if (value(id) == null) return '';
      const year = school(id).pupilsYear;
      const subtitle =
        value === pupilsPerTeacher && year && year !== REPORT_YEAR ? 'fall ' + year : detail;
      return `<div class="cs-s">
<span>${name}<small>${subtitle}</small></span>
<svg class="cs-sv" data-k="${k}" role="img"></svg>
<span class="cs-rk">${ordinal(rankOf(id, value))} of ${countCities(value)}</span>
</div>`;
    })
    .join('');
}

export function drawStrips(root, id) {
  for (const svg of root.querySelectorAll('.cs-sv')) {
    drawStrip(
      svg,
      id,
      { ...measures[+svg.dataset.k], range: 'peers' },
      { ...tallStrip, indent: '' },
    );
  }
}
