// 3D-modellen van mensen en ruiters (voor render3d.js): kleine figuren uit capsules en bollen, met loop- en
// werkbewegingen. Een cyclus loopt van f = 0 tot 8 (ook ertussen: 2,5 = halfweg beeld 2 en 3). De figuur kijkt naar +x (op het scherm rechtsonder); links (+y) draagt hij
// het schild, rechts (-y) het wapen. Voeten op (0, 0, 0). Hoogte van een mens: ±0,46 (zelfde als de getekende figuren).
import { Scene, rgb, poseRange, rotX, rotY, rotZ, mulM, mulV } from './render3d.js';
import { beastScene } from './beastmodels.js';
import { GAITS, legAt, strideOf } from './gaits.js';

const TAU = Math.PI * 2;
// waarde uit een rij van 8 sleutelbeelden, vloeiend ertussen (wrap = false: geen overgang van het laatste naar het eerste)
const K = (A, f, wrap = true) => { const i = Math.floor(f) & 7; const t = f - Math.floor(f); return A[i] + (A[wrap ? (i + 1) & 7 : Math.min(7, i + 1)] - A[i]) * t; };
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const SKIN = ['#e9bf96', '#d8a375', '#c08455', '#86553a'];
const HAIR = ['#6b4a2b', '#3b2a1a', '#a0703c', '#1f1a16'];
// Werken met bijl, houweel of hak, twee handen aan de steel: optillen, over de schouder zwaaien en neerslaan (de slag valt
// op beeld 6). x en z = de rechterhand (z t.o.v. de schouder), rot = richting van de steel (0 = omhoog, + = naar voren).
const CHOP = { x: [0.105, 0.09, 0.045, 0.012, 0.03, 0.125, 0.132, 0.12], z: [-0.085, -0.02, 0.035, 0.06, 0.075, 0.005, -0.085, -0.1], rot: [1.75, 0.75, -0.35, -1.05, -0.55, 1.1, 2.1, 2.05] };
// Aanvallen (mode 'atk', 8 beelden): beeld 0 = het moment van de slag of het schot, daarna uitzwaaien, herstellen,
// opnieuw aanzetten. Hoeken zoals arm(): 0 = omlaag, π/2 = recht vooruit, π = omhoog, meer = naar achter boven het hoofd.
// Zwaard: arm, buiging van de elleboog en de richting van het blad (0 = omhoog, + = naar voren).
export const SWORD_ARM = [1.55, 1.0, 0.55, 0.7, 0.85, 2.55, 3.35, 2.5];
const SWORD_BEND = [0.1, 0.25, 0.6, 0.6, 0.5, 0.35, 0.25, 0.1];
export const SWORD_ROT = [2.0, 2.7, 1.2, 0.7, 0.6, -0.6, -2.2, 1.2];
// speer: hoe ver de hand naar voren steekt (stoot op 0), en een beetje op en neer
export const SPEAR_X = [0.2, 0.16, 0.08, 0.01, -0.02, -0.02, 0.04, 0.14];
const SPEAR_DZ = [-0.1, -0.1, -0.06, -0.01, 0.02, 0.02, -0.03, -0.08];
// boog: trekken (0 = los, 1 = helemaal aangespannen); 1-2 = pijl uit de koker, 3 = op de pees
export const BOW_DRAW = [0, 0, 0, 0, 0.35, 0.7, 1, 1];
// werpspeer (peltast): arm ver naar achter en dan werpen; 0-2 heeft hij geen speer in de hand
const JAV_ARM = [2.0, 1.2, 0.4, 0.5, 2.6, 3.2, 3.5, 2.8];
// de romp doet mee: voorover (lean), draaien (twist, + = de rechterschouder naar voren) en het gewicht naar voren (step)
const SLASH = { lean: [0.24, 0.27, 0.2, 0.1, 0.04, -0.05, -0.12, 0.04], twist: [0.45, 0.5, 0.35, 0.1, -0.05, -0.4, -0.62, -0.1], step: [0.034, 0.036, 0.025, 0.008, 0, -0.012, -0.02, 0.012] };
const THRUST = { lean: [0.27, 0.24, 0.14, 0.06, 0.02, 0.0, 0.0, 0.14], twist: [0.42, 0.36, 0.15, -0.1, -0.28, -0.34, -0.3, 0.1], step: [0.04, 0.036, 0.018, 0.002, -0.008, -0.012, -0.008, 0.02] };
const THROW = { lean: [0.3, 0.32, 0.2, 0.05, -0.08, -0.2, -0.22, 0.05], twist: [0.5, 0.55, 0.35, 0.05, -0.35, -0.6, -0.7, -0.15], step: [0.036, 0.036, 0.02, 0, -0.01, -0.02, -0.022, 0.01] };
const WORK = { lean: [0.06, -0.04, -0.12, -0.16, -0.02, 0.34, 0.46, 0.26], twist: [0.05, -0.15, -0.3, -0.36, -0.1, 0.25, 0.32, 0.18], step: [0, 0, -0.006, -0.01, 0, 0.012, 0.014, 0.006] };

const shade = (hex, a) => {
  const n = parseInt(hex.slice(1), 16); const f = (c) => Math.round(a < 0 ? c * (1 + a) : c + (255 - c) * a);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.max(0, Math.min(255, f(c))).toString(16).padStart(2, '0')).join('');
};
const cloth = (c) => ({ k: 'cloth', c: rgb(c) });
const plain = (c, shiny = false) => ({ k: 'plain', c: rgb(c), shiny });
const metal = (c = '#a7afb9') => ({ k: 'plain', c: rgb(c), shiny: true });
const wood = (c = '#7a5129') => ({ k: 'plain', c: rgb(c) });
const leather = (c = '#5a3a1e') => ({ k: 'leather', c: rgb(c) });
const mail = (c = '#9aa3ad') => ({ k: 'mail', c: rgb(c) });
const DARK = '#1c1410';

// ---------- volkeren ----------
// Kledij per volk (L.civ = het volk van de stad) voor dorpelingen en gewone soldaten; de elite (L.look) krijgt de stijl van
// haar volk via LOOK_C. vill = kleuren van de kiel van dorpelingen (per huidskleur), head = hoofddeksel van een werkende
// dorpeling, arch = van een boogschutter, helm = helm, shield = vorm van het schild ('' = rond bij een speer, een
// puntschild bij een zwaard), foot = schoeisel, bare = blote benen, long = kleed tot op de schenen, fringe = franje aan de
// zoom, kilt = linnen schort, chest = blote borst (de helft van de dorpelingen), emb = embleem op het schild (zoals de vaandels).
const CIV_P = {
  none: { head: 'straw', helm: 'nasal', shield: '', foot: 'boot', emb: 1 },
  egypt: { vill: ['#efe9da', '#e2d6bc', '#f2ede2', '#d9cba8'], kilt: true, chest: true, bare: true, head: 'khat', arch: 'khat', helm: 'khat', shield: 'arch', foot: 'sandal', collar: true, hair: '#1f1a16', shave: true, emb: 2 },
  greek: { vill: ['#e9dfc8', '#b85a3a', '#d6c49a', '#6f86a8'], hem: '#2c5fae', bare: true, head: 'petasos', arch: 'petasos', helm: 'corinth', shield: 'aspis', foot: 'sandal', greaves: true, emb: 3 },
  yamato: { vill: ['#2b4a7a', '#3a5a6a', '#5a4a3a', '#33405f'], sash: '#e9e1cc', lapel: '#e9e1cc', leg: '#2a2a30', head: 'kasa', arch: 'jingasa', helm: 'jingasa', shield: 'tate', foot: 'zori', hair: '#1f1a16', shave: true, emb: 4 },
  babylon: { vill: ['#a8642e', '#8a3a2a', '#c9a24a', '#6b4a2b'], long: true, fringe: true, bare: true, head: 'band', arch: 'band', helm: 'cone', shield: 'round', foot: 'sandal', beard: true, hair: '#1f1a16', emb: 5 },
  persia: { vill: ['#7a2b5a', '#1f7a7a', '#a8642e', '#3a4a8a'], leg: '#c9a24a', trim: '#e0b23a', head: 'cap', arch: 'cap', helm: 'tiara', shield: 'spara', foot: 'shoe', emb: 6 },
  // Chinezen: katoen in indigo en blauw met een overslag, kegelhoed van bamboe (douli), haarknot, ronde helm met een rode
  // kwast, gelakte lamellen (lam) en een rond schild van rotan
  chinese: { vill: ['#2f5f8f', '#4a6a7a', '#7a4a3a', '#3a4a6a'], lapel: '#e9e1cc', leg: '#2a2a30', head: 'douli', arch: 'cnhelm', helm: 'cnhelm', shield: 'round', foot: 'shoe', hair: '#1f1a16', bun: true, lam: true, emb: 11 },
  // Turken: tulband, een brede sjerp om het middel, snor (mous), spitse helm met een tulband errond (chichak), rond schild
  turks: { vill: ['#a8322a', '#2a64a8', '#d9cba8', '#6a4a2c'], sash: '#c9a24a', head: 'turban', arch: 'turban', helm: 'chichak', shield: 'round', foot: 'boot', mous: true, hair: '#1f1a16', emb: 12 },
  // Vikingen: wol, een muts met een punt, beenwindsels (wraps), volle baarden en blond of rossig haar (hairs),
  // ronde helm met een brilvormig gezichtsscherm (spangen, geen hoorns) en een beschilderd rond schild
  vikings: { vill: ['#6a7a5a', '#8a6a4a', '#5a6a8a', '#9a8a6a'], head: 'woolcap', arch: 'woolcap', helm: 'spangen', shield: 'round', foot: 'shoe', wraps: '#8a7a5a', fullBeard: true, hairs: ['#c8a060', '#a8642e', '#6b4a2b', '#d8b878'], emb: 13 },
};
const LOOK_C = {
  hoplite: { ...CIV_P.greek, shield: 'aspis' },
  peltast: { ...CIV_P.greek, greaves: false, shield: 'pelte' },
  samurai: { ...CIV_P.yamato, sash: null, lapel: null },
  lionguard: { ...CIV_P.babylon },
  immortal: { ...CIV_P.persia, long: true },
  chukonu: { ...CIV_P.chinese, lapel: null },
  firelancer: { ...CIV_P.chinese },
  janissary: { ...CIV_P.turks, long: true },
  berserker: { ...CIV_P.vikings, wraps: '#6a5a44' },
  huskarl: { ...CIV_P.vikings },
};
const civOf = (L) => (L.look ? LOOK_C[L.look] || CIV_P.none : (!L.barb && CIV_P[L.civ]) || CIV_P.none);

// rond schild: een schijf naar +y (vlak y = y0 .. y0 + 0,012) met rand, beschildering en embleem (materiaal 'shield')
// en een umbo in het midden
function roundShield(s, cx, cz, r, y0, o) {
  s.hcyl('y', cx, cz, r, y0, y0 + 0.012, { k: 'shield', c: rgb(o.face), c2: rgb(o.rim), c3: o.c3 ? rgb(o.c3) : undefined, emb: o.emb || 0, rm: !!o.rm, face: o.metal ? 'metal' : undefined });
  if (o.boss !== false) s.ell(cx, y0 + 0.014, cz, r * 0.2, 0.008, r * 0.2, o.boss || metal('#c9a23a'));
}
// plat schild naar +y (vlak y = y0 .. y0 + d): een convexe veelhoek met hoekpunten pts = [[x, z], ...] in het x-z-vlak
const flatShield = (s, pts, y0, d, m) => planeShield(s, pts, [0, y0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], 0, d, m);
// omtrek van een plat schild in zijn eigen vlak (a = breedte, b = hoogte, midden = 0), of null voor een rond schild
function shieldOutline(shape, rw, rz) {
  if (shape === 'heater') return [[-rw, rz * 0.92], [rw, rz * 0.92], [rw, -rz * 0.25], [0, -rz * 1.12], [-rw, -rz * 0.25]];
  if (shape === 'arch') { const w = rw * 0.92; const t = rz * 1.08; return [[-w, -rz * 1.12], [w, -rz * 1.12], [w, t - 0.04], [w * 0.72, t - 0.012], [0, t], [-w * 0.72, t - 0.012], [-w, t - 0.04]]; }
  if (shape === 'tate') { const w = rw * 0.92; return [[-w, -rz * 1.15], [w, -rz * 1.15], [w, rz * 1.05], [-w, rz * 1.05]]; }
  if (shape === 'spara') {
    const w = rw * 0.95; const b0 = -rz * 1.15; const b1 = rz * 1.1; const ch = 0.016;
    return [[-w + ch, b0], [w - ch, b0], [w, b0 + ch], [w, b1 - ch], [w - ch, b1], [-w + ch, b1], [-w, b1 - ch], [-w, b0 + ch]];
  }
  return null;
}
// plat schild als convexe plaat: hoekpunten pts = [[a, b], ...] in het vlak door o met richtingen A en B, dikte van t0 tot
// t1 langs N (A, B en N loodrecht op elkaar, lengte 1)
function planeShield(s, pts, o, A, B, N, t0, t1, m) {
  let ca = 0; let cb = 0;
  for (const [a, b] of pts) { ca += a / pts.length; cb += b / pts.length; }
  const P = (a, b, t) => [0, 1, 2].map((i) => o[i] + a * A[i] + b * B[i] + t * N[i]);
  const pl = [[-N[0], -N[1], -N[2], -(dot(N, o) + t0)], [N[0], N[1], N[2], dot(N, o) + t1]];
  for (let i = 0; i < pts.length; i++) {
    const [aa, ab] = pts[i]; const [ba, bb] = pts[(i + 1) % pts.length];
    let na = bb - ab; let nb = aa - ba; // loodrecht op de rand
    if (na * (ca - aa) + nb * (cb - ab) > 0) { na = -na; nb = -nb; } // naar buiten
    const n = [0, 1, 2].map((k) => na * A[k] + nb * B[k]);
    pl.push([...n, dot(n, P(aa, ab, 0))]);
  }
  const lo = [Infinity, Infinity, Infinity]; const hi = [-Infinity, -Infinity, -Infinity];
  for (const [a, b] of pts) for (const t of [t0, t1]) { const q = P(a, b, t); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
  return s.poly(pl, [...lo, ...hi], m);
}
// kam van paardenhaar: een waaier van plukjes over de helm, van het voorhoofd tot in de nek
function crest(s, hz, col, r = 0.05) {
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = 0.55 + (2.45 * i) / (n - 1); // hoek in het x-z-vlak: 0 = vooruit, π/2 = recht omhoog
    const d = [Math.cos(t), 0, Math.sin(t)];
    const c = [d[0] * r - 0.004, 0, hz + 0.008 + d[2] * r];
    s.oell(c, [d, [0, 1, 0], [-d[2], 0, d[0]]], [0.021, 0.0068, 0.0125], cloth(i % 2 ? shade(col, -0.16) : col));
  }
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// dezelfde scène, verkleind rond punt c (factor k): zo krijgt het hoofd met alles erop (helm, hoed, haar) de juiste maat
function scl(s, c, k) {
  const P = (a) => [c[0] + (a[0] - c[0]) * k, c[1] + (a[1] - c[1]) * k, c[2] + (a[2] - c[2]) * k];
  const Z = (z) => c[2] + (z - c[2]) * k;
  return {
    get prims() { return s.prims; }, pt: (a) => s.pt(P(a)),
    cap: (a, b, r, m) => s.cap(P(a), P(b), r * k, m),
    ell: (cx, cy, cz, rx, ry, rz, m, zmin = -1e9) => { const q = P([cx, cy, cz]); return s.ell(q[0], q[1], q[2], rx * k, ry * k, rz * k, m, zmin <= -1e8 ? zmin : Z(zmin)); },
    cyl: (cx, cy, r, z0, z1, m) => { const q = P([cx, cy, z0]); return s.cyl(q[0], q[1], r * k, q[2], Z(z1), m); },
    cone: (cx, cy, r, z0, z1, m) => { const q = P([cx, cy, z0]); return s.cone(q[0], q[1], r * k, q[2], Z(z1), m); },
    rcone: (a, b, ra, rb, m, sc, zmin) => s.rcone(P(a), P(b), ra * k, rb * k, m, sc, zmin == null ? zmin : Z(zmin)),
    frustum: (cx, cy, r0, r1, z0, z1, m, sc, top) => { const q = P([cx, cy, z0]); return s.frustum(q[0], q[1], r0 * k, r1 * k, q[2], Z(z1), m, sc, top); },
    oell: (cc, ax, r, m) => s.oell(P(cc), ax, r.map((v) => v * k), m),
    // vlak n.p <= d wordt n.p' <= n.c + k (d - n.c)
    poly: (pl, bb, m) => s.poly(pl.map(([x, y, z, d]) => { const nc = x * c[0] + y * c[1] + z * c[2]; return [x, y, z, nc + k * (d - nc)]; }), [...P(bb.slice(0, 3)), ...P(bb.slice(3))], m),
    box: (x0, y0, z0, x1, y1, z1, m) => { const a = P([x0, y0, z0]); const b = P([x1, y1, z1]); return s.box(a[0], a[1], a[2], b[0], b[1], b[2], m); },
    hcyl: (ax, c1, cz, r, a0, a1, m) => {
      const i = ax === 'x' ? 0 : 1; const j = 1 - i;
      return s.hcyl(ax, c[j] + (c1 - c[j]) * k, Z(cz), r * k, c[i] + (a0 - c[i]) * k, c[i] + (a1 - c[i]) * k, m);
    },
  };
}

// een arm tekenen: opperarm (dikker bij de schouder), onderarm die naar de pols toe smaller wordt, een manchet en de vuist
function limb(s, sh, el, hand, sleeve, skin, guard = null) {
  const dx = hand[0] - el[0]; const dy = hand[1] - el[1]; const dz = hand[2] - el[2]; const dl = Math.hypot(dx, dy, dz) || 1;
  const wrist = [hand[0] - (dx / dl) * 0.011, hand[1] - (dy / dl) * 0.011, hand[2] - (dz / dl) * 0.011];
  const bare = sleeve === skin; // blote arm (met een gouden armband)
  s.rcone(sh, el, 0.0185, 0.0128, bare ? plain(skin) : cloth(sleeve));
  s.rcone(el, wrist, 0.0138, 0.0098, bare ? plain(skin) : cloth(shade(sleeve, -0.08)));
  if (bare) s.rcone(lerp3(el, wrist, 0.72), wrist, 0.0116, 0.0108, guard || { k: 'gold' });
  else s.rcone(lerp3(el, wrist, 0.5), wrist, 0.0136, 0.0114, guard || leather(shade(sleeve, -0.3))); // manchet of armbeschermer
  s.ell(hand[0], hand[1], hand[2], 0.0112, 0.0102, 0.0122, plain(skin));
}

// arm vanaf de schouder: hoek 0 = recht omlaag, positief = naar voren (+x); geeft de hand terug
function arm(s, sh, ang, sleeve, skin, bend = 0.35, len = 0.075, guard = null) {
  const el = add(sh, [Math.sin(ang) * len, 0, -Math.cos(ang) * len]);
  const hand = add(el, [Math.sin(ang + bend) * len * 0.95, 0, -Math.cos(ang + bend) * len * 0.95]);
  limb(s, sh, el, hand, sleeve, skin, guard);
  return hand;
}

// arm naar een punt (eenvoudige inverse kinematica): de elleboog buigt naar 'pole'
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.sqrt(dot(a, a));
const norm = (a) => mul(a, 1 / (len3(a) || 1));
function armTo(s, sh, target, sleeve, skin, pole) {
  const [el, t] = ik(sh, target, 0.075, 0.071, pole);
  limb(s, sh, el, t, sleeve, skin);
  return t;
}
// twee botten (lengte L1, L2) van A naar T: het gewricht buigt naar 'pole'. Geeft [gewricht, einde] (het einde komt dichterbij
// als T te ver ligt)
function ik(A, T, L1, L2, pole) {
  let v = sub(T, A); let d = len3(v);
  const maxD = L1 + L2 - 0.0015; const minD = Math.abs(L1 - L2) + 0.004;
  let t = T;
  if (d > maxD || d < minD) { const k = (d > maxD ? maxD : minD) / (d || 1); t = add(A, mul(v, k)); v = sub(t, A); d = len3(v); }
  const u = mul(v, 1 / (d || 1));
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * (d || 1));
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const pp = norm(sub(pole, mul(u, dot(pole, u))));
  return [add(add(A, mul(u, a)), mul(pp, h)), t];
}

// zwaard vanuit de hand in richting rot (0 = omhoog, + = naar voren)
function swordAt(s, hand, rot, blade, big = false) {
  const d = [Math.sin(rot), 0, Math.cos(rot)];
  const L = big ? 0.17 : 0.155;
  s.cap(add(hand, mul(d, 0.012)), add(hand, mul(d, L)), 0.0068, metal(blade));
  s.cap(add(hand, mul(d, 0.04)), add(hand, mul(d, L - 0.012)), 0.0025, metal(shade(blade, -0.25))); // groef
  s.cap(add(hand, add(mul(d, 0.008), [0, -0.02, 0])), add(hand, add(mul(d, 0.008), [0, 0.02, 0])), 0.005, metal('#b08a3a')); // pareerstang
  s.cap(add(hand, mul(d, -0.004)), add(hand, mul(d, -0.022)), 0.006, leather('#3a2414')); // greep
  const k = add(hand, mul(d, -0.026)); s.ell(k[0], k[1], k[2], 0.008, 0.008, 0.008, { k: 'gold' }); // knop
}

// lange stok (speer, lans, werpspeer) door de hand: 'back' achter de hand, 'front' ervoor, punt van metaal
function pole(s, hand, dir, back, front, shaft = '#7a5129', r = 0.007) {
  const d = norm(dir);
  const tip = add(hand, mul(d, front));
  s.cap(add(hand, mul(d, -back)), tip, r, wood(shaft));
  s.cap(add(tip, mul(d, -0.012)), add(tip, mul(d, 0.03)), 0.0095, metal('#dfe5ec'));
  s.cap(add(tip, mul(d, 0.03)), add(tip, mul(d, 0.055)), 0.004, metal('#dfe5ec'));
  return tip;
}

// vaandel aan een stok: een doek met een gouden boord en een zwaluwstaart, in het vlak x-z (wapperend: bocht in y).
// top = bovenaan de stok, L = lengte (naar +x), H = hoogte, wave = -1..1
function pennant(s, top, team, wave = 0, L = 0.15, H = 0.085) {
  const n = 4; const P = (t) => [top[0] + L * t, top[1] + Math.sin(t * 3.4 + wave * 1.7) * 0.016 * t, top[2] - t * t * 0.012];
  for (let i = 0; i < n; i++) {
    const a = P(i / n); const b = P((i + 1) / n); const u = norm(sub(b, a)); const l = len3(sub(b, a)) + 0.001;
    const N = norm([-u[1], u[0], 0]); const quad = (z0, z1, m, t) => planeShield(s, [[0, z0], [l, z0], [l, z1], [0, z1]], a, u, [0, 0, 1], N, -t, t, m);
    if (i < n - 1) { quad(-H, 0, cloth(team), 0.0028); quad(-H, -H * 0.84, { k: 'gold' }, 0.0034); quad(-H * 0.16, 0, { k: 'gold' }, 0.0034); } else { // twee punten
      for (const [z0, z1] of [[-H * 0.5, 0], [-H, -H * 0.5]]) { const tip = z1 === 0 ? -H * 0.12 : -H * 0.88; planeShield(s, [[0, z0], [l * 1.25, tip], [0, z1]], a, u, [0, 0, 1], N, -0.0028, 0.0028, cloth(team)); }
    }
  }
  const c = add(P(0.4), [0, 0, -H * 0.5]); s.ell(c[0], c[1], c[2], 0.02, 0.006, 0.02, { k: 'gold' });
}

function tool(s, kind, hand, rot) {
  // rot 0 = steel recht omhoog; positief = naar voren
  const dir = [Math.sin(rot), 0, Math.cos(rot)];
  const end = add(hand, [dir[0] * 0.15, 0, dir[2] * 0.15]);
  const st = add(hand, [-dir[0] * 0.03, 0, -dir[2] * 0.03]);
  s.cap(st, end, 0.006, wood('#8a5f33'));
  const head = add(hand, [dir[0] * 0.14, 0, dir[2] * 0.14]);
  if (kind === 'pick') s.cap(add(head, [-dir[2] * 0.05, 0, dir[0] * 0.05]), add(head, [dir[2] * 0.05, 0, -dir[0] * 0.05]), 0.007, metal('#8e959f'));
  else if (kind === 'hoe') s.cap(head, add(head, [dir[2] * 0.04, 0, -dir[0] * 0.04]), 0.008, metal('#8e959f'));
  else if (kind === 'hammer') s.ell(head[0], head[1], head[2], 0.022, 0.016, 0.016, metal('#6e747c'));
  else { // bijl: een oog rond de steel en een blad dat naar de snede toe breder wordt
    const e = [dir[2], 0, -dir[0]]; // kant van de snede
    s.cap(add(head, mul(e, -0.012)), add(head, mul(e, 0.012)), 0.008, metal('#7a8088'));
    planeShield(s, [[0.008, -0.009], [0.04, -0.024], [0.046, 0], [0.04, 0.02], [0.008, 0.009]], head, e, dir, [0, 1, 0], -0.0035, 0.0035, metal('#c9cfd6'));
  }
}

