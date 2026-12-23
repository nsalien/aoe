// Paarden (3D-model voor figmodels.js): naar de bouw van een echt paard. Het lijf, de hals, de kop en de benen zijn één huid
// (Scene.skin in render3d.js): schouderblad, borst, ribben, kruis en dijen lopen vloeiend in elkaar over. De benen hebben hun
// echte gewrichten:
//   voor:   schouder - elleboog - knie (buigt naar voren) - kogel - koot - hoef
//   achter: heup - stifle (de echte knie, hoog tegen de buik) - sprong (wijst naar achter) - kogel - koot - hoef
// Dijbeen en pijp bewegen samen, zoals bij een echt paard (stifle en sprong buigen altijd tegelijk).
// Het paard kijkt naar +x, hoeven op z = 0, schoft op ±0,41 (een mens is ±0,46 hoog). Alles in tegels.
import { rgb, poseRange, rotY } from './render3d.js';
import { GAITS, legAt } from './gaits.js';

const TAU = Math.PI * 2;
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const DARK = [0.075, 0.055, 0.045];

// Vacht: de kleur van het lijf bepaalt de rest, zoals bij echte paarden. Bruin (zwarte benen, manen en staart), vos (manen in de
// eigen kleur, witte sokken en een bles), zwart (met een bruine gloed) en schimmel (grijze neus en benen, appeltjes).
function coatOf(hex) {
  const c = rgb(hex); const l = c[0] * 0.35 + c[1] * 0.5 + c[2] * 0.15; const warm = c[0] - c[2];
  if (l > 0.6) return { c: mix(c, [0.56, 0.55, 0.54], 0.62), belly: mix(c, [0.5, 0.49, 0.5], 0.7), leg: [0.36, 0.35, 0.36], muzzle: [0.28, 0.26, 0.26], hair: [0.74, 0.71, 0.66], hoof: '#4a4038', dap: 0.26, sock: null };
  if (l < 0.26) return { c: mix(c, [0.2, 0.15, 0.115], 0.45), belly: mix(c, [0.2, 0.14, 0.1], 0.6), leg: [0.11, 0.09, 0.08], muzzle: [0.15, 0.115, 0.1], hair: [0.1, 0.082, 0.075], hoof: '#241c16', dap: 0.08, sock: [0.86, 0.83, 0.78], socks: 2, star: true };
  if (l > 0.42 || warm > 0.36) return { c: mix(c, [0.6, 0.33, 0.15], 0.3), belly: mix(c, [0.72, 0.5, 0.3], 0.45), leg: mix(c, [0.42, 0.22, 0.1], 0.5), muzzle: [0.5, 0.36, 0.3], hair: mix(c, [0.62, 0.4, 0.2], 0.5), hoof: '#6a5542', dap: 0.06, sock: [0.9, 0.87, 0.82], socks: 10, blaze: true };
  return { c: mix(c, [0.42, 0.24, 0.12], 0.25), belly: mix(c, [0.6, 0.4, 0.24], 0.35), leg: [0.13, 0.095, 0.075], muzzle: [0.19, 0.135, 0.11], hair: [0.11, 0.085, 0.07], hoof: '#2b211a', dap: 0.08, sock: [0.88, 0.85, 0.8], socks: 4, star: true };
}

// twee botten in het vlak x-z van A naar T; dir = +1: het gewricht wijst naar voren, -1: naar achter
function ik2(A, T, l1, l2, dir) {
  let dx = T[0] - A[0]; let dz = T[2] - A[2]; let d = Math.hypot(dx, dz) || 1e-6;
  const m = (l1 + l2) * 0.9995; if (d > m) { dx *= m / d; dz *= m / d; d = m; } const lo = Math.abs(l1 - l2) * 1.02; if (d < lo) { dx *= lo / d; dz *= lo / d; d = lo; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d); const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / d; const uz = dz / d; // loodrecht: (-uz, ux) of (uz, -ux); kies de kant met dir in x
  const s = -uz * dir >= 0 ? 1 : -1;
  return [A[0] + ux * a - uz * h * s, A[1] + (T[1] - A[1]) * (l1 / (l1 + l2)), A[2] + uz * a + ux * h * s];
}
const rot2 = (x, z, a) => { const c = Math.cos(a); const s = Math.sin(a); return [x * c - z * s, x * s + z * c]; };

// delen een beetje dikker (een riem of kleed dat het lijf volgt)
const grow = (parts, g) => parts.map((q) => (q.r ? { ...q, r: q.r.map((v) => v + g) } : { ...q, ra: q.ra + g, rb: q.rb + g }));

// x, kant, plaats in de draf en in de galop, achterbeen
const LEGS = [[0.12, 1, 0, 0.5, false], [0.12, -1, 0.5, 0.63, false], [-0.17, 1, 0.5, 0, true], [-0.17, -1, 0, 0.12, true]];
const FEM = 0.101; const GAS = 0.1165; const CAN = 0.104; // dijbeen, schenkel, pijp van het achterbeen
const DEL = 0.21; // zoveel (rad) staat het dijbeen schuiner naar voren dan de pijp
const LM = Math.hypot(FEM * Math.cos(DEL) + CAN, FEM * Math.sin(DEL)); const EPS = Math.atan2(FEM * Math.sin(DEL), FEM * Math.cos(DEL) + CAN);

