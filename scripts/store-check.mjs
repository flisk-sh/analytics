#!/usr/bin/env bun
// After a deploy: can a visit still be stored and read back (docs/adr/0014)? Analytics Engine drops a record that it does not
// like without a word, and every page still answers 200. So this sends one test record to the live Worker, through the code that
// stores a visit, and looks for it. When it does not arrive, the Deploy run is red.
//   CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN (Wrangler), CLOUDFLARE_ANALYTICS_TOKEN: bun scripts/store-check.mjs
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { BLOBS } from '../src/ingest.js';
import { DATASET, runSql } from '../src/stats.js';
import { CHECK_HEADER, CHECK_SITE, signCheck } from '../src/store-check.js';

// The new version takes seconds to reach every location, and so does a new secret.
const SENDS = { tries: 12, every: 5_000 };
// Records showed after 43 to 73 seconds (December 26, 2026, docs/adr/0014). This gives up after five minutes.
const READS = { tries: 27, first: 40_000, every: 10_000 };
const BEACON = 'https://analytics.flisk.si/e';
const FROM = 'example.com/store-check';

const NO_TOPICS = 'visits are stored, but a topic of Search, Maps or Library is not (src/topics.js): look at the tables topic_people and topic_days';

const column = (name) => `blob${BLOBS.indexOf(name) + 1}`;
export const readSql = (path) => `SELECT ${column('path')} AS path, ${column('referrer')} AS referrer, double2 AS trend FROM ${DATASET} WHERE index1 = '${CHECK_SITE}' AND ${column('path')} = '${path}' AND timestamp > NOW() - INTERVAL '1' HOUR LIMIT 1`;

/**
 * '' when the record was stored by the version `live` and read back, else what went wrong.
 * send(body, headers) posts to the beacon, query(sql) reads Analytics Engine.
 */
export async function storeCheck({ secret, live, send, query, sleep, log = () => {}, now = Date.now, id = () => randomBytes(8).toString('hex') }) {
  let path = '', problem = '', hasTopics = false;
  for (let i = 0; i < SENDS.tries && !path; i++) {
    if (i) await sleep(SENDS.every);
    // A new address each time: a record that the old version stored must not count for the new one.
    const p = `/${CHECK_SITE}/${id()}`;
    const body = JSON.stringify({ p, r: `https://${FROM}`, s: 'store-check', u: 'store-check', us: 'store-check', um: 'store-check', t: 'store-check' });
    try {
      const res = await send(body, { [CHECK_HEADER]: await signCheck(secret, body, now()), 'content-type': 'application/json', 'accept-language': 'en', 'user-agent': 'flisk-store-check' });
      const { version = '', topics } = res.status === 200 ? await res.json() : {};
      if (version === live) { path = p; hasTopics = topics === true; }
      else problem = res.status === 401 ? 'the beacon answered 401: the Worker has another CF_API_TOKEN than this deploy (scripts/worker-secrets.mjs)' : res.status === 200 ? `version ${version || 'unknown'} answered, not the new one (${live})` : `the beacon answered ${res.status}`;
    } catch (e) { problem = `the beacon did not answer (${e.message})`; }
  }
  if (!path) return `the test record could not be sent: ${problem}`;

  const sent = now();
  for (let i = 0; i < READS.tries; i++) {
    await sleep(i ? READS.every : READS.first);
    try {
      const [row] = await query(readSql(path));
      if (row) {
        log(`the test record was there after ${Math.round((now() - sent) / 1000)} seconds and ${i + 1} reads`);
        // The last text field and the second number: a record whose columns moved is no good either.
        return row.path === path && row.referrer === FROM && Number(row.trend) === 1 ? (hasTopics ? '' : NO_TOPICS) : `the test record came back changed: ${JSON.stringify(row)}`;
      }
      problem = '';
    } catch (e) { problem = ` (${e.message})`; }
  }
  return `the test record was not there after ${Math.round((now() - sent) / 1000)} seconds${problem}: visits are probably not being stored. Look at what the newest change writes: 20 blobs, 20 doubles, 1 index and 16 KB at most`;
}

// The version that serves the most traffic. Setting a secret makes a new version too, so this is asked last.
export function liveVersion(status) {
  return [...JSON.parse(status.slice(status.indexOf('{'))).versions].sort((a, b) => b.percentage - a.percentage)[0].version_id;
}

if (import.meta.main) {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_ANALYTICS_TOKEN: secret } = process.env;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const status = () => execFileSync(process.execPath, ['x', 'wrangler@4', 'deployments', 'status', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const askLive = async (tries = 3) => {
    try { return liveVersion(status()); } catch (e) {
      if (tries <= 1) throw new Error(`Wrangler does not say which version is live (${e.message})`);
      await sleep(10_000);
      return askLive(tries - 1);
    }
  };
  const run = async () => {
    if (!account || !secret) return 'CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_ANALYTICS_TOKEN are needed';
    return storeCheck({
      secret,
      live: await askLive(),
      send: (body, headers) => fetch(BEACON, { method: 'POST', body, headers, signal: AbortSignal.timeout(20_000) }),
      // The same reader as the dashboard, with no database: that only holds which visits owners hid.
      query: (sql) => runSql({ CF_ACCOUNT_ID: account, CF_API_TOKEN: secret }, sql),
      sleep,
      log: (line) => console.log(`ok  ${line}`),
    });
  };
  const problem = await run().catch((e) => e.message);
  if (problem) console.log(`::error::${problem.replace(/[\r\n]+/g, ' ')}`);
  process.exit(problem ? 1 : 0);
}
