// The selected city and group median over time, with one other city on hover.
import { areaId, areaPeers, cityNames, lastIndex } from '../cities.js';
import { escapeHtml } from '../lib/format.js';
import { mayorAt, mayorLines } from '../lib/mayors.js';
import { hover } from '../lib/ui.js';
import { cityIds, selectedCity } from './selection.js';
import { median } from '../lib/math.js';
import { highlight } from './interactions.js';
import { axis, emptyChart, gridLines, leftMargin } from './axes.js';

const MIN_RIGHT_MARGIN = 16;
const END_CHARACTER_WIDTH = 8.4;
const TOP_MARGIN = 8;
const BOTTOM_MARGIN = 24;
const MAYOR_FONT = 14;
const YEAR_SPACING = 48;
const END_LABEL_WIDTH = 60;
const END_LABEL_HEIGHT = 17;
const MEDIAN_SAMPLE_LIMIT = 10;
const MIN_BREAK_CITIES = 3;
const BREAK_SHARE = 0.08;
// A median of many more cities than the year before is not comparable with it.
const MANY_MORE = 1.15;
const CITY_LINE = 3;
const MEDIAN_LINE = 2;
const PEER_LINE = 1.5;

export function trendFor(measure) {
  const year = measure.test && measure.yearLabel(selectedCity);
  const trend = measure.trend;
  if (!year) return trend;
  return { ...trend, lastYear: year, title: trend.title.replace(/\d{4}$/, year) };
}

export function trendCard(measure) {
  const trend = trendFor(measure);
  const title = typeof trend.title === 'function' ? trend.title(selectedCity) : trend.title;
  return `<section class="card cx-half"><div class="hd2">
      <h2 data-src="${trend.source || measure.source}">${escapeHtml(title)}</h2>
      <div class="key"><span><i style="background:var(--soc)"></i>${escapeHtml(cityNames[selectedCity])}</span>
        <span><i style="background:var(--gov)"></i>Median</span></div></div>
    <div class="cx-cv"><svg class="cx-tr" role="img"></svg></div></section>`;
}

export function series(trend) {
  const { firstYear, lastYear, shared } = trend;
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);
  const own = years.map((year) => trend.value(selectedCity, year));
  const cities = shared ? cityIds.filter((id) => areaId(id, shared) === id) : cityIds;
  const minimum = Math.min(MEDIAN_SAMPLE_LIMIT, Math.ceil(cities.length / 2));
  const counts = [];
  const medians = years.map((year) => {
    if (year === lastYear && trend.end) {
      const [value, count] = trend.end;
      counts.push(count);
      return value;
    }
    const values = cities.map((id) => trend.value(id, year)).filter((value) => value != null);
    counts.push(values.length);
    return values.length >= minimum ? median(values) : null;
  });
  const breaks = trend.breaks?.(selectedCity) || [];
  // Compare with the previous plotted median: some series, such as test scores, are not yearly.
  // The count behind a supplied end value may have another basis, so it never starts a break.
  const joined = (index) => {
    if (!trend.level || (trend.end && index === years.length - 1)) return false;
    let before = index - 1;
    while (before >= 0 && medians[before] == null) before--;
    return before >= 0 && counts[index] > counts[before] * MANY_MORE;
  };
  const medianBreaks = years.filter(
    (year, index) =>
      joined(index) ||
      cities.filter((id) => trend.breaks?.(id).includes(year)).length >=
        Math.max(MIN_BREAK_CITIES, cities.length * BREAK_SHARE),
  );
  return {
    years,
    own,
    medians,
    counts,
    breaks,
    medianBreaks,
    ownEnd: lastIndex(own),
    medianEnd: lastIndex(medians),
  };
}

function observationTime(trend, year) {
  return typeof trend.at === 'function' ? trend.at(selectedCity, year) : trend.at;
}

