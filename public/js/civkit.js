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
import { rgb, poseRange, rotZ, rotY, mulM } from './render3d.js';
import { person, at } from './figmodels.js';
import { buildBoat } from './boats3d.js';
import { plants } from './propmodels.js';
import { hull, prism, turned } from './shapes.js';
import { mark, solid } from './storey.js';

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
  let L0 = along === 'x' ? a0 + 0.02 : b0 + 0.02; let L1 = along === 'x' ? a1 - 0.02 : b1 - 0.02;
  const cm = along === 'x' ? (b0 + b1) / 2 : (a0 + a1) / 2; const rw = 0.018;
  if (kind === 'hip') { const c = (L0 + L1) / 2; const q = Math.abs((x1 - x0) - (y1 - y0)) / 2 + 0.03; L0 = Math.max(L0, c - q); L1 = Math.min(L1, c + q); } // enkel zo lang als de nok van het schilddak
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
export const plant = Object.fromEntries(Object.entries({
  palm: plants.palm,
  crop: plants.crop,
  cypress: plants.cypress,
  olive: (s, x, y, r = 0.12) => plants.olive(s, x, y, r * 6.2),
  cherry: (s, x, y, r = 0.13) => plants.cherry(s, x, y, r * 5),
  pine: (s, x, y, r = 0.1) => plants.pine(s, x, y, r * 6),
  bush: (s, x, y, r = 0.06, c = '#4b6b30') => plants.bush(s, x, y, r, c),
  birch: plants.birch,
  spruce: plants.spruce,
}).map(([n, f]) => [n, solid(f)]));

// ---------- vrije vormen (shapes.js) ----------
export { hull, prism, turned };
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
  mark(P, i0);
}
// Lamassu: een gevleugelde stier met het hoofd van een koning. f = kijkrichting: 'y' (naar +y) of 'x'; k = grootte (1 = ±0,5 hoog)
export const lamassu = solid((s, x, y, k, m, f = 'y', gm = null) => {
  const g = gm || m; const Q = (a, b, z) => (f === 'y' ? [x + b * k, y + a * k, z * k] : [x + a * k, y + b * k, z * k]); // a = vooruit, b = opzij
  const b0 = Q(-0.2, -0.09, 0); const b1 = Q(0.2, 0.09, 0); s.box(Math.min(b0[0], b1[0]), Math.min(b0[1], b1[1]), 0, Math.max(b0[0], b1[0]), Math.max(b0[1], b1[1]), 0.035 * k, m);
  s.rcone(Q(-0.12, 0, 0.21), Q(0.09, 0, 0.225), 0.068 * k, 0.074 * k, m); s.rcone(Q(0.09, 0, 0.23), Q(0.125, 0, 0.33), 0.066 * k, 0.045 * k, m);
  for (const b of [-0.042, 0.042]) for (const a of [-0.15, -0.09, 0.1, 0.15]) { s.rcone(Q(a, b, 0.17), Q(a + 0.004, b, 0.05), 0.03 * k, 0.018 * k, m); s.rcone(Q(a + 0.004, b, 0.05), Q(a + 0.012, b, 0.045), 0.022 * k, 0.018 * k, m); }
  s.ell(...Q(0.15, 0, 0.385), 0.042 * k, 0.042 * k, 0.05 * k, m); const h0 = Q(0.165, -0.032, 0); const h1 = Q(0.2, 0.032, 0); s.box(Math.min(h0[0], h1[0]), Math.min(h0[1], h1[1]), 0.27 * k, Math.max(h0[0], h1[0]), Math.max(h0[1], h1[1]), 0.365 * k, m); // baard
  const c = Q(0.14, 0, 0); s.cyl(c[0], c[1], 0.044 * k, 0.41 * k, 0.49 * k, g); s.cyl(c[0], c[1], 0.049 * k, 0.41 * k, 0.425 * k, g); s.cyl(c[0], c[1], 0.049 * k, 0.475 * k, 0.49 * k, g); s.cap(Q(-0.17, 0, 0.24), Q(-0.2, 0, 0.08), 0.013 * k, m);
  for (const b of [-1, 1]) for (let i = 0; i < 6; i++) s.rcone(Q(0.07 - i * 0.008, b * 0.072, 0.235 + i * 0.014), Q(-0.12 - i * 0.012, b * 0.08, 0.27 + i * 0.045), 0.018 * k, 0.012 * k, g);
});

