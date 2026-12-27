// Muren kosten tijd (gevraagd 27/12: "zodat je muren na een aanval niet op 1 seconde terug herbouwd kunnen worden; hoe hoger het
// niveau, hoe langer"): verbeteren per niveau, herstellen naar rato van de schade, muurstukken een voor een, geen bres dichtschuiven.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newTownState, ensureTerritory, advance, bLevel, wallCond, damageWall, wreckWalls, breachTiles, effectiveWall, wallEnclosed, wallCount,
  doPlaceWalls, doPlaceGate, doRemoveWalls, checkPlaceWalls, checkPlaceGate, wallWork, wallTileTime, wallJobAt, plannedWalls, wallSet,
  breachLeft, breachCost, checkFixBreach, doFixBreach, wallMoveBlock, planWallMove, doMoveWalls, doRepairWall, wallRepairCost, wallWholeIn,
  buildTime, doUpgrade, wallUpCost, canPlaceAt, placeNear, gateList,
} from '../public/shared/sim.js';
import { tileIndex } from '../public/shared/territory.js';
import { propScene } from '../public/js/propmodels.js';
import { WALL_TILE, WALL_HP, GATE, BUILDINGS, RES, levelTime, levelCost } from '../public/shared/rules.js';

const H = 3600000; const MIN = 60000;
const RICH = { food: 1e6, wood: 1e6, stone: 1e6, gold: 1e6 };
const N = 12;
// een stad in het Brons met de ring van de bots (ring 1), of zonder muurstukken
function town(level = 2, { ring = true, age = 2 } = {}) {
  const s = newTownState(0, 'greek'); ensureTerritory(s, 4242);
  s.buildings[0].level = age;
  s.buildings.find((b) => b.type === 'wall').level = level;
  s.res = { ...RICH }; s.walls = []; s.gates = [];
  if (ring) {
    const gate = (i, j) => (i === 5 || i === 6) && (j === -1 || j === N);
    for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) if (i === -1 || i === N || j === -1 || j === N) (gate(i, j) ? s.gates : s.walls).push(tileIndex(i, j));
  }
  return s;
}
const wallB = (s) => s.buildings.find((b) => b.type === 'wall');
const done = (s) => { const w = wallWork(s); if (w.length) advance(s, w[w.length - 1].end, 1); };
const ringTiles = () => { const out = []; for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) if (i === -1 || i === N || j === -1 || j === N) out.push([i, j]); return out; };

test('stadsmuur: hoe hoger het niveau, hoe langer het verbeteren duurt', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((L) => levelTime('wall', L) / MIN), [20, 45, 90, 165, 270]);
  for (let L = 2; L <= 5; L++) assert.ok(WALL_TILE.time[L] > WALL_TILE.time[L - 1]);
  assert.equal(WALL_TILE.time.length, WALL_TILE.cost.length);
  assert.equal(levelTime('house', 2), Math.round(BUILDINGS.house.time * 1600), 'andere gebouwen: zoals vroeger');
  const s = town(2);
  s.buildings.push({ id: 90, type: 'lodge', x: 1, y: 1, level: 2 }); s.buffs = { build: 1 };
  assert.equal(buildTime(s, 'wall', 3), Math.round(90 * MIN * 0.9 * 0.9), 'de bouwloods en de buff helpen');
  assert.equal(wallTileTime(s), Math.round(120000 * 0.9 * 0.9), 'ook bij muurstukken');
});

