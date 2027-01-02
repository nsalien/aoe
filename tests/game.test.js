// Uitvoeren met: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newTownState, advance, doBuild, doUpgrade, doTrain, doAssign, setRally, newVillagerJob, slots, popCap, capacity, rates, bLevel,
  totalVillagers, checkTrain, canPlaceAt, townScore, GameError,
} from '../public/shared/sim.js';
import { resolveBattle, computeLoot, carryCapacity } from '../public/shared/battle.js';
import { generateTerrain, generateCamps, teamRegion, findSpot, isBuildable } from '../public/shared/worldgen.js';
import { levelCost, levelTime, unitTime, GATHER_RATE, MAX_TEAMS } from '../public/shared/rules.js';

const H = 3600000;

test('grondstoffen groeien met de verzamelsnelheid', () => {
  const s = newTownState(0);
  advance(s, H, 1);
  assert.equal(Math.round(s.res.food), 300 + 3 * GATHER_RATE.food);
  assert.equal(Math.round(s.res.wood), 300 + 3 * GATHER_RATE.wood);
  assert.equal(s.res.gold, 100);
});

test('opslag begrenst de grondstoffen', () => {
  const s = newTownState(0);
  advance(s, 1000 * H, 1);
  assert.equal(s.res.food, capacity(s));
});

test('gebouw wordt op tijd afgewerkt en geeft werkplekken', () => {
  const s = newTownState(0);
  const before = slots(s).food;
  doBuild(s, 'farm', 1, 1, 0, 1);
  assert.equal(s.builds.length, 1);
  const end = levelTime('farm', 1, 1);
  advance(s, end - 1, 1);
  assert.equal(s.buildings.find((b) => b.type === 'farm').level, 0);
  advance(s, end, 1);
  assert.equal(s.buildings.find((b) => b.type === 'farm').level, 1);
  assert.equal(slots(s).food, before + 4);
  assert.equal(s.builds.length, 0);
});

test('bouwen kost grondstoffen en overlappen kan niet', () => {
  const s = newTownState(0);
  doBuild(s, 'house', 0, 0, 0, 1);
  assert.equal(s.res.wood, 300 - levelCost('house', 1).wood);
  assert.equal(canPlaceAt(s, 'house', 0, 0), false);
  assert.equal(canPlaceAt(s, 'house', 5, 5), false, 'stadscentrum staat in het midden');
  assert.throws(() => doBuild(s, 'house', 0, 0, 0, 1), GameError);
});

test('maximaal twee bouwers in de eerste tijdperken', () => {
  const s = newTownState(0);
  s.res = { food: 9999, wood: 9999, stone: 9999, gold: 9999 };
  doBuild(s, 'house', 0, 0, 0, 1);
  doBuild(s, 'house', 1, 0, 0, 1);
  assert.throws(() => doBuild(s, 'house', 2, 0, 0, 1), /bouwers/);
});

test('training levert eenheden één voor één op', () => {
  const s = newTownState(0);
  s.res = { food: 9999, wood: 9999, stone: 9999, gold: 9999 };
  doBuild(s, 'barracks', 0, 0, 0, 1);
  advance(s, levelTime('barracks', 1, 1), 1);
  const t0 = s.t;
  doTrain(s, 'spear', 3, t0, 1);
  const dur = unitTime('spear', 1, 1);
  advance(s, t0 + dur * 2 + 10, 1);
  assert.equal(s.units.spear, 2);
  advance(s, t0 + dur * 3, 1);
  assert.equal(s.units.spear, 3);
  assert.equal(s.queues.barracks, undefined);
});

test('nieuwe dorpelingen gaan aan het werk', () => {
  const s = newTownState(0);
  doTrain(s, 'villager', 2, 0, 1);
  advance(s, H, 1);
  assert.equal(totalVillagers(s), 8);
  assert.equal(s.villagers.idle, 0);
});

test('nieuwe dorpelingen gaan naar de gekozen taak, en is die vol naar een andere plek met werk', () => {
  const s = newTownState(0); // stadscentrum: 2 plaatsen voor goud, 3/5 boeren, 3/5 houthakkers
  setRally(s, 'gold');
  assert.deepEqual([s.villagers.food, s.villagers.wood, s.villagers.gold], [3, 3, 0], 'de verdeling van nu blijft');
  s.res.food = 9999;
  doTrain(s, 'villager', 4, 0, 1);
  advance(s, H, 1);
  assert.equal(s.villagers.gold, 2, 'eerst de gekozen taak');
  assert.equal(s.villagers.food, 5, 'vol: dan waar er nog plaats is');
  assert.equal(s.villagers.idle, 0, 'niemand staat stil zolang er ergens werk is');
  assert.equal(newVillagerJob(s), 'wood');
  doBuild(s, 'goldmine', 1, 1, H, 1);
  advance(s, 2 * H, 1);
  assert.equal(newVillagerJob(s), 'gold', 'weer plaats: opnieuw naar goud');
  // vissen gekozen maar geen havenhuis (meer): zoals automatisch
  setRally(s, 'fish');
  assert.equal(newVillagerJob(s), 'wood');
  // nergens plaats: zonder werk
  s.villagers = { ...slots(s), idle: 0 };
  assert.equal(newVillagerJob(s), null);
  assert.throws(() => setRally(s, 'idle'), /taak/);
});

test('bevolkingslimiet wordt afgedwongen', () => {
  const s = newTownState(0);
  s.res = { food: 99999, wood: 99999, stone: 99999, gold: 99999 };
  assert.equal(popCap(s), 10);
  assert.match(checkTrain(s, 'villager', 5), /bevolking/);
  assert.equal(checkTrain(s, 'villager', 4), null);
  assert.match(checkTrain(s, 'villager', 2, 3), /bevolking/, 'troepen onderweg tellen mee');
});

test('verdeling van dorpelingen wordt gecontroleerd', () => {
  const s = newTownState(0);
  doAssign(s, { food: 5, wood: 1, stone: 0, gold: 0 });
  assert.equal(s.villagers.food, 5);
  assert.throws(() => doAssign(s, { food: 6, wood: 0, stone: 0, gold: 0 }), /werkplekken/);
  assert.throws(() => doAssign(s, { food: 5, wood: 5, stone: 0, gold: 0 }), /dorpelingen/);
});

test('nieuw tijdperk verhoogt productie en opslag', () => {
  const s = newTownState(0);
  s.res = { food: 99999, wood: 99999, stone: 99999, gold: 99999 };
  const r1 = rates(s).food;
  doUpgrade(s, 1, 0, 1);
  advance(s, levelTime('tc', 2, 1), 1);
  assert.equal(bLevel(s, 'tc'), 2);
  assert.ok(rates(s).food > r1);
  assert.equal(capacity(s), 6000);
  assert.ok(townScore(s) > 22);
});

test('snelheid versnelt bouwen en verzamelen', () => {
  assert.equal(levelTime('house', 1, 10), levelTime('house', 1, 1) / 10);
  const s = newTownState(0);
  advance(s, H / 10, 10);
  assert.equal(Math.round(s.res.food), 300 + 3 * GATHER_RATE.food);
});

test('sterkere aanvaller wint en verliest minder', () => {
  const r = resolveBattle({ attUnits: { sword: 100 }, groups: [{ key: 'home', units: { spear: 20 } }], baseDef: 50 });
  assert.equal(r.attWins, true);
  assert.equal(r.groupsLeft[0].units.spear, 0);
  assert.ok(r.attLeft.sword > 80 && r.attLeft.sword < 100);
});

test('speerdragers houden ruiters tegen', () => {
  const r = resolveBattle({ attUnits: { rider: 30 }, groups: [{ key: 'home', units: { spear: 40 } }] });
  assert.equal(r.attWins, false);
  assert.equal(r.attLeft.rider, 0);
});

test('muren versterken de verdediging en rammen breken ze', () => {
  const groups = [{ key: 'home', units: { spear: 30 } }];
  const noWall = resolveBattle({ attUnits: { sword: 40 }, groups });
  const wall = resolveBattle({ attUnits: { sword: 40 }, groups, wall: 5 });
  assert.ok(wall.D > noWall.D);
  const rams = resolveBattle({ attUnits: { sword: 60, ram: 14 }, groups, wall: 3 });
  assert.equal(rams.attWins, true);
  assert.ok(rams.wallHit >= 100, 'de rammen kosten de muur minstens een niveau aan levens');
  assert.ok(rams.breaches >= 2, 'en slaan bressen');
});

test('muren zonder belegeringstuig: de aanval verzwakt (ruiters het meest), de verdediging wordt sterker; rammen heffen dat op', () => {
  const groups = [{ key: 'home', units: { spear: 20, archer: 20 } }];
  const run = (att, wall) => resolveBattle({ attUnits: att, groups, wall });
  // 100 ridders: tegen muur 5 een pak zwakker dan zonder muur, tegen muur 1 maar een beetje
  const k0 = run({ knight: 100 }, 0); const k1 = run({ knight: 100 }, 1); const k5 = run({ knight: 100 }, 5);
  assert.equal(k0.wallPen, 1);
  assert.ok(k5.wallPen < 0.6 && k5.wallPen < k1.wallPen && k1.wallPen < 1, `ridders: ${k1.wallPen} / ${k5.wallPen}`);
  assert.ok(k5.A < k0.A * 0.6 && k5.D > k0.D * 1.6, 'muur 5: aanval min 40%, verdediging x1,6 en meer');
  // voetvolk minder, schutters het minst
  const s5 = run({ sword: 100 }, 5); const a5 = run({ archer: 100 }, 5);
  assert.ok(k5.wallPen < s5.wallPen && s5.wallPen < a5.wallPen && a5.wallPen < 1);
  // rammen heffen de muur op: 1 per niveau (ook het voetvolk hakt een beetje mee, samen hooguit een half niveau)
  const r5 = run({ knight: 100, ram: 5 }, 5);
  assert.equal(r5.wallEff, 0); assert.equal(r5.wallPen, 1);
  const r2 = run({ knight: 100, ram: 2 }, 5);
  assert.ok(r2.wallEff === 2.5 && r2.wallPen > k5.wallPen, `een paar rammen helpen al: ${r2.wallEff}`);
  const f = run({ sword: 100 }, 5);
  assert.ok(f.wallEff === 4.5, `voetvolk telt samen hooguit als een half niveau: ${f.wallEff}`);
  // wie wint, kost de muur levens: zonder rammen enkel de bestorming (en wat het voetvolk hakte), met rammen veel meer
  const weak = [{ key: 'home', units: { spear: 2 } }];
  const noRam = resolveBattle({ attUnits: { knight: 100 }, groups: weak, wall: 3 });
  const withRam = resolveBattle({ attUnits: { knight: 100, ram: 6 }, groups: weak, wall: 3 });
  assert.ok(noRam.attWins && withRam.attWins);
  assert.ok(noRam.wallHit >= 15 && noRam.wallHit < 50 && noRam.breaches === 0, `zonder rammen: ${noRam.wallHit}% en geen bres`);
  assert.ok(withRam.wallHit >= noRam.wallHit + 60 && withRam.breaches === 2, `met rammen: ${withRam.wallHit}%, ${withRam.breaches} bressen`);
  // de verdediger wint: zijn muur verliest niets
  const lost = resolveBattle({ attUnits: { knight: 10, ram: 2 }, groups, wall: 3 });
  assert.ok(!lost.attWins && lost.wallHit === 0 && lost.breaches === 0);
});

test('buit wordt eerlijk verdeeld en past in de rugzak', () => {
  const loot = computeLoot({ food: 1000, wood: 50, stone: 1000, gold: 0 }, 900);
  assert.equal(loot.wood, 50);
  assert.equal(loot.gold, 0);
  assert.ok(loot.food + loot.wood + loot.stone + loot.gold <= 900);
  assert.ok(loot.food >= 420);
  assert.equal(carryCapacity({ spear: 10, rider: 2 }), 10 * 40 + 2 * 100);
});

test('wereld is deterministisch en startgebieden zijn bebouwbaar', () => {
  const a = generateTerrain(1234, 56);
  const b = generateTerrain(1234, 56);
  assert.deepEqual(a.tiles, b.tiles);
  for (let slot = 0; slot < MAX_TEAMS; slot++) {
    const r = teamRegion(1234, 56, slot);
    const spot = findSpot(a, r.x, r.y, [], 4);
    assert.ok(spot && Math.hypot(spot.x - r.x, spot.y - r.y) < 3, `team ${slot} heeft een plek dichtbij`);
    assert.ok(isBuildable(a.tiles[spot.y * 56 + spot.x]));
  }
  const camps = generateCamps(1234, 56, a, 12);
  assert.ok(camps.length >= 30);
  assert.ok(camps.filter((c) => c.level === 1).length >= 12);
});

// ---------- vondsten ----------
import { ensureBonus, doHarvest, harvestTime, checkHarvest, harvesting } from '../public/shared/sim.js';
import { BONUS } from '../public/shared/rules.js';

test('vondsten verschijnen deterministisch en nooit meer dan het maximum', () => {
  const a = newTownState(1000);
  const b = newTownState(1000);
  advance(a, 1000 + 24 * H, 1);
  advance(b, 1000 + 7 * H, 1);
  advance(b, 1000 + 24 * H, 1);
  assert.deepEqual(a.nodes, b.nodes, 'zelfde vondsten, ook als je in stappen rekent');
  assert.equal(a.nodes.length, BONUS.maxNodes);
  for (const n of a.nodes) {
    assert.ok(BONUS.kinds[n.kind]);
    const outside = n.gx < 0 || n.gy < 0 || n.gx > 12 || n.gy > 12;
    assert.ok(outside, 'vondsten liggen rond de stad, niet op bouwgrond');
  }
});

test('een dorpeling oogst een vondst en gaat daarna terug aan het werk', () => {
  const s = newTownState(0);
  advance(s, 2 * H, 1);
  assert.ok(s.nodes.length > 0);
  const node = s.nodes[0];
  const before = { ...s.villagers };
  const resBefore = s.res[node.res];
  const hv = doHarvest(s, node.id, 'wood', s.t);
  assert.equal(s.villagers.wood, before.wood - 1, 'de houthakker legt zijn werk even neer');
  assert.equal(totalVillagers(s), 6, 'de dorpeling telt nog mee');
  assert.equal(harvesting(s), 1);
  assert.match(checkHarvest(s, node.id), /onderweg/);
  assert.throws(() => doAssign(s, { food: 3, wood: 3, stone: 0, gold: 0 }), /dorpelingen/, 'wie op pad is, kan je niet verdelen');
  advance(s, hv.end, 1);
  assert.equal(s.villagers.wood, before.wood, 'terug aan het werk');
  assert.ok(!s.nodes.some((n) => n.id === node.id), 'vondst is weg');
  assert.ok(s.res[node.res] >= Math.min(capacity(s), resBefore + node.amount) - 1, 'grondstoffen ontvangen');
  assert.equal(harvesting(s), 0);
});

test('oogsten duurt langer naarmate de vondst verder ligt', () => {
  const near = harvestTime({ gx: 6, gy: 13 });
  const far = harvestTime({ gx: -1.5, gy: -1.5 });
  assert.ok(far > near);
  assert.ok(near >= BONUS.gatherMs);
});

test('oude steden zonder vondsten worden netjes bijgewerkt', () => {
  const s = newTownState(0);
  delete s.nodes;
  ensureBonus(s, 1);
  assert.deepEqual(s.nodes, []);
  assert.ok(s.nextNode > s.t);
  assert.throws(() => doHarvest(s, 999, null, 0), /niet meer/);
});

// ---------- eigen gebied ----------
import {
  ensureTerritory, doFieldSend, doFieldOrder, canChop, groupPos, isBuildable as tileBuildable, depLeft, depGrowth, campSize, raidSize, depositInfo, preyLies,
} from '../public/shared/sim.js';
import { territory, exHas, exDecode, exEncode, T_W, T_MIN, tileIndex, TILE } from '../public/shared/territory.js';
import { WILD, FIELD, BEASTS, TECH_LIVE } from '../public/shared/rules.js';

function terrTown(seed = 5) {
  const s = newTownState(0);
  s.res = { food: 500, wood: 500, stone: 500, gold: 500 };
  ensureTerritory(s, seed);
  advance(s, 1000, 1);
  return s;
}
const arrive = (s, g) => advance(s, g.t1 + 1, 1);
// tot het einde van de route (alle tussenstops)
const arriveAll = (s, g) => { for (let k = 0; k < 50 && g.pending; k++) advance(s, g.t1 + 1, 1); };
// alle tegels waar een groep over loopt (de hele route met tussenstops)
function routeTiles(g) {
  const pts = [{ x: g.x0, y: g.y0 }, { x: g.x1, y: g.y1 }, ...(g.via || [])];
  const out = [];
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1]; const b = pts[k]; const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05) + 1;
    for (let q = 0; q <= n; q++) out.push([Math.floor(a.x + ((b.x - a.x) * q) / n), Math.floor(a.y + ((b.y - a.y) * q) / n)]);
  }
  return out;
}
const fightOver = (s) => advance(s, s.t + 5 * 60000, 1); // gevechten duren hooguit enkele minuten

test('het bouwvierkant groeit mee met het tijdperk', () => {
  const s = terrTown();
  assert.equal(canPlaceAt(s, 'house', -1, 3), false);
  s.buildings.find((b) => b.type === 'tc').level = 2;
  assert.equal(canPlaceAt(s, 'house', -1, 3), true);
  assert.equal(canPlaceAt(s, 'house', -2, 3), false);
});

test('het gebied rond de stad is ontdekt, de wildernis nog niet', () => {
  const s = terrTown();
  const b = exDecode(s.terr.ex);
  assert.ok(exHas(b, 0, 0) && exHas(b, -4, 5));
  assert.equal(exHas(b, T_MIN + 1, T_MIN + 1), false);
});

test('een dorpeling verkent de mist en komt daarna terug aan het werk', () => {
  const s = terrTown();
  const before = s.villagers.wood;
  const g = doFieldSend(s, { villager: 'wood' }, null, { x: -14, y: 6 }, null, s.t);
  assert.equal(s.villagers.wood, before - 1);
  assert.equal(totalVillagers(s), 6, 'de verkenner telt nog mee als dorpeling');
  const terr = territory(s.terr.seed);
  assert.ok(routeTiles(g).every(([i, j]) => terr.tiles[tileIndex(i, j)] !== TILE.WATER), 'niet door het water');
  arriveAll(s, g);
  assert.ok(exHas(exDecode(s.terr.ex), -14, 6), 'het doel is ontdekt');
  assert.ok(exHas(exDecode(s.terr.ex), -10, 6), 'de weg ernaartoe ook');
  doFieldOrder(s, g.id, null, { type: 'home' }, s.t);
  arriveAll(s, g);
  assert.equal(s.field.length, 0);
  assert.equal(s.villagers.wood, before, 'terug aan het werk');
});

test('bos kappen geeft hout en nieuwe bouwgrond', () => {
  const s = terrTown();
  const terr = territory(s.terr.seed);
  const tree = terr.trees.find((t) => canChop(s, t.i, t.j));
  assert.ok(tree, 'er is een boom aan de rand');
  assert.equal(tileBuildable(s, tree.i, tree.j), false);
  const wood = s.res.wood;
  const g = doFieldSend(s, { villager: 'food' }, null, null, { type: 'tree', i: tree.i, j: tree.j }, s.t);
  arrive(s, g);
  assert.ok(g.work && g.work.type === 'chop');
  advance(s, g.work.end + 1, 1);
  assert.ok(tileBuildable(s, tree.i, tree.j), 'de tegel is nu bouwgrond');
  assert.ok(s.res.wood >= wood + FIELD.chopWood - 1);
  assert.throws(() => doFieldSend(s, { villager: 'food' }, null, null, { type: 'tree', i: T_MIN + 1, j: T_MIN + 1 }, s.t), /kappen|Kies/);
});

test('een wilde bron ontginnen nadat je ze ontdekt hebt', () => {
  const s = terrTown();
  const d = territory(s.terr.seed).deposits.find((x) => x.kind === 'gold');
  assert.throws(() => doFieldSend(s, { villager: 'wood' }, null, null, { type: 'dep', id: d.id }, s.t), /ontdekt/);
  const scout = doFieldSend(s, { villager: 'wood' }, null, { x: d.x, y: d.y }, null, s.t);
  arrive(s, scout);
  doFieldOrder(s, scout.id, null, { type: 'dep', id: d.id }, s.t);
  arrive(s, scout);
  assert.equal(scout.work.type, 'gather');
  const gold = s.res.gold;
  advance(s, s.t + 3600000, 1);
  assert.ok(s.res.gold > gold, 'goud komt binnen');
  assert.ok(depLeft(s, d) < WILD.deposits.gold.amount);
  advance(s, s.t + 200 * 3600000, 1);
  assert.equal(depLeft(s, d), 0, 'uitgeput');
  assert.ok(!s.field.some((g) => g.work), 'de dorpeling stopt');
});

test('een wilde bron levert per dorpeling duidelijk meer op dan een werkplek in de stad', () => {
  const s = terrTown();
  const d = territory(s.terr.seed).deposits.find((x) => x.kind === 'gold');
  const g = doFieldSend(s, { villager: 'wood', n: 3 }, null, { x: d.x, y: d.y }, null, s.t);
  assert.equal(g.units.villager, 3);
  arrive(s, g);
  doFieldOrder(s, g.id, null, { type: 'dep', id: d.id }, s.t);
  arrive(s, g);
  assert.equal(g.work.type, 'gather');
  const gold = s.res.gold;
  const town = rates(s, 1).gold;
  advance(s, s.t + 3600000, 1);
  const perVillager = (s.res.gold - gold - town) / 3;
  assert.ok(perVillager >= 2 * GATHER_RATE.gold, `aan de bron ${perVillager.toFixed(1)}/u, in de stad ${GATHER_RATE.gold}/u`);
  assert.ok(Math.abs(perVillager - GATHER_RATE.gold * FIELD.gatherEff) < 0.5);
});

test('voorraad van een wilde bron: totaal, wat er nog in zit en wanneer ze leeg is', () => {
  const s = terrTown();
  const d = territory(s.terr.seed).deposits.find((x) => x.kind === 'stone');
  let info = depositInfo(s, d, 1);
  assert.deepEqual([info.total, info.left, info.n, info.rate, info.end], [WILD.deposits.stone.amount, WILD.deposits.stone.amount, 0, 0, null]);
  const g = doFieldSend(s, { villager: 'wood', n: 2 }, null, { x: d.x, y: d.y }, null, s.t);
  arrive(s, g);
  doFieldOrder(s, g.id, null, { type: 'dep', id: d.id }, s.t);
  arrive(s, g);
  info = depositInfo(s, d, 1);
  assert.equal(info.n, 2);
  assert.ok(Math.abs(info.rate - 2 * GATHER_RATE.stone * FIELD.gatherEff) < 1e-9);
  // tussen twee berekeningen in loopt de voorraad gewoon verder af (zoals de browser ze tekent)
  const later = depositInfo(s, d, 1, s.t + 1800000);
  assert.ok(Math.abs(info.left - later.left - info.rate / 2) < 1e-6);
  // en ze is leeg op het voorspelde tijdstip
  advance(s, info.end + 1, 1);
  assert.equal(depLeft(s, d), 0);
  assert.equal(depositInfo(s, d, 1).end, null);
});

// een bron met n dorpelingen helemaal leegmaken; geeft de bron terug
function emptyDeposit(s, kind, speed = 1) {
  const d = territory(s.terr.seed).deposits.find((x) => x.kind === kind);
  const g = doFieldSend(s, { villager: 'wood', n: 3 }, null, { x: d.x, y: d.y }, null, s.t);
  const go = () => { for (let k = 0; k < 40 && g.pending; k++) advance(s, g.t1 + 1, speed); };
  go();
  doFieldOrder(s, g.id, null, { type: 'dep', id: d.id }, s.t);
  go();
  assert.equal(g.work.type, 'gather');
  advance(s, depositInfo(s, d, speed).end + 1, speed);
  assert.equal(depLeft(s, d), 0);
  return d;
}

test('bessenstruiken en eikenbos groeien terug, goud en steen niet', () => {
  for (const kind of ['food', 'wood']) {
    const s = terrTown();
    const D = WILD.deposits[kind];
    const d = emptyDeposit(s, kind);
    assert.ok(s.terr.log.some((e) => e.text === D.gone));
    const g = depGrowth(s, d);
    const hours = (g.at - g.from) / 3600000;
    assert.ok(hours >= D.regrow[0] && hours <= D.regrow[1], `${kind}: ${hours} uur`);
    advance(s, g.at - 1000, 1);
    assert.equal(depLeft(s, d), 0, 'nog niet');
    assert.ok(depGrowth(s, d).p > 0.99);
    const [t1, t2] = [structuredClone(s), structuredClone(s)]; // in één keer of in stappen: zelfde uitkomst
    advance(t1, g.at + 7200000, 1);
    advance(t2, g.at, 1); advance(t2, g.at + 1000, 1); advance(t2, g.at + 7200000, 1);
    assert.deepEqual(t1.terr, t2.terr);
    assert.equal(depLeft(t1, d), D.amount, 'weer de volle voorraad');
    assert.equal(depGrowth(t1, d), null);
    assert.equal(t1.terr.log.filter((e) => e.text === D.back).length, 1);
    // en daarna kan je er gewoon opnieuw aan beginnen, met een andere wachttijd
    t1.villagers.wood = 3;
    assert.equal(emptyDeposit(t1, kind).id, d.id);
    const g2 = depGrowth(t1, d);
    assert.notEqual(g2.at - g2.from, g.at - g.from);
  }
  for (const kind of ['gold', 'stone']) {
    const s = terrTown();
    const d = emptyDeposit(s, kind);
    assert.equal(depGrowth(s, d), null);
    advance(s, s.t + 500 * 3600000, 1);
    assert.equal(depLeft(s, d), 0, `${kind} blijft op`);
  }
});

test('teruggroeien volgt de spelsnelheid, en ook wat vroeger al leeg was, groeit terug', () => {
  const s = terrTown();
  const d = emptyDeposit(s, 'food', 10);
  const g = depGrowth(s, d);
  assert.ok(g.at - g.from <= (WILD.deposits.food.regrow[1] * 3600000) / 10);
  // een stad van voor deze regel: enkel dep = 0, zonder back
  const old = terrTown();
  const deps = territory(old.terr.seed).deposits;
  const wood = deps.find((x) => x.kind === 'wood'); const gold = deps.find((x) => x.kind === 'gold'); const food = deps.find((x) => x.kind === 'food');
  old.terr.dep = { [wood.id]: 0, [gold.id]: 0, [food.id]: 12 };
  const copy = structuredClone(old);
  advance(old, old.t + 1000, 1);
  assert.ok(depGrowth(old, wood) && !depGrowth(old, gold) && !depGrowth(old, food), 'enkel wat helemaal leeg is');
  advance(copy, copy.t + 1000 * 3600000, 1);
  assert.deepEqual([wood, gold, food].map((x) => depLeft(copy, x)), [WILD.deposits.wood.amount, 0, 12]);
});

test('een wild dier doden en daarna slachten levert voedsel op (met soldaten of een dorpeling)', () => {
  const s = terrTown();
  s.units = { spear: 12 };
  const boar = territory(s.terr.seed).boars[0];
  const g = doFieldSend(s, { units: { spear: 12 } }, null, { x: boar.x, y: boar.y }, null, s.t);
  arrive(s, g);
  const f0 = s.res.food;
  assert.throws(() => doFieldOrder(s, g.id, null, { type: 'prey', id: boar.id }, s.t), /geen gedood dier/);
  doFieldOrder(s, g.id, null, { type: 'boar', id: boar.id }, s.t);
  arrive(s, g);
  assert.ok(s.terr.fights.length === 1 && g.fight, 'het gevecht is bezig');
  fightOver(s);
  assert.ok(!g.fight && !s.terr.fights.length, 'het gevecht is voorbij');
  assert.ok(preyLies(s, boar.id, s.t), 'het gedode dier ligt er');
  assert.ok(s.res.food - f0 < 60, 'nog geen buit: eerst slachten');
  assert.ok(s.terr.log.some((l) => l.kind === 'prey' && l.text.startsWith(BEASTS[s.civ].name)), 'de melding noemt het dier van het volk');
  // twee groepen tegelijk: het vlees telt maar één keer
  const v = doFieldSend(s, { villager: 'idle' }, null, null, { type: 'prey', id: boar.id }, s.t);
  doFieldOrder(s, g.id, null, { type: 'prey', id: boar.id }, s.t);
  arrive(s, g);
  assert.equal(g.work && g.work.type, 'cut');
  const food = s.res.food;
  advance(s, Math.max(v.t1, s.t) + WILD.boar.cutMs + 60000, 1);
  assert.ok(s.res.food >= food + WILD.boar.loot.food - 1 && s.res.food < food + WILD.boar.loot.food * 1.6);
  assert.equal(s.terr.log.filter((l) => l.kind === 'boar').length, 1);
  assert.ok(!preyLies(s, boar.id, s.t) && !g.work, 'geslacht; de soldaten blijven staan');
  assert.ok(s.field.includes(g));
  assert.throws(() => doFieldOrder(s, g.id, null, { type: 'prey', id: boar.id }, s.t), /geen gedood dier/);
  assert.throws(() => doFieldOrder(s, g.id, null, { type: 'boar', id: boar.id }, s.t), /niet meer/);
});

test('een klein groepje jaagt een wild dier neer; dorpelingen jagen niet', () => {
  const s = terrTown();
  s.units = { spear: 3 };
  const boar = territory(s.terr.seed).boars[0];
  const g = doFieldSend(s, { units: { spear: 3 } }, null, { x: boar.x, y: boar.y }, null, s.t);
  arrive(s, g);
  doFieldOrder(s, g.id, null, { type: 'boar', id: boar.id }, s.t);
  arrive(s, g);
  fightOver(s);
  assert.ok(s.terr.log.some((l) => l.kind === 'prey'), 'gedood');
  // blijft het liggen tot er een nieuw dier rondloopt, dan is het weg
  assert.ok(preyLies(s, boar.id, s.t) && !preyLies(s, boar.id, s.terr.boar[boar.id]));
  const left = s.field.find((x) => x.id === g.id) || { units: {} };
  assert.ok(left.units.spear >= 2, 'hooguit één speerdrager verloren');
  assert.ok(left.hp.spear.some((h) => h < 45), 'wie geraakt werd, heeft minder levenspunten');
  const v = doFieldSend(s, { villager: 'food' }, null, { x: boar.x, y: boar.y }, null, s.t);
  assert.throws(() => doFieldOrder(s, v.id, null, { type: 'boar', id: boar.id }, s.t), /Dorpelingen vechten niet/);
});

test('browser en server berekenen hetzelfde pad als de server het tijdstip van de klik gebruikt', () => {
  const base = terrTown();
  const at = 5000;
  // browser: meteen bij de klik
  const c = structuredClone(base);
  advance(c, at, 1);
  const gc = doFieldSend(c, { villager: 'food' }, null, { x: -6, y: 4 }, null, at);
  // server: krijgt de opdracht iets later binnen, met hetzelfde tijdstip
  const s = structuredClone(base);
  advance(s, at + 400, 1);
  const gs = doFieldSend(s, { villager: 'food' }, null, { x: -6, y: 4 }, null, at);
  assert.equal(gs.id, gc.id);
  assert.deepEqual(groupPos(gs, at + 2000), groupPos(gc, at + 2000));
  advance(c, at + 60000, 1); advance(s, at + 60000, 1);
  assert.deepEqual(s.field, c.field);
  assert.equal(s.terr.ex, c.terr.ex);
});

test('barbarenkamp verwoesten stopt de overvallen even', () => {
  const s = terrTown();
  s.units = { sword: 60 };
  const camp = territory(s.terr.seed).camp;
  const g = doFieldSend(s, { units: { sword: 60 } }, null, { x: camp.x, y: camp.y }, null, s.t);
  arrive(s, g);
  fightOver(s);
  assert.ok(s.terr.camp.down > s.t, 'kamp ligt in puin');
  assert.ok(s.terr.camp.next >= s.terr.camp.down, 'geen overval zolang het kamp plat ligt');
});

test('barbaren overvallen een onverdedigde stad (na 15 minuten waarschuwing)', () => {
  const s = terrTown();
  s.units = {};
  const at = s.terr.camp.next;
  assert.ok(at >= WILD.raid.firstHours * 3600000, 'niet in de eerste uren van een nieuwe stad (gemaakt op t = 0)');
  advance(s, at + 1, 1);
  const raid = s.terr.camp.raid;
  assert.ok(raid && raid.at === at + WILD.raid.warnMs, 'ze trekken naar je dorp');
  assert.ok(s.terr.log.some((l) => l.kind === 'raid-warn'), 'melding in je logboek');
  assert.ok(!s.terr.log.some((l) => l.kind === 'raid-lost' || l.kind === 'raid-won'), 'nog niet aangevallen');
  assert.equal(s.terr.camp.next, null, 'geen tweede overval tegelijk');
  advance(s, raid.at + 1, 1);
  const log = s.terr.log.find((l) => l.kind === 'raid-lost' || l.kind === 'raid-won');
  assert.ok(log, 'er was een overval');
  assert.equal(s.terr.camp.raids, 1);
  assert.equal(s.terr.camp.raid, null);
  assert.ok(s.terr.camp.next >= raid.at + WILD.raid.quietHours * 3600000, 'daarna even rust');
  assert.ok(raidSize(s) >= 3 && campSize(s) >= 4);
});

test('wilde dieren en barbaren kan je niet trainen', () => {
  const s = terrTown();
  assert.match(checkTrain(s, 'boar', 1), /Onbekende/);
  assert.match(checkTrain(s, 'barbarian', 1), /Onbekende/);
});

test('alles blijft gelijk tussen browser en server (stapsgewijs rekenen)', () => {
  const a = terrTown(9); const b = terrTown(9);
  for (const s of [a, b]) doFieldSend(s, { villager: 'wood' }, null, { x: 20, y: -10 }, null, s.t);
  advance(a, 80 * 3600000, 1);
  for (let t = 3600000; t <= 80 * 3600000; t += 3600000) advance(b, t, 1);
  assert.deepEqual(a.terr, b.terr);
  // grondstoffen: optellen in andere stukken geeft hooguit een afrondingsverschil in de laatste decimaal
  for (const k of Object.keys(a.res)) assert.ok(Math.abs(a.res[k] - b.res[k]) < 1e-6, `${k}: ${a.res[k]} ~ ${b.res[k]}`);
});

// ---------- volkeren ----------
import { CIVS, CIV_IDS, LEGACY_CIVS, UNITS as U2 } from '../public/shared/rules.js';

test('elk volk heeft twee eigen eenheden die enkel in zijn kasteel getraind worden', () => {
  assert.equal(CIV_IDS.length, 8);
  for (const c of CIV_IDS) {
    assert.equal(CIVS[c].units.length, 2);
    for (const k of CIVS[c].units) { assert.equal(U2[k].civ, c); assert.equal(U2[k].queue, 'castle'); }
  }
  const s = newTownState(0, 'greek');
  s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  s.buildings.push({ id: 50, type: 'house', x: 1, y: 1, level: 3 }, { id: 51, type: 'house', x: 2, y: 1, level: 3 });
  assert.match(checkTrain(s, 'hoplite', 1), /kasteel/);
  s.buildings.find((b) => b.type === 'tc').level = 3;
  assert.equal(checkTrain(s, 'hoplite', 1), null);
  assert.match(checkTrain(s, 'samurai', 1), /ander volk/);
  doTrain(s, 'hoplite', 2, 0, 1);
  assert.equal(s.queues.castle[0].unit, 'hoplite');
  assert.ok(!s.queues.tc, 'dorpelingen en kasteel hebben elk hun eigen wachtrij');
});

test('bestaande steden krijgen een vast volk', () => {
  const a = newTownState(0); const b = newTownState(0);
  ensureTerritory(a, 17); ensureTerritory(b, 17);
  assert.ok(CIV_IDS.includes(a.civ));
  assert.equal(a.civ, b.civ);
  const c = newTownState(0, 'persia'); ensureTerritory(c, 17);
  assert.equal(c.civ, 'persia', 'een gekozen volk blijft');
  // nieuwe volkeren veranderen niets aan het volk dat een oude stad kreeg: nog altijd één van de eerste vijf, zoals vroeger
  for (let id = 1; id < 60; id++) {
    const t = newTownState(0); ensureTerritory(t, id);
    assert.equal(t.civ, LEGACY_CIVS[(Math.imul(id, 2654435761) >>> 0) % 5], `stad ${id}`);
  }
});

