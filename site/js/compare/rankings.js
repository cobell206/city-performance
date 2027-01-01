// Two rankings linked by a curve for each city ranked on both sides.
import { cityNames } from '../cities.js';
import { escapeHtml } from '../lib/format.js';
import { currentPage } from '../router.js';
import {
  cityIds,
  selectedCity,
  scope,
  ALL_CITIES,
  scopeDescription,
  positions,
  resetPositions,
} from './selection.js';
import { statistics, isRanked, rank, rankText, tiedCities } from './statistics.js';
import { missingLabel } from './values.js';
import { update } from './interactions.js';

const PHONE_WIDTH = 690;
const phone = matchMedia(`(max-width:${PHONE_WIDTH}px)`);
const FULL_ROWS = 20;
const SHORT_ROWS = 7;
const VISIBLE_ROWS = 15;
const END_ROWS = 3;
const MAX_INSET = 7;
const SELECTED_RADIUS = 5.5;
const PEER_RADIUS = 3;

phone.addEventListener('change', () => {
  if (currentPage()?.id === 'compare') update(resetPositions);
});

function collapseGaps(cities, visible, foldFrom) {
  const rows = [];
  let index = 0;
  while (index < cities.length) {
    if (visible.has(index)) {
      rows.push(cities[index]);
      index++;
      continue;
    }
    const start = index;
    while (index < cities.length && !visible.has(index)) index++;
    if (index === start + 1 && start < foldFrom) rows.push(cities[start]);
    else rows.push({ start, end: index - 1 });
  }
  return rows;
}

function visibleRows({ all, ranked, unranked }, position) {
  const count = all.length;
  const last = ranked.length;
  // On phones even a single stale value has a gap until the visitor opens it.
  const foldTail =
    phone.matches &&
    last < count &&
    (count > VISIBLE_ROWS || unranked.length > 0) &&
    !(position?.at >= last);
  if (!foldTail && count <= (phone.matches ? VISIBLE_ROWS : FULL_ROWS)) return all;
  const foldFrom = foldTail ? last : count;
  const selected = all.indexOf(selectedCity);
  const visible = new Set([selected]);
  for (let i = 0; i < Math.min(END_ROWS, last); i++) {
    visible.add(i);
    visible.add(last - 1 - i);
  }
  const center = position?.at ?? selected;
  const step = position?.direction ?? 1;
  // Opening a gap fills the available rows in that direction first.
  const candidates = [];
  for (let distance = 0; distance < count; distance++) {
    candidates.push(center + distance * step);
    if (!position && distance) candidates.push(center - distance);
  }
  if (position) {
    for (let i = center - step; i >= 0 && i < count; i -= step) candidates.push(i);
  }
  for (const index of candidates) {
    if (index < 0 || index >= foldFrom || visible.has(index)) continue;
    visible.add(index);
    if (collapseGaps(all, visible, foldFrom).length > VISIBLE_ROWS) {
      visible.delete(index);
      break;
    }
  }
  return collapseGaps(all, visible, foldFrom);
}

function errorBar(measure, id, ranked) {
  const low = Math.min(...ranked.map((city) => measure.value(city) - measure.margin(city)));
  const high = Math.max(...ranked.map((city) => measure.value(city) + measure.margin(city)));
  const percent = (value) => (((value - low) / (high - low)) * 100).toFixed(2);
  const value = measure.value(id);
  const margin = measure.margin(id);
  const width = (((2 * margin) / (high - low)) * 100).toFixed(2);
  return `<i class="e" style="--a:${percent(value - margin)}%;width:${width}%"></i>
    <i class="d" style="--a:${percent(value)}%"></i>`;
}

