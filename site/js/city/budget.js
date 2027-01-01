// One city's budget, with a year selector shared by the charts.
import { barHeight } from '../lib/layout.js';
import { cityCount, dataset } from '../cities.js';
import { escapeHtml, formatDollarsShort, formatDollars } from '../lib/format.js';
import { mayorAt, mayorLines } from '../lib/mayors.js';
import { chartMotion, hover } from '../lib/ui.js';
import { byId } from '../lib/dom.js';
import { currentPage, redraw, views } from '../router.js';
import {
  FIRST_YEAR,
  LAST_YEAR,
  YEAR_COUNT,
  selection,
  totalSpending,
  change,
  doubtful,
  breakYear,
  crossesBreak,
  reason,
  reasonAttributes,
} from './budget/data.js';
import { notesCard } from './budget/notes.js';
import { spendingTable, revenueCard, debtCard } from './budget/tables.js';
import { changes } from './budget/changes.js';
import { comparisonRows, drawComparisons } from './budget/comparison.js';
import { drawFlow } from './budget/flow.js';

const WIDE_SCREEN = 1080;
const PLAY_INTERVAL = 1300;
const YEAR_LABEL_HEIGHT = 26;
const MINIMUM_BAR_SPACE = 60;
const MINIMUM_NAME_WIDTH = 200;
const MAYOR_FONT = 14;
const MAYOR_ROW_HEIGHT = MAYOR_FONT + 3;

// Playback and the last dimensions used for the visible city.
let cityId = '';
let timer = 0;
let tileWidth = 0;
let stripWidth = 0;
let lastFlow = { width: 0, id: '', year: 0 };

function stop() {
  clearInterval(timer);
  timer = 0;
  selection.playing = false;
}

function switchCity(id) {
  if (cityId === id) return;
  stop();
  cityId = id;
}

function yearBar(id, amount, i, peak) {
  const year = dataset.money[id].y0 + i;
  const selected = i === selection.year - FIRST_YEAR;
  const suspect = doubtful(id, 'total', year);
  let style = '';
  if (selected) style = 'cm-on';
  else if (i === selection.base - FIRST_YEAR) style = 'base';
  if (suspect) style += ' cm-dbt';
  const label = (LAST_YEAR - year) % 2 === 0 ? '’' + String(year).slice(2) : '&nbsp;';
  const height = ((amount / peak) * barHeight()).toFixed(1);
  return `<button type="button" data-k="${i}" data-tot="${amount}" aria-pressed="${selected}" class="${style}"
 aria-label="${year}, ${formatDollars(amount)}${suspect ? ', figure doubtful' : ''}">
 <i data-mh="cm-b-${id}-${i}" style="height:${height}px"></i>${label}</button>`;
}

function yearControls(id, totals) {
  const peak = Math.max(...totals);
  const bars = totals.map((amount, i) => yearBar(id, amount, i, peak)).join('');
  const options = Array.from({ length: YEAR_COUNT - 1 }, (_, i) => {
    const year = FIRST_YEAR + i;
    return `<option value="${year}"${year === selection.base ? ' selected' : ''}>${year}</option>`;
  }).join('');
  return `<div class="ly"><div data-tools>
 <label><span class="lo">Compare with</span><span class="sh">Since</span>
 <select id="cm-base" aria-label="Compare with year">${options}</select></label>
 <button type="button" class="pb" id="cm-play" aria-label="${selection.playing ? 'Pause' : 'Play'}" title="Play every year"></button>
 </div><div class="cm-yw"><svg class="cm-ml" aria-hidden="true"></svg>
 <div id="cm-yrs" class="yrs" style="--n:${YEAR_COUNT}" role="group" aria-label="Year">${bars}</div>
 </div></div>`;
}

function totalChange(id, totals) {
  const { year, base } = selection;
  if (year === base) return { value: '–', since: base };
  const warning = reason(id, 'total', 'total', base, year);
  let since = base;
  if (warning) {
    // A new series can still be compared with its first reliable figure.
    const start = breakYear(id, 'total');
    if (
      !crossesBreak(id, 'total', base, year) ||
      year <= start ||
      doubtful(id, 'total', start) ||
      doubtful(id, 'total', year)
    )
      return { value: '–', since, warning };
    since = start;
  }
  return { value: change(totals[year - FIRST_YEAR], totals[since - FIRST_YEAR]), since };
}

