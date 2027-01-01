// De automatische slag: alles wat de verdediging (en de aanval) heeft, telt mee, ook als een live slag verlaten wordt;
// en de computer leidt zijn leger verstandig (geen lokaas, niet stilstaan onder vuur, een uitval opvangen).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { restCtx } from '../functions/lib/game.js';
import { resolveBattle, fateOf, lossSpread } from '../public/shared/battle.js';
import { newTownState, effectiveWall, towerDefense, townBaseDef, bLevel, raidDefense } from '../public/shared/sim.js';
import { UNITS, COMBAT, campBaseDef, campNow, rivalEdge, unitValue } from '../public/shared/rules.js';
import { tileIndex } from '../public/shared/territory.js';
import { hitDamage } from '../public/shared/skirmish.js';
import { createBattle, stepTo, battleOutcome, replayBattle, calibrate, membersMap, giveOrder, FB, FATE, aliveN } from '../public/shared/fieldbattle.js';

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

// een stad met een ring van muren (een poort per kant) en torens; walls = niveau van de stadsmuur (0 = geen muur)
function town({ walls = 3, towers = 2, tc = 3 } = {}) {
  const s = newTownState(0, 'greece');
  s.buildings[0].level = tc;
  s.buildings.find((b) => b.type === 'wall').level = walls;
  let id = 10;
  const list = [['house', 1, 1, 2], ['barracks', 3, 8, 2]];
  if (towers >= 1) list.push(['tower', 0, 10, 2]);
  if (towers >= 2) list.push(['tower', 11, 0, 2]);
  for (const [type, x, y, level] of list) s.buildings.push({ id: id++, type, x, y, level });
  s.walls = []; s.gates = [];
  if (walls) {
    for (let i = -2; i <= 13; i++) for (const j of [-2, 13]) (i === 6 ? s.gates : s.walls).push(tileIndex(i, j));
    for (let j = -1; j <= 12; j++) for (const i of [-2, 13]) (j === 6 ? s.gates : s.walls).push(tileIndex(i, j));
  }
  return s;
}
const siege = (att, def, opt = {}, extra = {}) => createBattle({
  kind: 'town', att, defGroups: [{ key: 'home', units: def }], town: town(opt), townId: 7, dir: { x: -1, y: 0.1 }, aiAtt: true, aiDef: true, now: 0, ...extra,
});
const center = (list) => ({ x: list.reduce((a, u) => a + u.x, 0) / list.length, y: list.reduce((a, u) => a + u.y, 0) / list.length });

test('automatisch: de rest van een verlaten slag telt de muur (met bres: open) en enkel de torens die nog staan', () => {
  const s = town({ walls: 4, towers: 2 });
  const ctx = { wall: effectiveWall(s), towerDef: towerDefense(s), baseDef: townBaseDef(s), defSmithy: 2, defTech: { drill: 1 }, attSmithy: 1, attTech: { warcry: 1 } };
  const st = createBattle({ kind: 'town', att: { sword: 20, ram: 2 }, defGroups: [{ key: 'home', units: { spear: 10 } }], town: s, townId: 7, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0 });
  // niets gebeurd: alles telt zoals in een gewone automatische slag
  assert.deepEqual(restCtx(ctx, st), ctx);
  // een bres: de muur is open (30%, zoals een muur die niet rondom staat); één van de twee torens gesloopt
  st.walls.find((w) => !w.g).hp = 0;
  st.units.find((u) => u.k === 'tower').hp = 0;
  const r = restCtx(ctx, st);
  assert.equal(r.wall, Math.round(4 * 3) / 10);
  assert.equal(r.towerDef, Math.round(ctx.towerDef / 2));
  assert.equal(r.baseDef, ctx.baseDef); assert.deepEqual(r.defTech, ctx.defTech); assert.equal(r.attSmithy, 1);
  // een roverskamp of open veld: geen muur of torens
  assert.deepEqual(restCtx({ baseDef: campBaseDef(3), attTech: { warcry: 1 } }, st), { baseDef: campBaseDef(3), attTech: { warcry: 1 } });
});