// repeteerkruisboog (Chu Ko Nu): kolf met een magazijn vol pijlen bovenop en een hefboom die het magazijn naar achter
// trekt en zo de pees spant. O = achterkant van de kolf, tilt = hoek omhoog, lv = hefboom (0 = dicht, 1 = helemaal open).
// Geeft de plaatsen voor de linkerhand (onder de kolf) en de rechterhand (aan de hefboom).
function xbow(s, O, tilt, lv) {
  const u = [Math.cos(tilt), 0, Math.sin(tilt)]; const w = [-Math.sin(tilt), 0, Math.cos(tilt)];
  const P = (a, b, c) => [O[0] + u[0] * a + w[0] * c, O[1] + b, O[2] + u[2] * a + w[2] * c];
  const dk = wood('#4a2e18');
  s.cap(P(0, 0, -0.006), P(0.21, 0, 0.002), 0.0095, wood('#7a4a2a')); // kolf
  const m = -lv * 0.045; // het magazijn schuift mee met de hefboom
  s.cap(P(0.075 + m, 0, 0.028), P(0.175 + m, 0, 0.028), 0.0145, wood('#8a5a32'));
  for (const a of [0.085, 0.105, 0.125]) s.cap(P(a + m, 0, 0.04), P(a + m - 0.012, 0, 0.058), 0.0025, plain('#d9cba8')); // pijlen
  for (const side of [1, -1]) { // boog dwars vooraan, met de pees naar het magazijn
    s.cap(P(0.205, 0, 0.004), P(0.195, side * 0.05, 0.004), 0.0055, dk);
    s.cap(P(0.195, side * 0.05, 0.004), P(0.17, side * 0.088, 0.004), 0.0045, dk);
    s.cap(P(0.17, side * 0.088, 0.004), P(0.175 + m, 0, 0.018), 0.0016, plain('#eee6d0'));
  }
  const a = 0.25 + lv * 1.05; const Q = P(0.2, -0.018, 0.0);
  const H = add(Q, add(mul(u, -Math.cos(a) * 0.15), mul(w, Math.sin(a) * 0.15)));
  s.cap(Q, H, 0.005, dk); // hefboom
  s.cap(P(0.075 + m, -0.018, 0.028), lerp3(Q, H, 0.45), 0.003, metal('#8e959f')); // stang naar het magazijn
  return { grip: P(0.12, 0.012, -0.016), lever: add(H, [0, -0.004, 0]) };
}
const LEVER = [0, 0.35, 0.75, 1, 0.7, 0.35, 0, 0];

// lontroer (janitsaar): kolf, lade, ijzeren loop met koperen banden en een haan met een gloeiende lont
function gun(s, O, tilt) {
  const u = [Math.cos(tilt), 0, Math.sin(tilt)]; const w = [-Math.sin(tilt), 0, Math.cos(tilt)];
  const P = (a, b, c) => [O[0] + u[0] * a + w[0] * c, O[1] + b, O[2] + u[2] * a + w[2] * c];
  const iron = metal('#4f555c');
  s.cap(P(0, 0, -0.012), P(0.05, 0, 0.002), 0.012, wood('#6b4226')); // kolf
  s.cap(P(0.05, 0, 0.002), P(0.3, 0, 0.006), 0.0085, wood('#7a4a2a')); // lade
  s.cap(P(0.06, 0, 0.012), P(0.43, 0, 0.014), 0.0062, iron); // loop
  s.cap(P(0.425, 0, 0.014), P(0.435, 0, 0.014), 0.0082, iron); // monding
  for (const a of [0.17, 0.27]) s.cap(P(a, 0, 0.009), P(a + 0.008, 0, 0.009), 0.0098, metal('#c9a23a')); // banden
  s.cap(P(0.1, -0.012, 0.006), P(0.085, -0.012, 0.03), 0.0028, iron); // haan
  const lt = P(0.083, -0.012, 0.034); s.ell(lt[0], lt[1], lt[2], 0.004, 0.004, 0.004, plain('#ff8a1e', true)); // lont
  return { muzzle: P(0.445, 0, 0.014), grip: P(0.07, -0.006, -0.012), fore: P(0.22, 0.008, -0.006), u };
}
const GUN_T = [0.03, 0.14, -0.35, -0.45, -0.3, -0.05, 0.02, 0.03]; // hoek van het roer bij een schot (0 = vuur, 2-4 laden)
// vuur en rook: een steekvlam (beeld 0) en een wolk die groeit en opstijgt (1-3); p = monding, u = richting van het schot
function blast(s, p, u, f, big = 1) {
  if (f < 1) {
    const c = add(p, mul(u, 0.03 * big)); s.ell(c[0], c[1], c[2], 0.03 * big, 0.026 * big, 0.026 * big, plain('#ff9d2e', true));
    const k = add(p, mul(u, 0.018 * big)); s.ell(k[0], k[1], k[2], 0.017 * big, 0.016 * big, 0.016 * big, plain('#fff0b0', true));
  }
  if (f >= 1.5) return; // de rook daarna tekent het spel zelf (deeltjes)
  const r = (0.022 + f * 0.012) * big; const c = add(add(p, mul(u, (0.05 + f * 0.02) * big)), [0, 0, f * 0.03 * big]);
  const col = ['#bdb6aa', '#cfc9bd', '#ddd8ce', '#e8e4dc'][Math.floor(f)];
  s.ell(c[0], c[1], c[2], r, r * 0.9, r * 0.85, plain(col));
  s.ell(c[0] + r * 0.5, c[1] - r * 0.4, c[2] + r * 0.35, r * 0.7, r * 0.65, r * 0.6, plain(shade(col, 0.04)));
  s.ell(c[0] - r * 0.4, c[1] + r * 0.5, c[2] + r * 0.2, r * 0.6, r * 0.55, r * 0.55, plain(shade(col, -0.04)));
}
// bijl vanuit de hand in richting rot (0 = omhoog, + = naar voren); het blad staat naar voren met een 'baard' naar de hand
function axeAt(s, hand, rot, len = 0.17, big = false) {
  const d = [Math.sin(rot), 0, Math.cos(rot)]; const e = [Math.cos(rot), 0, -Math.sin(rot)];
  s.cap(add(hand, mul(d, -0.03)), add(hand, mul(d, len)), 0.0058, wood('#6b4523'));
  const h = add(hand, mul(d, len - 0.022));
  const bw = big ? 0.045 : 0.034; const bh = big ? 0.05 : 0.036;
  s.cap(add(h, mul(e, -0.01)), add(h, mul(e, 0.016)), 0.0085, metal('#7a8088')); // oog
  s.oell(add(h, add(mul(e, bw * 0.72), mul(d, -bh * 0.1))), [e, [0, 1, 0], d], [bw * 0.55, 0.0034, bh * 0.5], metal('#c9cfd6')); // blad
  s.oell(add(h, add(mul(e, bw * 0.62), mul(d, -bh * 0.5))), [e, [0, 1, 0], d], [bw * 0.36, 0.0032, bh * 0.36], metal('#bfc5cc')); // baard
}
// vuurlans: een buis van papier en bamboe (rood, met touw vastgebonden) vlak achter de punt; bij een aanval spuit ze vuur
function fireTube(s, tip, dir, f) {
  const d = norm(dir);
  const a = add(tip, mul(d, -0.16)); const b = add(tip, mul(d, -0.07));
  s.cap(a, b, 0.012, cloth('#a8281e'));
  for (const t of [0.2, 0.8]) { const q = lerp3(a, b, t); s.cap(add(q, mul(d, -0.004)), add(q, mul(d, 0.004)), 0.0135, plain('#3a2a1a')); }
  if (f != null) blast(s, b, d, f, 0.8);
}

function face(s, L, hz, skin, hair) {
  for (const side of [1, -1]) {
    s.ell(0.036, side * 0.014, hz + 0.006, 0.004, 0.006, 0.0045, plain(DARK)); // ogen
    s.cap([0.037, side * 0.007, hz + 0.016], [0.034, side * 0.022, hz + 0.017], 0.0025, plain(shade(hair, -0.2))); // wenkbrauwen
  }
  s.cap([0.038, -0.009, hz - 0.017], [0.038, 0.009, hz - 0.017], 0.0028, plain(shade(skin, -0.3))); // mond
}

const isVill = (L) => !L.look && !L.barb && !L.team && (L.weapon === 'tool' || !L.weapon);

// hoofddeksels en helmen (in de ruimte van het hoofd: hz = midden van het hoofd)
function hairCap(s, hz, hair) { s.ell(-0.006, 0, hz + 0.008, 0.039, 0.037, 0.03, cloth(hair), hz - 0.005); s.ell(-0.022, 0, hz - 0.012, 0.022, 0.034, 0.022, cloth(hair)); }
function strawHat(s, hz, hc, hair) { // dorpeling: strohoed met een platte rand, een bol en een donkere band
  hairCap(s, hz, hair);
  s.cyl(0, 0, 0.068, hz + 0.022, hz + 0.028, { k: 'hay', c: rgb(hc) });
  s.frustum(0, 0, 0.037, 0.031, hz + 0.026, hz + 0.066, { k: 'hay', c: rgb(shade(hc, -0.06)) }, null, true);
  s.frustum(0, 0, 0.0378, 0.0364, hz + 0.028, hz + 0.038, cloth(shade(hc, -0.5)));
}
function kasa(s, hz, hc, hair) { // Yamato: brede kegelhoed van stro, met een kinkoord
  hairCap(s, hz, hair);
  s.cone(0, 0, 0.088, hz + 0.016, hz + 0.074, { k: 'hay', c: rgb(hc) });
  s.cyl(0, 0, 0.0885, hz + 0.012, hz + 0.017, { k: 'hay', c: rgb(shade(hc, -0.25)) });
  s.ell(0, 0, hz + 0.074, 0.006, 0.006, 0.006, plain(shade(hc, -0.4)));
  for (const side of [1, -1]) s.cap([0.004, side * 0.036, hz + 0.014], [0.026, side * 0.016, hz - 0.036], 0.0022, plain('#efe6d2'));
}
function petasos(s, hz, felt, hair) { // Grieks: vilten hoed met een brede rand en een lage bol, met een kinriem
  hairCap(s, hz, hair);
  s.cyl(0, 0, 0.066, hz + 0.023, hz + 0.028, cloth(felt));
  s.ell(0, 0, hz + 0.028, 0.036, 0.035, 0.03, cloth(shade(felt, 0.06)), hz + 0.027);
  for (const side of [1, -1]) s.cap([0.002, side * 0.036, hz + 0.02], [0.022, side * 0.018, hz - 0.036], 0.0022, leather('#3a2414'));
}
function khat(s, hz, team) { // Egypte: hoofddoek (soldaten gestreept in de teamkleur), met slippen en een zak in de nek
  const nm = team ? { k: 'cloth', c: rgb('#efe9da'), c2: rgb(team), sw: 0.0085, zs: true } : cloth('#efe9da');
  s.ell(-0.006, 0, hz + 0.014, 0.044, 0.043, 0.044, nm, hz - 0.006);
  s.ell(-0.03, 0, hz - 0.03, 0.022, 0.04, 0.05, nm);
  for (const side of [1, -1]) s.cap([0.0, side * 0.042, hz - 0.01], [0.016, side * 0.036, hz - 0.062], 0.011, nm);
  s.ell(0, 0, hz + 0.006, 0.045, 0.044, 0.005, cloth(team ? '#2a2a30' : '#c9a24a'));
}
function bashlyk(s, hz, col) { // Perzië: zachte muts met een punt die naar voren valt en flappen over wangen en nek
  const m = cloth(col);
  s.ell(-0.004, 0, hz + 0.014, 0.044, 0.042, 0.046, m, hz - 0.008);
  s.rcone([0.0, 0, hz + 0.05], [0.027, 0, hz + 0.074], 0.021, 0.011, m);
  for (const side of [1, -1]) s.ell(0.01, side * 0.035, hz - 0.024, 0.02, 0.01, 0.03, m);
  s.ell(-0.03, 0, hz - 0.024, 0.018, 0.038, 0.026, m);
}
function fillet(s, hz, hair, band) { // Babylon: lang haar met krullen in de nek en een hoofdband
  s.ell(-0.006, 0, hz + 0.012, 0.04, 0.038, 0.034, cloth(hair), hz - 0.005);
  s.ell(-0.026, 0, hz - 0.018, 0.022, 0.036, 0.03, { k: 'cloth', c: rgb(hair), c2: rgb(shade(hair, 0.18)), sw: 0.006, zs: true });
  s.frustum(0, 0, 0.0395, 0.0385, hz + 0.02, hz + 0.029, cloth(band));
}
function jingasa(s, hz, hair) { // Yamato: platte, gelakte kegelhoed met een gouden mon en een kinkoord
  hairCap(s, hz, hair);
  s.cone(0, 0, 0.074, hz + 0.022, hz + 0.058, plain('#1e1c20', true));
  s.cyl(0, 0, 0.0745, hz + 0.019, hz + 0.023, plain('#3a2a20'));
  s.ell(0.021, 0.021, hz + 0.044, 0.009, 0.009, 0.004, { k: 'gold' });
  for (const side of [1, -1]) s.cap([0.004, side * 0.036, hz + 0.018], [0.024, side * 0.016, hz - 0.036], 0.0022, plain('#efe6d2'));
}
function kabuto(s, hz, capped) { // Yamato: zwarte helm, nekscherm van lamellen, omgeslagen flappen en gouden hoorns
  const bk = plain('#25242a', true);
  s.ell(-0.02, 0, hz - 0.006, 0.042, 0.058, 0.032, { k: 'lamellar', c: rgb('#25242a'), c2: rgb('#b8322a') }, hz - 0.036); // shikoro
  s.ell(0, 0, hz + 0.012, 0.042, 0.04, 0.036, bk, hz + 0.002);
  s.ell(0.026, 0, hz + 0.016, 0.022, 0.038, 0.004, plain('#3a3840')); // klep
  for (const side of [1, -1]) s.ell(0.016, side * 0.046, hz + 0.006, 0.012, 0.006, 0.014, bk); // fukigaeshi
  if (!capped) {
    s.cap([0.03, 0.012, hz + 0.03], [0.035, 0.03, hz + 0.075], 0.004, metal('#e0b23a'));
    s.cap([0.03, -0.012, hz + 0.03], [0.035, -0.03, hz + 0.075], 0.004, metal('#e0b23a'));
    s.ell(0.042, 0, hz + 0.028, 0.004, 0.008, 0.008, { k: 'gold' });
  }
}
function corinth(s, hz, col, crestCol) { // Grieks: bronzen helm tot over de wangen, ooggaten, neusstuk en een kam
  const br = metal(col); const bd = metal(shade(col, -0.25));
  s.ell(0.002, 0, hz + 0.01, 0.043, 0.041, 0.042, br, hz - 0.03);
  s.ell(-0.02, 0, hz - 0.03, 0.028, 0.04, 0.018, br); // nekscherm
  for (const side of [1, -1]) {
    s.ell(0.024, side * 0.024, hz - 0.03, 0.02, 0.013, 0.022, br); // wangstukken
    s.ell(0.04, side * 0.014, hz + 0.002, 0.005, 0.0075, 0.0045, plain(DARK)); // ooggaten
  }
  s.cap([0.045, 0, hz + 0.008], [0.047, 0, hz - 0.02], 0.0045, br); // neusstuk
  s.ell(0.002, 0, hz + 0.02, 0.0436, 0.0416, 0.004, bd); // rand boven de ogen
  if (crestCol) { s.cap([0.03, 0, hz + 0.046], [-0.034, 0, hz + 0.046], 0.005, bd); crest(s, hz + 0.004, crestCol); }
}
function nasalHelm(s, L, hz, capped) { // spitse helm met spangen, band, neusstuk, wangstukken en een pluim in de teamkleur
  const hc = L.helmet; const hm = metal(hc); const hd = metal(shade(hc, -0.22));
  s.ell(0, 0, hz + 0.006, 0.0415, 0.0395, 0.032, hm, hz - 0.004);
  s.cone(0, 0, 0.0398, hz + 0.016, hz + 0.082, hm);
  s.frustum(0, 0, 0.0438, 0.0432, hz - 0.006, hz + 0.008, hd, null, true);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + TAU / 8; s.cap([Math.cos(a) * 0.039, Math.sin(a) * 0.037, hz + 0.014], [0, 0, hz + 0.08], 0.0032, L.plate ? { k: 'gold' } : hd); }
  s.cap([0.044, 0, hz + 0.008], [0.046, 0, hz - 0.024], 0.0045, hd); // neusstuk
  for (const side of [1, -1]) s.ell(0.016, side * 0.036, hz - 0.016, 0.016, 0.006, 0.019, metal(shade(hc, -0.08))); // wangstukken
  s.ell(-0.03, 0, hz - 0.02, 0.016, 0.036, 0.02, L.armor ? mail() : leather('#4a3320')); // nekbescherming
  if (capped) return;
  if (L.team && (L.armor || (L.kit || '').includes('P'))) { // pluim
    s.rcone([-0.002, 0, hz + 0.08], [-0.028, 0, hz + 0.108], 0.007, 0.013, cloth(L.team));
    s.rcone([-0.028, 0, hz + 0.108], [-0.06, 0, hz + 0.086], 0.013, 0.006, cloth(shade(L.team, -0.18)));
  }
  if ((L.kit || '').includes('P')) s.rcone([0.0, 0, hz + 0.082], [0.016, 0, hz + 0.118], 0.004, 0.009, { k: 'gold' }); // krijgsdrill: gouden veer
}
function coneHelm(s, L, hz, hair) { // Babylon: hoge spitse helm met een gouden band en oorkleppen, krullen in de nek
  const hm = metal(L.helmet);
  s.ell(-0.026, 0, hz - 0.02, 0.022, 0.036, 0.03, { k: 'cloth', c: rgb(hair), c2: rgb(shade(hair, 0.18)), sw: 0.006, zs: true });
  s.ell(0, 0, hz + 0.004, 0.0415, 0.0395, 0.026, hm, hz - 0.004);
  s.cone(0, 0, 0.0405, hz + 0.008, hz + 0.108, hm);
  s.frustum(0, 0, 0.0438, 0.0432, hz - 0.006, hz + 0.008, metal('#c9a23a'), null, true);
  for (const side of [1, -1]) s.ell(0.004, side * 0.038, hz - 0.012, 0.016, 0.006, 0.02, hm);
  if (L.armor && L.team) s.ell(0, 0, hz + 0.112, 0.008, 0.008, 0.01, cloth(L.team));
}
function persianHelm(s, L, hz) { // Perzië: helm met een spits, een gewikkelde doek in de teamkleur en maliën in de nek
  const tc = L.team || '#7a2b5a';
  s.ell(0, 0, hz + 0.008, 0.0415, 0.0395, 0.04, metal(L.helmet), hz - 0.004);
  s.cone(0, 0, 0.012, hz + 0.042, hz + 0.074, metal(L.helmet));
  s.frustum(0, 0, 0.0462, 0.0446, hz - 0.006, hz + 0.02, { k: 'cloth', c: rgb(tc), c2: rgb(shade(tc, 0.3)), sw: 0.006, zs: true }, null, true);
  s.ell(-0.03, 0, hz - 0.024, 0.016, 0.038, 0.024, mail());
}
function douli(s, hz, hc, hair) { // Chinees: brede, vlakke kegelhoed van bamboe met een knop en een kinkoord
  hairCap(s, hz, hair);
  s.cone(0, 0, 0.094, hz + 0.02, hz + 0.064, { k: 'hay', c: rgb(hc) });
  s.cyl(0, 0, 0.0945, hz + 0.016, hz + 0.021, { k: 'hay', c: rgb(shade(hc, -0.28)) });
  s.ell(0, 0, hz + 0.064, 0.007, 0.007, 0.008, plain(shade(hc, -0.45)));
  for (const side of [1, -1]) s.cap([0.004, side * 0.036, hz + 0.016], [0.026, side * 0.016, hz - 0.036], 0.0022, plain('#3a2a20'));
}
function cnHelm(s, hz, col, capped, plume) { // Chinees: ronde helm met een rand, nekscherm van lamellen, een spits en een rode kwast
  const hm = col === '#3a3436' ? plain(col, true) : metal(col); // gelakt leer (schutters) of ijzer
  s.ell(-0.02, 0, hz - 0.01, 0.04, 0.056, 0.03, { k: 'lamellar', c: rgb('#3e3a40'), c2: rgb('#b8322a') }, hz - 0.04); // nek en oren
  s.ell(0, 0, hz + 0.012, 0.042, 0.04, 0.036, hm, hz + 0.0);
  s.frustum(0, 0, 0.0445, 0.0438, hz - 0.004, hz + 0.01, metal('#c9a23a'), null, true); // rand
  s.cone(0, 0, 0.007, hz + 0.044, hz + 0.07, metal('#c9a23a'));
  if (capped) return;
  s.ell(0, 0, hz + 0.062, 0.013, 0.013, 0.011, cloth('#c0392b')); // kwast
  if (plume) s.rcone([0, 0, hz + 0.07], [-0.03, 0, hz + 0.108], 0.006, 0.012, cloth(plume));
}
function turban(s, hz, col, hair, top = null) { // Turks: gewikkelde tulband (strepen = de windingen), soms met een rood kapje
  hairCap(s, hz, hair);
  s.ell(-0.004, 0, hz + 0.022, 0.05, 0.048, 0.034, { k: 'cloth', c: rgb(col), c2: rgb(shade(col, -0.1)), sw: 0.007, zs: true }, hz + 0.002);
  s.ell(-0.004, 0, hz + 0.044, 0.04, 0.038, 0.022, cloth(shade(col, 0.04)));
  if (top) s.ell(-0.004, 0, hz + 0.058, 0.022, 0.022, 0.014, cloth(top));
}
function chichak(s, L, hz, capped) { // Turks: spitse, gegroefde helm met een tulband rond de voet, neusstuk, oorkleppen en maliën
  const hm = metal(L.helmet || '#9aa3ad'); const hd = metal(shade(L.helmet || '#9aa3ad', -0.2));
  s.ell(-0.026, 0, hz - 0.022, 0.018, 0.04, 0.024, mail()); // maliën in de nek
  s.ell(0, 0, hz + 0.014, 0.041, 0.039, 0.04, hm, hz + 0.004);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; s.cap([Math.cos(a) * 0.037, Math.sin(a) * 0.035, hz + 0.022], [0, 0, hz + 0.058], 0.0025, hd); } // groeven
  s.cone(0, 0, 0.012, hz + 0.05, hz + 0.088, hm);
  s.frustum(0, 0, 0.047, 0.045, hz - 0.004, hz + 0.016, { k: 'cloth', c: rgb('#efe9dc'), c2: rgb('#d9d0bc'), sw: 0.006, zs: true }, null, true); // tulband
  s.cap([0.046, 0, hz + 0.016], [0.048, 0, hz - 0.022], 0.0035, hd); // neusstuk
  for (const side of [1, -1]) s.ell(0.012, side * 0.038, hz - 0.016, 0.016, 0.006, 0.02, hd); // oorkleppen
  if (!capped && L.team && (L.armor || (L.kit || '').includes('P'))) s.rcone([0, 0, hz + 0.086], [-0.022, 0, hz + 0.116], 0.004, 0.01, cloth(L.team)); // pluim
}
function spangen(s, L, hz, capped) { // Vikingen: ronde ijzeren helm met banden, een brilvormig gezichtsscherm en maliën (geen hoorns)
  const hc = L.helmet || '#8e959f'; const hm = metal(hc); const hd = metal(shade(hc, -0.25));
  s.ell(-0.014, 0, hz - 0.022, 0.032, 0.046, 0.026, L.armor || L.look ? mail() : leather('#4a3320'), hz - 0.05); // maliën of leer
  s.ell(0, 0, hz + 0.01, 0.042, 0.04, 0.04, hm, hz + 0.0);
  s.frustum(0, 0, 0.0442, 0.0436, hz - 0.002, hz + 0.01, hd, null, true); // band rond de rand
  s.cap([0.04, 0, hz + 0.014], [0, 0, hz + 0.05], 0.0034, hd); s.cap([0, 0, hz + 0.05], [-0.04, 0, hz + 0.014], 0.0034, hd);
  s.cap([0, 0.038, hz + 0.014], [0, 0, hz + 0.05], 0.0034, hd); s.cap([0, 0, hz + 0.05], [0, -0.038, hz + 0.014], 0.0034, hd);
  s.ell(0, 0, hz + 0.052, 0.006, 0.006, 0.006, hd); // knop
  for (const side of [1, -1]) { // bril: rand rond elk oog, en het neusstuk ertussen
    s.cap([0.045, side * 0.004, hz + 0.004], [0.042, side * 0.026, hz + 0.004], 0.003, hd);
    s.cap([0.042, side * 0.026, hz + 0.004], [0.04, side * 0.026, hz - 0.012], 0.003, hd);
    s.cap([0.04, side * 0.026, hz - 0.012], [0.045, side * 0.006, hz - 0.012], 0.003, hd);
  }
  s.cap([0.046, 0, hz + 0.004], [0.047, 0, hz - 0.02], 0.0035, hd);
}
function woolCap(s, hz, col, hair) { // Vikingen: wollen muts met een slappe punt en een opgerolde rand
  hairCap(s, hz, hair);
  s.ell(-0.004, 0, hz + 0.016, 0.043, 0.041, 0.04, cloth(col), hz + 0.004);
  s.rcone([-0.006, 0, hz + 0.046], [-0.034, 0, hz + 0.066], 0.02, 0.009, cloth(col));
  s.frustum(0, 0, 0.0452, 0.0446, hz - 0.002, hz + 0.012, cloth(shade(col, -0.18)), null, true);
}
function bork(s, hz) { // janitsaar: hoge witte vilten muts (börk) met een flap op de rug en een gouden lepelhouder vooraan
  hairCap(s, hz, '#1f1a16');
  const wf = cloth('#f1ece0');
  s.rcone([0, 0, hz + 0.014], [-0.014, 0, hz + 0.108], 0.042, 0.035, wf);
  s.frustum(0, 0, 0.0445, 0.044, hz, hz + 0.016, { k: 'gold' }, null, true);
  s.rcone([-0.034, 0, hz + 0.1], [-0.062, 0, hz - 0.04], 0.03, 0.034, cloth('#e4ddcd'), [0.32, 1, 1]); // flap
  s.cap([0.042, 0, hz + 0.018], [0.046, 0, hz + 0.07], 0.006, { k: 'gold' });
  s.ell(0.046, 0, hz + 0.074, 0.008, 0.012, 0.01, { k: 'gold' });
}
function bearHead(s, hz) { // berserker: berenvel over het hoofd, met de kop van de beer (snuit, oren) boven de ogen
  const fu = { k: 'fur', c: rgb('#4a3424') }; const fd = { k: 'fur', c: rgb('#3a281a') };
  s.ell(-0.008, 0, hz + 0.018, 0.048, 0.047, 0.042, fu, hz - 0.004);
  s.ell(0.02, 0, hz + 0.042, 0.03, 0.032, 0.022, fd);
  s.ell(0.044, 0, hz + 0.036, 0.022, 0.02, 0.016, fu); // snuit
  s.ell(0.064, 0, hz + 0.036, 0.007, 0.008, 0.007, plain('#1a120c', true)); // neus
  for (const side of [1, -1]) {
    s.ell(-0.006, side * 0.032, hz + 0.06, 0.01, 0.008, 0.011, fd); // oren
    s.ell(0.044, side * 0.016, hz + 0.046, 0.004, 0.004, 0.004, plain('#1a120c', true)); // ogen van de beer
  }
}
function beard(s, hz, hair, full) { // volle baard met snor (Vikingen), of enkel een snor (Turken)
  if (full) s.ell(0.024, 0, hz - 0.03, 0.02, 0.031, 0.033, { k: 'cloth', c: rgb(hair), c2: rgb(shade(hair, 0.12)), sw: 0.008 });
  for (const side of [1, -1]) s.cap([0.042, side * 0.002, hz - 0.011], [0.038, side * 0.022, hz - 0.019], 0.0036, cloth(shade(hair, -0.05)));
}