function headline(id) {
  const { year } = selection;
  const totals = Array.from({ length: YEAR_COUNT }, (_, i) => totalSpending(id, i));
  const k = year - FIRST_YEAR;
  const population = dataset.money[id].pop[k];
  const { value, since, warning } = totalChange(id, totals);
  return `<div class="card big s12 lead cm-big"><div>
 <h1 data-src="budget.total">Local spending per resident, ${year}</h1>
 <b data-mn="cm-total-${id}">${formatDollars(totals[k])}</b>
 <p class="ld">
 <span><strong${reasonAttributes(warning, 'Total spending')}>${value}</strong> <span>since ${since}</span></span>
 <span><strong>${population ? formatDollarsShort(totals[k] * population) : '–'}</strong> <span>in total</span></span>
 <span><span>All dollars are 2024 dollars</span></span>
 </p>${dataset.noRank?.[id]?.items.includes('total') ? `<p>${escapeHtml(dataset.noRank[id].note)}</p>` : ''}</div>${yearControls(id, totals)}</div>`;
}

function html({ id }) {
  switchCity(id);
  const { year, base } = selection;
  return `${headline(id)}
 <div class="cm-col">${revenueCard(id)}${debtCard(id)}</div>
 <div class="card cm-s6"><div class="hd2">
 <h2 data-src="budget.type">Spending by type</h2><span class="aux">Per resident</span>
 </div>${spendingTable(id)}</div>
 <div class="card s12"><div class="hd2">
 <h2 data-src="budget.changes">Biggest changes</h2>
 <span class="aux">${year === base ? '' : `Per resident, ${base} to ${year}`}</span>
 </div>${changes(id)}</div>
 <div class="card s12"><div class="hd2">
 <h2 data-src="budget.who">Who spends it</h2><span class="aux">Per resident, ${year}</span>
 </div><div class="cm-gv"></div>
 <svg class="cm-flow" role="group" aria-label="Flow of ${year} spending per resident from governments to types of spending to items"></svg>
 </div>
 <div class="card s12"><div class="hd2">
 <h2 data-src="budget.compare">Compared with the other ${cityCount - 1}</h2><span class="aux">Per resident, ${year}</span>
 </div><div class="cm-sl">${comparisonRows(id)}</div></div>
 ${notesCard(id)}`;
}

function drawMayors(root, id) {
  const wrapper = root.querySelector('.cm-yw');
  const years = byId('cm-yrs');
  const svg = root.querySelector('.cm-ml');
  if (!wrapper || !years || !svg || !years.clientWidth) return;
  const width = years.clientWidth;
  const X = (x) => ((x - FIRST_YEAR + 0.5) / YEAR_COUNT) * width;
  const { rows } = mayorLines(id, FIRST_YEAR, LAST_YEAR, X, 40, 0, width, MAYOR_FONT, 0);
  const top = rows ? rows * MAYOR_ROW_HEIGHT + 4 : 0;
  wrapper.style.setProperty('--mt', top + 'px');
  const height = wrapper.clientHeight;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.height = height + 'px';
  svg.innerHTML = mayorLines(id, FIRST_YEAR, LAST_YEAR, X, top, height, width, MAYOR_FONT, 0).svg;
}

