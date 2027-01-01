// Cards that start on one line end on one line, at a desktop width and just above the tablet one.
import { after, before, describe, it } from 'node:test';

import { unevenRows } from './support/inspect.mjs';
import { allAddresses, assertNoProblems, startBrowser } from './support/site.mjs';

const WIDTHS = [1440, 1100];
const addresses = allAddresses();

describe('card rows', () => {
  let site;
  before(async () => {
    site = await startBrowser();
  });
  after(() => site?.close());

  for (const width of WIDTHS) {
    it(
      `end together at ${width} px (${addresses.length} addresses)`,
      { timeout: 600_000 },
      async () => {
        await site.chrome.resize(width);
        const problems = [];
        for (const address of addresses) {
          await site.inspectPage(address);
          for (const problem of await site.chrome.evaluate(unevenRows)) {
            problems.push(`#${address} at ${width} px: ${problem}`);
          }
        }
        assertNoProblems(problems, `Uneven rows at ${width} px`);
      },
    );
  }
});
