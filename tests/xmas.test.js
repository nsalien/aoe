// Het kerstverhaal (functions/lib/xmas.js, docs/kerstverhaal.md): cadeaus, rendieren, de schuilplaats, de sloten en de geschenken. Via de echte routes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { cronTick } from '../functions/lib/crontick.js';
import { wrapDb } from '../functions/lib/http.js';
import { runOneOff } from '../functions/lib/relocate.js';
import { getWorld } from '../functions/lib/game.js';
import { xmasSpots } from '../functions/lib/xmas.js';
import { XMAS, GIFT_IDS, BUILDINGS, BUILD_ORDER, BONUS, UNITS, xmasNeed } from '../public/shared/rules.js';
import { newTownState, ensureTerritory, advance, startTrail, startDeer, endDeer, giveGift, townScore, publicSummary, canPlaceAt, placeNear, doMove, checkDemolish, toPlace, slots, rates, doFieldSend, doFieldSplit, doFieldOrder } from '../public/shared/sim.js';
import { countUnits } from '../public/shared/battle.js';
import { territory, inTerr, tileIndex, TILE } from '../public/shared/territory.js';
import { propScene } from '../public/js/propmodels.js';
import { build } from '../public/js/models3d.js';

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

async function world({ quests = false, units = { sword: 40, archer: 30 } } = {}) {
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
const march = (w, n, id, units) => w.call('POST', '/march', { targetKind: 'xmas', targetId: id, kind: 'attack', units }, w.P[n]);
const MIN = 60000;
const story = (w, team) => { const q = w.one('SELECT * FROM xmas WHERE team_id = ?', team); if (q) q.data = JSON.parse(q.data); return q; };
const see = async (w, n) => (await w.call('GET', '/state', null, w.P[n])).data;
async function start(o) { const w = await world(o); assert.equal((await w.call('POST', '/admin/xmas', { on: true })).status, 200); await w.cron(); return w; }
// iedereen van de lijst haalt n cadeaus op
async function gather(w, names, n) {
  for (const p of names) {
    for (let k = 0; k < n; k++) {
      const node = w.state(p).nodes.find((x) => x.xm && !x.claimed);
      const r = await w.call('POST', '/harvest', { nodeId: node.id }, w.P[p]);
      assert.equal(r.status, 200, JSON.stringify(r.data));
      clock += MIN;
      await see(w, p);
    }
  }
}
async function freeDeer(w, p) {
  const r = await w.call('POST', '/field', { action: 'send', spec: { units: { sword: 20 } }, target: { type: 'deer' }, at: clock }, w.P[p]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  clock += 10 * MIN;
  // (het spel stuurt tijdens en na een gevecht een seintje: de server rekent het dan in stukjes bij en bewaart het)
  for (let k = 0, more = true; more; k++) { assert.ok(k < 12); const q = await w.call('POST', '/field', { ops: [{ action: 'sync', at: clock }] }, w.P[p]); assert.equal(q.status, 200); more = q.data.behind; }
  return see(w, p);
}
const arrive = async (w) => { clock = w.one("SELECT MAX(arrive_at) AS t FROM marches WHERE status = 'out'").t + 1000; await w.cron(); };
const home = async (w) => { const t = w.one("SELECT MAX(arrive_at) AS t FROM marches WHERE status = 'back'").t; if (t) { clock = t + 1000; await w.cron(); } };

test('uit = niets te zien; de cadeaus komen nooit vanzelf', async () => {
  const w = await world();
  await w.cron();
  assert.equal((await see(w, w.A[0])).xmas, null);
  assert.ok(!w.state(w.A[0]).xm);
  assert.ok(!BONUS.order.includes('present'));
  assert.ok(GIFT_IDS.every((g) => !BUILD_ORDER.includes(g)), 'een geschenk kan je niet bouwen');
});

test('het hele verhaal: cadeaus, rendieren, de schuilplaats, vier sloten en voor iedereen een ander geschenk', async () => {
  const w = await start();
  for (const n of NAMES) assert.equal(w.state(n).nodes.filter((x) => x.xm).length, XMAS.trail.each, n);
  // 1. cadeaus: samen genoeg voor iedereen; drie spelers kunnen een afwezige opvangen
  assert.ok(XMAS.trail.each * 3 >= xmasNeed(4));
  await gather(w, w.A.slice(0, 2), XMAS.trail.each); await gather(w, [w.A[2]], xmasNeed(4) - 2 * XMAS.trail.each);
  let d = await see(w, w.A[0]);
  assert.equal(d.xmas.need, xmasNeed(4)); assert.equal(d.xmas.got, xmasNeed(4));
  await w.cron();
  assert.equal(story(w, w.T1).status, 'deer');
  assert.equal(story(w, w.T2).status, 'trail', 'de andere clan zit nog in hoofdstuk 1');
  assert.equal((await see(w, w.B[0])).xmas.got, 0, 'en ziet niets van ons');
  assert.equal(w.state(w.A[3]).nodes.filter((x) => x.xm).length, 0, 'de rest van de cadeaus is weg');
  // 2. rendieren
  for (const n of w.A) { d = await freeDeer(w, n); assert.ok(d.town.state.xm.deer.free, `${n} bevrijdde het rendier`); }
  await w.cron();
  let q = story(w, w.T1);
  assert.equal(q.status, 'camp'); assert.equal(q.data.free, 4);
  const total = countUnits(q.data.units);
  assert.ok(total >= XMAS.camp.min * (1 - 4 * XMAS.deer.weaker) - 3, `${total} wachters`);
  assert.equal((await march(w, w.B[0], q.id, { sword: 10 })).status, 400, 'de andere clan kan er niet heen');
  // 3. aanvallen in golven: wie sneuvelt, komt niet terug, en één speler kan niet alle sloten openen
  w.edit(w.A[0], (s) => { s.units = { sword: 400 }; });
  const before = w.state(w.A[0]).units.sword;
  assert.equal((await march(w, w.A[0], q.id, { sword: 12 })).status, 200);
  await arrive(w); await home(w);
  q = story(w, w.T1);
  assert.equal(q.status, 'camp');
  assert.ok(countUnits(q.data.units) < total, 'er zijn wachters gesneuveld');
  assert.equal(w.state(w.A[0]).units.sword, before, 'iedereen keert terug: je leger blijft heel voor de clanuitdagingen');
  assert.equal((await march(w, w.A[0], q.id, { sword: 380 })).status, 200);
  await arrive(w);
  assert.equal(w.one('SELECT MAX(kill_pts) AS n FROM players').n, 0, 'het verhaal telt niet mee voor de ranglijst');
  q = story(w, w.T1);
  assert.equal(q.status, 'cage'); assert.deepEqual(Object.keys(q.data.locks).length, 1);
  // 4. de sloten: enkel wie er nog geen opende, minstens 5 soldaten
  assert.match((await march(w, w.A[0], q.id, { sword: 5 })).data.error, /al open|Niet genoeg/);
  assert.match((await march(w, w.A[1], q.id, { sword: 4 })).data.error, /minstens 5/);
  for (const n of w.A.slice(1)) assert.equal((await march(w, n, q.id, { sword: 5 })).status, 200);
  await arrive(w); await w.cron();
  q = story(w, w.T1);
  assert.equal(q.status, 'done');
  const got = w.A.map((n) => toPlace(w.state(n)).filter((b) => BUILDINGS[b.type].gift));
  assert.ok(got.every((g) => g.length === 1), 'elk clanlid heeft één geschenk klaarstaan');
  // het geschenk plaatsen, en niet afbreken
  const s = w.state(w.A[0]); const g = got[0][0]; const p = placeNear(s, g.type, 2, 2, g.id);
  const r = await w.call('POST', '/move', { id: g.id, x: p.x, y: p.y, r: 1 }, w.P[w.A[0]]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const b = w.state(w.A[0]).buildings.find((x) => x.id === g.id);
  assert.deepEqual([b.x, b.y, b.r, b.rp], [p.x, p.y, 1, undefined]);
  assert.match(checkDemolish(w.state(w.A[0]), g.id), /geschenk/);
  // de andere clan haalt het ook (versneld): acht spelers, acht verschillende geschenken
  for (let i = 0; i < 5; i++) { await w.call('POST', '/admin/xmas', { next: true }); clock += XMAS.cage.waitMs; await w.cron(); }
  const every = NAMES.flatMap((n) => w.state(n).buildings.filter((x) => BUILDINGS[x.type].gift).map((x) => x.type));
  assert.equal(new Set(every).size, 8); assert.equal(every.length, 8);
  assert.equal(w.one('SELECT xmas FROM world').xmas, 2);
  assert.equal((await see(w, w.A[0])).xmas.status, 'done', 'het verhaal blijft te lezen');
  assert.ok(w.all('SELECT id FROM reports WHERE title = ?', 'Een geschenk van de Kerstman').length === 8);
});

test('wie er niet is, houdt niemand tegen: elk hoofdstuk gaat vanzelf verder, en de laatste sloten ook', async () => {
  const w = await start();
  await w.go(clock + XMAS.trail.maxMs + MIN); assert.equal(story(w, w.T1).status, 'deer');
  assert.ok(w.state(w.A[0]).xm.deer.n > 0);
  await w.go(clock + XMAS.deer.maxMs + MIN);
  const q = story(w, w.T1);
  assert.equal(q.status, 'camp'); assert.equal(q.data.free, 0);
  assert.equal(w.state(w.A[0]).xm.deer, null, 'een rendier dat niemand bevrijdde, is weg');
  w.edit(w.A[0], (s) => { s.units = { knight: 500 }; });
  await march(w, w.A[0], q.id, { knight: 500 }); await arrive(w);
  assert.equal(story(w, w.T1).status, 'cage');
  await w.go(clock + XMAS.cage.waitMs + MIN);
  assert.equal(story(w, w.T1).status, 'done');
  // de tweede clan deed niets: op het einde is de Kerstman weg, zonder geschenk
  await w.go(w.one('SELECT xmas_end FROM world').xmas_end + MIN);
  assert.equal(story(w, w.T2).status, 'lost');
  assert.ok(!w.state(w.B[0]).buildings.some((b) => BUILDINGS[b.type].gift));
  assert.equal(w.one('SELECT xmas FROM world').xmas, 2);
});

test('elk vrij rendier maakt de schuilplaats zwakker', async () => {
  const size = async (n) => {
    const w = await start({ units: { sword: 200 } });
    await w.go(clock + XMAS.trail.maxMs + MIN);
    for (const p of w.A.slice(0, n)) await freeDeer(w, p);
    await w.go(clock + XMAS.deer.maxMs + MIN);
    return countUnits(story(w, w.T1).data.units);
  };
  const [none, four] = [await size(0), await size(4)];
  assert.ok(four < none * 0.68, `${none} -> ${four}`);
});

test('uitzetten ruimt alles op en stuurt legers naar huis; gekregen geschenken blijven', async () => {
  const w = await start();
  await w.go(clock + XMAS.trail.maxMs + MIN); await w.go(clock + XMAS.deer.maxMs + MIN);
  const q = story(w, w.T1); const had = w.state(w.A[0]).units.sword;
  await march(w, w.A[0], q.id, { sword: 20 });
  assert.equal((await w.call('POST', '/admin/xmas', { on: false })).status, 200);
  await arrive(w); await home(w);
  assert.equal(w.state(w.A[0]).units.sword, had, 'iedereen is weer thuis');
  assert.ok(!w.state(w.A[0]).xm); assert.equal((await see(w, w.A[0])).xmas, null);
});

test('de schuilplaatsen van de kaart halen: enkel van wie klaar is, en iedereen houdt zijn geschenk', async () => {
  const w = await start();
  await w.go(clock + XMAS.trail.maxMs + MIN); await w.go(clock + XMAS.deer.maxMs + MIN);
  w.edit(w.A[0], (s) => { s.units = { knight: 500 }; });
  await march(w, w.A[0], story(w, w.T1).id, { knight: 500 }); await arrive(w); await w.go(clock + XMAS.cage.waitMs + MIN); await home(w);
  assert.equal(story(w, w.T1).status, 'done'); assert.equal(story(w, w.T2).status, 'camp');
  // de ene heeft zijn geschenk al geplaatst, bij de anderen staat het nog klaar
  const g = w.state(w.A[0]).buildings.find((b) => BUILDINGS[b.type].gift); const p = placeNear(w.state(w.A[0]), g.type, 2, 2, g.id);
  assert.equal((await w.call('POST', '/move', { id: g.id, x: p.x, y: p.y }, w.P[w.A[0]])).status, 200);
  const towns = () => JSON.stringify(w.all('SELECT id, state FROM towns ORDER BY id'));
  const before = towns(); const jobs = [{ key: 'test-kerst', hideouts: true }];
  const once = async () => { const d = wrapDb(w.db); return runOneOff(d, await getWorld(d), clock, jobs); };
  assert.deepEqual((await once())[0].r, { hideouts: 1 });
  assert.equal((await once()).length, 0, 'maar één keer');
  assert.equal(towns(), before, 'geen enkele stad verandert');
  const x = (await see(w, w.A[0])).xmas;
  assert.equal(x.x, null, 'niets meer te tekenen op de kaart'); assert.equal(x.status, 'done', 'het verhaal blijft te lezen'); assert.equal(x.gift, g.type);
  assert.equal((await xmasSpots(w.db)).length, 1, 'de plek is vrij; wie nog bezig is, houdt zijn schuilplaats');
  await w.cron();
  for (const n of w.A) assert.equal(w.state(n).buildings.filter((b) => BUILDINGS[b.type].gift).length, 1, n);
  assert.equal(story(w, w.T1).x, null, 'en ze komt niet terug');
});

test('de schuilplaats live: zelf besturen kan, en de uitslag telt', async () => {
  const w = await start();
  await w.go(clock + XMAS.trail.maxMs + MIN); await w.go(clock + XMAS.deer.maxMs + MIN);
  const q = story(w, w.T1); const n = w.A[0];
  w.edit(n, (s) => { s.units = { knight: 300 }; });
  await march(w, n, q.id, { knight: 300 });
  w.sql("UPDATE marches SET pref_mode = 'manual'");
  clock = w.one("SELECT arrive_at AS t FROM marches WHERE status = 'out'").t + 500;
  w.sql('UPDATE players SET last_seen = ?', clock);
  await w.cron(1);
  const b = w.one("SELECT * FROM battles WHERE target_kind = 'xmas'");
  assert.ok(b, 'er is een live slag');
  const r = await w.call('GET', `/battle?id=${b.id}`, null, w.P[n]);
  assert.equal(r.status, 200, JSON.stringify(r.data).slice(0, 200));
  clock += 40 * MIN; await w.cron();
  assert.notEqual(story(w, w.T1).status, 'camp', 'de overmacht wint');
});

test('de plek van het rendier: droog, bereikbaar en weg van het barbarenkamp', () => {
  for (let id = 1; id <= 120; id++) {
    const s = newTownState(1e12, 'greek'); ensureTerritory(s, id); startTrail(s, 1); startDeer(s, 1);
    const D = s.xm.deer; const T = territory(s.terr.seed);
    assert.ok(D.n > 0, `stad ${id}`);
    assert.ok(inTerr(Math.floor(D.x), Math.floor(D.y)) && T.tiles[tileIndex(Math.floor(D.x), Math.floor(D.y))] !== TILE.WATER);
    if (T.camp) assert.ok(Math.hypot(T.camp.x - D.x, T.camp.y - D.y) > 5);
    endDeer(s); assert.equal(s.xm.deer, null);
  }
});

test('een geschenk is geen gebouw: geen punten, geen werkplekken, geen productie, niet meegeteld', () => {
  const s = newTownState(1e12, 'greek'); ensureTerritory(s, 5);
  const was = [townScore(s), publicSummary(s).buildings, JSON.stringify(slots(s)), JSON.stringify(rates(s))];
  for (const g of GIFT_IDS) assert.ok(giveGift(s, g));
  assert.ok(!giveGift(s, GIFT_IDS[0]), 'nooit twee keer hetzelfde');
  const b = s.buildings.find((x) => x.type === GIFT_IDS[0]); const p = placeNear(s, b.type, 3, 3, b.id);
  doMove(s, b.id, p.x, p.y, 0);
  assert.ok(!canPlaceAt(s, 'house', p.x, p.y), 'op die tegel kan niets anders meer staan');
  assert.deepEqual([townScore(s), publicSummary(s).buildings, JSON.stringify(slots(s)), JSON.stringify(rates(s))], was);
  advance(s, s.t + 3600000, 1);
});

test('beelden: elk geschenk en elke stand van de schuilplaats is een eigen model', () => {
  const sig = (s) => s.prims.map((p) => `${p.t}${p.bb.map((v) => v.toFixed(3)).join()}`).join('|');
  const all = [...GIFT_IDS.map((g) => sig(build(g, 1))), ...[4, 3, 2, 1, 0, 14, 12, 11, 20].map((v) => sig(propScene('xhide', v))), sig(propScene('xdeer', 0)), sig(propScene('xdeer', 1)), sig(propScene('xsleigh', 0))];
  assert.equal(new Set(all).size, all.length);
  for (const g of GIFT_IDS) { const b = build(g, 1).prims.reduce((a, p) => [Math.min(a[0], p.bb[0]), Math.min(a[1], p.bb[1]), Math.max(a[2], p.bb[3]), Math.max(a[3], p.bb[4])], [9, 9, -9, -9]); assert.ok(b.every((v) => Math.abs(v) < 0.7), `${g} past op één tegel: ${b}`); }
});

test('op je gemak: tijd genoeg voor de schuilplaats, en een clanuitdaging of heuvelstad gaat voor in de balk', async () => {
  const U = await import('../public/js/ui.js'); const DAY = 24 * H;
  assert.ok(XMAS.days * DAY - XMAS.trail.maxMs - XMAS.deer.maxMs >= 9 * DAY, 'minstens 9 dagen voor de schuilplaats, ook als niemand zich haast');
  const first = (cur, hill = null) => U.xmasFirst({ data: { quests: cur && { cur: cur.map((status) => ({ status })) }, hill } });
  assert.equal(first(null), true); assert.equal(first(['done']), true);
  assert.equal(first([], { monument: true }), true, 'er is nog geen heuvelstad in zicht');
  assert.equal(first(['open']), false, 'aangekondigd: dan stuur je je leger al naar de vallei');
  assert.equal(first(['active']), false); assert.equal(first([], { id: 3 }), false); assert.equal(first([], { next: 5 }), false);
});

test('het rendier kost geen soldaten: gewonnen, verloren, teruggetrokken of gesplitst', () => {
  const setup = (units) => { const s = newTownState(clock, 'greek'); ensureTerritory(s, 5); s.units = { ...units }; startTrail(s, 1); startDeer(s, 1); return s; };
  const all = (s) => ['sword', 'archer'].reduce((a, k) => a + (s.units[k] || 0) + s.field.reduce((b, g) => b + (g.units[k] || 0), 0), 0);
  const until = (s, ok) => { for (let i = 0; i < 4000 && !ok(); i++) advance(s, s.t + 1000, 1); assert.ok(ok(), 'gebeurde niet'); };
  const go = (s, units) => { doFieldSend(s, { units }, null, null, { type: 'deer' }, s.t); until(s, () => (s.terr.fights || []).length > 0); };
  const over = (s) => !s.terr.fights.some((f) => f.a.length);
  // gewonnen, met gevallenen
  let s = setup({ sword: 8 }); s.xm.deer.n = 20; go(s, { sword: 8 }); until(s, () => over(s));
  assert.ok(s.xm.deer.free, 'vrij'); assert.equal(all(s), 8); assert.ok(s.field[0].hp.sword.some((h) => h < UNITS.sword.hp), 'er zijn gewonden');
  assert.match(s.terr.log.at(-1).text, /verloor niemand/);
  // verloren: iedereen gaat gewond naar huis, de verslagen barbaren blijven weg
  s = setup({ sword: 4, archer: 3 }); s.xm.deer.n = 30; go(s, { sword: 4, archer: 3 }); until(s, () => over(s));
  assert.ok(!s.xm.deer.free && s.xm.deer.n <= 30); assert.equal(all(s), 7); assert.equal(s.field[0].order.type, 'home');
  until(s, () => !s.field.length); assert.deepEqual([s.units.sword, s.units.archer], [4, 3]);
  // teruggetrokken of gesplitst terwijl er al gevallen zijn
  for (const split of [false, true]) {
    s = setup({ sword: 12 }); s.xm.deer.n = 30; go(s, { sword: 12 });
    until(s, () => s.terr.fights[0].lost);
    const g = s.field[0];
    if (split) doFieldSplit(s, g.id, { sword: 2 }, { x: g.x1 - 2, y: g.y1 }, null, s.t); else doFieldOrder(s, g.id, null, { type: 'home' }, s.t);
    assert.equal(all(s), 12, split ? 'gesplitst' : 'teruggetrokken');
    until(s, () => over(s)); assert.equal(all(s), 12);
  }
});

test('het nieuwsartikel wacht tot het verhaal aanstaat', async () => {
  const N = await import('../public/js/updates.js'); const has = () => N.visibleUpdates(0).some((u) => u.xmas);
  N.newsOptions({ xmas: 0 }); assert.equal(has(), false); N.newsOptions({ xmas: 1 }); assert.equal(has(), true); N.newsOptions({ xmas: 2 }); assert.equal(has(), true);
});

test('schermen: in elk hoofdstuk een balk, een kaartje, het verhaal en een knop om iets te doen', async () => {
  const U = await import('../public/js/ui.js'); const X = await import('../public/js/xmasui.js');
  const live = newTownState(clock, 'greek'); ensureTerritory(live, 5); live.units = { spear: 40, sword: 10 };
  const crew = [1, 2, 3, 4].map((id) => ({ id, name: id === 2 ? '<b>Bert' : `S${id}`, got: id, deer: id > 1, lock: id > 2, part: 0.03 }));
  const app = (o) => ({ live, canAct: true, offset: 0, now: () => clock, data: { me: { id: 1, teamId: 1 }, team: { id: 1, name: 'A', color: '#b33' }, world: { ended: null, speed: 1 }, town: { x: 1, y: 1 }, marches: [], xmas: { id: 1, crew, need: 12, got: 7, until: clock + 1e6, endAt: clock + 1e8, x: 9, y: 9, units: { spear: 30 }, start: 60, free: 3, gift: null, ...o } } });
  startTrail(live, 1); let h = X.xmasCardHtml(app({ status: 'trail' }), live); assert.match(h, /data-action="harvest"/); assert.match(X.xmasBarHtml(app({ status: 'trail' })).html, /7 van 12/);
  startDeer(live, 1); h = X.xmasCardHtml(app({ status: 'deer' }), live); assert.match(h, /data-action="xmasDeer"/); assert.ok(countUnits(X.deerTeam(live)) > live.xm.deer.n);
  for (const status of ['camp', 'cage']) { h = X.xmasPanelHtml(app({ status })); assert.match(h, /data-action="xmasSend"/); assert.match(X.xmasSendHtml(app({ status }), live), /data-action="dosend"/); assert.ok(X.xmasSummaryHtml(app({ status }), live, { spear: 6 }).includes('Aankomst')); }
  giveGift(live, 'giftbread'); h = X.xmasHtml(app({ status: 'done', gift: 'giftbread' }), live); assert.match(h, /Peperkoekhuis/); assert.match(h, /data-film="kerstman-bevrijd"/); assert.match(h, /data-action="placeNext"/); assert.equal(X.xmasBarHtml(app({ status: 'done' })), null);
  for (const status of ['trail', 'deer', 'camp', 'cage', 'done', 'lost']) { h = X.xmasHtml(app({ status }), live); assert.ok(!h.includes('undefined') && !h.includes('NaN') && !h.includes('<b>Bert'), status); }
  assert.ok(!U.grewHtml(live, '#b33').includes('Peperkoek'), 'een geschenk is geen gebouw dat groter werd');
});
