// Gebouwen van Perzië in 3D (zie civkit.js voor de afspraken): gepleisterde leemhuizen met koepels, windtorens
// (badgir), tegelpoorten (iwan), een bazaar onder een rij koepeltjes, een waterreservoir (ab anbar) met windtorens,
// een paleis met een grote turkooise koepel en minaretten, en de zuilenhal van Persepolis (apadana) als monument.
// Niveaus: 1 zandkleurige leem, klein; 2 groter, licht pleister op een stenen voet; 3 wit met een blauwe tegelband en
// een iwan; 4 een aanbouw rechts of vooraan en vaandels; 5 turkooise koepels met goud, lantaarns.
import { K, M, plant, pane, prism, turned, stepCrenels, lamassu, shore } from './civkit.js';
import { solid } from './storey.js';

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
// o.sg = -1: op een gevel die naar -x of -y kijkt (achterkant, binnenplaats)
function iwan(s, L, face, c, a0, a1, z0, z1, o = {}) {
  const w = a1 - a0; const am = (a0 + a1) / 2; const d = o.d ?? 0.05; const sg = o.sg ?? 1;
  const F = (d0, d1, b0, b1, za, zb, m) => fb(s, face, c, sg > 0 ? d0 : -d1, sg > 0 ? d1 : -d0, b0, b1, za, zb, m);
  F(-0.02, d, a0, a1, z0, z1, pl(L, z0, z1, L >= 3 ? C.white : null));
  F(d, d + 0.008, a0 + w * 0.08, a1 - w * 0.08, z0 + 0.02, z1 - w * 0.08, tile(L >= 3 ? C.turq : '#c9b48a'));
  const nr = w * 0.27; const nz = z1 - w * 0.2 - nr;
  F(d + 0.008, d + 0.014, am - nr, am + nr, z0, nz, dark());
  arch(s, face, c, sg > 0 ? d + 0.008 : -d - 0.014, sg > 0 ? d + 0.014 : -d - 0.008, am, nr, nz, dark());
  if (o.door !== false) F(d + 0.014, d + 0.02, am - nr * 0.55, am + nr * 0.55, z0, z0 + Math.min(0.26, (nz - z0) * 0.6), K.mat.door('#5a3a1e'));
  F(-0.025, d + 0.012, a0 - 0.012, a1 + 0.012, z1, z1 + 0.025, L >= 5 ? gold() : pl(L, z1, z1 + 0.1, C.white));
  return z1 + 0.025;
}
// donkere spitsboognis in een gevel (arcade); sg = -1 voor een gevel die naar -x/-y kijkt
function niche(s, face, c, a, w, z0, z1, sg = 1) {
  const d0 = sg > 0 ? -0.004 : -0.012; const d1 = sg > 0 ? 0.012 : 0.004;
  fb(s, face, c, d0, d1, a - w / 2, a + w / 2, z0, z1, dark()); arch(s, face, c, d0, d1, a, w / 2, z1, dark());
}
// schuine plaat (verticaal) van (x0, y0) naar (x1, y1), dikte t: wieken van de windmolen
function slab(s, x0, y0, x1, y1, t, z0, z1, m) {
  const n = Math.hypot(x1 - x0, y1 - y0); const ax = (x1 - x0) / n; const ay = (y1 - y0) / n; const nx = -ay; const ny = ax;
  const dn = nx * x0 + ny * y0; const a0 = ax * x0 + ay * y0;
  return s.poly([[0, 0, -1, -z0], [0, 0, 1, z1], [nx, ny, 0, dn + t / 2], [-nx, -ny, 0, -(dn - t / 2)], [ax, ay, 0, a0 + n], [-ax, -ay, 0, -a0]],
    [Math.min(x0, x1) - t, Math.min(y0, y1) - t, z0, Math.max(x0, x1) + t, Math.max(y0, y1) + t, z1], m);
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
  if (v === 1) return talar(s, L);
  if (v === 2) return domeHouse(s, L);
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
  if (L >= 3) for (const [f, c] of [['+x', T], ['-x', -T], ['-y', -T]]) pane(s, f, c, -T + 0.05, T - 0.05, 0.035, tz - 0.075, { k: 'frieze', pat: 'guard', z0: 0.035, z1: tz - 0.075, n: 12, c: K.rgb('#cbc2ae'), c2: K.rgb('#e2dac6'), c3: K.rgb('#b0a68e'), re: 1.2 }, 0.012); // reliëf: een stoet met geschenken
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
  const cap = tz + ch + 0.11; const oy = -0.1;
  if (L >= 3) { // de troonzaal in het midden: muren van geglazuurde baksteen met wachters, een deur aan elke kant
    const w = 0.72; const wt = L >= 4 ? cap : tz + 0.92; s.box(-w, oy - w, tz + 0.02, w, oy + w, wt, K.mat.brick('#c9a878')); for (const [z0, z1, pat, n, c, c2, c3] of [[tz + 0.14, tz + 0.52, 'guard', 5, '#2f7f8a', '#e6c26a', '#8a4a2a'], [tz + 0.56, tz + 0.66, 'rose', 9, '#1f5a8a', '#f0e6cc', '#e2b23a'], [tz + 0.78, tz + 0.88, 'chevron', 8, '#1f9a9a', '#f0e6cc', '#e2b23a']]) s.box(-w - 0.006, oy - w - 0.006, z0, w + 0.006, oy + w + 0.006, z1, { k: 'frieze', pat, z0, z1, n, c: K.rgb(c), c2: K.rgb(c2), c3: K.rgb(c3), re: 0.6, gl: 1 });
    for (const [f, c] of [['+x', w], ['-x', -w], ['+y', oy + w], ['-y', oy - w]]) { const m = f[1] === 'x' ? oy : 0; pane(s, f, c, m - 0.17, m + 0.17, tz + 0.02, tz + 0.78, K.mat.stone('#cfc5b0'), 0.03); pane(s, f, c, m - 0.11, m + 0.11, tz + 0.02, tz + 0.66, K.mat.door('#5a3a22'), 0.036); pane(s, f, c, m - 0.19, m + 0.19, tz + 0.78, tz + 0.84, L >= 5 ? gold() : K.mat.stone('#ddd6c8'), 0.05); }
    if (L === 3) stepCrenels(s, -w, oy - w, w, oy + w, wt, K.mat.brick('#d6bb8e'), 0.09, 0.1, 0.05);
  }
  if (L >= 4) { // cederhouten dak op de stierenkapitelen, met een beschilderde rand en getrapte kantelen
    const R = span + 0.2; for (let i = 0; i < n; i++) { const x = -span + (2 * span * i) / (n - 1); s.box(x - 0.04, oy - R, cap, x + 0.04, oy + R, cap + 0.06, K.mat.wood('#7a5129')); s.box(-R, oy + x - 0.03, cap + 0.02, R, oy + x + 0.03, cap + 0.075, K.mat.wood('#6b4523')); } s.box(-R, oy - R, cap + 0.06, R, oy + R, cap + 0.1, K.mat.wood('#8a5a30')); s.box(-R - 0.02, oy - R - 0.02, cap + 0.1, R + 0.02, oy + R + 0.02, cap + 0.22, { k: 'frieze', pat: 'lion', z0: cap + 0.1, z1: cap + 0.22, n: 5, c: K.rgb('#1f6f9a'), c2: K.rgb('#f0e0b0'), c3: K.rgb('#e2a83a'), re: 0.6, gl: 1 }); s.box(-R - 0.03, oy - R - 0.03, cap + 0.22, R + 0.03, oy + R + 0.03, cap + 0.25, L >= 5 ? gold() : K.mat.stone('#d8cbb0')); s.box(-R + 0.03, oy - R + 0.03, cap + 0.23, R - 0.03, oy + R - 0.03, cap + 0.256, { k: 'stone', c: K.rgb('#bfa67c'), row: 0.11, bw: 0.13 }); stepCrenels(s, -R, oy - R, R, oy + R, cap + 0.25, L >= 5 ? gold() : K.mat.stone('#e0d4ba'), 0.11, 0.12, 0.07);
    // hoger middenstuk met bovenlichten
    const q = 0.62; s.box(-q, oy - q, cap + 0.25, q, oy + q, cap + 0.46, K.mat.plaster('#efe6d2', 0, 2)); for (const [f, c] of [['+x', q], ['-x', -q], ['+y', oy + q], ['-y', oy - q]]) for (const d of [-0.36, 0, 0.36]) { const m = (f[1] === 'x' ? oy : 0) + d; pane(s, f, c, m - 0.09, m + 0.09, cap + 0.29, cap + 0.41, { k: 'win', lat: 2, frame: K.rgb('#8a6238') }, 0.012); } s.box(-q - 0.04, oy - q - 0.04, cap + 0.46, q + 0.04, oy + q + 0.04, cap + 0.5, L >= 5 ? gold() : K.mat.stone('#ddd0b4')); s.box(-q, oy - q, cap + 0.49, q, oy + q, cap + 0.506, { k: 'stone', c: K.rgb('#bfa67c'), row: 0.11, bw: 0.13 });
    // Poort van Alle Naties: twee pijlers met gevleugelde stieren aan weerszijden van de trap
    for (const sg of [-1, 1]) { const x = sg * 1.2; const y = T + 0.0; s.box(x - 0.13, y - 0.02, 0, x + 0.13, y + 0.24, 0.72, ash); s.box(x - 0.15, y - 0.04, 0.72, x + 0.15, y + 0.26, 0.78, L >= 5 ? gold() : K.mat.stone('#c9bfa8')); stepCrenels(s, x - 0.13, y - 0.02, x + 0.13, y + 0.24, 0.78, L >= 5 ? gold() : K.mat.stone('#ddd6c8'), 0.07, 0.07, 0.04); const lx = x - sg * 0.27; const q1 = K.figXf(s, lx, y + 0.06, 0.8); lamassu(q1, 0, 0, 1, K.mat.stone('#d9ceb6'), 'y', L >= 5 ? gold() : null); }
    for (const y of [-1.1, 0.5]) lamassu(K.figXf(s, T + 0.17, y, 0.7), 0, 0, 1, K.mat.stone('#d9ceb6'), 'x', L >= 5 ? gold() : null); for (const [x, y, f] of [[-T + 0.05, T + 0.05, 'y'], [T + 0.05, 0.9, 'x'], [T + 0.05, -T + 0.2, 'x']]) K.bannerCloth(s, x, y, 0.4, 0.34, C.turq, f);
  }
  if (L >= 5) for (const [x, y] of [[-0.62, T + 0.15], [0.62, T + 0.15], [T + 0.15, 1.2]]) K.brazier(s, x, y);
  return { glow: [0, -0.1, tz + ch + (L >= 4 ? 0.66 : 0.2)] };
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

// ---------- haven aan de Perzische Golf (Siraf) ----------
// variant = de kant van het water; assen u en v van shore() in civkit.js. 1 een lemen huisje met een palmbladafdak en een huri op
// het strand; 2 een pakhuis met een windtoren op een stenen kade; 3 een iwan met blauwe tegels en een turkooizen koepel, een kraan;
// 4 een talar (zuilenhal van cederhout) aan het water met tapijten; 5 goud en een vuurtoren met tegelbanden en een lichtkoepel.
function harbor(s, st, L, variant = 0) {
  const h = shore(s, variant).as('persia'); const g = L >= 5; const A = {}; const P = (u, v) => h.U(u, v); const wh = L >= 3 ? '#f3ecdc' : '#e2cfa6';
  K.ground(s, ...h.R(-0.48, -0.47, 0.44, 0.47), '#ccb084'); if (L >= 2) { h.box(L >= 3 ? -0.48 : 0.1, -0.48, 0, 0.42, 0.48, 0.016, { k: 'stone', c: K.rgb('#dccaa6'), row: 0.075, bw: 0.09 }); h.box(0.4, -0.5, -0.14, 0.5, 0.5, 0.036, K.mat.stone('#c4ad86')); h.box(0.388, -0.505, 0.032, 0.512, 0.505, 0.048, K.mat.stone('#e8dabb')); }
  if (L >= 3) for (let i = 0; i < 6; i++) h.pane('+u', 0.5, -0.46 + i * 0.16, -0.36 + i * 0.16, -0.14, 0.012, { k: 'door', sh: 2, c: K.rgb('#2c2620'), wc: K.rgb('#c4ad86'), frame: K.rgb('#e8dabb') }, 0.006); // bogen in de kademuur
  const u0 = -0.45; const u1 = L <= 1 ? -0.03 : 0.12; const v0 = -0.45; const v1 = L <= 1 ? -0.1 : -0.06; const H = [0, 0.3, 0.36, 0.42, 0.44, 0.46][L]; const r = h.R(u0, v0, u1, v1); const vm = (v0 + v1) / 2; const um = (u0 + u1) / 2;
  body(s, st, L, ...r, 0, H, { blank: true }); roofTop(s, L, ...r, H, { gold: true }); const bw = (n, c, a, z, w = 0.06, q = 0.13, m = null) => h.pane(n, c, a - w / 2, a + w / 2, z, z + q, m || { k: 'win', sh: 1, wc: K.rgb(L >= 3 ? '#2a64a8' : wh), frame: K.rgb('#f6efdc') }, 0.013);
  for (const n of ['+v', '-v']) for (const d of L >= 3 ? [-0.18, 0, 0.18] : [-0.1, 0.1]) bw(n, n[0] === '+' ? v1 : v0, um + d, 0.13); h.pane('-u', u0, vm - 0.055, vm + 0.055, 0.02, 0.25, { k: 'door', sh: 1, c: K.rgb('#5a3a1e'), wc: K.rgb(wh), frame: K.rgb('#c9a24a') }, 0.014);
  if (L <= 2) { h.pane('+u', u1, vm - 0.06, vm + 0.06, 0.01, 0.25, { k: 'door', sh: 1, c: K.rgb(L >= 2 ? '#1f7a7a' : '#5a3a1e'), wc: K.rgb(wh), frame: K.rgb('#f6efdc') }, 0.014); for (const v of [vm - 0.12, vm + 0.12]) if (L >= 2) bw('+u', u1, v, 0.13, 0.05, 0.11); }
  else { const [f, q, m] = h.on('+u', u1, vm); if (f[0] === '+') iwan(s, L, f[1], q, m - 0.12, m + 0.12, 0, H + 0.14); else iwan(s, L, f[1], q, m - 0.12, m + 0.12, 0, H + 0.14, { sg: -1 }); for (const v of [vm - 0.155, vm + 0.155]) bw('+u', u1, v, 0.13, 0.045, 0.13); }
  // dak: koepeltjes en een windtoren
  { const [x, y] = P(um - 0.02, vm); if (L >= 3) A.top = pdome(s, L, x, y, 0.13, H + 0.02, { drum: 0.05 }); else if (L === 2) pdome(s, L, x, y, 0.1, H + 0.02); if (L >= 2) { const [a, b] = P(u0 + 0.08, v0 + 0.09); badgir(s, L, a, b, 0.055, H, H + [0, 0, 0.26, 0.32, 0.36, 0.4][L]); } delete A.top; }
  if (L >= 4) for (const [u, v] of [[u1 - 0.06, v0 + 0.06], [u1 - 0.06, v1 - 0.06]]) { const [x, y] = P(u, v); s.cyl(x, y, 0.028, H, H + 0.2, pl(L, H, H + 0.2, C.white)); s.cyl(x, y, 0.03, H + 0.1, H + 0.13, tile(C.blue)); s.cyl(x, y, 0.036, H + 0.19, H + 0.2, g ? gold() : pl(L, H, H + 0.3, C.white)); s.ell(x, y, H + 0.2, 0.03, 0.03, 0.045, g ? gold() : K.mat.glaze(C.dome, x, y), H + 0.2); }
  if (L <= 1) { // afdak van palmbladeren
    for (const [u, v] of [[0.17, -0.42], [0.17, -0.13]]) h.cap([u, v, 0], [u, v, 0.25], 0.011, K.mat.logs('#7a5634')); h.hull([[u1, -0.46, 0.27], [u1, -0.09, 0.27], [0.21, -0.46, 0.235], [0.21, -0.09, 0.235], [u1, -0.46, 0.295], [u1, -0.09, 0.295], [0.21, -0.46, 0.255], [0.21, -0.09, 0.255]], K.mat.hay());
  }
  // voorkant: een huri op het strand, of een talar met tapijten
  if (L <= 3) { h.boat('persia', 0, L === 3 ? -0.08 : 0.0, L === 3 ? 0.24 : 0.24, 0.025, -0.1, 0.78, 0.03); for (const u of [-0.2, 0.14]) h.hcyl('v', u, 0.022, 0.022, 0.1, 0.38, K.mat.logs('#7a5634')); h.nets(-0.43, 0.04, -0.43, 0.42, 0.25, { c: '#b8a878' }); if (L <= 2) { const [x, y] = P(0.26, 0.42); plant.palm(s, x, y, 0.62); } } else {
    const a0 = -0.42; const a1 = 0.14; const b0 = 0.06; const b1 = 0.42; const z = 0.05; const zt = 0.4; h.box(a0 - 0.03, b0 - 0.02, 0, a1 + 0.03, b1 + 0.03, z, K.mat.stone('#e8dabb')); h.box(a0 - 0.035, b0 - 0.02, z - 0.03, a1 + 0.035, b1 + 0.035, z - 0.008, tile()); for (const u of [a0, (a0 * 2 + a1) / 3, (a0 + a1 * 2) / 3, a1]) for (const v of [b1, b0]) { const [x, y] = P(u, v); s.cyl(x, y, 0.022, z, z + 0.025, K.mat.stone('#f4efe4')); s.cyl(x, y, 0.0115, z, zt, K.mat.wood(g ? '#8a5a2c' : '#7a4e2a')); s.frustum(x, y, 0.012, 0.03, zt - 0.05, zt, g ? gold() : K.mat.wood('#a8743f'), null, true); }
    h.box(a0 - 0.05, b0 - 0.04, zt, a1 + 0.05, b1 + 0.05, zt + 0.02, K.mat.wood('#8a5a2c')); h.box(a0 - 0.055, b0 - 0.045, zt + 0.02, a1 + 0.055, b1 + 0.055, zt + 0.06, { k: 'frieze', pat: 'rose', z0: zt + 0.02, z1: zt + 0.06, n: 18, c: K.rgb('#2a64a8'), c2: K.rgb('#f0e2b8'), c3: K.rgb('#e0b23a'), re: 0.3, gl: 1 }); h.box(a0 - 0.065, b0 - 0.055, zt + 0.06, a1 + 0.065, b1 + 0.065, zt + 0.075, g ? gold() : pl(L, 0, 1, C.white));
    if (g) { const [x, y] = P((a0 + a1) / 2, (b0 + b1) / 2); pdome(s, L, x, y, 0.1, zt + 0.075, { drum: 0.03 }); } else h.hip(a0 - 0.05, b0 - 0.04, a1 + 0.05, b1 + 0.05, zt + 0.075, 0.075, tile(C.dome), 0.0);
    const rug = (u, v, w, q, c) => { h.box(u - w, v - q, z, u + w, v + q, z + 0.006, K.mat.plain('#e0b23a')); h.box(u - w + 0.012, v - q + 0.012, z, u + w - 0.012, v + q - 0.012, z + 0.0085, { k: 'frieze', pat: 'star', z0: 0, z1: 1, n: 11, c: K.rgb(c), c2: K.rgb('#f0e2b8'), c3: K.rgb('#2a64a8') }); }; rug(-0.24, 0.24, 0.13, 0.12, '#9c2a3a'); for (const [i, c] of ['#9c2a3a', '#1f7a7a', '#c98a2a'].entries()) h.hcyl('v', 0.05 + (i % 2) * 0.05, z + 0.024 + (i > 1 ? 0.0 : 0) + (i === 1 ? 0.0 : 0), 0.024, 0.14, 0.34, { k: 'cloth', c: K.rgb(c), c2: K.rgb('#f0e2b8'), sw: 0.03 }); const [p1, p2] = P(-0.02, 0.35); pots(s, p1, p2, 1);
  }
  // pier
  const jl = [0, 1.12, 1.3, 1.36, 1.46, 1.42][L];
  if (L <= 2) h.pier(L <= 1 ? 0.32 : 0.44, jl, { w: 0.1, c: '#a87a4e', post: K.mat.logs('#7a5634'), endH: 0.12 }); else { const jw = 0.12; h.box(0.49, -jw, -0.16, jl, jw, 0.046, K.mat.stone('#c4ad86')); h.box(0.49, -jw - 0.013, 0.042, jl + 0.013, jw + 0.013, 0.06, K.mat.stone('#e8dabb')); for (const n of ['+v', '-v']) for (let i = 0; i < 4; i++) { const a = 0.62 + i * 0.21; if (a + 0.07 < jl) h.pane(n, n[0] === '+' ? jw : -jw, a - 0.06, a + 0.06, -0.16, 0.02, { k: 'door', sh: 2, c: K.rgb('#1d2a30'), wc: K.rgb('#c4ad86'), frame: K.rgb('#e8dabb') }, 0.004); } if (L >= 4) h.box(0.52, -0.04, 0.06, jl - (g ? 0.0 : 0.14), 0.04, 0.0645, { k: 'cloth', c: K.rgb('#9c2a3a') });
    for (const u of [0.8, 1.12, jl - 0.06]) for (const sg of [-1, 1]) { if (g && u > 1.3) continue; const [x, y] = P(u, sg * (jw - 0.02)); s.cyl(x, y, 0.016, 0.06, 0.115, K.mat.stone('#f1e8d2')); s.ell(x, y, 0.115, 0.02, 0.02, 0.024, g ? gold() : K.mat.glaze(C.dome, x, y), 0.115); } }
  if (L === 3) h.crane(0.42, -0.4, 0.036, 0.6, { a: 0.4, r: 0.22, load: (u, v, z) => { const [x, y] = P(u, v); s.ell(x, y, z - 0.045, 0.045, 0.04, 0.05, K.mat.plain('#cdb88c')); s.cyl(x, y, 0.012, z - 0.004, z + 0.012, K.mat.plain('#8a6a3a')); } });
  if (L >= 4) { const [x, y] = P(0.44, 0.45); K.bannerCloth(s, x, y, 0.28, 0.26, C.turq, h.al); if (!g) { const [a, b] = P(0.43, -0.42); K.lampPost(s, a, b, 0.34); } }
  { const [x, y] = P(L >= 4 ? 0.28 : 0.24, L <= 1 ? -0.3 : 0.4); if (L !== 2) pots(s, x, y, L <= 1 ? 3 : 3); h.fish(0.3, 0.1, 0.014, 1); if (L >= 2) h.fish(0.34, 0.22, 0.014, 0.85, { k: 'wicker', c: K.rgb('#a98448') }); if (L >= 3) h.coil(0.95, L >= 4 ? 0.075 : 0.03, 0.06, 0.75); if (L === 2) { const [a, b] = P(0.3, -0.36); K.sacks(s, a, b); } }
  h.angler(g ? 1.18 : jl - 0.12, 0.02, L <= 2 ? 0.09 : 0.062, g ? -1 : 1, { body: '#1f7a7a', skin: 1, hat: '#c9a24a' }); if (L >= 2) h.live(0.3, 0.0, { body: '#a8642e', carry: 'sack', skin: 2 }, 'walk', 0);
  if (g) { // vuurtoren: een slanke ronde toren met tegelbanden, een omgang en een lichtkamer onder een gouden koepel
    const u = 1.57; const [x, y] = P(u, 0); prism(s, x, y, 8, 0.2, 0.2, -0.16, 0.06, K.mat.stone('#c4ad86'), Math.PI / 8); prism(s, x, y, 8, 0.21, 0.21, 0.05, 0.08, K.mat.stone('#f1e8d2'), Math.PI / 8); prism(s, x, y, 8, 0.15, 0.142, 0.08, 0.3, { ...pl(L, 0.08, 0.3, C.white) }, Math.PI / 8); prism(s, x, y, 8, 0.158, 0.158, 0.285, 0.305, gold(), Math.PI / 8); for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; turned(s, x, y, a, 0.13, -0.034, 0.1, 0.153, 0.034, 0.26, { k: 'door', sh: 1, c: K.rgb(i % 2 ? '#2a64a8' : '#1f9a9a'), wc: K.rgb('#f4efe4'), frame: K.rgb('#e0b23a') }); }
    s.frustum(x, y, 0.108, 0.082, 0.305, 0.86, { ...K.mat.brick('#d8bf90'), rd: 1 }); for (const [z, q, c, pat] of [[0.36, 0.05, '#1f8a8f', 'rose'], [0.56, 0.05, '#2a64a8', 'star'], [0.76, 0.05, '#1f8a8f', 'rose']]) { const rr = 0.108 - ((z - 0.305) / 0.555) * 0.026 + 0.004; s.cyl(x, y, rr, z, z + q, { k: 'frieze', pat, z0: z, z1: z + q, n: 20, c: K.rgb(c), c2: K.rgb('#f0e2b8'), c3: K.rgb('#e0b23a'), re: 0.3, gl: 1, rd: 1 }); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const c = Math.cos(a); const q = Math.sin(a); s.rcone([x + c * 0.08, y + q * 0.08, 0.83], [x + c * 0.118, y + q * 0.118, 0.9], 0.013, 0.013, pl(L, 0, 1, C.white)); } s.cyl(x, y, 0.135, 0.895, 0.915, K.mat.plain('#f4efe4')); s.cyl(x, y, 0.133, 0.915, 0.955, { k: 'frieze', pat: 'star', z0: 0.915, z1: 0.955, n: 24, c: K.rgb('#1f8a8f'), c2: K.rgb('#f0e2b8'), re: 0.4, gl: 1, rd: 1 }); s.cyl(x, y, 0.12, 0.94, 0.957, K.mat.plain('#d8cbb0'));
    s.cyl(x, y, 0.05, 0.955, 1.09, K.mat.plain('#ffd08a')); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s.cyl(x + Math.cos(a) * 0.062, y + Math.sin(a) * 0.062, 0.0085, 0.955, 1.09, K.mat.plain('#f6efdc')); } s.cyl(x, y, 0.078, 1.09, 1.108, gold()); s.ell(x, y, 1.108, 0.07, 0.07, 0.095, K.mat.glaze(C.dome, x, y), 1.108); s.cyl(x, y, 0.007, 1.19, 1.27, gold()); s.ell(x, y, 1.225, 0.018, 0.018, 0.02, gold()); s.ell(x, y, 1.275, 0.011, 0.011, 0.013, gold()); A.glow = [x, y, 1.02];
  }
  return A;
}

