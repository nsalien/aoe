// 3D-modellen van het wild in je gebied: per volk een dier dat in zijn landschap voorkomt (BEASTS in rules.js).
//   hippo   nijlpaard (Egypte)      ibex   kri-kri, steenbok (Grieken)   sika  sikahert (Yamato)     aurochs oeros (Babylon)
//   leopard Perzische luipaard      tiger  tijger (China)                bear  bruine beer (Turken)  elk     eland (Vikingen)
// Zelfde afspraken als figmodels.js: kijkt naar +x, hoeven op z = 0, 8 beelden per beweging. idle = grazen of rondkijken,
// walk = stap (diagonale paren), atk = uithalen (beeld 0 = de klap), dead = ligt op zijn zij (gedood, nog te slachten).
import { rgb } from './render3d.js';

const TAU = Math.PI * 2;
const plain = (c, shiny = false) => ({ k: 'plain', c: rgb(c), shiny });
const fur = (c) => ({ k: 'fur', c: rgb(c) });
const bristle = (c, c2, vert = false) => ({ k: 'bristle', c: rgb(c), c2: rgb(c2), vert });
// vacht met een tekening (pat: 'stripe', 'rosette', 'spots'): c = rug, c2 = buik, cd = kleur van de tekening, z0 = hoogte van de as
const pelt = (c, c2, cd, pat, z0, o = {}) => ({ k: 'pelt', c: rgb(c), c2: rgb(c2), cd: rgb(cd), pat, z0, ...o });
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const LUNGE = [0.04, 0.026, 0.008, -0.008, -0.018, -0.014, 0.008, 0.032]; // het lijf schiet naar voren
const SWIPE = [0.35, 0.1, 0, 0, 0.35, 0.8, 1, 0.75]; // klauw: hoe hoog de voorpoot geheven is
const GAPE = [0.25, 0.1, 0, 0.1, 0.45, 0.85, 1, 0.8]; // muil: hoe ver open

// hoogte van de as van het lijf: staand, of liggend (lie)
const axis = (mode, bz, lie, bob) => (mode === 'dead' ? lie : bz + bob);
// vier poten. P: { lie = hoogte van het lijf als hij ligt; { bz, xf, xh (schouder, heup), ly (breedte), st (pas), up: [voor, achter] (dikte bovenaan), j, p (knie, pijp),
// kz (hoogte van de knie, deel van bz), hk (hoe ver de hak naar achter staat), coat, leg, foot: 'hoof' | 'paw' | 'pad', fc, fr }
function legs(s, P, mode, f, dx, bob) {
  const a = (f / 8) * TAU; const walk = mode === 'walk'; const atk = mode === 'atk';
  if (mode === 'dead') { // op de zij: de poten liggen gestrekt naar één kant (+y) op de grond
    const bz = P.lie;
    for (const [hind, side] of [[false, 1], [false, -1], [true, 1], [true, -1]]) {
      const lx = hind ? P.xh : P.xf; const o = (side > 0 ? 0.045 : -0.02) * (hind ? -1 : 1); const L = P.bz;
      const j = [lx + o * 0.8, bz * 0.5 + L * 0.42, P.j + (side > 0 ? 0 : 0.012)]; const e = [lx + o * 1.7 + (hind ? 0.02 : -0.02), bz * 0.4 + L * 0.86, P.p + (side > 0 ? 0 : 0.01)];
      s.rcone([lx, bz * 0.3, bz * 0.8], j, P.up[hind ? 1 : 0] * 0.9, P.j, P.coat, [1, 1, 0.8]);
      s.rcone(j, e, P.j, P.p, P.leg);
      s.rcone(e, [e[0], e[1] + P.fr * 1.6, e[2]], P.p * 1.05, P.fr * 0.95, P.foot === 'hoof' ? plain(P.fc) : P.leg);
    }
    return;
  }
  const bz = P.bz + bob;
  for (const [hind, side, ph] of [[false, 1, 0], [false, -1, Math.PI], [true, 1, Math.PI], [true, -1, 0]]) {
    const lx = hind ? P.xh : P.xf;
    const sw = walk ? Math.sin(a + ph) : atk ? (hind ? -0.45 : 0.35) : 0;
    const up = !hind && side < 0 && atk && P.swipe ? SWIPE[f] : 0; // de klauw die uithaalt
    const lift = walk ? Math.max(0, Math.cos(a + ph)) * P.lift : 0;
    const y = side * P.ly;
    const fx = lx + sw * P.st + up * P.bz * 0.75; const fz = lift + up * P.bz * 0.95;
    const jz = P.bz * P.kz + lift * 0.7 + up * P.bz * 0.45;
    const joint = hind ? [lx - P.hk + sw * P.st * 0.55 + dx * 0.5, y, jz] : [lx + sw * P.st * 0.55 + 0.004 + dx * 0.6 + up * P.bz * 0.42, y, jz];
    s.rcone([lx + dx, y * 0.72, bz - P.up[hind ? 1 : 0] * 0.2], joint, P.up[hind ? 1 : 0], P.j, P.coat, [1, 0.72, 1]);
    const fet = [fx - 0.003, y, fz + P.fh];
    s.rcone(joint, fet, P.j, P.p, P.leg);
    if (P.foot === 'hoof') {
      s.frustum(fx + 0.002, y, P.fr * 1.02, P.p * 1.02, fz + P.fr * 1.5, fz + P.fh + 0.004, P.leg, [1.1, 1, 1]); // koot
      for (const t of [1, -1]) s.frustum(fx + 0.006, y + t * P.fr * 0.47, P.fr * 0.74, P.fr * 0.56, fz, fz + P.fr * 1.65, plain(P.fc), [1.5, 0.8, 1], true); // gespleten hoef
    } else {
      s.ell(fx + P.fr * 0.35, y, fz + P.fr * 0.62, P.fr * 1.25, P.fr * 0.95, P.fr * 0.62, P.leg); // poot
      for (const t of [-0.55, 0, 0.55]) {
        s.ell(fx + P.fr * 1.2, y + t * P.fr, fz + P.fr * 0.45, P.fr * 0.42, P.fr * 0.34, P.fr * 0.4, P.leg); // tenen
        if (P.fc) s.cap([fx + P.fr * 1.5, y + t * P.fr, fz + P.fr * 0.42], [fx + P.fr * 1.85, y + t * P.fr, fz + P.fr * 0.2], P.claw || 0.003, plain(P.fc, true)); // klauwen
      }
    }
  }
}

