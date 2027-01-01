// School scores, spending and child poverty, including New York’s Schools page.
import {
  areaValue,
  sharedReason,
  cityCount,
  cityNames,
  cityNote,
  countCities,
  dataset,
  lastIndex,
  rankOf,
} from '../cities.js';
import { povertyFigures, prices } from '../observations.js';
import { byId } from '../lib/dom.js';
import { escapeHtml, formatChange, formatDollars, ordinal } from '../lib/format.js';
import { chartMotion } from '../lib/ui.js';
import { currentPage, redraw, views } from '../router.js';
import {
  changeStyle,
  completePeers,
  FIRST_YEAR,
  formatPercent,
  formatPoints,
  formatScore,
  hasIncomeScores,
  lastTest,
  LATEST,
  NATIONAL,
  povertySeries,
  rawSpending,
  school,
  score,
  scoreChange,
  spendingPerStudent,
  spendingSeries,
  SUBJECTS,
  testedCities,
  tests,
  YEARS,
} from './schools/data.js';
import { drawScores, drawYearly } from './schools/timeline.js';
import { drawSubjects, drawIncomeScores } from './schools/scores.js';
import { drawSpendingScatter } from './schools/scatter.js';
import { stripsHtml, drawStrips } from './schools/strips.js';

// The price choice follows the visitor across cities. Focus returns after a checkbox redraw.
let adjustPrices = false;
let restoreFocus = false;

// The active city's charts share the space allocated by the grid.
let drawCharts;
let lastWidth = 0;
let lastHeight = 0;
let lastCity = '';

function districtName(id) {
  const { district } = school(id);
  if (/districts/.test(district))
    return `districts that serve the city (an average of ${district})`;
  if (district === 'New York City') return 'New York City’s school district';
  if (cityNote(id, 'costs').district && /Public Schools$/.test(district)) return 'the ' + district;
  return `the ${district} school district`;
}

function notes(id) {
  const hasTests = lastTest(id) >= 0;
  const details = school(id);
  const note = cityNote(id, 'schools');
  return [
    hasTests
      ? 'Test scores are from the <a href="https://www.nationsreportcard.gov/">National Assessment of Educational ' +
        'Progress</a>, Trial Urban District Assessment: a sample of students in grades 4 and 8 in ' +
        testedCities.length +
        ' of these cities in 2024. The score is the average of four tests (math and reading, grades 4 and 8). A scale score ' +
        'has no meaningful zero, so charts of scores do not start at zero. Bars show the margin of error; cities whose ' +
        'scores differ by less than the margin of error are marked as tied (hover or tap a city on Compare to see which). ' +
        'Dotted lines bridge 2020 and 2021, when no test was given.'
      : cityNames[id] +
        '’s schools do not take part in the national city test, so there are no scores to show.',
    hasTests && note.charter,
    note.text,
    score(id) != null
      ? 'Low-income is set by each state’s rules, from school records. Scores closely follow family income, so they do not measure schools alone.'
      : '',
    'Spending is current spending per student of ' +
      districtName(id) +
      ', from the <a href="https://www.census.gov/programs-surveys/school-finances.html">Census Bureau, Annual Survey of ' +
      'School System Finances</a>, 2024.' +
      (note.spending || '') +
      ' Prices are from the <a href="https://www.bea.gov/data/prices-inflation/regional-price-parities-state-and-metro-area">Bureau ' +
      'of Economic Analysis</a>, for the whole metropolitan area with the U.S. at 100, 2024 level; spending adjusted for ' +
      'local prices is spending divided by price over 100.',
    'Child poverty is the share of children aged 5 to 17 in poverty in the school district, from the Census Bureau’s ' +
      'Small Area Income and Poverty Estimates' +
      (povertyFigures.year(id) ? ', ' + povertyFigures.year(id) : '') +
      '.',
    details.pupilsYear &&
      'Students per teacher is from the National Center for Education Statistics, fall ' +
        details.pupilsYear +
        '.',
    'Lines mark when a mayor took office, not cause: most school decisions are made by school districts and states. ' +
      'Tests are given from January to March.',
  ].filter(Boolean);
}

function sources(id) {
  const items = notes(id).map((item) => `<li>${item}</li>`);
  return `<div class="card s12 foot">
<details>
<summary>Notes and sources</summary>
<ul class="notes">${items.join('')}</ul>
</details>
</div>`;
}

const lineKey = (color) =>
  `background:var(--${color});height:3px;border-radius:2px;vertical-align:middle`;
const dotKey = (color) => `background:var(--${color});width:14px;height:14px;border-radius:50%`;

function legend(entries) {
  const keys = entries.map(([style, label]) => `<span><i style="${style}"></i>${label}</span>`);
  return `<div class="key">${keys.join('')}</div>`;
}

