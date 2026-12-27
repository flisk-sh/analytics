// /cli-weeks: the weekly totals of the Flisk CLI (docs/adr/0023), for Flisk's own people. The page is ready when it leaves the Worker:
// one small read of D1, no script and no query on Analytics Engine.
import { isoWeek } from './cli-count.js';
import { fmt } from './limits.js';
import { layout, shell } from './ui.js';

const DAY = 86400_000, WEEK = 7 * DAY;
const SHOWN = 52; // weeks on the page; older ones stay in the database
const FEW = 26; // bars on the chart

/** Monday 00:00 UTC of an ISO week. January 4 is always in week 1. */
export function mondayOf(week) {
  const [, year, n] = /^(\d{4})-W(\d{2})$/.exec(week).map(Number);
  const jan4 = Date.UTC(year, 0, 4);
  return jan4 - ((new Date(jan4).getUTCDay() || 7) - 1) * DAY + (n - 1) * WEEK;
}

/** Newest first: every week from the last finished one back to the first stored one. A week that nobody sent is 0, not left out.
 * This week is left out until it is over: only a fast clock or a false count is in it. */
export async function cliWeeks(env, now = Date.now()) {
  const last = mondayOf(isoWeek(now)) - WEEK;
  const { results } = await env.DB.prepare('SELECT week, stacks, computers FROM cli_weeks WHERE week <= ? ORDER BY week DESC LIMIT ?').bind(isoWeek(last), SHOWN).all();
  if (!results?.length) return [];
  const stored = new Map(results.map((r) => [r.week, r]));
  const first = mondayOf(results.at(-1).week);
  const out = [];
  for (let t = last; t >= first && out.length < SHOWN; t -= WEEK) {
    const week = isoWeek(t);
    out.push({ week, from: t, stacks: stored.get(week)?.stacks ?? 0, computers: stored.get(week)?.computers ?? 0 });
  }
  return out;
}

const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const span = (w) => `${day(w.from)} – ${day(w.from + 6 * DAY)}`;
const many = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

function chart(weeks) {
  const list = weeks.slice(0, FEW).reverse(), top = Math.max(1, ...list.map((w) => w.stacks));
  const bars = list.map((w) => `<li tabindex="0" aria-label="${span(w)}: ${many(w.stacks, 'healthy stack')}, ${many(w.computers, 'computer')}"><i style="height:${((w.stacks / top) * 100).toFixed(1)}%"></i><span class="cwt"><b>${span(w)}</b>${many(w.stacks, 'healthy stack')}<br>${many(w.computers, 'computer')}</span></li>`).join('');
  return `<section class="logs"><header class="tabs ltabs"><h2 class="ht">Healthy stacks per week</h2></header><div class="cwb" style="--w:${list.length * 46}px"><div class="cwm" aria-hidden="true"><span>${fmt(top)}</span><span>0</span></div><ol class="cw">${bars}</ol><div class="cwx" aria-hidden="true"><span>${day(list[0].from)}</span>${list.length > 1 ? `<span>${day(list.at(-1).from)}</span>` : ''}</div></div></section>`;
}

const table = (weeks) => `<section class="logs"><header class="tabs ltabs"><h2 class="ht">All weeks</h2></header><table class="cwl"><thead><tr><th scope="col">Week</th><th scope="col">Healthy stacks</th><th scope="col">Computers</th></tr></thead><tbody>${weeks.map((w) => `<tr><th scope="row">${span(w)} <small>${w.week}</small></th><td>${fmt(w.stacks)}</td><td>${fmt(w.computers)}</td></tr>`).join('')}</tbody></table></section>`;

const CSS = `<style>.cwk{display:flex;gap:48px;flex-wrap:wrap;padding:22px}.cwk b{display:block;font:800 34px/1.1 var(--serif);letter-spacing:-.03em}.cwk span,.cwl small{color:var(--dim)}
.cwb{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;padding:44px 22px 20px;color:var(--dim);font:11px var(--mono)}.cwm{display:flex;flex-direction:column;justify-content:space-between;text-align:right}.cwx{grid-column:2;display:flex;justify-content:space-between}.cw,.cwx{max-width:var(--w)}
.cw{list-style:none;display:flex;gap:2px;height:200px;margin:0;padding:0;border-bottom:1px solid var(--line)}.cw li{position:relative;flex:1;max-width:44px;display:flex;align-items:flex-end;justify-content:center}.cw i{display:block;width:100%;max-width:24px;background:var(--acc);border-radius:4px 4px 0 0}.cw li:hover i,.cw li:focus-visible i{background:var(--acc2)}
.cwt{display:none;position:absolute;bottom:calc(100% + 6px);left:0;z-index:5;white-space:nowrap;background:var(--ink);color:var(--bg);padding:8px 10px;border-radius:8px;line-height:1.5}.cwt b{display:block}.cw li:nth-last-child(-n+13):not(:nth-child(-n+4)) .cwt{left:auto;right:0}.cw li:hover .cwt,.cw li:focus-visible .cwt{display:block}
.cwl{width:100%;border-collapse:collapse;font-size:13.5px}.cwl th,.cwl td{padding:10px 22px;border-top:1px solid var(--line);text-align:right;font-weight:400;font-variant-numeric:tabular-nums}.cwl th:first-child{text-align:left}.cwl thead th{color:var(--dim)}.cwl tbody th{white-space:nowrap}@media (max-width:600px){.cwl small{display:block}.cwl th,.cwl td{padding:10px 16px}}.cwn{padding:0 24px 24px;color:var(--dim);max-width:760px}</style>`;

export function cliWeeksPage(login, weeks) {
  const last = weeks?.[0];
  const numbers = last
    ? `<section class="logs"><header class="tabs ltabs"><h2 class="ht">Last week</h2><span class="hl m">${span(last)}, still coming in</span></header><div class="cwk"><p><b>${fmt(last.stacks)}</b><span>healthy stack${last.stacks === 1 ? '' : 's'}</span></p><p><b>${fmt(last.computers)}</b><span>computer${last.computers === 1 ? '' : 's'}</span></p></div></section>${chart(weeks)}${table(weeks)}`
    : !weeks ? '<section class="logs"><div class="empty">Could not load the numbers. Reload in a minute.</div></section>'
    : '<section class="logs"><div class="empty">No week has come in yet. A computer sends a week with its first healthy stack in a later week.</div></section>';
  const inner = `<div class="ph"><div><div class="m" style="color:var(--dim);margin-bottom:10px">Growth / Analytics</div><h1>Flisk CLI</h1><p class="sub">How many projects had a healthy stack each week, only from people who said yes in the CLI.</p></div></div>${numbers}<p class="cwn">The real number is higher: most people never say yes. A computer sends a week with its first healthy stack after it, up to 12 weeks later, so the newest weeks still grow. There is no ID, so this cannot show who comes back.</p>`;
  return layout('Flisk CLI · Flisk Analytics', shell(login, '', inner, '/cli-weeks', { own: true }), '', CSS);
}
