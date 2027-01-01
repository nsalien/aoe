// Een live slag in een stad (28/12): wie zijn eigen stad verdedigt, vecht sterker (FB.home, FB.homeRout), en hoe minder een kant
// overheeft, hoe feller ze vecht (FB.grit). Zie st.hm in fieldbattle.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveBattle, fateOf } from '../public/shared/battle.js';
import { newTownState, effectiveWall, towerDefense, townBaseDef } from '../public/shared/sim.js';
import { unitValue } from '../public/shared/rules.js';
import { tileIndex } from '../public/shared/territory.js';
import { createBattle, stepTo, battleOutcome, replayBattle, duelBattle, FB, _t } from '../public/shared/fieldbattle.js';

function town() {
  const s = newTownState(0, 'greek');
  s.buildings.find((b) => b.type === 'tc').level = 3;
  const ring = []; for (let i = 7; i <= 17; i++) ring.push(tileIndex(i, 7), tileIndex(i, 17)); for (let j = 8; j <= 16; j++) ring.push(tileIndex(7, j), tileIndex(17, j));
  s.gates = [tileIndex(7, 12), tileIndex(7, 13)]; s.walls = ring.filter((k) => !s.gates.includes(k));
  s.buildings.push({ id: 900, type: 'wall', x: 0, y: 0, level: 2 }, { id: 901, type: 'tower', x: 9, y: 9, level: 1 });
  s.nextId = 950; s.terr = { seed: 7, cl: [], lots: [] };
  return s;
}
const base = { smithyA: 0, smithyD: 0, now: 0, dir: { x: -1, y: 0.1 }, aiAtt: true, aiDef: true };
const siege = (att, def, extra = {}) => createBattle({ ...base, kind: 'town', att, defGroups: [{ key: 'home', units: def }], town: town(), townId: 7, ...extra });
const one = (st, s, k) => st.units.find((u) => u.s === s && u.k === k);

test('het thuisvoordeel geldt in een stad, niet in een kamp, het open veld of een replay', () => {
  const u = { sword: 6 }; const g = [{ key: 'home', units: { spear: 6 } }];
  assert.equal(siege(u, { spear: 6 }).hm, 1);
  assert.equal(createBattle({ ...base, kind: 'field', att: u, defGroups: g, campSeed: 3 }).hm, undefined);
  assert.equal(createBattle({ ...base, kind: 'camp', att: u, defGroups: g, campSeed: 3 }).hm, undefined);
  const s = town(); const rb = resolveBattle({ attUnits: u, groups: g, wall: effectiveWall(s), towerDef: towerDefense(s), baseDef: townBaseDef(s) });
  const rec = { kind: 'town', role: 'att', att: u, defGroups: g, dir: base.dir, side: { att: {}, def: {} }, fate: fateOf(rb, g),
    view: { seed: 7, civ: 'greek', buildings: s.buildings, walls: s.walls, gates: s.gates, cl: [], lots: [] } };
  assert.equal(replayBattle(rec).hm, undefined, 'de uitslag van een replay ligt vast');
  assert.equal(duelBattle(rec).hm, 1, 'zelf overspelen gaat zoals een echte slag');
});

test('wie zijn stad verdedigt, slaat harder en krijgt minder schade, maar een muur is even sterk', () => {
  const a = siege({ sword: 6, ram: 1 }, { spear: 6 }); const b = siege({ sword: 6, ram: 1 }, { spear: 6 }); delete b.hm;
  const ratio = (s, k, e) => _t.damage(a, one(a, s, k), e(a)) / _t.damage(b, one(b, s, k), e(b));
  assert.ok(Math.abs(ratio(1, 'spear', (st) => one(st, 0, 'sword')) - FB.home) < 1e-9);
  assert.ok(Math.abs(ratio(0, 'sword', (st) => one(st, 1, 'spear')) - 1 / FB.home) < 1e-9);
  assert.equal(ratio(0, 'ram', (st) => ({ wall: 1, ...st.walls[0] })), 1);
});