test('automatisch: een overval van de barbaren telt ook het onderzoek van de stad (kokende pek, torenkruisbogen, ...)', () => {
  const s = town({ walls: 3, towers: 2 });
  s.tech = { pitch: 1, xbow: 1, shieldwall: 1 };
  const d = raidDefense(s);
  assert.deepEqual(d.defTech, s.tech);
  assert.equal(d.wall, effectiveWall(s)); assert.equal(d.towerDef, towerDefense(s)); assert.equal(d.baseDef, townBaseDef(s)); assert.equal(d.defSmithy, bLevel(s, 'smithy'));
  const groups = [{ key: 'home', units: { spear: 6, archer: 4 } }];
  const plain = resolveBattle({ ...d, defTech: null, attUnits: { barbarian: 40 }, groups });
  const tech = resolveBattle({ ...d, attUnits: { barbarian: 40 }, groups });
  assert.ok(tech.D > plain.D, 'het onderzoek maakt de verdediging sterker');
});

test('automatisch: wie een live slag verlaat, krijgt de rest uitgerekend mét torens, dorpelingen en onderzoek; tegen rovers telt je onderzoek', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json() };
  };
  const reg = async (name, civ) => {
    const res = await handle({ request: new Request('http://x/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, password: 'geheim123', civ }) }), env });
    return { cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7, bots: 0 })).status, 200);
  const a = await reg('Anna', 'egypt'); await reg('Bert', 'greek'); const c = await reg('Cees', 'persia');
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  const bert = one("SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Bert'").id;
  const anna = one("SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Anna'").id;
  sql("UPDATE towns SET state = json_set(state, '$.units.sword', 30, '$.tech', json('{\"warcry\":1}')) WHERE id = ?", anna);
  // Bert: 25 speerdragers, twee torens (niveau 3) en krijgsdrill
  sql(`UPDATE towns SET state = json_set(state, '$.units.spear', 25, '$.tech', json('{"drill":1}'),
    '$.buildings[#]', json('{"id":901,"type":"tower","x":0,"y":10,"level":3}'), '$.buildings[#]', json('{"id":902,"type":"tower","x":11,"y":0,"level":3}')) WHERE id = ?`, bert);
  const bs = JSON.parse(one('SELECT state FROM towns WHERE id = ?', bert).state);
  const ctx = { attSmithy: 0, defSmithy: bLevel(bs, 'smithy'), wall: effectiveWall(bs), towerDef: towerDefense(bs), baseDef: townBaseDef(bs), attTech: { warcry: 1 }, defTech: bs.tech, edge: rivalEdge('egypt', bs.civ) };
  const expect = resolveBattle({ ...ctx, attUnits: { sword: 30 }, groups: [{ key: 'home', units: { spear: 25 } }] });
  const stripped = resolveBattle({ attUnits: { sword: 30 }, groups: [{ key: 'home', units: { spear: 25 } }] });
  assert.equal(stripped.attWins, true, 'zonder torens, dorpelingen en onderzoek zou Anna winnen');
  assert.equal(expect.attWins, false, 'met alles erbij houdt Bert stand');
  // Anna valt aan en bestuurt zelf; Bert is offline (de computer verdedigt); daarna kijkt niemand meer
  let r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { sword: 30 }, mode: 'manual' }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql("UPDATE players SET last_seen = 0 WHERE name = 'Bert'");
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'attack'", Date.now() - 600000, Date.now() - 1000);
  await call('GET', '/state', null, a.cookie);
  const bt = one("SELECT * FROM battles WHERE target_kind = 'town'");
  assert.ok(bt, 'Anna bestuurt zelf');
  // de aankomst bouwt het slagveld niet zelf op (zwaar): dat doet de peiling van de slag (de browser opent ze meteen)
  assert.equal(bt.status, 'choose');
  assert.ok(bt.choose_until <= Date.now(), 'de slag begint meteen');
  assert.equal((await call('GET', `/battle?id=${bt.id}`, null, a.cookie)).data.battle.status, 'live');
  sql('UPDATE battles SET updated_at = ?', Date.now() - FB.staleMs - 1000);
  sql("UPDATE players SET last_seen = 0 WHERE name = 'Anna'");
  await call('GET', '/state', null, c.cookie);
  assert.equal(one('SELECT status FROM battles WHERE id = ?', bt.id).status, 'done');
  const rep = JSON.parse(one("SELECT data FROM reports WHERE kind = 'defense' ORDER BY id DESC LIMIT 1").data);
  assert.equal(rep.live, true);
  assert.equal(rep.attWins, expect.attWins, 'verlaten = de rest automatisch, met de hele verdediging');
  assert.deepEqual(rep.defLost, expect.groupsLost[0].units);
  // een roverskamp, automatisch: Anna's strijdkreet telt mee (zoals in de live slag)
  sql('DELETE FROM marches'); sql('DELETE FROM battles');
  sql("UPDATE towns SET state = json_set(state, '$.units.sword', 30) WHERE id = ?", anna);
  const camp = one('SELECT id, level, state FROM camps ORDER BY id LIMIT 1');
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp.id, units: { sword: 30 } }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql('UPDATE players SET last_seen = 0');
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'attack'", Date.now() - 600000, Date.now() - 1000);
  await call('GET', '/state', null, c.cookie);
  const crep = JSON.parse(one("SELECT data FROM reports WHERE kind = 'attack' ORDER BY id DESC LIMIT 1").data);
  assert.equal(crep.camp, true);
  // het kamp zoals het was bij aankomst (het groeit met de tijd)
  const cn = campNow(camp.level, JSON.parse(camp.state), Date.now() - 1000, 1);
  const cu = cn.units;
  assert.deepEqual(crep.defUnits, cu);
  const want = resolveBattle({ attUnits: { sword: 30 }, attTech: { warcry: 1 }, baseDef: cn.def, groups: [{ key: 'camp', units: cu }] });
  assert.equal(crep.A, want.A, 'aanvalskracht met onderzoek');
  assert.equal(crep.D, want.D);
  assert.ok(crep.A > resolveBattle({ attUnits: { sword: 30 }, baseDef: cn.def, groups: [{ key: 'camp', units: cu }] }).A);
});

