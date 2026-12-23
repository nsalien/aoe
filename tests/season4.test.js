// Seizoen 4 (vanaf 22/12/2026): twee vaste clans op een cirkel, en vaste relikwiepunten
// (24 uur onafgebroken in een stad van dezelfde clan). Via de echte routes met een eigen klok (Date.now).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { drawCiv, prevCivs } from '../functions/lib/civdraw.js';
import { HILL, TECHS, CIV_IDS, seasonRules } from '../public/shared/rules.js';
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
    run: async () => now(sql, args),
    now: () => now(sql, args),
  });
  const now = (sql, args) => {
    const r = raw.prepare(sql).run(...args);
    return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  };
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => list.map((st) => st.now()) }; // zoals D1: niets komt tussen de opdrachten van één batch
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
  assert.equal(w.rules.clans, 2);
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

test('elke speler krijgt automatisch een ander volk, wat de browser ook vraagt; wie wegvalt, geeft zijn volk en plaats vrij', async () => {
  const w = await world(); // iedereen vraagt 'greek'
  assert.equal(w.rules.drawCiv, true);
  const civs = () => w.all("SELECT json_extract(state, '$.civ') AS c FROM towns").map((t) => t.c);
  assert.deepEqual(civs().sort(), [...CIV_IDS].sort(), '8 spelers, 8 volkeren');
  const gone = w.one("SELECT t.x, t.y, p.team_id, json_extract(t.state, '$.civ') AS civ FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Cas'");
  assert.equal((await w.call('POST', '/admin/remove', { name: 'Cas' })).status, 200);
  assert.equal((await w.call('POST', '/register', { name: 'Ivo', password: 'geheim123' })).status, 200);
  assert.deepEqual(w.one("SELECT t.x, t.y, p.team_id, json_extract(t.state, '$.civ') AS civ FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Ivo'"), gone);
});

test('de loting: het volk van wie al speelt valt weg, de rest is toeval; na 8 volkeren begint een nieuwe ronde', () => {
  const rest = new Set();
  for (let i = 0; i < 400; i++) rest.add(drawCiv(['chinese', 'turks']));
  assert.deepEqual([...rest].sort(), CIV_IDS.filter((c) => c !== 'chinese' && c !== 'turks').sort());
  assert.equal(drawCiv(CIV_IDS.filter((c) => c !== 'greek')), 'greek');
  assert.ok(CIV_IDS.includes(drawCiv(CIV_IDS)));
  assert.equal(drawCiv([...CIV_IDS, ...CIV_IDS.slice(1)]), CIV_IDS[0]);
});

