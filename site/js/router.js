// Addresses, tabs and the city menu.
//   #budget           New York, whose pages are written in index.html
//   #seattle/budget   any other city, drawn into #ct by the view registered for the topic
//   #compare/crime    all cities side by side; the page opens here, on spending
import { dataset, cityNames, cityNote, latestFullCount } from './cities.js';
import { escapeHtml } from './lib/format.js';
import { byId } from './lib/dom.js';
import { cityOptions } from './lib/city-menu.js';
import { prices, povertyFigures } from './observations.js';
import { latestIndex } from './jail.js';
import { chartMotion, hover } from './lib/ui.js';

const NEW_YORK = 'new-york';
const OPENING = '#compare/budget';

// topic: its tab, its name, and New York's own address for it
const TOPICS = {
  budget: { tab: 'tb', label: 'Budget', newYork: 'budget' },
  homelessness: { tab: 'th', label: 'Homelessness', newYork: 'homelessness' },
  crime: { tab: 'tx', label: 'Crime', newYork: 'crime' },
  costs: { tab: 'tc', label: 'Costs', newYork: 'cost-per-person' },
  jail: { tab: 'tj', label: 'Jail', newYork: 'release', newYorkLabel: 'Rearrests' },
  nonprofits: { tab: 'tn', label: 'Nonprofits', newYork: 'nonprofits' },
  schools: { tab: 'ts', label: 'Schools', newYork: 'schools' },
};
// New York's address: the section of index.html that holds it
const NEW_YORK_SECTIONS = {
  budget: 'budget',
  nonprofits: 'np',
  homelessness: 'hm',
  'cost-per-person': 'cp',
  crime: 'xm',
  release: 'rr',
};

// Keep the topic and address when a city has no figures.
const hasValue = (series) => series?.some((value) => value != null);
const HAS_DATA = {
  schools: (id) =>
    hasValue(dataset.schools[id]?.test?.avg) ||
    prices.school.value(id) != null ||
    dataset.schools[id]?.pupils != null ||
    povertyFigures.value(id) != null,
  budget: (id) => Object.values(dataset.money[id]?.v || {}).some(hasValue),
  homelessness: latestFullCount,
  crime: (id) => Object.values(dataset.crime[id]?.v || {}).some(hasValue),
  jail: (id) => latestIndex(id) >= 0,
  costs: (id) =>
    dataset.staff[id]?.length || dataset.prices.some((series) => hasValue(series.v[id])),
};

export function emptyTopic(id, topic) {
  const heading = TOPICS[topic].label;
  const note = cityNote(id, topic).text || 'No figures are available for this city.';
  return `<section class="card s12" data-empty><h1 data-src="${topic}.total">${heading}</h1><p>${escapeHtml(note)}</p></section>`;
}

// views.city[topic] and views.compare[topic] = { html(context), ready?(context) }
export const views = { city: {}, compare: {} };
const showHandlers = {};
// Runs `handler` whenever New York's page at this address is shown.
export const onShow = (address, handler) => {
  showHandlers[address] = handler;
};

function hasView(id, topic) {
  if (id === 'compare') return Boolean(views.compare[topic]);
  return Boolean(views.city[topic]);
}

const address = () => location.hash.slice(1);

// { id, topic } of the drawn page, or null on the pages written in index.html
export function currentPage() {
  const [id, topic] = address().split('/');
  // New York's Schools page is the one page of its own that is drawn like the other cities'.
  if (id === 'schools' && !topic && hasView(NEW_YORK, 'schools'))
    return { id: NEW_YORK, topic: 'schools' };
  if (id !== 'compare' && (!Object.hasOwn(cityNames, id) || id === NEW_YORK)) return null;
  if (Object.hasOwn(TOPICS, topic) && hasView(id, topic)) return { id, topic };
  return { id, topic: Object.keys(TOPICS).find((t) => hasView(id, t)) || 'budget' };
}

