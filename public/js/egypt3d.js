// Gebouwen van Egypte in 3D (zie civkit.js voor de afspraken): witgekalkte leemhuizen met schuine muren, rieten
// zonneschermen en windvangers op het dak, papyruszuilen, koepelvormige graanschuren, een tempel met twee pylonen als
// burcht en een piramide met een gouden top als monument.
import { K, M, batter, flatRoof, plant } from './civkit.js';

const C = {
  white: '#efe8d8', grey: '#e2dccb', mud: '#b8936a', mudL: '#c6a477', sand: '#d8bf8a', sandL: '#e6d3a8',
  reed: '#d9c08a', blue: '#2f6fb5', red: '#b8402c', post: '#6b4f33', clay: '#a8583a', dark: '#2a231c', cap: '#8fb07a', capG: '#d9b04a',
};
const wm = (z0, z1, c = C.white) => M.white(c, z0, z1);
const mud = (c = C.mud) => M.mud(c);
const sand = (c = C.sand) => K.mat.stone(c);
const reed = (c = C.reed) => ({ k: 'thatch', c: K.rgb(c) });
const pl = (c) => K.mat.plain(c);
const doorM = () => K.mat.door('#4a3422');

// ---------- vormen ----------
// Blok, met schuine muren als t > 0. at(kant, z) = waar de muur staat op hoogte z (voor deuren en ramen).
function blk(s, x0, y0, x1, y1, z0, z1, m, t = 0) {
  if (t > 0) batter(s, x0, y0, x1, y1, z0, z1, t, t, m); else s.box(x0, y0, z0, x1, y1, z1, m);
  const f = (z) => (t * (z - z0)) / (z1 - z0);
  return {
    x0, y0, x1, y1, z0, z1, t,
    at: (side, z) => (side === '+x' ? x1 - f(z) : side === '-x' ? x0 + f(z) : side === '+y' ? y1 - f(z) : y0 + f(z)),
  };
}
// deur of raam in een (schuine) muur: dik genoeg om over de helling heen te steken
function hole(s, b, side, a0, a1, z0, z1, m = 'win') {
  const p0 = b.at(side, z0); const p1 = b.at(side, z1);
  const d = Math.abs(p0 - p1) + 0.012;
  const c = side[0] === '+' ? Math.min(p0, p1) : Math.min(p0, p1) - 0.008;
  return s.win(side[1], c, a0, a1, z0, z1, m, d);
}
// kleine hoge raampjes op de kanten (gebouwen draaien); skip = kanten die al iets hebben
function windows(s, b, z, h = 0.07, w = 0.06, skip = '') {
  const mx = (b.x0 + b.x1) / 2; const my = (b.y0 + b.y1) / 2;
  for (const side of ['+x', '-x', '+y', '-y']) {
    if (skip.includes(side)) continue;
    const m = side[1] === 'x' ? my : mx;
    hole(s, b, side, m - w / 2, m + w / 2, z, z + h);
  }
}
// plat dak met borstwering, op de bovenkant van een blok
function roofOn(s, b, m, rim = 0.03, rimH = 0.045) {
  return flatRoof(s, b.x0 + b.t, b.y0 + b.t, b.x1 - b.t, b.y1 - b.t, b.z1, m, rim, rimH);
}
// rieten zonnescherm op palen
function shade(s, x0, y0, x1, y1, z0, z1, posts = null, c = C.reed) {
  const P = posts || [[x0, y0], [x1, y0], [x0, y1], [x1, y1]];
  for (const [x, y] of P) s.box(x - 0.012, y - 0.012, z0, x + 0.012, y + 0.012, z1, K.mat.wood(C.post));
  s.box(x0 - 0.03, y0 - 0.03, z1, x1 + 0.03, y1 + 0.03, z1 + 0.022, reed(c));
}
// windvanger (malqaf) op het dak, de opening naar voren; geeft de top terug
function vent(s, x, y, z, k = 1, c = C.white) {
  const w = 0.04 * k; const h = 0.11 * k;
  s.box(x - w, y - w, z, x + w, y + w, z + h, wm(z, z + h, c));
  s.box(x - w * 0.6, y + w - 0.004, z + h * 0.45, x + w * 0.6, y + w + 0.006, z + h * 0.9, pl(C.dark));
  return z + h;
}
// blauw-rood beschilderde band rond een blok (goud op niveau 5)
function paint(s, x0, y0, x1, y1, z, gold = false) {
  s.box(x0 - 0.006, y0 - 0.006, z, x1 + 0.006, y1 + 0.006, z + 0.022, gold ? K.mat.gold() : pl(C.blue));
  s.box(x0 - 0.004, y0 - 0.004, z - 0.012, x1 + 0.004, y1 + 0.004, z, pl(C.red));
}
// papyruszuil: schacht met een uitlopend kapiteel
function papyrus(s, x, y, z, h, r = 0.028, capC = C.cap, shaftC = '#f1ebdc') {
  s.cyl(x, y, r, z, z + h * 0.8, wm(z, z + h, shaftC));
  s.frustum(x, y, r * 0.95, r * 1.8, z + h * 0.8, z + h, pl(capC), null, true);
}
// afgeronde kantelen (Egyptische leemmuren) langs de rand van een blok
function merlons(s, x0, y0, x1, y1, z, m, step = 0.11, r = 0.03, h = 0.06) {
  const d = r * 0.8;
  for (let x = x0 + step / 2; x < x1 - step / 4; x += step) { s.ell(x, y0 + d, z, r, d, h, m, z); s.ell(x, y1 - d, z, r, d, h, m, z); }
  for (let y = y0 + step * 1.5; y < y1 - step; y += step) { s.ell(x0 + d, y, z, d, r, h, m, z); s.ell(x1 - d, y, z, d, r, h, m, z); }
}
function jars(s, x, y, n = 2) {
  for (let k = 0; k < n; k++) s.ell(x + (k % 2) * 0.06, y - Math.floor(k / 2) * 0.06 - (k % 2) * 0.02, 0.05, 0.034, 0.034, 0.05, pl(k % 3 === 2 ? '#c27a48' : C.clay));
}
function basket(s, x, y) { s.ell(x, y, 0.03, 0.07, 0.07, 0.035, reed()); }
// vlaggenmast met een wimpel; geeft de top terug
function pennant(s, x, y, z0, h, c = C.red, gold = false) {
  s.cyl(x, y, 0.011, z0, z0 + h, K.mat.wood('#6b4523'));
  s.box(x, y - 0.004, z0 + h - 0.17, x + 0.07, y + 0.004, z0 + h - 0.03, pl(c));
  if (gold) s.ell(x, y, z0 + h + 0.015, 0.018, 0.018, 0.02, K.mat.gold());
  return [x, y, z0 + h];
}
// obelisk met een piramidion (goud vanaf niveau 5)
function obelisk(s, x, y, h, w = 0.045, gold = false) {
  s.box(x - w * 1.6, y - w * 1.6, 0, x + w * 1.6, y + w * 1.6, 0.06, sand('#c8ad78'));
  batter(s, x - w, y - w, x + w, y + w, 0.06, h, w * 0.25, w * 0.25, sand('#e2cc96'));
  s.hip(x - w * 0.75, y - w * 0.75, x + w * 0.75, y + w * 0.75, h, w * 1.6, gold ? K.mat.gold() : sand(C.sand), 0);
}
// graanschuur: een bijenkorfkoepel met een luikje bovenaan (zb = hoogte van de vloer)
function granary(s, x, y, r, h, m = null, gold = false, zb = 0) {
  const zc = zb + h * 0.3; const zt = zb + h;
  const mm = m || wm(zb, zt);
  s.cyl(x, y, r, zb, zc, mm);
  s.ell(x, y, zc, r, r, zt - zc, mm, zc);
  s.box(x - r * 0.25, y + r * 0.55, zb + h * 0.62, x + r * 0.25, y + r * 0.86, zb + h * 0.76, pl(C.dark));
  if (gold) s.ell(x, y, zt + 0.01, 0.02, 0.02, 0.03, K.mat.gold());
}
// vierkante toren met schuine muren en afgeronde kantelen; geeft de bovenkant terug
function mudTower(s, x, y, w, h, L, m = null) {
  const tm = m || (L >= 5 ? sand(C.sandL) : mud(C.mud));
  const b = blk(s, x - w, y - w, x + w, y + w, 0, h, tm, w * 0.12);
  const iw = w - w * 0.12;
  s.box(x - iw - 0.015, y - iw - 0.015, h, x + iw + 0.015, y + iw + 0.015, h + 0.03, tm);
  if (L >= 3) paint(s, x - iw, y - iw, x + iw, y + iw, h - 0.06, L >= 5);
  merlons(s, x - iw - 0.015, y - iw - 0.015, x + iw + 0.015, y + iw + 0.015, h + 0.03, tm, 0.09, 0.025, 0.05);
  hole(s, b, '+y', x - 0.025, x + 0.025, h * 0.55, h * 0.55 + 0.09);
  hole(s, b, '+x', y - 0.025, y + 0.025, h * 0.55, h * 0.55 + 0.09);
  if (L >= 5) s.hip(x - iw * 0.6, y - iw * 0.6, x + iw * 0.6, y + iw * 0.6, h + 0.03, 0.12, K.mat.gold(), 0);
  return h + 0.03;
}
function ground(s, x0, y0, x1, y1, c = '#c9ad7c') { K.ground(s, x0, y0, x1, y1, c); }
function banners(s, L, spots) {
  if (L < 4) return;
  spots.forEach(([x, y, face], i) => K.bannerCloth(s, x, y, 0.3, 0.26, i % 2 ? C.red : C.blue, face));
}
// lage leemmuur langs de voorkant (met een opening) en de rechterkant van een erf van 2x2
function yardWall(s, L) {
  if (L <= 1) { K.fenceLine(s, -0.95, 0.95, -0.15, 0.95, 0.16, '#7a5a3a'); K.fenceLine(s, 0.15, 0.95, 0.95, 0.95, 0.16, '#7a5a3a'); return; }
  const m = mud(C.mudL);
  s.box(-0.97, 0.92, 0, -0.18, 0.97, 0.2, m); s.box(0.18, 0.92, 0, 0.97, 0.97, 0.2, m); s.box(0.92, -0.3, 0, 0.97, 0.92, 0.2, m);
  for (const x of [-0.18, 0.18]) s.ell(x, 0.945, 0.2, 0.035, 0.035, 0.04, L >= 5 ? K.mat.gold() : m, 0.2);
}
// kraam met een schuin doek (of riet) en waren
function stall(s, x, y, k, reedTop = false) {
  const cols = [[C.blue, '#f1ece0'], [C.red, '#f1ece0'], ['#2e7d4f', '#f1ece0'], ['#d9a441', '#f1ece0']];
  for (const [dx, dy, h] of [[-0.13, -0.1, 0.33], [0.13, -0.1, 0.33], [-0.13, 0.1, 0.27], [0.13, 0.1, 0.27]]) s.box(x + dx - 0.01, y + dy - 0.01, 0, x + dx + 0.01, y + dy + 0.01, h, K.mat.wood(C.post));
  s.box(x - 0.13, y - 0.02, 0, x + 0.13, y + 0.1, 0.12, K.mat.wood('#8a6a44'));
  const [c1, c2] = cols[k % cols.length];
  const m = reedTop ? reed() : K.mat.cloth(c1, c2, true);
  // schuin doek: van 0,34 achteraan naar 0,27 vooraan
  const yb = y - 0.13; const kk = 0.07 / 0.26;
  s.poly([[0, kk, 1, 0.355 + kk * yb], [0, -kk, -1, -(0.34 + kk * yb)], [-1, 0, 0, -(x - 0.15)], [1, 0, 0, x + 0.15], [0, -1, 0, -yb], [0, 1, 0, y + 0.13]],
    [x - 0.15, yb, 0.26, x + 0.15, y + 0.13, 0.36], m);
  const goods = [['#d9483b', '#e9b93a', '#6ba33a'], ['#e8d9b0', '#c49a62', '#8a5a30'], ['#7a3a8a', '#2c5fae', '#e8e0cc'], ['#f2c230', '#d9483b', '#efe6d2']][k % 4];
  goods.forEach((c, i) => s.ell(x + (i - 1) * 0.07, y + 0.04, 0.14, 0.032, 0.032, 0.026, pl(c)));
}
// strijdwagen (werkplaats); done = af, met een wand en een dissel
function chariot(s, x, y, done = true) {
  s.box(x - 0.09, y - 0.08, 0.09, x + 0.05, y + 0.08, 0.13, K.mat.wood('#8a5f33'));
  if (done) s.box(x - 0.09, y - 0.08, 0.13, x - 0.06, y + 0.08, 0.24, K.mat.wood('#a8743f'));
  for (const wy of [y - 0.1, y + 0.1]) s.hcyl('y', x - 0.02, 0.08, 0.08, wy - 0.012, wy + 0.012, K.mat.wood('#5a3a1e'));
  if (done) s.cap([x + 0.05, y, 0.11], [x + 0.32, y, 0.16], 0.01, K.mat.wood('#6b4523'));
}

