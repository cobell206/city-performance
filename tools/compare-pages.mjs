// Compares two copies of the site, address by address, to check that a refactoring changed nothing
// a visitor can see: the markup, every element's computed style and box, and the same again after
// operating each control.
//
// Usage: node tools/compare-pages.mjs <site-before> <site-after> [options]
//   --widths=1440,390     window widths to compare at
//   --filter=<regex>      only the addresses that match, such as "^seattle/" or "compare"
//   --controls=60         controls to operate on each page (0 compares the pages as loaded)
//   --show=6              differences to describe in full
// <site-before> and <site-after> are folders that hold an index.html. The exit code is 1 when
// the copies differ. Chrome is found as described in tests/support/chrome.mjs.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { Chrome } from '../tests/support/chrome.mjs';
import { allAddresses } from '../tests/support/site.mjs';
import { startServer } from './serve.mjs';

const USAGE =
  'Usage: node tools/compare-pages.mjs <site-before> <site-after> [--widths=1440,390] [--filter=regex] [--controls=60] [--show=6]';

// Elements a visitor can operate. Inside charts, bars and points count too.
const CONTROLS = [
  '.tools:not([hidden]) :is(button, select, input)',
  'main > .grid:not([hidden]) :is(button, select, input, summary, [data-o], [data-j], svg rect, svg circle, svg g[data-i], [data-src] .sc-t)',
].join(', ');

/** The finished page, as text that can be compared. Runs in the browser. */
function snapshot() {
  const view = document.querySelector('main > .grid:not([hidden])');
  const box = (element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return [left, top + scrollY, width, height].map(Math.round).join();
  };
  const tools = [...document.querySelectorAll('.tools')]
    .map((element) => element.hidden + element.innerHTML)
    .join('');
  const styles = [...document.querySelectorAll('main *')]
    .filter((element) => element.getClientRects().length)
    .map((element) => {
      const style = getComputedStyle(element);
      const fields = [
        style.color,
        style.backgroundColor,
        style.fontSize,
        style.fontWeight,
        style.borderRadius,
        style.fill,
        style.stroke,
      ];
      return `${element.tagName}[${box(element)}] ${fields.join(' ')}`;
    });
  const tip = document.getElementById('tip');
  return {
    hash: location.hash,
    view: view?.id ?? '',
    markup: (document.querySelector('.top').outerHTML + tools + (view?.outerHTML ?? '')).replace(
      /<canvas[\s\S]*?<\/canvas>/g,
      '<canvas>',
    ),
    styles,
    inputs: [...document.querySelectorAll('select, input')]
      .map((input) => `${input.id}=${input.type === 'checkbox' ? input.checked : input.value}`)
      .join(),
    tip: tip?.className.includes('on') ? tip.innerHTML : '',
  };
}

/** How many controls the page has. Runs in the browser. */
function countControls(selector) {
  return [...document.querySelectorAll(selector)].filter(
    (element) => element.getClientRects().length,
  ).length;
}

/** Operates one control the way a visitor would. Runs in the browser. */
function operate(selector, index) {
  const element = [...document.querySelectorAll(selector)].filter(
    (candidate) => candidate.getClientRects().length,
  )[index];
  // Playback runs on a timer, so two runs would not match.
  if (!element || element.id === 'play') return;
  const { left, top, width, height } = element.getBoundingClientRect();
  const at = {
    bubbles: true,
    clientX: left + width / 2,
    clientY: top + height / 2,
    pointerType: 'mouse',
  };
  if (element.tagName === 'SELECT') {
    element.selectedIndex =
      (element.selectedIndex + Math.max(1, element.options.length >> 1)) % element.options.length;
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (element.tagName === 'INPUT' && element.type !== 'checkbox') {
    element.value = 's';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    element.dispatchEvent(new PointerEvent('pointermove', at));
    element.dispatchEvent(new MouseEvent('mousemove', at));
    if (element.closest('svg')) element.dispatchEvent(new MouseEvent('click', at));
    else element.click();
  }
}

const normalize = (markup) => markup.replace(/\s+/g, ' ').replace(/> </g, '><').replace(/ >/g, '>');

/** What differs between two snapshots, as readable lines. */
function differences(before, after) {
  const found = [];
  for (const field of ['view', 'hash', 'inputs']) {
    if (before[field] !== after[field]) {
      found.push(`${field}: "${before[field]}" became "${after[field]}"`);
    }
  }
  for (const field of ['markup', 'tip']) {
    const [a, b] = [normalize(before[field]), normalize(after[field])];
    if (a === b) continue;
    let at = 0;
    while (a[at] === b[at]) at++;
    const around = (text) => text.slice(Math.max(0, at - 60), at + 120);
    found.push(`${field} differs at ${at}\n      before: ${around(a)}\n      after:  ${around(b)}`);
  }
  const lines = Math.max(before.styles.length, after.styles.length);
  for (let i = 0; i < lines; i++) {
    if (before.styles[i] !== after.styles[i]) {
      found.push(
        `element ${i} of ${lines} (style or box)\n      before: ${before.styles[i]}\n      after:  ${after.styles[i]}`,
      );
      break;
    }
  }
  return found;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      widths: { type: 'string', default: '1440,390' },
      filter: { type: 'string', default: '.' },
      controls: { type: 'string', default: '60' },
      show: { type: 'string', default: '6' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help || positionals.length !== 2) {
    console.log(USAGE);
    process.exit(values.help ? 0 : 2);
  }
  const widths = values.widths.split(',').map(Number);
  const filter = new RegExp(values.filter);
  const maxControls = Number(values.controls);
  const show = Number(values.show);
  const addresses = allAddresses().filter((address) => filter.test(address));

  const servers = await Promise.all(
    positionals.map((folder) => startServer({ root: resolve(folder) })),
  );
  const browsers = [];
  let differing = 0;
  let compared = 0;
  try {
    for (let i = 0; i < servers.length; i++) browsers.push(await Chrome.launch());
    const both = (action) =>
      Promise.all(browsers.map((chrome, i) => action(chrome, servers[i].url)));
    const settleBoth = () => both((chrome) => chrome.waitUntilStill());
    const report = (label, found) => {
      compared++;
      if (!found.length) return;
      differing++;
      if (differing <= show) console.log(`DIFFERENT ${label}\n    ${found.join('\n    ')}`);
    };

    for (const width of widths) {
      await both((chrome) => chrome.resize(width));
      for (const address of addresses) {
        await both((chrome, url) => chrome.open(url, address));
        const snapshots = await both((chrome) => chrome.evaluate(snapshot));
        report(`#${address} at ${width} px`, differences(...snapshots));

        const count = Math.min(
          ...(await both((chrome) => chrome.evaluate(countControls, CONTROLS))),
        );
        const step = Math.max(1, Math.floor(count / Math.max(1, maxControls)));
        for (let index = 0; maxControls > 0 && index < count; index += step) {
          await both((chrome) => chrome.evaluate(operate, CONTROLS, index));
          await settleBoth();
          const after = await both((chrome) => chrome.evaluate(snapshot));
          report(
            `#${address} at ${width} px, after operating control ${index} of ${count}`,
            differences(...after),
          );
          // A control can change the address. Return to the page being compared.
          await both((chrome, url) => chrome.open(url, address));
          await settleBoth();
        }
        for (const chrome of browsers) chrome.takeErrors();
      }
    }
  } finally {
    await Promise.all(browsers.map((chrome) => chrome.close()));
    await Promise.all(servers.map((server) => server.close()));
  }
  console.log(`${compared} views compared, ${differing} differ`);
  process.exitCode = differing ? 1 : 0;
}

await main();