test('speciale eigenschappen werken in gevechten', () => {
  const vsCav = { groups: [{ key: 'own', units: { knight: 20 } }] };
  const camel = resolveBattle({ attUnits: { camel: 20 }, ...vsCav });
  const rider = resolveBattle({ attUnits: { rider: 20 }, ...vsCav });
  assert.ok(camel.A > 20 * U2.camel.atk * 1.7, 'kamelen krijgen bonus tegen ruiterij');
  assert.ok(camel.A / U2.camel.atk > rider.A / U2.rider.atk);
  // falanx: minder verliezen dan gewone speerdragers bij hetzelfde verliespercentage
  const foe = { groups: [{ key: 'own', units: { spear: 30 } }] };
  const hop = resolveBattle({ attUnits: { hoplite: 40 }, ...foe });
  assert.ok(hop.attWins);
  assert.ok(hop.attLeft.hoplite > Math.round(40 * (1 - hop.attLoss)), 'hoplieten verliezen minder');
  // stenenwerpers tellen dubbel tegen muren
  const st = resolveBattle({ attUnits: { stonethrower: 6, knight: 200 }, groups: [{ key: 'own', units: { spear: 5 } }], wall: 2 });
  const rm = resolveBattle({ attUnits: { ram: 6, knight: 200 }, groups: [{ key: 'own', units: { spear: 5 } }], wall: 2 });
  assert.ok(st.wallHit > rm.wallHit);
  // leeuwenwacht verdedigt sterker, olifanten verlagen de verdediging
  const att = { attUnits: { sword: 50 } };
  assert.ok(resolveBattle({ ...att, groups: [{ key: 'own', units: { lionguard: 30 } }] }).D > resolveBattle({ ...att, groups: [{ key: 'own', units: { immortal: 30 } }] }).D * 1.2);
  const def = { groups: [{ key: 'own', units: { spear: 40 } }] };
  assert.ok(resolveBattle({ attUnits: { elephant: 10 }, ...def }).D < resolveBattle({ attUnits: { knight: 10 }, ...def }).D);
});

// ---------- gevechten mannetje per mannetje ----------
import { SKIRMISH } from '../public/shared/rules.js';

// een groep valt aan tot het gevecht gedaan is: { won, left: wie nog leeft, killed, ms }
function brawl(units, type, change = null) {
  const s = terrTown(); const terr = territory(s.terr.seed); const boar = terr.boars[0]; const at = type === 'boar' ? boar : terr.camp;
  if (change) change(s);
  s.units = { ...units }; const n0 = campSize(s);
  const g = doFieldSend(s, { units: { ...units } }, null, { x: 6, y: 6 }, null, s.t);
  const l = Math.hypot(6 - at.x, 6 - at.y); const p = { x: at.x + ((6 - at.x) / l) * 5, y: at.y + ((6 - at.y) / l) * 5 };
  Object.assign(g, { x0: p.x, y0: p.y, x1: p.x, y1: p.y, t0: s.t, t1: s.t, pending: false, order: null }); delete g.via;
  s.terr.ex = exEncode(new Uint8Array(Math.ceil((T_W * T_W) / 8)).fill(255));
  doFieldOrder(s, g.id, null, { type, id: boar.id }, s.t);
  assert.ok(g.fight, 'zo dichtbij begint het meteen');
  const t0 = s.t; let f = s.terr.fights[0]; const half = [];
  for (let k = 0; k < 3000 && s.terr.fights.some((x) => x.a.length); k++) { f = s.terr.fights[0]; half.push(structuredClone(f)); advance(s, s.t + 100, 1); }
  const log = s.terr.log.at(-1);
  return { s, won: log.kind === 'prey' || log.kind === 'camp', left: Object.values((s.field[0] || { units: {} }).units).reduce((a, b) => a + b, 0), killed: log.kind === 'camp' ? n0 : s.terr.camp.loss, ms: log.t - t0, half, n0 };
}


test('elke eenheid heeft levenspunten; betere eenheden hebben er meer', () => {
  assert.ok(U2.knight.hp > U2.rider.hp && U2.rider.hp > U2.spear.hp && U2.spear.hp > U2.villager.hp);
  assert.ok(U2.elephant.hp > U2.knight.hp);
  const r = brawl({ spear: 3 }, 'boar');
  const hp = r.half.map((f) => f.b[0].hp);
  assert.ok(new Set(hp).size > 6 && hp.every((h, i) => !i || h <= hp[i - 1]), 'het dier verliest geleidelijk levens');
  assert.ok(r.won && r.ms > 8000, `geen flits (${r.ms} ms)`);
  assert.deepEqual(brawl({ spear: 3 }, 'boar').half, r.half, 'zelfde verloop in browser en server');
});

test('gevechten in je gebied: wie in de minderheid is, haalt toch vijanden neer en het duurt even', () => {
  const age3 = (s) => { s.buildings.find((b) => b.type === 'tc').level = 3; }; // 8 barbaren
  const r = brawl({ spear: 5 }, 'camp', age3);
  assert.equal(r.n0, 8); assert.ok(!r.won && !r.left, 'de kleine groep verliest');
  assert.ok(r.killed >= 2, `maar neemt barbaren mee (${r.killed})`);
  assert.equal(campSize(r.s), 8 - r.killed, 'die komen niet terug');
  assert.ok(r.ms > 12000, `geen flits van een paar seconden (${r.ms} ms)`);
  const big = brawl({ spear: 20, archer: 10 }, 'camp', (s) => { age3(s); s.terr.camp.since = s.t - 3 * 86400000; });
  assert.ok(big.won && big.n0 >= 14 && big.left > 20, 'een groot leger wint');
});

test('het barbarenkamp rond je stad is vrij makkelijk te verslaan', () => {
  const s = terrTown();
  const n = campSize(s);
  assert.ok(n <= 5, `klein kamp in het eerste tijdperk (${n})`);
  // ongeveer evenveel speerdragers als barbaren winnen, met hooguit een paar verliezen
  const r = brawl({ spear: n }, 'camp');
  assert.ok(r.won, 'de barbaren zijn verslagen');
  assert.ok(r.left >= n - 2, 'en je verliest bijna niemand');
  s.terr.camp.raids = 30;
  assert.equal(campSize(s), n, 'overvallen alleen maken het kamp niet sterker, de tijd wel');
});

test('barbaren vallen meteen aan wie hun kamp nadert, ook een dorpeling', () => {
  const s = terrTown();
  const camp = territory(s.terr.seed).camp;
  const v = doFieldSend(s, { villager: 'food' }, null, { x: camp.x, y: camp.y }, null, s.t);
  let seen = false;
  for (let t = s.t + 200; t <= v.t1 && !seen; t += 200) {
    advance(s, t, 1);
    if (v.fight) {
      seen = true;
      const p = groupPos(v, s.t);
      assert.ok(Math.hypot(p.x - camp.x, p.y - camp.y) > FIELD.aggro - 0.4, 'al aan de rand van het kamp');
      assert.equal(s.terr.fights[0].on, 1, 'ze stormen naar buiten');
    }
  }
  assert.ok(seen, 'onderweg aangevallen');
  fightOver(s);
  assert.ok(!s.field.includes(v), 'de dorpeling heeft het niet overleefd');
  assert.ok(s.terr.log.some((l) => l.kind === 'camp-lost'));
});

test('een groep kan zich terugtrekken uit een gevecht', () => {
  const s = terrTown();
  s.units = { spear: 4 };
  const camp = territory(s.terr.seed).camp;
  const g = doFieldSend(s, { units: { spear: 4 } }, null, { x: camp.x, y: camp.y }, null, s.t);
  advance(s, g.t1, 1);
  assert.ok(g.fight);
  advance(s, s.t + 2500, 1);
  doFieldOrder(s, g.id, { x: 6, y: 10 }, null, s.t);
  assert.ok(g.fight && g.mv && s.field.includes(g), 'de groep loopt weg, met de barbaren achter haar aan');
  for (let k = 0; k < 300 && g.fight; k++) advance(s, s.t + 200, 1);
  assert.ok(!g.fight && s.field.includes(g), 'ze raakt hen kwijt');
  arriveAll(s, g);
  const p = groupPos(g, s.t); assert.ok(Math.hypot(p.x - 6, p.y - 10) < 1.2, 'en komt aan waar ze heen moest');
  assert.ok(!g.fight, 'niet opnieuw aangevallen');
});

// ---------- grond, muren en groepen ----------
import { wallWork, checkBuyLot, doBuyLot, isBuildable as canBuild, doPlaceWalls, wallEnclosed, effectiveWall, canPlaceAt as canPut, doPlaceGate, doRemoveWalls, doDemolish, gateList, homeSight, exploredNow } from '../public/shared/sim.js';
import { LAND } from '../public/shared/rules.js';

test('grond bijkopen per lot van 4 x 4, aansluitend en elke keer duurder', () => {
  const s = terrTown();
  s.res = { food: 3000, wood: 3000, stone: 3000, gold: 3000 };
  assert.match(checkBuyLot(s, 1, 1), /al bouwen/, 'binnen het vierkant hoef je niets te kopen');
  assert.match(checkBuyLot(s, 5, 5), /aansluiten/);
  assert.equal(canBuild(s, 12, 0), false);
  const wood = s.res.wood;
  doBuyLot(s, 3, 0); // tegels 12..15 x 0..3
  assert.ok(canBuild(s, 12, 0) && canBuild(s, 15, 3));
  assert.ok(wood - s.res.wood >= LAND.cost.wood);
  const w2 = s.res.wood;
  doBuyLot(s, 4, 0); // sluit aan op het vorige lot
  assert.ok(w2 - s.res.wood > wood - w2, 'het tweede lot is duurder');
  assert.ok(canPut(s, 'house', 13, 1), 'je kan er bouwen');
});

test('oorlogsmist: je bouwgrond (ook loten), je muren en een rand van 3 tegels zie je altijd', () => {
  const s = terrTown();
  s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  const seen = (i, j) => homeSight(s)[tileIndex(i, j)] === 1;
  const known = (i, j) => exHas(exploredNow(s, s.t), i, j);
  assert.ok(seen(14, 1) && !seen(16, 1), 'zonder loten: 3 tegels rond het bouwvierkant');
  doBuyLot(s, 3, 0); doBuyLot(s, 4, 0); // tegels 12..19 x 0..3
  assert.ok(seen(19, 1), 'het verste lot ligt niet in de mist');
  assert.ok(seen(22, 1) && !seen(23, 1), 'de mist begint 3 tegels voorbij je bouwgrond');
  assert.ok(known(22, 1) && !known(23, 1), 'wat je ziet, is ook ontdekt (server en browser)');
  // een muur op het lot: de mist begint 3 tegels voorbij de muur
  s.buildings.find((b) => b.type === 'wall').level = 1;
  doPlaceWalls(s, [[19, 0], [19, 1], [19, 2], [19, 3]]); wallsDone(s);
  assert.ok(seen(22, 2) && !seen(24, 2));
});

// muur zetten kost tijd: wachten tot alles in aanbouw klaar is
function wallsDone(s) { const w = wallWork(s); if (w.length) advance(s, w[w.length - 1].end, 1); }

test('muren tegel per tegel; een gesloten muur verdedigt volledig', () => {
  const s = terrTown();
  s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  assert.throws(() => doPlaceWalls(s, [[0, 0]]), /stadsmuur/);
  s.buildings.find((b) => b.type === 'wall').level = 2;
  const ring = [];
  for (let i = 0; i < 12; i++) { ring.push([i, 0], [i, 11]); if (i > 0 && i < 11) ring.push([0, i], [11, i]); }
  doPlaceWalls(s, ring.slice(0, 40)); wallsDone(s);
  assert.equal(wallEnclosed(s), false, 'nog een gat');
  assert.ok(effectiveWall(s) < 2);
  // helemaal dicht zonder poort mag niet: eerst een poort in het laatste gat
  assert.throws(() => doPlaceWalls(s, ring.slice(40)), /poort/);
  const rest = ring.slice(40).filter(([i, j]) => !(i === 0 && j === 10));
  doPlaceWalls(s, rest); wallsDone(s);
  assert.equal(wallEnclosed(s), false, 'nog één gat');
  doPlaceGate(s, 0, 10); wallsDone(s);
  assert.deepEqual([...s.gates].sort((a, b) => a - b), [tileIndex(0, 9), tileIndex(0, 10)], 'een poort van 2 tegels (het muurstuk ernaast hoort erbij)');
  assert.equal(wallEnclosed(s), true, 'een dichte poort sluit de stad');
  assert.equal(effectiveWall(s), 2);
  assert.equal(canPut(s, 'house', 0, 0), false, 'niet bouwen op een muur');
  assert.equal(canPut(s, 'house', 0, 10), false, 'niet bouwen op een poort');
  assert.throws(() => doPlaceWalls(s, [[0, 0]]), /al een muur/);
  assert.throws(() => doPlaceGate(s, 0, 0), /recht stuk/, 'niet in een hoek');
});

test('troepen lopen rond een los stuk muur en rond water; een doel in het water = zo dicht mogelijk aan de oever', () => {
  const s = terrTown();
  s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  s.buildings.find((b) => b.type === 'wall').level = 1;
  doPlaceWalls(s, [[2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2]]); // een muur dwars door de stad, open aan de zijkanten
  wallsDone(s);
  s.units = { spear: 2 };
  const g = doFieldSend(s, { units: { spear: 2 } }, { x: 5.5, y: 3.5 }, { x: 5.5, y: 0.5 }, null, s.t);
  const walls = new Set(s.walls);
  assert.ok(g.via && g.via.length, 'een omweg');
  assert.ok(routeTiles(g).every(([i, j]) => !walls.has(tileIndex(i, j))), 'niet door de muur');
  arriveAll(s, g);
  assert.equal(g.x1, 5.5); assert.equal(g.y1, 0.5);
  // naar het midden van de vijver: blijft aan de oever staan
  const terr = territory(s.terr.seed);
  const p = terr.pond;
  doFieldOrder(s, g.id, { x: p.x, y: p.y }, null, s.t);
  assert.ok(routeTiles(g).every(([i, j]) => terr.tiles[tileIndex(i, j)] !== TILE.WATER), 'niet door het water');
  arriveAll(s, g);
  assert.notEqual(terr.tiles[tileIndex(Math.floor(g.x1), Math.floor(g.y1))], TILE.WATER);
  assert.ok(Math.hypot(g.x1 - p.x, g.y1 - p.y) < p.r + 1.6, `aan de oever (${g.x1}, ${g.y1})`);
});

test('in een ommuurde stad gaan troepen enkel via de poort naar buiten en binnen', () => {
  const s = terrTown();
  s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  s.buildings.find((b) => b.type === 'wall').level = 1;
  const ring = [];
  for (let i = 0; i < 12; i++) { ring.push([i, 0], [i, 11]); if (i > 0 && i < 11) ring.push([0, i], [11, i]); }
  doPlaceWalls(s, ring.filter(([i, j]) => !(i === 5 && j === 11)));
  doPlaceGate(s, 5, 11); wallsDone(s);
  s.units = { spear: 3 };
  const g = doFieldSend(s, { units: { spear: 3 } }, null, { x: 15.5, y: 15.5 }, null, s.t);
  // de poort is 2 tegels breed (5 en 6, onderaan): de route gaat erdoor en nooit door een muur
  assert.equal(s.gates.length, 2);
  const walls = new Set(s.walls); const gates = new Set(s.gates);
  const out = routeTiles(g).map(([i, j]) => tileIndex(i, j));
  assert.ok(out.every((k) => !walls.has(k)), 'niet door de muur');
  assert.ok(out.some((k) => gates.has(k)), 'door de poort');
  arriveAll(s, g);
  assert.equal(g.x1, 15.5); assert.equal(g.y1, 15.5);
  assert.ok(!g.pending && !g.via, 'aangekomen');
  // en terug naar huis: weer via de poort
  doFieldOrder(s, g.id, null, { type: 'home' }, s.t);
  const back = routeTiles(g).map(([i, j]) => tileIndex(i, j));
  assert.ok(back.every((k) => !walls.has(k)) && back.some((k) => gates.has(k)), 'terug via de poort');
  // binnen blijven = rechtstreeks
  s.units = { spear: 1 };
  const h = doFieldSend(s, { units: { spear: 1 } }, null, { x: 8.5, y: 8.5 }, null, s.t);
  assert.ok(!h.via && h.x1 === 8.5, 'binnen de muren: rechtstreeks');
  // een poort afbreken = een gat (van 2 tegels); dan is de stad niet meer dicht
  doRemoveWalls(s, [[5, 11]]);
  assert.equal(wallEnclosed(s), false);
  assert.equal((s.gates || []).length, 0);
});

test('gebouwen afbreken: deel van de kosten terug, dorpelingen worden vrij', () => {
  const s = terrTown();
  const farm = s.buildings.find((b) => b.type === 'farm' && b.level > 0) || (() => { const b = { id: s.nextId++, type: 'farm', x: 7, y: 7, level: 1 }; s.buildings.push(b); return b; })();
  farm.level = 2;
  s.villagers.food = slots(s).food;
  const idle = s.villagers.idle;
  const before = { ...s.res };
  const refund = doDemolish(s, farm.id);
  assert.ok(!s.buildings.includes(farm));
  assert.ok(refund.wood > 0 && s.res.wood >= before.wood, 'hout terug');
  assert.ok(s.villagers.food <= slots(s).food, 'niet meer werkers dan plaatsen');
  assert.ok(s.villagers.idle > idle, 'die werkers zijn nu vrij');
  assert.throws(() => doDemolish(s, s.buildings.find((b) => b.type === 'tc').id), /stadscentrum/);
});

test('meerdere dorpelingen tegelijk op pad sturen', () => {
  const s = terrTown();
  const before = s.villagers.food;
  const g = doFieldSend(s, { villager: 'food', n: 2 }, null, { x: 4, y: 13 }, null, s.t);
  assert.equal(g.units.villager, 2);
  assert.equal(s.villagers.food, before - 2);
});

// ---------- belegeringen die je zelf bestuurt ----------
import { createBattle, stepTo, giveOrder, queueOrder, battleOutcome, FB, nav, cellOf, FORMS, formsFor, slotOffsets, formDims, membersMap, climbs, _t as FBT } from '../public/shared/fieldbattle.js';

// een stad in het IJzertijdperk met een stenen ring, een poort per kant en twee wachttorens
function siegeTown({ walls = true } = {}) {
  const s = newTownState(0, 'greece');
  s.buildings[0].level = 3;
  s.buildings.find((b) => b.type === 'wall').level = walls ? 3 : 0;
  let id = 10;
  for (const [type, x, y, level] of [['house', 1, 1, 2], ['house', 2, 1, 2], ['barracks', 3, 8, 2], ['farm', 9, 9, 1], ['tower', 0, 10, 2], ['tower', 11, 0, 2]]) s.buildings.push({ id: id++, type, x, y, level });
  if (walls) {
    s.walls = []; s.gates = [];
    for (let i = -2; i <= 13; i++) for (const j of [-2, 13]) (i === 6 ? s.gates : s.walls).push(tileIndex(i, j));
    for (let j = -1; j <= 12; j++) for (const i of [-2, 13]) (j === 6 ? s.gates : s.walls).push(tileIndex(i, j));
  }
  return s;
}
function siege(extra = {}) {
  return createBattle({
    kind: 'town', att: { sword: 20, archer: 10, ram: 2 }, defGroups: [{ key: 'home', units: { spear: 12, archer: 8 } }],
    town: siegeTown(extra), townId: 7, dir: { x: -1, y: 0.1 }, aiAtt: true, aiDef: true, now: 1000, ...extra,
  });
}

test('belegering: deterministisch, ook in stukjes en na JSON heen en terug (zoals de server bewaart)', () => {
  const a = siege({ aiAtt: false });
  let b = siege({ aiAtt: false });
  const order = (st) => {
    if (st.n <= 30 && st.n + 12 > 30) queueOrder(st, 0, null, { ready: true }, 30);
    if (st.n <= 400 && st.n + 12 > 400) queueOrder(st, 0, st.units.filter((u) => u.s === 0).map((u) => u.id), { charge: true }, 400, 'c1');
  };
  for (let t = 1000; t < 1000 + 150000; t += 1200) {
    order(a); stepTo(a, t);
    order(b); stepTo(b, t, 40); b = JSON.parse(JSON.stringify(b));
  }
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
});

test('belegering: de slag gebeurt in de echte stad (gebouwen, muren, poorten, torens)', () => {
  const st = siege();
  const nv = nav(st);
  const at = (i, j) => st.grid[cellOf(st, i + 0.5, j + 0.5)];
  assert.equal(at(5, 5), 'b', 'het stadscentrum staat in de weg');
  assert.equal(at(-2, 3), 'w');
  assert.equal(at(6, -2), 'g');
  assert.equal(st.units.filter((u) => u.k === 'tower').length, 2);
  assert.ok(st.enc, 'de stad is helemaal ommuurd');
  // de aanvaller kan niet door de poort, de verdediger wel
  const gate = cellOf(st, 6.5, -1.5);
  assert.equal(nv.p0[gate], 0); assert.ok(nv.p1[gate] > 0);
  const outside = cellOf(st, -6.5, 5.5); const inner = cellOf(st, 6.5, 8.5);
  assert.notEqual(nv.lab0[outside], nv.lab0[inner], 'buiten en binnen zijn voor de aanvaller gescheiden');
  assert.equal(nv.lab1[outside], nv.lab1[inner], 'de verdediger gaat via de poort naar buiten');
});

test('belegering: aanvaller stelt zich op aan zijn kant, verdediger zet schutters op de muur aan die kant', () => {
  for (const dir of [{ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 }]) {
    const st = createBattle({ kind: 'town', att: { sword: 12, ram: 1 }, defGroups: [{ key: 'home', units: { spear: 6, archer: 8 } }], town: siegeTown(), townId: 7, dir, aiAtt: true, aiDef: true, now: 0 });
    const nv = nav(st);
    const proj = (u) => (u.x - st.plaza.x) * dir.x + (u.y - st.plaza.y) * dir.y;
    for (const u of st.units.filter((x) => x.s === 0)) assert.ok(proj(u) >= st.zmin - 0.5 && proj(u) > 8, 'aanvaller aan zijn eigen kant, buiten de muur');
    const archers = st.units.filter((u) => u.s === 1 && u.k === 'archer');
    for (const a of archers) assert.equal(nv.p1[cellOf(st, a.x, a.y)], 3, 'schutter op de muur');
    assert.ok(archers.every((a) => proj(a) > 4), 'op de muur aan de kant van de aanval');
    const spears = st.units.filter((u) => u.s === 1 && u.k === 'spear');
    assert.ok(spears.every((u) => proj(u) > 2), 'voetvolk achter de bedreigde poort');
  }
});

test('belegering: muren houden de aanvaller tegen tot er een bres is; daarna verovert hij de stad', () => {
  const st = createBattle({ kind: 'town', att: { sword: 30, ram: 3 }, defGroups: [{ key: 'home', units: {} }], town: siegeTown(), townId: 7, dir: { x: 0, y: 1 }, aiAtt: true, aiDef: true, now: 0 });
  const nv = nav(st);
  stepTo(st, 20000);
  // na 20 s staat er nog niemand binnen (de muur is nog heel of net gebroken)
  for (const u of st.units.filter((x) => x.s === 0 && x.hp > 0)) assert.ok(!(nv.ins && nv.ins[cellOf(st, u.x, u.y)] === '1') || st.walls.some((w) => w.hp <= 0));
  stepTo(st, FB.maxMs + 100000);
  const o = battleOutcome(st);
  assert.equal(o.attWins, true);
  assert.ok(o.wallsBroken >= 1, 'er werd een bres geslagen');
  assert.ok(st.units.some((u) => u.k === 'tower' && u.at >= 0), 'de torens schoten');
});

test('belegering: een gevecht duurt minuten, geen seconden', () => {
  const st = createBattle({ kind: 'town', att: { sword: 15, archer: 8, rider: 5 }, defGroups: [{ key: 'home', units: { spear: 12, archer: 8 } }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0 });
  stepTo(st, FB.maxMs + 100000);
  assert.ok(st.over != null);
  assert.ok((st.n - st.ph1) * FB.tick > 30000, `duurde ${(st.n - st.ph1) * FB.tick} ms`);
});

test('belegering: opstelling, bevelen op een vaste tik, terugtrekken', () => {
  const st = siege({ aiAtt: false });
  assert.equal(st.phase, 'deploy');
  const mine = st.units.filter((u) => u.s === 0 && u.k === 'sword').map((u) => u.id);
  // tijdens de opstelling enkel binnen je eigen strook
  giveOrder(st, 0, mine, { x: 6, y: 6 });
  const nv = nav(st);
  for (const id of mine) { const u = st.units.find((x) => x.id === id); assert.ok(!(nv.ins && nv.ins[cellOf(st, u.x, u.y)] === '1'), 'niet binnen de muren'); }
  queueOrder(st, 0, null, { ready: true }, 5);
  stepTo(st, 1000 + 2000);
  assert.equal(st.phase, 'battle');
  // een bevel voor een latere tik gebeurt pas dan
  const sw = st.units.find((u) => u.id === mine[0]);
  const reg = st.regs[sw.sq - 1];
  queueOrder(st, 0, st.units.filter((u) => u.sq === reg.id).map((u) => u.id), { x: -6, y: 0 }, st.n + 10); // het hele regiment gekozen
  stepTo(st, st.t + 500);
  assert.equal(reg.st, 'hold');
  stepTo(st, st.t + 800);
  assert.equal(reg.st, 'move', 'het hele regiment vertrekt');
  // de verdediger kan aanvallers niet besturen, ongeldige bevelen veranderen niets
  const before = JSON.stringify(st.units);
  giveOrder(st, 1, mine, { x: 3, y: 3 });
  giveOrder(st, 0, mine, { x: NaN, y: 3 });
  giveOrder(st, 0, mine, { target: 99999 });
  giveOrder(st, 1, null, { retreat: true });
  assert.equal(JSON.stringify(st.units), before);
  giveOrder(st, 0, null, { retreat: true });
  assert.equal(st.over, 1);
  assert.equal(battleOutcome(st).retreat, true);
});

test('belegering: grote legers worden samengevoegd tot hooguit maxPerSide figuren; roverskamp', () => {
  const st = createBattle({ kind: 'camp', campSeed: 50003, att: { spear: 500, archer: 300 }, defGroups: [{ key: 'camp', units: { barbarian: 120 } }], dir: { x: 1, y: 1 }, aiAtt: true, aiDef: true, now: 0 });
  assert.ok(st.units.filter((u) => u.s === 0).length <= FB.maxPerSide + 2);
  assert.ok(st.tents.length > 0);
  const o = battleOutcome(st);
  assert.equal(o.attLeft.spear, 500);
  assert.equal(o.defLeft.camp.barbarian, 120);
  stepTo(st, FB.maxMs + 100000);
  assert.equal(battleOutcome(st).attWins, true);
});

// ---------- één troep uit een groep sturen ----------
import { doFieldSplit } from '../public/shared/sim.js';

test('één soldaat uit een groep apart wegsturen; de rest loopt gewoon verder', () => {
  const s = terrTown();
  s.units = { spear: 5, archer: 2 };
  const g = doFieldSend(s, { units: { spear: 5, archer: 2 } }, null, { x: 6, y: 14 }, null, s.t);
  advance(s, s.t + 1500, 1);
  const before = groupPos(g, s.t);
  const ng = doFieldSplit(s, g.id, { spear: 1 }, { x: 10, y: 6 }, null, s.t);
  assert.notEqual(ng.id, g.id);
  assert.deepEqual(ng.units, { spear: 1 });
  assert.deepEqual(g.units, { spear: 4, archer: 2 });
  assert.equal(g.x1, 6); assert.equal(g.y1, 14);
  assert.ok(Math.hypot(ng.x0 - before.x, ng.y0 - before.y) < 1e-9, 'vertrekt waar de groep nu is');
  // alles van een soort uit een gemengde groep, en een hele groep = gewone opdracht
  const ar = doFieldSplit(s, g.id, { archer: 2 }, { x: 8, y: 8 }, null, s.t);
  assert.deepEqual(ar.units, { archer: 2 });
  assert.deepEqual(g.units, { spear: 4 });
  const same = doFieldSplit(s, g.id, { spear: 4 }, { x: 9, y: 9 }, null, s.t);
  assert.equal(same, g);
  assert.equal(s.field.length, 3);
});

test('één soldaat uit een gevecht halen: de rest vecht verder', () => {
  const s = terrTown();
  s.units = { spear: 6 };
  const camp = territory(s.terr.seed).camp;
  const g = doFieldSend(s, { units: { spear: 6 } }, null, { x: camp.x, y: camp.y }, null, s.t);
  advance(s, g.t1, 1);
  assert.ok(g.fight, 'in gevecht');
  advance(s, s.t + 3000, 1);
  const ng = doFieldSplit(s, g.id, { spear: 1 }, { x: 6, y: 10 }, null, s.t);
  assert.equal(Object.values(ng.units).reduce((a, b) => a + b, 0), 1);
  assert.ok(ng.mv && ng.fight === g.fight, 'hij loopt weg (en is pas uit het gevecht als hij ver genoeg is)');
  const f = s.terr.fights.find((x) => x.id === g.fight);
  assert.equal(f.a.filter((u) => u.g === ng.id).length, 1);
  assert.equal(f.a.filter((u) => u.g === g.id).length, g.units.spear, 'de rest vecht verder');
});

test('een leger met een gezamenlijk tempo komt samen aan', () => {
  const s = terrTown();
  s.units = { spear: 4, rider: 2 };
  const a = doFieldSend(s, { units: { spear: 4 } }, null, { x: 6, y: 12 }, null, s.t, 1.1);
  const b = doFieldSend(s, { units: { rider: 2 } }, null, { x: 6.5, y: 12 }, null, s.t, 1.1);
  const da = Math.hypot(a.x1 - a.x0, a.y1 - a.y0); const db = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
  assert.ok(Math.abs((a.t1 - a.t0) / da - (b.t1 - b.t0) / db) < 2, 'ruiters lopen even snel als de speerdragers');
  // zonder tempo is de ruiter veel sneller
  s.units = { rider: 1 };
  const c = doFieldSend(s, { units: { rider: 1 } }, null, { x: 6.5, y: 12 }, null, s.t);
  assert.ok(c.t1 - c.t0 < b.t1 - b.t0);
});

// ---------- aan het maximum aantal groepen: wie naast elkaar staat, gaat samen verder ----------
import { doFieldJoin, fieldRoom } from '../public/shared/sim.js';

// 8 groepen van 1 soldaat die stilstaan: dicht bij elkaar (close) of ver uit elkaar
function fullField(close, kinds = ['spear']) {
  const s = terrTown();
  s.units = {};
  for (let i = 0; i < FIELD.maxGroups; i++) {
    const k = kinds[i % kinds.length]; s.units[k] = (s.units[k] || 0) + 1;
    const at = close ? { x: 5 + (i % 4) * 0.7, y: 13 + Math.floor(i / 4) * 0.7 } : { x: 2 + (i % 4) * 5, y: i < 4 ? 13 : -4 };
    const g = doFieldSend(s, { units: { [k]: 1 } }, null, at, null, s.t);
    // meteen op hun plek zetten (los van de route)
    Object.assign(g, { x0: at.x, y0: at.y, x1: at.x, y1: at.y, t0: s.t, t1: s.t, pending: false, order: null }); delete g.via;
  }
  return s;
}

test('aan het maximum: groepen naast elkaar gaan samen, zodat ook soldaten thuis mee kunnen', () => {
  const s = fullField(true, ['spear', 'archer']);
  s.units = { sword: 3 };
  assert.throws(() => doFieldSend(s, { units: { sword: 3 } }, null, { x: 6, y: 14 }, null, s.t), /al 8 groepen op pad/);
  const before = JSON.stringify(s.field);
  const r = fieldRoom(s, s.t, () => 1, () => true);
  assert.equal(JSON.stringify(s.field), before, 'enkel een plan: de stad verandert niet');
  assert.ok(r.fits); assert.equal(r.joins.length, 1, 'niet meer samenvoegen dan nodig');
  const [id, from] = r.joins[0];
  assert.deepEqual(s.field.find((g) => g.id === id).units, s.field.find((g) => g.id === from).units, 'liefst dezelfde soort');
  for (const [a, b] of r.joins) doFieldJoin(s, a, b, s.t);
  doFieldSend(s, { units: { sword: 3 } }, null, { x: 6, y: 14 }, null, s.t);
  assert.equal(s.field.length, FIELD.maxGroups);
  const n = {}; for (const g of s.field) for (const k of Object.keys(g.units)) n[k] = (n[k] || 0) + g.units[k];
  assert.deepEqual(n, { spear: 4, archer: 4, sword: 3 }, 'niemand verdwijnt');
});

test('aan het maximum: groepen die ver uit elkaar, onderweg of in gevecht zijn, blijven apart', () => {
  const far = fullField(false);
  assert.deepEqual(fieldRoom(far, far.t, () => 1, () => true), { joins: [], field: far.field, fits: false });
  const [a, b] = far.field;
  assert.throws(() => doFieldJoin(far, a.id, b.id, far.t), /te ver/);
  assert.throws(() => doFieldJoin(far, a.id, a.id, far.t), /bestaat niet meer/);
  // onderweg: enkel samen als het bevel voor de hele groep geldt
  const s = fullField(true);
  for (const g of s.field) { g.pending = true; g.order = { type: 'move' }; g.t1 = s.t + 5000; }
  assert.equal(fieldRoom(s, s.t, () => 1).fits, false);
  assert.equal(fieldRoom(s, s.t, () => 1, () => true).fits, true);
  for (const g of s.field) g.fight = 1;
  assert.equal(fieldRoom(s, s.t, () => 1, () => true).fits, false);
  // dorpelingen gaan niet op in een groep soldaten
  const v = fullField(true); v.field[0].units = { villager: 1 }; v.field[0].job = 'wood';
  assert.throws(() => doFieldJoin(v, v.field[0].id, v.field[1].id, v.t), /te ver|samen/);
});

test('samengaan: gewonden houden hun levens, en een muur ertussen houdt groepen apart', () => {
  const s = fullField(true);
  const [a, b] = s.field;
  a.units = { spear: 2 }; b.units = { spear: 2, archer: 1 }; b.hp = { spear: [7], archer: [4] };
  doFieldJoin(s, a.id, b.id, s.t);
  assert.deepEqual(a.units, { spear: 4, archer: 1 });
  assert.deepEqual(a.hp, { spear: [7], archer: [4] });
  assert.ok(!s.field.includes(b));
  const w = fullField(true);
  Object.assign(w.field[0], { x1: 5.5, y1: 14.5 }); Object.assign(w.field[1], { x1: 7.5, y1: 14.5 });
  w.walls = [tileIndex(6, 13), tileIndex(6, 14), tileIndex(6, 15)];
  assert.throws(() => doFieldJoin(w, w.field[0].id, w.field[1].id, w.t), GameError);
  w.walls = [];
  doFieldJoin(w, w.field[0].id, w.field[1].id, w.t);
});

test('aan het maximum een soort uit gemengde groepen sturen: groepen gaan samen tot iedereen mee kan', () => {
  const s = fullField(true);
  for (const g of s.field) g.units = { spear: 1, archer: 1 };
  const need = (f) => f.filter((g) => g.units.spear && Object.keys(g.units).length > 1).length;
  const r = fieldRoom(s, s.t, need, (g) => !!g.units.spear && Object.keys(g.units).length === 1);
  assert.ok(r.fits); assert.equal(r.field.length + need(r.field), FIELD.maxGroups);
  for (const [a, b] of r.joins) doFieldJoin(s, a, b, s.t);
  for (const g of [...s.field]) doFieldSplit(s, g.id, { spear: g.units.spear }, { x: 6, y: 14 }, null, s.t);
  assert.equal(s.field.length, FIELD.maxGroups);
  assert.equal(s.field.reduce((n, g) => n + (g.units.spear || 0), 0), 8);
  // de groep die blijft staan, houdt haar plaats: wie onderweg is, sluit bij haar aan
  const m = fullField(true); m.field[0].pending = true; m.field[0].order = { type: 'move' }; m.field[0].t1 = m.t + 9000;
  for (const g of m.field.slice(1)) g.units = { spear: 1, archer: 1 };
  const p = fieldRoom(m, m.t, need, (g) => Object.keys(g.units).length === 1);
  assert.ok(p.joins.every(([, from]) => p.joins.every(([id]) => id !== m.field[0].id)));
});

test('een oude, volledig ommuurde stad zonder poort krijgt er automatisch een', () => {
  const s = terrTown();
  s.buildings.find((b) => b.type === 'wall').level = 1;
  s.walls = [];
  for (let i = 0; i < 12; i++) { s.walls.push(tileIndex(i, 0), tileIndex(i, 11)); if (i > 0 && i < 11) s.walls.push(tileIndex(0, i), tileIndex(11, i)); }
  delete s.gates;
  ensureTerritory(s, s.terr.seed);
  assert.equal((s.gates || []).length, 2, 'een poort van 2 tegels');
  assert.equal(wallEnclosed(s), true, 'en nog steeds dicht');
});

test('poorten zijn 2 tegels breed: oude poorten worden verbreed, afbreken gaat in zijn geheel, max. 4 poorten', () => {
  const s = terrTown();
  s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  s.buildings.find((b) => b.type === 'wall').level = 1;
  s.walls = [];
  for (let i = 0; i < 12; i++) { s.walls.push(tileIndex(i, 0), tileIndex(i, 11)); if (i > 0 && i < 11) s.walls.push(tileIndex(0, i), tileIndex(11, i)); }
  // een oude poort van 1 tegel
  s.walls = s.walls.filter((x) => x !== tileIndex(5, 0)); s.gates = [tileIndex(5, 0)];
  ensureTerritory(s, s.terr.seed);
  const g = gateList(s);
  assert.equal(g.length, 1); assert.equal(g[0].w, 2, 'verbreed tot 2 tegels'); assert.equal(g[0].ax, 'x');
  assert.equal(wallEnclosed(s), true);
  // nog drie poorten, de vijfde mag niet
  doPlaceGate(s, 0, 4); doPlaceGate(s, 11, 4); doPlaceGate(s, 5, 11);
  assert.equal(gateList(s).length, 4);
  assert.throws(() => doPlaceGate(s, 0, 8), /4 poorten/);
  // één tegel van een poort afbreken = de hele poort weg
  doRemoveWalls(s, [[0, 4]]);
  assert.equal(gateList(s).length, 3);
  assert.ok(!s.gates.includes(tileIndex(0, 4)) && !s.gates.includes(tileIndex(0, 5)) && !s.gates.includes(tileIndex(0, 3)));
});

// ---------- meldingen op je gsm (web push) ----------
import { encryptPayload, vapidHeader, validPushEndpoint, b64u, unb64u } from '../functions/lib/push.js';

test('meldingen: enkel echte meldingsdiensten, geldige VAPID-handtekening, versleutelde inhoud', async () => {
  assert.ok(validPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'));
  assert.ok(validPushEndpoint('https://web.push.apple.com/QGs'));
  assert.ok(!validPushEndpoint('https://evil.example.com/fcm.googleapis.com'));
  assert.ok(!validPushEndpoint('http://fcm.googleapis.com/x'));
  const subtle = crypto.subtle;
  // VAPID: handtekening klopt met de publieke sleutel
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const keys = { pub: b64u(await subtle.exportKey('raw', kp.publicKey)), priv: await subtle.exportKey('jwk', kp.privateKey) };
  const h = await vapidHeader(keys, 'https://fcm.googleapis.com/fcm/send/abc', 1000);
  const [, jwt, k] = h.match(/^vapid t=([^,]+), k=(.+)$/);
  const [a, b, sig] = jwt.split('.');
  assert.equal(JSON.parse(new TextDecoder().decode(unb64u(b))).aud, 'https://fcm.googleapis.com');
  const pk = await subtle.importKey('raw', unb64u(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pk, unb64u(sig), new TextEncoder().encode(`${a}.${b}`)));
  // versleuteling (RFC 8291): het 'toestel' kan het terug ontsleutelen
  const ua = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const uaPub = new Uint8Array(await subtle.exportKey('raw', ua.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const body = await encryptPayload({ p256dh: b64u(uaPub), auth: b64u(auth) }, { title: 'Je leger komt over 2:00 aan' });
  const salt = body.slice(0, 16); const idlen = body[20]; const asPub = body.slice(21, 21 + idlen); const ct = body.slice(21 + idlen);
  const asKey = await subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
  const hk = async (s, ikm, info, n) => new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info }, await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const te = new TextEncoder();
  const ikm = await hk(auth, shared, new Uint8Array([...te.encode('WebPush: info\0'), ...uaPub, ...asPub]), 32);
  const cek = await hk(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hk(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), ct));
  assert.equal(plain[plain.length - 1], 2, 'laatste blok');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(plain.slice(0, -1))), { title: 'Je leger komt over 2:00 aan' });
});

