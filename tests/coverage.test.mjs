// Exercise the comparison data and page markup without a browser.
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { CITY_IDS, readSiteData } from './support/site.mjs';

const data = readSiteData('cities');
globalThis.fetch = async () => ({ ok: true, json: async () => data });
globalThis.addEventListener = () => {};
globalThis.location = { hash: '#compare/budget' };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.MutationObserver = globalThis.ResizeObserver = class {
  observe() {}
};
globalThis.document = {
  getElementById: () => ({}),
  createElement: () => ({ getContext: () => ({}) }),
};
globalThis.innerWidth = 1360;

const { currentPage, emptyTopic, views } = await import('../site/js/router.js');
const { prepareTopic } = await import('../site/js/compare/page.js');
const { chooseCity } = await import('../site/js/compare/selection.js');
const { statistics, tiedCities } = await import('../site/js/compare/statistics.js');
const { towersFor } = await import('../site/js/compare/map.js');
const { tile } = await import('../site/js/compare/tile.js');
const { median } = await import('../site/js/lib/math.js');
const { hover } = await import('../site/js/lib/ui.js');
const { formatNumber } = await import('../site/js/lib/format.js');
const { YEAR_COUNT, FIRST_YEAR } = await import('../site/js/jail.js');
const { prices } = await import('../site/js/observations.js');
const { crime } = await import('../site/js/compare/crime.js');
const { homelessness } = await import('../site/js/compare/homelessness.js');
const { costs } = await import('../site/js/compare/costs.js');
const { schools } = await import('../site/js/compare/schools.js');
const { budget } = await import('../site/js/compare/budget.js');
const { jailTopic } = await import('../site/js/compare/jail.js');
for (const topic of ['crime', 'schools', 'jail', 'budget', 'homelessness'])
  await import('../site/js/city/' + topic + '.js');

it('counts each district and transit agency once, even for ties', () => {
  for (const topic of [prepareTopic('schools', schools), prepareTopic('costs', costs)]) {
    for (const measure of topic.menu) {
      const transit = measure.group === 'Transit';
      const owners = transit ? data.sharedTransit : data.sharedSchools;
      if (measure.group === 'Average pay') continue;
      for (const [city, owner] of Object.entries(owners || {})) {
        assert.equal(measure.value(city), measure.value(owner));
        if (measure.value(owner) == null) continue;
        assert.ok(!statistics(measure).ranked.includes(city));
        assert.ok(towersFor(measure)[city].every(([, color]) => color.includes('faded')));
        assert.ok(!tiedCities(measure, owner).includes(city));
        assert.deepEqual(tiedCities(measure, city), []);
        chooseCity(city);
        const hasRail = data.prices.find(({ k }) => k === 'rail').v[city]?.some((v) => v != null);
        const prefix = transit
          ? hasRail
            ? 'same transit as '
            : 'same buses as '
          : 'same schools as ';
        assert.ok(tile(topic, measure).includes(prefix + new Map(data.order).get(owner)));
      }
    }
  }
  for (const id of Object.keys(data.sharedSchools || {})) {
    if (data.schools[id].test)
      assert.doesNotMatch(views.city.schools.html({ id }), /skips the test|do not take part/);
  }
});

it('shows old prices with their year and omits them from ranks and medians', () => {
  const topic = prepareTopic('costs', costs);
  for (const series of data.prices) {
    const year = (id) => series.y0 + series.v[id].findLastIndex((v) => v != null);
    const newest = Math.max(
      ...CITY_IDS.filter((id) => series.v[id].some((v) => v != null)).map(year),
    );
    const info = prices[series.k];
    const measure = topic.by[series.k];
    const included = [];
    for (const id of CITY_IDS) {
      if (info.value(id) == null) continue;
      assert.equal(info.year(id), year(id));
      if (!measure || measure.value(id) == null) continue;
      const duplicate =
        measure.group === 'Transit'
          ? data.sharedTransit?.[id]
          : measure.group === 'Schools' && data.sharedSchools?.[id];
      if (!duplicate && newest - year(id) <= 3) included.push(id);
      if (newest - year(id) > 3) {
        chooseCity(id);
        assert.ok(tile(topic, measure).includes(', ' + year(id) + '</h1>'));
      }
    }
    if (!measure) continue;
    assert.deepEqual(new Set(statistics(measure).ranked), new Set(included));
    assert.equal(statistics(measure).median, median(included.map(measure.value)));
  }
});