// ---------- gebouwen ----------
// Huis: 1 klein gekalkt leemhuis met een rieten scherm op het dak; 2 een stenen voet, een bovenverdieping met een
// windvanger en een buitentrap; 3 een groter huis met een papyrusportiek, een beschilderde band, een palm en een vijver;
// 4 een aanbouw rechts met een dakterras en vaandels; 5 een torentje met een gouden top en vuurschalen.
function house(s, st, L, v = 0) {
  const tint = (c) => K.tint(c, v === 1 ? -0.035 : v === 2 ? 0.025 : 0);
  if (L <= 1) {
    ground(s, -0.42, -0.36, 0.42, 0.42);
    const b = blk(s, -0.26, -0.24, 0.22, 0.22, 0, 0.34, wm(0, 0.34, tint(C.grey)), 0.02);
    roofOn(s, b, wm(0, 0.4, tint(C.grey)));
    const sx = v === 2 ? -0.04 : -0.19;
    shade(s, sx, -0.17, sx + 0.17, 0.06, 0.37, 0.52);
    hole(s, b, '+y', -0.1, 0.02, 0, 0.22, doorM());
    windows(s, b, 0.2, 0.06, 0.05, '+y');
    jars(s, 0.28, 0.3, v === 1 ? 3 : 2);
    return { smoke: [0.1, -0.12, 0.4] };
  }
  if (L === 2) {
    s.box(-0.38, -0.32, 0, 0.32, 0.32, 0.05, sand());
    const b = blk(s, -0.35, -0.29, 0.29, 0.29, 0.05, 0.37, wm(0.05, 0.37, tint(C.white)), 0.02);
    roofOn(s, b, wm(0, 0.45, tint(C.white)));
    const u = blk(s, -0.31, -0.25, 0.02, 0.06, 0.39, 0.64, wm(0.39, 0.64, tint(C.white)), 0.015);
    roofOn(s, u, wm(0.39, 0.7, tint(C.white)));
    const vt = vent(s, -0.12, -0.12, 0.665, 0.9);
    shade(s, 0.08, -0.18, 0.24, 0.2, 0.4, 0.55);
    // buitentrap tegen de linkervoorkant: stijgt van x = 0 naar x = 0,27
    s.poly([[-1, 0, 0, 0], [1, 0, 0, 0.27], [0, -1, 0, -0.29], [0, 1, 0, 0.37], [0, 0, -1, -0.05], [-0.32, 0, 0.27, 0.05 * 0.27]], [0, 0.29, 0.05, 0.27, 0.37, 0.37], sand(C.sandL));
    hole(s, b, '+y', -0.24, -0.12, 0.05, 0.3, doorM());
    s.win('y', b.at('+y', 0.33) - 0.002, -0.32, -0.27, 0.22, 0.3, pl(C.blue), 0.016);
    windows(s, b, 0.2, 0.07, 0.06, '+y');
    windows(s, u, 0.48, 0.06, 0.05);
    jars(s, 0.36, 0.38, 2);
    return { smoke: [-0.12, -0.12, vt] };
  }
  // 3-5: huis met een portiek
  const big = L >= 4;
  const x1 = big ? 0.18 : 0.32;
  s.box(-0.42, -0.36, 0, x1 + 0.04, 0.42, 0.06, sand());
  const b = blk(s, -0.38, -0.33, x1, 0.18, 0.06, 0.52, wm(0.06, 0.52, tint(C.white)), 0.015);
  flatRoof(s, -0.41, -0.35, x1 + 0.02, 0.4, 0.52, wm(0.4, 0.6, tint(C.white)), 0.03, 0.045);
  paint(s, -0.4, -0.34, x1 + 0.01, 0.39, 0.475, L >= 5);
  for (const x of [-0.3, -0.1, 0.1].filter((q) => q < x1 - 0.05)) papyrus(s, x, 0.35, 0.06, 0.41, 0.026, L >= 5 ? C.capG : C.cap);
  hole(s, b, '+y', -0.2, -0.08, 0.06, 0.34, doorM());
  windows(s, b, 0.3, 0.07, 0.06, '+y');
  const vt = vent(s, -0.25, -0.2, 0.565);
  const A = { smoke: [-0.25, -0.2, vt] };
  if (!big) { plant.palm(s, 0.4, -0.38, 0.62); K.water(s, 0.36, 0.0, 0.48, 0.3, 0.03); jars(s, -0.44, 0.44, 2); return A; }
  // aanbouw rechts met een dakterras onder een rieten scherm
  const a = blk(s, x1, -0.3, 0.46, 0.14, 0.0, 0.34, wm(0, 0.34, tint(C.grey)), 0.012);
  roofOn(s, a, wm(0, 0.4, tint(C.grey)), 0.025, 0.04);
  shade(s, x1 + 0.04, -0.24, 0.42, 0.08, 0.36, 0.5);
  hole(s, a, '+x', -0.16, -0.06, 0, 0.22, doorM());
  hole(s, a, '-y', 0.28, 0.34, 0.2, 0.27);
  plant.palm(s, 0.38, 0.34, 0.56);
  banners(s, L, [[0.47, 0.2, 'x'], [-0.44, 0.47, 'y']]);
  if (L >= 5) {
    mudTower(s, -0.36, -0.36, 0.1, 0.9, 5, wm(0, 0.9, tint(C.white)));
    for (const x of [-0.27, 0.0]) K.brazier(s, x, 0.47);
  }
  return A;
}

