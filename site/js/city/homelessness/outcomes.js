// Outcomes for people using the shelter system.
import { median } from '../../lib/math.js';
import { lastIndex } from '../../cities.js';
import { formatChange } from '../../lib/format.js';
import { mayorAt } from '../../lib/mayors.js';
import { hover } from '../../lib/ui.js';
import {
  OUTCOME_START,
  OUTCOME_END,
  OUTCOME_YEARS,
  OUTCOMES,
  serviceData,
  peers,
  otherCount,
  earlierIndex,
  trendColor,
  tone,
} from './data.js';
import { mayorMarks, guide, moveGuide, hideGuide, linePaths } from './charts.js';

const MINI_HEIGHT = 118;
const MINI_LEFT = 6;
const MINI_RIGHT = 10;
const MINI_BOTTOM = MINI_HEIGHT - 22;
const MINIMUM_PEERS = 5;
const FISCAL_MIDPOINT = 0.25;
const MINIMUM_NAME_WIDTH = 200;

function pointChange(change) {
  const points = Math.sign(change) * Math.round(Math.abs(change));
  let sign = '';
  if (points > 0) sign = '+';
  if (points < 0) sign = '−';
  return sign + Math.abs(points) + (Math.abs(points) === 1 ? ' point' : ' points');
}

function outcomeChange(outcome, values, latest) {
  const base = earlierIndex(values, OUTCOME_START, latest);
  if (base < 0 || (!outcome.points && values[base] <= 0)) return '';
  const change = outcome.points ? values[latest] - values[base] : values[latest] / values[base] - 1;
  const color = trendColor(change, outcome.better, outcome.points ? 1 : 0.03);
  const label = outcome.points ? pointChange(change) : formatChange(change);
  return `<b ${tone(color)}>${label}</b><span>since ${OUTCOME_START + base}</span>`;
}

function outcomeTile(data, outcome) {
  const values = data[outcome.key] || [];
  const latest = lastIndex(values);
  const year = OUTCOME_START + latest;
  let figures = '<b>–</b>';
  if (latest >= 0) {
    const date = year === OUTCOME_END ? '' : `<span>in ${year}</span>`;
    figures = `<b>${outcome.format(values[latest])}</b>${outcomeChange(outcome, values, latest)}${date}`;
  }
  return `<div class="ch-m"><div class="ch-mh">${outcome.name}</div>
 <div class="ch-mv">${figures}</div><svg class="ch-ms" data-k="${outcome.key}" role="img"></svg></div>`;
}

export function outcomesCard(id) {
  const data = serviceData(id);
  if (!data || !OUTCOMES.some(({ key }) => data[key]?.some((value) => value != null))) return '';
  return `<div class="card s12"><div class="hd2">
 <h2 data-src="homelessness.leaving">Leaving homelessness</h2>
 <div class="key">
 <span><i style="background:var(--ink);height:3px;width:20px;vertical-align:middle"></i>This area</span>
 <span><i style="background:var(--mute);opacity:.45;height:3px;width:20px;vertical-align:middle"></i>Median of the other ${otherCount(id)}</span>
 </div></div><div class="ch-oc">${OUTCOMES.map((outcome) => outcomeTile(data, outcome)).join('')}</div></div>`;
}

function outcomeMedian(values) {
  return median(values, MINIMUM_PEERS);
}

function peerMedians(id, key) {
  const series = peers(id)
    .filter((city) => city !== id)
    .map((city) => serviceData(city)?.[key])
    .filter(Boolean);
  return Array.from({ length: OUTCOME_YEARS }, (_, i) =>
    outcomeMedian(series.map((values) => values[i])),
  );
}

function medianPath(values, X, Y) {
  let path = '';
  let run = [];
  function finish() {
    if (run.length) path += run.length > 1 ? 'M' + run.join('L') : 'M' + run[0] + 'h0';
    run = [];
  }
  values.forEach((value, k) => {
    if (value == null) finish();
    else run.push(X(k).toFixed(1) + ',' + Y(value).toFixed(1));
  });
  finish();
  return path;
}

