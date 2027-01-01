// Selected organization's finances, contractors and salaries.
import { escapeHtml } from '../../lib/format.js';
import { segmentedButtons } from '../../lib/ui.js';
import {
  formatThousands,
  jobTitle,
  paymentNote,
  paymentTag,
  plural,
  shareLabel,
  topPerson,
  yearEnd,
} from './records.js';

const EXPENSES = [
  ['Executives', 'soc'],
  ['Other staff', 'edu'],
  ['Buildings', 'saf'],
  ['Outside services', 'ben'],
  ['Everything else', 'gov'],
];
const COMBINED_EXPENSES = [['All staff', 'edu'], ...EXPENSES.slice(2)];
const PIE_RADIUS = 42;
const PIE_THICKNESS = 30;
const PIE_CENTER = 60;
const PIE_SIZE = 2 * PIE_CENTER;
const CIRCUMFERENCE = 2 * Math.PI * PIE_RADIUS;
const PAYMENT_HEIGHT = 68;
const MAX_LEADERS = 5;

function facts(org) {
  const items = [];
  if (org.spending) {
    items.push(`<div><b>${formatThousands(org.revenue)}</b><span>Revenue</span></div>`);
    if (!org.expenses)
      items.push(`<div><b>${formatThousands(org.spending)}</b><span>Spent</span></div>`);
    const label = org.surplus < 0 ? 'Deficit' : 'Surplus';
    items.push(`<div><b>${formatThousands(Math.abs(org.surplus))}</b><span>${label}</span></div>`);
  }
  if (org.employees)
    items.push(
      `<div><b>${org.employees.toLocaleString('en-US')}</b><span>${plural(org.employees, 'Employee')}</span></div>`,
    );
  if (org.share != null)
    items.push(
      `<div class="ph"><b>${shareLabel(org.share)}</b><span>Of revenue from government</span></div>`,
    );
  return `<div class="facts cn-f">${items.join('')}</div>`;
}

function millions(amount) {
  const value = amount / 1e3;
  if (value >= 9.95) return Math.round(value);
  if (value > 0 && value < 0.05) return '<0.1';
  return value ? value.toFixed(1) : 0;
}

function payments(org, id) {
  if (!org.payments) return '';
  const years = Object.keys(org.payments)
    .map(Number)
    .sort((first, second) => first - second);
  const maximum = Math.max(1, ...years.map((year) => org.payments[year] || 0));
  const partial = paymentNote(id).partial;
  const note =
    partial && years.includes(partial)
      ? `<span>’${String(partial).slice(2)} is part of a year</span>`
      : '';
  const bars = years
    .map((year, i) => {
      const amount = org.payments[year] || 0;
      const height = (Math.max(0, amount) / maximum) * PAYMENT_HEIGHT;
      const style = (i === years.length - 1 ? 'on' : '') + (year === partial ? ' cn-part' : '');
      return `<div class="${style}"><b>${millions(amount)}</b><i style="height:${height}px"></i>’${String(year).slice(2)}</div>`;
    })
    .join('');
  return `<h3 data-src="nonprofits.paid">Paid by the city, $ millions${note}</h3>
 <div class="tr" style="grid-template-columns:repeat(${years.length},minmax(0,1fr))">${bars}</div>`;
}

function percentage(amount, total) {
  const percent = (amount / total) * 100;
  if (percent > 0 && percent < 0.95) return percent.toFixed(1).replace('0.0', '<0.1') + '%';
  return Math.round(percent) + '%';
}

function expenseArcs(amounts, categories, total) {
  let offset = 0;
  return amounts
    .map((amount, i) => {
      if (!amount) return '';
      const length = (amount / total) * CIRCUMFERENCE;
      const dash = Math.max(0.8, length - (length > 4 ? 1.2 : 0)).toFixed(2);
      const arc = `<circle cx="${PIE_CENTER}" cy="${PIE_CENTER}" r="${PIE_RADIUS}" fill="none" stroke="var(--${categories[i][1]})"
  stroke-width="${PIE_THICKNESS}" stroke-dasharray="${dash} ${CIRCUMFERENCE.toFixed(2)}"
  stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${PIE_CENTER} ${PIE_CENTER})"/>`;
      offset += length;
      return arc;
    })
    .join('');
}

