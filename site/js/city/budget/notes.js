// Sources and caveats for the budget page.
import { cityNote, dataset } from '../../cities.js';

const CENSUS = 'https://www.census.gov/programs-surveys/gov-finances.html';
const NOTES = [
  'Our calculation from the <a href="' +
    CENSUS +
    '">U.S. Census Bureau’s individual unit files</a>, with its Historical Finance Database ' +
    'for 2006 to 2011. Each figure is the city government plus its residents’ share of the county, ' +
    'school, college and special districts that serve them, shares by where people live. It counts ' +
    'direct spending, so nothing is counted twice, and leaves out power, water, transit and ' +
    'pensions. Dollars are 2024 dollars per resident, using Census population estimates and the ' +
    'consumer price index. Total dollars are the per-resident figure times the city’s population.',
  cityNote('_', 'budget').text || 'Cities differ in what they run themselves.',
  'Revenue and spending are not one balanced budget. Capital projects are paid for with ' +
    'borrowing, which is not counted as revenue. Debt is what the city and its districts owe at the ' +
    'end of the year.',
  'Where a figure is counted a new way from one year to the next, or the Census file is known ' +
    'to be wrong or incomplete in a year, the change shows – and the figure is left out of Biggest ' +
    'changes. Hover the – to see why.',
  'Vertical lines mark when a mayor took office, not cause. Much of this is decided by ' +
    'counties, school districts and states. Interim terms under three months are left out.',
  'Rank compares cities with comparable figures, 1st being the highest. In the comparison, ' +
    'each row has its own scale, from zero to the highest city.',
];

function breakNote(id) {
  const breaks = Object.entries(dataset.breaks?.[id] || {});
  if (!breaks.length) return '';
  const names = Object.fromEntries([
    ['total', 'The total'],
    ...dataset.items,
    ...dataset.revs.map(([key, name]) => ['rev:' + key, name + ' revenue']),
    ['rev:total', 'Total revenue'],
  ]);
  const list = breaks.map(([key, year]) => `${names[key] || key} from ${year}`);
  return 'Counted a new way: ' + list.join(', ') + '. Changes across those years show –.';
}

export function notesCard(id) {
  const notes = [
    ...NOTES.slice(0, 3),
    cityNote(id, 'budget').text,
    breakNote(id),
    dataset.doubt?.[id]?.note,
    dataset.noRank?.[id]?.note,
    ...NOTES.slice(3),
  ].filter(Boolean);
  return `<div class="card s12 foot">
 <details><summary>Notes and sources</summary>
 <ul class="notes">${notes.map((note) => `<li>${note}</li>`).join('')}</ul>
 </details></div>`;
}
