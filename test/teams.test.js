import { beforeEach, describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { handleBeacon, resetSitesCache } from '../src/ingest.js';
import { listedOwner, listedReader } from '../src/teams.js';
import * as teams from '../src/teams.js';
import { addSite, deletePerson, fliskSites, may, moveSites, removeSite, sitesOf } from '../src/sites.js';
import { verifyServiceJwt, callersWithKeys } from '../src/service-jwt.js';
import { beacon, fakeEnv, sqliteD1 } from './helpers.js';
import { makeSession } from './session.js';

const ORIGIN = 'https://analytics.flisk.si';
const TEAM = `team_${'a'.repeat(32)}`;
const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const b64u = (b) => Buffer.from(b).toString('base64url');
const PRIVATE = b64u(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
const PUBLIC = b64u(await crypto.subtle.exportKey('raw', pair.publicKey));
const ann = { login: 'ann', id: 7 }, ben = { login: 'ben', id: 8 }, eve = { login: 'eve', id: 9 };

let env, roles, down, asked;
beforeEach(() => {
  teams.resetTeams();
  resetSitesCache();
  roles = { 7: 'admin', 8: 'member' };
  down = false;
  asked = [];
  const LOGIN = {
    fetch: async (req) => {
      if (down) return new Response('', { status: 502 });
      const who = await verifyServiceJwt(req.headers.get('authorization').slice(7), { callers: callersWithKeys({ analytics: { actions: ['team_list'], why: ['person'] } }, { FS1_PUB_ANALYTICS_202612300000: PUBLIC }), aud: 'https://login.flisk.si', action: 'team_list', now: JSON.parse(Buffer.from(req.headers.get('authorization').split('.')[1], 'base64url')).iat });
      asked.push(who.githubId);
      const role = roles[who.githubId];
      return Response.json({ teams: role ? [{ id: TEAM, name: 'Flisk', role }] : [], invites: [] });
    },
  };
  env = fakeEnv({ DB: sqliteD1({ 'flisk.sh': 'ann', 'ben.example': 'ben' }), LOGIN, FS1_KEY_202612300000: PRIVATE, ALLOWED_LOGINS: 'ann', OPEN_SIGN_IN: '1' });
  for (const p of [ann, ben, eve]) env.DB.db.query('INSERT INTO people (login, github_id) VALUES (?, ?)').run(p.login, p.id);
});
const owner = (domain) => env.DB.db.query('SELECT owner FROM sites WHERE domain = ?').get(domain)?.owner;
const moveSite = async (e, who, domain, to) => (await moveSites(e, who, [domain], to)).moved === 1;
const share = () => moveSite(env, ann, 'flisk.sh', TEAM);

describe('who may see and change a team website', () => {
  test('its members see it, admins also change it, others neither', async () => {
    expect(await share()).toBe(true);
    expect(owner('flisk.sh')).toBe(TEAM);
    expect([await may(env, ann, 'read', 'flisk.sh'), await may(env, ann, 'change', 'flisk.sh')]).toEqual([true, true]);
    expect([await may(env, ben, 'read', 'flisk.sh'), await may(env, ben, 'change', 'flisk.sh')]).toEqual([true, false]);
    expect([await may(env, eve, 'read', 'flisk.sh'), await may(env, eve, 'change', 'flisk.sh')]).toEqual([false, false]);
    expect(await sitesOf(env, ben)).toEqual(['ben.example', 'flisk.sh']);
    expect(await sitesOf(env, eve)).toEqual([]);
  });

  test('an API key, which gives only the name, sees the same', async () => {
    await share();
    expect(await may(env, { login: 'ben' }, 'read', 'flisk.sh')).toBe(true);
  });

  test('only the owner who is an admin moves a website, and a member cannot take one back', async () => {
    expect(await moveSite(env, ben, 'ben.example', TEAM)).toBe(false);
    expect(await moveSite(env, ann, 'ben.example', TEAM)).toBe(false);
    await share();
    expect(await moveSite(env, ben, 'flisk.sh', '')).toBe(false);
    expect(await removeSite(env, ben, 'flisk.sh')).toBe(false);
    expect(await moveSite(env, ann, 'flisk.sh', '')).toBe(true);
    expect(owner('flisk.sh')).toBe('ann');
  });

  test('a member who adds a team website again is told it is there already', async () => {
    await share();
    expect(await addSite(env, 'ben', 'flisk.sh')).toEqual({ domain: 'flisk.sh', created: false });
    expect((await addSite(env, 'eve', 'flisk.sh')).status).toBe(403);
  });

  test('a removed member is out after 15 minutes at the latest, and at once for a change', async () => {
    await share();
    const t = Date.now();
    expect(await teams.mayUse(env, ben, 'read', TEAM, t)).toBe(true);
    delete roles[8];
    expect(await teams.mayUse(env, ben, 'read', TEAM, t + teams.FRESH_MS - 1)).toBe(true);
    expect(await teams.mayUse(env, ben, 'read', TEAM, t + teams.FRESH_MS)).toBe(false);
    roles[7] = 'member';
    expect(await teams.mayUse(env, ann, 'change', TEAM, t)).toBe(false);
  });

  test('when Login is down the last answer is good for one hour for reading, and nothing is changed', async () => {
    await share();
    const t = Date.now();
    await teams.teamsOf(env, ann, { now: t });
    down = true;
    expect(await teams.mayUse(env, ann, 'read', TEAM, t + teams.FRESH_MS)).toBe(true);
    expect(await teams.mayUse(env, ann, 'change', TEAM, t + teams.FRESH_MS)).toBe(false);
    expect(await teams.mayUse(env, ann, 'read', TEAM, t + teams.STALE_MS)).toBe(false);
  });

  test('without a key from flisk-sh/secrets nothing is asked and there are no teams', async () => {
    delete env.FS1_KEY_202612300000;
    expect(await sitesOf(env, ann)).toEqual(['flisk.sh']);
    expect(asked).toEqual([]);
  });
});

describe('the limits of a move', () => {
  test('a team without one of Flisk’s own people takes no website', async () => {
    env.ALLOWED_LOGINS = 'odykyi';
    expect(await moveSite(env, ann, 'flisk.sh', TEAM)).toBe(false);
    expect(owner('flisk.sh')).toBe('ann');
  });

  test('taking back counts against the limit of a person', async () => {
    await share();
    env.ALLOWED_LOGINS = 'odykyi';
    env.PERSON_SITES = '0';
    env.DB.db.query('UPDATE team_people SET login = ? WHERE login = ?').run('odykyi', 'ann');
    env.DB.db.query("INSERT INTO team_people VALUES ('ann', ?, 'Flisk', 'admin')").run(TEAM);
    teams.resetTeams();
    expect((await moveSites(env, ann, ['flisk.sh'], '')).error).toContain('Nothing was moved');
    expect(owner('flisk.sh')).toBe(TEAM);
  });

  test('when Login is down nothing is moved, and the page says why', async () => {
    down = true;
    expect((await moveSites(env, ann, ['flisk.sh'], TEAM)).error).toContain('did not answer');
  });
});

describe('what a team changes elsewhere', () => {
  test('members are not counted on the team website', async () => {
    await share();
    await sitesOf(env, ben);
    const points = () => env.points.length;
    const cookie = (await makeSession(env, 'ben', Date.now(), 8)).split(';')[0];
    await handleBeacon(beacon({ d: 'flisk.sh', p: '/' }, { cookie, origin: 'https://flisk.sh' }), env);
    expect(points()).toBe(0);
    await handleBeacon(beacon({ d: 'flisk.sh', p: '/' }, { origin: 'https://flisk.sh' }), env);
    expect(points()).toBe(1);
  });

  test('Flisk websites and their readers keep having no personal limits', async () => {
    await share();
    await sitesOf(env, ben);
    expect(await listedOwner(env, TEAM)).toBe(true);
    expect(await listedReader(env, 'ben')).toBe(true);
    expect(await listedReader(env, 'eve')).toBe(false);
    expect((await fliskSites(env)).sort()).toEqual(['flisk.sh']);
  });

  test('deleting your data leaves the team website and takes your team rows', async () => {
    await share();
    await sitesOf(env, ben);
    await deletePerson(env, 'ben');
    expect(owner('flisk.sh')).toBe(TEAM);
    expect(env.DB.db.query('SELECT login FROM team_people').all()).toEqual([{ login: 'ann' }]);
  });
});

describe('the routes', () => {
  const call = async (who, path, init = {}) => {
    const cookie = (await makeSession(env, who.login, Date.now(), who.id)).split(';')[0];
    return handle(new Request(ORIGIN + path, { ...init, headers: { cookie, origin: ORIGIN, ...init.headers } }), env);
  };
  const move = (who, to, domain = 'flisk.sh') => call(who, '/team', { method: 'POST', body: new URLSearchParams({ to, domain }) });

  test('the admin moves a website on /team, and the member then lists it', async () => {
    expect(await (await call(ann, '/team')).text()).toContain('flisk.sh');
    expect((await move(ann, TEAM)).status).toBe(200);
    expect((await (await call(ben, '/api/sites')).json()).sites.map((s) => s.domain)).toEqual(['ben.example', 'flisk.sh']);
    expect(await (await call(ben, '/site/flisk.sh')).text()).not.toContain('href="/site/flisk.sh/remove">Remove');
    expect(await (await call(ann, '/site/flisk.sh')).text()).toContain('href="/site/flisk.sh/remove">Remove');
    const listed = (await (await call(ben, '/api/sites')).json()).sites;
    expect(listed.find((s) => s.domain === 'flisk.sh').readOnly).toBe(true);
    expect((await call(ben, '/site/flisk.sh/remove')).status).toBe(404);
    expect((await call(eve, '/site/flisk.sh')).status).toBe(404);
    expect((await call(eve, '/api/stats?site=flisk.sh')).status).toBe(404);
  });

  test('a member is told they are no admin, and a move from another page is refused', async () => {
    expect(await (await call(ben, '/team')).text()).toContain('not an admin of a team');
    expect((await move(ben, TEAM, 'ben.example')).status).toBe(400);
    expect((await call(ann, '/team', { method: 'POST', body: new URLSearchParams({ to: TEAM, domain: 'flisk.sh' }), headers: { origin: 'https://evil.example' } })).status).toBe(403);
    expect(owner('flisk.sh')).toBe('ann');
  });
});