import { notifyDue } from '../functions/lib/push.js';
import { readFileSync, readdirSync } from 'node:fs';

// D1-achtige database in het geheugen (node:sqlite) met alle migraties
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
  return {
    raw,
    prepare: (sql) => stmt(sql),
    batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; },
  };
}

test('meldingen: ±5 min vooraf met geluid, ±1 min vooraf een bijwerking, nooit dubbel', async () => {
  const db = await memoryD1();
  const ins = (sql, ...a) => db.raw.prepare(sql).run(...a);
  ins("INSERT INTO players (id, name, pass_hash, salt, team_id, created_at) VALUES (1, 'Aan', 'x', 'x', 1, 0), (2, 'Ver', 'x', 'x', 2, 0)");
  ins("INSERT INTO towns (id, player_id, name, x, y, state) VALUES (10, 1, 'Aanstad', 0, 0, '{}'), (20, 2, 'Verstad', 5, 5, '{}')");
  ins("INSERT INTO push_subs (player_id, endpoint, p256dh, auth, created_at) VALUES (?, 'https://fcm.googleapis.com/fcm/send/a', ?, ?, 0), (?, 'https://fcm.googleapis.com/fcm/send/b', ?, ?, 0)",
    1, ...(await fakeDevice()), 2, ...(await fakeDevice()));
  const T = 1_000_000;
  ins("INSERT INTO marches (id, player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, to_x, to_y, units, depart_at, arrive_at, status) VALUES (7, 1, 1, 'attack', 10, 0, 0, 'town', 20, 5, 5, '{}', 0, ?, 'out')", T);
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push({ url, urgency: init.headers.Urgency }); return new Response(null, { status: 201 }); };
  try {
    assert.equal(await notifyDue(db, T - 340000), 0, 'te vroeg');
    assert.equal(await notifyDue(db, T - 320000), 2, 'aanvaller en verdediger');
    assert.equal(await notifyDue(db, T - 120000), 0, 'niet dubbel');
    assert.equal(await notifyDue(db, T - 70000), 2, 'bijwerking');
    assert.equal(await notifyDue(db, T - 30000), 0, 'daarna niets meer');
    assert.deepEqual(sent.map((s) => s.url.slice(-1)), ['a', 'b', 'a', 'b']);
    // komt de eerste kans pas laat (<80 s), dan meteen de laatste melding
    ins("INSERT INTO marches (id, player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, to_x, to_y, units, depart_at, arrive_at, status) VALUES (8, 1, 1, 'attack', 10, 0, 0, 'camp', 1, 2, 2, '{}', 0, ?, 'out')", T + 500000);
    assert.equal(await notifyDue(db, T + 450000), 1, 'kamp: enkel de aanvaller');
    assert.equal(db.raw.prepare('SELECT notified FROM marches WHERE id = 8').get().notified, 2);
    assert.equal(await notifyDue(db, T + 460000), 0);
  } finally { globalThis.fetch = realFetch; }
});

async function fakeDevice() {
  const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return [b64u(await crypto.subtle.exportKey('raw', ua.publicKey)), b64u(crypto.getRandomValues(new Uint8Array(16)))];
}

// ---------- vrede per speler ----------
import { handle } from '../functions/lib/routes.js';
import { peaceEnd, peaceBlock, phaseOf, worldTimes } from '../functions/lib/game.js';

test('vrede: 24 uur per speler vanaf zijn start, daarna kan je eender wanneer aanvallen', () => {
  const H = 3600000;
  const w = { start_at: 1000 * H, prep_ms: 24 * H, war_ms: 28 * 24 * H };
  assert.deepEqual(worldTimes(w), { startAt: 1000 * H, peaceMs: 24 * H }, 'geen einde van het seizoen');
  assert.equal(phaseOf(w, 999 * H), 'lobby');
  assert.equal(phaseOf(w, 1000 * H), 'war', 'geen gezamenlijke vredestijd meer');
  assert.equal(phaseOf(w, 1000 * H + 28 * 24 * H), 'war', 'het seizoen gaat door, ook na war_ms');
  assert.equal(phaseOf(w, 1000 * H + 3650 * 24 * H), 'war');
  // aangemeld vóór de start: vrede vanaf de start; later aangemeld: vanaf de inschrijving
  assert.equal(peaceEnd(w, 990 * H), 1024 * H);
  assert.equal(peaceEnd(w, 1100 * H), 1124 * H);
  const old = 990 * H;
  const nieuw = 1100 * H;
  assert.equal(peaceBlock(w, old, old, 1030 * H, 1031 * H), null, 'na 24 uur mag het');
  assert.match(peaceBlock(w, old, old, 1010 * H, 1011 * H), /Je hebt nog vrede/);
  assert.match(peaceBlock(w, old, nieuw, 1110 * H, 1111 * H), /net begonnen/);
  assert.equal(peaceBlock(w, old, nieuw, 1110 * H, 1124 * H), null, 'mag vertrekken als het na de vrede aankomt');
  assert.match(peaceBlock(w, nieuw, old, 1110 * H, 1123.9 * H), /Je hebt nog vrede/, 'ook wie zelf nog vrede heeft');
  // extra vrede van de beheerder (players.peace_until): telt enkel als het later is dan de gewone vrede
  const extra = { created_at: old, peace_until: 1200 * H };
  assert.equal(peaceEnd(w, extra), 1200 * H);
  assert.equal(peaceEnd(w, { created_at: nieuw, peace_until: 0 }), 1124 * H);
  assert.equal(peaceEnd(w, { created_at: nieuw, peace_until: 1050 * H }), 1124 * H, 'geen kortere vrede');
  assert.match(peaceBlock(w, old, extra, 1100 * H, 1150 * H), /Die speler heeft nog vrede/);
  assert.match(peaceBlock(w, extra, old, 1100 * H, 1150 * H), /Je hebt nog vrede/);
  assert.equal(peaceBlock(w, { created_at: old }, extra, 1100 * H, 1200 * H), null);
});

test('vrede: de migratie zet de vrede per speler op 24 uur (en houdt de oude lengte van het seizoen bij)', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  const files = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort();
  const mig = files.indexOf('0004_peace_per_player.sql');
  assert.ok(mig > 0);
  for (const f of files.slice(0, mig)) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  raw.prepare('INSERT INTO world (id, seed, size, start_at, prep_ms, war_ms, created_at) VALUES (1, 1, 56, 5000, ?, ?, 0)')
    .run(21 * 86400000, 7 * 86400000);
  for (const f of files.slice(mig)) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const w = raw.prepare('SELECT * FROM world').get();
  assert.equal(w.prep_ms, 86400000);
  assert.equal(w.war_ms, 28 * 86400000);
  assert.equal(phaseOf(w, 5000 + 40 * 86400000), 'war', 'maar het seizoen eindigt niet meer');
});

test('vrede: /march weigert een aanval op of door een speler met vrede', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7 })).status, 200);
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'egypt' });
  const b = await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'egypt' });
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.equal(b.status, 200, JSON.stringify(b.data));
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20)");
  const bert = db.raw.prepare("SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Bert'").get().id;
  const attack = () => call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { spear: 5 } }, a.cookie);

  // allebei net begonnen: vrede
  let r = await attack();
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Je hebt nog vrede/);
  const st = await call('GET', '/state', null, a.cookie);
  assert.ok(st.data.me.peaceEnd > now, 'de browser kent het einde van je vrede');
  const map = await call('GET', '/map', null, a.cookie);
  assert.ok(map.data.towns.every((t) => t.peaceEnd > now));

  // Anna speelt al 2 dagen, Bert is nieuw
  sql("UPDATE players SET created_at = ? WHERE name = 'Anna'", now - 2 * 86400000);
  r = await attack();
  assert.equal(r.status, 400);
  assert.match(r.data.error, /net begonnen/);

  // allebei langer dan 24 uur bezig: aanvallen mag, eender wanneer
  sql("UPDATE players SET created_at = ? WHERE name = 'Bert'", now - 25 * 3600000);
  r = await attack();
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS c FROM marches WHERE kind = 'attack'").get().c, 1);
});

// ---------- regimenten en formaties (zoals in Rome: Total War) ----------
test('regimenten: troepen per soort in regimenten van hooguit FB.squad, gelijk verdeeld', () => {
  const st = createBattle({ kind: 'town', att: { sword: 13, archer: 5 }, defGroups: [{ key: 'home', units: { spear: 30 } }], town: siegeTown(), townId: 7, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0 });
  const M = membersMap(st);
  const sizes = (k) => st.regs.filter((r) => r.k === k).map((r) => M.get(r.id).length).sort((a, b) => a - b);
  assert.deepEqual(sizes('sword'), [6, 7]);
  assert.deepEqual(sizes('archer'), [5]);
  assert.deepEqual(sizes('spear'), [10, 10, 10]);
  for (const u of st.units) if (u.k !== 'tower') assert.equal(st.regs[u.sq - 1].k, u.k, 'elke soldaat hoort bij een regiment van zijn soort');
});

test('formaties: vorm, plaatsen en wie welke formatie kan aannemen', () => {
  for (const f of Object.keys(FORMS)) {
    for (const m of [1, 4, 7, 12]) {
      const o = slotOffsets(f, m);
      assert.equal(o.length, m);
      assert.equal(new Set(o.map((p) => `${p.a},${p.b}`)).size, m, `${f} ${m}: elke plaats één keer`);
    }
  }
  const line = formDims('line', 12); const block = formDims('block', 12);
  assert.ok(line.w > line.d, 'een linie is breder dan diep');
  assert.ok(block.d > block.w, 'een blok is dieper dan breed');
  const wedge = slotOffsets('wedge', 10);
  assert.equal(wedge.filter((p) => p.a === Math.max(...wedge.map((q) => q.a))).length, 1, 'de wig heeft één punt vooraan');
  assert.deepEqual(formsFor('sword'), ['line', 'block', 'wedge', 'loose', 'ring', 'roof']);
  assert.ok(!formsFor('samurai').includes('roof') && !formsFor('archer').includes('roof') && formsFor('peltast').includes('roof'), 'schilddak: enkel wie een schild draagt');
  assert.ok(!formsFor('archer').includes('wedge'));
  assert.ok(formsFor('knight').includes('wedge') && !formsFor('knight').includes('ring'));
  assert.deepEqual(formsFor('ram'), []);
});

