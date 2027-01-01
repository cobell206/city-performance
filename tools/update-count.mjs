// Run after building the complete dataset, when the public count is ready to change.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const { order, schools, sharedSchools } = JSON.parse(read('site/data/cities.json'));
const tested = order.filter(
  ([id]) => !sharedSchools?.[id] && schools[id]?.test?.avg.at(-1) != null,
).length;
for (const file of ['site/index.html', 'README.md', 'docs/methods.md', 'package.json']) {
  const before = read(file);
  const after = before
    .replace(/\b\d+(?= (?:largest )?US cities\b)/g, String(order.length))
    .replace(
      /NAEP covers only \d+ of the \d+ cities/,
      `NAEP covers only ${tested} of the ${order.length} cities`,
    );
  if (after !== before) writeFileSync(new URL(file, root), after);
}