// Opslag: koepelvormige graanschuren. 1 twee leemkoepels; 2 drie witte op een stenen vloer; 3 vier, met een
// lage muur rond het erf; 4 een kantoortje met een rieten scherm en vaandels; 5 een vijfde hoge schuur, gouden toppen.
function storage(s, st, L) {
  ground(s, -0.46, -0.46, 0.46, 0.46);
  if (L <= 1) {
    granary(s, -0.18, -0.16, 0.13, 0.42, mud(C.mudL)); granary(s, 0.14, -0.2, 0.11, 0.36, mud(C.mudL));
    K.sacks(s, -0.25, 0.22); jars(s, 0.2, 0.25, 2);
    return {};
  }
  const z = 0.04;
  s.box(-0.44, -0.44, 0, 0.32, 0.32, z, sand());
  const spots = L >= 3 ? [[-0.26, -0.26], [0.06, -0.28], [-0.28, 0.06], [0.04, 0.04]] : [[-0.24, -0.22], [0.08, -0.24], [-0.24, 0.1]];
  spots.forEach(([x, y]) => granary(s, x, y, 0.12, 0.46, null, L >= 5, z));
  if (L >= 3) { // lage leemmuur achteraan en links, met afgeronde kappen
    const m = mud(C.mudL);
    s.box(-0.46, -0.46, 0, 0.34, -0.42, 0.18, m); s.box(-0.46, -0.46, 0, -0.42, 0.32, 0.18, m);
    for (const [x, y] of [[-0.44, -0.44], [0.32, -0.44], [-0.44, 0.3]]) s.ell(x, y, 0.18, 0.04, 0.04, 0.04, m, 0.18);
  }
  K.sacks(s, -0.1, 0.38); jars(s, -0.42, 0.44, 2);
  basket(s, 0.22, 0.4);
  if (L >= 4) {
    const b = blk(s, 0.2, 0.08, 0.46, 0.46, 0, 0.32, wm(0, 0.32), 0.012);
    roofOn(s, b, wm(0, 0.4), 0.025, 0.04);
    shade(s, 0.25, 0.13, 0.41, 0.41, 0.34, 0.47);
    hole(s, b, '+y', 0.28, 0.38, 0, 0.22, doorM());
    windows(s, b, 0.18, 0.06, 0.05, '+y');
    banners(s, L, [[-0.47, 0.3, 'y'], [0.36, -0.47, 'x']]);
  }
  if (L >= 5) { granary(s, -0.11, -0.11, 0.1, 0.68, null, true, z); for (const x of [-0.3, 0.04]) K.brazier(s, x, 0.47); }
  return {};
}

// Smidse: 1 een open smidse onder riet met een lemen oven; 2 een leemhuis met een ronde schoorsteen en een afdak;
// 3 gekalkt op een stenen voet, een bluskuip en een wapenrek; 4 een aanbouw met een tweede schoorsteen en vaandels;
// 5 kantelen, een gouden uithangbord en een vuurschaal.
function smithy(s, st, L) {
  ground(s, -0.46, -0.46, 0.46, 0.46, '#bfa070');
  const anvil = (x, y) => { s.box(x - 0.05, y - 0.03, 0, x + 0.05, y + 0.03, 0.1, sand('#9a8a70')); s.box(x - 0.07, y - 0.04, 0.1, x + 0.07, y + 0.04, 0.14, K.mat.metal('#3a3c40')); };
  if (L <= 1) {
    s.box(-0.4, -0.4, 0, 0.12, -0.36, 0.24, mud(C.mudL));
    shade(s, -0.38, -0.36, 0.12, 0.1, 0, 0.4);
    s.cyl(-0.22, -0.22, 0.1, 0, 0.22, mud(C.mud));
    s.frustum(-0.22, -0.22, 0.08, 0.04, 0.22, 0.62, mud(C.mud), null, true);
    s.box(-0.26, -0.13, 0.05, -0.18, -0.115, 0.13, pl('#ff8a2a'));
    anvil(0.24, 0.22);
    return { smoke: [-0.22, -0.22, 0.62], glow: [-0.22, -0.11, 0.09] };
  }
  const x1 = L >= 4 ? 0.16 : 0.22; const h = 0.4 + L * 0.03;
  if (L >= 3) s.box(-0.42, -0.42, 0, x1 + 0.03, 0.14, 0.05, sand());
  const z0 = L >= 3 ? 0.05 : 0;
  const b = blk(s, -0.4, -0.4, x1, 0.12, z0, h, L >= 3 ? wm(z0, h, C.grey) : mud(C.mud), 0.02);
  roofOn(s, b, L >= 3 ? wm(0, h + 0.1, C.grey) : mud(C.mud));
  const ch = h + 0.3 + L * 0.05;
  s.cyl(0.0, -0.24, 0.07, h, ch, mud(C.mudL));
  s.cyl(0.0, -0.24, 0.082, ch - 0.04, ch, mud(C.mud));
  // afdak van riet voor de deur
  shade(s, -0.4, 0.12, x1, 0.4, 0, 0.32, [[-0.38, 0.4], [x1 - 0.02, 0.4]]);
  hole(s, b, '+y', -0.3, -0.16, z0, z0 + 0.26, doorM());
  const fy = b.at('+y', z0 + 0.12);
  s.box(-0.12, fy - 0.004, z0 + 0.04, -0.02, fy + 0.012, z0 + 0.14, pl('#ff8a2a'));
  windows(s, b, h - 0.17, 0.07, 0.06, '+y');
  anvil(0.0, 0.3);
  const A = { smoke: [0.0, -0.24, ch], glow: [-0.07, fy + 0.02, z0 + 0.09] };
  if (L >= 3) {
    s.cyl(0.32, 0.3, 0.06, 0, 0.11, K.mat.wood('#7d5128')); s.cyl(0.32, 0.3, 0.05, 0.1, 0.105, pl('#4f86b8'));
    K.weaponRack(s, 0.38, -0.2, 0.2);
  }
  if (L >= 4) {
    const a = blk(s, x1, -0.4, 0.46, -0.04, 0, 0.32, mud(C.mudL), 0.012);
    roofOn(s, a, mud(C.mudL), 0.025, 0.04);
    s.cyl(0.36, -0.3, 0.05, 0.32, 0.62, mud(C.mud));
    hole(s, a, '+x', -0.28, -0.16, 0, 0.2, doorM());
    banners(s, L, [[-0.46, 0.45, 'y'], [0.47, 0.08, 'x']]);
  }
  if (L >= 5) {
    merlons(s, b.x0 + 0.02, b.y0 + 0.02, b.x1 - 0.02, b.y1 - 0.02, h + 0.045, wm(0, h + 0.1, C.grey), 0.12, 0.026, 0.05);
    s.box(x1 - 0.01, 0.0, h - 0.13, x1 + 0.01, 0.1, h - 0.03, K.mat.gold());
    s.ell(0.0, -0.24, ch + 0.01, 0.03, 0.03, 0.03, K.mat.gold());
    K.brazier(s, -0.42, 0.46);
  }
  return A;
}

