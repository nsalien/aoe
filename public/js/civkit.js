// Gedeelde bouwstenen voor de gebouwen per volk (yamato3d.js, egypt3d.js, greek3d.js, babylon3d.js, persia3d.js).
// Maten zoals in models3d.js: tegels, het midden van de voet op (0, 0), de deur aan de linkervoorkant (+y), de
// rechtervoorkant is +x. Een gebouw draait (b.r): werk alle vier de kanten af.
//
// Elk volksbestand exporteert een object { type: (s, st, L, variant) => ankers }. `build()` in models3d.js gebruikt
// dat bouwsel als het er een is voor dat volk en die soort, anders de oude code. De scène `s` is al geschaald zoals
// het gebouw (FIT/TALL), dus ontwerp op het grondvlak van de soort:
//   1x1 (huis, smidse, opslag, houthakker, toren): -0.5..0.5   2x2 (kazerne, schietbaan, stal, markt, werkplaats,
//   stadscentrum): -1..1   monument: -2..2 (wordt x0,75 geschaald naar 3x3).
// Ankers: [x, y, z] in die maten; enkel flag, glow, smoke, blades (geen undefined).
//
// Snelheid: de renderer test elke vorm per straal. Hou het aantal vormen laag (een huis ±15-60, een kasteel of
// wonder ±150-250) en teken fijn werk (latten, tegels, voegen) met een materiaal in plaats van met veel blokjes.
import { rgb, poseRange, rotZ } from './render3d.js';
import { person, at } from './figmodels.js';
import { plants } from './propmodels.js';

// bladgroen iets minder fel dan het gekozen kleurtje: natuurlijker naast het gras en de bomen
const mute = (c) => { const v = rgb(c); const l = v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11; return v.map((x) => (x + (l - x) * 0.3) * 0.92); };

// K = hulpfuncties uit models3d.js (mat, xf, fig, ground, paving, crate, barrel, ...): models3d vult dit in bij het
// laden (setKit), zodat dit bestand models3d niet hoeft te importeren (geen kringverwijzing).
export const K = {};
export function setKit(k) { Object.assign(K, k); }

// ---------- materialen ----------
export const M = {
  kawara: (c = '#4a5058') => ({ k: 'kawara', c: rgb(c) }), // grijze Japanse pannen met ronde dekpannen
  clap: (c = '#221c18', z0 = 0) => ({ k: 'clap', c: rgb(c), z0 }), // liggende zwarte planken
  namako: (c = '#5a5d64', z0 = 0) => ({ k: 'namako', c: rgb(c), z0 }), // grijze tegels met een wit schuin raster
  bars: (c = '#3a2a1e') => ({ k: 'bars', c: rgb(c) }), // raam met latjes (geen lichtpunt)
  blossom: (c = '#f2b8c8') => ({ k: 'blossom', c: rgb(c) }),
  foliage: (c = '#4b7032', c2 = null) => ({ k: 'foliage', c: mute(c), c2: c2 ? mute(c2) : null }),
  tiles: (c = '#a9502f') => ({ k: 'tiles', c: rgb(c), nomoss: true }), // nieuwe pannen, zonder mos
  bwTarget: (cx, cy, cz, r, ax = 'x') => ({ k: 'target', bw: true, cx, cy, cz, r, ax }), // zwart-witte schijf
  mud: (c = '#b89466') => ({ k: 'brick', c: rgb(c) }), // leemsteen
  white: (c = '#f1ece0', z0 = 0, z1 = 1) => ({ k: 'plaster', c: rgb(c), z0, z1 }), // witkalk / pleister
};

