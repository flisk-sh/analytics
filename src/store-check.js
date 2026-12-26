// The way in for the check that runs after each deploy (scripts/store-check.mjs, docs/adr/0014): one test record, written by the
// same code as a visit. The deploy signs it with CF_API_TOKEN, the read token that it gives this Worker anyway
// (scripts/worker-secrets.mjs), so there is no new key. The token itself is never sent, and a signature is good for one body and
// five minutes.

// Every test record is stored under this name. It has no dot, so it can never be a site (validDomain in stats.js), and every
// query names its sites: no page, no /api/issues and no /api/trends can read it.
export const CHECK_SITE = 'store-check';
export const CHECK_HEADER = 'x-store-check';
const FRESH_MS = 5 * 60_000;

const bytes = (s) => new TextEncoder().encode(s);
const text = (at, body) => bytes(`${CHECK_SITE}|${at}|${body}`);
const keyOf = (secret, use) => crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [use]);

/** The header for this body: "<epoch ms>.<HMAC-SHA-256 in hex>". */
export async function signCheck(secret, body, now = Date.now()) {
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await keyOf(secret, 'sign'), text(now, body)));
  return `${now}.${Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** The body of a rightly signed request, or null. */
export async function checkBody(request, secret, now = Date.now()) {
  const [, at, mac] = /^(\d{13})\.([0-9a-f]{64})$/.exec(request.headers.get(CHECK_HEADER) || '') ?? [];
  if (!secret || !at || Math.abs(now - Number(at)) > FRESH_MS) return null;
  const body = await request.text();
  const sent = Uint8Array.from(mac.match(/../g), (h) => Number.parseInt(h, 16));
  return (await crypto.subtle.verify('HMAC', await keyOf(secret, 'verify'), sent, text(at, body))) ? body : null;
}
