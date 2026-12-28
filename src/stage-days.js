// The stage of every product, one row a day, kept (docs/adr/0026): so a product that climbs or falls can be seen later.
// Nothing here is about a visitor: a product, a day, its stage and two sums.
const DAY = 86400_000, SHOWN = 90, SIZE = 50; // rows in one batch
const dayOf = (now) => new Date(now).toISOString().slice(0, 10);

let kept = ''; // the last day this copy of the Worker knows is saved, so that it asks the database once a day

/** Saves the stages of today, unless a row of today is there. `make` gives the answer of productStages(). True when it saved them. */
export async function keepStages(env, make, now = Date.now()) {
  const day = dayOf(now);
  if (kept === day) return false;
  if (await env.DB.prepare('SELECT 1 AS there FROM stage_days WHERE day = ? LIMIT 1').bind(day).first()) { kept = day; return false; }
  const { products } = await make();
  // OR IGNORE: two requests at midnight may both get here, and the first one counts.
  const rows = products.map((p) => env.DB.prepare('INSERT OR IGNORE INTO stage_days (day, site, stage, people, days, holds) VALUES (?, ?, ?, ?, ?, ?)').bind(day, p.site, p.stage, p.people, p.days, p.holds ? 1 : 0));
  for (let i = 0; i < rows.length; i += SIZE) await env.DB.batch(rows.slice(i, i + SIZE));
  kept = day;
  return rows.length > 0;
}

/** For tests: as in a new copy of the Worker. */
export const forget = () => { kept = ''; };

/** What moved in the last 90 days, newest first: { since, moves: [{ day, site, from, to }] }. `since` is the first saved day of those, or null. */
export async function stageMoves(env, now = Date.now()) {
  const start = dayOf(now - SHOWN * DAY);
  const { results } = await env.DB.prepare(`SELECT day, site, was AS "from", stage AS "to" FROM
    (SELECT day, site, stage, LAG(stage) OVER (PARTITION BY site ORDER BY day) AS was FROM stage_days WHERE day >= ?)
    WHERE was != stage ORDER BY day DESC, site LIMIT 200`).bind(start).all();
  const first = await env.DB.prepare('SELECT MIN(day) AS day FROM stage_days WHERE day >= ?').bind(start).first();
  return { since: first?.day ?? null, moves: results ?? [] };
}
