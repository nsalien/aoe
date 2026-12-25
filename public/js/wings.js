// Alles wat vliegt, rechtstreeks getekend: vogels (van zwaluw tot zwaan), vleermuizen, vlinders en libellen. Geen bewaarde beelden: elk
// dier is een klein 3D-model van een paar vlakken, in de echte projectie van de kaart. Zo kijkt en helt het in elke richting, buigen de
// vleugels vloeiend door en kost het een gsm geen enkel 3D-beeld. Enkel tekenen; wat ze doen staat in wildlife.js.
import { SUN, SHADOW, ZPX } from './render3d.js';

const TAU = Math.PI * 2;
const VIEW = [0.6124, 0.6124, 0.5]; // richting naar de kijker (kijkhoek 30 graden)
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

// kleur met licht: 20 trappen per kleur, één keer als tekst gemaakt
const tones = new Map();
function tone(col, l) {
  let T = tones.get(col); if (!T) { const c = hex(col); T = Array.from({ length: 20 }, (_, i) => { const f = 0.42 + i * 0.04; const w = Math.max(0, f - 1) * 90; return `rgb(${c.map((v, k) => Math.round(Math.min(255, v * Math.min(f, 1.02) + w * [1, 0.94, 0.78][k]))).join()})`; }); tones.set(col, T); }
  return T[Math.max(0, Math.min(19, Math.round((l - 0.42) / 0.04)))];
}

