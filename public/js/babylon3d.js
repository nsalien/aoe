// Babyloniërs: leemsteen met nissen en getrapte kantelen, blauw geglazuurde banden met gouden rozetten en leeuwen,
// gewelfde daken, de blauwe Isjtarpoort, de ziggoerat (stadscentrum vanaf IJzer) en de Hangende Tuinen (monument).
// Niveaus: 1 riet en leem, klein; 2 groter op een voet, een bovenkamer; 3 blauwe band met rozetten en nissen;
// 4 een aanbouw (gewelf) opzij of vooraan, vaandels; 5 goud op de kantelen, leeuwen en vuurschalen.
import { K, M, batter, stepCrenels, plant, hull, pane, lamassu, shore } from './civkit.js';
import { solid } from './storey.js';

const C = { mud: '#b9935f', mud2: '#c9a46c', foot: '#9c7a4c', dark: '#8d6c44', blue: '#2c5fae', glaze: '#2f62b4', jar: '#a85a32' };
const mud = (c = C.mud) => M.mud(c);
const blueBrick = () => M.mud('#2d5fb0'); // blauw geglazuurde baksteen (Isjtarpoort)
const plain = (c, shiny) => K.mat.plain(c, shiny);
const crenM = (L, c = C.mud2) => (L >= 5 ? K.mat.gold() : mud(c));

// ---------- hulpstukken ----------
const block = (s, x0, y0, x1, y1, z0, z1, c = C.mud) => s.box(x0, y0, z0, x1, y1, z1, mud(c));
// getrapte kantelen; op 5 van goud
function crenels(s, x0, y0, x1, y1, z, L, c = C.mud2, w = 0.07) { stepCrenels(s, x0, y0, x1, y1, z, crenM(L, c), w, w, w * 0.75); }
// blauwe band rondom (iets uitstekend)
function band(s, x0, y0, x1, y1, z, h = 0.04) {
  s.box(x0 - 0.007, y0 - 0.007, z, x1 + 0.007, y1 + 0.007, z + h, K.mat.glaze(C.glaze, (x0 + x1) / 2, (y0 + y1) / 2));
}
// rozetten op de band: n per kant, op alle vier de kanten
function rosettes(s, x0, y0, x1, y1, z, n, L) {
  const m = L >= 5 ? K.mat.gold() : plain('#f0d27a'); const r = 0.013;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t;
    s.ell(x, y1 + 0.009, z, r, 0.005, r, m); s.ell(x, y0 - 0.009, z, r, 0.005, r, m);
    s.ell(x1 + 0.009, y, z, 0.005, r, r, m); s.ell(x0 - 0.009, y, z, 0.005, r, r, m);
  }
}
// leeuw in laag reliëf (lijf en kop) op een gevel; face 'y' op y = c (sg = buitenkant), dir = looprichting
function lion(s, face, c, a, z, sg, dir, L, k = 1) {
  const m = L >= 5 ? K.mat.gold() : plain('#e8c25a'); const d = 0.006;
  if (face === 'y') { s.ell(a, c + sg * d, z, 0.045 * k, 0.006, 0.018 * k, m); s.ell(a + dir * 0.045 * k, c + sg * d, z + 0.014 * k, 0.017 * k, 0.007, 0.017 * k, m); }
  else { s.ell(c + sg * d, a, z, 0.006, 0.045 * k, 0.018 * k, m); s.ell(c + sg * d, a + dir * 0.045 * k, z + 0.014 * k, 0.007, 0.017 * k, 0.017 * k, m); }
}
// nissen: smalle, donkerdere verticale stroken op elke kant (n per kant)
function niches(s, x0, y0, x1, y1, z0, z1, n, c = C.dark) {
  const m = mud(c); const w = 0.016;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t;
    s.box(x - w, y1, z0, x + w, y1 + 0.006, z1, m); s.box(x - w, y0 - 0.006, z0, x + w, y0, z1, m);
    s.box(x1, y - w, z0, x1 + 0.006, y + w, z1, m); s.box(x0 - 0.006, y - w, z0, x0, y + w, z1, m);
  }
}
// deur met een blauwe omlijsting (vanaf niveau 2) op face 'y' (y = c) of 'x' (x = c); arch = met een ronde boog
function door(s, face, c, a0, a1, z0, z1, L, arch = false) {
  if (L >= 2) s.win(face, c, a0 - 0.018, a1 + 0.018, z0, z1 + (arch ? (a1 - a0) / 2 : 0) + 0.02, plain(C.blue), 0.008);
  s.win(face, c, a0, a1, z0, z1, K.mat.door('#3a2616'), 0.012);
  if (arch) s.hcyl(face, (a0 + a1) / 2, z1, (a1 - a0) / 2, c - 0.004, c + 0.012, K.mat.door('#3a2616'));
}
// venstertje (een lichtpunt 's nachts)
const win = (s, face, c, a, z, w = 0.05, h = 0.08) => s.win(face, c, a - w / 2, a + w / 2, z, z + h);
// een venster midden op elke kant van een blok, behalve de kanten in skip ('y+', 'x+', 'y-', 'x-')
function windows(s, x0, y0, x1, y1, z, skip = '', w = 0.05, h = 0.08) {
  const mx = (x0 + x1) / 2; const my = (y0 + y1) / 2;
  if (!skip.includes('y+')) win(s, 'y', y1, mx, z, w, h);
  if (!skip.includes('x+')) win(s, 'x', x1, my, z, w, h);
  if (!skip.includes('y-')) win(s, 'y', y0 - 0.008, mx, z, w, h);
  if (!skip.includes('x-')) win(s, 'x', x0 - 0.008, my, z, w, h);
}
// gewelfd dak: een liggende cilinder op een blok (de onderste helft zit in de muur)
function vault(s, ax, x0, y0, x1, y1, z, m = mud(C.mud2)) {
  if (ax === 'x') s.hcyl('x', (y0 + y1) / 2, z, (y1 - y0) / 2, x0, x1, m);
  else s.hcyl('y', (x0 + x1) / 2, z, (x1 - x0) / 2, y0, y1, m);
}
const jar = solid((s, x, y, z = 0, k = 1) => { s.ell(x, y, z + 0.045 * k, 0.035 * k, 0.035 * k, 0.045 * k, plain(C.jar)); s.cyl(x, y, 0.014 * k, z + 0.08 * k, z + 0.1 * k, plain('#8e4a28')); });
// palm op hoogte z0 (op een dak of terras)
const palm = (s, x, y, z0, h = 0.42) => plant.palm(s, x, y, h, z0);
// vuurschaal op een voet; geeft de plaats van het vuur
function brazier(s, x, y, z = 0, h = 0.22) {
  s.cyl(x, y, 0.02, z, z + h, K.mat.metal('#3a3c40'));
  s.cyl(x, y, 0.05, z + h, z + h + 0.04, K.mat.gold());
  s.ell(x, y, z + h + 0.08, 0.035, 0.035, 0.06, plain('#ff9d2e', true));
  return [x, y, z + h + 0.08];
}
// zonnedak op palen (riet; vanaf 3 gestreepte stof)
function awning(s, x0, y0, x1, y1, h, L) {
  const pm = K.mat.wood('#6b4523');
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) s.box(x - 0.014, y - 0.014, 0, x + 0.014, y + 0.014, h, pm);
  s.box(x0 - 0.03, y0 - 0.03, h, x1 + 0.03, y1 + 0.03, h + 0.025, L >= 3 ? K.mat.cloth('#e6d3a3', '#c9a56a') : K.mat.hay());
}
const flag = (s, x, y, z, h = 0.35) => K.flagPole(s, x, y, z, h);
const yard = (s, x0, y0, x1, y1, c = '#c9ad78') => K.ground(s, x0, y0, x1, y1, c);

// Isjtarpoort: twee blauwe torens met getrapte kantelen en een boog ertussen; de opening kijkt naar +y.
// cx = midden, y = voorkant, w = halve breedte, h = hoogte van de torens, d = diepte
function ishtar(s, cx, y, w, h, d, L, m = blueBrick()) {
  const tw = w * 0.42; const cm = L >= 5 ? K.mat.gold() : plain('#e8c25a');
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? cx - w : cx + w - tw; const x1 = x0 + tw;
    s.box(x0, y - d, 0, x1, y, h, m);
    stepCrenels(s, x0, y - d, x1, y, h, cm, 0.045, 0.05, 0.03);
    lion(s, 'y', y, (x0 + x1) / 2, h * 0.42, 1, -sx, L, 0.75);
    s.ell((x0 + x1) / 2, y + 0.006, h * 0.7, 0.013, 0.005, 0.013, K.mat.gold());
  }
  const gx0 = cx - w + tw; const gx1 = cx + w - tw; const r = (gx1 - gx0) / 2; const za = h * 0.6 - r;
  s.box(gx0, y - d * 0.85, h * 0.6, gx1, y - 0.01, h * 0.84, m);
  stepCrenels(s, gx0, y - d * 0.85, gx1, y - 0.01, h * 0.84, cm, 0.04, 0.045, 0.03);
  s.box(gx0, y - d * 0.85, 0, gx1, y - 0.01, za, plain('#1c1712'));
  s.hcyl('y', cx, za, r, y - d * 0.85, y - 0.01, plain('#1c1712'));
  s.box(gx0 - 0.01, y - 0.012, h * 0.6 - 0.012, gx1 + 0.01, y - 0.004, h * 0.6, K.mat.gold());
}

// ---------- gebouwen ----------

// Huis: 1 klein leemhuisje met een rieten mat; 2 groter op een voet met een bovenkamer; 3 blauwe band met rozetten,
// nissen en een palm in een bak op het dak; 4 een gewelfde voorraadkamer opzij; 5 goud op de kantelen, leeuwen, lantaarns.
function house(s, st, L, v = 0) {
  if (v === 1) return mudhif(s, L);
  if (v === 2) return courtHouse(s, L);
  const c = K.tint(C.mud, v === 1 ? -0.06 : v === 2 ? 0.05 : 0);
  const W = [0, 0.25, 0.3, 0.33, 0.31, 0.31][L]; const D = [0, 0.21, 0.26, 0.3, 0.29, 0.29][L];
  const H = [0, 0.34, 0.4, 0.48, 0.48, 0.5][L];
  const ox = L >= 4 ? -0.12 : 0; const oy = L >= 4 ? -0.08 : 0;
  const x0 = ox - W; const x1 = ox + W; const y0 = oy - D; const y1 = oy + D;
  const z0 = L >= 2 ? 0.05 : 0;
  if (L >= 2) block(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, 0, z0, C.foot);
  block(s, x0, y0, x1, y1, z0, H, c);
  crenels(s, x0, y0, x1, y1, H, L, C.mud2, L >= 3 ? 0.07 : 0.06);
  door(s, 'y', y1, ox - 0.05, ox + 0.05, z0, z0 + 0.2, L);
  windows(s, x0, y0, x1, y1, H - 0.17, 'y+');
  if (L >= 2) win(s, 'y', y1, ox + W * 0.6, H - 0.17);
  const A = { smoke: [ox + W * 0.5, oy - D * 0.4, H + 0.02] };
  if (L === 1) { // rieten mat op het dak en een rieten afdak naast de deur
    s.box(x0 + 0.04, y0 + 0.04, H, x0 + 0.24, y0 + 0.22, H + 0.02, K.mat.hay());
    awning(s, x1, y1 - 0.2, x1 + 0.14, y1 + 0.02, 0.24, 1);
    jar(s, x1 + 0.08, y1 + 0.12); jar(s, x1 + 0.17, y1 + 0.06, 0, 0.8);
    return A;
  }
  if (L >= 3) {
    band(s, x0, y0, x1, y1, H - 0.08, 0.04);
    rosettes(s, x0, y0, x1, y1, H - 0.06, 2, L);
    niches(s, x0, y0, x1, y1, z0 + 0.02, H - 0.1, 2);
  }
  // bovenkamer achteraan (2, 4, 5); op 3 een daktuin met een palm
  const up = L === 2 || L >= 4;
  if (up) {
    const ux0 = v === 1 ? x1 - 0.3 : x0 + 0.03; const uy0 = y0 + 0.03; const ux1 = ux0 + 0.27; const uy1 = uy0 + 0.25; const uh = H + 0.26;
    block(s, ux0, uy0, ux1, uy1, H, uh, K.tint(c, 0.03));
    crenels(s, ux0, uy0, ux1, uy1, uh, L, C.mud2, 0.055);
    windows(s, ux0, uy0, ux1, uy1, H + 0.09);
    if (L >= 5) band(s, ux0, uy0, ux1, uy1, uh - 0.07, 0.035);
    A.smoke = [(ux0 + ux1) / 2, (uy0 + uy1) / 2, uh + 0.02];
  }
  if (L >= 3) { // palm in een bak op het dak
    const px = v === 1 || !up ? ox - W * 0.3 : ox + W * 0.5; const py = up ? oy + D * 0.45 : oy;
    block(s, px - 0.05, py - 0.05, px + 0.05, py + 0.05, H, H + 0.05, C.dark);
    palm(s, px, py, H + 0.05, L >= 4 ? 0.36 : 0.4);
  }
  if (L >= 4) { // gewelfde voorraadkamer rechts, met een eigen boogdeur
    const ax0 = x1 + 0.02; const ax1 = 0.47; const ay0 = y0 + 0.08; const ay1 = 0.36;
    block(s, ax0, ay0, ax1, ay1, 0, 0.26, K.tint(c, 0.04));
    vault(s, 'y', ax0, ay0, ax1, ay1, 0.26);
    door(s, 'y', ay1, (ax0 + ax1) / 2 - 0.035, (ax0 + ax1) / 2 + 0.035, 0, 0.12, L, true);
    win(s, 'x', ax1, (ay0 + ay1) / 2, 0.12, 0.04, 0.06);
    jar(s, -0.36, 0.34); jar(s, -0.28, 0.4, 0, 0.8);
  }
  if (L >= 5) { // leeuwen op de band en lantaarns bij de deur
    lion(s, 'y', y1 + 0.007, ox - W * 0.55, H - 0.06, 1, 1, L, 0.7); lion(s, 'x', x1 + 0.007, oy - D * 0.4, H - 0.06, 1, 1, L, 0.7);
    for (const a of [ox - 0.11, ox + 0.11]) brazier(s, a, y1 + 0.07, 0, 0.16);
  }
  return A;
}

// Kazerne (2x2): 1 leemhal met riet en een oefenpop; 2 groter op een voet, een wapenrek; 3 blauwe band, nissen, een
// poort tussen twee torens en een omheind oefenplein; 4 een gewelfde vleugel rechts, vaandels; 5 goud en leeuwen.
function barracks(s, st, L) {
  yard(s, -0.98, 0.1, 0.98, 0.98); yard(s, 0.36, -0.98, 0.98, 0.1);
  const x0 = -0.88; const x1 = 0.3; const y0 = -0.88; const y1 = 0.02; const H = 0.5 + L * 0.07;
  const z0 = L >= 2 ? 0.06 : 0;
  if (L >= 2) block(s, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, 0, z0, C.foot);
  block(s, x0, y0, x1, y1, z0, H);
  crenels(s, x0, y0, x1, y1, H, L);
  if (L <= 1) s.box(x0 + 0.08, y0 + 0.08, H, x0 + 0.5, y0 + 0.5, H + 0.02, K.mat.hay());
  windows(s, x0, y0, x1, y1, H * 0.55, 'y+', 0.06, 0.1);
  for (const a of [x0 + 0.18, x1 - 0.18]) win(s, 'y', y1, a, H * 0.55, 0.06, 0.1);
  const gx = (x0 + x1) / 2;
  if (L >= 3) {
    band(s, x0, y0, x1, y1, H - 0.1, 0.045); rosettes(s, x0, y0, x1, y1, H - 0.078, 4, L);
    niches(s, x0, y0, x1, y1, z0 + 0.03, H - 0.13, 3);
    for (const sx of [-1, 1]) { // twee torens naast de poort
      const tx0 = gx + sx * 0.17 - 0.07; const tx1 = tx0 + 0.14;
      block(s, tx0, y1 - 0.02, tx1, y1 + 0.08, 0, H + 0.16, C.mud2);
      stepCrenels(s, tx0, y1 - 0.02, tx1, y1 + 0.08, H + 0.16, crenM(L), 0.045, 0.05, 0.03);
      band(s, tx0, y1 - 0.02, tx1, y1 + 0.08, H + 0.06, 0.035);
    }
    door(s, 'y', y1, gx - 0.08, gx + 0.08, z0, z0 + 0.24, L, true);
  } else door(s, 'y', y1, gx - 0.07, gx + 0.07, z0, z0 + 0.26, L);
  // oefenplein
  const dummies = [[-0.55, 0.55], [-0.2, 0.62], [0.15, 0.5]].slice(0, L >= 3 ? 3 : L >= 2 ? 2 : 1);
  for (const [x, y] of dummies) K.trainingDummy(s, x, y);
  K.fig(s, -0.55, 0.35, { body: '#7b5a3a', helmet: '#8e959f', weapon: 'spear', armor: L >= 3, plate: L >= 5, team: C.blue }, 'atk', 2);
  if (L >= 2) { K.weaponRack(s, 0.7, -0.6); K.fig(s, 0.15, 0.3, { body: '#5b6b85', helmet: '#8e959f', weapon: 'sword', armor: L >= 3, team: C.blue }, 'atk', 5); }
  if (L >= 3) { // lage leemmuur om het plein (voorkant met een opening, en rechts)
    const m = mud(C.mud);
    s.box(-0.96, 0.9, 0, -0.2, 0.96, 0.16, m); s.box(0.2, 0.9, 0, 0.96, 0.96, 0.16, m); s.box(0.9, -0.96, 0, 0.96, 0.96, 0.16, m);
    for (const x of [-0.2, 0.2]) { s.box(x - 0.04, 0.88, 0, x + 0.04, 0.98, 0.3, mud(C.mud2)); jar(s, x, 0.93, 0.3, 0.6); }
  }
  let fl = flag(s, x0 + 0.12, y0 + 0.12, H, 0.45);
  if (L >= 4) { // gewelfde vleugel rechts
    const ax0 = x1 + 0.02; const ax1 = 0.86; const ay0 = -0.86; const ay1 = -0.2;
    block(s, ax0, ay0, ax1, ay1, 0, H * 0.62, K.tint(C.mud, 0.04));
    vault(s, 'y', ax0, ay0, ax1, ay1, H * 0.62);
    door(s, 'x', ax1, -0.6, -0.48, 0, 0.2, L, true);
    win(s, 'y', ay1, (ax0 + ax1) / 2, H * 0.3); win(s, 'y', ay0 - 0.008, (ax0 + ax1) / 2, H * 0.3);
    for (const [x, y, f] of [[0.92, -0.1, 'x'], [-0.92, 0.92, 'y']]) K.bannerCloth(s, x, y, 0.3, 0.26, C.blue, f);
  }
  if (L >= 5) {
    for (const sx of [-1, 1]) lion(s, 'y', y1 + 0.087, gx + sx * 0.17, H - 0.12, 1, -sx, L, 0.8);
    lion(s, 'x', x1 + 0.007, -0.6, H - 0.2, 1, 1, L); lion(s, 'x', x1 + 0.007, -0.25, H - 0.2, 1, -1, L);
    fl = flag(s, gx, y1 + 0.03, H + 0.21, 0.4);
  }
  return { flag: fl };
}

