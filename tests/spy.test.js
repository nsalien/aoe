// Verkennen met dobbelstenen en spionnenvangers (docs/verkennen.md): de regel zelf, niemand ziet verkenners komen, de rapporten en de foto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { setDice } from '../functions/lib/game.js';
import { botEconomy } from '../functions/lib/botbrain.js';
import { spyDuel, spyOdds, resolveBattle } from '../public/shared/battle.js';
import { ARMY_UNITS, MARCH_UNITS, FIELD_UNITS, UNITS, CATCHERS, CIV_IDS, unitName, catcherWord, campUnits } from '../public/shared/rules.js';
import { newTownState, ensureTerritory, advance, checkTrain, doTrain, doFieldSend } from '../public/shared/sim.js';
import { photoState, photoTown } from '../public/shared/photo.js';
import { figureScene } from '../public/js/figmodels.js';
import { soldierOpts } from '../public/js/troops.js';

const seq = (list) => { let i = 0; return () => { assert.ok(i < list.length, 'niet meer worpen dan verwacht'); return list[i++]; }; };

test('dobbelen: het voorbeeld van de gebruiker, worp voor worp, en bij gelijk wint de vanger', () => {
  const r = spyDuel(2, 2, seq([2, 5, 4, 1, 6, 3]));
  assert.deepEqual(r, { success: true, left: 1, guards: 0, rolls: [[2, 5], [4, 1], [6, 3]] });
  assert.deepEqual(spyDuel(1, 1, seq([4, 4])), { success: false, left: 0, guards: 1, rolls: [[4, 4]] }, 'gelijk: de verdediger wint');
  assert.deepEqual(spyDuel(3, 0, seq([])), { success: true, left: 3, guards: 0, rolls: [] }, 'zonder vangers: geen worp nodig');
  assert.equal(spyDuel(0, 2, seq([])).success, false);
});

test('dobbelen: de kans in het verzendvenster klopt met de regel, en opsplitsen geeft geen voordeel', () => {
  // alle duels tellen: de verkenner wint 15 van de 36
  let w = 0; for (let x = 1; x <= 6; x++) for (let y = 1; y <= 6; y++) if (spyDuel(1, 1, seq([x, y])).success) w++;
  assert.equal(w, 15); assert.ok(Math.abs(spyOdds(1, 1) - 15 / 36) < 1e-12);
  assert.equal(spyOdds(6, 0), 1); assert.equal(spyOdds(0, 3), 0);
  // tegen een simulatie met een vaste reeks
  let q = 12345; const die = () => { q = (q * 48271) % 2147483647; return 1 + (Math.floor(q / 7) % 6); };
  for (const [a, d] of [[2, 2], [6, 5], [10, 8]]) {
    let n = 0; const N = 40000; for (let i = 0; i < N; i++) if (spyDuel(a, d, die).success) n++;
    assert.ok(Math.abs(n / N - spyOdds(a, d)) < 0.012, `${a} tegen ${d}: ${n / N} en ${spyOdds(a, d)}`);
  }
  let twice = 0; const N = 40000; for (let i = 0; i < N; i++) { const r = spyDuel(5, 6, die); if (r.success || spyDuel(5, r.guards, die).success) twice++; }
  assert.ok(Math.abs(twice / N - spyOdds(10, 6)) < 0.012, 'twee keer 5 = een keer 10');
});

