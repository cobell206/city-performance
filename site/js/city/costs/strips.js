// School and bus prices compared across cities at each city's last reported year.
import { cityCount, lastIndex, rankOf } from '../../cities.js';
import { formatDollars, ordinal } from '../../lib/format.js';
import { drawStrip, tallStrip } from '../../lib/strips.js';
import { FIRST_YEAR, SCHOOL_END, price, priceSeries } from './prices.js';
const METRICS = {
  school: {
    label: 'School spending',
    subtitle: 'per student, 2024',
    end: SCHOOL_END,
    unit: 'per student',
    format: formatDollars,
  },
  bus: {
    label: 'Bus cost',
    subtitle: 'per trip, 2025',
    end: 2025 - FIRST_YEAR,
    unit: 'per trip',
    format: (value) => '$' + value.toFixed(2),
  },
};

function latest(key, id) {
  const values = priceSeries(price(key), id);
  return lastIndex(values.slice(0, METRICS[key].end + 1));
}

export function comparisonCard(id) {
  const strips = Object.entries(METRICS)
    .filter(([key]) => latest(key, id) >= 0)
    .map(
      ([key, metric]) =>
        `<div class="ck-s"><span>${metric.label}<small>${metric.subtitle}</small></span>
 <svg class="ck-sv" data-k="${key}" role="img"></svg><span class="ck-rk"></span></div>`,
    )
    .join('');
  if (!strips) return '';
  return `<div class="card s12"><div class="hd2">
 <h2 data-src="costs.compare">Compared with the other ${cityCount - 1}</h2></div>
 <div class="ck-sl">${strips}</div></div>`;
}

function drawPriceStrip(svg, id) {
  const width = svg.clientWidth;
  if (!width) return;
  const key = svg.dataset.k;
  const metric = METRICS[key];
  const value = (city) => priceSeries(price(key), city)[latest(key, city)] ?? null;
  const rank = svg.parentElement.querySelector('.ck-rk');
  const subtitle = svg.parentElement.querySelector('small');
  const index = latest(key, id);
  if (subtitle && index >= 0)
    subtitle.textContent = metric.subtitle.replace(/\d{4}/, FIRST_YEAR + index);
  const name = metric.label + ' ' + subtitle.textContent;
  const count = drawStrip(svg, id, { ...metric, name, value, range: 'peers' }, tallStrip);
  rank.textContent = count ? ordinal(rankOf(id, value)) + ' of ' + count : '–';
}

export function drawStrips(root, id) {
  for (const svg of root.querySelectorAll('.ck-sv')) drawPriceStrip(svg, id);
}
