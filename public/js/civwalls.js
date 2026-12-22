// Stadsmuren en poorten per volk (models3d.js wallScene en gateScene geven hier het volk door).
// Zelfde regels als de gewone muur: niveau 1-2 licht (hout/leem), vanaf 3 de volle muur, poorten van 2 tegels met
// torens; enkel het uitzicht verandert. Muurstuk: midden op (0, 0), p.dx x p.dy groot, p.h hoog; p.tower = vierkante toren.
import { K, M, batter, dome } from './civkit.js';
import { vikingWall, vikingGate } from './vikings3d.js';

// muurstuk langs x of y: blok van a0..a1 langs de muur en v0..v1 dwars erop (in wereldmaten terug)
function seg(p) {
  const along = p.dx >= p.dy ? 'x' : 'y';
  const hx = p.dx / 2; const hy = p.dy / 2;
  const B = (s, a0, v0, z0, a1, v1, z1, m) => (along === 'x' ? s.box(a0, v0, z0, a1, v1, z1, m) : s.box(v0, a0, z0, v1, a1, z1, m));
  const W = (s, sg, a0, a1, z0, z1, m) => { // klein raampje / schietgat op een lange kant (sg = +1 / -1)
    const c = sg > 0 ? (along === 'x' ? hy : hx) : -(along === 'x' ? hy : hx) - 0.012;
    s.win(along === 'x' ? 'y' : 'x', c, a0, a1, z0, z1, m);
  };
  return { along, hx, hy, len: along === 'x' ? p.dx : p.dy, th: along === 'x' ? p.dy : p.dx, B, W };
}
// rij gelijke kantelen bovenop een muurstuk (vorm per volk via een functie per kanteel)
function merlonRow(len, step, f) { for (let a = -len / 2 + step / 2; a < len / 2; a += step) f(a); }

const dark = () => K.mat.plain('#1d1a16');