test('spionnenvanger: in de kazerne, op hetzelfde moment als de verkenner in de stal, met een eigen naam en figuur per volk', () => {
  const [c, s] = [UNITS.catcher, UNITS.scout];
  assert.deepEqual([c.building, c.bl, c.age], ['barracks', 1, 2]); assert.deepEqual([s.building, s.bl, s.age], ['stable', 1, 2]);
  assert.equal(c.pop, s.pop); // (kost en duur verschillen sinds 2/1, zie hieronder)
  assert.ok(ARMY_UNITS.includes('catcher') && !MARCH_UNITS.includes('catcher') && !MARCH_UNITS.includes('scout') && !FIELD_UNITS.includes('catcher') && FIELD_UNITS.includes('scout'));
  assert.deepEqual(Object.keys(CATCHERS).sort(), [...CIV_IDS].sort());
  assert.equal(new Set(Object.values(CATCHERS).map((x) => x.look)).size, CIV_IDS.length); assert.equal(new Set(Object.values(CATCHERS).map((x) => x.name)).size, CIV_IDS.length);
  assert.equal(unitName('catcher', 'egypt'), 'Medjay'); assert.equal(unitName('catcher'), 'Spionnenvanger'); assert.equal(unitName('sword', 'egypt'), 'Zwaardvechter');
  assert.equal(catcherWord('greek', 1), 'Kryptes'); assert.equal(catcherWord('greek', 2), 'Kryptai');
  // elk figuur in elke houding die de stad gebruikt, en echt verschillend
  const size = new Set();
  for (const civ of CIV_IDS) {
    const o = soldierOpts('catcher', null, civ); assert.equal(o.look, CATCHERS[civ].look); assert.equal(o.fig, 'p');
    for (const [mode, f] of [['idle', 0], ['walk', 3], ['run', 5]]) {
      const sc = figureScene('p', { ...o, team: '#2f6fb5' }, mode, f);
      assert.ok(sc.prims.length > 100 && sc.prims.every((p) => p.bb.every(Number.isFinite)), `${o.look} ${mode}`);
      if (mode === 'idle') size.add(sc.prims.length);
    }
    // (elke figuur draagt een lantaarn: een lichtgevende vorm)
    assert.ok(figureScene('p', { ...o, team: '#2f6fb5' }, 'idle', 0).prims.some((p) => p.mat && p.mat.k === 'plain' && p.mat.c[0] > 1.2), `${o.look} heeft een lantaarn`);
  }
  assert.ok(size.size >= 6, 'geen acht keer hetzelfde figuur');
});

test('spionnenvanger: trainen kan vanaf het Bronstijdperk, en je stuurt hem nergens heen', () => {
  const now = 1.8e12; const s = newTownState(now, 'yamato'); ensureTerritory(s, 31); advance(s, now, 1);
  s.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000 };
  s.buildings.push({ id: 900, type: 'barracks', level: 1, x: 0, y: 0 });
  assert.match(checkTrain(s, 'catcher', 1), /later tijdperk/);
  s.buildings.find((b) => b.type === 'tc').level = 2;
  assert.ok(!checkTrain(s, 'catcher', 1), String(checkTrain(s, 'catcher', 1)));
  doTrain(s, 'catcher', 2, now, 1); advance(s, now + 3600000, 1);
  assert.equal(s.units.catcher, 2);
  s.units.spear = 1;
  assert.throws(() => doFieldSend(s, { units: { catcher: 1 } }, null, { x: 6, y: 20 }, null, s.t), /Kies wie/);
  assert.equal(s.units.catcher, 2);
});

// gevraagd 2/1: "Nu is het te makkelijk om snel veel verkenners aan te vallen"
test('een verkenner kost veel meer tijd, voedsel en goud dan de vanger die hem tegenhoudt', () => {
  const a = UNITS.scout; const d = UNITS.catcher;
  assert.ok(a.time >= 3 * d.time && a.cost.food > d.cost.food && a.cost.gold > 0);
});

test('in een slag doen verkenners en vangers niet mee: ze maken geen verschil en sneuvelen nooit', () => {
  const base = { attUnits: { sword: 30 }, groups: [{ key: 'home', units: { spear: 20 } }] };
  const a = resolveBattle(base);
  const b = resolveBattle({ attUnits: { sword: 30, scout: 50 }, groups: [{ key: 'home', units: { spear: 20, scout: 40, catcher: 40 } }] });
  assert.deepEqual([b.attWins, b.A, b.D, b.attLoss], [a.attWins, a.A, a.D, a.attLoss]);
  assert.deepEqual([b.attLeft.scout, b.groupsLeft[0].units.scout, b.groupsLeft[0].units.catcher], [50, 40, 40], 'iedereen leeft, ook bij wie verloor');
  for (let L = 1; L <= 5; L++) assert.ok(!campUnits(L).scout, 'rovers hebben er geen');
});

