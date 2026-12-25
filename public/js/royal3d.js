// Het Koninklijke Bouwwerk (clanuitdaging) op de wereldkaart: een paleis met een koepel dat in tien fasen groeit, en de stapels met
// wat de clan al leverde. Voor propmodels.js ('royal' en 'depot'); de fase volgt uit de leveringen (questStage in rules.js).
//   0 afgebakend terrein   1 fundering          2 terras              3 lage muren         4 eerste verdieping
//   5 tweede verdieping    6 trommel van de koepel   7 houten geraamte van koepel en spitsen   8 daken dicht   9 voltooid
// Maten in tegels: het terras is ±1.55 breed, de grote zaal ±0.86, vier hoektorens op ±0.93. De kijker staat aan de kant van +x en +y.
import { rgb } from './render3d.js';
import { prism, turned } from './shapes.js';

const TAU = Math.PI * 2;
const C = { stone: '#ddd0b4', low: '#b9ab90', trim: '#f0e7d2', roof: '#35568c', beam: '#8a5f34', pale: '#bd9159', gold: '#e2ab35', red: '#a3202a', earth: [0.5, 0.4, 0.27] };
const plain = (c, shiny = false) => ({ k: 'plain', c: rgb(c), shiny });
const stone = (c, z0 = 0, row = 0.062, bw = 0.13) => ({ k: 'stone', c: rgb(c), row, bw, z0 });
const wood = (c = C.beam, bw = 0.035) => ({ k: 'wood', c: rgb(c), bw });
const slate = () => ({ k: 'slate', c: rgb(C.roof), nomoss: true });
const gold = () => ({ k: 'gold' });
const cloth = (c) => ({ k: 'cloth', c: rgb(c) });
const arch = (k = 'win', wc = C.stone) => ({ k, sh: 2, wc: rgb(wc), frame: rgb(C.trim) });

const E = 1.55; const H = 0.86; const T = 0.93; const TR = 0.205; // terras, zaal, hoektorens (plek en straal)
const Z0 = 0.17; const FULL = 1.12; // bovenkant van het terras en van de zaal
const CORNERS = [[-T, -T], [T, -T], [-T, T], [T, T]];

function rnd(seed) { let q = (seed * 2654435761 + 1013904223) >>> 0; return () => { q = (Math.imul(q ^ (q >>> 15), 2246822507) + 0x9e3779b9) >>> 0; return q / 4294967296; }; }

// ---------- bouwplaats ----------

const beamBox = (s, x, y, z, w, l, h, along, c) => (along === 'x' ? s.box(x - l / 2, y - w / 2, z, x + l / 2, y + w / 2, z + h, wood(c)) : s.box(x - w / 2, y - l / 2, z, x + w / 2, y + l / 2, z + h, wood(c)));
// een stapeltje balken of planken
function planks(s, x, y, n, along = 'x', l = 0.5, z = 0) { for (let i = 0; i < n; i++) beamBox(s, x + (along === 'y' ? ((i % 3) - 1) * 0.055 : 0), y + (along === 'x' ? ((i % 3) - 1) * 0.055 : 0), z + Math.floor(i / 3) * 0.03, 0.046, l - (i % 2) * 0.05, 0.028, along, i % 2 ? C.pale : C.beam); }
// gehouwen blokken
function blocks(s, x, y, n, z = 0, c = C.stone) { const at = [[0, 0, 0], [0.13, 0, 0], [0, 0.12, 0], [0.13, 0.12, 0], [0.06, 0.05, 1], [-0.13, 0.03, 0], [0.18, 0.09, 1], [0.08, 0.08, 2]]; for (let i = 0; i < Math.min(n, at.length); i++) { const [a, b, k] = at[i]; s.box(x + a - 0.055, y + b - 0.05, z + k * 0.075, x + a + 0.055, y + b + 0.05, z + k * 0.075 + 0.072, stone(i % 3 ? c : C.low, 0, 0.09, 0.2)); } }

// steiger langs een gevel: f = '+x' of '+y', a0..a1 langs de gevel, c = de gevel; van zb tot zt met werkvloeren om de `step`
function scaffold(s, f, c, a0, a1, zb, zt, step = 0.3, depth = 0.14) {
  const X = f[1] === 'x'; const pt = (a, d, z) => (X ? [c + d, a, z] : [a, c + d, z]); const n = Math.max(1, Math.round((a1 - a0) / 0.42)); const top = zt + 0.14;
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; for (const d of [0.03, depth]) s.cap(pt(a, d, zb), pt(a, d, top), 0.013, wood(C.beam)); }
  for (let z = zb + step; z <= zt + 0.01; z += step) {
    const p = pt(a0 - 0.05, 0.02, z); const q = pt(a1 + 0.05, depth + 0.03, z + 0.018); s.box(Math.min(p[0], q[0]), Math.min(p[1], q[1]), p[2], Math.max(p[0], q[0]), Math.max(p[1], q[1]), q[2], wood(C.pale, 0.03));
    s.cap(pt(a0 - 0.04, depth, z + 0.11), pt(a1 + 0.04, depth, z + 0.11), 0.009, wood(C.pale));
  }
  for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n; const b = a + (a1 - a0) / n; s.cap(pt(i % 2 ? b : a, depth, zb), pt(i % 2 ? a : b, depth, Math.min(top, zb + step * 1.6)), 0.009, wood(C.beam)); } // schoren
}
// ladder tegen een gevel
function ladder(s, x, y, z0, z1, along = 'x', lean = 0.12) { const Y = along === 'x'; for (const d of [-0.035, 0.035]) s.cap(Y ? [x + d, y + lean, z0] : [x + lean, y + d, z0], Y ? [x + d, y, z1] : [x, y + d, z1], 0.009, wood(C.pale)); const n = Math.max(3, Math.round((z1 - z0) / 0.07)); for (let i = 1; i < n; i++) { const q = i / n; const e = lean * (1 - q); const z = z0 + (z1 - z0) * q; s.cap(Y ? [x - 0.035, y + e, z] : [x + e, y - 0.035, z], Y ? [x + 0.035, y + e, z] : [x + e, y + 0.035, z], 0.007, wood(C.pale)); } }

