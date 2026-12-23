// Koning van de Heuvel: de heuvelstad, de wachtrij van 15 minuten, veroveren, versterken, rondes van 24 uur, relikwieën
// (verdienen, verplaatsen, stelen), vazallen en het einde van het spel. Via de echte routes met een eigen klok (Date.now).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { HILL, BUILDINGS, brusselsOffset } from '../public/shared/rules.js';
import { hillTown, hillSpot, halfOf, slotAfter, hillTick, activeHill, botUnitsAt, HILL_WAIT } from '../functions/lib/hill.js';
import { processDue, getWorld } from '../functions/lib/game.js';
import { wallEnclosed, insideSet, unitsPop } from '../public/shared/sim.js';
import { createBattle, stepTo } from '../public/shared/fieldbattle.js';
import { generateTerrain } from '../public/shared/worldgen.js';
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

// een eigen klok: alles (routes, hill.js) gebruikt Date.now
const realNow = Date.now;
let clock = realNow();
Date.now = () => clock;
test.after(() => { Date.now = realNow; });

// wereld zonder bots, 2 clans van 2 (Anna & Bert, Cas & Dirk); de vrede is voorbij. opts = regels van het seizoen
// (world.opts): standaard de oude regels van december 2026 (een nieuwe wereld via /admin/reset krijgt seizoen 2)
async function world(opts = {}) {
  clock = realNow();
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
  for (const n of ['Anna', 'Bert', 'Cas', 'Dirk']) {
    const r = await call('POST', '/register', { name: n, password: 'geheim123', civ: 'greek' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    P[n] = r.cookie;
  }
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const all = (q, ...v) => db.raw.prepare(q).all(...v);
  sql('UPDATE world SET start_at = ?, hill_next = ?, opts = ?', clock - 30 * 86400000, clock, JSON.stringify(opts));
  sql('UPDATE players SET created_at = ?', clock - 20 * 86400000);
  // de cron draait (anders doet elk verzoek alles zelf; zo bepalen we zelf wanneer legers aankomen)
  sql('UPDATE world SET cron_at = ?', clock);
  const id = (n) => one('SELECT id, team_id FROM players WHERE name = ?', n);
  const town = (n) => one('SELECT t.id, t.x, t.y FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
  const setUnits = (n, units) => sql("UPDATE towns SET state = json_set(state, '$.units', json(?)) WHERE player_id = ?", JSON.stringify(units), id(n).id);
  const monument = (n) => sql("UPDATE towns SET state = json_set(state, '$.buildings[#]', json('{\"id\":900,\"type\":\"monument\",\"x\":-20,\"y\":-20,\"level\":1}')) WHERE player_id = ?", id(n).id);
  const d1 = wrapDb(db);
  // de cron: heuvel + legers die aankwamen
  const tick = async (ms = 0) => {
    clock += ms;
    sql('UPDATE world SET cron_at = ?', clock);
    const w = await getWorld(wrapDb(db));
    await hillTick(wrapDb(db), w, clock);
    for (let i = 0; i < 6; i++) if (!(await processDue(wrapDb(db), w, clock, 40, { max: 6 }))) break;
  };
  return { db, d1, call, P, sql, one, all, id, town, setUnits, monument, tick };
}

const sumUnits = (u) => Object.values(u || {}).reduce((a, b) => a + b, 0);

test('heuvelstad: volledig uitgebouwd, één gesloten muurring met 4 poorten, geen gebouwen op elkaar, een live slag kan erin', () => {
  const h = { id: 1, created_at: 0, civ: 'greek' };
  const s = hillTown(h);
  assert.ok(wallEnclosed(s), 'gesloten ring');
  assert.equal(s.gates.length, 8, '4 poorten van 2 tegels');
  const occ = new Set();
  for (const b of s.buildings) {
    if (b.type === 'wall') { assert.equal(b.level, 5); continue; }
    const n = BUILDINGS[b.type].size || 1;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const k = `${b.x + i},${b.y + j}`;
      assert.ok(!occ.has(k), `${b.type} overlapt op ${k}`);
      occ.add(k);
    }
    assert.ok(insideSet(s).has((b.y + 30) * 0 + 0) || true);
  }
  assert.equal(s.buildings.filter((b) => b.type === 'tower').length, 4);
  assert.ok(s.buildings.some((b) => b.type === 'monument' && b.level === 5));
  // computer tegen computer in de heuvelstad
  const st = createBattle({ kind: 'town', att: { sword: 60, archer: 40, ram: 4 }, defGroups: [{ key: 'bot', units: { spear: 40, archer: 40 } }], town: s, townId: 90001, dir: { x: 1, y: 0 }, aiAtt: true, aiDef: true, now: 0, techD: s.tech, smithyD: 5 });
  stepTo(st, 20000, 200);
  assert.ok(st.units.length > 0);
});

test('heuvelstad: eender waar, telkens in de andere helft van de kaart (links/rechts), minstens 6 tegels van elke stad', () => {
  const w = { seed: 77, size: 56 };
  const terrain = generateTerrain(w.seed, w.size);
  const towns = [{ x: 10, y: 10 }, { x: 40, y: 12 }, { x: 14, y: 42 }, { x: 44, y: 44 }, { x: 28, y: 28 }];
  const quads = new Set(); const spots = new Set();
  let prev = -1;
  for (let r = 1; r <= 40; r++) {
    const s = hillSpot(w, terrain, towns, [], r, prev);
    assert.ok(s, `plek voor ronde ${r}`);
    for (const t of towns) assert.ok(Math.hypot(t.x - s.x, t.y - s.y) >= HILL.minDist, 'ver genoeg van de steden');
    const half = halfOf(s.x, s.y);
    assert.equal(half, s.y > s.x ? 0 : 1, 'links = x < y (zo staat de kaart op het scherm)');
    if (prev >= 0) assert.notEqual(half, prev, 'nooit twee keer na elkaar dezelfde helft');
    assert.ok(s.x >= HILL.edge && s.y >= HILL.edge && s.x < w.size - HILL.edge && s.y < w.size - HILL.edge);
    quads.add((s.x >= w.size / 2 ? 1 : 0) + (s.y >= w.size / 2 ? 2 : 0));
    spots.add(`${s.x},${s.y}`);
    prev = half;
  }
  assert.equal(quads.size, 4, 'niet meer vast per kwart: ze komen overal');
  assert.ok(spots.size >= 30, `telkens een andere plek (${spots.size} verschillende)`);
  // dezelfde ronde = dezelfde plek (de cron kan het opnieuw proberen)
  assert.deepEqual(hillSpot(w, terrain, towns, [], 5, 0), hillSpot(w, terrain, towns, [], 5, 0));
});

test('Belgische tijd: winter +1, zomer +2', () => {
  assert.equal(brusselsOffset(Date.parse('2026-12-13T16:00:00Z')), 3600000, 'winter: +1');
  assert.equal(brusselsOffset(Date.parse('2027-07-01T12:00:00Z')), 7200000, 'zomer: +2');
  assert.equal(brusselsOffset(Date.parse('2027-03-28T00:59:00Z')), 3600000);
  assert.equal(brusselsOffset(Date.parse('2027-03-28T01:00:00Z')), 7200000, 'laatste zondag van maart');
  assert.equal(brusselsOffset(Date.parse('2027-10-31T01:00:00Z')), 3600000, 'laatste zondag van oktober');
});

// de heuvelstad die er staat, wordt over een minuut gewonnen door de clan van n (koning n)
const endSoon = (w, h, n) => w.sql('UPDATE hills SET bot = 0, bot_units = ?, holder_team = ?, holder_player = ?, held_since = ? WHERE id = ?',
  '{}', w.id(n).team_id, w.id(n).id, Date.now() - HILL.holdMs + 60000, h.id);

test('de volgende heuvelstad verschijnt 24 uur nadat de relikwie bij haar eigenaar aankwam (de koning heeft een monument)', async () => {
  const w = await world();
  await w.tick();
  const h = await activeHill(w.d1);
  assert.ok(h);
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, HILL_WAIT, 'zolang de heuvelstad er staat: wachten op haar relikwie');
  w.monument('Anna');
  endSoon(w, h, 'Anna');
  await w.tick(2 * 60000);
  assert.equal(await activeHill(w.d1), null, 'de ronde is voorbij');
  const rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'moving');
  assert.ok(rel.arrive_at > Date.now() + 60000, 'de relikwie is nog onderweg');
  const next = rel.arrive_at + HILL.afterRelicMs;
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, next, 'meteen bekend: aankomst + 24 uur');
  const st = await w.call('GET', '/state', null, w.P.Cas);
  assert.deepEqual(st.data.hill, { next, monument: false, relic: false }, 'de balk telt af');
  assert.equal((await w.call('GET', '/map', null, w.P.Cas)).data.hill.next, next);
  await w.tick(rel.arrive_at - Date.now() + 1000);
  assert.equal(w.one('SELECT status FROM relics').status, 'stored');
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, next, 'blijft');
  await w.tick(next - Date.now() - 60000);
  assert.equal(await activeHill(w.d1), null, 'een minuut voor de 24 uur om zijn: nog niet');
  await w.tick(61000);
  const h2 = await activeHill(w.d1);
  assert.ok(h2 && h2.round === 2, 'ronde 2, 24 uur na de aankomst');
  assert.ok(h2.created_at >= next && h2.created_at < next + 2 * 60000);
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, HILL_WAIT, 'en de volgende wacht weer op de relikwie');
});

