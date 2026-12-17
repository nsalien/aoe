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

// ---------- de nieuwe volkeren: Chinezen, Turken, Vikingen ----------
import { resolveBattle } from '../public/shared/battle.js';
import { hitDamage } from '../public/shared/skirmish.js';
import { stepTo } from '../public/shared/fieldbattle.js';

test('nieuwe elite: kogels van een janitsaar gaan door pantser (live en automatisch)', () => {
  const vs = (prop) => without('janissary', prop, () => hitDamage('janissary', 'knight'));
  assert.ok(hitDamage('janissary', 'knight') > vs('pierce') * 1.15, 'meer schade tegen een gepantserde ridder');
  const foe = [{ key: 'h', units: { knight: 20 } }];
  const a = resolveBattle({ attUnits: { janissary: 40 }, groups: foe });
  const b = without('janissary', 'pierce', () => resolveBattle({ attUnits: { janissary: 40 }, groups: foe }));
  assert.ok(a.D < b.D * 0.8, `de verdediging van de troepen daalt: ${a.D} < ${b.D}`);
});

test('nieuwe elite: een salvo van de Chu Ko Nu raakt ook een buurman', () => {
  const st = field({ chukonu: 1 }, { spear: 2 });
  const c = st.units.find((u) => u.k === 'chukonu');
  const [e, o] = st.units.filter((u) => u.k === 'spear');
  c.x = 0; c.y = 0; e.x = 2; e.y = 0; o.x = 2.6; o.y = 0.3;
  const hp0 = o.hp; const e0 = e.hp;
  FBT.hit(st, c, e);
  assert.ok(e.hp < e0 && o.hp < hp0, 'het doelwit en de buurman zijn geraakt');
  assert.ok(Math.abs((hp0 - o.hp) / (e0 - e.hp) - UNITS.chukonu.multi) < 0.05, 'de buurman krijgt multi x de schade');
  o.x = 9; const far = o.hp; FBT.hit(st, c, e);
  assert.equal(o.hp, far, 'te ver van het doelwit: niet geraakt');
});

test('nieuwe elite: de vuurlans brandt bij een stormloop veel harder dan een gewone ruiter', () => {
  const st = field({ firelancer: 1, rider: 1 }, { sword: 1 });
  const e = st.units.find((u) => u.k === 'sword');
  const fl = st.units.find((u) => u.k === 'firelancer'); const ri = st.units.find((u) => u.k === 'rider');
  const run = (u) => { const still = blow(st, u, e); u.mv = 1; const charged = FBT.damage(st, u, e); return charged / still; };
  const fr = run(fl); const rr = run(ri);
  assert.ok(Math.abs(fr / rr - (1.8 + UNITS.firelancer.charge) / 1.8) < 1e-6, `stormloop x${fr.toFixed(2)} tegen x${rr.toFixed(2)}`);
});

test('nieuwe elite: berserkers genezen hun wonden, maar wekken geen doden op en niet in een replay', () => {
  const st = field({ berserker: 1 }, { spear: 1 });
  const b = st.units.find((u) => u.k === 'berserker'); const sp = st.units.find((u) => u.k === 'spear');
  st.phase = 'battle'; st.ph1 = 0;
  b.x = 0; b.y = 0; sp.x = 30; sp.y = 30; // ver uit elkaar: niemand vecht
  b.hp = b.hp0 * 0.5;
  stepTo(st, st.t + 5000);
  assert.ok(Math.abs(b.hp - (b.hp0 * 0.5 + UNITS.berserker.regen * 5)) < 0.5, `geneest ${UNITS.berserker.regen}/s: ${b.hp}`);
  b.hp = b.hp0 - 0.1; stepTo(st, st.t + 2000);
  assert.ok(b.hp <= b.hp0, 'nooit boven zijn levenspunten');
  // een figuur voor 3 soldaten waarvan er 1 dood is: de 2 levenden genezen, de dode niet
  const m = field({ berserker: 300 }, { spear: 1 });
  const f = m.units.find((u) => u.k === 'berserker' && u.n > 1);
  m.phase = 'battle'; m.ph1 = 0;
  for (const u of m.units) { u.x = u.k === 'spear' ? 40 : 0; u.y = u.k === 'spear' ? 40 : 0; }
  f.hp = f.hp0 * (f.n - 1) - 20;
  stepTo(m, m.t + 60000);
  assert.ok(f.hp <= f.hp0 * (f.n - 1) + 1e-6 && aliveN(f) === f.n - 1, 'de gesneuvelde blijft dood');
  // replay: niets geneest
  const r = field({ berserker: 1 }, { spear: 1 });
  const rb = r.units.find((u) => u.k === 'berserker'); const rs = r.units.find((u) => u.k === 'spear');
  r.phase = 'battle'; r.ph1 = 0; rb.x = 0; rb.y = 0; rs.x = 30; rs.y = 30; rb.hp = rb.hp0 * 0.5;
  r.fate = { q: {}, d: {}, tr: 1 };
  const before = rb.hp;
  try { stepTo(r, r.t + 300); } catch { /* een halve replay-toestand: enkel het genezen telt */ }
  assert.equal(rb.hp, before);
  // automatisch: een deel van de gesneuvelde berserkers staat weer op (zoals taai)
  const res = resolveBattle({ attUnits: { berserker: 40 }, groups: [{ key: 'h', units: { spear: 25 } }] });
  assert.ok(res.attWins && res.attLeft.berserker > Math.round(40 * (1 - res.attLoss)));
});

