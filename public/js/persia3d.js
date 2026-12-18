// Gebouwen van Perzië in 3D (zie civkit.js voor de afspraken): gepleisterde leemhuizen met koepels, windtorens
// (badgir), tegelpoorten (iwan), een bazaar onder een rij koepeltjes, een waterreservoir (ab anbar) met windtorens,
// een paleis met een grote turkooise koepel en minaretten, en de zuilenhal van Persepolis (apadana) als monument.
// Niveaus: 1 zandkleurige leem, klein; 2 groter, licht pleister op een stenen voet; 3 wit met een blauwe tegelband en
// een iwan; 4 een aanbouw rechts of vooraan en vaandels; 5 turkooise koepels met goud, lantaarns.
import { K, M, plant } from './civkit.js';

const C = { turq: '#1f9a9a', dome: '#2aa3a3', blue: '#2a64a8', niche: '#1f3550', base: '#c4ad86', white: '#f4efe4', pot: '#b0643a', wood: '#6b4523' };
const WALL = [null, '#d4bb8a', '#e2cfa6', '#ece1c7', '#f0e8d5', '#f5f0e5'];

const pl = (L, z0, z1, c) => K.mat.plaster(c || WALL[L], z0, z1);
const tile = (c = C.turq) => ({ k: 'stone', c: K.rgb(c), row: 0.032, bw: 0.032 }); // geglazuurde tegels op een vlak
const dark = () => K.mat.plain(C.niche);
const gold = () => K.mat.gold();

// blok tegen een gevel: face 'y' = gevel op y = c, 'x' = op x = c; d0..d1 loodrecht erop (+ = naar buiten), a0..a1 erlangs
function fb(s, face, c, d0, d1, a0, a1, z0, z1, m) {
  return face === 'y' ? s.box(a0, c + d0, z0, a1, c + d1, z1, m) : s.box(c + d0, a0, z0, c + d1, a1, z1, m);
}
// halve cirkel bovenaan een opening (liggende cilinder loodrecht op de gevel)
function arch(s, face, c, d0, d1, am, r, z, m) {
  return face === 'y' ? s.hcyl('y', am, z, r, c + d0, c + d1, m) : s.hcyl('x', am, z, r, c + d0, c + d1, m);
}
// spitsboogvenster: glas (lichtpunt voor de nacht) met een donkere boog erboven
function awin(s, face, c, a, z, w = 0.07, h = 0.12) {
  s.win(face, c, a, a + w, z, z + h);
  arch(s, face, c, -0.004, 0.011, a + w / 2, w / 2, z + h, dark());
}
function adoor(s, face, c, a, z, w = 0.1, h = 0.2, col = '#5a3a1e') {
  s.win(face, c, a, a + w, z, z + h, K.mat.door(col));
  arch(s, face, c, -0.004, 0.011, a + w / 2, w / 2, z + h, K.mat.plain('#3a2a1e'));
}

// gepleisterd blok met een stenen voet (vanaf 2) en een blauwe tegelband (vanaf 3)
function body(s, st, L, x0, y0, x1, y1, z0, z1, o = {}) {
  let zb = z0;
  if (L >= 2 && !o.noSocle) { zb = z0 + Math.min(0.08, (z1 - z0) * 0.18); s.box(x0 - 0.008, y0 - 0.008, z0, x1 + 0.008, y1 + 0.008, zb, K.mat.stone(C.base)); }
  K.walls(s, st, x0, y0, x1, y1, zb, z1, { wall: 'plaster', c: o.c || WALL[L], blank: o.blank });
  if (L >= 3 && !o.noBand) {
    const bz = z1 - Math.min(0.1, (z1 - z0) * 0.2);
    s.box(x0 - 0.006, y0 - 0.006, bz, x1 + 0.006, y1 + 0.006, bz + 0.024, K.mat.plain(C.blue));
  }
}
// plat dak: een plaat, vanaf 2 met een borstwering rondom (vier lage randen); geeft de hoogte van de rand terug
function roofTop(s, L, x0, y0, x1, y1, z, o = {}) {
  const m = pl(L, z, z + 0.1, o.c);
  s.box(x0 - 0.012, y0 - 0.012, z, x1 + 0.012, y1 + 0.012, z + 0.025, m);
  if (L < 2 || o.noRim) return z + 0.025;
  const r = 0.025; const h = 0.07; const rm = L >= 5 && o.gold ? gold() : m;
  s.box(x0 - 0.012, y0 - 0.012, z, x1 + 0.012, y0 - 0.012 + r, z + h, rm); s.box(x0 - 0.012, y1 + 0.012 - r, z, x1 + 0.012, y1 + 0.012, z + h, rm);
  s.box(x0 - 0.012, y0, z, x0 - 0.012 + r, y1, z + h, rm); s.box(x1 + 0.012 - r, y0, z, x1 + 0.012, y1, z + h, rm);
  return z + h;
}
// kantelen (een blokje per kanteel) langs de vier randen
function merlons(s, x0, y0, x1, y1, z, m, step = 0.14, w = 0.05, h = 0.06) {
  const nx = Math.max(1, Math.round((x1 - x0) / step)); const ny = Math.max(1, Math.round((y1 - y0) / step));
  for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx; s.box(x - w / 2, y0, z, x + w / 2, y0 + 0.03, z + h, m); s.box(x - w / 2, y1 - 0.03, z, x + w / 2, y1, z + h, m); }
  for (let i = 1; i < ny; i++) { const y = y0 + ((y1 - y0) * i) / ny; s.box(x0, y - w / 2, z, x0 + 0.03, y + w / 2, z + h, m); s.box(x1 - 0.03, y - w / 2, z, x1, y + w / 2, z + h, m); }
}
// koepel: wit pleister tot 2, turkooise tegels vanaf 3 (of o.turq); op 5 een gouden top. Geeft de top terug.
function pdome(s, L, cx, cy, r, z, o = {}) {
  const tq = o.turq ?? L >= 3;
  let zd = z;
  if (o.drum) {
    s.cyl(cx, cy, r * 0.96, z, z + o.drum, pl(L, z, z + o.drum, C.white));
    if (tq) s.cyl(cx, cy, r * 0.975, z + o.drum - 0.035, z + o.drum - 0.012, tile(C.blue));
    zd = z + o.drum;
  }
  const k = o.k || 0.92;
  s.ell(cx, cy, zd, r, r, r * k, tq ? K.mat.glaze(C.dome, cx, cy) : M.white('#f3efe6', zd, zd + r), zd);
  let top = zd + r * k;
  if (L >= 5 || o.gold) { s.cyl(cx, cy, 0.007, top - 0.01, top + 0.06, gold()); s.ell(cx, cy, top + 0.07, 0.016, 0.016, 0.02, gold()); top += 0.09; }
  else if (tq) { s.ell(cx, cy, top + 0.012, 0.014, 0.014, 0.02, K.mat.plain('#e6dcc6')); top += 0.03; }
  return top;
}
// windtoren (badgir): smalle vierkante toren met lamellen bovenaan aan vier kanten en een platte kap
function badgir(s, L, x, y, w, z0, z1) {
  s.box(x - w, y - w, z0, x + w, y + w, z1, pl(L, z0, z1, L >= 3 ? C.white : null));
  const vz0 = z1 - Math.min(0.16, (z1 - z0) * 0.45); const vz1 = z1 - 0.025;
  const vm = { ...M.bars(L >= 3 ? C.white : WALL[L]), n: 3 };
  s.win('y', y + w, x - w * 0.7, x + w * 0.7, vz0, vz1, vm); s.win('y', y - w - 0.008, x - w * 0.7, x + w * 0.7, vz0, vz1, vm);
  s.win('x', x + w, y - w * 0.7, y + w * 0.7, vz0, vz1, vm); s.win('x', x - w - 0.008, y - w * 0.7, y + w * 0.7, vz0, vz1, vm);
  s.box(x - w * 1.2, y - w * 1.2, z1, x + w * 1.2, y + w * 1.2, z1 + 0.02, L >= 5 ? gold() : pl(L, z1, z1 + 0.1, C.white));
  return z1 + 0.02;
}
// iwan: hoge poort met een tegelkader en een donkere spitsboog-nis, onderaan een deur
function iwan(s, L, face, c, a0, a1, z0, z1, o = {}) {
  const w = a1 - a0; const am = (a0 + a1) / 2; const d = o.d ?? 0.05;
  fb(s, face, c, -0.02, d, a0, a1, z0, z1, pl(L, z0, z1, L >= 3 ? C.white : null));
  fb(s, face, c, d, d + 0.008, a0 + w * 0.08, a1 - w * 0.08, z0 + 0.02, z1 - w * 0.08, tile(L >= 3 ? C.turq : '#c9b48a'));
  const nr = w * 0.27; const nz = z1 - w * 0.2 - nr;
  fb(s, face, c, d + 0.008, d + 0.014, am - nr, am + nr, z0, nz, dark());
  arch(s, face, c, d + 0.008, d + 0.014, am, nr, nz, dark());
  if (o.door !== false) fb(s, face, c, d + 0.014, d + 0.02, am - nr * 0.55, am + nr * 0.55, z0, z0 + Math.min(0.26, (nz - z0) * 0.6), K.mat.door('#5a3a1e'));
  fb(s, face, c, -0.025, d + 0.012, a0 - 0.012, a1 + 0.012, z1, z1 + 0.025, L >= 5 ? gold() : pl(L, z1, z1 + 0.1, C.white));
  return z1 + 0.025;
}
// minaret: stenen voet, slanke witte schacht met een tegelband, een balkon en een turkooise (op 5 gouden) koepeltje
function minaret(s, L, x, y, h, r = 0.055) {
  s.cyl(x, y, r * 1.35, 0, 0.1, K.mat.stone(C.base));
  s.cyl(x, y, r, 0.1, h, pl(L, 0, h, C.white));
  s.cyl(x, y, r * 1.04, h * 0.5, h * 0.55, tile(C.turq));
  s.cyl(x, y, r * 1.6, h - 0.05, h - 0.02, pl(L, h - 0.1, h, '#e6dcc6'));
  s.cyl(x, y, r * 0.8, h - 0.02, h + 0.1, pl(L, h, h + 0.1, C.white));
  s.ell(x, y, h + 0.1, r * 0.95, r * 0.95, r * 1.3, L >= 5 ? gold() : K.mat.glaze(C.dome, x, y), h + 0.1);
  s.cyl(x, y, 0.006, h + 0.1 + r * 1.2, h + 0.1 + r * 1.2 + 0.06, gold());
}
function pots(s, x, y, n = 2) {
  for (let k = 0; k < n; k++) { const px = x + (k % 2) * 0.06; const py = y + Math.floor(k / 2) * 0.06 - (k % 2) * 0.03; s.ell(px, py, 0.045, 0.035, 0.035, 0.05, K.mat.plain(k % 3 === 2 ? '#c98a4a' : C.pot)); }
}
function lantern(s, x, y) { K.lampPost(s, x, y, 0.3); }
function cypress(s, x, y, h = 0.5) { plant.cypress(s, x, y, h); }
function banners(s, L, spots) {
  if (L < 4) return;
  for (const [x, y, face] of spots) K.bannerCloth(s, x, y, 0.3, 0.26, C.turq, face);
}
// zonnescherm van gestreepte stof op vier palen (kraampje)
function awning(s, x, y, w, d, h, c1, c2) {
  for (const [dx, dy] of [[-w, -d], [w, -d], [-w, d], [w, d]]) s.box(x + dx - 0.01, y + dy - 0.01, 0, x + dx + 0.01, y + dy + 0.01, h, K.mat.wood(C.wood));
  s.box(x - w - 0.02, y - d - 0.02, h, x + w + 0.02, y + d + 0.02, h + 0.018, K.mat.cloth(c1, c2, true));
}

