// Gebouwen in vier richtingen (b.r = kwartslagen met de klok mee) en de 3D-modellen die meedraaien.
import { MAN } from '../public/js/gaits.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newTownState, ensureTerritory, doBuild, doMove, checkMove, doRotate, checkRotate, canRotate, rotOf, canPlaceAt } from '../public/shared/sim.js';
import { render, rotateScene, Scene } from '../public/js/render3d.js';
import { build, HAS_3D } from '../public/js/models3d.js';
import { figureScene } from '../public/js/figmodels.js';

function town() {
  const s = newTownState(0, 'greek');
  ensureTerritory(s, 3);
  s.buildings.find((b) => b.type === 'tc').level = 5;
  s.res = { food: 90000, wood: 90000, stone: 90000, gold: 90000 };
  return s;
}
const freeSpot = (s, type) => { for (let y = -2; y < 16; y++) for (let x = -2; x < 16; x++) if (canPlaceAt(s, type, x, y)) return [x, y]; return null; };

test('draaien: bouwen in een richting, op de plek draaien, verplaatsen met een nieuwe richting', () => {
  const s = town();
  const [x, y] = freeSpot(s, 'house');
  const h = doBuild(s, 'house', x, y, 0, 1, 3);
  assert.equal(h.r, 3);
  assert.equal(rotOf(h), 3);
  const h0 = doBuild(s, 'house', ...freeSpot(s, 'house'), 0, 1);
  assert.equal(h0.r, undefined, 'richting 0 wordt niet bewaard');
  assert.throws(() => doBuild(s, 'house', ...freeSpot(s, 'house'), 0, 1, 7), /richting/);
  // op de plek draaien: gratis, ook het stadscentrum; dezelfde richting = fout
  const res = { ...s.res };
  doRotate(s, h.id, 0);
  assert.equal(h.r, undefined, 'terug naar 0: niets bewaard');
  doRotate(s, h.id, 1);
  assert.equal(h.r, 1);
  assert.deepEqual(s.res, res, 'draaien kost niets');
  assert.match(checkRotate(s, h.id, 1), /al in die richting/);
  const tc = s.buildings.find((b) => b.type === 'tc');
  doRotate(s, tc.id, 2);
  assert.equal(tc.r, 2);
  assert.match(checkRotate(s, s.buildings.find((b) => b.type === 'wall').id, 1), /Muren/);
  assert.ok(!canRotate('harbor'), 'het havenhuis kijkt altijd naar het water');
  assert.ok(canRotate('cathedral') && canRotate('farm'));
  // verplaatsen: op dezelfde plek mag enkel als de richting verandert
  assert.match(checkMove(s, h.id, h.x, h.y), /staat daar al/);
  assert.match(checkMove(s, h.id, h.x, h.y, 1), /staat daar al/);
  assert.equal(checkMove(s, h.id, h.x, h.y, 2), null);
  doMove(s, h.id, h.x, h.y, 2);
  assert.equal(h.r, 2);
  const [nx, ny] = freeSpot(s, 'house');
  doMove(s, h.id, nx, ny); // zonder richting: blijft zoals het stond
  assert.equal(h.r, 2);
  assert.equal(h.x, nx);
  assert.match(checkMove(s, h.id, nx + 40, ny, 1), /niet staan/);
  // na JSON heen en terug (zoals in de database) hetzelfde
  const c = JSON.parse(JSON.stringify(s));
  assert.equal(c.buildings.find((b) => b.id === h.id).r, 2);
});

// een scène met allerlei vormen (en materialen met een eigen middelpunt) om te draaien
function sampleScene() {
  const s = new Scene();
  const m = { k: 'plain', c: [0.7, 0.4, 0.3] };
  s.box(-0.4, -0.3, 0, 0.2, 0.35, 0.4, { k: 'stone', c: [0.7, 0.68, 0.6] });
  s.gable(-0.42, -0.32, 0.22, 0.37, 0.4, 0.25, 'x', { k: 'tiles', c: [0.6, 0.3, 0.2] });
  s.hcyl('y', 0.3, 0.1, 0.08, -0.2, 0.3, { k: 'target', cx: 0.3, cz: 0.1, r: 0.08, ax: 'y' });
  s.hcyl('x', 0.38, 0.12, 0.05, -0.1, 0.2, m);
  s.cyl(0.3, -0.3, 0.06, 0, 0.5, m);
  s.cone(0.3, -0.3, 0.09, 0.5, 0.7, m);
  s.ell(-0.2, 0.3, 0.5, 0.12, 0.05, 0.08, { k: 'glaze', c: [0.2, 0.6, 0.6], cx: -0.2, cy: 0.3 });
  s.cap([0.1, 0.4, 0], [0.25, 0.45, 0.3], 0.02, m);
  s.rcone([-0.3, -0.35, 0.1], [-0.25, -0.4, 0.35], 0.04, 0.02, m, [1.4, 0.8, 1]);
  s.frustum(0.0, 0.45, 0.06, 0.03, 0, 0.2, m, [1.3, 0.7, 1], true);
  s.oell([0.35, 0.1, 0.4], [[0.8, 0.6, 0], [-0.6, 0.8, 0], [0, 0, 1]], [0.08, 0.04, 0.02], m);
  s.win('y', 0.35, -0.2, -0.1, 0.1, 0.25);
  s.anchors = { flag: [0.1, -0.2, 0.9] };
  return s;
}

