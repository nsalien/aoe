// Gebouwen van de Grieken in 3D (zie civkit.js voor de afspraken): witte huizen rond een binnenplaats met nieuwe rode
// pannen, zuilengangen, een tempel met een beschilderde fries als burcht en een gouden Athena als wereldwonder.
// Niveaus: 1 leem en een klein huis; 2 gewit op een stenen voet, groter; 3 een blauwe band, zuilen en een extra vleugel;
// 4 een aanbouw, een rode fries en vaandels; 5 een torentje, goud en lantaarns.
import { K, M, batter, columns, plant, hull, pane, prism, turned, figureStatue, shore } from './civkit.js';
import { solid } from './storey.js';
import { tuftOf } from './propmodels.js';

const C = {
  white: '#f3efe6', mud: '#e3d5b8', socle: '#d6cfbf', stone: '#d3ccbc', marble: '#f4f0e6',
  roof: '#c4633d', blue: '#2e5fa8', red: '#b0392b', clay: '#b8643a', wood: '#7a5634', dirt: '#c2a271',
};

// ---------- materialen ----------
const tileM = (c, z) => ({ ...M.tiles(c), side: K.mat.plaster(C.white, z, z + 1) }); // pannen, gevel in witkalk
const ashlar = (c = C.stone) => ({ k: 'stone', c: K.rgb(c), row: 0.06, bw: 0.12 }); // gehouwen blokken
const winM = () => ({ k: 'win', frame: K.rgb(C.blue) }); // raam met blauwe luiken
const marbleM = (z0, z1) => K.mat.plaster(C.marble, z0, z1);

// ---------- vormen ----------
// muurblok: leem op niveau 1, daarna witkalk op een stenen voet (of gehouwen steen met o.stone)
function block(s, x0, y0, x1, y1, z0, z1, L, o = {}) {
  let zb = z0;
  if (L >= 2 && !o.noSocle) {
    zb = z0 + Math.min(0.07, (z1 - z0) * 0.16);
    s.box(x0 - 0.008, y0 - 0.008, z0, x1 + 0.008, y1 + 0.008, zb, K.mat.stone(C.socle));
  }
  const m = o.stone ? ashlar(o.c) : K.mat.plaster(o.c || (L <= 1 ? C.mud : C.white), zb, z1);
  return s.box(x0, y0, zb, x1, y1, z1, m);
}

// zadeldak met een lage helling, een witte kroonlijst, vanaf 3 een geschilderde band, op 5 gouden acroteria.
// Geeft de hoogte van de nok terug.
function groof(s, x0, y0, x1, y1, z, along, L, o = {}) {
  const span = along === 'x' ? y1 - y0 : x1 - x0;
  const h = o.h ?? span * 0.5 * (o.pitch ?? 0.52);
  const e = 0.022;
  if (L >= 3 && !o.noBand) s.box(x0 - 0.005, y0 - 0.005, z - 0.03, x1 + 0.005, y1 + 0.005, z, K.mat.plain(L >= 4 ? C.red : C.blue));
  s.box(x0 - e, y0 - e, z, x1 + e, y1 + e, z + 0.028, K.mat.plaster(L >= 4 ? '#f8f5ee' : C.white, z, z + 0.03));
  const zr = z + 0.028;
  s.gable(x0 - e, y0 - e, x1 + e, y1 + e, zr, h, along, tileM(o.c || C.roof, zr), 0.045);
  if (L >= 5 && !o.noAcro) {
    const g = K.mat.gold(); const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
    const ends = along === 'x' ? [[x0 - 0.04, cy], [x1 + 0.04, cy]] : [[cx, y0 - 0.04], [cx, y1 + 0.04]];
    for (const [ax, ay] of ends) s.ell(ax, ay, zr + h + 0.02, 0.018, 0.018, 0.03, g);
  }
  return zr + h;
}

// schilddak / piramidedak van pannen
function hroof(s, x0, y0, x1, y1, z, h, L, c = C.roof) {
  s.box(x0 - 0.015, y0 - 0.015, z, x1 + 0.015, y1 + 0.015, z + 0.025, K.mat.plaster(C.white, z, z + 0.03));
  s.hip(x0, y0, x1, y1, z + 0.025, h, tileM(c, z), 0.05);
  return z + 0.025 + h;
}

// raam: side 'y'/'x' = voorkanten (c = de muur), '-y'/'-x' = achterkanten
function win(s, side, c, a, z, w = 0.07, h = 0.09) {
  const back = side[0] === '-'; const f = back ? side[1] : side;
  s.win(f, back ? c - 0.008 : c, a - w / 2, a + w / 2, z, z + h, winM());
}
function door(s, side, c, a, z, w = 0.1, h = 0.2, col = '#6b4224') {
  const back = side[0] === '-'; const f = back ? side[1] : side;
  s.win(f, back ? c - 0.008 : c, a - w / 2, a + w / 2, z, z + h, K.mat.door(col));
}
function amph(s, x, y, k = 1) { // amfoor van gebakken klei
  const m = K.mat.plain(C.clay);
  s.ell(x, y, 0.06 * k, 0.034 * k, 0.034 * k, 0.06 * k, m);
  s.cyl(x, y, 0.013 * k, 0.1 * k, 0.14 * k, m);
}
function lowWall(s, x0, y0, x1, y1, h, L) { // muurtje rond een binnenplaats
  s.box(x0, y0, 0, x1, y1, h, K.mat.plaster(L <= 1 ? C.mud : C.white, 0, h));
  s.box(x0 - 0.006, y0 - 0.006, h, x1 + 0.006, y1 + 0.006, h + 0.015, K.mat.stone(C.socle));
}
function colRow(s, x0, y0, x1, y1, n, z, h, L, r = 0.022) { // zuilen, op 5 met gouden kapitelen
  columns(s, x0, y0, x1, y1, n, z, h, r, marbleM(z, z + h), L >= 5 ? K.mat.gold() : K.mat.stone('#ece6d8'));
}
function court(s, x0, y0, x1, y1) { s.box(x0, y0, 0, x1, y1, 0.014, { k: 'stone', c: K.rgb('#d9d1bf'), row: 0.06, bw: 0.06 }); }
function base(s, x0, y0, x1, y1, L) { // aangestampte grond, later een stenen plaat
  if (L >= 3) s.box(x0, y0, 0, x1, y1, 0.02, { k: 'stone', c: K.rgb('#cfc7b4'), row: 0.08, bw: 0.1 });
  else K.ground(s, x0, y0, x1, y1, C.dirt);
}
// klein vierkant torentje met een piramidedak (pyrgos); geeft de top terug
function pyrgos(s, x, y, r, z0, z1, L) {
  s.box(x - r, y - r, z0, x + r, y + r, z1, ashlar());
  win(s, 'y', y + r, x, z1 - 0.16, 0.04, 0.07); win(s, 'x', x + r, y, z1 - 0.16, 0.04, 0.07);
  win(s, '-y', y - r, x, z1 - 0.16, 0.04, 0.07); win(s, '-x', x - r, y, z1 - 0.16, 0.04, 0.07);
  const t = hroof(s, x - r - 0.02, y - r - 0.02, x + r + 0.02, y + r + 0.02, z1, r * 0.9, L);
  if (L >= 5) s.ell(x, y, t + 0.02, 0.016, 0.016, 0.026, K.mat.gold());
  return t;
}
const look = (i, L) => ({ body: ['#a83a2a', '#2e5fa8', '#8a6a3a'][i % 3], helmet: '#b8923a', weapon: i % 2 ? 'sword' : 'spear', armor: L >= 3, team: C.blue });

// ---------- huis ----------
// 1 een leemhuisje; 2 een L met een muurtje rond de binnenplaats; 3 drie vleugels rond de binnenplaats; 4 een verdieping
// achteraan en een zuilengangetje; 5 een torentje, gouden acroteria en lantaarns aan de poort.
function house(s, st, L, variant = 0) {
  if (variant === 1) return islandHouse(s, L);
  if (variant === 2) return megaron(s, L);
  const wc = [C.white, '#efe8da', '#f7f4ee'][variant % 3];
  const rc = [C.roof, '#b85a36', '#cf7046'][variant % 3];
  const A = {};
  if (L <= 1) {
    K.ground(s, -0.42, -0.36, 0.42, 0.4, C.dirt);
    block(s, -0.28, -0.22, 0.28, 0.2, 0, 0.36, 1);
    s.box(-0.29, -0.23, 0, 0.29, 0.21, 0.04, K.mat.stone('#b9b09e'));
    const top = groof(s, -0.28, -0.22, 0.28, 0.2, 0.36, 'x', 1, { c: rc });
    door(s, 'y', 0.2, -0.06, 0.04, 0.1, 0.22);
    win(s, 'x', 0.28, 0, 0.18); win(s, '-x', -0.28, 0, 0.18); win(s, '-y', -0.22, 0.1, 0.18);
    amph(s, 0.33, 0.26); amph(s, 0.27, 0.32, 0.8);
    A.smoke = [0.08, -0.02, top];
    return A;
  }
  const h = 0.4; const z0 = 0;
  court(s, -0.44, -0.44, 0.44, 0.44);
  // achterste vleugel (hoofdhuis)
  const hb = L >= 4 ? 0.62 : h;
  block(s, -0.42, -0.42, 0.42, -0.08, z0, hb, L, { c: wc });
  const topB = groof(s, -0.42, -0.42, 0.42, -0.08, hb, 'x', L, { c: rc });
  for (const a of [-0.24, 0.24]) win(s, 'y', -0.08, a, 0.2);
  win(s, 'x', 0.42, -0.25, 0.2); win(s, '-x', -0.42, -0.25, 0.2); win(s, '-y', -0.42, -0.2, 0.2); win(s, '-y', -0.42, 0.2, 0.2);
  if (L >= 4) { win(s, 'y', -0.08, 0, 0.46); win(s, '-y', -0.42, 0, 0.46); win(s, 'x', 0.42, -0.25, 0.46); win(s, '-x', -0.42, -0.25, 0.46); }
  door(s, 'y', -0.08, 0, 0.05, 0.09, 0.22);
  // linkervleugel
  const hl = L >= 3 ? h - 0.02 : h - 0.04;
  block(s, -0.42, -0.08, -0.14, 0.42, z0, hl, L, { c: wc });
  groof(s, -0.42, -0.08, -0.14, 0.42, hl, 'y', L, { c: rc, noAcro: true });
  win(s, 'y', 0.42, -0.28, 0.18); win(s, '-x', -0.42, 0.18, 0.18); win(s, 'x', -0.14, 0.2, 0.18);
  if (L >= 3) { // rechtervleugel (kleiner, lager)
    block(s, 0.18, -0.08, 0.42, 0.2, z0, h - 0.08, L, { c: wc });
    groof(s, 0.18, -0.08, 0.42, 0.2, h - 0.08, 'y', L, { c: rc, noAcro: true });
    win(s, 'x', 0.42, 0.06, 0.16); win(s, 'y', 0.2, 0.3, 0.16);
  }
  // muurtje vooraan en rechts met een poort
  const fy = 0.4; const wh = 0.15;
  lowWall(s, -0.14, fy, -0.04, fy + 0.03, wh, L); lowWall(s, 0.08, fy, 0.42, fy + 0.03, wh, L);
  lowWall(s, 0.4, L >= 3 ? 0.2 : -0.08, 0.43, fy + 0.03, wh, L);
  door(s, 'y', fy + 0.03, 0.02, 0, 0.12, 0.14, '#5a3a1e');
  if (L >= 4) { // zuilengangetje voor het hoofdhuis en een vaandel aan de gevel
    colRow(s, -0.08, 0.0, 0.14, 0.0, 3, 0.014, 0.3, L, 0.016);
    s.box(-0.12, -0.08, 0.31, 0.16, 0.03, 0.34, K.mat.plaster(C.white, 0.3, 0.34));
    s.gable(-0.12, -0.08, 0.16, 0.04, 0.34, 0.05, 'x', tileM(rc, 0.34), 0.02);
    K.wallBanner(s, 'x', 0.42, -0.35, 0.08, 0.26, 0.5, C.blue, '#d9ad3c');
  } else {
    plant.olive(s, 0.06, 0.2, 0.1);
  }
  amph(s, 0.0, 0.32, 0.8);
  if (L >= 5) { // torentje achteraan rechts, lantaarns aan de poort
    pyrgos(s, 0.32, -0.32, 0.08, hb - 0.05, hb + 0.24, L);
    for (const x of [-0.07, 0.11]) K.lampPost(s, x, 0.47, 0.26);
  }
  A.smoke = [-0.2, -0.25, topB];
  return A;
}

// ---------- opslag ----------
// stenen schuur met een grote deur en amforen; 3 hijsbalk; 4 een aanbouw rechts; 5 torentje en goud
function storage(s, st, L) {
  base(s, -0.46, -0.46, 0.46, 0.46, L);
  const x0 = -0.36; const x1 = L >= 2 ? 0.26 : 0.16; const y0 = -0.4; const y1 = L >= 2 ? 0.16 : 0.06;
  const h = [0, 0.34, 0.42, 0.5, 0.52, 0.56][L];
  if (L <= 1) block(s, x0, y0, x1, y1, 0, h, 1);
  else block(s, x0, y0, x1, y1, 0, h, L, { stone: true, noSocle: true });
  const top = groof(s, x0, y0, x1, y1, h, 'y', L);
  door(s, 'y', y1, (x0 + x1) / 2, 0.01, 0.14, 0.24, '#5a3a1e');
  win(s, 'x', x1, (y0 + y1) / 2, h - 0.16, 0.05, 0.07); win(s, '-x', x0, (y0 + y1) / 2, h - 0.16, 0.05, 0.07);
  win(s, '-y', y0, (x0 + x1) / 2, h - 0.16, 0.05, 0.07);
  const jars = [[-0.3, 0.3], [-0.2, 0.34], [-0.25, 0.42], [0.36, 0.0], [0.38, 0.12], [-0.12, 0.42]].slice(0, 2 + L);
  for (const [x, y] of jars) amph(s, x, y, 1.2);
  if (L >= 2) K.sacks(s, 0.08, 0.3);
  if (L >= 3) { s.box((x0 + x1) / 2 - 0.015, y1, h + 0.01, (x0 + x1) / 2 + 0.015, y1 + 0.1, h + 0.04, K.mat.wood(C.wood)); K.crate(s, 0.36, 0.36, 0.05); }
  if (L >= 4) { // aanbouw rechts
    block(s, x1, y0 + 0.04, 0.44, y1 - 0.12, 0, h * 0.66, L, { stone: true, noSocle: true });
    groof(s, x1, y0 + 0.04, 0.44, y1 - 0.12, h * 0.66, 'x', L, { noBand: true, noAcro: true });
    door(s, 'x', 0.44, -0.18, 0, 0.1, 0.18, '#5a3a1e');
    K.wallBanner(s, 'y', y1, x0 + 0.03, 0.08, h - 0.3, h - 0.05, C.blue, '#d9ad3c');
  }
  if (L >= 5) { pyrgos(s, x0 + 0.06, y0 + 0.06, 0.07, top - 0.12, top + 0.12, L); K.lampPost(s, 0.42, 0.42, 0.28); }
  return {};
}

