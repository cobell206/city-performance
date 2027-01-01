// School and bus prices compared across cities at each city's last reported year.
import { prices } from '../../observations.js';
import { cityCount, countCities, rankOf, stripValue } from '../../cities.js';
import { formatDollars, ordinal } from '../../lib/format.js';
import { drawStrip, tallStrip } from '../../lib/strips.js';
const METRICS = {
  school: {
    label: 'School spending',
    subtitle: 'per student, 2024',
    unit: 'per student',
    format: formatDollars,
  },
  bus: {
    label: 'Bus cost',
    subtitle: 'per trip, 2025',
    unit: 'per trip',
    format: (value) => '$' + value.toFixed(2),
  },
};

export function comparisonCard(id) {
  const strips = Object.entries(METRICS)
    .filter(([key]) => prices[key].value(id) != null)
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
  const info = prices[key];
  const value = info.ranked(info.value);
  const rank = svg.parentElement.querySelector('.ck-rk');
  const subtitle = svg.parentElement.querySelector('small');
  subtitle.textContent = metric.subtitle.replace(/\d{4}/, info.year(id));
  const name = metric.label + ' ' + subtitle.textContent;
  drawStrip(
    svg,
    id,
    { ...metric, name, value: stripValue(id, info.area, info.value, value), range: 'peers' },
    tallStrip,
  );
  rank.textContent = info.exclusion(id)
    ? '–'
    : ordinal(rankOf(id, value)) + ' of ' + countCities(value);
}

export function drawStrips(root, id) {
  for (const svg of root.querySelectorAll('.ck-sv')) drawPriceStrip(svg, id);
}
