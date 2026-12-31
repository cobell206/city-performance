// Positions and heights of the budget flow columns.
import {
  agencies,
  areas,
  kinds,
  sources,
  entries,
  selection,
  comparing,
  current,
  baseline,
  peak,
} from './data.js';

export const WIDE_WIDTH = 900;
const MEDIUM_WIDTH = 600;
const TOP = 34;
const BOTTOM = 6;
const SOURCE_X = 172;
const WIDE_LABEL_WIDTH = 296;
const MEDIUM_LABEL_WIDTH = 268;
const NARROW_LABEL_WIDTH = 190;
const MEDIUM_AREA_X = 172;
const MAX_NARROW_AREA_X = 96;
const WIDE_FLOW_HEIGHT = 530;
const COMPACT_FLOW_HEIGHT = 540;
const MIN_AREA_GAP = 14;
const MIN_SOURCE_GAP = 10;
const MAX_SOURCE_GAP = 26;
const TOTAL_X = 300;
const AGENCY_SLOT = 21;
const KIND_SLOT = 46;
const AREA_GAP = 9;
const MIN_SOURCE_SLOT = 24;

function columns(width) {
  if (width >= WIDE_WIDTH) {
    const leafX = width - WIDE_LABEL_WIDTH;
    return {
      leafX,
      totalX: TOTAL_X,
      areaX: TOTAL_X + (leafX - TOTAL_X) * 0.47,
      nodeWidth: 14,
      wide: true,
      medium: true,
    };
  }
  const medium = width >= MEDIUM_WIDTH;
  return {
    leafX: width - (medium ? MEDIUM_LABEL_WIDTH : NARROW_LABEL_WIDTH),
    totalX: 0,
    areaX: medium ? MEDIUM_AREA_X : Math.min(MAX_NARROW_AREA_X, width * 0.27),
    nodeWidth: 10,
    wide: false,
    medium,
  };
}

function leafIds() {
  if (selection.view === 'agency') {
    return areas.flatMap(([area]) => agencies.filter((row) => row[2] === area).map(([id]) => id));
  }
  return kinds
    .map(([kind]) => 'k:' + kind)
    .filter((id) => {
      const { values } = entries[id];
      return current(values) > 1 || (comparing() && baseline(values) > 1);
    });
}

function placeLeaves({ leaves, positions, leafX, heightOf }) {
  const slot = selection.view === 'agency' ? AGENCY_SLOT : KIND_SLOT;
  let y = TOP;
  let previousArea = '';
  for (const id of leaves) {
    const { area } = entries[id];
    if (previousArea && area !== previousArea) y += AREA_GAP;
    previousArea = area;
    const height = heightOf(id);
    const space = Math.max(height + BOTTOM, slot);
    positions[id] = { x: leafX, y: y + (space - height) / 2, height };
    y += space;
  }
  return y + BOTTOM;
}

function placeAreas({ leaves, positions, areaX, heightOf, height }) {
  if (selection.view === 'agency') {
    for (const [area] of areas) {
      const ids = leaves.filter((id) => entries[id].area === area);
      const first = positions[ids[0]];
      const last = positions[ids.at(-1)];
      const size = heightOf('a:' + area);
      positions['a:' + area] = {
        x: areaX,
        height: size,
        y: (first.y + last.y + last.height - size) / 2,
      };
    }
    return height;
  }
  const sizes = areas.map(([area]) => heightOf('a:' + area));
  const total = sizes.reduce((sum, size) => sum + size);
  const gap = Math.max(MIN_AREA_GAP, (height - TOP - BOTTOM - total) / (sizes.length - 1));
  let y = TOP;
  areas.forEach(([area], i) => {
    positions['a:' + area] = { x: areaX, height: sizes[i], y };
    y += sizes[i] + gap;
  });
  return Math.max(height, y - gap + 8);
}

function placeSources({ positions, revenue, heightOf, height }) {
  const space = height - TOP - BOTTOM - positions.all.height;
  const gap = Math.max(MIN_SOURCE_GAP, Math.min(MAX_SOURCE_GAP, space / (revenue.length - 1)));
  let y = TOP + Math.max(0, (space - gap * (revenue.length - 1)) / 2);
  for (const id of revenue) {
    const size = heightOf(id);
    positions[id] = { x: SOURCE_X, height: size, y };
    y += Math.max(size + gap, MIN_SOURCE_SLOT);
  }
}

export function flowLayout(width) {
  const geometry = columns(width);
  const scale = (geometry.wide ? WIDE_FLOW_HEIGHT : COMPACT_FLOW_HEIGHT) / peak(entries.all.values);
  const heightOf = (id) => Math.max(0, current(entries[id].values)) * scale;
  const leaves = leafIds();
  const revenue = sources.map(([id]) => 's:' + id).filter((id) => current(entries[id].values) > 1);
  const positions = {};
  const layout = { ...geometry, width, leaves, revenue, positions, scale };
  layout.height = placeLeaves({ ...layout, heightOf });
  layout.height = placeAreas({ ...layout, heightOf });
  const total = heightOf('all');
  positions.all = {
    x: layout.totalX,
    height: total,
    y: TOP + Math.max(0, (layout.height - TOP - BOTTOM - total) / 2),
  };
  if (layout.wide) placeSources({ ...layout, heightOf });
  return layout;
}
