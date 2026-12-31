// Gebouwen van Egypte in 3D (zie civkit.js voor de afspraken): witgekalkte leemhuizen met schuine muren, rieten
// zonneschermen en windvangers op het dak, papyruszuilen, koepelvormige graanschuren, een tempel met twee pylonen als
// burcht en een piramide met een gouden top als monument.
import { K, M, batter, flatRoof, plant, hull, pane, shore } from './civkit.js';
import { solid, low } from './storey.js';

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
  if (v === 1) return villa(s, L);
  if (v === 2) return townHouse(s, L);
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
  } else { // 3 in treden, de gladde deklaag nog enkel bovenaan; 4 helemaal wit; 5 met een gouden top en een voet van rood graniet
    const zc = L >= 5 ? Hp * 0.88 : 0; if (L === 3) { const n = 13; const n1 = 9; for (let i = 0; i < n1; i++) { const w = B * (1 - i / n); const dz = Hp / n; s.box(cx - w, cy - w, zb + i * dz, cx + w, cy + w, zb + (i + 1) * dz, sand(i % 2 ? '#dcc692' : '#e6d3a4')); } K.pyramid(s, cx, cy, B * (1 - n1 / n) + 0.03, Hp * (1 - n1 / n) + 0.03, 0, sand('#f2ead2'), zb + (Hp * n1) / n); } else K.pyramid(s, cx, cy, B, Hp, zc, sand(L >= 5 ? '#f4eddb' : '#efe5cb'), zb);
    if (L >= 5) { K.pyramid(s, cx, cy, B * 0.125, Hp * 0.125, 0, K.mat.gold(), Hp * 0.88); s.box(cx - B - 0.012, cy - B - 0.012, zb, cx + B + 0.012, cy + B + 0.012, zb + 0.07, K.mat.stone('#a8644e')); }
    top = Hp;
    // koninginnenpiramides en de sfinx
    for (const [x, y] of [[1.62, 0.5], [1.62, -0.12], [1.62, -0.74]].slice(0, L - 2)) { K.pyramid(s, x, y, 0.27, 0.3, L >= 5 ? 0.25 : 0, sand('#e6d6ae'), 0.02); if (L >= 5) K.pyramid(s, x, y, 0.045, 0.05, 0, K.mat.gold(), 0.27); } greatSphinx(s, 1.0, 1.62, 0.92, L >= 5);
  }
  if (L >= 4) { // tempeltje aan de ingang (linkervoorkant), twee obelisken en twee sfinxen
    const t = blk(s, cx - 0.3, cy + B - 0.15, cx + 0.3, cy + B + 0.32, zb, 0.42, wm(zb, 0.42), 0.015);
    roofOn(s, t, wm(0, 0.5), 0.03, 0.04);
    paint(s, t.x0 + 0.01, t.y0 + 0.01, t.x1 - 0.01, t.y1 - 0.01, 0.37, L >= 5);
    hole(s, t, '+y', cx - 0.08, cx + 0.08, zb, 0.32, pl('#1e1a16'));
    for (const [x, y] of [[-1.6, 1.6], [1.6, -1.6]]) obelisk(s, x, y, 1.05, 0.06, L >= 5);
    // laan met kleine sfinxen naar de ingang
    for (const x of [cx - 0.46, cx - 0.8, cx - 1.14]) { s.box(x - 0.09, 1.52, 0, x + 0.09, 1.78, 0.06, sand()); pharaoh(s, x, 1.64, 0.62, K.mat.rock('#dfc592'), L >= 5); }
  }
  if (L >= 5) {
    plant.palm(s, -1.7, 0.6, 0.7); plant.palm(s, 0.6, -1.7, 0.66); plant.palm(s, 1.72, 1.05, 0.6);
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

// ---------- vormen voor de latere gebouwen ----------
// pyloon: schuine toren met een kroonlijst, een beschilderde band en een reliëfveld op beide brede gevels
function pylon(s, x0, y0, x1, y1, z, H, gold = false, m = sand('#e2cda2')) {
  const tx = (x1 - x0) * 0.09; const ty = Math.min(0.05, (y1 - y0) * 0.12);
  batter(s, x0, y0, x1, y1, z, z + H, tx, ty, m);
  s.box(x0 + tx - 0.025, y0 + ty - 0.025, z + H, x1 - tx + 0.025, y1 - ty + 0.025, z + H + 0.055, m);
  paint(s, x0 + tx, y0 + ty, x1 - tx, y1 - ty, z + H - 0.04, gold);
  const zr0 = z + H * 0.24; const zr1 = z + H * 0.64; const ins = (ty * (zr0 - z)) / H;
  s.box(x0 + (x1 - x0) * 0.22, y0 + ins - 0.007, zr0, x1 - (x1 - x0) * 0.22, y1 - ins + 0.007, zr1, pl('#cdb58a'));
  return z + H + 0.055;
}
// sfinx op een sokkel, de kop naar (dx, dy); k = grootte, ram = ramskop
function sphinx(s, x, y, dx, dy, k = 1, gold = false, ram = false) {
  const P = (u, v) => [x + (dx * u - dy * v) * k, y + (dy * u + dx * v) * k];
  const B = (u0, v0, z0, u1, v1, z1, m) => { const [a, b] = P(u0, v0); const [c, d] = P(u1, v1); s.box(Math.min(a, c), Math.min(b, d), z0 * k, Math.max(a, c), Math.max(b, d), z1 * k, m); };
  const E = (u, v, z, ru, rv, rz, m, zmin) => { const [px, py] = P(u, v); const ax = dx !== 0; s.ell(px, py, z * k, (ax ? ru : rv) * k, (ax ? rv : ru) * k, rz * k, m, zmin * k); };
  const sm = sand('#d9bd85');
  B(-0.2, -0.08, 0, 0.2, 0.08, 0.06, sand());
  E(-0.05, 0, 0.06, 0.15, 0.065, 0.09, sm, 0.06);
  B(0.05, -0.05, 0.06, 0.14, 0.05, 0.2, sm);
  E(0.11, 0, 0.25, 0.06, 0.055, 0.065, ram ? sand('#c8b48a') : pl(gold ? '#d4a017' : C.blue), 0);
  if (ram) for (const sg of [-1, 1]) E(0.1, sg * 0.05, 0.24, 0.025, 0.03, 0.03, pl('#8a7a5e'), 0);
}
// shadoef: hefboom op twee palen, de emmer aan de kant (dx, dy), een leemklomp als tegengewicht
function shaduf(s, x, y, dx, dy, z0 = 0, k = 1) {
  const w = K.mat.wood('#6b4523');
  const px = -dy * 0.06; const py = dx * 0.06;
  for (const sg of [-1, 1]) s.box(x + sg * px - 0.012, y + sg * py - 0.012, z0, x + sg * px + 0.012, y + sg * py + 0.012, z0 + 0.4 * k, w);
  s.cap([x - px, y - py, z0 + 0.37 * k], [x + px, y + py, z0 + 0.37 * k], 0.01, w);
  const a = [x - dx * 0.22 * k, y - dy * 0.22 * k, z0 + 0.22 * k]; const b = [x + dx * 0.42 * k, y + dy * 0.42 * k, z0 + 0.6 * k];
  s.cap(a, b, 0.011, w);
  s.ell(a[0], a[1], a[2] - 0.02, 0.045, 0.045, 0.045, mud(C.mud));
  s.cap(b, [b[0], b[1], z0 + 0.15 * k], 0.003, pl('#cdbb92'));
  s.cyl(b[0], b[1], 0.03, z0 + 0.09 * k, z0 + 0.15 * k, pl(C.clay));
}
// paviljoen (kiosk) op vier papyruszuilen met een plat dak; geeft de bovenkant terug
function kiosk(s, x0, y0, x1, y1, z, h, gold = false, roofM = null) {
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) papyrus(s, x, y, z, h, 0.024, gold ? C.capG : C.cap);
  s.box(x0 - 0.04, y0 - 0.04, z + h, x1 + 0.04, y1 + 0.04, z + h + 0.05, roofM || wm(z, z + h + 0.1));
  paint(s, x0 - 0.04, y0 - 0.04, x1 + 0.04, y1 + 0.04, z + h + 0.02, gold);
  return z + h + 0.05;
}
// zittend kolossaal beeld van de farao, het gezicht naar +y
function colossus(s, x, y, h = 0.5, gold = false) {
  const m = sand('#d9bd85');
  s.box(x - 0.08, y - 0.1, 0, x + 0.08, y + 0.1, h * 0.12, sand());
  s.box(x - 0.065, y - 0.08, h * 0.12, x + 0.065, y + 0.02, h * 0.68, m); // troon + romp
  s.box(x - 0.06, y + 0.02, h * 0.12, x + 0.06, y + 0.09, h * 0.4, m); // knieën
  s.ell(x, y - 0.025, h * 0.8, 0.05, 0.045, h * 0.13, pl(gold ? '#d4a017' : C.blue)); // hoofddoek
  if (gold) s.cyl(x, y - 0.025, 0.02, h * 0.9, h * 0.98, K.mat.gold());
}
// weegschaal van de koopman op een paal
function scales(s, x, y, gold = false) {
  const m = gold ? K.mat.gold() : K.mat.metal('#8a6a3a');
  s.cyl(x, y, 0.01, 0, 0.3, K.mat.wood('#6b4523'));
  s.box(x - 0.12, y - 0.006, 0.29, x + 0.12, y + 0.006, 0.305, m);
  for (const d of [-0.11, 0.11]) { s.cap([x + d, y, 0.29], [x + d, y, 0.17], 0.003, pl('#cdbb92')); s.cyl(x + d, y, 0.04, 0.16, 0.175, m); }
}
// vijver met een stenen rand; het water ligt onder de rand (K.water legt het water in het blok van de rand)
function pool(s, x0, y0, x1, y1, z = 0.05, r = 0.035) {
  const m = sand('#cfc0a0');
  s.box(x0, y0, 0, x1, y1, 0.01, m);
  s.box(x0, y0, 0, x1, y0 + r, z, m); s.box(x0, y1 - r, 0, x1, y1, z, m);
  s.box(x0, y0 + r, 0, x0 + r, y1 - r, z, m); s.box(x1 - r, y0 + r, 0, x1, y1 - r, z, m);
  s.box(x0 + r, y0 + r, 0.01, x1 - r, y1 - r, z - 0.012, { k: 'water' });
}
// rij lemen tichels die op de grond drogen (één blok met een bakstenen patroon)
function brickRows(s, x0, y0, x1, y1, n) {
  const step = (y1 - y0) / n;
  for (let k = 0; k < n; k++) s.box(x0, y0 + k * step + 0.012, 0, x1, y0 + (k + 1) * step - 0.012, 0.035, mud(C.mudL));
}

