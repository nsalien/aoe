// Poorten per volk (models3d.js gateScene geeft hier het volk door), in dezelfde materialen als de muren (walls3d.js), zodat een
// muur mooi in haar poort overloopt. Gebouwd in eigen assen (G): u langs de muur, v dwars erop; tc = midden van een poorttoren,
// tu en tv = halve maten van die toren, hu = halve breedte van de doorgang, doorH = hoogte van de deuren (die tekent gateScene).
// De torens reiken tot 1,04 van het midden: daar begint de muur. Elke functie geeft de hoogte van de vlag terug.
import { K, M } from './civkit.js';
import { vikingGate } from './vikings3d.js';
import { mt } from './walls3d.js';

const { stone, brick, plaster, wood, clap, plain, tilew, tiles, gold, dark, frieze } = mt;
const fr = (pat, z0, z1, n, c, c2, c3, o = {}) => frieze(pat, z0, z1, n, c, c2, c3, { per: 0, ...o });
const SG = [-1, 1];

// muur boven de doorgang met een echte boog: in schijfjes, met boogstenen aan voor- en achterkant en een houten vlak boven de
// deuren. sp = tot waar de boog recht is, ri = hoe hoog ze oploopt, pt = spitsboog. top = bovenkant.
function arch(G, bv, hw, sp, ri, top, m, trim, pt = false, tw = 0.035) {
  const n = 12; const f = (u) => { const x = Math.min(1, Math.abs(u) / hw); return sp + ri * (pt ? Math.pow(1 - x, 0.62) * 0.86 + 0.14 * Math.sqrt(1 - x * x) : Math.sqrt(1 - x * x)); };
  // plaatje tussen v0 en v1 met vier hoeken [u, z] (tegen de klok in): zo loopt de boog vloeiend, zonder trapjes
  const quad = (q, v0, v1, mm) => {
    const pl = [[...G.xy(0, -1), 0, -v0], [...G.xy(0, 1), 0, v1]]; let z0 = 9; let z1 = -9;
    q.forEach((p, k) => { const r = q[(k + 1) % 4]; const nu = r[1] - p[1]; const nz = p[0] - r[0]; z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); if (Math.abs(nu) + Math.abs(nz) < 1e-6) return; pl.push([...G.xy(nu, 0), nz, nu * p[0] + nz * p[1]]); });
    const [x0, y0] = G.xy(q[0][0], v0); const [x1, y1] = G.xy(q[1][0], v1); G.s.poly(pl, [Math.min(x0, x1), Math.min(y0, y1), z0, Math.max(x0, x1), Math.max(y0, y1), z1], mm);
  };
  const us = Array.from({ length: n + 1 }, (_, k) => -hw * Math.cos((k / n) * Math.PI)); // fijner aan de zijkanten, waar de boog steil is
  for (let k = 0; k < n; k++) {
    const a = us[k]; const b = us[k + 1]; const za = f(a); const zb = f(b);
    quad([[a, za], [b, zb], [b, top], [a, top]], -bv, bv, m);
    if (trim) for (const v of SG) quad([[a, za - tw * 0.3], [b, zb - tw * 0.3], [b, zb + tw], [a, za + tw]], v > 0 ? bv : -bv - 0.014, v > 0 ? bv + 0.014 : -bv, trim);
    if (Math.min(za, zb) > G.doorH + 0.01) quad([[a, G.doorH - 0.01], [b, G.doorH - 0.01], [b, zb], [a, za]], -0.014, 0.014, K.mat.door('#4a2e18'));
  }
  return sp + ri;
}
// kantelen op een rechthoek: f(u, v, langs) met ongeveer w tussenruimte
function crenel(u0, v0, u1, v1, w, f) {
  const n = Math.max(2, Math.round((u1 - u0) / w)); const m = Math.max(2, Math.round((v1 - v0) / w));
  for (let k = 0; k < n; k++) { const u = u0 + ((k + 0.5) * (u1 - u0)) / n; f(u, v1, 1); f(u, v0, 1); }
  for (let k = 1; k < m - 1; k++) { const v = v0 + ((k + 0.5) * (v1 - v0)) / m; f(u1, v, 0); f(u0, v, 0); }
}
function fire(G, u, v, z) { for (const d of SG) { G.Cap([u, d * (v + 0.0), z - 0.04], [u, d * (v + 0.055), z], 0.008, K.mat.metal('#3a3632')); G.C(u, d * (v + 0.06), 0.017, z, z + 0.028, K.mat.metal('#2c2a2a')); G.E(u, d * (v + 0.06), z + 0.055, 0.017, 0.017, 0.035, plain('#ff8a1f')); G.E(u, d * (v + 0.06), z + 0.045, 0.01, 0.022, 0.02, plain('#ffd65a')); } }
function hang(G, u, v, z0, z1, w, c, c2) { for (const d of SG) { G.B(u - w, d > 0 ? v : -v - 0.01, z0, u + w, d > 0 ? v + 0.01 : -v, z1, K.mat.banner(c, c2)); G.Cap([u - w - 0.015, d * (v + 0.012), z1 + 0.005], [u + w + 0.015, d * (v + 0.012), z1 + 0.005], 0.007, wood('#4a3220')); } }