// een eigen assenstelsel voor de kop: H = nekwervel, th = hoek (0 = recht vooruit, + = omlaag)
function headAt(H, th) {
  const d = [Math.cos(th), 0, -Math.sin(th)]; const up = [Math.sin(th), 0, Math.cos(th)];
  return { AX: [d, [0, 1, 0], up], P: (kd, ku, y = 0) => [H[0] + d[0] * kd + up[0] * ku, H[1] + y, H[2] + d[2] * kd + up[2] * ku], d, up };
}

// een gebogen hoorn door punten (in het stelsel van de kop), dunner naar de punt, met ribbels (rings)
function horn(s, h, pts, r0, r1, mat, rings = 0, ringMat = null, tipMat = null) {
  if (pts.length > 2) { // vloeiend door de punten (Catmull-Rom)
    const q = []; const m = pts.length - 1; const at = (i) => pts[Math.max(0, Math.min(m, i))];
    for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) {
      const t = k / 3; const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      q.push([0, 1, 2].map((x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t * t * t)));
    }
    pts = [...q, pts[m]];
  }
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) s.rcone(h.P(...pts[i]), h.P(...pts[i + 1]), r0 + ((r1 - r0) * i) / n, r0 + ((r1 - r0) * (i + 1)) / n, tipMat && i >= n * 0.66 ? tipMat : mat);
  for (let k = 1; k <= rings; k++) {
    const q = (k / (rings + 1.5)) * n; const i = Math.min(n - 1, Math.floor(q));
    const r = (r0 + ((r1 - r0) * q) / n) * 1.2;
    s.ell(...lerp(h.P(...pts[i]), h.P(...pts[i + 1]), q - i), r, r, r * 0.75, ringMat || mat);
  }
}

const eyes = (s, h, kd, ku, y, r = 0.007) => { for (const t of [1, -1]) s.ell(...h.P(kd, ku, t * y), r, r * 0.8, r, plain('#0d0907', true)); };
const ear = (s, h, a, b, r, mat, inner) => { for (const t of [1, -1]) {
  const p = h.P(a[0], a[1], t * a[2]); const q = h.P(b[0], b[1], t * b[2]);
  s.rcone(p, q, r, r * 0.35, mat, [0.6, 1, 1]);
  if (inner) s.rcone(lerp(p, q, 0.15), lerp(p, q, 0.75), r * 0.72, r * 0.25, plain(inner), [1.05, 0.8, 1]);
} };

// ---------- Grieken: kri-kri, de steenbok van Kreta ----------
function ibex(s, mode, f) {
  const a = (f / 8) * TAU; const walk = mode === 'walk'; const atk = mode === 'atk';
  const bob = walk ? Math.abs(Math.sin(a)) * 0.01 : 0; const dx = atk ? LUNGE[f] * 1.2 : 0;
  const D = mode === 'dead'; const bz = axis(mode, 0.232, 0.06, bob); const coat = pelt('#8d6840', '#d8c6a4', '#3a2817', null, 0.232); const dark = fur('#3d2a1a'); const leg = bristle('#5a412a', '#a58a66', true);
  legs(s, { bz: 0.232, lie: 0.06, xf: 0.09, xh: -0.095, ly: 0.04, st: 0.055, up: [0.046, 0.054], j: 0.0165, p: 0.0115, kz: 0.46, hk: 0.03, lift: 0.032, fh: 0.034, coat, leg, foot: 'hoof', fc: '#1d1510', fr: 0.0115 }, mode, f, dx, bob);
  s.rcone([-0.095 + dx, 0, bz + 0.004], [0.075 + dx, 0, bz + 0.002], 0.069, 0.074, coat, [1, 0.82, 1]);
  s.ell(-0.01 + dx, 0, bz - 0.02, 0.1, 0.062, 0.06, coat);
  s.ell(0.1 + dx, 0, bz - 0.012, 0.04, 0.05, 0.062, dark); // donkere borst
  s.rcone([-0.14 + dx, 0, bz + 0.064], [0.09 + dx, 0, bz + 0.068], 0.01, 0.012, dark); // aalstreep
  s.rcone([0.075 + dx, 0.0, bz + 0.05], [0.07 + dx, 0.0, bz - 0.03], 0.02, 0.012, dark, [0.8, 3.0, 1]); // schouderband
  const th = D ? 0.12 : atk ? [0.95, 0.7, 0.4, 0.3, 0.45, 0.8, 1.15, 1.15][f] : walk ? 0.42 + Math.sin(a * 2) * 0.04 : 0.5 + Math.sin(a) * 0.09;
  const H = D ? [0.18, 0.02, 0.046] : atk ? [0.168 + dx * 1.4, 0, bz + 0.085] : [0.158 + dx, 0, bz + 0.122 + (walk ? 0 : Math.sin(a) * 0.006)];
  s.rcone([0.085 + dx, 0, bz + 0.028], H, 0.056, 0.036, coat, [1, 0.78, 1]);
  const h = headAt(H, th);
  s.rcone(h.P(0, 0), h.P(0.098, -0.01), 0.037, 0.0175, coat, [1, 0.8, 1]);
  s.oell(h.P(0.03, 0.012), h.AX, [0.034, 0.029, 0.026], coat);
  s.oell(h.P(0.055, 0.02), h.AX, [0.045, 0.009, 0.01], dark); // donkere bles
  s.oell(h.P(0.104, -0.012), h.AX, [0.014, 0.014, 0.015], fur('#d9c6a4')); // lichte snuit
  s.oell(h.P(0.115, -0.006), h.AX, [0.006, 0.01, 0.006], plain('#2a1c14'));
  if (!D) s.rcone(h.P(0.078, -0.028), [h.P(0.07, -0.03)[0], 0, h.P(0.07, -0.03)[2] - 0.055], 0.013, 0.0035, dark); // sik
  eyes(s, h, 0.042, 0.016, 0.027, 0.006);
  ear(s, h, [0.004, 0.012, 0.028], [-0.022, 0.012, 0.066], 0.011, coat, '#7a5a40');
  // machtige hoorns: een grote boog omhoog en naar achter, met knobbels
  const hm = plain('#6b5a46'); const hr = plain('#4c3e30');
  for (const t of [1, -1]) horn(s, h, [[0.016, 0.026, t * 0.013], [-0.002, 0.082, t * 0.022], [-0.045, 0.128, t * 0.033], [-0.102, 0.142, t * 0.044], [-0.155, 0.12, t * 0.052], [-0.184, 0.078, t * 0.055]], 0.0165, 0.004, hm, 8, hr);
  s.rcone([-0.16 + dx, 0, bz + 0.045], [-0.182 + dx, 0, bz + 0.058], 0.014, 0.007, dark); // staartje omhoog
}

