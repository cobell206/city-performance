// Project the model with the page's camera. No browser or GPU needed.
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Vector3 } from '../site/vendor/three.js';
import { ARROW_TURNS, phoneLabel, ZOOM_STEP } from '../site/js/compare/map/controls.js';
import { createOrbit, mapBounds, pickTower } from '../site/js/compare/map/camera.js';
import { CITY_IDS, readSiteData } from './support/site.mjs';

const map = readSiteData('map');
const { items, money } = readSiteData('cities');
const totals = CITY_IDS.map((id) => items.reduce((sum, [key]) => sum + money[id].v[key].at(-1), 0));
const tallest = Math.max(...totals);
const heights = Object.fromEntries(CITY_IDS.map((id, i) => [id, (10 * totals[i]) / tallest]));
const points = mapBounds(map)(heights);

it('fits every slab and roof through a full turn at both tilt limits', () => {
  const orbit = createOrbit();
  const point = new Vector3();
  for (const tilt of [-2, 2]) {
    orbit.turn(0, tilt);
    for (let i = 0; i < 16; i++) {
      orbit.turn(Math.PI / 8, 0);
      for (const aspect of [1, 2.3]) {
        orbit.fit(points, aspect);
        for (const p of points) {
          point.set(...p).project(orbit.camera);
          assert.ok(Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1);
        }
      }
    }
  }
});

for (const [width, height] of [
  [840, 610],
  [350, 300],
]) {
  it(`picks the opening towers at ${width} × ${height}`, (t) => {
    function missed(ids, turn, zoom = false) {
      const orbit = createOrbit();
      if (turn) orbit.turn(...turn);
      if (zoom) orbit.zoomTo(ZOOM_STEP, map.cities['new-york'])(1);
      orbit.fit(points, width / height);
      const half = map.tower / 2;
      // Reserve 150 by 26 pixels for the opening name and total.
      const towers = projected(orbit.camera, width, height);
      const selected = towers['new-york'];
      const { x: center, bottom } =
        width < 600 && !zoom
          ? phoneLabel(selected, Object.values(towers), width, height, 150, 26)
          : {
              x: Math.min(width - 81, selected.top[0]),
              bottom: selected.top[1] - 8 - (width < 600 ? 34 / orbit.zoom : 0),
            };
      // Search only the rectangle enclosing each projected tower. A single
      // unobstructed CSS pixel counts as reachable, even on a side face.
      function reachable(id) {
        const [x, y] = map.cities[id];
        const xs = [];
        const ys = [];
        for (const dx of [-half, half]) {
          for (const dy of [-half, half]) {
            for (const z of [0, heights[id]]) {
              const p = new Vector3(x + dx, y + dy, z).project(orbit.camera);
              xs.push(((1 + p.x) * width) / 2);
              ys.push(((1 - p.y) * height) / 2);
            }
          }
        }
        for (
          let i = Math.max(0, Math.ceil(Math.min(...xs)));
          i < width && i <= Math.max(...xs);
          i++
        ) {
          for (
            let j = Math.max(0, Math.ceil(Math.min(...ys)));
            j < height && j <= Math.max(...ys);
            j++
          ) {
            if (Math.abs(i - center) <= 75 && j >= bottom - 26 && j <= bottom) continue;
            if (width > 640 && i >= width - 54 && j >= height - 130) continue;
            if (
              pickTower(
                orbit.camera,
                map,
                heights,
                CITY_IDS,
                (2 * i) / width - 1,
                1 - (2 * j) / height,
              ) === id
            )
              return true;
          }
        }
        return false;
      }
      return ids.filter((id) => !reachable(id));
    }
    const hidden = missed(CITY_IDS);
    t.diagnostic(`${hidden.length} of ${CITY_IDS.length} hidden: ${hidden.join(', ') || 'none'}`);
    for (const id of ['anchorage', 'honolulu']) assert.ok(!hidden.includes(id), id);
    if (width === 840) assert.ok(hidden.length <= 0.12 * CITY_IDS.length);
    let blocked = hidden;
    for (const turn of Object.values(ARROW_TURNS)) blocked = missed(blocked, turn);
    assert.deepEqual(
      missed(blocked, null, true),
      [],
      'still hidden after trying each single action',
    );
  });
}

function projected(camera, width, height) {
  return Object.fromEntries(
    CITY_IDS.map((id) => {
      const at = (z) => {
        const point = new Vector3(...map.cities[id], z).project(camera);
        return [((point.x + 1) * width) / 2, ((1 - point.y) * height) / 2];
      };
      return [id, { top: at(heights[id]), foot: at(0) }];
    }),
  );
}

const crowded = [
  'jacksonville',
  'miami',
  'tampa',
  'orlando',
  'st-petersburg',
  'port-st-lucie',
  'cape-coral',
  'los-angeles',
  'long-beach',
  'anaheim',
  'santa-ana',
  'irvine',
  'riverside',
  'san-diego',
  'chula-vista',
  'bakersfield',
].filter((id) => CITY_IDS.includes(id));

it('keeps Florida and Southern California selectable and their phone labels clear', (t) => {
  const height = 300;
  for (const width of [280, 320, 350, 390, 430]) {
    const orbit = createOrbit();
    orbit.fit(points, width / height);
    const towers = projected(orbit.camera, width, height);
    const labelWidth = 210,
      labelHeight = 28;
    const edges = [];
    const half = map.tower / 2;
    for (const city of CITY_IDS) {
      const [x, y] = map.cities[city];
      for (const u of [-half, half])
        for (const v of [-half, half])
          for (const z of [0, heights[city]]) {
            const p = new Vector3(x + u, y + v, z).project(orbit.camera);
            edges.push(((1 - p.y) * height) / 2);
          }
    }
    let minimum = Infinity;
    for (const id of crowded) {
      const selected = towers[id];
      const tag = phoneLabel(
        selected,
        Object.values(towers),
        width,
        height,
        labelWidth,
        labelHeight,
      );
      const left = tag.x - labelWidth / 2;
      const top = tag.bottom - labelHeight;
      assert.ok(left >= 0 && left + labelWidth <= width && top >= 0 && tag.bottom <= height, id);
      assert.ok(tag.under ? top > Math.max(...edges) : tag.bottom < Math.min(...edges), id);
      const tip = tag.under ? selected.foot : selected.top;
      assert.ok(Math.abs(tag.x + tag.shift - tip[0]) < 0.01);
      assert.ok(
        Math.abs((tag.under ? top - tag.stem - 8 : tag.bottom + tag.stem + 8) - tip[1]) < 0.01,
      );
      // Count direct hits before applying the larger touch tolerance.
      let hits = 0;
      const [x, y] = selected.top;
      for (let i = Math.floor(x) - 6; i <= x + 6; i++) {
        for (let j = Math.floor(y) - 6; j <= selected.foot[1] + 6; j++) {
          if (
            pickTower(
              orbit.camera,
              map,
              heights,
              CITY_IDS,
              (2 * i) / width - 1,
              1 - (2 * j) / height,
            ) === id
          )
            hits++;
        }
      }
      assert.ok(hits > 0, `${id} at ${width}px`);
      minimum = Math.min(hits, minimum);
    }
    t.diagnostic(`${width}px: ${crowded.length} cities, smallest target ${minimum} square pixels`);
  }
});