// ---------- vormen ----------
// Blok met schuine (naar binnen hellende) muren: Egyptische leemhuizen, pylonen, Babylonische torens.
// tx/ty = hoeveel de bovenkant aan elke kant naar binnen staat (x- en y-richting).
export function batter(s, x0, y0, x1, y1, z0, z1, tx, ty, m) {
  const h = z1 - z0;
  return s.poly([
    [0, 0, -1, -z0], [0, 0, 1, z1],
    [h, 0, tx, h * x1 + tx * z0], [-h, 0, tx, -h * x0 + tx * z0],
    [0, h, ty, h * y1 + ty * z0], [0, -h, ty, -h * y0 + ty * z0],
  ], [x0, y0, z0, x1, y1, z1], m);
}

// Koepel: halve ellipsoïde op hoogte z (straal r, hoogte h), met een tamboer eronder als drum > 0
export function dome(s, cx, cy, r, z, h, m, drum = 0, drumM = null) {
  if (drum > 0) s.cyl(cx, cy, r * 0.98, z, z + drum, drumM || m);
  return s.ell(cx, cy, z + drum, r, r, h, m, z + drum);
}

// Plat dak met een lage borstwering (rand) rondom: Egypte, Babylon, Perzië
export function flatRoof(s, x0, y0, x1, y1, z, m, rim = 0.035, rimH = 0.04) {
  s.box(x0, y0, z, x1, y1, z + 0.02, m);
  if (rim > 0) {
    s.box(x0, y0, z, x1, y0 + rim, z + rimH, m); s.box(x0, y1 - rim, z, x1, y1, z + rimH, m);
    s.box(x0, y0, z, x0 + rim, y1, z + rimH, m); s.box(x1 - rim, y0, z, x1, y1, z + rimH, m);
  }
  return z + rimH;
}

// Getrapte kantelen (Babylon, Perzië) langs de vier randen van een blok: elke kanteel is één poly met twee treden
export function stepCrenels(s, x0, y0, x1, y1, z, m, w = 0.07, h = 0.07, gap = 0.04) {
  const one = (ax, a, c, sg) => { // a = midden langs de rand, c = rand, sg = binnen-richting
    const d = 0.03;
    if (ax === 'x') { s.box(a - w / 2, c - (sg > 0 ? 0 : d), z, a + w / 2, c + (sg > 0 ? d : 0), z + h * 0.6, m); s.box(a - w / 4, c - (sg > 0 ? 0 : d), z + h * 0.6, a + w / 4, c + (sg > 0 ? d : 0), z + h, m); }
    else { s.box(c - (sg > 0 ? 0 : d), a - w / 2, z, c + (sg > 0 ? d : 0), a + w / 2, z + h * 0.6, m); s.box(c - (sg > 0 ? 0 : d), a - w / 4, z + h * 0.6, c + (sg > 0 ? d : 0), a + w / 4, z + h, m); }
  };
  const step = w + gap;
  for (let a = x0 + w / 2; a <= x1 - w / 2 + 1e-6; a += step) { one('x', a, y0, 1); one('x', a, y1, -1); }
  for (let a = y0 + w / 2 + step; a <= y1 - w / 2 - step + 1e-6; a += step) { one('y', a, x0, 1); one('y', a, x1, -1); }
}

