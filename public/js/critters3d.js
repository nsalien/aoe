// Kleine dieren in 3D: watervogels op de meren, een steltloper aan de oever, een haas in het gras. Kijken naar +x, water of grond op z = 0.
// Ze worden gemaakt zoals de andere spullen (S3.getProp 'critter', render-worker.js) met de dunne rand van de figuren, zonder eigen schaduw
// (die tekent wildlife.js). Weinig beelden: een soort heeft 1 tot 5 houdingen, en links is op een gsm het spiegelbeeld van rechts.
import { rgb, Scene, yawScene } from './render3d.js';
import { legAt, GAITS } from './gaits.js';

const plain = (c, shiny = false) => ({ k: 'plain', c: rgb(c), shiny });
const coat = (c) => ({ k: 'coat', c: rgb(c) });
const P = (o) => (o.col ? { ...o, col: rgb(o.col) } : o);
const skin = (s, base, parts, k = 0.008, clip = null, kc = 0.005) => s.skin(parts.map((o) => P({ col: base, ...o })), coat(base), k, { kc, ...(clip ? { clip } : {}) });
const WATER = [[0, 0, -1, 0.001]]; // onder water zie je niets
const eye = (s, x, y, z, r = 0.0034, c = '#14100c') => { for (const g of [1, -1]) s.ell(x, g * y, z, r, r * 0.7, r, plain(c, true)); };

