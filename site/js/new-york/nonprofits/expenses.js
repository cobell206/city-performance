// Expense shares from an organization's tax return.
import { dollars } from './data.js';

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const CATEGORIES = [
  ['Executives', 'soc'],
  ['Other staff', 'edu'],
  ['Buildings', 'saf'],
  ['Outside services', 'ben'],
  ['Everything else', 'gov'],
];
// Some returns report ordinary payroll as officer pay or list no officers.
const COMBINED = [['All staff', 'edu'], ...CATEGORIES.slice(2)];

function percentage(share) {
  const percent = share * 100;
  if (percent > 0 && percent < 0.95) return percent.toFixed(1).replace('0.0', '<0.1') + '%';
  return Math.round(percent) + '%';
}

function segments(slices) {
  let offset = 0;
  return slices
    .map(({ amount, share, color }) => {
      const length = share * CIRCUMFERENCE;
      const start = offset;
      offset += length;
      if (!amount) return '';
      const dash = Math.max(0.8, length - (length > 4 ? 1.2 : 0)).toFixed(2);
      return (
        `<circle cx="60" cy="60" r="${RADIUS}" fill="none" stroke="var(--${color})"` +
        ` stroke-width="30" stroke-dasharray="${dash} ${CIRCUMFERENCE.toFixed(2)}"` +
        ` stroke-dashoffset="${(-start).toFixed(2)}" transform="rotate(-90 60 60)"/>`
      );
    })
    .join('');
}

function legend({ name, amount, share, color }) {
  return (
    `<p>` +
    `<i style="background:var(--${color})"></i><span>${name}</span>` +
    `<b>${percentage(share)}</b><span>${amount ? dollars(amount) : '$0'}</span>` +
    `</p>`
  );
}

export function expenseChart({ expenses, spending }, period) {
  const combined = expenses[0] === null;
  const categories = combined ? COMBINED : CATEGORIES;
  const amounts = combined ? expenses.slice(1) : expenses;
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const slices = categories.map(([name, color], i) => ({
    name,
    color,
    amount: amounts[i],
    share: amounts[i] / total,
  }));
  const label = slices.map(({ name, share }) => `${name} ${percentage(share)}`).join(', ');
  return (
    `<h3 data-src="ny.nonprofits.org.where">Where the money goes<span>${dollars(spending)}, ${period}</span></h3>` +
    `<div class="pie">` +
    `<svg viewBox="0 0 120 120" role="img" aria-label="${label}">${segments(slices)}</svg>` +
    `<div>${slices.map(legend).join('')}</div>` +
    `</div>`
  );
}