// ---------- echte routes ----------
async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:'); const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a), first: async () => raw.prepare(sql).get(...args) ?? null, all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; } };
}
// Anna (Egypte) en Dirk tegen Bert (Griekenland) en Cees
async function world() {
  const db = await memoryD1(); const env = { DB: db, ADMIN_KEY: 'k' }; const later = [];
  const call = async (method, path, body, cookie) => {
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers: { 'content-type': 'application/json', 'x-admin-key': 'k', ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) }), env, waitUntil: (p) => later.push(p) });
    while (later.length) await later.shift();
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await call('POST', '/admin/reset', { teamSize: 2, seed: 7, bots: 0, fixedClans: true, hiddenRelics: true });
  const P = {}; for (const n of ['Anna', 'Bert', 'Cees', 'Dirk']) P[n] = (await call('POST', '/register', { name: n, password: 'geheim123' })).cookie;
  const sql = (q, ...v) => db.raw.prepare(q).run(...v); const one = (q, ...v) => db.raw.prepare(q).get(...v); const all = (q, ...v) => db.raw.prepare(q).all(...v);
  const now = Date.now(); sql('UPDATE world SET start_at = ?', now - 3 * 86400000); sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  const [a, b] = all('SELECT id FROM teams ORDER BY id').map((r) => r.id);
  sql("UPDATE players SET team_id = CASE WHEN name IN ('Anna', 'Dirk') THEN ? ELSE ? END", a, b);
  sql("UPDATE towns SET state = json_set(state, '$.units.scout', 10, '$.units.sword', 20)");
  const id = (n) => one('SELECT id FROM players WHERE name = ?', n).id; const town = (n) => one('SELECT t.id FROM towns t WHERE t.player_id = ?', id(n)).id;
  sql("UPDATE towns SET state = json_set(state, '$.civ', 'egypt') WHERE id = ?", town('Anna')); sql("UPDATE towns SET state = json_set(state, '$.civ', 'greek') WHERE id = ?", town('Bert'));
  const units = (n) => JSON.parse(one('SELECT state FROM towns WHERE id = ?', town(n)).state).units;
  const set = (n, k, v) => sql(`UPDATE towns SET state = json_set(state, '$.units.${k}', ?) WHERE id = ?`, v, town(n));
  const reps = (n) => all('SELECT title, kind, data FROM reports WHERE player_id = ? ORDER BY id', id(n)).map((r) => ({ ...r, data: JSON.parse(r.data) }));
  const spy = async (k, who = 'Anna', at = 'Bert') => call('POST', '/march', { kind: 'scout', targetKind: 'town', targetId: town(at), units: { scout: k } }, P[who]);
  const land = async () => { sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'scout'", Date.now() - 60000, Date.now() - 5); await call('GET', '/state', null, P.Dirk); await call('GET', '/state', null, P.Anna); };
  const marches = async (n) => (await call('GET', '/state', null, P[n])).data.marches;
  return { db, call, P, sql, one, all, id, town, units, set, reps, spy, land, marches };
}

test('verkenners gaan niet mee met een leger, en vangers vertrekken nooit', async () => {
  const w = await world(); w.set('Anna', 'catcher', 3);
  const go = (body) => w.call('POST', '/march', body, w.P.Anna);
  const bert = { targetKind: 'town', targetId: w.town('Bert') }; const dirk = { targetKind: 'town', targetId: w.town('Dirk') };
  for (const [what, body] of [['aanval', { ...bert, kind: 'attack' }], ['versterking', { ...dirk, kind: 'support' }]]) {
    const r = await go({ ...body, units: { sword: 5, scout: 1 } });
    assert.equal(r.status, 400, what); assert.match(r.data.error, /op verkenning/);
    assert.match((await go({ ...body, units: { catcher: 1 } })).data.error, /altijd thuis/);
  }
  assert.equal((await go({ ...bert, kind: 'scout', units: { scout: 2, sword: 1 } })).status, 400);
  assert.equal((await go({ ...bert, kind: 'scout', units: { catcher: 1 } })).status, 400);
  assert.equal((await go({ ...bert, kind: 'scout', units: { scout: 11 } })).status, 400, 'niet meer dan er thuis zijn');
  assert.deepEqual(w.units('Anna'), { ...w.units('Anna'), scout: 10, sword: 20, catcher: 3 });
  assert.equal((await w.spy(4)).status, 200); assert.equal(w.units('Anna').scout, 6, 'je kiest zelf hoeveel');
});