// Hijskraan met een loopwiel: een schuine mast met een arm richting (dx, dy) en een steenblok aan het touw
function crane(s, x, y, h, dx, dy, z = 0, load = 0.45) {
  const b = wood('#7a5129'); s.box(x - 0.17, y - 0.17, z, x + 0.17, y + 0.17, z + 0.05, b);
  for (const [a, c] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) s.cap([x + a, y + c, z + 0.04], [x, y, z + h * 0.62], 0.017, b);
  s.cap([x, y, z + 0.04], [x, y, z + h], 0.026, b);
  const ex = x + dx; const ey = y + dy; const ez = z + h + 0.16; s.cap([x - dx * 0.3, y - dy * 0.3, z + h - 0.1], [ex, ey, ez], 0.021, b); s.cap([x, y, z + h * 0.7], [x + dx * 0.55, y + dy * 0.55, z + h + 0.04], 0.013, b);
  s.cap([ex, ey, ez], [ex, ey, ez - load], 0.0085, plain('#cbb583')); s.box(ex - 0.06, ey - 0.05, ez - load - 0.09, ex + 0.06, ey + 0.05, ez - load, stone(C.stone, 0, 0.1, 0.2));
  // loopwiel aan de voet
  const w = [x + (dx >= 0 ? -0.05 : 0.05), y + 0.2, z + 0.21]; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const a2 = ((i + 1) / 12) * TAU; s.cap([w[0] + Math.cos(a) * 0.17, w[1], w[2] + Math.sin(a) * 0.17], [w[0] + Math.cos(a2) * 0.17, w[1], w[2] + Math.sin(a2) * 0.17], 0.013, wood(C.pale)); if (i % 3 === 0) s.cap([w[0], w[1], w[2]], [w[0] + Math.cos(a) * 0.17, w[1], w[2] + Math.sin(a) * 0.17], 0.008, wood(C.pale)); }
}

// tent van de bouwmeester, met een tafel vol plannen
function masterTent(s, x, y) {
  prism(s, x, y, 8, 0.26, 0.24, 0, 0.17, { ...cloth('#efe3c4'), c2: rgb(C.red), sw: 0.1 }, 0.39); prism(s, x, y, 8, 0.31, 0.012, 0.17, 0.42, { ...cloth(C.red), c2: rgb('#efe3c4'), sw: 0.1 }, 0.39); s.ell(x, y, 0.435, 0.02, 0.02, 0.022, gold());
  s.box(x + 0.3, y + 0.1, 0.09, x + 0.52, y + 0.26, 0.105, wood(C.pale)); for (const [a, b] of [[0.31, 0.11], [0.51, 0.11], [0.31, 0.25], [0.51, 0.25]]) s.cap([x + a, y + b, 0], [x + a, y + b, 0.09], 0.009, wood()); s.box(x + 0.33, y + 0.125, 0.105, x + 0.48, y + 0.235, 0.109, plain('#f3ead2'));
}

// ---------- het paleis ----------

// Terras met trappen naar de kijker (+x en +y). h = hoogte; stairs = met trappen, rail = met balustrade en potten
function terrace(s, h, stairs, rail) {
  s.box(-E, -E, 0, E, E, h, stone(C.low, 0, 0.07, 0.2));
  if (h < Z0) return;
  s.box(-E - 0.025, -E - 0.025, h - 0.03, E + 0.025, E + 0.025, h, stone(C.trim, 0, 0.09, 0.24)); s.box(-E + 0.08, -E + 0.08, h, E - 0.08, E - 0.08, h + 0.004, { k: 'stone', c: rgb('#cfc3aa'), row: 0.14, bw: 0.2 });
  if (stairs) for (let i = 0; i < 4; i++) { const z = h * (1 - (i + 1) / 5); const d = E + 0.07 * (i + 1); s.box(-0.36, E, 0, 0.36, d + 0.02, z + 0.004, stone(i % 2 ? C.trim : C.stone, 0, 0.1, 0.3)); s.box(E, -0.36, 0, d + 0.02, 0.36, z + 0.004, stone(i % 2 ? C.trim : C.stone, 0, 0.1, 0.3)); }
  if (rail) { // balustrade langs de rand, met openingen bij de trappen
    const seg = (x0, y0, x1, y1) => { s.box(x0, y0, h + 0.085, x1, y1, h + 0.105, plain(C.trim)); const L = Math.max(x1 - x0, y1 - y0); const n = Math.round(L / 0.085); for (let i = 0; i <= n; i++) { const q = i / n; const x = x1 - x0 > y1 - y0 ? x0 + 0.015 + (x1 - x0 - 0.03) * q : (x0 + x1) / 2; const y = x1 - x0 > y1 - y0 ? (y0 + y1) / 2 : y0 + 0.015 + (y1 - y0 - 0.03) * q; s.cyl(x, y, 0.013, h, h + 0.088, plain('#e5dac2')); } };
    const e = E - 0.03; const w = 0.035; for (const [a, b] of [[-E, -0.42], [0.42, E]]) { seg(a, e - w / 2, b, e + w); seg(e - w / 2, a, e + w, b); } seg(-E, -e - w, E, -e + w / 2); seg(-e - w, -E, -e + w / 2, E);
    for (const p of [-0.42, 0.42]) for (const [x, y] of [[p, e], [e, p]]) { s.box(x - 0.045, y - 0.045, h, x + 0.045, y + 0.045, h + 0.14, stone(C.trim, h, 0.2, 0.3)); s.ell(x, y, h + 0.17, 0.035, 0.035, 0.035, gold()); }
  }
}