// ---------- molen: een windmolen van Nashtifan, verticale rieten wieken tussen hoge leemmuren ----------
// 1 lage leem, vier wieken en een handmolen; 2 hoger met een stenen voet en zes wieken; 3 wit met tegelbanden en een
// maalkamer ernaast; 4 een tweede molen rechts en een vaandel; 5 gouden randen en knoppen, een koepeltje, lantaarns.
function mill(s, st, L) {
  const reed = K.mat.wood('#cfae72');
  const unit = (cx, w, H, nb, ph) => {
    const y0 = -0.4; const y1 = 0.14; const rz = Math.min(0.34, H * 0.38); const t = 0.06;
    const wm = pl(L, 0, H, L >= 3 ? C.white : null);
    if (L >= 2) s.box(cx - w - 0.01, y0 - 0.01, 0, cx + w + 0.01, y1 + 0.01, 0.06, K.mat.stone(C.base));
    body(s, st, L, cx - w, y0, cx + w, y1, L >= 2 ? 0.06 : 0, rz, { noSocle: true, noBand: true });
    s.box(cx - w, y0, rz, cx - w + t, y1, H, wm); s.box(cx + w - t, y0, rz, cx + w, y1, H, wm); s.box(cx - w, y0, rz, cx + w, y0 + t, H, wm);
    s.box(cx - w, y1 - 0.05, H - 0.06, cx + w, y1, H, wm); // balk die de as boven houdt
    if (L >= 3) for (const x of [cx - w, cx + w - t]) s.box(x - 0.003, y0 - 0.003, H - 0.12, x + t + 0.003, y1 + 0.003, H - 0.095, tile(C.blue));
    if (L >= 2) s.box(cx - w - 0.004, y0 - 0.004, H, cx + w + 0.004, y1 + 0.004, H + 0.025, wm);
    if (L >= 5) s.box(cx - w - 0.01, y0 - 0.01, H - 0.012, cx + w + 0.01, y1 + 0.01, H + 0.006, gold());
    // as en wieken: de rotor steekt aan de open kant half naar buiten
    const ry = y1 + 0.01; const R = w - 0.03;
    s.cyl(cx, ry, 0.018, rz, H - 0.05, K.mat.wood('#5a3a1e'));
    for (let k = 0; k < nb; k++) { const a = ph + (k / nb) * Math.PI * 2; slab(s, cx + Math.cos(a) * 0.02, ry + Math.sin(a) * 0.02, cx + Math.cos(a) * R, ry + Math.sin(a) * R, 0.022, rz + 0.04, H - 0.1, reed); }
    adoor(s, 'y', y1, cx - 0.05, L >= 2 ? 0.06 : 0, 0.1, Math.min(0.17, rz - 0.1));
    if (L >= 5) for (const x of [cx - w + t / 2, cx + w - t / 2]) s.ell(x, y1 - 0.03, H + 0.04, 0.02, 0.02, 0.025, gold());
    return H;
  };
  const main = L >= 4 ? -0.2 : -0.12;
  const H = [0, 0.78, 0.98, 1.08, 1.1, 1.14][L];
  unit(main, L >= 2 ? 0.24 : 0.21, H, L >= 2 ? 6 : 4, 0.3);
  // handmolen (quern) met zakken; vanaf 3 een maalkamer met een koepeltje
  const qx = L >= 4 ? 0.3 : 0.28;
  if (L >= 3 && L < 4) {
    body(s, st, L, 0.14, -0.3, 0.44, 0.0, 0.0, 0.34);
    roofTop(s, L, 0.14, -0.3, 0.44, 0.0, 0.34);
    pdome(s, L, 0.29, -0.15, 0.09, 0.34, { k: 0.85 });
    awin(s, 'x', 0.44, -0.18, 0.14, 0.06, 0.1);
  }
  if (L >= 4) {
    unit(0.26, 0.19, 0.92, 6, 0.8);
    K.bannerCloth(s, 0.43, 0.32, 0.26, 0.24, C.turq);
  }
  s.cyl(qx - 0.12, 0.34, 0.08, 0, 0.05, K.mat.stone('#8f887c'));
  s.cyl(qx - 0.12, 0.34, 0.07, 0.05, 0.09, K.mat.stone('#a39b8c'));
  s.cap([qx - 0.12, 0.34, 0.09], [qx - 0.12, 0.34 + 0.06, 0.16], 0.008, K.mat.wood('#5a3a1e'));
  K.sacks(s, -0.36, 0.34);
  if (L >= 2) pots(s, qx + 0.02, 0.3, 2);
  if (L >= 3) K.cart(s, 0.1, 0.38, 'sacks');
  if (L >= 5) { lantern(s, -0.44, 0.2); lantern(s, 0.46, 0.2); pdome(s, 5, main, -0.13, 0.05, H + 0.025, { turq: true, k: 0.9 }); }
  return {};
}