// Haven aan de Nijl (variant = de kant van het water; assen u en v van shore() in civkit.js).
// 1 een hut van papyrusriet, een papyrusboot op de oever en een plankensteiger; 2 een gekalkt pakhuis met een afdak op een
// lemen kade; 3 een kade van zandsteen met een trap in het water, een papyrusportiek en een shadoef; 4 twee obelisken aan
// een stenen pier, een dakkamer, een viskraam en vaandels; 5 beschilderd en verguld, sfinxen en een lichttoren als pyloon.
function harbor(s, st, L, variant = 0) {
  const h = shore(s, variant).as('egypt'); const g = L >= 5; const A = {}; const P = (u, v) => h.U(u, v);
  ground(s, ...h.R(-0.48, -0.47, 0.44, 0.47)); if (L === 2) { h.box(0.38, -0.48, -0.12, 0.5, 0.48, 0.045, mud(C.mudL)); } if (L >= 3) { h.box(-0.48, -0.48, 0, 0.42, 0.48, 0.016, { k: 'stone', c: K.rgb('#d9c390'), row: 0.09, bw: 0.12 }); h.box(0.4, -0.5, -0.14, 0.5, 0.5, 0.036, sand('#cdb27c')); h.box(0.385, -0.505, 0.032, 0.512, 0.505, 0.048, sand('#e6d3a8')); }
  if (L <= 1) { // riethut: wanden van bundels, een gewelfd dak
    const [u0, v0, u1, v1] = [-0.44, -0.44, -0.04, -0.1]; const vm = (v0 + v1) / 2; h.box(u0 + 0.015, v0 + 0.015, 0, u1 - 0.015, v1 - 0.015, 0.24, reed('#c9b272')); for (let i = 0; i < 7; i++) { const u = u0 + 0.03 + (i * (u1 - u0 - 0.06)) / 6; for (const v of [v0 + 0.012, v1 - 0.012]) { h.cyl(u, v, 0.022, 0, 0.25, reed(i % 2 ? '#d9c48a' : '#c2aa66')); } } for (let i = 1; i < 5; i++) { const v = v0 + 0.02 + (i * (v1 - v0 - 0.04)) / 5; h.cyl(u0 + 0.014, v, 0.02, 0, 0.25, reed()); h.cyl(u1 - 0.014, v, 0.02, 0, 0.25, reed()); }
    for (const z of [0.09, 0.2]) h.box(u0 - 0.012, v0 - 0.012, z, u1 + 0.012, v1 + 0.012, z + 0.014, pl('#8a6a3a')); { // gewelf van riet over de wanden, met drie banden
      const W = (v1 - v0) / 2 + 0.03; const arc = (a0, a1, e, m) => { const q = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; for (const u of [a0, a1]) q.push([u, vm + Math.cos(a) * (W + e), 0.235 + Math.sin(a) * (0.13 + e)]); } h.hull(q, m); }; arc(u0 - 0.035, u1 + 0.035, 0, { ...reed('#d2bb78'), side: { k: 'wicker', c: K.rgb('#c0a05a') } }); for (const u of [u0 - 0.04, -0.247, u1 + 0.026]) arc(u, u + 0.014, 0.007, pl('#8a6a3a')); }
    h.pane('+u', u1, vm - 0.05, vm + 0.05, 0, 0.2, pl('#2a2018'), 0.012); h.pane('-u', u0, vm - 0.045, vm + 0.045, 0, 0.18, pl('#2a2018'), 0.012);
    for (const v of [vm - 0.075, vm + 0.075]) { h.cyl(u1 + 0.012, v, 0.02, 0, 0.32, reed('#b7a94e')); h.frustum(u1 + 0.012, v, 0.018, 0.04, 0.32, 0.37, pl(C.cap)); }
  } else {
    const u0 = -0.45; const u1 = L >= 3 ? 0.06 : 0.02; const v0 = -0.45; const v1 = -0.06; const H = [0, 0, 0.36, 0.42, 0.42, 0.44][L]; const r = h.R(u0, v0, u1, v1); const vm = (v0 + v1) / 2; const wc = L >= 3 ? C.white : C.grey;
    s.box(r[0] - 0.02, r[1] - 0.02, 0, r[2] + 0.02, r[3] + 0.02, 0.04, sand('#c8ad78')); const b = blk(s, ...r, 0.03, H, wm(0.03, H, wc), 0.02); roofOn(s, b, wm(0, H + 0.1, wc)); if (L >= 3) paint(s, r[0] + 0.02, r[1] + 0.02, r[2] - 0.02, r[3] - 0.02, H - 0.05, g);
    const mid = (n) => { const [, , a] = h.on(n, 0, n[1] === 'u' ? vm : (u0 + u1) / 2); return a; }; hole(s, b, h.F('+u'), mid('+u') - 0.055, mid('+u') + 0.055, 0.03, 0.25, doorM()); hole(s, b, h.F('-u'), mid('-u') - 0.045, mid('-u') + 0.045, 0.03, 0.23, doorM()); for (const n of ['+v', '-v']) for (const d of [-0.12, 0.12]) hole(s, b, h.F(n), mid(n) + d - 0.027, mid(n) + d + 0.027, 0.2, 0.28);
    if (L >= 4) { const q = h.R(-0.42, -0.42, -0.12, -0.12); const b2 = blk(s, ...q, H + 0.01, H + 0.24, wm(H, H + 0.24), 0.012); roofOn(s, b2, wm(0, H + 0.3), 0.025, 0.035); paint(s, q[0] + 0.012, q[1] + 0.012, q[2] - 0.012, q[3] - 0.012, H + 0.2, g); for (const n of ['+u', '-u', '+v', '-v']) { const [f, , a] = h.on(n, 0, n[1] === 'u' ? -0.27 : -0.27); hole(s, b2, f, a - 0.03, a + 0.03, H + 0.07, H + 0.16); } const [x, y] = P(-0.27, -0.27); vent(s, x, y, H + 0.26, 0.9); } else { const [x, y] = P(-0.3, -0.26); shade(s, x - 0.09, y - 0.09, x + 0.09, y + 0.09, H + 0.02, H + 0.17); const [a, c] = P(-0.08, -0.33); jars(s, a, c, 0); }
    if (L === 2) { const q = h.R(u1, -0.42, u1 + 0.17, -0.1); shade(s, ...q, 0, 0.31, [P(u1 + 0.16, -0.41), P(u1 + 0.16, -0.11)]); }
    if (L >= 3) { // portiek van papyruszuilen aan het water
      for (const v of [-0.42, -0.255, -0.09]) { const [x, y] = P(u1 + 0.17, v); papyrus(s, x, y, 0.016, 0.3, 0.021, g ? C.capG : C.cap); s.cyl(x, y, 0.028, 0.016, 0.034, sand('#e6d3a8')); if (L >= 4) for (const z of [0.12, 0.2]) s.cyl(x, y, 0.0225, z, z + 0.016, pl(z < 0.15 ? C.blue : C.red)); } h.box(u1 - 0.015, -0.455, 0.316, u1 + 0.205, -0.055, 0.345, wm(0.3, 0.5)); h.box(u1 - 0.015, -0.462, 0.345, u1 + 0.213, -0.048, 0.385, L >= 4 ? { k: 'frieze', pat: 'lotus', z0: 0.345, z1: 0.385, n: 12, c: K.rgb('#efe6cf'), c2: K.rgb(C.blue), c3: K.rgb(C.red), re: 0.3 } : wm(0.3, 0.5)); h.box(u1 - 0.01, -0.475, 0.385, u1 + 0.226, -0.035, 0.402, g ? K.mat.gold() : wm(0.3, 0.5));
    }
  }
  // voorkant: een boot op de oever; vanaf 3 een trap naar het water en een shadoef
  if (L <= 2) { h.boat('egypt', 0, -0.02, 0.26, 0.01, -0.1, 0.78, 0.02); h.nets(-0.43, 0.02, -0.43, 0.42, 0.25, { c: '#b09c68' }); } else {
    for (let i = 0; i < 4; i++) h.box(0.5, 0.2, -0.14, 0.545 + i * 0.045, 0.46, 0.026 - i * 0.016, sand(i % 2 ? '#e0cc9c' : '#d5bf8c')); for (const v of [0.185, 0.475]) h.hull([[0.5, v - 0.018, -0.1], [0.5, v + 0.018, -0.1], [0.5, v - 0.018, 0.06], [0.5, v + 0.018, 0.06], [0.7, v - 0.018, -0.1], [0.7, v + 0.018, -0.1], [0.7, v - 0.018, 0.0], [0.7, v + 0.018, 0.0]], sand('#e6d3a8'));
    if (L === 3) h.boat('egypt', 0, -0.05, 0.24, 0.02, -0.08, 0.66, 0.02); const [x, y] = P(L >= 4 ? 0.3 : 0.32, 0.4); if (L === 3) shaduf(s, x, y, h.dx, h.dy, 0.016, 0.85);
    if (L >= 4) { const [a, c] = P(-0.3, 0.24); stall(s, a, c, 0, L < 5); const [d, e] = P(-0.02, 0.3); stall(s, d, e, 1, false); const q = P(-0.46, 0.45); const w = P(0.2, 0.45); banners(s, L, [[q[0], q[1], h.al], [w[0], w[1], h.al]]); }
  }
  // steiger of stenen pier
  const jl = [0, 1.12, 1.3, 1.36, 1.46, 1.42][L];
  if (L <= 2) h.pier(L <= 1 ? 0.3 : 0.42, jl, { w: 0.1, c: '#b08a55', post: reed('#b7a35a'), r: 0.024, cap: (u, v, z) => h.frustum(u, v, 0.022, 0.04, z, z + 0.035, pl(C.cap)), rope: false, endH: 0.12 });
  else { const jw = 0.12; h.box(0.48, -jw, -0.16, jl, jw, 0.046, sand('#cdb27c')); h.box(0.48, -jw - 0.013, 0.042, jl + 0.013, jw + 0.013, 0.06, sand('#e6d3a8')); if (L >= 4) for (const sg of [-1, 1]) h.box(0.52, sg * (jw + 0.002) - 0.003, -0.02, jl, sg * (jw + 0.002) + 0.003, 0.034, { k: 'frieze', pat: 'wave', z0: -0.02, z1: 0.034, n: 8, c: K.rgb('#e6d3a8'), c2: K.rgb(C.blue), re: 0.2 }); for (const u of [0.8, 1.1, jl - 0.06]) for (const sg of [-1, 1]) { if (g && u > 1.3) continue; const [x, y] = P(u, sg * (jw - 0.022)); s.cyl(x, y, 0.014, 0.06, 0.12, wm(0, 1)); s.frustum(x, y, 0.013, 0.028, 0.12, 0.15, pl(g ? C.capG : C.cap), null, true); } h.coil(0.94, 0.03, 0.06, 0.9); }
  if (L >= 4) for (const sg of [-1, 1]) { const [x, y] = P(0.435, sg * 0.215); obelisk(s, x, y, 0.74, 0.042, g); if (g && sg < 0) { const [a, c] = P(0.34, -0.38); sphinx(s, a, c, h.dx, h.dy, 0.5, true); } }
  h.fish(0.3, L >= 3 ? 0.05 : -0.1, 0.012, 1, reed()); if (L >= 2) h.fish(0.3, L >= 3 ? 0.17 : 0.02, 0.012, 0.85, reed('#c2aa66')); { const [x, y] = P(L <= 1 ? 0.12 : 0.32, -0.38); if (L <= 2) jars(s, x, y, L <= 1 ? 3 : 4); }
  h.angler(L >= 5 ? 1.18 : jl - 0.12, 0.02, L <= 2 ? 0.09 : 0.06, L >= 5 ? -1 : 1, { body: '#efe6d2', skin: 2, hat: '#efe6d2' }); if (L >= 2) h.live(0.32, L >= 4 ? 0.0 : -0.02, { body: '#efe6d2', carry: 'sack', skin: 3 }, 'walk', 0);
  if (g) { // lichttoren: een slanke pyloon met beschilderde banden en een vuurschaal tussen gouden horens
    const u = 1.56; const [x, y] = P(u, 0); h.box(u - 0.2, -0.18, -0.16, u + 0.18, 0.18, 0.06, sand('#cdb27c')); h.box(u - 0.21, -0.19, 0.055, u + 0.19, 0.19, 0.085, sand('#e6d3a8')); batter(s, x - 0.135, y - 0.135, x + 0.135, y + 0.135, 0.085, 0.92, 0.045, 0.045, sand('#efe2bd'));
    for (const [z, w, pat, n] of [[0.2, 0.129, 'lotus', 13], [0.44, 0.1155, 'glyph', 13], [0.72, 0.1, 'glyph', 13]]) s.box(x - w, y - w, z, x + w, y + w, z + 0.075, { k: 'frieze', pat, seq: pat === 'glyph', z0: z, z1: z + 0.075, n, c: K.rgb('#f1e8d0'), c2: K.rgb(C.blue), c3: K.rgb(C.red), re: 0.3 });
    for (const n of ['+x', '-x', '+y', '-y']) { const c = (n[1] === 'x' ? x : y) + (n[0] === '-' ? -1 : 1) * 0.108; const a = n[1] === 'x' ? y : x; pane(s, n, c, a - 0.018, a + 0.018, 0.57, 0.65, 'win', 0.012); } h.pane('-u', u - 0.135, -0.035, 0.035, 0.085, 0.19, pl('#2a231c'), 0.014);
    s.box(x - 0.1, y - 0.1, 0.92, x + 0.1, y + 0.1, 0.945, pl(C.red)); s.box(x - 0.115, y - 0.115, 0.945, x + 0.115, y + 0.115, 0.985, K.mat.gold()); s.box(x - 0.1, y - 0.1, 0.985, x + 0.1, y + 0.1, 0.995, sand('#e6d3a8')); s.cyl(x, y, 0.026, 0.99, 1.06, K.mat.gold()); s.frustum(x, y, 0.03, 0.068, 1.06, 1.1, K.mat.gold(), null, true); s.ell(x, y, 1.12, 0.05, 0.05, 0.07, pl('#ff9d2e')); s.rcone([x, y, 1.13], [x + 0.006, y, 1.24], 0.034, 0.005, pl('#ffd25a'));
    for (const sg of [-1, 1]) { const q = [x + sg * 0.085, y - sg * 0.085]; s.rcone([x + sg * 0.05, y - sg * 0.05, 1.0], [...q, 1.09], 0.012, 0.012, K.mat.gold()); s.rcone([...q, 1.09], [x + sg * 0.08, y - sg * 0.08, 1.2], 0.012, 0.004, K.mat.gold()); } A.glow = [x, y, 1.13];
  }
  return A;
}

