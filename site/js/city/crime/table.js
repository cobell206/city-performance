// Offense histories and changes since 2019, last year and the same months a year ago.
import { crimeChangeReason, dataset, lastIndex } from '../../cities.js';
import { escapeHtml } from '../../lib/format.js';
import { mayorAt } from '../../lib/mayors.js';
import { hover } from '../../lib/ui.js';
import {
  AXIS_YEARS,
  BASELINE,
  change,
  changeColor,
  FIRST_YEAR,
  formatCount,
  LAST,
  YEAR_COUNT,
} from './data.js';
import { timelineTerms } from './mayors.js';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WIDTH = 200;
const HEIGHT = 32;
const PLOT_HEIGHT = 28;
const MUTED = 'style="color:var(--mute)"';
const axisLabels = AXIS_YEARS.map(
  (year) => `<i style="left:${((year - FIRST_YEAR) / LAST) * 100}%">${year}</i>`,
);

function monthLabel(period) {
  const { months, m: month, d: day } = period;
  if (!months) {
    if (day) return `January 1 to ${MONTHS[month - 1]} ${day}`;
    if (month > 1) return 'January to ' + MONTHS[month - 1];
    return 'January';
  }
  const spans = [];
  for (const number of months) {
    const last = spans.at(-1);
    if (last && number === last[1] + 1) last[1] = number;
    else spans.push([number, number]);
  }
  return spans
    .map(([start, end]) => MONTHS[start - 1] + (start === end ? '' : ' to ' + MONTHS[end - 1]))
    .join(', ');
}

function periodMayors(id, period) {
  const terms = dataset.mayors[id] || [];
  const { m: month, d: day } = period;
  const end = 2026 + (day ? (month - 1 + day / 31) / 12 : month / 12);
  return terms
    .filter(([, start], k) => start < end - 0.02 && (terms[k + 1]?.[1] ?? 1e4) > 2026.02)
    .map(([name]) => `<i class="cc-m26">${name}</i>`)
    .join('');
}

function periodTitle(note) {
  if (note.noMonths) return 'No 2026 figures';
  if (note.noComparison) return 'No comparison';
  return '2026 so far';
}

function tableHeader(id, note, k, period, label) {
  const mayors = period ? periodMayors(id, period) : '';
  const subtitle = period ? `<span class="aux">2026 so far: ${label}</span>` : '';
  return `<div class="hd2">
<h2 data-src="crime.bycrime">By crime</h2>
${subtitle}
</div>
<div class="cc-r cc-h">
<span></span>
<span class="cc-mn" aria-hidden="true"></span>
<span>${FIRST_YEAR + k}</span>
<span>${k ? 'Since ' + (k > BASELINE + 1 ? 2019 : FIRST_YEAR + k - 1) : ''}</span>
<span class="cc-f">${k > BASELINE + 1 ? 'Since ' + (FIRST_YEAR + k - 1) : ''}</span>
<span>${mayors}${periodTitle(note)}</span>
</div>`;
}

