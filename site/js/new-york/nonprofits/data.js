// New York nonprofit payments, tax returns and salary comparisons.
import { deflator } from '../stats.js';
import { formatAmountChange } from '../../lib/format.js';

export const YEARS = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
export const LAST_YEAR = YEARS.length - 1;
export const MIN_PAYMENT = 10;
export const DESKTOP_WIDTH = 1080;
const EMPTY_SERIES = YEARS.map(() => 0);

// The loaded returns and the controls retained across city switches.
export const state = {
  organizations: [],
  year: LAST_YEAR,
  base: 0,
  real: false,
  purpose: '',
  selected: '260076866',
  panel: 'o',
  page: 0,
};

export function readOrganization(record) {
  const {
    n: name,
    e: ein,
    p: purposes,
    a: agencies,
    w: aliases,
    pl: salaries,
    k: contractors,
    o: note,
    q: salary,
    qa: excluded,
    t: compensation,
    x: spending,
    m: expenses,
    d: yearEnd,
    s: staff,
    h: highEarners,
    na: assets,
    u: taxShare,
  } = record;
  const payments = YEARS.map((_, i) => purposes.reduce((sum, [, values]) => sum + values[i], 0));
  const search = [
    name,
    ...(aliases || []),
    ...purposes.map(([purpose]) => purpose),
    ...(salaries || []).map(([leader]) => leader),
    ...(contractors || []).flatMap(([name, service]) => [name, service]),
  ]
    .join(' ')
    .toLowerCase();
  return {
    name,
    ein,
    id: ein || name,
    purposes,
    agencies,
    aliases,
    salaries,
    contractors,
    note,
    salary,
    excluded,
    compensation,
    spending,
    expenses,
    yearEnd,
    staff,
    highEarners,
    assets,
    taxShare,
    payments,
    search,
  };
}

export const comparing = () => state.base >= 0 && state.base !== state.year;
export const value = (values, i) => (i < 0 ? 0 : values[i] * (state.real ? deflator[i] : 1));

export function series(organization) {
  if (!state.purpose) return organization.payments;
  return organization.purposes.find(([name]) => name === state.purpose)?.[1] || EMPTY_SERIES;
}

export const current = (organization) => value(series(organization), state.year);
export const baseline = (organization) => value(series(organization), state.base);
export const gain = (organization) => current(organization) - baseline(organization);

// Payments and salaries are in thousands of dollars.
export function dollars(thousands) {
  const amount = Math.abs(thousands);
  const prefix = thousands < 0 ? '−$' : '$';
  if (amount >= 999500) return prefix + (amount / 1e6).toFixed(1) + 'B';
  if (amount >= 99950) return prefix + Math.round(amount / 1e3) + 'M';
  if (amount >= 999.5) return prefix + (amount / 1e3).toFixed(1) + 'M';
  return prefix + Math.round(amount) + 'K';
}

export const difference = (amount) => (amount >= 0 ? '+' : '−') + dollars(Math.abs(amount));

export function changeLabel(amount, base) {
  if (base < MIN_PAYMENT) return amount >= MIN_PAYMENT ? 'new' : '';
  if (amount < MIN_PAYMENT) return 'ended';
  return formatAmountChange(amount, base);
}

export function cityFunded(organization) {
  return (
    organization.spending > 0 && organization.payments[LAST_YEAR] >= 0.1 * organization.spending
  );
}

export function affiliatePaid(organization) {
  return Boolean(organization.salaries?.find((salary) => !salary[3])?.[4]);
}

// The survey medians are placed at the midpoints of the two spending bands.
export function marketSalary(spending) {
  return spending > 0 ? 431.25 * (spending / 31623) ** 0.2574 : 0;
}

export function comparable(organization) {
  const { salary, excluded, spending, compensation, payments } = organization;
  return (
    salary > 0 &&
    !excluded &&
    spending > compensation &&
    !affiliatePaid(organization) &&
    payments[LAST_YEAR] <= 1.5 * spending
  );
}

export const aboveMarket = (organization) =>
  comparable(organization) && organization.salary > marketSalary(organization.spending);