function expenses(org) {
  if (!org.expenses || !org.spending) return '';
  const combined = org.expenses[0] === null;
  const categories = combined ? COMBINED_EXPENSES : EXPENSES;
  const amounts = combined ? org.expenses.slice(1) : org.expenses;
  const total = amounts.reduce((sum, value) => sum + value, 0);
  if (!total) return '';
  const label = categories
    .map(([name], i) => name + ' ' + percentage(amounts[i], total))
    .join(', ');
  const legend = categories
    .map(
      ([name, color], i) => `<p><i style="background:var(--${color})"></i>
 <span>${name}</span><b>${percentage(amounts[i], total)}</b>
 <span>${amounts[i] ? formatThousands(amounts[i]) : '$0'}</span></p>`,
    )
    .join('');
  return `<h3 data-src="nonprofits.org">Where the money goes<span>${formatThousands(org.spending)}, year to ${yearEnd(org.endDate)}</span></h3>
 <div class="pie"><svg viewBox="0 0 ${PIE_SIZE} ${PIE_SIZE}" role="img" aria-label="${label}">
 ${expenseArcs(amounts, categories, total)}</svg><div>${legend}</div></div>`;
}

function contractors(org) {
  if (!org.contractors.length) return '';
  const rows = org.contractors
    .map(
      ({ name, service, amount }) =>
        `<div class="kr" title="${escapeHtml(name)}, ${escapeHtml(service)}">
 <span>${escapeHtml(name)} <small>${escapeHtml(service)}</small></span>
 <b>${formatThousands(amount)}</b></div>`,
    )
    .join('');
  return `<h3 data-src="nonprofits.org">Largest contractors</h3>${rows}`;
}

function salaryRow(person, sharedTag) {
  const name = person.name ? escapeHtml(person.name) + '<br>' : '';
  const title = escapeHtml(jobTitle(person.title)) + (person.former ? ', former' : '');
  const related =
    person.related && !sharedTag
      ? `<br><small><b class="af">${paymentTag(person)}</b></small>`
      : '';
  return `<div class="row"><span>${name}<small style="color:var(--mute)">${title}</small>${related}</span>
 <span><b>${formatThousands(person.pay)}</b></span></div>`;
}

function salaryNote(org) {
  if (!org.payNote) return '';
  const listed = /^Highest-paid person listed .*?\$(\d+)K\)/.exec(org.payNote);
  if (listed && +listed[1] <= org.topPay) return '';
  if (topPerson(org)?.related > 1 && /related group|affiliate/i.test(org.payNote)) return '';
  return `<p class="say">${escapeHtml(org.payNote)}</p>`;
}

function salaries(org) {
  const note = salaryNote(org);
  if (!org.leaders.length) return note;
  const first = org.leaders[0];
  const sharedTag = org.leaders.every(
    (person) => person.related && person.related === first.related,
  );
  const tag = sharedTag ? `<span><b class="af">${paymentTag(first)}</b></span>` : '';
  const rows = org.leaders
    .slice(0, MAX_LEADERS)
    .map((person) => salaryRow(person, sharedTag))
    .join('');
  return `<h3 data-src="nonprofits.org">Highest paid${tag}</h3>${rows}${note}`;
}

export function details({ records, selected, section, id }) {
  const org = records.find((org) => org.key === selected);
  if (!org) return '';
  const salariesHtml = salaries(org);
  const current = salariesHtml ? section : 'o';
  const tabs = salariesHtml
    ? segmentedButtons(
        [
          ['o', 'Overview'],
          ['s', 'Salaries'],
        ],
        current,
      )
    : '';
  const body =
    current === 's'
      ? salariesHtml
      : facts(org) + payments(org, id) + expenses(org) + contractors(org);
  const ein = String(org.ein || '').replace(/\D/g, '');
  const link = encodeURIComponent(String(+org.ein));
  return `<h2 data-src="nonprofits.org" data-ein="${ein}">${escapeHtml(org.name)}</h2>
 ${org.schoolLabel ? `<small style="color:var(--mute)">${escapeHtml(org.schoolLabel)}</small>` : ''}
 <div class="ot">${tabs}</div>${body}
 <p class="ol"><a href="https://projects.propublica.org/nonprofits/organizations/${link}">Tax returns on ProPublica</a></p>`;
}
