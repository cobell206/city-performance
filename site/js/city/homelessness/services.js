// Year-round beds and federal awards in 2025 dollars.
import { zeroBasedScale } from '../../lib/axes.js';
import { dataset, lastIndex } from '../../cities.js';
import { formatDollarsShort, formatNumber } from '../../lib/format.js';
import { mayorAt } from '../../lib/mayors.js';
import { hover } from '../../lib/ui.js';
import { FIRST_YEAR, LAST_YEAR, JANUARY, BEDS, total, serviceData } from './data.js';
import {
  LABEL_GAP,
  mayorMarks,
  axisMarkup,
  guide,
  moveGuide,
  hideGuide,
  separateLabels,
  endLabel,
  linePaths,
} from './charts.js';

const FUNDING_START = 2013;
const WIDE_SERVICES = 560;
const MEDIUM_SERVICES = 420;
const NARROW_SERVICES = 400;
const BEDS_HEIGHT = 260;
const AWARD_HEIGHT = 240;
const WIDE_MARGINS = { left: 52, right: 60 };
const COMPACT_MARGINS = { left: 44, right: 50 };
const SERVICE_AXIS_HEIGHT = 26;

export function bedsCard(id, latest) {
  const beds = serviceData(id)?.beds;
  const types = BEDS.filter(([key]) => beds?.[key]?.some((value) => value != null));
  if (!types.length) return '';
  const legend = types
    .map(
      ([, name, color]) =>
        `<span><i style="background:var(--${color});height:3px;width:20px;vertical-align:middle"></i>${name}</span>`,
    )
    .join('');
  const year = latest[0];
  const k = year - FIRST_YEAR;
  const emergency = beds.es?.[k];
  const transitional = beds.th?.[k];
  let fact = '';
  if (emergency != null && transitional != null) {
    const date = year === LAST_YEAR ? '' : ', ' + year;
    fact =
      `<p class="ch-fact"><strong>${formatNumber(emergency + transitional)}</strong> ` +
      `shelter and transitional beds for <strong>${formatNumber(total(latest))}</strong> homeless people${date}</p>`;
  }
  return `<div class="card s5"><div class="hd2">
 <h2 data-src="homelessness.beds">Beds</h2><span class="aux">Year-round</span></div>
 <div class="key">${legend}</div><svg class="ch-bd" role="img"></svg>${fact}</div>`;
}

function awards(id) {
  const amounts = serviceData(id)?.award;
  const prices = dataset.costs?.cpi;
  if (!amounts || !prices) return [];
  return amounts.slice(FUNDING_START - FIRST_YEAR).map((amount, i) => {
    const year = FUNDING_START + i;
    return amount != null && prices[year] ? (amount * prices[LAST_YEAR]) / prices[year] : null;
  });
}

export function fundingCard(id) {
  if (!awards(id).some((value) => value != null)) return '';
  return `<div class="card s5"><div class="hd2">
 <h2 data-src="homelessness.funding">Federal funding</h2>
 <span class="aux">Yearly award, 2025 dollars</span></div><svg class="ch-fd" role="img"></svg></div>`;
}

function serviceScale(id, width, series, beds) {
  const first = beds ? FIRST_YEAR : FUNDING_START;
  const height = beds ? BEDS_HEIGHT : AWARD_HEIGHT;
  const { left, right: margin } = width > MEDIUM_SERVICES ? WIDE_MARGINS : COMPACT_MARGINS;
  const right = width - margin;
  const bottom = height - SERVICE_AXIS_HEIGHT;
  const span = width - left - margin;
  const X = (year) => left + ((year - first) / (LAST_YEAR - first)) * span;
  const at = beds ? JANUARY : 0.5;
  const mayors = mayorMarks(id, first, LAST_YEAR, X, 12, bottom, width, 13, at);
  const peak = Math.max(
    ...series.flatMap((item) => item.values.filter((value) => value != null)),
    1,
  );
  const { step, maximum } = zeroBasedScale(peak, 4);
  const Y = (value) => bottom - (value / maximum) * (bottom - mayors.top);
  let interval = 6;
  if (width > NARROW_SERVICES) interval = 4;
  if (width > WIDE_SERVICES) interval = 2;
  const format = beds ? formatNumber : formatDollarsShort;
  return {
    first,
    last: LAST_YEAR,
    height,
    width,
    left,
    right,
    bottom,
    span,
    X,
    Y,
    at,
    mayors,
    step,
    maximum,
    interval,
    format,
  };
}