// ---------- vogels ----------
// Maten in tegels (een mens is 0,46 hoog). li, lo = binnenste en buitenste deel van een vleugel; c, cw = hoe breed bij het lijf en bij de pols;
// xw = pols naar voren, xt = punt naar achter; bl, br = lijf; nl, nz = hals (naar voren, omhoog); hr = kop; bk = snavel; tl, tw = staart; lg = poten
// die achteraan uitsteken. hz = vleugelslagen per seconde, A = uitslag (radialen), glide = hoeveel hij zweeft (0..1).
const B = (o) => ({ c: 0.09, cw: 0.07, xw: 0.03, xt: -0.05, nl: 0.02, nz: 0.01, hr: 0.016, bk: 0.025, tl: 0.05, tw: 0.03, lg: 0, hz: 3, A: 0.62, glide: 0.2, v: 1.7, under: null, beak: '#3a3630', leg: '#3a3630', ...o });
export const BIRDS = {
  goose: B({ li: 0.1, lo: 0.15, c: 0.085, bl: 0.17, br: 0.03, nl: 0.085, nz: 0.006, hr: 0.015, bk: 0.022, tl: 0.045, tw: 0.026, hz: 3.1, body: '#9a8b78', wing: '#7c6e5e', tip: '#3f3833', neck: '#5a4b3e', head: '#4a3e34', beak: '#d98a3a', tail: '#e9e4da' }),
  swan: B({ li: 0.14, lo: 0.19, c: 0.11, cw: 0.085, bl: 0.21, br: 0.038, nl: 0.15, nz: 0.004, hr: 0.017, bk: 0.028, tl: 0.05, tw: 0.03, hz: 2.2, A: 0.55, body: '#f6f4ee', wing: '#f4f1e8', tip: '#e6e2d6', neck: '#f6f4ee', head: '#f6f4ee', beak: '#e08a34', tail: '#f2efe6', v: 1.8 }),
  crane: B({ li: 0.14, lo: 0.17, c: 0.095, cw: 0.085, bl: 0.15, br: 0.027, nl: 0.13, nz: 0.006, hr: 0.013, bk: 0.045, tl: 0.04, tw: 0.026, lg: 0.13, hz: 2.1, A: 0.55, body: '#f5f3ec', wing: '#f3f1ea', tip: '#26241f', neck: '#2a2724', head: '#c33a2c', beak: '#8a8a72', tail: '#f3f1ea', v: 1.6 }),
  stork: B({ li: 0.14, lo: 0.17, c: 0.1, cw: 0.085, bl: 0.14, br: 0.028, nl: 0.11, nz: 0.004, hr: 0.014, bk: 0.06, tl: 0.04, tw: 0.028, lg: 0.12, hz: 1.9, A: 0.5, glide: 0.45, body: '#f5f2ea', wing: '#f1eee4', tip: '#23211e', neck: '#f5f2ea', head: '#f5f2ea', beak: '#cf4326', leg: '#cf4326', tail: '#f5f2ea', v: 1.5 }),
  flamingo: B({ li: 0.12, lo: 0.13, c: 0.08, cw: 0.07, bl: 0.11, br: 0.024, nl: 0.16, nz: 0.01, hr: 0.013, bk: 0.03, tl: 0.03, tw: 0.022, lg: 0.17, hz: 3.4, A: 0.6, body: '#f2a5a4', wing: '#ee7f83', tip: '#2a2322', neck: '#f4b4b1', head: '#f4b4b1', beak: '#2c2624', leg: '#e88a8a', tail: '#f2a5a4', v: 1.6 }),
  ibis: B({ li: 0.11, lo: 0.13, c: 0.085, cw: 0.07, bl: 0.12, br: 0.026, nl: 0.08, nz: 0.0, hr: 0.013, bk: 0.055, tl: 0.035, tw: 0.026, lg: 0.05, hz: 3.4, A: 0.55, glide: 0.35, body: '#f3f0e6', wing: '#f1eee3', tip: '#d9d4c4', edge: '#1f1d1a', neck: '#1f1d1a', head: '#1f1d1a', beak: '#1f1d1a', tail: '#26231f' }),
  heron: B({ li: 0.14, lo: 0.15, c: 0.11, cw: 0.095, bl: 0.13, br: 0.027, nl: 0.045, nz: 0.012, hr: 0.015, bk: 0.05, tl: 0.035, tw: 0.026, lg: 0.12, hz: 1.9, A: 0.55, glide: 0.15, body: '#a3abb1', wing: '#939ca4', tip: '#3b434b', neck: '#dcdad2', head: '#dcdad2', beak: '#dba53a', tail: '#8b949b', leg: '#7a6a44', v: 1.3 }),
  eagle: B({ li: 0.17, lo: 0.2, c: 0.13, cw: 0.12, xw: 0.03, xt: -0.02, bl: 0.17, br: 0.036, nl: 0.02, hr: 0.02, bk: 0.022, tl: 0.09, tw: 0.055, hz: 1.7, A: 0.42, glide: 0.9, fingers: 5, body: '#5a3e26', wing: '#6a4a2c', tip: '#2c2018', neck: '#a87c3e', head: '#b98a48', beak: '#e0b040', tail: '#4a3422', v: 1.25 }),
  falcon: B({ li: 0.09, lo: 0.17, c: 0.075, cw: 0.06, xw: 0.05, xt: -0.11, bl: 0.13, br: 0.027, hr: 0.016, bk: 0.014, tl: 0.075, tw: 0.026, hz: 3.6, A: 0.5, glide: 0.75, body: '#cdbfa6', wing: '#5c6a78', tip: '#2b323a', neck: '#e8dfcc', head: '#3c4650', beak: '#e0b040', tail: '#6c7885', v: 1.7 }),
  kite: B({ li: 0.14, lo: 0.19, c: 0.1, cw: 0.09, xw: 0.045, xt: -0.07, bl: 0.14, br: 0.028, hr: 0.016, bk: 0.016, tl: 0.1, tw: 0.045, fork: 0.03, hz: 2, A: 0.45, glide: 0.85, fingers: 4, body: '#6d4a30', wing: '#74543a', tip: '#2d231c', neck: '#9a7a58', head: '#a58a6a', beak: '#d9b04a', tail: '#6a462c', v: 1.2 }),
  raven: B({ li: 0.11, lo: 0.13, c: 0.09, cw: 0.08, xw: 0.03, xt: -0.03, bl: 0.13, br: 0.028, hr: 0.018, bk: 0.028, tl: 0.07, tw: 0.035, hz: 2.8, A: 0.55, glide: 0.45, fingers: 4, body: '#23232b', wing: '#2a2b36', tip: '#15151b', neck: '#23232b', head: '#23232b', beak: '#15151a', tail: '#1d1d25', v: 1.35 }),
  gull: B({ li: 0.1, lo: 0.17, c: 0.065, cw: 0.055, xw: 0.04, xt: -0.08, bl: 0.12, br: 0.024, hr: 0.016, bk: 0.022, tl: 0.04, tw: 0.028, hz: 2.4, A: 0.5, glide: 0.55, body: '#f7f6f1', wing: '#b9c1c8', tip: '#33363a', neck: '#f7f6f1', head: '#f7f6f1', beak: '#e6b13a', tail: '#f7f6f1', under: '#eceae4', v: 1.3 }),
  pigeon: B({ li: 0.055, lo: 0.085, c: 0.055, cw: 0.045, xw: 0.02, xt: -0.045, bl: 0.085, br: 0.02, nl: 0.012, hr: 0.0125, bk: 0.011, tl: 0.045, tw: 0.024, hz: 6.4, A: 0.85, glide: 0.25, body: '#8b93a3', wing: '#a4acb9', tip: '#4c5361', neck: '#5d7a72', head: '#6d7686', beak: '#c9b8a8', tail: '#6d7686', leg: '#c86a5a', v: 1.7 }),
  dove: B({ li: 0.055, lo: 0.085, c: 0.055, cw: 0.045, xw: 0.02, xt: -0.045, bl: 0.085, br: 0.02, nl: 0.012, hr: 0.0125, bk: 0.011, tl: 0.05, tw: 0.03, hz: 6.4, A: 0.85, glide: 0.25, body: '#f4f1e9', wing: '#f7f5ef', tip: '#e0dccf', neck: '#f4f1e9', head: '#f4f1e9', beak: '#d9a08a', tail: '#f7f5ef', leg: '#c86a5a', v: 1.7 }),
  swallow: B({ li: 0.035, lo: 0.08, c: 0.034, cw: 0.028, xw: 0.022, xt: -0.065, bl: 0.062, br: 0.0125, nl: 0.006, hr: 0.0095, bk: 0.007, tl: 0.05, tw: 0.022, fork: 0.045, hz: 7, A: 0.7, glide: 0.5, body: '#22345a', wing: '#2a406c', tip: '#17202f', neck: '#22345a', head: '#22345a', beak: '#17171c', tail: '#1b2a48', under: '#e9dcc8', v: 2.3 }),
  bat: B({ li: 0.05, lo: 0.075, c: 0.065, cw: 0.06, xw: 0.03, xt: -0.03, bl: 0.055, br: 0.015, nl: 0.004, hr: 0.0135, bk: 0, tl: 0.008, tw: 0.008, hz: 8, A: 0.95, glide: 0.1, bat: true, body: '#5a4a44', wing: '#6b5750', tip: '#594842', neck: '#5a4a44', head: '#5a4a44', tail: '#5a4a44', v: 1.5 }),
};