test('de verdediger en zijn clan zien niets van een verkenning: niet heen, niet terug, niet na terugroepen, en tegemoet gaan kan niet', async () => {
  const w = await world(); setDice(() => 6);
  try {
    assert.equal((await w.spy(3)).status, 200);
    const M = w.one("SELECT * FROM marches WHERE kind = 'scout'");
    for (const n of ['Bert', 'Cees']) {
      const r = await w.call('GET', '/state', null, w.P[n]);
      assert.deepEqual(r.data.marches, [], `${n} ziet geen leger`);
      assert.ok(!JSON.stringify(r.data).includes(`"id":${M.id},"kind":"scout"`));
    }
    for (const n of ['Anna', 'Dirk']) assert.deepEqual((await w.marches(n)).map((m) => [m.kind, m.units.scout]), [['scout', 3]], `${n} wel`);
    const i = await w.call('POST', '/intercept', { march: M.id, units: { sword: 5 } }, w.P.Bert);
    assert.equal(i.status, 400); assert.equal(w.units('Bert').sword, 20);
    await w.land(); // (Bert heeft geen vangers)
    assert.equal(w.one("SELECT status FROM marches WHERE kind = 'scout'").status, 'back');
    assert.deepEqual(await w.marches('Bert'), [], 'ook niet op de terugweg');
    assert.deepEqual(w.reps('Bert'), [], 'zonder vangers hoort hij ook achteraf niets');
    // terugroepen
    w.sql('DELETE FROM marches'); await w.spy(2); const B = w.one("SELECT id FROM marches WHERE kind = 'scout'");
    assert.equal((await w.call('POST', '/march/turnback', { id: B.id }, w.P.Anna)).status, 200);
    assert.deepEqual(await w.marches('Bert'), []); assert.deepEqual(w.reps('Bert'), []);
  } finally { setDice(null); }
});

test('gelukt: overlevenden terug, alle vangers dood, een rapport met foto, en de verdediger weet niet wie het was', async () => {
  const w = await world(); w.set('Bert', 'catcher', 2); setDice(seq([2, 5, 4, 1, 6, 3]));
  try { await w.spy(2); await w.land(); } finally { setDice(null); }
  assert.deepEqual(JSON.parse(w.one("SELECT units FROM marches WHERE kind = 'scout'").units), { scout: 1 });
  assert.equal(w.units('Bert').catcher, undefined, 'de vangers zijn op'); assert.equal(w.units('Bert').scout, 10, 'zijn eigen verkenners doen niet mee');
  const [r] = w.reps('Anna'); const d = r.data;
  assert.match(r.title, /^Verkenning van /); assert.deepEqual([d.type, d.success, d.sent, d.left, d.slain, d.civ], ['scout', true, 2, 1, 2, 'greek']);
  assert.equal(d.units.sword, 20); assert.equal(d.relic, false); assert.ok(d.photo && d.photo.b.length > 1);
  const [b] = w.reps('Bert');
  assert.equal(b.title, 'Je 2 Kryptai werden dood gevonden'); assert.deepEqual([b.data.type, b.data.success, b.data.lost, b.data.left], ['scouted', true, 2, 0]);
  assert.ok(!/Anna/.test(JSON.stringify(b)), 'geen naam'); assert.equal(b.data.sent, undefined);
  assert.equal(w.one("SELECT json_extract(stats, '$.spied') AS n FROM players WHERE name = 'Anna'").n, 1, 'telt voor De Meesterspion');
});

test('mislukt: niemand keert terug, de aanvaller leert niets, de verdediger leest wie het was', async () => {
  const w = await world(); w.set('Bert', 'catcher', 3); setDice(seq([6, 1, 2, 2, 1, 6, 3, 4]));
  try { await w.spy(3); await w.land(); } finally { setDice(null); }
  assert.equal(w.one('SELECT COUNT(*) AS n FROM marches').n, 0); assert.equal(w.units('Bert').catcher, 2);
  const [r] = w.reps('Anna');
  assert.match(r.title, /^Geen verkenner keerde terug van /); assert.deepEqual(Object.keys(r.data).sort(), ['left', 'sent', 'success', 'target', 'type', 'v'], 'niets over de vangers of de stad');
  const [b] = w.reps('Bert');
  assert.equal(b.title, 'Je Kryptai vingen 3 verkenners van Anna'); assert.deepEqual([b.data.success, b.data.lost, b.data.left, b.data.attacker, b.data.sent], [false, 1, 2, 'Anna', 3]);
  assert.equal(w.one("SELECT json_extract(stats, '$.spied') AS n FROM players WHERE name = 'Anna'").n, null);
});

test('een aanval: verkenners en vangers thuis overleven, en het rapport van de aanvaller verraadt ze niet', async () => {
  const w = await world(); w.set('Bert', 'catcher', 4); w.set('Anna', 'sword', 300);
  const r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town('Bert'), units: { sword: 300 }, mode: 'auto' }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  w.sql("UPDATE marches SET depart_at = ?, arrive_at = ?", Date.now() - 60000, Date.now() - 5);
  await w.call('GET', '/state', null, w.P.Anna);
  assert.equal(w.units('Bert').sword || 0, 0, 'zijn leger is verslagen'); assert.equal(w.units('Bert').catcher, 4); assert.equal(w.units('Bert').scout, 10);
  const d = w.reps('Anna')[0].data;
  assert.equal(d.type, 'battle'); assert.ok(!d.defUnits.catcher && !d.defUnits.scout);
});