// ---------- Yamato: witte muur op een stenen voet, pannen erop, schietgaten; poortgebouw (yagura-mon) ----------
function yamatoWall(s, p) {
  const { len, th, hx, hy, B, W, along } = seg(p); const h = p.h; const L = p.level;
  const roofM = M.kawara(L >= 5 ? '#3e4450' : '#4a5058');
  if (p.tower) { // hoektoren (sumi-yagura): stenen voet, witte toren, pannendak
    const zb = L >= 3 ? h * 0.4 : h * 0.15;
    batter(s, -hx - 0.03, -hy - 0.03, hx + 0.03, hy + 0.03, 0, zb, 0.04, 0.04, L >= 3 ? K.mat.stone('#a29d93') : K.mat.wood('#3a2a20'));
    s.box(-hx + 0.01, -hy + 0.01, zb, hx - 0.01, hy - 0.01, h, L >= 2 ? M.white('#f3efe6', zb, h) : K.mat.wood('#5a4030'));
    if (L >= 3) s.box(-hx + 0.005, -hy + 0.005, zb, hx - 0.005, hy - 0.005, zb + (h - zb) * 0.3, M.clap('#221c18', zb));
    for (const [f, c] of [['y', hy - 0.01], ['x', hx - 0.01]]) s.win(f, c, -0.025, 0.025, h * 0.72, h * 0.72 + 0.06, dark());
    s.hip(-hx - 0.04, -hy - 0.04, hx + 0.04, hy + 0.04, h, 0.2, L >= 2 ? roofM : K.mat.thatch(), 0.05);
    if (L >= 5) s.ell(0, 0, h + 0.22, 0.02, 0.02, 0.04, K.mat.gold());
    return;
  }
  if (L < 3) { // houten plankenwand met een dakje (2: pannen)
    B(s, -len / 2, -th * 0.3, 0, len / 2, th * 0.3, h * 0.92, M.clap('#3a2c22'));
    const cap = along === 'x' ? s.gable(-len / 2, -th * 0.42, len / 2, th * 0.42, h * 0.92, 0.07, 'x', L >= 2 ? roofM : K.mat.thatch(), 0.02)
      : s.gable(-th * 0.42, -len / 2, th * 0.42, len / 2, h * 0.92, 0.07, 'y', L >= 2 ? roofM : K.mat.thatch(), 0.02);
    return cap;
  }
  const zb = h * 0.32; // stenen voet
  B(s, -len / 2, -th / 2 - 0.02, 0, len / 2, th / 2 + 0.02, zb, K.mat.stone(L >= 5 ? '#b0aba0' : '#a29d93'));
  B(s, -len / 2, -th / 2, zb, len / 2, th / 2, h, M.white(L >= 5 ? '#f8f6f0' : '#f1ede4', zb, h));
  if (L >= 4) B(s, -len / 2, -th / 2 - 0.004, zb, len / 2, th / 2 + 0.004, zb + (h - zb) * 0.32, M.namako('#5a5d64', zb));
  // schietgaten: driehoekjes en vierkantjes (hier vierkant, op beide kanten)
  merlonRow(len, 0.16, (a) => { for (const sg of [1, -1]) W(s, sg, a - 0.018, a + 0.018, h * 0.62, h * 0.62 + 0.04, dark()); });
  if (along === 'x') s.gable(-len / 2, -th / 2 - 0.05, len / 2, th / 2 + 0.05, h, 0.09, 'x', roofM, 0.02);
  else s.gable(-th / 2 - 0.05, -len / 2, th / 2 + 0.05, len / 2, h, 0.09, 'y', roofM, 0.02);
}
function yamatoGate(G) {
  const { B, Hip, Gable, Win, L, tc, tu, tv, hu, doorH } = G;
  const Ht = L >= 3 ? 0.62 : 0.48;
  const stoneM = K.mat.stone('#a29d93');
  for (const sg of [-1, 1]) { // stenen torens (ishigaki) aan beide kanten
    const u = sg * tc;
    G.batter(u - tu - 0.05, -tv - 0.05, u + tu + 0.05, tv + 0.05, 0, Ht, 0.06, 0.06, L >= 2 ? stoneM : K.mat.wood('#3a2a20'));
  }
  // poortgebouw over de hele breedte: zwarte planken onder, wit erboven, schietramen, groot schilddak
  const z0 = Math.max(Ht, doorH + 0.06); const z1 = z0 + 0.34;
  B(-tc - tu, -tv, z0, tc + tu, tv, z1, M.white('#f3efe6', z0, z1));
  B(-tc - tu - 0.004, -tv - 0.004, z0, tc + tu + 0.004, tv + 0.004, z0 + 0.12, M.clap('#221c18', z0));
  for (const a of [-0.6, -0.2, 0.2, 0.6]) { Win('v', tv, a - 0.06, a + 0.06, z0 + 0.17, z0 + 0.27, M.bars()); Win('v', -tv - 0.012, a - 0.06, a + 0.06, z0 + 0.17, z0 + 0.27, M.bars()); }
  const rm = M.kawara(L >= 5 ? '#3e4450' : '#4a5058');
  Hip(-tc - tu - 0.08, -tv - 0.12, tc + tu + 0.08, tv + 0.12, z1, 0.14, rm, 0.1);
  Gable(-tc + 0.1, -tv * 0.55, tc - 0.1, tv * 0.55, z1 + 0.09, 0.2, rm, 0.04);
  const top = z1 + 0.29;
  B(-tc + 0.1, -0.02, top - 0.02, tc - 0.1, 0.02, top + 0.03, K.mat.plain('#2e3238'));
  if (L >= 4) for (const sg of [-1, 1]) G.E(sg * (tc - 0.1), 0, top + 0.07, 0.025, 0.025, 0.05, K.mat.gold());
  // donkere balk boven de doorgang
  B(-hu - 0.04, -tv - 0.01, doorH, hu + 0.04, tv + 0.01, z0, K.mat.wood('#2a201a'));
  return top + 0.1;
}