// standen: X, Y = plaats van het lijf op het scherm (wereldpixels), k = schaal (1 = de stad: 64 pixels per tegel breed)
const P = { X: 0, Y: 0, k: 1, ca: 1, sa: 0, cb: 1, sb: 0, cp: 1, sp: 0, gz: 0, shade: false };
// een punt van het dier (x vooruit, y opzij, z omhoog) op het scherm; hellen (bank) rond de as van het lijf, stijgen of dalen (pitch)
function px(x, y, z) { const y1 = y * P.cb - z * P.sb; const z1 = y * P.sb + z * P.cb; const x1 = x * P.cp - z1 * P.sp; P.z = x * P.sp + z1 * P.cp; P.gx = P.ca * x1 - P.sa * y1; P.gy = P.sa * x1 + P.ca * y1; return P.shade ? P.X + ((P.gx - P.gy) * 32 + (P.z + P.gz) * ZPX * SHADOW[0]) * P.k : P.X + (P.gx - P.gy) * 32 * P.k; }
function py() { return P.shade ? P.Y + ((P.gx + P.gy) * 16 + (P.z + P.gz) * ZPX * SHADOW[1]) * P.k : P.Y + ((P.gx + P.gy) * 16 - P.z * ZPX) * P.k; }
function pose(X, Y, k, a, bank = 0, pitch = 0) { P.X = X; P.Y = Y; P.k = k; P.ca = Math.cos(a); P.sa = Math.sin(a); P.cb = Math.cos(bank); P.sb = Math.sin(bank); P.cp = Math.cos(pitch); P.sp = Math.sin(pitch); P.shade = false; }

// licht op een vlak met de normaal (0, ny, nz) van het dier; geeft [licht, zien we de bovenkant?]
let topSide = true;
function lit(ny, nz) {
  const y = ny * P.cb - nz * P.sb; const z = ny * P.sb + nz * P.cb; const wx = -P.sa * y; const wy = P.ca * y;
  topSide = wx * VIEW[0] + wy * VIEW[1] + z * VIEW[2] >= 0; const s = topSide ? 1 : -1;
  return 0.62 + 0.52 * Math.max(0, s * (wx * SUN[0] + wy * SUN[1] + z * SUN[2]));
}

