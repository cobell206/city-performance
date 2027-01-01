// Sources and caveats for prices, pay and staffing.
import { cityNote, dataset } from '../../cities.js';
import { price } from './prices.js';

export function notes(id) {
  const note = cityNote(id, 'costs');
  return [
    'School figures are current spending per student in ' +
      (note.district && dataset.schools[id]?.district
        ? dataset.schools[id].district
        : 'the city’s largest school district') +
      '.' +
      (note.school || '') +
      ' Source: <a href="https://www.census.gov/programs-surveys/school-finances.html">Census ' +
      'Bureau, Annual Survey of School System Finances</a>.',
    'Transit figures are operating cost divided by trips or hours for the city’s main transit ' +
      'agency, from the <a href="https://www.transit.dot.gov/ntd">Federal Transit Administration, ' +
      'National Transit Database</a>.' +
      (price('bus').v[id]?.some(Number.isFinite)
        ? ' Trips fell in 2020, which raised the cost per trip.'
        : '') +
      (note.transit || ''),
    'Average pay is March pay times 12 for full-time workers. It includes overtime and back ' +
      'pay, so a new contract can lift one year, and it leaves out benefits.' +
      (note.pay || '') +
      ' Source: <a href="https://www.census.gov/programs-surveys/apes.html">Census Bureau, Annual ' +
      'Survey of Public Employment &amp; Payroll</a>. Some years are Census estimates.',
    !dataset.staff[id]?.length && note.workers
      ? note.workers
      : (note.workers ||
          'A missing row in City workers means another government runs that service. ') +
        'Changes are left blank when 2017 is missing or the count moved more than 60%, which is ' +
        'usually a change in how workers are classified, not a real change.',
    'Shared school districts and transit agencies count once. Figures more than three years behind the latest year for that measure have no rank.',
    'Prices are in dollars of each year. Change is red when a price rose more than national ' +
      'inflation by 3 points or more, green when it rose that much less. The dashed line is the ' +
      'price if it had matched inflation, from the Bureau of Labor Statistics national consumer ' +
      'price index. Thin vertical lines mark when a mayor took office, not what caused a change: ' +
      'much of this is decided by counties, school districts and states. School years run from ' +
      'fall to spring, so their lines sit half a year earlier than on other charts. Interim terms ' +
      'under three months are left out. A card whose data starts after the From year starts at ' +
      'its first year, and one that ends before the To year ends at its last. A gap in the solid ' +
      'line marks a missing price.',
    note.text,
  ].filter(Boolean);
}