test('computer: na een bres rijden rammen niet tussen de verdedigers door naar het plein (geen lokaas)', () => {
  const st = siege({ sword: 8, archer: 2, rider: 2, ram: 2 }, { spear: 20 }, { walls: 1, towers: 0 });
  let breach = null; let far = -Infinity;
  for (let t = 1000; t <= 200000 && st.over == null; t += 1000) {
    stepTo(st, t);
    if (breach == null && st.walls.some((w) => w.hp <= 0)) breach = t;
    if (breach == null) continue;
    const defenders = st.units.some((u) => u.s === 1 && u.hp > 0 && u.k !== 'tower' && st.regs[u.sq - 1].st !== 'rout');
    for (const u of st.units) if (u.k === 'ram' && u.hp > 0 && defenders) far = Math.max(far, -((u.x - st.plaza.x) * st.dir.x + (u.y - st.plaza.y) * st.dir.y));
  }
  assert.ok(breach != null, 'de rammen sloegen een bres');
  assert.ok(far < -4, `rammen blijven bij de muur zolang er verdedigers zijn (${far.toFixed(1)})`);
  assert.equal(battleOutcome(st).attWins, false, '20 speerdragers achter een muur houden 8 zwaardvechters, 2 ruiters en 2 boogschutters tegen');
});