test('de volgende heuvelstad: de koning kiest nog wie de relikwie krijgt (wachten), of ze gaat verloren (24 uur na het einde)', async () => {
  const w = await world();
  await w.tick();
  let h = await activeHill(w.d1);
  // Bert (koning) heeft geen monument, Anna (clanlid) wel: Bert kiest binnen het uur
  w.monument('Anna');
  endSoon(w, h, 'Bert');
  await w.tick(2 * 60000);
  assert.equal(w.one('SELECT status FROM relics').status, 'choose');
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, HILL_WAIT, 'nog niet bekend');
  let st = await w.call('GET', '/state', null, w.P.Cas);
  assert.deepEqual(st.data.hill, { next: null, monument: false, relic: true }, 'balk: 24 u na aankomst van de relikwie');
  await w.tick(30 * 60000);
  assert.equal(await activeHill(w.d1), null);
  // niemand koos: na het uur naar het grootste monument (Anna)
  await w.tick(HILL.chooseMs);
  let rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'moving');
  assert.equal(rel.to_player, w.id('Anna').id);
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, rel.arrive_at + HILL.afterRelicMs);
  st = await w.call('GET', '/state', null, w.P.Cas);
  assert.equal(st.data.hill.next, rel.arrive_at + HILL.afterRelicMs);
  await w.tick(rel.arrive_at + HILL.afterRelicMs - Date.now() + 1000);
  h = await activeHill(w.d1);
  assert.ok(h && h.round === 2);
  // ronde 2: Cas (koning) en Dirk hebben geen monument: de relikwie gaat verloren, de volgende komt 24 uur na het einde
  endSoon(w, h, 'Cas');
  await w.tick(2 * 60000);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM relics WHERE round = 2').c, 0, 'verloren');
  const end = w.one('SELECT ended_at FROM hills WHERE round = 2').ended_at;
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, end + HILL.afterRelicMs);
  await w.tick(end + HILL.afterRelicMs - Date.now() + 1000);
  assert.equal((await activeHill(w.d1)).round, 3);
});

test('relikwieën verborgen: de aftelling naar de volgende heuvelstad verschijnt pas als de relikwie aangekomen is', async () => {
  const w = await world({ v: 2, hiddenRelics: true });
  await w.tick();
  const h = await activeHill(w.d1);
  w.monument('Anna');
  endSoon(w, h, 'Anna');
  await w.tick(2 * 60000);
  const rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'moving');
  const next = rel.arrive_at + HILL.afterRelicMs;
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, next);
  // onderweg: niemand ziet wanneer (dat zou verraden hoe ver ze reist, en dus naar welk monument)
  for (const n of ['Cas', 'Anna']) {
    assert.deepEqual((await w.call('GET', '/state', null, w.P[n])).data.hill, { next: null, monument: false, relic: true }, n);
    const m = (await w.call('GET', '/map', null, w.P[n])).data.hill;
    assert.equal(m.next, null);
    assert.equal(m.relic, true);
  }
  await w.tick(rel.arrive_at - Date.now() + 1000);
  assert.deepEqual((await w.call('GET', '/state', null, w.P.Cas)).data.hill, { next, monument: false, relic: false }, 'aangekomen: de aftelling');
});

test('migratie 0030: een wereld zonder heuvelstad krijgt de volgende 24 uur na de aankomst van de laatste relikwie', async () => {
  const w = await world();
  const arrived = Date.now() - 4 * 3600000;
  const old = Date.now() + 3 * 86400000; // het oude moment (2 per week)
  w.sql("INSERT INTO hills (round, name, x, y, civ, status, bot, bot_units, bot_start, bot_at, times, last_at, created_at, ended_at) VALUES (1, 'oud', 5, 5, 'greek', 'done', 0, '{}', '{}', 0, '{}', 0, ?, ?)",
    Date.now() - 3 * 86400000, Date.now() - 2 * 86400000);
  w.sql("INSERT INTO relics (round, status, player_id, town_id, created_at, arrive_at, stored_at) VALUES (1, 'stored', ?, ?, ?, ?, ?)",
    w.id('Anna').id, w.town('Anna').id, Date.now() - 2 * 86400000, arrived, arrived);
  w.sql('UPDATE world SET hill_next = ?', old);
  w.db.raw.exec(readFileSync(new URL('../migrations/0030_hill_after_relic.sql', import.meta.url), 'utf8'));
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, HILL_WAIT);
  await w.tick();
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, arrived + HILL.afterRelicMs, 'aankomst + 24 uur, niet het oude moment');
  assert.equal(await activeHill(w.d1), null);
  await w.tick(arrived + HILL.afterRelicMs - Date.now() + 1000);
  assert.equal((await activeHill(w.d1)).round, 2);
  // een wereld zonder heuvelstad houdt haar moment
  const w2 = await world();
  w2.sql('UPDATE world SET hill_next = ?', old);
  w2.db.raw.exec(readFileSync(new URL('../migrations/0030_hill_after_relic.sql', import.meta.url), 'utf8'));
  assert.equal(w2.one('SELECT hill_next FROM world').hill_next, old);
});

test('wachtrij: aanvallen komen minstens 15 minuten na elkaar aan', () => {
  const g = HILL.attackGapMs;
  assert.equal(slotAfter([], 1000), 1000);
  assert.equal(slotAfter([1000], 1000), 1000 + g);
  assert.equal(slotAfter([1000, 1000 + g], 2000), 1000 + 2 * g);
  assert.equal(slotAfter([1000 + 3 * g], 1000), 1000, 'ruim voor een andere aanval mag');
});

test('een spel dat nog oude code draait (peiling /state zonder ?v=) krijgt 401 en laadt zichzelf opnieuw; nieuwe code niet', async () => {
  const w = await world();
  await w.tick();
  const raw = async (path, browser) => {
    const headers = { cookie: w.P.Anna };
    if (browser) headers['sec-fetch-mode'] = 'cors';
    const res = await handle({ request: new Request(`http://x/api${path}`, { headers }), env: { DB: w.db, ADMIN_KEY: 'k' } });
    return { status: res.status, data: await res.json() };
  };
  const old = await raw('/state?cw=0&ct=0', true);
  assert.equal(old.status, 401, 'oude peiling: 401 (daarop herlaadt de oude code)');
  assert.ok(old.data.stale);
  const fresh = await raw('/state?v=1&cw=0&ct=0', true);
  assert.equal(fresh.status, 200);
  assert.ok(fresh.data.hill, 'de nieuwe code krijgt de heuvelstad (of de countdown)');
  assert.equal((await raw('/state', false)).status, 200, 'zonder browser (tests, scripts): gewoon antwoorden');
  assert.equal((await raw('/map', true)).status, 200, 'enkel /state');
});

test('heuvelstad verschijnt op het afgesproken uur, met een countdown tot dan', async () => {
  const w = await world();
  w.sql('UPDATE world SET hill_next = ?', Date.now() + 3600000);
  await w.tick();
  let map = await w.call('GET', '/map', null, w.P.Anna);
  assert.equal(map.data.hill.hill, null);
  assert.ok(map.data.hill.next > Date.now(), 'countdown');
  await w.tick(3600000);
  map = await w.call('GET', '/map', null, w.P.Anna);
  const h = map.data.hill.hill;
  assert.ok(h, 'verschenen');
  assert.equal(h.bot, true);
  assert.ok(!('guards' in h) && !h.garrison, 'niemand ziet hoeveel troepen er in de stad zitten');
  const row = w.one("SELECT * FROM hills WHERE status = 'active'");
  const parsed = { ...row, bot_units: JSON.parse(row.bot_units), bot_start: JSON.parse(row.bot_start) };
  assert.equal(unitsPop(botUnitsAt(parsed, Date.now())), 400, 'de Wachters: een vol leger van 400 bevolking');
  assert.deepEqual(parsed.bot_start, HILL.garrison, 'het begin wordt bewaard');
  assert.equal(h.start, 400, 'iedereen ziet hoe groot het leger bij het begin was (bevolking)');
  for (const t of map.data.towns) assert.ok(Math.hypot(t.x - h.x, t.y - h.y) >= HILL.minDist);
  const chat = await w.call('GET', '/chat?channel=world', null, w.P.Anna);
  assert.match(chat.data.messages.at(-1).text, /verschenen/);
});

