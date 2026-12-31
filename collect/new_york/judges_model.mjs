// Fit case-mix adjustments to annual court CSVs and write a pipe-separated judge table.
import { createReadStream, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const [raw, output] = process.argv.slice(2);
const columns = {
  judge: 'Judge_Name',
  county: 'County_Name',
  region: 'Region',
  court: 'Court_Type',
  arraignmentDate: 'First_Arraign_Date',
  arrestType: 'Arrest_Type',
  chargeWeight: 'Top_Charge_Weight_at_Arraign',
  violentFelony: 'Top_Charge_at_Arraign_Violent_Felony_Ind',
  category: 'Arraign Charge Category',
  decision: 'Release Decision at Arraign',
  postedAtArraignment: 'Bail_Set_and_Posted_at_Arraign',
  priorViolent: 'prior_vfo_cnt',
  priorOtherFelony: 'prior_nonvfo_cnt',
  priorMisdemeanor: 'prior_misd_cnt',
  pendingViolent: 'pend_vfo',
  pendingOtherFelony: 'pend_nonvfo',
  pendingMisdemeanor: 'pend_misd',
  supervision: 'supervision',
  rearrest180: 'rearrest_180',
  age: 'Age_at_Arrest',
  daysToPostBail: 'Days_Arraign_Bail_Set_to_First_Posted',
};
const normalize = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

function parseLine(line) {
  if (!line.includes('"')) return line.split(',');
  const fields = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const character = line[i];
    if (character === '"' && quoted && line[i + 1] === '"') {
      value += '"';
      i++;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === ',' && !quoted) {
      fields.push(value);
      value = '';
    } else {
      value += character;
    }
  }
  fields.push(value);
  return fields;
}

function columnIndices(header) {
  const names = header.map(normalize);
  const indices = {};
  for (const [key, name] of Object.entries(columns)) {
    indices[key] = names.indexOf(normalize(name));
    if (indices[key] === -1) throw Error('Missing column ' + name);
  }
  return indices;
}

async function readCases() {
  const cases = [];
  const strings = new Map();
  for (const year of [2025, 2024, 2023, 2022, 2021]) {
    const input = createReadStream(join(raw, 'courts', year + '.csv'), { encoding: 'utf8' });
    let indices;
    let width;
    for await (const line of createInterface({ input, crlfDelay: Infinity })) {
      if (!line) continue;
      const fields = parseLine(line);
      if (!indices) {
        width = fields.length;
        indices = columnIndices(fields);
        continue;
      }
      if (fields.length !== width) continue;
      if (fields[indices.region] !== 'NYC' || fields[indices.court] !== 'Local') continue;
      // A decision and a matched arrest record are required for the comparison.
      if (!/^(ROR|Nonmon|Bail|Reman)/.test(fields[indices.decision])) continue;
      if (fields[indices.rearrest180] === 'NULL') continue;
      if (fields[indices.priorViolent] === 'NULL') continue;
      const record = {};
      for (const key in indices) {
        const value = fields[indices[key]];
        if (!strings.has(value)) strings.set(value, Buffer.from(value).toString());
        record[key] = strings.get(value);
      }
      cases.push(record);
    }
  }
  return cases;
}

const cases = await readCases();
const count = cases.length;

function groups(key) {
  const names = new Map();
  const index = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const label = key(cases[i]);
    if (!names.has(label)) names.set(label, names.size);
    index[i] = names.get(label);
  }
  return { index, size: names.size, names: [...names.keys()] };
}

function severity(record) {
  if (record.violentFelony === 'Y') return 'V';
  return /F$/.test(record.chargeWeight) ? 'F' : 'M';
}

const year = (record) => record.arraignmentDate.slice(-4);
const judges = groups((record) => record.judge);
const dates = groups((record) => record.arraignmentDate);
// Preserve the original group keys, including the separators used for charge and year.
const controls = [
  groups((r) => r.county + r.arraignmentDate),
  groups((r) => [r.county, r.chargeWeight, r.violentFelony, r.arrestType, year(r)].join()),
  groups((r) => r.category + r.chargeWeight + r.violentFelony),
  groups((r) => r.pendingViolent + r.pendingOtherFelony + r.pendingMisdemeanor + severity(r)),
  groups((r) => r.priorViolent + r.priorOtherFelony + severity(r)),
  groups((r) => r.priorMisdemeanor),
  groups((r) => Math.min(12, Math.floor((+r.age || 0) / 5)) + r.supervision),
];

function released(record) {
  if (/^(ROR|Nonmon)/.test(record.decision) || record.postedAtArraignment === 'Y') return true;
  const days = record.daysToPostBail;
  return days !== '' && days !== 'NULL' && +days <= 5;
}