// ---------- Yamato: poorthuis (yagura-mon) op stenen torens ----------
function yamatoGate(G) {
  const { B, Hip, Gable, Win, C, L, tc, tu, tv, hu, doorH } = G;
  const kw = M.kawara(L >= 5 ? '#3a404c' : '#474d55'); const thatch = K.mat.thatch(); const dk = plain('#2e3238');
  if (L < 3) { // houten poort (munamon): zware stijlen, een balk en een dak; met een uitkijkplaats aan beide kanten
    for (const sg of SG) { const u = sg * tc; G.batter(u - tu - 0.04, -tv - 0.04, u + tu + 0.04, tv + 0.04, 0, L === 2 ? 0.2 : 0.08, 0.02, 0.02, stone('#a29d93', 0.06, 8)); B(u - tu, -tv, 0.08, u + tu, tv, 0.62, L === 1 ? wood('#5a4030', 16) : plaster('#f0eadc', 0.1)); if (L === 2) for (const a of [-1, 1]) for (const b of [-1, 1]) B(u + a * tu - 0.02, b * tv - 0.02, 0.1, u + a * tu + 0.02, b * tv + 0.02, 0.62, wood('#4a3426')); for (const v of [tv, -tv - 0.012]) Win('v', v, u - 0.07, u + 0.07, 0.36, 0.48, M.bars()); Hip(u - tu, -tv, u + tu, tv, 0.62, 0.2, L === 1 ? thatch : kw, 0.08); }
    for (const sg of SG) for (const v of [-0.14, 0.14]) C(sg * hu, v, 0.04, 0, doorH + 0.14, wood('#3a2a20')); B(-hu - 0.1, -0.16, doorH + 0.1, hu + 0.1, 0.16, doorH + 0.17, wood('#3a2a20')); Gable(-hu - 0.06, -0.17, hu + 0.06, 0.17, doorH + 0.17, 0.2, L === 1 ? thatch : kw, 0.09); B(-hu - 0.08, -0.02, doorH + 0.35, hu + 0.08, 0.02, doorH + 0.39, L === 1 ? wood('#5a4030') : dk);
    return doorH + 0.4;
  }
  const st = stone(L >= 5 ? '#b3aea2' : '#a29d93', 0.105, 5); const Ht = 0.62; const z0 = doorH + 0.15; const z1 = z0 + 0.34;
  for (const sg of SG) { const u = sg * tc; G.batter(u - tu - 0.1, -tv - 0.1, u + tu + 0.1, tv + 0.1, 0, Ht * 0.42, 0.055, 0.055, st); G.batter(u - tu - 0.045, -tv - 0.045, u + tu + 0.045, tv + 0.045, Ht * 0.42, Ht, 0.03, 0.03, st); }
  B(-tc - tu, -tv, z0, tc + tu, tv, z1, plaster(L >= 5 ? '#f8f6f0' : '#f1ede4', z0 - 0.1)); B(-tc - tu - 0.006, -tv - 0.006, z0, tc + tu + 0.006, tv + 0.006, z0 + 0.13, L >= 4 ? { k: 'namako', c: K.rgb('#565a62'), z0, s: 0.07 } : clap('#221c18', 0.03, z0));
  for (const a of [-0.72, -0.36, 0, 0.36, 0.72]) for (const v of [tv, -tv - 0.012]) Win('v', v, a - 0.09, a + 0.09, z0 + 0.17, z0 + 0.28, M.bars()); for (const u of [tc + tu, -tc - tu - 0.012]) Win('u', u, -0.1, 0.1, z0 + 0.17, z0 + 0.28, M.bars());
  B(-tc - tu - 0.05, -tv - 0.05, z1 - 0.02, tc + tu + 0.05, tv + 0.05, z1, wood('#33261d'));
  Hip(-tc - tu - 0.02, -tv - 0.04, tc + tu + 0.02, tv + 0.04, z1, 0.12, kw, 0.11); Gable(-tc + 0.02, -tv * 0.62, tc - 0.02, tv * 0.62, z1 + 0.08, 0.21, { ...kw, side: plaster('#f1ede4') }, 0.05);
  const top = z1 + 0.29; B(-tc + 0.0, -0.022, top - 0.02, tc - 0.0, 0.022, top + 0.03, dk);
  for (const sg of SG) { if (L >= 4) G.s.rcone([...G.xy(sg * (tc - 0.03), 0), top + 0.02], [...G.xy(sg * (tc + 0.02), 0), top + 0.12], 0.025, 0.008, gold()); for (const v of SG) G.Cap([sg * (tc + tu + 0.09), v * (tv + 0.11), z1 + 0.01], [sg * (tc + tu + 0.14), v * (tv + 0.16), z1 + 0.055], 0.016, dk); }
  B(-hu - 0.06, -tv - 0.012, doorH, hu + 0.06, tv + 0.012, z0, wood('#2a201a')); for (const sg of SG) { B(sg * hu - 0.035, -tv - 0.02, 0, sg * hu + 0.035, tv + 0.02, z0, wood('#3a2a20')); if (L >= 4) hang(G, sg * tc, tv + 0.045, 0.24, 0.52, 0.055, '#23406e', '#e9e2d0'); }
  if (L >= 5) for (const a of [-0.3, 0, 0.3]) for (const v of SG) G.E(a, v * (tv + 0.016), doorH + 0.07, 0.035, 0.006, 0.035, gold());
  return top + 0.08;
}

