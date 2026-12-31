// Chinezen in 3D (zie civkit.js voor de afspraken): echt hol gebogen daken met opwippende hoeken, consoles (dougong) en
// beschilderde balken onder de dakrand, rode lakzuilen, papieren ramen met traliewerk, terrassen van wit marmer.
// Elk soort gebouw heeft zijn eigen voorbeeld: hofhuizen (siheyuan), witte huizen met paardenhoofd-gevels (Huizhou), ronde
// lemen burchten (tulou), een wachttoren van de Grote Muur, een windmolen met jonkzeilen, een erepoort (paifang) voor het
// gilde, de Verboden Stad als Adelshof, een tempel met een porseleinen pagode en de Tempel van de Hemel als monument.
import { K, hull, prism, turned, pane, plant, batter, shore } from './civkit.js';
import { catapult } from './figmodels.js';
import { solid } from './storey.js';
import { tuftOf } from './propmodels.js';

const figCatapult = solid(catapult);

const rgb = (c) => K.rgb(c);
const plain = (c) => K.mat.plain(c);
const wood = (c = '#7a4a2a') => K.mat.wood(c);
const gold = () => K.mat.gold();
const iron = (c = '#4a4d52') => K.mat.metal(c);
const C = { red: '#a82a1c', redD: '#7e1f16', white: '#f0e9db', brick: '#8b8882', brickD: '#74716b', earth: '#b98f60', marble: '#e8e4d9', grey: '#62655f', green: '#2f8257', yellow: '#cb9024', blue: '#2a5a9c', beam: '#2f6f5f', sand: '#bfa878', bamboo: '#8fa04e' };
const tile = (c = C.grey) => ({ k: 'kawara', c: rgb(c), tw: 0.046, rh: 0.055, gl: c !== C.grey });
const brick = (c = C.brick) => ({ k: 'brick', c: rgb(c), row: 0.03, bw: 0.075, reg: 1 });
const earth = (c = C.earth, z0 = 0) => ({ k: 'clap', c: rgb(c), z0, bh: 0.06 }); // lagen aangestampte leem
const marble = (c = C.marble) => ({ k: 'stone', c: rgb(c), row: 0.06, bw: 0.14, reg: 1 });
const plaster = (c = C.white, z0 = 0) => ({ k: 'plaster', c: rgb(c), z0, z1: z0 + 1 });
const fr = (pat, z0, z1, n, c, c2, c3, o = {}) => ({ k: 'frieze', pat, z0, z1, n, c: rgb(c), c2: rgb(c2), c3: rgb(c3), re: 0.4, ...o });
const paper = (c = C.red) => ({ k: 'win', lat: 1, frame: rgb(c) });
const dirt = (c = C.sand) => ({ k: 'dirt', c: rgb(c) });
const bamboo = (c = '#b59a52') => ({ k: 'bark', c: rgb(c) });
// bladerkruin (dezelfde blaadjes als de bomen in het bos)
const tuft = (s, x, y, z, r, pal, seed, n = 10, flat = 0.8) => { let q = Math.abs(Math.round(seed * 977)) % 9973; tuftOf(s, x, y, z, r, r * flat, pal, () => { q = (q * 1103 + 337) % 9973; return q / 9973; }, n); };
const quad = (x0, y0, x1, y1, f) => { f(x0, y0, -1, -1); f(x1, y0, 1, -1); f(x0, y1, -1, 1); f(x1, y1, 1, 1); };

// ---------- daken ----------
// Hol gebogen dak: bovenaan steil, naar de rand toe vlak, met opwippende hoeken. De bocht = drie daken in elkaar.
// o: c = kleur van de pannen (of m = een ander materiaal, bv. riet), kind: 'hip' (vier vlakken), 'xie' (schilddak met een geveltje erboven),
// 'gable' (zadeldak, overstekend), 'hard' (zadeldak gelijk met de bakstenen gevel); along = nok langs x of y; oh = overstek;
// up = hoe hard de hoeken opwippen; lv = versiering (2 nok met drakenstaarten, 3 figuurtjes op de graten, 5 goud); side = gevelveld
const PROF = [0, 0.19, 0.5, 1];
function roof(s, x0, y0, x1, y1, z, h, o = {}) {
  const oh = o.oh ?? 0.1; const kind = o.kind || 'hip'; const m = o.m || { ...tile(o.c) }; const lv = o.lv ?? 2; const lx = x1 - x0; const ly = y1 - y0;
  const along = o.along || (lx >= ly ? 'x' : 'y'); const X = along === 'x'; const ge = kind === 'gable' ? oh * 0.7 : kind === 'hard' ? 0.012 : oh;
  const a0 = (X ? x0 : y0) - ge; const a1 = (X ? x1 : y1) + ge; const b0 = (X ? y0 : x0) - oh; const b1 = (X ? y1 : x1) + oh; // a = langs de nok, b = dwars
  const P = (a, b, q) => (X ? [a, b, q] : [b, a, q]); const W = (b1 - b0) / 2; const bc = (b0 + b1) / 2; const La = (a1 - a0) / 2; const ac = (a0 + a1) / 2; const Wh = Math.min(W, La);
  const box = (q0, r0, w0, q1, r1, w1, mm) => { const p = P(q0, r0, w0); const q = P(q1, r1, w1); return s.box(p[0], p[1], p[2], q[0], q[1], q[2], mm); };
  const dark = o.rm || plain(o.m ? '#6b5230' : K.tint(o.c || C.grey, -0.3)); const gm = lv >= 5 ? gold() : dark; const rr = o.rr ?? (Wh > 0.3 ? 0.016 : 0.011);
  const zt = z + h; const f = (t) => { const i = Math.min(2, Math.floor(t * 3)); return z + h * (PROF[i] + (PROF[i + 1] - PROF[i]) * (t * 3 - i)); };
  if (kind === 'hip' || kind === 'xie') {
    const w = kind === 'xie' ? W : Wh; const g = kind === 'xie' ? Math.min(W * 0.6, La * 0.45) : 0;
    for (let i = 0; i < (kind === 'xie' ? 2 : 3); i++) { const q = (i * w) / 3; const sl = (PROF[i + 1] - PROF[i]) * h / (w / 3); const p = P(a0 + q, b0 + q, 0); const r = P(a1 - q, b1 - q, 0); s.hip(p[0], p[1], r[0], r[1], z + PROF[i] * h, sl * Math.min(w - q, La - q), m, 0); }
    if (kind === 'xie') for (let i = 1; i < 3; i++) { const q = (i * W) / 3; const sl = (PROF[i + 1] - PROF[i]) * h / (W / 3); const p = P(a0 + g, b0 + q, 0); const r = P(a1 - g, b1 - q, 0); s.gable(p[0], p[1], r[0], r[1], z + PROF[i] * h, sl * (W - q), along, { ...m, side: o.side || plain(C.redD) }, 0); }
    const R = kind === 'xie' ? [[a0 + g, bc], [a1 - g, bc]] : La >= W ? [[a0 + W, bc], [a1 - W, bc]] : [[ac, b0 + La], [ac, b1 - La]];
    // hoeken die opwippen, met een graat tot in de punt
    const e = Math.min(0.17, Wh * 0.6) * (o.up ?? 1); const lift = e * 0.5; const out = e * 0.14;
    for (const [a, b, sa, sb] of [[a0, b0, -1, -1], [a1, b0, 1, -1], [a0, b1, -1, 1], [a1, b1, 1, 1]]) {
      const tip = P(a + sa * out, b + sb * out, z + lift);
      if (e > 0.02) { const zi = f(Math.min(0.99, (e * 0.85) / w)) + 0.012; hull(s, [tip, [tip[0], tip[1], tip[2] - 0.016], P(a - sa * e, b, z + 0.004), P(a, b - sb * e, z + 0.004), P(a - sa * e, b, z - 0.012), P(a, b - sb * e, z - 0.012), P(a - sa * e * 0.85, b - sb * e * 0.85, zi)], m); }
      if (lv >= 1) {
        const at = (t) => P(a - sa * t * w, b - sb * t * w, f(t) + 0.006); const ts = kind === 'xie' ? 0.62 : 0.999;
        const pts = [at(ts), at(0.33), at(Math.min(0.3, (e * 0.55) / w)), [tip[0], tip[1], tip[2] + 0.008]]; if (kind !== 'xie' && Wh > 0.2) pts.splice(1, 0, at(0.66));
        for (let i = 0; i + 1 < pts.length; i++) s.cap(pts[i], pts[i + 1], rr, dark);
        if (lv >= 5) s.ell(tip[0], tip[1], tip[2] + 0.014, rr * 1.3, rr * 1.3, rr * 1.5, gold());
        if (lv >= 3 && Wh > 0.26) for (const t of [0.15, 0.22, 0.29]) { const q = at(t); s.ell(q[0], q[1], q[2] + rr + 0.008, 0.011, 0.011, 0.018, gm); }
      }
    }
    if (lv >= 1) ridge(s, P, R[0], R[1], zt, rr, dark, gm, lv, La >= W || kind === 'xie');
  } else {
    for (let i = 0; i < 3; i++) { const q = (i * W) / 3; const sl = (PROF[i + 1] - PROF[i]) * h / (W / 3); const p = P(a0, b0 + q, 0); const r = P(a1, b1 - q, 0); s.gable(p[0], p[1], r[0], r[1], z + PROF[i] * h, sl * (W - q), along, { ...m, side: o.side || (kind === 'hard' ? brick() : wood('#8a5a34')) }, 0); }
    // randen langs de gevel (pannen op de windveer) en de nok
    if (lv >= 1) for (const a of [a0 + 0.008, a1 - 0.008]) for (const sb of [-1, 1]) { const at = (t) => P(a, bc + sb * W * (1 - t), f(t) + 0.004); s.cap(at(0.02), at(0.33), rr * 0.8, dark); s.cap(at(0.33), at(0.66), rr * 0.8, dark); s.cap(at(0.66), at(0.99), rr * 0.8, dark); }
    if (lv >= 1) ridge(s, P, [a0, bc], [a1, bc], zt, rr, dark, gm, lv, true);
  }
  if (o.eave !== null) { const q = o.eave || C.red; box(a0 + 0.012, b0 + 0.012, z - 0.02, a1 - 0.012, b1 - 0.012, z + 0.003, plain(q)); } // dakrand
  return zt + 0.03;
}
// nok met aan beide uiteinden een omkrullende drakenstaart (chiwen)
function ridge(s, P, A, B, z, rr, m, gm, lv, al) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.03) return; const ua = (B[0] - A[0]) / L; const ub = (B[1] - A[1]) / L; const t = rr * 0.9;
  const p = P(Math.min(A[0], B[0]) - (al ? 0 : t), Math.min(A[1], B[1]) - (al ? t : 0), 0); const q = P(Math.max(A[0], B[0]) + (al ? 0 : t), Math.max(A[1], B[1]) + (al ? t : 0), 0); s.box(p[0], p[1], z - 0.02, q[0], q[1], z + rr * 1.6, m);
  if (lv >= 2) for (const [e, sg] of [[A, 1], [B, -1]]) { const k = rr / 0.016; const Q = (d, w) => P(e[0] + sg * ua * d * k, e[1] + sg * ub * d * k, z + w * k); s.rcone(Q(0.0, 0.0), Q(-0.004, 0.05), 0.02 * k, 0.021 * k, gm); s.rcone(Q(-0.004, 0.05), Q(0.022, 0.082), 0.019 * k, 0.007 * k, gm); }
}
// punt bovenop een paviljoen: een vergulde of stenen knop
function finial(s, x, y, z, k = 1, m = gold()) { s.cyl(x, y, 0.02 * k, z - 0.03 * k, z + 0.015 * k, m); s.ell(x, y, z + 0.045 * k, 0.03 * k, 0.03 * k, 0.034 * k, m); s.cone(x, y, 0.012 * k, z + 0.07 * k, z + 0.115 * k, m); }
// rond, hol kegeldak
function roundRoof(s, cx, cy, r, z, h, m, rim = C.red) {
  for (let i = 0; i < 3; i++) { const q = (r * i) / 3; const sl = (PROF[i + 1] - PROF[i]) * h / (r / 3); s.cone(cx, cy, r - q, z + PROF[i] * h, z + PROF[i] * h + sl * (r - q), { ...m, rd: 1 }); }
  if (rim) s.cyl(cx, cy, r - 0.012, z - 0.02, z + 0.004, plain(rim)); return z + h;
}
// achthoekig dakje (pagode): hol, met opwippende punten en belletjes
function octRoof(s, cx, cy, r, r1, z, h, m, o = {}) {
  const N = o.n || 8; const rot = o.rot ?? Math.PI / N; const c = 1 / Math.cos(Math.PI / N);
  prism(s, cx, cy, N, r, (r + r1) / 2, z, z + h * 0.36, m, rot); prism(s, cx, cy, N, (r + r1) / 2, r1, z + h * 0.36, z + h, m, rot); prism(s, cx, cy, N, r - 0.01, r - 0.01, z - 0.016, z, plain(o.rim || C.red), rot);
  for (let i = 0; i < N; i++) { const a = rot + ((i + 0.5) / N) * Math.PI * 2; const u = Math.cos(a); const v = Math.sin(a); const p = (q, w) => [cx + u * q * c, cy + v * q * c, w]; s.cap(p((r + r1) / 2, z + h * 0.37), p(r * 0.94, z + 0.012), o.rr || 0.009, o.rm || plain('#2c4a3a')); s.cap(p(r * 0.94, z + 0.012), p(r * 1.06, z + 0.05 * (o.up ?? 1)), o.rr || 0.009, o.rm || plain('#2c4a3a')); if (o.bell) s.ell(...p(r * 1.05, z + 0.012), 0.009, 0.009, 0.013, gold()); }
  return z + h;
}

// ---------- wanden ----------
// rode zuil op een stenen voet
function post(s, x, y, z0, z1, r = 0.02, c = C.red) { s.cyl(x, y, r * 1.45, z0, z0 + 0.018, K.mat.stone('#b9b4a8')); s.cyl(x, y, r, z0, z1, plain(c)); }
// beschilderde balk (blauw, groen en goud) met eventueel consoles eronder of erboven, rondom een blok
function beams(s, x0, y0, x1, y1, z0, z1, L, o = {}) {
  const e = o.e ?? 0.012; const g = L >= 5;
  if (o.dg !== false && L >= 3) { const zm = z0 + (z1 - z0) * 0.42; s.box(x0 - e, y0 - e, z0, x1 + e, y1 + e, zm, fr(g ? 'cloud' : 'fret', z0, zm, g ? 9 : 16, g ? '#23598c' : '#2a6b5a', g ? '#f0dca0' : '#e2c25a', '#c83a28')); s.box(x0 - e - 0.018, y0 - e - 0.018, zm, x1 + e + 0.018, y1 + e + 0.018, z1, fr('dougong', zm, z1, o.n || 11, C.redD, g ? '#e2b33c' : '#3f8f74', g ? '#2a5a9c' : '#e2c25a', { re: 0.9 })); }
  else s.box(x0 - e, y0 - e, z0, x1 + e, y1 + e, z1, L >= 4 ? fr('fret', z0, z1, 14, '#2a6b5a', '#e2c25a', '#c83a28') : plain(L <= 1 ? '#6b4a2c' : C.redD));
}
const WINS = ['+x', '-x', '+y', '-y'];
// papieren raam met traliewerk en een houten lijst
function win(s, f, c, a, z, w = 0.1, h = 0.11, o = {}) { const fc = o.c || C.red; pane(s, f, c, a - w / 2 - 0.012, a + w / 2 + 0.012, z - 0.014, z + h + 0.012, plain(K.tint(fc, -0.25)), 0.008); pane(s, f, c, a - w / 2, a + w / 2, z, z + h, paper(fc), 0.014); }
// rond venster
function roundWin(s, f, c, a, z, r = 0.05, o = {}) { const X = f[1] === 'x'; const sg = f[0] === '-' ? -1 : 1; const ax = X ? 'x' : 'y'; const q = (d) => (sg > 0 ? [c - 0.004, c + d] : [c - d, c + 0.004]); const [p0, p1] = q(0.012); s.hcyl(ax, a, z, r + 0.013, p0, p1, plain(o.rim || '#5c5a55')); const [r0, r1] = q(0.017); s.hcyl(ax, a, z, r, r0, r1, plain(o.c || '#2a2420')); if (!o.open) for (const d of [-0.4, 0, 0.4]) { const w = r * Math.sqrt(1 - d * d) * 0.96; const [g0, g1] = q(0.02); if (X) { s.box(g0, a + d * r - 0.004, z - w, g1, a + d * r + 0.004, z + w, plain(C.red)); s.box(g0, a - w, z + d * r - 0.004, g1, a + w, z + d * r + 0.004, plain(C.red)); } else { s.box(a + d * r - 0.004, g0, z - w, a + d * r + 0.004, g1, z + w, plain(C.red)); s.box(a - w, g0, z + d * r - 0.004, a + w, g1, z + d * r + 0.004, plain(C.red)); } } }
// dubbele rode deur met gouden noppen (L >= 4)
function door(s, f, c, a, z, w = 0.14, h = 0.22, L = 3, o = {}) {
  const fm = plain(o.frame || (L <= 1 ? '#5a3a22' : C.redD)); pane(s, f, c, a - w / 2 - 0.02, a + w / 2 + 0.02, z, z + h + 0.022, fm, 0.012); pane(s, f, c, a - w / 2, a + w / 2, z, z + h, plain(o.c || (L <= 1 ? '#7a5230' : C.red)), 0.018); pane(s, f, c, a - 0.003, a + 0.003, z, z + h, plain('#3a120c'), 0.02);
  if (L >= 4) for (const da of [-0.3, -0.16, 0.16, 0.3]) for (const dz of [0.25, 0.5, 0.75]) pane(s, f, c, a + da * w - 0.005, a + da * w + 0.005, z + dz * h - 0.005, z + dz * h + 0.005, gold(), 0.022);
  else if (L >= 2) for (const da of [-0.12, 0.12]) pane(s, f, c, a + da * w - 0.006, a + da * w + 0.006, z + h * 0.48, z + h * 0.53, gold(), 0.023);
}
// wand van deuren met traliewerk tussen zuilen (n vakken)
function screens(s, f, c, a0, a1, z0, z1, n, o = {}) { const w = (a1 - a0) / n; for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5) * w; const q = w / 2 - 0.012; const zm = z0 + (z1 - z0) * 0.34; pane(s, f, c, a - q, a + q, z0, zm, plain(o.c || C.redD), 0.01); pane(s, f, c, a - q, a - 0.003, zm, z1, paper(o.c || C.red), 0.012); pane(s, f, c, a + 0.003, a + q, zm, z1, paper(o.c || C.red), 0.012); } }
// terras van steen met een leuning van paaltjes en paneeltjes; gaps = [zijde, van, tot] zonder leuning (voor een trap)
function terrace(s, x0, y0, x1, y1, z0, z1, o = {}) {
  const m = o.m || marble(); const g = o.g; s.box(x0, y0, z0, x1, y1, z1 - 0.012, m); s.box(x0 - 0.014, y0 - 0.014, z1 - 0.02, x1 + 0.014, y1 + 0.014, z1, m); s.box(x0 - 0.014, y0 - 0.014, z0, x1 + 0.014, y1 + 0.014, z0 + 0.016, m);
  if (o.rail === false) return; const H = o.h || 0.07; const st = o.step || 0.13; const lm = plain(o.rc || '#f1eee6');
  const side = (f, c, a0, a1) => { const n = Math.max(1, Math.round((a1 - a0) / st)); const X = f[1] === 'x'; const gap = (o.gaps || []).filter((q) => q[0] === f);
    const seg = (p, q) => { if (q - p < 0.03) return; if (X) s.box(c - 0.006, p, z1, c + 0.006, q, z1 + H * 0.62, fr('balus', z1, z1 + H * 0.62, 15, '#d5d0c2', '#f4f1ea', '#f4f1ea')); else s.box(p, c - 0.006, z1, q, c + 0.006, z1 + H * 0.62, fr('balus', z1, z1 + H * 0.62, 15, '#d5d0c2', '#f4f1ea', '#f4f1ea')); };
    let from = a0; for (const [, p, q] of gap) { seg(from, p); from = q; } seg(from, a1);
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; if (gap.some(([, p, q]) => a > p + 0.01 && a < q - 0.01)) continue; const [x, y] = X ? [c, a] : [a, c]; s.box(x - 0.011, y - 0.011, z1, x + 0.011, y + 0.011, z1 + H, lm); s.ell(x, y, z1 + H + 0.008, 0.012, 0.012, 0.015, g ? gold() : lm); }
    for (const [, p, q] of gap) for (const a of [p, q]) { const [x, y] = X ? [c, a] : [a, c]; s.box(x - 0.012, y - 0.012, z1, x + 0.012, y + 0.012, z1 + H * 1.1, lm); s.ell(x, y, z1 + H * 1.1 + 0.008, 0.014, 0.014, 0.017, g ? gold() : lm); } };
  const i = 0.018; side('+y', y1 - i, x0 + i, x1 - i); side('+x', x1 - i, y0 + i, y1 - i); side('-y', y0 + i, x0 + i, x1 - i); side('-x', x0 + i, y0 + i, y1 - i);
}
// trap naar +y of +x: n treden over diepte d, van hoogte z af; drake = een schuine drakenplaat in het midden
function steps(s, f, c, a0, a1, z, d, n = 4, o = {}) {
  const m = o.m || marble(); const X = f[1] === 'x'; const sg = f[0] === '-' ? -1 : 1; const B = (p0, p1, q0, q1, z0, z1, mm) => { const lo = Math.min(p0, p1); const hi = Math.max(p0, p1); if (X) s.box(lo, q0, z0, hi, q1, z1, mm); else s.box(q0, lo, z0, q1, hi, z1, mm); };
  for (let i = 0; i < n; i++) B(c, c + sg * d * (1 - i / n), a0, a1, (z * i) / n, (z * (i + 1)) / n, m);
  const ramp = (p, q, up, mm) => { const pt = (a, b, w) => (X ? [a, b, w] : [b, a, w]); hull(s, [pt(c, p, 0), pt(c, q, 0), pt(c, p, z + up), pt(c, q, z + up), pt(c + sg * d * 1.04, p, 0), pt(c + sg * d * 1.04, q, 0), pt(c + sg * d * 1.04, p, up), pt(c + sg * d * 1.04, q, up)], mm); };
  if (o.cheek !== false) { ramp(a0 - 0.024, a0, 0.024, m); ramp(a1, a1 + 0.024, 0.024, m); } if (o.drake) ramp((a0 + a1) / 2 - o.drake, (a0 + a1) / 2 + o.drake, 0.012, { k: 'rune', c: rgb('#dcd7ca'), c2: rgb('#c9b98e') });
}
// Hal op zuilen: wand van pleister of baksteen, beschilderde balken, consoles en een gebogen dak. Geeft de top van het dak terug.
// o: porch = diepte van de galerij vooraan (+y), n = vakken, wall = materiaal, kind/rh/oh/c/lv van het dak, scr = deuren met traliewerk
function hall(s, x0, y0, x1, y1, z0, z1, L, o = {}) {
  const p = o.porch || 0; const wm = o.wall || plaster(C.white, z0); const yw = y1 - p; const bh = o.bh ?? (L >= 3 ? 0.075 : 0.035); const n = o.n || 3; const r = o.r || 0.018; const zb = z1 - bh;
  s.box(x0 + 0.012, y0 + 0.012, z0, x1 - 0.012, yw, z1, wm);
  if (o.dado) s.box(x0 + 0.004, y0 + 0.004, z0, x1 - 0.004, yw + 0.008, z0 + o.dado, brick(o.dadoC));
  if (o.posts !== false) { for (let i = 0; i <= n; i++) { const x = x0 + 0.01 + ((x1 - x0 - 0.02) * i) / n; post(s, x, y1 - 0.01, z0, z1, r); s.cyl(x, y0 + 0.012, r * 0.9, z0, z1, plain(C.red)); if (p) s.cyl(x, yw + 0.004, r * 0.9, z0, z1, plain(C.red)); } const ny = Math.max(1, Math.round((y1 - y0) / ((x1 - x0) / n))); for (let i = 1; i < ny; i++) for (const x of [x0 + 0.012, x1 - 0.012]) s.cyl(x, y0 + ((y1 - y0) * i) / ny, r * 0.9, z0, z1, plain(C.red)); }
  if (o.scr !== false) { const w = (x1 - x0 - 0.02) / n; for (let i = 0; i < n; i++) { const a0 = x0 + 0.01 + i * w + r; if (o.solid && !o.solid.includes(i)) win(s, '+y', yw, a0 + w / 2 - r, z0 + (z1 - z0) * 0.36, w * 0.5, (z1 - z0) * 0.34); else screens(s, '+y', yw, a0, a0 + w - 2 * r, z0, zb - 0.01, w > 0.2 ? 2 : 1); } }
  if (o.wins !== false) { const zz = z0 + (z1 - z0) * 0.36; const hh = (z1 - z0) * 0.32; const ny = Math.max(1, Math.round((yw - y0) / 0.24)); for (let i = 0; i < ny; i++) { const a = y0 + ((yw - y0) * (i + 0.5)) / ny; win(s, '+x', x1 - 0.012, a, zz, 0.11, hh); win(s, '-x', x0 + 0.012, a, zz, 0.11, hh); } for (let i = 0; i < n; i++) win(s, '-y', y0 + 0.012, x0 + ((x1 - x0) * (i + 0.5)) / n, zz, 0.11, hh); }
  beams(s, x0, y0, x1, y1, zb, z1, L, { n: o.dn });
  return roof(s, x0, y0, x1, y1, z1 + 0.018, o.rh || 0.3, { kind: o.kind || 'xie', c: o.c, m: o.m, oh: o.oh ?? 0.1, lv: o.lv ?? L, along: o.along, up: o.up, side: o.side, eave: o.eave });
}

