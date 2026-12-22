// Stadsmuren in 3D, per volk en per niveau, één beeld per tegel (models3d.js wallScene, sprite3d.js getWallTile).
//
// Naadloos: elk muurstuk kent zijn buren (p.m = [+x, +y, -x, -y]: 0 niets, 1 muur, 2 poort). De scène loopt voorbij de rand van
// de tegel gewoon door, maar het beeld toont enkel wat op de eigen tegel ligt (keepTile, render3d.js opts.keep). Zo kloppen
// schaduwen en randen aan de naad. Materialen met `per` herhalen zich precies per tegel, en alles wat zich langs de muur
// herhaalt (kantelen, pilasters, palen, tegels van een fries) komt een geheel aantal keer per tegel voor (R.rep).
//
// Een muur heeft een buiten- en een binnenkant (p.o = [kant van de muur langs x, kant van de muur langs y], +1 of -1):
// buiten een voet, een borstwering met kantelen en versiering, binnen de weergang (op hoogte h: daar staan de soldaten, zie
// siegeview.js) met een lage rand, trappen en nissen. In eigen assen: a = langs de muur, v = dwars erop (v > 0 = buiten).
//
// p = { civ, level, m, o, t: 0 | 1 (muurtoren) | 2 (hoektoren), v: 0..2 (afwisseling) }. Niveau 1-2 zijn lichte muren (hout, leem),
// vanaf 3 de volle muur. Nieuw volk of ander uitzicht: een functie { wall(R, L, v), tower(T, L), post(T, L) } in STYLE.
import { Scene, rgb } from './render3d.js';
import { K, M, batter, dome, plant } from './civkit.js';
import { vikingStyle } from './vikings3d.js';

export const wallH = (L) => (L >= 3 ? 16 + L * 2 : 15) / 39.19; // hoogte van de weergang (zelfde als wallHeight in town.js)
const towH = (L) => (L >= 3 ? 30 + L * 3 : 26) / 39.19;
const EXT = 0.46; // zo ver loopt de scène door voorbij de rand van de tegel
export const LEDGE = 10 / 39.19; // niveau 1-2: de houten richel achter de palen waar de verdedigers op staan

// materialen die zich per tegel herhalen
const per = (m, sv = 0) => ({ ...m, per: 1, sv });
const stone = (c, row = 0.08, n = 7) => ({ k: 'stone', c: rgb(c), row, bw: 1 / n });
const brick = (c, row = 0.04, n = 12) => ({ k: 'brick', c: rgb(c), row, bw: 1 / n, reg: 1 });
const plaster = (c, z0 = 0) => ({ k: 'plaster', c: rgb(c), z0, z1: 1 });
const wood = (c, n = 20) => ({ k: 'wood', c: rgb(c), bw: 1 / n });
const clap = (c, bh = 0.045, z0 = 0) => ({ k: 'clap', c: rgb(c), bh, z0 });
const pole = (c) => ({ k: 'bark', c: rgb(c) });
const plain = (c) => ({ k: 'plain', c: rgb(c) });
const tilew = (c) => ({ k: 'tilework', c: rgb(c), row: 0.035, bw: 1 / 14 });
const tiles = (c, n = 22) => ({ k: 'tiles', c: rgb(c), nomoss: true, tw: 1 / n });
const kawara = (c, n = 18) => ({ k: 'kawara', c: rgb(c), tw: 1 / n });
const gold = () => K.mat.gold();
const iron = (c = '#3b3a3c') => K.mat.metal(c);
const cloth = (c, c2 = null) => K.mat.cloth(c, c2);
const dark = () => plain('#17130f');
const frieze = (pat, z0, z1, n, c, c2, c3, o = {}) => ({ k: 'frieze', pat, z0, z1, n, c: rgb(c), c2: rgb(c2), c3: c3 ? rgb(c3) : null, per: 1, ...o });

// een recht stuk muur (of een arm van een hoek) van a0 tot a1
function run(s, ax, out, a0, a1, sv) {
  const X = ax === 'x';
  const xy = (a, v) => (X ? [a, out * v] : [out * v, a]);
  const R = {
    s, ax, out, a0, a1, xy, sv, near: out > 0, // near = je ziet de buitenkant (de muur ligt aan de kant van de kijker)
    B(a, v, z0, b, w, z1, m) { const [x0, y0] = xy(a, v); const [x1, y1] = xy(b, w); return s.box(Math.min(x0, x1), Math.min(y0, y1), z0, Math.max(x0, x1), Math.max(y0, y1), z1, m); },
    // over de hele lengte
    L(v, z0, w, z1, m) { return R.B(a0, v, z0, a1, w, z1, m); },
    // doorsnede: convexe veelhoek [[v, z], ...] tegen de klok in (v naar rechts, z omhoog), van a tot b (anders de hele lengte)
    P(pts, m, a = a0, b = a1) {
      const pl = X ? [[-1, 0, 0, -a], [1, 0, 0, b]] : [[0, -1, 0, -a], [0, 1, 0, b]];
      let v0 = 9; let v1 = -9; let z0 = 9; let z1 = -9;
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length]; const nv = q[1] - p[1]; const nz = p[0] - q[0];
        pl.push(X ? [0, out * nv, nz, nv * p[0] + nz * p[1]] : [out * nv, 0, nz, nv * p[0] + nz * p[1]]);
        v0 = Math.min(v0, p[0]); v1 = Math.max(v1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]);
      });
      const c0 = Math.min(out * v0, out * v1); const c1 = Math.max(out * v0, out * v1);
      return s.poly(pl, X ? [a, c0, z0, b, c1, z1] : [c0, a, z0, c1, b, z1], m);
    },
    // n keer per tegel: f(a, k); off schuift de reeks op (0 = symmetrisch rond het midden)
    rep(n, f, off = 0, w = 0) { for (let k = Math.ceil((a0 - 1) * n); k < (a1 + 1) * n; k++) { const a = (k + 0.5) / n - 0.5 + off / n; if (a - w >= a0 && a + w <= a1) f(a, ((k % n) + n) % n); } },
    cyl: (a, v, r, z0, z1, m) => { const [x, y] = xy(a, v); return s.cyl(x, y, r, z0, z1, m); },
    cone: (a, v, r, z0, z1, m) => { const [x, y] = xy(a, v); return s.cone(x, y, r, z0, z1, m); },
    ell: (a, v, z, ra, rv, rz, m, zm) => { const [x, y] = xy(a, v); return s.ell(x, y, z, X ? ra : rv, X ? rv : ra, rz, m, zm); },
    cap: (a, v, z, b, w, z1, r, m) => s.cap([...xy(a, v), z], [...xy(b, w), z1], r, m),
    hcyl: (v, z, r, a, b, m) => s.hcyl(ax, out * v, z, r, a, b, m),
    // liggend rond ding dwars door de muur (balkkop, regenpijp, schild)
    peg: (a, z, r, v0, v1, m) => s.hcyl(X ? 'y' : 'x', a, z, r, Math.min(out * v0, out * v1), Math.max(out * v0, out * v1), m),
    mid: a0 <= -0.5 && a1 >= 0.5, // een volledig stuk (geen arm van een hoek)
  };
  return R;
}

// ---------- gedeelde bouwstenen ----------
// weergang: vloer (plavuizen of planken) en een lage rand binnen
function walk(R, H, m, v0 = -0.13, v1 = 0.11, rim = null) {
  R.L(v0, H - 0.02, v1, H, per(m));
  if (rim) R.L(v0 - 0.012, H - 0.035, v0 + 0.022, H + 0.028, per(rim));
}
// ladder tegen de binnenkant
function ladder(R, a, H, v = -0.13, c = '#8a6238') {
  for (const d of [-0.035, 0.035]) R.cap(a + d, v - 0.11, 0, a + d, v - 0.012, H + 0.06, 0.008, pole(c));
  for (let k = 1; k <= 7; k++) { const f = k / 8; R.cap(a - 0.035, v - 0.11 + 0.098 * f, (H + 0.06) * f, a + 0.035, v - 0.11 + 0.098 * f, (H + 0.06) * f, 0.006, pole('#a07846')); }
}
// stenen trap langs de binnenkant omhoog (n treden)
function stairs(R, a, H, m, v0 = -0.13, len = 0.56, n = 7) {
  for (let k = 0; k < n; k++) R.B(a - len / 2 + (k * len) / n, v0 - 0.1, 0, a + len / 2, v0 + 0.01, (H * (k + 1)) / n, m);
}
// rij blinde boogjes op een vlak: nis met een ronde of spitse top (v = vlak, sg = +1 buiten, -1 binnen)
function niches(R, n, v, z0, z1, w, m, back, sg = -1) {
  R.rep(n, (a) => {
    const v0 = Math.min(v, v + sg * 0.004); const v1 = Math.max(v, v + sg * 0.004);
    R.B(a - w, v0, z0, a + w, v1, z1 - w * 0.9, back); R.ell(a, v, z1 - w * 0.95, w, 0.005, w * 1.05, back, z1 - w * 0.95);
  }, 0, w);
}
// struikje en gras tegen de voet (enkel hier en daar)
function weeds(R, a, v, k = 1) { const [x, y] = R.xy(a, v); plant.bush(R.s, x, y, 0.035 * k, '#5a7437'); const [x2, y2] = R.xy(a + 0.07, v * 0.98); plant.bush(R.s, x2, y2, 0.02 * k, '#6b7f3c'); }
function flame(s, x, y, z, k = 1) {
  s.rcone([x, y, z], [x, y, z + 0.075 * k], 0.02 * k, 0.003 * k, plain('#ff7a1a')); s.rcone([x + 0.006 * k, y + 0.008 * k, z], [x + 0.006 * k, y + 0.008 * k, z + 0.045 * k], 0.013 * k, 0.003 * k, plain('#ffd65a'));
}
// fakkel aan een muurtoren: beugel op +y en +x (de kanten die je ziet); geeft de plaats voor de gloed 's nachts
function torches(T, r, z) {
  const s = T.s; const out = [];
  for (const [dx, dy] of [[0, 1], [1, 0]]) {
    const x = dx * (r + 0.05) + dy * 0.07; const y = dy * (r + 0.05) + dx * 0.07;
    s.cap([x - dx * 0.05, y - dy * 0.05, z - 0.03], [x, y, z], 0.007, iron()); s.cyl(x, y, 0.014, z, z + 0.025, iron('#2c2a2a')); flame(s, x, y, z + 0.02, 0.9);
    out.push([x, y, z + 0.05]);
  }
  return out;
}
// kantelen rondom een vierkante toren (halve maat r) op hoogte z: f(x, y, ax) tekent er een
function crown(r, n, f) { for (let k = 0; k < n; k++) { const a = -r + ((k + 0.5) * 2 * r) / n; f(a, r, 'x'); f(a, -r, 'x'); if (k > 0 && k < n - 1) { f(r, a, 'y'); f(-r, a, 'y'); } } }
const quad = (f) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f(a, b); };

export const STYLE = {};
// dezelfde materialen voor de poorten (civwalls.js)
export const mt = { stone, brick, plaster, wood, clap, plain, tilew, tiles, gold, dark, frieze, batter };