// ---------- eenden, zwanen (zwemmen, kopje onder) ----------
const DUCKS = [
  { body: '#cbc5b8', breast: '#6e4230', neck: '#1f5f40', head: '#1f5f40', ring: '#f2efe6', wing: '#8f8374', spec: '#3f5fb0', tail: '#ece8de', rump: '#23211f', beak: '#e2b534' }, // wilde eend, woerd
  { body: '#96734a', breast: '#8a6640', neck: '#a5835a', head: '#8a6a45', cap: '#5c4530', wing: '#7a5c3c', spec: '#3f5fb0', tail: '#a98a62', rump: '#8a6a45', beak: '#cf8a3a' }, // vrouwtje
  { body: '#ecd06a', breast: '#f0d878', neck: '#efd472', head: '#efd472', cap: '#8a6c3a', wing: '#c0a04c', tail: '#dcbc58', rump: '#d8b850', beak: '#c98a4a' }, // kuiken
  { body: '#c98a3e', breast: '#6b3050', neck: '#d2702c', head: '#f0e6d2', cap: '#2f6a50', ring: '#f2efe6', wing: '#4c6a8e', sail: '#e08a34', tail: '#8a7a62', rump: '#3a3430', beak: '#c8402e' }, // mandarijneend
  { body: '#c07834', breast: '#c8803a', neck: '#d6a064', head: '#e6c89a', ring: '#2a2420', wing: '#f0ece0', spec: '#2f6a50', tail: '#26221f', rump: '#26221f', beak: '#2a2624' }, // casarca (woestijnmeren)
];
function duck(s, c, pose) {
  if (pose === 1) { // kopje onder: de staart steekt omhoog, de poten spartelen
    skin(s, c.body, [{ a: [0.004, 0, 0], b: [-0.012, 0, 0.034], ra: 0.036, rb: 0.03, sc: [1, 1, 1] }, { a: [-0.014, 0, 0.044], b: [-0.02, 0, 0.082], ra: 0.021, rb: 0.007, sc: [1, 1.3, 1], col: c.tail }, { c: [-0.03, 0, 0.034], r: [0.014, 0.022, 0.02], col: c.rump }], 0.01, WATER);
    for (const g of [1, -1]) { s.oell([0.006, g * 0.022, 0.018], [[0.3, 0, 0.95], [0, 1, 0], [-0.95, 0, 0.3]], [0.034, 0.013, 0.022], coat(c.wing)); s.cap([0.012, g * 0.018, 0.024], [0.03, g * 0.026, 0.036], 0.0042, plain('#d9772e')); s.ell(0.037, g * 0.027, 0.036, 0.01, 0.008, 0.004, plain('#d9772e')); }
    return;
  }
  const lift = pose === 2 ? 0.008 : 0; // 2 = kop omhoog, kijkt rond
  skin(s, c.body, [
    { a: [-0.05, 0, 0.022], b: [0.028, 0, 0.019], ra: 0.034, rb: 0.035, sc: [1, 1.02, 0.92] },
    { c: [0.05, 0, 0.023], r: [0.029, 0.031, 0.029], col: c.breast },
    { a: [-0.074, 0, 0.034], b: [-0.104, 0, 0.049], ra: 0.017, rb: 0.006, sc: [1, 1.45, 0.8], col: c.tail }, { c: [-0.074, 0, 0.026], r: [0.02, 0.025, 0.019], col: c.rump },
    { a: [0.056, 0, 0.038], b: [0.066, 0, 0.074 + lift], ra: 0.0178, rb: 0.0142, col: c.neck },
    ...(c.ring ? [{ c: [0.0595, 0, 0.05], r: [0.0185, 0.0185, 0.0042], col: c.ring, k: 0.002 }] : []),
    { c: [0.073, 0, 0.087 + lift], r: [0.0215, 0.0168, 0.0172], col: c.head }, ...(c.cap ? [{ c: [0.068, 0, 0.096 + lift], r: [0.02, 0.0125, 0.0108], col: c.cap, k: 0.003 }] : []),
  ], 0.01, WATER);
  for (const g of [1, -1]) {
    s.oell([-0.022, g * 0.0285, 0.0375], [[1, 0, 0.1], [0, 1, g * 0.35], [-0.1, -g * 0.35, 1]], [0.052, 0.0125, 0.021], coat(c.wing));
    if (c.spec) s.oell([-0.036, g * 0.0372, 0.0335], [[1, 0, 0.12], [0, 1, 0], [-0.12, 0, 1]], [0.0145, 0.0052, 0.0058], plain(c.spec, true));
    if (c.sail) s.oell([-0.03, g * 0.021, 0.06], [[0.8, 0, 0.6], [0, 1, 0], [-0.6, 0, 0.8]], [0.018, 0.004, 0.017], plain(c.sail)); // oranje zeiltjes
  }
  s.rcone([0.089, 0, 0.083 + lift], [0.114, 0, 0.078 + lift], 0.0078, 0.0062, plain(c.beak, true), [1, 1.5, 0.62]); eye(s, 0.081, 0.0152, 0.092 + lift);
}
function swan(s, pose) {
  const w = '#f7f5ef';
  skin(s, w, [{ a: [-0.075, 0, 0.034], b: [0.05, 0, 0.032], ra: 0.05, rb: 0.052, sc: [1, 1.02, 0.95] }, { c: [0.082, 0, 0.038], r: [0.043, 0.045, 0.042] }, { a: [-0.11, 0, 0.054], b: [-0.155, 0, 0.078], ra: 0.024, rb: 0.008, sc: [1, 1.5, 0.8] }], 0.014, WATER);
  // hals in een S (rustig), of diep in het water (kopje onder)
  const N = pose === 1 ? [[0.1, 0.06], [0.15, 0.085], [0.18, 0.05], [0.185, -0.01]] : [[0.1, 0.06], [0.138, 0.112], [0.12, 0.17], [0.108, 0.215], [0.128, 0.244]];
  skin(s, w, N.slice(1).map((q, i) => ({ a: [N[i][0], 0, N[i][1]], b: [q[0], 0, q[1]], ra: 0.0205 - i * 0.0028, rb: 0.0205 - (i + 1) * 0.0028 })).concat(pose === 1 ? [] : [{ c: [0.138, 0, 0.246], r: [0.021, 0.0145, 0.0148] }]), 0.008, WATER);
  for (const g of [1, -1]) { // vleugels half opgezet, met een rij slagpennen
    s.oell([-0.03, g * 0.04, 0.073], [[1, 0, 0.18], [0, 1, g * 0.3], [-0.18, -g * 0.3, 1]], [0.085, 0.017, 0.037], coat('#fbfaf5'));
    for (let i = 0; i < 4; i++) s.oell([-0.066 - i * 0.017, g * (0.043 - i * 0.004), 0.083 + i * 0.005], [[1, 0, 0.3], [0, 1, 0], [-0.3, 0, 1]], [0.04, 0.009, 0.0145], coat(i % 2 ? '#eeebe1' : '#f8f6ef'));
  }
  if (pose !== 1) { s.rcone([0.152, 0, 0.243], [0.184, 0, 0.231], 0.0088, 0.0058, plain('#e2792c', true), [1, 1.25, 0.8]); s.ell(0.1555, 0, 0.2505, 0.0072, 0.0062, 0.0062, plain('#1c1814')); eye(s, 0.146, 0.0128, 0.249, 0.0036); }
}

