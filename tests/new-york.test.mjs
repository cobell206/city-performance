// New York's own pages, used the way a visitor uses them. Expected figures are worked out from the
// JSON files in site/data, so the tests follow the data when it is updated.
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { readSiteData, startBrowser } from './support/site.mjs';

const number = (value) => Math.round(value).toLocaleString('en-US');
const billions = (millions) => `$${(millions / 1000).toFixed(1)}B`;
const change = (now, then) => {
  const percent = Math.round((now / then - 1) * 100);
  return (percent > 0 ? '+' : percent < 0 ? '−' : '') + Math.abs(percent) + '%';
};
// Rates under 10% show a decimal place.
const rate = (part, whole) => {
  const percent = (part / whole) * 100;
  return (percent < 9.95 && percent > 0 ? percent.toFixed(1) : Math.round(percent)) + '%';
};

describe('New York', () => {
  let site;
  let chrome;
  before(async () => {
    site = await startBrowser();
    chrome = site.chrome;
    await chrome.resize(1360, 1000);
  });
  after(() => site?.close());
  afterEach(() => assert.deepEqual(chrome.takeErrors(), [], 'errors in the page'));

  const text = (id) =>
    chrome.evaluate((key) => document.getElementById(key).textContent.trim(), id);
  const settle = (action) => action().then(() => chrome.waitUntilStill());
  const choose = (id, value) => settle(() => chrome.select(`#${id}`, value));

  describe('budget', () => {
    const budget = readSiteData('budget');
    const last = budget.years.length - 1;
    const total = (year) => budget.nk.reduce((sum, row) => sum + row[2][year], 0);

    before(() => site.open('budget'));

    it('totals the adopted budget and compares it with the first year', async () => {
      assert.equal(await text('h'), `Adopted city budget, fiscal ${budget.years[last]}`);
      assert.equal(await text('hv'), billions(total(last)));
      assert.equal(await text('b1'), change(total(last), total(0)));
      assert.equal(await text('b1l'), `since fiscal ${budget.years[0]}`);
    });

    it('shows an agency and its share when it is clicked in the flow', async () => {
      const [, name] = budget.nodes.find(([id]) => id === 'nypd');
      const spending = budget.nk
        .filter(([id]) => id === 'nypd')
        .reduce((sum, row) => sum + row[2][last], 0);
      await settle(() => chrome.click('#flow g[data-i="nypd"]'));
      assert.equal(await text('dh'), name);
      assert.equal(await text('dn'), billions(spending));
      assert.equal(
        await text('ds'),
        `${((spending / total(last)) * 100).toFixed(1)}% of the budget`,
      );
    });

    it('moves to an earlier year, and back, in prices of that year or of today', async () => {
      await settle(() => chrome.click('#years [data-y="0"]'));
      assert.equal(await text('hv'), billions(total(0)));
      await settle(() => chrome.click('#real'));
      assert.equal(await text('hv'), billions(total(0) * budget.defl[0]), 'adjusted for inflation');
      await settle(() => chrome.click('#real'));
      assert.equal(await text('hv'), billions(total(0)), 'adjustment switched off again');
    });

    it('has no comparison when the comparison year is Nothing', async () => {
      await choose('base', '-1');
      assert.equal(await text('b1'), '–');
      assert.equal(await text('b1l'), 'no comparison year');
      await choose('base', '0');
    });

    it('switches between spending by agency and by type', async () => {
      const pressed = (id) =>
        chrome.evaluate((key) => document.getElementById(key).ariaPressed, id);
      await settle(() => chrome.click('#vK'));
      assert.deepEqual([await pressed('vA'), await pressed('vK')], ['false', 'true']);
      await settle(() => chrome.click('#vA'));
      assert.deepEqual([await pressed('vA'), await pressed('vK')], ['true', 'false']);
    });

    it('plays through the years and pauses', async () => {
      await settle(() => chrome.click(`#years [data-y="${last}"]`));
      await settle(() => chrome.click('#play'));
      assert.equal(await chrome.evaluate(() => document.getElementById('play').ariaLabel), 'Pause');
      assert.equal(
        await text('h'),
        `Adopted city budget, fiscal ${budget.years[0]}`,
        'playing starts from the first year',
      );
      await settle(() => chrome.click('#play'));
      assert.equal(await chrome.evaluate(() => document.getElementById('play').ariaLabel), 'Play');
    });
  });

  describe('nonprofits', () => {
    const organizations = readSiteData('nonprofits/new-york');
    const FIRST = 0;
    const LAST = 9;
    const paid = (index) =>
      organizations.map((org) => org.p.reduce((sum, [, values]) => sum + values[index], 0));
    // An organization is listed once the city paid it at least $10,000 (figures are in thousands).
    const listed = (index) => paid(index).filter((amount) => amount >= 10);
    const sum = (values) => values.reduce((a, b) => a + b, 0);
    const rows = () =>
      chrome.evaluate(() =>
        [...document.querySelectorAll('#list .o')].map((row) => row.innerText.split('\n')[0]),
      );

    before(() => site.open('nonprofits'));

    it('totals what the city paid and how many organizations were paid', async () => {
      assert.equal(await text('nv'), billions(sum(listed(LAST)) / 1000));
      assert.equal(await text('nl'), `${number(listed(LAST).length)} organizations`);
      assert.equal(await text('n1'), change(sum(listed(LAST)), sum(listed(FIRST))));
    });

    it('finds an organization by name and opens its page', async () => {
      const name = organizations.find((org) => /^rising ground$/i.test(org.n)).n;
      await settle(() => chrome.type('#npq', name.toLowerCase()));
      assert.deepEqual(await rows(), [name]);
      await settle(() => chrome.click('#list [data-o]'));
      const heading = await chrome.evaluate(() => document.querySelector('#org h2').textContent);
      assert.match(heading, new RegExp(name));
    });

    it('says so when nothing matches', async () => {
      await settle(() => chrome.type('#npq', 'zzzz'));
      assert.equal(await text('list'), 'No matches.');
      await settle(() => chrome.type('#npq', ''));
      assert.ok((await rows()).length > 5, 'the list should come back when the search is cleared');
    });

    it('sorts by name and by money', async () => {
      const byMoney = await rows();
      await choose('nps', 'n');
      const byName = await rows();
      assert.notDeepEqual(byName, byMoney, 'sorting by name should change the order');
      const sorted = [...byName].sort((a, b) => a.localeCompare(b, 'en'));
      assert.deepEqual(byName, sorted, 'organizations in name order');
      await choose('nps', 'c');
      assert.deepEqual(await rows(), byMoney, 'City money is the first sort again');
    });
  });

  describe('cost per person', () => {
    const units = readSiteData('units');
    const school = units.find(({ k }) => k === 'sch');
    const FIRST_YEAR = 2017;

    before(() => site.open('cost-per-person'));

    it('prices a district school place in the chosen year', async () => {
      const at = (i) => `fiscal ${FIRST_YEAR + i}`;
      await choose('ub', '5');
      assert.equal(await text('uh'), `District school student, per year, ${at(5)}`);
      assert.equal(await text('uv'), `$${number(school.p[5] * school.f)}`);
      assert.equal(await text('ul'), `${number(school.q[5])} students`);
    });

    it('compares it with an earlier year, and has no comparison with the same year', async () => {
      await choose('ua', '3');
      assert.equal(await text('u1'), change(school.p[5], school.p[3]));
      await choose('ua', '5');
      assert.equal(await text('u1'), '–');
      assert.equal(await text('u1l'), 'no comparison year');
    });
  });

  describe('rearrests', () => {
    const releases = readSiteData('release');
    const judges = readSiteData('judges');
    // Rows: year, open cases (0 for none), charge, record, then arraigned, three kinds of release,
    // held, and the three rearrest counts.
    const rates = (year, { charge = -1, outcome = 0 } = {}) => {
      const sums = { open: [0, 0], closed: [0, 0] };
      for (const row of releases) {
        if (row[0] !== year || (charge >= 0 && row[2] !== charge)) continue;
        const group = row[1] > 0 ? sums.open : sums.closed;
        group[0] += row[9 + outcome];
        group[1] += row[5] + row[6] + row[7];
      }
      return [rate(...sums.open), rate(...sums.closed)];
    };
    const shown = async () => [await text('jv'), await text('j2')];
    const LAST_YEAR = Math.max(...releases.map((row) => row[0]));
    const FIRST_YEAR = Math.min(...releases.map((row) => row[0]));
    const rows = () =>
      chrome.evaluate(() => [...document.querySelectorAll('#jt .o')].map((row) => row.dataset.j));

    before(() => site.open('release'));

    it('compares rearrests with and without an open case', async () => {
      assert.deepEqual(await shown(), rates(LAST_YEAR));
    });

    it('narrows to a charge and a kind of rearrest', async () => {
      await choose('jc', '2');
      await choose('jo', '2');
      assert.deepEqual(await shown(), rates(LAST_YEAR, { charge: 2, outcome: 2 }));
      assert.equal(await text('jh'), 'Rearrested for a violent felony with a case already open');
    });

    it('moves to another year', async () => {
      await settle(() => chrome.click(`#jy [data-y="${FIRST_YEAR}"]`));
      assert.deepEqual(await shown(), rates(FIRST_YEAR, { charge: 2, outcome: 2 }));
    });

    it('lists the judges in name order', async () => {
      await choose('gs', 'n');
      const byName = [...judges].sort(
        (a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]),
      );
      assert.deepEqual(
        (await rows()).slice(0, 5),
        byName.slice(0, 5).map(([name]) => name),
      );
    });

    it('filters judges by borough and pages through them', async () => {
      const inBorough = judges.filter(([, , boroughs]) => boroughs.includes('Staten Island'));
      assert.ok(
        inBorough.length > 10,
        'the data should have more than a page of judges to test with',
      );
      await choose('gb', 'Staten Island');
      try {
        const names = new Set(inBorough.map(([name]) => name));
        assert.equal(await text('gn'), `1 to 10 of ${inBorough.length}`);
        assert.ok(
          (await rows()).every((name) => names.has(name)),
          'every judge listed sits in Staten Island',
        );
        await settle(() => chrome.click('#gm'));
        const second = Math.min(20, inBorough.length);
        assert.equal(await text('gn'), `11 to ${second} of ${inBorough.length}`);
      } finally {
        await choose('gb', '');
      }
    });

    it('searches for a judge and shows their record', async () => {
      const expected = judges.filter(([name]) => /pauley/i.test(name)).map(([name]) => name);
      assert.ok(expected.length > 0, 'the data should have a judge to search for');
      await settle(() => chrome.type('#gq', 'pauley'));
      assert.deepEqual(await rows(), expected);
      await settle(() => chrome.click('#jt .o'));
      const heading = await chrome.evaluate(() => document.querySelector('#gd h2').textContent);
      assert.match(heading, new RegExp(expected[0]));
      const note = await chrome.evaluate(() => document.querySelector('#gd .nt')?.textContent);
      assert.match(note ?? '', /isn’t a mark against a judge/, 'the caution stays with a judge');
    });
  });
});
