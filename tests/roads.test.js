// Wegen op de wereldkaart (roads.js): naar elke stad en elk roverskamp, rond water, en legers die erover lopen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTerrain, generateCamps, clanSeats, findSpot, T } from '../public/shared/worldgen.js';
import { interceptPlan } from '../public/shared/battle.js';
import { roadNetGen, crossPairs, alongRoute, cutRoute, lineFrac } from '../public/js/roads.js';

const S = 56;
function world(seed, n) {
  const tr = generateTerrain(seed, S); const taken = [];
  const towns = [0, 1].flatMap((s) => clanSeats(seed, S, s, 4)).slice(0, n).map((p, i) => { const q = findSpot(tr, Math.round(p.x), Math.round(p.y), taken, 3); taken.push(q); return { id: i + 1, ...q }; });
  const camps = generateCamps(seed, S, tr, 12).filter((c) => !towns.some((t) => t.x === c.x && t.y === c.y)).map((c, i) => ({ id: i + 1, x: c.x, y: c.y }));
  const g = roadNetGen({ tiles: tr.tiles, size: S, towns, camps }); let r; do r = g.next(); while (!r.done);
  return { tr, towns, camps, net: r.value };
}
const wet = (tr, p) => tr.tiles[Math.floor(p.y) * S + Math.floor(p.x)] <= T.SHALLOW;

test('ook met één stad is er een pad naar elk roverskamp', () => {
  for (const seed of [608262716, 4242]) for (const n of [1, 8]) {
    const { towns, camps, net } = world(seed, n);
    // alles wat getekend is, hangt aan elkaar: vanaf de eerste stad over weg en pad tot bij elke stad en elk kamp
    const seen = new Set([towns[0].y * S + towns[0].x]); const q = [...seen];
    while (q.length) { const i = q.pop(); const x = i % S; const y = (i - x) / S; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a; const Y = y + b; if (X < 0 || Y < 0 || X >= S || Y >= S) continue; const j = Y * S + X; if (net.road[j] && !seen.has(j)) { seen.add(j); q.push(j); } } }
    for (const p of [...towns, ...camps]) assert.ok(seen.has(p.y * S + p.x), `${seed}/${n}: ${p.x},${p.y} heeft een pad`);
    assert.ok(net.lines.length >= camps.length * 0.8);
    assert.equal(net.lines.some((l) => !l.trail), n > 1, 'brede wegen enkel tussen steden');
    for (const l of net.lines) for (const [x, y] of l.pts) assert.ok(Number.isFinite(x) && Number.isFinite(y));
  }
});

test('een leger loopt over land, van poort tot poort, en heen is terug', () => {
  const { tr, towns, camps, net } = world(608262716, 8);
  let off = 0; let all = 0;
  for (const t of towns) for (const c of [...camps, ...towns.filter((o) => o !== t)]) {
    const R = net.route(t, c); const a = R.pts[0]; const b = R.pts[R.pts.length - 1];
    assert.deepEqual([a.x, a.y, b.x, b.y], [t.x + 0.5, t.y + 0.5, c.x + 0.5, c.y + 0.5]);
    for (let f = 0; f <= 1; f += 0.01) { all++; if (wet(tr, alongRoute(R, f))) off++; }
    // geen sprongen
    for (let i = 1; i < R.pts.length; i++) assert.ok(R.cum[i] - R.cum[i - 1] < 1.6);
    const B = net.route(c, t); assert.ok(Math.abs(B.len - R.len) < 1e-6);
    for (const f of [0.2, 0.5, 0.9]) { const p = alongRoute(R, f); const q = alongRoute(B, 1 - f); assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-6 && Math.abs(p.dx + q.dx) < 1e-6); }
  }
  assert.ok(off / all < 0.01, `in het water: ${((100 * off) / all).toFixed(2)}%`);
});

test('een leger tegemoet gaan: beide lopen op dezelfde weg en komen op hetzelfde moment op dezelfde plek aan', () => {
  const { towns, net } = world(608262716, 8);
  const en = towns[5]; const me = towns[0]; const R = net.route(en, me);
  const m = { fx: en.x, fy: en.y, tx: me.x, ty: me.y, dep: 0, arr: 7200000 };
  for (const now of [600000, 2400000, 5000000]) {
    const p = interceptPlan(m, me, 8, now, 1);
    const f = lineFrac(en, me, p); assert.ok(f != null, 'de ontmoeting ligt op de lijn van het leger');
    const army = alongRoute(R, p.at / m.arr); const mine = cutRoute(R, 1, f);
    const end = mine.pts[mine.pts.length - 1];
    assert.ok(Math.hypot(army.x - end.x, army.y - end.y) < 0.15, `${now}: ${Math.hypot(army.x - end.x, army.y - end.y).toFixed(2)} tegels verschil`);
    assert.ok(Math.hypot(mine.pts[0].x - me.x - 0.5, mine.pts[0].y - me.y - 0.5) < 1e-6, 'vertrekt thuis');
  }
  assert.equal(lineFrac(en, me, { x: me.x + 5, y: me.y - 9 }), null);
});