// ---------- spullen ----------
// rode lampion aan een haak (z = onderkant van de haak)
function lampion(s, x, y, z, r = 0.03, c = '#d8301c') { s.cyl(x, y, 0.004, z - 0.02, z + 0.02, plain('#3a2a1e')); s.ell(x, y, z - 0.02 - r, r, r, r * 0.92, { k: 'plain', c: rgb(c), shiny: false }); s.cyl(x, y, r * 0.5, z - 0.024, z - 0.012, gold()); s.cyl(x, y, r * 0.5, z - 0.028 - r * 2, z - 0.018 - r * 2, gold()); s.cap([x, y, z - 0.03 - r * 2], [x, y, z - 0.06 - r * 2], 0.006, plain('#c8a03a')); }
// lampion op een paal
function lantern(s, x, y, h = 0.34, k = 1) { s.cyl(x, y, 0.011, 0, h, plain(C.redD)); s.cap([x, y, h - 0.01], [x + 0.055, y + 0.02, h + 0.012], 0.007, plain(C.redD)); lampion(s, x + 0.055, y + 0.02, h, 0.03 * k); }
// stenen leeuw op een voetstuk (kijkt naar +y of +x)
function lion(s, x, y, k = 1, g = false, f = 'y') {
  const m = g ? K.mat.gold() : K.mat.stone('#cfc9bb'); const D = f === 'y' ? [0, 1] : [1, 0]; const Q = (a, z, b = 0) => [x + D[0] * a * k + D[1] * b * k, y + D[1] * a * k + D[0] * b * k, z * k];
  s.box(x - 0.05 * k, y - 0.05 * k, 0, x + 0.05 * k, y + 0.05 * k, 0.07 * k, marble()); s.rcone(Q(-0.022, 0.1), Q(0.012, 0.15), 0.034 * k, 0.026 * k, m); s.ell(...Q(0.02, 0.185), 0.034 * k, 0.034 * k, 0.034 * k, m); s.ell(...Q(0.045, 0.176), 0.017 * k, 0.017 * k, 0.015 * k, m);
  for (const b of [-0.02, 0.02]) s.cap(Q(0.026, 0.14, b), Q(0.036, 0.078, b), 0.011 * k, m); s.rcone(Q(-0.042, 0.1), Q(-0.05, 0.16), 0.012 * k, 0.016 * k, m);
}
// bamboebosje
function bambooGrove(s, x, y, n = 5, h = 0.6, R = 0.07) { for (let i = 0; i < n; i++) { const a = i * 2.4 + x * 7; const r = R * Math.sqrt((i + 0.4) / n); const px = x + Math.cos(a) * r; const py = y + Math.sin(a) * r; const H = h * (0.75 + 0.28 * ((i * 37) % 10) / 10); const lx = Math.cos(a) * 0.05; const ly = Math.sin(a) * 0.05; s.cap([px, py, 0], [px + lx, py + ly, H], 0.0085, bamboo('#8c9c48')); for (const t of [0.52, 0.76, 1]) { const q = i * 1.7 + t * 9; tuft(s, px + lx * t + Math.cos(q) * 0.022, py + ly * t + Math.sin(q) * 0.022, H * t, 0.044, i % 2 ? ['#3f5f24', '#6d9038', '#a9bf5e'] : ['#4a6a28', '#7f9f42', '#bccb6c'], i + t * 5, 5, 0.6); } } }
const pine = (s, x, y, k = 0.8) => plant.pine(s, x, y, k * 0.1);
const plum = (s, x, y, k = 0.6) => plant.cherry(s, x, y, k * 0.2);
function urn(s, x, y, k = 1, c = '#7a5a3a') { s.ell(x, y, 0.045 * k, 0.036 * k, 0.036 * k, 0.045 * k, plain(c), 0); s.cyl(x, y, 0.024 * k, 0.075 * k, 0.092 * k, plain(K.tint(c, -0.2))); }
function porcelain(s, x, y, k = 1, z = 0) { s.ell(x, y, z + 0.05 * k, 0.034 * k, 0.034 * k, 0.045 * k, plain('#eef1f2')); s.cyl(x, y, 0.035 * k, z + 0.045 * k, z + 0.056 * k, plain('#2f62ad')); s.cyl(x, y, 0.015 * k, z + 0.09 * k, z + 0.11 * k, plain('#eef1f2')); }
// vaandel aan een hoge paal: een lange smalle doek (rood met goud)
function banner(s, x, y, h = 0.7, c = C.red, f = 'y') { s.cyl(x, y, 0.011, 0, h, wood('#5a3a22')); s.ell(x, y, h + 0.014, 0.016, 0.016, 0.022, gold()); const a = 0.1; if (f === 'y') { s.box(x, y - 0.005, h - 0.045, x + a + 0.02, y + 0.005, h - 0.033, wood('#5a3a22')); K.bannerPlate(s, 'y', y - 0.004, x + 0.014, x + a + 0.014, h - 0.4, h - 0.045, 0.008, K.mat.banner(c), 0.14); } else { s.box(x - 0.005, y, h - 0.045, x + 0.005, y + a + 0.02, h - 0.033, wood('#5a3a22')); K.bannerPlate(s, 'x', x - 0.004, y + 0.014, y + a + 0.014, h - 0.4, h - 0.045, 0.008, K.mat.banner(c), 0.14); } }
// papieren parasol
function parasol(s, x, y, h, r, c, c2) { s.cyl(x, y, 0.009, 0, h, bamboo()); s.cone(x, y, r, h - r * 0.42, h + 0.012, { k: 'cloth', c: rgb(c), c2: rgb(c2), zs: true, sw: r * 0.13 }); s.ell(x, y, h + 0.016, 0.012, 0.012, 0.014, gold()); }
// muurtje met een pannenrand
function wallCap(s, ax, ay, bx, by, h = 0.2, o = {}) {
  const t = o.t || 0.022; const x0 = Math.min(ax, bx) - t; const x1 = Math.max(ax, bx) + t; const y0 = Math.min(ay, by) - t; const y1 = Math.max(ay, by) + t; const X = x1 - x0 > y1 - y0;
  s.box(x0, y0, 0, x1, y1, h, o.m || plaster(C.white)); if (o.foot !== false) s.box(x0 - 0.004, y0 - 0.004, 0, x1 + 0.004, y1 + 0.004, h * 0.26, brick()); s.gable(x0, y0, x1, y1, h, o.rh || 0.035, X ? 'x' : 'y', tile(o.c || C.grey), 0.02);
}
// maanpoort in een muur (rond gat): muur met een cirkel erin, de tuin erachter
function moonGate(s, f, c, a, z, r, o = {}) { const X = f[1] === 'x'; const t = 0.034; const q = X ? 'x' : 'y'; s.hcyl(q, a, z, r + 0.022, c - t, c + t, marble()); s.hcyl(q, a, z, r, c - t - 0.004, c + t + 0.004, plain(o.c || '#3a4a30')); }

// ---------- huis (1x1) ----------
// drie soorten: 0 hofhuis van grijze baksteen met een rode poort (siheyuan, noorden), 1 wit huis met zwarte pannen en getrapte
// paardenhoofd-gevels (Huizhou, zuiden), 2 rond: een lemen hut die een ringvormige burcht wordt (tulou, Fujian).
function horseHead(s, x, y0, y1, z0, z1, n, o = {}) { // getrapte gevel langs y op x: n treden naar het midden toe
  const t = 0.02; const L = y1 - y0; const dz = (z1 - z0) / n; const wm = plaster('#f3efe6', 0);
  for (let i = 0; i < n; i++) { const q = (L * i) / (2 * n) * 0.92; const zt = z0 + dz * (i + 1); s.box(x - t, y0 + q, i ? z0 + dz * i - 0.01 : 0, x + t, y1 - q, zt, wm); s.gable(x - t, y0 + q - 0.012, x + t, y1 - q + 0.012, zt, 0.024, 'y', tile('#474a4c'), 0.014);
    for (const [e, sg] of [[y0 + q - 0.018, -1], [y1 - q + 0.018, 1]]) s.rcone([x, e, zt + 0.018], [x, e + sg * 0.02, zt + 0.045], 0.011, 0.005, o.g ? gold() : plain('#3b3e40')); }
}
function house(s, st, L, variant = 0) {
  const v = ((variant % 3) + 3) % 3; const g = L >= 5; const A = {};
  if (v === 0) {
    s.box(-0.47, -0.47, 0, 0.47, 0.47, 0.012, L >= 3 ? { k: 'stone', c: rgb('#a5a095'), row: 0.07, bw: 0.09 } : dirt());
    if (L <= 2) { // één huisje: leem en riet, daarna grijze baksteen en pannen
      const bm = L === 1 ? earth() : brick(); const h = L === 1 ? 0.27 : 0.33; const x0 = -0.38; const x1 = 0.38; const y0 = -0.38; const y1 = 0.06;
      s.box(x0 - 0.02, y0 - 0.02, 0, x1 + 0.02, y1 + 0.02, 0.04, K.mat.stone('#9a958a')); s.box(x0, y0, 0.04, x1, y1, h, bm); if (L === 2) s.box(x0 + 0.12, y1 - 0.01, 0.04, x1 - 0.12, y1 + 0.004, h, plaster(C.white, 0.04));
      const zt = L === 1 ? roof(s, x0, y0, x1, y1, h, 0.29, { kind: 'gable', m: K.mat.thatch(), side: earth(), lv: 1, oh: 0.08, eave: '#6b4a2c', rr: 0.02, rm: K.mat.thatch() }) : roof(s, x0, y0, x1, y1, h, 0.27, { kind: 'hard', lv: 2, oh: 0.075, side: brick() });
      door(s, '+y', y1 + (L === 2 ? 0.004 : 0), 0, 0.04, 0.13, 0.19, L); for (const a of [-0.2, 0.2]) win(s, '+y', y1 + (L === 2 ? 0.004 : 0), a, 0.13, 0.1, 0.09, { c: L === 1 ? '#6b4a2c' : C.red }); win(s, '+x', x1, -0.16, 0.13, 0.1, 0.09, { c: '#6b4a2c' }); win(s, '-x', x0, -0.16, 0.13, 0.1, 0.09, { c: '#6b4a2c' }); win(s, '-y', y0, 0, 0.13, 0.1, 0.09, { c: '#6b4a2c' });
      if (L === 1) { K.fenceLine(s, -0.44, 0.44, 0.2, 0.44, 0.12, '#8a6a3c'); urn(s, 0.3, 0.2); urn(s, 0.38, 0.27, 0.8, '#8c6a42'); K.sacks(s, -0.34, 0.2); } else { wallCap(s, -0.44, 0.44, -0.02, 0.44, 0.13); wallCap(s, 0.2, 0.44, 0.44, 0.44, 0.13); wallCap(s, 0.44, 0.14, 0.44, 0.44, 0.13); wallCap(s, -0.44, 0.14, -0.44, 0.44, 0.13); plum(s, -0.28, 0.27, 0.42); urn(s, 0.32, 0.18); }
      A.smoke = [-0.24, -0.16, zt - 0.02]; return A;
    }
    // hofhuis: hoofdhuis achteraan, vleugels opzij, muur met een poort vooraan
    const two = g; const h = two ? 0.6 : 0.36; const y1 = -0.1;
    s.box(-0.46, -0.46, 0, 0.46, y1 + 0.03, 0.045, marble('#b9b4a8'));
    if (two) { s.box(-0.43, -0.43, 0.045, 0.43, y1, 0.32, brick()); s.hip(-0.43, -0.43, 0.43, y1, 0.31, 0.05, tile(C.grey), 0.05); s.box(-0.36, -0.4, 0.32, 0.36, y1 - 0.02, h, plaster(C.white, 0.2)); for (const x of [-0.36, -0.12, 0.12, 0.36]) s.cyl(x, y1 - 0.02, 0.014, 0.33, h, plain(C.red)); screens(s, '+y', y1 - 0.02, -0.34, 0.34, 0.37, h - 0.07, 3); beams(s, -0.36, -0.4, 0.36, y1 - 0.02, h - 0.06, h, 5); for (const a of [-0.25]) { win(s, '+x', 0.36, a, 0.4, 0.12, 0.1); win(s, '-x', -0.36, a, 0.4, 0.12, 0.1); } win(s, '-y', -0.4, 0, 0.4, 0.14, 0.1); }
    else s.box(-0.43, -0.43, 0.045, 0.43, y1, h, brick());
    const hz = two ? 0.32 : h; s.box(-0.2, y1 - 0.01, 0.045, 0.24, y1 + 0.006, hz - 0.03, plaster(C.white, 0.045)); door(s, '+y', y1 + 0.006, 0.02, 0.045, 0.12, 0.2, L); win(s, '+y', y1 + 0.006, 0.17, 0.12, 0.08, 0.1); win(s, '+x', 0.43, -0.26, 0.14, 0.11, 0.1); win(s, '-x', -0.43, -0.26, 0.14, 0.11, 0.1); for (const a of [-0.2, 0.2]) win(s, '-y', -0.43, a, 0.14, 0.11, 0.1);
    const zt = roof(s, two ? -0.36 : -0.43, two ? -0.4 : -0.43, two ? 0.36 : 0.43, two ? y1 - 0.02 : y1, h + (two ? 0.015 : 0), two ? 0.24 : 0.25, { kind: two ? 'xie' : 'hard', lv: g ? 5 : 2, oh: 0.07, side: two ? plain(C.redD) : brick(), up: 0.9 });
    const wing = (x0, x1) => { s.box(x0, y1 + 0.02, 0, x1, 0.4, 0.26, brick()); const inn = x0 < 0; const c = inn ? x1 : x0; pane(s, inn ? '+x' : '-x', c, 0.0, 0.34, 0.03, 0.235, plaster(C.white, 0.03), 0.006); win(s, inn ? '+x' : '-x', c + (inn ? 0.006 : -0.006), 0.24, 0.1, 0.1, 0.09); door(s, inn ? '+x' : '-x', c + (inn ? 0.006 : -0.006), 0.08, 0.03, 0.09, 0.17, 3); win(s, inn ? '-x' : '+x', inn ? x0 : x1, 0.16, 0.11, 0.09, 0.09, { c: '#5c5a55' }); win(s, '+y', 0.4, (x0 + x1) / 2, 0.11, 0.08, 0.08, { c: '#5c5a55' }); roof(s, x0, y1 + 0.02, x1, 0.4, 0.26, 0.17, { kind: 'hard', along: 'y', lv: 2, oh: 0.045, side: brick(), rr: 0.011 }); };
    wing(-0.45, -0.21); if (L >= 4) wing(0.27, 0.46);
    // voormuur met de poort
    const xr = L >= 4 ? 0.27 : 0.45; wallCap(s, -0.2, 0.42, -0.08, 0.42, 0.18); wallCap(s, 0.14, 0.42, xr, 0.42, 0.18); if (L < 4) wallCap(s, 0.45, -0.06, 0.45, 0.42, 0.18);
    for (const x of [-0.08, 0.14]) s.box(x - 0.022, 0.38, 0, x + 0.022, 0.46, 0.27, brick()); s.box(-0.08, 0.4, 0.2, 0.14, 0.44, 0.27, plain(C.redD)); if (L >= 4) s.box(-0.06, 0.438, 0.215, 0.12, 0.446, 0.255, fr('fret', 0.215, 0.255, 18, '#2a6b5a', '#e2c25a', '#c83a28')); door(s, '+y', 0.42, 0.03, 0.0, 0.13, 0.19, L); door(s, '-y', 0.41, 0.03, 0.0, 0.13, 0.19, 3);
    roof(s, -0.09, 0.38, 0.15, 0.46, 0.27, 0.11, { kind: 'hard', lv: 2, oh: 0.045, c: L >= 4 ? C.grey : undefined, side: brick(), rr: 0.011 });
    if (L === 3) { plum(s, 0.28, 0.2, 0.46); porcelain(s, 0.36, 0.06, 0.8); } else plum(s, 0.05, 0.16, 0.42);
    if (L >= 4) for (const x of [-0.085, 0.145]) lampion(s, x, 0.485, 0.25, 0.024); if (g) { lion(s, -0.12, 0.475, 0.55); lion(s, 0.18, 0.475, 0.55); }
    A.smoke = [-0.33, 0.2, 0.45]; if (g) A.glow = [0.0, -0.25, zt + 0.02];
  } else if (v === 1) {
    s.box(-0.46, -0.46, 0, 0.46, 0.46, 0.012, L >= 3 ? { k: 'stone', c: rgb('#a5a095'), row: 0.07, bw: 0.09 } : dirt());
    const x0 = -0.3; const x1 = 0.34; const y0 = -0.38; const y1 = 0.14; const h = [0, 0.3, 0.36, 0.52, 0.56, 0.6][L]; const wm = L === 1 ? { k: 'wood', c: rgb('#b3a05a'), bw: 0.021 } : plaster('#f3efe6', 0);
    s.box(x0 - 0.012, y0 - 0.012, 0, x1 + 0.012, y1 + 0.012, 0.05, K.mat.stone('#8d8a83')); s.box(x0, y0, 0.05, x1, y1, h, wm);
    const zt = L === 1 ? roof(s, x0, y0, x1, y1, h, 0.26, { kind: 'gable', m: K.mat.thatch(), side: { k: 'wood', c: rgb('#b3a05a'), bw: 0.021 }, lv: 1, oh: 0.08, eave: '#6b4a2c', rr: 0.02, rm: K.mat.thatch() }) : roof(s, x0, y0, x1, y1, h, 0.2, { kind: 'hard', c: C.grey, oh: 0.05, lv: L === 2 ? 2 : 1, side: plaster('#f3efe6', 0) });
    if (L >= 3) for (const x of [x0 - 0.01, x1 + 0.01]) horseHead(s, x, y0 - 0.05, y1 + 0.05, h - 0.02, h + 0.27, L >= 4 ? 4 : 3, { g });
    // voorgevel: deur met een gebeeldhouwd afdakje (menlou), kleine vensters hoog in de muur
    door(s, '+y', y1, 0.02, 0.05, 0.12, 0.2, L, { frame: L >= 2 ? '#6d6a64' : undefined });
    if (L >= 2) { const zz = 0.285; s.box(-0.09, y1, zz, 0.13, y1 + 0.02, zz + 0.05, L >= 3 ? fr('fret', zz, zz + 0.05, 16, '#a19c91', '#6d6a64', g ? '#e2b33c' : '#6d6a64', { g: g ? 1 : 0 }) : brick()); s.hip(-0.1, y1 - 0.02, 0.14, y1 + 0.03, zz + 0.05, 0.05, tile('#474a4c'), 0.03); for (const [x, sg] of [[-0.13, -1], [0.17, 1]]) s.cap([x, y1 + 0.05, zz + 0.056], [x + sg * 0.02, y1 + 0.06, zz + 0.085], 0.007, plain('#3b3e40')); }
    const wc = L === 1 ? '#6b4a2c' : '#4c4a46'; for (const a of [-0.19, 0.24]) { win(s, '+y', y1, a, 0.13, 0.08, 0.09, { c: wc }); if (L >= 3) win(s, '+y', y1, a, 0.37, 0.08, 0.08, { c: wc }); } if (L >= 3) win(s, '+y', y1, 0.02, 0.38, 0.14, 0.09, { c: C.redD });
    for (const z of L >= 3 ? [0.14, 0.37] : [0.13]) for (const a of [-0.26, 0.0]) { win(s, '+x', x1 + (L >= 3 ? 0.03 : 0), a, z, 0.07, 0.08, { c: wc }); win(s, '-x', x0 - (L >= 3 ? 0.03 : 0), a, z, 0.07, 0.08, { c: wc }); win(s, '-y', y0, a + 0.15, z, 0.07, 0.08, { c: wc }); }
    if (L >= 4) { // zijhuis met een eigen trapgevel, en een tuinmuur met een maanpoort
      s.box(-0.46, 0.18, 0, -0.16, 0.44, 0.27, plaster('#f3efe6', 0)); roof(s, -0.46, 0.18, -0.16, 0.44, 0.27, 0.14, { kind: 'hard', along: 'x', oh: 0.035, lv: 1, side: plaster('#f3efe6', 0), rr: 0.01 }); for (const x of [-0.455, -0.155]) horseHead(s, x, 0.15, 0.47, 0.255, 0.42, 2, { g }); win(s, '+y', 0.44, -0.31, 0.1, 0.1, 0.09, { c: C.redD }); win(s, '-x', -0.476, 0.31, 0.1, 0.09, 0.09, { c: wc });
      wallCap(s, 0.02, 0.44, 0.45, 0.44, 0.2, { m: plaster('#f3efe6', 0), c: '#474a4c' }); wallCap(s, 0.45, 0.2, 0.45, 0.44, 0.2, { m: plaster('#f3efe6', 0), c: '#474a4c' }); moonGate(s, '+y', 0.44, 0.22, 0.1, 0.078); bambooGrove(s, 0.38, 0.32, 5, 0.42, 0.05);
    } else if (L >= 2) { bambooGrove(s, -0.4, 0.3, L >= 3 ? 7 : 4, 0.5, 0.06); porcelain(s, 0.24, 0.24, 0.8); porcelain(s, 0.32, 0.28, 0.6); if (L === 3) wallCap(s, -0.45, 0.44, 0.0, 0.44, 0.13, { m: plaster('#f3efe6', 0), c: '#474a4c' }); } else { urn(s, 0.26, 0.24); K.logPile(s, -0.26, 0.32, 3); }
    if (L >= 3) for (const x of [-0.11, 0.15]) lampion(s, x, y1 + 0.05, 0.3, 0.022); A.smoke = [0.16, -0.12, zt]; if (g) { s.cyl(-0.02, 0.32, 0.045, 0, 0.03, K.mat.stone('#a5a095')); s.cyl(-0.02, 0.32, 0.036, 0.025, 0.032, { k: 'water' }); }
  } else {
    s.cyl(0, 0, 0.475, 0, 0.012, dirt());
    if (L <= 2) { // ronde hut van leem met een kegeldak van riet of pannen
      const r = L === 1 ? 0.3 : 0.33; const h = L === 1 ? 0.24 : 0.3; if (L === 2) s.cyl(0, -0.04, r + 0.02, 0, 0.07, { ...K.mat.stone('#97928a'), rd: 1 }); s.cyl(0, -0.04, r, 0, h, { ...earth(), rd: 1 }); const top = L === 1 ? roundRoof(s, 0, -0.04, r + 0.1, h - 0.01, 0.34, K.mat.thatch(), '#6b4a2c') : roundRoof(s, 0, -0.04, r + 0.1, h - 0.005, 0.3, tile(C.grey), C.redD); if (L === 2) finial(s, 0, -0.04, top, 0.8, plain('#4c4e4a')); else s.ell(0, -0.04, top - 0.01, 0.04, 0.04, 0.05, K.mat.thatch());
      s.box(-0.085, r - 0.1, 0, 0.085, r - 0.03, 0.22, wood(L === 1 ? '#6b4a2c' : C.redD)); door(s, '+y', r - 0.03, 0, 0, 0.11, 0.18, L); for (const f of ['+x', '-x', '-y']) { const c = f === '-y' ? -0.04 - r + 0.006 : f === '+x' ? r - 0.006 : -r + 0.006; win(s, f, c, f === '-y' ? 0 : -0.04, 0.11, 0.08, 0.08, { c: L === 1 ? '#6b4a2c' : C.red }); }
      if (L === 1) { urn(s, 0.32, 0.26); K.sacks(s, -0.36, 0.26); } else { porcelain(s, 0.3, 0.3); bambooGrove(s, -0.36, 0.28, 4, 0.42, 0.05); } A.smoke = [0, -0.04, top + 0.04]; return A;
    }
    // tulou: een ring van aangestampte leem met een pannendak, binnen houten galerijen en een schrijn
    const N = 16; const R = 0.45; const Ri = 0.27; const H = [0, 0, 0, 0.32, 0.42, 0.46][L]; const tm = tile(C.grey);
    s.cyl(0, 0, R + 0.012, 0, 0.055, { ...K.mat.stone('#8f8b82'), rd: 1 }); s.cyl(0, 0, Ri + 0.02, 0.05, 0.06, { k: 'stone', c: rgb('#a5a095'), row: 0.07, bw: 0.09 });
    const ring = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
    for (let i = 0; i < N; i++) {
      const a0 = ((i - 0.5) / N) * Math.PI * 2 + Math.PI / 2; const a1 = a0 + (Math.PI * 2) / N; const am = (a0 + a1) / 2; const front = i === 0;
      hull(s, [ring(a0, R, 0.05), ring(a1, R, 0.05), ring(a0, R - 0.012, H), ring(a1, R - 0.012, H), ring(a0, Ri + 0.04, 0.05), ring(a1, Ri + 0.04, 0.05), ring(a0, Ri + 0.04, H), ring(a1, Ri + 0.04, H)], earth(i % 2 ? '#c09768' : '#b98f60'));
      hull(s, [ring(a0, R + 0.055, H - 0.015), ring(a1, R + 0.055, H - 0.015), ring(a0, 0.36, H + 0.1), ring(a1, 0.36, H + 0.1), ring(a0, 0.36, H - 0.02), ring(a1, 0.36, H - 0.02)], tm); hull(s, [ring(a0, Ri - 0.04, H - 0.005), ring(a1, Ri - 0.04, H - 0.005), ring(a0, 0.36, H + 0.1), ring(a1, 0.36, H + 0.1), ring(a0, 0.36, H - 0.02), ring(a1, 0.36, H - 0.02)], tm); s.cap(ring(a0, 0.36, H + 0.102), ring(a1, 0.36, H + 0.102), 0.011, plain('#474a45'));
      for (const z of L >= 4 ? [0.2, 0.31] : [0.19]) hull(s, [ring(a0, Ri - 0.005, z), ring(a1, Ri - 0.005, z), ring(a0, Ri + 0.05, z), ring(a1, Ri + 0.05, z), ring(a0, Ri - 0.005, z + 0.028), ring(a1, Ri - 0.005, z + 0.028), ring(a0, Ri + 0.05, z + 0.028), ring(a1, Ri + 0.05, z + 0.028)], wood('#8a4a2a')); s.cap(ring(a0, Ri, 0.05), ring(a0, Ri, H), 0.01, plain(C.red));
      if (!front && (Math.cos(am) > 0.2 || Math.sin(am) > 0.2)) for (const z of L >= 4 ? [0.27, 0.35] : [0.23]) { const [x, y] = ring(am, R - 0.004, 0); s.box(x - 0.018, y - 0.018, z, x + 0.018, y + 0.018, z + 0.045, plain('#3a2a20')); }
    }
    s.box(-0.09, 0.41, 0, 0.09, 0.468, 0.27, marble('#b9b4a8')); door(s, '+y', 0.468, 0, 0, 0.12, 0.2, L); s.box(-0.07, 0.468, 0.225, 0.07, 0.476, 0.26, plain('#c8a03a')); if (L >= 4) s.hip(-0.1, 0.43, 0.1, 0.475, 0.27, 0.05, tile(C.grey), 0.025);
    // schrijn in het midden
    if (L >= 4) { s.box(-0.11, -0.11, 0.05, 0.11, 0.11, 0.08, marble()); quad(-0.085, -0.085, 0.085, 0.085, (x, y) => s.cyl(x, y, 0.012, 0.08, 0.25, plain(C.red))); s.box(-0.07, -0.07, 0.08, 0.07, 0.05, 0.24, plaster()); roof(s, -0.09, -0.09, 0.09, 0.09, 0.25, 0.15, { kind: 'hip', c: g ? C.green : C.grey, oh: 0.05, lv: g ? 5 : 1, rr: 0.009 }); finial(s, 0, 0, 0.41, 0.7, g ? gold() : plain('#4c4e4a')); } else { s.cyl(0, 0.02, 0.05, 0.05, 0.1, K.mat.stone('#a5a095')); s.cyl(0, 0.02, 0.036, 0.095, 0.103, plain('#2c4a5a')); }
    if (L >= 4) for (const x of [-0.12, 0.12]) lampion(s, x, 0.5, 0.25, 0.024); else for (const x of [-0.11]) lampion(s, x, 0.49, 0.24, 0.02); if (g) { lion(s, -0.17, 0.46, 0.5); lion(s, 0.17, 0.46, 0.5); A.glow = [0, 0, 0.48]; } A.smoke = [-0.25, -0.25, H + 0.12];
  }
  return A;
}


