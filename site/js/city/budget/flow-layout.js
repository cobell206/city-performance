// Positions for the spending flow, based on each city's peak values.
import { dataset } from '../../cities.js';
import { FIRST_YEAR, YEAR_COUNT } from './data.js';

export const GOVERNMENTS = [
  'City government',
  'County government',
  'School districts',
  'Special districts',
];
const WIDE_FLOW = 900;
const MEDIUM_FLOW = 600;
const FULL_LABEL_WIDTH = 1100;
const GOVERNMENT_X = 172;
const ITEM_MARGINS = { wide: 296, medium: 268, small: 190 };
const NARROW_GROUP_X = 96;
const WIDE_BAR_WIDTH = 14;
const SMALL_BAR_WIDTH = 10;
const WIDE_FLOW_HEIGHT = 440;
const COMPACT_FLOW_HEIGHT = 400;
const EDGE = 6;
const GROUP_GAP = 9;
const GROUP_SPACING = 44;
const ITEM_SLOT = 21;
const GOVERNMENT_SLOT = 40;

// Peak amounts keep each label in place as the year changes.
const peaks = {};

function amounts(id, k) {
  const money = dataset.money[id];
  const governments = GOVERNMENTS.map(() => 0);
  const groups = Object.fromEntries(dataset.groups.map(([key]) => [key, 0]));
  const items = {};
  const transfers = {};
  let total = 0;
  money.by[k].forEach((row, index) => {
    row.forEach((amount, i) => {
      const value = Math.max(0, amount);
      const key = dataset.groups[i][0];
      transfers[index + '>' + key] = value;
      governments[index] += value;
      groups[key] += value;
      total += value;
    });
  });
  for (const [key] of dataset.items) items[key] = Math.max(0, money.v[key][k]);
  return { governments, groups, items, transfers, total };
}

function peakAmounts(id) {
  if (peaks[id]) return peaks[id];
  const peak = { governments: GOVERNMENTS.map(() => 0), groups: {}, items: {}, total: 0 };
  for (let k = 0; k < YEAR_COUNT; k++) {
    const values = amounts(id, k);
    for (const kind of ['governments', 'groups', 'items']) {
      for (const key of Object.keys(values[kind])) {
        peak[kind][key] = Math.max(peak[kind][key] || 0, values[kind][key]);
      }
    }
    peak.total = Math.max(peak.total, values.total);
  }
  peaks[id] = peak;
  return peak;
}

function columns(width) {
  const wide = width >= WIDE_FLOW;
  const medium = width >= MEDIUM_FLOW;
  let item = width - ITEM_MARGINS.small;
  let group = Math.min(NARROW_GROUP_X, width * 0.27);
  if (medium) {
    item = width - ITEM_MARGINS.medium;
    group = GOVERNMENT_X;
  }
  if (wide) {
    item = width - ITEM_MARGINS.wide;
    group = GOVERNMENT_X + (item - GOVERNMENT_X) * 0.47;
  }
  return {
    wide,
    medium,
    fullLabels: width >= FULL_LABEL_WIDTH,
    barWidth: wide ? WIDE_BAR_WIDTH : SMALL_BAR_WIDTH,
    positions: { g: GOVERNMENT_X, a: group, l: item },
  };
}

function placeItems(groups, peak, scale, slots) {
  let y = EDGE;
  for (const group of groups) {
    if (y > EDGE) y += GROUP_GAP;
    for (const key of group.items) {
      const height = peak.items[key] * scale;
      const size = Math.max(height + EDGE, ITEM_SLOT);
      slots['l:' + key] = { y: y + (size - height) / 2, height };
      y += size;
    }
  }
  return y + EDGE;
}

function placeGroups(groups, peak, scale, slots, height) {
  let previous = -Infinity;
  for (const { key, items } of groups) {
    const first = slots['l:' + items[0]];
    const last = slots['l:' + items.at(-1)];
    const size = peak.groups[key] * scale;
    let y = (first.y + last.y + last.height - size) / 2;
    if (y + size / 2 < previous + GROUP_SPACING) y = previous + GROUP_SPACING - size / 2;
    previous = y + size / 2;
    slots['a:' + key] = { height: size, y };
    height = Math.max(height, y + size + EDGE);
  }
  return height;
}

function placeGovernments(governments, peak, scale, slots, height) {
  const size = (index) => Math.max(peak.governments[index] * scale + 14, GOVERNMENT_SLOT);
  const sum = governments.reduce((total, index) => total + size(index), 0);
  let y = Math.max(EDGE, (height - sum) / 2);
  const bottom = Math.max(height, y + sum);
  for (const index of governments) {
    const bar = peak.governments[index] * scale;
    slots['g:' + index] = { y: y + (size(index) - bar) / 2, height: bar };
    y += size(index);
  }
  return bottom;
}

export function flowLayout(id, width, year) {
  const peak = peakAmounts(id);
  const values = amounts(id, year - FIRST_YEAR);
  const layout = columns(width);
  const scale = (layout.wide ? WIDE_FLOW_HEIGHT : COMPACT_FLOW_HEIGHT) / peak.total;
  const governments = GOVERNMENTS.map((_, i) => i).filter((index) => peak.governments[index] >= 1);
  const groups = dataset.groups
    .filter(([key]) => peak.groups[key] >= 1)
    .map(([key, name, color]) => ({
      key,
      name,
      color,
      items: dataset.items
        .filter(([item, , group]) => group === key && peak.items[item] >= 1)
        .map(([item]) => item),
    }));
  const slots = {};
  let height = placeItems(groups, peak, scale, slots);
  height = placeGroups(groups, peak, scale, slots, height);
  if (layout.wide) height = placeGovernments(governments, peak, scale, slots, height);

  const nodes = {};
  const tables = { g: values.governments, a: values.groups, l: values.items };
  for (const [code, slot] of Object.entries(slots)) {
    const type = code[0];
    const value = tables[type][code.slice(2)];
    const size = value * scale;
    nodes[code] = {
      x: layout.positions[type],
      y: slot.y + slot.height / 2 - size / 2,
      height: size,
      value,
    };
  }
  return { ...layout, width, height, scale, nodes, governments, groups, values };
}