// Schietbaan (2x2): een open hof met leemmuren achteraan en links, een rieten afdak en schijven; 2 meer schijven, een
// boogrek en een derde muurtje; 3 kantelen, blauwe band met rozetten, gestreept doek; 4 een uitkijktoren; 5 goud.
function range(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#d2bb8e');
  const H = 0.3 + L * 0.05;
  block(s, -0.95, -0.95, 0.95, -0.82, 0, H); block(s, -0.95, -0.82, -0.82, 0.6, 0, H);
  if (L >= 2) block(s, 0.82, -0.82, 0.95, 0.2, 0, H * 0.7);
  if (L >= 3) {
    stepCrenels(s, -0.95, -0.95, 0.95, -0.82, H, crenM(L), 0.06, 0.06, 0.05);
    stepCrenels(s, -0.95, -0.82, -0.82, 0.6, H, crenM(L), 0.06, 0.06, 0.05);
    band(s, -0.95, -0.95, 0.95, -0.82, H - 0.08, 0.035); band(s, -0.95, -0.82, -0.82, 0.6, H - 0.08, 0.035);
    rosettes(s, -0.95, -0.95, 0.95, -0.82, H - 0.062, 5, L);
  } else { s.box(-0.95, -0.95, H, 0.95, -0.82, H + 0.03, mud(C.mud2)); s.box(-0.95, -0.82, H, -0.82, 0.6, H + 0.03, mud(C.mud2)); }
  win(s, 'y', -0.958, -0.3, H * 0.45); win(s, 'x', -0.958, -0.1, H * 0.45);
  awning(s, -0.8, -0.8, -0.1, -0.35, H + 0.06, L);
  s.box(-0.7, -0.3, 0, 0.75, 0.75, 0.014, K.mat.stone('#d8cbb0'));
  const ts = [[0.62, -0.1], [0.62, 0.3], [0.62, 0.62]].slice(0, L >= 3 ? 3 : L >= 2 ? 2 : 1);
  ts.forEach(([x, y], i) => K.target(s, x, y, L >= 5 && i === 0));
  K.fig(s, -0.4, 0.2, { body: '#4f7a3a', hat: '#3f5a2a', weapon: 'bow' }, 'atk', 6);
  if (L >= 2) { // boogrek
    const p = K.mat.wood('#5a3a1e');
    s.box(-0.76, 0.1, 0, -0.74, 0.12, 0.3, p); s.box(-0.76, 0.4, 0, -0.74, 0.42, 0.3, p); s.box(-0.76, 0.1, 0.26, -0.74, 0.42, 0.28, p);
    for (const y of [0.17, 0.26, 0.35]) s.cap([-0.75, y, 0.04], [-0.75, y, 0.27], 0.006, K.mat.wood('#7a4a24'));
    K.fig(s, -0.4, 0.55, { body: '#3f5a2a', hat: '#3f5a2a', weapon: 'bow' }, 'atk', 3);
  }
  let fl = flag(s, -0.88, -0.88, H + 0.03, 0.4);
  if (L >= 4) { // uitkijktoren achteraan rechts
    const tx0 = 0.6; const ty0 = -0.95; const th = H + 0.5;
    block(s, tx0, ty0, 0.95, -0.6, 0, th, C.mud2);
    stepCrenels(s, tx0, ty0, 0.95, -0.6, th, crenM(L), 0.05, 0.055, 0.035);
    band(s, tx0, ty0, 0.95, -0.6, th - 0.1, 0.04);
    windows(s, tx0, ty0, 0.95, -0.6, th - 0.25, '', 0.04, 0.09);
    door(s, 'x', 0.95, -0.85, -0.75, 0, 0.16, L, true);
    fl = flag(s, 0.86, -0.86, th, 0.35);
    K.bannerCloth(s, -0.9, 0.7, 0.3, 0.26, C.blue, 'y');
  }
  if (L >= 5) { lion(s, 'y', -0.82 + 0.007, -0.4, H - 0.18, 1, 1, L); lion(s, 'y', -0.82 + 0.007, 0.2, H - 0.18, 1, -1, L); brazier(s, 0.85, 0.85); }
  return { flag: fl };
}

// Stal (2x2): een lange stal met een gewelfd dak en boogdeuren, een omheinde wei; 2 groter en een drinkbak; 3 blauwe
// band met rozetten en hooi; 4 een tweede gewelf opzij en een vaandel; 5 goud, leeuwen en een paard met ruiter.
function stable(s, st, L) {
  yard(s, -0.98, -0.1, 0.98, 0.98, '#b9a06e');
  const x0 = -0.86; const x1 = L >= 2 ? 0.5 : 0.2; const y0 = -0.86; const y1 = -0.2; const H = 0.3 + L * 0.04;
  block(s, x0, y0, x1, y1, 0, H);
  vault(s, 'x', x0, y0, x1, y1, H, L <= 1 ? K.mat.hay() : mud(C.mud2));
  if (L >= 3) { band(s, x0, y0, x1, y1, H - 0.08, 0.04); rosettes(s, x0, y0, x1, y1, H - 0.06, 5, L); }
  const doors = L >= 2 ? [-0.62, -0.3, 0.02, 0.3] : [-0.6, -0.25];
  for (const a of doors) door(s, 'y', y1, a - 0.06, a + 0.06, 0, H * 0.45, L, true);
  win(s, 'x', x1, (y0 + y1) / 2, H * 0.5); win(s, 'y', y0 - 0.008, -0.3, H * 0.5); win(s, 'x', x0 - 0.008, (y0 + y1) / 2, H * 0.5);
  K.fenceLine(s, -0.92, 0.92, 0.92, 0.92, 0.18); K.fenceLine(s, 0.92, 0.0, 0.92, 0.92, 0.18);
  const coats = ['#7b4f2c', '#3d3530', '#c9b48a'];
  [[-0.4, 0.45, 'idle', 0], [0.35, 0.6, 'walk', 3], [-0.05, 0.72, 'idle', 0]].slice(0, Math.min(3, L)).forEach(([x, y, md, f], i) => K.horse(K.figXf(s, x, y), { horse: coats[i], noRider: true }, md, f));
  s.box(0.66, 0.06, 0, 0.84, 0.2, 0.1, K.mat.hay());
  if (L >= 2) K.trough(s, 0.6, 0.82, 'x', L >= 3);
  if (L >= 3) { s.box(-0.88, 0.6, 0, -0.7, 0.8, 0.12, K.mat.hay()); s.box(-0.86, 0.62, 0.12, -0.72, 0.78, 0.2, K.mat.hay()); }
  if (L >= 4) { // tweede gewelf rechts achteraan
    const ax0 = x1 + 0.03; const ax1 = 0.9; const ay0 = -0.86; const ay1 = -0.32;
    block(s, ax0, ay0, ax1, ay1, 0, H * 0.75, K.tint(C.mud, 0.04));
    vault(s, 'y', ax0, ay0, ax1, ay1, H * 0.75);
    door(s, 'y', ay1, (ax0 + ax1) / 2 - 0.06, (ax0 + ax1) / 2 + 0.06, 0, H * 0.35, L, true);
    win(s, 'x', ax1, (ay0 + ay1) / 2, H * 0.35);
    K.bannerCloth(s, 0.94, -0.25, 0.3, 0.26, C.blue, 'x');
  }
  if (L >= 5) {
    lion(s, 'y', y1 + 0.007, -0.46, H - 0.15, 1, 1, L); lion(s, 'y', y1 + 0.007, 0.16, H - 0.15, 1, -1, L);
    K.horse(K.figXf(s, 0.4, 0.25), { horse: '#efe6d6', team: C.blue, body: '#9aa1ab', helmet: '#c9ced6', armor: true, weapon: 'lance', civ: 'babylon' }, 'idle', 0);
  }
  return {};
}

// Smidse: 1 open smidse onder een rieten afdak met een leemoven; 2 een leemwerkplaats met kantelen en een afdak met het
// aambeeld; 3 blauwe band, nissen, gestreept doek en een wapenrek; 4 een gewelfde aanbouw links; 5 goud en een harnas.
function smithy(s, st, L) {
  if (L <= 1) {
    awning(s, -0.4, -0.38, 0.12, 0.12, 0.36, 1);
    block(s, -0.42, -0.42, 0.14, -0.38, 0, 0.36);
    block(s, -0.32, -0.36, -0.12, -0.2, 0, 0.2, C.dark);
    s.cyl(-0.22, -0.28, 0.06, 0.2, 0.62, mud(C.mud));
    s.box(-0.28, -0.201, 0.05, -0.16, -0.195, 0.15, plain('#ff8a2a', true));
    s.box(0.18, 0.24, 0, 0.28, 0.3, 0.12, K.mat.stone('#6f6a62')); s.box(0.16, 0.23, 0.12, 0.3, 0.31, 0.16, K.mat.metal('#3a3c40'));
    jar(s, 0.3, -0.1);
    return { smoke: [-0.22, -0.28, 0.62], glow: [-0.22, -0.19, 0.1] };
  }
  const x0 = -0.4; const y0 = -0.4; const x1 = L >= 3 ? 0.18 : 0.14; const y1 = L >= 3 ? 0.18 : 0.12; const H = 0.38 + L * 0.05;
  block(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, 0, 0.05, C.foot);
  block(s, x0, y0, x1, y1, 0.05, H);
  crenels(s, x0, y0, x1, y1, H, L, C.mud2, 0.06);
  door(s, 'y', y1, -0.2, -0.08, 0.05, 0.3, L);
  windows(s, x0, y0, x1, y1, H - 0.18, 'y+');
  const ch = H + 0.18 + L * 0.05; // schoorsteen
  block(s, -0.06, -0.34, 0.06, -0.22, H, ch, C.dark);
  awning(s, x1 + 0.02, -0.32, 0.46, 0.14, 0.3, L);
  s.box(0.27, -0.05, 0, 0.37, 0.01, 0.11, K.mat.stone('#6f6a62')); s.box(0.25, -0.06, 0.11, 0.39, 0.02, 0.15, K.mat.metal('#3a3c40'));
  block(s, 0.3, -0.3, 0.42, -0.18, 0, 0.12, C.dark); s.box(0.31, -0.29, 0.12, 0.41, -0.19, 0.135, plain('#ff8a2a', true));
  const A = { smoke: [0, -0.28, ch], glow: [0.36, -0.24, 0.16] };
  if (L >= 3) {
    band(s, x0, y0, x1, y1, H - 0.09, 0.035); rosettes(s, x0, y0, x1, y1, H - 0.072, 2, L);
    niches(s, x0, y0, x1, y1, 0.07, H - 0.11, 2);
    const p = K.mat.wood('#5a3a1e'); // wapenrek
    s.box(-0.36, y1 + 0.12, 0, -0.34, y1 + 0.14, 0.3, p); s.box(-0.1, y1 + 0.12, 0, -0.08, y1 + 0.14, 0.3, p); s.box(-0.36, y1 + 0.12, 0.26, -0.08, y1 + 0.14, 0.28, p);
    for (const x of [-0.3, -0.22, -0.14]) s.cap([x, y1 + 0.14, 0.04], [x, y1 + 0.14, 0.3], 0.006, K.mat.metal('#c3c9d0'));
  }
  if (L >= 4) { // gewelfde aanbouw links
    block(s, -0.48, -0.36, x0, 0.08, 0, H * 0.6, K.tint(C.mud, 0.04));
    vault(s, 'y', -0.48, -0.36, x0, 0.08, H * 0.6);
    win(s, 'x', -0.488, -0.14, H * 0.25, 0.04, 0.07);
    jar(s, 0.42, 0.36); jar(s, 0.34, 0.42, 0, 0.8);
  }
  if (L >= 5) {
    s.box(-0.07, -0.35, ch, 0.07, -0.21, ch + 0.025, K.mat.gold());
    s.cyl(-0.42, y1 + 0.24, 0.01, 0, 0.32, K.mat.wood('#5a3a1e'));
    s.ell(-0.42, y1 + 0.24, 0.26, 0.05, 0.06, 0.07, K.mat.gold()); s.ell(-0.42, y1 + 0.24, 0.35, 0.03, 0.03, 0.035, K.mat.metal('#eef2f6'));
    lion(s, 'y', y1 + 0.007, 0.03, H - 0.07, 1, -1, L, 0.7);
  }
  return A;
}