// ---------- huis ----------
function house(s, st, L, v = 0) {
  const tc = (c) => (v === 1 ? K.tint(c, -0.05) : v === 2 ? K.tint(c, 0.035) : c);
  const mx = v === 2 ? -1 : 1; // variant 2: windtoren en koepel gespiegeld
  if (L <= 1) {
    s.box(-0.3, -0.26, 0, 0.3, 0.26, 0.04, K.mat.stone(C.base));
    body(s, st, 1, -0.28, -0.24, 0.28, 0.24, 0.04, 0.34, { c: tc(WALL[1]) });
    const z = roofTop(s, 1, -0.28, -0.24, 0.28, 0.24, 0.34, { c: tc(WALL[1]) });
    pdome(s, 1, -0.04 * mx, -0.02, 0.15, z, { k: 0.72 });
    s.box(0.14 * mx - 0.04, -0.18, z, 0.14 * mx + 0.04, -0.1, z + 0.07, pl(1, z, z + 0.1, tc(WALL[1])));
    adoor(s, 'y', 0.24, -0.17, 0.04, 0.09, 0.17);
    awin(s, 'x', 0.28, -0.06, 0.18, 0.06, 0.08);
    pots(s, 0.34, 0.16, 2);
    return { smoke: [0.14 * mx, -0.14, z + 0.07] };
  }
  if (L === 2) {
    s.box(-0.4, -0.36, 0, 0.4, 0.36, 0.05, K.mat.stone(C.base));
    body(s, st, 2, -0.36, -0.34, 0.36, -0.02, 0.05, 0.56, { c: tc(WALL[2]) });
    const zb = roofTop(s, 2, -0.36, -0.34, 0.36, -0.02, 0.56, { c: tc(WALL[2]) });
    body(s, st, 2, -0.36, -0.02, 0.0, 0.34, 0.05, 0.36, { c: tc(WALL[2]) });
    const zf = roofTop(s, 2, -0.36, -0.02, 0.0, 0.34, 0.36, { c: tc(WALL[2]) });
    // ommuurd hofje vooraan rechts met een granaatappelboompje
    const cm = pl(2, 0, 0.2, tc(WALL[2]));
    s.box(0.0, 0.31, 0.05, 0.14, 0.34, 0.22, cm); s.box(0.24, 0.31, 0.05, 0.36, 0.34, 0.22, cm); s.box(0.33, -0.02, 0.05, 0.36, 0.31, 0.22, cm);
    s.cap([0.2, 0.14, 0.05], [0.2, 0.14, 0.16], 0.012, K.mat.wood('#5a3a1e'));
    s.ell(0.2, 0.14, 0.2, 0.08, 0.08, 0.07, M.foliage('#4f7a34', '#c8453c'));
    awin(s, 'y', -0.02, 0.08, 0.3, 0.06, 0.1); awin(s, 'y', -0.02, 0.22, 0.3, 0.06, 0.1);
    adoor(s, 'y', 0.34, -0.24, 0.05, 0.1, 0.18);
    awin(s, 'x', 0.36, -0.24, 0.3, 0.06, 0.1);
    const bx = mx > 0 ? -0.24 : 0.24;
    badgir(s, 2, bx, -0.2, 0.055, zb - 0.07, zb + 0.3);
    pdome(s, 2, -0.18, 0.16, 0.1, zf - 0.04, { turq: true, k: 0.9 });
    return { smoke: [-bx * 0.6, -0.18, zb] };
  }
  // 3-5: wit huis van twee verdiepingen met een iwan, een turkooise koepel en twee windtorens
  const H = L >= 5 ? 0.7 : 0.66;
  s.box(-0.42, -0.4, 0, 0.42, 0.4, 0.06, K.mat.stone(C.base));
  body(s, st, L, -0.36, -0.34, 0.36, 0.34, 0.06, H, { c: tc(WALL[L]) });
  const z = roofTop(s, L, -0.36, -0.34, 0.36, 0.34, H, { c: tc(WALL[L]), gold: true });
  iwan(s, L, 'y', 0.34, -0.13, 0.13, 0.06, H + 0.06);
  for (const a of [-0.3, 0.2]) awin(s, 'y', 0.34, a, 0.38, 0.07, 0.11);
  for (const a of [-0.24, 0.1]) { awin(s, 'x', 0.36, a, 0.38, 0.07, 0.11); awin(s, 'x', 0.36, a, 0.14, 0.07, 0.1); }
  pdome(s, L, 0, -0.04, L >= 5 ? 0.19 : 0.17, z - 0.04, { drum: 0.06 });
  for (const x of [-0.26, 0.26]) badgir(s, L, x * mx, -0.25, 0.05, z - 0.05, z + 0.28);
  if (L >= 4) { // aanbouw rechts: een lage kamer met een wit koepeltje, een cipres en een vaandel vooraan
    body(s, st, 3, 0.36, -0.28, 0.49, 0.14, 0.0, 0.36, { noBand: true });
    roofTop(s, 3, 0.36, -0.28, 0.49, 0.14, 0.36, { noRim: true });
    pdome(s, 2, 0.425, -0.07, 0.06, 0.38, { k: 0.9 });
    awin(s, 'x', 0.49, -0.12, 0.12, 0.06, 0.1);
    cypress(s, 0.42, 0.3, 0.5);
    K.wallBanner(s, 'y', 0.34, -0.25, 0.08, 0.36, 0.56, C.turq, '#d4a017');
  }
  if (L >= 5) for (const a of [-0.2, 0.2]) lantern(s, a, 0.47);
  else pots(s, -0.36, 0.42, 2);
  return { smoke: [0.18, 0.18, z] };
}

