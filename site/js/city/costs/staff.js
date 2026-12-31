// Full-time city workers and changes in staffing and pay by function.
import { dataset } from '../../cities.js';
import { formatChange, formatDollars, escapeHtml } from '../../lib/format.js';
const MAX_STAFF_CHANGE = 0.6;

function staffRow(row, total, showPay) {
  const [name, oldCount, count, oldPay, pay] = row;
  const comparable = oldCount && count && Math.abs(count / oldCount - 1) <= MAX_STAFF_CHANGE;
  const change = comparable ? formatChange(count / oldCount - 1) : '–';
  let payCells = '';
  if (showPay) {
    const cpi = dataset.costs.cpi;
    const realChange =
      comparable && oldPay && pay
        ? formatChange(((pay / oldPay) * cpi[2017]) / cpi[2025] - 1)
        : '–';
    payCells = `<td data-l="Average pay">${pay == null ? '–' : formatDollars(pay)}</td>
  <td data-l="Pay since 2017, after inflation">${realChange}</td>`;
  }
  return `<tr${row === total ? ' class="ck-all"' : ''}>
 <th scope="row">${escapeHtml(name)}</th>
 <td data-l="Full-time workers">${count == null ? '–' : count.toLocaleString('en-US')}</td>
 <td data-l="Since 2017">${change}</td>${payCells}</tr>`;
}

export function staffTable(id) {
  const rows = dataset.staff[id] || [];
  if (!rows.length) return '';
  const total = rows.at(-1);
  const showPay = rows.some((row) => row[3] != null || row[4] != null);
  const functions = rows
    .slice(0, -1)
    .filter((row) => row[2] != null)
    .sort((first, second) => second[2] - first[2]);
  const list = [total, ...functions].filter(Boolean);
  const middle = Math.ceil(list.length / 2);
  const payHeaders = showPay
    ? `<th scope="col">Average pay</th>
 <th scope="col">Pay since 2017, after inflation</th>`
    : '';
  const head = `<thead><tr><th scope="col">Function</th><th scope="col">Full-time workers</th>
 <th scope="col">Since 2017</th>${payHeaders}</tr></thead>`;
  const table = (items, style) => `<table class="ck-t${style}">${head}
 <tbody>${items.map((row) => staffRow(row, total, showPay)).join('')}</tbody></table>`;
  return `<div class="card s12"><div class="hd2"><h2 data-src="costs.workers">City workers</h2></div>
 <div class="ck-tw">${table(list.slice(0, middle), '')}${table(list.slice(middle), ' ck-t2')}</div></div>`;
}