// De grote zaal tot hoogte z: muren (hol zolang er geen dak op ligt), ramen per verdieping, en een open bovenrand met losse stenen
function hall(s, z, st) {
  const w = 0.12; const m = stone(C.stone, Z0); const mid = Z0 + (FULL - Z0) * 0.5;
  if (st >= 6) s.box(-H, -H, Z0, H, H, z, m); else {
    s.box(-H, -H, Z0, H, -H + w, z, m); s.box(-H, -H, Z0, -H + w, H, z, m); s.box(H - w, -H, Z0, H, H, z * 0.985, m); s.box(-H, H - w, Z0, H, H, z * 0.985, m); s.box(-H, -0.05, Z0, H, 0.05, z * 0.96, m); // tussenmuur
    const R = rnd(st * 7 + 3); // de bovenste rij is nog niet af
    for (let i = 0; i < 9; i++) { const a = -H + 0.1 + i * 0.2; if (R() < 0.62) s.box(a, H - w, z * 0.985, a + 0.13, H, z * 0.985 + 0.055, m); if (R() < 0.62) s.box(H - w, a, z * 0.985, H, a + 0.13, z * 0.985 + 0.055, m); if (R() < 0.7) s.box(a, -H, z, a + 0.15, -H + w, z + 0.055, m); if (R() < 0.7) s.box(-H, a, z, -H + w, a + 0.15, z + 0.055, m); }
    if (st >= 5) for (let i = 0; i < 9; i++) { const a = -H + 0.12 + i * 0.19; s.box(-H + 0.02, a, mid + 0.34, H - 0.02, a + 0.045, mid + 0.385, wood(C.pale)); } // vloerbalken
    else if (st === 4) for (let i = 0; i < 9; i++) { const a = -H + 0.12 + i * 0.19; s.box(a, -H + 0.02, mid - 0.05, a + 0.045, H - 0.02, mid - 0.01, wood(C.pale)); }
  }
  s.box(-H - 0.03, -H - 0.03, Z0, H + 0.03, H + 0.03, Math.min(z, Z0 + 0.012), stone(C.low, Z0, 0.08, 0.2));
  if (st < 6) s.box(-H + w, -H + w, Z0 + 0.012, H - w, H - w, Z0 + 0.018, { k: 'dirt', c: [0.62, 0.52, 0.38] });
  if (z > mid + 0.02) { // lijst tussen de verdiepingen (rondom: binnenin zie je nog de vloer)
    const e = H + 0.022; const t = plain(C.trim); s.box(-e, H - 0.02, mid - 0.018, e, e, mid + 0.018, t); s.box(H - 0.02, -e, mid - 0.018, e, e, mid + 0.018, t); s.box(-e, -e, mid - 0.018, e, -H + 0.02, mid + 0.018, t); s.box(-e, -e, mid - 0.018, -H + 0.02, e, mid + 0.018, t);
  }
  const glass = st >= 8 ? 'win' : null; const hole = plain('#3a2c20');
  const row = (z0, hh) => { for (const a of [-0.62, -0.4, 0.4, 0.62]) for (const f of ['y', 'x']) { if (glass) s.win(f, H, a - 0.055, a + 0.055, z0, z0 + hh, arch()); else { const d = f === 'y' ? [a - 0.05, H - 0.004, a + 0.05, H + 0.006] : [H - 0.004, a - 0.05, H + 0.006, a + 0.05]; s.box(d[0], d[1], z0, d[2], d[3], z0 + hh, hole); } } };
  if (z > Z0 + 0.4) row(Z0 + 0.12, 0.24);
  if (z >= FULL - 0.02) row(mid + 0.11, 0.24);
}

// Hoektoren tot hoogte z; top: 0 open, 1 houten geraamte van de spits, 2 leien dak, 3 met goud en een vaantje
function tower(s, x, y, z, top, st) {
  const m = { ...stone(C.stone, Z0, 0.062, 0.12), rd: 1 }; s.cyl(x, y, TR + 0.025, Z0, Math.min(z, Z0 + 0.07), stone(C.low, Z0, 0.08, 0.2)); s.cyl(x, y, TR, Z0, z, m);
  if (z > 0.7) s.cyl(x, y, TR + 0.018, 0.63, 0.665, plain(C.trim));
  if (z > 1.2) s.cyl(x, y, TR + 0.018, 1.12, 1.155, plain(C.trim));
  if (!top) { const n = 9; const R = rnd(Math.round(x * 10 + y * 30 + st * 5) + 90); s.cyl(x, y, TR - 0.07, z, z + 0.003, plain('#6f6250')); for (let i = 0; i < n; i++) if (R() < 0.6) { const a = (i / n) * TAU; turned(s, x, y, a, TR - 0.075, -0.05, z, TR, 0.05, z + 0.05, stone(C.stone, 0, 0.09, 0.2)); } }
  const slit = (zz, hh) => { for (const a of [Math.PI / 2, 0]) { const cx = x + Math.cos(a) * (TR - 0.012); const cy = y + Math.sin(a) * (TR - 0.012); if (st >= 8) s.win(a ? 'y' : 'x', a ? cy : cx, (a ? cx : cy) - 0.04, (a ? cx : cy) + 0.04, zz, zz + hh, arch(), 0.018); else turned(s, x, y, a, TR - 0.02, -0.032, zz, TR + 0.008, 0.032, zz + hh, plain('#3a2c20')); } };
  if (z > 0.62) slit(0.34, 0.2); if (z > 1.1) slit(0.78, 0.2); if (z > 1.5) slit(1.24, 0.16);
  if (top) s.cyl(x, y, TR + 0.045, z - 0.05, z, plain(C.trim));
  if (top === 1) { const zt = z + 0.56; for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; s.cap([x + Math.cos(a) * (TR + 0.03), y + Math.sin(a) * (TR + 0.03), z], [x, y, zt], 0.012, wood(C.pale)); } for (const q of [0.3, 0.6]) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; const b = ((i + 1) / 10) * TAU; const r = (TR + 0.03) * (1 - q); s.cap([x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.56 * q], [x + Math.cos(b) * r, y + Math.sin(b) * r, z + 0.56 * q], 0.009, wood(C.beam)); } }
  if (top >= 2) { s.cone(x, y, TR + 0.07, z, z + 0.6, slate()); if (top > 2) { s.cyl(x, y, TR + 0.05, z - 0.02, z + 0.006, gold()); s.cap([x, y, z + 0.56], [x, y, z + 0.72], 0.011, gold()); s.ell(x, y, z + 0.64, 0.03, 0.03, 0.03, gold()); } else s.cap([x, y, z + 0.56], [x, y, z + 0.66], 0.01, plain('#6b4523')); }
}