// Molen (1x1): een maalsteen die een ezel rondtrekt. 1 de maalsteen, een rieten scherm en een vrouw aan de handmolen;
// 2 een lemen maalhuis; 3 gekalkt op een stenen voet, een graanschuur en een shadoef bij een bekken; 4 een bakkerij met
// een broodoven en vaandels; 5 een duiventoren met een gouden top, een gouden band en vuurschalen.
function mill(s, st, L) {
  ground(s, -0.47, -0.47, 0.47, 0.47, '#c4a676');
  const qx = L >= 2 ? 0.2 : 0.1; const qy = L >= 2 ? 0.22 : 0.14;
  // maalsteen met een trekboom en een ezel
  s.cyl(qx, qy, 0.13, 0, 0.06, sand('#b9a582'));
  s.cyl(qx, qy, 0.085, 0.06, 0.13, sand('#9a8a70'));
  s.cyl(qx, qy, 0.012, 0.13, 0.3, K.mat.wood('#6b4523'));
  K.donkey(s, qx, qy, 0.26, qx - 0.3, qy + 0.03, 0.62);
  K.sacks(s, -0.32, 0.1); // (rond de maalsteen blijft vrij: daar loopt de ezel)
  let smoke = null;
  if (L <= 1) {
    shade(s, -0.4, -0.4, 0.0, -0.06, 0, 0.36);
    s.box(-0.3, -0.24, 0, -0.14, -0.16, 0.05, sand('#9a8a70'));
    K.fig(s, -0.22, -0.12, { body: '#efe6d2', skin: 2 }, 'work', 1);
    basket(s, -0.3, 0.3); jars(s, 0.3, -0.3, 2);
    return {};
  }
  const z0 = L >= 3 ? 0.05 : 0; const H = 0.42 + L * 0.03;
  if (L >= 3) s.box(-0.46, -0.46, 0, 0.1, 0.0, z0, sand());
  const b = blk(s, -0.44, -0.44, 0.08, -0.04, z0, H, L >= 3 ? wm(z0, H) : mud(C.mud), 0.018);
  roofOn(s, b, L >= 3 ? wm(0, H + 0.1) : mud(C.mud));
  if (L >= 3) paint(s, b.x0 + b.t, b.y0 + b.t, b.x1 - b.t, b.y1 - b.t, H - 0.045, L >= 5);
  hole(s, b, '+y', -0.12, 0.0, z0, z0 + 0.25, doorM());
  windows(s, b, H - 0.16, 0.06, 0.05, '+y');
  if (L === 2) shade(s, -0.38, -0.38, -0.1, -0.12, H + 0.04, H + 0.18);
  else vent(s, -0.12, -0.32, H + 0.045, 0.9);
  if (L >= 3) {
    pool(s, -0.46, 0.2, -0.16, 0.46);
    shaduf(s, -0.36, 0.06, 0, 1, 0, 0.75);
  }
  if (L === 3) granary(s, 0.3, -0.28, 0.12, 0.42, null, false);
  if (L >= 4) { // bakkerij met een koepeloven op het dak
    const a = blk(s, 0.12, -0.46, 0.46, -0.1, 0, 0.36, wm(0, 0.36, C.grey), 0.012);
    roofOn(s, a, wm(0, 0.42, C.grey), 0.025, 0.04);
    hole(s, a, '+x', -0.36, -0.24, 0, 0.22, doorM());
    hole(s, a, '+y', 0.24, 0.32, 0.18, 0.26);
    s.ell(0.36, -0.36, 0.4, 0.07, 0.07, 0.08, mud(C.mud), 0.4);
    s.cyl(0.36, -0.36, 0.02, 0.44, 0.52, mud(C.mudL));
    smoke = [0.36, -0.36, 0.53];
    banners(s, L, [[0.47, 0.0, 'x'], [-0.12, 0.47, 'y']]);
  }
  if (L >= 5) { // duiventoren op het dak
    const tx = -0.32; const ty = -0.3; const zt = H + 0.04;
    s.frustum(tx, ty, 0.09, 0.055, zt, zt + 0.42, wm(zt, zt + 0.42));
    for (const z of [zt + 0.14, zt + 0.26]) s.cyl(tx, ty, 0.08 - (z - zt) * 0.07, z, z + 0.03, pl('#7a5a3a'));
    s.ell(tx, ty, zt + 0.42, 0.06, 0.06, 0.06, K.mat.gold(), zt + 0.42);
    K.brazier(s, 0.44, 0.02); K.brazier(s, 0.02, 0.45);
  }
  return smoke ? { smoke } : {};
}

