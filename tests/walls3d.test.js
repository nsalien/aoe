// Muren in 3D (22/12/2026: "maak de muren veel gedetailleerder, verschillend per volk; nu lopen de overgangen niet mooi over")
import test from 'node:test';
import assert from 'node:assert/strict';
import { wallTileScene, keepTile, keepFront, TILE_BOX, STYLE } from '../public/js/walls3d.js';
import { gateScene, build } from '../public/js/models3d.js';
import { wallPieces } from '../public/js/wallring.js';
import { render } from '../public/js/render3d.js';
import { wallPlan } from '../functions/lib/botbrain.js';
import { CIV_IDS } from '../public/shared/rules.js';
import { tileIndex } from '../public/shared/territory.js';

assert.ok(build); // (models3d vult de bouwstenen van de volkeren in)
const CIVS = [null, ...CIV_IDS];
const X = { m: [1, 0, 1, 0], o: [1, 0], t: 0 }; const Y = { m: [0, 1, 0, 1], o: [0, 1], t: 0 };
const finite = (s) => s.prims.every((p) => p.bb.every(Number.isFinite) && p.bb[0] <= p.bb[3] + 1e-9 && p.bb[1] <= p.bb[4] + 1e-9 && p.bb[2] <= p.bb[5] + 1e-9 && (!p.P || [...p.P].every(Number.isFinite)));

test('muurstukken: elk volk, elk niveau, elke soort klopt en is anders dan het vorige niveau en de andere volkeren', () => {
  const seen = new Set();
  for (const civ of CIVS) {
    assert.ok(STYLE[civ || 'none'], `${civ}: eigen muur`);
    for (let level = 1; level <= 5; level++) {
      const list = [{ ...X, v: 0 }, { ...X, v: 1 }, { ...X, v: 2 }, { ...Y, o: [0, -1], v: 1 }, { ...X, t: 1 }, { m: [1, 1, 0, 0], o: [-1, -1], t: 2 }, { m: [0, 0, 1, 1], o: [1, 1], t: 0 }, { m: [1, 0, 2, 0], o: [1, 0], t: 0 }, { m: [0, 0, 0, 0], o: [0, 0], t: 2 }, { m: [1, 1, 1, 1], o: [1, 1], t: 2 }];
      list.forEach((q, k) => {
        const s = wallTileScene({ ...q, level, civ });
        assert.ok(s.prims.length > 3 && s.prims.length < 420, `${civ} ${level} #${k}: ${s.prims.length} vormen`);
        assert.ok(finite(s), `${civ} ${level} #${k}`);
        for (const a of Object.values(s.anchors)) assert.ok(a.length === 3 && a.every(Number.isFinite), `${civ} ${level} anker`);
        if (k === 0 || k === 4) { const sig = JSON.stringify(s.prims.map((p) => [p.t, p.bb.map((x) => Math.round(x * 1e4)), p.mat])); assert.ok(!seen.has(sig), `${civ} ${level}: eigen uitzicht`); seen.add(sig); }
      });
      for (const ax of ['x', 'y']) { const g = gateScene({ level, ax, st: 0, civ }); assert.ok(finite(g), `poort ${civ} ${level}`); assert.ok(g.anchors.flag.every(Number.isFinite)); }
    }
  }
});