// ---------- Europees (volk onbekend, of een seizoen zonder eigen uitzicht) ----------
function palisade(R, L, v, c = ['#8a6238', '#7d5833', '#946b40'], H = wallH(1)) {
  const n = 11;
  R.rep(n, (a, k) => { const hh = H + 0.045 + ((k * 7) % 4) * 0.012; const r = 0.044 - ((k * 3) % 3) * 0.002; R.cyl(a, 0.05, r, 0, hh, pole(c[k % 3])); R.cone(a, 0.05, r, hh, hh + 0.07, plain('#c39a62')); });
  for (const z of [H * 0.32, H * 0.82]) { R.hcyl(0, z, 0.018, R.a0, R.a1, pole('#6b4a2c')); }
  // richel achter de palen
  R.L(-0.14, LEDGE - 0.02, 0.01, LEDGE, per(wood('#9a6f40', 14)));
  R.rep(2, (a) => { R.cyl(a, -0.12, 0.016, 0, LEDGE - 0.02, pole('#6b4a2c')); R.cap(a, -0.12, 0.06, a, 0, LEDGE - 0.03, 0.011, pole('#6b4a2c')); }, 0.5);
  if (v === 1) ladder(R, 0.1, LEDGE, -0.13);
  if (v === 2) { weeds(R, -0.12, 0.13); R.cap(0.18, 0.11, 0, 0.12, 0.1, H, 0.012, pole('#7a5430')); }
}
STYLE.none = {
  wall(R, L, v) {
    const H = wallH(L);
    if (L < 3) {
      if (L === 2) R.L(-0.02, 0, 0.12, 0.11, per(stone('#a39b8c', 0.05, 9), v));
      palisade(R, L, v); if (L === 2) R.rep(2, (a, k) => { R.peg(a, H * 0.58, 0.055, 0.09, 0.112, K.mat.wood(k ? '#8c2f24' : '#38618a')); R.peg(a, H * 0.58, 0.016, 0.11, 0.124, iron('#8d9198')); });
      return;
    }
    const sm = per(stone(L >= 5 ? '#d3cbb8' : '#b9b1a1'), v); const cm = per(stone(L >= 5 ? '#e3dcc8' : '#a79e8d', 0.05, 6), v);
    R.P([[-0.13, 0], [0.19, 0], [0.145, 0.17], [0.145, H], [-0.13, H]], sm);
    R.L(0.14, 0.165, 0.158, 0.185, cm); // lijst boven de voet
    walk(R, H, stone('#a59d8e', 0.1, 8), -0.13, 0.12, stone('#a79e8d', 0.06, 5));
    // borstwering op kraagstenen
    const v0 = L >= 4 ? 0.13 : 0.105; const v1 = v0 + 0.06;
    if (L >= 4) R.rep(8, (a) => R.P([[0.14, H - 0.12], [v1, H - 0.03], [v1, H], [0.14, H]], cm, a - 0.02, a + 0.02));
    R.L(v0, H - (L >= 4 ? 0.03 : 0), v1, H + 0.055, sm);
    R.rep(6, (a) => { R.B(a - 0.048, v0, H + 0.055, a + 0.048, v1, H + 0.15, sm); R.B(a - 0.053, v0 - 0.006, H + 0.15, a + 0.053, v1 + 0.006, H + 0.166, cm); if (L >= 4) R.B(a - 0.006, v1 - 0.002, H + 0.07, a + 0.006, v1 + 0.002, H + 0.13, dark()); });
    if (L >= 5) R.L(0.144, H * 0.62, 0.15, H * 0.62 + 0.02, gold());
    if (v === 1) { R.P([[0.12, 0], [0.26, 0], [0.24, H * 0.55], [0.15, H * 0.75], [0.12, H * 0.75]], cm, -0.055, 0.055); stairs(R, 0, H, cm); }
    if (v === 2) { niches(R, 3, -0.131, 0.04, H * 0.7, 0.09, sm, plain('#6f685c')); weeds(R, 0.2, 0.21); }
  },
  tower(T, L) {
    const { s, r, H, Ht } = T;
    if (L < 3) {
      s.box(-r, -r, 0, r, r, L === 2 ? 0.16 : 0.01, stone('#a39b8c', 0.05, 9)); s.box(-r + 0.015, -r + 0.015, 0, r - 0.015, r - 0.015, Ht - 0.2, K.mat.logs('#7f5a34'));
      const q = r + 0.03; s.box(-q, -q, Ht - 0.22, q, q, Ht - 0.19, K.mat.wood('#6b4a2c')); quad((a, b) => s.cyl(a * (q - 0.015), b * (q - 0.015), 0.015, Ht - 0.2, Ht + 0.06, pole('#6b4a2c')));
      for (const c of [1, -1]) { s.box(-q, c * q - 0.01, Ht - 0.19, q, c * q + 0.01, Ht - 0.09, K.mat.wood('#94693a')); s.box(c * q - 0.01, -q, Ht - 0.19, c * q + 0.01, q, Ht - 0.09, K.mat.wood('#94693a')); }
      s.hip(-q, -q, q, q, Ht + 0.05, 0.2, L === 2 ? { k: 'shake', c: rgb('#7d6750'), w: 0.5 } : K.mat.thatch(), 0.035); return;
    }
    const sm = stone(L >= 5 ? '#d3cbb8' : '#b9b1a1'); const cm = stone(L >= 5 ? '#e3dcc8' : '#a79e8d', 0.05, 6);
    batter(s, -r - 0.05, -r - 0.05, r + 0.05, r + 0.05, 0, 0.2, 0.05, 0.05, sm); s.box(-r, -r, 0.2, r, r, Ht, sm); s.box(-r - 0.012, -r - 0.012, H + 0.02, r + 0.012, r + 0.012, H + 0.045, cm);
    const q = r + 0.045; crown(r + 0.02, 5, (x, y) => s.box(x - 0.018, y - 0.018, Ht - 0.07, x + 0.018, y + 0.018, Ht, cm)); s.box(-q, -q, Ht, q, q, Ht + 0.06, sm); s.box(-q + 0.04, -q + 0.04, Ht + 0.058, q - 0.04, q - 0.04, Ht + 0.062, stone('#8d8577', 0.08, 9));
    crown(q - 0.02, 4, (x, y) => { s.box(x - 0.042, y - 0.022, Ht + 0.06, x + 0.042, y + 0.022, Ht + 0.15, sm); });
    for (const z of [H * 0.45, H + 0.12]) { s.win('y', r, -0.012, 0.012, z, z + 0.11, dark()); s.win('x', r, -0.012, 0.012, z, z + 0.11, dark()); }
    if (L >= 5) { s.cone(0, 0, q * 0.92, Ht + 0.06, Ht + 0.5, K.mat.slate('#4a5868')); s.ell(0, 0, Ht + 0.52, 0.02, 0.02, 0.03, gold()); T.flag = [0, 0, Ht + 0.5]; } else if (L >= 4) T.flag = [0, 0, Ht + 0.06];
  },
  post(T, L) {
    const { s, H } = T; if (L < 3) { s.cyl(0, 0, 0.08, 0, H + 0.12, pole('#6f4d2c')); s.cone(0, 0, 0.08, H + 0.12, H + 0.22, plain('#c39a62')); return; }
    const sm = stone(L >= 5 ? '#d3cbb8' : '#b9b1a1'); s.box(-0.2, -0.2, 0, 0.2, 0.2, H + 0.12, sm); s.box(-0.215, -0.215, H + 0.12, 0.215, 0.215, H + 0.15, stone('#a79e8d', 0.05, 6)); s.hip(-0.2, -0.2, 0.2, 0.2, H + 0.15, 0.1, sm, 0);
  },
};

