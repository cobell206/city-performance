// Sources cards for section titles with data-src.
import { escapeHtml } from './format.js';
import { hover } from './ui.js';
import { currentPage } from '../router.js';
import { EDGE, fitCard } from './layout.js';

const GAP = 6;
const MIN_HEIGHT = 80;
const HEIGHT_LIMIT = 0.6;
const OPEN_DELAY = 180;
const CLOSE_DELAY = 200;
const EMPLOYER_ID_LENGTH = 9;
const ARROW = `<svg viewBox="0 0 10 10" aria-hidden="true" fill="none" stroke="currentColor"
  stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l4-4M3.5 3H7v3.5"/></svg>`;
const MAYOR = '.my,.myn,.cc-my,.ch-my,.cj-ml,line[vector-effect][stroke="var(--mute)"]';

// One card serves every heading, including those added by a redraw.
let sources = null;
let card = null;
let anchor = null;
let openTimer = 0;
let closeTimer = 0;
let pointerType = 'mouse';

function entry(key, id) {
  return sources?.c[id]?.[key] ?? sources?.c._[key];
}

function employerId(heading) {
  const organization = heading.closest('#org,#cn-org');
  const title = heading.dataset.ein != null ? heading : organization?.querySelector('h2[data-ein]');
  const ein = title?.dataset.ein;
  return ein ? ein.padStart(EMPLOYER_ID_LENGTH, '0') : '';
}

function resolveSource(reference, ein) {
  const [index, covers] = Array.isArray(reference) ? reference : [reference, ''];
  const record = sources.r[index];
  if (!record) return null;
  const [name, by, address] = record;
  let url = address;
  if (url.includes('{ein}')) {
    if (!ein) return null;
    url = url.replaceAll('{ein}', ein);
  }
  if (!/^https:\/\/[^\s]+$/.test(url)) return null;
  return { name, by, url, covers: covers || '' };
}

function lists(heading) {
  const id = currentPage()?.id ?? 'new-york';
  const references = entry(heading.dataset.src, id);
  if (!references) return null;
  const ein = employerId(heading);
  const resolve = (reference) => resolveSource(reference, ein);
  const data = (references[0] || []).map(resolve).filter(Boolean);
  const official = (references[1] || [])
    .map(resolve)
    .filter((page) => page && !data.some((source) => source.url === page.url));
  let mayor = null;
  if (heading.closest('.card,.sect,section')?.querySelector(MAYOR)) {
    mayor = (entry('mayors', id)?.[0] || []).map(resolve).find(Boolean);
  }
  if (!data.length && !official.length && !mayor) return null;
  return { data, official, mayor };
}

function item(source, mayor = false) {
  const style = mayor ? ' style="margin-top:0"' : '';
  const covers = source.covers ? '<br>' + escapeHtml(source.covers) : '';
  const link =
    `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">` +
    escapeHtml(source.name) +
    ARROW +
    '</a>';
  const credit = `<span class="sc-m">${escapeHtml(source.by)}${covers}</span>`;
  return `<div class="sc-i"${style}>${link}${credit}</div>`;
}

function build({ data, official, mayor }) {
  let html = '<div class="sc-h">Sources</div>' + data.map((source) => item(source)).join('');
  if (official.length) {
    html += '<hr><div class="sc-h">More official pages</div>';
    html += official.map((source) => item(source)).join('');
  }
  if (mayor) html += '<hr>' + item(mayor, true);
  return html;
}

function place() {
  if (!anchor) return;
  const bounds = anchor.getBoundingClientRect();
  if (bounds.bottom < 0 || bounds.top > innerHeight) {
    close();
    return;
  }
  card.style.maxHeight = 'none';
  const width = card.offsetWidth;
  const naturalHeight = card.offsetHeight;
  const limit = innerHeight * HEIGHT_LIMIT;
  const below = innerHeight - bounds.bottom - GAP - EDGE;
  const above = bounds.top - GAP - EDGE;
  const required = Math.min(naturalHeight, limit);
  const placeBelow = below >= required || below >= above;
  const room = placeBelow ? below : above;
  const height = Math.min(naturalHeight, limit, Math.max(room, MIN_HEIGHT));
  card.style.maxHeight = Math.round(height) + 'px';
  card.style.left = Math.round(fitCard(bounds.left, innerWidth - width)) + 'px';
  card.style.top =
    Math.round(
      placeBelow
        ? Math.min(bounds.bottom + GAP, innerHeight - height - EDGE)
        : Math.max(EDGE, bounds.top - GAP - height),
    ) + 'px';
}

function cancelTimers() {
  clearTimeout(openTimer);
  clearTimeout(closeTimer);
}

function open(title) {
  cancelTimers();
  if (anchor === title) return;
  const references = lists(title.closest('[data-src]'));
  if (!references) return;
  if (anchor) shut();
  hover.hide();
  anchor = title;
  card.innerHTML = build(references);
  card.scrollTop = 0;
  document.documentElement.setAttribute('data-srcon', '');
  title.setAttribute('aria-expanded', 'true');
  title.setAttribute('aria-controls', 'srccard');
  place();
  if (anchor) card.classList.add('on');
}

function shut() {
  anchor.setAttribute('aria-expanded', 'false');
  anchor.removeAttribute('aria-controls');
  card.classList.remove('on');
  document.documentElement.removeAttribute('data-srcon');
  anchor = null;
}