// ---------- academie: een madrasa rond een binnenhof met een iwan, een koepelzaal en een poort (pishtaq) ----------
// 1 leem, een binnenhof met een lage voormuur; 2 wit met tegels, een hoge poort, een turkooise koepel en een vijver;
// 3 minaretten bij de poort, goud, vaandels, lantaarns en geleerden in de tuin.
const L3 = (L) => [0, 1, 3, 5][Math.min(3, L)]; // gebouwen met 3 niveaus: 3 is de top (goud)
function academy(s, st, L1) {
  const L0 = Math.min(3, L1); const L = L3(L0);
  const X0 = -0.88; const X1 = 0.5; const Y0 = -0.9; const Y1 = 0.36;
  const ix0 = -0.56; const ix1 = 0.2; const iy0 = -0.56; const iy1 = L0 >= 2 ? 0.08 : 0.3;
  const H = [0, 0.4, 0.5, 0.56][L0];
  s.box(X0 - 0.03, Y0 - 0.03, 0, X1 + 0.03, Y1 + 0.03, 0.04, K.mat.stone(C.base));
  K.paving(s, ix0, iy0, ix1, Y1, L0 >= 2 ? '#e4dac4' : '#d6c49c');
  const wing = (a0, b0, a1, b1, h = H) => { body(s, st, L, a0, b0, a1, b1, 0.04, h, { noSocle: true }); roofTop(s, L, a0, b0, a1, b1, h, { noRim: true }); };
  wing(X0, Y0, X1, iy0); wing(X0, iy0, ix0, Y1); wing(ix1, iy0, X1, Y1);
  if (L0 >= 2) wing(ix0, iy1, ix1, Y1, H - 0.04);
  else { const lm = pl(1, 0, 0.2); s.box(ix0, Y1 - 0.04, 0.04, -0.3, Y1, 0.2, lm); s.box(-0.1, Y1 - 0.04, 0.04, ix1, Y1, 0.2, lm); }
  // iwan van de koepelzaal op de binnenhof, nissen (studentenkamers) in de zijvleugels
  const am = (ix0 + ix1) / 2;
  iwan(s, L, 'y', iy0, am - 0.15, am + 0.15, 0.04, H + 0.12, { d: 0.04 });
  for (const b of [iy0 + 0.14, iy0 + 0.36].slice(0, L0 >= 2 ? 2 : 1)) { niche(s, 'x', ix0, b, 0.1, 0.06, H - 0.16); niche(s, 'x', ix1, b, 0.1, 0.06, H - 0.16, -1); }
  // koepelzaal achteraan
  const top = pdome(s, L, am, (Y0 + iy0) / 2, L0 >= 2 ? 0.2 : 0.16, H - 0.02, { drum: L0 >= 2 ? 0.1 : 0, k: L0 >= 2 ? 1.0 : 0.8 });
  if (L0 >= 2) { // vijver op de binnenhof en de poort vooraan
    s.box(am - 0.12, iy0 + 0.2, 0.0, am + 0.12, iy1 - 0.04, 0.04, K.mat.stone(C.base));
    s.box(am - 0.1, iy0 + 0.22, 0.02, am + 0.1, iy1 - 0.06, 0.045, K.mat.plain('#3d7fae'));
    iwan(s, L, 'y', Y1, am - 0.2, am + 0.2, 0.04, H + 0.28, { d: 0.06 });
  } else adoor(s, 'y', Y1, -0.27, 0.04, 0.14, 0.16);
  for (const a of [-0.8, 0.3]) awin(s, 'y', Y1, a, H * 0.45, 0.07, 0.12);
  for (const a of [-0.75, -0.4, 0.05]) awin(s, 'x', X1, a, H * 0.45, 0.07, 0.12);
  if (L0 >= 2) badgir(s, L, X1 - 0.1, Y0 + 0.1, 0.05, H - 0.04, H + 0.3);
  // tuin vooraan
  for (const x of [-0.9, -0.5, 0.48, 0.9]) cypress(s, x, 0.86, 0.45);
  plant.bush(s, 0.75, 0.5, 0.07); plant.bush(s, -0.75, 0.55, 0.06);
  K.fig(s, -0.25, 0.62, { body: '#2e6a6a', hat: '#efe6d2', look: 'noble' });
  if (L0 >= 2) { K.fig(s, 0.15, 0.58, { body: '#5b2a7a', hat: '#efe6d2' }); K.fountain(s, 0.72, -0.1, 0.13); }
  let flag = K.flagPole(s, X0 + 0.08, Y0 + 0.08, H, 0.4);
  if (L0 >= 3) {
    for (const x of [am - 0.27, am + 0.27]) minaret(s, L, x, Y1 + 0.06, 1.25, 0.05);
    K.fig(s, 0.4, 0.7, { body: '#7a2b2b', hat: '#efe6d2' });
    banners(s, L, [[0.95, -0.3, 'x'], [-0.98, 0.5, 'y']]);
    for (const x of [am - 0.4, am + 0.4]) lantern(s, x, 0.62);
    flag = K.flagPole(s, am, (Y0 + iy0) / 2, top - 0.02, 0.3);
  }
  return { flag };
}