// capped = schilddak: een schild ligt vlak op de helm, dus geen kam of pluim
function head(s, L, hz, skin, capped = false) {
  const C = civOf(L);
  const vill = isVill(L);
  const hair = C.hair || (C.hairs || HAIR)[(L.skin || 0) % (C.hairs || HAIR).length];
  s.ell(0.004, 0, hz + 0.004, 0.036, 0.033, 0.037, plain(skin)); // schedel
  s.ell(0.014, 0, hz - 0.016, 0.026, 0.026, 0.022, plain(skin)); // kaak en kin
  for (const side of [1, -1]) s.ell(0.028, side * 0.017, hz - 0.004, 0.01, 0.009, 0.009, plain(skin)); // jukbeenderen
  s.ell(0.04, 0, hz - 0.004, 0.006, 0.008, 0.008, plain(shade(skin, -0.08))); // neus
  face(s, L, hz, skin, hair);
  // baard bij een deel van de mannen (niet bij de elite met een eigen uitzicht); Babylon: een lange, gekrulde baard
  if (!L.look && !L.barb && !C.shave && (C.fullBeard || C.mous)) beard(s, hz, hair, C.fullBeard || (L.skin || 0) % 2 === 1);
  else if (!L.look && !L.barb && !C.shave && (C.beard || (L.skin || 0) % 2 === 1)) {
    if (C.beard) s.rcone([0.027, 0, hz - 0.02], [0.031, 0, hz - 0.058], 0.019, 0.0145, { k: 'cloth', c: rgb(hair), c2: rgb(shade(hair, 0.12)), sw: 0.008, zs: true }, [0.75, 1, 1]);
    else s.ell(0.026, 0, hz - 0.026, 0.017, 0.027, 0.02, cloth(hair));
  }
  if (L.barb) {
    s.ell(0, 0, hz + 0.008, 0.04, 0.038, 0.034, metal('#5c5f63'));
    s.cap([0, 0.034, hz + 0.02], [0.0, 0.07, hz + 0.075], 0.007, plain('#efe6d2'));
    s.cap([0, -0.034, hz + 0.02], [0.0, -0.07, hz + 0.075], 0.007, plain('#efe6d2'));
    s.ell(0.025, 0, hz - 0.035, 0.022, 0.028, 0.028, plain('#7a4a24')); // baard
    return;
  }
  if (L.look === 'hoplite') { corinth(s, hz, '#c8963e', capped ? null : L.team || '#b03a2e'); return; }
  if (L.look === 'samurai' || L.look === 'yabusame') { kabuto(s, hz, capped); return; }
  if (L.look === 'noble') { // edelman: gouden kroon
    s.ell(-0.006, 0, hz + 0.01, 0.039, 0.037, 0.034, plain(hair), hz - 0.005);
    s.cyl(0, 0, 0.04, hz + 0.02, hz + 0.042, { k: 'gold' });
    for (let k = 0; k < 6; k++) { const an = (k / 6) * TAU; s.cone(Math.cos(an) * 0.036, Math.sin(an) * 0.036, 0.01, hz + 0.042, hz + 0.065, { k: 'gold' }); }
    s.ell(0.04, 0, hz + 0.032, 0.006, 0.006, 0.006, plain('#c0392b', true));
    return;
  }
  if (L.look === 'priest') { // priester: kap over het hoofd, witte baard
    s.ell(0.024, 0, hz - 0.028, 0.017, 0.028, 0.024, cloth('#ebe7df'));
    s.ell(-0.014, 0, hz + 0.008, 0.042, 0.043, 0.048, cloth(shade(L.body || '#ece4d0', -0.06)), hz - 0.045);
    s.ell(-0.02, 0, hz - 0.03, 0.03, 0.05, 0.026, cloth(shade(L.body || '#ece4d0', -0.12))); // kap valt op de schouders
    return;
  }
  if (L.look === 'lionguard') { // hoge muts met gouden banden, lange baard
    s.rcone([0.03, 0, hz - 0.016], [0.033, 0, hz - 0.066], 0.02, 0.016, { k: 'cloth', c: rgb('#1f1a16'), c2: rgb('#3a3028'), sw: 0.006, zs: true }, [0.7, 1, 1]);
    s.frustum(0, 0, 0.038, 0.035, hz, hz + 0.078, cloth('#244e8f'), null, true);
    for (const z of [hz + 0.004, hz + 0.07]) s.frustum(0, 0, 0.0395, 0.039, z, z + 0.01, metal('#e0b23a'));
    return;
  }
  if (L.look === 'immortal') { s.frustum(0, 0, 0.039, 0.037, hz + 0.004, hz + 0.052, cloth('#e8dcc0'), null, true); s.frustum(0, 0, 0.0405, 0.04, hz + 0.02, hz + 0.032, cloth('#1f9a9a')); return; }
  if (L.look === 'peltast') { // Frygische muts: de punt krult naar voren, flappen over de oren
    const m = cloth('#8a3a2a');
    s.ell(0, 0, hz + 0.012, 0.039, 0.037, 0.038, m, hz - 0.004);
    s.rcone([-0.004, 0, hz + 0.04], [0.026, 0, hz + 0.068], 0.02, 0.01, m);
    for (const side of [1, -1]) s.ell(0.006, side * 0.034, hz - 0.02, 0.016, 0.008, 0.024, m);
    return;
  }
  if (L.look === 'camel') { // kamelenruiter: blauwe hoofddoek met een gouden band, de doek hangt in de nek
    const sc = cloth('#2f6fb5');
    s.ell(-0.004, 0, hz + 0.014, 0.043, 0.041, 0.043, sc, hz - 0.012);
    s.ell(0.0, 0, hz + 0.02, 0.0445, 0.0425, 0.007, { k: 'gold' });
    s.ell(-0.032, 0, hz - 0.028, 0.02, 0.04, 0.05, cloth('#2a5f9c'));
    for (const side of [1, -1]) s.ell(-0.006, side * 0.036, hz - 0.03, 0.02, 0.012, 0.04, sc);
    return;
  }
  if (L.look === 'nemes') { // wagenmenner: gestreepte hoofddoek (blauw en goud) met slippen op de borst
    const nm = { k: 'cloth', c: rgb('#2a5fa8'), c2: rgb('#d9b04a'), sw: 0.0085, zs: true };
    s.ell(-0.006, 0, hz + 0.014, 0.044, 0.043, 0.044, nm, hz - 0.006);
    s.ell(-0.03, 0, hz - 0.03, 0.022, 0.04, 0.05, nm);
    for (const side of [1, -1]) s.cap([0.0, side * 0.042, hz - 0.01], [0.022, side * 0.034, hz - 0.075], 0.013, nm);
    s.ell(0.0, 0, hz + 0.006, 0.045, 0.044, 0.006, { k: 'gold' });
    s.ell(0.044, 0, hz + 0.03, 0.007, 0.006, 0.01, { k: 'gold' }); // uraeus
    return;
  }
  if (L.look === 'chukonu') { cnHelm(s, hz, '#3a3436', capped, null); return; }
  if (L.look === 'firelancer') { cnHelm(s, hz, '#aab1bb', capped, L.team || '#c0392b'); return; }
  if (L.look === 'janissary') { beard(s, hz, '#1f1a16', false); bork(s, hz); return; }
  if (L.look === 'berserker') { beard(s, hz, '#8a5a2a', true); bearHead(s, hz); return; }
  if (L.look === 'huskarl') { beard(s, hz, '#a8642e', true); spangen(s, { ...L, helmet: '#9aa3ad' }, hz, capped); return; }
  if (L.look === 'mahout') { s.ell(0, 0, hz + 0.022, 0.043, 0.041, 0.034, cloth('#efe6d2')); s.ell(0.01, 0, hz + 0.03, 0.044, 0.042, 0.012, cloth('#d0a63a')); return; }
  if (L.helmet) {
    const st = C.helm === 'jingasa' && L.armor ? 'kabuto' : C.helm;
    if (st === 'corinth') corinth(s, hz, L.plate ? '#d8a64e' : '#c8963e', L.team && (L.armor || (L.kit || '').includes('P')) && !capped ? L.team : null);
    else if (st === 'khat') khat(s, hz, L.team || '#2f6fb5');
    else if (st === 'jingasa') jingasa(s, hz, hair);
    else if (st === 'kabuto') kabuto(s, hz, capped);
    else if (st === 'cone') coneHelm(s, L, hz, hair);
    else if (st === 'tiara') { if (L.armor) persianHelm(s, L, hz); else bashlyk(s, hz, shade(L.team || '#7a2b5a', -0.1)); }
    else if (st === 'cnhelm') cnHelm(s, hz, L.helmet, capped, L.team && (L.armor || (L.kit || '').includes('P')) ? L.team : null);
    else if (st === 'chichak') chichak(s, L, hz, capped);
    else if (st === 'spangen') spangen(s, L, hz, capped);
    else nasalHelm(s, L, hz, capped);
    return;
  }
  if (L.hat && L.weapon === 'bow') { // boogschutter: kap, of het hoofddeksel van zijn volk
    const a = C.arch;
    if (a === 'khat') khat(s, hz, L.team);
    else if (a === 'petasos') petasos(s, hz, '#7a5a3a', hair);
    else if (a === 'jingasa') jingasa(s, hz, hair);
    else if (a === 'band') fillet(s, hz, hair, L.team || '#b8322a');
    else if (a === 'cap') bashlyk(s, hz, L.hat);
    else if (a === 'cnhelm') cnHelm(s, hz, L.armor ? L.hat : '#3a3436', false, null);
    else if (a === 'turban') turban(s, hz, '#efe9dc', hair, L.team || null);
    else if (a === 'woolcap') woolCap(s, hz, shade(L.hat, -0.1), hair);
    else s.ell(-0.004, 0, hz + 0.004, 0.043, 0.041, 0.046, cloth(L.hat), hz - 0.03);
    return;
  }
  if (L.hat) {
    const h = C.head;
    if (h === 'kasa') kasa(s, hz, L.hat, hair);
    else if (h === 'petasos') petasos(s, hz, '#8a6640', hair);
    else if (h === 'khat') khat(s, hz, null);
    else if (h === 'band') fillet(s, hz, hair, '#b8322a');
    else if (h === 'cap') bashlyk(s, hz, shade(vill && C.vill ? C.vill[((L.skin || 0) + 1) % C.vill.length] : L.hat, 0.1));
    else if (h === 'douli') douli(s, hz, L.hat, hair);
    else if (h === 'turban') turban(s, hz, '#efe9dc', hair, (L.skin || 0) % 2 ? '#a8322a' : null);
    else if (h === 'woolcap') woolCap(s, hz, shade(vill && C.vill ? C.vill[((L.skin || 0) + 2) % C.vill.length] : L.hat, -0.12), hair);
    else strawHat(s, hz, L.hat, hair);
    return;
  }
  if (C.head === 'band') { fillet(s, hz, hair, '#b8322a'); return; }
  s.ell(-0.006, 0, hz + 0.01, 0.039, 0.037, 0.034, cloth(hair), hz - 0.005);
  s.ell(-0.022, 0, hz - 0.012, 0.022, 0.034, 0.024, cloth(hair)); // achterhoofd
  if (C.foot === 'zori' || C.bun) s.cap([-0.016, 0, hz + 0.044], [0.012, 0, hz + 0.05], 0.0065, cloth(hair)); // Yamato, Chinezen: haarknot
  if (C.kilt) for (const side of [1, -1]) s.ell(-0.008, side * 0.032, hz - 0.012, 0.022, 0.012, 0.03, cloth(hair)); // Egypte: haar tot op de schouders
  else for (const side of [1, -1]) s.ell(0.002, side * 0.035, hz - 0.002, 0.008, 0.005, 0.011, plain(shade(skin, -0.06))); // oren
}

