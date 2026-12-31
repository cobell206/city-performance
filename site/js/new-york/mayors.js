// New York mayoral terms behind year columns and on time charts.
import { mayorAt, mayorTerms } from '../lib/mayors.js';

const CITY = 'new-york';
const MIN_LABEL_WIDTH = 200;
const COLUMN_LABEL_GAP = 4;
const CHART_LABEL_GAP = 10;
const LINE_OFFSET = 5;

// Overlays can enter the page directly or inside a newly drawn chart.
const observed = new WeakSet();
const resize = new ResizeObserver((entries) => {
  for (const entry of entries) fitLabels(entry.target);
});

function observe(overlay) {
  if (observed.has(overlay)) return;
  observed.add(overlay);
  resize.observe(overlay);
}

new MutationObserver((changes) => {
  for (const change of changes) {
    for (const node of change.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.matches('.nm')) observe(node);
      else node.querySelectorAll('.nm').forEach(observe);
    }
  }
}).observe(document.body, { childList: true, subtree: true });

const terms = (first, last, at) => mayorTerms(CITY, first, last, at);
const atYear = (year, at) => mayorAt(CITY, year, at);
const atMonth = (month) => atYear(+month.slice(0, 4) + (+month.slice(5) - 1) / 12, 0);

function columnPosition(year, first, count, gap, flush) {
  if (year == null) return '0px';
  if (flush) return `${(((year - first) / (count - 1)) * 100).toFixed(3)}%`;
  const fraction = ((year - first + 0.5) / count).toFixed(4);
  return `calc(${fraction}*(100% + ${gap}px) - ${gap / 2}px)`;
}

function columns(first, count, at, gap = 0, flush = 0) {
  const labels = terms(first, first + count - 1, at).map((term) => {
    const left = columnPosition(term.x, first, count, gap, flush);
    const line = term.x == null ? '' : `<u style="left:${left}"></u>`;
    return (
      `${line}` +
      `<em class="${line ? 'l' : ''}" data-l="${left}" style="left:${left}">${term.name}</em>`
    );
  });
  return `<div class="nm" aria-hidden="true">${labels.join('')}</div>`;
}

function fitLabels(overlay) {
  const width = overlay.clientWidth;
  const labels = [...overlay.querySelectorAll('em')];
  for (const label of labels) {
    label.hidden = width < MIN_LABEL_WIDTH;
    label.style.left = label.dataset.l || label.style.left;
    label.style.right = '';
    label.classList.remove('f');
    label.classList.toggle('l', label.previousElementSibling?.tagName === 'U');
  }
  if (width < MIN_LABEL_WIDTH) return;

  let end = -Infinity;
  labels.forEach((label, i) => {
    const next = labels[i + 1]?.offsetLeft ?? width;
    const left = label.offsetLeft;
    const right = left + label.offsetWidth;
    if (left >= end && right + COLUMN_LABEL_GAP <= next) {
      end = right;
      return;
    }
    // The last name can fit on the other side of its own line.
    if (i === labels.length - 1 && label.previousElementSibling?.tagName === 'U') {
      label.classList.remove('l');
      label.classList.add('f');
      label.style.left = 'auto';
      label.style.right = width - left + 'px';
      if (label.offsetLeft >= end + COLUMN_LABEL_GAP) return;
    }
    label.hidden = true;
  });
}

function chartLabel(term, x, top, right, size, rowEnds) {
  const width = term.name.length * size * 0.6;
  let left = term.x == null ? x : x + LINE_OFFSET;
  let anchor = 'start';
  let start = left;
  if (left + width > right) {
    if (term.x == null || x - LINE_OFFSET - width < Math.max(...rowEnds) + CHART_LABEL_GAP)
      return '';
    left = x - LINE_OFFSET;
    start = left - width;
    anchor = 'end';
  }
  const row = [0, 1].find((index) => start >= rowEnds[index] + CHART_LABEL_GAP);
  if (row == null) return '';
  rowEnds[row] = left + (anchor === 'end' ? 0 : width);
  return (
    `<text class="myn" x="${left.toFixed(1)}" y="${top - LINE_OFFSET - row * (size + 3)}"` +
    ` text-anchor="${anchor}" style="font-size:${size}px;fill:var(--mute)">${term.name}</text>`
  );
}

function chartLines(first, last, X, top, bottom, right, size, at = 0.5) {
  const rowEnds = [-Infinity, -Infinity];
  let svg = '';
  for (const term of terms(first, last, at)) {
    const x = term.x == null ? X(first) : X(Math.max(first - 0.5, Math.min(last + 0.5, term.x)));
    if (term.x != null) {
      svg +=
        `<line class="my" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}"` +
        ` y1="${top}" y2="${bottom}" stroke="var(--mute)"/>`;
    }
    svg += chartLabel(term, x, top, right, size, rowEnds);
  }
  return { svg };
}

export const newYorkMayors = {
  terms,
  atYear,
  atMonth,
  columns,
  fitLabels,
  chartLines,
};
