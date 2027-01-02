// 3D-modellen van mensen en ruiters (voor render3d.js): kleine figuren uit capsules en bollen, met loop- en
// werkbewegingen. Een cyclus loopt van f = 0 tot 8 (ook ertussen: 2,5 = halfweg beeld 2 en 3). De figuur kijkt naar +x (op het scherm rechtsonder); links (+y) draagt hij
// het schild, rechts (-y) het wapen. Voeten op (0, 0, 0). Hoogte van een mens: ±0,46 (zelfde als de getekende figuren).
import { Scene, rgb, poseRange, rotX, rotY, rotZ, mulM, mulV, mapSkin, mapClip } from './render3d.js';
import { beastScene } from './beastmodels.js';
import { GAITS, legAt, strideOf } from './gaits.js';
import { sheepScene } from './critters3d.js';
import { steed } from './steed.js';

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
// staf van de priester: arm en helling (+ = naar voren): opheffen en de zon op de vijand laten neerkomen
const STAFF_ARM = [1.5, 1.35, 0.95, 0.65, 0.6, 0.95, 1.35, 1.6];
const STAFF_ROT = [1.0, 0.95, 0.55, 0.2, 0.05, -0.2, -0.35, 0.35];
// de romp doet mee: voorover (lean), draaien (twist, + = de rechterschouder naar voren) en het gewicht naar voren (step)
const SLASH = { lean: [0.24, 0.27, 0.2, 0.1, 0.04, -0.05, -0.12, 0.04], twist: [0.45, 0.5, 0.35, 0.1, -0.05, -0.4, -0.62, -0.1], step: [0.034, 0.036, 0.025, 0.008, 0, -0.012, -0.02, 0.012] };
const THRUST = { lean: [0.27, 0.24, 0.14, 0.06, 0.02, 0.0, 0.0, 0.14], twist: [0.42, 0.36, 0.15, -0.1, -0.28, -0.34, -0.3, 0.1], step: [0.04, 0.036, 0.018, 0.002, -0.008, -0.012, -0.008, 0.02] };
const THROW = { lean: [0.3, 0.32, 0.2, 0.05, -0.08, -0.2, -0.22, 0.05], twist: [0.5, 0.55, 0.35, 0.05, -0.35, -0.6, -0.7, -0.15], step: [0.036, 0.036, 0.02, 0, -0.01, -0.02, -0.022, 0.01] };
const WORK = { lean: [0.06, -0.04, -0.12, -0.16, -0.02, 0.34, 0.46, 0.26], twist: [0.05, -0.15, -0.3, -0.36, -0.1, 0.25, 0.32, 0.18], step: [0, 0, -0.006, -0.01, 0, 0.012, 0.014, 0.006] };

// Praten (mode 'talk'): de rechterhand komt op, wijst iets aan en draait open, de linker doet later even mee. Handen t.o.v. de
// schouder [vooruit, opzij, omhoog]; beeld 0 en 7 = armen omlaag. nod = het hoofd knikt.
const TALK_R = [[0.028, 0.012, -0.128], [0.075, 0.012, -0.07], [0.108, 0.03, -0.028], [0.112, -0.012, -0.012], [0.095, -0.05, -0.03], [0.108, -0.004, -0.02], [0.085, 0.02, -0.062], [0.04, 0.016, -0.118]];
const TALK_L = [[0.024, 0, -0.13], [0.026, 0, -0.128], [0.036, 0.002, -0.112], [0.072, 0.006, -0.07], [0.1, 0.042, -0.036], [0.09, 0.03, -0.05], [0.05, 0.008, -0.1], [0.028, 0, -0.127]];
const TALK_NOD = [0, 0.06, -0.05, 0.1, -0.02, 0.09, 0, 0.03];
const KV = (A, f) => [0, 1, 2].map((k) => K(A.map((q) => q[k]), f));

const shade = (hex, a) => {
  const n = parseInt(hex.slice(1), 16); const f = (c) => Math.round(a < 0 ? c * (1 + a) : c + (255 - c) * a);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.max(0, Math.min(255, f(c))).toString(16).padStart(2, '0')).join('');
};
const cloth = (c, o) => ({ k: 'wool', c: rgb(c), fold: 0.75, ...o });
const plain = (c, shiny = false) => ({ k: 'plain', c: rgb(c), shiny });
const metal = (c = '#a7afb9', o) => ({ k: 'steel', c: rgb(c), ...o });
const wood = (c = '#7a5129') => ({ k: 'timber', c: rgb(c) });
const leather = (c = '#5a3a1e') => ({ k: 'leather', c: rgb(c) });
const mail = (c = '#9aa3ad') => ({ k: 'rings', c: rgb(c) });
const flesh = (c) => ({ k: 'skin', c: rgb(c) });
const hairM = (c, d = [0, 0, 1]) => ({ k: 'hair', c: rgb(c), d });
const GOLD = { k: 'gold', c: [0.83, 0.63, 0.24] };
const DARK = '#1c1410';

// ---------- volkeren ----------
// Kledij per volk (L.civ = het volk van de stad) voor dorpelingen en gewone soldaten; de elite (L.look) krijgt de stijl van
// haar volk via LOOK_C. vill = kleuren van de kiel van dorpelingen (per huidskleur), head = hoofddeksel van een werkende
// dorpeling, arch = van een boogschutter, helm = helm, shield = vorm van het schild ('' = rond bij een speer, een
// puntschild bij een zwaard), foot = schoeisel, bare = blote benen, long = kleed tot op de schenen, fringe = franje aan de
// zoom, kilt = linnen schort, chest = blote borst (de helft van de dorpelingen), emb = embleem op het schild (zoals de vaandels).
const CIV_P = {
  none: { head: 'straw', helm: 'nasal', shield: '', foot: 'boot', emb: 1 },
  egypt: { short: true, vill: ['#efe9da', '#e2d6bc', '#f2ede2', '#d9cba8'], kilt: true, chest: true, bare: true, head: 'khat', arch: 'khat', helm: 'khat', shield: 'arch', foot: 'sandal', collar: true, hair: '#1f1a16', shave: true, emb: 2 },
  greek: { short: true, vill: ['#e9dfc8', '#b85a3a', '#d6c49a', '#6f86a8'], hem: '#2c5fae', bare: true, head: 'petasos', arch: 'petasos', helm: 'corinth', shield: 'aspis', foot: 'sandal', greaves: true, emb: 3 },
  yamato: { vill: ['#2b4a7a', '#3a5a6a', '#5a4a3a', '#33405f'], sash: '#e9e1cc', lapel: '#e9e1cc', leg: '#2a2a30', head: 'kasa', arch: 'jingasa', helm: 'jingasa', shield: 'tate', foot: 'zori', hair: '#1f1a16', shave: true, emb: 4 },
  babylon: { short: true, vill: ['#a8642e', '#8a3a2a', '#c9a24a', '#6b4a2b'], long: true, fringe: true, bare: true, head: 'band', arch: 'band', helm: 'cone', shield: 'round', foot: 'sandal', beard: true, hair: '#1f1a16', emb: 5 },
  persia: { baggy: true, vill: ['#7a2b5a', '#1f7a7a', '#a8642e', '#3a4a8a'], leg: '#c9a24a', trim: '#e0b23a', head: 'cap', arch: 'cap', helm: 'tiara', shield: 'spara', foot: 'shoe', emb: 6 },
  // Chinezen: katoen in indigo en blauw met een overslag, kegelhoed van bamboe (douli), haarknot, ronde helm met een rode
  // kwast, gelakte lamellen (lam) en een rond schild van rotan
  chinese: { vill: ['#2f5f8f', '#4a6a7a', '#7a4a3a', '#3a4a6a'], lapel: '#e9e1cc', leg: '#2a2a30', head: 'douli', arch: 'cnhelm', helm: 'cnhelm', shield: 'round', foot: 'shoe', hair: '#1f1a16', bun: true, lam: true, emb: 11 },
  // Turken: tulband, een brede sjerp om het middel, snor (mous), spitse helm met een tulband errond (chichak), rond schild
  turks: { baggy: true, vill: ['#a8322a', '#2a64a8', '#d9cba8', '#6a4a2c'], sash: '#c9a24a', head: 'turban', arch: 'turban', helm: 'chichak', shield: 'round', foot: 'boot', mous: true, hair: '#1f1a16', emb: 12 },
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
  medjay: { ...CIV_P.egypt, sash: '#b8322a' },
  kryptes: { ...CIV_P.greek, greaves: false, hem: '#8a7a5a', sash: '#b8322a' },
  shinobi: { ...CIV_P.yamato, sash: '#b8322a', lapel: '#0f1722' },
  bairu: { ...CIV_P.babylon, long: false, sash: '#b8322a' },
  kingseye: { ...CIV_P.persia, long: true, sash: '#b8322a' },
  jinyiwei: { ...CIV_P.chinese, long: true, lapel: null, sash: '#b8322a' },
  bostanci: { ...CIV_P.turks, long: true, sash: '#b8322a' },
  gestr: { ...CIV_P.vikings, sash: '#b8322a' },
  mahout: { ...CIV_P.none, bare: true, foot: 'sandal', short: true },
};
const SPY = new Set(['medjay', 'kryptes', 'shinobi', 'bairu', 'kingseye', 'jinyiwei', 'bostanci', 'gestr']);
const DARKM = (c = '#3a3026') => metal(c);
// lantaarn aan de hand: p = ring; soort per volk
function lantern(s, h, kind) {
  const [x, y, z0] = h; const z = z0 - 0.022; const glow = { k: 'plain', c: [1.9, 1.35, 0.55] };
  s.cap([x, y, z0 + 0.004], [x, y, z], 0.0022, DARKM());
  if (kind === 'paper' || kind === 'silk') {
    const c = kind === 'silk' ? { k: 'plain', c: [1.7, 0.42, 0.22] } : glow; const k = kind === 'silk' ? '#c99a3a' : '#1c1a1e';
    s.ell(x, y, z - 0.034, 0.0265, 0.0265, 0.0285, c);
    for (let i = -2; i <= 2; i++) { const q = i * 0.0098; const r = 0.0265 * Math.sqrt(Math.max(0, 1 - (q / 0.0285) ** 2)) + 0.0006; s.cyl(x, y, r, z - 0.034 + q - 0.0007, z - 0.034 + q + 0.0007, plain(kind === 'silk' ? '#7a1f16' : '#b98a3a')); }
    s.cyl(x, y, 0.0125, z - 0.009, z - 0.003, plain(k, true)); s.cyl(x, y, 0.0125, z - 0.066, z - 0.06, plain(k, true));
    if (kind === 'silk') s.cap([x, y, z - 0.066], [x, y, z - 0.086], 0.003, cloth('#c0392b'));
  } else if (kind === 'oil') { // bronzen olielampje in een open korfje
    const b = metal('#b98a3c'); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.cap([x + Math.cos(a) * 0.02, y + Math.sin(a) * 0.02, z - 0.05], [x + Math.cos(a) * 0.006, y + Math.sin(a) * 0.006, z - 0.002], 0.0019, b); }
    s.frustum(x, y, 0.013, 0.0225, z - 0.06, z - 0.046, b); s.ell(x, y, z - 0.034, 0.0105, 0.0105, 0.0165, glow); s.ell(x, y, z - 0.041, 0.014, 0.014, 0.008, glow);
  } else { // ijzeren of koperen lantaarn met hoornen ruitjes
    const b = kind === 'brass' ? metal('#c99a3a') : DARKM('#4a443e');
    s.cyl(x, y, 0.0175, z - 0.056, z - 0.02, glow); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; s.cap([x + Math.cos(a) * 0.019, y + Math.sin(a) * 0.019, z - 0.056], [x + Math.cos(a) * 0.019, y + Math.sin(a) * 0.019, z - 0.02], 0.0022, b); }
    s.cyl(x, y, 0.0225, z - 0.063, z - 0.055, b); s.cone(x, y, 0.0245, z - 0.021, z + 0.002, b); if (kind === 'brass') s.ell(x, y, z + 0.002, 0.005, 0.005, 0.007, GOLD);
  }
}
function dagger(s, hand, rot, L = 0.1) {
  const d = [Math.sin(rot), 0, Math.cos(rot)]; const e = [Math.cos(rot), 0, -Math.sin(rot)]; const P = (q, o = 0) => add(hand, add(mul(d, q), mul(e, o)));
  planeShield(s, [[-0.0075, 0.01], [0.0075, 0.01], [0.0085, L * 0.6], [0, L], [-0.0062, L * 0.6]], hand, e, d, [0, 1, 0], -0.002, 0.002, metal('#dfe5ec'));
  s.cap(P(0.008, -0.014), P(0.008, 0.014), 0.0042, metal('#b08a3a')); s.cap(P(0.004), P(-0.022), 0.0054, leather('#3a2414')); s.ell(...P(-0.026), 0.0068, 0.006, 0.0068, GOLD);
}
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

