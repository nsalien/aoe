// Menscontrole (functions/lib/human.js): enkel gewone browsers, en 'Speel je nog?' om de 30 minuten met een nieuwe
// sessiesleutel bij elke bevestiging; met Cloudflare Turnstile enkel met een geldig bewijs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { HUMAN } from '../functions/lib/human.js';

async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => {
      const r = raw.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; } };
}

const BROWSER = { 'sec-fetch-mode': 'cors', 'sec-fetch-site': 'same-origin', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/142 Safari/537.36' };

// de echte site draait op https: daar staat de menscontrole standaard aan
async function world(envExtra = {}) {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k', ...envExtra };
  const call = async (method, path, body, cookie, headers = BROWSER) => {
    const h = { 'content-type': 'application/json', 'x-admin-key': 'k', ...headers };
    if (cookie) h.cookie = cookie;
    const res = await handle({ request: new Request(`https://spel.test/api${path}`, { method, headers: h, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 5, bots: 0 })).status, 200);
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  return { db, env, call, sql, one };
}

test('menscontrole: een script (geen browser) wordt geweigerd en komt in het logboek, zonder online te tellen', async () => {
  const { call, sql, one } = await world();
  const reg = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  assert.equal(reg.status, 200, JSON.stringify(reg.data));
  assert.equal((await call('GET', '/state?v=1', null, reg.cookie)).status, 200, 'een browser speelt gewoon');
  sql("UPDATE players SET last_seen = 5 WHERE name = 'Anna'");
  for (const headers of [{}, { 'user-agent': 'python-requests/2.32' }, { 'sec-fetch-mode': 'cors' }, { ...BROWSER, 'user-agent': 'Mozilla/5.0 HeadlessChrome/142' }]) {
    const r = await call('GET', '/state?v=1', null, reg.cookie, headers);
    assert.equal(r.status, 403, JSON.stringify(headers));
    assert.match(r.data.error, /gewone browser/);
  }
  const wd = await call('GET', '/state?v=1&wd=1', null, reg.cookie);
  assert.equal(wd.status, 403, 'een gestuurde browser (Selenium, Puppeteer) ook');
  const a = one("SELECT last_seen, odd_n, odd_log FROM players WHERE name = 'Anna'");
  assert.equal(a.last_seen, 5, 'een geweigerd verzoek houdt niemand online');
  assert.equal(a.odd_n, 1);
  assert.deepEqual(JSON.parse(a.odd_log)[0].slice(1), ['GET /state?v=1', 'geweigerd']);
  // ook aanmelden en /info: enkel uit een browser
  assert.equal((await call('POST', '/login', { name: 'Anna', password: 'geheim123' }, null, {})).status, 403);
  assert.equal((await call('GET', '/info', null, null, { 'user-agent': 'curl/8.5' })).status, 403);
  assert.equal((await call('POST', '/login', { name: 'Anna', password: 'geheim123' })).status, 200);
});

test("menscontrole: na 30 minuten 'Speel je nog?' (428); bevestigen geeft een nieuwe sleutel, de oude vervalt", async () => {
  const { call, sql, one } = await world();
  const reg = await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greek' });
  let st = await call('GET', '/state?v=1', null, reg.cookie);
  assert.equal(st.status, 200);
  assert.ok(st.data.human && st.data.human.until > Date.now() + HUMAN.ms - 5000, 'aanmelden zonder Turnstile = bevestigd');
  assert.equal(st.data.human.site, null);
  // 31 minuten later: elk spelverzoek wacht op een bevestiging, ook acties
  sql('UPDATE sessions SET human_at = ?', Date.now() - HUMAN.ms - 60000);
  sql("UPDATE players SET last_seen = 5 WHERE name = 'Bert'");
  st = await call('GET', '/state?v=1', null, reg.cookie);
  assert.equal(st.status, 428);
  assert.equal(st.data.human, true);
  assert.equal(st.data.fresh, false);
  assert.equal((await call('POST', '/villagers', { food: 1 }, reg.cookie)).status, 428);
  assert.equal((await call('GET', '/leaderboard', null, reg.cookie)).status, 428);
  let b = one("SELECT last_seen, hc_n FROM players WHERE name = 'Bert'");
  assert.equal(b.last_seen, 5, 'niet online zolang er niet bevestigd is');
  assert.equal(b.hc_n, 1, 'hooguit één keer per minuut geteld');
  // bevestigen: een nieuwe sleutel
  const ok = await call('POST', '/human', {}, reg.cookie);
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.ok(ok.cookie && ok.cookie !== reg.cookie, 'nieuwe sessiesleutel');
  assert.ok(ok.data.until > Date.now() + HUMAN.ms - 5000);
  assert.equal((await call('GET', '/state?v=1', null, ok.cookie)).status, 200);
  // de oude sleutel werkt nog even (verzoeken die onderweg waren), daarna niet meer
  assert.equal((await call('GET', '/state?v=1', null, reg.cookie)).status, 200);
  const old = one('SELECT expires_at FROM sessions ORDER BY expires_at LIMIT 1').expires_at;
  assert.ok(old <= Date.now() + HUMAN.oldMs, 'de oude sleutel vervalt na HUMAN.oldMs');
  sql('UPDATE sessions SET expires_at = ? WHERE expires_at = ?', Date.now() - 1, old);
  assert.equal((await call('GET', '/state?v=1', null, reg.cookie)).status, 401, 'een gekopieerde sleutel werkt niet meer');
  b = one("SELECT last_seen FROM players WHERE name = 'Bert'");
  assert.ok(b.last_seen > 5);
  // /human zelf vraagt geen bevestiging, maar wel een browser
  assert.equal((await call('POST', '/human', {}, ok.cookie, {})).status, 403);
});

test('menscontrole met Turnstile: aanmelden is nog niet bevestigd, enkel een geldig bewijs van deze site telt', async () => {
  const seen = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    assert.equal(String(url), 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    const token = opts.body.get('response');
    seen.push({ secret: opts.body.get('secret'), token });
    const ok = token === 'goed' || token === 'elders';
    return new Response(JSON.stringify({ success: ok, hostname: token === 'elders' ? 'andere.site' : 'spel.test', action: 'human' }));
  };
  try {
    const { call, one } = await world({ TURNSTILE_SITEKEY: '0xPUBLIEK', TURNSTILE_SECRET: '0xGEHEIM' });
    const reg = await call('POST', '/register', { name: 'Cas', password: 'geheim123', civ: 'greek' });
    assert.equal(reg.status, 200);
    let st = await call('GET', '/state?v=1', null, reg.cookie);
    assert.equal(st.status, 428, 'een nieuwe sessie moet eerst de controle doen (een script dat aanmeldt, raakt niet binnen)');
    assert.equal(st.data.fresh, true);
    assert.equal(st.data.site, '0xPUBLIEK');
    for (const body of [{}, { token: 'fout' }, { token: 'elders' }]) {
      const r = await call('POST', '/human', body, reg.cookie);
      assert.equal(r.status, 403, JSON.stringify(body));
    }
    const ok = await call('POST', '/human', { token: 'goed' }, reg.cookie);
    assert.equal(ok.status, 200);
    assert.ok(seen.every((s) => s.secret === '0xGEHEIM'));
    st = await call('GET', '/state?v=1', null, ok.cookie);
    assert.equal(st.status, 200);
    assert.equal(st.data.human.site, '0xPUBLIEK');
    const login = await call('POST', '/login', { name: 'Cas', password: 'geheim123' });
    assert.equal((await call('GET', '/state?v=1', null, login.cookie)).status, 428, 'ook na aanmelden');
    assert.equal(one("SELECT COUNT(*) AS c FROM sessions WHERE human_at > 0").c, 2, 'enkel de bevestigde sleutels (nieuw + de oude, die zo vervalt)');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('menscontrole: het beheer kan ze uitzetten en ziet de stand; lokaal (http) staat ze uit', async () => {
  const { call } = await world();
  const reg = await call('POST', '/register', { name: 'Dirk', password: 'geheim123', civ: 'greek' });
  let s = await call('GET', '/admin/status');
  assert.deepEqual(s.data.guard, { strict: true, human: true, turnstile: false, set: false });
  assert.ok(s.data.players.find((p) => p.name === 'Dirk').human_at > 0);
  assert.equal((await call('POST', '/admin/guard', { strict: false, human: false })).status, 200);
  s = await call('GET', '/admin/status');
  assert.deepEqual(s.data.guard, { strict: false, human: false, turnstile: false, set: true });
  assert.equal((await call('GET', '/state?v=1', null, reg.cookie, {})).status, 200, 'uitgezet: ook zonder browser');

  // lokaal en in de tests (http): geen controle, tenzij het beheer ze aanzet
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const local = async (method, path, body, cookie) => {
    const h = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) h.cookie = cookie;
    const res = await handle({ request: new Request(`http://localhost/api${path}`, { method, headers: h, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await local('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 5, bots: 0 });
  const r = await local('POST', '/register', { name: 'Eva', password: 'geheim123', civ: 'greek' });
  const st = await local('GET', '/state?v=1', null, r.cookie);
  assert.equal(st.status, 200);
  assert.equal(st.data.human, null);
  await local('POST', '/admin/guard', { strict: true, human: true });
  assert.equal((await local('GET', '/state?v=1', null, r.cookie)).status, 403, 'aangezet: ook lokaal');
});
