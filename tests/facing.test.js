// Figuren in 8 richtingen: yawScene draait een 3D-figuur over een willekeurige hoek (de straal draait naar de eigen ruimte
// van elke vorm), en figures.js kiest de richting uit een verplaatsing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { render, rotateScene, yawScene } from '../public/js/render3d.js';
import { figureScene } from '../public/js/figmodels.js';
import { octant, octantScreen, sideOf, mirrorOct, faceVec } from '../public/js/figures.js';

const OPTS = { ground: false, ao: 2, fill: 0.5 };
const alphaMask = (r) => { const m = []; for (let i = 3; i < r.data.length; i += 4) m.push(r.data[i] > 127 ? 1 : 0); return m; };

test('yawScene: hoek 0 verandert niets, een kwartslag geeft hetzelfde silhouet als rotateScene', () => {
  const L = { team: '#3f7fd9', weapon: 'spear', helmet: '#8e959f', armor: 1 };
  const a = render(figureScene('h', L, 'walk', 3), 1, OPTS);
  const b = render(yawScene(figureScene('h', L, 'walk', 3), 0), 1, OPTS);
  assert.deepEqual([...b.data], [...a.data], 'hoek 0: zelfde beeld als vroeger (zelfde sleutel in de cache)');
  // een kwartslag: yawScene (straal gedraaid) en rotateScene (vormen gedraaid) moeten dezelfde vorm geven
  for (const kind of ['p', 'h', 'r']) {
    const y = render(yawScene(figureScene(kind, L, 'walk', 2), Math.PI / 2), 1, OPTS);
    const q = render(rotateScene(figureScene(kind, L, 'walk', 2), 1), 1, OPTS);
    assert.equal(y.w, q.w, `${kind}: zelfde breedte`); assert.equal(y.h, q.h, `${kind}: zelfde hoogte`);
    const my = alphaMask(y); const mq = alphaMask(q);
    let diff = 0; let on = 0;
    for (let i = 0; i < my.length; i++) { if (my[i] !== mq[i]) diff++; if (mq[i]) on++; }
    assert.ok(on > 50 && diff / on < 0.03, `${kind}: silhouet gelijk (${diff} van ${on} pixels anders)`);
  }
});

test('yawScene: elke figuur in alle 8 richtingen zichtbaar en met geldige vormen', () => {
  for (const kind of ['p', 'h', 'k', 'w', 'e', 'r', 'c', 'g', 's', 'a']) {
    for (let d = 1; d < 8; d++) {
      const sc = yawScene(figureScene(kind, { team: '#c0392b' }, 'walk', d), (d * Math.PI) / 4);
      for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite) && p.yaw && p.lbb, `${kind} ${d}: geldige gedraaide vorm`);
    }
    const r = render(yawScene(figureScene(kind, { team: '#c0392b' }, 'walk', 1), (3 * Math.PI) / 4), 1, OPTS);
    let filled = 0;
    for (let i = 3; i < r.data.length; i += 4) if (r.data[i] > 0) filled++;
    assert.ok(filled > 60, `${kind}: zichtbaar beeld in richting 3 (${filled} pixels)`);
  }
});

test('richting uit een verplaatsing: 8 richtingen, scherm en tegels, met wat speling tegen flikkeren', () => {
  // tegels: 0 = +x (rechtsonder), 1 = +x+y (onder), 2 = +y (linksonder), 4 = -x (linksboven), 6 = -y (rechtsboven)
  assert.deepEqual([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, y]) => octant(x, y)), [0, 1, 2, 3, 4, 5, 6, 7]);
  // scherm: rechts = 7, onder = 1, links = 3, boven = 5, rechtsonder (langs een tegelrand) = 0
  assert.equal(octantScreen(64, 0), 7); assert.equal(octantScreen(0, 32), 1); assert.equal(octantScreen(-64, 0), 3);
  assert.equal(octantScreen(0, -32), 5); assert.equal(octantScreen(32, 16), 0);
  // vlak naast de grens blijft de vorige richting; duidelijk verder niet meer
  const edge = Math.PI / 8 + 0.05;
  assert.equal(octant(Math.cos(edge), Math.sin(edge), 0), 0);
  assert.equal(octant(Math.cos(edge), Math.sin(edge)), 1);
  assert.equal(octant(Math.cos(0.75), Math.sin(0.75), 0), 1);
  assert.equal(octant(0, 0, 5), 5, 'stilstaan: de vorige richting');
  // links op het scherm (gespiegelde getekende figuren): 2, 3, 4; spiegelbeeld wisselt x en y
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(sideOf), [1, 1, -1, -1, -1, 1, 1, 1]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(mirrorOct), [2, 1, 0, 7, 6, 5, 4, 3]);
  const [vx, vy] = faceVec(7); assert.ok(vx > 0.99 && Math.abs(vy) < 1e-9, 'richting 7 = recht naar rechts');
});