// ---------- smidse ----------
// stenen werkplaats met een schoorsteen en een zuilenportiek; 1 een open afdak
function smithy(s, st, L) {
  base(s, -0.46, -0.46, 0.46, 0.46, L);
  if (L <= 1) {
    const x0 = -0.38; const x1 = 0.12; const y0 = -0.36; const y1 = 0.1; const h = 0.36;
    for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) s.box(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, h, K.mat.wood(C.wood));
    s.box(x0, y0 - 0.02, 0, x1, y0 + 0.01, h, K.mat.plaster(C.mud, 0, h));
    groof(s, x0, y0, x1, y1, h, 'y', 1);
    s.box(-0.3, -0.34, 0, -0.12, -0.2, 0.18, K.mat.stone('#8a8478'));
    s.box(-0.26, -0.32, 0.18, -0.16, -0.22, h + 0.28, K.mat.stone('#9a948a'));
    s.box(-0.28, -0.205, 0.05, -0.14, -0.195, 0.14, K.mat.plain('#ff8a2a'));
    s.box(0.2, 0.24, 0, 0.3, 0.3, 0.1, K.mat.stone('#6f6a62')); s.box(0.18, 0.23, 0.1, 0.32, 0.31, 0.14, K.mat.metal('#3a3c40'));
    return { smoke: [-0.21, -0.27, h + 0.28], glow: [-0.21, -0.2, 0.1] };
  }
  const x0 = -0.38; const y0 = -0.38; const x1 = L >= 3 ? 0.3 : 0.22; const y1 = L >= 3 ? 0.1 : 0.04; const h = 0.36 + L * 0.03;
  block(s, x0, y0, x1, y1, 0, h, L, { stone: true, noSocle: true });
  const ch = h + 0.26 + L * 0.04;
  s.box(0.02, -0.32, 0, 0.14, -0.2, ch, ashlar('#e6e0d2'));
  s.box(0.0, -0.34, ch - 0.04, 0.16, -0.18, ch, K.mat.stone('#bdb5a4'));
  groof(s, x0, y0, x1, y1, h, 'y', L);
  door(s, 'y', y1, -0.14, 0.01, 0.12, 0.24, '#5a3a1e');
  win(s, 'x', x1, -0.14, 0.2); win(s, '-x', x0, -0.14, 0.2); win(s, '-y', y0, -0.2, 0.2);
  // zuilenportiek voor de deur
  const py = y1 + 0.2;
  colRow(s, x0 + 0.03, py, x1 - 0.03, py, L >= 3 ? 4 : 3, 0.02, 0.26, L, 0.016);
  s.box(x0, y1, 0.27, x1, py + 0.03, 0.3, K.mat.plaster(C.white, 0.27, 0.3));
  s.gable(x0, y1, x1, py + 0.03, 0.3, 0.06, 'x', tileM(C.roof, 0.3), 0.02);
  // aambeeld en vuur
  s.box(0.08, py + 0.08, 0, 0.16, py + 0.13, 0.1, K.mat.stone('#6f6a62')); s.box(0.06, py + 0.07, 0.1, 0.18, py + 0.14, 0.13, K.mat.metal('#3a3c40'));
  s.box(-0.14, y1 + 0.04, 0.02, -0.04, y1 + 0.12, 0.1, K.mat.plain('#d9682a'));
  const A = { smoke: [0.08, -0.26, ch], glow: [-0.09, y1 + 0.1, 0.1] };
  if (L >= 3) { amph(s, 0.38, 0.0); K.weaponRack(s, 0.4, -0.22, 0.2); }
  if (L >= 4) { // tweede schoorsteen en een vaandel
    s.box(-0.36, -0.44, 0, -0.26, -0.36, h + 0.36, ashlar('#e6e0d2'));
    K.wallBanner(s, 'x', x1, -0.34, 0.08, h - 0.28, h - 0.04, C.blue, '#d9ad3c');
  }
  if (L >= 5) { s.hcyl('x', py + 0.05, 0.36, 0.05, x1 + 0.06, x1 + 0.075, K.mat.gold()); K.lampPost(s, -0.42, 0.4, 0.28); }
  return A;
}

// ---------- houthakker ----------
// open loods op pijlers met pannen en planken eronder; 3 een achterwand; 4 een hijsbalk; 5 een torentje
function lumber(s, st, L) {
  base(s, -0.46, -0.46, 0.46, 0.46, Math.min(L, 2));
  const x0 = -0.38; const y0 = -0.38; const x1 = L >= 2 ? 0.16 : 0.04; const y1 = L >= 2 ? 0.16 : 0.04;
  const h = 0.32 + L * 0.03;
  const pm = L >= 2 ? ashlar() : K.mat.wood(C.wood);
  for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) s.box(x - 0.025, y - 0.025, 0, x + 0.025, y + 0.025, h, pm);
  if (L >= 3) s.box(x0, y0 - 0.02, 0, x1, y0 + 0.02, h, ashlar());
  if (L >= 3) s.box(x0 - 0.02, y0, 0, x0 + 0.02, y1 - 0.1, h, ashlar());
  const top = groof(s, x0, y0, x1, y1, h, 'y', L, { noBand: true });
  K.planks(s, (x0 + x1) / 2, (y0 + y1) / 2, L >= 3 ? 5 : 3);
  K.logPile(s, 0.3, -0.12, L >= 2 ? 3 : 2);
  s.cyl(0.28, 0.32, 0.06, 0, 0.08, K.mat.logs('#8a6238'));
  s.box(0.275, 0.295, 0.08, 0.285, 0.305, 0.18, K.mat.wood(C.wood));
  if (L >= 4) { K.hoist(s, 0.42, 0.1, 0.5, 'crate', -1); K.planks(s, -0.18, 0.36, 3); }
  let flag = null;
  if (L >= 5) {
    const t = pyrgos(s, x0 + 0.02, y0 + 0.02, 0.07, top - 0.1, top + 0.14, L);
    flag = K.flagPole(s, x0 + 0.02, y0 + 0.02, t - 0.02, 0.24);
  }
  return flag ? { flag } : {};
}

// ---------- toren ----------
// 1 houten uitkijkpost; 2 stenen voet met een gewitte wachtkamer; 3 vierkante toren van gehouwen steen met een
// piramidedak; 4 hoger met een uitkragende omloop en een vaandel; 5 een gouden top, een vuurbaken en lantaarns.
function tower(s, st, L) {
  const wd = K.mat.wood(C.wood);
  if (L <= 1) {
    const H = 0.95; const p = 0.15;
    for (const x of [-p, p]) for (const y of [-p, p]) s.cyl(x, y, 0.026, 0, H + 0.3, K.mat.logs('#7f5530'));
    for (const q of [p, -p]) { s.cap([-p, q, 0.08], [p, q, H - 0.05], 0.011, wd); s.cap([q, -p, 0.08], [q, p, H - 0.05], 0.011, wd); }
    s.box(-0.22, -0.22, H, 0.22, 0.22, H + 0.04, wd);
    s.box(-0.22, 0.2, H + 0.04, 0.22, 0.22, H + 0.14, wd); s.box(0.2, -0.22, H + 0.04, 0.22, 0.22, H + 0.14, wd);
    s.box(-0.22, -0.22, H + 0.04, 0.22, -0.2, H + 0.14, wd); s.box(-0.22, -0.22, H + 0.04, -0.2, 0.22, H + 0.14, wd);
    hroof(s, -0.24, -0.24, 0.24, 0.24, H + 0.3, 0.16, 1);
    return { flag: K.flagPole(s, 0, 0, H + 0.48, 0.28) };
  }
  if (L === 2) {
    const r = 0.17; const H = 0.75; const q = 0.21;
    s.box(-r, -r, 0, r, r, H, ashlar());
    s.box(-q, -q, H, q, q, H + 0.03, wd);
    s.box(-q + 0.01, -q + 0.01, H + 0.03, q - 0.01, q - 0.01, H + 0.38, K.mat.plaster(C.white, H, H + 0.4));
    win(s, 'y', q - 0.01, 0, H + 0.16, 0.08, 0.1); win(s, 'x', q - 0.01, 0, H + 0.16, 0.08, 0.1);
    win(s, '-y', -q + 0.01, 0, H + 0.16, 0.08, 0.1); win(s, '-x', -q + 0.01, 0, H + 0.16, 0.08, 0.1);
    const top = hroof(s, -q - 0.02, -q - 0.02, q + 0.02, q + 0.02, H + 0.38, 0.2, 2);
    door(s, 'y', r, 0, 0, 0.09, 0.22, '#5a3a1e');
    K.barrel(s, 0.32, -0.1);
    return { flag: K.flagPole(s, 0, 0, top - 0.03, 0.28) };
  }
  const r = 0.19; const H = L === 3 ? 1.45 : 1.75;
  s.box(-r - 0.03, -r - 0.03, 0, r + 0.03, r + 0.03, 0.1, K.mat.stone(C.socle));
  s.box(-r, -r, 0.1, r, r, H, ashlar());
  door(s, 'y', r, 0, 0.1, 0.1, 0.24, '#5a3a1e');
  for (const z of [0.55, 0.95, ...(L >= 4 ? [1.3] : [])]) {
    win(s, 'y', r, 0, z, 0.05, 0.09); win(s, 'x', r, 0, z, 0.05, 0.09);
    win(s, '-y', -r, 0, z, 0.05, 0.09); win(s, '-x', -r, 0, z, 0.05, 0.09);
  }
  let zt = H;
  if (L >= 4) { // uitkragende omloop met een borstwering en een gewitte wachtkamer erboven
    const pr = r + 0.05;
    s.box(-pr, -pr, H, pr, pr, H + 0.04, K.mat.stone(C.socle));
    s.box(-pr, -pr, H + 0.04, pr, pr, H + 0.13, ashlar('#ddd6c6'));
    s.box(-pr - 0.005, -pr - 0.005, H + 0.1, pr + 0.005, pr + 0.005, H + 0.12, L >= 5 ? K.mat.gold() : K.mat.plain(C.blue));
    s.box(-r + 0.02, -r + 0.02, H + 0.13, r - 0.02, r - 0.02, H + 0.36, K.mat.plaster(C.white, H, H + 0.4));
    win(s, 'y', r - 0.02, 0, H + 0.2, 0.08, 0.1); win(s, 'x', r - 0.02, 0, H + 0.2, 0.08, 0.1);
    win(s, '-y', -r + 0.02, 0, H + 0.2, 0.08, 0.1); win(s, '-x', -r + 0.02, 0, H + 0.2, 0.08, 0.1);
    zt = H + 0.36;
    K.bannerCloth(s, 0.3, 0.3, 0.22, 0.24, C.blue);
  }
  const rr = L >= 4 ? r + 0.02 : r + 0.03;
  const top = hroof(s, -rr, -rr, rr, rr, zt, 0.22, L);
  const A = {};
  if (L >= 5) {
    s.ell(0, 0, top + 0.03, 0.022, 0.022, 0.04, K.mat.gold());
    K.brazier(s, 0.3, -0.3); K.lampPost(s, -0.3, 0.34, 0.3);
    A.glow = [0.3, -0.3, 0.35];
  } else if (L === 3) K.crate(s, -0.32, 0.3, 0.05);
  A.flag = K.flagPole(s, 0, 0, top - 0.02, 0.26);
  return A;
}

// ---------- 2x2: hal met een erf ----------
// hal achteraan met een zuilenportiek aan de voorkant (+y); geeft de nok terug
function hall(s, L, x0, y0, x1, y1, h, o = {}) {
  block(s, x0, y0, x1, y1, 0, h, L, o);
  const top = groof(s, x0, y0, x1, y1, h, 'x', L);
  for (let a = x0 + 0.18; a < x1 - 0.1; a += 0.3) win(s, '-y', y0, a, h * 0.45);
  win(s, 'x', x1, (y0 + y1) / 2, h * 0.45); win(s, '-x', x0, (y0 + y1) / 2, h * 0.45);
  const py = y1 + 0.2; const n = Math.max(3, Math.round((x1 - x0) / 0.2));
  if (L >= 2) colRow(s, x0 + 0.04, py, x1 - 0.04, py, n, 0, h - 0.04, L, 0.025);
  else for (let i = 0; i < n; i++) { const x = x0 + 0.04 + ((x1 - x0 - 0.08) * i) / (n - 1); s.box(x - 0.02, py - 0.02, 0, x + 0.02, py + 0.02, h - 0.04, K.mat.wood(C.wood)); }
  s.box(x0 - 0.02, y1, h - 0.04, x1 + 0.02, py + 0.04, h, K.mat.plaster(C.white, h - 0.04, h));
  s.gable(x0 - 0.02, y1 - 0.02, x1 + 0.02, py + 0.05, h, 0.07, 'x', tileM(C.roof, h), 0.02);
  return top;
}
// zijvleugel rechts (niveau 4)
function wing(s, L, x0, y0, x1, y1, h) {
  block(s, x0, y0, x1, y1, 0, h, L);
  groof(s, x0, y0, x1, y1, h, 'y', L, { noAcro: true });
  win(s, 'x', x1, (y0 + y1) / 2, h * 0.4); win(s, 'y', y1, (x0 + x1) / 2, h * 0.4); win(s, '-y', y0, (x0 + x1) / 2, h * 0.4);
}

function barracks(s, st, L) {
  base(s, -0.98, -0.98, 0.98, 0.98, L >= 3 ? 2 : 1);
  const h = 0.48 + L * 0.04;
  const top = hall(s, L, -0.88, -0.9, 0.5, -0.3, h);
  door(s, 'y', -0.3, -0.2, 0.06, 0.14, 0.3, '#5a3a1e');
  for (const a of [-0.6, 0.2]) win(s, 'y', -0.3, a, h * 0.45);
  // oefenterrein
  const drill = [[-0.5, 0.45, -0.3, 0.45], [0.1, 0.6, 0.3, 0.6], [-0.5, 0.75, -0.3, 0.75]].slice(0, L >= 4 ? 3 : L >= 2 ? 2 : 1);
  drill.forEach(([fx, fy, dx, dy], i) => { K.trainingDummy(s, dx, dy); K.fig(s, fx, fy, look(i, L), 'atk', [1, 5, 2][i]); });
  K.weaponRack(s, 0.82, 0.1);
  if (L >= 2) K.weaponRack(s, 0.82, 0.42);
  if (L >= 3) { // lage muur rond het erf
    lowWall(s, -0.96, 0.92, -0.12, 0.96, 0.14, L); lowWall(s, 0.12, 0.92, 0.96, 0.96, 0.14, L);
    lowWall(s, 0.92, -0.2, 0.96, 0.92, 0.14, L);
  }
  if (L >= 4) { wing(s, L, 0.56, -0.9, 0.92, -0.36, h * 0.8); K.bannerCloth(s, 0.62, -0.2, 0.3, 0.28, C.blue, 'x'); K.bannerCloth(s, -0.95, 0.4, 0.3, 0.28, C.blue); }
  if (L >= 5) {
    const t = pyrgos(s, -0.82, 0.82, 0.11, 0, 0.95, L);
    for (const x of [-0.2, 0.2]) K.brazier(s, x, 0.86);
    return { flag: K.flagPole(s, -0.82, 0.82, t - 0.03, 0.3) };
  }
  return { flag: K.flagPole(s, 0.42, -0.84, top - 0.08, 0.5) };
}