it('opens the crime headline and table on the latest complete local year', () => {
  for (const id of CITY_IDS) {
    const crime = data.crime[id];
    if (!crime?.v || id === 'new-york') continue;
    const last = crime.pop.findLastIndex((_, k) =>
      data.offenses.every(([key]) => crime.v[key][k] != null),
    );
    if (last < 0) continue;
    const year = crime.y0 + last;
    const html = views.city.crime.html({ id });
    assert.ok(html.includes('Major crimes reported, ' + year + '</h1>'), id);
    assert.ok(html.includes('<span>' + year + '</span>'), id);
    if (year <= 2019) assert.doesNotMatch(html.split('class="cc-rows"')[0], /since 2019/i);
  }
});

it('shows the state role in the budget instead of ranking a zero', () => {
  if (!CITY_IDS.includes('honolulu')) return;
  chooseCity('honolulu');
  const topic = prepareTopic('budget', budget);
  assert.match(tile(topic, topic.by['i:schools']), /State-run/);
  assert.ok(tile(topic, topic.by.total).includes(data.noRank.honolulu.note));
  assert.match(views.city.budget.html({ id: 'honolulu' }), /State-run/);
});

it('keeps an empty jail record on its own page and out of rankings', () => {
  const id = CITY_IDS.find((city) => !data.jail[city]?.pop?.some((v) => v != null)) || 'seattle';
  const original = data.jail[id];
  data.jail[id] = {};
  try {
    location.hash = '#' + id + '/jail';
    assert.deepEqual(currentPage(), { id, topic: 'jail' });
    assert.match(emptyTopic(id, 'jail'), /data-empty.*<p>.+<\/p>/);
    chooseCity(id);
    const topic = prepareTopic('jail', jailTopic);
    for (const key of ['rate', 'chg']) assert.match(tile(topic, topic.by[key]), /No data/);
  } finally {
    data.jail[id] = original;
  }
});

// Exercise the actual SVG and pointer handler without a browser.
function jailChart(t, id, width) {
  const svg = {
    clientWidth: width,
    style: {},
    setAttribute() {},
    querySelector: () => ({ setAttribute() {} }),
    getBoundingClientRect: () => ({ left: 0 }),
  };
  t.mock.method(document, 'getElementById', () => svg);
  const show = t.mock.method(hover, 'show', () => {});
  const root = { querySelector: () => null, querySelectorAll: () => [] };
  const html = views.city.jail.html({ id });
  views.city.jail.ready({ id, root });
  const [, left, span] = svg.innerHTML.match(/<rect x="([\d.]+)" width="([\d.]+)"/);
  function inspect(k) {
    svg.onpointermove({ clientX: Number(left) + (span * k) / (YEAR_COUNT - 1) });
    return show.mock.calls.at(-1).arguments[0];
  }
  return { html, chart: svg.innerHTML, inspect };
}

function otherJails(id) {
  const shared = { ...data.sharedArea, ...data.sharedJail };
  return CITY_IDS.filter(
    (city) =>
      !shared[city] && city !== (shared[id] || id) && data.jail[city]?.rate?.some((v) => v != null),
  );
}

for (const [id, width] of [
  ['chicago', 720],
  ['long-beach', 310],
]) {
  it(`draws one median and middle half for the other jails on ${id}`, (t) => {
    const others = otherJails(id);
    const { html, chart, inspect } = jailChart(t, id, width);
    assert.ok(html.includes('Median of the other ' + others.length));
    assert.match(html, /Middle half/);
    assert.equal(chart.match(/class="band"/g)?.length, 1);
    assert.equal(chart.match(/class="g"/g)?.length, 1);
    assert.match(chart, /class="o"/);
    assert.match(chart, /class="my"/);
    assert.equal((chart.match(/class="d"/g) || []).length, data.jail[id].day.length);
    assert.doesNotMatch(chart, /NaN|undefined|Infinity/);
    for (let k = 0; k < YEAR_COUNT; k++) {
      const rates = others.map((city) => data.jail[city].rate[k]).filter((v) => v != null);
      const tip = inspect(k);
      assert.ok(tip.label.startsWith(String(FIRST_YEAR + k)));
      assert.ok(tip.rows.some(([, label]) => label === 'Mayor'));
      const row = tip.rows.find(([, label]) => label.startsWith('Median'));
      if (rates.length < 10) assert.equal(row, undefined);
      else
        assert.deepEqual(row.slice(1), [
          'Median of the other ' + rates.length,
          formatNumber(median(rates)),
        ]);
    }
    for (const [year, , , , rate] of data.jail[id].day) {
      const tip = inspect(year - FIRST_YEAR);
      assert.match(tip.label, /Count on one day/);
      assert.equal(tip.value, formatNumber(rate));
    }
  });
}

