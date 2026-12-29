// 3D-modellen van de spullen in en rond de stad (voor render3d.js): lantaarns, een put, struiken, bloemen, fruitbomen,
// tonnen, kisten, hooi, karren, banken, houtstapels, vogelverschrikkers, hekjes, rotsblokken, goudaders, stronken en
// bessenstruiken. Voet op (0, 0, 0); x, y in tegels, z omhoog (zie render3d.js). Zelfde maten als de getekende versies
// in towndress.js en art.js, zodat ze er naadloos in passen.
import { Scene, rgb } from './render3d.js';
import { shipScene } from './boats3d.js';
import { critterScene } from './critters3d.js';
import { hull, prism } from './shapes.js';
import { royalScene, depotScene } from './royal3d.js';
import { XMAS_PROPS } from './xmas3d.js';

const TAU = Math.PI * 2;
const plain = (c, shiny = false) => ({ k: 'plain', c: rgb(c), shiny });
const metal = (c = '#4d4f54') => ({ k: 'plain', c: rgb(c), shiny: true });
const wood = (c = '#7d5128', bw = 0.03) => ({ k: 'wood', c: rgb(c), bw });
const bark = (c = '#5c3d22') => ({ k: 'bark', c: rgb(c) });
const leaf = (c) => ({ k: 'leaf', c: rgb(c) });
const cloth = (c) => ({ k: 'cloth', c: rgb(c) });
const rockM = (c = '#8f887c') => ({ k: 'rock', c: rgb(c) });

// vaste "toevalsgetallen" per model (zelfde beeld bij elke keer renderen)
function rnd(seed) {
  let s = (seed * 2654435761 + 1013904223) >>> 0;
  return () => { s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0; return s / 4294967296; };
}

// ---------- onderdelen ----------

// ton: staande planken, een buik, twee ijzeren banden en een deksel
function barrel(s, x, y, z0, c = '#7d5128') {
  s.cyl(x, y, 0.074, z0, z0 + 0.23, wood(c, 0.022));
  s.ell(x, y, z0 + 0.115, 0.081, 0.081, 0.085, wood(c, 0.022));
  for (const z of [0.045, 0.17]) s.cyl(x, y, 0.083, z0 + z, z0 + z + 0.016, metal('#3e4046'));
  s.cyl(x, y, 0.069, z0 + 0.229, z0 + 0.234, plain('#a8743f'));
  s.cyl(x, y, 0.012, z0 + 0.233, z0 + 0.238, plain('#5a3a1e')); // stop
}

// liggende stam langs x (zaagkanten met jaarringen)
function logX(s, x0, x1, y, z, r, c) { s.hcyl('x', y, z, r, x0, x1, bark(c)); }

// rotsblok: een convex veelvlak met willekeurige vlakken, voet op de grond
export function rockShape(s, v, cx, cy, rx, ry, rz, mat) {
  const R = rnd(v * 97 + 13);
  const planes = [[0, 0, -1, 0]];
  const n = 11;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + R() * 0.5;
    const up = 0.15 + R() * 0.75;
    const nx = Math.cos(a) * (1 - up * 0.6); const ny = Math.sin(a) * (1 - up * 0.6); const nz = up;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const ux = nx / l; const uy = ny / l; const uz = nz / l;
    // afstand tot het midden volgens de ellipsoïde, met wat variatie
    const d = Math.sqrt((ux * rx) ** 2 + (uy * ry) ** 2 + (uz * rz) ** 2) * (0.82 + R() * 0.2);
    planes.push([ux, uy, uz, ux * cx + uy * cy + d]);
  }
  planes.push([0, 0, 1, rz * 1.6]);
  s.poly(planes, [cx - rx * 1.2, cy - ry * 1.2, 0, cx + rx * 1.2, cy + ry * 1.2, rz * 1.7], mat);
}

const mix3 = (a, b, t) => { const p = rgb(a); const q = rgb(b); return p.map((x, i) => x + (q[i] - x) * t); };
// Een tros bladeren: een donkere kern met bolletjes blad errond, met een rafelige rand (`cut`, zie leafGap in render3d.js),
// lichter bovenaan en naar de zon. pal = [donker, midden, licht]; n = aantal bolletjes; q = hun grootte t.o.v. de tros.
const CUT = 34;
// mat.w = dit blad beweegt in de wind (om de andere tros; de kern en de rest van de kruin blijven op hun plaats, zie `sway`)
export function tuftOf(s, x, y, z, rx, rz, pal, R, n, q = 0.45, low = -0.5) {
  const w = (s.tufts = (s.tufts || 0) + 1) & 1;
  s.ell(x, y, z, rx * 0.8, rx * 0.8, rz * 0.8, { k: 'leaf', c: rgb(pal[0]), cut: CUT });
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n; const sn = 1 - t * (1 - low); const c = Math.sqrt(Math.max(0, 1 - sn * sn)); // gelijkmatig over de bol (gulden hoek)
    const a = k * 2.39996 + (R() - 0.5) * 1.1; const d = 0.66 + R() * 0.22;
    const ux = Math.cos(a) * c; const uy = Math.sin(a) * c;
    const r = rx * q * (0.8 + R() * 0.5);
    const lit = Math.max(0, Math.min(1, 0.44 + sn * 0.42 + ux * -0.2 + uy * 0.1 + (R() - 0.5) * 0.4));
    const col = lit < 0.5 ? mix3(pal[0], pal[1], lit * 2) : mix3(pal[1], pal[2], lit * 2 - 1);
    s.ell(x + ux * rx * d, y + uy * rx * d, z + sn * rz * d, r, r, r * 0.78, { k: 'leaf', c: col, cut: CUT, w });
  }
}
const pal3 = (c) => [mix3(c, '#1a2a16', 0.5), mix3(c, '#2a3a1c', 0.12), mix3(c, '#c8c878', 0.26)].map((v) => `#${v.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('')}`);
function bushBlobs(s, col, seed = 3, scale = 1) {
  const pal = pal3(col); const R = rnd(seed * 17 + 5);
  for (const [x, y, z, r] of [[-0.055, 0.06, 0.07, 0.085], [0.065, -0.055, 0.07, 0.082], [0, 0, 0.115, 0.1], [0.07, 0.06, 0.055, 0.07], [-0.05, -0.055, 0.09, 0.07]]) {
    tuftOf(s, x * scale, y * scale, z * scale, r * scale * (0.9 + R() * 0.2), r * scale * 0.86, pal, R, 8, 0.5, -0.4);
  }
}

// ---------- bomen (zelfde soorten en kleuren als de getekende in nature.js) ----------
const LEAF = {
  oak: ['#22401f', '#456b2c', '#7d9a45'], oakY: ['#314c20', '#5d7d30', '#99ab50'], oakD: ['#1c361f', '#375a2b', '#647f3d'],
  autumn: ['#6a3c1a', '#a9662a', '#d8a04a'], autumnR: ['#5c2719', '#96432a', '#c97648'], birch: ['#3f5f26', '#6b8c3b', '#a5b861'],
  pine: ['#152f22', '#234a30', '#4a7048'], spruce: ['#142c28', '#22453b', '#456a5a'],
};
// Een kruin uit losse bladmassa's op takken, met lucht ertussen: zo zie je diepte en hier en daar een tak.
function crown(s, x, y, z, rx, rz, pal, seed, n = 7) {
  const R = rnd(seed * 31 + 7);
  tuftOf(s, x, y, z + rz * 0.12, rx * 0.66, rz * 0.68, pal, R, 11, 0.45, -0.3);
  const a0 = R() * TAU;
  for (let k = 0; k < n; k++) {
    const a = a0 + k * 2.4 + (R() - 0.5) * 0.5; const up = -0.42 + ((k * 0.618) % 1) * 1.15; const c = Math.sqrt(Math.max(0.1, 1 - up * up * 0.85));
    const r = 0.4 + R() * 0.16; const d = 1.08 - r;
    tuftOf(s, x + Math.cos(a) * c * rx * d, y + Math.sin(a) * c * rx * d, z + up * rz * d, rx * r, rz * r * 0.82, pal, R, 8, 0.52, -0.5);
  }
}
function trunk3(s, x, y, h, r, c = '#5d4129') {
  s.rcone([x, y, 0], [x + 0.004, y, h], r * 1.15, r * 0.72, bark(c));
  for (const [a, l] of [[0.35, 1.9], [2.3, 1.6], [4.2, 1.8]]) s.rcone([x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, r * 0.9], [x + Math.cos(a) * r * l, y + Math.sin(a) * r * l, 0.002], r * 0.55, r * 0.2, bark(c)); // wortelvoet
}
// takken die van de stam naar de kruin lopen
function limbs(s, x, y, z0, z1, spread, k, c, seed) {
  const R = rnd(seed + 3);
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + R(); const l = spread * (0.7 + R() * 0.4); s.rcone([x, y, z0 + i * 0.012 * k], [x + Math.cos(a) * l, y + Math.sin(a) * l, z1 + R() * 0.05 * k], 0.017 * k, 0.007 * k, bark(c)); }
}
function oak3(s, x, y, k, pal, seed) {
  trunk3(s, x, y, 0.34 * k, 0.033 * k);
  limbs(s, x, y, 0.19 * k, 0.38 * k, 0.15 * k, k, '#523821', seed);
  crown(s, x, y, 0.54 * k, 0.25 * k, 0.24 * k, pal, seed, 8);
}
function round3(s, x, y, k, pal, seed) {
  trunk3(s, x, y, 0.28 * k, 0.029 * k);
  limbs(s, x, y, 0.16 * k, 0.32 * k, 0.11 * k, k * 0.85, '#523821', seed);
  crown(s, x, y, 0.45 * k, 0.215 * k, 0.215 * k, pal, seed, 7);
}
function birch3(s, x, y, k, pal, seed) {
  s.rcone([x, y, 0], [x + 0.012 * k, y, 0.66 * k], 0.022 * k, 0.009 * k, bark('#ddd8cb'));
  const R = rnd(seed + 7);
  for (let i = 0; i < 7; i++) { const z = (0.04 + R() * 0.4) * k; const a = R() * TAU * 0.5 - 0.6; s.ell(x + Math.cos(a) * 0.019 * k, y + Math.sin(a) * 0.019 * k, z, 0.008 * k, 0.008 * k, 0.004 * k, plain('#2b2722')); }
  const g = rnd(seed * 5 + 1);
  for (let i = 0; i < 7; i++) { const t = i / 6; const a = i * 2.4 + g(); const w = (0.115 - Math.abs(t - 0.32) * 0.085) * k; tuftOf(s, x + Math.cos(a) * w * 0.65, y + Math.sin(a) * w * 0.65, (0.34 + t * 0.4) * k, w * 0.9, w * 0.85, pal, g, 8, 0.52, -0.6); }
}
function poplar3(s, x, y, k, pal, seed) {
  trunk3(s, x, y, 0.22 * k, 0.025 * k);
  const g = rnd(seed * 5 + 2);
  for (let i = 0; i < 9; i++) { const t = i / 8; const a = i * 2.4 + g(); const w = (0.062 + Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * 0.062) * k; tuftOf(s, x + Math.cos(a) * w * 0.4, y + Math.sin(a) * w * 0.4, (0.2 + t * 0.7) * k, w, w * 1.15, pal, g, 7, 0.52, -0.6); }
}
// naaldboom: kransen van takken die licht doorhangen, met naaldwaaiers; boven smal, onderaan breed en donker
function conifer3(s, x, y, k, pal, tiers, width, height, droop = 0.06) { // droop = hoe ver de takken doorhangen
  const H = (height / 39.19) * 1.1 * k; const Wd = (width / 45) * 1.02 * k; const R = rnd(tiers * 13 + width * 7);
  s.rcone([x, y, 0], [x, y, H * 0.9], 0.025 * k, 0.005 * k, bark('#4a3220'));
  const n = tiers * 2 + 3; const z0 = 0.1 * k;
  for (let i = 0; i < n; i++) {
    const t = i / n; const z = z0 + H * (t * 0.98); const w = Wd * Math.pow(1 - t, 0.82) * (0.92 + R() * 0.16) + 0.012 * k;
    const hh = (H / n) * 1.9;
    s.cone(x, y, w * 0.66, z - hh * 0.1, z + hh, { k: 'needle', c: rgb(pal[0]) });
    const m = Math.max(5, Math.round(11 * (1 - t * 0.55))); const a0 = R() * TAU;
    for (let q = 0; q < m; q++) {
      const a = a0 + (q / m) * TAU + (R() - 0.5) * 0.25; const l = w * (0.86 + R() * 0.26); const ca = Math.cos(a); const sa = Math.sin(a);
      const lit = Math.max(0, Math.min(1, 0.36 + t * 0.3 - ca * 0.22 + sa * 0.08 + (R() - 0.5) * 0.4));
      const col = lit < 0.5 ? mix3(pal[0], pal[1], lit * 2) : mix3(pal[1], pal[2], lit * 2 - 1);
      // tak: een dunner wordende waaier van de stam naar buiten, het uiteinde hangt door
      s.rcone([x + ca * l * 0.28, y + sa * l * 0.28, z + hh * 0.36], [x + ca * l, y + sa * l, z - hh * droop], w * 0.2 + 0.006 * k, w * 0.06 + 0.003 * k, { k: 'needle', c: col, w: (q + i) & 1 });
    }
  }
  s.cone(x, y, 0.02 * k, z0 + H * 0.95, z0 + H * 1.1, { k: 'needle', c: rgb(pal[1]) });
}
const TREES = [
  (s) => oak3(s, 0, 0, 1.05, LEAF.oak, 1), (s) => oak3(s, 0, 0, 1.15, LEAF.oakY, 2), (s) => oak3(s, 0, 0, 0.95, LEAF.oakD, 3), (s) => oak3(s, 0, 0, 1.1, LEAF.autumn, 4),
  (s) => round3(s, 0, 0, 1.05, LEAF.oakY, 5), (s) => round3(s, 0, 0, 1.0, LEAF.autumnR, 6), (s) => birch3(s, 0, 0, 1.05, LEAF.birch, 7), (s) => poplar3(s, 0, 0, 1.0, LEAF.oak, 8),
  (s) => conifer3(s, 0, 0, 1.0, LEAF.pine, 4, 13.5, 30), (s) => conifer3(s, 0, 0, 1.1, LEAF.pine, 4, 12.5, 33), (s) => conifer3(s, 0, 0, 1.0, LEAF.spruce, 5, 10.5, 37), (s) => conifer3(s, 0, 0, 0.95, LEAF.pine, 3, 14, 24),
  // groepjes voor dichte bossen (achteraan kleinere bomen); posities in tegels zoals de getekende (12 px opzij, 7 px hoger)
  (s) => { oak3(s, -0.41, -0.03, 0.8, LEAF.oakD, 11); oak3(s, -0.11, -0.45, 0.75, LEAF.oak, 12); oak3(s, 0, 0, 1.05, LEAF.oak, 13); },
  (s) => { conifer3(s, -0.36, -0.02, 0.85, LEAF.pine, 4, 12, 30); conifer3(s, -0.13, -0.44, 0.8, LEAF.spruce, 5, 10, 36); conifer3(s, 0, 0, 1.05, LEAF.pine, 4, 13, 31); },
  (s) => { conifer3(s, -0.42, -0.08, 0.85, LEAF.spruce, 5, 10, 36); round3(s, -0.02, -0.36, 0.8, LEAF.oakY, 14); oak3(s, 0, 0, 1.0, LEAF.oakY, 15); },
  (s) => { birch3(s, -0.38, -0.06, 0.85, LEAF.birch, 16); oak3(s, -0.09, -0.41, 0.8, LEAF.oakD, 17); round3(s, 0, 0, 1.0, LEAF.oak, 18); },
];

