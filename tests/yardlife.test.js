// Leven op het erf (yardlife.js): draaiboeken van de mensen en dieren bij de gebouwen
import test from 'node:test';
import assert from 'node:assert/strict';
import { build, HAS_3D } from '../public/js/models3d.js';
import { render } from '../public/js/render3d.js';
import { figureScene } from '../public/js/figmodels.js';
import { planLife, hasLife, ready, actorAt, arrows, lastHit, Yard, LAND } from '../public/js/yardlife.js';
import { BUILDINGS } from '../public/shared/rules.js';
import { MAN } from '../public/js/gaits.js';

const CIVS = [null, 'yamato', 'egypt', 'greek', 'babylon', 'persia', 'chinese', 'turks', 'vikings'];
const levels = (t) => Array.from({ length: BUILDINGS[t].maxLevel }, (_, i) => i + 1);
const plan = (s, t, see = () => true) => planLife(s, see, { type: t, size: s.size, seed: 'x' });

test('erf: hasLife zegt precies bij welke gebouwen er figuren staan', () => {
  for (const t of HAS_3D) for (const c of CIVS) for (const own of c ? [true, false] : [false]) {
    const some = levels(t).some((L) => build(t, L, c, 0, 0, own).actors.length > 0);
    assert.equal(hasLife(t, c, own), some, `${t} ${c} ${own ? 'eigen' : 'gewoon'}`);
  }
});

test('erf: figuren staan niet in het beeld van het gebouw, en draaien mee met het gebouw', () => {
  const a = build('range', 3, 'chinese', 0, 0, true); const b = build('range', 3, 'chinese', 0, 0, true, true);
  assert.ok(a.actors.length === 3 && b.actors.length === 0 && b.prims.length > a.prims.length + 100);
  const r = build('range', 3, 'chinese', 0, 1, true);
  a.actors.forEach((q, i) => { const o = r.actors[i]; assert.ok(Math.abs(o.x + q.y) < 1e-9 && Math.abs(o.y - q.x) < 1e-9 && o.d === (q.d + 2) % 8); });
});

test('erf: elk draaiboek is een gesloten lus zonder sprongen, over vrije grond', () => {
  let n = 0;
  for (const t of HAS_3D) for (const c of CIVS) for (const L of levels(t)) for (const rot of L % 2 ? [0, 3] : [1, 2]) {
    if (!hasLife(t, c, !!c)) continue;
    const s = build(t, L, c, 0, rot, !!c); if (!s.actors.length) continue;
    const p = ready(plan(s, t)); const id = `${t} ${c} ${L} r${rot}`; const Y = new Yard(s.prims, s.size / 2, () => true, (t === 'mill' ? 0.33 : 0.42) * MAN);
    assert.ok(p.a.length >= s.actors.length * 0.6, `${id}: niet te veel figuren weg`);
    for (const a of p.a) {
      n++; let last = null;
      const ends = a.g.map((g) => (g.m === 'walk' ? [g.p.slice(0, 2), g.p.slice(-2)] : [[g.x, g.y], [g.x, g.y]]));
      a.g.forEach((g, i) => {
        assert.ok(g.t > 0 && Number.isFinite(g.t), `${id}: duur`);
        const prev = ends[(i + ends.length - 1) % ends.length][1]; const d = Math.hypot(prev[0] - ends[i][0][0], prev[1] - ends[i][0][1]);
        assert.ok(d < 0.06, `${id} ${a.k}${a.i}: sprong van ${d.toFixed(2)} voor stuk ${i} (${g.m})`);
        for (const q of g.q) assert.ok(q >= 0 && q < p.q.length, `${id}: plek`);
        if (g.m === 'walk') for (let k = 2; k < g.p.length; k += 2) for (let e = 0; e <= 1; e += 0.25) {
          const x = g.p[k - 2] + (g.p[k] - g.p[k - 2]) * e; const y = g.p[k - 1] + (g.p[k + 1] - g.p[k - 1]) * e;
          assert.ok(Math.abs(x) <= s.size / 2 && Math.abs(y) <= s.size / 2, `${id}: van het erf af`);
          if (Math.hypot(x - a.g[0].x, y - a.g[0].y) > 0.2) assert.ok((Y.D0[Y.k(x, y)] - 0.5) * 0.04 > 0, `${id} ${a.k}${a.i}: loopt door iets heen op ${x.toFixed(2)},${y.toFixed(2)}`);
        }
      });
      for (let u = 0; u < a.T * 1.1; u += 97) { // in de tijd: nooit sneller dan een stevige pas
        const o = actorAt(a, u); assert.ok(o.f >= 0 && o.f < 1 && o.d >= 0 && o.d < 8 && a.L[o.w], `${id}: toestand`);
        if (last) assert.ok(Math.hypot(o.x - last.x, o.y - last.y) < 0.097 * 0.9 + 0.06, `${id} ${a.k}${a.i}: springt`);
        last = { ...o };
      }
    }
  }
  assert.ok(n > 1500, `genoeg nagekeken (${n})`);
});

