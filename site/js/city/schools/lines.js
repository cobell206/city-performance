// Scales and SVG paths for school timelines and subject charts.
import { ticks } from '../../lib/axes.js';
import { MARGIN_FACTOR } from './data.js';

export const WIDE_CHART = 420;
export const MIN_MAYOR_WIDTH = 200;
export const MAYOR_SIZE = 14;
export const MAYOR_ROW_HEIGHT = MAYOR_SIZE + 3;

export function gridLines(axis, left, right, Y, format) {
  return ticks(axis)
    .map((value) => {
      const y = Y(value);
      return `<line x1="${left}" x2="${right}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--line)"/>
<text x="${left - 8}" y="${(y + 5).toFixed(1)}" text-anchor="end">${format(value)}</text>`;
    })
    .join('');
}

// A missing result breaks the line. A gap in the test calendar gets a dotted bridge.
function segments(points) {
  const runs = [];
  const bridges = [];
  let previous = null;
  for (const point of points) {
    if (point[1] == null) {
      previous = null;
      continue;
    }
    if (previous && point[0] - previous[0] <= 2) runs.at(-1).push(point);
    else {
      runs.push([point]);
      if (previous) bridges.push([previous, point]);
    }
    previous = point;
  }
  return { runs, bridges };
}

function errorBand(run, color, X, Y) {
  const edge =
    (direction) =>
    ([year, value, error]) =>
      `${X(year).toFixed(1)},${Y(value + direction * MARGIN_FACTOR * error).toFixed(1)}`;
  const upper = run.map(edge(1));
  const lower = [...run].reverse().map(edge(-1));
  return `<path d="M${upper.join('L')}L${lower.join('L')}Z"
 fill="${color}" fill-opacity=".14" stroke="none"/>`;
}

function markers(series, runs, X, Y) {
  const { points, color, radius, dots, end, spark } = series;
  const last = points.findLast((point) => point[1] != null);
  if (!dots && !end && !spark) return '';
  return points
    .map((point) => {
      if (point[1] == null) return '';
      if (
        !dots &&
        point !== last &&
        (!spark || runs.some((run) => run.length > 1 && run.includes(point)))
      )
        return '';
      let size = radius;
      if (spark) size = point === last ? 4 : 3;
      if (end) size = 4.5;
      return `<circle cx="${X(point[0]).toFixed(1)}" cy="${Y(point[1]).toFixed(1)}"
 r="${size}" fill="${color}" stroke="var(--card)" stroke-width="${end ? 2 : 1.5}"/>`;
    })
    .join('');
}

export function seriesMarks(series, X, Y) {
  const { points, color, weight = 2.5, band, spark } = series;
  const { runs, bridges } = segments(points);
  const lines = runs.filter((run) => run.length > 1);
  const position = ([year, value]) => `${X(year).toFixed(1)},${Y(value).toFixed(1)}`;
  const caps = spark ? '' : ' stroke-linecap="round"';
  let svg = '';
  if (band) svg += lines.map((run) => errorBand(run, color, X, Y)).join('');
  const path = lines.map((run) => 'M' + run.map(position).join('L')).join('');
  svg += `<path d="${path}" fill="none" stroke="${color}" stroke-width="${weight}" stroke-linejoin="round"${caps}/>`;
  if (bridges.length) {
    const gaps = bridges
      .map(([start, finish]) => `M${position(start)}L${position(finish)}`)
      .join('');
    svg += `<path d="${gaps}" fill="none" stroke="${color}" stroke-width="${weight}"
 stroke-dasharray="${spark ? '2 4' : '2 5'}"${caps}/>`;
  }
  return svg + markers(series, runs, X, Y);
}