// ---------- steltloper aan de oever: 0 = staat, 1 = sluipt met de kop naar voren, 2 = pikt een vis ----------
const WADERS = [
  { body: '#98a1a8', wing: '#838d96', tip: '#363d45', neck: '#e0ded6', head: '#e4e2da', cap: '#22262c', beak: '#dba53a', leg: '#8a7848', plume: true }, // blauwe reiger
  { body: '#f6f4ec', wing: '#f3f1e8', tip: '#201e1b', neck: '#262320', head: '#ece9e0', cap: '#c8342a', beak: '#8c8a72', leg: '#2c2a28', skirt: '#201e1b' }, // kraanvogel
  { body: '#f6f3ea', wing: '#f2efe4', tip: '#201e1b', neck: '#f6f3ea', head: '#f6f3ea', beak: '#d2442a', leg: '#d2442a', long: 1.25 }, // ooievaar
  { body: '#f3a9a7', wing: '#ee8588', tip: '#e2686f', neck: '#f5b8b4', head: '#f5bcb8', beak: '#efe2d0', hook: '#1f1b1a', leg: '#ea8c8c', tall: 1.16 }, // flamingo
  { body: '#f5f2e8', wing: '#f3f0e4', tip: '#24211d', neck: '#1f1c19', head: '#1f1c19', beak: '#1f1c19', leg: '#26221f', curve: true, skirt: '#24211d' }, // heilige ibis
];
function wader(s, c, pose) {
  const T = c.tall || 1; const bz = 0.17 * T + (pose === 2 ? -0.012 : 0); const tip = pose === 0 ? 0.012 : pose === 1 ? -0.006 : -0.03; // hoe hoog de borst t.o.v. de staart
  // poten: bij rust staat hij op één been
  const legs = pose === 0 ? [[0.004, 0.0]] : [[0.022, 0.014], [-0.022, -0.014]];
  for (const [x, y] of legs) { s.cap([0, y, bz - 0.016], [x * 0.3 - 0.007, y, bz * 0.5], 0.0052, plain(c.leg)); s.cap([x * 0.3 - 0.007, y, bz * 0.5], [x, y, 0.004], 0.0044, plain(c.leg)); s.ell(x * 0.3 - 0.007, y, bz * 0.5, 0.0072, 0.0064, 0.0072, plain(c.leg)); for (const [dx, dy] of [[0.024, 0.008], [0.026, -0.004], [-0.014, 0]]) s.cap([x, y, 0.004], [x + dx, y + dy, 0.003], 0.0028, plain(c.leg)); }
  if (pose === 0) { s.cap([0.004, 0.014, bz - 0.014], [0.034, 0.012, bz * 0.62], 0.005, plain(c.leg)); s.cap([0.034, 0.012, bz * 0.62], [0.008, 0.012, bz * 0.52], 0.0042, plain(c.leg)); }
  skin(s, c.body, [{ a: [-0.044, 0, bz - tip * 0.4], b: [0.034, 0, bz + tip], ra: 0.026, rb: 0.0275, sc: [1, 0.92, 1] }, { a: [-0.06, 0, bz - tip * 0.6 - 0.004], b: [-0.096, 0, bz - tip - 0.022], ra: 0.016, rb: 0.006, sc: [1, 1.2, 0.8], col: c.skirt || c.wing }], 0.01);
  for (const g of [1, -1]) { s.oell([-0.018, g * 0.0175, bz + 0.006], [[1, 0, tip * 6 + 0.12], [0, 1, 0], [-tip * 6 - 0.12, 0, 1]], [0.058, 0.0115, 0.022], coat(c.wing)); s.oell([-0.062, g * 0.0145, bz - 0.006 - tip * 0.6], [[1, 0, 0.32], [0, 1, 0], [-0.32, 0, 1]], [0.034, 0.0085, 0.0115], coat(c.tip)); }
  const z = bz + tip; const N = pose === 0 ? [[0.046, z + 0.012], [0.078, z + 0.052], [0.056, z + 0.092], [0.066, z + 0.122]] : pose === 1 ? [[0.046, z + 0.01], [0.086, z + 0.022], [0.112, z + 0.05], [0.142, z + 0.056]] : [[0.046, z + 0.004], [0.092, z - 0.006], [0.122, z - 0.05], [0.138, z - 0.084]];
  const h = N[N.length - 1];
  skin(s, c.neck, N.slice(1).map((q, i) => ({ a: [N[i][0], 0, N[i][1]], b: [q[0], 0, q[1]], ra: 0.0145 - i * 0.0024, rb: 0.0145 - (i + 1) * 0.0024 })).concat([{ c: [h[0] + 0.008, 0, h[1] + 0.004], r: [0.0165, 0.0108, 0.0112], col: c.head }], c.cap ? [{ c: [h[0] + 0.004, 0, h[1] + 0.0115], r: [0.015, 0.0082, 0.0062], col: c.cap, k: 0.002 }] : []), 0.006);
  if (c.plume && pose < 2) s.rcone([h[0] - 0.004, 0, h[1] + 0.011], [h[0] - 0.042, 0, h[1] - 0.004], 0.0038, 0.0015, plain(c.cap));
  const dn = pose === 2 ? 1.25 : pose === 1 ? 0.28 : 0.1; const L = 0.062 * (c.long || (c.hook ? 0.62 : 1)); const b0 = [h[0] + 0.02, 0, h[1] + 0.003]; const at = (q, x = 0) => [b0[0] + Math.cos(dn + x) * q, 0, b0[2] - Math.sin(dn + x) * q];
  if (c.curve) { s.rcone(b0, at(L * 0.55, 0.1), 0.0052, 0.004, plain(c.beak)); s.rcone(at(L * 0.55, 0.1), at(L * 1.05, 0.38), 0.004, 0.0022, plain(c.beak)); } else if (c.hook) { s.rcone(b0, at(L * 0.6, 0.15), 0.0068, 0.006, plain(c.beak)); s.rcone(at(L * 0.6, 0.15), at(L * 1.1, 0.6), 0.0062, 0.003, plain(c.hook)); } else s.rcone(b0, at(L), 0.0056, 0.002, plain(c.beak, true));
  eye(s, h[0] + 0.013, 0.0098, h[1] + 0.0065, 0.0028, c.neck === '#1f1c19' ? '#8a3a2a' : '#1a1612');
}