// ---------- Egypte: pylonen met een holle kroonlijst, hiërogliefen, vlaggenmasten en een balk met een gevleugelde zon ----------
function egyptGate(G) {
  const { B, L, tc, tu, tv, hu, doorH, s, xy } = G;
  const c = [null, '#a98758', '#b8955f', '#caa974', '#dcc596', '#efe6cf'][L]; const m = L >= 4 ? stone(c, 0.08, 6) : brick(c); const Ht = (34 + 7 * L) / 39.19; const bl = plain('#2f6fb5'); const rd = plain('#b8402c');
  const cv = (u, z, a, b, h, e, mm) => { const [x0, y0] = xy(u - a, -b); const [x1, y1] = xy(u + a, b); const [ex, ey] = [e, e]; mt.batter(s, Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), z, z + h, -ex, -ey, mm); };
  for (const sg of SG) {
    const u = sg * tc; const a = tu - 0.03; const b = tv - 0.03; G.batter(u - tu - 0.06, -tv - 0.06, u + tu + 0.06, tv + 0.06, 0, Ht, 0.09, 0.09, m);
    if (L >= 4) for (const [z, h, p, n] of [[0.42, 0.17, 'glyph', 8], [0.66, 0.17, 'glyph', 8]]) { const e = 0.06 - (0.09 * Ht * z) / Ht; G.batter(u - tu - e - 0.005, -tv - e - 0.005, u + tu + e + 0.005, tv + e + 0.005, Ht * z, Ht * z + h, 0.0165, 0.0165, fr(p, Ht * z, Ht * z + h, n, L >= 5 ? '#f3ecd8' : '#e2cf9f', L >= 5 ? '#2a5fa6' : '#8a4a2a', '#c8922a', { seq: 1, g: 1 })); }
    B(u - a - 0.014, -b - 0.014, Ht - 0.018, u + a + 0.014, b + 0.014, Ht + 0.006, L >= 3 ? rd : m); cv(u, Ht, a, b, 0.085, 0.055, L >= 3 ? fr('chevron', Ht, Ht + 0.085, 12, '#e8dcb8', '#2f6fb5', '#b8402c') : m); B(u - a - 0.055, -b - 0.055, Ht + 0.085, u + a + 0.055, b + 0.055, Ht + 0.105, L >= 5 ? gold() : m); B(u - a - 0.03, -b - 0.03, Ht + 0.1, u + a + 0.03, b + 0.03, Ht + 0.108, stone('#cbbd95', 0.1, 8));
    if (L >= 2) for (const v of SG) for (const d of L >= 4 ? [-0.1, 0.1] : [0]) { G.C(u + d, v * (tv + 0.085), 0.011, 0, Ht + 0.32, wood('#6b4a2a')); G.E(u + d, v * (tv + 0.085), Ht + 0.33, 0.014, 0.014, 0.018, L >= 4 ? gold() : wood('#6b4a2a')); G.B(u + d, v * (tv + 0.085) - 0.004, Ht + 0.16, u + d + 0.11, v * (tv + 0.085) + 0.004, Ht + 0.3, K.mat.cloth(L >= 4 ? (d > 0 ? '#b8402c' : '#2f6fb5') : '#b8402c')); }
  }
  const z0 = doorH + 0.03; const w = tc - tu; const vv = tv - 0.05; B(-w, -vv, z0, w, vv, z0 + 0.26, m); B(-hu - 0.03, -vv - 0.008, z0 - 0.05, hu + 0.03, vv + 0.008, z0, L >= 3 ? bl : wood('#6b4a2a'));
  if (L >= 3) for (const v of SG) { B(-w, v > 0 ? vv : -vv - 0.008, z0 + 0.04, w, v > 0 ? vv + 0.008 : -vv, z0 + 0.17, L >= 4 ? fr('glyph', z0 + 0.045, z0 + 0.165, 8, '#f3ecd8', '#2a5fa6', '#c8922a', { seq: 1, g: 1 }) : plain('#d9a83a')); if (L >= 4) { G.E(0, v * (vv + 0.012), z0 + 0.105, 0.055, 0.012, 0.055, gold()); for (const sg of SG) for (let k = 0; k < 4; k++) G.E(sg * (0.09 + k * 0.055), v * (vv + 0.01), z0 + 0.115 + k * 0.004, 0.036, 0.007, 0.026 - k * 0.003, k % 2 ? bl : rd); } }
  const zt = z0 + 0.26; B(-w, -vv - 0.012, zt - 0.015, w, vv + 0.012, zt + 0.004, L >= 3 ? rd : m); { const [x0, y0] = xy(-w, -vv); const [x1, y1] = xy(w, vv); mt.batter(s, Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), zt, zt + 0.06, xy(0, 1)[0] ? -0.045 : 0, xy(0, 1)[1] ? -0.045 : 0, L >= 3 ? fr('chevron', zt, zt + 0.06, 12, '#e8dcb8', '#2f6fb5', '#b8402c') : m); B(-w, -vv - 0.047, zt + 0.06, w, vv + 0.047, zt + 0.072, L >= 5 ? gold() : m); B(-w, -vv - 0.03, zt + 0.068, w, vv + 0.03, zt + 0.076, stone('#cbbd95', 0.1, 8)); }
  for (const sg of SG) { B(sg * hu - 0.03, -vv - 0.01, 0, sg * hu + 0.03, vv + 0.01, z0, L >= 3 ? stone('#e4d6b0', 0.09, 6) : m); if (L >= 5) for (const v of SG) { // zittende beelden
    G.B(sg * (hu + 0.0) - 0.05, v * (tv + 0.12) - 0.05, 0, sg * hu + 0.05, v * (tv + 0.12) + 0.05, 0.1, stone('#cbb98a')); G.Cap([sg * hu, v * (tv + 0.11), 0.12], [sg * hu, v * (tv + 0.11), 0.3], 0.036, stone('#dccb9c')); G.E(sg * hu, v * (tv + 0.12), 0.36, 0.036, 0.032, 0.045, stone('#dccb9c')); G.B(sg * hu - 0.04, v * (tv + 0.115) - 0.025, 0.3, sg * hu + 0.04, v * (tv + 0.115) + 0.025, 0.37, plain('#2f6fb5')); G.B(sg * hu - 0.03, v * (tv + 0.16) - 0.03, 0.1, sg * hu + 0.03, v * (tv + 0.16) + 0.03, 0.18, stone('#dccb9c')); } }
  fire(G, tc, tv + 0.03, 0.34); fire(G, -tc, tv + 0.03, 0.34);
  return zt + 0.08;
}

