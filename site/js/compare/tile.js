// The selected city's figure, rank and comparison with the group.
import { sharedReason, cityNames, crimeWarning } from '../cities.js';
import { escapeHtml, formatNumber } from '../lib/format.js';
import { cityOptions } from '../lib/city-menu.js';
import { selectedCity } from './selection.js';
import { statistics, isRanked, rankText, tiedCities } from './statistics.js';
import { changeFor, baseYear, missingLabel, missingReason, listNames } from './values.js';

const MAX_TIE_NAMES = 3;
const direction = (difference) => (difference > 0 ? 'above' : 'below');

function difference(measure, value, reference) {
  if (measure.points) {
    const points = Math.round(value) - Math.round(reference);
    if (!points) return 'the same';
    const unit = Math.abs(points) === 1 ? ' point ' : ' points ';
    return Math.abs(points) + unit + direction(points);
  }
  if (!(reference > 0)) return '';
  const ratio = value / reference;
  const share = ratio - 1;
  if (Math.abs(share) < 0.005) return 'the same';
  if (share >= 9) return formatNumber(ratio) + ' times';
  if (share >= 1) return ratio.toFixed(1) + ' times';
  return Math.round(Math.abs(share) * 100) + '% ' + direction(share);
}

function comparisons(measure, value, ranked) {
  if (measure.test && !ranked && value != null) return '';
  const { highest, lowest, median } = statistics(measure);
  function row(label, id, reference) {
    const city = id ? ` <span>${escapeHtml(cityNames[id])}</span>` : '';
    const gap = ranked && id !== selectedCity ? difference(measure, value, reference) : '';
    return `<div><dt>${label}${city}</dt><dd>${measure.format(reference)}</dd><dd>${gap}</dd></div>`;
  }
  let rows = highest ? row('Highest', highest, measure.value(highest)) : '';
  if (measure.reference) rows += row(measure.reference[0], '', measure.reference[1]);
  if (!highest) return `<dl>${rows}No ranked cities</dl>`;
  return `<dl>${rows}${row('Median', '', median)}${row('Lowest', lowest, measure.value(lowest))}</dl>`;
}

function changeMarkup(topic, measure) {
  const change = changeFor(measure, selectedCity);
  if (!change) return '';
  if (change.text === '–') {
    if (topic.id === 'budget' || !change.why) return '';
    if (measure.crimeCounts) return `<span>– since ${baseYear(measure, change)}</span>`;
    return `<span title="${escapeHtml(change.why)}">– since 2019</span>`;
  }
  const style = change.tone ? ` class="t-${change.tone}"` : '';
  let unit = '';
  if (measure.change.points) {
    const points = parseInt(change.text.replace('−', '-'));
    unit = Math.abs(points) === 1 ? ' point' : ' points';
  }
  return `<span${style}>${change.text}${unit} since ${baseYear(measure, change)}</span>`;
}

function tiesMarkup(measure) {
  const ties = tiedCities(measure, selectedCity);
  if (!ties.length) return '';
  const label =
    ties.length > MAX_TIE_NAMES
      ? ties.length + ' cities'
      : escapeHtml(listNames(ties.map((id) => cityNames[id])));
  return `<span class="cx-tie">tied with ${label}</span>`;
}

function unrankedReason(measure) {
  return escapeHtml(
    sharedReason(selectedCity, measure.trend?.shared) ||
      measure.exclusionLabel ||
      measure.exclusion?.(selectedCity) ||
      'Not comparable.',
  );
}

function figure(topic, measure, value, ranked) {
  if (value == null) return `<b class="no">${missingLabel(measure, selectedCity)}</b>`;
  const label = ranked
    ? rankText(measure, selectedCity)
    : `Not ranked<span>${unrankedReason(measure)}</span>`;
  const key = `cx-n-${topic.id}-${measure.key}`;
  return `<b data-mn="${key}"${ranked ? '' : ' class="dim"'}>${measure.format(value)}</b>
    <p>${label}${changeMarkup(topic, measure)}${ranked ? tiesMarkup(measure) : ''}</p>`;
}

function cityPicker(topic) {
  const name = escapeHtml(cityNames[selectedCity]);
  return `<div class="cx-tt">
    <span class="cx-cs">
      <span aria-hidden="true">${name}</span>
      <select id="cx-me" aria-label="Selected city">${cityOptions(selectedCity)}</select></span>
    <a href="${topic.href(selectedCity)}" aria-label="${name} page">City page</a>
    </div>`;
}

export function tile(topic, measure) {
  const value = measure.value(selectedCity);
  const ranked = isRanked(measure, selectedCity);
  const year = value != null && measure.yearLabel?.(selectedCity);
  const heading =
    year && measure.useCityYear
      ? measure.heading.replace(/(?:, \d{4})?$/, ', ' + year)
      : measure.heading;
  let detail = '';
  if (value == null) detail = missingReason(topic.id, measure, selectedCity);
  else if (measure.area === 'schools') detail = changeFor(measure, selectedCity)?.why;
  else if (measure.crimeCounts)
    detail = [
      changeFor(measure, selectedCity)?.why,
      measure.previousOmission(selectedCity),
      crimeWarning(selectedCity),
    ]
      .filter(Boolean)
      .join(' ');
  // The topic's area and year don't describe a measure with an area of its own.
  const place =
    topic.place && !measure.ownArea
      ? `<p class="cx-pc">${escapeHtml(topic.place(selectedCity))}</p>`
      : '';
  return `<div class="card big cx-ti">
    ${cityPicker(topic)}
    <div><h1 data-src="${measure.source}">${escapeHtml(heading)}</h1>${place}
      <div class="cx-no${measure.tied ? ' ties' : ''}">${figure(topic, measure, value, ranked)}</div>
      ${detail ? `<p class="cx-pc">${escapeHtml(detail)}</p>` : ''}</div>
    ${comparisons(measure, value, ranked)}
    </div>`;
}