test('regimenten: een bevel verplaatst het regiment als één blok, in formatie en met de juiste richting', () => {
  const st = createBattle({ kind: 'town', att: { sword: 12 }, defGroups: [{ key: 'home', units: { spear: 1 } }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  queueOrder(st, 0, null, { ready: true }, 0); queueOrder(st, 1, null, { ready: true }, 0);
  stepTo(st, 300);
  const list = st.units.filter((u) => u.s === 0);
  const reg = st.regs[list[0].sq - 1];
  const c0 = { x: list.reduce((a, u) => a + u.x, 0) / 12, y: list.reduce((a, u) => a + u.y, 0) / 12 };
  // 8 tegels naar het noorden, met het front naar het oosten (zoals een getrokken lijn)
  queueOrder(st, 0, list.map((u) => u.id), { x: c0.x, y: c0.y - 8, fx: 1, fy: 0, w: 4 }, st.n);
  let maxSpread = 0;
  for (let k = 0; k < 150; k++) {
    stepTo(st, st.t + FB.tick);
    const c = { x: list.reduce((a, u) => a + u.x, 0) / 12, y: list.reduce((a, u) => a + u.y, 0) / 12 };
    if (k > 25 && reg.st === 'move') maxSpread = Math.max(maxSpread, ...list.map((u) => Math.hypot(u.x - c.x, u.y - c.y)));
  }
  assert.equal(reg.st, 'hold', 'aangekomen');
  assert.ok(maxSpread < 3.2, `onderweg blijft het een blok (verst van het midden: ${maxSpread.toFixed(2)})`);
  assert.equal(reg.fx, 1); assert.equal(reg.fy, 0);
  assert.equal(reg.wid, Math.round(4 / FORMS.line.gap) + 1, 'breedte van de getrokken lijn');
  const c = { x: list.reduce((a, u) => a + u.x, 0) / 12, y: list.reduce((a, u) => a + u.y, 0) / 12 };
  assert.ok(Math.hypot(c.x - c0.x, c.y - (c0.y - 8)) < 0.8, 'op de plek van het bevel');
  // een linie met het front naar het oosten staat noord-zuid: veel breder in y dan in x
  const spanX = Math.max(...list.map((u) => u.x)) - Math.min(...list.map((u) => u.x));
  const spanY = Math.max(...list.map((u) => u.y)) - Math.min(...list.map((u) => u.y));
  assert.ok(spanY > spanX * 1.5, `linie dwars op de richting (${spanX.toFixed(1)} x ${spanY.toFixed(1)})`);
  // formatie wisselen: een blok is dieper dan breed
  queueOrder(st, 0, [list[0].id], { form: 'block' }, st.n);
  stepTo(st, st.t + 6000);
  assert.equal(reg.f, 'block');
  const bx = Math.max(...list.map((u) => u.hx)) - Math.min(...list.map((u) => u.hx));
  const by = Math.max(...list.map((u) => u.hy)) - Math.min(...list.map((u) => u.hy));
  assert.ok(bx > by, 'blok: diep in de looprichting (oost-west), smal dwars');
});

test('gevecht: flank en rug doen meer schade, formaties beschermen', () => {
  const st = createBattle({ kind: 'town', att: { sword: 2 }, defGroups: [{ key: 'home', units: { sword: 1 } }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  const [a] = st.units.filter((u) => u.s === 0); const e = st.units.find((u) => u.s === 1);
  const re = st.regs[e.sq - 1]; const ra = st.regs[a.sq - 1];
  re.fx = 1; re.fy = 0; e.x = 0; e.y = 0; a.mv = 0;
  const at = (x, y) => { a.x = x; a.y = y; a.mv = 0; return FBT.damage(st, a, e); };
  const front = at(0.8, 0); const side = at(0, 0.8); const rear = at(-0.8, 0);
  assert.ok(side > front * 1.1 && rear > side * 1.1, `voor ${front.toFixed(2)} < zij ${side.toFixed(2)} < rug ${rear.toFixed(2)}`);
  re.f = 'ring'; assert.equal(at(-0.8, 0).toFixed(4), (front * (FORMS.ring.fx.taken || 1)).toFixed(4), 'een kring kan je niet in de rug aanvallen');
  re.f = 'block'; assert.ok(at(0.8, 0) < front, 'een blok krijgt minder schade');
  re.f = 'line'; a.x = 0.8; a.y = 0; a.mv = 2; assert.ok(FBT.damage(st, a, e) > front * 1.2, 'een stormloop doet meer schade');
  ra.f = 'wedge'; a.mv = 2; const wedge = FBT.damage(st, a, e); ra.f = 'line'; a.mv = 2;
  assert.ok(wedge > FBT.damage(st, a, e), 'een wig stormt harder');
  // los tegen pijlen
  const arch = createBattle({ kind: 'town', att: { archer: 1 }, defGroups: [{ key: 'home', units: { sword: 1 } }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  const sa = arch.units.find((u) => u.s === 0); const se = arch.units.find((u) => u.s === 1);
  sa.x = 3; sa.y = 0; se.x = 0; se.y = 0;
  const hard = FBT.damage(arch, sa, se); arch.regs[se.sq - 1].f = 'loose';
  assert.ok(FBT.damage(arch, sa, se) < hard * 0.6, 'verspreid: minder last van pijlen');
});

test('belegering: verdedigers blijven met hun formatie binnen de muren', () => {
  for (const dir of [{ x: -1, y: 0.1 }, { x: 0.3, y: 1 }, { x: 1, y: -0.4 }]) {
    const st = createBattle({ kind: 'town', att: { sword: 20, ram: 2 }, defGroups: [{ key: 'home', units: { spear: 12, sword: 12, archer: 8, rider: 6 } }], town: siegeTown(), townId: 7, dir, aiAtt: true, aiDef: true, now: 0 });
    const nv = nav(st);
    const inner = (x, y) => { const c = cellOf(st, x, y); return nv.ins[c] === '1' || nv.p1[c] === 3 || nv.p1[c] === 4; };
    stepTo(st, 30000);
    for (const u of st.units.filter((x) => x.s === 1 && x.k !== 'tower' && x.hp > 0)) {
      assert.ok(inner(u.hx, u.hy), `plek van ${u.k} binnen de muren (${u.hx}, ${u.hy})`);
    }
  }
});

test('belegering: de computer tegen de computer raakt nooit vast (stad met muren, open stad, roverskamp)', () => {
  const cases = [
    createBattle({ kind: 'town', att: { sword: 12, spear: 4, archer: 8, knight: 4, ram: 2 }, defGroups: [{ key: 'home', units: { spear: 10, sword: 6, archer: 10, rider: 4 } }], town: siegeTown(), townId: 7, dir: { x: 0.8, y: 0.6 }, aiAtt: true, aiDef: true, now: 0 }),
    createBattle({ kind: 'town', att: { sword: 12, spear: 4, archer: 8, knight: 4, ram: 2 }, defGroups: [{ key: 'home', units: { spear: 10, sword: 6, archer: 10, rider: 4 } }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0.2 }, aiAtt: true, aiDef: true, now: 0 }),
    createBattle({ kind: 'camp', campSeed: 50004, att: { sword: 10, archer: 6, spear: 6 }, defGroups: [{ key: 'camp', units: { barbarian: 20 } }], dir: { x: 1, y: 0 }, aiAtt: true, aiDef: true, now: 0 }),
  ];
  for (const st of cases) {
    stepTo(st, FB.maxMs + 200000);
    assert.ok(st.over != null);
    const t = (st.n - st.ph1) * FB.tick;
    assert.ok(t < FB.maxMs * 0.6, `beslist binnen ${Math.round(FB.maxMs * 0.6 / 1000)} s (duurde ${Math.round(t / 1000)} s)`);
  }
});

test('moed: wie zwaar verliest, slaat op de vlucht, luistert niet meer en hergroepeert na rust; een leger dat helemaal vlucht, verliest', () => {
  const st = createBattle({ kind: 'town', att: { sword: 10, spear: 10 }, defGroups: [{ key: 'home', units: { spear: 6 } }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  queueOrder(st, 0, null, { ready: true }, 0); queueOrder(st, 1, null, { ready: true }, 0);
  stepTo(st, 300);
  const sw = st.regs.find((r) => r.s === 0 && r.k === 'sword');
  const mine = st.units.filter((u) => u.sq === sw.id);
  // 8 van de 10 zwaardvechters vallen
  for (const u of mine.slice(0, 8)) { u.hp = 0; u.died = 0; }
  stepTo(st, st.t + 200);
  assert.equal(sw.st, 'rout', `vlucht bij moed ${sw.mo}`);
  const ids = mine.slice(8).map((u) => u.id);
  giveOrder(st, 0, ids, { charge: true });
  assert.equal(sw.st, 'rout', 'een vluchtend regiment luistert niet');
  const sp = st.regs.find((r) => r.s === 0 && r.k === 'spear');
  assert.ok(sp.mo < 100, 'wie het ziet gebeuren, verliest wat moed');
  // de vijand is ver weg: na een tijdje rust hergroeperen ze
  stepTo(st, st.t + 20000);
  assert.notEqual(sw.st, 'rout', 'hergroepeerd');
  // nu vlucht het hele leger: de aanval is mislukt
  for (const r of st.regs.filter((x) => x.s === 0)) r.mo = 5;
  stepTo(st, st.t + 300);
  assert.equal(st.over, 1);
  assert.ok(battleOutcome(st).attLeft.spear > 0, 'wie vlucht, overleeft');
});

test('muur: zonder bres geraakt de aanvaller niet aan de verdedigers op de muur; daarna klimt enkel voetvolk erop', () => {
  // (met een ram: zonder belegeringstuig hakken ze zo traag dat de zwaardvechters vallen voor er een bres is)
  const st = createBattle({ kind: 'town', att: { sword: 12, knight: 6, yabusame: 4, ram: 1 }, defGroups: [{ key: 'home', units: { archer: 8 } }], town: siegeTown(), townId: 7, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0 });
  let nv = nav(st);
  const archers = st.units.filter((u) => u.s === 1 && u.k === 'archer');
  assert.ok(archers.every((a) => nv.p1[cellOf(st, a.x, a.y)] === 3), 'de schutters staan op de muur');
  // voor de aanvaller is de muur enkel van binnenuit bereikbaar: buiten en de muur zijn gescheiden
  const wallC = cellOf(st, archers[0].x, archers[0].y);
  assert.equal(nv.p0[wallC], 3);
  assert.notEqual(nv.lab0[cellOf(st, -6.5, 5.5)], nv.lab0[wallC]);
  assert.ok(!climbs('knight') && !climbs('yabusame') && !climbs('elephant') && !climbs('ram') && climbs('sword') && climbs('archer'), 'enkel wie op twee benen loopt');
  let up = 0; const kinds = new Set();
  for (let t = 0; t < FB.maxMs + 100000 && st.over == null; t += 500) {
    stepTo(st, t);
    nv = nav(st);
    for (const u of st.units) {
      if (u.s !== 0 || u.hp <= 0 || nv.p0[cellOf(st, u.x, u.y)] !== 3) continue;
      assert.ok(st.walls.some((w) => w.hp <= 0), 'op de muur pas na een bres');
      up++; kinds.add(u.k);
    }
  }
  assert.ok(up > 0, 'het voetvolk klom op de muur');
  assert.deepEqual([...kinds], ['sword'], 'ruiters en schutters te paard blijven beneden');
  // gewonnen zodra de verdedigers verslagen zijn: de torens slopen hoeft niet
  assert.equal(st.over, 0);
  assert.equal(st.units.filter((u) => u.k === 'tower' && u.hp > 0).length, 2, 'de torens staan nog');
});

test('muur: voetvolk op de muur slaat niemand beneden (enkel schutters schieten naar beneden); op bevel daalt het af', () => {
  const wallFight = (defK, attX, attK = 'sword') => {
    const st = createBattle({ kind: 'town', att: { [attK]: 6 }, defGroups: [{ key: 'home', units: { [defK]: 6 } }], town: siegeTown(), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
    const defs = st.units.filter((u) => u.s === 1 && u.k === defK);
    giveOrder(st, 1, defs.map((u) => u.id), { x: -1.5, y: 3.5 }); // op de westmuur
    const nv = nav(st);
    assert.ok(defs.every((u) => nv.p1[cellOf(st, u.x, u.y)] === 3), 'op de muur');
    const atts = st.units.filter((u) => u.s === 0);
    atts.forEach((u, i) => { u.x = u.hx = attX; u.y = u.hy = defs[i].y; });
    queueOrder(st, 0, null, { ready: true }, 0); queueOrder(st, 1, null, { ready: true }, 0);
    stepTo(st, 12000);
    return { st, defs, atts };
  };
  // zwaardvechters vlak onder de muur (buiten): de speervechters op de muur raken hen niet en blijven boven
  const a = wallFight('spear', -2.55);
  assert.ok(a.defs.every((u) => u.at < 0), 'geen klap van de muur naar beneden');
  let nv = nav(a.st);
  assert.ok(a.defs.every((u) => nv.p1[cellOf(a.st, u.x, u.y)] === 3), 'ze blijven op de muur');
  // ook niet als de vijand binnen de muur vlak onder hen staat (ruiters: die kunnen zelf niet op de muur klimmen;
  // voetvolk dat binnen is, klimt wel naar boven en vecht dan op de muur)
  const b = wallFight('spear', -0.6, 'knight');
  assert.ok(b.defs.every((u) => u.at < 0), 'ook niet naar binnen toe');
  // schutters op de muur schieten wel naar beneden
  const c = wallFight('archer', -2.55);
  assert.ok(c.defs.some((u) => u.at >= 0), 'schutters schieten van de muur');
  // op bevel komen de speervechters van de muur en vechten ze beneden
  queueOrder(b.st, 1, b.defs.map((u) => u.id), { target: b.atts[0].id }, b.st.n + 1);
  stepTo(b.st, 40000);
  nv = nav(b.st);
  assert.ok(b.defs.some((u) => u.at >= 0), 'op bevel vechten ze');
  assert.ok(b.defs.filter((u) => u.hp > 0).every((u) => nv.p1[cellOf(b.st, u.x, u.y)] !== 3 || u.at >= 0), 'van de muur afgedaald');
});

test('winst: alle verdedigers verslagen = gewonnen, ook al staan er nog torens en is het plein ver weg', () => {
  const st = createBattle({ kind: 'town', att: { sword: 6 }, defGroups: [{ key: 'home', units: { spear: 2 } }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  assert.equal(st.d0, 2);
  queueOrder(st, 0, null, { ready: true }, 0); queueOrder(st, 1, null, { ready: true }, 0);
  stepTo(st, 500);
  assert.equal(st.over, null);
  for (const u of st.units.filter((x) => x.s === 1 && x.k === 'spear')) { u.hp = 0; u.died = st.n * FB.tick; }
  stepTo(st, st.t + 200);
  assert.equal(st.over, 0, 'gewonnen');
  assert.ok(st.units.some((u) => u.k === 'tower' && u.hp > 0));
  // zonder leger (enkel torens) moet de aanvaller wel tot op het plein
  const empty = createBattle({ kind: 'town', att: { sword: 6 }, defGroups: [{ key: 'home', units: {} }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  assert.equal(empty.d0, 0);
  queueOrder(empty, 0, null, { ready: true }, 0);
  stepTo(empty, 3000);
  assert.equal(empty.over, null, 'nog niet gewonnen');
});

test('regimenten: één troep kiezen en een bevel geven = hij gaat apart als eigen regiment (zoals in je stad)', () => {
  const mk = () => createBattle({ kind: 'town', att: { sword: 12, archer: 6 }, defGroups: [{ key: 'home', units: { spear: 4 } }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: true, now: 0 });
  const st = mk();
  queueOrder(st, 0, null, { ready: true }, 0);
  stepTo(st, 300);
  const reg = st.regs.find((r) => r.s === 0 && r.k === 'sword');
  const mine = st.units.filter((u) => u.sq === reg.id);
  const one = mine[3];
  const n0 = st.regs.length;
  // een formatie geldt voor het hele regiment: niet splitsen
  giveOrder(st, 0, [one.id], { form: 'block' });
  assert.equal(st.regs.length, n0);
  assert.equal(reg.f, 'block');
  giveOrder(st, 0, [one.id], { x: one.x - 4, y: one.y + 2 });
  assert.equal(st.regs.length, n0 + 1, 'een nieuw regiment');
  const nr = st.regs[n0];
  assert.equal(one.sq, nr.id);
  assert.equal(nr.k, 'sword'); assert.equal(nr.st, 'move'); assert.equal(nr.f, 'block');
  assert.equal(st.units.filter((u) => u.sq === reg.id && u.hp > 0).length, mine.length - 1, 'de rest blijft samen');
  assert.equal(reg.st, 'hold', 'de rest krijgt geen bevel');
  stepTo(st, st.t + 1000);
  assert.equal(reg.mo, 100, 'wie apart gaat, telt niet als gesneuveld');
  // een heel regiment kiezen splitst niets
  giveOrder(st, 0, mine.filter((u) => u.sq === reg.id).map((u) => u.id), { stop: true });
  assert.equal(st.regs.length, n0 + 1);
  // deterministisch, ook via de wachtrij en na JSON heen en terug (zoals de server bewaart)
  const a = mk(); let b = mk();
  for (const x of [a, b]) queueOrder(x, 0, null, { ready: true }, 0);
  const ids = a.units.filter((u) => u.s === 0 && u.k === 'archer').slice(0, 2).map((u) => u.id);
  for (let t = 0; t < 30000; t += 900) {
    for (const x of [a, b]) if (x.n <= 20 && x.n + 9 > 20) queueOrder(x, 0, ids, { x: 0, y: 5 }, 20, 'c1');
    stepTo(a, t); stepTo(b, t); b = JSON.parse(JSON.stringify(b));
  }
  assert.equal(a.regs.length, 4, 'de twee schutters gingen apart');
  assert.equal(a.regs.length, b.regs.length);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
});

test('bevelen: wie de speler op een doelwit afstuurt, slaat onderweg niemand anders; lopen = doorlopen tot het doel', () => {
  // ruiters op de schutters achteraan, met speerdragers ertussen (de speler blijft op de schutters klikken)
  const st = createBattle({ kind: 'field', campSeed: 5, att: { rider: 8 }, defGroups: [{ key: 'field', units: { spear: 12, archer: 8 } }], dir: { x: 1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  const P = st.plaza;
  const of = (k) => st.units.filter((u) => u.s === 1 && u.k === k).map((u) => u.id);
  giveOrder(st, 1, of('spear'), { x: P.x + 1, y: P.y, fx: 1, fy: 0 });
  giveOrder(st, 1, of('archer'), { x: P.x - 4, y: P.y, fx: 1, fy: 0 });
  queueOrder(st, 0, null, { ready: true }, 0); queueOrder(st, 1, null, { ready: true }, 0);
  stepTo(st, 500);
  const riders = st.units.filter((u) => u.s === 0).map((u) => u.id);
  const target = st.units.find((u) => u.k === 'archer');
  giveOrder(st, 0, riders, { target: target.id });
  const reg = st.regs[st.units.find((u) => u.s === 0).sq - 1];
  assert.equal(reg.po, 1, 'bevel van de speler');
  const hits = {}; const seen = new Map();
  for (let t = 600; t < 60000; t += 100) {
    stepTo(st, t);
    for (const u of st.units) {
      if (u.s !== 0 || u.hp <= 0 || u.at < 0 || seen.get(u.id) === u.at) continue;
      seen.set(u.id, u.at);
      const e = st.units.find((x) => x.s === 1 && Math.abs(x.x - u.ax) < 0.01 && Math.abs(x.y - u.ay) < 0.01);
      if (e) hits[e.k] = (hits[e.k] || 0) + 1;
    }
    const left = st.units.filter((u) => u.sq === target.sq && u.hp > 0);
    if (!left.length) break;
    if (t % 3000 === 0) giveOrder(st, 0, riders.filter((id) => st.units.find((u) => u.id === id).hp > 0), { target: left[0].id });
  }
  assert.ok(!st.units.some((u) => u.sq === target.sq && u.hp > 0), 'de schutters zijn verslagen');
  assert.ok(hits.archer > 0 && !hits.spear, `enkel op het doelwit: ${JSON.stringify(hits)}`);
  stepTo(st, st.t + 1000);
  assert.equal(reg.po, 0, 'bevel uitgevoerd: daarna vechten ze weer vrij');
  // lopen door de vijand heen: ze blijven niet hangen, maar komen aan op de plek van het bevel
  const mv = createBattle({ kind: 'field', campSeed: 5, att: { sword: 10 }, defGroups: [{ key: 'field', units: { spear: 12 } }], dir: { x: 1, y: 0 }, aiAtt: false, aiDef: true, now: 0 });
  queueOrder(mv, 0, null, { ready: true }, 0);
  stepTo(mv, 500);
  giveOrder(mv, 0, mv.units.filter((u) => u.s === 0).map((u) => u.id), { x: mv.plaza.x - 6, y: mv.plaza.y });
  const r2 = mv.regs[mv.units.find((u) => u.s === 0).sq - 1];
  for (let t = 600; t < 60000 && r2.st === 'move'; t += 100) stepTo(mv, t);
  const c = mv.units.filter((u) => u.s === 0 && u.hp > 0);
  const cx = c.reduce((a, u) => a + u.x, 0) / c.length;
  assert.equal(r2.st, 'hold');
  assert.ok(Math.abs(cx - (mv.plaza.x - 6)) < 1.5, `aangekomen bij het doel (x ${cx.toFixed(1)})`);
});

// ---------- computerspelers (bots) ----------
import { ensureBots, botTick, setBotRandom } from '../functions/lib/bots.js';
import { botEconomy, wallPlan } from '../functions/lib/botbrain.js';
import { age, ensureTerritory as ensureTerr2, loyaltyRegen } from '../public/shared/sim.js';
import { getWorld, processDue } from '../functions/lib/game.js';

test('bots: het brein bouwt een stad uit (tijdperken, muur met poorten, leger) met de gewone regels', () => {
  const s = newTownState(0, 'greek'); ensureTerritory(s, 4242);
  for (let t = 1800000; t <= 3 * 86400000; t += 1800000) { advance(s, t, 1); botEconomy(s, 1, { lvl: 2, peace: t < 86400000 }); }
  assert.ok(age(s) >= 3, `tijdperk ${age(s)} na 3 dagen`);
  assert.ok(totalVillagers(s) >= 45);
  const { walls, gates } = wallPlan();
  assert.equal(gates.length, 8, '4 poorten van 2 tegels');
  assert.equal(s.walls.length, walls.length, 'de hele muurring staat');
  assert.equal(s.gates.length, 8);
  assert.ok(Object.values(s.units).reduce((a, b) => a + b, 0) >= 10, 'een leger');
  for (const r of Object.keys(s.res)) assert.ok(s.res[r] >= 0, 'nooit onder nul');
});

test('bots: monument met bijgekochte grond, geen stilstand door hout, en inhalen als ze ver achterstaan', async () => {
  const { catchUpBoost, catchUp, botTarget } = await import('../functions/lib/botbrain.js');
  const s = newTownState(0, 'egypt'); ensureTerritory(s, 23);
  let bought = 0;
  for (let t = 1800000; t <= 12.5 * 86400000; t += 1800000) {
    advance(s, t, 1);
    bought += botEconomy(s, 1, { lvl: 2, peace: t < 86400000 }).filter((d) => d.startsWith('grond')).length;
    for (const r of Object.keys(s.res)) assert.ok(s.res[r] >= 0, 'nooit onder nul');
  }
  assert.ok(age(s) >= 5, `tijdperk ${age(s)}`); // het monument kan pas in de Kroontijd
  const mon = s.buildings.find((b) => b.type === 'monument');
  assert.ok(mon && mon.level >= 1, 'een monument');
  assert.ok(bought >= 1 && bought <= 3, `enkel de grond die nodig is (${bought} loten)`);
  assert.equal(s.terr.lots.length, bought);
  assert.ok(s.buildings.some((b) => b.type === 'lodge'), 'een bouwloods');
  // inhalen: niets boven 85% van het doel, hooguit dubbel zoveel verzamelen
  assert.equal(catchUpBoost(900, 1000), 0);
  assert.ok(catchUpBoost(500, 1000) > 0.5 && catchUpBoost(500, 1000) < 1);
  assert.equal(catchUpBoost(10, 1000), 1);
  const c = newTownState(0, 'greek'); c.res = { food: 0, wood: 0, stone: 0, gold: 0 };
  c.t = 3600000; catchUp(c, 0, 1, 1);
  assert.ok(c.res.food > 0 && c.res.wood > 0, 'extra opbrengst');
  c.res.food = 2990; c.t = 100 * 3600000; catchUp(c, 0, 1, 1);
  assert.ok(c.res.food <= capacity(c), 'binnen de opslag');
  // doelen: zwak < gemiddeld < sterk, en sterk minstens wat beter dan de beste speler
  const ref = { med: 1000, hi: 2000 };
  assert.ok(botTarget('zwak', ref, 2) < botTarget('gemiddeld', ref, 2));
  assert.ok(botTarget('gemiddeld', ref, 2) > 1000);
  assert.ok(botTarget('sterk', ref, 2) >= 2100);
});

test('bots: eigen clans, een speler komt nooit bij de bots, ze halen gemiste tijd in en vallen pas na de vrede aan', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body) => {
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: body && JSON.stringify(body) }), env });
    return res.json();
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, bots: 4, botLevel: 2, seed: 99 })).ok, true);
  const sql = (q, ...v) => db.raw.prepare(q).all(...v);
  const bots = sql('SELECT p.id, p.team_id FROM players p WHERE p.bot = 1');
  assert.equal(bots.length, 4);
  assert.equal(new Set(bots.map((b) => b.team_id)).size, 2, 'twee clans van twee bots');
  await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  const anna = sql("SELECT p.id, p.team_id, t.id AS tid FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = 'Anna'")[0];
  assert.ok(!bots.some((b) => b.team_id === anna.team_id), 'Anna zit niet in een botclan');
  // het seizoen loopt al 2,5 dag; Anna speelt actief (een uitgebouwde stad, zonder leger) maar heeft nog vrede
  const now = Date.now();
  const as = newTownState(now - 2.5 * 86400000, 'greek'); ensureTerritory(as, anna.tid);
  for (let t = now - 2.5 * 86400000 + 3 * 3600000; t <= now; t += 3 * 3600000) { advance(as, t, 1); botEconomy(as, 1, { lvl: 2 }); }
  // geen leger, muur of torens: een makkelijke prooi zodra haar vrede voorbij is
  as.units = {}; as.queues = {}; as.walls = []; as.gates = []; as.builds = [];
  as.buildings = as.buildings.filter((b) => b.type !== 'tower'); as.buildings.find((b) => b.type === 'wall').level = 0;
  db.raw.prepare('UPDATE towns SET state = ? WHERE id = ?').run(JSON.stringify(as), anna.tid);
  db.raw.prepare('UPDATE world SET start_at = ?, bot_ref = NULL').run(now - 2.5 * 86400000);
  db.raw.prepare("UPDATE players SET created_at = ? WHERE bot = 1").run(now - 2.5 * 86400000);
  db.raw.prepare("UPDATE towns SET state = json_set(state, '$.t', ?) WHERE player_id IN (SELECT id FROM players WHERE bot = 1)").run(now - 2.5 * 86400000);
  db.raw.prepare("UPDATE players SET created_at = ? WHERE id = ?").run(now - 3600000, anna.id);
  let world = await getWorld(db);
  for (let k = 0; k < 160; k++) { await botTick(db, world, now + k); world = await getWorld(db); }
  // in balans met Anna: zwakke bots onder haar score, sterke bots ongeveer op haar niveau (nooit ver erboven)
  const annaScore = townScore(as);
  const ref = JSON.parse(world.bot_ref);
  assert.equal(ref.med, annaScore, 'referentie = de echte speler');
  const byTier = {};
  for (const b of sql('SELECT t.state FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 1')) {
    const s = JSON.parse(b.state);
    assert.ok(now - s.t < 10 * 60000, 'ingehaald');
    (byTier[s.bot.tier] = byTier[s.bot.tier] || []).push(townScore(s));
    assert.ok(townScore(s) <= annaScore * 1.45, `${s.bot.tier}: ${townScore(s)} tegen Anna ${annaScore}`);
    assert.ok(townScore(s) >= annaScore * 0.5, `${s.bot.tier}: groeit mee (${townScore(s)} tegen Anna ${annaScore})`);
  }
  assert.deepEqual(Object.keys(byTier).sort(), ['gemiddeld', 'sterk', 'zwak'], 'een mix van zwakke en sterke bots');
  assert.ok(Math.max(...byTier.zwak) < Math.min(...byTier.sterk), 'zwak is zwakker dan sterk');
  const att = () => sql("SELECT COUNT(*) AS c FROM marches m JOIN players p ON p.id = m.player_id WHERE p.bot = 1 AND m.kind = 'attack' AND m.target_kind = 'town' AND m.target_id = ?", anna.tid)[0].c;
  assert.equal(att(), 0, 'niet aanvallen tijdens de vrede');
  // de vrede van Anna is voorbij: na een tijdje komt er een aanval
  db.raw.prepare("UPDATE players SET created_at = ? WHERE id = ?").run(now - 2 * 86400000, anna.id);
  db.raw.prepare("UPDATE players SET bot_next = 0 WHERE bot = 1").run();
  let t = now;
  // (het moment is willekeurig en soms kiest een bot een andere bot: legers komen dus ook terug)
  for (let k = 0; k < 480 && !att(); k++) { t += 6 * 60000; await processDue(db, world, t, 30); for (let j = 0; j < 5; j++) await botTick(db, world, t + j); }
  assert.ok(att() >= 1, 'een bot valt Anna aan na haar vrede');
  // een clanlid wordt aangevallen: de ander stuurt versterking
  const [b1, b2] = sql('SELECT p.id, p.team_id, t.id AS tid, t.x, t.y FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 1 ORDER BY p.id');
  db.raw.prepare(`INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y, units, depart_at, arrive_at, status)
    VALUES (?, ?, 'attack', ?, 0, 0, 'town', ?, ?, ?, ?, '{"sword":40}', ?, ?, 'out')`).run(anna.id, anna.team_id, anna.tid, b1.tid, b1.team_id, b1.x, b1.y, t, t + 6 * 3600000);
  db.raw.prepare("UPDATE towns SET state = json_set(state, '$.units', json('{\"spear\":20,\"archer\":10}')) WHERE id = (SELECT id FROM towns WHERE player_id = ?)").run(b2.id);
  // de database hergebruikt nummers van legers: hulp tegen een vroegere aanval met hetzelfde nummer telt niet voor deze
  const aid = sql("SELECT id FROM marches WHERE kind = 'attack' AND target_id = ? AND player_id = ?", b1.tid, anna.id)[0].id;
  db.raw.prepare(`UPDATE towns SET state = json_set(state, '$.bot.sup', json('{"${aid}":${t - 3600000}}')) WHERE id = ?`).run(b2.tid);
  // wie zelf aangevallen wordt, houdt zijn leger terecht thuis (soms koos een andere bot net b2 als doelwit): die aanvallen tellen hier niet
  db.raw.prepare("DELETE FROM marches WHERE kind = 'attack' AND target_kind = 'town' AND target_id = ?").run(b2.tid);
  for (let k = 0; k < 8; k++) { t += 60000; db.raw.prepare("UPDATE players SET bot_next = 0 WHERE id = ?").run(b2.id); await botTick(db, world, t); }
  const sup = sql("SELECT units FROM marches WHERE player_id = ? AND kind = 'support' AND target_id = ?", b2.id, b1.tid);
  // (ook andere bots kunnen het clanlid aanvallen: per aanval hooguit één versterking)
  const onB1 = sql("SELECT COUNT(*) AS c FROM marches WHERE kind = 'attack' AND target_kind = 'town' AND target_id = ?", b1.tid)[0].c;
  assert.ok(sup.length >= 1 && sup.length <= onB1, `versterking voor het clanlid (${sup.length} voor ${onB1} aanvallen)`);
  // minder bots gevraagd: de overtollige verdwijnen
  db.raw.prepare('UPDATE world SET bots = 2').run();
  await ensureBots(db, await getWorld(db), t);
  assert.equal(sql('SELECT COUNT(*) AS c FROM players WHERE bot = 1')[0].c, 2);
});

test('bots: geen jacht op veel zwakkere spelers (tenzij wraak), en te sterke bots van vroeger beginnen opnieuw', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body) => (await handle({ request: new Request(`http://x/api${path}`, { method, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: body && JSON.stringify(body) }), env })).json();
  await call('POST', '/admin/reset', { peaceHours: 0, teamSize: 1, bots: 1, botLevel: 2, seed: 7 });
  await call('POST', '/register', { name: 'Bram', password: 'geheim123', civ: 'greek' });
  const sql = (q, ...v) => db.raw.prepare(q).all(...v);
  const now = Date.now();
  const bot = sql('SELECT p.id, t.id AS tid FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 1')[0];
  const bram = sql("SELECT p.id, t.id AS tid FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = 'Bram'")[0];
  // een bot van vroeger, veel sterker dan de echte speler: begint opnieuw
  const big = newTownState(now - 3 * 86400000, 'persia'); ensureTerritory(big, bot.tid);
  for (let t = now - 3 * 86400000 + 1800000; t <= now; t += 1800000) { advance(big, t, 1); botEconomy(big, 1, { lvl: 3 }); }
  big.bot = { tier: 'sterk' };
  db.raw.prepare('UPDATE towns SET state = ? WHERE id = ?').run(JSON.stringify(big), bot.tid);
  db.raw.prepare('UPDATE world SET start_at = ?, bot_ref = NULL').run(now - 3 * 86400000);
  const world = await getWorld(db);
  let r = null;
  for (let k = 0; k < 4 && !(r && r.did); k++) r = await botTick(db, world, now + k); // de eerste beurt kan de periodieke controle zijn
  assert.ok(r.did.includes('opnieuw begonnen (te sterk)'), JSON.stringify(r.did.slice(0, 3)));
  assert.ok(r.score < townScore(big) / 2);
  // een sterke bot met een groot leger valt de kleine Bram niet aan...
  const st = JSON.parse(sql('SELECT state FROM towns WHERE id = ?', bot.tid)[0].state);
  Object.assign(st, { t: now, buildings: big.buildings, villagers: big.villagers, units: { sword: 40, archer: 30, knight: 10 } });
  st.bot = { tier: 'sterk', v: 2 };
  db.raw.prepare('UPDATE towns SET state = ? WHERE id = ?').run(JSON.stringify(st), bot.tid);
  const attacks = () => sql("SELECT COUNT(*) AS c FROM marches WHERE player_id = ? AND kind = 'attack' AND target_kind = 'town'", bot.id)[0].c;
  for (let k = 1; k <= 3; k++) { db.raw.prepare('UPDATE players SET bot_next = 0 WHERE id = ?').run(bot.id); await botTick(db, world, now + k * 60000); }
  assert.equal(attacks(), 0, 'geen jacht op een veel zwakkere speler');
  // ...tenzij Bram hem eerst aanviel: dan pakt hij hem terug
  db.raw.prepare(`INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y, units, depart_at, arrive_at, status)
    SELECT ?, p.team_id, 'attack', ?, 0, 0, 'town', ?, b.team_id, 0, 0, '{"spear":1}', ?, ?, 'out' FROM players p, players b WHERE p.id = ? AND b.id = ?`).run(bram.id, bram.tid, bot.tid, now, now + 3600000, bram.id, bot.id);
  db.raw.prepare('UPDATE players SET bot_next = 0 WHERE id = ?').run(bot.id); await botTick(db, world, now + 5 * 60000);
  db.raw.prepare("DELETE FROM marches WHERE player_id = ?").run(bram.id);
  setBotRandom(() => 0); // de kortste wachttijd
  try {
    for (let k = 1; k <= 12 && !attacks(); k++) { db.raw.prepare('UPDATE players SET bot_next = 0 WHERE id = ?').run(bot.id); await botTick(db, world, now + 5 * 60000 + k * 10 * 60000); }
  } finally { setBotRandom(); }
  assert.ok(attacks() >= 1, 'wraak op wie hem aanviel');
});

// ---------- vijf tijdperken, nieuwe gebouwen, Academie ----------
import { AGES, AGE_UP, MAX_AGE, BUILDINGS as BLD, TECHS, levelAge as lvlAge, techTier, LOYALTY, VASSAL } from '../public/shared/rules.js';
import {
  rates as rateOf, maxBuilds as maxB, buildTime, checkResearch, doResearch, townScore as tScore, checkTrain as cTrain, loyalty as loyOf,
  doUpgrade as doUp,
} from '../public/shared/sim.js';
import { techMods } from '../public/shared/battle.js';
import { isVassal as isVas } from '../public/shared/sim.js';
import { applyNobles } from '../functions/lib/vassal.js';

function bigTown(a = 5) {
  const s = newTownState(0, 'greek');
  s.buildings[0].level = a;
  s.res = { food: 90000, wood: 90000, stone: 90000, gold: 90000 };
  let id = 10;
  for (const [type, x, y, level] of [['storage', 1, 1, 5], ['storage', 2, 1, 5], ['house', 3, 1, 5], ['house', 4, 1, 5], ['farm', 1, 3, 2]]) s.buildings.push({ id: id++, type, x, y, level });
  s.nextId = id;
  return s;
}
const addB = (s, type, level, x, y) => { const b = { id: s.nextId++, type, x, y, level }; s.buildings.push(b); return b; };

test('tijdperken: vijf, met namen, niveau N vraagt tijdperk N', () => {
  assert.equal(MAX_AGE, 5);
  assert.deepEqual(AGES.slice(1).map((a) => a.short), ['Vuursteen', 'Brons', 'IJzer', 'Gilden', 'Kroon']);
  assert.ok(AGE_UP[5].cost.food > AGE_UP[4].cost.food);
  assert.equal(BLD.tc.maxLevel, 5);
  assert.equal(lvlAge('house', 4), 4);
  assert.equal(lvlAge('house', 5), 5);
  assert.equal(lvlAge('academy', 1), 3);
  assert.equal(lvlAge('academy', 2), 4);
  assert.equal(lvlAge('academy', 3), 5);
  assert.equal(lvlAge('court', 1), 5);
  // kathedraal (en haar priesters) in de Gilden, het monument in de Kroon (gewisseld op 22/12/2026)
  assert.equal(lvlAge('cathedral', 1), 4);
  assert.equal(lvlAge('monument', 1), 5);
  const g4 = bigTown(4);
  assert.match(cBuild(g4, 'monument'), /Tijdperk van de Kroon/);
  assert.doesNotMatch(cBuild(g4, 'cathedral') || '', /Tijdperk/);
  const s = bigTown(4);
  const h = s.buildings.find((b) => b.type === 'house');
  h.level = 4;
  assert.throws(() => doUp(s, h.id, 0, 1), /Tijdperk van de Kroon/);
  s.buildings[0].level = 5;
  doUp(s, h.id, 0, 1);
  // naar de Kroon: vanuit de Gilden
  const t = bigTown(4);
  doUp(t, 1, 0, 1);
  advance(t, 60 * 3600000, 1);
  assert.equal(age(t), 5);
});

test('nieuwe gebouwen: molen en gildehuis verhogen de productie, de bouwloods geeft een bouwer extra', () => {
  const s = bigTown(5);
  s.villagers = { idle: 0, food: 10, wood: 10, stone: 0, gold: 0 };
  const base = rateOf(s, 1);
  addB(s, 'mill', 2, 6, 1);
  assert.ok(Math.abs(rateOf(s, 1).food / base.food - 1.1) < 1e-9, 'molen niveau 2: +10% voedsel');
  assert.equal(rateOf(s, 1).wood, base.wood);
  addB(s, 'guild', 1, 7, 1);
  assert.ok(Math.abs(rateOf(s, 1).wood / base.wood - 1.03) < 1e-9, 'gildehuis: +3% alles');
  const before = maxB(s);
  const lodge = addB(s, 'lodge', 2, 8, 1);
  assert.equal(maxB(s), before + 1);
  assert.equal(buildTime(s, 'house', 3, 1), Math.round(levelTime('house', 3, 1) * 0.9));
  assert.equal(buildTime(s, 'tc', 5, 1), levelTime('tc', 5, 1), 'een nieuw tijdperk gaat niet sneller');
  lodge.level = 0;
});

test('Academie: rijen per niveau, van links naar rechts, en het onderzoek is klaar na de tijd', () => {
  const s = bigTown(3);
  assert.match(checkResearch(s, 'firearrows'), /Academie/);
  const ac = addB(s, 'academy', 1, 6, 1);
  assert.equal(checkResearch(s, 'firearrows'), null);
  assert.match(checkResearch(s, 'yew'), /niveau 2/);
  doResearch(s, 'firearrows', 0, 1);
  assert.match(checkResearch(s, 'shieldwall'), /loopt al/);
  const sc = tScore(s);
  advance(s, TECHS.firearrows.time * 1000 + 1, 1);
  assert.ok(s.tech.firearrows && !s.research);
  assert.ok(tScore(s) > sc, 'onderzoek telt mee in de score');
  ac.level = 2; s.buildings[0].level = 4;
  assert.equal(checkResearch(s, 'yew'), null);
  assert.match(checkResearch(s, 'drill'), /Schildmuur/, 'eerst de vorige in dezelfde soort');
  assert.equal(techTier(s.tech, 'rng'), 1);
  assert.equal(techTier(s.tech, 'inf'), 0);
});

test('Academie: onderzoek telt in een automatische slag', () => {
  const groups = [{ key: 'home', units: { spear: 40, sword: 20 } }];
  const plain = resolveBattle({ attUnits: { archer: 60 }, groups, towerDef: 200 });
  const shield = resolveBattle({ attUnits: { archer: 60 }, groups, towerDef: 200, defTech: { shieldwall: 1 } });
  assert.ok(shield.D > plain.D * 1.15, 'schildmuur: voetvolk houdt beter stand tegen pijlen');
  const fire = resolveBattle({ attUnits: { archer: 60 }, groups, towerDef: 200, attTech: { firearrows: 1 } });
  assert.ok(fire.D < plain.D && fire.A > plain.A, 'vuurpijlen: torens minder sterk, schutters iets sterker');
  const xb = resolveBattle({ attUnits: { archer: 60 }, groups, towerDef: 200, defTech: { xbow: 1 } });
  assert.ok(xb.D > plain.D);
  assert.equal(techMods({ ironbound: 1 }).rams, 0.67);
  const walls = (t) => resolveBattle({ attUnits: { sword: 100, ram: 4 }, groups: [{ key: 'home', units: {} }], wall: 3, defTech: t });
  assert.ok(walls({ ironbound: 1, pitch: 1 }).D > walls(null).D, 'pek en ijzerbeslag: de muur houdt beter');
});

test('Academie: elk onderzoek voor de strijd werkt in beide soorten slag en zegt wat het doet', () => {
  const pct = (v) => `${Math.round(Math.abs(v) * 100)}%`;
  for (const [id, T] of Object.entries(TECHS)) {
    if (T.line === 'trade') { assert.ok(T.desc && !T.live, `${id}: handel zegt enkel wat het doet`); continue; }
    assert.ok(T.live && T.autoTxt, `${id}: tekst voor de live en de automatische slag`);
    const a = T.auto || {};
    const nums = [...Object.values(a.atk || {}), ...Object.values(a.def || {}).flatMap((d) => Object.values(d)), ...Object.values(a.burn || {}),
      ...(a.towers ? [a.towers] : []), ...(a.siegeWalls ? [a.siegeWalls] : []), ...(a.heal ? [a.heal] : [])];
    for (const v of nums) assert.ok(T.autoTxt.includes(pct(v)), `${id}: ${pct(v)} staat in de tekst (${T.autoTxt})`);
    assert.ok(nums.length || a.wall || a.rams || id === 'catapult', `${id}: doet iets in een automatische slag`);
  }
});

test('Academie: in een automatische slag helpt het onderzoek aanvaller en verdediger', () => {
  // flankrit (aanval) helpt nu ook de verdediger
  const cav = [{ key: 'home', units: { knight: 40 } }];
  const d0 = resolveBattle({ attUnits: { sword: 100 }, groups: cav });
  const d1 = resolveBattle({ attUnits: { sword: 100 }, groups: cav, defTech: { flank: 1 } });
  assert.ok(Math.abs(d1.D / d0.D - 1.1) < 1e-3, 'flankrit: verdedigende ruiterij 10% sterker');
  // schildmuur (verdediging) helpt nu ook de aanvaller tegen schutters, en tegen de torens
  const arch = [{ key: 'home', units: { archer: 60 } }];
  const sh = (o) => resolveBattle({ attUnits: { sword: 80 }, groups: arch, ...o });
  assert.ok(Math.abs(sh({ attTech: { shieldwall: 1 } }).A / sh({}).A - 1.3) < 1e-3, 'schildmuur: aanvallend voetvolk 30% sterker tegen enkel schutters');
  // met torens erbij: de 30% telt enkel tegen de schutters; de torens zelf doen apart minder
  const a0 = sh({ towerDef: 200 }); const a1 = sh({ towerDef: 200, attTech: { shieldwall: 1 } });
  assert.ok(a1.A > a0.A * 1.2 && a1.A < a0.A * 1.3, 'schildmuur met torens: het voordeel telt enkel tegen de schutters');
  assert.ok(a1.D < a0.D, 'schildmuur: de torens doen minder');
  // hoefijzers: ook iets in de automatische slag
  const h0 = resolveBattle({ attUnits: { knight: 50 }, groups: arch });
  const h1 = resolveBattle({ attUnits: { knight: 50 }, groups: arch, attTech: { horseshoes: 1 } });
  assert.ok(Math.abs(h1.A / h0.A - 1.05) < 1e-3);
  // vuurpijlen maken torens enkel zwakker als er schutters meevechten; brandende projectielen enkel met geschut
  const sw = (t) => resolveBattle({ attUnits: { sword: 80 }, groups: arch, towerDef: 200, attTech: t }).D;
  assert.equal(sw({ firearrows: 1 }), sw(null), 'vuurpijlen zonder schutters: de torens blijven even sterk');
  assert.equal(sw({ firestones: 1 }), sw(null), 'brandende projectielen zonder geschut: idem');
  const ar = (t) => resolveBattle({ attUnits: { archer: 80 }, groups: arch, towerDef: 200, attTech: t }).D;
  assert.ok(ar({ firearrows: 1 }) < ar(null));
  // belegeringstuig krijgt geen onderzoek (zoals in de live slag)
  const r0 = resolveBattle({ attUnits: { ram: 10 }, groups: arch });
  const r1 = resolveBattle({ attUnits: { ram: 10 }, groups: arch, attTech: { warcry: 1 } });
  assert.equal(r1.A, r0.A);
});

test('Academie: vuurpijlen, taxusboog, schildmuur, lansen en kokende pek in de live slag', () => {
  const mk = (techA, techD, att = { archer: 4 }, def = { sword: 4 }) => createBattle({
    kind: 'town', att, defGroups: [{ key: 'home', units: def }], town: siegeTown(), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0, techA, techD,
  });
  const a = mk(null, null); const b = mk({ firearrows: 1 }, null);
  const ua = a.units.find((u) => u.s === 0); const ub = b.units.find((u) => u.s === 0);
  const wa = a.walls.find((w) => w.g); const wb = b.walls.find((w) => w.g);
  assert.ok(FBT.damage(b, ub, wb) > FBT.damage(a, ua, wb) * 1.5, 'vuurpijlen: veel meer schade aan een poort');
  // schildmuur: zwaardvechters in linie krijgen minder schade van pijlen
  const c = mk(null, { shieldwall: 1 });
  const ea = a.units.find((u) => u.s === 1 && u.k === 'sword'); const ec = c.units.find((u) => u.s === 1 && u.k === 'sword');
  a.regs[ea.sq - 1].f = 'line'; c.regs[ec.sq - 1].f = 'line';
  const uc = c.units.find((u) => u.s === 0);
  assert.ok(Math.abs(FBT.damage(c, uc, ec) / FBT.damage(a, ua, ea) - TECH_LIVE.shield) < 1e-6);
  // lansen: een sterkere stormloop
  const d = mk(null, null, { knight: 2 }); const e = mk({ lances: 1 }, null, { knight: 2 });
  const kd = d.units.find((u) => u.s === 0); const ke = e.units.find((u) => u.s === 0);
  const td = d.units.find((u) => u.s === 1); const te = e.units.find((u) => u.s === 1);
  for (const [k, t] of [[kd, td], [ke, te]]) { k.x = t.x + 0.6; k.y = t.y; k.mv = 2; }
  assert.ok(FBT.damage(e, ke, te) > FBT.damage(d, kd, td) * 1.2);
  // hoefijzers: ruiterij sneller
  assert.equal(e.regs.find((r) => r.s === 0).sp, undefined);
  assert.equal(mk({ horseshoes: 1 }, null, { knight: 2 }).regs.find((r) => r.s === 0).sp, 1.1);
  // ijzerbeslag: poorten met meer levens
  const town = siegeTown(); town.tech = { ironbound: 1 };
  const f = createBattle({ kind: 'town', att: { sword: 2 }, defGroups: [{ key: 'home', units: {} }], town, townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0 });
  assert.ok(Math.abs(f.walls.find((w) => w.g).hp - a.walls.find((w) => w.g).hp * 1.5) <= 1);
});

test('Academie: kokende pek raakt wie aan de poort staat, en de slag blijft deterministisch', () => {
  const run = (techD, roundTrip) => {
    let st = createBattle({ kind: 'town', att: { sword: 20, ram: 2 }, defGroups: [{ key: 'home', units: { archer: 6 } }], town: siegeTown(), townId: 7, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0, techD, techA: { firearrows: 1, yew: 1, volley: 1, horseshoes: 1, lances: 1, flank: 1, shieldwall: 1, drill: 1, warcry: 1 } });
    for (let t = 0; t < 240000; t += 3000) { stepTo(st, t, 40); if (roundTrip) st = JSON.parse(JSON.stringify(st)); }
    return st;
  };
  const p = run({ pitch: 1 }, false);
  assert.ok(p.walls.some((w) => w.g && w.pt > 0), 'de pek werd gegoten');
  assert.deepEqual(JSON.parse(JSON.stringify(p)), run({ pitch: 1 }, true));
});

test('edelman: in het Adelshof, één tegelijk, 2 op niveau 1 en 3 vanaf niveau 2', () => {
  const s = bigTown(5);
  assert.match(cTrain(s, 'noble', 1), /Adelshof/);
  const c = addB(s, 'court', 1, 6, 1);
  assert.equal(cTrain(s, 'noble', 1), null);
  assert.match(cTrain(s, 'noble', 2), /één edelman/);
  s.units.noble = 1;
  assert.equal(cTrain(s, 'noble', 1), null, 'niveau 1: meteen 2 edelmannen');
  s.units.noble = 2;
  assert.match(cTrain(s, 'noble', 1), /verbeter je Adelshof/);
  c.level = 2;
  assert.equal(cTrain(s, 'noble', 1), null);
  assert.match(cTrain(s, 'noble', 1, 0, 1), /verbeter je Adelshof/, 'ook wie onderweg is, telt mee');
  c.level = 3;
  assert.match(cTrain(s, 'noble', 1, 0, 1), /3 edelmannen/, 'niveau 3: nog altijd 3');
  // trouw herstelt vanzelf, sneller met een kathedraal
  const t = bigTown(5); t.loy = 50;
  advance(t, 3600000, 1);
  assert.ok(Math.abs(loyOf(t) - (50 + LOYALTY.regen)) < 1e-6);
  addB(t, 'cathedral', 2, 7, 1);
  advance(t, 2 * 3600000, 1);
  assert.ok(Math.abs(loyOf(t) - (50 + LOYALTY.regen + LOYALTY.regen + 2)) < 1e-6);
  t.vas = { lord: 1, until: t.t + VASSAL.ms };
  const end = t.vas.until;
  advance(t, 3 * 3600000, 1);
  assert.ok(Math.abs(loyOf(t) - (50 + LOYALTY.regen * 2 + 2)) < 1e-6, 'een vazal herstelt niet');
  assert.ok(isVas(t, end - 1) && !isVas(t, end), 'een vazal is na 3 dagen vanzelf vrij');
  assert.equal(VASSAL.ms, 3 * 86400000);
  // het monument helpt ook: +0,5 per uur per niveau (naast de kathedraal)
  const m = bigTown(5);
  const r0 = loyaltyRegen(m);
  addB(m, 'monument', 4, 0, 0);
  assert.equal(loyaltyRegen(m), r0 + 4 * BLD.monument.loyalty);
  addB(m, 'cathedral', 3, 7, 1);
  assert.equal(loyaltyRegen(m), LOYALTY.regen + 3 * BLD.cathedral.loyalty + 4 * BLD.monument.loyalty);
});

test('edelmannen: één per aanval; de eerste aanval op een trouwe stad -50, daarna -30 (-35 met Adelshof 3)', () => {
  const att = (court) => ({ playerId: 7, name: 'Anna', townId: 70, town: 'Annastad', score: 100, court });
  const hit = (loy, nobles, court) => { const s = bigTown(5); if (loy < 100) s.loy = loy; const r = applyNobles(s, 0, nobles, att(court), 0); return { r, s }; };
  assert.deepEqual([LOYALTY.first, ...LOYALTY.hit], [50, 30, 30, 35]);
  assert.equal(LOYALTY.perAttack, 1);
  assert.deepEqual(BLD.court.nobles, [2, 3, 3]);
  let { r, s } = hit(100, 1, 1);
  assert.equal(r.after, 50); assert.ok(r.first && !r.conquered && s.loy === 50 && r.used === 1);
  // meer edelmannen in hetzelfde leger (een leger van vóór de regel) tellen niet: de trouw daalt één keer
  ({ r } = hit(100, 2, 1)); assert.equal(r.after, 50, 'Adelshof 1: 2 edelmannen in één aanval = nog altijd -50');
  assert.equal(r.nobles, 2); assert.equal(r.used, 1);
  ({ r, s } = hit(100, 3, 2)); assert.ok(!r.conquered && r.after === 50 && !s.vas, 'Adelshof 2: 3 edelmannen in één aanval = geen vazal');
  ({ r } = hit(99, 1, 1)); assert.equal(r.after, 69); assert.ok(!r.first, 'geen -50 als de trouw niet vol is');
  ({ r } = hit(99, 3, 2)); assert.equal(r.after, 69, 'niet vol: één keer -30');
  ({ r } = hit(50, 1, 3)); assert.equal(r.after, 15, 'Adelshof 3: -35');
  ({ r, s } = hit(20, 1, 1)); assert.ok(r.conquered && s.vas.lord === 7 && s.vas.until === VASSAL.ms && s.loy === 0, 'tot 0 = vazal (3 dagen)');
  // drie aparte aanvallen op een trouwe stad: 100 → 50 → 20 → 0
  s = bigTown(5);
  const steps = [1, 2, 3].map(() => applyNobles(s, 0, 1, att(1), 0));
  assert.deepEqual(steps.map((x) => x.after), [50, 20, 0]);
  assert.ok(steps[2].conquered && s.vas.lord === 7);
});

import { publicSummary } from '../public/shared/sim.js';

test('onrust: na een edelman herstelt de trouw 12 uur niet, een nieuwe edelman begint opnieuw', () => {
  const att = { playerId: 7, name: 'Anna', townId: 70, town: 'Annastad', score: 100, court: 1 };
  assert.equal(LOYALTY.unrestMs, 12 * 3600000);
  const s = bigTown(5);
  s.t = 0;
  const r = applyNobles(s, 0, 1, att, 0);
  assert.equal(r.after, 50);
  assert.equal(r.unrest, LOYALTY.unrestMs, 'in het rapport');
  assert.equal(s.unrest, LOYALTY.unrestMs);
  advance(s, 11 * 3600000, 1);
  assert.equal(loyOf(s), 50, 'na 11 uur nog altijd 50');
  advance(s, 14 * 3600000, 1);
  assert.ok(Math.abs(loyOf(s) - (50 + 2 * loyaltyRegen(s))) < 1e-6, 'pas na 12 uur herstelt ze (2 uur herstel)');
  assert.equal(s.unrest, undefined, 'onrust voorbij');
  // een nieuwe edelman tijdens de onrust: de 12 uur beginnen opnieuw
  const s2 = bigTown(5);
  s2.t = 0;
  applyNobles(s2, 0, 1, att, 0);
  advance(s2, 10 * 3600000, 1);
  applyNobles(s2, 10 * 3600000, 1, att, 0);
  assert.equal(s2.loy, 20);
  advance(s2, 21 * 3600000, 1);
  assert.equal(loyOf(s2), 20, 'nog 1 uur onrust');
  advance(s2, 23 * 3600000, 1);
  assert.ok(Math.abs(loyOf(s2) - (20 + loyaltyRegen(s2))) < 1e-6);
  // onderworpen: geen onrust (een vazal herstelt sowieso niet)
  const s3 = bigTown(5);
  s3.loy = 20;
  const r3 = applyNobles(s3, 0, 1, { ...att, court: 2 }, 0);
  assert.ok(r3.conquered && !r3.unrest && s3.unrest === undefined);
  // de kaart ziet het ook
  assert.equal(publicSummary(s2).unrest, 0, 'voorbij = 0');
  const s4 = bigTown(5); s4.t = 0; applyNobles(s4, 0, 1, att, 0);
  assert.equal(publicSummary(s4).unrest, LOYALTY.unrestMs);
});

test('vazallen: wie de trouw op 0 brengt, wint; schatting, geen aanvallen op de clan van de heer, geen losgeld of einde, bevrijding', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const realNow = Date.now;
  let clock = realNow();
  Date.now = () => clock;
  try {
    const call = async (method, path, body, cookie) => {
      const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
      if (cookie) headers.cookie = cookie;
      const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
      let data = null; try { data = await res.json(); } catch { data = null; }
      return { status: res.status, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
    };
    assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, bots: 0, seed: 11 })).status, 200);
    const reg = async (name) => (await call('POST', '/register', { name, password: 'geheim123', civ: 'greek' })).cookie;
    const A = await reg('Anna'); const B = await reg('Bert'); const C = await reg('Cees'); const D = await reg('Dirk'); const E = await reg('Eva');
    const sql = (q, ...v) => db.raw.prepare(q).run(...v);
    const get = (q, ...v) => db.raw.prepare(q).get(...v);
    const town = (n) => get('SELECT t.id, t.state, p.id AS pid, p.team_id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
    sql('UPDATE world SET start_at = ?', clock - 5 * 86400000);
    sql('UPDATE players SET created_at = ?', clock - 4 * 86400000);
    // Anna en Eva: Kroon, Adelshof, een groot leger en edelmannen; Bert: Gilden met een monument (genoeg punten); Cees zit in Berts clan
    const put = (n, fn) => { const r = town(n); const s = JSON.parse(r.state); fn(s); sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), r.id); };
    put('Anna', (s) => { s.buildings[0].level = 5; s.buildings.push({ id: 90, type: 'court', x: 1, y: 1, level: 3 }); s.units = { knight: 400, noble: 3 }; });
    put('Eva', (s) => { s.buildings[0].level = 5; s.buildings.push({ id: 90, type: 'court', x: 1, y: 1, level: 1 }); s.units = { knight: 400, noble: 2 }; });
    put('Bert', (s) => { s.buildings[0].level = 4; s.buildings.push({ id: 90, type: 'monument', x: 1, y: 1, level: 2 }); s.units = { spear: 5 }; s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 }; s.villagers = { idle: 0, food: 20, wood: 20, stone: 10, gold: 10 }; });
    put('Cees', (s) => { s.buildings[0].level = 5; s.units = { knight: 900 }; });
    sql('UPDATE players SET team_id = ? WHERE name = ?', town('Bert').team_id, 'Cees');
    const bert = town('Bert').id; const anna = town('Anna').id; const eva = town('Eva').id;
    // legers laten aankomen; Dirk kijkt toe (wie meevecht is niet online: dan een automatische slag)
    const land = async () => { sql("UPDATE marches SET arrive_at = ? WHERE status IN ('out', 'back')", clock - 1); sql("UPDATE players SET last_seen = 0 WHERE name != 'Dirk'"); clock += 1000; await call('GET', '/state', null, D); };
    const attack = async (units, cookie = A, target = bert) => call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: target, units }, cookie);

    // 1. Eva (Adelshof 1): 2 edelmannen in één aanval mag niet (één per aanval); twee aparte aanvallen: -50 (volle trouw), dan -30 → 20
    clock += 120000; // niemand meer online: automatische slag
    assert.match((await attack({ knight: 100, noble: 2 }, E)).data.error, /één edelman per aanval/);
    assert.equal((await attack({ knight: 100, noble: 1 }, E)).status, 200);
    await land();
    assert.equal(JSON.parse(town('Bert').state).loy, 50);
    let rep = JSON.parse(get("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC", town('Eva').pid).data);
    assert.equal(rep.noble.after, 50);
    assert.ok(rep.noble.first, 'de eerste edelman deed -50');
    await land(); // terug naar huis
    assert.equal(JSON.parse(town('Eva').state).units.noble, 2, 'de edelman overleefde de overwinning en is weer thuis');
    assert.equal((await attack({ knight: 100, noble: 1 }, E)).status, 200);
    await land();
    assert.equal(JSON.parse(town('Bert').state).loy, 20);
    rep = JSON.parse(get("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC", town('Eva').pid).data);
    assert.ok(!rep.noble.first && rep.noble.before === 50 && rep.noble.after === 20, 'de tweede aanval: -30');
    assert.equal(get('SELECT COUNT(*) AS c FROM vassals').c, 0);
    await land(); // terug naar huis
    // 2. Anna komt als laatste met één edelman (-35): zij brengt de trouw op 0, dus Bert wordt háár vazal
    assert.equal((await attack({ knight: 200, noble: 1 })).status, 200);
    await land();
    const v = get('SELECT * FROM vassals WHERE town_id = ?', bert);
    assert.ok(v && v.lord_player === town('Anna').pid, 'Bert is vazal van Anna');
    assert.equal(v.until, v.since + VASSAL.ms, 'vazal voor 3 dagen');
    assert.equal(JSON.parse(town('Bert').state).vas.lord, town('Anna').pid);
    assert.match(get("SELECT title FROM reports WHERE player_id = ? ORDER BY id DESC", town('Bert').pid).title, /vazal van Anna/);
    await land();
    // 3. heer en vazal vallen elkaar niet aan; de vazal ook geen clanlid van zijn heer
    assert.match((await attack({ knight: 10 })).data.error, /je vazal/);
    assert.match((await attack({ knight: 1 }, B, anna)).data.error, /heer niet aanvallen/);
    sql('UPDATE players SET team_id = ? WHERE name = ?', town('Anna').team_id, 'Eva');
    assert.match((await attack({ knight: 1 }, B, eva)).data.error, /clanlid van je heer/);
    assert.match((await call('POST', '/march', { kind: 'scout', targetKind: 'town', targetId: eva, units: { scout: 1 } }, B)).data.error, /clanlid van je heer/);
    // en vrijkopen kan niet meer
    assert.notEqual((await call('POST', '/vassal/ransom', {}, B)).status, 200);
    // 4. kaart en ranglijst
    const map = await call('GET', '/map', null, A);
    assert.equal(map.data.towns.find((t) => t.id === bert).vassal.lname, 'Anna');
    const lb = await call('GET', '/leaderboard', null, A);
    assert.ok(lb.data.players.find((p) => p.name === 'Anna').vassalPts > 0);
    assert.equal(lb.data.players.find((p) => p.name === 'Bert').lord, 'Anna');
    const st = await call('GET', '/state', null, A);
    assert.equal(st.data.vassals.length, 1);
    // 5. schatting: na 6 uur vertrekt een karavaan van Bert naar Anna met de helft van zijn productie
    clock += VASSAL.tributeMs + 1000;
    await call('GET', '/state', null, D);
    const tr = get("SELECT * FROM marches WHERE kind = 'tribute'");
    assert.ok(tr && tr.from_town === bert && tr.target_id === anna, 'schatting onderweg');
    const want = rateOf(JSON.parse(town('Bert').state), 1).food * (VASSAL.tributeMs / 3600000) * 0.5;
    assert.ok(Math.abs(JSON.parse(tr.res).food - want) <= 1, `de helft van de productie (${JSON.parse(tr.res).food} ~ ${want})`);
    await land();
    assert.match(get("SELECT title FROM reports WHERE player_id = ? ORDER BY id DESC", town('Anna').pid).title, /Schatting van Bert/);
    // na 2 dagen is Bert nog vazal (vrij na 3 dagen, of eerder door een clanlid)
    clock += 2 * 86400000;
    await call('GET', '/state', null, D);
    await call('GET', '/state', null, D);
    assert.equal(get('SELECT COUNT(*) AS c FROM vassals').c, 1, 'na 2 dagen nog vazal');
    await land();
    // 6. bevrijding: Cees (Berts clan) wint een aanval op Anna
    sql("UPDATE towns SET state = json_set(state, '$.units', json('{\"spear\":5}')) WHERE id = ?", anna);
    assert.equal((await attack({ knight: 600 }, C, anna)).status, 200);
    await land();
    assert.equal(get('SELECT COUNT(*) AS c FROM vassals').c, 0, 'Bert is bevrijd');
    const bs = JSON.parse(town('Bert').state);
    assert.ok(!bs.vas && bs.loyShield > clock, 'en beschermd tegen edelmannen');
    await land();
    // 7. beschermd: edelmannen doen niets
    put('Anna', (s) => { s.units = { knight: 400, noble: 3 }; });
    assert.equal((await attack({ knight: 200, noble: 1 })).status, 200);
    await land();
    rep = JSON.parse(get("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC", town('Anna').pid).data);
    assert.match(rep.noble.blocked, /bevrijd/);
    assert.equal(get('SELECT COUNT(*) AS c FROM vassals').c, 0);
    await land();
    // 8. na de bescherming (trouw is weer vol): 3 edelmannen in één aanval mag niet; 3 aparte aanvallen die samen aankomen
    //    (Adelshof 3: -50, -35, -35) = vazal
    clock += LOYALTY.shieldMs + 1000;
    assert.equal((await attack({ knight: 200, noble: 3 })).status, 400);
    for (let i = 0; i < 3; i++) assert.equal((await attack({ knight: 100, noble: 1 })).status, 200);
    await land();
    await call('GET', '/state', null, D); // (hooguit zoveel aankomsten per verzoek)
    assert.equal(JSON.parse(town('Bert').state).loy, 0);
    assert.equal(get('SELECT COUNT(*) AS c FROM vassals').c, 1);
    const last3 = get("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC LIMIT 3", town('Anna').pid);
    assert.ok(JSON.parse(last3.data).noble.conquered, 'de derde aanval maakte Bert vazal');
    // 9. na 3 dagen vanzelf vrij (met een rapport en de gewone bescherming)
    clock += VASSAL.ms + 1000;
    for (let i = 0; i < 3; i++) await call('GET', '/state', null, D);
    assert.equal(get('SELECT COUNT(*) AS c FROM vassals').c, 0, 'na 3 dagen vrij');
    const bs2 = JSON.parse(town('Bert').state);
    assert.ok(!bs2.vas && bs2.loyShield > clock, 'vrij en beschermd');
    assert.match(get("SELECT title FROM reports WHERE player_id = ? ORDER BY id DESC", town('Bert').pid).title, /weer vrij/);
  } finally {
    Date.now = realNow;
  }
});

test('edelman: werkt ook tegen een veel kleinere stad (geen grens op de punten)', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const realNow = Date.now;
  let clock = realNow();
  Date.now = () => clock;
  try {
    const call = async (method, path, body, cookie) => {
      const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
      if (cookie) headers.cookie = cookie;
      const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
      let data = null; try { data = await res.json(); } catch { data = null; }
      return { status: res.status, data };
    };
    assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, bots: 0, seed: 11 })).status, 200);
    const reg = async (name) => (await handle({ request: new Request('http://x/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, password: 'geheim123', civ: 'greek' }) }), env })).headers.get('set-cookie').split(';')[0];
    const A = await reg('Anna'); await reg('Bert'); const D = await reg('Dirk');
    const sql = (q, ...v) => db.raw.prepare(q).run(...v);
    const get = (q, ...v) => db.raw.prepare(q).get(...v);
    const town = (n) => get('SELECT t.id, t.state, p.id AS pid FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
    const put = (n, fn) => { const r = town(n); const s = JSON.parse(r.state); fn(s); sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), r.id); };
    sql('UPDATE world SET start_at = ?', clock - 5 * 86400000);
    sql('UPDATE players SET created_at = ?', clock - 4 * 86400000);
    // Anna: Kroon, Adelshof, 400 ridders thuis die blijven en 300 + een edelman die gaan
    put('Anna', (s) => { s.buildings[0].level = 5; s.buildings.push({ id: 90, type: 'court', x: 1, y: 1, level: 1 }); s.units = { knight: 700, noble: 1 }; });
    const annaAfter = townScore({ ...JSON.parse(town('Anna').state), units: { knight: 400 } });
    // Bert: een kleine stad zonder troepen (vroeger te klein voor edelmannen: minder dan 45% van Anna)
    put('Bert', (s) => { s.units = {}; });
    const bare = townScore(JSON.parse(town('Bert').state));
    assert.ok(bare < annaAfter * 0.2, `Bert is veel kleiner (${bare} tegen ${annaAfter})`);
    clock += 120000; // niemand online: automatische slag
    assert.equal((await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert').id, units: { knight: 300, noble: 1 } }, A)).status, 200);
    sql("UPDATE marches SET arrive_at = ? WHERE status = 'out'", clock - 1);
    sql("UPDATE players SET last_seen = 0 WHERE name != 'Dirk'");
    clock += 1000;
    await call('GET', '/state', null, D);
    const rep = JSON.parse(get("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC", town('Anna').pid).data);
    assert.ok(rep.attWins, 'Anna wint');
    assert.ok(!rep.noble.blocked, `niet tegengehouden (${rep.noble.blocked})`);
    assert.equal(rep.noble.after, 50);
    assert.equal(JSON.parse(town('Bert').state).loy, 50);
  } finally {
    Date.now = realNow;
  }
});

test('eenmalig: de trouw rechtzetten na een edelman die niets deed (MyHeroic tegen Brabantse Wacht)', async () => {
  const { runOneOff, ONE_OFF } = await import('../functions/lib/relocate.js');
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const realNow = Date.now;
  let clock = Date.UTC(2026, 11, 6, 9, 0);
  Date.now = () => clock;
  try {
    const call = async (method, path, body, cookie) => {
      const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
      if (cookie) headers.cookie = cookie;
      const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
      let data = null; try { data = await res.json(); } catch { data = null; }
      return { status: res.status, data };
    };
    assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, bots: 0, seed: 11 })).status, 200);
    const reg = async (name) => (await handle({ request: new Request('http://x/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, password: 'geheim123', civ: 'greek' }) }), env })).headers.get('set-cookie').split(';')[0];
    const M = await reg('MyHeroic'); await reg('Hertog Jan'); const D = await reg('Dirk');
    const sql = (q, ...v) => db.raw.prepare(q).run(...v);
    const get = (q, ...v) => db.raw.prepare(q).get(...v);
    const town = (n) => get('SELECT t.id, t.state, p.id AS pid FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
    const put = (n, fn) => { const r = town(n); const s = JSON.parse(r.state); fn(s); sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), r.id); };
    sql('UPDATE world SET start_at = ?', clock - 5 * 86400000);
    sql('UPDATE players SET created_at = ?', clock - 4 * 86400000);
    sql("UPDATE towns SET name = 'Brabantse Wacht' WHERE id = ?", town('Hertog Jan').id);
    put('MyHeroic', (s) => { s.buildings[0].level = 5; s.buildings.push({ id: 90, type: 'court', x: 1, y: 1, level: 1 }); s.units = { knight: 3000, noble: 1 }; });
    put('Hertog Jan', (s) => { s.units = { spear: 5 }; });
    // de aanval: gewonnen, de edelman overleeft, maar de stad is (volgens de 45%-regel) te klein
    clock += 120000;
    assert.equal((await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Hertog Jan').id, units: { knight: 100, noble: 1 } }, M)).status, 200);
    sql("UPDATE marches SET arrive_at = ? WHERE status = 'out'", clock - 1);
    sql("UPDATE players SET last_seen = 0 WHERE name != 'Dirk'");
    clock += 1000;
    await call('GET', '/state', null, D);
    const rep = JSON.parse(get("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC", town('MyHeroic').pid).data);
    assert.ok(rep.attWins && !rep.attLost.noble, 'gewonnen, de edelman overleeft');
    // de 45%-regel bestaat niet meer (7/12): zet het rapport en de stad terug zoals ze toen waren (zoals in het rapport van de gebruiker)
    sql("UPDATE reports SET data = json_set(data, '$.noble', json(?)) WHERE id = (SELECT MAX(id) FROM reports WHERE player_id = ? AND kind = 'attack')",
      JSON.stringify({ nobles: 1, before: 100, after: 100, blocked: 'Deze stad is veel kleiner dan de jouwe: daar doen edelmannen niets.' }), town('MyHeroic').pid);
    put('Hertog Jan', (s) => { delete s.loy; delete s.unrest; });
    assert.equal(JSON.parse(town('Hertog Jan').state).loy, undefined, 'trouw nog 100');
    sql("UPDATE players SET bot = 1 WHERE name = 'Hertog Jan'"); // (pas nu: zonder bots in de wereld haalt het spel hem anders weg)
    // de eenmalige opdracht, 2 uur later: -50 toen, daarna 2 uur herstel
    const job = ONE_OFF.find((j) => j.key === 'noble-fix-brabantse-wacht-1');
    assert.deepEqual(job.nobleFix, { attacker: 'MyHeroic', town: 'Brabantse Wacht', since: Date.UTC(2026, 11, 3) });
    clock += 2 * 3600000;
    const world = get('SELECT * FROM world');
    const done = await runOneOff(db, world, clock, [job]);
    assert.equal(done.length, 1);
    const want = 50 + LOYALTY.regen * 2 * world.speed;
    assert.equal(done[0].r.then, 50);
    assert.equal(done[0].r.now, Math.floor(want));
    assert.ok(Math.abs(JSON.parse(town('Hertog Jan').state).loy - want) < 0.01, 'trouw rechtgezet (met het herstel sinds de aanval)');
    const info = get("SELECT title, data FROM reports WHERE player_id = ? ORDER BY id DESC", town('MyHeroic').pid);
    assert.match(info.title, /Rechtgezet: trouw van Brabantse Wacht/);
    assert.match(JSON.parse(info.data).text, /van 100 naar 50/);
    assert.equal(get("SELECT COUNT(*) AS c FROM reports WHERE player_id = ? AND kind = 'info'", town('Hertog Jan').pid).c, 0, 'een bot krijgt geen bericht');
    // één keer: een tweede tik doet niets meer
    assert.equal((await runOneOff(db, world, clock + 60000, [job])).length, 0);
    // een aanval waarbij de trouw wel zakte, of een stad die nu vazal is: niets te doen
    const again = { ...job, key: 'test-2' };
    sql("UPDATE reports SET data = json_set(data, '$.noble.blocked', NULL) WHERE id = (SELECT MAX(id) FROM reports WHERE player_id = ? AND kind = 'attack')", town('MyHeroic').pid);
    assert.match((await runOneOff(db, world, clock + 120000, [again]))[0].r.skipped, /zakte de trouw wel/);
    const note = get("SELECT title, data FROM reports WHERE player_id = ? ORDER BY id DESC", town('MyHeroic').pid);
    assert.match(note.title, /Nagekeken: trouw van Brabantse Wacht/, 'de aanvaller hoort ook waarom het niet kon');
    sql("UPDATE reports SET data = json_set(data, '$.noble.blocked', 'Deze stad is net bevrijd en nog beschermd tegen edelmannen.') WHERE id = (SELECT MAX(id) FROM reports WHERE player_id = ? AND kind = 'attack')", town('MyHeroic').pid);
    assert.match((await runOneOff(db, world, clock + 180000, [{ ...job, key: 'test-3' }]))[0].r.skipped, /terecht.*bevrijd/, 'een terechte reden blijft');
    sql("UPDATE reports SET data = json_set(data, '$.noble.blocked', 'Deze stad is veel kleiner dan de jouwe: daar doen edelmannen niets.') WHERE id = (SELECT MAX(id) FROM reports WHERE player_id = ? AND kind = 'attack')", town('MyHeroic').pid);
    assert.match((await runOneOff(db, world, clock + 70 * 3600000, [{ ...job, key: 'test-5' }]))[0].r.skipped, /al volledig hersteld/, 'na lange tijd: niets meer te doen');
    assert.match((await runOneOff(db, world, clock, [{ ...job, key: 'test-4', nobleFix: { ...job.nobleFix, town: 'Nergens' } }]))[0].r.skipped, /niet gevonden/);
    // daarna gevraagd: de trouw gewoon op 50 (zonder herstel), met een bericht aan MyHeroic; nooit omhoog; één keer
    const set = ONE_OFF.find((j) => j.key === 'noble-fix-brabantse-wacht-2');
    assert.deepEqual(set.setLoyalty, { town: 'Brabantse Wacht', value: 50, tell: 'MyHeroic' });
    const r50 = await runOneOff(db, world, clock + 3 * 3600000, [set]);
    assert.equal(r50[0].r.now, 50);
    assert.equal(JSON.parse(town('Hertog Jan').state).loy, 50);
    assert.match(get("SELECT title FROM reports WHERE player_id = ? ORDER BY id DESC", town('MyHeroic').pid).title, /trouw van Brabantse Wacht is 50/);
    assert.equal((await runOneOff(db, world, clock + 3 * 3600000 + 60000, [set])).length, 0);
    put('Hertog Jan', (s) => { s.loy = 30; });
    assert.match((await runOneOff(db, world, clock + 3 * 3600000, [{ ...set, key: 'test-6' }]))[0].r.skipped, /lager/, 'nooit omhoog');
    // daarna de regel 'onrust': weer op 50, en geen herstel tot 12 uur na de aanval
    const calm = ONE_OFF.find((j) => j.key === 'noble-fix-brabantse-wacht-3');
    assert.deepEqual(calm.setLoyalty.unrestOf, { attacker: 'MyHeroic', since: Date.UTC(2026, 11, 3) });
    put('Hertog Jan', (s) => { s.loy = 61; });
    const atk = get("SELECT MAX(created_at) AS t FROM reports WHERE player_id = ? AND kind = 'attack'", town('MyHeroic').pid).t;
    const r3 = await runOneOff(db, world, clock + 3 * 3600000, [calm]);
    assert.equal(r3[0].r.now, 50);
    const hs = JSON.parse(town('Hertog Jan').state);
    assert.equal(hs.loy, 50);
    assert.equal(hs.unrest, atk + LOYALTY.unrestMs, 'onrust tot 12 uur na de aanval');
    assert.match(JSON.parse(get("SELECT data FROM reports WHERE player_id = ? ORDER BY id DESC", town('MyHeroic').pid).data).text, /12 uur onrust.*nog ±7 uur/);
  } finally {
    Date.now = realNow;
  }
});

test('eenmalig: Brabantse Wacht (Hertog Jan) alsnog vazal van MyHeroic', async () => {
  const { runOneOff, ONE_OFF } = await import('../functions/lib/relocate.js');
  const { VASSAL } = await import('../public/shared/rules.js');
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const realNow = Date.now;
  let clock = Date.UTC(2026, 11, 7, 12, 0);
  Date.now = () => clock;
  try {
    const call = async (method, path, body, cookie) => {
      const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
      if (cookie) headers.cookie = cookie;
      const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
      let data = null; try { data = await res.json(); } catch { data = null; }
      return { status: res.status, data };
    };
    assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, bots: 0, seed: 11 })).status, 200);
    const reg = async (name) => (await handle({ request: new Request('http://x/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, password: 'geheim123', civ: 'greek' }) }), env })).headers.get('set-cookie').split(';')[0];
    const M = await reg('MyHeroic'); await reg('Hertog Jan'); await reg('Eva');
    const sql = (q, ...v) => db.raw.prepare(q).run(...v);
    const get = (q, ...v) => db.raw.prepare(q).get(...v);
    const town = (n) => get('SELECT t.id, t.name, t.state, p.id AS pid FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
    sql("UPDATE towns SET name = 'Brabantse Wacht' WHERE id = ?", town('Hertog Jan').id);
    const put = (n, fn) => { const r = town(n); const s = JSON.parse(r.state); fn(s); sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), r.id); };
    put('Hertog Jan', (s) => { s.loy = 50; s.unrest = clock + 3600000; });
    sql("UPDATE players SET bot = 1 WHERE name = 'Hertog Jan'");
    const world = get('SELECT * FROM world');
    const job = ONE_OFF.find((j) => j.key === 'vassal-brabantse-wacht-1');
    assert.deepEqual(job.vassal, { town: 'Brabantse Wacht', lord: 'MyHeroic' });
    const done = await runOneOff(db, world, clock, [job]);
    assert.equal(done.length, 1);
    assert.ok(!done[0].r.skipped, JSON.stringify(done[0].r));
    const hs = JSON.parse(town('Hertog Jan').state);
    assert.equal(hs.vas.lord, town('MyHeroic').pid);
    assert.equal(hs.vas.ltown, town('MyHeroic').id);
    assert.equal(hs.vas.until, clock + VASSAL.ms, '3 dagen vazal');
    assert.equal(hs.loy, 0);
    assert.equal(hs.unrest, undefined);
    const row = get('SELECT * FROM vassals WHERE town_id = ?', town('Hertog Jan').id);
    assert.equal(row.lord_player, town('MyHeroic').pid);
    assert.equal(row.until, clock + VASSAL.ms);
    assert.equal(row.next_tribute, clock + VASSAL.tributeMs);
    assert.match(get("SELECT title FROM reports WHERE player_id = ? ORDER BY id DESC", town('MyHeroic').pid).title, /Brabantse Wacht is nu je vazal/);
    assert.equal(get("SELECT COUNT(*) AS c FROM reports WHERE player_id = ? AND kind = 'info'", town('Hertog Jan').pid).c, 0, 'een bot krijgt geen bericht');
    // één keer; en een stad die al vazal is (van wie ook), wordt niet overgenomen
    assert.equal((await runOneOff(db, world, clock + 60000, [job])).length, 0);
    const other = { key: 'test-other', vassal: { town: 'Brabantse Wacht', lord: 'Eva' } };
    assert.match((await runOneOff(db, world, clock + 60000, [other]))[0].r.skipped, /al vazal van MyHeroic/);
    assert.match((await runOneOff(db, world, clock, [{ key: 'test-x', vassal: { town: 'Nergens', lord: 'MyHeroic' } }]))[0].r.skipped, /niet gevonden/);
    // in het spel: MyHeroic ziet zijn vazal (als laatste: zonder bots in de wereld haalt het spel Hertog Jan daarna weg)
    const st = await call('GET', '/state', null, M);
    assert.equal(st.status, 200);
    assert.equal((st.data.vassals || []).length, 1);
  } finally {
    Date.now = realNow;
  }
});

test('verzendvenster: met een edelman zie je vooraf of hij de trouw verlaagt (zelfde regels als de server)', async () => {
  const { nobleWhy, sendSummaryHtml } = await import('../public/js/ui.js');
  const live = bigTown(5);
  live.buildings.push({ id: 90, type: 'court', x: 6, y: 6, level: 1 });
  live.units = { knight: 300, noble: 2 };
  const now = 1e12;
  const score = townScore(live);
  // een stad die veel kleiner is dan de jouwe: edelmannen werken er toch (geen grens op de punten meer)
  const t = { id: 2, name: 'Brabantse Wacht', x: 5, y: 5, score: Math.ceil(score * 0.1), loyalty: 100, shield: 0, vassal: null };
  const app = { now: () => now, live, map: { towns: [t] }, data: { town: { id: 1, x: 0, y: 0 }, me: { peaceEnd: 0 }, world: { speed: 1 }, vassals: [] } };
  assert.equal(nobleWhy(app, t), null);
  const sum = (units) => sendSummaryHtml(app, live, { kind: 'town', id: 2, x: 5, y: 5 }, 'attack', units, {});
  // het verzendvenster rekent met je onderzoek, zoals de slag en de server: aanvalskracht en (hoefijzers) reistijd
  const plain = sum({ knight: 300 });
  live.tech = { lances: 1 }; assert.match(sum({ knight: 300 }), new RegExp(`Aanvalskracht <b>${(300 * 70 * 1.1).toLocaleString('nl-BE').replace(/\W/g, '.')}</b>`));
  live.tech = { horseshoes: 1 }; assert.notEqual(/Reistijd <b>(.*?)<\/b>/.exec(sum({ knight: 300 }))[1], /Reistijd <b>(.*?)<\/b>/.exec(plain)[1]);
  delete live.tech;
  // twee edelmannen in één aanval: waarschuwing (de server weigert), en de trouw daalt maar één keer
  assert.match(sum({ knight: 300, noble: 2 }), /Eén edelman per aanval/);
  assert.match(sum({ knight: 300, noble: 2 }), /Trouw van Brabantse Wacht: <b>100<\/b> → <b>50<\/b>/);
  assert.doesNotMatch(sum({ knight: 300, noble: 1 }), /Eén edelman per aanval/);
  assert.match(sum({ noble: 1 }), /Trouw van Brabantse Wacht: <b>100<\/b> → <b>50<\/b>/, 'ook met enkel de edelman');
  assert.match(sum({ noble: 1 }), /Edelmannen vechten niet mee: stuur ook soldaten/, 'enkel een edelman: waarschuwing');
  assert.doesNotMatch(sum({ knight: 300, noble: 1 }), /vechten niet mee/);
  // in het venster Vertrekken kan je hooguit één edelman kiezen
  const { sendHtml } = await import('../public/js/ui.js');
  const win = (kind) => sendHtml({ ...app, data: { ...app.data, team: { color: '#c33' } } }, live, { kind: 'town', id: 2, x: 5, y: 5, name: 'Brabantse Wacht' }, kind);
  live.units = { knight: 300, noble: 2 };
  assert.match(win('attack'), /max="1" value="0" data-send-unit="noble">\s*<button class="btn small" data-action="sendall" data-unit="noble" data-n="1">één<\/button>/);
  assert.match(win('support'), /max="2" value="0" data-send-unit="noble"/, 'als versterking mogen ze samen mee');
  live.units = { knight: 300, noble: 1 };
  assert.match(sum({ knight: 300, noble: 1 }), /100<\/b> → <b>50<\/b> als je leger wint \(verlies je, dan sneuvelt je edelman\); daarna 12 uur geen herstel/);
  assert.doesNotMatch(sum({ noble: 1 }), /kleiner/);
  assert.doesNotMatch(sum({ knight: 300 }), /edelm/i, 'zonder edelman geen uitleg');
  t.loyalty = 40;
  assert.match(sum({ knight: 300, noble: 1 }), /40<\/b> → <b>10<\/b>/);
  t.loyalty = 20;
  assert.match(sum({ knight: 300, noble: 1 }), /20<\/b> → <b>0<\/b> = je vazal/);
  t.shield = now + 1000;
  assert.match(sum({ knight: 300, noble: 1 }), /net bevrijd/);
  t.shield = 0; t.vassal = { lord: 9, lname: 'Eva', until: now + 1000 };
  assert.match(sum({ knight: 300, noble: 1 }), /al vazal/);
  t.vassal = null; app.data.vassals = [{}, {}];
  assert.match(sum({ knight: 300, noble: 1 }), /al 2 vazallen/);
});

test('verbeterpaneel toont voor elk gebouw wat het volgende niveau oplevert', async () => {
  const { gainsHtml } = await import('../public/js/ui.js');
  const { BUILDINGS } = await import('../public/shared/rules.js');
  const s = newTownState(0, 'greek');
  s.buildings.find((b) => b.type === 'tc').level = 2;
  s.villagers = { food: 9, wood: 10, stone: 2, gold: 2, idle: 3 };
  let id = 100;
  for (const t of Object.keys(BUILDINGS)) if (t !== 'tc' && t !== 'wall' && !BUILDINGS[t].gift) s.buildings.push({ id: id++, type: t, x: 0, y: 0, level: 1 });
  s.buildings.find((b) => b.type === 'wall').level = 1;
  s.walls = [1, 2, 3];
  const app = { data: { world: { speed: 1 }, awayPop: 0 } };
  for (const b of s.buildings) {
    const h = gainsHtml(app, s, b, b.level + 1);
    assert.match(h, /Wat levert het op\?/, b.type);
    assert.match(h, /Punten/, `${b.type}: punten`);
    assert.doesNotMatch(h, /NaN|undefined/, b.type);
  }
  const lumber = s.buildings.find((b) => b.type === 'lumber');
  assert.match(gainsHtml(app, s, lumber, 2), /Werkplekken hout.*10.*15/s);
  const house = s.buildings.find((b) => b.type === 'house');
  assert.match(gainsHtml(app, s, house, 2), new RegExp(`${popCap(s)}.*${popCap(s) + 5}`, 's'));
});

test("paneel toont 'Ook op deze plek' met de gebouwen achter het gekozen gebouw", async () => {
  const { alsoHereHtml } = await import('../public/js/ui.js');
  const s = newTownState(0, 'greek');
  const tc = s.buildings.find((b) => b.type === 'tc');
  s.buildings.push({ id: 90, type: 'house', x: 1, y: 1, level: 2 }, { id: 91, type: 'smithy', x: 3, y: 1, level: 0 });
  const app = { pickStack: [tc.id, 90, 91] };
  const h = alsoHereHtml(app, s, tc);
  assert.match(h, /Ook op deze plek/);
  assert.match(h, /data-action="pickBuilding" data-id="90">Huis <small>niv\. 2<\/small>/);
  assert.match(h, /data-id="91">Smidse<\/button>/);
  assert.doesNotMatch(h, new RegExp(`data-id="${tc.id}"`), 'niet het gekozen gebouw zelf');
  assert.equal(alsoHereHtml({ pickStack: [90, 91] }, s, tc), '', 'gekozen gebouw niet op die plek');
  assert.equal(alsoHereHtml({ pickStack: [tc.id] }, s, tc), '', 'maar één gebouw');
  assert.equal(alsoHereHtml({}, s, tc), '');
});

test('gebouwen verplaatsen: enkel naar vrije bouwgrond, het stadscentrum blijft staan', async () => {
  const { doMove, checkMove } = await import('../public/shared/sim.js');
  const s = newTownState(0);
  const tc = s.buildings.find((b) => b.type === 'tc');
  s.buildings.push({ id: 90, type: 'house', x: 1, y: 1, level: 1 }, { id: 91, type: 'farm', x: 3, y: 1, level: 1 });
  assert.match(checkMove(s, tc.id, 1, 9), /stadscentrum/);
  assert.match(checkMove(s, 90, 3, 1), /niet staan/, 'bezet door de boerderij');
  assert.match(checkMove(s, 90, tc.x, tc.y), /niet staan/, 'bezet door het stadscentrum');
  assert.match(checkMove(s, 90, 1, 1), /staat daar al/);
  assert.match(checkMove(s, 90, -40, -40), /niet staan/, 'buiten de bouwgrond');
  doMove(s, 90, 2, 1); // één tegel opschuiven over zijn eigen oude plek
  const h = s.buildings.find((b) => b.id === 90);
  assert.deepEqual([h.x, h.y], [2, 1]);
  assert.throws(() => doMove(s, 90, 3, 1), GameError);
  assert.equal(h.level, 1, 'niveau blijft');
});

test('muren en poorten verplaatsen', async () => {
  const { doMoveWalls, checkMoveWalls, wallRun } = await import('../public/shared/sim.js');
  const { tileIndex } = await import('../public/shared/territory.js');
  const s = newTownState(0);
  s.buildings.find((b) => b.type === 'wall').level = 1;
  s.buildings.push({ id: 90, type: 'house', x: 2, y: 4, level: 1 });
  const T = (i, j) => tileIndex(i, j);
  s.walls = [1, 2, 3, 6, 7, 8].map((i) => T(i, 2));
  s.gates = [T(4, 2), T(5, 2)];
  // het rechte stuk door (2, 2) = de hele rij met de poort erin
  assert.equal(wallRun(s, 2, 2).length, 8);
  // één muurstuk opschuiven
  doMoveWalls(s, [[1, 2]], 0, 1);
  assert.ok(s.walls.includes(T(1, 3)) && !s.walls.includes(T(1, 2)));
  // de poort twee tegels opschuiven: de oude opening wordt muur
  doMoveWalls(s, [[4, 2], [5, 2]], 2, 0);
  assert.deepEqual([...s.gates].sort((a, b) => a - b), [T(6, 2), T(7, 2)].sort((a, b) => a - b));
  assert.ok(s.walls.includes(T(4, 2)) && s.walls.includes(T(5, 2)));
  // een halve poort, op een gebouw, op een muur, of een poort zonder muur ernaast: niet
  assert.match(checkMoveWalls(s, [[6, 2]], 0, 1), /geheel/);
  assert.match(checkMoveWalls(s, [[2, 2]], 0, 2), /gebouw/);
  assert.match(checkMoveWalls(s, [[2, 2]], 1, 0), /al een muur/);
  assert.match(checkMoveWalls(s, [[6, 2], [7, 2]], 0, 2), /recht stuk muur/);
  // de hele rechte muur (met poort) één rij lager
  const run = wallRun(s, 3, 2);
  doMoveWalls(s, run, 0, -1);
  assert.ok(s.gates.includes(T(6, 1)) && s.gates.includes(T(7, 1)));
  assert.ok(run.every(([i]) => s.walls.includes(T(i, 1)) || s.gates.includes(T(i, 1))));
});

test('3D-gebouwen: elk model (elk volk, elk niveau) bouwt zonder fouten en met geldige ankerpunten', async () => {
  const { build } = await import('../public/js/models3d.js');
  const { BUILDINGS } = await import('../public/shared/rules.js');
  for (const civ of [null, 'egypt', 'greek', 'yamato', 'babylon', 'persia', 'chinese', 'turks', 'vikings']) {
    for (const t of Object.keys(BUILDINGS)) {
      if (t === 'wall') continue;
      for (let L = 1; L <= BUILDINGS[t].maxLevel; L++) {
        const sc = build(t, L, civ, 0);
        assert.ok(sc.prims.length > 0, `${civ} ${t} ${L}`);
        // de werker zet elk anker om naar schermpixels: een leeg anker liet het hele model mislukken (2D-terugval)
        for (const [k, a] of Object.entries(sc.anchors || {})) {
          assert.ok(Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), `${civ} ${t} ${L}: anker ${k}`);
        }
      }
    }
  }
});

test('3D-poortgebouw: elk niveau, elke richting en elke stand van de deuren; meer onderdelen per niveau', async () => {
  const { gateScene, GATE_STATES } = await import('../public/js/models3d.js');
  const parts = [];
  for (let L = 1; L <= 5; L++) {
    for (const ax of ['x', 'y']) {
      for (let st = 0; st <= GATE_STATES; st++) {
        const sc = gateScene({ level: L, ax, st });
        assert.ok(sc.prims.length > 20, `niveau ${L} ${ax} ${st}`);
        for (const [k, a] of Object.entries(sc.anchors || {})) assert.ok(Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), `anker ${k}`);
        for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `vorm met ongeldige maten (niveau ${L} ${ax} ${st})`);
      }
    }
    parts.push(gateScene({ level: L, ax: 'x', st: 0 }).prims.length);
  }
  // hout → met stenen voet en dakjes; steen → met borstwering en vaandels → met spitsen en goud
  assert.ok(parts[1] > parts[0] && parts[3] > parts[2] && parts[4] > parts[3], JSON.stringify(parts));
  // de deuren draaien echt open: andere vormen dan dicht
  const dicht = JSON.stringify(gateScene({ level: 3, ax: 'y', st: 0 }).prims.map((p) => p.bb));
  const open = JSON.stringify(gateScene({ level: 3, ax: 'y', st: GATE_STATES }).prims.map((p) => p.bb));
  assert.notEqual(dicht, open);
});

// Laden: index.html laadt alle scripts tegelijk (modulepreload) i.p.v. één na één via de imports.
// Komt er een module bij of valt er een weg, dan moet die lijst mee veranderen.
test('laden: index.html heeft een modulepreload voor precies alle modules van main.js', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const root = path.resolve('public');
  const deps = (f) => [...fs.readFileSync(f, 'utf8').matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gms)].map((m) => path.resolve(path.dirname(f), m[1]));
  const need = new Set(); const q = [path.join(root, 'js/main.js')];
  while (q.length) { const f = q.shift(); if (need.has(f)) continue; need.add(f); q.push(...deps(f)); }
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const have = new Set([...html.matchAll(/<link rel="modulepreload" href="\/([^"]+)">/g)].map((m) => path.join(root, m[1])));
  const missing = [...need].filter((f) => !have.has(f)).map((f) => path.relative(root, f));
  const extra = [...have].filter((f) => !need.has(f)).map((f) => path.relative(root, f));
  assert.deepEqual(missing, [], `ontbreekt in index.html: ${missing.join(', ')}`);
  assert.deepEqual(extra, [], `niet meer gebruikt: ${extra.join(', ')}`);
});

test('tabblad Mijn leger: soldaten per soort, thuis, in het veld, onderweg, elders (ook de heuvelstad) en in opleiding (geen dorpelingen)', async () => {
  const { armySummary, armyBarHtml } = await import('../public/js/ui.js');
  const s = newTownState(0, 'greek');
  s.units = { spear: 5, archer: 2 };
  s.field = [{ id: 1, units: { spear: 3 } }, { id: 2, units: { villager: 4 } }];
  s.queues = { barracks: [{ unit: 'spear', n: 4, done: 1 }], tc: [{ unit: 'villager', n: 2, done: 0 }] };
  const to = { kind: 'camp', id: 4, name: 'Roverskamp', x: 3, y: 3 };
  const data = {
    team: { color: '#c0392b' },
    marches: [{ id: 7, kind: 'attack', status: 'out', own: true, units: { archer: 6 }, to, departAt: 0, arriveAt: 5000 },
      { id: 8, kind: 'attack', status: 'out', own: false, units: { spear: 50 }, to, departAt: 0, arriveAt: 5000 },
      { id: 9, kind: 'trade', status: 'out', own: true, units: null, to, departAt: 0, arriveAt: 5000 }],
    mySupport: [{ id: 3, host: 'Burcht Bram', x: 1, y: 1, units: { knight: 2 } }],
    myHill: { id: 1, name: 'De Kroonheuvel', units: { archer: 3 } },
  };
  const rows = armySummary(s, data);
  assert.deepEqual(rows.map((r) => r.k), ['spear', 'archer', 'knight'], 'volgorde van ARMY_UNITS, geen dorpelingen');
  const spear = rows.find((r) => r.k === 'spear');
  assert.deepEqual([spear.home, spear.field, spear.away, spear.train, spear.total], [5, 3, 0, 3, 8], 'opleiding telt niet mee in het totaal');
  const archer = rows.find((r) => r.k === 'archer');
  assert.deepEqual([archer.home, archer.away, archer.total], [2, 9, 11], 'enkel eigen marsen, plus wie in de heuvelstad staat');
  assert.equal(rows.find((r) => r.k === 'knight').away, 2, 'gestationeerd bij een bondgenoot');
  const app = { data, now: () => 1000, canAct: true };
  const h = armyBarHtml(app, s);
  assert.match(h, />21</, 'totaal 8 + 11 + 2');
  assert.match(h, /<b>7<\/b>thuis/, 'thuis: 5 speer + 2 boog');
  assert.match(h, /<b>14<\/b>weg/, 'weg: 3 in het veld + 6 onderweg + 2 bij een bondgenoot + 3 in de heuvelstad');
  assert.doesNotMatch(h, /NaN|undefined/);
  assert.match(armyBarHtml({ data: { team: {}, marches: [] }, now: () => 0 }, newTownState(0, 'greek')), /nog geen soldaten/);
});

test('waar is je leger: elk leger dat niet thuis is, met de knop om het terug te halen', async () => {
  const { awayArmies, armyBarHtml, townOverviewHtml } = await import('../public/js/ui.js');
  const s = newTownState(0, 'greek');
  s.units = { spear: 4 };
  s.field = [{ id: 1, units: { spear: 3 } }, { id: 2, units: { villager: 4 } }, { id: 5, units: { archer: 2 }, pending: true, order: { type: 'home' }, t1: 9000 }];
  const now = 1000;
  const camp = { kind: 'camp', id: 4, name: 'Roverskamp', x: 3, y: 3 };
  const m = (id, kind, status, units, extra = {}) => ({ id, kind, status, own: true, units, to: camp, departAt: 0, arriveAt: 5000, ...extra });
  const data = {
    team: { color: '#c0392b' },
    marches: [
      m(1, 'attack', 'out', { sword: 10, rider: 6 }),
      m(2, 'attack', 'back', { sword: 4 }, { arriveAt: 3000 }),
      m(3, 'attack', 'battle', { spear: 2 }),
      m(4, 'scout', 'out', { scout: 2 }, { arriveAt: 500 }), // al aangekomen: niet meer terug te roepen
      m(6, 'trade', 'out', {}), // karavaan: geen troepen
      { ...m(7, 'attack', 'out', { spear: 50 }), own: false }, // van een clanlid
      m(8, 'intercept', 'out', { knight: 3 }, { to: { kind: 'march', id: 99, name: 'Open veld', x: 2, y: 2 }, fought: 0 }),
    ],
    mySupport: [{ id: 3, host: 'Burcht Bram', x: 1, y: 1, units: { knight: 2 } }],
    myHill: { id: 1, name: 'De Kroonheuvel', units: { archer: 3 } },
  };
  const app = { data, now: () => now, canAct: true };
  const list = awayArmies(app, s);
  const by = Object.fromEntries(list.map((a) => [a.key, a]));
  assert.deepEqual(list.map((a) => a.key), ['m4', 'm2', 'm1', 'm3', 'm8', 's3', 'hill', 'g1', 'g5'], 'marsen op aankomst, dan bondgenoot, heuvelstad, gebied (geen karavaan, geen dorpelingen, geen leger van een ander)');
  assert.deepEqual([by.m1.n, by.m1.act.action, by.m1.act.id, by.m1.dest], [16, 'turnback', 1, 'Roverskamp']);
  assert.equal(by.m2.act, null, 'al op de terugweg');
  assert.equal(by.m2.label, 'Op de terugweg');
  assert.equal(by.m3.act, null, 'midden in een veldslag');
  assert.equal(by.m4.act, null, 'al aangekomen');
  assert.deepEqual([by.m8.dest, by.m8.act.action], ['open veld', 'turnback'], 'tegemoet gaan kan je terugroepen');
  assert.deepEqual([by.s3.act.action, by.s3.act.id, by.s3.dest], ['recall', 3, 'Burcht Bram']);
  assert.deepEqual([by.hill.act.action, by.hill.n], ['hillRecall', 3]);
  assert.deepEqual([by.g1.act.action, by.g1.act.id, by.g1.act.label], ['fieldHome', 1, 'Naar huis']);
  assert.equal(by.g5.act, null, 'keert al terug naar huis');
  const bar = armyBarHtml(app, s);
  for (const [act, id] of [['turnback', 1], ['recall', 3], ['fieldHome', 1]]) assert.match(bar, new RegExp(`data-action="${act}" data-id="${id}"`));
  assert.match(bar, /data-action="hillRecall"/);
  assert.match(bar, /data-action="armyGo" data-what="march" data-id="1"/, 'tik op het kaartje = tonen waar');
  assert.doesNotMatch(bar, /NaN|undefined/);
  // stadsoverzicht: kaart Leger met thuis en weg en dezelfde knoppen (niet meer bij 'Versterkingen')
  const ov = townOverviewHtml({ ...app, data: { ...data, town: { name: 'Burcht', x: 0, y: 0 }, world: { speed: 1 }, supportHere: [] } }, s);
  assert.match(ov, /4 thuis<\/span> · <span class="ac-away">37 weg/);
  assert.match(ov, /data-action="recall" data-id="3"/);
  assert.match(ov, /data-action="hillRecall"/);
  assert.doesNotMatch(ov, /Versterking in je stad/, 'geen versterking van anderen: geen kaart');
  assert.doesNotMatch(ov, /NaN|undefined/);
});

test('troepen terughalen: venster om zelf te kiezen welke (bij een clanlid en uit de heuvelstad)', async () => {
  const { recallHtml, recallSummaryHtml, townOverviewHtml } = await import('../public/js/ui.js');
  const hill = { id: 1, name: 'De Kroonheuvel', x: 6, y: 8, bot: false, king: { id: 1 }, garrison: [{ player: 'Arend', playerId: 1, units: { archer: 3 } }] };
  const data = {
    town: { id: 1, x: 0, y: 0 }, me: { id: 1 }, world: { speed: 1 }, team: { color: '#c0392b' }, marches: [],
    mySupport: [{ id: 3, host: 'Burcht Bram', x: 3, y: 4, units: { knight: 2, spear: 5 } }],
    myHill: { id: 1, name: 'De Kroonheuvel', x: 6, y: 8, units: { archer: 3 } },
  };
  const app = { data, now: () => 0, canAct: true, map: { hill: { hill } } };
  const sup = recallHtml(app, { kind: 'support', id: 3 });
  assert.match(sup, /Burcht Bram/);
  assert.match(sup, /data-recall-unit="spear"[^>]*/);
  assert.match(sup, /max="5" value="0" data-recall-unit="spear"/, 'begint op 0: zelf kiezen');
  assert.match(sup, /max="2" value="0" data-recall-unit="knight"/);
  assert.match(sup, /data-action="recallUnit" data-unit="knight" data-n="2"/);
  assert.match(sup, /data-action="recallFill" data-all="1"/);
  assert.match(sup, /data-action="doRecall" data-kind="support" data-id="3"/);
  assert.doesNotMatch(sup, /NaN|undefined/);
  assert.match(recallSummaryHtml(app, { kind: 'support', id: 3 }, {}), /Kies welke troepen/);
  const sum = recallSummaryHtml(app, { kind: 'support', id: 3 }, { spear: 2 });
  assert.match(sum, /Naar huis <b>2<\/b>/);
  assert.match(sum, /Blijven <b>5<\/b>/, '3 speer + 2 ridders blijven');
  assert.match(sum, /Thuis over/);
  // heuvelstad: alles weg en niemand anders van de clan in de stad = waarschuwing
  const hh = recallHtml(app, { kind: 'hill' });
  assert.match(hh, /data-action="doRecall" data-kind="hill"/);
  assert.doesNotMatch(hh, /data-id=/);
  assert.match(recallSummaryHtml(app, { kind: 'hill' }, { archer: 3 }), /heuvelstad leeg/);
  assert.doesNotMatch(recallSummaryHtml(app, { kind: 'hill' }, { archer: 1 }), /heuvelstad leeg/);
  // al weg (andere peiling): geen lege rijen
  assert.match(recallHtml(app, { kind: 'support', id: 9 }), /geen troepen meer/);
  assert.match(recallHtml({ ...app, data: { ...data, myHill: null } }, { kind: 'hill' }), /geen troepen meer/);
  // de gastheer stuurt versterking van een ander terug: knop Terugsturen opent hetzelfde venster
  const s = newTownState(0, 'greek');
  const ov = townOverviewHtml({ ...app, data: { ...data, town: { name: 'Burcht', x: 0, y: 0 }, supportHere: [{ id: 7, player: 'Bram', units: { spear: 4 } }] } }, s);
  assert.match(ov, /data-action="sendBack" data-id="7"/);
});

test('versterking in je stad: zien in het tabblad Mijn leger en terugsturen (alles of een deel)', async () => {
  const { guestArmies, armyBarHtml, recallHtml, recallSummaryHtml } = await import('../public/js/ui.js');
  const s = newTownState(0, 'greek');
  s.units = { spear: 4 };
  const now = 1000;
  const mine = { kind: 'town', id: 1, name: 'Burcht', x: 0, y: 0 };
  const data = {
    town: { id: 1, name: 'Burcht', x: 0, y: 0 }, me: { id: 1 }, world: { speed: 1 }, team: { color: '#c0392b' },
    marches: [
      { id: 21, kind: 'support', status: 'out', own: false, ally: true, player: 'Cees', units: { archer: 6 }, to: mine, departAt: 0, arriveAt: 8000 },
      { id: 22, kind: 'support', status: 'out', own: false, ally: true, player: 'Dirk', units: { spear: 2 }, to: { ...mine, id: 2, name: 'Elders' }, departAt: 0, arriveAt: 8000 }, // naar een ander
      { id: 23, kind: 'attack', status: 'out', own: false, ally: false, player: 'Vijand', units: null, to: mine, departAt: 0, arriveAt: 8000 }, // vijand
      { id: 24, kind: 'support', status: 'out', own: true, player: 'Ik', units: { spear: 1 }, to: { ...mine, id: 3, name: 'Bij Bram' }, departAt: 0, arriveAt: 8000 },
    ],
    supportHere: [{ id: 7, player: 'Bram', from: 'Burcht Bram', x: 3, y: 4, units: { spear: 10, knight: 5 } }, { id: 8, player: 'Leeg', units: {} }],
    mySupport: [],
  };
  const app = { data, now: () => now, canAct: true };
  const g = guestArmies(app);
  assert.deepEqual(g.map((a) => a.key), ['h7', 'c21'], 'wie er staat, dan wie onderweg is naar je stad (geen lege rij, niets naar een ander, geen vijand, niet je eigen)');
  assert.deepEqual([g[0].n, g[0].act.action, g[0].act.id, g[0].dest, g[0].go], [15, 'sendBack', 7, 'van Bram', null]);
  assert.deepEqual([g[1].n, g[1].act, g[1].end, g[1].go.what, g[1].go.id], [6, null, 8000, 'march', 21], 'op komst: enkel tonen, de eigenaar roept terug');
  const bar = armyBarHtml(app, s);
  assert.match(bar, /Versterking<\/span>/);
  assert.match(bar, /<b>15<\/b>in je stad/);
  assert.match(bar, /<b>6<\/b>op komst/);
  assert.match(bar, /data-action="sendBack" data-id="7"/, 'knop Terugsturen in het tabblad');
  assert.match(bar, /class="bcard away tone-guest still" +title=/, 'kaartje van wie er al staat: geen tik naar de kaart');
  assert.match(bar, /data-action="armyGo" data-what="march" data-id="21"/);
  assert.doesNotMatch(bar, /data-id="22"|data-id="23"/);
  assert.ok(bar.indexOf('Mijn leger') < bar.indexOf('guest-sum'), 'na je eigen leger');
  assert.doesNotMatch(bar, /NaN|undefined/);
  // nog geen eigen soldaten: de versterking staat er toch
  const empty = armyBarHtml({ ...app, data: { ...data, marches: data.marches.filter((m) => !m.own) } }, newTownState(0, 'greek'));
  assert.match(empty, /nog geen soldaten/);
  assert.match(empty, /data-action="sendBack" data-id="7"/);
  assert.doesNotMatch(armyBarHtml({ ...app, data: { ...data, supportHere: [], marches: [] } }, s), /Versterking/, 'geen versterking: geen kaartjes');
  // het venster: alles staat aangevinkt, de rest blijft; reistijd naar hun stad
  const h = recallHtml(app, { kind: 'host', id: 7 });
  assert.match(h, /Versterking terugsturen/);
  assert.match(h, /Troepen van <b>Bram<\/b> \(uit Burcht Bram\)/);
  assert.match(h, /max="10" value="10" data-recall-unit="spear"/);
  assert.match(h, /max="5" value="5" data-recall-unit="knight"/);
  assert.match(h, /data-action="doRecall" data-kind="host" data-id="7"/);
  assert.match(h, /Naar huis <b>15<\/b>/);
  assert.match(h, /Bij Bram over/);
  assert.match(recallSummaryHtml(app, { kind: 'host', id: 7 }, { knight: 2 }), /Blijven <b>13<\/b>/);
  assert.doesNotMatch(h, /NaN|undefined/);
  assert.match(recallHtml(app, { kind: 'host', id: 9 }), /staat niet meer in je stad/);
  // stad van de versterking onbekend: geen reistijd
  assert.doesNotMatch(recallSummaryHtml({ ...app, data: { ...data, supportHere: [{ id: 7, player: 'Bram', units: { spear: 1 } }] } }, { kind: 'host', id: 7 }, { spear: 1 }), /over|NaN/);
});

test('versterking naar de heuvelstad: hoeveel troepen je stuurt en hoeveel er dan in de stad zitten', async () => {
  const { sendHtml, sendSummaryHtml, hillGarrison } = await import('../public/js/ui.js');
  const live = newTownState(0, 'greek');
  live.units = { spear: 20, archer: 10 };
  const hill = { id: 1, name: 'De Kroonheuvel', x: 5, y: 5, bot: false, king: { id: 2 }, queue: [],
    garrison: [{ player: 'Bram', playerId: 2, units: { spear: 30, archer: 20 } }, { player: 'Arend', playerId: 1, units: { spear: 2 } }] };
  const data = {
    town: { id: 1, x: 0, y: 0 }, me: { id: 1, peaceEnd: 0 }, world: { speed: 1 }, team: { color: '#c0392b' },
    myHill: { id: 1, name: 'De Kroonheuvel', units: { spear: 4 } }, // verser dan de kaart (die zegt nog 2)
    marches: [{ id: 5, kind: 'support', status: 'out', ally: true, own: false, units: { archer: 7 }, to: { kind: 'hill', id: 1 } }],
  };
  const app = { now: () => 0, live, data, map: { hill: { hill } } };
  assert.deepEqual(hillGarrison(app), { total: 54, mine: 4, coming: 7 });
  const target = { kind: 'hill', id: 1, name: 'De Kroonheuvel', x: 5, y: 5 };
  const html = sendHtml(app, live, target, 'support');
  assert.match(html, /Nu in de stad: <b>54<\/b> troepen, waarvan <b>4<\/b> van jou\. Nog <b>7<\/b> onderweg/);
  const sum = sendSummaryHtml(app, live, target, 'support', { spear: 10, archer: 5 }, {});
  assert.match(sum, /Troepen <b>15<\/b>/);
  assert.match(sum, /Daarna in de stad <b>69<\/b> \(van jou 19\)/);
  // geen clan van de koning: het garnizoen is onbekend, enkel je eigen troepen
  hill.garrison = null;
  assert.match(sendSummaryHtml(app, live, target, 'support', { spear: 10 }, {}), /Daarna van jou in de stad <b>14<\/b>/);
  // ook bij een gewone aanval zie je hoeveel troepen je stuurt
  assert.match(sendSummaryHtml(app, live, { kind: 'camp', id: 3, x: 2, y: 2 }, 'attack', { spear: 3, archer: 2 }, {}), /Troepen <b>5<\/b>/);
});

test('tabblad Bouwadvies: wat nog verbeterd kan worden, gebundeld per soort en niveau, wat nu kan eerst', async () => {
  const { upgradeAdvice, adviceReady, adviceBarHtml } = await import('../public/js/ui.js');
  const { BUILDINGS, levelCost } = await import('../public/shared/rules.js');
  const s = newTownState(0, 'greek');
  s.buildings.find((b) => b.type === 'tc').level = 2;
  s.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000 };
  let id = 100;
  const add = (type, level) => { const b = { id: id++, type, x: 0, y: 0, level }; s.buildings.push(b); return b; };
  const h1 = add('house', 1); add('house', 1);
  add('house', 2); // niveau 2 -> 3 vraagt tijdperk 3 (de stad zit in tijdperk 2): niet in de lijst
  const farm = add('farm', 1);
  add('market', BUILDINGS.market.maxLevel); // al op het hoogste niveau
  s.builds = [{ bid: farm.id, to: 2, start: 0, end: 1000 }]; // wordt al verbeterd
  let list = upgradeAdvice(s);
  const key = (g) => `${g.type}${g.level}`;
  assert.ok(list.some((g) => key(g) === 'house1' && g.ids.length === 2), 'twee huizen niveau 1 samen');
  assert.ok(!list.some((g) => key(g) === 'house2'), 'vraagt een later tijdperk');
  assert.ok(list.some((g) => g.type === 'tc'), 'naar het volgende tijdperk');
  assert.ok(!list.some((g) => g.type === 'farm' || g.type === 'market'), 'in aanbouw of al maximaal');
  assert.ok(list.some((g) => g.type === 'wall' && g.level === 0), 'de stadsmuur bouwen (niveau 0 -> 1) hoort erbij');
  assert.deepEqual(list.find((g) => key(g) === 'house1').cost, levelCost('house', 2));
  assert.ok(list.every((g, i) => i === 0 || !!list[i - 1].err <= !!g.err), 'wat nu kan eerst');
  const ready = adviceReady(s);
  assert.ok(ready >= 3, `${ready} gebouwen kunnen nu`);
  // alle bouwers bezig: niets kan nu, met de reden
  s.builds.push({ bid: h1.id, to: 2, start: 0, end: 2000 }); // nu 2 van de 2 bouwers bezig
  list = upgradeAdvice(s);
  assert.ok(list.every((g) => g.err === 'Al je bouwers zijn bezig.'));
  assert.equal(adviceReady(s), 0);
  assert.equal(list.find((g) => key(g) === 'house1').ids.length, 1, 'het huis in aanbouw valt weg');
  const h = adviceBarHtml({ data: { team: { color: '#c0392b' } }, now: () => 0 }, s);
  assert.match(h, /Bouwers/); assert.match(h, /2\/2/);
  assert.match(h, /data-action="adviceGo" data-id="\d+"/, 'lopende bouw: tik = naar het gebouw');
  assert.match(h, /data-action="adviceGo" data-type="house" data-level="1"/);
  assert.doesNotMatch(h, /NaN|undefined/);
});