// kledij, wapens en houding volgens de opties van de getekende figuur (zelfde namen)
// mode: idle (rustig ademen en van been wisselen), walk, run, work, atk, die (vallen: f 0..7, blijft liggen)
const HIP = 0.225; // hoogte van de heupen als hij recht staat
export function person(s, L, mode, f, seated = null) {
  const ph = f / 8; // plaats in de cyclus
  const run = mode === 'run' && !seated; const walk = (mode === 'walk' || run) && !seated; const work = mode === 'work'; const atk = mode === 'atk';
  const die = mode === 'die' && !seated; const dt = die ? Math.min(1, (f + 1) / 7.5) : 0;
  const idle = !walk && !work && !atk && !die;
  const G = run ? GAITS.run : GAITS.walk;
  const sw = walk ? Math.cos(TAU * (ph - 0.06)) : 0; // armen: + = rechterarm naar voren (samen met het linkerbeen)
  const br = idle ? Math.sin(ph * TAU) : 0; // ademen
  const skin = SKIN[L.skin || 0];
  const C = civOf(L); const vill = isVill(L);
  const body = (vill && C.vill ? C.vill[(L.skin || 0) % C.vill.length] : L.body) || '#8b6a43';
  const pants = L.leg || C.leg || shade(body, -0.42);
  const bare = !!C.bare; const shoe = C.foot || 'boot';
  const chest = (vill && C.chest && (L.skin || 0) % 2 === 0) || L.look === 'berserker'; // blote borst (Egypte, berserker)
  const greaves = C.greaves && !vill && (L.armor || L.look === 'hoplite');
  const base = seated ? seated : 0;
  const boots = '#3a2a1c';
  const priest = L.look === 'priest' && !seated;
  // houding: hoogte van de heupen, voorover hellen, draaien van heupen en schouders, het gewicht naar voren
  const swing = !atk ? null : L.weapon === 'bow' || L.look === 'chukonu' || L.look === 'janissary' || L.weapon === 'lance' ? null
    : L.look === 'peltast' ? THROW : L.weapon === 'tool' ? WORK : L.weapon === 'spear' || L.look === 'hoplite' || L.look === 'lionguard' || L.look === 'immortal' || L.roof ? THRUST : SLASH;
  let bob = 0; let lean = 0; let twist = 0; let hipTw = 0; let roll = 0; let step = 0;
  if (walk) { // wandelen: het hoogst boven het standbeen; lopen: het laagst, met een zweefmoment tussen de passen
    const c = Math.cos(2 * TAU * (ph - G.D / 2));
    bob = run ? -0.012 - 0.011 * c : -0.0065 + 0.0065 * c;
    lean = run ? 0.2 : 0.055; hipTw = -(run ? 0.26 : 0.17) * sw; twist = (run ? 0.3 : 0.16) * sw;
    roll = 0.035 * Math.sin(TAU * (ph + 0.02));
  } else if (work) { const W = WORK; const k = L.tool === 'hoe' ? 1.15 : 1; lean = K(W.lean, f) * k + 0.1; twist = K(W.twist, f); step = K(W.step, f); bob = -0.012 - Math.max(0, lean) * 0.03; } else if (atk) {
    if (swing) { const q = seated ? 0.55 : 1; lean = K(swing.lean, f) * q; twist = K(swing.twist, f) * q; step = seated ? 0 : K(swing.step, f); }
    if (!seated) { bob = -0.014 - Math.max(0, step) * 0.25; hipTw = twist * 0.35; }
  } else if (die) { const q = sm(dt / 0.45); const e = sm((dt - 0.5) / 0.5); bob = -0.085 * q * (1 - e * 0.75); lean = -0.35 * q * (1 - e * 0.6); twist = -0.3 * q; step = -0.02 * q; } else if (!seated) { roll = 0.018 + br * 0.006; bob = -0.001 + br * 0.0008; hipTw = 0.1; twist = -0.06; lean = 0.015 + br * 0.008; } else lean = br * 0.008;
  if (seated && mode === 'ride') lean = 0.22;
  if (L.push) { lean = walk ? 0.42 : 0.2; twist *= 0.3; bob -= walk ? 0.016 : 0.006; step = walk ? 0.02 : 0; }
  const hipZ = base + (seated ? 0.04 : HIP + bob); const shZ = hipZ + 0.145 + br * 0.0012; const hz = shZ + 0.052;
  const i0 = s.prims.length; // vanaf hier: de vormen van deze figuur
  // romp: breder dan diep, smal in de taille en breed in de borst (een taps toelopende vorm, platgedrukt)
  const TS = [0.78, 1.22, 1];
  const low = (p) => { if (p) p.lo = 1; return p; }; // hoort bij de heupen (rok, gordel, schede) en draait minder mee
  const torso = (d, m, z0 = hipZ) => s.rcone([0, 0, z0], [0.003, 0, shZ - 0.033], 0.04 + d, 0.047 + d, m, TS);
  // benen: dij en scheen lopen taps toe, met een kuit, een laars met omslag en een voet
  let spread = 0; // hoe ver de knieën uit elkaar staan (de rok gaat mee open)
  const hipM = rotZ(hipTw);
  for (const side of [1, -1]) {
    if (seated) {
      const wy = L.straddle || 0.075; // hoe breed de benen uiteen (op een kameel breder)
      const hip = [0, side * 0.03, hipZ];
      const knee = [0.065, side * wy, hipZ - 0.016]; const foot = [0.05, side * (wy + 0.005), hipZ - 0.125];
      s.rcone(hip, knee, 0.026, 0.0165, cloth(pants));
      s.rcone(knee, foot, 0.0165, 0.0105, cloth(pants));
      s.rcone(lerp3(knee, foot, 0.4), foot, 0.0165, 0.013, leather(boots));
      s.rcone([foot[0] - 0.006, foot[1], foot[2] - 0.008], [foot[0] + 0.026, foot[1], foot[2] - 0.02], 0.012, 0.009, leather(boots), [1, 1, 0.85]);
      continue;
    }
    const hj = mulV(hipM, [0, side * 0.03, 0]);
    const hip = [hj[0] + step, hj[1], hipZ - side * roll * 0.03];
    // de voet: op de grond of in de zwaai (gaits.js); in een gevecht een wijde stand, linkervoet voor, rechtervoet achter
    let fx = side > 0 ? 0.016 : -0.012; let fz = 0; let fa = 0; let fy = 0.033;
    if (walk) { [fx, fz, fa] = legAt(ph + (side > 0 ? 0 : 0.5), G); fy = run ? 0.02 : 0.026; if (C.long) fx *= 0.78; } else if (atk) { fx = side > 0 ? 0.066 : -0.062; fy = 0.042; if (side < 0) { fa = -0.5; fz = 0.012; } } else if (work) { fx = side > 0 ? 0.05 : -0.045; fy = 0.043; } else if (die) { const q = sm(dt / 0.8); fx += side > 0 ? 0.03 * q : -0.01; fy += 0.016 * q; fa = 0.3 * q; } else if (idle && side > 0) fy = 0.04;
    const ank = [fx, side * fy, 0.026 + fz]; // enkel
    const [knee, foot] = ik(hip, ank, 0.104, 0.1025, [1, side * (atk || work ? 0.28 : 0.12), 0]);
    spread = Math.max(spread, Math.abs(knee[0] - step));
    const sh = shoe === 'shoe' ? '#7a4a22' : boots;
    if (!priest) {
      const lm = bare ? plain(skin) : cloth(pants);
      s.rcone(hip, knee, C.long ? 0.017 : 0.027, C.long ? 0.0145 : 0.0165, lm); // dij (smal onder een lang kleed)
      s.rcone(knee, foot, 0.0165, 0.0105, lm); // scheen
      const cf = lerp3(knee, foot, 0.28); s.ell(cf[0] - 0.006, cf[1], cf[2], 0.0155, 0.0155, 0.028, lm); // kuit
      if ((walk || atk || work) && !C.long) s.rcone(hip, lerp3(hip, knee, 0.5), 0.0335, 0.027, cloth(C.kilt && vill ? '#e8e1cf' : shade(body, -0.08))); // de tuniek valt over de dij
      if (shoe === 'boot' || shoe === 'shoe') {
        s.rcone(lerp3(knee, foot, shoe === 'boot' ? 0.44 : 0.74), foot, 0.0172, 0.0135, leather(sh)); // laars of schoen
        if (shoe === 'boot') { const cu = lerp3(knee, foot, 0.42); s.rcone(cu, lerp3(knee, foot, 0.5), 0.0186, 0.0182, leather(shade(boots, 0.18))); } // omslag
        if (C.wraps) s.rcone(lerp3(knee, foot, 0.32), lerp3(knee, foot, 0.8), 0.0178, 0.0142, { k: 'cloth', c: rgb(C.wraps), c2: rgb(shade(C.wraps, -0.2)), sw: 0.006, zs: true }); // beenwindsels (Vikingen)
      } else if (shoe === 'zori') s.rcone(lerp3(knee, foot, 0.36), lerp3(knee, foot, 0.9), 0.0174, 0.013, cloth(C.leg || '#2a2a30')); // beenwindsels
      else for (const q of [0.6, 0.78, 0.93]) s.rcone(lerp3(knee, foot, q), lerp3(knee, foot, q + 0.04), 0.0134 - q * 0.003, 0.0132 - q * 0.003, leather('#5a3a1e')); // riempjes van de sandalen
      if (greaves) s.rcone(lerp3(knee, foot, 0.02), lerp3(knee, foot, 0.82), 0.0186, 0.0144, metal('#c8963e')); // scheenplaten
    }
    // voet en zool, gekanteld met de hiel of de tenen omhoog
    const fm = shoe === 'sandal' ? plain(skin) : shoe === 'zori' ? plain('#efe9dc') : leather(sh);
    const ca = Math.cos(fa); const sa = Math.sin(fa); const FP = (x, z) => [foot[0] + ca * x - sa * z, foot[1] + side * 0.12 * x, foot[2] + sa * x + ca * z];
    s.rcone(FP(-0.008, -0.012), FP(0.03, -0.015), 0.0125, 0.0098, fm, [1, 1, 0.82]); // voet
    s.oell(FP(0.011, -0.023), [[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]], [0.03, 0.0135, 0.0035], plain(shoe === 'sandal' || shoe === 'zori' ? '#8a6a3a' : '#1a120c')); // zool
  }
  const iUp = s.prims.length; // vanaf hier: heupen, romp, armen en hoofd (houding achteraan)
  const skirt = (d, m, z0, z1, r0, r1) => low(s.frustum(0, 0, r0 + d, r1 + d, z0, z1, m, [0.86 + Math.max(0, spread - 0.03) * 5.5, 1.1, 1]));
  // priester: een lange pij tot op de voeten, met een donkere zoom
  if (priest) {
    const ps = [0.88 + spread * 5, 1.06, 1];
    low(s.frustum(0, 0, 0.068, 0.046, 0.012, hipZ + 0.03, cloth(shade(body, -0.04)), ps));
    low(s.frustum(0, 0, 0.0695, 0.066, 0.012, 0.03, cloth(shade(body, -0.28)), ps));
  }
  // mantel in teamkleur (achter, van de schouders tot over de knieën), met een speld op de schouder
  const cape = L.team && !L.barb && (L.weapon === 'spear' || L.weapon === 'sword' || L.look === 'hoplite');
  if (cape) {
    // bij het lopen waait hij naar achter op
    const cb = run ? 0.075 + 0.012 * Math.sin(2 * TAU * ph) : walk ? 0.02 + 0.008 * Math.sin(2 * TAU * ph) : atk ? 0.02 : 0;
    s.rcone([-0.03, 0, shZ - 0.012], [-0.046 - cb, 0.006 * sw, (seated ? hipZ - 0.02 : hipZ - 0.085) + cb * 0.35], 0.046, 0.064, cloth(shade(L.team, -0.2)), [0.24, 1.12, 1]);
    s.ell(0.026, 0.05, shZ - 0.006, 0.008, 0.008, 0.008, { k: 'gold' });
  }
  // romp, tuniek met een rok tot boven de knieën en een zoom, gordel met gesp
  torso(0, chest ? plain(skin) : cloth(body));
  if (!seated) s.ell(0.002, 0, hipZ + 0.03, 0.041, 0.055, 0.032, chest ? plain(skin) : cloth(body)); // middel: vult de gordel ook als hij vooroverbuigt
  if (chest) { // blote borst: borstspieren en een navel
    for (const side of [1, -1]) s.ell(0.026, side * 0.022, shZ - 0.05, 0.012, 0.022, 0.014, plain(shade(skin, -0.03)));
    s.ell(0.032, 0, hipZ + 0.05, 0.003, 0.004, 0.004, plain(shade(skin, -0.25)));
  }
  if (!seated && !priest) {
    if (C.kilt && vill) { // linnen schort met fijne plooien en een voorschoot
      skirt(0, { k: 'cloth', c: rgb('#f1ece0'), c2: rgb('#ddd5c0'), sw: 0.0045 }, hipZ - 0.075, hipZ + 0.03, 0.06, 0.046);
      low(s.ell(0.054 + Math.max(0, spread - 0.03) * 0.3, 0.004, hipZ - 0.02, 0.006, 0.02, 0.05, cloth('#e8e1cf')));
    } else {
      // tuniek tot boven de knie, of een lang kleed (Babylon, de elite van Perzië) met een zoom: franje, een gekleurde band of donker
      const lo = C.long ? hipZ - 0.15 : hipZ - 0.05; const r0 = C.long ? 0.066 : 0.062; const hi = hipZ + 0.03;
      skirt(0, cloth(shade(body, -0.08)), lo, hi, r0, 0.046);
      const bh = C.fringe ? 0.018 : C.hem || C.trim ? 0.013 : 0.009;
      const hm = C.fringe ? { k: 'cloth', c: rgb('#e0b23a'), c2: rgb('#8a6a1e'), sw: 0.0032 } : C.trim ? { k: 'gold' } : cloth(C.hem || shade(body, -0.32));
      skirt(0.0015, hm, lo, lo + bh, r0, r0 + (0.046 - r0) * (bh / (hi - lo)));
      if (C.trim && !L.armor) s.rcone([0.044, 0, lo + 0.01], [0.034, 0, shZ - 0.03], 0.0055, 0.005, { k: 'gold' }, [0.6, 1, 1]); // Perzië: gouden boord vooraan
    }
  }
  if (C.collar && (vill || !L.armor)) { // Egypte: brede halskraag van goud en blauw
    s.ell(0.004, 0, shZ - 0.012, 0.042, 0.062, 0.02, { k: 'gold' }, shZ - 0.028);
    s.ell(0.008, 0, shZ - 0.018, 0.04, 0.064, 0.012, cloth('#2a5fa8'), shZ - 0.028);
  } else s.ell(0.014, 0, shZ - 0.008, 0.03, 0.036, 0.012, cloth(shade(body, -0.25))); // kraag
  if (C.lapel && !L.armor) for (const side of [1, -1]) s.cap([0.026, side * 0.036, shZ - 0.01], [0.04, -side * 0.006, hipZ + 0.05], 0.0055, cloth(C.lapel)); // Yamato: overslag van de kimono
  if (C.sash && !L.armor) { // Yamato, Turken: brede sjerp met een knoop op de rug (janitsaar: in de teamkleur)
    const sc = L.look === 'janissary' && L.team ? L.team : C.sash;
    skirt(-0.0005, cloth(sc), hipZ + 0.008, hipZ + 0.042, 0.0505, 0.05);
    low(s.ell(-0.042, 0, hipZ + 0.026, 0.01, 0.018, 0.012, cloth(shade(sc, -0.1))));
  } else {
    skirt(-0.0005, leather('#3e2a18'), hipZ + 0.016, hipZ + 0.03, 0.05, 0.0495); // gordel
    low(s.ell(0.043, 0, hipZ + 0.023, 0.005, 0.011, 0.009, L.armor || L.look ? { k: 'gold' } : metal('#8e959f'))); // gesp
  }
  if (!L.armor && !L.look && !seated) low(s.ell(0.012, -0.056, hipZ + 0.004, 0.016, 0.012, 0.022, leather('#6b4523'))); // buidel
  if (L.armor && !L.plate) {
    // maliën; schubben in Babylon, Perzië en Egypte; gelakte lamellen in Yamato
    const am = C.foot === 'zori' || C.lam ? { k: 'lamellar', c: rgb(C.lam ? '#4a4e58' : '#2a2630'), c2: rgb(L.team || '#b8322a') } : C.long || C.trim || C.kilt ? { k: 'scale', c: rgb(C.kilt ? '#c8963e' : '#a7a9a6') } : mail('#b2bac4');
    torso(0.004, am, hipZ + 0.01);
    if (!seated) skirt(0.002, am.k === 'mail' ? mail('#a3abb5') : am, hipZ - 0.042, hipZ + 0.02, 0.062, 0.05); // rok van maliën, schubben of lamellen
  }
  if (L.armor && L.plate) {
    torso(0.006, metal('#dfe4ea'), hipZ + 0.018);
    s.rcone([0.034, 0, hipZ + 0.035], [0.036, 0, shZ - 0.04], 0.012, 0.016, metal('#eef2f6'), [0.6, 1, 1]); // rib van de borstplaat
    if (!seated) for (const dz of [0, -0.02]) skirt(0.004, metal(dz ? '#c3cad3' : '#d3d9e0'), hipZ + dz - 0.012, hipZ + dz + 0.006, 0.06, 0.054); // heupplaten
  }
  if (L.look === 'noble') { s.rcone([-0.03, 0, shZ - 0.012], [-0.044, 0, hipZ - 0.06], 0.05, 0.06, cloth('#5b2a7a'), [0.34, 1.08, 1]); skirt(0.001, { k: 'gold' }, hipZ + 0.016, hipZ + 0.03, 0.05, 0.0495); }
  if (L.look === 'hoplite') { torso(0.004, metal('#c8963e'), hipZ + 0.012); s.rcone([0.032, 0, hipZ + 0.04], [0.034, 0, shZ - 0.04], 0.012, 0.015, metal('#d8a64e'), [0.55, 1, 1]); }
  if (L.look === 'samurai') { // gelakt lamellenpantser met rood koord, een rok van platen en schouderplaten
    const lm = { k: 'lamellar', c: rgb('#1e1d22'), c2: rgb('#b8322a') };
    torso(0.005, lm, hipZ + 0.005);
    if (!seated) skirt(0.003, lm, hipZ - 0.06, hipZ + 0.02, 0.07, 0.052);
    for (const side of [1, -1]) s.box(-0.026, side > 0 ? 0.052 : -0.074, shZ - 0.07, 0.026, side > 0 ? 0.074 : -0.052, shZ - 0.004, lm);
  }
  if (L.look === 'nemes') { // blote borst met een brede halskraag (goud en blauw) en een witte schort
    s.ell(0.004, 0, shZ - 0.014, 0.044, 0.064, 0.02, { k: 'gold' }, shZ - 0.03);
    s.ell(0.008, 0, shZ - 0.02, 0.042, 0.066, 0.012, cloth('#2a5fa8'), shZ - 0.03);
    if (!seated) skirt(0.002, cloth('#f1ebdc'), hipZ - 0.055, hipZ + 0.028, 0.062, 0.046);
  }
  if (L.look === 'chukonu') torso(0.004, { k: 'lamellar', c: rgb('#5a3a22'), c2: rgb(L.team || '#b8322a') }, hipZ + 0.03); // vest van gelakte leren lamellen
  if (L.look === 'firelancer') { // ijzeren lamellen met rood koord en schouderplaten
    const lm = { k: 'lamellar', c: rgb('#4a4e58'), c2: rgb('#b8322a') };
    torso(0.005, lm, hipZ + 0.005);
    if (!seated) skirt(0.003, lm, hipZ - 0.06, hipZ + 0.02, 0.07, 0.052);
    for (const side of [1, -1]) s.box(-0.026, side > 0 ? 0.052 : -0.074, shZ - 0.06, 0.026, side > 0 ? 0.074 : -0.052, shZ - 0.004, lm);
  }
  if (L.look === 'janissary') s.rcone([0.044, 0, hipZ - 0.13], [0.036, 0, shZ - 0.03], 0.0055, 0.005, { k: 'gold' }, [0.6, 1, 1]); // boord van de kaftan
  if (L.look === 'berserker') { // berenvel over de rug, met de poten over de schouders
    const fu = { k: 'fur', c: rgb('#4a3424') };
    s.rcone([-0.032, 0, shZ + 0.01], [-0.05, 0, hipZ - 0.06], 0.05, 0.064, fu, [0.36, 1.1, 1]);
    for (const side of [1, -1]) s.rcone([0.0, side * 0.052, shZ + 0.004], [0.032, side * 0.04, shZ - 0.05], 0.016, 0.012, fu);
  }
  if (L.look === 'huskarl') { // lange maliënkolder tot op de knieën
    torso(0.004, mail('#b2bac4'), hipZ + 0.01);
    if (!seated) skirt(0.002, mail('#a3abb5'), hipZ - 0.1, hipZ + 0.02, 0.068, 0.05);
    for (const side of [1, -1]) s.ell(0, side * 0.058, shZ - 0.01, 0.024, 0.02, 0.017, mail('#a3abb5'));
  }
  if (L.team && !L.barb && L.weapon && L.weapon !== 'tool') s.rcone([0.03, 0, hipZ - 0.03], [0.035, 0, shZ - 0.034], 0.024, 0.026, cloth(L.team), [0.4, 1.5, 1]); // wapenrok
  if (L.armor) for (const side of [1, -1]) {
    s.ell(0, side * 0.06, shZ - 0.004, L.plate ? 0.03 : 0.025, L.plate ? 0.025 : 0.02, L.plate ? 0.02 : 0.017, metal(L.plate ? '#cfd6de' : '#9aa3ad'));
    if (L.plate) s.ell(0, side * 0.062, shZ - 0.02, 0.028, 0.023, 0.011, metal('#b7bfc8')); // tweede schouderplaat
  }
  const shielded = L.weapon === 'spear' || L.weapon === 'sword' || L.look === 'hoplite' || L.look === 'lionguard' || L.look === 'immortal' || L.look === 'peltast' || L.look === 'huskarl';
  const twoHand = L.look === 'chukonu' || (L.look === 'janissary' && atk); // beide handen aan het wapen (zie rechts)
  const roof = !!L.roof && shielded && !seated; // formatie Schilddak
  // schouders (de lijn van schouder tot schouder) en een smallere hals
  s.cap([0, 0.04, shZ - 0.012], [0, -0.04, shZ - 0.012], 0.02, chest ? plain(skin) : cloth(body));
  s.rcone([0.002, 0, shZ - 0.008], [0.006, 0, hz - 0.018], 0.0172, 0.0138, plain(shade(skin, -0.08)));
  const iH = s.prims.length;
  head(scl(s, [0, 0, hz], 0.9), L, hz, skin, roof);
  const iH1 = s.prims.length;
  // boogschutters draaien zijdelings (linkerschouder naar het doel); hun handen mikken in de wereld (W = terug naar de romp)
  const aim = L.weapon === 'bow' && atk; if (aim) { twist = -0.62; hipTw = -0.2; }
  const upM = mulM(rotZ(twist), mulM(rotX(roll), rotY(lean))); const upC = [0, 0, hipZ];
  const W = (q) => { const d = sub(q, [step, 0, hipZ]); return add(upC, [upM[0] * d[0] + upM[3] * d[1] + upM[6] * d[2], upM[1] * d[0] + upM[4] * d[1] + upM[7] * d[2], upM[2] * d[0] + upM[5] * d[1] + upM[8] * d[2]]); };
  // armen
  const shL = [0, 0.061, shZ - 0.012]; const shR = [0, -0.061, shZ - 0.012];
  const chopHand = (q) => ({ p: [K(CHOP.x, q), -0.026, shR[2] + K(CHOP.z, q)], rot: K(CHOP.rot, q) });
  const chop = (kind, q) => { const h = chopHand(q); tool(s, kind, armTo(s, shR, h.p, sleeve, skin, [-0.35, -0.9, -0.3]), h.rot); };
  const sleeve = chest ? skin : shade(body, -0.05);
  const carry = L.carry;
  const swing1 = run ? 0.85 : 0.42; const elb = run ? 1.45 : 0.3; // armen: gestrekt bij het wandelen, gebogen bij het lopen
  let leftAng = walk ? -sw * swing1 + (run ? -0.1 : 0) : 0.06; // (tegengesteld aan het linkerbeen)
  if (carry === 'wood') leftAng = Math.PI - 0.5;
  // schild links (schilddak: hetzelfde schild, met de linkerarm boven het hoofd gehouden)
  if (shielded) {
    if (!roof) arm(s, shL, atk ? 0.95 : 0.6 + (run ? 0.1 : 0), sleeve, skin, 0.9);
    const big = L.look === 'hoplite' || L.look === 'huskarl';
    const sc = L.look === 'hoplite' ? '#c8963e' : L.look === 'lionguard' ? '#2c5fae' : L.look === 'immortal' ? '#a07a46' : L.look === 'peltast' ? '#8a6238' : L.team || '#8a6238';
    const kit = L.kit || '';
    const wide = kit.includes('S') && !L.look; // schildmuur: een groter schild met een ijzeren rand
    const rz = (L.weapon === 'sword' && !L.look ? 0.085 : big ? 0.09 : 0.07) * (wide ? 1.3 : 1);
    const rw = (big ? 0.085 : 0.065) * (wide ? 1.15 : 1);
    const em = shade(sc, sc === L.team ? 0.55 : 0.3);
    const boss = kit.includes('G') ? { k: 'gold' } : metal('#c9a23a');
    // vorm per volk: rond (speer) of een puntschild (zwaard); Egypte boven rond, Yamato recht, Perzië gevlochten riet,
    // Griekenland de grote bronzen aspis. Rand, beschildering en embleem tekent het materiaal (scherpe randen, geen eitjes).
    // Bij een schilddak ligt hetzelfde schild (vorm, maat, kleuren) boven het hoofd.
    const shape = L.barb ? 'round' : C.shield || (L.weapon === 'sword' ? 'heater' : 'round');
    const hop = L.look === 'hoplite';
    const asp = shape === 'aspis';
    const rimC = asp ? (kit.includes('G') ? '#d9ad3c' : '#c8963e') : shape === 'arch' ? '#6b4523' : shape === 'tate' ? '#1e1c20' : shape === 'spara' || shape === 'pelte' ? '#5a3a22'
      : kit.includes('G') ? '#d9ad3c' : wide || L.armor ? '#8e959f' : '#4a3020';
    const rimMetal = asp || rimC === '#8e959f' || rimC === '#d9ad3c';
    const c3 = hop ? L.team || '#b03a2e' : C === CIV_P.none ? em : undefined; // anders goud
    const face = hop ? '#c8963e' : sc;
    const wick = shape === 'spara' || shape === 'pelte'; // vlechtwerk
    const R = shape === 'pelte' ? 0.058 : asp ? (big ? 0.092 : 0.082) : Math.max(rz, rw) * 0.95; // straal van een rond schild
    const pts = shieldOutline(shape, rw, rz); // null = rond
    if (roof) {
      // Schilddak: het schild ligt boven het hoofd met de voorkant naar boven, de lange kant naar voren en de voorrand
      // iets lager (tegen pijlen van voren). De linkerhand houdt de greep onder het midden vast.
      // u = lengte van het schild (naar voren), v = breedte, w = voorkant van het schild
      const tau = 0.14;
      const u = [Math.cos(tau), 0, -Math.sin(tau)]; const v = [0, 1, 0]; const w = [Math.sin(tau), 0, Math.cos(tau)];
      const ax = [u, v, w];
      const c = [0.006, 0.026, hz + (L.look === 'lionguard' ? 0.1 : 0.08)]; // vlak op de helm (de hoge muts van de leeuwenwacht: erboven)
      const at = (k) => add(c, mul(w, k));
      // de elleboog steekt naar buiten (en wat naar achter), zodat je de arm naast het hoofd ziet opgaan
      const grip = add(at(-0.017), mul(v, 0.02));
      armTo(s, shL, grip, sleeve, skin, [-0.3, 1, 0]);
      s.cap(add(grip, mul(u, -0.022)), add(grip, mul(u, 0.022)), 0.005, leather('#3a2414')); // greep onder het schild
      // de bovenkant vangt veel meer zon dan de zijkant: wat donkerder, zodat het schild dezelfde kleur houdt als opzij
      const dim = (m) => (m.k === 'plain' || m.k === 'cloth' ? { ...m, c: m.c.map((x) => x * 0.8) } : m);
      const rimM = dim(rimMetal ? metal(rimC) : plain(rimC));
      const faceM = wick ? { k: 'wicker', c: rgb(shape === 'pelte' ? '#a88a52' : '#b8975a') } : dim(hop ? metal(face) : cloth(face));
      if (!pts) {
        s.oell(c, ax, [R + 0.005, R + 0.005, 0.01], rimM);
        s.oell(at(0.004), ax, [R, R, 0.012], faceM);
      } else { // zelfde omtrek als opzij: a = breedte (langs v), b = lengte (langs u)
        planeShield(s, shieldOutline(shape, rw + 0.006, rz + 0.006), c, v, u, w, -0.006, 0.006, rimM);
        planeShield(s, pts, c, v, u, w, 0.004, 0.013, faceM);
      }
      if (shape === 'spara') s.oell(at(0.014), ax, [rz, 0.013, 0.004], dim(cloth(L.team || sc)));
      else if (!wick && C === CIV_P.none && !L.look) { // zelfde embleem als opzij: een kruis
        s.oell(at(0.014), ax, [rz * 0.7, 0.008, 0.005], dim(plain(em)));
        s.oell(at(0.014), ax, [0.008, rw * 0.7, 0.005], dim(plain(em)));
      } else if (!wick) s.oell(at(0.014), ax, [0.02, 0.02, 0.005], c3 ? dim(plain(c3)) : { k: 'gold' }); // embleem (rond)
      if (!pts && !asp) s.oell(at(0.017), ax, [0.014, 0.014, 0.01], boss);
    } else {
      // in een gevecht houdt hij het schild hoger en meer voor zich
      const sx = atk ? 0.065 : run ? 0.05 : 0.04; const sz = hipZ + (atk ? 0.12 : 0.1);
      const iS = s.prims.length;
      const y0 = 0.084;
      const abs = (q) => q.map(([a, b]) => [sx + a, sz + b]);
      if (shape === 'pelte') { // klein rond schild van vlechtwerk met een leren rand
        s.hcyl('y', sx, sz, R + 0.005, y0 - 0.002, y0 + 0.009, leather(rimC));
        s.hcyl('y', sx, sz, R, y0, y0 + 0.012, { k: 'wicker', c: rgb('#a88a52') });
        s.ell(sx, y0 + 0.014, sz, 0.012, 0.007, 0.012, metal('#c9a23a'));
      } else if (!pts) {
        roundShield(s, sx, sz, R, y0, { face, metal: hop, rim: rimC, rm: rimMetal, emb: hop ? 7 : C.emb, c3, boss: asp ? false : boss });
      } else if (shape === 'spara') { // rechthoek van gevlochten riet met een leren baan in de teamkleur
        flatShield(s, abs(pts), y0, 0.012, { k: 'wicker', c: rgb('#b8975a') });
        const z0 = sz - rz * 1.15; const z1 = sz + rz * 1.1; const ww = rw * 0.95;
        s.box(sx - 0.013, y0 + 0.011, z0 + 0.012, sx + 0.013, y0 + 0.016, z1 - 0.012, cloth(L.team || sc));
        for (const z of [z0 + 0.02, z1 - 0.02]) s.box(sx - ww + 0.006, y0 + 0.011, z - 0.004, sx + ww - 0.006, y0 + 0.015, z + 0.004, leather(rimC));
      } else { // plat schild met een rand van metaal of hout: puntschild, boven rond (Egypte) of recht (Yamato)
        flatShield(s, abs(pts), y0, 0.012, { k: 'banner', c: rgb(face), c2: rgb(rimC), c3: c3 ? rgb(c3) : undefined, emb: C.emb, flat: 1, rm: rimMetal ? 1 : 0, ec: shape === 'heater' ? 0.62 : 0.55 });
      }
      // in een gevecht draait het schild wat naar voren, en wie valt, krijgt het over zich
      const turn = die ? -1.45 * sm(dt / 0.7) : atk ? -0.35 : 0;
      if (turn) poseRange(s.prims, iS, s.prims.length, rotZ(turn), s.pt([0.0, 0.052, sz]));
    }
  } else if (L.weapon === 'bow' && atk) {
    // aanspannen en schieten: boog recht voor zich, de rechterhand haalt een pijl, legt aan, trekt en laat los
    const kit = L.kit || ''; const bl = kit.includes('L') ? 1.4 : 1;
    const B0 = [0.15, 0.03, shZ + 0.015]; const B = W(B0);
    armTo(s, shL, B, sleeve, skin, [-0.3, 0.8, -0.6]);
    const fi = Math.floor(f); const dr = K(BOW_DRAW, f, false);
    const bend = 0.035 + dr * 0.03;
    const top = add(B0, [-0.012 - dr * 0.025, 0, 0.13 * bl]); const bot = add(B0, [-0.012 - dr * 0.025, 0, -0.13 * bl]);
    const p = [top, add(B0, [bend * 0.85 - 0.005, 0, 0.065 * bl]), add(B0, [bend, 0, 0]), add(B0, [bend * 0.85 - 0.005, 0, -0.065 * bl]), bot];
    const cw = (a, b, r, m) => s.cap(W(a), W(b), r, m); // een staafje dat in de wereld gericht is
    for (let k = 0; k < 4; k++) cw(p[k], p[k + 1], 0.006, wood(kit.includes('L') ? '#4a2e18' : '#6b4523'));
    cw(add(B0, [bend - 0.002, 0, -0.012]), add(B0, [bend - 0.002, 0, 0.012]), 0.008, leather('#3a2414')); // greep
    const nock = add(B0, [-0.012, -0.002, 0.0]);
    const anchor = [-0.018, -0.004, shZ + 0.038];
    // de hand: na het schot naar achter, een pijl uit de koker, op de pees en trekken
    const RP = [[0.0, -0.03, shZ + 0.04], [-0.05, -0.07, shZ - 0.02], [-0.06, -0.02, hipZ + 0.2], nock];
    const R = f < 3 ? lerp3(RP[fi], RP[fi + 1], f - fi) : lerp3(nock, anchor, dr);
    armTo(s, shR, W(R), sleeve, skin, [-0.6, -0.8, 0.1]);
    // pees: los recht, aangespannen naar de hand
    if (f >= 3) { cw(top, R, 0.002, plain('#eee6d0')); cw(R, bot, 0.002, plain('#eee6d0')); } else cw(top, bot, 0.002, plain('#eee6d0'));
    // pijl: uit de koker (2), op de pees (3-7)
    const fire = kit.includes('F');
    if (f >= 2) {
      const dir = norm(lerp3([0.1, 0.3, 1], sub(add(B0, [0.05, 0.002, 0.004]), R), f >= 3 ? 1 : (f - 2) * 0.8));
      const tip = add(R, mul(dir, 0.2));
      cw(add(R, mul(dir, -0.008)), tip, 0.0035, wood('#c9a26a'));
      cw(add(tip, mul(dir, -0.012)), add(tip, mul(dir, 0.012)), 0.006, fire ? plain('#ff8a1e', true) : metal('#9aa3ad'));
      cw(add(R, mul(dir, 0.0)), add(R, mul(dir, 0.035)), 0.007, plain('#d24a3a')); // veren
    }
    s.cap([0.04, -0.05, shZ + 0.01], [-0.04, 0.05, hipZ + 0.01], 0.006, leather('#4a2e18')); // riem van de pijlkoker
    for (const q of kit.includes('Q') ? [0, 1] : [0]) {
      const qx = -0.05 - q * 0.01; const qy = 0.02 - q * 0.04;
      s.cyl(qx, qy, 0.018, hipZ + 0.06, hipZ + 0.2, leather(q ? '#5a3a1e' : '#6b4523'));
      s.cyl(qx, qy, 0.0195, hipZ + 0.185, hipZ + 0.2, leather('#3a2414'));
      if (fire) s.ell(qx, qy, hipZ + 0.215, 0.016, 0.016, 0.018, plain('#ff8a1e', true));
      else for (const [dx, dy, col] of [[-0.006, -0.006, '#efe7d6'], [0.006, 0.004, '#d24a3a'], [-0.004, 0.008, '#efe7d6']]) s.cap([qx + dx, qy + dy, hipZ + 0.2], [qx + dx * 1.4, qy + dy * 1.4, hipZ + 0.235], 0.0045, plain(col));
    }
  } else if (L.weapon === 'bow') {
    const hand = arm(s, shL, seated ? 1.1 : walk ? 0.32 - sw * swing1 * 0.5 : 0.3, sleeve, skin, run ? 0.95 : seated ? 0.3 : 0.75);
    // boog in de linkerhand, langs het lichaam, met de bovenste punt wat naar voren
    const c = add(hand, [0.004, 0.006, 0]); const iB = s.prims.length;
    const kit = L.kit || ''; const bl = kit.includes('L') ? 1.4 : 1; // taxusboog: langer
    const p = [[0.0, 0, 0.13 * bl], [0.03, 0, 0.06 * bl], [0.035, 0, 0], [0.03, 0, -0.06 * bl], [0.0, 0, -0.13 * bl]];
    for (let k = 0; k < 4; k++) s.cap(add(c, p[k]), add(c, p[k + 1]), 0.006, wood(kit.includes('L') ? '#4a2e18' : '#6b4523'));
    s.cap(add(c, p[0]), add(c, p[4]), 0.002, plain('#eee6d0'));
    s.cap(add(c, [0.035, 0, -0.012]), add(c, [0.035, 0, 0.012]), 0.008, leather('#3a2414')); // greep
    poseRange(s.prims, iB, s.prims.length, rotY(run ? 1.05 : 0.5), s.pt(c), mul(sub(s.pt([0.035, 0, 0]), s.pt([0, 0, 0])), -1));
    s.cap([0.04, -0.05, shZ + 0.01], [-0.04, 0.05, hipZ + 0.01], 0.006, leather('#4a2e18')); // riem van de pijlkoker
    for (const q of kit.includes('Q') ? [0, 1] : [0]) { // pijlkoker (pijlenregen: twee)
      const qx = -0.05 - q * 0.01; const qy = 0.02 - q * 0.04;
      s.cyl(qx, qy, 0.018, hipZ + 0.06, hipZ + 0.2, leather(q ? '#5a3a1e' : '#6b4523'));
      s.cyl(qx, qy, 0.0195, hipZ + 0.185, hipZ + 0.2, leather('#3a2414')); // rand
      if (kit.includes('F')) s.ell(qx, qy, hipZ + 0.215, 0.016, 0.016, 0.018, plain('#ff8a1e', true)); // vuurpijlen
      else for (const [dx, dy, col] of [[-0.006, -0.006, '#efe7d6'], [0.006, 0.004, '#d24a3a'], [-0.004, 0.008, '#efe7d6']]) {
        s.cap([qx + dx, qy + dy, hipZ + 0.2], [qx + dx * 1.4, qy + dy * 1.4, hipZ + 0.235], 0.0045, plain(col)); // veren van de pijlen
      }
    }
  } else if (twoHand) {
    // (de linkerhand houdt de kruisboog of het roer vast: zie hieronder)
  } else if (L.look === 'berserker') { // een tweede bijl in de linkerhand
    const g = cloth(L.team || '#b8322a');
    const f2 = (f + 4) % 8;
    const hand = arm(s, shL, atk ? K(SWORD_ARM, f2) * 0.7 : leftAng, sleeve, skin, atk ? K(SWORD_BEND, f2) : run ? 1.2 : 0.45, 0.075, g);
    axeAt(s, hand, atk ? K(SWORD_ROT, f2) * 0.8 : run ? 0.7 : 0.35, 0.14);
  } else {
    if (L.push) armTo(s, shL, W([0.155, 0.045, L.push]), sleeve, skin, [-0.2, 0.7, -0.7]);
    else if (carry === 'food' || carry === 'stone' || carry === 'gold') armTo(s, shL, [0.085, 0.032, hipZ + (carry === 'food' ? 0.03 : 0.07)], sleeve, skin, [-0.5, 0.8, -0.4]);
    else if (work || (atk && L.weapon === 'tool')) { const h = chopHand(work ? f : (f + 6) % 8); armTo(s, shL, add(h.p, [-Math.sin(h.rot) * 0.028, 0.022, -Math.cos(h.rot) * 0.028]), sleeve, skin, [-0.4, 0.9, -0.2]); } // tweede hand aan de steel
    else if (die) armTo(s, shL, [0.02, 0.2, shZ + 0.03], sleeve, skin, [-0.5, 0.3, 0.3]);
    else arm(s, shL, leftAng, sleeve, skin, carry === 'wood' ? 0.2 : elb);
  }
  // rechts: wapen of gereedschap
  if (L.look === 'chukonu') {
    const O = atk ? [-0.005, -0.03, shZ - 0.035] : [0.0, -0.032, hipZ + 0.075 + (walk ? sw * 0.004 : 0)];
    const xb = xbow(s, O, atk ? 0.04 : -0.12, atk ? K(LEVER, f) : 0);
    armTo(s, shL, xb.grip, sleeve, skin, [0.2, 1, -0.6]);
    armTo(s, shR, xb.lever, sleeve, skin, [-0.4, -1, -0.4]);
    s.box(-0.048, 0.05, hipZ - 0.07, -0.012, 0.072, hipZ + 0.04, leather('#5a3a1e')); // koker met pijlen
    for (const dx of [-0.04, -0.03, -0.02]) s.cap([dx, 0.061, hipZ + 0.04], [dx - 0.004, 0.061, hipZ + 0.062], 0.0026, plain('#d9cba8'));
  } else if (L.look === 'janissary') {
    if (atk) {
      const aimed = f < 2 || f >= 5; const rec = f > 0 && f < 2 ? 0.025 * (1 - Math.abs(f - 1)) : 0;
      const O = aimed ? [-0.01 - rec, -0.045, shZ - 0.012] : [0.03, -0.04, hipZ + 0.085];
      const g = gun(s, O, K(GUN_T, f));
      armTo(s, shR, g.grip, sleeve, skin, [-0.4, -1, -0.5]);
      armTo(s, shL, g.fore, sleeve, skin, [0.2, 1, -0.6]);
      // de rook hangt waar het schot viel (de monding bij het richten)
      const aim = [-0.01 + Math.cos(0.03) * 0.445, -0.045, shZ - 0.012 + Math.sin(0.03) * 0.445 + 0.014];
      blast(s, f === 0 ? g.muzzle : aim, [1, 0, 0.03], f);
    } else { // op de schouder: de rechterhand houdt de kolf, de loop rust schuin naar achter
      const g = gun(s, [0.055, -0.064, hipZ + 0.05 + (walk ? sw * 0.004 : 0)], 1.85);
      armTo(s, shR, g.grip, sleeve, skin, [0.2, -1, -0.6]);
    }
    s.cap([0.04, -0.05, shZ + 0.01], [-0.04, 0.05, hipZ + 0.01], 0.005, leather('#4a2e18')); // riem met kruithoorn
    s.rcone([-0.03, 0.06, hipZ + 0.01], [0.0, 0.066, hipZ - 0.03], 0.012, 0.006, plain('#d9cba8'));
  } else if (L.look === 'berserker' || L.look === 'huskarl') { // bijl: zwaaien zoals met een zwaard
    const bz = L.look === 'berserker'; const g = bz ? cloth(L.team || '#b8322a') : null;
    if (atk && roof) {
      const hand = armTo(s, shR, [0.03 + K(SPEAR_X, f) * 0.7, -0.06, hipZ + 0.1 + K(SPEAR_DZ, f) * 0.2], sleeve, skin, [-0.3, -0.8, -0.6]);
      axeAt(s, hand, 1.45 - K(SPEAR_DZ, f), 0.2);
    } else if (atk) {
      const hand = arm(s, shR, K(SWORD_ARM, f), sleeve, skin, K(SWORD_BEND, f), 0.075, g);
      axeAt(s, hand, K(SWORD_ROT, f), bz ? 0.17 : 0.2, true);
    } else if (!die) {
      const hand = arm(s, shR, run ? 0.2 + sw * 0.6 : walk ? 0.6 + sw * 0.15 : 0.62, sleeve, skin, run ? 1.25 : 0.7, 0.075, g);
      axeAt(s, hand, run ? 0.75 + sw * 0.2 : 0.45, bz ? 0.17 : 0.2, true);
    }
  } else if (atk && L.weapon === 'bow') {
    // (de rechterhand trekt de pees: zie hierboven)
  } else if (atk && L.weapon === 'lance') { // lans neer en vooruit stoten
    const hand = armTo(s, shR, [0.03 + K(SPEAR_X, f) * 0.8, -0.06, shZ - 0.035], sleeve, skin, [-0.3, -0.8, -0.6]);
    const tip = pole(s, hand, [1, 0, -0.06], 0.16, 0.56, '#7a5129', 0.008);
    if (L.look === 'firelancer') fireTube(s, tip, [1, 0, -0.06], f);
    else if (L.team) s.ell(tip[0] - 0.07, tip[1] + 0.012, tip[2] + 0.02, 0.035, 0.004, 0.014, cloth(L.team));
  } else if (atk && (L.weapon === 'spear' || L.look === 'hoplite' || L.look === 'lionguard' || L.look === 'immortal')) {
    // steken: de speer ligt vooruit, de hand trekt terug en stoot naar voren
    const over = (L.look === 'hoplite' && !roof) || seated; // hoplieten en ruiters steken van boven (niet onder een schilddak)
    // (seated: in de ruimte van de romp; te voet mikt de hand in de wereld: de punt blijft op het doel terwijl het lijf draait)
    const T = [K(SPEAR_X, f) + (seated ? 0 : step), -0.05, over ? shZ + 0.055 : shZ - 0.025]; const D = [1, 0, (over ? -0.14 : 0) + K(SPEAR_DZ, f)];
    const hand = armTo(s, shR, seated ? T : W(T), sleeve, skin, over ? [-0.5, -0.6, 0.4] : [-0.3, -0.8, -0.6]);
    pole(s, hand, seated ? D : sub(W(add(T, D)), W(T)), 0.26, 0.48);
  } else if (atk && (L.weapon === 'sword' || L.look === 'samurai')) {
    if (roof) { // onder het schilddak: geen zwaai boven het hoofd maar een steek naar voren
      const hand = armTo(s, shR, [0.03 + K(SPEAR_X, f) * 0.7, -0.06, hipZ + 0.1 + K(SPEAR_DZ, f) * 0.2], sleeve, skin, [-0.3, -0.8, -0.6]);
      swordAt(s, hand, 1.45 - K(SPEAR_DZ, f), '#d5dbe2');
    } else {
      const hand = arm(s, shR, K(SWORD_ARM, f), sleeve, skin, K(SWORD_BEND, f));
      swordAt(s, hand, K(SWORD_ROT, f), L.look === 'samurai' ? '#e8edf2' : '#d5dbe2', L.look === 'samurai');
    }
    if (!seated && L.look !== 'samurai') { // lege schede aan de heup
      low(s.cap([-0.006, 0.062, hipZ + 0.03], [-0.07 - sw * 0.012, 0.07, hipZ - 0.09], 0.009, leather('#3a2414')));
      low(s.ell(-0.07 - sw * 0.012, 0.07, hipZ - 0.092, 0.009, 0.009, 0.01, metal('#b08a3a')));
    }
  } else if (atk && L.look === 'peltast') {
    const hand = arm(s, shR, K(JAV_ARM, f), sleeve, skin, K([0.25, 0.25, 0.25, 0.4, 0.9, 0.9, 0.9, 0.4], f));
    if (f >= 3) pole(s, hand, lerp3([0.1, 0, 1], [1, 0, 0.35], sm(f - 3)), 0.11, 0.15, '#7a5129', 0.005);
  } else if (atk && L.weapon === 'tool') {
    chop(L.tool || 'axe', (f + 6) % 8);
  } else if (L.weapon === 'lance') { // lans met wimpel, schuin naar voren
    const hand = arm(s, shR, 0.9, sleeve, skin, 0.5);
    const tip = add(hand, [0.34, 0, 0.18]);
    s.cap(add(hand, [-0.1, 0, -0.05]), tip, 0.008, wood('#7a5129'));
    s.ell(tip[0] + 0.02, tip[1], tip[2] + 0.01, 0.025, 0.006, 0.008, metal('#d5dbe2'));
    if (L.look === 'firelancer') fireTube(s, tip, [0.34, 0, 0.18], null);
    if (L.team) s.ell(tip[0] - 0.05 - (L.look === 'firelancer' ? 0.09 : 0), tip[1] + 0.012, tip[2] - 0.05 - (L.look === 'firelancer' ? 0.045 : 0), 0.035, 0.004, 0.014, cloth(L.team));
  } else if (L.weapon === 'spear' || L.look === 'hoplite' || L.look === 'lionguard' || L.look === 'immortal') {
    if (!die) {
      const hand = arm(s, shR, run ? 0.12 + sw * 0.28 : walk ? 0.42 + sw * 0.12 : 0.5, sleeve, skin, run ? 0.75 : 0.9);
      // rust: het uiteinde op de grond; wandelen: rechtop, los van de grond; lopen: schuin naar voren in de hand
      const top = seated ? hipZ + 0.5 : 0.67; const iP = s.prims.length;
      const zb = seated ? hand[2] - 0.16 : run ? hand[2] - 0.26 : walk ? 0.055 : 0.02; const zt = run ? hand[2] + 0.36 : walk ? top + 0.02 : top;
      s.cap([hand[0], hand[1], zb], [hand[0], hand[1], zt], 0.007, wood('#7a5129'));
      s.cyl(hand[0], hand[1], 0.0085, zt - 0.012, zt + 0.006, metal('#8e959f')); // huls
      s.ell(hand[0], hand[1], zt + 0.03, 0.011, 0.005, 0.03, metal('#dfe5ec')); // blad
      s.cone(hand[0], hand[1], 0.007, zt + 0.05, zt + 0.075, metal('#dfe5ec'));
      poseRange(s.prims, iP, s.prims.length, rotY((mode === 'ride' ? 0.55 : run ? 1.02 + sw * 0.05 : walk ? 0.1 + sw * 0.03 : 0.045) - lean), s.pt(hand));
    }
  } else if (L.weapon === 'sword' || L.look === 'samurai') {
    if (!die) {
      const hand = arm(s, shR, run ? 0.15 + sw * 0.6 : walk ? 0.6 + sw * 0.18 : 0.62, sleeve, skin, run ? 1.25 : 0.7);
      swordAt(s, hand, run ? 0.95 + sw * 0.25 : walk ? 0.62 + sw * 0.06 : 0.6, L.look === 'samurai' ? '#e8edf2' : '#d5dbe2', L.look === 'samurai');
    }
    if (!seated && L.look !== 'samurai') { // schede aan de heup
      low(s.cap([-0.006, 0.062, hipZ + 0.03], [-0.07 - sw * 0.012, 0.07, hipZ - 0.09], 0.009, leather('#3a2414')));
      low(s.ell(-0.07 - sw * 0.012, 0.07, hipZ - 0.092, 0.009, 0.009, 0.01, metal('#b08a3a')));
    }
  } else if (L.weapon === 'staff') { // priester: hoge staf met een gouden zonneschijf
    const hand = arm(s, shR, walk ? 0.45 + sw * 0.1 : 0.5, sleeve, skin, 0.9);
    const top = seated ? hipZ + 0.6 : 0.7; const iP = s.prims.length;
    s.cap([hand[0] + 0.012, hand[1], 0.02], [hand[0] + 0.03, hand[1], top], 0.0065, wood('#6b4523'));
    // zon: een gouden bol met stralen in het vlak dat naar de kijker staat (x - y)
    const cx = hand[0] + 0.03; const cy = hand[1]; const cz = top + 0.04;
    s.ell(cx, cy, cz, 0.022, 0.022, 0.022, { k: 'gold' });
    for (let k = 0; k < 8; k++) {
      const an = (k / 8) * TAU; const u = Math.cos(an) * 0.042; const w = Math.sin(an) * 0.042;
      s.ell(cx + u * 0.707, cy - u * 0.707, cz + w, 0.009, 0.009, 0.009, { k: 'gold' });
    }
    s.ell(cx + 0.012, cy + 0.012, cz, 0.012, 0.012, 0.012, plain('#fff1b8', true));
    if (die) poseRange(s.prims, iP, s.prims.length, rotX(1.2 * sm(dt)), s.pt(hand)); else if (walk) poseRange(s.prims, iP, s.prims.length, rotY(sw * 0.06 - lean), s.pt(hand));
  } else if (L.look === 'peltast') {
    if (!die) {
      const hand = arm(s, shR, run ? 0.2 + sw * 0.5 : 0.5 + sw * 0.12, sleeve, skin, 0.95);
      for (const [dy, dx] of [[0, 0], [0.012, 0.012]]) pole(s, add(hand, [dx, dy, 0]), run ? [1, 0, 0.45] : [0.4, 0, 1], 0.13, 0.17, '#7a5129', 0.005); // twee werpsperen
    }
  } else if (L.weapon === 'tool') {
    const kind = L.tool || 'axe';
    if (work) chop(kind, f);
    else if (die) armTo(s, shR, [0.02, -0.2, shZ + 0.05], sleeve, skin, [-0.5, -0.3, 0.3]);
    else if (carry === 'food' || carry === 'stone' || carry === 'gold') armTo(s, shR, [0.085, -0.032, hipZ + (carry === 'food' ? 0.03 : 0.07)], sleeve, skin, [-0.5, -0.8, -0.4]);
    else if (walk) { // gereedschap over de schouder
      const hand = armTo(s, shR, [0.062, -0.07, shZ - 0.022 + sw * 0.004], sleeve, skin, [0.1, -0.5, -1]); tool(s, kind, hand, -1.05);
    } else { const hand = arm(s, shR, 0.3, sleeve, skin, 0.35); tool(s, kind, hand, 0.5); }
  } else if (L.push) armTo(s, shR, W([0.155, -0.045, L.push]), sleeve, skin, [-0.2, -0.7, -0.7]);
  else if (!seated || L.weapon !== 'bow') {
    if (die) armTo(s, shR, [0.02, -0.2, shZ + 0.05], sleeve, skin, [-0.5, -0.3, 0.3]);
    else arm(s, shR, walk ? sw * swing1 : -0.02, sleeve, skin, walk ? elb : 0.3);
  }
  const fighter = shielded && L.weapon !== 'tool' && !L.barb;
  if (die && (fighter || L.look === 'berserker')) armTo(s, shR, [0.03, -0.19, shZ + 0.07], sleeve, skin, [-0.5, -0.3, 0.3]);
  // lading
  if (carry === 'wood') { for (const [dy, dz] of [[0.0, 0], [0.02, 0.03], [-0.02, 0.03]]) s.cap([-0.09, 0.07 + dy, shZ + 0.03 + dz], [0.09, 0.07 + dy, shZ + 0.05 + dz], 0.018, { k: 'logs', c: rgb('#8b5a2b'), lh: 0.03 }); }
  else if (carry === 'stone') { s.ell(0.085, 0, hipZ + 0.09, 0.036, 0.046, 0.034, { k: 'rock', c: rgb('#a7a297') }); s.ell(0.075, 0.012, hipZ + 0.122, 0.022, 0.024, 0.018, { k: 'rock', c: rgb('#b7b2a6') }); }
  else if (carry === 'gold') { s.ell(0.085, 0, hipZ + 0.085, 0.036, 0.045, 0.034, { k: 'cloth', c: rgb('#a07a46') }); for (const [dx, dy, dz] of [[0, 0, 0.032], [0.016, 0.014, 0.026], [-0.012, -0.014, 0.028], [0.012, -0.018, 0.024]]) s.ell(0.085 + dx, dy, hipZ + 0.09 + dz, 0.014, 0.014, 0.011, { k: 'gold' }); }
  else if (carry === 'food') { s.frustum(0.088, 0, 0.034, 0.048, hipZ + 0.012, hipZ + 0.05, { k: 'wicker', c: rgb('#b5864a') }, [0.85, 1.1, 1], true); for (const [dx, dy, c] of [[0.075, -0.024, '#d9483b'], [0.1, 0.018, '#e9b93a'], [0.09, -0.004, '#6ba33a'], [0.07, 0.022, '#d9483b'], [0.108, -0.02, '#e9b93a']]) s.ell(dx, dy, hipZ + 0.056, 0.014, 0.014, 0.013, plain(c)); }
  // ---------- houding ----------
  // het hoofd blijft vooruit kijken; de romp helt, draait en wiegt rond de heupen; rok en gordel volgen de heupen
  const PR = s.prims; const n1 = PR.length;
  const nod = work ? 0.12 : 0; const look = idle ? 0.1 + Math.sin(ph * TAU + 0.8) * 0.06 : aim ? 0 : 0;
  poseRange(PR, iH, iH1, mulM(rotZ(-twist * 0.85 + look), rotY(-lean * 0.75 + nod)), s.pt([0.002, 0, shZ + 0.004]));
  const O = s.pt([0, 0, 0]); const dS = sub(s.pt([step, 0, 0]), O);
  poseRange(PR, iUp, n1, upM, s.pt(upC), dS, (p) => !p.lo);
  poseRange(PR, iUp, n1, mulM(rotZ(hipTw), rotY(lean * (die ? 0.9 : 0.3))), s.pt(upC), dS, (p) => p.lo);
  if (die) { // vallen: door de knieën, dan achterover; het wapen valt naast hem
    if (fighter || L.look === 'berserker') {
      const iw = PR.length; const h = [0, 0, 0];
      if (L.look === 'berserker' || L.look === 'huskarl') axeAt(s, h, 0, 0.2, true);
      else if (L.weapon === 'sword' || L.look === 'samurai') swordAt(s, h, 0, '#d5dbe2');
      else if (L.look !== 'peltast') pole(s, h, [0, 0, 1], 0.3, 0.4);
      const q = sm(dt / 0.75);
      poseRange(PR, iw, PR.length, mulM(rotZ(0.5 + q * 0.9), rotY(0.2 + 1.37 * q)), s.pt(h), sub(s.pt([0.0 + 0.05 * q, -0.17 - 0.03 * q, (HIP + 0.19) * (1 - q * q) + 0.012]), O));
      for (let i = iw; i < PR.length; i++) PR[i].ld = 1;
    }
    const q = sm((dt - 0.22) / 0.78); const e = q * q * 0.55 + q * 0.45;
    const M = mulM(rotX(0.22 * e), rotY(-1.5 * e));
    poseRange(PR, i0, n1, M, s.pt([-0.02, 0, 0.01]));
    settle(s, i0, n1);
  }
}
// een gevallen lichaam precies op de grond leggen (de grond = z 0 van de scène s)
function settle(s, i0, i1) {
  const PR = s.prims; const g = s.pt([0, 0, 0])[2];
  let lo = Infinity; for (let i = i0; i < i1; i++) lo = Math.min(lo, PR[i].bb[2]);
  if (lo < g) poseRange(PR, i0, i1, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], [0, 0, g - lo]);
}