function chartBox(id, size) {
  return `<div class="cs-box ${size}">
<svg id="${id}" class="cs-ln" role="img"></svg>
</div>`;
}

function headline(id, title, number, facts, detail) {
  const summary = facts.map(([value, label]) => `<span><strong>${value}</strong> ${label}</span>`);
  return `<div class="card big cs-t">
<div>
<h1 data-src="schools.total">${title}</h1>
<b data-mn="cs-n-${id}">${number}</b>
<p class="cs-ld">${summary.join('')}</p>
</div>
${detail}
</div>`;
}

function comparison(id) {
  return `<div class="card cs-w6">
<div class="hd2"><h2 data-src="schools.compare">Compared with the other ${cityCount - 1}</h2></div>
<div class="cs-sl">${stripsHtml(id)}</div>
</div>`;
}

function attainment(label, value, national) {
  return `<div>
<strong>${value == null ? '–' : formatPercent(value)}</strong>
<span>${label}</span>
<span>U.S. ${formatPercent(national)}</span>
</div>`;
}

function scoreHeadline(id, k) {
  const test = tests(id);
  const change = scoreChange(test.avg, k);
  const facts = [];
  if (change != null) {
    const unit = Math.abs(Math.round(change)) === 1 ? 'point' : 'points';
    facts.push([formatPoints(change), `${unit} since 2019`]);
  }
  const shared = sharedReason(id, 'schools');
  if (shared) facts.push(['', escapeHtml(shared)]);
  else if (k === LATEST) {
    const ties = (dataset.tests.same?.[id] || []).filter(
      (city) => testedCities.includes(city) && city !== id,
    ).length;
    facts.push([
      ordinal(rankOf(id, areaValue(score, 'schools'))),
      `of ${testedCities.length} cities${ties ? `, tied with ${ties}` : ''}`,
    ]);
  }
  const levels = `<div class="cs-pb">
${attainment('Proficient or above', test.prof[k], NATIONAL.prof[k])}
${attainment('Basic or above', test.basic[k], NATIONAL.basic[k])}
</div>`;
  return headline(id, `Average test score, ${YEARS[k]}`, formatScore(test.avg[k]), facts, levels);
}

function scoreHistory(id) {
  const keys = legend([
    [lineKey('soc'), cityNames[id]],
    [lineKey('edu'), 'U.S. average'],
    [lineKey('gov'), 'Large-city average'],
    ['background:color-mix(in srgb,var(--soc) 18%,transparent)', 'Margin of error'],
  ]);
  return `<div class="card cs-w8">
<div class="hd2">
<h2 data-src="schools.scores">Scores over time</h2>
<span class="aux">Average of four tests</span>
</div>
${keys}
${chartBox('cs-ov', 'cs-b1')}
</div>`;
}

function subjectRow(test, k, [label, subject]) {
  const values = test[subject];
  const value = values[k];
  const change = scoreChange(values, k);
  const difference = value == null ? null : value - NATIONAL[subject][k];
  const style = changeStyle(change, test[subject + 'se'], k);
  const history = YEARS.map((year, i) =>
    values[i] == null ? '' : year + ' ' + Math.round(values[i]),
  );
  return `<div class="cs-q">
<span class="cs-ql">${label}</span>
<svg class="cs-sp" data-k="${subject}" role="img"
 aria-label="${label}, ${history.filter(Boolean).join(', ')}"></svg>
<span class="cs-n"><b>${value == null ? '–' : Math.round(value)}</b><small>${YEARS[k]}</small></span>
<span class="cs-n" style="${style}"><b>${formatPoints(change)}</b><small>Since 2019</small></span>
<span class="cs-n"><b>${formatPoints(difference)}</b><small>Vs U.S.</small></span>
</div>`;
}

function subjectsCard(id, k) {
  const rows = SUBJECTS.map((subject) => subjectRow(tests(id), k, subject));
  return `<div class="card cs-w6">
<div class="hd2 cs-hs">
<h2 data-src="schools.subject">By subject and grade</h2>
<span class="aux">Grey: within the margin of error</span>
</div>
<div class="cs-q cs-h aux" aria-hidden="true">
<span></span><svg class="cs-sh"></svg>
<span class="cs-n">${YEARS[k]}</span>
<span class="cs-n">Since 2019</span>
<span class="cs-n">Vs U.S.</span>
</div>
<div class="cs-sl">${rows.join('')}</div>
</div>`;
}