// A reporting period can change between years. Anchor each mayor line to the nearest observation.
function nearestTime(trend, date) {
  let closest = 0.5;
  let distance = Infinity;
  const center = Math.floor(date);
  for (let year = center - 1; year <= center + 1; year++) {
    if (year < trend.firstYear || year > trend.lastYear) continue;
    const at = observationTime(trend, year);
    const gap = Math.abs(year + at - date);
    if (gap < distance) {
      distance = gap;
      closest = at;
    }
  }
  return closest;
}

function mayorLayout(trend, X, width) {
  const { firstYear, lastYear, at } = trend;
  const variable = typeof at === 'function';
  function mayorX(year) {
    if (year === firstYear) return X(year);
    const date = year + 0.5;
    const adjusted = date - nearestTime(trend, date);
    return X(Math.max(firstYear - 0.5, Math.min(lastYear + 0.5, adjusted)));
  }
  return (top, bottom) =>
    mayorLines(
      selectedCity,
      firstYear,
      lastYear,
      variable ? mayorX : X,
      top,
      bottom,
      width,
      MAYOR_FONT,
      variable ? 0.5 : at,
    );
}

function layout(trend, data, width, height) {
  const { own, medians, ownEnd, medianEnd } = data;
  const all = [...own, ...medians].filter((value) => value != null);
  if (!all.length) return null;
  const min = trend.fromZero ? Math.min(...all, 0) : Math.min(...all);
  const vertical = axis(min, Math.max(...all), 4);
  const left = leftMargin(vertical.ticks, trend.format);
  const labelWidth = (value) =>
    value == null ? 0 : trend.format(value).length * END_CHARACTER_WIDTH + 12;
  const right = Math.max(MIN_RIGHT_MARGIN, labelWidth(own[ownEnd]), labelWidth(medians[medianEnd]));
  const plotWidth = width - left - right;
  const X = (year) =>
    left + ((year - trend.firstYear) / (trend.lastYear - trend.firstYear)) * plotWidth;
  const mayors = mayorLayout(trend, X, width);
  const { rows } = mayors(0, 0);
  const top = TOP_MARGIN + rows * (MAYOR_FONT + 3) + (rows ? 2 : 0);
  const bottom = height - BOTTOM_MARGIN;
  const Y = (value) =>
    bottom - ((value - vertical.min) / (vertical.max - vertical.min)) * (bottom - top);
  return {
    width,
    height,
    top,
    bottom,
    left,
    right,
    plotWidth,
    vertical,
    X,
    Y,
    mayors: mayors(top, bottom).svg,
  };
}

function yearLabels(trend, years, { X, height }) {
  const candidates = [trend.lastYear, trend.firstYear];
  if (trend.baseYear) candidates.push(trend.baseYear);
  candidates.push(...years.filter((year) => year % 5 === 0));
  const shown = [];
  let labels = '';
  for (const year of candidates) {
    if (!shown.every((other) => Math.abs(X(other) - X(year)) >= YEAR_SPACING)) continue;
    shown.push(year);
    labels += `<text x="${X(year).toFixed(1)}" y="${height - 4}" text-anchor="middle">${year}</text>`;
  }
  return labels;
}

function segments(points, breaks, trend) {
  const runs = [];
  const dotted = [];
  let previous;
  for (const point of points) {
    const step = previous ? point.year - previous.year : 0;
    const changed = previous && breaks.some((year) => year > previous.year && year <= point.year);
    if (!previous || changed || step > (trend.solid || 1)) {
      if (previous && !changed && step <= (trend.dotted || 0)) dotted.push([previous, point]);
      runs.push([]);
    }
    runs.at(-1).push(point);
    previous = point;
  }
  return { runs, dotted };
}

