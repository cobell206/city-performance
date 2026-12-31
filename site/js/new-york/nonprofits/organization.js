// The selected nonprofit's return, payment history, salaries and city agencies.
import { byId } from '../../lib/dom.js';
import { escapeHtml, formatNumber } from '../../lib/format.js';
import { chartMotion, segmentedButtons } from '../../lib/ui.js';
import { newYorkMayors } from '../mayors.js';
import {
  state,
  YEARS,
  LAST_YEAR,
  MIN_PAYMENT,
  value,
  series,
  comparing,
  dollars,
  difference,
  comparable,
  marketSalary,
} from './data.js';
import { expenseChart } from './expenses.js';

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const TREND_HEIGHT = 68;
const AFFILIATE_LABELS = [
  '',
  'Paid by an affiliate, not this group',
  'Paid mostly by an affiliate',
];

function period(date) {
  return date ? `year to ${MONTHS[+date.slice(5) - 1]} ${date.slice(0, 4)}` : '';
}

function subtitle({ agencies, purposes, aliases }) {
  const other = [...purposes]
    .sort((first, second) => second[1][state.year] - first[1][state.year])
    .slice(1, 3)
    .filter(([name]) => name !== 'Other')
    .map(([name]) => escapeHtml(name).toLowerCase());
  const notes = [];
  if (agencies.length === 1) notes.push(`Paid by ${escapeHtml(agencies[0][0])}`);
  if (other.length) notes.push(`Also ${other.join(', ')}`);
  if (aliases) notes.push(`Also paid as ${aliases.map(escapeHtml).join('; ')}`);
  if (!notes.length) return '';
  const text = notes.join('. ');
  return `<p class="aux" title="${text}">${text}</p>`;
}

function facts(organization) {
  const { spending, expenses, yearEnd, staff, highEarners, assets, taxShare } = organization;
  if (!spending) return '';
  const spent = expenses
    ? ''
    : `<div><b>${dollars(spending)}</b><span>Spent, ${period(yearEnd)}</span></div>`;
  const earners = highEarners ? `, ${formatNumber(highEarners)} over $100K` : '';
  const employees = staff
    ? `<div><b>${formatNumber(staff)}</b><span>Staff${earners}</span></div>`
    : '';
  const tax =
    taxShare == null
      ? ''
      : `<div class="ph"><b>${taxShare}%</b><span>Tax-funded, at least</span></div>`;
  return (
    `<div class="facts">` +
    spent +
    employees +
    `<div><b>${dollars(Math.abs(assets))}</b><span>${assets < 0 ? 'Net debt' : 'Net assets'}</span></div>` +
    tax +
    `</div>`
  );
}

function paymentChange(amount, base) {
  if (amount >= MIN_PAYMENT && base >= MIN_PAYMENT) {
    return `${difference(amount - base)} since ${YEARS[state.base]}`;
  }
  if (amount >= MIN_PAYMENT) return `none in ${YEARS[state.base]}`;
  if (base >= MIN_PAYMENT) return `none in ${YEARS[state.year]}`;
  return '';
}

function millions(amount) {
  const value = amount / 1000;
  if (value >= 9.95) return Math.round(value);
  if (value > 0 && value < 0.05) return '<0.1';
  return value ? value.toFixed(1) : 0;
}

function paymentTrend(organization, filtered) {
  const values = filtered ? series(organization) : organization.payments;
  const amount = value(values, state.year);
  const base = value(values, state.base);
  const maximum = Math.max(1, ...YEARS.map((_, i) => value(values, i)));
  const label = filtered ? ', ' + escapeHtml(state.purpose.toLowerCase()) : '';
  const change = comparing() ? `<span>${paymentChange(amount, base)}</span>` : '';
  const bars = YEARS.map((year, i) => {
    const payment = value(values, i);
    const height = (Math.max(0, payment) / maximum) * TREND_HEIGHT;
    const active = i === state.year || i === state.base;
    return (
      `<div class="${active ? 'on' : ''}">` +
      `<b>${millions(payment)}</b><i style="height:${height}px"></i>’${String(year).slice(2)}</div>`
    );
  });
  return (
    `<h3 data-src="ny.nonprofits.org.money">City money${label}, $ millions${change}</h3>` +
    `<div class="tr mk">${bars.join('')}${newYorkMayors.columns(YEARS[0], YEARS.length, 0, 4)}</div>`
  );
}

function contractors(rows) {
  if (!rows?.length) return '';
  return (
    '<h3 data-src="ny.nonprofits.org.contractors">Top contractors</h3>' +
    rows
      .map(
        ([name, service, amount]) =>
          `<div class="kr" title="${escapeHtml(name)}, ${escapeHtml(service)}">` +
          `<span>${escapeHtml(name)} <small>${escapeHtml(service)}</small></span><b>${dollars(amount)}</b>` +
          `</div>`,
      )
      .join('')
  );
}