// Draf (walk): de diagonale paren samen. Galop (run): achterbenen kort na elkaar, dan de voorbenen, dan een zweefmoment; het lijf
// wiegt (rock) en de hals strekt zich mee. Vallen (die): op zijn zij, de ruiter ernaast.
const LEGS = [[0.12, 1, 0, 0.5, false], [0.12, -1, 0.5, 0.63, false], [-0.13, 1, 0.5, 0, true], [-0.13, -1, 0, 0.12, true]]; // x, kant, draf, galop, achter
export function horse(s, L, mode, f) {
  const ph = f / 8; const a = ph * TAU;
  const run = mode === 'run'; const die = mode === 'die'; const dt = die ? Math.min(1, (f + 1) / 7.5) : 0;
  const walk = mode === 'walk' || run; const G = run ? GAITS.gallop : GAITS.trot;
  const i0 = s.prims.length;
  const coatC = L.horse || '#7b4f2c';
  const coat = { k: 'fur', c: rgb(coatC) };
  const coatD = { k: 'fur', c: rgb(shade(coatC, -0.12)) };
  const dark = shade(coatC, -0.35);
  const hair = shade(coatC, -0.55);
  // galop: het lijf wiegt één keer per sprong (achterhand laag als de achterbenen landen); draf: twee keer op en neer
  const rock = run ? 0.095 * Math.cos(TAU * (ph - 0.02)) : 0; // + = voorhand omhoog
  const bob = run ? 0.012 * Math.cos(TAU * (ph - 0.95)) : walk ? -0.004 - 0.009 * Math.cos(2 * TAU * (ph - G.D / 2)) : 0;
  const bz = 0.33 + bob;
  const nod = run ? -0.028 + 0.022 * Math.cos(TAU * (ph + 0.12)) : walk ? Math.sin(a * 2) * 0.008 : mode === 'idle' ? Math.sin(a) * 0.004 : 0;
  // benen: voorbeen = onderarm, knie (buigt naar voren), pijp, kogel, koot en hoef; achterbeen = schenkel die schuin naar achter
  // loopt, sprong (buigt naar achter), pijp, kogel, koot en hoef. De hoef staat stil op de grond (gaits.js).
  const rc = Math.cos(rock); const rs = Math.sin(rock);
  for (const [lx, side, p1, p2, hind] of LEGS) {
    let [ox, oz, oa] = walk ? legAt(ph + (run ? p2 : p1), G) : [0, 0, 0];
    if (die) { const q = sm(dt / 0.6); ox = (hind ? -0.05 : 0.06) * q * (side > 0 ? 1 : 0.4); oz = 0.05 * q; oa = -0.5 * q; }
    const y = side * 0.044;
    const hoof = [lx + ox + (hind ? -0.01 : 0), y, oz];
    // de koot kantelt mee: bij het afzetten en in de zwaai wijst de hoef naar achter
    const ca = Math.cos(oa); const sa = Math.sin(oa);
    const fet = [hoof[0] - 0.012 * ca - 0.052 * sa * 0.9, y, oz + 0.052 * ca + 0.012 * sa * -0.4 + 0.004];
    // heup en schouder schuiven een beetje mee met het been, en wiegen mee met het lijf
    const jx = lx + (hind ? 0.02 : 0.006) + ox * 0.3; const jz = bz - 0.032;
    const top = [jx * rc - (jz - bz) * rs, y * 0.95, bz + jx * rs + (jz - bz) * rc];
    let joint;
    if (hind) {
      joint = ik(top, fet, 0.135, 0.146, [-1, 0, 0.25])[0]; // sprong
      s.rcone(top, joint, 0.036, 0.0165, coat); // schenkel
      s.ell(joint[0] - 0.004, y, joint[2], 0.017, 0.015, 0.02, coatD);
    } else {
      joint = ik(top, fet, 0.146, 0.108, [1, 0, 0.1])[0]; // knie
      s.rcone(top, joint, 0.031, 0.0155, coat); // onderarm
      s.ell(joint[0], y, joint[2], 0.016, 0.015, 0.018, coatD);
    }
    s.rcone(joint, fet, 0.0128, 0.0112, coatD); // pijp
    s.ell(fet[0], y, fet[2], 0.0145, 0.0135, 0.0145, coatD); // kogel
    const HP = (x, z) => [hoof[0] + 0.007 + ca * x - sa * z, y, oz + sa * x + ca * z + (oa ? 0.004 : 0)];
    s.rcone(fet, HP(0, 0.024), 0.011, 0.0112, plain(shade(coatC, -0.22))); // koot
    const iH = s.prims.length;
    s.frustum(hoof[0] + 0.007, y, 0.0175, 0.0135, oz, oz + 0.025, plain('#2a1f17'), [1.12, 1, 1], true); // hoef
    if (oa) poseRange(s.prims, iH, iH + 1, rotY(-oa), s.pt([hoof[0] + 0.007, y, oz]));
  }
  const iB = s.prims.length; // vanaf hier: het lijf, dat wiegt
  // romp: een lange ton, met borst en schoft vooraan en een ronde achterhand (kruis iets hoger)
  s.rcone([0.1, 0, bz], [-0.11, 0, bz + 0.01], 0.079, 0.082, coat, [1, 0.86, 1]);
  s.ell(0.145, 0, bz + 0.008, 0.062, 0.064, 0.076, coat); // borst en schouder
  s.ell(-0.148, 0, bz + 0.022, 0.07, 0.07, 0.077, coat); // achterhand
  s.ell(0.098, 0, bz + 0.066, 0.05, 0.03, 0.03, coat); // schoft
  s.ell(-0.01, 0, bz - 0.05, 0.12, 0.058, 0.036, coatD); // buik
  // hals: plat opzij (smaller dan hoog), van de borst schuin omhoog naar de kop
  s.rcone([0.15, 0, bz + 0.045], [0.226, 0, bz + 0.162 + nod], 0.056, 0.032, coat, [1, 0.68, 1]);
  // kop: van de nek smal naar de snuit, met wangen, oren, ogen en neusgaten
  s.rcone([0.234, 0, bz + 0.17 + nod], [0.316, 0, bz + 0.094 + nod], 0.031, 0.02, coat, [1, 0.72, 1]);
  s.ell(0.238, 0, bz + 0.142 + nod, 0.034, 0.028, 0.03, coat); // wang
  s.ell(0.316, 0, bz + 0.09 + nod, 0.022, 0.019, 0.02, plain(dark)); // snuit
  for (const side of [1, -1]) {
    s.ell(0.258, side * 0.021, bz + 0.16 + nod, 0.008, 0.005, 0.007, plain(DARK)); // ogen
    s.rcone([0.217, side * 0.014, bz + 0.19 + nod], [0.213, side * 0.02, bz + 0.232 + nod], 0.0085, 0.003, plain(dark)); // oren
    s.ell(0.333, side * 0.009, bz + 0.094 + nod, 0.005, 0.004, 0.005, plain('#150f0b')); // neusgaten
  }
  // manen: een kam langs de hals met plukjes die opzij vallen, een lok op het voorhoofd en een golvende staart
  s.rcone([0.14, -0.003, bz + 0.1], [0.214, -0.003, bz + 0.198 + nod], 0.012, 0.009, cloth(hair));
  for (let k = 0; k < 5; k++) {
    const q = k / 4;
    s.ell(0.142 + q * 0.07, -0.016, bz + 0.088 + q * 0.094 + nod * q, 0.014, 0.009, 0.022, cloth(hair));
  }
  s.cap([0.222, 0, bz + 0.2 + nod], [0.248, 0, bz + 0.186 + nod], 0.009, cloth(hair)); // lok op het voorhoofd
  // de staart hangt in rust en waait naar achter in galop
  const tw = walk ? Math.sin(a) * 0.012 : mode === 'idle' ? Math.sin(a) * 0.01 : 0;
  const ta = [run ? -0.262 : -0.232, tw * 0.5, bz + (run ? 0.035 : -0.02)];
  s.rcone([-0.205, 0, bz + 0.05], ta, 0.016, 0.02, cloth(hair));
  s.rcone(ta, run ? [-0.385, tw * 1.6, bz - 0.02 + tw * 1.4] : [-0.244 + tw - (walk ? 0.02 : 0), tw, bz - 0.17], 0.02, 0.01, cloth(hair));
  // hoofdstel en teugels (naar de handen van de ruiter)
  const lth = leather('#2e1d10');
  const bit = [0.302, 0.019, bz + 0.09 + nod];
  s.cap([0.296, 0.021, bz + 0.106 + nod], [0.296, -0.021, bz + 0.106 + nod], 0.004, lth); // neusriem
  for (const side of [1, -1]) {
    s.cap([0.25, side * 0.024, bz + 0.13 + nod], [0.219, side * 0.02, bz + 0.196 + nod], 0.004, lth); // wangriem
    s.ell(0.302, side * 0.019, bz + 0.09 + nod, 0.005, 0.004, 0.005, metal('#c9a23a')); // bit
  }
  if (!L.span) s.cap(bit, [0.08, 0.045, bz + 0.2], 0.0028, lth); // teugel
  const hk = L.kit || '';
  if (L.span) { // paard voor een strijdwagen: kleed, borstriem, jukkussen en een pluim in de teamkleur, geen zadel
    const team = L.team || '#c0392b';
    // (een zoom = dezelfde vorm, net iets kleiner en lager afgeknipt: je ziet hem enkel onder het kleed)
    // een kort dekkleed over de rug (tot halverwege de flank): borst, buik en benen blijven zichtbaar
    s.rcone([0.045, 0, bz + 0.008], [-0.09, 0, bz + 0.016], 0.0815, 0.084, cloth(team), [1, 0.9, 1], bz + 0.012);
    s.rcone([0.045, 0, bz + 0.008], [-0.09, 0, bz + 0.016], 0.0803, 0.0828, { k: 'gold' }, [1, 0.9, 1], bz + 0.004); // gouden zoom
    for (let i = 0; i < 5; i++) s.ell(-0.085 + i * 0.031, 0.075, bz + 0.0, 0.005, 0.005, 0.008, cloth(shade(team, -0.25))); // kwastjes
    s.rcone([0.072, 0, bz + 0.004], [0.06, 0, bz + 0.005], 0.0835, 0.0835, leather('#4a2e18'), [1, 0.88, 1]); // buikriem
    s.rcone([0.15, 0, bz + 0.002], [0.16, 0, bz + 0.012], 0.066, 0.066, leather('#4a2e18'), [0.5, 1, 0.3]); // borstriem
    s.ell(0.198, 0.03, bz + 0.0, 0.012, 0.012, 0.012, { k: 'gold' }); // schijf op de borstriem
    s.ell(0.09, 0, bz + 0.085, 0.04, 0.05, 0.022, leather('#5a3a1e')); // jukkussen op de schoft
    s.ell(0.205, 0, bz + 0.212 + nod, 0.009, 0.009, 0.008, { k: 'gold' }); // houder van de pluim, tussen de oren
    s.cap([0.204, 0, bz + 0.22 + nod], [0.19, 0, bz + 0.27 + nod], 0.009, cloth(team));
    s.ell(0.186, 0, bz + 0.282 + nod, 0.014, 0.012, 0.022, cloth(shade(team, 0.2)));
    if (rock) poseRange(s.prims, iB, s.prims.length, rotY(-rock), s.pt([0, 0, bz]));
    if (die) fallOver(s, i0, s.prims.length, dt, L.fallTo || 1, 0.1);
    return { bit: rock ? [bit[0] * rc - (bit[2] - bz) * rs, bit[1], bz + bit[0] * rs + (bit[2] - bz) * rc] : bit, bz };
  }
  // kleed: banen in de teamkleur en een lichtere tint, gouden stippen en zoom (materiaal 'caparison')
  const capM = (c) => ({ k: 'caparison', c: rgb(c), c2: rgb(shade(c, 0.5)) });
  if (L.armor && L.team) { // kleed over de rug dat recht naar beneden hangt tot op de knieën, met kwasten, en over de hals
    s.rcone([0.13, 0, bz + 0.005], [-0.14, 0, bz + 0.018], 0.082, 0.085, capM(L.team), [1, 0.9, 1], bz + 0.004);
    s.frustum(-0.005, 0, 0.1, 0.098, bz - 0.118, bz + 0.012, capM(L.team), [2.12, 0.77, 1]);
    for (let i = 0; i < 8; i++) { // kwasten langs de zoom (aan de kant van de kijker)
      const x = -0.165 + i * 0.047; const y = 0.077 * Math.sqrt(Math.max(0, 1 - ((x + 0.005) / 0.212) ** 2));
      s.rcone([x, y, bz - 0.116], [x, y + 0.002, bz - 0.134], 0.0032, 0.0052, { k: 'gold' });
    }
    s.rcone([0.15, 0, bz + 0.045], [0.226, 0, bz + 0.162 + nod], 0.06, 0.036, capM(L.team), [1, 0.74, 1]);
  } else if (hk.includes('B') && L.team) s.rcone([0.05, 0, bz + 0.006], [-0.1, 0, bz + 0.014], 0.08, 0.082, capM(L.team), [1, 0.9, 1], bz - 0.04); // hoefijzers: kleed
  if (hk.includes('H') && L.team) s.cap([0.21, 0, bz + 0.215 + nod], [0.16, 0, bz + 0.3 + nod], 0.014, cloth(L.team)); // flankrit: pluim
  if (L.armor && L.plate) {
    s.rcone([0.158, 0, bz + 0.098], [0.222, 0, bz + 0.192 + nod], 0.026, 0.018, metal('#c3cad3'), [1, 0.86, 1]); // halsstuk langs de manen
    s.rcone([0.236, 0, bz + 0.178 + nod], [0.31, 0, bz + 0.108 + nod], 0.0295, 0.019, metal('#d3d9e0'), [1, 0.8, 1]); // hoofdplaat
    s.ell(0.262, 0, bz + 0.17 + nod, 0.01, 0.01, 0.01, { k: 'gold' });
  }
  // zadel op een dekentje, met stijgbeugels
  s.ell(-0.01, 0, bz + 0.066, 0.075, 0.079, 0.012, cloth(L.team ? shade(L.team, -0.15) : '#7a6a48'));
  s.ell(-0.01, 0, bz + 0.075, 0.06, 0.07, 0.02, leather('#5a3a1e'));
  s.ell(0.04, 0, bz + 0.09, 0.014, 0.03, 0.022, leather('#4a2e18')); // zadelboog
  for (const side of [1, -1]) {
    s.cap([-0.005, side * 0.072, bz + 0.07], [0.04, side * 0.083, bz - 0.11], 0.0028, lth);
    s.ell(0.04, side * 0.083, bz - 0.115, 0.012, 0.006, 0.006, metal('#8e959f'));
  }
  // het lijf (met zadel en kleed) wiegt rond het midden
  if (rock) poseRange(s.prims, iB, s.prims.length, rotY(-rock), s.pt([0, 0, bz]));
  if (die) fallOver(s, i0, s.prims.length, dt, 1, 0.1);
  // ruiter (niet bij een paard in de wei): in galop gaat hij voorover zitten en veert hij mee; valt het paard, dan valt hij ernaast
  if (!L.noRider) {
    if (die) { const q = sm(dt * 1.15); person(at(s, -0.04 * q, -0.2 * q, 0.31 * (1 - q)), { ...L, horse: undefined, weapon: L.weapon === 'lance' ? 'spear' : L.weapon }, 'die', f); } else {
      const iR = s.prims.length;
      person(s, { ...L, horse: undefined }, mode === 'atk' ? 'atk' : run ? 'ride' : 'idle', mode === 'atk' || mode === 'idle' ? f : 0, bz + 0.05);
      if (run) poseRange(s.prims, iR, s.prims.length, rotY(-rock * 0.45), s.pt([0, 0, bz + 0.05]), [0, 0, 0]);
    }
  }
  return { bit, bz };
}