// ---------- Grieken: twee torens en een propylon met zuilen, meander en een fronton ----------
function greekGate(G) {
  const { B, Gable, Hip, Win, L, tc, tu, tv, hu, doorH } = G;
  const c = [null, '#b3ab9a', '#bcb3a0', '#d9d2c0', '#e0d9c8', '#f0ebe0'][L]; const m = L >= 3 ? stone(c, 0.1, 5) : stone(c, 0.06, 8); const tr = stone(L >= 5 ? '#faf6ec' : '#e6dfcf', 0.05, 5); const Ht = (30 + 5 * L) / 39.19; const rm = tiles(L >= 5 ? '#b4552f' : '#a9502f', 20);
  for (const sg of SG) {
    const u = sg * tc;
    if (L >= 3) { B(u - tu - 0.05, -tv - 0.07, 0, u + tu + 0.05, tv + 0.07, 0.045, tr); B(u - tu - 0.02, -tv - 0.035, 0.045, u + tu + 0.02, tv + 0.035, 0.09, tr); B(u - tu, -tv, 0.09, u + tu, tv, Ht, m); for (const a of [-1, 1]) for (const b of [-1, 1]) B(u + a * (tu - 0.02) - 0.028, b * (tv - 0.02) - 0.028, 0.09, u + a * (tu - 0.02) + 0.028, b * (tv - 0.02) + 0.028, Ht, tr); } else G.batter(u - tu - 0.04, -tv - 0.04, u + tu + 0.04, tv + 0.04, 0, Ht * 0.66, 0.04, 0.04, m);
    if (L < 3) { B(u - tu + 0.01, -tv + 0.01, Ht * 0.64, u + tu - 0.01, tv - 0.01, Ht, L === 1 ? wood('#8d6a3e', 16) : plaster('#e3d4b4', 0.2)); for (const v of [tv - 0.01, -tv - 0.002]) Win('v', v, u - 0.035, u + 0.035, Ht * 0.74, Ht * 0.74 + 0.11, dark()); Hip(u - tu, -tv, u + tu, tv, Ht, 0.17, L === 1 ? K.mat.thatch() : rm, 0.06); continue; }
    B(u - tu - 0.016, -tv - 0.016, Ht * 0.6, u + tu + 0.016, tv + 0.016, Ht * 0.6 + 0.03, tr);
    for (const v of [tv, -tv - 0.012]) { for (const a of [-0.085, 0.085]) Win('v', v, u + a - 0.03, u + a + 0.03, Ht * 0.68, Ht * 0.68 + 0.13, dark()); Win('v', v, u - 0.014, u + 0.014, Ht * 0.3, Ht * 0.3 + 0.13, dark()); }
    Win('u', u + sg * tu - (sg < 0 ? 0.012 : 0), -0.03, 0.03, Ht * 0.68, Ht * 0.68 + 0.13, dark());
    if (L >= 4) B(u - tu - 0.008, -tv - 0.008, Ht - 0.13, u + tu + 0.008, tv + 0.008, Ht - 0.05, fr('key', Ht - 0.125, Ht - 0.055, 10, L >= 5 ? '#f4efe3' : '#e6dfcf', '#2e5fa8', '#2e5fa8'));
    B(u - tu - 0.03, -tv - 0.03, Ht - 0.04, u + tu + 0.03, tv + 0.03, Ht, tr); crenel(u - tu + 0.0, -tv + 0.0, u + tu - 0.0, tv - 0.0, 0.15, (x, y, al) => { const [a, b] = al ? [0.048, 0.024] : [0.024, 0.048]; B(x - a, y - b, Ht, x + a, y + b, Ht + 0.1, m); B(x - a - 0.006, y - b - 0.006, Ht + 0.1, x + a + 0.006, y + b + 0.006, Ht + 0.118, L >= 5 ? gold() : tr); });
    if (L >= 4) hang(G, u, tv + 0.002, Ht * 0.18, Ht * 0.52, 0.06, '#2e5fa8', '#e0b23a');
  }
  if (L < 3) { const zb = doorH + 0.06; for (const sg of SG) for (const v of [-0.13, 0.13]) G.C(sg * (hu - 0.02), v, 0.032, 0, zb, wood('#6f4d2c')); B(-tc + tu, -0.17, zb, tc - tu, 0.17, zb + 0.06, wood('#7a5a36')); Gable(-tc + tu, -0.18, tc - tu, 0.18, zb + 0.06, 0.17, L === 1 ? K.mat.thatch() : rm, 0.05); return zb + 0.23; }
  const zc = doorH + 0.15; const vc = tv + 0.02; // zuilen voor en achter
  for (const v of SG) for (const a of [-hu + 0.04, -hu + 0.24, hu - 0.24, hu - 0.04]) { if (L < 4 && Math.abs(a) < hu - 0.1) continue; const x = a; B(x - 0.055, v * vc - 0.055, 0, x + 0.055, v * vc + 0.055, 0.04, tr); G.s.frustum(...G.xy(x, v * vc), 0.04, 0.033, 0.04, zc - 0.04, { ...stone('#f4efe4', 0.4, 2), rd: 1 }, null, true); B(x - 0.052, v * vc - 0.052, zc - 0.035, x + 0.052, v * vc + 0.052, zc, tr); }
  const w = tc - tu; B(-w, -vc - 0.045, zc, w, vc + 0.045, zc + 0.12, tr); B(-w, -vc - 0.052, zc + 0.045, w, vc + 0.052, zc + 0.108, fr('key', zc + 0.048, zc + 0.105, 9, '#f4efe3', L >= 4 ? '#2e5fa8' : '#a8402e', '#2e5fa8'));
  // fronton naar voren en naar achteren
  const zf = zc + 0.12; Gable(-w - 0.0, -vc - 0.03, w + 0.0, vc + 0.03, zf, 0.1, rm, 0.045); const X = G.xy(1, 0)[0] === 1; const [gx, gy] = [0.4, vc + 0.05]; const [x0, y0] = G.xy(-gx, -gy); const [x1, y1] = G.xy(gx, gy);
  G.s.gable(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), zf, 0.2, X ? 'y' : 'x', { ...rm, side: plaster('#f4efe4', zf - 0.2) }, 0.035);
  for (const v of SG) { G.E(0, v * (gy + 0.022), zf + 0.075, 0.045, 0.012, 0.045, L >= 4 ? gold() : plain('#a8402e')); if (L >= 5) { G.E(0, v * (gy + 0.01), zf + 0.225, 0.022, 0.018, 0.04, gold()); for (const sg of SG) G.E(sg * (gx + 0.02), v * (gy + 0.01), zf + 0.04, 0.018, 0.016, 0.034, gold()); } }
  fire(G, tc, tv, 0.36); fire(G, -tc, tv, 0.36);
  return zf + 0.2;
}

