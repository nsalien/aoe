// 3D-modellen van de spullen in en rond de stad (voor render3d.js): lantaarns, een put, struiken, bloemen, fruitbomen,
// tonnen, kisten, hooi, karren, banken, houtstapels, vogelverschrikkers, hekjes, rotsblokken, goudaders, stronken en
// bessenstruiken. Voet op (0, 0, 0); x, y in tegels, z omhoog (zie render3d.js). Zelfde maten als de getekende versies
// in towndress.js en art.js, zodat ze er naadloos in passen.
import { Scene, rgb, rotateScene } from './render3d.js';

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
function conifer3(s, x, y, k, pal, tiers, width, height) {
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
      s.rcone([x + ca * l * 0.28, y + sa * l * 0.28, z + hh * 0.36], [x + ca * l, y + sa * l, z - hh * 0.06], w * 0.2 + 0.006 * k, w * 0.06 + 0.003 * k, { k: 'needle', c: col, w: (q + i) & 1 });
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
const MODELS = {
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
// vissersbootje (havenhuis): v = soort * 2 + bemand. Soort 0 roeiboot, 1 met mast en zeil, 2 groter met kajuit en lantaarn.
// Langs x (de boeg naar +x); het spel spiegelt het beeld voor de andere richting.
MODELS.boat = (s, v) => {
  const kind = Math.min(2, Math.floor((v % 6) / 2)); const crew = v % 2 === 1; // (v + 6 = de andere richting, zie propScene)
  const len = kind === 2 ? 0.34 : 0.27; const w = kind === 2 ? 0.11 : 0.09;
  const hull = wood(kind === 0 ? '#7a4a24' : kind === 1 ? '#6b4224' : '#5e3a1e');
  s.ell(0, 0, 0.06, len, w, 0.07, hull, 0); // romp
  s.ell(0, 0, 0.1, len * 0.86, w * 0.78, 0.012, plain('#3a2614')); // binnenkant
  s.ell(len * 0.62, 0, 0.1, len * 0.42, w * 0.5, 0.03, hull, 0.08); // boeg iets hoger
  s.box(-len * 0.75, -w * 0.9, 0.1, len * 0.75, -w * 0.82, 0.118, wood('#c9a26a')); // dolboord
  s.box(-len * 0.75, w * 0.82, 0.1, len * 0.75, w * 0.9, 0.118, wood('#c9a26a'));
  // net in de boeg
  s.ell(len * 0.45, 0, 0.12, 0.06, 0.05, 0.025, { k: 'cloth', c: [0.42, 0.4, 0.32] });
  if (kind === 0) { // riemen
    for (const sg of [-1, 1]) s.cap([-0.02, sg * w * 0.7, 0.12], [0.06, sg * (w + 0.14), 0.02], 0.007, wood('#a8743f'));
  } else {
    const mh = kind === 2 ? 0.52 : 0.42;
    s.cap([0.04, 0, 0.1], [0.04, 0, mh], 0.008, wood('#5a3a1e'));
    s.cap([0.04, 0, mh - 0.3], [-0.16, 0, mh - 0.3], 0.006, wood('#5a3a1e')); // giek
    s.box(-0.15, -0.004, mh - 0.29, 0.03, 0.004, mh - 0.03, cloth(kind === 2 ? '#e8dcc0' : '#d9c9a3'));
    s.box(0.045, -0.003, mh - 0.06, 0.12, 0.003, mh - 0.02, cloth('#b8322a')); // wimpel
  }
  if (kind === 2) { // kajuit achteraan met een lantaarn
    s.box(-len * 0.72, -w * 0.6, 0.1, -len * 0.3, w * 0.6, 0.2, wood('#8a5f33'));
    s.box(-len * 0.76, -w * 0.68, 0.2, -len * 0.26, w * 0.68, 0.215, wood('#5a3a1e'));
    s.cap([-len * 0.5, w * 0.6, 0.2], [-len * 0.5, w * 0.6, 0.3], 0.004, metal('#2e2926'));
    s.box(-len * 0.5 - 0.016, w * 0.6 - 0.016, 0.28, -len * 0.5 + 0.016, w * 0.6 + 0.016, 0.32, plain('#ffd477', true));
  }
  if (crew) { // twee vissers: een met een hengel, een die het net binnenhaalt
    const man = (x, y, c, hat) => {
      s.cap([x, y, 0.11], [x, y, 0.2], 0.026, cloth(c));
      s.ell(x, y, 0.235, 0.022, 0.022, 0.025, plain('#e0b48a'));
      s.cone(x, y, 0.04, 0.25, 0.29, hat ? { k: 'hay' } : cloth('#5a4a3a'));
    };
    man(-0.08, 0.02, '#4f6a7a', true);
    s.cap([-0.06, 0.03, 0.18], [0.1, w + 0.18, 0.38], 0.004, wood('#8a6038')); // hengel
    man(0.08, -0.02, '#8a3a3a', false);
  }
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

export const HAS_PROP = new Set(Object.keys(MODELS));

export function propScene(kind, v = 0) {
  const s = new Scene();
  (MODELS[kind] || MODELS.bush)(s, v);
  return kind === 'boat' && v >= 6 ? rotateScene(s, 3) : s; // bootje dat van de kijker weg vaart: de boeg naar -y
}