// ---------- groter spul ----------
const dark = () => plain('#2a211b');
function drum(s, x, y, z, r, w, ax = 'x', g = false) { const c = ax === 'x' ? y : x; const a = ax === 'x' ? x : y; s.hcyl(ax, c, z, r, a - w / 2, a + w / 2, plain('#b52a1c')); for (const q of [a - w / 2, a + w / 2 - 0.018]) s.hcyl(ax, c, z, r + 0.008, q, q + 0.018, g ? gold() : plain('#d9a83a')); s.hcyl(ax, c, z, r * 0.9, a - w / 2 - 0.004, a + w / 2 + 0.004, plain('#efe3c6')); }
// open zuilenhal: enkel zuilen, balken en een dak (voor stallen, galerijen en werkplaatsen); back = kanten met een dichte wand
function shed(s, x0, y0, x1, y1, z0, z1, L, o = {}) {
  const X = x1 - x0 >= y1 - y0; const n = o.n || 3; const wm = o.wall || (L <= 1 ? earth() : L <= 2 ? wood('#8a5a34') : brick()); const pc = L <= 1 ? '#6b4a2c' : C.red; const t = 0.026;
  for (const f of o.back || ['-y']) { const b = f === '-y' ? [x0, y0, x1, y0 + t] : f === '+y' ? [x0, y1 - t, x1, y1] : f === '-x' ? [x0, y0, x0 + t, y1] : [x1 - t, y0, x1, y1]; s.box(b[0], b[1], z0, b[2], b[3], z1, wm); }
  for (let i = 0; i <= n; i++) for (const e of [0, 1]) { const a = (X ? x0 : y0) + 0.012 + ((X ? x1 - x0 : y1 - y0) - 0.024) * (i / n); const [x, y] = X ? [a, e ? y1 - 0.012 : y0 + 0.012] : [e ? x1 - 0.012 : x0 + 0.012, a]; post(s, x, y, z0, z1, 0.017, pc); }
  const bh = L >= 3 ? 0.07 : 0.03; if (L >= 3) beams(s, x0, y0, x1, y1, z1 - bh, z1, L, { dg: L >= 4 ? undefined : false }); else s.box(x0 - 0.004, y0 - 0.004, z1 - bh, x1 + 0.004, y1 + 0.004, z1, wood(L <= 1 ? '#6b4a2c' : C.redD));
  const th = L <= 1; return roof(s, x0, y0, x1, y1, z1 + (L >= 3 ? 0.016 : 0), o.rh || 0.26, { kind: o.kind || (th ? 'gable' : 'gable'), m: th ? K.mat.thatch() : undefined, c: o.c ?? (L >= 4 ? C.green : C.grey), oh: o.oh ?? 0.1, lv: th ? 1 : L, rm: th ? K.mat.thatch() : undefined, rr: th ? 0.022 : undefined, eave: th ? '#6b4a2c' : undefined, side: o.side || (th ? wood('#8a6a42') : plain(C.redD)), along: o.along });
}
const col = (L, big = false) => (L >= 5 && big ? C.yellow : L >= 4 ? C.green : L === 3 ? '#4f7a66' : C.grey);

// ---------- kazerne (2x2): kamp van de garde ----------
// 1 een lemen hal met riet en een oefenplaats; 2 baksteen en pannen, een strijdtrommel; 3 een trommeltoren op een stenen voet;
// 4 een ommuurd plein met een poort en vaandels; 5 beschilderde balken, goud en stenen leeuwen.
function barracks(s, st, L) {
  const g = L >= 5; if (L >= 4) K.paving(s, -0.98, -0.98, 0.98, 0.98, '#b5ada0', 0.012); else K.ground(s, -0.98, -0.98, 0.98, 0.98, '#bfa474'); const x1 = L >= 3 ? 0.36 : 0.44; const z0 = L >= 3 ? 0.1 : 0.06;
  if (L >= 3) { s.box(-0.97, -0.95, 0, x1 + 0.05, -0.22, z0, marble('#c6c1b4')); steps(s, '+y', -0.22, -0.42, -0.14, z0, 0.12, 3, { m: marble('#c6c1b4') }); } else s.box(-0.95, -0.95, 0, x1 + 0.03, -0.26, z0, K.mat.stone('#97928a'));
  if (L === 1) { s.box(-0.92, -0.92, z0, x1, -0.32, 0.4, earth()); door(s, '+y', -0.32, -0.25, z0, 0.18, 0.27, 1); for (const a of [-0.7, 0.2]) win(s, '+y', -0.32, a, 0.2, 0.14, 0.1, { c: '#6b4a2c' }); win(s, '+x', x1, -0.62, 0.2, 0.14, 0.1, { c: '#6b4a2c' }); win(s, '-x', -0.92, -0.62, 0.2, 0.14, 0.1, { c: '#6b4a2c' }); for (const a of [-0.6, 0.1]) win(s, '-y', -0.92, a, 0.2, 0.14, 0.1, { c: '#6b4a2c' }); }
  const top = L === 1 ? roof(s, -0.92, -0.92, x1, -0.32, 0.4, 0.4, { kind: 'gable', m: K.mat.thatch(), side: earth(), lv: 1, oh: 0.1, eave: '#6b4a2c', rr: 0.025, rm: K.mat.thatch() })
    : hall(s, -0.92, -0.9, x1, -0.28, z0, L >= 4 ? 0.56 : 0.5, L, { n: L >= 3 ? 5 : 4, porch: 0.12, dado: 0.1, wall: L === 2 ? brick() : undefined, solid: L === 2 ? [1, 2] : [1, 2, 3], c: col(L), kind: L === 2 ? 'hard' : 'xie', rh: 0.36, oh: 0.12 });
  // oefenplaats: soldaten, wapenrekken, stropoppen, een strijdtrommel
  K.weaponRack(s, 0.86, 0.1, 0.3); if (L >= 2) K.weaponRack(s, -0.88, 0.16, 0.3); K.trainingDummy(s, 0.5, 0.56); if (L >= 2) K.trainingDummy(s, 0.5, 0.8);
  [[-0.42, 0.34, 'sword', 3], [-0.42, 0.68, 'sword', 3], [-0.02, 0.34, 'spear', 2], [-0.02, 0.68, 'spear', 2]].slice(0, L >= 3 ? 4 : L + 1).forEach(([x, y, w, f]) => K.fig(s, x, y, { body: '#7a3a2a', leg: '#3a322a', armor: L >= 3, helmet: L >= 2 ? '#8e959f' : undefined, weapon: w, team: C.red }, 'atk', f));
  if (L === 2) { for (const d of [-0.07, 0.07]) s.box(0.64 + d - 0.012, -0.012 - 0.2, 0, 0.64 + d + 0.012, 0.012 - 0.2, 0.18, wood(C.redD)); drum(s, 0.64, -0.2, 0.24, 0.12, 0.13, 'y'); }
  if (L === 1) { K.logPile(s, 0.72, -0.66, 3); K.barrel(s, 0.72, -0.4); }
  if (L >= 3) { // trommeltoren op een bakstenen voet
    const x = 0.7; const y = -0.68; const h = L >= 4 ? 0.62 : 0.54; batter(s, x - 0.25, y - 0.25, x + 0.25, y + 0.25, 0, h, 0.035, 0.035, brick()); s.box(x - 0.25, y - 0.25, 0, x + 0.25, y + 0.25, 0.07, marble('#c6c1b4')); door(s, '+y', y + 0.236, x, 0, 0.13, 0.24, L); s.box(x - 0.235, y - 0.235, h - 0.02, x + 0.235, y + 0.235, h + 0.015, marble('#c6c1b4'));
    for (const c of [-0.21, 0.21]) { s.box(x - 0.21, y + c - 0.007, h, x + 0.21, y + c + 0.007, h + 0.07, plain(C.redD)); s.box(x + c - 0.007, y - 0.21, h, x + c + 0.007, y + 0.21, h + 0.07, plain(C.redD)); }
    quad(x - 0.18, y - 0.18, x + 0.18, y + 0.18, (a, b) => s.cyl(a, b, 0.018, h, h + 0.36, plain(C.red))); drum(s, x, y, h + 0.17, 0.12, 0.17, 'y', g); s.box(x - 0.06, y - 0.03, h, x + 0.06, y + 0.03, h + 0.06, wood(C.redD)); beams(s, x - 0.19, y - 0.19, x + 0.19, y + 0.19, h + 0.3, h + 0.37, L);
    const t2 = roof(s, x - 0.19, y - 0.19, x + 0.19, y + 0.19, h + 0.385, 0.26, { kind: 'hip', c: col(L), oh: 0.1, lv: L }); finial(s, x, y, t2 - 0.01, 1, g ? gold() : plain('#4c4e4a'));
  }
  if (L >= 4) { // muur met een poort
    wallCap(s, -0.95, 0.95, -0.2, 0.95, 0.2, { m: plaster('#a84a34'), rh: 0.04, c: C.green }); wallCap(s, 0.2, 0.95, 0.95, 0.95, 0.2, { m: plaster('#a84a34'), rh: 0.04, c: C.green }); wallCap(s, 0.95, -0.1, 0.95, 0.95, 0.2, { m: plaster('#a84a34'), rh: 0.04, c: C.green }); wallCap(s, -0.95, -0.1, -0.95, 0.95, 0.2, { m: plaster('#a84a34'), rh: 0.04, c: C.green });
    for (const x of [-0.19, 0.19]) post(s, x, 0.95, 0, 0.42, 0.024); s.box(-0.25, 0.93, 0.34, 0.25, 0.97, 0.42, fr('fret', 0.34, 0.42, 14, '#2a6b5a', '#e2c25a', '#c83a28')); roof(s, -0.22, 0.91, 0.22, 0.99, 0.42, 0.15, { kind: 'xie', c: C.green, oh: 0.06, lv: g ? 5 : 2, rr: 0.011 });
    banner(s, -0.56, -0.12, 0.72); banner(s, 0.42, 0.02, 0.72); for (const x of [-0.19, 0.19]) lampion(s, x + 0.045, 0.99, 0.34, 0.028);
  } else if (L >= 2) { K.fenceLine(s, -0.95, 0.95, -0.2, 0.95, 0.16, C.redD); K.fenceLine(s, 0.2, 0.95, 0.95, 0.95, 0.16, C.redD); K.fenceLine(s, 0.95, 0.3, 0.95, 0.95, 0.16, C.redD); banner(s, -0.62, 0.92, 0.62); }
  if (g) { lion(s, -0.34, 1.0 - 0.1, 0.85); lion(s, 0.34, 1.0 - 0.1, 0.85); }
  return { flag: K.flagPole(s, -0.3, -0.6, top - 0.06, 0.36) };
}

// ---------- schietbaan (2x2): boogpaviljoen ----------
// 1 een afdak van riet; 2 een galerij met pannen; 3 een paviljoen met twee daken en een kar vol vuurpijlen; 4 een muur met een
// maanpoort en bamboe; 5 goud en parasols.
function range(s, st, L) {
  const g = L >= 5; K.ground(s, -0.98, -0.98, 0.98, 0.98, '#a9a262'); s.box(-0.36, -0.74, 0.004, 0.74, 0.74, 0.014, dirt('#c2a871')); const h = L >= 3 ? 0.42 : 0.38; const z0 = L >= 3 ? 0.07 : 0.03;
  s.box(-0.95, -0.93, 0, -0.42, 0.56, z0, L >= 3 ? marble('#c6c1b4') : K.mat.stone('#97928a')); let top = shed(s, -0.92, -0.9, -0.46, 0.52, z0, h, L, { n: 4, back: ['-x', '-y'], rh: 0.27, along: 'y', c: col(L), kind: L >= 3 ? 'xie' : 'gable' });
  if (L >= 3) { const y = -0.2; const q = h + 0.15; s.box(-0.8, y - 0.2, q, -0.58, y + 0.2, q + 0.26, plaster()); quad(-0.81, y - 0.21, -0.57, y + 0.21, (a, b) => s.cyl(a, b, 0.014, q, q + 0.28, plain(C.red))); for (const f of ['+x', '-x']) win(s, f, f === '+x' ? -0.58 : -0.8, y, q + 0.13, 0.2, 0.09); win(s, '+y', y + 0.2, -0.69, q + 0.13, 0.12, 0.09); win(s, '-y', y - 0.2, -0.69, q + 0.13, 0.12, 0.09); beams(s, -0.81, y - 0.21, -0.57, y + 0.21, q + 0.24, q + 0.29, L, { dg: false }); top = roof(s, -0.81, y - 0.21, -0.57, y + 0.21, q + 0.3, 0.22, { kind: 'xie', along: 'y', c: col(L), oh: 0.085, lv: L }); }
  for (const y of [-0.62, -0.1, 0.32]) { s.cap([-0.885, y - 0.07, z0 + 0.06], [-0.885, y + 0.07, z0 + 0.3], 0.007, bamboo()); s.cyl(-0.84, y + 0.12, 0.03, z0, z0 + 0.13, wood(C.redD)); }
  // schijven: doeken op bamboe frames (met een tijgerrood hart), achteraan naar de kijker gericht
  [-0.12, 0.26, 0.64].slice(0, L >= 3 ? 3 : 2).forEach((x) => { const y = -0.84; for (const d of [-0.11, 0.11]) s.cyl(x + d, y, 0.009, 0, 0.38, bamboo()); for (const z of [0.09, 0.35]) s.cap([x - 0.12, y, z], [x + 0.12, y, z], 0.007, bamboo()); s.box(x - 0.095, y - 0.004, 0.1, x + 0.095, y + 0.006, 0.34, plain('#efe6cf')); s.box(x - 0.095, y + 0.006, 0.1, x + 0.095, y + 0.008, 0.125, plain(C.blue)); s.box(x - 0.095, y + 0.006, 0.315, x + 0.095, y + 0.008, 0.34, plain(C.blue)); s.hcyl('y', x, 0.22, 0.062, y + 0.004, y + 0.012, g ? gold() : plain(C.red)); s.hcyl('y', x, 0.22, 0.03, y + 0.01, y + 0.016, plain('#efe6cf')); });
  for (const y of [-0.45, -0.1, 0.25, 0.58].slice(0, Math.min(4, L + 1))) { s.box(0.8, y - 0.09, 0, 0.9, y + 0.09, 0.2, K.mat.hay()); s.hcyl('x', y, 0.12, 0.075, 0.785, 0.802, { k: 'target', cy: y, cz: 0.12, r: 0.075 }); }
  [[-0.24, 0.3, 6], [-0.24, -0.04, 3], [-0.24, -0.38, 7]].slice(0, Math.min(3, L)).forEach(([x, y, f], i) => K.fig(s, x, y, L >= 3 && i !== 1 ? { body: '#4a5a6a', leg: '#3a322a', look: 'chukonu', armor: true, weapon: 'bow', team: C.red } : { body: ['#3f6a5a', '#8e3a2a', '#b08a3a'][i], leg: '#3a322a', weapon: 'bow', hat: '#c9b06a' }, 'atk', f));
  if (L >= 3) rocketCart(s, 0.34, 0.66, g);
  if (L >= 4) { wallCap(s, -0.95, 0.95, 0.02, 0.95, 0.22); wallCap(s, 0.7, 0.95, 0.95, 0.95, 0.22); moonGate(s, '+y', 0.95, -0.2, 0.12, 0.095); bambooGrove(s, -0.72, 0.76, 9, 0.72, 0.13); bambooGrove(s, -0.46, 0.8, 5, 0.55, 0.07); banner(s, 0.08, 0.86, 0.66, C.blue); } else if (L >= 2) { K.fenceLine(s, -0.92, 0.92, 0.0, 0.92, 0.14, '#8a7a42'); bambooGrove(s, -0.72, 0.74, 6, 0.62, 0.1); } else K.sacks(s, -0.7, 0.72);
  if (g) { parasol(s, 0.02, 0.48, 0.5, 0.17, C.red, '#e6b84a'); lantern(s, 0.6, 0.86, 0.36); }
  return { flag: K.flagPole(s, -0.69, L >= 3 ? -0.2 : -0.6, top - 0.06, 0.32) };
}
// kar met een kist vol vuurpijlen (huojian)
function rocketCart(s, x, y, g = false) {
  for (const d of [-0.12, 0.12]) { s.hcyl('y', x, 0.1, 0.1, y + d - 0.012, y + d + 0.012, wood('#6b3a22')); s.hcyl('y', x, 0.1, 0.03, y + d - 0.018, y + d + 0.018, g ? gold() : iron()); } s.cap([x - 0.24, y - 0.05, 0.05], [x + 0.12, y - 0.05, 0.15], 0.012, wood('#7a4a2a')); s.cap([x - 0.24, y + 0.05, 0.05], [x + 0.12, y + 0.05, 0.15], 0.012, wood('#7a4a2a'));
  hull(s, [[x - 0.14, y - 0.1, 0.13], [x - 0.14, y + 0.1, 0.13], [x + 0.12, y - 0.1, 0.21], [x + 0.12, y + 0.1, 0.21], [x - 0.18, y - 0.1, 0.27], [x - 0.18, y + 0.1, 0.27], [x + 0.08, y - 0.1, 0.36], [x + 0.08, y + 0.1, 0.36]], plain(C.red));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const b = y - 0.072 + i * 0.048; const z = 0.235 + j * 0.043; const a = x + 0.115 - j * 0.012; s.cap([a - 0.02, b, z - 0.006], [a + 0.05, b, z + 0.018], 0.0055, bamboo('#cdb060')); s.cone(a + 0.05, b, 0.01, z + 0.01, z + 0.034, iron('#8e959f')); }
}

// ---------- stal (2x2) ----------
// 1 een rieten afdak; 2 een rij boxen met pannen; 3 een tweede vleugel; 4 een drinkbak met een drakenspuwer en een ruiter; 5 goud,
// een poort en een stenen paard.
function stable(s, st, L) {
  const g = L >= 5; K.ground(s, -0.98, -0.98, 0.98, 0.98, '#b39a68'); const h = 0.4; const z0 = L >= 3 ? 0.05 : 0.02; const n = L === 1 ? 3 : 5; const x1 = L === 1 ? 0.3 : 0.92;
  s.box(-0.95, -0.95, 0, x1 + 0.03, -0.38, z0, K.mat.stone('#a39e92')); const top = shed(s, -0.92, -0.92, x1, -0.42, z0, h, L, { n, back: ['-y', '-x', '+x'], rh: 0.3, c: col(L), kind: L >= 4 ? 'xie' : 'gable' });
  for (let i = 0; i < n; i++) { const w = (x1 + 0.92) / n; const a = -0.92 + i * w; if (i) s.box(a - 0.008, -0.9, z0, a + 0.008, -0.44, 0.24, wood('#7a4a2a')); s.box(a + 0.03, -0.446, z0 + 0.03, a + w - 0.03, -0.43, z0 + 0.15, wood(L >= 2 ? C.redD : '#7a5a36')); s.box(a + 0.03, -0.88, z0, a + w - 0.03, -0.76, z0 + 0.1, K.mat.hay()); }
  const coats = ['#6a4426', '#3d3530', '#a8703a', '#d8cfc0']; for (let i = 0; i < Math.min(n - 1, L); i++) { const w = (x1 + 0.92) / n; K.horse(K.figXf(s, -0.92 + (i + 0.55) * w, -0.62), { horse: coats[i % 4], noRider: true }, 'idle', 0); }
  if (L >= 3) { s.box(-0.95, -0.36, 0, -0.44, 0.56, z0, K.mat.stone('#a39e92')); s.box(-0.92, -0.34, z0, -0.48, 0.52, h - 0.02, brick()); door(s, '+x', -0.48, 0.1, z0, 0.2, 0.27, L); win(s, '+x', -0.48, -0.16, 0.17, 0.14, 0.12); win(s, '+x', -0.48, 0.36, 0.17, 0.14, 0.12); win(s, '+y', 0.52, -0.7, 0.17, 0.16, 0.12); win(s, '-x', -0.92, 0.1, 0.17, 0.14, 0.12); beams(s, -0.92, -0.34, -0.48, 0.52, h - 0.08, h - 0.02, L, { dg: false }); roof(s, -0.92, -0.34, -0.48, 0.52, h - 0.01, 0.24, { kind: 'hard', along: 'y', c: col(L), lv: 2, oh: 0.08, side: brick() }); }
  else { s.box(-0.88, 0.1, 0, -0.56, 0.4, 0.16, K.mat.hay()); s.ell(-0.72, 0.25, 0.16, 0.16, 0.14, 0.1, K.mat.hay()); }
  [[-0.1, 0.22, 'idle', 0], [0.42, 0.5, 'walk', 3], [0.0, 0.7, 'graze', 0]].slice(0, Math.min(3, L)).forEach(([x, y, m, f], i) => K.horse(K.figXf(s, x, y), { horse: coats[(i + 1) % 4], noRider: true }, m, f));
  K.fig(s, 0.24, 0.02, { body: '#4a6a7a', hat: '#d9b45a' }, 'idle', 0);
  if (L >= 4) { K.horse(K.figXf(s, 0.62, 0.02), { horse: '#efe6d6', team: C.red, body: '#8a2a20', helmet: '#c9ced6', armor: true, weapon: 'lance', look: 'firelancer', civ: 'chinese' }, 'idle', 0); }
  // drinkbak, paaltjes met leeuwtjes om paarden aan vast te maken
  s.box(0.6, 0.72, 0, 0.92, 0.88, 0.11, K.mat.stone('#a39e92')); s.box(0.625, 0.745, 0.1, 0.895, 0.855, 0.113, { k: 'water' }); for (const x of [-0.34, -0.1, 0.14, 0.38].slice(0, L)) { s.box(x - 0.018, 0.9, 0, x + 0.018, 0.936, 0.2, K.mat.stone('#b9b4a8')); s.ell(x, 0.918, 0.218, 0.024, 0.024, 0.026, g ? gold() : K.mat.stone('#d2cdc0')); }
  if (L >= 2) { for (const [a, b, c, d] of [[0.94, -0.3, 0.94, 0.94], [-0.94, L >= 3 ? 0.6 : -0.3, -0.94, 0.94]]) K.fenceLine(s, a, b, c, d, 0.18, L >= 3 ? C.redD : '#7a5a36'); K.fenceLine(s, 0.5, 0.95, 0.94, 0.95, 0.18, L >= 3 ? C.redD : '#7a5a36'); K.fenceLine(s, -0.94, 0.95, -0.44, 0.95, 0.18, L >= 3 ? C.redD : '#7a5a36'); }
  if (L >= 4) { banner(s, -0.62, 0.74, 0.7); lantern(s, 0.5, 0.86, 0.34); } if (g) banner(s, 0.8, 0.3, 0.7, '#2a5a9c');
  return { flag: K.flagPole(s, L === 1 ? -0.3 : 0, -0.67, top - 0.06, 0.34) };
}