// ---------- Babylon: de Isjtarpoort: blauwe tegels, rijen leeuwen, rozetten, een echte boog en getrapte kantelen ----------
function babylonGate(G) {
  const { B, L, tc, tu, tv, hu, doorH } = G;
  const c = [null, '#a8824f', '#b58c55', '#c49a62', '#c79e67', '#cda56e'][L]; const mud = brick(c, 0.036, 13); const blue = L >= 3 ? tilew('#2459a8') : mud; const Ht = (38 + 7 * L) / 39.19; const crest = L >= 5 ? gold() : L >= 3 ? plain('#e0b23a') : mud; const yl = L >= 5 ? gold() : plain('#e0b23a');
  const step = (z, h, w) => (u, v, al) => { for (const [k, a, b, mm] of [[1, 0, 0.4, blue], [0.62, 0.4, 0.74, blue], [0.3, 0.74, 1, crest]]) { const [x, y] = al ? [w * k, 0.026] : [0.026, w * k]; B(u - x, v - y, z + h * a, u + x, v + y, z + h * b, mm); } };
  for (const sg of SG) {
    const u = sg * tc; G.batter(u - tu - 0.05, -tv - 0.05, u + tu + 0.05, tv + 0.05, 0, 0.13, 0.05, 0.05, mud); B(u - tu, -tv, 0.12, u + tu, tv, Ht, L >= 3 ? blue : mud);
    if (L < 3) for (const a of [-0.13, 0, 0.13]) B(u + a - 0.035, -tv - 0.02, 0, u + a + 0.035, tv + 0.02, Ht - 0.1, mud);
    if (L >= 3) { const rows = L >= 5 ? [0.2, 0.46, 0.72] : L >= 4 ? [0.24, 0.58] : [0.42]; for (const f of rows) { const z = Ht * f; B(u - tu - 0.008, -tv - 0.008, z, u + tu + 0.008, tv + 0.008, z + 0.17, fr('lion', z + 0.01, z + 0.16, 3.2, '#2459a8', '#e9c46a', '#a85a28', { gl: 1 })); } }
    if (L >= 3) { B(u - tu - 0.012, -tv - 0.012, Ht - 0.13, u + tu + 0.012, tv + 0.012, Ht - 0.05, fr('rose', Ht - 0.122, Ht - 0.058, 13, '#2459a8', '#f2ead2', '#e8b93a', { gl: 1, re: 0.4 })); for (const z of [Ht - 0.143, Ht - 0.05]) B(u - tu - 0.018, -tv - 0.018, z, u + tu + 0.018, tv + 0.018, z + 0.013, yl); }
    B(u - tu - 0.02, -tv - 0.02, Ht - 0.03, u + tu + 0.02, tv + 0.02, Ht + 0.03, blue); B(u - tu + 0.04, -tv + 0.04, Ht + 0.028, u + tu - 0.04, tv - 0.04, Ht + 0.034, brick('#a8824f', 0.08, 9)); crenel(u - tu, -tv, u + tu, tv, 0.13, step(Ht + 0.03, 0.12, 0.05));
  }
  const w = tc - tu; const bv = tv - 0.05; const Hm = Math.max(doorH + 0.5, Ht * 0.84); const top = arch(G, bv, hu, doorH - 0.02, 0.26, Hm, L >= 3 ? blue : mud, L >= 3 ? plain('#f2ead2') : brick('#d0ab74', 0.036, 13)); for (const sg of SG) B(sg > 0 ? hu : -w, -bv, 0, sg > 0 ? w : -hu, bv, Hm, L >= 3 ? blue : mud);
  if (L >= 3) for (const v of SG) { B(-w, v > 0 ? bv : -bv - 0.01, Hm - 0.12, w, v > 0 ? bv + 0.01 : -bv, Hm - 0.045, fr('rose', Hm - 0.115, Hm - 0.05, 13, '#2459a8', '#f2ead2', '#e8b93a', { gl: 1, re: 0.4 })); for (let z = Hm - 0.315; z > top + 0.0; z -= 0.19) B(-w, v > 0 ? bv : -bv - 0.008, z, w, v > 0 ? bv + 0.008 : -bv, z + 0.165, fr('lion', z + 0.005, z + 0.16, 3.2, '#2459a8', '#e9c46a', '#a85a28', { gl: 1 })); }
  crenel(-w, -bv + 0.02, w, bv - 0.02, 0.13, (u, v, al) => { if (al) step(Hm, 0.11, 0.05)(u, v, al); });
  fire(G, tc, tv, 0.3); fire(G, -tc, tv, 0.3);
  return Hm + 0.06;
}

// ---------- Perzen: iwanpoort: een hoog kader met een spitsboog, sterrentegels, ronde torens met turkooizen koepels ----------
function persiaGate(G) {
  const { B, L, tc, tu, tv, hu, doorH } = G;
  const c = [null, '#c0a67a', '#cdb68c', '#dccaa6', '#e6d8b8', '#f2e8d2'][L]; const m = L === 1 ? clap(c, 0.095) : plaster(c); const Ht = (36 + 6 * L) / 39.19; const TQ = '#1f8f94'; const rd = (x) => ({ ...x, rd: 1 }); const r = Math.min(tu, tv) + 0.02;
  for (const sg of SG) {
    const [x, y] = G.xy(sg * tc, 0); const s = G.s; s.frustum(x, y, r + 0.05, r, 0, Ht, m, null, true); if (L >= 3) s.frustum(x, y, r + 0.057, r + 0.048, 0, 0.1, rd(L >= 4 ? tilew(TQ) : stone('#c0ab84', 0.05, 7)), null, true);
    if (L >= 2) { const z = Ht * 0.8; s.cyl(x, y, r + 0.018, z, z + 0.1, rd(L >= 4 ? fr('star', z, z + 0.1, 9, '#23589e', '#e9dfc8', '#35b0aa', { gl: 1 }) : L === 3 ? tilew(TQ) : plaster('#b39c70'))); }
    if (L >= 5) s.cyl(x, y, r + 0.03, Ht * 0.26, Ht * 0.6, rd(fr('guard', Ht * 0.27, Ht * 0.59, 6, TQ, '#e8c25a', '#7c4a26', { gl: 1, re: 0.6 }))); s.cyl(x, y, r + 0.02, Ht - 0.01, Ht + 0.03, m);
    if (L < 3) for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.2832; s.ell(x + Math.cos(a) * (r - 0.02), y + Math.sin(a) * (r - 0.02), Ht + 0.03, 0.04, 0.04, 0.08, m, Ht + 0.03); } else { G.dome(sg * tc, 0, r * 0.94, Ht + 0.03, r * (L >= 5 ? 1.3 : 1.05), K.mat.glaze(L >= 5 ? '#2496a0' : '#2aa3a3', x, y)); const zt = Ht + 0.03 + r * (L >= 5 ? 1.3 : 1.05); s.cyl(x, y, 0.008, zt - 0.02, zt + 0.08, gold()); s.ell(x, y, zt + 0.03, 0.02, 0.02, 0.022, gold()); }
  }
  // kader (pishtaq)
  const Hp = Ht * (L >= 3 ? 1.12 : 1.0); const v0 = tv - 0.03; const w = tc - tu * 0.35; const top = doorH + 0.02 + Math.min(0.36, Hp - doorH - 0.2);
  for (const sg of SG) B(sg > 0 ? hu : -w, -v0, 0, sg > 0 ? w : -hu, v0, Hp, m); arch(G, v0, hu, doorH - 0.04, top - doorH + 0.04, Hp, m, L >= 3 ? tilew(TQ) : plaster('#a68d62'), true, 0.03);
  if (L >= 2) for (const v of SG) { const mm = L >= 4 ? (n, z0, z1) => fr('star', z0, z1, n, '#23589e', '#e9dfc8', '#35b0aa', { gl: 1, re: 0.4 }) : () => (L === 3 ? tilew(TQ) : plaster('#b39c70')); const a = v > 0 ? v0 : -v0 - 0.012; B(-w + 0.02, a, Hp - 0.12, w - 0.02, a + 0.012, Hp - 0.03, mm(11, Hp - 0.12, Hp - 0.03)); for (const sg of SG) B(sg > 0 ? hu + 0.03 : -w + 0.02, a, 0.04, sg > 0 ? w - 0.02 : -hu - 0.03, a + 0.012, Hp - 0.12, L >= 4 ? tilew('#23589e') : mm(11, 0, 1)); if (L >= 4 && Hp - top > 0.42) B(-hu + 0.02, a, top + 0.06, hu - 0.02, a + 0.008, Hp - 0.17, { k: 'tilework', c: K.rgb(TQ), row: 0.05, bw: 1 / 11 }), B(-hu + 0.06, a - 0.001, top + 0.1, hu - 0.06, a + 0.01, top + 0.19, fr('star', top + 0.1, top + 0.19, 11, '#23589e', '#e9dfc8', '#e0b23a', { gl: 1, re: 0.4 })); if (L >= 5) for (const z of [Hp - 0.03, Hp - 0.128]) B(-w + 0.02, a - 0.002, z, w - 0.02, a + 0.016, z + 0.012, gold()); }
  crenel(-w, -v0 + 0.02, w, v0 - 0.02, 0.15, (u, v, al) => { if (!al) return; B(u - 0.05, v - 0.025, Hp, u + 0.05, v + 0.025, Hp + 0.045, m); B(u - 0.03, v - 0.025, Hp + 0.045, u + 0.03, v + 0.025, Hp + 0.08, m); B(u - 0.012, v - 0.025, Hp + 0.08, u + 0.012, v + 0.025, Hp + 0.11, L >= 5 ? gold() : m); });
  fire(G, tc, tv + 0.01, 0.3); fire(G, -tc, tv + 0.01, 0.3);
  return Hp + 0.05;
}

