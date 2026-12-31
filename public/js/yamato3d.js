// Yamato in 3D (zie civkit.js voor de afspraken): grijze kawara-daken met een licht gebogen rand en irimoya-gevels,
// wit pleister boven zwarte planken, opslagen met namako-tegels, latjesramen, het kasteel op een gebogen stenen voet.
import { K, M, batter, jpRoof, plant, hull, pane, shore } from './civkit.js';
import { ram } from './figmodels.js';
import { solid, low } from './storey.js';
import { tuftOf } from './propmodels.js';

const figRam = solid(ram);

const C = {
  dark: '#241d19', wood: '#3a2c22', brown: '#5a4030', white: '#f1ece0', stone: '#a29d93', stoneD: '#8a857b',
  roof: '#4a5058', ridge: '#2e3238', red: '#a8322a', indigo: '#26365e', straw: '#a8935f', sand: '#b9a27a',
};
const wood = (c = C.wood) => K.mat.wood(c);
const stone = (c = C.stone) => K.mat.stone(c);
const plain = (c) => K.mat.plain(c);
const thatch = () => ({ k: 'thatch', c: K.rgb(C.straw) });
const gold = () => K.mat.gold();

// ---------- hulpstukken ----------
// muur: zwarte liggende planken onderaan (deel f van de hoogte), wit pleister erboven, een balk bovenaan en hoekpalen
function kabe(s, x0, y0, x1, y1, z0, z1, f = 0.45, posts = true) {
  const zs = z0 + (z1 - z0) * f;
  if (f > 0) s.box(x0, y0, z0, x1, y1, zs, M.clap(C.dark, z0));
  if (f < 1) s.box(x0 + 0.005, y0 + 0.005, zs, x1 - 0.005, y1 - 0.005, z1, M.white(C.white, zs, z1));
  s.box(x0 - 0.006, y0 - 0.006, z1 - 0.028, x1 + 0.006, y1 + 0.006, z1, wood(C.dark));
  if (posts) for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) s.box(x - 0.016, y - 0.016, z0, x + 0.016, y + 0.016, z1, wood(C.dark));
  return zs;
}
// opslag (kura): namako-tegels onderaan, wit pleister erboven
function kuraWall(s, x0, y0, x1, y1, z0, z1, f = 0.4) {
  const zs = z0 + (z1 - z0) * f;
  s.box(x0, y0, z0, x1, y1, zs, M.namako('#5a5d64', z0));
  s.box(x0 + 0.004, y0 + 0.004, zs, x1 - 0.004, y1 - 0.004, z1, M.white('#f4f1ea', zs, z1));
  s.box(x0 - 0.006, y0 - 0.006, zs - 0.012, x1 + 0.006, y1 + 0.006, zs + 0.012, plain('#e8e4da'));
}
// latjesraam (renji-mado); lit = het raam brandt 's nachts (het lichtpunt van een gewoon raam, zonder zijn glas)
function mado(s, face, c, a0, a1, z0, z1, lit = true) {
  if (lit) { s.win(face, c, a0, a1, z0, z1, 'win'); s.prims.pop(); }
  return s.win(face, c, a0, a1, z0, z1, M.bars('#3a2a1e'));
}
function door(s, face, c, a0, a1, z0, z1, noren = C.indigo) {
  s.win(face, c, a0, a1, z0, z1, K.mat.door('#2c2018'));
  if (noren) s.win(face, c + 0.004, a0 - 0.015, a1 + 0.015, z1 - (z1 - z0) * 0.32, z1 + 0.01, plain(noren), 0.016);
}
// stenen voet
function kiso(s, x0, y0, x1, y1, h, c = C.stone) { return s.box(x0, y0, 0, x1, y1, h, stone(c)); }
// stenen lantaarn (toro); lit = brandend
function toro(s, x, y, h = 0.3, lit = false) {
  s.box(x - 0.035, y - 0.035, 0, x + 0.035, y + 0.035, 0.04, stone('#a8a398'));
  s.cyl(x, y, 0.016, 0.04, h * 0.62, stone('#a8a398'));
  s.box(x - 0.035, y - 0.035, h * 0.62, x + 0.035, y + 0.035, h * 0.86, lit ? plain('#ffd27a') : stone('#b5b0a5'));
  s.hip(x - 0.055, y - 0.055, x + 0.055, y + 0.055, h * 0.86, h * 0.2, stone('#8f8a80'), 0);
}
// rijstbalen (tawara)
function tawara(s, x, y, n = 3) {
  for (const [d, z] of [[0, 0], [0.09, 0], [0.045, 0.07]].slice(0, n)) s.hcyl('y', x + d, 0.04 + z, 0.04, y - 0.06, y + 0.06, K.mat.hay());
}
// wimpel (nobori): een lange smalle banier aan een paal
function nobori(s, x, y, h, c = C.red, face = 'y') {
  s.cyl(x, y, 0.01, 0, h, wood(C.dark));
  if (face === 'y') s.box(x + 0.012, y - 0.006, h * 0.35, x + 0.09, y + 0.006, h - 0.02, plain(c));
  else s.box(x - 0.006, y + 0.012, h * 0.35, x + 0.006, y + 0.09, h - 0.02, plain(c));
}
const pine = (s, x, y, r = 0.09) => plant.pine(s, x, y, r); // gesnoeide den
function roofOpts(o = {}) { return { m: M.kawara(o.c || C.roof), ridge: plain(C.ridge), ...o }; }

// ---------- huis ----------
// 1 minka met een rieten dak; 2 een machiya (stadshuis) met pannen; 3 twee verdiepingen met een afdak ertussen;
// 4 een opslag (kura) als aanbouw rechts; 5 een gouden nok, een tuin met een den en een brandende lantaarn.
function house(s, st, L, variant = 0) {
  if (variant === 1) return gassho(s, L);
  if (variant === 2) return teaHouse(s, L);
  const A = {};
  const rc = [C.roof, '#525862', '#434852'][variant % 3];
  const nc = [C.indigo, '#5a2a22', '#2e4a3a'][variant % 3];
  if (L <= 1) {
    const x0 = -0.3; const x1 = 0.3; const y0 = -0.24; const y1 = 0.24; const h = 0.34;
    kiso(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, 0.05, '#8f8a80');
    s.box(x0, y0, 0.05, x1, y1, h, wood('#4a3626'));
    for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) s.box(x - 0.016, y - 0.016, 0.05, x + 0.016, y + 0.016, h, wood(C.dark));
    const top = jpRoof(s, x0, y0, x1, y1, h, 0.42, { along: 'x', kind: 'irimoya', oh: 0.1, m: thatch(), ridge: wood(C.dark), flare: 0.2 });
    door(s, 'y', y1, -0.08, 0.06, 0.05, 0.29, null);
    mado(s, 'x', x1, -0.1, 0.06, 0.15, 0.25);
    mado(s, 'y', y0 - 0.012, -0.2, -0.08, 0.15, 0.25, false);
    mado(s, 'x', x0 - 0.012, -0.06, 0.06, 0.15, 0.25, false);
    s.box(x1 + 0.04, y1 - 0.1, 0, x1 + 0.14, y1 + 0.06, 0.04, wood('#6b4523'));
    K.barrel(s, x1 + 0.1, y1 + 0.12);
    A.smoke = [0, 0, top];
    return A;
  }
  // stadshuis (machiya)
  const two = L >= 3;
  const x0 = -0.34; const x1 = 0.3; const y0 = -0.28; const y1 = 0.28;
  const zb = two ? 0.08 : 0.05;
  kiso(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, zb);
  const h1 = two ? 0.36 : 0.5;
  kabe(s, x0, y0, x1, y1, zb, h1, two ? 0.75 : 0.5);
  door(s, 'y', y1, -0.1, 0.06, zb, zb + 0.24, nc);
  mado(s, 'y', y1, 0.1, 0.24, zb + 0.1, zb + 0.22);
  mado(s, 'x', x1, -0.18, -0.04, zb + 0.1, zb + 0.22); mado(s, 'x', x1, 0.06, 0.2, zb + 0.1, zb + 0.22, false);
  mado(s, 'y', y0 - 0.012, -0.2, -0.06, zb + 0.1, zb + 0.22, false); mado(s, 'x', x0 - 0.012, -0.08, 0.08, zb + 0.1, zb + 0.22, false);
  let top;
  if (!two) {
    mado(s, 'y', y1, -0.26, -0.12, 0.34, 0.44);
    top = jpRoof(s, x0, y0, x1, y1, h1, 0.34, roofOpts({ along: 'x', kind: 'gable', oh: 0.09, c: rc }));
  } else {
    // afdak (hisashi) rond de benedenverdieping, daarboven de verdieping in wit pleister
    s.hip(x0 - 0.08, y0 - 0.08, x1 + 0.08, y1 + 0.08, h1 - 0.01, 0.12, M.kawara(rc), 0);
    const u0 = x0 + 0.04; const u1 = x1 - 0.04; const v0 = y0 + 0.04; const v1 = y1 - 0.04; const h2 = h1 + 0.3;
    kabe(s, u0, v0, u1, v1, h1 + 0.04, h2, 0);
    for (const a of [-0.24, 0.06]) mado(s, 'y', v1, a, a + 0.14, h1 + 0.13, h1 + 0.24);
    mado(s, 'x', u1, -0.07, 0.07, h1 + 0.13, h1 + 0.24);
    mado(s, 'y', v0 - 0.012, -0.07, 0.07, h1 + 0.13, h1 + 0.24, false); mado(s, 'x', u0 - 0.012, -0.07, 0.07, h1 + 0.13, h1 + 0.24, false);
    top = jpRoof(s, u0, v0, u1, v1, h2, 0.34, roofOpts({ along: 'x', kind: 'irimoya', oh: 0.1, c: rc }));
  }
  K.barrel(s, x1 + 0.09, y1 + 0.02);
  A.smoke = [-0.15, -0.05, top - 0.04];
  if (L >= 4) { // opslag (kura) als aanbouw aan de rechterkant
    const k0 = x1 + 0.02; const k1 = 0.5; const ky0 = -0.36; const ky1 = 0.0;
    kiso(s, k0, ky0, k1, ky1, 0.05);
    kuraWall(s, k0 + 0.01, ky0 + 0.01, k1 - 0.01, ky1 - 0.01, 0.05, 0.42);
    s.win('x', k1 - 0.01, -0.24, -0.1, 0.05, 0.27, K.mat.door('#3a3a3a'));
    jpRoof(s, k0, ky0, k1, ky1, 0.42, 0.18, roofOpts({ along: 'y', kind: 'gable', oh: 0.04, c: rc }));
  }
  if (L >= 5) { // tuin: een gesnoeide den en een stenen lantaarn die brandt; gouden nokuiteinden
    pine(s, -0.4, 0.4, 0.08);
    toro(s, 0.38, 0.4, 0.26, true);
    for (const x of [x0 + 0.08, x1 - 0.08]) s.ell(x, 0, top + 0.01, 0.022, 0.022, 0.035, K.mat.gold());
  }
  return A;
}

// ---------- meer hulpstukken ----------
// halle: voet, muren en dak in de stijl van het niveau (1 hout en riet, vanaf 2 pleister op planken en pannen)
// o: { along, kind, f (deel planken), wall: 'wood' | 'black', rh (dakhoogte), oh, fish, zb, c (dakkleur) }
function hall(s, L, x0, y0, x1, y1, h, o = {}) {
  const zb = o.zb ?? (L >= 3 ? 0.08 : 0.04);
  kiso(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, zb, L >= 3 ? C.stone : '#8f8a80');
  if (L <= 1 || o.wall === 'wood') {
    s.box(x0, y0, zb, x1, y1, h, wood('#4a3626'));
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) s.box(x - 0.016, y - 0.016, zb, x + 0.016, y + 0.016, h, wood(C.dark));
  } else kabe(s, x0, y0, x1, y1, zb, h, o.wall === 'black' ? 1 : o.f ?? 0.5);
  const rh = o.rh || Math.min(0.5, Math.min(x1 - x0, y1 - y0) * 0.62);
  const along = o.along || (x1 - x0 >= y1 - y0 ? 'x' : 'y');
  const top = L <= 1
    ? jpRoof(s, x0, y0, x1, y1, h, rh, { along, kind: o.kind || 'irimoya', oh: o.oh ?? 0.1, m: thatch(), ridge: wood(C.dark), flare: 0.2 })
    : jpRoof(s, x0, y0, x1, y1, h, rh, roofOpts({ along, kind: o.kind || 'irimoya', oh: o.oh ?? 0.09, fish: o.fish, c: o.c }));
  return { top, zb };
}
// schuifwanden (shoji) als een dun paneel tegen een gevel
function shoji(s, face, c, a0, a1, z0, z1) { s.win(face, c, a0, a1, z0, z1, K.mat.plaster('#efe9dc', z0, z1, { grid: true })); }
// driehoekige gevel (chidori-hafu) op een dakvlak: een zadeldakje met een wit gevelveld dat naar face kijkt.
// face 'y': de gevel staat op y = c, midden op x = a; face 'x': op x = c, midden op y = a. d = diepte in het dak
function chidori(s, face, c, a, w, z, h, d = 0.2) {
  if (face === 'y') {
    s.gable(a - w / 2 + 0.012, c - d, a + w / 2 - 0.012, c + 0.012, z, h * 0.9, 'y', M.white(C.white, z, z + h), 0);
    s.gable(a - w / 2, c - d, a + w / 2, c - 0.018, z + 0.01, h, 'y', M.kawara(C.roof), 0.03);
  } else {
    s.gable(c - d, a - w / 2 + 0.012, c + 0.012, a + w / 2 - 0.012, z, h * 0.9, 'x', M.white(C.white, z, z + h), 0);
    s.gable(c - d, a - w / 2, c - 0.018, a + w / 2, z + 0.01, h, 'x', M.kawara(C.roof), 0.03);
  }
}
// gouden nokuiteinden
function goldEnds(s, pts, z) { for (const [x, y] of pts) s.ell(x, y, z, 0.022, 0.022, 0.035, gold()); }
// erfmuur: hek van latten (1-2), witte lemen muur met een pannendakje (3-4), op 5 op een stenen voet; voorkant (y = y1)
// met een poort tussen gA en gB, en de rechterkant (x = x1)
function yardWall(s, L, x0, y0, x1, y1, gA = -0.18, gB = 0.18) {
  const seg = (ax, ay, bx, by) => {
    if (Math.hypot(bx - ax, by - ay) < 0.05) return;
    if (L <= 2) { K.fenceLine(s, ax, ay, bx, by, 0.16, '#6b5030'); return; }
    const t = 0.024; const h = 0.2; const zb = L >= 5 ? 0.06 : 0;
    const a0 = Math.min(ax, bx) - t; const b0 = Math.min(ay, by) - t; const a1 = Math.max(ax, bx) + t; const b1 = Math.max(ay, by) + t;
    if (zb) s.box(a0 - 0.008, b0 - 0.008, 0, a1 + 0.008, b1 + 0.008, zb, stone());
    s.box(a0, b0, zb, a1, b1, h, M.white(C.white, zb, h));
    s.gable(a0, b0, a1, b1, h, 0.05, ay === by ? 'x' : 'y', M.kawara(C.roof), 0.025);
  };
  seg(x0, y1, gA, y1); seg(gB, y1, x1, y1); seg(x1, y0, x1, y1);
  if (L >= 3) { // poortje met een pannendak
    for (const gx of [gA, gB]) s.box(gx - 0.025, y1 - 0.025, 0, gx + 0.025, y1 + 0.025, 0.32, wood(C.dark));
    s.box(gA - 0.04, y1 - 0.02, 0.27, gB + 0.04, y1 + 0.02, 0.31, wood(C.dark));
    s.gable(gA - 0.05, y1 - 0.07, gB + 0.05, y1 + 0.07, 0.31, 0.08, 'x', M.kawara(C.roof), 0.03);
  }
}
// trom (taiko) op een bok
function taiko(s, x, y) {
  for (const d of [-0.05, 0.05]) s.box(x + d - 0.01, y - 0.01, 0, x + d + 0.01, y + 0.01, 0.16, wood(C.dark));
  s.hcyl('x', y, 0.2, 0.08, x - 0.05, x + 0.05, wood('#7a3a22'));
  s.hcyl('x', y, 0.2, 0.07, x - 0.056, x + 0.056, plain('#e8dcc0'));
}
// kraampje met een houten dakje en waren
function stall(s, x, y, k, w = 0.15, d = 0.12) {
  for (const [dx, dy] of [[-w, -d], [w, -d], [-w, d], [w, d]]) s.box(x + dx - 0.01, y + dy - 0.01, 0, x + dx + 0.01, y + dy + 0.01, 0.3, wood('#5a3a22'));
  s.box(x - w, y - d, 0.1, x + w, y + d, 0.13, wood('#8a6440'));
  s.gable(x - w - 0.02, y - d - 0.02, x + w + 0.02, y + d + 0.02, 0.3, 0.08, 'x', wood('#7a5a3c'), 0.03);
  const goods = [['#e2c25a', '#c94a32', '#6a9a3a'], ['#d8c8a0', '#a8743f', '#3a5a8a'], ['#e8e0cc', '#2e4a7a', '#c97a2a'], ['#e2c25a', '#e2c25a', '#8a5a30']][k % 4];
  goods.forEach((c, i) => s.ell(x + (i - 1) * 0.08, y + (i === 1 ? 0.03 : -0.02), 0.155, 0.035, 0.035, 0.028, plain(c)));
}
// grond van een erf (aangestampte aarde / gravel)
function yard(s, x0, y0, x1, y1, c = '#b8a47e') { K.ground(s, x0, y0, x1, y1, c); }

