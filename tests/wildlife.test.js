// Dieren, vogels en golven (wildlife.js, wings.js, critters3d.js, contour.js, water.js): enkel beeld, maar het moet altijd kloppen: geen eend
// op het droge, geen lijsten die blijven groeien, geen punten zonder plaats (NaN), en in een rustige stad of een slag geen dieren op de grond.
import test from 'node:test';
import assert from 'node:assert/strict';

// een canvas dat enkel nakijkt of alle getallen echte getallen zijn
let calls = 0; const bad = [];
const ctx = new Proxy({ globalAlpha: 1, getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({ setTransform() {} }), canvas: { width: 1200, height: 800 } }, {
  get: (o, k) => (k in o ? o[k] : (...a) => { calls++; for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) bad.push(`${String(k)}(${a})`); }), set: (o, k, v) => { o[k] = v; return true; },
});
let last = null;
const canvas = () => { // (tekenen doet hier niets; enkel de pixels van een tegel worden bewaard)
  const cv = { width: 1, height: 1 }; const own = { canvas: cv, createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), putImageData: (d) => { last = d; }, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
  const g = new Proxy(own, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } }); cv.getContext = () => g; return cv;
};
globalThis.window = { devicePixelRatio: 1, innerWidth: 1400, innerHeight: 900, addEventListener() {} }; globalThis.addEventListener = () => {}; globalThis.document = { addEventListener() {}, hidden: false, createElement: canvas }; globalThis.setInterval = () => 0; globalThis.DOMMatrix = class {};
globalThis.Path2D = class { moveTo() {} lineTo() {} quadraticCurveTo() {} closePath() {} };

const { trace, crest } = await import('../public/js/contour.js');
const { surfTile, lakeField } = await import('../public/js/water.js');
const W = await import('../public/js/wings.js');
const C = await import('../public/js/critters3d.js');
const { Wildlife, SeaLife } = await import('../public/js/wildlife.js');
const { render, Scene, yawScene } = await import('../public/js/render3d.js');
const { territory, TILE, inTerr, tileIndex, T_MIN, T_MAX } = await import('../public/shared/territory.js');
const { CIVS } = await import('../public/shared/rules.js');

test('hoogtelijnen zijn doorlopend: een ronde vijver geeft één gesloten lijn, met het land rechts van de looprichting', () => {
  const N = 60; const F = new Float32Array(N * N); for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) F[v * N + u] = 1 - Math.hypot(u - 30, v - 30) / 25;
  const L = trace(F, N, 0, 0, N, N, 2, 0.4); assert.equal(L.length, 1); assert.ok(L[0].closed); const p = L[0].p; const at = (i) => [p[(i * 2) % p.length], p[(i * 2 + 1) % p.length]];
  for (let i = 0; i < p.length / 2; i++) { const [x, y] = at(i); assert.ok(Math.abs(Math.hypot(x - 30, y - 30) - 15) < 0.4, 'op de juiste hoogte'); const [a, b] = at(i + 1); const du = a - x; const dv = b - y; const nx = -dv; const ny = du; if (Math.hypot(du, dv) > 0.5) assert.ok(nx * (x - 30) + ny * (y - 30) > 0, 'de normaal wijst naar het land'); }
  // twee eilandjes in één blok, en een lijn die aan de rand van het blok ophoudt
  for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) F[v * N + u] = Math.max(1 - Math.hypot(u - 14, v - 14) / 10, 1 - Math.hypot(u - 60, v - 44) / 12); const M = trace(F, N, 0, 0, N, N, 1, 0.3); assert.equal(M.length, 2); assert.equal(M.filter((q) => q.closed).length, 1);
  assert.ok(crest(3, 3) === 1 && crest(3, 9) === 0 && crest(3, 1.5) > 0 && crest(3, 1.5) < 1, 'een golf heeft een kop en een uitloper');
});

test('de watertegels sluiten naadloos aan (geen lijn waar het patroon zich herhaalt)', () => {
  for (const k of [0, 1]) {
    surfTile(k); const N = last.width; const d = last.data; const v = (x, y) => (d[(y * N + x) * 4] > 60 ? 1 : -1) * d[(y * N + x) * 4 + 3]; let seam = 0; let inside = 0;
    for (let i = 0; i < N; i++) { seam += Math.abs(v(N - 1, i) - v(0, i)) + Math.abs(v(i, N - 1) - v(i, 0)); inside += Math.abs(v(100, i) - v(101, i)) + Math.abs(v(i, 100) - v(i, 101)); }
    assert.ok(seam < inside * 1.6 + N, `tegel ${k}: naad ${seam}, binnenin ${inside}`);
  }
});