// Portiek met vier zuilen voor de deur, aan +y en +x. st 4: zuilen op verschillende hoogte; 5: balk erop; vanaf 6 een fronton; 9 met goud
function portico(s, st) {
  const zc = Z0 + 0.58; const d = 0.24;
  for (const f of ['y', 'x']) {
    const B = (a0, d0, z0, a1, d1, z1, m) => (f === 'y' ? s.box(a0, H + d0, z0, a1, H + d1, z1, m) : s.box(H + d0, a0, z0, H + d1, a1, z1, m));
    const door = { ...arch('door'), c: rgb('#5a3418') }; if (st >= 7) s.win(f, H, -0.12, 0.12, Z0, Z0 + 0.42, door); else B(-0.11, 0, Z0, 0.11, 0.008, Z0 + 0.36, plain('#3a2c20'));
    [-0.27, -0.1, 0.1, 0.27].forEach((a, i) => {
      const hh = st === 4 ? [0.42, 0.24, 0.33, 0.12][i] : zc - Z0; const [x, y] = f === 'y' ? [a, H + d - 0.04] : [H + d - 0.04, a];
      s.box(x - 0.045, y - 0.045, Z0, x + 0.045, y + 0.045, Z0 + 0.035, plain(C.trim)); s.cyl(x, y, 0.032, Z0 + 0.03, Z0 + hh, plain('#efe6d3')); if (st > 4) s.box(x - 0.045, y - 0.045, zc - 0.035, x + 0.045, y + 0.045, zc, st >= 9 ? gold() : plain(C.trim));
    });
    if (st >= 5) B(-0.34, -0.01, zc, 0.34, d + 0.02, zc + 0.07, stone(C.trim, zc, 0.09, 0.3));
    if (st >= 6) { const z = zc + 0.07; if (f === 'y') s.gable(-0.34, H - 0.02, 0.34, H + d + 0.01, z, 0.17, 'y', st >= 8 ? slate() : stone(C.stone, z), 0.02); else s.gable(H - 0.02, -0.34, H + d + 0.01, 0.34, z, 0.17, 'x', st >= 8 ? slate() : stone(C.stone, z), 0.02); if (st >= 9) { const c = f === 'y' ? [0, H + d + 0.012, z + 0.065] : [H + d + 0.012, 0, z + 0.065]; s.ell(c[0], c[1], c[2], f === 'y' ? 0.05 : 0.012, f === 'y' ? 0.012 : 0.05, 0.05, gold()); } }
  }
}