// ---------- Yamato: sikahert ----------
function sika(s, mode, f) {
  const a = (f / 8) * TAU; const walk = mode === 'walk'; const atk = mode === 'atk';
  const bob = walk ? Math.abs(Math.sin(a)) * 0.012 : 0; const dx = atk ? LUNGE[f] * 1.2 : 0;
  const D = mode === 'dead'; const bz = axis(mode, 0.268, 0.057, bob); const coat = pelt('#84451f', '#dcc9a8', '#eadfc6', 'spots', 0.268); const neckM = pelt('#7f4524', '#cdb08a', '#000000', null, 0.268); const leg = fur('#8a5632');
  legs(s, { bz: 0.268, lie: 0.057, xf: 0.092, xh: -0.098, ly: 0.037, st: 0.062, up: [0.044, 0.055], j: 0.0145, p: 0.0095, kz: 0.48, hk: 0.034, lift: 0.036, fh: 0.034, coat, leg, foot: 'hoof', fc: '#1a120d', fr: 0.0102 }, mode, f, dx, bob);
  s.rcone([-0.1 + dx, 0, bz + 0.008], [0.078 + dx, 0, bz], 0.066, 0.068, coat, [1, 0.8, 1]);
  s.ell(-0.01 + dx, 0, bz - 0.016, 0.1, 0.058, 0.057, coat);
  s.ell(-0.152 + dx, 0, bz + 0.01, 0.024, 0.042, 0.048, fur('#fbf5e8')); // witte spiegel
  s.rcone([-0.166 + dx, 0, bz + 0.044], [-0.186 + dx, 0, bz + 0.0], 0.012, 0.01, fur('#fbf5e8'));
  s.rcone([-0.13 + dx, 0, bz + 0.068], [0.08 + dx, 0, bz + 0.064], 0.007, 0.007, fur('#4f2a14')); // rugstreep
  const th = D ? 0.12 : atk ? [1.15, 0.85, 0.5, 0.35, 0.5, 0.9, 1.25, 1.25][f] : walk ? 0.4 + Math.sin(a * 2) * 0.04 : 0.38 + Math.sin(a) * 0.1;
  const H = D ? [0.205, 0.02, 0.042] : atk ? [0.178 + dx * 1.4, 0, bz + 0.075] : [0.162 + dx, 0, bz + 0.158 + (walk ? 0 : Math.sin(a) * 0.006)];
  s.rcone([0.09 + dx, 0, bz + 0.022], H, 0.053, 0.029, neckM, [1, 0.78, 1]);
  s.rcone([0.112 + dx, 0, bz + 0.0], lerp([0.09 + dx, 0, bz + 0.022], H, 0.7), 0.036, 0.026, bristle('#6a3a1e', '#b08a60'), [1, 0.8, 1]); // kraag
  const h = headAt(H, th);
  s.rcone(h.P(0, 0), h.P(0.1, -0.01), 0.032, 0.0145, neckM, [1, 0.8, 1]);
  s.oell(h.P(0.102, -0.012), h.AX, [0.013, 0.013, 0.013], fur('#e2d2b4'));
  s.oell(h.P(0.114, -0.006), h.AX, [0.006, 0.0085, 0.007], plain('#17100c', true));
  eyes(s, h, 0.042, 0.013, 0.0245, 0.0068);
  ear(s, h, [-0.002, 0.012, 0.024], [-0.022, 0.034, 0.07], 0.0135, neckM, '#e6d0b0');
  // gewei: een stang met drie zijtakken
  const am = plain('#b89a6c'); const tip = plain('#efe2c4');
  for (const t of [1, -1]) {
    const B = [[0.006, 0.024, t * 0.014], [-0.018, 0.076, t * 0.046], [-0.034, 0.136, t * 0.068], [-0.018, 0.198, t * 0.072]];
    horn(s, h, B, 0.0085, 0.0045, am);
    s.rcone(h.P(0.0, 0.042, t * 0.022), h.P(0.05, 0.078, t * 0.034), 0.0065, 0.003, am); s.ell(...h.P(0.052, 0.08, t * 0.034), 0.0038, 0.0038, 0.0045, tip);
    s.rcone(h.P(-0.026, 0.104, t * 0.057), h.P(0.028, 0.142, t * 0.068), 0.0062, 0.003, am); s.ell(...h.P(0.03, 0.144, t * 0.068), 0.0036, 0.0036, 0.0045, tip);
    s.rcone(h.P(-0.032, 0.142, t * 0.069), h.P(-0.07, 0.19, t * 0.088), 0.0058, 0.0028, am); s.ell(...h.P(-0.072, 0.192, t * 0.089), 0.0034, 0.0034, 0.0045, tip);
    s.ell(...h.P(-0.017, 0.2, t * 0.072), 0.0042, 0.0042, 0.005, tip);
  }
}