// Houthakker: 1 een rieten scherm met palmstammen; 2 groter, met een lage leemmuur achteraan; 3 een gesloten
// werkplaats en een zaagbok; 4 planken, een hijsbalk en vaandels; 5 een torentje met een gouden top en een vlag.
function lumber(s, st, L) {
  ground(s, -0.46, -0.46, 0.46, 0.46, '#bfa070');
  const x1 = L >= 2 ? 0.16 : 0.04;
  if (L >= 2) { const m = mud(C.mudL); s.box(-0.44, -0.44, 0, x1 + 0.02, -0.4, 0.26, m); s.box(-0.44, -0.44, 0, -0.4, x1, 0.26, m); }
  if (L >= 3) {
    const b = blk(s, -0.4, -0.4, x1, -0.16, 0, 0.36, mud(C.mud), 0.012);
    hole(s, b, '+y', -0.3, -0.18, 0, 0.24, doorM());
    hole(s, b, '+x', -0.32, -0.26, 0.2, 0.27);
  }
  const zh = 0.4 + L * 0.03;
  shade(s, -0.38, -0.38, x1, x1, 0, zh);
  const logM = K.mat.logs('#8a6a44');
  for (let k = 0; k < (L >= 2 ? 3 : 2); k++) s.hcyl('x', -0.06 + k * 0.07, 0.035, 0.034, -0.3, 0.02, logM);
  s.hcyl('x', -0.025, 0.095, 0.033, -0.28, 0.0, logM);
  s.hcyl('y', 0.3, 0.035, 0.034, -0.36, 0.1, logM); s.hcyl('y', 0.37, 0.035, 0.034, -0.36, 0.1, logM);
  if (L >= 2) s.hcyl('y', 0.335, 0.095, 0.033, -0.32, 0.06, logM);
  s.cyl(0.26, 0.3, 0.06, 0, 0.08, logM); s.box(0.255, 0.295, 0.08, 0.265, 0.305, 0.18, K.mat.wood('#6b4523'));
  if (L >= 3) {
    for (const x of [-0.3, -0.06]) for (const d of [-0.04, 0.04]) s.cap([x - 0.05, 0.3 + d, 0], [x + 0.05, 0.3 - d, 0.17], 0.01, K.mat.wood('#6b4523'));
    s.hcyl('x', 0.3, 0.19, 0.035, -0.36, 0.02, logM);
  }
  if (L >= 4) { K.planks(s, 0.28, -0.28, 4); K.hoist(s, 0.42, -0.04, 0.56, 'crate', -1); banners(s, L, [[-0.46, 0.45, 'y'], [0.47, 0.1, 'x']]); }
  if (L >= 5) {
    const tt = mudTower(s, -0.3, -0.3, 0.09, zh + 0.32, 5);
    return { flag: pennant(s, -0.3, -0.3, tt, 0.28, C.blue, true) };
  }
  return {};
}

// Wachttoren: een vierkante leemtoren met schuine muren. 1 laag, met een rieten scherm bovenop; 2 hoger, op een
// stenen voet, met kantelen; 3 nog hoger, met een beschilderde band; 4 een uitkragende omloop en vaandels;
// 5 zandsteen, een gouden band en piramidion, en vuurschalen aan de voet.
function tower(s, st, L) {
  ground(s, -0.32, -0.32, 0.32, 0.32, '#bfa070');
  const H = [0, 0.85, 1.15, 1.4, 1.55, 1.7][L]; const w = L >= 4 ? 0.2 : 0.18;
  const zf = L >= 2 ? 0.08 : 0;
  if (L >= 2) s.box(-w - 0.05, -w - 0.05, 0, w + 0.05, w + 0.05, zf, sand());
  const tm = L >= 5 ? sand(C.sandL) : L >= 3 ? mud(C.mud) : mud(C.mudL);
  const b = blk(s, -w, -w, w, w, zf, H, tm, w * 0.14);
  hole(s, b, '+y', -0.045, 0.045, zf, zf + 0.22, doorM());
  const slit = (side, z) => hole(s, b, side, -0.016, 0.016, z, z + 0.1, pl(C.dark));
  for (const z of L >= 3 ? [H * 0.42, H * 0.7] : [H * 0.55]) for (const side of ['+x', '-x', '-y']) slit(side, z);
  slit('+y', H * 0.62);
  const iw = w - w * 0.14;
  if (L <= 1) {
    flatRoof(s, -iw, -iw, iw, iw, H, mud(C.mudL), 0.025, 0.05);
    shade(s, -iw + 0.03, -iw + 0.03, iw - 0.03, iw - 0.03, H, H + 0.2);
    return { flag: pennant(s, iw - 0.03, -iw + 0.03, H + 0.22, 0.24, C.blue) };
  }
  const ow = L >= 4 ? iw + 0.04 : iw + 0.012; // omloop (uitkragend vanaf 4)
  if (L >= 4) for (let k = 0; k < 2; k++) s.box(-iw - 0.02 * (k + 1), -iw - 0.02 * (k + 1), H - 0.06 + k * 0.03, iw + 0.02 * (k + 1), iw + 0.02 * (k + 1), H - 0.03 + k * 0.03, tm);
  s.box(-ow, -ow, H, ow, ow, H + 0.03, tm);
  if (L >= 3) paint(s, -iw, -iw, iw, iw, H - (L >= 4 ? 0.11 : 0.06), L >= 5);
  merlons(s, -ow, -ow, ow, ow, H + 0.03, tm, 0.095, 0.026, 0.055);
  const top = H + 0.03;
  if (L >= 4) {
    K.wallBanner(s, 'y', b.at('+y', H * 0.4) + 0.002, -0.14, 0.08, H * 0.22, H * 0.4, C.blue, '#d9ad3c');
    K.wallBanner(s, 'x', b.at('+x', H * 0.4) + 0.002, -0.04, 0.08, H * 0.22, H * 0.4, C.red, '#d9ad3c');
  }
  if (L >= 5) {
    s.hip(-0.08, -0.08, 0.08, 0.08, top, 0.14, K.mat.gold(), 0);
    for (const [x, y] of [[0.28, 0.12], [-0.12, 0.28]]) K.brazier(s, x, y);
    return { flag: pennant(s, ow - 0.03, -ow + 0.03, top, 0.3, C.blue, true) };
  }
  return { flag: pennant(s, ow - 0.03, -ow + 0.03, top, 0.3, C.blue) };
}