// Trommel en koepel boven de zaal. st 6: trommel in opbouw; 7: houten ribben; 8: gesloten (lood, nog zonder goud); 9: goud en een kroon
function dome(s, st) {
  const R = 0.58; const z0 = FULL; const zd = st === 6 ? z0 + 0.24 : z0 + 0.42; const n = 12;
  prism(s, 0, 0, 8, R + 0.09, R + 0.09, z0, z0 + 0.07, stone(C.low, z0, 0.08, 0.2), 0.3927); prism(s, 0, 0, 8, R + 0.01, R + 0.01, z0 + 0.06, zd, stone(C.stone, z0), 0.3927);
  for (let i = 0; i < 8; i++) { const a = 0.7854 + (i / 8) * TAU - Math.PI / 4; const hh = st === 6 ? 0.13 : 0.24; const r = R + 0.01; if (st >= 8) { turned(s, 0, 0, a, r - 0.02, -0.085, z0 + 0.1, r + 0.01, 0.085, z0 + 0.12 + hh, plain(C.trim)); turned(s, 0, 0, a, r - 0.02, -0.058, z0 + 0.12, r + 0.018, 0.058, z0 + 0.1 + hh, plain('#2a3a52', true)); s.lights.push([Math.cos(a) * r, Math.sin(a) * r, z0 + 0.22, Math.abs(Math.cos(a)) > 0.7 ? 1 : 0, 0.05, 0.1]); } else turned(s, 0, 0, a, r - 0.02, -0.06, z0 + 0.11, r + 0.006, 0.06, z0 + 0.11 + hh, plain('#3a2c20')); }
  if (st === 6) { const Q = rnd(61); for (let i = 0; i < 16; i++) if (Q() < 0.6) turned(s, 0, 0, (i / 16) * TAU, R - 0.1, -0.09, zd, R - 0.005, 0.09, zd + 0.055, stone(C.stone, 0, 0.09, 0.2)); return zd; }
  s.cyl(0, 0, R + 0.07, zd - 0.012, zd + 0.035, st >= 9 ? gold() : plain(C.trim)); if (st === 7) s.cyl(0, 0, R - 0.03, zd + 0.03, zd + 0.038, wood(C.pale, 0.05));
  const hd = 0.62; const zt = zd + 0.03 + hd;
  if (st === 7) { // houten formeel: ribben en ringen
    const P = (a, q) => { const e = q * Math.PI / 2; return [Math.cos(a) * R * Math.cos(e), Math.sin(a) * R * Math.cos(e), zd + 0.03 + Math.sin(e) * hd]; };
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; for (let k = 0; k < 6; k++) s.cap(P(a, k / 6), P(a, (k + 1) / 6), 0.016, wood(C.pale)); }
    for (const q of [0.28, 0.55, 0.8]) for (let i = 0; i < n; i++) s.cap(P((i / n) * TAU, q), P(((i + 1) / n) * TAU, q), 0.012, wood(C.beam));
    s.cyl(0, 0, 0.03, zd - 0.2, zt + 0.05, wood(C.beam)); return zt;
  }
  s.ell(0, 0, zd + 0.03, R, R, hd, st >= 9 ? { k: 'gold', c: rgb('#eab53d') } : { k: 'glaze', pl: 0.12, ribs: 18, c: rgb('#8593a2') }, zd + 0.03);
  if (st >= 9) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.13; for (let k = 0; k < 6; k++) { const p = (q) => { const e = q * Math.PI / 2; return [Math.cos(a) * (R + 0.004) * Math.cos(e), Math.sin(a) * (R + 0.004) * Math.cos(e), zd + 0.03 + Math.sin(e) * (hd + 0.004)]; }; s.cap(p(k / 6), p((k + 1) / 6), 0.012, plain('#fff0bf', true)); } }
  // lantaarn boven op de koepel
  prism(s, 0, 0, 8, 0.12, 0.115, zt - 0.03, zt + 0.17, plain(C.trim)); for (let i = 0; i < 8; i++) turned(s, 0, 0, (i / 8) * TAU, 0.1, -0.022, zt + 0.02, 0.122, 0.022, zt + 0.14, plain('#2a3a52', true));
  if (st < 9) { s.cone(0, 0, 0.15, zt + 0.17, zt + 0.32, slate()); return zt + 0.32; }
  // de koninklijke kroon: band met juwelen, acht punten en beugels
  const zk = zt + 0.17; s.frustum(0, 0, 0.15, 0.18, zk, zk + 0.1, gold(), null, true); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const x = Math.cos(a); const y = Math.sin(a); s.cone(x * 0.17, y * 0.17, 0.034, zk + 0.09, zk + 0.22, gold()); s.ell(x * 0.172, y * 0.172, zk + 0.23, 0.018, 0.018, 0.018, plain('#fdf3d2', true)); s.ell(x * 0.168, y * 0.168, zk + 0.05, 0.022, 0.022, 0.022, plain(i % 2 ? '#b3202a' : '#2a5fb8', true)); s.cap([x * 0.165, y * 0.165, zk + 0.1], [0, 0, zk + 0.24], 0.012, gold()); }
  s.ell(0, 0, zk + 0.13, 0.13, 0.13, 0.09, cloth(C.red)); s.ell(0, 0, zk + 0.28, 0.035, 0.035, 0.035, gold()); s.cap([0, 0, zk + 0.29], [0, 0, zk + 0.4], 0.011, gold()); s.cap([-0.035, 0, zk + 0.36], [0.035, 0, zk + 0.36], 0.01, gold());
  return zk + 0.4;
}

// dak van de zaal rond de trommel: balken (6, 7) of leien met een goten- en balustraderand (8, 9)
function hallRoof(s, st) {
  const z = FULL; s.box(-H - 0.05, -H - 0.05, z - 0.03, H + 0.05, H + 0.05, z + 0.02, plain(C.trim));
  if (st < 8) { for (let i = 0; i < 10; i++) { const a = -H + 0.04 + i * 0.185; s.box(-H, a, z + 0.02, H, a + 0.045, z + 0.055, wood(st === 7 && i % 2 ? C.beam : C.pale)); } return; }
  s.poly([[0, 0, -1, -(z + 0.02)], [0, 0, 1, z + 0.17], [1, 0, 1.5, H + 0.03 + 1.5 * (z + 0.02)], [-1, 0, 1.5, H + 0.03 + 1.5 * (z + 0.02)], [0, 1, 1.5, H + 0.03 + 1.5 * (z + 0.02)], [0, -1, 1.5, H + 0.03 + 1.5 * (z + 0.02)]], [-H - 0.03, -H - 0.03, z + 0.02, H + 0.03, H + 0.03, z + 0.17], slate());
  if (st >= 9) for (const a of [-0.62, -0.31, 0, 0.31, 0.62]) for (const [x, y] of [[a, H + 0.02], [H + 0.02, a]]) { s.box(x - 0.03, y - 0.03, z + 0.02, x + 0.03, y + 0.03, z + 0.09, plain(C.trim)); s.ell(x, y, z + 0.115, 0.028, 0.028, 0.03, gold()); }
}

