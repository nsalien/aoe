// Seizoen 4 (vanaf 22/12/2026): twee vaste clans op een cirkel, wachttorens als keuze, en vaste relikwiepunten
// (24 uur onafgebroken in een stad van dezelfde clan). Via de echte routes met een eigen klok (Date.now).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { HILL, TECHS, seasonRules, buildingOn, techOn } from '../public/shared/rules.js';
import { hillTown, hillTick, hillSpot, activeHill, halfFor } from '../functions/lib/hill.js';
import { processDue, getWorld, mutateTown } from '../functions/lib/game.js';
import { ensureBots } from '../functions/lib/bots.js';
import { switchClan } from '../functions/lib/clan.js';
import { checkResearch, newTownState } from '../public/shared/sim.js';
import { generateTerrain, clanSeats, clanSide, findSpot, isBuildable } from '../public/shared/worldgen.js';
import { wrapDb } from '../functions/lib/http.js';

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

const realNow = Date.now;
let clock = realNow();
Date.now = () => clock;
test.after(() => { Date.now = realNow; });
const H = 3600000;
const NAMES = ['Anna', 'Bert', 'Cas', 'Dirk', 'Eva', 'Fien', 'Gust', 'Hanne'];

async function world(body = {}, names = NAMES) {
  clock = realNow();
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, b, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: b && JSON.stringify(b) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  const reset = await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 4, seed: 11, bots: 4, fixedClans: true, towers: false, hiddenRelics: true, ...body });
  assert.equal(reset.status, 200, JSON.stringify(reset.data));
  const P = {};
  for (const n of names) {
    const r = await call('POST', '/register', { name: n, password: 'geheim123', civ: 'greek' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    P[n] = r.cookie;
  }
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const all = (q, ...v) => db.raw.prepare(q).all(...v);
  sql('UPDATE world SET start_at = ?, cron_at = ?', clock - 30 * 24 * H, clock);
  sql('UPDATE players SET created_at = ?', clock - 20 * 24 * H);
  const id = (n) => one('SELECT id, team_id FROM players WHERE name = ?', n);
  const town = (n) => one('SELECT t.id, t.x, t.y FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
  const setUnits = (n, units) => sql("UPDATE towns SET state = json_set(state, '$.units', json(?)) WHERE player_id = ?", JSON.stringify(units), id(n).id);
  const monument = (n) => sql("UPDATE towns SET state = json_set(state, '$.buildings[#]', json('{\"id\":900,\"type\":\"monument\",\"x\":-20,\"y\":-20,\"level\":1}')) WHERE player_id = ?", id(n).id);
  const relic = (n, round, at) => sql("INSERT INTO relics (round, player_id, town_id, status, stored_at, created_at) VALUES (?, ?, ?, 'stored', ?, ?)", round, id(n).id, town(n).id, at, at);
  const tick = async (ms = 0) => {
    clock += ms;
    sql('UPDATE world SET cron_at = ?', clock);
    const w = await getWorld(wrapDb(db));
    await hillTick(wrapDb(db), w, clock);
    for (let i = 0; i < 6; i++) if (!(await processDue(wrapDb(db), w, clock, 40, { max: 6 }))) break;
  };
  // wie zit bij wie: een clan en haar tegenstander
  const foes = () => {
    const a = id(names[0]).team_id;
    return [names.filter((n) => id(n).team_id === a), names.filter((n) => id(n).team_id !== a)];
  };
  const points = (n) => one('SELECT COUNT(*) AS c FROM relic_points WHERE team_id = ?', id(n).team_id).c;
  return { db, d1: wrapDb(db), call, P, sql, one, all, id, town, setUnits, monument, relic, tick, foes, points, rules: reset.data.rules };
}

test('plaatsen op de cirkel: elke clan in haar eigen helft, clanleden dichter bij elkaar dan bij de vijand, altijd op land', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const size = 56; const terrain = generateTerrain(seed, size); const taken = [];
    const t = [0, 1].map((side) => clanSeats(seed, size, side, 4).map((q) => {
      const s = findSpot(terrain, q.x, q.y, taken, 3.5);
      assert.ok(s && isBuildable(terrain.tiles[s.y * size + s.x]), `seed ${seed}`);
      taken.push(s);
      assert.equal(clanSide(seed, size, s.x, s.y), side, `seed ${seed}: in de eigen helft`);
      return s;
    }));
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    for (const side of [0, 1]) {
      for (const a of t[side]) {
        const mate = Math.min(...t[side].filter((b) => b !== a).map((b) => d(a, b)));
        const foe = Math.min(...t[1 - side].map((b) => d(a, b)));
        assert.ok(mate < foe, `seed ${seed}: bondgenoot op ${mate.toFixed(1)}, vijand op ${foe.toFixed(1)}`);
      }
    }
  }
});