// ---------- smidse (1x1): hoogoven ----------
// een lemen hoogoven met een blaasbalg onder een afdak; 2 pannen; 3 een bronzen klok in een stelling; 4 een tweede oven; 5 goud.
function furnace(s, x, y, r, h, L) { const m = { ...(L >= 3 ? brick('#8d7a68') : earth('#a8835a')), rd: 1 }; s.cyl(x, y, r + 0.03, 0, 0.05, { ...K.mat.stone('#8d8a83'), rd: 1 }); s.frustum(x, y, r, r * 0.6, 0.05, h, m, null, true); for (const f of [0.3, 0.62]) { const q = r * (1 - 0.4 * f) + 0.006; s.cyl(x, y, q, 0.05 + (h - 0.05) * f, 0.05 + (h - 0.05) * f + 0.022, iron('#4d4640')); } s.cyl(x, y, r * 0.66, h - 0.03, h + 0.012, m); s.cyl(x, y, r * 0.46, h, h + 0.016, plain('#ff7a1a')); s.box(x - 0.05, y + r - 0.09, 0.0, x + 0.05, y + r + 0.012, 0.13, m); s.box(x - 0.032, y + r - 0.04, 0.02, x + 0.032, y + r + 0.018, 0.1, plain('#ff9d2e')); return [x, y, h + 0.03]; }
function smithy(s, st, L) {
  const g = L >= 5; s.box(-0.48, -0.48, 0, 0.48, 0.48, 0.012, dirt('#8f7a5a')); const smoke = furnace(s, 0.24, -0.24, 0.19, [0, 0.5, 0.58, 0.68, 0.74, 0.8][L], L); if (L >= 4) furnace(s, 0.36, 0.02, 0.1, 0.4, L);
  shed(s, -0.44, -0.44, 0.02, 0.1, 0.02, 0.36, L, { n: 2, back: ['-x', '-y'], rh: 0.22, oh: 0.075, c: L >= 5 ? C.green : C.grey, along: 'y', kind: L >= 4 ? 'xie' : 'gable' });
  s.box(-0.1, -0.32, 0.03, 0.06, -0.16, 0.15, wood('#8a5a34')); s.cap([-0.2, -0.24, 0.09], [-0.08, -0.24, 0.09], 0.01, wood('#5a3a22')); // kistblaasbalg
  s.cyl(-0.2, 0.0, 0.05, 0.02, 0.1, K.mat.logs('#7a5230')); s.box(-0.255, -0.03, 0.1, -0.145, 0.03, 0.13, iron('#5a5e64')); K.fig(s, -0.2, 0.16, { body: '#6a4a34', leg: '#3a322a', weapon: 'tool', tool: 'pick', skin: 1 }, 'atk', 3);
  s.cyl(-0.38, 0.0, 0.045, 0.02, 0.12, wood('#6b4a30')); s.cyl(-0.38, 0.0, 0.036, 0.115, 0.123, { k: 'water' });
  if (L >= 3) { // bronzen klok in een rode stelling met een dakje
    const x = 0.24; const y = 0.32; for (const d of [-0.13, 0.13]) post(s, x + d, y, 0, 0.35, 0.014); s.box(x - 0.16, y - 0.014, 0.31, x + 0.16, y + 0.014, 0.345, plain(C.redD)); s.gable(x - 0.16, y - 0.03, x + 0.16, y + 0.03, 0.35, 0.05, 'x', tile(g ? C.green : C.grey), 0.03); const bm = g ? gold() : iron('#6f7a4e'); s.frustum(x, y, 0.082, 0.062, 0.1, 0.24, bm); s.ell(x, y, 0.24, 0.062, 0.062, 0.04, bm, 0.24); for (const z of [0.105, 0.17, 0.225]) s.cyl(x, y, 0.083 - (z - 0.1) * 0.14, z, z + 0.01, iron('#4e5a34')); s.cyl(x, y, 0.01, 0.27, 0.32, iron());
  } else { K.weaponRack(s, 0.38, 0.28, 0.24); s.box(0.1, 0.3, 0, 0.26, 0.42, 0.07, plain('#3a3632')); }
  if (L >= 2) for (const [dx, dy] of [[0, 0], [0.06, 0.02], [0.03, 0.05]]) s.ell(-0.4 + dx, 0.36 + dy, 0.02, 0.045, 0.04, 0.035, plain('#33302c')); if (L >= 4) { lantern(s, -0.1, 0.42, 0.32); } if (g) { K.weaponRack(s, 0.44, 0.26, 0.2); lion(s, 0.02, 0.4, 0.6); }
  return { smoke, glow: [0.24, 0.0, 0.08] };
}

// ---------- markt (2x2): theehuis en kraampjes onder parasols ----------
function table(s, x, y, i) { s.box(x - 0.13, y - 0.085, 0.1, x + 0.13, y + 0.085, 0.12, wood('#8a5a34')); quad(x - 0.11, y - 0.065, x + 0.11, y + 0.065, (a, b) => s.box(a - 0.009, b - 0.009, 0, a + 0.009, b + 0.009, 0.1, wood('#6b4226')));
  const k = i % 5; if (k === 0) for (const [d, c] of [[-0.08, '#c8362a'], [-0.027, '#2f6fb0'], [0.027, '#e0a62a'], [0.08, '#3f8f5a']]) s.hcyl('y', x + d, 0.143, 0.023, y - 0.07, y + 0.07, { k: 'cloth', c: rgb(c) }); // rollen zijde
  else if (k === 1) { porcelain(s, x - 0.07, y, 0.85, 0.115); porcelain(s, x + 0.06, y + 0.02, 0.7, 0.115); } else if (k === 2) for (const [dx, dy, c] of [[-0.07, 0, '#d9702a'], [0.0, 0.02, '#8f3a22'], [0.07, -0.01, '#c9a83a']]) s.cone(x + dx, y + dy, 0.036, 0.12, 0.175, plain(c)); // specerijen
  else if (k === 3) for (const [dx, dy, c] of [[-0.07, 0.02, '#f0883a'], [-0.03, -0.03, '#f0883a'], [0.02, 0.02, '#d9483b'], [0.07, -0.02, '#8fb04a'], [0.07, 0.04, '#8fb04a']]) s.ell(x + dx, y + dy, 0.142, 0.026, 0.026, 0.023, plain(c)); else { s.cyl(x - 0.05, y, 0.045, 0.12, 0.17, wood('#b08a4a')); s.cyl(x + 0.06, y, 0.045, 0.12, 0.17, wood('#b08a4a')); for (const d of [-0.05, 0.06]) s.ell(x + d, y, 0.172, 0.04, 0.04, 0.02, plain('#f3eee2')); } } // stoommandjes
// lampionnen aan een koord tussen twee punten
function string(s, a, b, n, r = 0.028) { for (let i = 0; i < 6; i++) { const f = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - Math.sin(t * Math.PI) * 0.07]; s.cap(f(i / 6), f((i + 1) / 6), 0.0045, plain('#4a3424')); } for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; lampion(s, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - Math.sin(t * Math.PI) * 0.07 - 0.004, r); } }
function market(s, st, L) {
  const g = L >= 5; if (L >= 3) K.paving(s, -0.98, -0.98, 0.98, 0.98, '#b8b0a2', 0.012); else K.ground(s, -0.98, -0.98, 0.98, 0.98, '#c4a876');
  const x0 = -0.92; const y0 = -0.92; const x1 = [0, -0.22, 0.0, 0.06, 0.1, 0.1][L]; const y1 = -0.3; let top;
  s.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, 0.06, L >= 3 ? marble('#c6c1b4') : K.mat.stone('#97928a'));
  if (L === 1) { s.box(x0, y0, 0.06, x1, y1, 0.38, { k: 'wood', c: rgb('#b3a05a'), bw: 0.025 }); door(s, '+y', y1, -0.5, 0.06, 0.18, 0.25, 1); win(s, '+x', x1, -0.6, 0.18, 0.16, 0.12, { c: '#6b4a2c' }); win(s, '-x', x0, -0.6, 0.18, 0.16, 0.12, { c: '#6b4a2c' }); win(s, '-y', y0, -0.55, 0.18, 0.16, 0.12, { c: '#6b4a2c' }); top = roof(s, x0, y0, x1, y1, 0.38, 0.34, { kind: 'gable', m: K.mat.thatch(), side: { k: 'wood', c: rgb('#b3a05a'), bw: 0.025 }, lv: 1, oh: 0.1, eave: '#6b4a2c', rr: 0.024, rm: K.mat.thatch() }); }
  else {
    top = hall(s, x0, y0, x1, y1, 0.06, 0.46, L, { n: 4, porch: 0.1, c: col(L), rh: L >= 3 ? 0.17 : 0.32, kind: L >= 3 ? 'hip' : 'hard', side: brick(), lv: L >= 3 ? 2 : 2 });
    if (L >= 3) { // verdieping van het theehuis met een galerij
      const z = 0.56; const a = 0.11; s.box(x0 + a - 0.05, y0 + a - 0.05, z, x1 - a + 0.05, y1 - a + 0.05, z + 0.02, wood(C.redD)); for (const [c, f] of [[y1 - a + 0.045, 0], [x1 - a + 0.045, 1], [y0 + a - 0.045, 0], [x0 + a - 0.045, 1]]) { const b = f ? [c - 0.005, y0 + a - 0.05, c + 0.005, y1 - a + 0.05] : [x0 + a - 0.05, c - 0.005, x1 - a + 0.05, c + 0.005]; s.box(b[0], b[1], z + 0.02, b[2], b[3], z + 0.085, fr('fret', z + 0.02, z + 0.085, 14, '#7e1f16', '#c8402c', '#c8402c')); }
      top = hall(s, x0 + a, y0 + a, x1 - a, y1 - a, z, z + 0.34, L, { n: 3, c: col(L), rh: 0.3, kind: 'xie', scr: true });
      for (const x of [x0 + 0.02, x1 - 0.02]) lampion(s, x, y1 + 0.07, 0.42, 0.034); if (L >= 4) for (const x of [-0.62, -0.2]) lampion(s, x, y1 + 0.07, 0.42, 0.034);
    }
    s.box(x0 + 0.24, y1 - 0.004, 0.36, x0 + 0.62, y1 + 0.02, 0.44, plain('#2a1a14')); s.box(x0 + 0.27, y1 + 0.018, 0.375, x0 + 0.59, y1 + 0.024, 0.425, fr('cloud', 0.375, 0.425, 9, '#2a1a14', '#e2b33c', '#e2b33c', { g: 1 }));
  }
  const P = [[C.red, '#e6b84a'], ['#2f62ad', '#efe6cf'], ['#e0a62a', C.red], ['#3f8a5a', '#efe6cf'], ['#c86a8a', '#efe6cf']];
  [[-0.62, 0.12], [-0.15, 0.24], [0.42, 0.02], [0.62, 0.5], [-0.6, 0.66], [0.06, 0.72]].slice(0, [0, 2, 3, 4, 5, 6][L]).forEach(([x, y], i) => { table(s, x, y, i); const [c1, c2] = P[i % 5]; if (L === 1) { quad(x - 0.13, y - 0.1, x + 0.13, y + 0.1, (a, b) => s.cyl(a, b, 0.009, 0, 0.36, bamboo())); s.gable(x - 0.14, y - 0.11, x + 0.14, y + 0.11, 0.36, 0.07, 'x', K.mat.thatch(), 0.04); } else parasol(s, x - 0.02, y - 0.1, 0.5, 0.21, c1, c2); });
  K.fig(s, -0.36, 0.42, { body: '#4a6a8a', hat: '#d9b45a' }, 'walk', 2); K.fig(s, 0.24, 0.42, { body: '#a8402c', skin: 1 }); if (L >= 3) K.fig(s, 0.86, 0.2, { body: '#5a7a4a', hat: '#d9b45a' });
  if (L >= 2) { K.sacks(s, 0.4, -0.42); K.crate(s, 0.24, -0.44, 0.06); urn(s, 0.56, -0.56, 1.3); urn(s, 0.66, -0.48, 1.1, '#8c5a3a'); } if (L >= 4) K.cart(s, 0.5, -0.74, 'sacks');
  if (L >= 3) { for (const [x, y] of [[0.94, -0.3], [0.94, 0.94], [-0.94, 0.94]]) s.cyl(x, y, 0.014, 0, 0.72, plain(C.redD)); string(s, [0.94, -0.3, 0.71], [0.94, 0.94, 0.71], 5); if (L >= 4) string(s, [-0.94, 0.94, 0.71], [0.94, 0.94, 0.71], 7); }
  if (g) dragonDance(s, 0.3, 0.86);
  return { flag: L >= 3 ? K.flagPole(s, -0.4, -0.61, top - 0.05, 0.3) : K.flagPole(s, -0.56, -0.61, top - 0.05, 0.3), smoke: L >= 3 ? undefined : [-0.8, -0.8, 0.6] };
}
// drakendans: een lange zijden draak op stokken
function dragonDance(s, x, y) {
  const pt = (t) => [x - 0.62 + t * 1.2, y + Math.sin(t * 9) * 0.05, 0.36 + Math.sin(t * 7.5) * 0.06]; const n = 13; const rm = { k: 'scale', c: rgb('#d8a02c') };
  for (let i = 0; i < n; i++) s.rcone(pt(i / n), pt((i + 1) / n), 0.024 + 0.014 * Math.sin((i / n) * 3), 0.024 + 0.014 * Math.sin(((i + 1) / n) * 3), i % 2 ? rm : { k: 'cloth', c: rgb('#c8301f') });
  const h = pt(1); s.ell(h[0] + 0.03, h[1], h[2] + 0.02, 0.05, 0.045, 0.045, plain('#c8301f')); s.ell(h[0] + 0.075, h[1], h[2] + 0.005, 0.035, 0.035, 0.024, plain('#e0a62a')); for (const d of [-0.025, 0.025]) { s.ell(h[0] + 0.055, h[1] + d, h[2] + 0.045, 0.013, 0.013, 0.013, plain('#f6f2e6')); s.rcone([h[0] + 0.01, h[1] + d, h[2] + 0.05], [h[0] - 0.05, h[1] + d * 2, h[2] + 0.1], 0.011, 0.004, gold()); }
  for (const t of [0.12, 0.5, 0.88]) { const p = pt(t); s.cap([p[0], p[1], 0.2], p, 0.007, wood('#6b4226')); K.fig(s, p[0], p[1] + 0.005, { body: '#d8a02c', leg: '#a82a1c', still: true }, 'walk', Math.round(t * 7)); /* still: hoort bij de draak, blijft in het beeld */ }
}

// ---------- opslagplaats (1x1): ronde graansilo's ----------
function silo(s, x, y, r, h, L, c) { const z = 0.05; s.cyl(x, y, r + 0.02, 0, z, { ...K.mat.stone('#97928a'), rd: 1 }); s.frustum(x, y, r, r * 0.95, z, h, { ...(L <= 1 ? { k: 'wicker', c: rgb('#b08e54') } : L === 2 ? earth() : plaster('#efe6d2', z)), rd: 1 }, null, true); if (L >= 3) for (const q of [z, h - 0.05]) s.cyl(x, y, r + 0.006, q, q + 0.03, plain(q > 0.1 ? (L >= 4 ? '#2a6b5a' : C.redD) : '#8b8882')); const top = L <= 2 ? roundRoof(s, x, y, r + 0.075, h, r * 1.15, K.mat.thatch(), '#6b4a2c') : roundRoof(s, x, y, r + 0.075, h + 0.004, r * 1.1, tile(c), C.redD); if (L >= 3) finial(s, x, y, top, 0.8, L >= 5 ? gold() : plain('#4c4e4a')); else s.ell(x, y, top - 0.005, 0.025, 0.025, 0.03, K.mat.thatch()); pane(s, '+y', y + r - 0.004, x - 0.045, x + 0.045, z + 0.06, z + 0.2, plain(L <= 1 ? '#5a3f26' : C.redD), 0.016); if (L >= 3) pane(s, '+y', y + r + 0.004, x - 0.028, x + 0.028, z + 0.12, z + 0.176, plain('#d9b03a'), 0.012); }
function storage(s, st, L) {
  const g = L >= 5; s.box(-0.48, -0.48, 0, 0.48, 0.48, 0.012, L >= 3 ? { k: 'stone', c: rgb('#a5a095'), row: 0.07, bw: 0.09 } : dirt()); const c = L >= 4 ? C.green : C.grey;
  silo(s, -0.2, -0.2, L === 1 ? 0.2 : 0.22, L >= 3 ? 0.46 : 0.4, L, c); if (L >= 2) silo(s, 0.27, -0.24, 0.16, 0.36, L, c); if (L >= 4) silo(s, -0.29, 0.24, 0.13, 0.3, L, c);
  if (L >= 3) { const x0 = L >= 4 ? 0.0 : -0.1; s.box(x0, 0.08, 0, 0.44, 0.36, 0.06, K.mat.stone('#97928a')); s.box(x0 + 0.02, 0.1, 0.06, 0.42, 0.33, 0.28, brick()); door(s, '+y', 0.33, x0 + 0.24, 0.06, 0.12, 0.17, L); win(s, '+x', 0.42, 0.21, 0.14, 0.09, 0.08); roof(s, x0 + 0.02, 0.1, 0.42, 0.33, 0.28, 0.17, { kind: 'hard', c, lv: g ? 5 : 2, oh: 0.05, side: brick(), rr: 0.012 }); } else { K.sacks(s, 0.18, 0.2); urn(s, 0.34, 0.16, 1.1); if (L === 2) { K.crate(s, 0.1, 0.36, 0.055); urn(s, 0.42, 0.24, 0.9, '#8c5a3a'); } }
  if (L >= 3) { K.sacks(s, -0.18, 0.4); urn(s, 0.44, 0.44, 0.8); } if (g) lantern(s, -0.06, 0.43, 0.3); if (L === 1) K.fig(s, 0.24, 0.36, { body: '#6a7a4a', hat: '#d9b45a' });
  return g ? { glow: [-0.2, -0.2, 0.78] } : {};
}

// ---------- houthakkerskamp (1x1): bamboe en stammen ----------
function lumber(s, st, L) {
  const g = L >= 5; s.box(-0.48, -0.48, 0, 0.48, 0.48, 0.012, dirt('#a08a5c')); bambooGrove(s, -0.36, -0.36, 6 + L, 0.6 + L * 0.03, 0.12);
  shed(s, -0.2, -0.42, 0.42, -0.04, 0.02, 0.32, L, { n: 2, back: ['-y', '-x'], rh: 0.22, oh: 0.08, c: L >= 4 ? C.green : C.grey, kind: L >= 4 ? 'xie' : 'gable' });
  for (let k = 0; k < 3; k++) for (let i = 0; i < 5 - k; i++) s.hcyl('x', -0.36 + i * 0.05 + k * 0.025, 0.045 + k * 0.042, 0.024, -0.12, 0.34, bamboo(i % 2 ? '#a8a04e' : '#bda95a')); // bamboe onder dak
  // zaagbok met een lange stam en een trekzaag
  for (const x of [-0.26, 0.08]) { s.cap([x - 0.05, 0.1, 0], [x + 0.04, 0.17, 0.2], 0.012, wood('#6b4226')); s.cap([x + 0.05, 0.1, 0], [x - 0.04, 0.17, 0.2], 0.012, wood('#6b4226')); } s.hcyl('x', 0.14, 0.2, 0.042, -0.42, 0.24, K.mat.logs('#9a6e40')); K.fig(s, -0.1, 0.27, { body: '#4a6a7a', hat: '#d9b45a', weapon: 'tool', tool: 'axe' }, 'atk', 3);
  K.logPile(s, 0.28, 0.38, 3); if (L >= 2) K.planks(s, -0.3, 0.4, Math.min(8, 2 + L)); if (L >= 3) { K.hoist(s, 0.42, 0.12, 0.5, 'crate', -1); } if (L >= 4) lampion(s, 0.44, 0.0, 0.3, 0.026); if (g) { lantern(s, -0.44, 0.24, 0.32); }
  return {};
}

// ---------- wachttoren (1x1): toren van de Grote Muur ----------
// 1 een houten uitkijk op een lemen voet; 2 aangestampte leem met een wachthuisje; 3 grijze baksteen met boogvensters en kantelen; 4 hoger,
// een wachthuis met een groen dak; 5 twee daken met goud. Bovenop brandt het seinvuur.
function tower(s, st, L) {
  const g = L >= 5; const A = {}; s.cyl(0, 0, 0.46, 0, 0.01, dirt()); const H = [0, 0.62, 0.95, 1.2, 1.4, 1.55][L];
  if (L <= 2) {
    batter(s, -0.27, -0.27, 0.27, 0.27, 0, H, 0.075, 0.075, earth()); s.box(-0.29, -0.29, 0, 0.29, 0.29, 0.06, K.mat.stone('#97928a')); for (const z of [0.25, 0.5, 0.75]) if (z < H - 0.05) for (const a of [-0.13, 0.0, 0.13]) { const c = 0.27 - 0.075 * (z / H); s.hcyl('y', a, z, 0.011, -c - 0.02, c + 0.02, wood('#6b4a2c')); s.hcyl('x', a, z, 0.011, -c - 0.02, c + 0.02, wood('#6b4a2c')); }
    door(s, '+y', 0.268, 0, 0, 0.12, 0.2, 1); s.box(-0.25, -0.25, H, 0.25, 0.25, H + 0.03, wood('#8a5a34')); for (const c of [-0.24, 0.24]) { s.box(-0.24, c - 0.007, H + 0.03, 0.24, c + 0.007, H + 0.1, wood(L === 1 ? '#7a5a36' : C.redD)); s.box(c - 0.007, -0.24, H + 0.03, c + 0.007, 0.24, H + 0.1, wood(L === 1 ? '#7a5a36' : C.redD)); }
    quad(-0.2, -0.2, 0.2, 0.2, (x, y) => s.cyl(x, y, 0.015, H, H + 0.34, plain(L === 1 ? '#6b4a2c' : C.red))); const t = roof(s, -0.2, -0.2, 0.2, 0.2, H + 0.34, 0.26, L === 1 ? { kind: 'hip', m: K.mat.thatch(), lv: 0, oh: 0.1, up: 0, eave: '#6b4a2c' } : { kind: 'hip', c: C.grey, oh: 0.1, lv: 2 }); if (L === 2) finial(s, 0, 0, t - 0.01, 0.8, plain('#4c4e4a')); return { flag: [0, 0, t] };
  }
  const m = brick(L >= 5 ? '#98948c' : C.brick); const W = 0.33; const k = 0.07; batter(s, -W - 0.03, -W - 0.03, W + 0.03, W + 0.03, 0, 0.14, 0.012, 0.012, marble('#b9b4a8')); batter(s, -W, -W, W, W, 0.1, H, k, k, m); const q = W - k + 0.035;
  const at = (z) => W - k * ((z - 0.1) / (H - 0.1)); // muur op hoogte z
  for (const z of [0.52, 0.86].filter((z) => z < H - 0.25)) for (const f of WINS) for (const a of [-0.11, 0.11]) { const c = (f[0] === '-' ? -1 : 1) * (at(z + 0.08) + 0.004); pane(s, f, c, a - 0.052, a + 0.052, z - 0.02, z + 0.17, { k: 'win', sh: 2, wc: rgb('#8b8882'), frame: rgb('#b9b4a8') }, 0.012); }
  door(s, '+y', at(0.1), 0, 0.1, 0.14, 0.24, L); s.box(-0.1, at(0.1), 0, 0.1, at(0.1) + 0.1, 0.05, marble('#b9b4a8')); s.box(-0.1, at(0.1), 0.05, 0.1, at(0.1) + 0.05, 0.1, marble('#b9b4a8'));
  s.box(-q, -q, H - 0.03, q, q, H + 0.02, marble('#b9b4a8')); if (L >= 4) s.box(-q + 0.01, -q + 0.01, H - 0.1, q - 0.01, q - 0.01, H - 0.03, fr(g ? 'cloud' : 'fret', H - 0.1, H - 0.03, g ? 8 : 14, g ? '#23598c' : '#2a6b5a', g ? '#f0dca0' : '#e2c25a', '#c83a28')); for (const c of [-q + 0.018, q - 0.018]) { s.box(-q, c - 0.018, H + 0.02, q, c + 0.018, H + 0.07, m); s.box(c - 0.018, -q, H + 0.02, c + 0.018, q, H + 0.07, m); }
  for (let i = 0; i < 4; i++) { const a = -q + 0.05 + (i * (2 * q - 0.1)) / 3; for (const c of [-q + 0.018, q - 0.018]) { s.box(a - 0.045, c - 0.018, H + 0.07, a + 0.045, c + 0.018, H + 0.15, m); s.box(c - 0.018, a - 0.045, H + 0.07, c + 0.018, a + 0.045, H + 0.15, m); } }
  if (L === 3) { s.cyl(0, 0, 0.08, H, H + 0.1, { ...brick('#6e6a64'), rd: 1 }); s.ell(0, 0, H + 0.13, 0.06, 0.06, 0.07, plain('#ff9d2e')); s.rcone([0, 0, H + 0.14], [0.01, 0, H + 0.28], 0.045, 0.006, plain('#ffb84a')); K.fig(K.lift(s, 0, 0, H + 0.02), 0.16, 0.12, { body: '#7a3a2a', armor: true, helmet: '#8e959f', weapon: 'bow', team: C.red }); A.glow = [0, 0, H + 0.18]; A.flag = K.flagPole(s, -0.18, -0.18, H, 0.55); return A; }
  const r = 0.17; const z1 = H + 0.34; s.box(-r, -r, H, r, r, z1, plaster()); quad(-r - 0.02, -r - 0.02, r + 0.02, r + 0.02, (x, y) => s.cyl(x, y, 0.017, H, z1, plain(C.red))); for (const f of WINS) win(s, f, (f[0] === '-' ? -1 : 1) * r, 0, H + 0.1, 0.16, 0.13); beams(s, -r - 0.02, -r - 0.02, r + 0.02, r + 0.02, z1 - 0.07, z1, L); let top = roof(s, -r - 0.02, -r - 0.02, r + 0.02, r + 0.02, z1 + 0.016, g ? 0.12 : 0.26, { kind: 'hip', c: C.green, oh: 0.1, lv: g ? 3 : 4 });
  if (g) { const r2 = 0.11; const z2 = z1 + 0.08; s.box(-r2, -r2, z2, r2, r2, z2 + 0.17, plain(C.red)); for (const f of WINS) win(s, f, (f[0] === '-' ? -1 : 1) * r2, 0, z2 + 0.06, 0.12, 0.07, { c: '#d9a83a' }); top = roof(s, -r2, -r2, r2, r2, z2 + 0.17, 0.24, { kind: 'hip', c: C.yellow, oh: 0.085, lv: 5 }); } finial(s, 0, 0, top - 0.01, 0.9, g ? gold() : plain('#4c4e4a'));
  { const x = q - 0.09; s.cyl(x, x, 0.035, H, H + 0.13, iron()); s.ell(x, x, H + 0.155, 0.035, 0.035, 0.045, plain('#ff9d2e')); A.glow = [x, x, H + 0.17]; } for (const a of [-0.1, 0.1]) lampion(s, a, at(0.36) + 0.03, 0.42, 0.026); A.flag = [0, 0, top + 0.06]; return A;
}

