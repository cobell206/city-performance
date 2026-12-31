// A city's homeless counts, services and comparisons with other areas.
import { barHeight } from '../lib/layout.js';
import {
  areaId,
  cityNames,
  cityNote,
  dataset,
  homelessBaseline,
  latestFullCount,
  outsideShare,
} from '../cities.js';
import { escapeHtml, formatNumber, formatChange } from '../lib/format.js';
import { chartMotion, hover } from '../lib/ui.js';
import { byId } from '../lib/dom.js';
import { currentPage, views } from '../router.js';
import {
  FIRST_YEAR,
  YEAR_COUNT,
  percent,
  counts,
  total,
  crosses,
  countMayor,
} from './homelessness/data.js';
import { notesCard } from './homelessness/notes.js';
import { comparisonCard, drawComparisons } from './homelessness/comparison.js';
import { groupsCard, drawGroups } from './homelessness/groups.js';
import { outcomesCard, drawOutcomes } from './homelessness/outcomes.js';
import { bedsCard, fundingCard, drawServices } from './homelessness/services.js';
import { drawCounts } from './homelessness/counts.js';
import { drawYearMayors } from './homelessness/mayors.js';

// Widths of the charts in the last layout.
let lastWidths = '';

function countChange(latest, base, broken, message) {
  if (!base || base === latest) return '';
  const attributes = broken
    ? ` tabindex="0" data-why="${escapeHtml(message)}" aria-label="${escapeHtml(message)}"`
    : '';
  let change = '–';
  if (!broken && total(base)) change = formatChange(total(latest) / total(base) - 1);
  return `<span><strong${attributes}>${change}</strong> <span>since ${base[0]}</span></span>`;
}

function coverage(id) {
  const area = dataset.homeless[id].covers;
  if (!area) return '';
  const shared = areaId(id, 'homeless');
  const detail = shared === id ? '' : ', same count as ' + cityNames[shared];
  return `<p class="ch-cv">${escapeHtml(area)}${detail}</p>`;
}

function countBar(id, year, amount, peak, latest, base, broken) {
  const selected = year === latest;
  const baseline = !broken && base && year === base[0] && !selected;
  const showYear =
    selected || baseline || ((latest - year) % 4 === 0 && Math.abs(year - (base?.[0] || 0)) > 1);
  const label = showYear ? '’' + String(year).slice(2) : '&nbsp;';
  const height = amount ? Math.max(2, (amount / peak) * barHeight(150)).toFixed(1) : 0;
  return `<button type="button" ${amount ? `data-y="${year}"` : 'disabled'} aria-pressed="${selected}"
 class="${baseline ? 'base' : ''}" aria-label="${year}, ${amount ? formatNumber(amount) + ' people' : 'no full count'}">
 <i ${amount ? `data-mh="ch-${id}-${year}"` : ''} style="height:${height}px"></i>${label}</button>`;
}

function headline(id, latest, base, note) {
  const year = latest[0];
  const amount = total(latest);
  const broken = base && crosses(id, base[0], year);
  const reason =
    note.why ||
    'The count changed in ' + dataset.homeless[id].base + ', so the years can’t be compared.';
  const totals = Object.fromEntries(
    counts(id).map((row) => [row[0], row[2] == null ? null : total(row)]),
  );
  const peak = Math.max(...Object.values(totals));
  const bars = Array.from({ length: YEAR_COUNT }, (_, i) => {
    const date = FIRST_YEAR + i;
    return countBar(id, date, totals[date], peak, year, base, broken);
  }).join('');
  return `<div class="card big lead ch-t"><div>
 <h1 data-src="homelessness.total">Homeless people, ${year}</h1>${coverage(id)}
 <b data-mn="ch-${id}">${formatNumber(amount)}</b>
 <p class="ld">${countChange(latest, base, broken, reason)}
 <span><strong>${percent(outsideShare(latest))}</strong> <span>sleeping outside</span></span></p>
 </div><div class="ly"><div class="ch-mw"><div class="ch-my" aria-hidden="true"></div>
 <div class="yrs ch-y" role="group" aria-label="Homeless people by year">${bars}</div>
 </div></div></div>`;
}

function html({ id }) {
  const rows = counts(id);
  const latest = rows && latestFullCount(id);
  if (!latest) return '<div class="card s12"><h2>No data yet</h2></div>';
  const note = cityNote(id, 'homelessness');
  const base = homelessBaseline(id);
  const funding = fundingCard(id);
  return `${headline(id, latest, base, note)}
 <div class="card ch-c"><div class="hd2">
 <h2 data-src="homelessness.inout">In shelters and outside</h2>
 <div class="key"><span><i style="background:var(--edu);width:12px"></i>In shelters</span>
 <span><i style="background:var(--soc);width:12px"></i>Outside</span></div></div>
 <svg id="ch-s" class="ch-sv" data-mt="ch-${id}" role="img"></svg></div>
 ${outcomesCard(id)}${groupsCard(id)}${bedsCard(id, latest)}${funding}
 ${comparisonCard(id, funding)}${notesCard(rows, note)}`;
}

function ready({ id, root }) {
  paint(root, id);
  const reason = root.querySelector('.ch-t [data-why]');
  if (reason) {
    reason.onpointerenter = reason.onfocus = () => {
      const bounds = reason.getBoundingClientRect();
      hover.show(
        { label: 'Change since 2019', value: '–', unit: reason.dataset.why },
        bounds.right,
        bounds.top,
      );
    };
    reason.onpointerleave = reason.onblur = hover.hide;
  }
  for (const button of root.querySelectorAll('.ch-y [data-y]')) {
    button.onpointerenter = button.onfocus = () => {
      const year = +button.dataset.y;
      const row = counts(id).find((row) => row[0] === year);
      const bounds = button.querySelector('i').getBoundingClientRect();
      const mayor = countMayor(id, year);
      hover.show(
        {
          label: button.dataset.y,
          value: formatNumber(total(row)),
          unit: 'people',
          rows: mayor ? [['', 'Mayor', mayor]] : [],
        },
        bounds.right,
        bounds.top,
      );
    };
    button.onpointerleave = button.onblur = hover.hide;
  }
}

function widths(root) {
  const charts = root.querySelectorAll('#ch-s,.ch-ms,.ch-bd,.ch-fd,.ch-y,.ch-mn,.ch-sv2');
  return [...charts].map((chart) => chart.clientWidth).join(',') + '|' + innerWidth;
}

function paint(root, id) {
  lastWidths = widths(root);
  drawCounts(id);
  drawComparisons(root, id);
  drawOutcomes(root, id);
  drawYearMayors(root, id);
  drawGroups(root, id);
  drawServices(root, id);
}

function layout() {
  const page = currentPage();
  const root = byId('ct');
  if (!page || page.topic !== 'homelessness' || page.id === 'compare' || root.hidden) return;
  if (!byId('ch-s')?.clientWidth || widths(root) === lastWidths) return;
  paint(root, page.id);
}
views.city.homelessness = { html, ready };
chartMotion.layouts.push(layout);
new ResizeObserver(layout).observe(byId('ct'));
