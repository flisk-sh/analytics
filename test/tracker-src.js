// The tracker as a browser runs it: a.js counts the visit, then h.js (which a.js loads) adds clicks and scroll, the two
// sharing window.flisk. A test runs both, in that order, inside one fake browser.
import { readFileSync } from 'node:fs';
export const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
export const trackerSrc = `var window = typeof window == 'object' ? window : {};\n${read('a.js')}\n${read('h.js')}`;
