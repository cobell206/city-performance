// The page, package and documentation are published alongside the built city list.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import { CITY_IDS, readSiteData } from './support/site.mjs';

it('publishes the built city count and the number of participating districts', () => {
  const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  for (const [file, expected] of Object.entries({
    'site/index.html': 4,
    'README.md': 2,
    'docs/methods.md': 1,
    'package.json': 1,
  })) {
    const counts = [...read(file).matchAll(/\b(\d+) (?:largest )?US cities\b/g)];
    assert.equal(counts.length, expected, file);
    for (const [, count] of counts)
      assert.equal(Number(count), CITY_IDS.length, file + ' needs tools/update-count.mjs');
  }
  const { schools, sharedSchools } = readSiteData('cities');
  const tested = CITY_IDS.filter(
    (id) => !sharedSchools?.[id] && schools[id]?.test?.avg.at(-1) != null,
  );
  assert.ok(
    read('docs/methods.md').includes(
      `NAEP covers only ${tested.length} of the ${CITY_IDS.length} cities`,
    ),
  );
});
