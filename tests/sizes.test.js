// Grotere gebouwen (2x2, kathedraal en monument 3x3): bestaande steden herplaatsen wat niet meer past, gratis.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newTownState, ensureTerritory, canPlaceAt, occupied, doMove, checkMove, checkUpgrade, toPlace, isPlaced, placeNear, publicSummary, doBuild,
} from '../public/shared/sim.js';
import { BUILDINGS, SIZE_V, GREW, grewSince } from '../public/shared/rules.js';

// een stad van voor de nieuwe groottes (alles 1x1, dicht op elkaar)
function oldTown(bot = false) {
  const s = newTownState(0, 'greek');
  delete s.szv;
  s.buildings.find((b) => b.type === 'tc').level = 4;
  s.buildings.push(
    { id: 10, type: 'barracks', x: 1, y: 1, level: 3 }, { id: 11, type: 'house', x: 2, y: 1, level: 1 }, // past niet meer
    { id: 12, type: 'market', x: 9, y: 9, level: 2 }, // genoeg plaats rond: blijft staan
    { id: 13, type: 'stable', x: 7, y: 1, level: 1 }, // botst met de smidse
    { id: 14, type: 'monument', x: 2, y: 7, level: 1 }, { id: 15, type: 'house', x: 4, y: 9, level: 1 },
    { id: 16, type: 'smithy', x: 8, y: 1, level: 1 },
  );
  s.nextId = 20;
  s.res = { food: 50000, wood: 50000, stone: 50000, gold: 50000 };
  if (bot) s.bot = { tier: 'gemiddeld', v: 2 };
  return s;
}

test('groottes: 2x2 voor negen gebouwen, de kathedraal en het monument 3x3', () => {
  for (const t of ['barracks', 'range', 'stable', 'market', 'workshop', 'academy', 'guild', 'lodge', 'court']) assert.equal(BUILDINGS[t].size, 2, t);
  assert.equal(BUILDINGS.monument.size, 3);
  assert.equal(BUILDINGS.cathedral.size, 3);
  assert.equal(BUILDINGS.house.size, 1);
  assert.equal(BUILDINGS.smithy.size, 1);
  for (const t of GREW) assert.ok(BUILDINGS[t].size > 1);
  const s = newTownState(0, 'greek');
  assert.equal(s.szv, SIZE_V, 'een nieuwe stad heeft meteen de nieuwe groottes');
  ensureTerritory(s, 3);
  s.buildings.find((b) => b.type === 'tc').level = 5; // het monument kan pas in de Kroontijd
  s.res = { food: 50000, wood: 50000, stone: 50000, gold: 50000 };
  const m = doBuild(s, 'monument', 0, 0, 0, 1);
  const occ = occupied(s);
  assert.equal([...occ.values()].filter((b) => b === m).length, 9, 'het monument neemt 9 tegels');
  assert.equal(canPlaceAt(s, 'barracks', 2, 2), false, 'overlapt het monument');
  assert.equal(canPlaceAt(s, 'barracks', 3, 3), true);
  assert.equal(canPlaceAt(s, 'barracks', 0, 8), true);
});