// ---------- belegwerkplaats (2x2, 3 niveaus) ----------
// een grote open hal; 2 een kar met vuurpijlen en buskruit; 3 een drakenkanon van brons, een tweede dak en vaandels.
function workshop(s, st, L0) {
  const L = L0 + 2; const g = L0 >= 3; K.ground(s, -0.98, -0.98, 0.98, 0.98, '#ab9468'); const h = 0.52; const x1 = 0.3; const y1 = 0.0; s.box(-0.95, -0.95, 0, x1 + 0.04, y1 + 0.04, 0.06, marble('#b9b4a8'));
  let top = shed(s, -0.92, -0.92, x1, y1, 0.06, h, L, { n: 3, back: ['-y', '-x'], rh: g ? 0.2 : 0.42, kind: g ? 'hip' : 'xie', c: col(L), oh: 0.12 }); win(s, '-x', -0.92, -0.5, 0.2, 0.2, 0.14); win(s, '-y', -0.92, -0.3, 0.2, 0.2, 0.14); win(s, '-y', -0.92, -0.7, 0.2, 0.14, 0.14);
  if (g) { const z = h + 0.12; s.box(-0.72, -0.74, z, 0.1, -0.18, z + 0.2, plain(C.redD)); for (const a of [-0.52, -0.31, -0.1]) win(s, '+y', -0.18, a, z + 0.06, 0.16, 0.09); for (const a of [-0.58, -0.34]) { win(s, '+x', 0.1, a, z + 0.06, 0.16, 0.09); win(s, '-x', -0.72, a, z + 0.06, 0.16, 0.09); } win(s, '-y', -0.74, -0.3, z + 0.06, 0.3, 0.09); beams(s, -0.72, -0.74, 0.1, -0.18, z + 0.18, z + 0.24, 5, { dg: false }); top = roof(s, -0.72, -0.74, 0.1, -0.18, z + 0.25, 0.32, { kind: 'xie', c: C.green, oh: 0.11, lv: 5 }); }
  // in de hal: een ram in aanbouw, balken en een werkbank
  s.hcyl('x', -0.56, 0.2, 0.06, -0.8, 0.0, K.mat.logs('#8a5f38')); for (const x of [-0.7, -0.14]) for (const d of [-0.11, 0.11]) s.hcyl('y', x, 0.13, 0.07, -0.56 + d - 0.012, -0.56 + d + 0.012, wood('#6b3a22')); s.box(-0.8, -0.2, 0.06, -0.4, -0.08, 0.2, wood('#8a5a34')); K.planks(s, -0.6, -0.14, 2);
  figCatapult(K.figXf(s, 0.6, -0.5, 1.05), { team: C.red }, 'idle', 0); K.logPile(s, -0.68, 0.36, 3); K.planks(s, -0.68, 0.62, 5); K.fig(s, -0.2, 0.26, { body: '#6a4a34', hat: '#d9b45a', weapon: 'tool', tool: 'axe' }, 'atk', 3);
  K.hoist(s, 0.44, 0.12, 0.72, 'crate', 1);
  if (L0 >= 2) { rocketCart(s, 0.3, 0.62, g); for (const [x, y] of [[-0.3, 0.72], [-0.2, 0.8], [-0.32, 0.86]]) { K.barrel(s, x, y); s.cyl(x, y, 0.047, 0.055, 0.08, plain(C.red)); } K.fig(s, 0.02, 0.5, { body: '#4a5a6a', look: 'firelancer', armor: true, team: C.red, weapon: 'spear' }); }
  if (g) dragonCannon(s, 0.68, 0.36);
  K.fenceLine(s, 0.95, -0.2, 0.95, 0.95, 0.16, C.redD); K.fenceLine(s, -0.95, 0.95, -0.5, 0.95, 0.16, C.redD); K.fenceLine(s, 0.1, 0.95, 0.95, 0.95, 0.16, C.redD); if (L0 >= 2) banner(s, -0.86, 0.14, 0.72); if (g) { banner(s, 0.86, 0.72, 0.72); lampion(s, 0.36, 0.06, 0.44, 0.034); lampion(s, -0.32, 0.12, 0.44, 0.034); }
  return { flag: K.flagPole(s, -0.31, -0.46, top - 0.06, 0.34) };
}
function dragonCannon(s, x, y) { const bz = iron('#a8803a'); for (const d of [-0.09, 0.09]) { s.hcyl('y', x - 0.04, 0.085, 0.085, y + d - 0.014, y + d + 0.014, wood('#6b3a22')); s.hcyl('y', x - 0.04, 0.085, 0.025, y + d - 0.02, y + d + 0.02, gold()); } s.rcone([x - 0.16, y, 0.13], [x + 0.14, y, 0.2], 0.055, 0.04, bz); s.ell(x + 0.16, y, 0.205, 0.055, 0.05, 0.05, bz); s.ell(x + 0.2, y, 0.222, 0.035, 0.036, 0.018, bz); s.ell(x + 0.195, y, 0.186, 0.032, 0.034, 0.014, bz); s.ell(x + 0.19, y, 0.204, 0.03, 0.026, 0.012, dark()); for (const d of [-0.026, 0.026]) { s.rcone([x + 0.13, y + d, 0.24], [x + 0.06, y + d * 1.6, 0.29], 0.013, 0.004, gold()); s.ell(x + 0.175, y + d, 0.235, 0.01, 0.01, 0.01, plain('#f3ecd8')); } }

// ---------- molen (1x1): windmolen met jonkzeilen ----------
// Een staande as met een ring van matten zeilen, zoals aan de Chinese kust: 1 zes rieten matten; 2 acht zeilen en een maalsteen; 3 een
// huisje met pannen; 4 rode zeilen en een goot; 5 goud.
function mill(s, st, L) {
  const g = L >= 5; s.cyl(0, 0, 0.475, 0, 0.012, L >= 3 ? { k: 'stone', c: rgb('#a5a095'), row: 0.07, bw: 0.09 } : dirt()); const cx = 0.06; const cy = 0.02; const R = [0, 0.3, 0.33, 0.34, 0.35, 0.36][L]; const z0 = 0.3; const z1 = [0, 0.78, 0.86, 0.92, 0.98, 1.04][L]; const n = L === 1 ? 6 : 8; const wm = wood('#7a5230');
  s.cyl(cx, cy, 0.022, 0, z1 + 0.05, wm); s.cyl(cx, cy, 0.15, 0, 0.09, { ...K.mat.stone('#a5a095'), rd: 1 }); s.cyl(cx, cy, 0.125, 0.09, 0.15, { ...K.mat.stone('#c4beb0'), rd: 1 }); s.cyl(cx, cy, 0.2, 0.0, 0.05, { ...K.mat.stone('#8d8a83'), rd: 1 }); s.cap([cx, cy, 0.17], [cx + 0.17, cy + 0.12, 0.17], 0.012, wm);
  const sm = { k: 'cloth', c: rgb(L <= 1 ? '#c2a566' : g ? '#c23a26' : L >= 4 ? '#b5442e' : '#e6dcc0'), c2: rgb(L <= 1 ? '#a88a4e' : g ? '#a82a1c' : L >= 4 ? '#9a3424' : '#d2c5a2'), vert: true, sw: 0.055 };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.2; const x = cx + Math.cos(a) * R; const y = cy + Math.sin(a) * R; const b = a + 0.95; s.cap([x, y, z0 - 0.02], [x, y, z1 + 0.02], 0.008, wm); for (const z of [z0, z1]) s.cap([cx, cy, z], [x, y, z], 0.0085, wm);
    turned(s, x, y, b, -0.03, -0.004, z0 + 0.03, 0.125, 0.004, z1 - 0.03, sm); for (let j = 0; j <= 5; j++) { const z = z0 + 0.03 + ((z1 - z0 - 0.06) * j) / 5; s.cap([x - Math.cos(b) * 0.035, y - Math.sin(b) * 0.035, z], [x + Math.cos(b) * 0.13, y + Math.sin(b) * 0.13, z], 0.005, bamboo('#8a6a3a')); }
    const a2 = ((i + 1) / n) * Math.PI * 2 + 0.2; for (const z of [z0, z1]) s.cap([x, y, z], [cx + Math.cos(a2) * R, cy + Math.sin(a2) * R, z], 0.007, wm);
  }
  finial(s, cx, cy, z1 + 0.05, 0.8, g ? gold() : plain(C.red)); if (g) s.box(cx - 0.004, cy, z1 + 0.09, cx + 0.004, cy + 0.12, z1 + 0.16, { k: 'cloth', c: rgb('#e0a62a') });
  for (const [x, y] of [[-0.42, 0.42], [0.45, -0.42]]) if (L >= 2) s.cap([x, y, 0], [cx, cy, z1 + 0.04], 0.004, plain('#a8916a'));
  if (L >= 3) { s.box(-0.47, -0.47, 0, -0.16, -0.22, 0.24, brick()); win(s, '+y', -0.22, -0.31, 0.08, 0.1, 0.1); win(s, '-y', -0.47, -0.31, 0.08, 0.1, 0.1); win(s, '-x', -0.47, -0.34, 0.08, 0.1, 0.1); roof(s, -0.47, -0.47, -0.16, -0.22, 0.24, 0.16, { kind: 'hard', c: L >= 4 ? C.green : C.grey, lv: g ? 5 : 2, oh: 0.045, side: brick(), rr: 0.011 }); }
  K.sacks(s, -0.36, 0.2); if (L >= 2) { s.cyl(0.3, 0.38, 0.045, 0, 0.07, wood('#b08a4a')); s.ell(0.3, 0.38, 0.07, 0.04, 0.04, 0.03, plain('#ece2c4')); } if (L >= 4) lampion(s, -0.16, -0.18, 0.22, 0.024); if (L <= 2) K.fig(s, -0.2, 0.34, { body: '#6a7a4a', hat: '#d9b45a' }); if (g) lantern(s, -0.1, 0.44, 0.3);
  return {};
}


// ---------- poorten en plein ----------
// rondboogpoort in een muur: omlijsting, donkere doorgang en eventueel rode deuren
function archway(s, f, c, a, z, w, h, o = {}) {
  const X = f[1] === 'x'; const sg = f[0] === '-' ? -1 : 1; const ax = X ? 'x' : 'y'; const q = (d) => (sg > 0 ? [c - 0.006, c + d] : [c - d, c + 0.006]); const r = w / 2; const zc = z + h - r;
  const [p0, p1] = q(0.014); s.hcyl(ax, a, zc, r + 0.032, p0, p1, plain(o.rim || '#cfcabd')); pane(s, f, c, a - r - 0.032, a + r + 0.032, z, zc, plain(o.rim || '#cfcabd'), 0.014);
  const [r0, r1] = q(0.02); s.hcyl(ax, a, zc, r, r0, r1, plain(o.c || '#241a15')); pane(s, f, c, a - r, a + r, z, zc, plain(o.c || '#241a15'), 0.02);
  if (o.doors) { pane(s, f, c, a - r + 0.004, a - 0.004, z, zc + r * 0.2, plain(C.red), 0.026); pane(s, f, c, a + 0.004, a + r - 0.004, z, zc + r * 0.2, plain(C.red), 0.026); if (o.g) for (const da of [-0.32, -0.14, 0.14, 0.32]) for (const dz of [0.2, 0.42, 0.64]) pane(s, f, c, a + da * w - 0.006, a + da * w + 0.006, z + dz * h - 0.006, z + dz * h + 0.006, gold(), 0.031); }
}
// erepoort (paifang): zuilen, beschilderde balken en drie daken; langs x, op y
function paifang(s, x, y, W, h, L, o = {}) {
  const g = L >= 5; const c = o.c || (L >= 4 ? C.green : L >= 3 ? '#4f7a66' : C.grey); const xs = [-W / 2, -W * 0.21, W * 0.21, W / 2]; const pm = o.pm || plain(C.red);
  xs.forEach((d, i) => { const hh = i === 0 || i === 3 ? h * 0.72 : h; s.box(x + d - 0.04, y - 0.055, 0, x + d + 0.04, y + 0.055, 0.1, marble()); s.box(x + d - 0.034, y - 0.035, 0.1, x + d + 0.034, y + 0.035, 0.13, marble('#d5d0c2')); s.cyl(x + d, y, 0.024, 0.1, hh, pm); });
  const beam = (a0, a1, z0, z1) => { s.box(x + a0, y - 0.02, z0, x + a1, y + 0.02, z1, L >= 3 ? fr('fret', z0, z1, 14, g ? '#23598c' : '#2a6b5a', g ? '#f0dca0' : '#e2c25a', '#c83a28') : plain(C.redD)); };
  beam(xs[0], xs[1], h * 0.52, h * 0.62); beam(xs[2], xs[3], h * 0.52, h * 0.62); beam(xs[1], xs[2], h * 0.66, h * 0.76); beam(xs[1], xs[2], h * 0.9, h);
  s.box(x + xs[1] + 0.03, y - 0.012, h * 0.76, x + xs[2] - 0.03, y + 0.012, h * 0.9, plain('#1f2f4a')); for (const sy of [1, -1]) s.box(x - W * 0.13, sy > 0 ? y + 0.01 : y - 0.018, h * 0.78, x + W * 0.13, sy > 0 ? y + 0.018 : y - 0.01, h * 0.885, fr('cloud', h * 0.78, h * 0.885, 8, '#23406a', '#e2b33c', '#e2b33c', { g: 1 }));
  if (L >= 3) for (const [a0, a1, z] of [[xs[0], xs[1], h * 0.66], [xs[2], xs[3], h * 0.66], [xs[1], xs[2], h * 1.0]]) s.box(x + a0 - 0.02, y - 0.04, z, x + a1 + 0.02, y + 0.04, z + 0.05, fr('dougong', z, z + 0.05, 12, C.redD, '#3f8f74', '#e2c25a', { re: 0.9 }));
  const q = L >= 3 ? 0.05 : 0; for (const [a0, a1, z] of [[xs[0], xs[1], h * 0.66], [xs[2], xs[3], h * 0.66]]) roof(s, x + a0 - 0.02, y - 0.04, x + a1 + 0.02, y + 0.04, z + q, 0.11, { kind: 'xie', along: 'x', c, oh: 0.055, lv: g ? 5 : 2, rr: 0.01 });
  return roof(s, x + xs[1] - 0.02, y - 0.05, x + xs[2] + 0.02, y + 0.05, h + q, 0.16, { kind: 'xie', along: 'x', c: o.c2 || c, oh: 0.07, lv: g ? 5 : 2, rr: 0.011 });
}
// bronzen wierookvat op drie poten (ding), met een dakje en een pluim
function censer(s, x, y, k = 1, g = false) { const m = g ? gold() : iron('#7a6a44'); s.box(x - 0.09 * k, y - 0.09 * k, 0, x + 0.09 * k, y + 0.09 * k, 0.03, marble()); for (const a of [0.5, 2.6, 4.7]) s.cap([x + Math.cos(a) * 0.05 * k, y + Math.sin(a) * 0.05 * k, 0.03], [x + Math.cos(a) * 0.04 * k, y + Math.sin(a) * 0.04 * k, 0.1 * k], 0.011 * k, m); s.ell(x, y, 0.13 * k, 0.07 * k, 0.07 * k, 0.05 * k, m); s.cyl(x, y, 0.075 * k, 0.15 * k, 0.165 * k, m); for (const d of [-0.07, 0.07]) s.box(x + d * k - 0.008, y - 0.012, 0.15 * k, x + d * k + 0.008, y + 0.012, 0.21 * k, m); s.cyl(x, y, 0.06 * k, 0.163 * k, 0.17 * k, plain('#d9702a')); return [x, y, 0.2 * k]; }

// ---------- stadscentrum (2x2): poorttoren van een keizerlijke stad ----------
// 1 een hal met een rieten dak op een lemen verhoog; 2 een bakstenen voet met een boogpoort en een zaal erboven; 3 twee verdiepingen met
// groene pannen; 4 drie daken en twee hoektorens; 5 keizerlijk geel, beschilderde balken, stenen leeuwen en goud.
function tc(s, st, L) {
  const g = L >= 5; const c = [0, 0, C.grey, C.green, C.green, C.yellow][L];
  if (L === 1) {
    K.ground(s, -0.98, -0.98, 0.98, 0.98, '#bfa474'); batter(s, -0.84, -0.84, 0.6, 0.36, 0, 0.17, 0.04, 0.04, earth()); steps(s, '+y', 0.33, -0.3, 0.04, 0.17, 0.2, 4, { m: K.mat.stone('#a5a095') }); s.box(-0.68, -0.68, 0.17, 0.44, 0.08, 0.5, earth('#c4a074', 0.17)); for (let i = 0; i <= 5; i++) { const x = -0.7 + i * 0.232; s.cyl(x, 0.2, 0.02, 0.17, 0.5, wood('#6b4a2c')); } s.box(-0.72, 0.18, 0.47, 0.48, 0.22, 0.51, wood('#6b4a2c'));
    door(s, '+y', 0.08, -0.13, 0.17, 0.18, 0.26, 1); for (const a of [-0.48, 0.24]) win(s, '+y', 0.08, a, 0.27, 0.16, 0.12, { c: '#6b4a2c' }); for (const a of [-0.48, -0.14]) { win(s, '+x', 0.44, a, 0.27, 0.16, 0.12, { c: '#6b4a2c' }); win(s, '-x', -0.68, a, 0.27, 0.16, 0.12, { c: '#6b4a2c' }); } for (const a of [-0.4, 0.14]) win(s, '-y', -0.68, a, 0.27, 0.16, 0.12, { c: '#6b4a2c' });
    const top = roof(s, -0.7, -0.7, 0.46, 0.22, 0.51, 0.5, { kind: 'xie', m: K.mat.thatch(), lv: 1, oh: 0.13, eave: '#6b4a2c', rr: 0.024, rm: K.mat.thatch(), side: wood('#7a5230'), up: 0.5 });
    for (let i = 0; i < 14; i++) { const a = -0.9 + i * 0.13; if (Math.abs(a + 0.1) > 0.18) { s.cyl(a, 0.93, 0.03, 0, 0.24, bamboo('#8a6a3e')); s.cone(a, 0.93, 0.03, 0.24, 0.29, wood('#b08a56')); } s.cyl(0.93, a, 0.03, 0, 0.24, bamboo('#8a6a3e')); s.cone(0.93, a, 0.03, 0.24, 0.29, wood('#b08a56')); }
    K.sacks(s, 0.72, 0.5); urn(s, 0.74, 0.1, 1.4); urn(s, 0.74, 0.24, 1.2, '#8c5a3a'); K.fig(s, 0.2, 0.62, { body: '#4a6a8a', hat: '#d9b45a' }, 'walk', 2); drum(s, 0.76, -0.4, 0.22, 0.13, 0.14, 'y'); return { flag: K.flagPole(s, -0.12, -0.24, top - 0.06, 0.4) };
  }
  K.paving(s, -0.99, -0.99, 0.99, 0.99, '#b8b1a4', 0.014); const H = [0, 0, 0.42, 0.48, 0.52, 0.54][L]; const B = 0.8; const oy = -0.08; const bm = brick(g ? '#98948c' : C.brick);
  batter(s, -B, -B + oy - 0.06, B, B + oy - 0.06, 0, H, 0.06, 0.06, bm); batter(s, -B - 0.025, -B + oy - 0.085, B + 0.025, B + oy - 0.035, 0, 0.1, 0.012, 0.012, marble('#c6c1b4')); const T = B - 0.06; const y0 = -T + oy - 0.06; const y1 = T + oy - 0.06; s.box(-T - 0.02, y0 - 0.02, H - 0.03, T + 0.02, y1 + 0.02, H + 0.015, marble('#c6c1b4'));
  if (L >= 4) s.box(-T - 0.012, y0 - 0.012, H - 0.11, T + 0.012, y1 + 0.012, H - 0.03, fr(g ? 'cloud' : 'fret', H - 0.11, H - 0.03, g ? 7 : 13, g ? '#23598c' : '#2a6b5a', g ? '#f0dca0' : '#e2c25a', '#c83a28'));
  archway(s, '+y', B + oy - 0.06 - 0.028, 0, 0, 0.3, 0.36, { doors: true, g: L >= 4 }); archway(s, '-y', -(B - oy + 0.06 - 0.028), 0, 0, 0.3, 0.36, { doors: true }); archway(s, '+x', B - 0.028, oy - 0.06, 0, 0.26, 0.32, { doors: L >= 4 }); archway(s, '-x', -(B - 0.028), oy - 0.06, 0, 0.26, 0.32, {});
  // kantelen of een leuning op de voet
  if (L <= 3) { for (let i = 0; i < 9; i++) { const a = -T + 0.06 + (i * (2 * T - 0.12)) / 8; const w = 0.055; for (const [f, q] of [[0, y0 + 0.018], [0, y1 - 0.018], [1, -T + 0.018], [1, T - 0.018]]) { const b = f ? [q - 0.018, oy - 0.06 + a - w, q + 0.018, oy - 0.06 + a + w] : [a - w, q - 0.018, a + w, q + 0.018]; s.box(b[0], b[1], H + 0.01, b[2], b[3], H + 0.1, bm); } } } else terrace(s, -T, y0, T, y1, H - 0.02, H + 0.02, { g, h: 0.08, step: 0.16 });
  // de zaal: 2 één dak, 3 twee, 4-5 drie daken
  const cy = oy - 0.06; let z = H + 0.03; let k = 0.52; const tiers = L - 1 > 3 ? 3 : L - 1; let top = 0;
  for (let i = 0; i < tiers; i++) {
    const last = i === tiers - 1; const hh = i === 0 ? 0.36 : 0.25; const ky = k * 0.86; const r = i === 0 ? 0.022 : 0.017; s.box(-k + 0.05, cy - ky + 0.05, z, k - 0.05, cy + ky - 0.05, z + hh, L === 2 ? plaster(C.white, z) : plain(C.redD));
    const n = i === 0 ? 5 : 4; for (let j = 0; j <= n; j++) for (const q of [-1, 1]) { const a = -1 + (2 * j) / n; post(s, a * (k - 0.01), cy + q * (ky - 0.01), z, z + hh, r); if (j && j < n) post(s, q * (k - 0.01), cy + a * (ky - 0.01), z, z + hh, r); }
    const zw = z + hh - 0.1; screens(s, '+y', cy + ky - 0.05, -k + 0.07, k - 0.07, z, zw, n); screens(s, '+x', k - 0.05, cy - ky + 0.07, cy + ky - 0.07, z, zw, n); screens(s, '-y', cy - ky + 0.05, -k + 0.07, k - 0.07, z, zw, n); screens(s, '-x', -k + 0.05, cy - ky + 0.07, cy + ky - 0.07, z, zw, n);
    beams(s, -k, cy - ky, k, cy + ky, z + hh - 0.09, z + hh, Math.max(3, L)); const zr = z + hh + 0.018;
    if (last) top = roof(s, -k, cy - ky, k, cy + ky, zr, 0.42, { kind: 'xie', c, oh: 0.13, lv: L, side: g ? fr('cloud', zr + 0.12, zr + 0.34, 5, C.redD, '#e2b33c', '#e2b33c', { g: 1 }) : undefined }); else { roof(s, -k, cy - ky, k, cy + ky, zr, 0.24, { kind: 'hip', c, oh: 0.13, lv: Math.min(3, L) }); z = zr + 0.12; k *= 0.76; }
  }
  if (L >= 4) for (const x of [-T + 0.12, T - 0.12]) { const y = y1 - 0.12; const q = 0.09; const z0 = H + 0.02; s.box(x - q, y - q, z0, x + q, y + q, z0 + 0.24, plaster(C.white, z0)); quad(x - q - 0.01, y - q - 0.01, x + q + 0.01, y + q + 0.01, (a, b) => s.cyl(a, b, 0.013, z0, z0 + 0.24, plain(C.red))); win(s, '+y', y + q, x, z0 + 0.07, 0.1, 0.09); win(s, '+x', x + q, y, z0 + 0.07, 0.1, 0.09); beams(s, x - q, y - q, x + q, y + q, z0 + 0.19, z0 + 0.24, L, { dg: false }); const t2 = roof(s, x - q, y - q, x + q, y + q, z0 + 0.25, 0.2, { kind: 'hip', c, oh: 0.07, lv: g ? 5 : 2, rr: 0.011 }); finial(s, x, y, t2 - 0.01, 0.8, g ? gold() : plain('#2a4a3a')); }
  for (const x of [-0.25, 0.25]) { lampion(s, x, B + oy - 0.01, 0.4, 0.036); if (L >= 3) lion(s, x, 0.86, L >= 4 ? 1.05 : 0.9, g); } if (L >= 4) { banner(s, -0.72, 0.86, 0.74); banner(s, 0.6, 0.86, 0.74); } K.fig(s, L >= 3 ? 0.44 : 0.3, 0.86, { body: '#7a3a2a', armor: true, helmet: '#8e959f', weapon: 'spear', team: C.red });
  return { flag: K.flagPole(s, 0, cy, top - 0.06, 0.34) };
}