it('breaks the jail band below ten peers and shows an isolated year with ten', (t) => {
  const id = 'long-beach';
  const others = otherJails(id);
  const original = data.jail;
  data.jail = structuredClone(original);
  t.after(() => {
    data.jail = original;
  });
  for (const [k, limit] of [
    [3, 9],
    [4, 10],
    [5, 9],
  ]) {
    const reporting = others.filter((city) => data.jail[city].rate[k] != null);
    for (const city of reporting.slice(limit)) data.jail[city].rate[k] = null;
  }
  const { chart, inspect } = jailChart(t, id, 720);
  assert.equal(chart.match(/<path class="band"/g)?.length, 2);
  assert.match(chart, /<rect class="band"/);
  assert.match(chart, /<circle [^>]*class="g"/);
  for (const k of [3, 5]) {
    const tip = inspect(k);
    assert.deepEqual(
      tip.rows.map(([, label]) => label),
      ['Mayor'],
    );
    assert.equal(tip.value, formatNumber(data.jail[id].rate[k]));
  }
  const rates = others
    .map((city) => data.jail[city].rate[4])
    .filter((v) => v != null)
    .sort((a, b) => a - b);
  const low = (3 * rates[2] + rates[3]) / 4;
  const high = (rates[6] + 3 * rates[7]) / 4;
  const { rows } = inspect(4);
  assert.equal(rows[0][1], 'Median of the other 10');
  assert.deepEqual(rows[1].slice(1), ['Middle half', formatNumber(low) + '–' + formatNumber(high)]);
});

it('explains absent figures and keeps sources on empty topics', () => {
  const sources = readSiteData('sources');
  for (const [id, name, definition, key, phrase] of [
    ['anchorage', 'jail', jailTopic, 'rate', 'jails and prisons together'],
    ['corpus-christi', 'homelessness', homelessness, 'per', '213 other Texas counties'],
    ['honolulu', 'schools', schools, 'pup', 'whole state'],
  ]) {
    if (!CITY_IDS.includes(id)) continue;
    assert.ok(sources.c[id]?.[name + '.total']);
    assert.ok(emptyTopic(id, name).includes('data-src="' + name + '.total"'));
    chooseCity(id);
    const topic = prepareTopic(name, definition);
    const html = tile(topic, topic.by[key]);
    assert.match(html, /No data/);
    assert.ok(html.includes(phrase));
  }
});