test('erf: stal = een paard stapt rondjes, met de staljongen in het midden; schietbaan = elke schutter schiet op een schijf', () => {
  for (const c of CIVS) {
    for (const L of [1, 3, 5]) {
      const p = ready(plan(build('stable', L, c, 0, 0, !!c), 'stable')); const ring = p.a.find((a) => a.k === 'h' && a.g.filter((g) => g.m === 'walk').length >= 2);
      assert.ok(ring, `${c} ${L}: rondje`); assert.ok(p.a.filter((a) => a.k === 'h' && a !== ring).every((a) => a.g.some((g) => g.m !== 'walk')));
    }
    const s = build('range', 5, c, 0, 0, !!c); const p = ready(plan(s, 'range'));
    for (const a of p.a) {
      assert.ok(a.tg && a.ev.length >= 2, `${c}: doel`);
      const e = a.ev[0]; const o = actorAt(a, e + 1); assert.ok(o.m === 'atk' && (o.f < 0.02 || o.f > 0.98), `${c}: de pijl vertrekt als hij loslaat (${o.f})`);
      let fly = 0; let stuck = 0; arrows(a, e + LAND / 2, LAND, (r) => { if (r < 1) fly++; else stuck++; }); assert.deepEqual([fly, stuck], [1, 0]);
      fly = 0; arrows(a, a.ev[a.ev.length - 1] + LAND + 5, LAND, (r) => { if (r >= 1) fly++; }); assert.equal(fly, a.ev.length, 'alle pijlen steken in de schijf');
      fly = 0; arrows(a, a.T - 1, LAND, () => { fly++; }); if (a.c < a.T - 1) assert.equal(fly, 0, 'tot hij ze gaat halen');
    }
  }
  const none = ready(plan(build('barracks', 5, null), 'barracks')).a.find((a) => a.hp); assert.ok(lastHit(none, none.ev[0] + 40) === 40);
});

test('erf: zelfde draaiboek in elke resolutie, en het stukje gebouw vóór een figuur komt uit het beeld zelf', () => {
  const at = (sc, scale) => render(sc(), scale, { apron: 1.05, ao: 0, aa: true, life: (see) => plan(sc(), 'stable', see) });
  const sc = () => build('stable', 4, 'greek', 0, 0, true); const a = at(sc, 1); const b = at(sc, 2);
  assert.deepEqual(a.life.a, b.life.a); assert.equal(a.life.f.length, b.life.f.length);
  const cuts = b.life.f.filter((f) => f && f !== -1); assert.ok(cuts.length > 5 && b.front && b.front.w > 0);
  let same = 0; let all = 0;
  for (const [x, y, , , fx, fy, w, h] of cuts) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = ((fy + j) * b.front.w + fx + i) * 4; if (b.front.data[o + 3] < 200) continue;
    const k = ((Math.round((y - b.oy) * 2) + j) * b.w + Math.round((x - b.ox) * 2) + i) * 4; all++; if (b.data[k] === b.front.data[o] && b.data[k + 1] === b.front.data[o + 1]) same++;
  }
  assert.ok(all > 100 && same === all, `${same}/${all}`);
});

test('erf: praten en grazen zijn echte bewegingen', () => {
  const top = (kind, L, mode, f) => figureScene(kind, L, mode, f).prims;
  const hand = (f) => Math.max(...top('p', { body: '#8a5a8a' }, 'talk', f).filter((p) => p.t !== 9).map((p) => p.bb[3]));
  assert.ok(hand(3) > hand(0) + 0.05, 'de hand komt naar voren');
  const nose = (mode, f) => { const P = top('h', { horse: '#7b4f2c', noRider: true }, mode, f); const Q = P.filter((p) => p.t !== 9 && p.bb[5] < 0.62); const x = Math.max(...Q.map((p) => p.bb[3])); return Math.min(...Q.filter((p) => p.bb[3] > x - 0.03).map((p) => p.bb[2])); };
  assert.ok(nose('graze', 3) < 0.09 && nose('idle', 0) > 0.3, `${nose('graze', 3)} ${nose('idle', 0)}`);
});