// ---------- haven ----------
// Eigen assen voor een havenhuis: u = naar het water, v = opzij (variant 0..3 = het water ligt aan +x, +y, -x, -y). Het water ligt op
// z = 0 en begint rond u = 0,5; de vissersboten van het spel liggen aan de steiger rond u = 1,1 en v = ±0,34 (town.js): hou dat vrij.
// v > 0 is altijd de kant die de speler ziet (het ontwerp wordt zo nodig gespiegeld): hoog achteraan (v < 0), laag vooraan.
export function shore(s, variant = 0) {
  const side = ((variant % 4) + 4) % 4; const dx = [1, 0, -1, 0][side]; const dy = [0, 1, 0, -1][side]; const X = dx !== 0; const mir = side === 1 || side === 2 ? -1 : 1;
  const U = (u, v) => [dx * u - dy * v * mir, dy * u + dx * v * mir]; const turn = (a) => { const [x, y] = U(Math.cos(a), Math.sin(a)); return Math.atan2(y, x); }; const P = (u, v, z) => [...U(u, v), z];
  const R = (u0, v0, u1, v1) => { const [a, b] = U(u0, v0); const [c, d] = U(u1, v1); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; };
  const al = X ? 'x' : 'y'; const ac = X ? 'y' : 'x'; // de as langs u en langs v
  const F = (n) => { const [x, y] = n[1] === 'u' ? U(n[0] === '-' ? -1 : 1, 0) : U(0, n[0] === '-' ? -1 : 1); return Math.abs(x) > 0.5 ? (x > 0 ? '+x' : '-x') : y > 0 ? '+y' : '-y'; };
  const K2 = {
    side, dx, dy, mir, U, P, R, al, ac, F, turn,
    // kant ('+u' = naar het water, '-u', '+v', '-v') op een gevel u of v = c: geeft [kant in de wereld, vlak, midden langs de muur]
    on: (n, c, a) => { const [x, y] = n[1] === 'u' ? U(c, a) : U(a, c); const f = F(n); return f[1] === 'x' ? [f, x, y] : [f, y, x]; },
    box: (u0, v0, z0, u1, v1, z1, m) => { const r = R(u0, v0, u1, v1); return s.box(r[0], r[1], z0, r[2], r[3], z1, m); },
    cyl: (u, v, r, z0, z1, m) => { const [x, y] = U(u, v); return s.cyl(x, y, r, z0, z1, m); },
    cone: (u, v, r, z0, z1, m) => { const [x, y] = U(u, v); return s.cone(x, y, r, z0, z1, m); },
    ell: (u, v, z, ru, rv, rz, m, zm) => { const [x, y] = U(u, v); return s.ell(x, y, z, X ? ru : rv, X ? rv : ru, rz, m, zm); },
    cap: (a, b, r, m) => s.cap(P(...a), P(...b), r, m), rcone: (a, b, r0, r1, m) => s.rcone(P(...a), P(...b), r0, r1, m),
    frustum: (u, v, r0, r1, z0, z1, m, top = true) => { const [x, y] = U(u, v); return s.frustum(x, y, r0, r1, z0, z1, m, null, top); },
    hcyl: (ax, c, z, r, a0, a1, m) => { const [p, q] = ax === 'u' ? [U(a0, c), U(a1, c)] : [U(c, a0), U(c, a1)]; const w = ax === 'u' ? al : ac; const i = w === 'x' ? 0 : 1; return s.hcyl(w, p[1 - i], z, r, Math.min(p[i], q[i]), Math.max(p[i], q[i]), m); },
    gable: (u0, v0, u1, v1, z, h, ax, m, oh) => s.gable(...R(u0, v0, u1, v1), z, h, ax === 'u' ? al : ac, m, oh), hip: (u0, v0, u1, v1, z, h, m, oh) => s.hip(...R(u0, v0, u1, v1), z, h, m, oh),
    hull: (pts, m) => hull(s, pts.map((p) => P(...p)), m),
    pane: (n, c, a0, a1, z0, z1, m, d) => { const [f, q, am] = K2.on(n, c, (a0 + a1) / 2); const w = Math.abs(a1 - a0) / 2; return pane(s, f, q, am - w, am + w, z0, z1, m, d); },
    deck: (c = '#a5794b', bw = 0.045) => ({ k: 'boards', c: K.rgb(c), bw, ax: ac }), // planken dwars op de steiger
    // Steiger van u0 tot u1 rond v: planken op balken, palen met een touw, op het einde meerpalen
    pier: (u0, u1, o = {}) => {
      const v = o.v || 0; const w = o.w || 0.11; const z = o.z || 0.09; const pm = o.post || { k: 'bark', c: K.rgb('#6b4a2e') }; const r = o.r || 0.02; const st = o.step || 0.27; const cap = o.cap;
      K2.box(u0, v - w, z - 0.018, u1, v + w, z, o.m || K2.deck(o.c)); for (const q of [-w * 0.72, w * 0.72]) K2.box(u0, v + q - 0.014, z - 0.045, u1 - 0.01, v + q + 0.014, z - 0.018, K.mat.wood(o.beam || '#5e4027'));
      const n = Math.max(1, Math.round((u1 - 0.03 - Math.max(u0, 0.5)) / st));
      for (let i = 0; i <= n; i++) { const u = Math.max(u0 + 0.03, 0.5) + ((u1 - 0.03 - Math.max(u0 + 0.03, 0.5)) * i) / n; for (const sg of [-1, 1]) { const q = v + sg * (w + r * 0.5); const end = i === n; const h = end ? (o.endH ?? 0.13) : o.h ?? 0.05; K2.cyl(u, q, end ? r * 1.2 : r, -0.12, z + h, pm); if (cap) cap(u, q, z + h, end); if (end && o.rope !== false) K2.cyl(u, q, r * 1.45, z + h * 0.45, z + h * 0.45 + 0.028, K.mat.plain('#c9b48a')); } }
      return z;
    },
    // opgerold touw, een mand vis, een net over een rek, een tros aan een ring
    coil: (u, v, z = 0, k = 1) => { for (const [r, h] of [[0.045, 0], [0.04, 0.012], [0.034, 0.024]]) K2.cyl(u, v, r * k, z + h * k, z + (h + 0.012) * k, { k: 'wicker', c: K.rgb('#c4ab78') }); K2.cyl(u, v, 0.016 * k, z + 0.03 * k, z + 0.0365 * k, K.mat.plain('#6b5a3c')); },
    fish: (u, v, z = 0, k = 1, m = { k: 'wicker', c: K.rgb('#b8965a') }) => { K2.frustum(u, v, 0.042 * k, 0.052 * k, z, z + 0.05 * k, m); for (let i = 0; i < 7; i++) { const a = i * 2.4; const [x, y] = U(u + Math.cos(a) * 0.022 * k, v + Math.sin(a) * 0.022 * k); s.oell([x, y, z + (0.054 + (i % 3) * 0.006) * k], [[Math.cos(a * 1.7), Math.sin(a * 1.7), 0.2], [-Math.sin(a * 1.7), Math.cos(a * 1.7), 0], [0, 0, 1]], [0.028 * k, 0.009 * k, 0.008 * k], K.mat.metal(['#a9b9c4', '#c8d2d8', '#8fa3b0'][i % 3])); } },
    nets: (u0, v0, u1, v1, h = 0.27, o = {}) => { const m = o.post || { k: 'bark', c: K.rgb('#6b4a2e') }; const z = o.z || 0; for (const [u, v] of [[u0, v0], [u1, v1]]) K2.cap([u, v, z], [u, v, z + h + 0.02], 0.011, m); K2.cap([u0, v0, z + h], [u1, v1, z + h], 0.009, m); const n = 4; const nm = { k: 'net', c: K.rgb(o.c || '#a3946c'), c2: K.rgb(o.c2 || '#5a523c') }; const D = Math.hypot(u1 - u0, v1 - v0); const nu = -(v1 - v0) / D; const nv = (u1 - u0) / D;
      for (let i = 0; i < n; i++) { const a = (i / n) * 0.92 + 0.04; const b = ((i + 1) / n) * 0.92 + 0.04; const L = h * (0.62 + 0.16 * ((i * 7) % 3)); const q = i % 2 ? 0.014 : -0.012; const p = (t, zz, off) => [u0 + (u1 - u0) * t + nu * off, v0 + (v1 - v0) * t + nv * off, z + zz]; K2.hull([p(a, h + 0.004, -0.004), p(b, h + 0.004, -0.004), p(a, h - L, q - 0.004), p(b, h - L + 0.03, q - 0.004), p(a, h + 0.004, 0.004), p(b, h + 0.004, 0.004), p(a, h - L, q + 0.004), p(b, h - L + 0.03, q + 0.004)], nm); }
      for (let i = 0; i < 5; i++) { const t = 0.1 + i * 0.2; K2.ell(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, z + h - 0.012, 0.012, 0.012, 0.014, K.mat.plain(['#c8642e', '#e0c79a'][i % 2])); } },
    // hijskraan op (u, v): paal, arm naar het water, last aan een touw
    crane: (u, v, z, h, o = {}) => { const m = o.m || K.mat.wood('#7a5230'); const r = o.r || 0.2; const a = o.a || 0; const eu = u + r * Math.cos(a); const ev = v + r * Math.sin(a); const top = z + h; K2.cyl(u, v, 0.022, z, top, m); K2.cap([u - (eu - u) * 0.35, v - (ev - v) * 0.35, top - 0.05], [eu, ev, top + 0.05], 0.014, m); K2.cap([u, v, top - 0.2], [u + (eu - u) * 0.6, v + (ev - v) * 0.6, top + 0.01], 0.01, m); K2.cap([eu, ev, top + 0.04], [eu, ev, z + h * 0.44], 0.0045, K.mat.plain('#cdbb92')); const [x, y] = U(eu, ev); if (o.load) o.load(eu, ev, z + h * 0.44); else s.box(x - 0.038, y - 0.038, z + h * 0.44 - 0.07, x + 0.038, y + 0.038, z + h * 0.44, K.mat.wood('#a8743f')); },
    // iemand op de kade: kijkt naar yaw (0 = het water), staat stil in het beeld (still) of leeft op het erf
    man: (u, v, z, yaw, L, mode = 'idle', f = 0) => { const [x, y] = U(u, v); const i0 = s.prims.length; const q = K.figXf(s, x, y); K.man(at(q, 0, 0, z), { civ: o2.civ, ...L }, mode, f); const a = turn(yaw); if (a) poseRange(s.prims, i0, s.prims.length, rotZ(a), s.pt([x, y, 0])); },
    // visser met een hengel op het einde van de steiger; b = kant (1 of -1) waar hij uitgooit
    angler: (u, v, z, b, L = {}) => { K2.man(u, v, z, b * 1.25, L, 'idle', 0); K2.cap([u + 0.04, v + b * 0.06, z + 0.2], [u + 0.18, v + b * 0.34, z + 0.44], 0.0055, K.mat.wood('#c9a05e')); K2.cap([u + 0.18, v + b * 0.34, z + 0.44], [u + 0.2, v + b * 0.4, 0.0], 0.002, K.mat.plain('#e8e2d0')); },
    // een boot op het droge (helling, botenhuis): midden op (u, v), z hoog, de boeg naar yaw, k = grootte
    // (pitch: boeg naar beneden)
    boat: (civ, kind, u, v, z, yaw, k = 1, pitch = 0) => { const [x, y] = U(u, v); const i0 = s.prims.length; buildBoat(K.xf(s, k, x, y), civ, kind, 0); poseRange(s.prims, i0, s.prims.length, mulM(rotZ(turn(yaw)), rotY(pitch)), s.pt([x, y, 0]), [0, 0, z]); mark(s.prims, i0); },
    live: (u, v, L, mode = 'idle', f = 0) => { const [x, y] = U(u, v); K.fig(s, x, y, L, mode, f); },
  };
  const o2 = { civ: undefined }; K2.as = (civ) => { o2.civ = civ; return K2; };
  return K2;
}