// ---------- Babylon: oeros ----------
function aurochs(s, mode, f) {
  const a = (f / 8) * TAU; const walk = mode === 'walk'; const atk = mode === 'atk';
  const bob = walk ? Math.abs(Math.sin(a)) * 0.01 : 0; const dx = atk ? LUNGE[f] * 1.25 : 0;
  const D = mode === 'dead'; const bz = axis(mode, 0.272, 0.092, bob); const coat = pelt('#3a2519', '#5a3c28', '#000000', null, 0.272); const dark = fur('#22150e'); const leg = fur('#2a1a11');
  legs(s, { bz: 0.272, lie: 0.092, xf: 0.115, xh: -0.13, ly: 0.056, st: 0.055, up: [0.07, 0.078], j: 0.0235, p: 0.0165, kz: 0.42, hk: 0.03, lift: 0.03, fh: 0.036, coat, leg, foot: 'hoof', fc: '#120c08', fr: 0.0165 }, mode, f, dx, bob);
  s.rcone([-0.135 + dx, 0, bz + 0.004], [0.1 + dx, 0, bz + 0.01], 0.092, 0.108, coat, [1, 0.82, 1]);
  s.ell(-0.02 + dx, 0, bz - 0.03, 0.14, 0.086, 0.084, coat);
  s.ell(0.085 + dx, 0, bz + 0.068, 0.085, 0.056, 0.06, coat); // schoft
  s.rcone([-0.18 + dx, 0, bz + 0.082], [0.08 + dx, 0, bz + 0.122], 0.009, 0.01, fur('#8f7048')); // lichte rugstreep
  const th = D ? 0.1 : atk ? [0.75, 0.6, 0.55, 0.65, 0.95, 1.25, 1.35, 1.1][f] : walk ? 0.72 + Math.sin(a * 2) * 0.03 : 0.95 + Math.sin(a) * 0.08;
  const H = D ? [0.22, 0.02, 0.068] : [0.215 + dx * 1.3, 0, bz + (atk ? 0.045 : 0.07)];
  s.rcone([0.1 + dx, 0, bz + 0.03], H, 0.098, 0.062, dark, [1, 0.76, 1]);
  if (!D) s.rcone([0.13 + dx, 0, bz - 0.06], [0.215 + dx, 0, bz + 0.005], 0.026, 0.02, dark, [1, 0.6, 1.2]); // kossem
  const h = headAt(H, th);
  s.rcone(h.P(0, 0), h.P(0.138, -0.012), 0.057, 0.031, coat, [1, 0.84, 1]);
  s.oell(h.P(0.035, 0.024), h.AX, [0.05, 0.047, 0.032], bristle('#2a1a11', '#6a4a30')); // krullen op het voorhoofd
  s.oell(h.P(0.142, -0.012), h.AX, [0.022, 0.031, 0.03], fur('#dccbab')); // witte muil
  s.oell(h.P(0.157, -0.008), h.AX, [0.012, 0.025, 0.021], plain('#1a1210', true));
  for (const t of [1, -1]) s.oell(h.P(0.168, -0.004, t * 0.012), h.AX, [0.003, 0.005, 0.005], plain('#4a2c26'));
  eyes(s, h, 0.07, 0.024, 0.046, 0.0085);
  ear(s, h, [0.012, 0.004, 0.052], [-0.012, -0.006, 0.112], 0.016, coat, '#6a4838');
  for (const t of [1, -1]) {
    horn(s, h, [[0.018, 0.034, t * 0.034], [0.016, 0.05, t * 0.085], [0.03, 0.078, t * 0.128], [0.075, 0.108, t * 0.134], [0.118, 0.128, t * 0.108]], 0.0185, 0.0035, plain('#cbbd9c'), 0, null, plain('#241a14', true)); // zwarte punten
  }
  const tw = walk ? Math.sin(a) * 0.02 : Math.sin(a) * 0.012;
  const tz = D ? [-0.3, 0.02, 0.012] : [-0.245 + dx, tw, bz - 0.1];
  s.rcone([-0.222 + dx, 0, bz + (D ? 0 : 0.055)], tz, 0.013, 0.0075, coat);
  if (D) s.ell(-0.325, 0.025, 0.013, 0.032, 0.013, 0.012, dark); else s.ell(-0.246 + dx, tw * 1.1, bz - 0.13, 0.013, 0.013, 0.032, dark);
}

