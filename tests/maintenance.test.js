// Onderhoud (world.maintenance): de server en de cron-worker schrijven niets zolang scripts/deploy.sh de database kopieert.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { cronTick } from '../functions/lib/crontick.js';

// D1-achtige database in het geheugen (node:sqlite) met alle migraties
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

test('onderhoud: elk spelverzoek krijgt 503, de cron doet niets; daarna loopt alles verder', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, seasonDays: 28, teamSize: 2, seed: 5, bots: 0 })).status, 200);
  const reg = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  assert.equal(reg.status, 200, JSON.stringify(reg.data));
  assert.equal((await call('GET', '/state', null, reg.cookie)).status, 200);

  const one = (q) => db.raw.prepare(q).get();
  db.raw.prepare('UPDATE world SET maintenance = 1, cron_at = 5').run();
  const seen = one("SELECT last_seen FROM players WHERE name = 'Anna'").last_seen;
  for (const [method, path, body] of [['GET', '/info'], ['GET', '/state'], ['POST', '/build', { type: 'house', tile: 1 }], ['POST', '/login', { name: 'Anna', password: 'geheim123' }]]) {
    const r = await call(method, path, body, reg.cookie);
    assert.equal(r.status, 503, path);
    assert.equal(r.data.maintenance, true, path);
    assert.match(r.data.error, /onderhoud/);
  }
  db.raw.prepare("UPDATE players SET last_seen = 1 WHERE name = 'Anna'").run();
  await call('GET', '/state', null, reg.cookie);
  assert.equal(one("SELECT last_seen FROM players WHERE name = 'Anna'").last_seen, 1, 'niets geschreven');
  assert.deepEqual(await cronTick(db, Date.now()), { maintenance: true });
  assert.equal(one('SELECT cron_at FROM world').cron_at, 5, 'cron schrijft niets');
  assert.ok(seen > 1);

  db.raw.prepare('UPDATE world SET maintenance = 0').run();
  const after = await call('GET', '/state', null, reg.cookie);
  assert.equal(after.status, 200, JSON.stringify(after.data));
  assert.ok(one("SELECT last_seen FROM players WHERE name = 'Anna'").last_seen > 1, 'speelt weer verder');
});