function serviceLines(series, { first, X, Y, bottom, format }) {
  const ends = [];
  const lines = series
    .map(({ values, color }) => {
      const fill = `var(--${color})`;
      const latest = lastIndex(values);
      if (latest >= 0) {
        const value = values[latest];
        const y = Y(value);
        ends.push({ y, dotY: y, x: X(first + latest), value, color: fill });
      }
      return linePaths(values, (k) => X(first + k), Y, fill);
    })
    .join('');
  separateLabels(ends);
  // Keep the lowest label clear of the year axis.
  let limit = bottom + 2;
  for (let k = ends.length - 1; k >= 0; k--) {
    ends[k].y = Math.min(ends[k].y, limit);
    limit = ends[k].y - LABEL_GAP;
  }
  return lines + ends.map((end) => endLabel(end, end.x + 9, format(end.value))).join('');
}

function serviceLabel(series, { first, format }, beds) {
  const title = beds ? 'Beds by year. ' : 'Federal award by year, 2025 dollars. ';
  return (
    title +
    series
      .map(({ name, values }) => {
        const dates = values.map((value, k) =>
          value == null ? '' : first + k + ' ' + format(value),
        );
        return name + ': ' + dates.filter(Boolean).join(', ');
      })
      .join('. ')
  );
}

function serviceTip(year, values, mayor, format, beds) {
  const rows = beds ? values.map(({ color, name, value }) => [color, name, format(value)]) : [];
  if (mayor) rows.push(['', 'Mayor', mayor]);
  if (beds) return { value: year, rows };
  return {
    label: 'Federal award',
    value: format(values[0].value),
    unit: 'in ' + year + ', 2025 dollars',
    rows,
  };
}

function wireServices(svg, id, series, scale, beds) {
  const { first, left, span, X, Y, at, format } = scale;
  svg.onpointermove = (event) => {
    const bounds = svg.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const position = first + ((x - left) / span) * (LAST_YEAR - first);
    const year = Math.max(first, Math.min(LAST_YEAR, Math.round(position)));
    const k = year - first;
    const point = X(year);
    moveGuide(svg, '.ch-hl', point);
    const values = series
      .filter((item) => item.values[k] != null)
      .map((item) => ({ ...item, value: item.values[k] }));
    if (!values.length) return hover.hide();
    const card = serviceTip(year, values, mayorAt(id, year, at), format, beds);
    const dots = values.map((item) => [point, Y(item.value), item.color]);
    hover.show(card, bounds.left + point, event.clientY, svg, dots);
  };
  hideGuide(svg);
}

function serviceChart(svg, id, series, beds) {
  if (!svg?.clientWidth) return;
  const scale = serviceScale(id, svg.clientWidth, series, beds);
  const { height, width, mayors, bottom } = scale;
  svg.style.height = height + 'px';
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-label', serviceLabel(series, scale, beds));
  svg.innerHTML =
    axisMarkup({ ...scale, bottom: height, fromEnd: true }) +
    mayors.svg +
    serviceLines(series, scale) +
    guide(width, height, mayors.top, bottom);
  wireServices(svg, id, series, scale, beds);
}

export function drawServices(root, id) {
  const data = serviceData(id);
  if (!data) return;
  const beds = BEDS.filter(([key]) => data.beds?.[key]).map(([key, name, color]) => ({
    name,
    color,
    values: data.beds[key],
  }));
  serviceChart(root.querySelector('.ch-bd'), id, beds, true);
  serviceChart(
    root.querySelector('.ch-fd'),
    id,
    [{ name: 'Award', color: 'ink', values: awards(id) }],
    false,
  );
}