// ---------- bomen per volk (16 en verder; zelfde nummers als in nature.js, daar ook de keuze per volk: CIV_TREES) ----------
// kersenboom: korte donkere stam die zich splitst, brede schermkruin uit losse bloesemwolken
const SAKURA = [['#a56a80', '#dda3b6', '#fbe3ea'], ['#b07a8c', '#e6b4c3', '#fdeef2'], ['#985a74', '#d28fa8', '#f6d2de']];
function cherry3(s, x, y, k, pal, seed) {
  const R = rnd(seed); const c = bark('#3e2a22');
  s.rcone([x, y, 0], [x + 0.012 * k, y, 0.17 * k], 0.032 * k, 0.022 * k, c);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + R() * 0.5; const l = (0.13 + R() * 0.07) * k; const h = (0.3 + R() * 0.08) * k;
    s.rcone([x + 0.01 * k, y, 0.15 * k], [x + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.55, h * 0.82], 0.015 * k, 0.009 * k, c);
    s.rcone([x + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.55, h * 0.82], [x + Math.cos(a) * l * 1.2, y + Math.sin(a) * l * 1.2, h], 0.009 * k, 0.004 * k, c);
  }
  tuftOf(s, x, y, 0.42 * k, 0.13 * k, 0.09 * k, pal, R, 9, 0.5, -0.3);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + R() * 0.6; const d = (0.13 + R() * 0.1) * k; const r = (0.075 + R() * 0.035) * k;
    tuftOf(s, x + Math.cos(a) * d, y + Math.sin(a) * d, (0.31 + R() * 0.12) * k, r, r * 0.72, pal, R, 8, 0.52, -0.6);
  }
}
const NEEDLES = ['#183225', '#2c5238', '#55784d'];
// gesnoeide den: kromme stam met platte wolken naalden op een paar niveaus
function bonsaiPine3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#4a3428');
  const P = [[x, y, 0], [x + 0.06 * k, y - 0.02 * k, 0.16 * k], [x + 0.01 * k, y + 0.02 * k, 0.3 * k], [x - 0.04 * k, y + 0.01 * k, 0.46 * k]];
  for (let i = 0; i < 3; i++) s.rcone(P[i], P[i + 1], (0.03 - i * 0.007) * k, (0.023 - i * 0.007) * k, c);
  const pads = [[0.17, -0.02, 0.23, 0.11, 1], [-0.12, 0.07, 0.3, 0.115, 2], [0.1, 0.06, 0.39, 0.1, 2], [-0.12, -0.08, 0.43, 0.09, 2], [-0.03, 0, 0.51, 0.125, 3]];
  for (const [dx, dy, z, r, from] of pads) {
    s.rcone(P[from], [x + dx * k, y + dy * k, z * k], 0.011 * k, 0.005 * k, c);
    tuftOf(s, x + dx * k, y + dy * k, z * k, r * k * (0.95 + R() * 0.15), r * 0.36 * k, NEEDLES, R, 11, 0.42, 0);
  }
}
const MAPLE = ['#6a1a14', '#a93322', '#dd6c3e'];
function maple3(s, x, y, k, seed) {
  const R = rnd(seed);
  s.rcone([x, y, 0], [x, y, 0.22 * k], 0.022 * k, 0.013 * k, bark('#4a3428'));
  limbs(s, x, y, 0.12 * k, 0.28 * k, 0.1 * k, k * 0.6, '#4a3428', seed);
  tuftOf(s, x, y, 0.4 * k, 0.1 * k, 0.09 * k, MAPLE, R, 9, 0.5, -0.4);
  for (let i = 0; i < 6; i++) { const a = i * 2.4 + R(); const d = (0.08 + R() * 0.06) * k; const r = (0.06 + R() * 0.025) * k; tuftOf(s, x + Math.cos(a) * d, y + Math.sin(a) * d, (0.28 + R() * 0.12) * k, r, r * 0.7, MAPLE, R, 7, 0.52, -0.5); }
}
// bamboe: slanke gelede stengels die licht overhellen, met waaiertjes smalle bladeren
function bamboo3(s, x, y, k, seed) {
  const R = rnd(seed); const G = ['#4b6b2c', '#6c8b3c', '#93ab54'];
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + R(); const d = (0.02 + R() * 0.06) * k; const h = (0.6 + R() * 0.24) * k; const lean = (0.03 + R() * 0.05) * k;
    const bx = x + Math.cos(a) * d; const by = y + Math.sin(a) * d; const tx = bx + Math.cos(a) * lean; const ty = by + Math.sin(a) * lean;
    const c = { k: 'plain', c: rgb(i % 3 ? '#7d9a48' : '#98a85a') };
    s.rcone([bx, by, 0], [tx, ty, h], 0.0095 * k, 0.005 * k, c);
    for (let q = 1; q < 6; q++) { const t = q / 6; s.ell(bx + (tx - bx) * t, by + (ty - by) * t, h * t, 0.0105 * k, 0.0105 * k, 0.004 * k, plain('#5d7434')); }
    for (let q = 0; q < 11; q++) {
      const t = 0.5 + (q / 11) * 0.5; const b = q * 2.4 + R(); const l = (0.07 + R() * 0.05) * k; const px = bx + (tx - bx) * t; const py = by + (ty - by) * t;
      s.rcone([px, py, h * t], [px + Math.cos(b) * l, py + Math.sin(b) * l, h * t - l * (0.15 + R() * 0.5)], 0.013 * k, 0.003 * k, { k: 'leaf', c: mix3(G[q % 2], G[1 + (q % 2)], R()), w: q & 1 });
    }
  }
}
function azalea3(s, x, y, k, seed) {
  const R = rnd(seed); const pk = ['#8c2f63', '#cc5a94', '#f2a4c8'];
  tuftOf(s, x, y, 0.055 * k, 0.11 * k, 0.07 * k, pal3('#44652f'), R, 12, 0.42, -0.1);
  for (let i = 0; i < 7; i++) { const a = i * 2.4 + R(); const d = (0.03 + R() * 0.06) * k; tuftOf(s, x + Math.cos(a) * d, y + Math.sin(a) * d, (0.075 + R() * 0.03) * k, 0.038 * k, 0.028 * k, pk, R, 6, 0.5, -0.2); }
}
// dadelpalm: slanke geringde stam, een kroon van gebogen veren met blaadjes, trossen dadels
function palm3(s, x, y, k, seed, h = 0.78) {
  const R = rnd(seed); const c = bark('#7b6248');
  const top = [x + 0.05 * k, y + 0.02 * k, h * k];
  s.rcone([x, y, 0], [x + 0.018 * k, y + 0.008 * k, h * 0.5 * k], 0.031 * k, 0.022 * k, c);
  s.rcone([x + 0.018 * k, y + 0.008 * k, h * 0.5 * k], top, 0.022 * k, 0.019 * k, c);
  for (let q = 1; q < 11; q++) { const t = q / 11; s.cyl(x + 0.05 * k * t * t, y + 0.02 * k * t * t, (0.031 - t * 0.009) * k, h * t * k, (h * t + 0.012) * k, bark('#5f4a34')); }
  s.ell(top[0], top[1], top[2], 0.032 * k, 0.032 * k, 0.035 * k, leaf('#5a6a30'));
  const G = ['#37522a', '#56743a', '#8b9c52'];
  for (let i = 0; i < 13; i++) {
    const up = i < 5 ? 0.95 : 0.42; const a = i * 2.4 + R() * 0.3; const l = (i < 5 ? 0.2 : 0.26) * k * (0.9 + R() * 0.2); const ca = Math.cos(a); const sa = Math.sin(a);
    const P = [0, 0.33, 0.66, 1].map((t) => [top[0] + ca * l * t, top[1] + sa * l * t, top[2] + (up * t - 0.95 * t * t) * l * 0.9 + 0.01 * k]);
    const col = (R2) => ({ k: 'leaf', c: mix3(G[ca > 0.2 ? 0 : 1], G[ca > 0.2 ? 1 : 2], R2), w: i & 1 });
    for (let q = 0; q < 3; q++) s.rcone(P[q], P[q + 1], (0.008 - q * 0.002) * k, (0.006 - q * 0.002) * k, col(0.9));
    for (let q = 1; q < 10; q++) { // blaadjes aan weerszijden, naar buiten en omlaag
      const t = q / 9.5; const seg = Math.min(2, Math.floor(t * 3)); const f = t * 3 - seg; const b = P[seg].map((v, n) => v + (P[seg + 1][n] - v) * f); const w = (0.075 * Math.sin(Math.PI * (0.18 + t * 0.78)) + 0.012) * k;
      for (const sd of [-1, 1]) s.rcone(b, [b[0] - sa * sd * w + ca * w * 0.55, b[1] + ca * sd * w + sa * w * 0.55, b[2] - w * 0.55], 0.0085 * k, 0.0025 * k, col(R()));
    }
  }
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; s.ell(top[0] + Math.cos(a) * 0.035 * k, top[1] + Math.sin(a) * 0.035 * k, top[2] - 0.035 * k, 0.014 * k, 0.014 * k, 0.024 * k, plain('#9a5a24')); }
}
// acacia: dunne stam die zich splitst en een platte schermkruin
function acacia3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#5a4030'); const G = ['#434f25', '#727f3a', '#a9ae5e'];
  s.rcone([x, y, 0], [x + 0.01 * k, y, 0.2 * k], 0.025 * k, 0.016 * k, c);
  for (const a of [0.4, 1.9, 3.2, 4.8]) s.rcone([x + 0.01 * k, y, 0.17 * k], [x + Math.cos(a) * 0.14 * k, y + Math.sin(a) * 0.14 * k, 0.42 * k], 0.013 * k, 0.005 * k, c);
  for (let i = 0; i < 8; i++) { const a = i * 2.4 + R() * 0.5; const d = i ? (0.1 + R() * 0.09) * k : 0; const r = (0.085 + R() * 0.035) * k; tuftOf(s, x + Math.cos(a) * d, y + Math.sin(a) * d, (0.44 + R() * 0.045) * k, r, r * 0.36, G, R, 9, 0.45, -0.15); }
}
function papyrus3(s, x, y, k, seed) {
  const R = rnd(seed); const st = plain('#5b7434');
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + R(); const d = (0.02 + R() * 0.07) * k; const h = (0.28 + R() * 0.2) * k; const bx = x + Math.cos(a) * d; const by = y + Math.sin(a) * d;
    s.rcone([x + Math.cos(a) * d * 0.3, y + Math.sin(a) * d * 0.3, 0], [bx, by, h], 0.006 * k, 0.004 * k, st);
    for (let q = 0; q < 12; q++) { const b = q * 2.4; const l = (0.035 + (q % 3) * 0.008) * k; const u = 0.9 - (q / 12) * 1.1; s.rcone([bx, by, h], [bx + Math.cos(b) * l, by + Math.sin(b) * l, h + u * l], 0.0045 * k, 0.0022 * k, { k: 'leaf', c: mix3('#65803a', '#b3b768', R()), w: i & 1 }); }
  }
}
// olijfboom: gedraaide grijze stam en een zilvergroene, losse kruin
function olive3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#6e6656'); const G = ['#3d482f', '#6d7a52', '#aab48e'];
  s.rcone([x, y, 0], [x + 0.045 * k, y + 0.03 * k, 0.13 * k], 0.042 * k, 0.028 * k, c);
  s.rcone([x + 0.045 * k, y + 0.03 * k, 0.13 * k], [x - 0.03 * k, y, 0.27 * k], 0.026 * k, 0.013 * k, c);
  s.rcone([x + 0.045 * k, y + 0.03 * k, 0.13 * k], [x + 0.11 * k, y - 0.03 * k, 0.29 * k], 0.02 * k, 0.009 * k, c);
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + R() * 0.6; const d = i ? (0.08 + R() * 0.08) * k : 0; const r = (0.07 + R() * 0.03) * k; tuftOf(s, x + 0.02 * k + Math.cos(a) * d, y + Math.sin(a) * d, (i ? 0.29 + R() * 0.11 : 0.38) * k, r, r * 0.76, G, R, 8, 0.5, -0.5); }
}
function cypress3(s, x, y, k, h = 0.85) {
  const R = rnd(Math.round((x + 2) * 71 + h * 100)); const G = ['#14291a', '#264529', '#4d683c'];
  s.cyl(x, y, 0.016 * k, 0, 0.08 * k, bark('#4a3020'));
  for (let i = 0; i < 11; i++) { const t = i / 10; const w = (0.03 + 0.05 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.8))) * k * (1 - t * 0.2); const a = i * 2.4; tuftOf(s, x + Math.cos(a) * w * 0.18, y + Math.sin(a) * w * 0.18, (0.09 + t * (h - 0.09)) * k, w, w * 1.5, G, R, 9, 0.45, -0.6); }
}
function pomegranate3(s, x, y, k, seed) {
  const R = rnd(seed); const G = ['#22401f', '#3c6230', '#6d8a45'];
  s.rcone([x, y, 0], [x, y, 0.15 * k], 0.021 * k, 0.013 * k, bark('#5a4030'));
  for (let i = 0; i < 7; i++) { const a = i * 2.4 + R(); const d = i ? 0.07 * k : 0; tuftOf(s, x + Math.cos(a) * d, y + Math.sin(a) * d, (i ? 0.2 + R() * 0.08 : 0.27) * k, 0.07 * k, 0.06 * k, G, R, 8, 0.5, -0.5); }
  for (let i = 0; i < 7; i++) { const a = R() * TAU; s.ell(x + Math.cos(a) * 0.125 * k, y + Math.sin(a) * 0.125 * k, (0.17 + R() * 0.11) * k, 0.017 * k, 0.017 * k, 0.018 * k, plain('#b8321f')); }
}
TREES.push(
  (s) => cherry3(s, 0, 0, 1.05, SAKURA[0], 21), (s) => cherry3(s, 0, 0, 0.95, SAKURA[1], 22), (s) => cherry3(s, 0, 0, 1.12, SAKURA[2], 23), // 16-18
  (s) => bonsaiPine3(s, 0, 0, 1.0, 24), (s) => maple3(s, 0, 0, 1.0, 25), (s) => bamboo3(s, 0, 0, 1.0, 26), (s) => azalea3(s, 0, 0, 1.0, 27), // 19-22
  (s) => palm3(s, 0, 0, 1.0, 28), (s) => acacia3(s, 0, 0, 1.0, 29), (s) => papyrus3(s, 0, 0, 1.0, 30), (s) => olive3(s, 0, 0, 1.0, 31), // 23-26
  (s) => cypress3(s, 0, 0, 1.0), (s) => poplar3(s, 0, 0, 0.95, LEAF.birch, 32), (s) => pomegranate3(s, 0, 0, 1.0, 33), // 27-29
  // groepjes per volk (30-35): kersen, bamboe, palmen, olijven, cipressen, den met esdoorn
  (s) => { cherry3(s, -0.4, -0.05, 0.8, SAKURA[1], 34); cherry3(s, -0.08, -0.42, 0.78, SAKURA[2], 35); cherry3(s, 0, 0, 1.05, SAKURA[0], 36); },
  (s) => { bamboo3(s, -0.35, -0.05, 0.9, 37); bamboo3(s, -0.05, -0.38, 0.95, 38); bamboo3(s, 0, 0, 1.0, 39); },
  (s) => { palm3(s, -0.38, -0.06, 0.85, 40, 0.7); palm3(s, -0.08, -0.4, 0.9, 41, 0.85); palm3(s, 0, 0, 1.0, 42); },
  (s) => { olive3(s, -0.4, -0.05, 0.85, 43); olive3(s, -0.08, -0.4, 0.8, 44); olive3(s, 0, 0, 1.0, 45); },
  (s) => { cypress3(s, -0.36, -0.04, 0.9, 0.8); cypress3(s, -0.06, -0.38, 0.95, 0.9); cypress3(s, 0, 0, 1.0); },
  (s) => { bonsaiPine3(s, -0.38, -0.05, 0.85, 46); maple3(s, -0.06, -0.4, 0.85, 47); cherry3(s, 0, 0, 1.0, SAKURA[0], 48); },
);

