// Spending and revenue series for the budget flow and its detail panels.
import { loadJson } from '../../lib/data.js';
import { formatAmountChange } from '../../lib/format.js';

const {
  years,
  defl: priceIndex,
  nodes: agencies,
  areas,
  kinds,
  src: sources,
  nk: spending,
  ob: items,
  obn: itemNames,
} = await loadJson('budget');
export { years, priceIndex, agencies, areas, kinds, sources, spending, items };

// The selection persists when a different city is shown.
export const selection = {
  year: years.length - 1,
  base: 0,
  view: 'agency',
  real: false,
  subject: 'dss',
};

// Annual series keyed by agency, area, spending type and revenue source.
export const entries = {};
export const areaSpending = {};

const ITEM_LABELS = {
  '001': 'Full-time staff',
  '004': 'Uniformed staff',
  '005': 'Teachers & school staff',
  '022': 'Seasonal staff',
  '031': 'Part-time staff',
  '041': 'Assignment pay',
  '042': 'Longevity pay',
  '043': 'Shift pay',
  '045': 'Holiday pay',
  '047': 'Overtime',
  '048': 'Uniformed overtime',
  '051': 'Salary adjustments',
  '055': 'Set aside for labor deals',
  '062': 'Employee health insurance',
  '064': 'Uniform allowance',
  '065': 'Social Security',
  '066': 'Unemployment insurance',
  '067': 'Union welfare funds',
  '070': 'Pension contributions',
  '072': 'City employees’ pension fund',
  '075': 'Supplemental pensions',
  '077': 'Teachers’ pension fund, second reserve',
  '079': 'Teachers’ pension fund',
  '080': 'College staff retirement plan',
  '082': 'Police pension fund',
  '083': 'Fire pension fund',
  '084': 'School staff pension fund',
  '085': 'Workers’ compensation',
  '086': 'Workers’ compensation, other',
  '094': 'Extra pension accrual',
  100: 'General supplies',
  106: 'Vehicle fuel',
  107: 'Medical supplies',
  110: 'Food',
  300: 'Equipment',
  305: 'Vehicles',
  400: 'General services',
  402: 'Phones & data lines',
  414: 'Rent',
  423: 'Heat, light & power',
  465: 'Mandated county expenses',
  497: 'State building aid',
  499: 'Other expenses',
  504: 'Direct foster care',
  505: 'Adoption subsidies',
  509: 'Rent vouchers & other non-cash aid',
  514: 'Cash aid, families',
  516: 'Cash aid, home relief',
  518: 'Medicaid',
  600: 'General contracts',
  602: 'Telecom maintenance',
  608: 'Repairs & maintenance',
  613: 'Computer equipment & upkeep',
  616: 'Community consultants',
  617: 'Payments to financial counterparties',
  618: 'Financing costs',
  619: 'Security guards',
  620: 'Waste disposal',
  624: 'Cleaning',
  633: 'Transportation',
  640: 'Social services, general',
  642: 'Foster care agencies',
  643: 'Child welfare services',
  650: 'Family shelters & homeless services',
  651: 'AIDS services',
  652: 'Child care',
  653: 'Head Start',
  655: 'Mental health services',
  659: 'Shelters for single adults',
  660: 'Economic development',
  665: 'Legal Aid Society',
  667: 'Cultural groups',
  669: 'School buses',
  670: 'Contract & private schools',
  672: 'Charter schools',
  676: 'Building & infrastructure upkeep',
  678: 'Community service providers',
  681: 'Accounting & auditing',
  682: 'Legal services',
  684: 'Computer consultants',
  685: 'Contracted teaching & therapy',
  686: 'Other professional services',
  695: 'Youth programs',
  700: 'Fixed charges',
  701: 'Taxes & licenses',
  702: 'Staten Island Railway',
  703: 'Advance for CUNY senior colleges',
  713: 'Payroll tax for the MTA',
  714: 'Payments to public hospitals',
  715: 'Cultural institutions',
  716: 'Payments to libraries',
  719: 'Settlements & judgments',
  724: 'Job training wages',
  725: 'Job training benefits',
  732: 'Miscellaneous awards',
  736: 'Water & sewer use',
  737: 'Special education due process cases',
  740: 'Payments to property owners',
  741: 'Payments to contractors',
  758: 'Federal rent vouchers (Section 8)',
  760: 'Reduced fares for older riders',
  763: 'Station maintenance',
  767: 'Transit operating aid',
  770: 'Payments to public housing',
  776: 'Payments to the MTA',
  778: 'Private bus companies',
  782: 'Contingency reserve',
  810: 'Bond interest',
  830: 'Interest on notes',
  850: 'Bond principal',
  870: 'Other debt issuers',
  '000': 'Not yet itemized',
};
const AGENCY_LABELS = {
  dss650: 'Tenant & immigrant legal help, eviction prevention',
  doe670: 'Pre-K, 3-K & contract schools',
  doe685: 'Outside therapists, nurses & pre-K',
  doe737: 'Private special education cases',
  respya: 'Prior-year adjustment',
};

export function itemLabel(code, agency) {
  return (
    AGENCY_LABELS[agency + code] ||
    ITEM_LABELS[code] ||
    (itemNames[code] || 'Other').toLowerCase().replace(/^./, (letter) => letter.toUpperCase())
  );
}

function sum(series) {
  return years.map((_, i) => series.reduce((total, values) => total + values[i], 0));
}

for (const [id, name, area] of agencies) {
  const series = spending.filter(([agency]) => agency === id).map(([, , values]) => values);
  entries[id] = { name, area, type: 'agency', values: sum(series) };
}
for (const [area, name] of areas) {
  const series = agencies.filter((row) => row[2] === area).map(([id]) => entries[id].values);
  entries['a:' + area] = { name, area, type: 'area', values: sum(series) };
}
for (const [kind, name] of kinds) {
  const series = spending.filter((row) => row[1] === kind).map(([, , values]) => values);
  entries['k:' + kind] = { name, type: 'kind', values: sum(series) };
}
for (const [id, name, values] of sources) {
  entries['s:' + id] = { name, type: 'src', values };
}
entries.all = {
  name: 'Whole budget',
  type: 'all',
  values: sum(areas.map(([area]) => entries['a:' + area].values)),
};

for (const [agency, kind, values] of spending) {
  const key = entries[agency].area + '>' + kind;
  const previous = areaSpending[key];
  areaSpending[key] = previous ? sum([previous, values]) : values;
}

export const comparing = () => selection.base >= 0 && selection.base !== selection.year;
export const value = (values, i) => values[i] * (selection.real ? priceIndex[i] : 1);
export const current = (values) => value(values, selection.year);
export const baseline = (values) => (selection.base < 0 ? 0 : value(values, selection.base));
export const peak = (values) => Math.max(...years.map((_, i) => value(values, i)));
export const color = (entry) => (entry.area ? `var(--${entry.area})` : 'var(--ink)');

// Budget figures are in millions, with one decimal for every billion amount.
export function dollars(millions) {
  const amount = Math.abs(millions);
  const sign = millions < 0 ? '−' : '';
  if (amount >= 1000) return sign + '$' + (amount / 1000).toFixed(1) + 'B';
  return sign + '$' + Math.round(amount) + 'M';
}

export const difference = (amount) => (amount >= 0 ? '+' : '−') + dollars(Math.abs(amount));

export function changeLabel(amount, base) {
  if (base <= 0.5) return amount > 0.5 ? 'new' : '';
  return formatAmountChange(amount, base);
}