// ---------- kazerne: een vesting met ronde hoektorens en kantelen ----------
function barracks(s, st, L) {
  const x0 = -0.92; const y0 = -0.92; const x1 = L >= 2 ? 0.32 : 0.15; const y1 = L >= 2 ? 0.18 : 0.05;
  const H = [0, 0.5, 0.62, 0.72, 0.76, 0.8][L];
  K.ground(s, -0.98, y1, 0.98, 0.98, '#c9ad7a'); K.ground(s, x1, -0.96, 0.98, y1 + 0.01, '#c9ad7a');
  s.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, 0.05, K.mat.stone(C.base));
  body(s, st, L, x0, y0, x1, y1, 0.05, H, { noBand: L < 3 });
  const wm = pl(L, H, H + 0.1);
  let z = H;
  if (L >= 2) { s.box(x0, y0, H, x1, y1, H + 0.02, wm); merlons(s, x0, y0, x1, y1, H + 0.02, wm, 0.13); z = H + 0.08; } else z = roofTop(s, 1, x0, y0, x1, y1, H);
  if (L >= 3) iwan(s, L, 'y', y1, -0.5, -0.1, 0.05, H + 0.14);
  else adoor(s, 'y', y1, -0.4, 0.05, 0.16, 0.26);
  for (const a of L >= 3 ? [-0.82, 0.05] : [-0.8, -0.1]) awin(s, 'y', y1, a, 0.34, 0.07, 0.12);
  for (const a of [-0.6, -0.2]) awin(s, 'x', x1, a, 0.34, 0.07, 0.12);
  let flag;
  const corners = L >= 3 ? [[x0, y1], [x1, y1], [x1, y0], [x0, y0]] : L >= 2 ? [[x0, y1], [x1, y1]] : [];
  corners.forEach(([x, y], i) => {
    const th = H + 0.2;
    s.cyl(x, y, 0.11, 0, th, pl(L, 0, th));
    const t = pdome(s, L, x, y, 0.11, th, { turq: L >= 5, k: 0.85 });
    if (i === 1) flag = K.flagPole(s, x, y, t - 0.02, 0.4);
  });
  if (!flag) flag = K.flagPole(s, x1 - 0.08, y0 + 0.08, z - 0.02, 0.45);
  if (L >= 4) { // vleugel rechts achteraan met een windtoren
    body(s, st, 3, x1, -0.86, 0.78, -0.42, 0.0, 0.46, { noBand: true });
    roofTop(s, 3, x1, -0.86, 0.78, -0.42, 0.46);
    adoor(s, 'x', 0.78, -0.7, 0.0, 0.12, 0.22);
    awin(s, 'y', -0.42, 0.5, 0.2, 0.06, 0.1);
    badgir(s, L, 0.64, -0.72, 0.05, 0.45, 0.72);
  }
  // oefenplein
  const dummies = [[-0.2, 0.62], [0.2, 0.62], [-0.6, 0.62]].slice(0, L >= 3 ? 3 : L >= 2 ? 2 : 1);
  for (const [x, y] of dummies) K.trainingDummy(s, x, y);
  K.weaponRack(s, 0.7, -0.15);
  if (L >= 2) K.fig(s, 0.0, 0.42, { body: '#2e6a6a', helmet: '#8e959f', weapon: 'spear', armor: L >= 3, plate: L >= 5, team: C.turq }, 'atk', 2);
  if (L >= 3) { K.fig(s, -0.4, 0.42, { body: '#7a2b2b', helmet: '#8e959f', weapon: 'sword', armor: true, plate: L >= 5, team: C.turq }, 'atk', 5); K.target(s, 0.82, 0.55); }
  if (L >= 2) pots(s, 0.55, 0.85, 3);
  banners(s, L, [[0.92, -0.3, 'x'], [-0.85, 0.92, 'y']]);
  if (L >= 5) for (const a of [-0.62, 0.0]) lantern(s, a, y1 + 0.12);
  return { flag };
}

// ---------- schietbaan: een lange hal met een arcade en een rij koepeltjes, schietlanen ervoor ----------
function range(s, st, L) {
  const x0 = -0.92; const y0 = -0.92; const y1 = -0.45; const x1 = [0, -0.2, 0.35, 0.6, 0.6, 0.6][L];
  const H = 0.36 + L * 0.03;
  K.ground(s, -0.98, y1, 0.98, 0.98, L >= 3 ? '#e2d2ac' : '#c9ad7a');
  s.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, 0.05, K.mat.stone(C.base));
  body(s, st, L, x0, y0, x1, y1, 0.05, H);
  const z = roofTop(s, L, x0, y0, x1, y1, H, { gold: true });
  // arcade: spitsboogopeningen in de voorgevel
  const n = Math.max(2, Math.round((x1 - x0) / 0.22));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * (i + 0.5)) / n - 0.05;
    fb(s, 'y', y1, -0.004, 0.012, a, a + 0.1, 0.05, H - 0.14, dark()); arch(s, 'y', y1, -0.004, 0.012, a + 0.05, 0.05, H - 0.14, dark());
  }
  if (L >= 2) { const nd = L >= 3 ? 4 : 2; for (let i = 0; i < nd; i++) pdome(s, L, x0 + ((x1 - x0) * (i + 0.5)) / nd, (y0 + y1) / 2, 0.11, z - 0.05, { k: 0.75, turq: L >= 5 }); }
  awin(s, 'x', x1, -0.75, 0.2, 0.07, 0.1);
  // lanen met schijven, schutters erachter
  const lanes = [0.7, 0.35, 0.0].slice(0, L >= 3 ? 3 : L >= 2 ? 2 : 1);
  lanes.forEach((y, i) => {
    s.box(-0.7, y - 0.1, 0.01, 0.7, y - 0.09, 0.025, K.mat.plain('#c9b48a'));
    K.target(s, 0.82, y, L >= 5 && i === 0);
    if (i < (L >= 4 ? 2 : 1)) K.fig(s, -0.6, y, { body: ['#2e6a6a', '#7a2b2b'][i], hat: '#e8d9b0', weapon: 'bow' }, 'atk', [6, 3][i]);
  });
  let flag = null;
  if (L >= 4) { // uitkijktoren rechts achteraan (op 5 hoger, met goud)
    const tx = 0.8; const ty = -0.72; const th = L >= 5 ? 1.15 : 1.0;
    s.box(tx - 0.1, ty - 0.1, 0, tx + 0.1, ty + 0.1, th, pl(L, 0, th));
    s.box(tx - 0.105, ty - 0.105, th - 0.22, tx + 0.105, ty + 0.105, th - 0.2, K.mat.plain(C.blue));
    awin(s, 'x', tx + 0.1, ty - 0.035, th - 0.17, 0.07, 0.12); awin(s, 'y', ty + 0.1, tx - 0.035, th - 0.17, 0.07, 0.12);
    adoor(s, 'y', ty + 0.1, tx - 0.05, 0, 0.1, 0.18);
    s.box(tx - 0.12, ty - 0.12, th, tx + 0.12, ty + 0.12, th + 0.025, pl(L, th, th + 0.1, C.white));
    const t = pdome(s, L, tx, ty, 0.1, th + 0.025, { turq: true, k: 0.9 });
    flag = K.flagPole(s, tx, ty, t - 0.02, 0.3);
    banners(s, L, [[-0.95, 0.92, 'y'], [0.92, -0.3, 'x']]);
  }
  if (L >= 3) { s.box(-0.95, -0.38, 0, -0.78, -0.26, 0.12, K.mat.hay()); pots(s, 0.5, 0.9, 2); }
  return flag ? { flag } : {};
}

