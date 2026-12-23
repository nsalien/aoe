// Vissersboten in 3D: per volk drie eigen types (volgens het niveau van het havenhuis), varend, vissend of aan de steiger.
//   gewoon   roeiboot, visserssmak met een taankleurig zeil, kleine kogge met een kasteeltje
//   Grieken  blauw-witte kaïki, rondschip met een zwanenhals, lang schip met ogen, een ramsteven en een verguld zeil
//   Egypte   papyrusboot, Nijlboot met een smal hoog zeil, ceders schip met een beschilderde kajuit en gouden lotussen
//   Babylon  ronde rieten quffa, geteerde moeraskano met een mattenzeil, rietschip in de vorm van een maansikkel
//   Yamato   platte sampan met een wrikriem, aalscholverboot met een vuurkorf, bezaisen met een groot wit zeil
//   Perzen   teakhouten huri, dhow met een latijnzeil, baghlah met een versierde achtersteven
//   Chinezen sampan met een rieten kap, jonk met taankleurige lattenzeilen, grote jonk met gouden zeilen
//   Turken   witte kayık, kustvaarder met een halve maan in het zeil, staatsiesloep met een koepeltje
//   Vikingen faering, karve met een drakenkop, langschip met schilden en een verguld boegbeeld
// De boeg wijst naar +x, het water ligt op z = 0. Maten in tegels, even groot als in het spel (schaal 1).
import { Scene, rgb, yawScene, poseRange, rotZ } from './render3d.js';
import { person, at, scl } from './figmodels.js';
import { hull, prism, turned } from './shapes.js';

export const SHIP_CIVS = ['none', 'greek', 'egypt', 'babylon', 'yamato', 'persia', 'chinese', 'turks', 'vikings'];
export const DOCK = 0; export const SAIL = 1; export const FISH_A = 2; export const FISH_B = 3; // toestand: zeil opgedoekt en niemand aan boord, varend, het net binnenhalen (2 beelden)
export const shipV = (civ, kind, state, dir) => (((Math.max(0, SHIP_CIVS.indexOf(civ)) * 3 + kind) * 4) + state) * 8 + (((dir % 8) + 8) % 8);
// Wat het spel over een type moet weten: halve lengte en breedte op het water, en de riemen die het beweegt (dol: hoe ver
// vooruit, opzij en hoe hoog; town.js tekent ze, dan kunnen ze echt roeien)
export const SHIP = {
  none: [{ l: 0.46, b: 0.13, oar: [0.02, 0.125, 0.1] }, { l: 0.58, b: 0.15 }, { l: 0.66, b: 0.19 }],
  greek: [{ l: 0.46, b: 0.12, oar: [0.02, 0.115, 0.1] }, { l: 0.6, b: 0.17 }, { l: 0.72, b: 0.16, oar: [-0.1, 0.15, 0.12, 4] }],
  egypt: [{ l: 0.48, b: 0.1, oar: [-0.06, 0.1, 0.09] }, { l: 0.6, b: 0.13 }, { l: 0.7, b: 0.16 }],
  babylon: [{ l: 0.22, b: 0.22, oar: [0.0, 0.2, 0.13] }, { l: 0.6, b: 0.11 }, { l: 0.66, b: 0.15 }],
  yamato: [{ l: 0.48, b: 0.12 }, { l: 0.62, b: 0.12, oar: [-0.24, 0.1, 0.1] }, { l: 0.66, b: 0.18 }],
  persia: [{ l: 0.5, b: 0.1, oar: [0.0, 0.095, 0.1] }, { l: 0.6, b: 0.15 }, { l: 0.7, b: 0.18 }],
  chinese: [{ l: 0.48, b: 0.13 }, { l: 0.6, b: 0.16 }, { l: 0.72, b: 0.19 }],
  turks: [{ l: 0.52, b: 0.1, oar: [0.0, 0.095, 0.1, 2] }, { l: 0.58, b: 0.15 }, { l: 0.72, b: 0.14, oar: [0.1, 0.13, 0.11, 4] }],
  vikings: [{ l: 0.48, b: 0.12, oar: [0.0, 0.11, 0.1, 2] }, { l: 0.6, b: 0.15 }, { l: 0.74, b: 0.16, oar: [0.0, 0.15, 0.13, 4] }],
};

// hoe ze heten (paneel van het havenhuis)
export const SHIP_NAMES = {
  none: ['roeiboot', 'vissmak', 'kogge'], greek: ['kaïki', 'rondschip', 'lang schip'], egypt: ['papyrusboot', 'Nijlboot', 'ceders schip'], babylon: ['quffa', 'moeraskano', 'magur'], yamato: ['sampan', 'aalscholverboot', 'bezaisen'],
  persia: ['huri', 'dhow', 'baghlah'], chinese: ['sampan', 'jonk', 'grote jonk'], turks: ['kayık', 'çektirme', 'staatsiesloep'], vikings: ['faering', 'karve', 'langschip'],
};

// ---------- materialen ----------
const plain = (c, shiny = false) => ({ k: 'plain', c: rgb(c), shiny });
const wood = (c = '#8a5a30') => ({ k: 'timber', c: rgb(c) });
const deck = (c = '#a67c4c') => ({ k: 'boards', c: rgb(c), bw: 0.034, ax: 'x' });
const cloth = (c, c2 = null, sw = 0.06) => ({ k: 'cloth', c: rgb(c), c2: c2 ? rgb(c2) : null, sw });
const wicker = (c = '#c0a060') => ({ k: 'wicker', c: rgb(c) });
const reed = (c = '#cdb468') => ({ k: 'thatch', c: rgb(c) });
const gold = () => ({ k: 'gold' });
const iron = (c = '#3a3c40') => ({ k: 'metal', c: rgb(c) });
const net = (c = '#8f8566', c2 = '#4a4636') => ({ k: 'net', c: rgb(c), c2: rgb(c2) });
const fr = (pat, z0, z1, n, c, c2, c3, o = {}) => ({ k: 'frieze', pat, z0, z1, n, c: rgb(c), c2: rgb(c2), c3: rgb(c3 || c2), re: 0.3, ...o });
const rope = '#c9b48a';
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------- romp ----------
// Een open romp uit planken: stations t = -1 (achter) .. 1 (boeg). L = halve lengte aan het boord, Lw op het water, B = halve breedte.
// z(t) = hoogte van het boord, b(t) = breedte aan het boord (0..1), w(t) = op het water; cols = materiaal per plankgang van boven
// naar onder; lap = overnaads (elke gang steekt onderaan wat uit); fz = hoogte van de vloer. Geeft { x, y, z } (functies van t) terug.
function shell(s, o) {
  const n = o.n || 9; const T = Array.from({ length: n + 1 }, (_, i) => { const q = -1 + (2 * i) / n; return Math.sign(q) * (1 - (1 - Math.abs(q)) ** 1.25); });
  const th = o.th || 0.014; const m = o.cols.length; const bul = o.bulge ?? 0.12; const lap = o.lap ? 0.006 : 0; const zb = -0.015;
  const P = (t, f, sg, inn = 0, out = 0) => {
    const g = o.b(t); const y = o.B * (lerp(g, o.w(t), f) + bul * Math.sin(Math.PI * f) * g) + out; const x = lerp(t * o.L, t * (o.Lw || o.L * 0.86), f);
    return [x, sg * Math.max(0, y - inn), lerp(o.z(t), zb, f)];
  };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const sg of [1, -1]) {
    const f0 = j / m; const f1 = (j + 1) / m; const a = T[i]; const b = T[i + 1];
    hull(s, [P(a, f0, sg), P(b, f0, sg), P(a, f1, sg, 0, lap), P(b, f1, sg, 0, lap), P(a, f0, sg, th), P(b, f0, sg, th), P(a, f1, sg, th), P(b, f1, sg, th)], o.cols[j]);
  }
  if (o.rail) for (let i = 0; i < n; i++) for (const sg of [1, -1]) { const p = P(T[i], 0, sg); const q = P(T[i + 1], 0, sg); s.cap([p[0], p[1], p[2] + 0.002], [q[0], q[1], q[2] + 0.002], o.rr || 0.0085, o.rail); }
  // vloer
  const fz = o.fz ?? 0.03; const pts = []; for (const t of T) { const f = Math.min(1, Math.max(0, (o.z(t) - fz) / (o.z(t) - zb))); for (const sg of [1, -1]) { const p = P(t * 0.97, f, sg, th * 0.6); pts.push([p[0], p[1], fz], [p[0], p[1], fz - 0.012]); } }
  hull(s, pts, o.floor || deck('#8f6a40'));
  // platte achtersteven (spiegel)
  if (o.transom) { const c = []; for (const f of [0, 0.5, 1]) for (const sg of [1, -1]) { const p = P(-1, f, sg); c.push(p, [p[0] + 0.016, p[1], p[2]]); } hull(s, c, o.transom); }
  if (o.prowT) { const c = []; for (const f of [0, 0.5, 1]) for (const sg of [1, -1]) { const p = P(1, f, sg); c.push(p, [p[0] - 0.016, p[1], p[2]]); } hull(s, c, o.prowT); }
  // banken
  for (const t of o.seats || []) { const p = P(t, 0, 1, th); const z = o.z(t) - 0.02; s.box(p[0] - 0.02, -p[1] - 0.004, z - 0.01, p[0] + 0.02, p[1] + 0.004, z, o.seat || wood('#b98f5a')); }
  return { x: (t) => t * o.L, y: (t) => o.B * o.b(t), z: o.z, P };
}
const oval = (p = 2.2) => (t) => (1 - Math.abs(t) ** p) ** 0.62; // spits aan beide kanten
const spoon = (stern = 0.62, p = 2.4) => (t) => (t > 0 ? (1 - t ** p) ** 0.6 : 1 - (1 - stern) * (-t) ** 2.2); // spitse boeg, brede achterkant
const flat = (bow = 0.5, stern = 0.72) => (t) => (t > 0 ? 1 - (1 - bow) * t ** 2.2 : 1 - (1 - stern) * (-t) ** 2.2); // platte sampan
const sheer = (mid, bow, stern, p = 2.2) => (t) => mid + (t > 0 ? bow * t ** p : stern * (-t) ** p);
// kromme steven uit een paar punten [x, z] met straal r0 -> r1
function stem(s, pts, r0, r1, m, sc = null) { for (let i = 0; i + 1 < pts.length; i++) { const k = pts.length - 1; s.rcone([pts[i][0], 0, pts[i][1]], [pts[i + 1][0], 0, pts[i + 1][1]], lerp(r0, r1, i / k), lerp(r0, r1, (i + 1) / k), m, sc); } }