// ---------- kazerne (dojo) ----------
// 1 houten hal met riet en een pop; 2 pannen, schuifwanden en een trom; 3 stenen voet, veranda met leuning,
// rode wimpels en een lemen erfmuur; 4 een wapenhuis rechts en meer wimpels; 5 een uitkijktoren (yagura) met goud.
function barracks(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98);
  const x0 = -0.9; const x1 = 0.3; const y0 = -0.9; const y1 = 0.08; const h = L <= 1 ? 0.42 : 0.56;
  const { top, zb } = hall(s, L, x0, y0, x1, y1, h, { along: 'x', rh: 0.5, f: 0.42 });
  door(s, 'y', y1, -0.38, -0.2, zb, zb + 0.3, null);
  if (L >= 2) { shoji(s, 'y', y1, -0.82, -0.44, zb + 0.06, h - 0.06); shoji(s, 'y', y1, -0.14, 0.22, zb + 0.06, h - 0.06); shoji(s, 'x', x1, -0.7, -0.2, zb + 0.06, h - 0.06); }
  else { mado(s, 'y', y1, -0.1, 0.06, 0.18, 0.3); mado(s, 'x', x1, -0.5, -0.32, 0.18, 0.3); }
  mado(s, 'y', y0 - 0.012, -0.5, -0.3, zb + 0.16, zb + 0.28, false); mado(s, 'x', x0 - 0.012, -0.5, -0.3, zb + 0.16, zb + 0.28, false);
  if (L >= 3) { // veranda (engawa) met een leuning
    s.box(x0 - 0.02, y1, zb - 0.02, x1 + 0.1, y1 + 0.12, zb, wood('#6b4a30'));
    s.box(x1, y0 + 0.1, zb - 0.02, x1 + 0.1, y1, zb, wood('#6b4a30'));
    s.box(x0 - 0.02, y1 + 0.1, zb + 0.1, x1 + 0.1, y1 + 0.12, zb + 0.12, wood(C.dark));
    for (const x of [x0, -0.3, x1 + 0.08]) s.box(x - 0.012, y1 + 0.1, 0, x + 0.012, y1 + 0.122, zb + 0.12, wood(C.dark));
  }
  // oefenterrein
  const n = L >= 4 ? 3 : L >= 2 ? 2 : 1;
  [[-0.5, 0.55, -0.3, 0.55], [0.1, 0.5, 0.3, 0.5], [-0.15, 0.78, 0.05, 0.78]].slice(0, n).forEach(([fx, fy, dx, dy], i) => {
    K.trainingDummy(s, dx, dy);
    K.fig(s, fx, fy, { body: ['#3a3f5a', '#5a2a22', '#2e3a2e'][i], leg: '#2a2a32', look: 'samurai', armor: L >= 3, team: C.red }, 'atk', [1, 5, 2][i]);
  });
  if (L >= 2) taiko(s, 0.5, 0.2);
  K.weaponRack(s, 0.75, -0.3);
  if (L >= 3) { nobori(s, 0.42, -0.05, 0.62); nobori(s, 0.6, 0.62, 0.62, C.red, 'x'); }
  yardWall(s, L, -0.95, -0.95, 0.95, 0.95, -0.72, -0.5);
  if (L >= 4) { // wapenhuis rechts achteraan
    const ax0 = 0.48; const ax1 = 0.92; const ay0 = -0.92; const ay1 = -0.5;
    const ah = L >= 5 ? 0.38 : 0.36;
    kiso(s, ax0 - 0.02, ay0 - 0.02, ax1 + 0.02, ay1 + 0.02, 0.06);
    kabe(s, ax0, ay0, ax1, ay1, 0.06, ah, 0.5);
    s.win('x', ax1, -0.8, -0.62, 0.06, 0.28, K.mat.door('#2c2018'));
    mado(s, 'y', ay1, 0.6, 0.78, 0.18, 0.28);
    if (L >= 5) { // uitkijktoren (yagura) bovenop
      s.hip(ax0 - 0.06, ay0 - 0.06, ax1 + 0.06, ay1 + 0.06, ah - 0.01, 0.1, M.kawara(C.roof), 0);
      kabe(s, ax0 + 0.07, ay0 + 0.07, ax1 - 0.07, ay1 - 0.07, ah + 0.06, ah + 0.32, 0);
      mado(s, 'y', ay1 - 0.07, 0.62, 0.78, ah + 0.14, ah + 0.24); mado(s, 'x', ax1 - 0.07, -0.79, -0.63, ah + 0.14, ah + 0.24);
      const tt = jpRoof(s, ax0 + 0.07, ay0 + 0.07, ax1 - 0.07, ay1 - 0.07, ah + 0.32, 0.26, roofOpts({ along: 'x', kind: 'irimoya', oh: 0.08, fish: true }));
      for (const x of [-0.2, 0.18]) K.lampPost(s, x, 0.86, 0.3);
      nobori(s, 0.88, 0.3, 0.62, C.red, 'x');
      return { flag: K.flagPole(s, 0.7, -0.71, tt - 0.04, 0.32) };
    }
    jpRoof(s, ax0, ay0, ax1, ay1, ah, 0.26, roofOpts({ along: 'x', kind: 'gable', oh: 0.06 }));
    nobori(s, 0.88, 0.3, 0.62, C.red, 'x');
  }
  return { flag: K.flagPole(s, x0 + 0.08, y0 + 0.08, top - 0.12, 0.45) };
}

// ---------- schietbaan (kyudo) ----------
// links de schietzaal (open naar de baan), rechts de aarden wal met zwart-witte schijven onder een afdakje.
// 1 houten zaal met riet, een schijf; 2 pannen en twee schijven; 3 stenen voet, een overdekte wal en een lemen muur;
// 4 een lange lemen muur achteraan; 5 een trom, vaandels en een gouden schijf.
function range(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#c2b089');
  const x0 = -0.92; const x1 = -0.4; const y0 = -0.92; const y1 = 0.5; const h = L <= 1 ? 0.36 : 0.44;
  const zb = L >= 3 ? 0.08 : 0.04;
  // de zaal: drie dichte wanden, open aan de baan (+x)
  kiso(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, zb, L >= 3 ? C.stone : '#8f8a80');
  s.box(x0, y0, zb, x0 + 0.04, y1, h, L <= 1 ? wood('#4a3626') : M.white(C.white, zb, h));
  s.box(x0, y0, zb, x1, y0 + 0.04, h, L <= 1 ? wood('#4a3626') : M.white(C.white, zb, h));
  s.box(x0, y1 - 0.04, zb, x1, y1, h, L <= 1 ? wood('#4a3626') : M.clap(C.dark, zb));
  for (const y of [y0, -0.45, 0.02, y1]) s.box(x1 - 0.02, y - 0.016, zb, x1 + 0.012, y + 0.016, h, wood(C.dark));
  s.box(x0, y0, h - 0.04, x1 + 0.012, y1, h, wood(C.dark));
  s.box(x0 + 0.04, y0 + 0.04, zb, x1 - 0.02, y1 - 0.04, zb + 0.005, wood('#a2835a')); // planken vloer
  mado(s, 'y', y1, -0.78, -0.56, zb + 0.14, zb + 0.26);
  const top = L <= 1
    ? jpRoof(s, x0, y0, x1, y1, h, 0.36, { along: 'y', kind: 'irimoya', oh: 0.08, m: thatch(), ridge: wood(C.dark), flare: 0.2 })
    : jpRoof(s, x0, y0, x1, y1, h, 0.38, roofOpts({ along: 'y', kind: 'irimoya', oh: 0.08 }));
  // de wal (azuchi) met schijven
  const ty = [-0.4, -0.15, 0.1, 0.35, 0.6].slice(0, Math.min(5, L + 1));
  const wx = 0.8;
  batter(s, wx, -0.62, 0.95, 0.78, 0, 0.2, 0.06, 0, { k: 'dirt', c: K.rgb('#7d6446') });
  ty.forEach((y, k) => {
    const z = 0.11; const r = 0.05;
    s.hcyl('x', y, z, r, wx - 0.016, wx, L >= 5 && k === 0 ? gold() : M.bwTarget(wx, y, z, r));
  });
  // afdakje over de wal (op 1 riet)
  for (const y of [-0.62, 0.78]) s.box(0.91, y - 0.015, 0, 0.94, y + 0.015, 0.32, wood(C.dark));
  s.gable(0.76, -0.66, 0.99, 0.82, 0.32, 0.07, 'y', L <= 1 ? thatch() : M.kawara(C.roof), 0.02);
  // oefenschijven op een standaard tegen de achterkant (naar de kijker toe)
  for (const x of [-0.2, 0.15, 0.5].slice(0, L >= 3 ? 3 : 2)) {
    for (const d of [-0.05, 0.05]) s.box(x + d - 0.008, -0.82, 0, x + d + 0.008, -0.8, 0.2, wood('#6b4523'));
    s.hcyl('y', x, 0.15, 0.055, -0.81, -0.79, M.bwTarget(x, -0.8, 0.15, 0.055, 'y'));
  }
  // schutters
  [[-0.28, 0.25], [-0.28, -0.1], [-0.28, -0.42]].slice(0, Math.min(3, L)).forEach(([x, y], i) => {
    K.fig(s, x, y, { body: ['#e8e2d4', '#2e3550', '#e8e2d4'][i], leg: '#2a2a32', weapon: 'bow', kit: L >= 4 ? 'L' : '' }, 'atk', [6, 3, 7][i]);
  });
  s.box(-0.2, -0.62, 0.008, 0.7, 0.78, 0.012, { k: 'dirt', c: K.rgb('#d6c7a0') }); // zandbaan
  if (L >= 3) yardWall(s, Math.min(L, 4), -0.95, -0.95, 0.95, 0.95, -0.3, 0.1);
  else K.fenceLine(s, -0.35, 0.95, 0.95, 0.95, 0.16, '#6b5030');
  if (L >= 4) { // lange lemen muur achteraan
    s.box(-0.36, -0.96, 0, 0.95, -0.88, 0.3, M.white(C.white, 0, 0.3));
    s.box(-0.36, -0.96, 0, 0.95, -0.88, 0.08, M.clap(C.dark, 0));
    s.gable(-0.38, -0.98, 0.97, -0.86, 0.3, 0.06, 'x', M.kawara(C.roof), 0.03);
  }
  if (L >= 5) { taiko(s, -0.15, 0.72); nobori(s, 0.62, 0.86, 0.6); nobori(s, -0.05, -0.62, 0.6); toro(s, -0.32, 0.86, 0.26, true); }
  return { flag: K.flagPole(s, x0 + 0.06, y0 + 0.06, top - 0.1, 0.36) };
}

// ---------- stal (umaya) ----------
// 1 houten stal met riet en een paard; 2 pannen, open boxen vooraan en een wei met hek; 3 stenen voet, drinkbak,
// staljongen; 4 een hooischuur (kura) rechts en wimpels; 5 een ruiter in harnas, gouden nok en lantaarns.
function stable(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#a8976a');
  const x0 = -0.92; const x1 = 0.3; const y0 = -0.92; const y1 = -0.12; const h = L <= 1 ? 0.4 : 0.5;
  const { top, zb } = hall(s, L, x0, y0, x1, y1, h, { along: 'x', rh: 0.44, f: 0.62 });
  // open boxen vooraan: donkere openingen tussen palen
  const nb = L <= 1 ? 2 : 4;
  for (let k = 0; k < nb; k++) {
    const a = x0 + 0.08 + k * 0.29;
    s.win('y', y1, a, a + 0.22, zb, zb + 0.3, plain('#1c1612'));
    s.box(a, y1 + 0.004, zb + 0.12, a + 0.22, y1 + 0.02, zb + 0.14, wood('#6b4a30')); // boom voor de box
  }
  mado(s, 'x', x1, -0.6, -0.4, zb + 0.18, zb + 0.28); mado(s, 'x', x0 - 0.012, -0.6, -0.4, zb + 0.18, zb + 0.28, false);
  mado(s, 'y', y0 - 0.012, -0.5, -0.3, zb + 0.18, zb + 0.28, false);
  // wei
  const coats = ['#7b4f2c', '#3d3530', '#c9b48a', '#8a5a3a'];
  [[-0.4, 0.45, 'idle', 0], [0.3, 0.6, 'walk', 3], [0.6, 0.05, 'idle', 0], [-0.15, 0.25, 'walk', 6]].slice(0, L >= 5 ? 3 : Math.min(4, L)).forEach(([x, y, m, f], i) => K.horse(K.figXf(s, x, y), { horse: coats[i], noRider: true }, m, f));
  K.fenceLine(s, -0.92, 0.92, 0.92, 0.92, 0.18, '#5a4030'); K.fenceLine(s, 0.92, -0.3, 0.92, 0.92, 0.18, '#5a4030');
  if (L >= 2) K.fenceLine(s, -0.92, 0.05, -0.92, 0.92, 0.18, '#5a4030');
  s.box(-0.82, 0.74, 0, -0.62, 0.86, 0.1, K.mat.hay()); s.box(-0.8, 0.76, 0.1, -0.66, 0.84, 0.17, K.mat.hay());
  if (L >= 2) tawara(s, 0.55, -0.45, 3);
  if (L >= 3) { K.trough(s, 0.62, 0.78, 'x', true); K.fig(s, 0.15, 0.82, { body: '#5a4a3a', hat: '#c9b48a', weapon: 'tool', tool: 'hoe' }, 'idle', 0); }
  if (L >= 4) { // hooischuur rechts achteraan
    const ax0 = 0.48; const ax1 = 0.9; const ay0 = -0.92; const ay1 = -0.52;
    kiso(s, ax0 - 0.02, ay0 - 0.02, ax1 + 0.02, ay1 + 0.02, 0.06);
    kuraWall(s, ax0, ay0, ax1, ay1, 0.06, 0.4);
    s.win('y', ay1, 0.6, 0.78, 0.06, 0.3, K.mat.door('#3a3a3a'));
    jpRoof(s, ax0, ay0, ax1, ay1, 0.4, 0.22, roofOpts({ along: 'x', kind: 'gable', oh: 0.05 }));
    nobori(s, 0.4, -0.05, 0.6); nobori(s, -0.92, 0.2, 0.6, C.red, 'x');
  }
  if (L >= 5) {
    K.horse(K.figXf(s, 0.1, 0.0), { horse: '#efe6d6', team: C.red, body: '#2a2a32', helmet: '#3a3a40', armor: true, weapon: 'bow', look: 'samurai' }, 'idle', 0);
    goldEnds(s, [[x0 + 0.1, (y0 + y1) / 2], [x1 - 0.1, (y0 + y1) / 2]], top + 0.01);
    for (const x of [-0.6, 0.0]) toro(s, x, -0.02, 0.24, true);
  }
  return L >= 3 ? { flag: K.flagPole(s, x0 + 0.08, y0 + 0.08, top - 0.12, 0.4) } : {};
}

// ---------- smidse (kajiya) ----------
// donker houten werkplaats met een rookkap op de nok; vooraan het vuur en het aambeeld.
// 1 riet; 2 pannen en een rookkap; 3 stenen voet en een waterkuip; 4 een houtskoolschuurtje rechts; 5 een rek met
// zwaarden, een gouden nok en een lantaarn.
function smithy(s, st, L) {
  const x0 = -0.4; const x1 = 0.22; const y0 = -0.4; const y1 = 0.16; const h = L <= 1 ? 0.36 : 0.44;
  const { top, zb } = hall(s, L, x0, y0, x1, y1, h, { along: 'y', wall: 'black', rh: 0.32, kind: 'gable' });
  if (L >= 2) { // rookkap (koshi-yane): een klein zadeldak boven de nok
    const cx = (x0 + x1) / 2;
    for (const y of [-0.22, -0.02]) s.box(cx - 0.05, y - 0.012, top - 0.06, cx + 0.05, y + 0.012, top + 0.04, wood(C.dark));
    s.gable(cx - 0.08, -0.26, cx + 0.08, 0.02, top + 0.04, 0.06, 'y', M.kawara(C.roof), 0.02);
  }
  door(s, 'y', y1, -0.3, -0.14, zb, zb + 0.28, null);
  mado(s, 'x', x1, -0.24, -0.06, zb + 0.14, zb + 0.24);
  mado(s, 'x', x0 - 0.012, -0.2, -0.04, zb + 0.14, zb + 0.24, false); mado(s, 'y', y0 - 0.012, -0.2, 0.0, zb + 0.14, zb + 0.24, false);
  // vuur en aambeeld vooraan
  const fx = -0.04; const fy = y1 + 0.1;
  s.box(fx - 0.08, fy - 0.06, 0, fx + 0.08, fy + 0.06, 0.1, stone('#7a756c'));
  s.box(fx - 0.05, fy - 0.035, 0.1, fx + 0.05, fy + 0.035, 0.115, plain('#ff8a2a'));
  s.box(0.17, fy - 0.025, 0, 0.21, fy + 0.025, 0.07, wood(C.dark));
  s.box(0.14, fy - 0.03, 0.07, 0.25, fy + 0.03, 0.1, K.mat.metal('#4d4f54'));
  if (L >= 3) K.barrel(s, 0.34, 0.36);
  if (L >= 4) { // houtskoolschuurtje rechts
    s.box(0.3, -0.42, 0, 0.46, -0.06, 0.26, wood('#4a3626'));
    s.hip(0.27, -0.45, 0.49, -0.03, 0.26, 0.08, M.kawara(C.roof), 0.02);
    for (const y of [-0.06, 0.04]) s.ell(0.4, y + 0.04, 0.05, 0.05, 0.04, 0.05, plain('#2a2624'));
  }
  if (L >= 5) {
    K.weaponRack(s, -0.44, 0.34, 0.18);
    toro(s, 0.4, 0.42, 0.24, true);
    goldEnds(s, [[(x0 + x1) / 2, y0 + 0.06], [(x0 + x1) / 2, y1 - 0.06]], top + 0.01);
  }
  return { smoke: [(x0 + x1) / 2, -0.12, top + (L >= 2 ? 0.1 : 0)], glow: [fx, fy, 0.12] };
}

