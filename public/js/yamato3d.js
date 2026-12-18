// Yamato in 3D (zie civkit.js voor de afspraken): grijze kawara-daken met een licht gebogen rand en irimoya-gevels,
// wit pleister boven zwarte planken, opslagen met namako-tegels, latjesramen, het kasteel op een gebogen stenen voet.
import { K, M, batter, jpRoof, plant } from './civkit.js';
import { ram as figRam } from './figmodels.js';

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
// gesnoeide den
function pine(s, x, y, r = 0.09) {
  s.cap([x, y, 0], [x + 0.025, y, 0.14], 0.013, wood('#5a4030'));
  s.ell(x + 0.025, y, 0.15, r, r * 0.9, r * 0.36, M.foliage('#2f5a34'));
  s.ell(x - 0.01, y + 0.02, 0.23, r * 0.68, r * 0.62, r * 0.3, M.foliage('#2f5a34'));
}
function roofOpts(o = {}) { return { m: M.kawara(o.c || C.roof), ridge: plain(C.ridge), ...o }; }

// ---------- huis ----------
// 1 minka met een rieten dak; 2 een machiya (stadshuis) met pannen; 3 twee verdiepingen met een afdak ertussen;
// 4 een opslag (kura) als aanbouw rechts; 5 een gouden nok, een tuin met een den en een brandende lantaarn.
function house(s, st, L, variant = 0) {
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

export const YAMATO = { house, barracks, range, stable, smithy, market, storage, lumber, tower, workshop, monument, tc };
