// Havenhuis en vissersboten: de boten per volk (boats3d.js), hun rondes over het water (fleet.js) en de havens zelf
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from '../public/js/models3d.js';
import { shipScene, shipV, SHIP, SHIP_CIVS, SHIP_NAMES, DOCK, SAIL, FISH_A, FISH_B } from '../public/js/boats3d.js';
import { planFleet, sailAt, fleetNow } from '../public/js/fleet.js';
import { CIVS } from '../public/shared/rules.js';
import { shoreSide } from '../public/shared/sim.js';
import { territory, tileIndex, inTerr, TILE } from '../public/shared/territory.js';

const sig = (s) => JSON.stringify(s.prims.map((p) => [p.t, p.bb.map((v) => +v.toFixed(4)), p.mat && p.mat.k]));

test('boten: elk volk heeft drie eigen types, in elke toestand en richting', () => {
  for (const c of Object.keys(CIVS)) assert.ok(SHIP_CIVS.includes(c), c);
  const seen = new Set();
  for (const c of SHIP_CIVS) for (let k = 0; k < 3; k++) {
    assert.ok(SHIP[c][k].l > 0.15 && SHIP[c][k].l < 0.8 && SHIP_NAMES[c][k], `${c} ${k}`);
    const states = [DOCK, SAIL, FISH_A, FISH_B].map((st) => shipScene(shipV(c, k, st, 0)));
    for (const s of states) {
      assert.ok(s.prims.length > 40 && s.prims.length < 700, `${c} ${k}: ${s.prims.length} vormen`);
      for (const p of s.prims) assert.ok(p.bb.every(Number.isFinite), `${c} ${k}: vorm zonder maat`);
      const x1 = Math.max(...s.prims.map((p) => p.bb[3])); const x0 = Math.min(...s.prims.map((p) => p.bb[0])); assert.ok(x1 <= 1 && x0 >= -1, `${c} ${k}: past niet op het water (${x0} tot ${x1})`);
      if (s.anchors.glow) assert.ok(s.anchors.glow.length === 3 && s.anchors.glow.every(Number.isFinite));
    }
    assert.ok(states[0].prims.length < states[1].prims.length - 100, `${c} ${k}: aan de steiger is er niemand aan boord`);
    assert.equal(new Set(states.map(sig)).size, 4, `${c} ${k}: elke toestand een eigen beeld`); seen.add(sig(states[0]));
  }
  assert.equal(seen.size, SHIP_CIVS.length * 3, 'geen twee boten hetzelfde');
  // de boeg draait mee: richting 0 = +x, 2 = +y (met de drakenkop van het langschip)
  const bow = (d) => { const s = shipScene(shipV('vikings', 2, DOCK, d)); const p = s.prims.filter((q) => q.mat.k === 'gold').map((q) => [(q.bb[0] + q.bb[3]) / 2, (q.bb[1] + q.bb[4]) / 2]); return p.reduce((a, q) => (Math.hypot(...q) > Math.hypot(...a) ? q : a)); };
  assert.ok(Math.abs(bow(0)[0]) > 0.6 && Math.abs(bow(0)[1]) < 0.1 && Math.abs(bow(2)[1]) > 0.6 && Math.abs(bow(2)[0]) < 0.1);
});

// een paar echte meren uit het gebied, met de plaats van een havenhuis ernaast
function lakes(max = 40) {
  const out = [];
  for (let seed = 1; seed < 30 && out.length < max; seed++) {
    const t = territory(seed).tiles; const isW = (a, b) => inTerr(a, b) && t[tileIndex(a, b)] === TILE.WATER; let n = 0;
    for (let j = -8; j < 32 && n < 3; j++) for (let i = -8; i < 32 && n < 3; i++) { if (isW(i, j) || (i * 7 + j * 3 + seed) % 5) continue; const side = shoreSide({ terr: { seed } }, i, j); const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side]; if (!isW(i + dx, j + dy) || !isW(i + 2 * dx, j + 2 * dy)) continue; n++; out.push({ seed, i, j, side, isW }); }
  }
  return out;
}

test('havenhuis: de steiger wijst naar de kant met het meeste open water', () => {
  for (const { seed, i, j, side, isW } of lakes()) {
    const run = ([dx, dy]) => { let n = 0; while (n < 4 && isW(i + dx * (n + 1), j + dy * (n + 1))) n++; return n; };
    const all = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(run); assert.equal(all[side], Math.max(...all), `gebied ${seed}: ${all} -> ${side}`);
  }
});

