// All figures and the notes below the charts.
import { cityNames } from '../cities.js';
import { escapeHtml } from '../lib/format.js';
import { hover } from '../lib/ui.js';
import { selectedCity } from './selection.js';
import { statistics, isRanked } from './statistics.js';
import { changeFor, missingLabel, missingReason, ink } from './values.js';

// Both disclosures keep their state when the city, measures or topic change.
const expanded = {};

function shade(value, median) {
  if (value == null || !median || value <= 0) return '';
  // Log ratios give equal weight to doubling and halving the median.
  const distance = Math.max(-1, Math.min(1, Math.log2(value / median) / 1.5));
  const strength = (3 + 11 * (1 + distance)).toFixed(1);
  return `background:color-mix(in srgb,var(--edu) ${strength}%,transparent)`;
}

function columnHeading(measure) {
  const change = measure.change ? `<small>${measure.change.label.toLowerCase()}</small>` : '';
  return `<th scope="col"><span data-src="${measure.source}">${escapeHtml(measure.name)}</span>${change}</th>`;
}

function changeMarkup(change) {
  if (!change) return '';
  const style = change.tone ? ` style="color:${ink(change.tone)}"` : '';
  const year = change.year ? ' since ' + change.year : '';
  return `<small class="cx-dl"${style}>${change.text}${year}</small>`;
}

function valueMarkup(measure, id, value, ranked) {
  let style = '';
  if (!ranked) style = ' class="aux"';
  else if (measure.tone) style = ` style="color:${ink(measure.tone(value))}"`;
  const year = value != null && measure.yearLabel?.(id);
  let text = missingLabel(measure, id);
  if (value != null) {
    text = measure.format(value);
    if (measure.margin) text += ' ±' + Math.round(measure.margin(id));
  }
  return `<span${style}>${text}${year ? ` <small>${year}</small>` : ''}</span>`;
}

function cell(topic, measure, id, first) {
  const value = measure.value(id);
  const ranked = isRanked(measure, id);
  const change = changeFor(measure, id);
  const reasons = new Set([measure.exclusion?.(id), change?.why, measure.previousOmission?.(id)]);
  const why =
    value == null ? missingReason(topic.id, measure, id) : [...reasons].filter(Boolean).join(' ');
  let attributes = '';
  if (ranked && !measure.noZero && !measure.tableOnly)
    attributes = ` style="${shade(value, statistics(measure).median)}"`;
  if (why)
    attributes += ` tabindex="0" data-why="${escapeHtml(why)}" data-n="${escapeHtml(cityNames[id])}"`;
  const source = first ? ` data-src="${measure.source}"` : '';
  const label =
    escapeHtml(measure.name) + (change ? ', ' + measure.change.label.toLowerCase() : '');
  const field = `<span class="cx-field"${source}>${label}</span>`;
  return `<td${attributes}>${valueMarkup(measure, id, value, ranked)}${field}${changeMarkup(change)}</td>`;
}

function row(topic, columns, id, first) {
  const area = topic.area?.(id);
  const link = `<a href="${topic.href(id)}">${escapeHtml(cityNames[id])}</a>`;
  return `<tr${id === selectedCity ? ' class="on"' : ''}>
    <th scope="row">${link}${area ? `<small>${escapeHtml(area)}</small>` : ''}</th>
    ${columns.map((measure) => cell(topic, measure, id, first)).join('')}
    </tr>`;
}

function table(topic, order, [title, keys]) {
  const columns = keys.map((key) => topic.by[key]);
  const heading = title ? `<h3 class="cx-h3">${title}</h3>` : '';
  return `${heading}<div class="cx-sc"><table class="cx-g">
      <thead><tr><th scope="col">City</th>${columns.map(columnHeading).join('')}</tr></thead>
      <tbody>${order.map((id, index) => row(topic, columns, id, index === 0)).join('')}</tbody>
    </table></div>`;
}

export function figures(topic, measure) {
  const order = statistics(measure).all;
  return `<div class="card s12 foot cx-all">
    <details data-d="all"${expanded.all ? ' open' : ''}><summary>All figures</summary>
      ${topic.tables.map((section) => table(topic, order, section)).join('')}
    </details></div>`;
}

const GUIDE =
  'Ranks, medians and charts use the selected group. Population groups use the latest city ' +
  'population in the budget data. Regions follow the Census Bureau. Rankings run from the highest ' +
  'to the lowest comparable figure. A city without a figure is listed last, without a rank or a line. ' +
  'Select a gap to see more cities. The bar under a city is in proportion to its figure. Each strip ' +
  'runs from the lowest to the highest city, with a line at the median. On the time chart, hover to ' +
  'see another city near the pointer for that year.';

export function notes(items) {
  return `<div class="card s12 foot">
    <details data-d="notes"${expanded.notes ? ' open' : ''}><summary>Notes and sources</summary>
      <ul class="notes">${[...items, GUIDE].map((text) => `<li>${text}</li>`).join('')}</ul>
    </details></div>`;
}

export function bindTable(root) {
  for (const details of root.querySelectorAll('details[data-d]')) {
    details.ontoggle = () => {
      expanded[details.dataset.d] = details.open;
    };
  }
  for (const cell of root.querySelectorAll('[data-why]')) {
    const show = () => {
      const box = cell.getBoundingClientRect();
      hover.show(
        {
          label: cell.dataset.n,
          value: cell.firstElementChild.textContent,
          unit: cell.dataset.why,
        },
        box.left,
        box.top,
      );
    };
    cell.onpointerenter = show;
    cell.onfocus = show;
    cell.onpointerleave = hover.hide;
    cell.onblur = hover.hide;
  }
}
