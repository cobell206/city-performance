// Yearly jail counts, rates and comparisons for a city and its peers.
import { STEPS_WITH_HALVES } from '../lib/axes.js';
import { barHeight } from '../lib/layout.js';
import {
  areaId,
  areaPeers,
  areaValue,
  cityNames,
  cityNote,
  countCities,
  dataset,
  jailChangeReason,
  nearbyCities,
  rankOf,
} from '../cities.js';
import { escapeHtml, formatChange, formatNumber, ordinal } from '../lib/format.js';
import { byId } from '../lib/dom.js';
import { mayorForYear, mayorLabels, mayorMarkers, drawMayorNames } from './jail/mayors.js';
import {
  FIRST_YEAR,
  LAST_YEAR,
  YEAR_COUNT,
  jailOf,
  latestYear,
  latestIndex,
  baseYear,
  baseIndex,
  isRecent,
  populationChange,
  recentChange,
} from '../jail.js';
import { drawStrip, tallStrip } from '../lib/strips.js';
import { chartMotion, hover } from '../lib/ui.js';
import { currentPage, views } from '../router.js';

const DESKTOP_WIDTH = 1080;
const RATE_LEFT_BREAKPOINT = 420;
const RATE_RIGHT_BREAKPOINT = 480;
const MAYOR_LABEL_WIDTH = 200;
const RATE_BOTTOM_MARGIN = 26;
const MAYOR_ROW_HEIGHT = 17;
const WIDE_CHART = 520;
const cities = dataset.order.map(([id]) => id).filter((id) => dataset.jail?.[id]);
const sources = dataset.jailSrc || [];

// The rate chart determines when the other charts need a new layout.
let lastWidth = 0;
let lastCity = '';

const recentRate = (id) => (isRecent(id) ? jailOf(id).rate[latestIndex(id)] : null);
const publisher = (id, k) => sources[jailOf(id).src[k]]?.[1] || '';
const peers = (id) => areaPeers(cities, id, 'jail');
const notes = (id) => [
  cityNote(id, 'jail').city
    ? 'Rates use the city’s population from Census Bureau estimates for July 1.'
    : 'Jails serve the county, so every figure covers the whole county (New York: the five boroughs), not only the city. Rates use all residents of the county, from Census Bureau estimates for July 1.',
  'A count is the average number of people held each night over a year. A count on one day is ' +
    'shown on its own as a hollow dot and is never joined to the line.',
  'Federal figures come from the Justice Department: the Bureau of Justice Statistics to ' +
    '2010, then the inmate days that counties report when they apply for its State Criminal ' +
    'Alien Assistance Program, which count everyone held, whatever their citizenship.',
  'Federal years run July to June and are named for the year they end in; local ones are ' +
    'mostly January to December. All figures are self-reported.',
  'Lines mark when a mayor took office, not cause; most jails are run by a county.',
];

function foot(id) {
  const items = [...notes(id), cityNote(id, 'jail').text].filter(Boolean);
  return `<div class="card s12 foot"><details>
 <summary>Notes and sources</summary>
 <ul class="notes">${items.map((note) => `<li>${note}</li>`).join('')}</ul>
 </details></div>`;
}
function gridStep(maximum) {
  const power = 10 ** Math.floor(Math.log10(maximum / 4));
  for (const factor of STEPS_WITH_HALVES) {
    if (maximum / (factor * power) <= 5) return factor * power;
  }
  return maximum / 4;
}

const comparisons = [
  {
    label: (id) => 'Rate per 100,000, ' + latestYear(id),
    value: recentRate,
    format: formatNumber,
    unit: (id) => 'per 100,000 residents, ' + latestYear(id),
  },
  {
    label: (id) => 'Change in people since ' + (baseIndex(id) >= 0 ? baseYear(id) : 2019),
    value: recentChange,
    format: formatChange,
    unit: (id) => 'people since ' + baseYear(id),
    range: 'signed',
  },
];

function yearLabels(latest, base) {
  const labels = [latest];
  if (base >= 0 && Math.abs(base - latest) > 1) labels.push(base);
  for (const k of [0, 4, 9, 14, 19]) {
    if (labels.every((index) => Math.abs(index - k) >= 3)) labels.push(k);
  }
  return new Set(labels);
}

