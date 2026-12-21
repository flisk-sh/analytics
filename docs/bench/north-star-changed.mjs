#!/usr/bin/env node
// Says whether a fresh north-star measurement is worth a commit: the tracker or Plausible changed size, or the stored
// number is a month old (GEL calls it stale after max_age_days, 90 here). Prints "yes" or "no".
//   node docs/bench/north-star.mjs --write && node docs/bench/north-star-changed.mjs
// It compares docs/bench/north-star.json as committed (git HEAD, by /usr/bin/git, not whatever PATH finds) with the file as just written. No arguments: both paths are fixed.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = 'docs/bench/north-star.json';

export function worthCommitting(old, fresh, now = Date.now(), refreshDays = 30) {
  if (!old || old.value == null) return true;
  if (old.value !== fresh.value || old.baseline !== fresh.baseline) return true;
  const at = Date.parse(old.measuredAt);
  return Number.isNaN(at) || now - at > refreshDays * 86400000;
}

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let committed = null;
  try { committed = parse(execFileSync('/usr/bin/git', ['show', `HEAD:${FILE}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { /* not committed yet */ }
  const answer = worthCommitting(committed, parse(readFileSync(FILE, 'utf8'))) ? 'yes' : 'no';
  process.stdout.write(`${answer}\n`);
}
