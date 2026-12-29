// 3D-modellen van het kerstverhaal (functions/lib/xmas.js): verloren cadeaus, het gevangen rendier, de schuilplaats van Grimbaard, de
// slee, en de acht verzamelstukken voor in de stad (GIFTS in rules.js; hier als gebouwen van 1x1, -0.5..0.5).
// Voor propmodels.js (XMAS_PROPS) en models3d.js (XMAS_BUILD). Figuren en dieren komen uit dezelfde modellen als in de rest van het spel.
import { rgb, rotZ, mulV } from './render3d.js';
import { beastScene } from './beastmodels.js';
import { hull, prism, turned } from './shapes.js';

let K = {}; // figuren (person, figXf): models3d.js geeft ze door, zoals aan civkit.js (anders een kring van imports)
export const setXmasKit = (k) => { K = k; };

const TAU = Math.PI * 2;
const plain = (c, shiny = false) => ({ k: 'plain', c: rgb(c), shiny });
const wood = (c = '#7a5129', bw = 0.035) => ({ k: 'wood', c: rgb(c), bw });
const log = (c = '#6b4a2e') => ({ k: 'bark', c: rgb(c) });
const cloth = (c) => ({ k: 'wool', c: rgb(c), fold: 0.3 });
const fur = (c = '#f4f1ea') => ({ k: 'fur', c: rgb(c) });
const gold = () => ({ k: 'gold' });
const iron = (c = '#4b5058') => ({ k: 'metal', c: rgb(c) });
const stone = (c = '#b9b4aa') => ({ k: 'stone', c: rgb(c), row: 0.05, bw: 0.09 });
const needle = (c = '#234f33') => ({ k: 'foliage', c: rgb(c), c2: rgb('#3a6e48'), f: 34 });
const SNOW = () => plain('#eef4fa'); const SNOW2 = () => plain('#dbe7f2');
const RED = '#b3202a'; const GREEN = '#1f6b3a'; const ICE = '#8fb4cc';
function rnd(seed) { let q = (seed * 2654435761 + 1013904223) >>> 0; return () => { q = (Math.imul(q ^ (q >>> 15), 2246822507) + 0x9e3779b9) >>> 0; return q / 4294967296; }; }

// ---------- onderdelen ----------

