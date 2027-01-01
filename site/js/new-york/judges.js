// Judge rankings, release rates and the estimated effects of release.
import { loadJson } from '../lib/data.js';
import { byId } from '../lib/dom.js';
import { escapeHtml, formatNumber } from '../lib/format.js';
import { chartMotion } from '../lib/ui.js';

const PAGE_SIZE = 10;
const GAP_LIMIT = 11;
const RANGE_MULTIPLIER = 3;
const FELONY_SHARE_THRESHOLD = 0.02;
const SCROLL_BREAKPOINT = 1080;
const judges = await loadJson('judges');

// The filters, page and selected judge persist across visits.
let page = 0;
let selectedName = '';
let search = '';
let borough = '';

const gap = ([, actual, expected]) => actual - expected;
const clearGap = (rate) => rate[3] > 0 && Math.abs(gap(rate)) > RANGE_MULTIPLIER * rate[3];
const mostlyMisdemeanors = (judge) => judge[6][0] < FELONY_SHARE_THRESHOLD * judge[5][0];
const formatRate = (value) => (value < 10 ? value.toFixed(1) : Math.round(value)) + '%';

function formatPoints(value) {
  const magnitude = Math.abs(value).toFixed(1);
  if (magnitude === '0.0') return magnitude;
  return (value > 0 ? '+' : '−') + magnitude;
}

function compareGaps(first, second, direction) {
  const priority = (rate) => clearGap(rate) && direction * gap(rate) > 0;
  return priority(second[5]) - priority(first[5]) || direction * (gap(second[5]) - gap(first[5]));
}

const SORT = {
  a: (first, second) => compareGaps(first, second, 1),
  b: (first, second) => compareGaps(first, second, -1),
  n: (first, second) => first[1].localeCompare(second[1]) || first[0].localeCompare(second[0]),
  c: (first, second) => second[5][0] - first[5][0],
};

function gapColor(rate) {
  if (!clearGap(rate)) return 'mute';
  return gap(rate) > 0 ? 'hea' : 'low';
}

function gapLabel(rate) {
  if (!clearGap(rate)) return 'No clear gap';
  return gap(rate) > 0 ? 'Clearly above expected' : 'Clearly below expected';
}

function gapBar(rate) {
  const difference = gap(rate);
  const width = Math.min(50, (Math.abs(difference) / GAP_LIMIT) * 50);
  const side = difference > 0 ? 'left' : 'right';
  return `<span class="dg${clearGap(rate) ? '' : ' ch'}" title="${gapLabel(rate)}">
    <div><i style="${side}:50%;width:${width}%;background:var(--${gapColor(rate)})"></i></div>
    <b>${formatPoints(difference)}</b>
  </span>`;
}

function judgeRow(judge) {
  const [name, , boroughs, , , rate] = judge;
  const note = mostlyMisdemeanors(judge) ? ', mostly misdemeanors' : '';
  return `<button class="o" data-j="${escapeHtml(name)}" aria-pressed="${name === selectedName}">
    <span><b>${escapeHtml(name)}</b><small>${boroughs.join(', ')}${note}</small></span>
    <span class="hm">${formatNumber(rate[0])}</span>
    <span>${formatRate(rate[1])}</span>
    ${gapBar(rate)}
  </button>`;
}

function matchingJudges() {
  const words = search.split(/\s+/);
  return judges
    .filter(
      ([name, , boroughs]) =>
        (!borough || boroughs.includes(borough)) &&
        words.every((word) => name.toLowerCase().includes(word)),
    )
    .sort(SORT[byId('gs').value]);
}

function drawTable() {
  const matches = matchingJudges();
  if (!matches.some(([name]) => name === selectedName)) selectedName = '';
  const lastPage = Math.max(0, Math.ceil(matches.length / PAGE_SIZE) - 1);
  page = Math.max(0, Math.min(lastPage, page));
  const start = page * PAGE_SIZE;
  const end = Math.min(matches.length, start + PAGE_SIZE);
  byId('jt').innerHTML = matches.length
    ? `<div class="jh">
        <span>Judge</span><span class="hm">Cases</span><span>Released</span><span>Gap, points</span>
      </div>` + matches.slice(start, end).map(judgeRow).join('')
    : '<p class="say" style="margin:0 20px">No matches.</p>';
  byId('gn').textContent = matches.length ? `${start + 1} to ${end} of ${matches.length}` : '';
  byId('gp').setAttribute('aria-disabled', page === 0);
  byId('gm').setAttribute('aria-disabled', page === lastPage);
  drawDetail();
}

function rangeBar(low, actual, high, expected, min, max, color) {
  const position = (value) => Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const marker = expected === null ? '' : `<s style="left:${position(expected)}%"></s>`;
  return `<div class="rg">
    <i style="left:${position(low)}%;width:${position(high) - position(low)}%;background:var(--${color})"></i>
    ${marker}
    <u style="left:${position(actual)}%;background:var(--${color})"></u>
  </div>`;
}

function averageRate(index) {
  const cases = judges.reduce((total, judge) => total + judge[index][0], 0);
  const weighted = judges.reduce((total, judge) => total + judge[index][0] * judge[index][1], 0);
  return weighted / cases;
}

function detailHeader(title, description) {
  return `<h2 style="font-size:24px;letter-spacing:-.02em" data-src="ny.rearrests.judges">${title}</h2>
    <p class="aux" style="margin-bottom:12px">${description}</p>`;
}

