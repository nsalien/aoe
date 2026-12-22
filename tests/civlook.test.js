// Eigen uitzicht per volk (gebouwen, muren, poorten, ...) staat enkel aan in een seizoen met civLook (seasonRules, v >= 3).
// Uit = precies het oude uitzicht: build() zonder own en muren/poorten zonder volk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonRules, SEASON_V } from '../public/shared/rules.js';
import { build, gateScene } from '../public/js/models3d.js';
import { wallTileScene } from '../public/js/walls3d.js';

const CIVS = ['yamato', 'egypt', 'greek', 'babylon', 'persia', 'vikings', 'chinese', 'turks'];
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
  const seg = { m: [1, 0, 1, 0], o: [1, 0], t: 0, v: 0, level: 3 };
  const gate = { level: 3, ax: 'x', st: 0 };
  for (const civ of CIVS) {
    assert.equal(sig(wallTileScene({ ...seg, civ: null })), sig(wallTileScene(seg)));
    assert.notEqual(sig(wallTileScene({ ...seg, civ })), sig(wallTileScene(seg)), `${civ}: eigen muur`);
    assert.equal(sig(gateScene({ ...gate, civ: null })), sig(gateScene(gate)));
    assert.notEqual(sig(gateScene({ ...gate, civ })), sig(gateScene(gate)), `${civ}: eigen poort`);
  }
});

test('Vikingen: altijd hun eigen gebouwen, ook in een ouder seizoen', async () => {
  const S3 = await import('../public/js/sprite3d.js');
  S3.setCivLook(false);
  assert.equal(S3.lookCiv('vikings'), 'vikings');
  assert.equal(S3.lookCiv('greek'), null);
  assert.equal(S3.lookCiv(null), null);
  S3.setCivLook(true);
  assert.equal(S3.lookCiv('greek'), 'greek');
  S3.setCivLook(false);
});

// Elk volk heeft een eigen ontwerp voor elk gebouw (behalve steengroeve en goudmijn: rotsen zijn overal gelijk); elk type, niveau en
// richting klopt, en elk niveau ziet er anders uit dan het vorige.
const FILES = { yamato: 'YAMATO', egypt: 'EGYPT', greek: 'GREEK', babylon: 'BABYLON', persia: 'PERSIA', vikings: 'VIKINGS', chinese: 'CHINESE', turks: 'TURKS' };
const TYPES = ['house', 'barracks', 'range', 'stable', 'smithy', 'market', 'storage', 'lumber', 'tower', 'workshop', 'monument', 'tc', 'harbor', 'mill', 'academy', 'guild', 'lodge', 'court', 'cathedral'];
const MAX = { workshop: 3, academy: 3, lodge: 3, court: 3, cathedral: 3 };
for (const [civ, name] of Object.entries(FILES)) {
  test(`${civ}: elk gebouw heeft een eigen ontwerp dat klopt in elk niveau en elke richting`, async () => {
    const own = (await import(`../public/js/${civ}3d.js`))[name];
    for (const type of TYPES) {
      assert.equal(typeof own[type], 'function', `${civ}: geen eigen ${type}`);
      let prev = '';
      for (let level = 1; level <= (MAX[type] || 5); level++) {
        for (let rot = 0; rot < 4; rot++) {
          const s = build(type, level, civ, type === 'harbor' ? rot : 0, type === 'harbor' ? 0 : rot, true);
          const seen = s.prims.filter((p) => !p.px).length; // (px = deel van een huid: enkel voor de schaduw)
          assert.ok(seen > 5 && seen < 2400, `${type} ${level}: ${seen} vormen`);
          for (const p of s.prims) assert.ok(p.bb.every(Number.isFinite), `${type} ${level}: vorm zonder maat`);
          for (const [k, a] of Object.entries(s.anchors || {})) if (a) assert.ok(Array.isArray(a) && a.length === 3 && a.every(Number.isFinite), `${type} ${level}: anker ${k}`);
          if (!rot) { const q = sig(s); assert.notEqual(q, prev, `${type} ${level}: zelfde als het vorige niveau`); prev = q; }
        }
      }
    }
  });
}

test('huizen: elk volk heeft drie verschillende soorten, en geen twee volkeren hetzelfde huis', () => {
  const all = new Map();
  for (const civ of CIVS) for (let level = 1; level <= 5; level++) for (let v = 0; v < 3; v++) {
    const q = sig(build('house', level, civ, v, 0, true)); const me = `${civ} huis ${level} soort ${v}`;
    assert.ok(!all.has(q), `${me} is gelijk aan ${all.get(q)}`); all.set(q, me);
  }
});