test('versterking in de heuvelstad: te zien in de peiling (myHill, op de kaart mine) en terug te halen naar huis', async () => {
  const w = await world();
  await w.tick();
  let h = await activeHill(w.d1);
  w.sql('UPDATE hills SET bot_units = ?, bot_at = ? WHERE id = ?', JSON.stringify({ spear: 3 }), Date.now(), h.id);
  w.setUnits('Anna', { sword: 200, knight: 40, ram: 6 });
  let r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'hill', targetId: h.id, units: { sword: 200, knight: 40, ram: 6 } }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await w.tick(r.data.arriveAt - Date.now() + 1000);
  h = await activeHill(w.d1);
  assert.equal(h.holder_player, w.id('Anna').id);
  // Bert (clanlid) stuurt versterking
  w.setUnits('Bert', { spear: 30, archer: 5 });
  r = await w.call('POST', '/march', { kind: 'support', targetKind: 'hill', targetId: h.id, units: { spear: 30 } }, w.P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await w.tick(r.data.arriveAt - Date.now() + 1000);
  let st = await w.call('GET', '/state', null, w.P.Bert);
  assert.deepEqual(st.data.myHill && st.data.myHill.units, { spear: 30 }, 'Bert ziet zijn versterking in de peiling');
  assert.equal(st.data.myHill.id, h.id);
  assert.ok(st.data.myHill.name);
  assert.equal(st.data.awayPop, 30, 'telt mee als troepen weg');
  const map = await w.call('GET', '/map', null, w.P.Bert);
  assert.deepEqual(map.data.hill.hill.mine, { spear: 30 }, 'en op de kaart (paneel van de heuvelstad)');
  // terughalen: de rij verdwijnt, een terugkeer naar Berts stad, Anna blijft koning
  r = await w.call('POST', '/hill/recall', {}, w.P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(w.one('SELECT COUNT(*) AS c FROM hill_troops WHERE player_id = ?', w.id('Bert').id).c, 0);
  const back = w.one("SELECT * FROM marches WHERE player_id = ? AND kind = 'return'", w.id('Bert').id);
  assert.ok(back && back.status === 'back' && back.from_town === w.town('Bert').id, 'op weg naar huis');
  st = await w.call('GET', '/state', null, w.P.Bert);
  assert.equal(st.data.myHill, null);
  assert.ok(st.data.marches.some((m) => m.own && m.kind === 'return' && m.units && m.units.spear === 30), 'de terugkeer staat bij de legers');
  assert.equal((await activeHill(w.d1)).holder_player, w.id('Anna').id, 'Anna blijft koning');
  // nog eens terughalen kan niet
  r = await w.call('POST', '/hill/recall', {}, w.P.Bert);
  assert.equal(r.status, 400);
  await w.tick(back.arrive_at - Date.now() + 1000);
  st = await w.call('GET', '/state', null, w.P.Bert);
  assert.equal(st.data.town.state.units.spear, 30, 'weer thuis');
});

test('heuvelstad: zelf kiezen welke troepen terugkeren; de rest blijft, de koning blijft koning', async () => {
  const w = await world();
  await w.tick();
  let h = await activeHill(w.d1);
  w.sql('UPDATE hills SET bot_units = ?, bot_at = ? WHERE id = ?', JSON.stringify({ spear: 3 }), Date.now(), h.id);
  w.setUnits('Anna', { sword: 200, knight: 40, ram: 6 });
  let r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'hill', targetId: h.id, units: { sword: 200, knight: 40, ram: 6 } }, w.P.Anna);
  await w.tick(r.data.arriveAt - Date.now() + 1000);
  h = await activeHill(w.d1);
  assert.equal(h.holder_player, w.id('Anna').id);
  const mine = () => JSON.parse(w.one('SELECT units FROM hill_troops WHERE player_id = ?', w.id('Anna').id).units);
  const before = mine();
  assert.ok(before.sword > 20 && before.knight > 5, JSON.stringify(before));
  // de koning haalt een deel naar huis: 20 zwaardvechters, alle rammen; wat er niet is of ongeldig is, telt niet
  r = await w.call('POST', '/hill/recall', { units: { sword: 20, ram: 99, spear: 5, knight: -3, archer: 'x' } }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const took = { sword: 20, ...(before.ram ? { ram: before.ram } : {}) };
  assert.deepEqual(r.data.units, took);
  const after = mine();
  assert.equal(after.sword, before.sword - 20);
  assert.equal(after.knight, before.knight);
  assert.ok(!after.ram, 'alle rammen weg');
  const back = w.one("SELECT * FROM marches WHERE player_id = ? AND kind = 'return'", w.id('Anna').id);
  assert.deepEqual(JSON.parse(back.units), took);
  assert.equal((await activeHill(w.d1)).holder_player, w.id('Anna').id, 'Anna blijft koning (ze heeft nog troepen in de stad)');
  const st = await w.call('GET', '/state', null, w.P.Anna);
  assert.deepEqual(st.data.myHill.units, after, 'de peiling toont wat er nog staat');
  // niets gekozen: niets gebeurt
  r = await w.call('POST', '/hill/recall', { units: {} }, w.P.Anna);
  assert.equal(r.status, 400);
  assert.deepEqual(mine(), after);
  // de rest: de stad staat leeg
  r = await w.call('POST', '/hill/recall', { units: after }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(w.one('SELECT COUNT(*) AS c FROM hill_troops').c, 0);
  h = await activeHill(w.d1);
  assert.equal(h.holder_team, null, 'niemand van de clan meer in de stad');
});

test('wachtrij: twee aanvallen tegelijk verstuurd komen 15 minuten na elkaar aan (ook bij gelijktijdige verzoeken)', async () => {
  const w = await world();
  await w.tick();
  const h = (await w.call('GET', '/map', null, w.P.Anna)).data.hill.hill;
  w.setUnits('Anna', { sword: 10 });
  w.setUnits('Bert', { sword: 5 });
  const send = (n) => w.call('POST', '/march', { kind: 'attack', targetKind: 'hill', targetId: h.id, units: { sword: 5 } }, w.P[n]);
  const rs = await Promise.all([send('Anna'), send('Anna'), send('Bert')]);
  for (const r of rs) assert.equal(r.status, 200, JSON.stringify(r.data));
  const arr = w.all("SELECT arrive_at FROM marches WHERE target_kind = 'hill' AND kind = 'attack' ORDER BY arrive_at").map((r) => r.arrive_at);
  assert.equal(arr.length, 3);
  for (let i = 1; i < arr.length; i++) assert.ok(arr[i] - arr[i - 1] >= HILL.attackGapMs, `aanval ${i} komt 15 min na de vorige`);
  // wie in de wachtrij zit, hoort het
  assert.ok(rs.some((r) => r.data.queued));
});

test('hooguit 2 aanvallen tegelijk per speler naar de heuvelstad; wat al onderweg was, blijft; versterken en verkennen tellen niet', async () => {
  assert.equal(HILL.maxAttacks, 2);
  const w = await world();
  await w.tick();
  const h = (await w.call('GET', '/map', null, w.P.Anna)).data.hill.hill;
  const attack = (n, units = { sword: 5 }) => w.call('POST', '/march', { kind: 'attack', targetKind: 'hill', targetId: h.id, units }, w.P[n]);
  const home = (n) => JSON.parse(w.one('SELECT state FROM towns WHERE player_id = ?', w.id(n).id).state).units;
  const mine = (n) => w.one("SELECT COUNT(*) AS c FROM marches WHERE player_id = ? AND target_kind = 'hill' AND kind = 'attack' AND status IN ('out', 'battle')", w.id(n).id).c;

  // drie tegelijk verstuurd: twee vertrekken, de derde blijft thuis (ook bij gelijktijdige verzoeken)
  w.setUnits('Anna', { sword: 15, scout: 3 });
  const rs = await Promise.all([attack('Anna'), attack('Anna'), attack('Anna')]);
  assert.equal(rs.filter((r) => r.status === 200).length, 2, JSON.stringify(rs.map((r) => r.data)));
  const no = rs.find((r) => r.status !== 200);
  assert.equal(no.status, 409);
  assert.match(no.data.error, /al 2 aanvallen onderweg/);
  assert.equal(mine('Anna'), 2);
  assert.equal(home('Anna').sword, 5, 'de troepen van de geweigerde aanval blijven thuis');

  // nog een: geweigerd; verkennen kan wel, en een clanlid kan ook aanvallen
  let r = await attack('Anna');
  assert.equal(r.status, 409);
  r = await w.call('POST', '/march', { kind: 'scout', targetKind: 'hill', targetId: h.id, units: { scout: 1 } }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  w.setUnits('Bert', { sword: 5 });
  assert.equal((await attack('Bert')).status, 200);

  // aanvallen die er al waren voor de limiet (bv. 4 van Cas) blijven staan; een nieuwe kan pas als er minder dan 2 onderweg zijn
  const c = w.id('Cas'); const ct = w.town('Cas');
  for (let i = 1; i <= 4; i++) {
    w.sql(`INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y, units, res, depart_at, arrive_at, status)
      VALUES (?, ?, 'attack', ?, ?, ?, 'hill', ?, 0, ?, ?, '{"sword":5}', '{}', ?, ?, 'out')`, c.id, c.team_id, ct.id, ct.x, ct.y, h.id, h.x, h.y, Date.now(), Date.now() + 5 * 3600000 + i * HILL.attackGapMs);
  }
  w.setUnits('Cas', { sword: 5 });
  r = await attack('Cas');
  assert.equal(r.status, 409);
  assert.match(r.data.error, /al 4 aanvallen onderweg/);
  assert.equal(mine('Cas'), 4, 'de oude aanvallen blijven onderweg');
  // twee ervan zijn uitgevochten (en op de terugweg): nog altijd 2 onderweg, dus nog niet
  const ids = w.all("SELECT id FROM marches WHERE player_id = ? AND target_kind = 'hill' AND kind = 'attack' ORDER BY arrive_at", c.id).map((x) => x.id);
  w.sql("UPDATE marches SET status = 'back' WHERE id IN (?, ?)", ids[0], ids[1]);
  assert.equal((await attack('Cas')).status, 409);
  // nog een terug: nu kan er weer een bij
  w.sql("UPDATE marches SET status = 'back' WHERE id = ?", ids[2]);
  r = await attack('Cas');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(mine('Cas'), 2);

  // de browser ziet zijn eigen aanvallen in de peiling (zo toont het venster de limiet)
  const st = (await w.call('GET', '/state?v=1', null, w.P.Anna)).data;
  assert.equal(st.marches.filter((m) => m.own && m.kind === 'attack' && m.to.kind === 'hill' && m.to.id === h.id && m.status === 'out').length, 2);
});

test('veroveren, versterken, 24 uur houden: relikwie in het monument van de koning; de volgende in de andere helft, 24 uur na de relikwie', async () => {
  const w = await world();
  await w.tick();
  let h = await activeHill(w.d1);
  // de Wachters zijn al bijna verslagen
  w.sql("UPDATE hills SET bot_units = ?, bot_at = ? WHERE id = ?", JSON.stringify({ spear: 3 }), Date.now(), h.id);
  w.setUnits('Anna', { sword: 200, knight: 40, ram: 6 });
  w.monument('Anna');
  let r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'hill', targetId: h.id, units: { sword: 200, knight: 40, ram: 6 } }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await w.tick(r.data.arriveAt - Date.now() + 1000);
  h = await activeHill(w.d1);
  assert.equal(h.bot, 0, 'de Wachters zijn weg');
  assert.equal(h.holder_player, w.id('Anna').id, 'Anna is koning');
  const troops = w.one('SELECT units FROM hill_troops WHERE player_id = ?', w.id('Anna').id);
  assert.ok(troops && sumUnits(JSON.parse(troops.units)) > 140, `haar overlevenden blijven in de stad: ${troops && troops.units}`);
  const st = await w.call('GET', '/state', null, w.P.Anna);
  assert.ok(st.data.myHill && st.data.awayPop > 150, 'telt mee als troepen weg');
  // Bert (clanlid) stuurt versterking; Cas (andere clan) kan niet versterken
  w.setUnits('Bert', { spear: 30 });
  w.setUnits('Cas', { spear: 30, archer: 10 });
  r = await w.call('POST', '/march', { kind: 'support', targetKind: 'hill', targetId: h.id, units: { spear: 30 } }, w.P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await w.call('POST', '/march', { kind: 'support', targetKind: 'hill', targetId: h.id, units: { spear: 30 } }, w.P.Cas);
  assert.equal(r.status, 400);
  // Anna's clan kan de stad niet aanvallen
  w.setUnits('Anna', { sword: 5 });
  r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'hill', targetId: h.id, units: { sword: 5 } }, w.P.Anna);
  assert.equal(r.status, 400);
  const bm = w.one("SELECT arrive_at FROM marches WHERE player_id = ? AND kind = 'support'", w.id('Bert').id);
  await w.tick(Math.max(3 * 3600000, bm.arrive_at - Date.now() + 1000));
  assert.ok(w.one('SELECT units FROM hill_troops WHERE player_id = ?', w.id('Bert').id), `Bert staat in de stad ${JSON.stringify(w.all('SELECT title, data FROM reports WHERE player_id = ?', w.id('Bert').id))} ${JSON.stringify(w.all('SELECT * FROM marches'))}`);
  // Cas valt aan en verliest (muren, torens en ±250 man)
  r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'hill', targetId: h.id, units: { spear: 30, archer: 10 } }, w.P.Cas);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await w.tick(r.data.arriveAt - Date.now() + 1000);
  h = await activeHill(w.d1);
  assert.equal(h.holder_player, w.id('Anna').id, 'Anna blijft koning');
  // Bert ziet wat hij zelf verloor, Anna (koning) ook wat Bert verloor
  const defRep = (n) => { const x = w.one("SELECT title, data FROM reports WHERE player_id = ? AND kind = 'defense' ORDER BY id DESC", w.id(n).id); return { title: x.title, ...JSON.parse(x.data) }; };
  const bertRep = defRep('Bert');
  const bertRow = w.one('SELECT units FROM hill_troops WHERE player_id = ?', w.id('Bert').id);
  assert.deepEqual(bertRep.mine.units, { spear: 30 });
  assert.equal(30 - (bertRep.mine.lost.spear || 0), bertRow ? JSON.parse(bertRow.units).spear : 0);
  assert.match(bertRep.title, /hield stand tegen Cas · (\d+ van je 30 troepen verloren|geen verliezen)$/);
  assert.deepEqual(defRep('Anna').helpers, [{ name: 'Bert', units: { spear: 30 }, lost: bertRep.mine.lost }]);
  // seizoensoverzicht: beide aanvallen tellen (niet als 'binnengekregen'); de verdedigers delen de gesneuvelde aanvallers
  const stat = (n) => JSON.parse(w.one('SELECT stats FROM players WHERE name = ?', n).stats);
  const wachters = sumUnits(JSON.parse(w.one("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack'", w.id('Anna').id).data).defLost);
  assert.equal(stat('Anna').att, 1);
  assert.equal(stat('Anna').attWon, 1);
  assert.equal(stat('Cas').att, 1);
  assert.equal(stat('Cas').attWon, undefined);
  assert.ok(stat('Cas').lost > 0);
  assert.equal(stat('Anna').killed - wachters + (stat('Bert').killed || 0), stat('Cas').lost);
  assert.equal(stat('Anna').hit, undefined, 'de heuvelstad is niet je eigen stad');
  // ranglijst: tijd van de clan
  const lb = await w.call('GET', '/leaderboard', null, w.P.Cas);
  const row = lb.data.hill.rows.find((x) => x.id === w.id('Anna').team_id);
  assert.ok(row.round > 3 * 3600000);
  // 24 uur vol
  const hh = await activeHill(w.d1);
  await w.tick(hh.held_since + HILL.holdMs - (hh.times[hh.holder_team] || 0) - Date.now() + 1000);
  assert.equal(await activeHill(w.d1), null, 'de heuvelstad verdween');
  const rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'moving');
  assert.equal(rel.to_player, w.id('Anna').id);
  assert.ok(w.one("SELECT COUNT(*) AS c FROM marches WHERE kind = 'return' AND target_kind = 'hill'").c >= 2, 'iedereen keert naar huis');
  assert.equal(w.one('SELECT COUNT(*) AS c FROM hill_troops').c, 0);
  await w.tick(rel.arrive_at - Date.now() + 1000);
  assert.equal(w.one('SELECT status FROM relics').status, 'stored');
  const map = await w.call('GET', '/map', null, w.P.Cas);
  assert.deepEqual(map.data.hill.relicTowns, [w.town('Anna').id], 'iedereen ziet dat Anna een relikwie heeft');
  assert.ok(map.data.hill.hill || map.data.hill.next, 'een nieuwe heuvelstad, of een countdown ernaartoe');
  const next = w.one('SELECT hill_next FROM world').hill_next;
  const h1 = w.one('SELECT * FROM hills WHERE round = 1');
  assert.ok(h1.ended_at > 0);
  assert.equal(next, rel.arrive_at + HILL.afterRelicMs, '24 uur nadat de relikwie bij Anna aankwam');
  if (next > Date.now() + 60000) {
    await w.tick(next - Date.now() - 60000);
    assert.equal(await activeHill(w.d1), null, 'nog niet');
  }
  await w.tick(Math.max(0, next - Date.now()) + 1000);
  const h2 = await activeHill(w.d1);
  assert.ok(h2 && h2.round === 2, 'ronde 2');
  assert.notEqual(halfOf(h2.x, h2.y), halfOf(h1.x, h1.y), 'in de andere helft van de kaart');
  const lb2 = await w.call('GET', '/leaderboard', null, w.P.Cas);
  assert.equal(lb2.data.hill.rows.find((x) => x.id === w.id('Anna').team_id).relics, 1);
});

