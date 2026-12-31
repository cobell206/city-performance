// Ribbons and labels for the three columns of local spending.
import { dataset } from '../../cities.js';
import { escapeHtml, formatDollars } from '../../lib/format.js';
import { GROUP_COLORS, selection } from './data.js';
import { GOVERNMENTS, flowLayout } from './flow-layout.js';
import { wireFlow } from './flow-hover.js';

const ITEM_LABELS = {
  schools: 'Schools',
  college: 'Colleges',
  hospitals: 'Hospitals',
  health: 'Health',
  welfare: 'Social',
  police: 'Police',
  fire: 'Fire',
  jails: 'Jails',
  roads: 'Roads',
  housing: 'Housing',
  parks: 'Parks',
  sewers: 'Sewers',
  interest: 'Interest',
  admin: 'Admin',
  other: 'Other',
};
const GROUP_LABELS = {
  edu: 'Education',
  health: 'Health',
  social: 'Social',
  safety: 'Safety',
  move: 'Roads',
  place: 'Parks, sewers',
  debt: 'Interest',
  gov: 'Admin, other',
};
const MINIMUM_RIBBON = 0.05;
const HIT_WIDTH = 170;
const HIT_HEIGHT = 22;

function ribbon(left, top, right, bottom, height) {
  const middle = (left + right) / 2;
  return (
    `M${left},${top}C${middle},${top} ${middle},${bottom} ${right},${bottom}` +
    `v${height}C${middle},${bottom + height} ${middle},${top + height} ${left},${top + height}Z`
  );
}

function link(layout, source, target, start, end, value, color, stage) {
  const height = value * layout.scale;
  if (height < MINIMUM_RIBBON) return '';
  const left = layout.nodes[source].x + layout.barWidth;
  const right = layout.nodes[target].x;
  const path = ribbon(left, start, right, end, height);
  return `<path d="${path}" fill="var(--${color})" fill-opacity=".5"
 data-n="${source} ${target}" data-v="${value}" data-t="${stage}"/>`;
}

function governmentLinks(layout) {
  if (!layout.wide) return '';
  const { governments, groups, nodes, values, scale } = layout;
  const offsets = {};
  for (const index of governments) offsets[index] = nodes['g:' + index].y;
  let paths = '';
  for (const { key, color } of groups) {
    let y = nodes['a:' + key].y;
    for (const index of governments) {
      const value = values.transfers[index + '>' + key];
      if (!value) continue;
      paths += link(layout, 'g:' + index, 'a:' + key, offsets[index], y, value, color, 1);
      offsets[index] += value * scale;
      y += value * scale;
    }
  }
  return paths;
}

function itemLinks(layout) {
  let paths = '';
  for (const { key, color, items } of layout.groups) {
    let y = layout.nodes['a:' + key].y;
    for (const item of items) {
      const target = layout.nodes['l:' + item];
      paths += link(layout, 'a:' + key, 'l:' + item, y, target.y, target.value, color, 2);
      y += target.value * layout.scale;
    }
  }
  return paths;
}

function groupLabel(layout, key, name) {
  if (layout.wide && layout.fullLabels) return name;
  if (!layout.wide && !layout.medium) return GROUP_LABELS[key];
  if (key === 'place' || key === 'gov') return GROUP_LABELS[key];
  return name;
}

function labelMarkup(code, x, y, label, amount) {
  if (code.startsWith('l:')) {
    return `<text class="halo" x="${x}" y="${y}" text-anchor="start"><tspan class="n">${label}</tspan><tspan class="v" dx="7">${amount}</tspan></text>`;
  }
  return `<text class="n halo" x="${x}" y="${y - 8}" text-anchor="end">${label}</text>
 <text class="v halo" x="${x}" y="${y + 9}" text-anchor="end">${amount}</text>`;
}

function hitArea(layout, code, center) {
  if (code.startsWith('a:')) return '';
  const node = layout.nodes[code];
  const government = code.startsWith('g:');
  const x = government ? node.x - HIT_WIDTH : node.x;
  const width = government ? HIT_WIDTH + layout.barWidth : layout.width - node.x;
  const height = Math.max(node.height, HIT_HEIGHT);
  return `<rect x="${x}" y="${center - height / 2}" width="${width}" height="${height}" fill="transparent"/>`;
}

function nodeMarkup(layout, code, name, label, color, x) {
  const node = layout.nodes[code];
  const center = node.y + node.height / 2;
  const amount = formatDollars(node.value);
  return `<g class="nd" role="button" tabindex="0" data-i="${code}" aria-label="${escapeHtml(name)}, ${amount} per resident">
 <rect x="${node.x}" y="${node.y}" width="${layout.barWidth}" height="${Math.max(1.5, node.height)}" rx="2" fill="var(--${color})"/>
 ${labelMarkup(code, x, center, escapeHtml(label), amount)}${hitArea(layout, code, center)}</g>`;
}

function nodesMarkup(layout) {
  let markup = '';
  if (layout.wide) {
    for (const index of layout.governments) {
      const name = GOVERNMENTS[index];
      markup += nodeMarkup(layout, 'g:' + index, name, name, 'gov', 160);
    }
  }
  for (const { key, name, color } of layout.groups) {
    const label = groupLabel(layout, key, name);
    markup += nodeMarkup(layout, 'a:' + key, name, label, color, layout.positions.a - 9);
  }
  for (const [key, name, group] of dataset.items) {
    if (!layout.nodes['l:' + key]) continue;
    const label = layout.wide || layout.medium ? name : ITEM_LABELS[key];
    markup += nodeMarkup(
      layout,
      'l:' + key,
      name,
      label,
      GROUP_COLORS[group],
      layout.positions.l + layout.barWidth + 9,
    );
  }
  return markup;
}

function governmentBars(id, layout) {
  if (layout.wide) return '';
  return layout.governments
    .map((index) => {
      const amount = layout.values.governments[index];
      const share = ((amount / layout.values.total) * 100).toFixed(1);
      return `<div class="cm-gr"><span>${GOVERNMENTS[index]}</span><b>${formatDollars(amount)}</b>
 <div class="cm-gb"><i data-mb="cm-g-${id}-${index}" style="width:${share}%"></i></div></div>`;
    })
    .join('');
}

export function drawFlow(root, id) {
  const svg = root.querySelector('.cm-flow');
  const width = svg?.clientWidth || 0;
  const year = selection.year;
  if (!width) return { width, id, year };
  const layout = flowLayout(id, width, year);
  svg.setAttribute('viewBox', `0 0 ${width} ${layout.height}`);
  svg.style.height = layout.height + 'px';
  svg.innerHTML = governmentLinks(layout) + itemLinks(layout) + nodesMarkup(layout);
  root.querySelector('.cm-gv').innerHTML = governmentBars(id, layout);
  wireFlow(svg, layout);
  return { width, id, year };
}