// de stand van de vleugels: th1 = binnenste deel, th2 = buitenste deel (komt achteraan en vouwt bij het ophalen), fold = hoe ver de punt intrekt
const W = { a: 0, b: 0, f: 0 };
function beat(o, S) {
  const ph = o.ph || 0; const s = Math.sin(ph); const amp = S.A * (o.amp ?? 1); const hold = S.glide > 0.4 ? 0.16 : 0.1; // zweven: vleugels licht omhoog
  W.a = s * amp + hold; W.b = Math.sin(ph - 0.95) * amp * 1.25 + hold * 0.4 - 0.05; W.f = Math.max(0, Math.cos(ph)) * 0.32 * (o.amp ?? 1);
}

function wingPath(ctx, S, g) { // omtrek van een hele vleugel, kant g (1 of -1)
  const y0 = S.br * 0.55; const c1 = Math.cos(W.a); const s1 = Math.sin(W.a); const c2 = Math.cos(W.b); const s2 = Math.sin(W.b); const lo = S.lo * (1 - W.f);
  const sx = S.bl * 0.24; const wx = sx + S.xw; const wy = g * (y0 + S.li * c1); const wz = S.li * s1; const tx = wx + S.xt - S.lo * W.f * 0.35; const ty = wy + g * lo * c2; const tz = wz + lo * s2;
  const M = (x, y, z) => { const X = px(x, y, z); ctx.moveTo(X, py()); }; const L = (x, y, z) => { const X = px(x, y, z); ctx.lineTo(X, py()); };
  const Q = (x, y, z, x2, y2, z2) => { const X = px(x, y, z); const Y = py(); const U = px(x2, y2, z2); ctx.quadraticCurveTo(X, Y, U, py()); };
  M(sx, g * y0 * 0.6, 0.004); Q(sx + S.xw * 0.7, (g * y0 + wy) / 2, wz * 0.45, wx, wy, wz); Q(wx + S.xw * 0.35, wy + g * lo * 0.45 * c2, wz + lo * 0.45 * s2, tx, ty, tz);
  if (S.bat) { // vlieghuid: bogen tussen de vingers
    const m = 0.5; const mx = wx + S.xt * m - S.cw; const my = wy + g * lo * m * c2; const mz = wz + lo * m * s2; Q((tx + mx) / 2 + S.cw * 0.4, (ty + my) / 2, (tz + mz) / 2, mx, my, mz); Q((mx + wx - S.cw) / 2 + S.cw * 0.3, (my + wy) / 2, (mz + wz) / 2, wx - S.cw * 1.05, wy, wz); Q(sx - S.c * 0.55, (wy + g * y0) / 2, wz / 2, sx - S.c, g * y0 * 0.6, 0);
  } else if (S.fingers && P.k * P.zoom > 0.9) { // gespreide slagpennen aan de punt
    const n = S.fingers; for (let i = 1; i <= n; i++) { const e = i / n; const r = 1 - e * 0.42; const bx = tx - S.cw * 0.95 * e; L(bx + 0.012, wy + g * lo * c2 * (r - 0.2), wz + lo * s2 * (r - 0.2)); if (i < n) L(bx - 0.004, wy + g * lo * c2 * r, wz + lo * s2 * r); }
    L(wx - S.cw, wy, wz); Q(sx - S.c * 1.1, (wy + g * y0) / 2, wz / 2, sx - S.c, g * y0 * 0.6, 0);
  } else { Q(wx + S.xt * 0.55 - S.cw * 0.8, wy + g * lo * 0.55 * c2, wz + lo * 0.55 * s2, wx - S.cw, wy, wz); Q(sx - S.c * 1.12, (wy + g * y0) / 2, wz / 2, sx - S.c, g * y0 * 0.6, 0); }
  ctx.closePath();
  return [sx, wx, wy, wz, tx, ty, tz, c2, s2, lo, y0];
}
function wing(ctx, S, g) {
  ctx.beginPath(); const [sx, wx, wy, wz, tx, ty, tz, c2, s2, lo, y0] = wingPath(ctx, S, g);
  const l1 = lit(-g * Math.sin(W.a), Math.cos(W.a)); const t1 = topSide; const l2 = lit(-g * Math.sin(W.b), Math.cos(W.b)); const t2 = topSide;
  const U = S.under || S.wing; ctx.fillStyle = tone(t1 ? S.wing : U, t1 ? l1 : l1 * 0.86); ctx.fill();
  if (P.k * P.zoom < 0.55) return;
  const M = (x, y, z) => { const X = px(x, y, z); ctx.moveTo(X, py()); }; const L = (x, y, z) => { const X = px(x, y, z); ctx.lineTo(X, py()); };
  // de punt (handpennen) in een andere kleur
  if (!S.bat) {
    const f = S.fingers ? 0.3 : 0.42; ctx.save(); ctx.clip(); ctx.beginPath(); M(wx + S.xt * f + 0.05, wy + g * lo * f * c2, wz + lo * f * s2); L(tx + 0.06, ty + g * 0.03, tz); L(tx - S.cw * 1.4, ty, tz); L(wx - S.cw * 1.6, wy + g * lo * (f - 0.18) * c2, wz + lo * (f - 0.18) * s2); ctx.closePath(); ctx.fillStyle = tone(S.tip, t2 ? l2 : l2 * 0.9); ctx.fill();
    // achterrand (armpennen): iets donkerder, of zwart (ibis)
    ctx.beginPath(); M(sx - S.c * 0.62, g * y0, 0); L(wx - S.cw * 0.62, wy, wz); L(wx + S.xt * 0.5 - S.cw * 0.6, wy + g * lo * 0.5 * c2, wz + lo * 0.5 * s2); L(wx + S.xt - S.cw * 2, wy + g * lo * c2, wz + lo * s2); L(wx - S.cw * 1.6, wy, wz); L(sx - S.c * 1.7, g * y0, 0); ctx.closePath(); ctx.fillStyle = S.edge || 'rgba(30,22,16,0.2)'; ctx.fill(); ctx.restore();
  } else { ctx.strokeStyle = 'rgba(30,20,18,0.45)'; ctx.lineWidth = 0.35 * P.k; ctx.beginPath(); M(wx, wy, wz); L(wx + S.xt * 0.5 - S.cw, wy + g * lo * 0.5 * c2, wz + lo * 0.5 * s2); M(wx, wy, wz); L(wx - S.cw, wy, wz); ctx.stroke(); }
}

