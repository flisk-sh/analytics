// Custom events ({ e: 'event', n } from a.js): a name and the page, nothing else. Stored as their own data point,
// blob14 = 'event' and the name in blob15, so no pageview number counts them.
// A name such as install_copied: lowercase a-z 0-9 . _ -, spaces become dashes, 40 characters at most.
export const cleanEvent = (n) => String(n ?? '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9._-]/g, '').slice(0, 40);