function overview(organization, filtered, payNote) {
  const { note, spending, payments, expenses, yearEnd } = organization;
  let html = facts(organization) + paymentTrend(organization, filtered);
  if (note && !payNote) html += `<p class="say">${escapeHtml(note)}</p>`;
  else if (spending && payments[LAST_YEAR] > 1.5 * spending) {
    html += '<p class="say">City payments exceed the spending on this return.</p>';
  }
  if (expenses) html += expenseChart(organization, period(yearEnd));
  return html + contractors(organization.contractors);
}

function paymentRow(label, amount, bar = '') {
  return `<div class="row"><span>${label}</span><span><b>${dollars(amount)}</b></span>${bar}</div>`;
}

function salaryRow([name, role, amount, former, affiliate], sharedTag) {
  const leader = name ? escapeHtml(name) + '<br>' : '';
  const title = `<small style="color:var(--mute)">${escapeHtml(role)}${former ? ', former' : ''}</small>`;
  const tag = affiliate > 1 ? AFFILIATE_LABELS[2] : 'Paid by an affiliate';
  const label = affiliate && !sharedTag ? `<br><small><b class="af">${tag}</b></small>` : '';
  return paymentRow(leader + title + label, amount);
}

function salaryHeading(organization, sharedTag) {
  if (sharedTag) return `<span><b class="af">${AFFILIATE_LABELS[sharedTag]}</b></span>`;
  if (!comparable(organization)) return '';
  return `<span>Private tech CEO at this size: ${dollars(marketSalary(organization.spending))}</span>`;
}

function salaries(organization, payNote) {
  const { salaries, note } = organization;
  if (!salaries?.length) return '';
  const tag = salaries[0][4];
  const sharedTag = tag && salaries.every((salary) => salary[4] === tag) ? tag : 0;
  const heading = salaryHeading(organization, sharedTag);
  return (
    `<h3 data-src="ny.nonprofits.org.pay">Salaries${heading}</h3>` +
    salaries.map((salary) => salaryRow(salary, sharedTag)).join('') +
    (payNote ? `<p class="say">${escapeHtml(note)}</p>` : '')
  );
}

function agencyPayments(agencies) {
  if (agencies.length <= 1) return '';
  const maximum = Math.max(1, ...agencies.map((row) => row[1]));
  return (
    '<h3 data-src="ny.nonprofits.org.paidby">Paid by, fiscal 2026</h3>' +
    agencies
      .map(([name, amount]) => {
        const width = Math.max(0.5, (amount / maximum) * 100);
        const bar = `<div class="t two"><i style="width:${width}%;background:var(--edu)"></i></div>`;
        return paymentRow(escapeHtml(name), amount, bar);
      })
      .join('')
  );
}

function returnLink({ spending, ein }) {
  if (!spending) return '<p class="say" style="margin-top:18px">No tax return found.</p>';
  const url =
    'https://projects.propublica.org/nonprofits/organizations/' + encodeURIComponent(String(+ein));
  return `<p class="ol"><a href="${url}">Tax returns on ProPublica</a></p>`;
}

function wirePanels(root) {
  for (const button of root.querySelectorAll('[data-part]')) {
    button.onclick = () => {
      state.panel = button.dataset.part;
      chartMotion.change('np', drawOrganization);
      root.querySelector(`[data-part="${state.panel}"]`)?.focus({ preventScroll: true });
    };
  }
}

export function drawOrganization() {
  const organization = state.organizations.find(({ id }) => id === state.selected);
  if (!organization) return;
  const root = byId('org');
  const filtered = state.purpose && organization.purposes.some(([name]) => name === state.purpose);
  root.dataset.subject = organization.id + (filtered ? state.purpose : '');
  const payNote =
    organization.note &&
    /executive|HELP payees/i.test(organization.note) &&
    organization.salaries?.length;
  const panels = {
    o: overview(organization, filtered, payNote),
    s: salaries(organization, payNote),
    m: agencyPayments(organization.agencies),
  };
  const tabs = [['o', 'Overview']];
  if (panels.s) tabs.push(['s', 'Salaries']);
  if (panels.m) tabs.push(['m', 'City agencies']);
  const active = panels[state.panel] ? state.panel : 'o';
  const controls = tabs.length > 1 ? segmentedButtons(tabs, active) : '';
  const ein = String(organization.ein || '').replace(/\D/g, '');
  root.innerHTML =
    `<h2 data-src="ny.nonprofits.org" data-ein="${ein}">${escapeHtml(organization.name)}</h2>` +
    `<div class="ot">${subtitle(organization)}${controls}</div>` +
    panels[active] +
    returnLink(organization);
  wirePanels(root);
}