// een dier of tuig dat omvalt: op zijn zij rollen (kant side: + = naar links), eerst traag dan snel, en dan stil liggen
function fallOver(s, i0, i1, t, side, w) {
  const q = Math.min(1, t * t * 1.35); const e = q < 1 ? q : 1;
  poseRange(s.prims, i0, i1, rotX(-side * 1.42 * e), s.pt([0, side * w, 0]), [0, 0, 0]);
  settle(s, i0, i1);
}

// schaap: wollen lijf uit plukjes, donkere kop, dunne poten; graast met de kop omlaag
export function sheep(s, L, mode, f) {
  const a = (f / 8) * TAU; const walk = mode === 'walk'; const graze = mode === 'graze';
  const wool = L.body || '#f2eee6'; const face = L.body && L.body !== '#f2eee6' ? '#2a2420' : '#3a3430';
  const bob = walk ? Math.abs(Math.sin(a)) * 0.008 : 0;
  const bz = 0.13 + bob;
  for (const [lx, side, ph] of [[0.08, 1, 0], [0.08, -1, Math.PI], [-0.08, 1, Math.PI], [-0.08, -1, 0]]) {
    const [sw, lift] = walk ? legAt(f / 8 + ph / TAU, GAITS.amble) : [0, 0];
    s.cap([lx, side * 0.045, bz - 0.04], [lx + sw, side * 0.047, 0.012 + lift], 0.014, plain(face));
  }
  s.ell(0, 0, bz + 0.01, 0.14, 0.09, 0.085, cloth(wool));
  const R = [[0.07, 0.055, 0.04], [-0.06, 0.055, 0.035], [0.0, 0.065, 0.05], [0.06, -0.055, 0.04], [-0.07, -0.045, 0.04], [0.0, -0.065, 0.045], [0.04, 0.0, 0.075], [-0.05, 0.0, 0.07], [0.11, 0.0, 0.03], [-0.12, 0.0, 0.03], [0.07, 0.03, -0.02], [-0.07, 0.03, -0.02]];
  for (const [x, y, z] of R) s.ell(x, y, bz + z - 0.01, 0.056, 0.05, 0.05, cloth(shade(wool, (x + y) * 0.6)));
  const hx = graze ? 0.17 : 0.15; const hz = graze ? 0.05 : bz + 0.07;
  s.cap([0.11, 0, bz + 0.02], [hx, 0, hz], 0.026, cloth(shade(wool, -0.05))); // hals
  s.ell(hx + 0.02, 0, hz, 0.045, 0.032, 0.035, plain(face));
  for (const side of [1, -1]) {
    s.ell(hx + 0.005, side * 0.035, hz + 0.012, 0.012, 0.018, 0.007, plain(face)); // oren
    s.ell(hx + 0.045, side * 0.018, hz + 0.01, 0.005, 0.005, 0.005, plain('#0e0b09')); // ogen
  }
  s.ell(-0.125, 0, bz + 0.03, 0.02, 0.02, 0.02, cloth(wool)); // staartje
}

// dezelfde scène, verschoven (om een figuur op een olifant te zetten)
const at = (s, dx, dy, dz) => {
  const P = (a) => [a[0] + dx, a[1] + dy, a[2] + dz];
  return {
    get prims() { return s.prims; }, pt: (a) => s.pt(P(a)),
    cap: (a, b, r, m) => s.cap(P(a), P(b), r, m),
    ell: (cx, cy, cz, rx, ry, rz, m, zmin = -1e9) => s.ell(cx + dx, cy + dy, cz + dz, rx, ry, rz, m, zmin + dz),
    cyl: (cx, cy, r, z0, z1, m) => s.cyl(cx + dx, cy + dy, r, z0 + dz, z1 + dz, m),
    cone: (cx, cy, r, z0, z1, m) => s.cone(cx + dx, cy + dy, r, z0 + dz, z1 + dz, m),
    rcone: (a, b, ra, rb, m, sc, zmin) => s.rcone(P(a), P(b), ra, rb, m, sc, zmin == null ? zmin : zmin + dz),
    frustum: (cx, cy, r0, r1, z0, z1, m, sc, top) => s.frustum(cx + dx, cy + dy, r0, r1, z0 + dz, z1 + dz, m, sc, top),
    oell: (c, ax, r, m) => s.oell(P(c), ax, r, m),
    poly: (pl, bb, m) => s.poly(pl.map(([x, y, z, d]) => [x, y, z, d + x * dx + y * dy + z * dz]), [bb[0] + dx, bb[1] + dy, bb[2] + dz, bb[3] + dx, bb[4] + dy, bb[5] + dz], m),
    box: (x0, y0, z0, x1, y1, z1, m) => s.box(x0 + dx, y0 + dy, z0 + dz, x1 + dx, y1 + dy, z1 + dz, m),
    hcyl: (ax, c1, cz, r, a0, a1, m) => (ax === 'x' ? s.hcyl(ax, c1 + dy, cz + dz, r, a0 + dx, a1 + dx, m) : s.hcyl(ax, c1 + dx, cz + dz, r, a0 + dy, a1 + dy, m)),
  };
};

// Oorlogsolifant (Perzen): gerimpelde huid, slagtanden met gouden punten, een kleed in de teamkleur met gouden franje,
// een torentje met een boogschutter en een berijder op de nek. Lopen: telkens één poot (zoals een echte olifant).
// Aanval (8 beelden, 0 = de stoot): kop omlaag en slagtanden vooruit, daarna kop en slurf omhoog en een voorpoot op.
const E_HEAD_DZ = [-0.05, -0.035, -0.01, 0.02, 0.05, 0.07, 0.06, 0.0];
const E_HEAD_DX = [0.04, 0.025, 0.01, -0.005, -0.015, -0.02, -0.01, 0.02];
const E_TRUNK = [0.0, 0.08, 0.25, 0.5, 0.8, 1.0, 0.85, 0.3]; // 0 = hangt, 1 = opgerold omhoog
const E_STOMP = [0, 0, 0.02, 0.05, 0.09, 0.11, 0.08, 0.03];
const T_HANG = [[0, 0, 0], [0.05, 0, -0.085], [0.075, 0, -0.18], [0.085, 0, -0.27], [0.092, 0, -0.355], [0.12, 0, -0.405]];
const T_UP = [[0, 0, 0], [0.075, 0, 0.025], [0.125, 0, 0.095], [0.135, 0, 0.18], [0.105, 0, 0.245], [0.06, 0, 0.255]];
const T_R = [0.05, 0.043, 0.036, 0.03, 0.025, 0.021];