// ---------- gildehuis: een hoge koopmanshal (timcheh) met twee rijen arcades en een koepel met een lantaarn ----------
// 1 een leemen pakhuis met bogen; 2 twee verdiepingen en koepeltjes; 3 wit met een tegelpoort en windtorens; 4 een
// pakhuis met tongewelf rechts en vaandels; 5 goud, een weegschaal en lantaarns.
// Perzisch tapijt: een veld met sterren in een brede rand; aan een rek (h) of plat op de grond
const RUGS = [['#9c2a2c', '#e6c26a', '#1f3f6a'], ['#1f4a6a', '#e8d6a8', '#b8402c'], ['#7a2438', '#f0d9a0', '#2a7f7a'], ['#c2703a', '#f4e2b4', '#7a2a2c']];
function hung(s, f, c, a, w, z0, z1, i = 0) { const [p, q, r] = RUGS[i % 4]; pane(s, f, c, a - w / 2, a + w / 2, z0, z1, K.mat.plain(r), 0.014); pane(s, f, c, a - w / 2 + 0.014, a + w / 2 - 0.014, z0 + 0.014, z1 - 0.014, K.mat.plain(q), 0.017); pane(s, f, c, a - w / 2 + 0.024, a + w / 2 - 0.024, z0 + 0.024, z1 - 0.024, { k: 'frieze', pat: i % 2 ? 'rose' : 'star', z0: z0 + 0.024, z1: z1 - 0.024, n: Math.round(1 / (z1 - z0 - 0.048)), c: K.rgb(p), c2: K.rgb(q), c3: K.rgb(r), re: 0.1 }, 0.02); }
function rack(s, x, y, w, h, i, f = '+y') { const X = f === '+x'; for (const d of [-w / 2 - 0.02, w / 2 + 0.02]) s.cap(X ? [x, y + d, 0] : [x + d, y, 0], X ? [x, y + d, h + 0.02] : [x + d, y, h + 0.02], 0.011, K.mat.wood(C.wood)); s.cap(X ? [x, y - w / 2 - 0.04, h] : [x - w / 2 - 0.04, y, h], X ? [x, y + w / 2 + 0.04, h] : [x + w / 2 + 0.04, y, h], 0.011, K.mat.wood(C.wood)); hung(s, f, (X ? x : y) + 0.004, X ? y : x, w, 0.05, h, i); hung(s, X ? '-x' : '-y', (X ? x : y) - 0.004, X ? y : x, w, 0.05, h, i); }
function guild(s, st, L) {
  const X0 = -0.9; const X1 = 0.3; const Y0 = -0.9; const Y1 = -0.12; const H = [0, 0.48, 0.66, 0.74, 0.78, 0.82][L];
  K.paving(s, -0.98, Y1, 0.98, 0.98, L >= 3 ? '#ddd2b8' : '#cdb990');
  s.box(X0 - 0.03, Y0 - 0.03, 0, X1 + 0.03, Y1 + 0.03, 0.05, K.mat.stone(C.base));
  body(s, st, L, X0, Y0, X1, Y1, 0.05, H);
  const z = roofTop(s, L, X0, Y0, X1, Y1, H, { gold: true });
  const n = 5; const xm = (X0 + X1) / 2;
  for (let i = 0; i < n; i++) {
    const a = X0 + ((X1 - X0) * (i + 0.5)) / n;
    if (L >= 3 && i === 2) continue;
    niche(s, 'y', Y1, a, 0.12, 0.05, 0.26);
    if (L >= 2) niche(s, 'y', Y1, a, 0.1, 0.38, H - 0.14);
  }
  if (L >= 2) s.box(X0 - 0.005, Y1 - 0.005, 0.33, X1 + 0.005, Y1 + 0.03, 0.35, pl(L, 0.3, 0.4, '#e6dcc6')); // lijst tussen de verdiepingen
  if (L >= 3) iwan(s, L, 'y', Y1, xm - 0.15, xm + 0.15, 0.05, H + 0.18);
  else adoor(s, 'y', Y1, xm - 0.07, 0.05, 0.14, 0.2);
  for (const a of [-0.7, -0.4]) { awin(s, 'x', X1, a, 0.14, 0.07, 0.11); if (L >= 2) awin(s, 'x', X1, a, 0.42, 0.07, 0.12); }
  // koepels: een grote in het midden met een lantaarn (licht in de hal), kleinere ernaast
  const yc = (Y0 + Y1) / 2;
  const top = pdome(s, L, xm, yc, L >= 2 ? 0.24 : 0.2, z - 0.04, { drum: L >= 3 ? 0.06 : 0, k: 0.85 });
  if (L >= 2) {
    s.cyl(xm, yc, 0.045, top - 0.06, top + 0.02, pl(L, top, top + 0.1, C.white));
    for (const x of [X0 + 0.18, X1 - 0.18]) pdome(s, L, x, yc, 0.13, z - 0.04, { k: 0.8, turq: L >= 4 });
  }
  if (L >= 3) for (const x of [X0 + 0.08, X1 - 0.08]) badgir(s, L, x, Y0 + 0.08, 0.045, z - 0.04, z + 0.26);
  // handelswaar op het plein
  const bale = (x, y, c) => s.box(x - 0.06, y - 0.045, 0, x + 0.06, y + 0.045, 0.08, K.mat.cloth(c, '#efe6cf'));
  bale(-0.75, 0.15, '#a8743f'); bale(-0.62, 0.15, '#8a5a8a'); K.sacks(s, -0.72, 0.36); pots(s, 0.2, 0.08, 3);
  K.barrel(s, 0.48, 0.05);
  K.fig(s, -0.3, 0.3, { body: '#7a5a2b', hat: '#efe6d2' });
  if (L >= 2) { K.crate(s, -0.85, 0.55, 0.06); bale(-0.68, 0.24, '#c0392b'); K.fig(s, 0.0, 0.42, { body: '#2e6a6a', hat: '#efe6d2', carry: 'gold' }); }
  if (L >= 3) { K.cart(s, 0.3, 0.84, 'crates'); }
  // het tapijtengilde: rekken met tapijten, en vanaf 3 grote tapijten aan de gevel, een weefgetouw en een karavaan
  rack(s, 0.72, 0.2, 0.42, 0.42, 0, '+x'); if (L >= 2) rack(s, 0.6, 0.52, 0.34, 0.38, 1, '+x'); if (L >= 3) { for (const [a, i] of [[X0 + 0.24, 2], [X1 - 0.24, 3]]) hung(s, '+y', Y1 + 0.012, a, 0.22, 0.3, H - 0.12, i); hung(s, '+x', X1, -0.55, 0.26, 0.28, H - 0.14, 0); K.camel(K.figXf(s, -0.3, 0.62), { team: C.turq, noRider: true }, 'idle', 0); }
  let flag = K.flagPole(s, X0 + 0.08, Y0 + 0.08, z, 0.4);
  if (L >= 4) { // pakhuis met een tongewelf rechts
    const wx0 = 0.46; const wx1 = 0.92; const wy0 = -0.92; const wy1 = -0.3; const wc = (wx0 + wx1) / 2; const r = (wx1 - wx0) / 2;
    body(s, st, 3, wx0, wy0, wx1, wy1, 0.0, 0.34, { noBand: true });
    s.hcyl('y', wc, 0.34, r + 0.01, wy0 - 0.01, wy1 + 0.01, pl(3, 0.34, 0.34 + r, C.white));
    adoor(s, 'y', wy1, wc - 0.07, 0.0, 0.14, 0.2, '#4a3220');
    banners(s, L, [[0.95, -0.1, 'x'], [-0.98, 0.6, 'y']]);
  }
  if (L >= 5) { // gouden weegschaal en lantaarns
    s.cyl(0.02, 0.16, 0.008, 0, 0.3, gold()); s.box(-0.08, 0.155, 0.29, 0.12, 0.165, 0.305, gold());
    for (const x of [-0.07, 0.11]) s.cyl(x, 0.16, 0.035, 0.18, 0.195, gold());
    for (const x of [xm - 0.35, xm + 0.35]) lantern(s, x, Y1 + 0.14);
  }
  if (top > z + 0.2) flag = K.flagPole(s, xm, yc, top + (L >= 2 ? 0.02 : -0.02), 0.28);
  return { flag };
}

