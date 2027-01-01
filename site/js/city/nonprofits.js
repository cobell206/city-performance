// Government funding for nonprofits, with searchable tax returns and pay comparisons.
import { byId } from '../lib/dom.js';
import { chartMotion, pager } from '../lib/ui.js';
import { emptyTopic, currentPage, views } from '../router.js';
import { cache, load, matchesPurpose, paymentYear } from './nonprofits/records.js';
import { foot, summary, purposeCard, purposes } from './nonprofits/overview.js';
import { list, listCard, matchingRecords, PAGE_SIZE } from './nonprofits/list.js';
import { details } from './nonprofits/details.js';
import { drawScatter, needsLayout, scatterCard, wireScatter } from './nonprofits/scatter.js';

const DESKTOP_WIDTH = 1080;
// Search, sorting and the selected detail tab carry over between cities.
const state = {
  id: '',
  records: [],
  year: 0,
  hasPayments: false,
  purpose: '',
  selected: '',
  section: 'o',
  page: 0,
  sort: 'c',
  query: '',
};

function setup(id) {
  if (id === state.id) return;
  const records = cache.get(id).records;
  state.id = id;
  state.records = records;
  state.hasPayments = records.some((org) => org.payments);
  state.year = paymentYear(id, records);
  if (state.purpose && !records.some((org) => org.purpose === state.purpose)) state.purpose = '';
  if (state.page * PAGE_SIZE >= records.length) state.page = 0;
  if (!records.some((org) => org.key === state.selected)) state.selected = records[0]?.key || '';
  if (state.sort === 'y' && !state.hasPayments) state.sort = 'c';
}

function html({ id }) {
  const download = cache.get(id);
  const heading = '<h1 data-src="nonprofits.total">Government money to nonprofits</h1>';
  if (download?.failed)
    return `<div class="card big s12">${heading}<p>Didn’t load. Reload to try again.</p></div>`;
  if (!download?.records)
    return `<div class="card big s12">${heading}
 <b>–</b><p id="cn-l">${download?.progress || 'Loading…'}</p></div>`;
  if (!download.records.length) return emptyTopic(id, 'nonprofits');
  setup(id);
  return `${summary(state.records)}
 ${purposeCard(state.records, state.purpose)}
 ${listCard(state)}
 <div class="s5 npo"><div class="card" id="cn-org" tabindex="0" aria-label="Selected organization">
 ${details(state)}</div></div>
 ${scatterCard(state.records)}
 ${foot(id, state.records, state.hasPayments)}`;
}

function wireDetails() {
  const panel = byId('cn-org');
  for (const button of panel.querySelectorAll('[data-part]')) {
    button.onclick = () => {
      state.section = button.dataset.part;
      drawDetails();
      panel.querySelector(`[data-part="${state.section}"]`)?.focus({ preventScroll: true });
    };
  }
}

function drawDetails() {
  byId('cn-org').innerHTML = details(state);
  wireDetails();
}

function drawPager(count) {
  pager(
    byId('cn-more'),
    count,
    state.page,
    (page) => {
      state.page = page;
      drawList();
    },
    PAGE_SIZE,
  );
}

function drawList() {
  const table = list(state);
  const container = byId('cn-list');
  container.className = table.style;
  container.innerHTML = table.body;
  byId('cn-nc').textContent = table.status;
  drawPager(table.count);
}

function drawSelection() {
  drawList();
  drawDetails();
  drawScatter(byId('cn-dots'), state);
}

function selectOrganization(key, scroll) {
  state.selected = key;
  drawSelection();
  if (scroll) {
    byId('cn-org').scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
  }
  const buttons = byId('cn-list').querySelectorAll('[data-o]');
  [...buttons].find((button) => button.dataset.o === key)?.focus({ preventScroll: true });
}

function filterPurpose(purpose) {
  state.purpose = purpose;
  state.page = 0;
  const selected = state.records.find((org) => org.key === state.selected);
  if (purpose && !matchesPurpose(selected || {}, purpose)) {
    state.selected = matchingRecords(state)[0]?.key || state.selected;
  }
  const filters = byId('cn-pur');
  filters.innerHTML = purposes(state.records, purpose);
  filters.className = purpose ? 'f' : '';
  byId('cn-clear').hidden = !purpose;
  drawSelection();
}

function wirePurposes() {
  const filters = byId('cn-pur');
  filters.onclick = (event) => {
    const button = event.target.closest('[data-p]');
    if (!button) return;
    const purpose = button.dataset.p;
    filterPurpose(state.purpose === purpose ? '' : purpose);
    [...filters.querySelectorAll('[data-p]')]
      .find((item) => item.dataset.p === purpose)
      ?.focus({ preventScroll: true });
  };
  byId('cn-clear').onclick = () => filterPurpose('');
}

function sortList(sort) {
  state.sort = sort;
  state.page = 0;
  drawList();
}

function wireList() {
  const menu = byId('cn-s');
  const container = byId('cn-list');
  menu.value = state.sort;
  drawPager(list(state).count);
  byId('cn-q').oninput = (event) => {
    state.query = event.target.value;
    state.page = 0;
    drawList();
  };
  menu.onchange = (event) => sortList(event.target.value);
  container.onclick = (event) => {
    const header = event.target.closest('[data-s]');
    if (header) {
      menu.value = header.dataset.s;
      sortList(header.dataset.s);
      container.querySelector(`[data-s=${state.sort}]`)?.focus({ preventScroll: true });
      return;
    }
    const button = event.target.closest('[data-o]');
    if (button) selectOrganization(button.dataset.o, innerWidth <= DESKTOP_WIDTH);
  };
}

function ready({ id }) {
  if (!cache.get(id)?.records) {
    load(id);
    return;
  }
  if (!byId('cn-s')) return;
  wireList();
  wirePurposes();
  const svg = byId('cn-dots');
  if (svg) wireScatter(svg, state.records, selectOrganization);
  wireDetails();
  drawScatter(svg, state);
}
views.city.nonprofits = { html, ready };

function layout() {
  const page = currentPage();
  if (
    page?.topic !== 'nonprofits' ||
    page.id === 'compare' ||
    byId('ct').hidden ||
    !cache.get(page.id)?.records
  )
    return;
  const svg = byId('cn-dots');
  if (svg && needsLayout(svg)) drawScatter(svg, state);
}
chartMotion.layouts.push(layout);
new ResizeObserver(layout).observe(byId('ct'));