// ---------- stal: een hal met een tongewelf, staldeuren en een wei ----------
function stable(s, st, L) {
  const x0 = -0.9; const y0 = -0.9; const y1 = -0.4; const x1 = [0, 0.0, 0.45, 0.55, 0.55, 0.55][L];
  const H = 0.34 + L * 0.02; const yc = (y0 + y1) / 2; const r = (y1 - y0) / 2;
  K.ground(s, -0.98, y1, 0.98, 0.98, '#b39a68');
  s.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, 0.05, K.mat.stone(C.base));
  body(s, st, L, x0, y0, x1, y1, 0.05, H);
  if (L <= 1) s.box(x0 - 0.04, y0 - 0.04, H, x1 + 0.04, y1 + 0.06, H + 0.04, K.mat.thatch()); // rieten mat als dak
  else {
    s.hcyl('x', yc, H, r + 0.01, x0 - 0.01, x1 + 0.01, pl(L, H, H + r, L >= 3 ? C.white : WALL[L]));
  }
  const nd = L >= 3 ? 4 : L >= 2 ? 3 : 2;
  for (let i = 0; i < nd; i++) { const a = x0 + ((x1 - x0) * (i + 0.5)) / nd - 0.065; adoor(s, 'y', y1, a, 0.05, 0.13, 0.17, '#4a3220'); }
  awin(s, 'x', x1, yc - 0.035, 0.2, 0.07, 0.1);
  // wei
  K.fenceLine(s, -0.92, 0.92, 0.92, 0.92, 0.18); K.fenceLine(s, 0.92, y1 + 0.05, 0.92, 0.92, 0.18);
  if (L >= 2) K.fenceLine(s, -0.92, y1 + 0.05, -0.92, 0.92, 0.18);
  const coats = ['#7b4f2c', '#3d3530', '#c9b48a'];
  const horses = [[-0.3, 0.45, 'idle', 0], [0.35, 0.6, 'walk', 3], [0.5, 0.0, 'idle', 0]].slice(0, Math.min(3, L));
  horses.forEach(([x, y, m, f], i) => K.horse(K.figXf(s, x, y), { horse: coats[i], noRider: true }, m, f));
  s.box(0.66, -0.3, 0, 0.82, -0.16, 0.1, K.mat.hay()); s.box(0.68, -0.28, 0.1, 0.8, -0.18, 0.17, K.mat.hay());
  if (L >= 2) K.trough(s, -0.5, 0.8, 'x', L >= 3);
  if (L >= 3) badgir(s, L, x0 + 0.1, yc, 0.05, H, H + r + 0.25);
  if (L >= 4) { // tweede vleugel rechts, met het gewelf langs y
    const wx0 = 0.58; const wx1 = 0.92; const wy0 = -0.92; const wy1 = -0.4; const xc = (wx0 + wx1) / 2; const rr = (wx1 - wx0) / 2;
    body(s, st, 3, wx0, wy0, wx1, wy1, 0.0, 0.3, { noBand: true });
    s.hcyl('y', xc, 0.3, rr + 0.01, wy0 - 0.01, wy1 + 0.01, pl(3, 0.3, 0.3 + rr, C.white));
    adoor(s, 'y', wy1, xc - 0.06, 0.0, 0.12, 0.16, '#4a3220');
    banners(s, L, [[0.95, -0.2, 'x'], [-0.95, 0.95, 'y']]);
  }
  if (L >= 5) {
    pdome(s, L, (x0 + x1) / 2, yc, 0.1, H + r - 0.03, { turq: true });
    K.horse(K.figXf(s, -0.05, 0.2), { horse: '#efe6d6', team: C.turq, body: '#9aa1ab', helmet: '#c9ced6', armor: true, plate: true, weapon: 'lance', civ: 'persia' }, 'idle', 0);
  }
  return {};
}

// ---------- smidse: een blok met een wit koepeltje en een bakstenen schoorsteen ----------
function smithy(s, st, L) {
  const chim = (x, y, h) => { // bakstenen schoorsteen
    s.box(x - 0.055, y - 0.055, 0, x + 0.055, y + 0.055, h, K.mat.brick('#a8825a'));
    s.box(x - 0.065, y - 0.065, h - 0.03, x + 0.065, y + 0.065, h, K.mat.brick('#8f6e4c'));
  };
  if (L <= 1) { // open smidse onder een rieten mat
    const x0 = -0.36; const y0 = -0.34; const x1 = 0.12; const y1 = 0.1; const h = 0.38;
    for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) s.box(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, h, K.mat.wood(C.wood));
    s.box(x0, y0 - 0.02, 0, x1, y0 + 0.015, h, K.mat.brick('#b89466'));
    s.box(x0 - 0.04, y0 - 0.04, h, x1 + 0.04, y1 + 0.04, h + 0.035, K.mat.thatch());
    s.box(-0.3, -0.3, 0, -0.12, -0.16, 0.18, K.mat.brick('#9c7a56'));
    chim(-0.21, -0.25, h + 0.25);
    s.box(-0.28, -0.165, 0.05, -0.14, -0.155, 0.14, K.mat.plain('#ff8a2a', true));
    s.box(0.2, 0.24, 0, 0.3, 0.3, 0.11, K.mat.stone('#6f6a62')); s.box(0.18, 0.23, 0.11, 0.32, 0.31, 0.15, K.mat.metal('#3a3c40'));
    pots(s, -0.36, 0.3, 1);
    return { smoke: [-0.21, -0.25, h + 0.25], glow: [-0.21, -0.16, 0.1] };
  }
  const x0 = -0.36; const y0 = -0.36; const x1 = L >= 3 ? 0.3 : 0.2; const y1 = L >= 3 ? 0.22 : 0.14; const H = 0.4 + L * 0.04;
  s.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, 0.05, K.mat.stone(C.base));
  body(s, st, L, x0, y0, x1, y1, 0.05, H);
  const z = roofTop(s, L, x0, y0, x1, y1, H, { gold: true });
  pdome(s, L, (x0 + x1) / 2 - 0.04, (y0 + y1) / 2, L >= 3 ? 0.17 : 0.14, z - 0.05, { k: 0.8 });
  const ch = H + 0.25 + L * 0.05;
  chim(x1 - 0.06, y0 + 0.07, ch);
  iwan(s, L, 'y', y1, -0.26, -0.04, 0.05, Math.min(H - 0.04, 0.4), { d: 0.03 });
  awin(s, 'x', x1, -0.18, 0.2, 0.07, 0.11);
  // aambeeld en vuur naast de deur
  s.box(0.06, y1 + 0.08, 0, 0.16, y1 + 0.14, 0.12, K.mat.stone('#6f6a62'));
  s.box(0.04, y1 + 0.07, 0.12, 0.18, y1 + 0.15, 0.16, K.mat.metal('#3a3c40'));
  s.box(x1 + 0.03, -0.06, 0, x1 + 0.13, 0.06, 0.1, K.mat.brick('#9c7a56'));
  s.box(x1 + 0.03, -0.05, 0.1, x1 + 0.13, 0.05, 0.12, K.mat.plain('#d9682a', true));
  const A = { smoke: [x1 - 0.06, y0 + 0.07, ch], glow: [x1 + 0.08, 0, 0.13] };
  if (L >= 3) { // bluskuip en wapenrek
    s.cyl(-0.4, y1 + 0.1, 0.055, 0, 0.11, K.mat.wood('#7d5128')); s.cyl(-0.4, y1 + 0.1, 0.045, 0.1, 0.105, K.mat.plain('#4f86b8', true));
    K.weaponRack(s, x1 + 0.12, -0.3, 0.18);
  }
  if (L >= 4) { // zonnescherm voor de deur, een tweede schoorsteen en een vaandel
    awning(s, -0.15, y1 + 0.17, 0.2, 0.1, 0.32, '#c9b48a', '#8a6a44');
    chim(x0 + 0.06, y0 + 0.06, ch - 0.1);
    K.wallBanner(s, 'x', x1, 0.05, 0.08, 0.2, 0.38, C.turq, '#d4a017');
  }
  if (L >= 5) { // gouden uithangbord en een harnas op een paal
    s.hcyl('y', 0.02, 0.46, 0.05, y1 + 0.01, y1 + 0.025, gold());
    s.cyl(0.4, 0.4, 0.01, 0, 0.3, K.mat.wood('#5a3a1e'));
    s.ell(0.4, 0.4, 0.25, 0.05, 0.06, 0.07, K.mat.metal('#dfe4ea')); s.ell(0.4, 0.4, 0.34, 0.03, 0.03, 0.035, gold());
  }
  return A;
}

