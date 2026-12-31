// Ribbons and keyboard-accessible nodes in the budget flow.
import { escapeHtml } from '../../lib/format.js';
import {
  areas,
  entries,
  areaSpending,
  selection,
  years,
  comparing,
  current,
  baseline,
  dollars,
  changeLabel,
  color,
} from './data.js';
import { flowLayout } from './layout.js';

const AREA_NAMES = {
  soc: 'Social & housing',
  ben: 'Pensions & benefits',
  debt: 'Debt & reserves',
  env: 'Transport & parks',
  gov: 'Government',
  edu: 'Education & culture',
};
const SMALL_AREAS = {
  soc: 'Social',
  edu: 'Education',
  ben: 'Benefits',
  saf: 'Safety',
  debt: 'Debt',
  env: 'Transport',
  hea: 'Health',
  gov: 'Gov’t',
};
const SMALL_LEAVES = {
  jus: 'Courts & legal',
  fri: 'Health insurance',
  res: 'Reserves & other',
  doh: 'Health dept.',
  dcas: 'City admin.',
  dss: 'Social Services',
  lib: 'Libraries, arts',
  'k:fix': 'Subsidies & fixed',
};
const MIN_RIBBON = 0.05;
const HIT_WIDTH = 170;
const HIT_HEIGHT = 22;
const LABEL_GAP = 9;
const SOURCE_LABEL_X = 160;
const STACKED_LABEL_HEIGHT = 34;
const MIN_NODE_HEIGHT = 1.5;

function ribbon(start, end, height) {
  const middle = (start.x + end.x) / 2;
  return (
    `M${start.x},${start.y}C${middle},${start.y} ${middle},${end.y} ${end.x},${end.y}` +
    `v${height}C${middle},${end.y + height} ${middle},${start.y + height} ${start.x},${start.y + height}Z`
  );
}

function link(layout, start, end, values, fill, ids) {
  const amount = Math.max(0, current(values));
  const height = amount * layout.scale;
  if (height < MIN_RIBBON) return '';
  const retained = comparing()
    ? Math.min(amount, Math.max(0, baseline(values))) * layout.scale
    : height;
  const added = height - retained;
  let svg = '';
  if (retained > MIN_RIBBON) {
    svg +=
      `<path data-i="${ids}" d="${ribbon(start, end, retained)}"` +
      ` fill="${fill}" fill-opacity="${comparing() ? 0.26 : 0.5}"/>`;
  }
  if (added > MIN_RIBBON) {
    const from = { x: start.x, y: start.y + retained };
    const to = { x: end.x, y: end.y + retained };
    svg += `<path data-i="${ids}" d="${ribbon(from, to, added)}" fill="${fill}" fill-opacity=".92"/>`;
  }
  return svg;
}

function totalLinks(layout) {
  const { positions, nodeWidth, revenue, wide, totalX } = layout;
  let svg = '';
  let y = positions.all.y;
  if (wide) {
    for (const id of revenue) {
      const source = positions[id];
      const start = { x: source.x + nodeWidth, y: source.y };
      svg += link(layout, start, { x: totalX, y }, entries[id].values, 'var(--mute)', id);
      y += source.height;
    }
  }
  y = positions.all.y;
  for (const [area] of areas) {
    const id = 'a:' + area;
    const start = { x: totalX + nodeWidth, y };
    svg += link(layout, start, positions[id], entries[id].values, `var(--${area})`, id);
    y += positions[id].height;
  }
  return svg;
}

function leafSeries(area, id) {
  if (selection.view === 'kind') return areaSpending[area + '>' + id.slice(2)];
  if (entries[id].area === area) return entries[id].values;
}

function leafLinks(layout) {
  const { positions, areaX, leafX, nodeWidth, leaves, scale } = layout;
  const incoming = {};
  let svg = '';
  for (const [area] of areas) {
    const areaId = 'a:' + area;
    let y = positions[areaId].y;
    for (const id of leaves) {
      const values = leafSeries(area, id);
      if (!values) continue;
      const height = Math.max(0, current(values)) * scale;
      incoming[id] ??= positions[id].y;
      const start = { x: areaX + nodeWidth, y };
      const end = { x: leafX, y: incoming[id] };
      svg += link(layout, start, end, values, `var(--${area})`, id + ' ' + areaId);
      y += height;
      incoming[id] += height;
    }
  }
  return svg;
}