test('tabblad Bouwadvies: gebouwen die je nog niet hebt (bv. het havenhuis in tijdperk 2) staan er ook in', async () => {
  const { newBuildAdvice, adviceReady, adviceBarHtml } = await import('../public/js/ui.js');
  const s = newTownState(0, 'greek');
  s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  assert.ok(!newBuildAdvice(s).some((g) => g.type === 'harbor'), 'tijdperk 1: nog geen havenhuis');
  s.buildings.find((b) => b.type === 'tc').level = 2;
  const fresh = newBuildAdvice(s);
  const harbor = fresh.find((g) => g.type === 'harbor');
  assert.ok(harbor && !harbor.err, 'tijdperk 2: havenhuis kan nu');
  const have = new Set(s.buildings.map((b) => b.type));
  assert.ok(!fresh.some((g) => have.has(g.type) || g.type === 'wall'), 'enkel wat je nog helemaal niet hebt');
  assert.ok(adviceReady(s) >= fresh.filter((g) => !g.err).length);
  const h = adviceBarHtml({ data: { team: { color: '#c0392b' } }, now: () => 0 }, s);
  assert.match(h, /data-action="place" data-type="harbor"/, 'tik = meteen plaatsen');
  assert.doesNotMatch(h, /NaN|undefined/);
  s.buildings.push({ id: 900, type: 'harbor', x: 0, y: 0, level: 1 });
  assert.ok(!newBuildAdvice(s).some((g) => g.type === 'harbor'), 'gebouwd: niet meer bij de nieuwe');
});