// ---------- Egypte: leemsteen met ronde kantelen; pyloonpoort ----------
function egyptWall(s, p) {
  const { len, th, hx, hy, B } = seg(p); const h = p.h; const L = p.level;
  const mud = L >= 3 ? M.mud(L >= 5 ? '#d8c08e' : '#c9a873') : M.mud('#a98758');
  const round = (x, y, r, z) => { s.cyl(x, y, r, z, z + r * 0.8, mud); s.ell(x, y, z + r * 0.8, r, r, r * 0.9, mud, z + r * 0.8); };
  if (p.tower) {
    batter(s, -hx - 0.02, -hy - 0.02, hx + 0.02, hy + 0.02, 0, h, 0.05, 0.05, mud);
    if (L >= 3) s.box(-hx + 0.02, -hy + 0.02, h - 0.06, hx - 0.02, hy - 0.02, h - 0.03, K.mat.plain(L >= 4 ? '#2f6fb5' : '#9c7a50'));
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) round(x * (hx - 0.07), y * (hy - 0.07), 0.04, h);
    s.win('y', hy - 0.04, -0.02, 0.02, h * 0.55, h * 0.55 + 0.09, dark()); s.win('x', hx - 0.04, -0.02, 0.02, h * 0.55, h * 0.55 + 0.09, dark());
    return;
  }
  B(s, -len / 2, -th / 2, 0, len / 2, th / 2, h, mud);
  if (L >= 3) B(s, -len / 2, -th / 2 - 0.006, h - 0.07, len / 2, th / 2 + 0.006, h - 0.045, K.mat.plain(L >= 4 ? '#2f6fb5' : '#9c7a50'));
  if (L >= 4) B(s, -len / 2, -th / 2 - 0.006, h - 0.045, len / 2, th / 2 + 0.006, h - 0.03, K.mat.plain(L >= 5 ? '#e0b23a' : '#b8402c'));
  if (L >= 2) merlonRow(len, 0.13, (a) => { const [x, y] = p.dx >= p.dy ? [a, 0] : [0, a]; round(x, y, Math.min(0.04, th * 0.35), h); });
}
function egyptGate(G) {
  const { B, L, tc, tu, tv, hu, doorH } = G;
  const Ht = (40 + 5 * L) / 39.19;
  const m = L >= 3 ? K.mat.stone(L >= 5 ? '#efe6cf' : '#dcc596') : M.mud('#b89466');
  for (const sg of [-1, 1]) { // pylonen: schuine torens met een kroonlijst in blauw en goud
    const u = sg * tc;
    G.batter(u - tu - 0.06, -tv - 0.06, u + tu + 0.06, tv + 0.06, 0, Ht, 0.1, 0.06, m);
    B(u - tu + 0.04, -tv - 0.006, Ht - 0.07, u + tu - 0.04, tv + 0.006, Ht - 0.04, L >= 4 ? K.mat.gold() : K.mat.plain('#d9a83a'));
    B(u - tu + 0.03, -tv + 0.0, Ht - 0.04, u + tu - 0.03, tv - 0.0, Ht + 0.04, K.mat.plain('#2f6fb5'));
    B(u - tu + 0.02, -tv - 0.01, Ht + 0.04, u + tu - 0.02, tv + 0.01, Ht + 0.065, m);
    if (L >= 3) for (const dv of [-1, 1]) { G.C(u + sg * 0.08 * 0, dv * (tv + 0.08), 0.012, 0, Ht + 0.3, K.mat.wood('#6b4a2a')); G.B(u - 0.06, dv * (tv + 0.085) - 0.004, Ht + 0.1, u + 0.06, dv * (tv + 0.085) + 0.004, Ht + 0.27, K.mat.cloth(L >= 4 ? '#b8402c' : '#2f6fb5')); }
  }
  // poortbalk tussen de pylonen met een gele band
  const z0 = doorH + 0.02;
  B(-tc + tu, -tv + 0.04, z0, tc - tu, tv - 0.04, z0 + 0.27, m);
  for (const dv of [-1, 1]) B(-tc + tu, dv > 0 ? tv - 0.04 : -tv + 0.032, z0 + 0.06, tc - tu, dv > 0 ? tv - 0.032 : -tv + 0.04, z0 + 0.1, L >= 4 ? K.mat.gold() : K.mat.plain('#d9a83a'));
  B(-hu, -tv + 0.035, z0 - 0.04, hu, tv - 0.035, z0, K.mat.plain('#2f6fb5'));
  return Ht + 0.12;
}

