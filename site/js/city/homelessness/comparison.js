// Rankings and dot strips for areas with comparable figures.
import {
  areaValue,
  countCities,
  dataset,
  homelessBaseline,
  homelessRate,
  outsideShare,
  latestFullCount,
  rankOf,
  lastIndex,
} from '../../cities.js';
import { formatNumber, ordinal, signedPercent } from '../../lib/format.js';
import { drawStrip, compactStrip } from '../../lib/strips.js';
import {
  LAST_YEAR,
  BASE_YEAR,
  OUTCOME_START,
  OUTCOME_END,
  OUTCOMES,
  percent,
  total,
  crosses,
  serviceData,
  peers,
  otherCount,
} from './data.js';

function changeSinceBase(id) {
  const count = latestFullCount(id);
  const base = homelessBaseline(id);
  if (!count || !base || crosses(id, base[0], count[0])) return null;
  return (total(count) / total(base) - 1) * 100;
}

function yearSuffix(id) {
  const count = latestFullCount(id);
  return count && count[0] !== LAST_YEAR ? ` (${count[0]})` : '';
}

function outcomeMetric({ key, name, format }) {
  return {
    name,
    format,
    value: (id) => {
      const values = serviceData(id)?.[key];
      return values ? (values[lastIndex(values)] ?? null) : null;
    },
    unit: (id) => {
      const k = lastIndex(serviceData(id)[key]);
      const year = OUTCOME_START + k;
      return name.toLowerCase() + (k >= 0 && year !== OUTCOME_END ? ` (${year})` : '');
    },
  };
}
const changeBaseYear = (id) => homelessBaseline(id)?.[0] ?? BASE_YEAR;
const metricName = ({ name }, id) => (typeof name === 'function' ? name(id) : name);

const METRICS = [
  {
    name: 'People per 10,000 residents',
    value: (id) => (dataset.homeless[id]?.pop ? homelessRate(id, total) : null),
    format: (value) => (value >= 100 ? formatNumber(value) : value.toFixed(1)),
    unit: (id) => 'per 10,000 residents' + yearSuffix(id),
  },
  {
    name: 'Share sleeping outside',
    value: (id) => outsideShare(latestFullCount(id)),
    format: percent,
    unit: (id) => 'sleeping outside' + yearSuffix(id),
  },
  {
    name: (id) => 'Change since ' + changeBaseYear(id),
    value: changeSinceBase,
    format: signedPercent,
    unit: (id) => 'since ' + changeBaseYear(id),
    range: 'signed',
  },
  ...OUTCOMES.slice(0, 3).map(outcomeMetric),
];

export function comparisonCard(id, funding) {
  const rows = METRICS.map((metric, i) => {
    const { value } = metric;
    if (value(id) == null) return '';
    const measure = areaValue(value, 'homeless');
    const rank = rankOf(id, measure);
    return `<div class="ch-s"><span>${metricName(metric, id)}</span><svg class="ch-sv2" data-k="${i}" role="img"></svg>
 <span class="ch-rk">${rank ? ordinal(rank) + ' of ' + countCities(measure) : '–'}</span></div>`;
  }).join('');
  return `<div class="card ${funding ? 's7' : 's12'}"><div class="hd2">
 <h2 data-src="homelessness.compare">Compared with the other ${otherCount(id)}</h2>
 </div><div class="ch-sl">${rows}</div></div>`;
}

export function drawComparisons(root, id) {
  for (const svg of root.querySelectorAll('.ch-sv2')) {
    const metric = METRICS[+svg.dataset.k];
    drawStrip(
      svg,
      id,
      { ...metric, name: metricName(metric, id) },
      { ...compactStrip, labelClass: 'ch-e' },
      peers(id),
    );
  }
}