// ---------- Egypte: nijlpaard ----------
function hippo(s, mode, f) {
  const a = (f / 8) * TAU; const walk = mode === 'walk'; const atk = mode === 'atk';
  const bob = walk ? Math.abs(Math.sin(a)) * 0.006 : 0; const dx = atk ? LUNGE[f] : 0;
  const D = mode === 'dead'; const bz = axis(mode, 0.196, 0.105, bob); const skin = { k: 'hide', c: rgb('#8f7a80') }; const pink = { k: 'hide', c: rgb('#c48f8a') }; const dark = { k: 'hide', c: rgb('#6f5c63') };
  legs(s, { bz: 0.196, lie: 0.105, xf: 0.115, xh: -0.135, ly: 0.07, st: 0.04, up: [0.07, 0.076], j: 0.037, p: 0.031, kz: 0.4, hk: 0.008, lift: 0.02, fh: 0.036, coat: skin, leg: dark, foot: 'pad', fr: 0.03, claw: 0.004, fc: '#d8c4b4' }, mode, f, dx, bob);
  s.rcone([-0.14 + dx, 0, bz + 0.012], [0.09 + dx, 0, bz + 0.012], 0.122, 0.116, skin, [1, 0.96, 1]);
  s.ell(-0.03 + dx, 0, bz - 0.032, 0.18, 0.124, 0.1, pink); // roze buik
  s.ell(-0.03 + dx, 0, bz + 0.03, 0.185, 0.116, 0.104, skin);
  const op = atk ? GAPE[f] : mode === 'idle' && f >= 5 ? 0.12 : 0;
  const th = D ? 0.02 : (walk ? 0.32 + Math.sin(a * 2) * 0.02 : 0.42 + Math.sin(a) * 0.04) - op * 0.62;
  const H = [0.185 + dx * 1.3, 0, (D ? 0.082 : bz + 0.045) + op * 0.012];
  s.rcone([0.09 + dx, 0, bz + 0.012], H, 0.113, 0.086, skin, [1, 0.94, 1]);
  if (!D) s.rcone([0.1 + dx, 0, bz - 0.05], [0.18 + dx, 0, bz - 0.022], 0.066, 0.05, pink, [1, 1, 0.8]); // keelplooi
  const h = headAt(H, th); const g = headAt([H[0], 0, H[2] - 0.018], th + op * 0.95);
  // bovenkop: schedel, versmalling en een brede, stompe snuit
  s.rcone(h.P(0.01, 0.004), h.P(0.13, -0.004), 0.074, 0.052, skin, [1, 0.94, 1]);
  s.oell(h.P(0.168, 0.0), h.AX, [0.058, 0.082, 0.046], skin);
  s.oell(h.P(0.18, -0.018), h.AX, [0.05, 0.08, 0.032], pink);
  for (const t of [1, -1]) {
    s.oell(h.P(0.186, 0.036, t * 0.034), h.AX, [0.02, 0.018, 0.015], skin); s.oell(h.P(0.199, 0.045, t * 0.034), h.AX, [0.007, 0.007, 0.006], plain('#2a1c1e')); // neusgaten
    s.ell(...h.P(0.052, 0.062, t * 0.04), 0.021, 0.018, 0.02, skin); s.ell(...h.P(0.063, 0.069, t * 0.05), 0.0095, 0.0075, 0.009, plain('#120c0a', true)); // ogen op bulten
    s.rcone(h.P(0.0, 0.062, t * 0.05), h.P(-0.012, 0.096, t * 0.062), 0.0145, 0.008, skin, [0.6, 1, 1]); s.ell(...h.P(-0.002, 0.084, t * 0.059), 0.007, 0.009, 0.011, pink);
    if (op > 0.05) { // slagtanden boven en onder
      s.rcone(h.P(0.19, -0.03, t * 0.05), h.P(0.196, -0.064, t * 0.05), 0.0085, 0.004, plain('#f3ead2', true));
      s.rcone(g.P(0.168, -0.012, t * 0.052), g.P(0.176, 0.05, t * 0.056), 0.012, 0.005, plain('#f6eed8', true));
      s.rcone(g.P(0.182, -0.012, t * 0.018), g.P(0.206, 0.022, t * 0.018), 0.0075, 0.004, plain('#f3ead2', true));
    }
  }
  // onderkaak, met de binnenkant van de muil
  s.rcone(g.P(0.03, -0.034), g.P(0.14, -0.036), 0.046, 0.032, skin, [1, 1.05, 0.9]);
  s.oell(g.P(0.156, -0.036), g.AX, [0.052, 0.07, 0.027], pink);
  if (op > 0.05) { s.oell(g.P(0.12, -0.018), g.AX, [0.078, 0.054, 0.016], plain('#d2777a')); s.oell(h.P(0.13, -0.032), h.AX, [0.066, 0.056, 0.012], plain('#b8585e')); }
  s.rcone([-0.262 + dx, 0, bz + 0.05], [-0.275 + dx, 0, bz - 0.02], 0.014, 0.008, dark, [0.7, 1, 1]);
}

