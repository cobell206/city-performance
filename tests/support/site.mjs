// What the tests know about the site: its addresses, and how to start a browser on it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { startServer } from '../../tools/serve.mjs';
import { Chrome } from './chrome.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const readSiteData = (name) =>
  JSON.parse(readFileSync(join(ROOT, 'site', 'data', `${name}.json`), 'utf8'));

/** [id, name] for every city, New York first. */
export const CITIES = readSiteData('cities').order;
export const CITY_IDS = CITIES.map(([id]) => id);
export const cityName = (id) => CITIES.find(([city]) => city === id)[1];

export const TOPICS = ['budget', 'homelessness', 'crime', 'costs', 'jail', 'nonprofits', 'schools'];
export const COMPARE_TOPICS = ['budget', 'homelessness', 'crime', 'costs', 'jail', 'schools'];

// New York's pages are written in index.html and have addresses of their own.
export const NEW_YORK = {
  budget: 'budget',
  homelessness: 'homelessness',
  crime: 'crime',
  costs: 'cost-per-person',
  jail: 'release',
  nonprofits: 'nonprofits',
  schools: 'schools',
};

export const cityAddress = (id, topic) => (id === 'new-york' ? NEW_YORK[topic] : `${id}/${topic}`);

export const cityAddresses = () =>
  CITY_IDS.flatMap((id) => TOPICS.map((topic) => cityAddress(id, topic)));
export const compareAddresses = () => COMPARE_TOPICS.map((topic) => `compare/${topic}`);
export const allAddresses = () => [...cityAddresses(), ...compareAddresses()];

/** The page that is showing: what the menu, the tabs and the visible view say. */
export const ACTIVE_VIEW = 'main > .grid:not([hidden])';

/** Starts the site and a browser on it. Call close() when the tests are done. */
export async function startBrowser(options) {
  const server = await startServer();
  let chrome;
  try {
    chrome = await Chrome.launch(options);
  } catch (error) {
    await server.close();
    throw error;
  }
  return {
    chrome,
    url: server.url,
    open: (address) => chrome.open(server.url, address),
    inspectPage: (address) => chrome.open(server.url, address, true),
    async close() {
      await chrome.close();
      await server.close();
    },
  };
}

/** Fails with every problem listed, so one run shows them all. */
export function assertNoProblems(problems, summary) {
  assert.equal(
    problems.length,
    0,
    `${summary}: ${problems.length} found\n  ${problems.slice(0, 40).join('\n  ')}` +
      (problems.length > 40 ? `\n  ... and ${problems.length - 40} more` : ''),
  );
}
