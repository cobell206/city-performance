// One dot strip per measure, with the selected city and the group median marked.
import { cityNames } from '../cities.js';
import { escapeHtml, ordinal } from '../lib/format.js';
import { dotLanes, nearestDot } from '../lib/strips.js';
import { hover } from '../lib/ui.js';
import { selectedCity, currentLayout } from './selection.js';
import { statistics, rank, rankText } from './statistics.js';
import { highlight, clearHighlight } from './interactions.js';
import { missingLabel } from './values.js';

const LABEL_HEIGHT = 18;
const MIN_HEIGHT = 46;
const LABEL_WIDTH = 335;
const PADDING = 8;
const DOT_SPACING = 13;
const MEDIAN_HALF_HEIGHT = 10;
const SELECTED_RADIUS = 7;

function rankingLabel(side) {
  if (currentLayout() === 'map') return side ? 'Show on the map' : 'On the map';
  if (side < 0) return 'Show in the right ranking';
  return side ? 'Right ranking' : 'Left ranking';
}

function stripButton(measure, side) {
  const position = rank(measure, selectedCity);
  const value = measure.value(selectedCity);
  const text = value == null ? '–' : measure.format(value);
  const year = measure.test && value != null && measure.yearLabel(selectedCity);
  const label =
    measure.name +
    ': ' +
    (value == null ? missingLabel(measure) : text) +
    (position ? ', ' + rankText(measure, selectedCity) : '') +
    '. ' +
    rankingLabel(side);
  return `<button type="button" class="cx-sp${side < 0 ? '' : ' at' + side}" data-m="${measure.key}"
    aria-pressed="${side >= 0}" aria-label="${escapeHtml(label)}">
    <span>${escapeHtml(measure.name)}</span>
    <b${position ? '' : ' class="aux"'}>${text}${year ? ` <small>${year}</small>` : ''}</b>
    <span class="cx-rk">${position ? ordinal(position) : '–'}</span>
    <span class="cx-sv"><svg data-k="${measure.key}" aria-hidden="true"></svg></span>
    </button>`;
}

export function strips(topic, pair) {
  const buttons = topic.rows.map((key) => {
    const measure = topic.by[key];
    return stripButton(
      measure,
      (currentLayout() === 'map' ? pair.slice(0, 1) : pair).indexOf(measure),
    );
  });
  return `<section class="card cx-st"><div class="hd2"><h2>${topic.strips}</h2></div>
    <div class="cx-sl">${buttons.join('')}</div></section>`;
}

function stripLayout(measure, width, height) {
  const { ranked, lowest, highest, median } = statistics(measure);
  const dense = ranked.length > width / DOT_SPACING;
  const low = measure.value(lowest);
  const high = measure.value(highest);
  const X = (value) =>
    high === low ? width / 2 : PADDING + ((value - low) / (high - low)) * (width - 2 * PADDING);
  const labels = height >= MIN_HEIGHT && width > LABEL_WIDTH && high !== low;
  const baseline = (height - (labels ? LABEL_HEIGHT : 0)) / 2;
  const selected = ranked.includes(selectedCity);
  const offsets = dotLanes(
    ranked.map((id) => [id, X(measure.value(id))]),
    selected ? selectedCity : null,
    dense ? 5 : 8,
    Math.min(dense ? 5 : 7, baseline - 3),
  );
  const dots = ranked.map((id) => [id, measure.value(id), X(measure.value(id)), offsets[id]]);
  return {
    dots,
    baseline,
    dense,
    labels,
    medianX: X(median).toFixed(1),
    selectedX: selected ? X(measure.value(selectedCity)).toFixed(1) : null,
  };
}

function peerDots({ dots, baseline, dense }) {
  return dots
    .filter(([id]) => id !== selectedCity)
    .map(
      ([id, , x, offset]) =>
        `<circle data-c="${id}" cx="${x.toFixed(1)}" cy="${baseline + offset}" r="${dense ? 2.25 : 3.2}"
          fill="var(--mute)" fill-opacity=".6" stroke="var(--card)" stroke-width="${dense ? 0.5 : 1}"/>`,
    )
    .join('');
}

function endLabels(measure, width, height) {
  const { lowest, highest } = statistics(measure);
  const label = (id) => escapeHtml(cityNames[id]) + ' ' + measure.format(measure.value(id));
  return `<text x="0" y="${height - 4}">${label(lowest)}</text>
    <text x="${width}" y="${height - 4}" text-anchor="end">${label(highest)}</text>`;
}

function bindStrip(svg, measure, { dots, baseline }) {
  svg.onpointermove = (event) => {
    if (event.pointerType === 'touch') return;
    const box = svg.getBoundingClientRect();
    const [id, value, x, offset] = nearestDot(
      dots,
      event.clientX - box.left,
      event.clientY - box.top,
      baseline,
    );
    const color = id === selectedCity ? 'soc' : 'edu';
    highlight(id);
    hover.show(
      {
        label: cityNames[id],
        color,
        value: measure.format(value),
        unit: rankText(measure, id),
        rows: [['', 'Median', measure.format(statistics(measure).median)]],
      },
      box.left + x,
      event.clientY,
      svg,
      [[x, baseline + offset, color]],
    );
  };
  svg.onpointerleave = clearHighlight;
}

export function drawStrip(svg, topic) {
  const measure = topic.by[svg.dataset.k];
  const width = svg.clientWidth;
  const height = Math.floor(svg.getBoundingClientRect().height);
  if (!width || !height) return;
  if (!statistics(measure).ranked.length) {
    svg.innerHTML = '';
    svg.onpointermove = null;
    return;
  }
  const layout = stripLayout(measure, width, height);
  const { baseline, medianX, selectedX, labels } = layout;
  const selected = selectedX
    ? `<circle cx="${selectedX}" cy="${baseline}" r="${SELECTED_RADIUS}" fill="var(--soc)" stroke="var(--card)" stroke-width="2"/>`
    : '';
  const medianTop = Math.max(0, baseline - MEDIAN_HALF_HEIGHT);
  const medianBottom = Math.min(height, baseline + MEDIAN_HALF_HEIGHT);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML = `<line x1="4" x2="${width - 4}" y1="${baseline}" y2="${baseline}" stroke="var(--line)" stroke-width="2"/>
    ${peerDots(layout)}
    <line x1="${medianX}" x2="${medianX}" y1="${medianTop}" y2="${medianBottom}"
    stroke="var(--ink)" stroke-width="2"/>
    ${selected}
    ${labels ? endLabels(measure, width, height) : ''}
    <rect width="${width}" height="${height}" fill="transparent"/>`;
  bindStrip(svg, measure, layout);
}