function close() {
  cancelTimers();
  if (anchor) shut();
}

function titleNodes(heading) {
  const first = [...heading.childNodes].find(
    (node) => node.nodeType === 1 || (node.nodeType === 3 && node.data.trim()),
  );
  let host = heading;
  if (first?.tagName === 'SPAN' && !first.className && first.textContent.trim()) host = first;
  const nodes = [];
  for (let node = host.firstChild; node?.nodeType === 3; node = node.nextSibling) nodes.push(node);
  if (!nodes.some((node) => node.data.trim())) return [];
  const leading = nodes[0].data.match(/^\s*/)[0].length;
  if (leading) nodes[0] = nodes[0].splitText(leading);
  const last = nodes.at(-1);
  const trailing = last.data.match(/\s*$/)[0].length;
  if (trailing && trailing < last.data.length) last.splitText(last.data.length - trailing);
  return nodes;
}

function prep(heading) {
  if (!sources || heading.querySelector('.sc-t') || !heading.dataset.src || !lists(heading)) return;
  const nodes = titleNodes(heading);
  if (!nodes.length) return;
  // Heading styles target spans, so the button needs its own element.
  const title = document.createElement('sc-t');
  title.className = 'sc-t';
  title.setAttribute('role', 'button');
  title.tabIndex = 0;
  title.setAttribute('aria-expanded', 'false');
  nodes[0].before(title);
  for (const node of nodes) title.append(node);
}

function prepAll(root) {
  if (root.matches?.('[data-src]')) prep(root);
  root.querySelectorAll?.('[data-src]').forEach(prep);
}

const titleOf = (node) => node?.closest?.('.sc-t');
const inCard = (node) => node && card.contains(node);

function pointerOver(event) {
  if (event.pointerType === 'touch') return;
  const title = titleOf(event.target);
  if (!title) {
    if (inCard(event.target)) clearTimeout(closeTimer);
    return;
  }
  clearTimeout(closeTimer);
  if (anchor === title) return;
  clearTimeout(openTimer);
  openTimer = setTimeout(() => open(title), OPEN_DELAY);
}

function pointerOut(event) {
  if (event.pointerType === 'touch') return;
  const title = titleOf(event.target);
  const next = event.relatedTarget;
  if (title && !title.contains(next)) {
    clearTimeout(openTimer);
    if (anchor && !inCard(next)) closeTimer = setTimeout(close, CLOSE_DELAY);
  } else if (inCard(event.target) && !inCard(next) && !(next && titleOf(next) === anchor)) {
    closeTimer = setTimeout(close, CLOSE_DELAY);
  }
}

function toggle(title) {
  if (anchor === title) close();
  else open(title);
}

function tab(event) {
  if (anchor && titleOf(event.target) === anchor && !event.shiftKey) {
    const first = card.querySelector('a');
    if (!first) return;
    event.preventDefault();
    first.focus();
    return;
  }
  if (!inCard(event.target)) return;
  const links = [...card.querySelectorAll('a')];
  if (event.shiftKey && event.target === links[0]) {
    event.preventDefault();
    anchor.focus();
  } else if (!event.shiftKey && event.target === links.at(-1)) {
    event.preventDefault();
    const title = anchor;
    close();
    title.focus();
  }
}

function keydown(event) {
  if (event.key === 'Escape' && anchor) {
    const restoreFocus = inCard(document.activeElement);
    const title = anchor;
    close();
    if (restoreFocus) title.focus();
    return;
  }
  const title = titleOf(event.target);
  if (title && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    toggle(title);
  }
  if (event.key === 'Tab') tab(event);
}

function wireEvents() {
  document.addEventListener(
    'pointerdown',
    (event) => {
      pointerType = event.pointerType || 'mouse';
      if (anchor && !inCard(event.target) && !titleOf(event.target)) close();
    },
    true,
  );
  document.addEventListener('pointerover', pointerOver);
  document.addEventListener('pointerout', pointerOut);
  document.addEventListener('click', (event) => {
    const title = titleOf(event.target);
    if (!title) return;
    if (pointerType === 'mouse' && event.detail > 0) {
      if (anchor !== title) open(title);
    } else toggle(title);
  });
  document.addEventListener('keydown', keydown);
  addEventListener(
    'scroll',
    (event) => {
      if (anchor && !inCard(event.target)) close();
    },
    true,
  );
  addEventListener('hashchange', close);
  addEventListener('resize', close);
}

function prepareChanges(mutations) {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType === 1) prepAll(node);
      else if (node.nodeType === 3) {
        const heading = mutation.target.closest?.('[data-src]');
        if (heading) prepAll(heading);
      }
    }
  }
  if (anchor && !anchor.isConnected) close();
}

function init() {
  card = document.createElement('div');
  card.id = 'srccard';
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', 'Sources');
  document.body.append(card);
  wireEvents();
  new MutationObserver(prepareChanges).observe(document.body, { childList: true, subtree: true });
  prepAll(document.body);
  window.SRC = {
    open,
    close,
    prep: prepAll,
    get card() {
      return card;
    },
  };
}

async function loadSources() {
  const response = await fetch('data/sources.json');
  if (!response.ok) return;
  const data = await response.json();
  if (!data?.r || !data.c?._) return;
  sources = data;
  init();
}

// Let the page paint first. If the source list is unavailable, titles stay plain.
requestAnimationFrame(() => setTimeout(() => loadSources().catch(() => {}), 0));
