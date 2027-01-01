// Every address of the site, narrow and wide: it loads cleanly and shows finished content.
import { after, before, describe, it } from 'node:test';

import { pageProblems } from './support/inspect.mjs';
import { allAddresses, assertNoProblems, startBrowser } from './support/site.mjs';

const WIDTHS = [1360, 390];
const addresses = allAddresses();

describe('every page', () => {
  let site;
  before(async () => {
    site = await startBrowser();
  });
  after(() => site?.close());

  for (const width of WIDTHS) {
    it(
      `loads cleanly at ${width} px (${addresses.length} addresses)`,
      { timeout: 600_000 },
      async () => {
        await site.chrome.resize(width);
        const problems = [];
        for (const address of addresses) {
          await site.inspectPage(address);
          const where = `#${address} at ${width} px`;
          for (const error of site.chrome.takeErrors()) problems.push(`${where}: ${error}`);
          for (const problem of await site.chrome.evaluate(pageProblems)) {
            problems.push(`${where}: ${problem}`);
          }
        }
        assertNoProblems(problems, `Pages with problems at ${width} px`);
      },
    );
  }
});