function outcomeScale(id, width, values, medians) {
  const span = width - MINI_LEFT - MINI_RIGHT;
  const X = (k) => MINI_LEFT + (k / (OUTCOME_YEARS - 1)) * span;
  const yearX = (year) => X(year - OUTCOME_START);
  const mayors = mayorMarks(
    id,
    OUTCOME_START,
    OUTCOME_END,
    yearX,
    8,
    MINI_BOTTOM,
    width,
    13,
    FISCAL_MIDPOINT,
    width >= MINIMUM_NAME_WIDTH,
  );
  const peak =
    Math.max(
      ...values.filter((value) => value != null),
      ...medians.filter((value) => value != null),
      1,
    ) * 1.08;
  const Y = (value) => MINI_BOTTOM - (value / peak) * (MINI_BOTTOM - mayors.top - 4);
  return { width, span, X, Y, mayors };
}

function outcomeMarkup(values, medians, { width, X, Y, mayors }) {
  const latest = lastIndex(values);
  const right = width - MINI_RIGHT;
  const dot =
    latest < 0
      ? ''
      : `<circle cx="${X(latest).toFixed(1)}" cy="${Y(values[latest]).toFixed(1)}"
 r="4.5" fill="var(--ink)" stroke="var(--card)" stroke-width="2"/>`;
  return `<line x1="${MINI_LEFT}" x2="${right}" y1="${MINI_BOTTOM}" y2="${MINI_BOTTOM}" stroke="var(--line)"/>
 ${mayors.svg}
 <path d="${medianPath(medians, X, Y)}" fill="none" stroke="var(--mute)" stroke-opacity=".45"
 stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
 ${linePaths(values, X, Y, 'var(--ink)')}${dot}
 <text x="${MINI_LEFT}" y="${MINI_HEIGHT - 4}" style="font-size:14px;fill:var(--mute)">${OUTCOME_START}</text>
 <text x="${right}" y="${MINI_HEIGHT - 4}" text-anchor="end" style="font-size:14px;fill:var(--mute)">${OUTCOME_END}</text>
 ${guide(width, MINI_HEIGHT, mayors.top, MINI_BOTTOM)}`;
}

function wireOutcome(svg, id, outcome, values, medians, { span, X, Y }) {
  svg.onpointermove = (event) => {
    const bounds = svg.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const position = ((x - MINI_LEFT) / span) * (OUTCOME_YEARS - 1);
    const k = Math.max(0, Math.min(OUTCOME_YEARS - 1, Math.round(position)));
    moveGuide(svg, '.ch-hl', X(k));
    if (values[k] == null) return hover.hide();
    const year = OUTCOME_START + k;
    const mayor = mayorAt(id, year, FISCAL_MIDPOINT);
    const rows = [];
    if (medians[k] != null)
      rows.push(['gov', 'Median of the other ' + otherCount(id), outcome.format(medians[k])]);
    if (mayor) rows.push(['', 'Mayor', mayor]);
    hover.show(
      { label: outcome.name, value: outcome.format(values[k]), unit: 'in ' + year, rows },
      bounds.left + X(k),
      event.clientY,
      svg,
      [[X(k), Y(values[k]), 'ink']],
    );
  };
  hideGuide(svg);
}

export function drawOutcomes(root, id) {
  const data = serviceData(id);
  if (!data) return;
  for (const svg of root.querySelectorAll('.ch-ms')) {
    const width = svg.clientWidth;
    if (!width) continue;
    const outcome = OUTCOMES.find((item) => item.key === svg.dataset.k);
    const values = data[outcome.key] || [];
    const medians = peerMedians(id, outcome.key);
    const scale = outcomeScale(id, width, values, medians);
    const label = values
      .map(
        (value, k) => `${OUTCOME_START + k}: ${value == null ? 'no data' : outcome.format(value)}`,
      )
      .join(', ');
    svg.style.height = MINI_HEIGHT + 'px';
    svg.setAttribute('viewBox', `0 0 ${width} ${MINI_HEIGHT}`);
    svg.setAttribute('aria-label', outcome.name + ': ' + label);
    svg.innerHTML = outcomeMarkup(values, medians, scale);
    wireOutcome(svg, id, outcome, values, medians, scale);
  }
}
