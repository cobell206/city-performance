// The city menu, the tabs, the Back button and the addresses the router does not know.
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { CITIES, readSiteData, startBrowser } from './support/site.mjs';

// Where the visitor is, as the page shows it.
const where = () =>
  document.location.hash +
  ' | ' +
  document.getElementById('city').value +
  ' | ' +
  [...document.querySelectorAll('main > .grid:not([hidden])')].map((view) => view.id).join(',') +
  ' | ' +
  document.querySelector('nav [aria-current]')?.textContent;

// New York's addresses: the view that shows and the tab that is marked. Its Schools page is
// drawn like the other cities' pages, in #ct.
const NEW_YORK_PAGES = {
  budget: { view: 'budget', tab: 'Budget' },
  nonprofits: { view: 'np', tab: 'Nonprofits' },
  homelessness: { view: 'hm', tab: 'Homelessness' },
  'cost-per-person': { view: 'cp', tab: 'Costs' },
  crime: { view: 'xm', tab: 'Crime' },
  release: { view: 'rr', tab: 'Rearrests' },
  schools: { view: 'ct', tab: 'Schools' },
};

describe('navigation', () => {
  let site;
  before(async () => {
    site = await startBrowser();
  });
  after(() => site?.close());
  afterEach(() => assert.deepEqual(site.chrome.takeErrors(), [], 'errors in the page'));

  const at = () => site.chrome.evaluate(where);
  const goto = (address) => site.open(address);
  const choose = async (city) => {
    await site.chrome.select('#city', city);
    await site.chrome.waitUntilStill();
  };

  it('shows New York at its own addresses, with the right tab marked', async () => {
    for (const [address, { view, tab }] of Object.entries(NEW_YORK_PAGES)) {
      await goto(address);
      assert.equal(await at(), `#${address} | new-york | ${view} | ${tab}`, `at #${address}`);
    }
  });

  it('opens on Compare when the address names no page', async () => {
    await goto('');
    assert.equal(await at(), '#compare/budget | compare | ct | Budget');
  });

  it('marks one tab as the current page', async () => {
    for (const address of ['budget', 'seattle/crime', 'compare/jail']) {
      await goto(address);
      const current = await site.chrome.evaluate(() =>
        [...document.querySelectorAll('nav a')]
          .map((tab) => tab.getAttribute('aria-current'))
          .filter((value) => value !== null),
      );
      assert.deepEqual(current, ['page'], `at #${address}`);
    }
  });

  it('explains a doubtful figure to keyboard users', async () => {
    await goto('washington/budget');
    const shown = await site.chrome.evaluate(() => {
      const figure = document.querySelector('#ct [data-why]');
      figure.focus();
      return {
        focused: document.activeElement === figure,
        card: document.getElementById('tip').textContent,
        why: figure.dataset.why.trim(),
      };
    });
    assert.ok(shown.focused, 'a figure with an explanation should take focus');
    assert.ok(shown.card.includes(shown.why), `the card should explain: ${shown.why}`);
  });

  it('keeps the topic when the city changes', async () => {
    await goto('crime');
    await choose('seattle');
    assert.equal(await at(), '#seattle/crime | seattle | ct | Crime');

    await choose('compare');
    assert.equal(await at(), '#compare/crime | compare | ct | Crime');

    await choose('new-york');
    assert.equal(await at(), '#crime | new-york | xm | Crime');

    // New York's Rearrests tab is the Jail topic of the other cities.
    await goto('release');
    await choose('dallas');
    assert.equal(await at(), '#dallas/jail | dallas | ct | Jail');

    await goto('dallas/costs');
    await choose('new-york');
    assert.equal(await at(), '#cost-per-person | new-york | cp | Costs');
  });

  it('opens a city topic from its tab', async () => {
    await goto('chicago/budget');
    await site.chrome.click('#tc');
    await site.chrome.waitUntilStill();
    assert.equal(await at(), '#chicago/costs | chicago | ct | Costs');
    await site.chrome.click('#th');
    await site.chrome.waitUntilStill();
    assert.equal(await at(), '#chicago/homelessness | chicago | ct | Homelessness');
  });

  it('goes Back to the previous page and its menu choice', async () => {
    await goto('dallas/costs');
    await choose('new-york');
    await site.chrome.back();
    assert.equal(await at(), '#dallas/costs | dallas | ct | Costs');
    await choose('compare');
    await site.chrome.back();
    assert.equal(await at(), '#dallas/costs | dallas | ct | Costs');
  });

  it('lists the 50 cities, A to Z, after Compare', async () => {
    await goto('budget');
    const options = await site.chrome.evaluate(() =>
      [...document.querySelectorAll('#city option')].map((option) => [
        option.value,
        option.textContent,
      ]),
    );
    assert.deepEqual(options[0], ['compare', 'Compare cities']);
    const names = options.slice(1).map(([, name]) => name);
    assert.equal(names.length, CITIES.length, 'cities in the menu');
    assert.deepEqual(
      names,
      [...names].sort((a, b) => a.localeCompare(b, 'en')),
      'menu order',
    );
    assert.deepEqual(
      options
        .slice(1)
        .map(([id]) => id)
        .sort(),
      CITIES.map(([id]) => id).sort(),
      'the cities in the menu',
    );
  });

  it('shows a tab only for topics the city has figures for', async () => {
    const dataset = readSiteData('cities');
    const hasData = {
      budget: dataset.money,
      homelessness: dataset.homeless,
      crime: dataset.crime,
      jail: dataset.jail,
      schools: dataset.schools,
    };
    const tabs = { budget: 'tb', homelessness: 'th', crime: 'tx', jail: 'tj', schools: 'ts' };
    const wrong = [];
    for (const [id] of CITIES.filter(([city]) => city !== 'new-york')) {
      await goto(`${id}/budget`);
      const shown = await site.chrome.evaluate(
        (ids) =>
          Object.fromEntries(
            Object.entries(ids).map(([topic, tab]) => [
              topic,
              !document.getElementById(tab).hidden,
            ]),
          ),
        tabs,
      );
      for (const topic of Object.keys(tabs)) {
        if (shown[topic] !== Boolean(hasData[topic][id])) {
          wrong.push(
            `${id}: ${topic} tab is ${shown[topic] ? 'shown' : 'hidden'}, the data says otherwise`,
          );
        }
      }
    }
    assert.deepEqual(wrong, []);
  });

  it('falls back from addresses it does not know', async () => {
    // The address, and the menu choice and view that show instead.
    const cases = [
      ['nowhere', 'new-york', 'budget'],
      ['new-york/crime', 'new-york', 'budget'],
      ['seattle/nonsense', 'seattle', 'ct'],
      ['compare', 'compare', 'ct'],
      ['compare/nonprofits', 'compare', 'ct'],
    ];
    for (const [address, menu, view] of cases) {
      await goto(address);
      assert.equal(await at(), `#${address} | ${menu} | ${view} | Budget`, `at #${address}`);
    }
  });
});