test('nieuwe elite: de grote bombarde schiet van ver op muren en telt als 3 stormrammen', () => {
  const st = createBattle({ kind: 'town', att: { bombard: 1, ram: 1, archer: 1 }, defGroups: [{ key: 'home', units: {} }], town: walled(), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  const w = st.walls.find((x) => !x.g);
  const ps = (k) => { const u = st.units.find((x) => x.k === k); return FBT.damage(st, u, w) / aliveN(u) / UNITS[k].rate; };
  assert.ok(Math.abs(ps('bombard') / ps('ram') - UNITS.bombard.walls) < 1e-9);
  const bo = st.units.find((x) => x.k === 'bombard'); const ar = st.units.find((x) => x.k === 'archer');
  assert.equal(FBT.reach(st, bo, w), UNITS.bombard.wallRange, 'op muren: wallRange');
  assert.ok(FBT.reach(st, bo, ar) < UNITS.bombard.wallRange, 'op soldaten minder ver');
});

test('nieuwe volkeren: elke elite-eenheid zit in de balans tussen de bestaande (gelijke waarde, automatische slag)', () => {
  // score = gemiddeld over verschillende vijandige legers van dezelfde waarde, als aanvaller en als verdediger:
  // + gewonnen (deel van het leger over), - verloren
  const val = (k) => Object.values(UNITS[k].cost).reduce((a, b) => a + b, 0);
  const foes = [{ spear: 1 }, { sword: 1 }, { archer: 1 }, { rider: 1 }, { knight: 1 }];
  const left = (u, l) => Object.keys(u).reduce((a, k) => a + (l[k] || 0) * val(k), 0) / Object.keys(u).reduce((a, k) => a + u[k] * val(k), 0);
  const score = (k) => {
    let s = 0;
    for (const f of foes) {
      const me = { [k]: Math.round(6000 / val(k)) };
      const fk = Object.keys(f)[0]; const th = { [fk]: Math.round(6000 / val(fk)) };
      const r = resolveBattle({ attUnits: me, groups: [{ key: 'h', units: th }] }); // als aanvaller
      s += (r.attWins ? left(me, r.attLeft) : -left(th, r.groupsLeft[0].units)) / 2;
      const d = resolveBattle({ attUnits: th, groups: [{ key: 'h', units: me }] }); // als verdediger
      s += (!d.attWins ? left(me, d.groupsLeft[0].units) : -left(th, d.attLeft)) / 2;
    }
    return s / foes.length;
  };
  const old = ['chariot', 'camel', 'hoplite', 'peltast', 'samurai', 'lionguard', 'elephant', 'immortal'].map(score);
  const lo = Math.min(...old) - 0.1; const hi = Math.max(...old) + 0.05;
  for (const k of ['chukonu', 'firelancer', 'janissary', 'berserker', 'huskarl']) {
    const s = score(k);
    assert.ok(s >= lo && s <= hi, `${k}: ${s.toFixed(2)} tussen ${lo.toFixed(2)} en ${hi.toFixed(2)}`);
  }
});