test('computer: wie op de bres wacht, staat buiten bereik van de schutters op de muur en de torens', () => {
  const st = siege({ sword: 36, ram: 2 }, { hoplite: 17, peltast: 12 }, { walls: 3, towers: 1 });
  const swords0 = 36;
  let waited = 0; let left = swords0;
  for (let t = 1000; t <= 120000 && st.over == null; t += 500) {
    stepTo(st, t);
    // (zijn de rammen gesneuveld, dan hakken ze zelf op de muur: dan wachten ze niet meer)
    if (st.walls.some((w) => w.hp <= 0) || st.regs.some((r) => r.s === 0 && r.k === 'sword' && r.st === 'wall')) break;
    if (st.phase === 'battle') waited = t;
    left = st.units.filter((u) => u.s === 0 && u.k === 'sword' && u.hp > 0).reduce((a, u) => a + aliveN(u), 0);
  }
  assert.ok(waited > 15000, 'er was een tijd te wachten');
  assert.ok(left >= swords0 - 1, `voor de bres sneuvelde (bijna) niemand die stond te wachten (${swords0 - left})`);
});

test('computer: een uitval van de verdediger wordt opgevangen door wie op de bres wacht', () => {
  const st = siege({ sword: 24, ram: 3 }, { spear: 12, archer: 4 }, { walls: 3, towers: 0 }, { aiDef: false });
  giveOrder(st, 1, null, { ready: true });
  stepTo(st, 15000);
  // de verdediger stuurt zijn speerdragers door de poort naar de rammen
  const M = membersMap(st);
  const rams = st.units.filter((u) => u.k === 'ram' && u.hp > 0);
  const ids = st.units.filter((u) => u.s === 1 && u.k === 'spear').map((u) => u.id);
  const rc = center(rams);
  giveOrder(st, 1, ids, { x: rc.x + st.dir.x * 0.5, y: rc.y + st.dir.y * 0.5 });
  const waiting = st.regs.filter((r) => r.s === 0 && r.k === 'sword' && r.st === 'hold');
  assert.ok(M.size > 0 && waiting.length, 'de zwaardvechters wachten op de bres');
  let met = false;
  for (let t = 15500; t <= 70000 && st.over == null; t += 500) {
    stepTo(st, t);
    if (st.walls.some((w) => w.hp <= 0)) break;
    if (st.regs.some((r) => r.s === 0 && r.k === 'sword' && r.st === 'attack')) met = true;
  }
  assert.ok(met, 'de zwaardvechters vallen de uitval aan');
  const spears = st.units.filter((u) => u.s === 1 && u.k === 'spear' && u.hp > 0).reduce((a, u) => a + aliveN(u), 0);
  assert.ok(spears < 12, 'en de uitval kost de verdediger soldaten');
});

test('replay: rammen die moeten sneuvelen, worden vernietigd zonder het laatste vangnet', () => {
  const s = town({ walls: 5, towers: 0, tc: 5 });
  const att = { hoplite: 24, camel: 24, ram: 3 }; const def = { lionguard: 28, priest: 16 };
  const groups = [{ key: 'home', units: def }];
  const rb = resolveBattle({ attUnits: att, groups, wall: effectiveWall(s), towerDef: towerDefense(s), baseDef: townBaseDef(s) });
  assert.equal(rb.attWins, false); assert.equal(rb.attLeft.ram, 0);
  const view = { seed: 7, civ: s.civ, buildings: s.buildings.map((b) => ({ id: b.id, type: b.type, x: b.x, y: b.y, level: b.level })), walls: s.walls, gates: s.gates, cl: [], lots: [] };
  const rec = { kind: 'town', att, defGroups: groups, view, dir: { x: -1, y: 0.1006 }, side: { att: {}, def: {} }, fate: fateOf(rb, groups) };
  const st = replayBattle(rec, calibrate(rec));
  stepTo(st, FATE.end + 60000);
  assert.equal(battleOutcome(st).attWins, false);
  assert.ok((st.n - st.ph1) * FB.tick < FATE.end, 'zonder het laatste vangnet');
  assert.ok(!st.fate.settled, 'niemand bezweek "aan zijn wonden"');
  assert.equal(st.units.filter((u) => u.k === 'ram' && u.hp > 0).length, 0);
});

