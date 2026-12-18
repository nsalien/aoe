// Gebouwen van de Grieken in 3D (zie civkit.js voor de afspraken): witte huizen rond een binnenplaats met nieuwe rode
// pannen, zuilengangen, een tempel met een beschilderde fries als burcht en een gouden Athena als wereldwonder.
// Niveaus: 1 leem en een klein huis; 2 gewit op een stenen voet, groter; 3 een blauwe band, zuilen en een extra vleugel;
// 4 een aanbouw, een rode fries en vaandels; 5 een torentje, goud en lantaarns.
import { K, M, columns, plant } from './civkit.js';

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
  // het wonder wordt in de hoogte uitgerekt (TALL): hoogtes hier x0,6, zodat het beeld niet spichtig wordt
  const r = H * 0.2; const V = H * 0.6;
  s.frustum(x, y, r * 1.15, r * 0.72, z, z + V * 0.55, m, null, true); // peplos (lang kleed)
  s.rcone([x, y, z + V * 0.55], [x, y, z + V * 0.8], r * 0.78, r * 0.6, m); // bovenlijf
  s.rcone([x, y, z + V * 0.8], [x, y, z + V * 0.86], r * 0.2, r * 0.17, m); // hals
  s.ell(x, y, z + V * 0.9, r * 0.28, r * 0.28, V * 0.06, m); // hoofd
  s.ell(x - r * 0.04, y - r * 0.04, z + V * 0.93, r * 0.32, r * 0.32, V * 0.06, m, z + V * 0.92); // helm
  s.oell([x - r * 0.12, y - r * 0.12, z + V * 1.0], [[1, 1, 0], [1, -1, 0], [0, 0, 1]], [r * 0.42, r * 0.07, V * 0.05], m); // helmkam
  if (L >= 3) { // speer rechtop in de rechterhand, een groot rond schild aan de linkerkant naar voren
    const px = x - r * 0.95; const py = y + r * 0.35;
    s.cap([x - r * 0.55, y + r * 0.2, z + V * 0.74], [px, py, z + V * 0.6], r * 0.16, m); // arm
    s.cap([px, py, z + V * 0.02], [px, py, z + V * 1.35], r * 0.05, m);
    s.cone(px, py, r * 0.1, z + V * 1.35, z + V * 1.45, m);
    const sx = x + r * 0.62; const sy = y + r * 0.62; const sz = z + V * 0.42; const R = r * 0.95;
    s.oell([sx, sy, sz], [[1, 1, 0], [-1, 1, 0], [0, 0, 1]], [r * 0.1, R, V * 0.3], m);
    s.oell([sx + r * 0.07, sy + r * 0.07, sz], [[1, 1, 0], [-1, 1, 0], [0, 0, 1]], [r * 0.07, R * 0.38, V * 0.12], K.mat.plain(C.blue));
  }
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
  const zs = z + ph + 0.05;
  const H = [0, 0.8, 1.0, 1.2, 1.3, 1.4][L];
  const m = L >= 3 ? K.mat.gold() : L === 2 ? K.mat.metal('#a8783a') : K.mat.stone('#f2eee4');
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

