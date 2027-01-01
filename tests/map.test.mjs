// The map view of a comparison: it opens first, draws the cities as towers, and steps aside for
// the rankings when the browser can't draw in 3D.
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { changedShare, decodePng, describePicture } from './support/pixels.mjs';
import { startBrowser } from './support/site.mjs';

const CANVAS = '.cm-view canvas';

describe('the map of a comparison', () => {
  let site;
  before(async () => {
    site = await startBrowser({ webgl: true });
  });
  after(() => site?.close());
  afterEach(() => assert.deepEqual(site.chrome.takeErrors(), [], 'errors in the page'));

  const settle = async () => {
    await site.chrome.waitFor(() => document.querySelector('.cm-view canvas'), {
      description: 'the map to appear',
      timeout: 30_000,
    });
    await site.chrome.waitUntilStill();
  };
  const openMap = async (address) => {
    await site.open(address);
    await settle();
  };
  const act = async (action) => {
    await action();
    await settle();
  };

  // The share of the map that changed between two pictures, and whether it looks the same.
  const looksSame = (first, second) => changedShare(first, second) < 0.003;

  /** A picture of the map, with what it holds. */
  const picture = async () => {
    // A pointer over a button would tint it.
    await site.chrome.moveTo(2, 2);
    const box = await site.chrome.evaluate(() => {
      scrollTo(0, 0);
      const { x, y, width, height } = document.querySelector('.cm-view').getBoundingClientRect();
      return { x, y, width, height };
    });
    const image = decodePng(await site.chrome.screenshot(box));
    return { image, ...describePicture(image) };
  };
  const state = () =>
    site.chrome.evaluate(() => ({
      shown: [...document.querySelectorAll('.cx-lay button')].map((button) => ({
        name: button.textContent,
        on: button.getAttribute('aria-pressed') === 'true',
        off: button.disabled,
        title: button.title,
      })),
      resetOff: document.querySelector('[data-do="reset"]')?.disabled,
      legend: [...document.querySelectorAll('.cm-key span')].map((span) => span.textContent),
      city: document.getElementById('cx-me').value,
      rankings: document.querySelectorAll('.cx-side').length,
    }));
  const legend = async () => (await state()).legend;

  it('opens on the map, with the rankings as the second choice', async () => {
    await openMap('compare/budget');
    const page = await state();
    assert.deepEqual(
      page.shown.map(({ name, on }) => [name, on]),
      [
        ['Map', true],
        ['Rankings', false],
      ],
    );
    assert.equal(page.rankings, 0, 'the rankings should not show');
    assert.equal(await site.chrome.evaluate(() => document.querySelector('.cm-wait')), null);
  });

  it('draws towers on the canvas', async () => {
    await openMap('compare/budget');
    const drawn = await picture();
    assert.ok(drawn.different > 0.08, `${drawn.different} of the map is not background`);
    assert.ok(drawn.colored > 0.004, `${drawn.colored} of the map is colored towers`);
  });

  it('chooses a city when its tower is clicked, in the menu, the figure and the strips', async () => {
    await openMap('compare/budget');
    const placeOf = async (id, name) => {
      await act(() => site.chrome.select('#cx-me', id));
      await site.chrome.waitFor(
        (text) => document.querySelector('.cm-tag')?.textContent.includes(text),
        {
          args: [name],
          description: `the label of ${name}`,
        },
      );
      // The label stands just above the top of the selected city's tower.
      return site.chrome.evaluate(() => {
        const { x, width, bottom } = document.querySelector('.cm-tag').getBoundingClientRect();
        return { x: x + width / 2, y: bottom + 8 + 14 };
      });
    };
    const omaha = await placeOf('omaha', 'Omaha');
    await act(() => site.chrome.select('#cx-me', 'seattle'));
    const figure = () =>
      site.chrome.evaluate(() => ({
        menu: document.getElementById('cx-me').value,
        name: document.querySelector('.cx-cs > span').textContent,
        figure: document.querySelector('.cx-no b').textContent,
        strip: document.querySelector('.cx-sp.at0 b').textContent,
      }));
    const before = await figure();
    assert.equal(before.menu, 'seattle');

    await site.chrome.moveTo(omaha.x, omaha.y);
    await site.chrome.waitFor(() => document.getElementById('tip').classList.contains('on'), {
      description: 'the hover card',
    });
    assert.match(
      await site.chrome.evaluate(() => document.getElementById('tip').textContent),
      /Omaha/,
    );

    await site.chrome.clickAt(omaha.x, omaha.y);
    await site.chrome.waitUntilStill();
    const after = await figure();
    assert.equal(after.menu, 'omaha');
    assert.equal(after.name, 'Omaha');
    assert.notEqual(after.figure, before.figure, 'the figure should be Omaha’s');
    assert.equal(after.strip, after.figure, 'the strip should show Omaha’s figure too');
  });

  it('redraws with the right legend for each kind of measure', async () => {
    await openMap('compare/budget');
    const totals = await legend();
    for (const group of ['Education', 'Health', 'Social services', 'Administration & other'])
      assert.ok(totals.includes(group), `total spending is split into ${group}`);
    const total = await picture();

    await act(() => site.chrome.select('#cx-0', 'g:edu'));
    const education = await legend();
    assert.ok(!education.includes('Education'), 'one group has one color and no bands');
    assert.ok(!looksSame((await picture()).image, total.image), 'the towers should change');

    await openMap('compare/homelessness');
    await act(() => site.chrome.select('#cx-0', 'chg'));
    const change = await legend();
    assert.deepEqual(change.slice(0, 2), ['Up', 'Down'], 'a change has towers up and down');

    await openMap('compare/schools');
    await act(() => site.chrome.select('#cx-0', 'score'));
    assert.ok(
      (await legend()).some((text) => /^Towers start at \d+/.test(text)),
      'test scores start above zero, and the legend says so',
    );
    await act(() => site.chrome.select('#cx-0', 'sp'));
    assert.ok(!(await legend()).some((text) => /^Towers start/.test(text)));
  });

  it('draws only the cities of a region', async () => {
    await openMap('compare/budget');
    await act(() => site.chrome.select('#cx-filter', 'All cities'));
    const everyone = await picture();
    const south = await site.chrome.evaluate(
      () =>
        [...document.querySelectorAll('#cx-filter option')].find((o) =>
          /^South/.test(o.textContent),
        ).value,
    );
    await act(() => site.chrome.select('#cx-filter', south));
    const region = await picture();
    assert.ok(region.colored > 0, 'some towers should stay');
    assert.ok(region.colored < everyone.colored * 0.7, `${region.colored} of ${everyone.colored}`);
    await act(() => site.chrome.select('#cx-filter', 'All cities'));
    const again = (await picture()).colored;
    assert.ok(Math.abs(again - everyone.colored) < everyone.colored * 0.1, 'the towers come back');
  });

  it('zooms with the buttons and goes home with reset', async () => {
    await openMap('compare/budget');
    await act(() => site.chrome.select('#cx-filter', 'All cities'));
    const home = await picture();
    assert.equal((await state()).resetOff, true, 'the view starts at home');
    await act(() => site.chrome.click('[data-do="in"]'));
    assert.equal((await state()).resetOff, false);
    const near = await picture();
    assert.ok(!looksSame(near.image, home.image), 'zooming in should change the picture');
    await act(() => site.chrome.click('[data-do="in"]'));
    await act(() => site.chrome.click('[data-do="reset"]'));
    assert.equal((await state()).resetOff, true, 'reset brings the view home');
    assert.ok(looksSame((await picture()).image, home.image), 'the picture should be as it was');
    await act(() => site.chrome.click('[data-do="in"]'));
    await act(() => site.chrome.click('[data-do="out"]'));
    assert.equal((await state()).resetOff, true, 'zooming out once undoes zooming in once');
  });

  it('turns and zooms with the keyboard', async () => {
    await openMap('compare/budget');
    await site.chrome.evaluate(() => document.querySelector('.cm-view').focus());
    const home = await picture();
    await act(() => site.chrome.press('ArrowLeft'));
    assert.equal((await state()).resetOff, false, 'an arrow key turns the map');
    assert.ok(!looksSame((await picture()).image, home.image), 'the picture should turn');
    await act(() => site.chrome.press('ArrowRight'));
    assert.equal((await state()).resetOff, true, 'the opposite arrow turns it back');
    await act(() => site.chrome.press('ArrowUp'));
    assert.equal((await state()).resetOff, false, 'up and down tilt it');
    await act(() => site.chrome.press('0'));
    assert.equal((await state()).resetOff, true, '0 resets the view');
    await act(() => site.chrome.press('+'));
    assert.equal((await state()).resetOff, false, 'plus zooms in');
    await act(() => site.chrome.press('-'));
    assert.equal((await state()).resetOff, true, 'minus zooms out');
  });

  it('switches to the rankings and back, and keeps the choice across topics', async () => {
    await openMap('compare/budget');
    await site.chrome.click('.cx-lay [data-layout="list"]');
    await site.chrome.waitUntilStill();
    let page = await state();
    assert.equal(page.shown.find((button) => button.on).name, 'Rankings');
    assert.equal(page.rankings, 2, 'the two rankings show');
    assert.equal(await site.chrome.evaluate((s) => document.querySelector(s), CANVAS), null);

    await site.open('compare/crime');
    assert.equal((await state()).rankings, 2, 'the rankings stay for the next topic');

    await act(() => site.chrome.click('.cx-lay [data-layout="map"]'));
    page = await state();
    assert.equal(page.rankings, 0);
    assert.ok((await picture()).colored > 0.004, 'the map should be drawn again');
    await openMap('compare/jail');
    assert.equal((await state()).shown.find((button) => button.on).name, 'Map');
  });

  it('fits a phone without scrolling sideways', async () => {
    await site.chrome.resize(390, 800);
    try {
      await openMap('compare/budget');
      const box = await site.chrome.evaluate(() => ({
        page: document.documentElement.scrollWidth,
        window: innerWidth,
        map: document.querySelector('.cm-view').getBoundingClientRect().width,
      }));
      assert.ok(box.page <= box.window, `the page is ${box.page} px wide in ${box.window}`);
      assert.ok(box.map > 300 && box.map <= box.window, `the map is ${box.map} px wide`);
      assert.ok((await picture()).colored > 0.002, 'the map should be drawn');
    } finally {
      await site.chrome.resize(1360, 900);
    }
  });
});