// ---------- katachtigen (luipaard en tijger) ----------
function cat(s, C, mode, f) {
  const a = (f / 8) * TAU; const walk = mode === 'walk'; const atk = mode === 'atk'; const k = C.k;
  const bob = walk ? Math.abs(Math.sin(a)) * 0.008 : 0; const dx = atk ? LUNGE[f] * 1.3 : 0;
  const D = mode === 'dead'; const bz = axis(mode, C.bz, 0.055 * k, bob); const { coat, leg, pale } = C;
  legs(s, { bz: C.bz, lie: 0.055 * k, xf: 0.108 * k, xh: -0.115 * k, ly: 0.042 * k, st: 0.066 * k, up: [0.05 * k, 0.057 * k], j: 0.021 * k, p: 0.0165 * k, kz: 0.46, hk: 0.03 * k, lift: 0.03, fh: 0.022, coat, leg, foot: 'paw', fc: atk ? '#efe6d2' : null, fr: 0.0205 * k, swipe: true }, mode, f, dx, bob);
  s.rcone([-0.115 * k + dx, 0, bz + 0.004], [0.095 * k + dx, 0, bz + 0.002], 0.062 * k, 0.068 * k, coat, [1, 0.82, 1]);
  s.ell(-0.01 + dx, 0, bz - 0.012, 0.13 * k, 0.05 * k, 0.05 * k, coat);
  s.ell(0.085 * k + dx, 0, bz + 0.034 * k, 0.05 * k, 0.04 * k, 0.04 * k, coat); // schouderbladen
  s.ell(0.0 + dx, 0, bz - 0.05 * k, 0.11 * k, 0.032 * k, 0.017 * k, pale); // lichte buik
  const op = atk ? GAPE[f] * 0.75 : 0;
  const th = (D ? 0.05 : atk ? 0.12 : walk ? 0.34 : 0.3 + Math.sin(a) * 0.09) - op * 0.25;
  const H = D ? [0.176 * k, 0.012, 0.048 * k] : [0.172 * k + dx * 1.4, 0, bz + (atk ? 0.05 : 0.058 + (walk ? Math.sin(a * 2) * 0.004 : 0)) * k];
  s.rcone([0.09 * k + dx, 0, bz + 0.018 * k], H, 0.06 * k, 0.043 * k, coat, [1, 0.84, 1]);
  const h = headAt(H, th); const q = (x) => x * k; const P = (x, z, y = 0) => h.P(q(x), q(z), q(y));
  const O = (x, z, y, r, m) => s.oell(P(x, z, y), h.AX, r.map(q), m);
  O(0.03, 0.006, 0, [0.052, 0.046, 0.043], C.head || coat);
  O(0.072, -0.012, 0, [0.03, 0.027, 0.022], C.head || coat); // neusrug
  for (const t of [1, -1]) {
    O(0.084, -0.022, t * 0.0125, [0.018, 0.0165, 0.0145], pale); // snorkussens
    O(0.036, -0.02, t * 0.033, [0.024, 0.0145, 0.019], pale); // wangen
    if (C.ruff) { O(0.018, -0.012, t * 0.044, [0.024, 0.012, 0.034], pale); O(0.02, 0.0, t * 0.05, [0.009, 0.006, 0.026], plain('#1f140d')); }
    O(0.068, 0.0175, t * 0.0235, [0.0075, 0.0068, 0.0065], plain('#e6b93a', true)); O(0.0735, 0.0178, t * 0.0255, [0.0035, 0.0036, 0.0042], plain('#0b0806', true)); // gele ogen
    O(0.066, 0.03, t * 0.022, [0.009, 0.007, 0.0035], pale); // lichte wenkbrauw
    O(0.004, 0.045, t * 0.031, [0.0085, 0.0145, 0.017], C.head || coat); O(0.0, 0.047, t * 0.033, [0.0065, 0.0125, 0.0145], plain('#1c130d')); O(0.0105, 0.044, t * 0.031, [0.004, 0.009, 0.0115], fur('#e9d8bd'));
    for (let i = 0; i < 2; i++) s.cap(P(0.094, -0.022 - i * 0.006, t * 0.022), P(0.09, -0.02 - i * 0.012, t * 0.056), 0.0011, plain('#f7f3ea')); // snorharen
  }
  O(0.099, -0.008, 0, [0.0085, 0.0105, 0.007], plain('#b5635a')); // neus
  const g = headAt(P(0.03, -0.026), th + op * 0.9);
  s.oell(g.P(q(0.04), q(-0.008)), g.AX, [0.033, 0.02, 0.011].map(q), pale); // onderkaak
  if (op > 0.05) {
    O(0.07, -0.03, 0, [0.024, 0.016, 0.006], plain('#7a2226'));
    for (const t of [1, -1]) { s.rcone(P(0.092, -0.03, t * 0.011), P(0.092, -0.05, t * 0.011), q(0.0042), q(0.0015), plain('#fbf6e8', true)); s.rcone(g.P(q(0.064), 0, t * q(0.01)), g.P(q(0.066), q(0.016), t * q(0.01)), q(0.0035), q(0.0014), plain('#fbf6e8', true)); }
  }
  // lange staart: een zwierige bocht, de punt krult omhoog
  const w = Math.sin(a) * 0.02; const T = [[-0.17, 0, 0.022], [-0.235, w * 0.3, -0.03], [-0.29, w * 0.8, -0.055], [-0.345, w * 1.4, -0.03], [-0.372, w * 2, 0.022]].map(([x, y, z], i) => (D ? [x * k, i * 0.02 * k, Math.max(0.017 * k, bz * (1 - i * 0.4))] : [x * k + dx, y, bz + z * k]));
  for (let i = 0; i < 4; i++) s.rcone(T[i], T[i + 1], (0.0165 - i * 0.0014) * k, (0.0151 - i * 0.0014) * k, C.tail || coat);
  for (let i = 0; i < 4; i++) s.ell(...lerp(T[i], T[i + 1], 0.55), 0.0162 * k, 0.0162 * k, 0.0135 * k, plain('#1c130d')); // ringen
  s.ell(...T[4], 0.0135 * k, 0.0135 * k, 0.016 * k, plain('#17100b'));
}
const leopard = (s, mode, f) => cat(s, {
  k: 1, bz: 0.188, coat: pelt('#c0904a', '#e9d9b6', '#1f140c', 'rosette', 0.188), leg: pelt('#c4965a', '#f0dfba', '#2a1b10', 'dots', 0.188),
  head: pelt('#c0924e', '#efdcb4', '#2a1b10', 'dots', 0.24, { cell: 0.021 }), pale: fur('#f6ecd6'), tail: pelt('#c4985a', '#f0dfba', '#1f140c', 'dots', 0.188),
}, mode, f);
const tiger = (s, mode, f) => cat(s, {
  k: 1.17, bz: 0.214, coat: pelt('#c4691c', '#f0dfc2', '#17100b', 'stripe', 0.214), leg: pelt('#c87426', '#f6e2c0', '#1d140e', 'stripe', 0.214, { vert: true }),
  head: pelt('#c66d1e', '#f3d9b0', '#17100b', 'stripe', 0.28, { cell: 0.03 }), pale: fur('#fbf3e2'), tail: pelt('#c87026', '#f6e2c0', '#17100b', 'stripe', 0.214), ruff: true,
}, mode, f);