test('4 tegen 4: wie inschrijft, komt om de beurt in de kleinste van twee clans; daarna is de wereld vol; geen computerspelers', async () => {
  const w = await world();
  assert.equal(w.rules.clans, 2); assert.equal(w.rules.towers, false);
  assert.deepEqual(w.all('SELECT slot FROM teams ORDER BY slot').map((t) => t.slot), [0, 1]);
  assert.deepEqual(w.all('SELECT COUNT(*) AS c FROM players GROUP BY team_id').map((t) => t.c), [4, 4]);
  for (let i = 0; i < 8; i += 2) assert.notEqual(w.id(NAMES[i]).team_id, w.id(NAMES[i + 1]).team_id, 'elk duo in volgorde van inschrijven zit tegenover elkaar');
  const wr = await getWorld(w.d1);
  for (const t of w.all('SELECT t.x, t.y, tm.slot FROM towns t JOIN players p ON p.id = t.player_id JOIN teams tm ON tm.id = p.team_id')) {
    assert.equal(clanSide(wr.seed, wr.size, t.x, t.y), t.slot);
  }
  const r = await w.call('POST', '/register', { name: 'Ivo', password: 'geheim123', civ: 'greek' });
  assert.equal(r.status, 400); assert.match(r.data.error, /vol/);
  assert.equal(wr.bots, 0);
  wr.bots = 6;
  await ensureBots(w.d1, wr, clock);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM players WHERE bot = 1').c, 0);
});

test('de toewijzing is willekeurig: de eerste speler komt niet altijd in dezelfde clan', async () => {
  const slots = new Set();
  for (let i = 0; i < 14 && slots.size < 2; i++) {
    const w = await world({}, ['Anna']);
    slots.add(w.one('SELECT tm.slot FROM players p JOIN teams tm ON tm.id = p.team_id').slot);
  }
  assert.equal(slots.size, 2);
});