function range(s, st, L) {
  base(s, -0.98, -0.98, 0.98, 0.98, L >= 3 ? 2 : 1);
  const h = 0.42 + L * 0.04;
  hall(s, L, -0.9, -0.9, 0.3, -0.4, h);
  door(s, 'y', -0.4, -0.3, 0.04, 0.14, 0.28, '#5a3a1e');
  // schietlanen
  const lanes = [0.75, 0.45, 0.15].slice(0, L >= 3 ? 3 : L >= 2 ? 2 : 1);
  lanes.forEach((y, i) => {
    s.box(-0.7, y - 0.1, 0.005, 0.6, y - 0.09, 0.025, K.mat.plain('#e2d6b4'));
    K.target(s, 0.82, y, L >= 5 && i === 0);
    if (i < 2) K.fig(s, -0.6, y, { body: ['#2e5fa8', '#8a6a3a'][i], hat: '#c9b48a', weapon: 'bow' }, 'atk', [6, 3][i]);
  });
  if (L >= 2) K.target(s, 0.82, -0.3);
  if (L >= 3) { K.barrel(s, -0.88, 0.9); s.box(-0.95, 0.5, 0, -0.8, 0.62, 0.1, K.mat.hay()); }
  if (L >= 4) { wing(s, L, 0.38, -0.92, 0.8, -0.5, h * 0.8); K.bannerCloth(s, 0.9, -0.4, 0.3, 0.28, C.blue, 'x'); }
  if (L >= 5) {
    const t = pyrgos(s, -0.82, 0.86, 0.1, 0, 0.9, L);
    K.lampPost(s, 0.0, 0.9, 0.3);
    return { flag: K.flagPole(s, -0.82, 0.86, t - 0.03, 0.28) };
  }
  return {};
}

function stable(s, st, L) {
  base(s, -0.98, -0.98, 0.98, 0.98, 1);
  const h = 0.42 + L * 0.04;
  const x0 = -0.9; const x1 = L >= 2 ? 0.5 : 0.2; const y0 = -0.92; const y1 = -0.35;
  if (L <= 1) block(s, x0, y0, x1, y1, 0, h, 1); else block(s, x0, y0, x1, y1, 0, h, L, { stone: true, noSocle: true });
  const top = groof(s, x0, y0, x1, y1, h, 'x', L);
  for (let a = x0 + 0.16; a < x1 - 0.1; a += 0.28) s.win('y', y1, a - 0.08, a + 0.08, 0, 0.3, K.mat.door('#5a3a1e'));
  win(s, 'x', x1, (y0 + y1) / 2, h * 0.5); win(s, '-x', x0, (y0 + y1) / 2, h * 0.5);
  for (let a = x0 + 0.2; a < x1 - 0.1; a += 0.4) win(s, '-y', y0, a, h * 0.5);
  // wei met paarden
  K.fenceLine(s, -0.92, 0.92, 0.92, 0.92, 0.18); K.fenceLine(s, 0.92, -0.2, 0.92, 0.92, 0.18); K.fenceLine(s, -0.92, -0.1, -0.92, 0.92, 0.18);
  const coats = ['#7b4f2c', '#3d3530', '#c9b48a'];
  [[-0.4, 0.4, 'idle', 0], [0.3, 0.55, 'walk', 3], [-0.1, 0.75, 'idle', 0]].slice(0, Math.min(3, L)).forEach(([x, y, m, f], i) => K.horse(K.figXf(s, x, y), { horse: coats[i], noRider: true }, m, f));
  K.trough(s, 0.6, 0.0, 'x', L >= 3);
  s.box(0.66, -0.3, 0, 0.84, -0.16, 0.12, K.mat.hay());
  if (L >= 4) { wing(s, L, 0.58, -0.92, 0.92, -0.42, h * 0.8); K.bannerCloth(s, -0.92, -0.25, 0.3, 0.28, C.blue); }
  if (L >= 5) { pyrgos(s, (x0 + x1) / 2, (y0 + y1) / 2, 0.08, top - 0.12, top + 0.14, L); K.lampPost(s, 0.85, 0.85, 0.3); }
  return {};
}

function market(s, st, L) {
  base(s, -0.98, -0.98, 0.98, 0.98, Math.max(2, L));
  if (L >= 3) court(s, -0.98, -0.2, 0.98, 0.98);
  // zuilenhal (stoa) achteraan
  const h = 0.42 + L * 0.03;
  const x0 = L >= 2 ? -0.9 : -0.6; const x1 = L >= 2 ? 0.6 : 0.3;
  block(s, x0, -0.92, x1, -0.6, 0, h, L);
  for (let a = x0 + 0.2; a < x1 - 0.1; a += 0.35) win(s, '-y', -0.92, a, h * 0.45);
  win(s, 'x', x1, -0.76, h * 0.45); win(s, '-x', x0, -0.76, h * 0.45);
  const py = -0.3; const n = Math.round((x1 - x0) / 0.2) + 1;
  if (L >= 2) colRow(s, x0 + 0.03, py, x1 - 0.03, py, n, 0, h - 0.04, L, 0.024);
  else for (let i = 0; i < n; i++) { const x = x0 + 0.03 + ((x1 - x0 - 0.06) * i) / (n - 1); s.box(x - 0.02, py - 0.02, 0, x + 0.02, py + 0.02, h - 0.04, K.mat.wood(C.wood)); }
  groof(s, x0, -0.92, x1, py + 0.04, h, 'x', L, { pitch: 0.42 });
  for (const x of [x0 + 0.25, (x0 + x1) / 2, x1 - 0.25]) { K.crate(s, x, -0.5, 0.045); amph(s, x + 0.08, -0.45); }
  // kraampjes met gestreepte zonneluifels
  const stalls = [[-0.55, 0.25], [0.05, 0.3], [0.62, 0.0], [-0.4, 0.72], [0.62, 0.6]].slice(0, Math.min(5, L + 1));
  stalls.forEach(([x, y], k) => K.stallAt(s, x, y, k, 0.95));
  K.fig(s, -0.15, 0.55, { body: '#8a5a8a', hat: '#e8d9b0' });
  if (L >= 2) K.fig(s, 0.35, 0.18, { body: '#2e6a6a' });
  if (L >= 3) { amph(s, 0.88, 0.88, 1.2); amph(s, 0.78, 0.92, 1.1); K.barrel(s, -0.9, 0.9); }
  if (L >= 4) { // tweede stoa rechts
    block(s, 0.68, -0.92, 0.94, -0.3, 0, h * 0.85, L);
    groof(s, 0.68, -0.92, 0.94, -0.3, h * 0.85, 'y', L, { noAcro: true });
    win(s, 'x', 0.94, -0.6, h * 0.38); win(s, 'y', -0.3, 0.81, h * 0.38);
    K.bannerCloth(s, -0.95, -0.2, 0.3, 0.28, C.blue);
  }
  if (L >= 5) { K.fountain(s, 0.15, 0.72, 0.13, true); K.statue(s, -0.85, 0.3, true, 0.36); K.lampPost(s, 0.9, 0.3, 0.3); }
  return {};
}

