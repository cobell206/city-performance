// The comparison page: its two rankings, the city it highlights, the filter and the hidden cities.
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { COMPARE_TOPICS, startBrowser } from './support/site.mjs';

// The two rankings side by side, as the page shows them now.
const readPage = () => {
  const side = (index) => {
    const rows = [...document.querySelectorAll(`.cx-side.cx-s${index} .cx-row`)];
    return rows.map((row) => ({
      id: row.dataset.c,
      name: row.querySelector('.cx-n').textContent,
      // Cities without a figure have no rank.
      rank: parseInt(row.querySelector('.cx-k').textContent, 10) || null,
      value: row.querySelector('b').textContent,
      pressed: row.getAttribute('aria-pressed') === 'true',
    }));
  };
  return {
    measures: [document.getElementById('cx-0').value, document.getElementById('cx-1').value],
    city: document.getElementById('cx-me').value,
    filter: document.getElementById('cx-filter').value,
    counts: [...document.querySelectorAll('.cx-counts span')].map((span) => span.textContent),
    gaps: [...document.querySelectorAll('.cx-gap')].map((gap) => gap.getAttribute('aria-label')),
    sides: [side(0), side(1)],
  };
};

describe('comparing cities', () => {
  let site;
  before(async () => {
    site = await startBrowser();
  });
  after(() => site?.close());
  afterEach(() => assert.deepEqual(site.chrome.takeErrors(), [], 'errors in the page'));

  // The map comes first in a browser that can draw it. These tests are about the rankings.
  const openRankings = async (address) => {
    await site.open(address);
    const map = await site.chrome.evaluate(
      () =>
        document.querySelector('.cx-lay [data-layout="map"]').getAttribute('aria-pressed') ===
        'true',
    );
    if (map) {
      await site.chrome.click('.cx-lay [data-layout="list"]');
      await site.chrome.waitUntilStill();
    }
  };
  const read = () => site.chrome.evaluate(readPage);
  const act = async (action) => {
    await action();
    await site.chrome.waitUntilStill();
    return read();
  };

  for (const topic of COMPARE_TOPICS) {
    it(`ranks the cities in order on ${topic}`, async () => {
      await openRankings(`compare/${topic}`);
      const page = await read();
      page.sides.forEach((rows, index) => {
        assert.ok(
          rows.length >= 3,
          `side ${index} of compare/${topic} lists ${rows.length} cities`,
        );
        const ranks = rows.map((row) => row.rank).filter(Boolean);
        assert.deepEqual(
          ranks,
          [...ranks].sort((a, b) => a - b),
          `ranks on side ${index} of compare/${topic} should not go down the list`,
        );
        assert.equal(
          new Set(rows.map((row) => row.id)).size,
          rows.length,
          'a city is listed twice',
        );
      });
    });
  }

  it('changes the measure of one ranking, and exchanges them when the other one is chosen', async () => {
    await openRankings('compare/crime');
    const before = await read();
    assert.deepEqual(before.measures, ['all', 'HOM']);

    const robbery = await act(() => site.chrome.select('#cx-1', 'ROB'));
    assert.deepEqual(robbery.measures, ['all', 'ROB'], 'the right ranking should now show robbery');
    assert.deepEqual(robbery.sides[0], before.sides[0], 'the left ranking should not change');
    assert.notDeepEqual(robbery.sides[1], before.sides[1], 'the right ranking should change');

    const exchanged = await act(() => site.chrome.select('#cx-0', 'ROB'));
    assert.deepEqual(
      exchanged.measures,
      ['ROB', 'all'],
      "choosing the other side's measure swaps them",
    );
    assert.deepEqual(exchanged.sides, [robbery.sides[1], robbery.sides[0]]);
  });

  it('swaps the two rankings', async () => {
    await openRankings('compare/crime');
    const before = await read();
    const swapped = await act(() => site.chrome.click('.cx-swap'));
    assert.deepEqual(swapped.measures, [...before.measures].reverse());
    assert.deepEqual(swapped.sides, [before.sides[1], before.sides[0]]);
    const back = await act(() => site.chrome.click('.cx-swap'));
    assert.deepEqual(back.sides, before.sides, 'swapping twice should restore the page');
  });

  it('highlights the chosen city in both rankings, and keeps it across topics', async () => {
    await openRankings('compare/budget');
    const chosen = await act(() => site.chrome.select('#cx-me', 'seattle'));
    assert.equal(chosen.city, 'seattle');
    for (const [index, rows] of chosen.sides.entries()) {
      const marked = rows.filter((row) => row.pressed).map((row) => row.id);
      assert.deepEqual(marked, ['seattle'], `the city marked in ranking ${index}`);
    }

    // Choosing a city in a ranking is the same as choosing it in the menu.
    const [first] = chosen.sides[0];
    const clicked = await act(() =>
      site.chrome.click(`.cx-side.cx-s0 .cx-row[data-c="${first.id}"]`),
    );
    assert.equal(clicked.city, first.id, `a click on ${first.name}`);

    await openRankings('compare/schools');
    assert.equal((await read()).city, first.id, 'the city should stay when the topic changes');
  });

  it('names the jail area only beside jail figures', async () => {
    await openRankings('compare/jail');
    const caption = () => site.chrome.evaluate(() => document.querySelector('.cx-pc')?.textContent);
    await act(() => site.chrome.select('#cx-me', 'phoenix'));
    assert.match(await caption(), /Maricopa County/);
    await act(() => site.chrome.select('#cx-0', 'vio'));
    assert.equal(
      await caption(),
      undefined,
      'violent crime covers the police area, not the county',
    );
  });

  it('limits the comparison to the cities of a group', async () => {
    await openRankings('compare/crime');
    const everyone = await read();
    const groups = await site.chrome.evaluate(() =>
      [...document.querySelectorAll('#cx-filter option')].map((option) => [
        option.value,
        option.textContent,
      ]),
    );
    const [value, label] = groups.find(([, text]) => /^South/.test(text));
    const size = Number(label.match(/\((\d+)\)/)[1]);
    assert.ok(size < 50, `${label} should be a part of the 50 cities`);

    const filtered = await act(() => site.chrome.select('#cx-filter', value));
    assert.equal(filtered.filter, value);
    for (const rows of filtered.sides) {
      assert.ok(rows.length > 0 && rows.length <= size, `${rows.length} rows for ${size} cities`);
    }
    for (const text of filtered.counts) assert.match(text, new RegExp(`\\b${size} (cities|of)`));
    const all = await act(() => site.chrome.select('#cx-filter', 'All cities'));
    assert.deepEqual(all.counts, everyone.counts, 'choosing All 50 should rank every city again');
    assert.notEqual(
      filtered.city,
      everyone.city,
      'a city outside the group gives way to one inside',
    );
  });

  it('opens a gap to show the cities it hides', async () => {
    // The filter and the city stay when the address changes, so start from all 50.
    await openRankings('compare/crime');
    await site.chrome.select('#cx-filter', 'All cities');
    await site.chrome.waitUntilStill();
    const before = await read();
    const [label] = before.gaps;
    assert.ok(label, 'the ranking should hide some cities behind a gap');
    const hidden = Number(label.match(/more of (\d+) hidden/)[1]);
    const first = label.match(/starting with (.+)$/)[1];
    assert.ok(hidden > 0);
    assert.ok(
      !before.sides.flat().some((row) => row.name === first),
      `${first} should be hidden before the gap is opened`,
    );

    const side = await site.chrome.evaluate(() =>
      Number(document.querySelector('.cx-gap').dataset.s),
    );
    const opened = await act(() => site.chrome.click('.cx-gap'));
    assert.ok(
      opened.sides[side].some((row) => row.name === first),
      `${first} should show once the gap is opened`,
    );
    assert.ok(
      opened.sides[side].length > before.sides[side].length,
      `ranking ${side} should list more cities than the ${before.sides[side].length} it did`,
    );
  });
});