function sparkSegment(points, color) {
  const start = points[0].split(',')[0];
  const end = points.at(-1).split(',')[0];
  const path = 'M' + points.join('L');
  const fill =
    points.length > 1
      ? `<path d="${path}L${end},${HEIGHT}L${start},${HEIGHT}Z" fill="var(--${color})" opacity=".14"/>`
      : '';
  return `${fill}<path d="${path}${points.length < 2 ? 'h0' : ''}" fill="none" stroke="var(--${color})"
 stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
}

function sparkPaths(id, key, values, active) {
  const start = (dataset.crime[id].crimeStart ?? FIRST_YEAR) - FIRST_YEAR;
  const skipLast = crimeChangeReason(id, key, FIRST_YEAR + LAST - 1, FIRST_YEAR + LAST);
  const max = Math.max(...values.filter((value) => value != null), 1);
  const color =
    active > BASELINE && !crimeChangeReason(id, key, FIRST_YEAR + BASELINE, FIRST_YEAR + active)
      ? changeColor(values[active], values[BASELINE])
      : 'mute';
  function segment(start, end, tone) {
    const points = [];
    for (let k = start; k <= end; k++) {
      const x = (k / LAST) * WIDTH;
      const y = HEIGHT - 1 - (values[k] / max) * PLOT_HEIGHT;
      points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return sparkSegment(points, tone);
  }
  let svg = '';
  let k = 0;
  while (k < YEAR_COUNT) {
    if (values[k] == null) {
      k++;
      continue;
    }
    let end = k;
    while (
      end < LAST &&
      end + 1 !== start &&
      !(skipLast && end + 1 === LAST) &&
      values[end + 1] != null
    )
      end++;
    if (k < start) svg += '<g opacity=".4">';
    if (k < BASELINE) svg += segment(k, Math.min(end, BASELINE), 'mute');
    if (end >= BASELINE) svg += segment(Math.max(k, BASELINE), end, color);
    if (k < start) svg += '</g>';
    k = end + 1;
  }
  return svg;
}

function sparkMayors(id, first) {
  return timelineTerms(id)
    .filter((term) => term.line && term.fraction * LAST > first)
    .map((term) => {
      const x = (term.fraction * WIDTH).toFixed(1);
      return `<line x1="${x}" x2="${x}" y1="0" y2="${HEIGHT}" stroke="var(--mute)" vector-effect="non-scaling-stroke"/>`;
    })
    .join('');
}

function sparkline(id, { key, name, values }, index, k) {
  const first = values.findIndex((value) => value != null);
  const last = lastIndex(values);
  if (first < 0) return '<span class="cc-sp">No data</span>';
  const start = `${formatCount(values[first])} in ${FIRST_YEAR + first}`;
  const end = `${formatCount(values[last])} in ${FIRST_YEAR + last}`;
  return `<svg class="cc-sp" data-r="${index}" viewBox="0 0 ${WIDTH} ${HEIGHT}"
 preserveAspectRatio="none" role="img" aria-label="${escapeHtml(name)}: ${start}, ${end}">
<line x1="0" x2="${WIDTH}" y1="31.5" y2="31.5" stroke="var(--line)" vector-effect="non-scaling-stroke"/>
${sparkMayors(id, first)}${sparkPaths(id, key, values, k)}
</svg>`;
}

function annotation({ note, values }, k) {
  if (note || values[k] == null) return note || '';
  const known = values.filter((value) => value != null);
  if (values[k] === Math.min(...known)) return 'lowest year shown';
  if (values[k] === Math.max(...known)) return 'highest year shown';
  return '';
}

function changeCell(current, previous, attributes = '', baseline = false) {
  const text = change(current, previous);
  const missing = current == null || previous == null || (baseline && text == null);
  const tone = changeColor(current, previous);
  const style = missing ? MUTED : `style="color:color-mix(in srgb,var(--${tone}) 86%,var(--ink))"`;
  return `<b${attributes} ${style}>${text ?? '–'}</b>`;
}

function offenseRow(id, row, index, k, note, reasons) {
  const { name, values, period } = row;
  const subtitle = dataset.crime[id].crimeStart ? row.note : annotation(row, k);
  function annual(base, second = false) {
    const baseline = base === BASELINE && k > BASELINE + 1;
    const reason = crimeChangeReason(id, row.key, FIRST_YEAR + base, FIRST_YEAR + k);
    if (reason && !dataset.crime[id].crimeStart) reasons.add(reason);
    const style = second ? ' class="cc-f"' : '';
    const detail = reason || (!baseline && name === 'Burglary' && note.burglary);
    const attributes = style + (detail ? ` title="${escapeHtml(detail)}" tabindex="0"` : '');
    return changeCell(values[k], reason ? null : values[base], attributes, baseline);
  }
  return `<div class="cc-r">
<span>${name}${subtitle ? `<small>${subtitle}</small>` : ''}</span>
${sparkline(id, row, index, k)}
<span class="cc-n">${formatCount(values[k])}</span>
${annual(k > BASELINE + 1 ? BASELINE : k - 1)}
${k > BASELINE + 1 ? annual(k - 1, true) : '<b class="cc-f"></b>'}
${changeCell(period?.[1], period?.[0], ' class="cc-y6"')}
</div>`;
}

function offenseRows(crime, note, rapeYear) {
  const rows = dataset.offenses.map(([key, name]) => ({
    key,
    name: key === 'HOM' && note.homicides ? 'Murder and homicide' : name,
    values: crime.v[key],
    period: crime.ytd?.v[key],
  }));
  if (crime.rape)
    rows.push({
      key: 'RPE',
      name: 'Rape',
      values: crime.rape,
      period: crime.ytd?.v.RPE,
      note: 'from ' + rapeYear,
    });
  if (crime.shoot)
    rows.push({
      key: 'shoot',
      name: crime.shoot.label || 'Shooting victims',
      values: crime.shoot.v,
      period: crime.shoot.ytd,
      note: 'not in total',
    });
  return rows;
}

export function offenseTable(id, crime, note, k) {
  const rapeYear = crime.rape ? FIRST_YEAR + crime.rape.findIndex((value) => value != null) : 0;
  const months = crime.ytd ? monthLabel(crime.ytd) : '';
  const rows = offenseRows(crime, note, rapeYear);
  const reasons = new Set();
  const body = rows.map((row, index) => offenseRow(id, row, index, k, note, reasons));
  const html = `<div class="card s7">
${tableHeader(id, note, k, crime.ytd, months)}
<div class="cc-rows">${body.join('')}</div>
<div class="cc-r cc-h cc-ax" aria-hidden="true">
<span></span><span class="cc-yx">${axisLabels.join('')}</span>
</div>
${[...reasons].map((reason) => `<p class="aux">${escapeHtml(reason)}</p>`).join('')}
</div>`;
  return { html, rows, rapeYear, months };
}

export function bindSparklines(root, id, rows) {
  for (const svg of root.querySelectorAll('svg.cc-sp')) {
    const { name, values } = rows[+svg.dataset.r];
    svg.onpointermove = (event) => {
      const { left, width } = svg.getBoundingClientRect();
      const k = Math.max(0, Math.min(LAST, Math.round(((event.clientX - left) / width) * LAST)));
      if (values[k] == null) return hover.hide();
      const year = FIRST_YEAR + k;
      const mayor = mayorAt(id, year);
      hover.show(
        {
          label: name,
          value: formatCount(values[k]),
          unit: 'in ' + year,
          rows: mayor ? [['', 'Mayor', mayor]] : [],
        },
        event.clientX,
        event.clientY,
      );
    };
    svg.onpointerleave = hover.hide;
  }
}
