// School timelines with mayor terms and keyboard access to each year.
import { scale } from '../../lib/axes.js';
import { cityNames } from '../../cities.js';
import { formatDollars } from '../../lib/format.js';
import { mayorAt, mayorLines } from '../../lib/mayors.js';
import { hover } from '../../lib/ui.js';
import {
  completePeers,
  FIRST_YEAR,
  formatPercent,
  formatScore,
  LARGE_CITIES,
  lastTest,
  MARGIN_FACTOR,
  NATIONAL,
  povertySeries,
  spendingSeries,
  TEST_START,
  TEST_TIMING,
  tests,
  yearlyValues,
  YEARS,
} from './data.js';
import {
  gridLines,
  MAYOR_ROW_HEIGHT,
  MAYOR_SIZE,
  MIN_MAYOR_WIDTH,
  seriesMarks,
  WIDE_CHART,
} from './lines.js';

const YEAR_SPACING = 46;
const YEAR_PADDING = 0.4;
const BOTTOM_MARGIN = 28;
const TOP_MARGIN = 10;
const LEFT_MARGIN = 40;
const WIDE_LEFT_MARGIN = 46;
const RIGHT_MARGIN = 20;
const DOLLAR_MARGIN = 60;

function rangeValues({ points, band }) {
  return points.flatMap(([, value, error]) => {
    if (value == null) return [];
    if (!band || error == null) return [value];
    return [value - MARGIN_FACTOR * error, value + MARGIN_FACTOR * error];
  });
}

function geometry(width, height, chart) {
  const { id, start, years, timing, series } = chart;
  const left = chart.left ?? (width > WIDE_CHART ? WIDE_LEFT_MARGIN : LEFT_MARGIN);
  const right = width - RIGHT_MARGIN;
  const end = years.at(-1);
  const X = (year) =>
    left + ((year - start + YEAR_PADDING) / (end - start + 2 * YEAR_PADDING)) * (right - left);
  const mayors = (top, bottom) =>
    mayorLines(id, start, end, X, top, bottom, width, MAYOR_SIZE, timing);
  const rows = width < MIN_MAYOR_WIDTH ? 0 : mayors(0, 0).rows;
  const top = TOP_MARGIN + (rows ? rows * MAYOR_ROW_HEIGHT + 4 : 0);
  const bottom = height - BOTTOM_MARGIN;
  const values = series.flatMap(rangeValues);
  const axis = scale(Math.min(...values), Math.max(...values), 4);
  const Y = (value) => bottom - ((value - axis.min) / (axis.max - axis.min)) * (bottom - top);
  return {
    left,
    right,
    top,
    bottom,
    X,
    Y,
    axis,
    mayors: width < MIN_MAYOR_WIDTH ? '' : mayors(top, bottom).svg,
  };
}

function yearLabels(years, X, height) {
  let next = Infinity;
  let labels = '';
  for (const year of [...years].reverse()) {
    const x = X(year);
    if (next - x < YEAR_SPACING) continue;
    labels += `<text x="${x.toFixed(1)}" y="${height - 6}" text-anchor="middle">${year}</text>`;
    next = x;
  }
  return labels;
}

function drawTimeline(svg, chart) {
  const width = svg.clientWidth;
  if (!width) return;
  const height = svg.parentElement.clientHeight;
  const { left, right, top, bottom, X, Y, axis, mayors } = geometry(width, height, chart);
  const grid = gridLines(axis, left, right, Y, chart.format);
  const labels = yearLabels(chart.years, X, height);
  const marks = chart.series.map((series) => seriesMarks(series, X, Y)).join('');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.height = height + 'px';
  svg.setAttribute('aria-label', chart.label);
  svg.innerHTML = `${grid}${labels}${mayors}${marks}
<line class="cs-x" y1="${top}" y2="${bottom}" stroke="var(--mute)" stroke-dasharray="3 3" visibility="hidden"/>
<rect x="${left}" y="0" width="${right - left}" height="${bottom + 10}" fill="transparent"/>`;
  const years = chart.series[0].points.filter((point) => point[1] != null).map((point) => point[0]);
  bindPointer(svg, years, X, Y, chart.tip);
  bindKeyboard(svg, years, X);
}

function bindPointer(svg, years, X, Y, tip) {
  const cursor = svg.querySelector('.cs-x');
  svg.onpointermove = (event) => {
    if (!years.length) return;
    const { left } = svg.getBoundingClientRect();
    const x = event.clientX - left;
    const distance = (year) => Math.abs(X(year) - x);
    const year = years.reduce((nearest, candidate) =>
      distance(candidate) < distance(nearest) ? candidate : nearest,
    );
    const { card, dots } = tip(year);
    cursor.setAttribute('x1', X(year));
    cursor.setAttribute('x2', X(year));
    cursor.setAttribute('visibility', 'visible');
    hover.show(
      card,
      left + X(year),
      0,
      svg,
      dots.map(([value, color]) => [X(year), Y(value), color]),
    );
  };
  svg.onpointerleave = () => {
    hover.hide();
    cursor.setAttribute('visibility', 'hidden');
  };
}