// Een vliegende vogel. o = { a: richting (radialen in tegels), ph: fase van de vleugelslag, amp: 0 = zweven .. 1 = klapwieken, bank, pitch,
// k: schaal, zoom: schermpixels per wereldpixel (voor de details), legs: poten uitgestrekt (landen) }
export function drawBird(ctx, X, Y, kind, o) {
  const S = BIRDS[kind]; const k = o.k || 1; P.zoom = o.zoom || 1; pose(X, Y, k, o.a, o.bank || 0, o.pitch || 0); beat(o, S);
  const far = Math.cos(o.a) - Math.sin(o.a) > 0 ? -1 : 1; // welke vleugel zit achteraan?
  const R = 35 * k; const line = (w, c, ...q) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i < q.length; i += 3) { const x = px(q[i], q[i + 1], q[i + 2]); if (i) ctx.lineTo(x, py()); else ctx.moveTo(x, py()); } ctx.stroke(); };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  wing(ctx, S, far);
  if (S.lg && !o.legs) line(0.55 * k, S.leg, -S.bl * 0.35, 0, -S.br * 0.4, -S.bl * 0.5 - S.lg, 0, -S.br * 0.2);
  else if (o.legs) line(0.5 * k, S.leg, 0, 0, -S.br * 0.6, 0.02, 0, -S.br * 0.6 - Math.max(0.035, S.lg * 0.8));
  // staart
  const l = 0.62 + 0.52 * Math.max(0, SUN[2]); const te = -S.bl * 0.46 - S.tl;
  ctx.beginPath(); let x = px(-S.bl * 0.36, S.br * 0.5, 0); ctx.moveTo(x, py()); x = px(te, S.tw, 0.004); ctx.lineTo(x, py()); x = px(te + (S.fork || -0.006), 0, 0.004); ctx.lineTo(x, py()); x = px(te, -S.tw, 0.004); ctx.lineTo(x, py()); x = px(-S.bl * 0.36, -S.br * 0.5, 0); ctx.lineTo(x, py()); ctx.closePath(); ctx.fillStyle = tone(S.tail, l); ctx.fill();
  // lijf, met licht van linksboven
  const x0 = px(-S.bl * 0.5, 0, 0); const y0 = py(); const x1 = px(S.bl * 0.5, 0, 0); const y1 = py(); const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2; const rot = Math.atan2(y1 - y0, x1 - x0); const len = Math.max(Math.hypot(x1 - x0, y1 - y0) / 2, S.br * R);
  ctx.fillStyle = tone(S.body, 0.78); ctx.beginPath(); ctx.ellipse(cx, cy, len, S.br * R, rot, 0, TAU); ctx.fill();
  ctx.fillStyle = tone(S.body, 1.08); ctx.beginPath(); ctx.ellipse(cx - 0.12 * S.br * R, cy - 0.3 * S.br * R, len * 0.86, S.br * R * 0.62, rot, 0, TAU); ctx.fill();
  // hals en kop
  const hx = S.bl * 0.42 + S.nl; const hz = S.nz + (o.head || 0); line(S.hr * 1.5 * R, tone(S.neck, 0.95), S.bl * 0.36, 0, 0, hx, 0, hz);
  if (S.bk) line(Math.max(0.35, S.hr * 0.62 * R), S.beak, hx + S.hr * 0.6, 0, hz, hx + S.hr + S.bk, 0, hz - 0.004);
  x = px(hx, 0, hz); ctx.fillStyle = tone(S.head, 1); ctx.beginPath(); ctx.arc(x, py(), S.hr * R, 0, TAU); ctx.fill();
  if (S.bat) for (const g of [-1, 1]) line(0.7 * k, S.head, hx - 0.002, g * 0.008, hz + 0.008, hx - 0.004, g * 0.013, hz + 0.028);
  wing(ctx, S, -far);
}

