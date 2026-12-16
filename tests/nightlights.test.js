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

// Ramen gaan soms aan en uit (mensen worden wakker of gaan slapen); hoeveel er branden, hangt van het uur af.
test('het deel van de ramen dat brandt, volgt het uur: avond bijna alle, diep in de nacht weinig, ochtend weer meer', async () => {
  const { windowLit, litShare } = await import('../public/js/fx.js');
  const share = (h) => {
    let on = 0; let n = 0;
    for (let seed = 1; seed <= 60; seed++) for (let i = 0; i < 20; i++) { on += windowLit(seed, i, 1.8e9 + seed * 977, h, true); n++; }
    return on / n;
  };
  for (const h of [20, 23, 1, 3.5, 5, 8]) assert.ok(Math.abs(share(h) - litShare(h)) < 0.06, `uur ${h}: ${share(h)} i.p.v. ${litShare(h)}`);
  assert.ok(share(20) > 0.8 && share(3.5) < 0.4 && share(23) < share(20) && share(5) > share(3.5));
});

test('een raam gaat soms aan of uit, met een korte overgang, en hetzelfde op elk toestel', async () => {
  const { windowLit, WIN_FADE } = await import('../public/js/fx.js');
  let flips = 0; let wins = 0; let between = 0;
  for (let seed = 1; seed <= 30; seed++) {
    for (let i = 0; i < 10; i++) {
      wins++;
      let prev = null;
      for (let s = 0; s < 7200; s += 1) {
        const v = windowLit(seed, i, 1.8e9 + s, 23, true);
        if (v > 0.001 && v < 0.999) between++;
        const on = v >= 0.5;
        if (prev !== null && on !== prev) flips++;
        prev = on;
      }
    }
  }
  const perHour = flips / wins / 2;
  assert.ok(perHour > 1 && perHour < 8, `${perHour} wissels per raam per uur`);
  // de overgang duurt ±WIN_FADE seconden per wissel (niet langer)
  assert.ok(between <= flips * (WIN_FADE + 1) && between >= flips * (WIN_FADE - 1) * 0.5, `${between} s overgang voor ${flips} wissels`);
  assert.equal(windowLit(5, 3, 1.8e9 + 123.4, 22.5), windowLit(5, 3, 1.8e9 + 123.4, 22.5));
});