// ---------- Grieken: kalksteen met vierkante kantelen; poort met zuilen en een fronton (propylon) ----------
const limeM = (L) => ({ k: 'stone', c: K.rgb(L >= 5 ? '#ece6d8' : '#d9d2c0'), row: 0.1, bw: 0.2 });
function greekWall(s, p) {
  const { len, th, hx, hy, B } = seg(p); const h = p.h; const L = p.level;
  const m = L >= 3 ? limeM(L) : { k: 'stone', c: K.rgb('#b3ab9a'), row: 0.085, bw: 0.15 };
  if (p.tower) {
    s.box(-hx, -hy, 0, hx, hy, h, m);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) s.box(x * (hx - 0.04) - 0.035, y * (hy - 0.04) - 0.035, h, x * (hx - 0.04) + 0.035, y * (hy - 0.04) + 0.035, h + 0.08, m);
    s.win('y', hy, -0.015, 0.015, h * 0.6, h * 0.6 + 0.1, dark()); s.win('x', hx, -0.015, 0.015, h * 0.6, h * 0.6 + 0.1, dark());
    return;
  }
  B(s, -len / 2, -th / 2, 0, len / 2, th / 2, h, m);
  if (L >= 3) merlonRow(len, 0.13, (a) => { for (const sg of [-1, 1]) B(s, a - 0.035, sg > 0 ? th / 2 - 0.045 : -th / 2, h, a + 0.035, sg > 0 ? th / 2 : -th / 2 + 0.045, h + 0.08, m); });
  if (L >= 4) B(s, -len / 2, -th / 2 - 0.005, h - 0.05, len / 2, th / 2 + 0.005, h - 0.025, K.mat.plain(L >= 5 ? '#2e5fa8' : '#b0392b'));
}
function greekGate(G) {
  const { B, Gable, L, tc, tu, tv, hu, doorH } = G;
  const Ht = (36 + 4 * L) / 39.19;
  const m = L >= 3 ? limeM(L) : { k: 'stone', c: K.rgb('#b3ab9a'), row: 0.085, bw: 0.15 };
  for (const sg of [-1, 1]) {
    const u = sg * tc;
    B(u - tu, -tv, 0, u + tu, tv, Ht, m);
    for (let a = -tu + 0.035; a < tu; a += 0.11) for (const dv of [-1, 1]) B(u + a - 0.035, dv > 0 ? tv - 0.05 : -tv, Ht, u + a + 0.035, dv > 0 ? tv : -tv + 0.05, Ht + 0.09, m);
  }
  // zuilen voor en achter de doorgang, een architraaf en een fronton met rode pannen
  const zc = doorH + 0.14;
  for (const dv of [-1, 1]) for (const a of [-hu + 0.05, hu - 0.05]) { G.C(a, dv * (tv - 0.05), 0.04, 0, zc, K.mat.stone('#f2ede2')); B(a - 0.055, dv * (tv - 0.05) - 0.055, zc - 0.03, a + 0.055, dv * (tv - 0.05) + 0.055, zc, K.mat.stone('#f2ede2')); }
  B(-tc + tu, -tv, zc, tc - tu, tv, zc + 0.1, K.mat.stone('#ebe5d6'));
  if (L >= 3) B(-tc + tu, -tv - 0.006, zc + 0.05, tc - tu, tv + 0.006, zc + 0.085, K.mat.plain(L >= 4 ? '#2e5fa8' : '#b0392b'));
  Gable(-tc + tu - 0.02, -tv - 0.04, tc - tu + 0.02, tv + 0.04, zc + 0.1, 0.16, M.tiles('#a9502f'), 0.03);
  if (L >= 5) G.E(0, tv + 0.02, zc + 0.2, 0.03, 0.01, 0.03, K.mat.gold());
  return Math.max(Ht + 0.1, zc + 0.3);
}