test('hoe minder een kant overheeft, hoe feller ze vecht (hooguit FB.grit)', () => {
  const st = siege({ sword: 40, ram: 2 }, { spear: 30 });
  const run = () => { const n = st.n; stepTo(st, st.t + 1100); assert.ok(st.n > n); };
  run(); assert.deepEqual(st.gr, [1, 1]);
  one(st, 0, 'ram').hp = 0; run(); assert.equal(st.gr[0], 1, 'een stormram vecht niet en telt niet');
  const sw = st.units.filter((u) => u.s === 0 && u.k === 'sword'); sw.slice(0, sw.length * 0.75).forEach((u) => { u.hp = 0; });
  run(); assert.ok(Math.abs(st.gr[0] - 2) < 0.1, `een kwart over: dubbel zo fel (${st.gr[0]})`);
  sw.slice(0, sw.length - 1).forEach((u) => { u.hp = 0; });
  run(); assert.ok(st.gr[0] <= FB.grit);
});

test('verdedigers slaan in hun eigen stad minder snel op de vlucht dan aanvallers', () => {
  // moed van één regiment per kant: vlucht het?
  const flees = (side, mo) => {
    const st = siege({ sword: 24 }, { spear: 24 }); stepTo(st, 1000);
    const r = st.regs.find((x) => x.s === side); r.mo = mo; stepTo(st, 1100);
    return r.st === 'rout';
  };
  const mid = Math.round((FB.homeRout + FB.rout) / 2);
  assert.equal(flees(0, mid), true); assert.equal(flees(1, mid), false);
  assert.equal(flees(1, FB.homeRout - 5), true, 'maar niet onbeperkt');
});

test('een lopende slag van vóór deze regels verandert niet', () => {
  const st = siege({ sword: 24, ram: 2 }, { spear: 24 }); delete st.hm;
  stepTo(st, 40000);
  assert.equal(st.gr, undefined);
});

test('een leger dat op papier duidelijk te klein is, wint ook live niet, en een duidelijk groter leger wel', () => {
  const s = town(); const def = { spear: 30, archer: 24, sword: 16 }; const groups = [{ key: 'home', units: def }];
  const army = (f) => ({ spear: Math.round(24 * f), sword: Math.round(26 * f), archer: Math.round(26 * f), ram: 3 });
  const wins = (f) => resolveBattle({ attUnits: army(f), groups, wall: effectiveWall(s), towerDef: towerDefense(s), baseDef: townBaseDef(s) }).attWins;
  let even = 0.5; while (!wins(even)) even += 0.02;
  const play = (f, dir) => { const att = army(even * f); const st = siege(att, def, { dir }); stepTo(st, 1200000); const r = battleOutcome(st); return { win: r.attWins, lost: 1 - unitValue(r.attLeft) / unitValue(att) }; };
  const dirs = [{ x: -1, y: 0.1 }, { x: 1, y: 0.2 }, { x: 0.1, y: 1 }];
  // (over 12 richtingen: met 3 hing de uitslag van één toevallige slag af. Gemeten op 1/1 over 24 richtingen: 3 tot 5 keer gewonnen, met 90% verlies)
  const round = Array.from({ length: 12 }, (_, k) => ({ x: Math.cos(k * 0.5236 + 0.1), y: Math.sin(k * 0.5236 + 0.1) }));
  const weak = round.map((d) => play(0.7, d)); const strong = dirs.map((d) => play(1.5, d));
  assert.ok(weak.filter((r) => r.win).length <= 3, `30% te weinig wint hooguit 1 op de 4 keer: ${JSON.stringify(weak)}`);
  assert.equal(strong.filter((r) => r.win).length, 3, `50% te veel: ${JSON.stringify(strong)}`);
  const lost = strong.reduce((a, r) => a + r.lost, 0) / 3;
  assert.ok(lost > 0.15 && lost < 0.54, `winnen kost troepen, maar minder dan automatisch (54%): ${lost.toFixed(2)}`);
});