// ---------- soort tegen soort (gevraagd 22/12: "juist rekening houden met wie sterk is tegen wie, ook bij gemengde legers") ----------
const auto = (att, def, o = {}) => resolveBattle({ attUnits: att, groups: [{ key: 'home', units: def }], ...o });
const odds = (b) => b.A / Math.max(1, b.D);

test('automatisch: wie sterk is tegen wie, beslist, niet het hoogste totaal', () => {
  // dezelfde 200 speerdragers: 9.000 waard tegen ridders, 4.000 tegen zwaardvechters met evenveel aanvalskracht
  const k = auto({ knight: 100 }, { spear: 200 }); const s = auto({ sword: 219 }, { spear: 200 });
  assert.deepEqual([k.A, k.D, k.attWins], [7000, 9000, false]);
  assert.deepEqual([s.A, s.D, s.attWins], [7008, 4000, true]);
  // een gemengde aanval: elke soort levert haar deel. Net niet de helft + net niet de helft = verloren, net wel = gewonnen
  const need = { knight: 9000 / 70, sword: 4000 / 32 };
  const mix = (f, g) => auto({ knight: Math.round(need.knight * f), sword: Math.round(need.sword * g) }, { spear: 200 }).attWins;
  for (const f of [0.25, 0.5, 0.75]) { assert.equal(mix(f, 0.97 - f), false); assert.equal(mix(f, 1.03 - f), true); }
});

test('automatisch: extra troepen maken een leger nooit zwakker (ook geen verkenners of belegeringstuig)', () => {
  // zo ging het mis met gemiddelden: 20 speerdragers erbij en de ridders verloren, 40 verkenners erbij en de verdediger verloor
  assert.equal(auto({ knight: 100 }, { archer: 580 }).attWins, true);
  assert.equal(auto({ knight: 100, spear: 20 }, { archer: 580 }).attWins, true);
  assert.equal(auto({ camel: 60 }, { spear: 79 }).attWins, false);
  assert.equal(auto({ camel: 60 }, { spear: 79, scout: 40 }).attWins, false);
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  // zonder olifanten en priesters: hun angst en moed hangen af van hun aandeel in het leger
  const kinds = Object.keys(UNITS).filter((k) => !UNITS[k].wild && !UNITS[k].fear && !UNITS[k].support && !UNITS[k].noble && k !== 'villager');
  const army = () => { const o = {}; for (let i = 0; i < 1 + Math.floor(rnd() * 4); i++) o[pick(kinds)] = 1 + Math.floor(rnd() * 120); return o; };
  const sides = [{}, { wall: 4, towerDef: 900, baseDef: 500 }, { attTech: { shieldwall: 1, firearrows: 1, flank: 1 }, defTech: { drill: 1, xbow: 1 }, towerDef: 300, baseDef: 200 }];
  for (let i = 0; i < 4000; i++) {
    const a = army(); const d = army(); const o = pick(sides); const k = pick(kinds); const n = 1 + Math.floor(rnd() * 60);
    const b = auto(a, d, o); if (b.A < 100) continue;
    const more = auto({ ...a, [k]: (a[k] || 0) + n }, d, o); const held = auto(a, { ...d, [k]: (d[k] || 0) + n }, o);
    const what = `${n} ${k} bij ${JSON.stringify(a)} tegen ${JSON.stringify(d)}`;
    assert.ok(odds(more) >= odds(b) * 0.995 && (more.attWins || !b.attWins), `aanvaller: ${what}`);
    assert.ok(odds(held) <= odds(b) * 1.005 && (b.attWins || !held.attWins), `verdediger: ${what}`);
  }
});