// ---------- Egypte: leemsteen → kalksteen met een holle kroonlijst, kantelen als ronde schilden, banden met hiërogliefen ----------
const EGY = [null, '#a98758', '#b8955f', '#caa974', '#dcc596', '#efe6cf'];
// kanteel met een ronde top (zoals een schild), van v0 tot v1 dik
function shieldMerlon(R, a, v0, v1, z, w, h, m, face) {
  R.B(a - w, v0, z, a + w, v1, z + h - w, m); R.peg(a, z + h - w, w, v0, v1, m);
  if (face) { R.B(a - w * 0.55, v1, z + 0.012, a + w * 0.55, v1 + 0.005, z + h - w, face); R.peg(a, z + h - w, w * 0.55, v1, v1 + 0.005, face); }
}
STYLE.egypt = {
  wall(R, L, v) {
    const H = wallH(L); const m = per(L >= 4 ? stone(EGY[L], 0.075, 6) : brick(EGY[L]), v); const m2 = per(L >= 4 ? stone(EGY[L], 0.05, 6) : brick(EGY[L], 0.035, 12));
    if (L < 3) { // lage muur van leemsteen, schuin, met een ronde kop (2: gewitte voet en kantelen)
      R.P([[-0.05, 0], [0.18, 0], [0.12, H], [0.0, H]], m); R.hcyl(0.06, H, 0.062, R.a0, R.a1, m2);
      if (L === 2) { R.P([[0, 0], [0.186, 0], [0.168, 0.12], [0, 0.12]], per(plaster('#e6d7b2'), v)); R.rep(6, (a) => shieldMerlon(R, a, 0.03, 0.1, H + 0.03, 0.045, 0.12, m2)); }
      R.L(-0.15, 0, -0.03, LEDGE, per(brick('#a07f50', 0.05, 9))); R.L(-0.155, LEDGE, -0.02, LEDGE + 0.012, per(plaster('#c2a46c')));
      if (v === 1) { stairs(R, 0, LEDGE, brick('#ad8a58'), -0.15, 0.42, 5); weeds(R, 0.1, 0.2, 1.1); }
      if (v === 2) for (const [a, k] of [[-0.1, 1], [0.02, 0.8]]) { R.ell(a, 0.24, 0.05 * k, 0.04 * k, 0.04 * k, 0.05 * k, plain('#b06a3c')); R.cyl(a, 0.24, 0.02 * k, 0.085 * k, 0.11 * k, plain('#9a5a32')); }
      return;
    }
    R.P([[-0.13, 0], [0.215, 0], [0.135, H], [-0.13, H]], m);
    walk(R, H, stone(L >= 4 ? '#d8cba6' : '#b99a66', 0.125, 6), -0.13, 0.11, L >= 4 ? stone('#d2c39b', 0.06, 5) : brick('#b18f5c'));
    // band met hiërogliefen op het schuine vlak (dunne plaat die de helling volgt)
    const band = (z0, z1, mt, d = 0.006) => { const f = (z) => 0.215 - (0.08 * z) / H; R.P([[f(z0) - 0.02, z0], [f(z0) + d, z0], [f(z1) + d, z1], [f(z1) - 0.02, z1]], mt); };
    if (L >= 4) {
      band(H * 0.44, H * 0.72, frieze('glyph', H * 0.45, H * 0.71, 8, L >= 5 ? '#f3ecd8' : '#e2cf9f', L >= 5 ? '#2a5fa6' : '#8a4a2a', '#c8922a', { seq: 1, g: 1 }));
      for (const z of [0.42, 0.72]) band(H * z, H * z + 0.016, L >= 5 ? gold() : plain('#2f6fb5'), 0.009);
      if (L >= 5) band(H * 0.1, H * 0.24, frieze('lotus', H * 0.1, H * 0.24, 9, '#e8dcb8', '#2f7a5a', '#b8402c'));
    } else band(H * 0.6, H * 0.6 + 0.02, plain('#8a6a42'));
    // holle kroonlijst: waaiert uit, met een rondstaf eronder
    R.hcyl(0.142, H - 0.055, 0.014, R.a0, R.a1, L >= 4 ? plain('#b8402c') : m2);
    R.P([[0.1, H - 0.045], [0.148, H - 0.045], [0.165, H - 0.012], [0.19, H + 0.012], [0.1, H + 0.012]], L >= 4 ? frieze('chevron', H - 0.045, H + 0.012, 12, '#e8dcb8', '#2f6fb5', '#b8402c') : m2);
    R.L(0.1, H + 0.012, 0.19, H + 0.026, m2);
    R.rep(6, (a, k) => shieldMerlon(R, a, 0.115, 0.17, H + 0.026, 0.052, 0.15, m2, L >= 5 ? (k % 2 ? gold() : plain('#2f6fb5')) : L >= 4 ? plain(k % 2 ? '#b8402c' : '#2f6fb5') : null));
    if (v === 1) { batterR(R, 0, 0.1, 0.27, 0, H * 0.94, m); if (L >= 4) R.B(-0.06, 0.24, H * 0.94, 0.06, 0.25, H * 0.95, m2); stairs(R, 0, H, brick('#c0a068')); }
    if (v === 2) { const [x, y] = R.xy(-0.02, 0.27); plant.palm(R.s, x, y, 0.34); for (const [a, k] of [[0.12, 1], [0.2, 0.75]]) { R.ell(a, 0.265, 0.045 * k, 0.034 * k, 0.034 * k, 0.045 * k, plain('#b06a3c')); R.cyl(a, 0.265, 0.018 * k, 0.08 * k, 0.1 * k, plain('#8f5230')); } niches(R, 2, -0.131, 0.03, H * 0.62, 0.1, m, plain(L >= 4 ? '#b9a878' : '#8f7348')); }
  },
  tower(T, L) {
    const { s, r } = T; const Ht = T.Ht + (L >= 3 ? 0.05 : 0); const m = L >= 4 ? stone(EGY[L], 0.08, 6) : brick(EGY[L]); const q = r - 0.035;
    batter(s, -r - 0.06, -r - 0.06, r + 0.06, r + 0.06, 0, Ht, 0.1, 0.1, m);
    if (L < 3) { crown(q - 0.01, 3, (x, y) => { s.cyl(x, y, 0.045, Ht, Ht + 0.05, m); s.ell(x, y, Ht + 0.05, 0.045, 0.045, 0.05, m, Ht + 0.05); }); if (L === 2) for (const [f] of [['y'], ['x']]) s.win(f, q + 0.018, -0.02, 0.02, Ht * 0.55, Ht * 0.55 + 0.09, dark()); T.flag = null; return; }
    if (L >= 4) { const z = Ht * 0.5; const e = 0.045; batter(s, -q - e - 0.004, -q - e - 0.004, q + e + 0.004, q + e + 0.004, z, z + 0.2, 0.017, 0.017, frieze('glyph', z, z + 0.2, 9, L >= 5 ? '#f3ecd8' : '#e2cf9f', L >= 5 ? '#2a5fa6' : '#8a4a2a', '#c8922a', { seq: 1, per: 0, g: 1 })); }
    s.box(-q - 0.012, -q - 0.012, Ht - 0.02, q + 0.012, q + 0.012, Ht + 0.004, L >= 4 ? plain('#b8402c') : m); // rondstaf
    cvUp(s, q, Ht, 0.075, 0.05, L >= 4 ? frieze('chevron', Ht, Ht + 0.075, 14, '#e8dcb8', '#2f6fb5', '#b8402c', { per: 0 }) : m);
    const c = q + 0.05; s.box(-c, -c, Ht + 0.075, c, c, Ht + 0.09, L >= 5 ? gold() : m); s.box(-c + 0.02, -c + 0.02, Ht + 0.088, c - 0.02, c - 0.02, Ht + 0.093, stone('#cbbd95', 0.1, 8));
    crown(c - 0.03, 4, (x, y, ax) => { const w = 0.05; const mt = m; if (ax === 'x') { s.box(x - w, y - 0.025, Ht + 0.09, x + w, y + 0.025, Ht + 0.16, mt); s.hcyl('y', x, Ht + 0.16, w, y - 0.025, y + 0.025, mt); } else { s.box(x - 0.025, y - w, Ht + 0.09, x + 0.025, y + w, Ht + 0.16, mt); s.hcyl('x', y, Ht + 0.16, w, x - 0.025, x + 0.025, mt); } });
    for (const z of [Ht * 0.3, Ht * 0.84]) for (const f of ['x', 'y']) s.win(f, r + 0.06 - (0.1 * z) / Ht - 0.004, -0.014, 0.014, z, z + 0.1, dark());
    if (L >= 4) T.flag = [0, 0, Ht + 0.08];
    if (L >= 5) K.pyramid(s, 0, 0, 0.075, 0.15, null, gold(), Ht + 0.09);
  },
  post(T, L) { const { s, H } = T; const m = L >= 4 ? stone(EGY[L], 0.075, 6) : brick(EGY[L]); const h = L < 3 ? H + 0.08 : H + 0.05; batter(s, -0.21, -0.21, 0.21, 0.21, 0, h, 0.05, 0.05, m); cvUp(s, 0.16, h, 0.05, 0.03, m); quad((a, b) => { s.cyl(a * 0.13, b * 0.13, 0.045, h + 0.05, h + 0.1, m); s.ell(a * 0.13, b * 0.13, h + 0.1, 0.045, 0.045, 0.05, m, h + 0.1); }); },
};
// blok dat naar boven toe uitwaaiert (kroonlijst): q = halve maat onderaan, e = hoeveel breder bovenaan
function cvUp(s, q, z, h, e, m) { batter(s, -q, -q, q, q, z, z + h, -e, -e, m); }
// uitspringende, schuine beer aan de buitenkant
function batterR(R, a, w, d, z0, z1, m) { R.P([[0.05, z0], [d, z0], [d - 0.06, z1], [0.05, z1]], m, a - w, a + w); }

// ---------- Grieken: veldkeien → polygonaal metselwerk → kalksteen op een getrapte voet, meander, bronzen schilden, marmer ----------
const GRC = [null, '#b3ab9a', '#bcb3a0', '#d9d2c0', '#e0d9c8', '#f0ebe0'];
STYLE.greek = {
  wall(R, L, v) {
    const H = wallH(L);
    if (L === 1) { // muurtje van veldkeien met een houten borstwering
      R.P([[-0.03, 0], [0.17, 0], [0.13, H * 0.55], [0, H * 0.55]], per(stone(GRC[1], 0.055, 9), v));
      R.L(0.05, H * 0.5, 0.075, H + 0.06, per(wood('#8d6a3e', 16), v)); R.rep(3, (a) => { R.cyl(a, 0.095, 0.018, 0, H + 0.1, pole('#6f4d2c')); }); R.hcyl(0.062, H + 0.065, 0.014, R.a0, R.a1, pole('#6f4d2c'));
    } else if (L === 2) { // polygonale stenen met een muur van leemsteen erop en dakpannen als afdekking
      R.P([[-0.03, 0], [0.19, 0], [0.14, H * 0.62], [-0.03, H * 0.62]], per(stone(GRC[2], 0.075, 7), v)); R.L(0.0, H * 0.6, 0.12, H + 0.05, per(plaster('#e3d4b4'), v));
      R.P([[-0.03, H + 0.045], [0.155, H + 0.045], [0.0625, H + 0.115]], per(tiles('#a9502f', 20)));
    }
    if (L < 3) {
      R.L(-0.14, LEDGE - 0.02, 0.0, LEDGE, per(wood('#a07b4a', 14))); R.rep(2, (a) => { R.B(a - 0.03, -0.13, 0, a + 0.03, 0, LEDGE - 0.02, stone('#a9a190', 0.05, 9)); }, 0.5);
      if (v === 1) ladder(R, 0.1, LEDGE, -0.13); if (v === 2) { weeds(R, -0.1, 0.18, 1.2); R.peg(0.15, H * 0.75, 0.06, 0.09, 0.13, { k: 'metal', c: rgb('#b08a3c') }); }
      return;
    }
    const m = per({ ...stone(GRC[L], 0.1, 5) }, v); const tr = per(stone(L >= 5 ? '#faf6ec' : '#e6dfcf', 0.05, 5));
    // getrapte voet (krepis)
    R.L(-0.13, 0, 0.225, 0.045, tr); R.L(-0.13, 0.045, 0.19, 0.09, tr); R.L(-0.13, 0.09, 0.145, H, m);
    walk(R, H, stone('#cfc8b6', 0.125, 6), -0.13, 0.11, stone('#ddd5c4', 0.06, 4));
    // kroonlijst, borstwering en brede kantelen met een schuine dekplaat
    if (L >= 4) R.L(0.14, H - 0.13, 0.152, H - 0.045, frieze('key', H - 0.125, H - 0.05, 9, L >= 5 ? '#f4efe3' : '#e6dfcf', '#2e5fa8', '#2e5fa8'));
    else R.L(0.14, H - 0.1, 0.152, H - 0.075, plain('#a8402e'));
    R.L(0.09, H - 0.04, 0.178, H - 0.012, tr); if (L >= 5) R.L(0.14, H - 0.142, 0.156, H - 0.13, gold());
    R.L(0.105, H - 0.012, 0.165, H + 0.06, m);
    R.rep(4, (a) => { R.B(a - 0.075, 0.105, H + 0.06, a + 0.075, 0.165, H + 0.15, m); R.P([[0.09, H + 0.15], [0.18, H + 0.15], [0.135, H + 0.185]], L >= 4 ? tiles('#a9502f', 20) : tr, a - 0.085, a + 0.085); if (L >= 5) R.ell(a, 0.135, H + 0.195, 0.016, 0.016, 0.02, gold()); });
    if (L >= 4) R.rep(2, (a, k) => { const z = H * 0.52; R.peg(a, z, 0.072, 0.143, 0.156, { k: 'metal', c: rgb(L >= 5 ? '#d9a840' : '#b8893c') }); R.peg(a, z, 0.05, 0.156, 0.161, plain(k ? '#a8322a' : '#2e5fa8')); R.ell(...[a, 0.161, z, 0.018, 0.012, 0.018], { k: 'metal', c: rgb('#e6bf62') }); }, 0.5);
    if (v === 1) { // halfzuil met kapiteel; binnen een trap
      R.cyl(0, 0.15, 0.045, 0.09, H - 0.16, stone(GRC[L], 0.2, 4)); R.B(-0.06, 0.12, H - 0.185, 0.06, 0.21, H - 0.145, tr); R.B(-0.06, 0.12, 0.045, 0.06, 0.21, 0.105, tr); stairs(R, 0, H, tr);
    }
    if (v === 2) { niches(R, 3, -0.131, 0.05, H * 0.72, 0.09, m, plain('#a39c8a')); const [x, y] = R.xy(0.0, 0.27); plant.bush(R.s, x, y, 0.05, '#5f7a4a'); }
  },
  tower(T, L) {
    const { s, r, H } = T; const Ht = T.Ht + (L >= 3 ? 0.04 : 0); const m = stone(GRC[L], L >= 3 ? 0.1 : 0.06, L >= 3 ? 5 : 9); const tr = stone(L >= 5 ? '#faf6ec' : '#e6dfcf', 0.05, 5);
    if (L < 3) {
      batter(s, -r - 0.03, -r - 0.03, r + 0.03, r + 0.03, 0, Ht * 0.62, 0.03, 0.03, m); s.box(-r + 0.01, -r + 0.01, Ht * 0.6, r - 0.01, r - 0.01, Ht, L === 1 ? wood('#8d6a3e', 16) : plaster('#e3d4b4'));
      for (const f of ['x', 'y']) s.win(f, r - 0.01, -0.03, 0.03, Ht * 0.7, Ht * 0.7 + 0.1, dark()); s.hip(-r, -r, r, r, Ht, 0.13, L === 1 ? K.mat.thatch() : tiles('#a9502f', 20), 0.05); return;
    }
    s.box(-r - 0.07, -r - 0.07, 0, r + 0.07, r + 0.07, 0.045, tr); s.box(-r - 0.035, -r - 0.035, 0.045, r + 0.035, r + 0.035, 0.09, tr); s.box(-r, -r, 0.09, r, r, Ht, m);
    s.box(-r - 0.018, -r - 0.018, H - 0.02, r + 0.018, r + 0.018, H + 0.012, tr);
    quad((a, b) => s.box(a * (r - 0.02) - 0.03, b * (r - 0.02) - 0.03, 0.09, a * (r - 0.02) + 0.03, b * (r - 0.02) + 0.03, Ht, tr)); // hoeklijsten
    for (const f of ['x', 'y']) for (const sg of [1, -1]) { const c = sg > 0 ? r : -r - 0.012; for (const a of [-0.075, 0.075]) { s.win(f, c, a - 0.028, a + 0.028, H + 0.09, H + 0.21, dark()); } s.win(f, sg > 0 ? r : -r - 0.012, -0.012, 0.012, H * 0.45, H * 0.45 + 0.13, dark()); }
    if (L >= 4) s.box(-r - 0.008, -r - 0.008, Ht - 0.12, r + 0.008, r + 0.008, Ht - 0.045, frieze('key', Ht - 0.115, Ht - 0.05, 10, L >= 5 ? '#f4efe3' : '#e6dfcf', '#2e5fa8', '#2e5fa8', { per: 0 }));
    s.box(-r - 0.03, -r - 0.03, Ht - 0.035, r + 0.03, r + 0.03, Ht, tr);
    if (L === 3) { crown(r + 0.005, 3, (x, y, ax) => { const [w, d] = ax === 'x' ? [0.05, 0.025] : [0.025, 0.05]; s.box(x - w, y - d, Ht, x + w, y + d, Ht + 0.1, m); }); return; }
    // fronton naar twee kanten: een zadeldak met een tweede erdoor
    const rm = tiles(L >= 5 ? '#b4552f' : '#a9502f', 20); const g = { ...rm, side: plaster(L >= 5 ? '#f6f1e6' : '#ebe4d5') };
    s.gable(-r, -r, r, r, Ht, 0.17, 'x', g, 0.045); s.gable(-r, -r, r, r, Ht, 0.17, 'y', g, 0.045);
    if (L >= 5) { for (const [x, y] of [[r + 0.02, 0], [0, r + 0.02], [-r - 0.02, 0], [0, -r - 0.02]]) s.ell(x, y, Ht + 0.2, 0.018, 0.018, 0.035, gold()); }
    T.flag = [0, 0, Ht + 0.19];
  },
  post(T, L) { const { s, H } = T; const m = stone(GRC[L], L >= 3 ? 0.1 : 0.06, L >= 3 ? 5 : 9); const tr = stone('#e6dfcf', 0.05, 5); const h = H + (L < 3 ? 0.1 : 0.16); s.box(-0.2, -0.2, 0, 0.2, 0.2, h, m); s.box(-0.225, -0.225, h, 0.225, 0.225, h + 0.03, tr); s.hip(-0.2, -0.2, 0.2, 0.2, h + 0.03, 0.09, L >= 2 ? tiles('#a9502f', 20) : m, 0.01); },
};