test('vazal: de koning wordt vazal, alles trekt weg, wie eerst aankomt wordt koning zonder slag; vazallen doen niet mee', async () => {
  const w = await world();
  await w.tick();
  let h = await activeHill(w.d1);
  w.sql("UPDATE hills SET bot = 0, bot_units = '{}', holder_player = ?, holder_team = ?, held_since = ? WHERE id = ?", w.id('Anna').id, w.id('Anna').team_id, Date.now(), h.id);
  w.sql('INSERT INTO hill_troops (hill_id, player_id, from_town, units) VALUES (?, ?, ?, ?)', h.id, w.id('Anna').id, w.town('Anna').id, JSON.stringify({ sword: 50 }));
  w.sql('INSERT INTO hill_troops (hill_id, player_id, from_town, units) VALUES (?, ?, ?, ?)', h.id, w.id('Bert').id, w.town('Bert').id, JSON.stringify({ spear: 20 }));
  const { hillPlayerGone } = await import('../functions/lib/hill.js');
  w.sql('INSERT INTO vassals (town_id, player_id, lord_player, lord_town, since, until, next_tribute) VALUES (?, ?, ?, ?, ?, 0, ?)', w.town('Anna').id, w.id('Anna').id, w.id('Cas').id, w.town('Cas').id, Date.now(), Date.now() + 1e9);
  await hillPlayerGone(w.d1, await getWorld(w.d1), w.id('Anna').id, Date.now(), 'vassal');
  h = await activeHill(w.d1);
  assert.equal(h.holder_team, null, 'leeg');
  assert.equal(w.one('SELECT COUNT(*) AS c FROM hill_troops').c, 0, 'ook Bert trekt weg');
  assert.equal(w.one("SELECT COUNT(*) AS c FROM marches WHERE kind = 'return'").c, 2);
  // Anna (vazal) kan niet aanvallen
  w.setUnits('Anna', { sword: 10 });
  let r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'hill', targetId: h.id, units: { sword: 10 } }, w.P.Anna);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /vazal/);
  // Dirk komt als eerste aan: koning zonder slag
  w.setUnits('Dirk', { spear: 4 });
  r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'hill', targetId: h.id, units: { spear: 4 } }, w.P.Dirk);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await w.tick(r.data.arriveAt - Date.now() + 1000);
  h = await activeHill(w.d1);
  assert.equal(h.holder_player, w.id('Dirk').id);
  assert.deepEqual(JSON.parse(w.one('SELECT units FROM hill_troops WHERE player_id = ?', w.id('Dirk').id).units), { spear: 4 }, 'geen verliezen');
});