test('automatisch: stormrammen tellen enkel tegen muren, niet tegen soldaten; katapulten vechten wel', () => {
  // aanvallen: rammen alleen verliezen altijd en doden niemand
  const r = auto({ ram: 22 }, { spear: 40 });
  assert.equal(r.attWins, false); assert.equal(r.A, 0); assert.deepEqual(r.groupsLeft[0].units, { spear: 40 });
  assert.equal(auto({ ram: 50 }, {}, { baseDef: 300 }).attWins, false);
  // erbij in open veld: geen verschil in kracht
  const a = auto({ sword: 50 }, { spear: 40 }); const b = auto({ sword: 50, ram: 10 }, { spear: 40 });
  assert.deepEqual([b.A, b.D], [a.A, a.D]);
  // verdedigen: thuis tellen ze niet mee
  assert.equal(auto({ sword: 50 }, { spear: 40, ram: 30 }).D, a.D);
  // tegen een muur wel: elke ram heft een niveau op
  const w = { wall: 3, baseDef: 300 };
  const no = auto({ sword: 100 }, { spear: 60 }, w); const yes = auto({ sword: 100, ram: 3 }, { spear: 60 }, w);
  assert.equal(yes.wallEff, 0); assert.ok(yes.A > no.A && yes.D < no.D);
  // een katapult vecht wel
  assert.equal(auto({ catapult: 10 }, { spear: 5 }).A, 10 * UNITS.catapult.atk);
  assert.ok(auto({ sword: 50 }, { spear: 40, catapult: 10 }).D > a.D);
  // in je eigen gebied raakt een ram ook niemand
  assert.equal(hitDamage('ram', 'barbarian'), 0); assert.ok(hitDamage('catapult', 'barbarian') > 0);
});

test('automatisch: enkel soldaten zijn bang voor olifanten, nooit torens en muren; ook als de olifanten verdedigen', () => {
  const stad = { towerDef: 1200, baseDef: 700, wall: 3 };
  // een stad zonder leger: even sterk tegen olifanten als tegen even sterke andere ruiters (tot 22/12 30% zwakker)
  assert.equal(auto({ elephant: 30 }, {}, stad).D, auto({ firelancer: 30 }, {}, stad).D);
  // soldaten wel: 40 speerdragers verdedigen 30% minder tegen enkel olifanten; katapulten niet; met priesters niet
  assert.equal(auto({ elephant: 30 }, { spear: 40 }).D, Math.round(40 * UNITS.spear.def.cav * 0.7));
  assert.equal(auto({ elephant: 30 }, { catapult: 40 }).D, 40 * UNITS.catapult.def.cav);
  assert.ok(auto({ elephant: 30 }, { spear: 40, priest: 2 }).D > 40 * UNITS.spear.def.cav);
  // verdedigende olifanten maken de aanvallers bang, volgens hun aandeel in de verdediging; priesters nemen dat weg
  assert.equal(auto({ sword: 60 }, { elephant: 20 }).A, Math.round(60 * UNITS.sword.atk * 0.7));
  const one = auto({ sword: 60 }, { elephant: 1 }, stad).A / auto({ sword: 60 }, {}, stad).A;
  assert.ok(one < 1 && one > 0.97, `één olifant achter torens: ${one}`);
  assert.ok(auto({ sword: 60, priest: 3 }, { elephant: 20 }).A > 60 * UNITS.sword.atk);
  assert.equal(auto({ catapult: 20 }, { elephant: 20 }).A, 20 * UNITS.catapult.atk, 'belegeringstuig is niet bang');
});

test('automatisch: speerdragers hebben ook als aanvaller voordeel tegen ruiters, en enkel tegen ruiters', () => {
  // +80% aanval tegen elke soort ruiter; tegen voetvolk en schutters niets
  const cavA = Math.round(1200 * (1 + UNITS.spear.antiCav)); assert.equal(cavA, 2160);
  for (const k of ['rider', 'knight', 'chariot', 'camel', 'firelancer']) assert.equal(auto({ spear: 100 }, { [k]: 20 }).A, cavA, k);
  // ook tegen olifanten, maar daar zijn de speerdragers bang voor (-30%)
  assert.equal(auto({ spear: 100 }, { elephant: 20 }).A, Math.round(cavA * (1 - UNITS.elephant.fear)));
  for (const k of ['spear', 'sword', 'archer', 'yabusame']) assert.equal(auto({ spear: 100 }, { [k]: 20 }).A, 1200, k);
  assert.equal(auto({ spear: 140 }, { knight: 60 }).attWins, true);
  // gemengde verdediging: ergens tussenin, en nooit tegen torens
  const mix = auto({ spear: 100 }, { knight: 10, sword: 20 }).A;
  assert.ok(mix > 1200 && mix < cavA, `${mix}`);
  assert.equal(auto({ spear: 100 }, {}, { towerDef: 900 }).A, 1200);
  // als verdediger verandert er niets: dat zit in zijn verdediging tegen ruiters
  assert.equal(auto({ knight: 100 }, { spear: 200 }).D, 200 * UNITS.spear.def.cav);
});