// ---------- Chinezen, Turken en Vikingen (36 en verder) ----------
// treurwilg: takken die omhoog en naar buiten lopen, met gordijnen van hangende twijgen (die bewegen in de wind)
const WILLOW = ['#465a22', '#7c9438', '#b9c868'];
function willow3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#5b4a37'); const fork = [x + 0.03 * k, y - 0.01 * k, 0.2 * k];
  s.rcone([x, y, 0], fork, 0.043 * k, 0.03 * k, c);
  for (const [a, l] of [[0.4, 0.085], [2.4, 0.075], [4.3, 0.08]]) s.rcone([x, y, 0.035 * k], [x + Math.cos(a) * l * k, y + Math.sin(a) * l * k, 0.002], 0.022 * k, 0.007 * k, c);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + R() * 0.4; const l = (0.13 + R() * 0.05) * k; const m = [fork[0] + Math.cos(a) * l * 0.55, fork[1] + Math.sin(a) * l * 0.55, (0.36 + R() * 0.05) * k];
    s.rcone(fork, m, 0.019 * k, 0.011 * k, c); s.rcone(m, [fork[0] + Math.cos(a) * l, fork[1] + Math.sin(a) * l, 0.49 * k], 0.011 * k, 0.005 * k, c);
  }
  tuftOf(s, fork[0], fork[1], 0.53 * k, 0.12 * k, 0.085 * k, WILLOW, R, 10, 0.46, -0.2);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + R() * 0.3; const d = (0.13 + R() * 0.035) * k; tuftOf(s, fork[0] + Math.cos(a) * d, fork[1] + Math.sin(a) * d, (0.475 + R() * 0.045) * k, 0.08 * k, 0.055 * k, WILLOW, R, 6, 0.5, -0.2); }
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996; const f = 0.35 + 0.65 * Math.sqrt(((i * 0.618) % 1)); const d = 0.2 * f * k; const ca = Math.cos(a); const sa = Math.sin(a); const zt = (0.545 - f * f * 0.07) * k;
    const zb = (0.07 + R() * 0.15 + (1 - f) * 0.12) * k; const o = (0.03 + R() * 0.025) * k; const t = R(); const lit = t * 0.6 + (ca < 0 ? 0.3 : 0);
    const m = { k: 'leaf', c: lit < 0.5 ? mix3(WILLOW[0], WILLOW[1], 0.35 + lit) : mix3(WILLOW[1], WILLOW[2], lit - 0.3), w: i % 3 ? 1 : 0, cut: 70 };
    const P = [fork[0] + ca * d, fork[1] + sa * d, zt]; const Q = [fork[0] + ca * (d + o), fork[1] + sa * (d + o), zt + (zb - zt) * 0.35];
    s.rcone(P, Q, 0.015 * k, 0.017 * k, m); s.rcone(Q, [fork[0] + ca * (d + o * 1.15), fork[1] + sa * (d + o * 1.15), zb], 0.017 * k, 0.005 * k, m);
  }
}
// pruimenboom in bloei (meihua): knoestige zwarte takken met knikken, en bloesem rechtstreeks op het hout
const PLUM = ['#8f1f45', '#d23b6c', '#f58fae'];
function plum3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#33241f');
  const T = [[x, y, 0], [x + 0.05 * k, y - 0.01 * k, 0.12 * k], [x + 0.005 * k, y + 0.02 * k, 0.22 * k], [x + 0.03 * k, y, 0.33 * k]];
  for (let i = 0; i < 3; i++) s.rcone(T[i], T[i + 1], (0.034 - i * 0.008) * k, (0.027 - i * 0.008) * k, c);
  const bloom = (p, n, r) => { for (let q = 0; q < n; q++) { const a = R() * TAU; const u = (R() - 0.35) * r; const rr = (0.013 + R() * 0.011) * k; const t = R(); s.ell(p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, p[2] + u, rr, rr, rr * 0.85, { k: 'leaf', c: t < 0.5 ? mix3(PLUM[0], PLUM[1], 0.3 + t * 1.4) : mix3(PLUM[1], PLUM[2], t * 2 - 1), cut: 60, w: q & 1 }); } };
  for (let i = 0; i < 9; i++) {
    const from = T[1 + (i % 3)]; const a = i * 2.4 + R() * 0.5; const l = (0.1 + R() * 0.07) * k; let p = from; let dir = a;
    for (let q = 0; q < 3; q++) { // elk stuk tak knikt de andere kant op
      dir += (q % 2 ? 1 : -1) * (0.5 + R() * 0.5); const n = [p[0] + Math.cos(dir) * l * (0.62 - q * 0.12), p[1] + Math.sin(dir) * l * (0.62 - q * 0.12), p[2] + (0.055 + R() * 0.05) * k];
      s.rcone(p, n, (0.012 - q * 0.003) * k, (0.009 - q * 0.003) * k, c); if (q) bloom([(p[0] + n[0]) / 2, (p[1] + n[1]) / 2, (p[2] + n[2]) / 2], 4, 0.022 * k); bloom(n, q ? 7 : 3, 0.03 * k); p = n;
    }
  }
}
// bergden (Huangshan): hoge, licht gebogen stam met een paar platte lagen die naar één kant reiken, en een vlakke top
const MOUNT = ['#1b3a26', '#34603a', '#6f9150'];
function mountpine3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#6a4632');
  const T = [[x, y, 0], [x + 0.035 * k, y + 0.01 * k, 0.28 * k], [x + 0.03 * k, y, 0.55 * k], [x - 0.02 * k, y - 0.01 * k, 0.8 * k]];
  for (let i = 0; i < 3; i++) s.rcone(T[i], T[i + 1], (0.034 - i * 0.008) * k, (0.027 - i * 0.008) * k, c);
  const at = (z) => { const i = z < 0.28 ? 0 : z < 0.55 ? 1 : 2; const f = (z - T[i][2] / k) / ((T[i + 1][2] - T[i][2]) / k); return [0, 1, 2].map((q) => T[i][q] + (T[i + 1][q] - T[i][q]) * f); };
  for (const [a, l, z, n] of [[-0.35, 0.25, 0.42, 3], [2.5, 0.16, 0.49, 2], [-0.9, 0.23, 0.58, 3], [1.4, 0.17, 0.63, 2], [3.2, 0.19, 0.7, 2], [0.1, 0.2, 0.74, 3]]) {
    const p = at(z - 0.03); const e = [p[0] + Math.cos(a) * l * k, p[1] + Math.sin(a) * l * k, (z + 0.01) * k]; s.rcone(p, e, 0.012 * k, 0.005 * k, c);
    for (let q = 0; q < n; q++) { const f = 1 - q * 0.36; const sd = (q % 2 ? 0.05 : -0.03) * k; const r = (0.1 - q * 0.012) * k; tuftOf(s, p[0] + (e[0] - p[0]) * f - Math.sin(a) * sd, p[1] + (e[1] - p[1]) * f + Math.cos(a) * sd, (z + 0.02 + q * 0.008) * k, r, r * 0.3, MOUNT, R, 8, 0.44, 0.05); }
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; const d = i ? 0.08 * k : 0; tuftOf(s, T[3][0] + Math.cos(a) * d, T[3][1] + Math.sin(a) * d, (0.82 + (i ? 0 : 0.02)) * k, 0.095 * k, 0.034 * k, MOUNT, R, 8, 0.44, 0.05); }
}
// ginkgo: goudgeel, opgaande takken, met gevallen blad rond de voet
const GINKGO = ['#94701a', '#d9a727', '#f8df72'];
function ginkgo3(s, x, y, k, seed) {
  const R = rnd(seed); trunk3(s, x, y, 0.5 * k, 0.027 * k, '#7d7160');
  for (let i = 0; i < 7; i++) { const a = i * 2.4 + R(); const z = (0.16 + i * 0.045) * k; const l = (0.13 - i * 0.008) * k; s.rcone([x, y, z], [x + Math.cos(a) * l, y + Math.sin(a) * l, z + 0.14 * k], 0.01 * k, 0.004 * k, bark('#7d7160')); }
  for (let i = 0; i < 13; i++) { const t = i / 12; const a = i * 2.4 + R() * 0.4; const w = (0.17 * Math.pow(1 - t, 0.75) + 0.02) * k; const r = (0.092 - t * 0.035) * k; tuftOf(s, x + Math.cos(a) * w * 0.8, y + Math.sin(a) * w * 0.8, (0.3 + t * 0.55) * k, r, r * 0.95, GINKGO, R, 7, 0.5, -0.5); }
  for (let i = 0; i < 16; i++) { const a = R() * TAU; const d = (0.05 + Math.sqrt(R()) * 0.17) * k; s.ell(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.003, 0.012 * k, 0.009 * k, 0.003, plain(i % 3 ? '#e2b43a' : '#f3d768')); }
}
// reuzenbamboe (moso): dikke, blauwgroene stengels die bovenaan sierlijk doorbuigen onder het blad
const MOSO = ['#3f662c', '#6f9a42', '#a9c562'];
function moso3(s, x, y, k, seed, n = 8) {
  const R = rnd(seed); const culm = ['#6f9450', '#87a45a', '#5e8450', '#a3ad5e'];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R() * 0.5; const d = 0.1 * Math.sqrt((i + 0.3) / n) * k; const h = (0.78 + R() * 0.3) * k; const b = [x + Math.cos(a) * d, y + Math.sin(a) * d]; const bow = (0.09 + R() * 0.07) * k;
    const at = (t) => [b[0] + Math.cos(a) * (0.02 * k * t + bow * t * t * t), b[1] + Math.sin(a) * (0.02 * k * t + bow * t * t * t), h * (t - 0.09 * t * t * t * t)];
    const m = { k: 'plain', c: rgb(culm[i % 4]) }; const N = [0, 0.4, 0.72, 1]; for (let q = 0; q < 3; q++) s.rcone(at(N[q]), at(N[q + 1]), (0.0135 - q * 0.0035) * k, (0.01 - q * 0.0035) * k, m);
    for (const t of [0.1, 0.22, 0.34, 0.46]) { const p = at(t); s.cyl(p[0], p[1], (0.0145 - t * 0.006) * k, p[2] - 0.0025 * k, p[2] + 0.0025 * k, plain('#cdd6a4')); }
    for (let q = 0; q < 12; q++) {
      const t = 0.5 + (q / 12) * 0.5; const p = at(t); const e = q * 2.4 + R(); const l = (0.075 + R() * 0.045) * k * (1.15 - t * 0.35); const z = p[2] - l * (0.35 + R() * 0.4); const lit = R() * 0.7 + (Math.cos(e) < 0 ? 0.3 : 0);
      s.rcone(p, [p[0] + Math.cos(e) * l, p[1] + Math.sin(e) * l, z], 0.017 * k, 0.003 * k, { k: 'leaf', c: lit < 0.5 ? mix3(MOSO[0], MOSO[1], lit * 2) : mix3(MOSO[1], MOSO[2], lit * 2 - 1), w: q & 1, cut: 80 });
    }
  }
}
// pioenstruik: donker blad met grote, volle bloemen
function peony3(s, x, y, k, seed) {
  const R = rnd(seed); tuftOf(s, x, y, 0.055 * k, 0.12 * k, 0.07 * k, ['#22401f', '#41652f', '#7d9a45'], R, 13, 0.42, -0.1); s.rcone([x, y, 0], [x, y, 0.05 * k], 0.012 * k, 0.008 * k, bark('#5a4030'));
  const cols = [['#b3224e', '#e0557c'], ['#d8809c', '#f7ccd8'], ['#e9d9d2', '#fdf6f0']];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + R() * 0.4; const d = (0.03 + (i % 3) * 0.032) * k; const z = (0.125 - d / k * 0.42) * k; const [c0, c1] = cols[i % 3]; const px = x + Math.cos(a) * d; const py = y + Math.sin(a) * d;
    for (let q = 0; q < 5; q++) s.ell(px + Math.cos(q * 1.257) * 0.02 * k, py + Math.sin(q * 1.257) * 0.02 * k, z + 0.006 * k, 0.019 * k, 0.019 * k, 0.014 * k, { k: 'leaf', c: mix3(c0, c1, R()), w: i & 1 });
    s.ell(px, py, z + 0.018 * k, 0.012 * k, 0.012 * k, 0.008 * k, plain('#f0c64a'));
  }
}
// oosterse plataan (çınar): zware, bleke stam met vlekken en een enorme brede kruin
const PLANE = ['#2c4a1f', '#5b7d34', '#a6b85c'];
function plane3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#c2b69c'); const fork = [x + 0.01 * k, y, 0.27 * k];
  s.rcone([x, y, 0], fork, 0.055 * k, 0.042 * k, c); for (const [a, l] of [[0.35, 0.1], [2.3, 0.09], [4.2, 0.1], [5.4, 0.085]]) s.rcone([x, y, 0.045 * k], [x + Math.cos(a) * l * k, y + Math.sin(a) * l * k, 0.002], 0.03 * k, 0.01 * k, c);
  for (let i = 0; i < 9; i++) { const a = i * 2.4; const z = (0.04 + ((i * 0.618) % 1) * 0.2) * k; const r = (0.051 - z / k * 0.045) * k; s.ell(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86, z, 0.013 * k, 0.013 * k, 0.02 * k, plain(i % 2 ? '#8d8a68' : '#a3946e')); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + R() * 0.4; const l = (0.19 + R() * 0.05) * k; const m = [fork[0] + Math.cos(a) * l * 0.5, fork[1] + Math.sin(a) * l * 0.5, (0.38 + R() * 0.04) * k]; s.rcone([fork[0], fork[1], 0.25 * k], m, 0.026 * k, 0.016 * k, c); s.rcone(m, [fork[0] + Math.cos(a) * l, fork[1] + Math.sin(a) * l, (0.53 + R() * 0.05) * k], 0.016 * k, 0.007 * k, c); }
  crown(s, fork[0], fork[1], 0.62 * k, 0.33 * k, 0.21 * k, PLANE, seed, 12);
}
// ceder (Taurusgebergte): dikke stam met wijde, vlakke lagen blauwgroene naalden en een platte top
const CEDAR = ['#1d3a2e', '#43694c', '#8fa97c'];
// platte schijf naalden (veel vlakker dan een tros)
function plate(s, x, y, z, r, pal, R, n = 8) {
  s.ell(x, y, z, r * 0.8, r * 0.8, r * 0.17, { k: 'leaf', c: rgb(pal[0]), cut: CUT });
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + R() * 0.6; const d = i ? r * (0.45 + R() * 0.3) : 0; const q = r * (0.36 + R() * 0.14); const lit = Math.max(0, Math.min(1, 0.62 - Math.cos(a) * 0.2 + (R() - 0.5) * 0.5));
    s.ell(x + Math.cos(a) * d, y + Math.sin(a) * d, z + r * 0.1 + R() * r * 0.06, q, q, q * 0.3, { k: 'leaf', c: lit < 0.5 ? mix3(pal[0], pal[1], lit * 2) : mix3(pal[1], pal[2], lit * 2 - 1), cut: 60, w: i & 1 });
  }
}
function cedar3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#5d4b3d'); s.rcone([x, y, 0], [x, y, 0.5 * k], 0.045 * k, 0.027 * k, c); s.rcone([x, y, 0.5 * k], [x, y, 0.84 * k], 0.027 * k, 0.012 * k, c);
  for (const [a, l] of [[0.5, 0.085], [2.5, 0.08], [4.4, 0.085]]) s.rcone([x, y, 0.035 * k], [x + Math.cos(a) * l * k, y + Math.sin(a) * l * k, 0.002], 0.024 * k, 0.008 * k, c);
  for (const [z, l, n, r] of [[0.33, 0.33, 6, 0.13], [0.53, 0.27, 5, 0.13], [0.71, 0.18, 4, 0.12]]) {
    const a0 = R() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + (R() - 0.5) * 0.5; const ll = l * (0.78 + R() * 0.34) * k; const zz = (z + (R() - 0.5) * 0.035) * k; const ca = Math.cos(a); const sa = Math.sin(a);
      s.rcone([x, y, zz - 0.045 * k], [x + ca * ll, y + sa * ll, zz], 0.014 * k, 0.005 * k, c); plate(s, x + ca * ll * 0.74, y + sa * ll * 0.74, zz + 0.012 * k, r * k, CEDAR, R);
    }
  }
  plate(s, x, y, 0.85 * k, 0.15 * k, CEDAR, R, 10);
}
// judasboom (erguvan, de lente aan de Bosporus): meerdere stammen in een waaier, paarsroze bloesem tot op het hout
const JUDAS = ['#8a2768', '#c94b96', '#f0a0cd'];
function judas3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#4b3a33');
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + R() * 0.4; const l = (0.13 + R() * 0.06) * k; const b = [x + Math.cos(a) * 0.012 * k, y + Math.sin(a) * 0.012 * k, 0]; const m = [x + Math.cos(a + 0.5) * l * 0.4, y + Math.sin(a + 0.5) * l * 0.4, 0.17 * k]; const e = [x + Math.cos(a) * l, y + Math.sin(a) * l, (0.38 + R() * 0.07) * k];
    s.rcone(b, m, 0.0135 * k, 0.0105 * k, c); s.rcone(m, e, 0.0105 * k, 0.0045 * k, c);
    for (let q = 0; q < 7; q++) { const t = 0.15 + q * 0.12; const p = [0, 1, 2].map((n) => m[n] + (e[n] - m[n]) * t); const g = R() * TAU; const r = (0.012 + R() * 0.008) * k; s.ell(p[0] + Math.cos(g) * 0.014 * k, p[1] + Math.sin(g) * 0.014 * k, p[2], r, r, r, { k: 'leaf', c: mix3(JUDAS[1], JUDAS[2], R()), w: q & 1, cut: 60 }); }
    tuftOf(s, e[0], e[1], e[2], 0.075 * k, 0.052 * k, JUDAS, R, 8, 0.48, -0.5); tuftOf(s, e[0] * 0.55 + x * 0.45 + (R() - 0.5) * 0.05 * k, e[1] * 0.55 + y * 0.45, e[2] + 0.045 * k, 0.065 * k, 0.045 * k, JUDAS, R, 6, 0.5, -0.4);
  }
}
// slanke populier (kavak): hoge rechte zuil van zilvergroen tot goud, met een bleke stam
function kavak3(s, x, y, k, seed) {
  const R = rnd(seed); const pal = ['#6d7430', '#a9ab48', '#e3d988']; s.rcone([x, y, 0], [x, y, 0.95 * k], 0.021 * k, 0.005 * k, bark('#b9b19c'));
  for (let i = 0; i < 13; i++) { const t = i / 12; const a = i * 2.4 + R(); const w = (0.036 + Math.sin(Math.min(1, t * 0.95 + 0.12) * Math.PI) * 0.038) * k; tuftOf(s, x + Math.cos(a) * w * 0.25, y + Math.sin(a) * w * 0.25, (0.17 + t * 0.86) * k, w, w * 2, pal, R, 8, 0.48, -0.7); }
}
// brem: grijsgroene stekelstruik vol gele bloemetjes
function broom3(s, x, y, k, seed) {
  const R = rnd(seed); s.rcone([x, y, 0], [x, y, 0.05 * k], 0.012 * k, 0.007 * k, bark('#5a4a38')); tuftOf(s, x, y, 0.05 * k, 0.1 * k, 0.06 * k, ['#4f5a34', '#7c8650', '#b0b57c'], R, 11, 0.42, -0.1);
  for (let i = 0; i < 26; i++) { const a = i * 2.4; const u = 0.15 + 0.85 * ((i * 0.618) % 1); const c = Math.sqrt(1 - u * u); const l = (0.12 + R() * 0.025) * k; const e = [x + Math.cos(a) * c * l, y + Math.sin(a) * c * l, (0.04 + u * 0.1) * k]; s.rcone([x + Math.cos(a) * c * l * 0.5, y + Math.sin(a) * c * l * 0.5, (0.04 + u * 0.05) * k], e, 0.006 * k, 0.002 * k, { k: 'leaf', c: mix3('#6f7a46', '#a8ae72', R()), w: i & 1 }); s.ell(e[0], e[1], e[2], 0.0155 * k, 0.0155 * k, 0.013 * k, { k: 'leaf', c: mix3('#e0b020', '#ffe163', R()), w: i & 1 }); }
}
// grove den: hoge kale stam (onderaan donker, bovenaan roestrood), pas bovenaan losse wolken naalden
const FJORD = ['#10281f', '#20483a', '#4d7a62']; // fjordspar
const SCOTS = ['#18352c', '#335c46', '#74966a'];
function scots3(s, x, y, k, seed) {
  const R = rnd(seed); const lo = bark('#594436'); const hi = bark('#b9693a'); const T = [[x, y, 0], [x + 0.012 * k, y, 0.34 * k], [x - 0.012 * k, y + 0.01 * k, 0.66 * k], [x + 0.015 * k, y, 0.98 * k]];
  const tr = (a, b) => [0, 1, 2].map((q) => (q < 2 ? T[0][q] + (T[1][q] - T[0][q]) * a : b * k));
  s.rcone(T[0], tr(0.62, 0.21), 0.034 * k, 0.0285 * k, lo); s.rcone(tr(0.62, 0.21), tr(0.82, 0.28), 0.0285 * k, 0.027 * k, bark('#744a35')); s.rcone(tr(0.82, 0.28), T[1], 0.027 * k, 0.026 * k, bark('#955838')); s.rcone(T[1], T[2], 0.026 * k, 0.019 * k, hi); s.rcone(T[2], T[3], 0.019 * k, 0.008 * k, hi);
  for (const [a, l] of [[0.5, 0.075], [2.6, 0.07], [4.4, 0.075]]) s.rcone([x, y, 0.03 * k], [x + Math.cos(a) * l * k, y + Math.sin(a) * l * k, 0.002], 0.019 * k, 0.006 * k, lo);
  for (const [a, z] of [[0.6, 0.38], [3.6, 0.46], [5.4, 0.53]]) s.rcone([x, y, z * k], [x + Math.cos(a) * 0.075 * k, y + Math.sin(a) * 0.075 * k, (z + 0.03) * k], 0.009 * k, 0.004 * k, bark('#7d6a58')); // dode takstompen
  for (const [a, l, z, r] of [[-0.3, 0.17, 0.68, 0.1], [2.2, 0.18, 0.72, 0.105], [4.3, 0.15, 0.75, 0.09], [1.0, 0.14, 0.82, 0.1], [3.4, 0.14, 0.86, 0.095], [5.4, 0.13, 0.9, 0.09], [0.2, 0.02, 1.02, 0.105]]) {
    const e = [x + Math.cos(a) * l * k, y + Math.sin(a) * l * k, z * k]; s.rcone([x, y, (z - 0.09) * k], e, 0.013 * k, 0.005 * k, hi);
    tuftOf(s, e[0], e[1], e[2] + 0.012 * k, r * k, r * 0.55 * k, SCOTS, R, 10, 0.44, -0.2); const b = a + 0.7; tuftOf(s, e[0] + Math.cos(b) * r * 0.7 * k, e[1] + Math.sin(b) * r * 0.7 * k, e[2] + 0.035 * k, r * 0.62 * k, r * 0.36 * k, SCOTS, R, 6, 0.48, -0.1);
  }
}
// bergberk (fjell): een paar kromme witte stammen uit één voet, met ijl goudgeel blad
const FJELL = ['#8c741e', '#c9a936', '#f0dc7c'];
function fjell3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#e6e1d4');
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.5 + R() * 0.4; const ca = Math.cos(a); const sa = Math.sin(a); const h = (0.6 + R() * 0.17) * k; const P = [[x + ca * 0.015 * k, y + sa * 0.015 * k, 0], [x + ca * 0.075 * k, y + sa * 0.075 * k, h * 0.38], [x + ca * 0.07 * k - sa * 0.02 * k, y + sa * 0.07 * k + ca * 0.02 * k, h * 0.7], [x + ca * 0.12 * k, y + sa * 0.12 * k, h]];
    for (let q = 0; q < 3; q++) s.rcone(P[q], P[q + 1], (0.0165 - q * 0.004) * k, (0.0125 - q * 0.004) * k, c);
    for (let q = 0; q < 6; q++) { const g = Math.min(1, Math.floor(q / 3)); const t = (q % 3) / 3 + R() * 0.3; const p = P[g].map((v, n) => v + (P[g + 1][n] - v) * t); s.ell(p[0] + 0.008 * k, p[1] + 0.008 * k, p[2], 0.0075 * k, 0.0075 * k, 0.0035 * k, plain('#2b2722')); }
    for (let q = 0; q < 5; q++) { const t = 0.42 + q * 0.15; const g = t < 0.7 ? 1 : 2; const f = Math.min(1, (t - (g === 1 ? 0.38 : 0.7)) / 0.32); const p = P[g].map((v, n) => v + (P[g + 1][n] - v) * f); const b = q * 2.4 + R(); const d = (0.05 - q * 0.004) * k; const r = (0.074 - q * 0.007) * k; s.rcone(p, [p[0] + Math.cos(b) * d, p[1] + Math.sin(b) * d, p[2] + 0.03 * k], 0.005 * k, 0.002 * k, bark('#6a5a48')); tuftOf(s, p[0] + Math.cos(b) * d, p[1] + Math.sin(b) * d, p[2] + 0.03 * k, r, r * 0.86, FJELL, R, 7, 0.52, -0.7); }
  }
}
// lijsterbes: slanke grijze stam, luchtig blad en trossen oranjerode bessen (de boom van Thor)
function rowan3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#77706a'); const pal = ['#2a4a26', '#527a38', '#98b05c']; s.rcone([x, y, 0], [x + 0.02 * k, y, 0.3 * k], 0.022 * k, 0.014 * k, c); s.rcone([x + 0.01 * k, y, 0.12 * k], [x - 0.07 * k, y + 0.05 * k, 0.36 * k], 0.013 * k, 0.006 * k, c);
  limbs(s, x + 0.015 * k, y, 0.2 * k, 0.4 * k, 0.12 * k, k * 0.6, '#77706a', seed); const L = [];
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + R() * 0.4; const d = i ? (0.09 + R() * 0.06) * k : 0; const r = (0.075 + R() * 0.02) * k; const p = [x + 0.01 * k + Math.cos(a) * d, y + Math.sin(a) * d, (i ? 0.37 + ((i * 0.618) % 1) * 0.2 : 0.56) * k, r]; L.push(p); tuftOf(s, p[0], p[1], p[2], r, r * 0.74, pal, R, 7, 0.46, -0.6); }
  L.forEach((p, i) => { for (let j = 0; j < 2; j++) { const a = 0.785 + (R() - 0.5) * 2.6; const q = [p[0] + Math.cos(a) * p[3] * 0.98, p[1] + Math.sin(a) * p[3] * 0.98, p[2] - (0.005 + R() * 0.03) * k]; for (let n = 0; n < 6; n++) s.ell(q[0] + (R() - 0.5) * 0.036 * k, q[1] + (R() - 0.5) * 0.036 * k, q[2] - (n % 3) * 0.011 * k, 0.0105 * k, 0.0105 * k, 0.0105 * k, plain((i + n) % 3 ? '#e04a1c' : '#f47a2c', true)); } });
}
// oude es (Yggdrasil): een reus met een gegroefde, bemoste stam op zware wortels en een hoge gewelfde kruin
const ASH = ['#223f22', '#466d34', '#86a452'];
function ash3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#6b6152'); const moss = { k: 'leaf', c: rgb('#6d8a3a') }; const f = [x, y, 0.22 * k]; s.rcone([x, y, 0], f, 0.075 * k, 0.052 * k, c);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + R() * 0.3; const l = (0.14 + R() * 0.05) * k; const m = [x + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.55, 0.025 * k]; s.rcone([x + Math.cos(a) * 0.03 * k, y + Math.sin(a) * 0.03 * k, 0.09 * k], m, 0.028 * k, 0.017 * k, c); s.rcone(m, [x + Math.cos(a + 0.35) * l, y + Math.sin(a + 0.35) * l, 0.002], 0.017 * k, 0.005 * k, c); if (i % 2) s.ell(m[0], m[1], m[2] + 0.012 * k, 0.02 * k, 0.016 * k, 0.01 * k, moss); }
  for (let i = 0; i < 7; i++) { const a = 0.785 + (R() - 0.5) * 3; const z = (0.06 + R() * 0.15) * k; const r = (0.068 - z / k * 0.07) * k; s.ell(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, z, 0.016 * k, 0.016 * k, 0.022 * k, moss); }
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3 + R() * 0.3; const l = (0.17 + R() * 0.06) * k; const m = [x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, 0.36 * k]; s.rcone([x, y, 0.19 * k], m, 0.034 * k, 0.021 * k, c); s.rcone(m, [x + Math.cos(a) * l, y + Math.sin(a) * l, (0.56 + R() * 0.06) * k], 0.021 * k, 0.008 * k, c); }
  crown(s, x, y, 0.63 * k, 0.3 * k, 0.28 * k, ASH, seed, 14);
}
// jeneverbes: donkere, puntige struiken tussen paarse heide en een steen
function juniper3(s, x, y, k, seed) {
  const R = rnd(seed); const G = ['#1e3a34', '#3d6052', '#7b9a80'];
  for (const [dx, dy, h, w] of [[0, 0, 0.3, 0.05], [-0.085, 0.03, 0.21, 0.042], [0.03, -0.09, 0.17, 0.04]]) { s.rcone([x + dx * k, y + dy * k, 0], [x + dx * k, y + dy * k, h * 0.4 * k], 0.01 * k, 0.005 * k, bark('#5a4636')); for (let i = 0; i < 5; i++) { const t = i / 4; const r = w * (1 - t * 0.62) * k; tuftOf(s, x + dx * k + Math.cos(i * 2.4) * r * 0.2, y + dy * k + Math.sin(i * 2.4) * r * 0.2, (0.035 + t * (h - 0.05)) * k, r, r * 1.1, G, R, 6, 0.44, -0.5); } }
  for (const [dx, dy, r] of [[0.1, 0.05, 0.055], [0.02, 0.12, 0.06], [-0.07, 0.12, 0.045], [0.12, -0.03, 0.04]]) tuftOf(s, x + dx * k, y + dy * k, 0.016 * k, r * k, r * 0.55 * k, ['#5d3a68', '#96609f', '#cf9fd0'], R, 9, 0.4, 0);
  rockShape(s, seed, x + 0.075 * k, y - 0.1 * k, 0.05 * k, 0.042 * k, 0.05 * k, rockM('#8d8a83'));
}
TREES.push(
  (s) => willow3(s, 0, 0, 1.1, 51), (s) => plum3(s, 0, 0, 1.05, 52), (s) => mountpine3(s, 0, 0, 1.0, 53), (s) => ginkgo3(s, 0, 0, 0.95, 54), (s) => moso3(s, 0, 0, 1.0, 55), (s) => peony3(s, 0, 0, 1.0, 56), // 36-41 Chinezen
  (s) => plane3(s, 0, 0, 1.0, 57), (s) => cedar3(s, 0, 0, 1.0, 58), (s) => judas3(s, 0, 0, 1.1, 59), (s) => kavak3(s, 0, 0, 1.0, 60), (s) => broom3(s, 0, 0, 1.0, 61), // 42-46 Turken
  (s) => scots3(s, 0, 0, 1.0, 62), (s) => fjell3(s, 0, 0, 1.0, 63), (s) => rowan3(s, 0, 0, 1.05, 64), (s) => conifer3(s, 0, 0, 1.0, FJORD, 6, 9, 44, 0.2), (s) => ash3(s, 0, 0, 1.0, 65), (s) => juniper3(s, 0, 0, 1.0, 66), // 47-52 Vikingen
  // groepjes: 53 reuzenbamboe, 54 bergdennen, 55 wilg en pruim; 56 ceders, 57 cipressen met een judasboom, 58 populieren en een plataan; 59 grove dennen, 60 bergberken, 61 sparren met een lijsterbes
  (s) => { moso3(s, -0.36, -0.05, 0.88, 67, 5); moso3(s, -0.06, -0.38, 0.92, 68, 5); moso3(s, 0, 0, 1.0, 69, 6); },
  (s) => { mountpine3(s, -0.4, -0.04, 0.8, 70); mountpine3(s, 0, 0, 1.0, 71); },
  (s) => { plum3(s, -0.34, 0.02, 0.8, 72); mountpine3(s, -0.08, -0.4, 0.85, 73); willow3(s, 0.04, 0, 0.95, 74); },
  (s) => { cedar3(s, -0.44, -0.1, 0.7, 75); cedar3(s, 0, 0, 0.98, 76); },
  (s) => { cypress3(s, -0.36, -0.04, 0.95, 0.85); cypress3(s, -0.06, -0.38, 1.0, 0.95); judas3(s, 0.02, 0.02, 0.95, 77); },
  (s) => { kavak3(s, -0.38, -0.05, 0.82, 78); kavak3(s, -0.2, -0.24, 0.9, 79); kavak3(s, -0.02, -0.42, 0.85, 80); plane3(s, 0.03, 0.03, 0.72, 81); },
  (s) => { scots3(s, -0.38, -0.05, 0.85, 82); scots3(s, -0.07, -0.4, 0.92, 83); scots3(s, 0, 0, 1.0, 84); },
  (s) => { fjell3(s, -0.37, -0.05, 0.88, 85); birch3(s, -0.08, -0.38, 0.98, LEAF.birch, 86); fjell3(s, 0, 0, 1.0, 87); },
  (s) => { conifer3(s, -0.36, -0.04, 0.85, FJORD, 5, 9, 42, 0.2); conifer3(s, -0.1, -0.42, 0.9, FJORD, 6, 9, 44, 0.2); rowan3(s, 0.02, 0.02, 0.92, 88); },
);
// ---------- Babylon (62 en verder): de tuinen tussen Tigris en Eufraat ----------
// tamarisk: kromme stammen uit één voet, ijl grijsgroen loof met overhangende roze pluimen
const TAMARISK = ['#5a6e48', '#93a670', '#c9d3a2'];
function tamarisk3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#7a5743');
  for (let i = 0; i < 6; i++) {
    const a = i * 1.257 + R() * 0.5; const l = (i === 5 ? 0.02 : 0.12 + R() * 0.04) * k; const m = [x + Math.cos(a + 0.7) * l * 0.5, y + Math.sin(a + 0.7) * l * 0.5, (0.15 + R() * 0.03) * k]; const e = [x + Math.cos(a) * l, y + Math.sin(a) * l, (i === 5 ? 0.47 : 0.33 + R() * 0.08) * k];
    s.rcone([x + Math.cos(a) * 0.012 * k, y + Math.sin(a) * 0.012 * k, 0], m, 0.014 * k, 0.01 * k, c); s.rcone(m, e, 0.01 * k, 0.004 * k, c); tuftOf(s, e[0], e[1], e[2] + 0.005 * k, 0.08 * k, 0.06 * k, TAMARISK, R, 6, 0.44, -0.5);
    for (let q = 0; q < 13; q++) { // twijgen die uitwaaieren en doorhangen, met een roze pluim aan het einde
      const b = q * 2.39996 + i; const t = 0.62 + R() * 0.4; const o = [0, 1, 2].map((n) => m[n] + (e[n] - m[n]) * t); const w = (0.05 + R() * 0.03) * k; const h = [o[0] + Math.cos(b) * w, o[1] + Math.sin(b) * w, o[2] + (0.055 + R() * 0.04) * k]; const z = [o[0] + Math.cos(b) * w * 2.1, o[1] + Math.sin(b) * w * 2.1, h[2] - R() * 0.045 * k];
      s.rcone(o, h, 0.007 * k, 0.01 * k, { k: 'leaf', c: mix3(TAMARISK[1], TAMARISK[2], R()), w: q & 1 }); s.rcone(h, z, 0.0165 * k, 0.005 * k, { k: 'leaf', c: q % 5 ? mix3('#e688ab', '#ffdce8', R()) : mix3(TAMARISK[1], TAMARISK[2], R()), cut: 90, w: q & 1 });
    }
  }
}
// vijgenboom: korte dikke grijze stam, lage takken en een brede kruin van grote bladeren met paarse vijgen
const FIG_L = ['#26431f', '#4c7631', '#8dac50'];
function fig3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#8f887a'); const f = [x, y, 0.13 * k]; s.rcone([x, y, 0], f, 0.046 * k, 0.038 * k, c); for (const [a, l] of [[0.5, 0.085], [2.6, 0.08], [4.5, 0.085]]) s.rcone([x, y, 0.03 * k], [x + Math.cos(a) * l * k, y + Math.sin(a) * l * k, 0.002], 0.022 * k, 0.007 * k, c);
  const L = [[0, 0, 0.44], [0.08, 0.04, 0.42], [-0.07, 0.06, 0.42], [0.0, -0.09, 0.42], [0.05, 0.1, 0.38]]; for (let i = 0; i < 7; i++) { const a = i * 0.898 + R() * 0.3; const l = (0.15 + R() * 0.05) * k; const e = [x + Math.cos(a) * l, y + Math.sin(a) * l, (0.29 + (i % 3) * 0.035) * k]; s.rcone([x, y, 0.11 * k], [x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, 0.2 * k], 0.021 * k, 0.014 * k, c); s.rcone([x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, 0.2 * k], e, 0.014 * k, 0.006 * k, c); L.push([(e[0] - x) / k, (e[1] - y) / k, e[2] / k]); }
  for (const [dx, dy, z] of L) tuftOf(s, x + dx * k, y + dy * k, (z + 0.015) * k, 0.092 * k, 0.07 * k, FIG_L, R, 5, 0.5, -0.4);
  for (let i = 0; i < 44; i++) { // grote bladeren, plat en schuin aan de buitenkant van de kruin
    const a = i * 2.39996; const u = -0.3 + 1.22 * ((i * 0.618) % 1); const q = Math.sqrt(Math.max(0.05, 1 - Math.min(1, u * u))); const px = x + Math.cos(a) * q * 0.245 * k; const py = y + Math.sin(a) * q * 0.245 * k; const pz = (0.335 + u * 0.165) * k; const r = (0.03 + R() * 0.012) * k; const lit = Math.max(0, Math.min(1, 0.45 + u * 0.35 - Math.cos(a) * 0.2 + (R() - 0.5) * 0.4)); const m = { k: 'leaf', c: lit < 0.5 ? mix3(FIG_L[0], FIG_L[1], lit * 2) : mix3(FIG_L[1], FIG_L[2], lit * 2 - 1), w: i & 1, cut: 26 };
    s.ell(px, py, pz, r, r, r * 0.34, m); if (i % 2) s.rcone([px, py, pz], [px + Math.cos(a) * r * 1.5, py + Math.sin(a) * r * 1.5, pz - r * 0.7], r * 0.42, r * 0.1, m);
  }
  for (let i = 0; i < 9; i++) { const a = 0.785 + (R() - 0.5) * 3; const z = (0.3 + R() * 0.13) * k; const d = (0.262 - Math.max(0, z / k - 0.35) * 0.5) * k; s.ell(x + Math.cos(a) * d, y + Math.sin(a) * d, z, 0.0155 * k, 0.0155 * k, 0.019 * k, plain(i % 3 ? '#5c2a52' : '#7d3f63', true)); }
}
// granaatappelboom vol vruchten: ranke stammen, glanzend blad, vuurrode bloesem en zware vruchten met een kroontje
function granate3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#6b5140'); const G = ['#1f3f20', '#3f6a30', '#7f9f48']; const E = [];
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4 + R() * 0.4; const l = (0.09 + R() * 0.03) * k; const e = [x + Math.cos(a) * l, y + Math.sin(a) * l, (0.29 + R() * 0.06) * k]; const m = [x + Math.cos(a) * l * 0.35, y + Math.sin(a) * l * 0.35, 0.15 * k]; s.rcone([x + Math.cos(a) * 0.012 * k, y + Math.sin(a) * 0.012 * k, 0], m, 0.015 * k, 0.011 * k, c); s.rcone(m, e, 0.011 * k, 0.005 * k, c); E.push(e); }
  E.push([x, y, 0.42 * k]); for (const e of E) { tuftOf(s, e[0], e[1], e[2] + 0.02 * k, 0.1 * k, 0.082 * k, G, R, 9, 0.46, -0.6); }
  for (let i = 0; i < 11; i++) { const a = 0.785 + (R() - 0.5) * 3.6; const z = (0.24 + ((i * 0.618) % 1) * 0.2) * k; const d = (0.17 - Math.max(0, z / k - 0.34) * 0.45) * k; const px = x + Math.cos(a) * d; const py = y + Math.sin(a) * d; s.ell(px, py, z, 0.025 * k, 0.025 * k, 0.026 * k, plain(i % 3 ? '#b5281c' : '#d2522a', true)); s.cone(px, py, 0.01 * k, z - 0.04 * k, z - 0.018 * k, plain('#8a3a1c')); }
  for (let i = 0; i < 12; i++) { const a = i * 2.4 + R(); const u = 0.35 + R() * 0.6; const q = Math.sqrt(1 - u * u); s.ell(x + Math.cos(a) * q * 0.17 * k, y + Math.sin(a) * q * 0.17 * k, (0.35 + u * 0.155) * k, 0.012 * k, 0.012 * k, 0.012 * k, { k: 'leaf', c: mix3('#e2401c', '#ff8a4a', R()), w: i & 1 }); }
}
// Eufraatpopulier: een gedraaide, geknikte stam met een losse, geelgroene kruin
const EUPHRAT = ['#66702a', '#a29f3b', '#dfce69'];
function euphrat3(s, x, y, k, seed) {
  const R = rnd(seed); const c = bark('#8c8067'); const T = [[x, y, 0], [x + 0.045 * k, y + 0.015 * k, 0.13 * k], [x - 0.01 * k, y - 0.01 * k, 0.27 * k], [x + 0.03 * k, y, 0.45 * k], [x + 0.005 * k, y, 0.64 * k]]; for (let i = 0; i < 4; i++) s.rcone(T[i], T[i + 1], (0.043 - i * 0.009) * k, (0.034 - i * 0.009) * k, c);
  for (const [a, l] of [[0.4, 0.09], [2.4, 0.08], [4.4, 0.085]]) s.rcone([x, y, 0.035 * k], [x + Math.cos(a) * l * k, y + Math.sin(a) * l * k, 0.002], 0.021 * k, 0.007 * k, c);
  for (let i = 0; i < 13; i++) { const t = i / 12; const from = T[2 + Math.min(2, Math.floor(t * 3))]; const a = i * 2.4 + R() * 0.5; const d = (0.17 * Math.sin(Math.PI * (0.25 + t * 0.7)) + 0.015) * k; const z = (0.36 + t * 0.4) * k; const e = [from[0] + Math.cos(a) * d, from[1] + Math.sin(a) * d, z]; s.rcone([from[0], from[1], Math.min(from[2], z - 0.05 * k)], e, 0.0105 * k, 0.004 * k, c); const r = (0.09 - t * 0.022 + R() * 0.012) * k; tuftOf(s, e[0], e[1], e[2], r, r * 0.8, EUPHRAT, R, 7, 0.48, -0.6); }
}
// dadelpalm uit de palmtuinen: korte dikke stam vol oude bladvoeten, volle blauwgroene kroon, zware trossen oranje dadels en een scheut
function datepalm3(s, x, y, k, seed, h = 0.62, leafs = 7) {
  const R = rnd(seed); const c = bark('#7a5f42'); const d = bark('#5a432e'); const n = 15; const at = (t) => [x + 0.05 * k * t * t, y + 0.02 * k * t * t, h * t * k]; const top = at(1);
  for (let i = 0; i < n; i++) { const p = at(i / n); const q = at((i + 1) / n); s.frustum(p[0], p[1], (0.0245 + (i ? 0 : 0.01)) * k, 0.0315 * k, p[2], q[2] + 0.004 * k, i % 2 ? c : d); }
  s.ell(top[0], top[1], top[2] + 0.01 * k, 0.036 * k, 0.036 * k, 0.045 * k, leaf('#6b7040')); const G = ['#2f5038', '#5a7c50', '#a0b07c'];
  const crown = (o, m, len, kk, lf) => { for (let i = 0; i < m; i++) { const ring = i / m; const up = 1.55 - ring * 1.0; const a = i * 2.39996 + R() * 0.25; const l = len * (0.86 + R() * 0.22) * kk; const ca = Math.cos(a); const sa = Math.sin(a); const P = [0, 0.35, 0.7, 1].map((t) => [o[0] + ca * l * t * (1.02 - up * 0.2), o[1] + sa * l * t * (1.02 - up * 0.2), o[2] + (up * t - 1.12 * t * t) * l]); const col = (q) => ({ k: 'leaf', c: q < 0.5 ? mix3(G[0], G[1], q * 2) : mix3(G[1], G[2], q * 2 - 1), w: i & 1 }); const lit = 0.35 + up * 0.18 - ca * 0.18;
    for (let q = 0; q < 3; q++) s.rcone(P[q], P[q + 1], (0.0085 - q * 0.002) * kk, (0.0065 - q * 0.002) * kk, col(0.85));
    for (let q = 1; q <= lf; q++) { const t = q / (lf + 0.4); const sg = t < 0.35 ? 0 : t < 0.7 ? 1 : 2; const f = (t - [0, 0.35, 0.7][sg]) / [0.35, 0.35, 0.3][sg]; const b = P[sg].map((v, z) => v + (P[sg + 1][z] - v) * f); const w = (0.082 * Math.sin(Math.PI * (0.2 + t * 0.74)) + 0.012) * kk; for (const sd of [-1, 1]) s.rcone(b, [b[0] - sa * sd * w + ca * w * 0.6, b[1] + ca * sd * w + sa * w * 0.6, b[2] - w * 0.45], 0.0105 * kk, 0.0028 * kk, col(Math.max(0, Math.min(0.99, lit + (R() - 0.5) * 0.4)))); } } };
  crown([top[0], top[1], top[2] + 0.02 * k], 15, 0.3, k, leafs);
  for (let i = 0; i < 5; i++) { const a = 0.785 + (i - 2) * 0.72; const e = [top[0] + Math.cos(a) * 0.066 * k, top[1] + Math.sin(a) * 0.066 * k, top[2] - 0.075 * k]; s.rcone([top[0], top[1], top[2] + 0.02 * k], [e[0], e[1], e[2] + 0.02 * k], 0.006 * k, 0.005 * k, plain('#e09a34')); for (let q = 0; q < 7; q++) { const b = q * 2.4; const u = (q % 3) * 0.018; s.ell(e[0] + Math.cos(b) * 0.0135 * k, e[1] + Math.sin(b) * 0.0135 * k, e[2] - (0.006 + u) * k, 0.0125 * k, 0.0125 * k, 0.016 * k, plain(q % 2 ? '#dd8424' : '#b5601c')); } }
  if (leafs > 5) crown([x - 0.075 * k, y + 0.055 * k, 0.03 * k], 5, 0.17, k * 0.85, 4); // jonge scheut aan de voet
}
// reuzenriet: hoge halmen met lange bladeren en zandkleurige pluimen
function reeds3(s, x, y, k, seed, n = 17) {
  const R = rnd(seed); const G = ['#4f6a34', '#86994c', '#c3c67e'];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + R() * 0.4; const d = 0.13 * Math.sqrt((i + 0.4) / n) * k; const h = (0.4 + R() * 0.26) * k; const b = [x + Math.cos(a) * d, y + Math.sin(a) * d]; const l = (0.03 + R() * 0.06) * k; const at = (t) => [b[0] + Math.cos(a) * l * t * t, b[1] + Math.sin(a) * l * t * t, h * t]; const T = at(1); s.rcone([b[0], b[1], 0], at(0.5), 0.0055 * k, 0.005 * k, plain('#98a45c')); s.rcone(at(0.5), T, 0.005 * k, 0.003 * k, plain('#b3b06a'));
    for (let q = 0; q < 4; q++) { // lange smalle bladeren: steil omhoog, dan een punt die overbuigt
      const p = at(0.06 + q * 0.2); const e = q * 2.1 + i * 1.3 + R(); const w = (0.05 + R() * 0.03) * k; const u = (0.13 + R() * 0.06) * k; const m = { k: 'leaf', c: mix3(G[q % 2], G[1 + (q % 2)], R()), w: q & 1 }; const v = [p[0] + Math.cos(e) * w * 0.55, p[1] + Math.sin(e) * w * 0.55, p[2] + u]; s.rcone(p, v, 0.0045 * k, 0.0055 * k, m); s.rcone(v, [p[0] + Math.cos(e) * w * 1.7, p[1] + Math.sin(e) * w * 1.7, p[2] + u * 1.12], 0.0055 * k, 0.0012 * k, m);
    }
    if (i % 5 === 4) continue; const pc = mix3('#b89a6c', '#f3e6c6', R()); const g = 0.4 + a; const m = (q) => ({ k: 'leaf', c: pc.map((v) => v * (0.88 + q * 0.12)), cut: 150, w: i & 1 }); // pluim: een paar zachte vlokken die naar één kant hangen
    const P = [T, [T[0] + Math.cos(g) * 0.012 * k, T[1] + Math.sin(g) * 0.012 * k, T[2] + 0.05 * k], [T[0] + Math.cos(g) * 0.034 * k, T[1] + Math.sin(g) * 0.034 * k, T[2] + 0.095 * k], [T[0] + Math.cos(g) * 0.068 * k, T[1] + Math.sin(g) * 0.068 * k, T[2] + 0.115 * k]]; s.rcone(P[0], P[1], 0.009 * k, 0.021 * k, m(0)); s.rcone(P[1], P[2], 0.021 * k, 0.016 * k, m(1)); s.rcone(P[2], P[3], 0.016 * k, 0.004 * k, m(2));
  }
}
// oleander: rechtopstaande struik met smal blad en roze en witte bloemtrossen
function oleander3(s, x, y, k, seed) {
  const R = rnd(seed); tuftOf(s, x, y, 0.09 * k, 0.1 * k, 0.085 * k, ['#2a4a2c', '#4f7444', '#8fa76a'], R, 10, 0.4, -0.5);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4; const d = 0.11 * Math.sqrt((i + 0.3) / 10) * k; const T = [x + Math.cos(a) * d * 1.25, y + Math.sin(a) * d * 1.25, (0.27 - d / k * 0.7 + R() * 0.03) * k]; s.rcone([x + Math.cos(a) * d * 0.3, y + Math.sin(a) * d * 0.3, 0], T, 0.007 * k, 0.004 * k, plain('#6d6a44'));
    for (let q = 0; q < 6; q++) { const t = 0.45 + q * 0.1; const b = q * 2.4 + i; const p = [x + Math.cos(a) * d * (0.3 + 0.95 * t), y + Math.sin(a) * d * (0.3 + 0.95 * t), T[2] * t]; s.rcone(p, [p[0] + Math.cos(b) * 0.055 * k, p[1] + Math.sin(b) * 0.055 * k, p[2] + 0.035 * k], 0.0085 * k, 0.002 * k, { k: 'leaf', c: mix3('#3c6238', '#8aa566', R()), w: q & 1 }); }
    const col = i % 3 === 2 ? ['#efe2e0', '#ffffff'] : ['#d8577f', '#f7a9c0']; for (let q = 0; q < 5; q++) s.ell(T[0] + Math.cos(q * 1.257) * 0.019 * k, T[1] + Math.sin(q * 1.257) * 0.019 * k, T[2] + (0.006 + (q % 2) * 0.012) * k, 0.0165 * k, 0.0165 * k, 0.012 * k, { k: 'leaf', c: mix3(col[0], col[1], R()), w: i & 1 });
  }
}
TREES.push(
  (s) => tamarisk3(s, 0, 0, 1.0, 91), (s) => fig3(s, 0, 0, 1.05, 92), (s) => granate3(s, 0, 0, 1.05, 93), (s) => euphrat3(s, 0, 0, 1.0, 94), (s) => reeds3(s, 0, 0, 1.0, 95), (s) => datepalm3(s, 0, 0, 1.05, 96), (s) => oleander3(s, 0, 0, 1.0, 97), // 62-68
  // groepjes: 69 palmtuin (hoge palmen met een granaatappel eronder), 70 tamarisken met een populier, 71 rietkraag met oleander
  (s) => { datepalm3(s, -0.4, -0.06, 0.92, 98, 0.66, 5); datepalm3(s, -0.06, -0.4, 0.98, 99, 0.76, 5); granate3(s, 0.03, 0.03, 0.85, 100); },
  (s) => { euphrat3(s, -0.16, -0.36, 0.95, 101); tamarisk3(s, 0, 0, 0.95, 102); },
  (s) => { reeds3(s, -0.27, -0.05, 0.95, 103, 12); reeds3(s, 0, -0.27, 1.05, 104, 12); oleander3(s, 0.06, 0.04, 0.85, 105); },
);
export const TREE_MODELS = TREES.length;

