// Grafische fouten die ooit in het spel zaten: wie sneuvelt of op de muur staat, bordjes, het slagveld in het wild, lijnen en
// legers op de wereldkaart, en het pad naar het havenhuis. Met een nagebootst canvas dat net als de browser een negatieve straal weigert.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.window = globalThis.window || { devicePixelRatio: 1, innerWidth: 1400, innerHeight: 900, isSecureContext: false, addEventListener() {} };
Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8, userAgent: 'test' }, configurable: true });
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k), key: () => null, length: 0 };
globalThis.addEventListener = () => {};
globalThis.setInterval = () => 0;
const radius = (...r) => { if (r.some((q) => !(q >= 0))) throw new Error(`negatieve straal ${r}`); };
function fakeCtx() {
  const own = { ellipse: (x, y, rx, ry) => radius(rx, ry), arc: (x, y, r) => radius(r), getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), measureText: () => ({ width: 10 }),
    createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }), createPattern: () => ({ setTransform() {} }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) };
  return new Proxy(own, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
globalThis.document = { addEventListener() {}, hidden: false, createElement: () => { const c = fakeCtx(); return { width: 1, height: 1, style: {}, addEventListener() {}, getContext: () => c }; } };
let made = 0;
globalThis.Worker = class { postMessage(m) { made++; setTimeout(() => this.onmessage({ target: this, data: { id: m.id, scale: m.scale, w: 20, h: 30, ox: -5, oy: -20, lights: [], anchors: {}, bmp: { width: 20, height: 30 } } }), 0); } };
globalThis.Path2D = class { moveTo() {} lineTo() {} quadraticCurveTo() {} };

const SV = await import('../public/js/siegeview.js');
const A = await import('../public/js/art.js');
const { apart } = await import('../public/js/world.js');
const { shownPart, alongRoute, cutRoute } = await import('../public/js/roads.js');
const { makePath } = await import('../public/js/motion.js');
const { propScene } = await import('../public/js/propmodels.js');
const { render } = await import('../public/js/render3d.js');
const sim = await import('../public/shared/sim.js');
const { territory, tileIndex, TILE } = await import('../public/shared/territory.js');

test('wie nog moet vallen (de klok van de browser loopt achter op de slag) laat het beeld niet mislukken', async () => {
  // met een klaar 3D-beeld (een nepwerker 'maakt' het meteen): dan tekent het spel er een liggende schaduw onder
  const FIG = await import('../public/js/figures.js');
  const draw = () => { for (const k of ['hoplite', 'berserker', 'yabusame']) for (const die of [-3, -0.5, 0, 0.5, 1, 1.2]) FIG.uniqueUnit(fakeCtx(), k, 0, 0, { s: 1, team: '#336699', die, face: 3 }); A.person(fakeCtx(), 0, 0, { s: 1, body: '#555', die: -0.1, face: 3 }); };
  draw(); await new Promise((ok) => { setTimeout(ok, 30); });
  assert.ok(made > 0, 'er zijn 3D-beelden gevraagd en gemaakt'); draw();
});

test('bordje van een regiment: altijd bij zijn eigen soldaten, ook als het rond een hoek van de muur staat', () => {
  // dicht bij elkaar: boven het midden en boven de hoogste soldaat
  const block = []; for (let i = 0; i < 9; i++) block.push([100 + (i % 3) * 14, 200 + Math.floor(i / 3) * 10, 168 + Math.floor(i / 3) * 10]);
  const b = SV.bannerSpot(block, 114, 210, 30);
  assert.equal(b.x, 114); assert.equal(b.top, 168);
  // twee rijen langs een hoek van de muur (een V): in het midden staat niemand
  const wall = []; for (let i = 0; i < 6; i++) { wall.push([i * 40, 200 - i * 20, 168 - i * 20]); wall.push([440 - i * 40, 200 - i * 20, 168 - i * 20]); }
  const cx = wall.reduce((a, q) => a + q[0], 0) / 12; const cy = wall.reduce((a, q) => a + q[1], 0) / 12;
  const w = SV.bannerSpot(wall, cx, cy, 30);
  assert.ok(wall.some((q) => Math.abs(q[0] - w.x) <= 30 && q[2] - w.top < 45 && q[2] >= w.top - 1), 'vlak boven een echte soldaat');
});

test('wie op de muur sneuvelt, ligt daarna op de grond aan de binnenkant, ook als het muurstuk instort', () => {
  const st = { t0: 1000, wallL: 2, plaza: { x: 6, y: 6 }, grid: '.'.repeat(400), box: { x0: -2, y0: -2, w: 20, h: 20 } };
  let up = 10; let now = 1000;
  const v = Object.assign(Object.create(SV.SiegeView.prototype), { falls: new Map(), zs: new Map(), bv: { state: st, clock: () => now },
    zOf: () => up, wallSpot: () => ({ x: 0.5, y: 4.4, ax: 'y', i: 0, j: 4 }), pieceAt: () => ({ m: [0, 1, 0, 1], o: [0, -1], t: 0 }) });
  // muur langs y op tegel x = 0, de buitenkant is -x
  const u = { id: 7, hp: 0, died: 500, x: 0.5, y: 4.4 };
  now = 1500; const a = v.drawPos(u, u); assert.equal(a.z, 10, 'begint op de weergang');
  now = 1700; const m = v.drawPos(u, u); assert.ok(m.z > 0 && m.z < 10 && m.x > 0.5, 'valt naar binnen');
  now = 2600; up = 0; const e = v.drawPos(u, u); // het muurstuk is weg
  assert.equal(e.z, 0); assert.ok(e.x > 1 && e.x < 1.6, `binnen, naast de muur (${e.x})`); assert.ok(e.dep > 0 + 4 + 1, 'vóór de muur getekend');
  assert.deepEqual(v.drawPos({ id: 8, hp: 0, died: 500, x: 9, y: 9 }, { x: 9, y: 9 }), { x: 9, y: 9, z: 0, ax: null, f: 0 }, 'op de grond: blijft waar hij viel');
});

test('uitknippen op de wereldkaart: gaten die elkaar raken, zitten nooit in dezelfde knip', () => {
  const q = [[0, 0, 40, 20], [30, 5, 70, 25], [100, 0, 140, 20], [60, 0, 105, 10], [35, 10, 45, 15]];
  const sets = apart(q);
  assert.equal(sets.flat().length, q.length);
  for (const s of sets) for (const a of s) for (const b of s) if (a !== b) assert.ok(a[0] >= b[2] || a[2] <= b[0] || a[1] >= b[3] || a[3] <= b[1]);
});

test('leger op de wereldkaart: van stadsrand tot stadsrand, en een ontmoeting onderweg valt op dezelfde plek', () => {
  const R = makePath([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 6 }]);
  assert.ok(Math.abs(shownPart(R.len, 0, 1.9, 1.9) * R.len - 1.9) < 1e-9); assert.ok(Math.abs(shownPart(R.len, 1, 1.9, 0.75) * R.len - (12 - 0.75)) < 1e-9);
  let last = -1; for (let f = 0; f <= 1; f += 0.05) { const p = shownPart(R.len, f, 1.9, 1.9); assert.ok(p > last && p >= 0 && p <= 1); last = p; }
  const near = shownPart(2, 1, 1.9, 1.9) - shownPart(2, 0, 1.9, 1.9); assert.ok(near > 0.35, 'vlak naast elkaar: het leger beweegt nog altijd');
  const f = 0.37; const foe = alongRoute(R, shownPart(R.len, f, 1.9, 1.9)); const mine = cutRoute(R, 1, shownPart(R.len, f, 1.9, 1.9)); const end = mine.pts[mine.pts.length - 1];
  assert.ok(Math.hypot(foe.x - end.x, foe.y - end.y) < 1e-6);
});