// mode: idle, walk (draf), run (galop), atk, die, graze (kop naar de grond en weer op)
// tekent het paard met zijn tuig; geeft { bit, bz, rock, i0, iB } terug. L: horse = kleur, team, armor, plate, kit, span
export function steed(s, L, mode, f) {
  const ph = f / 8; const a = ph * TAU;
  const run = mode === 'run'; const die = mode === 'die'; const dt = die ? Math.min(1, (f + 1) / 7.5) : 0; const graze = mode === 'graze'; const idle = mode === 'idle' || mode === 'atk' || graze;
  const walk = mode === 'walk' || run; const G = run ? GAITS.gallop : GAITS.trot;
  const C = coatOf(L.horse || '#7b4f2c');
  const leather = (c) => ({ k: 'leather', c: rgb(c) }); const lth = leather('#4a2c16'); const brass = { k: 'gold', c: rgb('#c99a3a') };
  // galop: het lijf wiegt één keer per sprong (achterhand laag als de achterbenen landen); draf: twee keer op en neer
  const rock = run ? 0.095 * Math.cos(TAU * (ph - 0.02)) : 0; // + = voorhand omhoog
  const bob = run ? 0.012 * Math.cos(TAU * (ph - 0.95)) : walk ? -0.004 - 0.009 * Math.cos(2 * TAU * (ph - G.D / 2)) : 0;
  const bz = 0.33 + bob;
  const nod = run ? -0.03 + 0.024 * Math.cos(TAU * (ph + 0.12)) : walk ? Math.sin(a * 2) * 0.008 : Math.sin(a) * 0.005;
  const rc = Math.cos(rock); const rs = Math.sin(rock);
  const R = (x, y, z) => [x * rc - z * rs, y, bz + x * rs + z * rc]; // punt van het lijf (z vanaf het midden van de romp)
  const V = (x, y, z) => [x * rc - z * rs, y, x * rs + z * rc];
  const PL = (n, q) => { const N = V(...n); const Q = R(...q); return [N[0], N[1], N[2], N[0] * Q[0] + N[1] * Q[1] + N[2] * Q[2]]; }; // snijvlak door q
  const i0 = s.prims.length;

  // ---------- romp ----------
  const slant = [V(0.9, 0, 0.42), [0, 1, 0], V(-0.42, 0, 0.9)]; // schuin naar achter omhoog, zoals een schouderblad
  const slantB = [V(0.94, 0, -0.34), [0, 1, 0], V(0.34, 0, 0.94)];
  const barrel = [
    { a: R(0.085, 0, -0.006), b: R(-0.09, 0, 0.006), ra: 0.082, rb: 0.077, sc: [1, 0.86, 1] },
    { c: R(0.015, 0, -0.03), r: [0.11, 0.062, 0.06], col: C.belly, k: 0.02 },
    { c: R(-0.075, 0, 0.026), r: [0.075, 0.06, 0.058] },
  ];
  const trunk = [...barrel,
    { c: R(-0.133, 0, 0.022), r: [0.072, 0.056, 0.063], k: 0.025 }, // kruis
    { c: R(0.122, 0, 0.0), r: [0.056, 0.058, 0.078], k: 0.025 }, // borst
    { c: R(0.066, 0, 0.066), r: [0.066, 0.02, 0.022], k: 0.03 }]; // schoft
  for (const y of [1, -1]) {
    trunk.push({ c: R(0.108, y * 0.043, 0.006), r: [0.033, 0.024, 0.072], ax: slant, k: 0.018 }); // schouder
    trunk.push({ c: R(0.162, y * 0.022, -0.022), r: [0.03, 0.026, 0.042], k: 0.012 }); // borstspier
    trunk.push({ c: R(-0.142, y * 0.034, -0.016), r: [0.047, 0.031, 0.076], ax: slantB, k: 0.022 }); // dij
    trunk.push({ c: R(-0.178, y * 0.027, 0.008), r: [0.03, 0.027, 0.052], k: 0.018 }); // zitbeen
    trunk.push({ c: R(-0.1, y * 0.042, 0.056), r: [0.026, 0.018, 0.018], k: 0.02 }); // heuppunt
  }
  // ---------- hals en kop ----------
  // grazen: de hals draait rond de borst naar beneden (beeld 0-1), hij plukt en kauwt (2-5) en kijkt weer op (6-7)
  const gz = graze ? [0.18, 0.72, 1, 0.97, 1, 0.98, 0.74, 0.2][Math.floor(f) & 7] * (1 - (f % 1)) + [0.72, 1, 0.97, 1, 0.98, 0.74, 0.2, 0][Math.floor(f) & 7] * (f % 1) : 0;
  const gc = Math.cos(gz * 1.95); const gs = Math.sin(gz * 1.95);
  const down = (x, z) => (gz ? [0.12 + (x - 0.12) * gc + (z - 0.026) * gs, 0.026 - (x - 0.12) * gs + (z - 0.026) * gc] : [x, z]);
  const [px, pz] = down(0.228 + (run ? 0.02 : 0), 0.196 + nod + (run ? -0.012 : 0)); // nek (achter de oren)
  const [mx, mz] = down(0.186 + (run ? 0.012 : 0), 0.118 + nod * 0.6); const mid = [mx, 0, mz];
  const [kx, kz] = down(0.17, 0.158 + nod * 0.6); const [k2x, k2z] = down(0.22 + (run ? 0.02 : 0), 0.208 + nod + (run ? -0.012 : 0)); // de kam: halverwege en achter de oren
  const [k3x, k3z] = down(0.216 + (run ? 0.02 : 0), 0.222 + nod + (run ? -0.012 : 0));
  const neck = [
    { a: R(0.12, 0, 0.026), b: R(...mid), ra: 0.064, rb: 0.044, sc: [1, 0.6, 1], k: 0.03 },
    { a: R(...mid), b: R(px, 0, pz - 0.006), ra: 0.043, rb: 0.03, sc: [1, 0.62, 1], k: 0.02 },
    { a: R(0.09, 0, 0.074), b: R(kx, 0, kz), ra: 0.02, rb: 0.018, k: 0.02 }, // kam van de hals
    { a: R(kx, 0, kz), b: R(k2x, 0, k2z), ra: 0.018, rb: 0.016, k: 0.02 },
  ];
  const ha = 0.9 + gz * 0.42 - nod * 2 + (run ? -0.24 : 0) + (idle && !die ? Math.sin(a + 0.6) * 0.03 : 0); // hoek van de kop: naar beneden
  const hd = [Math.cos(ha), -Math.sin(ha)]; const hu = [Math.sin(ha), Math.cos(ha)];
  const H = (x, y, z) => R(px + 0.012 + hd[0] * x + hu[0] * z, y, pz + 0.002 + hd[1] * x + hu[1] * z); // x = naar de neus, z = naar het voorhoofd
  const hax = [V(hd[0], 0, hd[1]), [0, 1, 0], V(hu[0], 0, hu[1])];
  const HPL = (n, q) => { const N = V(hd[0] * n[0] + hu[0] * n[2], n[1], hd[1] * n[0] + hu[1] * n[2]); const Q = H(...q); return [N[0], N[1], N[2], N[0] * Q[0] + N[1] * Q[1] + N[2] * Q[2]]; };
  const wh = C.sock || C.c;
  const skull = [
    { a: H(0, 0, 0), b: H(0.05, 0, 0.002), ra: 0.0295, rb: 0.0265, sc: [1, 0.8, 1], k: 0.014 },
    { a: H(0.05, 0, 0.003), b: H(0.124, 0, 0.0), ra: 0.0245, rb: 0.0165, sc: [1, 0.8, 1], k: 0.012 },
    { c: H(0.137, 0, -0.003), r: [0.0205, 0.0165, 0.0175], ax: hax, k: 0.01, col: C.muzzle },
    { c: H(0.136, 0, -0.019), r: [0.012, 0.0095, 0.008], ax: hax, k: 0.006, col: C.muzzle }, // onderlip
    { a: H(0.045, 0, -0.022), b: H(0.118, 0, -0.016), ra: 0.012, rb: 0.0085, k: 0.01 }, // onderkaak
  ];
  for (const y of [1, -1]) {
    skull.push({ c: H(0.026, y * 0.0125, -0.02), r: [0.029, 0.0115, 0.027], ax: hax, k: 0.01 }); // wang
    skull.push({ c: H(0.038, y * 0.0195, 0.0135), r: [0.0125, 0.0065, 0.0075], ax: hax, k: 0.007 }); // oogkas
    skull.push({ a: H(0.055, y * 0.0175, 0.004), b: H(0.105, y * 0.0125, 0.001), ra: 0.0048, rb: 0.0036, k: 0.008 }); // jukbeen
    skull.push({ c: H(0.143, y * 0.0105, 0.004), r: [0.0085, 0.006, 0.0075], ax: hax, k: 0.006, col: C.muzzle }); // neusvleugel
  }
  if (C.blaze) skull.push({ a: H(0.02, 0, 0.0245), b: H(0.125, 0, 0.0155), ra: 0.0062, rb: 0.0052, k: 0.008, col: wh }); // bles
  else if (C.star) skull.push({ c: H(0.03, 0, 0.0255), r: [0.009, 0.007, 0.005], ax: hax, k: 0.006, col: wh }); // kol
  // ---------- benen ----------
  const legs = []; const hooves = []; const tops = []; // tops = bovenarm en dij: onder een kleed
  LEGS.forEach(([lx, side, p1, p2, hind], li) => {
    let ox = 0; let oz = 0; let oa = 0; let swing = false;
    if (walk) { const u = ph + (run ? p2 : p1); [ox, oz, oa] = legAt(u, G); swing = u - Math.floor(u) >= G.D; }
    if (die) { const q = sm(dt / 0.6); ox = (hind ? -0.05 : 0.06) * q * (side > 0 ? 1 : 0.4); oz = 0.05 * q; oa = -0.5 * q; swing = true; }
    if (idle && !die && hind && side < 0) { ox = 0.03; oa = -0.42; oz = 0.004; }
    if (idle && !die && !hind && side > 0) ox = 0.012; // in rust: één achterhoef op de punt
    const sock = C.sock && (C.socks >> li) & 1 ? C.sock : null; const lc = C.leg; const low = sock || lc;
    const hx = lx + ox; const hy = side * (hind ? 0.036 : 0.034);
    const ca = Math.cos(oa); const sa = Math.sin(oa); const F = (x, z) => [hx + ca * x - sa * z, hy, oz + sa * x + ca * z];
    // de koot staat schuin: de kogel zit achter en boven de hoef; bij het neerkomen zakt hij wat door
    const load = walk && !swing ? 0.006 * Math.sin(Math.min(1, Math.max(0, (G.f - ox) / (G.f + G.b))) * Math.PI) : 0;
    const fet = oa < -0.05 || swing ? F(-0.0145, 0.043) : [hx - 0.0165 - load * 0.6, hy, oz + 0.0425 - load]; const cor = F(0.0005, 0.0225);
    if (!hind) {
      const sh = R(0.138, side * 0.04, -0.042); const el = R(0.104 + ox * 0.5, side * 0.043, -0.112 + Math.max(0, ox) * 0.12);
      const d = Math.hypot(fet[0] - el[0], fet[2] - el[2]); const len = swing ? Math.max(0.18, d * 1.002) : d * 1.002;
      const kn = ik2(el, fet, len * 0.575, len * 0.425, 1);
      const q1 = (t) => mix(el, kn, t); const cd = [fet[0] - kn[0], fet[2] - kn[2]]; const cl = Math.hypot(...cd); const bk = [cd[1] / cl * 0.0062, -cd[0] / cl * 0.0062]; // naar achter, loodrecht op de pijp
      legs.push({ a: sh, b: el, ra: 0.036, rb: 0.03, sc: [1, 0.74, 1], k: 0.02 }); tops.push(legs[legs.length - 1]); // bovenarm
      legs.push({ a: el, b: kn, ra: 0.0265, rb: 0.0135, sc: [1, 0.84, 1], k: 0.014 }); // onderarm
      const m = q1(0.3); legs.push({ c: [m[0] + 0.007, m[1] + side * 0.004, m[2]], r: [0.0165, 0.013, 0.034], k: 0.01 }); // spier vooraan
      legs.push({ c: kn, r: [0.0145, 0.0132, 0.0185], k: 0.007, col: lc }); // knie
      legs.push({ a: kn, b: fet, ra: 0.0108, rb: 0.0098, k: 0.006, col: lc });
      legs.push({ a: [kn[0] + bk[0], hy, kn[2] + bk[1]], b: [fet[0] + bk[0], hy, fet[2] + bk[1]], ra: 0.0056, rb: 0.006, k: 0.0045, col: low }); // pees
    } else {
      const hip = R(-0.132 + ox * 0.12, side * 0.04, -0.006);
      let T = fet; const d0 = Math.hypot(fet[0] - hip[0], fet[2] - hip[2]); const st = Math.max(1, d0 / ((LM + GAS) * 0.99));
      const lm = LM * st; const g = GAS * st; const J = ik2(hip, T, lm, g, 1);
      const w = [(J[0] - hip[0]) / lm, (J[2] - hip[2]) / lm]; const fe = rot2(w[0], w[1], DEL - EPS); const u = rot2(w[0], w[1], -EPS);
      const sti = [hip[0] + fe[0] * FEM * st, side * 0.05, hip[2] + fe[1] * FEM * st]; const hk = [fet[0] - u[0] * CAN * st, side * 0.038, fet[2] - u[1] * CAN * st];
      T = fet; const gm = mix(sti, hk, 0.3);
      legs.push({ a: hip, b: sti, ra: 0.045, rb: 0.03, sc: [1, 0.72, 1], k: 0.024 }); tops.push(legs[legs.length - 1]); // dijbeen
      legs.push({ a: sti, b: hk, ra: 0.0285, rb: 0.0122, sc: [1, 0.8, 1], k: 0.014 }); // schenkel
      legs.push({ c: [gm[0] - 0.009, gm[1] + side * 0.003, gm[2] - 0.004], r: [0.019, 0.0145, 0.034], ax: [[0.8, 0, -0.6], [0, 1, 0], [0.6, 0, 0.8]], k: 0.012 }); // kuitspier
      legs.push({ c: hk, r: [0.0155, 0.0125, 0.018], k: 0.008, col: lc }); // sprong
      legs.push({ a: hk, b: [hk[0] - 0.0135 - u[0] * 0.01, hk[1], hk[2] + 0.0135 - u[1] * 0.006], ra: 0.009, rb: 0.0062, k: 0.007, col: lc }); // hielbeen
      legs.push({ a: [gm[0] - 0.016, gm[1], gm[2] - 0.016], b: [hk[0] - 0.0135, hk[1], hk[2] + 0.017], ra: 0.007, rb: 0.0045, k: 0.007 }); // achillespees
      const bk = [u[1] * 0.0066, -u[0] * 0.0066];
      legs.push({ a: hk, b: fet, ra: 0.0118, rb: 0.0102, k: 0.007, col: lc });
      legs.push({ a: [hk[0] + bk[0], hk[1], hk[2] + bk[1]], b: [fet[0] + bk[0], hy, fet[2] + bk[1]], ra: 0.0058, rb: 0.0062, k: 0.0045, col: low });
    }
    legs.push({ c: fet, r: [0.0128, 0.0118, 0.0128], k: 0.006, col: low }); // kogel
    legs.push({ a: fet, b: cor, ra: 0.0098, rb: 0.0118, k: 0.006, col: low }); // koot
    if (L.armor && !L.span || L.feather) legs.push({ a: [fet[0] - 0.006, hy, fet[2] - 0.002], b: [cor[0] - 0.013, hy, cor[2] - 0.004], ra: 0.0105, rb: 0.0085, k: 0.006, col: mix(low, C.hair, sock ? 0.1 : 0.5) }); // behang (zware paarden)
    hooves.push([hx, hy, oz, oa]);
  });
  const coat = { k: 'coat', c: C.c, dap: C.dap };
  s.skin([...trunk, ...neck, ...skull, ...legs], coat, 0.02, { kc: 0.0085 });
  for (const [x, y, z, oa] of hooves) {
    const iH = s.prims.length; const hm = { k: 'plain', c: rgb(C.hoof) };
    s.frustum(x + 0.0015, y, 0.0178, 0.0128, z, z + 0.0205, hm, [1.14, 1, 1], true);
    s.frustum(x + 0.0005, y, 0.0132, 0.0122, z + 0.019, z + 0.0245, { k: 'plain', c: mix(rgb(C.hoof), [0.7, 0.62, 0.5], 0.35) }, [1.08, 1, 1], true); // kroonrand
    if (oa) poseRange(s.prims, iH, s.prims.length, rotY(-oa), s.pt([x, y, z]));
  }
  // ogen, neusgaten, mondspleet, oren
  for (const y of [1, -1]) {
    s.oell(H(0.0385, y * 0.0232, 0.013), hax, [0.0066, 0.0042, 0.0052], { k: 'plain', c: DARK, shiny: true });
    s.oell(H(0.0366, y * 0.0268, 0.0155), hax, [0.0014, 0.0012, 0.0014], { k: 'plain', c: [1, 1, 1] }, 0); // lichtje in het oog
    s.oell(H(0.1465, y * 0.0135, 0.0052), hax, [0.0042, 0.0032, 0.0034], { k: 'plain', c: [0.05, 0.03, 0.03] });
    s.cap(H(0.15, y * 0.006, -0.0115), H(0.128, y * 0.0135, -0.0125), 0.0014, { k: 'plain', c: [0.06, 0.04, 0.035] });
    const e0 = H(-0.006, y * 0.0125, 0.022); const back = run ? 0.018 : 0; const e1 = [e0[0] - 0.004 - back, y * 0.0175, e0[2] + 0.04 - back * 0.4]; const em = mix(e0, e1, 0.45);
    s.skin([{ a: e0, b: em, ra: 0.0085, rb: 0.0092, sc: [0.62, 1, 1], k: 0.006 }, { a: em, b: e1, ra: 0.0092, rb: 0.0018, sc: [0.62, 1, 1], k: 0.004 }], coat, 0.006);
    s.rcone([em[0] + 0.0042, em[1] + y * 0.0012, em[2] - 0.004], [e1[0] + 0.003, e1[1], e1[2] - 0.01], 0.0052, 0.0014, { k: 'plain', c: mix(C.c, DARK, 0.7) }, [0.5, 1, 1]);
  }
  // ---------- manen, voorlok en staart ----------
  const wind = run ? 1 : walk ? 0.3 : 0; const hairM = (d) => ({ k: 'hair', c: C.hair, d });
  const mane = []; const n = 8; let pT = null;
  for (let i = 0; i < n; i++) {
    const q = i / (n - 1); const [ux, uz] = gz ? down(0.172, 0.172) : [0.172, 0.172 + nod * 0.6]; const cz = q < 0.5 ? 0.086 + (uz - 0.086) * (q / 0.5) : uz + (k3z - uz) * ((q - 0.5) / 0.5); const cx = q < 0.5 ? 0.092 + (ux - 0.092) * (q / 0.5) : ux + (k3x - ux) * ((q - 0.5) / 0.5);
    const fl = Math.sin(a * (run ? 1 : 2) - i * 0.9); const len = 0.056 + 0.012 * ((i * 7) % 3) / 2; const w = wind * (0.026 + 0.008 * fl);
    const c = mix(C.hair, [C.hair[0] * 1.5 + 0.03, C.hair[1] * 1.45 + 0.02, C.hair[2] * 1.4 + 0.01], ((i * 5) % 4) / 5);
    const T = R(cx - 0.002, 0.0, cz + 0.009);
    const m1 = R(cx - 0.006 - w * 0.6, -0.024, cz - 0.016 + w * 0.25); const m2 = R(cx - 0.012 - w * 1.7 + ((i * 3) % 4 - 1.5) * 0.003, -0.036 - 0.004 * ((i * 5) % 3), cz - len + w * 0.9);
    mane.push({ a: T, b: m1, ra: 0.0125, rb: 0.0125, k: 0.008, col: c }, { a: m1, b: m2, ra: 0.012, rb: 0.0035, k: 0.006, col: c });
    if (i) mane.push({ a: pT, b: T, ra: 0.0125, rb: 0.0125, k: 0.008, col: c }); // de kam zelf, ook van links te zien
    pT = T;
  }
  const barded = !!(L.armor && L.plate && !L.span); // met een halsharnas zie je de manen niet
  if (!barded) s.skin(mane, hairM([0, 0.35, 1]), 0.007, { kc: 0.004 });
  s.skin([0, 1, -1].map((y) => ({ a: H(-0.01, y * 0.004, 0.027), b: H(0.032 - Math.abs(y) * 0.008, y * 0.007, 0.0265), ra: 0.007, rb: 0.0018, k: 0.004 })), hairM(hax[0]), 0.005, { kc: 0.004 });
  const tw = walk ? Math.sin(a) : idle ? Math.sin(a) * 0.7 : 0;
  const TL = run ? [[-0.198, 0.058, 0.012], [-0.24, 0.064, 0.017], [-0.3, 0.036 + tw * 0.008, 0.021], [-0.355, -0.008 + tw * 0.016, 0.016], [-0.395, -0.036 + tw * 0.02, 0.004]]
    : [[-0.196, 0.054, 0.0125], [-0.228, 0.038, 0.016], [-0.243 - wind * 0.02, -0.03, 0.022], [-0.24 - wind * 0.045 , -0.115, 0.021], [-0.232 - wind * 0.05 + tw * 0.006, -0.195, 0.005]];
  const tail = [];
  for (const [dy, dl, cc] of [[0, 1, 1], [0.011, 0.93, 1.35], [-0.011, 0.96, 0.8]]) for (let i = 0; i < TL.length - 1; i++) {
    const g = (j) => { const [x, z, r] = TL[j]; const t = j / 4; const z0 = TL[1][1]; return [R(x + (dl - 1) * 0.1 * t, dy * Math.min(1, t * 2) + tw * 0.016 * t * t, j > 1 ? z0 + (z - z0) * dl : z), r * (dy ? 0.72 : 1)]; };
    const [A, ra] = g(i); const [B, rb] = g(i + 1); tail.push({ a: A, b: B, ra, rb, k: 0.009, col: C.hair.map((v) => Math.min(1, v * cc)) });
  }
  s.skin(tail, hairM(run ? V(0.9, 0, 0.4) : [0.05, 0, 1]), 0.008, { kc: 0.004 });

  // ---------- tuig ----------
  const band = (parts, g, clip, m) => s.skin(grow(parts, g), m, 0.014, { clip, shadow: false });
  const nose = [skull[0], skull[1], skull[4]]; const face = [skull[0], skull[1], ...skull.slice(5)];
  const hb = lth;
  band(nose, 0.0022, [HPL([1, 0, 0], [0.098, 0, 0]), HPL([-1, 0, 0], [0.0885, 0, 0])], hb); // neusriem
  band(face, 0.0022, [HPL([1, 0, 0], [0.0165, 0, 0]), HPL([-1, 0, 0], [0.0085, 0, 0]), HPL([0, 0, -1], [0, 0, 0.004])], hb); // frontriem
  const bit = H(0.119, 0.0185, -0.0085);
  for (const y of [1, -1]) {
    s.cap(H(0.012, y * 0.0268, 0.0), H(0.062, y * 0.0262, -0.012), 0.0027, hb); s.cap(H(0.062, y * 0.0262, -0.012), H(0.117, y * 0.0185, -0.008), 0.0027, hb); // bakstuk
    s.cap(H(0.01, y * 0.026, 0.0), H(-0.012, y * 0.018, 0.024), 0.0028, hb);
    s.cap(H(0.004, y * 0.026, -0.006), H(0.008, y * 0.012, -0.045), 0.0022, hb); // keelriem
    s.oell(H(0.119, y * 0.0195, -0.0085), hax, [0.0068, 0.0026, 0.0068], { k: 'gold', c: rgb('#b9bec4') }); // ring van het bit
    s.oell(H(0.012, y * 0.0285, 0.0015), hax, [0.0048, 0.0024, 0.0048], brass); // rozet
  }
  if (!L.span) for (const y of [1, -1]) { // teugels: hangen met een boog naar de handen
    const A = H(0.119, y * 0.02, -0.0095); const B = L.noRider ? R(0.05, y * 0.022, 0.112) : R(0.082, y * 0.03, 0.17); /* zonder ruiter: over de zadelknop */ const M = mix(A, B, 0.5); M[2] -= 0.016; M[1] = y * (gz > 0.3 ? 0.052 : 0.034);
    s.cap(A, M, 0.0023, hb); s.cap(M, B, 0.0023, hb);
  }
  const TX = (x, d) => PL([d, 0, 0], [x, 0, 0]); const TZ = (z, d) => PL([0, 0, d], [0, 0, z]);
  const wool = (c, o) => ({ k: 'wool', c: rgb(c), ...o }); const team = L.team;
  const front = [trunk[4], trunk[0], ...trunk.filter((q, i) => i >= 6 && ((i - 6) % 5 === 0 || (i - 6) % 5 === 1)), neck[0]];
  const kit = L.kit || '';
  if (L.span) { // paard voor een strijdwagen: kort dekkleed, borstriem, jukkussen en een pluim in de teamkleur, geen zadel
    const tc = team || '#c0392b';
    band(trunk, 0.0042, [TX(0.03, 1), TX(-0.118, -1), TZ(-0.012, -1)], { k: 'gold', c: rgb('#c99a3a') });
    band(trunk, 0.0052, [TX(0.024, 1), TX(-0.112, -1), TZ(-0.004, -1)], wool(tc, { fold: 0.5 }));
    band(barrel, 0.003, [TX(0.062, 1), TX(0.046, -1)], lth);
    band(front, 0.003, [TX(0.055, -1), TZ(0.012, 1), TZ(-0.006, -1)], lth);
    s.oell(R(0.192, 0, 0.0), [V(1, 0, 0), [0, 1, 0], V(0, 0, 1)], [0.007, 0.015, 0.015], brass); // schijf op de borst
    s.skin([{ c: R(0.082, 0, 0.09), r: [0.03, 0.03, 0.016] }, { c: R(0.082, 0.034, 0.076), r: [0.026, 0.016, 0.022] }, { c: R(0.082, -0.034, 0.076), r: [0.026, 0.016, 0.022] }], leather('#5a3a1e'), 0.012); // jukkussen
    const p0 = H(-0.016, 0, 0.03);
    s.oell(p0, hax, [0.009, 0.009, 0.007], brass);
    s.skin([[0, 0], [0.008, 0.6], [-0.008, -0.6]].map(([y, q]) => ({ a: p0, b: [p0[0] - 0.012 - wind * 0.02, y * 2, p0[2] + 0.056 - Math.abs(q) * 0.012], ra: 0.005, rb: 0.0105, k: 0.006 })), { k: 'hair', c: rgb(tc), d: [0, 0, 1] }, 0.006);
  } else {
    if (team && (L.armor || kit.includes('B'))) {
      // kleed in de teamkleur: over de rug en de borst, en in plooien naar beneden met een gouden zoom
      const iC = s.prims.length; const tc = rgb(team); const long = !!L.armor; const z0 = bz - (long ? 0.128 : 0.074);
      const C0 = s.pt([0, 0, 0]); const dm = { k: 'drape', cx: C0[0], cy: C0[1], c: tc, c3: long ? mix(tc, [0.86, 0.66, 0.26], 0.8) : null, z0: s.pt([0, 0, z0])[2], fold: 0.7 };
      const sw = walk ? 0.012 * Math.sin(a * 2 + 0.6) : 0;
      s.skin([{ pl: 1, c: [-0.012, 0], z0, z1: bz + 0.012, r0: long ? 0.1 : 0.097, r1: 0.092, sq: 1, sc: [2.0, 0.86], amp: long ? 0.026 : 0.016, n: 23, ph: 0.4 + sw * 20, sh: [-wind * 0.02 - sw, 0] }], dm, 0.004, { clip: [[0, 0, 1, bz + 0.006]] });
      if (rock) poseRange(s.prims, iC, s.prims.length, rotY(-rock), s.pt([0, 0, bz]));
      band([...trunk, neck[0], ...tops], 0.0066, [TZ(-0.045, -1), PL([0.75, 0, 0.66], [0.128, 0, 0.082])], { ...dm, c3: null, z0: -9 });
      // kwasten op de hoeken
      for (const y of [1, -1]) for (const x of [0.17, -0.19]) { const q = [x - wind * 0.012, y * 0.052, z0 + 0.004]; s.rcone(q, [q[0] - wind * 0.008, q[1], q[2] - 0.022], 0.0035, 0.0062, { k: 'gold' }); }
    }
    if (barded) { // harnas: halsplaten over de kam, een hoofdplaat met een punt en een borstplaat
      const st = { k: 'steel', c: rgb('#c9ced6') }; const sd = { k: 'steel', c: rgb('#8d949d') };
      for (let i = 0; i < 6; i++) { // schuivende platen
        const t0 = 0.125 + i * 0.017; const dir = [0.62, 0, 0.78]; const P0 = (t) => [t, 0, 0.062 + (t - 0.125) * 1.15];
        band(neck, 0.006 + (i % 2) * 0.0016, [PL(dir, P0(t0 + 0.019)), PL([-dir[0], 0, -dir[2]], P0(t0 - 0.002)), PL([0.72, 0, -0.69], [0.187, 0, 0.078 + nod * 0.6])], i % 2 ? st : sd);
      }
      band([skull[0], skull[1], skull[7], skull[11]], 0.0042, [HPL([0, 0, -1], [0, 0, 0.001]), HPL([1, 0, 0], [0.122, 0, 0]), HPL([-1, 0, 0], [0.004, 0, 0])], st);
      s.rcone(H(0.03, 0, 0.03), H(0.026, 0, 0.066), 0.005, 0.0008, { k: 'gold' }); // punt op het voorhoofd
      band(front, 0.0092, [TX(0.118, -1), TZ(0.03, 1), TZ(-0.052, -1)], st);
      band(front, 0.0102, [TX(0.112, -1), TZ(0.033, 1), TZ(0.0265, -1)], { k: 'gold' }); band(front, 0.0102, [TX(0.112, -1), TZ(-0.0485, 1), TZ(-0.055, -1)], { k: 'gold' });
      s.oell(R(0.2, 0, -0.01), [V(1, 0, 0), [0, 1, 0], V(0, 0, 1)], [0.006, 0.014, 0.014], { k: 'gold' });
    }
    if (kit.includes('H') && team) { // pluim tussen de oren (flankrit)
      const p0 = H(-0.014, 0, 0.03); s.oell(p0, hax, [0.0085, 0.0085, 0.007], brass);
      s.skin([[0, 1], [0.7, 0.85], [-0.7, 0.85]].map(([y, q]) => ({ a: p0, b: [p0[0] - 0.02 - wind * 0.03, y * 0.012, p0[2] + 0.075 * q], ra: 0.0055, rb: 0.012, k: 0.007 })), { k: 'hair', c: rgb(team), d: [0.3, 0, 1] }, 0.006);
    }
    // zadeldek, met een boord; ridders en ruiters met hoefijzers krijgen een lang kleed in de teamkleur
    const pad = team || '#8a7650'; const trim = team ? '#d8b04a' : '#5a4228';
    band(trunk, 0.0036, [TX(0.066, 1), TX(-0.098, -1), TZ(-0.054, -1)], team ? { k: 'gold', c: rgb('#b98f38') } : wool(trim));
    band(trunk, 0.0046, [TX(0.059, 1), TX(-0.091, -1), TZ(-0.0465, -1)], wool(pad, { fold: 0.6 }));
    band(barrel, 0.0058, [TX(0.032, 1), TX(0.018, -1)], lth); // buikriem
    band(front, 0.0026, [TX(0.055, -1), TZ(0.013, 1), TZ(-0.0005, -1)], lth); // borstriem
    s.oell(R(0.187, 0, 0.004), [V(1, 0, 0), [0, 1, 0], V(0, 0, 1)], [0.006, 0.0085, 0.0085], brass);
    for (const y of [1, -1]) s.oell(R(0.142, y * 0.0625, 0.0065), [V(1, 0, 0), [0, 1, 0], V(0, 0, 1)], [0.007, 0.004, 0.007], brass);
    // achterriem van het zadel naar de staart
    for (const y of [1, -1]) s.cap(R(-0.075, y * 0.045, 0.072), R(-0.187, y * 0.012, 0.068), 0.0026, lth);
    band(barrel, 0.0074, [TX(0.031, 1), TX(-0.048, -1), TZ(-0.03, -1)], leather('#5d3519')); band(barrel, 0.0092, [TX(0.026, 1), TX(-0.036, -1), TZ(0.012, -1)], leather('#7a4a26')); // bladen
    // zadel: zit, boog vooraan, lepel achteraan, zweetbladen
    s.skin([
      { a: R(0.022, 0, 0.083), b: R(-0.055, 0, 0.086), ra: 0.018, rb: 0.022, sc: [1, 1.35, 1] },
      { c: R(0.034, 0, 0.097), r: [0.0115, 0.022, 0.022], ax: [V(0.94, 0, -0.34), [0, 1, 0], V(0.34, 0, 0.94)] },
      { c: R(-0.068, 0, 0.1), r: [0.0115, 0.036, 0.026], ax: [V(0.92, 0, 0.4), [0, 1, 0], V(-0.4, 0, 0.92)] },
    ], leather('#6b3f20'), 0.013);
    s.cap(R(0.042, 0, 0.112), R(0.047, 0, 0.122), 0.005, brass);
    for (const y of [1, -1]) { // stijgbeugel
      const t = R(0.016, y * 0.0765, 0.03); const b = R(0.048, y * 0.0885, -0.05); s.cap(t, b, 0.0028, lth);
      const ir = { k: 'steel', c: rgb('#a3a9b0') }; const w = 0.013; const zb = b[2] - 0.0265;
      s.cap(b, [b[0] - w, b[1], zb], 0.0024, ir); s.cap(b, [b[0] + w, b[1], zb], 0.0024, ir); s.cap([b[0] - w, b[1], zb], [b[0] + w, b[1], zb], 0.0034, ir);
    }
  }
  return { bit, bz, rock, H, hax, R, V, C, trunk, barrel, neck, skull, front, i0, band, TX, TZ, HPL, PL, wind, a, brass };
}