function workshop(s, st, L) {
  base(s, -0.98, -0.98, 0.98, 0.98, L >= 3 ? 2 : 1);
  const h = 0.48 + L * 0.05;
  const x0 = -0.9; const x1 = L >= 2 ? 0.4 : 0.15; const y0 = -0.92; const y1 = -0.25;
  if (L <= 1) block(s, x0, y0, x1, y1, 0, h, 1); else block(s, x0, y0, x1, y1, 0, h, L, { stone: true, noSocle: true });
  groof(s, x0, y0, x1, y1, h, 'y', L);
  s.win('y', y1, -0.62, -0.18, 0, h * 0.78, K.mat.door('#3a2a1e'));
  win(s, 'x', x1, (y0 + y1) / 2, h * 0.5); win(s, '-x', x0, (y0 + y1) / 2, h * 0.5); win(s, '-y', y0, -0.3, h * 0.5);
  K.cart(s, 0.2, 0.35, L >= 2 ? 'stone' : 'crates');
  K.logPile(s, -0.5, 0.6, L >= 2 ? 3 : 2);
  K.planks(s, 0.7, -0.4, 4);
  if (L >= 2) { K.blocks(s, 0.66, 0.7, 5, '#e2dccc'); K.hoist(s, 0.88, -0.1, 0.8, 'crate', -1); }
  if (L >= 3) { // blijde: werparm op een driehoekig gestel
    const bx = -0.45; const by = 0.18; const wd = K.mat.wood('#5a3a1e');
    for (const d of [-0.07, 0.07]) { s.cap([bx - 0.14, by + d, 0], [bx, by + d, 0.42], 0.015, wd); s.cap([bx + 0.14, by + d, 0], [bx, by + d, 0.42], 0.015, wd); }
    s.hcyl('y', bx, 0.42, 0.022, by - 0.09, by + 0.09, K.mat.wood('#4a3220'));
    s.cap([bx - 0.22, by, 0.64], [bx + 0.12, by, 0.32], 0.013, K.mat.wood(C.wood));
    s.box(bx + 0.07, by - 0.05, 0.2, bx + 0.17, by + 0.05, 0.32, K.mat.stone('#8f887c'));
    K.fig(s, 0.1, 0.68, { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hammer' }, 'work', 2);
  }
  if (L >= 4) { wing(s, L, 0.48, -0.92, 0.9, -0.42, h * 0.75); K.bannerCloth(s, -0.95, 0.0, 0.3, 0.28, C.blue); }
  if (L >= 5) { const t = pyrgos(s, -0.82, -0.84, 0.1, 0, h + 0.4, L); K.lampPost(s, 0.0, 0.9, 0.3); return { flag: K.flagPole(s, -0.82, -0.84, t - 0.03, 0.28) }; }
  if (L >= 3) return { flag: K.flagPole(s, x0 + 0.06, y0 + 0.06, h + 0.2, 0.3) };
  return {};
}

// ---------- stadscentrum ----------
// 1 een huis rond een binnenplaats met een zuilengang; 2 een grote hal met een portiek met fronton en een vleugel;
// 3-5 de tempel met zuilen rondom en een beschilderde fries; 4 groter, beelden in de frontons; 5 goud en vuurschalen.
function tc(s, st, L) {
  if (L >= 3) return temple(s, L);
  const A = {};
  base(s, -0.98, -0.98, 0.98, 0.98, L);
  if (L <= 1) {
    court(s, -0.4, -0.2, 0.86, 0.86);
    block(s, -0.88, -0.88, 0.88, -0.24, 0, 0.5, 1);
    const top = groof(s, -0.88, -0.88, 0.88, -0.24, 0.5, 'x', 1);
    block(s, -0.88, -0.24, -0.42, 0.88, 0, 0.44, 1);
    groof(s, -0.88, -0.24, -0.42, 0.88, 0.44, 'y', 1);
    colRow(s, -0.3, -0.12, 0.8, -0.12, 5, 0, 0.36, 1, 0.022);
    s.box(-0.42, -0.24, 0.36, 0.88, -0.08, 0.39, K.mat.plaster(C.white, 0.36, 0.4));
    s.gable(-0.42, -0.26, 0.88, -0.06, 0.39, 0.05, 'x', tileM(C.roof, 0.39), 0.02);
    lowWall(s, -0.42, 0.86, 0.1, 0.9, 0.18, 1); lowWall(s, 0.3, 0.86, 0.9, 0.9, 0.18, 1); lowWall(s, 0.86, -0.24, 0.9, 0.9, 0.18, 1);
    door(s, 'y', 0.9, 0.2, 0, 0.16, 0.17, '#5a3a1e');
    door(s, 'y', -0.24, 0.2, 0, 0.12, 0.26);
    for (const a of [-0.6, 0.0, 0.6]) win(s, '-y', -0.88, a, 0.24);
    win(s, 'x', 0.88, -0.56, 0.24); win(s, '-x', -0.88, -0.56, 0.24); win(s, '-x', -0.88, 0.4, 0.22); win(s, 'y', 0.88, -0.65, 0.22); win(s, 'x', -0.42, 0.5, 0.22);
    plant.olive(s, 0.45, 0.45, 0.13); amph(s, 0.2, 0.96); amph(s, 0.32, 0.97, 0.8);
    A.flag = K.flagPole(s, 0.6, -0.6, top - 0.05, 0.4); A.smoke = [-0.4, -0.55, top];
    return A;
  }
  // niveau 2: grote hal met een portiek (fronton naar voren) en een vleugel rechts
  const h = 0.66;
  block(s, -0.9, -0.9, 0.5, 0.1, 0, h, 2);
  const top = groof(s, -0.9, -0.9, 0.5, 0.1, h, 'x', 2);
  const px0 = -0.72; const px1 = -0.08;
  colRow(s, px0 + 0.03, 0.62, px1 - 0.03, 0.62, 4, 0.04, h - 0.06, 2, 0.03);
  s.box(px0 - 0.05, 0.04, 0, px1 + 0.05, 0.7, 0.04, K.mat.stone(C.socle));
  s.box(px0, 0.1, h - 0.04, px1, 0.66, h, K.mat.plaster(C.white, h - 0.04, h));
  groof(s, px0, 0.1, px1, 0.66, h, 'y', 2);
  door(s, 'y', 0.1, -0.4, 0.04, 0.16, 0.36);
  block(s, 0.5, -0.9, 0.9, 0.5, 0, h - 0.1, 2);
  groof(s, 0.5, -0.9, 0.9, 0.5, h - 0.1, 'y', 2);
  s.box(0.5, -0.9, h - 0.2, 0.905, 0.505, h - 0.17, K.mat.plain(C.blue));
  for (const a of [-0.55, -0.2, 0.15]) win(s, 'x', 0.9, a, 0.3, 0.08, 0.12);
  win(s, 'y', 0.5, 0.7, 0.3, 0.08, 0.12); win(s, 'y', 0.1, 0.25, 0.3, 0.08, 0.12);
  for (const a of [-0.6, -0.1, 0.4, 0.75]) win(s, '-y', -0.9, a, 0.3, 0.08, 0.12);
  win(s, '-x', -0.9, -0.4, 0.3, 0.08, 0.12);
  amph(s, 0.2, 0.7, 1.2); amph(s, 0.32, 0.74); K.sacks(s, -0.92, 0.6);
  A.flag = K.flagPole(s, 0.3, -0.7, top - 0.05, 0.45);
  return A;
}

// tempel (peripteros): de nok langs x, de frontons aan de x-kanten
function temple(s, L) {
  const big = L >= 4;
  const W = big ? 0.86 : 0.8; const D = big ? 0.6 : 0.56; const zs = 0.15; const ch = big ? 0.78 : 0.7;
  const ston = (k) => K.mat.stone(k % 2 ? '#e6dfcf' : '#d8d0be');
  for (let k = 0; k < 3; k++) { const d = 0.15 - k * 0.04; s.box(-W - d, -D - d, k * 0.05, W + d, D + d, (k + 1) * 0.05, ston(k)); }
  // cella met een deur aan de voorkant (+x)
  const cx0 = -W + 0.24; const cx1 = W - 0.26; const cy = D - 0.2;
  s.box(cx0, -cy, zs, cx1, cy, zs + ch, marbleM(zs, zs + ch));
  s.win('x', cx1, -0.12, 0.12, zs, zs + 0.46, K.mat.door(L >= 5 ? '#8a6a20' : '#5a3a1e'));
  // zuilen rondom
  const nx = big ? 8 : 7; const ny = 5;
  colRow(s, -W + 0.04, D - 0.04, W - 0.04, D - 0.04, nx, zs, ch, L, 0.048);
  colRow(s, -W + 0.04, -D + 0.04, W - 0.04, -D + 0.04, nx, zs, ch, L, 0.048);
  const dy = (2 * D - 0.08) / (ny - 1);
  for (let i = 1; i < ny - 1; i++) { const y = -D + 0.04 + dy * i; colRow(s, W - 0.04, y, W - 0.04, y, 1, zs, ch, L, 0.048); colRow(s, -W + 0.04, y, -W + 0.04, y, 1, zs, ch, L, 0.048); }
  // hoofdgestel: architraaf, beschilderde fries (blauw met rode, op 5 gouden metopen), kroonlijst
  const za = zs + ch;
  s.box(-W - 0.02, -D - 0.02, za, W + 0.02, D + 0.02, za + 0.05, marbleM(za, za + 0.1));
  s.box(-W - 0.025, -D - 0.025, za + 0.05, W + 0.025, D + 0.025, za + 0.11, K.mat.plain(C.blue));
  const mm = K.mat.plain(L >= 5 ? '#d4a017' : C.red); const z0 = za + 0.062; const z1 = za + 0.098;
  const step = (2 * W) / nx;
  for (let x = -W + step / 2; x < W; x += step) { s.box(x - 0.04, D + 0.02, z0, x + 0.04, D + 0.03, z1, mm); s.box(x - 0.04, -D - 0.03, z0, x + 0.04, -D - 0.02, z1, mm); }
  for (const y of [-D * 0.5, 0, D * 0.5]) { s.box(W + 0.02, y - 0.04, z0, W + 0.03, y + 0.04, z1, mm); s.box(-W - 0.03, y - 0.04, z0, -W - 0.02, y + 0.04, z1, mm); }
  s.box(-W - 0.04, -D - 0.04, za + 0.11, W + 0.04, D + 0.04, za + 0.14, K.mat.plaster('#f8f5ee', za, za + 0.2));
  const rz = za + 0.14; const rh = big ? 0.3 : 0.27;
  s.gable(-W - 0.04, -D - 0.04, W + 0.04, D + 0.04, rz, rh, 'x', tileM(C.roof, rz), 0.05);
  // blauw fronton aan beide kanten, net voor de gevel van het dak
  const a = -D; const b = D; const k = rh / (D + 0.09); const zf = rz + 0.02;
  for (const [xa, xb] of [[W + 0.045, W + 0.055], [-W - 0.055, -W - 0.045]]) {
    s.poly([[-1, 0, 0, -xa], [1, 0, 0, xb], [0, 0, -1, -zf], [0, k, 1, zf + k * b], [0, -k, 1, zf - k * a]], [xa, a, zf, xb, b, zf + k * D], K.mat.plain(C.blue));
  }
  const acro = L >= 5 ? K.mat.gold() : K.mat.stone('#f6f3ec');
  for (const ax of [W + 0.07, -W - 0.07]) {
    s.ell(ax, 0, rz + rh + 0.05, 0.035, 0.035, 0.06, acro);
    for (const ay of [D + 0.05, -D - 0.05]) s.ell(ax, ay, rz + 0.04, 0.025, 0.025, 0.04, acro);
  }
  if (big) { // beelden in de frontons en een altaar voor de tempel
    const fm = L >= 5 ? K.mat.gold() : K.mat.stone('#fbf8f0');
    for (const [x, sg] of [[W + 0.07, 1], [-W - 0.07, -1]]) for (const [y, hh] of [[-0.2, 0.09], [0, 0.15], [0.2, 0.09]]) s.ell(x + sg * 0.005, y, rz + 0.03 + hh * 0.5, 0.018, 0.03, hh * 0.45, fm);
    s.box(W + 0.18, -0.14, 0, W + 0.32, 0.14, 0.12, K.mat.stone('#e6dfcf'));
  }
  if (L >= 5) { // vuurschalen en gouden beelden voor de trap
    K.brazier(s, W + 0.28, D + 0.22); K.brazier(s, W + 0.28, -D - 0.22);
    K.statue(s, -W + 0.1, D + 0.28, true, 0.36); K.statue(s, 0.3, D + 0.28, true, 0.36);
  }
  return { flag: K.flagPole(s, -W * 0.55, 0, rz + rh * 0.9, 0.4) };
}

// ---------- monument: de gouden Athena ----------
// Een heiligdom (ontworpen op -2..2): 1 een trapsgewijze voet met een marmeren beeld; 2 groter beeld in brons, zuilen op
// de hoeken; 3 de gouden Athena met schild en speer; 4 een zuilenhal achteraan, beelden en olijfbomen; 5 vuurschalen op
// de zuilen, gouden kapitelen, cipressen.
function athena(s, x, y, z, H, m, L) {
  const k = (H * (s.kzz || 1)) / 0.52; const ivory = K.mat.plain('#efe0c4'); const deep = L >= 3 ? { k: 'gold', c: K.rgb('#d9a030') } : m; // goud en ivoor, zoals in het Parthenon
  const mats = (q) => (L >= 3 && q && (q.k === 'skin' || (q.k === 'plain' && q.c && q.c[0] < 0.3)) ? ivory : q && q.keep ? q.keep : m);
  figureStatue(s, x, y, z, k, { look: 'hoplite', armor: true, weapon: 'spear', team: '#c8963e', body: '#d9a030', civ: 'greek' }, mats, { yaw: Math.PI / 4, extra: (q) => { // lange peplos met plooien, een egis met een slangenrand
    const n = 18; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; const c = Math.cos(a); const w = Math.sin(a); const e = i % 2 ? 1 : 0.9; q.rcone([c * 0.036, w * 0.05, 0.25], [c * 0.072 * e, w * 0.082 * e, 0.012], 0.016, 0.019, { keep: i % 2 ? deep : m }); } q.frustum(0, 0, 0.066, 0.034, 0.01, 0.25, { keep: deep }, [1, 1.2, 1]); q.cyl(0, 0, 0.085, -0.004, 0.012, { keep: deep });
  } });
}
function monument(s, st, L) {
  s.box(-1.98, -1.98, 0, 1.98, 1.98, 0.02, { k: 'stone', c: K.rgb('#ded7c6'), row: 0.12, bw: 0.16 });
  // trapsgewijze voet
  const steps = Math.min(5, 2 + L); let z = 0.02;
  for (let k = 0; k < steps; k++) { const w = 1.5 - k * 0.14; s.box(-w, -w, z, w, w, z + 0.07, K.mat.stone(k % 2 ? '#ece6d8' : '#ddd5c3')); z += 0.07; }
  // sokkel
  const pw = 0.32 + L * 0.02; const ph = 0.32 + L * 0.04;
  s.box(-pw, -pw, z, pw, pw, z + ph, ashlar('#efe9dc'));
  s.box(-pw - 0.03, -pw - 0.03, z + ph, pw + 0.03, pw + 0.03, z + ph + 0.05, L >= 5 ? K.mat.gold() : K.mat.stone('#f4efe4'));
  if (L >= 3) s.box(-pw - 0.005, -pw - 0.005, z + ph - 0.09, pw + 0.005, pw + 0.005, z + ph - 0.05, K.mat.plain(C.blue));
  if (L >= 2) for (const f of FOUR) { const c = (f[0] === '-' ? -1 : 1) * pw; pane(s, f, c, -pw + 0.03, pw - 0.03, z + 0.05, z + ph - 0.11, { k: 'frieze', pat: 'guard', z0: z + 0.05, z1: z + ph - 0.11, n: 7, c: K.rgb('#efe9dc'), c2: K.rgb(L >= 5 ? '#d9a83a' : '#cfc5b0'), c3: K.rgb(L >= 5 ? '#c08a2a' : '#b8ad96'), re: 1, g: L >= 5 ? 1 : 0 }, 0.008); }
  const zs = z + ph + 0.05;
  const H = [0, 0.95, 1.2, 1.4, 1.5, 1.6][L];
  const m = L >= 3 ? K.mat.gold() : L === 2 ? K.mat.metal('#a8783a') : K.mat.plaster('#f2eee4', 0, 3);
  athena(s, 0, 0, zs, H, m, L);
  const A = { glow: [0, 0, zs + H * 0.62] };
  if (L >= 2) { // zuilen op de hoeken van de voet, op 5 met vuurschalen
    const cz = 0.09; const cw = 1.32;
    for (const [x, y] of [[cw, cw], [-cw, cw], [cw, -cw], [-cw, -cw]]) {
      s.cyl(x, y, 0.06, cz, cz + 1.0, marbleM(cz, cz + 1));
      s.box(x - 0.085, y - 0.085, cz + 1.0, x + 0.085, y + 0.085, cz + 1.06, L >= 5 ? K.mat.gold() : K.mat.stone('#ece6d8'));
      if (L >= 5) { s.cyl(x, y, 0.08, cz + 1.06, cz + 1.12, K.mat.gold()); s.ell(x, y, cz + 1.18, 0.06, 0.06, 0.09, K.mat.plain('#ff9d2e')); }
      else s.ell(x, y, cz + 1.1, 0.05, 0.05, 0.05, K.mat.plain(C.clay));
    }
  }
  if (L >= 4) { // zuilenhal (stoa) achteraan, olijfbomen en beelden
    const y0 = -1.95; const y1 = -1.6; const h = 0.6;
    s.box(-1.9, y0, 0, 1.2, y1 - 0.22, h, K.mat.plaster(C.white, 0, h));
    colRow(s, -1.85, y1, 1.15, y1, 9, 0, h - 0.03, L, 0.035);
    groof(s, -1.9, y0, 1.2, y1 + 0.04, h, 'x', L, { pitch: 0.35 });
    for (const a of [-1.5, -0.5, 0.5]) win(s, '-y', y0, a, 0.25, 0.08, 0.12);
    win(s, 'x', 1.2, -1.8, 0.25, 0.06, 0.1); win(s, '-x', -1.9, -1.8, 0.25, 0.06, 0.1);
    for (const [x, y] of [[1.75, 1.2], [1.75, -0.2], [1.2, 1.75], [-0.2, 1.75], [-1.75, 1.2]]) plant.olive(s, x, y, 0.16);
    for (const [x, y] of [[1.7, 1.7], [-1.7, 1.7], [1.7, -1.4]]) K.statue(s, x, y, L >= 5, 0.42);
  }
  if (L >= 5) for (const [x, y] of [[1.8, 0.5], [0.5, 1.8], [-1.8, 0.2], [1.8, -0.9]]) plant.cypress(s, x, y, 0.7);
  return A;
}

// ---------- haven: scheepshuizen (neosoikoi) en de vuurtoren van Alexandrië ----------
// variant = de kant van het water; eigen assen u (naar het water) en v (opzij), zie shore() in civkit.js.
// 1 leemhuisje, een kaïki op het strand en een houten steiger; 2 gewit pakhuis op een kade van gehouwen steen; 3 een
// scheepshuis op zuilen met een boot op de helling en een stenen pier; 4 een dubbel scheepshuis met een rode fries,
// een verdieping en een beeld van Poseidon; 5 marmer en goud, de Pharos met drie verdiepingen op de kop van de pier.
function harbor(s, st, L, variant = 0) {
  const h = shore(s, variant).as('greek'); const g = L >= 5; const A = {}; const sw = (c) => ashlar(L >= 5 ? '#eee8da' : L >= 4 ? '#e2dbcb' : c || C.stone);
  if (L <= 1) { const r = h.R(-0.47, -0.46, 0.48, 0.47); K.ground(s, ...r, C.dirt); } else { // kade met een rand van grote blokken
    h.box(-0.48, -0.48, 0, 0.42, 0.48, 0.016, { k: 'stone', c: K.rgb(L >= 4 ? '#e2dbca' : '#d3cab6'), row: 0.07, bw: 0.09 }); h.box(0.38, -0.5, -0.14, 0.5, 0.5, 0.034, sw()); h.box(0.365, -0.505, 0.03, 0.515, 0.505, 0.046, ashlar(L >= 4 ? '#f1ecdf' : '#ddd5c3'));
  }
  // pakhuis achteraan, de nok naar het water
  const u0 = -0.46; const u1 = L <= 1 ? -0.04 : 0.12; const v0 = -0.45; const v1 = L <= 1 ? -0.1 : -0.12; const H = [0, 0.3, 0.38, 0.4, 0.6, 0.62][L]; const r = h.R(u0, v0, u1, v1); const vm = (v0 + v1) / 2; const um = (u0 + u1) / 2;
  block(s, ...r, 0, H, L, {}); const top = groof(s, ...r, H, h.al, L); A.smoke = undefined; const wn = (n, c, a, z, w = 0.07, q = 0.09) => h.pane(n, c, a - w / 2, a + w / 2, z, z + q, winM());
  h.pane('+u', u1, vm - 0.06, vm + 0.06, 0.02, 0.25, K.mat.door(L >= 3 ? '#2e5fa8' : '#6b4224')); h.pane('-u', u0, vm - 0.05, vm + 0.05, 0.02, 0.22, K.mat.door('#5a3a1e')); for (const u of L >= 2 ? [um - 0.14, um + 0.14] : [um]) { wn('+v', v1, u, 0.17); wn('-v', v0, u, 0.17); }
  if (L >= 4) { for (const u of [um - 0.17, um, um + 0.17]) { wn('+v', v1, u, 0.42); wn('-v', v0, u, 0.42); } for (const v of [vm - 0.08, vm + 0.08]) { wn('+u', u1, v, 0.4); wn('-u', u0, v, 0.4); } h.box(u1, v0 + 0.02, 0.325, u1 + 0.1, v1 - 0.02, 0.34, K.mat.wood('#a88a5a')); for (const v of [v0 + 0.05, v1 - 0.05]) h.cap([u1, v, 0.24], [u1 + 0.09, v, 0.325], 0.009, K.mat.wood('#7a5634')); h.box(u1 + 0.09, v0 + 0.02, 0.34, u1 + 0.1, v1 - 0.02, 0.4, K.mat.wood('#2e5fa8')); }
  if (L <= 2) { // een boot op het strand of de helling, netten te drogen
    h.boat('greek', 0, 0.02, 0.27, L <= 1 ? 0.02 : 0.03, -0.12, 0.78, 0.03); for (const u of [-0.18, 0.18]) h.hcyl('v', u, 0.03, 0.025, 0.12, 0.4, { k: 'bark', c: K.rgb('#7a5634') }); h.nets(-0.42, 0.06, -0.42, 0.42, 0.25);
  } else { // scheepshuis: zuilen, een dak met de nok naar het water, op de helling een boot
    const n = L >= 4 ? 2 : 1; const a0 = L >= 4 ? -0.06 : -0.02; const a1 = 0.47; const W = (a1 - a0) / n; const zc = 0.33; const e0 = -0.46; const e1 = 0.26; const cm = marbleM(0, zc); const cap = g ? K.mat.gold() : K.mat.stone('#ece6d8');
    h.box(e0, a0, 0, e0 + 0.035, a1, zc, sw('#d9d1bf')); for (let i = 0; i <= n; i++) for (let k = 0; k < 4; k++) { const u = e0 + 0.1 + (k * (e1 - e0 - 0.13)) / 3; const v = a0 + 0.02 + i * (W - (0.04 / n)); if (i === 0 && L < 4 && k < 3) continue; h.cyl(u, v, 0.0195, 0.02, zc - 0.02, cm); const q = h.R(u - 0.027, v - 0.027, u + 0.027, v + 0.027); s.box(q[0], q[1], zc - 0.022, q[2], q[3], zc, cap); h.cyl(u, v, 0.025, 0.014, 0.03, K.mat.stone('#ece6d8')); }
    for (let i = 0; i < n; i++) { const b0 = a0 + i * W; const vc = b0 + W / 2; h.hull([[-0.4, b0 + 0.045, 0.015], [-0.4, b0 + W - 0.045, 0.015], [0.62, b0 + 0.045, -0.03], [0.62, b0 + W - 0.045, -0.03], [-0.4, b0 + 0.045, 0.09], [-0.4, b0 + W - 0.045, 0.09]], { k: 'boards', c: K.rgb('#9a7448'), bw: 0.05, ax: h.ac });
      if (i === 0 || L >= 5) h.boat('greek', 0, -0.02 + i * 0.03, vc, 0.05, 0, n > 1 ? 0.74 : 0.95, 0.075); else { h.boat('greek', 0, 0.04, vc, 0.05, Math.PI, 0.72, -0.075); }
      const q = h.R(e0, b0 + (n > 1 ? 0.004 : 0), e1, b0 + W - (n > 1 ? 0.004 : 0)); groof(s, ...q, zc, h.al, L, { h: 0.12, noAcro: !g }); }
    // Poseidon met zijn drietand op de kade
    if (L >= 4) { const [x, y] = h.U(0.42, -0.36); s.box(x - 0.055, y - 0.055, 0.03, x + 0.055, y + 0.055, 0.15, marbleM(0, 1)); s.box(x - 0.065, y - 0.065, 0.15, x + 0.065, y + 0.065, 0.165, K.mat.stone('#ece6d8')); const m = g ? K.mat.gold() : marbleM(0, 2); figureStatue(s, x, y, 0.165, 0.62, { look: 'peltast', weapon: 'spear', team: '#c8963e', body: '#d9a030', civ: 'greek' }, m, { yaw: h.turn(0.35), extra: (q) => { for (const d of [-0.028, 0.028]) { q.cap([0.095, -0.07 + d * 0.2, 0.42], [0.11, -0.07 + d, 0.52], 0.006, m); } } }); }
  }
  // steiger, vanaf 3 een stenen pier met bolders
  const jl = [0, 1.15, 1.32, 1.42, 1.46, 1.42][L]; const jw = L >= 3 ? 0.12 : 0.1;
  if (L <= 2) { h.pier(L <= 1 ? 0.34 : 0.44, jl, { w: jw, v: 0 }); if (L <= 1) h.coil(1.02, 0.04, 0.09, 0.9); } else {
    h.box(0.48, -jw, -0.16, jl, jw, 0.046, sw('#cfc7b5')); h.box(0.48, -jw - 0.014, 0.04, jl + 0.014, jw + 0.014, 0.06, ashlar(L >= 4 ? '#f1ecdf' : '#ddd5c3')); for (const u of [0.78, 1.1, jl - 0.08]) for (const sg of [-1, 1]) { if (g && u > 1.3) continue; h.cyl(u, sg * (jw - 0.02), 0.017, 0.06, 0.115, K.mat.stone('#8f897e')); h.cyl(u, sg * (jw - 0.02), 0.023, 0.105, 0.12, L >= 5 ? K.mat.gold() : K.mat.stone('#8f897e')); }
    h.crane(0.44, L >= 4 ? -0.2 : -0.36, 0.034, 0.56, { a: L >= 4 ? 0.15 : 0.5, r: 0.2, load: (u, v, z) => { const [x, y] = h.U(u, v); for (const [a, b] of [[0, 0.02], [0.02, -0.015], [-0.02, -0.015]]) { s.ell(x + a, y + b, z - 0.05, 0.022, 0.022, 0.04, K.mat.plain(C.clay)); } s.cyl(x, y, 0.045, z - 0.012, z - 0.006, K.mat.plain('#cdbb92')); } });
  }
  // amforen, manden vis, touw
  const am = (u, v, k = 1, z = 0) => { const [x, y] = h.U(u, v); if (z) { const m = K.mat.plain(C.clay); s.ell(x, y, z + 0.06 * k, 0.034 * k, 0.034 * k, 0.06 * k, m); s.cyl(x, y, 0.013 * k, z + 0.1 * k, z + 0.14 * k, m); } else amph(s, x, y, k); };
  for (const [u, v, k] of L <= 1 ? [[0.08, -0.4, 1], [0.15, -0.36, 0.85], [0.06, -0.31, 0.8]] : [[0.18, -0.42, 1.05], [0.25, -0.45, 0.9], [0.24, -0.38, 0.95], [0.31, -0.42, 0.8]].slice(0, L >= 4 ? 2 : 4)) am(u, v, k, 0.014); h.fish(L <= 1 ? 0.3 : 0.32, L <= 1 ? 0.06 : -0.06, 0.016, 1); if (L >= 2) h.fish(0.28, 0.0, 0.016, 0.85, { k: 'wicker', c: K.rgb('#a98448') }); if (L >= 3) h.coil(0.95, -0.05, 0.06, 0.9);
  h.angler(L >= 5 ? 1.2 : jl - 0.1, -0.02, L <= 2 ? 0.09 : 0.06, L >= 5 ? -1 : 1, { body: '#d6c49a', skin: 1, hat: '#d8c08a' });
  if (L >= 2) h.live(0.3, L >= 3 ? -0.1 : 0.0, { body: '#b85a3a', carry: 'sack', skin: 0 }, 'walk', 2);
  if (L >= 4) { const [x, y] = h.U(0.44, 0.45); K.bannerCloth(s, x, y, 0.28, 0.26, C.blue, h.al); }
  if (g) { // Pharos: een vierkante, een achthoekige en een ronde toren, een vuur en een gouden beeld
    const u = 1.55; const [x, y] = h.U(u, 0); const f = (z0, z1) => ashlar('#f4efe4'); h.box(u - 0.2, -0.17, -0.16, u + 0.17, 0.17, 0.06, ashlar('#cfc7b5')); h.box(u - 0.21, -0.18, 0.06, u + 0.18, 0.18, 0.085, ashlar('#f1ecdf'));
    batter(s, x - 0.13, y - 0.13, x + 0.13, y + 0.13, 0.085, 0.62, 0.022, 0.022, f()); s.box(x - 0.125, y - 0.125, 0.62, x + 0.125, y + 0.125, 0.64, K.mat.plain(C.blue)); s.box(x - 0.135, y - 0.135, 0.64, x + 0.135, y + 0.135, 0.665, marbleM(0, 1)); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.ell(x + a * 0.12, y + b * 0.12, 0.685, 0.016, 0.016, 0.026, K.mat.gold());
    for (const n of ['+x', '-x', '+y', '-y']) { const c = (n[1] === 'x' ? x : y) + (n[0] === '-' ? -1 : 1) * 0.118; const a = n[1] === 'x' ? y : x; for (const z of [0.24, 0.42]) pane(s, n, c, a - 0.02, a + 0.02, z, z + 0.075, winM(), 0.02); } h.pane('-u', u - 0.128, -0.035, 0.035, 0.085, 0.2, K.mat.door('#2e5fa8'), 0.012);
    prism(s, x, y, 8, 0.088, 0.076, 0.665, 0.95, f(), Math.PI / 8); prism(s, x, y, 8, 0.094, 0.094, 0.95, 0.972, marbleM(0, 1), Math.PI / 8); for (const a of [0, 1, 2, 3]) { const w = (a * Math.PI) / 2; turned(s, x, y, w, 0.07, -0.014, 0.77, 0.086, 0.014, 0.85, K.mat.plain('#2a3448')); }
    s.cyl(x, y, 0.052, 0.972, 1.1, marbleM(0, 2)); s.cyl(x, y, 0.066, 1.1, 1.118, K.mat.gold()); s.cyl(x, y, 0.034, 1.118, 1.2, K.mat.plain('#ffb84a', true)); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.cyl(x + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05, 0.0085, 1.118, 1.2, marbleM(1, 2)); } s.cyl(x, y, 0.064, 1.2, 1.216, marbleM(1, 2)); s.cone(x, y, 0.06, 1.216, 1.27, K.mat.gold());
    figureStatue(s, x, y, 1.26, 0.42, { look: 'peltast', weapon: 'spear', team: '#c8963e', body: '#d9a030', civ: 'greek' }, K.mat.gold(), { yaw: Math.PI / 4 }); A.glow = [x, y, 1.16];
  }
  delete A.smoke; return A;
}

