// Two accounts in one browser: a page that was opened as one of them shows and changes nothing of the other (src/old-tab.js).
import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { fakeEnv } from './helpers.js';
import { makeSession } from './session.js';

const O = 'https://analytics.flisk.si';
const env = () => fakeEnv({ OPEN_SIGN_IN: '1' });
const cookieOf = async (e, login, id) => (await makeSession(e, login, Date.now(), id)).split(';')[0];
const post = (e, cookie, path, fields) => handle(new Request(O + path, { method: 'POST', headers: { cookie, origin: O }, body: new URLSearchParams(fields) }), e);

test('every form names the account of the page, its calls send it, and Switch account opens the picker', async () => {
  const e = env(), cookie = await cookieOf(e, 'ada', 1);
  for (const path of ['/', '/new', '/keys', '/data', '/ignore']) {
    const html = await (await handle(new Request(O + path, { headers: { cookie } }), e)).text();
    for (const f of html.match(/<form\b[^>]*method="post"[^>]*>/g)) expect(f).toMatch(/action="[^"?#]+\?as=1"/);
    expect(html).toContain("h.set('x-flisk-account','1')");
    expect(html).toContain('<span class="m" data-flisk-login data-flisk-as="1">ada</span>'); // the org bar's Log out sends it as ?as=
    expect(html).toContain('href="/auth/start?switch=1"');
  }
});

test('after a switch the old tab gets 409 and changes nothing', async () => {
  const e = env(), ben = await cookieOf(e, 'ben', 2);
  const res = await post(e, ben, '/sites?as=1', { domain: 'ada.example' });
  expect(res.status).toBe(409);
  expect(await res.text()).toContain('signed in as ben');
  expect(e.sites.has('ada.example')).toBe(false);
  const out = await post(e, ben, '/auth/signout?as=1', {});
  expect(out.status).toBe(409);
  expect(out.headers.getSetCookie()).toEqual([]);
  const api = await handle(new Request(`${O}/api/sites`, { headers: { cookie: ben, 'x-flisk-account': '1' } }), e);
  expect(api.status).toBe(409);
  expect((await api.json()).code).toBe('other_account_now');
});

test('its own page, a page from before this check and the picker go on', async () => {
  const e = env(), ben = await cookieOf(e, 'ben', 2);
  expect((await post(e, ben, '/auth/signout?as=2', {})).status).toBe(303);
  expect((await post(e, ben, '/auth/signout', {})).status).toBe(303);
  expect((await handle(new Request(`${O}/auth/start?switch=1&as=ada`, { headers: { cookie: ben } }), { ...e, LOGIN_PUBLIC_KEY: 'x' })).status).toBe(302);
});
