// Op bezoek bij een clanlid (functions/lib/visit.js, public/js/visit.js): enkel de eigen clan, enkel wat er te zien is, en enkel kijken.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { visitState } from '../functions/lib/visit.js';
import {
  newTownState, advance, ensureTerritory, doBuild, doUpgrade, doPlaceWalls, homeSight, exploredNow, wallWork, plannedWalls, depositInfo, raidNow, campSize, canPlaceAt, wallCount,
} from '../public/shared/sim.js';
import { territory } from '../public/shared/territory.js';

async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const count = { n: 0, writes: [] };
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => { count.n++; return raw.prepare(sql).get(...args) ?? null; },
    all: async () => { count.n++; return { results: raw.prepare(sql).all(...args) }; },
    run: async () => {
      count.n++; count.writes.push(sql);
      const r = raw.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  return { raw, count, prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; } };
}

// Anna & Bert in één clan, Cas & Dirk in een andere
async function world() {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 })).status, 200);
  const P = {};
  for (const n of ['Anna', 'Bert', 'Cas', 'Dirk']) P[n] = (await call('POST', '/register', { name: n, password: 'geheim123', civ: 'greek' })).cookie;
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  sql('UPDATE world SET start_at = ?', Date.now() - 86400000);
  const town = (n) => one('SELECT t.* FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
  return { db, call, P, one, sql, town };
}

// een stad waar van alles gebeurt: bouwwerf, muurstukken in aanbouw, soldaten, een karavaan-geheugen, een brein, een logboek
function busyTown(seed, now) {
  const s = newTownState(now - 3600000, 'greek');
  ensureTerritory(s, seed);
  advance(s, now, 1);
  s.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000 };
  let spot = null;
  for (let j = 0; j < 12 && !spot; j++) for (let i = 0; i < 12 && !spot; i++) if (canPlaceAt(s, 'house', i, j)) spot = [i, j];
  doBuild(s, 'house', ...spot, now, 1);
  doUpgrade(s, 2, now, 1);
  const d = s.builds.find((j) => j.bid === 2);
  advance(s, d.end, 1);
  s.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000 };
  let why = 'geen plek';
  for (let i = 0; i < 12 && !s.wq; i++) { try { doPlaceWalls(s, [[i, 0]], d.end, 1); } catch (e) { why = e.message; } }
  assert.ok(s.wq, `een muurstuk in aanbouw (${why})`);
  s.units = { spear: 12, archer: 4 };
  s.tradeAt = { 7: now }; s.bot = { tier: 'sterk' }; s.research = { id: 'x', start: 0, end: now * 2 };
  s.queues = { barracks: [{ unit: 'spear', n: 5, done: 0, start: now, dur: 1e9 }] };
  s.terr.log = [{ id: 1, kind: 'raid-won', text: 'geheim logboek', rp: { geheim: 1 } }];
  s.terr.camp.next = now + 5e7; // (geen overval terwijl de tests twee uur verder rekenen)
  return s;
}

test('bezoek: enkel het dorp van iemand van je eigen clan', async () => {
  const w = await world();
  const { call, P } = w;
  const r = await call('GET', `/visit?town=${w.town('Bert').id}`, null, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.town.player, 'Bert');
  assert.equal(r.data.town.id, w.town('Bert').id);
  assert.deepEqual(r.data.clan.map((c) => c.player), ['Bert'], 'de andere dorpen van je clan, zonder jezelf');
  // een andere clan: niet, en het antwoord verraadt niets
  const no = await call('GET', `/visit?town=${w.town('Cas').id}`, null, P.Anna);
  assert.equal(no.status, 403);
  assert.deepEqual(Object.keys(no.data), ['error']);
  assert.equal((await call('GET', '/visit?town=999', null, P.Anna)).status, 404);
  assert.equal((await call('GET', '/visit?town=abc', null, P.Anna)).status, 404);
  assert.equal((await call('GET', `/visit?town=${w.town('Bert').id}`)).status, 401);
  // niet langer in dezelfde clan: niet langer op bezoek
  w.sql('UPDATE players SET team_id = ? WHERE name = ?', w.one("SELECT team_id FROM players WHERE name = 'Cas'").team_id, 'Bert');
  assert.equal((await call('GET', `/visit?town=${w.town('Bert').id}`, null, P.Anna)).status, 403);
});