// ---------- markt: een bazaar onder een rij koepeltjes, kraampjes met strepen ervoor ----------
function market(s, st, L) {
  const x0 = -0.92; const y0 = -0.92; const y1 = -0.5; const x1 = [0, -0.2, 0.3, 0.9, 0.9, 0.9][L];
  const H = 0.4 + L * 0.02;
  K.paving(s, -0.98, y1, 0.98, 0.98, L >= 3 ? '#ddd2b8' : '#d6c49c');
  s.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, 0.05, K.mat.stone(C.base));
  body(s, st, L, x0, y0, x1, y1, 0.05, H);
  const z = roofTop(s, L, x0, y0, x1, y1, H, { noRim: true });
  const n = Math.max(2, Math.round((x1 - x0) / 0.3));
  for (let i = 0; i < n; i++) {
    const cx = x0 + ((x1 - x0) * (i + 0.5)) / n;
    const big = L >= 5 && i === Math.floor(n / 2);
    pdome(s, L, cx, (y0 + y1) / 2, big ? 0.2 : 0.15, z - 0.02, { turq: big || (L >= 4 && i % 2 === 1), k: 0.85, drum: big ? 0.05 : 0 });
    fb(s, 'y', y1, -0.004, 0.012, cx - 0.06, cx + 0.06, 0.05, H - 0.14, dark()); arch(s, 'y', y1, -0.004, 0.012, cx, 0.06, H - 0.14, dark());
  }
  awin(s, 'x', x1, -0.75, 0.22, 0.07, 0.11);
  const cols = [['#c0392b', '#efe6cf'], ['#2c5fae', '#efe6cf'], ['#7a3a8a', '#f2c230'], ['#d9a441', '#efe6cf']];
  const stalls = [[-0.6, -0.22], [-0.15, -0.22], [0.3, -0.22], [-0.6, 0.3]].slice(0, Math.min(4, L + (L >= 3 ? 1 : 0)));
  stalls.forEach(([x, y], k) => {
    awning(s, x, y, 0.15, 0.11, 0.3, cols[k][0], cols[k][1]);
    s.box(x - 0.14, y - 0.1, 0.1, x + 0.14, y + 0.1, 0.13, K.mat.wood('#8a5f33'));
    for (const [dx, c] of [[-0.07, '#d9483b'], [0.0, '#e9b93a'], [0.07, '#6ba33a']]) s.ell(x + dx, y, 0.15, 0.03, 0.03, 0.025, K.mat.plain(c));
  });
  pots(s, -0.85, 0.05, 3); K.sacks(s, 0.6, -0.3);
  if (L >= 2) K.fig(s, -0.35, 0.1, { body: '#8a5a8a', hat: '#e8d9b0' });
  if (L >= 3) { K.fig(s, 0.15, 0.15, { body: '#2e6a6a', skin: 2 }); K.cart(s, 0.45, 0.75, 'sacks'); }
  if (L >= 4) { // tweede arcade rechts vooraan met twee koepeltjes, vaandels
    body(s, st, 3, 0.62, -0.1, 0.92, 0.5, 0.0, 0.36, { noBand: true });
    const z2 = roofTop(s, 3, 0.62, -0.1, 0.92, 0.5, 0.36, { noRim: true });
    for (const y of [0.05, 0.35]) { pdome(s, L, 0.77, y, 0.12, z2 - 0.02, { k: 0.85, turq: L >= 5 }); fb(s, 'x', 0.62, -0.012, 0.004, y - 0.05, y + 0.05, 0.0, 0.2, dark()); }
    awin(s, 'x', 0.92, 0.15, 0.14, 0.07, 0.1);
    banners(s, L, [[-0.95, 0.92, 'y'], [0.3, 0.95, 'y']]);
  }
  if (L >= 5) { K.fountain(s, -0.15, 0.62, 0.14, true); lantern(s, 0.2, 0.92); }
  return {};
}

// ---------- opslag: een waterreservoir (ab anbar) onder een grote koepel met windtorens ----------
function storage(s, st, L) {
  const cx = -0.05; const cy = -0.05;
  const R = [0, 0.24, 0.28, 0.3, 0.3, 0.32][L];
  s.box(-0.42, -0.42, 0, 0.38, 0.38, 0.04, K.mat.stone(C.base));
  const dz = L >= 2 ? 0.14 : 0.08;
  s.cyl(cx, cy, R + 0.02, 0.04, dz, L >= 2 ? K.mat.stone(C.base) : pl(1, 0, 0.1));
  if (L >= 3) s.cyl(cx, cy, R + 0.005, dz, dz + 0.025, tile(C.turq));
  s.ell(cx, cy, dz, R, R, R * 1.05, M.white(L <= 1 ? '#e2d2ae' : '#f3efe6', dz, dz + R), dz);
  const top = dz + R * 1.05;
  if (L >= 5) { s.cyl(cx, cy, 0.008, top - 0.01, top + 0.06, gold()); s.ell(cx, cy, top + 0.07, 0.016, 0.016, 0.02, gold()); }
  // poort naar de trap omlaag
  if (L >= 2) iwan(s, L, 'y', cy + R - 0.02, cx - 0.1, cx + 0.1, 0.04, 0.32 + L * 0.02, { d: 0.06 });
  else adoor(s, 'y', cy + R + 0.01, cx - 0.05, 0.04, 0.1, 0.13);
  const towers = [[-0.34, -0.34], [0.3, -0.32], [-0.36, 0.26], [-0.4, -0.04]].slice(0, L >= 5 ? 4 : L >= 3 ? 3 : L >= 2 ? 2 : 0);
  towers.forEach(([x, y], i) => badgir(s, L, x, y, 0.05, 0, 0.62 + L * 0.04 - i * 0.03));
  K.sacks(s, 0.28, 0.06);
  if (L <= 3) { K.crate(s, 0.34, -0.1, 0.05); pots(s, 0.18, 0.36, L >= 2 ? 3 : 2); }
  if (L >= 4) { // aanbouw rechts: een open loods met kratten onder een rieten mat
    for (const [x, y] of [[0.22, 0.0], [0.46, 0.0], [0.22, 0.24], [0.46, 0.24]]) s.box(x - 0.015, y - 0.015, 0, x + 0.015, y + 0.015, 0.28, K.mat.wood(C.wood));
    s.box(0.19, -0.03, 0.28, 0.49, 0.27, 0.31, K.mat.thatch());
    K.crate(s, 0.34, 0.1, 0.06); K.barrel(s, 0.4, 0.36);
    K.wallBanner(s, 'x', 0.49, 0.02, 0.08, 0.06, 0.24, C.turq, '#d4a017');
  }
  if (L >= 5) lantern(s, cx + 0.2, cy + R + 0.12);
  return {};
}