// ---------- China: bakstenen voet met een boogpoort en een houten poorttoren met rode zuilen en gebogen daken ----------
function chineseGate(G) {
  const { B, C, Win, L, tc, tu, tv, hu, doorH, s, xy } = G; const RED = '#a8281e'; const st = { roofC: L >= 5 ? '#d29f2a' : '#3f7a55', wood: '#8e2a20', trim: RED };
  const roofAt = (u0, v0, u1, v1, z, h, lv, big) => { const [x0, y0] = xy(u0, v0); const [x1, y1] = xy(u1, v1); return K.cnRoof(s, st, Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), z, h, lv, big); };
  if (L < 3) {
    const m = clap(L === 1 ? '#b48a5a' : '#bd9564', 0.064); const H = 0.62;
    for (const sg of SG) { const u = sg * tc; G.batter(u - tu - 0.05, -tv - 0.05, u + tu + 0.05, tv + 0.05, 0, H, 0.05, 0.05, m); if (L === 2) G.batter(u - tu - 0.056, -tv - 0.056, u + tu + 0.056, tv + 0.056, 0, 0.12, 0.012, 0.012, brick('#7f7b75', 0.034, 12)); for (const v of [tv, -tv - 0.012]) Win('v', v + 0.02 * Math.sign(v), u - 0.02, u + 0.02, 0.3, 0.42, dark()); }
    B(-hu - 0.1, -0.16, doorH + 0.02, hu + 0.1, 0.16, doorH + 0.09, wood(L === 2 ? '#7a3024' : '#5a3a22')); for (const sg of SG) for (const v of [-0.13, 0.13]) C(sg * (hu - 0.01), v, 0.032, 0, doorH + 0.05, L === 2 ? plain('#8e2a20') : wood('#5a3a22'));
    const z = H; for (const u of [-0.9, -0.45, 0.45, 0.9]) for (const v of [-0.15, 0.15]) C(u, v, 0.022, z - 0.02, z + 0.3, L === 2 ? plain('#8e2a20') : wood('#5a3a22')); B(-0.96, -0.2, z, 0.96, 0.2, z + 0.03, wood('#8a6238')); for (const v of SG) B(-0.95, v * 0.17 - 0.008, z + 0.03, 0.95, v * 0.17 + 0.008, z + 0.12, wood('#8a6238'));
    return roofAt(-0.92, -0.17, 0.92, 0.17, z + 0.3, 0.26, L, false);
  }
  const gb = L >= 5 ? '#98938b' : L >= 4 ? '#8e8982' : '#86817a'; const m = brick(gb, 0.034, 11); const ft = stone(L >= 5 ? '#e4dfd4' : '#a5a097', 0.08, 5); const cap = stone('#b5b0a5', 0.05, 5); const H = 0.86; const W = tc + tu;
  // voet met boog: één zwaar blok met schuine zijden
  for (const sg of SG) { const a = sg > 0 ? hu : -W; const b = sg > 0 ? W : -hu; B(a, -tv, 0, b, tv, H, m); B(a, -tv - 0.03, 0, b, tv + 0.03, 0.16, ft); }
  arch(G, tv, hu, doorH - 0.02, 0.22, H, m, L >= 5 ? stone('#f0ece2', 0.05, 8) : cap); B(-W - 0.012, -tv - 0.022, H - 0.03, W + 0.012, tv + 0.022, H, cap);
  for (const v of SG) { const a = v > 0 ? tv : -tv - 0.012; if (L >= 4) B(-W, a, H - 0.12, W, a + 0.012, H - 0.04, fr(L >= 5 ? 'cloud' : 'fret', H - 0.115, H - 0.045, L >= 5 ? 6 : 12, L >= 5 ? '#23598c' : '#2f6f5f', L >= 5 ? '#f0dca0' : '#e2c25a', '#c83a28', { re: 0.4 })); B(-0.17, a - 0.004, H - (L >= 4 ? 0.13 : 0.1), 0.17, a + 0.018, H + 0.005, plain(L >= 4 ? '#1f4d78' : '#3a2a20')); B(-0.13, v > 0 ? a + 0.018 : a - 0.006, H - 0.075, 0.13, v > 0 ? a + 0.022 : a, H - 0.045, gold()); }
  crenel(-W + 0.02, -tv + 0.015, W - 0.02, tv - 0.015, 0.17, (u, v, al) => { const [x, y] = al ? [0.06, 0.018] : [0.018, 0.06]; B(u - x, v - y, H, u + x, v + y, H + 0.11, m); if (L >= 4) B(u - x - 0.004, v - y - 0.004, H + 0.11, u + x + 0.004, v + y + 0.004, H + 0.125, L >= 5 ? plain('#d29f2a') : cap); });
  // poorttoren: rode zuilen, vensters met latwerk, beschilderde balk
  const U = 0.78; const V = tv - 0.07; const z1 = H + 0.36; B(-U + 0.05, -V + 0.04, H, U - 0.05, V - 0.04, z1, plaster('#efe6d2', H - 0.1)); for (const a of [-0.52, -0.17, 0.17, 0.52]) for (const v of [V - 0.04, -V + 0.028]) Win('v', v, a - 0.11, a + 0.11, H + 0.12, H + 0.27, { k: 'bars', c: K.rgb('#8e2a20'), n: 8 });
  for (let k = 0; k < 5; k++) for (const v of SG) C(-U + (k * U) / 2, v * V, 0.022, H, z1, plain(RED)); B(-U - 0.015, -V - 0.015, z1 - 0.055, U + 0.015, V + 0.015, z1, L >= 4 ? fr('fret', z1 - 0.053, z1 - 0.003, 14, '#2f6f5f', '#e2c25a', '#c83a28', { re: 0.3 }) : plain(RED));
  let top;
  if (L >= 4) { roofAt(-U, -V, U, V, z1, 0.13, 3, false); const U2 = U * 0.74; const V2 = V * 0.62; const z2 = z1 + 0.24; B(-U2, -V2, z1 + 0.03, U2, V2, z2, plaster('#efe6d2', z1 - 0.1)); for (let k = 0; k < 5; k++) for (const v of SG) C(-U2 + (k * U2) / 2, v * V2, 0.018, z1 + 0.05, z2, plain(RED)); B(-U2 - 0.01, -V2 - 0.01, z2 - 0.045, U2 + 0.01, V2 + 0.01, z2, plain('#2f6f8f')); top = roofAt(-U2, -V2, U2, V2, z2, 0.28, L === 4 ? 3 : 4, true); } else top = roofAt(-U, -V, U, V, z1, 0.3, 3, true);
  for (const sg of SG) for (const v of SG) { const u = sg * (hu + 0.12); G.Cap([u, v * tv, 0.66], [u, v * (tv + 0.075), 0.66], 0.007, wood('#4a2a1a')); G.E(u, v * (tv + 0.072), 0.58, 0.04, 0.04, 0.046, plain('#d2331f')); G.C(u, v * (tv + 0.072), 0.018, 0.528, 0.54, gold()); G.C(u, v * (tv + 0.072), 0.018, 0.62, 0.632, gold()); }
  if (L >= 4) for (const sg of SG) hang(G, sg * (tc + 0.05), tv + 0.012, 0.2, 0.5, 0.055, '#b02a1f', '#e2b43a');
  if (L >= 5) for (const sg of SG) for (const v of SG) { const u = sg * (hu + 0.03); const y = v * (tv + 0.16); B(u - 0.055, y - 0.055, 0, u + 0.055, y + 0.055, 0.09, ft); G.E(u, y, 0.15, 0.045, 0.05, 0.065, stone('#ddd8cc')); G.E(u, y + v * 0.02, 0.23, 0.045, 0.045, 0.045, stone('#e4dfd4')); G.E(u, y + v * 0.055, 0.22, 0.022, 0.02, 0.02, stone('#d2ccc0')); } // leeuwen
  return top;
}