function lineMarkup({ trend, data, plot }, values, breaks, color, weight) {
  const points = [];
  values.forEach((value, index) => {
    if (value == null) return;
    const year = data.years[index];
    points.push({ year, x: plot.X(year).toFixed(1), y: plot.Y(value).toFixed(1) });
  });
  const { runs, dotted } = segments(points, breaks, trend);
  const coordinates = (point) => point.x + ',' + point.y;
  const stroke = `fill="none" stroke="var(--${color})" stroke-width="${weight}"`;
  const paths = runs.map((run) => {
    if (run.length === 1)
      return `<circle cx="${run[0].x}" cy="${run[0].y}" r="${weight}" fill="var(--${color})"/>`;
    return `<path d="M${run.map(coordinates).join('L')}" ${stroke} stroke-linejoin="round" stroke-linecap="round"/>`;
  });
  for (const pair of dotted) {
    paths.push(
      `<path d="M${pair.map(coordinates).join('L')}" ${stroke} stroke-dasharray="1 6" stroke-linecap="round"/>`,
    );
  }
  return paths.join('');
}

function endLabels({ trend, data, plot }) {
  const { years, own, medians, ownEnd, medianEnd } = data;
  const { X, Y, left, width, right, top } = plot;
  let cityY = ownEnd < 0 ? null : Y(own[ownEnd]);
  let medianY = medianEnd < 0 ? null : Y(medians[medianEnd]);
  if (
    cityY != null &&
    medianY != null &&
    Math.abs(X(years[ownEnd]) - X(years[medianEnd])) < END_LABEL_WIDTH &&
    Math.abs(cityY - medianY) < END_LABEL_HEIGHT
  ) {
    const middle = (cityY + medianY) / 2;
    const offset = cityY <= medianY ? -END_LABEL_HEIGHT / 2 : END_LABEL_HEIGHT / 2;
    cityY = middle + offset;
    medianY = middle - offset;
  }
  let labels = '';
  if (medianEnd >= 0) {
    const x = X(years[medianEnd]) + 8;
    const y = (medianY + 5).toFixed(1);
    labels += `<text class="h" x="${x}" y="${y}">${trend.format(medians[medianEnd])}</text>`;
  }
  if (ownEnd < 0) {
    const message = escapeHtml(cityNames[selectedCity]) + ': ' + (trend.missing || 'no data');
    const center = (left + width - right) / 2;
    const limit = Math.min(width - center, center) * 2 - 8;
    const fit =
      message.length * END_CHARACTER_WIDTH > limit
        ? ` textLength="${limit}" lengthAdjust="spacingAndGlyphs"`
        : '';
    return (
      labels +
      `<text class="e" x="${center}" y="${top + 22}" text-anchor="middle"${fit}>${message}</text>`
    );
  }
  const x = X(years[ownEnd]);
  const value = own[ownEnd];
  return (
    labels +
    `<circle cx="${x.toFixed(1)}" cy="${Y(value).toFixed(1)}" r="4.5" fill="var(--soc)" stroke="var(--card)" stroke-width="2"/>
      <text class="e" x="${x + 8}" y="${(cityY + 5).toFixed(1)}">${trend.format(value)}</text>`
  );
}

function chartMarkup(chart) {
  const { trend, data, plot } = chart;
  const { left, top, bottom, plotWidth } = plot;
  // The preview is clipped so another city's range never changes the axes.
  return `${gridLines(plot, trend.format, trend.baseYear != null)}
    ${plot.mayors}${yearLabels(trend, data.years, plot)}
    <clipPath id="cx-plot"><rect x="${left}" y="${top}" width="${plotWidth}" height="${bottom - top}"/></clipPath>
    <g class="cx-peer" clip-path="url(#cx-plot)" opacity=".7" pointer-events="none"></g>
    ${lineMarkup(chart, data.medians, data.medianBreaks, 'gov', MEDIAN_LINE)}
    ${lineMarkup(chart, data.own, data.breaks, 'soc', CITY_LINE)}
    ${endLabels(chart)}
    <line class="cx-hl" y1="${top}" y2="${bottom}" stroke="var(--mute)" stroke-dasharray="3 3" visibility="hidden"/>
    <rect x="${left}" width="${plotWidth}" height="${bottom}" fill="transparent"/>`;
}

