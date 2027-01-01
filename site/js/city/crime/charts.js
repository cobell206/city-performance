// Crime and officer rates against the median of other cities.
import { zeroBasedScale } from '../../lib/axes.js';
import { cityCount, dataset, lastIndex } from '../../cities.js';
import { formatNumber } from '../../lib/format.js';
import { mayorAt, mayorLines } from '../../lib/mayors.js';
import { hover } from '../../lib/ui.js';
import {
  AXIS_YEARS,
  FIRST_YEAR,
  groupRates,
  LAST,
  LAST_YEAR,
  officers,
  peerMedians,
} from './data.js';

const WIDE_LABELS = 420;
const WIDE_PLOT = 480;
const RATE_MARGINS = { left: 46, right: 112, wideRight: 118 };
const OFFICER_MARGINS = { left: 34, right: 40, wideRight: 44 };
const PLOT_HEIGHT = 180;
const WIDE_PLOT_HEIGHT = 220;
const TOP_PADDING = 8;
const BOTTOM_MARGIN = 24;
const END_LABEL_SPACING = 18;
const LONG_AXIS = [FIRST_YEAR, 2010, 2014, 2018, 2022, LAST_YEAR];
const MEDIAN_LABEL = 'Median of the other ' + (cityCount - 1);
const GROUPS = [
  { name: 'Violent', color: 'debt', keys: ['HOM', 'ROB', 'ASS'] },
  { name: 'Property', color: 'edu', keys: ['BUR', 'LAR', 'MVT'] },
];

export function chartCards(id) {
  const hasOfficers = Boolean(officers(id));
  const legend = `<span class="key cc-k"><span><i></i>${MEDIAN_LABEL}</span></span>`;
  const crime = `<div class="card ${hasOfficers ? 's7' : 's12'}">
<div class="hd2">
<h2 data-src="crime.rates">Violent and property crime</h2>
<span class="aux">Per 100,000 residents</span>
</div>
${legend}
<svg id="cc-lv" class="cc-lc" role="img"></svg>
</div>`;
  if (!hasOfficers) return crime;
  return (
    crime +
    `<div class="card s5">
<div class="hd2">
<h2 data-src="crime.officers">Police officers</h2>
<span class="aux">Per 10,000 residents</span>
</div>
${legend}
<svg id="cc-lo" class="cc-lc" role="img"></svg>
</div>`
  );
}

function geometry(svg, id, isPolice) {
  const width = svg?.clientWidth;
  if (!width) return null;
  const wide = width > WIDE_LABELS;
  const margins = isPolice ? OFFICER_MARGINS : RATE_MARGINS;
  const left = margins.left;
  const margin = wide ? margins.wideRight : margins.right;
  const size = wide ? 13 : 12;
  const timing = isPolice ? 0.83 : 0.5;
  const span = width - left - margin;
  const X = (k) => left + (k / LAST) * span;
  const mayors = (top, bottom) =>
    mayorLines(
      id,
      FIRST_YEAR,
      LAST_YEAR,
      (year) => X(year - FIRST_YEAR),
      top,
      bottom,
      width,
      size,
      timing,
    );
  return { width, left, span, size, timing, X, mayors, rows: mayors(60, 100).rows };
}

function valueScale(series, top, bottom) {
  const values = series
    .flatMap((group) => [...group.values, ...group.median])
    .filter((value) => value != null);
  const max = Math.max(...values, 1e-9);
  const { step, maximum: limit } = zeroBasedScale(max, 3);
  const Y = (value) => bottom - (value / limit) * (bottom - top);
  return { Y, limit, step };
}

function grid(plot) {
  const { left, span, limit, step, Y, X, height, width } = plot;
  let svg = '';
  for (let value = 0; value <= limit + step / 1e3; value += step) {
    const y = Y(value);
    svg += `<line class="gl" x1="${left}" x2="${left + span}" y1="${y}" y2="${y}"/>
<text x="${left - 8}" y="${y + 4}" text-anchor="end">${formatNumber(value)}</text>`;
  }
  const years = width > WIDE_PLOT ? LONG_AXIS : AXIS_YEARS;
  for (const year of years) {
    let anchor = 'middle';
    if (year === FIRST_YEAR) anchor = 'start';
    if (year === LAST_YEAR) anchor = 'end';
    svg += `<text x="${X(year - FIRST_YEAR)}" y="${height - 4}" text-anchor="${anchor}">${year}</text>`;
  }
  return svg;
}

function path(values, { X, Y }) {
  let commands = '';
  let connected = false;
  values.forEach((value, k) => {
    if (value == null) {
      connected = false;
      return;
    }
    commands += (connected ? 'L' : 'M') + X(k).toFixed(1) + ',' + Y(value).toFixed(1);
    connected = true;
  });
  return commands;
}

function cityLine({ values, color, start }, plot) {
  if (start > FIRST_YEAR) {
    const early = values.map((v, k) => (FIRST_YEAR + k < start ? v : null));
    const later = values.map((v, k) => (FIRST_YEAR + k >= start ? v : null));
    return (
      `<g opacity=".4">${lineSegment(early, color, plot)}</g>` + lineSegment(later, color, plot)
    );
  }
  return lineSegment(values, color, plot);
}

