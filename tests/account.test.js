// Het account beschermen (functions/lib/account.js): een rem op het raden van wachtwoorden, wijzigen en herstellen, andere toestellen afmelden, opruimen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handle } from '../functions/lib/routes.js';
import { cronTick } from '../functions/lib/crontick.js';
import { wrapDb } from '../functions/lib/http.js';
import { TRIES, sweep } from '../functions/lib/account.js';

const clock = Date.now; let skip = 0; Date.now = () => clock() + skip;
async function world() {
  skip = 0;
  const raw = new DatabaseSync(':memory:'); const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a), first: async () => raw.prepare(sql).get(...args) ?? null, all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  const db = { prepare: (s) => stmt(s), batch: async (l) => { const o = []; for (const s of l) o.push(await s.run()); return o; } };
  const env = { DB: db, ADMIN_KEY: 'geheime-sleutel' };
  const call = async (method, path, body, { cookie, ip = '1.1.1.1', key } = {}) => {
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, ...(cookie ? { cookie } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body && JSON.stringify(body) }), env, waitUntil: () => {} });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  const adm = (path, body) => call('POST', path, body, { key: env.ADMIN_KEY });
  await adm('/admin/reset', { teamSize: 2, seed: 7, bots: 0 });
  const reg = await call('POST', '/register', { name: 'Anna', password: 'geheim123' });
  return { db, raw, call, adm, reg, count: (t) => raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n };
}
const login = (w, password, o, name = 'Anna') => w.call('POST', '/login', { name, password }, o);

test('een rem op het raden: na enkele foute wachtwoorden even niet meer, ook niet met het juiste; een ander adres en een ander moment wel', async () => {
  const w = await world();
  for (let i = 0; i < TRIES.both; i++) assert.equal((await login(w, `fout${i}`)).status, 401);
  const stop = await login(w, 'geheim123'); assert.equal(stop.status, 429); assert.match(stop.data.error, /over \d+ minuten/);
  assert.equal((await login(w, 'geheim123', { ip: '2.2.2.2' })).status, 200, 'de speler zelf, op een ander adres, raakt er gewoon in');
  assert.equal((await login(w, 'geheim123', undefined, 'ANNA')).status, 429, 'hoofdletters helpen niet');
  skip = TRIES.ms + 1000; assert.equal((await login(w, 'geheim123')).status, 200, 'een kwartier later weer');
  // wie één keer mistikt, begint na het juiste wachtwoord opnieuw te tellen
  for (let r = 0; r < 3; r++) { for (let i = 0; i < TRIES.both - 1; i++) await login(w, 'mis', { ip: '3.3.3.3' }); assert.equal((await login(w, 'geheim123', { ip: '3.3.3.3' })).status, 200); }
});

test('één adres kan niet alle accounts aflopen, en registreren met de naam van een ander is ook een poging', async () => {
  const w = await world();
  let n = 0; while (n < 200 && (await login(w, 'fout', { ip: '9.9.9.9' }, `Speler${n}`)).status === 401) n++;
  assert.equal(n, TRIES.from);
  let k = 0; while (k < 50 && (await w.call('POST', '/register', { name: 'Anna', password: `raden${k}xx` }, { ip: '8.8.8.8' })).status === 400) k++;
  assert.equal(k, TRIES.both);
});

test('de beheerderssleutel raden gaat ook niet', async () => {
  const w = await world();
  for (let i = 0; i < TRIES.admin; i++) assert.equal((await w.call('GET', '/admin/status', null, { key: `fout${i}` })).status, 403);
  assert.equal((await w.call('GET', '/admin/status', null, { key: 'nog een' })).status, 429);
  assert.equal((await w.call('GET', '/admin/status', null, { key: 'geheime-sleutel' })).status, 200, 'wie de sleutel heeft, kan altijd binnen');
});

test('wachtwoord wijzigen: enkel met het huidige, minstens 8 tekens, en de andere toestellen worden afgemeld', async () => {
  const w = await world(); const other = await login(w, 'geheim123');
  const go = (old, password) => w.call('POST', '/password', { old, password }, { cookie: w.reg.cookie });
  assert.equal((await go('mis', 'nieuwgeheim')).status, 403);
  assert.match((await go('geheim123', 'kort')).data.error, /minstens 8/); assert.equal((await go('geheim123', 'geheim123')).status, 400);
  assert.equal((await go('geheim123', 'nieuwgeheim')).status, 200);
  assert.equal((await w.call('GET', '/reports', null, { cookie: w.reg.cookie })).status, 200, 'hier blijf je aangemeld');
  assert.equal((await w.call('GET', '/reports', null, { cookie: other.cookie })).status, 401);
  assert.equal((await login(w, 'geheim123')).status, 401); assert.equal((await login(w, 'nieuwgeheim')).status, 200);
  assert.equal((await w.call('POST', '/password', { old: 'nieuwgeheim', password: 'nogeentje' })).status, 401, 'niet zonder aanmelden');
});

test('andere toestellen afmelden, en een tijdelijk wachtwoord van de spelleider', async () => {
  const w = await world(); const b = await login(w, 'geheim123');
  const r = await w.call('POST', '/logout/others', {}, { cookie: w.reg.cookie }); assert.deepEqual([r.status, r.data.n], [200, 1]);
  assert.equal((await w.call('GET', '/reports', null, { cookie: b.cookie })).status, 401); assert.equal((await w.call('GET', '/reports', null, { cookie: w.reg.cookie })).status, 200);
  assert.equal((await w.call('POST', '/admin/password', { name: 'Anna' })).status, 403, 'enkel het beheer');
  const t = await w.adm('/admin/password', { name: 'anna' }); assert.equal(t.status, 200); assert.match(t.data.password, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  assert.equal((await login(w, 'geheim123')).status, 401); assert.equal((await login(w, t.data.password)).status, 200);
  assert.equal((await w.adm('/admin/password', { name: 'Niemand' })).status, 404);
});

test('verlopen sessies en oude pogingen verdwijnen elk uur vanzelf', async () => {
  const w = await world(); await login(w, 'geheim123'); await login(w, 'fout');
  w.raw.prepare('UPDATE sessions SET expires_at = ? WHERE rowid = 1').run(Date.now() - 1);
  await sweep(w.db, Date.now()); assert.equal(w.count('sessions'), 1); assert.ok(w.count('login_tries') > 0, 'een poging van net telt nog');
  skip = TRIES.ms + 5000; await sweep(w.db, Date.now()); assert.equal(w.count('login_tries'), 0);
  // in de cron: één keer per uur
  await login(w, 'fout'); let n = 0; const day = Math.floor(Date.now() / 3600000) * 3600000 + 2 * 3600000;
  for (let m = 0; m < 60; m += 1) { const had = w.count('login_tries'); await cronTick(wrapDb(w.db), day + m * 60000); if (had && !w.count('login_tries')) n++; }
  assert.equal(n, 1);
});