function nearestPeer({ trend, plot }, year, y) {
  const cities = trend.shared ? areaPeers(cityIds, selectedCity, trend.shared) : cityIds;
  const peers = cities
    .filter((id) => id !== selectedCity)
    .map((id) => [id, trend.value(id, year)])
    .filter(([, value]) => value != null);
  const distance = ([, value]) => Math.abs(plot.Y(value) - y);
  return (
    peers.reduce((best, peer) => (!best || distance(peer) < distance(best) ? peer : best), null) ||
    []
  );
}

function hoverDetails({ trend, data, plot }, index, [peer, value]) {
  const year = data.years[index];
  const own = data.own[index];
  const middle = data.medians[index];
  const note = own != null && trend.note?.(selectedCity, year);
  let label = String(year);
  if (note) label += '<br>' + escapeHtml(note);
  if (data.breaks.includes(year))
    label +=
      '<br>' + escapeHtml(trend.breakReason?.(selectedCity) || 'Counted a new way from this year');
  const rows = [];
  const dots = [];
  const x = plot.X(year);
  if (own != null) dots.push([x, plot.Y(own), 'soc']);
  if (middle != null) {
    rows.push(['gov', 'Median of ' + data.counts[index], trend.format(middle)]);
    dots.push([x, plot.Y(middle), 'gov']);
  }
  if (peer) {
    rows.push(['edu', escapeHtml(cityNames[peer]), trend.format(value)]);
    if (value >= plot.vertical.min && value <= plot.vertical.max)
      dots.push([x, plot.Y(value), 'edu']);
  }
  rows.push(['', 'Mayor', mayorAt(selectedCity, year, observationTime(trend, year)) || '–']);
  const card = {
    label,
    color: 'soc',
    value: own == null ? 'No figure' : trend.format(own),
    unit: own == null ? '' : trend.unit,
    rows,
  };
  return { card, dots };
}

function bindTrend(svg, chart) {
  const { trend, data, plot } = chart;
  const guide = svg.querySelector('.cx-hl');
  const preview = svg.querySelector('.cx-peer');
  let previous;
  function peek(id) {
    if (previous === id) return;
    previous = id;
    preview.innerHTML = id
      ? lineMarkup(
          chart,
          data.years.map((year) => trend.value(id, year)),
          trend.breaks?.(id) || [],
          'edu',
          PEER_LINE,
        )
      : '';
    highlight(id);
  }
  svg.onpointermove = (event) => {
    const box = svg.getBoundingClientRect();
    const last = data.years.length - 1;
    const fraction = (event.clientX - box.left - plot.left) / plot.plotWidth;
    const index = Math.max(0, Math.min(last, Math.round(fraction * last)));
    const year = data.years[index];
    const x = plot.X(year);
    guide.setAttribute('x1', x);
    guide.setAttribute('x2', x);
    guide.setAttribute('visibility', 'visible');
    const peer = nearestPeer(chart, year, event.clientY - box.top);
    peek(peer[0]);
    const { card, dots } = hoverDetails(chart, index, peer);
    hover.show(card, box.left + x, 0, svg, dots);
  };
  svg.onpointerleave = () => {
    peek();
    hover.hide();
    guide.setAttribute('visibility', 'hidden');
  };
}

export function drawTrend(svg, trend) {
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  if (!width || !height) return;
  const data = series(trend);
  const plot = layout(trend, data, width, height);
  if (!plot) return emptyChart(svg, width, height, trend.missing || 'No figures');
  const chart = { trend, data, plot };
  const values = data.years
    .map((year, index) =>
      data.own[index] == null ? '' : `${year} ${trend.format(data.own[index])}`,
    )
    .filter(Boolean)
    .join(', ');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute(
    'aria-label',
    `${cityNames[selectedCity]} and the median, ${trend.firstYear} to ${trend.lastYear}: ${values || 'no data'}`,
  );
  svg.innerHTML = chartMarkup(chart);
  bindTrend(svg, chart);
}