// ---------- meldingen per soort: aanval op je stad, bouwer vrij, je leger komt aan ----------
import { notifyBuilds } from '../functions/lib/push.js';
import { saveTown, loadTown, nextBuildAt } from '../functions/lib/game.js';

test('meldingen: elke soort apart aan/uit per toestel; aanval op je stad (en op een clanlid) meteen bij vertrek', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const later = [];
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env, waitUntil: (p) => later.push(p) });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  const settle = async () => { while (later.length) await later.shift(); };
  await call('POST', '/admin/reset', { teamSize: 1, seed: 7, bots: 0 });
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'egypt' });
  const b = await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greek' });
  const c = await call('POST', '/register', { name: 'Cees', password: 'geheim123', civ: 'persia' });
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20)");
  // Cees zit in de clan van Bert
  sql("UPDATE players SET team_id = (SELECT team_id FROM players WHERE name = 'Bert') WHERE name = 'Cees'");
  await settle();
  // Bert heeft twee toestellen: op het tweede zet hij 'aanval op je stad' (meteen) uit
  const [p1, k1] = await fakeDevice(); const [p2, k2] = await fakeDevice();
  const ep1 = 'https://fcm.googleapis.com/fcm/send/bert-gsm'; const ep2 = 'https://fcm.googleapis.com/fcm/send/bert-pc';
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { sent.push(String(url)); return new Response(null, { status: 201 }); };
  try {
    let r = await call('POST', '/push/subscribe', { endpoint: ep1, keys: { p256dh: p1, auth: k1 } }, b.cookie);
    assert.deepEqual(r.data.prefs, { now: true, ally: true, attack: true, build: true, march: true, chat: true, relic: true }, 'standaard alles aan');
    await call('POST', '/push/subscribe', { endpoint: ep2, keys: { p256dh: p2, auth: k2 } }, b.cookie);
    r = await call('POST', '/push/prefs', { endpoint: ep2, now: false }, b.cookie);
    assert.deepEqual(r.data.prefs, { now: false, ally: true, attack: true, build: true, march: true, chat: true, relic: true });
    assert.equal((await call('POST', '/push/prefs', { endpoint: ep2, now: true }, a.cookie)).status, 400, 'niet van een ander');
    // Cees (clanlid) heeft ook twee toestellen: op het tweede staat 'aanval op een clanlid' uit
    const [p3, k3] = await fakeDevice(); const [p4, k4] = await fakeDevice();
    const ep3 = 'https://fcm.googleapis.com/fcm/send/cees-gsm'; const ep4 = 'https://fcm.googleapis.com/fcm/send/cees-pc';
    await call('POST', '/push/subscribe', { endpoint: ep3, keys: { p256dh: p3, auth: k3 } }, c.cookie);
    await call('POST', '/push/subscribe', { endpoint: ep4, keys: { p256dh: p4, auth: k4 } }, c.cookie);
    r = await call('POST', '/push/prefs', { endpoint: ep4, ally: false }, c.cookie);
    assert.equal(r.data.prefs.ally, false);
    // Anna heeft ook een toestel: zij hoort niet bij de clan van Bert
    const [p5, k5] = await fakeDevice();
    await call('POST', '/push/subscribe', { endpoint: 'https://fcm.googleapis.com/fcm/send/anna', keys: { p256dh: p5, auth: k5 } }, a.cookie);
    await settle(); sent.length = 0;
    // Anna valt Bert aan: Bert en zijn clanlid krijgen meteen een melding, enkel op de toestellen waar het aan staat
    const bert = db.raw.prepare("SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Bert'").get().id;
    r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { spear: 5 } }, a.cookie);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    await settle();
    assert.deepEqual(sent.sort(), [ep1, ep3].sort());
    // Cees kan zijn clanlid niet aanvallen (dus ook geen melding naar zichzelf)
    sent.length = 0;
    r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { spear: 5 } }, c.cookie);
    assert.equal(r.status, 400);
    await settle();
    assert.deepEqual(sent, []);
    // een karavaan of versterking geeft geen aanvalsmelding (hier: een kamp aanvallen)
    sent.length = 0;
    const camp = db.raw.prepare('SELECT id FROM camps LIMIT 1').get().id;
    r = await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp, units: { spear: 5 } }, a.cookie);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    await settle();
    assert.deepEqual(sent, []);
  } finally { globalThis.fetch = realFetch; }
});

test('meldingen: chatberichten (privé, clan, iedereen) naar de juiste toestellen, apart uit te zetten, niet als je het al zag', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const later = [];
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env, waitUntil: (p) => later.push(p) });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  const settle = async () => { while (later.length) await later.shift(); };
  await call('POST', '/admin/reset', { teamSize: 1, seed: 7, bots: 0 });
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'egypt' });
  const b = await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greek' });
  const c = await call('POST', '/register', { name: 'Cees', password: 'geheim123', civ: 'persia' });
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const id = (n) => db.raw.prepare('SELECT id FROM players WHERE name = ?').get(n).id;
  sql("UPDATE players SET team_id = (SELECT team_id FROM players WHERE name = 'Anna') WHERE name = 'Bert'"); // Anna en Bert: één clan
  sql('UPDATE players SET last_seen = 0'); // niemand had het spel open sinds de berichten
  await settle();
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { sent.push(String(url).split('/').pop()); return new Response(null, { status: 201 }); };
  try {
    const dev = async (who, name) => { const [p, k] = await fakeDevice(); await call('POST', '/push/subscribe', { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: p, auth: k } }, who.cookie); };
    await dev(a, 'anna'); await dev(b, 'bert-gsm'); await dev(b, 'bert-pc'); await dev(c, 'cees');
    // Bert zet de chatmeldingen uit op zijn pc
    const r = await call('POST', '/push/prefs', { endpoint: 'https://fcm.googleapis.com/fcm/send/bert-pc', chat: false }, b.cookie);
    assert.equal(r.data.prefs.chat, false);
    assert.equal(r.data.prefs.now, true, 'de rest blijft aan');
    sql('UPDATE players SET last_seen = 0');
    await settle(); sent.length = 0;
    // clanchat: enkel de clan (niet de schrijver zelf, niet waar het uit staat)
    assert.equal((await call('POST', '/chat', { channel: 'team', text: 'Samen de rovers aanvallen?' }, a.cookie)).status, 200);
    await settle();
    assert.deepEqual(sent, ['bert-gsm']);
    // iedereen: alle echte spelers behalve de schrijver
    sql('UPDATE players SET last_seen = 0'); sent.length = 0;
    await call('POST', '/chat', { channel: 'world', text: 'Goeiemorgen vallei!' }, a.cookie);
    await settle();
    assert.deepEqual(sent.sort(), ['bert-gsm', 'cees']);
    // privé: enkel de ontvanger
    sql('UPDATE players SET last_seen = 0'); sent.length = 0;
    await call('POST', '/dm', { to: id('Cees'), text: 'Vrede tussen onze clans?' }, a.cookie);
    await settle();
    assert.deepEqual(sent, ['cees']);
    // wie het spel sindsdien open had, zag het al: geen melding (meer dan een portie: de rest gaat later uit)
    sql('UPDATE players SET last_seen = 0'); sent.length = 0;
    const { markChat: mark, notifyChats: flush } = await import('../functions/lib/push.js');
    const t = Date.now();
    await mark(db, { chan: 'world', from: id('Anna'), now: t });
    sql('UPDATE players SET last_seen = ? WHERE name = ?', t + 1000, 'Cees');
    await flush(db, t + 2000);
    assert.deepEqual(sent, [], 'Cees had het spel open, Bert kreeg geen nieuw bericht (enkel het oude)');
    assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM push_subs WHERE chat_at IS NOT NULL').get().n, 0, 'alles opgeruimd');
    // chat uitzetten wist wat nog klaarstond
    await mark(db, { chan: 'world', from: id('Anna'), now: t + 3000 });
    await call('POST', '/push/prefs', { endpoint: 'https://fcm.googleapis.com/fcm/send/cees', chat: false }, c.cookie);
    assert.equal(db.raw.prepare("SELECT chat_at FROM push_subs WHERE endpoint LIKE '%cees'").get().chat_at, null);
  } finally { globalThis.fetch = realFetch; }
});

test('meldingen: inhoud van een chatmelding (privé eerst, aantal nieuwe berichten, ingekort)', async () => {
  const { chatPayload: cp } = await import('../functions/lib/push.js');
  assert.equal(cp([]), null);
  const one = cp([{ chan: 'team', from_id: 3, name: 'Bert', text: 'Hallo', n: 1 }]);
  assert.equal(one.title, 'Bert in de clanchat'); assert.equal(one.body, 'Hallo'); assert.equal(one.url, '/?chat=team'); assert.equal(one.kind, 'chat');
  const dm = cp([{ chan: 'dm', from_id: 7, name: 'Anna', text: 'x'.repeat(200), n: 2 }, { chan: 'world', from_id: 3, name: 'Bert', text: 'Hoi', n: 3 }]);
  assert.equal(dm.title, 'Privébericht van Anna'); assert.equal(dm.url, '/?chat=dm:7');
  assert.match(dm.body, /…\n\(\+4 andere nieuwe berichten\)$/);
  assert.ok(dm.body.length < 200);
});

test('meldingen: de migratie zet de nieuwe soorten aan, behalve meteen-bij-vertrek voor wie aanvallen uitzette', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  const files = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort();
  const mig = files.indexOf('0012_notify_now_ally.sql');
  assert.ok(mig > 0);
  for (const f of files.slice(0, mig)) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  raw.exec("INSERT INTO push_subs (player_id, endpoint, p256dh, auth, created_at, n_attack) VALUES (1, 'https://x/a', 'p', 'a', 0, 1), (2, 'https://x/b', 'p', 'a', 0, 0)");
  for (const f of files.slice(mig)) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const rows = raw.prepare('SELECT player_id, n_now, n_ally FROM push_subs ORDER BY player_id').all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [{ player_id: 1, n_now: 1, n_ally: 1 }, { player_id: 2, n_now: 0, n_ally: 1 }]);
});

test('meldingen: bouwer vrij als een bouwwerk klaar is (saveTown houdt het tijdstip bij), nooit dubbel', async () => {
  const db = await memoryD1();
  const ins = (q, ...a) => db.raw.prepare(q).run(...a);
  ins("INSERT INTO players (id, name, pass_hash, salt, team_id, created_at) VALUES (1, 'Bert', 'x', 'x', 1, 0), (2, 'Robot', 'x', 'x', 2, 0)");
  const s = newTownState(0, 'greek');
  const house = { id: 50, type: 'house', x: 0, y: 0, level: 2 };
  const farm = { id: 51, type: 'farm', x: 3, y: 0, level: 0 };
  s.buildings.push(house, farm);
  const T = 5_000_000;
  s.builds = [{ bid: 50, to: 3, start: 0, end: T }, { bid: 51, to: 1, start: 0, end: T + 600000 }];
  const bot = newTownState(0, 'egypt'); bot.bot = { tier: 'sterk' }; bot.builds = [{ bid: 1, to: 2, start: 0, end: T }];
  ins("INSERT INTO towns (id, player_id, name, x, y, state) VALUES (10, 1, 'Duivenhemel', 0, 0, '{}'), (20, 2, 'Botstad', 5, 5, '{}')");
  for (const [id, st] of [[10, s], [20, bot]]) { const t = await loadTown(db, id); t.state = st; await saveTown(db, t); }
  const at = (id) => db.raw.prepare('SELECT build_at FROM towns WHERE id = ?').get(id).build_at;
  assert.equal(at(10), T, 'het eerstvolgende einde');
  assert.equal(at(20), null, 'niet voor computerspelers');
  assert.equal(nextBuildAt({ builds: [] }), null);
  ins("INSERT INTO push_subs (player_id, endpoint, p256dh, auth, created_at, n_build) VALUES (1, 'https://fcm.googleapis.com/fcm/send/aan', ?, ?, 0, 1), (1, 'https://fcm.googleapis.com/fcm/send/uit', ?, ?, 0, 0)",
    ...(await fakeDevice()), ...(await fakeDevice()));
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { sent.push(String(url).split('/').pop()); return new Response(null, { status: 201 }); };
  try {
    assert.equal(await notifyBuilds(db, T - 1000), 0, 'nog niet klaar');
    assert.equal(await notifyBuilds(db, T + 30000), 1, 'het huis is klaar');
    assert.deepEqual(sent, ['aan'], 'enkel waar bouwer vrij aan staat');
    assert.equal(at(10), T + 600000, 'nu wachten op de boerderij');
    assert.equal(await notifyBuilds(db, T + 60000), 0, 'niet dubbel');
    assert.equal(await notifyBuilds(db, T + 700000), 1, 'de boerderij');
    assert.equal(at(10), null, 'niets meer in aanbouw');
    // een afgebroken bouw (niet meer in de stad) geeft geen melding, maar build_at schuift wel op
    const t = await loadTown(db, 10);
    t.state.builds = [{ bid: 999, to: 2, start: 0, end: T + 800000 }];
    await saveTown(db, t);
    sent.length = 0;
    assert.equal(await notifyBuilds(db, T + 900000), 0);
    assert.equal(at(10), null);
  } finally { globalThis.fetch = realFetch; }
  // de migratie vult build_at in voor steden die al iets bouwen (geen computerspelers)
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  const files = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort();
  const i8 = files.findIndex((f) => f.startsWith('0008'));
  for (const f of files.slice(0, i8)) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  raw.prepare("INSERT INTO towns (id, player_id, name, x, y, state) VALUES (1, 1, 'a', 0, 0, ?), (2, 2, 'b', 1, 1, ?), (3, 3, 'c', 2, 2, '{}')")
    .run(JSON.stringify({ builds: [{ end: 7 }, { end: 3 }] }), JSON.stringify({ bot: {}, builds: [{ end: 3 }] }));
  for (const f of files.slice(i8)) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  assert.deepEqual(raw.prepare('SELECT build_at FROM towns ORDER BY id').all().map((r) => r.build_at), [3, null, null]);
});

// ---------- oorlog moet lonen ----------
import { WAR, carryMult, bountyOf, unitValue as uValue, RES } from '../public/shared/rules.js';
import { subtractUnits } from '../public/shared/battle.js';