function bars(id) {
  const jail = jailOf(id);
  const latest = latestIndex(id);
  const base = baseIndex(id);
  const maximum = Math.max(...jail.pop.filter((value) => value != null));
  const height = barHeight(148);
  const labels = yearLabels(latest, base);
  return jail.pop
    .map((count, k) => {
      const year = FIRST_YEAR + k;
      const label = labels.has(k) ? '’' + String(year).slice(2) : '&nbsp;';
      if (count == null)
        return `<button type="button" disabled aria-label="${year}, no yearly average">${label}</button>`;
      const source = jail.fed[k] ? 'cj-f' : 'cj-l';
      const highlight = k === base && k !== latest ? ' base' : '';
      const pixels = Math.max(2, (count / maximum) * height).toFixed(1);
      return `<button type="button" data-k="${k}" aria-pressed="${k === latest}"
    class="${source}${highlight}" aria-label="${year}, ${formatNumber(count)} people">
    <i data-mh="cj-${id}-${k}" style="height:${pixels}px"></i>${label}</button>`;
    })
    .join('');
}

function changeLabel(id) {
  const change = populationChange(id);
  if (change != null)
    return `<span><strong>${formatChange(change)}</strong> <span>since ${baseYear(id)}</span></span>`;
  const reason = jailChangeReason(id);
  if (!reason) return '';
  return `<span><strong title="${reason}">–</strong> <span>since 2019</span></span>`;
}

function summary(id) {
  const jail = jailOf(id);
  const latest = latestIndex(id);
  const area = areaId(id, 'jail');
  const shared = area === id ? '' : ', same figures as ' + cityNames[area];
  const late = isRecent(id)
    ? ''
    : `<p class="cj-late">No official yearly average after ${latestYear(id)}</p>`;
  const federal = jail.fed.includes(1) ? '<span><i class="cj-f"></i>Federal figures</span>' : '';
  const local = jail.fed.includes(0)
    ? '<span><i class="cj-l"></i>The jail’s or state’s own figures</span>'
    : '';
  return `<div class="card big lead cj-t">
 <div><h1 data-src="jail.total">People in jail, ${latestYear(id)}</h1>
 <p class="cj-cv">${escapeHtml(jail.place)}${shared}</p>
 <b data-mn="cj-${id}">${formatNumber(jail.pop[latest])}</b>
 <p class="ld">${changeLabel(id)}
 <span><strong>${formatNumber(jail.rate[latest])}</strong> <span>per 100,000 residents</span></span></p>
 ${late}</div>
 <div class="ly"><div class="cj-mn" aria-hidden="true"></div>
 <div class="yrs cj-y" role="group" aria-label="People in jail by year, ${FIRST_YEAR} to ${LAST_YEAR}">
 ${mayorMarkers(id)}${bars(id)}</div>
 <div class="cj-k">${federal}${local}</div></div></div>`;
}

function comparisonCard(id) {
  if (!isRecent(id)) return '';
  const count = peers(id).filter((city) => isRecent(city) && city !== id).length;
  const strips = comparisons
    .map((metric, k) => {
      const label = metric.label(id);
      if (metric.value(id) == null) {
        const reason = jailChangeReason(id) || 'No earlier yearly average to compare with';
        return `<div class="cj-s"><span>${label}</span><span class="cj-no aux">${reason}</span><span></span></div>`;
      }
      const value = areaValue(metric.value, 'jail');
      const rank =
        areaId(id, 'jail') !== id ? '–' : ordinal(rankOf(id, value)) + ' of ' + countCities(value);
      return `<div class="cj-s"><span>${label}</span>
  <svg class="cj-sv" data-k="${k}" role="img"></svg><span class="cj-rk">${rank}</span></div>`;
    })
    .join('');
  return `<div class="card s12"><div class="hd2">
 <h2 data-src="jail.compare">Compared with the other ${count}</h2></div>
 <div class="cj-sl">${strips}</div></div>`;
}

function html({ id }) {
  const daily = jailOf(id).day.length ? '<span><i class="cj-kd"></i>Count on one day</span>' : '';
  return `${summary(id)}
 <div class="card cj-c"><div class="hd2"><h2 data-src="jail.rate">Jail rate</h2>
 <span class="aux">Per 100,000 residents</span></div>
 <div class="key cj-lk"><span><i class="cj-kl"></i>${escapeHtml(cityNames[id])}</span>
 <span><i class="cj-kg"></i>Other cities</span>${daily}</div>
 <svg id="cj-ln" class="cj-ln" role="img"></svg></div>
 ${comparisonCard(id)}
 ${foot(id)}`;
}

function chartHeight(width) {
  if (innerWidth > DESKTOP_WIDTH) return 390;
  return width > WIDE_CHART ? 300 : 250;
}