// ---------- molen ----------
// een stenen rosmolen (twee molenstenen als een zandloper, rondgedraaid met een trekboom) naast een maalhuis.
// 1 met de hand gedraaid naast een leemhuisje; 2 gewit maalhuis en een ezel aan de boom; 3 gehouwen steen, een
// broodoven en voorraadkruiken; 4 een graanschuur rechts en een vaandel; 5 een torentje, goud en lantaarns.
function quern(s, x, y, L, bar = true) { // bar = de stok waarmee je hem met de hand draait
  const m = K.mat.stone(L >= 3 ? '#cfc7b6' : '#a89f8e');
  s.cyl(x, y, 0.17, 0, 0.03, K.mat.stone('#bdb5a4'));
  s.cyl(x, y, 0.065, 0.03, 0.08, m);
  s.frustum(x, y, 0.075, 0.04, 0.08, 0.15, m);
  s.frustum(x, y, 0.04, 0.075, 0.15, 0.22, m);
  if (bar) s.box(x - 0.2, y - 0.012, 0.14, x + 0.2, y + 0.012, 0.165, K.mat.wood('#5a3a1e'));
  if (L >= 5) s.cyl(x, y, 0.078, 0.2, 0.215, K.mat.gold());
}
function mill(s, st, L) {
  base(s, -0.46, -0.46, 0.46, 0.46, L);
  const x0 = -0.42; const y0 = -0.42; const x1 = L >= 3 ? 0.16 : L >= 2 ? 0.06 : -0.02; const y1 = L >= 2 ? -0.04 : -0.1;
  const h = 0.32 + L * 0.03;
  block(s, x0, y0, x1, y1, 0, h, L, L >= 3 ? { stone: true, noSocle: true } : {});
  const top = groof(s, x0, y0, x1, y1, h, 'x', L);
  door(s, 'y', y1, -0.26, 0.01, 0.12, 0.22, '#5a3a1e');
  win(s, 'y', y1, (x1 - 0.1), h * 0.5); win(s, '-y', y0, -0.2, h * 0.5); win(s, '-x', x0, (y0 + y1) / 2, h * 0.5); win(s, 'x', x1, (y0 + y1) / 2, h * 0.5);
  const qx = 0.2; const qy = 0.24;
  quern(s, qx, qy, L, L < 2);
  if (L >= 2) K.donkey(s, qx, qy, 0.27, qx + 0.17, qy + 0.1, 0.66);
  else K.fig(s, qx - 0.2, qy + 0.06, { body: '#8a6a3a', hat: '#d8c39a' }, 'work', 1);
  K.sacks(s, -0.3, 0.2);
  amph(s, -0.42, 0.42); amph(s, -0.32, 0.44, 0.85);
  const A = {};
  if (L >= 3) { // broodoven en voorraadkruiken
    s.cyl(-0.17, 0.35, 0.09, 0, 0.05, K.mat.stone('#bdb5a4'));
    s.ell(-0.17, 0.35, 0.05, 0.085, 0.085, 0.09, K.mat.plaster('#e6d8bc', 0, 0.15), 0.05);
    s.box(-0.19, 0.43, 0.05, -0.15, 0.448, 0.1, K.mat.plain('#2a1d12'));
    A.smoke = [-0.17, 0.35, 0.15];
    K.hoist(s, x1 - 0.04, y1, h + 0.06, 'sack', 1);
  }
  if (L >= 4) { // graanschuur rechts
    block(s, 0.22, -0.44, 0.46, -0.06, 0, h * 0.8, L, { stone: true, noSocle: true });
    groof(s, 0.22, -0.44, 0.46, -0.06, h * 0.8, 'y', L, { noAcro: true, noBand: true });
    door(s, 'y', -0.06, 0.34, 0, 0.1, 0.18, '#5a3a1e'); win(s, 'x', 0.46, -0.25, h * 0.4); win(s, '-y', -0.44, 0.34, h * 0.4);
    K.wallBanner(s, 'x', x1 > 0.2 ? 0.46 : x1, -0.4, 0.08, h - 0.3, h - 0.06, C.blue, '#d9ad3c');
  }
  if (L >= 5) { pyrgos(s, x0 + 0.08, y0 + 0.08, 0.07, top - 0.1, top + 0.12, L); K.lampPost(s, 0.44, 0.44, 0.28); K.lampPost(s, -0.44, 0.06, 0.28); }
  return A;
}