// ---------- houthakker: een pergola van latten, stapels stammen; later een werkplaats achteraan ----------
function lumber(s, st, L) {
  const x0 = -0.4; const y0 = -0.4; const x1 = L >= 2 ? 0.14 : 0.04; const y1 = L >= 2 ? 0.14 : 0.04;
  const h = [0, 0.32, 0.38, 0.42, 0.46, 0.5][L];
  const W = K.mat.wood(C.wood);
  for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) s.box(x - 0.022, y - 0.022, 0, x + 0.022, y + 0.022, h, W);
  s.box(x0 - 0.03, y1 - 0.015, h - 0.03, x1 + 0.03, y1 + 0.015, h, W); s.box(x0 - 0.03, y0 - 0.015, h - 0.03, x1 + 0.03, y0 + 0.015, h, W);
  const ns = L >= 2 ? 6 : 4;
  for (let i = 0; i < ns; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / ns; s.box(x - 0.015, y0 - 0.05, h, x + 0.015, y1 + 0.05, h + 0.025, K.mat.wood('#9a7448')); }
  if (L >= 3) { // gesloten werkplaats achteraan
    body(s, st, L, x0, y0, x1, y0 + 0.2, 0.0, h - 0.03, { noBand: L < 4 });
    adoor(s, 'y', y0 + 0.2, -0.26, 0.0, 0.1, 0.18);
  } else s.box(x0, y0 - 0.02, 0, x1, y0 + 0.012, h * (L >= 2 ? 0.8 : 0.5), K.mat.brick('#b89466'));
  K.logPile(s, -0.14, L >= 3 ? 0.0 : -0.12, L >= 2 ? 3 : 2);
  K.logPile(s, 0.3, 0.02, L >= 2 ? 4 : 2);
  s.cyl(0.26, 0.32, 0.06, 0, 0.09, K.mat.logs('#8a6238'));
  s.box(0.255, 0.295, 0.09, 0.265, 0.305, 0.2, W);
  if (L >= 2) K.planks(s, -0.2, 0.34, L >= 3 ? 4 : 2);
  if (L >= 4) { K.hoist(s, 0.4, -0.2, 0.6, 'crate', -1); K.cart(s, 0.1, 0.42, 'crates'); }
  if (L >= 5) { // uitkijktorentje met een koepel en een vaandel
    const tx = -0.36; const ty = -0.36;
    s.box(tx - 0.08, ty - 0.08, 0, tx + 0.08, ty + 0.08, h + 0.36, pl(L, 0, h + 0.36));
    awin(s, 'x', tx + 0.08, ty - 0.03, h + 0.14, 0.06, 0.1); awin(s, 'y', ty + 0.08, tx - 0.03, h + 0.14, 0.06, 0.1);
    const t = pdome(s, L, tx, ty, 0.08, h + 0.36, { turq: true });
    K.bannerCloth(s, x1 + 0.06, y1 + 0.08, 0.26, 0.24, C.turq);
    return { flag: K.flagPole(s, tx, ty, t - 0.02, 0.25) };
  }
  return {};
}

// ---------- wachttoren: slanke ronde toren van leem, later wit met tegelbanden, kantelen en een koepeltje ----------
function tower(s, st, L) {
  if (L <= 1) { // uitkijkpost op palen met een rieten schaduwdak
    const H = 0.9; const p = 0.13; const W = K.mat.wood(C.wood);
    for (const [x, y] of [[-p, -p], [p, -p], [-p, p], [p, p]]) s.box(x - 0.018, y - 0.018, 0, x + 0.018, y + 0.018, H + 0.2, W);
    s.box(-p - 0.04, -p - 0.04, H, p + 0.04, p + 0.04, H + 0.03, K.mat.wood('#8a6238'));
    s.box(-p - 0.03, p + 0.02, H + 0.03, p + 0.03, p + 0.03, H + 0.12, K.mat.wood('#8a6238'));
    s.box(-p - 0.06, -p - 0.06, H + 0.2, p + 0.06, p + 0.06, H + 0.23, K.mat.thatch());
    for (const d of [-0.04, 0.04]) s.cap([0.22, d, 0], [p, d, H], 0.01, W);
    for (const z of [0.2, 0.4, 0.6, 0.8]) { const t = z / H; s.box(0.22 - (0.22 - p) * t - 0.008, -0.045, z, 0.22 - (0.22 - p) * t + 0.008, 0.045, z + 0.012, W); }
    return { flag: K.flagPole(s, 0, 0, H + 0.23, 0.3) };
  }
  const r = L >= 3 ? 0.17 : 0.18; const H = [0, 0, 1.15, 1.5, 1.7, 1.85][L];
  s.cyl(0, 0, r + 0.05, 0, 0.08, K.mat.stone(C.base));
  s.cyl(0, 0, r, 0.08, H, L >= 3 ? pl(L, 0, H, '#e2d2ac') : K.mat.brick('#c4a374'));
  for (const f of L >= 3 ? [0.33, 0.66] : [0.5]) s.cyl(0, 0, r + 0.008, H * f, H * f + 0.03, L >= 3 ? K.mat.stone('#cdbd9a') : K.mat.brick('#a8825a'));
  for (const zf of [0.45, 0.75]) { const z = H * zf; awin(s, 'y', r - 0.01, -0.03, z, 0.06, 0.1); awin(s, 'x', r - 0.01, -0.03, z, 0.06, 0.1); }
  // uitkragende omloop met kantelen
  const R = r + 0.05;
  s.cyl(0, 0, R, H, H + 0.1, pl(L, H, H + 0.2, L >= 3 ? C.white : '#d8c49a'));
  if (L >= 3) s.cyl(0, 0, R + 0.004, H + 0.03, H + 0.07, tile(L >= 4 ? C.blue : C.turq));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2; const x = Math.cos(a) * (R - 0.02); const y = Math.sin(a) * (R - 0.02); s.box(x - 0.022, y - 0.022, H + 0.1, x + 0.022, y + 0.022, H + 0.16, pl(L, H, H + 0.2, L >= 3 ? C.white : '#d8c49a')); }
  let top = H + 0.1;
  if (L >= 3) {
    s.cyl(0, 0, r * 0.62, H + 0.1, H + 0.24, pl(L, H, H + 0.3, C.white));
    top = pdome(s, L, 0, 0, r * 0.66, H + 0.24, { k: 1.0 });
  }
  banners(s, L, [[0.26, 0.1, 'x'], [0.1, 0.26, 'y']]);
  if (L >= 5) for (const [x, y] of [[0.3, -0.2], [-0.2, 0.3]]) lantern(s, x, y);
  return { flag: K.flagPole(s, 0, 0, top - 0.02, 0.3) };
}