export function elephant(s, L, mode, f) {
  const a = (f / 8) * TAU;
  const walk = mode === 'walk' || mode === 'run'; const atk = mode === 'atk'; const die = mode === 'die';
  const i0 = s.prims.length;
  const team = L.team || '#c0392b';
  const skin = { k: 'hide', c: rgb('#726b63') };
  const skinD = { k: 'hide', c: rgb('#5f5952') };
  const bob = walk ? Math.abs(Math.sin(a * 2)) * 0.008 : 0;
  const bz = 0.5 + bob;
  // poten: zuilen met een knie, ronde voeten met teennagels; lopen in de volgorde links-achter, links-voor, rechts-achter, rechts-voor
  for (const [lx, side, ph, hind] of [[0.15, 1, 0.75, false], [0.15, -1, 0.25, false], [-0.17, 1, 0, true], [-0.17, -1, 0.5, true]]) {
    let [sw, lift] = walk ? legAt(a / TAU + ph, GAITS.plod) : [0, 0];
    let fx = lx + sw;
    if (atk && !hind && side === 1) { lift = K(E_STOMP, f); fx = lx + lift * 0.6; }
    const top = [lx, side * 0.088, bz - 0.04];
    const knee = [(lx + fx) / 2 + (hind ? -0.01 : 0.012), side * 0.09, 0.25 + lift * 0.6];
    const foot = [fx, side * 0.09, 0.05 + lift];
    s.rcone(top, knee, hind ? 0.09 : 0.084, 0.066, skin); // dikke zuil, smaller naar de knie
    s.rcone(knee, foot, 0.066, 0.07, skin); // en weer breder naar de voet
    s.ell(knee[0] + (hind ? -0.012 : 0.012), knee[1], knee[2], 0.05, 0.062, 0.05, skin); // knie
    s.frustum(foot[0], foot[1], 0.077, 0.071, foot[2] - 0.05, foot[2] + 0.004, skinD, null, true); // voet
    for (const dy of [-0.036, 0, 0.036]) s.ell(foot[0] + 0.066, foot[1] + dy, foot[2] - 0.022, 0.015, 0.014, 0.013, plain('#e3d9c6')); // teennagels
    if (L.team) s.cyl(foot[0], foot[1], 0.071, foot[2] + 0.035, foot[2] + 0.055, { k: 'gold' }); // gouden enkelband
  }
  // romp: buik, schouders (hoogste punt) en achterhand
  s.ell(0, 0, bz, 0.3, 0.16, 0.17, skin);
  s.ell(0.13, 0, bz + 0.035, 0.17, 0.155, 0.19, skin);
  s.ell(-0.17, 0, bz + 0.015, 0.16, 0.155, 0.175, skin);
  s.ell(0.0, 0, bz - 0.09, 0.24, 0.13, 0.09, skinD); // buik
  // staart met een pluim
  const tw = walk ? Math.sin(a) * 0.02 : 0;
  s.cap([-0.33, 0, bz + 0.06], [-0.36, tw * 0.5, bz - 0.08], 0.013, skin);
  s.cap([-0.36, tw * 0.5, bz - 0.08], [-0.36, tw, bz - 0.17], 0.01, skin);
  s.ell(-0.36, tw, bz - 0.19, 0.012, 0.012, 0.025, plain('#2a2420'));
  // kleed in de teamkleur over de rug, met een donkere band, gouden boord en franje
  s.ell(-0.01, 0, bz + 0.04, 0.29, 0.168, 0.185, cloth(shade(team, -0.35)), bz - 0.05); // donkere band onderaan
  s.ell(-0.01, 0, bz + 0.04, 0.294, 0.171, 0.188, cloth(team), bz - 0.012);
  s.ell(-0.01, 0, bz - 0.052, 0.296, 0.172, 0.012, { k: 'gold' });
  for (let i = 0; i < 9; i++) {
    const x = -0.24 + i * 0.06; const y = 0.172 * Math.sqrt(Math.max(0, 1 - ((x + 0.01) / 0.3) ** 2));
    s.cap([x, y, bz - 0.06], [x, y + 0.004, bz - 0.095], 0.008, { k: 'gold' });
    s.ell(x, y + 0.004, bz - 0.1, 0.011, 0.011, 0.011, plain(shade(team, -0.2)));
  }
  s.ell(0.0, 0.17, bz + 0.0, 0.045, 0.012, 0.045, { k: 'gold' }); // medaillon op de flank
  s.ell(0.0, 0.176, bz + 0.0, 0.026, 0.008, 0.026, plain(shade(team, 0.35)));
  // kop
  const hx = 0.34 + (atk ? K(E_HEAD_DX, f) : 0); const hz = bz + 0.12 + (atk ? K(E_HEAD_DZ, f) : walk ? Math.sin(a * 2) * 0.006 : 0);
  s.cap([0.2, 0, bz + 0.08], [hx - 0.03, 0, hz - 0.01], 0.13, skin); // nek
  s.ell(hx, 0, hz, 0.12, 0.105, 0.13, skin);
  for (const side of [1, -1]) s.ell(hx + 0.025, side * 0.042, hz + 0.08, 0.07, 0.05, 0.06, skin); // twee bulten op het voorhoofd
  s.ell(hx + 0.05, 0, hz - 0.075, 0.08, 0.08, 0.07, skin); // kaak
  // oren: groot en plat, flapperen bij het lopen
  const flap = walk ? Math.sin(a * 2) * 0.012 : atk ? 0.02 : 0;
  for (const side of [1, -1]) {
    s.ell(hx - 0.07, side * (0.118 + flap), hz - 0.005, 0.078, 0.016, 0.11, skinD);
    s.ell(hx - 0.068, side * (0.124 + flap), hz - 0.01, 0.06, 0.01, 0.088, { k: 'hide', c: rgb('#9c8c86') }); // binnenkant
    s.ell(hx + 0.072, side * 0.087, hz + 0.02, 0.013, 0.008, 0.011, plain(DARK)); // oog
    s.cap([hx + 0.07, side * 0.09, hz + 0.036], [hx + 0.05, side * 0.094, hz + 0.042], 0.004, plain('#4e4a46')); // ooglid
  }
  // kopkleed in de teamkleur dat vooraan over het voorhoofd hangt, met een gouden rand, schijf en belletjes
  s.ell(hx + 0.088, 0, hz + 0.045, 0.05, 0.082, 0.12, { k: 'gold' });
  s.ell(hx + 0.094, 0, hz + 0.047, 0.05, 0.072, 0.11, cloth(team));
  s.ell(hx + 0.142, 0, hz + 0.075, 0.008, 0.026, 0.026, { k: 'gold' });
  s.ell(hx + 0.147, 0, hz + 0.075, 0.005, 0.014, 0.014, plain(shade(team, 0.35)));
  for (const dy of [-0.05, 0, 0.05]) s.ell(hx + 0.13, dy, hz - 0.075, 0.012, 0.012, 0.012, { k: 'gold' });
  // slurf: van hangend (met wat zwaai) tot opgerold omhoog
  const tu = atk ? K(E_TRUNK, f) : die ? 0.5 : 0;
  const base = [hx + 0.11, 0, hz - 0.03];
  const pts = T_HANG.map((ph, i) => {
    const t = i / (T_HANG.length - 1);
    const p = lerp3(ph, T_UP[i], tu);
    return [base[0] + p[0], base[1] + p[1] + (walk || mode === 'idle' ? Math.sin(a + 0.6) * 0.03 * t * t : 0), base[2] + p[2]];
  });
  for (let i = 0; i < pts.length - 1; i++) s.cap(pts[i], pts[i + 1], T_R[i], skin);
  const tip = pts[pts.length - 1];
  s.ell(tip[0] + 0.012, tip[1], tip[2] + (tu > 0.5 ? 0.01 : -0.012), 0.022, 0.022, 0.018, skinD);
  s.ell(hx + 0.085, 0, hz - 0.125, 0.03, 0.035, 0.022, plain('#6e5a55')); // onderlip
  // slagtanden (ivoor) die naar voren en omhoog buigen, met gouden punten
  for (const side of [1, -1]) {
    const t0 = [hx + 0.095, side * 0.048, hz - 0.085]; const t1 = [hx + 0.19, side * 0.054, hz - 0.13]; const t2 = [hx + 0.27, side * 0.058, hz - 0.085];
    s.cap(t0, t1, 0.019, plain('#efe6d2', true)); s.cap(t1, t2, 0.015, plain('#f4eddc', true));
    s.cap(t2, [t2[0] + 0.03, t2[1], t2[2] + 0.025], 0.012, { k: 'gold' });
    s.cyl(t0[0] + 0.02, t0[1], 0.022, t0[2] - 0.03, t0[2] - 0.01, { k: 'gold' }); // ring
  }
  // zadelkleed en torentje (howdah) van hout met gouden boorden en kantelen
  const tx = -0.07; const z0 = bz + 0.19;
  s.ell(tx, 0, z0 - 0.015, 0.17, 0.16, 0.03, cloth(shade(team, -0.25)));
  s.box(tx - 0.13, -0.115, z0, tx + 0.13, 0.115, z0 + 0.03, wood('#5c3b1f'));
  const wallM = { k: 'wood', c: rgb('#8a5f35'), bw: 0.028 };
  const wz = z0 + 0.13;
  s.box(tx - 0.13, 0.1, z0 + 0.03, tx + 0.13, 0.115, wz, wallM); // linkerwand (naar de kijker)
  s.box(tx - 0.13, -0.115, z0 + 0.03, tx + 0.13, -0.1, wz, wallM);
  s.box(tx + 0.115, -0.115, z0 + 0.03, tx + 0.13, 0.115, wz, wallM); // voorwand
  s.box(tx - 0.13, -0.115, z0 + 0.03, tx - 0.115, 0.115, wz, wallM);
  for (const [x0, y0, x1, y1] of [[tx - 0.135, 0.098, tx + 0.135, 0.12], [tx - 0.135, -0.12, tx + 0.135, -0.098], [tx + 0.113, -0.12, tx + 0.135, 0.12], [tx - 0.135, -0.12, tx - 0.113, 0.12]]) {
    s.box(x0, y0, wz - 0.012, x1, y1, wz, { k: 'gold' });
    s.box(x0, y0, z0 + 0.03, x1, y1, z0 + 0.042, { k: 'gold' });
  }
  for (let i = 0; i < 4; i++) { // kantelen op de linkerwand en de voorwand
    const x = tx - 0.1 + i * 0.066;
    s.box(x - 0.018, 0.1, wz, x + 0.018, 0.115, wz + 0.035, wallM);
    const y = -0.08 + i * 0.053;
    s.box(tx + 0.115, y - 0.016, wz, tx + 0.13, y + 0.016, wz + 0.035, wallM);
  }
  s.ell(tx, 0.117, z0 + 0.085, 0.03, 0.006, 0.03, cloth(team)); // schildje in teamkleur
  s.ell(tx, 0.121, z0 + 0.085, 0.014, 0.004, 0.014, { k: 'gold' });
  // vaandel achteraan
  s.cap([tx - 0.12, -0.09, z0 + 0.03], [tx - 0.12, -0.09, z0 + 0.5], 0.007, wood('#5c3b1f'));
  s.ell(tx - 0.12, -0.09, z0 + 0.51, 0.011, 0.011, 0.011, { k: 'gold' });
  const wave = walk ? Math.sin(a) * 0.01 : 0;
  pennant(s, [tx - 0.115, -0.09, z0 + 0.49], team, wave * 100, 0.14, 0.08);
  // boogschutter in het torentje
  const P = at(s, tx + 0.01, 0, z0 - 0.045); // voeten in het torentje: de schutter staat tot zijn heupen achter de wand
  if (die) { fallOver(s, i0, s.prims.length, Math.min(1, (f + 1) / 7.5), 1, 0.12); return; }
  person(P, { team, body: '#1f6f78', leg: '#3a2a1c', hat: '#e8dcc0', weapon: 'bow', skin: 2, kit: L.kit }, atk ? 'atk' : 'idle', atk || mode === 'idle' ? f : 0);
  // berijder (mahout) op de nek, met een stok
  person(at(s, 0.215, 0, 0), { body: '#c9a66b', leg: '#6b4a2b', skin: 3, look: 'mahout' }, 'idle', 0, bz + 0.165);
  s.cap([0.29, -0.06, bz + 0.27], [0.36, -0.07, bz + 0.33], 0.005, wood('#5c3b1f'));
}

// Stormram: een overdekt onderstel op vier spaakwielen, een dak van natte huiden met touwen, een stam aan kettingen met
// een ijzeren ramskop en een vaandel in de teamkleur. Rijden: de wielen draaien. Aanval (0 = de stoot): de stam zwaait
// naar achter en slaat naar voren.
// Rijden: zoveel spaken draait een wiel (straal R, n spaken) per cyclus van de mannen die duwen; op een hele spaak afgerond, zodat de
// cyclus rond is. De hoek is negatief: het wiel rolt naar voren (+x).
const rollOf = (f, R, n) => -(f / 8) * (TAU / n) * Math.max(1, Math.round((strideOf(GAITS.walk) / (TAU * R)) * n));
// twee mannen die achteraan duwen (handen op de balk), stappen mee met de wielen
function pushers(s, x, h, team, mode, f, dy = 0.075) {
  for (const side of [1, -1]) person(at(s, x, side * dy, 0), { push: h, body: side > 0 ? '#7b5a3a' : '#5d6b4a', leg: '#4a3a28', hat: side > 0 ? '#8a6a44' : '#6b4a2b', team: null, skin: side > 0 ? 0 : 1, apron: team }, mode === 'walk' || mode === 'run' ? 'walk' : 'idle', side > 0 ? f : (f + 3) % 8);
}
const RAM_X = [0.075, 0.035, -0.02, -0.065, -0.095, -0.11, -0.085, -0.01];
export function ram(s, L, mode, f) {
  const walk = mode === 'walk' || mode === 'run'; const atk = mode === 'atk';
  const team = L.team || '#c0392b';
  const timber = wood('#6e4826'); const timberD = wood('#4f331b');
  const iron = metal('#5f666e');
  // wielen: schijf, vier spaken (draaien bij het rijden), ijzeren band en naaf
  const R = 0.078; const wz = 0.078;
  const spin = walk ? rollOf(f, R, 8) : 0;
  for (const wx of [-0.21, 0.21]) {
    for (const side of [1, -1]) {
      const wy = side * 0.17;
      s.hcyl('y', wx, wz, R, wy - 0.016, wy + 0.016, wood('#5a3a1e'));
      const fy = wy + side * 0.018;
      for (let k = 0; k < 4; k++) {
        const an = spin + (k / 4) * Math.PI;
        s.cap([wx + Math.cos(an) * R * 0.82, fy, wz + Math.sin(an) * R * 0.82], [wx - Math.cos(an) * R * 0.82, fy, wz - Math.sin(an) * R * 0.82], 0.008, wood('#8a6238'));
      }
      for (let k = 0; k < 12; k++) {
        const a0 = (k / 12) * TAU; const a1 = ((k + 1) / 12) * TAU;
        s.cap([wx + Math.cos(a0) * R, fy - side * 0.004, wz + Math.sin(a0) * R], [wx + Math.cos(a1) * R, fy - side * 0.004, wz + Math.sin(a1) * R], 0.009, iron);
      }
      s.hcyl('y', wx, wz, 0.02, side > 0 ? wy : wy - 0.03, side > 0 ? wy + 0.03 : wy, iron); // naaf
    }
    s.hcyl('y', wx, wz, 0.012, -0.175, 0.175, iron); // as
  }
  // onderstel en palen
  for (const side of [1, -1]) s.box(-0.35, side > 0 ? 0.115 : -0.15, 0.115, 0.35, side > 0 ? 0.15 : -0.115, 0.155, timber);
  for (const x of [-0.31, 0, 0.31]) s.box(x - 0.02, -0.15, 0.115, x + 0.02, 0.15, 0.15, timberD);
  for (const x of [-0.32, 0.32]) for (const side of [1, -1]) s.cap([x, side * 0.13, 0.15], [x, side * 0.13, 0.29], 0.017, timber);
  // de stam aan kettingen, met ijzeren banden; vooraan steekt hij uit met een ijzeren ramskop
  const lx = atk ? K(RAM_X, f) : walk ? Math.sin((f / 8) * TAU) * 0.008 : 0;
  const cz = 0.215 + Math.abs(Math.min(0, lx)) * 0.22;
  const x0 = -0.3 + lx; const x1 = 0.47 + lx;
  s.hcyl('x', 0, cz, 0.045, x0, x1, { k: 'wood', c: rgb('#7a5530'), bw: 0.02 });
  for (const bx of [-0.2, 0.08, 0.36]) s.hcyl('x', 0, cz, 0.049, bx + lx - 0.014, bx + lx + 0.014, iron);
  for (const hx of [-0.14, 0.14]) s.cap([hx, 0, 0.47], [hx + lx, 0, cz + 0.04], 0.006, metal('#55595f')); // kettingen
  const head = metal('#6d747c'); const horn = metal('#8c7240');
  s.ell(x1 + 0.065, 0, cz - 0.004, 0.09, 0.06, 0.058, head);
  s.ell(x1 + 0.025, 0, cz + 0.035, 0.06, 0.062, 0.05, head);
  s.ell(x1 + 0.135, 0, cz - 0.014, 0.028, 0.04, 0.036, metal('#545a61')); // snuit
  for (const side of [1, -1]) {
    const H = [[x1 + 0.005, side * 0.04, cz + 0.06], [x1 - 0.05, side * 0.075, cz + 0.07], [x1 - 0.07, side * 0.1, cz + 0.008], [x1 - 0.025, side * 0.104, cz - 0.045], [x1 + 0.025, side * 0.088, cz - 0.034]];
    for (let k = 0; k < H.length - 1; k++) s.cap(H[k], H[k + 1], 0.025 - k * 0.0035, horn);
    s.ell(x1 + 0.085, side * 0.05, cz + 0.016, 0.01, 0.007, 0.009, plain('#d8b23a', true)); // ogen
  }
  // dak van natte huiden: steil, laag tot boven de wielen, met lappen, touwen en een nokbalk
  const hideM = { k: 'leather', c: rgb('#5e4430') };
  s.gable(-0.35, -0.13, 0.35, 0.13, 0.285, 0.235, 'x', hideM, 0.05);
  s.cap([-0.39, 0, 0.523], [0.39, 0, 0.523], 0.018, timberD);
  for (const x of [-0.24, 0, 0.24]) for (const side of [1, -1]) s.cap([x, side * 0.18, 0.287], [x, 0, 0.527], 0.0055, plain('#a88e5e'));
  // huiden die opzij tot net boven de wielen hangen, met schilden in de teamkleur
  for (const side of [1, -1]) s.box(-0.36, side > 0 ? 0.165 : -0.175, 0.16, 0.36, side > 0 ? 0.175 : -0.165, 0.29, { k: 'leather', c: rgb('#4f3a28') });
  for (const x of [-0.18, 0.12]) {
    s.ell(x, 0.181, 0.225, 0.052, 0.008, 0.052, wood('#4a3020'));
    s.ell(x, 0.186, 0.225, 0.046, 0.007, 0.046, cloth(team));
    s.ell(x, 0.192, 0.225, 0.013, 0.006, 0.013, { k: 'gold' });
  }
  // voorkant: een plank met een opening voor de stam
  s.box(0.345, -0.13, 0.27, 0.36, 0.13, 0.32, timber);
  // vaandel in de teamkleur op de nok
  s.cap([-0.3, 0, 0.52], [-0.3, 0, 0.8], 0.008, timberD);
  s.ell(-0.3, 0, 0.81, 0.012, 0.012, 0.012, { k: 'gold' });
  const wave = walk ? Math.sin((f / 8) * TAU) * 0.008 : 0;
  pennant(s, [-0.3, 0, 0.795], team, wave * 125, 0.18, 0.1);
  pushers(s, -0.5, 0.2, team, mode, f);
}

// Katapult (mangonel): een onderstel op vier spaakwielen, een torsiebundel van touw, twee staanders met een beklede
// stootbalk, een werparm met een kom (en een kei: brandend met het onderzoek 'Brandende projectielen', L.fire), een windas
// achteraan en een vaandel in de teamkleur. Rijden: de wielen draaien. Aanval (0 = het schot): de arm slaat tegen de stootbalk,
// zakt dan terug, wordt opgewonden en geladen.
const CAT_ANG = [1.08, 1.2, 1.7, 2.3, 2.75, 2.98, 2.98, 2.98]; // hoek van de arm (radialen, 0 = vooruit, PI = achteruit)
export function catapult(s, L, mode, f) {
  const walk = mode === 'walk' || mode === 'run'; const atk = mode === 'atk';
  const team = L.team || '#c0392b';
  const timber = wood('#6e4826'); const timberD = wood('#4f331b');
  const iron = metal('#5f666e');
  const R = 0.072; const wz = 0.072;
  const spin = walk ? rollOf(f, R, 8) : 0;
  for (const wx of [-0.22, 0.2]) {
    for (const side of [1, -1]) {
      const wy = side * 0.165;
      s.hcyl('y', wx, wz, R, wy - 0.015, wy + 0.015, wood('#5a3a1e'));
      const fy = wy + side * 0.017;
      for (let k = 0; k < 4; k++) {
        const an = spin + (k / 4) * Math.PI;
        s.cap([wx + Math.cos(an) * R * 0.82, fy, wz + Math.sin(an) * R * 0.82], [wx - Math.cos(an) * R * 0.82, fy, wz - Math.sin(an) * R * 0.82], 0.0075, wood('#8a6238'));
      }
      for (let k = 0; k < 12; k++) {
        const a0 = (k / 12) * TAU; const a1 = ((k + 1) / 12) * TAU;
        s.cap([wx + Math.cos(a0) * R, fy - side * 0.004, wz + Math.sin(a0) * R], [wx + Math.cos(a1) * R, fy - side * 0.004, wz + Math.sin(a1) * R], 0.0085, iron);
      }
      s.hcyl('y', wx, wz, 0.018, side > 0 ? wy : wy - 0.028, side > 0 ? wy + 0.028 : wy, iron);
    }
    s.hcyl('y', wx, wz, 0.011, -0.17, 0.17, iron);
  }
  // onderstel: twee lange balken en dwarsbalken
  for (const side of [1, -1]) s.box(-0.4, side > 0 ? 0.11 : -0.145, 0.105, 0.36, side > 0 ? 0.145 : -0.11, 0.15, timber);
  for (const x of [-0.36, -0.08, 0.32]) s.box(x - 0.02, -0.145, 0.11, x + 0.02, 0.145, 0.145, timberD);
  // torsiebundel (touw) tussen de balken, met houten schijven en ijzeren hendels
  const px = -0.08; const pz = 0.17;
  s.hcyl('y', px, pz, 0.05, -0.1, 0.1, { k: 'cloth', c: rgb('#b89a62') });
  for (const side of [1, -1]) {
    s.hcyl('y', px, pz, 0.066, side * 0.1 - 0.012, side * 0.1 + 0.012, timberD);
    s.cap([px - 0.07, side * 0.118, pz], [px + 0.07, side * 0.118, pz], 0.008, iron);
  }
  // twee staanders vooraan met schoren en een beklede stootbalk
  const bx = 0.12; const bz = 0.5;
  for (const side of [1, -1]) {
    s.cap([bx, side * 0.12, 0.14], [bx, side * 0.12, bz], 0.02, timber);
    s.cap([bx + 0.17, side * 0.12, 0.14], [bx, side * 0.12, bz - 0.1], 0.014, timberD);
    s.cap([bx - 0.13, side * 0.12, 0.14], [bx, side * 0.12, bz - 0.14], 0.012, timberD);
  }
  s.hcyl('y', bx, bz, 0.026, -0.14, 0.14, timber);
  s.hcyl('y', bx - 0.012, bz, 0.03, -0.07, 0.07, { k: 'leather', c: rgb('#7a4a2a') }); // kussen
  // werparm met een kom; geladen ligt hij naar achter, bij het schot slaat hij tegen de stootbalk
  const ang = atk ? (f > 7 ? 2.98 - 1.9 * sm((f - 7) / 1.0) : K(CAT_ANG, f, false)) : 2.98;
  const AL = 0.46;
  const tip = [px + Math.cos(ang) * AL, 0, pz + Math.sin(ang) * AL];
  s.cap([px, 0, pz], tip, 0.019, wood('#7a5530'));
  for (const t of [0.35, 0.7]) s.cap([px + Math.cos(ang) * AL * t, 0, pz + Math.sin(ang) * AL * t], [px + Math.cos(ang) * (AL * t + 0.025), 0, pz + Math.sin(ang) * (AL * t + 0.025)], 0.022, iron);
  const up = [Math.cos(ang + Math.PI / 2), Math.sin(ang + Math.PI / 2)]; // kant van de kom (boven als hij geladen ligt)
  const cup = [tip[0] + up[0] * 0.035, 0, tip[2] + up[1] * 0.035];
  s.ell(cup[0], 0, cup[2], 0.05, 0.05, 0.03, wood('#5a3a1e'));
  const loaded = !atk || f >= 4;
  if (loaded) {
    const k = [cup[0] + up[0] * 0.03, 0, cup[2] + up[1] * 0.03];
    if (L.fire) {
      s.ell(k[0], k[1], k[2], 0.04, 0.04, 0.04, plain('#ff8a1e', true));
      s.ell(k[0], k[1], k[2] + 0.04, 0.026, 0.026, 0.04, plain('#ffd36a', true)); // vlam
    } else s.ell(k[0], k[1], k[2], 0.04, 0.04, 0.038, { k: 'rock', c: rgb('#9a958c') });
  }
  // windas achteraan met twee handvatten en een touw naar de arm
  s.hcyl('y', -0.33, 0.2, 0.028, -0.13, 0.13, timberD);
  for (const side of [1, -1]) {
    s.cap([-0.33, side * 0.11, 0.15], [-0.33, side * 0.11, 0.24], 0.014, timber);
    const ha = (atk ? f : 0) * 0.8;
    s.cap([-0.33, side * 0.15, 0.2], [-0.33 + Math.cos(ha) * 0.06, side * 0.15, 0.2 + Math.sin(ha) * 0.06], 0.006, iron);
  }
  if (loaded) s.cap([-0.33, 0, 0.225], [tip[0] * 0.6 + px * 0.4, 0, tip[2] * 0.6 + pz * 0.4], 0.004, plain('#cdbb92'));
  // schilden in de teamkleur op de zijkant en een vaandel achteraan
  for (const x of [-0.24, 0.2]) {
    s.ell(x, 0.152, 0.13, 0.045, 0.008, 0.035, wood('#4a3020'));
    s.ell(x, 0.157, 0.13, 0.039, 0.007, 0.03, cloth(team));
  }
  s.cap([-0.38, -0.12, 0.15], [-0.38, -0.12, 0.62], 0.008, timberD);
  s.ell(-0.38, -0.12, 0.63, 0.012, 0.012, 0.012, { k: 'gold' });
  const wave = walk ? Math.sin((f / 8) * TAU) * 0.008 : 0;
  pennant(s, [-0.38, -0.12, 0.615], team, wave * 125, 0.17, 0.095);
  pushers(s, -0.55, 0.2, team, mode, f);
}