// delen van een huid een beetje dikker: een kleed of riem die het lijf volgt
const grow = (parts, g) => parts.map((q) => (q.r ? { ...q, r: q.r.map((v) => v + g) } : { ...q, ra: q.ra + g, rb: q.rb + g }));
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// dezelfde scène, verkleind rond punt c (factor k): zo krijgt het hoofd met alles erop (helm, hoed, haar) de juiste maat
export function scl(s, c, k) {
  const P = (a) => [c[0] + (a[0] - c[0]) * k, c[1] + (a[1] - c[1]) * k, c[2] + (a[2] - c[2]) * k];
  const Z = (z) => c[2] + (z - c[2]) * k;
  return {
    get prims() { return s.prims; }, pt: (a) => s.pt(P(a)),
    skin: (parts, m, q, o = {}) => s.skin(mapSkin(parts, P, (v) => v, k), m, (q ?? 0.012) * k, { ...o, clip: mapClip(o.clip, P, (v) => v), kc: (o.kc || 0.009) * k }),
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

// Wat bij elkaar hoort (kiel en mouwen, blote armen en borst, maliën) wordt per figuur verzameld en op het einde als één
// vloeiende huid getekend (flush): zo groeien de mouwen uit de schouders in plaats van erin te steken.
let GB = null;
const flushGarb = (s) => {
  if (GB.cloth.length) s.skin(GB.cloth, GB.clothM, 0.0085);
  if (GB.skin.length) s.skin(GB.skin, flesh(GB.skinC), 0.006);
  if (GB.mail.length) s.skin(GB.mail, GB.mailM, 0.0085);
};
// een arm: opperarm met de schouderspier, onderarm die naar de pols toe smaller wordt, een manchet of armbeschermer, en de
// hand (een vuist met duim en vingers). guard = armbeschermer; bij blote armen (sleeve === skin) zie je de spieren.
function limb(s, sh, el, hand, sleeve, skin, guard = null) {
  const dx = hand[0] - el[0]; const dy = hand[1] - el[1]; const dz = hand[2] - el[2]; const dl = Math.hypot(dx, dy, dz) || 1;
  const d = [dx / dl, dy / dl, dz / dl]; const wrist = add(hand, mul(d, -0.0115));
  const bare = sleeve === skin; const half = bare || GB.short; // half: de mouw stopt bij de elleboog
  const side = sh[1] < 0 ? -1 : 1; const ua = norm(sub(el, sh));
  const out = norm(sub([0, side, 0], mul(ua, ua[1] * side))); // buitenkant van de bovenarm
  if (bare) {
    GB.skin.push({ a: sh, b: el, ra: 0.0165, rb: 0.012, k: 0.012 }, { c: add(add(sh, mul(ua, 0.012)), mul(out, 0.003)), r: [0.0185, 0.0165, 0.021], k: 0.01 },
      { c: add(lerp3(sh, el, 0.62), [0.0045, 0, 0.001]), r: [0.0125, 0.0115, 0.0175], k: 0.008 });
  } else {
    const G = GB.up ? GB.mail : GB.cloth; const g = GB.up ? 0.0026 : 0;
    G.push({ a: sh, b: lerp3(sh, el, half ? 0.86 : 1), ra: 0.0176 + g, rb: (half ? 0.0156 : 0.0142) + g, k: 0.01 }, { c: add(sh, mul(ua, 0.008)), r: [0.0186 + g, 0.0174 + g, 0.0205 + g], k: 0.01 });
    if (!half) {
      GB.cloth.push({ a: lerp3(sh, el, GB.up ? 0.8 : 0.97), b: el, ra: 0.0148, rb: 0.0146, k: 0.004 }, { a: el, b: wrist, ra: 0.0146, rb: 0.0112, k: 0.005 });
      GB.cloth.push({ c: lerp3(el, wrist, 0.22), r: [0.0152, 0.0142, 0.0152], k: 0.006 }); // de stof bolt op bij de elleboog
    } else { // opgerolde mouw of korte tuniek
      const cu = lerp3(sh, el, 0.84); s.rcone(lerp3(sh, el, 0.76), cu, 0.0182 + g, 0.0178 + g, cloth(shade(GB.up ? '#8d6a44' : sleeve, -0.14)));
      GB.skin.push({ a: lerp3(sh, el, 0.7), b: el, ra: 0.0118, rb: 0.0112, k: 0.006 });
    }
  }
  if (half) { // blote onderarm
    GB.skin.push({ a: el, b: wrist, ra: 0.0118, rb: 0.0083, k: 0.007 }, { c: lerp3(el, wrist, 0.3), r: [0.0138, 0.0128, 0.0158], k: 0.008 });
    if (guard || GB.bracer) { s.rcone(lerp3(el, wrist, 0.45), lerp3(el, wrist, 0.98), 0.0133, 0.0106, guard || GB.bracer); for (const q of [0.5, 0.92]) s.rcone(lerp3(el, wrist, q), lerp3(el, wrist, q + 0.05), 0.0139 - q * 0.0026, 0.0137 - q * 0.0026, GOLD); }
  } else if (GB.wide) { // wijde mouw met een zoom (priester, edelman)
    s.skin([{ a: lerp3(el, wrist, 0.1), b: lerp3(el, wrist, 0.86), ra: 0.0145, rb: 0.0205 }, { a: lerp3(el, wrist, 0.6), b: add(lerp3(el, wrist, 0.8), [0, 0, -0.012]), ra: 0.012, rb: 0.0135, k: 0.008 }], cloth(sleeve), 0.006); s.rcone(lerp3(el, wrist, 0.8), lerp3(el, wrist, 0.94), 0.0212, 0.0216, cloth(GB.wide));
  } else {
    const g = guard || GB.bracer || leather(shade(sleeve, -0.38));
    s.rcone(lerp3(el, wrist, 0.42), lerp3(el, wrist, 0.98), 0.0148, 0.0121, g); // armbeschermer
    for (const q of [0.45, 0.68, 0.9]) s.rcone(lerp3(el, wrist, q), lerp3(el, wrist, q + 0.035), 0.0156 - q * 0.0026, 0.0155 - q * 0.0026, GB.bracer ? GB.bracer : leather('#2e1d10')); // riempjes
  }
  if (GB.cap) s.ell(el[0], el[1] + side * 0.002, el[2], 0.0165, 0.0165, 0.017, GB.cap); // elleboogstuk van een harnas
  // hand: handpalm, gebogen vingers en een duim
  const f = norm(sub([1, 0, 0], mul(d, d[0]))); const n = Math.abs(d[0]) > 0.9 ? [0, 0, 1] : f;
  const c = add(hand, mul(d, 0.001)); const lat = cross(d, n);
  s.skin([{ c, r: [0.0098, 0.0078, 0.0112], ax: [n, lat, d] }, { c: add(add(c, mul(n, 0.0058)), mul(d, 0.0045)), r: [0.0066, 0.0082, 0.0068], ax: [n, lat, d], k: 0.004 }, { a: wrist, b: c, ra: 0.0078, rb: 0.0082 },
    { a: add(c, mul(d, -0.004)), b: add(add(c, mul(n, 0.0085)), add(mul(lat, -side * 0.005), mul(d, -0.001))), ra: 0.0044, rb: 0.0036, k: 0.003 }], GB.glove || flesh(skin), 0.005).hand = hand;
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
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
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

// zwaard vanuit de hand in richting rot (0 = omhoog, + = naar voren): een plat blad met een punt, een bloedgroef, een
// pareerstang, een omwikkelde greep en een knop. big = lang, licht gebogen zwaard (katana)
function swordAt(s, hand, rot, blade, big = false) {
  const d = [Math.sin(rot), 0, Math.cos(rot)]; const e = [Math.cos(rot), 0, -Math.sin(rot)]; // e = snede (naar voren)
  const L = big ? 0.185 : 0.165; const st = metal(shade(blade, big ? 0.1 : 0)); const P = (t, o = 0) => add(hand, add(mul(d, t), mul(e, o)));
  if (big) { // licht gebogen kling, in drie stukken
    const c = [0, 0.0015, 0.0045, 0.0095]; const n = 3;
    for (let i = 0; i < n; i++) { const t0 = 0.014 + ((L - 0.014) * i) / n; const t1 = 0.014 + ((L - 0.014) * (i + 1)) / n; const w = 0.0056; planeShield(s, i === n - 1 ? [[-c[i] - w, t0], [-c[i] + w, t0], [-c[i + 1] + 0.002, t1 - 0.012], [-c[i + 1] - w, t1]] : [[-c[i] - w, t0 - 0.001], [-c[i] + w, t0 - 0.001], [-c[i + 1] + w, t1], [-c[i + 1] - w, t1]], hand, e, d, [0, 1, 0], -0.0017, 0.0017, st); }
  } else {
    planeShield(s, [[-0.0078, 0.012], [0.0078, 0.012], [0.006, L - 0.024], [0, L], [-0.006, L - 0.024]], hand, e, d, [0, 1, 0], -0.0019, 0.0019, st);
    s.cap(P(0.018), P(L - 0.045), 0.0026, metal(shade(blade, -0.34))); // bloedgroef
  }
  if (big) s.skin([{ c: P(0.01), r: [0.0115, 0.0115, 0.0026], ax: [e, [0, 1, 0], d] }], GOLD, 0.002); // tsuba
  else { s.rcone(P(0.009, -0.021), P(0.009, 0), 0.0036, 0.0046, metal('#b08a3a')); s.rcone(P(0.009, 0), P(0.009, 0.021), 0.0046, 0.0036, metal('#b08a3a')); }
  s.cap(P(0.004), P(-0.024), 0.0054, leather('#3a2414')); for (const t of [-0.004, -0.012, -0.02]) s.cap(P(t - 0.0008), P(t + 0.0008), 0.0062, leather('#6a4626')); // greep
  const k = P(-0.03); s.ell(k[0], k[1], k[2], 0.0078, 0.0062, 0.0078, GOLD); // knop
}
// speerpunt: een blad als een laurierblad met een ribbe, een huls en een omwikkeling eronder. tip = einde van de steel
function spearHead(s, tip, d, k = 1, c = '#cfd6de') {
  const e = Math.abs(d[2]) > 0.8 ? norm([0.75, -0.66, 0]) : norm(cross([0, 1, 0], d)); const e1 = norm(sub(e, mul(d, dot(e, d)))); const n = cross(d, e1); const at = (t) => add(tip, mul(d, t * k));
  s.rcone(at(-0.03), at(0.008), 0.0092 * k, 0.0062 * k, metal('#8e959f')); // huls
  planeShield(s, [[0, -0.002], [0.0095, 0.018], [0.0078, 0.034], [0, 0.068], [-0.0078, 0.034], [-0.0095, 0.018]].map(([a, b]) => [a * k, b * k]), tip, e1, d, n, -0.0022 * k, 0.0022 * k, metal(c));
  s.rcone(at(0.0), at(0.056), 0.0042 * k, 0.0014 * k, metal(shade(c, 0.18))); // ribbe
  for (const t of [-0.042, -0.05]) s.cap(at(t - 0.002), at(t + 0.002), 0.0088 * k, leather('#3a2414'));
}
// lange stok (speer, lans, werpspeer) door de hand: 'back' achter de hand, 'front' ervoor, punt van metaal
function pole(s, hand, dir, back, front, shaft = '#7a5129', r = 0.007) {
  const d = norm(dir);
  const tip = add(hand, mul(d, front)); const end = add(hand, mul(d, -back));
  s.rcone(end, tip, r * 0.98, r * 0.86, wood(shaft));
  if (r > 0.006) { s.rcone(end, add(end, mul(d, 0.022)), r * 1.18, r * 1.15, metal('#7d848d')); for (const t of [-0.02, 0.018]) s.cap(add(hand, mul(d, t - 0.006)), add(hand, mul(d, t + 0.006)), r * 1.12, leather('#4a2e18')); }
  spearHead(s, tip, d, r / 0.0072);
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

// ruw stuk steen met breukvlakken
function boulder(s, c, r, seed, col) {
  const pl = []; let q = seed * 97 + 13; const rnd = () => { q = (q * 16807) % 2147483647; return (q % 1000) / 1000; };
  for (let i = 0; i < 16; i++) { const z = 1 - (2 * (i + 0.5)) / 16; const a = i * 2.39996 + rnd(); const h = Math.sqrt(1 - z * z); const n = [Math.cos(a) * h, Math.sin(a) * h, z]; const k = 0.8 + rnd() * 0.2; const N = [n[0] / r[0], n[1] / r[1], n[2] / r[2]]; pl.push([...N, dot(N, c) + k]); }
  s.poly(pl, [c[0] - r[0] * 1.15, c[1] - r[1] * 1.15, c[2] - r[2] * 1.15, c[0] + r[0] * 1.15, c[1] + r[1] * 1.15, c[2] + r[2] * 1.15], { k: 'rock', c: rgb(col) });
}
function tool(s, kind, hand, rot) {
  // rot 0 = steel recht omhoog; positief = naar voren
  const dir = [Math.sin(rot), 0, Math.cos(rot)];
  const end = add(hand, [dir[0] * 0.15, 0, dir[2] * 0.15]);
  const st = add(hand, [-dir[0] * 0.03, 0, -dir[2] * 0.03]);
  s.cap(st, end, 0.006, wood('#8a5f33'));
  const head = add(hand, [dir[0] * 0.14, 0, dir[2] * 0.14]);
  const e0 = [dir[2], 0, -dir[0]]; const Q = (a, b) => add(head, add(mul(e0, a), mul(dir, b))); const ir = metal('#8a9099');
  if (kind === 'pick') { // houweel: een gebogen ijzer, spits aan de ene kant en een beitel aan de andere
    s.skin([{ a: Q(0, 0.002), b: Q(0.03, -0.003), ra: 0.0078, rb: 0.0062 }, { a: Q(0.03, -0.003), b: Q(0.058, -0.0125), ra: 0.0062, rb: 0.0016 }, { a: Q(0, 0.002), b: Q(-0.028, -0.002), ra: 0.0078, rb: 0.0064 }, { a: Q(-0.028, -0.002), b: Q(-0.05, -0.0085), ra: 0.0064, rb: 0.0036, sc: [1, 1.5, 1] }], ir, 0.005);
  } else if (kind === 'hoe') { s.cap(head, Q(0.012, 0.002), 0.0062, ir); planeShield(s, [[0.008, -0.004], [0.044, -0.016], [0.047, -0.011], [0.01, 0.006]], head, e0, dir, [0, 1, 0], -0.0165, 0.0165, ir); }
  else if (kind === 'hammer') { planeShield(s, [[-0.024, -0.0095], [0.02, -0.0095], [0.024, -0.007], [0.024, 0.007], [0.02, 0.0095], [-0.024, 0.0095]], head, e0, dir, [0, 1, 0], -0.0095, 0.0095, metal('#6e747c')); s.cap(Q(0, 0.006), Q(0, 0.013), 0.0066, wood('#8a5f33')); }
  else { // bijl: een oog rond de steel en een blad dat naar de snede toe breder wordt
    const e = e0; // kant van de snede
    s.skin([{ a: Q(-0.014, 0), b: Q(0.01, 0), ra: 0.0072, rb: 0.0078 }], metal('#7a8088'), 0.002);
    planeShield(s, [[0.004, -0.0085], [0.026, -0.0135], [0.042, -0.0235], [0.0475, -0.008], [0.047, 0.008], [0.041, 0.0185], [0.024, 0.0105], [0.004, 0.0085]], head, e, dir, [0, 1, 0], -0.0028, 0.0028, metal('#9aa1aa'));
    planeShield(s, [[0.0385, -0.022], [0.0425, -0.0245], [0.0485, -0.008], [0.048, 0.008], [0.0415, 0.0195], [0.0385, 0.0175]], head, e, dir, [0, 1, 0], -0.0014, 0.0014, metal('#e2e7ec')); // geslepen snede
    s.cap(Q(0, 0.004), Q(0, 0.0125), 0.0062, wood('#8a5f33'));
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

// ogen: klein, in de schaduw van de oogkas, met een bovenlid; zachte wenkbrauwen in de kleur van het haar
function face(s, L, hz, skin, hair) {
  const brow = rgb(shade(hair, -0.12)); const sk = rgb(skin); const br = { k: 'plain', c: brow.map((v, i) => v * 0.62 + sk[i] * 0.3) }; const lid = { k: 'skin', c: sk.map((v) => v * 0.8) };
  for (const side of [1, -1]) {
    s.ell(0.0312, side * 0.0122, hz + 0.0012, 0.0036, 0.0042, 0.0023, plain('#a99c8c')); // oogbol
    s.ell(0.0334, side * 0.0119, hz + 0.001, 0.0021, 0.0026, 0.0023, plain('#2a1c14')); // iris en pupil
    s.rcone([0.0328, side * 0.0078, hz + 0.0036], [0.0305, side * 0.0166, hz + 0.0032], 0.0019, 0.0016, lid); // bovenlid
    s.rcone([0.0342, side * 0.0068, hz + 0.0092], [0.0302, side * 0.0182, hz + 0.0094], 0.0016, 0.0009, br); // wenkbrauw
  }
}

const isVill = (L) => !L.look && !L.barb && !L.team && (L.weapon === 'tool' || !L.weapon);

// hoofddeksels en helmen (in de ruimte van het hoofd: hz = midden van het hoofd)
// haar rond het hoofd: achterhoofd, nek en bakkebaarden (top = ook bovenop, als er geen hoed op staat)
function hairCap(s, hz, hair, top = false, long = 0) {
  const P = [{ c: [-0.0085, 0, hz + 0.007], r: [0.0335, 0.0335, 0.033] }, { c: [-0.02, 0, hz - 0.012], r: [0.0205, 0.0295, 0.026] }];
  for (const y of [1, -1]) P.push({ a: [0.01, y * 0.0305, hz + 0.008], b: [0.008, y * 0.029, hz - 0.008], ra: 0.006, rb: 0.0042, k: 0.006 }); // bakkebaarden
  if (top) {
    P.push({ c: [-0.001, 0, hz + 0.0175], r: [0.0345, 0.032, 0.0275] });
    for (let i = -2; i <= 2; i++) P.push({ a: [0.012, i * 0.0105, hz + 0.037], b: [0.0325 - Math.abs(i) * 0.003, i * 0.0125 + 0.003, hz + 0.0225 - (i % 2 ? 0.003 : 0)], ra: 0.0085, rb: 0.0034, k: 0.005 }); // lokken op het voorhoofd
  }
  if (long) for (let i = -2; i <= 2; i++) P.push({ a: [-0.024 + Math.abs(i) * 0.006, i * 0.013, hz - 0.012], b: [-0.03 + Math.abs(i) * 0.008, i * 0.0155, hz - 0.03 - long + (i % 2 ? 0.006 : 0)], ra: 0.013, rb: 0.0065, k: 0.006 });
  s.skin(P, hairM(hair), 0.01);
}
// kap: om het hoofd, open aan het gezicht, met een kraag over de schouders; tail = met een punt die in de nek hangt
function hood(s, hz, col, tail = false) {
  const m = cloth(col); hairCap(s, hz - 0.002, '#4a3320');
  s.skin([{ c: [-0.0055, 0, hz + 0.0115], r: [0.0415, 0.0405, 0.0425] }, { c: [-0.012, 0, hz - 0.022], r: [0.036, 0.0385, 0.028] }, { c: [0.012, 0, hz - 0.0445], r: [0.0265, 0.0275, 0.0115] },
    ...(tail ? [{ a: [-0.03, 0, hz + 0.036], b: [-0.052, 0.002, hz + 0.026], ra: 0.0165, rb: 0.0095, k: 0.012 }, { a: [-0.052, 0.002, hz + 0.026], b: [-0.062, 0.004, hz - 0.006], ra: 0.0095, rb: 0.0042, k: 0.006 }] : [])], m, 0.011,
  { clip: [[1, 0, -0.05, 0.0305 - 0.05 * hz]] });
  s.skin([{ a: [0.03, 0.0, hz + 0.0355], b: [0.0335, 0, hz + 0.0355], ra: 0.004, rb: 0.004 }, ...[1, -1].flatMap((y) => [{ a: [0.0315, 0, hz + 0.0365], b: [0.029, y * 0.0265, hz + 0.0225], ra: 0.0052, rb: 0.0052 }, { a: [0.029, y * 0.0265, hz + 0.0225], b: [0.0275, y * 0.0305, hz - 0.012], ra: 0.0052, rb: 0.0052 }, { a: [0.0275, y * 0.0305, hz - 0.012], b: [0.03, y * 0.0135, hz - 0.0405], ra: 0.0052, rb: 0.0052 }])], cloth(shade(col, -0.18)), 0.004); // omgeslagen rand
}
function strawHat(s, hz, hc, hair) { // dorpeling: strohoed met een licht golvende rand, een bol en een donkere band
  hairCap(s, hz, hair);
  s.skin([{ pl: 1, c: [0.001, 0], z0: hz + 0.0165, z1: hz + 0.0255, r0: 0.0655, r1: 0.05, sc: [1, 0.98], amp: 0.02, n: 5, ph: 1 }], { k: 'hay', c: rgb(hc) }, 0.002);
  s.skin([{ a: [0, 0, hz + 0.026], b: [-0.001, 0, hz + 0.045], ra: 0.0345, rb: 0.0265 }, { c: [0.003, 0, hz + 0.0685], r: [0.02, 0.006, 0.004], k: 0.008 }], { k: 'hay', c: rgb(shade(hc, -0.05)) }, 0.008, { clip: [[0, 0, -1, -(hz + 0.022)]] });
  s.frustum(0, 0, 0.0362, 0.0352, hz + 0.0245, hz + 0.0335, cloth(shade(hc, -0.6)), null, true);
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
  const nm = team ? { k: 'wool', c: rgb('#e9e2d2'), c2: rgb(team), sw: 0.0078, zs: true, fold: 0.4 } : cloth('#e6decb');
  s.skin([{ c: [-0.005, 0, hz + 0.0145], r: [0.0412, 0.0392, 0.0375] }, { c: [-0.027, 0, hz - 0.022], r: [0.0215, 0.0335, 0.036] }, { a: [-0.034, 0, hz - 0.04], b: [-0.036, 0, hz - 0.075], ra: 0.014, rb: 0.0085, k: 0.01 },
    ...[1, -1].flatMap((y) => [{ a: [0.002, y * 0.036, hz + 0.006], b: [0.003, y * 0.0405, hz - 0.028], ra: 0.0115, rb: 0.0125 }, { a: [0.003, y * 0.0405, hz - 0.028], b: [0.022, y * 0.033, hz - 0.07], ra: 0.0125, rb: 0.009, sc: [0.7, 1, 1] }])], nm, 0.01, { clip: [[0.9, 0, -0.43, 0.9 * 0.0245 - 0.43 * hz]] });
  s.frustum(-0.001, 0, 0.0412, 0.0405, hz + 0.009, hz + 0.0155, team ? GOLD : cloth('#c9a24a'), [1, 0.945, 1], true);
}
function bashlyk(s, hz, col) { // Perzië: zachte muts met een punt die naar voren valt en flappen over wangen en nek
  hairCap(s, hz, '#1f1a16');
  s.skin([{ c: [-0.004, 0, hz + 0.0155], r: [0.0408, 0.0388, 0.039] }, { a: [-0.002, 0, hz + 0.048], b: [0.02, 0, hz + 0.0675], ra: 0.02, rb: 0.0125 }, { a: [0.02, 0, hz + 0.0675], b: [0.036, 0, hz + 0.057], ra: 0.0125, rb: 0.0072, k: 0.006 }, { c: [-0.027, 0, hz - 0.02], r: [0.0195, 0.034, 0.031] },
    ...[1, -1].map((y) => ({ a: [0.004, y * 0.0355, hz + 0.002], b: [0.016, y * 0.029, hz - 0.044], ra: 0.0105, rb: 0.0062, sc: [1.3, 0.7, 1] }))], cloth(col), 0.01, { clip: [[0.88, 0, -0.47, 0.88 * 0.0235 - 0.47 * hz]] });
  s.frustum(0, 0, 0.0412, 0.0402, hz + 0.0175, hz + 0.0235, GOLD, [1, 0.95, 1], true);
}
function fillet(s, hz, hair, band) { // Babylon: lang haar met krullen in de nek en een hoofdband
  hairCap(s, hz, hair, true, 0.016);
  s.frustum(0, 0, 0.0392, 0.0382, hz + 0.0195, hz + 0.0275, cloth(band), [1, 0.95, 1], true);
  s.ell(0.0385, 0, hz + 0.0235, 0.0026, 0.0045, 0.0045, GOLD);
}
function jingasa(s, hz, hair) { // Yamato: platte, gelakte kegelhoed met een gouden mon en een kinkoord
  hairCap(s, hz, hair);
  s.cone(0, 0, 0.074, hz + 0.022, hz + 0.058, plain('#1e1c20', true));
  s.cyl(0, 0, 0.0745, hz + 0.019, hz + 0.023, plain('#3a2a20'));
  s.ell(0.021, 0.021, hz + 0.044, 0.009, 0.009, 0.004, { k: 'gold' });
  for (const side of [1, -1]) s.cap([0.004, side * 0.036, hz + 0.018], [0.024, side * 0.016, hz - 0.036], 0.0022, plain('#efe6d2'));
}
function kabuto(s, hz, capped) { // Yamato: zwarte helm met ribben, een nekscherm van lamellen, omgeslagen flappen en gouden hoorns
  const bk = plain('#25242a', true); const lm = { k: 'lamellar', c: rgb('#2b2930'), c2: rgb('#a83028') };
  s.skin([{ pl: 1, c: [-0.01, 0], z0: hz - 0.046, z1: hz + 0.008, r0: 0.0665, r1: 0.0425, sc: [0.9, 1.05] }], lm, 0.002, { clip: [[1, 0, -0.3, 0.008 - 0.3 * hz]] }); // shikoro
  s.skin([{ c: [0, 0, hz + 0.0145], r: [0.0412, 0.0388, 0.0345] }], bk, 0.002, { clip: [[0, 0, -1, -(hz + 0.004)]] });
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; s.cap([Math.cos(a) * 0.0385, Math.sin(a) * 0.0362, hz + 0.027], [Math.cos(a) * 0.012, Math.sin(a) * 0.0115, hz + 0.0478], 0.0014, metal('#5a5760')); }
  s.ell(0, 0, hz + 0.049, 0.0075, 0.0075, 0.0034, GOLD);
  s.skin([{ a: [0.036, 0, hz + 0.0125], b: [0.0495, 0, hz + 0.0065], ra: 0.0062, rb: 0.0032, sc: [1, 4.4, 0.6] }], plain('#3a3840', true), 0.002); // klep
  for (const side of [1, -1]) s.skin([{ c: [0.021, side * 0.0435, hz + 0.0095], r: [0.0035, 0.0105, 0.0135], ax: [[0.86, side * 0.5, 0], [-side * 0.5, 0.86, 0], [0, 0, 1]] }], { k: 'lamellar', c: rgb('#a83028'), c2: rgb('#d9b04a') }, 0.002); // fukigaeshi
  s.skin([{ c: [0.03, 0, hz - 0.024], r: [0.0135, 0.0165, 0.0125] }], plain('#33303a', true), 0.002); // half masker
  if (!capped) {
    for (const y of [1, -1]) { const H = [[0.0415, 0.004, 0.022], [0.046, 0.017, 0.034], [0.0465, 0.0275, 0.054], [0.0435, 0.0295, 0.079]]; s.skin([0, 1, 2].map((i) => ({ a: [H[i][0], y * H[i][1], hz + H[i][2]], b: [H[i + 1][0], y * H[i + 1][1], hz + H[i + 1][2]], ra: 0.0044 - i * 0.0009, rb: 0.0035 - i * 0.0011, k: 0.002 })), GOLD, 0.002); }
    s.ell(0.0445, 0, hz + 0.022, 0.0036, 0.0075, 0.0075, GOLD);
  }
}
// halsbescherming onder een helm: maliën of leer dat van achter de oren op de schouders valt (voor het gezicht open)
function aventail(s, hz, m, len = 0.05, open = 0.012) {
  s.skin([{ pl: 1, c: [-0.004, 0], z0: hz - 0.004 - len, z1: hz + 0.004, r0: 0.0535, r1: 0.0405, sc: [0.96, 1.08], amp: 0.03, n: 9, ph: 0.6 }], m, 0.003, { clip: [[1, 0, -0.35, open - 0.35 * hz]] });
}
const rivets = (s, hz, r, z, n, m, sy = 0.95) => { for (let k = 0; k < n; k++) { const a = (k / n) * TAU + 0.2; s.ell(Math.cos(a) * r, Math.sin(a) * r * sy, z, 0.0021, 0.0021, 0.0021, m); } };
function corinth(s, hz, col, crestCol) { // Grieks: bronzen helm tot over de wangen, ooggaten, neusstuk en een kam
  const br = metal(shade(col, 0.08)); const bd = metal(shade(col, -0.25));
  s.skin([{ c: [-0.002, 0, hz + 0.0125], r: [0.0415, 0.0385, 0.0395] }, { c: [-0.022, 0, hz - 0.026], r: [0.0235, 0.036, 0.021] }, { a: [-0.034, 0, hz - 0.034], b: [-0.047, 0, hz - 0.044], ra: 0.02, rb: 0.012, sc: [1, 1.5, 0.6] },
    ...[1, -1].flatMap((y) => [{ a: [0.012, y * 0.0285, hz - 0.004], b: [0.0265, y * 0.0165, hz - 0.044], ra: 0.013, rb: 0.0085, k: 0.008 }, { c: [0.029, y * 0.021, hz + 0.0145], r: [0.013, 0.0145, 0.0075], k: 0.006 }]), // wangstukken
    { a: [0.0385, 0, hz + 0.0135], b: [0.0445, 0, hz - 0.017], ra: 0.0062, rb: 0.0044, k: 0.004 }], br, 0.009, { clip: [[0, 0, -1, -(hz - 0.05)]] }); // neusstuk
  for (const side of [1, -1]) { s.ell(0.0365, side * 0.0135, hz + 0.0025, 0.0062, 0.0075, 0.0042, plain(DARK)); s.cap([0.0405, side * 0.006, hz + 0.0095], [0.034, side * 0.0265, hz + 0.0085], 0.0022, bd); }
  s.cap([0.0405, 0.0015, hz - 0.018], [0.036, 0.0015, hz - 0.044], 0.0034, plain(DARK)); // spleet tussen de wangstukken
  s.frustum(0, 0, 0.0424, 0.0412, hz + 0.018, hz + 0.0225, bd, [1, 0.94, 1], true);
  if (crestCol) { s.cap([0.032, 0, hz + 0.047], [-0.036, 0, hz + 0.045], 0.0052, bd); crest(s, hz + 0.006, crestCol); }
}
function nasalHelm(s, L, hz, capped) { // spitse helm met spangen, klinknagels, neusstuk, wangstukken en een pluim in de teamkleur
  const hc = L.helmet; const hm = metal(hc); const hd = L.plate ? GOLD : metal(shade(hc, -0.28));
  aventail(s, hz, L.armor ? mail() : leather('#5a3d24'), L.armor ? 0.054 : 0.04);
  s.skin([{ c: [0, 0, hz + 0.014], r: [0.0408, 0.0385, 0.0325] }, { a: [0, 0, hz + 0.034], b: [-0.001, 0, hz + 0.066], ra: 0.026, rb: 0.006, k: 0.016 }], hm, 0.012, { clip: [[0, 0, -1, -(hz + 0.004)]] });
  s.cap([-0.001, 0, hz + 0.068], [-0.001, 0, hz + 0.078], 0.0038, hd); s.ell(-0.001, 0, hz + 0.081, 0.0052, 0.0052, 0.0052, hd);
  s.frustum(0, 0, 0.0432, 0.0426, hz + 0.0015, hz + 0.0125, hd, [1, 0.945, 1], true); // band
  rivets(s, hz, 0.0432, hz + 0.007, 14, metal('#e2e6ea'));
  for (let k = 0; k < 4; k++) { // spangen volgen de bolling
    const a = (k / 4) * TAU + TAU / 8; const c = Math.cos(a); const q = Math.sin(a) * 0.945; const pt = [[0.0405, 0.014], [0.0372, 0.031], [0.0262, 0.0475], [0.0135, 0.0605], [0.004, 0.072]].map(([r, z]) => [c * r, q * r, hz + z]);
    for (let i = 0; i < 4; i++) s.cap(pt[i], pt[i + 1], 0.0031, hd);
  }
  s.skin([{ a: [0.0425, 0, hz + 0.0085], b: [0.0465, 0, hz - 0.0175], ra: 0.0036, rb: 0.0048 }], hd, 0.002); // neusstuk
  for (const side of [1, -1]) s.skin([{ c: [0.013, side * 0.0325, hz - 0.006], r: [0.0145, 0.0042, 0.0145] }, { c: [0.018, side * 0.0295, hz - 0.022], r: [0.0095, 0.0042, 0.0115] }], metal(shade(hc, -0.08)), 0.008); // wangstukken
  if (capped) return;
  if (L.team && (L.armor || (L.kit || '').includes('P'))) plume(s, [-0.002, 0, hz + 0.082], L.team);
  if ((L.kit || '').includes('P')) s.skin([{ a: [0.001, 0, hz + 0.084], b: [0.012, 0, hz + 0.118], ra: 0.0036, rb: 0.0075, sc: [1, 0.45, 1] }], GOLD, 0.003); // krijgsdrill: gouden veer
}
// pluim van paardenhaar of veren: komt uit een punt en valt in een boog naar achter
function plume(s, p, col, k = 1, run = 0) {
  const m = { k: 'hair', c: rgb(col), d: [0.75, 0, 0.66] }; const P = [];
  for (const [y, q] of [[0, 1], [0.006, 0.9], [-0.006, 0.94]]) { const a = p; const b = [p[0] - 0.012 * k, p[1] + y, p[2] + 0.028 * k * q]; const c = [p[0] - 0.036 * k * q, p[1] + y * 1.8, p[2] + 0.031 * k * q]; const e = [p[0] - 0.062 * k * q, p[1] + y * 2, p[2] + 0.004 * k]; P.push({ a, b, ra: 0.0045 * k, rb: 0.0095 * k }, { a: b, b: c, ra: 0.0095 * k, rb: 0.0105 * k }, { a: c, b: e, ra: 0.0105 * k, rb: 0.003 * k }); }
  s.skin(P, m, 0.006);
}
function coneHelm(s, L, hz, hair) { // Babylon: hoge spitse helm met een gouden band en oorkleppen, krullen in de nek
  const hm = metal(L.helmet); const hd = metal('#c9a23a');
  hairCap(s, hz, hair, false, 0.012);
  s.skin([{ c: [0, 0, hz + 0.012], r: [0.0405, 0.0382, 0.03] }, { a: [0, 0, hz + 0.03], b: [-0.005, 0, hz + 0.1], ra: 0.0305, rb: 0.0036, k: 0.02 }], hm, 0.016, { clip: [[0, 0, -1, -(hz + 0.004)]] });
  for (const z of [0.002, 0.034]) s.frustum(0, 0, z > 0.01 ? 0.0372 : 0.0434, z > 0.01 ? 0.0345 : 0.0428, hz + z, hz + z + (z > 0.01 ? 0.006 : 0.011), hd, [1, 0.945, 1], true);
  rivets(s, hz, 0.0434, hz + 0.0075, 12, metal('#f0d890'));
  s.ell(0.0425, 0, hz + 0.018, 0.004, 0.0085, 0.0085, GOLD); // rozet
  for (const side of [1, -1]) s.skin([{ c: [0.006, side * 0.0345, hz - 0.008], r: [0.0135, 0.0042, 0.0165] }, { c: [0.012, side * 0.0315, hz - 0.024], r: [0.0085, 0.004, 0.011] }], hm, 0.006);
  if (L.armor && L.team) plume(s, [-0.005, 0, hz + 0.1], L.team, 0.7);
}
function persianHelm(s, L, hz) { // Perzië: helm met een spits, een gewikkelde doek in de teamkleur en maliën in de nek
  const tc = L.team || '#7a2b5a';
  aventail(s, hz, mail(), 0.055);
  s.skin([{ c: [0, 0, hz + 0.013], r: [0.0405, 0.0382, 0.037] }, { a: [0, 0, hz + 0.042], b: [0, 0, hz + 0.076], ra: 0.013, rb: 0.0024, k: 0.012 }], metal(L.helmet), 0.01, { clip: [[0, 0, -1, -(hz + 0.006)]] });
  wrap(s, hz + 0.0085, 0.0405, 0.0085, tc, shade(tc, 0.28), 3);
}
// gewikkelde doek: windingen die schuin over elkaar liggen
function wrap(s, z, R, r, c1, c2, n = 3, tilt = 0.12) {
  const P = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 10; k++) { // elke winding = een kring van korte rollen, om en om gekanteld
    const t = (i % 2 ? 1 : -1) * tilt; const a0 = (k / 10) * TAU; const a1 = ((k + 1) / 10) * TAU; const q = (a) => [Math.cos(a) * (R - i * 0.0022), Math.sin(a) * (R - i * 0.0022) * 0.95, z + i * r * 1.15 + Math.cos(a) * R * t];
    P.push({ a: q(a0), b: q(a1), ra: r, rb: r, k: 0.0035, col: rgb(i % 2 ? c2 : c1) });
  }
  s.skin(P, cloth(c1, { fold: 0.5 }), 0.004, { kc: 0.0018, shadow: false });
  s.frustum(0, 0, R + r * 0.6, R - n * 0.002, z - r * 0.7, z + n * r, cloth(c1), [1, 0.95, 1], true).px = true;
}
function douli(s, hz, hc, hair) { // Chinees: brede, vlakke kegelhoed van bamboe met een knop en een kinkoord
  hairCap(s, hz, hair);
  s.cone(0, 0, 0.094, hz + 0.02, hz + 0.064, { k: 'hay', c: rgb(hc) });
  s.cyl(0, 0, 0.0945, hz + 0.016, hz + 0.021, { k: 'hay', c: rgb(shade(hc, -0.28)) });
  s.ell(0, 0, hz + 0.064, 0.007, 0.007, 0.008, plain(shade(hc, -0.45)));
  for (const side of [1, -1]) s.cap([0.004, side * 0.036, hz + 0.016], [0.026, side * 0.016, hz - 0.036], 0.0022, plain('#3a2a20'));
}
function cnHelm(s, hz, col, capped, pl) { // Chinees: ronde helm met een rand, nekscherm van lamellen, een spits en een rode kwast
  const hm = col === '#3a3436' ? plain(col, true) : metal(col); // gelakt leer (schutters) of ijzer
  s.skin([{ pl: 1, c: [-0.006, 0], z0: hz - 0.048, z1: hz + 0.006, r0: 0.058, r1: 0.042, sc: [0.92, 1.06] }], { k: 'lamellar', c: rgb('#4a464e'), c2: rgb('#a83a30') }, 0.002, { clip: [[1, 0, -0.35, 0.01 - 0.35 * hz]] }); // nek en oren
  s.skin([{ c: [0, 0, hz + 0.014], r: [0.0412, 0.0388, 0.0345] }, { a: [0, 0, hz + 0.044], b: [0, 0, hz + 0.056], ra: 0.013, rb: 0.007, k: 0.01 }], hm, 0.008, { clip: [[0, 0, -1, -(hz + 0.002)]] });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.52; s.cap([Math.cos(a) * 0.04, Math.sin(a) * 0.0378, hz + 0.016], [Math.cos(a) * 0.022, Math.sin(a) * 0.021, hz + 0.0435], 0.0021, GOLD); }
  s.frustum(0, 0, 0.0452, 0.0432, hz - 0.001, hz + 0.0095, GOLD, [1, 0.95, 1], true); // rand
  s.skin([{ a: [0.041, 0, hz + 0.009], b: [0.05, 0, hz + 0.005], ra: 0.006, rb: 0.0035, sc: [1, 3.4, 0.6] }], hm, 0.003); // klep
  s.cone(0, 0, 0.0062, hz + 0.054, hz + 0.076, GOLD);
  if (capped) return;
  s.skin([0, 1, 2, 3, 4, 5].map((k) => { const a = (k / 6) * TAU; return { a: [0, 0, hz + 0.0655], b: [Math.cos(a) * 0.0165, Math.sin(a) * 0.0165, hz + 0.0525], ra: 0.0052, rb: 0.0036 }; }), hairM('#b03428'), 0.004); // kwast
  if (pl) plume(s, [0, 0, hz + 0.072], pl, 0.85);
}
function turban(s, hz, col, hair, top = null) { // Turks: gewikkelde tulband, soms met een rood kapje
  hairCap(s, hz, hair);
  s.ell(-0.004, 0, hz + 0.036, 0.0365, 0.035, 0.029, cloth(top || shade(col, -0.05)), hz + 0.01);
  wrap(s, hz + 0.0145, 0.0385, 0.0098, col, shade(col, -0.13), 3, 0.14);
}
function chichak(s, L, hz, capped) { // Turks: spitse, gegroefde helm met een tulband rond de voet, neusstuk, oorkleppen en maliën
  const hm = metal(L.helmet || '#9aa3ad'); const hd = metal(shade(L.helmet || '#9aa3ad', -0.26));
  aventail(s, hz, mail(), 0.054);
  s.skin([{ c: [0, 0, hz + 0.017], r: [0.0405, 0.0382, 0.036] }, { a: [0, 0, hz + 0.044], b: [0, 0, hz + 0.082], ra: 0.0165, rb: 0.0028, k: 0.014 }], hm, 0.012, { clip: [[0, 0, -1, -(hz + 0.004)]] });
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; s.cap([Math.cos(a) * 0.0372, Math.sin(a) * 0.0352, hz + 0.033], [Math.cos(a) * 0.016, Math.sin(a) * 0.0152, hz + 0.0525], 0.0021, hd); } // groeven
  wrap(s, hz + 0.0085, 0.0405, 0.0075, '#ece5d6', '#cfc6b2', 2);
  s.cap([0.0455, 0, hz + 0.02], [0.0475, 0, hz - 0.02], 0.0029, hd); s.ell(0.0478, 0, hz - 0.021, 0.0036, 0.0052, 0.0052, hd); // neusstuk
  for (const side of [1, -1]) s.skin([{ c: [0.008, side * 0.0345, hz - 0.012], r: [0.0135, 0.004, 0.015] }, { c: [0.013, side * 0.032, hz - 0.027], r: [0.0082, 0.004, 0.01] }], hd, 0.006); // oorkleppen
  if (!capped && L.team && (L.armor || (L.kit || '').includes('P'))) plume(s, [0, 0, hz + 0.08], L.team, 0.8);
}
function spangen(s, L, hz, capped) { // Vikingen: ronde ijzeren helm met banden, een brilvormig gezichtsscherm en maliën (geen hoorns)
  const hc = L.helmet || '#8e959f'; const hm = metal(hc); const hd = metal(L.look || L.plate ? '#b8923e' : shade(hc, -0.32));
  aventail(s, hz, L.armor || L.look ? mail() : leather('#5a3d24'), 0.056, 0.02);
  s.skin([{ c: [0, 0, hz + 0.012], r: [0.0412, 0.0388, 0.0385] }], hm, 0.004, { clip: [[0, 0, -1, -(hz + 0.003)]] });
  s.frustum(0, 0, 0.0434, 0.0428, hz + 0.0005, hz + 0.0115, hd, [1, 0.945, 1], true); // band rond de rand
  rivets(s, hz, 0.0434, hz + 0.006, 14, metal('#dfe3e8'));
  for (const [ax, R] of [[0, 0.0415], [1, 0.0392]]) for (let i = 0; i < 6; i++) { const q = (t) => { const c = Math.cos(t) * R; return ax ? [0, c, hz + 0.012 + Math.sin(t) * 0.0388] : [c, 0, hz + 0.012 + Math.sin(t) * 0.0388]; }; s.cap(q((i / 6) * Math.PI), q(((i + 1) / 6) * Math.PI), 0.0032, hd); }
  s.ell(0, 0, hz + 0.0525, 0.0052, 0.0052, 0.0052, hd); // knop
  for (const side of [1, -1]) { // bril: rand rond elk oog, en het neusstuk ertussen
    const E = [[0.0452, 0.004, 0.0065], [0.0432, 0.0165, 0.0075], [0.0372, 0.027, 0.003], [0.0365, 0.0265, -0.008], [0.0405, 0.0175, -0.0125], [0.0445, 0.0055, -0.0085]];
    for (let i = 0; i < 5; i++) s.cap([E[i][0], side * E[i][1], hz + E[i][2]], [E[i + 1][0], side * E[i + 1][1], hz + E[i + 1][2]], 0.0028, hd);
  }
  s.cap([0.0455, 0, hz + 0.006], [0.0478, 0, hz - 0.017], 0.0036, hd);
}
function woolCap(s, hz, col, hair) { // Vikingen: wollen muts met een slappe punt en een opgerolde rand (van bont)
  hairCap(s, hz, hair, false, 0.008);
  s.skin([{ c: [-0.004, 0, hz + 0.0175], r: [0.0405, 0.0382, 0.036] }, { a: [-0.008, 0, hz + 0.043], b: [-0.034, 0.004, hz + 0.057], ra: 0.021, rb: 0.0105, k: 0.012 }, { a: [-0.034, 0.004, hz + 0.057], b: [-0.05, 0.007, hz + 0.04], ra: 0.0105, rb: 0.007, k: 0.008 }], cloth(col), 0.01, { clip: [[0, 0, -1, -(hz + 0.004)]] });
  const P = []; for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; P.push({ c: [Math.cos(a) * 0.0398, Math.sin(a) * 0.0378, hz + 0.0075], r: [0.0092, 0.0092, 0.0078] }); }
  s.skin(P, { k: 'hair', c: rgb('#8a7458'), d: [0, 0, 1], f: 1.3 }, 0.006, { shadow: false });
}
function santaHat(s, hz) { // rode muts met een slappe punt, een rand van wit bont en een pluim
  s.skin([{ c: [-0.004, 0, hz + 0.0185], r: [0.0415, 0.0395, 0.037] }, { a: [-0.006, 0, hz + 0.045], b: [-0.03, 0.006, hz + 0.074], ra: 0.026, rb: 0.015, k: 0.012 }, { a: [-0.03, 0.006, hz + 0.074], b: [-0.058, 0.014, hz + 0.052], ra: 0.015, rb: 0.007, k: 0.008 }],
    cloth('#b81f2a'), 0.01, { clip: [[0, 0, -1, -(hz + 0.006)]] });
  const P = []; for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; P.push({ c: [Math.cos(a) * 0.0405, Math.sin(a) * 0.0385, hz + 0.0095], r: [0.011, 0.011, 0.0095] }); }
  s.skin(P, { k: 'fur', c: rgb('#f6f3ec') }, 0.006, { shadow: false }); s.ell(-0.064, 0.016, hz + 0.044, 0.0135, 0.0135, 0.0135, { k: 'fur', c: rgb('#f6f3ec') });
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
  const P = [];
  if (full) {
    P.push({ c: [0.0175, 0, hz - 0.0275], r: [0.0175, 0.0235, 0.0165] });
    for (let i = -2; i <= 2; i++) P.push({ a: [0.023 - Math.abs(i) * 0.004, i * 0.0085, hz - 0.03], b: [0.03 - Math.abs(i) * 0.004, i * 0.0058, hz - 0.062 + Math.abs(i) * 0.007], ra: 0.0105, rb: 0.0036, k: 0.005 });
    for (const y of [1, -1]) P.push({ a: [0.004, y * 0.0265, hz - 0.004], b: [0.0165, y * 0.0215, hz - 0.024], ra: 0.0055, rb: 0.009, k: 0.006 });
  }
  for (const side of [1, -1]) P.push({ a: [0.0385, side * 0.001, hz - 0.0135], b: [0.0335, side * 0.0165, hz - 0.0215], ra: 0.0038, rb: 0.0018, k: 0.002 });
  s.skin(P, hairM(hair), 0.007);
}
// lange, vierkante baard met rijen krullen (Babylon)
function curlBeard(s, hz, hair, len = 0.042) {
  const P = [{ c: [0.017, 0, hz - 0.026], r: [0.0175, 0.0235, 0.015] }, { a: [0.024, 0, hz - 0.028], b: [0.029, 0, hz - 0.024 - len], ra: 0.0175, rb: 0.0135, sc: [0.72, 1.1, 1], k: 0.008 }];
  for (const y of [1, -1]) P.push({ a: [0.003, y * 0.0265, hz - 0.002], b: [0.0165, y * 0.0215, hz - 0.024], ra: 0.0052, rb: 0.009, k: 0.006 }, { a: [0.0385, y * 0.001, hz - 0.0135], b: [0.0335, y * 0.015, hz - 0.02], ra: 0.0036, rb: 0.0022, k: 0.002 });
  for (let r = 0; r < 4; r++) for (const y of [-1.5, -0.5, 0.5, 1.5]) P.push({ c: [0.0375 + r * 0.0008 - Math.abs(y) * 0.003, y * 0.0075, hz - 0.034 - r * (len - 0.004) / 4], r: [0.0044, 0.0042, 0.0044], k: 0.002 }); // krullen
  s.skin(P, hairM(hair), 0.007);
}
// korte baard langs de kaak
function shortBeard(s, hz, hair) {
  s.skin([{ c: [0.0185, 0, hz - 0.0255], r: [0.0162, 0.0212, 0.0135] }, ...[1, -1].map((y) => ({ a: [0.003, y * 0.0262, hz - 0.002], b: [0.0165, y * 0.0205, hz - 0.024], ra: 0.0045, rb: 0.0075, k: 0.005 })),
    ...[1, -1].map((y) => ({ a: [0.0385, y * 0.001, hz - 0.0135], b: [0.034, y * 0.0125, hz - 0.0185], ra: 0.0032, rb: 0.002, k: 0.003 }))], hairM(hair), 0.007);
}