// Markt (2x2): 1 twee kraampjes met rieten daken; 2 vier, met gestreepte doeken; 3 een put en kruiken; 4 een overdekte
// hal met drie gewelven achteraan; 5 een blauwe poort met gouden kantelen, een put en vaandels.
function market(s, st, L) {
  K.paving(s, -0.98, -0.98, 0.98, 0.98, '#d6c39a');
  const stall = (x, y, k) => {
    const cl = [['#e6d3a3', '#c9a56a'], ['#e6d3a3', '#2c5fae'], ['#efe6cf', '#b8402c'], ['#e6d3a3', '#7a8a3a']][k % 4];
    for (const [dx, dy] of [[-0.13, -0.1], [0.13, -0.1], [-0.13, 0.1], [0.13, 0.1]]) s.box(x + dx - 0.01, y + dy - 0.01, 0, x + dx + 0.01, y + dy + 0.01, 0.28, K.mat.wood('#6b4523'));
    s.box(x - 0.13, y - 0.1, 0.1, x + 0.13, y + 0.1, 0.14, K.mat.wood('#8a5f33'));
    s.box(x - 0.16, y - 0.13, 0.28, x + 0.16, y + 0.13, 0.31, L <= 1 ? K.mat.hay() : K.mat.cloth(cl[0], cl[1]));
    const g = [['#d9483b', '#e9b93a', '#6ba33a'], ['#e8d9b0', '#c49a62', '#8a5a30'], ['#2c5fae', '#e8e0cc', '#7a3a8a'], ['#f2c230', '#d9483b', '#efe6d2']][k % 4];
    g.forEach((c, i) => s.ell(x + (i - 1) * 0.07, y + (i === 1 ? 0.03 : -0.02), 0.165, 0.03, 0.03, 0.025, plain(c)));
  };
  const spots = L >= 4 ? [[-0.55, 0.3], [0.05, 0.25], [0.62, -0.05]] : L >= 2 ? [[-0.45, -0.45], [0.2, -0.45], [-0.45, 0.25], [0.2, 0.3]] : [[-0.3, -0.2], [0.25, 0.2]];
  spots.forEach(([x, y], k) => stall(x, y, k));
  jar(s, 0.55, -0.1 + (L >= 4 ? 0.35 : 0)); jar(s, 0.62, -0.02 + (L >= 4 ? 0.35 : 0), 0, 0.8); K.sacks(s, -0.8, 0.7);
  K.fig(s, -0.2, 0.0 + (L >= 4 ? 0.55 : 0), { body: '#8a5a8a', hat: '#e8d9b0' });
  if (L >= 2) { K.fig(s, 0.5, 0.75, { body: '#2e6a6a', skin: 2 }); K.crate(s, 0.85, 0.85, 0.05); }
  if (L === 3) { // put van leemsteen met een blauwe rand
    const wx = 0.62; const wy = 0.62;
    s.cyl(wx, wy, 0.11, 0, 0.1, mud(C.mud2)); s.cyl(wx, wy, 0.115, 0.1, 0.13, K.mat.glaze(C.glaze, wx, wy)); s.cyl(wx, wy, 0.09, 0.12, 0.131, plain('#3d6f9a', true));
  }
  if (L >= 3) for (const [x, y] of [[0.8, -0.8], [0.9, -0.65], [-0.85, 0.9]]) jar(s, x, y);
  if (L >= 4) { // overdekte hal achteraan: een achtermuur, pijlers en een plat dak met kantelen
    const hx0 = -0.92; const hx1 = 0.92; const hy0 = -0.92; const hy1 = -0.4; const hh = 0.4;
    block(s, hx0, hy0, hx1, hy0 + 0.1, 0, hh);
    block(s, hx0, hy0, hx0 + 0.1, hy1, 0, hh); block(s, hx1 - 0.1, hy0, hx1, hy1, 0, hh);
    for (const x of [-0.46, 0, 0.46]) block(s, x - 0.04, hy1 - 0.08, x + 0.04, hy1, 0, hh, C.mud2);
    s.box(hx0 - 0.02, hy0 - 0.02, hh, hx1 + 0.02, hy1 + 0.02, hh + 0.05, mud(C.mud2));
    crenels(s, hx0 - 0.02, hy0 - 0.02, hx1 + 0.02, hy1 + 0.02, hh + 0.05, L, C.mud2, 0.06);
    band(s, hx0 - 0.02, hy0 - 0.02, hx1 + 0.02, hy1 + 0.02, hh, 0.035);
    for (const x of [-0.7, -0.23, 0.23, 0.7]) { s.box(x - 0.12, hy0 + 0.12, 0, x + 0.12, hy0 + 0.24, 0.12, K.mat.wood('#8a5f33')); jar(s, x - 0.06, hy0 + 0.18, 0.12, 0.7); K.crate(s, x + 0.06, hy1 - 0.12, 0.045); }
    win(s, 'y', hy0 - 0.008, -0.5, 0.2); win(s, 'y', hy0 - 0.008, 0.5, 0.2); win(s, 'x', hx0 - 0.008, -0.66, 0.2); win(s, 'x', hx1, -0.66, 0.2);
  }
  if (L >= 5) {
    ishtar(s, -0.45, 0.98, 0.3, 0.6, 0.16, L);
    s.cyl(0.45, 0.6, 0.11, 0, 0.1, mud(C.mud2)); s.cyl(0.45, 0.6, 0.115, 0.1, 0.13, K.mat.glaze(C.glaze, 0.45, 0.6)); s.cyl(0.45, 0.6, 0.09, 0.12, 0.131, plain('#3d6f9a', true));
    K.bannerCloth(s, 0.95, -0.2, 0.3, 0.26, C.blue, 'x');
    return { flag: flag(s, 0.0, -0.85, 0.42, 0.4) };
  }
  return {};
}

// Opslag: gewelfde schuren van leemsteen; 1 één gewelf met riet; 2 twee gewelven op een voet; 3 drie, blauwe band en een
// hijsbalk; 4 een gestreept afdak met kruiken opzij; 5 gouden kantelen op de gevels, een leeuw en een vuurschaal.
function storage(s, st, L) {
  const n = L >= 3 ? 3 : L >= 2 ? 2 : 1; const w = 0.2; const x0 = -0.42; const y0 = -0.4; const y1 = L >= 2 ? 0.2 : 0.1;
  const H = 0.3 + L * 0.03; const z0 = L >= 2 ? 0.04 : 0;
  const x1 = x0 + n * w;
  if (L >= 2) block(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, 0, z0, C.foot);
  for (let k = 0; k < n; k++) {
    const a0 = x0 + k * w; const a1 = a0 + w;
    block(s, a0, y0, a1, y1, z0, H);
    vault(s, 'y', a0, y0, a1, y1, H, L <= 1 ? K.mat.hay() : mud(C.mud2));
    door(s, 'y', y1, (a0 + a1) / 2 - 0.05, (a0 + a1) / 2 + 0.05, z0, z0 + 0.22, L, true);
    win(s, 'y', y0 - 0.008, (a0 + a1) / 2, H * 0.5, 0.04, 0.06);
  }
  win(s, 'x', x1, (y0 + y1) / 2, H * 0.45, 0.06, 0.08); win(s, 'x', x0 - 0.008, (y0 + y1) / 2, H * 0.45, 0.06, 0.08);
  if (L >= 3) { band(s, x0, y0, x1, y1, H - 0.07, 0.035); rosettes(s, x0, y0, x1, y1, H - 0.052, 3, L); }
  K.sacks(s, x1 + 0.08, y1 + 0.1); jar(s, x0 + 0.05, y1 + 0.12);
  s.box(x1 + 0.02, -0.05, 0, x1 + 0.12, 0.05, 0.07, plain('#e0b84a'));
  if (L >= 3) K.hoist(s, x1 - 0.1, y1 + 0.02, H + 0.25, 'sack');
  if (L >= 4) { awning(s, 0.26, -0.4, 0.46, -0.1, 0.28, L); for (const [x, y] of [[0.31, -0.33], [0.41, -0.31], [0.33, -0.19], [0.42, -0.16]]) jar(s, x, y); }
  if (L >= 5) {
    for (let k = 0; k <= n; k++) { const a = x0 + k * w; s.box(a - 0.02, y1 - 0.03, H, a + 0.02, y1 + 0.01, H + 0.12, K.mat.gold()); }
    lion(s, 'x', x1 + 0.007, (y0 + y1) / 2 + 0.08, H - 0.05, 1, 1, L, 0.7);
    brazier(s, 0.4, 0.36, 0, 0.18);
  }
  return {};
}

// Houthakker: 1 rieten zonnedak op palen met stammen; 2 groter, planken; 3 een leemmuur achteraan met kantelen en een
// zaagbok; 4 een gewelfde loods en een kar; 5 blauwe band, gouden kantelen, gestreept doek en een vaandel.
function lumber(s, st, L) {
  const x0 = -0.4; const y0 = -0.4; const x1 = L >= 2 ? 0.16 : 0.04; const y1 = L >= 2 ? 0.12 : 0.02; const h = 0.3 + L * 0.03;
  awning(s, x0, y0, x1, y1, h, L >= 5 ? 3 : 1);
  if (L >= 2) { K.logPile(s, -0.12, -0.12, 3); K.planks(s, 0.3, -0.05, 4); } else K.logPile(s, -0.18, -0.18, 2);
  K.logPile(s, 0.25, 0.32, L >= 2 ? 3 : 2);
  s.cyl(-0.3, 0.32, 0.06, 0, 0.09, K.mat.logs('#8a6238')); s.box(-0.305, 0.295, 0.09, -0.295, 0.305, 0.2, K.mat.wood('#6b4523'));
  if (L >= 3) {
    block(s, x0 - 0.06, y0 - 0.06, x1 + 0.04, y0, 0, h + 0.06);
    block(s, x0 - 0.06, y0, x0, y1, 0, h + 0.06);
    stepCrenels(s, x0 - 0.06, y0 - 0.06, x1 + 0.04, y0, h + 0.06, crenM(L), 0.055, 0.055, 0.04);
    win(s, 'y', y0 - 0.068, -0.15, h * 0.5); win(s, 'x', x0 - 0.068, -0.15, h * 0.5);
    for (const x of [0.36, 0.2]) for (const d of [-0.04, 0.04]) s.cap([x - 0.04, 0.12 + d, 0], [x + 0.04, 0.12 - d, 0.16], 0.01, K.mat.wood('#6b4523'));
    s.hcyl('x', 0.12, 0.17, 0.035, 0.14, 0.46, K.mat.logs('#8a6238'));
  }
  if (L >= 4) {
    block(s, 0.22, -0.46, 0.46, -0.2, 0, 0.22, K.tint(C.mud, 0.04)); vault(s, 'x', 0.22, -0.46, 0.46, -0.2, 0.22);
    door(s, 'x', 0.46, -0.37, -0.29, 0, 0.1, L, true); win(s, 'y', -0.468, 0.34, 0.1, 0.04, 0.06);
    s.box(0.02, 0.36, 0.05, 0.18, 0.46, 0.1, K.mat.wood('#7a5129')); for (const x of [0.05, 0.15]) s.hcyl('y', x, 0.045, 0.04, 0.35, 0.47, K.mat.wood('#4a3220'));
  }
  if (L >= 5) { band(s, x0 - 0.06, y0 - 0.06, x1 + 0.04, y0, h - 0.04, 0.035); K.bannerCloth(s, x1 + 0.1, y1 + 0.1, 0.24, 0.22, C.blue); return { flag: flag(s, x0 - 0.03, y0 - 0.03, h + 0.12, 0.3) }; }
  return {};
}

// Wachttoren: 1 uitkijkpost van leem met een houten platform en een rieten dakje; 2 een vierkante leemtoren met
// kantelen; 3 hoger, blauwe band met rozetten en nissen; 4 hoger, uitkragende rand en vaandels; 5 gouden kantelen,
// leeuwen en een vuurbaken bovenop.
function tower(s, st, L) {
  if (L <= 1) {
    const r = 0.17; const H = 0.75; const zp = H * 0.6;
    block(s, -r, -r, r, r, 0, zp);
    for (const [x, y] of [[-r, -r], [r, -r], [-r, r], [r, r]]) s.box(x - 0.018, y - 0.018, zp, x + 0.018, y + 0.018, H + 0.2, K.mat.wood('#6b4523'));
    s.box(-r - 0.04, -r - 0.04, zp, r + 0.04, r + 0.04, zp + 0.04, K.mat.wood('#8a5f33'));
    for (const [a, b, c, d] of [[-r, r - 0.012, r, r + 0.012], [r - 0.012, -r, r + 0.012, r], [-r, -r - 0.012, r, -r + 0.012], [-r - 0.012, -r, -r + 0.012, r]]) s.box(a, b, zp + 0.04, c, d, zp + 0.14, K.mat.hay());
    s.box(-r - 0.06, -r - 0.06, H + 0.2, r + 0.06, r + 0.06, H + 0.24, K.mat.hay());
    door(s, 'y', r, -0.05, 0.05, 0, 0.22, 1);
    win(s, 'x', r, 0, 0.26); win(s, 'y', -r - 0.008, 0, 0.26); win(s, 'x', -r - 0.008, 0, 0.26);
    jar(s, 0.3, 0.2);
    return { flag: flag(s, 0, 0, H + 0.24, 0.3) };
  }
  const r = L >= 4 ? 0.21 : 0.19; const H = [0, 0, 1.15, 1.5, 1.8, 1.9][L];
  block(s, -r - 0.03, -r - 0.03, r + 0.03, r + 0.03, 0, 0.08, C.foot);
  block(s, -r, -r, r, r, 0.08, H);
  door(s, 'y', r, -0.05, 0.05, 0.08, 0.3, L);
  for (const z of [H * 0.45, H * 0.72]) { win(s, 'y', r, 0, z, 0.035, 0.09); win(s, 'x', r, 0, z, 0.035, 0.09); win(s, 'y', -r - 0.008, 0, z, 0.035, 0.09); win(s, 'x', -r - 0.008, 0, z, 0.035, 0.09); }
  let top = H; let pr = r;
  if (L >= 4) { // uitkragende rand op een doorlopende steun
    pr = r + 0.04;
    s.box(-r - 0.02, -r - 0.02, H - 0.1, r + 0.02, r + 0.02, H - 0.04, mud(C.dark));
    block(s, -pr, -pr, pr, pr, H - 0.04, H + 0.04, C.mud2);
    top = H + 0.04;
  }
  if (L >= 3) {
    const bz = H - (L >= 4 ? 0.2 : 0.12);
    band(s, -r, -r, r, r, bz, 0.05); rosettes(s, -r, -r, r, r, bz + 0.025, 2, L);
    niches(s, -r, -r, r, r, 0.12, H * 0.38, 2);
  }
  crenels(s, -pr, -pr, pr, pr, top, L, C.mud2, 0.06);
  const A = {};
  if (L >= 4) for (const f of ['y', 'x']) {
    K.bannerPlate(s, f, pr + 0.002, -0.07, 0.07, H - 0.7, H - 0.26, 0.008, K.mat.banner(C.blue, '#e0b23a'), 0.16);
    if (f === 'y') s.box(-0.085, pr, H - 0.26, 0.085, pr + 0.016, H - 0.245, K.mat.gold()); else s.box(pr, -0.085, H - 0.26, pr + 0.016, 0.085, H - 0.245, K.mat.gold());
  }
  if (L >= 5) {
    A.glow = brazier(s, 0, 0, top, 0.08);
    lion(s, 'y', r + 0.007, 0, H * 0.3, 1, 1, L, 0.8); lion(s, 'x', r + 0.007, 0, H * 0.3, 1, -1, L, 0.8);
    for (const [x, y] of [[0.36, 0.3], [-0.3, 0.36]]) brazier(s, x, y, 0, 0.18);
  }
  A.flag = flag(s, -pr + 0.06, -pr + 0.06, top, 0.32);
  return A;
}