test('nooit het volk van vorig seizoen, in welke volgorde ze ook inschrijven (5 Yamato en 4 Grieken, zoals in december 2026)', () => {
  // twee spelers hebben al een ander volk; van de 9 anderen (en nieuwe spelers) schrijven er zich 6 in
  const had = { A1: 'greek', A2: 'greek', A3: 'greek', 'A 4': 'greek', B1: 'yamato', B2: 'yamato', B3: 'yamato', B4: 'yamato', B5: 'yamato', C1: 'persia', D1: 'egypt' };
  const prev = prevCivs(JSON.stringify(had));
  const got = new Set();
  for (let n = 0; n < 3000; n++) {
    const used = ['chinese', 'turks']; const here = ['A1', 'B1'];
    const pool = [...Object.keys(had).filter((k) => !here.includes(k)), 'Nieuw1', 'Nieuw2', 'Nieuw3', 'Nieuw4', 'Nieuw5', 'Nieuw6'].map((k) => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    if (n % 3 === 0) pool.sort((a, b) => (had[a] === 'yamato' ? 1 : 0) - (had[b] === 'yamato' ? 1 : 0)); // de moeilijkste groep het laatst
    if (n % 3 === 1) pool.sort((a, b) => (had[b] === 'yamato' ? 1 : 0) - (had[a] === 'yamato' ? 1 : 0)); // of eerst
    for (const name of pool.slice(0, 6)) {
      const c = drawCiv(used, prev, name, here);
      assert.notEqual(c, had[name], `${name}: ${used.join()}`);
      assert.ok(!used.includes(c));
      used.push(c); here.push(name);
    }
    got.add(used[2]);
  }
  assert.ok(got.size >= 4, `het blijft een loting: ${[...got]}`);
});

test('nieuw seizoen: het beheer onthoudt wie welk volk had, en een naam wordt herkend zonder hoofdletters, spaties of accenten', async () => {
  const names = ['Anna', 'Bert', 'Cas', 'Dirk', 'Eva', 'Fién', 'Jan Willem', 'Hanne'];
  const w = await world({}, names);
  const civs = () => Object.fromEntries(w.all("SELECT p.name, json_extract(t.state, '$.civ') AS civ FROM towns t JOIN players p ON p.id = t.player_id").map((r) => [r.name, r.civ]));
  let before = civs();
  for (let season = 0; season < 6; season++) {
    assert.equal((await w.call('POST', '/admin/reset', { teamSize: 4, seed: 11, fixedClans: true })).status, 200);
    const again = { Anna: 'ANNA', 'Fién': 'fien', 'Jan Willem': 'janwillem' };
    for (const n of [...names].sort(() => Math.random() - 0.5)) assert.equal((await w.call('POST', '/register', { name: again[n] || n, password: 'geheim123' })).status, 200);
    const now = civs();
    assert.equal(new Set(Object.values(now)).size, 8);
    for (const n of names) assert.notEqual(now[again[n] || n], before[n], n);
    // meteen opnieuw gestart (verkeerd ingesteld): dat was geen seizoen, de lijst blijft die van ervoor
    const list = w.one("SELECT v FROM config WHERE k = 'civs:prev'").v;
    await w.call('POST', '/admin/reset', { teamSize: 4, seed: 11, fixedClans: true });
    assert.equal(w.one("SELECT v FROM config WHERE k = 'civs:prev'").v, list);
    await w.call('POST', '/admin/reset', { teamSize: 4, seed: 11, fixedClans: true });
    for (const n of names) await w.call('POST', '/register', { name: n, password: 'geheim123' });
    w.sql('UPDATE world SET start_at = ?', clock - 30 * 24 * H);
    before = civs();
  }
});

test('allemaal tegelijk inschrijven: toch elk een ander volk, een eigen plaats en 4 tegen 4', async () => {
  const w = await world({}, []);
  const res = await Promise.all(NAMES.slice(0, 5).map((name) => w.call('POST', '/register', { name, password: 'geheim123' })));
  for (const r of res) assert.equal(r.status, 200, JSON.stringify(r.data));
  for (const name of NAMES.slice(5)) assert.equal((await w.call('POST', '/register', { name, password: 'geheim123' })).status, 200);
  assert.equal(w.all('SELECT DISTINCT x, y FROM towns').length, 8);
  assert.equal(w.all("SELECT DISTINCT json_extract(state, '$.civ') AS c FROM towns").length, 8);
  assert.deepEqual(w.all('SELECT COUNT(*) AS c FROM players GROUP BY team_id').map((t) => t.c), [4, 4]);
});

test('de cirkel rond: 4 van de ene clan naast elkaar, dan 4 van de andere; twee per clan wonen naast een vijand', async () => {
  const w = await world();
  const { size } = await getWorld(w.d1);
  const ring = w.all('SELECT t.x, t.y, p.team_id AS team FROM towns t JOIN players p ON p.id = t.player_id')
    .map((t) => ({ ...t, a: Math.atan2(t.y - size / 2, t.x - size / 2), r: Math.hypot(t.x - size / 2, t.y - size / 2) })).sort((p, q) => p.a - q.a);
  for (const t of ring) assert.ok(Math.abs(t.r - size * 0.31) < 4, `op de cirkel (${t.r.toFixed(1)})`);
  const border = ring.filter((t, i) => ring[(i + 1) % 8].team !== t.team || ring[(i + 7) % 8].team !== t.team);
  assert.equal(border.length, 4);
  for (const team of new Set(ring.map((t) => t.team))) assert.equal(border.filter((t) => t.team === team).length, 2);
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

test('wachttorens doen altijd mee: bouwen, torenkruisbogen en 4 torens in de heuvelstad, ook in een wereld die ze vroeger uitzette', async () => {
  // zo'n wereld bestond: tot 22/12/2026 kon het beheer ze uitzetten (opts.towers = false, hills.towers = 0)
  const w = await world({ towers: false }, ['Anna', 'Bert']);
  w.sql("UPDATE world SET opts = json_set(opts, '$.towers', json('false'))");
  let r = await w.call('POST', '/build', { type: 'tower', x: 4, y: 4 }, w.P.Anna);
  assert.ok(!/seizoen|geen wachttorens/.test(r.data.error || ''), JSON.stringify(r.data));
  r = await w.call('POST', '/research', { id: 'xbow' }, w.P.Anna);
  assert.ok(!/seizoen|geen wachttorens/.test(r.data.error || ''), JSON.stringify(r.data));
  const s = newTownState(0, 'greek');
  s.buildings.push({ id: 90, type: 'academy', x: 1, y: 1, level: 3 }, { id: 91, type: 'storage', x: 4, y: 1, level: 5 }, { id: 92, type: 'storage', x: 6, y: 1, level: 5 }, { id: 93, type: 'storage', x: 8, y: 1, level: 5 });
  s.res = { food: 1e6, wood: 1e6, stone: 1e6, gold: 1e6 };
  s.tech = { pitch: 1 };
  assert.match(checkResearch(s, 'ironbound'), new RegExp(`Onderzoek eerst ${TECHS.xbow.name}`));
  // de heuvelstad
  w.monument('Anna');
  await w.tick(60000);
  await w.tick(HILL.afterMonumentMs);
  const h = await activeHill(w.d1);
  assert.ok(h, 'verschijnt 24 uur na het eerste monument');
  assert.equal(hillTown({ ...h, towers: 0 }).buildings.filter((b) => b.type === 'tower').length, 4);
  const { buildBarHtml } = await import('../public/js/ui.js');
  assert.ok(buildBarHtml({ data: { world: { opts: { v: 4, towers: false } } } }, newTownState(0), null, '#c0392b').includes('data-type="tower"'));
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

test('nieuw seizoen: de punten van het vorige zijn weg; zonder de keuzes werkt alles zoals vroeger (clans naar keuze)', async () => {
  const w = await world({}, ['Anna', 'Bert']);
  w.sql('INSERT INTO relic_points (round, team_id, player_id, town, at) VALUES (1, 1, 1, ?, 1)', 'X');
  const r = await w.call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 });
  assert.equal(r.data.rules.clans, 0); assert.equal(r.data.rules.drawCiv, false);
  assert.equal((await w.call('POST', '/register', { name: 'Zoe', password: 'geheim123', civ: 'vikings' })).status, 200);
  assert.equal(w.one("SELECT json_extract(state, '$.civ') AS c FROM towns").c, 'vikings', 'dan kies je zelf');
  assert.equal(w.one('SELECT COUNT(*) AS c FROM relic_points').c, 0);
  assert.equal(HILL.relics, 4);
});