// capped = schilddak: een schild ligt vlak op de helm, dus geen kam of pluim
function head(s, L, hz, skin, capped = false) {
  const C = civOf(L);
  const vill = isVill(L);
  const hair = C.hair || (C.hairs || HAIR)[(L.skin || 0) % (C.hairs || HAIR).length];
  // hoofd: schedel, gezicht, kin, kaak, jukbeenderen, wenkbrauwboog, neus en oren lopen in elkaar over
  const sk0 = rgb(skin); const tone = (r, g, b) => [Math.min(1, sk0[0] * r), sk0[1] * g, sk0[2] * b]; const rose = tone(0.98, 0.925, 0.9); const lip = tone(0.84, 0.68, 0.64); const eyeSh = tone(0.86, 0.8, 0.76);
  const HP = [{ c: [-0.001, 0, hz + 0.008], r: [0.0335, 0.0285, 0.0322] }, { c: [0.0125, 0, hz - 0.0105], r: [0.0208, 0.0205, 0.0245], k: 0.014 }, { c: [0.0232, 0, hz - 0.0295], r: [0.0088, 0.0098, 0.0072], k: 0.012 },
    { a: [0.0292, 0.0125, hz + 0.0098], b: [0.0292, -0.0125, hz + 0.0098], ra: 0.0044, rb: 0.0044, k: 0.009 }, // voorhoofd boven de ogen
    { a: [0.0325, 0, hz + 0.0065], b: [0.0388, 0, hz - 0.0072], ra: 0.003, rb: 0.004, k: 0.007 }, // neusrug
    { a: [0.0318, 0.0052, hz - 0.0193], b: [0.0318, -0.0052, hz - 0.0193], ra: 0.0024, rb: 0.0024, k: 0.003, col: lip }]; // mond
  for (const y of [1, -1]) HP.push({ a: [-0.004, y * 0.02, hz - 0.011], b: [0.0172, y * 0.0122, hz - 0.0285], ra: 0.0088, rb: 0.0068, k: 0.012 }, { c: [0.0245, y * 0.0148, hz - 0.0078], r: [0.0086, 0.0078, 0.0072], k: 0.01, col: rose }, // kaak en wang
    { c: [0.0285, y * 0.0122, hz + 0.0022], r: [0.0036, 0.0052, 0.0036], k: 0.003, col: eyeSh }, // schaduw in de oogkas
    { c: [0.0355, y * 0.0036, hz - 0.0082], r: [0.0036, 0.0028, 0.0026], k: 0.005, col: rose }, { c: [-0.002, y * 0.0296, hz - 0.001], r: [0.0074, 0.0036, 0.0102], k: 0.003, col: rose }); // neusvleugel, oor
  s.skin(HP, flesh(skin), 0.009, { kc: 0.0055 });
  face(s, L, hz, skin, hair);
  // baard bij een deel van de mannen (niet bij de elite met een eigen uitzicht); Babylon: een lange, gekrulde baard
  if (!L.look && !L.barb && !C.shave && (C.fullBeard || C.mous)) beard(s, hz, hair, C.fullBeard || (L.skin || 0) % 2 === 1);
  else if (!L.look && !L.barb && !C.shave && (C.beard || (L.skin || 0) % 2 === 1)) {
    if (C.beard) curlBeard(s, hz, hair);
    else shortBeard(s, hz, hair);
  }
  if (L.look === 'santa' || (L.barb && L.xm)) { // de Kerstman, en de kerstbarbaren met een gestolen muts (xm 2 = Grimbaard: een ijsblauwe baard)
    const hr = L.look ? '#f6f3ec' : L.xm === 2 ? '#7fa9c4' : ['#5a3a20', '#8a5a34', '#2e2018'][(L.skin || 0) % 3];
    hairCap(s, hz, hr, false, L.look ? 0.008 : 0.026); beard(s, hz, hr, true);
    if (L.look || L.xm === 2) s.skin([{ a: [0.022, 0, hz - 0.03], b: [0.034, 0, hz - 0.085], ra: 0.024, rb: 0.012, k: 0.01 }], hairM(hr), 0.008);
    santaHat(s, hz); return;
  }
  if (L.barb) {
    const hr = ['#5a3a20', '#7a4a24', '#2e2018'][(L.skin || 0) % 3];
    hairCap(s, hz, hr, false, 0.026); beard(s, hz, hr, true);
    s.skin([{ c: [-0.001, 0, hz + 0.0135], r: [0.0412, 0.0388, 0.0365] }], metal('#6d7177'), 0.004, { clip: [[0, 0, -1, -(hz + 0.008)]] });
    s.frustum(0, 0, 0.0434, 0.0426, hz + 0.004, hz + 0.014, metal('#7a5a30'), [1, 0.945, 1], true); rivets(s, hz, 0.0434, hz + 0.009, 10, metal('#c9b080'));
    s.cap([0.0405, 0, hz + 0.018], [0, 0, hz + 0.0508], 0.003, metal('#7a5a30')); s.cap([0, 0, hz + 0.0508], [-0.0405, 0, hz + 0.018], 0.003, metal('#7a5a30'));
    for (const y of [1, -1]) { // hoorns
      const H = [[0, 0.0345, 0.022], [0.002, 0.056, 0.027], [0.005, 0.0705, 0.045], [0.0085, 0.0725, 0.069]];
      s.skin([0, 1, 2].map((i) => ({ a: [H[i][0], y * H[i][1], hz + H[i][2]], b: [H[i + 1][0], y * H[i + 1][1], hz + H[i + 1][2]], ra: 0.0088 - i * 0.0022, rb: [0.0074, 0.0052, 0.0014][i], col: rgb(['#d9cbaa', '#c9b48a', '#5a4a36'][i]), k: 0.003 })), plain('#d9cbaa'), 0.003, { kc: 0.008 });
      s.ell(0, y * 0.0385, hz + 0.0225, 0.0095, 0.005, 0.0095, metal('#7a5a30'));
    }
    return;
  }
  if (L.look === 'medjay') {
    hairCap(s, hz, '#15100c', true, 0.004);
    const P = []; for (let r = 0; r < 4; r++) for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU + r * 0.3; const q = [0.0335, 0.0295, 0.0205, 0.008][r]; P.push({ c: [-0.003 + Math.cos(a) * q, Math.sin(a) * q * 0.95, hz + [0.022, 0.0335, 0.0425, 0.047][r]], r: [0.0066, 0.0066, 0.0058] }); }
    s.skin(P.filter((q) => q.c[0] < 0.027), hairM('#15100c'), 0.003);
    s.frustum(0, 0, 0.0402, 0.0395, hz + 0.0155, hz + 0.0245, cloth(L.team || '#b8322a'), [1, 0.95, 1], true); s.ell(0.0395, 0, hz + 0.02, 0.003, 0.006, 0.006, GOLD);
    for (const [y, h, lean, w, c] of [[0.02, 0.15, 0.05, 1, '#f6f1e6'], [0.027, 0.1, 0.075, 0.8, '#c0392b']]) { // struisvogelveren, schuin naar achter
      const q = (u) => [-0.024 - lean * u * u, y + 0.03 * u, hz + 0.018 + (h - 0.018) * u]; const r = (u) => (0.004 + 0.0115 * Math.sin(Math.min(1, u * 1.08) * Math.PI * 0.82)) * w;
      s.skin([0, 1, 2, 3, 4].map((i) => ({ a: q(0.16 + i * 0.168), b: q(0.16 + (i + 1) * 0.168), ra: r(0.16 + i * 0.168), rb: r(0.16 + (i + 1) * 0.168), sc: [1, 0.4, 1], k: 0.005 })), hairM(c), 0.005);
      for (let i = 0; i < 5; i++) s.cap(q(i * 0.2), q((i + 1) * 0.2 - 0.02), 0.0015, plain('#7a6a4a')); }
    return;
  }
  if (L.look === 'kryptes') { shortBeard(s, hz, '#2a1c12'); hood(s, hz, '#3a3540', true);
    s.skin([{ a: [0.0265, 0.021, hz + 0.024], b: [0.0265, -0.021, hz + 0.024], ra: 0.004, rb: 0.004 }], hairM('#2a1c12', [0, 1, 0]), 0.002); return; }
  if (L.look === 'shinobi') {
    const m = cloth('#1d2a3c'); const H = [{ c: [-0.003, 0, hz + 0.0105], r: [0.0402, 0.0378, 0.04] }, { c: [0.006, 0, hz - 0.022], r: [0.0325, 0.0315, 0.026] }, { c: [-0.02, 0, hz - 0.024], r: [0.0225, 0.0335, 0.027] }, { c: [0.032, 0, hz - 0.011], r: [0.0105, 0.0125, 0.012], k: 0.008 }];
    s.skin(H, m, 0.011, { clip: [[0, 0, -1, -(hz + 0.0125)]] }); s.skin(H, m, 0.011, { clip: [[0, 0, 1, hz - 0.0045]] }); s.skin(H, m, 0.011, { clip: [[1, 0, 0, 0.004], [0, 0, 1, hz + 0.0135], [0, 0, -1, -(hz - 0.0055)]] });
    s.frustum(0, 0, 0.0418, 0.0408, hz + 0.0145, hz + 0.0265, cloth(L.team || '#b8322a'), [1, 0.945, 1], true);
    s.skin([{ c: [0.0405, 0, hz + 0.0205], r: [0.0042, 0.0165, 0.0078] }], metal('#aab1bb'), 0.002); // voorhoofdplaatje
    for (const [y, dy] of [[0.006, 0.014], [-0.006, -0.01]]) s.skin([{ a: [-0.041, y, hz + 0.02], b: [-0.064, y + dy, hz + 0.004], ra: 0.0062, rb: 0.0075, sc: [1, 0.5, 1] }, { a: [-0.064, y + dy, hz + 0.004], b: [-0.074, y + dy * 1.7, hz - 0.026], ra: 0.0075, rb: 0.0058, sc: [1, 0.5, 1], k: 0.005 }], cloth(L.team || '#b8322a'), 0.004);
    return;
  }
  if (L.look === 'bairu') { curlBeard(s, hz, '#1f1a16', 0.036); fillet(s, hz, '#1f1a16', L.team || '#b8322a'); return; }
  if (L.look === 'kingseye') {
    const c = '#e3c98a'; bashlyk(s, hz, c);
    s.skin([{ c: [0.016, 0, hz - 0.024], r: [0.0245, 0.0285, 0.0215] }, { c: [0.033, 0, hz - 0.013], r: [0.0088, 0.012, 0.01], k: 0.008 }], cloth('#3d2754'), 0.01, { clip: [[0, 0, 1, hz - 0.0065]] }); // doek over mond en neus
    s.ell(0.0405, 0, hz + 0.0245, 0.0035, 0.0105, 0.0068, GOLD); s.ell(0.0432, 0, hz + 0.0245, 0.0022, 0.0052, 0.0042, plain('#1f8f8f', true)); return;
  }
  if (L.look === 'jinyiwei') { // zwarte gazen hoed met twee vleugels
    const bk = { k: 'plain', c: rgb('#17151a'), shiny: true }; hairCap(s, hz, '#1f1a16'); s.skin([{ a: [0.0385, 0.001, hz - 0.0135], b: [0.034, 0.0135, hz - 0.024], ra: 0.0026, rb: 0.0012 }, { a: [0.0385, -0.001, hz - 0.0135], b: [0.034, -0.0135, hz - 0.024], ra: 0.0026, rb: 0.0012 }], hairM('#1f1a16'), 0.002);
    s.skin([{ c: [0, 0, hz + 0.02], r: [0.0412, 0.0388, 0.028] }, { c: [-0.014, 0, hz + 0.042], r: [0.027, 0.032, 0.029], k: 0.008 }], bk, 0.008, { clip: [[0, 0, -1, -(hz + 0.0105)]] });
    s.frustum(0, 0, 0.0428, 0.0418, hz + 0.009, hz + 0.0155, GOLD, [1, 0.945, 1], true); s.ell(0.0415, 0, hz + 0.0265, 0.0035, 0.007, 0.007, plain('#2f9e5b', true));
    for (const y of [1, -1]) { s.cap([-0.03, y * 0.018, hz + 0.02], [-0.033, y * 0.05, hz + 0.022], 0.002, bk); s.skin([{ c: [-0.034, y * 0.072, hz + 0.0225], r: [0.0032, 0.0285, 0.0115] }], bk, 0.002); }
    return;
  }
  if (L.look === 'bostanci') { // hoge rode vilten muts die naar achter valt
    beard(s, hz, '#1f1a16', false); hairCap(s, hz, '#1f1a16'); const rd = cloth('#b3221c');
    s.skin([{ a: [0, 0, hz + 0.02], b: [-0.004, 0, hz + 0.075], ra: 0.041, rb: 0.036 }, { a: [-0.004, 0, hz + 0.075], b: [-0.026, 0.004, hz + 0.112], ra: 0.036, rb: 0.027, k: 0.014 }, { a: [-0.026, 0.004, hz + 0.112], b: [-0.066, 0.01, hz + 0.088], ra: 0.026, rb: 0.017, k: 0.012 }, { a: [-0.066, 0.01, hz + 0.088], b: [-0.074, 0.013, hz + 0.046], ra: 0.017, rb: 0.0095, k: 0.008 }], rd, 0.012, { clip: [[0, 0, -1, -(hz + 0.0085)]] });
    s.frustum(0, 0, 0.0432, 0.0424, hz + 0.0045, hz + 0.0165, cloth('#efe9dc'), [1, 0.945, 1], true); s.ell(0.0425, 0, hz + 0.0305, 0.004, 0.0085, 0.0085, GOLD); return;
  }
  if (L.look === 'gestr') { // wolvenvel met de kop boven het voorhoofd
    beard(s, hz, '#b98a50', true); const fu = { k: 'bristle', c: rgb('#6a6e72'), c2: rgb('#b9bdbf'), vert: true }; const fd = { k: 'bristle', c: rgb('#4a4e54'), c2: rgb('#8a8e92'), vert: true };
    s.skin([{ c: [-0.006, 0, hz + 0.0185], r: [0.0445, 0.0425, 0.0395] }, { c: [-0.022, 0, hz - 0.018], r: [0.028, 0.0405, 0.033] }, { c: [0.016, 0, hz + 0.045], r: [0.0275, 0.0265, 0.0185], k: 0.01 }, { a: [0.032, 0, hz + 0.042], b: [0.061, 0, hz + 0.0335], ra: 0.0155, rb: 0.0088, k: 0.01 }], fu, 0.01, { clip: [[0.86, 0, -0.51, 0.86 * 0.021 - 0.51 * (hz - 0.004) + 0.006]] });
    s.skin([{ c: [0.016, 0, hz + 0.046], r: [0.0285, 0.0268, 0.0188] }, { a: [0.03, 0, hz + 0.043], b: [0.063, 0, hz + 0.0345], ra: 0.0158, rb: 0.0085, k: 0.01 }], fu, 0.008);
    s.ell(0.0705, 0, hz + 0.0365, 0.0052, 0.0062, 0.0052, plain('#15110f', true));
    for (const y of [1, -1]) { s.skin([{ a: [-0.002, y * 0.0235, hz + 0.053], b: [-0.008, y * 0.0285, hz + 0.0855], ra: 0.0105, rb: 0.0018, sc: [0.55, 1, 1] }], fd, 0.003); s.ell(0.0385, y * 0.0125, hz + 0.0515, 0.0034, 0.0034, 0.003, plain('#e0b030', true)); }
    return;
  }
  if (L.look === 'hoplite') { corinth(s, hz, '#c8963e', capped ? null : L.team || '#b03a2e'); return; }
  if (L.look === 'samurai' || L.look === 'yabusame') { kabuto(s, hz, capped); return; }
  if (L.look === 'noble') { // edelman: gouden kroon
    hairCap(s, hz, hair, true, 0.014); shortBeard(s, hz, hair);
    s.frustum(0, 0, 0.0392, 0.0402, hz + 0.0195, hz + 0.0325, GOLD, [1, 0.95, 1]); s.frustum(0, 0, 0.0402, 0.0398, hz + 0.0185, hz + 0.0225, metal('#a97a28'), [1, 0.95, 1]);
    for (let k = 0; k < 8; k++) { const an = (k / 8) * TAU; const x = Math.cos(an) * 0.039; const y = Math.sin(an) * 0.037; s.cone(x, y, 0.0088, hz + 0.031, hz + (k % 2 ? 0.048 : 0.058), GOLD); s.ell(x, y, hz + (k % 2 ? 0.049 : 0.0595), 0.0032, 0.0032, 0.0032, plain(k % 2 ? '#2c6fbf' : '#c0392b', true)); }
    s.ell(0.0402, 0, hz + 0.0265, 0.0034, 0.0052, 0.0052, plain('#c0392b', true));
    return;
  }
  if (L.look === 'priest') { // priester: kap over het hoofd, witte baard
    const hc = L.body || '#ece4d0'; curlBeard(s, hz, '#d9d4c8', 0.036);
    hood(s, hz, shade(hc, -0.07));
    s.skin([{ a: [0.0265, 0.021, hz + 0.024], b: [0.0265, -0.021, hz + 0.024], ra: 0.0035, rb: 0.0035 }], hairM('#d9d4c8', [0, 1, 0]), 0.002);
    return;
  }
  if (L.look === 'lionguard') { // hoge muts met gouden banden, lange baard
    curlBeard(s, hz, '#1f1a16', 0.05); hairCap(s, hz, '#1f1a16', false, 0.016);
    s.frustum(0, 0, 0.0392, 0.0365, hz + 0.006, hz + 0.08, { k: 'lamellar', c: rgb('#2b559c'), c2: rgb('#c99a3a') }, [1, 0.95, 1], true);
    s.skin([{ a: [0, 0, hz + 0.0775], b: [0, 0, hz + 0.0785], ra: 0.0355, rb: 0.034, sc: [1, 0.95, 0.24] }], cloth('#244e8f'), 0.004);
    for (const z of [hz + 0.006, hz + 0.038, hz + 0.07]) s.frustum(0, 0, 0.0406 - (z - hz) * 0.03, 0.0402 - (z - hz) * 0.03, z, z + 0.009, GOLD, [1, 0.95, 1], true);
    s.ell(0.04, 0, hz + 0.0275, 0.004, 0.0095, 0.0095, GOLD); s.ell(0.043, 0, hz + 0.0275, 0.0025, 0.0045, 0.0045, plain('#2b559c', true));
    return;
  }
  if (L.look === 'immortal') { // tiara van vilt met een gewonden band, lang haar en een krullende baard
    hairCap(s, hz, '#1f1a16', false, 0.012); curlBeard(s, hz, '#1f1a16', 0.03);
    s.skin([{ a: [0, 0, hz + 0.02], b: [-0.003, 0, hz + 0.048], ra: 0.0385, rb: 0.0345, sc: [1, 0.95, 0.9] }], cloth('#e0d3b4'), 0.01, { clip: [[0, 0, -1, -(hz + 0.008)]] });
    wrap(s, hz + 0.0175, 0.0385, 0.0062, '#1f8f8f', '#d9b04a', 2, 0.05); return;
  }
  if (L.look === 'peltast') { // Frygische muts: de punt krult naar voren, flappen over de oren
    const m = cloth('#8a3a2a'); hairCap(s, hz, hair, false, 0.004);
    s.skin([{ c: [-0.003, 0, hz + 0.0165], r: [0.0402, 0.0378, 0.036] }, { a: [-0.002, 0, hz + 0.043], b: [0.018, 0, hz + 0.066], ra: 0.0195, rb: 0.0125 }, { a: [0.018, 0, hz + 0.066], b: [0.033, 0, hz + 0.053], ra: 0.0125, rb: 0.0068, k: 0.006 },
      ...[1, -1].map((y) => ({ a: [0.0, y * 0.0355, hz + 0.004], b: [0.01, y * 0.031, hz - 0.036], ra: 0.0085, rb: 0.0042, sc: [1.5, 0.7, 1] })), { a: [-0.034, 0, hz], b: [-0.038, 0, hz - 0.04], ra: 0.013, rb: 0.008, sc: [0.7, 1.7, 1] }], m, 0.01, { clip: [[0.8, 0, -0.6, 0.8 * 0.024 - 0.6 * hz]] });
    return;
  }
  if (L.look === 'camel') { // kamelenruiter: blauwe hoofddoek met een gouden band, de doek hangt in de nek
    const sc = cloth('#2f6fb5'); shortBeard(s, hz, '#1f1a16');
    s.skin([{ c: [-0.004, 0, hz + 0.015], r: [0.0412, 0.0392, 0.038] }, { c: [-0.025, 0, hz - 0.02], r: [0.022, 0.036, 0.036] }, { a: [-0.03, 0, hz - 0.035], b: [-0.045, 0.004, hz - 0.085], ra: 0.02, rb: 0.0105, sc: [0.6, 1.6, 1], k: 0.012 },
      ...[1, -1].map((y) => ({ a: [-0.002, y * 0.036, hz], b: [0.006, y * 0.036, hz - 0.05], ra: 0.0115, rb: 0.0075 }))], sc, 0.01, { clip: [[0.9, 0, -0.43, 0.9 * 0.0235 - 0.43 * hz]] });
    for (const z of [0.0205, 0.0275]) s.frustum(0, 0, 0.0412, 0.0402, hz + z, hz + z + 0.0045, z > 0.024 ? cloth('#1c1a22') : GOLD, [1, 0.945, 1], true);
    return;
  }
  if (L.look === 'nemes') { // wagenmenner: gestreepte hoofddoek (blauw en goud) met slippen op de borst
    khat(s, hz, '#2a5fa8');
    s.skin([{ a: [0.041, 0, hz + 0.013], b: [0.0485, 0, hz + 0.027], ra: 0.0035, rb: 0.0045 }, { a: [0.0485, 0, hz + 0.027], b: [0.0525, 0, hz + 0.0215], ra: 0.0042, rb: 0.0022 }], GOLD, 0.003); // uraeus
    return;
  }
  if (L.look === 'chukonu') { cnHelm(s, hz, '#3a3436', capped, null); return; }
  if (L.look === 'firelancer') { cnHelm(s, hz, '#aab1bb', capped, L.team || '#c0392b'); return; }
  if (L.look === 'janissary') { beard(s, hz, '#1f1a16', false); bork(s, hz); return; }
  if (L.look === 'berserker') { beard(s, hz, '#8a5a2a', true); bearHead(s, hz); return; }
  if (L.look === 'huskarl') { beard(s, hz, '#a8642e', true); spangen(s, { ...L, helmet: '#9aa3ad' }, hz, capped); return; }
  if (L.look === 'mahout') { shortBeard(s, hz, '#1f1a16'); turban(s, hz, '#e6dcc4', '#1f1a16', '#b8862e'); return; }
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
    else if (L.armor) { aventail(s, hz, mail(), 0.05); s.skin([{ c: [0, 0, hz + 0.0135], r: [0.0412, 0.0388, 0.037] }], metal(L.hat), 0.004, { clip: [[0, 0, -1, -(hz + 0.005)]] }); s.skin([{ pl: 1, c: [0.002, 0], z0: hz + 0.0005, z1: hz + 0.0105, r0: 0.0565, r1: 0.042, sc: [1.06, 0.95] }], metal(shade(L.hat, -0.12)), 0.002); s.cap([0.0405, 0, hz + 0.017], [0, 0, hz + 0.0512], 0.0028, metal(shade(L.hat, -0.25))); s.cap([0, 0, hz + 0.0512], [-0.0405, 0, hz + 0.017], 0.0028, metal(shade(L.hat, -0.25))); } // ijzeren hoed
    else hood(s, hz, L.hat, true);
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
  hairCap(s, hz, hair, true, C.kilt || C.fullBeard ? 0.014 : 0);
  if (C.foot === 'zori' || C.bun) s.cap([-0.016, 0, hz + 0.044], [0.012, 0, hz + 0.05], 0.0065, cloth(hair)); // Yamato, Chinezen: haarknot
}