// ---------- markt (ichi) ----------
// 1 twee kraampjes; 2 drie en een put; 3 een winkel (machiya) achteraan en vier kraampjes; 4 een opslag en een kar;
// 5 een brandtoren (hinomi-yagura) met een bel, brandende lantaarns.
function market(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#c4b28c');
  const spots = [[0.2, 0.55], [0.6, 0.2], [-0.3, 0.6], [0.62, 0.62], [-0.65, 0.2]];
  spots.slice(0, L >= 3 ? 4 : L + 1).forEach(([x, y], k) => stall(s, x, y, k));
  K.fig(s, 0.05, 0.3, { body: '#5a3a5a', hat: '#d8c8a0' });
  if (L >= 2) { // put met een dakje
    const wx = -0.62; const wy = 0.68;
    s.cyl(wx, wy, 0.09, 0, 0.12, wood('#6b4a30')); s.cyl(wx, wy, 0.07, 0.1, 0.12, plain('#3d6f9a'));
    for (const x of [wx - 0.08, wx + 0.08]) s.box(x - 0.01, wy - 0.01, 0.12, x + 0.01, wy + 0.01, 0.34, wood(C.dark));
    s.gable(wx - 0.12, wy - 0.1, wx + 0.12, wy + 0.1, 0.34, 0.07, 'x', M.kawara(C.roof), 0.01);
    K.fig(s, 0.35, 0.82, { body: '#2e4a5a', skin: 1 });
  }
  { // winkel achteraan (1-2 klein, vanaf 3 een machiya met pannen)
    const sx1 = L >= 3 ? 0.2 : -0.3;
    const { top } = hall(s, L, -0.92, -0.92, sx1, -0.3, L >= 3 ? 0.46 : 0.38, { along: 'x', rh: 0.36, f: 0.55 });
    door(s, 'y', -0.3, -0.5, -0.32, 0.06, 0.32, L >= 2 ? C.indigo : null);
    mado(s, 'y', -0.3, -0.82, -0.64, 0.16, 0.28); mado(s, 'x', sx1, -0.75, -0.5, 0.16, 0.28);
    mado(s, 'y', -0.932, -0.7, -0.5, 0.16, 0.28, false); mado(s, 'x', -0.932, -0.7, -0.5, 0.16, 0.28, false);
    if (L >= 3) { mado(s, 'y', -0.3, -0.12, 0.08, 0.18, 0.3); tawara(s, -0.2, -0.15, 3); }
    if (L >= 5) goldEnds(s, [[-0.8, -0.61], [0.08, -0.61]], top + 0.01);
  }
  if (L >= 4) { // opslag rechts achteraan en een kar
    kiso(s, 0.38, -0.92, 0.9, -0.48, 0.05);
    kuraWall(s, 0.4, -0.9, 0.88, -0.5, 0.05, 0.42);
    s.win('y', -0.5, 0.56, 0.72, 0.05, 0.28, K.mat.door('#3a3a3a'));
    jpRoof(s, 0.4, -0.9, 0.88, -0.5, 0.42, 0.22, roofOpts({ along: 'x', kind: 'gable', oh: 0.05 }));
    K.cart(s, -0.25, 0.25, 'sacks');
  }
  if (L >= 5) { // brandtoren met een bel
    const tx = 0.84; const ty = -0.28;
    for (const [dx, dy] of [[-0.06, -0.06], [0.06, -0.06], [-0.06, 0.06], [0.06, 0.06]]) s.cap([tx + dx * 1.6, ty + dy * 1.6, 0], [tx + dx, ty + dy, 0.75], 0.012, wood(C.dark));
    s.box(tx - 0.09, ty - 0.09, 0.72, tx + 0.09, ty + 0.09, 0.75, wood('#5a4030'));
    s.hip(tx - 0.1, ty - 0.1, tx + 0.1, ty + 0.1, 0.9, 0.08, M.kawara(C.roof), 0.02);
    s.cyl(tx, ty, 0.035, 0.8, 0.87, gold());
    for (const [x, y] of [[-0.12, 0.92], [0.92, -0.15]]) K.lampPost(s, x, y, 0.3);
  }
  for (const [x, y] of [[0.9, 0.0], [-0.9, -0.15]]) K.barrel(s, x, y);
  return {};
}

// ---------- opslag (kura) ----------
// 1 houten schuur met riet en rijstbalen; 2 een kura met wit pleister op zwarte planken; 3 namako-tegels op een
// stenen voet en een dakje boven de deur; 4 een afdak rechts met balen en kisten; 5 twee verdiepingen, een gouden nok
// en een lantaarn.
function storage(s, st, L) {
  const x0 = -0.36; const x1 = 0.22; const y0 = -0.4; const y1 = 0.18;
  let top; let zb;
  if (L <= 1) {
    ({ top, zb } = hall(s, 1, x0, y0, x1, y1, 0.34, { along: 'y', kind: 'gable', rh: 0.3 }));
    door(s, 'y', y1, -0.2, -0.02, zb, zb + 0.24, null);
  } else {
    zb = L >= 3 ? 0.1 : 0.05;
    kiso(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, zb, L >= 3 ? C.stone : '#8f8a80');
    const h = L >= 5 ? 0.68 : 0.5;
    if (L >= 3) kuraWall(s, x0, y0, x1, y1, zb, h, 0.36); else kabe(s, x0, y0, x1, y1, zb, h, 0.4, false);
    top = jpRoof(s, x0, y0, x1, y1, h, 0.3, roofOpts({ along: 'y', kind: 'gable', oh: 0.06 }));
    s.win('y', y1, -0.2, -0.02, zb, zb + 0.28, K.mat.door('#3c3c3e'));
    if (L >= 3) s.gable(-0.24, y1 - 0.01, 0.0, y1 + 0.08, zb + 0.32, 0.05, 'y', M.kawara(C.roof), 0.02); // dakje boven de deur
    s.win('x', x1, -0.16, -0.06, h - 0.16, h - 0.06, K.mat.door('#3c3c3e')); // luikje
    if (L >= 5) { mado(s, 'y', y1, -0.17, -0.05, 0.48, 0.58); goldEnds(s, [[(x0 + x1) / 2, y0 + 0.04], [(x0 + x1) / 2, y1 - 0.04]], top + 0.01); }
  }
  tawara(s, 0.28, 0.32, 3);
  if (L >= 2) { K.crate(s, -0.3, 0.36, 0.06); K.sacks(s, -0.02, 0.38); }
  if (L >= 4) { // afdak rechts
    for (const y of [-0.38, 0.12]) s.box(0.42, y - 0.015, 0, 0.45, y + 0.015, 0.28, wood(C.dark));
    s.gable(0.24, -0.42, 0.48, 0.16, 0.28, 0.05, 'y', M.kawara(C.roof), 0.02);
    tawara(s, 0.28, -0.2, 3); K.crate(s, 0.36, 0.02, 0.05);
  }
  if (L >= 5) toro(s, -0.42, 0.42, 0.24, true);
  return {};
}

// ---------- houthakker ----------
// open loods op palen met boomstammen. 1 riet; 2 pannen en een achterwand; 3 een dichte werkplaats achteraan op een
// stenen voet en een zaagbok; 4 een hijsbalk, planken en een kar; 5 een uitkijktorentje met goud en een vlag.
function lumber(s, st, L) {
  const x0 = -0.42; const y0 = -0.42; const x1 = L >= 2 ? 0.14 : 0.04; const y1 = L >= 2 ? 0.12 : 0.02;
  const h = [0, 0.32, 0.4, 0.46, 0.48, 0.5][L];
  const z0 = L >= 3 ? 0.06 : 0;
  if (L >= 3) kiso(s, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, z0);
  const posts = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]];
  if (L >= 2) posts.push([(x0 + x1) / 2, y1]);
  for (const [x, y] of posts) s.box(x - 0.022, y - 0.022, z0, x + 0.022, y + 0.022, h, wood(C.dark));
  if (L === 1) s.box(x0, y0 - 0.02, 0, x1, y0 + 0.01, h * 0.45, wood('#5a4030'));
  else if (L === 2) { s.box(x0, y0 - 0.02, 0, x1, y0 + 0.01, h, M.clap(C.dark, 0)); s.box(x0 - 0.02, y0, 0, x0 + 0.01, y1, h, M.clap(C.dark, 0)); }
  else {
    kabe(s, x0, y0, x1, y0 + 0.22, z0, h, 0.5, false);
    door(s, 'y', y0 + 0.22, -0.26, -0.1, z0, z0 + 0.26, null);
    mado(s, 'x', x1, -0.36, -0.24, z0 + 0.16, z0 + 0.26);
  }
  s.box(x0 - 0.02, y0 - 0.02, h - 0.03, x1 + 0.02, y1 + 0.02, h, wood(C.dark));
  const top = L <= 1
    ? jpRoof(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, h, 0.26, { along: 'x', kind: 'gable', oh: 0.06, m: thatch(), ridge: wood(C.dark), flare: 0.2 })
    : jpRoof(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, h, 0.28, roofOpts({ along: 'x', kind: 'gable', oh: 0.06 }));
  K.logPile(s, -0.17, L >= 3 ? -0.04 : -0.14, L >= 2 ? 3 : 2);
  K.logPile(s, 0.3, 0.02, L >= 2 ? 4 : 2);
  s.cyl(0.25, 0.32, 0.06, 0, 0.09, K.mat.logs('#8a6238'));
  s.box(0.245, 0.295, 0.09, 0.255, 0.305, 0.2, wood(C.dark));
  if (L >= 3) { // zaagbok
    for (const x of [-0.3, -0.06]) for (const d of [-0.045, 0.045]) s.cap([x - 0.05, 0.3 + d, 0], [x + 0.05, 0.3 - d, 0.18], 0.01, wood(C.dark));
    s.hcyl('x', 0.3, 0.2, 0.038, -0.36, 0.02, K.mat.logs('#8a6238'));
  }
  if (L >= 4) { K.planks(s, 0.3, -0.3, 5); K.hoist(s, 0.42, -0.06, 0.6, 'crate', -1); }
  if (L >= 5) { // uitkijktorentje achteraan links
    const tx = -0.32; const ty = -0.32;
    kabe(s, tx - 0.09, ty - 0.09, tx + 0.09, ty + 0.09, h - 0.04, top + 0.2, 0);
    mado(s, 'y', ty + 0.09, tx - 0.04, tx + 0.04, top + 0.02, top + 0.12);
    const tt = jpRoof(s, tx - 0.09, ty - 0.09, tx + 0.09, ty + 0.09, top + 0.2, 0.16, roofOpts({ along: 'x', kind: 'hip', oh: 0.05 }));
    s.ell(tx, ty, tt - 0.01, 0.02, 0.02, 0.035, gold());
    nobori(s, x1 + 0.08, y1 + 0.08, 0.5);
    return { flag: K.flagPole(s, x1 - 0.02, y0 + 0.04, top - 0.04, 0.3) };
  }
  return {};
}

// ---------- toren (yagura) ----------
// 1 een houten uitkijkpost op palen met riet; 2 een dichte houten yagura met pannen; 3 een stenen voet met twee
// verdiepingen (zwart onder, wit boven); 4 drie verdiepingen en driehoekige gevels; 5 gouden vissen en een vuurbaken.
function tower(s, st, L) {
  if (L <= 2) {
    const r = 0.2; const H = L <= 1 ? 0.62 : 0.7;
    for (const [x, y] of [[-r, -r], [r, -r], [-r, r], [r, r]]) s.cap([x * 1.25, y * 1.25, 0], [x, y, H], 0.02, wood(C.dark));
    s.box(-r * 1.1, -0.012, 0.24, r * 1.1, 0.012, 0.27, wood('#5a4030')); s.box(-0.012, -r * 1.1, 0.24, 0.012, r * 1.1, 0.27, wood('#5a4030'));
    s.box(-r - 0.04, -r - 0.04, H, r + 0.04, r + 0.04, H + 0.03, wood('#5a4030'));
    for (let k = 0; k < 5; k++) s.box(r * 1.25 - 0.01, 0.06, 0.06 + k * 0.12, r * 1.25 + 0.01, 0.12, 0.08 + k * 0.12, wood('#6b4523')); // ladder
    let top;
    if (L <= 1) {
      s.box(-r - 0.04, -r - 0.04, H + 0.03, r + 0.04, r + 0.04, H + 0.1, wood('#5a4030'));
      for (const [x, y] of [[-r, -r], [r, -r], [-r, r], [r, r]]) s.box(x - 0.015, y - 0.015, H, x + 0.015, y + 0.015, H + 0.26, wood(C.dark));
      top = jpRoof(s, -r - 0.02, -r - 0.02, r + 0.02, r + 0.02, H + 0.26, 0.2, { kind: 'hip', oh: 0.06, m: thatch(), ridge: wood(C.dark), flare: 0.2 });
    } else {
      s.box(-r, -r, H + 0.03, r, r, H + 0.3, M.clap(C.dark, H));
      mado(s, 'y', r, -0.1, 0.1, H + 0.12, H + 0.22); mado(s, 'x', r, -0.1, 0.1, H + 0.12, H + 0.22);
      mado(s, 'y', -r - 0.012, -0.1, 0.1, H + 0.12, H + 0.22, false); mado(s, 'x', -r - 0.012, -0.1, 0.1, H + 0.12, H + 0.22, false);
      top = jpRoof(s, -r - 0.02, -r - 0.02, r + 0.02, r + 0.02, H + 0.3, 0.22, roofOpts({ kind: 'hip', oh: 0.07 }));
    }
    return { flag: K.flagPole(s, 0, 0, top - 0.04, 0.3) };
  }
  // stenen voet (gebogen: twee schuine lagen), daarop de verdiepingen
  const B = 0.36; const bh = L >= 4 ? 0.34 : 0.28;
  const sm = { k: 'stone', c: K.rgb('#a8a398'), row: 0.06, bw: 0.12 };
  batter(s, -B, -B, B, B, 0, bh * 0.6, 0.06, 0.06, sm);
  batter(s, -B + 0.06, -B + 0.06, B - 0.06, B - 0.06, bh * 0.6, bh, 0.015, 0.015, sm);
  const tiers = L >= 4 ? 3 : 2;
  let z = bh; let w = 0.27; let top = z;
  for (let k = 0; k < tiers; k++) {
    const hh = k === 0 ? 0.3 : 0.24; const last = k === tiers - 1;
    kabe(s, -w, -w, w, w, z, z + hh, k === 0 ? 0.6 : 0.3);
    mado(s, 'y', w, -0.08, 0.08, z + hh * 0.45, z + hh * 0.8); mado(s, 'x', w, -0.08, 0.08, z + hh * 0.45, z + hh * 0.8);
    mado(s, 'y', -w - 0.012, -0.08, 0.08, z + hh * 0.45, z + hh * 0.8, false); mado(s, 'x', -w - 0.012, -0.08, 0.08, z + hh * 0.45, z + hh * 0.8, false);
    if (last) top = jpRoof(s, -w, -w, w, w, z + hh, 0.24, roofOpts({ along: 'x', kind: 'irimoya', oh: 0.08, fish: L >= 5 }));
    else {
      s.hip(-w - 0.08, -w - 0.08, w + 0.08, w + 0.08, z + hh - 0.01, 0.1, M.kawara(C.roof), 0);
      if (L >= 4) { chidori(s, 'y', w + 0.06, 0, 0.18, z + hh + 0.01, 0.09, 0.14); chidori(s, 'x', w + 0.06, 0, 0.18, z + hh + 0.01, 0.09, 0.14); }
    }
    z += hh + 0.06; w *= 0.84;
  }
  s.win('y', B - 0.04, -0.06, 0.06, 0, 0.18, K.mat.door('#2c2018'));
  const A = { flag: K.flagPole(s, 0.0, 0.0, top - 0.02, 0.3) };
  if (L >= 5) { const gz = z - 0.06 - 0.24 * 0.4; A.glow = [0, 0.2, gz]; }
  return A;
}

// ---------- werkplaats ----------
// donkere houten werkplaats; op het erf balken, een stormram en een kraan.
// 1 riet en een halve ram; 2 pannen en een afgewerkte ram; 3 stenen voet, een kraan, een werker; 4 een opslag
// rechts; 5 een uitkijktorentje met goud.
function workshop(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#ad9a72');
  const x0 = -0.92; const x1 = 0.24; const y0 = -0.92; const y1 = -0.05; const h = L <= 1 ? 0.44 : 0.56;
  const { top, zb } = hall(s, L, x0, y0, x1, y1, h, { along: 'y', wall: L >= 2 ? 'black' : 'wood', kind: 'gable', rh: 0.42 });
  s.win('y', y1, -0.62, -0.22, zb, zb + h * 0.62, K.mat.door('#2c2018'));
  mado(s, 'y', y1, -0.08, 0.1, zb + 0.2, zb + 0.32); mado(s, 'x', x1, -0.6, -0.36, zb + 0.2, zb + 0.32);
  mado(s, 'x', x0 - 0.012, -0.6, -0.36, zb + 0.2, zb + 0.32, false); mado(s, 'y', y0 - 0.012, -0.5, -0.3, zb + 0.2, zb + 0.32, false);
  if (L >= 2) figRam(K.figXf(s, 0.2, 0.5, 1.05), { team: C.red }, 'idle', 0);
  else { s.box(0.0, 0.4, 0.05, 0.3, 0.56, 0.1, wood('#7a5129')); s.hcyl('x', 0.48, 0.15, 0.035, -0.05, 0.36, K.mat.logs('#8a6238')); }
  K.logPile(s, -0.5, 0.55, 3);
  K.planks(s, 0.68, -0.6, 4);
  if (L >= 3) { K.hoist(s, 0.88, -0.2, 0.8, 'crate', -1); K.fig(s, -0.25, 0.32, { body: '#5a4a3a', hat: '#c9b48a', weapon: 'tool', tool: 'hammer' }, 'work', 2); }
  if (L >= 4) {
    kiso(s, 0.42, -0.94, 0.94, -0.62, 0.05);
    kabe(s, 0.44, -0.92, 0.92, -0.64, 0.05, 0.36, 0.55);
    s.win('y', -0.64, 0.6, 0.76, 0.05, 0.28, K.mat.door('#2c2018'));
    jpRoof(s, 0.44, -0.92, 0.92, -0.64, 0.36, 0.2, roofOpts({ along: 'x', kind: 'gable', oh: 0.05 }));
  }
  yardWall(s, Math.min(L, 4), -0.95, -0.95, 0.95, 0.95, -0.2, 0.2);
  if (L >= 5) {
    const tx = -0.78; const ty = -0.78;
    kabe(s, tx - 0.1, ty - 0.1, tx + 0.1, ty + 0.1, h - 0.05, top + 0.18, 0);
    mado(s, 'y', ty + 0.1, tx - 0.05, tx + 0.05, top - 0.02, top + 0.1); mado(s, 'x', tx + 0.1, ty - 0.05, ty + 0.05, top - 0.02, top + 0.1);
    const tt = jpRoof(s, tx - 0.1, ty - 0.1, tx + 0.1, ty + 0.1, top + 0.18, 0.18, roofOpts({ kind: 'hip', oh: 0.06 }));
    s.ell(tx, ty, tt - 0.01, 0.022, 0.022, 0.04, gold());
    for (const x of [-0.32, 0.32]) toro(s, x, 0.86, 0.26, true);
    return { flag: K.flagPole(s, tx, ty, tt, 0.3) };
  }
  return L >= 3 ? { flag: K.flagPole(s, x0 + 0.06, y0 + 0.06, top - 0.1, 0.3) } : {};
}

