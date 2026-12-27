// Muren: één ring per stad (limiet per niveau van het stadscentrum, geen lagen) en het omzetten van oude steden.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newTownState, ensureTerritory, wallCap, wallCount, wallSet, innerWall, trimWalls, wallEnclosed, gateList, checkPlaceWalls,
  doPlaceWalls, checkPlaceGate, doPlaceGate, doBuyLot, checkBuyLot, planWallMove, LAYER_MSG, bLevel,
  wallWork, advance, doUpgrade, doRemoveWalls, damageWall, wallUpCost, wallTileCost, gateCost, upgradeCost,
} from '../public/shared/sim.js';
import { WALLS, WALL_TILE, WALL_HP, GATE, RES, TOWN_GRID, levelCost } from '../public/shared/rules.js';
import { ringOf, ringForAge, tileIndex, tileOf } from '../public/shared/territory.js';
import { wallPlan } from '../functions/lib/botbrain.js';

const RICH = { food: 1e6, wood: 1e6, stone: 1e6, gold: 1e6 };
function town(age = 1, wallL = 1, seed = 4242) {
  const s = newTownState(0, 'greek'); ensureTerritory(s, seed);
  s.buildings.find((b) => b.type === 'tc').level = age;
  s.buildings.find((b) => b.type === 'wall').level = wallL;
  s.res = { ...RICH };
  return s;
}
// een ring langs ring r (met hoeken), met een poort van 2 tegels bovenaan
function ringTiles(r) {
  const N = TOWN_GRID; const out = [];
  for (let j = -r; j < N + r; j++) for (let i = -r; i < N + r; i++) if (Math.max(-i, i - N + 1, -j, j - N + 1) === r) out.push([i, j]);
  return out;
}
function placeRing(s, r) {
  const tiles = ringTiles(r).filter(([i, j]) => !(j === -r && (i === 5 || i === 6)));
  for (let k = 0; k < tiles.length; k += 60) doPlaceWalls(s, tiles.slice(k, k + 60));
  doPlaceGate(s, 5, -r);
  finish(s);
}
// muur zetten kost tijd: wachten tot alles in aanbouw klaar is
function finish(s) { const w = wallWork(s); if (w.length) advance(s, w[w.length - 1].end, 1); }

test('muren: genoeg voor één ring langs de rand van je bouwgrond, per niveau van het stadscentrum', () => {
  for (let a = 1; a <= 5; a++) {
    const s = town(a);
    const k = ringForAge(a);
    assert.equal(wallCap(s), WALLS.base[a], `niveau ${a}`);
    assert.equal(wallCap(s), 4 * (TOWN_GRID + 2 * k) - 4, 'de rand van het bouwvierkant, hoeken inbegrepen');
    placeRing(s, k); // de buitenste ring past precies, met een poort
    assert.equal(wallCount(s), wallCap(s));
    assert.ok(wallEnclosed(s));
    assert.match(checkPlaceWalls(s, [[2, 8]]) || '', /van de \d+ muurstukken/, 'meer kan niet');
  }
  assert.deepEqual(WALLS.base.slice(1), [44, 52, 60, 68, 68]);
});

test('muren: gekochte grond maakt de rand langer en de limiet groter', () => {
  const s = town(2);
  const before = wallCap(s);
  // een lot links van het vierkant (steekt 3 tegels uit)
  assert.equal(checkBuyLot(s, -1, 1), null);
  doBuyLot(s, -1, 1);
  assert.ok(wallCap(s) > before, `${wallCap(s)} > ${before}`);
  assert.ok(wallCap(s) <= before + 8, 'niet meer dan de extra rand');
});

test('muren: maar één ring, een tweede muur binnen (of tegen) de eerste kan niet', () => {
  const s = town(4, 3);
  placeRing(s, 1); // 52 van de 68
  assert.equal(wallCount(s), 52);
  // binnen de ring
  assert.equal(checkPlaceWalls(s, [[2, 3], [3, 3], [4, 3]]), LAYER_MSG);
  // vlak tegen de ring aan, aan de binnenkant
  assert.equal(checkPlaceWalls(s, [[0, 0], [1, 0], [2, 0]]), LAYER_MSG);
  // buiten de ring mag een stukje (het raakt de buitenkant)
  assert.equal(checkPlaceWalls(s, [[-3, 2], [-3, 3], [-3, 4]]), null);
  // een los stuk muur buiten de ring naar binnen verplaatsen kan ook niet (een stuk uit de ring zelf wel: dan is ze open)
  doPlaceWalls(s, [[-3, 3]]); finish(s);
  assert.equal(planWallMove(s, [[-3, 3]], 5, 0), LAYER_MSG);
  assert.notEqual(typeof planWallMove(s, [[-1, 3]], 3, 0), 'string');
  // een open muur in twee lagen raakt overal de buitenkant: mag, maar wie ze sluit, krijgt een dubbele muur
  const o = town(4, 3);
  doPlaceWalls(o, [[-3, 0], [-3, 1], [-3, 2], [-2, 0], [-2, 1], [-2, 2]]); finish(o);
  assert.equal(innerWall(wallSet(o)), -1);
});