test('oorlog loont: buit groeit met je tijdperk, krijgsbuit voor wie de slag wint (ook de verdediger), punten voor buit', async () => {
  assert.equal(carryCapacity({ sword: 10 }), 500, 'zonder tijdperk het ruwe draagvermogen');
  assert.equal(carryCapacity({ sword: 10 }, 1), 500 * WAR.carry[1]);
  assert.equal(carryCapacity({ sword: 10 }, 5), 500 * WAR.carry[5]);
  for (let a = 2; a <= MAX_AGE; a++) assert.ok(carryMult(a) > carryMult(a - 1), 'elk tijdperk meer');
  assert.deepEqual(bountyOf({ spear: 10 }), { food: 120, wood: 75, stone: 0, gold: 0 }, '30% van 10 x (40 voedsel + 25 hout)');
  assert.deepEqual(bountyOf({ barbarian: 5 }), { food: 0, wood: 0, stone: 0, gold: 0 }, 'wilde dieren hebben geen uitrusting');
  // een soldaat die plundert, brengt per plaats in je bevolking minstens zoveel op als een dorpeling (aanval van 4 uur heen en terug)
  for (let a = 1; a <= MAX_AGE; a++) {
    const vill = GATHER_RATE.food * (1 + 0.1 * (a - 1));
    const unit = a >= 3 ? 'knight' : a >= 2 ? 'sword' : 'spear';
    const perPop = carryCapacity({ [unit]: 1 }, a) / 4 / U2[unit].pop;
    assert.ok(perPop >= vill, `tijdperk ${a}: ${unit} ${perPop.toFixed(1)}/u tegen dorpeling ${vill.toFixed(1)}/u`);
  }

  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7 });
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'egypt' });
  await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greek' });
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  const anna = one("SELECT p.id, p.team_id, t.id AS tid, t.x, t.y FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = 'Anna'");
  const bert = one("SELECT p.id, p.team_id, t.id AS tid, t.x, t.y FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = 'Bert'");
  // Anna en Bert in het IJzertijdperk; Bert heeft een volle opslag en een handvol speerdragers
  sql("UPDATE towns SET state = json_set(state, '$.buildings[0].level', 3)");
  sql(`UPDATE towns SET state = json_set(state, '$.res', json('{"food":8000,"wood":8000,"stone":8000,"gold":8000}'), '$.units', json('{"spear":10}')) WHERE id = ?`, bert.tid);
  const march = (units, id) => sql(`INSERT INTO marches (id, player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y, units, depart_at, arrive_at, status)
    VALUES (?, ?, ?, 'attack', ?, ?, ?, 'town', ?, ?, ?, ?, ?, ?, ?, 'out')`, id, anna.id, anna.team_id, anna.tid, anna.x, anna.y, bert.tid, bert.team_id, bert.x, bert.y, JSON.stringify(units), now - 3600000, now - 600000);

  // 1) Anna wint: buit x3 (IJzer) + krijgsbuit van de gesneuvelde verdedigers, punten voor doden en buit
  march({ sword: 100 }, 1);
  await call('GET', '/state', null, a.cookie);
  const m = one('SELECT * FROM marches WHERE id = 1');
  assert.equal(m.status, 'back');
  const rep = JSON.parse(one("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC", anna.id).data);
  assert.equal(rep.attWins, true);
  const left = subtractUnits({ sword: 100 }, rep.attLost);
  const lootSum = RES.reduce((s, r) => s + rep.loot[r], 0);
  assert.ok(Math.abs(lootSum - carryCapacity(left, 3)) <= 4, `buit ${lootSum} = 3 x draagvermogen ${carryCapacity(left)}`);
  assert.deepEqual(rep.bounty, bountyOf(rep.defLost));
  assert.ok(rep.bounty.food > 0);
  const back = JSON.parse(m.res);
  for (const r of RES) assert.equal(back[r], rep.loot[r] + rep.bounty[r], 'krijgsbuit gaat mee naar huis');
  const pts = one('SELECT kill_pts FROM players WHERE id = ?', anna.id).kill_pts;
  assert.equal(pts, Math.round(uValue(rep.defLost) / WAR.killPts + lootSum / WAR.lootPts));

  // 2) Bert houdt stand: hij krijgt de krijgsbuit van de gesneuvelde aanvallers meteen in zijn opslag
  sql(`UPDATE towns SET state = json_set(state, '$.units', json('{"spear":80}'), '$.res', json('{"food":500,"wood":500,"stone":500,"gold":500}')) WHERE id = ?`, bert.tid);
  march({ spear: 10 }, 2);
  await call('GET', '/state', null, a.cookie);
  const rep2 = JSON.parse(one("SELECT data FROM reports WHERE player_id = ? AND kind = 'defense' ORDER BY id DESC", bert.id).data);
  assert.equal(rep2.attWins, false);
  assert.deepEqual(rep2.bounty, bountyOf(rep2.attLost));
  assert.ok(rep2.bounty.food >= 100);
  const bs = JSON.parse(one('SELECT state FROM towns WHERE id = ?', bert.tid).state);
  assert.ok(bs.res.food >= 500 + rep2.bounty.food && bs.res.wood >= 500 + rep2.bounty.wood, JSON.stringify(bs.res));
});

// ---------- bots: aanvallen in golven, enkel tegen wie ongeveer even sterk is ----------
import { BOT_WAR, feelsStrong, seenScore } from '../functions/lib/bots.js';
import { cronTick } from '../functions/lib/crontick.js';

async function botWorld() {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body) => (await handle({ request: new Request(`http://x/api${path}`, { method, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: body && JSON.stringify(body) }), env })).json();
  await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, bots: 2, botLevel: 2, seed: 11 });
  await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  const sql = (q, ...v) => db.raw.prepare(q).all(...v);
  const now = Date.now();
  db.raw.prepare('UPDATE world SET start_at = ?, bot_check = ?').run(now - 4 * 86400000, now);
  db.raw.prepare('UPDATE players SET created_at = ?').run(now - 3 * 86400000);
  const bots = sql('SELECT p.id, p.team_id, t.id AS tid FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 1 ORDER BY p.id');
  const anna = sql("SELECT p.id, t.id AS tid FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = 'Anna'")[0];
  // een stad in het IJzertijdperk (zelfde opbouw voor iedereen)
  const base = (units) => {
    const s = newTownState(now, 'greek');
    s.buildings[0].level = 3;
    let id = 10;
    for (const [type, x, y, level] of [['house', 3, 3, 3], ['house', 4, 3, 3], ['farm', 3, 8, 3], ['lumber', 8, 3, 3], ['barracks', 8, 8, 3], ['storage', 3, 4, 2]]) s.buildings.push({ id: id++, type, x, y, level });
    s.nextId = id; s.units = units; s.villagers = { idle: 0, food: 12, wood: 12, stone: 4, gold: 4 };
    s.res = { food: 6000, wood: 6000, stone: 3000, gold: 3000 };
    return s;
  };
  const put = (tid, s) => { ensureTerritory(s, tid); db.raw.prepare('UPDATE towns SET state = ? WHERE id = ?').run(JSON.stringify(s), tid); };
  return { db, sql, now, bots, anna, base, put, world: async () => getWorld(db) };
}

test('bots: een clan valt samen aan in golven, telkens ±10 minuten na elkaar', async () => {
  const { db, sql, now, bots, anna, base, put, world } = await botWorld();
  for (const b of bots) { const s = base({ sword: 45, archer: 20 }); s.bot = { tier: 'gemiddeld', v: 2 }; put(b.tid, s); }
  const as = base({ spear: 25, archer: 10 });
  put(anna.tid, as);
  const ratio = townScore(as) / townScore(JSON.parse(sql('SELECT state FROM towns WHERE id = ?', bots[0].tid)[0].state));
  assert.ok(ratio >= BOT_WAR.waveFrom && ratio <= BOT_WAR.soloMax, `ongeveer even sterk (${ratio.toFixed(2)})`);
  const w = await world();
  const attacks = () => sql("SELECT player_id, depart_at, arrive_at FROM marches WHERE kind = 'attack' AND target_kind = 'town' AND target_id = ? ORDER BY arrive_at", anna.tid);
  // de cron-worker laat elke minuut een bot aan de beurt (ook als niemand online is)
  let t = now;
  db.raw.prepare('UPDATE players SET bot_next = 0 WHERE bot = 1').run();
  setBotRandom(() => 0); // de kortste wachttijd (BOT_WAR.wait[0])
  try {
    for (let k = 0; k < 40 && attacks().length < 2; k++) { t += 60000; await cronTick(db, t); }
  } finally { setBotRandom(); }
  const list = attacks();
  assert.equal(list.length, 2, 'beide bots van de clan vallen aan');
  assert.notEqual(list[0].player_id, list[1].player_id);
  const gap = list[1].arrive_at - list[0].arrive_at;
  const step = BOT_WAR.step * 3600000 / (w.speed || 1);
  assert.ok(gap >= step - 1000 && gap <= step + 5 * 60000, `${Math.round(gap / 60000)} min tussen de golven`);
  const clan = JSON.parse(sql('SELECT v FROM config WHERE k = ?', `clan:${bots[0].team_id}`)[0].v);
  assert.equal(clan.wave, true);
  assert.equal(clan.waves.length, 2);
  // daarna valt niemand nog eens aan: elke bot één golf
  for (let k = 0; k < 15; k++) { t += 60000; await cronTick(db, t); }
  assert.equal(attacks().length, 2);
});

test('bots: geen aanval op een speler die meer dan dubbel zo sterk is, ook al zouden ze winnen', async () => {
  const { db, sql, now, bots, anna, base, put } = await botWorld();
  for (const b of bots) { const s = base({ sword: 45, archer: 20 }); s.bot = { tier: 'gemiddeld', v: 2 }; put(b.tid, s); }
  // veel punten (monument, kathedraal), maar geen leger
  const as = base({});
  as.buildings[0].level = 5;
  as.buildings.push({ id: 90, type: 'monument', x: 1, y: 8, level: 2 });
  put(anna.tid, as);
  const ratio = townScore(as) / townScore(JSON.parse(sql('SELECT state FROM towns WHERE id = ?', bots[0].tid)[0].state));
  assert.ok(ratio > BOT_WAR.waveMax, `veel sterker (${ratio.toFixed(2)})`);
  let t = now;
  db.raw.prepare('UPDATE players SET bot_next = 0 WHERE bot = 1').run();
  for (let k = 0; k < 20; k++) { t += 60000; await cronTick(db, t); }
  assert.equal(sql("SELECT COUNT(*) AS c FROM marches WHERE kind = 'attack' AND target_kind = 'town' AND target_id = ?", anna.tid)[0].c, 0);
});

test('bots: voelen zich sterk met genoeg eigen leger thuis; de score die ze zien, telt geen leger', () => {
  const s = newTownState(0, 'greek');
  s.bot = { armyGoal: 20 };
  s.units = { sword: 10 };
  assert.equal(feelsStrong(s), false, 'de helft van zijn leger: niet sterk');
  s.units = { sword: 12, archer: 5 };
  assert.equal(feelsStrong(s), true, '17 van de 20: sterk');
  s.units = { scout: 30, noble: 2, villager: 40 };
  assert.equal(feelsStrong(s), false, 'verkenners, edelmannen en dorpelingen tellen niet');
  s.bot = {};
  s.units = { sword: 50 };
  assert.equal(feelsStrong(s), false, 'zonder doel (nog geen beurt gehad): niet');
  const a = newTownState(0, 'greek'); a.units = { spear: 300, archer: 200 };
  const b = newTownState(0, 'greek'); b.units = {};
  assert.equal(seenScore(a), seenScore(b), 'leger thuis of niet: dezelfde score');
  assert.ok(townScore(a) > townScore(b));
});

test('bots: weten niet of je leger thuis is; ze vallen ook aan als ze zouden verliezen', async () => {
  // twee keer dezelfde wereld met hetzelfde toeval: een keer staat het (grote) leger van Anna thuis, een keer is het weg
  const run = async (home) => {
    const { db, sql, now, bots, anna, base, put } = await botWorld();
    for (const b of bots) { const s = base({ sword: 45, archer: 20 }); s.bot = { tier: 'gemiddeld', v: 2 }; put(b.tid, s); }
    const big = { spear: 300, archer: 150 };
    put(anna.tid, base(home ? big : {}));
    if (!home) {
      db.raw.prepare(`INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y, units, depart_at, arrive_at, status)
        SELECT p.id, p.team_id, 'attack', t.id, t.x, t.y, 'camp', 1, 0, 0, 0, ?, ?, ?, 'out' FROM players p JOIN towns t ON t.player_id = p.id WHERE p.id = ?`)
        .run(JSON.stringify(big), now, now + 30 * 86400000, anna.id);
    }
    let seed = 12345;
    setBotRandom(() => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x80000000; });
    let t = now;
    try {
      db.raw.prepare('UPDATE players SET bot_next = 0 WHERE bot = 1').run();
      for (let k = 0; k < 150; k++) { t += 60000; await cronTick(db, t); }
    } finally { setBotRandom(); }
    return sql("SELECT player_id, target_id, depart_at, arrive_at FROM marches WHERE kind = 'attack' AND target_kind = 'town' ORDER BY depart_at, player_id")
      .map((m) => [m.player_id, m.target_id, m.depart_at - now, m.arrive_at - now]);
  };
  const withArmy = await run(true);
  const without = await run(false);
  assert.ok(withArmy.length >= 1, 'een aanval, ook al staat er een groot leger dat de bots zou verslaan');
  assert.deepEqual(withArmy, without, 'precies dezelfde aanvallen, of het leger nu thuis is of niet');
});

test('beeldsnelheid: hooguit ±60 beelden per seconde, ook op een gsm-scherm van 90/120/144 Hz', async () => {
  const FX = await import('../public/js/fx.js');
  for (const [hz, want] of [[60, 60], [90, 45], [120, 60], [144, 48]]) {
    const p = new FX.Pacer(); let drawn = 0; let t = 0;
    for (let i = 0; i < hz * 3; i++) { t += 1000 / hz; if (p.ok(t) && i >= hz) drawn++; }
    assert.ok(Math.abs(drawn / 2 - want) <= 1, `${hz} Hz: ${drawn / 2} beelden/s`);
    assert.ok(Math.abs(FX.frameMs - 1000 / want) < 0.5);
  }
});

test('oude ontdekkingen (weer weggehaald) worden opgeruimd: geen relikwie-goud, geen gevecht of tocht meer naar een plek', () => {
  const s = terrTown(5);
  s.relics = 2; s.terr.sites = { 1: 1 };
  s.terr.fights = [{ id: 7, foe: { type: 'den', id: 6 }, t0: s.t, a: [], b: [], end: s.t + 60000 }];
  s.field = [{ id: 50, units: { sword: 3 }, x0: 1, y0: 1, x1: 1, y1: 1, t0: s.t, t1: s.t, pending: false, order: null, work: null, fight: 7 },
    { id: 51, units: { villager: 1 }, job: 'food', x0: 1, y0: 1, x1: 9, y1: 9, t0: s.t, t1: s.t + 60000, pending: true, order: { type: 'site', id: 2 }, work: null }];
  ensureTerritory(s, 5);
  assert.equal(s.relics, undefined);
  assert.equal(s.terr.sites, undefined);
  assert.deepEqual(s.terr.fights, []);
  assert.equal(s.field[0].fight, null);
  assert.equal(s.field[1].order.type, 'move');
  advance(s, s.t + 3600000, 1); // loopt gewoon verder zonder fouten
  assert.equal(territory(5).sites, undefined, 'geen ontdekkingen meer in het gebied');
});

// ---------- een clan verplaatsen (beheer en eenmalige opdracht) ----------
import { relocateTeam, runOneOff, ONE_OFF } from '../functions/lib/relocate.js';
import { generateTerrain as genTerrain, isBuildable as buildableTile } from '../public/shared/worldgen.js';

test('clan verplaatsen: willekeurige plek op land, ver van de andere steden, clanleden naast elkaar, legers volgen, één keer', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body) => (await handle({ request: new Request(`http://x/api${path}`, { method, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: body && JSON.stringify(body) }), env })).json();
  await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 4242 });
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const all = (q, ...v) => db.raw.prepare(q).all(...v);
  // 5 spelers dicht bij elkaar, waarvan 2 van de Rozenwacht
  sql('DELETE FROM teams'); sql('DELETE FROM towns'); sql('DELETE FROM players'); sql('DELETE FROM marches');
  sql("INSERT INTO teams (id, slot, name, color) VALUES (1, 0, 'Huis van de Eik', '#d64545'), (2, 1, 'Wolvenclan', '#3f7fd9'), (6, 5, 'Rozenwacht', '#e07a2a')");
  const pos = [[1, 20, 20], [1, 23, 21], [2, 21, 24], [6, 25, 23], [6, 22, 27]];
  pos.forEach(([team, x, y], i) => {
    sql("INSERT INTO players (id, name, pass_hash, salt, team_id, created_at) VALUES (?, ?, 'x', 'x', ?, 0)", i + 1, `Speler ${i + 1}`, team);
    sql('INSERT INTO towns (id, player_id, name, x, y, state) VALUES (?, ?, ?, ?, ?, ?)', i + 1, i + 1, `Stad ${i + 1}`, x, y, '{}');
  });
  // een aanval op de Rozenwacht en een leger van de Rozenwacht onderweg
  sql("INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, to_x, to_y, units, depart_at, arrive_at, status) VALUES (1, 1, 'attack', 1, 20, 20, 'town', 4, 25, 23, '{}', 0, 9e12, 'out')");
  sql("INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, to_x, to_y, units, depart_at, arrive_at, status) VALUES (5, 6, 'attack', 5, 22, 27, 'camp', 1, 30, 30, '{}', 0, 9e12, 'out')");
  const world = await getWorld(db);
  const now = Date.now();
  const jobs = [{ key: 'test-rozenwacht', team: 'Rozenwacht' }];
  const done = await runOneOff(db, world, now, jobs);
  assert.equal(done.length, 1);
  const r = done[0].r;
  assert.equal(r.team, 'Rozenwacht');
  assert.equal(r.moved.length, 2);
  const terrain = genTerrain(world.seed, world.size);
  const towns = all('SELECT id, x, y FROM towns ORDER BY id');
  const [a, b] = [towns[3], towns[4]];
  for (const t of [a, b]) assert.ok(buildableTile(terrain.tiles[t.y * world.size + t.x]), 'op bebouwbaar land');
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  assert.ok(d >= 4 && d <= 8, `clanleden naast elkaar (${d.toFixed(1)} tegels)`);
  for (const o of towns.slice(0, 3)) for (const t of [a, b]) assert.ok(Math.hypot(o.x - t.x, o.y - t.y) >= 12, 'ver van de andere steden');
  assert.deepEqual(towns.slice(0, 3).map((t) => [t.x, t.y]), [[20, 20], [23, 21], [21, 24]], 'de anderen blijven staan');
  const m = all('SELECT from_x, from_y, to_x, to_y FROM marches ORDER BY id');
  assert.deepEqual([m[0].to_x, m[0].to_y], [a.x, a.y], 'een aanval op de Rozenwacht gaat naar de nieuwe plek');
  assert.deepEqual([m[1].from_x, m[1].from_y], [b.x, b.y], 'een leger van de Rozenwacht vertrekt van de nieuwe plek');
  assert.equal(all("SELECT COUNT(*) AS c FROM reports WHERE kind = 'info' AND player_id IN (4, 5)")[0].c, 2, 'de spelers krijgen een bericht');
  // nooit twee keer
  assert.equal((await runOneOff(db, world, now + 60000, jobs)).length, 0);
  assert.deepEqual(all('SELECT x, y FROM towns WHERE id = 4').map((t) => [t.x, t.y])[0], [a.x, a.y]);
  // de echte opdracht stopt na zijn datum; ook via beheer kan het
  assert.equal(ONE_OFF[0].team, 'Rozenwacht');
  assert.equal((await runOneOff(db, world, ONE_OFF[0].until + 1, [ONE_OFF[0]])).length, 0);
  const res = await call('POST', '/admin/relocate', { team: 'Wolvenclan' });
  assert.equal(res.ok, true);
  assert.equal(res.moved.length, 1);
});

// ---------- snelheid op de server (gratis plan: ±10 ms CPU, 50 D1-vragen per verzoek) ----------
import { settleBuilds } from '../public/shared/sim.js';
import { CRON_STALE } from '../functions/lib/routes.js';

test('het gebied rond een stad blijft exact hetzelfde (bomen, water, bronnen), ook na het sneller maken', () => {
  const sig = (seed) => { const t = territory(seed); let h = 0; for (const v of t.tiles) h = (Math.imul(h, 31) + v) | 0; for (const tr of t.trees) h = (Math.imul(h, 31) + tr.idx * 7 + tr.v) | 0; return h + ':' + t.trees.length + ':' + t.deposits.map((d) => d.x + ',' + d.y).join(';'); };
  assert.deepEqual([1, 5, 17, 1234].map(sig), GOLDEN_TERR);
});

test('wereldkaart en ranglijst: afgewerkte bouwwerken tellen mee zonder de hele stad bij te rekenen', () => {
  const s = newTownState(0, 'greek');
  s.buildings.push({ id: 9, type: 'house', x: 1, y: 1, level: 1 });
  s.builds = [{ bid: 9, to: 2, start: 0, end: 1000 }, { bid: 1, to: 2, start: 0, end: 5000 }];
  settleBuilds(s, 2000);
  assert.equal(s.buildings.find((b) => b.id === 9).level, 2);
  assert.equal(s.buildings[0].level, 1, 'het tijdperk is nog niet klaar');
  assert.equal(s.builds.length, 1);
  settleBuilds(s, 6000);
  assert.equal(s.buildings[0].level, 2);
});

test('zolang de cron-worker draait, verwerkt een gewoon verzoek enkel de eigen legers; de cron-worker de rest', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await call('POST', '/admin/reset', { peaceHours: 0, teamSize: 1, seed: 3 });
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greek' });
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  sql('UPDATE world SET start_at = ?', now - 86400000);
  const anna = one("SELECT p.id, p.team_id, t.id AS tid FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = 'Anna'");
  const bert = one("SELECT p.id, p.team_id, t.id AS tid FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = 'Bert'");
  const camp = one('SELECT id, x, y FROM camps LIMIT 1');
  for (const j of ONE_OFF) sql('INSERT OR REPLACE INTO config (k, v) VALUES (?, ?)', `once:${j.key}`, 'al gedaan'); // eenmalige opdrachten niet hier
  const back = (p, n) => { for (let k = 0; k < n; k++) sql(`INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, to_x, to_y, units, res, depart_at, arrive_at, status)
    VALUES (?, ?, 'attack', ?, 0, 0, 'camp', ?, ?, ?, '{"spear":3}', '{"food":10}', ?, ?, 'back')`, p.id, p.team_id, p.tid, camp.id, camp.x, camp.y, now - 7200000, now - 600000 - k); };
  back(anna, 3); back(bert, 5);
  const left = (p) => one("SELECT COUNT(*) AS c FROM marches WHERE player_id = ? AND status = 'back'", p.id).c;
  // de cron-worker draait: Anna's verzoek verwerkt hooguit 2 van haar eigen legers, niets van Bert
  sql('UPDATE world SET cron_at = ?', now - 30000);
  await call('GET', '/state', null, a.cookie);
  assert.equal(left(anna), 1);
  assert.equal(left(bert), 5);
  // de cron-worker zelf: hooguit 3 legers per minuut, ook die van wie niet online is
  const ct = await cronTick(db, Date.now());
  assert.equal(left(anna) + left(bert), 3, JSON.stringify(ct));
  assert.ok(one('SELECT cron_at FROM world').cron_at >= now, 'de cron-worker meldt dat hij draait');
  // draait de cron-worker niet meer, dan verwerkt een gewoon verzoek alles zoals vroeger
  sql('UPDATE world SET cron_at = ?', now - CRON_STALE - 60000);
  await call('GET', '/state', null, a.cookie);
  assert.equal(left(anna) + left(bert), 0);
});

// vingerafdruk van het gebied rond enkele steden, berekend met de code van vóór de versnelling (25/11)
const GOLDEN_TERR = ["460196450:676:22,-7.4;-3.9,-12.8;7.4,-9.2;26.2,-1.1;-12.6,12.8;-11.9,-4.2;26.7,13.2;18.8,-12.8;8.7,25.3","153139303:565:21.9,-4.3;13.4,20.1;22.5,21.3;-8.6,11.9;-5,22.2;8.8,19.9;-9.3,17.5;-9,-12.1;-11.4,-7.6","-1797553060:701:-5.7,20.1;13.7,22.7;-9.5,-8.4;0.6,22;25.7,10.3;-3.1,-14.9;-7.8,12.3;-2.7,-7.9;18.6,-14.2","-1563183414:642:-12.7,16.6;10.3,24.6;-2.8,-10.6;-8.2,26.7;15.4,-11.1;9.7,-6.2;-8.8,-6;-12.5,-1.1;-10.4,21.1"];

test('chat: /state telt ongelezen berichten van anderen per kanaal (max. 9) en geeft het laatste bericht mee', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 5 });
  db.raw.prepare('UPDATE world SET start_at = ?').run(Date.now() - 3600000);
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  const b = await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greek' });
  for (let k = 0; k < 3; k++) await call('POST', '/chat', { channel: 'world', text: `hallo ${k}` }, b.cookie);
  for (let k = 0; k < 2; k++) await call('POST', '/chat', { channel: 'team', text: `team ${k}` }, b.cookie);
  await call('POST', '/chat', { channel: 'world', text: 'van mij' }, a.cookie);
  let st = (await call('GET', '/state?cw=0&ct=0', null, a.cookie)).data.chat;
  assert.equal(st.newWorld, 3, 'eigen berichten tellen niet');
  assert.equal(st.newTeam, 2, 'Anna en Bert zitten samen in een clan');
  assert.equal(st.lastWorld.name, 'Anna');
  assert.equal(st.lastWorld.me, 1);
  assert.equal(st.lastTeam.name, 'Bert');
  assert.equal(st.lastTeam.text, 'team 1');
  st = (await call('GET', `/state?cw=${st.world}&ct=${st.team}`, null, a.cookie)).data.chat;
  assert.equal(st.newWorld + st.newTeam, 0, 'alles gezien');
  for (let k = 0; k < 14; k++) await call('POST', '/chat', { channel: 'world', text: `veel ${k}` }, b.cookie);
  st = (await call('GET', '/state?cw=0&ct=0', null, a.cookie)).data.chat;
  assert.equal(st.newWorld, 9, 'hooguit 9 geteld (9+)');
});

// ---------- havenhuis: vissen ----------
import { FISH, JOBS, BUILDINGS as BLD2, levelCost as lvlCost } from '../public/shared/rules.js';
import {
  shoreSpots, shoreTile, checkBoat, doBoat, maxBoats, boatsReady, doAssign as assign, rates as rateNow, slots as slotsOf,
  doBuild as build1, doUpgrade as upgrade1, doDemolish as demolish1, canPlaceAt as placeOk, checkBuild as cBuild,
} from '../public/shared/sim.js';

function harborTown(age = 2) {
  const s = newTownState(0, 'greek');
  ensureTerritory(s, 5);
  s.buildings[0].level = age;
  s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  s.buildings.push({ id: 50, type: 'storage', x: 1, y: 1, level: 3 });
  return s;
}

test('havenhuis: vanaf het Bronstijdperk, enkel op vrij land naast het water', () => {
  const s1 = harborTown(1);
  assert.match(cBuild(s1, 'harbor'), /Brons/);
  const s = harborTown(2);
  assert.equal(cBuild(s, 'harbor'), null);
  const spots = shoreSpots(s);
  assert.ok(spots.length >= 2, `plekken aan de vijver: ${spots.length}`);
  for (const [i, j] of spots) assert.ok(shoreTile(s, i, j));
  assert.ok(!placeOk(s, 'harbor', 5, 5), 'niet midden in het dorp');
  assert.ok(!placeOk(s, 'harbor', 2, 2), 'niet op gewone bouwgrond zonder water');
  assert.throws(() => build1(s, 'harbor', 2, 2, 0, 1), /naast het water/);
  const [i, j] = spots[0];
  assert.ok(!placeOk(s, 'farm', i, j) || ringOf(i, j) <= 1, 'een gewoon gebouw mag daar niet (buiten je bouwgrond)');
  const b = build1(s, 'harbor', i, j, 0, 1);
  advance(s, 3 * 3600000, 1);
  assert.equal(b.level, 1);
});

test('havenhuis: bootjes bouwen (een per niveau, hooguit 4), 2 vissers per bootje, sneller voedsel dan de boerderij', () => {
  const s = harborTown(2);
  const [i, j] = shoreSpots(s)[0];
  const b = build1(s, 'harbor', i, j, 0, 1);
  assert.match(checkBoat(s), /havenhuis/);
  advance(s, 3600000, 1);
  assert.equal(maxBoats(s), 1);
  assert.equal(slotsOf(s).fish, 0, 'nog geen bootje: geen vissers');
  // vrije dorpelingen gaan meteen aan boord als het bootje klaar is
  s.villagers.food -= 2; s.villagers.idle += 2;
  const wood = s.res.wood;
  doBoat(s, s.t, 1);
  assert.equal(s.res.wood, wood - FISH.boatCost.wood);
  assert.match(checkBoat(s), /al een bootje/);
  advance(s, s.t + FISH.boatTime * 1000 + 1, 1);
  assert.equal(s.boats, 1);
  assert.equal(s.villagers.fish, FISH.crew);
  assert.match(checkBoat(s), /Verbeter/, 'niveau 1: één bootje');
  // een visser brengt meer op dan een boer
  const farmer = rateNow({ ...s, villagers: { ...s.villagers, fish: 0, food: 1, wood: 0, stone: 0, gold: 0 } }, 1).food;
  const fisher = rateNow({ ...s, villagers: { ...s.villagers, fish: 1, food: 0, wood: 0, stone: 0, gold: 0 } }, 1).food;
  assert.ok(fisher >= farmer * 1.4, `visser ${fisher.toFixed(1)}/u tegen boer ${farmer.toFixed(1)}/u`);
  // hogere niveaus: meer bootjes en sneller vissen, nooit meer dan 4
  for (let L = 2; L <= 5; L++) { s.buildings[0].level = Math.max(2, L); b.level = L; }
  assert.equal(maxBoats(s), 4);
  const fisher5 = rateNow({ ...s, villagers: { ...s.villagers, fish: 1, food: 0, wood: 0, stone: 0, gold: 0 } }, 1).food;
  assert.ok(fisher5 > fisher * 1.3, 'niveau 5 vist sneller (en het latere tijdperk telt mee)');
  // verdelen: vissers kunnen niet meer zijn dan de plaatsen op de bootjes
  const tot = s.villagers.food + s.villagers.wood + s.villagers.stone + s.villagers.gold + s.villagers.fish + s.villagers.idle;
  assert.throws(() => assign(s, { food: 0, wood: 0, stone: 0, gold: 0, fish: 3 }, 'auto'), /bootjes/);
  assign(s, { food: 0, wood: 0, stone: 0, gold: 0, fish: 2 }, 'fish');
  assert.equal(s.villagers.fish, 2);
  assert.equal(s.rally, 'fish');
  assign(s, { food: 1, wood: 0, stone: 0, gold: 0 }, 'auto'); // zonder 'fish' (oude browser, bots): vissers blijven
  assert.equal(s.villagers.fish, 2);
  assert.equal(s.villagers.food + s.villagers.wood + s.villagers.stone + s.villagers.gold + s.villagers.fish + s.villagers.idle, tot);
  // afbreken: bootjes weg, vissers vrij
  demolish1(s, b.id);
  assert.equal(boatsReady(s), 0);
  assert.equal(s.villagers.fish, 0);
  // deterministisch na JSON heen en terug
  const c = JSON.parse(JSON.stringify(s)); advance(c, s.t + 7200000, 1); advance(s, s.t + 7200000, 1);
  assert.deepEqual(c, s);
});

test('havenhuis: via de server (bouwen aan het water, bootje, vissers verdelen)', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 9 });
  db.raw.prepare('UPDATE world SET start_at = ?').run(Date.now() - 3600000);
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  const town = db.raw.prepare("SELECT t.id, t.state FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Anna'").get();
  const st = JSON.parse(town.state); ensureTerritory(st, town.id);
  st.buildings[0].level = 2; st.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000 };
  db.raw.prepare('UPDATE towns SET state = ? WHERE id = ?').run(JSON.stringify(st), town.id);
  assert.equal((await call('POST', '/build', { type: 'harbor', x: 2, y: 2 }, a.cookie)).status, 400, 'niet zonder water');
  const [i, j] = shoreSpots(st)[0];
  const r = await call('POST', '/build', { type: 'harbor', x: i, y: j }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  db.raw.prepare("UPDATE towns SET state = json_set(state, '$.builds', json('[]'), '$.buildings[#]', json(?)) WHERE id = ?").run('{}', town.id);
  // bouw meteen klaar laten zijn
  const s2 = JSON.parse(db.raw.prepare('SELECT state FROM towns WHERE id = ?').get(town.id).state);
  s2.buildings = s2.buildings.filter((x) => x.type);
  s2.buildings.find((x) => x.type === 'harbor').level = 1;
  db.raw.prepare('UPDATE towns SET state = ? WHERE id = ?').run(JSON.stringify(s2), town.id);
  const bt = await call('POST', '/boat', {}, a.cookie);
  assert.equal(bt.status, 200, JSON.stringify(bt.data));
  assert.ok(bt.data.state.boatJob);
  assert.equal((await call('POST', '/boat', {}, a.cookie)).status, 400, 'één tegelijk');
  // enkel kiezen waar nieuwe dorpelingen heen gaan: de verdeling verandert niet; een onbekende taak wordt geweigerd
  const was = bt.data.state.villagers;
  const ra = await call('POST', '/villagers', { rally: 'gold' }, a.cookie);
  assert.equal(ra.data.state.rally, 'gold');
  assert.deepEqual(ra.data.state.villagers, was);
  assert.equal((await call('POST', '/villagers', { rally: 'idle' }, a.cookie)).status, 400);
});

test('havenhuis: geen oorlogsmist in een vierkant van FISH.sight tegels rond het havenhuis', () => {
  const s = harborTown(2);
  const before = homeSight(s);
  // de verste plek aan het water (daar was er nog mist rond)
  const far = shoreSpots(s).map(([i, j]) => ({ i, j, dark: [[3, 3], [-3, 3], [3, -3], [-3, -3], [3, 0], [-3, 0], [0, 3], [0, -3]].filter(([dx, dy]) => before[tileIndex(i + dx, j + dy)] !== 1).length }))
    .sort((a, b) => b.dark - a.dark)[0];
  assert.ok(far.dark > 0, 'er is een plek aan het water met mist in de buurt');
  build1(s, 'harbor', far.i, far.j, 0, 1);
  const vis = homeSight(s);
  const r = FISH.sight;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) assert.equal(vis[tileIndex(far.i + dx, far.j + dy)], 1, `tegel ${dx},${dy} rond het havenhuis`);
  // ook wat de server als ontdekt telt
  const ex = exploredNow(s, s.t);
  const k = tileIndex(far.i + r, far.j + r);
  assert.ok(ex[k >> 3] & (1 << (k & 7)), 'ontdekt');
});

// ---------- barbaren: het kamp groeit, overvallen worden groter en vaker, 15 minuten om zelf te verdedigen ----------
import { campGrowth, raidChance, applyRaid, raidNow } from '../public/shared/sim.js';