test('muurstukken lopen naadloos over: waar een stuk in het volgende overloopt, zijn de kleuren dezelfde', () => {
  const S = 3;
  for (const civ of CIVS) {
    for (const [q, dx, dy] of [[X, 1, 0], [Y, 0, 1]]) {
      const r = (v) => render(wallTileScene({ ...q, v, level: civ === 'yamato' ? 2 : 5, civ }), S, { ground: false, ao: 3, aa: false, keep: keepTile, box: TILE_BOX });
      const a = r(0); const b = r(2);
      const sx = Math.round((dx - dy) * 32 * S); const sy = Math.round((dx + dy) * 16 * S); // zo ver ligt het volgende stuk
      let n = 0; let sum = 0; let bad = 0;
      for (let j = 0; j < a.h; j++) for (let i = 0; i < a.w; i++) {
        const k = (j * a.w + i) * 4; if (!a.data[k + 3]) continue;
        const x = i + (a.ox - b.ox) * S - sx; const y = j + (a.oy - b.oy) * S - sy; if (x < 0 || y < 0 || x >= b.w || y >= b.h) continue;
        const o = (y * b.w + x) * 4; if (!b.data[o + 3]) continue;
        const d = Math.max(Math.abs(a.data[k] - b.data[o]), Math.abs(a.data[k + 1] - b.data[o + 1]), Math.abs(a.data[k + 2] - b.data[o + 2])); n++; sum += d; if (d > 40) bad++;
      }
      assert.ok(n > 25, `${civ}: ze overlappen (${n} pixels)`);
      assert.ok(sum / n < 6 && bad / n < 0.05, `${civ} ${dx ? 'x' : 'y'}: gemiddeld verschil ${(sum / n).toFixed(1)}, ${bad} van ${n} pixels anders`);
    }
  }
});

test('van tegels naar muurstukken: één stuk per tegel, buiten is weg van het centrum, torens op de hoeken en nooit naast elkaar', () => {
  const plan = wallPlan(); const idx = (l) => l.map(([i, j]) => tileIndex(i, j));
  const list = wallPieces(idx(plan.walls), idx(plan.gates)); const at = new Map(list.map((p) => [`${p.i},${p.j}`, p]));
  assert.equal(list.length, plan.walls.length);
  for (const [i, j] of [[-1, -1], [12, -1], [-1, 12], [12, 12]]) assert.equal(at.get(`${i},${j}`).t, 2, `hoek ${i},${j}`);
  assert.deepEqual(at.get('-1,-1').m, [1, 1, 0, 0]); assert.deepEqual(at.get('-1,-1').o, [-1, -1]); assert.deepEqual(at.get('12,12').o, [1, 1]);
  assert.deepEqual(at.get('2,-1').o, [-1, 0]); assert.deepEqual(at.get('2,12').o, [1, 0]); assert.deepEqual(at.get('12,2').o, [0, 1]);
  assert.deepEqual(at.get('7,12').m, [1, 0, 2, 0], 'net na de poort'); assert.deepEqual(at.get('4,12').m, [1, 0, 1, 0], 'net voor de poort: ze wordt erover getekend');
  // een trapje van hoeken: geen toren vlak naast een andere
  const zig = wallPieces(idx([[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3]]), []);
  for (const p of [...list, ...zig]) if (p.t) for (const q of p.i < 20 && zig.includes(p) ? zig : list) if (q !== p && q.t && Math.abs(q.i - p.i) <= 1 && Math.abs(q.j - p.j) <= 1) assert.fail(`twee torens naast elkaar: ${p.i},${p.j} en ${q.i},${q.j}`);
  assert.ok(zig.some((p) => p.t === 2));
  // elk muurstuk weet precies wat zijn buren zijn
  for (const p of list) { const q = at.get(`${p.i + 1},${p.j}`); assert.equal(!!p.m[0], !!q || plan.gates.some(([i, j]) => i === p.i + 1 && j === p.j)); if (q) assert.ok(q.m[2]); }
});

test('de borstwering vóór een soldaat op de muur: enkel wat boven de weergang en aan de kant van de kijker ligt', () => {
  for (const level of [2, 5]) {
    const near = { ...X, v: 0, level, civ: 'greek' }; const far = { ...near, o: [-1, 0] };
    const n = (p) => { const r = render(wallTileScene(p), 2, { ground: false, ao: 0, aa: false, keep: keepFront(p), box: TILE_BOX }); let c = 0; for (let k = 3; k < r.data.length; k += 4) if (r.data[k]) c++; return c; };
    const a = n(near); const b = n(far);
    assert.ok(a > 150, `buitenkant: kantelen of palen voor zijn benen (${a})`); assert.ok(b < a * 0.5, `binnenkant: hooguit een lage rand (${b})`);
  }
});