// ---------- haven ----------
// variant = de kant van het water. Getekend in eigen assen: u = naar het water, v = opzij.
// 1 een leemhuisje en een houten steiger; 2 gewit, een stenen kade en een langere steiger; 3 een stenen pier met
// meerpalen en een hijskraan; 4 een zuilenloods voor de boten en vaandels; 5 een vuurtoren met goud en lantaarns.
function harbor(s, st, L, variant = 0) {
  const side = ((variant % 4) + 4) % 4;
  const dx = [1, 0, -1, 0][side]; const dy = [0, 1, 0, -1][side];
  const U = (u, v) => [dx * u - dy * v, dy * u + dx * v];
  const R = (u0, v0, u1, v1) => { const [a, b] = U(u0, v0); const [c, d] = U(u1, v1); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; };
  const BX = (u0, v0, z0, u1, v1, z1, m) => { const [a, b, c, d] = R(u0, v0, u1, v1); s.box(a, b, z0, c, d, z1, m); };
  const CY = (u, v, r, z0, z1, m) => { const [x, y] = U(u, v); s.cyl(x, y, r, z0, z1, m); };
  const CP = (p, q, r, m) => { const [a, b] = U(p[0], p[1]); const [c, d] = U(q[0], q[1]); s.cap([a, b, p[2]], [c, d, q[2]], r, m); };
  const AX = (a) => ((a === 'u') === (dx !== 0) ? 'x' : 'y');
  const F = (face, c, a) => { // kant in eigen assen -> kant, muur en midden in de wereld
    const neg = face[0] === '-'; const n = neg ? face.slice(1) : face;
    const [nx, ny] = n === 'u' ? U(neg ? -1 : 1, 0) : U(0, neg ? -1 : 1);
    const [px, py] = n === 'u' ? U(c, a) : U(a, c);
    return nx ? [nx > 0 ? 'x' : '-x', px, py] : [ny > 0 ? 'y' : '-y', py, px];
  };
  const W = (face, c, a, z, w, h) => { const [f, wc, wa] = F(face, c, a); win(s, f, wc, wa, z, w, h); };
  const DR = (face, c, a, z, w, h) => { const [f, wc, wa] = F(face, c, a); door(s, f, wc, wa, z, w, h, '#5a3a1e'); };
  const AM = (u, v, k) => { const [x, y] = U(u, v); amph(s, x, y, k); };
  const post = K.mat.logs('#5e4027');
  // grond en kade
  if (L >= 2) {
    BX(-0.48, -0.48, 0, 0.36, 0.48, 0.014, { k: 'stone', c: K.rgb('#d9d1bf'), row: 0.06, bw: 0.06 });
    BX(0.36, -0.5, -0.12, 0.5, 0.5, 0.05, ashlar());
  } else { const [a, b, c, d] = R(-0.46, -0.4, 0.4, 0.44); K.ground(s, a, b, c, d, C.dirt); }
  // het huis (pakhuis) aan de landkant, de deur naar het water
  const u0 = L <= 1 ? -0.36 : -0.44; const u1 = L <= 1 ? -0.04 : 0.02; const v0 = L <= 1 ? -0.22 : L >= 3 ? -0.3 : -0.26; const v1 = 0.12;
  const h = [0, 0.3, 0.36, 0.42, 0.44, 0.46][L];
  const [x0, y0, x1, y1] = R(u0, v0, u1, v1);
  block(s, x0, y0, x1, y1, 0, h, L, L >= 3 ? { stone: true, noSocle: true } : {});
  groof(s, x0, y0, x1, y1, h, AX('v'), L);
  DR('u', u1, (v0 + v1) / 2 - 0.04, 0.02, 0.12, Math.min(0.24, h - 0.06));
  W('-u', u0, (v0 + v1) / 2, h * 0.5); W('v', v1, (u0 + u1) / 2, h * 0.5); W('-v', v0, (u0 + u1) / 2, h * 0.5);
  if (L >= 3) W('u', u1, v1 - 0.06, h * 0.5, 0.05, 0.08);
  // steiger of pier naar het water
  const jv = 0.3; const jw = L >= 3 ? 0.1 : 0.075; const jl = [0, 0.7, 0.95, 1.0, 1.05, 1.1][L];
  const ju1 = 0.36 + jl;
  if (L >= 3) {
    BX(0.2, jv - jw, -0.15, ju1, jv + jw, 0.07, ashlar('#ddd6c6'));
    for (const u of [0.62, ju1 - 0.06]) for (const v of [jv - jw + 0.02, jv + jw - 0.02]) CY(u, v, 0.018, 0.07, 0.13, K.mat.stone('#9a948a'));
  } else {
    BX(-0.02, jv - jw, 0.05, ju1, jv + jw, 0.07, K.mat.wood('#8a6038'));
    for (let u = 0.5; u <= ju1; u += 0.22) for (const v of [jv - jw + 0.015, jv + jw - 0.015]) CY(u, v, 0.018, -0.15, 0.05, post);
    CY(ju1 - 0.03, jv + jw + 0.025, 0.022, -0.12, 0.17, post);
  }
  // netten op een rek, amforen en een kist vis
  if (L <= 2) {
    for (const u of [-0.3, 0.06]) CP([u, -0.4, 0], [u, -0.4, 0.28], 0.011, post);
    BX(-0.28, -0.404, 0.08, 0.04, -0.396, 0.27, K.mat.cloth('#6f6a55', '#56523f'));
  }
  AM(0.12, -0.12, 1); AM(0.18, -0.2, 0.85);
  if (L >= 2) { AM(-0.44 + 0.04, 0.38, 1.1); const [cx, cy] = U(0.24, 0.12); K.crate(s, cx, cy, 0.05); }
  if (L >= 3) { // hijskraan op de pier
    const ku = ju1 - 0.3; const kv = jv - jw + 0.03;
    CP([ku, kv, 0.07], [ku, kv, 0.72], 0.02, K.mat.wood('#6b4523'));
    CP([ku, kv, 0.68], [ku + 0.28, kv - 0.08, 0.74], 0.014, K.mat.wood('#6b4523'));
    CP([ku + 0.26, kv - 0.08, 0.73], [ku + 0.26, kv - 0.08, 0.4], 0.004, K.mat.plain('#c9b48a'));
    const [mx, my] = U(ku + 0.26, kv - 0.08); s.box(mx - 0.04, my - 0.04, 0.3, mx + 0.04, my + 0.04, 0.4, K.mat.wood('#9c6b3c'));
  }
  if (L >= 4) { // zuilenloods voor de boten langs de zijkant
    const a0 = -0.44; const a1 = 0.3; const b0 = -0.49; const b1 = -0.34; const hh = 0.32;
    BX(a0, b0, 0, a1, b0 + 0.04, hh, K.mat.plaster(C.white, 0, hh));
    for (const u of [a0 + 0.04, (a0 + a1) / 2, a1 - 0.04]) { const [cx, cy] = U(u, b1); colRow(s, cx, cy, cx, cy, 1, 0.014, hh - 0.01, L, 0.018); }
    const [p0, q0, p1, q1] = R(a0, b0, a1, b1 + 0.02);
    groof(s, p0, q0, p1, q1, hh, AX('u'), L, { noAcro: true, noBand: true, pitch: 0.5 });
    const [bx, by] = U(0.3, 0.46); K.bannerCloth(s, bx, by, 0.3, 0.28, C.blue);
  }
  if (L >= 5) { // vuurtoren op de punt van de kade
    const [rx, ry] = U(0.43, -0.42);
    s.box(rx - 0.075, ry - 0.075, 0.05, rx + 0.075, ry + 0.075, 0.72, ashlar('#e6e0d2'));
    s.box(rx - 0.09, ry - 0.09, 0.72, rx + 0.09, ry + 0.09, 0.76, K.mat.stone(C.socle));
    s.cyl(rx, ry, 0.05, 0.76, 0.92, K.mat.plaster(C.white, 0.76, 0.92));
    s.cyl(rx, ry, 0.062, 0.92, 0.95, K.mat.gold());
    s.ell(rx, ry, 0.99, 0.045, 0.045, 0.06, K.mat.plain('#ff9d2e', true));
    s.cone(rx, ry, 0.06, 1.04, 1.12, K.mat.gold());
    const [lx, ly] = U(ju1 - 0.06, jv + jw - 0.03); K.lampPost(s, lx, ly, 0.28);
    return { glow: [rx, ry, 0.99] };
  }
  return {};
}

