#!/usr/bin/env node
// North star: what a visitor downloads to be counted. Weight of the live Flisk tracker (gzip bytes) versus Plausible's script,
// the tool Flisk Analytics replaces on the Flisk sites. Lower is better. No login, no secrets, no dependencies.
//   node docs/bench/north-star.mjs            prints the result as JSON
//   node docs/bench/north-star.mjs --write    also writes docs/bench/north-star.json
// Both scripts are fetched live and gzipped the same way (level 9) so the two numbers are comparable.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TRACKER = process.env.TRACKER || 'https://flisk.sh/a.js'; // public/a.js is served from the flisk.sh Jekyll site
const BASELINE = 'https://plausible.io/js/script.js';
const weigh = async (url) => {
  const r = await fetch(url, { headers: { 'user-agent': 'flisk-analytics-bench' } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const body = Buffer.from(await r.arrayBuffer());
  if (body.length < 200) throw new Error(`${url} is only ${body.length} bytes: not a script`);
  return { raw: body.length, gzip: gzipSync(body, { level: 9 }).length };
};
const [tracker, baseline] = [await weigh(TRACKER), await weigh(BASELINE)];
const result = { value: tracker.gzip, baseline: baseline.gzip, unit: 'bytes gzip', raw: { tracker: tracker.raw, baseline: baseline.raw }, tracker: TRACKER, baselineUrl: BASELINE, measuredAt: new Date().toISOString(), run: process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : 'local' };
console.log(JSON.stringify(result, null, 2));
if (process.argv.includes('--write')) writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'north-star.json'), JSON.stringify(result, null, 2) + '\n');