// ---------- belegwerkplaats: een hal met een tongewelf en een grote poort, een ram en een blijde op het erf ----------
function workshop(s, st, L) {
  const x0 = -0.92; const y0 = -0.92; const x1 = L >= 2 ? 0.2 : -0.1; const y1 = L >= 2 ? -0.05 : -0.2;
  const H = 0.4 + L * 0.03; const xc = (x0 + x1) / 2; const r = Math.min((x1 - x0) / 2, 0.42);
  K.ground(s, -0.98, y1, 0.98, 0.98, '#b9a06e'); K.ground(s, x1, -0.96, 0.98, y1 + 0.01, '#b9a06e');
  s.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, 0.05, K.mat.stone(C.base));
  body(s, st, L, x0, y0, x1, y1, 0.05, H);
  if (L <= 1) s.box(x0 - 0.04, y0 - 0.04, H, x1 + 0.04, y1 + 0.06, H + 0.04, K.mat.thatch());
  else s.hcyl('y', xc, H, r + 0.01, y0 - 0.01, y1 + 0.01, pl(L, H, H + r, L >= 3 ? C.white : WALL[L]));
  // grote poort in de voorgevel
  if (L >= 3) iwan(s, L, 'y', y1, xc - 0.26, xc + 0.26, 0.05, H + 0.1, { door: false });
  else adoor(s, 'y', y1, xc - 0.14, 0.05, 0.28, H - 0.2, '#4a3220');
  awin(s, 'x', x1, -0.6, 0.22, 0.07, 0.11);
  // ram (op 2+ onder een rieten schaduwdak)
  const rx = 0.45; const ry = 0.45; const W = K.mat.wood('#5a3a1e');
  s.box(rx - 0.18, ry - 0.1, 0.06, rx + 0.18, ry + 0.1, 0.11, K.mat.wood('#7a5129'));
  for (const x of [rx - 0.13, rx + 0.13]) for (const y of [ry - 0.11, ry + 0.11]) s.hcyl('y', x, 0.06, 0.06, y - 0.012, y + 0.012, W);
  s.hcyl('x', ry, 0.2, 0.045, rx - 0.25, rx + 0.22, K.mat.logs('#8a6238'));
  s.ell(rx + 0.23, ry, 0.2, 0.035, 0.05, 0.05, K.mat.metal('#6e747c'));
  if (L >= 2) {
    for (const [x, y] of [[rx - 0.16, ry - 0.09], [rx + 0.16, ry - 0.09], [rx - 0.16, ry + 0.09], [rx + 0.16, ry + 0.09]]) s.box(x - 0.012, y - 0.012, 0.11, x + 0.012, y + 0.012, 0.34, W);
    s.box(rx - 0.2, ry - 0.13, 0.34, rx + 0.2, ry + 0.13, 0.37, K.mat.thatch());
  }
  K.logPile(s, 0.55, -0.5, L >= 2 ? 3 : 2);
  let flag = null;
  if (L >= 3) { // blijde en steenblokken
    const bx = -0.45; const by = 0.5;
    for (const d of [-0.07, 0.07]) { s.cap([bx - 0.14, by + d, 0], [bx, by + d, 0.45], 0.014, W); s.cap([bx + 0.14, by + d, 0], [bx, by + d, 0.45], 0.014, W); }
    s.hcyl('y', bx, 0.45, 0.022, by - 0.09, by + 0.09, K.mat.wood('#4a3220'));
    s.cap([bx - 0.24, by, 0.66], [bx + 0.12, by, 0.34], 0.013, K.mat.wood(C.wood));
    s.box(bx + 0.07, by - 0.06, 0.2, bx + 0.18, by + 0.06, 0.33, K.mat.stone('#8f887c'));
    K.blocks(s, -0.1, 0.8, 3, '#d8cbb0');
    flag = K.flagPole(s, x0 + 0.08, y0 + 0.08, H + 0.02, 0.45);
  }
  if (L >= 4) { // aanbouw rechts achteraan met een windtoren
    body(s, st, 3, 0.45, -0.9, 0.9, -0.5, 0.0, 0.4, { noBand: true });
    roofTop(s, 3, 0.45, -0.9, 0.9, -0.5, 0.4);
    adoor(s, 'y', -0.5, 0.62, 0.0, 0.12, 0.2);
    badgir(s, L, 0.8, -0.8, 0.05, 0.4, 0.72);
    banners(s, L, [[0.95, -0.2, 'x'], [-0.95, 0.95, 'y']]);
  }
  if (L >= 5) { pdome(s, L, xc, (y0 + y1) / 2, 0.1, H + r - 0.02, { turq: true }); for (const a of [xc - 0.36, xc + 0.36]) lantern(s, a, y1 + 0.12); }
  return flag ? { flag } : {};
}

// ---------- monument: de zuilenhal (apadana) van Persepolis op een terras met een dubbele trap ----------
// Ontworpen op -2..2 (wordt geschaald). 1 terras, trap en de eerste zuilen (nog in de steigers); 2 een veld van 4x4
// zuilen; 3 5x5 zuilen met stierenkapitelen en cipressen; 4 houten dakbalken achteraan en de Poort van Alle Naties
// vooraan met vaandels; 5 gouden kapitelen en fries, vuurschalen.
function monument(s, st, L) {
  const T = 1.7; const tz = 0.22;
  const ash = { k: 'stone', c: K.rgb('#d3cbbb'), row: 0.07, bw: 0.14 };
  s.box(-T - 0.1, -T - 0.1, 0, T + 0.1, T + 0.1, 0.03, K.mat.stone('#cfc6b4'));
  s.box(-T, -T, 0, T, T, tz, ash);
  s.box(-T - 0.005, -T - 0.005, tz - 0.07, T + 0.005, T + 0.005, tz - 0.035, L >= 5 ? gold() : K.mat.plain(C.blue)); // fries
  s.box(-T, -T, tz, T, T, tz + 0.02, K.mat.stone('#ddd6c8'));
  // dubbele trap op de voorkant (y = T): twee vluchten die naar het midden oplopen
  for (const sg of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const a0 = sg * (0.25 + k * 0.14); const a1 = sg * (0.25 + (k + 1) * 0.14);
      s.box(Math.min(a0, a1), T, 0, Math.max(a0, a1), T + 0.28, (tz * (4 - k)) / 4, K.mat.stone('#d8d0c0'));
    }
    s.box(sg > 0 ? 0.81 : -0.85, T, 0, sg > 0 ? 0.85 : -0.81, T + 0.3, 0.08, K.mat.stone('#cfc6b4'));
  }
  s.box(-0.25, T, 0, 0.25, T + 0.3, tz, ash);
  const n = L >= 3 ? 5 : L >= 2 ? 4 : 3;
  const span = L >= 3 ? 1.3 : L >= 2 ? 1.15 : 0.9;
  const ch = 1.2; const cr = 0.045;
  const capM = L >= 5 ? gold() : K.mat.stone('#c9bfa8');
  const shaft = K.mat.stone('#cdc5b5');
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -span + (2 * span * i) / (n - 1); const y = -span + (2 * span * j) / (n - 1) - 0.1;
    const h = L === 1 && (i + j) % 3 === 2 ? ch * 0.45 : ch; // op 1 nog onaf
    s.cyl(x, y, cr * 1.6, tz + 0.02, tz + 0.08, K.mat.stone('#bfb5a2'));
    s.cyl(x, y, cr, tz + 0.08, tz + h, shaft);
    if (h === ch && L >= 2) {
      if (L >= 3) { // stierenkapiteel: twee koppen rug aan rug
        s.box(x - 0.11, y - 0.035, tz + h, x + 0.11, y + 0.035, tz + h + 0.06, capM);
        for (const d of [-0.09, 0.09]) s.ell(x + d, y, tz + h + 0.07, 0.035, 0.03, 0.04, capM);
      } else s.box(x - 0.07, y - 0.07, tz + h, x + 0.07, y + 0.07, tz + h + 0.05, capM);
    }
  }
  if (L === 1) { // steigers en blokken
    for (const [x, y] of [[0.9, 0.0], [0.9, -0.6]]) s.box(x - 0.015, y - 0.015, tz, x + 0.015, y + 0.015, tz + 1.0, K.mat.wood(C.wood));
    s.box(0.87, -0.62, tz + 0.95, 0.93, 0.02, tz + 0.99, K.mat.wood(C.wood));
    K.blocks(s, -1.3, 1.2, 5); K.blocks(s, 1.2, 1.3, 4);
  }
  if (L >= 3) for (const [x, y] of [[-T - 0.2, 0.9], [-T - 0.2, -0.2], [T + 0.22, 1.5]]) cypress(s, x, y, 0.7);
  if (L >= 4) { // dakbalken over de achterste rijen
    const zb = tz + ch + 0.1;
    for (let j = 0; j < 2; j++) { const y = -span - 0.1 + (2 * span * j) / (n - 1); s.box(-span - 0.12, y - 0.04, zb, span + 0.12, y + 0.04, zb + 0.07, K.mat.wood('#7a5129')); }
    for (let i = 0; i < n; i += 2) { const x = -span + (2 * span * i) / (n - 1); s.box(x - 0.03, -span - 0.18, zb + 0.07, x + 0.03, -span - 0.1 + (2 * span) / (n - 1) + 0.08, zb + 0.12, K.mat.wood('#6b4523')); }
    // Poort van Alle Naties: twee pijlers met lamassu (gevleugelde stieren) voor de trap
    for (const sg of [-1, 1]) {
      const x = sg * 1.15; const y = T + 0.02;
      s.box(x - 0.14, y, 0, x + 0.14, y + 0.24, 0.9, ash);
      s.box(x - 0.16, y - 0.02, 0.9, x + 0.16, y + 0.26, 0.96, L >= 5 ? gold() : K.mat.stone('#c9bfa8'));
      s.ell(x - sg * 0.2, y + 0.12, 0.2, 0.05, 0.11, 0.13, K.mat.stone('#c2b8a2')); // lamassu: lijf en kop
      s.ell(x - sg * 0.2, y + 0.2, 0.37, 0.04, 0.04, 0.06, K.mat.stone('#c2b8a2'));
    }
    for (const [x, y, f] of [[-T + 0.05, T + 0.05, 'y'], [T + 0.05, -T + 0.3, 'x'], [T + 0.05, 0.4, 'x']]) K.bannerCloth(s, x, y, 0.4, 0.34, C.turq, f);
  }
  if (L >= 5) for (const [x, y] of [[-0.62, T + 0.15], [0.62, T + 0.15], [T + 0.15, 1.2]]) K.brazier(s, x, y);
  return { glow: [0, -0.1, tz + ch + 0.2] };
}

