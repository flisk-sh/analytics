#!/usr/bin/env node
// Says whether a fresh north-star measurement is worth a commit: the tracker or Plausible changed size, or the stored
// number is a month old (GEL calls it stale after max_age_days, 90 here). Prints "yes" or "no".
//   node bench/north-star-changed.mjs <old.json> <new.json>
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function worthCommitting(old, fresh, now = Date.now(), refreshDays = 30) {
  if (!old || old.value == null) return true;
  if (old.value !== fresh.value || old.baseline !== fresh.baseline) return true;
  const at = Date.parse(old.measuredAt);
  return Number.isNaN(at) || now - at > refreshDays * 86400000;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
  console.log(worthCommitting(read(process.argv[2]), read(process.argv[3])) ? 'yes' : 'no');
}