function tableMayors(svg, id) {
  const width = svg.clientWidth;
  if (width < MINIMUM_NAME_WIDTH) {
    svg.style.height = '0';
    svg.innerHTML = '';
    return;
  }
  const X = (x) => ((x - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * width;
  const { rows } = mayorLines(id, FIRST_YEAR, LAST_YEAR, X, 40, 40, width, MAYOR_FONT, 0);
  const height = rows ? rows * MAYOR_ROW_HEIGHT + 2 : 0;
  svg.style.height = height + 'px';
  svg.setAttribute('viewBox', `0 0 ${width} ${height || 1}`);
  svg.innerHTML = height
    ? mayorLines(id, FIRST_YEAR, LAST_YEAR, X, height, height, width, MAYOR_FONT, 0).svg
    : '';
}

function fitBars() {
  const years = byId('cm-yrs');
  if (!years || innerWidth <= WIDE_SCREEN) return;
  const height = years.clientHeight - YEAR_LABEL_HEIGHT;
  if (height < MINIMUM_BAR_SPACE) return;
  const totals = [...years.children].map((button) => +button.dataset.tot);
  const peak = Math.max(...totals);
  years.querySelectorAll('button').forEach((button, i) => {
    button.firstElementChild.style.height = ((totals[i] / peak) * height).toFixed(1) + 'px';
  });
}

function selectYear(year, base, selector) {
  selection.year = year;
  selection.base = base;
  redraw();
  document.querySelector(selector)?.focus({ preventScroll: true });
}

function togglePlayback() {
  const play = (year) => selectYear(year, selection.base, '#cm-play');
  if (selection.playing) {
    stop();
    play(selection.year);
    return;
  }
  selection.playing = true;
  play(selection.year >= LAST_YEAR ? FIRST_YEAR : selection.year + 1);
  timer = setInterval(() => {
    const page = currentPage();
    if (
      !page ||
      page.topic !== 'budget' ||
      page.id !== cityId ||
      byId('ct').hidden ||
      document.hidden
    ) {
      stop();
      return;
    }
    const next = Math.min(selection.year + 1, LAST_YEAR);
    if (next >= LAST_YEAR) stop();
    play(next);
  }, PLAY_INTERVAL);
}

function yearTip(id, button) {
  const k = +button.dataset.k;
  const year = dataset.money[id].y0 + k;
  const mayor = mayorAt(id, year, 0);
  const rows = [];
  if (doubtful(id, 'total', year)) rows.push(['', 'Figure', 'Doubtful']);
  if (mayor) rows.push(['', 'Mayor', mayor]);
  return {
    label: String(year),
    value: formatDollars(totalSpending(id, k)),
    unit: 'per resident',
    rows,
  };
}

function wireYears(id) {
  const years = byId('cm-yrs');
  years.onpointermove = (event) => {
    const button = event.target.closest('[data-k]');
    if (button) hover.show(yearTip(id, button), event.clientX, event.clientY);
    else hover.hide();
  };
  years.onpointerleave = () => hover.hide();
  years.onfocusin = (event) => {
    const button = event.target.closest('[data-k]');
    if (!button?.matches(':focus-visible')) return;
    const bounds = button.getBoundingClientRect();
    hover.show(yearTip(id, button), bounds.left + bounds.width / 2, bounds.top);
  };
  years.onfocusout = () => hover.hide();
  years.onclick = (event) => {
    const button = event.target.closest('[data-k]');
    if (!button) return;
    stop();
    hover.hide();
    const year = dataset.money[id].y0 + Number(button.dataset.k);
    selectYear(year, selection.base, `#cm-yrs [data-k="${button.dataset.k}"]`);
  };
  byId('cm-base').onchange = (event) => selectYear(selection.year, +event.target.value, '#cm-base');
  byId('cm-play').onclick = togglePlayback;
}

function ready({ id, root }) {
  switchCity(id);
  drawMayors(root, id);
  fitBars();
  root.querySelectorAll('.cm-mn').forEach((svg) => tableMayors(svg, id));
  lastFlow = drawFlow(root, id);
  stripWidth = drawComparisons(root, id);
  wireYears(id);
  for (const element of root.querySelectorAll('[data-why]')) {
    const show = (x, y) =>
      hover.show({ label: element.dataset.nm, value: '–', unit: element.dataset.why }, x, y);
    element.onpointermove = (event) => show(event.clientX, event.clientY);
    element.onpointerleave = hover.hide;
    element.onfocus = () => {
      const { left, bottom } = element.getBoundingClientRect();
      show(left, bottom);
    };
    element.onblur = hover.hide;
  }
}

function layout() {
  const page = currentPage();
  const root = byId('ct');
  if (!page || page.topic !== 'budget' || page.id === 'compare' || root.hidden) return;
  const { id } = page;
  if (root.querySelector('.cm-yw') && tileWidth !== byId('cm-yrs').clientWidth) {
    tileWidth = byId('cm-yrs').clientWidth;
    drawMayors(root, id);
    root.querySelectorAll('.cm-mn').forEach((svg) => tableMayors(svg, id));
  }
  fitBars();
  const flow = root.querySelector('.cm-flow');
  if (
    flow?.clientWidth &&
    (flow.clientWidth !== lastFlow.width || id !== lastFlow.id || selection.year !== lastFlow.year)
  )
    lastFlow = drawFlow(root, id);
  const strip = root.querySelector('.cm-sv');
  if (strip?.clientWidth && strip.clientWidth !== stripWidth)
    stripWidth = drawComparisons(root, id);
}
views.city.budget = { html, ready };
addEventListener('hashchange', () => {
  const page = currentPage();
  if (!page || page.topic !== 'budget' || page.id !== cityId) stop();
});
chartMotion.layouts.push(layout);
new ResizeObserver(layout).observe(byId('ct'));