test('elke vogel en vlinder heeft in elke richting en stand een echte plaats', () => {
  bad.length = 0; for (const k of Object.keys(W.BIRDS)) for (let i = 0; i < 16; i++) { const o = { a: i * 0.4, ph: i, amp: (i % 4) / 3, bank: (i % 3) - 1, pitch: i % 2 ? 0.4 : 0, zoom: i % 3, legs: i % 5 === 0 }; W.drawBird(ctx, 10, 10, k, o); W.birdShadow(ctx, 10, 10, k, o, 2, 0.1); }
  for (let m = 0; m < W.MOTHS.length; m++) for (let i = 0; i < 8; i++) W.drawButterfly(ctx, 5, 5, m, i, i / 6, 1, 3); W.drawDragonfly(ctx, 1, 1, 2, 1, 50); W.drawPigeon(ctx, 1, 1, 'dove', { a: 4, peck: 1 }); assert.deepEqual(bad, []);
});

test('3D-dieren: elke soort en houding heeft een beeld, draaien verandert het, en een lam is kleiner dan een ooi', () => {
  const kinds = [[C.DUCK.drake, 2], [C.DUCK.hen, 2], [C.DUCK.chick, 1], [C.DUCK.mandarin, 2], [C.DUCK.casarca, 2], [C.DUCK.swan, 2], ...Object.values(C.WADER).map((k) => [k, 3]), [C.HARE, 5], [C.HARE + 1, 5]]; const O = { ground: false, ao: 3, aoLen: 0.09, fill: 0.5 };
  for (const [k, n] of kinds) for (let q = 0; q < n; q++) { const r = render(C.critterScene(C.critterV(k, q, (k + q) % 8)), 2, O); assert.ok(r.w > 6 && r.h > 6 && r.w < 60 && r.h < 60, `soort ${k} houding ${q}: ${r.w} x ${r.h}`); }
  const size = (L, mode, f = 0) => { const s = new Scene(); C.sheepScene(s, L, mode, f); const r = render(yawScene(s, 0), 2, O); let n = 0; for (let i = 3; i < r.data.length; i += 4) if (r.data[i] > 128) n++; return n; };
  const ewe = size({}, 'idle'); assert.ok(size({ look: 'lamb' }, 'idle') < ewe * 0.6); assert.ok(size({ look: 'ram' }, 'idle') > ewe); for (const m of ['walk', 'graze', 'lie']) assert.ok(size({}, m, 3) > 100, m);
});

// een stad om dieren in los te laten
function town(id, civ) {
  const terr = territory(id); const lakes = []; for (let j = T_MIN; j < T_MAX; j++) for (let i = T_MIN; i < T_MAX; i++) if (terr.tiles[tileIndex(i, j)] === TILE.WATER) lakes.push([i + 0.5, j + 0.5]);
  const w = (x, y) => ({ x: (x - y) * 32, y: (x + y) * 16 }); const pd = terr.pond;
  return { terr, state: { buildings: [{ type: 'tc', x: 7, y: 7 }] }, pond: pd, pasture: terr.pasture, lakeComps: lakeField(lakes, 5, 10).comps, lilies: [0, 1, 2, 3].map((k) => ({ gx: pd.x + k * 0.5 - 0.8, gy: pd.y })), flowerSpots: Array.from({ length: 60 }, (_, k) => w(20 + (k % 8), 2 + (k >> 3))), visTrees: terr.trees.map((t) => ({ ...t, kind: 16 })), walkers: [], boats: [], isExplored: () => true, walkGrid: () => ({ solid: (x, y) => x > 6.8 && x < 10 && y > 6.8 && y < 10 }), civ };
}
const DAY = { dark: 0, warm: 0, hour: 13 }; const NIGHT = { dark: 1, warm: 0, hour: 23 }; const DUSK = { dark: 0.35, warm: 0.8, hour: 19 };

