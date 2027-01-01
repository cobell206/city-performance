// City and group menus shared by all comparison pages.
import { cityNames, dataset } from '../cities.js';
import { byId } from '../lib/dom.js';
import { escapeHtml } from '../lib/format.js';

export const allCities = dataset.order.map(([id]) => id);
export const ALL_CITIES = 'All cities';
const NEW_YORK = 'new-york';
// Census regions, July 2025 place estimates (consolidated cities use their balances).
const REGIONS = {
  Northeast: 'new-york philadelphia boston',
  Midwest: 'chicago columbus indianapolis detroit milwaukee kansas-city omaha minneapolis',
  South:
    'houston san-antonio dallas fort-worth jacksonville austin charlotte nashville ' +
    'oklahoma-city washington el-paso louisville memphis baltimore atlanta raleigh miami virginia-beach tulsa tampa',
  West:
    'los-angeles phoenix san-diego san-jose san-francisco seattle denver las-vegas portland ' +
    'albuquerque fresno tucson sacramento mesa colorado-springs long-beach oakland bakersfield aurora',
};

const regionNames = Object.keys(REGIONS);
const regionByCity = Object.fromEntries(
  regionNames.flatMap((name) => REGIONS[name].split(' ').map((id) => [id, name])),
);

const regionFor = (id) => regionByCity[id] || 'Other';

function population(id) {
  return dataset.money[id]?.pop.findLast((value) => value != null);
}

const byRegion = [...regionNames, 'Other']
  .map((name) => [name, allCities.filter((id) => regionFor(id) === name)])
  .filter(([, cities]) => cities.length);
const byPopulation = [
  ['Over 1 million', (value) => value > 1_000_000],
  ['750,000 to 1 million', (value) => value >= 750_000 && value <= 1_000_000],
  ['Under 750,000', (value) => value < 750_000],
]
  .map(([name, includes]) => [name, allCities.filter((id) => includes(population(id)))])
  .filter(([, cities]) => cities.length);
const groups = new Map([[ALL_CITIES, allCities], ...byRegion, ...byPopulation]);

// The city and filter persist across topics. Each ranking has its own position within the list.
export let selectedCity = NEW_YORK;
export let scope = ALL_CITIES;
export let cityIds = allCities;
export let positions = [];
// 'map' or 'list' for the two rankings. The map is the first choice.
export let layout = 'map';
// Why the map can't be shown in this browser, or empty while it can.
export let mapProblem = '';

export function chooseLayout(name) {
  layout = name;
}

// Shows the rankings from now on and turns the map button off.
export function giveUpMap(reason) {
  mapProblem = reason;
  layout = 'list';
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

function cityOption(id) {
  return `<option value="${id}"${id === selectedCity ? ' selected' : ''}>${escapeHtml(cityNames[id])}</option>`;
}

export function cityOptions() {
  return byRegion
    .map(([name, cities]) => {
      const sorted = [...cities].sort((first, second) =>
        cityNames[first].localeCompare(cityNames[second]),
      );
      return `<optgroup label="${name}">${sorted.map(cityOption).join('')}</optgroup>`;
    })
    .join('');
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
  const option = (name, label, off = '') =>
    `<button type="button" data-layout="${name}" aria-pressed="${layout === name}"${off ? ` disabled title="${escapeHtml(off)}"` : ''}>${label}</button>`;
  return `<div hidden data-tools>
    <div class="seg cx-lay" role="group" aria-label="Show as">${option('map', 'Map', mapProblem)}${option('list', 'Rankings')}</div>
    <label class="cx-filter">Cities<select id="cx-filter">
        ${groupOption(ALL_CITIES)}
        <optgroup label="Region">${byRegion.map(([name]) => groupOption(name)).join('')}</optgroup>
        <optgroup label="Population">${byPopulation.map(([name]) => groupOption(name)).join('')}</optgroup>
      </select></label>
    </div>`;
}