// ---------- Adelshof (2x2, 3 niveaus): paleis zoals in de Verboden Stad ----------
// 1 een terras van marmer, een zaal met rode zuilen en een geel dak; 2 twee terrassen, een dubbel dak, de Gouden Beek met een brug;
// 3 drie terrassen, bronzen kraanvogels, zijpaviljoens, draken van goud op de nok en leeuwen.
function crane(s, x, y, m) { s.cyl(x, y, 0.035, 0, 0.03, marble()); s.cap([x, y, 0.03], [x, y, 0.11], 0.005, m); s.rcone([x - 0.03, y, 0.12], [x + 0.03, y, 0.14], 0.012, 0.022, m); s.rcone([x + 0.035, y, 0.15], [x + 0.045, y, 0.22], 0.01, 0.006, m); s.rcone([x + 0.045, y, 0.22], [x + 0.085, y, 0.215], 0.011, 0.003, m); }
function court(s, st, L) {
  const g = L >= 3; K.paving(s, -0.99, -0.99, 0.99, 0.99, '#c2baac', 0.012); const c = C.yellow; const n = L; let z = 0; const h = 0.085; const gx = 0.17;
  for (let i = 0; i < n; i++) { const e = 0.92 - i * 0.075; const yf = 0.36 - i * 0.075; terrace(s, -e, -0.95 + i * 0.05, e, yf, z, z + h, { g, h: 0.06, step: 0.15, gaps: [['+y', -gx, gx]] }); z += h; }
  steps(s, '+y', 0.36 - (n - 1) * 0.075, -gx + 0.02, gx - 0.02, z, 0.2 + (n - 1) * 0.1, 3 + n * 2, { drake: 0.05 });
  // de troonzaal
  const X = 0.68; const y0 = -0.8; const y1 = 0.0; const hh = 0.38; const zb = z; s.box(-X - 0.03, y0 - 0.03, zb, X + 0.03, y1 + 0.03, zb + 0.02, marble()); const z0 = zb + 0.02; s.box(-X + 0.04, y0 + 0.04, z0, X - 0.04, y1 - 0.1, z0 + hh, plain('#9a2a1c')); const nb = 7;
  for (let i = 0; i <= nb; i++) { const x = -X + (2 * X * i) / nb; post(s, x, y1 - 0.01, z0, z0 + hh, 0.021); s.cyl(x, y0 + 0.012, 0.018, z0, z0 + hh, plain(C.red)); } for (const y of [-0.6, -0.4, -0.2]) for (const x of [-X + 0.01, X - 0.01]) post(s, x, y, z0, z0 + hh, 0.02);
  screens(s, '+y', y1 - 0.1, -X + 0.06, X - 0.06, z0, z0 + hh - 0.1, nb, { c: g ? '#b8862a' : undefined }); screens(s, '+x', X - 0.04, y0 + 0.08, y1 - 0.12, z0, z0 + hh - 0.1, 4); screens(s, '-x', -X + 0.04, y0 + 0.08, y1 - 0.12, z0, z0 + hh - 0.1, 4); screens(s, '-y', y0 + 0.04, -X + 0.06, X - 0.06, z0, z0 + hh - 0.1, nb);
  beams(s, -X, y0, X, y1, z0 + hh - 0.095, z0 + hh, 5, { n: 12 }); let zr = z0 + hh + 0.018; let top;
  if (L === 1) top = roof(s, -X, y0, X, y1, zr, 0.42, { kind: 'xie', c, oh: 0.13, lv: 3 });
  else { roof(s, -X, y0, X, y1, zr, 0.3, { kind: 'hip', c, oh: 0.13, lv: 3 }); const a = 0.13; zr += 0.13; s.box(-X + a, y0 + a, zr - 0.06, X - a, y1 - a, zr + 0.11, plain(C.redD)); beams(s, -X + a, y0 + a, X - a, y1 - a, zr + 0.02, zr + 0.115, 5, { n: 12 }); s.box(-0.12, y1 - a - 0.004, zr + 0.02, 0.12, y1 - a + 0.05, zr + 0.11, plain('#1f3a6a')); s.box(-0.09, y1 - a + 0.05, zr + 0.035, 0.09, y1 - a + 0.056, zr + 0.095, fr('cloud', zr + 0.035, zr + 0.095, 11, '#1f3a6a', '#e2b33c', '#e2b33c', { g: 1 })); top = roof(s, -X + a, y0 + a, X - a, y1 - a, zr + 0.13, 0.4, { kind: L >= 3 ? 'hip' : 'xie', c, oh: 0.14, lv: L >= 3 ? 5 : 3 }); }
  // voorplein: beek met een marmeren brug, wachters, edellieden
  if (L >= 2) { for (const [a0, a1] of [[-0.97, -0.17], [0.17, 0.97]]) { s.box(a0, 0.68, 0.0, a1, 0.8, 0.02, { k: 'water' }); for (const y of [0.665, 0.815]) s.box(a0, y - 0.012, 0, a1, y + 0.012, 0.05, marble()); } s.box(-0.17, 0.64, 0, 0.17, 0.84, 0.035, marble()); for (const x of [-0.17, 0.17]) { s.box(x - 0.012, 0.63, 0, x + 0.012, 0.85, 0.09, marble('#f1eee6')); for (const y of [0.64, 0.74, 0.84]) s.ell(x, y, 0.105, 0.015, 0.015, 0.018, g ? gold() : marble()); } }
  const gd = { body: '#8a2a20', armor: true, helmet: '#c9a24a', weapon: 'spear', team: C.red }; for (const x of [-0.3, 0.3]) K.fig(s, x, L >= 2 ? 0.92 : 0.62, gd); K.fig(s, 0.04, L >= 2 ? 0.92 : 0.8, { body: '#c08a2a', look: 'noble', team: C.red }, 'walk', 2);
  for (const x of [-0.28, 0.28]) lion(s, x, 0.55, L >= 3 ? 1.1 : 0.95, L >= 2);
  if (L >= 2) { for (const x of [-0.6, 0.6]) censer(s, x, 0.52, 0.85, true); pine(s, -0.86, 0.52, 0.8); pine(s, 0.86, 0.52, 0.8); } else { for (const [x, y] of [[-0.75, 0.7], [0.75, 0.7]]) { plum(s, x, y, 0.62); } porcelain(s, -0.5, 0.62, 1.4); porcelain(s, 0.5, 0.62, 1.4); }
  if (L >= 3) { for (const x of [-0.44, 0.44]) crane(K.figXf(s, x, 0.56, 1.05), 0, 0, gold()); for (const x of [-0.83, 0.83]) { const y = 0.05; const zz = 0; s.box(x - 0.11, y - 0.11, zz, x + 0.11, y + 0.11, 0.2, marble()); quad(x - 0.09, y - 0.09, x + 0.09, y + 0.09, (a, b) => s.cyl(a, b, 0.013, 0.2, 0.42, plain(C.red))); beams(s, x - 0.09, y - 0.09, x + 0.09, y + 0.09, 0.37, 0.42, 5, { dg: false }); drum(s, x, y, 0.3, 0.05, 0.08, 'y', true); const t2 = roof(s, x - 0.09, y - 0.09, x + 0.09, y + 0.09, 0.43, 0.2, { kind: 'hip', c, oh: 0.07, lv: 5, rr: 0.011 }); finial(s, x, y, t2 - 0.01, 0.8); } }
  if (L >= 2) { banner(s, -0.62, 0.9, 0.62); banner(s, 0.52, 0.9, 0.62); } else for (const x of [-0.94, 0.94]) lantern(s, x, 0.9, 0.36);
  return { flag: K.flagPole(s, 0, (y0 + y1) / 2, top - 0.05, 0.3), glow: L >= 3 ? [0, -0.4, top + 0.02] : undefined };
}

// ---------- kathedraal (3x3, ontworpen op -1..1): tempel met een porseleinen pagode ----------
// 1 een zaal en een bakstenen pagode van drie verdiepingen; 2 vijf verdiepingen van wit en groen porselein, okergele muren met een poort;
// 3 zeven verdiepingen met een gouden spits en belletjes, een gouden Boeddha en een klokkenpaviljoen.
function buddha(s0, x, y, k) { const s = K.figXf(s0, x, y, k); const m = gold(); s.cyl(0, 0, 0.17, 0, 0.05, marble()); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; s.ell(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.062, 0.036, 0.036, 0.024, plain('#cf8a90')); } s.cyl(0, 0, 0.13, 0.05, 0.095, m); s.skin([{ a: [-0.085, 0.045, 0.125], b: [0.07, 0.085, 0.12], ra: 0.036, rb: 0.03 }, { a: [0.085, 0.045, 0.125], b: [-0.07, 0.085, 0.12], ra: 0.036, rb: 0.03 }, { a: [0, 0, 0.13], b: [0, -0.005, 0.24], ra: 0.066, rb: 0.056 }, { a: [-0.06, 0, 0.245], b: [-0.085, 0.03, 0.17], ra: 0.026, rb: 0.021 }, { a: [0.06, 0, 0.245], b: [0.085, 0.03, 0.17], ra: 0.026, rb: 0.021 }, { a: [-0.085, 0.03, 0.17], b: [-0.01, 0.085, 0.145], ra: 0.021, rb: 0.017 }, { a: [0.085, 0.03, 0.17], b: [0.01, 0.085, 0.145], ra: 0.021, rb: 0.017 }, { a: [0, 0.002, 0.27], b: [0, 0.006, 0.335], ra: 0.027, rb: 0.038 }], m, 0.02); s.ell(0, 0, 0.385, 0.018, 0.018, 0.018, plain('#2a4a8a')); s.hcyl('y', 0, 0.33, 0.085, -0.045, -0.035, m); s.hcyl('y', 0, 0.33, 0.07, -0.036, -0.032, plain(C.redD)); }
function pagoda(s, x, y, n, r, z, L) {
  const wm = L === 1 ? { ...brick('#b8a68a') } : { ...plaster('#f2f0ea', 0) }; const c = L === 1 ? C.grey : L === 2 ? C.green : C.green; const N = 8; const rot = Math.PI / 8; prism(s, x, y, N, r + 0.09, r + 0.09, z, z + 0.05, marble(), rot); prism(s, x, y, N, r + 0.05, r + 0.05, z + 0.05, z + 0.08, marble(), rot); z += 0.08; let top = z;
  for (let i = 0; i < n; i++) {
    const q = r * (1 - 0.075 * i); const h = 0.13 - i * 0.004; prism(s, x, y, N, q, q * 0.985, z, z + h, wm, rot); const cs = 1 / Math.cos(Math.PI / 8); for (let j = 0; j < N; j++) { const a = rot + ((j + 0.5) / N) * 6.2832; s.cyl(x + Math.cos(a) * q * cs, y + Math.sin(a) * q * cs, 0.0095, z, z + h, plain(L === 1 ? '#8a6a4a' : C.red)); }
    for (const f of WINS) { const sg = f[0] === '-' ? -1 : 1; const X = f[1] === 'x'; const cc = (X ? x : y) + sg * q; pane(s, f, cc, (X ? y : x) - 0.04, (X ? y : x) + 0.04, z + 0.012, z + h * 0.86, { k: 'win', sh: 2, wc: rgb(L === 1 ? '#b8a68a' : '#f2f0ea'), frame: rgb(L === 1 ? '#d5c6a8' : L >= 3 ? '#d9a83a' : '#2f8257') }, 0.01); }
    prism(s, x, y, N, q + 0.02, q + 0.02, z + h - 0.022, z + h, fr('dougong', z + h - 0.022, z + h, 14, C.redD, L >= 3 ? '#e2b33c' : '#3f8f74', '#e2c25a'), rot); top = octRoof(s, x, y, q + 0.105, q * 0.9, z + h, 0.075, tile(i === n - 1 && L >= 3 ? C.yellow : c), { rm: plain(L === 1 ? '#474a45' : '#1f5a3c'), bell: L >= 3, rr: 0.007, up: 0.7 }); z = top - 0.012;
  }
  const q = r * (1 - 0.075 * n); octRoof(s, x, y, q + 0.03, 0.02, z - 0.01, 0.13, tile(L >= 3 ? C.yellow : c), { rm: plain(L === 1 ? '#474a45' : '#1f5a3c'), rr: 0.007, up: 0 }); z += 0.11; const m = L >= 3 ? gold() : iron('#6a5f4a'); s.cyl(x, y, 0.009, z, z + 0.26, m); const nr = L >= 3 ? 6 : 4; for (let i = 0; i < nr; i++) s.cyl(x, y, 0.036 - i * 0.0035, z + 0.03 + i * 0.03, z + 0.043 + i * 0.03, m); s.ell(x, y, z + 0.27, 0.017, 0.017, 0.02, m); return z + 0.28;
}
function cathedral(s, st, L) {
  const g = L >= 3; K.paving(s, -0.99, -0.99, 0.99, 0.99, '#bdb6a8', 0.01); const A = {}; const wall = plaster('#d79a35', 0); const c = L === 1 ? C.grey : L === 2 ? C.green : C.yellow;
  const wh = 0.13; const E = 0.95; const W = (a, b, d, e) => { s.box(Math.min(a, d) - 0.014, Math.min(b, e) - 0.014, 0, Math.max(a, d) + 0.014, Math.max(b, e) + 0.014, wh, L === 1 ? brick() : wall); s.gable(Math.min(a, d) - 0.014, Math.min(b, e) - 0.014, Math.max(a, d) + 0.014, Math.max(b, e) + 0.014, wh, 0.024, Math.abs(d - a) > Math.abs(e - b) ? 'x' : 'y', tile(L === 1 ? C.grey : C.green), 0.014); };
  W(-E, -E, E, -E); W(-E, -E, -E, E); W(E, -E, E, E); W(-E, E, -0.38, E); W(0.14, E, E, E); pagoda(s, -0.48, -0.46, [0, 3, 5, 7][L], [0, 0.23, 0.24, 0.25][L], 0.01, L);
  // hoofdzaal rechts achteraan, naar het plein gericht
  { const x0 = 0.02; const x1 = 0.8; const y0 = -0.8; const y1 = -0.26; terrace(s, x0 - 0.06, y0 - 0.06, x1 + 0.06, y1 + 0.09, 0, 0.05, { h: 0.035, step: 0.12, g, rail: L >= 2, gaps: [['+y', 0.3, 0.52]] }); steps(s, '+y', y1 + 0.09, 0.31, 0.51, 0.05, 0.09, 3, { drake: g ? 0.03 : 0 });
    if (L <= 1) hall(s, x0, y0, x1, y1, 0.05, 0.27, 3, { n: 5, porch: 0.08, c, rh: 0.23, oh: 0.09, bh: 0.045, r: 0.013, lv: 2, wall: plaster('#d79a35', 0) });
    else { hall(s, x0, y0, x1, y1, 0.05, 0.25, 4, { n: 5, porch: 0.08, c, rh: 0.15, kind: 'hip', oh: 0.09, bh: 0.045, r: 0.013, lv: 2, wall: plaster('#d79a35', 0) }); const a = 0.1; s.box(x0 + a, y0 + a, 0.3, x1 - a, y1 - a, 0.42, plain(C.redD)); beams(s, x0 + a, y0 + a, x1 - a, y1 - a, 0.375, 0.425, 5, { n: 14 }); roof(s, x0 + a, y0 + a, x1 - a, y1 - a, 0.435, 0.23, { kind: 'xie', c, oh: 0.09, lv: g ? 5 : 3, rr: 0.012 }); } }
  // poort (shanmen) in de voormuur
  { const x0 = -0.36; const x1 = 0.12; s.box(x0, E - 0.09, 0, x1, E + 0.03, 0.2, L === 1 ? brick() : plaster('#b8402c')); for (const [a, w, h] of [[-0.12, 0.13, 0.14], [-0.28, 0.07, 0.1], [0.04, 0.07, 0.1]]) for (const f of ['+y', '-y']) pane(s, f, f === '+y' ? E + 0.03 : E - 0.09, a - w / 2, a + w / 2, 0.01, h, { k: 'door', sh: 2, c: rgb(L === 1 ? '#5a3a22' : '#7e1f16'), wc: rgb(L === 1 ? '#8b8882' : '#b8402c'), frame: rgb('#e6dfcf') }, 0.012); beams(s, x0, E - 0.09, x1, E + 0.03, 0.17, 0.205, 4, { dg: false }); roof(s, x0, E - 0.09, x1, E + 0.03, 0.21, 0.12, { kind: 'xie', along: 'x', c, oh: 0.05, lv: g ? 5 : 2, rr: 0.01 }); for (const x of [-0.36, 0.12]) lion(s, x + (x < 0 ? -0.05 : 0.05), E + 0.0 + 0.005, 0.5, g); }
  const ck = censer(s, 0.38, 0.12, 0.72, g); A.glow = [ck[0], ck[1], 0.17]; A.smoke = [ck[0], ck[1], 0.2]; const monk = (x, y, m, f, b) => K.fig(s, x, y, { body: b || '#d9822a', leg: '#a8602a', look: 'priest', weapon: 'staff' }, m, f); K.fig(s, -0.04, 0.5, { body: '#d9822a', leg: '#a8602a' }, 'walk', 2); monk(-0.2, 0.34, 'walk', 5, '#c9702a'); if (L >= 2) K.fig(s, 0.24, 0.42, { body: '#c9702a', leg: '#a8602a' }, 'idle', 0);
  // ginkgo's met geel blad en dennen
  const ginkgo = (px, py, k) => { const q = K.figXf(s, px, py, 1.75 * k); q.cap([0, 0, 0], [0.01, 0, 0.3], 0.017, bamboo('#7a5a3a')); for (const [dx, dy, dz] of [[0.09, 0.05, 0.3], [-0.08, 0.05, 0.31], [0, -0.09, 0.32]]) q.cap([0.005, 0, 0.2], [dx, dy, dz], 0.009, bamboo('#7a5a3a')); for (const [dx, dy, dz, r] of [[0, 0, 0.47, 0.13], [0.1, 0.06, 0.37, 0.1], [-0.1, 0.06, 0.38, 0.1], [0.01, -0.11, 0.39, 0.1], [0.06, 0.1, 0.32, 0.07], [-0.03, 0.03, 0.36, 0.11]]) tuft(q, dx, dy, dz, r, ['#a87c1c', '#d9a62c', '#f0cf5a'], dx * 31 + dy * 17 + 3); };
  ginkgo(0.82, 0.08, 0.72); ginkgo(-0.8, 0.12, 1.0); if (L >= 2) { pine(K.figXf(s, -0.78, 0.6, 1), 0, 0, 1); }
  if (L >= 2) { // klokkenpaviljoen
    const x = 0.66; const y = 0.6; const q = 0.12; s.box(x - q - 0.03, y - q - 0.03, 0, x + q + 0.03, y + q + 0.03, 0.09, brick()); quad(x - q, y - q, x + q, y + q, (a, b) => s.cyl(a, b, 0.013, 0.09, 0.26, plain(C.red))); beams(s, x - q, y - q, x + q, y + q, 0.225, 0.262, 5, { dg: false }); const bz = g ? gold() : iron('#6f7a4e'); s.frustum(x, y, 0.062, 0.048, 0.125, 0.19, bz); s.ell(x, y, 0.19, 0.048, 0.048, 0.022, bz, 0.19); const t2 = roof(s, x - q, y - q, x + q, y + q, 0.27, 0.15, { kind: 'hip', c, oh: 0.07, lv: g ? 5 : 2, rr: 0.01 }); finial(s, x, y, t2 - 0.01, 0.7, g ? gold() : plain('#2a4a3a')); }
  if (g) { buddha(s, -0.5, 0.42, 2.0); for (const [x, y] of [[-0.22, 0.66], [0.12, 0.66]]) lantern(K.figXf(s, x, y, 1), 0, 0, 0.42, 1.1); }
  return A;
}