test('boten: varen altijd op het water, met de boeg vooruit, zonder sprongen en niet over elkaar heen', () => {
  let moved = 0; let fished = 0;
  for (const { seed, i, j, side, isW } of lakes()) {
    const sp = SHIP.greek[seed % 3]; const p = planFleet(isW, i, j, side, sp, seed); const id = `gebied ${seed} (${i},${j})`;
    assert.equal(p.routes.length, 4, id); assert.ok(p.dock.length >= 4 && isW(Math.floor(p.dock[0].gx), Math.floor(p.dock[0].gy)), `${id}: aanleggen op het water`);
    if (p.lake < 10) continue;
    const last = [];
    for (let sec = 0; sec < 240; sec += 0.25) {
      const now = p.routes.map((r, k) => sailAt(r, sec + k * 17.3));
      now.forEach((q, k) => {
        assert.ok(isW(Math.floor(q.gx), Math.floor(q.gy)), `${id}: boot ${k} op het land`); assert.ok(q.d >= 0 && q.d < 8 && Number.isInteger(q.d));
        const o = last[k];
        if (o) {
          const dx = q.gx - o.gx; const dy = q.gy - o.gy; const d = Math.hypot(dx, dy); assert.ok(d < 0.25, `${id}: sprong van ${d}`); const turn = Math.abs(((q.d - o.d + 12) % 8) - 4); assert.ok(turn <= 1, `${id}: draait ${turn} stappen ineens`);
          if (d > 0.01 && o.d === q.d) { moved++; const a = (q.d * Math.PI) / 4; assert.ok((dx * Math.cos(a) + dy * Math.sin(a)) / d > 0.999, `${id}: vaart zijwaarts`); }
        }
        if (q.fish != null) { fished++; assert.ok(q.v === 0 && (q.state === FISH_A || q.state === FISH_B)); } else assert.equal(q.state, SAIL);
        last[k] = q;
      });
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) assert.ok(Math.hypot(now[a].gx - now[b].gx, now[a].gy - now[b].gy) > sp.l * p.sc * 0.9, `${id}: boten ${a} en ${b} varen door elkaar`);
    }
  }
  assert.ok(moved > 5000 && fished > 5000, `${moved} ${fished}`);
});

test('boten: bemand op ronde, de rest (en een boot in aanbouw) aan de steiger; rustige stad = allemaal aan de steiger', () => {
  const { i, j, side, isW, seed } = lakes(1)[0]; const p = planFleet(isW, i, j, side, SHIP.none[0], seed); const s = { level: 2, civ: null, ready: 3, building: true, crewed: 2 };
  const a = fleetNow(p, s, 100, false); assert.deepEqual(a.map((b) => b.state === DOCK), [false, false, true, true]); assert.deepEqual(a.map((b) => !!b.ghost), [false, false, false, true]);
  assert.ok(a.every((b) => b.civ === 'none' && b.kind === 0)); assert.ok(fleetNow(p, { ...s, level: 5 }, 100, true).every((b) => b.state === DOCK && b.kind === 2));
  // wat achter de steiger ligt, wordt voor het havenhuis getekend; wat ervoor ligt erna
  const d = a.filter((b) => b.state === DOCK).map((b) => b.depth - (i + j + 1)); assert.ok(d[0] * d[1] < 0, 'aan weerskanten van de steiger');
});

test('havenhuis: elk volk, elk niveau, elke kant: steiger naar het water en de aanlegplaatsen vrij', () => {
  for (const c of [null, ...Object.keys(CIVS)]) for (let L = 1; L <= 5; L++) for (let side = 0; side < 4; side++) {
    const s = build('harbor', L, c, side, 0, !!c); const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side]; const id = `${c} ${L} kant ${side}`; let far = 0;
    for (const p of s.prims) {
      const b = p.bb; const u = [b[0] * dx + b[1] * dy, b[3] * dx + b[4] * dy].sort((q, r) => q - r); const v = [b[1] * dx - b[0] * dy, b[4] * dx - b[3] * dy].sort((q, r) => q - r); far = Math.max(far, u[1]); assert.ok(u[0] > -0.75, `${id}: steekt aan de landkant uit`);
      if (b[5] - b[2] < 0.02 || (p.t === 5 && p.r < 0.006)) continue; // (vissnoer en hengel)
      if (u[0] > 0.72 && u[1] < 1.36) assert.ok(v[1] < 0.27 && v[0] > -0.27, `${id}: iets op de plaats van een boot (${b.map((q) => q.toFixed(2))})`);
    }
    assert.ok(far > 1.05 && far < 1.95, `${id}: steiger tot ${far.toFixed(2)}`); if (L === 5) assert.ok(s.anchors.glow && s.anchors.glow[2] > 0.7, `${id}: vuurtoren met licht`);
  }
});