// ---------- Turken: ronde torens met loden spitsen, een portaal met een spitsboog, Iznik-tegels en een gouden halve maan ----------
function turksGate(G) {
  const { B, C, Hip, L, tc, tu, tv, hu, doorH, s, xy } = G; const BR = '#a8553a';
  if (L < 3) { // palanka: blokhuizen met schanskorven ervoor en een galerij boven de poort
    const H = 0.62; for (const sg of SG) { const u = sg * tc; if (L === 2) G.batter(u - tu - 0.05, -tv - 0.05, u + tu + 0.05, tv + 0.05, 0, 0.18, 0.04, 0.04, stone('#b9ad97', 0.055, 8)); B(u - tu, -tv, 0, u + tu, tv, H, K.mat.logs('#8a6238')); for (const v of SG) for (const a of [-0.13, 0.0, 0.13]) { C(u + a, v * (tv + 0.055), 0.058, 0, 0.27, { k: 'wicker', c: K.rgb(a ? '#a0794a' : '#93703f') }); G.E(u + a, v * (tv + 0.055), 0.27, 0.05, 0.05, 0.03, { k: 'dirt', c: K.rgb('#7d6240') }); } const q = 0.04; B(u - tu - q, -tv - q, H, u + tu + q, tv + q, H + 0.03, wood('#6b4a2c')); for (const v of SG) B(u - tu - q, v * (tv + q - 0.01) - 0.01, H + 0.03, u + tu + q, v * (tv + q - 0.01) + 0.01, H + 0.13, wood('#94693a')); for (const a of SG) { B(u + a * (tu + q - 0.01) - 0.01, -tv - q, H + 0.03, u + a * (tu + q - 0.01) + 0.01, tv + q, H + 0.13, wood('#94693a')); for (const v of SG) C(u + a * (tu + q - 0.015), v * (tv + q - 0.015), 0.015, H, H + 0.27, wood('#5f4228')); } G.K(u, 0, tu * 1.5, H + 0.26, H + 0.56, K.mat.cloth(sg > 0 ? '#b3392c' : '#2a5fa8')); G.E(u, 0, H + 0.57, 0.02, 0.02, 0.024, L === 2 ? gold() : wood('#5f4228')); }
    const zb = doorH + 0.07; B(-tc + tu, -0.16, zb, tc - tu, 0.16, zb + 0.04, wood('#8a5a30')); for (const v of SG) B(-tc + tu, v * 0.15 - 0.01, zb + 0.04, tc - tu, v * 0.15 + 0.01, zb + 0.16, L === 2 ? wood('#b3392c') : wood('#94693a')); if (L === 2) { for (const a of [-0.5, 0.5]) for (const v of SG) C(a, v * 0.14, 0.014, zb, zb + 0.32, wood('#5f4228')); Hip(-0.54, -0.16, 0.54, 0.16, zb + 0.32, 0.14, tiles('#9a5a3a'), 0.04); }
    return L === 2 ? zb + 0.44 : zb + 0.16;
  }
  const sc = L >= 5 ? '#f0ebe0' : L >= 4 ? '#e4dac4' : '#d9cdb4'; const m = stone(sc, 0.07, 6); const mr = { ...m, rd: 1 }; const br = brick(BR, 0.022, 12); const brr = { ...br, rd: 1 }; const Ht = (34 + 6 * L) / 39.19; const r = tu + 0.015;
  for (const sg of SG) {
    const [x, y] = xy(sg * tc, 0); s.frustum(x, y, r + 0.06, r + 0.005, 0, 0.2, mr, null, true); s.cyl(x, y, r, 0.18, Ht, mr); for (const z of [0.3, 0.52, 0.8]) if (z < Ht - 0.15) s.cyl(x, y, r + 0.006, z, z + 0.066, brr);
    s.frustum(x, y, r, r + 0.045, Ht - 0.1, Ht - 0.02, mr, null, true); s.cyl(x, y, r + 0.045, Ht - 0.02, Ht + 0.05, L >= 4 ? { ...fr('tulip', Ht - 0.018, Ht + 0.048, 11, '#f2efe6', '#2a5fa8', '#c23a2a', { gl: 1, re: 0.3 }), rd: 1 } : mr);
    for (let k = 0; k < 11; k++) { const a = (k / 11) * 6.2832; const px = x + Math.cos(a) * (r + 0.015); const py = y + Math.sin(a) * (r + 0.015); s.box(px - 0.032, py - 0.032, Ht + 0.05, px + 0.032, py + 0.032, Ht + 0.12, m); s.hip(px - 0.032, py - 0.032, px + 0.032, py + 0.032, Ht + 0.12, 0.045, m, 0.002); }
    for (const a of [0.12, 0.785, 1.45]) for (const z of [0.4, Ht - 0.24]) s.box(x + Math.cos(a) * r - 0.014, y + Math.sin(a) * r - 0.014, z, x + Math.cos(a) * r + 0.014, y + Math.sin(a) * r + 0.014, z + 0.11, dark());
    if (L >= 4) { const top = Ht + (L >= 5 ? 0.72 : 0.56); s.cyl(x, y, r - 0.05, Ht + 0.04, Ht + 0.14, mr); s.cone(x, y, r - 0.015, Ht + 0.14, top, K.mat.glaze('#6f7780', x, y)); K.alem(s, x, y, top - 0.01, L >= 5 ? 1.05 : 0.8); }
  }
  // portaal
  const v0 = tv - 0.02; const w = tc - tu * 0.4; const Hp = Math.max(doorH + 0.52, Ht * 0.9); for (const sg of SG) { B(sg > 0 ? hu : -w, -v0, 0, sg > 0 ? w : -hu, v0, Hp, m); }
  arch(G, v0, hu, doorH - 0.05, 0.32, Hp, m, L >= 4 ? tilew('#2a8a9a') : br, true, 0.035);
  for (const v of SG) { const a = v > 0 ? v0 : -v0 - 0.01; B(-w + 0.03, a, Hp - 0.13, w - 0.03, a + 0.01, Hp - 0.03, L >= 4 ? fr('tulip', Hp - 0.125, Hp - 0.035, 10, '#f2efe6', '#2a5fa8', '#c23a2a', { gl: 1, re: 0.3 }) : br); for (const z of [Hp - 0.142, Hp - 0.03]) B(-w + 0.03, a - 0.003, z, w - 0.03, a + 0.014, z + 0.013, L >= 5 ? gold() : L >= 4 ? tilew('#2a8a9a') : stone('#efe6d2', 0.05, 5)); B(-0.14, a - 0.002, Hp - 0.205, 0.14, a + 0.013, Hp - 0.15, plain('#1f4a3a')); B(-0.115, v > 0 ? a + 0.013 : a - 0.006, Hp - 0.187, 0.115, v > 0 ? a + 0.017 : a - 0.002, Hp - 0.168, gold()); }
  B(-w, -v0 - 0.01, Hp, w, v0 + 0.01, Hp + 0.03, m); crenel(-w, -v0 + 0.02, w, v0 - 0.02, 0.15, (u, v, al) => { if (!al) return; B(u - 0.05, v - 0.025, Hp + 0.03, u + 0.05, v + 0.025, Hp + 0.1, m); Hip(u - 0.05, v - 0.025, u + 0.05, v + 0.025, Hp + 0.1, 0.05, L >= 5 ? K.mat.glaze('#7a828b') : m, 0.004); });
  if (L >= 5) { G.dome(0, 0, 0.2, Hp + 0.03, 0.17, K.mat.glaze('#6f7780')); K.alem(s, 0, 0, Hp + 0.19, 0.9); }
  if (L >= 4) for (const sg of SG) hang(G, sg * (hu + 0.09), v0 + 0.012, 0.34, 0.62, 0.05, '#a8322a', '#e8c25a'); fire(G, hu + 0.02, tv - 0.01, 0.3); fire(G, -hu - 0.02, tv - 0.01, 0.3);
  return L >= 5 ? Hp + 0.24 : Hp + 0.06;
}

export const CIV_GATES = { yamato: yamatoGate, egypt: egyptGate, greek: greekGate, babylon: babylonGate, persia: persiaGate, chinese: chineseGate, turks: turksGate, vikings: vikingGate };