// Kazerne (2x2): 1 een leemhal met een rieten scherm en oefenpoppen; 2 een leemburcht met afgeronde kantelen, schilden
// en een rieten dak; 3 een stenen voet, een beschilderde band, een wapenrek en een schijf; 4 een vleugel rechts en
// vaandels; 5 een hoektoren met een gouden top en vuurschalen.
function barracks(s, st, L) {
  ground(s, -0.98, -0.98, 0.98, 0.98, '#c4a676');
  const fig = (x, y, i) => K.fig(s, x, y, { body: ['#efe6d2', '#e6dcc4', '#efe6d2'][i % 3], weapon: i % 2 ? 'spear' : 'sword', armor: L >= 3, plate: L >= 5, team: C.blue }, 'atk', [1, 5, 2][i % 3]);
  let flag;
  if (L <= 1) {
    const b = blk(s, -0.88, -0.88, 0.1, -0.3, 0, 0.44, mud(C.mudL), 0.02);
    roofOn(s, b, mud(C.mudL));
    shade(s, -0.84, -0.3, 0.06, 0.0, 0, 0.36, [[-0.82, 0.0], [-0.38, 0.0], [0.04, 0.0]]);
    hole(s, b, '+y', -0.5, -0.34, 0, 0.28, doorM());
    windows(s, b, 0.26, 0.07, 0.06, '+y');
    flag = pennant(s, 0.0, -0.8, 0.49, 0.45, C.blue);
  } else {
    const z0 = L >= 3 ? 0.07 : 0;
    if (L >= 3) s.box(-0.92, -0.92, 0, 0.24, 0.1, z0, sand());
    const H = 0.62 + L * 0.04;
    const b = blk(s, -0.9, -0.9, 0.22, 0.08, z0, H, mud(C.mud), 0.04);
    const t = b.t;
    s.box(b.x0 + t + 0.03, b.y0 + t + 0.03, H, b.x1 - t - 0.03, b.y1 - t - 0.03, H + 0.03, reed());
    s.box(b.x0 + t - 0.01, b.y0 + t - 0.01, H, b.x1 - t + 0.01, b.y1 - t + 0.01, H + 0.02, mud(C.mud));
    merlons(s, b.x0 + t - 0.01, b.y0 + t - 0.01, b.x1 - t + 0.01, b.y1 - t + 0.01, H + 0.02, mud(C.mud), 0.12, 0.032, 0.065);
    if (L >= 3) paint(s, b.x0 + t, b.y0 + t, b.x1 - t, b.y1 - t, H - 0.07, L >= 5);
    hole(s, b, '+y', -0.42, -0.24, z0, z0 + 0.36, doorM());
    const zw = H * 0.6;
    for (const x of [-0.72, -0.08]) hole(s, b, '+y', x, x + 0.06, zw, zw + 0.09, pl(C.dark));
    for (const y of [-0.6, -0.2]) hole(s, b, '+x', y, y + 0.06, zw, zw + 0.09, pl(C.dark));
    hole(s, b, '-x', -0.45, -0.39, zw, zw + 0.09, pl(C.dark)); hole(s, b, '-y', -0.38, -0.32, zw, zw + 0.09, pl(C.dark));
    // schilden aan de gevel
    const sy = b.at('+y', z0 + 0.3) + 0.01;
    for (const [x, c] of [[-0.64, '#f1ece0'], [-0.56, C.blue], [-0.12, '#f1ece0'], [-0.04, C.blue]].slice(0, L >= 3 ? 4 : 2)) s.ell(x, sy, z0 + 0.3, 0.032, 0.01, 0.045, pl(c));
    flag = pennant(s, 0.26, 0.12, 0, H + 0.55, C.blue, L >= 5);
    if (L >= 4) {
      const a = blk(s, 0.22, -0.88, 0.62, -0.4, 0, 0.46, mud(C.mudL), 0.02);
      roofOn(s, a, mud(C.mudL));
      hole(s, a, '+x', -0.72, -0.58, 0, 0.26, doorM());
      hole(s, a, '+y', 0.38, 0.44, 0.26, 0.34, pl(C.dark));
      banners(s, L, [[0.95, -0.2, 'x'], [-0.9, 0.95, 'y']]);
    }
    if (L >= 5) {
      mudTower(s, -0.82, 0.04, 0.15, H + 0.45, 5, mud(C.mud));
      for (const x of [-0.5, -0.12]) K.brazier(s, x, 0.26);
    }
  }
  // oefenplein
  K.trainingDummy(s, 0.25, 0.55);
  if (L >= 2) K.trainingDummy(s, -0.35, 0.62);
  fig(0.02, 0.55, 0);
  if (L >= 2) fig(-0.58, 0.62, 1);
  if (L >= 3) { fig(0.45, 0.25, 2); K.weaponRack(s, 0.7, -0.15); K.target(s, 0.85, 0.6); }
  jars(s, 0.82, -0.85, 2);
  yardWall(s, L);
  return { flag };
}

// Schietbaan (2x2): 1 een rieten scherm en één schijf; 2 lage leemmuren achteraan en twee schijven; 3 een paviljoen
// op witte papyruszuilen en een gekalkte kamer, drie schijven; 4 een kamer rechts en vaandels; 5 een uitkijktoren met
// een gouden top en een gouden schijf.
function range(s, st, L) {
  ground(s, -0.98, -0.98, 0.98, 0.98, '#c9ad7c');
  if (L >= 2) { const m = mud(C.mudL); s.box(-0.97, -0.97, 0, 0.97, -0.91, 0.3, m); s.box(-0.97, -0.97, 0, -0.91, 0.4, 0.3, m); }
  if (L >= 3) {
    s.box(-0.9, -0.9, 0, 0.18, -0.28, 0.05, sand());
    const r = blk(s, -0.88, -0.88, -0.2, -0.56, 0.05, 0.45, wm(0.05, 0.45), 0.015);
    hole(s, r, '+y', -0.62, -0.48, 0.05, 0.3, doorM());
    windows(s, r, 0.3, 0.06, 0.05, '+y');
    for (const x of [-0.82, -0.5, -0.18, 0.12]) papyrus(s, x, -0.34, 0.05, 0.4, 0.028, L >= 5 ? C.capG : C.cap);
    s.box(-0.9, -0.9, 0.45, 0.16, -0.3, 0.5, wm(0.4, 0.55));
    paint(s, -0.9, -0.9, 0.16, -0.3, 0.43, L >= 5);
    s.box(-0.88, -0.88, 0.5, 0.14, -0.32, 0.52, reed());
  } else shade(s, -0.86, -0.8, 0.1, -0.36, 0, 0.42);
  const lanes = [0.75, 0.45, 0.15].slice(0, Math.min(3, L));
  lanes.forEach((y, i) => {
    s.box(-0.6, y - 0.11, 0.01, 0.7, y - 0.1, 0.025, pl('#e6d7b0'));
    K.target(s, 0.82, y, L >= 5 && i === 0);
    K.fig(s, -0.55, y, { body: '#efe6d2', hat: C.blue, weapon: 'bow', kit: L >= 4 ? 'L' : '' }, 'atk', [6, 3, 7][i]);
  });
  if (L >= 2) { s.box(0.5, -0.82, 0, 0.62, -0.7, 0.1, K.mat.hay()); jars(s, 0.8, -0.8, 2); }
  if (L >= 4) {
    const a = blk(s, 0.3, -0.88, 0.86, -0.42, 0, 0.42, wm(0, 0.42), 0.015);
    roofOn(s, a, wm(0, 0.5));
    hole(s, a, '+y', 0.5, 0.64, 0, 0.26, doorM());
    windows(s, a, 0.26, 0.06, 0.05, '+y');
    banners(s, L, [[0.96, -0.3, 'x'], [-0.92, 0.96, 'y']]);
  }
  if (L >= 5) {
    const tt = mudTower(s, -0.75, 0.62, 0.14, 1.15, 5);
    return { flag: pennant(s, -0.75, 0.62, tt, 0.3, C.blue, true) };
  }
  if (L >= 4) return { flag: pennant(s, 0.84, -0.86, 0.47, 0.4, C.blue) };
  return {};
}

