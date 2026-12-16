// Ramen 's nachts: enkel ramen die de kijker echt ziet, krijgen licht (geen gloed door de muren heen), met hun vorm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { render, rotateScene, Scene } from '../public/js/render3d.js';
import { build } from '../public/js/models3d.js';

// een blok met een raam vooraan links (+y), vooraan rechts (+x) en achteraan (-y, -x)
function block() {
  const s = new Scene();
  s.box(-0.3, -0.3, 0, 0.3, 0.3, 0.5, 'plain');
  s.win('y', 0.3, -0.06, 0.06, 0.2, 0.36); // vooraan links: zichtbaar
  s.win('x', 0.3, -0.06, 0.06, 0.2, 0.36); // vooraan rechts: zichtbaar
  s.win('y', -0.312, -0.06, 0.06, 0.2, 0.36); // achteraan: niet te zien
  s.win('x', -0.312, -0.06, 0.06, 0.2, 0.36); // achteraan: niet te zien
  return s;
}

test('ramen aan de achterkant van een gebouw lichten niet op; ramen vooraan wel, met hun vorm', () => {
  const r = render(block(), 1, { ao: 0 });
  assert.equal(r.lights.length, 4);
  const [a, b, c, d] = r.lights;
  assert.equal(a[4], 1); assert.equal(b[4], 1);
  assert.equal(c[4], 0); assert.equal(d[4], 0);
  // breedte op het scherm: + = langs x (linkervoorkant), - = langs y (rechtervoorkant); halve hoogte = 0.08 x ZPX
  assert.ok(a[2] > 0 && b[2] < 0);
  assert.ok(Math.abs(Math.abs(a[2]) - 0.06 * 32) < 1e-9);
  assert.ok(Math.abs(a[3] - 0.08 * 39.19) < 1e-9);
});

test('na een kwartslag ligt een raam langs de andere as en blijven de zichtbare ramen zichtbaar', () => {
  const s = rotateScene(block(), 1);
  assert.deepEqual(s.lights.map((l) => l[3]), [1, 0, 1, 0]);
  const r = render(s, 1, { ao: 0 });
  // q = 1: +x komt links vooraan (+y), dus het raam van +x (b) is nog zichtbaar, dat van +y (a) zit nu achteraan rechts
  assert.deepEqual(r.lights.map((l) => l[4]), [0, 1, 1, 0]);
});

test('elk huis heeft verlichte ramen vooraan, maar niet al zijn ramen (achterkant)', () => {
  const r = render(build('house', 3, null, 0, 0), 1, { ao: 0 });
  const seen = r.lights.filter((l) => l[4] >= 0.8).length;
  assert.ok(seen > 0, 'geen enkel zichtbaar raam');
  assert.ok(seen < r.lights.length, 'ook de ramen achteraan zouden oplichten');
});