// kledij, wapens en houding volgens de opties van de getekende figuur (zelfde namen)
// mode: idle (rustig ademen en van been wisselen), talk (praten met gebaren), walk, run, work, atk, die (vallen: f 0..7, blijft liggen)
const HIP = 0.225; // hoogte van de heupen als hij recht staat
export function person(s, L, mode, f, seated = null) {
  const ph = f / 8; // plaats in de cyclus
  const run = mode === 'run' && !seated; const walk = (mode === 'walk' || run) && !seated; const work = mode === 'work'; const atk = mode === 'atk';
  const die = mode === 'die' && !seated; const dt = die ? Math.min(1, (f + 1) / 7.5) : 0;
  const idle = !walk && !work && !atk && !die;
  const talk = mode === 'talk' && !seated;
  const G = run ? GAITS.run : GAITS.walk;
  const sw = walk ? Math.cos(TAU * (ph - 0.06)) : 0; // armen: + = rechterarm naar voren (samen met het linkerbeen)
  const br = idle ? Math.sin(ph * TAU) : 0; // ademen
  const skin = SKIN[L.skin || 0];
  const C = civOf(L); const vill = isVill(L);
  const body = (vill && C.vill ? C.vill[(L.skin || 0) % C.vill.length] : L.body) || '#8b6a43';
  const pants = L.leg || C.leg || shade(body, -0.42);
  const bare = !!C.bare; const shoe = C.foot || 'boot';
  const chest = (vill && C.chest && (L.skin || 0) % 2 === 0) || L.look === 'berserker' || L.look === 'medjay'; // blote borst (Egypte, berserker)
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
  if (talk) { twist += K([0, 0.05, 0.12, 0.14, 0.02, -0.06, -0.04, 0], f); lean += K([0, 0.01, 0.03, 0.045, 0.02, 0.03, 0.01, 0], f); }
  if (L.push) { lean = walk ? 0.42 : 0.2; twist *= 0.3; bob -= walk ? 0.016 : 0.006; step = walk ? 0.02 : 0; }
  const hipZ = base + (seated ? 0.04 : HIP + bob); const shZ = hipZ + 0.145 + br * 0.0012; const hz = shZ + 0.052;
  const i0 = s.prims.length; // vanaf hier: de vormen van deze figuur
  const sleeve = chest ? skin : shade(body, -0.05);
  const soldier = !!L.team && !L.barb && !!L.weapon && L.weapon !== 'tool'; // gewone troepen dragen een wapenrok in de teamkleur
  const plated = !!(L.armor && L.plate); const lamM = (c, c2) => ({ k: 'lamellar', c: rgb(c), c2: rgb(c2) });
  // wat hij over zijn kiel draagt: maliën, schubben, lamellen, een harnas, of niets
  const armM = L.look === 'samurai' ? lamM('#1e1d22', '#b8322a') : L.look === 'chukonu' ? lamM('#5a3a22', L.team || '#b8322a') : L.look === 'firelancer' ? lamM('#4a4e58', '#b8322a') : L.look === 'huskarl' ? mail('#a9b1ba') : L.look === 'hoplite' ? metal('#cf9746')
    : L.look === 'lionguard' || (L.look === 'immortal' && !vill) ? { k: 'scale', c: rgb(L.look === 'immortal' ? '#c9a24a' : '#b98a3c') } : L.look === 'yabusame' ? lamM('#2a2630', L.team || '#b8322a')
      : !L.armor || L.look === 'noble' ? null : plated ? metal('#c4cad2') : C.foot === 'zori' || C.lam ? lamM(C.lam ? '#4a4e58' : '#2a2630', L.team || '#b8322a') : C.long || C.trim || C.kilt ? { k: 'scale', c: rgb(C.kilt ? '#c8963e' : '#9c9f9d') } : mail('#a3abb5');
  const sleeved = armM && (armM.k === 'rings' || armM.k === 'scale') && L.look !== 'lionguard'; // maliën met korte mouwen
  const GB0 = GB;
  GB = { cloth: [], skin: [], mail: [], clothM: cloth(body, L.armor && !vill ? { quilt: 0.017, fold: 0.3 } : { fold: vill ? 1.1 : 0.9 }), skinC: skin, mailM: armM, up: sleeved ? 1 : null,
    short: !chest && ((!!C.short && !L.look && L.weapon !== 'bow') || (vill && (L.skin || 0) % 2 === 1 && !C.sash)), bracer: plated ? metal('#c4cad2') : L.look === 'samurai' || L.look === 'yabusame' ? lamM('#1e1d22', '#b8322a') : null, cap: plated ? metal('#d3d9e0') : null, glove: plated ? leather('#4a3626') : null, wide: priest ? '#b08a3a' : L.look === 'noble' && !L.armor ? '#d8c9a8' : null };
  const low = (p) => { if (p) { p.lo = 1; if (p.sub) for (const q of p.sub) q.lo = 1; } return p; }; // hoort bij de heupen (rok, gordel, schede) en draait minder mee
  const fat = vill && (L.skin || 0) === 3 ? 1 : 0; // niet iedereen is even slank
  // romp: borst, taille, heupen, schouders en de spieren naar de nek; g = zoveel dikker (een laag erover)
  const torsoP = (g = 0) => [
    { c: [0.0015, 0, shZ - 0.05], r: [0.0355 + g, 0.0505 + g, 0.05 + g] },
    { a: [-0.003, 0, shZ - 0.055], b: [0.001 + fat * 0.006, 0, hipZ + 0.04], ra: 0.0365 + g, rb: 0.0335 + fat * 0.007 + g, sc: [0.88, 1.2, 1] },
    { c: [0, 0, hipZ + 0.012], r: [0.0365 + g + fat * 0.004, 0.047 + g, 0.036 + g] },
    { a: [-0.001, 0.043, shZ - 0.0125], b: [-0.001, -0.043, shZ - 0.0125], ra: 0.0178 + g, rb: 0.0178 + g },
    { a: [-0.004, 0.032, shZ - 0.002], b: [0, 0.009, shZ + 0.017], ra: 0.0115 + g, rb: 0.0115 + g }, { a: [-0.004, -0.032, shZ - 0.002], b: [0, -0.009, shZ + 0.017], ra: 0.0115 + g, rb: 0.0115 + g },
  ];
  // een band of strook rond de romp: dezelfde vorm, iets dikker, afgesneden door vlakken
  const over = (g, clip, m) => s.skin(torsoP(g), m, 0.0085, { clip, shadow: false });
  const strap = (n, q, w, g, m) => { const k = norm(n); const d = dot(k, q); return over(g, [[k[0], k[1], k[2], d + w], [-k[0], -k[1], -k[2], -d + w]], m); }; // riem in het vlak door q, loodrecht op n
  // benen: dij, knie, kuit en enkel lopen in elkaar over; laarzen met een omslag, schoenen of sandalen
  let spread = 0; // hoe ver de knieën uit elkaar staan (de rok gaat mee open)
  const hipM = rotZ(hipTw); const LEG = []; const BOOT = []; const SKINL = []; const over1 = []; const over2 = []; // over1/2: de stof over de dijen, en over de hele benen (lang kleed)
  const bag = C.baggy && !bare ? 0.006 : 0; // pofbroek
  const sh = shoe === 'shoe' ? '#6a4324' : boots;
  for (const side of [1, -1]) {
    let hip; let knee; let foot; let fa = 0; let toe = 0.12 * side;
    if (seated) {
      const wy = L.straddle || 0.081; // hoe breed de benen uiteen (op een kameel breder)
      hip = [0, side * 0.03, hipZ]; knee = [0.071, side * wy, hipZ - 0.03]; foot = [0.043, side * (wy + 0.006), hipZ - 0.128]; toe = 0.2 * side;
      if (L.look === 'mahout') { knee = [0.036, side * 0.106, hipZ - 0.046]; foot = [0.004, side * 0.146, hipZ - 0.146]; } // op een brede nek: de benen hangen er wijd langs
    } else {
      const hj = mulV(hipM, [0, side * 0.027, 0]);
      hip = [hj[0] + step, hj[1], hipZ - side * roll * 0.03];
      // de voet: op de grond of in de zwaai (gaits.js); in een gevecht een wijde stand, linkervoet voor, rechtervoet achter
      let fx = side > 0 ? 0.016 : -0.012; let fz = 0; let fy = 0.033;
      if (walk) { [fx, fz, fa] = legAt(ph + (side > 0 ? 0 : 0.5), G); fy = run ? 0.02 : 0.026; if (C.long) fx *= 0.78; } else if (atk) { fx = side > 0 ? 0.066 : -0.062; fy = 0.042; if (side < 0) { fa = -0.5; fz = 0.012; } } else if (work) { fx = side > 0 ? 0.05 : -0.045; fy = 0.043; } else if (die) { const q = sm(dt / 0.8); fx += side > 0 ? 0.03 * q : -0.01; fy += 0.016 * q; fa = 0.3 * q; } else if (idle && side > 0) fy = 0.04;
      const ank = [fx, side * fy, 0.026 + fz]; // enkel
      [knee, foot] = ik(hip, ank, 0.104, 0.1025, [1, side * (atk || work ? 0.28 : 0.12), 0]);
      spread = Math.max(spread, Math.abs(knee[0] - step));
    }
    if (!seated) {
      over1.push({ a: hip, b: lerp3(hip, knee, 0.6), ra: 0.031, rb: 0.0255, k: 0.016 });
      over2.push({ a: hip, b: knee, ra: 0.031, rb: 0.0245, k: 0.018 }, { a: knee, b: foot, ra: 0.0245, rb: 0.0185, k: 0.014 });
    }
    if (priest) { /* onder de pij zie je enkel de voeten */ } else {
      const shin = norm(sub(foot, knee)); const back = norm(sub([-1, 0, 0], mul(shin, -shin[0]))); // achterkant van de kuit
      const thin = C.long && !seated; const P = bare ? SKINL : LEG;
      P.push({ a: hip, b: knee, ra: thin ? 0.018 : 0.0255, rb: (thin ? 0.0145 : 0.0162) + bag, k: 0.012 }, { c: knee, r: [0.0158 + bag * 0.7, 0.0152 + bag * 0.7, 0.0172], k: 0.006 }, { a: knee, b: foot, ra: 0.0148 + bag, rb: 0.0098 + bag * 0.4, k: 0.007 },
        { c: add(lerp3(knee, foot, 0.3), mul(back, 0.0055)), r: [0.0128 + bag, 0.0132 + bag, 0.0265], ax: [back, norm(cross(shin, back)), shin], k: 0.008 });
      if (C.kilt && !vill) { /* soldaten van Egypte: blote benen onder het schort */ }
      if (shoe === 'boot') {
        BOOT.push({ a: lerp3(knee, foot, 0.42), b: foot, ra: 0.0176, rb: 0.0136, k: 0.006 }, { c: add(lerp3(knee, foot, 0.5), mul(back, 0.0035)), r: [0.0145, 0.0145, 0.022], k: 0.008 });
        s.rcone(lerp3(knee, foot, 0.36), lerp3(knee, foot, 0.47), 0.0193, 0.0188, leather(shade(boots, 0.22))); // omslag
        s.rcone(lerp3(knee, foot, 0.86), lerp3(knee, foot, 0.9), 0.0158, 0.0156, leather(shade(boots, -0.3)));
      } else if (shoe === 'shoe') BOOT.push({ a: lerp3(knee, foot, 0.78), b: foot, ra: 0.0138, rb: 0.0132, k: 0.006 });
      if (C.wraps || shoe === 'zori') { // beenwindsels: banden die kruiselings lopen
        const wc = C.wraps || C.leg || '#2a2a30';
        for (let i = 0; i < 6; i++) { const q = 0.34 + i * 0.095; s.rcone(lerp3(knee, foot, q), lerp3(knee, foot, q + 0.075), 0.0182 - q * 0.0052, 0.0176 - q * 0.0052, cloth(shade(wc, i % 2 ? -0.16 : 0.04), { fold: 0.3 })); }
      } else if (shoe === 'sandal') for (const q of [0.62, 0.78, 0.92]) s.rcone(lerp3(knee, foot, q), lerp3(knee, foot, q + 0.03), 0.0148 - q * 0.003, 0.0146 - q * 0.003, leather('#5a3a1e')); // riempjes van de sandalen
      if (greaves || plated) { // scheenplaten met een kniestuk
        const gm = metal(greaves && !plated ? '#c8963e' : '#c4cad2');
        s.skin([{ a: lerp3(knee, foot, 0.1), b: lerp3(knee, foot, 0.86), ra: 0.0186, rb: 0.0138 }, { c: add(lerp3(knee, foot, 0.32), mul(back, 0.004)), r: [0.0165, 0.0165, 0.026], k: 0.008 }, { c: add(knee, mul(back, -0.004)), r: [0.0165, 0.0172, 0.0165], k: 0.005 }], gm, 0.006);
        s.rcone(lerp3(knee, foot, 0.08), lerp3(knee, foot, 0.13), 0.0199, 0.0197, GOLD);
        if (plated && !seated) s.rcone(lerp3(hip, knee, 0.45), lerp3(hip, knee, 0.95), 0.0252, 0.0195, metal('#b3bac3')); // dijplaat
      }
    }
    // voet: hiel, wreef en tenen, gekanteld met de hiel of de tenen omhoog, en een zool
    const ca = Math.cos(fa); const sa = Math.sin(fa); const FP = (x, z, o = 0) => [foot[0] + ca * x - sa * z, foot[1] + toe * x + o, foot[2] + sa * x + ca * z];
    const FT = shoe === 'sandal' || priest ? SKINL : BOOT;
    FT.push({ c: FP(-0.0085, -0.0125), r: [0.0118, 0.0108, 0.0112], k: 0.007 }, { a: FP(0.0, 0.002), b: FP(0.021, -0.012), ra: 0.0122, rb: 0.0095, k: 0.008 }, { a: FP(0.008, -0.0145), b: FP(0.0335, -0.0168), ra: 0.0112, rb: 0.0085, sc: [1, 1.08, 0.86], k: 0.007 });
    if (C.baggy && shoe !== 'sandal') FT.push({ a: FP(0.034, -0.0165), b: FP(0.0455, -0.0095), ra: 0.0066, rb: 0.0028, k: 0.005 }); // opgekrulde punt
    if (shoe === 'sandal' || priest) for (const x of [0.004, 0.022]) s.cap(FP(x, -0.004 - x * 0.12, -0.0105), FP(x, -0.004 - x * 0.12, 0.0105), 0.0034, leather('#5a3a1e'));
    s.oell(FP(0.0125, -0.0238), [[ca, toe, sa], [-toe, 1, 0], [-sa, 0, ca]], [0.0292, 0.0125, 0.0034], shoe === 'sandal' || shoe === 'zori' ? leather('#7a5a30') : plain('#1a120c')); // zool
    if (plated) s.skin([{ a: FP(-0.002, -0.004), b: FP(0.034, -0.0145), ra: 0.0132, rb: 0.0094 }], metal('#aab1ba'), 0.003); // ijzeren schoen
  }
  if (LEG.length) s.skin(LEG, cloth(pants, { fold: 1 }), 0.008);
  if (SKINL.length) s.skin(SKINL, flesh(skin), 0.008);
  if (BOOT.length) s.skin(BOOT, shoe === 'zori' ? cloth('#e2dac8') : leather(sh), 0.007);
  const iUp = s.prims.length; // vanaf hier: heupen, romp, armen en hoofd (houding achteraan)
  // rok, gordel of heupband: een ring van stof met plooien die naar de zoom toe dieper worden; hij waait een beetje mee
  const open = Math.max(0, spread - 0.03); const zOf = (z) => s.pt([0, 0, z])[2];
  const sway = walk ? [-(run ? 0.012 : 0.004), 0.003 * sw] : [0, 0];
  const skirt = (d, m, z0, z1, r0, r1, amp = 0.05, n = 11, so = null, extra = []) => low(s.skin([{ pl: 1, c: [0, 0], z0, z1, r0: r0 + d, r1: r1 + d, sc: so || [0.86 + open * 5.5, 1.08], amp, n, ph: 0.7 + (L.skin || 0) + sw * 0.7, sh: z1 - z0 > 0.03 ? sway : [0, 0] }, ...extra.map((q) => (d ? { ...q, ra: q.ra + d, rb: q.rb + d } : q))], m, 0.003, extra.length ? { clip: [[0, 0, -1, -z0], [0, 0, 1, z1]] } : {}));
  const hemM = (c, trim, z0, w, o = {}) => ({ k: 'drape', c: rgb(c), trim: rgb(trim), z0: zOf(z0), w, fold: 0.9, ...o }); // stof met een zoom
  // priester: een lange pij tot op de voeten, met een donkere zoom
  if (priest) low(s.skin([{ pl: 1, c: [0, 0], z0: 0.012, z1: hipZ + 0.034, r0: 0.0665, r1: 0.044, sc: [0.88 + spread * 5, 1.06], amp: 0.055, n: 10, ph: 0.9 + sw * 0.8, sh: sway }, ...over2], hemM(shade(body, -0.05), '#b08a3a', 0.012, 0.013), 0.003, { clip: [[0, 0, -1, -0.012], [0, 0, 1, hipZ + 0.034]] }));
  // mantel in de teamkleur: hangt in plooien van de schouders, omsluit de rug en waait op bij het lopen
  const cape = L.team && !L.barb && (L.weapon === 'spear' || L.weapon === 'sword' || L.look === 'hoplite' || L.look === 'huskarl' || (L.look === 'noble') || L.look === 'kryptes' || L.look === 'gestr' || L.look === 'kingseye');
  if (cape) {
    const cc = L.look === 'noble' ? '#5b2a7a' : L.look === 'kryptes' ? '#3a3540' : L.look === 'gestr' ? '#6a6e72' : shade(L.team, -0.16); const cb = run ? 0.07 + 0.012 * Math.sin(2 * TAU * ph) : walk ? 0.018 + 0.008 * Math.sin(2 * TAU * ph) : atk ? 0.018 : 0;
    const zl = (seated ? hipZ - 0.03 : hipZ - 0.09) + cb * 0.4; const bx = armM && armM.k === 'steel' ? -0.044 : armM ? -0.04 : -0.036; const o0 = [bx, 0, shZ + 0.003]; const e = [(seated ? -0.058 : -0.07) - open * 0.9 - cb, 0.006 * sw, zl]; const Ln = len3(sub(e, o0));
    const m = L.look === 'gestr' ? { k: 'bristle', c: rgb('#63676b'), c2: rgb('#b0b4b6'), vert: true } : L.look === 'kryptes' ? hemM(cc, L.team, zl, 0.01) : L.look === 'kingseye' ? hemM(cc, '#d0a040', zl, 0.014) : L.look === 'noble' ? hemM(cc, '#e9e2d4', zl, 0.018) : cloth(cc, { fold: 1.1 });
    s.skin([{ sh: 1, o: o0, U: [0, 1, 0], V: sub(e, o0), w0: 0.05, w1: run ? 0.066 : 0.072, L: Ln, th: 0.0032, amp: run ? 0.0085 : 0.0068, n: 3, ph: 0.6 + (walk ? TAU * ph * (run ? 1 : 0.5) * 2 : br * 0.2), bend: run ? 0.02 : 0, cup: -0.03 },
      { a: [-0.02, 0.05, shZ + 0.001], b: [bx + 0.004, 0, shZ + 0.0065], ra: 0.0105, rb: 0.0125, k: 0.01 }, { a: [-0.02, -0.05, shZ + 0.001], b: [bx + 0.004, 0, shZ + 0.0065], ra: 0.0105, rb: 0.0125, k: 0.01 },
      { a: [-0.02, 0.05, shZ + 0.001], b: [0.021, 0.0345, shZ - 0.007], ra: 0.0095, rb: 0.0062, k: 0.008 }, { a: [-0.02, -0.05, shZ + 0.001], b: [0.021, -0.0345, shZ - 0.007], ra: 0.0095, rb: 0.0062, k: 0.008 }], m, 0.009);
    for (const y of [1, -1]) s.ell(0.0275, y * 0.034, shZ - 0.0085, 0.0048, 0.0068, 0.0068, GOLD); // spelden, met een koordje ertussen
    s.cap([0.0305, 0.03, shZ - 0.011], [0.036, 0, shZ - 0.017], 0.0021, GOLD); s.cap([0.0305, -0.03, shZ - 0.011], [0.036, 0, shZ - 0.017], 0.0021, GOLD);
  }
  // kiel of blote borst
  (chest ? GB.skin : armM && !['steel', 'lamellar'].includes(armM.k) ? GB.mail : GB.cloth).push(...torsoP(armM && ['rings', 'scale'].includes(armM.k) ? 0.0024 : 0));
  if (chest) { // blote borst: borstspieren, buikspieren, sleutelbeenderen
    for (const y of [1, -1]) GB.skin.push({ c: [0.0245, y * 0.0195, shZ - 0.043], r: [0.0145, 0.0205, 0.0155], k: 0.007 }, { a: [0.026, y * 0.006, shZ - 0.012], b: [0.012, y * 0.036, shZ - 0.004], ra: 0.0052, rb: 0.0048, k: 0.006 }, { a: [0.0305, y * 0.0085, shZ - 0.07], b: [0.031, y * 0.0082, hipZ + 0.036], ra: 0.0088, rb: 0.0078, k: 0.0065 });
    s.ell(0.0385, 0, hipZ + 0.047, 0.0018, 0.0021, 0.0028, plain(shade(skin, -0.45)));
  }
  // borststuk in één stuk (harnas, spierkuras van de hoplieten) of lamellen
  if (armM && armM.k === 'steel') {
    const mus = L.look === 'hoplite';
    s.skin([...torsoP(0.0048), ...[1, -1].map((y) => ({ c: [0.0265, y * 0.02, shZ - 0.044], r: [0.0175, 0.021, 0.0185], k: 0.009 })), ...(mus ? [1, -1].map((y) => ({ a: [0.0345, y * 0.009, shZ - 0.07], b: [0.0345, y * 0.0085, hipZ + 0.04], ra: 0.0098, rb: 0.0085, k: 0.006 })) : [{ a: [0.0385, 0, shZ - 0.03], b: [0.0405, 0, hipZ + 0.04], ra: 0.0072, rb: 0.0085, k: 0.012 }])], armM, 0.0085,
      { clip: [[0, 0, -1, -(hipZ + 0.022)], [0, 0, 1, shZ - 0.006], [0, 1, 0, 0.0535], [0, -1, 0, 0.0535]] });
    for (const z of [hipZ + 0.0225, shZ - 0.0125]) over(0.0066, [[0, 0, -1, -z], [0, 0, 1, z + 0.0062], [0, 1, 0, 0.05], [0, -1, 0, 0.05]], GOLD);
  } else if (armM && armM.k === 'lamellar') {
    s.skin(torsoP(0.0046), armM, 0.0085, { clip: [[0, 0, -1, -(hipZ + 0.012)], [0, 0, 1, shZ - 0.007], [0, 1, 0, 0.0525], [0, -1, 0, 0.0525]] });
    for (const y of [1, -1]) strap([0, 1, 0], [0, y * 0.031, 0], 0.0055, 0.0062, leather('#3a2414')).clip.push([0, 0, -1, -(shZ - 0.03)]); // schouderbanden
  }
  if (!seated && !priest) {
    if (C.kilt && vill) { // linnen schort met fijne plooien en een voorschoot
      skirt(0, { k: 'wool', c: rgb('#e9e2d0'), c2: rgb('#d3cab4'), sw: 0.0045, fold: 0.6 }, hipZ - 0.072, hipZ + 0.03, 0.058, 0.0445, 0.03, 16);
      low(s.skin([{ sh: 1, o: [0.0475 + open * 0.24, 0, hipZ + 0.022], U: [0, 1, 0], V: [0.09, 0, -1], w0: 0.0125, w1: 0.021, L: 0.088, th: 0.003, amp: 0.0022, n: 2, cup: 0.004 }], cloth('#ded5c0'), 0.003));
    } else {
      // tuniek tot boven de knie, of een lang kleed (Babylon, de elite van Perzië) met een zoom: franje, een gekleurde band of donker
      const lo = C.long ? hipZ - 0.15 : hipZ - (vill ? 0.058 : L.look === 'huskarl' ? 0.104 : 0.052); const hi = hipZ + 0.03; const r0 = C.long ? 0.064 : 0.0605;
      const col = soldier && !L.armor ? shade(L.team, -0.1) : shade(body, -0.07); const trim = C.fringe ? '#c99a3a' : C.trim ? '#d0a040' : C.hem || (soldier && !L.armor ? '#c99a3a' : shade(body, -0.38));
      skirt(0, hemM(shade(body, -0.07), trim, lo, C.fringe ? 0.017 : C.hem || C.trim ? 0.012 : 0.0075), lo, hi, r0, 0.0445, 0.06, C.long ? 9 : 11, null, C.long || L.look === 'huskarl' ? over2 : over1);
      if (soldier && !L.armor && !L.look) tabard(col, trim);
      if (C.trim && !L.armor) strap([0, 1, 0], [0, 0.0, 0], 0.0062, 0.0012, GOLD).clip.push([-1, 0, 0, 0], [0, 0, 1, shZ - 0.012]); // Perzië: gouden boord vooraan
    }
  }
  // voor- en achterpand van een wapenrok: hangen onder de gordel en bewegen mee
  function tabard(col, trim) {
    for (const y of cape ? [1] : [1, -1]) low(s.skin([{ sh: 1, o: [y * (0.0432 + (seated ? 0.004 : 0)), 0, hipZ + 0.026], U: [0, y, 0], V: [y * (0.16 + open * 2.2), 0, -1], w0: 0.0265, w1: 0.031, L: seated ? 0.05 : 0.092, th: 0.0026, amp: 0.0042, n: 2, ph: y + sw, cup: 0.011 }], hemM(col, trim, seated ? -9 : hipZ + 0.026 - 0.0905, 0.0085), 0.003));
  }
  if (C.collar && (vill || !L.armor) || L.look === 'nemes') { // Egypte: brede halskraag met rijen kralen in goud en blauw
    for (const [i, c] of [[0, '#c99a3a'], [1, '#2a5fa8'], [2, '#c99a3a'], [3, '#1f8f8f'], [4, '#c99a3a']]) s.skin([{ pl: 1, c: [0.003, 0], z0: shZ - 0.03 + i * 0.0072, z1: shZ - 0.0225 + i * 0.0072, r0: 0.0565 - i * 0.0076, r1: 0.051 - i * 0.0076, sc: [0.86, 1.12] }], i % 2 ? plain(c, false) : GOLD, 0.002, { shadow: false });
  } else if (!priest) s.skin([{ a: [0.0215, 0, shZ - 0.0045], b: [0.0115, 0.0225, shZ + 0.006], ra: 0.0062, rb: 0.0062 }, { a: [0.0215, 0, shZ - 0.0045], b: [0.0115, -0.0225, shZ + 0.006], ra: 0.0062, rb: 0.0062 }, { a: [0.0115, 0.0225, shZ + 0.006], b: [-0.0165, 0, shZ + 0.0145], ra: 0.0062, rb: 0.0068 }, { a: [0.0115, -0.0225, shZ + 0.006], b: [-0.0165, 0, shZ + 0.0145], ra: 0.0062, rb: 0.0068 }], chest ? leather('#5a3a1e') : cloth(shade(body, -0.3)), 0.005); // halsboord
  if (C.lapel && !L.armor) for (const y of [1, -1]) { const q = strap([0, 0.86, y * 0.5], [0.03, 0, shZ - 0.052], 0.0046, 0.0022, cloth(C.lapel)); q.clip.push([-1, 0, 0, -0.004], [0, 0, -1, -(hipZ + 0.036)], [0, 0, 1, shZ + 0.004]); } // overslag van de kimono
  if (C.sash && !L.armor) { // Yamato, Turken: brede sjerp met een knoop en afhangende punten (janitsaar: in de teamkleur)
    const sc = (L.look === 'janissary' || SPY.has(L.look)) && L.team ? L.team : C.sash; const m = cloth(sc, { c2: rgb(shade(sc, -0.12)), sw: 0.006, zs: true, fold: 0.5 });
    skirt(0, m, hipZ + 0.008, hipZ + 0.042, 0.0498, 0.0478, 0);
    low(s.skin([{ c: [0.034, -0.028, hipZ + 0.022], r: [0.0095, 0.009, 0.0085] }, { a: [0.036, -0.028, hipZ + 0.018], b: [0.043 + open * 0.2, -0.033, hipZ - 0.032], ra: 0.0062, rb: 0.0085, sc: [0.6, 1, 1] }, { a: [0.036, -0.024, hipZ + 0.018], b: [0.046 + open * 0.2, -0.019, hipZ - 0.022], ra: 0.0062, rb: 0.0082, sc: [0.6, 1, 1] }], cloth(shade(sc, -0.06)), 0.005));
  } else {
    const bc = L.look === 'noble' ? GOLD : leather(L.armor ? '#2e1d10' : '#3e2a18');
    skirt(0.0005, bc, hipZ + 0.0165, hipZ + 0.0285, 0.0492, 0.0484, 0); // gordel
    const bx = 0.0432; const bm = L.armor || L.look ? GOLD : metal('#a3a9b0'); // gesp met een doorhangende riem
    for (const [a, b] of [[[0, -0.0072, 0.0155], [0, 0.0072, 0.0155]], [[0, -0.0072, 0.0292], [0, 0.0072, 0.0292]], [[0, -0.0072, 0.0155], [0, -0.0072, 0.0292]], [[0, 0.0072, 0.0155], [0, 0.0072, 0.0292]]]) low(s.cap([bx, a[1], hipZ + a[2]], [bx, b[1], hipZ + b[2]], 0.0021, bm));
    if (!priest) low(s.skin([{ a: [0.0415, 0.0115, hipZ + 0.02], b: [0.0435 + open * 0.2, 0.0165, hipZ - 0.026], ra: 0.0042, rb: 0.0038, sc: [0.45, 1, 1] }], bc, 0.002));
  }
  if (!L.armor && !L.look && !seated) { // buidel en een mes aan de gordel
    low(s.skin([{ c: [0.013, -0.053, hipZ + 0.002], r: [0.0135, 0.0105, 0.0155] }, { c: [0.013, -0.052, hipZ + 0.0125], r: [0.0128, 0.0112, 0.0075] }], leather('#6b4523'), 0.004)); low(s.ell(0.014, -0.0635, hipZ + 0.008, 0.0022, 0.0022, 0.0022, metal('#c9a23a')));
    low(s.rcone([-0.018, -0.05, hipZ + 0.018], [-0.024, -0.054, hipZ - 0.026], 0.0056, 0.0032, leather('#3a2414'))); low(s.cap([-0.0165, -0.0495, hipZ + 0.021], [-0.0135, -0.0485, hipZ + 0.0385], 0.0036, wood('#8a5f33')));
  }
  if (armM && !seated && !priest) { // rok van maliën, schubben, lamellen of platen
    if (armM.k === 'steel' && L.look !== 'hoplite') for (const i of [0, 1, 2]) skirt(0.0062 - i * 0.0006, metal(['#b3bac3', '#c4cad2', '#d3d9e0'][i]), hipZ - 0.042 + i * 0.018, hipZ - 0.021 + i * 0.018, 0.0585 - i * 0.0038, 0.0535 - i * 0.0038, 0); // heupplaten
    else if (L.look === 'hoplite') skirt(0.0035, { k: 'wool', c: rgb('#ddd2b8'), c2: rgb('#9c3a26'), ang: 18, cx: s.pt([0, 0, 0])[0], cy: s.pt([0, 0, 0])[1], fold: 0.2 }, hipZ - 0.05, hipZ + 0.02, 0.0595, 0.047, 0.05, 18); // stroken van leer
    else { const lo = L.look === 'huskarl' || L.look === 'lionguard' || L.look === 'immortal' ? hipZ - 0.092 : L.look === 'samurai' || L.look === 'firelancer' ? hipZ - 0.06 : hipZ - 0.043; const lam = armM.k === 'lamellar'; skirt(0.0022, lam ? armM : { ...armM, c: armM.c.map((v) => v * 0.92) }, lo, hipZ + 0.022, lo < hipZ - 0.08 ? 0.0655 : 0.0615, 0.048, lam ? 0.02 : 0.03, lam ? 4 : 9, null, lo < hipZ - 0.08 ? over2 : over1); }
  }
  if (soldier && !priest && (L.armor || seated)) { const tc = shade(L.team, -0.1); if (!L.look || L.look === 'yabusame') tabard(tc, '#c99a3a'); }
  if (soldier && !priest && !L.look) { // wapenrok: borst- en rugpand in de teamkleur met een gouden bies, over kiel, maliën of harnas
    const g = !armM ? 0.0022 : armM.k === 'steel' ? 0.0098 : armM.k === 'lamellar' ? 0.0075 : 0.0056; const w = plated ? 0.021 : 0.0335; const box = (d) => [[0, 1, 0, w + d], [0, -1, 0, w + d], [0, 0, 1, shZ - 0.0105 + d + (plated ? -0.018 : 0)], [0, 0, -1, -(hipZ + 0.02)]];
    over(g, box(0.0036), GOLD); over(g + 0.0008, box(0), cloth(shade(L.team, -0.04), { fold: 0.7 }));
    if (C === CIV_P.none && !plated) { const z = shZ - 0.056; const wc = plain('#e6dcc6'); over(g + 0.0016, [[0, 1, 0, 0.0042], [0, -1, 0, 0.0042], [0, 0, 1, z + 0.0225], [0, 0, -1, -(z - 0.0225)], [-1, 0, 0, 0]], wc); over(g + 0.0016, [[0, 1, 0, 0.0165], [0, -1, 0, 0.0165], [0, 0, 1, z + 0.009], [0, 0, -1, -(z + 0.0005)], [-1, 0, 0, 0]], wc); } // kruis
    else { const z = shZ - 0.054; for (const [r, m] of [[0.0135, GOLD], [0.0088, plain(shade(L.team, -0.45))], [0.0045, GOLD]]) s.ell(0.0385 + g - (0.0135 - r) * 0.02 + (plated ? 0.006 : 0), 0, z, 0.0042 + (0.0135 - r) * 0.1, r, r, m); } // rond embleem
  }
  if (priest) { // stola in de teamkleur, met gouden kruisjes en franje
    const tc = L.team || '#b8322a';
    for (const y of [1, -1]) { strap([0, 1, 0], [0, y * 0.0205, 0], 0.0075, 0.0026, cloth(tc, { fold: 0.3 })).clip.push([-1, 0, 0, 0.004], [0, 0, -1, -(hipZ + 0.02)]); low(s.skin([{ sh: 1, o: [0.0415, y * 0.0205, hipZ + 0.024], U: [0, 1, 0], V: [0.16 + open * 1.2, 0, -1], w0: 0.0075, w1: 0.0082, L: 0.125, th: 0.0024 }], hemM(tc, '#d0a040', hipZ + 0.024 - 0.1225, 0.013), 0.002)); s.ell(0.041, y * 0.0205, shZ - 0.055, 0.0022, 0.005, 0.005, GOLD); }
    skirt(0.0022, GOLD, hipZ + 0.0165, hipZ + 0.0225, 0.0492, 0.049, 0);
  }
  if (L.look === 'samurai' || L.look === 'firelancer' || L.look === 'yabusame') for (const y of [1, -1]) // schouderplaten van lamellen, schuin naar buiten
    s.skin([{ sh: 1, o: [0, y * 0.056, shZ + 0.004], U: [1, 0, 0], V: [0, y * 0.34, -1], w0: 0.024, w1: 0.028, L: L.look === 'samurai' ? 0.07 : 0.056, th: 0.0038, cup: y * -0.005 }], armM, 0.003);
  if (L.look === 'nemes') skirt(0.002, hemM('#e9e2d0', '#2a5fa8', hipZ - 0.055, 0.009), hipZ - 0.055, hipZ + 0.028, 0.0605, 0.0445, 0.045, 13);
  if (L.look === 'janissary') { strap([0, 1, 0], [0, 0, 0], 0.0066, 0.0018, GOLD).clip.push([-1, 0, 0, 0], [0, 0, 1, shZ - 0.012]); for (let i = 0; i < 5; i++) s.ell(0.0415 - i * 0.0002, 0, shZ - 0.034 - i * 0.0125, 0.0024, 0.0034, 0.0034, metal('#8a5a24')); } // knopen van de kaftan
  if (L.look === 'medjay') { // luipaardvel schuin over de borst, met vlekken; gouden armbanden
    strap([0, 0.66, 0.75], [0, 0, shZ - 0.062], 0.0165, 0.003, cloth('#d6a24c', { fold: 0.3 }));
    for (let i = 0; i < 26; i++) { const a = (i * 2.399) % TAU; const o = ((i * 37) % 11) / 11 - 0.5; const y = Math.sin(a) * 0.05; const z = shZ - 0.062 - y * 0.88 + o * 0.03; const x = Math.cos(a) * 0.0415; if (z > shZ - 0.006 || z < hipZ + 0.034) continue; s.ell(x, y * 0.98, z, 0.0038, 0.0038, 0.0038, plain('#3a2414')); }
    low(s.skin([{ sh: 1, o: [0.012, 0.052, hipZ + 0.03], U: [1, 0, 0], V: [0, 0.16, -1], w0: 0.02, w1: 0.012, L: 0.085, th: 0.003, amp: 0.003, n: 2 }], cloth('#d6a24c'), 0.003)); for (const [x, z] of [[0.004, 0.012], [0.018, 0.0], [0.008, -0.016], [0.016, -0.03]]) low(s.ell(x, 0.0585 + (0.03 - z) * 0.16, hipZ + z, 0.0036, 0.0036, 0.0042, plain('#3a2414')));
  }
  if (L.look === 'shinobi') { // zwaard op de rug, werpsterren aan de riem
    s.cap([-0.046, 0.05, shZ - 0.115], [-0.05, -0.034, shZ + 0.022], 0.0072, plain('#15141a', true)); s.cap([-0.05, -0.034, shZ + 0.022], [-0.0515, -0.066, shZ + 0.073], 0.0056, leather('#6a1f1a')); s.box(-0.06, -0.044, shZ + 0.02, -0.04, -0.026, shZ + 0.026, metal('#4a4a52'));
    strap([0, 0.64, 0.77], [0, 0, shZ - 0.056], 0.0042, 0.003, leather('#15120f'));
  }
  if (L.look === 'bairu') { for (const z of [0.0, 0.0]) strap([0, -0.66, 0.75], [0, 0, shZ - 0.06], 0.0058, 0.003, leather('#4a2e18')); }
  if (L.look === 'kingseye') { // gouden oog op een ketting
    for (const y of [1, -1]) for (let i = 0; i < 5; i++) s.ell(0.0345 + i * 0.0015, y * (0.021 - i * 0.0042), shZ - 0.012 - i * 0.0072, 0.0026, 0.0026, 0.0026, GOLD);
    s.ell(0.0435, 0, shZ - 0.058, 0.0035, 0.0165, 0.0105, GOLD); s.ell(0.0462, 0, shZ - 0.058, 0.0026, 0.0118, 0.0068, plain('#f4efe2', true)); s.ell(0.0482, 0, shZ - 0.058, 0.0022, 0.0055, 0.0058, plain('#1f8f8f', true)); s.ell(0.05, 0, shZ - 0.058, 0.0012, 0.0026, 0.0028, plain('#15110f', true));
  }
  if (L.look === 'jinyiwei') { // geborduurd borststuk (vliegende vis) in rood, blauw en goud
    const q = (y, z, r, c) => s.ell(0.0405 - Math.abs(y) * 0.28, y, shZ - 0.05 + z, 0.0028, r, r, plain(c));
    for (const [y, z, r, c] of [[0, 0.02, 0.0075, '#c0392b'], [0.011, 0.014, 0.0068, '#2c6fbf'], [0.0175, 0.003, 0.0064, '#c0392b'], [0.0135, -0.01, 0.0064, '#2c6fbf'], [0.002, -0.015, 0.0064, '#c0392b'], [-0.01, -0.01, 0.0058, '#2c6fbf'], [-0.0145, 0.0, 0.005, '#c0392b'], [-0.0085, 0.009, 0.0042, '#2f9e5b']]) q(y, z, r, c);
    over(0.0022, [[0, 0, 1, shZ - 0.006], [0, 0, -1, -(shZ - 0.013)]], cloth('#a8281e'));
  }
  if (L.look === 'bostanci') { strap([0, 1, 0], [0, 0, 0], 0.0072, 0.0018, GOLD).clip.push([-1, 0, 0, 0], [0, 0, 1, shZ - 0.012]); low(s.rcone([0.046, 0.03, hipZ + 0.05], [0.05, -0.026, hipZ + 0.012], 0.0052, 0.0042, metal('#c99a3a'))); low(s.ell(0.046, 0.034, hipZ + 0.0535, 0.0075, 0.0075, 0.0075, plain('#efe9dc', true))); }
  if (L.look === 'gestr') { // jachthoorn aan een riem
    strap([0, 0.64, 0.77], [0, 0, shZ - 0.056], 0.0045, 0.003, leather('#4a2e18'));
    low(s.skin([{ a: [0.03, 0.05, hipZ + 0.022], b: [0.008, 0.062, hipZ - 0.004], ra: 0.0135, rb: 0.0108 }, { a: [0.008, 0.062, hipZ - 0.004], b: [-0.02, 0.062, hipZ + 0.006], ra: 0.0108, rb: 0.0055, k: 0.005 }], plain('#d9c9a2', true), 0.004)); low(s.cap([0.0335, 0.0485, hipZ + 0.0265], [0.0315, 0.0495, hipZ + 0.024], 0.0148, GOLD));
  }
  if (L.look === 'berserker') { // berenvel over de rug, met de poten over de schouders
    const fu = { k: 'bristle', c: rgb('#46301f'), c2: rgb('#8a6a48'), vert: true };
    s.skin([{ sh: 1, o: [-0.031, 0, shZ + 0.012], U: [0, 1, 0], V: [-0.09 - (run ? 0.3 : 0), 0, -1], w0: 0.052, w1: 0.058, L: 0.215, th: 0.0085, amp: 0.007, n: 3, cup: -0.026, k: 0.012 },
      ...[1, -1].flatMap((y) => [{ a: [-0.022, y * 0.048, shZ + 0.006], b: [0.02, y * 0.043, shZ - 0.014], ra: 0.0165, rb: 0.0125, k: 0.012 }, { a: [0.02, y * 0.043, shZ - 0.014], b: [0.034, y * 0.022, shZ - 0.056], ra: 0.0125, rb: 0.0075, k: 0.008 }, { a: [-0.05, y * 0.044, hipZ - 0.045], b: [-0.056, y * 0.056, hipZ - 0.1], ra: 0.0135, rb: 0.0085, k: 0.01 }])], fu, 0.01);
    strap([0, 0.62, 0.78], [0, 0, shZ - 0.06], 0.0052, 0.0022, leather('#3a2414'));
  }
  if (L.barb) { // barbaar: bontkraag over de schouders en een leren riem dwars over de borst
    const P = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.push({ a: [Math.cos(a) * 0.026 - 0.004, Math.sin(a) * 0.041, shZ + 0.006], b: [Math.cos(a) * 0.041 - 0.005, Math.sin(a) * 0.064, shZ - 0.022 - (i % 2) * 0.008], ra: 0.0135, rb: 0.0072, k: 0.006 }); }
    s.skin(P, { k: 'bristle', c: rgb('#5a4430'), c2: rgb('#a48c6c'), vert: true }, 0.008); strap([0, 0.6, 0.8], [0, 0, shZ - 0.07], 0.0058, 0.0022, leather('#3a2414')); s.ell(0.0385, -0.006, shZ - 0.066, 0.004, 0.0075, 0.0075, metal('#8a6a3a'));
  }
  if (L.armor && !L.look) for (const y of [1, -1]) { // schouders van een harnas: drie platen over elkaar; anders een leren of ijzeren schouderstuk
    if (plated) for (const i of [2, 1, 0]) s.skin([{ c: [0, y * (0.0575 + i * 0.0045), shZ - 0.0035 - i * 0.0125], r: [0.0285 - i * 0.0022, 0.0235 - i * 0.0016, 0.0195 - i * 0.002] }], metal(['#d3d9e0', '#bfc6ce', '#aab1ba'][i]), 0.003, { clip: [[0, 0, -1, -(shZ - 0.0135 - i * 0.0125)]] });
    else if (armM && armM.k !== 'lamellar') { s.skin([{ c: [0, y * 0.0575, shZ - 0.0045], r: [0.0255, 0.0215, 0.0185] }], metal('#8d959f'), 0.003, { clip: [[0, 0, -1, -(shZ - 0.0125)]] }); s.ell(0.004, y * 0.0625, shZ + 0.0115, 0.0032, 0.0032, 0.0032, GOLD); } else s.skin([{ sh: 1, o: [0, y * 0.055, shZ + 0.004], U: [1, 0, 0], V: [0, y * 0.4, -1], w0: 0.022, w1: 0.0265, L: 0.048, th: 0.0036, cup: y * -0.004 }], armM, 0.003);
  }
  if (vill && !chest && !C.kilt) villExtras(); // vest, sjaal of schort
  function villExtras() {
    const v = (L.skin || 0) % 4; const lth = leather('#54361c');
    if (v === 0 && !C.lapel && !C.sash) { s.skin(torsoP(0.003), lth, 0.0085, { clip: [[0, 0, 1, shZ - 0.004], [0, 0, -1, -(hipZ + 0.014)], [0, 1, 0, 0.0475], [0, -1, 0, 0.0475]], shadow: false }); strap([0, 1, 0], [0, 0, 0], 0.0038, 0.0016, leather('#2a1a0e')).clip.push([-1, 0, 0, 0], [0, 0, 1, shZ - 0.012], [0, 0, -1, -(hipZ + 0.02)]); for (let i = 0; i < 4; i++) { const z = shZ - 0.032 - i * 0.018; const x = 0.0395 - i * 0.0006; s.cap([x, -0.006, z], [x, 0.006, z - 0.006], 0.0015, leather('#c9a878')); s.cap([x, 0.006, z], [x, -0.006, z - 0.006], 0.0015, leather('#c9a878')); } } // leren vest met een veter
    else if (v === 2) s.skin([{ a: [0.0225, 0.012, shZ - 0.004], b: [0.0125, 0.026, shZ + 0.007], ra: 0.0088, rb: 0.0085 }, { a: [0.0225, -0.012, shZ - 0.004], b: [0.0125, -0.026, shZ + 0.007], ra: 0.0088, rb: 0.0085 }, { a: [0.0125, 0.026, shZ + 0.007], b: [-0.02, 0, shZ + 0.0155], ra: 0.0085, rb: 0.0092 }, { a: [0.0125, -0.026, shZ + 0.007], b: [-0.02, 0, shZ + 0.0155], ra: 0.0085, rb: 0.0092 }, { a: [0.0225, 0.012, shZ - 0.004], b: [0.0225, -0.012, shZ - 0.004], ra: 0.0088, rb: 0.0088 }, { a: [0.03, 0.002, shZ - 0.008], b: [0.0405, 0.006, shZ - 0.042], ra: 0.0075, rb: 0.0052, sc: [0.6, 1, 1] }], cloth('#a8432f'), 0.005); // halsdoek
    else if (v === 3 && !seated) { over(0.0028, [[0, 1, 0, 0.026], [0, -1, 0, 0.026], [-1, 0, 0, -0.012], [0, 0, 1, shZ - 0.03], [0, 0, -1, -(hipZ + 0.014)]], lth); low(s.skin([{ sh: 1, o: [0.0465, 0, hipZ + 0.018], U: [0, 1, 0], V: [0.14 + open * 2.2, 0, -1], w0: 0.031, w1: 0.036, L: 0.092, th: 0.0028, amp: 0.002, n: 2, cup: 0.013 }], lth, 0.003)); for (const y of [1, -1]) strap([0, 1, 0], [0, y * 0.0185, 0], 0.0035, 0.0032, leather('#4a2e18')).clip.push([0, 0, -1, -(shZ - 0.032)]); } // leren schort
  }
  const shielded = L.weapon === 'spear' || L.weapon === 'sword' || L.look === 'hoplite' || L.look === 'lionguard' || L.look === 'immortal' || L.look === 'peltast' || L.look === 'huskarl';
  const twoHand = L.look === 'chukonu' || (L.look === 'janissary' && atk); // beide handen aan het wapen (zie rechts)
  const roof = !!L.roof && shielded && !seated; // formatie Schilddak
  // hals, met de spieren naar het sleutelbeen
  s.skin([{ a: [-0.001, 0, shZ - 0.004], b: [0.004, 0, hz - 0.016], ra: 0.0178, rb: 0.0158 }, ...[1, -1].map((y) => ({ a: [0.0145, y * 0.006, shZ - 0.001], b: [0.001, y * 0.0165, hz - 0.012], ra: 0.0056, rb: 0.0052, k: 0.005 }))], flesh(shade(skin, -0.07)), 0.006);
  const iH = s.prims.length;
  head(scl(s, [0, 0, hz - 0.006], 0.9), L, hz, skin, roof);
  const iH1 = s.prims.length;
  // boogschutters draaien zijdelings (linkerschouder naar het doel); hun handen mikken in de wereld (W = terug naar de romp)
  const aim = L.weapon === 'bow' && atk; if (aim) { twist = -0.62; hipTw = -0.2; }
  const upM = mulM(rotZ(twist), mulM(rotX(roll), rotY(lean))); const upC = [0, 0, hipZ];
  const W = (q) => { const d = sub(q, [step, 0, hipZ]); return add(upC, [upM[0] * d[0] + upM[3] * d[1] + upM[6] * d[2], upM[1] * d[0] + upM[4] * d[1] + upM[7] * d[2], upM[2] * d[0] + upM[5] * d[1] + upM[8] * d[2]]); };
  // armen
  const shL = [0, 0.061, shZ - 0.012]; const shR = [0, -0.061, shZ - 0.012];
  const chopHand = (q) => ({ p: [K(CHOP.x, q), -0.026, shR[2] + K(CHOP.z, q)], rot: K(CHOP.rot, q) });
  const chop = (kind, q) => { const h = chopHand(q); tool(s, kind, armTo(s, shR, h.p, sleeve, skin, [-0.35, -0.9, -0.3]), h.rot); };
  const carry = L.carry;
  const swing1 = run ? 0.85 : 0.42; const elb = run ? 1.45 : 0.3; // armen: gestrekt bij het wandelen, gebogen bij het lopen
  let leftAng = walk ? -sw * swing1 + (run ? -0.1 : 0) : 0.06; // (tegengesteld aan het linkerbeen)
  if (carry === 'wood') leftAng = Math.PI - 0.5;
  // schild links (schilddak: hetzelfde schild, met de linkerarm boven het hoofd gehouden)
  if (shielded) {
    // De onderarm loopt achter het schild langs: een riem bij de elleboog en een greep in de vuist houden het vast. In rust hangt de
    // bovenarm langs het lijf met de onderarm vooruit; in een gevecht komt de elleboog naar buiten en dekt het schild hem vooraan.
    let hEl = null; let hHand = null;
    if (!roof) {
      const T = atk ? [0.108, 0.03, shZ - 0.056] : [0.088 + (run ? 0.006 : 0) - (walk ? sw * 0.006 : 0), 0.061, shZ - 0.072 + (run ? 0.012 : 0)];
      [hEl, hHand] = ik(shL, T, 0.075, 0.071, atk ? [0.1, 1, -0.5] : [-0.35, 0, -1]); limb(s, shL, hEl, hHand, sleeve, skin);
    }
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
      // Eerst recht getekend (voorkant naar +y), daarna langs de onderarm gelegd. q = waar het midden van het schild tegen de arm ligt
      // (de grote aspis steunt op de elleboog, de andere hangen meer rond de vuist).
      const mid = asp || big ? 0.42 : 0.6; const q = lerp3(hEl, hHand, mid); const phi = Math.atan2(hHand[1] - hEl[1], hHand[0] - hEl[0]);
      const sx = q[0]; const sz = q[2] + (shape === 'tate' || shape === 'spara' ? 0.012 : 0.006); const gap = GB.up || armM ? 0.0175 : 0.0158; // dikte van de arm
      const iS = s.prims.length;
      const y0 = 0.0768; const ya = y0 - gap; // ya = de as van de onderarm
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
      // binnenkant: planken (brons of riet: leer), en de greep en de armriem
      const inner = wick || hop ? leather('#4a3018') : { k: 'timber', c: rgb('#7a5a36') };
      if (pts) flatShield(s, shieldOutline(shape, rw - 0.005, rz - 0.005).map(([a, b]) => [sx + a, sz + b]), y0 - 0.0022, 0.0024, inner); else s.hcyl('y', sx, sz, R - 0.005, y0 - 0.0022, y0 + 0.0005, inner);
      const ch = Math.cos(phi); const sh2 = Math.sin(phi); const loc = (w) => [sx + (w[0] - q[0]) * ch + (w[1] - q[1]) * sh2, ya, w[2]]; // punt op de arm, in de ruimte van het schild
      const g0 = loc(hHand); const lth = leather('#3a2414');
      s.cap([g0[0], ya, g0[2] - 0.0175], [g0[0], ya, g0[2] + 0.0175], 0.0044, lth); // greep in de vuist
      for (const e of [1, -1]) s.cap([g0[0], ya, g0[2] + e * 0.0175], [g0[0], y0 - 0.001, g0[2] + e * 0.0215], 0.0036, lth);
      const a0 = loc(lerp3(hEl, hHand, 0.16)); const a1 = loc(lerp3(hEl, hHand, 0.32)); s.rcone(a0, a1, 0.0182, 0.0176, leather('#6a4424')); // riem om de onderarm
      for (const e of [1, -1]) s.skin([{ a: [(a0[0] + a1[0]) / 2, ya + 0.004, a0[2] + e * 0.0155], b: [(a0[0] + a1[0]) / 2, y0 - 0.001, a0[2] + e * 0.021], ra: 0.0055, rb: 0.006, sc: [1, 1, 0.6] }], leather('#6a4424'), 0.002);
      // het schild (met greep en riem) langs de onderarm leggen; wie valt, krijgt het over zich
      if (phi) poseRange(s.prims, iS, s.prims.length, rotZ(phi), s.pt([q[0], ya, 0]), sub(s.pt([0, q[1] - ya, 0]), s.pt([0, 0, 0]))); else if (Math.abs(q[1] - ya) > 1e-4) poseRange(s.prims, iS, s.prims.length, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], sub(s.pt([0, q[1] - ya, 0]), s.pt([0, 0, 0])));
      const turn = die ? -1.45 * sm(dt / 0.7) : 0;
      if (turn) poseRange(s.prims, iS, s.prims.length, rotZ(turn), s.pt([0.0, 0.052, sz]));
    }
  } else if (L.weapon === 'bow' && atk) {
    // aanspannen en schieten: boog recht voor zich, de rechterhand haalt een pijl, legt aan, trekt en laat los
    const kit = L.kit || ''; const bl = kit.includes('L') ? 1.4 : 1;
    const hL = armTo(s, shL, W([0.15, 0.03, shZ + 0.015]), sleeve, skin, [-0.3, 0.8, -0.6]);
    // waar de hand echt uitkomt (de arm is niet altijd lang genoeg), terug in de wereld: daar zit de greep van de boog
    const B0 = add(mulV(upM, sub(hL, upC)), [step, 0, hipZ]);
    const fi = Math.floor(f); const dr = K(BOW_DRAW, f, false);
    const bend = 0.035 + dr * 0.03; const tx = -bend - 0.012 - dr * 0.012; // de uiteinden buigen naar de schutter toe
    const top = add(B0, [tx, 0, (0.13 - dr * 0.012) * bl]); const bot = add(B0, [tx, 0, -(0.13 - dr * 0.012) * bl]);
    const p = [top, add(B0, [-bend * 0.18, 0, 0.068 * bl]), B0, add(B0, [-bend * 0.18, 0, -0.068 * bl]), bot];
    const cw = (a, b, r, m) => s.cap(W(a), W(b), r, m); // een staafje dat in de wereld gericht is
    const bw = wood(kit.includes('L') ? '#4a2e18' : '#6b4523'); const rr = [0.0036, 0.0062, 0.007, 0.0062, 0.0036];
    for (let k = 0; k < 4; k++) s.rcone(W(p[k]), W(p[k + 1]), rr[k], rr[k + 1], bw);
    cw(add(B0, [0, 0, -0.015]), add(B0, [0, 0, 0.015]), 0.0082, leather('#3a2414')); // greep, in de vuist
    const nock = add(B0, [-0.047, -0.002, 0.004]);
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
      const dir = norm(lerp3([0.1, 0.3, 1], sub(add(B0, [0.0, -0.004, 0.0125]), R), f >= 3 ? 1 : (f - 2) * 0.8));
      const tip = add(R, mul(dir, 0.2));
      cw(add(R, mul(dir, -0.008)), tip, 0.0035, wood('#c9a26a'));
      cw(add(tip, mul(dir, -0.012)), add(tip, mul(dir, 0.012)), 0.006, fire ? plain('#ff8a1e', true) : metal('#9aa3ad'));
      cw(add(R, mul(dir, 0.0)), add(R, mul(dir, 0.035)), 0.007, plain('#d24a3a')); // veren
    }
    strap([0, 0.6, 0.8], [0, 0, hipZ + 0.088], 0.0046, armM ? 0.0105 : 0.0048, leather('#4a2e18')); // riem van de pijlkoker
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
    for (let k = 0; k < 4; k++) s.rcone(add(c, p[k]), add(c, p[k + 1]), [0.0036, 0.0062, 0.007, 0.0062][k], [0.0062, 0.007, 0.0062, 0.0036][k], wood(kit.includes('L') ? '#4a2e18' : '#6b4523'));
    s.cap(add(c, p[0]), add(c, p[4]), 0.002, plain('#eee6d0'));
    s.cap(add(c, [0.035, 0, -0.015]), add(c, [0.035, 0, 0.015]), 0.0082, leather('#3a2414')); // greep
    poseRange(s.prims, iB, s.prims.length, rotY(run ? 1.05 : 0.5), s.pt(add(c, [0.035, 0, 0])), sub(s.pt(hand), s.pt(add(c, [0.035, 0, 0]))));
    strap([0, 0.6, 0.8], [0, 0, hipZ + 0.088], 0.0046, armM ? 0.0105 : 0.0048, leather('#4a2e18')); // riem van de pijlkoker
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
  } else if (SPY.has(L.look)) { // de lantaarn hoog, om in het donker te zoeken
    const h = armTo(s, shL, [0.088, 0.078 + (walk ? sw * 0.004 : 0), shZ - 0.018], sleeve, skin, [-0.3, 0.7, -1]);
    lantern(s, h, { medjay: 'oil', kryptes: 'oil', shinobi: 'paper', bairu: 'oil', kingseye: 'brass', jinyiwei: 'silk', bostanci: 'brass', gestr: 'iron' }[L.look]);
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
    else if (talk && carry !== 'wood') armTo(s, shL, add(shL, KV(TALK_L, f)), sleeve, skin, [-0.4, 0.7, -0.6]);
    else arm(s, shL, leftAng, sleeve, skin, carry === 'wood' ? 0.2 : elb);
  }
  // rechts: wapen of gereedschap
  if (SPY.has(L.look)) {
    const hand = arm(s, shR, walk ? 0.5 + sw * 0.15 : 0.5, sleeve, skin, 0.85);
    if (L.look === 'medjay') pole(s, hand, [0.06, 0, 1], hand[2] - 0.02, 0.3);
    else if (L.look === 'kryptes') dagger(s, hand, 1.0, 0.105);
    else if (L.look === 'shinobi') { const d = norm([0.75, 0, 0.66]); s.cap(hand, add(hand, mul(d, 0.05)), 0.005, wood('#3a2a1e')); s.cap(add(hand, mul(d, -0.02)), hand, 0.005, wood('#3a2a1e')); const q = add(hand, mul(d, 0.05)); planeShield(s, [[-0.004, 0], [0.018, 0.012], [0.05, 0.0], [0.03, 0.02], [0.008, 0.026], [-0.006, 0.016]], q, norm([0.66, 0, -0.75]), d, [0, 1, 0], -0.0018, 0.0018, metal('#dfe5ec')); // sikkel met ketting
      const ch = (u) => [hand[0] - 0.008 + u * 0.05, hand[1] - 0.006 - Math.sin(u * Math.PI) * 0.006, hand[2] - 0.016 - Math.sin(u * Math.PI * 0.62) * 0.1]; for (let i = 0; i < 12; i++) { s.cap(ch(i / 12), ch((i + 0.7) / 12), 0.0026, metal(i % 2 ? '#aab1bb' : '#7d848d')); } s.ell(...ch(1.02), 0.0095, 0.0095, 0.0115, metal('#5c626a')); }
    else if (L.look === 'bairu') { // werpnet met loden gewichtjes, en een knots aan de riem
      const R = plain('#cdb98a'); const N = 7; const M = 8; const G = (i, j) => { const u = i / (N - 1) - 0.5; const v = j / (M - 1); const w = 0.018 + v * 0.085; return [hand[0] + 0.004 + u * w * 1.7 + v * 0.01, hand[1] - 0.006 - Math.cos(u * 5 + v) * 0.012 * v - v * 0.012, hand[2] - 0.002 - v * (0.15 - u * u * 0.09)]; };
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { if (i + 1 < N && j + 1 < M) { s.cap(G(i, j), G(i + 1, j + 1), 0.0013, R); s.cap(G(i + 1, j), G(i, j + 1), 0.0013, R); } if (j === M - 1) { const q = G(i, j); s.ell(q[0], q[1], q[2] - 0.003, 0.0042, 0.0042, 0.0055, metal('#7a7f88')); } }
      s.cap(add(hand, [0, 0, 0.008]), add(hand, [0, 0, -0.008]), 0.0085, plain('#b89f6a')); }
    else if (L.look === 'kingseye') { const x = hand[0] + 0.012; const y = hand[1]; s.cap([x - 0.01, y, 0.015], [x + 0.012, y, 0.6], 0.0058, wood('#5a3a1e')); s.cyl(x + 0.012, y, 0.0085, 0.588, 0.604, GOLD); const z = 0.62; const X = x + 0.013; s.skin([{ c: [X, y, z], r: [0.007, 0.036, 0.022] }], GOLD, 0.002); s.ell(X + 0.0055, y, z, 0.0045, 0.0265, 0.0145, plain('#f4efe2', true)); s.ell(X + 0.0085, y, z, 0.0035, 0.0118, 0.0122, plain('#1f8f8f', true)); s.ell(X + 0.0112, y, z, 0.002, 0.0056, 0.006, plain('#15110f', true)); s.cone(X, y, 0.006, z + 0.018, z + 0.04, GOLD); }
    else if (L.look === 'jinyiwei') { swordAt(s, hand, 0.62, '#e8edf2', true); low(s.cap([-0.006, -0.062, hipZ + 0.03], [-0.07, -0.07, hipZ - 0.08], 0.008, plain('#17151a', true))); }
    else if (L.look === 'bostanci') { const d = norm([0.42, 0, 1]); s.rcone(add(hand, mul(d, -0.06)), add(hand, mul(d, 0.17)), 0.0062, 0.0125, wood('#6b4523')); for (const q of [0.11, 0.14, 0.165]) s.cap(add(hand, mul(d, q - 0.003)), add(hand, mul(d, q + 0.003)), 0.0126, metal('#8a9099')); s.ell(...add(hand, mul(d, 0.176)), 0.0125, 0.0125, 0.0125, metal('#8a9099')); }
    else axeAt(s, hand, 0.45, 0.17, false);
  } else if (L.look === 'chukonu') {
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
    strap([0, 0.6, 0.8], [0, 0, hipZ + 0.088], 0.0042, 0.0032, leather('#4a2e18')); // riem met kruithoorn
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
    const hand = arm(s, shR, atk ? K(STAFF_ARM, f) : walk ? 0.45 + sw * 0.1 : 0.5, sleeve, skin, atk ? 0.35 : 0.9);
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
    if (die) poseRange(s.prims, iP, s.prims.length, rotX(1.2 * sm(dt)), s.pt(hand)); else if (atk) poseRange(s.prims, iP, s.prims.length, rotY(K(STAFF_ROT, f)), s.pt(hand)); else if (walk) poseRange(s.prims, iP, s.prims.length, rotY(sw * 0.06 - lean), s.pt(hand));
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
  } else if (L.look === 'mahout') { // haakstok om de olifant te sturen, de andere hand op de nek
    const h = arm(s, shR, 0.55, sleeve, skin, 1.0); const e = add(h, [0.075, 0, 0.06]); s.rcone(add(h, [-0.03, 0, -0.024]), e, 0.0046, 0.0042, wood('#5c3b1f'));
    s.skin([{ a: e, b: add(e, [0.022, 0, 0.017]), ra: 0.0044, rb: 0.0014 }, { a: e, b: add(e, [0.012, 0, -0.012]), ra: 0.0038, rb: 0.0032 }, { a: add(e, [0.012, 0, -0.012]), b: add(e, [0.003, 0, -0.021]), ra: 0.0032, rb: 0.0012 }], metal('#a3a9b0'), 0.002);
  } else if (L.push) armTo(s, shR, W([0.155, -0.045, L.push]), sleeve, skin, [-0.2, -0.7, -0.7]);
  else if (!seated || L.weapon !== 'bow') {
    if (die) armTo(s, shR, [0.02, -0.2, shZ + 0.05], sleeve, skin, [-0.5, -0.3, 0.3]);
    else if (talk) armTo(s, shR, add(shR, KV(TALK_R, f)), sleeve, skin, [-0.4, -0.7, -0.6]);
    else arm(s, shR, walk ? sw * swing1 : -0.02, sleeve, skin, walk ? elb : 0.3);
  }
  const fighter = shielded && L.weapon !== 'tool' && !L.barb;
  if (die && (fighter || L.look === 'berserker')) armTo(s, shR, [0.03, -0.19, shZ + 0.07], sleeve, skin, [-0.5, -0.3, 0.3]);
  // lading
  if (carry === 'wood') { // drie stammetjes met een touw errond
    for (const [dy, dz, l, r] of [[0.0, 0, 0.092, 0.0165], [0.031, 0.006, 0.084, 0.0155], [0.014, 0.029, 0.088, 0.0158]]) {
      s.hcyl('x', 0.063 + dy, shZ + 0.036 + dz, r, -l, l, { k: 'bark', c: rgb('#6e4a2a') });
      for (const e of [1, -1]) { s.hcyl('x', 0.063 + dy, shZ + 0.036 + dz, r * 0.86, e > 0 ? l : -l - 0.0012, e > 0 ? l + 0.0012 : -l, plain('#c99a62')); s.hcyl('x', 0.063 + dy, shZ + 0.036 + dz, r * 0.4, e > 0 ? l : -l - 0.0018, e > 0 ? l + 0.0018 : -l, plain('#a8743e')); }
      s.cap([l * 0.4, 0.063 + dy, shZ + 0.036 + dz + r * 0.7], [l * 0.52, 0.063 + dy + 0.004, shZ + 0.036 + dz + r * 1.45], 0.0042, { k: 'bark', c: rgb('#6e4a2a') }); // stomp van een tak
    }
    for (const x of [-0.048, 0.048]) s.skin([{ a: [x, 0.063, shZ + 0.036], b: [x, 0.094, shZ + 0.042], ra: 0.0178, rb: 0.0168 }, { a: [x, 0.077, shZ + 0.065], b: [x, 0.0785, shZ + 0.05], ra: 0.0172, rb: 0.0172 }], leather('#a88e5e'), 0.03, { clip: [[1, 0, 0, x + 0.0035], [-1, 0, 0, -x + 0.0035]], shadow: false });
  } else if (carry === 'stone') { boulder(s, [0.086, -0.004, hipZ + 0.088], [0.036, 0.043, 0.031], 3, '#9c978c'); boulder(s, [0.078, 0.018, hipZ + 0.121], [0.021, 0.022, 0.017], 8, '#aaa598'); boulder(s, [0.09, -0.022, hipZ + 0.118], [0.016, 0.017, 0.014], 5, '#8f8a80'); }
  else if (carry === 'gold') { s.ell(0.085, 0, hipZ + 0.085, 0.036, 0.045, 0.034, { k: 'cloth', c: rgb('#a07a46') }); for (const [dx, dy, dz] of [[0, 0, 0.032], [0.016, 0.014, 0.026], [-0.012, -0.014, 0.028], [0.012, -0.018, 0.024]]) s.ell(0.085 + dx, dy, hipZ + 0.09 + dz, 0.014, 0.014, 0.011, { k: 'gold' }); }
  else if (carry === 'food') { s.frustum(0.088, 0, 0.034, 0.048, hipZ + 0.012, hipZ + 0.05, { k: 'wicker', c: rgb('#b5864a') }, [0.85, 1.1, 1], true); for (const [dx, dy, c] of [[0.075, -0.024, '#d9483b'], [0.1, 0.018, '#e9b93a'], [0.09, -0.004, '#6ba33a'], [0.07, 0.022, '#d9483b'], [0.108, -0.02, '#e9b93a']]) s.ell(dx, dy, hipZ + 0.056, 0.014, 0.014, 0.013, plain(c)); }
  flushGarb(s); GB = GB0;
  // ---------- houding ----------
  // het hoofd blijft vooruit kijken; de romp helt, draait en wiegt rond de heupen; rok en gordel volgen de heupen
  const PR = s.prims; const n1 = PR.length;
  const nod = work ? 0.12 : talk ? K(TALK_NOD, f) : 0; const look = idle ? 0.1 + Math.sin(ph * TAU + 0.8) * 0.06 : aim ? 0 : 0;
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

