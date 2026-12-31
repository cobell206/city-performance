// Spending flow highlights for the pointer and keyboard.
import { dataset } from '../../cities.js';
import { escapeHtml, formatDollars } from '../../lib/format.js';
import { hover } from '../../lib/ui.js';
import { GROUP_COLORS } from './data.js';
import { GOVERNMENTS } from './flow-layout.js';

const GROUP_NAMES = Object.fromEntries(dataset.groups);
const ITEM_NAMES = Object.fromEntries(dataset.items);
const ITEM_GROUPS = Object.fromEntries(dataset.items.map(([key, , group]) => [key, group]));

function nodeName(code) {
  const key = code.slice(2);
  if (code.startsWith('g:')) return GOVERNMENTS[key];
  if (code.startsWith('a:')) return GROUP_NAMES[key];
  return ITEM_NAMES[key];
}

function nodeRows(layout, code) {
  const key = code.slice(2);
  const rows = [];
  const { transfers, groups } = layout.values;
  if (code.startsWith('g:')) {
    for (const group of layout.groups) {
      const amount = transfers[key + '>' + group.key];
      if (amount) rows.push([group.color, group.name, formatDollars(amount)]);
    }
  } else if (code.startsWith('a:')) {
    for (const index of layout.governments) {
      const amount = transfers[index + '>' + key];
      if (amount) rows.push(['', GOVERNMENTS[index], formatDollars(amount)]);
    }
  } else {
    const group = ITEM_GROUPS[key];
    rows.push(['', 'Part of ' + GROUP_NAMES[group], formatDollars(groups[group])]);
  }
  return rows;
}

function flowCard(layout, code, link) {
  let label = escapeHtml(nodeName(code));
  let value = layout.nodes[code].value;
  let rows = [];
  if (link) {
    const [source, target] = link.dataset.n.split(' ');
    label = escapeHtml(nodeName(source)) + ' to ' + escapeHtml(nodeName(target));
    value = +link.dataset.v;
    code = source.startsWith('a:') ? source : target;
  } else {
    rows = nodeRows(layout, code);
  }
  const share = ((value / layout.values.total) * 100).toFixed(1) + '%';
  rows.push(['', 'Share of spending', share]);
  const key = code.slice(2);
  let color = 'gov';
  if (code.startsWith('a:')) color = GROUP_COLORS[key];
  if (code.startsWith('l:')) color = GROUP_COLORS[ITEM_GROUPS[key]];
  return { label, color, value: formatDollars(value), unit: 'per resident', rows };
}

function highlight(svg, ids, link) {
  // A node can pick up a second ribbon through a group reached earlier in the sweep.
  for (const path of svg.querySelectorAll('path')) {
    if (link && path !== link) continue;
    const ends = path.dataset.n.split(' ');
    if (!ends.some((code) => ids.has(code))) continue;
    path.classList.add('on');
    ends.forEach((code) => ids.add(code));
  }
  for (const node of svg.querySelectorAll('.nd')) {
    if (ids.has(node.dataset.i)) node.classList.add('on');
  }
}

export function wireFlow(svg, layout) {
  function show(x, y, code, link) {
    for (const element of svg.querySelectorAll('.on')) element.classList.remove('on');
    if (!code && !link) {
      svg.classList.remove('hot');
      hover.hide();
      return;
    }
    svg.classList.add('hot');
    highlight(svg, new Set(link ? link.dataset.n.split(' ') : [code]), link);
    hover.show(flowCard(layout, code, link), x, y);
  }
  svg.onpointermove = (event) => {
    const link = event.target.closest('path');
    const node = event.target.closest('.nd');
    show(event.clientX, event.clientY, node?.dataset.i || link?.dataset.n.split(' ')[0], link);
  };
  svg.onpointerleave = () => show();
  svg.onfocusin = (event) => {
    const node = event.target.closest('.nd');
    if (!node?.matches(':focus-visible')) return;
    const bounds = node.getBoundingClientRect();
    show(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, node.dataset.i);
  };
  svg.onfocusout = () => show();
}
