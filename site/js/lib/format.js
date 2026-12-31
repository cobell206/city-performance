// Numbers and text as the page writes them. A real minus sign, never a hyphen.
export const formatNumber = (x) => Math.round(x).toLocaleString('en-US').replace('-', '−');

export const formatDollars = (x) => '$' + formatNumber(x);

// $1.23B, $12.3B or $456M
export function formatDollarsShort(x) {
  if (x >= 9.995e9) return '$' + (x / 1e9).toFixed(1) + 'B';
  if (x >= 1e9) return '$' + (x / 1e9).toFixed(2) + 'B';
  return '$' + Math.round(x / 1e6) + 'M';
}

export function signedNumber(value) {
  const rounded = Math.round(value);
  if (rounded > 0) return '+' + rounded;
  if (rounded < 0) return '−' + Math.abs(rounded);
  return String(Math.abs(rounded));
}

export const signedPercent = (value) => signedNumber(value) + '%';

// A share as a signed whole percent: 0.123 is "+12%"
export function formatChange(share) {
  return signedPercent(share * 100);
}

export function ordinal(k) {
  const teen = k % 100 > 10 && k % 100 < 14;
  return k + ((!teen && ['th', 'st', 'nd', 'rd'][k % 10]) || 'th');
}

export const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function formatAmountChange(amount, base) {
  const share = amount / base - 1;
  if (Math.round(share * 100) >= 1000) return Math.round(amount / base) + ' times';
  return formatChange(share);
}