// De schaduw van een vogel op de grond: gx, gy = plek onder de vogel op het scherm, z = hoogte (tegels). De vleugels bewegen mee.
export function birdShadow(ctx, X, Y, kind, o, z, alpha) {
  const S = BIRDS[kind]; P.zoom = 0.5; pose(X, Y, o.k || 1, o.a, o.bank || 0, 0); P.shade = true; P.gz = z; beat(o, S);
  ctx.fillStyle = `rgba(16,24,10,${alpha.toFixed(3)})`; ctx.beginPath(); wingPath(ctx, S, 1); wingPath(ctx, S, -1);
  const w = S.br; let x = px(S.bl * 0.5 + S.nl, 0, 0); ctx.moveTo(x, py()); x = px(0, w, 0); ctx.lineTo(x, py()); x = px(-S.bl * 0.5 - S.tl, S.tw, 0); ctx.lineTo(x, py()); x = px(-S.bl * 0.5 - S.tl, -S.tw, 0); ctx.lineTo(x, py()); x = px(0, -w, 0); ctx.lineTo(x, py()); ctx.closePath();
  ctx.fill(); P.shade = false;
}

// Duif op de grond: pikken (peck 0..1), stappen (kopknikje: nod), kijkt naar a
export function drawPigeon(ctx, X, Y, kind, o) {
  const S = BIRDS[kind]; const k = o.k || 1; const R = 35 * k; pose(X, Y, k, o.a); const pk = o.peck || 0; const bz = 0.036;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(20,28,10,0.25)'; ctx.beginPath(); ctx.ellipse(X + 0.8 * k, Y + 0.2 * k, 2.3 * k, 1.05 * k, 0.1, 0, TAU); ctx.fill();
  ctx.strokeStyle = S.leg; ctx.lineWidth = 0.38 * k; ctx.beginPath(); for (const g of [-1, 1]) { let x = px(0.004, g * 0.009, bz - 0.01); ctx.moveTo(x, py()); x = px(0.006 + g * (o.step || 0) * 0.012, g * 0.009, 0); ctx.lineTo(x, py()); } ctx.stroke();
  const tilt = pk * 0.5; const b0 = [-0.036, bz + 0.004 + tilt * 0.03]; const b1 = [0.03, bz + 0.012 - tilt * 0.03]; const back = Math.cos(o.a) + Math.sin(o.a) < 0; // kijkt van ons weg
  const head = () => {
    const hx = 0.036 + (o.nod || 0) * 0.01 + pk * 0.016; const hz = bz + 0.036 - pk * 0.052; ctx.strokeStyle = tone(S.neck, 0.95); ctx.lineWidth = 0.62 * R * 0.032; ctx.beginPath(); let x = px(b1[0] - 0.006, 0, b1[1]); ctx.moveTo(x, py()); x = px(hx, 0, hz); ctx.lineTo(x, py()); ctx.stroke();
    ctx.strokeStyle = S.beak; ctx.lineWidth = 0.4 * k; ctx.beginPath(); x = px(hx + 0.006, 0, hz); ctx.moveTo(x, py()); x = px(hx + 0.02, 0, hz - 0.004 - pk * 0.008); ctx.lineTo(x, py()); ctx.stroke(); x = px(hx, 0, hz); ctx.fillStyle = tone(S.head, 1.02); ctx.beginPath(); ctx.arc(x, py(), S.hr * R * 0.92, 0, TAU); ctx.fill();
  };
  if (back) head();
  let x = px(b0[0] - 0.034, 0.012, b0[1] - 0.004); ctx.fillStyle = tone(S.tail, 0.86); ctx.beginPath(); ctx.moveTo(x, py()); x = px(b0[0], 0.014, b0[1]); ctx.lineTo(x, py()); x = px(b0[0], -0.014, b0[1]); ctx.lineTo(x, py()); x = px(b0[0] - 0.034, -0.012, b0[1] - 0.004); ctx.lineTo(x, py()); ctx.closePath(); ctx.fill();
  const xa = px(b0[0], 0, b0[1]); const ya = py(); const xb = px(b1[0], 0, b1[1]); const yb = py(); const rot = Math.atan2(yb - ya, xb - xa); const len = Math.max(Math.hypot(xb - xa, yb - ya) / 2 + S.br * R * 0.3, S.br * R);
  ctx.fillStyle = tone(S.body, 0.8); ctx.beginPath(); ctx.ellipse((xa + xb) / 2, (ya + yb) / 2, len, S.br * R * 0.98, rot, 0, TAU); ctx.fill();
  ctx.fillStyle = tone(S.wing, 1.04); ctx.beginPath(); ctx.ellipse((xa * 1.15 + xb * 0.85) / 2, (ya * 1.15 + yb * 0.85) / 2 - S.br * R * 0.28, len * 0.8, S.br * R * 0.6, rot, 0, TAU); ctx.fill();
  if (!back) head();
}