function rowBar(measure, id, key) {
  const { ranked, lowest, highest } = statistics(measure);
  if (measure.margin) return errorBar(measure, id, ranked);
  const low = Math.min(0, measure.value(lowest));
  const high = Math.max(0, measure.value(highest));
  const percent = (value) => ((value - low) / (high - low || 1)) * 100;
  const zero = percent(0);
  const end = percent(measure.value(id));
  const start = Math.min(zero, end).toFixed(2);
  const width = Math.abs(end - zero).toFixed(2);
  const marker = low < 0 ? `<i class="z" style="--a:${zero.toFixed(2)}%"></i>` : '';
  return `<i data-mb="${key}" style="--a:${start}%;width:${width}%"></i>${marker}`;
}

function gapButton({ start, end }, side, rankingStats, center) {
  const count = end - start + 1;
  const unranked = start >= rankingStats.ranked.length;
  const down = start > center;
  const at = down ? start : end;
  const name = escapeHtml(cityNames[rankingStats.all[at]]);
  const noun = count === 1 ? 'city' : 'cities';
  const label = `Show more of ${count} hidden${unranked ? ' unranked' : ''} ${noun}, starting with ${name}`;
  return `<li><button class="cx-gap" type="button" data-s="${side}" data-at="${at}"
    data-dir="${down ? 1 : -1}" data-start="${start}" data-end="${end}" aria-label="${label}">
    <span>${count} ${unranked ? 'unranked' : 'more'}</span></button></li>`;
}

function rowButton(topic, measure, side, id, ties) {
  const value = measure.value(id);
  const position = rank(measure, id);
  const year = value != null && measure.yearLabel?.(id);
  let text = value == null ? missingLabel(measure, id) : measure.format(value);
  if (value != null && measure.margin) text += `<small> ±${Math.round(measure.margin(id))}</small>`;
  const selected = id === selectedCity;
  let state = ties.includes(id) ? ' tie' : '';
  if (selected) state = ' on';
  const name = escapeHtml(cityNames[id]);
  const plainValue = text.replace(/<\/?small>/g, '');
  const standing = position ? rankText(measure, id) : 'not ranked';
  const label = `${name}, ${plainValue}${year ? ', ' + year : ''}, ${standing}`;
  const rankLabel = position || (phone.matches && value != null ? 'Unranked' : '');
  const bar = position ? rowBar(measure, id, `cx-${topic.id}-${side}-${id}`) : '';
  return `<li><button type="button" class="cx-row${state}" data-c="${id}" data-s="${side}"
    tabindex="${selected ? 0 : -1}" aria-pressed="${selected}" aria-label="${label}">
    <span class="cx-k">${rankLabel}</span>
    <span class="cx-n">${name}${year ? ` <small>${year}</small>` : ''}</span>
    <b${position ? '' : ' class="aux"'}>${text}</b>${bar}</button></li>`;
}

function ranking(topic, measure, side) {
  const rankingStats = statistics(measure);
  const ties = tiedCities(measure, selectedCity);
  const center = positions[side]?.at ?? rankingStats.all.indexOf(selectedCity);
  const buttons = visibleRows(rankingStats, positions[side]).map((row) => {
    if (typeof row !== 'string') return gapButton(row, side, rankingStats, center);
    return rowButton(topic, measure, side, row, ties);
  });
  return `<ol class="cx-side cx-s${side}" aria-label="${escapeHtml(measure.name)}, highest first">${buttons.join('')}</ol>`;
}

export function menu(topic, selected) {
  let group = '';
  let html = '';
  for (const measure of topic.menu) {
    if ((measure.group || '') !== group) {
      if (group) html += '</optgroup>';
      group = measure.group || '';
      if (group) html += `<optgroup label="${escapeHtml(group)}">`;
    }
    html += `<option value="${measure.key}"${measure === selected ? ' selected' : ''}>${escapeHtml(measure.name)}</option>`;
  }
  return html + (group ? '</optgroup>' : '');
}