// ---------- Turken: bruine beer uit Anatolië ----------
function bear(s, mode, f) {
  const a = (f / 8) * TAU; const walk = mode === 'walk'; const atk = mode === 'atk';
  const bob = walk ? Math.abs(Math.sin(a)) * 0.01 : 0; const dx = atk ? LUNGE[f] * 1.1 : 0;
  const D = mode === 'dead'; const bz = axis(mode, 0.222, 0.092, bob); const coat = bristle('#5b371d', '#8f6238'); const light = bristle('#6b4325', '#9d7044'); const leg = bristle('#3f2615', '#7a5434', true);
  legs(s, { bz: 0.222, lie: 0.092, xf: 0.105, xh: -0.115, ly: 0.06, st: 0.052, up: [0.07, 0.08], j: 0.036, p: 0.029, kz: 0.42, hk: 0.012, lift: 0.026, fh: 0.028, coat, leg, foot: 'paw', fc: '#e2d4b4', fr: 0.0285, claw: 0.0036, swipe: true }, mode, f, dx, bob);
  s.rcone([-0.12 + dx, 0, bz + 0.012], [0.08 + dx, 0, bz + 0.006], 0.108, 0.1, coat, [1, 0.88, 1]);
  s.ell(-0.03 + dx, 0, bz - 0.022, 0.14, 0.096, 0.094, coat);
  s.ell(0.062 + dx, 0, bz + 0.05, 0.1, 0.072, 0.072, coat); // bult op de schouders
  const op = atk ? GAPE[f] * 0.7 : 0;
  const th = (D ? 0.04 : atk ? 0.18 : walk ? 0.42 + Math.sin(a * 2) * 0.03 : 0.72 + Math.sin(a) * 0.12) - op * 0.2;
  const H = D ? [0.19, 0.01, 0.064] : [0.186 + dx * 1.3, 0, bz + (atk ? 0.062 : walk ? 0.05 : 0.034)];
  s.rcone([0.085 + dx, 0, bz + 0.022], H, 0.094, 0.066, coat, [1, 0.88, 1]);
  const h = headAt(H, th); const O = (x, z, y, r, m) => s.oell(h.P(x, z, y), h.AX, r, m);
  O(0.03, 0.006, 0, [0.066, 0.063, 0.058], coat);
  O(0.03, 0.03, 0, [0.044, 0.044, 0.034], light);
  s.rcone(h.P(0.07, -0.01), h.P(0.128, -0.014), 0.036, 0.0235, fur('#c79a66'), [1, 0.92, 1]); // lange snuit
  O(0.146, -0.004, 0, [0.0125, 0.0155, 0.012], plain('#15100d', true));
  for (const t of [1, -1]) { O(0.0, 0.054, t * 0.048, [0.013, 0.021, 0.022], coat); O(0.0095, 0.055, t * 0.049, [0.0065, 0.013, 0.014], fur('#3a2414')); }
  eyes(s, h, 0.082, 0.021, 0.027, 0.0068);
  const g = headAt(h.P(0.06, -0.03), th + op * 0.85);
  s.rcone(g.P(0, 0), g.P(0.06, -0.004), 0.024, 0.0165, fur('#a87a4a'), [1, 0.95, 0.8]);
  if (op > 0.05) { O(0.1, -0.034, 0, [0.03, 0.017, 0.006], plain('#8a2a2c')); for (const t of [1, -1]) { s.rcone(h.P(0.126, -0.03, t * 0.013), h.P(0.126, -0.052, t * 0.013), 0.0048, 0.0018, plain('#f8f1de', true)); s.rcone(g.P(0.062, 0.006, t * 0.011), g.P(0.064, 0.026, t * 0.011), 0.0042, 0.0016, plain('#f8f1de', true)); } }
  s.ell(-0.222 + dx, 0, bz + 0.03, 0.02, 0.02, 0.019, coat);
}

