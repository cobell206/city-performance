// Sources and coverage of the counts and service figures.

export function notesCard(rows, note) {
  const missing2013 = rows.some((row) => row[0] === 2013) ? '' : ', nor were the 2013 ones';
  const missing2016 = rows.some((row) => row[0] === 2016)
    ? ''
    : 'The federal reports for 2016 were not available' + missing2013 + '.';
  const opening = note.multiDay
    ? 'The count covers people in shelters and outside.'
    : 'Each number is a one-night count, usually in January.';
  return (
    `<div class="card s12 foot"><details><summary>Notes and sources</summary><ul class="notes">` +
    `<li>${opening}${note.count || ''} It misses some people and changes ` +
    `with the weather.</li>` +
    `<li>Methods and areas vary between cities. The area counted is often a whole county, and ` +
    `people per 10,000 uses that area’s population in 2025, so compare cities with care.</li>` +
    `<li>${missing2016} Years where the outside count was skipped or repeated from the year before ` +
    `are left out, including 2021 everywhere. A dashed line joins the counts on either side.</li>` +
    `<li>Totals, shares and rankings use the latest year with an outside count. A change is ` +
    `measured against 2019, or the nearest earlier year with one, and the year is named when it ` +
    `differs.</li>` +
    `${note.text ? `<li>${note.text}</li>` : ''}` +
    `<li>Leaving homelessness: left for permanent housing is the share of people leaving shelter, ` +
    `transitional housing or rapid rehousing who went to permanent housing. Returned is the share ` +
    `of people who left for permanent housing and were homeless again within two years. Median days ` +
    `is the middle stay in shelter or transitional housing. First time is people who had not been ` +
    `homeless in the previous two years. The faint line is the median of the other areas. Green is ` +
    `an improvement, red is worse. The two percentages change in points, grey under 1 point; days ` +
    `and people change in percent, grey under 3%.</li>` +
    `<li>Only people counted in the shelter system’s records are in these figures, so they miss ` +
    `people who never use it, and recording varies between areas. A year is left out when HUD’s two ` +
    `published versions differ by more than 9% on average days or six-month returns, and that test ` +
    `also removes the median days and the two-year return figure for that year.</li>` +
    `<li>Groups overlap, so shares do not add up. Long-term homeless means chronically homeless: a ` +
    `disability and a year or more without a home. Young people alone are under 25 and not with a ` +
    `parent or guardian. Group counts are the January count, with 2021 left out; a dashed line ` +
    `joins counts across missing years and a dot marks a count with none on either side, and a ` +
    `change is measured against 2019 or the nearest earlier year with a count.</li>` +
    `<li>Beds are year-round beds in January; none were published for 2013, so a dashed line joins ` +
    `2012 to 2014. Emergency shelter includes safe havens; permanent supportive includes other ` +
    `permanent housing. The bed comparison uses the same year as the latest full count.</li>` +
    `<li>Federal funding is the yearly Continuum of Care award from HUD, after inflation using the ` +
    `consumer price index. It is only one part of what is spent.</li>` +
    `<li>Lines mark when a mayor took office, not cause. Much of this is decided by counties, ` +
    `school districts and states. Interim terms under three months are left out.</li>` +
    `<li>Sources: HUD Continuum of Care <a ` +
    `href="https://www.hudexchange.info/programs/coc/coc-homeless-populations-and-subpopulations-reports/">` +
    `homeless populations and subpopulations reports</a>, ` +
    `<a href="https://www.hudexchange.info/programs/coc/system-performance-measures/">` +
    `System Performance Measures</a> and Housing Inventory Count.</li>` +
    `</ul></details></div>`
  );
}