function rateLayout(id, width) {
  const height = chartHeight(width);
  const left = width > RATE_LEFT_BREAKPOINT ? 44 : 38;
  const right = width > RATE_RIGHT_BREAKPOINT ? 70 : 54;
  const rows = width < MAYOR_LABEL_WIDTH ? 0 : mayorLabels(id, (year) => year, 0, 0, width).rows;
  const top = 14 + rows * MAYOR_ROW_HEIGHT;
  const bottom = height - RATE_BOTTOM_MARGIN;
  const maximum = Math.max(
    ...cities.flatMap((city) => jailOf(city).rate.filter((value) => value != null)),
    ...jailOf(id).day.map((day) => day[4]),
  );
  const step = gridStep(maximum);
  const ceiling = Math.ceil(maximum / step) * step;
  const X = (k) => left + (k / (YEAR_COUNT - 1)) * (width - left - right);
  const Y = (value) => bottom - (value / ceiling) * (bottom - top);
  return { width, height, left, right, top, bottom, step, ceiling, X, Y };
}

function axes({ width, height, left, right, step, ceiling, X, Y }) {
  let markup = '';
  for (let value = 0; value <= ceiling + 1e-9; value += step) {
    markup += `<line x1="${left}" x2="${width - right}" y1="${Y(value)}" y2="${Y(value)}" stroke="var(--line)"/>
  <text x="${left - 8}" y="${Y(value) + 5}" text-anchor="end">${formatNumber(value)}</text>`;
  }
  const interval = width > WIDE_CHART ? 2 : 4;
  for (let k = 0; k < YEAR_COUNT; k += interval) {
    markup += `<text x="${X(k)}" y="${height - 4}" text-anchor="middle">${FIRST_YEAR + k}</text>`;
  }
  return markup;
}

function ratePath(id, style, { X, Y }) {
  const jail = jailOf(id);
  let path = '';
  let dots = '';
  let run = [];
  function finishRun() {
    if (run.length > 1) path += 'M' + run.join('L');
    if (run.length === 1) {
      const [x, y] = run[0].split(',');
      dots += `<circle cx="${x}" cy="${y}" r="3" class="${style}"/>`;
    }
    run = [];
  }
  jail.rate.forEach((value, k) => {
    if (value == null || FIRST_YEAR + k === jail.base) finishRun();
    if (value != null) run.push(`${X(k).toFixed(1)},${Y(value).toFixed(1)}`);
  });
  finishRun();
  return `<path d="${path}" class="${style}" fill="none"/>${dots}`;
}

function rateMarkup(id, layout) {
  const { width, left, right, top, bottom, X, Y } = layout;
  const mayors = mayorLabels(id, (year) => X(year - FIRST_YEAR), top, bottom, width);
  const others = peers(id)
    .filter((city) => city !== id)
    .map((city) => ratePath(city, 'g', layout))
    .join('');
  const daily = jailOf(id)
    .day.map(
      ([year, , , , rate]) =>
        `<circle cx="${X(year - FIRST_YEAR).toFixed(1)}" cy="${Y(rate).toFixed(1)}" r="3.5" class="d"/>`,
    )
    .join('');
  const latest = latestIndex(id);
  const rate = jailOf(id).rate[latest];
  return `${axes(layout)}${mayors.svg}${others}${ratePath(id, 'o', layout)}${daily}
 <circle cx="${X(latest)}" cy="${Y(rate)}" r="4.5" fill="var(--soc)" stroke="var(--card)" stroke-width="2"/>
 <text class="e" x="${Math.min(X(latest), width - 16)}" y="${Y(rate) - 12}" text-anchor="middle">${formatNumber(rate)}</text>
 <line id="cj-x" y1="${top}" y2="${bottom}" stroke="var(--mute)" stroke-dasharray="3 3" visibility="hidden"/>
 <rect x="${left}" width="${width - left - right}" height="${bottom}" fill="transparent"/>`;
}

function rateDetail(id, k) {
  const jail = jailOf(id);
  if (jail.rate[k] != null) {
    const label =
      `Average, ${escapeHtml(jail.per[k])} (${formatNumber(jail.pop[k])} people)<br>` +
      `${escapeHtml(publisher(id, k))}`;
    return { label, value: jail.rate[k] };
  }
  const day = jail.day.find(([year]) => year === FIRST_YEAR + k);
  if (!day) return { label: 'No figure', value: null };
  const [, count, date, , value, source] = day;
  const label =
    `Count on one day, ${escapeHtml(date)} (${formatNumber(count)} people)<br>` +
    `${escapeHtml(sources[source]?.[1] || '')}`;
  return { label, value };
}