test('groottes: een oude stad herplaatst wat niet meer past; het blijft werken; plaatsen is gratis', () => {
  const s = oldTown();
  ensureTerritory(s, 7);
  assert.equal(s.szv, SIZE_V);
  assert.ok(s.szm, 'de stad weet dat er iets veranderde (melding)');
  const rp = toPlace(s).map((b) => b.type).sort();
  assert.deepEqual(rp, ['barracks', 'monument', 'stable'], JSON.stringify(rp));
  assert.ok(isPlaced(s.buildings.find((b) => b.id === 12)), 'de markt past nog en blijft staan');
  // niet op de kaart, wel nog geteld
  const occ = occupied(s);
  assert.ok(![...occ.values()].some((b) => b.rp));
  assert.equal(publicSummary(s).buildings, s.buildings.filter((b) => b.type !== 'wall').length);
  // verbeteren pas na het herplaatsen
  assert.match(checkUpgrade(s, 10), /plaats het eerst opnieuw/);
  // herplaatsen: gratis en meteen
  const res = { ...s.res };
  const spot = placeNear(s, 'barracks', 1, 1, 10);
  assert.ok(spot);
  assert.equal(checkMove(s, 10, spot.x, spot.y), null);
  doMove(s, 10, spot.x, spot.y);
  assert.equal(s.buildings.find((b) => b.id === 10).rp, undefined);
  assert.deepEqual(s.res, res, 'kost niets');
  assert.equal(s.builds.length, 0, 'geen bouwtijd');
  assert.equal(checkUpgrade(s, 10), null);
  // niet op een plek waar het niet past
  const mon = s.buildings.find((b) => b.id === 14);
  assert.ok(checkMove(s, 14, 9, 9), 'daar staat de markt');
  // een gebouw dat herplaatst moet worden mag terug op zijn eigen plek als die intussen vrij is
  s.buildings = s.buildings.filter((b) => b.id !== 15);
  const ok = canPlaceAt(s, 'monument', mon.x, mon.y, mon.id);
  if (ok) assert.equal(checkMove(s, 14, mon.x, mon.y), null);
  // tweede keer: niets meer te doen
  const before = JSON.stringify(s);
  ensureTerritory(s, 7);
  assert.equal(JSON.stringify(s), before);
});

test('groottes: een bot plaatst zijn vergrote gebouwen zelf', () => {
  const s = oldTown(true);
  ensureTerritory(s, 9);
  assert.equal(toPlace(s).length, 0);
  const seen = new Set();
  for (const b of s.buildings) {
    if (!isPlaced(b)) continue;
    const z = BUILDINGS[b.type].size;
    for (let dx = 0; dx < z; dx++) for (let dy = 0; dy < z; dy++) {
      const k = `${b.x + dx},${b.y + dy}`;
      assert.ok(!seen.has(k), `overlap op ${k}`);
      seen.add(k);
    }
  }
});

// versie 3 (dec. 2026): Adelshof 2x2, kathedraal 3x3, monument 3x3 (kleiner)
test('groottes v3: Adelshof en kathedraal herplaatsen als ze niet meer passen; het monument blijft staan', () => {
  assert.deepEqual([...grewSince(2)].sort(), ['cathedral', 'court']);
  assert.ok(grewSince(1).has('barracks') && grewSince(1).has('court'), 'een heel oude stad kijkt alles na');
  const s = newTownState(0, 'greek');
  s.szv = 2; // een stad met de groottes van november
  s.buildings.find((b) => b.type === 'tc').level = 5;
  s.buildings.push(
    { id: 30, type: 'court', x: 1, y: 1, level: 2 }, { id: 31, type: 'house', x: 2, y: 2, level: 1 }, // past niet meer
    { id: 32, type: 'cathedral', x: 9, y: 9, level: 1 }, // genoeg plaats rond: blijft staan
    { id: 33, type: 'monument', x: 1, y: 5, level: 3 }, // was 4x4, nu 3x3: past altijd
    { id: 34, type: 'barracks', x: 5, y: 1, level: 1 }, // al 2x2 in versie 2: niet opnieuw nakijken
  );
  s.nextId = 40;
  ensureTerritory(s, 7);
  assert.equal(s.szv, SIZE_V);
  assert.ok(s.szm);
  assert.deepEqual(toPlace(s).map((b) => b.id), [30]);
  for (const id of [32, 33, 34]) assert.ok(isPlaced(s.buildings.find((b) => b.id === id)), `gebouw ${id} blijft staan`);
  const spot = placeNear(s, 'court', 1, 1, 30);
  assert.ok(spot);
  doMove(s, 30, spot.x, spot.y);
  assert.equal(toPlace(s).length, 0);
  const occ = occupied(s);
  assert.equal([...occ.values()].filter((b) => b.id === 32).length, 9, 'de kathedraal neemt 9 tegels');
  assert.equal([...occ.values()].filter((b) => b.id === 30).length, 4, 'het Adelshof neemt 4 tegels');
});