test('nieuwe 3D-spullen: bouwplaats in elk stadium, hut, platgebrand kamp en de boot in twee richtingen', () => {
  const list = []; for (let n = 1; n <= 4; n++) for (let s = 0; s < 4; s++) list.push(['site', n * 10 + s]);
  for (let v = 0; v < 3; v++) list.push(['hut', v]); for (let v = 0; v < 12; v++) list.push(['boat', v]); list.push(['campruin', 0]);
  for (const [k, v] of list) { const sc = propScene(k, v); assert.ok(sc.prims.length > 5, `${k} ${v}`); for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `${k} ${v}: geldige vorm`); }
  const top = (v) => Math.max(...propScene('site', v).prims.map((p) => p.bb[5] ?? 0)); assert.ok(top(13) > top(10), 'een bouwplaats groeit');
  const r = render(propScene('site', 11), 1, { ao: 2, fill: 0.3 }); let n = 0; for (let i = 3; i < r.data.length; i += 4) if (r.data[i]) n++; assert.ok(n > 200);
});

test('het paadje naar het havenhuis loopt niet door het water', async () => {
  const { buildDress } = await import('../public/js/towndress.js'); let seen = 0;
  for (let id = 1; id <= 40 && seen < 12; id++) {
    const s = sim.newTownState(0, 'greek'); s.buildings[0].level = 4; sim.ensureTerritory(s, id);
    const tiles = territory(id).tiles;
    for (const q of sim.shoreSpots(s).slice(0, 3)) {
      const x = q.x ?? q.i ?? q[0]; const y = q.y ?? q.j ?? q[1];
      const t = { ...s, buildings: [...s.buildings, { id: 50, type: 'harbor', x, y, level: 2 }] };
      const d = buildDress({ state: t, seed: id, wallTiles: [], shadows() {} });
      for (const p of d.paths) { seen++; for (const [gx, gy] of p) assert.notEqual(tiles[tileIndex(Math.floor(gx), Math.floor(gy))], TILE.WATER, `stad ${id}, havenhuis op ${x},${y}`); }
    }
  }
  assert.ok(seen >= 5, `genoeg paadjes nagekeken (${seen})`);
});

