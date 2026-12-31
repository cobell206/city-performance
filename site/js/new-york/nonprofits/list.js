// Search, sorting and pagination for the nonprofit directory.
import { byId } from '../../lib/dom.js';
import { escapeHtml, formatNumber } from '../../lib/format.js';
import { chartMotion, pager } from '../../lib/ui.js';
import {
  state,
  YEARS,
  MIN_PAYMENT,
  comparing,
  current,
  baseline,
  gain,
  dollars,
  changeLabel,
  cityFunded,
  affiliatePaid,
  aboveMarket,
} from './data.js';

const PAGE_SIZE = 10;
const SORT_FIELDS = { t: 'compensation', u: 'taxShare', x: 'spending', s: 'staff' };

function compareRows(first, second, sort) {
  if (sort === 'n') return first.name.localeCompare(second.name);
  if (sort === 'c') return current(second) - current(first);
  if (sort === 'g') return gain(second) - gain(first);
  if (sort === 'l') return gain(first) - gain(second);
  const field = SORT_FIELDS[sort];
  return (second[field] || 0) - (first[field] || 0) || current(second) - current(first);
}

function matchingRows(sort, words) {
  const rows = state.organizations.filter((organization) => {
    if (
      sort === 't' &&
      !words.length &&
      (!cityFunded(organization) || affiliatePaid(organization))
    ) {
      return false;
    }
    const includePast = comparing() && (sort === 'l' || words.length);
    if (
      current(organization) < MIN_PAYMENT &&
      !(includePast && baseline(organization) >= MIN_PAYMENT)
    ) {
      return false;
    }
    return words.every((word) => organization.search.includes(word));
  });
  return rows.sort((first, second) => compareRows(first, second, sort));
}

function resultLabel(rows, sort, searching) {
  if (sort === 't' && !searching) return 'At least 10% city-funded';
  if (!searching && !state.purpose) return '';
  const total = rows.reduce((sum, organization) => sum + current(organization), 0);
  const noun = rows.length === 1 ? 'group' : 'groups';
  return `${formatNumber(rows.length)} ${noun}, ${dollars(total)}`;
}

function header(sort) {
  const button = (key, label, attributes = '') =>
    `<button data-s="${key}" aria-pressed="${sort === key}"${attributes}>${label}</button>`;
  const change = comparing() ? 'Since ' + YEARS[state.base] : 'Spends';
  return (
    `<div class="hd">` +
    `${button('n', 'Name')}` +
    `${button('c', 'Paid ' + YEARS[state.year])}` +
    `<span class="cg">${change}</span>` +
    `${button('u', 'Tax-funded', ' class="tx"')}` +
    `${button('t', 'Top salary', ' class="tp"')}` +
    `</div>`
  );
}

function leaderTitle(organization) {
  const { note, salaries, compensation } = organization;
  if (/^Executives are paid by a separate/.test(note || '')) return 'Executives paid separately';
  if (affiliatePaid(organization)) return 'Paid by an affiliate';
  if (!compensation) return '';
  const leader = (salaries || []).find((salary) => !salary[3] && salary[2] === compensation);
  return leader?.[1].replace(/\s*\([^)]*\)?/g, '').replace(/^NYC_\w+- ?/, '') || '';
}

function salaryCell(organization) {
  const high = aboveMarket(organization);
  let content = '–';
  if (organization.compensation) {
    const title = escapeHtml(leaderTitle(organization));
    const hint = high ? ' title="Above private-company pay"' : '';
    content = `<b${hint}>${dollars(organization.compensation)}</b><small title="${title}">${title}</small>`;
  }
  return `<span class="tp${high ? ' up' : ''}">${content}</span>`;
}

function mainPurpose(organization) {
  const ranked = [...organization.purposes].sort(
    (first, second) => second[1][state.year] - first[1][state.year],
  );
  return ranked[0]?.[0] || 'Other';
}

function row(organization) {
  const { id, name, taxShare, spending } = organization;
  const purpose = state.purpose ? '' : `<small>${escapeHtml(mainPurpose(organization))}</small>`;
  const amount = current(organization);
  const paid = amount >= 1 ? dollars(amount) : '$0';
  let change = spending ? dollars(spending) : '–';
  if (comparing()) change = changeLabel(amount, baseline(organization));
  return (
    `<button class="o" data-o="${escapeHtml(id)}" aria-pressed="${id === state.selected}">` +
    `<span><b>${escapeHtml(name)}</b>${purpose}</span>` +
    `<span>${paid}</span>` +
    `<span class="cg">${change}</span>` +
    `<span class="tx">${taxShare == null ? '–' : taxShare + '%'}</span>` +
    `${salaryCell(organization)}` +
    `</button>`
  );
}

export function drawList() {
  const menu = byId('nps');
  const sort = menu.value;
  const words = byId('npq').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = matchingRows(sort, words);
  byId('nc').textContent = resultLabel(rows, sort, words.length > 0);
  for (const key of 'gl') menu.querySelector(`[value=${key}]`).disabled = !comparing();
  const list = byId('list');
  const changes = comparing() && (sort === 'g' || sort === 'l');
  list.className = sort === 'u' ? 'txs' : '';
  if (changes) list.className = 'dlt';
  const start = state.page * PAGE_SIZE;
  list.innerHTML = rows.length
    ? header(sort) +
      rows
        .slice(start, start + PAGE_SIZE)
        .map(row)
        .join('')
    : '<p class="say" style="margin:12px 20px">No matches.</p>';
  list.classList.toggle('few', rows.length - start < PAGE_SIZE);
  pager(
    byId('more'),
    rows.length,
    state.page,
    (page) => {
      state.page = page;
      chartMotion.change('np', drawList);
    },
    PAGE_SIZE,
  );
}