it('keeps counts but never compares reports across the Jersey City audit', () => {
  const id = 'jersey-city';
  if (!CITY_IDS.includes(id)) return;
  assert.equal(data.crime[id].crimeStart, 2025);
  const html = views.city.crime.html({ id });
  assert.match(html, /audit found errors/);
  for (const year of [2019, 2024]) assert.ok(html.includes('–</strong> <span>since ' + year));
  assert.ok(html.includes('<g opacity=".4">'));
  assert.ok(html.includes('Since 2024'));
  assert.ok((html.match(/title="An audit found errors/g) || []).length >= 12);
  chooseCity(id);
  const topic = prepareTopic('crime', crime);
  for (const measure of topic.menu.filter((m) => m.crimeCounts)) {
    assert.ok(measure.value(id) > 0);
    assert.equal(measure.change.forCity(id).text, '–');
    assert.equal(measure.trend.value(id, 2025), null);
    assert.match(tile(topic, measure), /audit found errors/);
  }
  assert.ok(topic.by.off.value(id) > 0);
});

it('puts police caveats with reported counts only', () => {
  const topic = prepareTopic('crime', crime);
  const warning = 'Police counts differ, see notes.';
  for (const id of [
    'boston',
    'mesa',
    'raleigh',
    'las-vegas',
    'newark',
    'chandler',
    'seattle',
    'st-louis',
  ]) {
    if (!CITY_IDS.includes(id)) continue;
    const flagged = !['seattle', 'st-louis'].includes(id);
    assert.equal(!!data.crime[id].policeCountsDiffer, flagged);
    assert.equal(views.city.crime.html({ id }).split('class="ly"')[0].includes(warning), flagged);
    chooseCity(id);
    assert.equal(tile(topic, topic.by.all).includes(warning), flagged);
    assert.ok(!tile(topic, topic.by.off).includes(warning));
  }
});

it('dates each school observation and lists all previous full homeless counts', () => {
  const topic = prepareTopic('schools', schools);
  const counts = homelessness.notes.find((s) => s.includes('last had full counts'));
  for (const [id, name] of data.order) {
    chooseCity(id);
    const school = data.schools[id];
    for (const [key, year] of [
      ['pup', school?.pupilsYear],
      ['pov', 2013 + (school?.poverty || []).findLastIndex((v) => v != null)],
    ]) {
      const measure = topic.by[key];
      if (measure.value(id) == null) continue;
      assert.equal(measure.yearLabel(id), year);
      assert.ok(tile(topic, measure).includes(', ' + year + '</h1>'));
    }
    if (data.homeless[id]?.rows?.findLast((row) => row[2] != null)?.[0] === 2024)
      assert.ok(counts.includes(name), id);
  }
});

function offenseMarkup(table, key) {
  const index = table.rows.findIndex((row) => row.key === key);
  assert.ok(index >= 0);
  const rows = table.html.split('<div class="cc-r">');
  return rows[index + 1].split('</div>')[0];
}

it('withholds only the disputed 2024 changes, including reversed totals', async () => {
  const { offenseTable } = await import('../site/js/city/crime/table.js');
  const topic = prepareTopic('crime', crime);
  const withheld = {
    madison: ['ALL', 'ROB', 'LAR'],
    lexington: ['HOM'],
    chandler: ['HOM'],
    irvine: ['ASS'],
    pittsburgh: ['ALL', 'LAR', 'RPE'],
    lincoln: ['RPE'],
    honolulu: ['RPE'],
    newark: ['RPE'],
    buffalo: ['ASS', 'BUR'],
    richmond: ['ALL', 'ROB', 'ASS', 'RPE', 'LAR'],
    toledo: ['ROB'],
  };
  for (const [id, keys] of Object.entries(withheld)) {
    const record = data.crime[id];
    assert.equal(record.crimeStart, undefined);
    assert.deepEqual(new Set(record.omitChange.map((v) => v.offense)), new Set(keys));
    chooseCity(id);
    const html = views.city.crime.html({ id });
    const header = html.split('class="ly"')[0];
    assert.equal(header.includes('–</strong> <span>since 2024'), keys.includes('ALL'), id);
    assert.ok(!header.includes('–</strong> <span>since 2019'), id);
    assert.ok(header.indexOf('Police counts differ') > header.indexOf('class="ld"'));
    const current = offenseTable(id, record, {}, 2025 - record.y0);
    const previous = offenseTable(id, record, {}, 2024 - record.y0);
    for (const { offense, reason, since } of record.omitChange) {
      assert.equal(since, 2024);
      assert.ok(html.includes(reason), id);
      assert.ok(!previous.html.includes(reason));
      if (offense !== 'ALL') {
        const row = offenseMarkup(current, offense);
        assert.ok(row.includes('class="cc-f" title="' + reason + '"'), id);
      }
      const m = topic.by[offense === 'ALL' ? 'all' : offense];
      if (!m) continue;
      assert.ok(statistics(m).ranked.includes(id));
      assert.ok(tile(topic, m).includes(reason));
      assert.deepEqual(m.trend.breaks(id), [2025]);
      if (m.trend.value(id, 2019) != null) {
        assert.notEqual(m.change.forCity(id).text, '–');
        assert.ok(Number.isFinite(m.trend.value(id, 2025)));
      }
    }
  }
});

it('keeps the rate and other years when the 2019 comparison is withheld', async () => {
  const id = 'toledo';
  const entry = data.crime[id].omitChange[0];
  const topic = prepareTopic('crime', crime);
  const measure = topic.by[entry.offense];
  const rate = measure.value(id);
  const before = measure.trend.value(id, 2024);
  const other = topic.by.all.change.forCity(id);
  const since = entry.since;
  try {
    entry.since = 2019;
    chooseCity(id);
    assert.equal(measure.value(id), rate);
    assert.ok(statistics(measure).ranked.includes(id));
    assert.equal(measure.change.forCity(id).text, '–');
    assert.equal(measure.change.forCity(id).why, entry.reason);
    assert.equal(measure.trend.value(id, 2025), null);
    assert.equal(measure.trend.value(id, 2024), before);
    assert.deepEqual(topic.by.all.change.forCity(id), other);
    assert.match(tile(topic, measure), /– since 2019/);
    const { offenseTable } = await import('../site/js/city/crime/table.js');
    const table = offenseTable(id, data.crime[id], {}, 2025 - data.crime[id].y0);
    const row = offenseMarkup(table, entry.offense);
    assert.ok(row.includes('<b title="' + entry.reason + '"'));
    assert.doesNotMatch(row, /stroke="var\(--(?:low|hea)\)"/);
  } finally {
    entry.since = since;
  }
});

it('withholds the violent-crime change only where disputed components make up half of it', async () => {
  const { crimeMeasure, violentChangeReason } = await import('../site/js/compare/crime.js');
  const measure = crimeMeasure('vio', 'Violent crime');
  const withheld = (since) => CITY_IDS.filter((id) => violentChangeReason(id, since, 2025)).sort();
  assert.deepEqual(withheld(2019), ['jersey-city', 'port-st-lucie']);
  assert.deepEqual(withheld(2024), ['buffalo', 'irvine', 'jersey-city', 'richmond']);
  for (const id of ['toledo', 'madison', 'lexington', 'chandler'])
    assert.equal(withheld(2024).includes(id), false, id);
  for (const id of ['port-st-lucie', 'irvine', 'buffalo', 'richmond']) {
    const since = id === 'port-st-lucie' ? 2019 : 2024;
    const why = violentChangeReason(id, since, 2025);
    assert.ok(
      data.crime[id].omitChange.some((item) => item.reason === why),
      id,
    );
    chooseCity(id);
    if (since === 2019) {
      assert.equal(measure.change.forCity(id).text, '–');
      assert.equal(measure.trend.value(id, 2025), null);
    } else {
      assert.deepEqual(measure.trend.breaks(id), [2025]);
      assert.ok(measure.previousOmission(id).includes(why));
    }
  }
  assert.deepEqual(crimeMeasure('vio', 'Violent crime').trend.breaks('toledo'), []);
});

it('breaks a level median where many districts join, comparing with the previous plotted year', async () => {
  const { series } = await import('../site/js/compare/trend.js');
  chooseCity('chicago');
  const topic = prepareTopic('schools', schools);
  for (const key of ['score', 'basic']) {
    const data = series(topic.by[key].trend);
    assert.ok(data.counts[data.years.indexOf(2009)] > data.counts[data.years.indexOf(2007)] * 1.15);
    assert.ok(data.medianBreaks.includes(2009), key);
  }
  // Yearly level trends keep their breaks, except where the year before had no median.
  const level = [costs, schools].flatMap((definition) =>
    prepareTopic('costs', definition).measures.filter((m) => m.trend?.level),
  );
  assert.ok(level.length > 2);
  for (const measure of level) {
    const now = series(measure.trend);
    const before = now.years.filter(
      (_, i) => i > 0 && now.medians[i - 1] != null && now.counts[i] > now.counts[i - 1] * 1.15,
    );
    for (const year of before) assert.ok(now.medianBreaks.includes(year), measure.key);
    if (!measure.test)
      assert.ok(
        now.medianBreaks.every((y) => before.includes(y) || y === 2019),
        measure.key,
      );
  }
});

it('gives a true reason for each missing debt figure', async () => {
  const { missingReason } = await import('../site/js/compare/values.js');
  const measure = prepareTopic('budget', budget).by.debt;
  const reason = (id) => missingReason('budget', measure, id);
  assert.match(reason('port-st-lucie'), /two development districts that have debt/);
  assert.match(reason('louisville'), /not clear whether the balances include debt/);
  for (const [id] of data.order) {
    if (measure.value(id) == null)
      assert.doesNotMatch(reason(id), /^The reported balance differs/, id);
  }
});

it('puts every city in exactly one group of the city menu', async () => {
  const { cityOptions } = await import('../site/js/lib/city-menu.js');
  const html = cityOptions('');
  for (const [id, name] of data.order) {
    assert.equal(html.split('value="' + id + '"').length - 1, 1, id);
    assert.match(name, /^[A-Z]/, id);
  }
  assert.equal(html.split('<option').length - 1, data.order.length);
});

it('ends the poverty chart on the latest observation without extending spending', async () => {
  const { povertySeries, spendingSeries, yearlyValues } =
    await import('../site/js/city/schools/data.js');
  const { drawYearly } = await import('../site/js/city/schools/timeline.js');
  const id = 'madison';
  const [own, peers] = yearlyValues(id, povertySeries);
  assert.equal(own.at(-1), data.schools[id].poverty.at(-1));
  assert.equal(own.length, 13);
  assert.ok(Number.isFinite(peers.at(-1)));
  assert.equal(spendingSeries(id).length, 12);
  const trend = prepareTopic('schools', schools).by.pov.trend;
  assert.equal(trend.lastYear, 2025);
  assert.equal(trend.value(id, 2025), own.at(-1));
  const svg = {
    clientWidth: 340,
    parentElement: { clientHeight: 245 },
    style: {},
    setAttribute() {},
    querySelector() {
      return {};
    },
  };
  drawYearly({ querySelector: (key) => (key === '#cs-po' ? svg : null) }, id);
  assert.match(svg.innerHTML, />2025<\/text>/);
});

it('describes the local survey years, services and repeated outside counts', () => {
  const page = (id) => views.city.homelessness.html({ id });
  assert.match(page('greensboro'), /2024 and 2025 recorded 234 people outside/);
  assert.doesNotMatch(page('greensboro'), /No bed figures are available for 2013/);
  assert.match(page('seattle'), /No bed figures are available for 2013/);
  assert.match(page('seattle'), /reused earlier outside counts in [^<]*2025/);
  assert.match(page('lubbock'), /Only the 2025 count/);
  assert.doesNotMatch(
    page('lubbock').split('<ul class="notes">')[1],
    /2013|2016|2021|2019|System Performance Measures/,
  );
  assert.doesNotMatch(page('lubbock'), /Since 2019/);
  for (const id of ['las-vegas', 'henderson', 'north-las-vegas']) {
    assert.match(page(id), /projection error inflated the 2023 veteran count/);
    assert.ok(data.hmore[id].groups.veterans[2023 - 2007] > 0);
  }
});

it('explains a late school start without using another year as 2019', () => {
  chooseCity('toledo');
  for (const [id, definition, key] of [
    ['schools', schools, 'sp'],
    ['costs', costs, 'school'],
  ]) {
    const topic = prepareTopic(id, definition);
    const html = tile(topic, topic.by[key]);
    assert.match(html, /– since 2019/);
    assert.match(html, /starts in 2022/);
  }
});

it('only explains the drop in trips for cities with bus figures', async () => {
  const { notes } = await import('../site/js/city/costs/notes.js');
  const bus = data.prices.find(({ k }) => k === 'bus');
  for (const id of CITY_IDS) {
    assert.equal(notes(id).join(' ').includes('Trips fell'), bus.v[id].some(Number.isFinite), id);
  }
});

it('labels the jail change with Boise’s first comparable year', () => {
  const topic = prepareTopic('jail', jailTopic);
  chooseCity('boise');
  assert.equal(topic.by.rate.change.forCity('boise').year, 2021);
  assert.equal(topic.by.chg.yearLabel('boise'), 'since 2021');
  assert.match(tile(topic, topic.by.chg), /since 2021/);
  assert.doesNotMatch(tile(topic, topic.by.chg), /since 2019/i);
});
