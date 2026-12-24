// Clanuitdagingen (functions/lib/quest.js, docs/uitdagingen.md): zes rondes met elk één buff. Via de echte routes met een eigen klok.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { cronTick } from '../functions/lib/crontick.js';
import { wrapDb } from '../functions/lib/http.js';
import { BUFFS, QUEST, RES, MARKET, LOYALTY, questNeed, questGuards, unitValue, shipMax, nextWeekly, nextDayAt, UNITS } from '../public/shared/rules.js';
import { newTownState, rates, buildTime, boatTime, protectAmount, doTrain } from '../public/shared/sim.js';
import { chasePlan, resolveBattle, countUnits } from '../public/shared/battle.js';
import { createBattle, stepTo, battleOutcome, sideValue, FB } from '../public/shared/fieldbattle.js';
import { generateTerrain, borderRoute, clanSide, isBuildable } from '../public/shared/worldgen.js';

async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const run = (sql, args) => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; };
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a), first: async () => { asked++; return raw.prepare(sql).get(...args) ?? null; }, all: async () => { asked++; return { results: raw.prepare(sql).all(...args) }; },
    run: async () => { asked++; return run(sql, args); }, now: () => run(sql, args),
  });
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => { asked++; return list.map((st) => st.now()); } };
}
let asked = 0; // databasevragen

const base = Date.now; // de vaste klok van tests/clock.js: vrijdag 9 uur
let clock = base(); let peak = 0;
Date.now = () => clock;
test.after(() => { Date.now = base; assert.ok(peak < 45, `hooguit ${peak} databasevragen per beurt`); if (process.env.PEAK) console.log('meeste vragen in één beurt:', peak); });
const H = 3600000;
const NAMES = ['Anna', 'Bert', 'Cas', 'Dirk', 'Eva', 'Fien', 'Gust', 'Hanne'];