// ---------- Babylon: riet en leem → leemsteen met pilasters en getrapte kantelen → blauwe tegels, rozetten en lopende leeuwen ----------
const BAB = [null, '#a8824f', '#b58c55', '#c49a62', '#c79e67', '#cda56e'];
// getrapte kanteel (twee of drie treden)
function stepMerlon(R, a, v0, v1, z, w, h, m, tip = null) { R.B(a - w, v0, z, a + w, v1, z + h * 0.4, m); R.B(a - w * 0.64, v0, z + h * 0.4, a + w * 0.64, v1, z + h * 0.72, m); R.B(a - w * 0.3, v0, z + h * 0.72, a + w * 0.3, v1, z + h, tip || m); }
STYLE.babylon = {
  wall(R, L, v) {
    const H = wallH(L); const m = per(brick(BAB[L], 0.036, 13), v); const B1 = '#2459a8';
    if (L < 3) {
      R.P([[-0.03, 0], [0.16, 0], [0.12, H], [0.0, H]], L === 1 ? per(plaster(BAB[1]), v) : m);
      if (L === 1) { // bundels riet, met touw bijeengebonden
        R.rep(9, (a, k) => { R.cyl(a, 0.13, 0.03, 0, H + 0.02 + (k % 3) * 0.015, pole(k % 2 ? '#b99a5a' : '#a98a4c')); R.cone(a, 0.13, 0.03, H + 0.02 + (k % 3) * 0.015, H + 0.12 + (k % 3) * 0.015, { k: 'hay' }); });
        for (const z of [H * 0.3, H * 0.78]) R.L(0.14, z, 0.168, z + 0.018, plain('#6e5530'));
      } else { R.rep(4, (a) => R.P([[0.05, 0], [0.19, 0], [0.155, H], [0.05, H]], m, a - 0.045, a + 0.045)); R.L(0.0, H, 0.13, H + 0.025, m); R.rep(6, (a) => stepMerlon(R, a, 0.03, 0.11, H + 0.025, 0.055, 0.11, m)); }
      R.L(-0.15, 0, -0.02, LEDGE, per(brick('#9c784a', 0.045, 10))); R.L(-0.155, LEDGE, -0.01, LEDGE + 0.01, per({ k: 'wicker', c: rgb('#b89a5c') }));
      if (v === 1) stairs(R, 0, LEDGE, brick('#a8824f'), -0.15, 0.42, 5); if (v === 2) weeds(R, 0.05, 0.2, 1.1);
      return;
    }
    const top = L >= 5 ? tilew(B1) : null; const zt = L >= 5 ? H * 0.2 : H; // op 5 is bijna de hele muur geglazuurd
    R.P([[-0.13, 0], [0.18, 0], [0.145, 0.1], [0.145, H], [-0.13, H]], m); if (top) R.L(0.1, zt, 0.148, H, per(top));
    // pilasters: om de kwart tegel, met een verdiepte strook ertussen
    if (L < 5) R.rep(4, (a) => { R.B(a - 0.05, 0.1, 0, a + 0.05, 0.172, H - 0.12, m); R.B(a - 0.022, 0.17, 0.08, a + 0.022, 0.182, H - 0.16, m); });
    if (L >= 4) {
      const z0 = L >= 5 ? H - 0.105 : H - 0.125; R.L(0.12, z0, 0.18, z0 + 0.085, frieze('rose', z0 + 0.008, z0 + 0.077, 11, B1, '#f2ead2', '#e8b93a', { gl: 1, re: 0.4 }));
      for (const z of [z0 - 0.012, z0 + 0.085]) R.L(0.12, z, 0.186, z + 0.013, L >= 5 ? gold() : plain('#e0b23a'));
      if (L >= 5) { R.L(0.12, H * 0.3, 0.156, H * 0.72, frieze('lion', H * 0.32, H * 0.7, 3, B1, '#e9c46a', '#a85a28', { gl: 1, re: 0.7 })); for (const z of [0.27, 0.72]) R.L(0.12, H * z, 0.162, H * z + 0.014, plain('#f2ead2')); }
    } else R.L(0.12, H - 0.12, 0.178, H - 0.07, per(tilew(B1)));
    walk(R, H, brick('#b18a55', 0.0833, 9), -0.13, 0.115, brick('#b58c55'));
    R.L(0.11, H - 0.02, 0.18, H + 0.05, L >= 5 ? per(top) : m);
    R.rep(6, (a, k) => stepMerlon(R, a, 0.115, 0.172, H + 0.05, 0.07, 0.13, L >= 5 ? tilew(k % 2 ? '#2a6fc0' : B1) : m, L >= 5 ? gold() : L >= 4 ? plain('#e0b23a') : null));
    if (v === 1) { if (L < 5) R.B(-0.08, 0.1, 0, 0.08, 0.225, H * 0.9, m); else { R.cyl(0, 0.27, 0.035, 0, 0.05, plain('#a86a3c')); const [x, y] = R.xy(0, 0.27); plant.palm(R.s, x, y, 0.32); } stairs(R, 0, H, brick('#bd955d')); }
    if (v === 2) { niches(R, 3, -0.131, 0.04, H * 0.68, 0.08, m, plain('#8a6a3e')); weeds(R, 0.12, 0.22); }
  },
  tower(T, L) {
    const { s, r, H } = T; const Ht = T.Ht + (L >= 3 ? 0.08 : 0); const m = brick(BAB[L], 0.036, 13); const B1 = '#2459a8'; const q = r + 0.02;
    const step = (z, w, h, mt, tip) => crown(q - 0.035, 4, (x, y, ax) => { const b = (k, z0, z1, mm) => (ax === 'x' ? s.box(x - w * k, y - 0.028, z0, x + w * k, y + 0.028, z1, mm) : s.box(x - 0.028, y - w * k, z0, x + 0.028, y + w * k, z1, mm)); b(1, z, z + h * 0.4, mt); b(0.62, z + h * 0.4, z + h * 0.72, mt); b(0.3, z + h * 0.72, z + h, tip || mt); });
    if (L < 3) { batter(s, -r - 0.03, -r - 0.03, r + 0.03, r + 0.03, 0, Ht, 0.03, 0.03, L === 1 ? plaster(BAB[1]) : m); if (L === 1) { crown(r, 5, (x, y) => { s.cyl(x, y, 0.028, 0, Ht + 0.02, pole('#b99a5a')); s.cone(x, y, 0.028, Ht + 0.02, Ht + 0.12, { k: 'hay' }); }); } else { s.box(-q, -q, Ht, q, q, Ht + 0.03, m); step(Ht + 0.03, 0.045, 0.1, m); } return; }
    batter(s, -r - 0.05, -r - 0.05, r + 0.05, r + 0.05, 0, 0.12, 0.05, 0.05, m); s.box(-r, -r, 0.12, r, r, Ht, m);
    if (L >= 5) s.box(-r - 0.006, -r - 0.006, H * 0.22, r + 0.006, r + 0.006, Ht, tilew(B1));
    else for (const a of [-r * 0.62, 0, r * 0.62]) { s.box(a - 0.032, -r - 0.018, 0, a + 0.032, r + 0.018, Ht - 0.14, m); s.box(-r - 0.018, a - 0.032, 0, r + 0.018, a + 0.032, Ht - 0.14, m); }
    if (L >= 5) { s.box(-r - 0.014, -r - 0.014, H * 0.36, r + 0.014, r + 0.014, H * 0.8, frieze('lion', H * 0.38, H * 0.78, 2.35, B1, '#e9c46a', '#a85a28', { gl: 1, per: 0 })); for (const z of [H * 0.33, H * 0.8]) s.box(-r - 0.018, -r - 0.018, z, r + 0.018, r + 0.018, z + 0.014, plain('#f2ead2')); }
    s.box(-r - 0.02, -r - 0.02, Ht - 0.13, r + 0.02, r + 0.02, Ht - 0.04, L >= 4 ? frieze('rose', Ht - 0.12, Ht - 0.05, 12, B1, '#f2ead2', '#e8b93a', { gl: 1, re: 0.4, per: 0 }) : tilew(B1));
    for (const z of [Ht - 0.142, Ht - 0.04]) s.box(-r - 0.026, -r - 0.026, z, r + 0.026, r + 0.026, z + 0.013, L >= 5 ? gold() : L >= 4 ? plain('#e0b23a') : m);
    s.box(-q, -q, Ht - 0.03, q, q, Ht + 0.04, L >= 5 ? tilew(B1) : m); s.box(-q + 0.05, -q + 0.05, Ht + 0.038, q - 0.05, q - 0.05, Ht + 0.043, brick('#a8824f', 0.08, 9));
    step(Ht + 0.04, 0.055, 0.13, L >= 5 ? tilew('#2a6fc0') : m, L >= 5 ? gold() : L >= 4 ? plain('#e0b23a') : null);
    for (const f of ['x', 'y']) s.win(f, r + (L >= 5 ? 0.006 : 0.0), 0.085, 0.108, H + 0.06, H + 0.18, dark());
    if (L >= 4) T.flag = [0, 0, Ht + 0.04];
  },
  post(T, L) { const { s, H } = T; const m = brick(BAB[L], 0.036, 13); const h = H + (L < 3 ? 0.06 : 0.12); batter(s, -0.21, -0.21, 0.21, 0.21, 0, h, 0.02, 0.02, m); if (L >= 3) s.box(-0.2, -0.2, h - 0.1, 0.2, 0.2, h - 0.04, tilew('#2459a8')); s.box(-0.15, -0.15, h, 0.15, 0.15, h + 0.05, m); s.box(-0.1, -0.1, h + 0.05, 0.1, 0.1, h + 0.1, m); s.box(-0.05, -0.05, h + 0.1, 0.05, 0.05, h + 0.15, L >= 5 ? gold() : m); },
};