// ---------- molen ----------
// een stenen rosmolen (twee molenstenen als een zandloper, rondgedraaid met een trekboom) naast een maalhuis.
// 1 met de hand gedraaid naast een leemhuisje; 2 gewit maalhuis en een ezel aan de boom; 3 gehouwen steen, een
// broodoven en voorraadkruiken; 4 een graanschuur rechts en een vaandel; 5 een torentje, goud en lantaarns.
function quern(s, x, y, L) {
  const m = K.mat.stone(L >= 3 ? '#cfc7b6' : '#a89f8e');
  s.cyl(x, y, 0.17, 0, 0.03, K.mat.stone('#bdb5a4'));
  s.cyl(x, y, 0.065, 0.03, 0.08, m);
  s.frustum(x, y, 0.075, 0.04, 0.08, 0.15, m);
  s.frustum(x, y, 0.04, 0.075, 0.15, 0.22, m);
  s.box(x - 0.2, y - 0.012, 0.14, x + 0.2, y + 0.012, 0.165, K.mat.wood('#5a3a1e'));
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
  quern(s, qx, qy, L);
  if (L >= 2) K.horse(K.figXf(s, qx + 0.17, qy + 0.1), { horse: '#8a8078', noRider: true }, 'walk', 2);
  else K.fig(s, qx - 0.2, qy + 0.06, { body: '#8a6a3a', hat: '#d8c39a' }, 'work', 1);
  K.sacks(s, -0.3, 0.2);
  amph(s, -0.42, 0.42); amph(s, -0.32, 0.44, 0.85);
  const A = {};
  if (L >= 3) { // broodoven en voorraadkruiken
    s.cyl(-0.08, 0.36, 0.09, 0, 0.05, K.mat.stone('#bdb5a4'));
    s.ell(-0.08, 0.36, 0.05, 0.085, 0.085, 0.09, K.mat.plaster('#e6d8bc', 0, 0.15), 0.05);
    s.box(-0.1, 0.43, 0.05, -0.06, 0.448, 0.1, K.mat.plain('#2a1d12'));
    A.smoke = [-0.08, 0.36, 0.15];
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
  K.sacks(s, 0.3, 0.1); K.barrel(s, -0.85, 0.85); K.crate(s, 0.75, 0.2, 0.06);
  K.fig(s, -0.2, 0.3, { body: '#7a5a2b', hat: '#3a2a1c' }, 'idle', 0);
  if (L >= 2) { K.cart(s, 0.2, 0.65, 'crates'); K.stallAt(s, -0.55, 0.6, 1, 0.9); K.fig(s, 0.05, 0.4, { body: '#2e5fa8', skin: 1, carry: 'gold' }, 'idle', 2); }
  if (L >= 3) { // hijsbalk en een weegschaal
    K.hoist(s, x1 - 0.1, -0.94, h + 0.08, 'sack', -1);
    s.cyl(-0.25, 0.05, 0.012, 0, 0.32, K.mat.wood('#5a3a1e'));
    s.box(-0.37, 0.04, 0.31, -0.13, 0.06, 0.325, K.mat.metal('#b8923a'));
    for (const x of [-0.35, -0.15]) s.cyl(x, 0.05, 0.04, 0.16, 0.175, K.mat.metal('#b8923a'));
    K.crate(s, 0.75, 0.2, 0.05, 0.12);
  }
  if (L >= 4) { // pakhuis rechts
    block(s, 0.6, -0.94, 0.94, -0.12, 0, h * 0.8, L, { stone: true, noSocle: true });
    groof(s, 0.6, -0.94, 0.94, -0.12, h * 0.8, 'y', L, { noAcro: true });
    door(s, 'y', -0.12, 0.77, 0, 0.14, 0.26, '#5a3a1e'); win(s, 'x', 0.94, -0.55, h * 0.45); win(s, '-y', -0.94, 0.77, h * 0.45);
    K.bannerCloth(s, -0.96, 0.4, 0.3, 0.28, C.blue); K.bannerCloth(s, 0.96, 0.55, 0.3, 0.28, C.red, 'x');
  }
  if (L >= 5) {
    const t = pyrgos(s, -0.8, -0.82, 0.1, h - 0.05, h + 0.42, L);
    K.statue(s, 0.75, 0.75, true, 0.38); K.lampPost(s, 0.55, 0.92, 0.3); K.lampPost(s, -0.92, 0.3, 0.3);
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

export const GREEK = {
  house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, monument, tc,
  harbor, mill, academy, guild, lodge, court: adelshof, cathedral,
};