// Academie (2x2): het Huis van het Leven, een schrijversschool. 1 een gekalkte hal met een papyrusportiek, een vijver
// en een schrijver; 2 een bibliotheekvleugel rechts, een sterrenkijkersplatform op het dak, palmen en leerlingen;
// 3 een pyloonpoort vooraan, twee obelisken, goud en vuurschalen.
// variant: welk onderzoek klaar is (1 voetvolk: wapenrek, 2 boogschutters: schijf, 4 ruiters: strijdwagen, 8 stad: wierook)
function academy(s, st, L, v = 0) {
  const gold = L >= 3;
  ground(s, -0.98, -0.98, 0.98, 0.98, '#d2bb8c');
  K.paving(s, -0.62, -0.1, -0.38, 0.98, '#e2d2aa', 0.015);
  const z0 = 0.06; const H = 0.62 + L * 0.05;
  s.box(-0.92, -0.94, 0, 0.46, -0.04, z0, sand());
  const b = blk(s, -0.9, -0.92, 0.44, -0.24, z0, H, wm(z0, H), 0.02);
  roofOn(s, b, wm(0, H + 0.1));
  paint(s, b.x0 + b.t, b.y0 + b.t, b.x1 - b.t, b.y1 - b.t, H - 0.045, gold);
  // portiek op papyruszuilen
  for (let k = 0; k < 5; k++) papyrus(s, -0.84 + k * 0.31, -0.08, z0, H * 0.78, 0.03, gold ? C.capG : C.cap);
  s.box(-0.9, -0.26, z0 + H * 0.78, 0.44, -0.04, z0 + H * 0.78 + 0.05, wm(0.3, H));
  paint(s, -0.9, -0.26, 0.44, -0.04, z0 + H * 0.78 + 0.02, gold);
  hole(s, b, '+y', -0.58, -0.42, z0, z0 + 0.34, doorM());
  for (const x of [-0.8, -0.2, 0.14]) hole(s, b, '+y', x, x + 0.08, z0 + 0.2, z0 + 0.3, pl(C.dark));
  windows(s, b, H - 0.2, 0.08, 0.06, '+y');
  let flag = pennant(s, -0.84, -0.86, H + 0.045, 0.4, C.blue, gold);
  if (L <= 1) shade(s, -0.3, -0.8, 0.2, -0.45, H + 0.045, H + 0.2);
  // vijver met papyrus
  pool(s, -0.28, 0.24, 0.3, 0.6);
  for (const [x, y] of [[-0.24, 0.28], [0.26, 0.56]]) plant.bush(s, x, y, 0.045, '#6f9a3a');
  K.fig(s, -0.2, 0.08, { body: '#efe6d2', hat: C.blue }, 'idle', 0);
  if (L >= 2) {
    // bibliotheek rechts met rollenkasten
    const a = blk(s, 0.48, -0.92, 0.92, 0.12, 0, 0.5, wm(0, 0.5, C.grey), 0.015);
    roofOn(s, a, wm(0, 0.56, C.grey), 0.025, 0.04);
    hole(s, a, '+x', -0.5, -0.36, 0, 0.28, doorM());
    for (const y of [-0.8, -0.2]) hole(s, a, '+x', y, y + 0.07, 0.3, 0.38, pl(C.dark));
    hole(s, a, '+y', 0.62, 0.78, 0.26, 0.36, pl(C.dark));
    vent(s, 0.7, -0.7, 0.545, 1);
    // sterrenkijkersplatform op het dak
    kiosk(s, -0.2, -0.78, 0.2, -0.42, H + 0.045, 0.28, gold, gold ? K.mat.gold() : null);
    plant.palm(s, -0.86, 0.42, 0.72); plant.palm(s, 0.72, 0.36, 0.66);
    K.fig(s, 0.05, 0.12, { body: '#e8dcc0', skin: 2 }, 'idle', 0);
    K.fig(s, -0.05, 0.74, { body: '#efe6d2' }, 'walk', 2);
  }
  if (L >= 3) { // pyloonpoort vooraan links, obelisken en vuurschalen
    pylon(s, -0.96, 0.74, -0.66, 0.97, 0, 0.62, true);
    pylon(s, -0.34, 0.74, -0.04, 0.97, 0, 0.62, true);
    s.box(-0.68, 0.79, 0.44, -0.32, 0.92, 0.52, sand('#e2cda2'));
    paint(s, -0.68, 0.79, -0.32, 0.92, 0.5, true);
    obelisk(s, 0.2, 0.86, 0.85, 0.04, true);
    obelisk(s, 0.55, 0.86, 0.85, 0.04, true);
    for (const x of [-0.72, -0.28]) K.brazier(s, x, 0.62);
    flag = pennant(s, -0.81, 0.86, 0.675, 0.45, C.red, true);
  }
  // wat er al onderzocht is
  const A = {};
  if (v & 1) { K.weaponRack(s, 0.86, 0.3, 0.18); s.ell(0.78, 0.42, 0.12, 0.012, 0.04, 0.06, pl(C.blue)); }
  if (v & 2) K.target(s, 0.88, 0.9);
  if (v & 4) chariot(s, 0.55, 0.6, true);
  if (v & 8) { s.cyl(0.42, 0.42, 0.05, 0, 0.18, sand('#c8ad78')); s.cyl(0.42, 0.42, 0.06, 0.18, 0.22, K.mat.metal('#8a6a3a')); A.smoke = [0.42, 0.42, 0.24]; }
  A.flag = flag;
  return A;
}

// Gildehuis (2x2): hal van kooplieden en ambachtslui. 1 een leemhal, een rieten afdak, een pottenbakkersoven en
// kruiken; 2 gekalkt op een stenen voet met een bovenverdieping, een weegschaal en een weefgetouw; 3 een zuilengang
// op papyruszuilen, een beschilderde band, een kar en kooplieden; 4 een pakhuis rechts met graanschuren en vaandels;
// 5 een dakpaviljoen met goud, een gouden weegschaal en vuurschalen.
// zittende farao (kolos van Memnon) op een troon, kijkt naar +y
function pharaoh(s0, x, y, k, m, g) { const s = K.figXf(s0, x, y, k); const b = (x0, y0, z0, x1, y1, z1, q = m) => s.box(x0, y0, z0, x1, y1, z1, q); b(-0.11, -0.13, 0, 0.11, 0.15, 0.04); b(-0.09, -0.12, 0.04, 0.09, 0.02, 0.2); b(-0.09, -0.12, 0.2, 0.09, -0.08, 0.32);
  s.skin([{ a: [-0.035, -0.03, 0.21], b: [-0.035, 0.09, 0.205], ra: 0.036, rb: 0.028 }, { a: [0.035, -0.03, 0.21], b: [0.035, 0.09, 0.205], ra: 0.036, rb: 0.028 }, { a: [-0.035, 0.095, 0.2], b: [-0.035, 0.1, 0.06], ra: 0.026, rb: 0.02 }, { a: [0.035, 0.095, 0.2], b: [0.035, 0.1, 0.06], ra: 0.026, rb: 0.02 }, { a: [-0.035, 0.1, 0.055], b: [-0.035, 0.135, 0.05], ra: 0.02, rb: 0.016 }, { a: [0.035, 0.1, 0.055], b: [0.035, 0.135, 0.05], ra: 0.02, rb: 0.016 }, { a: [0, -0.045, 0.23], b: [0, -0.045, 0.36], ra: 0.052, rb: 0.058 }, { a: [-0.066, -0.045, 0.37], b: [-0.07, -0.02, 0.26], ra: 0.026, rb: 0.022 }, { a: [0.066, -0.045, 0.37], b: [0.07, -0.02, 0.26], ra: 0.026, rb: 0.022 }, { a: [-0.07, -0.02, 0.25], b: [-0.04, 0.07, 0.24], ra: 0.021, rb: 0.017 }, { a: [0.07, -0.02, 0.25], b: [0.04, 0.07, 0.24], ra: 0.021, rb: 0.017 }, { a: [0, -0.04, 0.4], b: [0, -0.036, 0.45], ra: 0.026, rb: 0.038 }], m, 0.012);
  nemes(s, 0, -0.04, 0.45, 1, m, g); }
// koningshoofddoek met slippen, een cobra en een baard; (x, y, z) = midden van het hoofd, kijkt naar +y
function nemes(s, x, y, z, k, m, g) { const c = { k: 'cloth', c: K.rgb(g ? '#d9a83a' : '#d8c08a'), c2: K.rgb(g ? '#2a5fa8' : '#b89a62'), zs: true, sw: 0.012 * k * (s.kk || 1) }; s.ell(x, y - 0.008 * k, z + 0.012 * k, 0.05 * k, 0.045 * k, 0.045 * k, c, z + 0.005 * k); hull(s, [[x - 0.044 * k, y - 0.03 * k, z + 0.03 * k], [x + 0.044 * k, y - 0.03 * k, z + 0.03 * k], [x - 0.066 * k, y - 0.035 * k, z - 0.06 * k], [x + 0.066 * k, y - 0.035 * k, z - 0.06 * k], [x - 0.044 * k, y + 0.012 * k, z + 0.03 * k], [x + 0.044 * k, y + 0.012 * k, z + 0.03 * k], [x - 0.066 * k, y + 0.004 * k, z - 0.06 * k], [x + 0.066 * k, y + 0.004 * k, z - 0.06 * k]], c); for (const d of [-1, 1]) s.box(x + d * 0.05 * k - 0.015 * k, y - 0.0 * k, z - 0.11 * k, x + d * 0.05 * k + 0.015 * k, y + 0.03 * k, z - 0.03 * k, c); s.ell(x, y + 0.01 * k, z - 0.004 * k, 0.034 * k, 0.034 * k, 0.042 * k, m); s.box(x - 0.008 * k, y + 0.028 * k, z - 0.085 * k, x + 0.008 * k, y + 0.044 * k, z - 0.036 * k, m); s.rcone([x, y + 0.038 * k, z + 0.03 * k], [x, y + 0.046 * k, z + 0.062 * k], 0.009 * k, 0.006 * k, g ? K.mat.gold() : m); }
// de grote sfinx: een liggende leeuw met het hoofd van een farao, kijkt naar +x; L = lengte
function greatSphinx(s0, x, y, len, g) { const k = len; const s = K.figXf(s0, x, y, k); const m = K.mat.rock('#e0c690'); s.box(-0.52, -0.2, 0, 0.6, 0.2, 0.035, sand('#c8ad78'));
  s.skin([{ a: [-0.36, 0, 0.15], b: [0.12, 0, 0.17], ra: 0.105, rb: 0.112, k: 0.05 }, { a: [-0.38, -0.09, 0.11], b: [-0.2, -0.13, 0.085], ra: 0.085, rb: 0.05 }, { a: [-0.38, 0.09, 0.11], b: [-0.2, 0.13, 0.085], ra: 0.085, rb: 0.05 }, { a: [-0.24, -0.15, 0.06], b: [-0.06, -0.15, 0.055], ra: 0.03, rb: 0.026 }, { a: [-0.24, 0.15, 0.06], b: [-0.06, 0.15, 0.055], ra: 0.03, rb: 0.026 }, { a: [0.13, 0, 0.17], b: [0.2, 0, 0.27], ra: 0.105, rb: 0.07 }, { a: [0.16, -0.085, 0.1], b: [0.54, -0.085, 0.07], ra: 0.05, rb: 0.036 }, { a: [0.16, 0.085, 0.1], b: [0.54, 0.085, 0.07], ra: 0.05, rb: 0.036 }], m, 0.03); s.cap([-0.44, 0.08, 0.07], [-0.3, 0.19, 0.06], 0.017, m); s.box(0.24, -0.03, 0.035, 0.27, 0.03, 0.19, sand('#c8a86c'));
  const T = { kk: k, kzz: k, prims: s.prims, lights: s.lights, pt: (a) => s.pt([a[1], a[0], a[2]]) }; const F = { ...T, ell: (a, b, c, r0, r1, r2, mm, zm) => s.ell(b, a, c, r1, r0, r2, mm, zm), box: (a0, b0, z0, a1, b1, z1, mm) => s.box(b0, a0, z0, b1, a1, z1, mm), rcone: (a, b, r0, r1, mm) => s.rcone([a[1], a[0], a[2]], [b[1], b[0], b[2]], r0, r1, mm), poly: (pl0, bb, mm) => s.poly(pl0.map(([a, b, c, d]) => [b, a, c, d]), [bb[1], bb[0], bb[2], bb[4], bb[3], bb[5]], mm) }; nemes(F, 0, 0.23, 0.38, 1.75, m, g); }