// ---------- Perzen: lagen leem → pleister met spitse nissen → turkooizen tegels, sterren en de wachters van Soesa ----------
const PER = [null, '#c0a67a', '#cdb68c', '#dccaa6', '#e6d8b8', '#f2e8d2'];
function archRow(R, n, v, z0, z1, w, m, frame) { // spitse blinde nissen met een lijst eromheen
  R.rep(n, (a) => {
    const zs = z1 - w * 1.5; const d = 0.006;
    if (frame) { R.B(a - w - 0.016, v, z0, a + w + 0.016, v + d, z1 + 0.012, frame); }
    R.B(a - w, v + (frame ? d : 0), z0 + 0.006, a + w, v + (frame ? d : 0) + 0.004, zs, m);
    for (const sg of [-1, 1]) R.P([[v, zs], [v + (frame ? d : 0) + 0.004, zs], [v + (frame ? d : 0) + 0.004, z1 - 0.01], [v, z1 - 0.01]], m, a - w * 0.5, a + w * 0.5) && sg;
    for (let k = 0; k < 4; k++) { const f = 1 - (k + 0.5) / 4.6; R.B(a - w * Math.sqrt(f), v + (frame ? d : 0), zs + (k * w * 1.4) / 4, a + w * Math.sqrt(f), v + (frame ? d : 0) + 0.004, zs + ((k + 1) * w * 1.4) / 4, m); }
  }, 0, w);
}
STYLE.persia = {
  wall(R, L, v) {
    const H = wallH(L); const m = per(plaster(PER[L]), v); const TQ = '#1f8f94'; const BL = '#23589e';
    if (L < 3) {
      R.P([[-0.03, 0], [0.18, 0], [0.12, H], [0.0, H]], per(clap(PER[L], L === 1 ? 0.095 : 0.19), v)); // aangestampte lagen
      if (L === 1) { // ronde kop met doorntakken erop, en koppen van balken die uit het leem steken
        R.hcyl(0.06, H, 0.062, R.a0, R.a1, per(plaster('#b89d70'), v));
        R.rep(3, (a, k) => { const z = H * (k % 2 ? 0.7 : 0.52); R.peg(a, z, 0.017, 0.1, 0.19 - (z / H) * 0.06, pole('#7a5a38')); });
        R.rep(10, (a, k) => { const d = ((k * 7) % 5) - 2; R.cap(a, 0.05, H + 0.05, a + d * 0.018, 0.06 + ((k * 3) % 4 - 1.5) * 0.025, H + 0.12 + (k % 3) * 0.012, 0.006, pole('#8a7550')); R.cap(a - 0.03, 0.06, H + 0.075, a + 0.035, 0.07, H + 0.08 + (k % 2) * 0.02, 0.005, pole('#77643f')); });
      }
      else { archRow(R, 4, 0.128, 0.05, H * 0.8, 0.07, plain('#a68d62'), null); R.L(0.0, H, 0.13, H + 0.02, m); R.rep(7, (a) => { R.B(a - 0.042, 0.03, H + 0.02, a + 0.042, 0.1, H + 0.07, m); R.ell(a, 0.065, H + 0.07, 0.042, 0.035, 0.06, m, H + 0.07); }); }
      R.L(-0.15, 0, -0.02, LEDGE, per(clap('#b59a6c', 0.085))); if (v === 1) stairs(R, 0, LEDGE, plaster('#c2a87c'), -0.15, 0.42, 5); if (v === 2) weeds(R, 0.1, 0.22, 1.2);
      return;
    }
    R.P([[-0.13, 0], [0.19, 0], [0.142, H * 0.5], [0.142, H], [-0.13, H]], m);
    R.P([[0.1, 0], [0.198, 0], [0.188, 0.095], [0.1, 0.095]], per(L >= 4 ? tilew(TQ) : stone('#c0ab84', 0.05, 7)));
    if (L >= 5) { // de wachters van Soesa op geglazuurde stenen
      R.P([[0.1, H * 0.2], [0.18, H * 0.2], [0.152, H * 0.72], [0.1, H * 0.72]], frieze('guard', H * 0.22, H * 0.7, 6, TQ, '#e8c25a', '#7c4a26', { gl: 1, re: 0.6 }));
      for (const z of [0.18, 0.72]) R.L(0.1, H * z, z < 0.5 ? 0.186 : 0.158, H * z + 0.014, gold());
    } else archRow(R, 4, 0.164, 0.11, H * 0.76, 0.08, plain(L >= 4 ? '#cdb98d' : '#bfa97e'), plaster(PER[L]));
    const zb = H - 0.12;
    if (L >= 4) R.L(0.1, zb, 0.154, H - 0.025, frieze('star', zb + 0.004, H - 0.029, 10, BL, '#e9dfc8', '#35b0aa', { gl: 1, re: 0.4 })); else R.L(0.1, zb + 0.02, 0.15, H - 0.04, per(tilew(TQ)));
    walk(R, H, stone('#cdbb94', 0.125, 7), -0.13, 0.115, plaster('#d2bf98'));
    R.L(0.1, H - 0.022, 0.172, H + 0.045, m);
    R.rep(5, (a) => { stepMerlon(R, a, 0.108, 0.164, H + 0.045, 0.08, 0.15, m); R.B(a - 0.014, 0.163, H + 0.06, a + 0.014, 0.167, H + 0.11, L >= 4 ? tilew(TQ) : plain('#a68d62')); if (L >= 5) R.ell(a, 0.136, H + 0.205, 0.014, 0.014, 0.018, gold()); });
    if (v === 1) { const [x, y] = R.xy(0, 0.13); R.s.frustum(x, y, 0.11, 0.09, 0, H * 0.96, plaster(PER[L]), null, true); if (L >= 4) R.s.cyl(x, y, 0.096, H * 0.8, H * 0.88, tilew(TQ)); stairs(R, 0, H, plaster('#d8c6a0')); }
    if (v === 2) { niches(R, 3, -0.131, 0.04, H * 0.72, 0.085, m, plain('#b39c70')); for (const a of [-0.05, 0.12]) { const [x, y] = R.xy(a, 0.27); plant.cypress(R.s, x, y, 0.3); } }
  },
  tower(T, L) {
    const { s, H } = T; const r = T.r + 0.01; const Ht = T.Ht + (L >= 3 ? 0.02 : 0); const TQ = '#1f8f94'; const m = plaster(PER[L]); const rd = (x) => ({ ...x, rd: 1 });
    if (L < 3) { s.frustum(0, 0, r + 0.05, r, 0, Ht, clap(PER[L], 0.095), null, true); for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.2832; s.ell(Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03), Ht, 0.045, 0.045, 0.09, m, Ht); } if (L === 2) for (const f of ['x', 'y']) s.win(f, r + 0.012, -0.016, 0.016, Ht * 0.6, Ht * 0.6 + 0.1, dark()); return; }
    s.frustum(0, 0, r + 0.05, r, 0, H + 0.05, m, null, true); s.frustum(0, 0, r + 0.058, r + 0.048, 0, 0.1, rd(L >= 4 ? tilew(TQ) : stone('#c0ab84', 0.05, 7)), null, true);
    const zb = H - 0.12; s.cyl(0, 0, r + 0.012, zb, H - 0.02, L >= 4 ? rd(frieze('star', zb, H - 0.02, 9, '#23589e', '#e9dfc8', '#35b0aa', { gl: 1, per: 0 })) : rd(tilew(TQ)));
    s.cyl(0, 0, r + 0.03, H + 0.03, H + 0.06, m); s.cyl(0, 0, r, H + 0.05, Ht, m);
    for (const a of [0.12, 0.785, 1.45]) s.box(Math.cos(a) * r - 0.018, Math.sin(a) * r - 0.018, H + 0.11, Math.cos(a) * r + 0.018, Math.sin(a) * r + 0.018, H + 0.24, dark());
    s.cyl(0, 0, r + 0.02, Ht - 0.02, Ht + 0.02, L >= 4 ? rd(tilew(TQ)) : m);
    if (L === 3) { for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.2832; const x = Math.cos(a) * (r - 0.02); const y = Math.sin(a) * (r - 0.02); s.box(x - 0.035, y - 0.035, Ht + 0.02, x + 0.035, y + 0.035, Ht + 0.09, m); s.box(x - 0.016, y - 0.016, Ht + 0.09, x + 0.016, y + 0.016, Ht + 0.13, m); } return; }
    dome(s, 0, 0, r * 0.93, Ht + 0.02, r * (L >= 5 ? 1.25 : 1.0), K.mat.glaze(L >= 5 ? '#2496a0' : '#2aa3a3')); const top = Ht + 0.02 + r * (L >= 5 ? 1.25 : 1.0);
    if (L >= 5) s.cyl(0, 0, r * 0.95, Ht + 0.018, Ht + 0.036, gold()); s.cyl(0, 0, 0.007, top - 0.02, top + 0.07, gold()); s.ell(0, 0, top + 0.03, 0.017, 0.017, 0.02, gold()); T.flag = null;
  },
  post(T, L) { const { s, H } = T; const m = plaster(PER[L]); const h = H + (L < 3 ? 0.06 : 0.14); s.frustum(0, 0, 0.22, 0.19, 0, h, L < 3 ? clap(PER[L], 0.095) : m, null, true); if (L >= 3) s.cyl(0, 0, 0.205, h - 0.09, h - 0.03, { ...tilew('#1f8f94'), rd: 1 }); dome(s, 0, 0, 0.17, h, 0.12, L >= 4 ? K.mat.glaze('#2aa3a3') : m); },
};