// ---------- Babylon: getrapte leemsteen met een blauwe band; Isjtarpoort ----------
function babylonWall(s, p) {
  const { len, th, hx, hy, B } = seg(p); const h = p.h; const L = p.level;
  const mud = M.mud(L >= 3 ? '#c49a62' : '#a8824f');
  const step = (x, y, w) => { s.box(x - w, y - w * 0.6, h, x + w, y + w * 0.6, h + 0.05, mud); s.box(x - w * 0.5, y - w * 0.4, h + 0.05, x + w * 0.5, y + w * 0.4, h + 0.09, mud); };
  if (p.tower) {
    s.box(-hx, -hy, 0, hx, hy, h, L >= 5 ? K.mat.glaze('#2c5fae') : mud);
    if (L >= 3) s.box(-hx - 0.005, -hy - 0.005, h - 0.12, hx + 0.005, hy + 0.005, h - 0.07, K.mat.glaze('#2c5fae'));
    if (L >= 4) for (const [x, y] of [[0, hy + 0.006], [hx + 0.006, 0]]) s.ell(x, y, h - 0.095, 0.02, 0.02, 0.02, K.mat.gold());
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) step(x * (hx - 0.06), y * (hy - 0.06), 0.05);
    return;
  }
  B(s, -len / 2, -th / 2, 0, len / 2, th / 2, h, mud);
  if (L >= 3) B(s, -len / 2, -th / 2 - 0.005, h - 0.1, len / 2, th / 2 + 0.005, h - 0.06, K.mat.glaze('#2c5fae'));
  if (L >= 4) merlonRow(len, 0.13, (a) => { const [x, y] = p.dx >= p.dy ? [a, th / 2 + 0.006] : [th / 2 + 0.006, a]; s.ell(x, y, h - 0.08, 0.014, 0.014, 0.014, L >= 5 ? K.mat.gold() : K.mat.plain('#e0b23a')); });
  if (L >= 2) merlonRow(len, 0.13, (a) => { const [x, y] = p.dx >= p.dy ? [a, 0] : [0, a]; step(x, y, Math.min(0.045, th * 0.4)); });
}
function babylonGate(G) {
  const { B, L, tc, tu, tv, hu, doorH } = G;
  const Ht = (44 + 5 * L) / 39.19;
  const blue = L >= 3 ? K.mat.glaze('#2c5fae') : M.mud('#b38b58');
  const crest = L >= 3 ? K.mat.plain('#e0b23a') : M.mud('#c49a62');
  for (const sg of [-1, 1]) {
    const u = sg * tc;
    B(u - tu, -tv, 0, u + tu, tv, Ht, blue);
    // gele getrapte kantelen en rijen gouden dieren (rozetten als stipjes)
    for (let a = -tu + 0.04; a < tu; a += 0.1) for (const dv of [-1, 1]) { B(u + a - 0.035, dv > 0 ? tv - 0.05 : -tv, Ht, u + a + 0.035, dv > 0 ? tv : -tv + 0.05, Ht + 0.05, crest); B(u + a - 0.018, dv > 0 ? tv - 0.04 : -tv + 0.01, Ht + 0.05, u + a + 0.018, dv > 0 ? tv - 0.01 : -tv + 0.04, Ht + 0.09, crest); }
    if (L >= 3) for (const z of [Ht * 0.3, Ht * 0.6]) for (const dv of [-1, 1]) B(u - 0.05, dv > 0 ? tv : -tv - 0.008, z, u + 0.05, dv > 0 ? tv + 0.008 : -tv, z + 0.05, L >= 5 ? K.mat.gold() : K.mat.plain('#e0b23a'));
  }
  // middendeel met een boog: rechthoek erboven, donkere boogrand
  const z0 = doorH + 0.03; const Hm = Math.max(z0 + 0.35, Ht * 0.86);
  B(-tc + tu, -tv + 0.03, z0, tc - tu, tv - 0.03, Hm, blue);
  for (let a = -tc + tu + 0.04; a < tc - tu; a += 0.1) for (const dv of [-1, 1]) B(a - 0.03, dv > 0 ? tv - 0.08 : -tv + 0.03, Hm, a + 0.03, dv > 0 ? tv - 0.03 : -tv + 0.08, Hm + 0.06, crest);
  for (const dv of [-1, 1]) G.E(0, dv * (tv - 0.03), z0, hu * 0.95, 0.012, 0.16, K.mat.plain('#1e1a16'));
  return Ht + 0.14;
}