test('muurstukken: betaald meteen, gemetseld een voor een, en pas dan telt het stuk mee', () => {
  const s = town(2, { ring: false, age: 3 });
  const before = { ...s.res };
  doPlaceWalls(s, [[0, 0], [1, 0], [2, 0]]);
  for (const r of RES) assert.equal(before[r] - s.res[r], 3 * (WALL_TILE.cost[2][r] || 0));
  assert.equal(s.walls.length, 0); assert.equal(wallCount(s), 3, 'telt wel al mee voor de limiet'); assert.equal(effectiveWall(s), 0);
  assert.equal(canPlaceAt(s, 'house', 1, 0), false, 'niet bouwen op een bouwplaats van de muur');
  assert.match(checkPlaceWalls(s, [[1, 0]]), /al een muur/);
  const near = placeNear(s, 'house', 1, 0); assert.ok(!(near.x === 1 && near.y === 0));
  assert.deepEqual(wallWork(s).map((w) => w.end), [2 * MIN, 4 * MIN, 6 * MIN]);
  advance(s, 4 * MIN - 1, 1); assert.deepEqual(s.walls, [tileIndex(0, 0)]);
  advance(s, 4 * MIN, 1); assert.deepEqual(s.walls, [tileIndex(0, 0), tileIndex(1, 0)]);
  // nog een stuk erbij: achteraan in de rij
  doPlaceWalls(s, [[3, 0]], s.t, 1);
  assert.deepEqual(wallWork(s).map((w) => w.end), [6 * MIN, 8 * MIN]);
  // op een snelle wereld gaat het sneller
  assert.equal(wallTileTime(s, 10), 12000);
  advance(s, H, 1);
  assert.equal(s.walls.length, 4); assert.equal(s.wq, undefined); assert.ok(!('wq' in s));
  // tijdens een verbetering: de prijs en de tijd van het nieuwe niveau, en stukken in aanbouw betalen mee voor de verbetering
  doPlaceWalls(s, [[4, 0]]);
  assert.deepEqual(wallUpCost(s, 3).stone, levelCost('wall', 3).stone + 5 * WALL_TILE.cost[3].stone);
  doUpgrade(s, wallB(s).id, s.t, 1);
  assert.equal(wallTileTime(s), WALL_TILE.time[3] * 1000);
});

test('muurstukken: annuleren geeft alles terug, en het volgende begint dan pas', () => {
  const s = town(3, { ring: false });
  const before = { ...s.res };
  doPlaceWalls(s, [[0, 0], [1, 0], [2, 0]]);
  s.t = 3 * MIN;
  doRemoveWalls(s, [[0, 0]], s.t);
  assert.equal(s.wq.at, 3 * MIN); assert.equal(wallWork(s)[0].end, 7 * MIN);
  doRemoveWalls(s, [[2, 0]], s.t); assert.equal(s.wq.at, 3 * MIN, 'een later stuk weg: het eerste loopt door');
  doRemoveWalls(s, [[1, 0]], s.t);
  assert.ok(!s.wq);
  // (boven de opslag komt er niets bij: controleer het op een voorraad die past)
  const p = town(3, { ring: false }); p.res = { food: 500, wood: 500, stone: 500, gold: 500 };
  doPlaceWalls(p, [[0, 0], [1, 0]]); doRemoveWalls(p, [[0, 0], [1, 0]]);
  assert.deepEqual(p.res, { food: 500, wood: 500, stone: 500, gold: 500 });
  assert.ok(before);
});

test('poort: in een muur die er staat meteen; in een gat of in een muur in aanbouw kost ze tijd', () => {
  const s = town(2);
  doPlaceGate(s, -1, 5); assert.ok(!s.wq); assert.equal(gateList(s).length, 3);
  // een hele ring plannen, met de poort erbij, zonder op de metselaars te wachten
  const o = town(1, { ring: false }); o.res = { food: 900, wood: 1800, stone: 1000, gold: 0 };
  const start = { ...o.res };
  const tiles = ringTiles().filter(([i, j]) => !(j === -1 && i === 5));
  doPlaceWalls(o, tiles.slice(0, 26)); doPlaceWalls(o, tiles.slice(26));
  assert.equal(checkPlaceWalls(o, [[5, -1]]) !== null, true, 'helemaal dicht zonder poort mag niet, ook niet in aanbouw');
  assert.equal(checkPlaceGate(o, 5, -1), null);
  doPlaceGate(o, 5, -1); // het gat (5) en het muurstuk in aanbouw ernaast (6)
  assert.equal(wallCount(o), 52); assert.equal(gateList(plannedWalls(o)).length, 1);
  assert.equal(start.wood - o.res.wood, 52 * WALL_TILE.cost[1].wood + GATE.cost.wood);
  const g = wallJobAt(o, tileIndex(5, -1)); assert.equal(g.g, 1); assert.equal(g.ms, 2 * MIN); assert.equal(g.t.length, 2);
  assert.match(checkPlaceGate(o, 5, -1), /al een poort/);
  // een poort in aanbouw annuleren: alles terug (ook haar twee muurstukken)
  const c = structuredClone(o); const w0 = c.res.wood;
  doRemoveWalls(c, [[6, -1]]); assert.equal(c.res.wood - w0, GATE.cost.wood + 2 * WALL_TILE.cost[1].wood); assert.equal(wallCount(c), 50);
  advance(o, 51 * MIN, 1); assert.ok(!wallEnclosed(o), 'de poort is het laatste gat');
  advance(o, 52 * MIN, 1); assert.ok(wallEnclosed(o)); assert.equal(o.gates.length, 2); assert.equal(o.walls.length, 50); assert.ok(!o.wq);
  assert.equal(new Set([...o.walls, ...o.gates]).size, 52);
  // half gat, half muur die er al staat: de muur blijft staan tot de poort klaar is
  const h = town(2); const x = tileIndex(-1, 5); h.walls = h.walls.filter((y) => y !== x);
  doPlaceGate(h, -1, 5); assert.equal(h.wq.l[0].ms, 2 * MIN); const n = h.walls.length; assert.equal(wallCount(h), 52);
  advance(h, 2 * MIN, 1); assert.equal(h.walls.length, n - 1); assert.ok(h.gates.includes(x)); assert.ok(wallEnclosed(h));
});