// ---------- barbarenkamp (twee lagen: achteraan en de palissade vooraan; de barbaren staan ertussen) ----------
// Zelfde plaats en maat als de getekende versie in town.js (campSprites): een palissade van ±1,33 tegels straal,
// een poort vooraan (richting de kijker), drie hutten, een totem, een droogrek en wat beenderen.
const CAMP_R = 1.33;
function campStakes(s, front) {
  for (let i = 0; i < 34; i++) {
    const th = (i / 34) * TAU;
    const dg = Math.abs(((th - Math.PI / 4 + Math.PI) % TAU + TAU) % TAU - Math.PI);
    if (dg < 0.26) continue; // poort vooraan
    const x = Math.cos(th) * CAMP_R; const y = Math.sin(th) * CAMP_R;
    if ((x + y >= 0) !== front) continue;
    const h = (15 + ((i * 7) % 5)) / 39.19;
    const lx = Math.cos(th) * 0.04; const ly = Math.sin(th) * 0.04;
    s.cap([x, y, 0], [x + lx, y + ly, h], 0.034, bark('#5e4027'));
    s.cone(x + lx, y + ly, 0.03, h, h + 0.1, plain('#8a6a44'));
    s.cyl(x + lx * 0.5, y + ly * 0.5, 0.038, h * 0.5, h * 0.5 + 0.025, leather('#b89a6a')); // touw
  }
}
function hut(s, x, y, r, roof) {
  const wh = r * 0.85 * (45 / 39.19);
  s.cyl(x, y, r, 0, wh, wood('#7a5a36', 0.03));
  const d = r * 0.98;
  s.box(x + d * 0.62 - 0.03, y + d * 0.62 - 0.03, 0, x + d * 0.72 + 0.03, y + d * 0.72 + 0.03, wh * 0.7, plain('#1e140c')); // deuropening
  s.cone(x, y, r * 1.2, wh - 0.02, wh + r * 1.45 * (45 / 39.19), { k: 'thatch', c: rgb(roof) });
  s.cyl(x, y, 0.03, wh + r * 1.3, wh + r * 1.45 * (45 / 39.19) + 0.03, plain('#3a2a18'));
}
const leather = (c) => ({ k: 'leather', c: rgb(c) });
function campBack(s) {
  s.ell(0, 0, 0, CAMP_R - 0.08, CAMP_R - 0.08, 0.012, { k: 'dirt', c: [0.45, 0.36, 0.24] }, 0);
  campStakes(s, false);
  hut(s, -0.72, 0.22, 0.24, '#c9a24a');
  hut(s, 0.03, -0.78, 0.29, '#b8913e');
  hut(s, -0.62, -0.5, 0.2, '#d0ab55');
  // totem met een schedel en hoorns
  const tx = 0.56; const ty = -0.81;
  ['#7a4a26', '#a8432f', '#2a2018', '#c49a3a', '#7a4a26'].forEach((c, i) => s.box(tx - 0.045, ty - 0.045, i * 0.15, tx + 0.045, ty + 0.045, (i + 1) * 0.15, plain(c)));
  s.ell(tx, ty, 0.8, 0.05, 0.05, 0.055, plain('#efe6d2'));
  for (const sd of [1, -1]) { s.ell(tx + 0.04, ty + sd * 0.018, 0.81, 0.008, 0.008, 0.009, plain('#2a1a10')); s.cap([tx, ty + sd * 0.045, 0.81], [tx - 0.02, ty + sd * 0.11, 0.9], 0.009, plain('#efe6d2')); }
  // droogrek met een huid
  const rx = -0.53; const ry = 0.9;
  s.cap([rx, ry - 0.2, 0], [rx, ry - 0.2, 0.38], 0.016, bark('#5e4027'));
  s.cap([rx, ry + 0.2, 0], [rx, ry + 0.2, 0.42], 0.016, bark('#5e4027'));
  s.cap([rx, ry - 0.22, 0.35], [rx, ry + 0.22, 0.39], 0.012, bark('#5e4027'));
  s.box(rx - 0.006, ry - 0.15, 0.1, rx + 0.006, ry + 0.15, 0.35, leather('#c9a77a'));
  // houtstapel bij het vuur en wat beenderen
  for (const [y, z] of [[0.13, 0.025], [0.2, 0.025], [0.165, 0.07]]) logX(s, 0.45, 0.72, y, z, 0.026, '#6b4826');
  for (const [x, y] of [[-0.25, 0.6], [0.45, 0.55], [-0.9, 0.4], [0.95, -0.2]]) { s.cap([x - 0.05, y, 0.01], [x + 0.04, y - 0.02, 0.01], 0.008, plain('#efe6d2')); s.ell(x + 0.05, y - 0.02, 0.012, 0.012, 0.012, 0.01, plain('#efe6d2')); }
}