function bindKeyboard(svg, years, X) {
  const last = years.length - 1;
  let index = last;
  function showYear() {
    svg.onpointermove({ clientX: svg.getBoundingClientRect().left + X(years[index]) });
  }
  svg.setAttribute('tabindex', '0');
  svg.onfocus = () => {
    if (!years.length || !svg.matches(':focus-visible')) return;
    index = last;
    showYear();
  };
  svg.onblur = svg.onpointerleave;
  svg.onkeydown = (event) => {
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last }[event.key];
    if (next == null || !years.length) return;
    event.preventDefault();
    index = Math.max(0, Math.min(last, next));
    showYear();
  };
}

const mayorRow = (id, year, timing) => ['', 'Mayor', mayorAt(id, year, timing) || '–'];

function scoreTip(id, year) {
  const k = YEARS.indexOf(year);
  const test = tests(id);
  const value = test.avg[k];
  const error = test.se[k];
  const margin = value == null || error == null ? '' : ' ± ' + Math.round(MARGIN_FACTOR * error);
  const card = {
    label: String(year),
    color: 'soc',
    value: value == null ? 'No scores' : formatScore(value) + margin,
    unit: value == null ? '' : 'average score, margin of error',
    rows: [
      ['edu', 'U.S. average', formatScore(NATIONAL.avg[k])],
      ['gov', 'Large-city average', formatScore(LARGE_CITIES.avg[k])],
      mayorRow(id, year, TEST_TIMING),
    ],
  };
  const dots = [];
  if (value != null) dots.push([value, 'soc']);
  dots.push([NATIONAL.avg[k], 'edu'], [LARGE_CITIES.avg[k], 'gov']);
  return { card, dots };
}

export function drawScores(root, id) {
  const svg = root.querySelector('#cs-ov');
  if (!svg) return;
  const test = tests(id);
  const years = YEARS.slice(0, lastTest(id) + 1);
  const points = (values, errors) =>
    years.map((year, k) => [year, values?.[k] ?? null, errors?.[k] ?? null]);
  const history = years.map((year, k) => {
    if (test.avg[k] == null) return '';
    return `${year} ${formatScore(test.avg[k])} (${formatScore(NATIONAL.avg[k])})`;
  });
  drawTimeline(svg, {
    id,
    years,
    start: TEST_START,
    timing: TEST_TIMING,
    format: formatScore,
    series: [
      { points: points(LARGE_CITIES.avg), color: 'var(--gov)', weight: 2, dots: true, radius: 2.5 },
      { points: points(NATIONAL.avg), color: 'var(--edu)', weight: 2, dots: true, radius: 2.5 },
      {
        points: points(test.avg, test.se),
        color: 'var(--soc)',
        weight: 3,
        dots: true,
        radius: 4,
        band: true,
      },
    ],
    label: `Average test score, ${cityNames[id]} (U.S. average): ${history.filter(Boolean).join(', ')}`,
    tip: (year) => scoreTip(id, year),
  });
}

function yearlyTip(id, year, own, median, options) {
  const { series, format, timing, unit } = options;
  const k = year - FIRST_YEAR;
  const rows = [];
  const dots = [];
  if (own[k] != null) dots.push([own[k], 'soc']);
  if (median[k] != null) {
    rows.push([
      'gov',
      `Median of ${completePeers(id, series).length} other cities`,
      format(median[k]),
    ]);
    dots.push([median[k], 'gov']);
  }
  rows.push(mayorRow(id, year, timing));
  return {
    card: {
      label: String(year),
      value: own[k] == null ? 'Not reported' : format(own[k]),
      unit: own[k] == null ? '' : unit,
      rows,
    },
    dots,
  };
}

function drawAnnual(svg, id, options) {
  if (!svg) return;
  const { series, format, timing, unit } = options;
  const [own, median] = yearlyValues(id, series);
  const years = own.map((_, k) => FIRST_YEAR + k);
  const points = (values) => values.map((value, k) => [FIRST_YEAR + k, value ?? null, null]);
  drawTimeline(svg, {
    id,
    years,
    start: FIRST_YEAR,
    format,
    timing,
    left: format === formatDollars ? DOLLAR_MARGIN : undefined,
    series: [
      { points: points(median), color: 'var(--gov)', weight: 2 },
      { points: points(own), color: 'var(--soc)', end: true },
    ],
    label: `${unit}, ${cityNames[id]} in orange against the median of the other cities with every year`,
    tip: (year) => yearlyTip(id, year, own, median, options),
  });
}

export function drawYearly(root, id) {
  drawAnnual(root.querySelector('#cs-sp'), id, {
    series: spendingSeries,
    format: formatDollars,
    timing: 0,
    unit: 'per student, 2024 dollars',
  });
  drawAnnual(root.querySelector('#cs-po'), id, {
    series: povertySeries,
    format: formatPercent,
    timing: 0.5,
    unit: 'of children in poverty',
  });
}