test('barbarenkamp groeit elke dag dat je het met rust laat (tot 3x), overvallen worden groter en vaker', () => {
  const s = terrTown();
  const D = 86400000;
  const c = s.terr.camp;
  assert.equal(campGrowth(s, c.since), 1);
  assert.ok(campGrowth(s, c.since + 2 * D) > 1.6 && campGrowth(s, c.since + 2 * D) < 1.8);
  assert.equal(campGrowth(s, c.since + 30 * D), WILD.camp.growMax, 'niet eindeloos');
  assert.ok(campSize(s, c.since + 4 * D) > campSize(s, c.since) * 2, 'het kamp zelf');
  assert.ok(raidSize(s, c.since + 4 * D) > raidSize(s, c.since) * 2, 'en de overvallen');
  assert.ok(raidChance(s, c.since + 4 * D) > raidChance(s, c.since + D) * 2, 'meer kans op een overval');
  assert.equal(raidChance(s, c.since + 30 * D), WILD.raid.maxChance);
  // lang laten begaan: de overvallen komen steeds sneller na elkaar (tijd tussen twee overvallen, gemiddeld over steden)
  const gaps = { early: [], late: [] };
  for (let seed = 1; seed <= 12; seed++) {
    const t = terrTown(seed);
    t.units = { sword: 500 }; // ze winnen altijd: het kamp blijft staan
    let prev = null;
    for (let k = 0; k < 12; k++) {
      const at = t.terr.camp.next;
      advance(t, at + WILD.raid.warnMs + 1, 1);
      t.units = { sword: 500 };
      if (prev != null) (at - t.terr.camp.since < 3 * D ? gaps.early : gaps.late).push(at - prev);
      prev = at;
    }
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(gaps.early.length && gaps.late.length);
  assert.ok(avg(gaps.late) < avg(gaps.early), `later vaker: ${(avg(gaps.early) / 3600000).toFixed(1)} u → ${(avg(gaps.late) / 3600000).toFixed(1)} u`);
  assert.ok(Math.min(...gaps.early, ...gaps.late) >= WILD.raid.quietHours * 3600000, 'nooit vlak na elkaar');
});

test('barbarenkamp verwoesten: opnieuw klein, meer buit als het lang kon groeien', () => {
  const s = terrTown();
  s.units = { sword: 200 };
  advance(s, s.t + 4 * 86400000, 1); // vier dagen groeien (overvallen worden afgeslagen)
  s.units = { sword: 200 };
  const grown = campGrowth(s);
  assert.ok(grown > 2);
  const food = s.res.food;
  s.res.food = 0;
  const camp = territory(s.terr.seed).camp;
  const g = doFieldSend(s, { units: { sword: 200 } }, null, { x: camp.x, y: camp.y }, null, s.t);
  arrive(s, g);
  fightOver(s);
  const c = s.terr.camp;
  assert.ok(c.down > s.t, 'verwoest');
  assert.ok(s.res.food >= Math.round(WILD.camp.loot.food * grown) - 1, `buit x${grown}: ${s.res.food} (was ${food})`);
  assert.equal(c.since, c.down, 'het nieuwe kamp begint weer klein');
  assert.equal(campGrowth(s, c.down), 1);
  assert.ok(c.next >= c.down + WILD.raid.quietHours * 3600000, 'geen overval zolang het kamp plat ligt');
});

test('overval: zelf verdedigen (de server zet c.raid.battle) houdt het automatische gevecht tegen; uitslag via applyRaid', () => {
  const s = terrTown();
  s.units = { spear: 5 };
  advance(s, s.terr.camp.next + 1, 1);
  const raid = raidNow(s);
  assert.ok(raid);
  raid.battle = 77; raid.bt = s.t; raid.init = { spear: 5 };
  advance(s, raid.at + 60000, 1);
  assert.ok(raidNow(s), 'de slag loopt nog: niets automatisch');
  assert.deepEqual(s.units, { spear: 5 });
  const res = { ...s.res };
  const loot = applyRaid(s, s.t, true, { barbarian: 4 }, { spear: 1 });
  assert.deepEqual(s.units, { spear: 1 });
  assert.ok(Object.values(loot).some((v) => v > 0), 'geplunderd');
  for (const k of Object.keys(loot)) assert.equal(s.res[k], res[k] - loot[k]);
  assert.equal(raidNow(s), null);
  assert.equal(s.terr.camp.raids, 1);
  assert.ok(s.terr.log.some((l) => l.kind === 'raid-lost'));
  // vangnet: een slag die nooit afgerond werd, gaat na liveMs automatisch
  const t = terrTown();
  advance(t, t.terr.camp.next + 1, 1);
  Object.assign(raidNow(t), { battle: 5, bt: t.t, init: {} });
  advance(t, t.t + WILD.raid.liveMs + 1000, 1);
  assert.equal(raidNow(t), null);
  assert.ok(t.terr.log.some((l) => l.kind === 'raid-lost' || l.kind === 'raid-won'));
});

test('oude steden (van voor het groeiende kamp) krijgen een nieuw schema en starten klein', () => {
  const s = terrTown();
  const c = s.terr.camp;
  delete c.since; delete c.sch; delete c.day;
  c.next = s.t + 3600000; c.raids = 4;
  advance(s, s.t + 1000, 1);
  assert.equal(c.since, s.t - 1000);
  assert.ok(c.next >= s.t + WILD.raid.quietHours * 3600000 - 1000, 'eerst rust');
  assert.equal(campGrowth(s), 1);
});

import { notifyRaids } from '../functions/lib/push.js';
import { processDue as processDue2, raidNotice } from '../functions/lib/game.js';
import { wrapDb as wrapDb2 } from '../functions/lib/http.js';

test('overval van de barbaren: melding vooraf, 15 minuten om zelf te verdedigen, uitslag in je stad', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const later = [];
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env, waitUntil: (p) => later.push(p) });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  const settle = async () => { while (later.length) await later.shift(); };
  await call('POST', '/admin/reset', { teamSize: 1, seed: 7, bots: 0 });
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?, last_seen = ?', now - 2 * 86400000, now - 600000);
  sql('UPDATE world SET cron_at = ?', now); // de cron-worker draait (die stuurt de meldingen, niet het verzoek zelf)
  await settle();
  const world = await getWorld(db);
  const tid = db.raw.prepare('SELECT id FROM towns').get().id;
  // de volgende overval begint zo meteen; Anna heeft 12 speerdragers thuis
  const town = await loadTown(db, tid);
  ensureTerritory(town.state, tid);
  advance(town.state, now, world.speed);
  assert.ok(town.state.terr.camp.since != null, 'het kamp groeit');
  const T0 = now + 500;
  town.state.terr.camp.next = T0;
  town.state.units = { spear: 12 };
  await saveTown(db, town);
  assert.equal(db.raw.prepare('SELECT raid_at FROM towns WHERE id = ?').get(tid).raid_at, T0, 'saveTown onthoudt de volgende overval');
  assert.equal(await notifyRaids(db, world, now), 0, 'nog niet');
  const [p1, k1] = await fakeDevice();
  const ep = 'https://fcm.googleapis.com/fcm/send/anna-gsm';
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { sent.push(String(url)); return new Response(null, { status: 201 }); };
  try {
    await call('POST', '/push/subscribe', { endpoint: ep, keys: { p256dh: p1, auth: k1 } }, a.cookie);
    await settle(); sent.length = 0;
    assert.equal(await notifyRaids(db, world, now + 1000), 1, 'melding: de barbaren komen');
    assert.deepEqual(sent, [ep]);
    assert.equal(await notifyRaids(db, world, now + 2000), 0, 'nooit dubbel');
    const st = (await loadTown(db, tid)).state;
    const raid = st.terr.camp.raid;
    assert.ok(raid && raid.told && raid.at === T0 + WILD.raid.warnMs);
    assert.equal(db.raw.prepare('SELECT raid_at FROM towns WHERE id = ?').get(tid).raid_at, raid.at, 'daarna: bij het einde van de overval');
  } finally { globalThis.fetch = realFetch; }
  // zelf verdedigen: een live slag in je eigen stad tegen de barbaren
  let r = await call('POST', '/raid/defend', {}, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const b = r.data.battle;
  // de knop legt de keuze vast; het slagveld bouwt de eerste peiling van de slag op (zwaar, zie START_GRACE in game.js)
  assert.equal(b.kind, 'raid'); assert.equal(b.role, 'def'); assert.equal(b.status, 'choose'); assert.equal(b.state, null);
  let st = (await loadTown(db, tid)).state;
  assert.equal(st.terr.camp.raid.battle, b.id);
  assert.deepEqual(st.terr.camp.raid.init, { spear: 12 });
  r = await call('POST', '/raid/defend', {}, a.cookie);
  assert.equal(r.data.battle.id, b.id, 'nog eens tikken: dezelfde slag');
  r = await call('GET', `/battle?id=${b.id}`, null, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.battle.status, 'live');
  assert.deepEqual(r.data.battle.state.meta.defInit, { home: { spear: 12 } });
  assert.deepEqual(r.data.battle.state.meta.attInit, { barbarian: st.terr.camp.raid.n });
  assert.equal(r.data.battle.state.meta.raid, true);
  // de 15 minuten zijn om, maar de slag loopt: geen automatisch gevecht
  advance(st, now + WILD.raid.warnMs + 1000, world.speed);
  assert.ok(st.terr.camp.raid, 'wacht op de slag');
  // niemand kijkt nog: de server rondt de slag af en verwerkt de uitslag in de stad
  sql('UPDATE battles SET updated_at = 0 WHERE id = ?', b.id);
  await processDue2(wrapDb2(db), world, now + 5000);
  const done = db.raw.prepare('SELECT status, result FROM battles WHERE id = ?').get(b.id);
  assert.equal(done.status, 'done');
  const res = JSON.parse(done.result);
  assert.ok(res.raid && !res.late);
  st = (await loadTown(db, tid)).state;
  assert.equal(st.terr.camp.raid, null);
  assert.equal(st.terr.camp.raids, 1);
  assert.ok(st.terr.log.some((l) => l.kind === (res.attWins ? 'raid-lost' : 'raid-won')));
  assert.ok((st.units.spear || 0) <= 12);
  assert.equal(raidNotice(st), st.terr.camp.next, 'de volgende overval');
  // geen soldaten thuis: zelf verdedigen kan niet
  const t2 = await loadTown(db, tid);
  Object.assign(t2.state.terr.camp, { next: null, raid: { start: t2.state.t, at: Date.now() + 600000, n: 5 } });
  t2.state.units = {};
  await saveTown(db, t2);
  r = await call('POST', '/raid/defend', {}, a.cookie);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /geen soldaten/);
  // computerspelers: geen meldingen
  assert.equal(raidNotice({ bot: {}, terr: { camp: { next: 5 } } }), null);
});

test('dorpelingen verdelen: de browser rekent met dezelfde plaatsen als de server (ook vissers)', async () => {
  const s = harborTown(2);
  const sl = slotsOf(s);
  for (const j of JOBS) assert.ok(Number.isFinite(sl[j]), `plaatsen voor ${j}`);
  // main.js mag geen eigen kopie van de plaatsen hebben (die kende de vissers niet: de knop + deed dan niets)
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../public/js/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /function slotsOf/);
  assert.match(src, /slots as townSlots/);
});

// ---------- replay van een automatisch verlopen slag ----------
import { setFate, replayBattle, raidReplay, calibrate, calibrateSteps, FATE, aliveN } from '../public/shared/fieldbattle.js';
import { fateOf } from '../public/shared/battle.js';

// het stadsbeeld zoals de server het in het recept zet
const viewOf = (s, seed) => ({
  seed, civ: s.civ, buildings: s.buildings.map((b) => ({ id: b.id, type: b.type, x: b.x, y: b.y, level: b.level })),
  walls: s.walls || [], gates: s.gates || [], cl: [], lots: [],
});

test('replay: de nagespeelde slag eindigt exact zoals het rapport (winnaar en gesneuvelden per soort, beide kanten), deterministisch', () => {
  const cases = [
    [{ sword: 20, archer: 10, ram: 2 }, { spear: 12, archer: 8 }, true],
    [{ sword: 40, archer: 20, ram: 3 }, { spear: 12, archer: 8 }, true],
    [{ sword: 15, archer: 8, rider: 5 }, { spear: 12, archer: 8 }, false],
    [{ spear: 30, sword: 10 }, {}, true],
    [{ knight: 20 }, { archer: 30 }, false],
    [{ elephant: 6, immortal: 10 }, { spear: 30, archer: 20 }, true],
    [{ barbarian: 9 }, { spear: 3, archer: 2 }, false],
    [{ spear: 8, knight: 10 }, { spear: 7, sword: 9, archer: 4 }, true],
    [{ sword: 100, archer: 60, knight: 30, ram: 6 }, { spear: 60, archer: 50, sword: 30 }, true],
    [{ sword: 30, archer: 10, priest: 4 }, { spear: 20, archer: 10, priest: 2 }, true],
    [{ spear: 20, rider: 8, priest: 3 }, { sword: 18, archer: 12, priest: 3 }, false],
    [{ sword: 30, archer: 10, catapult: 3 }, { spear: 15, archer: 12 }, true],
  ];
  for (const [att, def, walls] of cases) {
    const town = siegeTown({ walls });
    const groups = [{ key: 'home', units: def }];
    const rb = resolveBattle({ attUnits: att, groups, wall: effectiveWall(town), towerDef: 30, baseDef: 20 });
    const rec = {
      kind: 'town', att, defGroups: groups, view: viewOf(town, 7), dir: { x: -1, y: 0.2 },
      side: { att: { name: 'A', color: '#2e6fb5' }, def: { name: 'V', color: '#c0392b' } }, fate: fateOf(rb, groups),
    };
    // zoals de browser: eerst kalibreren (in stukjes, het resultaat bewaard als JSON), dan naspelen
    const cal = calibrate(rec);
    const it = calibrateSteps(rec); let step; let n = 0;
    while (!(step = it.next()).done) n++;
    assert.deepEqual(step.value, cal, 'de kalibratie in stukjes geeft hetzelfde');
    assert.ok(n > 0 && cal.n <= 6, 'een paar proefrondes, in stukjes');
    const st = replayBattle(rec, cal);
    let s2 = JSON.parse(JSON.stringify(replayBattle(rec, JSON.parse(JSON.stringify(cal)))));
    stepTo(st, FATE.end + 60000);
    while (s2.over == null) { stepTo(s2, s2.t + 23 * FB.tick, 23); s2 = JSON.parse(JSON.stringify(s2)); }
    const tag = JSON.stringify({ att, def });
    assert.equal(battleOutcome(st).attWins, rb.attWins, `winnaar ${tag}`);
    assert.deepEqual(battleOutcome(s2), battleOutcome(st), `deterministisch ${tag}`);
    assert.ok((st.n - st.ph1) * FB.tick < FATE.end, `zonder het laatste vangnet ${tag}`);
    // wat je op het scherm ziet (levende soldaten, gewonden tellen mee) = wat het rapport zegt
    const seen = (side) => { const o = {}; for (const u of st.units) if (u.s === side && u.k !== 'tower' && u.hp > 0) o[u.k] = (o[u.k] || 0) + aliveN(u); return o; };
    const sa = seen(0); const sd = seen(1);
    for (const k of Object.keys(att)) assert.equal(sa[k] || 0, rb.attLeft[k] || 0, `aanvaller ${k} ${tag}`);
    for (const k of Object.keys(def)) assert.equal(sd[k] || 0, rb.groupsLeft[0].units[k] || 0, `verdediger ${k} ${tag}`);
  }
  // zonder fate verandert er niets aan een gewone slag
  const a = siege(); const b = siege();
  setFate(b, { win: 0, left: {} }); delete b.fate;
  for (const u of b.units) delete u.pk;
  stepTo(a, 30000); stepTo(b, 30000);
  assert.deepEqual(battleOutcome(a), battleOutcome(b));
});

test('replay: een automatische aanval bewaart een recept, 24 uur te bekijken door aanvaller en verdediger', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7, bots: 0 })).status, 200);
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'egypt' });
  const b = await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greece' });
  const c = await call('POST', '/register', { name: 'Cees', password: 'geheim123', civ: 'persia' });
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20, '$.units.archer', 6)");
  const bert = db.raw.prepare("SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Bert'").get().id;
  let r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { spear: 15, archer: 6 } }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // al lang aangekomen: geen keuze meer, meteen automatisch
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'attack'", now - 120000);
  await call('GET', '/state', null, c.cookie);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM marches WHERE kind = 'attack' AND status = 'out'").get().n, 0, 'verwerkt');
  const reports = (await call('GET', '/reports', null, a.cookie)).data.reports;
  const rep = (await call('GET', `/report?id=${reports.find((x) => x.kind === 'attack').id}`, null, a.cookie)).data.report;
  const id = rep.data.replay;
  assert.ok(id, 'het rapport verwijst naar de replay');
  const ra = await call('GET', `/replay?id=${id}`, null, a.cookie);
  assert.equal(ra.status, 200, JSON.stringify(ra.data));
  const rec = ra.data.replay;
  assert.equal(rec.role, 'att');
  assert.equal(rec.kind, 'town');
  assert.deepEqual(rec.att, { spear: 15, archer: 6 });
  assert.equal(rec.fate.win, rep.data.attWins ? 0 : 1);
  assert.ok(rec.view.buildings.length && rec.until - rec.at === 24 * 3600000);
  assert.ok(JSON.stringify(rec).length < 20000, 'klein recept');
  assert.equal((await call('GET', `/replay?id=${id}`, null, b.cookie)).data.replay.role, 'def', 'de verdediger ziet ze ook');
  assert.equal((await call('GET', `/replay?id=${id}`, null, c.cookie)).status, 404, 'een ander niet');
  // de browser speelt ze na en komt uit bij dezelfde winnaar, met dezelfde verliezen als in het rapport
  const st = replayBattle(rec, calibrate(rec));
  stepTo(st, FATE.end + 60000);
  assert.equal(battleOutcome(st).attWins, rep.data.attWins);
  const lost = (side, init) => { const o = {}; for (const k of Object.keys(init)) o[k] = init[k] - st.units.filter((u) => u.s === side && u.k === k && u.hp > 0).reduce((a, u) => a + aliveN(u), 0); return o; };
  assert.deepEqual(lost(0, rec.att), Object.fromEntries(Object.keys(rec.att).map((k) => [k, rep.data.attLost[k] || 0])));
  assert.deepEqual(lost(1, rep.data.defUnits), Object.fromEntries(Object.keys(rep.data.defUnits).map((k) => [k, rep.data.defLost[k] || 0])));
  // na 24 uur niet meer
  sql('UPDATE replays SET created_at = ?', now - 25 * 3600000);
  const old = await call('GET', `/replay?id=${id}`, null, a.cookie);
  assert.equal(old.status, 410);
  assert.match(old.data.error, /24 uur/);
});

test('replay: een overval die automatisch verliep, kan je naspelen vanuit het logboek', () => {
  const s = newTownState(0, 'greece');
  ensureTerritory(s, 7);
  advance(s, 0, 1);
  s.units = { spear: 6, archer: 4 };
  const c = s.terr.camp;
  c.next = null;
  c.raid = { start: 1000, at: 2000, n: 9 };
  advance(s, 3000, 1);
  const e = s.terr.log.find((l) => /^raid-(won|lost)$/.test(l.kind));
  assert.ok(e && e.rp, 'recept in het logboek');
  assert.equal(e.rp.n, 9);
  assert.deepEqual(e.rp.home, { spear: 6, archer: 4 });
  const rec = raidReplay(s, e, { town: 'Teststad', name: 'Anna', color: '#2e6fb5' });
  assert.equal(rec.role, 'def');
  const st = replayBattle(rec, calibrate(rec));
  stepTo(st, FATE.end + 60000);
  assert.equal(battleOutcome(st).attWins, e.kind === 'raid-lost');
  // de verliezen van je dorp in de replay = die van de overval
  for (const k of Object.keys(e.rp.home)) {
    const alive = st.units.filter((u) => u.s === 1 && u.k === k && u.hp > 0).reduce((a, u) => a + aliveN(u), 0);
    assert.equal(e.rp.home[k] - alive, rec.res.defLost[k] || 0, k);
  }
});

test('replay: ook als je zelf "Automatisch" kiest (uitslagkaartje) en bij een roverskamp', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 9, bots: 0 })).status, 200);
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'egypt' });
  const b = await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greece' });
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 30, '$.units.archer', 6)");
  const bert = db.raw.prepare("SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Bert'").get().id;
  assert.equal((await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { spear: 12 }, mode: 'auto' }, a.cookie)).status, 200);
  // Anna is online als haar leger aankomt en koos 'Automatisch', Bert is er niet: meteen uitgerekend
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'attack'", now - 5000);
  sql("UPDATE players SET last_seen = 0 WHERE name = 'Bert'");
  const st = await call('GET', '/state', null, a.cookie);
  assert.equal(st.data.battles.length, 0, 'geen slag om te openen');
  const won = JSON.parse(db.raw.prepare("SELECT r.data FROM reports r JOIN players p ON p.id = r.player_id WHERE p.name = 'Anna' ORDER BY r.id DESC").get().data);
  assert.equal((await call('GET', `/replay?id=${won.replay}`, null, b.cookie)).data.replay.role, 'def');
  // roverskamp
  const camp = db.raw.prepare('SELECT id FROM camps ORDER BY level LIMIT 1').get().id;
  assert.equal((await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp, units: { spear: 15, archer: 6 } }, a.cookie)).status, 200);
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'attack' AND target_kind = 'camp'", now - 120000);
  await call('GET', '/state', null, b.cookie);
  const reports = (await call('GET', '/reports', null, a.cookie)).data.reports;
  const rep = (await call('GET', `/report?id=${reports.find((x) => /Roverskamp/.test(x.title)).id}`, null, a.cookie)).data.report;
  const rec = (await call('GET', `/replay?id=${rep.data.replay}`, null, a.cookie)).data.replay;
  assert.equal(rec.kind, 'camp');
  assert.equal((await call('GET', `/replay?id=${rep.data.replay}`, null, b.cookie)).status, 404, 'Bert was er niet bij');
  const s2 = replayBattle(rec, calibrate(rec));
  stepTo(s2, FATE.end + 60000);
  assert.equal(battleOutcome(s2).attWins, rep.data.attWins);
});

// ---------- priesters (kathedraal) ----------
import { resolveBattle as rbP } from '../public/shared/battle.js';
import { PRIEST, faith, UNITS as UP } from '../public/shared/rules.js';

test('priester: geloof in de automatische slag (aanval, verdediging, angst) en trainen in de kathedraal', () => {
  assert.equal(faith({ sword: 30 }), 0);
  assert.equal(PRIEST.per, 30); assert.equal(PRIEST.auto, 0.15);
  assert.equal(faith({ sword: 60, priest: 1 }), 0.5);
  assert.equal(faith({ sword: 30, priest: 1 }), 1);
  assert.equal(faith({ sword: 60, priest: 5 }), 1, 'hooguit volle steun');
  assert.equal(faith({ sword: 30, noble: 3, priest: 1 }), 1, 'edelmannen vechten niet: tellen niet mee');
  assert.equal(faith({ priest: 3 }), 0, 'zonder soldaten geen steun');
  const g = (u) => [{ key: 'home', units: u }];
  const a0 = rbP({ attUnits: { sword: 30 }, groups: g({ spear: 20 }) });
  const a1 = rbP({ attUnits: { sword: 30, priest: 2 }, groups: g({ spear: 20 }) });
  assert.ok(a1.A > a0.A * (1 + PRIEST.auto * 0.9), `aanval met priesters ${a1.A} > ${a0.A}`);
  const d1 = rbP({ attUnits: { sword: 30 }, groups: g({ spear: 20, priest: 2 }) });
  assert.ok(d1.D > a0.D, 'verdediging met priesters');
  // angst voor olifanten valt weg bij genoeg priesters
  const e0 = rbP({ attUnits: { elephant: 10 }, groups: g({ spear: 30 }) });
  const e1 = rbP({ attUnits: { elephant: 10 }, groups: g({ spear: 30, priest: 2 }) });
  assert.ok(e1.D > e0.D * 1.2, `angst weg: ${e1.D} > ${e0.D}`);
  // trainen: kathedraal nodig, Gildentijd
  assert.equal(UP.priest.building, 'cathedral');
  const s = bigTown(4);
  s.res = { food: 1e5, wood: 1e5, stone: 1e5, gold: 1e5 };
  assert.match(cTrain(s, 'priest', 1), /Kathedraal/);
  addB(s, 'cathedral', 1, 7, 1);
  assert.equal(cTrain(s, 'priest', 3), null);
});

test('priester: in de live slag moed voor wie bij hem staat, de computer laat hem volgen, deterministisch', () => {
  const mk = () => createBattle({ kind: 'town', att: { sword: 16, archer: 6, priest: 4 }, defGroups: [{ key: 'home', units: { spear: 12, archer: 8, priest: 2 } }], town: siegeTown({ walls: false }), townId: 7, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0 });
  const st = mk();
  let blessed = 0; let priestsCharged = 0; let moved = 0;
  const pr = st.regs.filter((r) => r.k === 'priest');
  assert.ok(pr.length >= 2, 'priesters hebben een eigen regiment');
  for (let t = 2000; t < FB.maxMs + 100000 && st.over == null; t += 1000) {
    stepTo(st, t);
    for (const r of st.regs) if (r.bl && r.k !== 'priest') blessed++;
    for (const r of pr) { if (r.st === 'charge') priestsCharged++; if (r.st === 'move') moved++; }
  }
  assert.ok(st.over != null, 'de slag eindigt');
  assert.ok(blessed > 0, 'regimenten staan bij een priester');
  assert.equal(priestsCharged, 0, 'de computer stuurt priesters niet in de aanval');
  assert.ok(moved > 0, 'priesters volgen het leger');
  // determinisme: in het geheugen en telkens via JSON
  let a = mk(); let b = mk();
  for (let t = 2000; t <= 40000; t += 700) { stepTo(a, t); stepTo(b, t); b = JSON.parse(JSON.stringify(b)); }
  assert.equal(JSON.stringify(a.units), JSON.stringify(b.units));
  assert.equal(JSON.stringify(a.regs), JSON.stringify(b.regs));
});

// ---------- katapult (belegwerkplaats, onderzoek in de Academie) ----------
import { TECHS as TK2, towerRange, CATAPULT } from '../public/shared/rules.js';
import { checkResearch as cRes } from '../public/shared/sim.js';

test('belegwerkplaats: al in het Brons te bouwen, met stormrammen; de katapult pas vanaf het IJzer', () => {
  const s1 = harborTown(1);
  assert.match(cBuild(s1, 'workshop'), /Brons/);
  const s = harborTown(2);
  s.res = { food: 1e5, wood: 1e5, stone: 1e5, gold: 1e5 };
  assert.equal(cBuild(s, 'workshop'), null);
  addB(s, 'workshop', 1, 8, 10);
  assert.equal(cTrain(s, 'ram', 1), null);
  assert.match(cTrain(s, 'catapult', 1), /later tijdperk/);
  assert.deepEqual([1, 2, 3].map((L) => lvlAge('workshop', L)), [2, 2, 3], 'niveau 3 vraagt het IJzer');
});

test('katapult: onderzoek nodig om te bouwen, brandende projectielen daarna; telt tegen muren in de automatische slag', () => {
  assert.equal(TK2.catapult.line, 'siege'); assert.equal(TK2.firestones.row, 2);
  const s = bigTown(5);
  s.res = { food: 1e5, wood: 1e5, stone: 1e5, gold: 1e5 };
  s.tech = {};
  assert.match(cTrain(s, 'catapult', 1), /onderzoek Katapult/);
  addB(s, 'academy', 3, 8, 8);
  assert.match(cRes(s, 'firestones') || '', /Onderzoek eerst Katapult/);
  s.tech.catapult = 1;
  addB(s, 'workshop', 1, 8, 10);
  assert.equal(cTrain(s, 'catapult', 2), null);
  // automatische slag: een katapult telt tegen muren als 2 rammen; met vuur meer
  const g = [{ key: 'home', units: { spear: 5 } }];
  const r = rbP({ attUnits: { sword: 60, ram: 2 }, groups: g, wall: 5 });
  const c = rbP({ attUnits: { sword: 60, catapult: 2 }, groups: g, wall: 5 });
  const f = rbP({ attUnits: { sword: 60, catapult: 2 }, groups: g, wall: 5, attTech: { catapult: 1, firestones: 1 } });
  assert.ok(c.wallHit >= r.wallHit && c.wallEff < r.wallEff, `katapulten ${c.wallHit} >= rammen ${r.wallHit}`);
  // de aanvaller wint: zijn katapulten stonden buiten bereik en verliezen minder dan de rest
  const big = rbP({ attUnits: { sword: 60, catapult: 10 }, groups: [{ key: 'home', units: { spear: 30, archer: 10 } }], wall: 3 });
  assert.ok(big.attWins);
  const lossOf = (k, n) => (n - (big.attLeft[k] || 0)) / n;
  assert.ok(lossOf('catapult', 10) < lossOf('sword', 60) * 0.6, `katapulten ${lossOf('catapult', 10)} tegen zwaarden ${lossOf('sword', 60)}`);
  assert.ok(f.D < c.D, 'brandende projectielen: de muur verdedigt minder');
  // torens: hoger niveau = verder
  assert.ok(towerRange(3) > towerRange(1)); assert.equal(towerRange(1, true), towerRange(1) + 1);
});

test('katapult: schiet van ver op de muur, buiten het bereik van schutters op de muur en torens, vuur raakt ook wie ernaast staat, deterministisch', () => {
  const mk = (techA = {}, techD = {}, att = { sword: 20, archer: 6, catapult: 3 }, dir = { x: -1, y: 0.2 }) => createBattle({ kind: 'town', att, defGroups: [{ key: 'home', units: { spear: 10, archer: 10 } }], town: siegeTown(), townId: 7, dir, aiAtt: true, aiDef: true, now: 0, techA, techD });
  // ook zonder escorte, tegen taxusbogen en torenkruisbogen, uit verschillende richtingen
  for (const [att, dir] of [[undefined, { x: -1, y: 0.2 }], [{ catapult: 5 }, { x: 0.3, y: -1 }], [{ catapult: 4, sword: 10 }, { x: 1, y: 1 }]]) {
    const st = mk({}, { yew: 1, xbow: 1 }, att, dir);
    let far = 0; let wallShots = 0; let hurt = 0; let breach = null; const hp = new Map(); const at = new Map();
    for (const u of st.units) if (u.k === 'catapult') { hp.set(u.id, u.hp); at.set(u.id, u.at); }
    for (let t = 500; t < FB.maxMs && st.over == null && breach == null; t += 100) {
      stepTo(st, t);
      for (const u of st.units) {
        if (u.k !== 'catapult' || u.s !== 0) continue;
        if (u.hp < hp.get(u.id)) hurt += hp.get(u.id) - u.hp;
        hp.set(u.id, u.hp);
        if (u.at !== at.get(u.id) && st.walls.some((w) => w.i + 0.5 === u.ax && w.j + 0.5 === u.ay)) { wallShots++; if (Math.hypot(u.ax - u.x, u.ay - u.y) > CATAPULT.keep - 0.1) far++; }
        at.set(u.id, u.at);
      }
      if (st.walls.some((w) => w.hp <= 0)) breach = t;
    }
    assert.ok(wallShots > 0, 'katapulten beschieten de muur');
    assert.equal(far, wallShots, `elk schot van ver: ${far}/${wallShots}`);
    assert.ok(breach != null && breach < 65000, `een bres na ${breach} ms`); // (was 60 s: 59,7 s, en 60,4 s sinds de rijen bij de opstelling wat verder uit elkaar staan)
    assert.equal(hurt, 0, 'niets op of achter de muur raakt de katapulten');
  }
  assert.ok(CATAPULT.range > FB.ranged + 1 && CATAPULT.men > FB.ranged + 1 && CATAPULT.keep > towerRange(5, true) - 1, 'buiten het bereik van schutters op de muur en torens');
  // brandende projectielen: soldaten naast de inslag krijgen vlammen
  const a = mk({ catapult: 1, firestones: 1 });
  const hp0 = a.units.filter((u) => u.s === 1).reduce((x, u) => x + u.hp, 0);
  stepTo(a, 60000);
  assert.ok(a.units.filter((u) => u.s === 1).reduce((x, u) => x + u.hp, 0) < hp0);
  assert.ok(CATAPULT.fire > 1);
  // determinisme
  let p = mk({ catapult: 1, firestones: 1 }); let q = mk({ catapult: 1, firestones: 1 });
  for (let t = 2000; t <= 50000; t += 900) { stepTo(p, t); stepTo(q, t); q = JSON.parse(JSON.stringify(q)); }
  assert.equal(JSON.stringify(p.units), JSON.stringify(q.units));
  assert.equal(JSON.stringify(p.walls), JSON.stringify(q.walls));
});

// ---------- open veldslag: een aanval onderweg tegemoet gaan ----------
import { interceptPlan as icPlan } from '../public/shared/battle.js';

test('open veldslag: het ontmoetingspunt ligt tussen het leger en de stad, vóór de aankomst', () => {
  const m = { fx: 0, fy: 0, tx: 20, ty: 0, dep: 0, arr: 20 * 3600000 / 8 }; // 20 tegels aan 8 tegels/uur
  const p = icPlan(m, { x: 20, y: 0 }, 8, m.arr / 2, 1); // halverwege vertrekt de verdediger even snel
  assert.ok(Math.abs(p.x - 15) < 0.01 && p.y === 0, `midden tussen leger (10) en stad (20): ${p.x}`);
  assert.ok(p.at > m.arr / 2 && p.at < m.arr);
  const slow = icPlan(m, { x: 20, y: 0 }, 2, m.arr / 2, 1);
  assert.ok(slow.x > p.x, 'tragere verdedigers ontmoeten het leger dichter bij de stad');
});

test('open veldslag: tegemoet gaan, verliezen of winnen, doorstoten of terugkeren (echte routes)', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json() };
  };
  const reg = async (name, civ) => {
    const headers = { 'content-type': 'application/json' };
    const res = await handle({ request: new Request('http://x/api/register', { method: 'POST', headers, body: JSON.stringify({ name, password: 'geheim123', civ }) }), env });
    return { cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7, bots: 0 })).status, 200);
  const a = await reg('Anna', 'egypt'); const b = await reg('Bert', 'greece'); const c = await reg('Cees', 'persia');
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20, '$.units.archer', 6, '$.units.sword', 30)");
  const bert = one("SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = 'Bert'").id;
  // 1. Anna valt Bert aan; Bert stuurt 30 zwaardvechters tegemoet
  let r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { spear: 15, archer: 6 } }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const A = one("SELECT * FROM marches WHERE kind = 'attack'");
  assert.equal((await call('POST', '/intercept', { march: A.id, units: { spear: 1 } }, a.cookie)).status, 400, 'enkel de verdediger');
  r = await call('POST', '/intercept', { march: A.id, units: { sword: 30, noble: 1 } }, b.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.meetAt > now && r.data.meetAt < A.arrive_at, 'ontmoeting vóór de aankomst');
  assert.equal((await call('POST', '/intercept', { march: A.id, units: { spear: 2 } }, b.cookie)).status, 400, 'niet twee keer');
  const I = one("SELECT * FROM marches WHERE kind = 'intercept'");
  assert.equal(I.target_kind, 'march'); assert.equal(I.target_id, A.id);
  assert.deepEqual(JSON.parse(I.units), { sword: 30 }, 'geen edelman');
  assert.equal(JSON.parse(one('SELECT state FROM towns WHERE id = ?', bert).state).units.sword || 0, 0, 'uit de stad vertrokken');
  // Anna ziet de troepen die haar leger tegemoet gaan (vijandig, zonder aantallen)
  const seen = (await call('GET', '/state', null, a.cookie)).data.marches.find((m) => m.kind === 'intercept');
  assert.ok(seen && !seen.ally && seen.units == null && seen.to.kind === 'march');
  // 2. niemand online: de slag wordt automatisch uitgerekend als ze elkaar ontmoeten; Bert wint
  sql('UPDATE players SET last_seen = 0');
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'intercept'", now - 600000, now - 1000);
  await call('GET', '/state', null, c.cookie);
  assert.equal(one("SELECT COUNT(*) AS n FROM marches WHERE kind = 'attack' AND status = 'out'").n, 0, 'de aanval is gestopt');
  const back = one("SELECT * FROM marches WHERE kind = 'intercept'");
  assert.equal(back.status, 'back');
  assert.ok(Object.values(JSON.parse(back.res)).some((v) => v > 0), 'krijgsbuit mee naar huis');
  const reps = (await call('GET', '/reports', null, b.cookie)).data.reports;
  const rep = (await call('GET', `/report?id=${reps.find((x) => /Open veldslag gewonnen/.test(x.title)).id}`, null, b.cookie)).data.report;
  assert.equal(rep.data.type, 'field'); assert.equal(rep.data.attWins, false);
  const rec = (await call('GET', `/replay?id=${rep.data.replay}`, null, a.cookie)).data.replay;
  assert.equal(rec.kind, 'field');
  const st = replayBattle(rec, calibrate(rec));
  assert.equal(st.kind, 'field');
  stepTo(st, FATE.end + 60000);
  assert.equal(battleOutcome(st).attWins, false, 'de replay eindigt zoals het rapport');
  // 3. Anna valt opnieuw aan; Bert stuurt maar 2 speerdragers: Anna wint en trekt verder naar de stad
  sql("DELETE FROM marches");
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20, '$.units.archer', 6)");
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { spear: 15, archer: 6 } }, a.cookie);
  const A2 = one("SELECT * FROM marches WHERE kind = 'attack'");
  await call('POST', '/intercept', { march: A2.id, units: { spear: 2 } }, b.cookie);
  sql('UPDATE players SET last_seen = 0');
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'intercept'", now - 600000, now - 1000);
  await call('GET', '/state', null, c.cookie);
  const go = one('SELECT * FROM marches WHERE id = ?', A2.id);
  assert.equal(go.status, 'out'); assert.equal(go.fought, 1);
  assert.ok(go.arrive_at > Date.now(), 'nog onderweg naar de stad');
  assert.equal(one("SELECT COUNT(*) AS n FROM marches WHERE kind = 'intercept'").n, 0, 'de onderscheppers sneuvelden');
  // Anna beslist terug te keren
  r = await call('POST', '/march/turnback', { id: A2.id }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(one('SELECT status FROM marches WHERE id = ?', A2.id).status, 'back');
  // 4. beide online: zelf besturen geeft een open slagveld, een verlaten slag wordt afgerond
  sql("DELETE FROM marches");
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20, '$.units.archer', 6)");
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { spear: 10 } }, a.cookie);
  const A3 = one("SELECT * FROM marches WHERE kind = 'attack'");
  await call('POST', '/intercept', { march: A3.id, units: { spear: 10, archer: 6 } }, b.cookie);
  sql("UPDATE marches SET pref_mode = 'manual'"); // allebei kozen ze vooraf: zelf besturen
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'intercept'", Date.now() - 600000, Date.now() - 1000);
  await call('GET', '/state', null, b.cookie);
  const bt = one("SELECT * FROM battles WHERE target_kind = 'field'");
  assert.ok(bt, 'een open veldslag');
  assert.equal(one('SELECT status FROM marches WHERE id = ?', A3.id).status, 'battle');
  const live = (await call('GET', `/battle?id=${bt.id}`, null, b.cookie)).data.battle;
  assert.equal(live.status, 'live'); assert.equal(live.kind, 'field'); assert.equal(live.state.kind, 'field');
  assert.ok(live.state.meta.view.field, 'open veld in de browser');
  sql('UPDATE battles SET updated_at = ?', Date.now() - FB.staleMs - 1000);
  await call('GET', '/state', null, c.cookie);
  assert.equal(one('SELECT status FROM battles WHERE id = ?', bt.id).status, 'done');
  assert.notEqual(one("SELECT COUNT(*) AS n FROM marches WHERE status = 'battle'").n, 1, 'geen leger blijft hangen');
  assert.equal(one("SELECT COUNT(*) AS n FROM marches WHERE status = 'battle'").n, 0);
});