// Eigen omgeving per volk: grond, bomen, plein en straten, en de streek op de wereldkaart (de Chinezen en Turken hadden die lang niet)
test('elk volk heeft een eigen omgeving, en alles wat daarin staat bestaat', async () => {
  const { CIV_IDS } = await import('../public/shared/rules.js');
  const { GROUND_PAL } = await import('../public/js/town.js'); const { CIV_DRESS } = await import('../public/js/towndress.js');
  const { BIOME } = await import('../public/js/worldmap.js'); const { EARTH } = await import('../public/js/worldtown.js');
  const { CIV_TREES, TREE_COUNT } = await import('../public/js/nature.js'); const { HAS_PROP, TREE_MODELS, LAMP } = await import('../public/js/propmodels.js');
  assert.equal(TREE_COUNT, TREE_MODELS, 'elke 3D-boom heeft een getekende terugval met hetzelfde nummer');
  const looks = new Set();
  for (const c of CIV_IDS) {
    const g = GROUND_PAL[c]; assert.ok(g && BIOME[c] && EARTH[c], `${c}: grond en streek`); looks.add(g.C0.join()); assert.equal(Object.keys(GROUND_PAL.none).filter((k) => !(k in g)).join(), '', `${c}: volledige grond`);
    const t = CIV_TREES[c]; assert.ok(t, `${c}: bomen`);
    for (const l of [t.leafy, t.conifer, t.autumn, t.shore || t.leafy, t.clump.leafy, t.clump.conifer, t.clump.mixed]) { assert.ok(l.length); for (const k of l) assert.ok(Number.isInteger(k) && k < TREE_COUNT, `${c}: boom ${k}`); }
    const d = CIV_DRESS[c]; assert.ok(d && d.plaza.length, `${c}: plein`);
    for (const [k, , , v] of [...d.plaza, ...[d.lamp, d.well, d.house, d.store].flat().filter(Boolean).flatMap((q) => [[q, 0, 0, 0], [q, 0, 0, 1], [q, 0, 0, 2]])]) {
      assert.ok(HAS_PROP.has(k), `${c}: ${k} heeft een model`); const sc = propScene(k, v || 0); assert.ok(sc.prims.length > 1); for (const p of sc.prims) assert.ok(p.bb.every(Number.isFinite), `${k} ${v}: geldige vorm`);
    }
  }
  assert.equal(looks.size, CIV_IDS.length, 'geen twee volkeren op dezelfde grond');
  // de Vikingen, Chinezen, Turken en Babylon delen geen enkele eigen boom met een ander volk (de gewone berk en de cipres daargelaten)
  const all = (c) => new Set(Object.values(CIV_TREES[c]).flatMap((l) => (Array.isArray(l) ? l : Object.values(l).flat())));
  for (const c of ['vikings', 'chinese', 'turks', 'babylon']) { const own = [...all(c)].filter((k) => k > 35); assert.ok(own.length >= 8, `${c}: eigen bomen`); for (const o of CIV_IDS) if (o !== c) for (const k of own) assert.ok(!all(o).has(k), `boom ${k} van ${c} staat ook bij ${o}`); }
  assert.ok([...all('babylon')].every((k) => k > 35), 'Babylon: niets meer gedeeld met Egypte');
  // het licht van een lantaarn hangt in de lantaarn
  for (const [k, l] of Object.entries(LAMP)) assert.ok(propScene(k).prims.some((p) => p.bb.slice(0, 3).every((q, i) => q <= l[i] + 1e-6) && p.bb.slice(3).every((q, i) => q >= l[i] - 1e-6)), k);
});

// Gevonden bij het opnemen van het filmpje (24/12/2026): zodra een relikwie over de kaart reisde, liep het tekenen van de hele
// wereldkaart vast (routePath kreeg een weg in plaats van een lijn).
test('wereldkaart: een reizende relikwie volgt de weg en laat het tekenen niet vastlopen', async () => {
  const { WorldView } = await import('../public/js/world.js');
  const v = Object.create(WorldView.prototype); const spots = []; const lines = [];
  Object.assign(v, { routes: new Map(), hAt: () => 0, way: () => makePath([{ x: 5.5, y: 5.5 }, { x: 15.5, y: 5.5 }, { x: 15.5, y: 12.5 }]),
    sparkle: (c, x, y) => spots.push([x, y]), relicIcon: (c, x, y) => spots.push([x, y]) });
  const ctx = fakeCtx(); ctx.stroke = (p) => lines.push(p);
  const mv = { id: 1, from: { x: 5, y: 5 }, to: { x: 15, y: 12 }, departAt: 0, arriveAt: 1000 };
  for (const now of [0, 500, 1000]) v.drawRelicMove(ctx, mv, now, now);
  assert.equal(lines.length, 3); assert.ok(lines[0] instanceof Path2D, 'de weg is getekend');
  assert.ok(spots.length >= 18 && spots.flat().every(Number.isFinite), 'het lichtje heeft altijd een plaats');
});