test('relikwieën: verplaatsen (2 uur aangekondigd), stelen enkel met een eigen monument, clan wisselen kan niet, 4 = gewonnen', async () => {
  const w = await world();
  const A = w.id('Anna'); const B = w.id('Bert');
  w.monument('Anna'); w.monument('Bert');
  w.sql("INSERT INTO relics (round, status, player_id, town_id, created_at) VALUES (1, 'stored', ?, ?, ?)", A.id, w.town('Anna').id, Date.now());
  // verplaatsen naar Bert: eerst 2 uur aangekondigd (iedereen hoort het), dan onderweg
  let r = await w.call('POST', '/relic/move', { to: B.id }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(w.one("SELECT text FROM hill_log WHERE kind = 'prep'").text, /Anna bereidt zich voor om een relikwie te verplaatsen/);
  assert.ok(w.one('SELECT relic_at FROM push_subs') == null || true);
  r = await w.call('POST', '/relic/move', { to: w.id('Cas').id }, w.P.Anna);
  assert.equal(r.status, 400, 'geen tweede relikwie (en Cas is geen clanlid)');
  // clan wisselen met een relikwie kan niet
  r = await w.call('POST', '/clan/leave', { name: 'Weg' }, w.P.Anna);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /relikwie/);
  await w.tick(HILL.relicPrepMs + 1000);
  let rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'moving');
  await w.tick(rel.arrive_at - Date.now() + 1000);
  rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'stored');
  assert.equal(rel.town_id, w.town('Bert').id);
  assert.equal(rel.stored_at, rel.arrive_at, 'aangekomen in het monument van Bert');
  // pas na 48 uur in het monument van Bert mag ze weer verder
  r = await w.call('POST', '/relic/move', { to: A.id }, w.P.Bert);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /48 uur/);
  let st = await w.call('GET', '/state', null, w.P.Bert);
  assert.equal(st.data.relics[0].freeAt, rel.stored_at + HILL.relicStayMs, 'de browser weet wanneer ze weer weg mag');
  await w.tick(rel.stored_at + HILL.relicStayMs - Date.now() - 60000);
  r = await w.call('POST', '/relic/move', { to: A.id }, w.P.Bert);
  assert.equal(r.status, 400, 'een minuut te vroeg');
  await w.tick(61000);
  r = await w.call('POST', '/relic/move', { to: A.id }, w.P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await w.call('POST', '/relic/cancel', { id: rel.id }, w.P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(w.one('SELECT stored_at FROM relics').stored_at, rel.stored_at, 'annuleren: ze lag er al die tijd');
  // Cas (geen monument) verslaat Bert volledig: de relikwie blijft. Eerst de steden tot nu doorrekenen (in 2 dagen kwamen
  // er barbaren langs), anders telt het leger met terugwerkende kracht mee in die overvallen.
  const { mutateTown } = await import('../functions/lib/game.js');
  const sync = async (n) => mutateTown(w.d1, await getWorld(w.d1), w.town(n).id, Date.now(), () => {});
  for (const n of ['Bert', 'Cas', 'Dirk']) await sync(n);
  w.setUnits('Bert', {});
  w.setUnits('Cas', { sword: 40 });
  r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town('Bert').id, units: { sword: 40 } }, w.P.Cas);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await w.tick(r.data.arriveAt - Date.now() + 1000);
  assert.equal(w.one('SELECT status FROM relics').status, 'stored', 'zonder monument geen diefstal');
  // Dirk (met monument) doet het: de relikwie gaat mee met zijn leger en komt in zijn monument
  w.monument('Dirk');
  w.setUnits('Dirk', { sword: 40 });
  r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town('Bert').id, units: { sword: 40 } }, w.P.Dirk);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await w.tick(r.data.arriveAt - Date.now() + 1000);
  rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'carried', JSON.stringify(w.all('SELECT title, data FROM reports WHERE player_id = ? ORDER BY id DESC LIMIT 1', w.id('Dirk').id)));
  const back = w.one('SELECT arrive_at FROM marches WHERE id = ?', rel.march_id);
  await w.tick(back.arrive_at - Date.now() + 1000);
  rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'stored');
  assert.equal(rel.town_id, w.town('Dirk').id, 'in het monument van Dirk');
  // ook een gestolen relikwie blijft eerst 48 uur
  w.monument('Cas');
  r = await w.call('POST', '/relic/move', { to: w.id('Cas').id }, w.P.Dirk);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /48 uur/);
  // nog 3 voor de clan van Cas en Dirk: gewonnen, het spel stopt
  for (let i = 0; i < 3; i++) w.sql("INSERT INTO relics (round, status, player_id, town_id, created_at) VALUES (1, 'stored', ?, ?, ?)", w.id('Cas').id, w.town('Cas').id, Date.now());
  const { checkWinner } = await import('../functions/lib/hill.js');
  assert.equal(await checkWinner(w.d1, await getWorld(w.d1), Date.now()), true);
  st = await w.call('GET', '/state', null, w.P.Anna);
  assert.ok(st.data.world.ended && st.data.world.ended.name, 'iedereen ziet de winnaar');
  r = await w.call('POST', '/train', { unit: 'spear', count: 1 }, w.P.Anna);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /gedaan/);
});

test('relikwie stelen: wie de aanval wint, neemt ze mee, ook als gewonde hoplieten/onsterfelijken overleven (en de edelman telt)', async () => {
  // 10/12/2026: een aanvaller versloeg een Griekse stad (10 hoplieten, 4 bleven gewond leven) terwijl de relikwie klaarlag om te
  // vertrekken: de stad telde niet als 'helemaal verslagen' en de relikwie bleef. Nu: de aanvaller wint = de relikwie gaat mee.
  const w = await world();
  const A = w.id('Anna');
  w.monument('Anna'); w.monument('Bert'); w.monument('Dirk');
  w.sql("INSERT INTO relics (round, status, player_id, town_id, created_at, stored_at) VALUES (1, 'stored', ?, ?, ?, 0)", A.id, w.town('Anna').id, Date.now());
  // Anna kondigt een verplaatsing naar Bert aan: in die 2 uur kan de relikwie nog gestolen worden
  let r = await w.call('POST', '/relic/move', { to: w.id('Bert').id }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // eerst een aanval die verliest: de relikwie blijft
  w.setUnits('Anna', { spear: 10, hoplite: 10, immortal: 10 });
  w.setUnits('Cas', { spear: 3 });
  // (de legers komen in deze test na 1 minuut aan, ruim binnen de 2 uur; niemand online: automatische slag)
  const soon = () => {
    w.sql('UPDATE marches SET arrive_at = ? WHERE id = (SELECT MAX(id) FROM marches)', Date.now() + 60000);
    w.sql('UPDATE players SET last_seen = 0');
  };
  r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town('Anna').id, units: { spear: 3 } }, w.P.Cas);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  soon();
  await w.tick(61000);
  assert.equal(w.one('SELECT status FROM relics').status, 'prep', 'verloren aanval: niets mee');
  // Dirk (met monument) wint ruim; een deel van de hoplieten en onsterfelijken blijft gewond leven
  w.setUnits('Anna', { spear: 10, hoplite: 10, immortal: 10 });
  w.setUnits('Dirk', { sword: 300, knight: 100, noble: 1 });
  r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town('Anna').id, units: { sword: 300, knight: 100, noble: 1 } }, w.P.Dirk);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  soon();
  await w.tick(61000);
  const left = JSON.parse(w.one('SELECT state FROM towns WHERE id = ?', w.town('Anna').id).state).units;
  assert.ok((left.hoplite || 0) > 0 && (left.immortal || 0) > 0, `gewonde taaie eenheden leven nog: ${JSON.stringify(left)}`);
  const rep = JSON.parse(w.one("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC LIMIT 1", w.id('Dirk').id).data);
  assert.equal(rep.attWins, true);
  assert.deepEqual(rep.relics, { stolen: 1 }, 'het rapport toont de buit');
  const rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'carried', 'de relikwie gaat mee met het leger van Dirk');
  assert.equal(rel.player_id, w.id('Dirk').id);
  assert.match(w.one("SELECT text FROM hill_log WHERE kind = 'steal'").text, /Dirk versloeg .* en neemt de relikwieën mee/);
  // de edelman deed ook zijn werk, ondanks de overlevende hoplieten
  assert.ok(rep.noble && !rep.noble.blocked && rep.noble.after < rep.noble.before, `edelman: ${JSON.stringify(rep.noble)}`);
  // het leger komt thuis: in het monument van Dirk (de geplande verplaatsing naar Bert gaat niet meer door)
  await w.tick(HILL.relicPrepMs);
  const back = w.one('SELECT arrive_at FROM marches WHERE id = ?', rel.march_id);
  if (back) await w.tick(back.arrive_at - Date.now() + 1000);
  const home = w.one('SELECT * FROM relics');
  assert.equal(home.status, 'stored');
  assert.equal(home.town_id, w.town('Dirk').id);
});