// een sneeuwplek: platte hoopjes die in elkaar overlopen
function snowPatch(s, x, y, r, seed = 1, h = 0.03) {
  const R = rnd(seed); s.ell(x, y, 0, r * 0.78, r * 0.78, h, SNOW(), 0);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + R(); const d = r * (0.5 + R() * 0.2); const q = r * (0.3 + R() * 0.14); s.ell(x + Math.cos(a) * d, y + Math.sin(a) * d, 0, q, q * (0.8 + R() * 0.3), h * (0.7 + R() * 0.5), R() < 0.4 ? SNOW2() : SNOW(), 0); }
}
// een pakje met een lint en een strik
function present(s, x, y, z, w, h, c, rib, a = 0.3) {
  turned(s, x, y, a, -w, -w, z, w, w, z + h * 0.8, plain(c)); turned(s, x, y, a, -w * 1.08, -w * 1.08, z + h * 0.72, w * 1.08, w * 1.08, z + h, plain(c));
  const m = plain(rib, true); const t = w * 0.2;
  turned(s, x, y, a, -t, -w * 1.12, z, t, w * 1.12, z + h * 1.03, m); turned(s, x, y, a, -w * 1.12, -t, z, w * 1.12, t, z + h * 1.03, m);
  for (const q of [0.5, 2.1, 3.7, 5.2]) s.oell([x + Math.cos(q + a) * w * 0.34, y + Math.sin(q + a) * w * 0.34, z + h * 1.03 + w * 0.2], [[Math.cos(q + a), Math.sin(q + a), 0.55], [-Math.sin(q + a), Math.cos(q + a), 0], [-0.55 * Math.cos(q + a), -0.55 * Math.sin(q + a), 1]], [w * 0.36, w * 0.17, w * 0.13], m);
  s.ell(x, y, z + h * 1.03 + w * 0.12, w * 0.14, w * 0.14, w * 0.14, m);
}
// een spar met sneeuw op de takken; deco = lichtjes, ballen en een ster
function spruce(s, x, y, h, deco = false, seed = 3) {
  const R = rnd(seed); s.cyl(x, y, h * 0.045, 0, h * 0.2, log());
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); const z = h * (0.13 + t * 0.66); const r = h * (0.285 - t * 0.2); const H = h * 0.29; const fz = 0.62 + t * 0.35;
    s.rcone([x, y, z + r * 0.16], [x, y, z + H], r, 0.012, needle(), [1, 1, fz]);
    const m = deco ? 11 - i * 2 : 7 - i;
    for (let k = 0; k < m; k++) {
      const a = (k / m) * TAU + i * 0.7 + R() * 0.3; const e = deco ? (k % 2 ? 0.5 : -0.12) : 0; const q = Math.cos(e) * r * (deco ? 1.0 : 0.93); const px = x + Math.cos(a) * q; const py = y + Math.sin(a) * q; const pz = deco ? z + H * 0.36 + Math.sin(e) * r * fz : z + r * 0.05; // (op de schil van de tak)
      if (!deco) { if (k % 2 === 0) s.ell(px * 1, py, pz + 0.018, r * 0.3, r * 0.3, 0.014, SNOW()); } else if (k % 3 === 2) s.ell(px, py, pz, 0.015, 0.015, 0.022, plain('#ffe88f', true)); else s.ell(px, py, pz, 0.026, 0.026, 0.026, [plain('#c9252f', true), gold(), plain('#2f6fb5', true)][(k + i) % 3]);
    }
  }
  if (deco) star(s, x, y, h * 1.03, h * 0.1);
}
// een vijfpuntige ster, rechtop naar de kijker (+x +y)
function star(s, x, y, z, r, m = gold()) {
  const u = [Math.SQRT1_2, -Math.SQRT1_2]; const w = [Math.SQRT1_2, Math.SQRT1_2];
  const P = (a, q, d) => [x + u[0] * Math.cos(a) * q + w[0] * d, y + u[1] * Math.cos(a) * q + w[1] * d, z + Math.sin(a) * q];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i / 5) * TAU; const b = TAU / 10;
    for (const e of [1, -1]) hull(s, [P(a, r, 0), P(a + e * b, r * 0.42, 0), P(a, 0, 0), P(a, 0, r * 0.2), P(a, 0, -r * 0.2)], m);
  }
}
// een rendier: het hert van het spel met een grijsbruine vacht, een lichte kraag en (nose) een rode neus
function reindeer(s0, x, y, k = 1, ang = 0, o = {}) {
  const s = turn(K.figXf(s0, x, y, k), ang); const i0 = s0.prims.length;
  beastScene(s, 'sika', o.mode || 'idle', o.f || 0);
  for (const p of s0.prims.slice(i0)) { // andere vacht
    const m = p.mat; if (!m) continue;
    if (m.k === 'pelt') p.mat = o.gold ? gold() : { ...m, c: rgb('#6f5a48'), c2: rgb('#d8cdbd'), pat: null };
    else if (o.gold) p.mat = gold();
    else if (m.k === 'bristle') p.mat = { ...m, c: rgb('#c9bdab'), c2: rgb('#efe8dc') };
  }
  if (o.gold) return;
  if (o.harness !== false) { s.frustum(0.066, 0, 0.072, 0.072, 0.2, 0.33, cloth(RED), [0.32, 0.86, 1]); s.rcone([0.112, 0, 0.36], [0.142, 0, 0.345], 0.046, 0.043, cloth(RED), [0.45, 0.85, 1]); s.ell(0.158, 0, 0.312, 0.014, 0.014, 0.015, gold()); }
  if (o.nose) s.ell(0.262, 0, 0.386, 0.017, 0.017, 0.017, plain('#ff2a1e', true));
}
// een scène rond haar eigen middelpunt draaien (enkel voor losse bollen, staven, huiden en kegels: dieren, figuren)
function turn(s, a) {
  if (!a) return s;
  const R = rotZ(a); const c = Math.cos(a); const q = Math.sin(a); const V = (p) => mulV(R, p);
  const o = Object.create(s);
  o.rcone = (p, b, ra, rb, m, sc, zmin) => s.rcone(V(p), V(b), ra, rb, m, sc && Math.abs(c) < 0.75 ? [sc[1], sc[0], sc[2]] : sc, zmin);
  o.cap = (p, b, r, m) => s.cap(V(p), V(b), r, m);
  o.ell = (x, y, z, rx, ry, rz, m, zmin) => (zmin !== undefined && zmin > -1e8 ? s.ell(...V([x, y, z]), Math.abs(c) < 0.75 ? ry : rx, Math.abs(c) < 0.75 ? rx : ry, rz, m, zmin) : s.oell(V([x, y, z]), [[c, q, 0], [-q, c, 0], [0, 0, 1]], [rx, ry, rz], m));
  o.oell = (p, ax, r, m) => s.oell(V(p), ax.map(V), r, m);
  o.frustum = (x, y, r0, r1, z0, z1, m, sc, top) => { const p = V([x, y, 0]); return s.frustum(p[0], p[1], r0, r1, z0, z1, m, sc && Math.abs(c) < 0.75 ? [sc[1], sc[0], sc[2]] : sc, top); };
  o.cyl = (x, y, r, z0, z1, m) => { const p = V([x, y, 0]); return s.cyl(p[0], p[1], r, z0, z1, m); };
  o.cone = (x, y, r, z0, z1, m) => { const p = V([x, y, 0]); return s.cone(p[0], p[1], r, z0, z1, m); };
  o.pt = (p) => s.pt(V(p));
  return o;
}
// de slee, langs x (neus naar +x): rode bak met gouden sierkrullen op ijzers; vol = zak en pakjes erin
function sleigh(s, x, y, z, k, vol = true) {
  const P = (a, b, c) => [x + a * k, y + b * k, z + c * k]; const H = (pts, m) => hull(s, pts.map((p) => P(...p)), m); const C = (a, b, r, m) => s.cap(P(...a), P(...b), r * k, m);
  const red = plain(RED, true); const dark = plain('#7c141c', true);
  for (const e of [1, -1]) { // ijzers met een krul
    const Y = e * 0.13; C([-0.3, Y, 0.02], [0.26, Y, 0.02], 0.013, gold()); C([0.26, Y, 0.02], [0.37, Y, 0.07], 0.013, gold()); C([0.37, Y, 0.07], [0.39, Y, 0.15], 0.013, gold()); C([0.39, Y, 0.15], [0.34, Y, 0.18], 0.012, gold());
    for (const X of [-0.2, 0.02, 0.2]) C([X, Y, 0.02], [X, Y * 0.9, 0.11], 0.01, gold());
    H([[-0.3, e * 0.14, 0.1], [0.24, e * 0.14, 0.1], [-0.34, e * 0.15, 0.36], [-0.08, e * 0.15, 0.25], [0.28, e * 0.14, 0.2], [-0.3, e * 0.115, 0.1], [0.24, e * 0.115, 0.1], [-0.34, e * 0.125, 0.36], [-0.08, e * 0.125, 0.25], [0.28, e * 0.115, 0.2]], red); // zijkant
    C([-0.34, e * 0.14, 0.365], [-0.08, e * 0.14, 0.255], 0.012, gold()); C([-0.08, e * 0.14, 0.255], [0.28, e * 0.13, 0.205], 0.012, gold());
  }
  H([[-0.3, 0.13, 0.095], [0.24, 0.13, 0.095], [-0.3, -0.13, 0.095], [0.24, -0.13, 0.095], [-0.3, 0.13, 0.125], [0.24, 0.13, 0.125], [-0.3, -0.13, 0.125], [0.24, -0.13, 0.125]], dark);
  H([[0.24, 0.135, 0.1], [0.24, -0.135, 0.1], [0.36, 0.1, 0.3], [0.36, -0.1, 0.3], [0.21, 0.135, 0.1], [0.21, -0.135, 0.1], [0.33, 0.1, 0.3], [0.33, -0.1, 0.3]], red); // neus
  H([[-0.3, 0.13, 0.1], [-0.3, -0.13, 0.1], [-0.36, 0.13, 0.4], [-0.36, -0.13, 0.4], [-0.27, 0.13, 0.1], [-0.27, -0.13, 0.1], [-0.33, 0.13, 0.4], [-0.33, -0.13, 0.4]], red); // rug
  C([-0.345, 0.13, 0.41], [-0.345, -0.13, 0.41], 0.014, gold()); C([0.345, 0.1, 0.305], [0.345, -0.1, 0.305], 0.013, gold());
  if (!vol) return;
  s.ell(...P(-0.2, 0, 0.3), 0.13 * k, 0.115 * k, 0.17 * k, { k: 'leather', c: rgb('#7b5330') }); s.ell(...P(-0.17, 0, 0.455), 0.05 * k, 0.05 * k, 0.03 * k, { k: 'leather', c: rgb('#8b613a') });
  present(s, ...P(-0.04, 0.05, 0.125), 0.05 * k, 0.09 * k, GREEN, '#e8c04a', 0.2); present(s, ...P(-0.03, -0.065, 0.125), 0.045 * k, 0.12 * k, '#2f6fb5', '#f4f1ea', 0.7);
}
const SANTA = { body: '#b3202a', leg: '#8e1820', look: 'santa' };
const GRIM = { body: '#3f5566', barb: true, xm: 2, weapon: 'sword', skin: 1 };
export function santa(s0, x, y, k = 1.15, mode = 'idle', f = 0) {
  const s = K.figXf(s0, x, y, k); K.person(s, SANTA, mode, f);
  const r = cloth('#b81f2a'); s.ell(0.014, 0, 0.247, 0.064, 0.068, 0.074, r); s.frustum(0.004, 0, 0.07, 0.056, 0.15, 0.24, r); // buik en jas
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; s.ell(0.004 + Math.cos(a) * 0.068, Math.sin(a) * 0.068, 0.152, 0.02, 0.02, 0.0145, fur()); } // zoom van bont
  s.frustum(0.013, 0, 0.0665, 0.0665, 0.214, 0.236, plain('#1d1a1a', true), [1, 1.04, 1]); s.oell([0.079, 0, 0.225], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0.006, 0.017, 0.015], gold());
}
// gespitste paal van de palissade, met een muts sneeuw
const stake = (s, x, y, h, r = 0.034) => { s.cyl(x, y, r, 0, h - 0.06, log()); s.cone(x, y, r, h - 0.06, h, wood('#c2a071')); s.ell(x, y, h - 0.058, r * 1.02, r * 1.02, 0.017, SNOW()); };
// tent van huiden, met sneeuw op de top
function hideTent(s, x, y, r, h, c) {
  prism(s, x, y, 8, r, 0.02, 0, h, { k: 'hides', c: rgb(c) }, 0.2); prism(s, x, y, 8, r * 0.52, 0.022, h * 0.5, h * 1.01, SNOW(), 0.2);
  for (let i = 0; i < 5; i++) { const a = i * 1.26; s.cap([x, y, h * 0.94], [x + Math.cos(a) * 0.06, y + Math.sin(a) * 0.06, h * 1.17], 0.008, wood()); }
  const d = [x + r * 0.7, y + r * 0.7]; hull(s, [[d[0] + 0.07, d[1] - 0.07, 0], [d[0] - 0.07, d[1] + 0.07, 0], [x + r * 0.4, y + r * 0.4, h * 0.5], [d[0] + 0.05, d[1] - 0.05, -0.001]].map((p, i) => (i === 3 ? [x + r * 0.35, y + r * 0.35, 0] : p)), plain('#1c1512'));
}
function campfire(s, x, y) {
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; s.ell(x + Math.cos(a) * 0.085, y + Math.sin(a) * 0.085, 0.018, 0.026, 0.026, 0.022, { k: 'rock', c: rgb('#6f6a66') }); }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; s.cap([x + Math.cos(a) * 0.07, y + Math.sin(a) * 0.07, 0.02], [x, y, 0.075], 0.012, log('#4a3422')); }
  s.ell(x, y, 0.07, 0.034, 0.034, 0.055, plain('#ff8a1e', true)); s.ell(x, y, 0.09, 0.02, 0.02, 0.055, plain('#ffd24a', true));
}
// de kooi: ijzeren spijlen op een houten vloer. closed = sloten die nog dicht zijn (0-4), open = deur open
function cage(s, x, y, closed, open) {
  const w = 0.23; const h = 0.6; const dk = iron('#3f4650');
  s.box(x - w - 0.03, y - w - 0.03, 0.02, x + w + 0.03, y + w + 0.03, 0.085, wood('#6a4a2e'));
  s.box(x - w - 0.03, y - w - 0.03, h, x + w + 0.03, y + w + 0.03, h + 0.04, wood('#5a3d26')); s.ell(x, y, h + 0.035, w * 1.05, w * 1.05, 0.05, SNOW(), h + 0.035);
  for (const [a, b] of [[-w, -w], [w, -w], [-w, w], [w, w]]) s.cyl(x + a, y + b, 0.021, 0.07, h + 0.01, dk);
  for (let i = 1; i < 5; i++) {
    const t = -w + (i / 5) * 2 * w; const bar = (a, b) => s.cyl(x + a, y + b, 0.0065, 0.08, h, dk);
    bar(t, -w); bar(-w, t); bar(w, t); if (!open) bar(t, w);
  }
  for (const z of [0.2, 0.42]) { s.cap([x + w, y - w, z], [x + w, y + w, z], 0.011, dk); if (!open) s.cap([x - w, y + w, z], [x + w, y + w, z], 0.011, dk); }
  if (open) { // de deur staat open, naar de kijker toe
    for (let i = 0; i < 5; i++) { const t = i / 4; s.cyl(x - w - 0.02 - t * 0.12, y + w + 0.03 + t * 0.27, 0.0085, 0.07, h - 0.03, dk); }
    for (const z of [0.1, 0.42]) s.cap([x - w - 0.02, y + w + 0.03, z], [x - w - 0.14, y + w + 0.3, z], 0.011, dk);
  }
  // vier grote hangsloten, twee op elke zichtbare kant
  const at = [[-0.09, w + 0.022, 0.42, 0], [0.09, w + 0.022, 0.2, 0], [w + 0.022, -0.09, 0.42, 1], [w + 0.022, 0.09, 0.2, 1]];
  for (let i = 0; i < Math.min(4, closed); i++) {
    const [a, b, z, X] = at[i]; const c = [x + a, y + b, z];
    if (X) s.box(c[0] - 0.012, c[1] - 0.036, z - 0.05, c[0] + 0.02, c[1] + 0.036, z + 0.012, gold()); else s.box(c[0] - 0.036, c[1] - 0.012, z - 0.05, c[0] + 0.036, c[1] + 0.02, z + 0.012, gold());
    const u = X ? [0, 1] : [1, 0]; for (const e of [1, -1]) s.cap([c[0] + u[0] * e * 0.022, c[1] + u[1] * e * 0.022, z + 0.01], [c[0] + u[0] * e * 0.014, c[1] + u[1] * e * 0.014, z + 0.044], 0.0065, iron('#9aa3ad'));
    s.ell(c[0] + (X ? 0.021 : 0), c[1] + (X ? 0 : 0.021), z - 0.018, 0.007, 0.007, 0.01, plain('#1c1512'));
  }
}

