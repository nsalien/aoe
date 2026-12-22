// Lopen zonder zweven en zonder door gebouwen te gaan (motion.js, gaits.js): enkel voor het beeld in de browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAITS, CYCLE, legAt, strideOf } from '../public/js/gaits.js';
import { Mover, Squad, WalkGrid, makePath, pathAt } from '../public/js/motion.js';
import { T_MIN, T_MAX, T_W, tileIndex } from '../public/shared/territory.js';

const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

test('de voet die op de grond staat, blijft op zijn plaats terwijl het lichaam vooruit gaat', () => {
  for (const [name, g] of Object.entries(GAITS)) {
    const stride = strideOf(g);
    const spot = legAt(0, g)[0];
    for (let u = 0; u < g.D; u += 0.01) {
      const [x, z] = legAt(u, g);
      assert.ok(Math.abs(x + u * stride - spot) < 1e-9, `${name}: de voet glijdt niet`);
      assert.ok(z >= 0 && z <= g.heel + 1e-9, `${name}: de voet blijft beneden`);
    }
    // de overgang van staan naar zwaaien en terug: geen sprongen
    assert.ok(Math.abs(legAt(g.D - 1e-6, g)[0] - legAt(g.D + 1e-6, g)[0]) < 1e-3, `${name}: loskomen`);
    assert.ok(Math.abs(legAt(1 - 1e-6, g)[0] - legAt(0, g)[0]) < 1e-3, `${name}: neerkomen`);
  }
});

test('de pas volgt uit de afgelegde weg: traag of snel, dezelfde weg geeft evenveel stappen', () => {
  for (const speed of [0.2, 0.45, 0.65]) {
    const m = new Mover('a'); m.step(0, 0, 0, 'p');
    const p0 = m.ph; let x = 0; let t = 0;
    while (x < 2) { t += 16; x += (speed * 16) / 1000; m.step(x, 0, t, 'p'); if (t > 400) assert.ok(m.moving); }
    assert.ok(!m.run, 'stappen, niet lopen');
    assert.ok(Math.abs((m.ph - p0) * CYCLE.p.walk - x) < 0.08, `${speed}: ${(m.ph - p0) * CYCLE.p.walk} ~ ${x}`);
    // stilstaan: de benen staan ook stil
    for (let k = 0; k < 60; k++) m.step(x, 0, (t += 16), 'p');
    const p1 = m.ph; m.step(x, 0, t + 16, 'p');
    assert.equal(m.ph, p1); assert.equal(m.moving, false);
  }
  const r = new Mover('b'); let t = 0; for (let x = 0; x < 2; x += 0.02) r.step(x, 0, (t += 16), 'p');
  assert.ok(r.run, 'wie snel gaat, loopt');
  assert.ok(r.phase >= 0 && r.phase < TAU);
});

test('omdraaien gaat via de tussenliggende richtingen', () => {
  const m = new Mover('c'); let t = 0; let x = 0;
  for (let k = 0; k < 40; k++) m.step((x += 0.008), 0, (t += 16), 'p');
  assert.equal(m.face, 0);
  const seen = [0];
  for (let k = 0; k < 60; k++) { m.step((x -= 0.008), 0, (t += 16), 'p'); if (m.face !== seen[seen.length - 1]) seen.push(m.face); }
  assert.equal(m.face, 4);
  for (let i = 1; i < seen.length; i++) { const d = Math.abs(seen[i] - seen[i - 1]); assert.ok(d === 1 || d === 7, `sprong ${seen.join(' ')}`); }
});

// een willekeurig stadje: gebouwen die elkaar niet raken of juist tegen elkaar staan, een muur met een poort, wat water
function town() {
  const bs = []; const used = new Set();
  for (let k = 0; k < 400 && bs.length < 26; k++) {
    const size = rnd() < 0.6 ? 1 : 2; const x = Math.floor(rnd() * 13); const y = Math.floor(rnd() * 13); let ok = true;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) if (x + i > 12 || y + j > 12 || used.has(`${x + i},${y + j}`)) ok = false;
    if (!ok) continue;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) used.add(`${x + i},${y + j}`);
    bs.push({ x, y, size, type: 'house' });
  }
  const walls = new Set();
  for (let i = -1; i <= 13; i++) for (const [x, y] of [[i, -1], [i, 13], [-1, i], [13, i]]) if (!((x === 6 || x === 7) && y === 13)) walls.add(tileIndex(x, y));
  return new WalkGrid(bs, new Uint8Array(T_W * T_W), walls);
}

test('niemand loopt door een gebouw of een muur', () => {
  let routes = 0;
  for (let q = 0; q < 8; q++) {
    const grid = town();
    for (let k = 0; k < 60; k++) {
      const pick = () => grid.free(T_MIN + 1 + rnd() * (T_MAX - T_MIN - 2), T_MIN + 1 + rnd() * (T_MAX - T_MIN - 2));
      const a = pick(); const b = pick(); const p = grid.path(a, b);
      if (!p) continue; // helemaal ingesloten door gebouwen
      routes++;
      for (let d = 0; d <= p.len; d += 0.04) { const c = pathAt(p, d); assert.ok(!grid.solid(c.x, c.y, 0.06), `route ${q}/${k}: door een gebouw op ${c.x.toFixed(2)},${c.y.toFixed(2)}`); }
      const e = pathAt(p, p.len); assert.ok(Math.hypot(e.x - b.x, e.y - b.y) < 0.6, 'komt aan');
    }
  }
  assert.ok(routes > 380, `genoeg routes getest (${routes})`);
});

test('een groep stapt achter elkaar rond de gebouwen en blijft bij elkaar', () => {
  for (let q = 0; q < 6; q++) {
    const grid = town(); const sq = new Squad(q); const kinds = ['sword', 'sword', 'archer', 'spear', 'knight', 'ram'];
    const a = grid.free(6.8, 16); const b = grid.free(3.5, 5.5);
    if (!grid.path(a, b)) continue;
    const T = 24000; const seg = { x0: a.x, y0: a.y, x1: b.x, y1: b.y, t0: 1000, t1: 1000 + T, moving: true };
    let prev = null;
    for (let t = 1000; t < 1000 + T + 6000; t += 33) {
      sq.update(kinds, t < seg.t1 ? seg : { ...seg, moving: false }, t, grid);
      const now = sq.figs.map((f) => [f.x, f.y]);
      now.forEach(([x, y], i) => {
        assert.ok(!grid.solid(x, y, 0.12), `figuur ${i} in een gebouw op ${x.toFixed(2)},${y.toFixed(2)}`);
        if (prev) assert.ok(Math.hypot(x - prev[i][0], y - prev[i][1]) < 0.2, 'niemand verspringt');
      });
      prev = now;
    }
    for (const f of sq.figs) assert.ok(Math.hypot(f.x - b.x, f.y - b.y) < 2.6, 'iedereen is er');
  }
});

test('makePath/pathAt: gelijkmatig over de hele weg', () => {
  const p = makePath([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }]);
  assert.equal(p.len, 7);
  assert.deepEqual(pathAt(p, 5), { x: 3, y: 2 }); assert.deepEqual(pathAt(p, -1), { x: 0, y: 0 }); assert.deepEqual(pathAt(p, 99), { x: 3, y: 4 });
});
