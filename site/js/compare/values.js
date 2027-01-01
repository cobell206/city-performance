// Display values and changes shared by the comparison cards.
import { isRecent, latestYear } from '../jail.js';
import { cityNote, dataset, latestFullCount } from '../cities.js';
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
export const missingLabel = (measure, id) =>
  measure.missingFor?.(id) || measure.missing || 'No data';

function sentence(text) {
  return text?.trim().split(/(?<=\.)\s+/)[0];
}

// Pick the note for the measure itself, including crime on Jail and schools on Costs.
export function missingReason(topic, measure, id) {
  const key = measure.key;
  if (measure.crimeCounts || key === 'off') topic = 'crime';
  if (measure.area === 'schools' || measure.missingFor?.(id) === 'State-run') topic = 'schools';
  const note = cityNote(id, topic);
  if (topic === 'crime' && key === 'off') return note.missingOfficers || sentence(note.officers);
  if (note.missing) return note.missing;
  if (measure.test) return 'The district has no national city test result.';
  if (topic === 'costs') {
    if (key === 'rail')
      return /streetcar|train|rail/i.test(note.transit)
        ? sentence(note.transit)
        : 'No separate rail cost is reported.';
    if (key === 'bus') return sentence(note.transit);
    if (key === 'fire' && note.missingFire) return note.missingFire;
    return note.missingPay || sentence(note.pay);
  }
  if (topic === 'budget') {
    const caveat = dataset.doubt?.[id]?.note;
    if (key === 'debt')
      return (
        note.debt ||
        caveat?.split(/(?<=\.)\s+/).find((s) => /debt/i.test(s)) ||
        'The reported balance is not shown because government accounts do not confirm it.'
      );
    return sentence(caveat || note.text);
  }
  if (key === 'chg' && topic === 'jail' && latestYear(id) && !isRecent(id))
    return 'The last yearly average is from ' + latestYear(id) + '.';
  if (key === 'chg' && (topic === 'jail' ? latestYear(id) : latestFullCount(id)))
    return note.why || measure.exclusion?.(id) || 'No comparable earlier count is available.';
  return sentence(note.text || note.source);
}

export function ink(tone) {
  if (!tone) return '';
  if (tone === 'mute') return 'var(--mute)';
  return `color-mix(in srgb,var(--${tone}) 86%,var(--ink))`;
}

export function listNames(names) {
  if (names.length < 2) return names.join('');
  return names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
}