function guild(s, st, L) {
  ground(s, -0.98, -0.98, 0.98, 0.98, '#c9ad7c');
  if (L >= 2) ground(s, -0.8, -0.1, 0.6, 0.9, '#dcc89c');
  const gold = L >= 5;
  const z0 = L >= 2 ? 0.06 : 0; const H = 0.5 + L * 0.05;
  if (L >= 2) s.box(-0.94, -0.94, 0, 0.34, -0.22, z0, sand());
  const b = blk(s, -0.92, -0.92, 0.32, -0.26, z0, H, L >= 2 ? wm(z0, H) : mud(C.mud), 0.02);
  roofOn(s, b, L >= 2 ? wm(0, H + 0.1) : mud(C.mud));
  if (L >= 3) paint(s, b.x0 + b.t, b.y0 + b.t, b.x1 - b.t, b.y1 - b.t, H - 0.045, gold);
  hole(s, b, '+y', -0.42, -0.22, z0, z0 + 0.34, doorM());
  for (const x of [-0.8, -0.62, 0.0, 0.18]) hole(s, b, '+y', x, x + 0.08, z0 + 0.18, z0 + 0.3, pl(C.dark));
  windows(s, b, H - 0.18, 0.08, 0.06, '+y');
  // bovenverdieping achteraan links
  if (L >= 2) {
    const u = blk(s, -0.88, -0.88, -0.3, -0.5, H + 0.02, H + 0.3, wm(H, H + 0.3), 0.015);
    roofOn(s, u, wm(H, H + 0.4));
    windows(s, u, H + 0.14, 0.07, 0.06);
    vent(s, -0.45, -0.78, H + 0.345, 1);
  }
  // afdak (1-2) of zuilengang (3-5) langs de voorkant
  if (L <= 2) shade(s, -0.9, -0.26, 0.3, 0.02, 0, 0.36, [[-0.88, 0.02], [-0.3, 0.02], [0.28, 0.02]]);
  else {
    for (let k = 0; k < 5; k++) papyrus(s, -0.86 + k * 0.29, 0.0, z0, H * 0.72, 0.028, gold ? C.capG : C.cap);
    s.box(-0.92, -0.26, z0 + H * 0.72, 0.32, 0.04, z0 + H * 0.72 + 0.045, wm(0.3, H));
    paint(s, -0.92, -0.26, 0.32, 0.04, z0 + H * 0.72 + 0.015, gold);
  }
  // pottenbakkersoven en kruiken
  s.cyl(0.62, 0.1, 0.11, 0, 0.18, mud(C.mud));
  s.frustum(0.62, 0.1, 0.1, 0.05, 0.18, 0.36, mud(C.mud), null, true);
  s.box(0.58, 0.2, 0.04, 0.66, 0.215, 0.12, pl('#ff8a2a'));
  const smoke = [0.62, 0.1, 0.37];
  jars(s, 0.42, 0.42, 3); jars(s, -0.86, 0.3, 2); K.sacks(s, -0.7, 0.62);
  K.fig(s, 0.45, 0.2, { body: '#efe6d2', skin: 2, weapon: 'tool', tool: 'hammer' }, 'work', 1);
  if (L >= 2) {
    scales(s, -0.1, 0.38, gold);
    // weefgetouw
    for (const x of [-0.62, -0.38]) s.box(x - 0.012, 0.3 - 0.012, 0, x + 0.012, 0.3 + 0.012, 0.32, K.mat.wood('#6b4523'));
    s.box(-0.6, 0.296, 0.06, -0.4, 0.304, 0.3, K.mat.cloth('#efe6d2', C.blue));
  }
  if (L >= 3) {
    K.cart(s, 0.2, 0.74, 'crates');
    K.fig(s, -0.1, 0.56, { body: '#efe6d2', hat: C.blue }, 'idle', 0);
    K.fig(s, -0.4, 0.7, { body: '#e8dcc0', carry: 'gold' }, 'walk', 3);
  }
  if (L >= 3) for (const x of [-0.54, -0.1]) pharaoh(s, x, 0.16, L >= 4 ? 1.12 : 0.95, K.mat.rock(gold ? '#ead8b0' : '#d6b982'), gold);
  if (L >= 4) { // pakhuis rechts met twee graanschuren
    const a = blk(s, 0.36, -0.94, 0.94, -0.4, 0, 0.42, wm(0, 0.42, C.grey), 0.015);
    roofOn(s, a, wm(0, 0.5, C.grey), 0.025, 0.04);
    hole(s, a, '+x', -0.76, -0.58, 0, 0.28, doorM());
    hole(s, a, '+y', 0.5, 0.62, 0, 0.26, doorM());
    for (const x of [0.52, 0.78]) granary(s, x, -0.68, 0.1, 0.3, null, gold, 0.45);
    banners(s, L, [[0.96, -0.2, 'x'], [-0.96, 0.96, 'y']]);
  }
  if (L >= 5) {
    kiosk(s, -0.1, -0.78, 0.22, -0.46, H + 0.045, 0.3, true, K.mat.gold());
    for (const x of [-0.5, 0.0]) K.brazier(s, x, 0.94);
  }
  return { flag: pennant(s, -0.84, -0.84, L >= 2 ? H + 0.345 : H + 0.045, 0.38, C.blue, gold), smoke };
}

// Bouwloods (2x2): 1 een rieten loods op palen, tichels die drogen, steenblokken en een tichelaar; 2 een lemen opslag,
// een half gebouwde muur in de steigers, een slede met een blok en een hijsbalk; 3 een gekalkt kantoor met een
// beschilderde band, een liggende obelisk die gladgemaakt wordt, een gouden piramidion en vaandels.
function lodge(s, st, L) {
  ground(s, -0.98, -0.98, 0.98, 0.98, '#c4a676');
  const gold = L >= 3;
  let flag = null;
  if (L >= 2) {
    const z0 = L >= 3 ? 0.05 : 0;
    if (L >= 3) s.box(-0.94, -0.94, 0, -0.36, -0.46, z0, sand());
    const b = blk(s, -0.92, -0.92, -0.38, -0.48, z0, 0.5, L >= 3 ? wm(z0, 0.5) : mud(C.mud), 0.018);
    roofOn(s, b, L >= 3 ? wm(0, 0.6) : mud(C.mud));
    if (L >= 3) { paint(s, b.x0 + b.t, b.y0 + b.t, b.x1 - b.t, b.y1 - b.t, 0.455, true); vent(s, -0.8, -0.8, 0.545, 1); }
    hole(s, b, '+y', -0.76, -0.62, z0, z0 + 0.28, doorM());
    hole(s, b, '+x', -0.75, -0.65, 0.3, 0.38);
    windows(s, b, 0.3, 0.06, 0.05, '+y+x');
    flag = pennant(s, -0.46, -0.86, 0.545, 0.4, C.blue, gold);
  }
  // rieten loods met hout en gereedschap eronder
  shade(s, -0.34, -0.92, 0.3, -0.48, 0, 0.44 + L * 0.03);
  K.planks(s, -0.2, -0.7, 4);
  const logM = K.mat.logs('#8a6a44');
  for (let k = 0; k < 3; k++) s.hcyl('x', -0.82 + k * 0.07, 0.035, 0.034, 0.02, 0.26, logM);
  if (L <= 1) K.blocks(s, -0.7, -0.66, 4, '#e2cc96');
  // tichels drogen op het veld; stapels gebakken tichels
  brickRows(s, 0.42, -0.92, 0.94, -0.42, 4);
  s.box(0.5, -0.32, 0, 0.7, -0.18, 0.14, mud(C.mud)); if (L >= 2) s.box(0.74, -0.32, 0, 0.92, -0.18, 0.1, mud(C.mudL));
  K.fig(s, 0.68, -0.05, { body: '#efe6d2', skin: 2, weapon: 'tool', tool: 'hammer' }, 'work', 2);
  K.blocks(s, -0.8, 0.0, L >= 2 ? 6 : 4, '#e2cc96');
  if (L >= 2) {
    // half gebouwde muur in de steigers
    s.box(-0.2, 0.58, 0, 0.36, 0.7, 0.34, mud(C.mudL)); s.box(0.36, 0.58, 0, 0.6, 0.7, 0.22, mud(C.mudL));
    for (const x of [-0.22, 0.18, 0.58]) for (const y of [0.54, 0.74]) s.box(x - 0.01, y - 0.01, 0, x + 0.01, y + 0.01, 0.56, K.mat.wood('#6b4523'));
    s.box(-0.24, 0.52, 0.36, 0.6, 0.76, 0.38, K.mat.wood('#8a5f33'));
    K.fig(s, 0.1, 0.64, { body: '#efe6d2', weapon: 'tool', tool: 'hammer' }, 'work', 4);
    // slede met een steenblok, getrokken aan een touw
    s.box(-0.62, 0.3, 0, -0.32, 0.42, 0.03, K.mat.wood('#7a5129'));
    s.box(-0.6, 0.31, 0.03, -0.38, 0.41, 0.17, sand('#e2cc96'));
    s.cap([-0.32, 0.36, 0.04], [-0.1, 0.36, 0.1], 0.004, pl('#cdbb92'));
    K.fig(s, -0.08, 0.36, { body: '#e8dcc0', skin: 2 }, 'walk', 1);
    K.hoist(s, 0.86, 0.4, 0.7, 'crate', -1);
  }
  if (L >= 3) { // liggende obelisk en een gouden piramidion op een bok
    s.box(-0.72, 0.84, 0, 0.3, 0.94, 0.02, K.mat.wood('#7a5129'));
    batter(s, -0.7, 0.82, 0.2, 0.96, 0.02, 0.14, 0, 0.0, sand('#e8d5a2'));
    s.poly([[0, 0, -1, -0.02], [0, -1, 0, -0.82], [0, 1, 0, 0.96], [-1, 0, 0, -0.2], [1, 0, 1, 0.34]], [0.2, 0.82, 0.02, 0.32, 0.96, 0.14], sand('#e8d5a2'));
    s.box(0.46, 0.84, 0, 0.62, 0.96, 0.1, K.mat.wood('#7a5129'));
    s.hip(0.47, 0.85, 0.61, 0.95, 0.1, 0.12, K.mat.gold(), 0);
    banners(s, 4, [[0.96, 0.0, 'x'], [-0.96, 0.6, 'y']]);
  }
  return flag ? { flag } : {};
}

