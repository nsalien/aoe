// Mensenmaat (storey.js): niemand steekt met zijn hoofd boven een deur, een luifel of de muren van zijn gebouw uit
import test from 'node:test';
import assert from 'node:assert/strict';
import { build, HAS_3D } from '../public/js/models3d.js';
import { Scene } from '../public/js/render3d.js';
import { measure, raise, doors, solid, low, TALL_MAN, HEAD } from '../public/js/storey.js';
import { MAN, CYCLE, GAITS, strideOf } from '../public/js/gaits.js';
import { FIG_K } from '../public/js/figures.js';
import { BUILDINGS } from '../public/shared/rules.js';

const CIVS = [null, 'yamato', 'egypt', 'greek', 'babylon', 'persia', 'chinese', 'turks', 'vikings'];
const all = (fn) => { for (const t of HAS_3D) if (!t.startsWith('gift')) for (const c of CIVS) for (let L = 1; L <= BUILDINGS[t].maxLevel; L++) fn(build(t, L, c, 0, 0, !!c), `${t} ${c} ${L}`, t, c, L); };
const m = { k: 'plain', c: [1, 1, 1] };

test('mensenmaat: elk gebouw van elk volk: een mens kan door de hoofddeur en staat rechtop onder afdak, luifel en kraam', () => {
  let n = 0; const small = []; const bad = [];
  all((s, id, t) => {
    const { doors: D0, room } = measure(s, true); const D = D0.filter((d) => d[3]); // (niet elk ontwerp heeft een echte deur: tenten, afdaken)
    if (D.length) { n++; const h = Math.max(...D.map((d) => d[0])); if (h < TALL_MAN * 0.86) small.push(`${id}: ${h.toFixed(2)}`); }
    if (['farm', 'storage', 'mill', 'quarry', 'harbor'].includes(t)) return; // (schuren op palen, waterraderen, rotsen, onder de steiger: daar komt niemand)
    const l = room.filter((q) => q[0] > 0.24 /* lager = een tafel */ && q[0] < TALL_MAN - 0.03 && Math.max(Math.abs(q[2]), Math.abs(q[3])) < s.size / 2 - 0.15); // (niet de pannen op het muurtje aan de rand)
    if (l.length > 14) bad.push(`${id}: ${l.length} plekken, ${Math.min(...l.map((q) => q[0])).toFixed(2)}`);
  });
  // een koepel van de Perzische voorraadkelder en enkele lage houten schuurtjes van de Vikingen: kruipdeurtjes, zoals in het echt
  assert.ok(n > 450, `genoeg nagekeken (${n})`); assert.deepEqual(small.filter((q) => !/^(storage persia 1|(smithy|mill) vikings [45]|lumber vikings 3)/.test(q)), []);
  assert.deepEqual(bad.filter((q) => !/^(lumber persia [12]|range vikings|workshop null)/.test(q)), []); // (een schuin dak, een stormram)
});

test('mensenmaat: het gildehuis van de Turken: de kamelen op de binnenplaats blijven onder de muren', () => {
  for (let L = 1; L <= 5; L++) {
    const s = build('guild', L, 'turks', 0, 0, true); const camels = s.actors.filter((a) => a.k === 'k'); assert.ok(camels.length, `${L}: kamelen`);
    const wall = Math.max(...s.prims.filter((p) => p.t === 0 && p.bb[1] < -0.8 && p.bb[3] - p.bb[0] > 1).map((p) => p.bb[5])); // de achterste vleugel
    assert.ok(wall > 0.62 * MAN * 1.05, `${L}: muur ${wall.toFixed(2)}`);
  }
});

test('mensenmaat: het gelijkvloers wordt hoger, de rest schuift mee en blijft aan elkaar', () => {
  const s = new Scene(); s.size = 2;
  s.box(-0.5, -0.5, 0, 0.5, 0.5, 0.6, m); s.box(-0.07, 0.496, 0, 0.07, 0.512, 0.25, { k: 'door', c: [0.4, 0.2, 0.1] }); // huis met een deur van 0,25
  s.gable(-0.5, -0.5, 0.5, 0.5, 0.6, 0.3, 'x', m); s.ell(0, 0, 0.9, 0.1, 0.1, 0.08, m, 0.9); // zadeldak met een koepeltje erop
  solid((q) => { q.cyl(0.8, 0.8, 0.05, 0, 0.12, m); q.cyl(0.8, 0.8, 0.02, 0.12, 0.2, m); })(s); // een ton: rekt niet uit
  low((q) => q.box(-0.9, 0.9, 0, 0.9, 0.93, 0.2, m))(s); // een muurtje
  s.anchors = { flag: [0, 0, 0.98] }; s.actors = [{ x: 0.7, y: 0.7, z: 0 }]; s.lights = [[0, 0.5, 0.45, 0, 0.05, 0.05]];
  const [house, door, roof, dome, tun, lid, fence] = s.prims; const span = roof.bb[5] - roof.bb[2];
  doors(raise(s)); const up = house.bb[5] - 0.6;
  assert.ok(Math.abs(door.bb[5] - HEAD) < 1e-6 && door.bb[2] === 0, `deur ${door.bb[5]}`); assert.ok(Math.abs(up - (HEAD - 0.25)) < 1e-6);
  assert.ok(Math.abs(roof.bb[2] - house.bb[5]) < 1e-6 && Math.abs(roof.bb[5] - roof.bb[2] - span) < 1e-6, 'het dak ligt op de muur en houdt zijn vorm');
  assert.ok(Math.abs(dome.zmin - roof.bb[5]) < 1e-6 && Math.abs(dome.rz - 0.08) < 1e-9, 'de koepel staat op de nok, even rond');
  assert.deepEqual([tun.z0, tun.z1, lid.z0, lid.z1], [0, 0.12, 0.12, 0.2]); assert.ok(fence.bb[5] <= 0.271 && fence.bb[5] >= 0.2, 'een muurtje blijft lager dan een mens');
  assert.ok(Math.abs(s.anchors.flag[2] - 0.98 - up) < 1e-6 && Math.abs(s.lights[0][2] - 0.45 - up) < 1e-6 && s.actors[0].z === 0);
});

test('mensenmaat: figuren, erven en de lengte van een pas rekenen met dezelfde maat', () => {
  assert.equal(FIG_K, MAN); assert.ok(Math.abs(CYCLE.p.walk - strideOf(GAITS.walk) * MAN) < 1e-12 && Math.abs(CYCLE.h.run - strideOf(GAITS.gallop) * MAN) < 1e-12);
});