// Belegwerkplaats (2x2): 1 rieten zonnedak en een ram op wielen; 2 een leemmuur achteraan met kantelen, een overdekte
// ram; 3 blauwe band, gestreept doek en een blijde; 4 een gewelfde loods rechts; 5 goud, leeuwen en een vuurschaal.
function workshop(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#b9a378');
  const H = 0.4 + L * 0.05;
  awning(s, -0.8, -0.78, 0.2, -0.05, H - 0.04, L >= 3 ? 3 : 1);
  if (L >= 2) {
    block(s, -0.95, -0.95, 0.3, -0.82, 0, H + 0.06); block(s, -0.95, -0.82, -0.82, 0.0, 0, H + 0.06);
    stepCrenels(s, -0.95, -0.95, 0.3, -0.82, H + 0.06, crenM(L), 0.06, 0.06, 0.05);
    stepCrenels(s, -0.95, -0.82, -0.82, 0.0, H + 0.06, crenM(L), 0.06, 0.06, 0.05);
    win(s, 'y', -0.958, -0.3, H * 0.5); win(s, 'x', -0.958, -0.4, H * 0.5);
  }
  if (L >= 3) { band(s, -0.95, -0.95, 0.3, -0.82, H - 0.04, 0.04); band(s, -0.95, -0.82, -0.82, 0.0, H - 0.04, 0.04); rosettes(s, -0.95, -0.95, 0.3, -0.82, H - 0.02, 4, L); }
  K.logPile(s, -0.4, -0.45, 3);
  const rx = 0.35; const ry = 0.45; const wd = K.mat.wood('#5a3a1e'); // ram op wielen
  s.box(rx - 0.18, ry - 0.1, 0.06, rx + 0.18, ry + 0.1, 0.12, K.mat.wood('#7a5129'));
  for (const x of [rx - 0.12, rx + 0.12]) for (const y of [ry - 0.11, ry + 0.11]) s.hcyl('y', x, 0.06, 0.06, y - 0.012, y + 0.012, wd);
  s.hcyl('x', ry, 0.2, 0.04, rx - 0.24, rx + 0.22, K.mat.logs('#8a6238'));
  if (L >= 2) {
    s.ell(rx + 0.23, ry, 0.2, 0.035, 0.045, 0.045, K.mat.metal('#6e747c'));
    for (const [x, y] of [[rx - 0.17, ry - 0.09], [rx + 0.17, ry - 0.09], [rx - 0.17, ry + 0.09], [rx + 0.17, ry + 0.09]]) s.box(x - 0.01, y - 0.01, 0.12, x + 0.01, y + 0.01, 0.3, wd);
    s.gable(rx - 0.2, ry - 0.12, rx + 0.2, ry + 0.12, 0.3, 0.12, 'x', K.mat.hay(), 0.02);
  }
  K.fig(s, -0.1, 0.35, { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hammer' }, 'idle', 0);
  if (L >= 3) { // blijde
    const bx = -0.45; const by = 0.5;
    for (const d of [-0.07, 0.07]) { s.cap([bx - 0.14, by + d, 0], [bx, by + d, 0.44], 0.014, wd); s.cap([bx + 0.14, by + d, 0], [bx, by + d, 0.44], 0.014, wd); }
    s.hcyl('y', bx, 0.44, 0.02, by - 0.09, by + 0.09, K.mat.wood('#4a3220'));
    s.cap([bx - 0.24, by, 0.66], [bx + 0.12, by, 0.32], 0.013, K.mat.wood('#6b4523'));
    s.box(bx + 0.07, by - 0.06, 0.18, bx + 0.18, by + 0.06, 0.3, mud(C.dark));
  }
  if (L >= 4) {
    const ax0 = 0.42; const ax1 = 0.92; const ay0 = -0.92; const ay1 = -0.12;
    block(s, ax0, ay0, ax1, ay1, 0, H * 0.7, K.tint(C.mud, 0.04)); vault(s, 'y', ax0, ay0, ax1, ay1, H * 0.7);
    door(s, 'y', ay1, 0.59, 0.75, 0, H * 0.35, L, true); win(s, 'x', ax1, -0.5, H * 0.35); win(s, 'x', ax0 - 0.008, -0.5, H * 0.35);
    K.bannerCloth(s, 0.95, 0.1, 0.3, 0.26, C.blue, 'x');
  }
  if (L >= 5) { lion(s, 'y', -0.82 + 0.007, -0.55, H * 0.45, 1, 1, L); lion(s, 'y', -0.82 + 0.007, -0.05, H * 0.45, 1, -1, L); brazier(s, 0.1, 0.9); }
  return L >= 2 ? { flag: flag(s, -0.88, -0.88, H + 0.06, 0.4) } : {};
}

// Hangende Tuinen (monument, op 4x4): terrassen van leemsteen met een rij bogen, groen langs elke rand en een trap.
// 1 het eerste terras; 2 het tweede; 3 het derde en palmen bovenop; 4 het vierde, een waterval opzij, blauwe banden en
// palmen rondom; 5 een paviljoen met gouden kantelen bovenop, vuurschalen en vaandels.
function monument(s, st, L) {
  K.paving(s, -1.98, -1.98, 1.98, 1.98, '#d1b583', 0.02);
  const n = Math.min(4, Math.max(1, L)); const T = [1.5, 1.16, 0.85, 0.58]; const h = 0.34;
  const cx = -0.15; const cy = -0.15;
  const hedge = M.foliage('#4a7a2c', '#6a9a3a');
  let z = 0;
  for (let k = 0; k < n; k++) {
    const b = T[k];
    s.box(cx - b, cy - b, z, cx + b, cy + b, z + h, mud(k % 2 ? C.mud2 : C.mud));
    // rij donkere bogen (één donkere band met pijlers ervoor)
    s.box(cx - b - 0.006, cy - b - 0.006, z + 0.04, cx + b + 0.006, cy + b + 0.006, z + h * 0.5, plain('#3b2c1c'));
    niches(s, cx - b - 0.006, cy - b - 0.006, cx + b + 0.006, cy + b + 0.006, z + 0.04, z + h * 0.5, Math.max(3, Math.round(b * 3.5)), C.mud2);
    if (L >= 4) band(s, cx - b, cy - b, cx + b, cy + b, z + h * 0.5, 0.035);
    if (L >= 2 || k < n - 1) s.box(cx - b - 0.025, cy - b - 0.025, z + h * 0.58, cx + b + 0.025, cy + b + 0.025, z + h + 0.06, hedge); // groen over de rand
    z += h;
  }
  const bt = T[n - 1];
  if (L >= 2) s.box(cx - bt + 0.03, cy - bt + 0.03, z, cx + bt - 0.03, cy + bt - 0.03, z + 0.07, M.foliage('#6a9a3a'));
  // trap vooraan (+y) tot het bovenste terras
  const steps = 8; const yA = cy + T[0] + 0.3; const yB = cy + bt;
  for (let k = 0; k < steps; k++) { const ya = yA - (k * (yA - yB)) / steps; s.box(cx - 0.17, ya - (yA - yB) / steps, 0, cx + 0.17, ya, (z * (k + 1)) / steps, mud('#d6b27a')); }
  const A = { glow: [cx, cy, z + 0.1] };
  if (L >= 3) { palm(s, cx - bt * 0.5, cy - bt * 0.4, z + 0.05, 0.5); palm(s, cx + bt * 0.45, cy - bt * 0.5, z + 0.05, 0.45); palm(s, cx - bt * 0.45, cy + bt * 0.5, z + 0.05, 0.42); }
  if (L >= 4) { // waterval langs de rechterkant (+x) en een vijver eronder; palmen rondom
    const wy = cy + 0.3;
    for (let k = 0; k < n; k++) { const b = T[k]; s.box(cx + b + 0.025, wy - 0.07, k === 0 ? 0.02 : k * h + h * 0.5, cx + b + 0.055, wy + 0.07, (k + 1) * h + 0.07, { k: 'water' }); }
    K.water(s, cx + T[0] + 0.06, wy - 0.28, cx + T[0] + 0.42, wy + 0.28, 0.05);
    for (const [x, y] of [[-1.82, 1.6], [1.62, -1.82], [1.78, 1.6], [-1.8, -1.65]]) plant.palm(s, x, y, 0.7);
  }
  if (L >= 5) { // paviljoen bovenop
    const p = 0.2; const pz = z + 0.07;
    for (const [x, y] of [[-p, -p], [p, -p], [-p, p], [p, p]]) s.cyl(cx + x, cy + y, 0.03, pz, pz + 0.3, mud(C.mud2));
    s.box(cx - p - 0.05, cy - p - 0.05, pz + 0.3, cx + p + 0.05, cy + p + 0.05, pz + 0.36, K.mat.glaze(C.glaze, cx, cy));
    stepCrenels(s, cx - p - 0.05, cy - p - 0.05, cx + p + 0.05, cy + p + 0.05, pz + 0.36, K.mat.gold(), 0.06, 0.07, 0.05);
    A.glow = brazier(s, cx, cy, pz, 0.1);
    for (const [x, y] of [[-0.75, 1.8], [0.45, 1.8], [1.8, 0.75], [1.8, -0.8]]) brazier(s, x, y, 0, 0.26);
    K.bannerCloth(s, -1.85, 1.85, 0.4, 0.34, C.blue, 'y'); K.bannerCloth(s, 1.85, -1.85, 0.4, 0.34, C.blue, 'x');
  }
  return A;
}

// Stadscentrum: 1 een ommuurd leemhof met kantelen en nissen; 2 groter met een blauwe Isjtarpoort vooraan en palmen;
// 3 (IJzer) de ziggoerat met drie terrassen en een blauw heiligdom; 4 vier terrassen, een blauwe poort aan de voet van
// de trap en vaandels; 5 (Kroon) goud op het heiligdom, rozetten op elk terras, vuurschalen en gouden beelden.
function tc(s, st, L) {
  if (L <= 2) {
    const R = L >= 2 ? 0.8 : 0.72; const H = L >= 2 ? 0.58 : 0.5; const x0 = -R; const y0 = -R; const x1 = R * 0.88; const y1 = R * 0.72;
    yard(s, -0.98, -0.98, 0.98, 0.98, '#c9ad78');
    const z0 = L >= 2 ? 0.06 : 0;
    if (L >= 2) block(s, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, 0, z0, C.foot);
    block(s, x0, y0, x1, y1, z0, H);
    s.box(x0 + 0.1, y0 + 0.1, H, x1 - 0.1, y1 - 0.1, H + 0.015, L >= 2 ? mud('#d8bb88') : K.mat.hay());
    crenels(s, x0, y0, x1, y1, H, L, C.mud2, 0.07);
    niches(s, x0, y0, x1, y1, z0 + 0.03, H - 0.12, 4);
    const gx = (x0 + x1) / 2 - 0.12;
    for (const a of [x0 + 0.16, x1 - 0.16]) win(s, 'y', y1, a, H * 0.5, 0.06, 0.1);
    windows(s, x0, y0, x1, y1, H * 0.5, 'y+', 0.06, 0.1);
    if (L >= 2) {
      band(s, x0, y0, x1, y1, H - 0.1, 0.04);
      ishtar(s, gx, y1 + 0.12, 0.26, H + 0.22, 0.2, L);
      palm(s, x0 - 0.1, y1 + 0.14, 0, 0.62); palm(s, x1 + 0.08, y1 + 0.16, 0, 0.5);
    } else door(s, 'y', y1, gx - 0.07, gx + 0.07, 0, 0.28, 2);
    jar(s, x1 + 0.08, 0.1); jar(s, x1 + 0.13, 0.2, 0, 0.8); K.sacks(s, x0 + 0.1, y1 + 0.14);
    return { flag: flag(s, x1 - 0.1, y0 + 0.1, H, 0.42), smoke: [x0 + 0.3, y0 + 0.3, H + 0.02] };
  }
  // ziggoerat
  const tiers = L >= 4 ? 4 : 3; const T = [0.88, 0.7, 0.53, 0.38]; const h = L >= 4 ? 0.24 : 0.27;
  const cy = -0.08; let z = 0;
  for (let k = 0; k < tiers; k++) {
    const b = T[k]; const nn = Math.max(3, Math.round(b * 5));
    block(s, -b, cy - b, b, cy + b, z, z + h, k % 2 ? C.mud2 : C.mud);
    niches(s, -b, cy - b, b, cy + b, z + 0.03, z + h - 0.07, nn);
    band(s, -b, cy - b, b, cy + b, z + h - 0.06, 0.035);
    if (L >= 5) rosettes(s, -b, cy - b, b, cy + b, z + h - 0.042, nn, L);
    z += h;
  }
  // trap vooraan (+y) tot het bovenste terras
  const steps = 7; const yA = cy + T[0] + 0.12; const yB = cy + T[tiers - 1];
  for (let k = 0; k < steps; k++) { const ya = yA - (k * (yA - yB)) / steps; s.box(-0.1, ya - (yA - yB) / steps, 0, 0.1, ya, (z * (k + 1)) / steps, mud('#d6b27a')); }
  // blauw heiligdom bovenop
  const b = 0.26; const sh = 0.3;
  s.box(-b, cy - b, z, b, cy + b, z + sh, blueBrick());
  door(s, 'y', cy + b, -0.05, 0.05, z, z + 0.14, 3, true);
  win(s, 'x', b, cy, z + 0.12, 0.04, 0.08); win(s, 'x', -b - 0.008, cy, z + 0.12, 0.04, 0.08); win(s, 'y', cy - b - 0.008, 0, z + 0.12, 0.04, 0.08);
  s.box(-b + 0.03, cy - b + 0.03, z + sh, b - 0.03, cy + b - 0.03, z + sh + 0.012, K.mat.glaze('#3a7ad0', 0, cy));
  stepCrenels(s, -b, cy - b, b, cy + b, z + sh, L >= 5 ? K.mat.gold() : plain('#e8c25a'), 0.06, 0.07, 0.04);
  for (const [x, y] of [[-b, cy + b], [b, cy + b], [b, cy - b], [-b, cy - b]]) s.cyl(x, y, 0.03, z + sh, z + sh + 0.1, K.mat.gold());
  lion(s, 'y', cy + b + 0.004, -0.16, z + 0.2, 1, 1, L, 0.8); lion(s, 'y', cy + b + 0.004, 0.16, z + 0.2, 1, -1, L, 0.8);
  lion(s, 'x', b + 0.004, cy - 0.12, z + 0.2, 1, 1, L, 0.8);
  if (L >= 4) { // kleine Isjtarpoort aan de voet van de trap
    ishtar(s, 0, 0.98, 0.25, 0.42, 0.12, L);
    K.bannerCloth(s, -0.92, 0.9, 0.36, 0.3, C.blue, 'y'); K.bannerCloth(s, 0.9, -0.92, 0.36, 0.3, C.blue, 'x');
  }
  if (L >= 5) { for (const x of [-0.42, 0.42]) brazier(s, x, 0.92, 0, 0.24); for (const [x, y] of [[0.88, 0.75], [-0.88, -0.9]]) K.statue(s, x, y, true, 0.3); }
  return { flag: flag(s, b - 0.06, cy - b + 0.06, z + sh, 0.38) };
}

// ---------- ronde 2 ----------

// Haven (karum) aan de Eufraat (variant = de kant van het water; assen u en v van shore() in civkit.js).
// 1 een rieten langhuis (mudhif) en een ronde quffa op de oever; 2 een pakhuis van leemsteen op een lemen kade; 3 een kade
// van gebakken steen met asfalt, een blauwe band en een kraan; 4 een blauwe waterpoort over de pier en een gewelfd
// pakhuis; 5 goud, leeuwen en een lichttoren als ziggoerat met palmen op de trappen.
function harbor(s, st, L, variant = 0) {
  const h = shore(s, variant).as('babylon'); const g = L >= 5; const A = {}; const P = (u, v) => h.U(u, v); const rd = (c = '#c9ab62') => ({ k: 'thatch', c: K.rgb(c) }); const bun = (c = '#a88a48') => ({ k: 'bark', c: K.rgb(c) }); const tar = plain('#2f2823');
  yard(s, ...h.R(-0.48, -0.47, 0.44, 0.47)); if (L === 2) h.box(0.38, -0.48, -0.12, 0.5, 0.48, 0.045, mud(C.foot)); if (L >= 3) { h.box(-0.48, -0.48, 0, 0.42, 0.48, 0.016, { k: 'brick', c: K.rgb('#b98f5c') }); h.box(0.4, -0.5, -0.14, 0.5, 0.5, 0.036, M.mud('#a9794a')); h.box(0.505 - 0.12, -0.505, 0.032, 0.512, 0.505, 0.048, mud(C.mud2)); h.box(0.498, -0.5, -0.05, 0.506, 0.5, -0.02, tar); }
  const reedHall = (u0, u1, vm, r, H, n) => { // gewelf van rietbundels, de nok naar het water
    const N = 9; const Q = (i, q = r, z = H) => { const a = (i / N) * Math.PI; return [vm + Math.cos(a) * q * (0.9 + 0.1 * Math.abs(Math.cos(a))), Math.pow(Math.sin(a), 0.75) * z]; }; for (let i = 0; i < N; i++) { const a = Q(i); const b = Q(i + 1); h.hull([[u0, ...a], [u0, ...b], [u1, ...a], [u1, ...b], [u0, vm, 0], [u1, vm, 0]], rd(i % 2 ? '#c9ab62' : '#bfa058')); }
    for (let k = 0; k <= n; k++) { const u = u0 + ((u1 - u0) * k) / n; for (let i = 0; i < N; i++) h.cap([u, ...Q(i, r + 0.008, H + 0.008)], [u, ...Q(i + 1, r + 0.008, H + 0.008)], 0.015, bun()); }
    for (const [f, u] of [['+u', u1], ['-u', u0]]) { h.pane(f, u, vm - r * 0.72, vm + r * 0.72, 0, H * 0.62, { k: 'wicker', c: K.rgb('#b08e4e') }, 0.012); h.pane(f, u, vm - 0.045, vm + 0.045, 0, H * 0.55, plain('#2a1c12'), 0.02); for (const d of [-0.5, 0.5]) h.pane(f, u, vm + d * r - 0.022, vm + d * r + 0.022, H * 0.26, H * 0.5, { k: 'win', lat: 2, frame: K.rgb('#8a6a34') }, 0.018); } };
  const ringPost = (u, v, z, H, k = 1) => { h.cyl(u, v, 0.019 * k, z, z + H, bun('#c2a45a')); for (const q of [0.25, 0.6]) h.cyl(u, v, 0.023 * k, z + H * q, z + H * q + 0.012, plain('#6b4a2c')); const [x, y] = P(u, v); for (let i = 0; i < 7; i++) { const a = -0.6 + (i / 7) * 5.0; const b = -0.6 + ((i + 1) / 7) * 5.0; const c = (t) => [x + Math.cos(t) * 0.03 * k * h.dy * -1, y + Math.cos(t) * 0.03 * k * h.dx, z + H + 0.025 * k + Math.sin(t) * 0.03 * k]; s.cap(c(a), c(b), 0.0085 * k, bun('#c2a45a')); } }; // rietbundel met een lus: het teken van Inanna
  if (L <= 1) { reedHall(-0.45, -0.02, -0.24, 0.19, 0.33, 3); for (const v of [-0.44, -0.04]) { h.cyl(0.01, v, 0.024, 0, 0.36, bun()); h.cone(0.01, v, 0.036, 0.36, 0.44, rd('#b59a52')); } } else {
    const u0 = -0.45; const u1 = L >= 3 ? 0.14 : 0.08; const v0 = -0.45; const v1 = -0.08; const H = [0, 0, 0.36, 0.4, 0.42, 0.44][L]; const r = h.R(u0, v0, u1, v1); const vm = (v0 + v1) / 2; const um = (u0 + u1) / 2; block(s, r[0] - 0.02, r[1] - 0.02, r[2] + 0.02, r[3] + 0.02, 0, 0.045, C.foot); block(s, ...r, 0.045, H); crenels(s, ...r, H, L, C.mud2, 0.058); niches(s, ...r, 0.09, H - 0.08, 5);
    if (L >= 3) { band(s, ...r, H - 0.06, 0.042); rosettes(s, ...r, H - 0.039, 6, L); } h.pane('+u', u1, vm - 0.075, vm + 0.075, 0.045, 0.29, plain(C.blue), 0.01); h.pane('+u', u1, vm - 0.055, vm + 0.055, 0.045, 0.27, { k: 'door', sh: 2, c: K.rgb('#3a2616'), wc: K.rgb(C.blue), frame: K.rgb('#e2b23a') }, 0.016); h.pane('-u', u0, vm - 0.05, vm + 0.05, 0.045, 0.25, K.mat.door('#3a2616')); for (const n of ['+v', '-v']) for (const d of [-0.13, 0.13]) h.pane(n, n[0] === '+' ? v1 : v0, um + d - 0.025, um + d + 0.025, 0.19, 0.27, 'win');
    { const [x, y] = P(um - 0.12, vm); const q = 0.1; const zr = H + (L >= 4 ? 0.0 : 0.0); if (L >= 4) { const b = h.R(u0 + 0.03, v0 + 0.04, u0 + 0.31, v1 - 0.04); block(s, ...b, H, H + 0.21); crenels(s, ...b, H + 0.21, L, C.mud2, 0.045); band(s, ...b, H + 0.16, 0.03); windows(s, ...b, H + 0.05, '', 0.05, 0.075); } else awningAt(s, x, y, q, zr); }
  }
  if (L <= 2) { h.boat('babylon', 0, 0.1, 0.24, 0.02, 0.3, 0.8); const [x, y] = P(-0.24, 0.24); K.logPile(s, x, y, 2); h.nets(-0.43, 0.06, -0.43, 0.43, 0.25); } else if (L === 3) { h.boat('babylon', 0, 0.02, 0.27, 0.02, 0.3, 0.85); h.boat('babylon', 0, -0.32, 0.24, 0.02, 1.2, 0.7); } else { // gewelfd pakhuis vooraan
    const r = h.R(-0.45, 0.08, 0.12, 0.42); block(s, ...r, 0, 0.17); const q = h.on('+u', 0, 0.25); const vx = h.al; if (vx === 'x') s.hcyl('x', q[2], 0.17, 0.17, r[0], r[2], mud(C.mud2)); else s.hcyl('y', q[2], 0.17, 0.17, r[1], r[3], mud(C.mud2)); for (const u of [-0.45, -0.17, 0.095]) h.hcyl('u', 0.25, 0.17, 0.176, u, u + 0.025, g ? K.mat.gold() : plain(C.blue)); h.pane('+u', 0.12, 0.17, 0.33, 0.0, 0.25, { k: 'door', sh: 2, c: K.rgb('#3a2616'), wc: K.rgb(C.mud2), frame: K.rgb(C.blue) }, 0.012); h.pane('-u', -0.45, 0.2, 0.3, 0.0, 0.2, K.mat.door('#3a2616')); for (const u of [-0.3, -0.03]) h.pane('+v', 0.42, u - 0.025, u + 0.025, 0.07, 0.14, 'win', 0.012);
  }
  // steiger; vanaf 3 een pier van gebakken steen
  const jl = [0, 1.12, 1.3, 1.36, 1.46, 1.4][L];
  if (L <= 2) h.pier(L <= 1 ? 0.3 : 0.42, jl, { w: 0.1, c: '#b08a55', post: bun('#a88a48'), r: 0.022, m: L <= 1 ? { k: 'wicker', c: K.rgb('#b89a5c') } : undefined, endH: 0.06, rope: false, cap: (u, v, z, end) => { if (end) ringPost(u, v, z - 0.04, 0.14); } });
  else { const jw = 0.12; h.box(0.48, -jw, -0.16, jl, jw, 0.046, M.mud('#a9794a')); h.box(0.48, -jw - 0.013, 0.042, jl + 0.013, jw + 0.013, 0.06, mud(C.mud2)); h.box(0.5, -jw - 0.003, -0.05, jl + 0.003, jw + 0.003, -0.022, tar); if (L >= 4) h.box(0.5, -jw - 0.004, 0.0, jl + 0.004, jw + 0.004, 0.036, K.mat.glaze(C.glaze)); for (const u of [0.86, jl - 0.06]) for (const sg of [-1, 1]) if (!(g && u > 1.2)) ringPost(u, sg * (jw - 0.02), 0.06, 0.13); h.coil(1.02, 0.03, 0.06, 0.9); }
  if (L === 3) h.crane(0.42, -0.36, 0.036, 0.58, { a: 0.35, r: 0.22, load: (u, v, z) => h.fish(u, v, z - 0.06, 0.9) });
  if (L >= 4) { // waterpoort: twee blauwe torens met een boog over het begin van de pier
    const bm = blueBrick(); const cm = g ? K.mat.gold() : plain('#e8c25a'); for (const sg of [-1, 1]) { const a = sg * 0.135; const b = sg * 0.29; const r = h.R(0.3, a, 0.49, b); s.box(r[0], r[1], 0, r[2], r[3], 0.58, bm); s.box(r[0] - 0.008, r[1] - 0.008, 0, r[2] + 0.008, r[3] + 0.008, 0.06, mud(C.mud2)); stepCrenels(s, ...r, 0.58, cm, 0.045, 0.05, 0.03); s.box(r[0] - 0.005, r[1] - 0.005, 0.5, r[2] + 0.005, r[3] + 0.005, 0.545, { k: 'frieze', pat: 'rose', z0: 0.5, z1: 0.545, n: 18, c: K.rgb('#2c5fae'), c2: K.rgb('#efe0b0'), c3: K.rgb('#e2b23a'), re: 0.5, gl: 1 }); const vc = (a + b) / 2;
      for (const z of [0.18, 0.36]) { for (const [n, c, m] of [['+u', 0.49, vc], ['-u', 0.3, vc]]) { const [f, q, w] = h.on(n, c, m); lion(s, f[1], q, w, z, f[0] === '+' ? 1 : -1, sg, L, 0.9); } const [f, q, w] = h.on(sg > 0 ? '+v' : '-v', b, 0.395); lion(s, f[1], q, w, z, f[0] === '+' ? 1 : -1, 1, L, 1.1); } }
    h.box(0.325, -0.14, 0.4, 0.465, 0.14, 0.52, bm); h.box(0.318, -0.14, 0.395, 0.472, 0.14, 0.408, cm); stepCrenels(s, ...h.R(0.325, -0.135, 0.465, 0.135), 0.52, cm, 0.04, 0.045, 0.03); for (const v of [-0.07, 0, 0.07]) for (const u of [0.468, 0.322]) { const [x, y] = P(u, v); s.ell(x, y, 0.465, 0.014, 0.014, 0.014, K.mat.gold()); }
  }
  // kruiken, vis, een ketel asfalt
  for (const [u, v, k] of L <= 2 ? [[0.22, -0.38, 1], [0.28, -0.33, 0.85], [0.2, -0.3, 0.8]] : [[0.24, -0.4, 1.05], [0.31, -0.42, 0.9], [0.24, -0.33, 0.85]]) { const [x, y] = P(u, v); jar(s, x, y, 0.012, k); } h.fish(0.3, L >= 4 ? 0.38 : 0.04, 0.014, 1); if (L >= 2) h.fish(0.24, L >= 4 ? 0.0 : 0.13, 0.014, 0.85); if (L === 3) { const [x, y] = P(0.3, 0.38); s.cyl(x, y, 0.05, 0.05, 0.1, K.mat.metal('#4a4038')); s.cyl(x, y, 0.042, 0.095, 0.103, tar); s.ell(x, y, 0.03, 0.05, 0.05, 0.03, plain('#e8781e')); }
  h.angler(g ? 1.16 : jl - 0.12, 0.02, L <= 2 ? 0.09 : 0.06, g ? -1 : 1, { body: '#a8642e', skin: 1, hat: '#8a3a2a' }); if (L >= 2) h.live(0.2, 0.0, { body: '#8a3a2a', carry: 'sack', skin: 2 }, 'walk', 0);
  if (L >= 4) { const [x, y] = P(0.44, 0.44); K.bannerCloth(s, x, y, 0.26, 0.26, C.blue, h.al); const [a, b] = P(-0.4, 0.45); if (!g) palm(s, a, b, 0, 0.5); }
  if (g) { // ziggoerat als lichttoren: vier trappen in rode, blauwe en witte steen, een trap opzij en een vuur bovenop
    const u = 1.58; const [x, y] = P(u, 0); h.box(u - 0.22, -0.2, -0.16, u + 0.2, 0.2, 0.06, M.mud('#a9794a')); h.box(u - 0.23, -0.21, 0.05, u + 0.21, 0.21, 0.08, mud(C.mud2)); let z = 0.08; const T = [[0.18, 0.26, mud('#b07a48')], [0.138, 0.22, blueBrick()], [0.1, 0.19, mud('#d2b07a')], [0.066, 0.15, blueBrick()]];
    T.forEach(([w, q, m], i) => { batter(s, x - w, y - w, x + w, y + w, z, z + q, 0.01, 0.01, m); s.box(x - w + 0.002, y - w + 0.002, z + q - 0.04, x + w - 0.002, y + w - 0.002, z + q - 0.012, i % 2 ? { k: 'frieze', pat: 'rose', z0: z + q - 0.04, z1: z + q - 0.012, n: 26, c: K.rgb('#2c5fae'), c2: K.rgb('#efe0b0'), c3: K.rgb('#e2b23a'), re: 0.4, gl: 1 } : K.mat.glaze(C.glaze, x, y)); stepCrenels(s, x - w + 0.008, y - w + 0.008, x + w - 0.008, y + w - 0.008, z + q, i === 3 ? K.mat.gold() : i ? plain('#e8c25a') : mud(C.mud2), 0.036, 0.036, 0.03);
      if (i < 2) for (const [a, b] of [[1, 1], [-1, 1], [1, -1]]) { const e = w - 0.024; const m = K.mat.plain('#6f8a3a'); s.ell(x + a * e, y + b * e, z + q + 0.01, 0.026, 0.026, 0.028, { k: 'foliage', c: K.rgb('#5f7a34'), f: 60 }); for (const d of [-0.05, 0, 0.05]) { const [px, py] = a === b ? [x + a * w, y + b * w + d] : [x + a * w + d, y + b * w]; s.rcone([px, py, z + q + 0.004], [px + a * 0.012, py + b * 0.012, z + q - 0.07 - Math.abs(d)], 0.012, 0.005, m); } } z += q; });
    h.pane('-u', u - 0.17, -0.04, 0.04, 0.08, 0.22, { k: 'door', sh: 2, c: K.rgb('#3a2616'), wc: K.rgb('#b07a48'), frame: K.rgb(C.blue) }, 0.014); for (const n of ['+x', '-x', '+y', '-y']) { const c = (n[1] === 'x' ? x : y) + (n[0] === '-' ? -1 : 1) * 0.094; pane(s, n, c, (n[1] === 'x' ? y : x) - 0.02, (n[1] === 'x' ? y : x) + 0.02, 0.62, 0.7, 'win', 0.012); }
    s.cyl(x, y, 0.045, z, z + 0.03, K.mat.gold()); s.frustum(x, y, 0.03, 0.055, z + 0.03, z + 0.065, K.mat.gold(), null, true); s.rcone([x, y, z + 0.08], [x + 0.005, y, z + 0.21], 0.04, 0.005, plain('#ff8a22')); s.rcone([x, y, z + 0.075], [x, y, z + 0.16], 0.028, 0.004, plain('#ffd25a')); A.glow = [x, y, z + 0.12];
  }
  return A;
}
// rieten zonnedak op het platte dak
function awningAt(s, x, y, q, z) { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box(x + a * q - 0.01, y + b * q - 0.01, z, x + a * q + 0.01, y + b * q + 0.01, z + 0.16, K.mat.wood('#6b4523')); s.box(x - q - 0.03, y - q - 0.03, z + 0.16, x + q + 0.03, y + q + 0.03, z + 0.18, K.mat.hay()); }

// Molen: een maalhuis met een quern (maalsteen) die een ezel rondtrekt, en een shadoef die water uit een kanaal
// schept. 1 een rieten afdak met een handquern; 2 een gewelfd maalhuis met een gevel met kantelen en de ezelmolen;
// 3 blauwe band, rozetten, nissen en een palm; 4 een gewelfde graanschuur opzij en een vaandel; 5 een torentje met
// gouden kantelen, een gouden rand op de maalsteen, leeuwen en vuurschalen.
function mill(s, st, L) {
  K.water(s, -0.49, 0.3, -0.02, 0.49, 0.04, C.foot);
  // shadoef bij het kanaal
  const wd = K.mat.wood('#6b4523');
  s.box(-0.2, 0.25, 0, -0.17, 0.28, 0.4, wd); s.box(-0.13, 0.25, 0, -0.1, 0.28, 0.4, wd); s.box(-0.21, 0.24, 0.38, -0.09, 0.29, 0.41, wd);
  s.cap([-0.4, 0.41, 0.22], [0.08, 0.14, 0.56], 0.01, K.mat.wood('#7a5129'));
  s.ell(0.07, 0.145, 0.55, 0.04, 0.04, 0.04, mud(C.dark));
  s.cap([-0.4, 0.41, 0.22], [-0.4, 0.41, 0.1], 0.003, plain('#cdbb92')); s.cyl(-0.4, 0.41, 0.03, 0.05, 0.1, K.mat.hay());
  if (L <= 1) {
    awning(s, -0.44, -0.44, 0.0, -0.04, 0.4, 1);
    s.box(-0.3, -0.3, 0, -0.14, -0.2, 0.06, K.mat.stone('#8a8072')); s.ell(-0.22, -0.25, 0.075, 0.05, 0.025, 0.02, K.mat.stone('#a39a89'));
    K.sacks(s, 0.12, -0.3); jar(s, 0.2, -0.12); jar(s, 0.28, -0.2, 0, 0.8);
    K.fig(s, 0.15, 0.05, { body: '#a07a4a', hat: '#e8d9b0' }, 'idle', 6);
    return {};
  }
  const x0 = -0.46; const x1 = 0.02; const y0 = -0.46; const y1 = -0.08; const H = 0.3 + L * 0.03; const z0 = 0.05;
  block(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, 0, z0, C.foot);
  block(s, x0, y0, x1, y1, z0, H);
  vault(s, 'x', x0, y0, x1, y1, H);
  // gevel met kantelen boven de voordeur
  block(s, x0, y1 - 0.04, x1, y1, H, H + 0.2, C.mud2);
  stepCrenels(s, x0, y1 - 0.04, x1, y1 - 0.04, H + 0.2, crenM(L), 0.06, 0.06, 0.05);
  door(s, 'y', y1, -0.27, -0.15, z0, z0 + 0.2, L, true);
  win(s, 'y', y1, -0.04, H - 0.1); win(s, 'x', x1, (y0 + y1) / 2, H - 0.14); win(s, 'x', x0 - 0.008, (y0 + y1) / 2, H - 0.14); win(s, 'y', y0 - 0.008, -0.22, H - 0.14);
  // ezelmolen: rond platform, liggende steen, draaiende steen, paal en boom
  const qx = 0.2; const qy = 0.12;
  s.cyl(qx, qy, 0.22, 0, 0.04, mud(C.foot));
  s.cyl(qx, qy, 0.11, 0.04, 0.12, K.mat.stone('#8a8072'));
  s.cyl(qx, qy, 0.08, 0.12, 0.19, K.mat.stone('#a39a89'));
  if (L >= 5) s.cyl(qx, qy, 0.083, 0.17, 0.19, K.mat.gold());
  s.cyl(qx, qy, 0.014, 0.19, 0.34, wd);
  K.donkey(s, qx, qy, 0.3, qx + 0.24, qy - 0.02, 0.7);
  K.sacks(s, 0.32, -0.3); jar(s, -0.06, 0.08);
  const A = {};
  if (L >= 3) {
    band(s, x0, y0, x1, y1, H - 0.08, 0.035); rosettes(s, x0, y0, x1, y1, H - 0.062, 3, L);
    niches(s, x0, y0, x1, y1, z0 + 0.02, H - 0.1, 3);
    band(s, x0, y1 - 0.04, x1, y1, H + 0.08, 0.035);
    palm(s, 0.44, -0.08, 0, 0.5);
  }
  if (L >= 4) { // gewelfde graanschuur rechts achteraan
    const ax0 = 0.1; const ax1 = 0.47; const ay0 = -0.47; const ay1 = -0.2;
    block(s, ax0, ay0, ax1, ay1, 0, 0.22, K.tint(C.mud, 0.04));
    vault(s, 'x', ax0, ay0, ax1, ay1, 0.22);
    door(s, 'x', ax1, -0.37, -0.29, 0, 0.11, L, true); win(s, 'y', ay1, 0.2, 0.1, 0.04, 0.06); win(s, 'y', ay0 - 0.008, 0.28, 0.1, 0.04, 0.06);
    K.bannerCloth(s, 0.46, -0.1, 0.26, 0.22, C.blue, 'x');
  }
  if (L >= 5) { // torentje met gouden kantelen
    const tx0 = x0; const tx1 = x0 + 0.16; const ty0 = y0; const ty1 = y0 + 0.16; const th = H + 0.36;
    block(s, tx0, ty0, tx1, ty1, H - 0.05, th, C.mud2);
    band(s, tx0, ty0, tx1, ty1, th - 0.1, 0.035);
    stepCrenels(s, tx0, ty0, tx1, ty1, th, K.mat.gold(), 0.045, 0.05, 0.03);
    win(s, 'y', ty1, (tx0 + tx1) / 2, th - 0.22, 0.035, 0.07); win(s, 'x', tx1, (ty0 + ty1) / 2, th - 0.22, 0.035, 0.07);
    A.flag = flag(s, (tx0 + tx1) / 2, (ty0 + ty1) / 2, th, 0.26);
    lion(s, 'y', y1 + 0.007, -0.38, H - 0.06, 1, 1, L, 0.7);
    brazier(s, -0.06, 0.28, 0, 0.18);
  }
  return A;
}

// Academie (2x2, 3 niveaus): een tablettenhuis (e-dubba): een leemhal met een boogdeur, kleitabletten te drogen op
// rekken en schrijvers op het erf. 1 de hal en de rekken; 2 een voet, een gewelfde schrijverskamer rechts en een
// getrapte sterrenwacht op het dak; 3 blauwe band, rozetten, gouden kantelen, een gouden ster, een kleine blauwe poort,
// leeuwen en vuurschalen. variant: bits voor wat er al onderzocht is (zoals de algemene academie).
function academy(s, st, L, v = 0) {
  const G = L + 2;
  yard(s, -0.98, -0.98, 0.98, 0.98, '#cdb586');
  const x0 = -0.9; const x1 = 0.3; const y0 = -0.9; const y1 = -0.08; const H = 0.56 + L * 0.06; const z0 = L >= 2 ? 0.06 : 0;
  if (L >= 2) block(s, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, 0, z0, C.foot);
  block(s, x0, y0, x1, y1, z0, H);
  crenels(s, x0, y0, x1, y1, H, L >= 3 ? 5 : 1, C.mud2, 0.07);
  niches(s, x0, y0, x1, y1, z0 + 0.03, H - 0.13, 4);
  const gx = -0.3;
  // poortje met twee pijlers
  for (const sx of [-1, 1]) block(s, gx + sx * 0.15 - 0.05, y1 - 0.02, gx + sx * 0.15 + 0.05, y1 + 0.06, 0, H + 0.1, C.mud2);
  door(s, 'y', y1, gx - 0.07, gx + 0.07, z0, z0 + 0.24, 2, true);
  for (const a of [x0 + 0.15, x1 - 0.15]) win(s, 'y', y1, a, H * 0.5, 0.06, 0.1);
  windows(s, x0, y0, x1, y1, H * 0.5, 'y+', 0.06, 0.1);
  // rekken met kleitabletten op het erf
  const rack = (x, y) => {
    for (const dx of [-0.13, 0.13]) s.box(x + dx - 0.01, y - 0.01, 0, x + dx + 0.01, y + 0.01, 0.14, K.mat.wood('#6b4523'));
    s.box(x - 0.15, y - 0.06, 0.12, x + 0.15, y + 0.06, 0.14, M.mud('#c8a878'));
  };
  rack(-0.7, 0.3); rack(-0.7, 0.55); if (L >= 2) rack(-0.3, 0.6);
  K.fig(s, -0.35, 0.25, { body: '#e8dcc0', hat: '#6a4a8a' }, 'idle', 0);
  K.fig(s, -0.05, 0.4, { body: '#2c4f7a', hat: '#e8dcc0' }, 'idle', 3);
  if (L >= 2) K.fig(s, 0.15, 0.15, { body: '#5b2a7a', look: 'noble' }, 'idle', 6);
  const A = { flag: flag(s, x1 - 0.08, y0 + 0.08, H, 0.36) };
  if (L >= 2) {
    // gewelfde schrijverskamer rechts
    const ax0 = 0.36; const ax1 = 0.92; const ay0 = -0.92; const ay1 = -0.34;
    block(s, ax0, ay0, ax1, ay1, 0, 0.36, K.tint(C.mud, 0.04));
    vault(s, 'y', ax0, ay0, ax1, ay1, 0.36);
    door(s, 'y', ay1, 0.58, 0.7, 0, 0.18, 2, true); win(s, 'x', ax1, -0.63, 0.18); win(s, 'y', ay0 - 0.008, 0.64, 0.18);
    // getrapte sterrenwacht op het dak (achteraan links)
    const T = [[-0.86, -0.86, -0.36, -0.42, 0.2], [-0.78, -0.8, -0.46, -0.5, 0.18]];
    let z = H;
    for (const [a0, b0, a1, b1, h] of T) { block(s, a0, b0, a1, b1, z, z + h, C.mud2); band(s, a0, b0, a1, b1, z + h - 0.06, 0.035); z += h; }
    win(s, 'y', -0.42, -0.61, H + 0.06, 0.05, 0.09); win(s, 'x', -0.36, -0.64, H + 0.06, 0.05, 0.09);
    stepCrenels(s, -0.78, -0.8, -0.46, -0.5, z, L >= 3 ? K.mat.gold() : mud(C.mud2), 0.05, 0.05, 0.035);
    A.flag = flag(s, -0.74, -0.76, z, 0.3);
    if (L >= 3) { // gouden ster van Isjtar op een paal
      s.cyl(-0.62, -0.65, 0.01, z, z + 0.18, K.mat.metal('#3a3c40'));
      s.ell(-0.62, -0.65, z + 0.22, 0.05, 0.05, 0.05, K.mat.gold());
      s.box(-0.69, -0.655, z + 0.21, -0.55, -0.645, z + 0.23, K.mat.gold()); s.box(-0.625, -0.72, z + 0.21, -0.615, -0.58, z + 0.23, K.mat.gold());
      s.box(-0.625, -0.655, z + 0.15, -0.615, -0.645, z + 0.29, K.mat.gold());
    }
  }
  if (L >= 3) {
    band(s, x0, y0, x1, y1, H - 0.1, 0.045); rosettes(s, x0, y0, x1, y1, H - 0.078, 4, G);
    for (const sx of [-1, 1]) lion(s, 'y', y1 + 0.007, gx + sx * 0.34, H - 0.2, 1, -sx, G, 0.8);
    lion(s, 'x', x1 + 0.007, -0.5, H - 0.2, 1, 1, G);
    ishtar(s, -0.3, 0.98, 0.26, 0.5, 0.14, G);
    for (const x of [-0.72, 0.12]) brazier(s, x, 0.88, 0, 0.22);
    K.bannerCloth(s, 0.94, -0.2, 0.3, 0.26, C.blue, 'x');
  }
  // wat er al onderzocht is, staat buiten
  if (v & 1) { s.box(0.55, -0.2, 0, 0.85, -0.12, 0.2, K.mat.wood('#6b4523')); s.box(0.56, -0.12, 0.03, 0.84, -0.115, 0.19, M.mud('#d6b88a')); }
  if (v & 2) K.target(s, 0.82, 0.25);
  if (v & 4) { s.cyl(0.55, 0.62, 0.012, 0, 0.32, K.mat.wood('#5a3a1e')); s.ell(0.55, 0.62, 0.26, 0.05, 0.06, 0.07, K.mat.metal('#aab1bb')); s.ell(0.55, 0.62, 0.35, 0.03, 0.03, 0.035, K.mat.metal('#c9ced6')); }
  if (v & 8) { s.cyl(0.4, 0.15, 0.06, 0, 0.1, K.mat.metal('#3a3c40')); s.cyl(0.4, 0.15, 0.05, 0.09, 0.105, plain('#2a1d12')); A.smoke = [0.4, 0.15, 0.12]; }
  return A;
}

// Gildehuis (2x2): de hal van de kooplieden (karum) met boogopeningen vooraan, waren op het erf. 1 de hal met
// kantelen en balen; 2 een voet en twee gewelfde pakhuizen rechts, een kar; 3 blauwe band met rozetten, nissen en een
// gestreept afdak; 4 een rekenkamer vooraan rechts en vaandels; 5 een toren met gouden kantelen, leeuwen en vuurschalen.
// Zuil van Hammurabi: zwarte steen vol wetten, bovenaan de koning voor de zonnegod
function stele(s, x, y, h, g) { const m = { k: 'rock', c: K.rgb('#34322f') }; const w = 0.085; s.box(x - 0.13, y - 0.09, 0, x + 0.13, y + 0.09, 0.06, mud(C.mud2)); s.box(x - w, y - 0.035, 0.06, x + w, y + 0.035, h, m); s.hcyl('y', x, h, w, y - 0.035, y + 0.035, m); for (const sg of [1, -1]) { const f = sg > 0 ? '+y' : '-y'; const c = y + sg * 0.035; for (let i = 0; i < 9; i++) { const z = 0.1 + (i * (h - 0.2)) / 9; pane(s, f, c, x - w + 0.012, x + w - 0.012, z, z + (h - 0.2) / 14, { k: 'frieze', pat: 'glyph', seq: 1, z0: z, z1: z + (h - 0.2) / 14, n: 42, c: K.rgb('#34322f'), c2: K.rgb(g ? '#d9a83a' : '#8f897c'), c3: K.rgb(g ? '#d9a83a' : '#8f897c'), re: 0.6 }, 0.004); } for (const [a, r] of [[-0.036, 0.016], [0.036, 0.019]]) { s.rcone([x + a, c + sg * 0.004, h - 0.06], [x + a, c + sg * 0.004, h + 0.0], r, r * 0.7, g ? K.mat.gold() : K.mat.stone('#6a665c')); s.ell(x + a, c + sg * 0.006, h + 0.024, 0.013, 0.01, 0.015, g ? K.mat.gold() : K.mat.stone('#6a665c')); } } }
function guild(s, st, L) {
  K.paving(s, -0.98, -0.98, 0.98, 0.98, '#d2bf96');
  const x0 = -0.9; const x1 = 0.3; const y0 = -0.9; const y1 = -0.02; const H = 0.58 + L * 0.05; const z0 = L >= 2 ? 0.06 : 0;
  if (L >= 2) block(s, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, 0, z0, C.foot);
  block(s, x0, y0, x1, y1, z0, H);
  crenels(s, x0, y0, x1, y1, H, L, C.mud2, 0.07);
  for (const a of [-0.66, -0.3, 0.06]) door(s, 'y', y1, a - 0.07, a + 0.07, z0, z0 + 0.2, L, true);
  for (const a of [-0.66, -0.3, 0.06]) win(s, 'y', y1, a, H - 0.2, 0.05, 0.08);
  windows(s, x0, y0, x1, y1, H * 0.5, 'y+', 0.06, 0.1);
  if (L <= 1) s.box(x0 + 0.1, y0 + 0.1, H, x0 + 0.6, y0 + 0.5, H + 0.02, K.mat.hay());
  // waren op het erf
  for (const [x, y] of [[-0.75, 0.3], [-0.62, 0.36]]) s.box(x - 0.06, y - 0.045, 0, x + 0.06, y + 0.045, 0.1, K.mat.cloth('#a8743f'));
  s.box(-0.69, 0.3, 0.1, -0.57, 0.39, 0.18, K.mat.cloth('#2c5fae'));
  jar(s, -0.4, 0.55); jar(s, -0.32, 0.6, 0, 0.8); K.sacks(s, 0.0, 0.62);
  K.fig(s, -0.15, 0.3, { body: '#7a5a2b', hat: '#e8d9b0' }, 'idle', 0);
  if (L >= 2) {
    for (const [a0, a1] of [[0.38, 0.64], [0.66, 0.92]]) {
      block(s, a0, -0.92, a1, -0.3, 0, 0.36, K.tint(C.mud, 0.04)); vault(s, 'y', a0, -0.92, a1, -0.3, 0.36);
      door(s, 'y', -0.3, (a0 + a1) / 2 - 0.045, (a0 + a1) / 2 + 0.045, 0, 0.16, L, true);
    }
    win(s, 'x', 0.92, -0.6, 0.18);
    K.cart(s, 0.5, 0.0, 'crates');
    K.fig(s, 0.15, 0.55, { body: '#2e6a6a', skin: 2 }, 'idle', 4);
  }
  if (L >= 3) {
    band(s, x0, y0, x1, y1, H - 0.1, 0.045); rosettes(s, x0, y0, x1, y1, H - 0.078, 4, L);
    niches(s, x0, y0, x1, y1, z0 + 0.25, H - 0.13, 4);
    awning(s, -0.9, 0.55, -0.5, 0.9, 0.28, L);
    for (const [x, y] of [[-0.8, 0.65], [-0.62, 0.78]]) jar(s, x, y);
    K.fig(s, 0.3, 0.75, { body: '#2c5fae', skin: 1, carry: 'gold' }, 'idle', 2);
  }
  stele(s, 0.24, 0.24, L >= 3 ? 0.62 : 0.5, L >= 5); if (L >= 3) for (const x of [-0.53, -0.07]) lamassu(s, x, 0.13, 0.78, L >= 5 ? K.mat.stone('#e6d9bc') : mud('#d6b983'), 'y', L >= 5 ? K.mat.gold() : null);
  let fl = flag(s, x0 + 0.12, y0 + 0.12, H, 0.42);
  if (L >= 4) { // rekenkamer vooraan rechts
    const ax0 = 0.42; const ax1 = 0.9; const ay0 = 0.3; const ay1 = 0.72; const ah = 0.4;
    block(s, ax0, ay0, ax1, ay1, 0, ah, C.mud2);
    crenels(s, ax0, ay0, ax1, ay1, ah, L, C.mud2, 0.06);
    band(s, ax0, ay0, ax1, ay1, ah - 0.09, 0.035);
    door(s, 'y', ay1, 0.6, 0.72, 0, 0.18, L, true); win(s, 'x', ax1, 0.51, 0.18); win(s, 'x', ax0 - 0.008, 0.51, 0.18); win(s, 'y', ay0 - 0.008, 0.66, 0.18);
    K.bannerCloth(s, 0.95, -0.15, 0.3, 0.26, C.blue, 'x'); K.bannerCloth(s, -0.95, 0.95, 0.3, 0.26, C.blue, 'y');
  }
  if (L >= 5) { // toren achteraan links
    const tx0 = x0; const tx1 = x0 + 0.28; const ty0 = y0; const ty1 = y0 + 0.28; const th = H + 0.42;
    block(s, tx0, ty0, tx1, ty1, H - 0.05, th, C.mud2);
    band(s, tx0, ty0, tx1, ty1, th - 0.12, 0.04); rosettes(s, tx0, ty0, tx1, ty1, th - 0.1, 1, L);
    stepCrenels(s, tx0, ty0, tx1, ty1, th, K.mat.gold(), 0.05, 0.055, 0.035);
    windows(s, tx0, ty0, tx1, ty1, th - 0.3, '', 0.04, 0.08);
    fl = flag(s, tx0 + 0.06, ty0 + 0.06, th, 0.34);
    brazier(s, tx1 - 0.08, ty1 - 0.08, th, 0.06);
    for (const sx of [-1, 1]) lion(s, 'y', y1 + 0.007, -0.48 + sx * 0.18, H - 0.2, 1, -sx, L);
    lion(s, 'x', x1 + 0.007, -0.45, H - 0.2, 1, 1, L);
    for (const x of [-0.78, 0.14]) brazier(s, x, 0.12, 0, 0.2);
  }
  return { flag: fl };
}

// Bouwloods (2x2, 3 niveaus): de werf van de steenbakkers: lemen tichels die drogen in de zon, stapels baksteen, een
// muur in de steigers. 1 een rieten afdak en tichels op het veld; 2 een oven (rook), een leemmuur met kantelen en een
// hijsbalk; 3 een gesloten werkplaats met een blauwe band en gouden kantelen, blauw geglazuurde stenen en een blauwe
// toren in de steigers met een leeuw.
function lodge(s, st, L) {
  const G = L + 2;
  yard(s, -0.98, -0.98, 0.98, 0.98, '#c2a274');
  const x0 = -0.9; const x1 = -0.1; const y0 = -0.9; const y1 = -0.35; const h = 0.42 + L * 0.06;
  if (L >= 3) {
    block(s, x0, y0, x1, y1, 0, h);
    crenels(s, x0, y0, x1, y1, h, 5, C.mud2, 0.07);
    band(s, x0, y0, x1, y1, h - 0.1, 0.04); rosettes(s, x0, y0, x1, y1, h - 0.08, 3, G);
    door(s, 'y', y1, -0.62, -0.48, 0, 0.24, G, true);
    windows(s, x0, y0, x1, y1, h * 0.5, 'y+', 0.06, 0.1); win(s, 'y', y1, -0.25, h * 0.5);
  } else {
    awning(s, x0 + 0.04, y0 + 0.14, x1, y1, h, 1);
    if (L >= 2) {
      block(s, x0, y0, x1 + 0.04, y0 + 0.1, 0, h + 0.04); block(s, x0, y0 + 0.1, x0 + 0.1, y1, 0, h + 0.04);
      stepCrenels(s, x0, y0, x1 + 0.04, y0 + 0.1, h + 0.04, mud(C.mud2), 0.06, 0.06, 0.05);
      win(s, 'y', y0 - 0.008, -0.5, h * 0.5); win(s, 'x', x0 - 0.008, -0.62, h * 0.5);
    }
    // houten vormbak en een hoop stro onder het afdak
    s.box(-0.7, -0.6, 0, -0.45, -0.5, 0.06, K.mat.wood('#7a5129'));
    s.ell(-0.3, -0.62, 0.05, 0.12, 0.1, 0.08, K.mat.hay());
  }
  // tichels die drogen op het veld (rijen lemen stenen)
  const rows = L >= 2 ? 3 : 2;
  for (let k = 0; k < rows; k++) s.box(-0.88, 0.0 + k * 0.16, 0, -0.18, 0.1 + k * 0.16, 0.035, M.mud('#b48a58'));
  // stapels baksteen
  const stack = (x, y, hh = 0.14, c = '#a8784a') => s.box(x - 0.08, y - 0.06, 0, x + 0.08, y + 0.06, hh, M.mud(c));
  stack(0.05, -0.75); stack(0.25, -0.75, 0.1);
  if (L >= 2) { stack(0.05, -0.55, 0.18); stack(-0.1, 0.65, 0.12, '#9a6a40'); }
  // muur in de steigers (vanaf 3 een blauwe toren)
  const wx0 = 0.3; const wx1 = 0.85; const wy0 = 0.35; const wy1 = 0.58; const wh = 0.28 + L * 0.08;
  s.box(wx0, wy0, 0, wx1, wy1, wh, L >= 3 ? blueBrick() : mud(C.mud));
  if (L >= 3) { lion(s, 'y', wy1, 0.57, wh * 0.5, 1, 1, G); s.box(wx0, wy0, wh - 0.04, wx0 + 0.25, wy1, wh, mud(C.mud2)); }
  const pm = K.mat.wood('#6b4523');
  for (const x of [wx0 - 0.03, (wx0 + wx1) / 2, wx1 + 0.03]) for (const y of [wy0 - 0.04, wy1 + 0.04]) s.box(x - 0.01, y - 0.01, 0, x + 0.01, y + 0.01, wh + 0.16, pm);
  s.box(wx0 - 0.05, wy1, wh - 0.06, wx1 + 0.05, wy1 + 0.07, wh - 0.04, K.mat.wood('#8a5f33'));
  s.box(wx0 - 0.05, wy0 - 0.07, wh - 0.06, wx1 + 0.05, wy0, wh - 0.04, K.mat.wood('#8a5f33'));
  K.fig(s, 0.1, 0.25, { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hammer' }, 'work', 3);
  K.fig(s, -0.5, 0.55, { body: '#a07a4a' }, 'work', 1);
  const A = {};
  if (L >= 2) { // oven
    const kx = 0.55; const ky = -0.55;
    s.cyl(kx, ky, 0.17, 0, 0.26, mud(C.dark));
    s.ell(kx, ky, 0.26, 0.17, 0.17, 0.12, mud(C.dark), 0.26);
    s.win('y', ky + 0.165, kx - 0.05, kx + 0.05, 0.02, 0.12, plain('#ff8a2a', true));
    s.win('x', kx + 0.165, ky - 0.04, ky + 0.04, 0.02, 0.1, plain('#ff8a2a', true));
    s.cyl(kx, ky, 0.035, 0.32, 0.4, mud(C.dark));
    A.smoke = [kx, ky, 0.4];
    K.hoist(s, 0.12, 0.25, 0.7, 'crate', 1);
    K.cart(s, 0.5, -0.05, 'stone');
  }
  if (L >= 3) {
    stack(0.25, -0.55, 0.16, '#2d5fb0'); stack(-0.12, 0.85, 0.1, '#2d5fb0');
    K.bannerCloth(s, 0.94, 0.9, 0.3, 0.26, C.blue, 'y');
    A.flag = flag(s, x0 + 0.08, y0 + 0.08, h, 0.36);
  }
  return A;
}

// Adelshof (2x2, 3 niveaus): een paleis met een troonzaalgevel. 1 een paleisblok met kantelen en nissen, twee
// poorttorens, een gewelfde vleugel rechts, palmen en een vijver; 2 een blauwe geglazuurde gevel met gele zuilen en
// leeuwen, een bovenverdieping en hoektorens; 3 gouden kantelen, een daktuin met een paviljoen, vuurschalen en vaandels.
function court(s, st, L) {
  const G = L + 2;
  K.paving(s, -0.98, -0.98, 0.98, 0.98, '#d8c49a');
  const x0 = -0.92; const x1 = 0.45; const y0 = -0.92; const y1 = -0.15; const H = 0.56 + L * 0.06; const z0 = 0.06;
  block(s, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, 0, z0, C.foot);
  block(s, x0, y0, x1, y1, z0, H);
  crenels(s, x0, y0, x1, y1, H, L >= 3 ? 5 : 1, C.mud2, 0.09);
  niches(s, x0, y0, x1, y1, z0 + 0.03, H - 0.13, 4);
  band(s, x0, y0, x1, y1, H - 0.1, 0.045);
  const gx = -0.24;
  if (L >= 2) { // troonzaalgevel: blauw met gele zuilen en leeuwen
    s.box(gx - 0.5, y1, z0 + 0.04, gx + 0.5, y1 + 0.012, H - 0.12, K.mat.glaze(C.glaze, gx, y1));
    for (const a of [-0.44, -0.3, 0.3, 0.44]) { s.box(gx + a - 0.012, y1 + 0.01, z0 + 0.06, gx + a + 0.012, y1 + 0.02, H - 0.18, plain('#e8c25a')); s.ell(gx + a, y1 + 0.016, H - 0.17, 0.035, 0.008, 0.02, M.foliage('#5d8f2e')); }
    for (const sx of [-1, 1]) lion(s, 'y', y1 + 0.012, gx + sx * 0.37, z0 + 0.1, 1, -sx, G, 0.9);
    rosettes(s, gx - 0.5, y1 - 0.01, gx + 0.5, y1 + 0.01, H - 0.15, 4, G);
  }
  // poorttorens met een boogdeur ertussen
  for (const sx of [-1, 1]) {
    const tx0 = gx + sx * 0.16 - 0.06; const tx1 = tx0 + 0.12;
    block(s, tx0, y1 - 0.02, tx1, y1 + 0.08, 0, H + 0.16, C.mud2);
    stepCrenels(s, tx0, y1 - 0.02, tx1, y1 + 0.08, H + 0.16, crenM(G), 0.045, 0.05, 0.03);
    band(s, tx0, y1 - 0.02, tx1, y1 + 0.08, H + 0.04, 0.035);
  }
  door(s, 'y', y1, gx - 0.08, gx + 0.08, z0, z0 + 0.24, 2, true);
  windows(s, x0, y0, x1, y1, H * 0.55, 'y+', 0.06, 0.1);
  for (const a of [x0 + 0.15, x1 - 0.12]) win(s, 'y', y1, a, H * 0.55, 0.06, 0.1);
  // gewelfde vleugel rechts
  const ax0 = 0.5; const ax1 = 0.94; const ay0 = -0.94; const ay1 = -0.25;
  block(s, ax0, ay0, ax1, ay1, 0, 0.4, K.tint(C.mud, 0.04)); vault(s, 'y', ax0, ay0, ax1, ay1, 0.4);
  door(s, 'y', ay1, 0.66, 0.78, 0, 0.2, 2, true); win(s, 'x', ax1, -0.6, 0.2); win(s, 'y', ay0 - 0.008, 0.72, 0.2);
  // erehof: vijver, palmen, wachters
  K.water(s, -0.55, 0.25, 0.1, 0.6, 0.05, '#d6b27a');
  palm(s, -0.75, 0.35, 0, 0.6); palm(s, 0.3, 0.45, 0, 0.55);
  for (const x of [gx - 0.3, gx + 0.3]) K.fig(s, x, 0.08, { body: '#5b6b85', helmet: '#c9ced6', weapon: 'spear', armor: true, team: C.blue }, 'idle', 0);
  K.fig(s, 0.45, 0.1, { body: '#7a2b5a', look: 'noble' }, 'idle', 2);
  const A = { flag: flag(s, x1 - 0.1, y0 + 0.1, H, 0.42) };
  if (L >= 2) { // bovenverdieping en hoektorens achteraan
    const ux0 = -0.82; const ux1 = 0.1; const uy0 = -0.84; const uy1 = -0.4; const uh = H + 0.26;
    block(s, ux0, uy0, ux1, uy1, H, uh, K.tint(C.mud, 0.03));
    crenels(s, ux0, uy0, ux1, uy1, uh, L >= 3 ? 5 : 1, C.mud2, 0.08);
    band(s, ux0, uy0, ux1, uy1, uh - 0.08, 0.035);
    windows(s, ux0, uy0, ux1, uy1, H + 0.08, '', 0.05, 0.09); win(s, 'y', uy1, -0.6, H + 0.08, 0.05, 0.09); win(s, 'y', uy1, -0.1, H + 0.08, 0.05, 0.09);
    for (const [tx, ty] of [[x1 - 0.1, y0 + 0.1], [x0 + 0.1, y1 - 0.1]]) {
      const th = H + 0.38;
      block(s, tx - 0.1, ty - 0.1, tx + 0.1, ty + 0.1, H - 0.05, th, C.mud2);
      band(s, tx - 0.1, ty - 0.1, tx + 0.1, ty + 0.1, th - 0.1, 0.035);
      stepCrenels(s, tx - 0.1, ty - 0.1, tx + 0.1, ty + 0.1, th, crenM(G), 0.045, 0.05, 0.03);
      win(s, 'y', ty + 0.1, tx, th - 0.24, 0.035, 0.08); win(s, 'x', tx + 0.1, ty, th - 0.24, 0.035, 0.08);
    }
    A.flag = flag(s, x1 - 0.1, y0 + 0.1, H + 0.38, 0.36);
    K.horse(K.figXf(s, 0.6, 0.6), { horse: '#efe6d6', noRider: true }, 'idle', 0);
  }
  if (L >= 3) { // daktuin met een paviljoen
    s.box(-0.1, -0.36, H, 0.42, -0.2, H + 0.06, M.foliage('#4a7a2c', '#6a9a3a'));
    palm(s, 0.3, -0.3, H, 0.36);
    const px = -0.36; const py = -0.62; const pz = H + 0.26; const p = 0.12;
    for (const [dx, dy] of [[-p, -p], [p, -p], [-p, p], [p, p]]) s.cyl(px + dx, py + dy, 0.022, pz, pz + 0.2, mud(C.mud2));
    s.box(px - p - 0.04, py - p - 0.04, pz + 0.2, px + p + 0.04, py + p + 0.04, pz + 0.25, K.mat.glaze(C.glaze, px, py));
    stepCrenels(s, px - p - 0.04, py - p - 0.04, px + p + 0.04, py + p + 0.04, pz + 0.25, K.mat.gold(), 0.05, 0.055, 0.04);
    A.glow = brazier(s, px, py, pz, 0.08);
    for (const x of [gx - 0.17, gx + 0.17]) brazier(s, x, 0.12, 0, 0.2);
    K.bannerCloth(s, 0.95, 0.0, 0.34, 0.3, C.blue, 'x'); K.bannerCloth(s, -0.95, 0.92, 0.34, 0.3, C.blue, 'y');
    for (const [x, y] of [[0.75, 0.85], [-0.85, 0.85]]) K.statue(s, x, y, true, 0.28);
  }
  return A;
}

// Kathedraal (Esagila, 3 niveaus, ontworpen op -1..1): een tempel van leemsteen met getrapte kantelen en nissen, de
// cella van Mardoek erbovenop en een poort vooraan, op een omheind hof. 1 leem, de poort ook; 2 de poort en de cella
// blauw, hoektorens, banden met rozetten, een hofmuur met palmen; 3 goud op elke kantelenrij, een gouden heiligdom
// bovenop, leeuwen, vuurschalen, beelden en vaandels.
function cathedral(s, st, L) {
  const G = L + 2;
  K.paving(s, -0.99, -0.99, 0.99, 0.99, '#d6c096', 0.012);
  const cx = -0.1;
  const x0 = -0.78; const x1 = 0.58; const y0 = -0.9; const y1 = 0.22; const H = 0.4 + L * 0.04; const z0 = 0.05;
  s.box(x0 - 0.05, y0 - 0.05, 0, x1 + 0.05, y1 + 0.05, z0, mud(C.foot));
  block(s, x0, y0, x1, y1, z0, H);
  niches(s, x0, y0, x1, y1, z0 + 0.03, H - 0.1, 6);
  crenels(s, x0, y0, x1, y1, H, L >= 3 ? 5 : 1, C.mud2, 0.08);
  door(s, 'y', y1, cx - 0.09, cx + 0.09, z0, z0 + 0.22, 2, true);
  windows(s, x0, y0, x1, y1, H * 0.55, 'y+', 0.05, 0.1);
  if (L >= 2) { band(s, x0, y0, x1, y1, H - 0.08, 0.04); rosettes(s, x0, y0, x1, y1, H - 0.06, 5, G); }
  // hoektorens
  if (L >= 2) for (const [tx, ty] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    const th = H + 0.14;
    block(s, tx - 0.09, ty - 0.09, tx + 0.09, ty + 0.09, 0, th, C.mud2);
    stepCrenels(s, tx - 0.09, ty - 0.09, tx + 0.09, ty + 0.09, th, crenM(G), 0.045, 0.05, 0.03);
    band(s, tx - 0.09, ty - 0.09, tx + 0.09, ty + 0.09, th - 0.1, 0.035);
  }
  // cella van Mardoek bovenop
  const c0 = -0.5; const c1 = 0.3; const d0 = -0.7; const d1 = -0.05; const ch = H + 0.3 + L * 0.02;
  s.box(c0, d0, H, c1, d1, ch, L >= 2 ? blueBrick() : mud(C.mud2));
  niches(s, c0, d0, c1, d1, H + 0.03, ch - 0.08, 4, L >= 2 ? '#24508f' : C.dark);
  door(s, 'y', d1, cx - 0.06, cx + 0.06, H, H + 0.16, 2, true);
  for (const [f, c, a] of [['x', c1, (d0 + d1) / 2], ['x', c0 - 0.008, (d0 + d1) / 2], ['y', d0 - 0.008, cx]]) win(s, f, c, a, H + 0.1, 0.05, 0.1);
  stepCrenels(s, c0, d0, c1, d1, ch, L >= 3 ? K.mat.gold() : L >= 2 ? plain('#e8c25a') : mud(C.mud2), 0.07, 0.07, 0.05);
  if (L >= 2) for (const sx of [-1, 1]) lion(s, 'y', d1 + 0.004, cx + sx * 0.22, H + 0.14, 1, -sx, G, 0.9);
  let top = ch;
  // heiligdom bovenop (2: leem; 3: blauw met goud)
  const e0 = -0.26; const e1 = 0.06; const f0 = -0.52; const f1 = -0.22; const eh = top + 0.2 + L * 0.03;
  s.box(e0, f0, top, e1, f1, eh, L >= 3 ? K.mat.glaze('#3a7ad0', cx, -0.37) : mud(C.mud));
  win(s, 'y', f1, cx, top + 0.06, 0.05, 0.1); win(s, 'x', e1, (f0 + f1) / 2, top + 0.06, 0.05, 0.1);
  stepCrenels(s, e0, f0, e1, f1, eh, L >= 3 ? K.mat.gold() : mud(C.mud2), 0.05, 0.06, 0.035);
  top = eh;
  const A = {};
  if (L >= 3) { // gouden hoorns en een gouden schaal met vuur
    for (const [x, y] of [[e0, f1], [e1, f1], [e1, f0], [e0, f0]]) s.cone(x, y, 0.03, eh, eh + 0.12, K.mat.gold());
    A.glow = brazier(s, cx, (f0 + f1) / 2, eh, 0.08);
  } else A.glow = [cx, (f0 + f1) / 2, eh + 0.05];
  // poort vooraan en een hofmuur
  ishtar(s, cx, 0.97, 0.36, 0.5 + L * 0.06, 0.2, G, L >= 2 ? blueBrick() : mud(C.mud2));
  if (L >= 2) {
    const m = mud(C.mud); const wh = 0.22;
    s.box(-0.97, 0.84, 0, cx - 0.36, 0.92, wh, m); s.box(cx + 0.36, 0.84, 0, 0.97, 0.92, wh, m);
    s.box(-0.97, -0.6, 0, -0.89, 0.92, wh, m); s.box(0.89, -0.6, 0, 0.97, 0.92, wh, m);
    for (const [a0, b0, a1, b1] of [[-0.97, 0.84, cx - 0.36, 0.92], [cx + 0.36, 0.84, 0.97, 0.92], [-0.97, -0.6, -0.89, 0.84], [0.89, -0.6, 0.97, 0.84]]) s.box(a0 - 0.01, b0 - 0.01, wh, a1 + 0.01, b1 + 0.01, wh + 0.03, L >= 3 ? K.mat.glaze(C.glaze, 0, 0) : mud(C.mud2));
    for (const [x, y] of [[-0.75, 0.55], [0.55, 0.55]]) palm(s, x, y, 0, 0.5);
    for (const x of [cx - 0.5, cx + 0.5]) brazier(s, x, 0.72, 0, 0.24);
  }
  if (L >= 3) {
    for (const [x, y] of [[-0.55, 0.42], [0.35, 0.42]]) K.statue(s, x, y, true, 0.3);
    lion(s, 'x', x1 + 0.007, -0.6, H - 0.18, 1, 1, G); lion(s, 'x', x1 + 0.007, -0.1, H - 0.18, 1, -1, G);
    K.bannerCloth(s, -0.93, 0.95, 0.4, 0.34, C.blue, 'y'); K.bannerCloth(s, 0.93, -0.65, 0.4, 0.34, C.blue, 'x');
    A.flag = flag(s, x1, y0, H + 0.14, 0.4);
  } else A.flag = flag(s, x1 - 0.1, y0 + 0.1, H, 0.36);
  return A;
}


// ---------- nog twee soorten huizen ----------
// Soort 1: het rietenhuis van de moerassen (mudhif): bogen van gebundeld riet met een gewelf van matten; 2 langer, op een eiland van riet; 3 een
// voorgevel van blauw geglazuurde steen; 4 een tweede hal en een boot; 5 goud en vuurschalen.
function mudhif(s, L) {
  const g = L >= 5; const A = {}; const rd = (c = '#c9ab62') => ({ k: 'thatch', c: K.rgb(c) }); const bun = (c = '#a88a48') => ({ k: 'bark', c: K.rgb(c) }); if (L >= 2) { s.box(-0.47, -0.47, 0, 0.47, 0.47, 0.012, { k: 'water' }); s.box(-0.44, -0.45, 0, L >= 4 ? 0.45 : 0.3, 0.34, 0.03, { k: 'wicker', c: K.rgb('#b89a5c') }); } else yard(s, -0.45, -0.45, 0.45, 0.45);
  const zb = L >= 2 ? 0.03 : 0; const hall = (cx, r, y0, y1, h, n, face) => { // gewelf langs y
    const N = 9; const P = (i, q = r, hh = h) => { const a = (i / N) * Math.PI; return [cx + Math.cos(a) * q * (0.9 + 0.1 * Math.abs(Math.cos(a))), zb + Math.pow(Math.sin(a), 0.75) * hh]; }; for (let i = 0; i < N; i++) { const a = P(i); const b = P(i + 1); hull(s, [[a[0], y0, a[1]], [b[0], y0, b[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [cx, y0, zb], [cx, y1, zb]], rd(i % 2 ? '#c9ab62' : '#bfa058')); }
    for (let k = 0; k <= n; k++) { const y = y0 + ((y1 - y0) * k) / n; for (let i = 0; i < N; i++) { const a = P(i, r + 0.008, h + 0.008); const b = P(i + 1, r + 0.008, h + 0.008); s.cap([a[0], y, a[1]], [b[0], y, b[1]], 0.018, bun()); } }
    if (face) for (const [f, c] of [['+y', y1], ['-y', y0]]) { pane(s, f, c, cx - r * 0.72, cx + r * 0.72, zb, zb + h * 0.62, { k: 'wicker', c: K.rgb('#b08e4e') }, 0.012); for (const d of [-0.45, 0.45]) pane(s, f, c, cx + d * r - 0.03, cx + d * r + 0.03, zb + h * 0.25, zb + h * 0.5, { k: 'win', lat: 2, frame: K.rgb('#8a6a34') }, 0.018); pane(s, f, c, cx - 0.05, cx + 0.05, zb, zb + h * 0.55, f === '+y' ? plain('#2a1c12') : { k: 'win', lat: 2, frame: K.rgb('#8a6a34') }, 0.02); } };
  if (L === 1) { hall(-0.04, 0.24, -0.34, 0.16, 0.36, 3, true); for (const x of [-0.27, 0.19]) { s.cyl(x, 0.19, 0.03, 0, 0.4, bun()); s.cone(x, 0.19, 0.045, 0.4, 0.5, rd('#b59a52')); } jar(s, 0.34, 0.24); jar(s, 0.4, 0.16, 0, 0.8); s.box(-0.42, 0.28, 0, -0.24, 0.42, 0.03, rd()); A.smoke = [-0.04, -0.1, 0.4]; return A; }
  const cx = L >= 4 ? -0.18 : -0.08; const r = L >= 4 ? 0.22 : 0.25; const y1 = 0.2; hall(cx, r, -0.4, y1, 0.44, L >= 3 ? 5 : 4, L < 3); A.smoke = [cx, -0.2, 0.5];
  if (L < 3) { for (const x of [cx - r - 0.02, cx + r + 0.02]) { s.cyl(x, y1 + 0.03, 0.034, 0, 0.52, bun()); s.cone(x, y1 + 0.03, 0.05, 0.52, 0.64, rd('#b59a52')); } }
  else { // gevel van geglazuurde steen met een boogpoort, tussen twee rietbundels
    const w = r + 0.03; for (const [y, f, c] of [[y1, '+y', y1 + 0.07], [-0.47, '-y', -0.47]]) { s.box(cx - w, y, zb, cx + w, y + 0.07, 0.48, f === '+y' ? blueBrick() : mud(C.mud2)); if (f === '+y') { pane(s, f, c, cx - w, cx + w, 0.4, 0.46, { k: 'frieze', pat: 'rose', z0: 0.4, z1: 0.46, n: 14, c: K.rgb('#2c5fae'), c2: K.rgb('#efe0b0'), c3: K.rgb('#e2b23a'), re: 0.6, gl: 1 }, 0.007); pane(s, f, c, cx - 0.085, cx + 0.085, zb, 0.34, { k: 'door', sh: 2, c: K.rgb('#4a2e1a'), wc: K.rgb('#2d5fb0'), wg: true, frame: K.rgb(g ? '#e2b23a' : '#c9a46c') }, 0.014); lion(s, 'y', c, cx - w * 0.72, 0.14, 1, 1, L, 0.8); lion(s, 'y', c, cx + w * 0.72, 0.14, 1, -1, L, 0.8); } else pane(s, f, c, cx - 0.06, cx + 0.06, 0.14, 0.26, { k: 'win', lat: 2, frame: K.rgb('#8a6a34') }, 0.012); stepCrenels(s, cx - w, y, cx + w, y + 0.07, 0.48, g ? K.mat.gold() : f === '+y' ? plain('#e8c25a') : mud(C.mud2), 0.055, 0.055, 0.035); } }
  if (L >= 4) { const c2 = 0.25; hall(c2, 0.15, -0.36, 0.08, 0.28, 3, true); for (const x of [c2 - 0.16, c2 + 0.16]) { s.cyl(x, 0.1, 0.022, 0, 0.32, bun()); s.cone(x, 0.1, 0.034, 0.32, 0.4, rd('#b59a52')); } }
  // rieten boot (mashoof) en rietkragen in het water
  { const bx = L >= 4 ? 0.3 : 0.38; const by = L >= 4 ? 0.3 : 0.1; const al = L >= 4; const Q = (a, b, z) => (al ? [bx + a, by + b, z] : [bx + b, by + a, z]); hull(s, [Q(-0.12, -0.03, 0.0), Q(0.12, -0.03, 0.0), Q(-0.12, 0.03, 0.0), Q(0.12, 0.03, 0.0), Q(-0.12, -0.045, 0.045), Q(0.12, -0.045, 0.045), Q(-0.12, 0.045, 0.045), Q(0.12, 0.045, 0.045)], bun('#7a5a34')); for (const e of [-1, 1]) s.rcone(Q(e * 0.11, 0, 0.025), Q(e * 0.2, 0, 0.11), 0.032, 0.008, bun('#7a5a34')); } for (const [x, y] of [[-0.4, 0.42], [-0.34, 0.44], [0.42, -0.4], [0.05, 0.43], [0.43, 0.42]]) for (let i = 0; i < 5; i++) s.cap([x + (i % 3) * 0.013, y + (i % 2) * 0.012, 0], [x + (i % 3) * 0.022 - 0.01, y + (i % 2) * 0.012, 0.13 + (i % 3) * 0.03], 0.005, plain(i % 2 ? '#8a9a4a' : '#a8a858')); jar(s, cx + 0.16, 0.31, 0.03, 0.9); if (L >= 3) palm(s, -0.4, -0.38 + (L >= 4 ? 0 : 0), 0.03, 0.5); if (g) { for (const x of [cx - 0.16, cx + 0.12]) A.glow = brazier(s, x, 0.31, 0.03, 0.14); } return A;
}
// Soort 2: van een leemhuisje met een slaapdak tot een patiohuis: kamers rond een binnenplaats, houten galerij, zonneschermen; 4 een verdieping;
// 5 een blauwe poort met goud.
function courtHouse(s, L) {
  const g = L >= 5; const A = {}; yard(s, -0.47, -0.47, 0.47, 0.47); const c1 = '#c4a06a'; const lat = { k: 'win', lat: 2, frame: K.rgb('#7a5230') };
  if (L === 1) { block(s, -0.36, -0.34, 0.06, 0.06, 0, 0.32, c1); block(s, 0.06, -0.34, 0.34, -0.04, 0, 0.24, C.mud); for (const y of [-0.26, -0.12, 0.0]) s.hcyl('x', y, 0.28, 0.012, -0.39, 0.09, K.mat.wood('#6b4523')); for (const [x, y] of [[-0.32, -0.3], [0.02, -0.3], [-0.32, 0.02], [0.02, 0.02]]) s.cyl(x, y, 0.01, 0.32, 0.5, K.mat.wood('#6b4523')); s.box(-0.35, -0.33, 0.5, 0.05, 0.05, 0.515, K.mat.hay()); s.box(-0.28, -0.26, 0.32, -0.1, -0.02, 0.35, K.mat.cloth('#a8402c', '#e6d3a3', true)); pane(s, '+y', 0.06, -0.2, -0.1, 0, 0.19, K.mat.door('#3a2616')); pane(s, '+x', 0.34, -0.22, -0.15, 0.1, 0.16, lat); pane(s, '+y', -0.04, 0.16, 0.24, 0.08, 0.15, lat); pane(s, '-x', -0.36, -0.18, -0.1, 0.12, 0.2, lat); pane(s, '-y', -0.34, -0.2, -0.12, 0.12, 0.2, lat); s.ell(0.3, 0.24, 0, 0.09, 0.09, 0.12, mud('#a87a4e'), 0); jar(s, -0.34, 0.22); jar(s, -0.26, 0.28, 0, 0.8); A.smoke = [0.3, 0.24, 0.14]; return A; }
  const E = 0.43; const d = 0.24; const h = 0.3; const hb = L >= 4 ? 0.56 : h; const lowf = L >= 3; const z0 = 0.04; block(s, -E - 0.02, -E - 0.02, E + 0.02, E + 0.02, 0, z0, C.foot);
  block(s, -E, -E, E, -E + d, z0, hb, c1); block(s, -E, -E, -E + d, E, z0, hb, c1); crenels(s, -E, -E, E, -E + d, hb, L === 5 ? 5 : 2, C.mud2, 0.055); crenels(s, -E, -E + d, -E + d, E, hb, L === 5 ? 5 : 2, C.mud2, 0.055);
  const hw = 0.19; s.box(-E + d, E - (lowf ? 0.12 : 0.04), z0, E, E, hw, mud(C.mud)); s.box(E - (lowf ? 0.12 : 0.04), -E + d, z0, E, E, hw, mud(C.mud)); if (lowf) stepCrenels(s, -E + d + 0.02, E - 0.12, E, E, hw, mud(C.mud2), 0.045, 0.04, 0.05);
  for (const [f, c] of [['+x', E], ['-y', -E], ['-x', -E], ['+y', E]]) for (const a of [-0.32, -0.1, 0.12, 0.33]) { const tall = f === '-y' || f === '-x' || (f === '+x' && a < -0.2) || (f === '+y' && a < -0.2); if (!tall) { if (lowf && f === '+x') pane(s, f, c, a - 0.02, a + 0.02, 0.09, 0.14, lat); continue; } pane(s, f, c, a - 0.03, a + 0.03, 0.13, 0.21, lat); if (hb > 0.4) pane(s, f, c, a - 0.03, a + 0.03, 0.38, 0.46, lat); }
  // galerijen aan de binnenplaats, deuren en een trap
  const a0 = -E + d; for (const a of [-0.06, 0.14, 0.33]) pane(s, '+y', a0, a - 0.04, a + 0.04, z0, 0.2, K.mat.door('#3a2616')); for (const a of [0.0, 0.2]) pane(s, '+x', a0, a - 0.04, a + 0.04, z0, 0.2, K.mat.door('#3a2616')); if (hb > 0.4) { s.box(a0, a0, h - 0.02, E - 0.02, a0 + 0.1, h, K.mat.wood('#8a6238')); s.box(a0, a0, h - 0.02, a0 + 0.1, E - 0.02, h, K.mat.wood('#8a6238')); for (const x of [0.1, 0.38]) s.cyl(x, a0 + 0.09, 0.011, z0, 0.5, K.mat.wood('#6b4523')); for (const y of [0.1, 0.38]) s.cyl(a0 + 0.09, y, 0.011, z0, 0.5, K.mat.wood('#6b4523')); s.cyl(a0 + 0.09, a0 + 0.09, 0.011, z0, 0.5, K.mat.wood('#6b4523')); s.box(a0 + 0.09, a0 + 0.085, h + 0.06, E - 0.02, a0 + 0.095, h + 0.072, K.mat.wood('#6b4523')); s.box(a0 + 0.085, a0 + 0.09, h + 0.06, a0 + 0.095, E - 0.02, h + 0.072, K.mat.wood('#6b4523')); s.box(a0, a0, 0.5, E - 0.02, a0 + 0.12, 0.515, K.mat.cloth('#e6d3a3', C.blue, true)); s.box(a0, a0, 0.501, a0 + 0.12, E - 0.02, 0.516, K.mat.cloth('#e6d3a3', C.blue)); for (const a of [0.0, 0.22]) { pane(s, '+y', a0, a - 0.035, a + 0.035, h, h + 0.15, K.mat.door('#3a2616')); pane(s, '+x', a0, a - 0.035, a + 0.035, h, h + 0.15, K.mat.door('#3a2616')); } } else awning(s, a0 + 0.02, a0 + 0.02, 0.3, a0 + 0.14, 0.24, L);
  if (L >= 3) { palm(s, 0.18, 0.18, z0, 0.62); s.box(0.1, 0.1, z0, 0.26, 0.26, z0 + 0.03, mud(C.dark)); band(s, -E, -E, E, -E + d, hb - 0.065, 0.03); band(s, -E, -E + d, -E + d, E, hb - 0.065, 0.03); } else { s.cyl(0.14, 0.16, 0.05, z0, z0 + 0.06, mud(C.dark)); s.cyl(0.14, 0.16, 0.036, z0 + 0.05, z0 + 0.063, { k: 'water' }); }
  // poort vooraan
  { const x = 0.06; const ph = lowf ? 0.32 : 0.25; const m = g ? blueBrick() : mud(C.mud2); s.box(x - 0.11, E - 0.1, 0, x + 0.11, E + 0.035, ph, m); stepCrenels(s, x - 0.11, E - 0.1, x + 0.11, E + 0.035, ph, g ? K.mat.gold() : mud(C.mud2), 0.045, 0.045, 0.03); for (const [f, c] of [['+y', E + 0.035], ['-y', E - 0.1]]) pane(s, f, c, x - 0.06, x + 0.06, 0, ph - 0.07, { k: 'door', sh: 2, c: K.rgb('#4a2e1a'), wc: K.rgb(g ? '#2d5fb0' : C.mud2), frame: K.rgb(L >= 3 ? (g ? '#e2b23a' : C.blue) : '#8d6c44') }, 0.012); if (g) { for (const d of [-0.085, 0.085]) s.ell(x + d, E + 0.041, 0.2, 0.013, 0.005, 0.013, K.mat.gold()); A.glow = brazier(s, x + 0.17, E + 0.01, 0, 0.14); brazier(s, x - 0.17, E + 0.01, 0, 0.14); } }
  jar(s, 0.34, 0.24, z0); jar(s, 0.28, 0.3, z0, 0.8); A.smoke = [-0.3, -0.3, hb + 0.04]; return A;
}

export const BABYLON = { house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, monument, tc, harbor, mill, academy, guild, lodge, court, cathedral };
