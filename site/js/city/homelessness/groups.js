// Counts for overlapping groups, using years with a full count.
import { areaId, cityNote, dataset, lastIndex } from '../../cities.js';
import { escapeHtml, formatNumber, formatChange } from '../../lib/format.js';
import { mayorTerms } from '../../lib/mayors.js';
import { hover } from '../../lib/ui.js';
import {
  FIRST_YEAR,
  LAST_YEAR,
  YEAR_COUNT,
  BASE_YEAR,
  JANUARY,
  counts,
  total,
  crosses,
  serviceData,
  countMayor,
  earlierIndex,
  trendColor,
  tone,
} from './data.js';
import { linePaths } from './charts.js';
import { drawGroupMayors } from './mayors.js';

const GROUPS = [
  ['families', 'People in families'],
  ['chronic', 'Long-term homeless'],
  ['veterans', 'Veterans'],
  ['youth', 'Young people alone'],
];
const TREND_WIDTH = 200;
const TREND_HEIGHT = 32;

function groupSeries(id) {
  const totals = new Map(
    counts(id)
      .filter((row) => row[2] != null)
      .map((row) => [row[0], total(row)]),
  );
  const groups = [];
  const isolated = cityNote(areaId(id, 'homeless'), 'homelessness').isolatedGroup;
  for (const [key, name] of GROUPS) {
    const series = serviceData(id)?.groups?.[key];
    if (!series) continue;
    const values = series.map((value, i) => (totals.has(FIRST_YEAR + i) ? value : null));
    const latest = lastIndex(values);
    if (latest < 0) continue;
    const year = FIRST_YEAR + latest;
    const share = (values[latest] / totals.get(year)) * 100;
    const base = earlierIndex(values, FIRST_YEAR, latest);
    const comparable = base >= 0 && values[base] > 0 && !crosses(id, FIRST_YEAR + base, year);
    const change = comparable ? values[latest] / values[base] - 1 : null;
    const warning =
      key === isolated?.key && values[isolated.year - FIRST_YEAR] != null ? isolated : null;
    groups.push({ name, values, latest, year, share, base, change, warning });
  }
  return groups;
}

function groupChange({ change, base }) {
  if (change == null) return '<b style="color:var(--mute)">–</b>';
  const year = FIRST_YEAR + base;
  const since = year === BASE_YEAR ? '' : `<small>since ${year}</small>`;
  return `<b ${tone(trendColor(change))}>${formatChange(change)}${since}</b>`;
}

function groupRow(group, i) {
  const { name, values, latest, year, share } = group;
  const first = values.findIndex((value) => value != null);
  const amount = formatNumber(values[latest]);
  const history =
    first === latest ? '' : `${formatNumber(values[first])} in ${FIRST_YEAR + first}, `;
  const label = `${name}: ${history}${amount} in ${year}`;
  return `<div class="ch-r"><span>${name}</span>
 <svg class="ch-sp" data-r="${i}" viewBox="0 0 ${TREND_WIDTH} ${TREND_HEIGHT}"
 preserveAspectRatio="none" role="img" aria-label="${label}"></svg>
 <span class="ch-n">${amount}<small>${year}</small></span>
 ${groupChange(group)}<span class="ch-n">${share < 1 ? '<1' : Math.round(share)}%</span></div>`;
}

export function groupsCard(id) {
  const groups = groupSeries(id);
  if (!groups.length) return '';
  const reason = groups.find((group) => group.warning)?.warning.reason;
  const hasBase = groups.some((group) => group.base >= 0);
  return `<div class="card s7"><div class="hd2">
 <h2 data-src="homelessness.who">Who is homeless</h2><span class="aux">Groups overlap</span></div>
 <div class="ch-r ch-h"><span></span><span class="ch-mn" aria-hidden="true"></span>
 <span>Latest</span><span>${hasBase ? 'Since 2019' : ''}</span><span>Share</span></div>
 <div class="ch-rows">${groups.map(groupRow).join('')}</div>
 ${reason ? `<p class="aux">${escapeHtml(reason)}</p>` : ''}</div>`;
}

function wireGroup(svg, id, group) {
  svg.onpointermove = (event) => {
    const bounds = svg.getBoundingClientRect();
    const position = ((event.clientX - bounds.left) / bounds.width) * (YEAR_COUNT - 1);
    const k = Math.max(0, Math.min(YEAR_COUNT - 1, Math.round(position)));
    const value = group.values[k];
    if (value == null) return hover.hide();
    const year = FIRST_YEAR + k;
    const mayor = countMayor(id, year);
    hover.show(
      {
        label: group.name,
        value: formatNumber(value),
        unit: 'in ' + year + (group.warning?.year === year ? ' · projection error' : ''),
        rows: mayor ? [['', 'Mayor', mayor]] : [],
      },
      event.clientX,
      event.clientY,
    );
  };
  svg.onpointerleave = hover.hide;
}

function groupTrend(svg, id, group, lines) {
  const { values, change } = group;
  const peak = Math.max(...values.filter((value) => value != null), 1);
  const X = (k) => (k / (YEAR_COUNT - 1)) * TREND_WIDTH;
  const Y = (value) => 30 - (value / peak) * 27;
  const color = `var(--${trendColor(change ?? 0)})`;
  const cut = dataset.homeless[id].base - FIRST_YEAR;
  const isolated = group.warning?.year - FIRST_YEAR;
  svg.innerHTML = `<line x1="0" x2="${TREND_WIDTH}" y1="31.5" y2="31.5" stroke="var(--line)" vector-effect="non-scaling-stroke"/>
 ${lines}${linePaths(values, X, Y, color, 'vector-effect="non-scaling-stroke"', cut, isolated)}`;
  wireGroup(svg, id, group);
}

export function drawGroups(root, id) {
  const charts = root.querySelectorAll('.ch-sp');
  if (!charts.length) return;
  const groups = groupSeries(id);
  const lines = mayorTerms(id, FIRST_YEAR, LAST_YEAR, JANUARY)
    .filter((term) => term.x != null)
    .map((term) => {
      const x = (((term.x - FIRST_YEAR) / (YEAR_COUNT - 1)) * TREND_WIDTH).toFixed(1);
      return `<line x1="${x}" x2="${x}" y1="0" y2="${TREND_HEIGHT}" stroke="var(--mute)"
 stroke-opacity=".7" vector-effect="non-scaling-stroke"/>`;
    })
    .join('');
  for (const svg of charts) groupTrend(svg, id, groups[+svg.dataset.r], lines);
  const labels = root.querySelector('.ch-mn');
  if (labels?.clientWidth) drawGroupMayors(labels, id);
}