// Japans dak: een steil bovendeel en een vlakkere rand (zo lijkt de dakrand gebogen), optioneel irimoya (schilddak
// onder, kleine zadelgevel erboven) en een nok met opgezette uiteinden. Geeft de hoogte van de nok terug.
// o: { along: 'x'|'y', kind: 'hip'|'gable'|'irimoya', oh: overstek, flare: deel van de hoogte voor de vlakke rand,
//      m, ridge (materiaal nok), fish: gouden dakvissen (shachihoko) op de nok }
export function jpRoof(s, x0, y0, x1, y1, z, h, o = {}) {
  const m = o.m || M.kawara(); const rm = o.ridge || K.mat.plain('#2e3238');
  const along = o.along || (x1 - x0 >= y1 - y0 ? 'x' : 'y');
  const oh = o.oh ?? 0.09; const kind = o.kind || 'irimoya';
  const fl = o.flare ?? 0.28;
  // vlakke rand: een laag schilddak dat ver uitsteekt, afgeknot door het steile deel erboven
  const zr = z + h * fl * 0.55;
  s.hip(x0 - oh * 0.4, y0 - oh * 0.4, x1 + oh * 0.4, y1 + oh * 0.4, z, h * fl, m, oh);
  const ins = Math.min(x1 - x0, y1 - y0) * 0.12;
  const a0 = x0 + ins * 0.5; const b0 = y0 + ins * 0.5; const a1 = x1 - ins * 0.5; const b1 = y1 - ins * 0.5;
  const hh = h * (1 - fl * 0.55);
  let top;
  if (kind === 'gable') { s.gable(a0, b0, a1, b1, zr, hh, along, m, oh * 0.5); top = zr + hh; }
  else if (kind === 'hip') { s.hip(a0, b0, a1, b1, zr, hh, m, oh * 0.4); top = zr + hh; }
  else { // irimoya: schilddak tot halfweg, daarboven een zadelgevel met een driehoekig gevelveld
    const hz = hh * 0.5;
    s.hip(a0, b0, a1, b1, zr, hz * 1.25, m, oh * 0.4);
    const gx = along === 'x'; const sh = gx ? (b1 - b0) * 0.22 : (a1 - a0) * 0.22;
    const g0x = gx ? a0 + (a1 - a0) * 0.12 : a0 + sh; const g1x = gx ? a1 - (a1 - a0) * 0.12 : a1 - sh;
    const g0y = gx ? b0 + sh : b0 + (b1 - b0) * 0.12; const g1y = gx ? b1 - sh : b1 - (b1 - b0) * 0.12;
    s.gable(g0x, g0y, g1x, g1y, zr + hz * 0.55, hh - hz * 0.55, along, m, 0.03);
    top = zr + hh;
  }
  // nok
  const L0 = along === 'x' ? a0 + 0.02 : b0 + 0.02; const L1 = along === 'x' ? a1 - 0.02 : b1 - 0.02;
  const cm = along === 'x' ? (b0 + b1) / 2 : (a0 + a1) / 2; const rw = 0.018;
  if (kind !== 'hip' || Math.abs((x1 - x0) - (y1 - y0)) > 0.05) {
    if (along === 'x') s.box(L0, cm - rw, top - 0.02, L1, cm + rw, top + 0.025, rm); else s.box(cm - rw, L0, top - 0.02, cm + rw, L1, top + 0.025, rm);
    // opgezette nokuiteinden (onigawara) of gouden dakvissen
    for (const e of [L0, L1]) {
      const p = along === 'x' ? [e, cm] : [cm, e];
      if (o.fish) { s.ell(p[0], p[1], top + 0.06, 0.02, 0.02, 0.045, K.mat.gold()); }
      else s.box(p[0] - 0.022, p[1] - 0.022, top - 0.01, p[0] + 0.022, p[1] + 0.022, top + 0.05, rm);
    }
  }
  return top + 0.03;
}

// Rij zuilen tussen (x0, y0) en (x1, y1): n stuks, hoogte h, op hoogte z, met een eenvoudig kapiteel
export function columns(s, x0, y0, x1, y1, n, z, h, r, m, capM = null) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1); const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t;
    s.cyl(x, y, r, z, z + h - r * 0.8, m);
    s.box(x - r * 1.35, y - r * 1.35, z + h - r * 0.8, x + r * 1.35, y + r * 1.35, z + h, capM || m);
  }
}

// Boompjes en planten voor erven en pleinen: dezelfde bladeren als de bomen in het bos (propmodels.js)
export const plant = {
  palm: plants.palm,
  crop: plants.crop,
  cypress: plants.cypress,
  olive: (s, x, y, r = 0.12) => plants.olive(s, x, y, r * 6.2),
  cherry: (s, x, y, r = 0.13) => plants.cherry(s, x, y, r * 5),
  pine: (s, x, y, r = 0.1) => plants.pine(s, x, y, r * 6),
  bush: (s, x, y, r = 0.06, c = '#4b6b30') => plants.bush(s, x, y, r, c),
  birch: plants.birch,
  spruce: plants.spruce,
};