// ---------- monument: vijfledige pagode (ontworpen op 4x4) ----------
// 1 twee verdiepingen op een stenen trede; 2 drie verdiepingen, twee treden en een rode poort (torii); 3 vijf
// verdiepingen op drie witte treden en een spits (sorin); 4 een tuin met kersenbomen, dennen, lantaarns en een vijver
// met karpers; 5 een gouden spits, gouden belletjes aan de dakhoeken en brandende lantaarns.
function storeyRoof(s, cx, cy, b, z, ro) {
  s.box(cx - b - 0.04, cy - b - 0.04, z - 0.05, cx + b + 0.04, cy + b + 0.04, z, wood(C.dark)); // consoles
  s.hip(cx - b - ro, cy - b - ro, cx + b + ro, cy + b + ro, z - 0.01, ro * 0.35, M.kawara(C.roof), 0); // vlakke rand
  s.hip(cx - b - ro * 0.55, cy - b - ro * 0.55, cx + b + ro * 0.55, cy + b + ro * 0.55, z + ro * 0.12, ro * 0.62, M.kawara(C.roof), 0);
  s.box(cx - b - ro, cy - b - ro, z - 0.035, cx + b + ro, cy + b + ro, z - 0.01, plain('#2a2c30')); // dakrand
}
function monument(s, st, L) {
  const cx = -0.15; const cy = -0.15;
  K.paving(s, -1.98, -1.98, 1.98, 1.98, '#c9c4b4', 0.02);
  const steps = L >= 3 ? 3 : L;
  let z = 0.02;
  for (let k = 0; k < steps; k++) {
    const R = 1.45 - k * 0.22;
    s.box(cx - R, cy - R, z, cx + R, cy + R, z + 0.1, { k: 'stone', c: K.rgb(k % 2 ? '#d6d1c6' : '#cbc5b8'), row: 0.1, bw: 0.2 });
    z += 0.1;
  }
  const tiers = L === 1 ? 2 : L === 2 ? 3 : 5;
  const red = plain('#a8322a');
  for (let k = 0; k < tiers; k++) {
    const b = 0.5 - k * 0.065; const h = k === 0 ? 0.36 : 0.24;
    s.box(cx - b, cy - b, z, cx + b, cy + b, z + h, M.white(C.white, z, z + h));
    for (const [px, py] of [[cx + b, cy + b], [cx - b, cy + b], [cx + b, cy - b], [cx - b, cy - b]]) s.box(px - 0.035, py - 0.035, z, px + 0.035, py + 0.035, z + h, wood(C.dark));
    if (k === 0) {
      s.win('y', cy + b, cx - 0.14, cx + 0.14, z, z + 0.28, K.mat.door('#2c2018'));
      s.win('x', cx + b, cy - 0.14, cy + 0.14, z, z + 0.28, K.mat.door('#2c2018'));
    } else { mado(s, 'y', cy + b, cx - 0.1, cx + 0.1, z + 0.06, z + 0.17, k === 1); mado(s, 'x', cx + b, cy - 0.1, cy + 0.1, z + 0.06, z + 0.17, false); }
    const ro = 0.34 - k * 0.02;
    storeyRoof(s, cx, cy, b, z + h, ro);
    if (L >= 5) for (const [px, py] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) s.ell(cx + px * (b + ro - 0.03), cy + py * (b + ro - 0.03), z + h - 0.07, 0.025, 0.025, 0.035, gold());
    z += h + 0.03;
  }
  z += 0.12;
  let A;
  if (L >= 2) { // spits (sorin) met ringen
    const sm = L >= 5 ? gold() : K.mat.metal('#4d4f54');
    const sh = L >= 3 ? 0.72 : 0.36; const nr = L >= 3 ? 7 : 3;
    s.box(cx - 0.08, cy - 0.08, z - 0.06, cx + 0.08, cy + 0.08, z + 0.02, plain('#2a2c30'));
    s.cyl(cx, cy, 0.025, z, z + sh, sm);
    for (let k = 0; k < nr; k++) s.cyl(cx, cy, 0.065 - k * 0.004, z + 0.08 + k * 0.075, z + 0.1 + k * 0.075, sm);
    s.ell(cx, cy, z + sh + 0.03, 0.045, 0.045, 0.06, sm);
    A = { glow: [cx, cy, z + sh + 0.03] };
  } else A = { glow: [cx, cy, z] };
  if (L >= 2) { // torii vooraan
    const ty = 1.72; const tx0 = cx - 0.42; const tx1 = cx + 0.42;
    for (const x of [tx0, tx1]) { s.cyl(x, ty, 0.045, 0, 0.78, red); s.cyl(x, ty, 0.058, 0, 0.08, plain('#2a2a2e')); }
    s.box(tx0 - 0.08, ty - 0.035, 0.6, tx1 + 0.08, ty + 0.035, 0.66, red);
    s.box(tx0 - 0.2, ty - 0.055, 0.76, tx1 + 0.2, ty + 0.055, 0.82, plain('#2a2a2e'));
    s.box(tx0 - 0.16, ty - 0.045, 0.72, tx1 + 0.16, ty + 0.045, 0.77, red);
    if (L >= 5) s.box(cx - 0.06, ty + 0.035, 0.64, cx + 0.06, ty + 0.045, 0.74, gold());
  }
  if (L >= 4) { // tuin
    for (const [x, y, r] of [[1.66, 1.6, 0.2], [1.66, -1.3, 0.18], [-1.4, 1.66, 0.18]]) plant.cherry(s, x, y, r);
    for (const [x, y] of [[1.7, 0.85], [-1.75, -1.75], [-1.75, 0.6]]) pine(s, x, y, 0.15);
    for (const [x, y] of [[-0.75, 1.62], [0.45, 1.62], [1.62, 0.55], [1.62, -0.75]]) toro(s, x, y, 0.36, L >= 5);
    K.water(s, 1.4, -0.5, 1.95, 0.35, 0.04, '#8f8a80');
    for (const [x, y, c] of [[1.55, -0.2, '#ff8a2a'], [1.75, 0.05, '#f4f0e6'], [1.62, 0.2, '#ff8a2a']]) s.ell(x, y, 0.037, 0.04, 0.016, 0.006, plain(c));
  }
  return A;
}

// ---------- stadscentrum: raadshuis (1-2), kasteel (3-5) ----------
// 1 een grote boerderij met riet; 2 een hal met pannen, een ingang met een eigen dakje en een trommeltoren;
// 3 kasteel (IJzer): een gebogen stenen voet, een donjon van drie lagen met driehoekige gevels en gouden vissen, een
// poortje; 4 een tweede, kleinere toren rechts en wimpels; 5 (Kroon) vier lagen, meer gevels, brandende lantaarns.
function keep(s, x0, y0, x1, y1, z, tiers, o = {}) {
  let a0 = x0; let b0 = y0; let a1 = x1; let b1 = y1; let top = z;
  for (let k = 0; k < tiers; k++) {
    const last = k === tiers - 1; const hh = k === 0 ? 0.32 : 0.26;
    kabe(s, a0, b0, a1, b1, z, z + hh, k === 0 ? 0.55 : k === 1 ? 0.3 : 0);
    const cx = (a0 + a1) / 2; const cy = (b0 + b1) / 2; const zw = z + hh * 0.42; const zw1 = z + hh * 0.75;
    for (const d of (a1 - a0 > 0.5 ? [-0.18, 0.08] : [-0.06])) mado(s, 'y', b1, cx + d, cx + d + 0.1, zw, zw1);
    for (const d of (b1 - b0 > 0.5 ? [-0.18, 0.08] : [-0.06])) mado(s, 'x', a1, cy + d, cy + d + 0.1, zw, zw1, k > 0);
    mado(s, 'y', b0 - 0.012, cx - 0.05, cx + 0.05, zw, zw1, false); mado(s, 'x', a0 - 0.012, cy - 0.05, cy + 0.05, zw, zw1, false);
    if (last) { top = jpRoof(s, a0, b0, a1, b1, z + hh, o.rh || 0.3, roofOpts({ along: a1 - a0 >= b1 - b0 ? 'x' : 'y', kind: 'irimoya', oh: 0.09, fish: true })); break; }
    const ro = 0.1;
    s.hip(a0 - ro, b0 - ro, a1 + ro, b1 + ro, z + hh - 0.01, 0.12, M.kawara(C.roof), 0);
    s.box(a0 - ro, b0 - ro, z + hh - 0.03, a1 + ro, b1 + ro, z + hh - 0.005, plain('#2a2c30'));
    if (o.gables && k < o.gables) { // driehoekige gevels op de voorkanten (ook achteraan: het gebouw draait)
      const gw = Math.min(0.3, (a1 - a0) * 0.45);
      chidori(s, 'y', b1 + 0.07, cx, gw, z + hh + 0.01, 0.12, 0.18); chidori(s, 'x', a1 + 0.07, cy, gw, z + hh + 0.01, 0.12, 0.18);
      if (k === 0) { chidori(s, 'y', b0 + 0.11, cx, gw, z + hh + 0.01, 0.12, 0.02); chidori(s, 'x', a0 + 0.11, cy, gw, z + hh + 0.01, 0.12, 0.02); }
    }
    z += hh + 0.05;
    const ix = (a1 - a0) * 0.13; const iy = (b1 - b0) * 0.13;
    a0 += ix; a1 -= ix; b0 += iy; b1 -= iy;
  }
  return top;
}
function tc(s, st, L) {
  if (L <= 2) {
    yard(s, -0.98, -0.98, 0.98, 0.98, '#b8a47e');
    const x0 = -0.82; const x1 = 0.5; const y0 = -0.74; const y1 = 0.42;
    const { top, zb } = hall(s, L, x0, y0, x1, y1, L <= 1 ? 0.44 : 0.56, { along: 'x', rh: 0.66, f: 0.5, oh: 0.12 });
    const A = { smoke: [-0.3, -0.16, top - 0.06] };
    if (L <= 1) {
      door(s, 'y', y1, -0.28, -0.08, zb, zb + 0.3, null);
      mado(s, 'y', y1, 0.1, 0.3, 0.2, 0.32); mado(s, 'x', x1, -0.4, -0.2, 0.2, 0.32); mado(s, 'x', x1, 0.05, 0.25, 0.2, 0.32, false);
      mado(s, 'y', y0 - 0.012, -0.3, -0.1, 0.2, 0.32, false); mado(s, 'x', x0 - 0.012, -0.3, -0.1, 0.2, 0.32, false);
      tawara(s, 0.66, 0.2, 3); K.crate(s, 0.72, -0.3); K.sacks(s, -0.5, 0.66);
      A.flag = K.flagPole(s, 0.4, -0.64, top - 0.12, 0.4);
      return A;
    }
    // ingang met een eigen dakje vooraan
    s.win('y', y1, -0.5, -0.24, zb, zb + 0.34, K.mat.door('#2c2018'));
    for (const x of [-0.56, -0.18]) s.box(x - 0.018, y1, 0, x + 0.018, y1 + 0.22, 0.4, wood(C.dark));
    s.box(-0.58, y1 + 0.2, 0.38, -0.16, y1 + 0.24, 0.42, wood(C.dark));
    s.gable(-0.6, y1 - 0.06, -0.14, y1 + 0.26, 0.4, 0.14, 'y', M.kawara(C.roof), 0.04);
    s.box(-0.4, y1 + 0.26, 0.42, -0.34, y1 + 0.27, 0.5, plain(C.indigo)); // wapenschild (mon)
    for (const a of [-0.08, 0.16]) shoji(s, 'y', y1, a, a + 0.2, zb + 0.06, 0.5);
    for (const a of [-0.6, -0.3, 0.0]) mado(s, 'x', x1, a, a + 0.16, zb + 0.22, zb + 0.34);
    mado(s, 'y', y0 - 0.012, -0.3, -0.1, 0.3, 0.42, false); mado(s, 'x', x0 - 0.012, -0.3, -0.1, 0.3, 0.42, false);
    // trommeltoren rechts
    const tx0 = 0.56; const tx1 = 0.88; const ty0 = -0.7; const ty1 = -0.38;
    kiso(s, tx0 - 0.02, ty0 - 0.02, tx1 + 0.02, ty1 + 0.02, 0.06);
    kabe(s, tx0, ty0, tx1, ty1, 0.06, 0.62, 0.5);
    s.hip(tx0 - 0.08, ty0 - 0.08, tx1 + 0.08, ty1 + 0.08, 0.61, 0.1, M.kawara(C.roof), 0);
    kabe(s, tx0 + 0.05, ty0 + 0.05, tx1 - 0.05, ty1 - 0.05, 0.68, 0.9, 0);
    mado(s, 'y', ty1 - 0.05, 0.66, 0.78, 0.74, 0.84); mado(s, 'x', tx1 - 0.05, -0.6, -0.48, 0.74, 0.84);
    const tt = jpRoof(s, tx0 + 0.05, ty0 + 0.05, tx1 - 0.05, ty1 - 0.05, 0.9, 0.2, roofOpts({ along: 'x', kind: 'irimoya', oh: 0.07 }));
    tawara(s, 0.66, 0.2, 3); K.crate(s, 0.72, 0.62); toro(s, -0.75, 0.7, 0.28);
    A.flag = K.flagPole(s, 0.72, -0.54, tt - 0.04, 0.36);
    return A;
  }
  // kasteel
  yard(s, -0.98, -0.98, 0.98, 0.98, '#b8a47e');
  const B = 0.92; const bh = 0.34;
  const sm = { k: 'stone', c: K.rgb('#a8a398'), row: 0.07, bw: 0.14 };
  batter(s, -B, -B, B, B, 0, bh * 0.62, 0.11, 0.11, sm);
  batter(s, -B + 0.11, -B + 0.11, B - 0.11, B - 0.11, bh * 0.62, bh, 0.025, 0.025, sm);
  const T = B - 0.136; // bovenrand van de voet
  s.box(-T, -T, bh - 0.005, T, T, bh, { k: 'dirt', c: K.rgb('#b8a47e') });
  const tiers = L >= 5 ? 4 : 3;
  const kx0 = -0.7; const kx1 = 0.34; const ky0 = -0.62; const ky1 = 0.4;
  const top = keep(s, kx0, ky0, kx1, ky1, bh, tiers, { gables: L >= 5 ? 2 : 1, rh: 0.3 });
  // poortje in de voet, vooraan links
  s.box(-0.5, B - 0.05, 0, -0.18, B + 0.04, 0.24, wood(C.dark));
  s.win('y', B + 0.04, -0.42, -0.26, 0, 0.2, K.mat.door('#3a3a3a'));
  s.gable(-0.54, B - 0.1, -0.14, B + 0.1, 0.24, 0.1, 'x', M.kawara(C.roof), 0.03);
  for (const [x, y] of [[-0.82, 0.82], [0.82, -0.82]]) pine(s, x, y, 0.1);
  const A = {};
  if (L >= 4) { // kleine toren (ko-tenshu) rechts achteraan, met een gang verbonden met de donjon
    s.box(0.34, -0.52, bh, 0.48, -0.3, bh + 0.24, M.white(C.white, bh, bh + 0.24));
    s.gable(0.32, -0.54, 0.5, -0.28, bh + 0.24, 0.08, 'x', M.kawara(C.roof), 0.03);
    keep(s, 0.46, -0.76, 0.78, -0.3, bh, L >= 5 ? 3 : 2, { gables: 1, rh: 0.22 });
    nobori(s, 0.86, 0.75, 0.62, C.red, 'x'); nobori(s, -0.86, 0.86, 0.62);
  }
  if (L >= 5) for (const x of [-0.56, -0.12]) { s.cyl(x, B + 0.07, 0.004, 0.2, 0.24, wood(C.dark)); s.ell(x, B + 0.07, 0.17, 0.035, 0.035, 0.045, plain('#ffd27a')); } // lantaarns aan de poort
  A.flag = K.flagPole(s, (kx0 + kx1) / 2, ky0 + 0.12, top - 0.06, 0.36);
  return A;
}

