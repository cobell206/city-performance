// Search, sorting and pagination for the organization table.
import { escapeHtml } from '../../lib/format.js';
import {
  aboveMarket,
  cityPayment,
  formatThousands,
  leaderTitle,
  matchesPurpose,
  paidByRelatedGroup,
  plural,
  shareLabel,
} from './records.js';

export const PAGE_SIZE = 10;
const SORT_FIELDS = { c: 'funding', t: 'topPay', u: 'share' };

function sortValue(org, sort, year) {
  if (sort === 'y') return cityPayment(org, year);
  return org[SORT_FIELDS[sort]] || 0;
}

export function matchingRecords({ records, purpose, query, sort, year }) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = records.filter(
    (org) =>
      matchesPurpose(org, purpose) &&
      (sort !== 't' || words.length || (org.topPay && !paidByRelatedGroup(org))) &&
      words.every((word) => org.searchText.includes(word)),
  );
  if (sort === 'n') return matches.sort((first, second) => first.name.localeCompare(second.name));
  return matches.sort(
    (first, second) =>
      sortValue(second, sort, year) - sortValue(first, sort, year) ||
      second.funding - first.funding,
  );
}

function header({ sort, hasPayments, year }) {
  const button = (key, label, style = '') =>
    `<button data-s="${key}" aria-pressed="${sort === key}"${style}>${label}</button>`;
  const payment = hasPayments ? button('y', 'Paid by the city ' + year, ' class="cn-y"') : '';
  return `<div class="hd">${button('n', 'Name')}${button('c', 'Government money')}
 ${button('u', 'Government share', ' class="cn-u"')}${payment}
 ${button('t', 'Top pay', ' class="cn-t2"')}</div>`;
}

function payCell(org) {
  const above = aboveMarket(org);
  if (!org.topPay) return '<span class="cn-t2">–</span>';
  const title = above ? ' title="Salary and bonus above private-company pay"' : '';
  const leader = escapeHtml(leaderTitle(org));
  return `<span class="cn-t2${above ? ' up' : ''}">
 <b${title}>${formatThousands(org.topPay)}</b><small title="${leader}">${leader}</small></span>`;
}

function row(org, { selected, hasPayments, year }) {
  const share = org.share == null ? '–' : shareLabel(org.share);
  const label = org.schoolLabel
    ? `<small style="white-space:normal">${escapeHtml(org.schoolLabel)}</small>`
    : `<small>${escapeHtml(org.purpose || 'Other')}</small>`;
  const amount = org.payments ? formatThousands(cityPayment(org, year)) : '–';
  const payment = hasPayments ? `<span class="cn-y">${amount}</span>` : '';
  return `<button class="o" data-o="${escapeHtml(org.key)}" aria-pressed="${org.key === selected}">
 <span><b>${escapeHtml(org.name)}</b>${label}</span>
 <span>${formatThousands(org.funding)}</span><span class="cn-u">${share}</span>
 ${payment}${payCell(org)}</button>`;
}

function status(matches, { query, sort, purpose }) {
  if (!query.trim() && sort === 't') return 'Leaders paid by a related group left out';
  if (!query.trim() && !purpose) return '';
  const total = matches.reduce((sum, org) => sum + org.funding, 0);
  return `${matches.length.toLocaleString('en-US')} ${plural(matches.length, 'group')}, ${formatThousands(total)}`;
}

export function list(state) {
  const matches = matchingRecords(state);
  const start = state.page * PAGE_SIZE;
  const visible = matches.slice(start, start + PAGE_SIZE);
  const few = visible.length < PAGE_SIZE ? 'few ' : '';
  const column = ['u', 'y'].includes(state.sort) ? state.sort : 't';
  const style = `${few}cn-by-${column}${state.hasPayments ? ' cn-hy' : ''}`;
  const body = matches.length
    ? header(state) + visible.map((org) => row(org, state)).join('')
    : '<p class="say" style="margin:12px 20px">No matches.</p>';
  return { body, style, count: matches.length, status: status(matches, state) };
}

export function listCard(state) {
  const table = list(state);
  const payment = state.hasPayments
    ? `<option value="y">Paid by the city, ${state.year}</option>`
    : '';
  return `<div class="card s7 npl"><div class="hd2">
 <h2 data-src="nonprofits.orgs">Organizations</h2>
 <span class="aux" id="cn-nc" role="status">${table.status}</span></div>
 <div class="find">
 <input type="search" id="cn-q" aria-label="Search organizations, leaders or contractors"
 placeholder="Search name, leader or contractor" autocomplete="off" value="${escapeHtml(state.query)}">
 <label>Sort <select id="cn-s">
 <option value="c">Government money</option><option value="t">Top pay</option>
 <option value="u">Share from government</option>${payment}<option value="n">Name</option>
 </select></label></div>
 <p class="aux" id="cn-up"><b>Red</b>: salary and bonus above private-company pay. Table shows total pay.</p>
 <div id="cn-list" class="${table.style}">${table.body}</div>
 <div class="pgr" id="cn-more"></div></div>`;
}