function wireRate(svg, id, { width, left, right, X, Y }) {
  const cursor = svg.querySelector('#cj-x');
  svg.onpointermove = (event) => {
    const bounds = svg.getBoundingClientRect();
    const index = Math.round(
      ((event.clientX - bounds.left - left) / (width - left - right)) * (YEAR_COUNT - 1),
    );
    const k = Math.max(0, Math.min(YEAR_COUNT - 1, index));
    const { label, value } = rateDetail(id, k);
    const rate = (city) => jailOf(city).rate[k];
    const ranked = peers(id)
      .filter((city) => rate(city) != null)
      .sort((first, second) => rate(second) - rate(first));
    const nearby = nearbyCities(ranked, id);
    cursor.setAttribute('x1', X(k));
    cursor.setAttribute('x2', X(k));
    cursor.setAttribute('visibility', 'visible');
    hover.show(
      {
        label: `${FIRST_YEAR + k}<br>${label}`,
        color: value == null ? '' : 'soc',
        value: value == null ? '–' : formatNumber(value),
        unit: 'per 100,000 residents',
        rows: [
          ['gov', 'Mayor', mayorForYear(id, k) || '–'],
          ...nearby.map((city) => ['gov', cityNames[city], formatNumber(rate(city))]),
        ],
      },
      bounds.left + X(k),
      0,
      svg,
      [
        ...(value != null ? [[X(k), Y(value), 'soc']] : []),
        ...nearby.map((city) => [X(k), Y(rate(city)), 'gov']),
      ],
    );
  };
  svg.onpointerleave = () => {
    hover.hide();
    cursor.setAttribute('visibility', 'hidden');
  };
}

function drawRates(id) {
  const svg = byId('cj-ln');
  if (!svg?.clientWidth) return;
  const width = svg.clientWidth;
  lastWidth = width;
  lastCity = id;
  const layout = rateLayout(id, width);
  const jail = jailOf(id);
  const daily = jail.day.length ? '; hollow dots are counts on one day' : '';
  svg.setAttribute('viewBox', `0 0 ${width} ${layout.height}`);
  svg.style.height = layout.height + 'px';
  svg.setAttribute(
    'aria-label',
    `Jail rate per 100,000 residents, ${FIRST_YEAR} to ${LAST_YEAR}, ${cityNames[id]} in orange ` +
      `against the other ${peers(id).length - 1}, ` +
      `${formatNumber(jail.rate[latestIndex(id)])} in ${latestYear(id)}${daily}`,
  );
  svg.innerHTML = rateMarkup(id, layout);
  wireRate(svg, id, layout);
}

function drawStrips(root, id) {
  for (const svg of root.querySelectorAll('.cj-sv')) {
    const metric = comparisons[+svg.dataset.k];
    drawStrip(svg, id, { ...metric, name: metric.label(id) }, tallStrip, peers(id));
  }
}

function ready({ id, root }) {
  drawMayorNames(root, id);
  drawRates(id);
  drawStrips(root, id);
  const jail = jailOf(id);
  for (const button of root.querySelectorAll('.cj-y [data-k]')) {
    const show = () => {
      const k = +button.dataset.k;
      const bounds = button.querySelector('i').getBoundingClientRect();
      if (jail.pop[k] == null) return;
      hover.show(
        {
          label: `${FIRST_YEAR + k}<br>Average, ${escapeHtml(jail.per[k])}<br>${escapeHtml(publisher(id, k))}`,
          value: formatNumber(jail.pop[k]),
          unit: 'people',
          rows: [['', 'Mayor', mayorForYear(id, k) || 'none listed']],
        },
        bounds.right,
        bounds.top,
      );
    };
    button.onpointerenter = button.onfocus = show;
    button.onpointerleave = button.onblur = hover.hide;
  }
}
views.city.jail = { html, ready };

function layout() {
  const page = currentPage();
  const root = byId('ct');
  if (page?.topic !== 'jail' || page.id === 'compare' || root.hidden) return;
  const width = byId('cj-ln')?.clientWidth;
  if (!width || (width === lastWidth && page.id === lastCity)) return;
  drawRates(page.id);
  drawStrips(root, page.id);
  drawMayorNames(root, page.id);
}
chartMotion.layouts.push(layout);
new ResizeObserver(layout).observe(byId('ct'));