// ---------- de spullen ----------
const MARBLE = (c = '#e4dfd2') => ({ k: 'stone', c: rgb(c), row: 0.06, bw: 0.12 });
// waar het licht van een lantaarn hangt [x, y, z] (towndress.js zet daar 's nachts de gloed)
export const LAMP = { lamp: [0.117, -0.117, 0.58], clantern: [0.1, -0.1, 0.55], tlantern: [0.095, -0.095, 0.585] };
const MODELS = {
  ...XMAS_PROPS, // het kerstverhaal (xmas3d.js)
  // ---------- straatversiering per volk (towndress.js CIV_DRESS) ----------
  // stenen lantaarn (tōrō): voet, paal, lichtkamer, hoed met opgekrulde randen
  slantern(s) {
    const st = { k: 'stone', c: rgb('#a9a59c'), row: 0.03, bw: 0.05 };
    s.box(-0.06, -0.06, 0, 0.06, 0.06, 0.04, st);
    s.cyl(0, 0, 0.025, 0.04, 0.2, st);
    s.box(-0.05, -0.05, 0.2, 0.05, 0.05, 0.225, st);
    s.box(-0.04, -0.04, 0.225, 0.04, 0.04, 0.31, plain('#ffd477', true));
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box(dx * 0.04 - 0.01, dy * 0.04 - 0.01, 0.225, dx * 0.04 + 0.01, dy * 0.04 + 0.01, 0.31, st);
    s.hip(-0.075, -0.075, 0.075, 0.075, 0.31, 0.07, st, 0.015);
    s.ell(0, 0, 0.39, 0.016, 0.016, 0.02, st);
  },
  // torii: twee rode palen, twee balken (de bovenste zwart en iets gebogen aan de uiteinden)
  torii(s) {
    const red = plain('#c0392b'); const blk = plain('#1e1a18');
    for (const x of [-0.22, 0.22]) { s.cyl(x, 0, 0.022, 0, 0.62, red); s.cyl(x, 0, 0.03, 0, 0.05, blk); }
    s.box(-0.27, -0.016, 0.5, 0.27, 0.016, 0.535, red);
    s.box(-0.34, -0.026, 0.6, 0.34, 0.026, 0.64, red);
    s.box(-0.36, -0.03, 0.64, 0.36, 0.03, 0.665, blk);
    for (const x of [-0.36, 0.36]) s.box(x - 0.025, -0.03, 0.655, x + 0.025, 0.03, 0.69, blk);
  },
  obelisk(s) {
    const st = { k: 'stone', c: rgb('#dcc596'), row: 0.06, bw: 0.12 };
    s.box(-0.09, -0.09, 0, 0.09, 0.09, 0.06, st);
    s.poly([[-1, 0, 0.06, 0.05], [1, 0, 0.06, 0.05], [0, -1, 0.06, 0.05], [0, 1, 0.06, 0.05], [0, 0, -1, -0.06], [0, 0, 1, 0.9]], [-0.05, -0.05, 0.06, 0.05, 0.05, 0.9], st);
    s.poly([[1, 0, 0.32, 0.29], [-1, 0, 0.32, 0.29], [0, 1, 0.32, 0.29], [0, -1, 0.32, 0.29], [0, 0, -1, -0.9]], [-0.03, -0.03, 0.9, 0.03, 0.03, 0.98], { k: 'gold' });
  },
  // sfinx: liggend leeuwenlijf op een sokkel, kop met hoofddoek (blauw en goud gestreept)
  sphinx(s) {
    s.box(-0.24, -0.1, 0, 0.24, 0.1, 0.06, { k: 'stone', c: rgb('#cdb27e'), row: 0.03, bw: 0.08 });
    const body = { k: 'stone', c: rgb('#e2d2ac'), row: 0.2, bw: 0.4 };
    s.ell(-0.04, 0, 0.12, 0.16, 0.07, 0.06, body);
    for (const y of [-0.045, 0.045]) s.cap([0.06, y, 0.075], [0.2, y, 0.075], 0.022, body);
    s.ell(0.1, 0, 0.18, 0.045, 0.045, 0.05, body);
    s.ell(0.095, 0, 0.2, 0.055, 0.06, 0.05, { k: 'cloth', c: rgb('#2f6fb5'), c2: rgb('#e0b23a'), zs: true, sw: 0.012 }, 0.17);
  },
  // Grieks beeld op een sokkel (marmer)
  cstatue(s, v) {
    const m = { k: 'stone', c: rgb('#efeae0'), row: 0.3, bw: 0.4 };
    s.box(-0.07, -0.07, 0, 0.07, 0.07, 0.18, { k: 'stone', c: rgb('#d6cfbf'), row: 0.045, bw: 0.07 });
    s.frustum(0, 0, 0.045, 0.03, 0.18, 0.33, m);
    s.rcone([0, 0, 0.33], [0, 0, 0.42], 0.032, 0.028, m);
    s.ell(0, 0, 0.45, 0.022, 0.022, 0.026, m);
    s.cap([0, -0.03, 0.4], v % 2 ? [0.02, -0.06, 0.5] : [0.04, -0.05, 0.33], 0.01, m);
  },
  amphorae(s) {
    const c = [plain('#a85a32'), plain('#b8693c'), plain('#9a5030')];
    for (const [x, y, k] of [[0, 0, 0], [0.07, 0.04, 1], [-0.05, 0.06, 2]]) { s.ell(x, y, 0.08, 0.04, 0.04, 0.07, c[k]); s.cyl(x, y, 0.014, 0.13, 0.17, c[k]); }
  },
  // lamassu: gevleugelde stier met mensenhoofd op een blok, in reliëf van gebakken steen
  lamassu(s) {
    const st = { k: 'brick', c: rgb('#c9ad84') };
    s.box(-0.18, -0.05, 0, 0.18, 0.05, 0.08, st);
    s.box(-0.16, -0.04, 0.08, 0.12, 0.04, 0.3, st);
    s.box(0.1, -0.035, 0.24, 0.18, 0.035, 0.36, st);
    s.cyl(0.14, 0, 0.035, 0.36, 0.42, plain('#2c5fae'));
    s.poly([[0, 0, -1, -0.24], [0, -1, 0, 0.042], [0, 1, 0, 0.042], [-1, 0, 0, 0.18], [0.5, 0, 1, 0.42]], [-0.18, -0.042, 0.24, 0.06, 0.042, 0.42], st); // vleugel
  },
  // Vikingen: gesneden paal met een drakenkop en een schild (v = kijkrichting: 0 = +y, 1 = +x)
  dragonpost(s, v) {
    const [dx, dy] = v ? [1, 0] : [0, 1]; const Q = (o, z) => [dx * o, dy * o, z]; const w = { k: 'carve', c: rgb('#6a2a1e'), c2: rgb('#d9a83a') }; const m = plain('#8a3524'); const y = plain('#d9a83a');
    s.box(-0.055, -0.055, 0, 0.055, 0.055, 0.06, { k: 'stone', c: rgb('#8f8a80'), row: 0.03, bw: 0.05 }); s.box(-0.032, -0.032, 0.06, 0.032, 0.032, 0.6, w);
    s.rcone(Q(-0.01, 0.58), Q(0.03, 0.68), 0.04, 0.032, m); s.rcone(Q(0.03, 0.68), Q(0.07, 0.715), 0.034, 0.036, m); s.rcone(Q(0.07, 0.72), Q(0.17, 0.71), 0.034, 0.018, m); s.rcone(Q(0.07, 0.69), Q(0.145, 0.655), 0.02, 0.01, y); s.rcone(Q(0.06, 0.735), Q(-0.03, 0.77), 0.02, 0.005, y); s.rcone(Q(0.16, 0.715), Q(0.18, 0.745), 0.014, 0.007, y);
    s.hcyl(v ? 'x' : 'y', 0, 0.36, 0.075, 0.032, 0.05, { k: 'shield', c: rgb('#b3392b'), c3: rgb('#ece3cf'), c2: rgb('#d9a83a'), rm: true, pie: 4 });
  },
  // runensteen met rood geverfde tekens in een kransje keien
  vrune(s, v) {
    const m = { k: 'rune', c: rgb('#918d84'), c2: rgb('#b03a26') }; const N = (a, b, z, d) => (v ? [b, a, z, d] : [a, b, z, d]); const h = 0.5; const w = 0.15; const t = 0.04;
    s.poly([N(1, 0, 0.04, w), N(-1, 0, 0.04, w), N(1, 0, 0.55, w * 0.72 + 0.55 * h * 0.86), N(-1, 0, 0.55, w * 0.72 + 0.55 * h * 0.86), N(0, 1, 0.06, t), N(0, -1, 0.06, t), [0, 0, -1, 0], [0, 0, 1, h]], v ? [-t, -w, 0, t, w, h] : [-w, -t, 0, w, t, h], m);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; s.ell(Math.cos(a) * 0.19, Math.sin(a) * 0.14, 0.012, 0.035, 0.03, 0.028, plain(i % 2 ? '#8f8a80' : '#a39d92')); }
  },
  // vuurschaal op drie poten
  firebowl(s) {
    const ir = metal('#3b3733'); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; s.cap([Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0], [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.2], 0.01, ir); } s.cyl(0, 0, 0.085, 0.18, 0.22, ir);
    s.rcone([0, 0, 0.24], [0.01, 0, 0.42], 0.055, 0.005, plain('#ff7a1a', true)); s.rcone([-0.035, 0.015, 0.24], [-0.04, 0.015, 0.34], 0.03, 0.004, plain('#ff8f22', true)); s.rcone([0.025, 0.03, 0.235], [0.03, 0.03, 0.34], 0.032, 0.004, plain('#ffd65a', true));
  },
  // gestapeld brandhout onder een dakje van graszoden
  woodshed(s) {
    const w = plain('#6b4a2e'); for (const x of [-0.17, 0.17]) for (const y of [-0.06, 0.06]) s.cyl(x, y, 0.012, 0, 0.24, w);
    for (let k = 0; k < 4; k++) for (let i = 0; i < 6 - (k % 2); i++) s.hcyl('y', -0.125 + i * 0.05 + (k % 2) * 0.025, 0.026 + k * 0.044, 0.025, -0.075, 0.075, bark(i % 2 ? '#9a6e40' : '#8a6038'));
    s.gable(-0.2, -0.09, 0.2, 0.09, 0.23, 0.07, 'x', { k: 'turf', c: rgb('#5a7437'), fl: 0.08 }, 0.015);
  },
  // droogrek met stokvis
  fishrack(s, v) {
    const w = plain('#6b4a2e'); const P = (a, b, z) => (v ? [b, a, z] : [a, b, z]); for (const e of [-0.2, 0.2]) for (const d of [-0.07, 0.07]) s.cap(P(e, d, 0), P(e, 0, 0.36), 0.012, w); s.cap(P(-0.24, 0, 0.36), P(0.24, 0, 0.36), 0.012, plain('#7c5836'));
    for (let i = 0; i < 6; i++) { const a = -0.165 + i * 0.066; s.rcone(P(a, 0.012, 0.345), P(a, 0.012, 0.2), 0.02, 0.007, plain(i % 2 ? '#cfc4a6' : '#b9ae92')); }
  },
  // Perzische fontein: ronde kom met een turkooise rand en een straal
  fountainp(s) {
    s.cyl(0, 0, 0.2, 0, 0.07, { k: 'stone', c: rgb('#efe6d4'), row: 0.035, bw: 0.06 });
    s.cyl(0, 0, 0.205, 0.06, 0.075, { k: 'glaze', c: rgb('#1f9a9a') });
    s.cyl(0, 0, 0.17, 0.07, 0.072, { k: 'water' });
    s.cyl(0, 0, 0.03, 0.07, 0.16, { k: 'glaze', c: rgb('#2aa3a3') });
    s.ell(0, 0, 0.19, 0.025, 0.025, 0.04, plain('#e8f4f8', true));
  },
  // karavaantent: gestreept doek over een nok
  tent(s, v) {
    s.gable(-0.18, -0.12, 0.18, 0.12, 0, 0.2, 'x', { k: 'cloth', c: rgb(v % 2 ? '#2f6fb5' : '#b0392b'), c2: rgb('#efe6d4'), sw: 0.04 }, 0.01);
    s.box(-0.04, 0.115, 0, 0.04, 0.125, 0.1, plain('#2a1e14'));
  },
  // ---------- Chinezen ----------
  // rode zijden lampion aan een gelakte paal met een krul
  clantern(s) {
    const red = plain('#8e2318'); const L = LAMP.clantern; const au = { k: 'gold' };
    s.box(-0.05, -0.05, 0, 0.05, 0.05, 0.05, MARBLE()); s.box(-0.036, -0.036, 0.05, 0.036, 0.036, 0.08, MARBLE('#d3cec0')); s.cyl(0, 0, 0.017, 0.08, 0.7, red); for (const z of [0.09, 0.4, 0.66]) s.cyl(0, 0, 0.022, z, z + 0.016, au); s.ell(0, 0, 0.72, 0.022, 0.022, 0.026, au);
    s.cap([0, 0, 0.64], [L[0] * 0.6, L[1] * 0.6, 0.7], 0.009, red); s.cap([L[0] * 0.6, L[1] * 0.6, 0.7], [L[0], L[1], 0.685], 0.008, red); s.ell(L[0] * 1.08, L[1] * 1.08, 0.7, 0.012, 0.012, 0.012, au);
    s.cap([L[0], L[1], 0.685], [L[0], L[1], 0.6], 0.003, plain('#3a2a1e')); s.ell(L[0], L[1], L[2], 0.066, 0.066, 0.056, plain('#ff5a30', true)); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; for (const q of [-1, 1]) s.cap([L[0] + Math.cos(a) * 0.066, L[1] + Math.sin(a) * 0.066, L[2]], [L[0] + Math.cos(a) * 0.036, L[1] + Math.sin(a) * 0.036, L[2] + q * 0.047], 0.0028, plain('#c22a16')); }
    for (const z of [L[2] + 0.044, L[2] - 0.058]) s.cyl(L[0], L[1], 0.034, z, z + 0.014, au); s.rcone([L[0], L[1], L[2] - 0.056], [L[0], L[1], L[2] - 0.15], 0.007, 0.011, plain('#d9a83a'));
  },
  // stenen wachtleeuw met een bal onder zijn poot (v = kijkrichting: 0 = +y, 1 = +x)
  guardlion(s, v) {
    const m = { k: 'stone', c: rgb('#cbc5b6'), row: 0.4, bw: 0.5 }; const d = plain('#a7a090'); const Q = (a, z, b = 0) => (v ? [a, b, z] : [b, a, z]); const E = (a, z, b, r, rz, mm = m) => s.ell(...Q(a, z, b), r, r, rz || r, mm);
    s.box(-0.13, -0.13, 0, 0.13, 0.13, 0.05, MARBLE('#bdb7a8')); s.box(-0.105, -0.105, 0.05, 0.105, 0.105, 0.17, { k: 'frieze', pat: 'cloud', z0: 0.05, z1: 0.17, n: 6, c: rgb('#d8d3c5'), c2: rgb('#b1aa99'), c3: rgb('#b1aa99'), re: 0.8 }); s.box(-0.118, -0.118, 0.17, 0.118, 0.118, 0.195, MARBLE());
    s.rcone(Q(-0.05, 0.25), Q(0.025, 0.38), 0.074, 0.056, m); for (const b of [-0.052, 0.052]) { E(-0.045, 0.235, b, 0.042, 0.045); s.rcone(Q(0.045, 0.36, b * 0.85), Q(0.075, 0.215, b * (b > 0 ? 1.1 : 0.9)), 0.026, 0.02, m); E(0.088, 0.21, b, 0.022, 0.016); }
    E(0.088, 0.235, 0.06, 0.03, 0.03, plain('#d9b24a')); E(0.045, 0.455, 0, 0.07, 0.066); E(0.1, 0.44, 0, 0.036, 0.03); s.box(...(v ? [0.09, -0.028, 0.415, 0.134, 0.028, 0.426] : [-0.028, 0.09, 0.415, 0.028, 0.134, 0.426]), plain('#5b4034')); E(0.134, 0.455, 0, 0.012, 0.009, d); for (const b of [-0.026, 0.026]) { E(0.1, 0.483, b, 0.013, 0.013, plain('#efe9da')); E(0.111, 0.484, b, 0.0065, 0.0065, plain('#2a231d')); s.ell(...Q(0.06, 0.525, b * 2.1), 0.017, 0.017, 0.02, m); }
    for (const [n, a0, r, q] of [[10, 0.045, 0.074, 0.025], [9, 0.008, 0.07, 0.029], [6, -0.03, 0.045, 0.029]]) for (let i = 0; i < n; i++) { const a = ((i + (n & 1) * 0.5) / n) * TAU; E(a0, 0.452 + Math.sin(a) * r, Math.cos(a) * r, q, q, i % 2 ? d : plain('#bdb6a6')); } // manen: krullen rondom
    s.rcone(Q(-0.105, 0.22), Q(-0.115, 0.32), 0.016, 0.022, m); for (const [a, z] of [[-0.115, 0.34], [-0.095, 0.37], [-0.13, 0.37], [-0.112, 0.4]]) E(a, z, 0, 0.026, 0.026, d);
  },
  // erepoort over de straat (v = 0: straat langs y, 1: langs x): twee rode zuilen, een beschilderde balk en een groen dak met opwippende hoeken
  cgate(s, v) {
    const red = plain('#ad2c1c'); const B = (a0, b0, z0, a1, b1, z1, m) => (v ? s.box(b0, a0, z0, b1, a1, z1, m) : s.box(a0, b0, z0, a1, b1, z1, m)); const P = (a, b, z) => (v ? [b, a, z] : [a, b, z]); const fz = (pat, z0, z1, n, c, c2, c3) => ({ k: 'frieze', pat, z0, z1, n, c: rgb(c), c2: rgb(c2), c3: rgb(c3), re: 0.4 });
    for (const a of [-0.52, 0.52]) { B(a - 0.065, -0.095, 0, a + 0.065, 0.095, 0.06, MARBLE()); for (const b of [-0.075, 0.075]) { s.hcyl(v ? 'x' : 'y', a, 0.12, 0.055, b - 0.014, b + 0.014, MARBLE('#d8d2c4')); } const c = P(a, 0, 0); s.cyl(c[0], c[1], 0.034, 0.06, 0.94, red); s.cyl(c[0], c[1], 0.044, 0.06, 0.1, MARBLE('#cfc9bb')); s.cyl(c[0], c[1], 0.037, 0.72, 0.735, { k: 'gold' }); }
    B(-0.6, -0.024, 0.62, 0.6, 0.024, 0.7, fz('fret', 0.62, 0.7, 14, '#23598c', '#e6c36a', '#c83a28')); B(-0.62, -0.03, 0.86, 0.62, 0.03, 0.94, fz('cloud', 0.86, 0.94, 12, '#2a6b5a', '#f0dca0', '#c83a28')); B(-0.17, -0.034, 0.715, 0.17, 0.034, 0.845, fz('cloud', 0.715, 0.845, 8, '#1f2f4a', '#e2b33c', '#e2b33c')); for (const a of [-0.34, 0.34]) B(a - 0.012, -0.02, 0.7, a + 0.012, 0.02, 0.86, red);
    B(-0.6, -0.06, 0.94, 0.6, 0.06, 1.0, fz('dougong', 0.94, 1.0, 12, '#7e1f16', '#3f8f74', '#e2c25a')); const tile = { k: 'kawara', c: rgb('#2f8257'), tw: 0.046, rh: 0.05, gl: true }; const x0 = -0.64; const x1 = 0.64;
    if (v) { s.gable(-0.09, x0, 0.09, x1, 1.0, 0.09, 'y', tile, 0.045); s.gable(-0.045, x0 + 0.03, 0.045, x1 - 0.03, 1.045, 0.115, 'y', tile, 0.0); } else { s.gable(x0, -0.09, x1, 0.09, 1.0, 0.09, 'x', tile, 0.045); s.gable(x0 + 0.03, -0.045, x1 - 0.03, 0.045, 1.045, 0.115, 'x', tile, 0.0); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) hull(s, [P(a * 0.75, b * 0.16, 1.055), P(a * 0.75, b * 0.16, 1.04), P(a * 0.56, b * 0.135, 1.0), P(a * 0.685, b * 0.03, 1.02), P(a * 0.56, b * 0.135, 0.985), P(a * 0.685, b * 0.03, 1.0), P(a * 0.58, b * 0.05, 1.075)], tile);
    s.cap(P(-0.6, 0, 1.165), P(0.6, 0, 1.165), 0.015, plain('#1f5c3c')); for (const a of [-0.61, 0.61]) { s.rcone(P(a, 0, 1.16), P(a * 1.03, 0, 1.24), 0.022, 0.009, { k: 'gold' }); } s.ell(...P(0, 0, 1.2), 0.024, 0.024, 0.034, { k: 'gold' }); for (const a of [-0.34, 0.34]) { const c = P(a, 0, 0.555); s.ell(...c, 0.045, 0.045, 0.04, plain('#e0421f', true)); for (const z of [0.59, 0.51]) s.cyl(c[0], c[1], 0.022, z, z + 0.01, { k: 'gold' }); s.cap([c[0], c[1], 0.6], [c[0], c[1], 0.63], 0.003, plain('#3a2a1e')); }
  },
  // siersteen uit het Taimeer: grillige kalksteen vol gaten op een marmeren voet, met wat bamboe en mos
  taihu(s, v) {
    const R = rnd(v * 11 + 5); const k = v % 2 ? -1 : 1; prism(s, 0, 0, 8, 0.2, 0.2, 0, 0.06, MARBLE()); prism(s, 0, 0, 8, 0.178, 0.178, 0.06, 0.075, { k: 'dirt', c: [0.33, 0.27, 0.18] });
    // hoekige brokken met openingen ertussen: twee poten, een brug, weer twee armen en een grillige top (u = opzij op het scherm)
    const chunk = (u, z, ru, rz, c) => { const pts = []; const x0 = u * 0.707; const y0 = -u * 0.707; for (let q = 0; q < 12; q++) { const h = 1 - (2 * (q + 0.5)) / 12; const a = q * 2.39996 + R() * 0.7; const w = Math.sqrt(1 - h * h) * (0.8 + R() * 0.35); const e = Math.cos(a) * w * ru; const f = Math.sin(a) * w * 0.06; pts.push([x0 + e * 0.707 + f * 0.707, y0 - e * 0.707 + f * 0.707, Math.max(0.07, z + h * rz)]); } hull(s, pts, rockM(c)); };
    for (const [u, z, ru, rz, c] of [[-0.075, 0.13, 0.085, 0.09, '#a9aba4'], [0.085, 0.13, 0.07, 0.1, '#b6b7af'], [-0.095, 0.23, 0.07, 0.1, '#b9bab3'], [0.095, 0.25, 0.06, 0.1, '#a3a59e'], [-0.03, 0.33, 0.11, 0.075, '#c0c1b9'], [0.06, 0.35, 0.085, 0.075, '#b1b3ab'],
      [-0.085, 0.43, 0.065, 0.1, '#aeb0a8'], [0.055, 0.45, 0.06, 0.1, '#bcbdb5'], [-0.025, 0.53, 0.095, 0.065, '#c6c7bf'], [0.07, 0.55, 0.06, 0.06, '#b3b5ad'], [-0.055, 0.6, 0.05, 0.07, '#b9bab3'], [0.03, 0.61, 0.045, 0.06, '#a9aba4'], [-0.02, 0.67, 0.045, 0.06, '#c0c1b9']]) chunk(u * k, z, ru, rz, c);
    for (const [x, y] of [[0.11, 0.09], [-0.09, 0.12], [0.13, -0.05]]) tuftOf(s, x, y, 0.09, 0.045, 0.034, ['#2f5226', '#5d8538', '#9dbb5c'], R, 7, 0.45, 0);
    for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.2; const x = -0.12 + Math.cos(a) * 0.02; const y = 0.03 + Math.sin(a) * 0.02; const h = 0.3 + (i % 3) * 0.06; const l = 0.04; s.rcone([x, y, 0.07], [x + Math.cos(a) * l, y + Math.sin(a) * l, 0.07 + h], 0.0065, 0.003, plain('#8aa552')); for (let q = 0; q < 6; q++) { const t = 0.4 + q * 0.12; const b = q * 2.4 + i; const px = x + Math.cos(a) * l * t; const py = y + Math.sin(a) * l * t; s.rcone([px, py, 0.07 + h * t], [px + Math.cos(b) * 0.05, py + Math.sin(b) * 0.05, 0.05 + h * t], 0.01, 0.002, leaf(q % 2 ? '#7fa84a' : '#4e7a32')); } }
  },
  // achthoekige vijver met lotus en goudvissen
  lotusbasin(s) {
    prism(s, 0, 0, 8, 0.27, 0.27, 0, 0.04, MARBLE('#bdb7a8')); prism(s, 0, 0, 8, 0.245, 0.245, 0.04, 0.13, { k: 'frieze', pat: 'cloud', z0: 0.04, z1: 0.13, n: 14, c: rgb('#e4dfd2'), c2: rgb('#b7b09e'), c3: rgb('#b7b09e'), re: 0.7 }); prism(s, 0, 0, 8, 0.262, 0.262, 0.13, 0.155, MARBLE()); prism(s, 0, 0, 8, 0.222, 0.222, 0.15, 0.158, { k: 'water', c: rgb('#24483f') });
    for (const [x, y, r] of [[-0.1, 0.06, 0.055], [0.05, 0.12, 0.045], [0.1, -0.02, 0.06], [-0.02, -0.11, 0.055], [-0.14, -0.06, 0.04], [0.13, 0.09, 0.032]]) { s.ell(x, y, 0.16, r, r, 0.006, leaf('#4f8a3e')); s.ell(x, y, 0.166, r * 0.25, r * 0.25, 0.003, plain('#a9c76a')); }
    for (const [x, y, h, k] of [[-0.03, 0.02, 0.12, 1], [0.13, -0.07, 0.07, 0.8], [-0.1, -0.09, 0.09, 0.75]]) { s.cap([x, y, 0.15], [x, y, 0.15 + h], 0.005, plain('#5a7f3a')); for (let i = 0; i < 7; i++) { const a = i * 0.898; s.rcone([x + Math.cos(a) * 0.01, y + Math.sin(a) * 0.01, 0.15 + h], [x + Math.cos(a) * 0.036 * k, y + Math.sin(a) * 0.036 * k, 0.15 + h + 0.034 * k], 0.014 * k, 0.005 * k, plain(i % 2 ? '#f3a9c4' : '#e97fa6')); } s.ell(x, y, 0.16 + h, 0.016 * k, 0.016 * k, 0.018 * k, plain('#f6d9e2')); s.ell(x, y, 0.175 + h, 0.008 * k, 0.008 * k, 0.008 * k, plain('#e9c44a')); }
    for (const [x, y, a] of [[0.01, 0.17, 0.4], [-0.16, 0.02, 1.8], [0.05, 0.05, 2.7]]) s.rcone([x, y, 0.158], [x + Math.cos(a) * 0.04, y + Math.sin(a) * 0.04, 0.158], 0.009, 0.003, plain('#f0752a', true));
  },
  // laag houten tafeltje met een boompje in een schaal en een blauw-witte pot chrysanten
  penjing(s) {
    const w = plain('#6e3420'); s.box(-0.16, -0.065, 0.12, 0.16, 0.065, 0.14, w); for (const x of [-0.14, 0.14]) for (const y of [-0.05, 0.05]) s.box(x - 0.012, y - 0.012, 0, x + 0.012, y + 0.012, 0.12, w); s.box(-0.14, -0.05, 0.095, 0.14, 0.05, 0.108, plain('#8a4a2c'));
    s.box(-0.135, -0.04, 0.14, 0.01, 0.04, 0.172, plain('#2d5f9a', true)); s.box(-0.128, -0.033, 0.172, 0.003, 0.033, 0.177, { k: 'dirt', c: [0.3, 0.24, 0.15] }); const c = bark('#4a3428'); s.rcone([-0.05, 0, 0.17], [-0.085, 0, 0.225], 0.013, 0.01, c); s.rcone([-0.085, 0, 0.225], [-0.045, 0.005, 0.285], 0.01, 0.006, c); const R = rnd(9); for (const [x, y, z, r] of [[-0.12, 0.01, 0.235, 0.04], [-0.01, 0, 0.262, 0.042], [-0.05, 0, 0.305, 0.05]]) tuftOf(s, x, y, z, r, r * 0.42, NEEDLES, R, 7, 0.44, 0);
    s.ell(0.085, 0, 0.18, 0.042, 0.042, 0.042, plain('#eef1f2', true)); s.cyl(0.085, 0, 0.043, 0.173, 0.187, plain('#2f62ad', true)); s.cyl(0.085, 0, 0.032, 0.215, 0.225, plain('#dfe6ea')); tuftOf(s, 0.085, 0, 0.25, 0.045, 0.03, ['#2f5226', '#56783a', '#8fae58'], R, 7, 0.45, 0); for (let i = 0; i < 8; i++) { const a = i * 2.4; const d = 0.012 + (i % 3) * 0.015; s.ell(0.085 + Math.cos(a) * d, Math.sin(a) * d, 0.29 - d * 0.45, 0.0135, 0.0135, 0.01, plain(i % 2 ? '#f2b62e' : '#e8862a')); }
  },
  // wijnkruiken met rood papier en een vaas van porselein
  cjars(s) {
    const jar = (x, y, z, k, c) => { s.ell(x, y, z + 0.075 * k, 0.062 * k, 0.062 * k, 0.075 * k, plain(c), z); s.cyl(x, y, 0.036 * k, z + 0.13 * k, z + 0.152 * k, plain('#5a3a26')); s.ell(x, y, z + 0.152 * k, 0.04 * k, 0.04 * k, 0.018 * k, plain('#b5281a')); hull(s, [[x + 0.02 * k, y + 0.062 * k, z + 0.08 * k], [x + 0.05 * k, y + 0.05 * k, z + 0.055 * k], [x + 0.062 * k, y + 0.02 * k, z + 0.08 * k], [x + 0.05 * k, y + 0.05 * k, z + 0.112 * k], [x + 0.035 * k, y + 0.035 * k, z + 0.08 * k]], plain('#c8301e')); };
    jar(-0.075, 0.05, 0, 1.05, '#7a5236'); jar(0.065, 0.06, 0, 0.95, '#8c6242'); jar(-0.01, -0.07, 0, 1.1, '#6d472e'); jar(-0.01, 0.03, 0.15, 0.85, '#94694a'); s.ell(0.17, -0.03, 0.06, 0.042, 0.042, 0.055, plain('#eef1f2', true)); s.cyl(0.17, -0.03, 0.0435, 0.052, 0.068, plain('#2f62ad', true)); s.frustum(0.17, -0.03, 0.016, 0.024, 0.11, 0.15, plain('#e6ebee', true));
  },
  // ---------- Turken ----------
  // koperen lantaarn met een koepeltje aan een smeedijzeren krul
  tlantern(s) {
    const ir = metal('#34363a'); const au = metal('#c08a3a'); const L = LAMP.tlantern; prism(s, 0, 0, 8, 0.05, 0.045, 0, 0.09, { k: 'stone', c: rgb('#d8ccb2'), row: 0.045, bw: 0.06 }); s.cyl(0, 0, 0.0145, 0.09, 0.76, ir); for (const z of [0.1, 0.44, 0.72]) s.ell(0, 0, z, 0.022, 0.022, 0.014, au); s.rcone([0, 0, 0.76], [0, 0, 0.84], 0.016, 0.003, au);
    let p = [0, 0, 0.66]; for (let i = 1; i <= 6; i++) { const t = i / 6; const n = [L[0] * t, L[1] * t, 0.66 + Math.sin(t * Math.PI * 0.86) * 0.1]; s.cap(p, n, 0.007, ir); p = n; } s.cap(p, [L[0], L[1], 0.665], 0.003, ir);
    prism(s, L[0], L[1], 6, 0.034, 0.042, L[2] - 0.055, L[2] + 0.045, plain('#ffe08a')); for (let i = 0; i < 6; i++) { const a = (i + 0.5) * (TAU / 6); s.cap([L[0] + Math.cos(a) * 0.039, L[1] + Math.sin(a) * 0.039, L[2] - 0.055], [L[0] + Math.cos(a) * 0.048, L[1] + Math.sin(a) * 0.048, L[2] + 0.045], 0.0045, au); } prism(s, L[0], L[1], 6, 0.042, 0.04, L[2] - 0.068, L[2] - 0.053, au); s.cyl(L[0], L[1], 0.052, L[2] + 0.045, L[2] + 0.056, au); s.ell(L[0], L[1], L[2] + 0.056, 0.044, 0.044, 0.04, au, L[2] + 0.056); s.rcone([L[0], L[1], L[2] + 0.09], [L[0], L[1], L[2] + 0.125], 0.01, 0.003, au); s.ell(L[0], L[1], L[2] - 0.078, 0.012, 0.012, 0.014, au);
  },
  // sadirvan: achthoekige fontein met een tegelrand, slanke zuilen en een breed loden dak met een koepel
  sadirvan(s) {
    const st = { k: 'stone', c: rgb('#ece5d6'), row: 0.05, bw: 0.1 }; const lead = (n) => ({ k: 'glaze', pl: 0.05, ribs: n, c: rgb('#8b969c'), cx: 0, cy: 0 }); const rot = Math.PI / 8;
    prism(s, 0, 0, 8, 0.31, 0.31, 0, 0.03, { k: 'stone', c: rgb('#cfc4ac'), row: 0.05, bw: 0.12 }); prism(s, 0, 0, 8, 0.2, 0.2, 0.03, 0.17, { k: 'frieze', pat: 'tulip', z0: 0.045, z1: 0.155, n: 16, c: rgb('#f2efe6'), c2: rgb('#2a5fa8'), c3: rgb('#c23a2a'), re: 0.2, gl: 1 }); prism(s, 0, 0, 8, 0.21, 0.21, 0.165, 0.185, st); prism(s, 0, 0, 8, 0.175, 0.175, 0.18, 0.1875, { k: 'water', c: rgb('#2f6f86') }); s.cyl(0, 0, 0.022, 0.18, 0.27, st); s.ell(0, 0, 0.27, 0.06, 0.06, 0.018, st); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; s.rcone([Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.27], [Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0.19], 0.007, 0.004, plain('#dcedf2', true)); }
    for (let i = 0; i < 8; i++) { const a = rot + (i / 8) * TAU; const x = Math.cos(a) * 0.275; const y = Math.sin(a) * 0.275; s.cyl(x, y, 0.014, 0.03, 0.47, plain('#f3eee3')); s.cyl(x, y, 0.021, 0.45, 0.475, plain('#d9cfba')); s.cyl(x, y, 0.02, 0.03, 0.05, plain('#d9cfba')); }
    prism(s, 0, 0, 8, 0.27, 0.27, 0.475, 0.545, { k: 'frieze', pat: 'star', z0: 0.475, z1: 0.545, n: 24, c: rgb('#efe9dc'), c2: rgb('#2a5fa8'), c3: rgb('#c9583a'), re: 0.3 }); prism(s, 0, 0, 8, 0.38, 0.36, 0.54, 0.555, wood('#8a5f38')); prism(s, 0, 0, 8, 0.375, 0.17, 0.555, 0.66, lead(24)); prism(s, 0, 0, 8, 0.165, 0.165, 0.655, 0.69, st); s.ell(0, 0, 0.69, 0.165, 0.165, 0.135, lead(16), 0.69); s.ell(0, 0, 0.83, 0.016, 0.016, 0.016, { k: 'gold' }); s.ell(0, 0, 0.856, 0.011, 0.011, 0.011, { k: 'gold' }); s.rcone([0, 0, 0.86], [0, 0, 0.92], 0.007, 0.002, { k: 'gold' });
  },
  // vaandel met paardenstaarten (tuğ) en een gouden bol
  tugpole(s) {
    prism(s, 0, 0, 8, 0.055, 0.045, 0, 0.09, { k: 'stone', c: rgb('#d8ccb2'), row: 0.045, bw: 0.06 }); s.cyl(0, 0, 0.0135, 0.09, 0.95, plain('#a8322a')); for (let z = 0.16; z < 0.62; z += 0.09) s.cyl(0, 0, 0.0155, z, z + 0.012, { k: 'gold' }); s.ell(0, 0, 0.98, 0.034, 0.034, 0.038, { k: 'gold' }); s.rcone([0, 0, 1.01], [0, 0, 1.08], 0.011, 0.002, { k: 'gold' });
    for (let i = 0; i < 3; i++) { const z = 0.93 - i * 0.13; s.cyl(0, 0, 0.026, z, z + 0.02, { k: 'gold' }); for (let j = 0; j < 9; j++) { const a = (j / 9) * TAU + i; s.rcone([Math.cos(a) * 0.018, Math.sin(a) * 0.018, z + 0.004], [Math.cos(a) * 0.036, Math.sin(a) * 0.036, z - 0.115], 0.011, 0.005, { k: 'hair', c: rgb(i % 2 ? '#9a2b22' : '#241c16') }); } }
  },
  // verhoogd perk vol tulpen (v = kleuren), met een rand van bewerkte steen
  tulipbed(s, v) {
    const m = { k: 'frieze', pat: 'star', z0: 0, z1: 0.075, n: 14, c: rgb('#e2d8c2'), c2: rgb('#bba987'), c3: rgb('#bba987'), re: 0.6 }; prism(s, 0, 0, 8, 0.255, 0.255, 0, 0.075, m); prism(s, 0, 0, 8, 0.262, 0.262, 0.07, 0.085, { k: 'stone', c: rgb('#efe8d8'), row: 0.05, bw: 0.1 }); prism(s, 0, 0, 8, 0.225, 0.225, 0.08, 0.09, { k: 'dirt', c: [0.34, 0.23, 0.14] });
    const C = [[['#c8202a', '#ef5a4a'], ['#f0b91e', '#ffe070']], [['#d8579a', '#f7a6cb'], ['#f4efe6', '#ffffff']], [['#e8761e', '#ffb050'], ['#8a2a6a', '#c662a0']]][v % 3]; const R = rnd(v * 7 + 3);
    for (let i = 0; i < 46; i++) { const a = i * 2.39996; const d = 0.205 * Math.sqrt((i + 0.5) / 46); const x = Math.cos(a) * d; const y = Math.sin(a) * d; const h = 0.075 + R() * 0.03; const [c0, c1] = C[d > 0.125 ? 0 : 1]; s.cap([x, y, 0.085], [x, y, 0.09 + h], 0.0035, plain('#5f8a3c')); s.rcone([x, y, 0.088], [x + Math.cos(a * 3) * 0.02, y + Math.sin(a * 3) * 0.02, 0.088 + h * 0.75], 0.0075, 0.002, plain(i % 2 ? '#6f9a48' : '#4f7a34')); s.ell(x, y, 0.098 + h, 0.0135, 0.0135, 0.02, plain(c0)); s.rcone([x - 0.004, y + 0.006, 0.095 + h], [x - 0.006, y + 0.007, 0.121 + h], 0.0075, 0.002, plain(c1)); }
  },
  // tapijt met kussens en een koperen blad met een theepot
  divan(s, v) {
    const [c, c2, c3] = [['#9c2a2c', '#e6b84a', '#2a3f6a'], ['#24467c', '#ecd9a8', '#a8322a'], ['#7a2a3a', '#e2c98c', '#3f7a5a']][v % 3]; s.box(-0.23, -0.17, 0, 0.23, 0.17, 0.012, plain(c2)); s.box(-0.215, -0.155, 0, 0.215, 0.155, 0.014, plain(c)); s.box(-0.185, -0.125, 0, 0.185, 0.125, 0.0155, plain(c3)); s.box(-0.17, -0.11, 0, 0.17, 0.11, 0.017, plain(c)); for (const x of [-0.09, 0.09]) hull(s, [[x - 0.06, 0, 0], [x + 0.06, 0, 0], [x, -0.08, 0], [x, 0.08, 0], [x - 0.06, 0, 0.0185], [x + 0.06, 0, 0.0185], [x, -0.08, 0.0185], [x, 0.08, 0.0185]], plain(c2));
    for (let i = -11; i <= 11; i++) for (const e of [-0.236, 0.236]) s.cap([e, i * 0.014, 0.004], [e * 1.05, i * 0.014, 0.003], 0.003, plain('#efe3c4')); const cu = metal('#b8783a'); s.cyl(0.02, 0.0, 0.03, 0.015, 0.055, wood('#7a4a28')); s.cyl(0.02, 0, 0.078, 0.055, 0.064, cu); s.ell(0.02, -0.005, 0.088, 0.024, 0.024, 0.025, metal('#cf9a4a')); s.rcone([0.04, -0.005, 0.085], [0.066, 0.005, 0.108], 0.007, 0.004, metal('#cf9a4a')); s.rcone([0.02, -0.005, 0.11], [0.02, -0.005, 0.128], 0.01, 0.002, metal('#cf9a4a')); for (const [x, y] of [[-0.03, 0.03], [0.05, 0.045]]) s.cyl(x, y, 0.009, 0.064, 0.082, plain('#c4702c', true));
    for (const [x, y, q] of [[-0.165, -0.105, 0], [-0.17, 0.04, 1], [0.02, -0.135, 2], [0.17, -0.1, 3]]) { s.ell(x, y, 0.045, 0.058, 0.05, 0.034, cloth(['#c23a2a', '#2a5fa8', '#e0a63a', '#3f7a5a'][(q + v) % 4])); s.ell(x, y, 0.078, 0.009, 0.009, 0.005, { k: 'gold' }); }
  },
  // tapijten over een houten rek
  rugrack(s, v) {
    const f = v % 2; const w = wood('#7a4a28', 0.05); const P = (a, b, z) => (f ? [b, a, z] : [a, b, z]); const B = (a0, b0, z0, a1, b1, z1, m) => (f ? s.box(b0, a0, z0, b1, a1, z1, m) : s.box(a0, b0, z0, a1, b1, z1, m)); for (const a of [-0.22, 0.22]) for (const b of [-0.07, 0.07]) s.cap(P(a, b, 0), P(a, 0, 0.4), 0.012, w); s.cap(P(-0.25, 0, 0.4), P(0.25, 0, 0.4), 0.013, w);
    const rug = (a0, a1, z0, pat, c, c2, c3) => { const t = { k: 'frieze', pat, z0, z1: 0.415, n: 6, c: rgb(c), c2: rgb(c2), c3: rgb(c3), re: 0.1 }; B(a0, -0.02, z0, a1, 0.02, 0.415, t); B(a0, -0.021, z0 - 0.012, a1, 0.021, z0, plain('#efe3c4')); }; rug(-0.2, -0.02, 0.1, 'star', '#9c2a2c', '#e6b84a', '#2a3f6a'); rug(0.0, 0.19, 0.16, 'tulip', '#24467c', '#ecd9a8', '#c8443a');
    const q = P(0.1, 0.13, 0.03); s.hcyl(f ? 'y' : 'x', q[f ? 0 : 1], 0.034, 0.034, -0.12, 0.14, { k: 'cloth', c: rgb('#7a2a3a'), c2: rgb('#e2c98c'), sw: 0.03 });
  },
  // open zakken met kruiden, een koperen kan en een kruik
  spices(s, v) {
    const bag = (x, y, k, c) => { s.ell(x, y, 0.05 * k, 0.062 * k, 0.062 * k, 0.062 * k, { k: 'wool', c: rgb('#c9ad7c') }, 0); s.cyl(x, y, 0.052 * k, 0.09 * k, 0.108 * k, { k: 'wool', c: rgb('#d9c194') }); s.cone(x, y, 0.047 * k, 0.1 * k, 0.15 * k, { k: 'dirt', c: rgb(c) }); }; const C = [['#d8641c', '#e8b72a', '#a8281c'], ['#e8b72a', '#8a9a3a', '#c8541c']][v % 2];
    bag(-0.1, 0.05, 1, C[0]); bag(0.03, 0.09, 0.95, C[1]); bag(-0.02, -0.05, 1.05, C[2]); const cu = metal('#b8703a'); s.ell(0.14, -0.02, 0.055, 0.042, 0.042, 0.055, cu, 0); s.frustum(0.14, -0.02, 0.014, 0.022, 0.1, 0.16, cu); s.cap([0.158, -0.012, 0.15], [0.185, 0, 0.075], 0.006, cu); s.rcone([0.11, -0.03, 0.06], [0.08, -0.04, 0.12], 0.008, 0.005, cu); s.ell(0.12, 0.09, 0.04, 0.034, 0.034, 0.042, plain('#a85a32'), 0); s.cyl(0.12, 0.09, 0.015, 0.075, 0.1, plain('#b8693c'));
  },
  // straatlantaarn: stenen voet, paal (hout, later ijzer), arm en een brandende lantaarn
  lamp(s, v) {
    const iron = v >= 1;
    s.box(-0.05, -0.05, 0, 0.05, 0.05, 0.075, { k: 'stone', c: rgb('#a7a090'), row: 0.035, bw: 0.05 });
    s.box(-0.056, -0.056, 0, 0.056, 0.056, 0.02, plain('#8f887c'));
    s.cyl(0, 0, 0.021, 0.075, 0.79, iron ? metal('#34302c') : bark('#5c3d22'));
    if (iron) for (const z of [0.3, 0.55]) s.cyl(0, 0, 0.028, z, z + 0.025, metal('#4a4540'));
    const L = [0.117, -0.117];
    s.cap([0, 0, 0.775], [0.06, -0.06, 0.805], 0.009, iron ? metal('#34302c') : plain('#5c3d22'));
    s.cap([0.06, -0.06, 0.805], [L[0], L[1], 0.775], 0.009, iron ? metal('#34302c') : plain('#5c3d22'));
    s.cap([0, 0, 0.69], [0.05, -0.05, 0.775], 0.006, iron ? metal('#34302c') : plain('#5c3d22')); // schoor
    s.cap([L[0], L[1], 0.775], [L[0], L[1], 0.72], 0.003, metal('#2e2926'));
    s.cone(L[0], L[1], 0.055, 0.66, 0.725, metal('#2e2926'));
    s.box(L[0] - 0.035, L[1] - 0.035, 0.5, L[0] + 0.035, L[1] + 0.035, 0.66, plain('#ffd477', true));
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.cap([L[0] + dx * 0.036, L[1] + dy * 0.036, 0.5], [L[0] + dx * 0.036, L[1] + dy * 0.036, 0.66], 0.005, metal('#2e2926'));
    s.box(L[0] - 0.042, L[1] - 0.042, 0.485, L[0] + 0.042, L[1] + 0.042, 0.5, metal('#2e2926'));
  },
  // waterput: stenen rand, water, houten palen met een as, touw en emmer, pannendakje
  well(s) {
    s.cyl(0, 0, 0.2, 0, 0.2, { k: 'stone', c: rgb('#8f887c'), row: 0.05, bw: 0.08 });
    s.cyl(0, 0, 0.212, 0.19, 0.214, { k: 'stone', c: rgb('#b9b1a1'), row: 0.03, bw: 0.06 });
    s.cyl(0, 0, 0.158, 0.2, 0.2155, { k: 'water' });
    for (const y of [-0.18, 0.18]) s.cap([0, y, 0.2], [0, y, 0.72], 0.02, bark('#6b4523'));
    s.cap([0, -0.2, 0.53], [0, 0.2, 0.53], 0.013, plain('#4a3220'));
    s.cap([0, -0.2, 0.53], [0.05, -0.21, 0.5], 0.006, plain('#3a2414')); // zwengel
    s.cap([0, 0.03, 0.53], [0, 0.03, 0.37], 0.0035, plain('#c9b48a'));
    s.cyl(0, 0.03, 0.032, 0.3, 0.37, wood('#7a5129', 0.015));
    s.cyl(0, 0.03, 0.034, 0.355, 0.362, metal('#5a5f66'));
    s.gable(-0.13, -0.25, 0.13, 0.25, 0.7, 0.17, 'y', { k: 'tiles', c: rgb('#9c4a2c') }, 0.035);
  },
  // struik (v: kleur; 1 = met witte bloesem)
  bush(s, v) {
    const col = ['#4b6b30', '#5c7a38', '#3d5c33'][v % 3];
    bushBlobs(s, col, v + 2);
    if (v % 3 === 1) { const R = rnd(v + 3); for (let k = 0; k < 8; k++) { const a = R() * TAU; s.ell(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.12 + R() * 0.1, 0.012, 0.012, 0.01, plain('#f2f0e6')); } }
  },
  // bloembed: aarde, een rand van steentjes en bloemen op stengels
  flowers(s, v) {
    s.ell(0, 0, 0, 0.2, 0.19, 0.03, { k: 'dirt', c: [0.36, 0.25, 0.16] }, 0);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; s.ell(Math.cos(a) * 0.195, Math.sin(a) * 0.185, 0.012, 0.028, 0.028, 0.02, rockM(k % 2 ? '#a39a89' : '#c4bcab')); }
    const cols = [['#e8536b', '#f4d35e'], ['#b48cf0', '#ffffff'], ['#ff9f43', '#f4e04d'], ['#e86f9a', '#7fb0f0']][v % 4];
    const R = rnd(v * 13 + 7);
    for (let k = 0; k < 14; k++) {
      const a = R() * TAU; const r = Math.sqrt(R()) * 0.15;
      const x = Math.cos(a) * r; const y = Math.sin(a) * r; const h = 0.06 + R() * 0.04;
      s.cap([x, y, 0.02], [x + 0.005, y, h], 0.004, plain('#4a6b30'));
      s.ell(x - 0.012, y, 0.045, 0.014, 0.006, 0.006, leaf('#547338'));
      s.ell(x + 0.005, y, h + 0.006, 0.016, 0.016, 0.011, plain(cols[k % 2]));
    }
  },
  // fruitboom: stam met takken, kruin en vruchten
  fruit(s, v) {
    trunk3(s, 0, 0, 0.3, 0.03);
    limbs(s, 0, 0, 0.18, 0.42, 0.13, 1, '#523821', v);
    crown(s, 0, 0, 0.51, 0.19, 0.18, [LEAF.oak, LEAF.oakD, LEAF.oakY][v % 3], v + 40, 6);
    const fr = ['#d9412f', '#f29b2a', '#e8c43a'][v % 3];
    const R = rnd(v * 31 + 5);
    for (let k = 0; k < 9; k++) { const a = R() * TAU * 0.6 - 0.6; const z = 0.38 + R() * 0.26; s.ell(Math.cos(a) * 0.185, Math.sin(a) * 0.185, z, 0.021, 0.021, 0.021, plain(fr)); }
  },
  // tonnen (v = 1: een derde ton erbovenop)
  barrels(s, v) {
    barrel(s, -0.065, 0.07, 0);
    barrel(s, 0.08, -0.05, 0, '#6e4724');
    if (v % 2) barrel(s, 0.005, 0.01, 0.235, '#86582c');
  },
  // kisten met planken en hoeklatten
  crates(s, v) {
    const crate = (x0, y0, z0, x1, y1, z1, c) => {
      s.box(x0, y0, z0, x1, y1, z1, wood(c, 0.035));
      const d = '#5a3a1e'; const e = 0.012;
      for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) s.box(x - e, y - e, z0, x + e, y + e, z1, plain(d));
      for (const z of [z0, z1 - e * 1.6]) { s.box(x0 - e, y0 - e, z, x1 + e, y0 + e, z + e * 1.6, plain(d)); s.box(x0 - e, y1 - e, z, x1 + e, y1 + e, z + e * 1.6, plain(d)); s.box(x0 - e, y0, z, x0 + e, y1, z + e * 1.6, plain(d)); s.box(x1 - e, y0, z, x1 + e, y1, z + e * 1.6, plain(d)); }
    };
    crate(-0.11, -0.08, 0, 0.05, 0.08, 0.16, '#a8743f');
    crate(0.07, -0.02, 0, 0.19, 0.1, 0.12, '#9c6b3c');
    if (v % 2) crate(-0.08, -0.06, 0.16, 0.03, 0.05, 0.27, '#b8874c');
  },
  // hooiberg (v = 1: met een hooivork)
  hay(s, v) {
    s.ell(0, 0, 0, 0.23, 0.21, 0.36, { k: 'hay' }, 0);
    s.ell(0.02, 0.01, 0.28, 0.12, 0.11, 0.14, { k: 'hay', c: [0.92, 0.78, 0.4] });
    s.cap([-0.16, 0.1, 0.03], [0.16, -0.1, 0.03], 0.012, { k: 'hay', c: [0.75, 0.58, 0.28] }); // losse sprieten onderaan
    if (v % 2) {
      s.cap([0.2, -0.05, 0], [0.31, -0.13, 0.52], 0.008, bark('#7a5129'));
      for (const d of [-0.018, 0, 0.018]) s.cap([0.31 + d * 0.5, -0.13 + d, 0.52], [0.33 + d * 0.5, -0.14 + d, 0.6], 0.004, metal('#8e959f'));
    }
  },
  // kar met een lading (v: 0 hooi, 1 stammen, 2 stenen)
  cart(s, v) {
    s.box(-0.21, -0.1, 0.1, 0.17, 0.1, 0.13, wood('#7a5129', 0.03));
    for (const y of [-0.105, 0.095]) s.box(-0.21, y, 0.13, 0.17, y + 0.01, 0.2, wood('#6b4523', 0.04));
    for (const x of [-0.215, 0.165]) s.box(x, -0.105, 0.13, x + 0.01, 0.105, 0.19, wood('#6b4523', 0.04));
    for (const y of [-0.125, 0.105]) {
      s.hcyl('y', -0.02, 0.09, 0.09, y, y + 0.02, plain('#4a3220'));
      s.hcyl('y', -0.02, 0.09, 0.075, y - 0.002, y + 0.022, plain('#6b4523'));
      s.hcyl('y', -0.02, 0.09, 0.016, y - 0.008, y + 0.028, metal('#8a7a5a'));
      const yf = y > 0 ? y + 0.022 : y - 0.002;
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI; s.cap([-0.02 + Math.cos(a) * 0.07, yf, 0.09 + Math.sin(a) * 0.07], [-0.02 - Math.cos(a) * 0.07, yf, 0.09 - Math.sin(a) * 0.07], 0.006, plain('#8a6238')); }
    }
    s.cap([0.17, -0.06, 0.12], [0.42, -0.07, 0.06], 0.012, bark('#6b4523'));
    s.cap([0.17, 0.06, 0.12], [0.42, 0.05, 0.06], 0.012, bark('#6b4523'));
    if (v % 3 === 0) s.ell(-0.02, 0, 0.2, 0.18, 0.1, 0.09, { k: 'hay' });
    else if (v % 3 === 1) for (const [y, z] of [[-0.05, 0.17], [0.05, 0.17], [0, 0.24]]) logX(s, -0.22, 0.2, y, z, 0.042, '#5c3d22');
    else for (const [x, y, k] of [[-0.12, -0.04, 1], [-0.02, 0.04, 2], [0.08, -0.03, 3], [0.03, 0.0, 4]]) rockShape(s, k, x, y, 0.06, 0.055, 0.07, rockM('#a7a297'));
  },
  // bank met rugleuning
  bench(s) {
    s.box(-0.15, -0.045, 0.11, 0.15, 0.045, 0.135, wood('#9c6b3c', 0.05));
    for (const x of [-0.12, 0.12]) for (const y of [-0.035, 0.035]) s.box(x - 0.012, y - 0.012, 0, x + 0.012, y + 0.012, 0.11, plain('#6b4523'));
    s.box(-0.15, -0.055, 0.135, 0.15, -0.04, 0.27, wood('#8a5f33', 0.04));
    for (const x of [-0.12, 0.12]) s.box(x - 0.01, -0.058, 0.11, x + 0.01, -0.038, 0.28, plain('#6b4523'));
  },
  // houtstapel: gezaagde stammen met jaarringen
  logs(s) {
    for (const [y, z, r, x0, x1] of [[-0.09, 0.045, 0.045, -0.2, 0.17], [0, 0.045, 0.047, -0.17, 0.2], [0.095, 0.045, 0.044, -0.19, 0.18],
      [-0.045, 0.125, 0.043, -0.18, 0.16], [0.05, 0.125, 0.044, -0.16, 0.19], [0.0, 0.2, 0.04, -0.15, 0.15]]) logX(s, x0, x1, y, z, r, '#5c3d22');
    s.cap([0.2, 0.15, 0.0], [0.24, 0.05, 0.0], 0.008, plain('#c9a46a')); // spaanders
    s.ell(0.23, -0.12, 0.004, 0.02, 0.012, 0.006, plain('#d6b27a'));
  },
  // vogelverschrikker
  scare(s) {
    s.cap([0, 0, 0], [0, 0, 0.55], 0.012, bark('#6b4523'));
    s.cap([0, -0.15, 0.38], [0, 0.15, 0.38], 0.01, bark('#6b4523'));
    s.ell(0, 0, 0.3, 0.05, 0.07, 0.11, cloth('#9a5a3a'));
    for (const y of [-1, 1]) { s.cap([0, y * 0.05, 0.38], [0, y * 0.14, 0.37], 0.022, cloth('#8a4a2a')); s.ell(0, y * 0.16, 0.365, 0.02, 0.02, 0.025, { k: 'hay' }); }
    s.ell(0, 0, 0.18, 0.035, 0.05, 0.03, { k: 'hay' }); // stro onder de jas
    s.ell(0.005, 0, 0.47, 0.045, 0.045, 0.05, cloth('#e8d3a0'));
    for (const y of [-0.015, 0.015]) s.ell(0.045, y, 0.48, 0.006, 0.006, 0.006, plain('#2a1d12'));
    s.cyl(0, 0, 0.11, 0.505, 0.515, { k: 'hay', c: [0.79, 0.63, 0.23] });
    s.cyl(0, 0, 0.05, 0.51, 0.58, { k: 'hay', c: [0.79, 0.63, 0.23] });
  },
  // hekje langs een tegelrand (v: 0 = langs x, 1 = langs y)
  fence(s, v) {
    const along = v === 1 ? 'y' : 'x'; const len = 0.7; const n = 5;
    const pt = (t) => (along === 'x' ? [-len / 2 + t * len, 0] : [0, -len / 2 + t * len]);
    for (const z of [0.08, 0.17]) { const a = pt(0); const b = pt(1); s.cap([a[0], a[1], z], [b[0], b[1], z], 0.009, wood('#8a6238', 0.05)); }
    for (let k = 0; k <= n; k++) {
      const [x, y] = pt(k / n);
      s.box(x - 0.014, y - 0.014, 0, x + 0.014, y + 0.014, 0.21, wood('#6b4523', 0.05));
      s.cone(x, y, 0.02, 0.21, 0.24, plain('#9c6b3c'));
    }
  },
  // rotsblok (v: vorm 0..7)
  rock(s, v) {
    const cols = ['#8f887c', '#9c968a', '#857f74', '#a39d90'];
    rockShape(s, v, 0, 0, 0.17, 0.15, 0.2, rockM(cols[v % 4]));
    if (v % 3 === 0) rockShape(s, v + 11, 0.13, 0.1, 0.06, 0.06, 0.06, rockM('#9c968a'));
  },
  // goudader: rots met glanzende klompjes goud
  gold(s, v) {
    rockShape(s, v, 0, 0, 0.17, 0.15, 0.2, rockM('#8a8378'));
    rockShape(s, v + 5, 0.14, 0.11, 0.07, 0.065, 0.08, rockM('#7d776d'));
    const R = rnd(v * 7 + 2);
    for (let k = 0; k < 7; k++) {
      const a = (R() * 0.9 - 0.2) * Math.PI; const z = 0.06 + R() * 0.2;
      const rr = 0.14 * Math.sqrt(Math.max(0.15, 1 - (z / 0.25) ** 2));
      s.ell(Math.cos(a) * rr, Math.sin(a) * rr, z, 0.02 + R() * 0.012, 0.02 + R() * 0.012, 0.016, { k: 'gold' });
    }
  },
  // boomstronk met wortels en een paar spaanders
  stump(s, v) {
    s.cyl(0, 0, 0.065, 0, 0.075 + (v % 3) * 0.012, bark('#5c3d22'));
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + v * 0.7; s.cap([Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.03], [Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.0], 0.018, bark('#4f3420')); }
    s.ell(0.12, 0.03, 0.004, 0.018, 0.01, 0.005, plain('#d6b27a'));
    s.ell(0.08, -0.1, 0.004, 0.014, 0.009, 0.005, plain('#c9a46a'));
  },
  // stapeltje brandhout (bij een gevallen boom of een bosbron)
  woodpile(s) {
    for (const [y, z] of [[-0.035, 0.026], [0.035, 0.026], [0, 0.072]]) logX(s, -0.11, 0.11, y, z, 0.026, '#6b4523');
  },
  campback(s) { campBack(s); },
  // platgebrand barbarenkamp (in je gebied, tot het weer opgebouwd wordt): as op de grond, verkoolde palen (sommige omgevallen),
  // drie ingezakte hutten en wat beenderen
  campruin(s) {
    const R = rnd(77); const ash = plain('#2b2520'); const char = bark('#2e241c'); const burnt = bark('#4a3624');
    s.ell(0, 0, 0, CAMP_R - 0.05, CAMP_R - 0.05, 0.01, { k: 'dirt', c: [0.3, 0.25, 0.19] }, 0);
    for (let i = 0; i < 9; i++) { const an = R() * TAU; const d = R() * 0.9; s.ell(Math.cos(an) * d, Math.sin(an) * d, 0.006, 0.16 + R() * 0.2, 0.12 + R() * 0.16, 0.008, { k: 'dirt', c: [0.17, 0.145, 0.12] }, 0); }
    for (let i = 0; i < 34; i++) {
      const th = (i / 34) * TAU; if (Math.abs(((th - Math.PI / 4 + Math.PI) % TAU + TAU) % TAU - Math.PI) < 0.26) continue;
      const q = R(); if (q < 0.24) continue; // helemaal weg
      const x = Math.cos(th) * CAMP_R; const y = Math.sin(th) * CAMP_R; const h = 0.07 + R() * 0.2;
      if (q > 0.84) s.cap([x, y, 0.03], [x + Math.cos(th + 1.1 + R()) * 0.34, y + Math.sin(th + 1.1 + R()) * 0.34, 0.03], 0.03, char); // omgevallen
      else { s.cap([x, y, 0], [x + (R() - 0.5) * 0.07, y + (R() - 0.5) * 0.07, h], 0.032, q > 0.6 ? burnt : char); s.cone(x, y, 0.024, h, h + 0.05, char); }
    }
    for (const [x, y, r] of [[-0.72, 0.22, 0.24], [0.03, -0.78, 0.28], [-0.62, -0.5, 0.2]]) { // hutten: een stuk wand en balken kriskras
      s.cyl(x, y, r, 0, 0.05 + r * 0.2, wood('#3a2c1e', 0.03)); s.cyl(x, y, r * 0.86, 0.05, 0.055 + r * 0.2, ash);
      for (let k = 0; k < 6; k++) { const an = R() * TAU; const l = r * (0.8 + R() * 0.6); s.cap([x + Math.cos(an) * r, y + Math.sin(an) * r, 0.03 + R() * 0.05], [x - Math.cos(an + 0.5) * l * 0.5, y - Math.sin(an + 0.5) * l * 0.5, 0.12 + R() * 0.16], 0.018, k % 3 ? char : burnt); }
    }
    for (let k = 0; k < 12; k++) { const an = R() * TAU; const d = 0.3 + R() * 0.8; const bn = an + R() * 3; s.cap([Math.cos(an) * d, Math.sin(an) * d, 0.015], [Math.cos(an) * d + Math.cos(bn) * 0.16, Math.sin(an) * d + Math.sin(bn) * 0.16, 0.02], 0.014, k % 2 ? char : burnt); }
    for (const [x, y] of [[-0.25, 0.6], [0.45, 0.55], [0.6, -0.4]]) { s.cap([x - 0.05, y, 0.012], [x + 0.04, y - 0.02, 0.012], 0.009, plain('#d8cfba')); s.ell(x + 0.06, y - 0.02, 0.02, 0.02, 0.02, 0.018, plain('#d8cfba')); }
  },
  // bouwplaats: v = grootte (1-4 tegels) x 10 + stadium (0 uitgraven, 1 lage muren, 2 muren met stijlen, 3 kap en stelling)
  site(s, v) {
    const n = Math.max(1, Math.floor(v / 10)); const st = v % 10; const e = n * 0.5 - 0.1; const k = [1, 1, 1.35, 1.6, 1.85][n];
    const R = rnd(v * 3 + 1); const stn = { k: 'stone', c: rgb('#b3a68c'), row: 0.05, bw: 0.1 }; const beam = wood('#8f6236', 0.03); const pale = wood('#b98a52', 0.03);
    s.box(-e - 0.04, -e - 0.04, 0, e + 0.04, e + 0.04, 0.012, { k: 'dirt', c: [0.5, 0.4, 0.27] });
    const w = 0.07; const hw = [0.045, 0.16, 0.34, 0.42][st] * k; const g = 0.1 * k; // muren rondom, met een opening voor de deur vooraan
    s.box(-e, -e, 0, e, -e + w, hw, stn); s.box(-e, -e, 0, -e + w, e, hw, stn); s.box(e - w, -e, 0, e, e, hw * 0.92, stn);
    s.box(-e, e - w, 0, -g, e, hw * 0.92, stn); s.box(g, e - w, 0, e, e, hw * 0.92, stn);
    const N = n + 1; const post = (x, y, z) => s.box(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, z, beam);
    const hp = [0.2, 0.34, 0.5, 0.56][st] * k;
    for (let i = 0; i <= N; i++) { const q = -e + 0.04 + ((2 * e - 0.08) * i) / N; if (st >= 1 || i % N === 0) { post(q, -e + 0.04, hp); post(-e + 0.04, q, hp); if (st >= 2) { post(e - 0.04, q, hp); if (Math.abs(q) > g) post(q, e - 0.04, hp); } } }
    if (st >= 2) { // zolderbalken
      for (let i = 0; i <= N * 2; i++) { const q = -e + 0.05 + ((2 * e - 0.1) * i) / (N * 2); s.box(-e, q - 0.013, hw, e, q + 0.013, hw + 0.03, pale); }
    } else for (let i = 0; i < n * 3; i++) { const x = (R() - 0.5) * 1.3 * e; const y = (R() - 0.5) * 1.3 * e; rockShape(s, i, x, y, 0.045, 0.04, 0.05, rockM('#a7a08f')); }
    if (st >= 3) { // spanten van het dak
      const zr = hp + e * 0.62; s.cap([0, -e - 0.03, zr], [0, e + 0.03, zr], 0.018, beam);
      for (let i = 0; i <= N * 2; i++) { const q = -e + ((2 * e) * i) / (N * 2); for (const d of [-1, 1]) s.cap([d * (e + 0.03), q, hp], [0, q, zr], 0.014, pale); }
      for (const d of [-1, 1]) s.cap([d * e * 0.5, -e, hp + (zr - hp) * 0.5], [d * e * 0.5, e, hp + (zr - hp) * 0.5], 0.011, beam);
    }
    // stelling langs de twee voorkanten: palen, planken en een ladder
    if (st >= 1) {
      const o = e + 0.07; const zs = [0, 0.2, 0.36, 0.46][st] * k; const zt = zs + 0.16;
      for (let i = 0; i <= n + 1; i++) { const q = -e + ((2 * e) * i) / (n + 1); s.cap([o, q, 0], [o, q, zt], 0.011, beam); s.cap([q, o, 0], [q, o, zt], 0.011, beam); }
      s.box(e + 0.005, -e, zs, o + 0.03, e, zs + 0.014, pale); s.box(-e, e + 0.005, zs, e, o + 0.03, zs + 0.014, pale);
      s.cap([o, -e, zt - 0.02], [o, e, zt - 0.02], 0.008, beam); s.cap([-e, o, zt - 0.02], [e, o, zt - 0.02], 0.008, beam);
      const lx = -e * 0.55; for (const d of [-0.035, 0.035]) s.cap([lx + d, o + 0.12, 0], [lx + d, o + 0.02, zt], 0.007, pale);
      for (let i = 1; i < 6; i++) { const f = i / 6; s.cap([lx - 0.035, o + 0.12 - 0.1 * f, zt * f], [lx + 0.035, o + 0.12 - 0.1 * f, zt * f], 0.005, pale); }
    }
    // bouwstof: planken en een stapeltje stenen
    if (n > 1 || st < 2) { const px = -e * 0.2; const py = -e * 0.1; for (let i = 0; i < 4; i++) s.box(px - 0.16, py - 0.05 + i * 0.012, st >= 2 ? hw + 0.03 + i * 0.012 : 0.012 + i * 0.012, px + 0.16, py + 0.03 + i * 0.01, (st >= 2 ? hw + 0.03 : 0.012) + (i + 1) * 0.012, i % 2 ? pale : beam); }
  },
  // Muurstuk in aanbouw (s.wq in sim.js): v = steen (0/1) x 64 + stadium x 16 + buren (1 = +x, 2 = +y, 4 = -x, 8 = -y).
  // Stadium 0 = afgebakend, met het materiaal klaar; 1-3 = de muur groeit, met een stelling aan de voorkant.
  wallsite(s, v) {
    const stn = v >= 64; const st = (v >> 4) & 3; const m = v & 15; const R = rnd(v * 7 + 3); const w = 0.15;
    const beam = wood('#8f6236', 0.03); const pale = wood('#b98a52', 0.03); const mat = stn ? { k: 'stone', c: rgb('#b3a68c'), row: 0.07, bw: 0.13 } : { k: 'bark', c: rgb('#8a5d33') };
    const arms = [[1, 0], [0, 1], [-1, 0], [0, -1]].filter((_, k) => m & (1 << k)); if (!arms.length) arms.push([1, 0], [-1, 0]);
    // de uitgegraven sleuf waar de muur komt
    for (const [x, y] of arms) s.box(Math.min(x * 0.5, x ? 0 : -w - 0.05), Math.min(y * 0.5, y ? 0 : -w - 0.05), 0, Math.max(x * 0.5, x ? 0 : w + 0.05), Math.max(y * 0.5, y ? 0 : w + 0.05), 0.01, { k: 'dirt', c: [0.47, 0.37, 0.25] });
    s.box(-w - 0.05, -w - 0.05, 0, w + 0.05, w + 0.05, 0.01, { k: 'dirt', c: [0.47, 0.37, 0.25] });
    const h = [0, 0.13, 0.27, 0.4][st];
    if (st === 0) { // piketten met een touw errond, en het materiaal
      for (const [x, y] of arms) for (const d of [-1, 1]) {
        const p = [x * 0.42 + (y ? d * (w + 0.03) : 0), y * 0.42 + (x ? d * (w + 0.03) : 0)]; const q = [y ? d * (w + 0.03) : 0, x ? d * (w + 0.03) : 0];
        for (const a of [p, q]) s.cap([a[0], a[1], 0], [a[0], a[1], 0.13], 0.011, pale);
        s.cap([p[0], p[1], 0.11], [q[0], q[1], 0.11], 0.005, plain('#e8dcc0'));
      }
      if (stn) for (let k = 0; k < 5; k++) rockShape(s, k + 2, (R() - 0.5) * 0.22, (R() - 0.5) * 0.18, 0.05, 0.045, 0.055, rockM('#aba292'));
      else for (let k = 0; k < 4; k++) s.hcyl('x', -0.06 + k * 0.045, 0.028 + (k === 1 ? 0.045 : 0), 0.024, -0.15, 0.15, bark('#8a5d33'));
      return;
    }
    for (const [x, y] of arms) {
      if (stn) s.box(x ? Math.min(0, x * 0.5) : -w, y ? Math.min(0, y * 0.5) : -w, 0, x ? Math.max(0, x * 0.5) : w, y ? Math.max(0, y * 0.5) : w, h * (0.9 + R() * 0.1), mat);
      else for (let k = 0; k < 5; k++) { const a = 0.05 + k * 0.1; const z = Math.max(0.06, h * (st === 3 ? 1 : 0.65 + R() * 0.55)); s.cyl(x * a, y * a, 0.05, 0, z, mat); s.cone(x * a, y * a, 0.05, z, z + 0.05, plain('#d3a869')); }
      if (stn) for (let k = 0; k < 2; k++) { const a = 0.12 + R() * 0.28; s.box(x * a - 0.05, y * a - 0.05, h * 0.9, x * a + 0.05, y * a + 0.05, h + 0.05, mat); } // de volgende laag, half gelegd
    }
    // stelling aan de kant van de kijker (+y voor een muur langs x, +x voor een muur langs y)
    const X = m & 5 || !m; const Y = m & 10; const zt = h + 0.2; const o = w + 0.13;
    const side = (al) => { // al: 1 = langs x
      const P = (a, d, z) => (al ? [a, d, z] : [d, a, z]); const lo = al ? (m & 4 || !m ? -0.45 : -0.1) : (m & 8 ? -0.45 : -0.1); const hi = al ? (m & 1 || !m ? 0.45 : 0.1) : (m & 2 ? 0.45 : 0.1);
      for (const a of [lo, (lo + hi) / 2, hi]) s.cap(P(a, o, 0), P(a, o, zt), 0.012, beam);
      const q0 = P(lo, w + 0.01, h - 0.03); const q1 = P(hi, o + 0.02, h - 0.012); s.box(Math.min(q0[0], q1[0]), Math.min(q0[1], q1[1]), h - 0.03, Math.max(q0[0], q1[0]), Math.max(q0[1], q1[1]), h - 0.014, pale);
      s.cap(P(lo, o, zt - 0.03), P(hi, o, zt - 0.03), 0.009, beam); s.cap(P(lo, o, 0.02), P(hi, o, h - 0.02), 0.007, pale);
    };
    if (X && !(Y && m & 2)) side(1); if (Y && !(X && m & 1)) side(0);
  },
  // het Koninklijke Bouwwerk op de wereldkaart (v = fase 0-9) en de stapels met geleverde grondstoffen ernaast (royal3d.js)
  royal(s, v) { s.anchors = royalScene(s, v); },
  depot(s, v) { depotScene(s, v); },
  // één hut van de barbaren (slagveld in een roverskamp, siegeview.js), in dezelfde stijl als het barbarenkamp in je gebied
  hut(s, v) {
    hut(s, 0, -0.03, [0.35, 0.31, 0.33][v % 3], ['#c9a24a', '#b8913e', '#d0ab55'][v % 3]);
    if (v % 3 === 0) { // paal met een schedel en hoorns
      s.cap([0.42, -0.3, 0], [0.42, -0.3, 0.62], 0.018, bark('#5e4027')); s.ell(0.42, -0.3, 0.66, 0.045, 0.045, 0.05, plain('#efe6d2'));
      for (const sd of [1, -1]) s.cap([0.42, -0.3 + sd * 0.04, 0.67], [0.4, -0.3 + sd * 0.1, 0.75], 0.008, plain('#efe6d2'));
    } else if (v % 3 === 1) for (const [y, z] of [[0.33, 0.026], [0.4, 0.026], [0.365, 0.072]]) logX(s, -0.3, 0.02, y, z, 0.026, '#6b4826'); // brandhout
    else { // speren tegen de wand en een vel op een rek
      for (const [y, l] of [[0.02, 0.62], [0.08, 0.66]]) { s.cap([0.44, y, 0], [0.33, y - 0.02, l], 0.008, bark('#7a5a36')); s.cone(0.33, y - 0.02, 0.018, l, l + 0.08, plain('#b9bcc0')); }
      s.cap([-0.28, 0.36, 0], [-0.28, 0.36, 0.34], 0.013, bark('#5e4027')); s.cap([0.02, 0.4, 0], [0.02, 0.4, 0.34], 0.013, bark('#5e4027')); s.cap([-0.29, 0.36, 0.33], [0.03, 0.4, 0.33], 0.011, bark('#5e4027'));
      s.box(-0.25, 0.374, 0.08, -0.01, 0.386, 0.32, leather('#c9a77a'));
    }
  },
  campfront(s) { campStakes(s, true); },
  // boom (v = soort 0..15, zelfde nummers als nature.js); zonder slagschaduw, die zit al in de grondlaag
  tree(s, v) { (TREES[v] || TREES[0])(s); },
  // dezelfde boom in twee lagen naast elkaar (render-worker.js): links wat stilstaat, rechts het blad dat beweegt (mat.w)
  sway(s, v) { (TREES[v] || TREES[0])(s); },
  // bessenstruik
  berry(s, v) {
    bushBlobs(s, ['#46662e', '#506f34', '#3c5a2e'][v % 3], v + 9);
    const R = rnd(v * 5 + 9);
    for (let k = 0; k < 12; k++) { const a = R() * TAU * 0.55 - 0.5; const z = 0.06 + R() * 0.14; const r = 0.1 - Math.abs(z - 0.12) * 0.3; s.ell(Math.cos(a) * r, Math.sin(a) * r, z, 0.014, 0.014, 0.014, plain('#d6324a', true)); }
  },
};
MODELS.fencex = (s) => MODELS.fence(s, 0);
MODELS.fencey = (s) => MODELS.fence(s, 1);