// ---------- monument (ontworpen op -2..2): de Tempel van de Hemel ----------
// 1 een rond altaar; 2 twee terrassen en een ronde zaal met één blauw dak; 3 drie terrassen, twee daken; 4 drie daken en marmeren
// hemelpoorten; 5 goud, een drakentrap, wierookvaten en dennen.
function ringTerrace(s, r, z0, z1, L, g) { const m = { ...marble(), rd: 1 }; s.cyl(0, 0, r, z0, z1, m); s.cyl(0, 0, r + 0.022, z1 - 0.028, z1, { ...marble('#f1eee6'), rd: 1 }); s.cyl(0, 0, r + 0.022, z0, z0 + 0.03, m); const n = Math.round(r * 20); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.2832; const c = Math.cos(a); const q = Math.sin(a); if (Math.min(Math.abs(c), Math.abs(q)) * r < 0.27) continue; const x = c * (r - 0.03); const y = q * (r - 0.03); s.box(x - 0.017, y - 0.017, z1, x + 0.017, y + 0.017, z1 + 0.115, plain('#f4f1ea')); s.ell(x, y, z1 + 0.13, 0.02, 0.02, 0.024, g ? gold() : plain('#f4f1ea')); const b = ((i + 1.5) / n) * 6.2832; if (Math.min(Math.abs(Math.cos(b)), Math.abs(Math.sin(b))) * r >= 0.27) s.cap([x, y, z1 + 0.07], [Math.cos(b) * (r - 0.03), Math.sin(b) * (r - 0.03), z1 + 0.07], 0.012, plain('#f4f1ea')); } }
function skyGate(s, f, c, L) { // hemelpoort (lingxingmen): twee marmeren zuilen met wolkenvleugels en een balk
  const P = (a, q, z) => (f[1] === 'x' ? [c + q, a, z] : [a, c + q, z]); const m = plain('#efece3'); for (const a of [-0.24, 0.24]) { const p = P(a - 0.035, -0.035, 0); const r = P(a + 0.035, 0.035, 0.78); s.box(p[0], p[1], 0, r[0], r[1], 0.78, m); const w0 = P(a - 0.1, -0.012, 0.62); const w1 = P(a + 0.1, 0.012, 0.68); s.box(w0[0], w0[1], 0.62, w1[0], w1[1], 0.68, m); const e = P(a, 0, 0); s.ell(e[0], e[1], 0.81, 0.045, 0.045, 0.05, L >= 5 ? gold() : m); } const b0 = P(-0.24, -0.022, 0); const b1 = P(0.24, 0.022, 0); s.box(b0[0], b0[1], 0.5, b1[0], b1[1], 0.6, fr('cloud', 0.5, 0.6, 5, '#dcd7ca', '#2a5a9c', '#2a5a9c'));
}
function monument(s, st, L) {
  const g = L >= 5; K.paving(s, -1.98, -1.98, 1.98, 1.98, '#b9b2a4', 0.02); const blue = tile('#2a56a4'); const nT = Math.min(3, L); const R = L === 1 ? [1.45] : L === 2 ? [1.6, 1.25] : [1.7, 1.38, 1.08]; let z = 0; const h = 0.17;
  for (let i = 0; i < nT; i++) { ringTerrace(s, R[i], z, z + h, L, g); z += h; }
  for (const f of WINS) { const sg = f[0] === '-' ? -1 : 1; steps(s, f, sg * (R[nT - 1] - 0.06), -0.2, 0.2, z, R[0] - R[nT - 1] + 0.3, 3 + nT * 2, { drake: L >= 3 ? 0.06 : 0 }); }
  // ronde zaal: rode zuilen, panelen met traliewerk, beschilderde banden
  const lat = (z0, z1, n = 9) => fr('fret', z0, z1, n, C.redD, '#d8b86a', '#c8402c'); let top; const drumM = (r, z0, z1) => { s.cyl(0, 0, r, z0, z1, plain(C.redD)); }; const band = (r, z0, z1) => { s.cyl(0, 0, r, z0, z0 + (z1 - z0) * 0.5, { ...fr('cloud', z0, z0 + (z1 - z0) * 0.5, 6, '#1f5a8a', '#f0dca0', '#2f8a6a'), rd: 1 }); s.cyl(0, 0, r + 0.03, z0 + (z1 - z0) * 0.5, z1, { ...fr('dougong', z0 + (z1 - z0) * 0.5, z1, 9, '#17426a', g ? '#e2b33c' : '#3f8f74', '#e2c25a', { re: 0.9 }), rd: 1 }); };
  const body = (r, z0, z1, n) => { drumM(r - 0.05, z0, z1); s.cyl(0, 0, r - 0.03, z0 + (z1 - z0) * 0.12, z1 - 0.12, { ...lat(z0 + (z1 - z0) * 0.12, z1 - 0.12, 8), rd: 1 }); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.2832; const x = Math.cos(a) * r; const y = Math.sin(a) * r; s.cyl(x, y, 0.045, z0, z0 + 0.03, marble()); s.cyl(x, y, 0.032, z0, z1, plain(C.red)); if (g) { s.cyl(x, y, 0.034, z1 - 0.2, z1 - 0.13, gold()); } } for (const f of WINS) { const c = (f[0] === '-' ? -1 : 1) * (r - 0.02); pane(s, f, c, -0.11, -0.005, z0, z0 + (z1 - z0) * 0.62, paper(C.red), 0.03); pane(s, f, c, 0.005, 0.11, z0, z0 + (z1 - z0) * 0.62, paper(C.red), 0.03); } band(r + 0.02, z1 - 0.12, z1); };
  if (L === 1) { // altaar met een klein rond heiligdom
    s.cyl(0, 0, 0.62, z, z + 0.05, marble()); body(0.4, z + 0.05, z + 0.5, 8); top = roundRoof(s, 0, 0, 0.56, z + 0.51, 0.42, blue, '#d9a83a'); finial(s, 0, 0, top, 1.5, gold()); for (const [x, y] of [[-0.8, 0.8], [0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) censer(K.figXf(s, x, y, 1.1), 0, 0, 1); }
  else {
    const n = L >= 4 ? 3 : L - 1; const r0 = 0.72; s.cyl(0, 0, r0 + 0.12, z, z + 0.045, marble()); z += 0.045; body(r0, z, z + 0.5, 12); z += 0.51; const col2 = tile(L >= 5 ? '#24509e' : '#2a56a4');
    for (let i = 0; i < n; i++) { const last = i === n - 1; const r = r0 * [1, 0.72, 0.48][i]; const up = r0 * [0.72, 0.48, 0][i]; const hh = last ? 0.52 : 0.24; roundRoof(s, 0, 0, r + 0.2, z, last ? hh : hh * 1.9, col2, '#d9a83a'); if (g) s.cyl(0, 0, r + 0.196, z + 0.002, z + 0.016, gold()); if (last) { top = z + hh; break; } z += hh - 0.02; s.cyl(0, 0, up, z - 0.12, z + 0.12, plain(C.redD)); s.cyl(0, 0, up + 0.006, z - 0.06, z + 0.05, { ...lat(z - 0.06, z + 0.05, 9), rd: 1 }); band(up + 0.016, z + 0.05, z + 0.15); z += 0.16; }
    s.cyl(0, 0, 0.07, top - 0.05, top + 0.02, gold()); s.ell(0, 0, top + 0.1, 0.09, 0.09, 0.1, gold()); s.cone(0, 0, 0.035, top + 0.17, top + 0.28, gold()); top += 0.2;
  }
  if (L >= 3) { // rode muur met blauwe pannen
    const E = 1.92; const w = (x0, y0, x1, y1) => { s.box(x0, y0, 0, x1, y1, 0.22, plaster('#a83a28')); s.gable(x0, y0, x1, y1, 0.22, 0.05, x1 - x0 > y1 - y0 ? 'x' : 'y', blue, 0.025); }; for (const c of [-E, E]) for (const [a, b] of [[-E, -0.34], [0.34, E]]) { w(a, c - 0.03, b, c + 0.03); w(c - 0.03, a, c + 0.03, b); } if (L >= 4) for (const f of WINS) skyGate(s, f, (f[0] === '-' ? -1 : 1) * E, L); }
  if (L >= 2) for (const [x, y] of [[-1.6, 1.6], [1.6, 1.6], [1.6, -1.6], [-1.6, -1.6]]) { pine(K.figXf(s, x, y, 1), 0, 0, L >= 4 ? 1.25 : 1); } if (L >= 4) for (const [x, y] of [[-1.62, 1.12], [1.12, 1.62], [1.62, -1.12], [-1.12, -1.62], [1.62, 1.12], [-1.12, 1.62]]) censer(K.figXf(s, x, y, 1.25), 0, 0, 1, g);
  K.fig(s, 0.5, 1.72, { body: '#c08a2a', look: 'priest', weapon: 'staff' }, 'walk', 2); if (L >= 3) { K.fig(s, 0.72, 1.75, { body: '#2a5a9c' }, 'walk', 4); K.fig(s, 1.78, 0.5, { body: '#a82a1c' }, 'walk', 6); } if (g) for (const [x, y, f] of [[-0.5, 1.72, 'y'], [0.32, 1.72, 'y'], [1.72, -0.5, 'x'], [1.72, 0.32, 'x']]) lion(K.figXf(s, x, y, 1.5), 0, 0, 1, true, f);
  return { glow: [0, 0, top] };
}

// ---------- gildehuis (2x2, 5 niveaus): huis van de zijdekooplui ----------
// 1 een zaal met een houten erepoort; 2 droogrekken met geverfde zijde; 3 een tweede verdieping met een galerij; 4 een zijhuis met een
// trapgevel, lampionnen; 5 goud, een grote munt boven de poort.
function silkRack(s, x, y, along, cols, h = 0.44, w = 0.5) { const P = (a, b, z) => (along === 'x' ? [x + a, y + b, z] : [x + b, y + a, z]); for (const a of [-w / 2, w / 2]) s.cap(P(a, 0, 0), P(a, 0, h + 0.02), 0.011, bamboo()); s.cap(P(-w / 2 - 0.04, 0, h), P(w / 2 + 0.04, 0, h), 0.009, bamboo()); const n = cols.length; const q = (w - 0.06) / n; cols.forEach((c, i) => { const a = -w / 2 + 0.03 + i * q; const p = P(a + 0.008, -0.006, 0); const r = P(a + q - 0.008, 0.006, 0); s.box(p[0], p[1], 0.05 + (i % 2) * 0.03, r[0], r[1], h + 0.008, { k: 'cloth', c: rgb(c) }); }); }
function guild(s, st, L) {
  const g = L >= 5; K.paving(s, -0.98, -0.98, 0.98, 0.98, L >= 3 ? '#b8b1a4' : '#aaa294', 0.012); const c = L >= 4 ? C.green : L >= 3 ? '#4f7a66' : C.grey; const x0 = -0.92; const x1 = 0.28; const y0 = -0.92; const y1 = -0.2; let top;
  terrace(s, x0 - 0.04, y0 - 0.04, x1 + 0.04, y1 + 0.05, 0, 0.08, { rail: false, m: marble('#c6c1b4') }); steps(s, '+y', y1 + 0.05, -0.46, -0.18, 0.08, 0.1, 3, { m: marble('#c6c1b4') });
  top = hall(s, x0, y0, x1, y1, 0.08, 0.5, Math.max(3, L), { n: 5, porch: 0.12, c, kind: L >= 3 ? 'hip' : 'xie', rh: L >= 3 ? 0.2 : 0.4, oh: 0.12, lv: L >= 3 ? 2 : L + 1, dado: 0.08 });
  if (L >= 3) { const a = 0.12; const z = 0.62; s.box(x0 + a - 0.06, y0 + a - 0.06, z, x1 - a + 0.06, y1 - a + 0.06, z + 0.022, wood(C.redD)); for (const [f, q] of [[0, y1 - a + 0.054], [0, y0 + a - 0.054], [1, x1 - a + 0.054], [1, x0 + a - 0.054]]) { const b = f ? [q - 0.006, y0 + a - 0.06, q + 0.006, y1 - a + 0.06] : [x0 + a - 0.06, q - 0.006, x1 - a + 0.06, q + 0.006]; s.box(b[0], b[1], z + 0.022, b[2], b[3], z + 0.095, fr('fret', z + 0.022, z + 0.095, 13, g ? '#b8862a' : '#2a6b5a', '#c8402c', '#e2c25a')); } top = hall(s, x0 + a, y0 + a, x1 - a, y1 - a, z + 0.02, z + 0.36, L, { n: 4, c, rh: 0.36, oh: 0.12 }); }
  s.box(-0.48, y1 - 0.006, 0.4, -0.16, y1 + 0.022, 0.485, plain('#1f2f4a')); s.box(-0.455, y1 + 0.02, 0.413, -0.185, y1 + 0.027, 0.472, fr('cloud', 0.413, 0.472, 10, '#1f2f4a', '#e2b33c', '#e2b33c', { g: 1 }));
  const pt = paifang(s, -0.12, 0.76, 1.0, [0, 0.46, 0.5, 0.56, 0.6, 0.62][L], L); if (g) { const zc = pt + 0.06; s.hcyl('y', -0.12, zc, 0.085, 0.748, 0.772, gold()); s.box(-0.15, 0.744, zc - 0.03, -0.09, 0.776, zc + 0.03, plain('#7e1f16')); }
  const sc = ['#c8362a', '#e0a62a', '#2f6fb0', '#3f8f5a', '#8a4a9a', '#e6dcc4']; if (L >= 2) silkRack(s, 0.72, 0.1, 'y', sc.slice(0, 5), 0.46, 0.62); if (L >= 3) silkRack(s, 0.56, 0.14, 'y', [sc[4], sc[0], sc[5], sc[2]], 0.42, 0.5);
  if (L >= 4) { const a0 = 0.4; const a1 = 0.9; s.box(a0, -0.92, 0, a1, -0.38, 0.46, plaster('#f3efe6', 0)); roof(s, a0, -0.92, a1, -0.38, 0.46, 0.22, { kind: 'hard', along: 'y', oh: 0.05, lv: 1, side: plaster('#f3efe6', 0), c: C.grey }); s.box(a0 - 0.02, -0.39, 0, a1 + 0.02, -0.36, 0.5, plaster('#f3efe6', 0)); stepGable(s, a0, a1, -0.375, 0.46, 0.78, 3, g); stepGable(s, a0, a1, -0.925, 0.46, 0.78, 3, g); door(s, '+y', -0.36, 0.65, 0, 0.16, 0.26, L); for (const x of [0.49, 0.81]) win(s, '+y', -0.36, x, 0.16, 0.09, 0.11, { c: '#4c4a46' }); for (const y of [-0.78, -0.55]) win(s, '+x', a1, y, 0.16, 0.12, 0.12, { c: '#4c4a46' }); win(s, '-x', a0, -0.65, 0.16, 0.12, 0.12, { c: '#4c4a46' }); win(s, '-y', -0.94, 0.65, 0.16, 0.12, 0.12, { c: '#4c4a46' }); } else { K.crate(s, 0.5, -0.7, 0.08); K.crate(s, 0.7, -0.66, 0.07); K.crate(s, 0.6, -0.62, 0.05); urn(s, 0.52, -0.42, 1.5); urn(s, 0.66, -0.42, 1.3, '#8c5a3a'); K.sacks(s, 0.8, -0.44); }
  table(s, -0.66, 0.32, 0); K.fig(s, -0.72, 0.46, { body: '#2f6fb0' }); K.fig(s, -0.1, 0.3, { body: '#a82a1c', hat: '#d9b45a' }, 'walk', 3); if (L >= 2) { table(s, 0.26, 0.42, 1); K.fig(s, 0.12, 0.54, { body: '#3f8f5a', skin: 1 }); } K.cart(s, -0.72, 0.62, L >= 3 ? 'crates' : 'sacks');
  if (L >= 3) for (const x of [-0.8, -0.56, -0.08, 0.16]) lampion(s, x, y1 + 0.06, 0.46, 0.034); if (L >= 4) for (const x of [-0.62, -0.33, 0.09, 0.38]) lampion(s, x, 0.76 + 0.045, 0.3, 0.03); if (g) { lion(s, -0.46, 0.9, 1, true); lion(s, 0.22, 0.9, 1, true); lantern(s, 0.86, 0.72, 0.42, 1.1); }
  return { flag: K.flagPole(s, -0.32, -0.56, top - 0.06, 0.32), glow: g ? [-0.12, 0.76, pt + 0.06] : undefined };
}
function stepGable(s, x0, x1, y, z0, z1, n, g) { const t = 0.022; const L = x1 - x0; const dz = (z1 - z0) / n; for (let i = 0; i < n; i++) { const q = ((L * i) / (2 * n)) * 0.92; const zt = z0 + dz * (i + 1); s.box(x0 + q - 0.02, y - t, z0 + dz * i - 0.01, x1 - q + 0.02, y + t, zt, plaster('#f3efe6', 0)); s.gable(x0 + q - 0.03, y - t, x1 - q + 0.03, y + t, zt, 0.026, 'x', tile('#474a4c'), 0.015); for (const [e, sg] of [[x0 + q - 0.036, -1], [x1 - q + 0.036, 1]]) s.rcone([e, y, zt + 0.018], [e + sg * 0.022, y, zt + 0.048], 0.011, 0.005, g ? gold() : plain('#3b3e40')); } }

// ---------- academie (2x2, 3 niveaus): tuin van de geleerden ----------
// 1 een bibliotheekpaviljoen aan een lotusvijver; 2 een verdieping erbij, een zigzagbrug en een maanpoort; 3 een sterrenwacht met een armillairsfeer.
function ringOf(s, c, r, u, v, rad, m, n = 14) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; const b = ((i + 1) / n) * 6.2832; const P = (t) => [0, 1, 2].map((k) => c[k] + (u[k] * Math.cos(t) + v[k] * Math.sin(t)) * r); s.cap(P(a), P(b), rad, m); } }
function armillary(s, x, y, z, r, m) { s.cyl(x, y, r * 0.75, z, z + 0.03, marble()); for (const a of [0.6, 2.7, 4.8]) s.cap([x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, z + 0.03], [x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, z + r * 0.75], 0.011, m); const c = [x, y, z + r * 1.35]; ringOf(s, c, r, [1, 0, 0], [0, 1, 0], 0.01, m); ringOf(s, c, r * 0.97, [0.707, -0.707, 0], [0, 0, 1], 0.009, m); ringOf(s, c, r * 0.9, [0.8, 0.3, 0.5], [-0.3, 0.9, -0.1], 0.0075, m); s.ell(c[0], c[1], c[2], r * 0.22, r * 0.22, r * 0.22, plain('#2a5a9c')); }
function academy(s, st, L0, v = 0) {
  const L = L0 + 2; const g = L0 >= 3; K.ground(s, -0.98, -0.98, 0.98, 0.98, '#8d9a55'); s.box(-0.96, -0.94, 0.004, 0.3, 0.06, 0.016, { k: 'stone', c: rgb('#b8b1a4'), row: 0.07, bw: 0.1 }); const c = L >= 4 ? C.green : '#4f7a66';
  const x0 = -0.84; const x1 = -0.06; const y0 = -0.82; const y1 = -0.16; terrace(s, x0 - 0.06, y0 - 0.06, x1 + 0.06, y1 + 0.08, 0, 0.08, { h: 0.06, step: 0.14, g, gaps: [['+y', -0.56, -0.34]] }); steps(s, '+y', y1 + 0.08, -0.55, -0.35, 0.08, 0.1, 3);
  let top = hall(s, x0, y0, x1, y1, 0.08, 0.46, L, { n: 3, porch: 0.09, c, kind: L0 >= 2 ? 'hip' : 'xie', rh: L0 >= 2 ? 0.2 : 0.38, lv: L0 >= 2 ? 2 : 3 }); if (L0 >= 2) { const a = 0.11; const z = 0.57; s.box(x0 + a - 0.05, y0 + a - 0.05, z, x1 - a + 0.05, y1 - a + 0.05, z + 0.02, wood(C.redD)); top = hall(s, x0 + a, y0 + a, x1 - a, y1 - a, z + 0.02, z + 0.33, L, { n: 3, c, rh: 0.34, kind: g ? 'hip' : 'xie' }); if (g) finial(s, (x0 + x1) / 2, (y0 + y1) / 2, top - 0.02, 1.1); }
  // lotusvijver met een zigzagbrug
  s.cyl(0.28, 0.5, 0.4, 0, 0.03, { ...K.mat.rock('#a29d90') }); s.cyl(0.28, 0.5, 0.37, 0.02, 0.034, { k: 'water' }); s.cyl(-0.12, 0.58, 0.27, 0, 0.03, { ...K.mat.rock('#a29d90') }); s.cyl(-0.12, 0.58, 0.245, 0.02, 0.034, { k: 'water' });
  for (const [x, y, q] of [[0.44, 0.66, 0], [0.5, 0.34, 1], [0.16, 0.72, 1], [-0.22, 0.68, 0], [0.38, 0.78, 0]]) { s.cyl(x, y, 0.04, 0.034, 0.039, plain('#5f9a4a')); s.cyl(x + 0.05, y - 0.03, 0.03, 0.034, 0.039, plain('#6fa654')); if (q) s.ell(x, y, 0.055, 0.02, 0.02, 0.02, plain('#e89ab0')); }
  if (L0 >= 2) { const br = (a, b, d, e) => { s.box(a, b, 0.055, d, e, 0.075, marble()); }; br(0.24, 0.1, 0.36, 0.42); br(0.24, 0.42, 0.62, 0.54); br(0.5, 0.42, 0.62, 0.92); for (const [x, y] of [[0.24, 0.12], [0.36, 0.12], [0.24, 0.27], [0.36, 0.27], [0.24, 0.42], [0.36, 0.42], [0.24, 0.54], [0.43, 0.54], [0.5, 0.42], [0.62, 0.42], [0.5, 0.68], [0.62, 0.55], [0.62, 0.7], [0.5, 0.86], [0.62, 0.86]]) { s.box(x - 0.01, y - 0.01, 0.03, x + 0.01, y + 0.01, 0.14, plain(C.red)); s.ell(x, y, 0.148, 0.012, 0.012, 0.012, g ? gold() : plain(C.red)); } s.box(0.237, 0.1, 0.11, 0.243, 0.54, 0.12, plain(C.red)); s.box(0.357, 0.1, 0.11, 0.363, 0.42, 0.12, plain(C.red)); s.box(0.617, 0.42, 0.11, 0.623, 0.9, 0.12, plain(C.red)); s.box(0.497, 0.54, 0.11, 0.503, 0.9, 0.12, plain(C.red)); s.box(0.36, 0.417, 0.11, 0.62, 0.423, 0.12, plain(C.red)); s.box(0.24, 0.537, 0.11, 0.5, 0.543, 0.12, plain(C.red));
    wallCap(s, -0.95, 0.95, 0.3, 0.95, 0.24); wallCap(s, -0.95, 0.2, -0.95, 0.95, 0.24); moonGate(s, '+y', 0.95, -0.55, 0.13, 0.105, { c: '#4a6a3a' }); } else K.fenceLine(s, -0.95, 0.95, 0.0, 0.95, 0.12, '#8a7a42');
  // sterrenwacht
  if (g) { const x = 0.62; const y = -0.52; batter(s, x - 0.32, y - 0.34, x + 0.32, y + 0.34, 0, 0.5, 0.045, 0.045, brick()); s.box(x - 0.29, y - 0.31, 0.47, x + 0.29, y + 0.31, 0.51, marble('#c6c1b4')); for (let i = 0; i < 6; i++) s.box(x - 0.32 + i * 0.09, y + 0.3, 0, x - 0.23 + i * 0.09, y + 0.4, 0.51 - (5 - i) * 0.083, brick('#98948c')); for (let i = 0; i < 5; i++) { const a = -0.24 + i * 0.12; for (const [p, q] of [[x + a, y - 0.29], [x + 0.27, y + a], [x - 0.27, y + a]]) s.box(p - 0.035, q - 0.018, 0.51, p + 0.035, q + 0.018, 0.58, brick()); } armillary(s, x - 0.02, y - 0.02, 0.51, 0.2, gold()); s.cyl(x + 0.17, y + 0.2, 0.035, 0.51, 0.6, marble()); s.cyl(x + 0.17, y + 0.2, 0.05, 0.6, 0.612, iron('#7a6a44')); archway(s, '+x', x + 0.3, y, 0, 0.16, 0.24, { doors: true }); }
  else { const x = 0.62; const y = -0.55; s.box(x - 0.2, y - 0.2, 0, x + 0.2, y + 0.2, 0.05, marble()); quad(x - 0.16, y - 0.16, x + 0.16, y + 0.16, (a, b) => post(s, a, b, 0.05, 0.38, 0.016)); beams(s, x - 0.17, y - 0.17, x + 0.17, y + 0.17, 0.33, 0.38, L, { dg: false }); s.cyl(x, y, 0.05, 0.05, 0.13, marble()); for (const d of [-0.1, 0.1]) s.cyl(x + d, y, 0.025, 0.05, 0.1, marble()); const t2 = roof(s, x - 0.17, y - 0.17, x + 0.17, y + 0.17, 0.39, 0.26, { kind: 'hip', c, oh: 0.1, lv: 2 }); finial(s, x, y, t2 - 0.01, 0.9, plain('#2a4a3a')); }
  bambooGrove(s, -0.72, 0.62, 9, 0.62, 0.12); bambooGrove(s, 0.84, 0.05, 6, 0.55, 0.08); plum(s, 0.8, 0.74, 0.6); K.fig(s, -0.45, 0.24, { body: '#e6e0d0', leg: '#3a322a' }, 'walk', 2); K.fig(s, -0.22, 0.16, { body: '#4a5a7a', skin: 1 }); s.box(-0.02, 0.1, 0.09, 0.14, 0.2, 0.1, wood('#8a5a34')); for (const x of [0, 0.12]) s.box(x - 0.008, 0.12, 0, x + 0.008, 0.18, 0.09, wood('#6b4226')); s.box(0.03, 0.12, 0.1, 0.1, 0.18, 0.106, plain('#f4efe2'));
  if (v & 1) K.weaponRack(s, 0.36, -0.82, 0.24); if (v & 2) K.target(s, 0.9, 0.42); if (v & 4) { s.cyl(-0.88, 0.32, 0.01, 0, 0.3, wood('#5a3a22')); s.ell(-0.88, 0.32, 0.24, 0.045, 0.055, 0.08, iron('#6a6f76')); s.ell(-0.88, 0.32, 0.33, 0.04, 0.04, 0.03, iron('#8a9096')); } if (v & 8) dragonCannon(K.figXf(s, 0.78, 0.5, 0.8), 0, 0);
  return { flag: K.flagPole(s, (x0 + x1) / 2, (y0 + y1) / 2 - 0.02, top - (L0 >= 3 ? 0.02 : 0.06), 0.3), glow: g ? [0.6, -0.54, 0.78] : undefined };
}