test('bezoek: de stad van nu, enkel wat er te zien is, en er wordt niets bewaard', async () => {
  const w = await world();
  const bert = w.town('Bert'); const now = Date.now();
  const s = busyTown(bert.id, now - 7200000);
  w.sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), bert.id);
  const before = w.town('Bert'); w.db.count.n = 0; w.db.count.writes = [];
  const { status, data } = await w.call('GET', `/visit?town=${bert.id}`, null, w.P.Anna);
  assert.equal(status, 200, JSON.stringify(data));
  // (markSeen: dat de bezoeker net online was, en dat dit testverzoek niet uit een browser komt)
  assert.deepEqual(w.db.count.writes.filter((q) => !/^UPDATE players SET (last_seen|odd_)/.test(q)), [], 'enkel lezen');
  assert.ok(w.db.count.n <= 8, `${w.db.count.n} databasevragen`);
  assert.deepEqual(w.town('Bert'), before);
  // twee uur later staat het muurstuk er (Bert zelf was intussen niet online)
  assert.equal((s.walls || []).length, 0);
  assert.equal(data.town.state.walls.length, 1);
  assert.ok(!data.town.state.wq);
  assert.equal(data.town.state.units.spear, 12);
  // niets over wachtrijen, onderzoek, brein, karavanen, logboek of de volgende overval
  const txt = JSON.stringify(data);
  for (const k of ['"queues"', '"research"', '"bot"', '"tradeAt"', '"log"', 'geheim', '"rally"']) assert.ok(!txt.includes(k), `${k} hoort er niet bij`);
  assert.equal(data.town.state.res, undefined);
  assert.equal(data.town.state.terr.camp.next, null);
  // de cijfers zijn die van het Team-venster
  const m = (await w.call('GET', '/team', null, w.P.Anna)).data.members.find((x) => x.player === 'Bert');
  assert.equal(data.info.score, m.score);
  assert.deepEqual(data.info.pop, m.pop);
  assert.equal(data.info.villagers, m.villagers);
  for (const k of Object.keys(m.res)) assert.ok(Math.abs(data.info.res[k] - m.res[k]) <= 1);
});

test('bezoek: de bezoeker rekent hetzelfde uit als de eigenaar (zicht, muren in aanbouw, bronnen, kamp)', () => {
  const now = 1.8e12; const s = busyTown(77, now); const v = JSON.parse(JSON.stringify(visitState(s)));
  assert.deepEqual([...homeSight(v)], [...homeSight(s)]);
  assert.deepEqual([...exploredNow(v, s.t)], [...exploredNow(s, s.t)]);
  assert.ok(wallWork(s).length === 1);
  assert.deepEqual(wallWork(v).map((q) => [q.start, q.end]), wallWork(s).map((q) => [q.start, q.end]));
  assert.deepEqual(plannedWalls(v).walls, plannedWalls(s).walls);
  assert.equal(wallCount(v), wallCount(s));
  for (const d of territory(77).deposits) assert.deepEqual(depositInfo(v, d, 1, s.t), depositInfo(s, d, 1, s.t));
  assert.equal(campSize(v), campSize(s));
  assert.equal(raidNow(v), raidNow(s));
});

test('bezoek in de browser: veilige namen, geen enkel bevel, en vernieuwen zodra er iets klaar is', async () => {
  const { visitPanelHtml, visitBarHtml, visitHop, visitStale } = await import('../public/js/visit.js');
  const now = 1.8e12; const s = visitState(busyTown(77, now));
  const evil = '<img src=x onerror=alert(1)>';
  const data = {
    now: s.t, town: { id: 5, name: evil, x: 1, y: 2, playerId: 9, player: evil, lastSeen: s.t, state: s },
    info: { age: 1, buildings: 2, wall: 1, monument: 0, score: 50, loyalty: 100, killPts: 0, res: { food: 10, wood: 20, stone: 0, gold: 5 }, villagers: 6, pop: { used: 10, cap: 15, away: 0 } },
    clan: [{ id: 3, town: evil, player: 'A' }, { id: 5, town: 'x', player: evil }, { id: 8, town: 'y', player: 'C' }],
  };
  const app = { data: { team: { color: '#c0392b' } }, live: newTownState(0, 'greek'), canAct: true };
  const pages = [visitPanelHtml(app, { data, sel: null, stack: null }), visitBarHtml(data), ...s.buildings.map((b) => visitPanelHtml(app, { data, sel: b.id, stack: s.buildings.map((x) => x.id) }))];
  const ok = new Set(['visit', 'visitPick', 'visitLeave', 'sendTo', 'dmOpen']);
  for (const h of pages) {
    assert.ok(!h.includes('<img src=x'), 'namen van spelers gaan door esc()');
    for (const [, a] of h.matchAll(/data-action="(\w+)"/g)) assert.ok(ok.has(a), `${a}: op bezoek kan je niets veranderen`);
    assert.ok(!/undefined|NaN/.test(h));
  }
  assert.match(pages[0], /In aanbouw/);
  // vorige en volgende dorp, in een kring; met één clanlid geen pijltjes
  assert.equal(visitHop(data, 1).id, 8); assert.equal(visitHop(data, -1).id, 3);
  assert.equal(visitHop({ ...data, clan: [data.clan[1]] }, 1), null);
  // verouderd zodra het muurstuk er staat, niet eerder
  const end = wallWork(s)[0].end;
  assert.equal(visitStale(data, end - 1000), false);
  assert.equal(visitStale(data, end + 1), true);
});