test('tien minuten in de stad van elk volk: eenden blijven op het water, de kudde op de wei, en niets stapelt zich op', () => {
  [...Object.keys(CIVS), 'none'].forEach((civ, n) => {
    const tw = town(3 + n, civ); const L = new Wildlife(tw); L.reset(civ, false); bad.length = 0; calls = 0; const c = { x: (tw.pond.x - tw.pond.y) * 32, y: (tw.pond.x + tw.pond.y) * 16 }; const V = { x0: c.x - 500, y0: c.y - 320, x1: c.x + 500, y1: c.y + 320 }; let t = 0;
    assert.ok(L.sheep.some((q) => q.kind === 'lamb') && L.sheep.some((q) => q.kind === 'ram'), 'lam en ram'); assert.ok(L.ducks.length >= 4, `${civ}: eenden`);
    for (let k = 0; k < 7500; k++) {
      t += 80; const light = k < 4500 ? DAY : k < 6000 ? DUSK : NIGHT; L.update(80, t, V, 2, light); L.night = light.dark;
      if (k % 9 === 0) { const out = []; L.items(out, () => true); for (const it of out) { assert.ok(Number.isFinite(it.depth)); it.draw(ctx); } L.drawWater(ctx); L.drawAir(ctx, light.dark); L.drawNight(ctx, light.dark); }
      if (k % 400 === 200) { L.startle(c.x, c.y); const s = L.sheep[0]; L.startle((s.gx - s.gy) * 32, (s.gx + s.gy) * 16); L.scatter(); }
      if (k % 50 === 0) for (const d of L.ducks) { const i = Math.floor(d.gx); const j = Math.floor(d.gy); assert.ok(inTerr(i, j) && tw.terr.tiles[tileIndex(i, j)] === TILE.WATER, `${civ}: eend op het droge`); }
      if (k % 50 === 0) for (const s of L.sheep) assert.ok(Math.hypot(s.gx - tw.pasture.x, s.gy - tw.pasture.y) < 5, `${civ}: schaap van de wei af`);
    }
    assert.deepEqual(bad.slice(0, 3), [], civ); assert.ok(calls > 1000); assert.ok(L.rings.length <= 41 && L.leaves.length <= 95 && L.fish.length < 10 && L.sky.flocks.length <= 2 && L.sky.soar.length <= 4, 'niets stapelt zich op');
  });
});

test('rustige stad: enkel de kudde, stil. Slagveld: geen dieren op de grond, wel raven', () => {
  const tw = town(9); const L = new Wildlife(tw); L.reset('greek', false); const out = []; L.items(out, () => true, true); assert.equal(out.length, L.sheep.length); const p = L.sheep.map((q) => q.gx); for (const it of out) it.draw(ctx); assert.deepEqual(L.sheep.map((q) => q.gx), p);
  const B = new Wildlife(tw); B.reset('greek', true); for (let k = 0; k < 50; k++) B.update(50, k * 50, { x0: -500, y0: 0, x1: 500, y1: 600 }, 2, DAY); const o2 = []; B.items(o2, () => true); assert.equal(o2.length, 0); assert.ok(B.sky.soar.length && B.sky.soar.every((q) => q.kind === 'raven')); B.startle(0, 0); B.drawAir(ctx, 0);
});

test('op zee: dolfijnen en walvis enkel in diep water', () => {
  const w = { size: 56, bakeInfo: { eAt: (x, y) => (Math.hypot(x - 28, y - 28) < 24 ? 0.6 : 0.1) }, shipAt: [{ gx: 60, gy: 20 }] }; const to = (x, y) => ({ x: (x - y) * 20, y: (x + y) * 10 }); const inv = (x, y) => ({ x: (x / 20 + y / 10) / 2, y: (y / 10 - x / 20) / 2 });
  const S = new SeaLife(w, to, inv); bad.length = 0; const c = to(54, 30); let pods = 0; let whales = 0; for (let k = 0; k < 6000; k++) { S.update(60, k * 60, { x0: c.x - 400, y0: c.y - 250, x1: c.x + 400, y1: c.y + 250 }, 1.5, 0); if (k % 5 === 0) { S.drawSea(ctx); S.drawAir(ctx, 0); } if (S.pods.length) { pods++; for (const p of S.pods) assert.ok(S.sea(p.x, p.y)); } if (S.whale) { whales++; assert.ok(S.sea(S.whale.x, S.whale.y)); } }
  assert.ok(pods && whales, 'er kwamen dolfijnen en een walvis'); assert.deepEqual(bad.slice(0, 3), []); assert.ok(S.gulls.length <= 14 && S.drops.length < 200 && S.rings.length < 60);
});