// ---------- bouwloods: een loods, stapels leemstenen en een koepel in aanbouw in de steigers ----------
// 1 een rieten loods, de muren van de koepelzaal komen op; 2 de koepel half gemetseld, een hijsbalk; 3 een witte
// werkplaats met een iwan, tegels klaar om te leggen, een grote kraan met een gouden piek en een vaandel.
function lodge(s, st, L1) {
  const L0 = Math.min(3, L1); const L = L3(L0);
  K.ground(s, -0.98, -0.98, 0.98, 0.98, '#c4a878');
  const W = K.mat.wood(C.wood); const brick = K.mat.brick('#b89466');
  // loods / werkplaats achteraan links
  const x0 = -0.9; const x1 = -0.2; const y0 = -0.9; const y1 = -0.4;
  let flag = null;
  if (L0 >= 3) {
    s.box(x0 - 0.02, y0 - 0.02, 0, x1 + 0.02, y1 + 0.02, 0.05, K.mat.stone(C.base));
    body(s, st, L, x0, y0, x1, y1, 0.05, 0.5, { noSocle: true });
    const z = roofTop(s, L, x0, y0, x1, y1, 0.5, { gold: true });
    iwan(s, L, 'y', y1, -0.7, -0.44, 0.05, 0.56, { d: 0.03 });
    awin(s, 'x', x1, -0.72, 0.22, 0.07, 0.11);
    flag = K.flagPole(s, x0 + 0.08, y0 + 0.08, z, 0.42);
  } else {
    const h = L0 >= 2 ? 0.42 : 0.36;
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) s.box(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, h, W);
    s.box(x0, y0 - 0.02, 0, x1, y0 + 0.015, h * 0.7, brick);
    s.box(x0 - 0.05, y0 - 0.05, h, x1 + 0.05, y1 + 0.05, h + 0.035, K.mat.thatch());
    K.planks(s, -0.55, -0.62, L0 >= 2 ? 3 : 2);
  }
  // de koepelzaal in aanbouw
  const cx = 0.42; const cy = -0.42; const hw = 0.34;
  const wallH = L0 <= 1 ? 0.2 : 0.4;
  s.box(cx - hw - 0.02, cy - hw - 0.02, 0, cx + hw + 0.02, cy + hw + 0.02, 0.04, K.mat.stone(C.base));
  s.box(cx - hw, cy - hw, 0.04, cx + hw, cy + hw, wallH, L0 >= 3 ? pl(L, 0, wallH, C.white) : brick);
  niche(s, 'y', cy + hw, cx, 0.16, 0.04, Math.min(wallH - 0.06, 0.26));
  if (L0 >= 2) {
    s.cyl(cx, cy, hw * 0.9, wallH, wallH + 0.08, brick);
    const r = hw * 0.88; const zz = wallH + 0.08; const hh = L0 >= 3 ? 0.24 : 0.15;
    s.frustum(cx, cy, r, r * (L0 >= 3 ? 0.42 : 0.68), zz, zz + hh, L0 >= 3 ? tile(C.turq) : brick);
  }
  // steigers rondom
  const sh = L0 >= 2 ? 0.78 : 0.5; const sr = hw + 0.06;
  for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) s.box(cx + a * sr - 0.012, cy + b * sr - 0.012, 0, cx + a * sr + 0.012, cy + b * sr + 0.012, sh, W);
  for (const zz of L0 >= 2 ? [0.3, sh - 0.06] : [0.28]) {
    s.box(cx - sr - 0.02, cy + sr - 0.03, zz, cx + sr + 0.02, cy + sr + 0.03, zz + 0.02, K.mat.wood('#9a7448'));
    s.box(cx + sr - 0.03, cy - sr - 0.02, zz, cx + sr + 0.03, cy + sr + 0.02, zz + 0.02, K.mat.wood('#9a7448'));
  }
  s.cap([cx - sr, cy + sr + 0.25, 0], [cx - sr + 0.02, cy + sr, 0.3], 0.01, W); // ladder
  // materiaal: leemstenen, drogende stenen in rijen, stro, (3) tegels
  K.blocks(s, -0.62, 0.1, L0 >= 2 ? 6 : 4, '#c9a878'); K.blocks(s, -0.3, 0.32, 4, '#b89466');
  s.box(-0.9, 0.5, 0, -0.45, 0.88, 0.02, K.mat.brick('#cdb084')); // stenen te drogen in de zon
  s.box(0.1, 0.2, 0, 0.3, 0.36, 0.09, K.mat.hay());
  K.fig(s, 0.0, 0.0, { body: '#8b6a43', hat: '#efe6d2', weapon: 'tool', tool: 'hammer' }, 'work', 2);
  if (L0 >= 2) {
    K.hoist(s, cx + sr + 0.12, cy + 0.1, 0.9, 'crate', -1);
    K.fig(s, -0.2, 0.62, { body: '#6f7f4a', hat: '#efe6d2', weapon: 'tool', tool: 'pick' }, 'work', 5);
    K.cart(s, 0.5, 0.55, 'stone');
    pots(s, 0.85, 0.85, 2);
  }
  if (L0 >= 3) { // tegels klaar om te leggen, grote kraan met een gouden piek, vaandel
    for (const [x, y] of [[0.0, 0.75], [0.14, 0.75]]) { s.box(x - 0.055, y - 0.04, 0, x + 0.055, y + 0.04, 0.06, K.mat.wood('#9c6b3c')); s.box(x - 0.05, y - 0.035, 0.06, x + 0.05, y + 0.035, 0.075, tile(C.turq)); }
    const kx = -0.05; const ky = -0.2; const kh = 1.2;
    s.box(kx - 0.025, ky - 0.025, 0, kx + 0.025, ky + 0.025, kh, K.mat.wood('#5a3a1e'));
    for (const [ddx, ddy] of [[-0.1, 0], [0.1, 0], [0, -0.1], [0, 0.1]]) s.cap([kx + ddx, ky + ddy, 0], [kx, ky, 0.3], 0.01, W);
    s.cap([kx, ky, kh - 0.04], [cx, cy, kh + 0.1], 0.016, W);
    s.cap([cx, cy, kh + 0.09], [cx, cy, 0.85], 0.004, K.mat.plain('#c9b48a'));
    s.box(cx - 0.05, cy - 0.05, 0.75, cx + 0.05, cy + 0.05, 0.85, tile(C.turq));
    K.goldVane(s, kx, ky, kh);
    K.bannerCloth(s, 0.9, 0.3, 0.3, 0.26, C.turq);
    lantern(s, -0.15, -0.3);
  }
  return flag ? { flag } : {};
}