// ---------- zeilen ----------
// Doek uit losse vakjes over het vlak F(u, v): zo kan het bollen en heeft elke baan haar eigen kleur
function sheet(s, F, nu, nv, mat, th = 0.005) {
  // hoekpunten, met de dikte langs de helling van het doek op die plaats: zo sluiten de vakjes precies op elkaar aan
  const G = []; const E = 0.02;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu; const v = j / nv; const p = F(u, v); const a = F(Math.max(0, u - E), v); const b = F(Math.min(1, u + E), v); const c = F(u, Math.max(0, v - E)); const d = F(u, Math.min(1, v + E));
    const U = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const V = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; const N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]]; const l = Math.hypot(...N) || 1;
    G.push([p, [p[0] + (N[0] / l) * th, p[1] + (N[1] / l) * th, p[2] + (N[2] / l) * th]]);
  }
  const at2 = (i, j) => G[i * (nv + 1) + j];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const m = mat(i, j); if (m) hull(s, [...at2(i, j), ...at2(i + 1, j), ...at2(i, j + 1), ...at2(i + 1, j + 1)], m); }
}
const mast = (s, x, z0, z1, c = '#7a5230', r = 0.012) => { s.rcone([x, 0, z0], [x, 0, z1], r, r * 0.7, wood(c)); };
const line = (s, a, b, r = 0.0032, c = rope) => s.cap(a, b, r, plain(c));
// Vierkant zeil aan een ra: zt = hoogte van de ra, zf = onderkant, w/wf = halve breedte boven en onder, d = hoe bol; mat(i, j).
// Aan de steiger: de ra half gestreken met het zeil eraan opgerold.
function square(s, x, o, up) {
  const { zt, zf, w, wf = w * 1.04, d = 0.09, nu = 8, nv = 5, c = '#efe6d2', yard = '#7a5230' } = o;
  if (!up) {
    const z = o.furl ?? lerp(zf, zt, 0.72); s.cap([x + 0.014, -w, z], [x + 0.014, w, z], 0.008, wood(yard)); const n = 6;
    for (let i = 0; i < n; i++) { const a = -w * 0.94 + (w * 1.88 * i) / n; const b = a + (w * 1.88) / n; s.rcone([x + 0.016, a, z - 0.018], [x + 0.016, b, z - 0.018 - (i % 2 ? 0.002 : -0.002)], 0.019, 0.02, cloth(o.fc || c, o.fc2 || null, 0.03)); s.cyl(x + 0.016, b, 0.004, z - 0.04, z + 0.008, plain(rope)); }
    return z;
  }
  const F = (u, v) => { const q = 2 * u - 1; return [x + 0.014 + d * Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.07)) * (1 - q * q * 0.55), q * lerp(w, wf, v), zt - (zt - zf) * v + (o.arc ?? 0.025) * v * (1 - q * q)]; };
  s.cap([x + 0.012, -w * 1.07, zt], [x + 0.012, w * 1.07, zt], 0.009, wood(yard)); sheet(s, F, nu, nv, o.mat || (() => cloth(c)));
  if (o.boom) s.cap([x + 0.02, -wf * 1.05, zf - 0.004], [x + 0.02, wf * 1.05, zf - 0.004], 0.007, wood(yard));
  if (o.ropes !== false) for (const sg of [-1, 1]) line(s, F(sg > 0 ? 1 : 0, 1), [x - 0.16, sg * (o.sy || 0.1), o.sz || 0.1]);
  o.F = F; return zt;
}
// rond teken in het midden van een bol vierkant zeil
const emblem = (s, o, v, r, m, dy = 0, dz = 0, out = 0) => { const c = o.F(0.5, v); s.ell(c[0] - 0.004 + out, c[1] + dy, c[2] + dz, 0.012, r, r, m); };
// Zeil in de lengterichting: driehoek of vierhoek tussen A (voor onder), B (boven voor), C (boven achter), D (achter onder); d = bol naar -y
function fore(s, A, B, C, D, o = {}) {
  const d = o.d ?? 0.05; const F = (u, v) => { const p = mix3(mix3(B, C, u), mix3(A, D, u), v); return [p[0], p[1] - d * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)), p[2]]; };
  sheet(s, F, o.nu || 6, o.nv || 5, o.mat || (() => cloth(o.c || '#efe6d2'))); return F;
}
// Latijnzeil: lange schuine ra van T (voor, laag) naar H (achter, hoog), de schoot in S (achter, laag). up = false: om de ra gerold
function lateen(s, T, H, S, o = {}, up = true) {
  const n = 5; const bow = o.bow ?? 0.03; const Y = (t) => { const p = mix3(T, H, t); return [p[0] - bow * Math.sin(Math.PI * t) * 0.4, p[1], p[2] + bow * Math.sin(Math.PI * t)]; };
  for (let i = 0; i < n; i++) s.rcone(Y(i / n), Y((i + 1) / n), 0.0095 - i * 0.001, 0.0085 - i * 0.001, wood(o.yard || '#8a5f38'));
  if (!up) { for (let i = 0; i < 7; i++) { const a = Y(0.12 + i * 0.11); const b = Y(0.12 + (i + 1) * 0.11); s.rcone([a[0], a[1], a[2] - 0.016], [b[0], b[1], b[2] - 0.016], 0.017, 0.018, cloth(o.fc || o.c || '#efe6d2')); } return null; }
  const d = o.d ?? 0.07; const F = (u, v) => { const p = mix3(Y(1 - u), S, v); const q = Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.06)) * Math.sin(Math.PI * (0.12 + u * 0.8)); return [p[0], p[1] + d * q, p[2]]; };
  // u = van de top naar de voorkant langs de ra, v = naar de schoot toe
  sheet(s, F, o.nu || 7, o.nv || 6, o.mat || (() => cloth(o.c || '#efe6d2'))); line(s, S, [S[0] - 0.05, 0, o.sz || 0.12]); return F;
}
// Jonkzeil met latten: x = mast, w0/w1 = hoe ver voor en achter de mast, z0..z1, n banen; de achterrand is rond
function junkSail(s, x, z0, z1, w0, w1, o, up) {
  const n = o.n || 5; const bm = plain(o.lat || '#d9b878'); const m = o.m; const Y = o.y || 0.012; const lean = o.lean ?? 0.04;
  if (!up) { for (let i = 0; i < 4; i++) { const z = z0 + i * 0.022; s.box(x - w1, Y - 0.012, z, x + w0, Y + 0.012, z + 0.017, m); s.cap([x - w1 - 0.012, Y, z], [x + w0 + 0.012, Y, z], 0.0055, bm); } return; }
  const E = (v) => { const h = lerp(z0, z1, v); const back = -w1 * (1 + 0.16 * Math.sin(v * Math.PI * 0.8) - 0.34 * Math.max(0, v - 0.7) / 0.3); return [[x + w0 * (1 - v * 0.25) + lean * v, h + v * 0.02], [x + back + lean * v, h + v * (o.peak ?? 0.09)]]; };
  for (let j = 0; j < n; j++) { const a = E(j / n); const b = E((j + 1) / n); const F = (u, v) => { const p = lerp(a[0][0], a[1][0], u); const q = lerp(b[0][0], b[1][0], u); const pz = lerp(a[0][1], a[1][1], u); const qz = lerp(b[0][1], b[1][1], u); return [lerp(p, q, v), Y + 0.026 * Math.sin(Math.PI * v) + 0.03 * Math.sin(Math.PI * u), lerp(pz, qz, v)]; }; sheet(s, F, 4, 2, () => m); }
  for (let j = 0; j <= n; j++) { const a = E(j / n); s.cap([a[0][0], Y + 0.006, a[0][1]], [lerp(a[0][0], a[1][0], 0.5), Y + 0.036, lerp(a[0][1], a[1][1], 0.5)], 0.006, bm); s.cap([lerp(a[0][0], a[1][0], 0.5), Y + 0.036, lerp(a[0][1], a[1][1], 0.5)], [a[1][0], Y + 0.006, a[1][1]], 0.006, bm); }
}
// wimpel in de mast: wappert naar voren (de wind komt van achter)
const pennant = (s, x, z, l, c, h = 0.034) => { hull(s, [[x, -0.003, z], [x, 0.003, z], [x, -0.003, z - h], [x, 0.003, z - h], [x + l * 0.55, 0.012, z - h * 0.15], [x + l * 0.55, 0.018, z - h * 0.75], [x + l, -0.004, z - h * 0.5]], plain(c)); };
const lantern = (s, x, y, z, k = 1, c = '#ffd27a') => { s.cyl(x, y, 0.016 * k, z, z + 0.034 * k, plain(c, true)); s.cone(x, y, 0.022 * k, z + 0.034 * k, z + 0.056 * k, iron()); s.cyl(x, y, 0.019 * k, z - 0.006 * k, z, iron()); };
const shieldAt = (s, x, y, z, r, c, c2, emb = 0) => s.hcyl('y', x, z, r, Math.min(y, y + Math.sign(y) * 0.012), Math.max(y, y + Math.sign(y) * 0.012), { k: 'shield', c: rgb(c), c2: rgb(c2), emb });
// oog op de boeg
function eye(s, x, y, z, k = 1) { for (const sg of [1, -1]) { s.ell(x, sg * y, z, 0.026 * k, 0.007, 0.018 * k, plain('#f7f2e4')); s.ell(x + 0.003, sg * (y + 0.003), z, 0.011 * k, 0.007, 0.012 * k, plain('#1d2a44')); } }
// drakenkop of vogelkop op een steven
function dragon(s, x, z, k, m, m2) {
  const Q = (a, h) => [x + a * k, 0, z + h * k];
  s.rcone(Q(0, 0), Q(0.05, 0.1), 0.026 * k, 0.024 * k, m); s.rcone(Q(0.05, 0.1), Q(0.045, 0.17), 0.024 * k, 0.026 * k, m); s.rcone(Q(0.045, 0.175), Q(0.13, 0.165), 0.03 * k, 0.015 * k, m); s.rcone(Q(0.06, 0.155), Q(0.12, 0.138), 0.015 * k, 0.009 * k, m2);
  for (const sg of [-1, 1]) { s.rcone([x + 0.035 * k, sg * 0.016 * k, z + 0.195 * k], [x + 0.0 * k, sg * 0.026 * k, z + 0.235 * k], 0.01 * k, 0.003 * k, m2); s.ell(x + 0.075 * k, sg * 0.022 * k, z + 0.182 * k, 0.007 * k, 0.005 * k, 0.007 * k, plain('#1a1410')); }
  for (let i = 0; i < 3; i++) s.rcone(Q(0.02 - i * 0.012, 0.17 - i * 0.045), Q(-0.02 - i * 0.012, 0.185 - i * 0.045), 0.012 * k, 0.003 * k, m2);
}

// ---------- bemanning en vangst ----------
const HATS = { none: '#d8ae52', greek: '#d8c08a', egypt: '#efe6d2', babylon: '#8a3a2a', yamato: '#d9b45a', persia: '#c9a24a', chinese: '#d9b45a', turks: '#efe9da', vikings: '#7a5a3a' };
const BODY = ['#4f6a7a', '#8a3a3a', '#6a7a4a', '#7a5a3a'];
// een visser: k = grootte, yaw = kijkrichting (0 = naar de boeg), sit = hoogte van de bank (dan zit hij)
function man(s, civ, x, y, z, yaw, i, mode = 'idle', f = 0, sit = null, L = {}) {
  const i0 = s.prims.length; const q = scl(at(s, x, y, z), [0, 0, 0], 0.8);
  person(q, { body: BODY[i % 4], skin: (i + (civ === 'egypt' ? 2 : civ === 'vikings' || civ === 'none' ? 0 : 1)) % 4, hat: HATS[civ] || '#d8ae52', civ: civ === 'none' ? undefined : civ, straddle: 0.05, ...L }, mode, f, sit);
  if (yaw) poseRange(s.prims, i0, s.prims.length, rotZ(yaw), [x, y, z]);
}
const FISHC = ['#a9b9c4', '#c4ced4', '#8fa3b0'];
function catchBasket(s, x, y, z, k = 1, m = wicker()) { s.cyl(x, y, 0.036 * k, z, z + 0.034 * k, m); for (let i = 0; i < 5; i++) { const a = i * 2.2; s.oell([x + Math.cos(a) * 0.014 * k, y + Math.sin(a) * 0.014 * k, z + (0.036 + (i % 2) * 0.006) * k], [[Math.cos(a * 1.7), Math.sin(a * 1.7), 0.15], [-Math.sin(a * 1.7), Math.cos(a * 1.7), 0], [0, 0, 1]], [0.022 * k, 0.007 * k, 0.006 * k], { k: 'metal', c: rgb(FISHC[i % 3]) }); } }
const netHeap = (s, x, y, z, k = 1) => { s.ell(x, y, z, 0.055 * k, 0.045 * k, 0.032 * k, net(), z); s.ell(x - 0.025 * k, y + 0.02 * k, z, 0.035 * k, 0.034 * k, 0.045 * k, net('#9a8f6e'), z); for (let i = 0; i < 4; i++) s.ell(x + Math.cos(i * 1.7) * 0.045 * k, y + Math.sin(i * 1.7) * 0.036 * k, z + 0.018 * k, 0.008 * k, 0.008 * k, 0.007 * k, plain(i % 2 ? '#c8642e' : '#e0c79a')); };
// net dat over het boord hangt (en met vis naar boven komt)
function haul(s, x, y, zr, step, w = 0.11) {
  const F = (u, v) => [x - w / 2 + w * u, y + 0.012 + 0.05 * v + 0.012 * Math.sin(u * 9), zr + 0.012 - (zr + 0.03) * v]; sheet(s, F, 4, 3, () => net('#a89d78'), 0.006);
  for (let i = 0; i < 3 + step; i++) { const u = 0.18 + ((i * 0.37) % 0.7); const v = 0.25 + ((i * 0.29) % 0.55); const p = F(u, v); s.oell([p[0], p[1] + 0.008, p[2]], [[0.6, 0.1, 0.8], [0, 1, 0], [-0.8, 0, 0.6]], [0.02, 0.006, 0.007], { k: 'metal', c: rgb(FISHC[i % 3]) }); }
}
// de hele bemanning: stuurman achteraan met een roer of riem, en iemand vooraan die uitkijkt of het net binnenhaalt.
// o: hx, hz = plaats en vloer van de stuurman, fx, fz = de visser, y = boord bij de visser, zr = hoogte van het boord
function crew(s, civ, st, o) {
  if (st === DOCK) return;
  const fish = st >= FISH_A; const b = st === FISH_B ? 1 : 0;
  if (o.hx !== undefined) man(s, civ, o.hx, o.hy || 0, o.hz ?? 0.03, fish && o.turn !== false ? 0.7 : 0, 0, 'idle', fish ? b * 4 : 0, o.hs ?? null, o.hL);
  if (o.fx === undefined) return;
  if (!fish) { man(s, civ, o.fx, 0, o.fz ?? 0.03, o.row ? Math.PI : 0.25, 1, 'idle', 2, o.fs ?? null, o.fL); return; }
  const yy = o.y - 0.055; man(s, civ, o.fx - 0.035, yy, o.fz ?? 0.03, Math.PI / 2, 1, 'talk', b ? 3 : 6, null, o.fL); haul(s, o.fx - 0.035, o.y - 0.01, o.zr, b);
}
const tiller = (s, x, z, c = '#7a5230') => { s.box(x - 0.03, -0.006, -0.03, x, 0.006, z, wood(c)); s.cap([x - 0.015, 0, z], [x + 0.1, 0, z + 0.02], 0.006, wood(c)); };
// stuurriem opzij van de achtersteven
const steer = (s, x, y, z, c = '#9a6f40', gm = null) => { s.cap([x + 0.09, y * 0.6, z + 0.13], [x - 0.07, y * 1.25, -0.02], 0.007, wood(c)); s.oell([x - 0.075, y * 1.27, 0.0], [[0.78, -0.2, 0.6], [0.2, 1, 0], [-0.6, 0, 0.78]], [0.028, 0.006, 0.055], gm || wood(c)); };