// Stal (2x2): 1 een rieten scherm, een hek, een drinkbak en een paard; 2 een lange leemstal met staldeuren;
// 3 gekalkt op een stenen voet, een windvanger en een stalknecht; 4 een tweede vleugel en vaandels;
// 5 een koepel met een gouden top en een ruiter.
function stable(s, st, L) {
  ground(s, -0.98, -0.98, 0.98, 0.98, '#b89c68');
  const coats = ['#7b4f2c', '#3d3530', '#c9b48a', '#8a5a3a'];
  if (L <= 1) {
    shade(s, -0.86, -0.86, 0.1, -0.3, 0, 0.42);
    s.box(-0.88, -0.9, 0, 0.12, -0.86, 0.28, mud(C.mudL));
  } else {
    const z0 = L >= 3 ? 0.05 : 0;
    if (L >= 3) s.box(-0.92, -0.92, 0, 0.36, -0.3, z0, sand());
    const H = 0.5 + L * 0.03;
    const wallM = (a, b2) => (L >= 3 ? wm(a, b2) : mud(C.mud));
    const b = blk(s, -0.9, -0.9, 0.34, -0.36, z0, H, wallM(z0, H), 0.02);
    flatRoof(s, b.x0 + 0.02, b.y0 + 0.02, b.x1 - 0.02, b.y1 - 0.02, H, wallM(0, H + 0.1), 0.03, 0.045);
    s.box(b.x0 + 0.06, b.y0 + 0.06, H, b.x1 - 0.06, b.y1 - 0.06, H + 0.03, reed());
    for (const x of [-0.78, -0.48, -0.18, 0.12]) hole(s, b, '+y', x, x + 0.16, z0, z0 + 0.3, K.mat.door('#5a3a1e'));
    windows(s, b, H - 0.15, 0.06, 0.06, '+y');
    // afdak links vooraan
    shade(s, -0.9, -0.36, -0.4, -0.12, 0, 0.36, [[-0.88, -0.12], [-0.42, -0.12]]);
    if (L >= 3) { vent(s, 0.1, -0.64, H + 0.03, 1.1); K.fig(s, 0.15, 0.85, { body: '#efe6d2', weapon: 'tool', tool: 'hoe' }, 'idle', 0); }
    if (L >= 4) {
      const a = blk(s, 0.34, -0.9, 0.82, -0.44, 0, 0.42, wm(0, 0.42), 0.015);
      roofOn(s, a, wm(0, 0.5));
      hole(s, a, '+x', -0.78, -0.6, 0, 0.28, K.mat.door('#5a3a1e'));
      hole(s, a, '+y', 0.5, 0.66, 0, 0.28, K.mat.door('#5a3a1e'));
      banners(s, L, [[0.96, -0.35, 'x'], [-0.92, 0.96, 'y']]);
    }
    if (L >= 5) {
      const cx = -0.3; const cy = -0.63;
      s.cyl(cx, cy, 0.12, H, H + 0.2, wm(H, H + 0.2));
      s.ell(cx, cy, H + 0.2, 0.12, 0.12, 0.16, wm(H, H + 0.5), H + 0.2);
      s.ell(cx, cy, H + 0.38, 0.025, 0.025, 0.04, K.mat.gold());
    }
  }
  yardWall(s, L);
  K.trough(s, 0.55, 0.78, 'x', L >= 3);
  s.box(-0.85, 0.7, 0, -0.65, 0.85, 0.1, K.mat.hay());
  const horses = [[-0.3, 0.45, 'idle', 0], [0.35, 0.4, 'walk', 3], [0.6, -0.1, 'idle', 0]].slice(0, Math.min(3, L));
  horses.forEach(([x, y, m, f], i) => K.horse(K.figXf(s, x, y), { horse: coats[i], noRider: true }, m, f));
  if (L >= 5) K.horse(K.figXf(s, -0.05, 0.1), { horse: '#efe6d6', team: C.blue, body: '#efe6d2', armor: true, weapon: 'spear', civ: 'egypt' }, 'idle', 0);
  return {};
}

// Markt (2x2): 1 twee kraampjes onder riet; 2 vier kraampjes met gestreepte doeken; 3 een vijver met een palm en
// kopers; 4 een zuilenhal achteraan en vaandels; 5 een obelisk met een gouden top en vuurschalen.
function market(s, st, L) {
  ground(s, -0.98, -0.98, 0.98, 0.98, '#d2bb8c');
  if (L >= 2) ground(s, -0.7, -0.7, 0.7, 0.7, '#e2d2aa');
  const stalls = L >= 4 ? [[-0.5, 0.2], [0.2, 0.62], [0.62, 0.0], [-0.42, 0.72]] : L >= 2 ? [[-0.5, -0.45], [0.25, -0.5], [-0.5, 0.25], [0.3, 0.62]] : [[-0.4, -0.3], [0.3, 0.2]];
  stalls.forEach(([x, y], k) => stall(s, x, y, k, L <= 1));
  jars(s, -0.85, 0.88, 3); K.sacks(s, 0.7, 0.88);
  basket(s, 0.85, -0.2);
  if (L >= 3) {
    K.water(s, -0.05, -0.2, 0.3, 0.15, 0.04);
    plant.palm(s, 0.38, -0.3, 0.7);
    K.fig(s, 0.0, 0.35, { body: '#efe6d2', hat: C.blue });
    K.fig(s, -0.2, -0.05, { body: '#e8dcc0', skin: 2 });
  }
  if (L >= 4) {
    s.box(-0.96, -0.96, 0, 0.96, -0.5, 0.05, sand());
    const back = blk(s, -0.94, -0.94, 0.94, -0.84, 0.05, 0.52, wm(0.05, 0.52), 0);
    hole(s, back, '-y', -0.1, 0.1, 0.05, 0.3, doorM());
    for (let k = 0; k < 6; k++) papyrus(s, -0.86 + k * 0.344, -0.56, 0.05, 0.42, 0.03, L >= 5 ? C.capG : C.cap);
    s.box(-0.96, -0.96, 0.47, 0.96, -0.5, 0.53, wm(0.4, 0.6));
    paint(s, -0.96, -0.96, 0.96, -0.5, 0.45, L >= 5);
    s.box(-0.93, -0.93, 0.53, 0.93, -0.53, 0.55, reed());
    for (const x of [-0.6, 0.0, 0.6]) { K.crate(s, x, -0.72, 0.05); jars(s, x + 0.12, -0.7, 2); }
    banners(s, L, [[0.96, 0.3, 'x'], [-0.96, 0.96, 'y']]);
  }
  if (L >= 5) {
    obelisk(s, 0.75, 0.75, 0.85, 0.045, true);
    for (const [x, y] of [[0.4, 0.92], [0.92, 0.4]]) K.brazier(s, x, y);
  }
  return {};
}

