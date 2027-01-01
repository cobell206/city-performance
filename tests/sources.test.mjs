// Each section title opens a card of sources: https links, inside the window, clear of the title.
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { checkSourceCards } from './support/inspect.mjs';
import {
  CITY_IDS,
  COMPARE_TOPICS,
  TOPICS,
  assertNoProblems,
  cityAddress,
  startBrowser,
} from './support/site.mjs';

// New York is written in index.html. The others vary in what they have: a shared jail
// (Long Beach), a shared homeless count (Aurora), a state capital's own books (Washington).
const CITIES = ['new-york', 'seattle', 'long-beach', 'aurora', 'washington'];
const emptyTopics = ['anchorage/jail', 'corpus-christi/homelessness', 'honolulu/schools'].filter(
  (address) => CITY_IDS.includes(address.split('/')[0]),
);
const addresses = [
  ...emptyTopics,
  ...CITIES.flatMap((id) => TOPICS.map((topic) => cityAddress(id, topic))),
  ...COMPARE_TOPICS.map((topic) => `compare/${topic}`),
];

describe('sources cards', () => {
  let site;
  before(async () => {
    site = await startBrowser();
  });
  after(() => site?.close());
  afterEach(() => assert.deepEqual(site.chrome.takeErrors(), [], 'errors in the page'));

  for (const [width, height] of [
    [1360, 900],
    [390, 800],
  ]) {
    it(`open inside the window at ${width} px`, { timeout: 300_000 }, async () => {
      await site.chrome.resize(width, height);
      const problems = [];
      let opened = 0;
      for (const address of addresses) {
        await site.open(address);
        const result = await site.chrome.evaluate(checkSourceCards);
        if (emptyTopics.includes(address))
          assert.ok(result.opened, 'Missing sources at ' + address);
        opened += result.opened;
        for (const problem of result.problems) {
          problems.push(`#${address} at ${width} px: ${problem}`);
        }
      }
      assert.ok(opened > 100, `only ${opened} sources cards could be opened`);
      assertNoProblems(problems, `Sources cards with problems at ${width} px`);
    });
  }

  it('opens on a click, closes on Escape and when the address changes', async () => {
    await site.chrome.resize(1360, 900);
    await site.open('seattle/budget');
    const isOpen = () =>
      site.chrome.evaluate(() => document.getElementById('srccard').classList.contains('on'));

    await site.chrome.click('main > .grid:not([hidden]) [data-src] .sc-t');
    assert.ok(await isOpen(), 'a click on a section title should open its sources card');
    await site.chrome.evaluate(() =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
    );
    assert.equal(await isOpen(), false, 'Escape should close the sources card');

    await site.chrome.click('main > .grid:not([hidden]) [data-src] .sc-t');
    await site.open('seattle/crime');
    assert.equal(await isOpen(), false, 'changing the address should close the sources card');
  });
});