// ---------- vrije vormen ----------
// Convexe vorm uit losse hoekpunten (hooguit een vijftiental): elk vlak door drie punten met alle andere aan één kant.
export function hull(s, pts, m) {
  const pl = []; const n = pts.length; const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let k = 0; k < 3; k++) { bb[k] = Math.min(bb[k], p[k]); bb[k + 3] = Math.max(bb[k + 3], p[k]); }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const a = pts[i]; const b = pts[j]; const c = pts[k]; const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...N); if (l < 1e-9) continue;
    N = N.map((x) => x / l); let d = N[0] * a[0] + N[1] * a[1] + N[2] * a[2]; let pos = 0; let neg = 0;
    for (const q of pts) { const e = N[0] * q[0] + N[1] * q[1] + N[2] * q[2] - d; if (e > 1e-6) pos++; else if (e < -1e-6) neg++; }
    if (pos && neg) continue;
    if (pos) { N = N.map((x) => -x); d = -d; }
    if (!pl.some((q) => Math.abs(q[0] - N[0]) + Math.abs(q[1] - N[1]) + Math.abs(q[2] - N[2]) + Math.abs(q[3] - d) < 1e-5)) pl.push([N[0], N[1], N[2], d]);
  }
  return s.poly(pl, bb, m);
}
// Regelmatige veelhoek met n zijden: straal r0 (tot het midden van een zijde) op z0, r1 op z1. rot in radialen (0 = een zijde naar +x)
export function prism(s, cx, cy, n, r0, r1, z0, z1, m, rot = 0) {
  const pl = [[0, 0, -1, -z0], [0, 0, 1, z1]]; const k = (r0 - r1) / (z1 - z0);
  for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; const c = Math.cos(a); const q = Math.sin(a); pl.push([c, q, k, r0 + c * cx + q * cy + k * z0]); }
  const R = Math.max(r0, r1) / Math.cos(Math.PI / n); return s.poly(pl, [cx - R, cy - R, z0, cx + R, cy + R, z1], m);
}
// Blok dat rond (cx, cy) gedraaid is over de hoek a: u = langs, v = dwars
export function turned(s, cx, cy, a, u0, v0, z0, u1, v1, z1, m) {
  const c = Math.cos(a); const q = Math.sin(a); const w = c * cx + q * cy; const y = -q * cx + c * cy;
  const P = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]].map(([u, v]) => [cx + c * u - q * v, cy + q * u + c * v]);
  return s.poly([[-c, -q, 0, -u0 - w], [c, q, 0, u1 + w], [q, -c, 0, -v0 - y], [-q, c, 0, v1 + y], [0, 0, -1, -z0], [0, 0, 1, z1]],
    [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), z0, Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1])), z1], m);
}
// Raam, deur of paneel op een gevel: f = '+x' | '-x' | '+y' | '-y' (naar buiten), c = de muur, a0..a1 langs de muur
export function pane(s, f, c, a0, a1, z0, z1, m, d = 0.012) {
  const X = f[1] === 'x'; const back = f[0] === '-'; const lo = back ? c - d : c - 0.004; const hi = back ? c + 0.004 : c + d;
  const p = X ? s.box(lo, a0, z0, hi, a1, z1, m) : s.box(a0, lo, z0, a1, hi, z1, m);
  if (m === 'win' || (m && m.k === 'win')) {
    const out = back ? c - d - 0.004 : c + d * 0.3; const am = (a0 + a1) / 2; const q = s.pt(X ? [out, am, (z0 + z1) / 2] : [am, out, (z0 + z1) / 2]);
    s.lights.push([q[0], q[1], q[2], X ? 1 : 0, ((a1 - a0) / 2) * (s.kk || 1), ((z1 - z0) / 2) * (s.kzz || 1)]);
  }
  return p;
}

