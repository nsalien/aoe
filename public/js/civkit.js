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
import { rgb } from './render3d.js';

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
  foliage: (c = '#4b7032', c2 = null) => ({ k: 'foliage', c: rgb(c), c2: c2 ? rgb(c2) : null }),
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

// Boompjes en planten voor erven en pleinen (laag aantal vormen)
export const plant = {
  palm(s, x, y, h = 0.6) {
    s.cap([x, y, 0], [x + 0.03, y + 0.015, h], 0.02, K.mat.wood('#8a6a44'));
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; s.ell(x + 0.03 + Math.cos(a) * 0.09, y + 0.015 + Math.sin(a) * 0.09, h - 0.03, 0.1, 0.1, 0.022, M.foliage('#5d8f2e')); }
  },
  cypress(s, x, y, h = 0.55) { s.cyl(x, y, 0.012, 0, 0.06, K.mat.wood('#5a3a1e')); s.ell(x, y, 0.05 + h * 0.5, 0.05, 0.05, h * 0.5, M.foliage('#3a5a28')); },
  olive(s, x, y, r = 0.12) { s.cap([x, y, 0], [x + 0.02, y, 0.16], 0.018, K.mat.wood('#6a5a44')); s.ell(x + 0.02, y, 0.22, r, r, r * 0.7, M.foliage('#7a8a5a', '#a6b08a')); },
  cherry(s, x, y, r = 0.13) { s.cap([x, y, 0], [x + 0.02, y + 0.01, 0.18], 0.016, K.mat.wood('#4a3428')); s.ell(x + 0.02, y + 0.01, 0.25, r, r, r * 0.75, M.blossom()); },
  pine(s, x, y, r = 0.1) { // gesnoeide den: een kromme stam met platte wolken naald
    s.cap([x, y, 0], [x + 0.03, y, 0.16], 0.015, K.mat.wood('#5a4030'));
    s.ell(x + 0.03, y, 0.18, r, r * 0.9, r * 0.35, M.foliage('#2f5a34'));
    s.ell(x - 0.02, y + 0.03, 0.27, r * 0.7, r * 0.65, r * 0.3, M.foliage('#2f5a34'));
  },
  bush(s, x, y, r = 0.06, c = '#4f7a34') { s.ell(x, y, r * 0.8, r, r, r * 0.9, M.foliage(c)); },
};