test('automatisch: een bonus telt enkel tegen wie hij geldt, niet tegen torens, muren en dorpelingen', () => {
  const stad = { towerDef: 1200, baseDef: 700 };
  // tot 22/12 won dit leger zodra er één boogschutter thuis was
  assert.equal(auto({ chariot: 20 }, {}, stad).attWins, false);
  assert.equal(auto({ chariot: 20 }, { archer: 1 }, stad).attWins, false);
  // in open veld, tegen enkel schutters: de volle +60%
  assert.equal(auto({ chariot: 20 }, { archer: 50 }).A, Math.round(20 * UNITS.chariot.atk * (1 + UNITS.chariot.bonus.rng)));
  // half schutters, half voetvolk: iets ertussen
  const half = odds(auto({ chariot: 20 }, { archer: 50, spear: 20 })); const plain = odds(auto({ rider: Math.round((20 * UNITS.chariot.atk) / UNITS.rider.atk) }, { archer: 50, spear: 20 }));
  assert.ok(half > plain * 1.1 && half < plain * 1.6, `${half} tegenover ${plain}`);
});

// ---------- verliezen per soort en rammen tegen torens (gevraagd 23/12) ----------
test('automatisch: de winnaar verliest vooral de soorten die zwak staan tegen deze vijand, samen even veel als vroeger', () => {
  const part = (b, k, n) => b.attLost[k] / n;
  // ridders rijden boogschutters omver, zwaardvechters niet; tegen speerdragers zijn ze ongeveer even kwetsbaar
  const vsBow = auto({ knight: 200, sword: 300 }, { archer: 300 }); const vsSpear = auto({ knight: 200, sword: 300 }, { spear: 300 });
  assert.ok(part(vsBow, 'sword', 300) > 3 * part(vsBow, 'knight', 200), JSON.stringify(vsBow.attLost));
  assert.ok(Math.abs(part(vsSpear, 'sword', 300) - part(vsSpear, 'knight', 200)) < 0.03, JSON.stringify(vsSpear.attLost));
  // ook bij een verdediger die wint: zwaardvechters vallen aan, speerdragers staan daar zwakker tegen dan ridders
  const d = auto({ sword: 200 }, { spear: 200, knight: 200 }).groupsLost[0].units;
  assert.ok(d.spear > 1.5 * d.knight, JSON.stringify(d));
  // versterking verliest per soort hetzelfde deel als de eigen troepen
  const two = resolveBattle({ attUnits: { sword: 200 }, groups: [{ key: 'home', units: { spear: 100, knight: 100 } }, { key: 7, units: { spear: 100, knight: 100 } }] });
  assert.deepEqual(two.groupsLost[0].units, two.groupsLost[1].units);
  // één soort: niets veranderd. Wie niet vecht (verkenners, rammen, priesters) verliest het gemiddelde
  assert.equal(auto({ sword: 100 }, { spear: 60 }).attLost.sword, Math.round(100 * (1200 / 3200) ** 1.5));
  const s = lossSpread({ sword: 50, knight: 50, scout: 10 }, 0.4, { sword: 60, knight: 10 });
  assert.equal(s.scout, 0.4); assert.ok(s.knight < 0.4 && s.sword > 0.4);
  // samen even veel waarde verloren, voor elk leger en elk verlies; niemand verliest meer dan alles
  let seed = 3; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const kinds = ['spear', 'sword', 'archer', 'rider', 'knight', 'hoplite', 'elephant'];
  for (let i = 0; i < 500; i++) {
    const u = {}; const need = {};
    for (const k of kinds) if (rnd() < 0.6) { u[k] = 1 + Math.floor(rnd() * 200); need[k] = 1 + rnd() * 300; }
    if (!Object.keys(u).length) continue;
    const L = rnd(); const o = lossSpread(u, L, need);
    const V = Object.keys(u).reduce((a, k) => a + unitValue({ [k]: u[k] }), 0);
    const lost = Object.keys(u).reduce((a, k) => a + unitValue({ [k]: u[k] }) * o[k], 0);
    assert.ok(Math.abs(lost / V - L) < 1e-6, JSON.stringify({ u, need, L, o }));
    for (const k of Object.keys(u)) assert.ok(o[k] >= 0 && o[k] <= 1);
  }
});

