// POST /cli: the weekly count of the Flisk CLI (docs/adr/0017). It comes only from people who said yes to `flisk telemetry`, as
// {"week":"2026-W52","healthyStacks":2}. Stored: that week and that number, and the sums per week
// that /cli-weeks shows (src/cli-weeks.js). Nothing of the request itself is read into the record:
// no address, network, place, user agent or visitor code. That is why it does not go through /e.
import { spend } from './limits.js';

// The records are stored under this name. It has no dot, so it can never be a site, and every query names its sites (ADR 0014).
export const CLI_INDEX = 'cli-weekly';
const MOST_STACKS = 100; // project folders with a healthy stack on one computer in one week
const WEEKS_BACK = 12; // a week is sent by the first healthy stack after it, which can be much later
const MOST_BYTES = 200;
const WEEK_MS = 7 * 86400_000;

/** The ISO 8601 week in UTC, as the CLI writes it: "2026-W52". Week 1 holds the first Thursday of the year. */
export function isoWeek(now) {
  const d = new Date(now);
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 4 - (d.getUTCDay() || 7)));
  const year = thursday.getUTCFullYear();
  return `${year}-W${String(Math.ceil(((thursday - Date.UTC(year, 0, 1)) / 86400_000 + 1) / 7)).padStart(2, '0')}`;
}

// This week too: a computer whose clock is a little fast sends the last week just before it ends here.
const isRecent = (week, now) => Array.from({ length: WEEKS_BACK + 1 }, (_, i) => isoWeek(now - i * WEEK_MS)).includes(week);

/** The report, or null when it is anything but a recent week and a small whole number. A field we do not know is refused, not dropped. */
export function cleanReport(text, now) {
  let b;
  try { b = JSON.parse(text); } catch { return null; }
  if (!b || typeof b !== 'object') return null;
  const { week, healthyStacks, ...unknown } = b;
  if (Object.keys(unknown).length > 0) return null;
  return isRecent(week, now) && Number.isInteger(healthyStacks) && healthyStacks >= 1 && healthyStacks <= MOST_STACKS ? { week, healthyStacks } : null;
}

// The body, or null once it is too long. It stops there, because a body without a content-length can be of any size.
async function shortText(request) {
  const decoder = new TextDecoder();
  let text = '', size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MOST_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text;
}

const answer = (status, headers = {}) => new Response(null, { status, headers: { 'cache-control': 'no-store', ...headers } });

// A full week takes no more, so a flood of false counts cannot use up the rows that D1 writes in a day for all Flisk services:
// thirteen open weeks are at most 26,000 of 100,000, once.
export const MOST_COMPUTERS = 2000;
async function addToWeek(env, { week, healthyStacks }) {
  const { meta } = await env.DB.prepare('INSERT INTO cli_weeks (week, stacks, computers) VALUES (?, ?, 1) ON CONFLICT (week) DO UPDATE SET stacks = stacks + excluded.stacks, computers = computers + 1 WHERE computers < ?').bind(week, healthyStacks, MOST_COMPUTERS).run();
  if (meta?.changes === 0) throw new Error(`${week} has ${MOST_COMPUTERS} computers, the most it takes`);
}

// The CLI does not read the answer: it tries once and goes on. The status is for a person who looks.
export async function handleCliCount(request, env, now = Date.now(), waitUntil = null) {
  if (request.method !== 'POST') return answer(405, { allow: 'POST' });
  // A web page of somebody else cannot send this type here without asking first, and this address never says yes.
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return answer(415);
  const text = await shortText(request);
  if (text === null) return answer(413);
  const report = cleanReport(text, now);
  if (!report) return answer(400);
  // Its own daily cap, so that a flood here takes nothing from the visits.
  if (!(await spend('cli', Number(env.CLI_PER_DAY ?? 5000), 1, now))) return answer(429);
  env.EVENTS.writeDataPoint({ indexes: [CLI_INDEX], blobs: [report.week], doubles: [report.healthyStacks] });
  // The totals are kept for good (docs/adr/0023); the record above goes after three months. When D1 is out of its daily limit the
  // record is still there, and the CLI does not try again, so this is no reason to refuse.
  const added = addToWeek(env, report).catch((e) => console.error('cli week not added to its total:', String(e?.message ?? e).slice(0, 200)));
  // The CLI hangs up after two seconds: the total must not wait for it.
  if (waitUntil) waitUntil(added); else await added;
  return answer(204);
}