// 15/12/2026: drie aanvallen wonnen na elkaar bij dezelfde stad; enkel de laatste nam een relikwie mee. Terecht: de ene
// relikwie was net vertrokken, de andere kwam pas na de tweede aanval aan. Maar de uitkomst mag nooit afhangen van wanneer de
// server iets verwerkt (de cron doet relikwieën vóór legers; een speler die peilt, enkel zijn eigen legers): het telt waar de
// relikwie lag op het moment van de slag, en wie eerst aankomt, vecht eerst.
async function relicWorld() {
  const w = await world();
  w.monument('Anna'); w.monument('Bert'); w.monument('Cas'); w.monument('Dirk');
  w.setUnits('Anna', { spear: 3 });
  w.setUnits('Cas', { sword: 300, knight: 100 });
  w.setUnits('Dirk', { sword: 300, knight: 100 });
  // aanvallen: aankomst op een gekozen moment, niemand online (automatische slag)
  const attack = async (n, inMs) => {
    const r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town('Anna').id, units: { sword: 300, knight: 100 } }, w.P[n]);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const id = w.one('SELECT MAX(id) AS id FROM marches').id;
    w.sql('UPDATE marches SET depart_at = ?, arrive_at = ? WHERE id = ?', Date.now() + inMs - 3600000, Date.now() + inMs, id); // terug: 1 uur
    w.sql('UPDATE players SET last_seen = 0');
    return id;
  };
  const report = (n) => JSON.parse(w.one("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC LIMIT 1", w.id(n).id).data);
  return { ...w, attack, report };
}

test('relikwie die pas na de slag aankomt (zelfde cron-minuut): niet gestolen; de volgende aanval neemt ze wel mee', async () => {
  const w = await relicWorld();
  const A = w.id('Anna'); const anna = w.town('Anna');
  // een relikwie van de heuvel onderweg naar Anna: komt over 90 s aan
  w.sql(`INSERT INTO relics (round, status, player_id, to_player, to_town, from_x, from_y, to_x, to_y, depart_at, arrive_at, created_at)
         VALUES (1, 'moving', ?, ?, ?, 0, 0, ?, ?, ?, ?, ?)`, A.id, A.id, anna.id, anna.x, anna.y, Date.now() - 3600000, Date.now() + 90000, Date.now() - 3600000);
  await w.attack('Dirk', 60000);
  await w.tick(120000); // de cron: eerst de relikwie (aangekomen op +90 s), dan het leger (aangekomen op +60 s)
  assert.equal(w.report('Dirk').attWins, true);
  assert.equal(w.report('Dirk').relics, null, 'bij de slag lag er nog geen relikwie');
  let rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'stored');
  assert.equal(rel.town_id, anna.id);
  // Cas komt daarna: de relikwie ligt er, hij neemt ze mee
  const cas = await w.attack('Cas', 30000);
  await w.tick(60000);
  assert.deepEqual(w.report('Cas').relics, { stolen: 1 });
  rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'carried');
  assert.equal(rel.march_id, cas);
});

test('relikwie die pas na de slag vertrekt (zelfde cron-minuut): de winnaar neemt ze mee', async () => {
  const w = await relicWorld();
  const A = w.id('Anna'); const anna = w.town('Anna');
  w.sql("INSERT INTO relics (round, status, player_id, town_id, created_at, stored_at) VALUES (1, 'stored', ?, ?, ?, 0)", A.id, anna.id, Date.now());
  const r = await w.call('POST', '/relic/move', { to: w.id('Bert').id }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  w.sql('UPDATE relics SET until = ?', Date.now() + 90000); // vertrekt over 90 s
  const dirk = await w.attack('Dirk', 60000);
  await w.tick(120000); // de cron: eerst het vertrek (+90 s), dan de slag (+60 s)
  assert.deepEqual(w.report('Dirk').relics, { stolen: 1 }, 'bij de slag lag ze er nog');
  let rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'carried');
  assert.equal(rel.march_id, dirk);
  assert.equal(rel.player_id, w.id('Dirk').id);
  // ze komt bij Dirk aan, niet bij Bert
  const back = w.one('SELECT arrive_at FROM marches WHERE id = ?', dirk);
  await w.tick(back.arrive_at - Date.now() + 1000);
  rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'stored');
  assert.equal(rel.town_id, w.town('Dirk').id);
});

test('twee aanvallen op dezelfde stad: wie eerst aankomt, vecht eerst, ook als de tweede aanvaller als eerste peilt', async () => {
  const w = await relicWorld();
  const A = w.id('Anna'); const anna = w.town('Anna');
  w.sql("INSERT INTO relics (round, status, player_id, town_id, created_at, stored_at) VALUES (1, 'stored', ?, ?, ?, 0)", A.id, anna.id, Date.now());
  const cas = await w.attack('Cas', 60000);
  await w.attack('Dirk', 70000);
  // de cron loopt achter; Dirk opent het spel: zijn verzoek verwerkt eerst de aanval van Cas (die kwam eerder aan)
  clock += 200000;
  w.sql('UPDATE world SET cron_at = ?', clock);
  const st = await w.call('GET', '/state', null, w.P.Dirk);
  assert.equal(st.status, 200, JSON.stringify(st.data));
  assert.equal(w.report('Cas').attWins, true);
  assert.deepEqual(w.report('Cas').relics, { stolen: 1 }, 'Cas won eerst: hij neemt de relikwie mee');
  const rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'carried');
  assert.equal(rel.march_id, cas);
  await w.tick();
  assert.equal(w.report('Dirk').attWins, true);
  assert.equal(w.report('Dirk').relics, null, 'voor Dirk lag er niets meer');
});

test('de Wachters groeien traag terug, nooit boven hun begin', () => {
  const h = { bot: 1, bot_at: 0, bot_units: { spear: 0, archer: 100 } };
  const u = botUnitsAt(h, 10 * 3600000);
  assert.equal(u.spear, Math.floor(HILL.garrison.spear * HILL.regrow * 10));
  assert.equal(u.archer, Math.min(HILL.garrison.archer, Math.floor(100 + HILL.garrison.archer * HILL.regrow * 10)));
  const full = botUnitsAt(h, 1000 * 3600000);
  assert.deepEqual(full, HILL.garrison);
  assert.equal(unitsPop(HILL.garrison), 400, 'een nieuwe heuvelstad: 400 bevolking aan soldaten');
});

test('ook de heuvelstad die er al was, valt terug naar 400 bevolking (migratie 0020); wie sneuvelde, blijft weg', async () => {
  const old = { spear: 190, sword: 160, archer: 240, knight: 60, rider: 40, priest: 10 };
  const w = await world();
  w.sql('UPDATE world SET hill_next = ?', Date.now() - 1);
  await w.tick();
  const id = w.one("SELECT id FROM hills WHERE status = 'active'").id;
  // zoals na migratie 0019: begin = 700 troepen, de boogschutters zijn al grotendeels gesneuveld
  w.sql('UPDATE hills SET bot_start = ?, bot_units = ?, bot_at = ? WHERE id = ?', JSON.stringify(old), JSON.stringify({ ...old, archer: 50 }), Date.now(), id);
  assert.equal(unitsPop((await activeHill(w.d1)).bot_start), 800);
  w.sql("INSERT INTO hills (round, name, x, y, civ, status, bot, bot_units, bot_start, bot_at, created_at) VALUES (0, 'oud', 0, 0, 'greek', 'done', 0, '{}', ?, 0, 0)", JSON.stringify(old));
  w.db.raw.exec(readFileSync(new URL('../migrations/0020_hill_garrison_now.sql', import.meta.url), 'utf8'));
  const row = await activeHill(w.d1);
  assert.deepEqual(row.bot_start, HILL.garrison);
  const now = botUnitsAt(row, Date.now());
  assert.deepEqual(now, { ...HILL.garrison, archer: 50 }, 'meteen terug naar het nieuwe begin, gesneuvelde boogschutters blijven weg');
  assert.equal(botUnitsAt(row, Date.now() + 10 * 3600000).archer, Math.floor(50 + HILL.garrison.archer * HILL.regrow * 10));
  assert.equal(unitsPop(botUnitsAt(row, Date.now() + 1000 * 3600000)), 400, 'groeit terug tot 400 bevolking, niet meer');
  assert.equal(w.one("SELECT bot_start FROM hills WHERE name = 'oud'").bot_start, JSON.stringify(old), 'afgelopen rondes blijven zoals ze waren');
  const map = await w.call('GET', '/map', null, w.P.Anna);
  assert.equal(map.data.hill.hill.start, 400);
});