// Werkplaats (2x2): 1 een rieten scherm met hout en een halve strijdwagen; 2 lage leemmuren en een afgewerkte
// strijdwagen; 3 een gesloten hal, steenblokken, een hijsbalk en een werker; 4 een kamer rechts en vaandels;
// 5 een toren met een gouden top.
function workshop(s, st, L) {
  ground(s, -0.98, -0.98, 0.98, 0.98, '#bfa070');
  if (L >= 2) { const m = mud(C.mudL); s.box(-0.97, -0.97, 0, 0.5, -0.91, 0.34, m); s.box(-0.97, -0.97, 0, -0.91, 0.3, 0.34, m); }
  if (L >= 3) {
    const b = blk(s, -0.9, -0.9, -0.3, -0.5, 0, 0.5, mud(C.mud), 0.02);
    roofOn(s, b, mud(C.mud));
    hole(s, b, '+y', -0.72, -0.5, 0, 0.32, doorM());
    windows(s, b, 0.3, 0.06, 0.05, '+y');
  }
  shade(s, -0.86, -0.86, 0.3, -0.1, 0, 0.5 + L * 0.02);
  const logM = K.mat.logs('#8a6a44');
  for (let k = 0; k < 3; k++) s.hcyl('x', -0.35 + k * 0.07, 0.035, 0.034, -0.2, 0.25, logM);
  chariot(s, 0.35, 0.45, L >= 2);
  if (L >= 2) { chariot(s, -0.45, 0.4, L >= 3); K.planks(s, 0.7, -0.4, 4); }
  if (L >= 3) {
    K.blocks(s, 0.62, 0.0, 5, '#e2cc96');
    K.fig(s, 0.05, 0.62, { body: '#efe6d2', weapon: 'tool', tool: 'hammer' }, 'work', 2);
  }
  let flag = L >= 3 ? pennant(s, -0.94, 0.4, 0, 0.95, C.blue) : null;
  if (L >= 4) {
    const a = blk(s, 0.5, -0.9, 0.9, -0.5, 0, 0.42, wm(0, 0.42), 0.015);
    roofOn(s, a, wm(0, 0.5));
    hole(s, a, '+y', 0.62, 0.76, 0, 0.26, doorM());
    windows(s, a, 0.26, 0.06, 0.05, '+y');
    banners(s, L, [[0.96, 0.0, 'x'], [-0.92, 0.96, 'y']]);
  }
  if (L >= 5) {
    const tt = mudTower(s, -0.78, 0.72, 0.14, 1.1, 5);
    flag = pennant(s, -0.78, 0.72, tt, 0.3, C.blue, true);
    K.brazier(s, -0.48, 0.92);
  }
  return flag ? { flag } : {};
}

// Monument (4x4, geschaald naar 3x3): de piramide. 1 het plateau en de eerste lagen; 2 half af met een bouwhelling;
// 3 af, met een stenen top; 4 een tempeltje aan de ingang, twee obelisken en sfinxen; 5 een gouden top, palmen en
// vuurschalen.
function monument(s, st, L) {
  K.paving(s, -1.98, -1.98, 1.98, 1.98, '#d9c69a', 0.02);
  const rim = sand('#c4ab78');
  s.box(-1.99, 1.9, 0, 1.99, 1.99, 0.05, rim); s.box(-1.99, -1.99, 0, 1.99, -1.9, 0.05, rim);
  s.box(1.9, -1.99, 0, 1.99, 1.99, 0.05, rim); s.box(-1.99, -1.99, 0, -1.9, 1.99, 0.05, rim);
  const cx = -0.2; const cy = -0.2; const B = 1.45; const Hp = 1.2; const zb = 0.06;
  const lime = sand('#ece0c0');
  s.box(cx - B - 0.06, cy - B - 0.06, 0, cx + B + 0.06, cy + B + 0.06, zb, sand());
  let top;
  if (L === 1) {
    for (let k = 0; k < 2; k++) { const b = B - k * 0.12; s.box(cx - b, cy - b, zb + k * 0.12, cx + b, cy + b, zb + 0.12 + k * 0.12, k ? lime : sand(C.sandL)); }
    top = zb + 0.24;
    K.blocks(s, 1.55, 0.6, 6, '#e6d3a8'); K.blocks(s, 0.6, 1.55, 4, '#e6d3a8');
    K.fig(s, 1.4, 1.3, { body: '#efe6d2', weapon: 'tool', tool: 'hammer' }, 'work', 1);
  } else if (L === 2) {
    const zc = Hp * 0.5;
    K.pyramid(s, cx, cy, B, Hp, zc, lime, zb);
    // bouwhelling van leem tegen de linkervoorkant, tot boven op het halve bouwwerk
    const yt = cy + B * (1 - zc / Hp) - 0.05; const yf = cy + B + 0.5; const k = (zc - zb) / (yf - yt);
    s.poly([[-1, 0, 0, -(cx - 0.18)], [1, 0, 0, cx + 0.18], [0, 0, -1, -zb], [0, 0, 1, zc], [0, -1, 0, -yt], [0, 1, 0, yf], [0, k, 1, zb + k * yf]],
      [cx - 0.18, yt, zb, cx + 0.18, yf, zc], mud(C.mudL));
    K.blocks(s, 1.55, 0.6, 6, '#e6d3a8'); K.cart(s, 0.9, 1.6, 'stone');
    K.fig(s, 0.35, 1.6, { body: '#efe6d2', weapon: 'tool', tool: 'hammer' }, 'work', 1);
    top = zc;
  } else {
    const zc = L >= 5 ? Hp * 0.88 : 0;
    K.pyramid(s, cx, cy, B, Hp, zc, lime, zb);
    if (L >= 5) K.pyramid(s, cx, cy, B * 0.12, Hp * 0.12, 0, K.mat.gold(), Hp * 0.88);
    top = Hp;
  }
  if (L >= 4) { // tempeltje aan de ingang (linkervoorkant), twee obelisken en twee sfinxen
    const t = blk(s, cx - 0.3, cy + B - 0.15, cx + 0.3, cy + B + 0.32, zb, 0.42, wm(zb, 0.42), 0.015);
    roofOn(s, t, wm(0, 0.5), 0.03, 0.04);
    paint(s, t.x0 + 0.01, t.y0 + 0.01, t.x1 - 0.01, t.y1 - 0.01, 0.37, L >= 5);
    hole(s, t, '+y', cx - 0.08, cx + 0.08, zb, 0.32, pl('#1e1a16'));
    for (const [x, y] of [[-1.6, 1.6], [1.6, -1.6]]) obelisk(s, x, y, 1.05, 0.06, L >= 5);
    const sm = sand('#d9bd85');
    for (const x of [cx - 0.55, cx + 0.55]) {
      const y = 1.62;
      s.box(x - 0.1, y - 0.2, 0, x + 0.1, y + 0.2, 0.06, sand());
      s.ell(x, y - 0.06, 0.06, 0.08, 0.17, 0.1, sm, 0.06); // lijf
      s.box(x - 0.06, y + 0.04, 0.06, x + 0.06, y + 0.14, 0.22, sm); // borst
      s.ell(x, y + 0.1, 0.27, 0.07, 0.06, 0.07, pl(L >= 5 ? '#d4a017' : C.blue)); // hoofddoek
    }
  }
  if (L >= 5) {
    plant.palm(s, -1.7, 0.6, 0.7); plant.palm(s, 0.6, -1.7, 0.66); plant.palm(s, 1.6, 1.0, 0.62);
    for (const [x, y] of [[-1.0, 1.75], [1.75, -1.0]]) K.brazier(s, x, y);
  }
  return { glow: [cx, cy, top + 0.05] };
}

