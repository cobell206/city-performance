// Subject histories and the gap between low-income and other students.
import { cityNames } from '../../cities.js';
import { mayorLines, mayorTerms } from '../../lib/mayors.js';
import { hover } from '../../lib/ui.js';
import {
  formatScore,
  hasIncomeScores,
  lastTest,
  NATIONAL,
  TEST_START,
  TEST_TIMING,
  testedCities,
  tests,
  YEARS,
} from './data.js';
import { MAYOR_ROW_HEIGHT, MAYOR_SIZE, MIN_MAYOR_WIDTH, seriesMarks } from './lines.js';

const SUBJECT_HEIGHT = 44;
const SUBJECT_INSET = 4;
const SCORE_INSET = 7;
const GROUPS = ['Low-income', 'Other students'];
const LABEL_SPACING = 18;
const TOP_MARGIN = 14;
const BOTTOM_MARGIN = 40;

function drawNames(svg, id, end, X) {
  const width = svg.clientWidth;
  if (!width) return;
  if (width < MIN_MAYOR_WIDTH) {
    svg.innerHTML = '';
    svg.style.height = '0px';
    return;
  }
  const names = (top) =>
    mayorLines(id, TEST_START, end, X, top, top, width, MAYOR_SIZE, TEST_TIMING);
  const height = names(0).rows * MAYOR_ROW_HEIGHT + 4;
  svg.style.height = height + 'px';
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML = names(height).svg.replace(/<line[^>]*>/g, '');
}

function drawSubject(svg, id, end, X) {
  const width = svg.clientWidth;
  if (!width) return;
  const values = tests(id)[svg.dataset.k];
  const points = YEARS.map((year, k) => [year, values?.[k] ?? null]);
  const scores = points.filter((point) => point[1] != null).map((point) => point[1]);
  if (!scores.length) {
    svg.innerHTML = '';
    return;
  }
  const min = Math.min(...scores);
  const span = Math.max(...scores) - min || 1;
  const Y = (score) =>
    SUBJECT_HEIGHT - SCORE_INSET - ((score - min) / span) * (SUBJECT_HEIGHT - 2 * SCORE_INSET);
  const mayors = mayorTerms(id, TEST_START, end, TEST_TIMING)
    .filter((term) => term.x != null)
    .map((term) => {
      const x = X(term.x).toFixed(1);
      return `<line class="my" x1="${x}" x2="${x}" y1="0" y2="${SUBJECT_HEIGHT}" stroke="var(--mute)"/>`;
    });
  svg.setAttribute('viewBox', `0 0 ${width} ${SUBJECT_HEIGHT}`);
  svg.style.height = SUBJECT_HEIGHT + 'px';
  svg.innerHTML = mayors.join('') + seriesMarks({ points, color: 'var(--soc)', spark: true }, X, Y);
}

export function drawSubjects(root, id) {
  const end = YEARS[lastTest(id)];
  const scale = (width) => (year) =>
    SUBJECT_INSET +
    ((year - TEST_START + 0.5) / (end - TEST_START + 1)) * (width - 2 * SUBJECT_INSET);
  const names = root.querySelector('.cs-sh');
  if (names) drawNames(names, id, end, scale(names.clientWidth));
  for (const svg of root.querySelectorAll('.cs-sp'))
    drawSubject(svg, id, end, scale(svg.clientWidth));
}

function incomeScale(height) {
  const values = [NATIONAL, ...testedCities.filter(hasIncomeScores).map(tests)].flatMap((test) => [
    test.poor,
    test.notpoor,
  ]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const bottom = height - BOTTOM_MARGIN;
  return (value) => bottom - 10 - ((value - min) / (max - min)) * (bottom - TOP_MARGIN - 20);
}

function groupLabels(X, height) {
  return GROUPS.map(
    (
      name,
      k,
    ) => `<line x1="${X[k]}" x2="${X[k]}" y1="${TOP_MARGIN - 8}" y2="${height - BOTTOM_MARGIN}" stroke="var(--line)"/>
<text x="${X[k]}" y="${height - 14}" text-anchor="middle">${name}</text>`,
  ).join('');
}

function incomeMarks(series, X, Y, k) {
  const positions = series.map((group) => Y(group.values[k]));
  // Split the extra space evenly when the numbers would overlap.
  const gap = Math.max(0, LABEL_SPACING - Math.abs(positions[0] - positions[1]));
  const higher = positions[1] <= positions[0] ? 1 : 0;
  return series
    .map(({ color, values }, i) => {
      const y = positions[i];
      const offset = i === higher ? -gap / 2 : gap / 2;
      const own = color === 'soc';
      const weight = own ? '' : ' style="font-weight:500"';
      return `<circle cx="${X[k]}" cy="${y.toFixed(1)}" r="${own ? 8 : 7}"
 fill="var(--${color})" stroke="var(--card)" stroke-width="2"/>
<text class="cs-me" x="${k ? X[k] + 15 : X[k] - 15}" y="${(y + offset + 5).toFixed(1)}"
 text-anchor="${k ? 'start' : 'end'}"${weight}>${formatScore(values[k])}</text>`;
    })
    .join('');
}

function bindIncomeHover(svg, series, X, Y, width) {
  const [national, own] = series;
  svg.onpointermove = (event) => {
    const { left } = svg.getBoundingClientRect();
    const k = event.clientX - left < width / 2 ? 0 : 1;
    const card = {
      label: k ? 'Other students' : 'Low-income students',
      color: 'soc',
      value: formatScore(own.values[k]),
      unit: 'average score',
      rows: [['edu', 'U.S. average', formatScore(national.values[k])]],
    };
    hover.show(
      card,
      left + X[k],
      event.clientY,
      svg,
      series.map((group) => [X[k], Y(group.values[k]), group.color]),
    );
  };
  svg.onpointerleave = hover.hide;
}

export function drawIncomeScores(root, id) {
  const svg = root.querySelector('#cs-lo');
  if (!svg?.clientWidth) return;
  const width = svg.clientWidth;
  const height = svg.parentElement.clientHeight;
  const inset = Math.min(64, width * 0.2);
  const X = [inset, width - inset];
  const Y = incomeScale(height);
  const series = [
    { color: 'edu', name: 'U.S. average', values: [NATIONAL.poor, NATIONAL.notpoor] },
    { color: 'soc', name: cityNames[id], values: [tests(id).poor, tests(id).notpoor] },
  ];
  const lines = series.map(
    ({ color, values }) => `<line x1="${X[0]}" x2="${X[1]}"
 y1="${Y(values[0]).toFixed(1)}" y2="${Y(values[1]).toFixed(1)}"
 stroke="var(--${color})" stroke-width="${color === 'soc' ? 3 : 2}"/>`,
  );
  const labels = series.map(
    ({ name, values }) =>
      `${name}, low-income students ${formatScore(values[0])}, other students ${formatScore(values[1])}`,
  );
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.height = height + 'px';
  svg.setAttribute('aria-label', 'Average score, 2024: ' + labels.join('; '));
  svg.innerHTML = `${groupLabels(X, height)}${lines.join('')}
${incomeMarks(series, X, Y, 0)}${incomeMarks(series, X, Y, 1)}
<rect width="${width}" height="${height}" fill="transparent"/>`;
  bindIncomeHover(svg, series, X, Y, width);
}