// ---------- haas: 0 = zit, 1 = knabbelt, 2 = kijkt rechtop, 3 = sprong gestrekt, 4 = sprong ineen ----------
const HARES = [{ c: '#96744c', back: '#7a5c3a', belly: '#efe6d4', ear: '#2a201a' }, { c: '#c6a474', back: '#ad8a5a', belly: '#f3ead8', ear: '#5c4632' }];
function hare(s, c, pose) {
  const ears = (x, z, lay) => skin(s, c.c, [1, -1].flatMap((g) => { const e = lay ? [x - 0.058, g * 0.013, z + 0.02] : [x - 0.018, g * 0.017, z + 0.064]; return [{ a: [x, g * 0.0075, z], b: e, ra: 0.0062, rb: 0.0068, sc: [1, 0.7, 1] }, { a: [e[0] * 0.75 + x * 0.25, e[1], e[2] * 0.75 + z * 0.25], b: [e[0] + (e[0] - x) * 0.12, e[1], e[2] + (e[2] - z) * 0.12], ra: 0.0058, rb: 0.0035, sc: [1, 0.7, 1], col: c.ear, k: 0.002 }]; }), 0.004);
  const head = (x, z, dn = 0.25) => { skin(s, c.c, [{ c: [x, 0, z], r: [0.0195, 0.0145, 0.0158] }, { a: [x + 0.008, 0, z - 0.003], b: [x + 0.025 * Math.cos(dn), 0, z - 0.025 * Math.sin(dn) - 0.002], ra: 0.0118, rb: 0.0078, col: c.c }, { c: [x + 0.014, 0, z - 0.0115], r: [0.0125, 0.0092, 0.0062], col: c.belly }], 0.006); s.ell(x + 0.0315 * Math.cos(dn), 0, z - 0.03 * Math.sin(dn) + 0.001, 0.0034, 0.0034, 0.0028, plain('#3a2620')); eye(s, x + 0.008, 0.0128, z + 0.0045, 0.0042); };
  const tail = (x, z) => { s.ell(x, 0, z, 0.0125, 0.0105, 0.0115, coat('#f6f2ea')); s.ell(x - 0.001, 0, z + 0.006, 0.0098, 0.0078, 0.0068, coat(c.ear)); };
  const foot = (x, y, z, l = 0.018) => s.ell(x, y, z + 0.0055, l, 0.0072, 0.0058, coat(c.belly));
  if (pose <= 2) {
    const up = pose === 2; const nib = pose === 1;
    skin(s, c.c, [{ c: [-0.028, 0, 0.036], r: [0.036, 0.0275, 0.035] }, up ? { a: [-0.016, 0, 0.05], b: [0.004, 0, 0.102], ra: 0.0255, rb: 0.0165 } : { a: [-0.012, 0, 0.044], b: [0.026, 0, nib ? 0.032 : 0.042], ra: 0.029, rb: 0.0205, col: c.back },
      { c: up ? [0.014, 0, 0.078] : [0.034, 0, nib ? 0.026 : 0.033], r: up ? [0.012, 0.012, 0.024] : [0.014, 0.0145, 0.0165], col: c.belly }, ...[1, -1].map((g) => ({ c: [-0.022, g * 0.021, 0.026], r: [0.027, 0.0115, 0.022] }))], 0.01);
    for (const g of [1, -1]) { foot(-0.004, g * 0.023, 0, 0.024); if (up) s.rcone([0.014, g * 0.011, 0.082], [0.027, g * 0.009, 0.062], 0.0062, 0.0048, coat(c.c)); else s.rcone([0.03, g * 0.0115, 0.03], [0.036, g * 0.0115, 0.006], 0.0072, 0.0056, coat(c.c)); }
    if (up) { head(0.014, 0.121, 0.1); ears(0.006, 0.132); } else if (nib) { head(0.057, 0.04, 0.75); ears(0.047, 0.052, false); } else { head(0.052, 0.068); ears(0.043, 0.08); }
    tail(-0.066, 0.03); return;
  }
  const far = pose === 3; const z = far ? 0.058 : 0.05;
  skin(s, c.c, far ? [{ a: [-0.05, 0, z], b: [0.044, 0, z + 0.006], ra: 0.0275, rb: 0.0205, sc: [1, 0.86, 1] }, { a: [-0.02, 0, z - 0.013], b: [0.03, 0, z - 0.008], ra: 0.014, rb: 0.011, col: c.belly }] : [{ a: [-0.034, 0, z - 0.004], b: [0.0, 0, z + 0.016], ra: 0.0295, rb: 0.026, sc: [1, 0.9, 1] }, { a: [0, 0, z + 0.016], b: [0.034, 0, z + 0.004], ra: 0.026, rb: 0.0195, sc: [1, 0.9, 1] }], 0.012);
  for (const g of [1, -1]) {
    if (far) { s.rcone([-0.052, g * 0.015, z - 0.006], [-0.088, g * 0.017, 0.034], 0.0165, 0.008, coat(c.c)); s.rcone([-0.088, g * 0.017, 0.034], [-0.128, g * 0.018, 0.03], 0.0075, 0.0055, coat(c.belly)); s.rcone([0.042, g * 0.0105, z - 0.006], [0.098, g * 0.0115, 0.034], 0.0092, 0.0055, coat(c.c)); }
    else { s.rcone([-0.034, g * 0.017, z - 0.01], [-0.008, g * 0.02, 0.022], 0.0185, 0.0085, coat(c.c)); s.rcone([-0.008, g * 0.02, 0.022], [0.03, g * 0.021, 0.01], 0.0078, 0.0056, coat(c.belly)); s.rcone([0.034, g * 0.0095, z - 0.006], [0.008, g * 0.0095, 0.014], 0.009, 0.0056, coat(c.c)); }
  }
  head(far ? 0.072 : 0.06, z + (far ? 0.018 : 0.02), 0.2); ears(far ? 0.062 : 0.05, z + (far ? 0.03 : 0.032), true); tail(far ? -0.08 : -0.066, z + 0.006);
}