// Shown for the average and for every judge, so a named judge's rates never appear without it.
const RELEASE_NOTE =
  '<p class="nt" style="margin:12px 0 0">A high release rate isn’t a mark against a judge. Many releases are required by law.</p>';

// More releases alone can bring more rearrests, so only release rates carry a comparison color.
const METRICS = [
  ['Released, all charges', 5, 60, 100, true],
  ['Released, violent felony charges', 6, 20, 100, true],
  ['Rearrested for anything', 8, 0, 40, false],
  ['First rearrest a violent felony', 7, 0, 9, false],
];

function averageRow([label, index, min, max]) {
  const value = averageRate(index);
  return `<div class="jr">
    <p><b>${label}</b><span><em class="ud" style="color:var(--ink)">${formatRate(value)}</em></span></p>
    ${rangeBar(value, value, value, null, min, max, 'mute')}
  </div>`;
}

function gapArrow(rate) {
  const path = gap(rate) > 0 ? 'M5 1 9.5 9h-9z' : 'M5 9 .5 1h9z';
  return `<svg viewBox="0 0 10 10" role="img" aria-label="${gapLabel(rate)}">
    <path d="${path}" fill="currentColor"/>
  </svg>`;
}

function comparisonRow(judge, [label, index, min, max, compare]) {
  const rate = judge[index];
  const [, actual, expected, error] = rate;
  if (!error) return `<div class="jr"><p><b>${label}</b><span>Too few cases</span></p></div>`;
  const color = compare ? gapColor(rate) : 'mute';
  const highlight = compare && clearGap(rate);
  const ink = highlight ? `color-mix(in srgb,var(--${color}) 86%,var(--ink))` : 'var(--ink)';
  const title = compare ? ` title="${gapLabel(rate)}"` : '';
  const arrow = highlight ? gapArrow(rate) : '';
  const margin = RANGE_MULTIPLIER * error;
  return `<div class="jr">
    <p><b>${label}</b><span><em class="ud" style="color:${ink}"${title}>${arrow}${formatRate(actual)}</em>, expected ${formatRate(expected)}</span></p>
    ${rangeBar(actual - margin, actual, actual + margin, expected, min, max, color)}
  </div>`;
}

function judgeDetail(judge) {
  const [name, , boroughs, first, last, rate] = judge;
  const years = first === last ? first : `${first}–${String(last).slice(2)}`;
  const note = mostlyMisdemeanors(judge) ? ', mostly misdemeanors' : '';
  const description = `${boroughs.join(', ')}, ${years}, ${formatNumber(rate[0])} cases${note}`;
  return (
    detailHeader(escapeHtml(name), description) +
    `<div class="key" style="margin-bottom:10px">
      <span><i class="dot" style="background:var(--mute)"></i>Actual, with likely range</span>
      <span><i class="tick"></i>Expected</span>
    </div>` +
    METRICS.map((metric) => comparisonRow(judge, metric)).join('') +
    RELEASE_NOTE
  );
}

function drawDetail() {
  const judge = judges.find(([name]) => name === selectedName);
  const detail = byId('gd');
  detail.dataset.subject = selectedName;
  if (judge) {
    detail.innerHTML = judgeDetail(judge);
    return;
  }
  detail.innerHTML =
    detailHeader('All 185 judges', 'Average. Select a judge to compare.') +
    METRICS.map(averageRow).join('') +
    RELEASE_NOTE;
}

function effectRow([label, actual, low, high]) {
  const lower = (low < 0 ? '−' : '') + Math.abs(low).toFixed(1);
  return `<div class="jr">
    <p><b>${label}</b><span><em class="ud" style="color:var(--ink)">${actual.toFixed(1)}</em>, ${lower} to ${high.toFixed(1)}</span></p>
    ${rangeBar(low, actual, high, 0, -5, 10, low > 0 ? 'hea' : 'mute')}
  </div>`;
}

const change = () => chartMotion.change('rr', drawTable);

function selectJudge(event) {
  const button = event.target.closest('[data-j]');
  if (!button) return;
  selectedName = button.dataset.j;
  change();
  [...byId('jt').querySelectorAll('[data-j]')]
    .find((row) => row.dataset.j === selectedName)
    ?.focus({ preventScroll: true });
  if (innerWidth <= SCROLL_BREAKPOINT)
    byId('gd').scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
}

function wireControls() {
  byId('gq').oninput = (event) => {
    search = event.target.value.trim().toLowerCase();
    page = 0;
    change();
  };
  byId('gb').onchange = (event) => {
    borough = event.target.value;
    page = 0;
    selectedName = '';
    change();
  };
  byId('gs').onchange = () => {
    page = 0;
    selectedName = '';
    change();
  };
  byId('gp').onclick = () => {
    if (!page) return;
    page--;
    change();
  };
  byId('gm').onclick = (event) => {
    if (event.currentTarget.getAttribute('aria-disabled') === 'true') return;
    page++;
    change();
  };
  byId('jt').onclick = selectJudge;
}

byId('ge').innerHTML = [
  ['All cases', 2.4, 0.3, 4.4],
  ['Person had an open case', 4, 1.9, 6],
  ['Person had no open case', 0.1, -3.6, 4.1],
  ['Charged with a violent felony', 6, 4.4, 7.7],
]
  .map(effectRow)
  .join('');
wireControls();
drawTable();