// Adelshof (2x2): een Egyptische villa in een ommuurde tuin. 1 een gekalkt huis op een stenen voet met een verhoogde
// middenhal (lichtspleten), een loggia op papyruszuilen, een vijver met palmen en een lage tuinmuur; 2 een vrouwenvleugel
// rechts, een dakpaviljoen, windvangers, een pyloonpoort in een hogere muur, vaandels en wachters; 3 goud: kapitelen,
// banden en een gouden paviljoen, obelisken bij de poort, sfinxen langs het pad en vuurschalen.
function court(s, st, L) {
  const gold = L >= 3;
  ground(s, -0.98, -0.98, 0.98, 0.98, '#cdb486');
  ground(s, -0.9, 0.0, 0.88, 0.9, '#a8a060');
  K.paving(s, -0.3, -0.06, 0.02, 0.96, '#e6d6ae', 0.015);
  // tuinmuur langs de voorkant (poort bij x -0.3..0.02) en de rechterkant
  const wh = L >= 2 ? 0.26 : 0.16; const wmM = L >= 2 ? wm(0, 0.3, C.grey) : mud(C.mudL);
  s.box(-0.97, 0.91, 0, -0.3, 0.97, wh, wmM); s.box(0.02, 0.91, 0, 0.97, 0.97, wh, wmM); s.box(0.91, -0.3, 0, 0.97, 0.91, wh, wmM);
  if (L >= 2) { for (const [x0, x1] of [[-0.97, -0.3], [0.02, 0.97]]) paint(s, x0, 0.91, x1, 0.97, wh - 0.01, gold); paint(s, 0.91, -0.3, 0.97, 0.91, wh - 0.01, gold); }
  // het huis
  const z0 = 0.08; const H = 0.6 + L * 0.06;
  s.box(-0.92, -0.94, 0, 0.42, -0.1, z0, sand());
  const b = blk(s, -0.88, -0.9, 0.38, -0.3, z0, H, wm(z0, H), 0.02);
  roofOn(s, b, wm(0, H + 0.1));
  paint(s, b.x0 + b.t, b.y0 + b.t, b.x1 - b.t, b.y1 - b.t, H - 0.045, gold);
  // verhoogde middenhal met lichtspleten
  const c = blk(s, -0.6, -0.78, 0.0, -0.44, H + 0.02, H + 0.2, wm(H, H + 0.2), 0.01);
  roofOn(s, c, wm(H, H + 0.3), 0.02, 0.035);
  for (const x of [-0.5, -0.36, -0.22, -0.08]) { hole(s, c, '+y', x, x + 0.06, H + 0.07, H + 0.15, pl(C.dark)); hole(s, c, '-y', x, x + 0.06, H + 0.07, H + 0.15, pl(C.dark)); }
  for (const y of [-0.68, -0.56]) { hole(s, c, '+x', y, y + 0.06, H + 0.07, H + 0.15, pl(C.dark)); hole(s, c, '-x', y, y + 0.06, H + 0.07, H + 0.15, pl(C.dark)); }
  // loggia op papyruszuilen
  for (let k = 0; k < 5; k++) papyrus(s, -0.82 + k * 0.29, -0.14, z0, H * 0.8 - z0, 0.03, gold ? C.capG : C.cap);
  s.box(-0.88, -0.32, H * 0.8, 0.38, -0.1, H * 0.8 + 0.05, wm(0.3, H));
  paint(s, -0.88, -0.32, 0.38, -0.1, H * 0.8 + 0.02, gold);
  hole(s, b, '+y', -0.24, -0.08, z0, z0 + 0.34, doorM());
  for (const x of [-0.72, -0.5, 0.08, 0.24]) hole(s, b, '+y', x, x + 0.08, z0 + 0.2, z0 + 0.32, pl(C.dark));
  windows(s, b, H - 0.2, 0.08, 0.06, '+y');
  // vijver met palmen
  pool(s, 0.26, 0.18, 0.78, 0.62);
  plant.palm(s, 0.12, 0.72, 0.7); plant.palm(s, 0.82, 0.1, 0.66);
  if (L <= 1) plant.bush(s, -0.6, 0.5, 0.07);
  let flag = pennant(s, -0.8, -0.82, H + 0.045, 0.42, C.blue, gold);
  const A = {};
  if (L >= 2) {
    // vrouwenvleugel rechts
    const a = blk(s, 0.42, -0.92, 0.88, -0.36, 0, 0.5, wm(0, 0.5, C.grey), 0.015);
    roofOn(s, a, wm(0, 0.58, C.grey), 0.025, 0.04);
    shade(s, 0.5, -0.84, 0.8, -0.56, 0.54, 0.68);
    hole(s, a, '+x', -0.7, -0.56, 0, 0.28, doorM());
    hole(s, a, '+y', 0.56, 0.64, 0.24, 0.34, pl(C.dark)); hole(s, a, '+y', 0.72, 0.8, 0.24, 0.34, pl(C.dark));
    vent(s, 0.2, -0.82, H + 0.045, 1.1); vent(s, -0.8, -0.5, H + 0.045, 1.1);
    // pyloonpoort
    pylon(s, -0.5, 0.86, -0.3, 0.98, 0, 0.5, gold);
    pylon(s, 0.02, 0.86, 0.22, 0.98, 0, 0.5, gold);
    s.box(-0.32, 0.88, 0.38, 0.04, 0.96, 0.44, sand('#e2cda2'));
    plant.palm(s, -0.75, 0.4, 0.72);
    for (const x of [-0.42, 0.14]) K.fig(s, x, 0.76, { body: '#efe6d2', weapon: 'spear', armor: true, team: C.blue }, 'idle', 0);
    const bx = b.at('+x', z0 + 0.3) + 0.004;
    K.wallBanner(s, 'x', bx, -0.8, 0.12, z0 + 0.12, H - 0.08, C.blue, '#d9ad3c');
    K.wallBanner(s, 'y', b.at('+y', z0 + 0.3) + 0.004, -0.42, 0.1, z0 + 0.1, H * 0.8 - 0.04, C.red, '#d9ad3c');
    // dakpaviljoen
    const kt = kiosk(s, 0.06, -0.8, 0.3, -0.42, H + 0.045, 0.26, gold, gold ? K.mat.gold() : reed());
    if (gold) { A.glow = [0.18, -0.61, kt - 0.12]; s.ell(0.18, -0.61, kt - 0.13, 0.04, 0.04, 0.05, pl('#ffd27a', true)); }
    flag = pennant(s, -0.8, -0.82, H + 0.045, 0.5, C.blue, gold);
  }
  if (L >= 3) {
    obelisk(s, -0.62, 0.8, 0.8, 0.035, true); obelisk(s, 0.34, 0.8, 0.8, 0.035, true);
    for (const y of [0.22, 0.5]) { sphinx(s, -0.4, y, 1, 0, 0.55, true); sphinx(s, 0.1, y, -1, 0, 0.55, true); }
    for (const x of [-0.36, 0.08]) K.brazier(s, x, 0.02);
  }
  A.flag = flag;
  return A;
}

