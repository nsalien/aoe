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
  assert.ok(blow(d, sw(d), lg(d)) < blow(a, sw(a), lg(a)) * 0.95, 'als verdediger: minder schade gekregen');
  assert.ok(blow(d, lg(d), sw(d)) > blow(a, lg(a), sw(a)) * (UNITS.lionguard.defMult - 0.01), 'als verdediger: meer schade gedaan');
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

test('nieuwe elite: de grote bombarde schiet van ver op muren en telt als 5 stormrammen', () => {
  const st = createBattle({ kind: 'town', att: { bombard: 1, ram: 1, archer: 1 }, defGroups: [{ key: 'home', units: {} }], town: walled(), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  const w = st.walls.find((x) => !x.g);
  const ps = (k) => { const u = st.units.find((x) => x.k === k); return FBT.damage(st, u, w) / aliveN(u) / UNITS[k].rate; };
  assert.ok(Math.abs(ps('bombard') / ps('ram') - UNITS.bombard.walls) < 1e-9);
  const bo = st.units.find((x) => x.k === 'bombard'); const ar = st.units.find((x) => x.k === 'archer');
  assert.equal(FBT.reach(st, bo, w), UNITS.bombard.wallRange, 'op muren: wallRange');
  assert.ok(FBT.reach(st, bo, ar) < UNITS.bombard.wallRange, 'op soldaten minder ver');
});

test('de grote bombarde is veel sterker dan de stormram en de katapult, ook voor dezelfde prijs en plaats (gevraagd 23/12)', () => {
  const b = UNITS.bombard; const price = (k) => Object.entries(UNITS[k].cost).reduce((a, [r, n]) => a + WORK[r] * n, 0);
  for (const k of ['ram', 'catapult']) {
    assert.ok(b.walls >= 2.5 * UNITS[k].walls, `per stuk tegen muren: ${k}`);
    assert.ok(b.walls / price('bombard') >= 2 * (UNITS[k].walls / price(k)), `per prijs tegen muren: ${k}`);
    assert.ok(b.walls / b.pop >= 1.7 * (UNITS[k].walls / UNITS[k].pop), `per plaats tegen muren: ${k}`);
    assert.ok(b.atk >= 3 * UNITS[k].atk && b.hp > UNITS[k].hp, `tegen soldaten en in levens: ${k}`);
  }
  assert.ok(b.wallRange > CATAPULT.range && b.wallRange > towerRange(5, true) && b.menRange > CATAPULT.men, 'schiet het verst van allemaal');
  // automatisch: één bombarde helpt een bestorming meer dan twee katapulten of vier rammen
  const o = (s) => { const r = resolveBattle({ attUnits: { sword: 100, ...s }, groups: [{ key: 'h', units: { archer: 40, sword: 20 } }], wall: 5, towerDef: 1200, baseDef: 400 }); return r.A / r.D; };
  assert.ok(o({ bombard: 1 }) > o({ catapult: 2 }) && o({ bombard: 1 }) > o({ ram: 4 }));
  // live: de kogel rolt door (wie naast het doelwit staat, krijgt een deel), en ze moet eerst laden
  const st = field({ bombard: 1 }, { spear: 3 });
  const g = st.units.find((u) => u.k === 'bombard'); const [e, near, far] = st.units.filter((u) => u.k === 'spear');
  assert.ok(g.cd >= b.load, 'laadt vóór het eerste schot');
  g.x = 0; g.y = 0; e.x = 5; e.y = 0; near.x = 5.8; near.y = 0.2; far.x = 9; far.y = 0;
  const hp = [near.hp, far.hp]; FBT.hit(st, g, e);
  assert.ok(near.hp < hp[0], 'de buurman is geraakt'); assert.equal(far.hp, hp[1], 'verder weg niet');
});

// ---------- balans van de volkeren (22/12/2026, seizoen 4) ----------
import { CIVS, CIV_IDS, UNIQUE_UNITS, RIVAL, RIVALS, rivalEdge, TECH_IDS, CATAPULT, towerRange } from '../public/shared/rules.js';

// Waarde van een eenheid: het werk van dorpelingen voor haar kosten (steen en goud verzamelen gaat trager) en haar plaats in de
// bevolking, allebei even zwaar. Hopeloos dure of goedkope troepen vergelijken we zo eerlijk.
const WORK = { food: 1, wood: 1, stone: 16 / 11, gold: 16 / 11 };
const val = (k) => Math.sqrt(Object.entries(UNITS[k].cost).reduce((a, [r, n]) => a + WORK[r] * n, 0) * UNITS[k].pop * 90);
const FIGHTERS = UNIQUE_UNITS.filter((k) => !UNITS[k].siege);
const BASIC = ['spear', 'sword', 'archer', 'rider', 'knight'];
const gm = (a) => Math.exp(a.reduce((x, y) => x + Math.log(y), 0) / a.length);
// hoe sterk is k tegen f, bij gelijke waarde, gemiddeld als aanvaller en als verdediger (1 = even sterk); taai telt voor een deel
const tough = (k) => (1 - ((UNITS[k].tough || 0) + (UNITS[k].regen ? ELITE.regenTough : 0))) ** (-1 / 3);
const ALL_TECH = Object.fromEntries(TECH_IDS.map((t) => [t, 1]));
const power = (k, f, o = {}) => {
  const me = { [k]: 600000 / val(k) }; const th = { [f]: 600000 / val(f) };
  const a = resolveBattle({ attUnits: me, groups: [{ key: 'h', units: th }], ...o });
  const d = resolveBattle({ attUnits: th, groups: [{ key: 'h', units: me }], ...o });
  return (Math.sqrt((a.A / a.D) * (d.D / d.A)) * tough(k)) / tough(f);
};

test('balans: geen enkele elite-eenheid is een zwakke of te sterke uitschieter (automatische slag, gelijke waarde)', () => {
  for (const k of FIGHTERS) {
    // strenger sinds 23/12/2026 ("te veel uitschieters"): iedereen binnen ±8%, zonder en met alle onderzoek (vroeger 0,91 tot 1,22)
    for (const o of [{}, { attTech: ALL_TECH, defTech: ALL_TECH }]) {
      const all = gm([...BASIC, ...FIGHTERS].filter((f) => f !== k).map((f) => power(k, f, o)));
      const std = gm(BASIC.map((f) => power(k, f, o)));
      assert.ok(all >= 1 && all <= 1.17, `${k}: ${all.toFixed(2)}`);
      assert.ok(std >= 1.1, `${k} is beter dan de gewone troepen: ${std.toFixed(2)}`);
    }
  }
});

// een leger van 260 zwaardvechters aan waarde: de helft elite (deel x van de eerste soort), de rest gewone troepen
const army = (c, x) => {
  const f = CIVS[c].units.filter((k) => !UNITS[k].siege); const u = {}; const E = 130 * val('sword');
  if (f.length === 1) u[f[0]] = Math.round(E / val(f[0]));
  else { if (x > 0) u[f[0]] = Math.round((E * x) / val(f[0])); if (x < 1) u[f[1]] = Math.round((E * (1 - x)) / val(f[1])); }
  for (const [k, p] of [['spear', 0.3], ['archer', 0.35], ['knight', 0.35]]) u[k] = Math.round((E * p) / val(k));
  return u;
};
const mixes = (c) => (CIVS[c].units.some((k) => UNITS[k].siege) ? [1] : [1, 0.75, 0.5, 0.25, 0]);

test('balans: elk volk kan elk ander volk aan (beide kiezen hun beste elite: hooguit 12% verschil, gemiddeld hooguit 5%)', () => {
  const lead = (a, d) => Math.max(...mixes(a).map((x) => Math.min(...mixes(d).map((y) => {
    const r = resolveBattle({ attUnits: army(a, x), groups: [{ key: 'h', units: army(d, y) }] });
    return Math.log(r.A / r.D);
  }))));
  for (const a of CIV_IDS) {
    const row = CIV_IDS.filter((d) => d !== a).map((d) => [d, (lead(a, d) - lead(d, a)) / 2]);
    for (const [d, x] of row) assert.ok(Math.abs(x) <= 0.12, `${a} tegen ${d}: ${(x * 100).toFixed(0)}%`);
    const avg = row.reduce((s, [, x]) => s + x, 0) / row.length;
    assert.ok(Math.abs(avg) <= 0.05, `${a} gemiddeld: ${(avg * 100).toFixed(1)}%`);
  }
});

test('balans in de live slag: in open veld (computer tegen computer) wordt geen elite weggevaagd door gewone troepen van gelijke waarde', () => {
  const V = 2400;
  const fight = (A, D) => {
    const st = createBattle({ kind: 'field', att: { [A]: Math.round(V / val(A)) }, defGroups: [{ key: 'h', units: { [D]: Math.round(V / val(D)) } }], campSeed: 50003, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0 });
    for (let t = 5000; st.over == null && t < 420000; t += 5000) stepTo(st, t);
    const o = battleOutcome(st);
    return ((o.attLeft[A] || 0) * val(A) - ((o.defLeft.h || {})[D] || 0) * val(D)) / V;
  };
  for (const k of FIGHTERS) {
    const s = BASIC.reduce((a, f) => a + fight(k, f) - fight(f, k), 0) / (2 * BASIC.length);
    assert.ok(s >= 0.1 && s <= 0.7, `${k}: ${s.toFixed(2)}`);
  }
});

// Elite tegen elite, live, met alle onderzoek (daar liep het vroeger het verst uit elkaar: -0,44 tot +0,31). Per slag van gelijke waarde:
// het verschil in verliezen (wat de vijand verliest min wat jij verliest, deel van het leger), gemiddeld over alle andere elite.
test('balans in de live slag: elite tegen elite met alle onderzoek, niemand wint of verliest het altijd', () => {
  const V = 2400; const sum = Object.fromEntries(FIGHTERS.map((k) => [k, 0]));
  for (const A of FIGHTERS) for (const D of FIGHTERS) {
    if (A === D) continue;
    const st = createBattle({ kind: 'field', att: { [A]: Math.round(V / val(A)) }, defGroups: [{ key: 'h', units: { [D]: Math.round(V / val(D)) } }], campSeed: 50003, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0, techA: ALL_TECH, techD: ALL_TECH });
    for (let t = 5000; st.over == null && t < 420000; t += 5000) stepTo(st, t);
    const o = battleOutcome(st); const s = ((o.attLeft[A] || 0) * val(A) - ((o.defLeft.h || {})[D] || 0) * val(D)) / V;
    sum[A] += s; sum[D] -= s;
  }
  for (const k of FIGHTERS) { const s = sum[k] / (2 * (FIGHTERS.length - 1)); assert.ok(Math.abs(s) <= 0.3, `${k}: ${s.toFixed(2)}`); }
});

test('live: moed per klap in de flank telt per plaats in de bevolking, dus een olifant vlucht niet al na een paar klappen', () => {
  const lost = (k) => {
    const st = field({ sword: 1 }, { [k]: 2 });
    const u = st.units.find((x) => x.s === 0); const e = st.units.find((x) => x.s === 1); const re = st.regs.find((r) => r.id === e.sq);
    re.fx = 1; re.fy = 0; re.f = 'line'; re.mo = 100; e.x = 0; e.y = 0; u.x = -0.8; u.y = 0; u.mv = 0; // in de rug
    FBT.hit(st, u, e);
    return 100 - re.mo;
  };
  assert.ok(lost('sword') > 0);
  assert.ok(Math.abs(lost('elephant') * UNITS.elephant.pop - lost('sword')) < 0.01, `${lost('elephant')} tegen ${lost('sword')}`);
});

test('oude rivalen: een kring van 8 volkeren, elk iets sterker tegen één ander; telt automatisch en live', () => {
  let c = 'greek'; const seen = new Set();
  while (!seen.has(c)) { seen.add(c); assert.ok(RIVALS[c].why.length > 20); c = RIVALS[c].foe; }
  assert.equal(c, 'greek'); assert.equal(seen.size, CIV_IDS.length, 'elk volk is één keer sterker en één keer zwakker');
  assert.deepEqual(rivalEdge('greek', 'persia'), [RIVAL, 0]);
  assert.deepEqual(rivalEdge('persia', 'greek'), [0, RIVAL]);
  assert.deepEqual(rivalEdge('greek', 'greek'), [0, 0]);
  assert.deepEqual(rivalEdge(null, undefined), [0, 0]);
  const o = { attUnits: { sword: 50 }, groups: [{ key: 'h', units: { spear: 50 } }] };
  const a = resolveBattle(o); const b = resolveBattle({ ...o, edge: [RIVAL, 0] }); const d = resolveBattle({ ...o, edge: [0, RIVAL] });
  assert.ok(Math.abs(b.A / a.A - 1 - RIVAL) < 0.002 && b.D === a.D);
  assert.ok(Math.abs(d.D / a.D - 1 - RIVAL) < 0.002 && d.A === a.A);
  const st = createBattle({ kind: 'field', att: { sword: 1 }, defGroups: [{ key: 'h', units: { sword: 1 } }], campSeed: 50003, dir: { x: -1, y: 0 }, now: 0, smithyA: 2, edge: [RIVAL, 0] });
  assert.ok(Math.abs(st.ma - 1.1 * (1 + RIVAL)) < 1e-9); assert.equal(st.md, 1);
});