test('automatisch: rammen die over zijn na de muur, schakelen torens uit (hooguit de helft)', () => {
  const stad = { wall: 3, towerDef: 1600, baseDef: 500 }; // 4 torens van niveau 5
  const f = (siege, o = {}, st = stad) => auto({ sword: 200, ...siege }, { spear: 30 }, { ...st, ...o });
  assert.equal(f({}).towerCut, 0); assert.equal(f({ ram: 2 }).towerCut, 0, 'eerst de muur');
  // geen muur: elke ram één torenniveau (van de 20), een katapult twee
  const open = { ...stad, wall: 0 };
  assert.equal(f({ ram: 4 }, {}, open).towerCut, 0.2); assert.equal(f({ catapult: 2 }, {}, open).towerCut, 0.2);
  assert.equal(f({ ram: 4 }, {}, open).D, f({}, {}, open).D - 4 * 80);
  assert.equal(f({ ram: 60 }).towerCut, COMBAT.towerMaxCut, 'torens blijven schieten tot ze vallen');
  // achter een muur: enkel wat over is; ijzerbeslag vraagt meer rammen voor de muur
  assert.ok(f({ ram: 7 }).towerCut > 0.15 && f({ ram: 7 }).towerCut < 0.3);
  assert.ok(f({ ram: 7 }, { defTech: { ironbound: 1 } }).towerCut < f({ ram: 7 }).towerCut);
  assert.ok(f({ ram: 10 }).D < f({ ram: 3 }).D);
  // geen torens: geen verschil; en zonder soldaten winnen rammen nog altijd niet
  assert.equal(f({ ram: 10 }, {}, { wall: 3, towerDef: 0, baseDef: 500 }).towerCut, 0);
  assert.equal(auto({ ram: 50 }, {}, stad).attWins, false);
});

test('het monument: genoeg rammen en geen muur meer = een niveau kwijt, in de automatische en in de live slag', async () => {
  const { monumentHit } = await import('../public/shared/battle.js');
  const big = { ram: 8, sword: 300 }; const few = { ram: 2, sword: 300 }; const g = [{ key: 'home', units: { spear: 5 } }];
  for (const [att, wall] of [[big, 0], [few, 0], [big, 5]]) {
    const r = resolveBattle({ attUnits: att, groups: g, wall });
    assert.ok(r.attWins); assert.equal(r.monumentDamage, monumentHit(r.attLeft, { wall }, r.wallHit));
  }
  assert.equal(monumentHit(big, { wall: 0 }, 0), 1); assert.equal(monumentHit(few, { wall: 0 }, 0), 0); assert.equal(monumentHit(big, { wall: 5 }, 60), 0);
  assert.equal(monumentHit(big, { wall: 0.5 }, 60), 1, 'een muur die in deze slag viel');
  // live: fieldResult gebruikt dezelfde regel
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../functions/lib/game.js', import.meta.url), 'utf8'), /monumentDamage: r\.attWins \? monumentHit\(r\.attLeft, ctx, wallHit\)/);
});
