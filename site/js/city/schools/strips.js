// School measures ranked among cities with figures.
import { prices, pupils, povertyFigures } from '../../observations.js';
import { countCities, rankOf, areaValue, stripValue } from '../../cities.js';
import { formatDollars, ordinal } from '../../lib/format.js';
import { drawStrip, tallStrip } from '../../lib/strips.js';
import {
  adjustedSpending,
  formatPercent,
  formatScore,
  poverty,
  pupilsPerTeacher,
  REPORT_YEAR,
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
    info: prices.school,
    value: spendingPerStudent,
    format: formatDollars,
    unit: 'per student',
  },
  {
    name: 'Price-adjusted spending',
    detail: 'at local prices, 2024',
    info: prices.school,
    value: adjustedSpending,
    format: formatDollars,
    unit: 'per student, adjusted',
  },
  {
    name: 'Child poverty',
    detail: 'children aged 5 to 17, 2024',
    info: povertyFigures,
    value: poverty,
    format: formatPercent,
    unit: 'of children in poverty',
  },
  {
    name: 'Students per teacher',
    detail: 'fall 2024',
    info: pupils,
    value: pupilsPerTeacher,
    format: (value) => value.toFixed(1),
    unit: 'students per teacher',
  },
].map((measure) => ({
  ...measure,
  ranked: measure.info ? measure.info.ranked(measure.value) : areaValue(measure.value, 'schools'),
}));

export function stripsHtml(id) {
  return measures
    .map(({ name, detail, value, info, ranked }, k) => {
      if (value(id) == null) return '';
      const year = info?.year(id);
      const rank = rankOf(id, ranked);
      const subtitle = year && year !== REPORT_YEAR ? detail.replace('2024', year) : detail;
      return `<div class="cs-s">
<span>${name}<small>${subtitle}</small></span>
<svg class="cs-sv" data-k="${k}" role="img"></svg>
<span class="cs-rk">${rank ? ordinal(rank) + ' of ' + countCities(ranked) : '–'}</span>
</div>`;
    })
    .join('');
}

export function drawStrips(root, id) {
  for (const svg of root.querySelectorAll('.cs-sv')) {
    const measure = measures[+svg.dataset.k];
    drawStrip(
      svg,
      id,
      {
        ...measure,
        value: stripValue(id, 'schools', measure.value, measure.ranked),
        range: 'peers',
      },
      { ...tallStrip, indent: '' },
    );
  }
}