// planten voor de tuintjes bij de gebouwen (models3d.js), met dezelfde bladeren als de bomen
const seedOf = (x, y) => Math.abs(Math.round(x * 131 + y * 577)) + 3;
const lift = (s, z) => { const up = (a) => [a[0], a[1], a[2] + z]; return { rcone: (a, b, r0, r1, m) => s.rcone(up(a), up(b), r0, r1, m), cyl: (x, y, r, z0, z1, m) => s.cyl(x, y, r, z0 + z, z1 + z, m), ell: (x, y, c, a, b, d, m) => s.ell(x, y, c + z, a, b, d, m) }; }; // op een dak of terras
// Een rij gewas van x0 tot x1 op rij y: een paar lange, bolle ruggen met een rafelige bovenkant (de halmen zitten in het
// materiaal 'crop'), en met ears enkele aren die erboven uitsteken. Weinig vormen: een akker moet snel getekend zijn.
function cropRow(s, x0, x1, y, z, h, pal, ears = true, w = 0.032) {
  const R = rnd(Math.round((x0 + 2) * 97 + (y + 2) * 1013)); const n = Math.max(1, Math.round((x1 - x0) / 0.21)); const st = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const hh = h * (0.9 + R() * 0.2);
    s.ell(x0 + (i + 0.5) * st, y, z + hh * 0.36, st * 0.62, w, hh * 0.64, { k: 'crop', c: rgb(pal[0]), c2: mix3(pal[1], pal[2], 0.3 + R() * 0.4), z0: z, h: hh, cut: 62 });
  }
  if (ears) for (let i = 0, m = Math.round((x1 - x0) / 0.12); i < m; i++) {
    const x = x0 + (i + 0.3 + R() * 0.4) * ((x1 - x0) / m); const t = z + h * (0.98 + R() * 0.16);
    s.rcone([x, y + (R() - 0.5) * w, t - 0.012], [x + 0.014, y + (R() - 0.5) * w, t + 0.006], 0.0065, 0.0035, { k: 'plain', c: rgb(pal[2]) });
  }
}
export const plants = {
  crop: cropRow,
  bush: (s, x, y, r = 0.07, col = '#4b6b30') => tuftOf(s, x, y, r * 0.72, r, r * 0.85, pal3(col), rnd(seedOf(x, y)), 12, 0.44, -0.2),
  cypress: (s, x, y, h = 0.6) => cypress3(s, x, y, 1, h),
  palm: (s, x, y, h = 0.7, z = 0) => palm3(z ? lift(s, z) : s, x, y, h < 0.5 ? 0.72 : 1, seedOf(x, y), h < 0.5 ? h / 0.72 : h),
  olive: (s, x, y, k = 1) => olive3(s, x, y, k, seedOf(x, y)),
  cherry: (s, x, y, k = 1) => cherry3(s, x, y, k, SAKURA[0], seedOf(x, y)),
  pine: (s, x, y, k = 1) => bonsaiPine3(s, x, y, k, seedOf(x, y)),
  birch: (s, x, y, k = 1) => birch3(s, x, y, k, LEAF.birch, seedOf(x, y)),
  spruce: (s, x, y, k = 1) => conifer3(s, x, y, k, LEAF.spruce, 4, 11, 30),
};

export const HAS_PROP = new Set([...Object.keys(MODELS), 'ship', 'critter']);

export function propScene(kind, v = 0) {
  if (kind === 'ship') return shipScene(v); // vissersboten per volk (boats3d.js)
  if (kind === 'critter') return critterScene(v); // eenden, reigers, hazen (critters3d.js)
  const s = new Scene();
  (MODELS[kind] || MODELS.bush)(s, v);
  return s;
}