// ---------- havenhuis (minato) ----------
// Een funaya zoals in Ine: beneden ligt de boot binnen, erboven wonen de vissers (variant = de kant van het water; assen u en v van
// shore() in civkit.js). 1 een rieten botenschuur en een korte steiger; 2 een funaya met pannen en papieren ramen; 3 een kade
// van gestapelde keien, een opslag (kura) en een torii van ruw hout; 4 een vermiljoenrode torii, vaantjes en sakevaten; 5 een rode
// pier met leuningen en een vuurbaken (joyato) op een stenen voet, gouden dakvissen en een den.
function harbor(s, st, L, variant = 0) {
  const h = shore(s, variant).as('yamato'); const g = L >= 5; const A = {}; const P = (u, v) => h.U(u, v); const red = '#c23a22'; const F = (n, c, a, w, z0, z1, fn) => { const [f, q, m] = h.on(n, c, a); fn(f[1], f[0] === '-' ? q - 0.012 : q, m - w, m + w, z0, z1, f[0] === '+'); };
  const keien = { k: 'stone', c: K.rgb('#8f8b83'), row: 0.06, bw: 0.1 };
  yard(s, ...h.R(-0.48, -0.48, 0.44, 0.48)); if (L >= 3) { h.box(0.36, -0.5, -0.14, 0.5, 0.5, 0.034, keien); h.box(0.35, -0.505, 0.03, 0.512, 0.505, 0.047, stone('#b0aca2')); } else if (L === 2) h.box(0.4, -0.48, -0.12, 0.48, 0.48, 0.04, wood(C.brown));
  // funaya: botenhuis open naar het water, met de boeg van de boot erin
  const u0 = -0.45; const u1 = L <= 1 ? 0.12 : 0.24; const v0 = -0.46; const v1 = -0.06; const vm = (v0 + v1) / 2; const z1 = L <= 1 ? 0.3 : 0.27; const wm = L >= 2 ? M.clap(C.dark, 0) : wood('#7a5a3a');
  for (const [a, b, c, d] of [[u0, v0, u1, v0 + 0.02], [u0, v1 - 0.02, u1, v1], [u0, v0, u0 + 0.02, v1]]) h.box(a, b, 0, c, d, z1, wm); for (const v of [v0 + 0.012, v1 - 0.012]) h.cyl(u1 - 0.012, v, 0.02, 0, z1, wood(C.dark)); h.box(u0, v0, z1 - 0.03, u1, v1, z1, wood(C.dark)); h.box(u0 + 0.02, v0 + 0.02, 0, u1 - 0.02, v1 - 0.02, 0.012, plain('#2a211a'));
  h.boat('yamato', 0, u1 - 0.16, vm, 0.035, 0, L <= 1 ? 0.78 : 0.86, 0.04); for (const u of [u1 + 0.04, u1 - 0.1]) h.hcyl('v', u, 0.02, 0.018, v0 + 0.05, v1 - 0.05, K.mat.logs('#6b4a2e')); let top;
  if (L <= 1) top = jpRoof(s, ...h.R(u0, v0, u1, v1), z1, 0.27, { along: h.al, kind: 'gable', m: thatch(), ridge: wood('#5a4030'), oh: 0.07 });
  else { // bovenverdieping met papieren ramen, een balkonnetje boven het water
    const z2 = L >= 4 ? 0.56 : 0.52; const r = h.R(u0, v0, u1 + 0.02, v1); kabe(s, ...r, z1, z2, L >= 4 ? 0.2 : 0.4); F('+u', u1 + 0.02, vm, 0.12, z1 + 0.06, z2 - 0.06, (f, c, a0, a1, a, b) => shoji(s, f, c, a0, a1, a, b)); { const [f, q, m] = h.on('+u', u1 + 0.02, vm); s.lights.push([f[1] === 'x' ? q : m, f[1] === 'x' ? m : q, (z1 + z2) / 2, f[1] === 'x' ? 1 : 0, 0.1, 0.06]); }
    for (const u of [-0.3, -0.08, 0.12]) { F('+v', v1, u, 0.05, z1 + 0.09, z2 - 0.07, (f, c, a0, a1, a, b, fr) => mado(s, f, c, a0, a1, a, b, fr)); F('-v', v0, u, 0.05, z1 + 0.09, z2 - 0.07, (f, c, a0, a1, a, b, fr) => mado(s, f, c, a0, a1, a, b, fr)); } F('-u', u0, vm + 0.08, 0.05, z1 + 0.09, z2 - 0.07, (f, c, a0, a1, a, b, fr) => mado(s, f, c, a0, a1, a, b, fr)); F('-u', u0, vm - 0.06, 0.055, 0.02, 0.23, (f, c, a0, a1, a, b, fr) => door(s, f, c, a0, a1, a, b, fr ? C.indigo : null));
    h.box(u1 + 0.02, v0 + 0.03, z1 + 0.005, u1 + 0.1, v1 - 0.03, z1 + 0.02, wood(C.brown)); h.box(u1 + 0.088, v0 + 0.03, z1 + 0.02, u1 + 0.1, v1 - 0.03, z1 + 0.075, M.bars(L >= 4 ? red : '#3a2a1e')); for (const v of [v0 + 0.04, v1 - 0.04]) h.cap([u1, v, z1 - 0.07], [u1 + 0.09, v, z1 + 0.008], 0.008, wood(C.dark));
    top = jpRoof(s, ...r, z2, 0.25, roofOpts({ along: h.al, kind: L >= 3 ? 'irimoya' : 'gable', oh: 0.075, fish: g })); if (L >= 2) { const n = 3; for (let i = 0; i < n; i++) { const [x, y] = P(u1 + 0.03, vm - 0.1 + i * 0.1); s.ell(x, y, z1 - 0.055, 0.018, 0.018, 0.024, plain(L >= 4 ? '#d8402a' : '#f3e6c8')); s.cyl(x, y, 0.003, z1 - 0.03, z1, plain('#2a211c')); } }
  }
  // voorkant: netten, een opslag (kura), vaten en een den
  if (L <= 2) { h.nets(-0.4, 0.42, 0.06, 0.42, 0.26); h.nets(-0.44, 0.06, -0.44, 0.36, 0.24, { c: '#8f9a86', c2: '#4e564c' }); for (const [u, v] of [[-0.24, 0.2], [-0.02, 0.18]]) { // vis te drogen op rekken
    h.box(u - 0.09, v - 0.06, 0.1, u + 0.09, v + 0.06, 0.11, { k: 'wicker', c: K.rgb('#c2a868') }); for (const a of [-0.08, 0.08]) for (const b of [-0.05, 0.05]) h.cap([u + a, v + b, 0], [u + a, v + b, 0.1], 0.007, wood(C.brown)); for (let i = 0; i < 6; i++) h.ell(u - 0.06 + (i % 3) * 0.06, v - 0.025 + Math.floor(i / 3) * 0.05, 0.114, 0.022, 0.009, 0.006, K.mat.metal(i % 2 ? '#b9c4ca' : '#9aabb5')); } } else {
    const a = h.R(-0.45, 0.06, -0.1, 0.4); kiso(s, a[0] - 0.012, a[1] - 0.012, a[2] + 0.012, a[3] + 0.012, 0.045); kuraWall(s, ...a, 0.045, 0.36); F('+u', -0.1, 0.23, 0.06, 0.045, 0.24, (f, c, p0, p1, z0, zz, fr) => { s.win(f, c, p0 - 0.015, p1 + 0.015, z0, zz + 0.02, plain('#e8e4da'), 0.01); s.win(f, c, p0, p1, z0, zz, K.mat.door('#33302e'), 0.015); }); F('+v', 0.4, -0.275, 0.04, 0.24, 0.32, (f, c, p0, p1, z0, zz, fr) => mado(s, f, c, p0, p1, z0, zz, fr)); F('-u', -0.45, 0.23, 0.04, 0.24, 0.32, (f, c, p0, p1, z0, zz, fr) => mado(s, f, c, p0, p1, z0, zz, fr)); jpRoof(s, ...a, 0.36, 0.19, roofOpts({ along: h.ac, kind: 'gable', oh: 0.05 }));
    if (L === 3) { h.nets(-0.02, 0.44, 0.28, 0.44, 0.25); const [x, y] = P(0.08, 0.26); tawara(s, x, y, 3); } else { for (let i = 0; i < 3; i++) for (let j = 0; j < 2 - (i > 1 ? 1 : 0); j++) { const u = 0.0 + i * 0.085; const v = 0.4; h.cyl(u, v, 0.038, j * 0.075, j * 0.075 + 0.07, wood('#d9c49a')); h.cyl(u, v, 0.0395, j * 0.075 + 0.02, j * 0.075 + 0.05, plain(['#f1ece0', '#c23a22', '#26365e'][(i + j) % 3])); } const [x, y] = P(0.3, 0.45); nobori(s, x, y, 0.62, C.red, h.ac); const [a2, b2] = P(-0.02, 0.24); if (g) pine(s, a2, b2, 0.1); else tawara(s, a2, b2, 3); const [c2, d2] = P(-0.47, 0.45); nobori(s, c2, d2, 0.62, C.indigo, h.ac); }
    { const [x, y] = P(0.43, -0.4); toro(s, x, y, 0.34, L >= 4); if (g) { const [a3, b3] = P(0.43, 0.38); toro(s, a3, b3, 0.34, true); } }
  }
  // steiger; vanaf 4 rood gelakt met een leuning
  const jl = [0, 1.12, 1.3, 1.4, 1.46, 1.4][L]; const jw = L >= 3 ? 0.12 : 0.1; h.pier(L >= 3 ? 0.46 : 0.36, jl, { w: jw, z: L >= 3 ? 0.075 : 0.085, c: g ? '#8a4a34' : '#a27a4e', post: L >= 4 ? plain(red) : { k: 'bark', c: K.rgb('#5e4430') }, h: L >= 4 ? 0.09 : 0.04, endH: L >= 4 ? 0.12 : 0.11, rope: L < 4, cap: L >= 4 ? (u, v, z) => { h.cyl(u, v, 0.024, z - 0.004, z + 0.012, plain('#26201c')); h.ell(u, v, z + 0.02, 0.015, 0.015, 0.018, g ? gold() : plain('#26201c')); } : null });
  if (L >= 4) for (const sg of [-1, 1]) for (const z of g ? [0.115, 0.15] : [0.14]) h.cap([0.53, sg * (jw + 0.01), z], [jl - 0.05, sg * (jw + 0.01), z], 0.0075, plain(red));
  // torii aan het begin van de pier
  if (L >= 3) { const u = 0.56; const w = 0.2; const H = L >= 4 ? 0.7 : 0.6; const m = L >= 4 ? plain(red) : wood('#8a6a4a'); const k = L >= 4 ? plain('#26201c') : wood('#6b4f38'); for (const sg of [-1, 1]) { h.rcone([u, sg * (w + 0.012), -0.1], [u, sg * (w - 0.012), H - 0.03], 0.024, 0.02, m); h.cyl(u, sg * w, 0.031, -0.1, 0.05, L >= 4 ? k : stone()); }
    h.box(u - 0.016, -w - 0.05, H - 0.16, u + 0.016, w + 0.05, H - 0.125, m); h.box(u - 0.02, -w - 0.07, H - 0.045, u + 0.02, w + 0.07, H - 0.01, m); h.box(u - 0.01, -0.03, H - 0.125, u + 0.01, 0.03, H - 0.045, L >= 4 ? k : m); if (g) h.box(u - 0.013, -0.022, H - 0.115, u + 0.013, 0.022, H - 0.055, gold());
    for (const sg of [-1, 1]) h.hull([[u - 0.032, 0, H - 0.012], [u + 0.032, 0, H - 0.012], [u - 0.032, sg * (w + 0.12), H + 0.012], [u + 0.032, sg * (w + 0.12), H + 0.012], [u - 0.034, 0, H + 0.018], [u + 0.034, 0, H + 0.018], [u - 0.034, sg * (w + 0.13), H + 0.05], [u + 0.034, sg * (w + 0.13), H + 0.05]], k); const y0 = H - 0.17; for (let i = 0; i < 8; i++) { const a = -w + (i * 2 * w) / 8; const b = a + (2 * w) / 8; const q = (v) => y0 - 0.045 * (1 - (v / w) ** 2); h.cap([u + 0.02, a, q(a)], [u + 0.02, b, q(b)], 0.011, K.mat.hay()); if (i % 2) h.hull([[u + 0.022, a - 0.008, q(a)], [u + 0.022, a + 0.012, q(a)], [u + 0.024, a - 0.008, q(a)], [u + 0.024, a + 0.012, q(a)], [u + 0.022, a - 0.004, q(a) - 0.06], [u + 0.024, a + 0.016, q(a) - 0.05]], plain('#f7f4ec')); } }
  h.fish(0.28, L >= 3 ? 0.06 : 0.0, 0.012, 1); h.fish(0.3, L >= 3 ? 0.17 : 0.12, 0.012, 0.85); if (L >= 3) h.coil(0.98, 0.04, 0.075, 0.9);
  h.angler(g ? 1.18 : jl - 0.12, 0.02, L >= 3 ? 0.075 : 0.085, g ? -1 : 1, { body: '#3a5a6a', skin: 1, hat: '#d9b45a' }); if (L >= 2) h.live(0.3, 0.3, { body: '#2b4a7a', carry: 'sack', skin: 2 }, 'walk', 0);
  if (g) { // joyato: stenen voet met gebogen flanken, een houten vakwerk en een lichtkamer met papieren ramen onder een pannendak
    const u = 1.57; const [x, y] = P(u, 0); batter(s, x - 0.2, y - 0.2, x + 0.2, y + 0.2, -0.16, 0.1, 0.035, 0.035, keien); batter(s, x - 0.165, y - 0.165, x + 0.165, y + 0.165, 0.1, 0.24, 0.03, 0.03, keien); s.box(x - 0.14, y - 0.14, 0.24, x + 0.14, y + 0.14, 0.258, stone('#c2beb4'));
    batter(s, x - 0.105, y - 0.105, x + 0.105, y + 0.105, 0.258, 0.7, 0.025, 0.025, M.white(C.white, 0.25, 0.7)); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.cap([x + a * 0.105, y + b * 0.105, 0.258], [x + a * 0.08, y + b * 0.08, 0.7], 0.012, wood(C.dark)); for (const z of [0.4, 0.55]) s.box(x - 0.1 + (z - 0.4) * 0.05, y - 0.1 + (z - 0.4) * 0.05, z, x + 0.1 - (z - 0.4) * 0.05, y + 0.1 - (z - 0.4) * 0.05, z + 0.018, wood(C.dark)); h.pane('-u', u - 0.1, -0.03, 0.03, 0.26, 0.38, K.mat.door('#2c2018'), 0.016);
    s.box(x - 0.13, y - 0.13, 0.7, x + 0.13, y + 0.13, 0.722, wood(C.dark)); for (const sg of [-1, 1]) { s.box(x - 0.13, y + sg * 0.124 - 0.006, 0.722, x + 0.13, y + sg * 0.124 + 0.006, 0.77, M.bars(red)); s.box(x + sg * 0.124 - 0.006, y - 0.13, 0.722, x + sg * 0.124 + 0.006, y + 0.13, 0.77, M.bars(red)); } s.box(x - 0.07, y - 0.07, 0.722, x + 0.07, y + 0.07, 0.9, plain('#ffd98f')); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box(x + a * 0.072 - 0.009, y + b * 0.072 - 0.009, 0.722, x + a * 0.072 + 0.009, y + b * 0.072 + 0.009, 0.9, wood(C.dark)); for (const f of ['x', 'y']) for (const sg of [-1, 1]) { s.box(...(f === 'x' ? [x + sg * 0.072 - 0.004, y - 0.07, 0.8, x + sg * 0.072 + 0.004, y + 0.07, 0.808] : [x - 0.07, y + sg * 0.072 - 0.004, 0.8, x + 0.07, y + sg * 0.072 + 0.004, 0.808]), wood(C.dark)); s.box(...(f === 'x' ? [x + sg * 0.072 - 0.004, y - 0.004, 0.722, x + sg * 0.072 + 0.004, y + 0.004, 0.9] : [x - 0.004, y + sg * 0.072 - 0.004, 0.722, x + 0.004, y + sg * 0.072 + 0.004, 0.9]), wood(C.dark)); }
    const t2 = jpRoof(s, x - 0.08, y - 0.08, x + 0.08, y + 0.08, 0.9, 0.17, roofOpts({ kind: 'hip', oh: 0.075 })); s.ell(x, y, t2 + 0.012, 0.024, 0.024, 0.036, gold()); s.cyl(x, y, 0.007, t2 + 0.03, t2 + 0.1, gold()); A.glow = [x, y, 0.81];
  }
  return A;
}

// ---------- molen: watermolen (mizuguruma) ----------
// een maalhuisje naast een waterloop met een rad. 1 hout en riet, een klein rad; 2 pannen, een goot (kakehi) die het
// water bovenop het rad brengt; 3 stenen voet, een stenen waterloop, een maalsteen en een dakje boven de deur; 4 een
// opslag (kura) vooraan en een wimpel; 5 gouden vissen op de nok, een groot rad, een den en een brandende lantaarn.
function mill(s, st, L) {
  const x0 = -0.44; const x1 = 0.1; const y0 = -0.36; const y1 = 0.18;
  const h = L <= 1 ? 0.34 : L <= 3 ? 0.42 : 0.46;
  { // waterloop langs de rechterkant, de tegel door
    const rm = L >= 3 ? { k: 'stone', c: K.rgb(C.stoneD), row: 0.03, bw: 0.08 } : wood('#5a4030');
    s.box(0.16, -0.5, 0, 0.2, 0.5, 0.06, rm); s.box(0.4, -0.5, 0, 0.44, 0.5, 0.06, rm);
    s.box(0.2, -0.5, 0, 0.4, 0.5, 0.03, { k: 'water' });
  }
  const { top, zb } = hall(s, L, x0, y0, x1, y1, h, { along: 'y', kind: L >= 3 ? 'irimoya' : 'gable', rh: 0.36, f: 0.5, fish: L >= 5 });
  door(s, 'y', y1, -0.12, 0.04, zb, zb + 0.24, L >= 2 ? C.indigo : null);
  mado(s, 'y', y1, -0.36, -0.24, zb + 0.12, zb + 0.22);
  mado(s, 'x', x0 - 0.012, -0.2, -0.06, zb + 0.12, zb + 0.22, false); mado(s, 'y', y0 - 0.012, -0.3, -0.16, zb + 0.12, zb + 0.22, false);
  // het rad
  const r = [0, 0.19, 0.21, 0.23, 0.24, 0.26][L]; const wy = -0.1; const wz = r - 0.02; const wa = 0.22; const wb = 0.31;
  const rim = wood('#6b4a30');
  s.hcyl('x', wy, wz, 0.028, x1 - 0.01, wb + 0.03, wood(C.dark));
  s.hcyl('x', wy, wz, r, wa, wb, rim);
  s.hcyl('x', wy, wz, r - 0.035, wa - 0.003, wb + 0.003, plain('#2a2016'));
  s.box(wa - 0.008, wy - r + 0.03, wz - 0.012, wb + 0.008, wy + r - 0.03, wz + 0.012, rim);
  s.box(wa - 0.008, wy - 0.012, wz - r + 0.03, wb + 0.008, wy + 0.012, wz + r - 0.03, rim);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.3; const py = wy + Math.cos(a) * r; const pz = wz + Math.sin(a) * r;
    if (pz < 0.05) continue;
    s.box(wa - 0.014, py - 0.022, pz - 0.022, wb + 0.014, py + 0.022, pz + 0.022, wood('#8a6440'));
  }
  if (L >= 2) { // goot op palen: het water valt bovenop het rad
    const gz = wz + r + 0.01;
    s.box(0.225, -0.52, gz, 0.305, wy - 0.06, gz + 0.04, wood('#6b4a30'));
    s.box(0.235, -0.52, gz + 0.04, 0.295, wy - 0.06, gz + 0.046, plain('#4f7fa8'));
    for (const x of [0.225, 0.29]) s.box(x, -0.46, 0, x + 0.015, -0.445, gz, wood(C.dark));
  }
  if (L >= 2 && L < 4) tawara(s, -0.36, 0.34, 3);
  if (L >= 3) { // maalsteen en een dakje boven de deur
    s.cyl(-0.02, 0.36, 0.09, 0, 0.05, stone('#9a958b')); s.cyl(-0.02, 0.36, 0.08, 0.05, 0.1, stone('#b5b0a5'));
    s.box(-0.025, 0.36, 0.1, -0.015, 0.47, 0.11, wood(C.dark));
    s.gable(-0.16, y1 - 0.01, 0.08, y1 + 0.09, zb + 0.3, 0.05, 'y', M.kawara(C.roof), 0.02);
    K.sacks(s, 0.04, 0.26);
  }
  if (L >= 4) { // opslag (kura) vooraan links
    kiso(s, -0.49, 0.25, -0.17, 0.49, 0.05);
    kuraWall(s, -0.48, 0.26, -0.18, 0.48, 0.05, 0.36);
    s.win('x', -0.18, 0.31, 0.43, 0.05, 0.26, K.mat.door('#3a3a3a'));
    jpRoof(s, -0.48, 0.26, -0.18, 0.48, 0.36, 0.16, roofOpts({ along: 'y', kind: 'gable', oh: 0.04 }));
    nobori(s, 0.47, 0.46, 0.6, C.red, 'x');
  }
  if (L >= 5) { pine(s, -0.46, -0.44, 0.08); toro(s, 0.13, 0.44, 0.24, true); }
  return {};
}