test('3D: vier kwartslagen geven exact hetzelfde beeld; een kwartslag verwisselt x en y', () => {
  const opts = { apron: 0.5, ao: 2, aa: true };
  const a = render(sampleScene(), 1.5, opts);
  const s4 = sampleScene();
  for (let k = 0; k < 4; k++) rotateScene(s4, 1);
  const b = render(s4, 1.5, opts);
  assert.equal(a.w, b.w); assert.equal(a.h, b.h);
  let worst = 0;
  for (let i = 0; i < a.data.length; i++) worst = Math.max(worst, Math.abs(a.data[i] - b.data[i]));
  assert.ok(worst <= 2, `zelfde beeld na 4 kwartslagen (verschil ${worst})`);
  // een kwartslag: (x, y) -> (-y, x)
  const s1 = rotateScene(sampleScene(), 1);
  assert.deepEqual(s1.anchors.flag.map((v) => Math.round(v * 1000) / 1000), [0.2, 0.1, 0.9]);
  const hc = s1.prims.find((p) => p.t === 4 && p.r === 0.08);
  assert.equal(hc.ax, 'x', 'liggende cilinder langs y komt langs x te liggen');
  assert.equal(hc.mat.ax, 'x', 'schietschijf draait mee');
  const gz = s1.prims.find((p) => p.mat.k === 'glaze');
  assert.deepEqual([gz.mat.cx, gz.mat.cy].map((v) => Math.round(v * 1000) / 1000), [-0.3, -0.2]);
  assert.deepEqual([gz.rx, gz.ry], [0.05, 0.12]);
  for (const p of s1.prims) assert.ok(p.bb.every(Number.isFinite) && p.bb[0] <= p.bb[3] && p.bb[1] <= p.bb[4]);
});

test('3D: elk gebouw in elke richting', () => {
  for (const type of HAS_3D) {
    for (let r = 0; r < 4; r++) {
      const sc = build(type, 3, 'persia', 0, r);
      assert.ok(sc.prims.length > 10, `${type} ${r}`);
      for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `${type} ${r}: geldige vorm`);
    }
  }
  const img = render(build('range', 2, null, 0, 1), 0.5, { ao: 0 });
  let filled = 0;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i]) filled++;
  assert.ok(filled > 500, 'gedraaide schietbaan is zichtbaar');
});

test('schaal: figuren op het erf zijn even groot, hoe het gebouw ook geschaald is', () => {
  // de priesters op het voorplein van de kathedraal (geschaald x1,5 en hoger) waren vroeger 1,5x zo groot als een mens
  const top = (sc) => Math.max(...sc.prims.map((p) => p.bb[5]));
  const cat = build('cathedral', 1, null);
  assert.ok(top(cat) > 2.8, `kathedraal torent boven de stad uit (${top(cat).toFixed(2)})`);
  const mill = build('mill', 3, null);
  assert.ok(top(cat) > top(mill) * 1.8, 'kathedraal (niveau 1) veel hoger dan een molen');
  // de priester op het voorplein (ontwerp x 0,72 -> 1,08 na de schaal): even hoog als dezelfde figuur in het spel
  // (figuren op het erf zitten niet in het beeld: build() geeft hun plaats en grootte in scene.actors, zie yardlife.js)
  const pr = cat.actors.find((a) => a.L.look === 'priest' && Math.abs(a.x - 1.08) < 0.01 && Math.abs(a.y) < 0.01);
  assert.ok(pr, 'priester gevonden');
  assert.ok(Math.abs(pr.s - 1) < 1e-6 && Math.abs(pr.z) < 1e-6, `priester even groot als in het spel (${pr.s})`);
  // hetzelfde gebouw mét de figuren in het beeld (baked)
  const ps = build('cathedral', 1, null, 0, 0, false, true).prims.filter((p) => p.bb[0] > 0.95 && p.bb[3] < 1.25 && p.bb[1] > -0.15 && p.bb[4] < 0.15);
  const ref = top(figureScene('p', { body: '#ece4d0', look: 'priest', weapon: 'staff' }, 'idle', 0)); const ph = Math.max(...ps.map((p) => p.bb[5]));
  assert.ok(ps.length > 10 && Math.abs(ph - ref * MAN) < 0.03, `ook als hij in het beeld staat (${ph.toFixed(3)} / ${(ref * MAN).toFixed(3)})`);
});