// ---------- Vikingen: eland ----------
function elk(s, mode, f) {
  const a = (f / 8) * TAU; const walk = mode === 'walk'; const atk = mode === 'atk';
  const bob = walk ? Math.abs(Math.sin(a)) * 0.012 : 0; const dx = atk ? LUNGE[f] * 1.2 : 0;
  const D = mode === 'dead'; const bz = axis(mode, 0.352, 0.078, bob); const coat = pelt('#4a3222', '#6e5038', '#000000', null, 0.352); const dark = fur('#2b1c13'); const leg = fur('#a59480');
  legs(s, { bz: 0.352, lie: 0.078, xf: 0.115, xh: -0.12, ly: 0.05, st: 0.075, up: [0.064, 0.072], j: 0.021, p: 0.0135, kz: 0.48, hk: 0.036, lift: 0.042, fh: 0.04, coat, leg, foot: 'hoof', fc: '#15100c', fr: 0.0148 }, mode, f, dx, bob);
  s.rcone([-0.125 + dx, 0, bz + 0.0], [0.1 + dx, 0, bz + 0.012], 0.08, 0.098, coat, [1, 0.8, 1]);
  s.ell(-0.01 + dx, 0, bz - 0.022, 0.12, 0.074, 0.074, coat);
  s.ell(0.085 + dx, 0, bz + 0.062, 0.1, 0.05, 0.06, coat); // hoge schoft
  const th = D ? 0.1 : atk ? [1.15, 0.9, 0.6, 0.5, 0.65, 1.0, 1.3, 1.3][f] : walk ? 0.6 + Math.sin(a * 2) * 0.03 : 0.62 + Math.sin(a) * 0.1;
  const H = D ? [0.24, 0.02, 0.064] : atk ? [0.225 + dx * 1.3, 0, bz + 0.05] : [0.215 + dx, 0, bz + 0.122 + (walk ? 0 : Math.sin(a) * 0.006)];
  s.rcone([0.1 + dx, 0, bz + 0.035], H, 0.084, 0.048, dark, [1, 0.74, 1]);
  const h = headAt(H, th);
  s.rcone(h.P(0, 0), h.P(0.13, -0.004), 0.045, 0.028, coat, [1, 0.78, 1]);
  s.oell(h.P(0.15, -0.012), h.AX, [0.038, 0.027, 0.034], fur('#6b523c')); // hangende bovenlip
  s.oell(h.P(0.135, -0.04), h.AX, [0.03, 0.018, 0.013], fur('#8a7258'));
  for (const t of [1, -1]) s.oell(h.P(0.174, 0.0, t * 0.017), h.AX, [0.008, 0.006, 0.009], plain('#140e0a'));
  if (!D) s.rcone(h.P(0.045, -0.046), [h.P(0.045, 0)[0], 0, h.P(0.045, -0.046)[2] - 0.062], 0.017, 0.008, dark, [1, 0.7, 1]); // kinbel
  eyes(s, h, 0.055, 0.02, 0.0345, 0.0074);
  ear(s, h, [-0.004, 0.014, 0.034], [-0.044, 0.036, 0.074], 0.017, coat, '#8a6a50');
  // schoffelgewei: een korte stang en een brede, holle schep met tanden langs de rand
  const am = plain('#cdb286'); const tip = plain('#f1e6ca');
  for (const t of [1, -1]) {
    s.rcone(h.P(0.01, 0.034, t * 0.024), h.P(0.0, 0.05, t * 0.07), 0.0135, 0.0125, am);
    const c = h.P(-0.018, 0.094, t * 0.122); const e1 = [-0.5, t * 0.62, 0.62]; const n1 = Math.hypot(...e1); const u = e1.map((v) => v / n1); // lengte-as: naar achter, buiten en omhoog
    const w0 = [0.62, t * 0.62, -0.1]; const dt = w0[0] * u[0] + w0[1] * u[1] + w0[2] * u[2]; const w1 = w0.map((v, i) => v - dt * u[i]); const nw = Math.hypot(...w1); const w = w1.map((v) => v / nw);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    s.oell(c, [u, w, n], [0.092, 0.05, 0.0085], am);
    s.rcone(h.P(0.0, 0.05, t * 0.07), [c[0] - u[0] * 0.05, c[1] - u[1] * 0.05, c[2] - u[2] * 0.05], 0.0115, 0.013, am);
    const at = (p, q, z = 0) => [c[0] + u[0] * p + w[0] * q, c[1] + u[1] * p + w[1] * q, c[2] + u[2] * p + w[2] * q + z];
    for (const [ang, len] of [[-0.25, 0.04], [0.2, 0.046], [0.62, 0.046], [1.05, 0.044], [1.5, 0.042], [2.0, 0.038]]) {
      const ca = Math.cos(ang); const sa = Math.sin(ang);
      const b = at(0.08 * ca, 0.042 * sa); const e = at((0.082 + len) * ca, (0.044 + len) * sa, 0.012);
      s.rcone(b, e, 0.0098, 0.0036, am); s.ell(...e, 0.0042, 0.0042, 0.0048, tip);
    }
    const b = h.P(0.002, 0.052, t * 0.062); s.rcone(b, h.P(0.06, 0.088, t * 0.078), 0.0088, 0.0035, am); // oogtak
  }
  s.ell(-0.205 + dx, 0, bz + 0.03, 0.017, 0.015, 0.022, dark);
}

const MODELS = { ibex, sika, aurochs, hippo, leopard, tiger, bear, elk };
export const BEAST_LOOKS = Object.keys(MODELS);
// de romp ligt lager als het dier dood is: de tekening van de vacht (rond de as van het lijf) zakt mee
export function beastScene(s, look, mode, f) {
  (MODELS[look] || ibex)(s, mode, mode === 'dead' ? 0 : f);
  if (mode === 'dead') for (const p of s.prims) if (p.mat && p.mat.k === 'pelt' && p.mat.pat) p.mat.z0 = 0.055;
}