// ---------- academie: tempelschool (terakoya) ----------
// 1 een leerzaal met pannen en schuifwanden, een hek; 2 stenen voet, een veranda, een klokkenhuis (shoro), een
// schriftenhuis (kyozo) achteraan en een witte erfmuur; 3 gouden vissen, een gevel boven de ingang, een kersenboom,
// brandende lantaarns en wimpels. Wat onderzocht is, staat op het erf (variant: bits 1, 2, 4, 8 zoals de gewone).
function academy(s, st, L, v = 0) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#cfc4a8');
  K.paving(s, -0.5, -0.16, -0.2, 0.97, '#bdb4a2');
  const x0 = -0.9; const x1 = 0.3; const y0 = -0.9; const y1 = -0.18; const h = L >= 3 ? 0.54 : 0.5;
  const { top, zb } = hall(s, L + 1, x0, y0, x1, y1, h, { along: 'x', rh: L >= 3 ? 0.56 : 0.5, f: 0.3, fish: L >= 3, oh: 0.12 });
  door(s, 'y', y1, -0.45, -0.25, zb, zb + 0.3, '#4a2a5a');
  shoji(s, 'y', y1, -0.84, -0.54, zb + 0.05, h - 0.06); shoji(s, 'y', y1, -0.16, 0.2, zb + 0.05, h - 0.06);
  shoji(s, 'x', x1, -0.8, -0.3, zb + 0.05, h - 0.06);
  mado(s, 'y', y0 - 0.012, -0.5, -0.3, zb + 0.16, zb + 0.28, false); mado(s, 'x', x0 - 0.012, -0.64, -0.44, zb + 0.16, zb + 0.28, false);
  if (L >= 2) { // veranda (engawa)
    s.box(x0 - 0.02, y1, zb - 0.02, x1 + 0.1, y1 + 0.12, zb, wood('#6b4a30'));
    s.box(x1, y0 + 0.1, zb - 0.02, x1 + 0.1, y1, zb, wood('#6b4a30'));
  }
  if (L >= 3) chidori(s, 'y', y1 + 0.1, -0.35, 0.4, h + 0.04, 0.17, 0.26);
  K.fig(s, -0.05, 0.4, { body: '#3a3a4a', hat: '#d8c8a0' }, 'walk', 2);
  if (L >= 2) { // klokkenhuis (shoro)
    const bx = 0.62; const by = -0.12;
    kiso(s, bx - 0.17, by - 0.17, bx + 0.17, by + 0.17, 0.08);
    s.box(bx - 0.13, by - 0.13, 0.08, bx + 0.13, by + 0.13, 0.2, M.clap(C.dark, 0.08));
    for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box(bx + px * 0.1 - 0.015, by + py * 0.1 - 0.015, 0.2, bx + px * 0.1 + 0.015, by + py * 0.1 + 0.015, 0.52, wood(C.dark));
    s.cyl(bx, by, 0.065, 0.28, 0.44, K.mat.metal('#6b5a3a')); s.ell(bx, by, 0.44, 0.065, 0.065, 0.035, K.mat.metal('#6b5a3a'));
    jpRoof(s, bx - 0.14, by - 0.14, bx + 0.14, by + 0.14, 0.52, 0.24, roofOpts({ kind: 'irimoya', along: 'x', oh: 0.08 }));
    // schriftenhuis (kyozo) rechts achteraan, op een hoge voet
    kiso(s, 0.48, -0.92, 0.92, -0.5, 0.12);
    s.box(0.5, -0.9, 0.12, 0.9, -0.52, 0.42, M.clap(C.wood, 0.12));
    s.win('y', -0.52, 0.62, 0.76, 0.12, 0.34, K.mat.door('#2c2018'));
    const kt = jpRoof(s, 0.5, -0.9, 0.9, -0.52, 0.42, 0.2, roofOpts({ along: 'x', kind: 'hip', oh: 0.06 }));
    if (L >= 3) goldEnds(s, [[0.56, -0.71], [0.84, -0.71]], kt - 0.02);
    K.fig(s, -0.62, 0.3, { body: '#5a2a22', hat: '#2a2a2a' });
  }
  yardWall(s, [0, 1, 3, 5][L], -0.95, -0.95, 0.95, 0.95, -0.5, -0.2);
  if (L >= 3) {
    plant.cherry(s, -0.75, 0.55, 0.15);
    for (const x of [-0.6, -0.1]) toro(s, x, 0.22, 0.26, true);
    nobori(s, -0.62, 0.86, 0.62, '#4a2a5a'); nobori(s, -0.08, 0.86, 0.62, '#4a2a5a');
  }
  // wat al onderzocht is
  if (v & 1) K.weaponRack(s, 0.86, 0.45);
  if (v & 2) K.target(s, 0.5, 0.78);
  if (v & 4) { s.cyl(0.18, 0.72, 0.01, 0, 0.3, wood(C.dark)); s.ell(0.18, 0.72, 0.24, 0.055, 0.045, 0.08, plain('#2a2a32')); s.ell(0.18, 0.72, 0.33, 0.04, 0.04, 0.03, K.mat.metal('#3a3c40')); s.box(0.12, 0.71, 0.3, 0.24, 0.73, 0.31, gold()); }
  const A = { flag: K.flagPole(s, x0 + 0.24, (y0 + y1) / 2, top - 0.06, 0.4) };
  if (v & 8) { s.box(0.26, 0.2, 0, 0.42, 0.34, 0.06, stone('#8f8a80')); s.ell(0.34, 0.27, 0.09, 0.06, 0.06, 0.05, K.mat.metal('#3a3c40')); A.smoke = [0.34, 0.27, 0.15]; }
  return A;
}

// ---------- gildehuis: koopmanshuis (odana) met opslagen ----------
// 1 een houten winkel met pannen, noren en goederen; 2 pleister op planken, een stenen voet en een opslag (kura);
// 3 een verdieping met latjesramen, een uithangbord en een kar; 4 een tweede opslag, brandmuurtjes (udatsu), een
// hijsbalk en wimpels; 5 gouden vissen, een gouden bord en brandende lantaarns.
function guild(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#c4b28c');
  const x0 = -0.92; const x1 = 0.3; const y0 = -0.92; const y1 = -0.22;
  const two = L >= 3;
  let zb; let top; let h1;
  if (!two) {
    h1 = 0.5;
    ({ top, zb } = hall(s, 2, x0, y0, x1, y1, h1, { along: 'x', kind: 'gable', rh: 0.42, f: 0.5, wall: L <= 1 ? 'wood' : undefined, zb: L >= 2 ? 0.07 : 0.04 }));
  } else {
    h1 = 0.42; zb = 0.08;
    kiso(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, zb);
    kabe(s, x0, y0, x1, y1, zb, h1, 0.75);
    s.hip(x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1, h1 - 0.01, 0.12, M.kawara(C.roof), 0);
    const u0 = x0 + 0.05; const u1 = x1 - 0.05; const v0 = y0 + 0.05; const v1 = y1 - 0.05; const h2 = h1 + 0.34;
    kabe(s, u0, v0, u1, v1, h1 + 0.05, h2, 0);
    for (const a of [-0.78, -0.48, -0.18, 0.06]) mado(s, 'y', v1, a, a + 0.16, h1 + 0.15, h1 + 0.25);
    mado(s, 'x', u1, -0.7, -0.5, h1 + 0.15, h1 + 0.25); mado(s, 'x', u1, -0.42, -0.26, h1 + 0.15, h1 + 0.25, false);
    mado(s, 'y', v0 - 0.012, -0.5, -0.3, h1 + 0.15, h1 + 0.25, false); mado(s, 'x', u0 - 0.012, -0.64, -0.48, h1 + 0.15, h1 + 0.25, false);
    top = jpRoof(s, u0, v0, u1, v1, h2, 0.36, roofOpts({ along: 'x', kind: 'irimoya', oh: 0.1, fish: L >= 5 }));
    if (L >= 4) for (const x of [x0 + 0.03, x1 - 0.03]) { // brandmuurtjes (udatsu) naast de bovenverdieping
      s.box(x - 0.022, y1 - 0.16, h1 - 0.02, x + 0.022, y1 + 0.02, h1 + 0.2, M.white(C.white, h1, h1 + 0.2));
      s.gable(x - 0.03, y1 - 0.18, x + 0.03, y1 + 0.04, h1 + 0.2, 0.04, 'y', M.kawara(C.roof), 0.015);
    }
  }
  // winkelpui: latjesvensters, noren boven de deur en een bord
  door(s, 'y', y1, -0.5, -0.32, zb, zb + 0.27, C.indigo);
  for (const a of [-0.84, -0.12]) s.win('y', y1, a, a + 0.26, zb + 0.04, zb + 0.26, M.bars('#3a2a1e'));
  s.win('y', y1 + 0.004, -0.86, -0.56, zb + 0.2, zb + 0.29, plain(C.indigo), 0.016);
  s.win('y', y1 + 0.004, -0.14, 0.16, zb + 0.2, zb + 0.29, plain('#5a2a22'), 0.016);
  mado(s, 'x', x1, -0.7, -0.5, zb + 0.12, zb + 0.24); mado(s, 'x', x0 - 0.012, -0.7, -0.5, zb + 0.12, zb + 0.24, false);
  mado(s, 'y', y0 - 0.012, -0.3, -0.1, zb + 0.12, zb + 0.24, false);
  if (L >= 2) { // uithangbord (kanban)
    const bz = two ? h1 + 0.03 : h1 - 0.16;
    s.box(-0.44, y1 + 0.02, bz, -0.08, y1 + 0.05, bz + 0.11, wood(C.dark));
    s.box(-0.42, y1 + 0.05, bz + 0.015, -0.1, y1 + 0.058, bz + 0.095, L >= 5 ? gold() : plain('#e8dcc0'));
  }
  // goederen op het erf
  tawara(s, -0.62, 0.12, 3); K.barrel(s, -0.85, 0.3); K.barrel(s, -0.74, 0.36); K.crate(s, 0.1, 0.16, 0.06); K.sacks(s, -0.1, 0.12);
  K.fig(s, -0.3, 0.4, { body: '#5a3a2a', hat: '#2a2a2a' }, 'walk', 1);
  if (L >= 2) { // opslag (kura) rechts achteraan
    kiso(s, 0.46, -0.94, 0.94, -0.48, 0.06);
    kuraWall(s, 0.48, -0.92, 0.92, -0.5, 0.06, 0.52);
    s.win('y', -0.5, 0.62, 0.78, 0.06, 0.32, K.mat.door('#3a3a3a'));
    s.win('x', 0.92, -0.76, -0.66, 0.38, 0.46, K.mat.door('#3a3a3a'));
    const kt = jpRoof(s, 0.48, -0.92, 0.92, -0.5, 0.52, 0.24, roofOpts({ along: 'x', kind: 'gable', oh: 0.05 }));
    if (L >= 5) goldEnds(s, [[0.54, -0.71], [0.86, -0.71]], kt - 0.02);
  }
  if (L >= 3) { K.cart(s, -0.2, 0.62, 'sacks'); K.fig(s, 0.3, 0.42, { body: '#2e4a5a', skin: 1, carry: L >= 5 ? 'gold' : undefined }); }
  if (L >= 4) { // tweede opslag vooraan rechts, hijsbalk en wimpels
    kiso(s, 0.5, -0.32, 0.94, 0.12, 0.06);
    kuraWall(s, 0.52, -0.3, 0.92, 0.1, 0.06, 0.46);
    s.win('x', 0.92, -0.18, -0.02, 0.06, 0.3, K.mat.door('#3a3a3a'));
    jpRoof(s, 0.52, -0.3, 0.92, 0.1, 0.46, 0.22, roofOpts({ along: 'y', kind: 'gable', oh: 0.05 }));
    K.hoist(s, 0.4, -0.4, 0.62, 'sack', 1);
    nobori(s, 0.42, 0.86, 0.62, C.indigo); nobori(s, 0.9, 0.5, 0.62, C.red, 'x');
  }
  yardWall(s, L, -0.95, -0.95, 0.95, 0.95, -0.55, -0.15);
  if (L >= 5) for (const x of [-0.72, 0.02]) toro(s, x, 0.78, 0.26, true);
  return { flag: K.flagPole(s, x0 + 0.2, (y0 + y1) / 2, top - 0.06, 0.4) };
}

// ---------- bouwloods ----------
// links achteraan de loods, rechts vooraan een tempel in aanbouw in de steigers.
// 1 een open loods met riet, palen voor de nieuwe hal en balken; 2 pannen op de loods, de hal met balken en een
// stelling van bamboe, stapels dakpannen en een hijsbalk; 3 een dichte werkplaats met gouden nok, het dak half gelegd,
// het nokfeest (gouden sier en witte vlaggetjes op de nok), wimpels en een vlag.
function lodge(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#b0976a');
  const x0 = -0.92; const x1 = -0.2; const y0 = -0.92; const y1 = -0.36; const h = 0.42;
  let top;
  if (L >= 3) {
    const r = hall(s, 3, x0, y0, x1, y1, h, { along: 'x', kind: 'irimoya', rh: 0.36, f: 0.5 });
    top = r.top;
    door(s, 'y', y1, -0.62, -0.44, r.zb, r.zb + 0.26, null);
    mado(s, 'y', y1, -0.36, -0.24, r.zb + 0.14, r.zb + 0.24); mado(s, 'x', x1, -0.72, -0.56, r.zb + 0.14, r.zb + 0.24);
    mado(s, 'y', y0 - 0.012, -0.6, -0.44, r.zb + 0.14, r.zb + 0.24, false); mado(s, 'x', x0 - 0.012, -0.72, -0.56, r.zb + 0.14, r.zb + 0.24, false);
    goldEnds(s, [[x0 + 0.1, (y0 + y1) / 2], [x1 - 0.1, (y0 + y1) / 2]], top - 0.01);
  } else {
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, y1]]) s.box(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, h, wood(C.dark));
    s.box(x0, y0 - 0.02, 0, x1, y0 + 0.01, L >= 2 ? h : h * 0.5, L >= 2 ? M.clap(C.dark, 0) : wood('#5a4030'));
    if (L >= 2) s.box(x0 - 0.02, y0, 0, x0 + 0.01, y1, h, M.clap(C.dark, 0));
    s.box(x0 - 0.02, y0 - 0.02, h - 0.03, x1 + 0.02, y1 + 0.02, h, wood(C.dark));
    top = L <= 1
      ? jpRoof(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, h, 0.26, { along: 'x', kind: 'gable', oh: 0.06, m: thatch(), ridge: wood(C.dark), flare: 0.2 })
      : jpRoof(s, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, h, 0.28, roofOpts({ along: 'x', kind: 'gable', oh: 0.06 }));
    K.logPile(s, -0.56, -0.66, 3);
  }
  // voorraad: balken, planken, steenblokken en dakpannen
  K.logPile(s, 0.0, -0.78, 3); K.planks(s, 0.5, -0.78, 3 + L);
  K.blocks(s, -0.8, -0.05, 2 + L * 2);
  if (L >= 2) for (const [x, y, n] of [[-0.48, -0.08, 3], [-0.32, -0.08, 2], [-0.48, 0.06, 2]]) s.box(x - 0.06, y - 0.05, 0, x + 0.06, y + 0.05, 0.03 * n, M.kawara(C.roof));
  // de hal in aanbouw
  const fx0 = 0.16; const fx1 = 0.84; const fy0 = 0.08; const fy1 = 0.68;
  const nw = wood('#b8925e');
  kiso(s, fx0 - 0.04, fy0 - 0.04, fx1 + 0.04, fy1 + 0.04, 0.07);
  const ph = L <= 1 ? 0.3 : 0.5;
  for (const x of [fx0, (fx0 + fx1) / 2, fx1]) for (const y of [fy0, fy1]) s.box(x - 0.025, y - 0.025, 0.07, x + 0.025, y + 0.025, ph, nw);
  if (L <= 1) s.box(fx0, fy1 - 0.025, ph - 0.03, (fx0 + fx1) / 2, fy1 + 0.025, ph, nw);
  else {
    for (const y of [fy0, fy1]) s.box(fx0 - 0.04, y - 0.03, ph - 0.04, fx1 + 0.04, y + 0.03, ph, nw);
    for (const x of [fx0, fx1]) s.box(x - 0.03, fy0, ph - 0.04, x + 0.03, fy1, ph, nw);
    // stelling van bamboe vooraan en rechts
    const bam = plain('#c9b06a');
    for (const [x, y] of [[fx0 - 0.08, fy1 + 0.09], [(fx0 + fx1) / 2, fy1 + 0.09], [fx1 + 0.09, fy1 + 0.09], [fx1 + 0.09, fy0 - 0.06]]) s.cyl(x, y, 0.01, 0, ph + 0.3, bam);
    for (const z of [0.28, ph + 0.02]) { s.box(fx0 - 0.1, fy1 + 0.06, z, fx1 + 0.11, fy1 + 0.12, z + 0.015, wood('#a8875a')); s.box(fx1 + 0.06, fy0 - 0.08, z, fx1 + 0.12, fy1 + 0.12, z + 0.015, wood('#a8875a')); }
    K.hoist(s, -0.06, 0.62, 0.86, 'crate', 1);
  }
  if (L >= 3) { // het dak: half met pannen, de rest nog kale latten; nokfeest
    const mx = (fx0 + fx1) / 2;
    s.gable(fx0 - 0.02, fy0 - 0.02, mx, fy1 + 0.02, ph, 0.28, 'x', M.kawara(C.roof), 0.06);
    s.gable(mx, fy0 - 0.02, fx1 + 0.02, fy1 + 0.02, ph, 0.28, 'x', wood('#c9a26a'), 0.06);
    const rz = ph + 0.28 + 0.06 * 0.28 / ((fy1 - fy0) / 2 + 0.08);
    s.box(fx0 - 0.04, (fy0 + fy1) / 2 - 0.02, rz - 0.03, fx1 + 0.04, (fy0 + fy1) / 2 + 0.02, rz + 0.01, nw);
    s.ell(mx, (fy0 + fy1) / 2, rz + 0.04, 0.025, 0.025, 0.04, gold());
    for (const x of [fx0 + 0.04, fx1 - 0.04]) { s.cyl(x, (fy0 + fy1) / 2, 0.006, rz, rz + 0.2, wood(C.dark)); s.box(x + 0.006, (fy0 + fy1) / 2 - 0.003, rz + 0.1, x + 0.07, (fy0 + fy1) / 2 + 0.003, rz + 0.19, plain('#f4f0e6')); }
    nobori(s, -0.1, 0.88, 0.62); nobori(s, 0.92, 0.88, 0.62, C.red, 'x');
  }
  // werkers
  K.fig(s, 0.5, 0.86, { body: '#5a4a3a', hat: '#c9b48a', weapon: 'tool', tool: 'hammer' }, 'work', 2);
  if (L >= 2) K.fig(s, -0.45, 0.4, { body: '#3a4a5a', hat: '#c9b48a', weapon: 'tool', tool: 'pick' }, 'work', 5);
  if (L >= 3) K.fig(s, 0.0, 0.25, { body: '#6a5a3a', carry: 'wood' }, 'walk', 3);
  yardWall(s, L >= 3 ? 3 : 1, -0.95, -0.95, 0.95, 0.95, -0.72, -0.36);
  return L >= 3 ? { flag: K.flagPole(s, x0 + 0.1, y0 + 0.1, top - 0.12, 0.4) } : {};
}

