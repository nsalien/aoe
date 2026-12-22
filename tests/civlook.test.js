// Eigen uitzicht per volk (gebouwen, muren, poorten, ...) staat enkel aan in een seizoen met civLook (seasonRules, v >= 3).
// Uit = precies het oude uitzicht: build() zonder own en muren/poorten zonder volk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonRules, SEASON_V } from '../public/shared/rules.js';
import { build, wallScene, gateScene } from '../public/js/models3d.js';

const CIVS = ['yamato', 'egypt', 'greek', 'babylon', 'persia'];
const sig = (s) => JSON.stringify(s.prims.map((p) => [p.t, p.bb, p.mat && p.mat.k]));

test('civLook: enkel in een nieuw seizoen (v >= 3)', () => {
  assert.equal(seasonRules({ opts: '{}' }).civLook, false); // wereld van december 2026
  assert.equal(seasonRules({ opts: '{"v":2,"hiddenRelics":true}' }).civLook, false); // seizoen 2
  assert.equal(seasonRules({ opts: JSON.stringify({ v: SEASON_V }) }).civLook, true); // een nieuwe wereld via /admin.html
  assert.ok(SEASON_V >= 3);
  // seizoen 3 houdt de regels van seizoen 2
  const r3 = seasonRules({ opts: { v: 3 } });
  assert.equal(r3.firstOnMonument, true);
  assert.equal(r3.relicCancel, false);
  // de browser krijgt het resultaat mee als world.rules
  assert.equal(seasonRules({ rules: r3 }).civLook, true);
});

test('civLook: zonder own het oude gebouw, met own het ontwerp van het volk', () => {
  for (const civ of CIVS) {
    for (const type of ['house', 'barracks', 'tc', 'farm']) {
      const old = build(type, 3, civ, 0, 0);
      assert.equal(sig(build(type, 3, civ, 0, 0, false)), sig(old), `${civ} ${type}: uit = zoals vroeger`);
      const own = build(type, 3, civ, 0, 0, true);
      assert.ok(own.prims.length > 0);
      assert.notEqual(sig(own), sig(old), `${civ} ${type}: aan = eigen ontwerp`);
    }
  }
});

test('civLook: muren en poorten zonder volk blijven de gewone', () => {
  const seg = { dx: 1, dy: 0.2, h: 1.1, level: 3, tower: false };
  const gate = { level: 3, ax: 'x', st: 0 };
  for (const civ of CIVS) {
    assert.equal(sig(wallScene({ ...seg, civ: null })), sig(wallScene(seg)));
    assert.notEqual(sig(wallScene({ ...seg, civ })), sig(wallScene(seg)), `${civ}: eigen muur`);
    assert.equal(sig(gateScene({ ...gate, civ: null })), sig(gateScene(gate)));
    assert.notEqual(sig(gateScene({ ...gate, civ })), sig(gateScene(gate)), `${civ}: eigen poort`);
  }
});