// ---------- de boten ----------
const KIEL = ['#9c6c3e', '#8a5c33', '#744a28'];
const planks = (cs) => cs.map((c) => wood(c));
const BOATS = {
  none: [
    (s, st) => {
      const h = shell(s, { L: 0.47, Lw: 0.4, B: 0.13, z: sheer(0.09, 0.055, 0.02), b: spoon(0.66), w: (t) => spoon(0.5)(t) * 0.68, cols: planks(KIEL), lap: 1, rail: wood('#c49a62'), transom: wood('#8a5c33'), seats: [-0.72, -0.22, 0.32] });
      s.rcone([0.46, 0, 0.15], [0.41, 0, 0], 0.012, 0.011, wood('#6b4424')); netHeap(s, 0.29, 0, 0.04, 0.9); catchBasket(s, -0.24, 0.05, 0.03);
      if (st === DOCK) for (const y of [0.035, -0.045]) { s.cap([-0.3, y, 0.09], [0.26, y * 1.4, 0.1], 0.006, wood('#d0a468')); s.box(0.24, y * 1.4 - 0.016, 0.094, 0.33, y * 1.4 + 0.016, 0.102, wood('#d0a468')); }
      crew(s, 'none', st, { hx: -0.31, hs: 0.105, hz: 0, fx: 0.06, fs: 0.1, fz: st === SAIL ? 0 : 0.03, row: true, y: h.y(0.1), zr: 0.092 }); return {};
    },
    (s, st) => {
      const h = shell(s, { L: 0.58, Lw: 0.5, B: 0.155, z: sheer(0.12, 0.08, 0.035), b: spoon(0.6), w: (t) => spoon(0.42)(t) * 0.7, cols: [plain('#e9e0c8'), wood('#2f4f5f'), wood('#294552'), wood('#5a3420')], rail: wood('#c49a62'), transom: wood('#2f4f5f'), fz: 0.05 });
      stem(s, [[0.51, 0], [0.57, 0.12], [0.6, 0.225]], 0.013, 0.011, wood('#c49a62')); s.cap([0.5, 0, 0.19], [0.78, 0, 0.27], 0.009, wood('#8a5f38')); mast(s, 0.12, 0.04, 0.84); const up = st !== DOCK; const tan = (i, j) => cloth(j === 0 ? '#a8542e' : i % 2 ? '#b5603a' : '#ad5833');
      if (up) { fore(s, [0.1, 0, 0.2], [0.1, 0, 0.62], [-0.3, 0.02, 0.8], [-0.42, 0.03, 0.2], { nu: 6, nv: 5, mat: tan, d: 0.08 }); fore(s, [0.76, 0, 0.27], [0.14, 0, 0.78], [0.13, 0, 0.76], [0.15, 0.02, 0.25], { nu: 4, nv: 4, mat: () => cloth('#d9c7a0'), d: 0.05 }); } else { s.rcone([0.1, 0.0, 0.225], [-0.42, 0.0, 0.225], 0.022, 0.017, cloth('#b5603a')); for (const x of [0, -0.13, -0.26, -0.38]) s.hcyl('x', 0, 0.225, 0.0225, x, x + 0.008, plain(rope)); }
      s.cap([0.11, 0, 0.2], [-0.45, 0, 0.2], 0.008, wood('#8a5f38')); s.cap([0.11, 0, up ? 0.63 : 0.26], [-0.32, 0.02, up ? 0.82 : 0.28], 0.0075, wood('#8a5f38')); line(s, [0.12, 0, 0.82], [0.77, 0, 0.27]); for (const y of [0.13, -0.13]) line(s, [0.12, 0, 0.72], [0.04, y, 0.12]); pennant(s, 0.12, 0.86, 0.15, '#b8322a');
      tiller(s, -0.57, 0.16); netHeap(s, 0.33, 0, 0.07, 1); catchBasket(s, -0.06, -0.07, 0.05); crew(s, 'none', st, { hx: -0.42, hz: 0.05, fx: 0.24, fz: 0.05, y: h.y(0.35), zr: 0.13 }); return {};
    },
    (s, st) => {
      const h = shell(s, { L: 0.66, Lw: 0.55, B: 0.19, z: sheer(0.17, 0.07, 0.06), b: spoon(0.7), w: (t) => spoon(0.42)(t) * 0.66, cols: planks(['#a5713f', '#93622f', '#a06d3b', '#865628', '#6a4322']), lap: 1, rail: wood('#5a3a20'), rr: 0.011, transom: wood('#8a5a30'), fz: 0.08, n: 10 });
      stem(s, [[0.56, 0], [0.64, 0.14], [0.68, 0.27]], 0.016, 0.014, wood('#5a3a20'));
      // achterkasteel met kantelen, een boogdeurtje en een lantaarn; kleiner platform vooraan
      s.box(-0.66, -0.15, 0.21, -0.36, 0.15, 0.225, deck('#b48a55')); for (const [x, y] of [[-0.64, 0.135], [-0.64, -0.135], [-0.38, 0.14], [-0.38, -0.14]]) s.box(x - 0.012, y - 0.012, 0.1, x + 0.012, y + 0.012, 0.3, wood('#5a3a20')); s.box(-0.665, -0.155, 0.225, -0.655, 0.155, 0.27, wood('#b8322a')); for (const sg of [-1, 1]) for (let i = 0; i < 4; i++) s.box(-0.655 + i * 0.078, sg * 0.15 - 0.006, 0.225, -0.61 + i * 0.078, sg * 0.15 + 0.006, i % 2 ? 0.262 : 0.285, wood(i % 2 ? '#e9dcbc' : '#b8322a'));
      s.box(0.4, -0.09, 0.2, 0.56, 0.09, 0.213, deck('#b48a55')); mast(s, 0.04, 0.06, 0.96, '#6b4628', 0.015); s.cyl(0.04, 0, 0.034, 0.83, 0.88, wood('#8a5a30')); const o = { zt: 0.8, zf: 0.34, w: 0.31, d: 0.13, nu: 9, nv: 6, mat: (i) => cloth(i % 2 ? '#f0e8d4' : '#b8322a'), fc: '#f0e8d4', fc2: '#b8322a', sy: 0.16, sz: 0.2, furl: 0.62 }; square(s, 0.04, o, st !== DOCK);
      for (const y of [0.17, -0.17]) for (const x of [-0.04, -0.12]) line(s, [0.04, 0, 0.84], [x, y, 0.17]); line(s, [0.04, 0, 0.9], [0.67, 0, 0.26]); pennant(s, 0.04, 0.98, 0.2, '#d9a83a'); lantern(s, -0.64, 0, 0.27, 1.1); s.cyl(-0.64, 0, 0.005, 0.22, 0.27, iron());
      netHeap(s, 0.26, -0.03, 0.09, 1.1); catchBasket(s, -0.15, 0.08, 0.08, 1.1); catchBasket(s, -0.2, -0.07, 0.08, 1); tiller(s, -0.66, 0.2); crew(s, 'none', st, { hx: -0.5, hz: 0.225, fx: 0.28, fz: 0.08, y: h.y(0.4), zr: 0.18 }); return { glow: [-0.64, 0, 0.29] };
    },
  ],
  greek: [
    (s, st) => {
      const h = shell(s, { L: 0.46, Lw: 0.38, B: 0.125, z: sheer(0.085, 0.07, 0.055), b: oval(2.6), w: (t) => oval(2.2)(t) * 0.7, cols: [plain('#2e62ad'), plain('#f3efe4'), plain('#f3efe4'), plain('#a83c2a')], rail: wood('#d8b070'), seats: [-0.5, 0, 0.45] });
      stem(s, [[0.39, 0.0], [0.45, 0.13], [0.455, 0.2]], 0.013, 0.012, plain('#2e62ad')); s.ell(0.455, 0, 0.215, 0.016, 0.016, 0.018, plain('#f3efe4')); stem(s, [[-0.39, 0.0], [-0.45, 0.12], [-0.46, 0.17]], 0.013, 0.01, plain('#2e62ad')); eye(s, 0.33, 0.071, 0.085, 0.9);
      netHeap(s, 0.23, 0, 0.035, 0.85); s.ell(-0.12, -0.05, 0.06, 0.022, 0.022, 0.034, plain('#b8643a')); s.cyl(-0.12, -0.05, 0.009, 0.08, 0.11, plain('#b8643a'));
      if (st === DOCK) for (const y of [0.035, -0.045]) s.cap([-0.28, y, 0.09], [0.3, y, 0.095], 0.006, wood('#d0a468')); crew(s, 'greek', st, { hx: -0.28, hs: 0.105, hz: 0, fx: 0.06, fs: 0.1, fz: st === SAIL ? 0 : 0.03, row: true, y: h.y(0.1), zr: 0.09 }); return {};
    },
    (s, st) => { // rondschip: ronde buik, een zwanenhals achteraan, wit zeil met blauwe banen
      const h = shell(s, { L: 0.58, Lw: 0.45, B: 0.175, z: sheer(0.13, 0.07, 0.13), b: oval(2.4), w: (t) => oval(1.9)(t) * 0.66, cols: [fr('wave', 0.09, 0.15, 7, '#f1e8d2', '#2e5fa8'), wood('#b07a42'), wood('#9c6a38'), wood('#7a4e28')], rail: wood('#e0bd84'), fz: 0.05, bulge: 0.2 });
      stem(s, [[0.46, 0], [0.56, 0.14], [0.6, 0.25]], 0.015, 0.011, wood('#7a4e28')); stem(s, [[-0.46, 0], [-0.57, 0.16], [-0.62, 0.32], [-0.58, 0.43], [-0.5, 0.43], [-0.47, 0.38]], 0.017, 0.009, wood('#c9914e')); s.rcone([-0.47, 0, 0.385], [-0.43, 0, 0.36], 0.013, 0.005, plain('#d9963a')); eye(s, 0.44, 0.09, 0.14);
      mast(s, 0.05, 0.05, 0.86, '#7a5230', 0.013); const o = { zt: 0.76, zf: 0.3, w: 0.29, d: 0.12, nu: 8, nv: 6, mat: (i, j) => cloth(j === 0 || j === 5 || i === 0 || i === 7 ? '#3a6cb4' : '#f4efe2'), fc: '#f4efe2', fc2: '#3a6cb4', sy: 0.15, sz: 0.16, furl: 0.58 }; square(s, 0.05, o, st !== DOCK); if (st !== DOCK) emblem(s, o, 0.45, 0.07, plain('#2e5fa8'));
      if (st !== DOCK) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const c = o.F(0.5, 0.45); s.cap([c[0] - 0.002, c[1] + Math.cos(a) * 0.075, c[2] + Math.sin(a) * 0.075], [c[0] - 0.012, c[1] + Math.cos(a) * 0.115, c[2] + Math.sin(a) * 0.115], 0.008, plain('#2e5fa8')); }
      line(s, [0.05, 0, 0.84], [0.59, 0, 0.24]); line(s, [0.05, 0, 0.84], [-0.56, 0, 0.17]); steer(s, -0.46, 0.13, 0.17); steer(s, -0.46, -0.13, 0.17);
      for (let i = 0; i < 4; i++) { s.ell(-0.16 + (i % 2) * 0.06, -0.05 + Math.floor(i / 2) * 0.09, 0.09, 0.022, 0.022, 0.038, plain('#b8643a')); s.cyl(-0.16 + (i % 2) * 0.06, -0.05 + Math.floor(i / 2) * 0.09, 0.008, 0.11, 0.145, plain('#a85630')); } netHeap(s, 0.28, 0, 0.06, 1); crew(s, 'greek', st, { hx: -0.36, hz: 0.06, fx: 0.2, fz: 0.05, y: h.y(0.3), zr: 0.135 }); return {};
    },
    (s, st) => { // lang schip: ramsteven, ogen, rode en blauwe banden, een waaier achteraan
      const h = shell(s, { L: 0.68, Lw: 0.62, B: 0.155, z: sheer(0.13, 0.05, 0.1), b: oval(3), w: (t) => oval(2.6)(t) * 0.72, cols: [fr('key', 0.095, 0.145, 7, '#f4eedd', '#2e5fa8'), plain('#a8332a'), plain('#2b4f8f'), wood('#6a4322')], rail: gold(), fz: 0.055, n: 10 });
      s.rcone([0.6, 0, 0.03], [0.8, 0, 0.022], 0.03, 0.012, iron('#c08a3a')); s.rcone([0.62, 0, 0.05], [0.76, 0, 0.05], 0.018, 0.008, iron('#c08a3a')); stem(s, [[0.62, 0.03], [0.68, 0.17], [0.65, 0.28], [0.68, 0.34]], 0.017, 0.01, plain('#a8332a')); s.ell(0.685, 0, 0.352, 0.018, 0.018, 0.018, gold()); eye(s, 0.52, 0.083, 0.115, 1.15);
      stem(s, [[-0.62, 0.02], [-0.7, 0.2], [-0.68, 0.34], [-0.58, 0.41]], 0.018, 0.012, plain('#a8332a')); for (let i = 0; i < 4; i++) s.rcone([-0.65 + i * 0.022, 0, 0.36 + i * 0.012], [-0.53 + i * 0.035, 0, 0.47 - i * 0.02], 0.009, 0.004, gold());
      mast(s, 0.08, 0.05, 0.94, '#7a5230', 0.014); s.ell(0.08, 0, 0.95, 0.016, 0.016, 0.018, gold()); const o = { zt: 0.82, zf: 0.34, w: 0.32, d: 0.13, nu: 9, nv: 6, mat: (i, j) => cloth(j === 5 || j === 0 ? '#a8332a' : i % 2 ? '#f4efe2' : '#ece2c8'), fc: '#f4efe2', fc2: '#a8332a', sy: 0.14, sz: 0.16, furl: 0.62 }; square(s, 0.08, o, st !== DOCK);
      if (st !== DOCK) { emblem(s, o, 0.45, 0.075, gold()); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const c = o.F(0.5, 0.45); s.cap([c[0] - 0.004, c[1] + Math.cos(a) * 0.08, c[2] + Math.sin(a) * 0.08], [c[0] - 0.016, c[1] + Math.cos(a) * (i % 2 ? 0.115 : 0.14), c[2] + Math.sin(a) * (i % 2 ? 0.115 : 0.14)], 0.0075, gold()); } }
      line(s, [0.08, 0, 0.9], [0.67, 0, 0.3]); line(s, [0.08, 0, 0.9], [-0.62, 0, 0.24]); for (const x of [-0.56, -0.36]) for (const y of [0.09, -0.09]) s.cyl(x, y, 0.007, 0.08, 0.36, wood()); s.poly([[0, 0, -1, -0.355], [0, 0.5, 1, 0.4], [0, -0.5, 1, 0.4], [-1, 0, 0, 0.58], [1, 0, 0, -0.34], [0, 1, 0, 0.11], [0, -1, 0, 0.11]], [-0.58, -0.11, 0.345, -0.34, 0.11, 0.41], cloth('#2b4f8f', '#f4efe2', 0.04));
      steer(s, -0.56, 0.12, 0.18); steer(s, -0.56, -0.12, 0.18); netHeap(s, 0.38, 0, 0.06, 1); catchBasket(s, -0.14, 0.04, 0.055, 1.1); crew(s, 'greek', st, { hx: -0.44, hz: 0.055, fx: 0.28, fz: 0.055, y: h.y(0.42), zr: 0.135 }); return {};
    },
  ],
  egypt: [
    (s, st) => { // papyrus: bundels die aan beide uiteinden omkrullen
      const X = [-0.5, -0.42, -0.26, 0, 0.26, 0.42, 0.52]; const Z = [0.27, 0.13, 0.045, 0.02, 0.045, 0.13, 0.25]; const g = '#b7a94e';
      for (const [y, r, dz] of [[0, 0.05, 0], [0.045, 0.042, 0.012], [-0.045, 0.042, 0.012], [0.082, 0.032, 0.035], [-0.082, 0.032, 0.035]]) for (let i = 0; i < 6; i++) { const q = (k) => 1 - Math.abs(X[k]) * 1.45; const e = (k) => Math.max(0.35, q(k) + 0.3); s.rcone([X[i], y * Math.min(1, e(i)), Z[i] + dz], [X[i + 1], y * Math.min(1, e(i + 1)), Z[i + 1] + dz], r * Math.min(1, e(i)), r * Math.min(1, e(i + 1)), reed(y ? '#c9b65a' : g)); }
      for (const [x, z] of [[-0.42, 0.13], [-0.24, 0.045], [0, 0.025], [0.24, 0.045], [0.42, 0.13]]) for (const y of [0.09, -0.09]) { const k = Math.max(0.45, 1.3 - Math.abs(x) * 1.7); s.cap([x, y * k, z + 0.055], [x, y * k * 0.2, z + 0.075], 0.006, plain('#7a5a34')); s.cap([x, y * k, z + 0.055], [x, y * k * 1.2, z - 0.01], 0.006, plain('#7a5a34')); }
      for (const [x, z, d] of [[0.53, 0.26, 1], [-0.51, 0.28, -1]]) { s.frustum(x, 0, 0.018, 0.042, z, z + 0.05, plain('#7f9a52'), null, true); for (const y of [-0.02, 0, 0.02]) s.rcone([x, y, z + 0.045], [x + d * 0.012, y * 1.6, z + 0.085], 0.012, 0.003, plain('#4f8fb0')); }
      netHeap(s, 0.22, 0, 0.08, 0.8); if (st === DOCK) s.cap([-0.3, 0.03, 0.1], [0.32, 0.05, 0.11], 0.006, wood('#d0a468')); crew(s, 'egypt', st, { hx: -0.24, hz: 0.07, fx: 0.08, fz: 0.055, y: 0.1, zr: 0.09, fL: {} });
      if (st === SAIL) s.cap([-0.2, 0.1, 0.42], [-0.32, 0.17, -0.02], 0.006, wood('#d0a468')); return {};
    },
    (s, st) => { // Nijlboot: lepelvormige romp, smal hoog zeil
      const h = shell(s, { L: 0.62, Lw: 0.36, B: 0.14, z: sheer(0.1, 0.14, 0.19, 2.4), b: oval(2.2), w: (t) => oval(1.8)(t) * 0.7, cols: [fr('chevron', 0.07, 0.115, 9, '#e8d6a0', '#2f6fb5', '#b8402c'), wood('#b98a50'), wood('#a57840'), wood('#8a6232')], rail: wood('#e0c084'), fz: 0.045 });
      stem(s, [[0.58, 0.2], [0.66, 0.32]], 0.013, 0.012, wood('#a57840')); s.frustum(0.665, 0, 0.012, 0.03, 0.32, 0.36, plain('#8fb07a'), null, true); stem(s, [[-0.58, 0.24], [-0.68, 0.4]], 0.013, 0.012, wood('#a57840')); s.frustum(-0.685, 0, 0.012, 0.03, 0.4, 0.44, plain('#8fb07a'), null, true);
      for (const y of [0.05, -0.05]) s.rcone([0.05, y, 0.05], [0.05, 0, 0.92], 0.011, 0.008, wood('#8a6238')); for (const z of [0.25, 0.45, 0.65]) s.cap([0.05, -0.05 * (1 - z), z], [0.05, 0.05 * (1 - z), z], 0.005, wood('#8a6238'));
      const o = { zt: 0.88, zf: 0.26, w: 0.2, wf: 0.24, d: 0.09, nu: 6, nv: 8, mat: (i, j) => cloth(j % 2 ? '#f1e8d2' : '#e8dcc0'), boom: true, fc: '#f1e8d2', sy: 0.12, sz: 0.12, furl: 0.62 }; square(s, 0.06, o, st !== DOCK); if (st !== DOCK) emblem(s, o, 0.4, 0.062, plain('#c2542e'));
      line(s, [0.05, 0, 0.9], [0.62, 0, 0.27]); line(s, [0.05, 0, 0.9], [-0.62, 0, 0.32]); steer(s, -0.44, 0.1, 0.18, '#b98a50', plain('#2f6fb5'));
      netHeap(s, 0.27, 0, 0.06, 0.9); for (const [x, y] of [[-0.12, 0.05], [-0.17, -0.02], [-0.1, -0.04]]) s.ell(x, y, 0.075, 0.026, 0.026, 0.035, plain('#a8583a')); crew(s, 'egypt', st, { hx: -0.34, hz: 0.06, fx: 0.2, fz: 0.045, y: h.y(0.32), zr: 0.115 }); return {};
    },
    (s, st) => { // ceders schip: breed zeil tussen twee ra's, beschilderde kajuit, gouden lotussen
      const h = shell(s, { L: 0.7, Lw: 0.44, B: 0.165, z: sheer(0.12, 0.13, 0.19, 2.6), b: oval(2.4), w: (t) => oval(1.9)(t) * 0.7, cols: [plain('#e2b23c'), fr('lotus', 0.045, 0.115, 8, '#2f6fb5', '#f2ead0', '#b8402c'), wood('#a5643a'), wood('#86502c')], rail: gold(), fz: 0.055, n: 10 });
      for (const [a, m1] of [[1, 0], [-1, 0.06]]) { stem(s, [[a * 0.66, 0.22 + m1], [a * 0.74, 0.34 + m1], [a * 0.735, 0.4 + m1]], 0.016, 0.014, plain('#2f6fb5')); s.frustum(a * 0.735, 0, 0.014, 0.045, 0.4 + m1, 0.45 + m1, gold(), null, true); for (const y of [-0.022, 0, 0.022]) s.rcone([a * 0.735, y, 0.44 + m1], [a * 0.735, y * 1.7, 0.485 + m1], 0.013, 0.003, plain('#4f8fb0')); }
      eye(s, 0.5, 0.09, 0.14, 1.2); s.box(-0.36, -0.1, 0.055, -0.1, 0.1, 0.24, fr('lotus', 0.06, 0.24, 6, '#efe6cf', '#2f6fb5', '#b8402c')); for (const [x, y] of [[-0.36, 0.1], [-0.36, -0.1], [-0.1, 0.1], [-0.1, -0.1]]) s.cyl(x, y, 0.009, 0.05, 0.25, gold()); s.box(-0.38, -0.12, 0.24, -0.08, 0.12, 0.256, plain('#efe6cf')); s.box(-0.375, -0.115, 0.256, -0.085, 0.115, 0.266, gold());
      mast(s, 0.07, 0.05, 0.92, '#8a4a2c', 0.014); s.ell(0.07, 0, 0.93, 0.018, 0.018, 0.02, gold()); const o = { zt: 0.82, zf: 0.38, w: 0.4, wf: 0.42, d: 0.12, nu: 10, nv: 5, mat: (i, j) => cloth(j === 4 ? '#2f6fb5' : j === 0 ? '#b8402c' : i % 2 ? '#f5eedb' : '#ecdfbf'), boom: true, fc: '#f5eedb', fc2: '#b8402c', sy: 0.14, sz: 0.15, furl: 0.66 }; square(s, 0.07, o, st !== DOCK);
      if (st !== DOCK) { emblem(s, o, 0.42, 0.062, plain('#c2462a')); const c = o.F(0.5, 0.42); for (const sg of [-1, 1]) for (let i = 0; i < 4; i++) { const e = o.F(0.5 + sg * (0.19 + i * 0.035), 0.3 + i * 0.05); s.cap([c[0], sg * 0.055, c[2] + 0.02 - i * 0.02], [e[0] + 0.004, e[1], e[2]], 0.0085, i % 2 ? plain('#2f6fb5') : gold()); } }
      line(s, [0.07, 0, 0.9], [0.68, 0, 0.3]); line(s, [0.07, 0, 0.9], [-0.68, 0, 0.36]); for (const y of [0.12, -0.12]) steer(s, -0.52, y, 0.24, '#a5643a', gold()); netHeap(s, 0.38, 0, 0.07, 1); catchBasket(s, 0.18, -0.06, 0.055, 1.1, reed()); crew(s, 'egypt', st, { hx: -0.45, hz: 0.09, fx: 0.27, fz: 0.055, y: h.y(0.4), zr: 0.13 }); return {};
    },
  ],
  babylon: [
    (s, st) => { // quffa: een ronde mand, met asfalt dichtgemaakt
      const R = 0.2; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; const b = ((i + 1) / 16) * TAU; const p = (q, r, z) => [Math.cos(q) * r, Math.sin(q) * r, z]; for (const [r0, z0, r1, z1, m] of [[R * 0.8, -0.015, R * 1.02, 0.055, plain('#3a2f28')], [R * 1.02, 0.055, R, 0.13, wicker('#8f6f42')]]) hull(s, [p(a, r0, z0), p(b, r0, z0), p(a, r1, z1), p(b, r1, z1), p(a, r0 - 0.018, z0), p(b, r0 - 0.018, z0), p(a, r1 - 0.018, z1), p(b, r1 - 0.018, z1)], m); s.cap(p(a, R - 0.008, 0.132), p(b, R - 0.008, 0.132), 0.013, i % 2 ? reed('#d2b768') : plain('#8a6a3a')); if (i % 2) s.cap(p(a, R * 0.86, 0.0), p(a, R * 1.015, 0.12), 0.006, plain('#c9b06a')); }
      s.cyl(0, 0, R * 0.9, -0.01, 0.03, wicker('#6f5836')); netHeap(s, 0.09, -0.07, 0.03, 0.8); catchBasket(s, 0.09, 0.08, 0.03, 0.9); if (st === DOCK) s.cap([-0.14, -0.1, 0.05], [0.16, 0.12, 0.18], 0.006, wood('#c49a62'));
      crew(s, 'babylon', st, { hx: -0.09, hy: -0.05, hz: 0.03, fx: 0.06, fz: 0.03, y: 0.16, zr: 0.13 }); return {};
    },
    (s, st) => { // geteerde moeraskano met een hoge krul vooraan en een zeil van gevlochten matten
      const tar = plain('#2f2823'); const h = shell(s, { L: 0.58, Lw: 0.48, B: 0.12, z: sheer(0.085, 0.14, 0.07, 3), b: oval(2.6), w: (t) => oval(2.2)(t) * 0.74, cols: [plain('#2f62b4'), tar, tar], rail: reed('#cdb468'), rr: 0.013, floor: wicker('#8f7446'), fz: 0.035 });
      stem(s, [[0.53, 0.14], [0.6, 0.26], [0.61, 0.36], [0.56, 0.42], [0.52, 0.4]], 0.016, 0.008, tar); s.ell(0.525, 0, 0.4, 0.014, 0.014, 0.014, plain('#e8c25a')); stem(s, [[-0.54, 0.1], [-0.6, 0.2], [-0.59, 0.27]], 0.015, 0.009, tar); for (const x of [0.4, 0.2, -0.3]) for (const sg of [1, -1]) s.ell(x, sg * h.y(x / 0.58) * 0.99, 0.09 + (x > 0.3 ? 0.04 : 0), 0.013, 0.006, 0.013, plain('#e8c25a'));
      mast(s, 0.04, 0.03, 0.78, '#8a6238', 0.011); const o = { zt: 0.7, zf: 0.25, w: 0.23, d: 0.09, nu: 6, nv: 6, mat: (i, j) => wicker(j % 2 ? '#d2b56a' : '#bf9f58'), fc: '#cdb468', sy: 0.1, sz: 0.1, furl: 0.5 }; square(s, 0.04, o, st !== DOCK); line(s, [0.04, 0, 0.76], [0.58, 0, 0.26]); pennant(s, 0.04, 0.8, 0.14, '#2c5fae');
      netHeap(s, 0.27, 0, 0.05, 0.9); for (const x of [-0.1, -0.16]) s.ell(x, 0.03, 0.065, 0.024, 0.024, 0.033, plain('#a85a32')); crew(s, 'babylon', st, { hx: -0.34, hz: 0.04, fx: 0.18, fz: 0.035, y: h.y(0.3), zr: 0.095 }); if (st === SAIL) s.cap([-0.32, 0.09, 0.42], [-0.42, 0.15, -0.02], 0.006, wood('#c49a62')); return {};
    },
    (s, st) => { // magur: rietschip als een maansikkel, met een gewelfde hut en een blauw zeil met de ster van Isjtar
      const h = shell(s, { L: 0.66, Lw: 0.36, B: 0.16, z: sheer(0.11, 0.22, 0.22, 2.3), b: oval(2.2), w: (t) => oval(1.8)(t) * 0.72, cols: [reed('#d8be72'), plain('#2f62b4'), reed('#c2a558'), plain('#33291f')], rail: reed('#e2ca82'), rr: 0.016, floor: wicker('#a58a52'), fz: 0.05, n: 10 });
      for (const a of [1, -1]) { stem(s, [[a * 0.62, 0.27], [a * 0.7, 0.42], [a * 0.69, 0.52], [a * 0.63, 0.55]], 0.022, 0.012, reed('#d8be72')); s.ell(a * 0.625, 0, 0.55, 0.018, 0.018, 0.018, gold()); for (const [x, z] of [[0.64, 0.31], [0.69, 0.4]]) s.cyl(a * x, 0, 0.025, z, z + 0.014, plain('#2c5fae')); }
      for (const [x, y] of [[0.36, 0.1], [0.36, -0.1], [0, 0.155], [0, -0.155], [-0.36, 0.1], [-0.36, -0.1]]) s.ell(x, y * 1.12, 0.1 + Math.abs(x) * 0.13, 0.018, 0.008, 0.018, gold());
      s.hcyl('x', 0, 0.13, 0.1, -0.38, -0.12, reed('#d2b768')); for (const x of [-0.385, -0.25, -0.125]) s.hcyl('x', 0, 0.13, 0.106, x - 0.008, x + 0.008, plain('#8a6a3a')); s.box(-0.13, -0.035, 0.05, -0.113, 0.035, 0.17, plain('#2a2018'));
      mast(s, 0.08, 0.05, 0.92, '#8a6238', 0.013); const o = { zt: 0.82, zf: 0.35, w: 0.3, d: 0.12, nu: 8, nv: 6, mat: (i, j) => cloth(j === 5 || j === 0 ? '#e0b23a' : i % 2 ? '#2f62b4' : '#2a58a4'), fc: '#2f62b4', fc2: '#e0b23a', sy: 0.14, sz: 0.14, furl: 0.62 }; square(s, 0.08, o, st !== DOCK);
      if (st !== DOCK) { emblem(s, o, 0.46, 0.036, gold()); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const c = o.F(0.5, 0.46); s.rcone([c[0], c[1] + Math.cos(a) * 0.03, c[2] + Math.sin(a) * 0.03], [c[0] - 0.012, c[1] + Math.cos(a) * 0.115, c[2] + Math.sin(a) * 0.115], 0.015, 0.003, gold()); } }
      line(s, [0.08, 0, 0.9], [0.68, 0, 0.4]); line(s, [0.08, 0, 0.9], [-0.68, 0, 0.4]); for (const y of [0.12, -0.12]) steer(s, -0.46, y, 0.24, '#a07a4a', gold()); netHeap(s, 0.36, 0, 0.07, 1); catchBasket(s, 0.17, -0.06, 0.05, 1.1, reed()); crew(s, 'babylon', st, { hx: -0.46, hz: 0.1, fx: 0.26, fz: 0.05, y: h.y(0.38), zr: 0.125 }); return {};
    },
  ],
  yamato: [
    (s, st) => { // tenma-bune: platte planken boot met een brede spiegel en een wrikriem
      const h = shell(s, { L: 0.47, Lw: 0.39, B: 0.125, z: sheer(0.085, 0.07, 0.035), b: flat(0.34, 0.8), w: (t) => flat(0.3, 0.7)(t) * 0.72, cols: planks(['#b48b58', '#a27a48', '#8a6538']), rail: wood('#d8b47c'), transom: wood('#9a7444'), prowT: wood('#9a7444'), bulge: 0.02, seats: [-0.6, 0.1, 0.55], n: 8 });
      s.box(-0.5, -0.13, 0.115, -0.46, 0.13, 0.13, wood('#3a2c22')); s.box(0.42, -0.06, 0.135, 0.52, 0.06, 0.15, wood('#3a2c22')); netHeap(s, 0.2, 0, 0.035, 0.85); s.cyl(-0.02, 0.03, 0.036, 0.03, 0.1, wood('#c9a26a')); s.cyl(-0.02, 0.03, 0.038, 0.05, 0.058, plain('#6b4a2c')); s.cyl(-0.02, 0.03, 0.038, 0.084, 0.092, plain('#6b4a2c'));
      const ro = st === DOCK ? [[-0.36, 0.05, 0.13], [0.25, 0.06, 0.13]] : [[-0.2, 0.03, 0.31], [-0.72, -0.05, -0.02]]; s.cap(ro[0], ro[1], 0.008, wood('#d0a468')); crew(s, 'yamato', st, { hx: -0.28, hy: -0.03, hz: 0.03, turn: false, hL: { }, fx: 0.08, fz: 0.03, y: h.y(0.15), zr: 0.09 }); return {};
    },
    (s, st) => { // ukai: vissen met aalscholvers bij het licht van een vuurkorf
      const h = shell(s, { L: 0.62, Lw: 0.5, B: 0.115, z: sheer(0.085, 0.09, 0.06), b: flat(0.3, 0.55), w: (t) => flat(0.24, 0.45)(t) * 0.74, cols: planks(['#8a6440', '#74512f', '#5e4026']), rail: wood('#b98f5a'), transom: wood('#6a4a2c'), prowT: wood('#6a4a2c'), bulge: 0.02, seats: [-0.55, -0.1, 0.62], n: 9 });
      // vuurkorf aan een gebogen stok voorbij de boeg
      s.cap([0.42, 0, 0.13], [0.62, 0, 0.38], 0.009, wood('#4a3626')); s.cap([0.62, 0, 0.38], [0.76, 0, 0.4], 0.008, wood('#4a3626')); line(s, [0.76, 0, 0.4], [0.76, 0, 0.33], 0.004, '#3a3c40'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; s.cap([0.76 + Math.cos(a) * 0.026, Math.sin(a) * 0.026, 0.2], [0.76 + Math.cos(a) * 0.048, Math.sin(a) * 0.048, 0.285], 0.005, iron()); s.cap([0.76 + Math.cos(a) * 0.048, Math.sin(a) * 0.048, 0.285], [0.76, 0, 0.335], 0.0035, iron()); } s.cyl(0.76, 0, 0.034, 0.2, 0.225, iron()); s.cyl(0.76, 0, 0.049, 0.28, 0.29, iron());
      if (st !== DOCK) { s.rcone([0.76, 0, 0.23], [0.765, 0, 0.36], 0.04, 0.005, plain('#ff8a22', true)); s.rcone([0.75, 0.016, 0.24], [0.745, 0.02, 0.32], 0.024, 0.004, plain('#ffd25a', true)); } else for (const y of [-0.012, 0.012]) s.cap([0.735, y, 0.24], [0.785, -y, 0.25], 0.01, wood('#5a3a20'));
      // aalscholvers op het boord
      const bird = (x, y, z, f) => { const c = plain('#1d2126'); s.oell([x, y, z + 0.034], [[0.45, 0, 0.9], [0, 1, 0], [-0.9, 0, 0.45]], [0.032, 0.015, 0.017], c); s.rcone([x + 0.012, y, z + 0.058], [x + 0.02, y, z + 0.09], 0.0075, 0.007, c); s.ell(x + 0.024, y, z + 0.095, 0.011, 0.008, 0.008, c); s.rcone([x + 0.03, y, z + 0.095], [x + 0.052, y, z + 0.093], 0.004, 0.002, plain('#e0a83a')); s.rcone([x - 0.018, y, z + 0.018], [x - 0.036, y, z - 0.004], 0.008, 0.004, c); if (f) for (const sg of [1, -1]) s.oell([x - 0.006, y + sg * 0.034, z + 0.048], [[0.3, 0.1 * sg, 0.95], [0, 1, 0.2 * sg], [1, 0, -0.3]], [0.02, 0.026, 0.005], plain('#2a3038')); };
      bird(0.38, 0.075, 0.118, false); bird(0.3, -0.085, 0.105, st === FISH_B); bird(0.2, 0.098, 0.096, st === FISH_A); if (st !== DOCK) bird(0.46, -0.06, 0.13, false);
      catchBasket(s, 0.02, -0.03, 0.03, 1.15); catchBasket(s, -0.08, 0.04, 0.03, 0.95); s.cyl(0.62 * -0.72, 0.05, 0.004, 0.1, 0.24, iron()); lantern(s, 0.62 * -0.72, 0.05, 0.24, 0.9, '#ffe2a0');
      crew(s, 'yamato', st, { hx: -0.34, hz: 0.03, turn: false, fx: 0.14, fz: 0.03, y: h.y(0.25), zr: 0.09 }); if (st !== DOCK) for (const [a, b] of [[0.38, 0.075], [0.3, -0.085]]) line(s, [0.18, 0.02, 0.24], [a, b, 0.18], 0.0025, '#e6d8b0'); return st === DOCK ? {} : { glow: [0.76, 0, 0.27], fire: true };
    },
    (s, st) => { // bezaisen: bol wit zeil, traliewerk langs het boord, een hoge achtersteven
      const h = shell(s, { L: 0.64, Lw: 0.52, B: 0.18, z: sheer(0.15, 0.09, 0.1), b: flat(0.3, 0.84), w: (t) => flat(0.2, 0.6)(t) * 0.66, cols: [{ k: 'bars', c: rgb('#c9a874') }, wood('#a87c4a'), wood('#93683a'), wood('#6e4c2a')], rail: wood('#2a221c'), rr: 0.011, transom: wood('#8a6238'), prowT: wood('#8a6238'), bulge: 0.08, fz: 0.07, n: 9 });
      stem(s, [[0.53, 0], [0.64, 0.16], [0.74, 0.34]], 0.02, 0.016, wood('#6e4c2a')); s.rcone([0.72, 0, 0.3], [0.745, 0, 0.35], 0.022, 0.02, plain('#1f1a17')); for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; s.cap([0.725, Math.sin(a) * 0.015, 0.29], [0.72, Math.sin(a) * 0.03, 0.2], 0.005, plain('#1f1a17')); }
      s.box(-0.62, -0.13, 0.07, -0.3, 0.13, 0.25, { k: 'clap', c: rgb('#8a6238') }); for (const y of [0.13, -0.142]) for (let i = 0; i < 3; i++) s.box(-0.59 + i * 0.1, y, 0.13, -0.52 + i * 0.1, y + 0.012, 0.215, { k: 'bars', c: rgb('#3a2a1e') }); s.gable(-0.63, -0.14, -0.29, 0.14, 0.25, 0.07, 'x', { k: 'kawara', c: rgb('#4a5058') }, 0.03);
      mast(s, 0.06, 0.06, 1.0, '#b48b58', 0.017); const o = { zt: 0.88, zf: 0.3, w: 0.32, wf: 0.32, d: 0.15, nu: 9, nv: 6, mat: (i) => cloth(i === 4 ? '#e9e2d0' : i % 2 ? '#f6f2e8' : '#eee8d8'), fc: '#f3eee2', sy: 0.16, sz: 0.18, furl: 0.64, arc: 0.05 }; square(s, 0.06, o, st !== DOCK);
      if (st !== DOCK) { emblem(s, o, 0.36, 0.082, plain('#b3261e')); for (const q of [1, 3, 5, 7]) for (let j = 0; j < 6; j++) { const a = o.F(q / 9 + 0.055, j / 6); const b = o.F(q / 9 + 0.055, (j + 1) / 6); s.cap([a[0] + 0.004, a[1], a[2]], [b[0] + 0.004, b[1], b[2]], 0.003, plain('#8f8672')); } }
      line(s, [0.06, 0, 0.97], [0.72, 0, 0.33]); line(s, [0.06, 0, 0.97], [-0.62, 0.1, 0.25]); line(s, [0.06, 0, 0.97], [-0.62, -0.1, 0.25]); s.cap([-0.62, 0.0, 0.18], [-0.76, 0, 0.0], 0.012, wood('#6e4c2a')); s.box(-0.8, -0.008, -0.03, -0.7, 0.008, 0.12, wood('#7a5530'));
      for (const y of [0.12, -0.12]) { s.cyl(-0.64, y, 0.005, 0.25, 0.4, plain('#2a221c')); s.ell(-0.64, y, 0.37, 0.022, 0.022, 0.03, plain('#ffd98f', true)); } for (let i = 0; i < 3; i++) s.hcyl('y', -0.17 + (i % 2) * 0.09, 0.1 + (i > 1 ? 0.06 : 0), 0.035, -0.08, 0.02, reed('#cbb46a')); netHeap(s, 0.36, 0, 0.08, 1); catchBasket(s, 0.2, -0.08, 0.07, 1.1); crew(s, 'yamato', st, { hx: -0.22, hy: 0.08, hz: 0.07, fx: 0.28, fz: 0.07, y: h.y(0.4), zr: 0.16 }); return { glow: [-0.64, 0.12, 0.37] };
    },
  ],
  persia: [
    (s, st) => { // huri: slanke teakhouten kano met turkooizen boord
      const h = shell(s, { L: 0.5, Lw: 0.4, B: 0.105, z: sheer(0.08, 0.11, 0.06, 2.4), b: oval(2.6), w: (t) => oval(2.1)(t) * 0.7, cols: [plain('#1f9a9a'), wood('#8a5430'), wood('#744426')], rail: plain('#e8d9b0'), seats: [-0.5, 0, 0.45], seat: wood('#a8743f') });
      stem(s, [[0.41, 0.0], [0.5, 0.16], [0.56, 0.28]], 0.013, 0.008, wood('#744426')); s.ell(0.565, 0, 0.29, 0.012, 0.012, 0.014, gold()); stem(s, [[-0.42, 0.0], [-0.49, 0.13], [-0.52, 0.2]], 0.012, 0.008, wood('#744426')); s.box(-0.2, -0.05, 0.085, -0.02, 0.05, 0.092, fr('rose', 0, 1, 9, '#8a2a3a', '#e0b23a')); netHeap(s, 0.24, 0, 0.035, 0.8); catchBasket(s, -0.33, 0, 0.035, 0.8);
      if (st === DOCK) for (const y of [0.03, -0.04]) s.cap([-0.28, y, 0.095], [0.3, y, 0.1], 0.006, wood('#c49a62')); crew(s, 'persia', st, { hx: -0.24, hs: 0.105, hz: 0, fx: 0.06, fs: 0.1, fz: st === SAIL ? 0 : 0.03, row: true, y: h.y(0.1), zr: 0.085 }); return {};
    },
    (s, st) => { // dhow: schuine boeg, platte spiegel, een groot latijnzeil
      const h = shell(s, { L: 0.58, Lw: 0.42, B: 0.155, z: sheer(0.115, 0.13, 0.09), b: spoon(0.62), w: (t) => spoon(0.42)(t) * 0.68, cols: [plain('#e8dcc0'), plain('#1f9a9a'), wood('#8a5a34'), wood('#6c4426')], rail: wood('#c49a62'), transom: plain('#1f8a8f'), fz: 0.05 });
      stem(s, [[0.43, 0], [0.58, 0.18], [0.7, 0.32]], 0.016, 0.01, wood('#6c4426')); s.cyl(-0.585, 0, 0.02, 0.13, 0.17, gold()); const up = st !== DOCK; s.rcone([0.06, 0, 0.05], [0.12, 0, 0.72], 0.014, 0.01, wood('#8a5f38')); lateen(s, [0.6, 0, 0.27], [-0.42, 0, 1.04], [-0.36, 0.05, 0.24], { c: '#f3ecd9', mat: (i, j) => cloth((i + 1) % 3 ? '#f3ecd9' : '#e6dabd'), fc: '#f3ecd9', bow: 0.05 }, up);
      line(s, [0.12, 0, 0.72], [-0.5, 0.1, 0.18]); line(s, [0.12, 0, 0.72], [-0.5, -0.1, 0.18]); pennant(s, 0.12, 0.77, 0.12, '#1f9a9a', 0.028); tiller(s, -0.58, 0.2, '#6c4426'); netHeap(s, 0.32, 0, 0.065, 1); for (const [x, y] of [[-0.1, 0.06], [-0.16, -0.01], [-0.09, -0.06]]) s.ell(x, y, 0.08, 0.026, 0.026, 0.036, plain(x < -0.12 ? '#c98a4a' : '#b0643a')); crew(s, 'persia', st, { hx: -0.4, hz: 0.06, fx: 0.22, fz: 0.05, y: h.y(0.36), zr: 0.125 }); return {};
    },
    (s, st) => { // baghlah: hoge versierde achtersteven met vensters, twee latijnzeilen
      const h = shell(s, { L: 0.68, Lw: 0.5, B: 0.18, z: sheer(0.14, 0.12, 0.14, 2.6), b: spoon(0.74), w: (t) => spoon(0.42)(t) * 0.64, cols: [fr('rose', 0.11, 0.17, 9, '#1f8a8f', '#f0e2b8', '#e0b23a'), wood('#93623a'), wood('#7e5230'), wood('#5e3c22')], rail: gold(), transom: plain('#1a7a80'), fz: 0.07, n: 10 });
      stem(s, [[0.5, 0], [0.68, 0.22], [0.84, 0.38]], 0.018, 0.01, wood('#7e5230')); s.ell(0.845, 0, 0.385, 0.016, 0.016, 0.016, gold());
      // achterdek: muur met tegels en boogvensters, een baldakijn
      s.box(-0.68, -0.135, 0.07, -0.4, 0.135, 0.32, plain('#1a7a80')); s.box(-0.69, -0.142, 0.315, -0.39, 0.142, 0.335, gold()); for (const y of [-0.08, 0, 0.08]) { s.win('x', -0.692, y - 0.024, y + 0.024, 0.16, 0.27, { k: 'win', sh: 1, wc: rgb('#1a7a80'), frame: rgb('#f0e2b8') }); } for (const y of [0.135, -0.147]) for (const x of [-0.62, -0.5]) s.win('y', y, x - 0.026, x + 0.026, 0.19, 0.29, { k: 'win', sh: 1, wc: rgb('#1a7a80'), frame: rgb('#f0e2b8') }); s.box(-0.684, -0.139, 0.27, -0.396, 0.139, 0.3, fr('rose', 0.27, 0.3, 14, '#2a64a8', '#f0e2b8', '#e0b23a'));
      const up = st !== DOCK; s.rcone([0.1, 0, 0.06], [0.16, 0, 0.84], 0.016, 0.011, wood('#8a5f38')); lateen(s, [0.76, 0, 0.36], [-0.34, 0, 1.14], [-0.28, 0.06, 0.38], { mat: (i, j) => cloth((i % 3) === 1 ? '#1f9a9a' : '#f5efdf'), fc: '#f5efdf', bow: 0.05, nu: 9, nv: 7, d: 0.09, sz: 0.34 }, up); s.rcone([-0.5, 0, 0.32], [-0.48, 0, 0.72], 0.011, 0.008, wood('#8a5f38')); lateen(s, [-0.2, 0, 0.46], [-0.78, 0, 0.88], [-0.8, 0.04, 0.44], { mat: () => cloth('#f5efdf'), fc: '#f5efdf', bow: 0.03, nu: 5, nv: 4, d: 0.05, sz: 0.4 }, up);
      line(s, [0.16, 0, 0.84], [-0.4, 0.13, 0.33]); line(s, [0.16, 0, 0.84], [-0.4, -0.13, 0.33]); line(s, [0.16, 0, 0.84], [0.82, 0, 0.37]); pennant(s, 0.16, 0.89, 0.17, '#e0b23a'); lantern(s, -0.7, 0, 0.34, 1.2); netHeap(s, 0.38, 0, 0.08, 1.1); catchBasket(s, 0.0, 0.07, 0.07, 1.1); s.box(-0.3, -0.09, 0.07, -0.2, 0.01, 0.13, wood('#8a5f33')); for (let i = 0; i < 3; i++) s.ell(-0.12, -0.08 + i * 0.07, 0.1, 0.027, 0.027, 0.036, plain(['#b0643a', '#c98a4a', '#2aa3a3'][i])); crew(s, 'persia', st, { hx: -0.46, hz: 0.33, fx: 0.26, fz: 0.07, y: h.y(0.4), zr: 0.15 }); return { glow: [-0.7, 0, 0.36] };
    },
  ],
  chinese: [
    (s, st) => { // sampan met een gewelfde rieten kap en een aalscholver
      const h = shell(s, { L: 0.48, Lw: 0.36, B: 0.13, z: sheer(0.08, 0.075, 0.1, 2), b: flat(0.42, 0.62), w: (t) => flat(0.4, 0.5)(t) * 0.74, cols: planks(['#9a7044', '#865d36', '#6c4828']), rail: wood('#c49a62'), transom: wood('#7a5230'), prowT: wood('#7a5230'), bulge: 0.03, n: 8 });
      s.hcyl('x', 0, 0.09, 0.115, -0.2, 0.08, wicker('#c2a35c')); for (const x of [-0.2, -0.06, 0.08]) s.hcyl('x', 0, 0.09, 0.12, x - 0.006, x + 0.006, plain('#8a6a3a')); s.hcyl('x', 0, 0.09, 0.098, 0.078, 0.088, plain('#241a12')); s.hcyl('x', 0, 0.09, 0.098, -0.208, -0.198, plain('#241a12')); s.cap([0.12, 0.09, 0.08], [0.12, 0.09, 0.27], 0.005, plain('#8a5a34')); s.ell(0.12, 0.09, 0.25, 0.022, 0.022, 0.024, plain('#d8301c')); s.cyl(0.12, 0.09, 0.012, 0.226, 0.23, gold()); s.cyl(0.12, 0.09, 0.012, 0.272, 0.277, gold());
      netHeap(s, 0.3, -0.02, 0.04, 0.75); { const c = plain('#1d2126'); s.oell([0.42, 0.05, 0.17], [[0.45, 0, 0.9], [0, 1, 0], [-0.9, 0, 0.45]], [0.032, 0.015, 0.017], c); s.rcone([0.432, 0.05, 0.194], [0.44, 0.05, 0.226], 0.0075, 0.007, c); s.ell(0.444, 0.05, 0.231, 0.011, 0.008, 0.008, c); s.rcone([0.45, 0.05, 0.231], [0.472, 0.05, 0.229], 0.004, 0.002, plain('#e0a83a')); }
      if (st === DOCK) s.cap([-0.4, 0.04, 0.17], [0.32, 0.09, 0.1], 0.0075, wood('#d0a468')); else s.cap([-0.26, 0.03, 0.34], [-0.7, -0.06, -0.02], 0.008, wood('#d0a468')); crew(s, 'chinese', st, { hx: -0.33, hz: 0.045, turn: false, fx: 0.24, fz: 0.03, y: h.y(0.45), zr: 0.095 }); return { glow: [0.12, 0.09, 0.25] };
    },
    (s, st) => { // jonk met twee lattenzeilen
      const h = shell(s, { L: 0.58, Lw: 0.44, B: 0.16, z: sheer(0.12, 0.09, 0.14, 2), b: flat(0.46, 0.74), w: (t) => flat(0.36, 0.5)(t) * 0.68, cols: [plain('#a83a28'), wood('#8a5a34'), wood('#76492a'), wood('#5c381f')], rail: wood('#c99a5a'), transom: wood('#8a3a24'), prowT: wood('#7a4a2a'), bulge: 0.1, fz: 0.055 });
      eye(s, 0.5, 0.096, 0.14, 1.15); s.hcyl('x', 0, 0.16, 0.1, -0.52, -0.28, wicker('#b89a56')); for (const x of [-0.52, -0.4, -0.28]) s.hcyl('x', 0, 0.16, 0.105, x - 0.006, x + 0.006, plain('#7a5a34')); s.hcyl('x', 0, 0.16, 0.084, -0.282, -0.272, plain('#241a12')); const up = st !== DOCK; const m = cloth('#b4472c');
      mast(s, 0.02, 0.05, 0.94, '#6b4226', 0.014); junkSail(s, 0.02, 0.26, 0.78, 0.12, 0.34, { n: 5, m, peak: 0.12 }, up); mast(s, 0.4, 0.06, 0.62, '#6b4226', 0.011); junkSail(s, 0.4, 0.24, 0.5, 0.09, 0.17, { n: 4, m, peak: 0.08 }, up); pennant(s, 0.02, 0.98, 0.13, '#e0b23a'); s.cap([-0.6, 0, 0.27], [-0.6, 0, 0.36], 0.005, wood()); s.ell(-0.6, 0, 0.34, 0.022, 0.022, 0.024, plain('#d8301c'));
      s.box(-0.66, -0.007, -0.02, -0.57, 0.007, 0.16, wood('#5c381f')); netHeap(s, 0.26, 0.02, 0.065, 0.9); catchBasket(s, 0.13, -0.07, 0.055, 1); crew(s, 'chinese', st, { hx: -0.2, hy: -0.05, hz: 0.055, fx: 0.2, fz: 0.055, y: h.y(0.36), zr: 0.13 }); return { glow: [-0.6, 0, 0.34] };
    },
    (s, st) => { // grote jonk: drie gouden zeilen, een rood achterkasteel met een dakje, vaandels en lampions
      const h = shell(s, { L: 0.7, Lw: 0.52, B: 0.19, z: sheer(0.15, 0.1, 0.15, 2), b: flat(0.5, 0.78), w: (t) => flat(0.36, 0.5)(t) * 0.64, cols: [fr('cloud', 0.12, 0.18, 8, '#a8281c', '#e6b83e'), plain('#2f6f5f'), wood('#7a4a2a'), wood('#643b20'), wood('#4c2c18')], rail: gold(), transom: plain('#a8281c'), prowT: plain('#a8281c'), bulge: 0.1, fz: 0.075, n: 10 });
      eye(s, 0.61, 0.112, 0.17, 1.4); s.box(-0.68, -0.14, 0.075, -0.38, 0.14, 0.33, plain('#9c2418')); for (const y of [0.14, -0.152]) for (let i = 0; i < 3; i++) s.win('y', y, -0.65 + i * 0.09, -0.58 + i * 0.09, 0.2, 0.3, { k: 'win', lat: 1, frame: rgb('#e0a83a') }); s.win('x', -0.692, -0.09, 0.09, 0.2, 0.3, { k: 'win', lat: 1, frame: rgb('#e0a83a') });
      s.box(-0.7, -0.16, 0.33, -0.36, 0.16, 0.345, plain('#e0a83a')); s.hip(-0.69, -0.15, -0.37, 0.15, 0.345, 0.05, { k: 'kawara', c: rgb('#cb9024'), tw: 0.046, rh: 0.055, gl: true }, 0.03); s.hip(-0.64, -0.1, -0.42, 0.1, 0.37, 0.09, { k: 'kawara', c: rgb('#cb9024'), tw: 0.046, rh: 0.055, gl: true }, 0.01); for (const [x, y] of [[-0.72, 0.18], [-0.34, 0.18], [-0.72, -0.18], [-0.34, -0.18]]) s.rcone([x, y, 0.345], [x + (x < -0.5 ? -0.022 : 0.022), y * 1.13, 0.385], 0.012, 0.005, gold()); for (const y of [0.16, -0.16]) { s.ell(-0.34, y, 0.3, 0.02, 0.02, 0.022, plain('#d8301c')); s.ell(-0.72, y, 0.3, 0.02, 0.02, 0.022, plain('#d8301c')); }
      const up = st !== DOCK; const m = cloth('#dba632'); const m2 = cloth('#c8482c'); mast(s, 0.04, 0.06, 1.1, '#7e1f16', 0.016); junkSail(s, 0.04, 0.32, 0.92, 0.14, 0.38, { n: 6, m, lat: '#8a3a1e', peak: 0.14 }, up); mast(s, 0.44, 0.08, 0.8, '#7e1f16', 0.013); junkSail(s, 0.44, 0.3, 0.66, 0.11, 0.22, { n: 5, m: m2, lat: '#e6c878', peak: 0.1 }, up); mast(s, -0.52, 0.44, 0.84, '#7e1f16', 0.01); junkSail(s, -0.52, 0.5, 0.74, 0.07, 0.17, { n: 3, m: m2, lat: '#e6c878', peak: 0.07 }, up);
      pennant(s, 0.04, 1.15, 0.2, '#c8301c', 0.045); pennant(s, 0.44, 0.84, 0.13, '#e6b83e'); s.box(-0.78, -0.008, -0.02, -0.68, 0.008, 0.2, wood('#4c2c18')); netHeap(s, 0.28, 0.0, 0.085, 1); catchBasket(s, -0.1, 0.08, 0.075, 1.1); catchBasket(s, -0.17, -0.08, 0.075, 1); crew(s, 'chinese', st, { hx: -0.28, hy: 0.0, hz: 0.075, fx: 0.24, fz: 0.075, y: h.y(0.34), zr: 0.16 }); return { glow: [-0.34, 0.16, 0.3] };
    },
  ],
  turks: [
    (s, st) => { // kayık: smal en wit, met rood en goud
      const h = shell(s, { L: 0.52, Lw: 0.4, B: 0.1, z: sheer(0.08, 0.075, 0.075, 2.6), b: oval(2.4), w: (t) => oval(2)(t) * 0.7, cols: [plain('#a8322a'), plain('#f6f1e4'), plain('#f6f1e4'), wood('#8a5f38')], rail: gold(), rr: 0.007, seats: [-0.42, -0.05, 0.32], seat: plain('#a8322a') });
      for (const a of [1, -1]) { stem(s, [[a * 0.47, 0.12], [a * 0.56, 0.18], [a * 0.61, 0.25]], 0.013, 0.006, plain('#f6f1e4')); s.ell(a * 0.612, 0, 0.255, 0.011, 0.011, 0.012, gold()); } s.box(-0.34, -0.05, 0.07, -0.22, 0.05, 0.085, fr('tulip', 0, 1, 9, '#9c2a2c', '#e6b84a')); netHeap(s, 0.24, 0, 0.035, 0.75);
      if (st === DOCK) for (const y of [0.03, -0.035]) s.cap([-0.3, y, 0.095], [0.3, y, 0.1], 0.0055, plain('#e8d2a0')); crew(s, 'turks', st, { hx: -0.26, hs: 0.105, hz: 0, fx: 0.06, fs: 0.1, fz: st === SAIL ? 0 : 0.03, row: true, y: h.y(0.1), zr: 0.085 }); return {};
    },
    (s, st) => { // çektirme: groene en rode banden, hoge steven, een zeil met een halve maan
      const h = shell(s, { L: 0.56, Lw: 0.45, B: 0.155, z: sheer(0.115, 0.1, 0.075), b: oval(3), w: (t) => oval(2.4)(t) * 0.7, cols: [plain('#a8322a'), plain('#f1e8d2'), plain('#1f7a74'), wood('#6b4628')], rail: wood('#d8b070'), fz: 0.05, bulge: 0.16 });
      stem(s, [[0.46, 0], [0.55, 0.16], [0.57, 0.3]], 0.016, 0.013, plain('#a8322a')); s.ell(0.572, 0, 0.315, 0.02, 0.02, 0.022, gold()); stem(s, [[-0.47, 0], [-0.56, 0.14], [-0.59, 0.24]], 0.015, 0.011, plain('#a8322a')); const up = st !== DOCK; mast(s, 0.1, 0.05, 0.74, '#7a5230', 0.014);
      const F = lateen(s, [0.62, 0, 0.32], [-0.38, 0, 1.0], [-0.38, 0.05, 0.25], { mat: (i, j) => cloth(i % 4 === 3 ? '#e4d6b8' : '#f4eedf'), fc: '#f4eedf', bow: 0.05, nu: 8, nv: 7 }, up); if (F) { const c = F(0.42, 0.42); for (let i = 0; i < 9; i++) { const a = 0.75 + (i / 8) * (TAU - 1.5); const b = 0.75 + ((i + 1) / 8) * (TAU - 1.5); if (i === 8) break; const k = (q) => 0.009 + 0.011 * Math.sin(((q - 0.75) / (TAU - 1.5)) * Math.PI); for (const dy of [0.004, -0.004]) s.rcone([c[0] + Math.cos(a) * 0.07, c[1] + dy, c[2] + Math.sin(a) * 0.07], [c[0] + Math.cos(b) * 0.07, c[1] + dy, c[2] + Math.sin(b) * 0.07], k(a), k(b), plain('#b02a24')); } s.ell(c[0] + 0.055, c[1], c[2], 0.022, 0.012, 0.022, plain('#b02a24')); }
      line(s, [0.1, 0, 0.74], [-0.46, 0.09, 0.15]); line(s, [0.1, 0, 0.74], [-0.46, -0.09, 0.15]); pennant(s, 0.1, 0.79, 0.14, '#a8322a'); tiller(s, -0.55, 0.19, '#6b4628'); netHeap(s, 0.3, 0, 0.065, 1); catchBasket(s, -0.1, -0.06, 0.05, 1); s.cyl(-0.16, 0.05, 0.035, 0.05, 0.12, wood('#9a6b3c')); crew(s, 'turks', st, { hx: -0.36, hz: 0.055, fx: 0.2, fz: 0.05, y: h.y(0.34), zr: 0.125 }); return {};
    },
    (s, st) => { // staatsiesloep: lang en verguld, een koepeltje op zuiltjes, een rood zeil met een gouden halve maan
      const h = shell(s, { L: 0.72, Lw: 0.58, B: 0.14, z: sheer(0.105, 0.09, 0.12, 2.6), b: oval(2.8), w: (t) => oval(2.2)(t) * 0.7, cols: [fr('tulip', 0.075, 0.125, 9, '#f6f1e4', '#a8322a', '#2a5fa8'), plain('#f6f1e4'), plain('#a8322a'), plain('#f6f1e4')], rail: gold(), rr: 0.009, fz: 0.05, n: 10 });
      stem(s, [[0.66, 0.17], [0.76, 0.24], [0.84, 0.35]], 0.016, 0.008, gold()); s.rcone([0.835, 0, 0.35], [0.88, 0, 0.36], 0.014, 0.006, gold()); for (const y of [0.012, -0.012]) s.rcone([0.82, y, 0.33], [0.77, y * 4, 0.39], 0.01, 0.003, gold()); stem(s, [[-0.66, 0.19], [-0.76, 0.28], [-0.78, 0.38]], 0.016, 0.008, gold());
      // kiosk achteraan
      for (const [x, y] of [[-0.52, 0.075], [-0.52, -0.075], [-0.3, 0.09], [-0.3, -0.09]]) s.cyl(x, y, 0.0085, 0.06, 0.36, gold()); s.box(-0.54, -0.095, 0.05, -0.28, 0.095, 0.09, cloth('#9c2a2c')); s.box(-0.55, -0.11, 0.355, -0.27, 0.11, 0.38, fr('star', 0.355, 0.38, 14, '#a8322a', '#e6b84a')); s.ell(-0.41, 0, 0.38, 0.115, 0.095, 0.075, { k: 'glaze', pl: 0.05, ribs: 14, c: rgb('#8d969f'), cx: -0.41, cy: 0 }, 0.38); s.cyl(-0.41, 0, 0.005, 0.45, 0.5, gold()); s.ell(-0.41, 0, 0.5, 0.012, 0.012, 0.013, gold());
      const up = st !== DOCK; mast(s, 0.16, 0.05, 0.84, '#7a5230', 0.014); const F = lateen(s, [0.68, 0, 0.32], [-0.24, 0, 1.1], [-0.18, 0.05, 0.42], { mat: (i) => cloth(i === 0 ? '#e0a83a' : i % 2 ? '#b3302a' : '#a62a26'), fc: '#b3302a', bow: 0.05, nu: 8, nv: 7, sz: 0.4 }, up); if (F) { const c = F(0.42, 0.4); for (let i = 0; i < 8; i++) { const a = 0.75 + (i / 8) * (TAU - 1.5); const b = 0.75 + ((i + 1) / 8) * (TAU - 1.5); const k = (q) => 0.009 + 0.011 * Math.sin(((q - 0.75) / (TAU - 1.5)) * Math.PI); for (const dy of [0.004, -0.004]) s.rcone([c[0] + Math.cos(a) * 0.066, c[1] + dy, c[2] + Math.sin(a) * 0.066], [c[0] + Math.cos(b) * 0.066, c[1] + dy, c[2] + Math.sin(b) * 0.066], k(a), k(b), gold()); } s.ell(c[0] + 0.05, c[1], c[2], 0.02, 0.012, 0.02, gold()); }
      line(s, [0.16, 0, 0.84], [0.8, 0, 0.3]); line(s, [0.16, 0, 0.84], [-0.27, 0.1, 0.38]); line(s, [0.16, 0, 0.84], [-0.27, -0.1, 0.38]); pennant(s, 0.16, 0.89, 0.18, '#e0b23a'); lantern(s, -0.66, 0, 0.24, 1.1); netHeap(s, 0.42, 0, 0.065, 0.9); catchBasket(s, -0.12, 0.04, 0.05, 1); crew(s, 'turks', st, { hx: -0.6, hz: 0.09, turn: false, fx: 0.32, fz: 0.05, y: h.y(0.44), zr: 0.115 }); return { glow: [-0.66, 0, 0.26] };
    },
  ],
  vikings: [
    (s, st) => { // faering: overnaads, hoge ranke stevens
      const h = shell(s, { L: 0.48, Lw: 0.37, B: 0.12, z: sheer(0.08, 0.1, 0.1, 2.4), b: oval(2.4), w: (t) => oval(2)(t) * 0.68, cols: planks(['#a9773f', '#94652f', '#a06f3a', '#7e5228']), lap: 1, rail: wood('#c99a5c'), seats: [-0.45, 0, 0.45] });
      for (const a of [1, -1]) { stem(s, [[a * 0.38, 0], [a * 0.47, 0.16], [a * 0.5, 0.27], [a * 0.47, 0.31]], 0.012, 0.009, wood('#6b4526')); } netHeap(s, 0.23, 0, 0.035, 0.85); s.cyl(-0.12, -0.035, 0.032, 0.03, 0.09, wood('#8a6238')); s.cyl(-0.12, -0.035, 0.034, 0.045, 0.052, iron()); s.cyl(-0.12, -0.035, 0.034, 0.07, 0.077, iron());
      if (st === DOCK) for (const y of [0.035, -0.045]) s.cap([-0.28, y, 0.09], [0.3, y, 0.095], 0.006, wood('#d0a468')); crew(s, 'vikings', st, { hx: -0.28, hs: 0.105, hz: 0, fx: 0.06, fs: 0.1, fz: st === SAIL ? 0 : 0.03, row: true, y: h.y(0.1), zr: 0.085 }); return {};
    },
    (s, st) => { // karve met een drakenkop en een gestreept zeil
      const h = shell(s, { L: 0.58, Lw: 0.46, B: 0.155, z: sheer(0.11, 0.14, 0.14, 2.6), b: oval(2.6), w: (t) => oval(2.1)(t) * 0.68, cols: planks(['#8a5a30', '#a06d3a', '#8f602f', '#754b24']), lap: 1, rail: { k: 'carve', c: rgb('#4a3020'), c2: rgb('#c89a5c') }, rr: 0.012, fz: 0.045 });
      const m = wood('#7a3a24'); stem(s, [[0.46, 0], [0.57, 0.18], [0.61, 0.32]], 0.018, 0.018, wood('#6b4526')); dragon(s, 0.605, 0.31, 0.85, m, wood('#d9a83a')); stem(s, [[-0.46, 0], [-0.58, 0.2], [-0.62, 0.36], [-0.58, 0.44], [-0.53, 0.42]], 0.017, 0.009, wood('#6b4526')); mast(s, 0.03, 0.05, 0.86, '#6b4a2c', 0.014);
      const o = { zt: 0.77, zf: 0.3, w: 0.29, d: 0.13, nu: 8, nv: 6, mat: (i) => cloth(i % 2 ? '#efe6d0' : '#b03a2a'), fc: '#efe6d0', fc2: '#b03a2a', sy: 0.14, sz: 0.14, furl: 0.58 }; square(s, 0.03, o, st !== DOCK); line(s, [0.03, 0, 0.84], [0.6, 0, 0.3]); line(s, [0.03, 0, 0.84], [-0.58, 0, 0.26]); s.ell(0.03, 0, 0.87, 0.013, 0.013, 0.015, iron()); steer(s, -0.42, -0.14, 0.14);
      netHeap(s, 0.28, 0, 0.055, 1); s.cyl(-0.12, 0.05, 0.036, 0.045, 0.115, wood('#8a6238')); s.cyl(-0.12, 0.05, 0.038, 0.06, 0.068, iron()); s.cyl(-0.12, 0.05, 0.038, 0.092, 0.1, iron()); catchBasket(s, -0.14, -0.06, 0.045, 1); crew(s, 'vikings', st, { hx: -0.34, hz: 0.05, fx: 0.19, fz: 0.045, y: h.y(0.32), zr: 0.12 }); return {};
    },
    (s, st) => { // langschip: vergulde kop, schilden langs het boord, een groot zeil met een raaf
      const h = shell(s, { L: 0.72, Lw: 0.6, B: 0.165, z: sheer(0.12, 0.16, 0.16, 2.8), b: oval(2.8), w: (t) => oval(2.3)(t) * 0.7, cols: planks(['#6e3a22', '#9a6836', '#85562a', '#6a4320']), lap: 1, rail: { k: 'carve', c: rgb('#4a3020'), c2: rgb('#f0c04a'), g: true }, rr: 0.013, fz: 0.055, n: 11 });
      stem(s, [[0.6, 0], [0.71, 0.21], [0.75, 0.38]], 0.02, 0.02, { k: 'carve', c: rgb('#4a3020'), c2: rgb('#f0c04a'), g: true }); dragon(s, 0.745, 0.37, 1.05, gold(), plain('#a83a2a')); stem(s, [[-0.6, 0], [-0.72, 0.23], [-0.76, 0.42], [-0.71, 0.52], [-0.64, 0.49]], 0.019, 0.01, gold());
      const cs = [['#a83a2a', '#e9dcbc'], ['#e0b23a', '#3a2818'], ['#2f5a8a', '#e9dcbc'], ['#efe6d0', '#a83a2a']]; for (let i = 0; i < 8; i++) for (const sg of [1, -1]) { const x = -0.38 + i * 0.105; shieldAt(s, x, sg * (h.y(x / 0.72) + 0.004), h.z(x / 0.72) - 0.006, 0.044, cs[i % 4][0], cs[i % 4][1], i % 2 ? 0 : 13); s.ell(x, sg * (h.y(x / 0.72) + 0.02), h.z(x / 0.72) - 0.006, 0.011, 0.007, 0.011, gold()); }
      mast(s, 0.03, 0.05, 0.98, '#6b4a2c', 0.016); s.ell(0.03, 0, 0.99, 0.018, 0.018, 0.02, gold()); const o = { zt: 0.88, zf: 0.34, w: 0.35, d: 0.15, nu: 10, nv: 6, mat: (i, j) => cloth((i + j) % 2 && (j === 0 || j === 5) ? '#e0b23a' : i % 2 ? '#f1e8d4' : '#a62f24'), fc: '#f1e8d4', fc2: '#a62f24', sy: 0.15, sz: 0.15, furl: 0.64 }; square(s, 0.03, o, st !== DOCK);
      if (st !== DOCK) { const c = o.F(0.5, 0.46); const k = plain('#1e1c20'); s.ell(c[0] + 0.002, 0, c[2], 0.012, 0.03, 0.055, k); s.ell(c[0] + 0.004, 0.02, c[2] + 0.06, 0.012, 0.02, 0.018, k); s.rcone([c[0] + 0.006, 0.036, c[2] + 0.06], [c[0] + 0.004, 0.066, c[2] + 0.055], 0.008, 0.002, plain('#e0b23a')); for (const sg of [1, -1]) for (let i = 0; i < 3; i++) s.rcone([c[0] + 0.004, sg * 0.02, c[2] + 0.03 - i * 0.012], [c[0] - 0.018, sg * (0.135 - i * 0.022), c[2] + 0.05 - i * 0.045], 0.014, 0.005, k); }
      line(s, [0.03, 0, 0.95], [0.73, 0, 0.36]); line(s, [0.03, 0, 0.95], [-0.72, 0, 0.36]); for (const y of [0.15, -0.15]) line(s, [0.03, 0, 0.86], [-0.08, y, 0.12]); steer(s, -0.52, -0.15, 0.18, '#7a5230'); netHeap(s, 0.4, 0, 0.065, 1); for (const [x, y] of [[-0.14, 0.05], [-0.22, 0.02]]) { s.cyl(x, y, 0.036, 0.055, 0.125, wood('#8a6238')); s.cyl(x, y, 0.038, 0.07, 0.078, iron()); s.cyl(x, y, 0.038, 0.102, 0.11, iron()); } catchBasket(s, -0.16, -0.06, 0.055, 1.1); crew(s, 'vikings', st, { hx: -0.45, hz: 0.06, fx: 0.27, fz: 0.055, y: h.y(0.38), zr: 0.13 }); return {};
    },
  ],
};

// Eén boot als scène; v = shipV(volk, soort, toestand, richting). De boeg wijst naar +x bij richting 0, daarna telkens een achtste draai
// verder (zoals de figuren: 2 = +y). s0: in een andere scène zetten (een boot op een helling bij het havenhuis).
export function shipScene(v) {
  const dir = v % 8; const st = Math.floor(v / 8) % 4; const k = Math.floor(v / 32); const s = new Scene();
  s.anchors = buildBoat(s, SHIP_CIVS[Math.floor(k / 3) % SHIP_CIVS.length], k % 3, st);
  return yawScene(s, (dir * Math.PI) / 4);
}
export function buildBoat(s, civ, kind, state = DOCK) { return (BOATS[civ] || BOATS.none)[kind](s, state) || {}; }