// ---------- academie (2x2, 3 niveaus) ----------
// de school van de filosofen: 1 een zuilenhal achteraan met een olijfboom en twee geleerden; 2 een tweede zuilenhal
// links, een geplaveid plein met een fontein en een beeld; 3 een bibliotheek als tempeltje rechts, rood-gouden fries,
// gouden acroteria en kapitelen, een gouden beeld, vaandels en lantaarns. variant: wat er al onderzocht is (bits).
function academy(s, st, L, v = 0) {
  const lv = [0, 2, 3, 5][L];
  base(s, -0.98, -0.98, 0.98, 0.98, L >= 2 ? 3 : 1);
  court(s, -0.4, -0.3, 0.6, 0.6);
  const h = 0.5 + L * 0.06;
  const top = hall(s, lv, -0.94, -0.94, 0.56, -0.52, h);
  door(s, 'y', -0.52, -0.2, 0.02, 0.14, 0.3, '#5a3a1e');
  for (const a of [-0.62, 0.22]) win(s, 'y', -0.52, a, h * 0.4);
  plant.olive(s, 0.25, 0.3, 0.14);
  const robe = (c) => ({ body: c, look: 'noble' });
  K.fig(s, -0.05, 0.25, robe('#ece6d8'), 'idle', 0);
  K.fig(s, 0.08, 0.05, robe('#2e5fa8'), 'idle', 3);
  s.box(-0.3, 0.52, 0, 0.1, 0.6, 0.07, K.mat.stone('#ece6d8')); // bank
  if (L >= 2) { // zuilenhal links en een fontein
    const h2 = h * 0.82;
    block(s, -0.96, -0.3, -0.74, 0.7, 0, h2, lv);
    colRow(s, -0.5, -0.24, -0.5, 0.64, 5, 0, h2 - 0.04, lv, 0.022);
    groof(s, -0.96, -0.3, -0.48, 0.7, h2, 'y', lv, { noAcro: true, pitch: 0.42 });
    win(s, '-x', -0.96, 0.0, h2 * 0.45); win(s, '-x', -0.96, 0.4, h2 * 0.45); win(s, 'y', 0.7, -0.85, h2 * 0.45);
    K.fountain(s, 0.15, -0.1, 0.12, L >= 3);
    K.fig(s, -0.25, 0.3, robe('#a83a2a'), 'idle', 5);
  }
  let flag = L >= 3 ? null : K.flagPole(s, 0.46, -0.86, top - 0.06, 0.4);
  if (L >= 3) { // bibliotheek: tempeltje met een portiek naar voren
    const bx0 = 0.64; const bx1 = 0.94; const by0 = -0.94; const by1 = -0.2; const hb = 0.56;
    s.box(bx0 - 0.02, by0 - 0.02, 0, bx1 + 0.02, by1 + 0.02, 0.05, K.mat.stone(C.socle));
    s.box(bx0 + 0.02, by0, 0.05, bx1 - 0.02, by1 - 0.2, hb, marbleM(0.05, hb));
    colRow(s, bx0 + 0.04, by1 - 0.04, bx1 - 0.04, by1 - 0.04, 3, 0.05, hb - 0.05, 5, 0.022);
    groof(s, bx0, by0, bx1, by1, hb, 'y', 5, { pitch: 0.5 });
    door(s, 'y', by1 - 0.2, (bx0 + bx1) / 2, 0.05, 0.1, 0.24, '#8a6a20');
    win(s, 'x', bx1 - 0.02, -0.7, 0.28); win(s, '-y', by0, (bx0 + bx1) / 2, 0.28);
    K.statue(s, 0.55, 0.62, true, 0.36);
    K.bannerCloth(s, 0.96, 0.1, 0.3, 0.28, C.blue, 'x'); K.bannerCloth(s, -0.4, 0.96, 0.3, 0.28, C.red);
    K.lampPost(s, 0.75, 0.2, 0.3); K.lampPost(s, -0.3, 0.75, 0.3);
    flag = K.flagPole(s, 0.79, -0.6, 0.56 + 0.2, 0.36);
  } else if (L === 2) K.statue(s, 0.55, 0.62, false, 0.32);
  // onderzoek: rollen op een rek, een schietschijf, een harnas op een paal, een vuurschaal
  if (v & 1) { s.box(0.84, 0.36, 0, 0.94, 0.62, 0.2, K.mat.wood('#6b4523')); for (const y of [0.42, 0.5, 0.58]) s.hcyl('x', y, 0.14, 0.022, 0.83, 0.95, K.mat.plain('#efe3c2')); }
  if (v & 2) K.target(s, 0.9, 0.86, false);
  if (v & 4) { s.cyl(0.62, 0.9, 0.012, 0, 0.3, K.mat.wood('#5a3a1e')); s.ell(0.62, 0.9, 0.24, 0.05, 0.06, 0.07, K.mat.metal('#b8923a')); s.ell(0.62, 0.9, 0.33, 0.03, 0.03, 0.035, K.mat.metal('#b8923a')); }
  const A = { flag };
  if (v & 8) { K.brazier(s, 0.36, 0.86); A.smoke = [0.36, 0.86, 0.3]; }
  return A;
}

// ---------- gildehuis (2x2) ----------
// een koopmanshal (emporion) met een zuilengang en een erf vol amforen, balen en kisten.
// 1 een gewitte hal met zuilen; 2 breder en hoger, een kraam en een kar; 3 een blauwe band, een hijsbalk en een weegschaal;
// 4 een pakhuis rechts, een rode fries en vaandels; 5 een torentje, goud, een gouden Hermes en lantaarns.
// tholos: een rond tempeltje op treden, zuilen rondom en een kegeldak van pannen; hier bewaart het gilde zijn schat (Hermes op de top)
function tholos(s, x, y, r, L) {
  const g = L >= 5; const n = 10; let z = 0; for (let i = 0; i < 3; i++) { s.cyl(x, y, r + 0.05 - i * 0.02, z, z + 0.026, { ...K.mat.stone(i % 2 ? '#ece6d8' : '#ddd5c3'), rd: 1 }); z += 0.026; } const h = z + 0.36; s.cyl(x, y, r * 0.62, z, h, { ...K.mat.plaster(C.marble, z, h), rd: 1 }); s.cyl(x, y, r * 0.63, z, z + 0.06, K.mat.plain(C.red)); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.2832; const px = x + Math.cos(a) * (r - 0.02); const py = y + Math.sin(a) * (r - 0.02); s.frustum(px, py, 0.021, 0.017, z, h - 0.02, marbleM(z, h)); s.box(px - 0.024, py - 0.024, h - 0.022, px + 0.024, py + 0.024, h, g ? K.mat.gold() : marbleM(z, h)); }
  pane(s, '+y', y + r * 0.62, x - 0.055, x + 0.055, z, z + 0.24, K.mat.door('#7a3a22'), 0.012); s.cyl(x, y, r + 0.012, h, h + 0.055, { k: 'frieze', pat: 'key', z0: h, z1: h + 0.055, n: 17, c: K.rgb('#f4f0e6'), c2: K.rgb(C.blue), c3: K.rgb(C.red), re: 0.4, rd: 1 }); s.cyl(x, y, r + 0.035, h + 0.055, h + 0.07, marbleM(h, h + 1)); s.cone(x, y, r + 0.045, h + 0.07, h + 0.26, { ...M.tiles(C.roof), rd: 1 }); const top = h + 0.26; s.cyl(x, y, 0.035, top - 0.04, top + 0.005, g ? K.mat.gold() : marbleM(0, 2));
  if (g) figureStatue(s, x, y, top, 0.62, { look: 'peltast', weapon: 'spear', team: '#c8963e', body: '#d9a030', civ: 'greek' }, K.mat.gold(), { yaw: Math.PI / 4, mode: 'walk', f: 2 }); else s.ell(x, y, top + 0.02, 0.024, 0.024, 0.036, L >= 4 ? K.mat.gold() : marbleM(0, 2));
}
function guild(s, st, L) {
  const hl = [0, 2, 2, 3, 4, 5][L];
  base(s, -0.98, -0.98, 0.98, 0.98, L >= 3 ? 3 : 2);
  if (L >= 2) court(s, -0.9, -0.2, 0.5, 0.9);
  const x1 = L >= 2 ? 0.5 : 0.2; const h = L >= 2 ? 0.66 + L * 0.04 : 0.56;
  const top = hall(s, hl, -0.92, -0.94, x1, -0.5, h);
  door(s, 'y', -0.5, -0.36, 0.02, 0.16, 0.32, '#5a3a1e');
  for (const a of [-0.72, 0.0]) win(s, 'y', -0.5, a, h * 0.4);
  if (L >= 2) for (let a = -0.74; a < x1 - 0.1; a += 0.3) win(s, '-y', -0.94, a, h * 0.75, 0.06, 0.08);
  // handelswaar
  const jars = [[-0.8, -0.06], [-0.7, -0.04], [-0.75, 0.05], [-0.62, 0.0], [-0.84, 0.08], [-0.66, 0.1]].slice(0, 2 + L);
  for (const [x, y] of jars) amph(s, x, y, 1.15);
  K.sacks(s, 0.3, 0.1); K.barrel(s, -0.85, 0.85); K.crate(s, -0.84, 0.32, 0.06);
  K.fig(s, -0.2, 0.3, { body: '#7a5a2b', hat: '#3a2a1c' }, 'idle', 0);
  if (L >= 2) { K.cart(s, 0.2, 0.65, 'crates'); K.stallAt(s, -0.55, 0.6, 1, 0.9); K.fig(s, 0.05, 0.4, { body: '#2e5fa8', skin: 1, carry: 'gold' }, 'idle', 2); }
  if (L >= 3) { // hijsbalk en een weegschaal
    K.hoist(s, x1 - 0.1, -0.94, h + 0.08, 'sack', -1);
    s.cyl(-0.25, 0.05, 0.012, 0, 0.32, K.mat.wood('#5a3a1e'));
    s.box(-0.37, 0.04, 0.31, -0.13, 0.06, 0.325, K.mat.metal('#b8923a'));
    for (const x of [-0.35, -0.15]) s.cyl(x, 0.05, 0.04, 0.16, 0.175, K.mat.metal('#b8923a'));
    K.crate(s, -0.84, 0.32, 0.05, 0.1);
  }
  if (L >= 4) { // pakhuis rechts
    block(s, 0.6, -0.94, 0.94, -0.12, 0, h * 0.8, L, { stone: true, noSocle: true });
    groof(s, 0.6, -0.94, 0.94, -0.12, h * 0.8, 'y', L, { noAcro: true });
    door(s, 'y', -0.12, 0.77, 0, 0.14, 0.26, '#5a3a1e'); win(s, 'x', 0.94, -0.55, h * 0.45); win(s, '-y', -0.94, 0.77, h * 0.45);
    K.bannerCloth(s, -0.96, 0.4, 0.3, 0.28, C.blue); K.bannerCloth(s, 0.96, 0.55, 0.3, 0.28, C.red, 'x');
  }
  if (L >= 2) tholos(s, 0.66, L >= 4 ? 0.42 : 0.1, 0.26, L);
  if (L >= 5) {
    const t = pyrgos(s, -0.8, -0.82, 0.1, h - 0.05, h + 0.42, L); K.lampPost(s, 0.55, 0.92, 0.3); K.lampPost(s, -0.92, 0.3, 0.3);
    return { flag: K.flagPole(s, -0.8, -0.82, t - 0.03, 0.28) };
  }
  return { flag: K.flagPole(s, x1 - 0.1, -0.84, top - 0.06, 0.4) };
}