test('verkenners die nog bij een oud leger of bij een clanlid zaten, vechten niet mee en komen terug', async () => {
  const w = await world();
  await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town('Bert'), units: { sword: 1 }, mode: 'auto' }, w.P.Anna);
  w.sql("UPDATE marches SET units = '{\"sword\":1,\"scout\":3}', depart_at = ?, arrive_at = ?", Date.now() - 60000, Date.now() - 5);
  w.sql("INSERT INTO support (player_id, from_town, host_town, units) VALUES (?, ?, ?, '{\"scout\":5}')", w.id('Cees'), w.town('Cees'), w.town('Bert'));
  await w.call('GET', '/state', null, w.P.Anna);
  const m = w.one("SELECT * FROM marches WHERE kind = 'attack'");
  assert.ok(m && m.status === 'back', 'het leger verloor, maar de verkenners keren terug'); assert.equal(JSON.parse(m.units).scout, 3); assert.ok(!JSON.parse(m.units).sword);
  assert.deepEqual(JSON.parse(w.one('SELECT units FROM support').units), { scout: 5 });
});

test('roverskamp: verkennen lukt altijd, met één verkenner', async () => {
  const w = await world(); const c = w.one('SELECT id FROM camps ORDER BY level DESC LIMIT 1');
  assert.equal((await w.call('POST', '/march', { kind: 'scout', targetKind: 'camp', targetId: c.id, units: { scout: 1 } }, w.P.Anna)).status, 200);
  await w.land();
  const [r] = w.reps('Anna'); assert.deepEqual([r.data.success, r.data.left], [true, 1]); assert.ok(r.data.units.spear > 0 && !r.data.photo);
});

test('de foto: enkel wat je van buitenaf ziet, klein, en de browser maakt er weer dezelfde stad van', () => {
  const now = 1.8e12; const s = newTownState(now, 'greek'); ensureTerritory(s, 77); advance(s, now, 1);
  s.units = { spear: 12, catcher: 3 }; s.res.gold = 4321; s.tradeAt = { 5: now }; s.queues = { barracks: [{ unit: 'spear', n: 2, done: 0, start: now, dur: 1e9 }] };
  s.terr.dep.g1 = 17; s.builds = [{ bid: s.buildings[0].id, to: 2, start: now - 1000, end: now + 3000 }]; s.walls = [100, 101]; s.gates = [102, 103]; s.research = { id: 'x', start: 0, end: 9 };
  const p = photoState(s, 77, '#123456'); const txt = JSON.stringify(p);
  assert.deepEqual(Object.keys(p).sort(), ['b', 'boats', 'civ', 'cl', 'color', 'g', 'j', 'lots', 'seed', 't', 'v', 'w']);
  for (const no of ['4321', 'spear', 'catcher', 'tradeAt', 'queues', 'research', String(now + 3000), 'villagers', 'dep', 'camp']) assert.ok(!txt.includes(no), no);
  assert.ok(txt.length < 4000);
  const t = photoTown(JSON.parse(txt));
  assert.deepEqual(t.buildings.map((b) => [b.id, b.type, b.level, b.x ?? null]), s.buildings.map((b) => [b.id, b.type, b.level, b.x ?? null]));
  assert.deepEqual([t.walls, t.gates, t.civ], [s.walls, s.gates, 'greek']);
  const j = t.builds[0]; assert.equal(Math.round((100 * (t.t - j.start)) / (j.end - j.start)), 25, 'de bouwwerf staat even ver');
  assert.deepEqual(t.units, {}); assert.equal(t.terr.camp.down > now, true);
});

test('computerspelers houden enkele spionnenvangers thuis', () => {
  const now = 1.8e12; const s = newTownState(now, 'turks'); ensureTerritory(s, 12); advance(s, now, 1); s.bot = { tier: 'gemiddeld', v: 2 };
  for (let h = 0; h < 24 * 5 && !(s.units.catcher >= 3); h++) { advance(s, now + h * 3600000, 1); botEconomy(s, 1, { lvl: 2 }); }
  assert.ok(s.units.catcher >= 3, `vangers: ${s.units.catcher}`);
  for (let h = 120; h < 140; h++) { advance(s, now + h * 3600000, 1); botEconomy(s, 1, { lvl: 2 }); }
  assert.equal(s.units.catcher, 3, 'niet meer dan nodig');
});