describe('the map when it can’t be drawn', () => {
  const started = [];
  after(() => Promise.all(started.map((site) => site.close())));

  async function start(script) {
    const site = await startBrowser({ webgl: true });
    started.push(site);
    if (script) await site.chrome.runBeforeLoad(script);
    return site;
  }
  const state = (site) =>
    site.chrome.evaluate(() => {
      const map = document.querySelector('.cx-lay [data-layout="map"]');
      return {
        rankings: document.querySelectorAll('.cx-side').length,
        canvas: Boolean(document.querySelector('.cm-view')),
        loading: Boolean(document.querySelector('.cm-wait')),
        off: map.disabled,
        title: map.title,
        pressed: document
          .querySelector('.cx-lay [aria-pressed="true"]')
          .getAttribute('data-layout'),
        requested: performance
          .getEntriesByType('resource')
          .map((entry) => entry.name)
          .filter((name) => /three\.js|map\.json/.test(name)),
      };
    });

  it('shows the rankings by themselves when the browser has no WebGL', async () => {
    const site = await start(`const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return /webgl/.test(type) ? null : getContext.call(this, type, ...rest);
      };`);
    await site.open('compare/budget');
    const page = await state(site);
    assert.equal(page.rankings, 2, 'the rankings should show');
    assert.equal(page.canvas, false);
    assert.equal(page.loading, false, 'no card should be left loading');
    assert.equal(page.off, true);
    assert.match(page.title, /3D/);
    assert.equal(page.pressed, 'list');
    assert.deepEqual(page.requested, [], 'the 3D library should not be fetched');
    assert.deepEqual(site.chrome.takeErrors(), []);
    // The topics keep showing the rankings.
    await site.open('compare/crime');
    assert.equal((await state(site)).rankings, 2);
  });

  it('shows the rankings by themselves when the map file fails to load', async () => {
    const site = await start(`const fetchIt = window.fetch;
      window.fetch = (input, ...rest) =>
        String(input?.url ?? input).includes('map.json')
          ? Promise.reject(new TypeError('offline'))
          : fetchIt(input, ...rest);`);
    await site.open('compare/budget');
    await site.chrome.waitFor(() => document.querySelectorAll('.cx-side').length === 2, {
      description: 'the rankings to take over',
      timeout: 30_000,
    });
    await site.chrome.waitUntilStill();
    const page = await state(site);
    assert.equal(page.loading, false);
    assert.equal(page.off, true);
    assert.match(page.title, /could not be loaded/);
    assert.equal(page.pressed, 'list');
    assert.deepEqual(site.chrome.takeErrors(), []);
  });

  it('asks for the 3D library only on a comparison that shows the map', async () => {
    const site = await start();
    await site.open('seattle/budget');
    const requests = () =>
      site.chrome.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map((entry) => entry.name)
          .filter((name) => /vendor|map\.json/.test(name)),
      );
    assert.deepEqual(await requests(), [], 'a city page needs no map');
    await site.open('compare/budget');
    await site.chrome.waitFor(() => document.querySelector('.cm-view canvas'), {
      timeout: 30_000,
      description: 'the map',
    });
    const names = (await requests()).join(' ');
    assert.match(names, /three\.js/);
    assert.match(names, /map\.json/);
    assert.deepEqual(site.chrome.takeErrors(), []);
  });
});