// ---------- Yamato: bamboe → pleister op veldkeien → een hoge stenen voet (ishigaki) met een witte muur, schietgaten en pannen ----------
STYLE.yamato = {
  wall(R, L, v) {
    const H = wallH(L); const kw = kawara(L >= 5 ? '#3a404c' : '#474d55', 18);
    if (L === 1) { // bamboe met touw en een rietje erop
      R.L(0.03, 0, 0.15, 0.06, per(stone('#8d8a80', 0.045, 9), v)); R.rep(16, (a, k) => R.cyl(a, 0.09, 0.03, 0.02, H + ((k * 5) % 3) * 0.006, pole(['#a7a05c', '#b3aa66', '#98914f'][k % 3])));
      for (const z of [H * 0.28, H * 0.72]) { R.hcyl(0.125, z, 0.014, R.a0, R.a1, pole('#8d8648')); R.rep(4, (a) => { R.cap(a - 0.022, 0.138, z - 0.022, a + 0.022, 0.138, z + 0.022, 0.006, plain('#3a2a20')); R.cap(a + 0.022, 0.138, z - 0.022, a - 0.022, 0.138, z + 0.022, 0.006, plain('#3a2a20')); }); }
      R.P([[0.0, H], [0.18, H], [0.09, H + 0.08]], per(K.mat.thatch()));
    } else if (L === 2) { // dobei: pleister tussen palen, op keien, met pannen
      R.L(-0.0, 0, 0.17, 0.1, per(stone('#a29d93', 0.05, 8), v)); R.L(0.04, 0.1, 0.125, H + 0.03, per(plaster('#f0eadc', 0.1), v)); R.rep(3, (a) => R.B(a - 0.016, 0.03, 0.1, a + 0.016, 0.135, H + 0.03, wood('#4a3426'))); R.L(0.03, H * 0.6, 0.135, H * 0.6 + 0.02, wood('#4a3426'));
      R.P([[-0.015, H + 0.03], [0.18, H + 0.03], [0.0825, H + 0.115]], per(kw)); R.hcyl(0.0825, H + 0.115, 0.015, R.a0, R.a1, plain('#2e3238'));
    }
    if (L < 3) {
      R.L(-0.14, LEDGE - 0.018, 0.02, LEDGE, per(wood('#8a6a44', 14))); R.rep(2, (a) => { R.cyl(a, -0.12, 0.014, 0, LEDGE - 0.02, pole('#5a4030')); R.cap(a, -0.12, 0.03, a, 0.03, LEDGE + 0.06, 0.01, pole('#5a4030')); }, 0.5);
      if (v === 1) ladder(R, 0.1, LEDGE, -0.13, '#5a4030'); if (v === 2) { const [x, y] = R.xy(0.1, 0.2); plant.bush(R.s, x, y, 0.05, '#4d6b38'); for (const a of [-0.12, -0.08, -0.04]) R.cap(a, 0.2, 0, a - 0.02, 0.21, 0.34 + a, 0.006, pole('#8aa04c')); }
      return;
    }
    // ishigaki: grote blokken met een holle, naar buiten uitlopende helling
    const st = per(stone(L >= 5 ? '#b3aea2' : '#a29d93', 0.105, 5), v); const zs = H * 0.62;
    R.P([[-0.15, 0], [0.25, 0], [0.205, zs * 0.4], [0.165, zs], [-0.13, zs]], st);
    // witte muur aan de buitenkant, de weergang van planken erachter
    const v0 = 0.055; const v1 = 0.15; const zt = H + 0.12;
    R.L(v0, zs, v1, zt, per(plaster(L >= 5 ? '#f8f6f0' : '#f1ede4', zs - 0.12), v)); R.L(v0 - 0.004, zs, v1 + 0.006, zs + 0.022, per(wood('#33261d', 16)));
    if (L >= 4) R.L(v0, zs + 0.022, v1 + 0.005, zs + 0.13, per({ k: 'namako', c: rgb('#565a62'), z0: zs + 0.022, s: 1 / 14 })); else R.L(v0, zs + 0.022, v1 + 0.004, zs + 0.09, per(clap('#2a2320', 0.034, zs + 0.022)));
    // schietgaten: om beurten rond, driehoekig en hoog
    const zg = zs + (L >= 4 ? 0.155 : 0.13);
    R.rep(6, (a, k) => { if (k % 3 === 0) R.peg(a, zg + 0.025, 0.021, v0 - 0.003, v1 + 0.003, dark()); else if (k % 3 === 1) for (let q = 0; q < 3; q++) R.B(a - 0.024 + q * 0.008, v0 - 0.003, zg + q * 0.014, a + 0.024 - q * 0.008, v1 + 0.003, zg + (q + 1) * 0.014, dark()); else R.B(a - 0.012, v0 - 0.003, zg, a + 0.012, v1 + 0.003, zg + 0.055, dark()); });
    // pannendakje met een nok en ronde dakranden
    const c = (v0 + v1) / 2; R.L(v0 - 0.03, zt - 0.022, v1 + 0.03, zt, per(wood('#33261d', 16))); R.P([[c - 0.115, zt], [c + 0.115, zt], [c + 0.02, zt + 0.085], [c - 0.02, zt + 0.085]], per(kw)); R.hcyl(c, zt + 0.09, 0.02, R.a0, R.a1, plain('#30353c'));
    R.rep(18, (a) => R.peg(a, zt + 0.007, 0.011, c + 0.108, c + 0.12, plain('#5b616a')), 0, 0); if (L >= 5) R.rep(3, (a) => R.peg(a, zt + 0.045, 0.02, c + 0.06, c + 0.085, gold()));
    // binnen: planken op palen met schoren
    R.L(-0.15, H - 0.022, v0, H, per(wood('#8f6f48', 14))); R.L(-0.155, H - 0.045, -0.13, H - 0.022, per(wood('#5a4030', 10)));
    R.rep(3, (a) => { R.cyl(a, -0.135, 0.014, zs, H - 0.03, pole('#5a4030')); R.cap(a, -0.13, zs + 0.03, a, 0.04, H - 0.04, 0.01, pole('#5a4030')); });
    if (v === 1) { stairs(R, -0.04, zs, stone('#a8a398', 0.06, 8), -0.14, 0.4, 5); R.cyl(0.24, 0.24, 0.018, 0, 0.16, stone('#8d8a80')); R.B(0.205, 0.205, 0.16, 0.275, 0.275, 0.22, stone('#9a968c')); R.B(0.19, 0.19, 0.22, 0.29, 0.29, 0.245, stone('#8d8a80')); }
    if (v === 2) { ladder(R, 0.12, H, -0.14, '#5a4030'); const [x, y] = R.xy(-0.02, 0.31); plant.pine(R.s, x, y, 0.045); }
  },
  tower(T, L) {
    const { s, r, H } = T; const kw = M.kawara(L >= 5 ? '#3a404c' : '#474d55'); const dk = plain('#2e3238');
    if (L < 3) { // houten uitkijkpost
      quad((a, b) => s.cap([a * (r + 0.02), b * (r + 0.02), 0], [a * (r - 0.03), b * (r - 0.03), T.Ht + 0.04], 0.022, pole('#4a3426'))); s.box(-r + 0.02, -r + 0.02, 0, r - 0.02, r - 0.02, H * 0.9, L === 1 ? wood('#5a4030', 16) : plaster('#f0eadc')); const z = T.Ht - 0.2;
      s.box(-r - 0.02, -r - 0.02, z - 0.03, r + 0.02, r + 0.02, z, wood('#6b4a30')); for (const c of [1, -1]) { s.box(-r - 0.02, c * (r + 0.01) - 0.01, z, r + 0.02, c * (r + 0.01) + 0.01, z + 0.1, L === 1 ? wood('#8d8648', 24) : wood('#4a3426')); s.box(c * (r + 0.01) - 0.01, -r - 0.02, z, c * (r + 0.01) + 0.01, r + 0.02, z + 0.1, L === 1 ? wood('#8d8648', 24) : wood('#4a3426')); }
      s.hip(-r, -r, r, r, T.Ht + 0.03, 0.17, L === 1 ? K.mat.thatch() : kw, 0.075); s.ell(0, 0, T.Ht + 0.24, 0.02, 0.02, 0.03, dk); return;
    }
    const st = stone(L >= 5 ? '#b3aea2' : '#a29d93', 0.105, 5); const zs = H * 0.72; const q = r + 0.015;
    batter(s, -q - 0.1, -q - 0.1, q + 0.1, q + 0.1, 0, zs * 0.45, 0.055, 0.055, st); batter(s, -q - 0.045, -q - 0.045, q + 0.045, q + 0.045, zs * 0.45, zs, 0.035, 0.035, st);
    const storey = (k, z0, z1, big) => {
      s.box(-k, -k, z0, k, k, z1, plaster(L >= 5 ? '#f8f6f0' : '#f1ede4', z0 - 0.1)); s.box(-k - 0.005, -k - 0.005, z0, k + 0.005, k + 0.005, z0 + (z1 - z0) * 0.4, L >= 4 && big ? { k: 'namako', c: rgb('#565a62'), z0, s: 0.07 } : clap('#221c18', 0.03, z0));
      for (const f of ['x', 'y']) for (const c of [k, -k - 0.012]) s.win(f, c, -k * 0.42, k * 0.42, z0 + (z1 - z0) * 0.5, z0 + (z1 - z0) * 0.82, M.bars());
    };
    const jr = (k, z, h, oh) => { s.box(-k - oh * 0.75, -k - oh * 0.75, z - 0.018, k + oh * 0.75, k + oh * 0.75, z, wood('#33261d')); s.hip(-k, -k, k, k, z, h * 0.3, kw, oh); s.hip(-k * 0.92, -k * 0.92, k * 0.92, k * 0.92, z + h * 0.16, h, kw, oh * 0.25); quad((a, b) => s.cap([a * (k + oh * 0.7), b * (k + oh * 0.7), z + 0.015], [a * (k + oh * 1.02), b * (k + oh * 1.02), z + 0.05], 0.012, dk)); };
    const z1 = zs + 0.3; storey(q, zs, z1, true); jr(q, z1, 0.15, 0.09); let top = z1 + 0.17;
    if (L >= 4) { const k = q * 0.68; storey(k, z1 + 0.09, z1 + 0.29, false); jr(k, z1 + 0.29, 0.15, 0.08); top = z1 + 0.46; }
    s.box(-0.03, -0.012, top - 0.01, 0.03, 0.012, top + 0.025, dk); if (L >= 5) for (const a of [-0.03, 0.03]) s.rcone([a, 0, top + 0.02], [a * 1.5, 0, top + 0.075], 0.014, 0.006, gold()); // shachihoko
  },
  post(T, L) { const { s, H } = T; const kw = M.kawara('#474d55'); if (L < 3) { s.box(-0.1, -0.1, 0, 0.1, 0.1, H + 0.1, L === 1 ? wood('#5a4030') : plaster('#f0eadc')); s.hip(-0.1, -0.1, 0.1, 0.1, H + 0.1, 0.1, L === 1 ? K.mat.thatch() : kw, 0.05); return; } const zs = H * 0.66; batter(s, -0.27, -0.27, 0.27, 0.27, 0, zs, 0.09, 0.09, stone('#a29d93', 0.105, 5)); s.box(-0.17, -0.17, zs, 0.17, 0.17, H + 0.17, plaster('#f1ede4', zs)); s.box(-0.175, -0.175, zs, 0.175, 0.175, zs + 0.1, clap('#221c18', 0.03, zs)); s.hip(-0.17, -0.17, 0.17, 0.17, H + 0.17, 0.15, kw, 0.07); },
};