// Paard met ruiter (het paard zelf: steed.js). Draf (walk): de diagonale paren samen. Galop (run): achterbenen kort na elkaar,
// dan de voorbenen, dan een zweefmoment; het lijf wiegt en de hals strekt zich mee. Vallen (die): op zijn zij, de ruiter ernaast.
export function horse(s, L, mode, f) {
  const run = mode === 'run'; const die = mode === 'die'; const dt = die ? Math.min(1, (f + 1) / 7.5) : 0;
  const i0 = s.prims.length;
  const h = steed(s, L, mode, f); const { bz, rock, bit } = h;
  if (die) fallOver(s, i0, s.prims.length, dt, L.span ? L.fallTo || 1 : 1, 0.1);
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

// schaap (ooi, ram of lam): zie critters3d.js
export const sheep = sheepScene;

// dezelfde scène, verschoven (om een figuur op een olifant te zetten)
export const at = (s, dx, dy, dz) => {
  const P = (a) => [a[0] + dx, a[1] + dy, a[2] + dz];
  return {
    get prims() { return s.prims; }, pt: (a) => s.pt(P(a)),
    skin: (parts, m, q, o = {}) => s.skin(mapSkin(parts, P, (v) => v), m, q, { ...o, clip: mapClip(o.clip, P, (v) => v) }),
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
const T_R = [0.053, 0.044, 0.036, 0.03, 0.025, 0.02];

export function elephant(s, L, mode, f) {
  const a = (f / 8) * TAU;
  const walk = mode === 'walk' || mode === 'run'; const atk = mode === 'atk'; const die = mode === 'die';
  const i0 = s.prims.length;
  const team = L.team || '#c0392b';
  const skin = { k: 'hide2', c: rgb('#7d766e') }; const skinD = { k: 'hide2', c: rgb('#645d56') };
  const bob = walk ? Math.abs(Math.sin(a * 2)) * 0.008 : 0;
  const bz = 0.5 + bob;
  // romp: ribben, hoge schouders, kruis, buik en de rand van de ruggengraat
  const trunk = [{ c: [0, 0, bz], r: [0.275, 0.148, 0.165] }, { c: [0.13, 0, bz + 0.03], r: [0.15, 0.144, 0.182] }, { c: [-0.175, 0, bz + 0.018], r: [0.142, 0.144, 0.165] }, { c: [0, 0, bz - 0.085], r: [0.215, 0.118, 0.085] }, { a: [0.14, 0, bz + 0.17], b: [-0.2, 0, bz + 0.13], ra: 0.05, rb: 0.045 }];
  // poten: zuilen met een knie, ronde voeten met teennagels; lopen in de volgorde links-achter, links-voor, rechts-achter, rechts-voor
  const legs = [];
  for (const [lx, side, ph, hind] of [[0.15, 1, 0.75, false], [0.15, -1, 0.25, false], [-0.17, 1, 0, true], [-0.17, -1, 0.5, true]]) {
    let [sw, lift] = walk ? legAt(a / TAU + ph, GAITS.plod) : [0, 0];
    let fx = lx + sw;
    if (atk && !hind && side === 1) { lift = K(E_STOMP, f); fx = lx + lift * 0.6; }
    const y = side * 0.09; const knee = [(lx + fx) / 2 + (hind ? 0.012 : 0.014), y, 0.24 + lift * 0.6]; const foot = [fx, y, 0.055 + lift];
    legs.push({ a: [lx - (hind ? 0.01 : 0), side * 0.082, bz - 0.03], b: knee, ra: hind ? 0.088 : 0.08, rb: 0.058, k: 0.035 }, { c: [knee[0] + 0.006, y, knee[2]], r: [0.058, 0.06, 0.05], k: 0.02 }, { a: knee, b: foot, ra: 0.056, rb: 0.062, k: 0.02 });
    s.skin([{ a: [foot[0], y, foot[2] + 0.02], b: [foot[0], y, foot[2] - 0.02], ra: 0.064, rb: 0.074 }], skinD, 0.01, { clip: [[0, 0, -1, -(foot[2] - 0.052)]] }); // brede voet
    for (const t of [-0.9, -0.45, 0, 0.45, 0.9]) s.ell(foot[0] + Math.cos(t) * 0.071, y + Math.sin(t) * 0.071, foot[2] - 0.036, 0.0095, 0.0125, 0.0125, plain('#cfc3ae')); // teennagels
    if (L.team) for (const [q, m] of [[0.04, GOLD], [0.052, cloth(team)], [0.064, GOLD]]) s.frustum(foot[0], y, 0.0665, 0.0655, foot[2] + q, foot[2] + q + 0.012, m, null, true); // enkelband
  }
  // staart met een pluim
  const tw = walk ? Math.sin(a) * 0.02 : mode === 'idle' ? Math.sin(a) * 0.012 : 0;
  s.skin([{ a: [-0.305, 0, bz + 0.08], b: [-0.345, tw * 0.4, bz - 0.06], ra: 0.021, rb: 0.012 }, { a: [-0.345, tw * 0.4, bz - 0.06], b: [-0.348, tw, bz - 0.17], ra: 0.012, rb: 0.008 }], skin, 0.012);
  s.skin([-0.006, 0.006, 0].map((y, i) => ({ a: [-0.348, tw + y * 0.6, bz - 0.165], b: [-0.35, tw + y * 1.4, bz - 0.215 - i * 0.006], ra: 0.0085, rb: 0.003 })), hairM('#2a2420'), 0.004);
  // kop: hoge schedel met twee bulten, slapen, wangen, kaak en een slurf die eruit groeit
  const hx = 0.34 + (atk ? K(E_HEAD_DX, f) : 0); const hz = bz + 0.12 + (atk ? K(E_HEAD_DZ, f) : walk ? Math.sin(a * 2) * 0.006 : Math.sin(a) * 0.003);
  const skull = [{ c: [hx - 0.01, 0, hz + 0.01], r: [0.105, 0.092, 0.118], k: 0.03 }, { c: [hx + 0.035, 0, hz - 0.045], r: [0.078, 0.076, 0.085], k: 0.03 }];
  for (const y of [1, -1]) skull.push({ c: [hx + 0.02, y * 0.042, hz + 0.082], r: [0.062, 0.046, 0.052], k: 0.022 }, { c: [hx + 0.05, y * 0.066, hz + 0.024], r: [0.03, 0.0175, 0.02], k: 0.012 }, { c: [hx + 0.08, y * 0.046, hz - 0.07], r: [0.038, 0.026, 0.034], k: 0.014 }, { a: [hx - 0.01, y * 0.066, hz + 0.0], b: [hx + 0.03, y * 0.062, hz - 0.07], ra: 0.03, rb: 0.026, k: 0.02 });
  const neck = [{ a: [0.18, 0, bz + 0.075], b: [hx - 0.03, 0, hz - 0.005], ra: 0.13, rb: 0.098, sc: [1, 0.92, 1], k: 0.04 }];
  // slurf: van hangend (met wat zwaai) tot opgerold omhoog
  const tu = atk ? K(E_TRUNK, f) : die ? 0.5 : 0; const base = [hx + 0.095, 0, hz - 0.03];
  const pts = T_HANG.map((ph, i) => { const t = i / (T_HANG.length - 1); const q = lerp3(ph, T_UP[i], tu); return [base[0] + q[0], base[1] + q[1] + (walk || mode === 'idle' ? Math.sin(a + 0.6) * 0.03 * t * t : 0), base[2] + q[2]]; });
  const slurf = []; for (let i = 0; i < pts.length - 1; i++) slurf.push({ a: pts[i], b: pts[i + 1], ra: T_R[i] * 1.04, rb: T_R[i + 1] * 1.02, k: 0.014 });
  const tip = pts[pts.length - 1]; const td = norm(sub(tip, pts[pts.length - 2]));
  slurf.push({ a: tip, b: add(add(tip, mul(td, 0.012)), [0.008, 0, 0.004]), ra: 0.019, rb: 0.01, k: 0.008 });
  slurf.push({ a: [hx + 0.06, 0, hz - 0.115], b: [hx + 0.108, 0, hz - 0.15], ra: 0.03, rb: 0.014, k: 0.018 }); // onderlip
  s.skin([...trunk, ...legs, ...neck, ...skull, ...slurf], skin, 0.035);
  s.oell(add(tip, mul(td, 0.012)), [td, [0, 1, 0], norm(cross(td, [0, 1, 0]))], [0.008, 0.009, 0.011], plain('#4a403c'));
  for (const y of [1, -1]) { // ogen met zware leden
    s.ell(hx + 0.067, y * 0.0795, hz + 0.02, 0.0088, 0.0052, 0.0075, plain('#7a5a2a', true)); s.ell(hx + 0.069, y * 0.0832, hz + 0.02, 0.0045, 0.003, 0.0055, plain('#0c0806', true));
    s.skin([{ a: [hx + 0.055, y * 0.0795, hz + 0.0285], b: [hx + 0.079, y * 0.078, hz + 0.0275], ra: 0.0052, rb: 0.0045 }, { a: [hx + 0.057, y * 0.0785, hz + 0.0115], b: [hx + 0.078, y * 0.0775, hz + 0.0115], ra: 0.0038, rb: 0.0034 }], skinD, 0.003);
  }
  // oren: grote, golvende flappen die bij het lopen flapperen
  const flap = walk ? Math.sin(a * 2) * 0.16 : atk ? 0.5 : Math.sin(a) * 0.05;
  for (const y of [1, -1]) {
    const U = norm([-0.72, y * (0.7 + flap), 0]); const W = norm([0.1, y * 0.1, -1]); const Nn = cross(U, W); const E = (u, w) => [hx - 0.004 + U[0] * u + W[0] * w, y * 0.086 + U[1] * u + W[1] * w, hz + 0.075 + W[2] * w]; const ax = [U, Nn, W]; const pink = rgb('#9a7f76');
    s.skin([{ c: E(0.052, 0.03), r: [0.058, 0.006, 0.054], ax, k: 0.02 }, { c: E(0.05, 0.082), r: [0.05, 0.006, 0.062], ax, k: 0.02 }, { c: E(0.036, 0.135), r: [0.03, 0.0055, 0.046], ax, k: 0.02 }, { a: E(0.004, -0.004), b: E(0.004, 0.075), ra: 0.017, rb: 0.012, k: 0.016 },
      { a: E(0.02, -0.022), b: E(0.082, -0.012), ra: 0.0088, rb: 0.0088, k: 0.008 }, { a: E(0.082, -0.012), b: E(0.108, 0.035), ra: 0.0088, rb: 0.0075, k: 0.008 }, { a: E(0.108, 0.035), b: E(0.094, 0.1), ra: 0.0075, rb: 0.006, k: 0.008 }, { c: E(0.05, 0.06), r: [0.032, 0.0068, 0.045], ax, k: 0.004, col: pink }], { k: 'hide2', c: rgb('#6c635d') }, 0.012, { kc: 0.0022 });
  }
  // kleed in de teamkleur over de rug, met een gouden zoom, patroon, franje en kwasten
  const box = (d) => [[1, 0, 0, 0.145 + d], [-1, 0, 0, 0.222 + d], [0, 0, -1, -(bz - 0.045 - d)]]; const cover = [...trunk, ...legs.filter((q, i) => i % 3 === 0)]; const O0 = s.pt([0, 0, 0]);
  s.skin(grow(cover, 0.006), GOLD, 0.035, { clip: box(0.012), shadow: false }); s.skin(grow(cover, 0.0085), { k: 'drape', c: rgb(team), c3: rgb('#d0a040'), cx: O0[0], cy: O0[1], z0: s.pt([0, 0, bz - 0.046])[2], w: 0.004, fold: 0.7 }, 0.035, { clip: box(0) });
  for (let i = 0; i < 12; i++) { const x = -0.222 + i * 0.0335; for (const y of [1, -1]) { const q = [x, y * 0.158, bz - 0.054]; s.rcone(q, [x, y * 0.16, bz - 0.079], 0.0046, 0.0062, GOLD); s.skin([{ a: [x, y * 0.16, bz - 0.078], b: [x, y * 0.162, bz - 0.1], ra: 0.006, rb: 0.0088 }], hairM(i % 2 ? shade(team, 0.05) : '#e0c890'), 0.003); } }
  for (const y of [1, -1]) for (const [r, m, d] of [[0.04, GOLD, 0], [0.031, cloth(shade(team, -0.4)), 0.003], [0.02, GOLD, 0.006], [0.0085, plain('#c0392b', true), 0.009]]) s.hcyl('y', 0.0, bz + 0.035, r, y > 0 ? 0.15 : -0.164 - d, y > 0 ? 0.164 + d : -0.15, m); // medaillon op de flank
  // voorhoofdskleed in de teamkleur dat in een punt naar de slurf loopt, met een gouden rand, een schijf en belletjes
  const fc = (d) => [[0, 0.93, -0.36, 0.93 * 0.012 - 0.36 * (hz - 0.06) + d], [0, -0.93, -0.36, 0.93 * 0.012 - 0.36 * (hz - 0.06) + d], [0, 0, 1, hz + 0.118 + d], [0, 1, 0, 0.056 + d], [0, -1, 0, 0.056 + d], [-1, 0, 0, -(hx + 0.012 - d)]]; const HD = [...skull, slurf[0]];
  s.skin(grow(HD, 0.0045), GOLD, 0.03, { clip: fc(0.007), shadow: false }); s.skin(grow(HD, 0.0065), cloth(team, { fold: 0.4 }), 0.03, { clip: fc(0), shadow: false });
  for (const [z, r] of [[0.07, 0.019], [0.028, 0.012]]) { const x = hx + (z > 0.05 ? 0.088 : 0.104); s.oell([x, 0, hz + z], [norm([1, 0, z > 0.05 ? 0.45 : 0.1]), [0, 1, 0], norm([z > 0.05 ? -0.45 : -0.1, 0, 1])], [0.006, r, r], GOLD); s.oell([x + 0.0045, 0, hz + z + 0.001], [norm([1, 0, 0.3]), [0, 1, 0], norm([-0.3, 0, 1])], [0.004, r * 0.5, r * 0.5], plain('#1f8f8f', true)); }
  // slagtanden (ivoor) die naar voren en omhoog buigen, met gouden banden en punten
  for (const side of [1, -1]) {
    const T = [[0.082, 0.046, -0.085], [0.14, 0.055, -0.128], [0.2, 0.061, -0.135], [0.25, 0.058, -0.105], [0.282, 0.05, -0.058]].map(([x, y, z]) => [hx + x, side * y, hz + z]); const r = [0.0195, 0.0178, 0.015, 0.0115, 0.0055];
    s.skin([0, 1, 2, 3].map((i) => ({ a: T[i], b: T[i + 1], ra: r[i], rb: r[i + 1], k: 0.008, col: rgb(i ? '#efe4c8' : '#d8c79f') })), plain('#efe4c8'), 0.008, { kc: 0.02 });
    s.rcone(lerp3(T[0], T[1], 0.3), lerp3(T[0], T[1], 0.6), 0.0225, 0.0215, GOLD); s.rcone(lerp3(T[3], T[4], 0.35), T[4], 0.0112, 0.0062, GOLD);
  }
  // zadelkleed en torentje (howdah) van hout met gouden boorden en kantelen
  const tx = -0.07; const z0 = bz + 0.19;
  s.skin([{ a: [tx + 0.09, 0, z0 - 0.02], b: [tx - 0.09, 0, z0 - 0.02], ra: 0.05, rb: 0.05, sc: [1, 2.6, 0.8] }], cloth(shade(team, -0.3)), 0.01); // kussen
  for (const x of [tx - 0.1, tx + 0.1]) for (const y of [1, -1]) s.cap([x, y * 0.112, z0 + 0.01], [x * 0.8, y * 0.158, bz + 0.0], 0.005, leather('#4a2e18')); // riemen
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
  person(P, { team, civ: 'persia', body: '#1f6f78', leg: '#c9a24a', hat: '#d8c49a', weapon: 'bow', skin: 2, kit: L.kit }, atk ? 'atk' : 'idle', atk || mode === 'idle' ? f : 0);
  // berijder (mahout) op de nek, met een stok
  person(at(s, 0.186, 0, 0), { body: '#c9a66b', leg: '#6b4a2b', skin: 3, look: 'mahout' }, 'idle', mode === 'idle' ? f : 0, bz + 0.158);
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
  const head = metal('#7a8189'); const horn = metal('#9a7a40');
  s.skin([{ a: [x1 - 0.02, 0, cz], b: [x1 + 0.02, 0, cz + 0.01], ra: 0.052, rb: 0.054 }, { c: [x1 + 0.035, 0, cz + 0.022], r: [0.05, 0.047, 0.048] }, { a: [x1 + 0.05, 0, cz + 0.006], b: [x1 + 0.125, 0, cz - 0.026], ra: 0.043, rb: 0.027, sc: [1, 0.9, 1] }, { c: [x1 + 0.137, 0, cz - 0.031], r: [0.024, 0.026, 0.023] }, { a: [x1 + 0.03, 0, cz - 0.03], b: [x1 + 0.11, 0, cz - 0.052], ra: 0.024, rb: 0.014 },
    ...[1, -1].map((y) => ({ a: [x1 + 0.055, y * 0.03, cz + 0.036], b: [x1 + 0.08, y * 0.025, cz + 0.02], ra: 0.012, rb: 0.009 }))], head, 0.016);
  s.cap([x1 + 0.14, -0.018, cz - 0.047], [x1 + 0.14, 0.018, cz - 0.047], 0.0035, plain('#24262a')); // bek
  for (const side of [1, -1]) {
    // gekrulde hoorns met ribbels: een spiraal naast de kop
    const H = []; for (let i = 0; i <= 11; i++) { const t = i / 11; const an = 1.9 + t * 5.0; const r = 0.058 * (1 - t * 0.52); H.push([x1 + 0.012 - Math.cos(an) * r * -1, side * (0.034 + t * 0.05), cz + 0.014 + Math.sin(an) * r]); }
    s.skin(H.slice(0, -1).map((q, i) => ({ a: q, b: H[i + 1], ra: 0.0235 * (1 - i * 0.07), rb: 0.0235 * (1 - (i + 1) * 0.07), k: 0.004 })), horn, 0.004);
    for (let i = 0; i < 10; i++) { const q = lerp3(H[i], H[i + 1], 0.5); const d = norm(sub(H[i + 1], H[i])); s.cap(sub(q, mul(d, 0.0012)), add(q, mul(d, 0.0012)), 0.0246 * (1 - (i + 0.5) * 0.07), metal('#6e5528')); }
    s.ell(x1 + 0.082, side * 0.0345, cz + 0.014, 0.0085, 0.006, 0.0075, plain('#e0a83a', true)); s.ell(x1 + 0.146, side * 0.011, cz - 0.022, 0.0052, 0.0045, 0.004, plain('#1a1c1f')); // oog en neusgat
  }
  // dak van natte huiden: steil, laag tot boven de wielen, met lappen, touwen en een nokbalk
  const hideM = { k: 'hides', c: rgb('#66492f') };
  s.gable(-0.35, -0.13, 0.35, 0.13, 0.285, 0.235, 'x', hideM, 0.05);
  s.cap([-0.39, 0, 0.523], [0.39, 0, 0.523], 0.018, timberD);
  for (const x of [-0.24, 0, 0.24]) for (const side of [1, -1]) s.cap([x, side * 0.18, 0.287], [x, 0, 0.527], 0.0055, plain('#a88e5e'));
  // huiden die opzij tot net boven de wielen hangen, met schilden in de teamkleur
  for (const side of [1, -1]) s.box(-0.36, side > 0 ? 0.165 : -0.175, 0.16, 0.36, side > 0 ? 0.175 : -0.165, 0.29, { k: 'hides', c: rgb('#573d28') });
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
  if (!L.noCrew) pushers(s, -0.5, 0.2, team, mode, f);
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
  const br = metal('#94692f', { sm: 1 }); const bd = metal('#b0853c', { sm: 1 });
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
  if (!L.noCrew) pushers(s, -0.54, 0.16, team, mode, f, 0.13);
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
  const coat = { k: 'coat', c: rgb('#a17642'), dap: 0.12 }; const lite = rgb('#b8915c'); const dk = rgb('#79542e');
  const coatL = { k: 'coat', c: lite }; const coatD = { k: 'coat', c: dk };
  const bob = walk ? Math.abs(Math.sin(a)) * 0.012 : 0;
  const bz = 0.5 + bob;
  // romp: borst, hoge schoft, ingetrokken buik, achterhand en de bult
  const body = [{ a: [0.09, 0, bz - 0.005], b: [-0.11, 0, bz + 0.012], ra: 0.1, rb: 0.086, sc: [1, 0.88, 1] }, { c: [0.13, 0, bz - 0.012], r: [0.078, 0.08, 0.108] }, { c: [-0.16, 0, bz + 0.006], r: [0.082, 0.072, 0.09] }, { c: [-0.005, 0, bz - 0.055], r: [0.13, 0.072, 0.052], col: lite },
    { c: [-0.015, 0, bz + 0.09], r: [0.1, 0.056, 0.095], k: 0.05 }, { a: [0.1, 0, bz + 0.075], b: [0.0, 0, bz + 0.15], ra: 0.03, rb: 0.035, k: 0.04 }, { c: [0.13, 0, bz - 0.112], r: [0.034, 0.034, 0.02], col: dk, k: 0.014 }]; // eeltkussen onder de borst
  for (const y of [1, -1]) body.push({ c: [0.125, y * 0.05, bz + 0.005], r: [0.045, 0.032, 0.085] }, { c: [-0.165, y * 0.042, bz - 0.02], r: [0.058, 0.036, 0.085] });
  const legs = [];
  // poten: voorpoot met een knobbelige knie, achterpoot met een sprong naar achter; brede platte voeten met twee tenen
  for (const [lx, side, ph, hind] of [[0.15, 1, 0, false], [-0.17, 1, 0, true], [0.15, -1, Math.PI, false], [-0.17, -1, Math.PI, true]]) {
    const [sw, lift] = walk ? legAt(f / 8 + ph / TAU + (hind ? 0 : 0.12), GAITS.pace) : [0, 0];
    const y = side * 0.05; const foot = [lx + sw - lift * 0.3, y, 0.02 + lift]; const fet = [foot[0] - 0.008, y, foot[2] + 0.036];
    if (hind) {
      const sti = [lx + 0.042 + sw * 0.18, side * 0.056, bz - 0.115 + lift * 0.3]; const hk = [lx - 0.034 + sw * 0.55 - lift * 0.3, y, 0.25 + lift * 0.75];
      legs.push({ a: [lx + 0.005, side * 0.045, bz - 0.02], b: sti, ra: 0.056, rb: 0.036, sc: [1, 0.72, 1], k: 0.03 }, { a: sti, b: hk, ra: 0.034, rb: 0.0145, sc: [1, 0.8, 1], k: 0.016 }, { c: hk, r: [0.0175, 0.0145, 0.02], k: 0.008, col: dk }, { a: hk, b: [hk[0] - 0.013, y, hk[2] + 0.016], ra: 0.009, rb: 0.006, k: 0.006 }, { a: hk, b: fet, ra: 0.0132, rb: 0.0112, k: 0.007, col: lite });
    } else {
      const el = [lx - 0.008 + sw * 0.15, side * 0.05, bz - 0.12]; const kn = [lx + 0.008 + sw * 0.55, y, 0.235 + lift * 0.8];
      legs.push({ a: [lx + 0.012, side * 0.046, bz - 0.04], b: el, ra: 0.05, rb: 0.037, sc: [1, 0.72, 1], k: 0.026 }, { a: el, b: kn, ra: 0.0315, rb: 0.0155, sc: [1, 0.85, 1], k: 0.014 }, { c: kn, r: [0.0185, 0.0172, 0.023], k: 0.008, col: dk }, { a: kn, b: fet, ra: 0.0128, rb: 0.011, k: 0.007, col: lite });
    }
    legs.push({ c: fet, r: [0.0145, 0.0135, 0.0145], k: 0.006, col: lite }, { a: fet, b: [foot[0] + 0.012, y, foot[2] + 0.002], ra: 0.0125, rb: 0.0165, k: 0.007, col: lite });
    for (const t of [1, -1]) { legs.push({ a: [foot[0] + 0.004, y + t * 0.0085, foot[2] - 0.006], b: [foot[0] + 0.032, y + t * 0.0105, foot[2] - 0.0085], ra: 0.0135, rb: 0.0115, sc: [1, 1, 0.8], k: 0.004, col: dk }); s.ell(foot[0] + 0.043, y + t * 0.0105, foot[2] - 0.0085, 0.0045, 0.0052, 0.0052, plain('#3a2a1c')); }
  }
  // hals: van de schoft eerst naar voren en omlaag, dan omhoog naar de kop
  const nod = (walk ? Math.sin(a * 2) * 0.012 : mode === 'idle' ? Math.sin(a) * 0.005 : 0) + (atk ? K(K_HEAD, f) : 0);
  const N = [[0.17, 0, bz + 0.012], [0.26, 0, bz - 0.022 + nod * 0.4], [0.335, 0, bz + 0.02 + nod * 0.6], [0.375, 0, bz + 0.115 + nod * 0.9], [0.388, 0, bz + 0.21 + nod]]; const NR = [0.074, 0.052, 0.043, 0.035, 0.03];
  const neckP = []; for (let i = 0; i < N.length - 1; i++) neckP.push({ a: N[i], b: N[i + 1], ra: NR[i], rb: NR[i + 1], sc: [1, 0.72, 1], k: 0.022 });
  // kop: lange snuit met een gespleten bovenlip en een hangende onderlip, zware wenkbrauwen, kleine oren
  const hx = 0.405; const hz = bz + 0.235 + nod;
  const headP = [{ c: [hx - 0.004, 0, hz + 0.004], r: [0.036, 0.0275, 0.032], k: 0.014 }, { a: [hx + 0.01, 0, hz - 0.002], b: [hx + 0.082, 0, hz - 0.026], ra: 0.0265, rb: 0.0185, sc: [1, 0.84, 1], k: 0.014 }, { c: [hx + 0.098, 0, hz - 0.028], r: [0.0195, 0.0185, 0.0165], k: 0.01, col: lite }, { a: [hx + 0.03, 0, hz - 0.032], b: [hx + 0.092, 0, hz - 0.051], ra: 0.014, rb: 0.0105, k: 0.01, col: lite }, { c: [hx + 0.102, 0, hz - 0.055], r: [0.0115, 0.0115, 0.0075], k: 0.006, col: dk }];
  for (const y of [1, -1]) headP.push({ c: [hx + 0.018, y * 0.0215, hz + 0.014], r: [0.0165, 0.0085, 0.009], k: 0.008 }, { c: [hx + 0.11, y * 0.0085, hz - 0.031], r: [0.0105, 0.0085, 0.0115], k: 0.005, col: lite }, { a: [hx - 0.026, y * 0.02, hz + 0.022], b: [hx - 0.038, y * 0.031, hz + 0.044], ra: 0.0095, rb: 0.0045, k: 0.006, col: dk });
  s.skin([...body, ...legs, ...neckP, ...headP], coat, 0.03, { kc: 0.011 });
  // lange haren: op de bult, onder de hals, op de kruin
  const tuft = [];
  for (let i = 0; i < 9; i++) { const t = i / 8; const k = Math.min(3, Math.floor(t * 4)); const q = lerp3(N[k], N[k + 1], t * 4 - k); const r = NR[k] + (NR[k + 1] - NR[k]) * (t * 4 - k); tuft.push({ a: [q[0] + (t > 0.5 ? r * 0.7 : 0), 0, q[2] - (t > 0.5 ? 0.005 : r * 0.8)], b: [q[0] + (t > 0.5 ? r * 0.85 : 0.004), 0, q[2] - (t > 0.5 ? 0.034 : r + 0.026)], ra: 0.013, rb: 0.0045 }); }
  s.skin(tuft, hairM('#7a5228'), 0.009); s.skin([0, 1, -1].map((y) => ({ a: [hx - 0.018, y * 0.008, hz + 0.03], b: [hx - 0.028, y * 0.014, hz + 0.044], ra: 0.0115, rb: 0.005 })), hairM('#7a5228'), 0.006);
  // staart met een pluim
  const tw = walk ? Math.sin(a) * 0.015 : 0;
  s.skin([{ a: [-0.232, 0, bz + 0.045], b: [-0.262, tw * 0.5, bz - 0.07], ra: 0.014, rb: 0.0085 }, { a: [-0.262, tw * 0.5, bz - 0.07], b: [-0.266, tw, bz - 0.14], ra: 0.0085, rb: 0.0065 }], coat, 0.008);
  s.skin([0, 1, -1].map((y) => ({ a: [-0.266, tw + y * 0.003, bz - 0.13], b: [-0.268, tw + y * 0.008, bz - 0.19], ra: 0.0085, rb: 0.0035 })), hairM('#4a3018'), 0.005);
  // kleed in de teamkleur over de bult, met een gouden zoom, een patroon en kwasten
  const box = (d) => [[1, 0, 0, 0.088 + d], [-1, 0, 0, 0.132 + d], [0, 0, -1, -(bz - 0.052 - d)]]; const O0 = s.pt([0, 0, 0]);
  s.skin(grow(body, 0.0045), GOLD, 0.03, { clip: box(0.009), shadow: false }); s.skin(grow(body, 0.0068), { k: 'drape', c: rgb(team), c3: rgb('#d0a040'), cx: O0[0], cy: O0[1], z0: s.pt([0, 0, bz - 0.053])[2], w: 0.004, fold: 0.7 }, 0.03, { clip: box(0) });
  for (let i = 0; i < 9; i++) { const x = -0.128 + i * 0.0262; for (const y of [1, -1]) { s.rcone([x, y * 0.091, bz - 0.06], [x, y * 0.092, bz - 0.078], 0.0036, 0.005, GOLD); s.skin([{ a: [x, y * 0.092, bz - 0.077], b: [x, y * 0.0935, bz - 0.096], ra: 0.0048, rb: 0.0072 }], hairM(i % 2 ? '#d9b04a' : shade(team, 0.05)), 0.003); } }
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
    const bag = { k: 'wool', c: rgb('#7c2a22'), c2: rgb('#d9b878'), sw: 0.0125, zs: true, fold: 0.6 }; const O = [-0.138, side * 0.098, bz + 0.062];
    s.skin([{ c: O, r: [0.04, 0.02, 0.036], k: 0.03 }, { c: add(O, [0, 0, -0.022]), r: [0.043, 0.023, 0.026], k: 0.02 }], bag, 0.02);
    s.skin(grow([{ c: O, r: [0.04, 0.02, 0.036], k: 0.03 }, { c: add(O, [0, 0, -0.022]), r: [0.043, 0.023, 0.026], k: 0.02 }], 0.0025), leather('#5a341a'), 0.02, { clip: [[0, 0, -1, -(O[2] + 0.01)]], shadow: false }); // klep
    for (const x of [-0.02, 0.02]) { s.cap(add(O, [x, side * 0.0225, 0.012]), add(O, [x, side * 0.0245, -0.012]), 0.0028, leather('#2e1d10')); s.ell(...add(O, [x, side * 0.026, -0.004]), 0.0034, 0.0022, 0.0034, GOLD); }
    for (let k = 0; k < 6; k++) s.rcone(add(O, [-0.035 + k * 0.014, side * 0.012, -0.044]), add(O, [-0.035 + k * 0.014, side * 0.013, -0.062]), 0.0034, 0.0048, cloth(k % 2 ? '#d9b878' : '#7c2a22'));
    s.cap([-0.13, side * 0.05, bz + 0.13], add(O, [0, side * -0.004, 0.03]), 0.0048, leather('#3a2414'));
  }
  for (const side of [1, -1]) {
    s.ell(hx + 0.0195, side * 0.0265, hz + 0.011, 0.0068, 0.0042, 0.0058, plain(DARK, true)); s.ell(hx + 0.018, side * 0.0302, hz + 0.0135, 0.0014, 0.0012, 0.0014, plain('#ffffff'));
    s.cap([hx + 0.008, side * 0.0275, hz + 0.0195], [hx + 0.0295, side * 0.0262, hz + 0.0165], 0.0034, hairM('#6a4420', [1, 0, 0])); // lange wimpers
    s.ell(hx + 0.1175, side * 0.0095, hz - 0.0215, 0.0032, 0.0028, 0.0042, plain('#2a1a10')); // neusgaten
  }
  // halster met kwastjes in de teamkleur, en een halsband met een bel
  const lth = leather('#3a2414');
  const strapH = (x, m, g = 0.003) => s.skin(grow(headP, g), m, 0.014, { clip: [[0.95, 0, -0.3, 0.95 * (hx + x + 0.0045) - 0.3 * hz], [-0.95, 0, 0.3, -(0.95 * (hx + x - 0.0045) - 0.3 * hz)]], shadow: false });
  strapH(0.062, cloth(team, { fold: 0.2 })); strapH(-0.006, cloth(team, { fold: 0.2 })); for (const side of [1, -1]) { s.cap([hx + 0.0, side * 0.031, hz - 0.006], [hx + 0.056, side * 0.0255, hz - 0.022], 0.0034, lth); s.skin([{ a: [hx + 0.056, side * 0.027, hz - 0.03], b: [hx + 0.056, side * 0.029, hz - 0.06], ra: 0.0052, rb: 0.0085 }], hairM(team), 0.004); s.ell(hx + 0.056, side * 0.0275, hz - 0.0235, 0.0055, 0.004, 0.0055, GOLD); }
  const cz = lerp3(N[2], N[3], 0.35); const cd = norm(sub(N[3], N[2])); s.skin(grow(neckP, 0.004), cloth(team), 0.022, { clip: [[...cd, dot(cd, cz) + 0.009], [...mul(cd, -1), -dot(cd, cz) + 0.009]], shadow: false }); for (const q of [0.0115, -0.0095]) s.skin(grow(neckP, 0.0048), GOLD, 0.022, { clip: [[...cd, dot(cd, cz) + q], [...mul(cd, -1), -dot(cd, cz) - q + 0.003]], shadow: false }); // halsband
  s.skin([{ c: [cz[0] + 0.044, 0, cz[2] - 0.028], r: [0.0115, 0.0115, 0.0135] }, { a: [cz[0] + 0.044, 0, cz[2] - 0.032], b: [cz[0] + 0.044, 0, cz[2] - 0.04], ra: 0.0125, rb: 0.0145 }], GOLD, 0.006); // bel
  // touw van de halster naar de hand van de ruiter
  s.cap([hx + 0.04, 0.03, hz - 0.035], [0.06, 0.05, sz0 + 0.12], 0.0028, plain('#7a5a34'));
  if (die) {
    const t = Math.min(1, (f + 1) / 7.5); fallOver(s, i0, s.prims.length, t, 1, 0.1); const q = sm(t * 1.15);
    person(at(s, -0.04 * q, -0.24 * q, 0.5 * (1 - q)), { team, body: '#d3bd92', leg: '#c9b184', weapon: 'spear', look: 'camel', skin: 2 }, 'die', f); return;
  }
  if (L.noRider) return; // pakdier van een karavaan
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
