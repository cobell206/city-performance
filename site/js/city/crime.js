// Major crimes, reports by offense, police staffing and comparisons with other cities.
import { barHeight } from '../lib/layout.js';
import {
  cityNote,
  crimeBreak,
  crimeChangeReason,
  crimeWarning,
  dataset,
  lastIndex,
} from '../cities.js';
import { escapeHtml } from '../lib/format.js';
import { byId } from '../lib/dom.js';
import { mayorAt } from '../lib/mayors.js';
import { chartMotion, hover } from '../lib/ui.js';
import { currentPage, redraw, views } from '../router.js';
import {
  BASELINE,
  change,
  FIRST_YEAR,
  formatCount,
  LAST,
  majorCrimes,
  MOBILE_WIDTH,
  YEAR_COUNT,
} from './crime/data.js';
import { chartCards, drawCharts } from './crime/charts.js';
import { drawMayorNames } from './crime/mayors.js';
import { comparison, drawStrips } from './crime/strips.js';
import { offenseTable, bindSparklines } from './crime/table.js';

const LARGE_WIDTH = 1080;
const EXTRA_WIDE = 1200;
const MIN_BAR_HEIGHT = 2;
const CHARTS = '.cc-sv,.cc-lc,#cc-y,.cc-mn';

// Only a click on a bar overrides the latest complete year.
let requestedYear;

// The current table and strips supply the data for hover cards and resizing.
let rows = [];
let strips = [];
let lastWidths = '';

function periodNote(period, months, detail) {
  if (!period) return detail;
  const range = period.d ? 'dates in' : 'months of';
  return (
    `2026 so far compares the same ${range} 2025 and 2026 (${months}). ` +
    'The 2026 figures are preliminary and usually rise as reports are added. ' +
    'The name above that column is the mayor in those months.' +
    (detail ? ' ' + detail : '')
  );
}

function sources(crime, note, { rapeYear, months }) {
  const items = [
    'Counts are offenses reported to police and passed to the FBI, whether or not anyone ' +
      'is arrested. More reports can mean more reporting, not only more crime.',
    'Major crimes here are murder, robbery, aggravated assault, burglary, theft and car ' +
      'theft. The total is blank for a year when any of the six is missing. Rape and ' +
      'shooting victims are shown on their own rows and are not part of the total.',
    crime.rape &&
      `Rape counts here start in ${rapeYear}, after the federal definition was widened from 2013 on. ` +
        'Earlier years are not comparable.',
    crime.shoot &&
      `Shooting victims are from the police department, not the FBI${note.shooting || ''}.`,
    note.source,
    note.officers,
    'The FBI’s definitions of aggravated assault and theft differ from those some police ' +
      'departments use, so figures here may not match a city’s own reports. Theft counts ' +
      'larceny of any value.',
    (note.replacements
      ? 'Missing or clearly incomplete FBI figures were replaced with ' +
        `the police department’s own where comparable: ${note.replacements}. `
      : '') +
      'Other missing years are left blank. Blank years break the lines instead of being bridged.',
    periodNote(crime.ytd, months, note.ytd),
    crime.crimeStart
      ? 'The lighter lines show earlier counts.'
      : 'The small charts are grey through 2019. A disputed change stays grey or breaks the line. The later line is red if the selected year is at least 3% above 2019 and green if at least 3% below.',
    'Violent crime is murder, robbery and aggravated assault. Property crime is burglary, ' +
      'theft and car theft. A year is blank when any part is missing. The FBI revised its ' +
      'population estimates in 2010 and 2022, which would put small steps in the rates, so ' +
      'the rates divide by a population that runs in straight lines between the 2010, 2020 ' +
      'and 2025 values. The faint lines are the median of the other cities.',
    'Vertical lines mark when each mayor took office. They show timing, not cause: the ' +
      'pandemic began in 2020, for example, and police and courts, state law and the economy ' +
      'all matter too. Much of this is decided by counties and states.',
    'Per 100,000 divides the count by the city’s population. Rank 1 is the highest among ' +
      'cities with figures. In the comparison, each row has its own scale, from zero to the ' +
      'highest city. Officers are sworn police officers, in the latest year available.',
    note.text,
    note.burglary,
    'Source: FBI <a href="https://cde.ucr.cjis.gov/">Crime Data Explorer</a>.',
  ];
  return `<div class="card s12 foot">
<details>
<summary>Notes and sources</summary>
<ul class="notes">${items
    .filter(Boolean)
    .map((item) => `<li>${item}</li>`)
    .join('')}</ul>
</details>
</div>`;
}

function yearLabel(k) {
  const dense = innerWidth > EXTRA_WIDE || (innerWidth > MOBILE_WIDTH && innerWidth <= LARGE_WIDTH);
  const step = dense ? 2 : 4;
  if (k === BASELINE || ((LAST - k) % step === 0 && Math.abs(k - BASELINE) > 1)) {
    return '’' + String(FIRST_YEAR + k).slice(2);
  }
  return '&nbsp;';
}