function draw() {
  const page = currentPage();
  const root = byId('ct');
  const tools = byId('ctools');
  root.hidden = !page;
  tools.hidden = true;
  tools.replaceChildren();
  if (!page) return;

  const view = views[page.id === 'compare' ? 'compare' : 'city'][page.topic];
  const context = { ...page, name: cityNames[page.id], root };
  if (page.id !== 'compare' && HAS_DATA[page.topic] && !HAS_DATA[page.topic](page.id)) {
    root.innerHTML = emptyTopic(page.id, page.topic);
    return;
  }
  root.innerHTML = view ? view.html(context) : '';
  view?.ready?.(context);
  // a view's page-wide controls move up beside the tabs
  const controls = root.querySelector('[data-tools]');
  if (controls) {
    tools.replaceChildren(...controls.childNodes);
    controls.remove();
    tools.hidden = false;
  }
}
export const redraw = () => chartMotion.change('ct', draw);

const newYorkAddress = () => (Object.hasOwn(NEW_YORK_SECTIONS, address()) ? address() : 'budget');

function updateTabs(page) {
  const newYork = !page || page.id === NEW_YORK;
  const active = page ? page.topic : null;
  for (const [topic, { tab, label, newYork: home, newYorkLabel }] of Object.entries(TOPICS)) {
    const link = byId(tab);
    if (newYork) {
      link.hidden = topic === 'schools' && !hasView(NEW_YORK, 'schools');
      link.href = '#' + home;
      link.textContent = newYorkLabel || label;
    } else {
      link.hidden = !hasView(page.id, topic);
      link.href = `#${page.id}/${topic}`;
      link.textContent = label;
    }
    const current = page ? topic === active : home === newYorkAddress();
    if (current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

let shown = '';
function showSections(page) {
  for (const [home, section] of Object.entries(NEW_YORK_SECTIONS))
    byId(section).hidden = Boolean(page) || home !== newYorkAddress();
  for (const tools of document.querySelectorAll('.tools[data-for]'))
    tools.hidden = byId(tools.dataset.for).hidden;
  const key = page ? page.id + '/' + page.topic : '';
  if (key !== shown) {
    shown = key;
    draw();
  }
}

// The menu is as wide as the name it shows, so the arrow sits next to it.
const MENU_FONT = '600 16px "Inter Tight","Helvetica Neue",Helvetica,Arial,sans-serif';
const pen = document.createElement('canvas').getContext('2d');
function fitMenu() {
  const menu = byId('city');
  const option = menu.selectedOptions[0];
  if (!option) return;
  pen.font = MENU_FONT;
  menu.style.width = Math.ceil(pen.measureText(option.textContent).width) + 58 + 'px';
}

function scrollToTab() {
  const tab = document.querySelector('nav [aria-current]');
  const bar = tab.parentElement;
  bar.scrollLeft = tab.offsetLeft - bar.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
}

function route() {
  if (!location.hash) history.replaceState(null, '', OPENING);
  const page = currentPage();
  byId('city').value = page ? page.id : NEW_YORK;
  fitMenu();
  updateTabs(page);
  showSections(page);
  hover.hide();
  scrollToTab();
  showHandlers[address()]?.();
}

function fillMenu() {
  byId('city').innerHTML = '<option value="compare">Compare cities</option>' + cityOptions();
  // Another city opens on the same topic.
  byId('city').onchange = (event) => {
    const id = event.target.value;
    const home = newYorkAddress();
    const topic =
      currentPage()?.topic || Object.keys(TOPICS).find((t) => TOPICS[t].newYork === home);
    location.hash = id === NEW_YORK ? TOPICS[topic].newYork : id + '/' + topic;
  };
}
fillMenu();

export function startRouter() {
  byId('loading').remove();
  document.fonts?.load?.('600 16px "Inter Tight"').then(fitMenu, () => {});
  addEventListener('hashchange', () => {
    route();
    scrollTo(0, 0);
  });
  route();
  const toTop = () => scrollY < 160 && scrollTo(0, 0);
  if (document.readyState === 'complete') toTop();
  else addEventListener('load', toTop);
}