// vijver: een rand van stenen en water (K.water verstopt het water onder zijn rand)
function pond(s, x0, y0, x1, y1, w = 0.035) {
  const m = stone('#8f8a80');
  s.box(x0, y0, 0, x1, y0 + w, 0.04, m); s.box(x0, y1 - w, 0, x1, y1, 0.04, m);
  s.box(x0, y0 + w, 0, x0 + w, y1 - w, 0.04, m); s.box(x1 - w, y0 + w, 0, x1, y1 - w, 0.04, m);
  s.box(x0 + w, y0 + w, 0, x1 - w, y1 - w, 0.025, { k: 'water' });
}
// ---------- adelshof: residentie van een edele (shinden/shoin) ----------
// 1 een lage hal met een groot irimoya-dak, een droge tuin en een witte erfmuur met poort; 2 een tweede vleugel met een
// gang, een vijver met een rode brug en karpers, een wacht; 3 het gouden paviljoen (kinkaku) aan de vijver, gouden
// vissen, een poort met een gebogen dakje (karahafu) en goud, brandende lantaarns.
function court(s, st, L) {
  yard(s, -0.98, -0.98, 0.98, 0.98, '#ddd5c2');
  K.paving(s, -0.56, -0.2, -0.2, 0.97, '#bdb4a2');
  const x0 = -0.92; const x1 = 0.18; const y0 = -0.92; const y1 = -0.28; const h = 0.48;
  const { top, zb } = hall(s, L + 2, x0, y0, x1, y1, h, { along: 'x', rh: 0.56, f: 0.18, oh: 0.14, fish: L >= 3 });
  // veranda met leuning rondom voor en rechts
  s.box(x0 - 0.02, y1, zb - 0.02, x1 + 0.1, y1 + 0.12, zb, wood('#6b4a30'));
  s.box(x1, y0 + 0.06, zb - 0.02, x1 + 0.1, y1, zb, wood('#6b4a30'));
  s.box(x0 - 0.02, y1 + 0.1, zb + 0.1, -0.56, y1 + 0.12, zb + 0.12, wood(C.red)); s.box(-0.2, y1 + 0.1, zb + 0.1, x1 + 0.1, y1 + 0.12, zb + 0.12, wood(C.red));
  s.box(x1 + 0.08, y0 + 0.06, zb + 0.1, x1 + 0.1, y1 + 0.12, zb + 0.12, wood(C.red));
  for (const a of [-0.88, -0.2]) shoji(s, 'y', y1, a, a + 0.32, zb + 0.04, h - 0.05);
  door(s, 'y', y1, -0.48, -0.28, zb, zb + 0.3, '#4a2a5a');
  shoji(s, 'x', x1, -0.86, -0.36, zb + 0.04, h - 0.05);
  mado(s, 'y', y0 - 0.012, -0.5, -0.3, zb + 0.14, zb + 0.26, false); mado(s, 'x', x0 - 0.012, -0.7, -0.5, zb + 0.14, zb + 0.26, false);
  s.box(-0.5, y1 + 0.12, 0, -0.26, y1 + 0.24, zb * 0.5, wood('#6b4a30')); // trapje
  K.fig(s, -0.38, 0.02, { body: '#5a2a5a', look: 'noble' });
  const A = {};
  if (L >= 2) { // tweede vleugel rechts achteraan met een gang
    const r = hall(s, L + 1, 0.42, -0.92, 0.92, -0.46, 0.4, { along: 'y', kind: 'irimoya', rh: 0.36, f: 0.18 });
    shoji(s, 'y', -0.46, 0.5, 0.84, r.zb + 0.04, 0.35); shoji(s, 'x', 0.92, -0.84, -0.54, r.zb + 0.04, 0.35);
    s.box(x1 + 0.1, -0.74, 0.04, 0.42, -0.62, 0.3, M.white(C.white, 0.04, 0.3));
    s.gable(x1 + 0.08, -0.78, 0.44, -0.58, 0.3, 0.07, 'x', M.kawara(C.roof), 0.02);
    // vijver met een rode brug, een eilandje en karpers
    pond(s, -0.14, 0.22, 0.58, 0.8);
    s.ell(0.1, 0.51, 0.0, 0.06, 0.33, 0.1, wood(C.red), 0);
    s.ell(0.38, 0.62, 0.03, 0.09, 0.08, 0.04, stone('#8f8a80'));
    for (const [x, y, c] of [[0.3, 0.36, '#ff8a2a'], [-0.04, 0.66, '#f4f0e6'], [0.44, 0.44, '#ff8a2a']]) s.ell(x, y, 0.037, 0.035, 0.014, 0.006, plain(c));
    K.fig(s, -0.66, 0.82, { body: '#2a2a32', leg: '#2a2a32', look: 'samurai', armor: L >= 3, team: C.red });
  } else { // droge tuin: stenen in geharkt grind
    for (const [x, y, r] of [[0.2, 0.4, 0.08], [0.34, 0.5, 0.05], [0.02, 0.62, 0.06]]) s.ell(x, y, 0.0, r, r * 0.8, r * 0.7, stone('#8f8a80'), 0);
  }
  pine(s, 0.75, -0.25, 0.1);
  yardWall(s, L + 2, -0.95, -0.95, 0.95, 0.95, -0.56, -0.2);
  if (L >= 3) {
    // karahafu: een gebogen dakje boven de poort, met goud
    s.hcyl('x', 0.95, 0.36, 0.07, -0.62, -0.14, M.kawara(C.roof));
    s.ell(-0.38, 0.95, 0.44, 0.03, 0.03, 0.03, gold());
    // gouden paviljoen (kinkaku)
    const kx = 0.74; const ky = 0.44;
    s.box(kx - 0.16, ky - 0.16, 0, kx + 0.16, ky + 0.16, 0.05, stone());
    s.box(kx - 0.12, ky - 0.12, 0.05, kx + 0.12, ky + 0.12, 0.2, M.white('#efe6d0', 0.05, 0.2));
    s.hip(kx - 0.18, ky - 0.18, kx + 0.18, ky + 0.18, 0.19, 0.05, M.kawara('#3e3a36'), 0);
    s.box(kx - 0.11, ky - 0.11, 0.22, kx + 0.11, ky + 0.11, 0.36, gold());
    s.hip(kx - 0.17, ky - 0.17, kx + 0.17, ky + 0.17, 0.35, 0.05, M.kawara('#3e3a36'), 0);
    s.box(kx - 0.08, ky - 0.08, 0.38, kx + 0.08, ky + 0.08, 0.5, gold());
    s.hip(kx - 0.14, ky - 0.14, kx + 0.14, ky + 0.14, 0.49, 0.12, M.kawara('#3e3a36'), 0);
    s.ell(kx, ky, 0.64, 0.02, 0.03, 0.035, gold());
    for (const x of [-0.66, -0.1]) toro(s, x, 0.3, 0.26, true);
    A.glow = [-0.1, 0.3, 0.2];
    K.fig(s, -0.1, 0.82, { body: '#2a2a32', leg: '#2a2a32', look: 'samurai', armor: true, team: C.red });
  } else toro(s, 0.5, -0.1, 0.26);
  A.flag = K.flagPole(s, x0 + 0.24, (y0 + y1) / 2, top - 0.08, 0.4);
  return A;
}

// ---------- kathedraal: grote Boeddhahal (daibutsuden), ontworpen op -1..1 ----------
// 1 de hal met een groot schilddak op een stenen terras, een lemen omheining met een poort en een wierookvat;
// 2 een tweede dakrand (mokoshi) rond de hal, een overdekte omgang (kairo), een poortgebouw met twee lagen, een
// bronzen lantaarn en dennen; 3 gouden staartvissen (shibi) op de nok, een gebogen gevel (karahafu) met het venster
// waarachter de Boeddha zit (brandt 's nachts), twee pagodes en gouden nokken.
function smallPagoda(s, x, y, tiers, b, g) {
  s.box(x - b - 0.04, y - b - 0.04, 0, x + b + 0.04, y + b + 0.04, 0.05, stone('#bdb7aa'));
  let z = 0.05;
  for (let k = 0; k < tiers; k++) {
    const bb = b * (1 - k * 0.12); const hh = k === 0 ? 0.14 : 0.1;
    s.box(x - bb, y - bb, z, x + bb, y + bb, z + hh, k === 0 ? wood(C.red) : M.white(C.white, z, z + hh));
    s.hip(x - bb - 0.07, y - bb - 0.07, x + bb + 0.07, y + bb + 0.07, z + hh - 0.005, 0.07, M.kawara(C.roof), 0);
    z += hh + 0.035;
  }
  const sm = g ? gold() : K.mat.metal('#4d4f54');
  s.cyl(x, y, 0.012, z - 0.04, z + 0.22, sm);
  for (const dz of [0.04, 0.09, 0.14]) s.cyl(x, y, 0.03, z + dz, z + dz + 0.012, sm);
}
function cathedral(s, st, L) {
  K.paving(s, -0.99, -0.99, 0.99, 0.99, '#cdc7b8', 0.012);
  // omgang (kairo); vooraan onderbroken door de poort
  const kd = L >= 2 ? 0.12 : 0.05; const kh = L >= 2 ? 0.24 : 0.18; const E = 0.95; const G = 0.22;
  const seg = (a0, b0, a1, b1, along) => {
    if (L >= 2) s.box(a0, b0, 0, a1, b1, 0.06, M.clap(C.dark, 0));
    s.box(a0, b0, L >= 2 ? 0.06 : 0, a1, b1, kh, M.white(C.white, 0, kh));
    s.gable(a0, b0, a1, b1, kh, L >= 2 ? 0.08 : 0.05, along, M.kawara(C.roof), L >= 2 ? 0.05 : 0.025);
  };
  seg(-E, -E, E, -E + kd, 'x'); seg(-E, -E + kd, -E + kd, E, 'y'); seg(E - kd, -E + kd, E, E, 'y');
  seg(-E + kd, E - kd, -G, E, 'x'); seg(G, E - kd, E - kd, E, 'x');
  // poort (chumon)
  const gy0 = E - 0.16; const gy1 = E + 0.03;
  for (const x of [-G + 0.02, G - 0.02]) s.box(x - 0.03, gy0, 0, x + 0.03, gy1, L >= 2 ? 0.3 : 0.28, wood(C.red));
  s.box(-G, gy0, 0.26, G, gy1, 0.31, wood(C.red));
  if (L >= 2) {
    s.hip(-G - 0.08, gy0 - 0.07, G + 0.08, gy1 + 0.07, 0.3, 0.08, M.kawara(C.roof), 0);
    kabe(s, -G + 0.05, gy0 + 0.03, G - 0.05, gy1 - 0.03, 0.36, 0.5, 0);
    const gt = jpRoof(s, -G + 0.05, gy0 + 0.03, G - 0.05, gy1 - 0.03, 0.5, 0.2, roofOpts({ along: 'x', kind: 'irimoya', oh: 0.08 }));
    if (L >= 3) goldEnds(s, [[-G + 0.12, (gy0 + gy1) / 2], [G - 0.12, (gy0 + gy1) / 2]], gt - 0.01);
  } else s.gable(-G - 0.06, gy0 - 0.06, G + 0.06, gy1 + 0.06, 0.31, 0.12, 'x', M.kawara(C.roof), 0.04);
  // de hal op een stenen terras
  const x0 = -0.56; const x1 = 0.56; const y0 = -0.72; const y1 = 0.08;
  const sm = { k: 'stone', c: K.rgb('#c9c4b7'), row: 0.05, bw: 0.12 };
  s.box(x0 - 0.12, y0 - 0.12, 0, x1 + 0.12, y1 + 0.12, 0.05, sm);
  if (L >= 2) s.box(x0 - 0.06, y0 - 0.06, 0.05, x1 + 0.06, y1 + 0.06, 0.09, sm);
  const zp = L >= 2 ? 0.09 : 0.05;
  s.box(-0.2, y1 + 0.06, 0, 0.2, y1 + 0.2, zp * 0.5, sm); // trap
  let top; let A;
  if (L <= 1) {
    kabe(s, x0, y0, x1, y1, zp, 0.5, 0.0);
    for (const a of [-0.36, -0.1, 0.16]) s.win('y', y1, a, a + 0.2, zp, zp + 0.3, K.mat.door('#3a2418'));
    for (const a of [-0.5, -0.2]) mado(s, 'x', x1, a, a + 0.16, 0.24, 0.36);
    mado(s, 'y', y0 - 0.012, -0.1, 0.1, 0.24, 0.36, false); mado(s, 'x', x0 - 0.012, -0.4, -0.2, 0.24, 0.36, false);
    top = jpRoof(s, x0, y0, x1, y1, 0.5, 0.48, roofOpts({ along: 'x', kind: 'hip', oh: 0.16 }));
    // wierookvat
    s.cyl(0, 0.42, 0.07, 0, 0.06, stone('#8f8a80')); s.ell(0, 0.42, 0.1, 0.08, 0.08, 0.05, K.mat.metal('#5a4a32'));
    A = { glow: [0, 0.42, 0.14] };
  } else {
    // benedenverdieping met een eigen dakrand (mokoshi)
    kabe(s, x0, y0, x1, y1, zp, 0.36, 0.0);
    for (const a of [-0.44, -0.1, 0.24]) s.win('y', y1, a, a + 0.2, zp, zp + 0.24, K.mat.door('#3a2418'));
    for (const a of [-0.58, -0.32, -0.06]) mado(s, 'x', x1, a, a + 0.16, 0.18, 0.28);
    mado(s, 'y', y0 - 0.012, -0.1, 0.1, 0.18, 0.28, false); mado(s, 'x', x0 - 0.012, -0.4, -0.2, 0.18, 0.28, false);
    s.hip(x0 - 0.15, y0 - 0.15, x1 + 0.15, y1 + 0.15, 0.35, 0.13, M.kawara(C.roof), 0);
    s.box(x0 - 0.15, y0 - 0.15, 0.33, x1 + 0.15, y1 + 0.15, 0.355, plain('#2a2c30'));
    // bovenverdieping en het grote schilddak (yosemune)
    const u0 = x0 + 0.08; const u1 = x1 - 0.08; const v0 = y0 + 0.08; const v1 = y1 - 0.08;
    kabe(s, u0, v0, u1, v1, 0.44, 0.74, 0.0);
    for (const a of [-0.4, 0.22]) mado(s, 'y', v1, a, a + 0.18, 0.54, 0.66);
    for (const a of [-0.5, -0.18]) mado(s, 'x', u1, a, a + 0.16, 0.54, 0.66);
    mado(s, 'y', v0 - 0.012, -0.1, 0.1, 0.54, 0.66, false); mado(s, 'x', u0 - 0.012, -0.4, -0.2, 0.54, 0.66, false);
    top = jpRoof(s, u0, v0, u1, v1, 0.74, 0.5, roofOpts({ along: 'x', kind: 'hip', oh: 0.18, flare: 0.3 }));
    // staartvissen (shibi) op de nokuiteinden
    const ins = Math.min(u1 - u0, v1 - v0) * 0.06;
    for (const x of [u0 + ins + 0.04, u1 - ins - 0.04]) s.ell(x, (v0 + v1) / 2, top + 0.02, 0.03, 0.045, 0.07, L >= 3 ? gold() : plain('#2e3238'));
    // bronzen lantaarn voor de hal
    s.cyl(0, 0.46, 0.05, 0, 0.05, stone('#a8a398'));
    s.cyl(0, 0.46, 0.018, 0.05, 0.22, K.mat.metal('#5a4a32'));
    s.cyl(0, 0.46, 0.045, 0.22, 0.32, L >= 3 ? plain('#ffd27a') : K.mat.metal('#6b5a3a'));
    s.hip(-0.065, 0.395, 0.065, 0.525, 0.32, 0.07, K.mat.metal('#4a3e2a'), 0);
    s.ell(0, 0.46, 0.41, 0.018, 0.018, 0.025, L >= 3 ? gold() : K.mat.metal('#4a3e2a'));
    A = { glow: [0, 0.46, 0.27] };
    for (const [x, y] of [[-0.78, -0.72], [0.78, -0.72], [-0.74, 0.2], [0.74, 0.2]]) pine(s, x, y, 0.08);
    if (L >= 3) {
      // gebogen gevel (karahafu) boven de ingang, met het venster van de Boeddha erboven
      s.hcyl('x', y1 + 0.13, 0.36, 0.09, -0.2, 0.2, M.kawara(C.roof));
      s.box(-0.2, y1 + 0.06, 0.3, 0.2, y1 + 0.2, 0.36, wood(C.dark));
      s.win('y', v1, -0.12, 0.12, 0.46, 0.66);
      s.ell(0, v1 + 0.004, 0.58, 0.06, 0.01, 0.07, gold());
      for (const x of [-0.12, 0.12]) s.ell(x, y1 + 0.2, 0.36, 0.02, 0.02, 0.025, gold());
      smallPagoda(s, -0.64, 0.56, 3, 0.1, true); smallPagoda(s, 0.64, 0.56, 3, 0.1, true);
      A.glow = [0, v1 + 0.02, 0.56];
    }
  }
  K.fig(s, 0.3, 0.38, { body: '#2a2624', hat: '#c9b48a' }, 'walk', 4);
  if (L >= 2) K.fig(s, -0.3, 0.5, { body: '#8a5a2a' });
  return A;
}


