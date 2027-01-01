// City and group menus shared by all comparison pages.
import { cityNames, dataset } from '../cities.js';
import { byId } from '../lib/dom.js';
import { escapeHtml } from '../lib/format.js';
import { whyNoMap } from './support.js';

export const allCities = dataset.order.map(([id]) => id);
export const ALL_CITIES = 'All cities';
const NEW_YORK = 'new-york';
// Census regions, July 2025 place estimates (consolidated cities use their balances).
const REGIONS = {
  Northeast: 'new-york philadelphia boston newark pittsburgh jersey-city buffalo',
  Midwest:
    'chicago columbus indianapolis detroit milwaukee kansas-city omaha minneapolis wichita cleveland cincinnati st-paul lincoln madison st-louis fort-wayne toledo',
  South:
    'houston san-antonio dallas fort-worth jacksonville austin charlotte nashville ' +
    'oklahoma-city washington el-paso louisville memphis baltimore atlanta raleigh miami virginia-beach tulsa tampa ' +
    'arlington new-orleans orlando lexington corpus-christi greensboro durham plano lubbock laredo port-st-lucie st-petersburg winston-salem ' +
    'irving chesapeake garland richmond frisco cape-coral mckinney huntsville',
  West:
    'los-angeles phoenix san-diego san-jose san-francisco seattle denver las-vegas portland ' +
    'albuquerque fresno tucson sacramento mesa colorado-springs long-beach oakland bakersfield aurora ' +
    'henderson honolulu anaheim stockton riverside irvine santa-ana north-las-vegas gilbert anchorage reno chandler chula-vista glendale scottsdale boise',
};

const regionNames = Object.keys(REGIONS);
const regionByCity = Object.fromEntries(
  regionNames.flatMap((name) => REGIONS[name].split(' ').map((id) => [id, name])),
);

const regionFor = (id) => regionByCity[id] || 'Other';

function population(id) {
  return dataset.money[id]?.pop?.findLast((value) => value != null);
}

const byRegion = [...regionNames, 'Other']
  .map((name) => [name, allCities.filter((id) => regionFor(id) === name)])
  .filter(([, cities]) => cities.length);
// Only split a band if both sides still have enough cities for a comparison.
function populationGroups() {
  const bands = [];
  let remaining = allCities;
  let upper = '';
  for (const floor of [1_000_000, 700_000, 500_000, 400_000, 300_000, 250_000]) {
    const cities = remaining.filter((id) => population(id) >= floor);
    if (cities.length < 8 || remaining.length - cities.length < 8) continue;
    const lower = floor === 1_000_000 ? '1 million' : floor.toLocaleString('en-US');
    bands.push([upper ? `${lower} to under ${upper}` : `${lower} or more`, cities]);
    remaining = remaining.filter((id) => population(id) < floor);
    upper = lower;
  }
  if (upper) bands.push(['Under ' + upper, remaining]);
  return bands;
}
const byPopulation = populationGroups();
const groups = new Map([[ALL_CITIES, allCities], ...byRegion, ...byPopulation]);

// The city and filter persist across topics. Each ranking has its own position within the list.
export let selectedCity = NEW_YORK;
export let scope = ALL_CITIES;
export let cityIds = allCities;
export let positions = [];
// 'map' or 'list' for the two rankings. The map is the first choice.
let layout = 'map';

export function chooseLayout(name) {
  layout = name;
}

// What shows: a browser that can't draw in 3D shows the rankings.
export function currentLayout() {
  return layout === 'map' && whyNoMap() ? 'list' : layout;
}

export function resetPositions() {
  positions = [];
}

export function swapPositions() {
  positions = [positions[1], positions[0]];
}

export function filterCities(name) {
  scope = name;
  cityIds = groups.get(name);
  resetPositions();
  if (!cityIds.includes(selectedCity)) selectedCity = cityIds[0];
}

export function chooseCity(id) {
  selectedCity = id;
  resetPositions();
  if (!cityIds.includes(id)) filterCities(ALL_CITIES);
}

export function rememberCity() {
  const [id] = location.hash.slice(1).split('/');
  if (id === 'compare') {
    resetPositions();
    byId('city').value = 'compare';
    return;
  }
  chooseCity(Object.hasOwn(cityNames, id) ? id : NEW_YORK);
  byId('city').value = selectedCity;
}

export function scopeDescription() {
  if (regionNames.includes(scope)) return 'in the ' + scope;
  if (scope === 'Other') return 'outside the listed regions';
  return 'with ' + scope.toLowerCase() + ' residents';
}

function groupOption(name) {
  const count = groups.get(name).length;
  const label = name === ALL_CITIES ? 'All ' + count : `${name} (${count})`;
  return `<option${scope === name ? ' selected' : ''} value="${name}">${label}</option>`;
}

export function filterMenu() {
  const showing = currentLayout();
  const option = (name, label, off = '') =>
    `<button type="button" data-layout="${name}" aria-pressed="${showing === name}"${off ? ` disabled title="${escapeHtml(off)}"` : ''}>${label}</button>`;
  return `<div hidden data-tools>
    <div class="seg cx-lay" role="group" aria-label="Show as">${option('map', 'Map', whyNoMap())}${option('list', 'Rankings')}</div>
    <label class="cx-filter">Cities<select id="cx-filter">
        ${groupOption(ALL_CITIES)}
        <optgroup label="Region">${byRegion.map(([name]) => groupOption(name)).join('')}</optgroup>
        <optgroup label="Population">${byPopulation.map(([name]) => groupOption(name)).join('')}</optgroup>
      </select></label>
    </div>`;
}
