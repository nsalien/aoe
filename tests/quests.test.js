// Clanuitdagingen (functions/lib/quest.js, docs/uitdagingen.md): zes rondes met elk één buff. Via de echte routes met een eigen klok.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { cronTick } from '../functions/lib/crontick.js';
import { wrapDb } from '../functions/lib/http.js';
import { BUFFS, QUEST, RES, MARKET, LOYALTY, questNeed, questGuards, unitValue, shipMax, siteShip, siteWait, nextWeekly, nextDayAt, UNITS, SITE_DONE, questStage, questPile } from '../public/shared/rules.js';
import { newTownState, rates, buildTime, boatTime, protectAmount, doTrain } from '../public/shared/sim.js';
import { chasePlan, resolveBattle, countUnits } from '../public/shared/battle.js';
import { createBattle, stepTo, battleOutcome, sideValue, FB } from '../public/shared/fieldbattle.js';
import { generateTerrain, borderRoute, clanSide, isBuildable, campSpot, findSpot, evenSpot } from '../public/shared/worldgen.js';
import { questSpots } from '../functions/lib/quest.js';
import { runOneOff } from '../functions/lib/relocate.js';
import { getWorld } from '../functions/lib/game.js';
import { propScene } from '../public/js/propmodels.js';
import { render } from '../public/js/render3d.js';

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
  // (en een beurt of verzoek doet nooit meer dan 50 databasevragen: het gratis plan staat er 1.000 toe, maar elke vraag is een rondreis)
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

