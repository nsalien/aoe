// De speciale eigenschappen van de elite-eenheden werken ook in de live slag (zelf besturen, computer, replay),
// zoals in de automatische slag: bonus (ook wat verdediging), taai, sterker als verdediger, angst en muurbrekers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, battleOutcome, aliveN, _t as FBT } from '../public/shared/fieldbattle.js';
import { newTownState } from '../public/shared/sim.js';
import { tileIndex } from '../public/shared/territory.js';
import { UNITS, ELITE } from '../public/shared/rules.js';

const field = (att, def) => createBattle({
  kind: 'field', att, defGroups: [{ key: 'field', units: def }], campSeed: 50003, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0,
});
function walled() {
  const s = newTownState(0, 'greece');
  s.buildings[0].level = 3;
  s.buildings.find((b) => b.type === 'wall').level = 3;
  s.walls = []; s.gates = [];
  for (let i = -2; i <= 13; i++) for (const j of [-2, 13]) (i === 6 ? s.gates : s.walls).push(tileIndex(i, j));
  for (let j = -1; j <= 12; j++) for (const i of [-2, 13]) (j === 6 ? s.gates : s.walls).push(tileIndex(i, j));
  return s;
}
// u slaat e van voren, zonder aanloop
function blow(st, u, e) {
  const re = st.regs.find((r) => r.id === e.sq);
  re.fx = 1; re.fy = 0; e.x = 0; e.y = 0; u.x = 0.8; u.y = 0; u.mv = 0;
  return FBT.damage(st, u, e);
}
const without = (k, prop, fn) => { const old = UNITS[k][prop]; delete UNITS[k][prop]; try { return fn(); } finally { UNITS[k][prop] = old; } };

test('elite live: een bonus tegen een soort vijand geeft ook wat verdediging tegen die vijand', () => {
  const st = field({ rider: 1 }, { camel: 1 });
  const a = st.units.find((u) => u.s === 0); const e = st.units.find((u) => u.s === 1);
  const withBonus = blow(st, a, e);
  const plain = without('camel', 'bonus', () => blow(st, a, e));
  assert.ok(withBonus < plain * 0.9, `kameel krijgt minder schade van ruiters: ${withBonus.toFixed(2)} < ${plain.toFixed(2)}`);
});

test('elite live: de leeuwenwacht is sterker als verdediger (pantser, schade en moed)', () => {
  const d = field({ sword: 1 }, { lionguard: 1 }); // leeuwenwacht verdedigt
  const a = field({ lionguard: 1 }, { sword: 1 }); // leeuwenwacht valt aan
  const sw = (st) => st.units.find((u) => u.k === 'sword'); const lg = (st) => st.units.find((u) => u.k === 'lionguard');
  assert.ok(blow(d, sw(d), lg(d)) < blow(a, sw(a), lg(a)) * 0.9, 'als verdediger: minder schade gekregen');
  assert.ok(blow(d, lg(d), sw(d)) > blow(a, lg(a), sw(a)) * 1.3, 'als verdediger: meer schade gedaan');
});

test('elite live: wie bij een olifant staat, is bang (minder verdediging), tenzij een priester hem zegent', () => {
  const st = field({ elephant: 1, sword: 2 }, { spear: 4 });
  const el = st.units.find((u) => u.k === 'elephant'); const sw = st.units.find((u) => u.k === 'sword');
  const sp = st.units.filter((u) => u.k === 'spear');
  const reg = st.regs.find((r) => r.id === sp[0].sq);
  // ver weg: niet bang
  el.x = 20; el.y = 20; FBT.fear(st);
  assert.ok(!reg.fear, 'ver van de olifant: niet bang');
  const calm = blow(st, sw, sp[0]);
  // dichtbij: bang
  const c = { x: sp.reduce((a, u) => a + u.x, 0) / sp.length, y: sp.reduce((a, u) => a + u.y, 0) / sp.length };
  el.x = c.x + ELITE.aura - 1; el.y = c.y; FBT.fear(st);
  assert.equal(reg.fear, UNITS.elephant.fear, 'binnen de aura: bang');
  assert.ok(blow(st, sw, sp[0]) > calm * 1.05, 'bang: meer schade gekregen');
  // gezegend door een priester: niet bang
  reg.bl = 1; FBT.fear(st);
  assert.ok(!reg.fear, 'een priester neemt de angst weg');
  // de olifant zelf, en wie aan zijn kant staat, is niet bang
  assert.ok(!st.regs.find((r) => r.id === sw.sq).fear && !st.regs.find((r) => r.id === el.sq).fear);
});

test('elite live: taai (hopliet) - na de slag blijkt een deel van de gesneuvelden enkel gewond, niet in een replay', () => {
  const st = field({ sword: 10 }, { hoplite: 20 });
  const hop = st.units.filter((u) => u.k === 'hoplite');
  const n0 = hop.reduce((a, u) => a + (u.n || 1), 0);
  for (const u of hop.slice(0, Math.ceil(hop.length / 2))) u.hp = 0;
  const alive = hop.reduce((a, u) => a + aliveN(u), 0);
  const dead = n0 - alive;
  assert.ok(dead > 4, 'een flink deel sneuvelde');
  assert.equal(battleOutcome(st).defLeft.field.hoplite, alive + Math.round(dead * UNITS.hoplite.tough));
  // zwaardvechters zijn niet taai
  for (const u of st.units.filter((x) => x.k === 'sword').slice(0, 2)) u.hp = 0;
  const sw = st.units.filter((u) => u.k === 'sword').reduce((a, u) => a + aliveN(u), 0);
  assert.equal(battleOutcome(st).attLeft.sword, sw);
  // replay: hoeveel er sneuvelen ligt vast (de taaiheid zit daar al in)
  st.fate = { q: {}, d: {} };
  assert.equal(battleOutcome(st).defLeft.field.hoplite, alive);
});

test('elite live: een stenenwerper telt tegen muren als twee stormrammen', () => {
  const st = createBattle({ kind: 'town', att: { stonethrower: 1, ram: 1 }, defGroups: [{ key: 'home', units: {} }], town: walled(), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  const w = st.walls.find((x) => !x.g);
  const ps = (k) => { const u = st.units.find((x) => x.k === k); return FBT.damage(st, u, w) / aliveN(u) / UNITS[k].rate; };
  assert.ok(Math.abs(ps('stonethrower') / ps('ram') - UNITS.stonethrower.walls) < 1e-9, `muurschade per seconde: ${(ps('stonethrower') / ps('ram')).toFixed(3)} rammen`);
});