// Grote bombarde (Turken): een kort, zwaar bronzen kanon met een wijde monding en versterkingsringen, op een houten bed
// met twee wielen en een staart die op de grond rust; kogels van steen op het bed, schilden en een vaandel in de teamkleur.
// Lopen: de wielen draaien. Aanval (beeld 0 = het schot): steekvlam, terugslag en een rookwolk die opstijgt.
const BOMB_REC = [0.04, 0.03, 0.015, 0.006, 0, 0, 0, 0];
export function bombard(s, L, mode, f) {
  const walk = mode === 'walk' || mode === 'run'; const atk = mode === 'atk';
  const team = L.team || '#c0392b';
  const timber = wood('#6e4826'); const timberD = wood('#4f331b'); const iron = metal('#5f666e');
  // wielen in het midden
  const R = 0.09; const wz = 0.09; const wx = 0.02;
  const spin = walk ? rollOf(f, R, 8) : 0;
  for (const side of [1, -1]) {
    const wy = side * 0.15;
    s.hcyl('y', wx, wz, R, wy - 0.016, wy + 0.016, wood('#5a3a1e'));
    const fy = wy + side * 0.018;
    for (let k = 0; k < 4; k++) {
      const an = spin + (k / 4) * Math.PI;
      s.cap([wx + Math.cos(an) * R * 0.82, fy, wz + Math.sin(an) * R * 0.82], [wx - Math.cos(an) * R * 0.82, fy, wz - Math.sin(an) * R * 0.82], 0.008, wood('#8a6238'));
    }
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * TAU; const a1 = ((k + 1) / 12) * TAU;
      s.cap([wx + Math.cos(a0) * R, fy - side * 0.004, wz + Math.sin(a0) * R], [wx + Math.cos(a1) * R, fy - side * 0.004, wz + Math.sin(a1) * R], 0.009, iron);
    }
    s.hcyl('y', wx, wz, 0.02, side > 0 ? wy : wy - 0.03, side > 0 ? wy + 0.03 : wy, iron);
  }
  s.hcyl('y', wx, wz, 0.012, -0.16, 0.16, iron);
  // bed: twee zware balken die achteraan op de grond rusten (staart), met dwarsbalken
  for (const side of [1, -1]) s.cap([0.26, side * 0.1, 0.14], [-0.4, side * 0.08, 0.035], 0.026, timber);
  for (const x of [0.2, -0.05, -0.3]) { const z = 0.14 + (x - 0.26) * 0.159; s.box(x - 0.022, -0.11, z - 0.02, x + 0.022, 0.11, z + 0.02, timberD); }
  // bronzen loop: liggend, met ringen en terugslag bij een schot
  const d = [1, 0, 0];
  const rec = atk ? K(BOMB_REC, f, false) : 0;
  const B = [-0.2 - rec, 0, 0.215]; const at = (t) => add(B, mul(d, t));
  const br = metal('#8a5e2e'); const bd = metal('#a87e3c');
  const bx = B[0];
  s.ell(bx + 0.005, 0, B[2], 0.05, 0.058, 0.058, br); // kulas
  s.hcyl('x', 0, B[2], 0.058, bx, bx + 0.2, br); // kamer
  s.hcyl('x', 0, B[2], 0.074, bx + 0.2, bx + 0.5, br); // wijde loop
  for (const t of [0.05, 0.19, 0.23, 0.36, 0.48]) s.hcyl('x', 0, B[2], t < 0.2 ? 0.065 : 0.081, bx + t - 0.012, bx + t + 0.012, bd); // ringen
  const M = at(0.5);
  s.hcyl('x', 0, B[2], 0.058, bx + 0.497, bx + 0.503, plain('#151210')); // de monding
  for (const side of [1, -1]) s.hcyl('y', at(0.2)[0], at(0.2)[2], 0.014, side > 0 ? 0.07 : -0.1, side > 0 ? 0.1 : -0.07, bd); // tappen
  // banden die de loop op het bed houden
  for (const t of [0.12, 0.34]) { const q = at(t); s.cap([q[0], -0.085, q[2] - 0.03], [q[0], 0.085, q[2] - 0.03], 0.008, iron); }
  // kogels van steen achteraan op het bed
  for (const [x, y, z] of [[-0.3, 0.03, 0.105], [-0.3, -0.035, 0.105], [-0.3, 0.0, 0.145]]) s.ell(x, y, z, 0.03, 0.03, 0.029, { k: 'rock', c: rgb('#8f887c') });
  // schilden in de teamkleur op de zijkant en een vaandel achteraan
  for (const side of [1, -1]) {
    s.ell(-0.16, side * 0.112, 0.1, 0.042, 0.008, 0.033, wood('#4a3020'));
    s.ell(-0.16, side * 0.117, 0.1, 0.036, 0.007, 0.028, cloth(team));
  }
  s.cap([-0.36, -0.1, 0.05], [-0.36, -0.1, 0.58], 0.008, timberD);
  s.ell(-0.36, -0.1, 0.59, 0.012, 0.012, 0.012, { k: 'gold' });
  const wave = walk ? Math.sin((f / 8) * TAU) * 0.008 : 0;
  pennant(s, [-0.36, -0.1, 0.575], team, wave * 125, 0.17, 0.095);
  pushers(s, -0.54, 0.16, team, mode, f, 0.13);
  if (atk) blast(s, add(M, mul(d, 0.01)), d, f, 2.2);
}

// Kamelenruiter (Egyptenaren): een dromedaris met één bult, een lange gebogen hals, lange dunne poten met eeltknieën en
// brede voeten; een kleed in de teamkleur met kwasten over de bult, een zadel met twee knoppen, gestreepte zadeltassen,
// een halster met kwastjes en een halsband. De ruiter draagt een hoofddoek, een rond schild en een speer.
// Lopen: telgang (de twee poten aan dezelfde kant samen), het lijf wiegt en de hals deint. Aanval: de ruiter stoot met de
// speer, de kameel heft de kop.
const K_HEAD = [0.03, 0.04, 0.03, 0.015, 0.0, -0.01, -0.005, 0.015];
export function camel(s, L, mode, f) {
  const a = (f / 8) * TAU;
  const walk = mode === 'walk' || mode === 'run'; const atk = mode === 'atk'; const die = mode === 'die'; const i0 = s.prims.length;
  const team = L.team || '#c0392b';
  const coat = { k: 'fur', c: rgb('#c49a62') };
  const coatL = { k: 'fur', c: rgb('#d3b07c') };
  const coatD = { k: 'fur', c: rgb('#9c7442') };
  const bob = walk ? Math.abs(Math.sin(a)) * 0.012 : 0;
  const bz = 0.5 + bob;
  // poten: voorpoot met 'knie' (pols) en eeltkussen, achterpoot met een sprong naar achter; brede platte voeten
  for (const [lx, side, ph, hind] of [[0.15, 1, 0, false], [-0.17, 1, 0, true], [0.15, -1, Math.PI, false], [-0.17, -1, Math.PI, true]]) {
    const [sw, lift] = walk ? legAt(f / 8 + ph / TAU + (hind ? 0 : 0.12), GAITS.pace) : [0, 0];
    const y = side * 0.056;
    const top = [lx, y, bz - 0.045];
    const foot = [lx + sw - lift * 0.3, y, 0.02 + lift];
    const knee = hind ? [lx - 0.035 + sw * 0.45, y, 0.255 + lift * 0.7] : [lx + 0.012 + sw * 0.55, y, 0.23 + lift * 0.8];
    const fet = [foot[0] - 0.006, y, foot[2] + 0.035];
    if (hind) s.rcone([lx + 0.012, y * 0.95, bz - 0.03], knee, 0.046, 0.017, coat, [1, 0.8, 1]); // dij en schenkel
    else s.rcone([lx + 0.012, y * 0.95, bz - 0.045], knee, 0.036, 0.0155, coat, [1, 0.85, 1]); // schouder en onderarm
    s.ell(knee[0], knee[1], knee[2], 0.019, 0.018, 0.021, coatD); // knobbelige knie met eelt
    s.rcone(knee, fet, 0.0125, 0.0105, coatL); // pijp
    s.ell(fet[0], fet[1], fet[2], 0.013, 0.012, 0.014, coatL); // kogel
    s.rcone(fet, [foot[0] + 0.008, y, foot[2] + 0.012], 0.011, 0.014, coatL);
    s.frustum(foot[0] + 0.012, y, 0.026, 0.02, foot[2] - 0.016, foot[2] + 0.006, plain('#6e5238'), [1.3, 1, 1], true); // brede voet
  }
  // romp: borst, buik, achterhand en het eeltkussen onder de borst
  s.ell(0, 0, bz, 0.2, 0.098, 0.1, coat);
  s.ell(0.12, 0, bz - 0.005, 0.1, 0.094, 0.11, coat);
  s.ell(-0.15, 0, bz + 0.012, 0.1, 0.084, 0.1, coat);
  s.ell(0.0, 0, bz - 0.06, 0.17, 0.084, 0.055, coatL);
  s.ell(0.13, 0, bz - 0.108, 0.04, 0.04, 0.022, coatD);
  // bult
  s.ell(-0.02, 0, bz + 0.085, 0.12, 0.072, 0.11, coat);
  // staart met een pluim
  const tw = walk ? Math.sin(a) * 0.015 : 0;
  s.cap([-0.245, 0, bz + 0.04], [-0.27, tw * 0.5, bz - 0.08], 0.011, coat);
  s.cap([-0.27, tw * 0.5, bz - 0.08], [-0.275, tw, bz - 0.15], 0.009, coatD);
  s.ell(-0.276, tw, bz - 0.165, 0.011, 0.011, 0.024, plain('#4a3420'));
  // kleed in de teamkleur over de bult, met een gouden zoom en kwasten
  const kz = bz + 0.03;
  s.ell(-0.02, 0, kz, 0.135, 0.108, 0.15, cloth(team), bz - 0.055);
  s.ell(-0.02, 0, kz, 0.138, 0.11, 0.152, cloth(shade(team, -0.3)), bz - 0.07); // donkere rand onderaan
  s.ell(-0.02, 0, bz - 0.07, 0.127, 0.101, 0.008, { k: 'gold' });
  for (let i = 0; i < 7; i++) {
    const x = -0.12 + i * 0.033; const y = 0.101 * Math.sqrt(Math.max(0, 1 - ((x + 0.02) / 0.127) ** 2));
    s.cap([x, y, bz - 0.075], [x, y + 0.003, bz - 0.1], 0.006, { k: 'gold' });
    s.ell(x, y + 0.004, bz - 0.108, 0.011, 0.011, 0.014, cloth(i % 2 ? '#e0b23a' : shade(team, 0.2)));
  }
  s.ell(-0.02, 0.105, bz + 0.02, 0.03, 0.008, 0.03, { k: 'gold' }); // medaillon
  s.ell(-0.02, 0.11, bz + 0.02, 0.016, 0.006, 0.016, plain(shade(team, 0.35)));
  // zadel bovenop de bult: kussen, een voorste en achterste knop
  const sz0 = bz + 0.185;
  s.ell(-0.02, 0, sz0, 0.09, 0.075, 0.03, leather('#6b3e1e'));
  s.ell(-0.02, 0, sz0 + 0.012, 0.075, 0.066, 0.022, cloth('#e8d6a8'));
  for (const [x, h] of [[0.06, 0.08], [-0.105, 0.065]]) {
    s.cap([x, 0, sz0], [x + (x > 0 ? 0.012 : -0.012), 0, sz0 + h], 0.011, wood('#5c3b1f'));
    s.ell(x + (x > 0 ? 0.014 : -0.014), 0, sz0 + h + 0.006, 0.016, 0.016, 0.016, { k: 'gold' });
  }
  // gestreepte zadeltassen aan beide kanten, achter het zadel
  for (const side of [1, -1]) {
    s.ell(-0.13, side * 0.104, bz + 0.07, 0.05, 0.026, 0.055, { k: 'cloth', c: rgb('#8a2f25'), c2: rgb('#e3c27a'), sw: 0.018, vert: true });
    s.cap([-0.13, side * 0.07, bz + 0.15], [-0.13, side * 0.104, bz + 0.12], 0.005, leather('#3a2414'));
  }
  // hals: van de schoft eerst naar voren en omlaag, dan omhoog naar de kop
  const nod = (walk ? Math.sin(a * 2) * 0.012 : 0) + (atk ? K(K_HEAD, f) : 0);
  const N = [[0.18, 0, bz + 0.03], [0.29, 0, bz - 0.005 + nod * 0.4], [0.37, 0, bz + 0.08 + nod * 0.8], [0.395, 0, bz + 0.2 + nod]];
  const NR = [0.066, 0.046, 0.036, 0.031];
  for (let i = 0; i < N.length - 1; i++) s.rcone(N[i], N[i + 1], NR[i], NR[i + 1], coat, [1, 0.72, 1]); // plat opzij
  s.ell(0.27, 0, bz - 0.03 + nod * 0.4, 0.055, 0.034, 0.045, coat); // keel
  // kop: lange snuit met een hangende lip, zware oogleden, kleine oren
  const hx = 0.41; const hz = bz + 0.235 + nod;
  s.ell(hx, 0, hz, 0.044, 0.031, 0.038, coat);
  s.rcone([hx + 0.012, 0, hz - 0.002], [hx + 0.1, 0, hz - 0.032], 0.032, 0.021, coat, [1, 0.78, 1]); // snuit
  s.ell(hx + 0.108, 0, hz - 0.048, 0.022, 0.022, 0.013, coatD); // onderlip
  s.ell(hx + 0.115, 0, hz - 0.03, 0.02, 0.024, 0.018, coatL); // bovenlip
  for (const side of [1, -1]) {
    s.ell(hx + 0.016, side * 0.03, hz + 0.008, 0.009, 0.006, 0.008, plain(DARK)); // ogen
    s.cap([hx + 0.006, side * 0.031, hz + 0.02], [hx + 0.028, side * 0.03, hz + 0.018], 0.006, coatD); // ooglid
    s.cap([hx - 0.03, side * 0.022, hz + 0.025], [hx - 0.045, side * 0.03, hz + 0.05], 0.008, coatD); // oren
    s.ell(hx + 0.122, side * 0.012, hz - 0.024, 0.004, 0.004, 0.005, plain('#2a1a10')); // neusgaten
  }
  // halster met kwastjes in de teamkleur, en een halsband met een bel
  const lth = leather('#3a2414');
  s.ell(hx + 0.06, 0, hz - 0.018, 0.012, 0.03, 0.03, lth);
  s.ell(hx - 0.012, 0, hz + 0.005, 0.01, 0.038, 0.044, lth);
  for (const side of [1, -1]) s.ell(hx + 0.035, side * 0.03, hz - 0.045, 0.008, 0.008, 0.016, cloth(team));
  s.ell(0.33, 0, bz + 0.03 + nod * 0.6, 0.04, 0.05, 0.01, cloth(team));
  s.ell(0.345, 0.0, bz - 0.005 + nod * 0.6, 0.014, 0.014, 0.018, metal('#c9a23a')); // bel
  // touw van de halster naar de hand van de ruiter
  s.cap([hx + 0.04, 0.03, hz - 0.035], [0.06, 0.05, sz0 + 0.12], 0.0028, plain('#7a5a34'));
  if (die) {
    const t = Math.min(1, (f + 1) / 7.5); fallOver(s, i0, s.prims.length, t, 1, 0.1); const q = sm(t * 1.15);
    person(at(s, -0.04 * q, -0.24 * q, 0.5 * (1 - q)), { team, body: '#d3bd92', leg: '#c9b184', weapon: 'spear', look: 'camel', skin: 2 }, 'die', f); return;
  }
  // ruiter op het zadel
  person(at(s, -0.02, 0, 0), { team, body: '#d3bd92', leg: '#c9b184', weapon: 'spear', look: 'camel', skin: 2, straddle: 0.105 }, atk ? 'atk' : 'idle', atk || mode === 'idle' ? f : 0, sz0 + 0.01);
}

// Strijdwagen (Egyptenaren): twee vossen in een span (kleed, borstriem en pluim in de teamkleur), een lichte wagen met de
// as achteraan en twee wielen met zes spaken, beschilderde zijwanden met goud, een boogkoker en een pijlkoker opzij, en een
// wagenmenner met een gestreepte hoofddoek die met de boog schiet (de teugels om zijn middel, zoals bij de Egyptenaren).
// Rijden: de paarden draven, de wielen draaien. Aanval: de paarden staan, de menner schiet.
export function chariot(s, L, mode, f) {
  const walk = mode === 'walk' || mode === 'run'; const atk = mode === 'atk'; const die = mode === 'die';
  const team = L.team || '#c0392b';
  const timber = wood('#7a5129'); const timberD = wood('#5a3a1e');
  // paarden: een ietsje verschillend in kleur en stap
  const hx = 0.14;
  const bits = [];
  for (const [side, coat, df] of [[-1, '#6e4426', 1], [1, '#8a5832', 0]]) {
    const r = horse(at(s, hx, side * 0.088, 0), { horse: coat, team, span: true, noRider: true, fallTo: side }, atk ? 'idle' : mode, die ? f : atk ? 0 : (f + df * 0.5) % 8);
    bits.push([r.bit[0] + hx, r.bit[1] + side * 0.088, r.bit[2]]);
  }
  const iW = s.prims.length; // vanaf hier: de wagen
  // juk over de schoft en de dissel die van onder de wagen naar het juk loopt
  const yx = hx + 0.09; const yz = 0.43;
  s.cap([yx, -0.15, yz - 0.01], [yx, 0.15, yz - 0.01], 0.009, timberD);
  for (const y of [-0.15, 0.15]) s.ell(yx, y, yz - 0.01, 0.012, 0.012, 0.012, { k: 'gold' });
  s.cap([-0.24, 0, 0.2], [-0.04, 0, 0.21], 0.011, timber);
  s.cap([-0.04, 0, 0.21], [yx, 0, yz - 0.02], 0.01, timber);
  // wielen: zes spaken, velg met ijzeren band, gouden naaf (achteraan aan de wagen)
  const ax = -0.3; const R = 0.13; const wz = R;
  const spin = walk ? -(f / 8) * (Math.PI / 3) * 5 : 0; // rolt naar voren
  for (const side of [1, -1]) {
    const wy = side * 0.165;
    for (let k = 0; k < 6; k++) {
      const an = spin + (k / 6) * TAU;
      s.cap([ax, wy, wz], [ax + Math.cos(an) * R * 0.9, wy, wz + Math.sin(an) * R * 0.9], 0.0065, wood('#8a6238'));
    }
    for (let k = 0; k < 16; k++) {
      const a0 = (k / 16) * TAU; const a1 = ((k + 1) / 16) * TAU;
      s.cap([ax + Math.cos(a0) * R, wy, wz + Math.sin(a0) * R], [ax + Math.cos(a1) * R, wy, wz + Math.sin(a1) * R], 0.011, timberD);
      s.cap([ax + Math.cos(a0) * (R + 0.008), wy, wz + Math.sin(a0) * (R + 0.008)], [ax + Math.cos(a1) * (R + 0.008), wy, wz + Math.sin(a1) * (R + 0.008)], 0.005, metal('#6e747c'));
    }
    s.cap([ax, wy - 0.02, wz], [ax, wy + 0.02, wz], 0.017, { k: 'gold' }); // naaf
  }
  s.cap([ax, -0.17, wz], [ax, 0.17, wz], 0.009, timberD); // as
  // wagenbak: vloer, voorwand en zijwanden in de teamkleur met gouden randen
  const x0 = -0.37; const x1 = -0.17; const fz = 0.2;
  s.box(x0, -0.11, fz - 0.02, x1, 0.11, fz + 0.005, timberD);
  s.box(x1 - 0.015, -0.11, fz, x1, 0.11, fz + 0.16, { k: 'leather', c: rgb(shade(team, -0.1)) });
  for (const side of [1, -1]) {
    const y0 = side > 0 ? 0.097 : -0.11; const y1 = side > 0 ? 0.11 : -0.097;
    s.box(x0 + 0.02, y0, fz, x1, y1, fz + 0.11, { k: 'leather', c: rgb(team) });
    s.cap([x0 + 0.01, side * 0.106, fz + 0.1], [x1 + 0.005, side * 0.106, fz + 0.16], 0.008, { k: 'gold' }); // bovenrand loopt op naar voren
    s.cap([x0 + 0.02, side * 0.106, fz + 0.005], [x0 + 0.01, side * 0.106, fz + 0.1], 0.007, { k: 'gold' });
  }
  s.cap([x1, -0.11, fz + 0.16], [x1, 0.11, fz + 0.16], 0.008, { k: 'gold' });
  s.ell(x1 + 0.002, 0.0, fz + 0.09, 0.006, 0.04, 0.04, { k: 'gold' }); // zonneschijf op de voorwand
  s.ell(x1 + 0.004, 0.0, fz + 0.09, 0.005, 0.024, 0.024, plain(shade(team, 0.35)));
  for (const y of [-0.06, 0.06]) s.ell(-0.29, y, fz + 0.115, 0.006, 0.006, 0.006, { k: 'gold' });
  s.ell(-0.27, 0.113, fz + 0.055, 0.03, 0.005, 0.03, { k: 'gold' }); // medaillon opzij
  s.ell(-0.27, 0.117, fz + 0.055, 0.017, 0.004, 0.017, plain(shade(team, 0.35)));
  // boogkoker en pijlkoker schuin aan de zijwand
  s.cap([-0.205, 0.122, fz + 0.15], [-0.34, 0.124, fz + 0.03], 0.02, leather('#7a4a24'));
  for (const t of [0.25, 0.7]) s.cap([-0.205 - 0.135 * t, 0.123, fz + 0.15 - 0.12 * t], [-0.205 - 0.135 * t - 0.008, 0.123, fz + 0.15 - 0.12 * t - 0.007], 0.022, { k: 'gold' });
  s.cap([-0.19, 0.13, fz + 0.17], [-0.25, 0.132, fz + 0.04], 0.014, leather('#5a3a1e'));
  for (const [dx, dz, c] of [[0, 0, '#efe7d6'], [0.008, -0.006, '#d24a3a'], [-0.007, 0.004, '#efe7d6']]) s.cap([-0.19 + dx, 0.13, fz + 0.17 + dz], [-0.18 + dx, 0.131, fz + 0.2 + dz], 0.004, plain(c));
  // wagenmenner: staat in de bak en schiet met de boog
  const px = -0.27;
  if (die) { // de wagen kantelt, de menner valt eruit
    const t = Math.min(1, (f + 1) / 7.5); fallOver(s, iW, s.prims.length, t * 0.8, -1, 0.16); const q = sm(t * 1.1);
    person(at(s, px - 0.12 * q, 0.16 * q, fz * (1 - q)), { team, body: '#b87a4c', leg: '#efe6d0', weapon: 'bow', look: 'nemes', skin: 2 }, 'die', f); return;
  }
  person(at(s, px, 0, fz), { team, body: '#b87a4c', leg: '#efe6d0', weapon: 'bow', look: 'nemes', skin: 2 }, atk ? 'atk' : 'idle', atk || mode === 'idle' ? f : 0);
  // teugels van de bitten naar zijn middel
  for (const b of bits) s.cap(b, [px + 0.05, b[1] > 0 ? 0.04 : -0.04, fz + 0.235], 0.0028, leather('#2e1d10'));
}

// de opties van de getekende figuur → een scène
export function figureScene(kind, L, mode, f) {
  const s = new Scene();
  if (kind === 'h') horse(s, L, mode, f);
  else if (kind === 's') sheep(s, L, mode, f);
  else if (kind === 'a') beastScene(s, L.look, mode, f); // wild per volk
  else if (kind === 'e') elephant(s, L, mode, f);
  else if (kind === 'r') ram(s, L, mode, f);
  else if (kind === 'c') catapult(s, L, mode, f);
  else if (kind === 'g') bombard(s, L, mode, f);
  else if (kind === 'k') camel(s, L, mode, f);
  else if (kind === 'w') chariot(s, L, mode, f);
  else person(s, L, mode, f);
  return s;
}

// voor het testen van de modellen (wordt in het spel niet gebruikt)
export const GALLERY = [
  ['dorpeling', () => figureScene('p', { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'axe' }, 'walk', 2), { ground: false, scale: 4, show: 4, fill: 0.5, ao: 3 }],
  ['speer', () => figureScene('p', { team: '#c0392b', body: '#7b5a3a', helmet: '#8e959f', weapon: 'spear' }, 'walk', 1), { ground: false, scale: 4, show: 4, fill: 0.5, ao: 3 }],
  ['zwaard', () => figureScene('p', { team: '#c0392b', body: '#5b6b85', helmet: '#aab1bb', armor: true, weapon: 'sword' }, 'idle', 0), { ground: false, scale: 4, show: 4, fill: 0.5, ao: 3 }],
  ['boog', () => figureScene('p', { team: '#c0392b', body: '#4f7a3a', hat: '#3f5a2a', weapon: 'bow' }, 'idle', 0), { ground: false, scale: 4, show: 4, fill: 0.5, ao: 3 }],
  ['ridder', () => figureScene('h', { team: '#c0392b', body: '#9aa1ab', helmet: '#c9ced6', armor: true, weapon: 'spear', horse: '#3d3530' }, 'walk', 3), { ground: false, scale: 4, show: 3, fill: 0.5, ao: 3 }],
  ['olifant', () => figureScene('e', { team: '#c0392b' }, 'walk', 2), { ground: false, scale: 4, show: 2, fill: 0.5, ao: 3 }],
  ['ram', () => figureScene('r', { team: '#c0392b' }, 'idle', 0), { ground: false, scale: 4, show: 3, fill: 0.5, ao: 3 }],
  ['katapult', () => figureScene('c', { team: '#c0392b' }, 'idle', 0), { ground: false, scale: 4, show: 3, fill: 0.5, ao: 3 }],
  ['kameel', () => figureScene('k', { team: '#c0392b' }, 'walk', 2), { ground: false, scale: 4, show: 3, fill: 0.5, ao: 3 }],
  ['strijdwagen', () => figureScene('w', { team: '#c0392b' }, 'walk', 2), { ground: false, scale: 4, show: 3, fill: 0.5, ao: 3 }],
];
