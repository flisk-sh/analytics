// The chart on /stages, drawn from the same answer as GET /api/stages and from nothing else (docs/adr/0025).
// People go to the right on a log scale, days with a visitor go up, the colour is the stage.
import { fmt } from './limits.js';
import { esc } from './ui.js';

const W = 1080, H = 560, L = 56, R = 24, T = 22, B = 52, DAYS = 30, DOT = 6;
// The first stage first. Every pair can be told apart on the dark panel, also by people who don't see red or green.
const COLORS = ['#9a63e6', '#2f9e8f', '#c9ced6', '#d9642c', '#f2c230'];
const STEPS = [0, 1, 2, 3, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
const color = (stages, key) => COLORS[stages.findIndex((l) => l.key === key)] ?? 'var(--dim)';
const short = (site) => site.replace(/(?<=.)\.flisk\.si$/, ''); // the table and the tooltip have the whole name
const wide = (text) => text.length * 6.8;
const dot = (c, holds) => (holds ? `fill="${c}" stroke="var(--panel)" stroke-width="1.5"` : `fill="none" stroke="${c}" stroke-width="2"`);

/** Pure: a point per counted product: [{ p, x, y }]. Products with the same numbers stand side by side, so that none hides another. */
export function points({ products }) {
  const counted = products.filter((p) => p.people !== null);
  const top = STEPS.find((n) => n >= Math.max(10, ...counted.map((p) => p.people))) ?? STEPS.at(-1);
  const x = (n) => L + 14 + (Math.log1p(Math.min(n, top)) / Math.log1p(top)) * (W - L - R - 28);
  const y = (d) => H - B - (Math.min(d, DAYS) / DAYS) * (H - T - B);
  const same = new Map();
  const dots = counted.map((p) => {
    const at = `${p.people}/${p.days}`, n = same.get(at) ?? 0;
    same.set(at, n + 1);
    return { p, x: x(p.people) + n * (2 * DOT + 2), y: y(p.days) };
  });
  return { dots, x, y, top };
}

/** Pure: which names fit, the best products first: [{ p, x, y, side }]. A name that would cover a point or another name is left to the table and the tooltip. */
export function names(dots) {
  const taken = dots.map((d) => [d.x - DOT - 2, d.y - DOT - 2, d.x + DOT + 2, d.y + DOT + 2]), out = [];
  for (const d of dots) {
    const w = wide(short(d.p.site));
    for (const [side, x, y] of [['start', d.x + 11, d.y + 4], ['end', d.x - 11, d.y + 4], ['middle', d.x, d.y - 12], ['middle', d.x, d.y + 20]]) {
      const from = side === 'start' ? x : side === 'end' ? x - w : x - w / 2;
      const box = [from - 2, y - 11, from + w + 2, y + 4];
      if (box[0] < L || box[2] > W || box[1] < 0 || box[3] > H - B) continue;
      if (taken.some((t) => box[0] < t[2] && t[0] < box[2] && box[1] < t[3] && t[1] < box[3])) continue;
      taken.push(box);
      out.push({ p: d.p, x, y, side });
      break;
    }
  }
  return out;
}

export function stagesChart(data) {
  const { stages, products, axes } = data, { dots, x, y, top } = points(data);
  const name = (key) => stages.find((l) => l.key === key)?.name ?? key;
  // The lines are the needs of the stages, so a line that GEL moves moves here too.
  const lines = [...new Set(stages.map((l) => l.needs.people).filter(Boolean))], high = [...new Set(stages.map((l) => l.needs.days).filter(Boolean))];
  const ticks = [...new Set([0, ...lines, ...STEPS.filter((n) => n > Math.max(0, ...lines))])].filter((n) => n <= top);
  const grid = ticks.map((n) => `<line x1="${x(n).toFixed(1)}" x2="${x(n).toFixed(1)}" y1="${T}" y2="${H - B}" stroke="${lines.includes(n) ? 'var(--dim)' : 'var(--line)'}"${lines.includes(n) ? ' stroke-dasharray="4 5" opacity=".7"' : ''}/><text x="${x(n).toFixed(1)}" y="${H - B + 19}" text-anchor="middle">${fmt(n)}</text>`).join('')
    + [...new Set([0, ...high, 15, DAYS])].map((n) => `<line x1="${L}" x2="${W - R}" y1="${y(n).toFixed(1)}" y2="${y(n).toFixed(1)}" stroke="${high.includes(n) ? 'var(--dim)' : 'var(--line)'}"${high.includes(n) ? ' stroke-dasharray="4 5" opacity=".7"' : ''}/><text x="${L - 9}" y="${(y(n) + 4).toFixed(1)}" text-anchor="end">${n}</text>`).join('');
  const marks = dots.map(({ p, x: cx, y: cy }) => {
    const says = `${p.site}: ${name(p.stage)}. ${fmt(p.people)} people on ${p.days} days.${p.holds ? '' : ' It does not hold up.'}${p.chase ? ` Chases ${name(p.chase).toLowerCase()}: ${p.next.join('; ')}.` : ''}`;
    return `<a href="#${esc(p.site)}" aria-label="${esc(says)}"><title>${esc(says)}</title><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="12" fill="transparent"/><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${DOT}" ${dot(color(stages, p.stage), p.holds)}/></a>`;
  }).join('');
  const labels = names(dots).map((l) => `<text x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}" text-anchor="${l.side}" fill="var(--ink)">${esc(short(l.p.site))}</text>`).join('');
  const key = (c, holds, text) => `<li><svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="${holds ? 6 : 5}" ${dot(c, holds)}/></svg>${text}</li>`;
  const uncounted = products.length - dots.length;
  return `<div class="lvc"><ul class="lvg">${[...stages].reverse().map((l) => key(color(stages, l.key), true, esc(l.name))).join('')}${key('var(--dim)', false, 'Does not hold up')}</ul><div class="lvs" tabindex="0" role="region" aria-label="Chart of all products"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(axes.x.label)} and ${esc(axes.y.label.toLowerCase())}, one point per product" font-size="12" fill="var(--dim)">${grid}<text x="${W - R}" y="${H - 8}" text-anchor="end">${esc(axes.x.label)}</text><text x="${L - 36}" y="13">${esc(axes.y.label)}</text>${marks}<g pointer-events="none">${labels}</g></svg></div><p>The dashed lines are what a stage asks for. A point opens its line in the table.${uncounted ? ` ${uncounted} product${uncounted === 1 ? ' is' : 's are'} not on the chart, because nobody counts the visitors.` : ''}</p></div>`;
}