function yearButton(id, total, k, active, max) {
  const height = total == null ? 0 : Math.max(MIN_BAR_HEIGHT, (total / max) * barHeight());
  const label = total == null ? 'not reported in full' : formatCount(total) + ' major crimes';
  const key = total == null ? '' : `data-mh="cc-${id}-${k}"`;
  const baseline =
    k === BASELINE &&
    k < active &&
    !crimeChangeReason(id, 'ALL', FIRST_YEAR + k, FIRST_YEAR + active)
      ? 'base'
      : '';
  return `<button data-y="${k}" ${total == null ? 'disabled' : ''} aria-pressed="${k === active}"
 class="${baseline}" aria-label="${FIRST_YEAR + k}, ${label}">
<i ${key} style="height:${height}px"></i>${yearLabel(k)}</button>`;
}

function headline(id, totals, active) {
  const max = Math.max(...totals.map((value) => value || 0), 1);
  const year = FIRST_YEAR + active;
  const warning = crimeWarning(id);
  const reasons = new Set([crimeBreak(id, FIRST_YEAR)]);
  const total = totals[active];
  const changes = [...new Set([BASELINE, active - 1])]
    .filter((k) => k >= 0 && k < active && totals[k])
    .map((k) => {
      const reason = crimeChangeReason(id, 'ALL', FIRST_YEAR + k, year);
      if (reason) reasons.add(reason);
      return `<span><strong>${reason ? '–' : change(total, totals[k])}</strong> <span>since ${FIRST_YEAR + k}</span></span>`;
    })
    .join('');
  const bars = totals.map((value, k) => yearButton(id, value, k, active, max));
  return `<div class="card big s5 lead">
<div>
<h1 data-src="crime.total">Major crimes reported, ${year}</h1>
<b data-mn="cc-${id}">${formatCount(total)}</b>
<p class="ld">${total == null ? 'Incomplete count' : changes}</p>
${[...reasons, warning]
  .filter(Boolean)
  .map((text) => `<p>${escapeHtml(text)}</p>`)
  .join('')}
</div>
<div class="ly">
<div class="cc-mw">
<div class="cc-my" aria-hidden="true"></div>
<div id="cc-y" class="yrs cc-y" role="group" aria-label="Year">${bars.join('')}</div>
</div>
</div>
</div>`;
}

function html({ id }) {
  const crime = dataset.crime[id];
  const note = cityNote(id, 'crime');
  const totals = Array.from({ length: YEAR_COUNT }, (_, k) => majorCrimes(id, k));
  const latest = lastIndex(totals);
  const active =
    requestedYear ??
    (latest >= 0
      ? latest
      : totals.findLastIndex((_, k) => Object.values(crime.v).some((series) => series[k] != null)));
  requestedYear = undefined;
  const table = offenseTable(id, crime, note, active);
  const peers = comparison(id, note);
  rows = table.rows;
  strips = peers.strips;
  return (
    headline(id, totals, active) +
    table.html +
    chartCards(id) +
    peers.html +
    sources(crime, note, table)
  );
}

function bindYears(root, id) {
  const bars = root.querySelector('#cc-y');
  if (!bars) return;
  bars.addEventListener('click', (event) => {
    const button = event.target.closest('[data-y]');
    if (!button || button.disabled) return;
    const selectedYear = +button.dataset.y;
    requestedYear = selectedYear;
    redraw();
    root.querySelector(`#cc-y [data-y="${selectedYear}"]`)?.focus({ preventScroll: true });
  });
  bars.onpointermove = (event) => {
    const button = event.target.closest('[data-y]');
    if (!button) return hover.hide();
    const k = +button.dataset.y;
    const year = FIRST_YEAR + k;
    const mayor = mayorAt(id, year);
    hover.show(
      {
        label: String(year),
        value: formatCount(majorCrimes(id, k)),
        unit: 'major crimes',
        rows: mayor ? [['', 'Mayor', mayor]] : [],
      },
      event.clientX,
      event.clientY,
    );
  };
  bars.onpointerleave = hover.hide;
}

function chartWidths(root) {
  const widths = [...root.querySelectorAll(CHARTS)].map((element) => element.clientWidth);
  return widths.join(',') + '|' + innerWidth;
}

function paint(root, id) {
  lastWidths = chartWidths(root);
  drawMayorNames(root, id);
  drawStrips(root, id, strips);
  drawCharts(root, id);
}

function ready({ id, root }) {
  bindYears(root, id);
  bindSparklines(root, id, rows);
  paint(root, id);
}
views.city.crime = { html, ready };

function layout() {
  const page = currentPage();
  const root = byId('ct');
  if (page?.topic !== 'crime' || page.id === 'compare' || root.hidden) return;
  if (!root.querySelector('.cc-sv')?.clientWidth) return;
  if (chartWidths(root) !== lastWidths) paint(root, page.id);
}

chartMotion.layouts.push(layout);
new ResizeObserver(layout).observe(byId('ct'));