test('na een verloren slag: de bres dichten op de oude plek, stuk voor stuk; verplaatsen kan zolang niet', () => {
  const s = town(3, { age: 3 });
  const all = [...wallSet(s)].sort((a, b) => a - b);
  damageWall(s, 63);
  const b = breachTiles(s, { x: -1, y: 0.05 }, 3);
  assert.equal(wreckWalls(s, [...b, s.gates[0]]), 5);
  assert.ok(!wallEnclosed(s)); assert.equal(breachLeft(s).w.length, 3); assert.equal(breachLeft(s).g.length, 1);
  assert.match(planWallMove(s, [[-1, 0]], 1, 0), /beschadigd/); assert.throws(() => doMoveWalls(s, [[-1, 0]], 1, 0), /beschadigd/);
  const c = breachCost(s);
  assert.equal(c.n, 5); assert.equal(c.ms, 5 * 4 * MIN); assert.equal(c.cost.stone, 5 * WALL_TILE.cost[3].stone + GATE.cost.stone);
  const poor = structuredClone(s); poor.res.stone = c.cost.stone - 1; assert.match(checkFixBreach(poor), /grondstoffen/); assert.throws(() => doFixBreach(poor), /grondstoffen/);
  assert.ok(!poor.wq, 'niets half gedaan');
  const st0 = s.res.stone;
  assert.equal(checkFixBreach(s), null); assert.ok(!s.wq, 'nakijken verandert niets');
  doFixBreach(s, s.t, 1);
  assert.equal(st0 - s.res.stone, c.cost.stone);
  assert.equal(breachLeft(s), null); assert.throws(() => doFixBreach(s), /geen bres/);
  assert.ok(!wallEnclosed(s), 'nog altijd open');
  delete s.wallHp; assert.match(wallMoveBlock(s), /metselaars/);
  advance(s, 19 * MIN, 1); assert.ok(!wallEnclosed(s));
  advance(s, 20 * MIN, 1); assert.ok(wallEnclosed(s));
  assert.deepEqual([...wallSet(s)].sort((x, y) => x - y), all, 'precies zoals voordien'); assert.equal(gateList(s).length, 2);
  assert.ok(!s.rub); assert.equal(wallMoveBlock(s), null);
  // puin dat blijft liggen: geen gratis stuk erin schuiven, tot het na een dag verdwijnt; een ander gebouw op die plek kan
  const p = town(3, { age: 3 }); wreckWalls(p, [tileIndex(-1, 3)]);
  assert.match(wallMoveBlock(p), /puin/);
  const q = structuredClone(p); q.buildings.push({ id: 91, type: 'house', x: -1, y: 3, level: 1 }); assert.equal(breachLeft(q), null); assert.equal(wallMoveBlock(q), null);
  advance(p, WALL_HP.rubble * H + 1, 1); assert.ok(!p.rub); assert.equal(wallMoveBlock(p), null);
});