// ---------- adelshof: een paviljoen met een zuilenportiek (talar) voor een paleisje, een lange vijver ervoor ----------
// 1 leem met een portiek van vier houten zuilen en een vijver; 2 wit met tegels, twee rijen zuilen, ronde hoektorens met
// koepels, een iwan en fonteinen; 3 gouden kapitelen en dakrand, een turkooise koepel met goud, vaandels en lantaarns.
function court(s, st, L1) {
  const L0 = Math.min(3, L1); const L = L3(L0);
  const X0 = -0.86; const X1 = 0.5; const Y0 = -0.9; const Y1 = -0.3; const H = [0, 0.58, 0.68, 0.74][L0];
  K.ground(s, -0.98, -0.98, 0.98, 0.98, '#d2c19a');
  K.paving(s, -0.86, Y1, 0.5, 0.06, L0 >= 2 ? '#e4dac4' : '#d6c49c');
  s.box(X0 - 0.03, Y0 - 0.03, 0, X1 + 0.03, Y1 + 0.03, 0.06, K.mat.stone(C.base));
  body(s, st, L, X0, Y0, X1, Y1, 0.06, H, { noSocle: true });
  const z = roofTop(s, L, X0, Y0, X1, Y1, H, { gold: true });
  // talar: een plat dak op slanke houten zuilen voor de gevel, met een iwan erachter
  const tx0 = -0.7; const tx1 = 0.3; const ty = 0.02; const th = H + 0.04;
  iwan(s, L, 'y', Y1, -0.34, -0.06, 0.06, H + 0.02, { d: 0.02 });
  const rows = L0 >= 2 ? [ty, (ty + Y1) / 2] : [ty];
  const nc = L0 >= 2 ? 6 : 4; const cm = K.mat.wood('#7a5129');
  for (const y of rows) for (let i = 0; i < nc; i++) {
    const x = tx0 + 0.03 + ((tx1 - tx0 - 0.06) * i) / (nc - 1);
    if (y !== ty && i > 0 && i < nc - 1) continue;
    s.cyl(x, y, 0.022, 0.06, th - 0.04, cm);
    s.box(x - 0.035, y - 0.035, th - 0.045, x + 0.035, y + 0.035, th - 0.01, L0 >= 3 ? gold() : K.mat.wood('#5a3a1e'));
  }
  s.box(tx0 - 0.03, Y1, th - 0.01, tx1 + 0.03, ty + 0.05, th + 0.04, K.mat.wood('#6b4523'));
  s.box(tx0 - 0.035, ty + 0.045, th - 0.005, tx1 + 0.035, ty + 0.055, th + 0.035, L0 >= 3 ? gold() : L0 >= 2 ? tile(C.turq) : K.mat.wood('#8a5f33'));
  for (const a of [0.36]) awin(s, 'y', Y1, a, 0.28, 0.07, 0.14);
  for (const a of [-0.78, -0.5]) { awin(s, 'x', X1, a, 0.2, 0.07, 0.13); if (L0 >= 2) awin(s, 'x', X1, a, 0.44, 0.07, 0.12); }
  // vijver met cipressen langs de randen
  const px0 = -0.4; const px1 = -0.04;
  s.box(px0 - 0.03, 0.14, 0, px1 + 0.03, 0.94, 0.04, K.mat.stone(C.base));
  s.box(px0, 0.17, 0.02, px1, 0.91, 0.045, K.mat.plain('#3d7fae'));
  for (const y of L0 >= 2 ? [0.3, 0.6, 0.9] : [0.4, 0.85]) { cypress(s, px0 - 0.14, y, 0.5); cypress(s, px1 + 0.14, y, 0.5); }
  let flag; let glow = null;
  if (L0 >= 2) { // fonteintjes in de vijver, bloemperken, ronde hoektorens met koepels
    for (const y of [0.35, 0.65]) { s.cyl((px0 + px1) / 2, y, 0.03, 0.04, 0.07, K.mat.stone('#e6dcc6')); s.cyl((px0 + px1) / 2, y, 0.008, 0.07, 0.16, K.mat.plain('#bfe0f2')); }
    for (const [a0, b0, a1, b1] of [[0.3, 0.3, 0.9, 0.55], [0.3, 0.68, 0.9, 0.93], [-0.94, 0.3, -0.7, 0.93]]) {
      s.box(a0, b0, 0, a1, b1, 0.03, K.mat.stone(C.base));
      s.box(a0 + 0.02, b0 + 0.02, 0.0, a1 - 0.02, b1 - 0.02, 0.05, M.foliage('#4f7a34', '#c8453c'));
    }
    for (const [x, y] of [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]]) {
      const tH = H + 0.22;
      s.cyl(x, y, 0.1, 0, tH, pl(L, 0, tH, C.white));
      s.cyl(x, y, 0.103, tH - 0.1, tH - 0.075, tile(C.blue));
      const t = pdome(s, L, x, y, 0.1, tH, { k: 0.9 });
      if (x === X1 && y === Y0) flag = K.flagPole(s, x, y, t - 0.02, 0.32);
    }
  } else {
    badgir(s, L, X1 - 0.1, Y0 + 0.1, 0.05, z - 0.04, z + 0.3);
    pdome(s, 1, -0.2, -0.6, 0.18, z - 0.03, { k: 0.75 });
    flag = K.flagPole(s, X0 + 0.08, Y0 + 0.08, z, 0.4);
  }
  K.fig(s, 0.15, 0.25, { body: '#7a2b2b', look: 'noble', team: C.turq });
  if (L0 >= 2) K.fig(s, -0.62, 0.2, { body: '#2e6a6a', helmet: '#8e959f', weapon: 'spear', armor: true, team: C.turq });
  if (L0 >= 3) { // grote turkooise koepel met goud, vaandels, lantaarns
    const t = pdome(s, L, -0.2, -0.6, 0.24, z - 0.04, { drum: 0.1, k: 1.0 });
    glow = [-0.2, -0.6, t - 0.06];
    banners(s, L, [[0.95, -0.2, 'x'], [-0.98, 0.15, 'y']]);
    for (const x of [px0 - 0.06, px1 + 0.06]) lantern(s, x, 0.1);
    K.wallBanner(s, 'y', Y1, -0.62, 0.07, 0.2, H - 0.06, C.turq, '#d4a017');
  }
  return glow ? { flag, glow } : { flag };
}