test('er lopen wegen door het midden: naar de overkant hoef je niet helemaal rond', () => {
  const ratios = [];
  for (let seed = 1; seed <= 12; seed++) {
    const { towns, net } = world(seed, 8); const pairs = crossPairs(towns, S);
    assert.ok(pairs.length >= 2 && pairs.length <= 3, `${seed}: ${pairs.length} wegen door het midden`);
    assert.equal(new Set(pairs.flat().map((t) => t.id)).size, pairs.length * 2, 'elke stad hooguit één keer');
    for (const [a, b] of pairs) ratios.push(net.route(a, b).len / Math.hypot(a.x - b.x, a.y - b.y));
  }
  ratios.sort((a, b) => a - b);
  assert.ok(ratios[ratios.length >> 1] < 1.25, `omweg ${ratios[ratios.length >> 1]}`);
  assert.equal(crossPairs([{ id: 1, x: 5, y: 5 }], S).length, 0);
});

const span = (net, list) => net.span(list);
const PASS = [60, 14, 1.4, 1, 1.3, 1.4, 1.8]; // wat een tegel kost voor wie de kortste weg over land zoekt (bergpas mag)
const bare = (net, a, b) => span(net, net.tilesFrom(a, b, PASS, { bare: true }));

test('tussen twee steden ligt altijd een getekende weg zonder grote omweg, en naar een kamp in de buurt een pad', () => {
  let long = 0; let all = 0;
  for (let seed = 1; seed <= 14; seed++) for (const n of [3, 8]) {
    const { towns, camps, net } = world(seed * 7919, n);
    for (const a of towns) for (const b of towns) {
      if (a.id >= b.id) continue;
      const list = net.walk(a, b); all++;
      assert.ok(list.every((i) => net.road[i]), `${seed}/${n}: van ${a.id} naar ${b.id} loopt een leger door het veld`);
      const k = span(net, list) / bare(net, a, b); if (k > 1.26) long++;
      assert.ok(k < 1.6, `${seed}/${n}: van ${a.id} naar ${b.id} is ${k.toFixed(2)} keer te lang`);
    }
    for (const a of towns) for (const c of camps) if (Math.hypot(a.x - c.x, a.y - c.y) <= 14) assert.ok(net.walk(a, c).filter((i) => !net.road[i]).length <= 1, `${seed}/${n}: naar kamp ${c.id} ligt een pad`);
  }
  assert.ok(long / all < 0.02, `${long} van ${all} wegen zijn een omweg`);
});

// de kaart van december 2026 (gemeld 27/12): Yamato en Griekenland hadden geen weg (het leger stak het gras over), Turken en Vikingen
// lagen 12 tegels uit elkaar en liepen er 35
test('de kaart waar er een weg ontbrak: rechtstreeks van buur naar buur', () => {
  const tr = generateTerrain(570363827, S); const at = (l) => l.map(([x, y], i) => ({ id: i + 1, x, y }));
  const towns = at([[15, 17], [41, 39], [31, 45], [25, 11], [45, 28], [11, 28], [20, 43]]);
  const camps = at([[36, 20], [18, 33], [3, 29], [9, 21], [20, 49], [32, 19], [50, 30], [5, 21], [11, 46], [39, 6], [47, 15], [45, 49], [27, 35], [29, 28], [24, 19], [16, 29], [32, 14], [30, 40], [47, 37]]);
  const g = roadNetGen({ tiles: tr.tiles, size: S, towns, camps }); let r; do r = g.next(); while (!r.done);
  const net = r.value; const [, vik, turk, yam, greek] = towns;
  for (const [a, b] of [[yam, greek], [turk, vik], [turk, greek]]) {
    assert.ok(net.walk(a, b).every((i) => net.road[i] === 1), 'op een brede weg');
    assert.ok(net.route(a, b).len < 1.25 * Math.hypot(a.x - b.x, a.y - b.y), `${net.route(a, b).len.toFixed(1)} tegels`);
  }
});