test('herstellen: even lang als dat niveau bouwen, naar rato van de schade; nieuwe schade betaal je bij', () => {
  for (let L = 1; L <= 5; L++) {
    const s = town(L, { age: 5 }); damageWall(s, 40);
    doRepairWall(s);
    const ms = 0.4 * levelTime('wall', L);
    assert.ok(Math.abs(wallWholeIn(s) - ms) < 1);
    advance(s, Math.floor(ms / 2), 1); assert.ok(Math.abs(wallCond(s) - 80) < 0.1);
    // sneller dan vanzelf, en nooit sneller klaar dan een verbetering die er meteen achteraan komt
    advance(s, Math.ceil(ms) + 1, 1); assert.equal(wallCond(s), 100); assert.ok(!('wallFix' in s) && !('wallHp' in s));
  }
  const s = town(4, { age: 5 }); damageWall(s, 40); doRepairWall(s); damageWall(s, 20);
  assert.equal(wallCond(s), 40); assert.equal(s.wallFix, 40);
  const c = wallRepairCost(s); const full = wallUpCost(s, 4, false);
  assert.equal(c.stone, Math.ceil(full.stone * WALL_HP.cost * 0.2), 'enkel de nieuwe schade');
  assert.ok(wallWholeIn(s) > wallWholeIn(s, 1, true));
  doRepairWall(s); assert.equal(s.wallFix, 60);
  // een niveau verloren tijdens het herstel: wat er te herstellen valt, kan nooit meer zijn dan de schade
  damageWall(s, 70); assert.equal(bLevel(s, 'wall'), 3); assert.equal(wallCond(s), 70); assert.equal(s.wallFix, 30);
});

test('een muur die verbeterd wordt en schade krijgt, is later klaar (niet meteen weer heel)', () => {
  const s = town(3, { age: 5 });
  doUpgrade(s, wallB(s).id, 0, 1);
  advance(s, levelTime('wall', 4) - MIN, 1); // nog één minuut
  damageWall(s, 50);
  const job = s.builds[0];
  assert.equal(job.end, levelTime('wall', 4) + levelTime('wall', 3) / 2, 'de helft van niveau 3 erbij');
  damageWall(s, 40); assert.equal(job.end, levelTime('wall', 4) + 0.9 * levelTime('wall', 3), 'een tweede aanval telt even zwaar');
  damageWall(s, 40); assert.equal(bLevel(s, 'wall'), 2); assert.equal(job.to, 3);
  advance(s, job.end, 1); assert.equal(bLevel(s, 'wall'), 3); assert.equal(wallCond(s), 100);
});

test('server en browser komen op hetzelfde uit, hoe vaak je ook tussendoor rekent', () => {
  const make = () => { const s = town(3, { age: 3 }); damageWall(s, 63); wreckWalls(s, breachTiles(s, { x: 0, y: 1 }, 4)); doRepairWall(s); doFixBreach(s, 0, 2); s.buildings.push({ id: 90, type: 'lodge', x: 1, y: 1, level: 1 }); s.builds.push({ bid: 90, to: 2, start: 0, end: 7 * MIN }); return s; };
  const a = make(); const b = JSON.parse(JSON.stringify(make()));
  const T = 25 * MIN;
  advance(a, T, 2);
  for (let t = 777; t < T; t += 7919) advance(b, t, 2);
  advance(b, T, 2);
  assert.deepEqual(b.walls, a.walls); assert.deepEqual(b.wq, a.wq); assert.ok(Math.abs(wallCond(a) - wallCond(b)) < 1e-6); assert.ok(wallCond(a) > 40 && wallCond(a) < 100);
});

test('de bouwplaats van een muurstuk: elk stadium en elke stand heeft een model, en ze groeit', () => {
  const top = (v) => Math.max(...propScene('wallsite', v).prims.map((q) => q.bb[5]));
  for (const stone of [0, 64]) for (let m = 0; m < 16; m++) {
    const h = [0, 1, 2, 3].map((st) => top(stone + st * 16 + m));
    assert.ok(h.every(Number.isFinite)); assert.ok(h[0] < h[1] && h[1] < h[2] && h[2] < h[3], `v ${stone}, buren ${m}: ${h.map((x) => x.toFixed(2))}`);
  }
});