// ---------- bouwloods (2x2, 3 niveaus): werf van de bouwmeesters ----------
// een toren in aanbouw met bamboestellingen, een pannenoven en stapels geglazuurde pannen; per niveau een verdieping meer.
function lodge(s, st, L0) {
  const L = L0 + 2; const g = L0 >= 3; K.ground(s, -0.98, -0.98, 0.98, 0.98, '#b89f70'); const cx = -0.36; const cy = -0.38; s.box(cx - 0.44, cy - 0.44, 0, cx + 0.44, cy + 0.44, 0.09, marble('#c6c1b4')); steps(s, '+y', cy + 0.44, cx - 0.14, cx + 0.14, 0.09, 0.1, 3, { m: marble('#c6c1b4') }); let z = 0.09; let k = 0.36; const n = L0;
  for (let i = 0; i < n; i++) { hall(s, cx - k, cy - k, cx + k, cy + k, z, z + 0.32, L, { n: 3, c: C.green, kind: 'hip', rh: 0.2, oh: 0.11, lv: 2 }); z += 0.32 + 0.12; k *= 0.8; }
  // de volgende verdieping: enkel het geraamte van balken en spanten
  const fm = wood('#c79a5e'); quad(cx - k, cy - k, cx + k, cy + k, (x, y) => s.cyl(x, y, 0.016, z - 0.03, z + 0.3, fm)); for (const q of [-k, k]) { s.box(cx + q - 0.013, cy - k, z + 0.27, cx + q + 0.013, cy + k, z + 0.3, fm); s.box(cx - k, cy + q - 0.013, z + 0.27, cx + k, cy + q + 0.013, z + 0.3, fm); } for (const [x, y] of [[-k, -k], [k, -k], [-k, k], [k, k], [0, k], [0, -k], [k, 0], [-k, 0]]) s.cap([cx + x * 1.1, cy + y * 1.1, z + 0.29], [cx, cy, z + 0.5], 0.011, fm); s.cyl(cx, cy, 0.016, z, z + 0.52, fm);
  hull(s, [[cx - k * 1.12, cy - k * 1.12, z + 0.31], [cx + k * 0.1, cy - k * 1.12, z + 0.31], [cx - k * 1.12, cy - k * 1.12, z + 0.295], [cx + k * 0.1, cy - k * 1.12, z + 0.295], [cx, cy, z + 0.52], [cx, cy, z + 0.5]], tile(C.green));
  // bamboestelling
  const R = 0.52; const zs = z + 0.32; const lv = [0.3, 0.62, 0.94, 1.26, 1.58].filter((q) => q < zs); for (const a of [-R, -R / 3, R / 3, R]) { for (const [x, y] of [[cx + a, cy + R], [cx + R, cy + a]]) s.cap([x, y, 0], [x, y, zs], 0.0095, bamboo()); } for (const q of lv) { s.cap([cx - R - 0.05, cy + R, q], [cx + R + 0.05, cy + R, q], 0.0085, bamboo()); s.cap([cx + R, cy - R - 0.05, q], [cx + R, cy + R + 0.05, q], 0.0085, bamboo()); } if (lv.length > 1) { const q = lv[lv.length - 1]; s.box(cx - R, cy + R - 0.07, q, cx + R, cy + R - 0.005, q + 0.014, { k: 'clap', c: rgb('#c2a468') }); s.box(cx + R - 0.07, cy - R, q, cx + R - 0.005, cy + R, q + 0.014, { k: 'clap', c: rgb('#c2a468') }); } s.cap([cx - R, cy + R + 0.01, 0.05], [cx + R / 3, cy + R + 0.01, zs * 0.6], 0.008, bamboo()); s.cap([cx + R + 0.01, cy + R, 0.05], [cx + R + 0.01, cy - R / 3, zs * 0.6], 0.008, bamboo());
  // pannenoven
  { const x = 0.68; const y = -0.62; s.cyl(x, y, 0.27, 0, 0.12, { ...brick('#a5795a'), rd: 1 }); s.ell(x, y, 0.12, 0.27, 0.27, 0.3, { ...brick('#a5795a') }, 0.12); s.cyl(x, y, 0.07, 0.36, 0.52, { ...brick('#8d7a68'), rd: 1 }); s.box(x - 0.1, y + 0.2, 0, x + 0.1, y + 0.31, 0.22, brick('#a5795a')); s.box(x - 0.05, y + 0.3, 0, x + 0.05, y + 0.316, 0.14, plain('#ff8a2a')); }
  // stapels pannen, balken en een steenhouwer
  const pile = (x, y, c, m = 3) => { for (let i = 0; i < m; i++) for (let j = 0; j < 4; j++) s.hcyl('y', x - 0.08 + j * 0.053, 0.022 + i * 0.036, 0.024, y - 0.08, y + 0.08, { k: 'plain', c: rgb(c), shiny: true }); }; pile(0.42, 0.42, C.green); pile(0.68, 0.36, L0 >= 2 ? C.yellow : C.green); if (L0 >= 2) pile(0.42, 0.66, '#2a56a4', 2); K.planks(s, -0.7, 0.5, 6); K.logPile(s, -0.7, 0.74, 3); K.blocks(s, 0.7, 0.72, L0 + 3, '#d9d4c6');
  K.fig(s, 0.16, 0.42, { body: '#6a4a34', hat: '#d9b45a', weapon: 'tool', tool: 'axe' }, 'atk', 3); K.fig(s, 0.0, 0.76, { body: '#4a6a7a', hat: '#d9b45a' }, 'walk', 2); if (L0 >= 2) { K.fig(s, 0.54, 0.62, { body: '#7a6a3a', weapon: 'tool', tool: 'pick', skin: 1 }, 'atk', 5); K.cart(s, -0.28, 0.72, 'stone'); K.hoist(s, 0.3, -0.14, 1.0, 'crate', -1); } if (g) { lion(s, 0.24, 0.86, 1.1); banner(s, 0.88, 0.0, 0.7); lantern(s, -0.9, 0.3, 0.4); }
  return { flag: K.flagPole(s, cx, cy, z + 0.46, 0.34), smoke: [0.68, -0.62, 0.56] };
}

// ---------- haven (1x1): waterdorp met paalwoningen ----------
// variant = de kant van het water; assen u en v van shore() in civkit.js. 1 een paalhut van bamboe met een sampan op de oever; 2 rood
// hout en pannen, lampions; 3 een stenen kade, een zigzagsteiger met rode leuningen en een theehuisje; 4 groene pannen, een bovenkamer
// en een erepoortje; 5 een verguld bovendak en een pagode van vijf verdiepingen als vuurtoren.
function harbor(s, st, L, variant = 0) {
  const h = shore(s, variant).as('chinese'); const g = L >= 5; const A = {}; const P = (u, v) => h.U(u, v); const c = L >= 4 ? C.green : C.grey; const bam = bamboo('#8a6a42'); const lac = plain(C.red);
  h.box(-0.48, -0.48, 0, 0.44, 0.48, 0.01, dirt('#b8a274')); if (L >= 3) { h.box(-0.48, -0.48, 0, 0.42, 0.48, 0.016, { k: 'stone', c: rgb('#b3aea2'), row: 0.08, bw: 0.1 }); h.box(0.4, -0.5, -0.14, 0.5, 0.5, 0.036, brick('#7d7a74')); h.box(0.386, -0.505, 0.03, 0.512, 0.505, 0.048, K.mat.stone('#c4bfb3')); }
  // paalwoning: vloer op palen, het terras hangt boven het water
  const zf = 0.13; const u0 = -0.42; const u1 = 0.08; const v0 = -0.44; const v1 = -0.06; const vm = (v0 + v1) / 2; const um = (u0 + u1) / 2; const zt = zf + 0.27; for (const u of [-0.42, -0.17, 0.08, 0.26]) for (const v of [v0 + 0.01, vm, v1 - 0.01]) h.cyl(u, v, 0.02, -0.06, zf, L >= 3 ? plain(C.redD) : bamboo('#6b4a30')); h.box(-0.46, v0 - 0.03, zf - 0.02, 0.3, v1 + 0.05, zf, h.deck('#a07a4e', 0.04));
  const b = h.R(u0, v0, u1, v1); s.box(b[0], b[1], zf, b[2], b[3], zt, L === 1 ? { k: 'wood', c: rgb('#b3a05a'), bw: 0.022 } : L <= 3 ? wood('#8a5a34') : plaster(C.white, zf)); if (L >= 2) for (const u of [u0, um, u1]) for (const v of [v0, v1]) h.cyl(u, v, 0.0145, zf, zt, lac); const wc = { c: L === 1 ? '#6b4a2c' : g ? '#d9a83a' : C.red };
  { const q = h.on('+u', u1, vm); door(s, q[0], q[1], q[2], zf, 0.13, 0.19, L); const q2 = h.on('-u', u0, vm); door(s, q2[0], q2[1], q2[2], zf, 0.11, 0.18, L); for (const n of ['+v', '-v']) for (const u of [um - 0.125, um + 0.125]) { const w = h.on(n, n[0] === '+' ? v1 : v0, u); win(s, w[0], w[1], w[2], zf + 0.08, 0.13, 0.1, wc); } }
  if (L >= 3) beams(s, b[0], b[1], b[2], b[3], zt - 0.05, zt, L, { dg: false }); const top = L === 1 ? roof(s, b[0], b[1], b[2], b[3], zt, 0.28, { kind: 'gable', along: h.al, m: K.mat.thatch(), side: wood('#8a6a42'), lv: 1, oh: 0.085, eave: '#6b4a2c', rr: 0.02, rm: K.mat.thatch() }) : roof(s, b[0], b[1], b[2], b[3], zt + 0.01, 0.28, { kind: L >= 3 ? 'xie' : 'gable', along: h.al, c, oh: 0.09, lv: L });
  if (L >= 4) { const [x, y] = P(um, vm); const z = zt + 0.17; const q = 0.105; s.box(x - q, y - q, z, x + q, y + q, z + 0.17, plain(C.redD)); for (const f of WINS) win(s, f, (f[1] === 'x' ? x : y) + (f[0] === '-' ? -q : q), f[1] === 'x' ? y : x, z + 0.065, 0.12, 0.08, { c: '#d9a83a' }); const t2 = roof(s, x - q, y - q, x + q, y + q, z + 0.17, 0.2, { kind: 'hip', c: g ? C.yellow : c, oh: 0.08, lv: L }); finial(s, x, y, t2 - 0.01, 0.85); } void top;
  // leuning rond het terras, lampions onder de dakrand
  if (L >= 2) { const rm = L >= 3 ? lac : bam; for (const v of [v0 - 0.025, v1 + 0.045]) { for (const u of [0.12, 0.29]) h.cyl(u, v, 0.009, zf, zf + 0.085, rm); h.cap([0.12, v, zf + 0.075], [0.29, v, zf + 0.075], 0.0065, rm); h.cap([0.12, v, zf + 0.042], [0.29, v, zf + 0.042], 0.005, rm); } for (const v of [v0 + 0.02, v1 - 0.02]) { const [x, y] = P(u1 + 0.085, v); lampion(s, x, y, zt - 0.005, 0.026); } }
  if (L <= 2) h.hull([[0.27, vm - 0.07, zf], [0.27, vm + 0.07, zf], [0.27, vm - 0.07, zf - 0.02], [0.27, vm + 0.07, zf - 0.02], [0.44, vm - 0.07, 0.0], [0.44, vm + 0.07, 0.0], [0.44, vm - 0.07, 0.02], [0.44, vm + 0.07, 0.02]], h.deck('#a07a4e')); else for (let i = 0; i < 3; i++) h.box(0.29, vm - 0.07, 0, 0.32 + i * 0.03, vm + 0.07, 0.105 - i * 0.032, K.mat.stone('#c4bfb3'));
  // voorkant: sampan en netten, later een theehuisje en vaten
  if (L <= 2) { h.boat('chinese', 0, -0.02, 0.24, 0.02, -0.1, 0.78, 0.03); for (const u of [-0.2, 0.16]) h.hcyl('v', u, 0.02, 0.02, 0.1, 0.38, bam); h.nets(-0.44, 0.04, -0.44, 0.42, 0.26, { post: bam, c: '#8f9a80', c2: '#4e574a' }); } else {
    const [x, y] = P(-0.2, 0.24); const q = 0.15; for (const [a, d] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) post(s, x + a * q, y + d * q, 0.016, 0.33, 0.014); s.box(x - q - 0.01, y - q - 0.01, 0.016, x + q + 0.01, y + q + 0.01, 0.04, K.mat.stone('#c4bfb3')); beams(s, x - q, y - q, x + q, y + q, 0.29, 0.33, L, { dg: false }); s.cyl(x, y, 0.014, 0.04, 0.11, K.mat.stone('#cfcabd')); s.cyl(x, y, 0.055, 0.105, 0.12, K.mat.stone('#dcd7ca')); for (const a of [0.4, 2.5, 4.6]) s.cyl(x + Math.cos(a) * 0.095, y + Math.sin(a) * 0.095, 0.023, 0.04, 0.085, plain('#2f62ad')); porcelain(s, x + 0.01, y, 0.42, 0.12); const t = roof(s, x - q, y - q, x + q, y + q, 0.34, 0.2, { kind: 'hip', c, oh: 0.075, lv: L }); finial(s, x, y, t - 0.01, 0.75, g ? gold() : K.mat.stone('#b9b4a8')); const [a1, a2] = P(-0.42, 0.44); if (L >= 4) banner(s, a1, a2, 0.62, '#2a5a9c', h.ac); else K.crate(s, a1, a2, 0.045);
    const [p1, p2] = P(0.12, 0.4); if (g) { porcelain(s, p1, p2, 1.1); const [p3, p4] = P(0.2, 0.43); porcelain(s, p3, p4, 0.85); } else { urn(s, p1, p2, 1); const [p3, p4] = P(0.2, 0.43); urn(s, p3, p4, 0.8, '#5a6a5a'); }
  }
  // steiger: recht van bamboe, vanaf 3 in zigzag (boze geesten lopen enkel rechtdoor) met rode leuningen
  const jl = [0, 1.12, 1.3, 1.44, 1.5, 1.42][L]; if (L <= 2) h.pier(L <= 1 ? 0.34 : 0.42, jl, { w: 0.1, c: '#a07a4e', post: bamboo('#6b4a30'), endH: 0.12 }); else {
    const seg = [[0.48, 0.8, -0.05], [0.72, 1.12, 0.05], [1.04, jl, -0.05]]; const w = 0.085; const z = 0.085; for (const [a, d, v] of seg) { h.box(a, v - w, z - 0.018, d, v + w, z, h.deck('#a9824f', 0.04)); for (const q of [-0.05, 0.05]) h.box(a, v + q - 0.012, z - 0.045, d - 0.01, v + q + 0.012, z - 0.018, wood('#5e4027')); }
    const rail = (a, d, v, H = 0.09) => { const n = Math.max(1, Math.round((d - a) / 0.15)); for (let i = 0; i <= n; i++) { const u = a + ((d - a) * i) / n; h.cyl(u, v, 0.0115, -0.12, z + H, plain(i % n ? C.red : C.redD)); h.ell(u, v, z + H + 0.008, 0.013, 0.013, 0.015, g ? gold() : lac); } for (const q of [0.035, 0.075]) h.cap([a, v, z + q], [d, v, z + q], 0.006, lac); }; rail(0.52, 0.8, -0.05 - w); rail(0.52, 0.72, -0.05 + w); rail(0.72, 1.12, 0.05 + w); rail(0.8, 1.04, 0.05 - w); rail(1.04, jl, -0.05 - w); rail(1.12, jl, -0.05 + w); if (!g) { const [x, y] = P(jl - 0.02, -0.05 - w); lantern(s, x, y, 0.4); }
  }
  // erepoortje aan het begin van de steiger
  if (L >= 4) { const u = 0.44; const w = 0.17; const H = 0.56; for (const sg of [-1, 1]) { h.cyl(u, sg * w - 0.02, 0.018, 0.03, H, lac); const [x, y] = P(u, sg * w - 0.02); s.box(x - 0.032, y - 0.032, 0.03, x + 0.032, y + 0.032, 0.075, marble()); } h.box(u - 0.014, -w - 0.02, H - 0.13, u + 0.014, w - 0.02, H - 0.1, lac); h.box(u - 0.012, -w + 0.0, H - 0.1, u + 0.012, w - 0.04, H - 0.035, g ? plain('#2a5a9c') : fr('fret', H - 0.1, H - 0.035, 15, '#2a6b5a', '#e2c25a', '#c83a28')); if (g) h.box(u - 0.014, -0.09, H - 0.09, u + 0.014, 0.05, H - 0.045, gold()); h.box(u - 0.02, -w - 0.05, H - 0.035, u + 0.02, w + 0.01, H, fr('dougong', H - 0.035, H, 17, C.redD, g ? '#e2b33c' : '#3f8f74', '#e2c25a', { re: 0.9 })); roof(s, ...h.R(u - 0.03, -w - 0.05, u + 0.03, w + 0.01), H + 0.005, 0.1, { kind: 'xie', along: h.ac, c: g ? C.yellow : c, oh: 0.045, lv: Math.min(L, 5), rr: 0.009 }); for (const v of [-0.12, 0.08]) { const [x, y] = P(u, v); lampion(s, x, y, H - 0.13, 0.024); } }
  h.fish(0.3, 0.02, 0.014, 1); if (L >= 2) h.fish(0.28, 0.13, 0.014, 0.85, { k: 'wicker', c: rgb('#a98448') }); if (L === 1) { const [x, y] = P(0.3, 0.42); K.barrel(s, x, y); }
  // aalscholvers op de leuning of op een stok tussen de meerpalen
  if (L >= 2) { const u = g ? 0.98 : L >= 3 ? 0.93 : jl - 0.03; const z = L >= 3 ? 0.172 : 0.215; const v = L >= 3 ? 0.135 : 0; if (L === 2) h.cap([u, -0.11, 0.205], [u, 0.11, 0.205], 0.008, bam); for (const [d, f] of [[-0.055, 0], [0.055, 1]]) { const k = plain('#1d2126'); const [x, y] = L >= 3 ? P(u + d, v) : P(u, v + d); s.rcone([x, y, z + 0.012], [x, y, z + 0.052], 0.018, 0.013, k); s.rcone([x, y, z + 0.052], [x + 0.006, y + 0.004, z + 0.087], 0.0075, 0.007, k); s.ell(x + 0.01, y + 0.006, z + 0.092, 0.011, 0.01, 0.008, k); s.rcone([x + 0.014, y + 0.008, z + 0.092], [x + 0.03, y + 0.018, z + 0.09], 0.0045, 0.002, plain('#e0a83a')); if (f) for (const sg of [-1, 1]) s.oell([x + sg * 0.026, y - sg * 0.026, z + 0.027], [[1, -1, 0.3], [1, 1, 0], [-0.3, 0.3, 2]], [0.024, 0.006, 0.02], plain('#2a3038')); } }
  h.angler(g ? 1.2 : jl - 0.12, L >= 3 ? -0.05 : 0.02, 0.088, g ? -1 : 1, { body: '#4a6a7a', skin: 1, hat: '#d9b45a' }); if (L >= 2) h.live(0.3, 0.3, { body: '#2f5f8f', carry: 'sack', skin: 0 }, 'walk', 0);
  if (g) { // pagode als vuurtoren: achthoekig, vijf verdiepingen met groene daken, bovenaan het licht en een vergulde spits
    const [x, y] = P(1.57, 0); const R0 = Math.PI / 8; prism(s, x, y, 8, 0.2, 0.2, -0.16, 0.06, brick('#7d7a74'), R0); prism(s, x, y, 8, 0.212, 0.212, 0.05, 0.08, marble(), R0); let z = 0.08; const N = 5; for (let k = 0; k < N; k++) { const r = 0.122 - k * 0.013; const q = [0.17, 0.13, 0.12, 0.11, 0.1][k]; prism(s, x, y, 8, r, r - 0.004, z, z + q, k === N - 1 ? plain('#ffd98a') : plaster('#f3ede0', z), R0); for (let i = 0; i < 8; i++) { const a = R0 + ((i + 0.5) / 8) * Math.PI * 2; const rr = r / Math.cos(Math.PI / 8); s.cyl(x + Math.cos(a) * rr * 0.985, y + Math.sin(a) * rr * 0.985, 0.0095, z, z + q, lac); if (k < N - 1 && i % 2 === 0) turned(s, x, y, (i / 8) * Math.PI * 2 + R0, r - 0.01, -0.02, z + 0.03, r + 0.006, 0.02, z + q - 0.04, k ? paper('#a82a1c') : plain(C.redD)); } prism(s, x, y, 8, r + 0.012, r + 0.012, z + q - 0.028, z + q - 0.004, fr('dougong', z + q - 0.028, z + q - 0.004, 20, C.redD, '#e2b33c', '#2a5a9c', { re: 0.7 }), R0);
      octRoof(s, x, y, r + 0.075, r * 0.72, z + q, 0.062, k === N - 1 ? tile(C.yellow) : tile(C.green), { bell: k % 2 === 0, rr: 0.0075, rm: plain('#24523a'), up: 0.8 }); z += q + 0.045; } s.cone(x, y, 0.075, z, z + 0.06, tile(C.yellow)); s.cyl(x, y, 0.009, z + 0.04, z + 0.2, gold()); for (const [d, r] of [[0.07, 0.026], [0.1, 0.021], [0.128, 0.016]]) s.ell(x, y, z + d, r, r, 0.008, gold()); s.ell(x, y, z + 0.17, 0.014, 0.014, 0.018, gold()); A.glow = [x, y, z - 0.09]; }
  return A;
}

// ---------- boerderij (1x1): rijstterrassen ----------
// trapvormige velden met water, dijkjes en rijst; 2 een laag hoger; 3 een veldhuisje; 4 theestruiken en een boer; 5 een paviljoen met goud.
function farm(s, st, L) {
  const g = L >= 5; const A = {}; const soil = { k: 'dirt', c: rgb('#8a6a42') }; const bank = { k: 'turf', c: rgb('#6a8440'), fl: 0.02 }; s.box(-0.48, -0.48, 0, 0.48, 0.48, 0.02, soil); const n = L === 1 ? 3 : 4; const R = [1.18, 0.88, 0.6, 0.34]; const dz = 0.062; const ox = -0.48; const oy = -0.48; const cols = L >= 4 ? [['#b9a83e', '#d9c25a', '#c9b648'], ['#8fae48', '#b9bb52', '#a3b34e'], ['#6d9440', '#8fb04a', '#7fa646']] : [['#5f9234', '#86b048', '#74a03e'], ['#5f9234', '#86b048', '#74a03e'], ['#5f9234', '#86b048', '#74a03e']];
  // kwartcirkels rond de achterste hoek, elke trede hoger
  const Q = (r, z0, z1, m) => { const N = 7; const P = [[ox, oy, z0], [ox, oy, z1]]; for (let i = 0; i <= N; i++) { const a = (i / N) * (Math.PI / 2); let x = ox + Math.cos(a) * r; let y = oy + Math.sin(a) * r; x = Math.min(0.48, x); y = Math.min(0.48, y); P.push([x, y, z0], [x, y, z1]); } const seen = new Set(); const pts = P.filter((p) => { const k = p.map((v) => v.toFixed(3)).join(); if (seen.has(k)) return false; seen.add(k); return true; }); return hull(s, pts, m); };
  for (let i = 0; i < n; i++) { const r = R[i]; const z = i * dz; Q(r, 0, z + 0.046, bank); Q(r - 0.028, 0, z + 0.052, { k: 'water', c: rgb('#3b5f55') }); }
  // plukjes rijst in rijen die de bocht volgen, het water ertussen zichtbaar
  for (let i = 0; i < n; i++) { const z = i * dz + 0.05; const c = cols[i % 3]; const inn = (R[i + 1] || 0) + 0.045; const nr = Math.max(1, Math.floor((R[i] - 0.05 - inn) / 0.064)); for (let q = 0; q < nr; q++) { const rr = R[i] - 0.06 - q * 0.064; if (i === n - 1 && L >= 3 && rr < 0.22) continue; const m = Math.max(2, Math.round(rr * 23)); for (let j = 0; j < m; j++) { const a = ((j + 0.5) / m) * (Math.PI / 2); const x = ox + Math.cos(a) * rr; const y = oy + Math.sin(a) * rr; if (x > 0.455 || y > 0.455) continue; const col0 = plain(c[(j + i + q) % 3]); const h = L >= 4 ? 0.062 : 0.05; for (const [dx, dy] of [[-0.014, 0.002], [0.0, -0.011], [0.013, 0.008], [0.001, 0.013]]) s.rcone([x + dx * 0.4, y + dy * 0.4, z], [x + dx * 1.7, y + dy * 1.7, z + h], 0.0085, 0.003, col0); } } }
  if (L >= 3) { const z = (n - 1) * dz + 0.045; s.box(-0.47, -0.47, 0, -0.2, -0.2, z, bank); s.box(-0.44, -0.44, z, -0.23, -0.23, z + 0.17, L >= 5 ? plain(C.redD) : { k: 'wood', c: rgb('#b3a05a'), bw: 0.021 }); door(s, '+y', -0.23, -0.335, z, 0.08, 0.12, L); win(s, '+x', -0.23, -0.335, z + 0.05, 0.08, 0.07, { c: g ? '#d9a83a' : '#6b4a2c' }); win(s, '-x', -0.44, -0.335, z + 0.05, 0.08, 0.07); win(s, '-y', -0.44, -0.335, z + 0.05, 0.08, 0.07); const t2 = roof(s, -0.44, -0.44, -0.23, -0.23, z + 0.17, 0.17, L >= 4 ? { kind: 'hip', c: g ? C.green : C.grey, oh: 0.065, lv: g ? 5 : 2, rr: 0.01 } : { kind: 'hip', m: K.mat.thatch(), oh: 0.06, lv: 0, up: 0, eave: '#6b4a2c' }); if (g) { finial(s, -0.335, -0.335, t2 - 0.01, 0.7); A.glow = [-0.335, -0.335, t2 + 0.03]; } }
  if (L >= 4) { K.fig(s, 0.3, 0.4, { body: '#4a6a7a', hat: '#d9b45a', weapon: 'tool', tool: 'hoe' }, 'atk', 2); for (let i = 0; i < 4; i++) s.ell(0.44, -0.36 + i * 0.13, 0.05, 0.04, 0.045, 0.045, { k: 'foliage', c: rgb('#4f7a34'), f: 60 }); } else { s.cyl(0.43, 0.43, 0.009, 0, 0.3, bamboo()); s.cap([0.36, 0.43, 0.2], [0.5, 0.43, 0.2], 0.007, bamboo()); s.rcone([0.43, 0.43, 0.12], [0.43, 0.43, 0.21], 0.045, 0.02, plain('#8a6a4a')); s.cone(0.43, 0.43, 0.06, 0.27, 0.32, K.mat.thatch()); }
  if (L === 1) bambooGrove(s, -0.38, -0.38, 3, 0.36, 0.05); if (L >= 2) { s.box(-0.02, 0.42, 0, 0.1, 0.475, 0.05, K.mat.stone('#a39e92')); }
  return A;
}

// beelden en losse spullen rekken niet uit als het gelijkvloers hoger wordt (storey.js)
lion = solid(lion); urn = solid(urn); rocketCart = solid(rocketCart); dragonDance = solid(dragonDance); dragonCannon = solid(dragonCannon); censer = solid(censer); crane = solid(crane); buddha = solid(buddha);

export const CHINESE = { house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, mill, tc, court, cathedral, monument, guild, academy, lodge, harbor, farm };
