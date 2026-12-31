// Animated numbers keep the final label's width, including signs and units.
const UNITS = { K: 1e3, M: 1e6, B: 1e9 };
const TOKEN = /([+−-]?)(\$?)(\d+(?:,\d{3})*(?:\.\d+)?)([%KMB]?)/g;
const BILLION_THRESHOLD = 999500000;
const MILLION_THRESHOLD = 999500;
const COUNT_MS = 530;

function unitFor(value) {
  if (value >= BILLION_THRESHOLD) return 'B';
  if (value >= MILLION_THRESHOLD) return 'M';
  return 'K';
}

function format(value, sign, currency, digits, suffix) {
  const magnitude = Math.abs(value);
  const unit = UNITS[suffix] ? unitFor(magnitude) : suffix;
  let places = digits.split('.')[1]?.length || 0;
  if (unit !== suffix) places = unit === 'B' ? 1 : 0;
  let text = (magnitude / (UNITS[unit] || 1)).toFixed(places);
  if (!unit && (digits.includes(',') || currency))
    text = text.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  let prefix = '';
  if (value < 0) prefix = '−';
  else if (sign === '+' && value > 0) prefix = '+';
  return prefix + currency + text + unit;
}

function makeLabel(raw, svg) {
  if (svg) return document.createTextNode(raw);
  const label = document.createElement('span');
  label.className = 'motion-number';
  const fixed = document.createElement('span');
  fixed.textContent = raw;
  label.append(fixed);
  return label;
}

function animateNumber(plan, key, match, svg, growth) {
  const [raw, sign, currency, digits, suffix] = match;
  if (/^20\d\d$/.test(raw)) return;
  const scale = UNITS[suffix] || 1;
  const value = (sign && sign !== '+' ? -1 : 1) * Number(digits.replaceAll(',', '')) * scale;
  const prior = plan.previous?.get(key)?.[0];
  // Counting through zero would show a rise in the color of a fall.
  if (prior !== undefined && (suffix === '%' || sign) && Math.sign(prior) !== Math.sign(value)) {
    plan.samples.set(key, [value]);
    return;
  }
  let label;
  const changed = plan.track(
    key,
    [value],
    plan.entering && growth ? [0] : null,
    ([current]) => {
      const text = format(current, sign, currency, digits, suffix);
      if (svg) label.nodeValue = text;
      else label.dataset.value = text;
    },
    0,
    plan.entering ? COUNT_MS : undefined,
  );
  if (changed) label = makeLabel(raw, svg);
  return label;
}

function animateText(plan, node, key, svg, growth) {
  const text = node.nodeValue;
  const fragment = document.createDocumentFragment();
  let offset = 0;
  [...text.matchAll(TOKEN)].forEach((match, i) => {
    const tokenKey = key + ':' + i + (match[2] || match[4]);
    const label = animateNumber(plan, tokenKey, match, svg, growth);
    if (!label) return;
    fragment.append(text.slice(offset, match.index), label);
    offset = match.index + match[0].length;
  });
  if (!offset) return;
  fragment.append(text.slice(offset));
  const nodes = [...fragment.childNodes];
  node.replaceWith(fragment);
  plan.undo.push(() => {
    nodes[0].replaceWith(node);
    for (const extra of nodes.slice(1)) extra.remove();
  });
}

export function numbers(plan, key, element, growth = false) {
  if (!element) return;
  const svg = element.namespaceURI === 'http://www.w3.org/2000/svg';
  [...element.childNodes].forEach((node, i) => {
    if (node.nodeType === 3) animateText(plan, node, key + ':' + i, svg, growth);
  });
}

export function values({ all, numbers }) {
  all('#b1,#b2,#n1,#n2,#u1,#u2').forEach((element) => numbers(element.id, element, true));
  all('#xv,#x1,#x2,#hv,#nv,#nl,#uv,#ul,#jv,#jl,#j1,#j2,#dn,#ds,#ms,#mvs,#nc,#sd').forEach(
    (element) => numbers(element.id, element),
  );
  for (const selector of [
    '.gp1',
    '.gn b',
    '.wp b',
    '.dr p span',
    '.cr .nw',
    '.cr b',
    '.facts b',
    '#org h3 span',
  ]) {
    all(selector).forEach((element, i) => numbers(selector + i, element));
  }
  all('#list .o').forEach((row) => {
    numbers('paid' + row.dataset.o, row.children[1]);
    numbers('delta' + row.dataset.o, row.children[2]);
  });
}