function labelText(x, y, anchor, stacked, name, amount) {
  if (stacked) {
    return (
      `<text class="n halo" x="${x}" y="${y - 8}" text-anchor="${anchor}">${name}</text>` +
      `<text class="v halo" x="${x}" y="${y + 9}" text-anchor="${anchor}">${amount}</text>`
    );
  }
  return (
    `<text class="halo" x="${x}" y="${y}" text-anchor="${anchor}">` +
    `<tspan class="n">${name}</tspan><tspan class="v" dx="7">${amount}</tspan></text>`
  );
}

function hitBox(layout, position, anchor, isArea) {
  const left = anchor === 'end';
  const x = left ? position.x - HIT_WIDTH : position.x;
  const width = left ? HIT_WIDTH + layout.nodeWidth : layout.width - position.x;
  const height = Math.max(position.height, HIT_HEIGHT);
  const y = position.y + position.height / 2 - height / 2;
  return (
    `<rect x="${x}" y="${y}" width="${width}" height="${height}"` +
    ` fill="transparent"${isArea ? ' style="display:none"' : ''}/>`
  );
}

function node(layout, id, x, anchor, stacked, shortName) {
  const entry = entries[id];
  const position = layout.positions[id];
  const isArea = entry.type === 'area';
  const amount = Math.max(0, current(entry.values));
  const base = Math.max(0, baseline(entry.values));
  const change = comparing() ? changeLabel(amount, base) : '';
  const suffix = comparing() ? ', ' + change + ' since fiscal ' + years[selection.base] : '';
  const label = escapeHtml(entry.name) + ', ' + dollars(amount) + suffix;
  const value = dollars(amount) + (comparing() && layout.medium ? '  ' + change : '');
  const words = labelText(
    x,
    position.y + position.height / 2,
    anchor,
    stacked,
    escapeHtml(shortName || entry.name),
    value,
  );
  return (
    `<g class="nd${isArea ? ' a' : ''}" role="button" tabindex="0" data-i="${id}" aria-label="${label}">` +
    `<rect x="${position.x}" y="${position.y}" width="${layout.nodeWidth}"` +
    ` height="${Math.max(MIN_NODE_HEIGHT, position.height)}" rx="2" fill="${color(entry)}"/>` +
    words +
    hitBox(layout, position, anchor, isArea) +
    `</g>`
  );
}

function totalNode({ positions, nodeWidth, wide, totalX }) {
  const amount = dollars(Math.max(0, current(entries.all.values)));
  const { y, height } = positions.all;
  const text = wide
    ? `<text class="big halo" x="${totalX + nodeWidth / 2}" y="${y - 15}"` +
      ` text-anchor="middle">${amount}</text>`
    : '';
  return (
    `<g class="nd" role="button" tabindex="0" data-i="all" aria-label="Whole budget ${amount}">` +
    `<rect x="${totalX}" y="${y}" width="${nodeWidth}" height="${height}" rx="2" fill="var(--ink)"/>` +
    text +
    `</g>`
  );
}

function leafName(layout, id) {
  if (layout.wide) return '';
  if (layout.medium && id !== 'jus') return '';
  return SMALL_LEAVES[id];
}

function nodes(layout) {
  let svg = '';
  if (layout.wide) {
    for (const id of layout.revenue) {
      svg += node(
        layout,
        id,
        SOURCE_LABEL_X,
        'end',
        layout.positions[id].height >= STACKED_LABEL_HEIGHT,
      );
    }
  }
  svg += totalNode(layout);
  const names = layout.medium ? AREA_NAMES : SMALL_AREAS;
  for (const [area] of areas) {
    svg += node(layout, 'a:' + area, layout.areaX - LABEL_GAP, 'end', true, names[area]);
  }
  const x = layout.leafX + layout.nodeWidth + LABEL_GAP;
  for (const id of layout.leaves) {
    svg += node(layout, id, x, 'start', selection.view === 'kind', leafName(layout, id));
  }
  return svg;
}

export function drawFlow(flow) {
  if (!flow.clientWidth) return;
  const layout = flowLayout(flow.clientWidth);
  flow.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
  flow.style.height = layout.height + 'px';
  flow.innerHTML = totalLinks(layout) + leafLinks(layout) + nodes(layout);
}