// ---------- Perzen: aangestampte leem met een turkooise band; iwanpoort onder turkooise koepels ----------
function persiaWall(s, p) {
  const { len, th, hx, hy, B } = seg(p); const h = p.h; const L = p.level;
  const earth = M.white(L >= 5 ? '#efe4cc' : L >= 3 ? '#dccaa6' : '#c8b088', 0, h);
  const merl = (x, y, w) => { s.box(x - w, y - w * 0.6, h, x + w, y + w * 0.6, h + 0.05, earth); s.ell(x, y, h + 0.05, w, w * 0.6, w * 0.7, earth, h + 0.05); };
  if (p.tower) {
    const r = Math.min(hx, hy);
    s.cyl(0, 0, r, 0, h, earth);
    if (L >= 3) s.cyl(0, 0, r + 0.006, h * 0.12, h * 0.2, K.mat.glaze('#1f9a9a'));
    if (L >= 4) dome(s, 0, 0, r * 0.85, h, r * 0.9, K.mat.glaze('#2aa3a3'));
    else for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; merl(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, 0.03); }
    if (L >= 5) s.ell(0, 0, h + r * 0.95, 0.02, 0.02, 0.04, K.mat.gold());
    return;
  }
  B(s, -len / 2, -th / 2, 0, len / 2, th / 2, h, earth);
  if (L >= 3) B(s, -len / 2, -th / 2 - 0.006, h * 0.1, len / 2, th / 2 + 0.006, h * 0.2, K.mat.glaze('#1f9a9a'));
  if (L >= 4) B(s, -len / 2, -th / 2 - 0.006, h - 0.06, len / 2, th / 2 + 0.006, h - 0.035, K.mat.glaze(L >= 5 ? '#2a6fb5' : '#1f9a9a'));
  if (L >= 2) merlonRow(len, 0.13, (a) => { const [x, y] = p.dx >= p.dy ? [a, 0] : [0, a]; merl(x, y, Math.min(0.04, th * 0.35)); });
}
function persiaGate(G) {
  const { B, L, tc, tu, tv, hu, doorH } = G;
  const Ht = (44 + 5 * L) / 39.19;
  const earth = M.white(L >= 3 ? '#e6d8bb' : '#c8b088', 0, Ht);
  for (const sg of [-1, 1]) { // ronde torens met een koepel
    const u = sg * tc; const r = Math.min(tu, tv) + 0.03;
    G.C(u, 0, r, 0, Ht, earth);
    if (L >= 3) G.C(u, 0, r + 0.006, Ht * 0.82, Ht * 0.9, K.mat.glaze('#1f9a9a'));
    G.dome(u, 0, r * 0.95, Ht, r, L >= 3 ? K.mat.glaze('#2aa3a3') : earth);
    if (L >= 5) G.E(u, 0, Ht + r + 0.03, 0.02, 0.02, 0.04, K.mat.gold());
  }
  // pishtaq: hoog kader met pijlers, een donkere spitsboog boven de deuren en (vanaf 2) een rand van tegels
  const Hp = Ht * 1.08; const zA = Math.min(Hp - 0.2, doorH + 0.24); const v0 = -tv + 0.02; const v1 = tv - 0.02;
  for (const sg of [-1, 1]) B(sg > 0 ? hu : -tc + tu * 0.4, v0, 0, sg > 0 ? tc - tu * 0.4 : -hu, v1, Hp, earth);
  B(-hu, v0, zA, hu, v1, Hp, earth);
  B(-hu, v0 + 0.05, doorH, hu, v1 - 0.05, zA, K.mat.plain('#1e1a16'));
  for (const dv of [-1, 1]) {
    const c = dv > 0 ? v1 : v0 - 0.012;
    G.E(0, dv > 0 ? v1 : v0, zA, hu, 0.012, Math.min(0.2, Hp - zA - 0.06), K.mat.plain('#1e1a16'));
    if (L >= 2) {
      const tm = K.mat.glaze(L >= 4 ? '#2a6fb5' : '#1f9a9a');
      for (const sg of [-1, 1]) B(sg > 0 ? hu : -hu - 0.08, c, 0.05, sg > 0 ? hu + 0.08 : -hu, c + 0.012, Hp - 0.03, tm);
      B(-hu - 0.08, c, Hp - 0.1, hu + 0.08, c + 0.012, Hp - 0.03, tm);
    }
  }
  if (L >= 4) for (const sg of [-1, 1]) G.E(sg * 0.25, 0, Hp + 0.02, 0.1, 0.1, 0.1, K.mat.glaze('#2aa3a3'));
  return Hp + 0.15;
}

export const CIV_WALLS = { yamato: yamatoWall, egypt: egyptWall, greek: greekWall, babylon: babylonWall, persia: persiaWall, vikings: vikingWall };
export const CIV_GATES = { yamato: yamatoGate, egypt: egyptGate, greek: greekGate, babylon: babylonGate, persia: persiaGate, vikings: vikingGate };