// Een zwerm spreeuwen: enkel haakjes, alle samen in één pad. list = [x, y, dx, slag (-1..1)] achter elkaar
export function drawSwarm(ctx, list, n, k, col) {
  ctx.strokeStyle = col; ctx.lineWidth = 0.85 * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
  for (let i = 0; i < n; i++) { const x = list[i * 4]; const y = list[i * 4 + 1]; const d = list[i * 4 + 2] * k; const f = list[i * 4 + 3] * 1.7 * k; ctx.moveTo(x - 2.1 * k - d, y - f); ctx.lineTo(x, y); ctx.lineTo(x + 2.1 * k - d, y - f); }
  ctx.stroke();
}

// ---------- vlinders ----------
// rand = donkere zoom, vlek = oogjes of strepen. Maten: spanwijdte ±0,13 tegel (veel groter dan echt, anders zie je ze niet)
export const MOTHS = [
  { a: '#f6f3e6', b: '#efeada', rim: '#b9b4a4', dot: '#4a4640', s: 1 }, // koolwitje
  { a: '#f4d84a', b: '#ecca3a', rim: '#c79a24', dot: '#e0762a', s: 1 }, // citroenvlinder
  { a: '#c8452a', b: '#b43a24', rim: '#2b211c', dot: '#f0c04a', eye: '#4f7fd0', s: 1.08 }, // dagpauwoog
  { a: '#5f93e6', b: '#4f82d8', rim: '#f2f2f0', dot: '#24427e', s: 0.82 }, // icarusblauwtje
  { a: '#e8852c', b: '#da7224', rim: '#241c18', dot: '#f6f0e4', s: 1.1 }, // distelvlinder
  { a: '#f3e59a', b: '#efdd86', rim: '#26221e', dot: '#3c68b8', eye: '#c8452a', tail: true, s: 1.22 }, // koninginnenpage
];
const FORE = [[0.012, 0.004], [0.05, 0.03], [0.052, 0.058], [0.022, 0.056], [-0.002, 0.03]]; const HIND = [[0.004, 0.004], [0.004, 0.036], [-0.024, 0.046], [-0.046, 0.032], [-0.034, 0.006]];
// open = hoek van de vleugels (0 = plat, 1,4 = dicht), z = hoogte boven (X, Y)
export function drawButterfly(ctx, X, Y, m, a, open, k = 1, zoom = 1) {
  const M = MOTHS[m]; const s = M.s * 1.12; pose(X, Y, k * s, a); const co = Math.cos(open); const si = Math.sin(open); const far = Math.cos(a) - Math.sin(a) > 0 ? -1 : 1;
  const side = (g) => {
    const l = lit(-g * si, co); const fine = k * zoom > 1.3; const f = topSide ? 1 : 0.84;
    const shape = (Q, q) => { ctx.beginPath(); for (let i = 0; i < Q.length; i++) { const u = (Q[i][0] - 0.01) * q + 0.01; const w = Q[i][1] * q + (1 - q) * 0.02; const x = px(u, g * w * co, w * si + 0.006); if (i) ctx.lineTo(x, py()); else ctx.moveTo(x, py()); } ctx.closePath(); };
    ctx.lineJoin = 'round'; ctx.lineWidth = 0.3 * k; for (const [Q, c] of [[HIND, M.b], [FORE, M.a]]) { shape(Q, 1); ctx.fillStyle = ctx.strokeStyle = tone(M.rim, l * f); ctx.fill(); ctx.stroke(); shape(Q, 0.84); ctx.fillStyle = tone(c, l * f + 0.1); ctx.fill(); }
    if (M.tail) { ctx.strokeStyle = tone(M.rim, l); ctx.lineWidth = 0.5 * k; ctx.beginPath(); let x = px(-0.044, g * 0.03 * co, 0.03 * si); ctx.moveTo(x, py()); x = px(-0.066, g * 0.032 * co, 0.032 * si); ctx.lineTo(x, py()); ctx.stroke(); }
    if (!fine) return;
    const dot = (u, w, r, c) => { const x = px(u, g * w * co, w * si + 0.007); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, py(), r * k, 0, TAU); ctx.fill(); };
    dot(0.034, 0.042, 0.42, M.dot); dot(0.018, 0.036, 0.3, M.dot); if (M.eye) { dot(-0.024, 0.026, 0.5, M.dot); dot(-0.024, 0.026, 0.28, M.eye); }
  };
  side(far); ctx.strokeStyle = '#2a211b'; ctx.lineCap = 'round'; ctx.lineWidth = 0.75 * k; ctx.beginPath(); let x = px(-0.03, 0, 0.006); ctx.moveTo(x, py()); x = px(0.026, 0, 0.009); ctx.lineTo(x, py()); ctx.stroke();
  if (k * zoom > 1.6) { ctx.lineWidth = 0.22 * k; ctx.beginPath(); for (const g of [-1, 1]) { x = px(0.026, 0, 0.009); ctx.moveTo(x, py()); x = px(0.05, g * 0.012, 0.022); ctx.lineTo(x, py()); } ctx.stroke(); }
  side(-far);
}

