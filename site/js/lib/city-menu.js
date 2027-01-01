// Native selects keep keyboard type-ahead and the phone's own picker.
import { dataset } from '../cities.js';
import { escapeHtml } from './format.js';

const alphabet = [...dataset.order].sort((a, b) => a[1].localeCompare(b[1], 'en'));
const sections = ['A–C', 'D–H', 'I–L', 'M–P', 'Q–S', 'T–Z'];

export function cityOptions(selected) {
  return sections
    .map((range) => {
      const options = alphabet.filter(([, name]) => name[0] >= range[0] && name[0] <= range[2]);
      if (!options.length) return '';
      const entries = options.map(
        ([id, name]) =>
          `<option value="${escapeHtml(id)}"${id === selected ? ' selected' : ''}>${escapeHtml(name)}</option>`,
      );
      return `<optgroup label="${range}">${entries.join('')}</optgroup>`;
    })
    .join('');
}

// Compare rebuilds its city picker after each change. Keep a typed prefix across
// those redraws, leaving the native picker in charge when the menu is open.
let prefix = '';
let lastKey = 0;
export function findCity(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || !/^[a-z]$/i.test(event.key)) return;
  const menu = event.currentTarget;
  if (CSS.supports('selector(:open)') && menu.matches(':open')) return;
  if (event.timeStamp - lastKey > 800) prefix = '';
  lastKey = event.timeStamp;
  const key = event.key.toLowerCase();
  const match = (text) =>
    alphabet.find(([, name]) =>
      name
        .toLowerCase()
        .replace(/[^a-z]/g, '')
        .startsWith(text),
    );
  prefix += key;
  if (!match(prefix)) prefix = key;
  const city = match(prefix);
  if (!city) return;
  event.preventDefault();
  menu.value = city[0];
  menu.dispatchEvent(new Event('change', { bubbles: true }));
}