function subtractMeans(residuals, group, mask) {
  const means = new Float64Array(group.size);
  const sizes = new Float64Array(group.size);
  for (let i = 0; i < count; i++) {
    if (mask && !mask[i]) continue;
    means[group.index[i]] += residuals[i];
    sizes[group.index[i]]++;
  }
  for (let j = 0; j < group.size; j++) {
    if (sizes[j]) means[j] /= sizes[j];
  }
  for (let i = 0; i < count; i++) {
    if (!mask || mask[i]) residuals[i] -= means[group.index[i]];
  }
}

function adjusted(outcome, mask) {
  const residuals = Float64Array.from(outcome);
  // Repeated passes account for overlap between the case characteristics.
  for (let pass = 0; pass < 25; pass++) {
    for (const group of controls) subtractMeans(residuals, group, mask);
  }
  return residuals;
}

function clusteredError(judge, totals, sizes, mean, size) {
  let squared = 0;
  let days = 0;
  for (let date = 0; date < dates.size; date++) {
    const index = judge * dates.size + date;
    if (!sizes[index]) continue;
    squared += (totals[index] - sizes[index] * mean) ** 2;
    days++;
  }
  return days > 1 ? Math.sqrt((squared * days) / (days - 1)) / size : 0;
}

function statistics(outcome, mask) {
  const residuals = adjusted(outcome, mask);
  const sizes = new Float64Array(judges.size);
  const observed = new Float64Array(judges.size);
  const totals = new Float64Array(judges.size);
  const squares = new Float64Array(judges.size);
  const daily = new Float64Array(judges.size * dates.size);
  const dailySizes = new Float64Array(daily.length);
  for (let i = 0; i < count; i++) {
    if (mask && !mask[i]) continue;
    const judge = judges.index[i];
    const day = judge * dates.size + dates.index[i];
    sizes[judge]++;
    observed[judge] += outcome[i];
    totals[judge] += residuals[i];
    squares[judge] += residuals[i] ** 2;
    daily[day] += residuals[i];
    dailySizes[day]++;
  }
  return judges.names.map((_, judge) => {
    const size = sizes[judge];
    if (!size) return [0, 0, 0, 0];
    const rate = observed[judge] / size;
    const mean = totals[judge] / size;
    const independent = Math.sqrt((squares[judge] / size - mean * mean) / size);
    const clustered = clusteredError(judge, daily, dailySizes, mean, size);
    return [size, 100 * rate, 100 * (rate - mean), 100 * Math.max(independent, clustered)];
  });
}

function locations() {
  const counties = judges.names.map(() => ({}));
  const years = judges.names.map(() => [Infinity, -Infinity]);
  for (let i = 0; i < count; i++) {
    const judge = judges.index[i];
    const county = cases[i].county;
    const current = +year(cases[i]);
    counties[judge][county] = (counties[judge][county] || 0) + 1;
    years[judge][0] = Math.min(years[judge][0], current);
    years[judge][1] = Math.max(years[judge][1], current);
  }
  return { counties, years };
}

function format(values, digits) {
  return values.map((value, i) => (i ? +value.toFixed(digits) : value)).join(',');
}

function table() {
  const release = Float64Array.from(cases, released);
  const violent = Uint8Array.from(cases, (record) => record.violentFelony === 'Y');
  const all = statistics(release);
  const restricted = statistics(release, violent);
  const violentRearrest = Float64Array.from(cases, (r) => /^Violent/.test(r.rearrest180));
  const rearrest = statistics(violentRearrest);
  const any = statistics(Float64Array.from(cases, (r) => r.rearrest180 !== 'No Arrest'));
  const { counties, years } = locations();
  const lines = [];
  for (let j = 0; j < judges.size; j++) {
    const size = all[j][0];
    if (size < 500) continue;
    const places = Object.entries(counties[j])
      .sort((a, b) => b[1] - a[1])
      .filter(([, cases]) => cases / size >= 0.1)
      .map(([name, cases]) => name + Math.round((100 * cases) / size));
    const subset = restricted[j];
    const subsetRates = subset[0] >= 100 ? subset : [subset[0], 0, 0, 0];
    lines.push(
      [
        judges.names[j],
        places.join('/'),
        years[j].join('-'),
        format(all[j], 2),
        format(subsetRates, 2),
        format(rearrest[j], 3),
        format(any[j], 2),
      ].join('|'),
    );
  }
  return lines.sort();
}

const lines = table();
const header = 'JUDGETABLE n=' + count + ' judges=' + lines.length;
writeFileSync(output, [header, ...lines, ''].join('\n'));
