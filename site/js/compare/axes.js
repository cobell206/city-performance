// Axis ticks and grid lines for the time and scatter charts.
import { scale, ticks, STEPS_WITH_HALVES } from '../lib/axes.js';
import { escapeHtml } from '../lib/format.js';

const LABEL_PADDING = 10;
const CHARACTER_WIDTH = 7.6;

export function axis(low, high, intervals) {
  if (low === high) {
    const padding = Math.max(Math.abs(low) * 0.1, 1);
    low -= padding;
    high += padding;
  }
  const range = scale(low, high, intervals, STEPS_WITH_HALVES);
  return { min: range.min, max: range.max, ticks: ticks(range) };
}

export function leftMargin(ticks, format) {
  return LABEL_PADDING + Math.max(...ticks.map((value) => format(value).length)) * CHARACTER_WIDTH;
}

export function gridLines({ vertical, Y, left, width, right }, format, markZero = false) {
  return vertical.ticks
    .map((value) => {
      const y = Y(value);
      const color = markZero && value === 0 ? 'mute' : 'line';
      return `<line x1="${left}" x2="${width - right}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--${color})"/>
        <text x="${left - 8}" y="${(y + 5).toFixed(1)}" text-anchor="end">${format(value)}</text>`;
    })
    .join('');
}

export function emptyChart(svg, width, height, label) {
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-label', label);
  svg.innerHTML = `<text text-anchor="middle" x="${width / 2}" y="${height / 2}">${escapeHtml(label)}</text>`;
  svg.onclick = null;
  svg.onpointermove = null;
}
