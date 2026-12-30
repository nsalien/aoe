// Rekentijd op de server (±10 ms per verzoek op het gratis plan). Op 29/12 kregen spelers 'De server is even overbelast': verzoeken rekenden
// het hele gebied rond een stad uit (2116 tegels, ±12 ms in een pas gestarte server), ook als ze er maar enkele nodig hadden.
// Deze tests bewaken dat een gewoon verzoek dat niet meer doet (terr.painted), en dat de uitkomst per tegel exact dezelfde blijft.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { territory, tileAt, waterAt, tileIndex, inTerr, revealSegment, exEncode, T_MIN, T_MAX, T_W, TILE } from '../public/shared/territory.js';
import { newTownState, ensureTerritory, routeTo, homeSight } from '../public/shared/sim.js';
import { generateTerrain, lazyTerrain, campSpot, generateCamps, findSpot } from '../public/shared/worldgen.js';
import { createBattle } from '../public/shared/fieldbattle.js';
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

// 30/12: de drie zwaarste stukken die overbleven (aankomst van een groep, een nieuw roverskamp, het slagveld opbouwen)
test('verkende tegels langs een weg: exact dezelfde als een cirkel per punt', () => {
  const ref = (b, x0, y0, x1, y1, r) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5));
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n; const y = y0 + ((y1 - y0) * k) / n;
      for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++) {
        for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) {
          if (!inTerr(i, j) || Math.hypot(i + 0.5 - x, j + 0.5 - y) > r) continue;
          const q = tileIndex(i, j); b[q >> 3] |= 1 << (q & 7);
        }
      }
    }
  };
  const N = Math.ceil((T_W * T_W) / 8); let seed = 7;
  const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let q = 0; q < 3000; q++) {
    const g = [0, 2, 10][q % 3]; const at = () => { const v = T_MIN - 2 + rnd() * (T_W + 4); return g ? Math.round(v * g) / g : v; };
    const x0 = at(); const y0 = at(); const x1 = q % 7 ? at() : x0; const y1 = q % 5 ? at() : y0; const r = [2, 3, 3.2, 4, 5][q % 5];
    const a = new Uint8Array(N); const b = new Uint8Array(N);
    ref(a, x0, y0, x1, y1, r); revealSegment(b, x0, y0, x1, y1, r);
    assert.deepEqual(b, a, `van ${x0},${y0} naar ${x1},${y1} met zicht ${r}`);
  }
});

test('een nieuw roverskamp zoekt een plek zonder heel de wereldkaart uit te rekenen', () => {
  const size = 56; const seed = 570363827; const full = generateTerrain(seed, size); const lazy = lazyTerrain(seed, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) assert.equal(lazy.at(x, y), full.tiles[y * size + x]);
  const towns = [[12, 28], [28, 11], [44, 28], [28, 45]].map(([x, y], i) => ({ ...findSpot(full, x, y, [], 3), score: i * 100 }));
  const camps = generateCamps(seed, size, full, 12);
  let looked = 0; let most = 0;
  const terrain = { size, at: (x, y) => { looked++; return lazy.at(x, y); } };
  for (const level of [1, 2, 3, 4, 5]) for (let k = 0; k < 40; k++) { looked = 0; assert.ok(campSpot({ terrain, size, level, towns, camps })); most = Math.max(most, looked); }
  assert.ok(most < 100, `${most} van de ${size * size} tegels bekeken`);
});

test('een slagveld opbouwen rekent enkel de tegels van het slagveld uit', () => {
  const now = Date.now(); const army = { att: { sword: 20 }, defGroups: [{ key: 'home', units: { spear: 10 } }], dir: { x: 1, y: 0 }, now };
  const s = newTownState(now, 'greek'); ensureTerritory(s, 900500);
  createBattle({ ...army, kind: 'town', town: s, seed: 900500 }); assert.equal(territory(900500).painted, false, 'stad');
  createBattle({ ...army, kind: 'camp', seed: 900501 }); assert.equal(territory(900501).painted, false, 'kamp');
  createBattle({ ...army, kind: 'field', seed: 900502 }); assert.equal(territory(900502).painted, false, 'open veld');
});