// ---------- kathedraal: een grote vuurtempel als een vrijdagmoskee, vier iwans rond een grote turkooise koepel ----------
// Ontworpen op -1..1 (wordt 1,5x geschaald). 1 een chahartaq: een kubus met vier bogen en een witte koepel, een vuuraltaar
// ervoor; 2 vier iwans, een grote turkooise koepel op een trommel, twee minaretten en een omheining; 3 een grotere koepel
// met goud, vier minaretten, gouden banden, vuurschalen langs de weg, een vijver, vaandels.
function cathedral(s, st, L1) {
  const L0 = Math.min(3, L1); const L = L3(L0);
  const cx = 0; const cy = -0.12;
  const A = [0, 0.34, 0.44, 0.48][L0]; const H = [0, 0.5, 0.58, 0.62][L0];
  K.paving(s, -0.99, -0.99, 0.99, 0.99, L0 >= 2 ? '#e2d8c2' : '#d6c49c');
  const x0 = cx - A; const x1 = cx + A; const y0 = cy - A; const y1 = cy + A;
  s.box(x0 - 0.06, y0 - 0.06, 0, x1 + 0.06, y1 + 0.06, 0.06, K.mat.stone(C.base));
  body(s, st, L, x0, y0, x1, y1, 0.06, H, { noSocle: true, blank: true });
  const z = roofTop(s, L, x0, y0, x1, y1, H, { gold: true });
  // vier iwans (de voorste het hoogst), op 1 vier bogen
  if (L0 <= 1) {
    niche(s, 'y', y1, cx, 0.3, 0.06, H - 0.2); niche(s, 'x', x1, cy, 0.3, 0.06, H - 0.2);
    niche(s, 'y', y0, cx, 0.3, 0.06, H - 0.2, -1); niche(s, 'x', x0, cy, 0.3, 0.06, H - 0.2, -1);
  } else {
    const fw = 0.24; const zf = H + (L0 >= 3 ? 0.42 : 0.34);
    iwan(s, L, 'y', y1, cx - fw, cx + fw, 0.06, zf, { d: 0.1 });
    iwan(s, L, 'x', x1, cy - 0.17, cy + 0.17, 0.06, H + 0.14, { d: 0.06 });
    iwan(s, L, 'y', y0, cx - 0.17, cx + 0.17, 0.06, H + 0.14, { d: 0.06, sg: -1 });
    iwan(s, L, 'x', x0, cy - 0.17, cy + 0.17, 0.06, H + 0.14, { d: 0.06, sg: -1 });
    for (const a of [cx - 0.36, cx + 0.3]) awin(s, 'y', y1, a, 0.22, 0.07, 0.14);
    for (const a of [cy - 0.36, cy + 0.3]) awin(s, 'x', x1, a, 0.22, 0.07, 0.14);
  }
  // grote koepel op een trommel
  const R = [0, 0.26, 0.34, 0.38][L0];
  const top = pdome(s, L, cx, cy, R, z - 0.04, { drum: L0 >= 2 ? 0.18 : 0.06, k: L0 >= 2 ? 1.08 : 0.85 });
  if (L0 >= 2) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pdome(s, L, cx + a * (A - 0.1), cy + b * (A - 0.1), 0.08, z - 0.03, { k: 0.85 });
  // vuuraltaar voor de poort: een stenen sokkel met een vuurschaal
  const fy = y1 + (L0 >= 2 ? 0.36 : 0.28);
  s.box(cx - 0.08, fy - 0.08, 0, cx + 0.08, fy + 0.08, 0.06, K.mat.stone('#cfc6b4'));
  s.box(cx - 0.05, fy - 0.05, 0.06, cx + 0.05, fy + 0.05, 0.22, K.mat.stone('#d8d0c0'));
  s.cyl(cx, fy, 0.08, 0.22, 0.26, L0 >= 3 ? gold() : K.mat.metal('#5a4a3a'));
  s.cone(cx, fy, 0.06, 0.26, 0.38, K.mat.plain('#ff9a2a'));
  const glow = [cx, fy, 0.32];
  if (L0 >= 2) { // omheining met poortjes, twee minaretten bij de poort
    const wm = pl(L, 0, 0.24, C.white); const E = 0.96;
    for (const [a0, b0, a1, b1] of [[-E, -E, E, -E + 0.04], [-E, -E, -E + 0.04, E], [E - 0.04, -E, E, E], [-E, E - 0.04, -0.22, E], [0.22, E - 0.04, E, E]]) s.box(a0, b0, 0, a1, b1, 0.22, wm);
    for (const x of [-0.22, 0.22]) { s.box(x - 0.05, E - 0.06, 0, x + 0.05, E + 0.02, 0.34, wm); s.ell(x, E - 0.02, 0.34, 0.04, 0.04, 0.05, K.mat.glaze(C.dome, x, E)); }
    for (const x of [cx - 0.33, cx + 0.33]) minaret(s, L, x, y1 + 0.08, L0 >= 3 ? 1.45 : 1.25, 0.06);
    for (const x of [-0.72, 0.72]) cypress(s, x, 0.78, 0.5);
  } else {
    for (const [x, y] of [[-0.75, 0.6], [0.75, 0.6], [0.75, -0.7]]) cypress(s, x, y, 0.5);
    K.blocks(s, 0.6, 0.3, 4, '#d8cbb0');
  }
  if (L0 >= 3) { // vier minaretten, gouden band, vuurschalen langs de weg, een vijver, vaandels
    for (const [x, y] of [[x0 - 0.12, y0 - 0.12], [x1 + 0.12, y0 - 0.12]]) minaret(s, L, x, y, 1.25, 0.055);
    s.box(x0 - 0.006, y0 - 0.006, H - 0.16, x1 + 0.006, y1 + 0.006, H - 0.14, gold());
    for (const [x, y] of [[-0.18, 0.86], [0.18, 0.86], [x1 + 0.2, 0.2]]) K.brazier(s, x, y);
    s.box(0.42, 0.5, 0, 0.86, 0.82, 0.035, K.mat.stone(C.base)); s.box(0.45, 0.53, 0.02, 0.83, 0.79, 0.04, K.mat.plain('#3d7fae'));
    banners(s, L, [[-0.98, 0.3, 'y'], [0.98, -0.5, 'x']]);
    for (const x of [-0.5, -0.32]) lantern(s, x, 0.86);
  }
  K.goldVane(s, cx, cy, top - 0.02, 0.1);
  return { glow };
}