// afwerking: rode loper, vaandels, tuinen, vuurkorven en leeuwen op een sokkel
function finery(s) {
  const c = cloth(C.red); s.box(-0.13, H + 0.02, Z0 + 0.003, 0.13, E, Z0 + 0.012, c); s.box(H + 0.02, -0.13, Z0 + 0.003, E, 0.13, Z0 + 0.012, c);
  for (let i = 0; i < 4; i++) { const z = Z0 * (1 - (i + 1) / 5) + 0.004; const d = E + 0.07 * i; s.box(-0.13, d, z, 0.13, d + 0.09, z + 0.008, c); s.box(d, -0.13, z, d + 0.09, 0.13, z + 0.008, c); }
  const ban = { k: 'banner', c: rgb(C.red), c2: rgb(C.gold), pt: 0.2, emb: 6, folds: 3 };
  for (const a of [-0.51, 0.51]) { s.box(a - 0.07, H + 0.012, 0.5, a + 0.07, H + 0.026, 1.02, ban); s.box(H + 0.012, a - 0.07, 0.5, H + 0.026, a + 0.07, 1.02, ban); }
  for (const [x, y] of [[-0.62, E - 0.24], [0.62, E - 0.24], [E - 0.24, -0.62], [E - 0.24, 0.62]]) { // tuinbakken met gesnoeide boompjes
    s.box(x - 0.13, y - 0.13, Z0, x + 0.13, y + 0.13, Z0 + 0.06, stone(C.trim, Z0, 0.09, 0.2)); s.cap([x, y, Z0 + 0.05], [x, y, Z0 + 0.16], 0.014, wood('#5c3d22')); s.ell(x, y, Z0 + 0.25, 0.1, 0.1, 0.11, { k: 'leaf', c: rgb('#3f6a34') }); s.ell(x, y, Z0 + 0.42, 0.065, 0.065, 0.075, { k: 'leaf', c: rgb('#4a7a3c') });
  }
  for (const [x, y] of [[-0.5, E + 0.2], [0.5, E + 0.2], [E + 0.2, -0.5], [E + 0.2, 0.5]]) { // liggende gouden leeuwen
    const X = x > E; s.box(x - 0.09, y - 0.09, 0, x + 0.09, y + 0.09, 0.14, stone(C.trim, 0, 0.08, 0.2)); const u = X ? [1, 0] : [0, 1]; const p = (a, z) => [x + u[0] * a, y + u[1] * a, z];
    s.rcone(p(-0.06, 0.18), p(0.03, 0.2), 0.036, 0.044, gold()); s.ell(...p(0.06, 0.255), 0.042, 0.042, 0.045, gold()); s.ell(...p(0.09, 0.25), 0.02, 0.02, 0.02, gold()); s.cap(p(0.03, 0.155), p(0.1, 0.155), 0.016, gold());
  }
}

