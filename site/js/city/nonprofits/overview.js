// Government funding totals, purpose filters and sources.
import { escapeHtml } from '../../lib/format.js';
import { formatThousands, plural, paymentNote, yearEnd } from './records.js';

function notes(id, records, hasPayments) {
  const payment = paymentNote(id);
  const latest =
    records
      .map((org) => org.endDate)
      .filter(Boolean)
      .sort()
      .at(-1) || '';
  const partial = payment.partialNote ? ' ' + payment.partialNote : '';
  const period = payment.period || 'its latest year';
  const source = payment.source || 'its payment records';
  return [
    'This page counts federal, state, county and city money together. New York’s page counts ' +
      'city payments only, so the figures are not comparable.',
    `The list includes local and regional groups with at least $1 million in government money ` +
      `on their newest federal tax return ending in 2023 or later. The latest ends ${yearEnd(latest)}. ` +
      'Groups appear where they file or mainly serve. Hospitals, universities, research institutes, grant makers and mainly national groups are excluded.',
    'A school network moves to another listed city only if most pupils attend there, or most campuses are there when enrollment is unknown. Otherwise the filing city must have a campus or head office and the network must have a campus in a listed city.',
    'The amount covers the whole network.',
    'The total can count the same money twice when a group managing services pays a provider on this list.',
    'Government money is grants from any government plus public fees the return labels as such, ' +
      'such as Medicaid. For charter schools it includes the money the state or district pays per ' +
      'student, however the return labels it. It can miss government contracts reported as ' +
      'program income, so the true figure can be higher. The share is that money as a part of the ' +
      'group’s revenue.',
    'Top pay is the highest total pay on the return, including benefits and one-time payouts. ' +
      'People who had already left are not counted, even when they were paid more. Where a ' +
      'related group pays the leader, the same person can appear on several returns.',
    'The private-company line fits a curve through 2025 median salary and bonus for private ' +
      'technology CEOs, $431,250 at $10 million to $99.9 million in revenue and $780,000 at $100 ' +
      'million to $999.9 million, from a <a ' +
      'href="https://chiefexecutive.net/ceo-pay-by-industry-whos-earning-the-most-and-how-it-matters/">survey of 1,551 US companies</a>. Technology pays more than most fields: the same survey’s medians for education, government and nonprofit CEOs are $283,000 and $462,000. The fainter parts of the line are outside the surveyed sizes and less certain.',
    'The red mark compares salary and bonus, not the total pay shown in the table, with the ' +
      'line. Where a return doesn’t separate them, it uses total taxable pay. Groups are placed ' +
      'by yearly spending. The chart leaves out groups where a related group pays the salary, or ' +
      'where the return is too small for the salary or the government money, because there is ' +
      'nothing fair to compare. Dot size is government money.',
    'Contractors can add up to more than Outside services. Groups may record a contract under ' +
      'Buildings or Everything else, and returns list contractors by calendar year.',
    'Not every dollar is spent in the city: some groups also serve the region, state or country.',
    payment.text,
    hasPayments
      ? `Paid by the city is what the city itself paid the group in ${period}, ` +
        `from the city’s own payment records: ${source}.${partial} A dash means no payment was matched for that year.`
      : '',
    'Find IRS Form 990 returns by name or tax number on <a href="https://projects.propublica.org/nonprofits/">ProPublica’s Nonprofit Explorer</a>.',
  ].filter(Boolean);
}

export function foot(id, records, hasPayments) {
  const items = notes(id, records, hasPayments)
    .map((note) => `<li>${note}</li>`)
    .join('');
  return `<div class="card s12 foot"><details><summary>Notes and sources</summary>
 <ul class="notes">${items}</ul></details></div>`;
}

export function summary(records) {
  const funding = records.reduce((total, org) => total + org.funding, 0);
  const revenue = records.reduce((total, org) => total + (org.revenue || 0), 0);
  const employees = records.reduce((total, org) => total + (org.employees || 0), 0);
  const share = revenue
    ? `<div><strong>${Math.round((funding / revenue) * 100)}%</strong><span>of their revenue</span></div>`
    : '';
  return `<div class="card big s5 cn-t">
 <div><h1 data-src="nonprofits.total">Government money to nonprofits</h1>
 <b>${formatThousands(funding)}</b><p class="cn-tn">Federal, state, county and city together</p></div>
 <div class="trio cn-tr">
 <div><strong>${records.length.toLocaleString('en-US')}</strong><span>${plural(records.length, 'organization')}</span></div>
 ${share}
 <div><strong>${employees.toLocaleString('en-US')}</strong><span>${plural(employees, 'employee')}</span></div>
 </div></div>`;
}

function totalsByPurpose(records) {
  const totals = {};
  for (const org of records) {
    const purpose = org.purpose || 'Other';
    totals[purpose] ??= { funding: 0, count: 0 };
    totals[purpose].funding += org.funding;
    totals[purpose].count++;
  }
  return Object.entries(totals).sort(
    ([first, firstTotal], [second, secondTotal]) =>
      (first === 'Other') - (second === 'Other') || secondTotal.funding - firstTotal.funding,
  );
}

export function purposes(records, selected) {
  const totals = totalsByPurpose(records);
  const maximum = Math.max(...totals.map(([, total]) => total.funding));
  return totals
    .map(([purpose, { funding, count }]) => {
      const width = ((funding / maximum) * 100).toFixed(1);
      return `<button data-p="${escapeHtml(purpose)}" aria-pressed="${purpose === selected}">
  <span>${escapeHtml(purpose)}</span>
  <div class="sb"><i style="width:${width}%"></i></div>
  <span><b>${formatThousands(funding)}</b> ${count}</span></button>`;
    })
    .join('');
}

export function purposeCard(records, purpose) {
  return `<div class="card s7 cn-p"><div class="hd2" style="min-height:44px">
 <h2 data-src="nonprofits.purpose">By purpose</h2>
 <button class="btn" id="cn-clear"${purpose ? '' : ' hidden'}>Clear filter</button></div>
 <div id="cn-pur" class="${purpose ? 'f' : ''}" role="group" aria-label="Filter by purpose">
 ${purposes(records, purpose)}</div></div>`;
}