// Kathedraal (3x3, ontworpen op -1..1): een tempel zoals Karnak. Vooraan een grote pyloon met een poort, daarachter een
// zuilenzaal (hypostyle) met een verhoogd middenschip en lichtspleten, achteraan het heiligdom. 1 kleiner, twee
// vlaggenmasten, steenblokken van de bouw; 2 hoger, vier masten, twee obelisken, ramsfinxen, een heilig meer en palmen;
// 3 goud op banden, kapitelen en obelisken, zittende kolossen bij de poort, meer sfinxen, vaandels en vuurschalen.
function cathedral(s, st, L) {
  const gold = L >= 3;
  K.paving(s, -0.99, -0.99, 0.99, 0.99, '#d9c69a', 0.015);
  const stoneM = sand('#dcc59a'); const pyM = sand('#e2cda2');
  const z = 0.05;
  s.box(-0.9, -0.98, 0, 0.9, 0.46, z, sand('#c8ad78'));
  // heiligdom achteraan
  const Hs = 0.5 + L * 0.04;
  const sa = blk(s, -0.48, -0.96, 0.48, -0.44, z, z + Hs, stoneM, 0.025);
  s.box(-0.5, -0.98, z + Hs, 0.5, -0.42, z + Hs + 0.045, stoneM);
  paint(s, -0.48, -0.96, 0.48, -0.44, z + Hs - 0.03, gold);
  hole(s, sa, '-y', -0.06, 0.06, z, z + 0.3, pl('#1e1a16'));
  for (const y of [-0.85, -0.6]) { hole(s, sa, '+x', y, y + 0.05, z + Hs - 0.2, z + Hs - 0.1, pl(C.dark)); hole(s, sa, '-x', y, y + 0.05, z + Hs - 0.2, z + Hs - 0.1, pl(C.dark)); }
  // zuilenzaal: schermmuren, zuilen rondom, een donkere binnenkant, het dak en het verhoogde middenschip
  const Ha = 0.62 + L * 0.06; const Hn = Ha + 0.2 + L * 0.03;
  const X = 0.86; const Y0 = -0.44; const Y1 = 0.44;
  s.box(-X + 0.1, Y0 + 0.06, z, X - 0.1, Y1 - 0.02, Ha, pl('#3a2e22'));
  for (const sx of [-1, 1]) s.box(sx > 0 ? X - 0.05 : -X, Y0 + 0.02, z, sx > 0 ? X : -X + 0.05, Y1, z + 0.26, stoneM);
  s.box(-X, Y0, z, -0.48, Y0 + 0.05, z + 0.26, stoneM); s.box(0.48, Y0, z, X, Y0 + 0.05, z + 0.26, stoneM);
  const capC = gold ? C.capG : C.cap;
  for (let k = 0; k < 5; k++) { const y = Y0 + 0.08 + k * ((Y1 - Y0 - 0.16) / 4); for (const sx of [-1, 1]) papyrus(s, sx * (X - 0.02), y, z, Ha - z, 0.045, capC); }
  for (const sx of [-1, 1]) papyrus(s, sx * 0.62, Y0 - 0.0, z, Ha - z, 0.045, capC);
  s.box(-X - 0.04, Y0 - 0.04, Ha, X + 0.04, Y1, Ha + 0.06, stoneM);
  paint(s, -X - 0.04, Y0 - 0.04, X + 0.04, Y1, Ha + 0.03, gold);
  const n = blk(s, -0.32, Y0 + 0.02, 0.32, Y1 - 0.02, Ha + 0.06, Hn, stoneM, 0.015);
  s.box(-0.34, Y0, Hn, 0.34, Y1, Hn + 0.045, stoneM);
  paint(s, -0.32, Y0 + 0.02, 0.32, Y1 - 0.02, Hn - 0.02, gold);
  for (let k = 0; k < 4; k++) { const y = Y0 + 0.1 + k * 0.2; hole(s, n, '+x', y, y + 0.1, Ha + 0.1, Hn - 0.06, pl(C.dark)); hole(s, n, '-x', y, y + 0.1, Ha + 0.1, Hn - 0.06, pl(C.dark)); }
  // de grote pyloon met de poort
  const PH = [0, 0.95, 1.15, 1.25][L];
  pylon(s, -0.96, 0.42, -0.15, 0.76, 0, PH, gold, pyM);
  pylon(s, 0.15, 0.42, 0.96, 0.76, 0, PH, gold, pyM);
  const GH = PH * 0.68;
  const gate = blk(s, -0.16, 0.46, 0.16, 0.72, 0, GH, pyM, 0);
  s.box(-0.19, 0.44, GH, 0.19, 0.74, GH + 0.06, pyM);
  paint(s, -0.16, 0.46, 0.16, 0.72, GH + 0.02, gold);
  hole(s, gate, '+y', -0.08, 0.08, 0, GH * 0.72, doorM());
  hole(s, gate, '-y', -0.08, 0.08, 0, GH * 0.72, doorM());
  if (gold) s.box(-0.1, 0.72, GH * 0.72, 0.1, 0.735, GH * 0.72 + 0.04, K.mat.gold());
  // vlaggenmasten in de nissen van de pyloon
  const masts = L >= 2 ? [-0.78, -0.36, 0.36, 0.78] : [-0.5, 0.5];
  masts.forEach((x, i) => pennant(s, x, 0.79, 0, PH + 0.4, i % 2 ? C.blue : C.red, gold));
  if (L <= 1) { K.blocks(s, 0.62, -0.72, 6, '#e2cc96'); K.blocks(s, -0.72, -0.72, 4, '#e2cc96'); K.fig(s, 0.7, -0.5, { body: '#efe6d2', weapon: 'tool', tool: 'hammer' }, 'work', 1); }
  if (L >= 2) {
    obelisk(s, -0.38, 0.88, PH + 0.15, 0.05, gold); obelisk(s, 0.38, 0.88, PH + 0.15, 0.05, gold);
    pool(s, -0.98, -0.98, -0.56, -0.56);
    plant.palm(s, 0.72, -0.62, 0.72); plant.palm(s, 0.88, -0.86, 0.66);
    for (const x of L >= 3 ? [-0.62, -0.86, 0.62, 0.86] : [-0.66, 0.66]) sphinx(s, x, 0.86, 0, 1, 0.55, gold, true);
  }
  if (L >= 3) {
    for (const x of [-0.2, 0.2]) colossus(s, x, 0.86, 0.55, true);
    K.wallBanner(s, 'y', 0.76 - 0.01, -0.62, 0.14, PH * 0.3, PH * 0.82, C.blue, '#d9ad3c');
    K.wallBanner(s, 'y', 0.76 - 0.01, 0.48, 0.14, PH * 0.3, PH * 0.82, C.red, '#d9ad3c');
    for (const [x, y] of [[-0.94, 0.0], [0.94, 0.0]]) K.brazier(s, x, y);
  }
  return { glow: [0, 0.74, GH * 0.45] };
}