// ---------- nog twee soorten huizen ----------
function crownOf(s, x, y, z, r, pal, seed = 3, flat = 0.75) { let q = seed * 977 % 9973; tuftOf(s, x, y, z, r, r * flat, pal, () => { q = (q * 1103 + 337) % 9973; return q / 9973; }, 10); }
// rode esdoorn (momiji)
function maple(s, x, y, k = 1) { s.cap([x, y, 0], [x + 0.015 * k, y, 0.16 * k], 0.012 * k, { k: 'bark', c: K.rgb('#5a4436') }); for (const [dx, dy, dz] of [[0.07, 0.03, 0.22], [-0.06, 0.03, 0.23], [0.01, -0.06, 0.25]]) s.cap([x + 0.01 * k, y, 0.13 * k], [x + dx * k, y + dy * k, dz * k], 0.007 * k, { k: 'bark', c: K.rgb('#5a4436') }); const p = ['#7a1f14', '#c23a22', '#e8703a']; for (const [dx, dy, dz, r] of [[0, 0, 0.32, 0.09], [0.08, 0.03, 0.25, 0.07], [-0.07, 0.03, 0.26, 0.07], [0.01, -0.07, 0.27, 0.07]]) crownOf(s, x + dx * k, y + dy * k, dz * k, r * k, p, Math.round((x + dx) * 50 + 90)); }
// papieren schuifwanden rondom een kamer, tussen donkere stijlen
function paperRoom(s, x0, y0, x1, y1, z0, z1) { s.box(x0, y0, z0, x1, y1, z1, K.mat.plaster('#f0e8d4', z0, z1, { grid: true })); for (const [f, c, a0, a1] of [['+y', y1, x0, x1], ['+x', x1, y0, y1], ['-y', y0, x0, x1], ['-x', x0, y0, y1]]) { const n = Math.max(1, Math.round((a1 - a0) / 0.16)); const w = (a1 - a0) / n; for (let i = 0; i < n; i++) pane(s, f, c, a0 + i * w + 0.012, a0 + (i + 1) * w - 0.012, z0 + 0.03, z1 - 0.05, { k: 'win', lat: 1, frame: K.rgb('#3a2c22') }, 0.006); } for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) s.box(x - 0.014, y - 0.014, z0, x + 0.014, y + 0.014, z1, wood(C.dark)); s.box(x0 - 0.01, y0 - 0.01, z1 - 0.03, x1 + 0.01, y1 + 0.01, z1, wood(C.dark)); }
// Soort 1: van een kuilwoning met riet tot op de grond tot een gassho-zukuri: een steil, handen-in-gebed rieten dak met zolders;
// 4 een voorraadhuis; 5 een esdoorn, een gouden nokband en een lantaarn.
function gassho(s, L) {
  const A = {}; const g = L >= 5; yard(s, -0.46, -0.46, 0.46, 0.46); const th = { ...thatch(), side: wood('#5f4632') };
  if (L === 1) { s.cyl(-0.02, -0.04, 0.38, 0, 0.03, { k: 'dirt', c: K.rgb('#8a7148') }); s.cone(-0.02, -0.04, 0.36, 0, 0.46, { ...thatch(), rd: 1 }); s.gable(-0.14, -0.04, 0.1, 0.32, 0.12, 0.13, 'y', th, 0.05); for (const x of [-0.12, 0.08]) s.box(x - 0.012, 0.29, 0, x + 0.012, 0.315, 0.14, wood()); pane(s, '+y', 0.28, -0.1, 0.06, 0, 0.14, plain('#241a14'), 0.02); for (const d of [-0.05, 0.05]) s.cap([-0.02 + d, -0.04, 0.4], [-0.02 - d * 1.5, -0.04, 0.55], 0.012, wood(C.brown)); s.cap([-0.13, -0.04, 0.455], [0.09, -0.04, 0.455], 0.03, thatch()); K.logPile(s, 0.3, 0.3, 2); tawara(s, -0.42, 0.24, 2); A.smoke = [-0.02, -0.04, 0.54]; return A; }
  const w = [0, 0, 0.25, 0.28, 0.28, 0.29][L]; const cx = L >= 4 ? -0.12 : -0.04; const y0 = -0.4; const y1 = L === 2 ? 0.14 : 0.18; const z1 = L === 2 ? 0.2 : 0.22; const rh = [0, 0, 0.52, 0.64, 0.68, 0.72][L]; kiso(s, cx - w - 0.03, y0 - 0.03, cx + w + 0.03, y1 + 0.03, 0.04, C.stoneD); s.box(cx - w, y0, 0.04, cx + w, y1, z1, wood('#5a4231')); for (const y of [y0, y1]) for (const x of [-w, -w * 0.33, w * 0.33, w]) s.box(cx + x - 0.012, y - 0.012, 0.04, cx + x + 0.012, y + 0.012, z1, wood(C.dark));
  s.gable(cx - w, y0, cx + w, y1, z1 - 0.02, rh, 'y', th, 0.085); // steil dak, de nok loopt van voor naar achter
  // gevels: vloerbalken en papieren raampjes op elke zolder
  const zt = z1 - 0.02 + rh; const hw = (z) => (w + 0.085) * (1 - (z - z1 + 0.02) / rh); const nz = L === 2 ? 1 : L === 3 ? 2 : 3; for (const [f, c] of [['+y', y1 + 0.051], ['-y', y0 - 0.051]]) { for (let i = 0; i < nz; i++) { const z = z1 + 0.035 + i * (rh * 0.26); const q = hw(z) - 0.05; pane(s, f, c, cx - q, cx + q, z - 0.022, z - 0.008, wood(C.dark), 0.012); const n = Math.max(1, Math.floor((q * 2 - 0.02) / 0.1)); for (let j = 0; j < n; j++) { const a = cx + (j - (n - 1) / 2) * 0.1; if (Math.abs(a - cx) + 0.045 < hw(z + 0.1)) pane(s, f, c, a - 0.036, a + 0.036, z, z + 0.085, { k: 'win', lat: 1, frame: K.rgb('#3a2c22') }, 0.012); } } }
  for (const sg of [-1, 1]) for (const y of [y0 - 0.052, y1 + 0.052]) s.cap([cx + sg * (w + 0.075), y, z1 - 0.01], [cx - sg * 0.03, y, zt + 0.045], 0.014, wood(C.brown)); s.cap([cx, y0 - 0.08, zt + 0.0], [cx, y1 + 0.08, zt + 0.0], 0.036, thatch()); for (let i = 0; i < 6; i++) { const y = y0 - 0.02 + i * ((y1 - y0 + 0.04) / 5); s.hcyl('x', y, zt + 0.03, 0.011, cx - 0.055, cx + 0.055, wood(C.brown)); } if (g) for (const y of [y0 - 0.085, y1 + 0.085]) s.ell(cx, y, zt, 0.03, 0.012, 0.03, gold());
  door(s, 'y', y1, cx - 0.06, cx + 0.06, 0.04, 0.18, L >= 3 ? C.indigo : null); for (const [f, c] of [['+x', cx + w], ['-x', cx - w]]) for (const a of [-0.26, 0.0]) pane(s, f, c, a - 0.05, a + 0.05, 0.09, 0.16, 'win'); if (L >= 3) { s.box(cx - w, y1, 0.03, cx + w, y1 + 0.1, 0.045, wood('#7a5a3e')); }
  A.smoke = [cx, -0.14, zt + 0.02]; if (L >= 4) { const a0 = cx + w + 0.09; kiso(s, a0 - 0.01, -0.4, 0.47, -0.1, 0.05); kuraWall(s, a0, -0.39, 0.46, -0.11, 0.05, 0.34); pane(s, '+y', -0.11, a0 + 0.06, a0 + 0.15, 0.05, 0.22, K.mat.door('#3a3a3a')); mado(s, 'x', 0.46, -0.3, -0.2, 0.2, 0.27); jpRoof(s, a0 - 0.01, -0.4, 0.47, -0.1, 0.34, 0.15, roofOpts({ along: 'y', kind: 'gable', oh: 0.035 })); }
  tawara(s, 0.28, 0.08, 3); K.logPile(s, -0.32, 0.36, L >= 3 ? 3 : 2); if (L >= 3) { for (const [x, h] of [[0.2, 0.28], [0.44, 0.28]]) s.cyl(x, 0.34, 0.01, 0, h, wood(C.brown)); s.cap([0.18, 0.34, 0.27], [0.46, 0.34, 0.27], 0.008, wood(C.brown)); for (let i = 0; i < 8; i++) s.rcone([0.21 + i * 0.032, 0.345, 0.265], [0.21 + i * 0.032, 0.35, 0.17], 0.014, 0.006, plain(i % 3 ? '#d9732a' : '#c9a84a')); } if (g) { maple(s, -0.38, 0.12, 0.95); toro(s, 0.1, 0.4, 0.25, true); A.glow = [cx, y1 + 0.085, zt]; } else if (L === 2) K.barrel(s, 0.36, 0.3); return A;
}
// Soort 2: van een huisje op palen tot een theehuis in een tuin: papieren wanden, een veranda, een vijver met een rode brug;
// 4 een verdieping om naar de maan te kijken; 5 het gouden paviljoen.
function teaHouse(s, L) {
  const A = {}; const g = L >= 5; s.box(-0.47, -0.47, 0, 0.47, 0.47, 0.012, { k: 'dirt', c: K.rgb(L >= 3 ? '#d6cdb4' : '#b9a27a') });
  if (L === 1) { for (const x of [-0.26, 0.0, 0.26]) for (const y of [-0.24, 0.12]) { s.cyl(x, y, 0.02, 0, 0.2, { k: 'bark', c: K.rgb('#6b5038') }); s.cyl(x, y, 0.04, 0.15, 0.165, wood('#8a6a48')); } s.box(-0.32, -0.3, 0.17, 0.32, 0.18, 0.2, wood('#8a6a48')); s.box(-0.28, -0.26, 0.2, 0.28, 0.1, 0.42, wood('#6b4f38')); door(s, 'y', 0.1, -0.06, 0.06, 0.2, 0.36, null); mado(s, 'x', 0.28, -0.12, 0.0, 0.28, 0.36); mado(s, 'y', -0.272, -0.06, 0.06, 0.28, 0.36, false); mado(s, 'x', -0.292, -0.12, 0.0, 0.28, 0.36, false); const t = 0.72; s.gable(-0.3, -0.28, 0.3, 0.12, 0.41, 0.31, 'x', { ...thatch(), side: wood('#6b4f38') }, 0.09); for (const x of [-0.35, 0.35]) for (const sg of [-1, 1]) s.cap([x, -0.08 + sg * 0.27, 0.42], [x, -0.08 - sg * 0.06, 0.79], 0.012, wood(C.brown)); for (const x of [-0.18, 0, 0.18]) s.hcyl('y', x, t + 0.01, 0.014, -0.15, -0.01, wood(C.brown)); for (let i = 0; i < 4; i++) s.box(-0.05, 0.2 + i * 0.05, 0, 0.05, 0.25 + i * 0.05, 0.16 - i * 0.045, wood('#8a6a48')); tawara(s, -0.4, 0.3, 3); K.barrel(s, 0.36, 0.3); A.smoke = [0.1, -0.08, t]; return A; }
  const x0 = -0.38; const x1 = L === 2 ? 0.14 : 0.18; const y0 = -0.38; const y1 = 0.06; const zf = 0.09; const h = zf + 0.26; for (const x of [x0, (x0 + x1) / 2, x1]) for (const y of [y0, y1, y1 + 0.09]) s.cyl(x, y, 0.016, 0, zf, stone(C.stoneD)); s.box(x0 - 0.03, y0 - 0.03, zf - 0.022, x1 + 0.1, y1 + 0.11, zf, wood('#a07c54')); paperRoom(s, x0, y0, x1, y1, zf, h); for (const x of [x0 + 0.01, (x0 + x1) / 2, x1 + 0.07]) s.box(x - 0.01, y1 + 0.08, zf, x + 0.01, y1 + 0.1, h, wood(C.brown)); s.box(x1 + 0.06, y0, zf, x1 + 0.08, y0 + 0.02, h, wood(C.brown)); const bark = { k: 'shake', c: K.rgb('#6a5646'), w: 0.35, rh: 0.026, tw: 0.03 }; // dak van cipresschors
  let top; if (L < 4) top = jpRoof(s, x0, y0, x1 + 0.07, y1 + 0.09, h, 0.3, { along: 'x', kind: 'irimoya', oh: 0.09, m: L === 2 ? thatch() : bark, ridge: L === 2 ? wood(C.brown) : plain(C.ridge), flare: 0.3 });
  else { jpRoof(s, x0, y0, x1 + 0.07, y1 + 0.09, h, 0.17, { along: 'x', kind: 'hip', oh: 0.09, m: bark, ridge: plain(C.ridge), flare: 0.4 }); const q0 = x0 + 0.09; const q1 = x1 - 0.02; const r0 = y0 + 0.08; const r1 = y1 - 0.02; const z = h + 0.12; const z2 = z + 0.22; if (g) { s.box(q0, r0, z, q1, r1, z2, { k: 'gold', c: K.rgb('#e0b040') }); for (const [f, c, a, b] of [['+y', r1, q0, q1], ['-y', r0, q0, q1], ['+x', q1, r0, r1], ['-x', q0, r0, r1]]) for (const t of [0.28, 0.72]) { const m = a + (b - a) * t; pane(s, f, c, m - 0.05, m + 0.05, z + 0.05, z2 - 0.05, { k: 'win', lat: 1, frame: K.rgb('#c9962e') }, 0.01); } } else paperRoom(s, q0, r0, q1, r1, z, z2); s.box(q0 - 0.05, r0 - 0.05, z - 0.012, q1 + 0.05, r1 + 0.05, z + 0.004, wood(C.dark)); for (const [a, b, c, d] of [[q0 - 0.05, r1 + 0.04, q1 + 0.05, r1 + 0.05], [q1 + 0.04, r0 - 0.05, q1 + 0.05, r1 + 0.05], [q0 - 0.05, r0 - 0.05, q1 + 0.05, r0 - 0.04], [q0 - 0.05, r0 - 0.05, q0 - 0.04, r1 + 0.05]]) s.box(a, b, z + 0.05, c, d, z + 0.062, g ? gold() : plain(C.red)); top = jpRoof(s, q0, r0, q1, r1, z2, 0.26, { along: 'x', kind: g ? 'hip' : 'irimoya', oh: 0.1, m: bark, ridge: plain(C.ridge), flare: 0.35 }); if (g) { const cx = (q0 + q1) / 2; const cy = (r0 + r1) / 2; s.cyl(cx, cy, 0.006, top - 0.02, top + 0.04, gold()); s.ell(cx, cy, top + 0.055, 0.016, 0.022, 0.018, gold()); for (const d of [-1, 1]) s.rcone([cx, cy, top + 0.06], [cx + d * 0.045, cy, top + 0.1], 0.012, 0.003, gold()); s.rcone([cx, cy + 0.01, top + 0.065], [cx, cy + 0.03, top + 0.1], 0.008, 0.006, gold()); A.glow = [cx, cy, top + 0.07]; } }
  A.smoke = [x0 + 0.1, y0 + 0.1, top - 0.04];
  // tuin: vijver met brug, stapstenen, een geharkt bed, een bamboehek
  if (L >= 3) { s.cyl(0.26, 0.3, 0.17, 0, 0.022, K.mat.rock('#8f8a80')); s.cyl(0.26, 0.3, 0.15, 0.012, 0.026, { k: 'water' }); s.cyl(0.36, 0.2, 0.1, 0, 0.022, K.mat.rock('#8f8a80')); s.cyl(0.36, 0.2, 0.085, 0.012, 0.026, { k: 'water' }); for (let i = 0; i < 6; i++) { const a = i / 6; const b = (i + 1) / 6; const z = (t) => 0.03 + Math.sin(t * Math.PI) * 0.06; hull(s, [[0.1 + a * 0.32, 0.27, z(a)], [0.1 + a * 0.32, 0.35, z(a)], [0.1 + b * 0.32, 0.27, z(b)], [0.1 + b * 0.32, 0.35, z(b)], [0.1 + a * 0.32, 0.27, z(a) + 0.014], [0.1 + a * 0.32, 0.35, z(a) + 0.014], [0.1 + b * 0.32, 0.27, z(b) + 0.014], [0.1 + b * 0.32, 0.35, z(b) + 0.014]], plain(C.red)); for (const y of [0.27, 0.35]) s.cap([0.1 + a * 0.32, y, z(a) + 0.06], [0.1 + b * 0.32, y, z(b) + 0.06], 0.006, plain(C.red)); } for (const t of [0, 0.5, 1]) for (const y of [0.27, 0.35]) { const z = 0.03 + Math.sin(t * Math.PI) * 0.06; s.cyl(0.1 + t * 0.32, y, 0.008, 0, z + 0.075, plain(C.red)); } maple(s, -0.36, 0.34, 1); toro(s, 0.02, 0.38, 0.22, L >= 4); for (const [x, y] of [[-0.12, 0.24], [-0.1, 0.31], [-0.14, 0.38], [-0.11, 0.44]]) s.cyl(x, y, 0.028, 0, 0.018, K.mat.rock('#a8a295')); }
  else { maple(s, 0.34, 0.3, 0.9); K.barrel(s, 0.32, -0.1); for (const [x, y] of [[-0.12, 0.24], [-0.1, 0.32], [-0.13, 0.4]]) s.cyl(x, y, 0.03, 0, 0.018, K.mat.rock('#a8a295')); }
  for (let i = 0; i < 8; i++) { const y = -0.4 + i * 0.07; s.cyl(0.45, y, 0.011, 0, 0.17, { k: 'bark', c: K.rgb('#b59a52') }); } s.cap([0.45, -0.42, 0.13], [0.45, 0.11, 0.13], 0.007, { k: 'bark', c: K.rgb('#8a7038') }); if (L >= 3) pine(s, 0.36, -0.3, 0.075); return A;
}

// beelden en losse spullen rekken niet uit als het gelijkvloers hoger wordt (storey.js)
taiko = solid(taiko); yardWall = low(yardWall);

export const YAMATO = { house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, monument, tc, harbor, mill, academy, guild, lodge, court, cathedral };
