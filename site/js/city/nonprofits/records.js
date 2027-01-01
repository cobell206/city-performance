// Tax return fields and pay comparisons shared by the list, details and scatter chart.
import { cityNote } from '../../cities.js';
import { byId } from '../../lib/dom.js';
import { currentPage, redraw } from '../../router.js';

// Each city's download progress, error or searchable records.
export const cache = new Map();
const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const ACRONYMS = new Set(
  'cfo cfoo coo ceo cio cto cmo cdo cso cco cgo cfao cmdo ccs ccas hr vp evp svp srvp avp gm md rn obgyn ww bhn bhs mhs jfcs sba'.split(
    ' ',
  ),
);
const FULL_TITLES = [
  [/^Executive Di$/i, 'Executive Director'],
  [/^Chief Exec O$/i, 'Chief Executive Officer'],
  [/^Chief Admin$/i, 'Chief Administrative Officer'],
  [/^Chief Prog O$/i, 'Chief Program Officer'],
  [/^Med Dir$/i, 'Medical Director'],
];

// The private technology CEO survey reports pay and spending in thousands of dollars.
const CEO_PAY = 431.25;
const CEO_SPENDING = 31623;
const CEO_EXPONENT = 0.2574;
const MAX_FUNDING_RATIO = 1.5;
const BILLION_THRESHOLD = 999500;
const WHOLE_MILLION_THRESHOLD = 99950;
const MILLION_THRESHOLD = 999.5;

export function formatThousands(amount) {
  const absolute = Math.abs(amount);
  const sign = amount < 0 ? '−' : '';
  if (absolute >= BILLION_THRESHOLD) return sign + '$' + (absolute / 1e6).toFixed(1) + 'B';
  if (absolute >= WHOLE_MILLION_THRESHOLD) return sign + '$' + Math.round(absolute / 1e3) + 'M';
  if (absolute >= MILLION_THRESHOLD) return sign + '$' + (absolute / 1e3).toFixed(1) + 'M';
  const rounded = Math.round(absolute);
  return sign + '$' + (rounded ? rounded + 'K' : '0');
}

export function yearEnd(date) {
  if (!date) return '';
  const month = MONTHS[+date.slice(5) - 1];
  return `${month.slice(0, 3)} ${date.slice(0, 4)}`;
}
export const plural = (count, word) => (count === 1 ? word : word + 's');
export const shareLabel = (share) => (share > 100 ? 'Over 100%' : share + '%');

export function jobTitle(title) {
  const text = String(title || '')
    .replace(/\s*&\s*$/, '')
    .replace(/,(?=\S)/g, ', ')
    .trim();
  for (const [pattern, full] of FULL_TITLES) {
    if (pattern.test(text)) return full;
  }
  return text.replace(/[A-Za-z]+/g, (word) =>
    ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word,
  );
}

export function marketSalary(spending) {
  return spending > 0 ? CEO_PAY * (spending / CEO_SPENDING) ** CEO_EXPONENT : 0;
}

export function marketSpending(salary) {
  return CEO_SPENDING * (salary / CEO_PAY) ** (1 / CEO_EXPONENT);
}

export function topPerson(org) {
  if (!org.topPay) return null;
  return org.leaders.find((person) => !person.former && person.pay === org.topPay);
}

export function paidByRelatedGroup(org) {
  const person = topPerson(org);
  return person ? Boolean(person.related) : Boolean(org.affiliate);
}

export function paymentTag(person) {
  if (person?.related > 1) return 'Partly paid by a related group';
  return person?.related ? 'Paid by a related group' : '';
}

export function leaderTitle(org) {
  if (paidByRelatedGroup(org)) return paymentTag(topPerson(org)) || 'Paid by a related group';
  if (!org.topPay) return '';
  return jobTitle(topPerson(org)?.title.replace(/\s*\([^)]*\)?/g, '') || '');
}

export function comparable(org) {
  return (
    org.salary > 0 &&
    org.spending > org.topPay &&
    !paidByRelatedGroup(org) &&
    org.funding <= MAX_FUNDING_RATIO * org.spending
  );
}
export const aboveMarket = (org) => comparable(org) && org.salary > marketSalary(org.spending);
export const matchesPurpose = (org, purpose) => !purpose || org.purpose === purpose;
export const paymentNote = (id) => cityNote(id, 'nonprofits');

export function paymentYear(id, records) {
  return (
    paymentNote(id).year ||
    Math.max(0, ...records.flatMap((org) => Object.keys(org.payments || {}).map(Number)))
  );
}
export const cityPayment = (org, year) => org.payments?.[year] || 0;

function organization(record) {
  const leaders = (record.pl || []).map(([name, title, pay, former, related]) => ({
    name,
    title,
    pay,
    former,
    related,
  }));
  const contractors = (record.k || []).map(([name, service, amount]) => ({
    name,
    service,
    amount,
  }));
  const searchText = [
    record.n,
    record.p,
    ...leaders.map((person) => person.name),
    ...contractors.flatMap((contractor) => [contractor.name, contractor.service]),
  ]
    .join(' ')
    .toLowerCase();
  return {
    key: record.e || record.n,
    name: record.n,
    ein: record.e,
    purpose: record.p,
    schoolLabel: record.multiCity ? 'Schools in several cities' : '',
    funding: record.c,
    share: record.u,
    revenue: record.r,
    spending: record.x,
    expenses: record.m,
    surplus: record.sur,
    employees: record.s,
    endDate: record.d,
    payments: record.cy,
    salary: record.q,
    topPay: record.t,
    affiliate: record.aff,
    payNote: record.nt,
    leaders,
    contractors,
    searchText,
  };
}

function active(id) {
  const page = currentPage();
  return page?.topic === 'nonprofits' && page.id === id;
}

async function readRecords(id, state) {
  const response = await fetch('data/nonprofits/' + encodeURIComponent(id) + '.json');
  if (!response.ok) throw new Error('Nonprofits request failed');
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    bytes += value.length;
    state.progress = `Loading, ${Math.round(bytes / 1024)} KB…`;
    const label = active(id) && byId('cn-l');
    if (label) label.textContent = state.progress;
  }
  const records = JSON.parse(await new Blob(chunks).text());
  return records.map(organization);
}

export async function load(id) {
  if (cache.has(id)) return;
  const state = {};
  cache.set(id, state);
  try {
    state.records = await readRecords(id, state);
  } catch {
    state.failed = true;
  }
  if (active(id)) redraw();
}
