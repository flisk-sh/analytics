// What a stored source means (docs/adr/0019). A page view that said nothing about where it came from is stored as "Direct / None",
// as always, and shown as "Unknown". A page opened from the same site is stored as "Same site": only the way in is a source.
export const NO_SOURCE = { source: 'Direct / None', channel: 'Direct' };
export const SAME_SITE = { source: 'Same site', channel: 'Same site' };
export const UNKNOWN = 'Unknown';

// In lower case, so a link that somebody tagged utm_source=direct names nobody either.
const NOT_KNOWN = new Set([NO_SOURCE.source, NO_SOURCE.channel, UNKNOWN, SAME_SITE.source, ''].map((s) => s.toLowerCase()));
/** Whether a source or channel, as stored or as shown, names where somebody came from. */
export const isKnown = (source) => !NOT_KNOWN.has(String(source ?? '').toLowerCase());
/** A stored source or channel as people read it. */
export const shown = (source) => { const s = String(source ?? ''); return s === NO_SOURCE.source || s === NO_SOURCE.channel ? UNKNOWN : s; };
/** The source of one record. A click or an event has none of its own: the page view before it has. */
export const sourceOf = (row) => (row.kind === 'click' || row.kind === 'event') && !isKnown(row.source) ? '' : shown(row.source);