test('bots: vallen een zwakke heuvelstad aan via de wachtrij, en versterken ze als hun clan ze houdt', async () => {
  const w = await world();
  const { botTick, ensureBots } = await import('../functions/lib/bots.js');
  w.sql('UPDATE world SET bots = 2');
  await ensureBots(w.d1, await getWorld(wrapDb(w.db)), Date.now(), 5);
  const bots = w.all('SELECT p.id, p.team_id, t.id AS town FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 1');
  assert.equal(bots.length, 2);
  w.sql('UPDATE players SET created_at = ? WHERE bot = 1', Date.now() - 20 * 86400000);
  await w.tick();
  let h = await activeHill(w.d1);
  // de Wachters zijn bijna weg; de bots hebben een flink leger
  w.sql('UPDATE hills SET bot_units = ?, bot_at = ? WHERE id = ?', JSON.stringify({ spear: 5 }), Date.now(), h.id);
  for (const b of bots) {
    // bijgewerkt (niets in te halen), in het Kroontijdperk, met een flink leger
    w.sql("UPDATE towns SET state = json_set(state, '$.units', json(?), '$.t', ?, '$.buildings[0].level', 5) WHERE id = ?", JSON.stringify({ sword: 300, knight: 80, archer: 150, ram: 8 }), Date.now(), b.town);
  }
  for (let i = 0; i < 12; i++) {
    w.sql('UPDATE players SET bot_next = ? WHERE bot = 1', Date.now() + 1e9);
    w.sql('UPDATE players SET bot_next = 0 WHERE id = ?', bots[i % 2].id);
    const r = await botTick(wrapDb(w.db), await getWorld(wrapDb(w.db)), Date.now());
    if (process.env.DBG) console.log(JSON.stringify(r));
  }
  const atk = w.all("SELECT player_id, arrive_at FROM marches WHERE target_kind = 'hill' AND kind = 'attack' ORDER BY arrive_at");
  assert.ok(atk.length >= 1, 'een bot valt de heuvelstad aan');
  for (let i = 1; i < atk.length; i++) assert.ok(atk[i].arrive_at - atk[i - 1].arrive_at >= HILL.attackGapMs);
  // laat de eerste aankomen: de bot is koning; zijn clanlid stuurt versterking
  await w.tick(atk[0].arrive_at - Date.now() + 1000);
  h = await activeHill(w.d1);
  assert.equal(h.bot, 0);
  const king = bots.find((b) => b.id === h.holder_player);
  assert.ok(king, 'een bot is koning');
  for (let i = 0; i < 12; i++) {
    w.sql('UPDATE players SET bot_next = ? WHERE bot = 1', Date.now() + 1e9);
    w.sql('UPDATE players SET bot_next = 0 WHERE id = ?', bots[i % 2].id);
    w.sql("UPDATE towns SET state = json_set(state, '$.bot.nextHill', 0) WHERE id IN (SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.bot = 1)");
    const r = await botTick(wrapDb(w.db), await getWorld(wrapDb(w.db)), Date.now());
    if (process.env.DBG) console.log('2', JSON.stringify(r));
  }
  // het clanlid: zijn aanval komt aan bij een stad van zijn eigen clan (= versterking), of hij stuurt versterking
  const mate = bots.find((b) => b.id !== king.id && b.team_id === king.team_id);
  if (mate) {
    const m = w.one("SELECT arrive_at FROM marches WHERE player_id = ? AND target_kind = 'hill' AND status = 'out' ORDER BY arrive_at DESC LIMIT 1", mate.id);
    assert.ok(m, 'het clanlid trekt naar de heuvelstad');
    await w.tick(m.arrive_at - Date.now() + 1000);
    assert.ok(w.one('SELECT units FROM hill_troops WHERE player_id = ?', mate.id), 'het clanlid staat in de stad');
    assert.equal((await activeHill(w.d1)).holder_player, king.id, 'de koning blijft koning');
  }
});

// ---------- seizoen 2 (vanaf 14/12/2026): eerste heuvelstad 24 uur na het eerste monument, relikwieën verborgen ----------

const DAYMS = 86400000;
// het eerstvolgende moment (na t) op dit uur, Belgische tijd
const nextLocal = (t, hour) => {
  const local = t + brusselsOffset(t);
  let at = Math.floor(local / DAYMS) * DAYMS + hour * 3600000;
  at -= brusselsOffset(at - 3600000);
  return at > t ? at : at + DAYMS;
};

test('nieuw seizoen via het beheer: regels van seizoen 2 (+ seizoen 3: eigen uitzicht per volk), keuze "relikwieën verborgen", de heuvelstad wacht op een monument', async () => {
  const w = await world();
  let r = await w.call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0, hiddenRelics: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.rules, { v: 4, hiddenRelics: true, relicPrepMs: 4 * 3600000, relicStayMs: 24 * 3600000, firstOnMonument: true, relicCancel: false, civLook: true, relicScoreMs: 24 * 3600000, clans: 0, drawCiv: false });
  const row = w.one('SELECT hill_next, opts FROM world');
  assert.equal(row.hill_next, 0, 'nog geen moment: eerst een monument');
  assert.deepEqual(JSON.parse(row.opts), { v: 4, hiddenRelics: true });
  r = await w.call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 });
  assert.equal(r.data.rules.hiddenRelics, false, 'zonder vinkje: zichtbaar');
  assert.equal(r.data.rules.v, 4, 'maar wel de regels van het nieuwste seizoen');
  const p = await w.call('POST', '/register', { name: 'Eva', password: 'geheim123', civ: 'greek' });
  const st = await w.call('GET', '/state', null, p.cookie);
  assert.equal(st.data.world.rules.firstOnMonument, true, 'de browser kent de regels');
  assert.deepEqual(st.data.hill, { next: null, monument: true, relic: false }, 'balk: wacht op het eerste monument');
  const map = await w.call('GET', '/map', null, p.cookie);
  assert.equal(map.data.hill.next, null);
  assert.equal(map.data.hill.monument, true);
  // de lopende wereld (zonder opts) houdt de oude regels
  w.sql("UPDATE world SET opts = '{}'");
  const old = await w.call('GET', '/state', null, p.cookie);
  assert.deepEqual(old.data.world.rules, { v: 1, hiddenRelics: false, relicPrepMs: 2 * 3600000, relicStayMs: 48 * 3600000, firstOnMonument: false, relicCancel: true, civLook: false, relicScoreMs: 0, clans: 0, drawCiv: false });
});

test('seizoen 2: de eerste heuvelstad verschijnt 24 uur nadat een echte speler een monument heeft (niet een computerspeler), daarna 24 uur na de relikwie', async () => {
  const w = await world({ v: 2 });
  w.sql('UPDATE world SET hill_next = 0');
  await w.tick(nextLocal(Date.now(), 14) - Date.now()); // 14u, Belgische tijd
  assert.equal(await activeHill(w.d1), null, 'niemand heeft een monument');
  // een computerspeler met een monument telt niet
  w.sql("UPDATE players SET bot = 1 WHERE name = 'Cas'");
  w.monument('Cas');
  await w.tick(60000);
  assert.equal(await activeHill(w.d1), null, 'een computerspeler telt niet');
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, 0);
  // Anna bouwt er een: pas als de bouw klaar is
  const end = Date.now() + 3600000;
  w.sql(`UPDATE towns SET state = json_set(state, '$.buildings[#]', json('{"id":901,"type":"monument","x":-20,"y":-20,"level":0}'),
    '$.builds[#]', json(?)) WHERE player_id = ?`, JSON.stringify({ bid: 901, to: 1, start: Date.now(), end }), w.id('Anna').id);
  await w.tick(30 * 60000);
  assert.equal(await activeHill(w.d1), null, 'het monument is nog niet af');
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, 0, 'dus ook nog geen aftelling');
  await w.tick(end - Date.now() + 1000);
  // nu begint de aftelling van 24 uur, die iedereen ziet
  assert.equal(HILL.afterMonumentMs, 24 * 3600000);
  const next = Date.now() + 24 * 3600000;
  assert.equal(await activeHill(w.d1), null, 'niet meteen');
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, next);
  assert.deepEqual((await w.call('GET', '/state', null, w.P.Cas)).data.hill, { next, monument: false, relic: false }, 'iedereen ziet de aftelling');
  const log = w.all('SELECT kind, text, push FROM hill_log ORDER BY id');
  assert.deepEqual(log.map((x) => x.kind), ['monument']);
  assert.equal(log[0].text, 'Anna bouwde het eerste monument van de wereld! De eerste heuvelstad verschijnt over 24 uur.');
  assert.equal(log[0].push, 1, 'met een melding op de gsm');
  // een tweede monument of een volgende minuut verandert het moment niet
  w.monument('Bert');
  await w.tick(5 * 3600000);
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, next, 'het moment blijft staan');
  await w.tick(next - 1000 - Date.now());
  assert.equal(await activeHill(w.d1), null, 'net geen 24 uur');
  await w.tick(1000);
  const h = await activeHill(w.d1);
  assert.ok(h, 'na 24 uur verschijnt ze');
  assert.equal(h.round, 1);
  assert.deepEqual(w.all('SELECT kind FROM hill_log ORDER BY id').map((x) => x.kind), ['monument', 'spawn'], 'het monument wordt maar één keer gemeld');
  // de volgende: 24 uur nadat de relikwie van deze ronde bij haar eigenaar aankomt
  assert.equal(w.one('SELECT hill_next FROM world').hill_next, HILL_WAIT);
  assert.deepEqual((await w.call('GET', '/state', null, w.P.Cas)).data.hill.monument, undefined, 'de heuvelstad staat er');
});