test('muren: een poort in een gat telt mee voor de limiet', () => {
  const s = town(2);
  const tiles = ringTiles(1).filter(([i, j]) => !(j === -1 && (i === 5 || i === 6)));
  for (let k = 0; k < tiles.length; k += 60) doPlaceWalls(s, tiles.slice(k, k + 60));
  assert.equal(wallCount(s), 50);
  assert.equal(checkPlaceGate(s, 5, -1), null, 'de poort vult het gat: 52 van de 52');
  doPlaceGate(s, 5, -1);
  assert.equal(wallCount(s), 52);
  finish(s);
  assert.equal(wallCount(s), 52);
  assert.ok(wallEnclosed(s));
});

test('muren: bots zetten hun ring (ring 1, met poorten) binnen de limiet', () => {
  const { walls, gates } = wallPlan();
  assert.ok(walls.length + gates.length <= WALLS.base[2]);
});

test('muren: een oude stad met 5 lagen houdt enkel de buitenste ring, op hetzelfde niveau, en krijgt de rest terug', () => {
  const s = town(4, 5, 777);
  s.walls = []; s.gates = []; delete s.wv;
  // vier ringen (3, 2, 1, 0) en een vijfde binnen het basisvierkant (de rand van 1..10), elk met een poort bovenaan
  const inner = [];
  for (let j = 1; j <= 10; j++) for (let i = 1; i <= 10; i++) if (i === 1 || j === 1 || i === 10 || j === 10) inner.push([i, j]);
  for (const [top, tiles] of [[-3, ringTiles(3)], [-2, ringTiles(2)], [-1, ringTiles(1)], [0, ringTiles(0)], [1, inner]]) {
    for (const [i, j] of tiles) ((i === 5 || i === 6) && j === top ? s.gates : s.walls).push(tileIndex(i, j));
  }
  s.res = { food: 0, wood: 0, stone: 0, gold: 0 };
  const before = wallCount(s);
  assert.ok(before > 3 * wallCap(s));
  const json = JSON.parse(JSON.stringify(s));
  ensureTerritory(s, 777);
  assert.equal(wallCount(s), 68, 'de buitenste ring');
  assert.ok(s.walls.every((x) => { const { i, j } = tileOf(x); return ringOf(i, j) === 3; }));
  assert.ok(wallEnclosed(s), 'nog altijd dicht');
  assert.equal(gateList(s).length, 1, 'met zijn poort');
  assert.equal(innerWall(wallSet(s)), -1, 'geen lagen meer');
  assert.equal(bLevel(s, 'wall'), 5, 'het niveau van de muur blijft');
  assert.equal(s.wcut.n, before - 68);
  assert.ok(s.res.stone > 0 && s.res.wood > 0, 'kosten terug');
  // deterministisch (browser en server) en maar één keer
  ensureTerritory(json, 777);
  assert.deepEqual(json.walls, s.walls); assert.deepEqual(json.gates, s.gates); assert.deepEqual(json.res, s.res);
  const res = { ...s.res };
  ensureTerritory(s, 777);
  assert.deepEqual(s.res, res, 'geen tweede terugbetaling');
  assert.equal(trimWalls(s), 0);
});

test('muren: een oude ring die te lang is, verliest eerst zijn overbodige hoeken; een te grote ring maakt plaats voor de volgende', () => {
  // tijdperk 1 (44), een ring met hoeken op ring 0 + een tweede laag binnenin zonder poort
  const s = town(1, 2, 31);
  s.walls = ringTiles(0).map(([i, j]) => tileIndex(i, j)).filter((x) => { const { i, j } = tileOf(x); return !(j === 0 && (i === 5 || i === 6)); });
  s.gates = [tileIndex(5, 0), tileIndex(6, 0)];
  for (let i = 2; i <= 9; i++) s.walls.push(tileIndex(i, 2));
  delete s.wv;
  ensureTerritory(s, 31);
  assert.equal(wallCount(s), 44);
  assert.ok(wallEnclosed(s));
  assert.equal(innerWall(wallSet(s)), -1);
  // een open stad met te veel losse muur houdt haar grootste stukken
  const o = town(1, 1, 32);
  o.walls = []; o.gates = [];
  for (let j = 0; j < 12; j += 2) for (let i = 0; i < 11; i++) o.walls.push(tileIndex(i, j)); // 6 lange muren van 11
  delete o.wv;
  ensureTerritory(o, 32);
  assert.ok(wallCount(o) <= wallCap(o));
  assert.equal(wallCount(o), 44);
});

