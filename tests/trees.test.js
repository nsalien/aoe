// Bomen in de wind (propmodels.js `sway`, render3d.js renderSway): enkel het blad beweegt, de stam nooit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { render, renderSway } from '../public/js/render3d.js';
import { propScene } from '../public/js/propmodels.js';
import { TREE_COUNT, CIV_TREES } from '../public/js/nature.js';

const opts = { ao: 0, aa: false, fill: 0.3, ground: false };
const kinds = new Set(Array.from({ length: TREE_COUNT }, (_, k) => k));
for (const t of Object.values(CIV_TREES)) for (const l of Object.values(t)) if (Array.isArray(l)) for (const k of l) kinds.add(k);

test('elke boomsoort heeft vast hout en los blad, en samen is het de hele boom', () => {
  for (const v of kinds) {
    const sc = propScene('sway', v);
    const wood = sc.prims.filter((p) => p.mat.k === 'bark' || p.mat.k === 'plain');
    assert.ok((wood.length || v === 22) && wood.every((p) => !p.mat.w), `soort ${v}: hout beweegt niet`); // (22 = azalea, een struik)
    const loose = sc.prims.filter((p) => p.mat.w).length;
    assert.ok(loose > 3 && loose < sc.prims.length * 0.8, `soort ${v}: een deel van het blad beweegt (${loose}/${sc.prims.length})`);
    const a = render(propScene('tree', v), 1, opts); const b = renderSway(sc, 1, opts);
    assert.equal(b.w, a.w * 2); assert.equal(b.h, a.h); assert.equal(b.ox, a.ox);
    let moving = 0; let bad = 0; let n = 0;
    for (let j = 0; j < a.h; j++) for (let i = 0; i < a.w; i++) {
      const k = (j * a.w + i) * 4; const s = (j * b.w + i) * 4; const m = s + a.w * 4;
      const top = b.data[m + 3] ? m : s; if (b.data[m + 3]) moving++;
      if (a.data[k + 3]) n++;
      if (a.data[k + 3] !== b.data[top + 3] || Math.abs(a.data[k] - b.data[top]) > 2) bad++;
    }
    assert.ok(moving > 10, `soort ${v}: beweegt zichtbaar`);
    assert.ok(bad <= n * 0.02, `soort ${v}: in rust gelijk aan de gewone boom (${bad} van ${n} pixels anders)`);
  }
});