// ---------- bouwloods (2x2, 3 niveaus) ----------
// een tempel in aanbouw: 1 een houten loods, steenblokken en een trap met liggende zuiltrommels; 2 stenen pijlers,
// zuilen half rechtop in de steigers, een kraan met een tredmolen en een kar; 3 een gewitte werkplaats, de zuilen tot
// boven met een architraaf, vaandels en een gouden windwijzer op de kraan.
function lodge(s, st, L) {
  base(s, -0.98, -0.98, 0.98, 0.98, 1);
  const wd = K.mat.wood(C.wood); const pole = K.mat.wood('#6b4523');
  const x0 = -0.92; const x1 = -0.16; const y0 = -0.92; const y1 = -0.4; const h = 0.44 + L * 0.05;
  if (L >= 3) {
    block(s, x0, y0, x1, y1, 0, h, L);
    door(s, 'y', y1, -0.54, 0.05, 0.2, 0.3, '#5a3a1e');
    win(s, 'y', y1, -0.82, h * 0.45); win(s, 'y', y1, -0.28, h * 0.45); win(s, 'x', x1, (y0 + y1) / 2, h * 0.45);
    win(s, '-x', x0, (y0 + y1) / 2, h * 0.45); win(s, '-y', y0, -0.7, h * 0.45); win(s, '-y', y0, -0.35, h * 0.45);
  } else {
    const pm = L >= 2 ? ashlar() : wd;
    for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) s.box(x - 0.025, y - 0.025, 0, x + 0.025, y + 0.025, h, pm);
    s.box(x0, y0 - 0.02, 0, x1, y0 + 0.02, h, L >= 2 ? ashlar() : K.mat.plaster(C.mud, 0, h));
    K.planks(s, -0.7, -0.66, 4); K.logPile(s, -0.36, -0.66, 3);
  }
  const top = groof(s, x0, y0, x1, y1, h, 'x', L);
  // de tempel in aanbouw: voet, zuilen in trommels, steigers
  const tx0 = 0.12; const tx1 = 0.92; const ty0 = -0.92; const ty1 = -0.3;
  s.box(tx0, ty0, 0, tx1, ty1, 0.05, K.mat.stone('#ddd5c3'));
  s.box(tx0 + 0.04, ty0 + 0.04, 0.05, tx1 - 0.04, ty1 - 0.04, 0.1, K.mat.stone('#ece6d8'));
  const ch = 0.72;
  const hs = [[0.12, 0.06, 0, 0], [0.5, 0.36, 0.22, 0.1], [ch, ch, ch, 0.5]][L - 1];
  const cols = [[tx0 + 0.1, ty1 - 0.1], [tx0 + 0.36, ty1 - 0.1], [tx0 + 0.62, ty1 - 0.1], [tx0 + 0.1, ty0 + 0.1]];
  cols.forEach(([x, y], i) => { if (hs[i] > 0) s.cyl(x, y, 0.045, 0.1, 0.1 + hs[i], marbleM(0.1, 0.1 + ch)); });
  if (L >= 3) { // architraaf over de eerste zuilen
    for (const [x, y] of cols.slice(0, 3)) s.box(x - 0.06, y - 0.06, 0.1 + ch, x + 0.06, y + 0.06, 0.14 + ch, K.mat.stone('#ece6d8'));
    s.box(tx0 + 0.04, ty1 - 0.15, 0.14 + ch, tx0 + 0.68, ty1 - 0.05, 0.2 + ch, marbleM(0.8, 1));
  }
  if (L >= 2) { // steiger voor de zuilen
    const sh = L >= 3 ? ch + 0.28 : 0.62;
    for (const x of [tx0 + 0.02, tx0 + 0.36, tx0 + 0.7]) s.box(x - 0.012, ty1 - 0.012, 0, x + 0.012, ty1 + 0.012, sh, pole);
    s.box(tx0 - 0.01, ty1 - 0.02, sh - 0.16, tx0 + 0.72, ty1 + 0.06, sh - 0.14, K.mat.wood('#8a5f33'));
    s.box(tx0 - 0.01, ty1 - 0.02, 0.34, tx0 + 0.72, ty1 + 0.06, 0.36, K.mat.wood('#8a5f33'));
  }
  // liggende zuiltrommels en blokken
  const drum = marbleM(0, 0.2);
  s.hcyl('x', 0.15, 0.045, 0.045, 0.3, 0.42, drum); s.hcyl('x', 0.3, 0.045, 0.045, 0.5, 0.6, drum);
  if (L >= 2) s.hcyl('y', 0.82, 0.045, 0.045, 0.08, 0.2, drum);
  K.blocks(s, -0.6, 0.5, L >= 2 ? 6 : 4, '#e6e0d2'); K.blocks(s, -0.3, 0.75, 3, '#d3ccbc');
  K.fig(s, -0.1, 0.4, { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hammer' }, 'work', 2);
  if (L >= 2) { // kraan met een tredmolen
    const cx = 0.4; const cy = 0.25; const ap = [cx, cy - 0.1, 1.05];
    s.cap([cx - 0.14, cy, 0], ap, 0.016, pole); s.cap([cx + 0.14, cy, 0], ap, 0.016, pole);
    s.cap([cx, cy - 0.12, 0.3], [cx + 0.02, cy - 0.5, 1.12], 0.014, pole);
    s.cap([cx + 0.02, cy - 0.5, 1.1], [cx + 0.02, cy - 0.5, 0.62], 0.004, K.mat.plain('#cdbb92'));
    s.box(cx - 0.04, cy - 0.54, 0.54, cx + 0.08, cy - 0.46, 0.62, K.mat.stone('#e6e0d2'));
    s.hcyl('x', cy + 0.08, 0.2, 0.18, cx - 0.04, cx + 0.04, K.mat.wood('#8a5f33'));
    K.cart(s, -0.5, 0.15, 'stone');
    K.fig(s, 0.7, 0.3, { body: '#6f7f4a', weapon: 'tool', tool: 'pick' }, 'work', 5);
    if (L >= 3) K.goldVane(s, ap[0], ap[1], ap[2]);
  }
  if (L >= 3) {
    K.bannerCloth(s, 0.94, 0.0, 0.3, 0.26, C.blue, 'x'); K.bannerCloth(s, -0.94, 0.0, 0.3, 0.26, C.red, 'x');
    return { flag: K.flagPole(s, x0 + 0.08, y0 + 0.08, top - 0.04, 0.34) };
  }
  return {};
}

// ---------- adelshof (2x2, 3 niveaus; de hoogte al x1,2) ----------
// een herenhuis rond een zuilenhof (peristylium): 1 het hoofdhuis met een verdieping, een vleugel links, een zuilengang
// in de hof en een poortje met een fronton; 2 een vleugel rechts, een fontein, vaandels en een edelman met zijn paard;
// 3 een uitkijktoren met goud, gouden acroteria, kapitelen en beelden aan de poort, vuurschalen en lantaarns.
function adelshof(s, st, L) {
  const lv = [0, 3, 4, 5][L];
  base(s, -0.98, -0.98, 0.98, 0.98, 3);
  court(s, -0.5, -0.36, L >= 2 ? 0.5 : 0.9, 0.9);
  // hoofdhuis met een verdieping
  const h = 0.62 + L * 0.06; const mid = h * 0.5;
  block(s, -0.94, -0.94, 0.52, -0.4, 0, h, lv);
  s.box(-0.945, -0.945, mid, 0.525, -0.395, mid + 0.025, K.mat.plain(L >= 2 ? C.red : C.blue));
  const top = groof(s, -0.94, -0.94, 0.52, -0.4, h, 'x', lv);
  for (const a of [-0.72, -0.42, 0.0, 0.3]) { win(s, 'y', -0.4, a, mid + 0.06, 0.06, 0.1); win(s, '-y', -0.94, a, mid + 0.06, 0.06, 0.1); win(s, '-y', -0.94, a, 0.14, 0.06, 0.1); }
  win(s, 'x', 0.52, -0.67, mid + 0.06, 0.06, 0.1); win(s, '-x', -0.94, -0.67, mid + 0.06, 0.06, 0.1);
  door(s, 'y', -0.4, -0.2, 0.05, 0.16, 0.3, L >= 3 ? '#8a6a20' : '#4a2e18');
  // vleugel links
  const h2 = h * 0.62;
  block(s, -0.94, -0.4, -0.6, 0.56, 0, h2, lv);
  groof(s, -0.94, -0.4, -0.6, 0.56, h2, 'y', lv, { noAcro: true });
  for (const a of [-0.2, 0.2]) win(s, '-x', -0.94, a, h2 * 0.45);
  win(s, 'y', 0.56, -0.77, h2 * 0.45); win(s, 'x', -0.6, 0.35, h2 * 0.45);
  // zuilengang in de hof (voor het hoofdhuis en langs de vleugel)
  const ph = h2 - 0.02;
  colRow(s, -0.46, -0.2, 0.48, -0.2, 5, 0.014, ph, lv, 0.022);
  s.box(-0.6, -0.4, ph, 0.52, -0.17, ph + 0.04, K.mat.plaster(C.white, ph, ph + 0.04));
  s.gable(-0.6, -0.42, 0.54, -0.15, ph + 0.04, 0.06, 'x', tileM(C.roof, ph), 0.02);
  if (L >= 2) { // vleugel rechts
    block(s, 0.6, -0.94, 0.94, 0.3, 0, h2, lv);
    groof(s, 0.6, -0.94, 0.94, 0.3, h2, 'y', lv, { noAcro: true });
    for (const a of [-0.6, -0.2, 0.1]) win(s, 'x', 0.94, a, h2 * 0.45);
    win(s, '-x', 0.6, 0.0, h2 * 0.45); win(s, 'y', 0.3, 0.77, h2 * 0.45); win(s, '-y', -0.94, 0.77, h2 * 0.45);
    K.wallBanner(s, 'y', -0.4, -0.58, 0.08, mid + 0.04, h - 0.04, C.blue, '#d9ad3c');
    K.wallBanner(s, 'y', -0.4, 0.4, 0.08, mid + 0.04, h - 0.04, C.blue, '#d9ad3c');
  }
  // muur vooraan met een poortje (twee zuilen en een fronton)
  const fy = 0.92; const gx0 = -0.12; const gx1 = 0.2; const wh = 0.2;
  lowWall(s, -0.6, fy, gx0, fy + 0.04, wh, 3); lowWall(s, gx1, fy, 0.94, fy + 0.04, wh, 3);
  lowWall(s, 0.92, L >= 2 ? 0.3 : -0.4, 0.96, fy + 0.04, wh, 3); lowWall(s, -0.94, 0.56, -0.9, fy + 0.04, wh, 3);
  colRow(s, gx0 + 0.03, fy + 0.02, gx1 - 0.03, fy + 0.02, 2, 0, 0.36, lv, 0.022);
  groof(s, gx0 - 0.02, fy - 0.06, gx1 + 0.02, fy + 0.1, 0.36, 'y', lv, { pitch: 0.55 });
  // tuin
  plant.olive(s, 0.3, 0.35, 0.13); plant.cypress(s, -0.42, 0.75, 0.5); plant.cypress(s, 0.72, 0.75, 0.5);
  K.fig(s, 0.0, 0.2, { body: '#5b2a7a', look: 'noble' }, 'idle', 0);
  const A = { glow: [0.04, fy + 0.06, 0.3] };
  let flag = L >= 3 ? null : K.flagPole(s, 0.36, -0.86, top - 0.06, 0.4);
  if (L >= 2) {
    K.fountain(s, -0.15, 0.45, 0.13, L >= 3);
    K.horse(K.figXf(s, 0.45, 0.62), { horse: '#3d3530', noRider: true }, 'idle', 0);
    K.fig(s, 0.3, 0.7, { body: '#a83a2a', look: 'noble' }, 'idle', 2);
  }
  if (L >= 3) { // uitkijktoren met goud
    const t = pyrgos(s, -0.22, -0.67, 0.13, h - 0.06, h + 0.46, 5);
    flag = K.flagPole(s, -0.22, -0.67, t - 0.02, 0.32);
    K.statue(s, gx0 - 0.1, fy + 0.0, true, 0.34); K.statue(s, gx1 + 0.1, fy + 0.0, true, 0.34);
    K.brazier(s, -0.42, 0.25); K.lampPost(s, 0.72, 0.4, 0.3); K.lampPost(s, -0.45, 0.9, 0.3);
  }
  A.flag = flag;
  return A;
}

// ---------- kathedraal: de grote tempel (ontworpen op -1..1, x1,5 en in de hoogte x1,4) ----------
// een Parthenon: de nok langs x, de frontons aan de x-kanten, de ingang aan +x. 1 een tempel met zes zuilen vooraan,
// een blauwe fries met rode metopen; 2 acht zuilen, een voorhal, beelden in de frontons, een altaar, een muur rond het
// heiligdom en cipressen; 3 goud: metopen, kapitelen, acroteria en frontonbeelden, vuurschalen, gouden beelden en
// lantaarns.
function cathedral(s, st, L) {
  const big = L >= 2; const gold = L >= 3; const lv = gold ? 5 : 3;
  s.box(-0.99, -0.99, 0, 0.99, 0.99, 0.012, { k: 'stone', c: K.rgb('#ddd5c4'), row: 0.08, bw: 0.12 });
  const W = big ? 0.78 : 0.7; const D = big ? 0.5 : 0.44;
  // treden (krepidoma)
  const ns = big ? 4 : 3; const sh = 0.045;
  for (let k = 0; k < ns; k++) { const d = 0.04 * (ns - k); s.box(-W - d, -D - d, 0.012 + k * sh, W + d, D + d, 0.012 + (k + 1) * sh, K.mat.stone(k % 2 ? '#ebe5d6' : '#dcd4c2')); }
  const zs = 0.012 + ns * sh; const ch = big ? 0.8 : 0.72;
  // cella met een bronzen of gouden deur aan +x
  const cx0 = -W + 0.2; const cx1 = W - (big ? 0.3 : 0.22); const cy = D - 0.16;
  s.box(cx0, -cy, zs, cx1, cy, zs + ch, marbleM(zs, zs + ch));
  s.win('x', cx1, -0.1, 0.1, zs, zs + 0.44, K.mat.door(gold ? '#a8841c' : '#5a3a1e'));
  // zuilen rondom
  const nf = big ? 8 : 6; const nl = big ? 13 : 11; const r = big ? 0.042 : 0.04; const e = 0.045;
  colRow(s, -W + e, D - e, W - e, D - e, nl, zs, ch, lv, r);
  colRow(s, -W + e, -D + e, W - e, -D + e, nl, zs, ch, lv, r);
  const dyc = (2 * D - 2 * e) / (nf - 1);
  for (let i = 1; i < nf - 1; i++) { const y = -D + e + dyc * i; colRow(s, W - e, y, W - e, y, 1, zs, ch, lv, r); colRow(s, -W + e, y, -W + e, y, 1, zs, ch, lv, r); }
  if (big) colRow(s, cx1 + 0.12, -cy + 0.05, cx1 + 0.12, cy - 0.05, 4, zs, ch, lv, r * 0.9); // voorhal
  // hoofdgestel: architraaf, beschilderde fries met trigliefen en metopen, kroonlijst
  const za = zs + ch;
  s.box(-W - 0.02, -D - 0.02, za, W + 0.02, D + 0.02, za + 0.055, marbleM(za, za + 0.1));
  if (gold) s.box(-W - 0.024, -D - 0.024, za + 0.04, W + 0.024, D + 0.024, za + 0.05, K.mat.gold());
  s.box(-W - 0.025, -D - 0.025, za + 0.055, W + 0.025, D + 0.025, za + 0.12, K.mat.plain(C.blue));
  const mm = gold ? K.mat.gold() : K.mat.plain(C.red); const z0 = za + 0.066; const z1 = za + 0.108;
  const stepL = (2 * W) / (nl - 1);
  for (let k = 0; k < nl - 1; k++) { const x = -W + stepL * (k + 0.5); s.box(x - 0.035, D + 0.02, z0, x + 0.035, D + 0.032, z1, mm); s.box(x - 0.035, -D - 0.032, z0, x + 0.035, -D - 0.02, z1, mm); }
  const stepF = (2 * D) / (nf - 1);
  for (let k = 0; k < nf - 1; k++) { const y = -D + stepF * (k + 0.5); s.box(W + 0.02, y - 0.035, z0, W + 0.032, y + 0.035, z1, mm); s.box(-W - 0.032, y - 0.035, z0, -W - 0.02, y + 0.035, z1, mm); }
  s.box(-W - 0.045, -D - 0.045, za + 0.12, W + 0.045, D + 0.045, za + 0.155, K.mat.plaster('#f8f5ee', za, za + 0.2));
  const rz = za + 0.155; const rh = big ? 0.28 : 0.25;
  s.gable(-W - 0.045, -D - 0.045, W + 0.045, D + 0.045, rz, rh, 'x', tileM(C.roof, rz), 0.05);
  // blauwe frontons met beelden
  const kk = rh / (D + 0.095); const zf = rz + 0.02;
  for (const [xa, xb] of [[W + 0.078, W + 0.088], [-W - 0.088, -W - 0.078]]) {
    s.poly([[-1, 0, 0, -xa], [1, 0, 0, xb], [0, 0, -1, -zf], [0, kk, 1, zf + kk * D], [0, -kk, 1, zf + kk * D]], [xa, -D, zf, xb, D, zf + kk * D], K.mat.plain(C.blue));
  }
  if (big) {
    const fm = gold ? K.mat.gold() : K.mat.stone('#fbf8f0');
    for (const [x, sg] of [[W + 0.09, 1], [-W - 0.09, -1]]) for (const [y, hh] of [[-0.24, 0.07], [-0.11, 0.12], [0, 0.17], [0.11, 0.12], [0.24, 0.07]]) s.ell(x + sg * 0.004, y, zf + hh * 0.5, 0.016, 0.028, hh * 0.45, fm);
  }
  const acro = gold ? K.mat.gold() : K.mat.stone('#f6f3ec');
  for (const ax of [W + 0.085, -W - 0.085]) {
    s.ell(ax, 0, rz + rh + 0.05, 0.035, 0.035, 0.065, acro);
    for (const ay of [D + 0.05, -D - 0.05]) s.ell(ax, ay, rz + 0.045, 0.026, 0.026, 0.045, acro);
  }
  // het heiligdom: altaar voor de ingang, olijfbomen
  const ax0 = W + 0.3;
  s.box(ax0, -0.14, 0.012, ax0 + 0.16, 0.14, big ? 0.13 : 0.1, K.mat.stone('#e6dfcf'));
  if (big) s.box(ax0 - 0.01, -0.15, big ? 0.13 : 0.1, ax0 + 0.17, 0.15, 0.15, K.mat.plain(C.red));
  plant.olive(s, -0.86, 0.82, 0.13); plant.olive(s, 0.82, -0.84, 0.13);
  if (big) { // muurtje rond het heiligdom (open aan de voorkant) en cipressen
    lowWall(s, -0.98, -0.98, 0.98, -0.95, 0.12, 3); lowWall(s, -0.98, 0.95, 0.98, 0.98, 0.12, 3);
    lowWall(s, -0.98, -0.95, -0.95, 0.95, 0.12, 3);
    lowWall(s, 0.95, -0.95, 0.98, -0.3, 0.12, 3); lowWall(s, 0.95, 0.3, 0.98, 0.95, 0.12, 3);
    for (const [x, y] of [[-0.85, -0.82], [0.6, 0.84], [-0.3, 0.86]]) plant.cypress(s, x, y, 0.55);
    K.statue(s, W + 0.16, D + 0.22, gold, 0.34); K.statue(s, W + 0.16, -D - 0.22, gold, 0.34);
  }
  if (gold) {
    K.brazier(s, ax0 + 0.08, 0.3); K.brazier(s, ax0 + 0.08, -0.3);
    K.lampPost(s, 0.9, 0.36, 0.3); K.lampPost(s, 0.9, -0.36, 0.3);
    K.statue(s, -0.3, D + 0.26, true, 0.36); K.statue(s, -0.3, -D - 0.26, true, 0.36);
  }
  return { glow: [cx1 + 0.03, 0, zs + 0.25] };
}


// ---------- nog twee soorten huizen ----------
const FOUR = ['+x', '-x', '+y', '-y'];
function flowersOf(s, x, y, z, r, pal, seed = 3) { let q = seed * 977 % 9973; tuftOf(s, x, y, z, r, r * 0.8, pal, () => { q = (q * 1103 + 337) % 9973; return q / 9973; }, 9); }
const PINK = ['#7a2450', '#c8407e', '#ee86b2'];
// raam met blauwe luiken in een witte kubus
function shut(s, f, c, a, z, w = 0.07, h = 0.09) { pane(s, f, c, a - w / 2, a + w / 2, z, z + h, winM(), 0.01); for (const d of [-1, 1]) pane(s, f, c, a + d * (w / 2 + 0.018) - 0.015, a + d * (w / 2 + 0.018) + 0.015, z, z + h, K.mat.plain(C.blue), 0.013); }
// Soort 1: witte kubussen zoals op de eilanden: 1 een kamertje met een oven; 2 een trap en een dakkamer; 3 een derde kubus en een pergola met
// bougainville; 4 een blauwe koepel; 5 een klokkenboog met een gouden klok.
function islandHouse(s, L) {
  const g = L >= 5; s.box(-0.46, -0.46, 0, 0.46, 0.46, 0.014, L >= 2 ? { k: 'stone', c: K.rgb('#dcd6c8'), row: 0.07, bw: 0.09 } : { k: 'dirt', c: K.rgb(C.dirt) }); const w = (c = '#f8f6f0') => K.mat.plaster(c, 0, 1);
  const cube = (x0, y0, x1, y1, z0, z1) => { s.box(x0, y0, z0, x1, y1, z1, w()); const e = 0.024; for (const b of [[x0, y0, x1, y0 + e], [x0, y1 - e, x1, y1], [x0, y0, x0 + e, y1], [x1 - e, y0, x1, y1]]) s.box(b[0], b[1], z1, b[2], b[3], z1 + 0.035, w()); };
  const x0 = -0.4; const x1 = L === 1 ? 0.1 : 0.16; const y0 = -0.4; const y1 = 0.04; const h = 0.32; cube(x0, y0, x1, y1, 0, h); pane(s, '+y', y1, -0.2, -0.08, 0, 0.2, K.mat.door(C.blue), 0.014); shut(s, '+y', y1, 0.05, 0.12); for (const a of [-0.3, -0.1]) { if (L < 3 || a < -0.2) shut(s, '+x', x1, a, 0.12); shut(s, '-x', x0, a, 0.12); } shut(s, '-y', y0, -0.24, 0.12); shut(s, '-y', y0, 0.02, 0.12); const A = {};
  { const ox = -0.34; s.box(ox - 0.03, y0 + 0.05, h, ox + 0.03, y0 + 0.11, h + 0.13, w()); s.hip(ox - 0.03, y0 + 0.05, ox + 0.03, y0 + 0.11, h + 0.13, 0.03, w(), 0.01); A.smoke = [ox, y0 + 0.08, h + 0.17]; }
  if (L === 1) { s.ell(0.28, -0.06, 0, 0.13, 0.13, 0.16, w('#e9dcc4'), 0); pane(s, '+y', 0.055, 0.24, 0.32, 0.02, 0.09, K.mat.plain('#d9702a'), 0.02); amph(s, 0.24, 0.24); amph(s, 0.33, 0.2, 0.8); s.box(-0.42, 0.36, 0, 0.1, 0.4, 0.1, w('#e9dcc4')); return A; }
  // buitentrap langs de rechtergevel naar het dak
  if (L < 3) { for (let i = 0; i < 6; i++) s.box(x1, y1 - 0.02 - i * 0.055, 0, x1 + 0.12, y1 + 0.035 - i * 0.055, 0.054 * (i + 1), w()); }
  const h2 = h + 0.26; cube(x0 + 0.02, y0 + 0.02, -0.08, -0.08, h, h2); shut(s, '+y', -0.08, -0.29, h + 0.09); pane(s, '+x', -0.08, -0.26, -0.17, h, h + 0.18, K.mat.door(C.blue), 0.014); shut(s, '-x', x0 + 0.02, -0.24, h + 0.09); shut(s, '-y', y0 + 0.02, -0.24, h + 0.09);
  if (L >= 3) { // derde kubus rechts vooraan, de trap ertussen, een pergola voor de deur
    cube(0.16, -0.2, 0.45, 0.2, 0, 0.25); shut(s, '+x', 0.45, 0.0, 0.09); pane(s, '+y', 0.2, 0.26, 0.36, 0, 0.17, K.mat.door('#3f7fb8'), 0.014); shut(s, '-y', -0.2, 0.32, 0.09, 0.06); for (let i = 0; i < 6; i++) s.box(0.17, 0.2 - 0.0 - i * 0.045, 0.25 - 0.02, 0.27, 0.2 - (i + 1) * 0.045 + 0.09, 0.25 + i * 0.012, w()); for (const x of [-0.34, -0.02]) s.cyl(x, 0.26, 0.012, 0, 0.27, K.mat.wood('#8a6a48')); for (let i = 0; i < 6; i++) s.cap([-0.36 + i * 0.075, 0.02, 0.28], [-0.36 + i * 0.075, 0.3, 0.27], 0.007, K.mat.wood('#8a6a48')); s.cap([-0.37, 0.26, 0.275], [0.04, 0.26, 0.275], 0.009, K.mat.wood('#8a6a48')); for (const [x, y, r] of [[-0.32, 0.22, 0.06], [-0.24, 0.26, 0.05], [-0.34, 0.12, 0.05], [-0.05, 0.24, 0.045]]) flowersOf(s, x, y, 0.3, r, PINK, Math.round(x * 90 + 70)); flowersOf(s, -0.35, 0.27, 0.12, 0.045, PINK, 7); s.box(-0.24, 0.12, 0.09, -0.12, 0.2, 0.1, K.mat.wood('#8a6a48')); s.cyl(-0.18, 0.16, 0.012, 0, 0.09, K.mat.wood('#8a6a48')); } else { plant.olive(s, -0.26, 0.26, 0.1); amph(s, 0.0, 0.2); }
  if (L >= 4) { const cx = 0.305; const cy = 0.0; s.cyl(cx, cy, 0.115, 0.25, 0.33, w()); s.ell(cx, cy, 0.33, 0.125, 0.125, 0.125, { k: 'glaze', c: K.rgb('#2f6fb8'), ribs: 6, cx, cy }, 0.33); s.ell(cx, cy, 0.462, 0.012, 0.012, 0.016, g ? K.mat.gold() : w()); A.glow = g ? [cx, cy, 0.46] : undefined; if (!A.glow) delete A.glow; }
  if (g) { const cx = -0.02; const cy = -0.3; for (const d of [-0.09, 0.09]) s.box(cx + d - 0.02, cy - 0.025, h, cx + d + 0.02, cy + 0.025, h + 0.2, w()); s.box(cx - 0.11, cy - 0.025, h + 0.18, cx + 0.11, cy + 0.025, h + 0.23, w()); s.hcyl('y', cx, h + 0.23, 0.07, cy - 0.025, cy + 0.025, w()); s.frustum(cx, cy, 0.04, 0.022, h + 0.09, h + 0.16, K.mat.gold(), null, true); s.ell(cx, cy, h + 0.085, 0.01, 0.01, 0.012, K.mat.plain('#4a3a1a')); K.lampPost(s, 0.1, 0.42, 0.26); flowersOf(s, 0.4, 0.3, 0.05, 0.05, PINK, 11); amph(s, 0.32, 0.36, 0.9); }
  return A;
}
// Soort 2: van een huis met een ronde achterkant en een hoog rieten dak tot een megaron: een zaal met een zuilenportiek en een beschilderd
// fronton; 4 een zuilengang opzij; 5 marmer, goud en een beeld.
function megaron(s, L) {
  const g = L >= 5; const A = {}; if (L >= 3) court(s, -0.46, -0.46, 0.46, 0.46); else K.ground(s, -0.46, -0.46, 0.46, 0.46, C.dirt);
  if (L === 1) { // ovaal huis van veldstenen en leem, rieten dak bijna tot op de grond
    const m = { k: 'stone', c: K.rgb('#b3a68c'), row: 0.045, bw: 0.08 }; s.box(-0.22, -0.2, 0, 0.22, 0.2, 0.2, m); s.cyl(0, -0.2, 0.22, 0, 0.2, { ...m, rd: 1 }); const th = { k: 'thatch', c: K.rgb('#b89a58'), side: K.mat.wood('#8a6a44') }; s.gable(-0.24, -0.2, 0.24, 0.26, 0.19, 0.38, 'y', th, 0.06); s.cone(0, -0.2, 0.3, 0.19, 0.57, { ...th, rd: 1 }); s.cap([0, -0.2, 0.575], [0, 0.29, 0.575], 0.025, th); pane(s, '+y', 0.2, -0.06, 0.06, 0, 0.17, K.mat.door('#5a3a1e')); for (const x of [-0.16, 0.16]) s.cyl(x, 0.27, 0.016, 0, 0.26, K.mat.wood('#7a5634')); pane(s, '+x', 0.22, -0.02, 0.06, 0.08, 0.15, 'win'); pane(s, '-x', -0.22, -0.02, 0.06, 0.08, 0.15, 'win'); amph(s, 0.34, 0.2); amph(s, 0.38, 0.29, 0.8); s.box(-0.42, 0.1, 0, -0.32, 0.36, 0.08, m); A.smoke = [0, -0.1, 0.58]; return A; }
  const x0 = L >= 4 ? -0.42 : -0.28; const x1 = L >= 4 ? 0.06 : 0.28; const y0 = -0.42; const yw = 0.06; const y1 = 0.24; const zb = L >= 3 ? 0.08 : 0.04; const h = zb + (L >= 3 ? 0.36 : 0.3); const cx = (x0 + x1) / 2; const wmM = L >= 4 ? marbleM(zb, h) : K.mat.plaster(L === 2 ? '#e9dcc0' : C.white, zb, h);
  for (let i = 0; i < (L >= 3 ? 2 : 1); i++) s.box(x0 - 0.05 + i * 0.025, y0 - 0.05 + i * 0.025, 0, x1 + 0.05 - i * 0.025, y1 + 0.06 - i * 0.025, (zb / (L >= 3 ? 2 : 1)) * (i + 1), K.mat.stone(L >= 4 ? '#e4ddcd' : C.socle)); s.box(x0, y0, zb, x1, yw, h, wmM); s.box(x0 - 0.004, y0 - 0.004, zb, x1 + 0.004, yw + 0.004, zb + 0.07, K.mat.plain(L >= 3 ? C.red : '#a8784a'));
  for (const x of [x0, x1]) s.box(x - (x > cx ? 0.03 : 0), yw, zb, x + (x > cx ? 0 : 0.03), y1 - 0.03, h, wmM); // anten
  const pm = L === 2 ? K.mat.plain('#8a3a2a') : null; for (const x of L >= 3 ? [x0 + 0.035, cx - 0.07, cx + 0.07, x1 - 0.035] : [cx - 0.09, cx + 0.09]) { if (pm) { s.frustum(x, y1, 0.018, 0.026, zb, h - 0.03, pm); s.box(x - 0.032, y1 - 0.032, h - 0.03, x + 0.032, y1 + 0.032, h, K.mat.plain('#2a2420')); } else { s.frustum(x, y1, 0.026, 0.021, zb, h - 0.03, marbleM(zb, h)); s.box(x - 0.032, y1 - 0.032, h - 0.022, x + 0.032, y1 + 0.032, h, g ? K.mat.gold() : marbleM(zb, h)); s.cyl(x, y1, 0.03, h - 0.036, h - 0.022, marbleM(zb, h)); } }
  door(s, 'y', yw, cx, zb, 0.13, 0.24, '#7a3a22'); for (const a of [-0.3, -0.12]) { win(s, 'x', x1, a, zb + 0.14); win(s, '-x', x0, a, zb + 0.14); } win(s, '-y', y0, cx - 0.1, zb + 0.14); win(s, '-y', y0, cx + 0.1, zb + 0.14);
  // hoofdgestel met triglieven en een fronton met een zon en krullen
  const hb = h + (L >= 3 ? 0.055 : 0.03); if (L >= 3) s.box(x0 - 0.012, y0 - 0.012, h, x1 + 0.012, y1 + 0.032, hb, { k: 'frieze', pat: 'key', z0: h, z1: hb, n: 18, c: K.rgb('#f4f0e6'), c2: K.rgb(C.blue), c3: K.rgb(C.red), re: 0.4 }); else s.box(x0 - 0.012, y0 - 0.012, h, x1 + 0.012, y1 + 0.032, hb, K.mat.wood(C.wood)); const rh = (x1 - x0) * 0.27; s.box(x0 - 0.03, y0 - 0.03, hb, x1 + 0.03, y1 + 0.05, hb + 0.018, K.mat.plaster('#f8f5ee', hb, hb + 0.1)); s.gable(x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.03, hb + 0.018, rh, 'y', { ...M.tiles(C.roof), side: K.mat.plain(L >= 3 ? C.blue : '#d9c49a') }, 0.03); const zr = hb + 0.018 + rh;
  if (L >= 3) { const c = y1 + 0.03 + 0.018; const m = g ? K.mat.gold() : K.mat.plain('#f0d27a'); s.hcyl('y', cx, hb + 0.018 + rh * 0.36, rh * 0.24, c - 0.004, c + 0.006, m); for (const d of [-1, 1]) s.rcone([cx + d * rh * 0.45, c, hb + 0.045], [cx + d * rh * 1.15, c, hb + 0.034], rh * 0.09, rh * 0.03, m); for (const [x, y] of [[cx, y1 + 0.05], [cx, y0 - 0.04]]) s.ell(x, y, zr + 0.02, 0.018, 0.014, 0.03, g ? K.mat.gold() : K.mat.stone('#f6f3ec')); for (const x of [x0 - 0.04, x1 + 0.04]) s.ell(x, y1 + 0.05, hb + 0.045, 0.012, 0.012, 0.022, g ? K.mat.gold() : K.mat.stone('#f6f3ec')); }
  A.smoke = [cx, -0.24, zr];
  if (L >= 4) { // zuilengang opzij rond een plaatsje met een altaar
    block(s, x1 + 0.03, -0.42, 0.45, -0.26, 0, 0.27, L); colRow(s, x1 + 0.08, -0.13, 0.43, -0.13, 4, 0.014, 0.25, L, 0.013); s.box(x1 + 0.04, -0.16, 0.26, 0.45, -0.1, 0.285, K.mat.plaster('#f8f5ee', 0.2, 0.3)); hull(s, [[x1 + 0.03, -0.44, 0.38], [0.47, -0.44, 0.38], [x1 + 0.03, -0.44, 0.365], [0.47, -0.44, 0.365], [x1 + 0.03, -0.07, 0.285], [0.47, -0.07, 0.285], [x1 + 0.03, -0.07, 0.27], [0.47, -0.07, 0.27]], tileM(C.roof, 0.28)); for (const a of [0.18, 0.34]) win(s, 'y', -0.26, a, 0.1); win(s, 'x', 0.45, -0.34, 0.12); win(s, '-y', -0.42, 0.26, 0.12); s.box(0.2, 0.1, 0, 0.32, 0.2, 0.1, K.mat.stone('#e4ddcd')); s.box(0.19, 0.09, 0.1, 0.33, 0.21, 0.12, K.mat.stone('#f4f0e6')); s.ell(0.26, 0.15, 0.135, 0.03, 0.03, 0.03, K.mat.plain('#ff9d2e')); lowWall(s, 0.14, 0.42, 0.45, 0.45, 0.11, L); plant.cypress(s, 0.4, 0.33, 0.5); if (g) { K.statue(s, 0.17, 0.32, true, 0.3); A.glow = [0.26, 0.15, 0.17]; K.lampPost(s, -0.44, 0.42, 0.26); } } else { amph(s, 0.37, 0.12); amph(s, 0.41, 0.2, 0.8); if (L === 3) { plant.cypress(s, -0.4, 0.36, 0.5); plant.olive(s, 0.38, -0.26, 0.09); } else { plant.olive(s, -0.39, 0.2, 0.09); } }
  return A;
}

// beelden en losse spullen rekken niet uit als het gelijkvloers hoger wordt (storey.js)
amph = solid(amph); athena = solid(athena); quern = solid(quern); flowersOf = solid(flowersOf);

export const GREEK = {
  house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, monument, tc,
  harbor, mill, academy, guild, lodge, court: adelshof, cathedral,
};