// ---------- nog twee soorten huizen ----------
// Soort 1: een paviljoen in een tuin (talar): een houten zuilenhal voor een iwan, een lange vijver en cipressen; 1 een leemhuis met een zeil;
// 3 vier zuilen; 4 zijkamers met bovenramen van gekleurd glas; 5 zes zuilen, een verguld plafond.
function orsi(s, f, c, a, z, w = 0.08, h = 0.13) { pane(s, f, c, a - w / 2 - 0.01, a + w / 2 + 0.01, z - 0.01, z + h + 0.01, K.mat.wood('#6b4523'), 0.008); pane(s, f, c, a - w / 2, a + w / 2, z, z + h, { k: 'win', lat: 2, frame: K.rgb('#a8783e') }, 0.012); const q = w / 4; ['#c23a2a', '#2a6fb0', '#e0a62a', '#2a8a5a'].forEach((cc, i) => pane(s, f, c, a - w / 2 + i * q + 0.003, a - w / 2 + (i + 1) * q - 0.003, z + h * 0.68, z + h - 0.006, K.mat.plain(cc), 0.015)); }
function pool(s, x0, y0, x1, y1) { s.box(x0, y0, 0, x1, y1, 0.035, K.mat.stone('#dccaa6')); s.box(x0 + 0.02, y0 + 0.02, 0.02, x1 - 0.02, y1 - 0.02, 0.038, { k: 'water', c: K.rgb('#1f6f86') }); }
function talar(s, L) {
  const g = L >= 5; const A = {}; K.ground(s, -0.47, -0.47, 0.47, 0.47, L >= 3 ? '#8fa05a' : '#cbb184'); const wm = pl(L, 0, 0.6, WALL[L]);
  if (L === 1) { s.box(-0.36, -0.36, 0, 0.3, -0.04, 0.32, wm); s.box(-0.375, -0.375, 0.32, 0.315, -0.025, 0.35, wm); adoor(s, 'y', -0.04, -0.1, 0, 0.1, 0.17); pane(s, '+y', -0.04, 0.1, 0.17, 0.12, 0.2, { k: 'win', lat: 2, frame: K.rgb('#8a6238') }); for (const f of ['+x', '-x']) pane(s, f, f === '+x' ? 0.3 : -0.36, -0.24, -0.16, 0.12, 0.2, { k: 'win', lat: 2, frame: K.rgb('#8a6238') }); pane(s, '-y', -0.36, -0.08, 0.0, 0.12, 0.2, { k: 'win', lat: 2, frame: K.rgb('#8a6238') }); for (const x of [-0.3, 0.24]) s.cyl(x, 0.22, 0.012, 0, 0.26, K.mat.wood(C.wood)); s.poly([[0, 0.3, 1, 0.33 - 0.012], [0, -0.3, -1, -(0.315 - 0.012)], [-1, 0, 0, 0.34], [1, 0, 0, 0.28], [0, -1, 0, 0.04], [0, 1, 0, 0.25]], [-0.34, -0.04, 0.22, 0.28, 0.25, 0.34], K.mat.cloth('#e6d6b0', '#b8553a', false)); pots(s, 0.36, 0.1, 3); pool(s, -0.14, 0.32, 0.14, 0.44); A.smoke = [-0.2, -0.2, 0.36]; return A; }
  const w = L >= 4 ? 0.42 : 0.34; const y0 = -0.42; const yw = -0.14; const y1 = 0.08; const zb = 0.08; const h = zb + (L === 2 ? 0.34 : 0.42); s.box(-w - 0.03, y0 - 0.03, 0, w + 0.03, y1 + 0.04, zb, K.mat.stone(C.base)); s.box(-0.07, y1 + 0.04, 0, 0.07, y1 + 0.1, zb * 0.5, K.mat.stone(C.base)); s.box(-w, y0, zb, w, yw, h, wm); if (L >= 3) s.box(-w - 0.004, y0 - 0.004, zb, w + 0.004, yw + 0.004, zb + 0.07, tile(C.turq));
  // iwan in het midden, ramen ernaast en rondom
  pane(s, '+y', yw, -0.13, 0.13, zb, h - 0.05, { k: 'door', sh: 1, c: K.rgb('#1f3550'), wc: K.rgb(L >= 3 ? '#1f9a9a' : '#c9b48a'), wg: L >= 3, frame: K.rgb(g ? '#d4a017' : '#f4efe4') }, 0.012); pane(s, '+y', yw, -0.05, 0.05, zb, zb + 0.2, K.mat.door('#6b4523'), 0.018); const ox = (f, c, a, z = zb + 0.12) => (L >= 3 ? orsi(s, f, c, a, z) : awin(s, f[1], f[0] === '-' ? c - 0.008 : c, a - 0.035, z, 0.07, 0.1)); for (const a of [-w + 0.1, w - 0.1]) ox('+y', yw, a); ox('+x', w, (y0 + yw) / 2); ox('-x', -w, (y0 + yw) / 2); for (const a of [-0.24, 0, 0.24]) ox('-y', y0, a);
  // zuilen van cipressenhout en een breed plat dak
  const n = L === 2 ? 2 : L >= 5 ? 6 : 4; for (let i = 0; i < n; i++) { const x = -w + 0.04 + ((2 * w - 0.08) * i) / (n - 1); s.box(x - 0.026, y1 - 0.026, zb, x + 0.026, y1 + 0.026, zb + 0.03, K.mat.stone('#e6d8bb')); s.frustum(x, y1, 0.017, 0.013, zb + 0.03, h - 0.045, K.mat.wood(g ? '#a87832' : '#9a6a3e')); s.frustum(x, y1, 0.013, 0.036, h - 0.05, h - 0.012, g ? gold() : K.mat.wood('#8a5a34'), null, true); } s.box(-w - 0.05, y0 - 0.05, h - 0.012, w + 0.05, y1 + 0.09, h + 0.02, g ? { k: 'gold', c: K.rgb('#d9a83a') } : K.mat.wood('#7a4a28')); s.box(-w - 0.055, y0 - 0.055, h + 0.004, w + 0.055, y1 + 0.095, h + 0.045, L >= 3 ? { k: 'frieze', pat: 'star', z0: h + 0.004, z1: h + 0.045, n: 22, c: K.rgb('#2a64a8'), c2: K.rgb('#f0e6cc'), c3: K.rgb('#d4a017'), re: 0.2, gl: 1 } : K.mat.wood('#8a5a34')); s.box(-w - 0.04, y0 - 0.04, h + 0.045, w + 0.04, y1 + 0.08, h + 0.055, { k: 'stone', c: K.rgb('#cbb58e'), row: 0.09, bw: 0.1 }); let top = h + 0.055;
  if (L >= 4) { const q = 0.17; s.box(-q, y0 + 0.02, top, q, yw + 0.02, top + 0.16, wm); for (const a of [-0.08, 0.08]) { orsi(s, '+y', yw + 0.02, a, top + 0.035, 0.09, 0.09); orsi(s, '-y', y0 + 0.02, a, top + 0.035, 0.09, 0.09); } orsi(s, '+x', q, (y0 + yw) / 2, top + 0.035, 0.09, 0.09); orsi(s, '-x', -q, (y0 + yw) / 2, top + 0.035, 0.09, 0.09); s.hip(-q - 0.05, y0 - 0.03, q + 0.05, yw + 0.07, top + 0.16, 0.1, { k: 'kawara', c: K.rgb('#1c7f80'), tw: 0.036, rh: 0.05, gl: 1 }, 0.02); top += 0.26; if (g) { s.ell(0, -0.27, top + 0.01, 0.018, 0.018, 0.03, gold()); A.glow = [0, -0.27, top + 0.03]; } } else { badgir(s, L, w - 0.1, y0 + 0.1, 0.045, h + 0.05, h + 0.27); }
  // tuin met een lange vijver, perken en cipressen
  pool(s, -0.07, 0.2, 0.07, 0.46); if (L >= 3) for (const sx of [-1, 1]) { for (let i = 0; i < 3; i++) s.box(sx > 0 ? 0.12 : -0.3, 0.21 + i * 0.09, 0, sx > 0 ? 0.3 : -0.12, 0.27 + i * 0.09, 0.03, M.foliage(['#c84a3a', '#5f9238', '#e0b23a'][i])); cypress(s, sx * 0.39, 0.22, 0.46); cypress(s, sx * 0.39, 0.42, 0.42); } else { cypress(s, -0.32, 0.32, 0.44); s.cap([0.3, 0.3, 0], [0.3, 0.3, 0.12], 0.012, K.mat.wood('#5a3a1e')); s.ell(0.3, 0.3, 0.18, 0.08, 0.08, 0.075, M.foliage('#4f7a34', '#c8453c')); } if (g) for (const x of [-0.14, 0.14]) lantern(s, x, 0.17); A.smoke = [-w + 0.1, -0.3, h + 0.07]; return A;
}
// Soort 2: koepelhuizen zoals in Yazd: 1 een kamer met een tongewelf; 2 vier lemen koepels; 3 een waterkelder met een hoge windtoren;
// 4 twee torens; 5 turkooise koepels met goud.
function domeHouse(s, L) {
  const g = L >= 5; const A = {}; K.ground(s, -0.46, -0.46, 0.46, 0.46, '#cbb184'); const c = L <= 2 ? '#cfae7c' : L <= 4 ? '#e2cfa6' : '#efe4ca'; const wm = K.mat.plaster(c, 0, 0.8); const dm = (x, y, r, z, k = 0.72) => { const t = g; s.cyl(x, y, r * 1.02, z - 0.02, z + 0.02, wm); s.ell(x, y, z + 0.015, r, r, r * k, t ? K.mat.glaze(C.dome, x, y) : wm, z + 0.015); if (t) s.ell(x, y, z + 0.02 + r * k, 0.012, 0.012, 0.02, gold()); else s.cyl(x, y, r * 0.2, z + r * k - 0.012, z + r * k + 0.022, K.mat.plain('#4a3a28')); };
  const lat = { k: 'win', lat: 2, frame: K.rgb('#8a6238') };
  if (L === 1) { s.box(-0.32, -0.34, 0, 0.2, 0.06, 0.2, wm); s.hcyl('x', -0.14, 0.2, 0.2, -0.32, 0.2, wm); pane(s, '+x', 0.2, -0.2, -0.08, 0, 0.17, K.mat.door('#5a3a1e')); pane(s, '+y', 0.06, -0.1, -0.03, 0.09, 0.16, lat); pane(s, '-y', -0.34, -0.1, -0.03, 0.09, 0.16, lat); pane(s, '-x', -0.32, -0.18, -0.1, 0.1, 0.18, lat); s.box(-0.36, 0.06, 0, -0.14, 0.3, 0.17, wm); dm(-0.25, 0.18, 0.1, 0.17); pane(s, '+y', 0.3, -0.29, -0.21, 0, 0.12, K.mat.door('#5a3a1e')); pots(s, 0.3, 0.2, 3); s.box(0.06, 0.32, 0, 0.36, 0.35, 0.1, wm); A.smoke = [-0.05, -0.14, 0.42]; return A; }
  const E = 0.38; const h = 0.27; const x1 = L >= 3 ? 0.2 : 0.32; const cells = []; const nx = 2; s.box(-0.42, -E, 0, x1, 0.18, h, wm); s.box(-0.43, -E - 0.01, h, x1 + 0.01, 0.19, h + 0.02, wm); for (let i = 0; i < nx; i++) for (let j = 0; j < 2; j++) cells.push([-0.42 + ((i + 0.5) * (x1 + 0.42)) / nx, -E + (j + 0.5) * 0.28]); cells.forEach(([x, y]) => dm(x, y, 0.12, h + 0.02)); if (L >= 3) for (const z of [h - 0.06]) s.box(-0.424, -E - 0.004, z, x1 + 0.004, 0.184, z + 0.03, g ? tile(C.blue) : K.mat.plain('#b8925c'));
  pane(s, '+y', 0.18, -0.2, -0.04, 0, 0.23, { k: 'door', sh: 1, c: K.rgb('#5a3a1e'), wc: K.rgb(L >= 3 ? '#1f9a9a' : c), wg: L >= 3, frame: K.rgb('#f4efe4') }); for (const a of [-0.34, 0.08]) pane(s, '+y', 0.18, a - 0.035, a + 0.035, 0.1, 0.18, lat); for (const a of [-0.26, 0.02]) { pane(s, '+x', x1, a - 0.035, a + 0.035, 0.1, 0.18, lat); pane(s, '-x', -0.42, a - 0.035, a + 0.035, 0.1, 0.18, lat); } for (const a of [-0.28, 0.02]) pane(s, '-y', -E, a - 0.035, a + 0.035, 0.1, 0.18, lat);
  if (L === 2) { badgir(s, 2, 0.24, -0.3, 0.05, h, h + 0.32); pots(s, 0.3, 0.3, 3); s.box(-0.44, 0.38, 0, 0.1, 0.41, 0.12, wm); } else { // waterkelder (ab anbar): grote platte koepel, trap omlaag en windtorens
    const cx = 0.3; const cy = 0.28; s.cyl(cx, cy, 0.165, 0, 0.08, wm); s.ell(cx, cy, 0.08, 0.165, 0.165, 0.15, g ? K.mat.glaze('#2a8fa8', cx, cy) : wm, 0.08); s.ell(cx, cy, 0.24, 0.014, 0.014, 0.02, g ? gold() : K.mat.plain('#8a6a42')); s.box(-0.02, 0.24, 0, 0.13, 0.36, 0.14, wm); pane(s, '+y', 0.36, 0.01, 0.1, 0, 0.12, { k: 'door', sh: 1, c: K.rgb('#1f1812'), wc: K.rgb(c), frame: K.rgb('#1f9a9a') }); badgir(s, L, 0.34, -0.02, 0.065, 0, 0.82); s.box(0.275, -0.085, 0.45, 0.405, 0.045, 0.475, tile(C.turq)); if (L >= 4) { badgir(s, L, 0.34, -0.3, 0.05, 0, 0.66); badgir(s, L, -0.36, -0.32, 0.045, h, h + 0.3); s.box(-0.45, 0.36, 0, -0.1, 0.4, 0.13, wm); cypress(s, -0.38, 0.28, 0.42); K.wallBanner(s, 'y', 0.18, 0.09, 0.07, 0.03, 0.09, C.turq, '#d4a017'); } else pots(s, -0.34, 0.3, 3); if (g) { lantern(s, -0.22, 0.34); A.glow = [cells[3][0], cells[3][1], h + 0.14]; } } A.smoke = [cells[0][0], cells[0][1], h + 0.12]; return A;
}

// beelden en losse spullen rekken niet uit als het gelijkvloers hoger wordt (storey.js)
pots = solid(pots);

export const PERSIA = { house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, monument, tc, harbor, mill, academy, guild, lodge, court, cathedral };
