// The comparison page, its controls and the charts that depend on rendered sizes.
import { crimeWarning, sharedReason, cityNote, sharedAreas } from '../cities.js';
import { findCity } from '../lib/city-menu.js';
import { byId } from '../lib/dom.js';
import { chartMotion } from '../lib/ui.js';
import { currentPage } from '../router.js';
import {
  selectedCity,
  filterMenu,
  currentLayout,
  chooseLayout,
  filterCities,
  chooseCity,
  resetPositions,
  swapPositions,
} from './selection.js';
import { restoreFocus, update } from './interactions.js';
import { rankings, drawLines } from './rankings.js';
import { mapCard, mountMap } from './map.js';
import { bindRankings } from './navigation.js';
import { tile } from './tile.js';
import { strips, drawStrip } from './strips.js';
import { trendCard, trendFor, drawTrend } from './trend.js';
import { scatterCard, drawScatter } from './scatter.js';
import { figures, notes, bindTable } from './table.js';

const CHART_BOXES = '.cx-lines,.cx-sv,.cx-cv';

// Only the mounted page needs to redraw when a font loads or a hidden chart becomes visible.
let drawCharts;
let lastSizes = '';
const observer = new ResizeObserver(resizeCharts);
chartMotion.layouts.push(resizeCharts);

function sizes(root) {
  return [...root.querySelectorAll(CHART_BOXES)]
    .map((box) => box.clientWidth + 'x' + box.clientHeight)
    .join();
}

function resizeCharts() {
  const root = byId('ct');
  if (
    currentPage()?.id !== 'compare' ||
    root.hidden ||
    !root.querySelector('.cx-main') ||
    !root.clientWidth
  )
    return;
  const next = sizes(root);
  if (next === lastSizes) return;
  lastSizes = next;
  drawCharts();
}

function mountCharts(root, topic, pair) {
  drawCharts = () => {
    if (currentLayout() === 'list') drawLines(root.querySelector('.cx-lines'), pair);
    for (const svg of root.querySelectorAll('.cx-sp svg')) drawStrip(svg, topic);
    drawTrend(root.querySelector('.cx-tr'), trendFor(pair[0]));
    drawScatter(root.querySelector('.cx-xy'), pair);
  };
  drawCharts();
  lastSizes = sizes(root);
  observer.disconnect();
  for (const box of root.querySelectorAll(CHART_BOXES)) observer.observe(box);
}

// A measure can cover a different area from the rest of its topic.
function sharedMeasure(id, measure) {
  if (measure.ownArea) return measure;
  const area = measure.area || id;
  if (!Object.keys(sharedAreas(area)).length) return measure;
  return {
    ...measure,
    exclusion: (city) => sharedReason(city, area) || measure.exclusion?.(city),
    trend: measure.trend && { ...measure.trend, shared: area },
  };
}

export function prepareTopic(id, definition) {
  const measures = definition.measures.map((measure) => sharedMeasure(id, measure));
  const areaNotes = Object.keys(sharedAreas(id))
    .map((city) => cityNote(city, id).text)
    .filter(Boolean);
  const menu = measures.filter((measure) => !measure.tableOnly);
  return {
    ...definition,
    id,
    measures,
    menu,
    by: Object.fromEntries(measures.map((measure) => [measure.key, measure])),
    rows: definition.rows ?? menu.map((measure) => measure.key),
    tables: definition.tables ?? [['', measures.map((measure) => measure.key)]],
    notes: [...areaNotes, ...definition.notes],
    href: (city) =>
      city === 'new-york'
        ? '#' + (definition.newYork || id)
        : (definition.href?.(city) ?? '#' + city + '/' + id),
  };
}

function pageMarkup(topic, pair) {
  const [left] = pair;
  let items = topic.notes;
  if (left.crimeCounts && crimeWarning(selectedCity)) {
    const { text, source, burglary, ytd } = cityNote(selectedCity, 'crime');
    items = [...[text, source, burglary, ytd].filter(Boolean), ...items];
  }
  return [
    filterMenu(),
    currentLayout() === 'map' ? mapCard(topic, left) : rankings(topic, pair),
    `<div class="cx-stack">${tile(topic, left)}${strips(topic, pair)}</div>`,
    trendCard(left),
    scatterCard(pair),
    figures(topic, left),
    notes(items),
  ].join('');
}

function selectMeasure(keys, side, key) {
  resetPositions();
  // Selecting the other column's measure exchanges the two rankings.
  if (keys[1 - side] === key) keys.reverse();
  else keys[side] = key;
}

function bindControls(root, keys) {
  root.querySelector('#cx-me').onkeydown = findCity;
  root.querySelector('#cx-filter').onchange = (event) =>
    update(() => filterCities(event.target.value), '#cx-filter');
  for (const button of root.querySelectorAll('[data-layout]')) {
    const { layout: name } = button.dataset;
    button.onclick = () => update(() => chooseLayout(name), `.cx-lay [data-layout="${name}"]`);
  }
  restoreFocus(root);
  const isMap = currentLayout() === 'map';
  for (const side of isMap ? [0] : [0, 1]) {
    const selector = '#cx-' + side;
    root.querySelector(selector).onchange = (event) =>
      update(() => selectMeasure(keys, side, event.target.value), selector);
  }
  if (!isMap)
    root.querySelector('.cx-swap').onclick = () =>
      update(() => {
        keys.reverse();
        swapPositions();
      }, '.cx-swap');
  root.querySelector('#cx-me').onchange = (event) =>
    update(() => chooseCity(event.target.value), '#cx-me');
  for (const button of root.querySelectorAll('.cx-sp')) {
    const key = button.dataset.m;
    button.onclick = () =>
      update(() => selectMeasure(keys, isMap ? 0 : 1, key), `.cx-sp[data-m="${key}"]`);
  }
}

export function comparisonPage(id, definition) {
  const topic = prepareTopic(id, definition);
  // Each topic remembers its two measures when the visitor changes tabs or cities.
  const keys = [...definition.first];
  const pair = () => keys.map((key) => topic.by[key]);
  return {
    html: () => pageMarkup(topic, pair()),
    ready({ root }) {
      const measures = pair();
      mountCharts(root, topic, measures);
      bindControls(root, keys);
      bindTable(root);
      if (currentLayout() === 'map') mountMap(root, topic, measures[0]);
      else bindRankings(root, topic, measures);
    },
  };
}