// Stadscentrum (2x2): 1 een gekalkt blok met een rieten scherm op het dak; 2 groter, op een stenen voet, met een
// papyrusportiek en palmen; 3-5 de tempel: twee pylonen met vlaggenmasten aan de voorkant en een hal erachter.
// 4 een kapel rechts en vaandels; 5 een verhoogde hal, goud, een obelisk en vuurschalen.
function tc(s, st, L) {
  if (L <= 1) {
    ground(s, -0.98, -0.98, 0.98, 0.98);
    const b = blk(s, -0.74, -0.68, 0.66, 0.6, 0, 0.56, wm(0, 0.56, C.grey), 0.03);
    roofOn(s, b, wm(0, 0.62, C.grey), 0.04, 0.06);
    shade(s, -0.32, -0.24, 0.28, 0.3, 0.58, 0.8);
    const vt = vent(s, -0.52, -0.48, 0.6, 1.2, C.grey);
    hole(s, b, '+y', -0.12, 0.08, 0, 0.36, doorM());
    s.win('x', b.at('+x', 0.37) - 0.002, -0.14, 0.14, 0.33, 0.37, pl(C.blue), 0.016);
    windows(s, b, 0.34, 0.07, 0.06, '+y+x');
    for (const a of [-0.5, 0.36]) hole(s, b, '+y', a, a + 0.07, 0.34, 0.41);
    jars(s, 0.75, 0.68, 3); K.sacks(s, -0.6, 0.78); basket(s, -0.86, 0.5);
    const flag = pennant(s, 0.56, -0.55, 0.62, 0.5, C.blue);
    return { flag, smoke: [-0.52, -0.48, vt] };
  }
  if (L === 2) {
    ground(s, -0.98, -0.98, 0.98, 0.98);
    s.box(-0.84, -0.76, 0, 0.8, 0.86, 0.08, sand());
    const b = blk(s, -0.74, -0.7, 0.68, 0.34, 0.08, 0.74, wm(0.08, 0.74), 0.02);
    for (let k = 0; k < 5; k++) papyrus(s, -0.66 + k * 0.31, 0.76, 0.08, 0.64, 0.035);
    for (const y of [0.42, 0.06, -0.3]) papyrus(s, 0.74, y, 0.08, 0.64, 0.035);
    s.box(-0.8, -0.76, 0.72, 0.8, 0.82, 0.78, wm(0.7, 0.85));
    paint(s, -0.8, -0.76, 0.8, 0.82, 0.7);
    flatRoof(s, -0.76, -0.72, 0.76, 0.78, 0.78, wm(0.7, 0.9), 0.03, 0.05);
    hole(s, b, '+y', -0.14, 0.1, 0.08, 0.5, doorM());
    for (const y of [-0.5, -0.1]) hole(s, b, '+x', y, y + 0.08, 0.42, 0.52, pl(C.dark));
    windows(s, b, 0.45, 0.08, 0.07, '+x+y');
    plant.palm(s, -0.92, 0.6, 0.72); plant.palm(s, 0.9, 0.92, 0.6);
    jars(s, -0.9, 0.94, 2);
    return { flag: pennant(s, 0.62, -0.62, 0.83, 0.5, C.blue) };
  }
  // tempel
  const gold = L >= 5;
  K.paving(s, -0.98, -0.98, 0.98, 0.98, '#cdb889', 0.03);
  const z = 0.03; const H = L >= 4 ? 0.8 : 0.72; const PH = L >= 4 ? 1.12 : 1.0;
  const hx1 = L >= 4 ? 0.56 : 0.72;
  const stoneM = sand('#dcc59a');
  const hall = blk(s, -0.74, -0.9, hx1, 0.5, z, z + H, stoneM, 0.03);
  s.box(-0.74, -0.9, z + H, hx1, 0.5, z + H + 0.06, stoneM); // kroonlijst
  paint(s, -0.74, -0.9, hx1, 0.5, z + H - 0.04, gold);
  s.box(-0.7, -0.86, z + H + 0.06, hx1 - 0.04, 0.46, z + H + 0.075, wm(0, 1.2, '#efe6cf'));
  const zw0 = z + H - 0.26; const zw1 = z + H - 0.12;
  for (const y of [-0.7, -0.4, -0.1, 0.2]) hole(s, hall, '+x', y, y + 0.05, zw0, zw1, pl(C.dark));
  for (const x of [-0.5, -0.1, 0.3]) hole(s, hall, '-y', x, x + 0.05, zw0, zw1, pl(C.dark));
  hole(s, hall, '-x', -0.4, -0.35, zw0, zw1, pl(C.dark));
  // pylonen aan de voorkant (+y) met de poort ertussen
  const pyM = sand('#e2cda2');
  for (const [x0, x1] of [[-0.94, -0.34], [-0.06, 0.54]]) {
    batter(s, x0, 0.46, x1, 0.86, z, z + PH, 0.06, 0.035, pyM);
    s.box(x0 + 0.04, 0.48, z + PH, x1 - 0.04, 0.84, z + PH + 0.05, pyM);
    paint(s, x0 + 0.05, 0.49, x1 - 0.05, 0.83, z + PH - 0.05, gold);
    // reliëfveld op de gevel
    const fy = (zz) => 0.86 - (0.035 * (zz - z)) / PH;
    s.box(x0 + 0.13, fy(z + 0.62) - 0.004, z + 0.22, x1 - 0.13, fy(z + 0.22) + 0.006, z + 0.62, pl('#cdb58a'));
    for (const fx of [x0 + 0.08, x1 - 0.08]) pennant(s, fx, 0.9, z, PH + 0.38, C.red, gold);
  }
  const gate = blk(s, -0.34, 0.5, -0.06, 0.8, z, z + 0.72, pyM, 0);
  s.box(-0.36, 0.48, z + 0.72, -0.04, 0.83, z + 0.78, pyM);
  paint(s, -0.34, 0.5, -0.06, 0.8, z + 0.68, gold);
  hole(s, gate, '+y', -0.27, -0.13, z, z + 0.5, doorM());
  if (gold) s.box(-0.29, 0.8, z + 0.5, -0.11, 0.815, z + 0.54, K.mat.gold());
  let topZ = z + H + 0.075;
  if (L >= 4) { // kapel rechts
    const c = blk(s, hx1, -0.6, 0.94, 0.3, z, z + 0.52, stoneM, 0.02);
    s.box(hx1, -0.6, z + 0.52, 0.94, 0.3, z + 0.56, stoneM);
    paint(s, hx1, -0.6, 0.94, 0.3, z + 0.48, gold);
    hole(s, c, '+x', -0.25, -0.05, z, z + 0.34, doorM());
    const bx = hall.at('+x', z + 0.6) + 0.004;
    K.wallBanner(s, 'x', bx, 0.32, 0.13, z + H * 0.5, z + H * 0.88, C.blue, '#d9ad3c');
    K.wallBanner(s, 'x', bx, -0.86, 0.13, z + H * 0.5, z + H * 0.88, C.red, '#d9ad3c');
  }
  if (L >= 5) { // verhoogde hal (lichtbeuk) achteraan, een obelisk en vuurschalen
    const r = blk(s, -0.5, -0.8, 0.3, -0.05, z + H + 0.075, z + H + 0.38, stoneM, 0.015);
    s.box(-0.52, -0.82, r.z1, 0.32, -0.03, r.z1 + 0.05, stoneM);
    paint(s, -0.5, -0.8, 0.3, -0.05, r.z1 - 0.03, true);
    for (const x of [-0.35, -0.1, 0.15]) hole(s, r, '+y', x, x + 0.06, r.z0 + 0.08, r.z0 + 0.2, pl(C.dark));
    topZ = r.z1 + 0.05;
    obelisk(s, 0.76, 0.74, 0.95, 0.04, true);
    for (const x of [-0.46, 0.06]) K.brazier(s, x, 0.96);
  }
  return { flag: pennant(s, -0.66, -0.82, topZ, 0.45, C.blue, gold) };
}

export const EGYPT = { house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, monument, tc };