// v = fase 0..9
export function royalScene(s, v) {
  const st = Math.max(0, Math.min(9, v)); const A = {};
  const dirt = { k: 'dirt', c: C.earth }; // (de vertrapte grond rondom tekent world.js: die loopt zacht over in het gras)
  if (st === 0) { // afgebakend: paaltjes met touw, de omtrek van zaal en torens in kalk, een eerste put
    const chalk = plain('#efe8d6'); const line = (x0, y0, x1, y1) => s.box(Math.min(x0, x1) - 0.014, Math.min(y0, y1) - 0.014, 0, Math.max(x0, x1) + 0.014, Math.max(y0, y1) + 0.014, 0.016, chalk);
    for (const e of [E, H]) { line(-e, -e, e, -e); line(e, -e, e, e); line(e, e, -e, e); line(-e, e, -e, -e); }
    for (const [x, y] of CORNERS) for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; const b = ((i + 1) / 14) * TAU; s.cap([x + Math.cos(a) * TR, y + Math.sin(a) * TR, 0.008], [x + Math.cos(b) * TR, y + Math.sin(b) * TR, 0.008], 0.013, chalk); }
    const stakes = []; for (const q of [-E, 0, E]) stakes.push([q, -E], [q, E]); stakes.push([-E, 0], [E, 0]);
    for (const [x, y] of stakes) { s.cap([x, y, 0], [x, y, 0.27], 0.017, wood(C.pale)); s.ell(x, y, 0.27, 0.02, 0.02, 0.02, plain(C.red)); }
    for (const z of [0.2]) for (const [a, b] of [[[-E, -E], [E, -E]], [[E, -E], [E, E]], [[E, E], [-E, E]], [[-E, E], [-E, -E]]]) s.cap([...a, z], [...b, z], 0.009, plain('#e8dcb8'));
    s.ell(0.25, 0.3, 0, 0.3, 0.22, 0.013, { k: 'dirt', c: [0.29, 0.22, 0.15] }, 0); s.ell(-0.18, 0.02, 0, 0.26, 0.2, 0.13, dirt, 0); s.cap([-0.05, 0.12, 0.05], [0.02, 0.2, 0.36], 0.011, wood(C.pale)); // schop in de hoop aarde
    planks(s, -0.95, 0.55, 5, 'y', 0.6); masterTent(s, 0.95, -0.75); A.top = [0, 0, 0.45]; return A;
  }
  // 1: fundering — sleuven met de eerste stenen, bergen aarde
  if (st === 1) {
    s.box(-E, -E, 0, E, E, 0.018, { k: 'dirt', c: [0.4, 0.31, 0.2] }); const f = stone(C.low, 0, 0.09, 0.2);
    for (const e of [E - 0.05, H]) { const w = 0.1; const h = e === H ? 0.1 : 0.06; s.box(-e, -e, 0, e, -e + w, h, f); s.box(-e, -e, 0, -e + w, e, h, f); s.box(e - w, -e, 0, e, e * 0.35, h, f); s.box(-e, e - w, 0, e * 0.2, e, h, f); }
    for (const [x, y] of CORNERS) s.cyl(x, y, TR + 0.02, 0, 0.11, { ...f, rd: 1 });
    for (const [x, y, r] of [[0.95, 1.22, 0.24], [-0.1, 0.15, 0.3], [1.2, 0.85, 0.2]]) s.ell(x, y, 0, r, r * 0.8, r * 0.55, dirt, 0);
    blocks(s, 0.35, 0.45, 6, 0.018); blocks(s, -0.5, -0.35, 5, 0.018); planks(s, 0.3, -0.4, 5, 'x', 0.6, 0.018); masterTent(s, -1.85, 0.6); crane(s, 0.45, -0.95, 0.75, -0.42, 0.3, 0.02, 0.4); A.top = [0, 0, 1]; return A;
  }
  terrace(s, Z0, st >= 5, st >= 9);
  const wall = [0, 0, Z0 + 0.1, Z0 + 0.3, Z0 + 0.56, FULL, FULL, FULL, FULL, FULL][st]; const tz = [0, 0, Z0 + 0.16, 0.54, 0.8, 1.12, 1.36, 1.56, 1.56, 1.56][st];
  hall(s, wall, st); if (st >= 4) portico(s, st);
  for (const [x, y] of CORNERS) tower(s, x, y, tz, st >= 9 ? 3 : st >= 8 ? 2 : st >= 7 ? 1 : 0, st);
  if (st >= 6) { hallRoof(s, st); const t = dome(s, st); A.top = [0, 0, t]; } else A.top = [0, 0, tz + 0.7];
  // steigers en kranen, zolang er op die hoogte gewerkt wordt
  if (st === 2) { blocks(s, 0.15, 1.12, 7, Z0); blocks(s, 1.15, 0.2, 6, Z0); planks(s, -0.35, 0.35, 6, 'x', 0.7, Z0 + 0.012); ladder(s, -0.7, E, 0, Z0 + 0.1, 'x'); crane(s, 0.4, -0.3, 0.85, 0.45, 0.32, Z0, 0.42); }
  if (st >= 3 && st <= 6) { const zt = [0, 0, 0, 0.4, 0.68, 1.06, 1.06][st]; const z = 0.3;
    if (st <= 5) { scaffold(s, '+y', H, -0.6, -0.36, Z0, zt, z); scaffold(s, '+y', H, 0.36, 0.6, Z0, zt, z); scaffold(s, '+x', H, 0.36, 0.6, Z0, zt, z); scaffold(s, '+x', H, -0.6, -0.36, Z0, zt, z); } else { scaffold(s, '+y', H, 0.38, 0.6, Z0, zt, z); scaffold(s, '+x', H, -0.6, -0.38, Z0, zt, z); }
    ladder(s, st > 5 ? 0.49 : -0.48, H + 0.15, Z0, zt + 0.05, 'x', 0.16);
    scaffold(s, '+y', T + TR, T - 0.16, T + 0.16, Z0, tz - 0.1, z, 0.12); scaffold(s, '+x', T + TR, T - 0.16, T + 0.16, Z0, tz - 0.1, z, 0.12); scaffold(s, '+y', T + TR, -T - 0.16, -T + 0.16, Z0, tz - 0.1, z, 0.12); scaffold(s, '+x', T + TR, -T - 0.16, -T + 0.16, Z0, tz - 0.1, z, 0.12);
  }
  if (st >= 3 && st <= 7) { blocks(s, -0.15 - (st % 2) * 0.1, E - 0.22, st < 6 ? 6 : 4, Z0); if (st < 7) planks(s, E - 0.24, 0.05, 6, 'y', 0.5, Z0); }
  if (st >= 3 && st <= 5) crane(s, -0.42, -0.42, [0, 0, 0, 0.95, 1.15, 1.42][st], 0.55, 0.36, Z0, 0.4);
  if (st === 6) crane(s, 0.02, -0.02, 0.72, 0.5, 0.42, FULL + 0.02, 0.34);
  if (st === 7) { crane(s, -0.66, 0.5, 0.75, 0.38, 0.12, FULL + 0.05, 0.3); scaffold(s, '+y', T + TR, T - 0.16, T + 0.16, Z0, 1.5, 0.33, 0.12); scaffold(s, '+x', T + TR, -T - 0.16, -T + 0.16, Z0, 1.5, 0.33, 0.12); }
  if (st === 8) { scaffold(s, '+y', H, 0.38, 0.62, Z0, 1.0, 0.3); ladder(s, 0.5, H + 0.15, Z0, 1.05, 'x', 0.16); blocks(s, 1.2, 0.5, 3, Z0); planks(s, 0.55, E - 0.2, 4, 'x', 0.5, Z0); scaffold(s, '+x', T + TR, T - 0.16, T + 0.16, Z0, 1.5, 0.33, 0.12); }
  if (st >= 9) finery(s);
  if (st >= 9) { A.flagA = [T, -T, 2.27]; A.flagB = [-T, T, 2.27]; }
  return A;
}