function heading(topic, measure, side) {
  const label = side ? 'Right' : 'Left';
  return `<div class="cx-hd cx-s${side}">
    <h2 data-src="${measure.source}">${escapeHtml(measure.unit)}</h2>
    <span class="cx-pk"><small aria-hidden="true">${label}</small>
      <span aria-hidden="true">${escapeHtml(measure.name)}</span>
      <select id="cx-${side}" aria-label="${label} ranking">${menu(topic, measure)}</select></span></div>`;
}

function counts([left, right]) {
  const count = cityIds.length;
  const total = count + (count === 1 ? ' city' : ' cities');
  function coverage(measure) {
    const ranked = statistics(measure).ranked.length;
    if (ranked !== count) return `${ranked} of ${total} ranked`;
    return scope === ALL_CITIES ? total : '';
  }
  const label =
    scope === ALL_CITIES
      ? ''
      : `<span class="cx-scope">Ranked among ${total} ${scopeDescription()}</span>`;
  return `<div class="cx-counts"><span>${coverage(left)}</span>${label}<span>${coverage(right)}</span></div>`;
}

const SWAP = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M3 8h17l-4-4M21 16H4l4 4" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function rankings(topic, pair) {
  const [left, right] = pair;
  const count = cityIds.length;
  let density = '';
  if (!phone.matches && count > VISIBLE_ROWS && count <= FULL_ROWS) density = ' cx-dense';
  if (count <= SHORT_ROWS) density = ' cx-short';
  const key = `cx-${topic.id}-${left.key}-${right.key}`;
  return `<section class="card cx-main${density}">
    <div class="cx-heads">
      ${heading(topic, left, 0)}
      <button type="button" class="cx-swap" aria-label="Swap the two rankings" title="Swap">${SWAP}</button>
      ${heading(topic, right, 1)}
    </div>
    ${counts(pair)}
    <div class="cx-br">
      ${ranking(topic, left, 0)}
      <svg class="cx-lines" data-mt="${key}" aria-hidden="true"></svg>
      ${ranking(topic, right, 1)}
    </div></section>`;
}

// Hidden cities share a gap button. Its position depends on the height of the visible rows.
function endpoints(svg, measure, side, top) {
  const cities = statistics(measure).all;
  const points = new Map();
  for (const button of svg.parentNode.querySelectorAll('.cx-s' + side + ' button')) {
    const box = button.getBoundingClientRect();
    const y = (box.top + box.height / 2 - top).toFixed(1);
    const { c: id, start, end } = button.dataset;
    if (id) {
      points.set(id, { y });
      continue;
    }
    const endpoint = { y, gap: side + '-' + start };
    for (let i = +start; i <= +end; i++) {
      points.set(cities[i], endpoint);
    }
  }
  return points;
}

function connection(id, left, right, width) {
  const gap = left.gap || right.gap;
  const selected = id === selectedCity;
  const x = Math.min(MAX_INSET, width / 6);
  const bend = width * 0.4;
  const path = `M${x} ${left.y}C${bend} ${left.y} ${width - bend} ${right.y} ${width - x} ${right.y}`;
  const radius = selected ? SELECTED_RADIUS : PEER_RADIUS;
  return `<g class="cx-ln${selected ? ' on' : ''}" data-c="${id}"${gap ? ` data-gap="${gap}"` : ''}>
    <path class="cx-hit" d="${path}"/><path d="${path}"/>
    <circle cx="${x}" cy="${left.y}" r="${radius}"/><circle cx="${width - x}" cy="${right.y}" r="${radius}"/></g>`;
}

export function drawLines(svg, pair) {
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  if (!width || !height) return;
  const top = svg.getBoundingClientRect().top;
  const [left, right] = pair.map((measure, side) => endpoints(svg, measure, side, top));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML = cityIds
    .filter((id) => pair.every((measure) => isRanked(measure, id)))
    .filter((id) => !(left.get(id).gap && right.get(id).gap))
    .sort((first, second) => (first === selectedCity) - (second === selectedCity))
    .map((id) => connection(id, left.get(id), right.get(id), width))
    .join('');
}