// ---------- spullen (propmodels.js) ----------
export const XMAS_PROPS = {
  // verloren cadeau in een plek sneeuw (v 0-3 = kleur)
  xpresent(s, v) {
    const c = [[RED, '#e8c04a'], [GREEN, '#f4f1ea'], ['#2f6fb5', '#e8c04a'], ['#e9e2d2', RED]][v & 3]; snowPatch(s, 0, 0, 0.3, 3 + v, 0.035);
    present(s, 0, 0, 0.015, 0.105, 0.17, c[0], c[1], 0.35 + v * 0.2); if (v & 1) present(s, 0.16, -0.09, 0.012, 0.06, 0.09, [GREEN, '#2f6fb5'][v >> 1], '#e8c04a', 0.9);
  },
  // het gevangen rendier: aan een paal gebonden, tussen de sneeuw, bij een tentje (de barbaren tekent town.js zelf)
  xdeer(s, v) {
    if (v) { reindeer(s, 0, 0, 1.3, 0, { nose: true, mode: 'walk', f: 2 }); return; } // v 1: los, het vliegt weg
    snowPatch(s, 0, 0, 1.05, 9, 0.035); hideTent(s, -0.55, -0.5, 0.31, 0.6, '#8a6a4a'); campfire(s, 0.5, -0.42);
    s.cyl(-0.12, 0.05, 0.028, 0, 0.44, log()); s.ell(-0.12, 0.05, 0.44, 0.032, 0.032, 0.02, SNOW());
    reindeer(s, 0.2, 0.16, 1.3, 0, { nose: true });
    const r = plain('#c9b48a'); s.cap([-0.12, 0.05, 0.36], [0.12, 0.11, 0.3], 0.009, r); s.cap([0.12, 0.11, 0.3], [0.33, 0.16, 0.44], 0.009, r); for (const z of [0.34, 0.37]) s.cyl(-0.12, 0.05, 0.035, z, z + 0.018, r);
    present(s, -0.2, 0.5, 0.02, 0.08, 0.12, RED, '#e8c04a', 0.5); spruce(s, 0.22, -0.86, 0.72, false, 5);
  },
  // de slee in de lucht, met de Kerstman en twee rendieren ervoor (langs +x; enkel voor het filmpje en het verhaal)
  xsleigh(s, v) {
    sleigh(s, -0.55, 0, 0.12, 1.25); if (!(v & 1)) santa(s, -0.5, 0, 1.2);
    for (const [x, y, n] of [[0.35, 0.16, 0], [0.35, -0.16, 0], [0.95, 0, 1]]) reindeer(s, x, y, 1.15, 0, { mode: 'walk', f: n ? 2 : y > 0 ? 5 : 1, nose: !!n });
    for (const e of [1, -1]) { s.cap([-0.12, e * 0.12, 0.42], [0.3, e * 0.16, 0.4], 0.008, { k: 'leather', c: rgb('#5a3a1e') }); s.cap([0.3, e * 0.16, 0.4], [0.9, e * 0.05, 0.4], 0.008, { k: 'leather', c: rgb('#5a3a1e') }); }
  },
  // de schuilplaats op de wereldkaart. v = fase x 10 + sloten die nog dicht zijn (0-4). fase 0 = bewaakt, 1 = wachters weg, 2 = de Kerstman is vrij
  xhide(s, v) {
    const ph = Math.floor(v / 10); const shut = v % 10; const done = ph === 2; const R = rnd(17);
    snowPatch(s, 0, 0, 1.5, 21, 0.045);
    for (let i = 0; i < 40; i++) { // palissade: open aan de kant van de kijker; na de aanval liggen er gaten in
      const a = Math.PI * (0.56 + (i / 39) * 1.4); const x = Math.cos(a) * 1.22; const y = Math.sin(a) * 1.22; const h = 0.46 + R() * 0.1;
      if (ph && (i % 11 === 4 || i % 11 === 5)) { s.cap([x, y, 0.03], [x * 0.78, y * 0.78 + 0.1, 0.045], 0.032, log()); continue; }
      stake(s, x, y, h);
    }
    hideTent(s, -0.72, -0.3, 0.36, 0.74, '#7d5f43'); hideTent(s, 0.3, -0.78, 0.33, 0.66, '#8c6c4c'); if (!done) hideTent(s, -0.82, 0.42, 0.24, 0.5, '#6f543c');
    for (const [x, y, h, q] of [[-1.38, 0.1, 0.9, 4], [1.16, -0.86, 0.8, 6], [-1.1, -1.02, 1.05, 7], [-0.5, 1.3, 0.5, 8]]) spruce(s, x, y, h, false, q);
    cage(s, 0.02, -0.06, done ? 0 : shut, done);
    if (!done) { santa(s, 0.05, -0.03, 1.12); s.anchors = { glow: [0.62, 0.02, 0.12], smoke: [0.62, 0.02, 0.2] }; campfire(s, 0.62, 0.02); }
    if (!ph) {
      K.person(K.figXf(s, 0.42, 0.62, 1.55), GRIM, 'idle', 1); // Grimbaard zelf, een kop groter dan de rest
      for (const [x, y, w, k, f] of [[-0.36, 0.74, 'spear', 0, 0], [0.86, 0.3, 'spear', 2, 3], [0.7, -0.42, 'sword', 1, 2]]) K.person(K.figXf(s, x, y, 1.1), { body: k ? '#4f6a80' : '#5b6f7c', barb: true, xm: 1, weapon: w, skin: 1 + k }, 'idle', f);
      for (const x of [-0.42, 1.12]) { s.cyl(x, 0.98 - x * 0.18, 0.014, 0, 0.9, wood()); hull(s, [[x + 0.01, 0.98 - x * 0.18, 0.86], [x + 0.26, 0.98 - x * 0.18, 0.82], [x + 0.18, 0.98 - x * 0.18, 0.7], [x + 0.26, 0.98 - x * 0.18, 0.6], [x + 0.01, 0.98 - x * 0.18, 0.56], [x + 0.12, 0.99 - x * 0.18, 0.7]], cloth('#35627f')); }
    }
    if (done) { // feest: de Kerstman staat klaar bij zijn slee, met een versierde boom
      sleigh(s, 0.42, 0.62, 0.02, 1.15); reindeer(s, 1.05, 0.62, 1.15, 0, { nose: true }); santa(s, -0.12, 0.62, 1.35); spruce(s, -0.72, 0.62, 1.0, true, 12);
      present(s, -0.42, 0.86, 0.03, 0.08, 0.13, GREEN, '#e8c04a', 0.3); present(s, -0.3, 0.98, 0.03, 0.06, 0.09, RED, '#f4f1ea', 0.8); s.anchors = { glow: [-0.72, 0.62, 0.7] };
    } else { // de gestolen zak en een omgevallen pakje
      s.ell(-0.36, 0.2, 0.12, 0.14, 0.13, 0.14, { k: 'leather', c: rgb('#7b5330') }); present(s, -0.5, 0.12, 0.03, 0.06, 0.1, RED, '#e8c04a', 0.2); present(s, -0.24, 0.36, 0.03, 0.055, 0.08, '#2f6fb5', '#f4f1ea', 0.9);
    }
  },
};