async function world({ quests = true, units = { sword: 40, archer: 30 } } = {}) {
  clock = base();
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, b, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k', ...(cookie ? { cookie } : {}) };
    const q0 = asked;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: b && JSON.stringify(b) }), env });
    if (!path.startsWith('/admin')) { peak = Math.max(peak, asked - q0); assert.ok(asked - q0 <= 50, `${asked - q0} vragen in ${method} ${path}`); }
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 0, teamSize: 4, seed: 11, bots: 0, fixedClans: true })).status, 200);
  const P = {};
  for (const n of NAMES) P[n] = (await call('POST', '/register', { name: n, password: 'geheim123' })).cookie;
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const all = (q, ...v) => db.raw.prepare(q).all(...v);
  sql('UPDATE world SET start_at = ?', clock - 5 * 24 * H);
  const state = (n) => JSON.parse(one('SELECT t.state FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n).state);
  const edit = (n, fn) => { const s = state(n); fn(s); sql('UPDATE towns SET state = ? WHERE player_id = (SELECT id FROM players WHERE name = ?)', JSON.stringify(s), n); };
  // iedereen in het IJzertijdperk, met een markt, plaats en een leger; geen barbaren
  for (const n of NAMES) {
    edit(n, (s) => {
      s.buildings.find((b) => b.type === 'tc').level = 3;
      let id = 900;
      for (const [type, level] of [['market', 2], ['storage', 5], ['storage', 5], ['stable', 1], ['barracks', 3]]) s.buildings.push({ id: id++, type, x: 0, y: 0, level, rp: 1 });
      s.villagers = { food: 18, wood: 18, stone: 12, gold: 12, idle: 0, fish: 0 };
      s.res = { food: 30000, wood: 30000, stone: 30000, gold: 30000 };
      s.units = { ...units };
    });
  }
  const pl = (n) => one('SELECT id, team_id, name FROM players WHERE name = ?', n);
  const clan = (t) => NAMES.filter((n) => pl(n).team_id === t);
  const [T1, T2] = all('SELECT id FROM teams ORDER BY id').map((t) => t.id);
  // de cron-worker, een paar keer op dit moment (hij verwerkt hooguit 3 legers per keer)
  // (de steden springen mee zonder dat er iets gebeurt: geen overvallen, geen opbrengst)
  // (en een beurt of verzoek doet nooit meer dan de 50 databasevragen van het gratis plan)
  const cron = async (n = 6) => { for (let i = 0; i < n; i++) { sql("UPDATE towns SET state = json_set(json_remove(state, '$.terr.camp.raid', '$.terr.camp.next'), '$.t', ?)", clock); const d = wrapDb(db); await cronTick(d, clock); peak = Math.max(peak, d.ctx.count); assert.ok(d.ctx.count <= 50, `${d.ctx.count} vragen in één beurt`); } };
  const go = async (t, n) => { clock = t; await cron(n); };
  const quest = (n) => { const q = one('SELECT * FROM quests WHERE n = ?', n); if (q) q.data = JSON.parse(q.data); return q; };
  if (quests) assert.equal((await call('POST', '/admin/quests', { on: true })).status, 200);
  return { db, call, P, sql, one, all, state, edit, pl, A: clan(T1), B: clan(T2), T1, T2, cron, go, quest };
}
const march = (w, n, body) => w.call('POST', '/march', body, w.P[n]);
const local = (t) => new Date(t).toLocaleString('nl-BE', { timeZone: 'Europe/Brussels', weekday: 'long', hour: '2-digit', minute: '2-digit' });

test('zes rondes met zes verschillende buffs; elke soort uitdaging komt twee keer', () => {
  assert.equal(QUEST.rounds.length, 6);
  assert.deepEqual(QUEST.rounds.map((r) => r.buff).sort(), Object.keys(BUFFS).sort());
  for (const k of Object.keys(QUEST.kinds)) assert.equal(QUEST.rounds.filter((r) => r.kind === k).length, 2);
});

test('klok: dinsdag 18 u, donderdag 20 u en zaterdag 10 u Belgische tijd, ook over de zomertijd heen', () => {
  for (const t of [Date.UTC(2027, 0, 8), Date.UTC(2027, 2, 24), Date.UTC(2027, 9, 27)]) {
    assert.equal(local(nextWeekly(t, 2, 18 * H)), 'dinsdag 18:00');
    assert.equal(local(nextWeekly(t, 4, 20 * H)), 'donderdag 20:00');
    assert.equal(local(nextWeekly(t, 6, 10 * H)), 'zaterdag 10:00');
    assert.equal(local(nextDayAt(nextWeekly(t, 2, 18 * H), 21.5 * H)), 'woensdag 21:30');
    assert.ok(nextWeekly(t, 2, 18 * H) >= t && nextWeekly(t, 2, 18 * H) < t + 8 * 24 * H);
  }
});

test('buffs: elk effect klopt, en Geheime kelders staat stil zolang je vazal bent', () => {
  const s = newTownState(0, 'greek');
  s.villagers.food = 10; s.res = { food: 1e5, wood: 1e5, stone: 1e5, gold: 1e5 };
  s.buildings.push({ id: 50, type: 'storage', x: 0, y: 0, level: 3 }, { id: 51, type: 'barracks', x: 0, y: 0, level: 1 }, { id: 52, type: 'house', x: 0, y: 0, level: 5 });
  const b = { ...structuredClone(s), buffs: Object.fromEntries(Object.keys(BUFFS).map((k) => [k, 1])) };
  assert.ok(Math.abs(rates(b).food / rates(s).food - 1.1) < 1e-9);
  assert.equal(protectAmount(b), 2 * protectAmount(s));
  assert.equal(protectAmount({ ...b, vas: { lord: 1, until: 0 } }), protectAmount(s), 'vazal: de gewone bescherming');
  assert.ok(Math.abs(buildTime(b, 'tc', 3) / buildTime(s, 'tc', 3) - 0.9) < 1e-6);
  assert.ok(Math.abs(boatTime(b) / boatTime(s) - 0.9) < 1e-6, 'ook een bootje');
  assert.equal(shipMax(3, null, b.buffs), 3600);
  doTrain(s, 'spear', 2, 0, 1); doTrain(b, 'spear', 2, 0, 1); doTrain(s, 'villager', 1, 0, 1); doTrain(b, 'villager', 1, 0, 1);
  assert.equal(b.queues.barracks[0].dur, Math.round(s.queues.barracks[0].dur * 0.9));
  assert.equal(b.queues.tc[0].dur, s.queues.tc[0].dur, 'dorpelingen horen niet bij het leger');
  assert.ok(LOYALTY.max);
});

test('omvang: groeit mee met het spel; het bouwwerk vraagt nooit meer dan 4 ritten per speler', () => {
  assert.ok(questNeed(700, 1000, 4) < questNeed(1130, 2000, 4) && questNeed(1130, 2000, 4) < questNeed(2500, 5000, 4));
  for (const [prod, ship] of [[700, 1000], [1130, 1000], [1800, 4000], [2700, 7000], [9000, 3000]]) {
    assert.ok(questNeed(prod, ship, 4) * RES.length <= ship * QUEST.site.trips * 4 + 400, `${prod}/${ship}`);
  }
  // de wachters: 2 gemiddelde legers waard, dus één zo'n leger verliest en drie na elkaar winnen; minstens 40 soldaten
  const army = { spear: 20, sword: 25, archer: 25, knight: 8 };
  let g = questGuards(unitValue(army) * 2, 3); let waves = 0;
  assert.ok(Math.abs(unitValue(g) / unitValue(army) - 2) < 0.1);
  while (countUnits(g) && waves < 9) { g = resolveBattle({ attUnits: army, groups: [{ key: 'g', units: g }] }).groupsLeft[0].units; waves++; }
  assert.ok(waves >= 2 && waves <= 4, `${waves} legers nodig`);
  for (const a of [1, 3, 5]) assert.ok(Math.abs(countUnits(questGuards(100, a)) - QUEST.convoy.min) <= 2);
  for (const a of [1, 2, 3, 4, 5]) assert.ok(Object.keys(questGuards(9000, a)).every((k) => UNITS[k].age <= a), `tijdperk ${a}`);
});

test('chasePlan: je komt tegelijk met de stoet aan op dat punt, of je krijgt null', () => {
  const m = { fx: 10, fy: 10, tx: 40, ty: 10, dep: 0, arr: 10 * H };
  for (const [home, speed, now] of [[{ x: 25, y: 25 }, 9, 0], [{ x: 12, y: 14 }, 5, 2 * H], [{ x: 40, y: 12 }, 8, H]]) {
    const p = chasePlan(m, home, speed, now);
    const at = { x: 10 + (30 * p.at) / (10 * H), y: 10 };
    assert.ok(Math.hypot(p.x - at.x, p.y - at.y) < 0.01);
    assert.ok(Math.abs(now + (Math.hypot(p.x - home.x, p.y - home.y) / speed) * H - p.at) < 15000, 'net zolang onderweg');
  }
  assert.equal(chasePlan(m, { x: 0, y: 50 }, 2, 5 * H), null, 'te traag');
});

test('de karavaan rijdt over de grens: even ver van beide clans, van land naar land', () => {
  for (const seed of [1, 11, 77, 4242]) {
    const terrain = generateTerrain(seed, 56);
    for (const n of [3, 6]) {
      const { from, to } = borderRoute(seed, terrain, n, true);
      for (const p of [from, to]) assert.ok(isBuildable(terrain.tiles[p.y * 56 + p.x]), `land (${seed})`);
      assert.ok(Math.hypot(from.x - to.x, from.y - to.y) > 20);
      // iets naar links en naar rechts van de lijn ligt telkens een andere clan
      const L = Math.hypot(to.x - from.x, to.y - from.y); const nx = -(to.y - from.y) / L; const ny = (to.x - from.x) / L;
      for (const f of [0.1, 0.5, 0.9]) {
        const x = from.x + (to.x - from.x) * f; const y = from.y + (to.y - from.y) * f;
        assert.notEqual(clanSide(seed, 56, x + nx * 2.5, y + ny * 2.5), clanSide(seed, 56, x - nx * 2.5, y - ny * 2.5));
      }
    }
  }
});

test('uit = er gebeurt niets; aanzetten plant zes rondes in de juiste volgorde; uitzetten wist ze', async () => {
  const w = await world({ quests: false });
  assert.equal((await w.call('GET', '/state?v=1', null, w.P.Anna)).data.quests, null);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM quests').c, 0);
  await w.call('POST', '/admin/quests', { on: true });
  const rows = w.all('SELECT * FROM quests ORDER BY n');
  assert.deepEqual(rows.map((r) => local(r.start_at)), ['dinsdag 18:00', 'donderdag 20:00', 'zaterdag 10:00', 'dinsdag 18:00', 'donderdag 20:00', 'zaterdag 10:00']);
  assert.ok(rows.every((r, i) => !i || r.start_at > rows[i - 1].start_at));
  assert.ok(rows[5].start_at - rows[0].start_at < 12 * 24 * H, 'in twee weken gespeeld');
  const st = (await w.call('GET', '/state?v=1', null, w.P.Anna)).data.quests;
  assert.equal(st.rounds.length, 6);
  assert.deepEqual(st.cur, [], 'nog niets aangekondigd');
  await w.call('POST', '/admin/quests', { on: false });
  assert.equal(w.one('SELECT COUNT(*) AS c FROM quests').c, 0);
  assert.equal(w.one('SELECT quests FROM world').quests, 0);
});

test('bouwwerk: leveren, één karavaan tegelijk, de eerste clan wint de buff, de andere krijgt de helft terug', async () => {
  const w = await world();
  const q0 = w.quest(1);
  await w.go(q0.announce_at + 1000);
  let q = w.quest(1);
  assert.equal(q.status, 'open');
  assert.ok(q.data.need >= 1000);
  const T = w.one('SELECT x, y FROM towns LIMIT 1');
  assert.ok(Math.hypot(q.x - 28, q.y - 28) < 8 && T, 'in het midden');
  const load = (n) => ({ kind: 'trade', targetKind: 'quest', targetId: q.id, res: Object.fromEntries(RES.map((r) => [r, n])) });
  assert.match((await march(w, w.A[0], load(100))).data.error, /begint pas/);
  await w.go(q.start_at + 1000);
  q = w.quest(1);
  assert.equal(q.status, 'active');
  assert.equal(local(q.end_at), 'woensdag 21:30');
  // te veel voor de markt, en een tweede karavaan terwijl de eerste nog onderweg is
  assert.match((await march(w, w.A[0], load(600))).data.error, /maximaal 2000/);
  const before = w.state(w.A[0]).res.food;
  assert.equal((await march(w, w.A[0], load(500))).status, 200);
  assert.match((await march(w, w.A[0], load(500))).data.error, /al een karavaan/);
  assert.ok(Math.abs(before - w.state(w.A[0]).res.food - 500) < 60, 'de geweigerde karavaan kostte niets');
  assert.equal((await march(w, w.B[0], load(400))).status, 200);
  await w.go(clock + 3 * H);
  q = w.quest(1);
  assert.equal(q.data.got[w.T1].food, 500);
  assert.equal(q.data.got[w.T2].food, 400);
  // de rest in één keer (de markt van clan A even veel groter)
  for (const n of w.A) w.edit(n, (s) => { s.buildings.find((b) => b.type === 'market').level = 100; });
  const left = q.data.need - 500;
  assert.match((await march(w, w.A[1], load(left + 1))).data.error, /meer dan je clan/);
  assert.equal((await march(w, w.A[1], load(left))).status, 200);
  assert.equal((await march(w, w.A[2], load(left))).status, 200, 'een clanlid stuurt intussen ook');
  assert.equal((await march(w, w.B[1], load(300))).status, 200);
  await w.go(clock + 2 * H);
  q = w.quest(1);
  assert.equal(q.status, 'done');
  assert.equal(q.winner_team, w.T1);
  assert.equal(q.give, 0);
  for (const n of w.A) assert.deepEqual(w.state(n).buffs, { ship: 1 }, n);
  for (const n of w.B) assert.equal(w.state(n).buffs, undefined, n);
  // de verliezer: de helft terug; wat niet meer nodig was, komt helemaal terug
  const back = w.all("SELECT player_id, res FROM marches WHERE status = 'back'").map((m) => [m.player_id, JSON.parse(m.res).food || 0]);
  assert.ok(back.some(([p, f]) => p === w.pl(w.B[0]).id && f === 200), JSON.stringify(back));
  assert.ok(back.some(([p, f]) => p === w.pl(w.A[2]).id && f === left) || back.some(([p, f]) => p === w.pl(w.A[1]).id && f === left), 'de overbodige karavaan keert vol terug');
  // de buff werkt meteen: 20% meer per karavaan
  const st = (await w.call('GET', '/state?v=1', null, w.P[w.A[0]])).data;
  assert.deepEqual(st.town.state.buffs, { ship: 1 });
  assert.equal(st.quests.rounds[0].winner.id, w.T1);
});

test('bouwwerk: tijd om = wie het meest leverde wint; niemand = de buff verdwijnt', async () => {
  const w = await world();
  await w.go(w.quest(1).announce_at + 1000); await w.go(w.quest(1).start_at + 1000);
  const q = w.quest(1);
  assert.equal((await march(w, w.B[2], { kind: 'trade', targetKind: 'quest', targetId: q.id, res: { wood: 150 } })).status, 200);
  await w.go(clock + 4 * H); await w.go(q.end_at - 60000);
  assert.equal(w.quest(1).status, 'active');
  await w.go(q.end_at + 1000);
  assert.equal(w.quest(1).winner_team, w.T2);
  // ronde 4 is weer een bouwwerk: niemand stuurt iets
  w.sql("UPDATE quests SET status = 'done' WHERE n IN (2, 3)");
  const r4 = w.quest(4);
  await w.go(r4.announce_at + 1000); await w.go(r4.start_at + 1000); await w.go(w.quest(4).end_at + 1000);
  assert.equal(w.quest(4).status, 'done');
  assert.equal(w.quest(4).winner_team, null);
  assert.ok(w.all('SELECT state FROM towns').every((t) => !(JSON.parse(t.state).buffs || {}).harvest));
  assert.match(w.one("SELECT text FROM messages WHERE name = 'Heraut' AND text LIKE '%verdwijnt%' ORDER BY id DESC LIMIT 1").text, /zonder winnaar.*Rijke oogst.*verdwijnt/);
});

test('karavaan overvallen: zonder escorte gaat de lading mee, een sterke escorte slaat de overval af, en niet tijdens de avondklok', async () => {
  const w = await world();
  await w.go(w.quest(1).announce_at + 1000); await w.go(w.quest(1).start_at + 1000);
  const q = w.quest(1);
  const send = (n, units = {}) => march(w, n, { kind: 'trade', targetKind: 'quest', targetId: q.id, res: { food: 300, gold: 200 }, units });
  assert.equal((await send(w.A[0])).status, 200);
  assert.equal((await send(w.A[1], { sword: 40 })).status, 200);
  const seen = (await w.call('GET', '/state?v=1', null, w.P[w.B[0]])).data.quests.cur[0].caravans;
  assert.equal(seen.length, 2, 'de vijand ziet de karavanen rijden');
  assert.ok(seen.every((c) => !c.units && !c.res), 'maar niet wat ze meehebben');
  const ids = Object.fromEntries(w.all("SELECT id, player_id FROM marches WHERE kind = 'trade'").map((m) => [m.player_id, m.id]));
  const ambush = (n, target, units) => w.call('POST', '/quest/ambush', { march: ids[w.pl(target).id], units }, w.P[n]);
  assert.match((await ambush(w.A[2], w.A[0], { sword: 5 })).data.error, /eigen clan/);
  // wie dicht genoeg woont, haalt ze in; probeer iedereen van clan B (te ver = nette foutmelding)
  let hit = 0;
  for (const [target, units] of [[w.A[0], { archer: 10 }], [w.A[1], { archer: 10 }]]) {
    for (const n of w.B) { const r = await ambush(n, target, units); if (r.status === 200) { hit++; break; } assert.match(r.data.error, /Te laat/); }
  }
  assert.ok(hit >= 1, 'minstens één karavaan is in te halen');
  await w.go(clock + 3 * H);
  const got = w.quest(1).data.got[w.T1] || {};
  const rep = w.all("SELECT title, data FROM reports WHERE kind = 'attack'").map((r) => ({ title: r.title, ...JSON.parse(r.data) })).filter((r) => r.q === 'ambush');
  assert.equal(rep.length, hit);
  for (const r of rep) {
    const escorted = countUnits(r.defUnits) > 0;
    assert.equal(r.attWins, !escorted, r.title);
    if (!escorted) assert.deepEqual(r.loot, { food: 300, gold: 200 });
  }
  assert.equal(got.food || 0, 600 - 300 * rep.filter((r) => r.attWins).length, 'enkel wat aankwam, telt');
  // avondklok: dinsdag na 21.30 u
  clock = q.start_at + 4 * H;
  assert.equal((await send(w.A[2])).status, 200, 'een karavaan sturen mag altijd');
  ids[w.pl(w.A[2]).id] = w.one("SELECT id FROM marches WHERE kind = 'trade' AND status = 'out' AND player_id = ?", w.pl(w.A[2]).id).id;
  assert.match((await ambush(w.B[3], w.A[2], { archer: 5 })).data.error, /avondklok/);
});

test('slag om de vallei: legers verzamelen, bevelhebber, echte verliezen verdeeld over de clan, de winnaar krijgt de buff', async () => {
  const w = await world();
  w.sql("UPDATE quests SET status = 'done' WHERE n = 1");
  await w.go(w.quest(2).announce_at + 1000);
  const q = w.quest(2);
  assert.equal(q.status, 'open');
  const send = (n, units) => march(w, n, { kind: 'support', targetKind: 'quest', targetId: q.id, units });
  for (const n of w.A) assert.equal((await send(n, { sword: 40, archer: 30 })).status, 200);
  for (const n of w.B.slice(0, 3)) assert.equal((await send(n, { sword: 20 })).status, 200);
  assert.equal((await w.call('POST', '/quest/commander', { id: q.id, player: w.pl(w.A[1]).id }, w.P[w.A[0]])).status, 200);
  assert.match((await w.call('POST', '/quest/commander', { id: q.id, player: w.pl(w.B[1]).id }, w.P[w.A[0]])).data.error, /eigen clan/);
  await w.go(clock + 6 * H);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM quest_troops').c, 7);
  // de bevolking blijft tellen, en de vijand ziet enkel hoeveel, niet wat
  const st = (await w.call('GET', '/state?v=1', null, w.P[w.B[0]])).data;
  assert.ok(st.awayPop >= 20);
  const c = st.quests.cur[0];
  assert.equal(c.armies[w.T1], 280);
  assert.ok(c.troops.every((t) => w.B.includes(t.player)), 'enkel de troepen van de eigen clan in detail');
  assert.equal(c.cmd, null);
  // een deel terughalen kan nog
  assert.equal((await w.call('POST', '/quest/recall', { units: { sword: 5 } }, w.P[w.B[0]])).status, 200);
  assert.equal(JSON.parse(w.one('SELECT units FROM quest_troops WHERE player_id = ?', w.pl(w.B[0]).id).units).sword, 15);
  // te laat vertrekken
  clock = q.start_at - 60000;
  assert.match((await send(w.B[3], { sword: 10 })).data.error, /Te laat/);
  await w.go(q.start_at + 1000, 1);
  assert.equal(w.quest(2).status, 'active');
  const b = w.one("SELECT * FROM battles WHERE target_kind = 'valley'");
  const cmds = [b.att_player, b.def_player];
  assert.ok(cmds.includes(w.pl(w.A[1]).id), 'de aangeduide bevelhebber');
  assert.ok(w.B.some((n) => cmds.includes(w.pl(n).id)), 'bij de andere clan: wie troepen stuurde');
  assert.match((await w.call('POST', '/quest/recall', {}, w.P[w.B[1]])).data.error, /kunnen niet meer weg/);
  // de bevelhebber opent de slag; een clanlid kijkt mee en kan geen bevelen geven; een kijker ziet de kant van zijn clan
  const v = await w.call('GET', `/battle?id=${b.id}`, null, w.P[w.A[1]]);
  assert.equal(v.data.battle.status, 'live');
  assert.equal(v.data.battle.watch, undefined);
  const live = v.data.battle.state;
  assert.equal(live.units.filter((u) => u.s === (cmds[0] === w.pl(w.A[1]).id ? 0 : 1)).reduce((a, u) => a + u.n, 0), 280);
  const k = await w.call('GET', `/battle?id=${b.id}`, null, w.P[w.A[0]]);
  assert.equal(k.status, 200); assert.equal(k.data.battle.watch, true);
  assert.equal(k.data.battle.role, v.data.battle.role);
  assert.equal((await w.call('POST', '/battle/order', { id: b.id, ready: true }, w.P[w.A[0]])).status, 403);
  const mine = (await w.call('GET', '/state?v=1', null, w.P[w.A[0]])).data.battles.find((x) => x.kind === 'valley');
  assert.equal(mine.watch, true);
  // niemand kijkt nog: de rest wordt automatisch uitgerekend
  await w.go(clock + 5 * 60000); await w.go(clock + 60000);
  const done = w.quest(2);
  assert.equal(done.status, 'done');
  assert.equal(done.winner_team, w.T1, '280 tegen 55');
  for (const n of w.A) assert.deepEqual(w.state(n).buffs, { cellar: 1 });
  assert.equal(w.one('SELECT COUNT(*) AS c FROM quest_troops').c, 0);
  const reps = w.all("SELECT player_id, data FROM reports WHERE title LIKE 'De Slag om de Vallei%'").map((r) => ({ pid: r.player_id, ...JSON.parse(r.data) }));
  assert.equal(reps.length, 7);
  for (const side of [w.A, w.B.slice(0, 3)]) {
    const rs = reps.filter((r) => side.some((n) => w.pl(n).id === r.pid));
    const sum = {}; for (const r of rs) for (const [u, x] of Object.entries(r.mine.lost)) sum[u] = (sum[u] || 0) + x;
    assert.deepEqual(sum, rs[0].lost, 'de verliezen van de spelers tellen op tot die van de clan');
    for (const r of rs) {
      const home = w.one("SELECT units FROM marches WHERE player_id = ? AND target_kind = 'quest' AND status = 'back' ORDER BY id DESC LIMIT 1", r.pid);
      const alive = countUnits(r.mine.units) - countUnits(r.mine.lost);
      if (alive) assert.equal(countUnits(JSON.parse(home.units)), alive, 'wie overleefde, gaat naar huis');
    }
  }
});

test('slag om de vallei: één clan op het veld wint zonder slag, niemand = geen buff', async () => {
  const w = await world();
  w.sql("UPDATE quests SET status = 'done' WHERE n IN (1, 3, 4)");
  await w.go(w.quest(2).announce_at + 1000);
  const q = w.quest(2);
  assert.equal((await march(w, w.B[0], { kind: 'support', targetKind: 'quest', targetId: q.id, units: { archer: 3 } })).status, 200);
  await w.go(clock + 5 * H); await w.go(q.start_at + 1000);
  assert.equal(w.quest(2).winner_team, w.T2);
  assert.equal(w.one("SELECT COUNT(*) AS c FROM battles WHERE target_kind = 'valley'").c, 0);
  assert.equal(countUnits(JSON.parse(w.one("SELECT units FROM marches WHERE player_id = ? AND status = 'back'", w.pl(w.B[0]).id).units)), 3, 'zijn troepen gaan heel naar huis');
  await w.go(w.quest(5).announce_at + 1000); await w.go(w.quest(5).start_at + 1000);
  assert.equal(w.quest(5).status, 'done'); assert.equal(w.quest(5).winner_team, null);
});

test('slag om de vallei: na 10 minuten wint het leger dat het meest waard is, van welke kant het ook komt', () => {
  for (const [att, def, win] of [[{ sword: 30 }, { sword: 20 }, 0], [{ sword: 20 }, { sword: 30 }, 1]]) {
    const st = createBattle({ kind: 'field', even: true, att, defGroups: [{ key: 'all', units: def }], campSeed: 60001, dir: { x: 1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
    // niemand valt aan: enkel de tijd telt
    for (const u of st.units) u.cd = 1e9;
    st.phase = 'battle'; st.ph1 = 0;
    assert.ok(sideValue(st, win) > sideValue(st, 1 - win));
    stepTo(st, FB.maxMs + 5000, 1e9);
    assert.equal(battleOutcome(st).attWins, win === 0);
  }
});

test('karavaan: wachters komen niet terug, de laatste klap wint, de lading wordt verdeeld, en ze rijdt zondag terug', async () => {
  const w = await world({ units: { sword: 80, archer: 60, knight: 20 } });
  w.sql("UPDATE quests SET status = 'done' WHERE n IN (1, 2)");
  await w.go(w.quest(3).announce_at + 1000);
  let q = w.quest(3);
  const g0 = countUnits(q.data.units);
  assert.ok(g0 >= 40);
  const hit = (n, units) => march(w, n, { kind: 'attack', targetKind: 'quest', targetId: q.id, units });
  assert.match((await hit(w.A[0], { sword: 10 })).data.error, /begint pas/);
  await w.go(q.start_at + 1000);
  assert.equal(local(w.quest(3).data.dep), 'zaterdag 10:00');
  // één leger wint niet alleen
  let first = null;
  for (const n of [...w.A, ...w.B]) { const r = await hit(n, { sword: 80, archer: 60, knight: 20 }); if (r.status === 200) { first = n; break; } assert.match(r.data.error, /Te laat/); }
  assert.ok(first);
  w.sql('UPDATE players SET last_seen = 0');
  await w.go(w.one("SELECT arrive_at FROM marches WHERE kind = 'attack'").arrive_at + 1000);
  q = w.quest(3);
  const g1 = countUnits(q.data.units);
  assert.ok(g1 < g0 && g1 > 0, `${g0} → ${g1}`);
  assert.equal(q.status, 'active');
  // aan de overkant: ontsnapt, en zondag om 10 uur terug
  await w.go(q.end_at + 1000);
  q = w.quest(3);
  assert.equal(q.data.leg, 2);
  assert.equal(local(q.data.dep), 'zondag 10:00'); assert.equal(local(q.data.arr), 'zondag 21:30');
  assert.equal(countUnits(q.data.units), g1, 'zonder de gesneuvelde wachters');
  // de andere clan geeft de laatste klap
  const other = w.A.includes(first) ? w.B : w.A;
  await w.go(q.data.dep + 1000);
  for (const n of other) w.edit(n, (s) => { s.units = { knight: 400 }; });
  let last = null;
  for (const n of other) { const r = await hit(n, { knight: 400 }); if (r.status === 200) { last = n; break; } }
  assert.ok(last);
  w.sql('UPDATE players SET last_seen = 0');
  await w.go(w.one("SELECT arrive_at FROM marches WHERE kind = 'attack' AND status = 'out'").arrive_at + 1000);
  q = w.quest(3);
  assert.equal(q.status, 'done');
  assert.equal(q.winner_team, w.pl(last).team_id);
  assert.deepEqual(w.state(last).buffs, { roads: 1 });
  // de lading gaat volledig weg, naar wie wachters versloeg
  const shares = w.all("SELECT player_id, res FROM marches WHERE status = 'back' AND res != '{}'").map((m) => [m.player_id, JSON.parse(m.res)]);
  assert.deepEqual(new Set(shares.map(([p]) => p)), new Set([w.pl(first).id, w.pl(last).id]));
  for (const r of RES) assert.equal(shares.reduce((a, [, x]) => a + (x[r] || 0), 0), q.data.res[r], r);
  assert.ok(MARKET.merchantSpeed);
});

test('karavaan: niemand valt aan = na zondag is ze weg en de buff ook; daarna zijn alle rondes gespeeld', async () => {
  const w = await world();
  w.sql("UPDATE quests SET status = 'done' WHERE n < 6");
  await w.go(w.quest(6).announce_at + 1000); await w.go(w.quest(6).start_at + 1000);
  await w.go(w.quest(6).end_at + 1000); await w.go(w.quest(6).end_at + 1000);
  assert.equal(w.quest(6).status, 'done'); assert.equal(w.quest(6).winner_team, null);
  assert.equal(w.one('SELECT quests FROM world').quests, 2);
  const st = (await w.call('GET', '/state?v=1', null, w.P.Anna)).data.quests;
  assert.equal(st.on, 2); assert.equal(st.rounds.length, 6); assert.equal(st.cur.length, 0, 'het buffbord blijft staan');
});

test('karavaan live: geen plein te veroveren; wie de laatste wachters verslaat of verjaagt, heeft de karavaan', async () => {
  const w = await world({ units: { knight: 300 } });
  w.sql("UPDATE quests SET status = 'done' WHERE n IN (1, 2)");
  await w.go(w.quest(3).announce_at + 1000); await w.go(w.quest(3).start_at + 1000);
  w.sql("UPDATE quests SET data = json_set(data, '$.units', json('{\"spear\":30,\"archer\":20}')) WHERE n = 3");
  const q = w.quest(3); let n = null;
  for (const x of NAMES) if ((await march(w, x, { kind: 'attack', targetKind: 'quest', targetId: q.id, units: { knight: 300 } })).status === 200) { n = x; break; }
  const m = w.one("SELECT id, arrive_at FROM marches WHERE kind = 'attack'");
  clock = m.arrive_at + 500; w.sql('UPDATE players SET last_seen = ? WHERE name = ?', clock, n); await w.cron(2);
  const b = w.one("SELECT * FROM battles WHERE target_kind = 'convoy'");
  assert.equal(b.status, 'choose', 'de aanvaller is online en mag kiezen');
  assert.equal((await w.call('POST', '/battle/mode', { id: b.id, mode: 'manual' }, w.P[n])).status, 200);
  const st = (await w.call('GET', `/battle?id=${b.id}`, null, w.P[n])).data.battle.state;
  assert.equal(st.even, 2);
  await w.call('POST', '/battle/mode', { id: b.id, mode: 'auto' }, w.P[n]); // de computer leidt je leger
  let r = null;
  for (let i = 0; i < 1500 && !r; i++) { clock += 900; const v = (await w.call('GET', `/battle?id=${b.id}&have=${st.t0}`, null, w.P[n])).data.battle; assert.ok(!v.state || !v.state.cap); if (v.status === 'done') r = v.result; }
  assert.equal(r.attWins, true);
  const done = w.quest(3);
  assert.equal(done.status, 'done'); assert.equal(done.winner_team, w.pl(n).team_id); assert.deepEqual(done.data.units, {});
});

test('wie later bij een clan komt, krijgt haar buffs; wie van clan wisselt, verliest de oude', async () => {
  const w = await world();
  w.sql("UPDATE world SET opts = '{\"v\":4}', team_size = 6"); // clans naar keuze
  w.sql("UPDATE quests SET status = 'done', winner_team = ?, winner_name = 'x', give = 1 WHERE n = 1", w.T1);
  await w.cron(2);
  for (const n of w.A) assert.deepEqual(w.state(n).buffs, { ship: 1 });
  w.sql('UPDATE players SET clan_at = 0');
  assert.equal((await w.call('POST', '/clan/leave', {}, w.P[w.A[0]])).status, 200);
  assert.equal(w.state(w.A[0]).buffs, undefined, 'een eigen clan begint zonder buffs');
  for (let i = 0; i < 6; i++) await w.call('POST', '/register', { name: `Nieuw${i}`, password: 'geheim123', civ: 'greek' });
  const late = w.all("SELECT p.team_id, json_extract(t.state, '$.buffs.ship') AS b FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name LIKE 'Nieuw%'");
  assert.ok(late.some((r) => r.team_id === w.T1), 'iemand kwam bij de clan met de buff');
  for (const r of late) assert.equal(!!r.b, r.team_id === w.T1);
});

test('beheer: de volgende ronde versneld starten, en uitzetten tijdens een ronde geeft alles terug', async () => {
  const w = await world();
  const r = await w.call('POST', '/admin/quests', { next: 0 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await w.cron(2);
  const q = w.quest(1);
  assert.equal(q.status, 'active');
  assert.equal((await march(w, w.A[0], { kind: 'trade', targetKind: 'quest', targetId: q.id, res: { food: 400 } })).status, 200);
  await w.go(clock + 3 * H);
  assert.equal(w.quest(1).data.got[w.T1].food, 400);
  await w.call('POST', '/admin/quests', { on: false });
  assert.equal(w.quest(1), undefined);
  const back = w.one("SELECT res FROM marches WHERE player_id = ? AND status = 'back'", w.pl(w.A[0]).id);
  assert.equal(JSON.parse(back.res).food, 400, 'alles terug');
  assert.ok(w.all('SELECT state FROM towns').every((t) => !JSON.parse(t.state).buffs));
});

test('buffbord: knop in het menu, altijd een kaartje in de stad, en de balk telt af naar de volgende ronde', async () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="navBuffs"[^>]*data-action="questBoard"/);
  const w = await world();
  const { questBarHtml } = await import('../public/js/ui.js'); const { myBuffsHtml, questBoardHtml } = await import('../public/js/questui.js');
  const see = async (n) => { const data = (await w.call('GET', '/state?v=1', null, w.P[n])).data; return { data, live: data.town.state, map: null, now: () => clock }; };
  let app = await see(w.A[0]);
  // nog niets gewonnen of aangekondigd: het kaartje staat er al, met de zes zegels
  assert.equal((myBuffsHtml(app, app.live).match(/class="bf-mini /g) || []).length, 6);
  assert.match(myBuffsHtml(app, app.live), /Het Koninklijke Bouwwerk.*Grote karavanen/s);
  assert.equal(questBarHtml(app).action, 'questBoard');
  // een aftellende of lopende heuvelstad gaat voor op een ronde die enkel gepland is
  assert.equal(questBarHtml({ ...app, data: { ...app.data, hill: { next: clock + H } } }), null);
  assert.equal(questBarHtml({ ...app, data: { ...app.data, hill: { id: 1 } } }), null);
  await w.go(w.quest(1).announce_at + 1000); await w.go(w.quest(1).start_at + 1000);
  app = await see(w.A[0]);
  assert.equal(questBarHtml(app).action, 'questGo');
  assert.equal(questBarHtml({ ...app, data: { ...app.data, hill: { id: 1 } } }).action, 'questGo', 'wat bezig is, gaat altijd voor');
  w.sql("UPDATE quests SET status = 'done', winner_team = ?, winner_name = 'x', give = 1 WHERE n = 1", w.T1); await w.cron(2);
  const a = await see(w.A[0]); const b = await see(w.B[0]);
  assert.match(myBuffsHtml(a, a.live), /bf-mini won.*bf-chip/s); assert.match(myBuffsHtml(b, b.live), /bf-mini lost/); assert.ok(!myBuffsHtml(b, b.live).includes('bf-chip'));
  assert.match(questBoardHtml(a), /Van jullie/); assert.match(questBoardHtml(b), /Gewonnen door/);
  // uitdagingen uit: geen kaartje en geen balk
  const off = { ...b, data: { ...b.data, quests: null } };
  assert.equal(myBuffsHtml(off, off.live), ''); assert.equal(questBarHtml(off), null);
});
