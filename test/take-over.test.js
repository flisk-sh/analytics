// Adding a domain first does not keep its real owner out (docs/adr/0033). Real SQL.
import { describe, expect, test } from 'bun:test';
import { PROOF_PATH, provesDomain } from '../src/claim.js';
import { addSite } from '../src/sites.js';
import { fakeEnv, sqliteD1 } from './helpers.js';

const env = (over = {}) => fakeEnv({ OPEN_SIGN_IN: '1', PERSON_SITES: '3', PERSON_DOMAINS: '10', DB: sqliteD1({ 'mine.example': 'stranger' }), ...over });
const site = (files) => async (url) => {
  const hit = files[url];
  if (hit === undefined) return new Response('no', { status: 404 });
  return typeof hit === 'string' ? new Response(hit) : new Response(null, { status: 301, headers: { location: hit.to } });
};
const FILE = `https://mine.example${PROOF_PATH}`;
const owner = (e) => e.DB.db.query("SELECT owner FROM sites WHERE domain = 'mine.example'").get().owner;

describe('a domain that somebody else added', () => {
  test('stays theirs without a proof, and the answer says how to prove it', async () => {
    const e = env();
    const r = await addSite(e, 'Ana', 'mine.example', Date.now(), site({}));
    expect(r).toMatchObject({ status: 409, code: 'site_taken' });
    expect(r.error).toContain('belongs to someone else');
    expect(r.error).toContain(`${FILE} with the line "flisk-analytics ana"`);
    expect(owner(e)).toBe('stranger');
  });

  test('moves to the person the website names', async () => {
    const e = env();
    expect(await addSite(e, 'Ana', 'mine.example', Date.now(), site({ [FILE]: 'flisk-analytics ana\n' }))).toEqual({ domain: 'mine.example', created: true });
    expect(owner(e)).toBe('Ana');
  });

  test('does not move to a person the file does not name', async () => {
    const e = env();
    expect((await addSite(e, 'ben', 'mine.example', Date.now(), site({ [FILE]: 'flisk-analytics ana' }))).status).toBe(409);
    expect(owner(e)).toBe('stranger');
  });

  test('keeps to the limit of websites', async () => {
    const e = env({ PERSON_SITES: '0' });
    const r = await addSite(e, 'ana', 'mine.example', Date.now(), site({ [FILE]: 'flisk-analytics ana' }));
    expect(r.code).toBe('site_limit');
    expect(owner(e)).toBe('stranger');
  });

  test('a redirect counts to www only', async () => {
    const www = `https://www.mine.example${PROOF_PATH}`;
    expect(await provesDomain('ana', 'mine.example', site({ [FILE]: { to: www }, [www]: 'flisk-analytics ana' }))).toBe(true);
    const away = `https://evil.example${PROOF_PATH}`;
    expect(await provesDomain('ana', 'mine.example', site({ [FILE]: { to: away }, [away]: 'flisk-analytics ana' }))).toBe(false);
  });
});
