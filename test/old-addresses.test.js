// The old addresses go on working after the move to one address for one kind of page (flisk-sh/.github docs/adr/0019).
import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { fakeEnv } from './helpers.js';
import { makeSession } from './session.js';

const O = 'https://analytics.flisk.si';
const cookieOf = async (e) => (await makeSession(e, 'odykyi', Date.now(), 1)).split(';')[0];

test('/auth/login still starts the sign-in, as /auth/start does', async () => {
  for (const path of ['/auth/start', '/auth/login']) {
    expect((await handle(new Request(O + path), fakeEnv())).headers.get('location')).toStartWith('https://login.flisk.si/start');
  }
});

test('/logout still signs out, and only by a POST from our pages', async () => {
  const e = fakeEnv(), cookie = await cookieOf(e);
  for (const path of ['/auth/signout', '/logout']) {
    const post = (origin) => handle(new Request(O + path, { method: 'POST', headers: { cookie, origin } }), e);
    expect((await post(O)).headers.get('set-cookie')).toContain('Max-Age=0');
    expect((await post('https://evil.example')).status).toBe(403);
  }
});

test('/tokens goes to /keys, and a form of an old page still makes a key', async () => {
  const e = fakeEnv(), cookie = await cookieOf(e);
  const res = await handle(new Request(O + '/tokens?x=1'), e);
  expect([res.status, res.headers.get('location')]).toEqual([301, '/keys?x=1']);
  const made = await handle(new Request(O + '/tokens', { method: 'POST', headers: { cookie, origin: O }, body: new URLSearchParams({ name: 'old page' }) }), e);
  expect(made.headers.get('location')).toBe('/keys');
});