test('vaste clans: niet wisselen, uitnodigen, vragen of buitenzetten, en geen verraad', async () => {
  const w = await world();
  const [mine, theirs] = w.foes();
  const [a, b] = mine; const c = theirs[0];
  const team = w.id(a).team_id;
  for (const [path, body] of [['/clan/leave', { name: 'Eigen clan' }], ['/clan/invite', { player: w.id(c).id }], ['/clan/request', { team: w.id(c).team_id }], ['/clan/kick', { player: w.id(b).id }]]) {
    const r = await w.call('POST', path, body, w.P[a]);
    assert.equal(r.status, 400, path); assert.match(r.data.error, /clans liggen vast/, path);
  }
  const wr = await getWorld(w.d1);
  await assert.rejects(() => switchClan(w.d1, wr, w.one('SELECT * FROM players WHERE name = ?', a), w.one('SELECT * FROM teams WHERE id = ?', w.id(c).team_id), clock), /clans liggen vast/);
  w.setUnits(a, { sword: 20, scout: 5 });
  for (const kind of ['attack', 'scout']) {
    const r = await w.call('POST', '/march', { kind, targetKind: 'town', targetId: w.town(b).id, units: kind === 'scout' ? { scout: 2 } : { sword: 5 }, betray: true }, w.P[a]);
    assert.equal(r.status, 400); assert.match(r.data.error, /eigen clan/);
  }
  assert.equal(w.one('SELECT COUNT(*) AS c FROM marches').c, 0);
  assert.equal(w.id(a).team_id, team);
  // helpen mag wel
  const r = await w.call('POST', '/march', { kind: 'support', targetKind: 'town', targetId: w.town(b).id, units: { sword: 5 } }, w.P[a]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
});

test('zonder wachttorens: niet te bouwen, geen torenkruisbogen (IJzerbeslag volgt op Kokende pek), geen torens in de heuvelstad', async () => {
  const w = await world({}, ['Anna', 'Bert']);
  let r = await w.call('POST', '/build', { type: 'tower', x: 4, y: 4 }, w.P.Anna);
  assert.equal(r.status, 400); assert.match(r.data.error, /geen wachttorens/);
  r = await w.call('POST', '/research', { id: 'xbow' }, w.P.Anna);
  assert.equal(r.status, 400); assert.match(r.data.error, /geen wachttorens/);
  const rules = seasonRules(await getWorld(w.d1));
  assert.equal(buildingOn(rules, 'tower'), false); assert.equal(buildingOn(rules, 'house'), true); assert.equal(techOn(rules, 'pitch'), true);
  const s = newTownState(0, 'greek');
  s.buildings.push({ id: 90, type: 'academy', x: 1, y: 1, level: 3 }, { id: 91, type: 'storage', x: 4, y: 1, level: 5 }, { id: 92, type: 'storage', x: 6, y: 1, level: 5 }, { id: 93, type: 'storage', x: 8, y: 1, level: 5 });
  s.res = { food: 1e6, wood: 1e6, stone: 1e6, gold: 1e6 };
  s.tech = {};
  assert.match(checkResearch(s, 'ironbound', rules), new RegExp(`Onderzoek eerst ${TECHS.pitch.name}`));
  s.tech = { pitch: 1 };
  assert.ok(!/Onderzoek eerst/.test(checkResearch(s, 'ironbound', rules) || ''));
  assert.match(checkResearch(s, 'ironbound'), new RegExp(`Onderzoek eerst ${TECHS.xbow.name}`), 'met wachttorens: zoals vroeger');
  // de heuvelstad
  w.monument('Anna');
  await w.tick(60000);
  const h = await activeHill(w.d1);
  assert.ok(h, 'verschijnt bij het eerste monument');
  assert.equal(h.towers, 0);
  assert.equal(hillTown(h).buildings.filter((b) => b.type === 'tower').length, 0);
  assert.equal(hillTown({ ...h, towers: 1 }).buildings.filter((b) => b.type === 'tower').length, 4);
});

test('met wachttorens aangevinkt: gewoon te bouwen', async () => {
  const w = await world({ towers: true }, ['Anna']);
  const r = await w.call('POST', '/build', { type: 'tower', x: 4, y: 4 }, w.P.Anna);
  assert.ok(!/geen wachttorens/.test(r.data.error || ''), JSON.stringify(r.data));
});

test('de heuvelstad ligt om beurten in de helft van elke clan', () => {
  const wr = { seed: 11, size: 56, opts: JSON.stringify({ v: 4, clans: 2 }) };
  const terrain = generateTerrain(11, 56); const at = halfFor(wr);
  let prev = 0;
  for (let round = 2; round < 12; round++) {
    const s = hillSpot(wr, terrain, [], [], round, prev);
    assert.equal(at(s.x, s.y), 1 - prev); assert.equal(clanSide(11, 56, s.x, s.y), 1 - prev);
    prev = 1 - prev;
  }
});

test('relikwie 24 uur onafgebroken bij een clan = een vast punt: ze verdwijnt, en de eerste clan met 4 punten wint', async () => {
  const w = await world();
  const [[a, b], [c]] = w.foes();
  for (const n of [a, b, c]) w.monument(n);
  await w.tick(1000); // de heuvelstad verschijnt
  const t0 = clock;
  w.relic(a, 101, t0);
  let st = await w.call('GET', '/state', null, w.P[a]);
  assert.equal(st.data.relics[0].scoreAt, t0 + 24 * H, 'de bezitter ziet wanneer');
  let map = (await w.call('GET', '/map', null, w.P[b])).data.hill;
  assert.equal(map.scoreAt[w.town(a).id], t0 + 24 * H, 'ook zijn clan');
  map = (await w.call('GET', '/map', null, w.P[c])).data.hill;
  assert.deepEqual(map.scoreAt, {}, 'de vijand niet (verborgen)');
  // zelf verplaatsen kan niet
  const r = await w.call('POST', '/relic/move', { to: w.id(b).id }, w.P[a]);
  assert.equal(r.status, 400); assert.match(r.data.error, /vast punt/);
  await w.tick(24 * H - 60000);
  assert.equal(w.points(a), 0, 'nog net niet');
  assert.equal(w.one('SELECT COUNT(*) AS c FROM relics WHERE round = 101').c, 1);
  await w.tick(90000);
  assert.equal(w.points(a), 1);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM relics WHERE round = 101').c, 0, 'uit het spel');
  assert.equal(w.one('SELECT at FROM relic_points').at, t0 + 24 * H, 'op het juiste moment');
  assert.match(w.one("SELECT text FROM hill_log WHERE kind = 'point'").text, /vast punt.*1 van 4/s);
  // het punt is openbaar en blijft
  map = (await w.call('GET', '/map', null, w.P[c])).data.hill;
  assert.equal(map.points[w.id(a).team_id], 1);
  const lb = await w.call('GET', '/leaderboard', null, w.P[c]);
  const row = lb.data.hill.rows.find((x) => x.id === w.id(a).team_id);
  assert.equal(row.points, 1); assert.equal(row.relics, 0); assert.equal(lb.data.hill.scoreMs, 24 * H);
  // 4 relikwieën tegelijk bezitten wint nog niet; 4 punten wel
  for (const k of [102, 103, 104]) w.relic(k === 103 ? b : a, k, clock);
  w.relic(c, 105, clock);
  await w.tick(H);
  assert.equal(w.one('SELECT ended_at FROM world').ended_at, null);
  await w.tick(23 * H + 1000);
  const wr = w.one('SELECT ended_at, winner_team FROM world');
  assert.ok(wr.ended_at, 'gedaan'); assert.equal(wr.winner_team, w.id(a).team_id);
  assert.match(w.one("SELECT text FROM hill_log WHERE kind = 'win'").text, /4 relikwiepunten/);
});

test('gestolen binnen de 24 uur: de klok begint opnieuw bij de dief; een aanval die op tijd aankomt, gaat voor op het punt', async () => {
  const w = await world();
  const [[a], [c]] = w.foes();
  w.monument(a); w.monument(c);
  await w.tick(1000);
  const t0 = clock;
  w.relic(a, 201, t0);
  w.setUnits(a, {}); w.setUnits(c, { sword: 90 });
  let r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town(a).id, units: { sword: 90 } }, w.P[c]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // de aanval komt 30 seconden voor het punt aan, maar wordt pas erna verwerkt
  w.sql('UPDATE marches SET depart_at = ?, arrive_at = ?', t0 + 23 * H, t0 + 24 * H - 30000);
  await w.tick(24 * H + 20000);
  assert.equal(w.points(a), 0, 'geen punt: gestolen');
  let rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'carried'); assert.equal(rel.player_id, w.id(c).id);
  const back = w.one('SELECT arrive_at FROM marches').arrive_at;
  await w.tick(back - clock + 1000);
  rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'stored'); assert.equal(rel.stored_at, back, 'nieuwe klok');
  await w.tick(23 * H);
  assert.equal(w.points(c), 0);
  await w.tick(H);
  assert.equal(w.points(c), 1); assert.equal(w.points(a), 0);

  // (de stad eerst tot nu laten rekenen, anders verandert ze nog)
  const sync = async () => { for (const n of [a, c]) await mutateTown(w.d1, await getWorld(w.d1), w.town(n).id, clock, () => {}); w.sql('UPDATE players SET last_seen = 0'); };
  // verliest de aanvaller, dan volgt het punt meteen na de slag; een aanval die te laat aankomt, houdt niets tegen
  const t1 = clock;
  w.relic(a, 202, t1);
  await sync();
  w.setUnits(a, { spear: 200, archer: 100 }); w.setUnits(c, { sword: 5 });
  r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town(a).id, units: { sword: 5 } }, w.P[c]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  w.sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE status = 'out'", t1 + 23 * H, t1 + 24 * H - 1000);
  await w.tick(24 * H + 5000);
  await w.tick(60000);
  assert.equal(w.points(a), 1, 'afgeslagen: toch het punt');
  assert.equal(w.one('SELECT at FROM relic_points WHERE round = 202').at, t1 + 24 * H);
  const t2 = clock;
  w.relic(a, 203, t2 - 24 * H + 1000);
  await sync();
  w.setUnits(a, {}); w.setUnits(c, { sword: 90 });
  r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town(a).id, units: { sword: 90 } }, w.P[c]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  w.sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE status = 'out'", t2 - H, t2 + 2000);
  await w.tick(5000);
  assert.equal(w.points(a), 2, 'te laat: het punt was al binnen');
});

test('nieuw seizoen: de punten van het vorige zijn weg; zonder de keuzes werkt alles zoals vroeger (clans naar keuze, mét torens)', async () => {
  const w = await world({}, ['Anna', 'Bert']);
  w.sql('INSERT INTO relic_points (round, team_id, player_id, town, at) VALUES (1, 1, 1, ?, 1)', 'X');
  const r = await w.call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 });
  assert.equal(r.data.rules.clans, 0); assert.equal(r.data.rules.towers, true);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM relic_points').c, 0);
  assert.equal(HILL.relics, 4);
});

test('bouwbalk: zonder wachttorens staat dat gebouw er niet in, met wel', async () => {
  const { buildBarHtml } = await import('../public/js/ui.js');
  const s = newTownState(0);
  const bar = (opts) => buildBarHtml({ data: { world: { opts } } }, s, null, '#c0392b');
  assert.ok(!bar({ v: 4, towers: false }).includes('data-type="tower"'));
  assert.ok(bar({ v: 4 }).includes('data-type="tower"'));
  assert.ok(bar({ v: 4, towers: false }).includes('data-type="barracks"'));
});