// ---------- libellen ----------
const DRAGON = [['#2f9fc4', '#8fe0f0'], ['#c8402e', '#f2a08a'], ['#3da35a', '#a8ecb4']];
export function drawDragonfly(ctx, X, Y, c, a, t, k = 1) {
  pose(X, Y, k, a); const [col, hi] = DRAGON[c % 3]; ctx.lineCap = 'round'; const f = Math.sin(t * 0.09 + c) * 0.5;
  // vier glazen vleugels: door het trillen zie je ze als waaiertjes
  for (const [u, q] of [[0.012, 0.35], [-0.004, -0.3]]) for (const g of [-1, 1]) for (const e of [f, -f]) {
    ctx.beginPath(); let x = px(u, g * 0.004, 0.006); ctx.moveTo(x, py()); x = px(u + q * 0.05 + 0.008, g * 0.034 * Math.cos(e), 0.034 * Math.sin(e)); let y = py(); let x2 = px(u + q * 0.06, g * 0.064 * Math.cos(e), 0.064 * Math.sin(e)); ctx.quadraticCurveTo(x, y, x2, py()); x = px(u + q * 0.05 - 0.012, g * 0.034 * Math.cos(e), 0.034 * Math.sin(e)); y = py(); x2 = px(u, g * 0.004, 0.006); ctx.quadraticCurveTo(x, y, x2, py()); ctx.fillStyle = 'rgba(226,242,248,0.4)'; ctx.fill();
  }
  const seg = (u0, u1, w, cc) => { ctx.strokeStyle = cc; ctx.lineWidth = w * k; ctx.beginPath(); let x = px(u0, 0, 0.005); ctx.moveTo(x, py()); x = px(u1, 0, 0.005); ctx.lineTo(x, py()); ctx.stroke(); };
  seg(-0.075, 0.0, 0.62, col); seg(-0.07, -0.02, 0.24, hi); seg(-0.004, 0.02, 1.15, col); seg(0.028, 0.029, 1.25, '#2c3a34');
}