// ---------- de stapels met wat geleverd is ----------
// v = grondstof (0 voedsel, 1 hout, 2 steen, 3 goud; volgorde van RES) x 4 + hoeveel (1 klein, 2 halfvol, 3 bijna alles)
export function depotScene(s, v) {
  const r = Math.floor(v / 4); const n = Math.max(1, v % 4);
  if (r === 0) { // zakken graan, manden en tonnen
    const sack = (x, y, z, c = '#d9bf86') => { s.ell(x, y, z + 0.065, 0.075, 0.06, 0.07, cloth(c)); s.ell(x, y, z + 0.135, 0.022, 0.022, 0.02, cloth('#c3a566')); };
    [[0.12, 0.2, 0], [-0.04, 0.22, 0], [0.28, 0.08, 0], [0.05, 0.08, 0], [0.12, 0.13, 0.115], [-0.2, 0.18, 0], [0.24, 0.24, 0], [-0.1, 0.1, 0.115], [0.02, 0.16, 0.115], [0.05, 0.12, 0.23], [0.2, 0.16, 0.115]].slice(0, [0, 3, 7, 11][n]).forEach(([x, y, z], i) => sack(x, y, z, i % 3 ? '#d9bf86' : '#e6d3a4'));
    for (const [x, y] of [[-0.3, -0.12], [-0.12, -0.2], [0.1, -0.22]].slice(0, n)) { s.cyl(x, y, 0.08, 0, 0.21, wood('#8a5f34', 0.03)); for (const z of [0.05, 0.15]) s.cyl(x, y, 0.085, z, z + 0.016, plain('#4a4c50', true)); s.ell(x, y, 0.21, 0.07, 0.07, 0.04, plain(['#b8332a', '#d98a2a', '#7a9a3a'][Math.round(x * 10 + 30) % 3])); }
    if (n > 2) for (const [x, y] of [[0.33, -0.12], [0.3, -0.26]]) s.hcyl('y', x, 0.09, 0.09, y - 0.06, y + 0.07, { k: 'hay' });
  } else if (r === 1) { // boomstammen, en balken erop
    const L = (x0, x1, y, z, q) => s.hcyl('x', y, z, q, x0, x1, { k: 'bark', c: rgb('#6b4826') }); const a = 0.062;
    const rows = [[], [3, 2], [4, 3, 2], [5, 4, 3, 2]][n]; rows.forEach((m, j) => { for (let i = 0; i < m; i++) { const y = (i - (m - 1) / 2) * 0.13; const d = ((i * 7 + j * 3) % 5) * 0.012; L(-0.34 + d, 0.34 - d, y - 0.02, a + j * 0.112, a); s.hcyl('x', y - 0.02, a + j * 0.112, a * 0.8, 0.3 - d, 0.342 - d, plain('#d9b27a')); } });
    if (n > 1) for (let i = 0; i < 4; i++) s.box(-0.3, 0.32 + (i % 2) * 0.06, Math.floor(i / 2) * 0.035, 0.34, 0.37 + (i % 2) * 0.06, Math.floor(i / 2) * 0.035 + 0.032, wood(i % 2 ? C.pale : C.beam));
    for (const x of [-0.24, 0.24]) for (const y of [-1, 1]) s.cap([x, y * (0.07 * rows[0]), 0], [x, y * (0.07 * rows[0] + 0.02), 0.13 + n * 0.06], 0.014, wood());
  } else if (r === 2) { // gehouwen steenblokken in lagen
    const b = (x, y, z, i) => s.box(x - 0.085, y - 0.065, z, x + 0.085, y + 0.065, z + 0.098, stone(i % 4 ? C.stone : C.low, 0, 0.11, 0.3)); let i = 0;
    const g = [[], [[3, 2]], [[4, 3], [3, 2]], [[4, 4], [3, 3], [2, 2]]][n]; g.forEach(([p, q], j) => { for (let x = 0; x < p; x++) for (let y = 0; y < q; y++) { if ((x + y * 3 + j) % 7 === 6 && j) continue; b((x - (p - 1) / 2) * 0.18, (y - (q - 1) / 2) * 0.14, j * 0.1, i++); } });
    if (n > 1) { const x = 0.42; s.ell(x, 0.16, 0, 0.09, 0.08, 0.06, { k: 'rock', c: rgb('#a79d8a') }, 0); s.ell(x - 0.02, 0.28, 0, 0.06, 0.06, 0.045, { k: 'rock', c: rgb('#958b79') }, 0); }
  } else { // kisten met goud
    const chest = (x, y, open) => { s.box(x - 0.11, y - 0.08, 0, x + 0.11, y + 0.08, 0.12, wood('#7a4a22', 0.04)); for (const a of [-0.075, 0.075]) s.box(x + a - 0.012, y - 0.084, 0, x + a + 0.012, y + 0.084, 0.124, gold()); if (open) { s.ell(x, y, 0.12, 0.095, 0.065, 0.055, gold(), 0.12); s.box(x - 0.11, y - 0.1, 0.12, x + 0.11, y - 0.08, 0.25, wood('#7a4a22', 0.04)); } else { s.hcyl('x', y, 0.12, 0.08, x - 0.11, x + 0.11, wood('#8a5628', 0.04)); s.box(x - 0.018, y + 0.076, 0.09, x + 0.018, y + 0.09, 0.14, gold()); } };
    [[0.02, 0.18, 1], [-0.27, 0.06, 0], [0.27, 0.02, 1], [-0.02, -0.1, 1], [-0.24, -0.18, 0]].slice(0, [0, 2, 3, 5][n]).forEach(([x, y, o]) => chest(x, y, o));
    const Q = rnd(5); for (let i = 0; i < n * 7; i++) { const a = Q() * TAU; const d = 0.05 + Q() * 0.16; s.cyl(0.1 + Math.cos(a) * d, 0.33 + Math.sin(a) * d * 0.4, 0.018, 0.004, 0.014, gold()); }
    if (n > 1) s.ell(0.24, 0.28, 0, 0.12, 0.09, 0.07 + n * 0.015, gold(), 0); if (n > 2) for (let i = 0; i < 5; i++) s.box(-0.42 + (i % 3) * 0.06 + (i > 2 ? 0.03 : 0), 0.24, i > 2 ? 0.032 : 0, -0.37 + (i % 3) * 0.06 + (i > 2 ? 0.03 : 0), 0.36, i > 2 ? 0.062 : 0.03, gold());
  }
}
