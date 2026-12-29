// Rekentijd op de server (±10 ms per verzoek op het gratis plan). Op 29/12 kregen spelers 'De server is even overbelast': verzoeken rekenden
// het hele gebied rond een stad uit (2116 tegels, ±12 ms in een pas gestarte server), ook als ze er maar enkele nodig hadden.
// Deze tests bewaken dat een gewoon verzoek dat niet meer doet (terr.painted), en dat de uitkomst per tegel exact dezelfde blijft.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { territory, tileAt, waterAt, tileIndex, exEncode, T_MIN, T_MAX, T_W, TILE } from '../public/shared/territory.js';
import { newTownState, ensureTerritory, routeTo, homeSight } from '../public/shared/sim.js';
import { stateTitles, TITLE_RULES } from '../public/shared/titles.js';

async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; } };
}

test('een losse tegel: exact wat het hele gebied zegt', () => {
  for (const seed of [900001, 900002, 900003, 900017, 900099]) {
    const terr = territory(seed);
    const one = []; const wet = [];
    for (let j = T_MIN; j < T_MAX; j++) for (let i = T_MIN; i < T_MAX; i++) { one.push(tileAt(terr, i, j)); wet.push(waterAt(terr, i, j)); }
    assert.equal(terr.painted, false, 'tegel per tegel vragen rekent niet het hele gebied uit');
    assert.deepEqual(one, [...terr.tiles]);
    assert.deepEqual(wet, one.map((t) => t === TILE.WATER));
    assert.ok(terr.painted);
    assert.equal(tileAt(terr, 3, 20), terr.tiles[tileIndex(3, 20)]);
    assert.ok(terr.trees.length > 100 && terr.trees.every((t) => terr.tiles[t.idx] === TILE.FOREST));
  }
});

test('een route in je gebied loopt nooit over water, zonder het hele gebied uit te rekenen', () => {
  const s = newTownState(Date.now(), 'greek'); ensureTerritory(s, 900200);
  const way = routeTo(s, { x: 6, y: 6 }, { x: -14.5, y: 22.5 });
  assert.ok(way.length);
  assert.equal(territory(900200).painted, false);
  for (const p of way) assert.ok(!waterAt(territory(900200), Math.floor(p.x), Math.floor(p.y)));
});

test('gewone verzoeken rekenen het gebied niet uit: peilen, ruilen, grond kopen, verplaatsen, troepen sturen, de clan bekijken', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 })).status, 200);
  const anna = (await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' })).cookie;
  const bert = (await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greek' })).cookie;
  db.raw.prepare('UPDATE world SET start_at = ?').run(Date.now() - 86400000);
  // Anna: een dorpeling bij een bron buiten de stad, een lot bijgekocht en een markt
  const row = db.raw.prepare("SELECT t.* FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Anna'").get();
  const seed = 900300; const s = newTownState(Date.now() - 60000, 'greek'); ensureTerritory(s, seed);
  const dep = territory(seed).deposits.find((d) => d.kind === 'gold');
  s.field = [{ id: s.nextId++, units: { villager: 1 }, job: 'food', x0: dep.x, y0: dep.y, x1: dep.x, y1: dep.y, t0: s.t, t1: s.t, pending: false, order: { type: 'gather', id: dep.id }, work: { type: 'gather', id: dep.id } }];
  s.terr.lots = [[0, 3]]; s.terr.camp.next = Date.now() + 9e7;
  s.units = { spear: 3 }; s.res = { food: 2000, wood: 2000, stone: 2000, gold: 2000 };
  s.buildings.push({ id: s.nextId++, type: 'market', x: 0, y: 9, level: 1 });
  db.raw.prepare('UPDATE towns SET state = ? WHERE id = ?').run(JSON.stringify(s), row.id);
  const terr = territory(seed);
  const go = async (what, method, path, body, who = anna) => {
    const r = await call(method, path, body, who);
    assert.equal(r.status, 200, `${what}: ${JSON.stringify(r.data).slice(0, 200)}`);
    assert.equal(terr.painted, false, `${what}: het hele gebied werd uitgerekend (te veel rekentijd voor de server)`);
  };
  await go('peilen', 'GET', '/state?act=1&v=1');
  await go('ruilen', 'POST', '/trade', { give: 'food', get: 'gold', amount: 50 });
  await go('verplaatsen', 'POST', '/move', { id: s.buildings.at(-1).id, x: 0, y: 8 });
  await go('grond kopen', 'POST', '/land', { li: 1, lj: 3 });
  await go('troepen sturen', 'POST', '/field', { ops: [{ action: 'send', spec: { units: { spear: 2 } }, from: { x: 6, y: 6 }, to: { x: -6, y: 9 } }] });
  await go('peilen met een groep onderweg', 'GET', '/state?act=1&v=1');
  await go('de clan bekijken', 'GET', '/team', null, bert);
  await go('op bezoek', 'GET', `/visit?town=${row.id}`, null, bert);
});

test('De Ontdekkingsreiziger telt enkel wat bewaard is: geen duur zicht bij elke peiling', () => {
  const s = newTownState(Date.now(), 'greek'); ensureTerritory(s, 900400);
  const share = (f) => { const b = new Uint8Array(Math.ceil((T_W * T_W) / 8)); for (let k = 0; k < Math.floor(T_W * T_W * f); k++) b[k >> 3] |= 1 << (k & 7); return exEncode(b); };
  const has = () => stateTitles({ s, now: Date.now() }).includes('ontdekker');
  s.terr.ex = share(TITLE_RULES.seen - 0.03);
  const sight = homeSight(s);
  Object.defineProperty(s, 'walls', { get() { throw new Error('het zicht rond de muren werd berekend'); }, configurable: true });
  assert.equal(has(), false);
  s.terr.ex = share(TITLE_RULES.seen + 0.01);
  assert.equal(has(), true);
  assert.ok(sight.length);
});
