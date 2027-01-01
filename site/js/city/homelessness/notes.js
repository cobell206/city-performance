// Sources and coverage of the counts and service figures.

import { dataset, homelessBaseline, latestFullCount, crossesCountBreak } from '../../cities.js';
import { formatNumber } from '../../lib/format.js';
import { FIRST_YEAR, OUTCOMES, counts, serviceData } from './data.js';

const hasValues = (series) => series?.some((value) => value != null);

function countNotes(id, note) {
  const rows = counts(id);
  const first = rows[0][0];
  const last = rows.at(-1)[0];
  const full = latestFullCount(id);
  const base = homelessBaseline(id);
  const earlier = rows.find(([year]) => year === full[0] - 1);
  const carried = dataset.homeless[id].carriedOutside || [];
  const lines = [];
  if (first === last) {
    lines.push(
      'Only the ' +
        first +
        ' count is available for this area. There is no earlier count to compare.',
    );
  } else {
    lines.push('Totals, shares and rankings use the last full count, in ' + full[0] + '.');
    if (earlier?.[2] === full[2])
      lines.push(
        'Both ' +
          earlier[0] +
          ' and ' +
          full[0] +
          ' recorded ' +
          formatNumber(full[2]) +
          ' people outside. Both counts are included.',
      );
    if (carried.length)
      lines.push(
        'Reports reused earlier outside counts in ' +
          carried.join(', ') +
          '. Those figures are left out.',
      );
    if (rows.some(([year, , outside]) => year === 2021 && outside == null))
      lines.push('The 2021 figures cover shelters only.');
    if (base && !crossesCountBreak(id, base[0], full[0]))
      lines.push('Changes use ' + base[0] + ' as the starting year.');
    else if (note.why) lines.push(note.why);
    lines.push('Dashed lines join counts across missing years.');
  }
  return lines.join(' ');
}

function bedNotes(beds, year) {
  const series = Object.values(beds || {});
  if (!series.some(hasValues)) return '';
  const index = 2013 - FIRST_YEAR;
  const gap =
    series.some((values) => values[index - 1] != null && values[index + 1] != null) &&
    series.every((values) => values[index] == null);
  const sameYear = beds.es?.[year - FIRST_YEAR] != null && beds.th?.[year - FIRST_YEAR] != null;
  return (
    '<li>Beds are year-round beds in January. ' +
    (gap ? 'No bed figures are available for 2013. Dashed lines join 2012 to 2014. ' : '') +
    'Emergency shelter includes safe havens. Permanent supportive housing includes other permanent housing.' +
    (sameYear ? ' The bed comparison uses the ' + year + ' count.' : '') +
    '</li>'
  );
}

export function notesCard(id, note) {
  const data = serviceData(id);
  const outcomes = OUTCOMES.some(({ key }) => hasValues(data?.[key]));
  const groups = Object.values(data?.groups || {}).some(hasValues);
  const opening = note.multiDay
    ? 'The count covers people in shelters and outside.'
    : 'Each number is a one-night count, usually in January.';
  return (
    `<div class="card s12 foot"><details><summary>Notes and sources</summary><ul class="notes">` +
    `<li>${opening}${note.count || ''} It misses some people and changes ` +
    `with the weather.</li>` +
    `<li>Methods and areas vary between cities. The area counted is often a whole county, and ` +
    `people per 10,000 uses that area’s population in 2025, so compare cities with care.</li>` +
    `<li>${countNotes(id, note)}</li>` +
    `${note.text ? `<li>${note.text}</li>` : ''}` +
    (outcomes
      ? `<li>Housing exits count people who moved to permanent housing. Returns count people who became homeless again within two years. Median days is the middle stay. First time means no homelessness in the previous two years.</li>
    <li>Only people in shelter records are included. The faint line shows the median of the other areas. Green means improvement and red means a worse result. Changes under one percentage point are grey. For days and people the threshold is 3%.</li>
    <li>If HUD’s reports differ by more than 9% on average days, median days are left out for that year. The same check on six-month returns applies to two-year returns.</li>`
      : '') +
    (groups
      ? `<li>Groups overlap. Long-term homelessness means a disability and a year or more without a home. Young people alone are under 25 and without a parent or guardian. A dot marks a count with no adjacent years.</li>`
      : '') +
    bedNotes(data?.beds, latestFullCount(id)[0]) +
    (hasValues(data?.award)
      ? `<li>Federal funding is the yearly Continuum of Care award from HUD, adjusted for inflation using the consumer price index. It covers only part of spending.</li>`
      : '') +
    `<li>Lines mark when a mayor took office, not cause. Much of this is decided by counties, ` +
    `school districts and states. Interim terms under three months are left out.</li>` +
    `<li>Sources: HUD Continuum of Care <a ` +
    `href="https://www.hudexchange.info/programs/coc/coc-homeless-populations-and-subpopulations-reports/">` +
    `homeless populations and subpopulations reports</a>` +
    (outcomes
      ? ', <a href="https://www.hudexchange.info/programs/coc/system-performance-measures/">System Performance Measures</a>'
      : '') +
    ' and Housing Inventory Count.</li>' +
    `</ul></details></div>`
  );
}