// ---------- wat muur kost (22/12/2026: "maak het upgraden van muren veel duurder, nu zijn direct alle muren gedaan") ----------
const spent = (s, f) => { s.res = { ...RICH }; f(); const o = {}; for (const r of RES) if (RICH[r] - s.res[r]) o[r] = RICH[r] - s.res[r]; return o; };
const sum = (c) => RES.reduce((a, r) => a + (c[r] || 0), 0);
const wallB = (s) => s.buildings.find((b) => b.type === 'wall');
const upgraded = (s) => { const c = spent(s, () => doUpgrade(s, wallB(s).id, s.t, 1)); advance(s, s.builds[0].end + 1, 1); return c; };

test('muur verbeteren: je betaalt voor elk muurstuk en elke poorttegel die er staat', () => {
  const s = town(5, 1); placeRing(s, 1);
  const n = wallCount(s);
  for (let to = 2; to <= 5; to++) {
    const want = { ...levelCost('wall', to) };
    for (const r of RES) if (WALL_TILE.cost[to][r]) want[r] = (want[r] || 0) + n * WALL_TILE.cost[to][r];
    assert.deepEqual(upgradeCost(s, wallB(s)), want);
    assert.ok(sum(want) >= 6 * sum(levelCost('wall', to)), `niveau ${to}: veel duurder dan vroeger (${sum(want)} tegen ${sum(levelCost('wall', to))})`);
    assert.deepEqual(upgraded(s), want);
    assert.equal(bLevel(s, 'wall'), to);
  }
  // zonder muurstukken enkel de prijs van de stadsmuur zelf; te weinig grondstoffen = kan niet
  assert.deepEqual(wallUpCost(town(5, 4), 5), levelCost('wall', 5));
  const poor = town(5, 4); placeRing(poor, 1); poor.res = { food: 0, wood: 2000, stone: 2000, gold: 0 };
  assert.throws(() => doUpgrade(poor, wallB(poor).id, 0, 1), /grondstoffen/);
});

test('muur: afbreken, verbeteren en terugplaatsen is nooit goedkoper; tijdens een verbetering plaats je aan de nieuwe prijs', () => {
  for (let L = 1; L <= 4; L++) {
    const a = town(5, L); placeRing(a, 1); const up = sum(upgraded(a));
    const b = town(5, L); placeRing(b, 1); doRemoveWalls(b, [...b.walls, ...b.gates].map((x) => { const { i, j } = tileOf(x); return [i, j]; }));
    const cheat = sum(upgraded(b)) + sum(spent(b, () => placeRing(b, 1)));
    assert.ok(cheat >= up, `niveau ${L} naar ${L + 1}: ${cheat} tegen ${up}`);
    // en ook niet door te plaatsen terwijl de verbetering loopt
    const c = town(5, L); doUpgrade(c, wallB(c).id, 0, 1);
    assert.deepEqual(wallTileCost(c), WALL_TILE.cost[L + 1]);
    assert.deepEqual(spent(c, () => doPlaceWalls(c, [[0, -1]])), WALL_TILE.cost[L + 1]);
  }
  // een poort in een gat van de muur: ook haar twee muurstukken betalen
  const s = town(5, 5);
  assert.deepEqual(gateCost(s, 0), GATE.cost);
  assert.equal(gateCost(s, 2).stone, GATE.cost.stone + 2 * WALL_TILE.cost[5].stone);
});

test('muur: een niveau dat in een slag verloren ging, herbouw je goedkoper, daarna weer aan de volle prijs', () => {
  const s = town(5, 4); placeRing(s, 1);
  const full = wallUpCost(s, 4);
  assert.equal(damageWall(s, 150).levels, 1);
  assert.equal(bLevel(s, 'wall'), 3);
  const c = upgradeCost(s, wallB(s));
  for (const r of RES) assert.equal(c[r] || 0, Math.ceil((full[r] || 0) * WALL_HP.rebuild));
  assert.deepEqual(upgraded(s), c);
  assert.equal(s.wallTop, undefined, 'alles staat er weer');
  assert.deepEqual(upgradeCost(s, wallB(s)), wallUpCost(s, 5, false), 'niveau 5 had hij nog nooit: volle prijs');
});
