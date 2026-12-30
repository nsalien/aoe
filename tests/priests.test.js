// Priesters (gevraagd 23/12): elk loopt apart in een live slag (de computer verdeelt ze over zijn regimenten), en na een
// gewonnen slag verzorgen ze gewonden: per priester die overleeft 2,5% tot 5% van de gesneuvelden terug (kathedraal en het
// onderzoek Geneeskunde), hooguit 4 priesters tellen. Als aanvaller en als verdediger, live en automatisch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { resolveBattle, tendWounded, healedText, countUnits, fateOf } from '../public/shared/battle.js';
import { newTownState, advance, ensureTerritory, checkResearch, raidNow, doFieldSend } from '../public/shared/sim.js';
import { territory } from '../public/shared/territory.js';
import { PRIEST, TECHS, healPer, UNITS } from '../public/shared/rules.js';
import { createBattle, stepTo, giveOrder, aliveN, FB, _t as FBT } from '../public/shared/fieldbattle.js';

const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m || ''} ${a} = ${b}`);
const T = { healing: 1 };

test('verzorgen: 2,5% per priester, meer met een betere kathedraal en Geneeskunde, alles samen 5%', () => {
  near(healPer(1, null), 0.025); near(healPer(2, {}), 0.03); near(healPer(3, null), 0.04);
  near(healPer(1, T), 0.035); near(healPer(3, T), 0.05, 'alles op zijn best');
  near(healPer(0, null), 0.025, 'zonder kathedraal zoals niveau 1'); near(healPer(9, T), 0.05);
  near(healPer(3, T) * PRIEST.healMax, 0.2, 'hooguit 20%');
  assert.equal(TECHS.healing.row, 2);
  const s = newTownState(0, 'greek'); s.buildings[0].level = 4; s.res = { food: 9e4, wood: 9e4, stone: 9e4, gold: 9e4 };
  s.buildings.push({ id: 80, type: 'academy', x: 1, y: 1, level: 1 }, { id: 81, type: 'storage', x: 4, y: 1, level: 4 });
  assert.match(checkResearch(s, 'healing'), /Academie niveau 2/);
  s.buildings.find((b) => b.type === 'academy').level = 2;
  assert.equal(checkResearch(s, 'healing'), null, 'geen ander onderzoek nodig');
});

const win = (left, lost) => ({ attWins: true, attLeft: left, attLost: lost, groupsLeft: [{ key: 'home', units: {} }], groupsLost: [{ key: 'home', units: { spear: 90 } }] });

test('verzorgen: enkel wie wint, per priester die overleeft, hooguit 4, geen belegeringstuig of edelmannen', () => {
  const lost = { sword: 60, archer: 40, ram: 5, noble: 0 };
  const h = (n, per) => tendWounded(win({ sword: 20, priest: n }, lost), [per, 0.05]);
  assert.equal(h(1, 0.05).healed.n, 5); assert.equal(h(2, 0.05).healed.n, 10); assert.equal(h(4, 0.05).healed.n, 20);
  assert.equal(h(12, 0.05).healed.n, 20, 'meer dan 4 helpt niet'); assert.equal(h(12, 0.05).healed.priests, 4);
  assert.equal(h(4, 0.025).healed.n, 10);
  const r = h(4, 0.05);
  assert.deepEqual(r.healed.units, { sword: 12, archer: 8 }, 'elke soort haar deel');
  assert.deepEqual(r.attLeft, { sword: 32, priest: 4, archer: 8 });
  assert.deepEqual(r.attLost, { sword: 48, archer: 32, ram: 5, noble: 0 }, 'rammen blijven kapot');
  assert.deepEqual(r.groupsLost[0].units, { spear: 90 }, 'de verliezer krijgt niets terug');
  assert.equal(h(0, 0.05).healed, undefined, 'geen priester meer: niets');
  assert.equal(tendWounded(win({ priest: 4 }, { ram: 9 }), [0.05, 0]).healed, undefined);
  // verdediger wint: alle legers samen, elk krijgt zijn deel
  const d = tendWounded({
    attWins: false, attLeft: {}, attLost: { sword: 100 },
    groupsLeft: [{ key: 'home', units: { spear: 5, priest: 1 } }, { key: 7, units: { archer: 3, priest: 1 } }],
    groupsLost: [{ key: 'home', units: { spear: 60 } }, { key: 7, units: { archer: 40 } }],
  }, [0.05, 0.05]);
  assert.equal(d.healed.side, 1); assert.equal(d.healed.priests, 2);
  assert.deepEqual(d.groupsLeft.map((g) => g.units), [{ spear: 11, priest: 1 }, { archer: 7, priest: 1 }]);
  assert.deepEqual(d.groupsLost.map((g) => [g.key, g.units]), [['home', { spear: 54 }], [7, { archer: 36 }]]);
  assert.deepEqual(d.attLost, { sword: 100 });
  assert.match(healedText(d.healed), /^Je priesters verzorgden 10 gewonden: ze staan er weer bij\.$/);
  assert.match(healedText({ priests: 1, n: 1 }, 'Zeel'), /^De priester van Zeel verzorgde 1 gewonde: die staat er weer bij\.$/);
});

test('automatische slag: priesters blijven achter de troepen (iets kwetsbaarder dan een edelman), aan beide kanten', () => {
  for (const def of [30, 60, 90]) {
    const r = resolveBattle({ attUnits: { sword: 100, archer: 60, priest: 30, noble: 1 }, groups: [{ key: 'home', units: { spear: def, archer: def } }] });
    assert.equal(r.attWins, true);
    const loss = (r.attLost.sword + r.attLost.archer) / 160; const p = r.attLost.priest / 30;
    assert.ok(p > 0 && p < loss * 0.55, `priesters ${p} tegen ${loss} voor de soldaten`);
    assert.equal(r.attLeft.noble, 1);
  }
  const d = resolveBattle({ attUnits: { sword: 60 }, groups: [{ key: 'home', units: { spear: 60, archer: 30, priest: 12 } }, { key: 4, units: { spear: 20, priest: 12 } }] });
  assert.equal(d.attWins, false);
  const loss = (d.groupsLost[0].units.spear + d.groupsLost[0].units.archer) / 90;
  for (const g of d.groupsLost) assert.ok(g.units.priest / 12 <= loss * 0.6, `${g.units.priest} van 12`);
  // wie verliest, verliest iedereen
  assert.equal(resolveBattle({ attUnits: { sword: 10, priest: 5 }, groups: [{ key: 'home', units: { spear: 60 } }] }).attLeft.priest, 0);
});

test('verzorgen: elke uitslag klopt (niemand te veel, samen het juiste aantal), ook voor de replay', () => {
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let i = 0; i < 300; i++) {
    const att = { sword: rnd(80), archer: rnd(60), knight: rnd(30), ram: rnd(4), priest: rnd(9) };
    const groups = [{ key: 'home', units: { spear: rnd(80), archer: rnd(60), priest: rnd(6) } }, { key: 3, units: { sword: rnd(40), priest: rnd(3) } }];
    const a = resolveBattle({ attUnits: att, groups }); const per = [healPer(1 + rnd(3), rnd(2) ? T : null), healPer(1 + rnd(3), null)];
    const b = tendWounded(a, per);
    for (const k of Object.keys(att)) assert.equal(b.attLeft[k] || 0, (att[k] || 0) - (b.attLost[k] || 0), k);
    groups.forEach((g, q) => { for (const k of Object.keys(g.units)) { assert.equal((b.groupsLeft[q].units[k] || 0) + (b.groupsLost[q].units[k] || 0), g.units[k]); assert.ok((b.groupsLost[q].units[k] || 0) >= 0); } });
    const lost = a.attWins ? [a.attLost] : a.groupsLost.map((g) => g.units);
    const men = lost.reduce((n, u) => n + Object.keys(u).reduce((m, k) => m + (UNITS[k].siege ? 0 : u[k]), 0), 0);
    const pr = Math.min(4, a.attWins ? a.attLeft.priest || 0 : a.groupsLeft.reduce((n, g) => n + (g.units.priest || 0), 0));
    assert.equal(b.healed ? b.healed.n : 0, Math.round(men * pr * per[a.attWins ? 0 : 1]));
    if (b.healed && b.healed.side === 0) assert.equal(fateOf(b, groups).left['0||sword'] || 0, b.attLeft.sword || 0, 'de replay toont dezelfde overlevenden');
  }
});

const field = (att, def, o = {}) => createBattle({ kind: 'field', att, defGroups: [{ key: 'field', units: def }], campSeed: 50003, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0, ...o });

test('live slag: elke priester is een eigen regiment, hooguit 8 per kant (dan staat een figuur voor meerdere)', () => {
  const st = field({ sword: 30, priest: 4 }, { spear: 30, priest: 20 });
  const pr = (s) => st.regs.filter((r) => r.k === 'priest' && r.s === s);
  assert.equal(pr(0).length, 4); assert.equal(pr(1).length, FB.priestSolo);
  for (const r of pr(1)) assert.equal(st.units.filter((u) => u.sq === r.id).length, 1);
  assert.equal(st.units.filter((u) => u.s === 1 && u.k === 'priest').reduce((a, u) => a + aliveN(u), 0), 20, 'niemand valt weg');
  // meerdere legers in dezelfde stad: ook dan klopt elk aantal
  const two = createBattle({ kind: 'field', att: { sword: 9 }, defGroups: [{ key: 'home', units: { spear: 9, priest: 15 } }, { key: 4, units: { priest: 2 } }], campSeed: 5, dir: { x: 1, y: 0 }, aiAtt: true, aiDef: true, now: 0 });
  const n = (g) => two.units.filter((u) => u.k === 'priest' && u.g === g).reduce((a, u) => a + aliveN(u), 0);
  assert.equal(n('home'), 15); assert.equal(n(4), 2);
});

test('live slag: de computer verdeelt de priesters over zijn regimenten; de speler stuurt ze los van elkaar', () => {
  const st = field({ sword: 40, archer: 24, priest: 3 }, { spear: 40, archer: 20 });
  for (let t = 1000; t <= 12000; t += 1000) stepTo(st, t);
  const pr = st.regs.filter((r) => r.k === 'priest');
  const fo = pr.map((r) => r.fo);
  assert.equal(new Set(fo).size, 3, `elk bij een ander regiment: ${fo}`);
  assert.ok(fo.every((id) => st.regs[id - 1].s === 0 && st.regs[id - 1].k !== 'priest'));
  assert.ok(st.regs.filter((r) => r.s === 0 && r.k === 'sword').every((r) => fo.includes(r.id)), 'eerst het voetvolk');
  // zelf besturen: één priester een bevel geven, de andere blijven staan
  const me = field({ sword: 10, priest: 3 }, { spear: 10 }, { aiAtt: false });
  giveOrder(me, 0, null, { ready: true }); stepTo(me, 500);
  const [a, b] = me.regs.filter((r) => r.k === 'priest');
  giveOrder(me, 0, me.units.filter((u) => u.sq === a.id).map((u) => u.id), { x: a.x + 3, y: a.y + 2 });
  assert.equal(a.st, 'move'); assert.equal(b.st, 'hold');
});

test('live slag: een figuur voor vijf soldaten slaat niet met vijf man op één priester', () => {
  const st = field({ sword: 320 }, { spear: 40, priest: 1 });
  const s = st.units.find((u) => u.k === 'sword' && u.n >= 5); const p = st.units.find((u) => u.k === 'priest'); const e = st.units.find((u) => u.k === 'spear');
  assert.equal(p.n, 1);
  const full = FBT.damage(st, s, p); s.hp = s.hp0; // nog één man over in die figuur
  near(full, FBT.damage(st, s, p), 'evenveel als één man');
  s.hp = s.hp0 * s.n; const five = FBT.damage(st, s, e); s.hp = s.hp0;
  assert.ok(five > FBT.damage(st, s, e) * 4, 'op een gewone soldaat wel');
});

test('overval van de barbaren: priesters thuis verzorgen de gewonden als het dorp standhoudt', () => {
  const run = (priest) => {
    const s = newTownState(0, 'greek'); ensureTerritory(s, 7); advance(s, 1000, 1);
    s.buildings.push({ id: 90, type: 'cathedral', x: 1, y: 8, level: 3 }); s.tech = { ...T };
    advance(s, s.terr.camp.next + 1, 1);
    const raid = raidNow(s); assert.ok(raid); raid.n = 40; s.units = { spear: 26, ...(priest ? { priest } : {}) };
    advance(s, raid.at + 1, 1);
    return s;
  };
  const s = run(4); const log = s.terr.log.find((l) => l.kind === 'raid-won');
  assert.ok(log, s.terr.log.map((l) => l.text).join('|'));
  assert.match(log.text, /priesters? verzorgden? \d+ gewonde/);
  assert.equal(log.rp.fate.left['1|home|spear'], s.units.spear, 'de replay klopt met wat er overblijft');
  assert.ok(log.rp.healed.n >= 1);
});

test('eigen gebied: win je van het barbarenkamp, dan verzorgen de priesters van die groepen de gewonden (nog half gewond)', () => {
  const run = (priest, level) => {
    const s = newTownState(0, 'greek'); ensureTerritory(s, 5); advance(s, 1000, 1);
    s.buildings.find((b) => b.type === 'tc').level = 3;
    if (level) { s.buildings.push({ id: 90, type: 'cathedral', x: 1, y: 8, level }); s.tech = { ...T }; }
    advance(s, 6 * 86400000, 1); s.terr.camp.raid = null; s.terr.camp.next = null; // een kamp dat een tijd groeide
    s.units = { spear: 18, ...(priest ? { priest } : {}) };
    const camp = territory(s.terr.seed).camp;
    const g = doFieldSend(s, { units: { ...s.units } }, null, { x: camp.x, y: camp.y }, null, s.t);
    for (let k = 0; k < 2000 && !s.terr.log.some((l) => l.kind === 'camp' || l.kind === 'camp-lost'); k++) advance(s, s.t + 500, 1);
    return { s, g, log: s.terr.log.find((l) => l.kind === 'camp' || l.kind === 'camp-lost') };
  };
  const a = run(4, 3);
  assert.equal(a.log.kind, 'camp', a.log.text);
  const m = /verzorgden? (\d+) gewonde/.exec(a.log.text);
  assert.ok(m, a.log.text);
  assert.ok(a.g.units.spear <= 18);
  assert.equal(a.g.hp.spear.length, a.g.units.spear, 'elke speerdrager heeft levenspunten');
  assert.ok(a.g.hp.spear.filter((h) => h === Math.round(UNITS.spear.hp / 2)).length >= 1, 'wie verzorgd werd, is nog half gewond');
});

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

test('echte routes: gewonnen aanval, gewonnen verdediging met versterking, en een live slag', async () => {
  const db = await memoryD1(); const env = { DB: db, ADMIN_KEY: 'k' };
  const realNow = Date.now; let clock = realNow(); Date.now = () => clock;
  try {
    const call = async (method, path, body, cookie) => {
      const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' }; if (cookie) headers.cookie = cookie;
      const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
      let data = null; try { data = await res.json(); } catch { data = null; }
      return { status: res.status, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
    };
    assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, bots: 0, seed: 11 })).status, 200);
    const reg = async (name) => (await call('POST', '/register', { name, password: 'geheim123', civ: 'greek' })).cookie;
    const A = await reg('Anna'); await reg('Bert'); const D = await reg('Dirk');
    const sql = (q, ...v) => db.raw.prepare(q).run(...v); const get = (q, ...v) => db.raw.prepare(q).get(...v);
    const town = (n) => get('SELECT t.id, t.state, p.id AS pid FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
    sql('UPDATE world SET start_at = ?', clock - 5 * 86400000); sql('UPDATE players SET created_at = ?', clock - 4 * 86400000);
    const put = (n, fn) => { const r = town(n); const s = JSON.parse(r.state); fn(s); sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), r.id); };
    const bert = town('Bert').id;
    const rep = (n, kind) => JSON.parse(get('SELECT data FROM reports WHERE player_id = ? AND kind = ? ORDER BY id DESC', town(n).pid, kind).data);
    const land = async () => { sql("UPDATE marches SET arrive_at = ? WHERE status IN ('out', 'back')", clock - 1); sql("UPDATE players SET last_seen = 0 WHERE name != 'Dirk'"); clock += 1000; await call('GET', '/state', null, D); };
    const attack = (units) => call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units }, A);

    // 1. automatisch gewonnen, kathedraal 3 + Geneeskunde: 5% per priester
    put('Anna', (s) => { s.buildings[0].level = 5; s.buildings.push({ id: 90, type: 'cathedral', x: 1, y: 1, level: 3 }); s.tech = { ...T }; s.units = { sword: 200, priest: 10 }; });
    put('Bert', (s) => { s.units = { spear: 50 }; });
    clock += 120000;
    assert.equal((await attack({ sword: 60, priest: 10 })).status, 200);
    await land();
    let r = rep('Anna', 'attack');
    assert.equal(r.attWins, true); assert.equal(r.healed.side, 0); assert.equal(r.healed.pct, 0.2); assert.equal(r.healed.priests, 4);
    assert.deepEqual(rep('Bert', 'defense').healed, r.healed);
    await land();
    assert.equal(JSON.parse(town('Anna').state).units.sword, 200 - r.attLost.sword, 'ze komen echt mee naar huis');

    // 2. de verdediger wint, met versterking van Dirk: de kathedraal van de gastheer telt, elk leger krijgt zijn deel
    put('Bert', (s) => { s.units = { spear: 90, priest: 6 }; s.buildings.push({ id: 91, type: 'cathedral', x: 1, y: 1, level: 1 }); });
    sql('INSERT INTO support (player_id, from_town, host_town, units) VALUES (?, ?, ?, ?)', town('Dirk').pid, town('Dirk').id, bert, JSON.stringify({ archer: 40 }));
    put('Anna', (s) => { s.units = { sword: 200, priest: 10 }; });
    assert.equal((await attack({ sword: 80, priest: 4 })).status, 200);
    await land();
    r = rep('Bert', 'defense');
    assert.equal(r.attWins, false); assert.equal(r.healed.side, 1); near(r.healed.pct, Math.min(4, 6 - (r.defLost.priest || 0)) * 0.025, '2,5% per overlevende priester');
    assert.ok(r.healed.units.spear > 0 && r.healed.units.archer > 0, JSON.stringify(r.healed));
    assert.equal(JSON.parse(town('Bert').state).units.spear, 90 - r.defLost.spear);
    assert.equal(JSON.parse(get('SELECT units FROM support WHERE host_town = ?', bert).units).archer, 40 - r.defLost.archer, 'ook bij de versterking');
    await land();

    // 3. live slag (Anna bestuurt zelf en verlaat ze): dezelfde regel
    sql('DELETE FROM support'); put('Bert', (s) => { s.units = { spear: 40 }; });
    put('Anna', (s) => { s.units = { sword: 200, priest: 10 }; });
    assert.equal((await attack({ sword: 45, priest: 6 })).status, 200);
    sql("UPDATE marches SET depart_at = ?, arrive_at = ?, pref_mode = 'manual' WHERE kind = 'attack'", clock - 600000, clock - 1);
    sql("UPDATE players SET last_seen = ? WHERE name = 'Anna'", clock); sql("UPDATE players SET last_seen = 0 WHERE name = 'Bert'");
    await call('GET', '/state', null, A);
    const bt = get("SELECT * FROM battles WHERE target_kind = 'town' AND status = 'choose'"); assert.ok(bt);
    const live = (await call('GET', `/battle?id=${bt.id}`, null, A)).data.battle;
    assert.equal(live.state.regs.filter((x) => x.s === 0 && x.k === 'priest').length, 6, 'elke priester een eigen regiment');
    sql('UPDATE battles SET updated_at = ?', clock - FB.staleMs - 1000); sql("UPDATE players SET last_seen = 0 WHERE name = 'Anna'");
    await call('GET', '/state', null, D);
    r = rep('Anna', 'attack');
    assert.equal(r.live, true); assert.equal(r.attWins, true); assert.ok(r.healed && r.healed.n > 0, JSON.stringify(r.attLost));
    assert.deepEqual(JSON.parse(get('SELECT result FROM battles WHERE id = ?', bt.id).result).healed, r.healed, 'het eindscherm toont hetzelfde');
    assert.ok(countUnits(r.healed.units) === r.healed.n);
  } finally { Date.now = realNow; }
});
