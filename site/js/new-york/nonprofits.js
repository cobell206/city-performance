// New York nonprofit payments, directory and salary comparisons.
import { byId } from '../lib/dom.js';
import { chartMotion, hover } from '../lib/ui.js';
import { onShow } from '../router.js';
import { state, readOrganization, comparing, DESKTOP_WIDTH } from './nonprofits/data.js';
import { drawTotals, drawPurposes } from './nonprofits/payments.js';
import { drawList } from './nonprofits/list.js';
import { drawOrganization } from './nonprofits/organization.js';
import { drawSalaries, salaryHover } from './nonprofits/salaries.js';

const scatter = byId('dots');

// Loading starts on the first visit. The chart is measured again when its width changes.
let started = false;
let renderedWidth = 0;

const change = (render) => chartMotion.change('np', render);

function renderPage() {
  drawTotals();
  drawPurposes();
  drawOrganization();
  drawList();
  drawSalaries();
}

async function readReturns(response) {
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    bytes += value.length;
    byId('nl').textContent = `Loading, ${Math.round(bytes / 1024)} KB…`;
  }
  const text = await new Blob(chunks).text();
  return JSON.parse(text).map(readOrganization);
}

async function load() {
  if (started) return;
  started = true;
  try {
    const response = await fetch('data/nonprofits/new-york.json');
    if (!response.ok) throw new Error('Could not load nonprofit returns');
    state.organizations = await readReturns(response);
    renderPage();
    chartMotion.ready();
  } catch {
    started = false;
    byId('nl').textContent = 'Didn’t load. Reload to try again.';
  }
}

function selectOrganization(id, scroll) {
  state.selected = id;
  change(() => {
    drawOrganization();
    drawList();
    drawSalaries();
  });
  if (!scroll) return;
  byId('org').scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
    block: 'start',
  });
}

function filterPurpose(purpose) {
  state.purpose = purpose;
  state.page = 0;
  change(() => {
    drawPurposes();
    drawList();
    drawOrganization();
    drawSalaries();
  });
}

function selectYear(event) {
  const button = event.target.closest('[data-y]');
  if (!button) return;
  state.year = +button.dataset.y;
  state.page = 0;
  const menu = byId('nps');
  if (!comparing() && /[gl]/.test(menu.value)) menu.value = 'c';
  change(renderPage);
  byId('nyears').children[state.year].focus({ preventScroll: true });
}

function togglePurpose(event) {
  const button = event.target.closest('[data-p]');
  if (!button) return;
  const purpose = button.dataset.p;
  filterPurpose(state.purpose === purpose ? '' : purpose);
  const buttons = [...byId('npur').children];
  buttons.find((item) => item.dataset.p === purpose)?.focus({ preventScroll: true });
}

function resetList() {
  state.page = 0;
  if (state.organizations.length) change(drawList);
}

function clickList(event) {
  const list = byId('list');
  const heading = event.target.closest('[data-s]');
  if (heading) {
    byId('nps').value = heading.dataset.s;
    state.page = 0;
    change(drawList);
    list.querySelector(`[data-s=${heading.dataset.s}]`).focus({ preventScroll: true });
    return;
  }
  const button = event.target.closest('[data-o]');
  if (!button) return;
  const id = button.dataset.o;
  selectOrganization(id, innerWidth <= DESKTOP_WIDTH);
  const rows = [...list.querySelectorAll('[data-o]')];
  rows.find((row) => row.dataset.o === id)?.focus({ preventScroll: true });
}

function wireControls() {
  byId('nreal').onchange = (event) => {
    state.real = event.target.checked;
    if (state.organizations.length) change(renderPage);
  };
  byId('nyears').onclick = selectYear;
  byId('npur').onclick = togglePurpose;
  byId('nclear').onclick = () => filterPurpose('');
  byId('npq').oninput = resetList;
  byId('nps').onchange = resetList;
  byId('list').onclick = clickList;
  scatter.onclick = (event) => {
    const circle = event.target.closest('circle');
    if (circle) selectOrganization(circle.dataset.o, true);
  };
  scatter.onpointermove = salaryHover;
  scatter.onpointerleave = hover.hide;
}

function measure() {
  const width = scatter.clientWidth;
  if (!width || width === renderedWidth) return;
  renderedWidth = width;
  if (!state.organizations.length) return;
  drawSalaries();
  drawTotals();
}

wireControls();
chartMotion.layouts.push(measure);
new ResizeObserver(() => {
  if (scatter.clientWidth && scatter.clientWidth !== renderedWidth)
    (chartMotion.layout || measure)();
}).observe(scatter);
onShow('nonprofits', load);