// ---------- China: aangestampte leem → grijze baksteen zoals de Grote Muur, waterspuwers, rode balken, groene en gele pannen ----------
STYLE.chinese = {
  wall(R, L, v) {
    const H = wallH(L); const RED = '#a8281e'; const roofC = L >= 5 ? '#d29f2a' : '#3f7a55';
    if (L < 3) {
      R.P([[-0.03, 0], [0.19, 0], [0.12, H], [0.0, H]], per(clap(L === 1 ? '#b48a5a' : '#bd9564', 0.064), v)); // lagen aangestampte aarde
      R.rep(4, (a, k) => { for (const z of [H * 0.35, H * 0.75]) if ((k + (z > H / 2 ? 1 : 0)) % 2) R.peg(a, z, 0.012, 0.09, 0.19 - (z / H) * 0.07 + 0.012, pole('#6b4a2c')); }); // stompjes van de bekisting
      if (L === 1) { R.P([[-0.03, H], [0.15, H], [0.06, H + 0.06]], per(K.mat.thatch())); R.rep(9, (a, k) => { R.cap(a, 0.06, H, a + (k % 2 ? 0.02 : -0.02), 0.075, H + 0.15, 0.011, pole('#a59a5a')); }); }
      else { R.P([[0.05, 0], [0.2, 0], [0.183, 0.1], [0.05, 0.1]], per(brick('#7f7b75', 0.034, 12))); R.L(0.0, H, 0.12, H + 0.06, per(brick('#8a857e', 0.03, 12))); R.P([[-0.03, H + 0.06], [0.15, H + 0.06], [0.06, H + 0.12]], per(kawara('#5d5c5a', 18))); }
      R.L(-0.15, 0, -0.02, LEDGE, per(clap('#a57f50', 0.064))); R.L(-0.155, LEDGE, -0.01, LEDGE + 0.01, per(wood('#9a7446', 14)));
      if (v === 1) stairs(R, 0, LEDGE, clap('#b48a5a', 0.05), -0.15, 0.42, 5); if (v === 2) { weeds(R, 0.1, 0.22, 1.2); for (const a of [-0.14, -0.1]) R.cap(a, 0.22, 0, a + 0.02, 0.22, 0.36, 0.007, pole('#8aa04c')); }
      return;
    }
    const gb = L >= 5 ? '#98938b' : L >= 4 ? '#8e8982' : '#86817a'; const m = per(brick(gb, 0.034, 11), v); const ft = per(stone(L >= 5 ? '#e4dfd4' : '#a5a097', 0.08, 5), v);
    R.P([[-0.13, 0.15], [0.182, 0.15], [0.142, H], [-0.13, H]], m); R.P([[-0.13, 0], [0.215, 0], [0.2, 0.16], [-0.13, 0.16]], ft);
    walk(R, H, brick('#9d978d', 0.1, 9), -0.13, 0.11); R.L(-0.142, H - 0.03, -0.095, H + 0.06, m); R.L(-0.148, H + 0.06, -0.089, H + 0.072, per(stone('#b5b0a5', 0.05, 5)));
    // lijst, borstwering en hoge kantelen met een kijkgat
    if (L >= 4) { // beschilderde balk onder de borstwering
      R.L(0.1, H - 0.105, 0.17, H - 0.025, frieze(L >= 5 ? 'cloud' : 'fret', H - 0.098, H - 0.032, L >= 5 ? 6 : 12, L >= 5 ? '#23598c' : '#2f6f5f', L >= 5 ? '#f0dca0' : '#e2c25a', '#c83a28', { re: 0.4 }));
      for (const z of [H - 0.118, H - 0.027]) R.L(0.1, z, 0.178, z + 0.014, plain(RED)); R.rep(8, (a) => R.B(a - 0.012, 0.16, H - 0.013, a + 0.012, 0.19, H + 0.008, plain('#2f8a6a')));
    } else R.L(0.1, H - 0.05, 0.166, H - 0.028, per(stone('#b5b0a5', 0.05, 5)));
    R.L(0.105, H - 0.013, 0.166, H + 0.055, m);
    R.rep(4, (a) => { R.B(a - 0.088, 0.105, H + 0.055, a + 0.088, 0.166, H + 0.175, m); R.B(a - 0.018, 0.103, H + 0.085, a + 0.018, 0.168, H + 0.125, dark());
      if (L >= 5) { R.P([[0.082, H + 0.175], [0.19, H + 0.175], [0.136, H + 0.215]], tiles(roofC, 20), a - 0.1, a + 0.1); } else R.P([[0.095, H + 0.175], [0.176, H + 0.175], [0.136, H + 0.195]], per(stone('#b5b0a5', 0.05, 5)), a - 0.094, a + 0.094); });
    R.rep(2, (a) => { R.peg(a, H - 0.15, 0.018, 0.12, 0.245, stone('#c9c4b9')); if (L >= 4) { R.ell(a, 0.245, H - 0.143, 0.024, 0.03, 0.026, stone('#d5d0c6')); } }, 0.5); // waterspuwers (4: een drakenkop)
    if (v === 1) { R.P([[0.05, 0], [0.27, 0], [0.225, H * 0.9], [0.05, H * 0.9]], m, -0.085, 0.085); R.B(-0.095, 0.05, H * 0.9, 0.095, 0.235, H * 0.9 + 0.02, ft); stairs(R, 0, H, brick('#9d978d')); }
    if (v === 2) { niches(R, 2, -0.131, 0.03, H * 0.72, 0.11, m, plain('#4f4a45')); if (L >= 4) for (const a of [-0.12, 0.12]) { R.cap(a, 0.16, H - 0.12, a, 0.215, H - 0.12, 0.006, wood('#5a3a1e')); R.cap(a, 0.212, H - 0.12, a, 0.212, H - 0.16, 0.003, dark()); R.ell(a, 0.212, H - 0.195, 0.032, 0.032, 0.036, plain('#d2331f')); R.cyl(a, 0.212, 0.014, H - 0.24, H - 0.228, gold()); } else weeds(R, 0.0, 0.25); }
  },
  tower(T, L) {
    const { s, r, H } = T; const RED = '#a8281e'; const st = { roofC: L >= 5 ? '#d29f2a' : '#3f7a55', wood: '#8e2a20', trim: RED };
    if (L < 3) {
      batter(s, -r - 0.05, -r - 0.05, r + 0.05, r + 0.05, 0, H + 0.04, 0.05, 0.05, clap('#b48a5a', 0.064)); if (L === 2) batter(s, -r - 0.056, -r - 0.056, r + 0.056, r + 0.056, 0, 0.1, 0.012, 0.012, brick('#7f7b75', 0.034, 12));
      const z = H + 0.04; quad((a, b) => s.cyl(a * (r - 0.02), b * (r - 0.02), 0.018, z, z + 0.26, pole(L === 2 ? '#7a3024' : '#6b4a2c'))); for (const c of [1, -1]) { s.box(-r, c * (r - 0.02) - 0.008, z, r, c * (r - 0.02) + 0.008, z + 0.09, wood('#8a6238')); s.box(c * (r - 0.02) - 0.008, -r, z, c * (r - 0.02) + 0.008, r, z + 0.09, wood('#8a6238')); }
      K.cnRoof(s, st, -r, -r, r, r, z + 0.26, 0.24, L, false); return;
    }
    const gb = L >= 5 ? '#98938b' : L >= 4 ? '#8e8982' : '#86817a'; const m = brick(gb, 0.034, 11); const ft = stone(L >= 5 ? '#e4dfd4' : '#a5a097', 0.08, 5); const z = H + 0.12; const q = r + 0.03;
    batter(s, -r - 0.09, -r - 0.09, r + 0.09, r + 0.09, 0, 0.17, 0.02, 0.02, ft); batter(s, -r - 0.065, -r - 0.065, r + 0.065, r + 0.065, 0.16, z, 0.05, 0.05, m);
    for (const f of ['x', 'y']) { const c = r + 0.035; s.win(f, c - 0.012, -0.045, 0.045, H * 0.42, H * 0.42 + 0.12, dark()); if (f === 'x') s.ell(c, 0, H * 0.42 + 0.12, 0.004, 0.045, 0.045, dark(), H * 0.42 + 0.12); else s.ell(0, c, H * 0.42 + 0.12, 0.045, 0.004, 0.045, dark(), H * 0.42 + 0.12); }
    s.box(-q - 0.01, -q - 0.01, z - 0.02, q + 0.01, q + 0.01, z + 0.01, ft); crown(q - 0.015, 4, (x, y, ax) => { const [w, d] = ax === 'x' ? [0.045, 0.018] : [0.018, 0.045]; s.box(x - w, y - d, z + 0.01, x + w, y + d, z + 0.12, m); });
    // wachthuisje met rode zuilen en een gebogen dak (vanaf 5 met een tweede dak)
    const k = r - 0.035; const zr = z + (L >= 4 ? 0.3 : 0.26); s.box(-k + 0.03, -k + 0.03, z, k - 0.03, k - 0.03, zr, plaster('#efe6d2', z - 0.1)); for (const f of ['x', 'y']) for (const c of [k - 0.03, -k + 0.018]) s.win(f, c, -0.05, 0.05, z + 0.13, z + 0.23, { k: 'bars', c: rgb('#8e2a20') });
    quad((a, b) => s.cyl(a * k, b * k, 0.017, z, zr, plain(RED))); s.box(-k - 0.012, -k - 0.012, zr - 0.045, k + 0.012, k + 0.012, zr, L >= 4 ? frieze('fret', zr - 0.043, zr - 0.002, 14, '#2f6f5f', '#e2c25a', '#c83a28', { per: 0, re: 0.3 }) : plain(RED));
    const lv = Math.min(4, L); const t1 = K.cnRoof(s, st, -k, -k, k, k, zr, L >= 5 ? 0.12 : 0.26, lv, false);
    if (L >= 5) { const k2 = k * 0.62; s.box(-k2, -k2, zr + 0.05, k2, k2, zr + 0.17, plain(RED)); K.cnRoof(s, st, -k2, -k2, k2, k2, zr + 0.17, 0.24, 4, false); s.ell(0, 0, zr + 0.4, 0.022, 0.022, 0.03, gold()); } else T.flag = L >= 4 ? [0, 0, t1 - 0.02] : null;
  },
  post(T, L) { const { s, H } = T; const m = L < 3 ? clap('#b48a5a', 0.064) : brick('#8e8982', 0.034, 11); const h = H + (L < 3 ? 0.1 : 0.17); batter(s, -0.23, -0.23, 0.23, 0.23, 0, h, 0.05, 0.05, m); K.cnRoof(s, { roofC: '#3f7a55', wood: '#8e2a20', trim: '#a8281e' }, -0.15, -0.15, 0.15, 0.15, h, 0.16, Math.min(3, Math.max(1, L)), false); },
};