// ---------- schapen (figuur 's', figmodels.js) ----------
// L.look = 'ram' (gekrulde hoorns, zwaarder) of 'lamb' (klein, hoog op de poten), anders een ooi; L.body = kleur van de wol, L.skin = kleur van kop en
// poten. mode: walk, graze (kop beneden, plukt en kauwt: 8 beelden), lie (ligt te herkauwen), idle (f = 2 of 6: kijkt opzij)
const mixc = (c, t, f) => c.map((v, i) => v + (t[i] - v) * f);
export function sheepScene(s, L, mode, f) {
  const lamb = L.look === 'lamb'; const ram = L.look === 'ram'; const B = lamb ? 0.6 : ram ? 1.07 : 1; const Hk = lamb ? 0.74 : ram ? 1.1 : 1;
  const wool = rgb(L.body || '#f1eadb'); const face = rgb(L.skin || '#4a4038'); const light = (face[0] + face[1] + face[2]) / 3 > 0.5;
  const walk = mode === 'walk' || mode === 'run'; const graze = mode === 'graze'; const lie = mode === 'lie'; const a = (f / 8) * Math.PI * 2;
  const hoofH = lamb ? 0.074 : 0.068; const bz = lie ? 0.064 * B : hoofH + 0.07 * B + (walk ? Math.abs(Math.sin(a)) * 0.006 : 0);
  const sk = { k: 'coat', c: face }; const fl = { k: 'curls', c: wool, f: lamb ? 1.35 : 1 };
  const legs = []; const puff = []; // broekjes van wol bovenaan de poten
  for (const [x0, side, ph, hind] of [[0.066, 1, 0, 0], [0.066, -1, 0.5, 0], [-0.074, 1, 0.5, 1], [-0.074, -1, 0, 1]]) {
    const lx = x0 * B; const y = side * 0.04 * B;
    if (lie) { // poten opgevouwen onder het lijf
      const e = [lx + (hind ? 0.05 : 0.044) * B, y + side * 0.03 * B, 0.012]; legs.push({ a: [lx, y + side * 0.012 * B, 0.026], b: e, ra: 0.016 * B, rb: 0.0095 * B, k: 0.005 }); s.frustum(e[0] + 0.006, e[1], 0.0068 * B, 0.0052 * B, 0.003, 0.02 * B, plain('#231a15'), [1.4, 0.9, 1], true); continue;
    }
    const [sw, lift] = walk ? legAt(f / 8 + ph, GAITS.amble) : [0, 0]; const w = 0.86 + B * 0.14; const ft = [lx + sw * (lamb ? 0.8 : 1), y, 0.02 + lift]; const kn = [lx + sw * 0.45 + (hind ? -0.012 : 0.005) * B, y, (hoofH + 0.02) * 0.62 + lift * 0.6];
    legs.push({ a: [lx, y, bz - 0.03 * B], b: kn, ra: 0.02 * B, rb: 0.0105 * w, k: 0.01 }, { c: kn, r: [0.0108 * w, 0.0102 * w, 0.0118 * w], k: 0.004 }, { a: kn, b: ft, ra: 0.009 * w, rb: 0.0072 * w, k: 0.005 }, { c: ft, r: [0.0088 * w, 0.0084 * w, 0.0082 * w], k: 0.004 });
    for (const t of [1, -1]) s.frustum(ft[0] + 0.004, y + t * 0.004 * w, 0.006 * w, 0.0048 * w, lift, lift + 0.0155, plain('#231a15'), [1.35, 0.85, 1], true); // gespleten hoef
    puff.push({ a: [lx, y * 1.04, bz - 0.03 * B], b: [lx + sw * 0.18, y, bz - 0.056 * B], ra: 0.027 * B, rb: 0.0165 * B, k: 0.012 });
  }
  s.skin(legs, sk, 0.006);
  // lijf: een ronde ton van wol, iets hoger aan de schoft en het kruis; een paar zachte bulten breken de omtrek
  const W = [{ a: [0.05 * B, 0, bz + 0.014 * B], b: [-0.062 * B, 0, bz + 0.015 * B], ra: 0.07 * B, rb: 0.074 * B, sc: [1, lie ? 1.12 : 0.96, 1] }, { c: [0.064 * B, 0, bz + 0.021 * B], r: [0.058 * B, 0.062 * B, 0.066 * B] }, { c: [-0.082 * B, 0, bz + 0.014 * B], r: [0.056 * B, 0.066 * B, 0.066 * B] }, { c: [-0.004 * B, 0, bz - 0.018 * B], r: [0.086 * B, 0.06 * B, 0.052 * B] }, ...puff];
  if (!lamb) for (let i = 0; i < 15; i++) { const x = (0.088 - (i / 14) * 0.196) * B; const an = 0.35 + (i * 2.39996) % 2.45; const R = 0.07 * B * Math.sqrt(Math.max(0.25, 1 - ((x / B + 0.006) / 0.15) ** 2)); W.push({ c: [x, Math.cos(an) * R * 0.92, bz + 0.015 * B + Math.sin(an) * R * 0.95], r: [0.022 * B, 0.02 * B, 0.017 * B], k: 0.032 }); }
  // kop: grazen (plukken: kop schuift en komt even omhoog), anders opgeheven; opzij kijken in idle 2 en 6
  const nib = graze ? [0, 0.5, 1, 0.6, 0, -0.5, -1, -0.4][f | 0] : 0; const yaw = mode === 'idle' ? (f === 2 ? 0.75 : f === 6 ? -0.75 : 0) : lie ? 0.35 : graze ? nib * 0.16 : 0;
  const hx = (graze ? 0.156 + (lamb ? 0.012 : 0) : lie ? 0.128 : 0.136) * B + nib * 0.003; const hz = graze ? 0.05 * Hk + Math.max(0, nib) * 0.004 : bz + (lamb ? 0.098 : 0.09) * B; const th = graze ? 1.08 : 0.42;
  const cy = Math.cos(yaw); const sy = Math.sin(yaw); const ct = Math.cos(th); const st = Math.sin(th); const D = [ct * cy, ct * sy, -st]; const S = [-sy, cy, 0]; const U = [st * cy, st * sy, ct]; const yh = sy * 0.012;
  const H = (x, y, z) => [hx + (D[0] * x + S[0] * y + U[0] * z) * Hk, yh + (D[1] * x + S[1] * y + U[1] * z) * Hk, hz + (D[2] * x + U[2] * z) * Hk]; const r = (v) => v * Hk;
  W.push({ a: [0.078 * B, 0, bz + 0.03 * B], b: H(-0.02, 0, -0.004), ra: 0.046 * B, rb: r(0.0285), k: 0.018 }, { c: H(-0.012, 0, 0.0185), r: [r(0.019), r(0.0205), r(0.0135)], k: 0.008 });
  const tw = graze || walk ? Math.sin(a * 2) * 0.008 : 0; W.push(lamb ? { a: [-0.128 * B, 0, bz + 0.03 * B], b: [-0.155 * B, tw, bz - 0.045 * B], ra: 0.013, rb: 0.0085, k: 0.01 } : { a: [-0.128 * B, 0, bz + 0.03 * B], b: [-0.146 * B, tw, bz - 0.02 * B], ra: 0.018 * B, rb: 0.013 * B, k: 0.012 });
  s.skin(W, fl, 0.014 * B);
  // schedel, neusrug, wangen, en een lichte snuit
  const muz = mixc(face, light ? [0.95, 0.78, 0.72] : [0.62, 0.52, 0.47], light ? 0.5 : 0.3);
  s.skin([{ c: H(0.0, 0, 0.002), r: [r(0.0235), r(0.0205), r(0.0225)] }, { a: H(0.004, 0, 0.002), b: H(0.04, 0, -0.002), ra: r(0.0195), rb: r(0.0125) }, { c: H(0.044, 0, -0.0035), r: [r(0.0125), r(0.0125), r(0.0112)], col: muz }, { c: H(0.01, 0, -0.0115), r: [r(0.02), r(0.0158), r(0.0125)] },
    { c: H(0.038, 0, -0.012 - (graze ? Math.abs(nib) * 0.0035 : 0)), r: [r(0.0112), r(0.0088), r(0.0052)], col: muz, k: 0.003 }], sk, r(0.008), { kc: 0.006 });
  for (const g of [1, -1]) {
    const lop = lamb ? 0.012 : 0.004; const e0 = H(-0.006, g * 0.018, 0.0085); const e1 = H(-0.013, g * 0.046, 0.0065 - lop); // oren opzij, iets hangend, roze vanbinnen
    s.rcone(e0, e1, r(0.0078), r(0.0045), sk, [1.25, 1, 0.75]); s.rcone(H(-0.002, g * 0.024, 0.0085), H(-0.0075, g * 0.041, 0.0065 - lop), r(0.0046), r(0.0028), plain(light ? '#e8b6a6' : '#8a6a62'), [1.2, 1, 0.75]);
    s.ell(...H(0.0145, g * 0.0168, 0.0085), r(0.0058), r(0.0058), r(0.0058), plain(light ? '#5a4632' : '#c9a552', true)); s.ell(...H(0.0168, g * 0.0194, 0.0088), r(0.0038), r(0.0038), r(0.0042), plain('#0d0906', true)); s.ell(...H(0.0172, g * 0.0205, 0.0112), r(0.0014), r(0.0014), r(0.0014), plain('#ffffff', true));
    s.ell(...H(0.0545, g * 0.0042, -0.0015), r(0.0022), r(0.0024), r(0.0018), plain(light ? '#8a5a50' : '#1c1310'));
    if (ram) { // hoorns: een krul naar achter, omlaag en weer naar voren, met groeiringen
      let p0 = H(-0.006, g * 0.012, 0.018); for (let i = 1; i <= 11; i++) { const q = i / 11; const an = 2.05 + q * 5.0; const R = 0.0285 - q * 0.0095; const p1 = H(-0.021 + Math.cos(an) * R * -1.02 - 0.009, g * (0.017 + q * 0.024), -0.004 + Math.sin(an) * R + 0.002); s.rcone(p0, p1, r(0.0118 - (i - 1) * 0.00075), r(0.0118 - i * 0.00075), plain(i % 2 ? '#cbb68c' : '#ab9468')); p0 = p1; }
    }
  }
}

// ---------- nummers ----------
// soort (0-4 eenden, 5 zwaan, 8-12 steltlopers, 16-17 hazen) x 64 + houding x 8 + richting (0-7, achtsten van een draai)
export const DUCK = { drake: 0, hen: 1, chick: 2, mandarin: 3, casarca: 4, swan: 5 };
export const WADER = { heron: 8, crane: 9, stork: 10, flamingo: 11, ibis: 12 };
export const HARE = 16;
export const critterV = (kind, pose, dir) => kind * 64 + pose * 8 + (dir & 7);
export function critterScene(v) {
  const s = new Scene(); const dir = v & 7; const pose = (v >> 3) & 7; const k = v >> 6;
  if (k === 5) swan(s, pose); else if (k < 5) duck(s, DUCKS[k], pose); else if (k < 16) wader(s, WADERS[(k - 8) % 5], pose); else hare(s, HARES[(k - 16) % 2], pose);
  return yawScene(s, (dir * Math.PI) / 4);
}
