// City rankings for reported offenses and sworn officers.
import { cityCount, cityNote, countCities, dataset, lastIndex, rankOf } from '../../cities.js';
import { formatNumber, ordinal } from '../../lib/format.js';
import { drawStrip, compactStrip } from '../../lib/strips.js';
import { LAST_YEAR, officers, reportedRate } from './data.js';

function formatRate(value) {
  if (value == null) return '–';
  if (value >= 100) return formatNumber(value);
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

function latestOfficers(id) {
  const values = officers(id);
  if (!values || cityNote(id, 'crime').excludeOfficers) return null;
  const k = lastIndex(values);
  return k < 0 ? null : values[k];
}

function measures(id, note) {
  const rows = dataset.offenses.map(([key, name]) => ({
    name: key === 'HOM' && note.homicides ? 'Homicide' : name,
    value: (city) => reportedRate(city, key),
    unit: 'per 100,000',
  }));
  const values = officers(id);
  const year = values ? dataset.officers.y0 + lastIndex(values) : 0;
  rows.push({
    name: 'Officers',
    value: latestOfficers,
    unit: 'per 10,000',
    detail: 'per 10,000' + (year && year !== LAST_YEAR ? ', ' + year : ''),
  });
  return rows;
}

function stripRow(id, measure, k) {
  const { name, value, detail } = measure;
  if (value(id) == null) return '';
  const rank = rankOf(id, value);
  const label = rank ? `${ordinal(rank)} of ${countCities(value)}` : '';
  return `<div class="cc-s">
<span>${name}${detail ? ` <small>${detail}</small>` : ''}</span>
<svg class="cc-sv" data-k="${k}" role="img"></svg>
<span class="cc-rk">${label}</span>
</div>`;
}

export function comparison(id, note) {
  const strips = measures(id, note);
  const rows = strips.map((measure, k) => stripRow(id, measure, k));
  const html = `<div class="card s12">
<div class="hd2">
<h2 data-src="crime.compare">Compared with the other ${cityCount - 1}</h2>
<span class="aux">Reports per 100,000 residents, ${LAST_YEAR}</span>
</div>
<div class="cc-sl">${rows.join('')}</div>
</div>`;
  return { html, strips };
}

export function drawStrips(root, id, strips) {
  for (const svg of root.querySelectorAll('.cc-sv')) {
    const { name, unit, value } = strips[+svg.dataset.k];
    drawStrip(
      svg,
      id,
      { range: 'positive', name: name + ' ' + unit, unit, value, format: formatRate },
      { ...compactStrip, labelClass: 'cc-e', indent: '' },
    );
  }
}