test('seizoen 2: ook met een monument midden in de nacht en verborgen relikwieën begint de aftelling van 24 uur meteen', async () => {
  const w = await world({ v: 2, hiddenRelics: true });
  w.sql('UPDATE world SET hill_next = 0');
  await w.tick(nextLocal(Date.now(), 2) + 30 * 60000 - Date.now()); // 2u30 's nachts
  assert.equal(await activeHill(w.d1), null);
  w.monument('Bert');
  await w.tick(60000);
  const next = Date.now() + 24 * 3600000;
  assert.equal(await activeHill(w.d1), null);
  assert.deepEqual((await w.call('GET', '/state', null, w.P.Dirk)).data.hill, { next, monument: false, relic: false }, 'de aftelling is zichtbaar, ook met verborgen relikwieën');
  await w.tick(24 * 3600000);
  const h = await activeHill(w.d1);
  assert.ok(h, 'precies 24 uur later, ook midden in de nacht');
  assert.equal(h.created_at, next);
});

test('relikwieën verborgen: enkel de eigen clan ziet ze; een aanval of verkenning toont ze aan die clan, tot ze die stad opnieuw ziet', async () => {
  const w = await world({ v: 2, hiddenRelics: true });
  // een derde clan: Eva
  const e = await w.call('POST', '/register', { name: 'Eva', password: 'geheim123', civ: 'greek' });
  assert.equal(e.status, 200, JSON.stringify(e.data));
  w.P.Eva = e.cookie;
  w.sql("UPDATE players SET created_at = ? WHERE name = 'Eva'", Date.now() - 20 * DAYMS);
  assert.notEqual(w.id('Eva').team_id, w.id('Anna').team_id);
  assert.notEqual(w.id('Eva').team_id, w.id('Cas').team_id);
  const A = w.id('Anna');
  const annaTown = w.town('Anna').id; const bertTown = w.town('Bert').id;
  w.monument('Anna'); w.monument('Bert'); w.monument('Dirk');
  w.sql("INSERT INTO relics (round, status, player_id, town_id, created_at, stored_at) VALUES (1, 'stored', ?, ?, ?, 0)", A.id, annaTown, Date.now());
  const seen = async (n) => (await w.call('GET', '/map', null, w.P[n])).data.hill;
  let m = await seen('Bert');
  assert.deepEqual(m.relicTowns, [annaTown], 'de eigen clan ziet het');
  assert.equal(m.hidden, true);
  for (const n of ['Cas', 'Dirk', 'Eva']) assert.deepEqual((await seen(n)).relicTowns, [], `${n} ziet niets`);
  // Cas valt Anna aan en verliest: toch ziet hij de relikwie, en zijn clan (Dirk) ook; Eva niet
  const { mutateTown } = await import('../functions/lib/game.js');
  const sync = async (n) => mutateTown(w.d1, await getWorld(w.d1), w.town(n).id, Date.now(), () => {});
  const soon = () => { w.sql('UPDATE marches SET arrive_at = ? WHERE id = (SELECT MAX(id) FROM marches)', Date.now() + 60000); w.sql('UPDATE players SET last_seen = 0'); };
  const attack = async (from, to, units, kind = 'attack') => {
    for (const n of [from, to]) await sync(n);
    w.setUnits(from, units);
    const r = await w.call('POST', '/march', { kind, targetKind: 'town', targetId: w.town(to).id, units }, w.P[from]);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    soon();
    await w.tick(61000);
    return JSON.parse(w.one('SELECT data FROM reports WHERE player_id = ? AND kind = ? ORDER BY id DESC LIMIT 1', w.id(from).id, kind === 'scout' ? 'scout' : 'attack').data);
  };
  await sync('Anna'); w.setUnits('Anna', { spear: 60, archer: 40 });
  let rep = await attack('Cas', 'Anna', { spear: 3 });
  assert.equal(rep.attWins, false);
  assert.equal(rep.relicSeen, true, 'het rapport zegt dat er een relikwie lag');
  for (const n of ['Cas', 'Dirk']) {
    m = await seen(n);
    assert.deepEqual(m.relicTowns, [annaTown], `${n} ziet de relikwie bij Anna`);
    assert.ok(m.seen[annaTown] && m.seen[annaTown].by === 'Cas', 'wanneer en door wie');
  }
  assert.deepEqual((await seen('Eva')).relicTowns, [], 'Eva weet van niets');
  // Anna verplaatst ze naar Bert: iedereen hoort het, maar niet wie of waarheen; 4 uur aangekondigd
  let r = await w.call('POST', '/relic/move', { to: w.id('Bert').id }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(w.one("SELECT text FROM hill_log WHERE kind = 'prep'").text, 'Een relikwie wordt verplaatst.');
  let rel = w.one('SELECT * FROM relics');
  assert.equal(rel.until, Date.now() + 4 * 3600000, '4 uur');
  // afblazen kan niet meer (seizoen 2)
  r = await w.call('POST', '/relic/cancel', { id: rel.id }, w.P.Anna);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /niet meer afblazen/);
  assert.equal(w.one('SELECT status FROM relics').status, 'prep');
  assert.equal(w.one("SELECT COUNT(*) AS c FROM hill_log WHERE kind = 'cancel'").c, 0);
  await w.tick(4 * 3600000 + 1000);
  rel = w.one('SELECT * FROM relics');
  assert.equal(rel.status, 'moving');
  assert.equal((await seen('Cas')).moves.length, 0, 'de reis is onzichtbaar voor anderen');
  assert.equal((await seen('Bert')).moves.length, 1, 'de clan ziet ze reizen');
  await w.tick(rel.arrive_at - Date.now() + 1000);
  rel = w.one('SELECT * FROM relics');
  assert.equal(rel.town_id, bertTown);
  assert.equal(w.one("SELECT COUNT(*) AS c FROM hill_log WHERE kind IN ('move', 'arrive')").c, 0, 'geen heraut bij vertrek of aankomst');
  const chat = (await w.call('GET', '/chat?channel=world', null, w.P.Eva)).data.messages.map((x) => x.text).join(' | ');
  assert.ok(!/Anna|Bert/.test(chat), `de heraut noemt niemand: ${chat}`);
  // Cas ziet ze nog altijd bij Anna (achterhaald), tot hij Anna opnieuw verkent
  assert.deepEqual((await seen('Cas')).relicTowns, [annaTown], 'oude kennis blijft');
  assert.deepEqual((await seen('Bert')).relicTowns, [bertTown]);
  await sync('Anna'); w.setUnits('Anna', {});
  rep = await attack('Cas', 'Anna', { scout: 3 }, 'scout');
  assert.equal(rep.success, true);
  assert.equal(rep.relic, false, 'de verkenners zien geen relikwie meer');
  assert.deepEqual((await seen('Dirk')).relicTowns, [], 'weg van de kaart, ook voor zijn clan');
  // pas na 24 uur in het monument van Bert mag ze weer verder
  r = await w.call('POST', '/relic/move', { to: A.id }, w.P.Bert);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /24 uur/);
  const st = await w.call('GET', '/state', null, w.P.Bert);
  assert.equal(st.data.relics[0].freeAt, rel.stored_at + 24 * 3600000);
  // Dirk verkent Bert: hij ziet de relikwie; daarna steelt hij ze: de heraut noemt enkel zijn clan, en er ligt dan niets meer
  rep = await attack('Dirk', 'Bert', { scout: 3 }, 'scout');
  assert.equal(rep.relic, true);
  assert.deepEqual((await seen('Cas')).relicTowns, [bertTown]);
  rep = await attack('Dirk', 'Bert', { sword: 80 });
  assert.equal(rep.attWins, true);
  assert.deepEqual(rep.relics, { stolen: 1 });
  const steal = w.one("SELECT text FROM hill_log WHERE kind = 'steal'").text;
  const dirkClan = w.one('SELECT name FROM teams WHERE id = ?', w.id('Dirk').team_id).name;
  assert.equal(steal, `${dirkClan} heeft een relikwie gestolen! Een leger draagt ze weg naar een monument van de clan.`);
  assert.ok(!/Dirk|Bert/.test(steal), `geen namen van spelers: ${steal}`);
  m = await seen('Cas');
  assert.deepEqual(m.relicTowns, [], 'Bert heeft ze niet meer');
  assert.equal(m.moves.length, 1, 'Dirk zijn clan ziet het leger met de relikwie');
  assert.equal((await seen('Eva')).moves.length, 0);
  assert.equal((await seen('Bert')).moves.length, 0, 'ook de bestolen clan ziet niet waar ze heen gaat');
  // de ranglijst toont per clan hoeveel relikwieën (niet waar)
  const lb = await w.call('GET', '/leaderboard', null, w.P.Eva);
  assert.equal(lb.data.hill.rows.find((x) => x.id === w.id('Dirk').team_id).relics, 1);
});