test('omvang: groeit mee met het spel; het bouwwerk vraagt nooit meer dan de 4 ritten die een speler kan maken, met dubbele lading', () => {
  assert.ok(questNeed(700, 1000, 4) < questNeed(1130, 2000, 4) && questNeed(1130, 2000, 4) < questNeed(2500, 5000, 4));
  for (const [prod, ship] of [[700, 1000], [1130, 1000], [1800, 4000], [2700, 7000], [9000, 3000]]) {
    assert.ok(questNeed(prod, ship, 4) * RES.length <= QUEST.site.load * ship * QUEST.site.trips * 4 + 2000, `${prod}/${ship}`);
  }
  assert.equal(siteShip(3, null), 2 * shipMax(3, null));
  // één karavaan per 8 uur: zoveel keer kan je vertrekken tussen dinsdag 18 u en woensdag 21.30 u, en geen keer meer
  const start = nextWeekly(clock, QUEST.kinds.site.day, QUEST.kinds.site.at); const ms = nextDayAt(start, QUEST.site.endAt) - start;
  assert.equal(QUEST.site.trips, Math.floor(ms / MARKET.tradeGapMs) + 1);
  // 16 uur productie (2520 per uur), tenzij de markten dat in die 4 ritten niet kunnen brengen
  assert.equal(questNeed(2520, 6000, 4), 40000); assert.equal(questNeed(2520, 3000, 4), 24000);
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

test('bouwwerk: leveren, één karavaan per 8 uur, de eerste clan wint de buff, de andere krijgt de helft terug', async () => {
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
  assert.match((await march(w, w.A[0], load(1100))).data.error, /maximaal 4000/); // een markt van niveau 2, met dubbele lading
  const before = w.state(w.A[0]).res.food;
  assert.equal((await march(w, w.A[0], load(500))).status, 200);
  assert.match((await march(w, w.A[0], load(500))).data.error, /al een karavaan/);
  assert.ok(Math.abs(before - w.state(w.A[0]).res.food - 500) < 60, 'de geweigerde karavaan kostte niets');
  assert.equal((await march(w, w.B[0], load(400))).status, 200);
  await w.go(clock + 3 * H);
  q = w.quest(1);
  assert.match((await march(w, w.A[0], load(100))).data.error, /per 8 uur: de volgende kan over/, 'ook na de aankomst nog wachten');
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

test('bouwwerk: 8 uur wachten vanaf het vertrek, ook voor wie al onderweg was toen die regel kwam, en ook als er niets meer bij hoefde', async () => {
  const w = await world();
  await w.go(w.quest(1).announce_at + 1000); await w.go(w.quest(1).start_at + 1000);
  const q = w.quest(1); const n = w.A[0]; const gap = MARKET.tradeGapMs;
  const send = (who, res) => march(w, who, { kind: 'trade', targetKind: 'quest', targetId: q.id, res });
  const { questPanelHtml, questSendHtml } = await import('../public/js/questui.js');
  const see = async (who) => { const data = (await w.call('GET', '/state?v=1', null, w.P[who])).data; return { data, live: data.town.state, map: null, canAct: true, now: () => clock }; };
  const html = async (who) => { const a = await see(who); return [questPanelHtml(a, { id: q.id }), questSendHtml(a, a.live, { id: q.id })]; };
  const can = (h) => !/data-action="questSend"[^>]*disabled/.test(h);
  let [panel, win] = await html(n);
  assert.ok(can(panel)); assert.match(win, /Vertrekken/); assert.match(win, /één per 8 uur/);
  // twee tikken tegelijk: er vertrekt er maar één, en de andere kost niets
  const left = clock; const had = w.state(n).res.wood;
  const two = await Promise.all([send(n, { wood: 100 }), send(n, { wood: 100 })]);
  assert.deepEqual(two.map((r) => r.status).sort(), [200, 409]);
  assert.ok(Math.abs(had - w.state(n).res.wood - 100) < 60);
  [panel, win] = await html(n);
  assert.ok(!can(panel)); assert.match(panel, /Je karavaan komt aan over.*één per 8 uur sturen: de volgende/s); assert.doesNotMatch(win, /Vertrekken/);
  // aangekomen: de teller loopt verder vanaf het vertrek, enkel voor wie stuurde
  await w.go(left + 4 * H);
  assert.equal(w.one("SELECT COUNT(*) AS c FROM marches WHERE player_id = ?", w.pl(n).id).c, 0);
  assert.deepEqual(w.quest(1).data.sent, { [w.pl(n).id]: left });
  [panel, win] = await html(n);
  assert.ok(!can(panel)); assert.match(panel, /Je stuurde al een karavaan.*nog 4u/s); assert.doesNotMatch(win, /Vertrekken/);
  assert.equal((await see(w.A[1])).data.quests.cur[0].sentAt, 0, 'een clanlid mag wel sturen');
  assert.ok(!JSON.stringify((await see(w.B[0])).data.quests).includes(String(left)), 'de andere clan ziet niet wanneer je stuurde');
  await w.go(left + gap - 60000); assert.match((await send(n, { wood: 100 })).data.error, /de volgende kan over/);
  await w.go(left + gap); assert.ok(can((await html(n))[0]));
  // de clan heeft intussen genoeg hout: de tweede karavaan komt vol terug, maar telt wel
  assert.equal((await send(n, { wood: 100 })).status, 200); const again = clock;
  w.sql("UPDATE quests SET data = json_set(data, '$.got.\"' || ? || '\".wood', json_extract(data, '$.need')) WHERE id = ?", w.T1, q.id);
  await w.go(clock + 3 * H);
  assert.equal(w.quest(1).data.sent[w.pl(n).id], again);
  assert.match((await send(n, { food: 100 })).data.error, /de volgende kan over/);
  // te laat voor nog een: dat staat er ook
  await w.go(again + gap); assert.equal((await send(n, { food: 100 })).status, 200);
  await w.go(clock + gap); assert.equal((await send(n, { food: 100 })).status, 200);
  assert.match((await html(n))[0], /deze ronde niet meer sturen/);
  assert.deepEqual([siteWait(0, 5), siteWait(undefined, 5), siteWait(1000, 1000), siteWait(1000, 1000 + gap)], [0, 0, gap, 0]);
});

test('bouwwerk: de plek is voor beide clans zo goed als even ver', () => {
  let was = 0; let is = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const terrain = generateTerrain(seed, 56);
    // twee clans van vier, elk aan een kant van de kaart
    const sides = [[9, 17], [42, 34]].map(([x, y]) => [0, 1, 2, 3].map((i) => ({ x: x + (i % 2) * 5, y: y + (i >> 1) * 5 })));
    const taken = sides.flat(); const diff = (p) => { const [a, b] = sides.map((l) => l.reduce((s, c) => s + Math.hypot(c.x - p.x, c.y - p.y), 0) / l.length); return Math.abs(a - b); };
    const near = findSpot(terrain, 28, 28, taken, 3.6); const p = evenSpot(terrain, 28, 28, taken, 3.6, sides);
    assert.ok(isBuildable(terrain.tiles[p.y * 56 + p.x]) && taken.every((t) => Math.hypot(t.x - p.x, t.y - p.y) >= 3.6));
    assert.ok(Math.hypot(p.x - 28, p.y - 28) <= Math.hypot(near.x - 28, near.y - 28) + 1.5 + 1e-9, 'nog altijd in het midden');
    assert.ok(diff(p) <= diff(near) + 1e-9);
    assert.deepEqual(evenSpot(terrain, 28, 28, taken, 3.6, []), near, 'zonder vaste clans: gewoon de dichtste');
    was += diff(near); is += diff(p);
  }
  assert.ok(is < was / 2, `verschil ${(was / 25).toFixed(2)} -> ${(is / 25).toFixed(2)} tegels`);
});

test('bouwwerk groter maken na de aankondiging (eenmalige opdracht): nieuw aantal, eerlijke plek, en iedereen leest het in de chat', async () => {
  const w = await world();
  await w.go(w.quest(1).announce_at + 1000);
  const jobs = [{ key: 'test-groter', quest: { n: 1, need: 40000 } }];
  w.sql("UPDATE quests SET data = json_set(data, '$.need', 12000), x = x + 3 WHERE n = 1"); // zoals ze eerst aangekondigd was
  const q0 = w.quest(1); const db = wrapDb(w.db);
  const said = () => w.all("SELECT text FROM messages WHERE channel = 'world' AND name = 'Heraut' AND text LIKE '%wordt groter%'").map((m) => m.text);
  await runOneOff(db, await getWorld(db), clock, jobs);
  const q = w.quest(1);
  assert.deepEqual([q.status, q.data.need, q.start_at], ['open', 40000, q0.start_at]);
  assert.notDeepEqual([q.x, q.y], [q0.x, q0.y]);
  assert.equal(said().length, 1);
  assert.match(said()[0], /geen 12\.000 maar 40\.000 van elke grondstof.*dubbel zoveel.*verhuist.*dinsdag/);
  assert.equal(w.one("SELECT COUNT(*) AS c FROM hill_log WHERE text LIKE '%wordt groter%' AND push = 1").c, 1, 'ook een melding');
  assert.equal((await runOneOff(db, await getWorld(db), clock + 60000, jobs)).length, 0, 'nooit twee keer');
  // een ronde die al bezig is, verandert niet meer
  await w.go(q.start_at + 1000);
  const r = await runOneOff(db, await getWorld(db), clock, [{ key: 'test-te-laat', quest: { n: 1, need: 90000 } }]);
  assert.equal(r[0].r, null);
  assert.equal(w.quest(1).data.need, 40000);
  assert.equal(said().length, 1);
  // de dubbele lading werkt echt: een markt van niveau 2 brengt 4000
  assert.equal((await march(w, w.A[0], { kind: 'trade', targetKind: 'quest', targetId: q.id, res: Object.fromEntries(RES.map((k) => [k, 1000])) })).status, 200);
});

test('alle rondes 2 dagen later (eenmalige opdracht): ook een aangekondigde ronde, nooit twee keer, en de uitleg volgt de nieuwe dagen', async () => {
  const w = await world();
  await w.go(w.quest(1).announce_at + 1000);
  const D = 24 * H; const rows = () => w.all('SELECT * FROM quests ORDER BY n'); const old = rows(); const db = wrapDb(w.db);
  const job = (key) => [{ key, questDelay: { n: 1, to: old[0].start_at + 2 * D } }];
  await runOneOff(db, await getWorld(db), clock, job('later'));
  const now = rows();
  assert.deepEqual(now.map((r) => r.start_at - old[r.n - 1].start_at), Array(6).fill(2 * D));
  assert.deepEqual(now.map((r) => r.announce_at - old[r.n - 1].announce_at), [0, ...Array(5).fill(2 * D)], 'ronde 1 was al aangekondigd');
  assert.deepEqual([now[0].status, now[0].data, now[0].x, now[0].y], ['open', old[0].data, old[0].x, old[0].y], 'de plek en de hoeveelheid blijven');
  const said = () => w.all("SELECT text FROM messages WHERE name = 'Heraut' AND text LIKE '%dagen later%'").map((m) => m.text);
  assert.match(said()[0], /2 dagen later.*Koninklijke Bouwwerk begint nu donderdag \d+ \S+ om 18:00/);
  // viel de opdracht stil na het verschuiven, dan schuift een tweede poging niets meer op
  assert.equal((await runOneOff(db, await getWorld(db), clock, job('nog-eens')))[0].r, null);
  assert.deepEqual(rows(), now); assert.equal(said().length, 1);
  // op het oude moment gebeurt er niets, op het nieuwe begint ze, tot de avond erna
  await w.go(old[0].start_at + 1000); assert.equal(w.quest(1).status, 'open');
  const { questRulesHtml } = await import('../public/js/questui.js');
  const html = questRulesHtml((await w.call('GET', '/state?v=1', null, w.P.Anna)).data.quests.rounds);
  assert.match(html, /\(donderdag 18 u\).*\(zaterdag 20 u\).*\(maandag 10 u\)/s);
  await w.go(now[0].start_at + 1000);
  assert.equal(w.quest(1).status, 'active'); assert.equal(local(w.quest(1).end_at), 'vrijdag 21:30');
  // een ronde die bezig is, verschuift niet meer
  assert.equal((await runOneOff(db, await getWorld(db), clock, [{ key: 'te-laat', questDelay: { n: 1, to: clock + 9 * D } }]))[0].r, null);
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

test('bouwwerk: niemand kan een karavaan onderweg tegenhouden, en soldaten gaan niet mee', async () => {
  const w = await world();
  await w.go(w.quest(1).announce_at + 1000); await w.go(w.quest(1).start_at + 1000);
  const q = w.quest(1);
  // een oud spel dat nog een escorte meestuurt: de soldaten blijven gewoon thuis
  assert.equal((await march(w, w.A[0], { kind: 'trade', targetKind: 'quest', targetId: q.id, res: { food: 300, gold: 200 }, units: { sword: 40 } })).status, 200);
  const m = w.one("SELECT * FROM marches WHERE kind = 'trade'");
  assert.equal(m.units, '{}');
  assert.equal(w.state(w.A[0]).units.sword, 40);
  // de oude overval bestaat niet meer, en een leger ernaartoe sturen kan ook niet op een andere manier
  assert.equal((await w.call('POST', '/quest/ambush', { march: m.id, units: { archer: 10 } }, w.P[w.B[0]])).status, 404);
  assert.notEqual((await w.call('POST', '/intercept', { march: m.id, units: { archer: 10 } }, w.P[w.B[0]])).status, 200);
  assert.notEqual((await march(w, w.B[0], { kind: 'attack', targetKind: 'quest', targetId: q.id, units: { archer: 10 } })).status, 200);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM marches').c, 1);
  await w.go(clock + 3 * H);
  assert.deepEqual(w.quest(1).data.got[w.T1], { food: 300, gold: 200 }, 'alles komt aan');
});

test('bouwwerk: een clan ziet niets van de vooruitgang of de karavanen van de andere', async () => {
  const w = await world();
  await w.go(w.quest(1).announce_at + 1000); await w.go(w.quest(1).start_at + 1000);
  const q = w.quest(1);
  const send = (n, res) => march(w, n, { kind: 'trade', targetKind: 'quest', targetId: q.id, res });
  assert.equal((await send(w.A[0], { food: 317, stone: 211 })).status, 200);
  const see = async (n) => (await w.call('GET', '/state?v=1', null, w.P[n])).data;
  // onderweg: de eigen clan ziet de karavaan, de andere niets
  assert.ok((await see(w.A[1])).marches.some((m) => m.to.kind === 'quest' && m.res.food === 317));
  assert.equal((await see(w.B[0])).marches.length, 0);
  await w.go(clock + 3 * H);
  assert.equal((await send(w.B[0], { wood: 123 })).status, 200);
  await w.go(clock + 3 * H);
  assert.deepEqual((await see(w.A[1])).quests.cur[0].got, { food: 317, stone: 211 });
  const b = (await see(w.B[1])).quests;
  assert.deepEqual(b.cur[0].got, { wood: 123 });
  const raw = JSON.stringify(b);
  assert.ok(!raw.includes('317') && !raw.includes('211'), 'de cijfers van de andere clan zitten nergens in het antwoord');
  assert.ok(!('caravans' in b.cur[0]) && !('by' in b.cur[0]) && !('last' in b.cur[0]));
  // de spelleider is ook een speler: het beheer verklapt niets
  const adm = JSON.stringify((await w.call('GET', '/admin/status')).data.quests);
  assert.ok(!adm.includes('317') && !adm.includes('123'));
  // na afloop staat het paleis van de winnaar er voor iedereen, zonder cijfers
  await w.go(q.end_at + 1000);
  for (const n of [w.A[0], w.B[0]]) {
    const s = (await see(n)).quests;
    assert.deepEqual(s.built.map((x) => [x.id, x.x, x.y, x.team.id]), [[q.id, q.x, q.y, w.T1]]);
    assert.ok(!JSON.stringify(s).includes('317'));
  }
});

test('bouwwerk: het veld van de volgende ronde en nieuwe rovers komen niet op het bouwwerk', async () => {
  const w = await world();
  await w.go(w.quest(1).announce_at + 1000); await w.go(w.quest(1).start_at + 1000);
  const q = w.quest(1);
  assert.equal((await march(w, w.A[0], { kind: 'trade', targetKind: 'quest', targetId: q.id, res: { wood: 100 } })).status, 200);
  await w.go(clock + 4 * H);
  await w.go(w.quest(2).announce_at + 1000); // woensdag 20 u: het bouwwerk loopt nog tot 21.30 u
  assert.equal(w.quest(1).status, 'active');
  const f = w.quest(2);
  assert.equal(f.status, 'open');
  assert.ok(Math.hypot(f.x - q.x, f.y - q.y) >= QUEST.spotGap);
  const spots = await questSpots(w.db);
  assert.equal(spots.length, 2);
  const terrain = generateTerrain(11, 56); const towns = w.all('SELECT x, y FROM towns');
  for (let i = 0; i < 12; i++) { const p = campSpot({ terrain, size: 56, level: 5, towns, camps: spots, rnd: () => (i + 0.5) / 12 }); for (const o of spots) assert.ok(Math.hypot(o.x - p.x, o.y - p.y) >= QUEST.spotGap); }
});

test('bouwfase: volgt wat er geleverd is, en is pas af als alles er is', () => {
  const g = (f, w, s, d) => ({ food: f, wood: w, stone: s, gold: d });
  assert.equal(questStage({}, 1000), 0); assert.equal(questStage(null, 1000), 0);
  assert.equal(questStage({ wood: 1 }, 1000), 1);
  assert.equal(questStage(g(1000, 1000, 1000, 999), 1000), SITE_DONE - 1);
  assert.equal(questStage(g(1000, 1000, 1000, 1000), 1000), SITE_DONE);
  assert.equal(questStage({ wood: 99999 }, 1000), questStage({ wood: 1000 }, 1000), 'te veel van één soort helpt niet');
  const seen = new Set(); let last = 0;
  for (let i = 0; i <= 4000; i += 10) { const st = questStage(g(Math.min(1000, i), Math.max(0, Math.min(1000, i - 1000)), Math.max(0, Math.min(1000, i - 2000)), Math.max(0, i - 3000)), 1000); assert.ok(st >= last); last = st; seen.add(st); }
  assert.equal(seen.size, SITE_DONE + 1, 'elke fase komt aan bod');
  assert.deepEqual([0, 1, 333, 334, 667, 1000].map((n) => questPile(n, 1000)), [0, 1, 1, 2, 3, 3]);
});

test('bouwwerk in 3D: elke fase en elke stapel is een ander beeld, en het paleis groeit', () => {
  const pic = (kind, v) => { const s = propScene(kind, v); for (const p of s.prims) assert.ok(p.bb.every(Number.isFinite), `${kind} ${v}`); for (const a of Object.values(s.anchors || {})) assert.ok(a.length === 3 && a.every(Number.isFinite)); return { top: Math.max(...s.prims.map((p) => p.bb[5])), n: s.prims.length, s }; };
  const st = Array.from({ length: SITE_DONE + 1 }, (_, v) => pic('royal', v));
  for (let v = 4; v <= SITE_DONE; v++) assert.ok(st[v].top > st[v - 1].top - 0.25, `fase ${v} is niet lager`);
  assert.ok(st[SITE_DONE].top > 2.2 && st[0].top < 0.6);
  assert.ok(st[SITE_DONE].s.lights.length > 20 && !st[5].s.lights.length, 'ramen pas als het dak erop ligt');
  const looks = new Set();
  for (const k of [['royal', SITE_DONE + 1, 0], ['depot', 16, 1]]) for (let v = 0; v < k[1]; v++) { if (k[2] && !(v % 4)) continue; const r = render(propScene(k[0], v), 0.5, { ao: 0 }); looks.add(Buffer.from(r.data.buffer).toString('base64')); }
  assert.equal(looks.size, SITE_DONE + 1 + 12);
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
  // de bevolking blijft tellen, en de vijand ziet niets van wat er staat
  const st = (await w.call('GET', '/state?v=1', null, w.P[w.B[0]])).data;
  assert.ok(st.awayPop >= 20);
  const c = st.quests.cur[0];
  assert.deepEqual(c.armies, { [w.T2]: 60 });
  assert.ok(c.troops.every((t) => w.B.includes(t.player)), 'enkel de troepen van de eigen clan in detail');
  assert.equal(c.cmd, null);
  assert.equal(c.lead.chosen, false, 'niemand gekozen: voorlopig wie de meeste troepen stuurde');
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

test('slag om de vallei: de andere clan komt nergens te weten of je troepen stuurde, ook niet aan je punten', async () => {
  const w = await world({ units: { sword: 137, archer: 71 } });
  w.sql("UPDATE quests SET status = 'done' WHERE n = 1");
  await w.go(w.quest(2).announce_at + 1000);
  const q = w.quest(2); const [spy] = w.B; const [me, mate] = w.A;
  const look = async (n) => {
    const get = async (p) => (await w.call('GET', p, null, w.P[n])).data;
    const st = await get('/state?v=1'); const map = await get('/map'); const lb = await get('/leaderboard');
    return { st, c: st.quests.cur[0], map: map.towns.find((t) => t.player === me).score, lb: lb.players.find((p) => p.name === me).score, clan: lb.teams.find((t) => t.id === w.T1).score, raw: JSON.stringify([st.quests, st.marches, lb]) };
  };
  const same = async (b, when) => {
    const a = await look(spy);
    assert.deepEqual([a.map, a.lb, a.clan], [b.map, b.lb, b.clan], `punten gelijk ${when}`);
    assert.deepEqual(a.c, { ...b.c }, `niets te zien van het veld ${when}`);
    assert.equal(a.st.marches.length, 0);
    assert.ok(!a.raw.includes('137') && !a.raw.includes('"sword"'), when);
    assert.ok(!(w.T1 in a.c.armies) && !a.c.troops.length);
  };
  const before = await look(spy);
  assert.equal((await march(w, me, { kind: 'support', targetKind: 'quest', targetId: q.id, units: { sword: 137, archer: 71 } })).status, 200);
  assert.ok(!w.state(me).units.sword);
  await same(before, 'onderweg');
  const away = (await look(mate)).st;
  assert.match((await import('../public/js/questui.js')).leadHtml({ data: away, live: away.town.state, map: null, canAct: true, now: () => clock }), /208 gestuurd/);
  assert.ok((await look(mate)).st.marches.some((m) => m.units && m.units.sword === 137), 'je eigen clan ziet het leger wel');
  await w.go(clock + 5 * H);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM quest_troops').c, 1);
  await same(before, 'op het veld');
  const own = (await look(mate)).c;
  assert.deepEqual(own.armies, { [w.T1]: 208 });
  assert.deepEqual(own.troops.map((t) => [t.player, t.units]), [[me, { sword: 137, archer: 71 }]]);
  // de punten in het Team-venster zijn dezelfde als op de kaart, met de soldaten die echt thuis zijn
  const m = (await w.call('GET', '/team', null, w.P[mate])).data.members.find((x) => x.player === me);
  assert.equal(m.score, before.map); assert.ok(!m.units.sword);
  // de spelleider is ook een speler
  assert.ok(!JSON.stringify((await w.call('GET', '/admin/status')).data.quests).includes('208'));
  assert.equal((await w.call('POST', '/quest/recall', {}, w.P[me])).status, 200);
  await same(before, 'op de terugweg');
});

test('slag om de vallei: je kiest de bevelhebber meteen na de aankondiging, en kan dat veranderen tot de slag begint', async () => {
  const UI = await import('../public/js/questui.js');
  const w = await world();
  w.sql("UPDATE quests SET status = 'done' WHERE n = 1");
  const field = async (n) => (await w.call('GET', '/state?v=1', null, w.P[n])).data.quests.cur.find((x) => x.kind === 'field');
  const pick = (by, who) => w.call('POST', '/quest/commander', { id: w.quest(2).id, player: w.pl(who).id }, w.P[by]);
  const chat = () => w.all("SELECT text FROM messages WHERE channel = ? AND name = 'Clan'", `team:${w.T1}`).map((r) => r.text);
  await w.go(w.quest(2).announce_at - 60000);
  assert.match((await pick(w.A[0], w.A[1])).data.error, /aankondiging/);
  await w.go(w.quest(2).announce_at + 1000);
  const q = w.quest(2);
  // nog niets gestuurd: alle clanleden staan klaar om te kiezen, niemand leidt
  let c = await field(w.A[0]);
  assert.deepEqual(c.mates.map((p) => p.name).sort(), [...w.A].sort());
  assert.equal(c.lead, null); assert.equal(c.cmd, null);
  // een browser die vraagt wie het leger leidt, en wat hij toont
  const app = (st) => ({ data: st, live: st.town.state, map: null, canAct: true, now: () => clock });
  const see = async (n) => app((await w.call('GET', '/state?v=1', null, w.P[n])).data);
  let a = await see(w.A[0]);
  assert.equal(UI.needLeader(a, UI.fieldOpen(a)), true);
  const ask = UI.leadHtml(a);
  for (const n of w.A.slice(1)) assert.ok(ask.includes(`>${n}<`), n);
  for (const n of w.B) assert.ok(!ask.includes(n), `${n} is van de andere clan`);
  assert.equal((await pick(w.A[0], w.A[1])).status, 200);
  c = await field(w.A[2]);
  assert.deepEqual(c.lead, { id: w.pl(w.A[1]).id, name: w.A[1], chosen: true });
  a = await see(w.A[2]);
  assert.equal(UI.needLeader(a, UI.fieldOpen(a)), false);
  assert.ok(UI.questPanelHtml(a, UI.fieldOpen(a)).includes(`${w.A[1]} leidt`));
  // de andere clan ziet niets van die keuze
  assert.equal((await field(w.B[0])).lead, null);
  assert.ok(!JSON.stringify(await field(w.B[0])).includes(w.A[1]));
  // twee keer dezelfde keuze = één bericht; iemand anders kiezen kan nog
  assert.equal((await pick(w.A[3], w.A[1])).status, 200);
  assert.equal(chat().length, 1);
  assert.equal((await pick(w.A[3], w.A[3])).status, 200);
  assert.match(chat()[1], /zichzelf/);
  // hij stuurde zelf geen troepen en wordt toch de bevelhebber
  for (const n of [w.A[0], w.B[0]]) assert.equal((await march(w, n, { kind: 'support', targetKind: 'quest', targetId: q.id, units: { sword: 20 } })).status, 200);
  await w.go(clock + 6 * H);
  assert.equal((await field(w.B[1])).lead.name, w.B[0], 'niemand gekozen: wie de meeste troepen stuurde');
  clock = q.start_at + 500;
  assert.match((await pick(w.A[0], w.A[0])).data.error, /begin van de slag/);
  // (het paneel in de minuten tussen het startuur en de slag, ook bij een clan die niemand koos)
  for (const n of [w.A[0], w.B[1]]) { const x = await see(n); x.data.quests.cur[0].status = 'open'; x.data.quests.cur[0].lead = null; x.data.quests.cur[0].cmd = null; assert.match(UI.questPanelHtml(x, { id: q.id }), /Niemand/); }
  await w.go(q.start_at + 1000, 1);
  const b = w.one("SELECT att_player, def_player FROM battles WHERE target_kind = 'valley'");
  assert.deepEqual([b.att_player, b.def_player].sort((x, y) => x - y), [w.pl(w.A[3]).id, w.pl(w.B[0]).id].sort((x, y) => x - y));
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
  w.sql("UPDATE marches SET pref_mode = 'manual' WHERE id = ?", m.id);
  clock = m.arrive_at + 500; w.sql('UPDATE players SET last_seen = ? WHERE name = ?', clock, n); await w.cron(2);
  const b = w.one("SELECT * FROM battles WHERE target_kind = 'convoy'");
  assert.equal(b.status, 'choose', 'de aanvaller is online en bestuurt zelf');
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