// ---------- stadscentrum: 1-2 een raadhuis met koepels, 3-5 het paleis met een grote turkooise koepel ----------
function tc(s, st, L) {
  if (L <= 1) {
    s.box(-0.82, -0.78, 0, 0.72, 0.62, 0.05, K.mat.stone(C.base));
    body(s, st, 1, -0.78, -0.74, 0.68, 0.58, 0.05, 0.5);
    const z = roofTop(s, 1, -0.78, -0.74, 0.68, 0.58, 0.5);
    pdome(s, 1, -0.28, -0.24, 0.3, z - 0.02, { k: 0.6 });
    pdome(s, 1, 0.26, -0.06, 0.2, z - 0.02, { k: 0.65 });
    badgir(s, 1, -0.05, 0.3, 0.05, z - 0.05, z + 0.2);
    iwan(s, 1, 'y', 0.58, -0.62, -0.32, 0.05, 0.48, { d: 0.03 });
    for (const a of [0.0, 0.35]) awin(s, 'y', 0.58, a, 0.24, 0.07, 0.12);
    for (const a of [-0.5, -0.1, 0.3]) awin(s, 'x', 0.68, a, 0.24, 0.07, 0.12);
    pots(s, 0.1, 0.72, 3); K.sacks(s, 0.85, 0.3);
    return { flag: K.flagPole(s, 0.55, -0.6, z, 0.45), smoke: [-0.05, 0.3, z + 0.2] };
  }
  if (L === 2) {
    const X0 = -0.82; const Y0 = -0.82; const X1 = 0.72; const Y1 = 0.62; const H = 0.62;
    s.box(X0 - 0.06, Y0 - 0.06, 0, X1 + 0.06, Y1 + 0.06, 0.06, K.mat.stone(C.base));
    body(s, st, 3, X0, Y0, X1, Y1, 0.06, H);
    const wm = pl(3, H, H + 0.1);
    s.box(X0, Y0, H, X1, Y1, H + 0.02, wm); merlons(s, X0, Y0, X1, Y1, H + 0.02, wm, 0.14);
    for (const [x, y] of [[X0, Y1], [X1, Y1], [X1, Y0], [X0, Y0]]) {
      s.cyl(x, y, 0.1, 0, H + 0.12, pl(3, 0, H + 0.12));
      pdome(s, 3, x, y, 0.1, H + 0.12, { k: 0.9 });
    }
    iwan(s, 3, 'y', Y1, -0.5, -0.12, 0.06, H + 0.1);
    for (const a of [0.05, 0.35]) awin(s, 'y', Y1, a, 0.3, 0.07, 0.13);
    for (const a of [-0.55, -0.2, 0.15]) awin(s, 'x', X1, a, 0.3, 0.07, 0.13);
    const top = pdome(s, 3, -0.05, -0.1, 0.26, H, { drum: 0.1 });
    K.crate(s, 0.9, 0.3, 0.05); K.barrel(s, 0.88, -0.2); pots(s, -0.6, 0.82, 2);
    return { flag: K.flagPole(s, -0.05, -0.1, top - 0.02, 0.4) };
  }
  // 3-5: paleis op een geplaveid terras
  const X0 = -0.78; const Y0 = -0.82; const X1 = 0.62; const Y1 = 0.42; const H = L >= 4 ? 0.74 : 0.7;
  K.paving(s, -0.98, -0.98, 0.98, 0.98, '#d9d0bc');
  body(s, st, L, X0, Y0, X1, Y1, 0.016, H);
  const wm = pl(L, H, H + 0.1, C.white);
  s.box(X0 - 0.01, Y0 - 0.01, H, X1 + 0.01, Y1 + 0.01, H + 0.02, wm); merlons(s, X0, Y0, X1, Y1, H + 0.02, wm, 0.14, 0.04, 0.05);
  for (const a of [-0.2, 0.15, 0.45]) awin(s, 'y', Y1, a, 0.3, 0.07, 0.14);
  for (const a of [-0.7, -0.4, -0.1, 0.2]) awin(s, 'x', X1, a, 0.3, 0.07, 0.14);
  // hoge iwan vooraan links, geflankeerd door twee minaretten
  const ia = -0.62; const ib = -0.24;
  iwan(s, L, 'y', Y1, ia, ib, 0.016, H + 0.3, { d: 0.07 });
  for (const x of [ia - 0.06, ib + 0.06]) minaret(s, L, x, Y1 + 0.1, L >= 5 ? 1.45 : 1.3);
  // grote turkooise koepel op een trommel
  const top = pdome(s, L, -0.25, -0.3, L >= 5 ? 0.34 : 0.3, H, { drum: 0.16, k: 1.05 });
  for (const [x, y] of [[-0.9, 0.62], [-0.9, 0.88], [0.0, 0.9]]) cypress(s, x, y, 0.45);
  if (L >= 4) { // vleugel rechts vooraan met een eigen koepeltje, vaandels
    body(s, st, L, 0.36, 0.42, 0.9, 0.9, 0.016, 0.44);
    roofTop(s, L, 0.36, 0.42, 0.9, 0.9, 0.44, { gold: true });
    pdome(s, L, 0.63, 0.66, 0.13, 0.48, { drum: 0.04 });
    adoor(s, 'y', 0.9, 0.55, 0.016, 0.12, 0.2);
    awin(s, 'x', 0.9, 0.55, 0.2, 0.07, 0.12); awin(s, 'x', 0.9, 0.72, 0.2, 0.07, 0.12);
    banners(s, L, [[0.2, 0.95, 'y'], [0.95, -0.2, 'x']]);
  }
  if (L >= 5) { // twee minaretten achteraan, een vijver voor de iwan, lantaarns
    minaret(s, L, X1 + 0.08, Y0 + 0.02, 1.35); minaret(s, L, X0 - 0.06, Y0 + 0.02, 1.25);
    s.box(-0.56, 0.58, 0.0, -0.3, 0.96, 0.035, K.mat.stone('#c4ad86'));
    s.box(-0.53, 0.61, 0.02, -0.33, 0.93, 0.04, K.mat.plain('#3d7fae', true));
    for (const x of [-0.2, 0.15]) lantern(s, x, 0.55);
  }
  return { flag: K.flagPole(s, -0.25, -0.3, top - 0.02, 0.35) };
}

export const PERSIA = { house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, monument, tc };