// ---------- Turken: schanskorven en palen → kalksteen met banden van rode baksteen, Iznik-tegels, loden spitsen met een halve maan ----------
STYLE.turks = {
  wall(R, L, v) {
    const H = wallH(L); const BR = '#a8553a';
    if (L < 3) { // palanka: gevlochten schanskorven vol aarde, met gepunte palen ertussen
      if (L === 2) R.P([[0.0, 0], [0.2, 0], [0.18, 0.12], [0.0, 0.12]], per(stone('#b9ad97', 0.055, 8), v));
      R.rep(7, (a, k) => { R.cyl(a, 0.11, 0.064, L === 2 ? 0.1 : 0, H * (L === 2 ? 0.86 : 0.7), { k: 'wicker', c: rgb(k % 2 ? '#a0794a' : '#93703f') }); R.ell(a, 0.11, H * (L === 2 ? 0.86 : 0.7), 0.058, 0.058, 0.03, { k: 'dirt', c: rgb('#7d6240') }); });
      R.rep(7, (a, k) => { const hh = H + 0.05 + (k % 3) * 0.015; R.cyl(a, 0.035, 0.036, 0, hh, pole('#7f5f3a')); R.cone(a, 0.035, 0.036, hh, hh + 0.07, plain('#c39a62')); }, 0.5); R.hcyl(0.0, H * 0.8, 0.016, R.a0, R.a1, pole('#5f4228'));
      R.L(-0.15, LEDGE - 0.02, 0.0, LEDGE, per(wood('#9a6f40', 14))); R.rep(2, (a) => { R.cyl(a, -0.13, 0.016, 0, LEDGE - 0.02, pole('#6b4a2c')); }, 0.5);
      if (v === 1) ladder(R, 0.1, LEDGE, -0.14); if (v === 2) for (const [a, k] of [[-0.12, 1], [0.0, 0.8]]) R.ell(a, 0.24, 0.02, 0.06 * k, 0.035, 0.03, cloth('#b9a57c'));
      return;
    }
    const sc = L >= 5 ? '#f0ebe0' : L >= 4 ? '#e4dac4' : '#d9cdb4'; const m = per(stone(sc, 0.07, 6), v); const br = per(brick(L >= 5 ? '#b4603f' : BR, 0.022, 12));
    R.P([[-0.13, 0], [0.21, 0], [0.145, 0.16], [0.145, H], [-0.13, H]], m);
    for (const f of [0.36, 0.66]) { R.L(-0.133, H * f, 0.149, H * f + 0.066, br); } // banden van rode baksteen, ook binnen
    walk(R, H, stone('#cfc3a9', 0.125, 6), -0.13, 0.11, stone('#d2c6ac', 0.06, 5));
    if (L >= 4) { R.L(0.1, H - 0.115, 0.158, H - 0.02, frieze('tulip', H - 0.11, H - 0.025, 10, '#f2efe6', '#2a5fa8', '#c23a2a', { gl: 1, re: 0.3 })); for (const z of [H - 0.13, H - 0.02]) R.L(0.1, z, 0.166, z + 0.014, L >= 5 ? gold() : tilew('#2a8a9a')); } else R.L(0.1, H - 0.05, 0.164, H - 0.022, per(stone('#e6dcc6', 0.05, 5)));
    R.L(0.105, H - 0.006, 0.165, H + 0.055, m);
    R.rep(5, (a) => { R.B(a - 0.06, 0.105, H + 0.055, a + 0.06, 0.165, H + 0.13, m); R.B(a - 0.061, 0.103, H + 0.085, a + 0.061, 0.167, H + 0.101, br); // kanteel met een dakje als een speerpunt
      const [x0, y0] = R.xy(a - 0.06, 0.105); const [x1, y1] = R.xy(a + 0.06, 0.165); R.s.hip(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), H + 0.13, 0.06, L >= 5 ? K.mat.glaze('#7a828b') : m, 0.006); if (L >= 5) R.ell(a, 0.135, H + 0.2, 0.012, 0.012, 0.016, gold()); });
    if (v === 1) { const [x, y] = R.xy(0, 0.12); R.s.frustum(x, y, 0.125, 0.1, 0, H * 0.95, { ...stone(sc, 0.07, 6), rd: 1 }, null, true); for (const f of [0.36, 0.66]) R.s.cyl(x, y, 0.113 - f * 0.008, H * f, H * f + 0.066, { ...brick(BR, 0.022, 12), rd: 1 }); R.s.cone(x, y, 0.105, H * 0.95, H * 0.95 + 0.07, m); stairs(R, 0, H, stone('#d9cdb4', 0.07, 6)); }
    if (v === 2) { archRow(R, 2, 0.149, 0.15, H * 0.92, 0.075, plain('#b5a888'), null); niches(R, 3, -0.134, 0.04, H * 0.6, 0.085, m, plain('#a89a7c')); weeds(R, 0.0, 0.24); }
  },
  tower(T, L) {
    const { s, H } = T; const r = T.r + 0.012; const Ht = T.Ht + (L >= 3 ? 0.04 : 0); const BR = '#a8553a'; const rd = (x) => ({ ...x, rd: 1 });
    if (L < 3) {
      s.box(-r + 0.02, -r + 0.02, 0, r - 0.02, r - 0.02, Ht - 0.2, K.mat.logs('#8a6238')); if (L === 2) batter(s, -r - 0.03, -r - 0.03, r + 0.03, r + 0.03, 0, 0.16, 0.03, 0.03, stone('#b9ad97', 0.055, 8)); quad((a, b) => s.cyl(a * (r + 0.005), b * (r + 0.005), 0.05, 0, H * 0.75, { k: 'wicker', c: rgb('#9a7444') }));
      const q = r + 0.03; s.box(-q, -q, Ht - 0.22, q, q, Ht - 0.19, wood('#6b4a2c')); quad((a, b) => s.cyl(a * (q - 0.015), b * (q - 0.015), 0.015, Ht - 0.2, Ht + 0.05, pole('#6b4a2c'))); for (const c of [1, -1]) { s.box(-q, c * q - 0.01, Ht - 0.19, q, c * q + 0.01, Ht - 0.09, wood('#94693a')); s.box(c * q - 0.01, -q, Ht - 0.19, c * q + 0.01, q, Ht - 0.09, wood('#94693a')); }
      s.cone(0, 0, q * 1.28, Ht + 0.04, Ht + 0.28, cloth('#9c3226')); s.ell(0, 0, Ht + 0.29, 0.018, 0.018, 0.022, L === 2 ? gold() : wood('#6b4a2c')); return;
    }
    const sc = L >= 5 ? '#f0ebe0' : L >= 4 ? '#e4dac4' : '#d9cdb4'; const m = rd(stone(sc, 0.07, 6)); const br = rd(brick(BR, 0.022, 12));
    s.frustum(0, 0, r + 0.07, r + 0.01, 0, 0.18, m, null, true); s.cyl(0, 0, r, 0.16, Ht, m); for (const f of [0.36, 0.66, 1.08]) s.cyl(0, 0, r + 0.005, H * f, H * f + 0.066, br);
    s.frustum(0, 0, r, r + 0.045, Ht - 0.09, Ht - 0.02, m, null, true); s.cyl(0, 0, r + 0.045, Ht - 0.02, Ht + 0.045, L >= 4 ? rd(frieze('tulip', Ht - 0.018, Ht + 0.043, 11, '#f2efe6', '#2a5fa8', '#c23a2a', { gl: 1, re: 0.3, per: 0 })) : m);
    const n = 10; for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832; const x = Math.cos(a) * (r + 0.015); const y = Math.sin(a) * (r + 0.015); s.box(x - 0.032, y - 0.032, Ht + 0.045, x + 0.032, y + 0.032, Ht + 0.11, m); s.hip(x - 0.032, y - 0.032, x + 0.032, y + 0.032, Ht + 0.11, 0.045, m, 0.002); }
    for (const a of [0.12, 0.785, 1.45]) for (const z of [H * 0.5, H + 0.18]) s.box(Math.cos(a) * r - 0.014, Math.sin(a) * r - 0.014, z, Math.cos(a) * r + 0.014, Math.sin(a) * r + 0.014, z + 0.1, dark());
    if (L === 3) { T.flag = null; return; }
    const top = Ht + 0.045 + (L >= 5 ? 0.62 : 0.5); s.cyl(0, 0, r - 0.045, Ht + 0.04, Ht + 0.13, m); s.cone(0, 0, r - 0.015, Ht + 0.13, top, K.mat.glaze('#6f7780')); K.alem(s, 0, 0, top - 0.01, L >= 5 ? 0.95 : 0.7);
  },
  post(T, L) { const { s, H } = T; if (L < 3) { s.cyl(0, 0, 0.15, 0, H * 0.9, { k: 'wicker', c: rgb('#9a7444') }); s.ell(0, 0, H * 0.9, 0.14, 0.14, 0.05, { k: 'dirt', c: rgb('#7d6240') }); return; } const m = { ...stone(L >= 5 ? '#f0ebe0' : '#e4dac4', 0.07, 6), rd: 1 }; s.frustum(0, 0, 0.24, 0.2, 0, H + 0.15, m, null, true); for (const f of [0.36, 0.66]) s.cyl(0, 0, 0.232 - f * 0.03, H * f, H * f + 0.066, { ...brick('#a8553a', 0.022, 12), rd: 1 }); s.cone(0, 0, 0.21, H + 0.15, H + 0.32, L >= 4 ? K.mat.glaze('#6f7780') : m); },
};

STYLE.vikings = vikingStyle; // palissade op een stenen wal, schilden, snijwerk en drakenkoppen (vikings3d.js)

// ---------- scène van één muurstuk ----------
export function wallTileScene(p) {
  const s = new Scene(); const st = STYLE[p.civ] || STYLE.none; const L = Math.max(1, Math.min(5, p.level || 1));
  const [e, so, w, n] = p.m; const o = p.o; const J = 0.17; // J = zo ver steken de armen van een hoek door het midden
  const v = p.t ? 0 : p.v || 0; const X = e || w; const Y = so || n; const H = wallH(L);
  // aan een poort begint de muur pas aan de buitenkant van haar toren (die staat 0,1 op deze tegel)
  const lo = (d) => (d === 1 ? -0.5 - EXT : d === 2 ? -0.46 : -J); const hi = (d) => (d === 1 ? 0.5 + EXT : d === 2 ? 0.46 : J);
  if (X) st.wall(run(s, 'x', o[0], e && !w && !Y ? -0.02 : lo(w), w && !e && !Y ? 0.02 : hi(e), v), L, Y ? 0 : v);
  if (Y) st.wall(run(s, 'y', o[1], so && !n && !X ? -0.02 : lo(n), n && !so && !X ? 0.02 : hi(so), v), L, X ? 0 : v);
  const T = { s, L, H, Ht: towH(L), corner: p.t !== 1, r: p.t === 1 ? 0.185 : 0.215, o, m: p.m, torch: null, flag: null };
  if (p.t) { st.tower(T, L); if (p.t === 2 && !T.torch) T.torch = torches(T, T.r, L >= 3 ? H * 0.62 : H * 0.6); } else if ((X && Y) || !(X || Y)) st.post(T, L);
  s.anchors = {};
  if (T.torch) T.torch.forEach((a, i) => { s.anchors[`torch${i}`] = a; });
  if (T.flag && p.t === 2) s.anchors.flag = T.flag;
  return s;
}
const OV = 0.03; // zo ver loopt een beeld over in de volgende tegel (die erna getekend wordt): zo is er nooit een kier
export const keepTile = (x, y) => x >= -0.5 && y >= -0.5 && x < 0.5 + OV && y < 0.5 + OV;
// Enkel wat vóór een soldaat op de weergang staat (borstwering, kantelen, palen aan de kant van de kijker): siegeview.js tekent dat
// over zijn benen. Bij een muur waarvan je de binnenkant ziet, is dat enkel de lage rand.
export const keepFront = (p) => {
  const lo = p.level >= 3; const z0 = (lo ? wallH(p.level) : LEDGE) + 0.005; const c = lo ? 0.05 : 0.01; const X = p.m[0] || p.m[2]; const Y = p.m[1] || p.m[3];
  return (x, y, z) => z > z0 && keepTile(x, y) && ((X && y > c) || (Y && x > c));
};
export const TILE_BOX = [-0.5, -0.5, 0, 0.5 + OV, 0.5 + OV, 2.4];
