// Did the bounce rate change, or is the difference chance? (docs/adr/0032). Pure: two counts in, one answer out.
// The rate of a small site moves by itself: with 50 visits in each period, 72% and 58% can be the same site on two ordinary weeks.

// Under this many visits in either period there is no answer at all.
export const MIN_VISITS = 30;

/**
 * now, before: { sessions, bounces }. null when either period has too few visits.
 * `points`: the difference in percentage points. `margin`: how far it can be off (95%). `verdict`: 'lower', 'higher' or 'unclear'.
 */
export function bounceChange(now, before) {
  if (!(now?.sessions >= MIN_VISITS) || !(before?.sessions >= MIN_VISITS)) return null;
  const a = now.bounces / now.sessions, b = before.bounces / before.sessions;
  // One visit added on each side, so that 0% and 100% do not claim to be exact.
  const spread = (x) => { const n = x.sessions + 2, p = (x.bounces + 1) / n; return (p * (1 - p)) / n; };
  const margin = 196 * Math.sqrt(spread(now) + spread(before)), points = (a - b) * 100;
  return {
    points: Math.round(points), margin: Math.ceil(margin), visits: now.sessions, visitsBefore: before.sessions,
    verdict: Math.abs(points) <= margin ? 'unclear' : points < 0 ? 'lower' : 'higher',
  };
}
