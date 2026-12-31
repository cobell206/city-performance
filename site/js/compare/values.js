// Display values and changes shared by the comparison cards.
import { formatChange } from '../lib/format.js';

export const wholePercent = (value) => Math.round(value) + '%';
export const oneDecimal = (value) => value.toFixed(1);

export function changeTone(share) {
  if (Math.abs(share) < 0.03) return 'mute';
  return share > 0 ? 'hea' : 'low';
}

export function countChange(value, base) {
  if (value == null || !base) return { text: '–', tone: 'mute' };
  const share = value / base - 1;
  return { text: formatChange(share), tone: changeTone(share) };
}

export function changeFor(measure, id) {
  if (!measure.change || measure.value(id) == null) return null;
  return measure.change.forCity(id);
}

export const baseYear = (measure, change) => change.year || measure.change.label.slice(-4);
export const missingLabel = (measure) => measure.missing || 'No data';

export function ink(tone) {
  if (!tone) return '';
  if (tone === 'mute') return 'var(--mute)';
  return `color-mix(in srgb,var(--${tone}) 86%,var(--ink))`;
}

export function listNames(names) {
  if (names.length < 2) return names.join('');
  return names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
}