function spendingAndScores(id) {
  const income = hasIncomeScores(id);
  const spending = `<div class="card ${income ? 'cs-w8 cs-h3' : 's12'}">
<div class="hd2">
<h2 data-src="schools.spending">Spending and scores</h2>
<label class="cs-sw"><input type="checkbox" id="cs-adj"${adjustPrices ? ' checked' : ''}>Adjust for local prices</label>
</div>
${chartBox('cs-sc', 'cs-b3')}
</div>`;
  if (!income) return spending;
  const keys = legend([
    [dotKey('soc'), cityNames[id]],
    [dotKey('edu'), 'U.S. average'],
  ]);
  return (
    spending +
    `<div class="card cs-w4 cs-h3">
<div class="hd2"><h2 data-src="schools.lowincome">Students from low-income families</h2></div>
${keys}
${chartBox('cs-lo', 'cs-b3')}
</div>`
  );
}

function yearlyLegend(id, series) {
  return legend([
    [lineKey('soc'), cityNames[id]],
    [lineKey('gov'), `Median of ${completePeers(id, series).length} other cities`],
  ]);
}

function spendingHistory(id, size) {
  return `<div class="card ${size}">
<div class="hd2">
<h2 data-src="schools.spendtime">Spending over time</h2>
<span class="aux">Per student, in 2024 dollars</span>
</div>
${yearlyLegend(id, spendingSeries)}
${chartBox('cs-sp', 'cs-b1')}
</div>`;
}

function povertyHistory(id) {
  return `<div class="card cs-w6">
<div class="hd2">
<h2 data-src="schools.poverty">Child poverty over time</h2>
<span class="aux">Children aged 5 to 17</span>
</div>
${yearlyLegend(id, povertySeries)}
${chartBox('cs-po', 'cs-b2')}
</div>`;
}

function withoutTests(id) {
  const raw = rawSpending(id);
  const end = lastIndex(raw);
  if (end < 0)
    return (
      '<div class="card s12"><h2>No school spending or test scores available</h2></div>' +
      (povertyFigures.year(id) ? povertyHistory(id) : '') +
      comparison(id)
    );
  const first = raw.findIndex((value) => value != null);
  const real = spendingSeries(id);
  const facts = [];
  if (first >= 0 && first !== end) {
    facts.push([
      formatChange(real[end] / real[first] - 1),
      `since ${FIRST_YEAR + first}, after inflation`,
    ]);
  }
  const ranked = prices.school.ranked(spendingPerStudent);
  const reason = prices.school.exclusion(id);
  if (reason) facts.push(['', escapeHtml(reason)]);
  else facts.push([ordinal(rankOf(id, ranked)), `of ${countCities(ranked)} cities`]);
  const detail = `<p class="cs-nt">${escapeHtml(cityNames[id])}’s schools do not take part in the national city test.</p>`;
  const title = `School spending per student, ${FIRST_YEAR + end}`;
  return (
    headline(id, title, formatDollars(raw[end]), facts, detail) +
    spendingHistory(id, 'cs-w8') +
    povertyHistory(id) +
    comparison(id)
  );
}

function html({ id }) {
  const end = lastTest(id);
  const footnotes = sources(id);
  if (end < 0) return withoutTests(id) + footnotes;
  const extra = end === LATEST ? spendingAndScores(id) : spendingHistory(id, 's12');
  return (
    scoreHeadline(id, end) +
    scoreHistory(id) +
    subjectsCard(id, end) +
    comparison(id) +
    extra +
    footnotes
  );
}

function bindPriceSwitch(root) {
  const checkbox = root.querySelector('#cs-adj');
  if (!checkbox) return;
  checkbox.onchange = () => {
    adjustPrices = checkbox.checked;
    restoreFocus = true;
    redraw();
  };
  if (restoreFocus) {
    restoreFocus = false;
    checkbox.focus();
  }
}

function ready({ id, root }) {
  drawCharts = () => {
    if (lastTest(id) >= 0) {
      drawScores(root, id);
      drawSubjects(root, id);
      drawSpendingScatter(root, id, adjustPrices);
      drawIncomeScores(root, id);
    }
    if (score(id) == null) drawYearly(root, id);
    drawStrips(root, id);
  };
  drawCharts();
  lastWidth = root.clientWidth;
  lastHeight = root.clientHeight;
  lastCity = id;
  bindPriceSwitch(root);
}
views.city.schools = { html, ready };

function layout() {
  const page = currentPage();
  const root = byId('ct');
  if (
    page?.topic !== 'schools' ||
    page.id === 'compare' ||
    root.hidden ||
    root.querySelector('[data-empty]') ||
    !drawCharts ||
    !root.clientWidth
  )
    return;
  if (root.clientWidth === lastWidth && page.id === lastCity && root.clientHeight === lastHeight)
    return;
  lastWidth = root.clientWidth;
  lastCity = page.id;
  drawCharts();
  lastHeight = root.clientHeight;
}

chartMotion.layouts.push(layout);
new ResizeObserver(layout).observe(byId('ct'));