// ---------- verzamelstukken voor in de stad (GIFTS in rules.js), op een laag sneeuwtapijt ----------
const base = (s, seed = 1) => snowPatch(s, 0, 0, 0.46, seed, 0.03);
const plinth = (s, h = 0.16, w = 0.19) => { s.box(-w - 0.03, -w - 0.03, 0, w + 0.03, w + 0.03, 0.05, stone('#a7a198')); s.box(-w, -w, 0.05, w, w, h, stone('#c9c3b6')); s.box(-w - 0.018, -w - 0.018, h - 0.028, w + 0.018, w + 0.018, h, stone('#d9d3c6')); };
export const XMAS_BUILD = {
  gifttree(s) {
    base(s, 2); spruce(s, 0, 0, 1.25, true, 11);
    present(s, 0.27, 0.13, 0.02, 0.07, 0.11, RED, '#e8c04a', 0.3); present(s, 0.08, 0.3, 0.02, 0.06, 0.13, '#2f6fb5', '#f4f1ea', 0.8); present(s, -0.2, 0.26, 0.02, 0.055, 0.08, GREEN, '#e8c04a', 0.1);
    return { glow: [0, 0, 0.75] };
  },
  giftsnowman(s) {
    base(s, 4); const w = SNOW();
    s.ell(0, 0, 0.17, 0.2, 0.2, 0.18, w); s.ell(0, 0, 0.42, 0.145, 0.145, 0.135, w); s.ell(0, 0, 0.615, 0.105, 0.105, 0.1, w);
    const d = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z]; const F = Math.PI / 4;
    for (const [z, r] of [[0.48, 0.137], [0.42, 0.146], [0.36, 0.136]]) s.ell(...d(F, r, z), 0.014, 0.014, 0.014, plain('#1c1a1a'));
    for (const e of [0.42, -0.42]) s.ell(...d(F + e, 0.098, 0.645), 0.013, 0.013, 0.014, plain('#1c1a1a'));
    s.rcone(d(F, 0.095, 0.615), d(F, 0.215, 0.6), 0.022, 0.005, plain('#e8792a')); for (let i = -2; i <= 2; i++) s.ell(...d(F + i * 0.2, 0.099, 0.572 + Math.abs(i) * 0.009), 0.007, 0.007, 0.007, plain('#1c1a1a'));
    s.frustum(0, 0, 0.112, 0.108, 0.5, 0.545, cloth(RED)); s.rcone(d(F - 0.5, 0.115, 0.52), d(F - 0.55, 0.165, 0.36), 0.026, 0.03, cloth(RED), [0.8, 0.8, 1]);
    s.cyl(0, 0, 0.125, 0.69, 0.706, plain('#23262b')); s.cyl(0, 0, 0.082, 0.7, 0.83, plain('#23262b')); s.cyl(0, 0, 0.085, 0.706, 0.735, cloth(RED));
    s.cap(d(F + 1.57, 0.12, 0.44), d(F + 1.75, 0.34, 0.56), 0.011, log()); s.cap(d(F - 1.57, 0.12, 0.44), d(F - 1.6, 0.33, 0.5), 0.011, log()); s.cap(d(F + 1.72, 0.29, 0.535), d(F + 1.5, 0.35, 0.6), 0.008, log());
    s.cap([0.25, -0.25, 0.02], [0.23, -0.235, 0.62], 0.011, wood()); s.frustum(0.23, -0.235, 0.022, 0.06, 0.62, 0.62 + 0.001, wood()); s.rcone([0.23, -0.235, 0.62], [0.225, -0.23, 0.76], 0.024, 0.055, { k: 'hay', c: rgb('#c9a24a') });
    return {};
  },
  giftsleigh(s) { base(s, 6); sleigh(s, 0, 0, 0.03, 1.12); present(s, 0.3, 0.33, 0.02, 0.055, 0.09, GREEN, '#e8c04a', 0.5); return {}; },
  giftdeer(s) { base(s, 7); plinth(s); const q = Object.create(s); const up = (p) => [p[0], p[1], p[2]]; void up; const i0 = s.prims.length; reindeer(q, -0.03, 0, 1.12, 0, { gold: true }); lift(s, i0, 0.16); return { glow: [0, 0, 0.6] }; },
  giftcracker(s) {
    base(s, 8); plinth(s, 0.12, 0.15); const z = 0.12; const red = plain(RED, true); const blue = plain('#24407c', true); const sk = plain('#e9bd94');
    for (const e of [0.05, -0.05]) { s.cyl(e, -e, 0.04, z, z + 0.05, plain('#1d1c20', true)); s.cyl(e, -e, 0.034, z + 0.05, z + 0.27, plain('#f1ece0', true)); }
    s.frustum(0, 0, 0.105, 0.1, z + 0.26, z + 0.5, red, null, true); s.cyl(0, 0, 0.107, z + 0.28, z + 0.315, plain('#1d1c20', true)); const F = [Math.SQRT1_2, Math.SQRT1_2]; const p = (u, w, h) => [F[0] * w + F[1] * u, F[1] * w - F[0] * u, z + h];
    s.box(p(0, 0.1, 0)[0] - 0.02, p(0, 0.1, 0)[1] - 0.02, z + 0.283, p(0, 0.1, 0)[0] + 0.02, p(0, 0.1, 0)[1] + 0.02, z + 0.312, gold()); for (const h of [0.36, 0.41, 0.46]) for (const u of [0.035, -0.035]) s.ell(...p(u, 0.095, h), 0.01, 0.01, 0.01, gold());
    for (const u of [0.135, -0.135]) { s.cap(p(u, 0, 0.47), p(u * 1.12, 0.02, 0.29), 0.029, red); s.ell(...p(u * 1.13, 0.025, 0.265), 0.027, 0.027, 0.027, sk); s.ell(...p(u, 0, 0.49), 0.045, 0.045, 0.022, gold()); }
    s.cyl(0, 0, 0.078, z + 0.5, z + 0.66, sk); s.ell(0, 0, z + 0.55, 0.086, 0.086, 0.05, fur()); s.rcone(p(0, 0.068, 0.545), p(0, 0.076, 0.44), 0.036, 0.012, fur());
    for (const u of [0.03, -0.03]) { s.ell(...p(u, 0.072, 0.625), 0.012, 0.012, 0.014, plain('#fdfdfb')); s.ell(...p(u, 0.082, 0.625), 0.006, 0.006, 0.009, plain('#1c1a1a', true)); s.cap(p(u * 0.3, 0.083, 0.578), p(u * 1.7, 0.07, 0.59), 0.01, fur()); } s.ell(...p(0, 0.084, 0.6), 0.013, 0.013, 0.014, plain('#d98f70'));
    s.cyl(0, 0, 0.083, z + 0.655, z + 0.68, gold()); s.frustum(0, 0, 0.082, 0.09, z + 0.68, z + 0.83, blue, null, true); s.cyl(0, 0, 0.093, z + 0.815, z + 0.84, gold()); s.ell(0, 0, z + 0.855, 0.05, 0.05, 0.03, gold()); star(s, 0.066, 0.066, z + 0.755, 0.038);
    return {};
  },
  giftbread(s) {
    base(s, 10); const br = plain('#a8642e'); const dk = plain('#8a4d20'); const ice = plain('#fbf7ef', true);
    s.box(-0.26, -0.2, 0.02, 0.26, 0.2, 0.36, br); s.gable(-0.26, -0.2, 0.26, 0.2, 0.36, 0.3, 'x', dk, 0.05); 
    const roof = (x, t, e) => [x, e * (0.25 - t * 0.25), 0.375 + t * 0.29]; // t = van de goot naar de nok
    for (const e of [1, -1]) { s.cap(roof(-0.29, 0, e), roof(0.29, 0, e), 0.022, ice); for (let i = 0; i < 9; i++) { const x = -0.27 + i * 0.0675; s.cap(roof(x, 0, e), [x, e * 0.252, 0.36 - (i % 3) * 0.018 - 0.012], 0.014, ice); } for (const t of [0.34, 0.68]) for (let i = 0; i < 6; i++) s.ell(...roof(-0.23 + i * 0.092 + (t > 0.5 ? 0.04 : 0), t, e), 0.024, 0.024, 0.018, [plain('#c9252f', true), plain('#3f9a4a', true), plain('#e8c04a', true), plain('#e58ab0', true)][(i + (t > 0.5 ? 1 : 0)) % 4]); }
    s.cap([-0.29, 0, 0.675], [0.29, 0, 0.675], 0.026, ice); for (const e of [1, -1]) s.cap([0.285, e * 0.25, 0.375], [0.285, 0, 0.665], 0.02, ice);
    s.win('y', 0.2, -0.065, 0.065, 0.02, 0.24, plain('#6a3614')); s.cap([-0.075, 0.212, 0.03], [-0.075, 0.212, 0.24], 0.011, ice); s.cap([0.075, 0.212, 0.03], [0.075, 0.212, 0.24], 0.011, ice); s.cap([-0.075, 0.212, 0.24], [0.075, 0.212, 0.24], 0.011, ice); s.ell(0.035, 0.215, 0.13, 0.012, 0.012, 0.012, gold());
    for (const x of [-0.17, 0.17]) { s.win('y', 0.2, x - 0.045, x + 0.045, 0.14, 0.25, { k: 'win', frame: rgb('#fbf7ef') }); } s.win('x', 0.26, -0.055, 0.055, 0.15, 0.27, { k: 'win', frame: rgb('#fbf7ef') });
    for (const [x, y] of [[-0.26, 0.2], [0.26, 0.2], [0.26, -0.2]]) for (let i = 0; i < 6; i++) s.cyl(x, y, 0.026, 0.02 + i * 0.056, 0.076 + i * 0.056, plain(i % 2 ? '#f6f1e8' : '#c9252f', true)); // zuurstokken op de hoeken
    s.box(-0.17, -0.1, 0.5, -0.07, 0.0, 0.76, br); s.box(-0.185, -0.115, 0.74, -0.055, 0.015, 0.775, ice);
    return { smoke: [-0.12, -0.05, 0.8] };
  },
  giftglobe(s) {
    base(s, 12); s.frustum(0, 0, 0.29, 0.24, 0.02, 0.2, wood('#6a4327', 0.06), null, true); s.cyl(0, 0, 0.255, 0.185, 0.215, gold()); s.cyl(0, 0, 0.3, 0.02, 0.05, gold());
    const z = 0.2; s.ell(0, 0, z + 0.02, 0.23, 0.23, 0.075, SNOW(), z); const h = (x, y, k, c) => { s.box(x - 0.04 * k, y - 0.035 * k, z + 0.05, x + 0.04 * k, y + 0.035 * k, z + 0.05 + 0.075 * k, plain('#e9dcc0')); s.gable(x - 0.04 * k, y - 0.035 * k, x + 0.04 * k, y + 0.035 * k, z + 0.05 + 0.075 * k, 0.05 * k, 'x', plain(c), 0.012); s.win('y', y + 0.035 * k, x - 0.012, x + 0.012, z + 0.07, z + 0.1, plain('#ffd477', true), 0.004); };
    h(-0.09, 0.07, 1.1, RED); h(0.1, 0.03, 1, '#35568c'); h(-0.02, -0.1, 1.2, GREEN); const i0 = s.prims.length; spruce(s, 0.02, 0.11, 0.2, false, 3); spruce(s, 0.13, -0.09, 0.22, false, 4); lift(s, i0, z + 0.05);
    // het glas: een ring van lichte randen en vlokken (de renderer kent geen doorzichtig glas)
    const R = rnd(5); const cz = z + 0.2; for (let i = 0; i < 46; i++) { const a = R() * TAU; const t = R() * 1.9 - 0.75; const r = 0.262 * Math.sqrt(Math.max(0, 1 - t * t)); if (Math.abs(t) < 1) s.ell(Math.cos(a) * r, Math.sin(a) * r, cz + t * 0.255, 0.0085, 0.0085, 0.0085, plain('#ffffff', true)); }
    for (let k = 0; k < 3; k++) { const b = Math.PI / 4 + (k - 1) * 1.05; let q = null; for (let i = 0; i <= 14; i++) { const t = -0.75 + (i / 14) * (Math.PI - 0.84 + 0.0); const p = [Math.cos(b) * Math.cos(t) * 0.265, Math.sin(b) * Math.cos(t) * 0.265, cz + Math.sin(t) * 0.265]; if (q && Math.cos(t) > -0.02) s.cap(q, p, 0.0062, plain('#dff0fb', true)); q = p; } }
    s.ell(0, 0, cz + 0.268, 0.03, 0.03, 0.012, plain('#dff0fb', true)); s.oell([0.13, -0.05, cz + 0.17], [[0.6, 0.6, -0.5], [-0.7, 0.7, 0], [0.4, 0.4, 0.8]], [0.05, 0.02, 0.006], plain('#ffffff', true));
    return { glow: [0, 0, 0.35] };
  },
  giftstar(s) {
    base(s, 14); plinth(s, 0.2, 0.15); s.frustum(0, 0, 0.1, 0.07, 0.2, 0.78, { k: 'stone', c: rgb('#e4ddcf'), row: 0.12, bw: 0.3 }, null, true); for (let i = 0; i < 12; i++) { const t = i / 11; const a = t * 11; s.ell(Math.cos(a) * (0.108 - t * 0.03), Math.sin(a) * (0.108 - t * 0.03), 0.24 + t * 0.5, 0.032, 0.032, 0.026, needle()); if (i % 2) s.ell(Math.cos(a) * (0.135 - t * 0.03), Math.sin(a) * (0.135 - t * 0.03), 0.24 + t * 0.5, 0.013, 0.013, 0.013, plain('#c9252f', true)); }
    s.cyl(0, 0, 0.1, 0.77, 0.81, gold()); star(s, 0, 0, 1.06, 0.25); s.ell(0.03, 0.03, 1.06, 0.045, 0.045, 0.045, plain('#fff2b8', true));
    return { glow: [0, 0, 1.06] };
  },
};
// alles vanaf vorm i0 een eind omhoog (een beeld op zijn sokkel)
function lift(s, i0, dz) {
  const P = (a) => [a[0], a[1], a[2] + dz];
  for (const p of s.prims.slice(i0)) {
    p.bb = [p.bb[0], p.bb[1], p.bb[2] + dz, p.bb[3], p.bb[4], p.bb[5] + dz]; if (p.so) p.so = P(p.so);
    if (p.t === 0) for (let i = 0; i < p.P.length; i += 4) p.P[i + 3] += p.P[i + 2] * dz;
    else if (p.t === 1 || p.t === 2 || p.t === 8) { p.z0 += dz; p.z1 += dz; } else if (p.t === 3) { p.cz += dz; if (p.zmin > -1e8) p.zmin += dz; } else if (p.t === 4) p.cz += dz;
    else if (p.t === 5 || p.t === 7) { p.a = P(p.a); p.b = P(p.b); if (p.zmin !== undefined) p.zmin += dz; } else if (p.t === 6) p.c = P(p.c);
  }
}