// ---------- beelden ----------
// Een beeld uit de gewone figuren: person() op k keer ware grootte, op hoogte z, gedraaid over yaw (0 = naar +x), alles in één materiaal
// (m) of volgens het onderdeel (m = functie van het oude materiaal). extra(s) = nog iets in dezelfde ruimte (kleed, voorwerp).
export function figureStatue(s, x, y, z, k, L, m, o = {}) {
  const i0 = s.prims.length; const f = K.figXf(s, x, y, k); const q = at(f, 0, 0, (z * (s.kzz || 1)) / k);
  person(q, L, o.mode || 'idle', o.f || 0); if (o.extra) o.extra(q);
  const P = s.prims; for (let i = i0; i < P.length; i++) { const p = P[i]; p.mat = typeof m === 'function' ? m(p.mat) : m; if (p.t === 9) { p.tint = false; p.mm = null; } }
  if (o.yaw) { const c = s.pt([x, y, 0]); poseRange(P, i0, P.length, rotZ(o.yaw), c); }
}
// Lamassu: een gevleugelde stier met het hoofd van een koning. f = kijkrichting: 'y' (naar +y) of 'x'; k = grootte (1 = ±0,5 hoog)
export function lamassu(s, x, y, k, m, f = 'y', gm = null) {
  const g = gm || m; const Q = (a, b, z) => (f === 'y' ? [x + b * k, y + a * k, z * k] : [x + a * k, y + b * k, z * k]); // a = vooruit, b = opzij
  const b0 = Q(-0.2, -0.09, 0); const b1 = Q(0.2, 0.09, 0); s.box(Math.min(b0[0], b1[0]), Math.min(b0[1], b1[1]), 0, Math.max(b0[0], b1[0]), Math.max(b0[1], b1[1]), 0.035 * k, m);
  s.rcone(Q(-0.12, 0, 0.21), Q(0.09, 0, 0.225), 0.068 * k, 0.074 * k, m); s.rcone(Q(0.09, 0, 0.23), Q(0.125, 0, 0.33), 0.066 * k, 0.045 * k, m);
  for (const b of [-0.042, 0.042]) for (const a of [-0.15, -0.09, 0.1, 0.15]) { s.rcone(Q(a, b, 0.17), Q(a + 0.004, b, 0.05), 0.03 * k, 0.018 * k, m); s.rcone(Q(a + 0.004, b, 0.05), Q(a + 0.012, b, 0.045), 0.022 * k, 0.018 * k, m); }
  s.ell(...Q(0.15, 0, 0.385), 0.042 * k, 0.042 * k, 0.05 * k, m); const h0 = Q(0.165, -0.032, 0); const h1 = Q(0.2, 0.032, 0); s.box(Math.min(h0[0], h1[0]), Math.min(h0[1], h1[1]), 0.27 * k, Math.max(h0[0], h1[0]), Math.max(h0[1], h1[1]), 0.365 * k, m); // baard
  const c = Q(0.14, 0, 0); s.cyl(c[0], c[1], 0.044 * k, 0.41 * k, 0.49 * k, g); s.cyl(c[0], c[1], 0.049 * k, 0.41 * k, 0.425 * k, g); s.cyl(c[0], c[1], 0.049 * k, 0.475 * k, 0.49 * k, g); s.cap(Q(-0.17, 0, 0.24), Q(-0.2, 0, 0.08), 0.013 * k, m);
  for (const b of [-1, 1]) for (let i = 0; i < 6; i++) s.rcone(Q(0.07 - i * 0.008, b * 0.072, 0.235 + i * 0.014), Q(-0.12 - i * 0.012, b * 0.08, 0.27 + i * 0.045), 0.018 * k, 0.012 * k, g);
}