function lineSegment(values, color, plot) {
  const { X, Y } = plot;
  let svg = `<path d="${path(values, plot)}" fill="none" stroke="var(--${color})"
 stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  values.forEach((value, k) => {
    if (value != null && values[k - 1] == null && values[k + 1] == null) {
      svg += `<circle cx="${X(k)}" cy="${Y(value)}" r="3" fill="var(--${color})"/>`;
    }
  });
  return svg;
}

function endLabels(series, { X, Y }, format) {
  const ends = [];
  for (const group of series) {
    const k = lastIndex(group.values);
    if (k < 0) continue;
    ends.push({ group, k, y: Y(group.values[k]) });
  }
  ends.sort((first, second) => first.y - second.y);
  let next = -Infinity;
  let svg = '';
  for (const { group, k, y } of ends) {
    const { name, color, values } = group;
    const labelY = Math.max(y, next);
    next = labelY + END_LABEL_SPACING;
    const suffix = name ? `<tspan dx="6" style="font-weight:500">${name}</tspan>` : '';
    svg += `<circle cx="${X(k)}" cy="${y}" r="4.5" fill="var(--${color})" stroke="var(--card)" stroke-width="2"/>
<text class="e" x="${X(k) + 11}" y="${labelY + 5}"
 style="fill:color-mix(in srgb,var(--${color}) 86%,var(--ink))">${format(values[k])}${suffix}</text>`;
  }
  return svg;
}

function description(series, format) {
  return series
    .map(({ name, values }) => {
      const k = lastIndex(values);
      if (k < 0) return '';
      return `${name || 'Police officers'}: ${format(values[k])} in ${FIRST_YEAR + k}`;
    })
    .join('. ');
}

function hoverValues(series, plot, format, k) {
  const rows = [];
  const dots = [];
  for (const { name, color, values } of series) {
    if (values[k] == null) continue;
    rows.push([color, name || 'This city', format(values[k])]);
    dots.push([plot.X(k), plot.Y(values[k]), color]);
  }
  for (const { name, median } of series) {
    if (median[k] == null) continue;
    rows.push(['dash', name ? name + ' median' : MEDIAN_LABEL, format(median[k])]);
  }
  return { rows, dots };
}

function bindHover(svg, id, series, plot, format) {
  const { X, left, span, timing } = plot;
  svg.onpointermove = (event) => {
    const bounds = svg.getBoundingClientRect();
    const k = Math.max(
      0,
      Math.min(LAST, Math.round(((event.clientX - bounds.left - left) / span) * LAST)),
    );
    const cursor = svg.querySelector('.xl');
    const year = FIRST_YEAR + k;
    const mayor = mayorAt(id, year, timing);
    cursor.setAttribute('x1', X(k));
    cursor.setAttribute('x2', X(k));
    cursor.setAttribute('visibility', 'visible');
    const { rows, dots } = hoverValues(series, plot, format, k);
    hover.show({ value: String(year), unit: mayor || '', rows }, bounds.left + X(k), 0, svg, dots);
  };
  svg.onpointerleave = () => {
    hover.hide();
    svg.querySelector('.xl')?.setAttribute('visibility', 'hidden');
  };
}

function drawChart(svg, id, series, layout, rows, format) {
  const { width, size, mayors, left, span } = layout;
  const top = rows * (size + 3) + TOP_PADDING;
  const height = top + (width > WIDE_PLOT ? WIDE_PLOT_HEIGHT : PLOT_HEIGHT) + BOTTOM_MARGIN;
  const bottom = height - BOTTOM_MARGIN;
  const plot = { ...layout, height, ...valueScale(series, top, bottom) };
  const medians = series.map(
    ({ median, color }) => `<path d="${path(median, plot)}" fill="none"
 stroke="var(--${color})" stroke-width="2" opacity=".32" stroke-linejoin="round"/>`,
  );
  const lines = series.map((group) => cityLine(group, plot));
  svg.style.height = svg.style.flexBasis = height + 'px';
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-label', description(series, format));
  svg.innerHTML = `${grid(plot)}${mayors(top, bottom).svg}
${medians.join('')}${lines.join('')}${endLabels(series, plot, format)}
<line class="xl" y1="${top}" y2="${bottom}" visibility="hidden"/>
<rect x="${left}" width="${span}" height="${height}" fill="transparent"/>`;
  bindHover(svg, id, series, plot, format);
}

export function drawCharts(root, id) {
  const crime = root.querySelector('#cc-lv');
  const police = root.querySelector('#cc-lo');
  const rates = geometry(crime, id, false);
  const staffing = geometry(police, id, true);
  // Reserve the same number of mayor rows on both charts.
  const rows = Math.max(rates?.rows || 0, staffing?.rows || 0);
  if (rates) {
    const series = GROUPS.map(({ name, color, keys }) => ({
      name,
      color,
      start: dataset.crime[id].crimeStart,
      values: groupRates(id, keys),
      median: peerMedians(id, (city) => groupRates(city, keys)),
    }));
    drawChart(crime, id, series, rates, rows, formatNumber);
  }
  if (staffing) {
    const series = [
      { name: '', color: 'saf', values: officers(id), median: peerMedians(id, officers) },
    ];
    drawChart(police, id, series, staffing, rows, (value) => value.toFixed(1));
  }
}