// ---------- nog twee soorten huizen ----------
// holle kroonlijst (cavetto): loopt naar boven toe uit; verticale strepen in rood, blauw en wit
function cavetto(s, x0, y0, x1, y1, z, h = 0.05, e = 0.03, g = false) {
  s.box(x0 - 0.008, y0 - 0.008, z - 0.016, x1 + 0.008, y1 + 0.008, z, g ? K.mat.gold() : pl(C.red));
  hull(s, [[x0, y0, z], [x1, y0, z], [x0, y1, z], [x1, y1, z], [x0 - e, y0 - e, z + h], [x1 + e, y0 - e, z + h], [x0 - e, y1 + e, z + h], [x1 + e, y1 + e, z + h]], { k: 'frieze', pat: 'chevron', z0: z, z1: z + h, n: 24, c: K.rgb('#efe6d0'), c2: K.rgb(C.blue), c3: K.rgb(g ? '#e2b33c' : C.red), re: 0.2 });
  s.box(x0 - e - 0.004, y0 - e - 0.004, z + h, x1 + e + 0.004, y1 + e + 0.004, z + h + 0.014, wm(z, z + 0.1)); return z + h + 0.014;
}
const ALL = ['+x', '-x', '+y', '-y'];
// raam met een houten rooster en een gekleurde lijst
function grid(s, f, c, a, z, w = 0.08, h = 0.09, col = C.blue) { pane(s, f, c, a - w / 2 - 0.012, a + w / 2 + 0.012, z - 0.012, z + h + 0.012, pl(col), 0.008); pane(s, f, c, a - w / 2, a + w / 2, z, z + h, { k: 'win', lat: 2, frame: K.rgb('#8a6238') }, 0.012); }
// Soort 1: van een hut van papyrusbundels tot een villa zoals in Amarna: een ommuurde tuin met een lotusvijver, een portiek en
// een hoge middenzaal; 4 graanschuren; 5 een poort met twee kleine pylonen en goud.
function villa(s, L) {
  ground(s, -0.47, -0.47, 0.47, 0.47); const g = L >= 5; const A = {};
  if (L === 1) { // hut van papyrus: gebogen dak van riet, bundels op de hoeken
    s.box(-0.3, -0.3, 0, 0.24, 0.12, 0.2, { k: 'wood', c: K.rgb('#b3a45a'), bw: 0.02 }); s.hcyl('x', -0.09, 0.2, 0.21, -0.32, 0.26, reed('#c9b46a')); for (const x of [-0.31, -0.13, 0.06, 0.25]) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI; const b = ((i + 1) / 8) * Math.PI; s.cap([x, -0.09 + Math.cos(a) * 0.215, 0.2 + Math.sin(a) * 0.215], [x, -0.09 + Math.cos(b) * 0.215, 0.2 + Math.sin(b) * 0.215], 0.014, reed('#a8964e')); }
    for (const [x, y] of [[-0.31, 0.12], [0.25, 0.12], [0.25, -0.3], [-0.31, -0.3]]) { s.cyl(x, y, 0.024, 0, 0.36, reed('#a8964e')); s.frustum(x, y, 0.022, 0.05, 0.36, 0.44, reed('#8fa04e'), null, true); } pane(s, '+y', 0.12, -0.1, 0.02, 0, 0.18, pl('#3a2a1c')); pane(s, '+x', 0.24, -0.14, -0.04, 0.1, 0.17, 'win'); jars(s, 0.34, 0.26, 3); basket(s, -0.34, 0.3); return { smoke: [-0.04, -0.09, 0.42] };
  }
  const x0 = -0.42; const x1 = 0.24; const y0 = -0.42; const y1 = L >= 3 ? -0.04 : 0.06; const h = 0.3; s.box(x0 - 0.02, y0 - 0.02, 0, x1 + 0.02, y1 + 0.14, 0.04, sand()); s.box(x0, y0, 0.04, x1, y1, h, wm(0.04, h)); for (const a of [-0.32, 0.12]) grid(s, '+y', y1, a, 0.14); for (const a of [-0.3, -0.12]) { grid(s, '+x', x1, a, 0.14); grid(s, '-x', x0, a, 0.14); } for (const a of [-0.28, 0.08]) grid(s, '-y', y0, a, 0.14);
  pane(s, '+y', y1, -0.15, -0.03, 0.04, 0.24, doorM()); pane(s, '+y', y1, -0.17, -0.01, 0.245, 0.265, pl(C.red));
  if (L === 2) { flatRoof(s, x0 - 0.01, y0 - 0.01, x1 + 0.01, y1 + 0.01, h, wm(0.2, 0.5), 0.03, 0.045); shade(s, -0.24, y1 + 0.02, 0.06, y1 + 0.13, 0.04, 0.27); const v = vent(s, 0.1, -0.28, h + 0.02, 1); plant.palm(s, 0.36, -0.3, 0.6); s.box(-0.44, 0.4, 0, 0.0, 0.44, 0.12, mud()); s.box(0.2, 0.4, 0, 0.44, 0.44, 0.12, mud()); s.box(0.4, 0.1, 0, 0.44, 0.44, 0.12, mud()); jars(s, -0.34, 0.26, 3); return { smoke: [0.1, -0.28, v] }; }
  // portiek met papyruszuilen, middenzaal met bovenlichten
  for (const x of [-0.38, -0.2, 0.02, 0.2]) papyrus(s, x, y1 + 0.1, 0.04, h - 0.04, 0.02, g ? C.capG : C.cap); cavetto(s, x0, y0, x1, y1 + 0.13, h, 0.045, 0.02, g); const q0 = -0.28; const q1 = 0.1; const r0 = -0.36; const r1 = -0.12; const h2 = h + 0.22; s.box(q0, r0, h + 0.05, q1, r1, h2, wm(h, h2)); for (const f of ALL) for (const d of [-0.1, 0, 0.1]) { if (f[1] === 'x' && d) continue; grid(s, f, f === '+y' ? r1 : f === '-y' ? r0 : f === '+x' ? q1 : q0, f[1] === 'x' ? (r0 + r1) / 2 : (q0 + q1) / 2 + d, h + 0.1, 0.06, 0.06, C.red); } const top = cavetto(s, q0, r0, q1, r1, h2, 0.045, 0.022, g);
  // tuin met vijver, palmen en een beschilderde muur
  const m = L >= 4 ? wm(0, 0.2) : mud(C.mudL); const wl = (a, b, c, d) => { s.box(a, b, 0, c, d, 0.14, m); if (L >= 4) s.box(a - 0.004, b - 0.004, 0.105, c + 0.004, d + 0.004, 0.125, pl(g ? '#d9b04a' : C.blue)); }; wl(-0.46, 0.43, -0.16, 0.46); wl(0.02, 0.43, 0.46, 0.46); wl(0.43, 0.02, 0.46, 0.43); wl(-0.46, 0.12, -0.43, 0.43); K.water(s, 0.06, 0.18, 0.36, 0.38, 0.03, '#d8bf8a'); for (const [x, y] of [[0.14, 0.24], [0.26, 0.32], [0.22, 0.22]]) { s.cyl(x, y, 0.022, 0.03, 0.036, pl('#5f9a4a')); s.ell(x + 0.01, y, 0.046, 0.012, 0.012, 0.014, pl('#e6e0f2')); } plant.palm(s, -0.36, 0.3, 0.5); plant.palm(s, 0.38, -0.36, 0.62); if (L === 3) jars(s, 0.36, -0.06, 3);
  if (L >= 4) { for (const [x, y] of [[0.34, -0.18], [0.36, -0.02]]) granary(s, x, y, 0.08, 0.24, null, g); } else basket(s, 0.36, -0.2);
  if (g) { for (const x of [-0.19, 0.05]) { batter(s, x - 0.045, 0.4, x + 0.045, 0.47, 0, 0.32, 0.012, 0.012, sand(C.sandL)); s.box(x - 0.04, 0.4, 0.31, x + 0.04, 0.47, 0.335, K.mat.gold()); } s.box(-0.15, 0.415, 0.2, 0.01, 0.455, 0.25, sand(C.sandL)); s.ell(-0.07, 0.458, 0.225, 0.02, 0.006, 0.02, K.mat.gold()); K.brazier(s, -0.3, 0.36); A.glow = [-0.09, -0.24, top + 0.05]; } A.smoke = [-0.2, -0.24, top]; return A;
}
// Soort 2: van een rond lemen huisje tot een hoog stadshuis zoals in Thebe: smalle verdiepingen, geruite wandkleden, een dakpaviljoen op
// papyruszuilen; 4 een weefatelier opzij; 5 blauw en goud.
function townHouse(s, L) {
  ground(s, -0.45, -0.45, 0.45, 0.45); const g = L >= 5;
  if (L === 1) { s.cyl(-0.08, -0.08, 0.27, 0, 0.2, wm(0, 0.3, '#cfae7e')); s.ell(-0.08, -0.08, 0.2, 0.27, 0.27, 0.24, wm(0, 0.6, '#cfae7e'), 0.2); s.cyl(-0.08, -0.08, 0.05, 0.42, 0.455, pl(C.dark)); s.box(-0.17, 0.12, 0, 0.01, 0.22, 0.22, wm(0, 0.3, '#cfae7e')); pane(s, '+y', 0.22, -0.13, -0.03, 0, 0.17, doorM()); pane(s, '+x', 0.19, -0.12, -0.05, 0.1, 0.16, 'win'); granary(s, 0.3, -0.24, 0.1, 0.26, wm(0, 0.3, '#cfae7e')); jars(s, 0.26, 0.24, 3); s.box(-0.4, 0.3, 0, -0.2, 0.33, 0.1, mud()); return { smoke: [-0.08, -0.08, 0.47] }; }
  const w = 0.25; const cx = L >= 4 ? -0.16 : -0.06; const cy = -0.12; const n = L === 2 ? 2 : 3; const hf = 0.22; let z = 0.05; s.box(cx - w - 0.03, cy - w - 0.03, 0, cx + w + 0.03, cy + w + 0.03, 0.05, sand());
  for (let i = 0; i < n; i++) { const q = w - i * 0.018; s.box(cx - q, cy - q, z, cx + q, cy + q, z + hf, wm(i ? z - 0.2 : z, z + hf, i % 2 ? '#e6cfa4' : C.white)); s.box(cx - q - 0.012, cy - q - 0.012, z + hf - 0.012, cx + q + 0.012, cy + q + 0.012, z + hf + 0.01, i === n - 1 || L < 3 ? sand(C.sandL) : pl(C.red)); for (const f of ALL) for (const d of [-0.11, 0.11]) { if (f === '+y' && !i && d < 0) continue; grid(s, f, (f[0] === '-' ? -1 : 1) * q + (f[1] === 'x' ? cx : cy), (f[1] === 'x' ? cy : cx) + d, z + 0.09, 0.075, 0.08, i % 2 ? C.red : C.blue); } z += hf; }
  pane(s, '+y', cy + w, cx - 0.17, cx - 0.06, 0.05, 0.22, doorM());
  if (L === 2) flatRoof(s, cx - w + 0.01, cy - w + 0.01, cx + w - 0.01, cy + w - 0.01, z, wm(z, z + 0.1), 0.03, 0.05); else z = cavetto(s, cx - w + 0.04, cy - w + 0.04, cx + w - 0.04, cy + w - 0.04, z, 0.045, 0.03, g);
  // dakpaviljoen
  if (L >= 3) { const q = 0.16; for (const [x, y] of [[-q, -q], [q, -q], [-q, q], [q, q]]) papyrus(s, cx + x, cy + y, z, 0.19, 0.015, g ? C.capG : C.cap); s.box(cx - q - 0.04, cy - q - 0.04, z + 0.19, cx + q + 0.04, cy + q + 0.04, z + 0.21, g ? K.mat.gold() : reed()); s.box(cx - q - 0.03, cy - q - 0.03, z + 0.21, cx + q + 0.03, cy + q + 0.03, z + 0.225, wm(z, z + 1)); s.box(cx - 0.12, cy - 0.12, z, cx + 0.06, cy + 0.02, z + 0.05, K.mat.cloth(C.blue, '#efe6d0', true)); } else shade(s, cx - 0.18, cy - 0.18, cx + 0.04, cy + 0.12, z + 0.02, z + 0.17);
  // wandkleed en zonnescherm aan de straat
  { const c = cy + w; if (L >= 3) { pane(s, '+y', c - 0.016, cx + 0.06, cx + 0.17, 0.27, 0.46, { k: 'frieze', pat: 'chevron', z0: 0.27, z1: 0.46, n: 9, c: K.rgb('#b8402c'), c2: K.rgb('#e6d3a8'), c3: K.rgb('#2f6fb5'), re: 0.1 }, 0.03); } shade(s, cx + 0.02, c + 0.02, cx + 0.24, c + 0.16, 0, 0.2); jars(s, cx + 0.08, c + 0.1, 2); }
  if (L >= 4) { const a0 = cx + w + 0.03; s.box(a0, -0.36, 0, 0.46, 0.08, 0.27, wm(0, 0.3, '#e6cfa4')); flatRoof(s, a0, -0.36, 0.46, 0.08, 0.27, wm(0.2, 0.4, '#e6cfa4'), 0.025, 0.04); pane(s, '+y', 0.08, a0 + 0.1, a0 + 0.2, 0, 0.19, doorM()); grid(s, '+x', 0.46, -0.24, 0.12); grid(s, '+x', 0.46, -0.05, 0.12); grid(s, '-y', -0.36, (a0 + 0.46) / 2, 0.12); shade(s, a0 + 0.05, -0.3, 0.42, 0.02, 0.29, 0.42); for (const x of [0.2, 0.42]) s.cyl(x, 0.3, 0.01, 0, 0.3, K.mat.wood(C.post)); s.cap([0.18, 0.3, 0.29], [0.44, 0.3, 0.29], 0.009, K.mat.wood(C.post)); s.box(0.22, 0.296, 0.07, 0.4, 0.304, 0.285, K.mat.cloth('#efe6d0', C.blue, true)); } else plant.palm(s, 0.36, -0.28, 0.66);
  if (g) { for (const x of [cx - 0.22, cx + 0.02]) K.brazier(s, x - 0.04, cy + w + 0.1); } return { smoke: [cx - 0.1, cy - 0.1, z + 0.02], ...(g ? { glow: [cx, cy, z + 0.24] } : {}) };
}

// beelden en losse spullen rekken niet uit als het gelijkvloers hoger wordt (storey.js)
jars = solid(jars); granary = solid(granary); yardWall = low(yardWall); chariot = solid(chariot); sphinx = solid(sphinx); pharaoh = solid(pharaoh); greatSphinx = solid(greatSphinx); colossus = solid(colossus);

export const EGYPT = { house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, monument, tc, harbor, mill, academy, guild, lodge, court, cathedral };
