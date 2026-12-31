// 3D-modellen van alle gebouwen (voor render3d.js). Maten in tegels, hoogte ook in tegels (1 = 39 schermpixels).
// Het midden van de voet ligt op (0, 0); de deur zit aan de linkervoorkant (+y), de rechtervoorkant is +x.
// Elk volk heeft een eigen stijl (muren, daken, kleuren); `build()` geeft een Scene met ankerpunten
// (rook, vlag, gloed) die het spel gebruikt voor bewegende stukjes.
import { XMAS_BUILD, setXmasKit } from './xmas3d.js';
import { Scene, rgb, rotateScene, mapSkin, mapClip } from './render3d.js';
import { rockShape, plants as rawPlants } from './propmodels.js';
import { person as figPerson, horse as figHorse, ram as figRam, camel as figCamel, sheep as figSheep, at } from './figmodels.js';
import { setKit, batter, dome, pane, shore } from './civkit.js';
import { CIV_GATES } from './civwalls.js';
import { CIV_FARMS } from './civfields.js';
import { YAMATO } from './yamato3d.js';
import { EGYPT } from './egypt3d.js';
import { GREEK } from './greek3d.js';
import { BABYLON } from './babylon3d.js';
import { PERSIA } from './persia3d.js';
import { VIKINGS } from './vikings3d.js';
import { CHINESE } from './chinese3d.js';
import { TURKS } from './turks3d.js';
import { MAN } from './gaits.js';
import { mark, solid, low, raise, doors } from './storey.js';
const plants = Object.fromEntries(Object.entries(rawPlants).map(([n, f]) => [n, solid(f)]));

const mat = {
  stone: (c = '#bdb5a6') => ({ k: 'stone', c: rgb(c) }),
  brick: (c = '#c49a62') => ({ k: 'brick', c: rgb(c) }),
  plaster: (c, z0, z1, extra = {}) => ({ k: 'plaster', c: rgb(c), z0, z1, ...extra }),
  tiles: (c = '#9a4630', side = null) => ({ k: 'tiles', c: rgb(c), side }),
  thatch: (side = null) => ({ k: 'thatch', side }),
  slate: (c = '#5c6370', side = null) => ({ k: 'slate', c: rgb(c), side }),
  wood: (c = '#8a5a30') => ({ k: 'wood', c: rgb(c) }),
  logs: (c = '#7f5530') => ({ k: 'logs', c: rgb(c) }),
  plain: (c) => ({ k: 'plain', c: rgb(c) }),
  metal: (c = '#8e959f') => ({ k: 'metal', c: rgb(c) }),
  gold: () => ({ k: 'gold' }),
  cloth: (c, c2 = null, vert = false) => ({ k: 'cloth', c: rgb(c), c2: c2 ? rgb(c2) : null, vert }),
  door: (c = '#6b4224') => ({ k: 'door', c: rgb(c) }),
  rock: (c = '#8f8a80') => ({ k: 'rock', c: rgb(c) }),
  hay: () => ({ k: 'hay' }),
  glaze: (c, cx = 0, cy = 0) => ({ k: 'glaze', c: rgb(c), cx, cy }),
  // vaandel (render3d.js 'banner'): stof met plooien, gouden boord en het embleem van het volk (EMB)
  banner: (c, c2 = '#d9ad3c', emb = curEmb) => ({ k: 'banner', c: rgb(c), c2: rgb(c2), emb }),
};
// embleem op de vaandels per volk: kruis, zon, ster van Vergina, mon, ster van Isjtar, zon in een ring,
// Chinese munt (11), maan en ster (12), hamer van Thor (13); zie 'banner' in render3d.js
const EMB = { none: 1, egypt: 2, greek: 3, yamato: 4, babylon: 5, persia: 6, chinese: 11, turks: 12, vikings: 13 };
let curEmb = 1; // embleem van het gebouw dat nu gemaakt wordt (build zet het)
let curCiv = null; // volk van het gebouw dat nu gemaakt wordt: kledij van de figuren op het erf

// vaandel met een punt onderaan: een dun vijfhoekig plaatje (convex). face 'y' = tussen y = c en c + d, van a0 tot a1
// (breedte langs x); face 'x' = tussen x = c en c + d (breedte langs y). pt = diepte van de punt (deel van de hoogte).
function bannerPlate(s, face, c, a0, a1, z0, z1, d, m, pt = 0.2) {
  const am = (a0 + a1) / 2; const P = (z1 - z0) * pt; const hw = (a1 - a0) / 2;
  const pl = face === 'y'
    ? [[0, -1, 0, -c], [0, 1, 0, c + d], [0, 0, 1, z1], [-1, 0, 0, -a0], [1, 0, 0, a1], [P, 0, -hw, P * am - hw * z0], [-P, 0, -hw, -P * am - hw * z0]]
    : [[-1, 0, 0, -c], [1, 0, 0, c + d], [0, 0, 1, z1], [0, -1, 0, -a0], [0, 1, 0, a1], [0, P, -hw, P * am - hw * z0], [0, -P, -hw, -P * am - hw * z0]];
  const bb = face === 'y' ? [a0, c, z0, a1, c + d, z1] : [c, a0, z0, c + d, a1, z1];
  return s.poly(pl, bb, { ...m, pt });
}

// ---------- bouwstijlen per volk ----------
const STYLES = {
  none: { base: '#a39b8c', wall: 'timber', plaster: '#e9dcbc', roof: 'gable', stone: '#b9b1a1', wood: '#7a5230' },
  egypt: { base: '#c2a26a', wall: 'plaster', plaster: '#dcc490', roof: 'flat', stone: '#d8bf8a', wood: '#9a7448', trim: '#2f6fb5', trim2: '#b8402c' },
  greek: { base: '#d6cfbf', wall: 'plaster', plaster: '#f2ede2', roof: 'greek', roofC: '#a9502f', stone: '#e4ddcd', wood: '#a88a5a', trim: '#2e5fa8' },
  yamato: { base: '#8f8a80', wall: 'shoji', plaster: '#efe9dc', roof: 'pagoda', roofC: '#41464f', stone: '#a29d93', wood: '#3a2a20', trim: '#b8322a' },
  babylon: { base: '#a8824f', wall: 'brick', plaster: '#c9a46c', roof: 'crenel', stone: '#c49a62', wood: '#8a6238', trim: '#2c5fae', trim2: '#e0b23a' },
  persia: { base: '#c4ad86', wall: 'plaster', plaster: '#ece0c6', roof: 'dome', roofC: '#2aa3a3', stone: '#dccaa6', wood: '#9a7448', trim: '#1f9a9a', trim2: '#d4a017' },
  // Chinezen: gebogen daken met geglazuurde pannen (de familie van 'pagoda', zie cnRoof), witte muren, rode zuilen
  chinese: { base: '#8d8a84', wall: 'plaster', plaster: '#f1ebde', roof: 'pagoda', roofC: '#3f7a55', stone: '#9a968e', wood: '#8e2a20', trim: '#a8281e', trim2: '#2f6f8f' },
  // Turken: loden koepels (de familie van 'dome'), gestreept metselwerk van steen en baksteen, potloodtorens
  turks: { base: '#b9ad97', wall: 'stone', plaster: '#efe7d6', roof: 'dome', roofC: '#858d96', stone: '#e2d7c0', wood: '#7a5634', trim: '#a8322a', trim2: '#2a64a8' },
  // Vikingen: steile daken met graszoden en houten spanen (de familie van 'gable'), staande planken, drakenkoppen
  vikings: { base: '#8a8478', wall: 'wood', plaster: '#d9c9a6', roof: 'gable', stone: '#9b958a', wood: '#6e4e30', trim: '#a83a2a', trim2: '#d4a24a' },
};

const tint = (hex, a) => {
  const n = parseInt(hex.slice(1), 16); const f = (c) => Math.round(a < 0 ? c * (1 + a) : c + (255 - c) * a);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('');
};

// Muren per volk en niveau: elk niveau een ander (beter) materiaal en eigen versiering, zodat een verbeterd gebouw
// niet gewoon 'groter' is. Geldt voor elke walls()-oproep zonder eigen materiaal (geen o.c, o.wall leeg of = st.wall).
// socle = [soort, kleur, deel van de hoogte] (voet), quoin = hoekstenen, pilaster = hoekpilasters met kapiteel,
// torus = ronde hoeklijst, strips = lisenen, beam = donkere balken, band/band2 = beschilderde banden onder het dak,
// tiles = geglazuurde tegelband, dado = band onderaan, dadoTiles = geglazuurde band onderaan, rosette = rozetten, gold = gouden rand.
const CIV_WALL = {
  none: [ // blokhut → vakwerk op een stenen voet → stenen benedenverdieping → steen met hoekstenen → lichte hardsteen en goud
    { wall: 'logs' },
    { wall: 'timber', socle: ['stone', '#a39b8c', 0.12] },
    { wall: 'timber', socle: ['stone', '#b9b1a1', 0.45] },
    { wall: 'stone', c: '#b9b1a1', quoin: '#dcd5c6' },
    { wall: 'stone', c: '#d3cbb8', quoin: '#f2ede2', gold: true },
  ],
  greek: [ // leem → gewit met een stenen voet → hoekpilasters → marmer met een rode fries → wit marmer, blauw en goud
    { wall: 'plaster', c: '#cdb48c' },
    { wall: 'plaster', socle: ['stone', '#cfc6b4', 0.12] },
    { wall: 'plaster', socle: ['stone', '#e4ddcd', 0.14], pilaster: '#f7f3ea' },
    { wall: 'stone', c: '#ebe5d6', socle: ['stone', '#d6cfbf', 0.1], pilaster: '#faf7f0', band: '#b0392b' },
    { wall: 'stone', c: '#f4f0e8', socle: ['stone', '#e4ddcd', 0.1], pilaster: '#fbf9f4', band: '#2e5fa8', gold: true },
  ],
  egypt: [ // leemsteen → gepleisterd op een leemvoet → zandsteen met ronde hoeklijsten → beschilderd → witte kalksteen en goud
    { wall: 'brick', c: '#9c7a50' },
    { wall: 'plaster', socle: ['brick', '#9c7a50', 0.14] },
    { wall: 'stone', c: '#d8bf8a', torus: '#c4a56e' },
    { wall: 'stone', c: '#dcc596', torus: '#2f6fb5', dado: '#b8402c' },
    { wall: 'stone', c: '#efe6cf', torus: 'gold', dado: '#2f6fb5', gold: true },
  ],
  babylon: [ // riet en leem → leemsteen → gebakken steen met lisenen → blauwe tegelband met rozetten → blauw geglazuurde voet, goud
    { wall: 'plaster', c: '#a68456' },
    { wall: 'brick', c: '#a8824f' },
    { wall: 'brick', c: '#c49a62', strips: '#b88d58' },
    { wall: 'brick', c: '#c49a62', strips: '#b88d58', tiles: '#2c5fae', rosette: '#e0b23a' },
    { wall: 'brick', c: '#caa36a', socle: ['brick', '#2f5fae', 0.4], tiles: '#2c5fae', rosette: '#f2d24a', gold: true },
  ],
  persia: [ // leemsteen → gepleisterd → steen met een tegelplint → turkooise tegelbanden → wit marmer en goud
    { wall: 'brick', c: '#a88a62' },
    { wall: 'plaster', socle: ['stone', '#c4ad86', 0.12] },
    { wall: 'stone', c: '#dccaa6', dadoTiles: '#1f9a9a' },
    { wall: 'stone', c: '#e6d8bb', dadoTiles: '#1f9a9a', tiles: '#1f9a9a' },
    { wall: 'stone', c: '#f1ece2', dadoTiles: '#2a6fb5', tiles: '#1f9a9a', gold: true },
  ],
  chinese: [ // aangestampte leem → gewit op een voet van grijze baksteen → rode zuilen → beschilderde balken → goud
    { wall: 'plaster', c: '#c2a57a' },
    { wall: 'plaster', socle: ['brick', '#7d7a74', 0.16] },
    { wall: 'plaster', socle: ['brick', '#7d7a74', 0.2], torus: '#a8281e' },
    { wall: 'plaster', c: '#f4efe4', socle: ['stone', '#d9d4c8', 0.18], torus: '#a8281e', band: '#2f6f8f', band2: '#3f8a5a' },
    { wall: 'plaster', c: '#f6f2e8', socle: ['stone', '#e8e4da', 0.18], torus: '#b52c20', band: '#2f6f8f', band2: '#d6a32a', gold: true },
  ],
  turks: [ // leemsteen → gepleisterd op een stenen voet → steen met lagen baksteen → tegelband (Iznik-blauw) → marmer en goud
    { wall: 'brick', c: '#a7825a' },
    { wall: 'plaster', c: '#efe6d2', socle: ['stone', '#b9ad97', 0.14] },
    { wall: 'stone', c: '#e2d7c0', courses: '#a8553a' },
    { wall: 'stone', c: '#e8dfca', courses: '#a8553a', tiles: '#2a64a8' },
    { wall: 'stone', c: '#f2eee6', courses: '#b4603f', dadoTiles: '#2a64a8', tiles: '#2a8a9a', gold: true },
  ],
  vikings: [ // liggende stammen → staande planken op stenen → donkere balken → beschilderd snijwerk → goud
    { wall: 'logs', c: '#7a5634' },
    { wall: 'wood', c: '#7a5634', socle: ['stone', '#8a8478', 0.14] },
    { wall: 'wood', c: '#6e4e30', socle: ['stone', '#9b958a', 0.16], beam: '#3a2818' },
    { wall: 'wood', c: '#6a4a2c', socle: ['stone', '#9b958a', 0.16], beam: '#3a2818', band: '#a83a2a', band2: '#d4a24a' },
    { wall: 'wood', c: '#6a4a2c', socle: ['stone', '#a8a296', 0.16], beam: '#2e2014', band: '#a83a2a', band2: '#d4a24a', gold: true },
  ],
  yamato: [ // donker hout → papieren wanden op een houten voet → witte pleister boven donker hout → stenen voet → goud
    { wall: 'wood', c: '#5a4030' },
    { wall: 'shoji', socle: ['wood', '#3a2a20', 0.14] },
    { wall: 'plaster', c: '#f3efe6', socle: ['wood', '#3a2a20', 0.42], beam: '#2e221a' },
    { wall: 'plaster', c: '#f6f3ec', socle: ['stone', '#8f8a80', 0.3], beam: '#2e221a' },
    { wall: 'plaster', c: '#f8f6f0', socle: ['stone', '#a29d93', 0.3], beam: '#2e221a', gold: true },
  ],
};
function wallMat(kind, c, st, z0, z1) {
  if (kind === 'stone') return mat.stone(c || st.stone);
  if (kind === 'brick') return mat.brick(c || st.stone);
  if (kind === 'wood') return mat.wood(c || st.wood);
  if (kind === 'logs') return mat.logs(c || '#7f5530');
  return mat.plaster(c || st.plaster, z0, z1, { timber: kind === 'timber', grid: kind === 'shoji' });
}
// muren van een blok in de stijl van het volk (en het niveau, st.L)
function walls(s, st, x0, y0, x1, y1, z0, z1, o = {}) {
  const kind = o.wall || st.wall;
  const prog = CIV_WALL[st.civ || 'none'];
  if (o.c || (o.wall && o.wall !== st.wall) || !prog || !st.L) return facade(s.box(x0, y0, z0, x1, y1, z1, wallMat(kind, o.c, st, z0, z1)), o);
  const p = prog[Math.min(5, st.L) - 1];
  let zb = z0;
  if (p.socle) {
    const [k, c, f] = p.socle; zb = Math.min(z1 - 0.04, z0 + Math.max(0.04, (z1 - z0) * f));
    s.box(x0 - 0.006, y0 - 0.006, z0, x1 + 0.006, y1 + 0.006, zb, wallMat(k, c, st, z0, zb));
  }
  const main = s.box(x0, y0, zb, x1, y1, z1, wallMat(p.wall, p.c, st, zb, z1));
  wallDetails(s, p, x0, y0, x1, y1, z0, z1, zb);
  return facade(main, o);
}
// Een gebouw kan in vier richtingen staan (b.r): elke gevel moet af zijn. walls() markeert zijn muurblok (o.blank = een
// gevel zonder ramen hoort zo, bv. een schuur); finishFacades zet na het bouwen ramen op elke gemarkeerde gevel waar nog
// geen raam of deur zit en die niet achter iets anders verdwijnt.
function facade(p, o) { if (p && !o.blank) p.fc = 1; return p; }
function finishFacades(sc) {
  const prims = sc.prims;
  const open = prims.filter((p) => p.mat && (p.mat.k === 'win' || p.mat.k === 'door'));
  const solid = prims.filter((p) => !p.fc && !(p.mat && (p.mat.k === 'win' || p.mat.k === 'door')));
  const inside = (q, x, y, z) => solid.some((p) => { const b = p.bb; return x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]; })
    || prims.some((p) => p.fc && p !== q && x > p.bb[0] && x < p.bb[3] && y > p.bb[1] && y < p.bb[4] && z > p.bb[2] && z < p.bb[5]);
  const sill = mat.stone('#c9bfac');
  const add = [];
  for (const w of prims) {
    if (!w.fc) continue;
    const [x0, y0, z0, x1, y1, z1] = w.bb; const H = z1 - z0;
    if (H < 0.17 || x1 - x0 < 0.12 || y1 - y0 < 0.12) continue;
    for (const [ax, sg] of [['x', 1], ['x', -1], ['y', 1], ['y', -1]]) {
      const c = ax === 'x' ? (sg > 0 ? x1 : x0) : (sg > 0 ? y1 : y0);
      const a0 = ax === 'x' ? y0 : x0; const a1 = ax === 'x' ? y1 : x1; const len = a1 - a0;
      if (len < 0.18) continue;
      // al een raam of deur op deze kant van het gebouw (ook op de voet eronder)?
      if (open.some((o) => { const b = o.bb; const lo = ax === 'x' ? b[0] : b[1]; const hi = ax === 'x' ? b[3] : b[4]; const s0 = ax === 'x' ? b[1] : b[0]; const s1 = ax === 'x' ? b[4] : b[3];
        return lo < c + 0.05 && hi > c - 0.05 && s1 > a0 && s0 < a1 && b[2] < z1; })) continue;
      const rows = H >= 0.5 ? 2 : 1;
      const wh = rows === 2 ? Math.min(0.16, H * 0.26) : Math.min(0.17, H * 0.4);
      const zs = rows === 2 ? [z0 + H * 0.2, z0 + H * 0.6] : [z0 + H * 0.3];
      const n = Math.max(1, Math.min(4, Math.floor((len - 0.06) / 0.2)));
      const ww = Math.min(0.12, len / n * 0.5);
      for (const wz of zs) {
        for (let i = 0; i < n; i++) {
          const m = a0 + len * (i + 0.5) / n;
          const pt = (a, z) => (ax === 'x' ? [c + sg * 0.03, a, z] : [a, c + sg * 0.03, z]);
          if ([[m, wz + wh / 2], [m - ww / 2, wz + 0.01], [m + ww / 2, wz + wh - 0.01]].some(([a, z]) => inside(w, ...pt(a, z)))) continue;
          const o0 = sg > 0 ? c - 0.004 : c - 0.012; const o1 = sg > 0 ? c + 0.012 : c + 0.004;
          const s0 = sg > 0 ? c : c - 0.022; const s1 = sg > 0 ? c + 0.022 : c;
          if (ax === 'x') { add.push([o0, m - ww / 2, wz, o1, m + ww / 2, wz + wh, 'win'], [s0, m - ww / 2 - 0.012, wz - 0.018, s1, m + ww / 2 + 0.012, wz, sill]); }
          else { add.push([m - ww / 2, o0, wz, m + ww / 2, o1, wz + wh, 'win'], [m - ww / 2 - 0.012, s0, wz - 0.018, m + ww / 2 + 0.012, s1, wz, sill]); }
          sc.lights.push(ax === 'x' ? [c + sg * 0.012, m, wz + wh / 2, 1, ww / 2, wh / 2] : [m, c + sg * 0.012, wz + wh / 2, 0, ww / 2, wh / 2]);
        }
      }
    }
  }
  for (const b of add) sc.box(...b);
}
// versiering op alle kanten van een groot muurblok
function wallDetails(s, p, x0, y0, x1, y1, z0, z1, zb) {
  if (x1 - x0 < 0.16 || y1 - y0 < 0.16 || z1 - z0 < 0.2) return;
  const corners = [[x1, y1, 1, 1], [x0, y1, -1, 1], [x1, y0, 1, -1], [x0, y0, -1, -1]];
  if (p.quoin) {
    const qm = mat.stone(p.quoin);
    for (const [cx, cy, sx, sy] of corners) {
      for (let z = zb + 0.015, k = 0; z + 0.05 < z1; z += 0.07, k++) {
        const a = k % 2 ? 0.035 : 0.065; const b = k % 2 ? 0.065 : 0.035;
        s.box(Math.min(cx - sx * a, cx + sx * 0.007), Math.min(cy - sy * b, cy + sy * 0.007), z, Math.max(cx - sx * a, cx + sx * 0.007), Math.max(cy - sy * b, cy + sy * 0.007), z + 0.055, qm);
      }
    }
  }
  if (p.pilaster) {
    for (const [cx, cy] of corners) {
      s.box(cx - 0.022, cy - 0.022, zb, cx + 0.022, cy + 0.022, z1 - 0.035, mat.stone(p.pilaster));
      s.box(cx - 0.032, cy - 0.032, z1 - 0.04, cx + 0.032, cy + 0.032, z1, p.gold ? mat.gold() : mat.stone(p.pilaster));
    }
  }
  if (p.torus) for (const [cx, cy] of corners) s.cyl(cx, cy, 0.017, zb, z1, p.torus === 'gold' ? mat.gold() : mat.plain(p.torus));
  if (p.strips) { // lisenen: smalle uitspringende stroken
    for (let x = x0 + 0.09; x < x1 - 0.05; x += 0.13) { s.box(x - 0.017, y1, zb, x + 0.017, y1 + 0.014, z1, mat.brick(p.strips)); s.box(x - 0.017, y0 - 0.014, zb, x + 0.017, y0, z1, mat.brick(p.strips)); }
    for (let y = y0 + 0.09; y < y1 - 0.05; y += 0.13) { s.box(x1, y - 0.017, zb, x1 + 0.014, y + 0.017, z1, mat.brick(p.strips)); s.box(x0 - 0.014, y - 0.017, zb, x0, y + 0.017, z1, mat.brick(p.strips)); }
  }
  if (p.beam) { // donkere balken op de voet, onder het dak en op de hoeken
    const bm = mat.wood(p.beam);
    for (const z of [zb, z1 - 0.045]) s.box(x0 - 0.01, y0 - 0.01, z, x1 + 0.01, y1 + 0.01, z + 0.03, bm);
    for (const [cx, cy] of corners) s.box(cx - 0.017, cy - 0.017, zb, cx + 0.017, cy + 0.017, z1, bm);
  }
  if (p.courses) { // Turken: lagen baksteen tussen de steen (afwisselend metselwerk)
    for (let z = zb + 0.07; z < z1 - 0.06; z += 0.1) s.box(x0 - 0.004, y0 - 0.004, z, x1 + 0.004, y1 + 0.004, z + 0.016, mat.brick(p.courses));
  }
  if (p.band) band(s, x0, y0, x1, y1, z1 - 0.08, 0.035, p.band);
  if (p.band2) band(s, x0, y0, x1, y1, z1 - 0.105, 0.018, p.band2);
  if (p.dado) band(s, x0, y0, x1, y1, zb + 0.03, 0.03, p.dado);
  const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
  if (p.tiles) s.box(x0 - 0.008, y0 - 0.008, z1 - 0.125, x1 + 0.008, y1 + 0.008, z1 - 0.065, mat.glaze(p.tiles, cx, cy));
  if (p.dadoTiles) s.box(x0 - 0.008, y0 - 0.008, zb + 0.015, x1 + 0.008, y1 + 0.008, zb + 0.075, mat.glaze(p.dadoTiles, cx, cy));
  if (p.rosette) {
    const rm = p.gold ? mat.gold() : mat.plain(p.rosette);
    for (let x = x0 + 0.05; x < x1 - 0.03; x += 0.08) { s.ell(x, y1 + 0.01, z1 - 0.095, 0.014, 0.006, 0.014, rm); s.ell(x, y0 - 0.01, z1 - 0.095, 0.014, 0.006, 0.014, rm); }
    for (let y = y0 + 0.05; y < y1 - 0.03; y += 0.08) { s.ell(x1 + 0.01, y, z1 - 0.095, 0.006, 0.014, 0.014, rm); s.ell(x0 - 0.01, y, z1 - 0.095, 0.006, 0.014, 0.014, rm); }
  }
  if (p.gold) s.box(x0 - 0.01, y0 - 0.01, z1 - 0.026, x1 + 0.01, y1 + 0.01, z1 - 0.008, mat.gold());
}

// sierband (kleur van het volk) rond de bovenrand
function band(s, x0, y0, x1, y1, z, h, c) {
  s.box(x0 - 0.006, y0 - 0.006, z, x1 + 0.006, y1 + 0.006, z + h, mat.plain(c));
}

// dak in de stijl van het volk; geeft de hoogte van de top terug.
// Het niveau (o.level, anders dat van het gebouw: st.L) kiest materiaal en versiering: riet → pannen → leien/glazuur,
// vanaf niveau 4 nokversiering (nokkam, acroteria, dubbele dakrand, getrapte kantelen, tegelband) en op 5 goud.
// Afwerking van een zadeldak: windveren (planken langs de schuine rand van de gevel), een nok en balkkoppen onder de goot.
// oh = overstek van s.gable; m = materiaal van de planken, rm = van de nok (null = geen)
function gableTrim(s, x0, y0, x1, y1, z, h, along, oh, m, rm, d = 0.034) {
  const X = along === 'x';
  const a = (X ? y0 : x0) - oh; const b = (X ? y1 : x1) + oh; const c = (a + b) / 2; const w = c - a; const k = h / w; // schuinte
  const e0 = (X ? x0 : y0) - oh * 0.6; const e1 = (X ? x1 : y1) + oh * 0.6; const t = 0.02;
  const P = (px, py, pz, q) => (X ? [px, py, pz, q] : [py, px, pz, q]); // px = langs de nok, py = dwars
  const box = (l0, c0, zz0, l1, c1, zz1) => (X ? [l0, c0, zz0, l1, c1, zz1] : [c0, l0, zz0, c1, l1, zz1]);
  const up = 0.006 * Math.sqrt(1 + k * k); const dn = d * Math.sqrt(1 + k * k);
  for (const [l0, l1] of [[e0 - t, e0 + 0.004], [e1 - 0.004, e1 + t]]) {
    s.poly([P(-1, 0, 0, -l0), P(1, 0, 0, l1), P(0, k, 1, z + k * b + up), P(0, -k, -1, -(z + k * b - dn)), P(0, -1, 0, -c)], box(l0, c, z - dn, l1, b + 0.01, z + h + up), m);
    s.poly([P(-1, 0, 0, -l0), P(1, 0, 0, l1), P(0, -k, 1, z - k * a + up), P(0, k, -1, -(z - k * a - dn)), P(0, 1, 0, c)], box(l0, a - 0.01, z - dn, l1, c, z + h + up), m);
  }
  if (rm) s.hcyl(along, c, z + h - 0.004, 0.02, e0 - t * 0.6, e1 + t * 0.6, rm);
}
function roof(s, st, x0, y0, x1, y1, z, h, along = 'x', o = {}) {
  const kind = o.roof || st.roof;
  const lv = o.level || st.L || 3;
  const big = x1 - x0 >= 0.2 && y1 - y0 >= 0.2; // versiering enkel op echte daken, niet op kleine afdakjes
  const side = lv === 3 && kind === 'gable' && big ? { ...mat.plaster(st.plaster, z, z + h), timber: true, ts: 0.13, tw: 0.022 } : mat.plaster(st.plaster, z, z + h); // vakwerk in de geveltop
  const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
  if (kind === 'gable' || kind === 'hip') {
    const vk = st.civ === 'vikings' && !o.mat && !o.roofC; // Vikingen: steil, graszoden en spanen, drakenkoppen
    if (vk) h *= 1.22;
    const m = o.mat || (vk ? vkRoofM(lv, st) : lv <= 1 ? mat.thatch(mat.wood('#7a5a34')) : lv === 2 ? mat.tiles(o.roofC || '#9a4630', mat.wood('#7a5a34')) : mat.slate(o.roofC || '#5c6370', side));
    if (kind === 'hip') s.hip(x0, y0, x1, y1, z, h, m, 0.06); else s.gable(x0, y0, x1, y1, z, h, along, m, 0.07);
    if (kind === 'gable' && big && !o.mat) gableTrim(s, x0, y0, x1, y1, z, h, along, 0.07, mat.wood(lv <= 1 ? '#6d5234' : '#4e3622'), vk ? null : lv <= 1 ? mat.thatch() : lv === 2 ? mat.plain(tint(o.roofC || '#9a4630', -0.12)) : lv === 3 ? mat.plain('#50555f') : null, lv <= 1 ? 0.045 : 0.034);
    if (vk) {
      if (lv >= 2 && kind === 'gable') { // houten nokbalk
        if (along === 'x') s.box(x0 - 0.06, cy - 0.018, z + h - 0.02, x1 + 0.06, cy + 0.018, z + h + 0.016, mat.wood('#4a3220'));
        else s.box(cx - 0.018, y0 - 0.06, z + h - 0.02, cx + 0.018, y1 + 0.06, z + h + 0.016, mat.wood('#4a3220'));
      }
      if (big && lv >= 3 && kind === 'gable') dragonGables(s, x0, y0, x1, y1, z, h, along, lv);
      return z + h + (big && lv >= 3 && kind === 'gable' ? 0.12 : 0);
    }
    if (big && lv >= 4) { // nokkam van lood, op niveau 5 met gouden knoppen
      const ends = kind === 'hip' ? [[cx, cy]] : along === 'x' ? [[x0 - 0.06, cy], [x1 + 0.06, cy]] : [[cx, y0 - 0.06], [cx, y1 + 0.06]];
      if (kind === 'gable') {
        if (along === 'x') s.box(x0 - 0.06, cy - 0.016, z + h - 0.012, x1 + 0.06, cy + 0.016, z + h + 0.022, mat.metal('#3d4148'));
        else s.box(cx - 0.016, y0 - 0.06, z + h - 0.012, cx + 0.016, y1 + 0.06, z + h + 0.022, mat.metal('#3d4148'));
      }
      for (const [ex, ey] of ends) {
        s.cyl(ex, ey, 0.008, z + h - 0.01, z + h + 0.09, mat.metal('#3a3c40'));
        s.ell(ex, ey, z + h + 0.1, 0.022, 0.022, 0.026, lv >= 5 ? mat.gold() : mat.metal('#4d4f54'));
      }
    }
    return z + h;
  }
  if (kind === 'greek') {
    const hh = h * 0.45;
    s.gable(x0, y0, x1, y1, z + 0.03, hh, along, lv <= 1 ? mat.thatch(mat.plaster(st.plaster, z, z + hh)) : mat.tiles(st.roofC, mat.plaster(st.plaster, z, z + hh)), 0.06);
    if (big) gableTrim(s, x0, y0, x1, y1, z + 0.03, hh, along, 0.06, lv <= 1 ? mat.wood('#6d5234') : mat.plain(lv >= 4 ? '#f4f0e6' : tint(st.plaster, 0.04)), lv <= 1 ? mat.thatch() : mat.plain(tint(st.roofC, -0.08)), lv <= 1 ? 0.04 : 0.03);
    s.box(x0 - 0.02, y0 - 0.02, z, x1 + 0.02, y1 + 0.02, z + 0.035, mat.plain(lv >= 4 ? '#f8f5ee' : st.plaster));
    band(s, x0, y0, x1, y1, z - 0.03, 0.025, st.trim);
    if (big && lv >= 4) { // acroteria: palmetten op de nok en de hoeken (marmer, op 5 goud)
      const am = lv >= 5 ? mat.gold() : mat.stone('#f6f3ec'); const zr = z + 0.03 + hh;
      const ends = along === 'x' ? [[x0 - 0.04, cy], [x1 + 0.04, cy]] : [[cx, y0 - 0.04], [cx, y1 + 0.04]];
      for (const [ax, ay] of ends) s.ell(ax, ay, zr + 0.035, 0.026, 0.026, 0.05, am);
      for (const [ax, ay] of [[x0 - 0.02, y1 + 0.02], [x1 + 0.02, y1 + 0.02], [x1 + 0.02, y0 - 0.02]]) s.ell(ax, ay, z + 0.07, 0.018, 0.018, 0.032, am);
    }
    return z + 0.03 + hh;
  }
  if (kind === 'pagoda') {
    if (st.civ === 'chinese') return cnRoof(s, st, x0, y0, x1, y1, z, h, lv, big);
    const m = lv <= 1 ? mat.thatch(mat.wood(st.wood)) : lv === 2 ? mat.slate('#5b4636', mat.wood(st.wood)) : mat.slate(st.roofC, mat.wood(st.wood));
    s.hip(x0, y0, x1, y1, z, h * 0.8, m, 0.14);
    s.box(x0 - 0.13, y0 - 0.13, z - 0.02, x1 + 0.13, y1 + 0.13, z + 0.005, mat.plain(tint(st.roofC, -0.3)));
    if (big && lv >= 4) { // tweede, lagere dakrand (mokoshi) en een nokversiering
      s.hip(x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1, z - 0.2, 0.08, m, 0);
      s.box(x0 - 0.1, y0 - 0.1, z - 0.215, x1 + 0.1, y1 + 0.1, z - 0.2, mat.plain(tint(st.roofC, -0.3)));
      s.cyl(cx, cy, 0.016, z + h * 0.8 - 0.03, z + h * 0.8 + 0.08, lv >= 5 ? mat.gold() : mat.metal('#3a3c40'));
      s.ell(cx, cy, z + h * 0.8 + 0.1, 0.028, 0.028, 0.035, lv >= 5 ? mat.gold() : mat.metal('#4d4f54'));
    }
    return z + h * 0.8 + (big && lv >= 4 ? 0.13 : 0);
  }
  // platte daken: Egypte (kroonlijst), Babylon (kantelen), Perzië (koepel)
  if (lv <= 1) { // eerste tijdperk: een plat dak met een rieten mat, nog zonder sierbanden
    s.box(x0 - 0.02, y0 - 0.02, z, x1 + 0.02, y1 + 0.02, z + 0.04, mat.wood(st.wood || '#8a6238'));
    s.box(x0 - 0.005, y0 - 0.005, z + 0.04, x1 + 0.005, y1 + 0.005, z + 0.07, mat.thatch());
    return z + 0.07;
  }
  s.box(x0 - 0.015, y0 - 0.015, z, x1 + 0.015, y1 + 0.015, z + 0.05, mat.plain(tint(st.plaster, -0.08)));
  if (st.trim) band(s, x0, y0, x1, y1, z - 0.05, 0.03, st.trim);
  if (st.trim2 && lv >= 3) band(s, x0, y0, x1, y1, z - 0.075, 0.018, st.trim2);
  if (kind === 'flat') {
    s.box(x0 - 0.04, y0 - 0.04, z + 0.05, x1 + 0.04, y1 + 0.04, z + 0.09, mat.plain(tint(st.stone, 0.1)));
    if (big && lv >= 4) { // holle kroonlijst: beschilderde band, op 5 een gouden rand
      s.box(x0 - 0.055, y0 - 0.055, z + 0.07, x1 + 0.055, y1 + 0.055, z + 0.1, lv >= 5 ? mat.gold() : mat.plain(st.trim || '#2f6fb5'));
      s.box(x0 - 0.06, y0 - 0.06, z + 0.1, x1 + 0.06, y1 + 0.06, z + 0.115, mat.plain(tint(st.stone, 0.15)));
      return z + 0.115;
    }
    return z + 0.09;
  }
  if (kind === 'crenel') {
    const w = 0.05; const top = z + 0.05; const merl = [];
    for (let x = x0; x < x1 - 0.01; x += 0.1) { merl.push([x, y1 - w, Math.min(x1, x + w), y1]); merl.push([x, y0, Math.min(x1, x + w), y0 + w]); }
    for (let y = y0; y < y1 - 0.01; y += 0.1) { merl.push([x1 - w, y, x1, Math.min(y1, y + w)]); merl.push([x0, y, x0 + w, Math.min(y1, y + w)]); }
    const step = big && lv >= 4; // getrapte kantelen (zoals in Babylon), op 5 met gouden kappen
    for (const [a0, b0, a1, b1] of merl) {
      s.box(a0, b0, top, a1, b1, top + 0.08, mat.brick(st.stone));
      if (step) s.box(a0 + 0.01, b0 + 0.01, top + 0.08, a1 - 0.01, b1 - 0.01, top + 0.12, lv >= 5 ? mat.gold() : mat.brick(tint(st.stone, 0.08)));
    }
    return top + (step ? 0.12 : 0.08);
  }
  // koepel op een trommel (tweede tijdperk: gepleisterd, daarna geglazuurd, op 4 een tegelband, op 5 verguld)
  const r = Math.min(x1 - x0, y1 - y0) * (o.domeR || 0.38);
  if (st.civ === 'turks') { // Turken: een lagere loden koepel op een trommel met raampjes, bovenaan een gouden halve maan
    const zd = z + 0.05 + r * 0.3;
    s.cyl(cx, cy, r * 1.02, z + 0.05, zd, mat.plaster(st.plaster, z, z + 1));
    if (lv >= 3) for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.39; s.box(cx + Math.cos(a) * r * 0.97 - 0.012, cy + Math.sin(a) * r * 0.97 - 0.012, zd - r * 0.22, cx + Math.cos(a) * r * 0.97 + 0.012, cy + Math.sin(a) * r * 0.97 + 0.012, zd - r * 0.06, 'win'); }
    if (lv >= 4) s.cyl(cx, cy, r * 1.04, zd - 0.03, zd, mat.glaze(st.trim2 || '#2a64a8', cx, cy));
    s.ell(cx, cy, zd, r, r, r * 0.92, lv === 2 ? mat.plaster(tint(st.plaster, -0.04), z, z + 1) : leadM(cx, cy), zd);
    return alem(s, cx, cy, zd + r * 0.9, lv >= 5 ? 1.2 : 1);
  }
  s.cyl(cx, cy, r * 1.02, z + 0.05, z + 0.05 + r * 0.35, mat.plaster(st.plaster, z, z + 1));
  if (lv >= 4) s.cyl(cx, cy, r * 1.04, z + 0.05 + r * 0.12, z + 0.05 + r * 0.26, mat.glaze(st.trim || '#1f9a9a', cx, cy));
  s.ell(cx, cy, z + 0.05 + r * 0.35, r, r, r * 1.15, lv === 2 ? mat.plaster(tint(st.plaster, -0.04), z, z + 1) : lv >= 5 ? mat.gold() : mat.glaze(st.roofC, cx, cy), z + 0.05 + r * 0.35);
  s.cyl(cx, cy, 0.012, z + r * 1.4, z + r * 1.62, mat.gold());
  s.ell(cx, cy, z + r * 1.66, 0.022, 0.022, 0.022, mat.gold());
  return z + r * 1.7;
}

// ---------- de nieuwe volkeren: hulpstukken voor daken en versiering ----------
// lood (Turkse koepels en torenspitsen): dof grijs metaal
const leadM = (cx = 0, cy = 0) => mat.glaze('#6f7780', cx, cy); // geribde loden platen
// Vikingen: graszoden (1) → houten spanen (2) → donkere spanen (3) → geteerde spanen (4-5); de kopse kant van planken
const vkRoofM = (lv, st) => (lv <= 1 ? { k: 'thatch', c: rgb('#71803c'), side: mat.wood(st.wood) }
  : { k: 'tiles', c: rgb(lv === 2 ? '#86653e' : lv === 3 ? '#5e4a34' : '#4a3a2a'), rh: 0.03, tw: 0.026, side: mat.wood(st.wood) });
// gekruiste windveren met drakenkoppen op beide kopse kanten van een zadeldak (Vikingen; op 5 verguld)
function dragonGables(s, x0, y0, x1, y1, z, h, along, lv) {
  const wm = lv >= 5 ? mat.gold() : mat.wood('#4e3420'); const hm = lv >= 5 ? mat.gold() : mat.wood('#6b4826');
  const oh = 0.07;
  const ends = along === 'x' ? [x0 - oh * 0.6, x1 + oh * 0.6] : [y0 - oh * 0.6, y1 + oh * 0.6];
  const c = along === 'x' ? (y0 + y1) / 2 : (x0 + x1) / 2; const w = (along === 'x' ? y1 - y0 : x1 - x0) / 2 + oh;
  const P = (e, a, zz) => (along === 'x' ? [e, a, zz] : [a, e, zz]);
  for (const e of ends) {
    for (const sg of [-1, 1]) {
      s.cap(P(e, c + sg * w * 0.96, z + 0.01), P(e, c - sg * 0.075, z + h + 0.07), 0.013, wm); // windveer, voorbij de nok gekruist
      const nk = P(e, c - sg * 0.085, z + h + 0.09);
      const hd = P(e, c - sg * 0.11, z + h + 0.13);
      s.cap(nk, hd, 0.016, hm); // hals
      s.ell(hd[0], hd[1], hd[2], 0.024, 0.024, 0.022, hm); // kop
      s.cap(hd, P(e, c - sg * 0.175, z + h + 0.135), 0.012, hm); // bovenkaak
      s.cap(P(e, c - sg * 0.12, z + h + 0.118), P(e, c - sg * 0.165, z + h + 0.105), 0.008, hm); // onderkaak (open bek)
      s.cap(P(e, c - sg * 0.1, z + h + 0.145), P(e, c - sg * 0.075, z + h + 0.17), 0.006, hm); // kam
    }
  }
}
// gouden halve maan (alem) op een staaf met bollen, op koepels en torenspitsen (Turken); geeft de top terug
function alem(s, x, y, z, k = 1) {
  const g = mat.gold();
  s.cyl(x, y, 0.007 * k, z - 0.01, z + 0.07 * k, g);
  s.ell(x, y, z + 0.025 * k, 0.016 * k, 0.016 * k, 0.014 * k, g);
  s.ell(x, y, z + 0.055 * k, 0.011 * k, 0.011 * k, 0.01 * k, g);
  const r = 0.028 * k; const zc = z + 0.1 * k;
  for (let a = -2.9; a <= -0.2; a += 0.45) s.ell(x + Math.cos(a) * r * 0.7071, y + Math.cos(a) * r * 0.7071, zc + Math.sin(a) * r, 0.007 * k, 0.007 * k, 0.007 * k, g);
  for (const a of [-2.9, -0.24]) s.ell(x + Math.cos(a) * r * 0.7071, y + Math.cos(a) * r * 0.7071, zc + Math.sin(a) * r + 0.004 * k, 0.005 * k, 0.005 * k, 0.006 * k, g);
  return zc + 0.012 * k;
}
// Chinees dak: schilddak met een brede overstek en opgekrulde hoeken, een rode dakrand, een nok met drakenvissen (chiwen),
// geglazuurde pannen: 1 riet, 2 grijze pannen, 3-4 groen, 5 keizerlijk geel. Vanaf 3 figuurtjes op de hoekgraten,
// vanaf 4 (grote daken) een tweede dakrand eronder, op 5 een gouden bol. Geeft de top terug.
const IMPERIAL = new Set(['tc', 'court', 'cathedral', 'monument']);
function cnRoof(s, st, x0, y0, x1, y1, z, h, lv, big) {
  const span = Math.min(x1 - x0, y1 - y0);
  const oh = Math.min(0.15, span * 0.32); const hh = h * 0.72;
  // keizerlijk geel op niveau 5 enkel voor het stadscentrum, het paleis, de kathedraal en het wonder (anders een gele stad)
  const col = lv === 2 ? '#6b6964' : lv >= 5 && IMPERIAL.has(st.type) ? '#d6a32a' : st.roofC || '#3f7a55';
  const m = lv <= 1 ? mat.thatch(mat.wood('#6b4a2b')) : mat.tiles(col, mat.wood(st.wood));
  const eave = mat.plain(lv <= 1 ? '#6b4a2b' : st.trim || '#a8281e');
  const dark = mat.plain(tint(col, -0.35));
  if (big && lv >= 4) { // tweede, lagere dakrand (dubbele dakrand)
    s.hip(x0 - oh * 0.8, y0 - oh * 0.8, x1 + oh * 0.8, y1 + oh * 0.8, z - 0.2, 0.08, m, 0);
    s.box(x0 - oh * 0.8, y0 - oh * 0.8, z - 0.222, x1 + oh * 0.8, y1 + oh * 0.8, z - 0.2, eave);
    band(s, x0, y0, x1, y1, z - 0.12, 0.12, '#2f6f8f');
  }
  s.hip(x0, y0, x1, y1, z, hh, m, oh);
  s.box(x0 - oh + 0.01, y0 - oh + 0.01, z - 0.024, x1 + oh - 0.01, y1 + oh - 0.01, z + 0.002, eave);
  if (lv >= 2) { // opgekrulde hoeken
    for (const [cx, cy, sx, sy] of [[x0, y0, -1, -1], [x1, y0, 1, -1], [x0, y1, -1, 1], [x1, y1, 1, 1]]) {
      const ex = cx + sx * oh; const ey = cy + sy * oh; const t = Math.max(0.6, Math.min(1, span / 0.5));
      s.cap([ex - sx * 0.05 * t, ey - sy * 0.05 * t, z + 0.02], [ex + sx * 0.03 * t, ey + sy * 0.03 * t, z + 0.09 * t], 0.014 * t, dark);
    }
  }
  // nok (bij een rechthoekig dak) met drakenvissen aan de uiteinden
  const a = x0 - oh; const b = x1 + oh; const c = y0 - oh; const d = y1 + oh; const hw = Math.min(b - a, d - c) / 2;
  const mx = (a + b) / 2; const my = (c + d) / 2; const zt = z + hh;
  const rid = b - a >= d - c ? [[a + hw, my], [b - hw, my]] : [[mx, c + hw], [mx, d - hw]];
  if (lv >= 2) {
    const [[ax, ay], [bx, by]] = rid;
    s.box(Math.min(ax, bx) - 0.02, Math.min(ay, by) - 0.02, zt - 0.02, Math.max(ax, bx) + 0.02, Math.max(ay, by) + 0.02, zt + 0.03, dark);
    if (big) for (const [ex, ey] of rid) { s.cap([ex, ey, zt + 0.02], [ex, ey, zt + 0.09], 0.02, lv >= 5 ? mat.gold() : dark); s.ell(ex, ey, zt + 0.1, 0.026, 0.026, 0.02, lv >= 5 ? mat.gold() : dark); }
  }
  if (big && lv >= 3) { // figuurtjes op de hoekgraten
    for (const [cx, cy, sx, sy] of [[a, c, 1, 1], [b, c, -1, 1], [a, d, 1, -1], [b, d, -1, -1]]) {
      for (const f of [0.16, 0.26, 0.36]) s.ell(cx + sx * hw * f, cy + sy * hw * f, z + hh * f + 0.02, 0.014, 0.014, 0.018, lv >= 5 ? mat.gold() : dark);
    }
  }
  if (lv >= 5 && big) { s.cyl(mx, my, 0.012, zt, zt + 0.1, mat.gold()); s.ell(mx, my, zt + 0.12, 0.035, 0.035, 0.035, mat.gold()); return zt + 0.16; }
  return zt + (big && lv >= 2 ? 0.12 : 0.03);
}
// slanke Turkse toren (minaret): stenen voet, witte schacht met balkons (sherefe), een hoge loden spits en een halve maan
function ottMinaret(s, x, y, hh, lv, balconies = 2) {
  s.box(x - 0.075, y - 0.075, 0, x + 0.075, y + 0.075, 0.16, mat.stone('#cfc4ad'));
  s.cyl(x, y, 0.052, 0.16, hh, mat.stone('#ece5d6'));
  for (let k = 1; k <= balconies; k++) {
    const zb = 0.16 + (hh - 0.16) * (k / (balconies + 0.35));
    s.cyl(x, y, 0.078, zb - 0.025, zb, mat.stone('#ddd3bd'));
    s.cyl(x, y, 0.082, zb, zb + 0.035, mat.plain(lv >= 5 ? '#d4a017' : '#cfc4ad'));
  }
  s.cyl(x, y, 0.046, hh, hh + 0.06, mat.stone('#ece5d6'));
  s.cone(x, y, 0.058, hh + 0.06, hh + 0.36, leadM(x, y));
  return alem(s, x, y, hh + 0.36, lv >= 5 ? 1.15 : 0.9);
}

function door(s, face, c, a0, a1, z0, z1, st) {
  s.win(face, c, a0, a1, z0, z1, mat.door(st.wall === 'shoji' ? '#3a2a20' : '#6b4224'));
}
function barrel(s, x, y) {
  s.cyl(x, y, 0.045, 0, 0.13, mat.wood('#7d5128'));
  s.cyl(x, y, 0.047, 0.03, 0.045, mat.metal('#4d4f54'));
  s.cyl(x, y, 0.047, 0.095, 0.11, mat.metal('#4d4f54'));
}
function crate(s, x, y, w = 0.07, z = 0) { s.box(x - w, y - w, z, x + w, y + w, z + w * 1.6, mat.wood('#a8743f')); }
function sacks(s, x, y) { for (const [dx, dy, dz] of [[0, 0, 0], [0.07, 0.02, 0], [0.035, 0.01, 0.06]]) s.ell(x + dx, y + dy, 0.045 + dz, 0.045, 0.04, 0.05, mat.plain('#cdb88c')); }
function logPile(s, x, y, n = 3) {
  for (let k = 0; k < n; k++) s.hcyl('x', y - 0.06 + k * 0.06, 0.035, 0.032, x - 0.16, x + 0.16, mat.logs('#7a5129'));
  s.hcyl('x', y - 0.03, 0.09, 0.032, x - 0.15, x + 0.15, mat.logs('#6b4826'));
  s.hcyl('x', y + 0.03, 0.09, 0.032, x - 0.15, x + 0.15, mat.logs('#7a5129'));
}
function flagPole(s, x, y, z0, h) { s.cyl(x, y, 0.012, z0, z0 + h, mat.wood('#5a3a1e')); return [x, y, z0 + h]; }
function window2(s, face, c, a, z, w = 0.11, h = 0.15) { s.win(face, c, a, a + w, z, z + h); }

// ---------- hulpstukken voor de niveaus ----------
// gezaagde planken op een stapel (langs x)
function planks(s, x, y, n = 4) {
  for (let k = 0; k < n; k++) {
    const z = k * 0.025; const o = (k % 2) * 0.012;
    s.box(x - 0.13 + o, y - 0.06, z, x + 0.13 + o, y - 0.01, z + 0.022, mat.wood(k % 2 ? '#c39a64' : '#b58a55'));
    s.box(x - 0.13 - o, y + 0.01, z, x + 0.13 - o, y + 0.06, z + 0.022, mat.wood(k % 2 ? '#b58a55' : '#c39a64'));
  }
}
// gehouwen steenblokken op een stapel
function blocks(s, x, y, n, c = '#d3cbb8') {
  const P = [[0, 0, 0], [0.095, 0, 0], [0, 0.085, 0], [0.095, 0.085, 0], [0.047, 0.042, 0.075], [0.047, 0.042, 0.15]];
  for (let k = 0; k < Math.min(n, P.length); k++) { const [dx, dy, z] = P[k]; s.box(x + dx - 0.042, y + dy - 0.038, z, x + dx + 0.042, y + dy + 0.038, z + 0.072, mat.stone(k % 2 ? c : '#c9c0ab')); }
}
// hijsbalk (galg) met een touw en een last
function hoist(s, x, y, h, load = 'crate', dir = 1) {
  const e = x + dir * 0.18;
  s.box(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, h, mat.wood('#5a3a1e'));
  s.box(Math.min(x, e) - 0.02, y - 0.02, h - 0.04, Math.max(x, e) + 0.02, y + 0.02, h, mat.wood('#5a3a1e'));
  s.cap([x + dir * 0.02, y, h - 0.12], [x + dir * 0.1, y, h - 0.03], 0.008, mat.wood('#6b4523'));
  s.cap([e, y, h - 0.04], [e, y, h * 0.45], 0.004, mat.plain('#cdbb92'));
  if (load === 'crate') s.box(e - 0.04, y - 0.04, h * 0.37, e + 0.04, y + 0.04, h * 0.45, mat.wood('#a8743f'));
  else s.ell(e, y, h * 0.41, 0.04, 0.035, 0.05, mat.plain('#cdb88c'));
}
// lantaarn op een paal
function lampPost(s, x, y, h = 0.36) {
  s.cyl(x, y, 0.01, 0, h, mat.wood('#3e2a18'));
  s.box(x - 0.022, y - 0.022, h, x + 0.022, y + 0.022, h + 0.05, mat.plain('#ffd27a', true));
  s.hip(x - 0.03, y - 0.03, x + 0.03, y + 0.03, h + 0.05, 0.035, mat.metal('#3a3c40'), 0);
}
// klein gebouwtje (muren + dak in de stijl van het volk); geeft de top terug
function hut(s, st, x0, y0, x1, y1, h, level, along = 'x', wall = null) {
  s.box(x0 - 0.015, y0 - 0.015, 0, x1 + 0.015, y1 + 0.015, 0.04, mat.stone(st.base));
  walls(s, st, x0, y0, x1, y1, 0.04, h, wall ? { wall } : {});
  return roof(s, st, x0 - 0.01, y0 - 0.01, x1 + 0.01, y1 + 0.01, h, Math.min(0.26, (x1 - x0 + y1 - y0) * 0.28), along, { level });
}
// gouden windwijzer / piek
function goldVane(s, x, y, z, h = 0.14) {
  s.cyl(x, y, 0.007, z, z + h, mat.metal('#3a3c40'));
  s.box(x - 0.045, y - 0.004, z + h - 0.035, x + 0.045, y + 0.004, z + h - 0.015, mat.gold());
  s.ell(x, y, z + h + 0.01, 0.018, 0.018, 0.018, mat.gold());
}
// hekje van paaltjes met twee latten tussen twee punten (langs x of y)
function fenceLine(s, ax, ay, bx, by, h = 0.16, c = '#7a5129') {
  const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 0.12));
  for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n; const y = ay + ((by - ay) * k) / n; s.box(x - 0.01, y - 0.01, 0, x + 0.01, y + 0.01, h, mat.wood(c)); }
  for (const z of [h * 0.45, h * 0.85]) s.box(Math.min(ax, bx) - 0.006, Math.min(ay, by) - 0.006, z, Math.max(ax, bx) + 0.006, Math.max(ay, by) + 0.006, z + 0.016, mat.wood('#8a5f33'));
}

// ---------- gebouwen ----------

function house(s, st, L) {
  const A = {};
  // Turkse huizen: een schilddak van rode pannen met een brede overstek (geen koepel zoals in Perzië), vanaf 3 een erker
  const tk = st.civ === 'turks';
  const hr = (lv) => (tk ? { roof: 'hip', mat: lv <= 1 ? mat.thatch(mat.wood('#7a5a34')) : mat.tiles('#a9472f', mat.wood('#7a5a34')) } : {});
  if (L <= 1) {
    const x0 = -0.3; const x1 = 0.3; const y0 = -0.24; const y1 = 0.24; const h = 0.4;
    s.box(x0, y0, 0, x1, y1, 0.06, mat.stone(st.base));
    walls(s, st, x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01, 0.06, h);
    const top = roof(s, st, x0, y0, x1, y1, h, 0.36, 'x', { level: 1, ...hr(1) });
    door(s, 'y', y1 - 0.01, -0.07, 0.07, 0.06, 0.3, st);
    window2(s, 'x', x1 - 0.01, -0.09, 0.16, 0.12, 0.12);
    barrel(s, x1 + 0.08, y1 - 0.05);
    A.smoke = [0.1, -0.05, top];
  } else if (L === 2) {
    const x0 = -0.36; const x1 = 0.36; const y0 = -0.28; const y1 = 0.28; const h = 0.52;
    s.box(x0, y0, 0, x1, y1, 0.1, mat.stone(st.base));
    walls(s, st, x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01, 0.1, h);
    const chim = st.roof === 'gable' && st.civ !== 'vikings'; // Vikingen: een rookgat in het dak, geen schoorsteen
    if (chim) s.box(0.14, -0.2, h, 0.25, -0.09, h + 0.52, mat.stone('#8f887c'));
    const top = roof(s, st, x0, y0, x1, y1, h, 0.42, 'x', { level: 2, ...hr(2) });
    door(s, 'y', y1 - 0.01, -0.07, 0.07, 0.1, 0.37, st);
    window2(s, 'y', y1 - 0.01, 0.16, 0.24); window2(s, 'y', y1 - 0.01, -0.29, 0.24);
    window2(s, 'x', x1 - 0.01, -0.12, 0.22);
    barrel(s, x1 + 0.07, y1 - 0.02); barrel(s, x1 + 0.08, y1 - 0.13);
    A.smoke = chim ? [0.195, -0.145, h + 0.52] : [0, 0, top];
  } else {
    const x0 = -0.38; const x1 = 0.38; const y0 = -0.32; const y1 = 0.32; const h = 0.76;
    facade(s.box(x0, y0, 0, x1, y1, 0.34, mat.stone(st.stone)), {});
    walls(s, st, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, 0.34, h);
    const chim = st.roof === 'gable' && st.civ !== 'vikings';
    if (chim) s.box(-0.26, -0.22, h, -0.14, -0.1, h + 0.62, mat.stone('#8f887c'));
    const top = roof(s, st, x0 - (tk ? 0.06 : 0.02), y0 - (tk ? 0.06 : 0.02), x1 + (tk ? 0.2 : 0.02), y1 + (tk ? 0.06 : 0.02), h, 0.46, 'y', { level: Math.max(3, L), ...hr(Math.max(3, L)) });
    door(s, 'y', y1, -0.07, 0.07, 0.02, 0.29, st);
    window2(s, 'y', y1 + 0.02, -0.3, 0.46, 0.12, 0.17); window2(s, 'y', y1 + 0.02, 0.17, 0.46, 0.12, 0.17);
    window2(s, 'y', y1, 0.17, 0.1, 0.12, 0.15);
    if (tk) { // erker (cumba): de bovenverdieping springt uit op schoren, met een rij ramen met houten luiken
      const ex = x1 + 0.02; const e1 = ex + 0.14;
      s.box(ex, -0.26, 0.42, e1, 0.2, h, mat.plaster(tint(st.plaster, 0.02), 0.42, h));
      s.box(ex, -0.27, h - 0.03, e1 + 0.01, 0.21, h, mat.wood('#5a3a1e'));
      s.box(ex, -0.27, 0.41, e1 + 0.01, 0.21, 0.43, mat.wood('#5a3a1e'));
      for (const a of [-0.22, -0.07, 0.08]) { s.win('x', e1, a, a + 0.1, 0.5, 0.66); s.box(e1, a - 0.012, 0.49, e1 + 0.008, a + 0.112, 0.5, mat.wood('#6b4523')); }
      for (const a of [-0.24, 0.18]) s.cap([ex, a, 0.3], [e1 - 0.02, a, 0.42], 0.012, mat.wood('#5a3a1e'));
    } else { window2(s, 'x', x1 + 0.02, -0.22, 0.46, 0.12, 0.17); window2(s, 'x', x1 + 0.02, 0.07, 0.46, 0.12, 0.17); }
    window2(s, 'x', x1, -0.05, 0.1, 0.12, 0.15);
    A.smoke = chim ? [-0.2, -0.16, h + 0.62] : [0, 0, top];
    if (L >= 4) { // een aanbouw met een eigen dakje aan de voorkant, bloembakken onder de ramen
      walls(s, st, 0.1, y1 + 0.02, x1, y1 + 0.13, 0.0, 0.34);
      roof(s, st, 0.08, y1, x1 + 0.02, y1 + 0.15, 0.34, 0.12, 'x', { level: Math.max(3, L), ...hr(Math.max(3, L)) });
      window2(s, 'y', y1 + 0.13, 0.2, 0.1, 0.1, 0.14);
      for (const a of [-0.3, 0.17]) {
        s.box(a - 0.005, y1 + 0.02, 0.43, a + 0.125, y1 + 0.07, 0.46, mat.wood('#6b4523'));
        for (let k = 0; k < 4; k++) s.ell(a + 0.015 + k * 0.03, y1 + 0.045, 0.475, 0.016, 0.016, 0.016, mat.plain(['#d9483b', '#f2c94c', '#e86f9a', '#ffffff'][k]));
      }
      for (const a of tk ? [] : [-0.22, 0.07]) {
        s.box(x1 + 0.02, a - 0.005, 0.43, x1 + 0.07, a + 0.125, 0.46, mat.wood('#6b4523'));
        for (let k = 0; k < 4; k++) s.ell(x1 + 0.045, a + 0.015 + k * 0.03, 0.475, 0.016, 0.016, 0.016, mat.plain(['#f2c94c', '#d9483b', '#ffffff', '#b48cf0'][k]));
      }
    }
    if (L >= 5) { // hoektorentje met een gouden windwijzer, lantaarns bij de deur
      s.cyl(x0, y1, 0.09, 0, h + 0.25, roundM(st, 0, h + 0.25));
      const tt = turretTop(s, st, x0, y1, 0.09, h + 0.25, 0.3);
      goldVane(s, x0, y1, tt);
      window2(s, 'y', y1 + 0.085, x0 - 0.03, h - 0.1, 0.06, 0.1);
      for (const a of [-0.13, 0.13]) lampPost(s, a, y1 + 0.1, 0.32);
    }
  }
  return A;
}

// Houthakkerskamp: 1 afdakje met riet; 2 grotere loods met pannen en planken wanden; 3 gesloten werkplaats op een
// stenen voet met een zaagbok; 4 hijsbalk, gezaagde planken en een kar; 5 een torentje met vaandel en gouden piek.
function lumber(s, st, L) {
  const W = '#6b4523';
  const x0 = -0.4; const y0 = -0.4; const x1 = L >= 2 ? 0.14 : 0.02; const y1 = L >= 2 ? 0.14 : 0.02;
  const h = [0, 0.32, 0.42, 0.5, 0.56, 0.6][L];
  const z0 = L >= 3 ? 0.06 : 0;
  if (L >= 3) s.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, z0, mat.stone(st.base));
  const posts = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]];
  if (L >= 2) posts.push([(x0 + x1) / 2, y1]);
  for (const [x, y] of posts) s.box(x - 0.024, y - 0.024, z0, x + 0.024, y + 0.024, h, mat.wood(W));
  if (L === 1) s.box(x0, y0 - 0.02, 0, x1, y0 + 0.01, h * 0.45, mat.wood('#7a5129'));
  else if (L === 2) { s.box(x0, y0 - 0.02, 0, x1, y0 + 0.01, h, mat.wood('#7a5129')); s.box(x0 - 0.02, y0, 0, x0 + 0.01, y1, h, mat.wood('#7a5129')); }
  else {
    // achteraan een gesloten werkplaats
    walls(s, st, x0, y0, x1, y0 + 0.22, z0, h, { wall: st.wall === 'timber' ? (L >= 4 ? 'stone' : 'timber') : st.wall });
    door(s, 'y', y0 + 0.22, -0.24, -0.1, z0, z0 + 0.28, st);
    window2(s, 'x', x1, -0.36, z0 + 0.16, 0.08, 0.1);
  }
  const rk = st.roof === 'gable' || st.roof === 'greek' || st.roof === 'pagoda' ? st.roof : 'flat'; // platte daken: Egypte, Babylon, Perzië
  const top = roof(s, st, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, h, 0.2 + L * 0.03, 'x', { level: L, roof: rk });
  logPile(s, -0.17, L >= 3 ? -0.02 : -0.14, L >= 2 ? 3 : 2);
  logPile(s, 0.28, 0.0, L >= 2 ? 4 : 2);
  s.cyl(0.25, 0.32, 0.06, 0, 0.09, mat.logs('#8a6238'));
  s.box(0.245, 0.295, 0.09, 0.255, 0.305, 0.2, mat.wood(W));
  if (L >= 3) { // zaagbok met een stam en een zaag
    for (const x of [-0.3, -0.06]) for (const d of [-0.045, 0.045]) s.cap([x - 0.05, 0.3 + d, 0], [x + 0.05, 0.3 - d, 0.18], 0.01, mat.wood(W));
    s.hcyl('x', 0.3, 0.2, 0.038, -0.36, 0.02, mat.logs('#8a6238'));
    s.box(-0.19, 0.285, 0.18, -0.18, 0.315, 0.34, mat.metal('#9aa3ad'));
  }
  if (L >= 4) { // hijsbalk, planken en een kar
    planks(s, 0.3, -0.3, 5);
    hoist(s, 0.42, -0.06, 0.62, 'crate', -1);
    s.box(0.04, 0.34, 0.05, 0.2, 0.44, 0.1, mat.wood('#7a5129'));
    for (const x of [0.07, 0.17]) s.hcyl('y', x, 0.045, 0.04, 0.33, 0.45, mat.wood('#4a3220'));
  }
  let flag = null;
  if (L >= 5) { // zagerij met een torentje
    const tx = -0.3; const ty = -0.3;
    walls(s, st, tx - 0.09, ty - 0.09, tx + 0.09, ty + 0.09, h - 0.05, top + 0.22);
    window2(s, 'y', ty + 0.09, tx - 0.03, top + 0.02, 0.06, 0.1);
    const tt = turretTop(s, st, tx, ty, 0.1, top + 0.22, 0.28);
    goldVane(s, tx, ty, tt);
    bannerCloth(s, x1 + 0.06, y1 + 0.06, 0.26, 0.24, st.trim || '#7a2b2b');
    flag = flagPole(s, x1 - 0.02, y0 + 0.04, top - 0.04, 0.3);
  }
  return flag ? { flag } : {};
}

// een hoop gefacetteerde rotsblokken (zoals de losse rotsen in de stad)
function rocks(s, cx, cy, R, H, c, seed) {
  let k = seed;
  const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
  rockShape(s, seed, cx, cy, R * 0.8, R * 0.7, H, mat.rock(c));
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2; const d = R * (0.35 + r() * 0.5);
    const rr = R * (0.28 + r() * 0.3);
    rockShape(s, seed * 13 + i, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.9, rr, rr * (0.7 + r() * 0.4), H * (0.35 + r() * 0.45), mat.rock(c));
  }
}

// Steengroeve: 1 rotsen met een paar blokken; 2 een plankier, kist en meer blokken; 3 een houten kraan;
// 4 een stenen werkhuisje en een kar met blokken; 5 een gebeeldhouwde zuil, vaandel en gouden piek op de kraan.
function quarry(s, st, L) {
  rocks(s, -0.12, -0.14, 0.3 + L * 0.012, 0.3 + L * 0.02, '#a29d92', 7);
  for (let k = 0; k < Math.min(3, L); k++) s.box(-0.24 + k * 0.03, 0.04 - k * 0.09, k * 0.09, 0.1 - k * 0.03, 0.18 - k * 0.09, (k + 1) * 0.09, mat.rock(k % 2 ? '#aaa496' : '#b3ada0'));
  blocks(s, 0.22, 0.2, L >= 3 ? 6 : L >= 2 ? 4 : 2);
  if (L >= 2) {
    for (const x of [-0.02, 0.18]) s.box(x - 0.012, 0.31, 0, x + 0.012, 0.33, 0.12, mat.wood('#6b4523'));
    s.box(-0.04, 0.3, 0.12, 0.2, 0.36, 0.14, mat.wood('#8a5f33'));
    crate(s, -0.2, 0.36, 0.05);
    s.cap([0.36, 0.0, 0], [0.4, 0.04, 0.2], 0.008, mat.wood('#6b4523')); // houweel tegen de rots
    s.cap([0.37, -0.02, 0.2], [0.43, 0.08, 0.19], 0.01, mat.metal('#8e959f'));
  }
  let flag = null;
  if (L >= 3) { // kraan met tredmolen
    const cx = -0.36; const cy = 0.22; const ch = 0.75 + L * 0.05;
    s.box(cx - 0.025, cy - 0.025, 0, cx + 0.025, cy + 0.025, ch, mat.wood('#5a3a1e'));
    s.cap([cx, cy, ch - 0.04], [cx + 0.34, cy - 0.06, ch + 0.08], 0.016, mat.wood('#6b4523'));
    s.cap([cx + 0.32, cy - 0.06, ch + 0.06], [cx + 0.32, cy - 0.06, 0.3], 0.004, mat.plain('#cdbb92'));
    s.box(cx + 0.27, cy - 0.11, 0.2, cx + 0.37, cy - 0.01, 0.3, mat.stone('#d3cbb8'));
    s.hcyl('y', cx + 0.06, 0.12, 0.11, cy - 0.04, cy, mat.wood('#7a5129'));
    if (L >= 5) goldVane(s, cx, cy, ch);
  }
  if (L >= 4) { // werkhuisje en een kar met blokken
    hut(s, st, 0.14, -0.44, 0.42, -0.2, 0.32, 2, 'x');
    door(s, 'y', -0.2, 0.22, 0.32, 0.04, 0.26, st);
    s.box(-0.02, 0.36, 0.06, 0.16, 0.46, 0.12, mat.wood('#7a5129'));
    for (const x of [0.01, 0.13]) s.hcyl('y', x, 0.05, 0.045, 0.35, 0.47, mat.wood('#4a3220'));
    s.box(0.03, 0.38, 0.12, 0.1, 0.44, 0.18, mat.stone('#d3cbb8'));
  }
  if (L >= 5) { // gebeeldhouwde zuil met een gouden bol en een vaandel
    s.box(0.36, 0.3, 0, 0.46, 0.4, 0.06, mat.stone('#c9c0ab'));
    s.cyl(0.41, 0.35, 0.035, 0.06, 0.5, mat.stone('#e6dfcf'));
    s.box(0.37, 0.31, 0.5, 0.45, 0.39, 0.54, mat.stone('#d3cbb8'));
    s.ell(0.41, 0.35, 0.58, 0.035, 0.035, 0.04, mat.gold());
    flag = flagPole(s, 0.28, -0.32, 0.36, 0.3);
  }
  return flag ? { flag } : {};
}

// Goudmijn: 1 ingang met stutten en een karretje; 2 een dakje boven de ingang, rails en een lantaarn; 3 een schachttoren
// met een wiel; 4 een smeltoven met schoorsteen en baren goud; 5 een schatkamertje met een gouden dak en een vaandel.
function goldmine(s, st, L) {
  rocks(s, -0.04, -0.12, 0.34 + L * 0.012, 0.36 + L * 0.025, '#8a8274', 11);
  const nug = [[-0.18, 0.12, 0.2], [0.12, 0.2, 0.18], [-0.05, -0.1, 0.36], [0.28, -0.05, 0.25], [-0.25, -0.2, 0.3], [0.05, -0.25, 0.42]];
  for (let k = 0; k < Math.min(nug.length, 2 + L); k++) { const [x, y, z] = nug[k]; s.ell(x, y, z, 0.03, 0.03, 0.03, mat.gold()); }
  // stutten van de mijningang
  const eh = L >= 2 ? 0.34 : 0.3;
  s.box(-0.14, 0.18, 0, -0.1, 0.32, eh, mat.wood('#6b4523'));
  s.box(0.06, 0.18, 0, 0.1, 0.32, eh, mat.wood('#6b4523'));
  s.box(-0.16, 0.18, eh - 0.02, 0.12, 0.32, eh + 0.03, mat.wood('#5a3a1e'));
  s.box(-0.1, 0.25, 0, 0.06, 0.31, eh - 0.03, mat.plain('#14100c'));
  if (L >= 2) {
    s.gable(-0.18, 0.16, 0.14, 0.36, eh + 0.03, 0.1, 'y', L >= 3 ? mat.slate('#5c6370') : mat.tiles('#9a4630'), 0.02);
    for (const x of [-0.06, 0.02]) s.box(x - 0.006, 0.3, 0, x + 0.006, 0.47, 0.012, mat.metal('#6e747c')); // rails
    lampPost(s, 0.15, 0.36, 0.3);
  }
  // karretje met goud
  const cy = L >= 2 ? 0.4 : 0.3; const cx = L >= 2 ? -0.02 : 0.27;
  s.box(cx - 0.08, cy - 0.06, 0.05, cx + 0.08, cy + 0.06, 0.12, mat.wood('#7a5129'));
  for (const dx of [-0.06, 0.06]) s.hcyl('y', cx + dx, 0.04, 0.035, cy - 0.07, cy + 0.07, mat.wood('#4a3220'));
  for (const [dx, dy] of [[-0.04, -0.02], [0.01, 0.02], [0.05, -0.02], [-0.02, 0.01]]) s.ell(cx + dx, cy + dy, 0.13, 0.03, 0.03, 0.025, mat.gold());
  let glow = null; let flag = null;
  if (L >= 3) { // schachttoren met een wiel
    const tx = -0.3; const ty = -0.28; const th = 0.8 + (L - 3) * 0.08;
    for (const [dx, dy] of [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]]) s.cap([tx + dx * 1.4, ty + dy * 1.4, 0.2], [tx + dx * 0.4, ty + dy * 0.4, th], 0.014, mat.wood('#5a3a1e'));
    s.box(tx - 0.06, ty - 0.06, th - 0.03, tx + 0.06, ty + 0.06, th, mat.wood('#6b4523'));
    s.hcyl('y', tx, th + 0.06, 0.07, ty - 0.012, ty + 0.012, mat.metal('#4d4f54'));
    s.cap([tx + 0.07, ty, th + 0.06], [tx + 0.07, ty, 0.3], 0.004, mat.plain('#cdbb92'));
  }
  if (L >= 4) { // smeltoven en baren goud
    s.box(0.2, 0.12, 0, 0.42, 0.3, 0.2, mat.stone('#7a7368'));
    s.cyl(0.36, 0.17, 0.045, 0.2, 0.56, mat.stone('#857f74'));
    s.box(0.22, 0.295, 0.04, 0.32, 0.305, 0.12, mat.plain('#ff8a2a', true));
    for (let k = 0; k < 3; k++) s.box(0.24 + k * 0.05, 0.36, 0, 0.28 + k * 0.05, 0.42, 0.025, mat.gold());
    s.box(0.26, 0.37, 0.025, 0.3, 0.41, 0.05, mat.gold());
    glow = [0.27, 0.31, 0.08];
  }
  if (L >= 5) { // schatkamertje met een gouden dak
    walls(s, st, 0.16, -0.44, 0.42, -0.2, 0.0, 0.34, { wall: st.wall === 'timber' ? 'stone' : st.wall });
    s.hip(0.14, -0.46, 0.44, -0.18, 0.34, 0.18, mat.gold(), 0.02);
    door(s, 'y', -0.2, 0.25, 0.33, 0.0, 0.24, st);
    flag = flagPole(s, 0.29, -0.32, 0.52, 0.3);
  }
  const A = {};
  if (glow) A.glow = glow;
  if (flag) A.flag = flag;
  return A;
}

// Opslagplaats: 1 houten schuur met riet; 2 groter, pannen en een stenen voet; 3 stenen onderbouw, leien en een
// hijsbalk; 4 een vleugel ernaast en een kar; 5 een koepeltje met een gouden windwijzer.
function storage(s, st, L) {
  const x0 = -0.38; const y0 = -0.36; const x1 = L >= 2 ? 0.28 : 0.18; const y1 = L >= 2 ? 0.24 : 0.12;
  const h = [0, 0.36, 0.46, 0.58, 0.62, 0.68][L];
  s.box(x0, y0, 0, x1, y1, L >= 2 ? 0.08 : 0.04, L >= 2 ? mat.stone(st.base) : mat.wood('#6b4523'));
  const z0 = L >= 2 ? 0.08 : 0.04;
  if (L >= 3) {
    walls(s, st, x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01, z0, 0.28, { wall: st.wall === 'timber' ? 'stone' : st.wall });
    walls(s, st, x0 + 0.015, y0 + 0.015, x1 - 0.015, y1 - 0.015, 0.28, h, { wall: st.wall === 'timber' ? 'timber' : st.wall });
  } else walls(s, st, x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01, z0, h, { wall: st.wall === 'timber' ? 'wood' : st.wall });
  const top = roof(s, st, x0, y0, x1, y1, h, 0.32 + L * 0.02, 'y', { level: L });
  door(s, 'y', y1 - 0.01, -0.14, 0.06, z0, z0 + 0.28, st);
  window2(s, 'x', x1 - 0.01, -0.14, h - 0.2, 0.1, 0.1);
  if (L >= 2) window2(s, 'y', y1 - 0.01, 0.12, h - 0.2, 0.08, 0.1);
  sacks(s, -0.25, y1 + 0.12);
  if (L < 4) { crate(s, x1 + 0.08, 0.1); if (L >= 2) crate(s, x1 + 0.1, -0.06, 0.06); } else { crate(s, 0.36, 0.36); crate(s, 0.24, 0.4, 0.05); }
  if (L >= 2) barrel(s, 0.1, y1 + 0.13);
  if (L >= 3) hoist(s, -0.02, y1 + 0.02, h + 0.12, 'sack');
  if (L >= 4) { // vleugel aan de zijkant en een kar
    walls(s, st, x1, y0 + 0.08, 0.44, y1 - 0.12, z0, h * 0.62, { wall: st.wall === 'timber' ? 'timber' : st.wall });
    roof(s, st, x1 - 0.01, y0 + 0.06, 0.46, y1 - 0.1, h * 0.62, 0.16, 'x', { level: Math.max(3, L) });
    door(s, 'x', 0.44, -0.14, -0.02, z0, z0 + 0.22, st);
    for (const [x, z] of [[-0.06, 0], [0.04, 0], [-0.01, 0.13]]) { s.cyl(x, 0.42, 0.045, z, z + 0.13, mat.wood('#7d5128')); s.cyl(x, 0.42, 0.047, z + 0.03, z + 0.045, mat.metal('#4d4f54')); }
  }
  if (L >= 5) { // koepeltje op de nok
    const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
    walls(s, st, cx - 0.07, cy - 0.07, cx + 0.07, cy + 0.07, top - 0.12, top + 0.1);
    const tt = turretTop(s, st, cx, cy, 0.075, top + 0.1, 0.18);
    goldVane(s, cx, cy, tt);
  }
  return {};
}

// Kazerne: 1 houten hal met riet; 2 stenen hal met pannen en een tweede oefenpop; 3 leien en een omheind oefenplein;
// 4 een vleugel achteraan; 5 een hoektoren met kantelen.
function barracks(s, st, L) {
  const x0 = -0.4; const x1 = 0.3; const y0 = -0.36; const y1 = 0.16; const h = 0.42 + L * 0.06;
  s.box(x0, y0, 0, x1, y1, 0.1, mat.stone(st.base));
  walls(s, st, x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01, 0.1, h, { wall: st.wall === 'timber' ? (L >= 2 ? 'stone' : 'timber') : st.wall });
  const top = roof(s, st, x0, y0, x1, y1, h, 0.3 + L * 0.02, 'x', { level: L });
  door(s, 'y', y1 - 0.01, -0.12, 0.06, 0.1, 0.4, st);
  window2(s, 'y', y1 - 0.01, 0.14, 0.26, 0.09, 0.13); window2(s, 'y', y1 - 0.01, -0.33, 0.26, 0.09, 0.13);
  window2(s, 'x', x1 - 0.01, -0.2, 0.26, 0.09, 0.13);
  // wapenrek en strooien poppen
  for (let k = 0; k < 4; k++) s.box(0.36 + k * 0.025, 0.26, 0, 0.37 + k * 0.025, 0.27, 0.42, mat.wood('#6b4523'));
  s.box(0.35, 0.25, 0.3, 0.46, 0.28, 0.32, mat.wood('#5a3a1e'));
  const dummies = L >= 2 ? [[-0.3, 0.36], [-0.12, 0.38]] : [[-0.3, 0.36]];
  for (const [x, y] of dummies) trainingDummy(s, x, y);
  if (L >= 3) { fenceLine(s, -0.44, 0.46, 0.44, 0.46, 0.14); fenceLine(s, -0.44, 0.22, -0.44, 0.46, 0.14); }
  if (L >= 4) { // vleugel aan de rechterkant
    walls(s, st, x1 - 0.01, y0 + 0.02, 0.46, y1 - 0.18, 0.0, h * 0.72, { wall: st.wall === 'timber' ? 'stone' : st.wall });
    roof(s, st, x1 - 0.03, y0, 0.48, y1 - 0.16, h * 0.72, 0.16, 'y', { level: Math.max(3, L) });
    door(s, 'y', y1 - 0.18, 0.34, 0.42, 0.0, 0.24, st);
    window2(s, 'x', 0.46, -0.28, h * 0.4, 0.08, 0.12);
  }
  if (L >= 5) { // hoektoren met kantelen (vooraan links)
    const tx = x0 + 0.02; const ty = y1 + 0.02; const th = h + 0.45;
    s.cyl(tx, ty, 0.11, 0, th, roundM(st, 0, th));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; s.box(tx + Math.cos(a) * 0.1 - 0.02, ty + Math.sin(a) * 0.1 - 0.02, th, tx + Math.cos(a) * 0.1 + 0.02, ty + Math.sin(a) * 0.1 + 0.02, th + 0.06, towerM(st)); }
    window2(s, 'y', ty + 0.11, tx - 0.03, th - 0.2, 0.06, 0.1);
    return { flag: flagPole(s, tx, ty, th, 0.35) };
  }
  return { flag: flagPole(s, x1 - 0.06, y0 + 0.06, top - 0.1, 0.5) };
}

// Schietbaan: 1 houten hut met riet en één schijf; 2 pannen, twee schijven en een boogrek; 3 een overdekte schietstand en
// drie schijven; 4 een houten uitkijkpost; 5 een stenen toren met vaandel en een gouden schijf.
function range(s, st, L) {
  const x0 = -0.4; const x1 = L >= 2 ? 0.08 : 0.0; const y0 = -0.4; const y1 = L >= 2 ? 0.08 : 0.0; const h = 0.36 + L * 0.05;
  s.box(x0, y0, 0, x1, y1, 0.06, L >= 3 ? mat.stone(st.base) : mat.wood('#6b4523'));
  walls(s, st, x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01, 0.06, h, { wall: st.wall === 'timber' ? (L >= 3 ? 'timber' : 'wood') : st.wall });
  const top = roof(s, st, x0, y0, x1, y1, h, 0.28, 'y', { level: L });
  door(s, 'y', y1 - 0.01, -0.24, -0.1, 0.06, 0.32, st);
  const targets = L >= 3 ? [[0.32, -0.24], [0.36, 0.08], [0.06, 0.36]] : L >= 2 ? [[0.32, -0.2], [0.06, 0.34]] : [[0.28, -0.1]];
  targets.forEach(([x, y], k) => {
    const i0 = s.prims.length; s.box(x - 0.01, y - 0.01, 0, x + 0.01, y + 0.01, 0.2, mat.wood('#6b4523'));
    s.hcyl('x', y, 0.26, 0.09, x - 0.015, x + 0.015, L >= 5 && k === 0 ? mat.gold() : { k: 'target', cy: y, cz: 0.26, r: 0.09 }); mark(s.prims, i0);
  });
  if (L >= 2) { // boogrek
    s.box(-0.36, 0.14, 0, -0.34, 0.16, 0.3, mat.wood('#5a3a1e')); s.box(-0.16, 0.14, 0, -0.14, 0.16, 0.3, mat.wood('#5a3a1e'));
    s.box(-0.36, 0.14, 0.26, -0.14, 0.16, 0.28, mat.wood('#5a3a1e'));
    for (const x of [-0.31, -0.25, -0.19]) s.cap([x, 0.16, 0.04], [x, 0.16, 0.27], 0.006, mat.wood('#7a4a24'));
  }
  if (L >= 3) { // overdekte schietstand aan de voorkant
    for (const [x, y] of [[0.14, 0.18], [0.42, 0.18], [0.14, 0.44], [0.42, 0.44]]) s.box(x - 0.015, y - 0.015, 0, x + 0.015, y + 0.015, 0.3, mat.wood('#6b4523'));
    s.gable(0.12, 0.16, 0.44, 0.46, 0.3, 0.1, 'x', mat.tiles('#9a4630'), 0.02);
    s.box(0.14, 0.18, 0.1, 0.42, 0.2, 0.13, mat.wood('#8a5f33'));
  }
  if (L >= 4 && L < 5) { // houten uitkijkpost
    for (const [dx, dy] of [[-0.05, -0.05], [0.05, -0.05], [-0.05, 0.05], [0.05, 0.05]]) s.box(-0.3 + dx - 0.012, 0.3 + dy - 0.012, 0, -0.3 + dx + 0.012, 0.3 + dy + 0.012, 0.7, mat.wood('#5a3a1e'));
    s.box(-0.37, 0.23, 0.7, -0.23, 0.37, 0.74, mat.wood('#7a5129'));
    s.hip(-0.38, 0.22, -0.22, 0.38, 0.82, 0.1, mat.thatch(), 0.02);
    return { flag: flagPole(s, -0.3, 0.3, 0.92, 0.25) };
  }
  if (L >= 5) { // stenen toren
    const th = 1.0;
    s.cyl(-0.3, 0.3, 0.1, 0, th, roundM(st, 0, th));
    window2(s, 'y', 0.4, -0.33, th - 0.25, 0.06, 0.1);
    const tt = turretTop(s, st, -0.3, 0.3, 0.1, th, 0.3);
    return { flag: flagPole(s, -0.3, 0.3, tt, 0.25) };
  }
  return {};
}

// Stal: 1 kleine houten stal met riet; 2 groter met pannen en drie deuren; 3 een hooizolder met hijsbalk en een
// drinkbak; 4 een tweede vleugel; 5 een koepeltje met een gouden windwijzer.
function stable(s, st, L) {
  const x0 = -0.4; const x1 = L >= 2 ? 0.32 : 0.12; const y0 = -0.36; const y1 = 0.12; const h = 0.36 + L * 0.06;
  s.box(x0, y0, 0, x1, y1, 0.05, mat.stone(st.base));
  walls(s, st, x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01, 0.05, h, { wall: st.wall === 'timber' ? (L >= 3 ? 'timber' : 'wood') : st.wall });
  const top = roof(s, st, x0, y0, x1, y1, h, 0.3 + L * 0.02, 'x', { level: L });
  const doors = L >= 2 ? [-0.32, -0.08, 0.16] : [-0.3, -0.08];
  for (const a of doors) s.win('y', y1 - 0.01, a, a + 0.14, 0.05, 0.3, mat.door('#5a3a1e'));
  // omheining en hooi
  const fx1 = L >= 2 ? 0.44 : 0.3;
  fenceLine(s, -0.42, 0.42, fx1, 0.42, 0.18);
  s.box(0.3, 0.18, 0, 0.42, 0.3, 0.1, mat.hay()); s.box(0.32, 0.2, 0.1, 0.4, 0.28, 0.18, mat.hay());
  if (L >= 3) { // hooizolder met een luik en een hijsbalk, drinkbak
    s.win('y', y1 - 0.01, -0.06, 0.06, h - 0.2, h - 0.04, mat.door('#6b4224'));
    s.box(-0.02, y1 - 0.01, h + 0.02, 0.02, y1 + 0.12, h + 0.06, mat.wood('#5a3a1e'));
    s.box(-0.14, 0.22, 0, 0.06, 0.3, 0.08, mat.wood('#7a5129'));
    s.box(-0.13, 0.23, 0.06, 0.05, 0.29, 0.075, mat.plain('#4f86b8', true));
  }
  if (L >= 4) { // tweede vleugel rechts, met een eigen staldeur
    walls(s, st, x1 - 0.01, y0 + 0.02, 0.46, y1 - 0.02, 0.0, h * 0.75, { wall: st.wall === 'timber' ? 'timber' : st.wall });
    roof(s, st, x1 - 0.03, y0, 0.48, y1, h * 0.75, 0.16, 'y', { level: Math.max(3, L) });
    s.win('x', 0.46, -0.2, -0.04, 0.0, 0.26, mat.door('#5a3a1e'));
  }
  if (L >= 5) { // koepeltje
    const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
    walls(s, st, cx - 0.07, cy - 0.07, cx + 0.07, cy + 0.07, top - 0.12, top + 0.08);
    const tt = turretTop(s, st, cx, cy, 0.075, top + 0.08, 0.18);
    goldVane(s, cx, cy, tt);
  }
  return {};
}

// Smidse: 1 open smidse onder een afdak; 2 een stenen werkplaats met pannen; 3 groter met leien, een hogere schoorsteen,
// een bluskuip en een wapenrek; 4 een aanbouw met een tweede schoorsteen; 5 kantelen, een gouden uithangbord en een harnas.
function smithy(s, st, L) {
  const x0 = -0.38; const y0 = -0.36;
  if (L === 1) {
    // open smidse: afdak op palen, achterwand, stenen schouw
    const x1 = 0.12; const y1 = 0.1; const h = 0.42;
    for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) s.box(x - 0.022, y - 0.022, 0, x + 0.022, y + 0.022, h, mat.wood('#6b4523'));
    s.box(x0, y0 - 0.02, 0, x1, y0 + 0.01, h, mat.wood('#7a5129'));
    roof(s, st, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, h, 0.22, 'y', { level: 1, roof: st.roof === 'pagoda' ? 'pagoda' : 'gable' });
    s.box(-0.3, -0.34, 0, -0.12, -0.2, 0.2, mat.stone('#7a7368'));
    s.box(-0.26, -0.32, 0.2, -0.16, -0.22, h + 0.3, mat.stone('#857f74'));
    s.box(-0.28, -0.205, 0.06, -0.14, -0.195, 0.16, mat.plain('#ff8a2a', true));
    s.box(0.18, 0.26, 0, 0.28, 0.32, 0.12, mat.stone('#6f6a62')); s.box(0.16, 0.25, 0.12, 0.3, 0.33, 0.16, mat.metal('#3a3c40'));
    return { smoke: [-0.21, -0.27, h + 0.3], glow: [-0.21, -0.2, 0.12] };
  }
  const x1 = L >= 3 ? 0.3 : 0.2; const y1 = L >= 3 ? 0.22 : 0.14; const h = 0.42 + L * 0.05;
  s.box(x0, y0, 0, x1, y1, 0.1, mat.stone(st.base));
  walls(s, st, x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01, 0.1, h, { wall: st.wall === 'timber' ? 'stone' : st.wall, c: st.wall === 'timber' ? '#9c968b' : null });
  const ch = h + 0.3 + L * 0.08;
  s.box(0.0, -0.3, 0, 0.16, -0.16, ch, mat.stone('#857f74'));
  if (L >= 3) s.box(-0.01, -0.31, ch - 0.06, 0.17, -0.15, ch, mat.stone('#6f6a62'));
  const top = roof(s, st, x0, y0, x1, y1, h, 0.3, 'y', { level: L });
  door(s, 'y', y1 - 0.01, -0.22, -0.06, 0.1, 0.4, st);
  window2(s, 'x', x1 - 0.01, -0.2, 0.26, 0.09, 0.12);
  // aambeeld en vuur voor de deur
  s.box(0.06, y1 + 0.08, 0, 0.16, y1 + 0.14, 0.12, mat.stone('#6f6a62'));
  s.box(0.04, y1 + 0.07, 0.12, 0.18, y1 + 0.15, 0.16, mat.metal('#3a3c40'));
  s.box(-0.12, y1 + 0.12, 0, -0.02, y1 + 0.18, 0.1, mat.stone('#7a7368'));
  s.box(-0.14, y1 + 0.11, 0.1, 0.0, y1 + 0.19, 0.13, mat.plain('#d9682a'));
  const A = { smoke: [0.08, -0.23, ch], glow: [-0.07, y1 + 0.15, 0.14] };
  if (L >= 3) { // bluskuip en wapenrek
    s.cyl(x1 + 0.08, y1 - 0.04, 0.06, 0, 0.12, mat.wood('#7d5128')); s.cyl(x1 + 0.08, y1 - 0.04, 0.05, 0.11, 0.115, mat.plain('#4f86b8', true));
    s.box(x1 + 0.04, -0.3, 0, x1 + 0.06, -0.28, 0.34, mat.wood('#5a3a1e')); s.box(x1 + 0.04, -0.06, 0, x1 + 0.06, -0.04, 0.34, mat.wood('#5a3a1e'));
    s.box(x1 + 0.04, -0.3, 0.3, x1 + 0.06, -0.04, 0.32, mat.wood('#5a3a1e'));
    for (const y of [-0.24, -0.17, -0.1]) s.cap([x1 + 0.06, y, 0.05], [x1 + 0.06, y, 0.32], 0.006, mat.metal('#c3c9d0'));
  }
  if (L >= 4) { // overdekte werkplaats voor de deur en een tweede schoorsteen
    for (const x of [-0.2, 0.28]) s.box(x - 0.016, y1 + 0.22, 0, x + 0.016, y1 + 0.252, 0.34, mat.wood('#5a3a1e'));
    s.box(-0.22, y1 + 0.215, 0.32, 0.3, y1 + 0.255, 0.35, mat.wood('#5a3a1e'));
    s.hip(-0.24, y1 - 0.02, 0.32, y1 + 0.27, 0.35, 0.09, mat.tiles('#9a4630'), 0.01);
    s.box(-0.36, -0.42, 0, -0.26, -0.32, h + 0.5, mat.stone('#857f74'));
  }
  if (L >= 5) { // kantelen op de schoorsteen, gouden uithangbord en een harnas op een paal
    for (const [dx, dy] of [[0, 0], [0.12, 0], [0, 0.12], [0.12, 0.12]]) s.box(-0.01 + dx, -0.31 + dy, ch, 0.05 + dx, -0.25 + dy, ch + 0.06, mat.stone('#6f6a62'));
    s.box(x1, y1 - 0.08, 0.5, x1 + 0.12, y1 - 0.07, 0.52, mat.metal('#3a3c40'));
    s.hcyl('x', y1 - 0.075, 0.43, 0.06, x1 + 0.08, x1 + 0.095, mat.gold());
    s.cyl(-0.32, y1 + 0.18, 0.01, 0, 0.32, mat.wood('#5a3a1e'));
    s.ell(-0.32, y1 + 0.18, 0.26, 0.05, 0.06, 0.07, mat.metal('#dfe4ea'));
    s.ell(-0.32, y1 + 0.18, 0.35, 0.03, 0.03, 0.035, mat.metal('#eef2f6'));
  }
  void top;
  return A;
}

// Markt: 1 twee kraampjes; 2 vier kraampjes; 3 een put met een dakje in het midden; 4 een overdekte markthal achteraan;
// 5 een stenen hal met een klokkentorentje, een gouden windwijzer en vaandels.
function market(s, st, L) {
  const cols = [['#c0392b', '#efe6cf'], ['#2e7d4f', '#efe6cf'], ['#2c5fae', '#efe6cf'], ['#d9a441', '#7a2b2b']];
  const stall = (x, y, k, sc = 1) => {
    for (const [dx, dy] of [[-0.13, -0.1], [0.13, -0.1], [-0.13, 0.1], [0.13, 0.1]]) s.box(x + dx * sc - 0.01, y + dy * sc - 0.01, 0, x + dx * sc + 0.01, y + dy * sc + 0.01, 0.32, mat.wood('#6b4523'));
    s.box(x - 0.13 * sc, y - 0.1 * sc, 0.12, x + 0.13 * sc, y + 0.1 * sc, 0.15, mat.wood('#8a5f33'));
    const [c1, c2] = cols[k % cols.length];
    s.gable(x - 0.14 * sc, y - 0.11 * sc, x + 0.14 * sc, y + 0.11 * sc, 0.32, 0.08, 'x', mat.cloth(c1, c2, false), 0.03);
    for (const [dx, dy, c] of [[-0.06, 0, '#d9483b'], [0, 0.03, '#e9b93a'], [0.06, -0.02, '#6ba33a']]) s.ell(x + dx * sc, y + dy * sc, 0.17, 0.03, 0.03, 0.025, mat.plain(c));
  };
  if (L >= 4) {
    // markthal achteraan (zuilen + groot dak; op niveau 5 van steen met een klokkentorentje)
    const hx0 = -0.44; const hx1 = 0.44; const hy0 = -0.44; const hy1 = -0.06; const hh = L >= 5 ? 0.46 : 0.4;
    s.box(hx0, hy0, 0, hx1, hy1, 0.05, mat.stone(st.base));
    if (L >= 5) walls(s, st, hx0 + 0.02, hy0 + 0.02, hx1 - 0.02, hy0 + 0.12, 0.05, hh, { wall: st.wall === 'timber' ? 'stone' : st.wall });
    for (let k = 0; k < 5; k++) { const x = hx0 + 0.04 + k * ((hx1 - hx0 - 0.08) / 4); s.cyl(x, hy1 - 0.03, 0.025, 0.05, hh, L >= 5 ? pillarMat(st, 0.05, hh) : mat.wood('#6b4523')); }
    const top = roof(s, st, hx0 - 0.02, hy0 - 0.02, hx1 + 0.02, hy1 + 0.02, hh, 0.22, 'x', { level: Math.max(3, L) });
    for (const x of [-0.25, 0.0, 0.25]) { crate(s, x, -0.24, 0.05); sacks(s, x + 0.08, -0.2); }
    if (L >= 5) {
      walls(s, st, -0.08, -0.33, 0.08, -0.17, top - 0.12, top + 0.16);
      s.hcyl('y', 0, top + 0.05, 0.045, -0.172, -0.165, mat.plain('#f4efe0'));
      s.cap([0, -0.16, top + 0.05], [0, -0.16, top + 0.08], 0.004, mat.plain('#2a1d12'));
      const tt = turretTop(s, st, 0, -0.25, 0.085, top + 0.16, 0.2);
      goldVane(s, 0, -0.25, tt);
      bannerCloth(s, -0.44, 0.0, 0.24, 0.24, st.trim || '#7a2b2b');
      bannerCloth(s, 0.44, -0.44, 0.24, 0.24, st.trim2 || st.trim || '#2c5fae', 'x');
    }
    stall(-0.22, 0.2, 0, 0.9); stall(0.2, 0.22, 1, 0.9);
  } else {
    const stalls = L >= 3 ? [[-0.22, -0.2], [0.2, -0.18], [-0.22, 0.2]] : L >= 2 ? [[-0.22, -0.2], [0.2, -0.18], [-0.22, 0.2], [0.22, 0.22]] : [[-0.15, -0.1], [0.18, 0.12]];
    stalls.forEach(([x, y], k) => stall(x, y, k, L >= 3 ? 0.9 : 1));
  }
  if (L === 3) { // stenen put met een pannendak vooraan rechts
    const wx = 0.24; const wy = 0.24;
    s.cyl(wx, wy, 0.11, 0, 0.14, mat.stone('#a39b8c')); s.cyl(wx, wy, 0.09, 0.12, 0.14, mat.plain('#3d6f9a', true));
    for (const x of [wx - 0.09, wx + 0.09]) s.box(x - 0.012, wy - 0.012, 0.14, x + 0.012, wy + 0.012, 0.42, mat.wood('#5a3a1e'));
    s.hcyl('x', wy, 0.34, 0.015, wx - 0.09, wx + 0.09, mat.wood('#4a3220'));
    s.cap([wx, wy, 0.34], [wx, wy, 0.22], 0.003, mat.plain('#cdbb92')); s.cyl(wx, wy, 0.025, 0.18, 0.22, mat.wood('#7d5128'));
    s.gable(wx - 0.14, wy - 0.12, wx + 0.14, wy + 0.12, 0.42, 0.1, 'x', mat.tiles('#9a4630'), 0.01);
  }
  crate(s, 0.4, -0.02, 0.05); barrel(s, -0.4, 0.02); sacks(s, L === 3 ? -0.04 : 0.0, 0.4);
  if (L >= 2 && L !== 3) barrel(s, 0.4, 0.4);
  if (L >= 2) crate(s, -0.38, 0.4, 0.05);
  return {};
}

// Wachttoren: 1 houten uitkijkpost op palen met schoren, een ladder en een rieten dakje; 2 stenen voet met een houten
// wachtkamer die uitsteekt op schoren en een pannendak; 3 helemaal steen met kantelen, een traptorentje rechts en een
// wachthuisje bovenop (dak van het volk); 4 hoger, mezekouwen (uitkragende rand), hoektorentjes en vaandels;
// 5 een tweede, smallere verdieping met een rijk dak en gouden windwijzer, vuurschalen en lantaarns aan de voet.
function tower(s, st, L) {
  const stoneM = towerM(st);
  const br = mat.wood('#6b4523');
  const capRoof = (x0, y0, x1, y1, z, h, lv) => roof(s, st, x0, y0, x1, y1, z, h, 'x', { level: lv, roof: st.roof === 'gable' ? 'hip' : st.roof, domeR: 0.46 });
  if (L <= 1) {
    const H = 1.0; const p = 0.16; const logM = mat.logs('#7f5530');
    for (const x of [-p, p]) for (const y of [-p, p]) s.cyl(x, y, 0.028, 0, H + 0.34, logM);
    for (const [z0, z1] of [[0.06, 0.52], [0.52, H - 0.02]]) for (const q of [p, -p]) { // kruisschoren op elke kant
      s.cap([-p, q, z0], [p, q, z1], 0.012, br); s.cap([p, q, z0], [-p, q, z1], 0.012, br);
      s.cap([q, -p, z0], [q, p, z1], 0.012, br); s.cap([q, p, z0], [q, -p, z1], 0.012, br);
    }
    s.box(-0.24, -0.24, H, 0.24, 0.24, H + 0.05, mat.wood('#8a5f33'));
    const pl = mat.wood('#a8743f');
    s.box(-0.24, 0.215, H + 0.05, 0.24, 0.24, H + 0.17, pl); s.box(0.215, -0.24, H + 0.05, 0.24, 0.24, H + 0.17, pl);
    s.box(-0.24, -0.24, H + 0.05, 0.24, -0.215, H + 0.17, pl); s.box(-0.24, -0.24, H + 0.05, -0.215, 0.24, H + 0.17, pl);
    // ladder vooraan
    for (const x of [-0.07, 0.03]) s.cap([x, 0.3, 0], [x, 0.235, H + 0.05], 0.01, br);
    for (let z = 0.12; z < H; z += 0.13) s.hcyl('x', 0.3 - (0.065 * z) / H, z, 0.007, -0.07, 0.03, mat.wood('#8a5f33'));
    s.ell(0, 0, H + 0.24, 0.035, 0.035, 0.045, mat.metal('#a8843a')); // alarmklok
    s.hip(-0.28, -0.28, 0.28, 0.28, H + 0.34, 0.24, mat.thatch(mat.wood('#7a5a34')), 0.03);
    barrel(s, 0.33, -0.12);
    return { flag: flagPole(s, 0, 0, H + 0.5, 0.3) };
  }
  if (L === 2) {
    const r = 0.18; const H = 0.85; const ow = 0.235; const H2 = H + 0.5;
    s.box(-r - 0.04, -r - 0.04, 0, r + 0.04, r + 0.04, 0.1, mat.stone(st.base));
    s.box(-r, -r, 0.1, r, r, H, stoneM);
    for (const a of [-0.12, 0.12]) { s.cap([a, r, H - 0.2], [a, ow - 0.01, H], 0.014, br); s.cap([r, a, H - 0.2], [ow - 0.01, a, H], 0.014, br); }
    s.box(-ow, -ow, H, ow, ow, H + 0.04, br);
    s.box(-ow + 0.01, -ow + 0.01, H + 0.04, ow - 0.01, ow - 0.01, H2, mat.wood(st.wood));
    const bat = mat.wood(tint(st.wood, -0.25));
    for (const a of [-0.2, -0.1, 0.1, 0.2]) { s.box(a - 0.008, ow - 0.012, H + 0.04, a + 0.008, ow, H2, bat); s.box(ow - 0.012, a - 0.008, H + 0.04, ow, a + 0.008, H2, bat); }
    s.win('y', ow - 0.01, -0.07, 0.07, H + 0.17, H + 0.33); s.win('x', ow - 0.01, -0.07, 0.07, H + 0.17, H + 0.33);
    s.box(-0.09, ow - 0.01, H + 0.33, 0.09, ow + 0.03, H + 0.35, br); s.box(ow - 0.01, -0.09, H + 0.33, ow + 0.03, 0.09, H + 0.35, br);
    for (const a of [-0.2, -0.1, 0.1, 0.2]) { s.box(a - 0.008, -ow, H + 0.04, a + 0.008, -ow + 0.012, H2, bat); s.box(-ow, a - 0.008, H + 0.04, -ow + 0.012, a + 0.008, H2, bat); }
    s.box(-0.07, -ow - 0.002, H + 0.17, 0.07, -ow + 0.014, H + 0.33, 'win'); s.box(-ow - 0.002, -0.07, H + 0.17, -ow + 0.014, 0.07, H + 0.33, 'win');
    s.box(-0.09, -ow - 0.03, H + 0.33, 0.09, -ow + 0.01, H + 0.35, br); s.box(-ow - 0.03, -0.09, H + 0.33, -ow + 0.01, 0.09, H + 0.35, br);
    const top = capRoof(-ow - 0.02, -ow - 0.02, ow + 0.02, ow + 0.02, H2, 0.34, 2);
    door(s, 'y', r, -0.05, 0.05, 0.1, 0.34, st);
    s.win('x', r, -0.02, 0.02, 0.45, 0.6, mat.plain('#1d1a16'));
    barrel(s, 0.33, -0.1); crate(s, -0.33, 0.3, 0.05);
    return { flag: flagPole(s, 0, 0, top - 0.04, 0.3) };
  }
  // vanaf niveau 3 helemaal van steen
  const r = 0.2; const h = L === 3 ? 1.7 : 2.0;
  s.box(-r - 0.04, -r - 0.04, 0, r + 0.04, r + 0.04, 0.12, mat.stone(st.base));
  s.box(-r, -r, 0.12, r, r, h, stoneM);
  for (const z of [0.6, 1.2]) s.box(-r - 0.012, -r - 0.012, z, r + 0.012, r + 0.012, z + 0.03, mat.stone(st.base));
  const pr = L >= 4 ? r + 0.06 : r + 0.035;
  if (L >= 4) { // mezekouwen: de rand rust op uitkragende steunstenen
    for (let a = -r + 0.02; a < r; a += 0.075) {
      s.box(a - 0.016, r, h - 0.13, a + 0.016, pr, h, stoneM); s.box(r, a - 0.016, h - 0.13, pr, a + 0.016, h, stoneM);
      s.box(a - 0.016, -pr, h - 0.13, a + 0.016, -r, h, stoneM); s.box(-pr, a - 0.016, h - 0.13, -r, a + 0.016, h, stoneM);
    }
  }
  s.box(-pr, -pr, h, pr, pr, h + 0.05, stoneM);
  const w = 0.05;
  for (let a = -pr; a < pr - 0.01; a += 0.1) {
    const b = Math.min(pr, a + w);
    s.box(a, pr - 0.045, h + 0.05, b, pr, h + 0.14, stoneM); s.box(pr - 0.045, a, h + 0.05, pr, b, h + 0.14, stoneM);
    s.box(a, -pr, h + 0.05, b, -pr + 0.045, h + 0.14, stoneM); s.box(-pr, a, h + 0.05, -pr + 0.045, b, h + 0.14, stoneM);
  }
  // traptorentje op de rechterkant
  const tx = r + 0.045; const ty = -0.08; const th = h * 0.78; const tr = 0.075;
  s.cyl(tx, ty, tr, 0, th, roundM(st, 0, th));
  turretTop(s, st, tx, ty, tr, th, 0.22);
  for (let z = 0.3; z < th - 0.15; z += 0.32) s.win('x', tx + tr - 0.004, ty - 0.012, ty + 0.012, z, z + 0.09, mat.plain('#1d1a16'));
  door(s, 'y', r, -0.06, 0.06, 0.12, 0.38, st);
  const slit = mat.plain('#1d1a16');
  for (const z of [0.75, 1.35]) if (z + 0.2 < h) {
    s.win('y', r, -0.018, 0.018, z, z + 0.14, slit); s.win('x', r, 0.06, 0.09, z, z + 0.14, slit);
    s.box(-0.018, -r - 0.012, z, 0.018, -r + 0.004, z + 0.14, slit); s.box(-r - 0.012, -0.018, z, -r + 0.004, 0.018, z + 0.14, slit); // ook achteraan
  }
  for (const z of [0.4, 1.0]) if (z + 0.2 < h) { s.box(-0.018, -r - 0.012, z, 0.018, -r + 0.004, z + 0.12, slit); s.box(-r - 0.012, -0.018, z, -r + 0.004, 0.018, z + 0.12, slit); }
  let top; let flag; let glow;
  if (L >= 5) { // geplaveide voorplaats en gouden banden
    s.box(-0.44, -0.44, 0, 0.44, 0.44, 0.025, mat.stone(tint(st.base, 0.12)));
    for (const z of [0.6, 1.2]) s.box(-r - 0.016, -r - 0.016, z + 0.005, r + 0.016, r + 0.016, z + 0.025, mat.gold());
  }
  if (L >= 4) { // hoektorentjes op uitkragende voeten
    const ct = h + 0.2;
    for (const [x, y] of [[pr - 0.01, pr - 0.01], [-pr + 0.01, pr - 0.01], [pr - 0.01, -pr + 0.01], [-pr + 0.01, -pr + 0.01]]) {
      s.ell(x, y, h - 0.16, 0.06, 0.06, 0.11, stoneM);
      s.cyl(x, y, 0.06, h - 0.16, ct, roundM(st, h - 0.16, ct));
      const tt = turretTop(s, st, x, y, 0.06, ct, 0.18);
      if (x < 0 && y < 0) flag = flagPole(s, x, y, tt - 0.02, 0.24);
      s.win('y', y + 0.058, x - 0.01, x + 0.01, h + 0.02, h + 0.1, mat.plain('#1d1a16'));
    }
    const c = st.trim || '#7a2b2b'; const c2 = st.trim2 || '#d4a017';
    // lange vaandels aan de toren, aan een gouden stang
    bannerPlate(s, 'y', pr + 0.002, -0.07, 0.07, h - 0.66, h - 0.14, 0.008, mat.banner(c, c2), 0.16);
    s.box(-0.085, pr, h - 0.14, 0.085, pr + 0.016, h - 0.125, mat.gold());
    bannerPlate(s, 'x', pr + 0.002, -0.07, 0.07, h - 0.66, h - 0.14, 0.008, mat.banner(c, c2), 0.16);
    s.box(pr, -0.085, h - 0.14, pr + 0.016, 0.085, h - 0.125, mat.gold());
  }
  if (L <= 4) { // wachthuisje op het platform
    const q = 0.11;
    walls(s, st, -q, -q, q, q, h + 0.05, h + 0.32, { wall: st.wall === 'timber' ? 'timber' : st.wall });
    s.win('y', q, -0.04, 0.04, h + 0.12, h + 0.25); s.win('x', q, -0.04, 0.04, h + 0.12, h + 0.25);
    top = capRoof(-q - 0.035, -q - 0.035, q + 0.035, q + 0.035, h + 0.32, 0.3, L);
  } else { // open bovenverdieping op pilaren met een vuurbaken, een rijk dak en een gouden windwijzer
    const q = 0.16; const h2 = h + 0.6; const pw = 0.045;
    for (const [x, y] of [[-q, -q], [q - pw, -q], [-q, q - pw], [q - pw, q - pw]]) s.box(x, y, h + 0.05, x + pw, y + pw, h2 - 0.08, stoneM);
    s.box(-q, q - 0.03, h + 0.05, q, q, h + 0.13, stoneM); s.box(q - 0.03, -q, h + 0.05, q, q, h + 0.13, stoneM);
    s.box(-q - 0.005, q - 0.035, h + 0.13, q + 0.005, q + 0.005, h + 0.145, mat.gold()); s.box(q - 0.035, -q - 0.005, h + 0.13, q + 0.005, q + 0.005, h + 0.145, mat.gold());
    s.box(-q - 0.01, -q - 0.01, h2 - 0.08, q + 0.01, q + 0.01, h2, stoneM);
    s.box(-q - 0.016, -q - 0.016, h2 - 0.05, q + 0.016, q + 0.016, h2 - 0.025, mat.gold());
    s.cyl(0, 0, 0.07, h + 0.05, h + 0.16, mat.metal('#3a3c40'));
    s.ell(0, 0, h + 0.22, 0.06, 0.06, 0.12, mat.plain('#ffb347', true));
    s.ell(0, 0, h + 0.27, 0.03, 0.03, 0.08, mat.plain('#fff0b0', true));
    glow = [0, 0, h + 0.24];
    top = capRoof(-q - 0.05, -q - 0.05, q + 0.05, q + 0.05, h2, 0.42, 5);
    goldVane(s, 0, 0, top - 0.03, 0.18);
    for (const [x, y] of [[pr - 0.06, 0.0], [0.0, pr - 0.06]]) { // vuurschalen op de kantelen
      s.cyl(x, y, 0.03, h + 0.14, h + 0.17, mat.metal('#3a3c40'));
      s.ell(x, y, h + 0.19, 0.022, 0.022, 0.04, mat.plain('#ffb347', true));
    }
    lampPost(s, 0.36, 0.3, 0.34); lampPost(s, -0.3, 0.36, 0.34);
  }
  if (L === 3) crate(s, -0.33, 0.3, 0.05);
  if (L <= 4) barrel(s, 0.36, 0.33);
  const A = { flag: flag || flagPole(s, 0, 0, top - 0.04, 0.3) };
  if (glow) A.glow = glow; // enkel op niveau 5 (vuurbaken)
  return A;
}

// Belegwerkplaats: 1 houten loods met een half afgewerkte ram; 2 stenen voet, pannen en een afgewerkte, overdekte ram;
// 3 leien, een kraan en een blijde (werpmachine) buiten.
function workshop(s, st, L) {
  const x0 = -0.4; const x1 = L >= 2 ? 0.22 : 0.1; const y0 = -0.4; const y1 = L >= 2 ? 0.14 : 0.04; const h = 0.46 + L * 0.08;
  s.box(x0, y0, 0, x1, y1, 0.08, L >= 2 ? mat.stone(st.base) : mat.wood('#6b4523'));
  walls(s, st, x0 + 0.01, y0 + 0.01, x1 - 0.01, y1 - 0.01, 0.08, h, { wall: st.wall === 'timber' ? (L >= 2 ? 'timber' : 'wood') : st.wall });
  roof(s, st, x0, y0, x1, y1, h, 0.32 + L * 0.03, 'y', { level: L });
  s.win('y', y1 - 0.01, -0.3, 0.02, 0.08, 0.08 + h * 0.75, mat.door('#5a3a1e'));
  if (L === 1) { // half afgewerkte ram en wielen
    s.box(0.2, 0.22, 0.05, 0.42, 0.36, 0.12, mat.wood('#7a5129'));
    for (const x of [0.24, 0.38]) for (const y of [0.21, 0.37]) s.hcyl('y', x, 0.05, 0.05, y - 0.01, y + 0.01, mat.wood('#5a3a1e'));
    s.hcyl('x', 0.29, 0.15, 0.035, 0.12, 0.46, mat.logs('#8a6238'));
    logPile(s, 0.3, -0.18, 2);
  } else { // afgewerkte ram onder een dakje
    const rx = 0.3; const ry = 0.3;
    s.box(rx - 0.14, ry - 0.08, 0.05, rx + 0.14, ry + 0.08, 0.1, mat.wood('#7a5129'));
    for (const x of [rx - 0.1, rx + 0.1]) for (const y of [ry - 0.09, ry + 0.09]) s.hcyl('y', x, 0.05, 0.05, y - 0.01, y + 0.01, mat.wood('#5a3a1e'));
    for (const [x, y] of [[rx - 0.12, ry - 0.07], [rx + 0.12, ry - 0.07], [rx - 0.12, ry + 0.07], [rx + 0.12, ry + 0.07]]) s.box(x - 0.01, y - 0.01, 0.1, x + 0.01, y + 0.01, 0.26, mat.wood('#6b4523'));
    s.gable(rx - 0.15, ry - 0.1, rx + 0.15, ry + 0.1, 0.26, 0.1, 'x', mat.hay(), 0.02);
    s.hcyl('x', ry, 0.17, 0.035, rx - 0.2, rx + 0.18, mat.logs('#8a6238'));
    s.ell(rx + 0.19, ry, 0.17, 0.03, 0.04, 0.04, mat.metal('#6e747c'));
    logPile(s, 0.3, -0.2, 3);
  }
  if (L >= 3) { // blijde: een werparm op een driehoekig gestel
    const bx = -0.28; const by = 0.3;
    for (const d of [-0.06, 0.06]) { s.cap([bx - 0.12, by + d, 0], [bx, by + d, 0.4], 0.014, mat.wood('#5a3a1e')); s.cap([bx + 0.12, by + d, 0], [bx, by + d, 0.4], 0.014, mat.wood('#5a3a1e')); }
    s.hcyl('y', bx, 0.4, 0.02, by - 0.08, by + 0.08, mat.wood('#4a3220'));
    s.cap([bx - 0.2, by, 0.6], [bx + 0.1, by, 0.3], 0.012, mat.wood('#6b4523'));
    s.box(bx + 0.06, by - 0.05, 0.18, bx + 0.16, by + 0.05, 0.3, mat.stone('#8f887c'));
    hoist(s, x1 + 0.04, -0.3, h + 0.2);
    return { flag: flagPole(s, x0 + 0.06, y0 + 0.06, h + 0.3, 0.3) };
  }
  return {};
}

// Monument: elk niveau een trede en een hogere naald; 2 beelden op de hoeken; 3 een zuilengang voor de trap;
// 4 twee obelisken ernaast en gouden randen; 5 vuurschalen en een grote gouden top.
function monument(s, st, L) {
  const steps = 2 + L;
  let z = 0;
  for (let k = 0; k < steps; k++) {
    const w = 0.92 - k * 0.11;
    s.box(-w, -w, z, w, w, z + 0.08, mat.stone(k % 2 ? '#e6dfcf' : '#d3cbb8'));
    if (L >= 4 && k === steps - 1) band(s, -w, -w, w, w, z + 0.06, 0.02, '#d4a017');
    z += 0.08;
  }
  const A = {};
  if (st.roof === 'dome') {
    const dr = 0.22 + L * 0.03;
    s.cyl(0, 0, dr, z, z + 0.3 + L * 0.04, mat.plaster(st.plaster, z, z + 0.6));
    const dz = z + 0.3 + L * 0.04;
    s.ell(0, 0, dz, dr, dr, dr * 1.2, mat.glaze(st.roofC), dz);
    if (L >= 3) s.ell(0, 0, dz + dr * 1.22, 0.04, 0.04, 0.05, mat.gold());
    A.glow = [0, 0, dz + dr * 1.3];
  } else {
    const h = 0.9 + L * 0.3;
    const nw = 0.1 + L * 0.008;
    s.box(-nw, -nw, z, nw, nw, z + h, mat.stone(st.roof === 'flat' ? '#e2cc96' : '#e8e2d2'));
    s.hip(-nw, -nw, nw, nw, z + h, 0.14 + L * 0.02, mat.gold(), 0);
    A.glow = [0, 0, z + h + 0.12];
  }
  const base = 0.08; // beelden op de onderste trede
  if (L >= 2) for (const [x, y] of [[-0.86, 0.86], [0.86, 0.86], [0.86, -0.86], [-0.86, -0.86]].slice(0, L >= 3 ? 4 : 3)) {
    s.box(x - 0.055, y - 0.055, base, x + 0.055, y + 0.055, base + 0.14, mat.stone('#a39a89'));
    s.ell(x, y, base + 0.24, 0.05, 0.05, 0.09, L >= 4 ? mat.gold() : mat.stone('#d8d0bf'));
    s.ell(x, y, base + 0.35, 0.03, 0.03, 0.035, L >= 4 ? mat.gold() : mat.stone('#d8d0bf'));
  }
  if (L >= 3) for (let k = 0; k < 4; k++) { const x = -0.42 + k * 0.28; s.cyl(x, 0.86, 0.035, base, base + 0.5, mat.plaster('#f4efe4', base, base + 0.5)); }
  if (L >= 3) s.box(-0.47, 0.82, base + 0.5, 0.47, 0.9, base + 0.56, mat.plaster('#efe7d6', base, base + 1));
  if (L >= 4) for (const x of [-0.86, 0.86]) {
    s.box(x - 0.05, -0.05, base, x + 0.05, 0.05, base + 0.9, mat.stone('#e2cc96'));
    s.hip(x - 0.05, -0.05, x + 0.05, 0.05, base + 0.9, 0.12, mat.gold(), 0);
  }
  if (L >= 5) for (const [x, y] of [[-0.62, 0.88], [0.62, 0.88]]) {
    s.cyl(x, y, 0.03, base, base + 0.3, mat.metal('#3a3c40'));
    s.cyl(x, y, 0.07, base + 0.3, base + 0.36, mat.gold());
    s.ell(x, y, base + 0.42, 0.05, 0.05, 0.08, mat.plain('#ff9d2e', true));
  }
  return A;
}

// stadscentrum (2x2): hal, later stenen burcht; de volkeren hebben vanaf het IJzertijdperk een eigen bouwwerk
function tc(s, st, L, civ) {
  const A = {};
  if (L >= 3 && civ && TC_CIV[civ]) return TC_CIV[civ](s, st, L);
  if (L <= 1) {
    s.box(-0.8, -0.7, 0, 0.8, 0.7, 0.08, mat.stone(st.base));
    walls(s, st, -0.78, -0.68, 0.78, 0.68, 0.08, 0.55, { wall: st.wall === 'timber' ? 'logs' : st.wall });
    const top = roof(s, st, -0.78, -0.68, 0.78, 0.68, 0.55, 0.62, 'x', { level: 1 });
    door(s, 'y', 0.68, -0.12, 0.12, 0.08, 0.45, st);
    window2(s, 'y', 0.68, 0.35, 0.28); window2(s, 'y', 0.68, -0.5, 0.28); window2(s, 'x', 0.78, -0.3, 0.28); window2(s, 'x', 0.78, 0.2, 0.28);
    crate(s, 0.92, 0.3); barrel(s, 0.9, -0.3); sacks(s, -0.5, 0.86);
    A.flag = flagPole(s, 0.6, -0.5, top - 0.1, 0.4); A.smoke = [-0.4, 0, top];
    return A;
  }
  if (L === 2) {
    s.box(-0.84, -0.74, 0, 0.84, 0.74, 0.2, mat.stone(st.stone));
    walls(s, st, -0.82, -0.72, 0.82, 0.72, 0.2, 0.75);
    roof(s, st, -0.84, -0.74, 0.84, 0.74, 0.75, 0.6, 'x', { level: 2 });
    // klokkentoren
    walls(s, st, -0.18, -0.18, 0.18, 0.18, 1.0, 1.5);
    const top = roof(s, st, -0.2, -0.2, 0.2, 0.2, 1.5, 0.35, 'x', { level: 2, roof: st.roof === 'gable' ? 'hip' : st.roof });
    door(s, 'y', 0.72, -0.14, 0.14, 0.2, 0.62, st);
    for (const a of [-0.6, -0.35, 0.3, 0.55]) window2(s, 'y', 0.72, a, 0.42, 0.11, 0.18);
    for (const a of [-0.5, -0.1, 0.3]) window2(s, 'x', 0.82, a, 0.42, 0.11, 0.18);
    crate(s, 0.98, 0.3); barrel(s, 0.95, -0.35); sacks(s, -0.5, 0.9);
    A.flag = flagPole(s, 0, 0, top, 0.4);
    return A;
  }
  // burcht: donjon met hoektorens
  const big = L >= 4;
  const stoneM = mat.stone(st.stone);
  const R = big ? 0.86 : 0.8;
  s.box(-R, -R, 0, R, R, 0.1, mat.stone(st.base));
  s.box(-R + 0.08, -R + 0.08, 0.1, R - 0.08, R - 0.08, big ? 1.0 : 0.85, stoneM);
  const kz = big ? 1.0 : 0.85;
  for (let a = -R + 0.08; a < R - 0.1; a += 0.12) {
    s.box(a, R - 0.12, kz, a + 0.06, R - 0.08, kz + 0.1, stoneM); s.box(R - 0.12, a, kz, R - 0.08, a + 0.06, kz + 0.1, stoneM);
  }
  // donjon
  s.box(-0.42, -0.42, kz, 0.3, 0.3, kz + (big ? 0.8 : 0.6), stoneM);
  const top = roof(s, st, -0.44, -0.44, 0.32, 0.32, kz + (big ? 0.8 : 0.6), 0.5, 'x', { level: Math.max(3, L), roof: 'hip', roofC: L >= 5 ? '#2f5d9e' : null });
  for (const [x, y] of [[-R + 0.12, R - 0.12], [R - 0.12, R - 0.12], [R - 0.12, -R + 0.12], [-R + 0.12, -R + 0.12]]) {
    s.cyl(x, y, 0.15, 0, kz + 0.35, stoneM);
    s.cone(x, y, 0.19, kz + 0.35, kz + 0.85, L >= 5 ? mat.slate('#2f5d9e') : mat.slate('#5c6370'));
    if (L >= 5) s.ell(x, y, kz + 0.88, 0.03, 0.03, 0.04, mat.gold());
  }
  s.win('y', R - 0.08, -0.14, 0.14, 0.1, 0.5, mat.door('#5a3a1e'));
  for (const a of [-0.5, 0.35]) window2(s, 'y', R - 0.08, a, 0.5, 0.08, 0.16);
  for (const a of [-0.4, 0.3]) window2(s, 'x', R - 0.08, a, 0.5, 0.08, 0.16);
  window2(s, 'y', 0.3, -0.2, kz + 0.25, 0.1, 0.18); window2(s, 'x', 0.3, -0.1, kz + 0.25, 0.1, 0.18);
  if (L >= 5) {
    band(s, -R + 0.08, -R + 0.08, R - 0.08, R - 0.08, kz - 0.06, 0.04, '#d4a017');
    for (const a of [-0.45, 0.32]) bannerCloth(s, a, R - 0.02, 0.35, 0.34, st.trim || '#7a2b2b');
    goldVane(s, -0.06, -0.06, top);
  }
  A.flag = flagPole(s, -0.06, -0.06, top - 0.05, 0.45);
  return A;
}

// eigen bouwwerken per volk voor het stadscentrum (IJzer- en Kroontijdperk)
const TC_CIV = {
  egypt(s, st, L) { // tempel met pylonen en obelisken
    const z = 0.1; const h = L >= 4 ? 0.95 : 0.8;
    s.box(-0.9, -0.9, 0, 0.9, 0.9, z, mat.stone('#c8ad78'));
    s.box(-0.6, -0.75, z, 0.55, 0.45, z + h * 0.7, mat.stone(st.stone));
    roof(s, st, -0.6, -0.75, 0.55, 0.45, z + h * 0.7, 0.2, 'x', { roof: 'flat' });
    // pylonen: schuine torens aan beide kanten van de poort (aan de voorkant)
    for (const x0 of [-0.62, 0.12]) {
      const x1 = x0 + 0.48;
      s.poly([[-1, 0.12, 0, -x0], [1, 0.12, 0, x1 + 0.06], [0, -1, 0, -0.45], [0, 1, 0.12, 0.7 + 0.08], [0, 0, -1, -z], [0, 0, 1, z + h]], [x0, 0.45, z, x1 + 0.06, 0.78, z + h], mat.stone('#dcc49a'));
      band(s, x0 + 0.02, 0.45, x1, 0.72, z + h - 0.06, 0.04, st.trim);
    }
    s.win('y', 0.72, -0.12, 0.12, z, z + 0.5, mat.door('#5a3a1e'));
    for (const x of [-0.82, 0.82]) { s.box(x - 0.05, 0.75, z, x + 0.05, 0.85, z + 0.06, mat.stone('#bca06a')); s.box(x - 0.035, 0.765, z + 0.06, x + 0.035, 0.835, z + 1.0, mat.stone('#e2cc96')); s.hip(x - 0.035, 0.765, x + 0.035, 0.835, z + 1.0, 0.1, mat.gold(), 0); }
    if (L >= 5) { // Kroon: gouden randen, twee obelisken achteraan en een gouden piramidion op het dak
      for (const x0 of [-0.62, 0.12]) band(s, x0 + 0.02, 0.45, x0 + 0.48, 0.72, z + h - 0.02, 0.03, '#e0b23a');
      for (const [x, y] of [[-0.82, -0.82], [0.82, -0.82]]) { s.box(x - 0.04, y - 0.04, z, x + 0.04, y + 0.04, z + 1.25, mat.stone('#e2cc96')); s.hip(x - 0.04, y - 0.04, x + 0.04, y + 0.04, z + 1.25, 0.12, mat.gold(), 0); }
      s.hip(-0.3, -0.45, 0.25, 0.1, z + h * 0.7 + 0.2, 0.35, mat.gold(), 0);
    }
    return { flag: flagPole(s, -0.1, -0.2, z + h * 0.7 + (L >= 5 ? 0.55 : 0.1), 0.6) };
  },
  greek(s, st, L) { // tempel met zuilen rondom
    const z = 0.14; const W = 0.78; const D = 0.62; const ch = L >= 4 ? 0.8 : 0.68;
    for (let k = 0; k < 3; k++) s.box(-W - 0.12 + k * 0.04, -D - 0.12 + k * 0.04, k * z / 3, W + 0.12 - k * 0.04, D + 0.12 - k * 0.04, (k + 1) * z / 3, mat.stone('#e6dfcf'));
    s.box(-W + 0.16, -D + 0.16, z, W - 0.16, D - 0.16, z + ch, mat.plaster('#efe7d6', z, z + ch));
    for (let x = -W; x <= W + 0.001; x += (2 * W) / 6) for (const y of [-D, D]) s.cyl(x, y, 0.05, z, z + ch, mat.plaster('#f4efe4', z, z + ch));
    for (let y = -D + (2 * D) / 4; y < D - 0.01; y += (2 * D) / 4) for (const x of [-W, W]) s.cyl(x, y, 0.05, z, z + ch, mat.plaster('#f4efe4', z, z + ch));
    s.box(-W - 0.07, -D - 0.07, z + ch, W + 0.07, D + 0.07, z + ch + 0.1, mat.plaster('#efe7d6', z, z + 1));
    band(s, -W - 0.07, -D - 0.07, W + 0.07, D + 0.07, z + ch + 0.04, 0.03, st.trim);
    s.gable(-W - 0.07, -D - 0.07, W + 0.07, D + 0.07, z + ch + 0.1, 0.32, 'y', mat.tiles(L >= 5 ? '#c99a3a' : st.roofC, mat.plaster('#efe7d6', z, z + 2)), 0.05);
    s.win('y', D - 0.16, -0.12, 0.12, z, z + 0.48, mat.door('#6b4224'));
    if (L >= 5) { // Kroon: verguld dak, gouden kapitelen en een gouden beeldengroep op de nok
      for (let x = -W; x <= W + 0.001; x += (2 * W) / 6) for (const y of [-D, D]) s.box(x - 0.065, y - 0.065, z + ch - 0.05, x + 0.065, y + 0.065, z + ch, mat.gold());
      for (let y = -D + (2 * D) / 4; y < D - 0.01; y += (2 * D) / 4) for (const x of [-W, W]) s.box(x - 0.065, y - 0.065, z + ch - 0.05, x + 0.065, y + 0.065, z + ch, mat.gold());
      const rz = z + ch + 0.42;
      s.box(-0.1, -0.06, rz - 0.06, 0.1, 0.06, rz + 0.04, mat.stone('#e6dfcf'));
      s.cap([0, 0, rz + 0.04], [0, 0, rz + 0.24], 0.04, mat.gold()); s.ell(0, 0, rz + 0.28, 0.035, 0.035, 0.04, mat.gold());
      s.cap([0.05, 0.02, rz + 0.18], [0.06, 0.03, rz + 0.42], 0.008, mat.gold());
      s.ell(-0.05, 0.03, rz + 0.12, 0.012, 0.05, 0.06, mat.gold());
      for (const y of [-D - 0.07, D + 0.07]) for (const x of [-W - 0.04, W + 0.04]) s.ell(x, y, z + ch + 0.16, 0.035, 0.035, 0.06, mat.gold());
    }
    if (L >= 4) { // Gilden: een gekleurde fries onder de kroonlijst en beelden op de nok
      band(s, -W - 0.07, -D - 0.07, W + 0.07, D + 0.07, z + ch + 0.005, 0.035, L >= 5 ? '#d4a017' : '#b0392b');
      for (const x of [-W, W]) { s.ell(x, 0, z + ch + 0.46, 0.05, 0.05, 0.08, L >= 5 ? mat.gold() : mat.stone('#efe7d6')); s.ell(x, 0, z + ch + 0.57, 0.03, 0.03, 0.035, L >= 5 ? mat.gold() : mat.stone('#efe7d6')); }
    }
    if (L >= 5) { // Kroon: gouden beelden en vuurschalen voor de trap, een gouden rand op het fronton
      for (const x of [-0.45, 0.45]) { s.box(x - 0.07, D + 0.16, 0, x + 0.07, D + 0.3, 0.22, mat.stone('#e6dfcf')); s.ell(x, D + 0.23, 0.3, 0.05, 0.05, 0.09, mat.gold()); s.ell(x, D + 0.23, 0.41, 0.03, 0.03, 0.03, mat.gold()); }
      for (const x of [-0.82, 0.82]) { s.cyl(x, D + 0.22, 0.03, 0, 0.36, mat.metal('#3a3c40')); s.cyl(x, D + 0.22, 0.08, 0.36, 0.42, mat.gold()); s.ell(x, D + 0.22, 0.48, 0.06, 0.06, 0.09, mat.plain('#ff9d2e', true)); }
      band(s, -W - 0.07, -D - 0.07, W + 0.07, D + 0.07, z + ch + 0.08, 0.025, '#d4a017');
    }
    return { flag: flagPole(s, 0, -D + 0.1, z + ch + 0.35, 0.35) };
  },
  yamato(s, st, L) { // kasteel op een schuine stenen voet met lagen pagodedaken
    const base = 0.32;
    s.poly([[-1, 0, 0.35, 0.86], [1, 0, 0.35, 0.86], [0, -1, 0.35, 0.86], [0, 1, 0.35, 0.86], [0, 0, -1, 0], [0, 0, 1, base]], [-0.86, -0.86, 0, 0.86, 0.86, base], mat.stone('#9a958b'));
    let z = base; let w = 0.62;
    const tiers = L >= 5 ? 4 : L >= 4 ? 3 : 2;
    let top = z;
    for (let k = 0; k < tiers; k++) {
      const hh = 0.36 - k * 0.04;
      walls(s, st, -w, -w, w, w, z, z + hh, { wall: 'shoji' });
      top = roof(s, st, -w, -w, w, w, z + hh, 0.34, 'x', { roof: 'pagoda' });
      z = z + hh + 0.16; w *= 0.72;
    }
    s.win('y', 0.62, -0.1, 0.1, base, base + 0.26, mat.door('#3a2a20'));
    s.box(-0.04, 0.86, 0, 0.04, 0.9, 0.5, mat.plain('#b8322a'));
    if (L >= 5) { // Kroon: gouden vissen op de nok, een rode torii-poort en stenen lantaarns vooraan
      for (const x of [-0.3, 0.3]) s.ell(x, 0, top - 0.05, 0.035, 0.03, 0.05, mat.gold());
      for (const x of [-0.3, 0.3]) s.cyl(x, 0.95, 0.03, 0, 0.55, mat.plain('#b8322a'));
      s.box(-0.42, 0.92, 0.5, 0.42, 0.98, 0.56, mat.plain('#b8322a'));
      s.box(-0.36, 0.93, 0.42, 0.36, 0.97, 0.46, mat.plain('#8a2620'));
      for (const x of [-0.62, 0.62]) { s.box(x - 0.04, 0.9, 0, x + 0.04, 0.98, 0.2, mat.stone('#9a958b')); s.box(x - 0.06, 0.88, 0.2, x + 0.06, 1.0, 0.27, mat.stone('#a29d93')); s.hip(x - 0.07, 0.87, x + 0.07, 1.01, 0.27, 0.06, mat.stone('#8f8a80'), 0); }
    }
    return { flag: flagPole(s, 0, 0, top, 0.3) };
  },
  babylon(s, st, L) { // ziggoerat: trappen van leemsteen met een heiligdom bovenaan
    const tiers = L >= 5 ? 5 : L >= 4 ? 4 : 3; let z = 0; let w = 0.9;
    for (let k = 0; k < tiers; k++) {
      const hh = 0.26;
      s.box(-w, -w, z, w, w, z + hh, mat.brick(k % 2 ? '#c49a62' : '#b88d58'));
      band(s, -w, -w, w, w, z + hh - 0.06, 0.04, k % 2 ? st.trim2 : st.trim);
      z += hh; w -= 0.17;
    }
    s.box(-w * 0.8, -w * 0.8, z, w * 0.8, w * 0.8, z + 0.3, mat.plain(st.trim));
    roof(s, st, -w * 0.8, -w * 0.8, w * 0.8, w * 0.8, z + 0.3, 0.1, 'x', { roof: 'crenel' });
    if (L >= 5) s.hip(-w * 0.5, -w * 0.5, w * 0.5, w * 0.5, z + 0.43, 0.2, mat.gold(), 0); // gouden heiligdom
    // trap aan de voorkant
    for (let k = 0; k < tiers * 3; k++) s.box(-0.12, 0.9 - k * 0.055, 0, 0.12, 0.95 - k * 0.055, (k + 1) * (0.26 / 3), mat.brick('#d0a870'));
    if (L >= 4) for (const x of [-0.3, 0.3]) { // leeuwen naast de trap (Kroon: van goud), vaandels op de hoeken
      s.box(x - 0.08, 0.84, 0, x + 0.08, 0.98, 0.1, mat.brick('#b88d58'));
      const lm = L >= 5 ? mat.gold() : mat.stone('#d8c08a');
      s.ell(x, 0.91, 0.17, 0.07, 0.05, 0.06, lm); s.ell(x, 0.95, 0.24, 0.04, 0.04, 0.045, lm);
    }
    if (L >= 5) for (const [x, y] of [[-0.9, 0.9], [0.9, 0.9], [0.9, -0.9]]) bannerCloth(s, x, y, 0.4, 0.34, st.trim || '#2c5fae');
    return { flag: flagPole(s, 0, 0, z + 0.4, 0.35) };
  },
  persia(s, st, L) { // paleis met poortboog (iwan), koepel en twee slanke torens
    const z = 0.1;
    s.box(-0.88, -0.88, 0, 0.88, 0.88, z, mat.stone(st.base));
    walls(s, st, -0.7, -0.7, 0.7, 0.55, z, z + 0.6);
    const top = roof(s, st, -0.7, -0.7, 0.7, 0.55, z + 0.6, 0.4, 'x', { roof: 'dome', domeR: 0.36 });
    // iwan: hoge poort aan de voorkant
    s.box(-0.32, 0.55, z, 0.32, 0.72, z + 0.82, mat.plaster(st.plaster, z, z + 0.82));
    band(s, -0.32, 0.55, 0.32, 0.72, z + 0.74, 0.05, st.trim);
    s.win('y', 0.72, -0.17, 0.17, z, z + 0.6, mat.plain('#1d2a38'));
    for (const x of [-0.8, 0.8]) { s.cyl(x, 0.75, 0.07, z, z + (L >= 4 ? 1.5 : 1.2), mat.plaster('#efe4cc', z, z + 2)); s.ell(x, 0.75, z + (L >= 4 ? 1.5 : 1.2), 0.08, 0.08, 0.1, L >= 5 ? mat.gold() : mat.glaze(st.roofC, x, 0.75)); }
    if (L >= 4) { // Gilden: twee koepels vooraan op het dak en een band van gekleurde tegels rond het paleis
      for (const x of [-0.5, 0.5]) {
        s.cyl(x, 0.28, 0.19, z + 0.6, z + 0.72, mat.plaster(st.plaster, z, z + 2));
        s.ell(x, 0.28, z + 0.72, 0.19, 0.19, 0.22, mat.glaze(st.roofC, x, 0.28), z + 0.72);
        s.ell(x, 0.28, z + 0.95, 0.025, 0.025, 0.03, L >= 5 ? mat.gold() : mat.glaze(st.roofC, x, 0.28));
      }
      band(s, -0.7, -0.7, 0.7, 0.55, z + 0.3, 0.05, st.trim2 || '#d4a017');
    }
    if (L >= 5) { // Kroon: een lange vijver in de tuin voor de iwan, gouden banden en vaandels
      s.box(-0.14, 0.76, 0.0, 0.14, 0.98, 0.03, mat.stone('#c4ad86'));
      s.box(-0.11, 0.78, 0.02, 0.11, 0.96, 0.035, mat.plain('#3d7fae', true));
      band(s, -0.7, -0.7, 0.7, 0.55, z + 0.5, 0.035, '#d4a017');
      for (const x of [-0.45, 0.45]) bannerCloth(s, x, 0.74, 0.4, 0.36, st.trim || '#1f9a9a');
    }
    if (L >= 5) { // Kroon: twee minaretten achteraan en een gouden top op de koepel
      for (const x of [-0.8, 0.8]) { s.cyl(x, -0.78, 0.06, z, z + 1.35, mat.plaster('#efe4cc', z, z + 2)); s.ell(x, -0.78, z + 1.35, 0.07, 0.07, 0.09, mat.glaze(st.roofC, x, -0.78)); }
      s.ell(0, -0.08, top - 0.02, 0.05, 0.05, 0.07, mat.gold());
    }
    return { flag: flagPole(s, 0, -0.08, top + (L >= 5 ? 0.05 : 0), 0.3) };
  },
  chinese(s, st, L) { // paleishal op een marmeren terras: rode zuilengang, beschilderde balken, gebogen dak;
    // 4 dubbele dakrand, een klok- en een trommeltoren vooraan, leeuwen bij de trap; 5 keizerlijk geel en goud, wierookvat
    const tz = 0.16; const marble = mat.stone('#e6e2d8');
    s.box(-0.92, -0.92, 0, 0.92, 0.92, tz * 0.5, mat.stone('#d2cdc0'));
    s.box(-0.84, -0.84, tz * 0.5, 0.84, 0.84, tz, marble);
    for (let k = 0; k < 4; k++) s.box(-0.2, 0.84, 0, 0.2, 0.84 + (4 - k) * 0.035, (tz * (k + 1)) / 4, mat.stone('#ddd8cc'));
    s.box(-0.06, 0.84, tz * 0.25, 0.06, 0.98, tz + 0.01, mat.stone('#cfc9bb')); // drakenhelling in het midden van de trap
    if (L >= 4) for (let a = -0.8; a <= 0.81; a += 0.16) for (const [x, y] of [[a, 0.82], [a, -0.82], [0.82, a], [-0.82, a]]) if (Math.abs(x) > 0.24 || y < 0) s.box(x - 0.02, y - 0.02, tz, x + 0.02, y + 0.02, tz + 0.08, marble);
    const X0 = -0.6; const X1 = 0.6; const Y0 = -0.5; const Y1 = 0.34; const H = L >= 4 ? 0.62 : 0.56;
    walls(s, st, X0, Y0, X1, Y1, tz, tz + H, { wall: 'plaster', c: '#a8281e' });
    const red = mat.plain('#b02a1f');
    for (let k = 0; k <= 6; k++) { const x = X0 - 0.08 + (k * (X1 - X0 + 0.16)) / 6; s.cyl(x, Y1 + 0.1, 0.03, tz, tz + H, red); s.cyl(x, Y0 - 0.1, 0.03, tz, tz + H, red); }
    for (let k = 1; k < 4; k++) { const y = Y0 - 0.1 + (k * (Y1 - Y0 + 0.2)) / 4; s.cyl(X1 + 0.1, y, 0.03, tz, tz + H, red); s.cyl(X0 - 0.1, y, 0.03, tz, tz + H, red); }
    band(s, X0 - 0.13, Y0 - 0.13, X1 + 0.13, Y1 + 0.13, tz + H - 0.08, 0.05, '#2f6f8f'); // beschilderde balken (blauw-groen)
    band(s, X0 - 0.13, Y0 - 0.13, X1 + 0.13, Y1 + 0.13, tz + H - 0.03, 0.03, '#3f8a5a');
    for (const a of [-0.36, -0.12, 0.12]) s.win('y', Y1, a, a + 0.2, tz, tz + H * 0.72, { k: 'plaster', c: rgb('#7a1f18'), grid: true, z0: tz, z1: tz + H });
    for (const a of [-0.3, 0.04]) s.win('x', X1, a, a + 0.2, tz + 0.1, tz + H * 0.72, { k: 'plaster', c: rgb('#7a1f18'), grid: true, z0: tz, z1: tz + H });
    const top = cnRoof(s, st, X0 - 0.14, Y0 - 0.14, X1 + 0.14, Y1 + 0.14, tz + H, 0.4, L, true);
    if (L >= 4) { // klok- en trommeltoren op de hoeken vooraan, leeuwen bij de trap
      for (const x of [-0.66, 0.66]) {
        const y = 0.64;
        s.box(x - 0.13, y - 0.13, tz, x + 0.13, y + 0.13, tz + 0.26, mat.brick('#8d8a84'));
        walls(s, st, x - 0.09, y - 0.09, x + 0.09, y + 0.09, tz + 0.26, tz + 0.46, { wall: 'plaster', c: '#a8281e' });
        cnRoof(s, st, x - 0.1, y - 0.1, x + 0.1, y + 0.1, tz + 0.46, 0.26, L, false);
      }
      for (const x of [-0.3, 0.3]) {
        const lm = L >= 5 ? mat.gold() : mat.metal('#6f5a3a');
        s.box(x - 0.06, 0.9, 0, x + 0.06, 1.0, 0.07, marble);
        s.ell(x, 0.95, 0.12, 0.045, 0.055, 0.05, lm); s.ell(x, 0.94, 0.19, 0.04, 0.04, 0.04, lm);
      }
    }
    if (L >= 5) { // wierookvat (ding) op drie poten voor de trap
      for (const a of [0, 2.1, 4.2]) s.cap([Math.cos(a) * 0.06, 1.12 + Math.sin(a) * 0.06, 0], [Math.cos(a) * 0.05, 1.12 + Math.sin(a) * 0.05, 0.08], 0.012, mat.gold());
      s.cyl(0, 1.12, 0.08, 0.07, 0.17, mat.gold()); s.ell(0, 1.12, 0.2, 0.05, 0.05, 0.03, mat.plain('#ff9d2e', true));
    }
    const A = { flag: flagPole(s, -0.78, -0.78, tz, 1.05) }; if (L >= 5) A.glow = [0, 1.12, 0.22]; // geen leeg anker
    return A;
  },
  turks(s, st, L) { // paleis (saray) met een grote loden koepel op een trommel, halve koepels, een zuilengang met
    // kleine koepels en potloodtorens (3: één, 4: twee, 5: vier, met gouden halve manen)
    const z = 0.1;
    s.box(-0.9, -0.9, 0, 0.9, 0.9, z, mat.stone(st.base));
    const X0 = -0.62; const X1 = 0.62; const Y0 = -0.62; const Y1 = 0.3; const H = L >= 4 ? 0.58 : 0.5;
    walls(s, st, X0, Y0, X1, Y1, z, z + H);
    s.box(X0 - 0.03, Y0 - 0.03, z + H, X1 + 0.03, Y1 + 0.03, z + H + 0.05, mat.stone('#d8ccb2'));
    for (const a of [-0.45, -0.15, 0.15]) { s.win('x', X1, a, a + 0.12, z + 0.22, z + 0.42); s.win('x', X0 - 0.012, a, a + 0.12, z + 0.22, z + 0.42); }
    const cy = (Y0 + Y1) / 2; const r = L >= 4 ? 0.4 : 0.34;
    const zd = z + H + 0.05 + 0.14;
    s.cyl(0, cy, r, z + H + 0.05, zd, mat.stone('#ece5d6'));
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; s.box(Math.cos(a) * r * 0.98 - 0.014, cy + Math.sin(a) * r * 0.98 - 0.014, zd - 0.11, Math.cos(a) * r * 0.98 + 0.014, cy + Math.sin(a) * r * 0.98 + 0.014, zd - 0.03, 'win'); }
    s.ell(0, cy, zd, r, r, r * 0.88, leadM(0, cy), zd);
    const top = alem(s, 0, cy, zd + r * 0.86, L >= 5 ? 1.4 : 1.15);
    for (const x of [X0 + 0.02, X1 - 0.02]) s.ell(x * 0.62, cy, zd - 0.06, 0.2, 0.26, 0.22, leadM(x * 0.62, cy), zd - 0.06); // halve koepels opzij
    for (const [x, y] of [[X0 + 0.1, Y0 + 0.1], [X1 - 0.1, Y0 + 0.1], [X0 + 0.1, Y1 - 0.1], [X1 - 0.1, Y1 - 0.1]]) { // hoektorentjes
      s.cyl(x, y, 0.06, z + H, z + H + 0.12, mat.stone('#ece5d6'));
      s.ell(x, y, z + H + 0.12, 0.06, 0.06, 0.06, leadM(x, y), z + H + 0.12);
      if (L >= 4) alem(s, x, y, z + H + 0.17, 0.55);
    }
    // zuilengang vooraan met spitsbogen (gestreept) en kleine koepels
    const py0 = Y1; const py1 = Y1 + 0.3;
    s.box(X0 + 0.05, py0, z, X1 - 0.05, py1, z + 0.03, mat.stone('#d8ccb2'));
    const bays = L >= 4 ? 5 : 3; const bw = (X1 - X0 - 0.1) / bays;
    for (let k = 0; k <= bays; k++) s.cyl(X0 + 0.05 + k * bw, py1 - 0.03, 0.025, z, z + 0.32, mat.stone('#f2eee6'));
    s.box(X0 + 0.03, py0, z + 0.32, X1 - 0.03, py1, z + 0.4, mat.stone('#e8dfca'));
    for (let k = 0; k < bays; k++) {
      const xm = X0 + 0.05 + (k + 0.5) * bw;
      for (let j = 0; j < 5; j++) s.box(xm - bw * 0.44 + j * bw * 0.176, py1 - 0.005, z + 0.33, xm - bw * 0.44 + (j + 1) * bw * 0.176, py1 + 0.006, z + 0.39, mat.plain(j % 2 ? '#a8553a' : '#f2eee6'));
      s.ell(xm, (py0 + py1) / 2, z + 0.4, bw * 0.42, 0.13, 0.1, leadM(xm, (py0 + py1) / 2), z + 0.4);
      if (L >= 5) alem(s, xm, (py0 + py1) / 2, z + 0.5, 0.45);
    }
    s.win('y', Y1, -0.1, 0.1, z, z + 0.34, mat.door('#5a3a1e'));
    if (L >= 4) band(s, X0, Y0, X1, Y1, z + H - 0.12, 0.04, '#2a64a8');
    const spots = [[X1 + 0.16, Y1 + 0.42], [X0 - 0.16, Y1 + 0.42], [X1 + 0.16, Y0 - 0.16], [X0 - 0.16, Y0 - 0.16]];
    const n = L >= 5 ? 4 : L >= 4 ? 2 : 1;
    for (let k = 0; k < n; k++) ottMinaret(s, spots[k][0], spots[k][1], L >= 5 ? 1.45 : 1.25, L, L >= 5 && k < 2 ? 3 : 2);
    const A = { flag: flagPole(s, X0 + 0.12, Y0 + 0.12, z + H + 0.17, 0.4) }; if (L >= 5) A.glow = [0, cy, top];
    return A;
  },
  vikings(s, st, L) { // jarlshal: een langhuis met lage wanden van staande planken, schuine stutten, een steil spanendak met
    // gekruiste drakenkoppen en een gesneden poort; 4 ronde schilden langs de wand en een voorraadhuis op palen; 5 verguld,
    // een runensteen en vaandels
    s.box(-0.92, -0.92, 0, 0.92, 0.92, 0.03, groundM('#8f8a6a'));
    const X0 = -0.82; const X1 = 0.66; const Y0 = -0.44; const Y1 = 0.3; const z = 0.05; const H = L >= 4 ? 0.42 : 0.38;
    s.box(X0 - 0.03, Y0 - 0.03, 0, X1 + 0.03, Y1 + 0.03, z, mat.stone('#8a8478'));
    walls(s, st, X0, Y0, X1, Y1, z, z + H);
    for (let x = X0 + 0.12; x < X1 - 0.05; x += 0.2) { // schuine stutten langs de lange wanden
      s.cap([x, Y1 + 0.13, 0.02], [x, Y1 + 0.01, z + H * 0.8], 0.018, mat.wood('#4e3420'));
      s.cap([x, Y0 - 0.13, 0.02], [x, Y0 - 0.01, z + H * 0.8], 0.018, mat.wood('#4e3420'));
    }
    const top = roof(s, st, X0 - 0.02, Y0 - 0.06, X1 + 0.02, Y1 + 0.06, z + H, 0.56, 'x', { level: L });
    // gesneden poort aan de lange voorkant
    const dm = L >= 5 ? mat.gold() : mat.wood('#4a3220');
    door(s, 'y', Y1, -0.1, 0.1, z, z + 0.3, st);
    s.box(-0.13, Y1, z, -0.1, Y1 + 0.03, z + 0.34, dm); s.box(0.1, Y1, z, 0.13, Y1 + 0.03, z + 0.34, dm); s.box(-0.13, Y1, z + 0.31, 0.13, Y1 + 0.03, z + 0.35, dm);
    for (const a of [-0.55, 0.35]) window2(s, 'y', Y1, a, z + 0.2, 0.08, 0.07);
    if (L >= 4) { // ronde schilden langs de wand, voorraadhuis (stabbur) op palen
      const cols = ['#a8322a', '#e0c060', '#2f5a8a', '#f0ece0', '#3a6a3a'];
      let k = 0;
      for (let x = X0 + 0.14; x < X1 - 0.06; x += 0.16) {
        if (Math.abs(x) < 0.18) continue;
        s.hcyl('y', x, z + 0.24, 0.055, Y1 + 0.012, Y1 + 0.026, { k: 'shield', c: rgb(cols[k++ % cols.length]), c2: rgb('#6b4a2b'), emb: k % 2 ? 13 : 0 });
      }
      const sx = 0.62; const sy = 0.66;
      for (const [a, b] of [[-0.1, -0.08], [0.1, -0.08], [-0.1, 0.08], [0.1, 0.08]]) s.cyl(sx + a, sy + b, 0.025, 0, 0.14, mat.stone('#8a8478'));
      walls(s, st, sx - 0.13, sy - 0.11, sx + 0.13, sy + 0.11, 0.14, 0.38, { wall: 'logs', c: '#6e4e30' });
      roof(s, st, sx - 0.15, sy - 0.13, sx + 0.15, sy + 0.13, 0.38, 0.22, 'y', { level: Math.min(L, 3) });
      door(s, 'y', sy + 0.11, -0.05 + sx, 0.05 + sx, 0.14, 0.32, st);
    }
    if (L >= 5) { // runensteen met een rode band en vaandels
      s.poly([[-1, 0, 0.1, 0.62 + 0.06], [1, 0, 0.1, -0.5 + 0.06], [0, -1, 0, -0.66], [0, 1, 0, 0.72], [0, 0, -1, 0], [0, 0, 1, 0.42]], [-0.68, 0.66, 0, -0.56, 0.72, 0.42], mat.rock('#8f8a80'));
      s.box(-0.67, 0.715, 0.12, -0.57, 0.725, 0.3, mat.plain('#a8322a'));
      for (const x of [-0.4, 0.4]) bannerCloth(s, x, Y1 + 0.2, 0.36, 0.36, st.trim || '#a83a2a');
    }
    return { flag: flagPole(s, X1 + 0.12, Y0 - 0.14, 0, 1.1), smoke: [-0.2, -0.07, top] };
  },
};


// ---------- nieuwe gebouwen (Brons tot Kroon) ----------

const towerM = (st) => (st.wall === 'brick' ? mat.brick(st.stone) : mat.stone(st.stone));
// muurmateriaal voor ronde vormen (cilinders): steen, leemsteen of pleister
const roundM = (st, z0, z1) => (st.wall === 'brick' ? mat.brick(st.stone) : st.wall === 'plaster' || st.wall === 'shoji' ? mat.plaster(st.plaster, z0, z1) : mat.stone(st.stone));
// spits dak op een ronde toren in de stijl van het volk; geeft de top terug
function turretTop(s, st, x, y, r, z, h) {
  if (st.civ === 'turks') { s.cone(x, y, r * 1.12, z, z + h * 1.3, leadM(x, y)); return alem(s, x, y, z + h * 1.3, 0.8); } // potloodspits
  if (st.civ === 'chinese') return cnRoof(s, st, x - r * 1.05, y - r * 1.05, x + r * 1.05, y + r * 1.05, z, h * 0.75, st.L, false);
  if (st.civ === 'vikings') { s.cone(x, y, r * 1.18, z, z + h * 1.15, vkRoofM(Math.max(2, st.L), st)); s.cyl(x, y, 0.008, z + h * 1.1, z + h * 1.15 + 0.07, mat.wood('#4a3220')); return z + h * 1.15 + 0.07; }
  if (st.roof === 'dome') { s.ell(x, y, z, r * 1.05, r * 1.05, r * 1.25, mat.glaze(st.roofC, x, y), z); s.ell(x, y, z + r * 1.3, 0.018, 0.018, 0.022, mat.gold()); return z + r * 1.32; }
  if (st.roof === 'pagoda') { s.hip(x - r * 1.2, y - r * 1.2, x + r * 1.2, y + r * 1.2, z, h * 0.6, mat.slate(st.roofC), 0.08); return z + h * 0.6; }
  if (st.roof === 'flat' || st.roof === 'crenel') { s.cyl(x, y, r * 1.08, z, z + 0.05, towerM(st)); s.hip(x - r * 0.7, y - r * 0.7, x + r * 0.7, y + r * 0.7, z + 0.05, h * 0.45, mat.gold(), 0); return z + 0.05 + h * 0.45; }
  s.cone(x, y, r * 1.15, z, z + h, st.roof === 'greek' ? mat.tiles(st.roofC) : mat.slate('#4f5866'));
  return z + h;
}
// vaandel aan een paal: een dwarslat met een gouden knop, de stof met boord, franje en embleem, en een punt onderaan
function bannerCloth(s, x, y, z, h, c, face = 'y') {
  const pole = mat.wood('#4a3220');
  s.cyl(x, y, 0.01, 0, z + h + 0.04, pole);
  s.ell(x, y, z + h + 0.055, 0.017, 0.017, 0.02, mat.gold());
  if (face === 'y') {
    s.box(x, y - 0.005, z + h - 0.004, x + 0.126, y + 0.005, z + h + 0.008, pole);
    s.ell(x + 0.128, y, z + h + 0.002, 0.009, 0.009, 0.009, mat.gold());
    bannerPlate(s, 'y', y - 0.004, x + 0.012, x + 0.118, z, z + h - 0.004, 0.008, mat.banner(c));
  } else {
    s.box(x - 0.005, y, z + h - 0.004, x + 0.005, y + 0.126, z + h + 0.008, pole);
    s.ell(x, y + 0.128, z + h + 0.002, 0.009, 0.009, 0.009, mat.gold());
    bannerPlate(s, 'x', x - 0.004, y + 0.012, y + 0.118, z, z + h - 0.004, 0.008, mat.banner(c));
  }
}

// Molen: 1 houten standerdmolen (een houten kast op een bok met schoren en een trapje); 2 ronde romp op een stenen voet
// met een pannenkap; 3 hoger, met een houten stelling (omloop) rondom en een leien kap; 4 een maalderij-aanbouw vooraan
// links, een kar met zakken en volle zeilen; 5 gestreepte zeilen, gouden kapband en windwijzer, lantaarns en een vaandel.
function mill(s, st, L) {
  const br = mat.wood('#6b4523');
  const sails = (hx, cy, hz, len, sw, sail) => {
    s.hcyl('x', cy, hz, 0.028, hx - 0.06, hx + 0.03, mat.wood('#5a3a1e'));
    s.box(hx + 0.02, cy - 0.016, hz - len, hx + 0.036, cy + 0.016, hz + len, br);
    s.box(hx + 0.02, cy - len, hz - 0.016, hx + 0.036, cy + len, hz + 0.016, br);
    s.box(hx + 0.024, cy + 0.016, hz + 0.08, hx + 0.03, cy + 0.016 + sw, hz + len - 0.02, sail);
    s.box(hx + 0.024, cy - 0.016 - sw, hz - len + 0.02, hx + 0.03, cy - 0.016, hz - 0.08, sail);
    s.box(hx + 0.024, cy + 0.08, hz - 0.016 - sw, hx + 0.03, cy + len - 0.02, hz - 0.016, sail);
    s.box(hx + 0.024, cy - len + 0.02, hz + 0.016, hx + 0.03, cy - 0.08, hz + 0.016 + sw, sail);
    s.ell(hx + 0.04, cy, hz, 0.03, 0.03, 0.03, mat.metal('#4d4f54'));
  };
  if (L <= 1) { // standerdmolen
    const cy = -0.04; const z0 = 0.36; const z1 = 0.8;
    s.box(-0.3, cy - 0.025, 0, 0.3, cy + 0.025, 0.05, mat.wood('#5a3a1e'));
    s.box(-0.025, cy - 0.3, 0, 0.025, cy + 0.3, 0.05, mat.wood('#5a3a1e'));
    s.cyl(0, cy, 0.04, 0, z0, mat.logs('#7f5530'));
    for (const [dx, dy] of [[0.27, 0], [-0.27, 0], [0, 0.27], [0, -0.27]]) s.cap([dx, cy + dy, 0.05], [dx * 0.12, cy + dy * 0.12, z0 - 0.08], 0.015, br);
    s.box(-0.16, cy - 0.14, z0, 0.16, cy + 0.14, z1, mat.wood('#9a6a3a'));
    const bat = mat.wood('#6b4523');
    for (const a of [-0.1, 0, 0.1]) { s.box(a - 0.007, cy + 0.138, z0, a + 0.007, cy + 0.146, z1, bat); s.box(0.158, cy + a - 0.007, z0, 0.166, cy + a + 0.007, z1, bat); }
    s.gable(-0.18, cy - 0.16, 0.18, cy + 0.16, z1, 0.17, 'x', mat.thatch(mat.wood('#7a5a34')), 0.03);
    s.win('y', cy + 0.14, -0.13, -0.04, z0 + 0.02, z0 + 0.24, mat.door('#5a3a1e'));
    for (const x of [-0.13, -0.04]) s.cap([x, cy + 0.42, 0], [x, cy + 0.15, z0], 0.01, br); // trapje naar de deur
    for (let k = 1; k < 5; k++) { const f = k / 5; s.hcyl('x', cy + 0.42 - 0.27 * f, z0 * f, 0.008, -0.13, -0.04, mat.wood('#8a5f33')); }
    sails(0.17, cy, z1 - 0.07, 0.36, 0.08, mat.cloth('#e4d6b4'));
    sacks(s, 0.28, 0.3);
    return {};
  }
  const cy = -0.06; const r = 0.19 + L * 0.012; const h = 0.72 + L * 0.1; const sb = 0.36;
  s.cyl(0, cy, r + 0.05, 0, 0.08, mat.stone(st.base));
  s.cyl(0, cy, r + 0.014, 0.08, sb, towerM(st));
  s.cyl(0, cy, r, sb, h, L === 2 && st.wall === 'timber' ? mat.plaster(st.plaster, sb, h) : roundM(st, sb, h));
  let top;
  if (st.roof === 'gable' || st.roof === 'greek') {
    s.cone(0, cy, r + 0.06, h, h + 0.34, st.roof === 'greek' || L === 2 ? mat.tiles(st.roofC || '#9a4630') : mat.slate('#5c6370'));
    top = h + 0.34;
  } else top = turretTop(s, st, 0, cy, r + 0.02, h, 0.34);
  door(s, 'y', cy + r + 0.01, -0.06, 0.06, 0.08, 0.3, st);
  window2(s, 'y', cy + r, -0.04, h - 0.3, 0.08, 0.12);
  if (L >= 3) { // houten stelling rondom met schoren en een leuning
    const R = r + 0.11;
    s.cyl(0, cy, R, sb, sb + 0.03, mat.wood('#7a5129'));
    s.cyl(0, cy, R, sb + 0.13, sb + 0.15, mat.wood('#8a5f33'));
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; s.box(Math.cos(a) * (R - 0.01) - 0.008, cy + Math.sin(a) * (R - 0.01) - 0.008, sb + 0.03, Math.cos(a) * (R - 0.01) + 0.008, cy + Math.sin(a) * (R - 0.01) + 0.008, sb + 0.13, br); }
    for (const a of [0.3, 1.25]) s.cap([Math.cos(a) * r, cy + Math.sin(a) * r, sb - 0.2], [Math.cos(a) * (R - 0.02), cy + Math.sin(a) * (R - 0.02), sb], 0.012, br);
    window2(s, 'y', cy + r, 0.02, sb + 0.04, 0.07, 0.11);
  }
  const hz = h - 0.04; const len = 0.4 + L * 0.025;
  const sail = L >= 5 ? mat.cloth('#f2ead6', '#a8322a') : mat.cloth(L >= 3 ? '#f2ead6' : '#e4d6b4');
  sails(r + 0.05, cy, hz, len, L >= 4 ? 0.14 : 0.11, sail);
  sacks(s, -0.3, 0.3);
  if (L >= 4) { // maalderij en een kar met zakken
    s.box(-0.42, 0.14, 0, -0.2, 0.42, 0.04, mat.stone(st.base));
    walls(s, st, -0.41, 0.15, -0.21, 0.41, 0.04, 0.24);
    roof(s, st, -0.43, 0.13, -0.19, 0.43, 0.24, 0.13, 'y', { level: L });
    s.win('x', -0.21, 0.22, 0.32, 0.04, 0.2, mat.door('#5a3a1e'));
    s.box(0.18, 0.26, 0.07, 0.42, 0.4, 0.12, mat.wood('#8a5f33'));
    for (const y of [0.25, 0.41]) s.hcyl('y', 0.3, 0.07, 0.065, y - 0.008, y + 0.008, mat.wood('#5a3a1e'));
    s.cap([0.18, 0.33, 0.1], [0.06, 0.33, 0.06], 0.01, br);
    for (const [dx, dz] of [[0.23, 0], [0.31, 0], [0.37, 0], [0.27, 0.06], [0.34, 0.06]]) s.ell(dx, 0.33, 0.165 + dz, 0.04, 0.05, 0.045, mat.plain('#cdb88c'));
  }
  if (L >= 5) {
    s.cyl(0, cy, r + 0.012, h - 0.075, h - 0.045, mat.gold());
    goldVane(s, 0, cy, top - 0.03, 0.18);
    bannerPlate(s, 'y', cy + r + 0.11, -0.065, 0.065, sb - 0.26, sb + 0.13, 0.008, mat.banner(st.trim || '#7a2b2b'));
    s.box(-0.075, cy + r + 0.108, sb + 0.13, 0.075, cy + r + 0.124, sb + 0.145, mat.gold());
    lampPost(s, 0.08, 0.4, 0.32); lampPost(s, 0.42, -0.36, 0.32);
  }
  return {};
}

// Boerderij: omgeploegde akker met ruggen, jonge plantjes (niveau 1) of rijp graan, een hek rondom,
// een vogelverschrikker (niveau 1), hooibalen (vanaf 2) en een molentje met draaiende wieken (vanaf 3, wieken apart getekend).
function farm(s, st, L) {
  const soil = { k: 'dirt', c: rgb('#6a4a2c') }; const ridge = { k: 'dirt', c: rgb('#84603c') };
  s.box(-0.47, -0.47, 0, 0.47, 0.47, 0.012, soil);
  const rows = 6;
  const free = (i, k) => (L >= 3 && i <= 1 && k === 0) || (L >= 2 && i >= 4 && k === 0) || (L >= 4 && i <= 1 && k === 1);
  for (let i = 0; i < rows; i++) {
    const y = -0.4 + (i + 0.5) * (0.8 / rows);
    s.box(-0.43, y - 0.038, 0.012, 0.43, y + 0.038, 0.032, ridge);
    if (L === 1) {
      for (let k = 0; k < 9; k++) {
        const x = -0.38 + k * 0.095 + ((i * 3 + k) % 3) * 0.006;
        if (Math.abs(x - 0.05) < 0.05 && Math.abs(y - 0.05) < 0.07) continue; // plaats voor de vogelverschrikker
        s.ell(x, y, 0.05, 0.032, 0.03, 0.028, { k: 'leaf', c: rgb((i + k) % 2 ? '#74934a' : '#5f8040') });
      }
    } else {
      // rijp graan: dichte rijen halmen met zware aren
      const wheat = L >= 4 ? ['#8a6426', '#c39a42', '#ecd282'] : ['#86662e', '#b8934a', '#dfc47c'];
      const xa = free(i, 0) ? -0.2 : -0.42;
      plants.crop(s, xa, 0.42, y, 0.03, 0.085 + ((i * 7) % 4) * 0.004, wheat);
    }
  }
  // hek rondom: paaltjes en twee latten
  const post = mat.wood('#6b4a2a'); const rail = mat.wood('#80592f');
  for (let i = 0; i <= 6; i++) {
    const t = -0.47 + (i / 6) * 0.94;
    for (const [x, y] of [[t, 0.47], [0.47, t], [t, -0.47], [-0.47, t]]) s.box(x - 0.011, y - 0.011, 0, x + 0.011, y + 0.011, 0.12, post);
  }
  for (const z of [0.045, 0.095]) {
    s.box(-0.47, 0.464, z, 0.47, 0.476, z + 0.013, rail); s.box(0.464, -0.47, z, 0.476, 0.47, z + 0.013, rail);
    s.box(-0.47, -0.476, z, 0.47, -0.464, z + 0.013, rail); s.box(-0.476, -0.47, z, -0.464, 0.47, z + 0.013, rail);
  }
  const anchors = {};
  if (L === 1) {
    // vogelverschrikker
    const x = 0.05; const y = 0.05;
    s.box(x - 0.01, y - 0.01, 0, x + 0.01, y + 0.01, 0.4, mat.wood('#5a3a1e'));
    s.box(x - 0.008, y - 0.13, 0.29, x + 0.008, y + 0.13, 0.305, mat.wood('#5a3a1e'));
    s.box(x - 0.035, y - 0.06, 0.2, x + 0.035, y + 0.06, 0.31, mat.cloth('#b0392b', '#8a2a20'));
    s.ell(x, y, 0.35, 0.04, 0.04, 0.045, mat.hay());
    s.cone(x, y, 0.07, 0.38, 0.45, mat.thatch());
  }
  if (L >= 2) {
    // ronde hooibalen
    s.hcyl('x', 0.3, 0.06, 0.06, -0.42, -0.3, mat.hay());
    s.hcyl('x', 0.38, 0.06, 0.06, -0.4, -0.28, mat.hay());
    if (L >= 4) s.hcyl('x', 0.34, 0.17, 0.06, -0.41, -0.29, mat.hay());
  }
  if (L >= 3) {
    // molentje in de hoek; de wieken tekent het spel (ze draaien)
    s.box(-0.44, -0.44, 0, -0.2, -0.2, 0.05, mat.stone('#a39b8c'));
    s.box(-0.42, -0.42, 0.05, -0.22, -0.22, 0.52, mat.plaster(st.plaster || '#e9dcbc', 0.05, 0.52, { timber: true }));
    s.hip(-0.45, -0.45, -0.19, -0.19, 0.52, 0.24, mat.thatch(mat.wood('#7a5a34')), 0.03);
    s.win('y', -0.22, -0.35, -0.29, 0.05, 0.24, mat.door('#6b4224'));
    window2(s, 'x', -0.22, -0.36, 0.3, 0.06, 0.09);
    s.hcyl('x', -0.32, 0.44, 0.018, -0.23, -0.19, mat.wood('#5a3a1e'));
    anchors.blades = [-0.19, -0.32, 0.44];
    if (L >= 5) { s.cyl(-0.32, -0.32, 0.006, 0.74, 0.86, mat.metal('#3a3c40')); s.box(-0.36, -0.324, 0.83, -0.28, -0.316, 0.85, mat.gold()); }
  }
  if (L >= 4) { // schuur (4) of stenen graanschuur met leien en een windwijzer (5)
    const bx0 = 0.04; const bx1 = 0.43; const by0 = -0.43; const by1 = -0.16; const bh = L >= 5 ? 0.5 : 0.42;
    if (L >= 5) walls(s, st, bx0, by0, bx1, by1, 0.012, bh, { wall: st.wall === 'timber' ? 'stone' : st.wall });
    else s.box(bx0, by0, 0.012, bx1, by1, bh, mat.wood('#8a5a30'));
    const rt = roof(s, st, bx0 - 0.02, by0 - 0.02, bx1 + 0.02, by1 + 0.02, bh, 0.2, 'x', { level: L >= 5 ? 3 : 2 });
    s.win('y', by1, 0.16, 0.3, 0.012, 0.26, mat.door('#5a3a1e'));
    if (L >= 5) { goldVane(s, 0.235, -0.295, rt); for (const [x, y] of [[0.47, 0.47], [-0.47, 0.47]]) lampPost(s, x, y, 0.3); }
  }
  return anchors;
}

// Academie: zaal met zuilengang; niveau 2 een toren, niveau 3 een sterrenwacht. v = afgewerkte soorten onderzoek
// (bit 1 voetvolk: schildenrek, 2 schutters: schietschijf met vuurpijl, 4 ruiterij: harnas op een paal, 8 stad: pekketel)
function academy(s, st, L, civ, v = 0) {
  const x0 = -0.4; const x1 = 0.22; const y0 = -0.38; const y1 = 0.1; const h = 0.6 + L * 0.06;
  s.box(x0 - 0.02, y0 - 0.02, 0, x1 + 0.02, y1 + 0.22, 0.1, mat.stone(st.base));
  walls(s, st, x0, y0, x1, y1, 0.1, h);
  const top = roof(s, st, x0, y0, x1, y1, h, 0.32, 'x', { level: Math.max(3, L) });
  // zuilengang aan de voorkant
  const ph = h * 0.82;
  for (let k = 0; k < 4; k++) { const x = x0 + 0.06 + k * ((x1 - x0 - 0.12) / 3); s.cyl(x, y1 + 0.16, 0.03, 0.1, ph, pillarMat(st, 0.1, ph)); }
  s.box(x0, y1, ph, x1, y1 + 0.2, ph + 0.06, mat.plaster(st.plaster, ph, ph + 0.06));
  if (st.trim) band(s, x0, y1, x1, y1 + 0.2, ph + 0.01, 0.025, st.trim);
  door(s, 'y', y1, -0.14, 0.0, 0.1, 0.4, st);
  for (const a of [-0.34, 0.08]) window2(s, 'y', y1, a, 0.3, 0.09, 0.16);
  window2(s, 'x', x1, -0.3, h - 0.26, 0.1, 0.15); window2(s, 'x', x1, -0.1, h - 0.26, 0.1, 0.15);
  let peak = top;
  if (L >= 2) { // toren achteraan
    const tx = -0.28; const ty = -0.26; const tz = h + 0.45;
    walls(s, st, tx - 0.11, ty - 0.11, tx + 0.11, ty + 0.11, h - 0.05, tz);
    window2(s, 'x', tx + 0.11, -0.05 + ty, tz - 0.2, 0.08, 0.12);
    if (L >= 3) { // sterrenwacht: koepel met een gouden ring en een kijkspleet
      s.cyl(tx, ty, 0.13, tz, tz + 0.05, mat.stone(st.stone));
      s.ell(tx, ty, tz + 0.05, 0.12, 0.12, 0.12, mat.metal('#5f7f9e'), tz + 0.05);
      s.cyl(tx, ty, 0.125, tz + 0.05, tz + 0.07, mat.gold());
      s.box(tx + 0.02, ty - 0.02, tz + 0.08, tx + 0.13, ty + 0.02, tz + 0.15, mat.plain('#1d1a16'));
      s.cap([tx + 0.06, ty, tz + 0.12], [tx + 0.2, ty, tz + 0.22], 0.012, mat.metal('#b08a3a'));
      peak = tz + 0.18;
    } else peak = turretTop(s, st, tx, ty, 0.1, tz, 0.3);
  }
  // wat er al onderzocht is, staat buiten
  if (v & 1) for (let k = 0; k < 3; k++) { const y = -0.3 + k * 0.1; s.box(0.33, y - 0.005, 0, 0.345, y + 0.005, 0.2, mat.wood('#5a3a1e')); s.ell(0.36, y, 0.17, 0.008, 0.045, 0.06, mat.plain(k === 1 ? '#c0392b' : '#8a6238')); s.ell(0.37, y, 0.17, 0.006, 0.012, 0.012, mat.metal('#c9a23a')); }
  if (v & 2) { s.box(0.33, 0.33, 0, 0.35, 0.35, 0.22, mat.wood('#6b4523')); s.hcyl('x', 0.34, 0.27, 0.085, 0.325, 0.355, { k: 'target', cy: 0.34, cz: 0.27, r: 0.085 }); s.cap([0.37, 0.33, 0.29], [0.44, 0.36, 0.31], 0.004, mat.wood('#d9c9a0')); s.ell(0.36, 0.33, 0.285, 0.018, 0.018, 0.026, mat.plain('#ff8a1e', true)); }
  if (v & 4) { s.cyl(-0.3, 0.38, 0.012, 0, 0.32, mat.wood('#5a3a1e')); s.ell(-0.3, 0.38, 0.26, 0.05, 0.06, 0.07, mat.metal('#aab1bb')); s.ell(-0.3, 0.38, 0.35, 0.03, 0.03, 0.035, mat.metal('#c9ced6')); s.box(-0.36, 0.32, 0.04, -0.24, 0.44, 0.08, mat.cloth('#7a2b2b')); }
  if (v & 8) { s.cyl(0.0, 0.2, 0.05, ph + 0.06, ph + 0.13, mat.metal('#3a3c40')); s.cyl(0.0, 0.2, 0.042, ph + 0.12, ph + 0.135, mat.plain('#2a1d12')); }
  const A = { flag: flagPole(s, x1 - 0.05, y0 + 0.05, top - 0.05, 0.35) };
  if (v & 8) A.smoke = [0.0, 0.2, ph + 0.14];
  if (peak > top + 0.2) A.flag = flagPole(s, -0.28, -0.26, peak, 0.25);
  return A;
}

// Gildehuis: hoog stenen koopmanshuis met een trapgevel en een pannendak, al vanaf niveau 1 (het is een gebouw van het
// Gildentijdperk; zo ziet het er ook uit op het kaartje in het bouwmenu); 2 een pakhuisje ernaast; 3 een erker met een
// eigen dakje; 4 een klokkentorentje; 5 gouden sierstukken op de gevel en vaandels.
function guild(s, st, L) {
  const x0 = -0.32; const x1 = 0.3; const y0 = -0.36; const y1 = 0.2; const h = 0.82 + L * 0.08;
  s.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, 0.1, mat.stone(st.base));
  walls(s, st, x0, y0, x1, y1, 0.1, h, st.wall === 'timber' ? { wall: 'stone', c: L <= 1 ? '#c9b48e' : '#b9a07a' } : { wall: st.wall });
  let top = h + 0.42;
  if (st.roof === 'gable' || st.roof === 'greek' || st.roof === 'flat' || st.roof === 'crenel') {
    s.gable(x0, y0, x1, y1, h, 0.42, 'y', mat.tiles(st.roofC || '#9a4630'), 0.03);
    const m = st.wall === 'brick' ? mat.brick(st.stone) : mat.stone(st.roof === 'flat' ? '#d8bf8a' : '#c9b48e');
    for (let k = 0; k < 4; k++) { // trapgevel
      const w = (x1 - x0) / 2 - k * 0.075;
      s.box(-0.01 - w, y1 - 0.02, h + k * 0.1, -0.01 + w, y1 + 0.03, h + (k + 1) * 0.1, m);
      if (L >= 5) for (const sx of [-1, 1]) s.ell(-0.01 + sx * w, y1 + 0.005, h + (k + 1) * 0.1 + 0.02, 0.018, 0.018, 0.022, mat.gold());
    }
  } else top = roof(s, st, x0, y0, x1, y1, h, 0.42, 'y', { level: Math.max(2, L) });
  for (const a of [-0.26, -0.06, 0.14]) s.win('y', y1, a, a + 0.12, 0.1, 0.34, mat.plain('#2a2018'));
  for (let z = 0.45; z + 0.18 < h; z += 0.24) for (const a of [-0.24, -0.02, 0.18]) window2(s, 'y', y1, a, z, 0.08, 0.15);
  for (let z = 0.45; z + 0.18 < h; z += 0.24) window2(s, 'x', x1, -0.12, z, 0.1, 0.15);
  if (st.trim) band(s, x0, y0, x1, y1, h - 0.06, 0.03, st.trim);
  s.box(-0.04, y1, h + 0.12, 0.02, y1 + 0.14, h + 0.16, mat.wood('#5a3a1e'));
  s.cap([-0.01, y1 + 0.13, h + 0.12], [-0.01, y1 + 0.13, 0.36], 0.004, mat.plain('#cdbb92'));
  s.box(-0.05, y1 + 0.1, 0.28, 0.03, y1 + 0.18, 0.36, mat.cloth('#b0854a'));
  s.box(x1, y1 - 0.06, 0.62, x1 + 0.1, y1 - 0.05, 0.64, mat.metal('#3a3c40'));
  s.hcyl('x', y1 - 0.055, 0.56, 0.05, x1 + 0.07, x1 + 0.08, mat.gold());
  barrel(s, -0.4, 0.3);
  if (L >= 2) { // pakhuisje aan de zijkant met balen
    walls(s, st, x1 + 0.02, y0 + 0.04, 0.46, y0 + 0.3, 0.0, 0.36, { wall: st.wall === 'timber' ? 'timber' : st.wall });
    roof(s, st, x1, y0 + 0.02, 0.48, y0 + 0.32, 0.36, 0.14, 'x', { level: 2 });
    for (const [x, y] of [[0.38, 0.0], [0.4, 0.12]]) s.box(x - 0.05, y - 0.04, 0, x + 0.05, y + 0.04, 0.09, mat.cloth('#a8743f'));
    crate(s, 0.3, 0.36, 0.05);
  }
  if (L >= 3) { // erker op de verdieping en een overdekte galerij voor de deur
    s.box(-0.12, y1, 0.5, 0.1, y1 + 0.09, 0.72, mat.wood('#6b4523'));
    window2(s, 'y', y1 + 0.09, -0.08, 0.54, 0.14, 0.14);
    s.hip(-0.14, y1 - 0.01, 0.12, y1 + 0.11, 0.72, 0.08, mat.slate('#5c6370'), 0.01);
    for (const x of [x0 + 0.02, -0.14, 0.08, x1 - 0.02]) s.cyl(x, y1 + 0.16, 0.022, 0.1, 0.38, pillarMat(st, 0.1, 0.38));
    s.box(x0, y1 + 0.13, 0.36, x1, y1 + 0.19, 0.39, mat.wood('#5a3a1e'));
    s.hip(x0 - 0.02, y1 - 0.02, x1 + 0.02, y1 + 0.21, 0.39, 0.07, mat.tiles(st.roofC || '#9a4630'), 0.01);
  }
  let flag = flagPole(s, x0 + 0.05, y0 + 0.05, h + 0.3, 0.3);
  if (L >= 4) { // klokkentorentje achteraan
    const tx = x0 + 0.1; const ty = y0 + 0.1;
    walls(s, st, tx - 0.08, ty - 0.08, tx + 0.08, ty + 0.08, h - 0.1, top + 0.15, { wall: st.wall === 'timber' ? 'stone' : st.wall, c: st.wall === 'timber' ? '#b9a07a' : null });
    s.hcyl('y', tx, top + 0.02, 0.045, ty + 0.078, ty + 0.085, mat.plain('#f4efe0'));
    const tt = turretTop(s, st, tx, ty, 0.09, top + 0.15, 0.24);
    if (L >= 5) goldVane(s, tx, ty, tt); else flag = flagPole(s, tx, ty, tt, 0.22);
  }
  if (L >= 5) { bannerCloth(s, x0 - 0.06, y1 + 0.1, 0.3, 0.28, st.trim || '#7a2b2b'); bannerCloth(s, x1 + 0.1, y1 + 0.12, 0.3, 0.28, st.trim2 || st.trim || '#2c5fae'); }
  return { flag };
}

// Bouwloods: 1 open loods met een kraan; 2 een opslag van steenblokken en een tweede, kleinere kraan; 3 een gesloten
// werkplaats met pannen, een vaandel en een gouden piek op de kraan.
function lodge(s, st, L) {
  const x0 = -0.42; const x1 = 0.06; const y0 = -0.42; const y1 = 0.02; const h = 0.42 + L * 0.06;
  if (L >= 3) {
    walls(s, st, x0, y0, x1, y1, 0.04, h, { wall: st.wall === 'timber' ? 'timber' : st.wall });
    s.box(x0 - 0.02, y0 - 0.02, 0, x1 + 0.02, y1 + 0.02, 0.04, mat.stone(st.base));
    door(s, 'y', y1, -0.3, -0.12, 0.04, 0.32, st);
    window2(s, 'x', x1, -0.3, 0.2, 0.1, 0.12);
  } else {
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) s.box(x - 0.022, y - 0.022, 0, x + 0.022, y + 0.022, h, mat.wood('#6b4523'));
    s.box(x0, y0 - 0.02, 0, x1, y0 + 0.01, h * 0.75, mat.wood('#7a5129'));
    logPile(s, -0.18, -0.18, 3);
  }
  roof(s, st, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, h, 0.24, 'x', { level: L + 1, roof: st.roof === 'pagoda' ? 'pagoda' : st.roof === 'gable' || st.roof === 'greek' ? st.roof : 'flat' });
  // kraan
  const cx = 0.26; const cy = -0.2; const ch = 0.9 + L * 0.14;
  s.box(cx - 0.03, cy - 0.03, 0, cx + 0.03, cy + 0.03, ch, mat.wood('#5a3a1e'));
  for (const [dx, dy] of [[-0.12, 0], [0.12, 0], [0, -0.12], [0, 0.12]]) s.cap([cx + dx, cy + dy, 0], [cx, cy, 0.32], 0.012, mat.wood('#6b4523'));
  s.cap([cx, cy, ch - 0.04], [cx - 0.04, cy + 0.52, ch + 0.14], 0.018, mat.wood('#6b4523'));
  s.cap([cx, cy, ch + 0.02], [cx - 0.04, cy + 0.52, ch + 0.14], 0.004, mat.plain('#cdbb92'));
  s.cap([cx - 0.04, cy + 0.5, ch + 0.12], [cx - 0.04, cy + 0.5, 0.42], 0.004, mat.plain('#cdbb92'));
  s.box(cx - 0.1, cy + 0.42, 0.3, cx + 0.02, cy + 0.56, 0.42, mat.stone('#d3cbb8'));
  s.hcyl('y', cx - 0.08, 0.14, 0.12, cy - 0.06, cy - 0.02, mat.wood('#7a5129'));
  blocks(s, 0.3, 0.26, L >= 2 ? 6 : 3);
  if (L >= 2) { // steenblokken en een kleine kraan
    blocks(s, -0.3, 0.3, 6, '#cfc6b2'); blocks(s, -0.08, 0.36, 4);
    hoist(s, -0.44, 0.1, 0.6);
    planks(s, -0.2, 0.18, 3);
  }
  if (L >= 3) {
    goldVane(s, cx, cy, ch + 0.02);
    bannerCloth(s, x1 + 0.08, y1 + 0.08, 0.24, 0.24, st.trim || '#7a2b2b');
    return { flag: flagPole(s, x0 + 0.06, y0 + 0.06, h + 0.25, 0.3) };
  }
  return {};
}

// Adelshof: een adellijk paleis. 1 herenhuis van twee verdiepingen op een stenen voet, een portiek met zuilen en een
// fronton, een trap met een rode loper, vaandels aan de gevel en twee beelden bij de trap; 2 twee hoektorens vooraan, een
// balkon met balustrade boven de portiek, een groot wapenschild met een kroontje, een gouden kroonlijst en een tuintje met
// hagen en een fontein; 3 een uitkijktoren midden op het dak met een grote gouden kroon, gouden beelden, lantaarns en
// gouden windwijzers. Elk volk bouwt het met zijn eigen muren en daken.
function crown(s, x, y, z, r, jewels = ['#b8222a', '#2a5fb8']) {
  s.cyl(x, y, r, z, z + r * 0.5, mat.gold()); // band
  s.ell(x, y, z + r * 0.5, r * 0.86, r * 0.86, r * 0.62, mat.cloth('#8e1520'), z + r * 0.45); // fluwelen kap
  const n = 8;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2; const cx = x + Math.cos(a) * r * 0.92; const cy = y + Math.sin(a) * r * 0.92;
    s.cone(cx, cy, r * 0.2, z + r * 0.45, z + r * (k % 2 ? 0.95 : 1.15), mat.gold()); // punten
    s.ell(cx, cy, z + r * (k % 2 ? 0.98 : 1.2), r * 0.09, r * 0.09, r * 0.09, mat.gold());
    s.ell(x + Math.cos(a) * r * 1.0, y + Math.sin(a) * r * 1.0, z + r * 0.25, r * 0.08, r * 0.08, r * 0.1, mat.plain(jewels[k % jewels.length], true)); // edelstenen
  }
  // boogjes over de kap met een rijksappel en een kruisje bovenop
  s.cap([x - r * 0.7, y, z + r * 0.6], [x, y, z + r * 1.25], r * 0.06, mat.gold());
  s.cap([x + r * 0.7, y, z + r * 0.6], [x, y, z + r * 1.25], r * 0.06, mat.gold());
  s.cap([x, y - r * 0.7, z + r * 0.6], [x, y, z + r * 1.25], r * 0.06, mat.gold());
  s.cap([x, y + r * 0.7, z + r * 0.6], [x, y, z + r * 1.25], r * 0.06, mat.gold());
  s.ell(x, y, z + r * 1.36, r * 0.16, r * 0.16, r * 0.16, mat.gold());
  s.box(x - r * 0.03, y - r * 0.03, z + r * 1.45, x + r * 0.03, y + r * 0.03, z + r * 1.78, mat.gold());
  s.box(x - r * 0.12, y - r * 0.03, z + r * 1.6, x + r * 0.12, y + r * 0.03, z + r * 1.66, mat.gold());
  return z + r * 1.8;
}
// wapenschild op een gevel (face 'y' of 'x'), met een gouden rand en een kroontje erboven
function crest(s, face, c, a, z, w, col, gold) {
  const h = w * 1.25;
  if (face === 'y') {
    s.ell(a, c + 0.012, z, w * 0.62, 0.01, h * 0.55, mat.gold());
    s.ell(a, c + 0.018, z, w * 0.5, 0.01, h * 0.45, mat.plain(col));
    s.box(a - w * 0.06, c + 0.02, z - h * 0.3, a + w * 0.06, c + 0.028, z + h * 0.3, gold ? mat.gold() : mat.plain('#efe7d6'));
    s.box(a - w * 0.3, c + 0.02, z - w * 0.05, a + w * 0.3, c + 0.028, z + w * 0.05, gold ? mat.gold() : mat.plain('#efe7d6'));
  } else {
    s.ell(c + 0.012, a, z, 0.01, w * 0.62, h * 0.55, mat.gold());
    s.ell(c + 0.018, a, z, 0.01, w * 0.5, h * 0.45, mat.plain(col));
    s.box(c + 0.02, a - w * 0.06, z - h * 0.3, c + 0.028, a + w * 0.06, z + h * 0.3, gold ? mat.gold() : mat.plain('#efe7d6'));
  }
}
// lang vaandel tegen een gevel (face 'y': in het vlak y = c, van a tot a + w)
function wallBanner(s, face, c, a, w, z0, z1, col, col2) {
  if (face === 'y') {
    s.box(a - 0.01, c, z1, a + w + 0.01, c + 0.02, z1 + 0.012, mat.gold());
    bannerPlate(s, 'y', c + 0.004, a, a + w, z0, z1, 0.008, mat.banner(col, col2), 0.14);
  } else {
    s.box(c, a - 0.01, z1, c + 0.02, a + w + 0.01, z1 + 0.012, mat.gold());
    bannerPlate(s, 'x', c + 0.004, a, a + w, z0, z1, 0.008, mat.banner(col, col2), 0.14);
  }
}
function court(s, st, L) {
  const x0 = -0.36; const x1 = 0.24; const y0 = -0.38; const y1 = 0.06;
  const z0 = 0.1; const h = 0.66 + L * 0.08; const mid = z0 + (h - z0) * 0.5;
  const gold = L >= 3;
  const trim = st.trim || '#2c5fae'; const trim2 = st.trim2 || '#8e1520';
  // pleintje en stenen voet
  paving(s, -0.5, -0.5, 0.5, 0.5, tint(st.base, 0.18), 0.012);
  s.box(x0 - 0.05, y0 - 0.05, 0, x1 + 0.05, y1 + 0.05, z0, mat.stone(st.stone));
  s.box(x0 - 0.06, y0 - 0.06, z0 - 0.02, x1 + 0.06, y1 + 0.06, z0, mat.stone(tint(st.stone, -0.08)));
  // de muren: altijd steen of het materiaal van het volk, nooit een blokhut
  const wo = st.wall === 'timber' ? { wall: 'stone', c: '#d8d0bf' } : { wall: st.wall };
  walls(s, { ...st, L: L + 2 }, x0, y0, x1, y1, z0, h, wo);
  band(s, x0, y0, x1, y1, mid - 0.015, 0.03, trim); // lijst tussen de verdiepingen
  if (L >= 2) band(s, x0, y0, x1, y1, h - 0.03, 0.022, '#d4a017'); // gouden kroonlijst
  const top = roof(s, st, x0, y0, x1, y1, h, 0.34, 'x', { level: L + 2, roof: st.roof === 'gable' ? 'hip' : st.roof, roofC: st.roof === 'gable' ? '#3f4a5c' : undefined });
  // ramen: twee rijen op de voorgevel (links en rechts van de portiek) en op de rechtergevel
  for (const a of [-0.33, -0.26, 0.12, 0.18]) { window2(s, 'y', y1, a, z0 + 0.08, 0.05, 0.14); window2(s, 'y', y1, a, mid + 0.06, 0.05, 0.14); }
  for (const a of [-0.17, -0.05, 0.03]) window2(s, 'y', y1, a, mid + 0.06, 0.05, 0.14);
  for (const a of [-0.32, -0.21, -0.1, 0.0]) { window2(s, 'x', x1, a, z0 + 0.08, 0.06, 0.14); window2(s, 'x', x1, a, mid + 0.06, 0.06, 0.14); }
  // dubbele deur
  s.win('y', y1, -0.12, 0.0, z0, z0 + 0.3, mat.door('#4a2e18'));
  s.box(-0.135, y1, z0 + 0.3, 0.015, y1 + 0.02, z0 + 0.33, gold ? mat.gold() : mat.stone(tint(st.stone, 0.1)));
  // portiek met twee zuilen en een fronton (2: balkon met balustrade)
  const py = y1 + 0.13; const pz = z0 + 0.36;
  s.box(-0.22, y1, 0, 0.1, py + 0.02, z0, mat.stone(tint(st.stone, 0.06)));
  for (const x of [-0.19, 0.07]) {
    s.box(x - 0.028, py - 0.028, z0, x + 0.028, py + 0.028, z0 + 0.025, mat.stone('#efe7d6'));
    s.cyl(x, py, 0.02, z0 + 0.025, pz - 0.02, mat.plaster('#f4efe4', z0, pz));
    s.box(x - 0.03, py - 0.03, pz - 0.025, x + 0.03, py + 0.03, pz, gold ? mat.gold() : mat.stone('#efe7d6'));
  }
  s.box(-0.23, y1, pz, 0.11, py + 0.04, pz + 0.045, mat.plaster(L >= 2 ? '#f4efe4' : st.plaster, pz, pz + 0.1));
  if (L === 1) {
    s.gable(-0.23, y1 + 0.01, 0.11, py + 0.04, pz + 0.045, 0.1, 'y', mat.tiles(st.roofC || '#9a4630', mat.plaster('#f4efe4', pz, pz + 0.2)), 0.02);
  } else {
    // balkon: balustrade met gouden knoppen en een raam/deur erachter
    for (let x = -0.22; x <= 0.105; x += 0.04) s.cyl(x, py + 0.025, 0.009, pz + 0.045, pz + 0.11, mat.plaster('#f4efe4', pz, pz + 0.2));
    s.box(-0.23, py + 0.01, pz + 0.11, 0.11, py + 0.04, pz + 0.125, mat.plaster('#efe7d6', pz, pz + 0.2));
    s.box(-0.23, y1, pz + 0.11, -0.2, py + 0.04, pz + 0.125, mat.plaster('#efe7d6', pz, pz + 0.2));
    s.box(0.08, y1, pz + 0.11, 0.11, py + 0.04, pz + 0.125, mat.plaster('#efe7d6', pz, pz + 0.2));
    for (const x of [-0.22, 0.1]) s.ell(x, py + 0.025, pz + 0.14, 0.014, 0.014, 0.014, mat.gold());
    // groot wapenschild met een kroontje boven het balkon
    crest(s, 'y', y1, -0.06, h - 0.1, 0.11, trim2, gold);
    crown(s, -0.06, y1 + 0.03, h - 0.03, 0.035);
  }
  // trap met een rode loper
  s.box(-0.13, y1 + 0.005, z0, 0.01, py + 0.02, z0 + 0.005, mat.cloth('#a3161f'));
  for (let k = 0; k < 3; k++) {
    const ya = py + 0.02 + k * 0.045; const yb = ya + 0.045; const zt = (z0 * (3 - k)) / 4;
    s.box(-0.24 - k * 0.015, ya, 0, 0.12 + k * 0.015, yb, zt, mat.stone(k % 2 ? tint(st.stone, 0.1) : st.stone));
    s.box(-0.13, ya, zt, 0.01, yb, zt + 0.005, mat.cloth('#a3161f'));
  }
  // lange vaandels aan de gevel
  wallBanner(s, 'y', y1, -0.31, 0.06, mid - 0.15, h - 0.06, trim2, '#d4a017');
  wallBanner(s, 'y', y1, 0.135, 0.06, mid - 0.15, h - 0.06, trim2, '#d4a017');
  wallBanner(s, 'x', x1, -0.16, 0.06, mid - 0.15, h - 0.06, trim2, '#d4a017');
  // beelden (wachters) bij de trap
  for (const x of [-0.33, 0.21]) {
    s.box(x - 0.04, 0.32, 0, x + 0.04, 0.4, 0.1, mat.stone(tint(st.stone, -0.05)));
    s.box(x - 0.048, 0.312, 0.1, x + 0.048, 0.408, 0.115, gold ? mat.gold() : mat.stone('#efe7d6'));
    const m = gold ? mat.gold() : mat.stone('#ded6c5');
    s.cap([x, 0.36, 0.13], [x, 0.36, 0.25], 0.022, m);
    s.ell(x, 0.36, 0.28, 0.018, 0.018, 0.022, m);
    s.cap([x + 0.025, 0.36, 0.13], [x + 0.025, 0.36, 0.33], 0.005, gold ? mat.gold() : mat.metal('#8e959f')); // speer
    s.ell(x - 0.02, 0.375, 0.2, 0.006, 0.03, 0.04, mat.plain(trim2)); // schildje
  }
  const A = {};
  if (L >= 2) {
    // hoektorens vooraan
    const tr = 0.085; const th = h + 0.16 + L * 0.04;
    for (const [x, y] of [[x1, y1], [x0, y1]]) {
      s.cyl(x, y, tr + 0.012, 0, z0, mat.stone(st.stone));
      s.cyl(x, y, tr, z0, th, roundM(st, z0, th));
      band(s, x - tr, y - tr, x + tr, y + tr, mid - 0.015, 0.001, trim);
      s.cyl(x, y, tr + 0.008, mid - 0.015, mid + 0.015, mat.plain(trim));
      s.cyl(x, y, tr + 0.01, th - 0.03, th, L >= 3 ? mat.gold() : mat.plain(trim));
      const tt = turretTop(s, st, x, y, tr, th, 0.3);
      window2(s, 'y', y + tr - 0.01, x - 0.025, mid + 0.06, 0.05, 0.12);
      if (gold) goldVane(s, x, y, tt - 0.02, 0.13);
      if (x === x0) A.flag = flagPole(s, x, y, tt - 0.03, 0.34);
    }
    // tuintje rechts: hagen en een fonteintje
    for (const [a0, b0, a1, b1] of [[0.33, -0.46, 0.47, -0.42], [0.43, -0.42, 0.47, 0.02], [0.33, 0.02, 0.47, 0.06]]) s.box(a0, b0, 0, a1, b1, 0.07, { k: 'leaf', c: rgb('#4b6832') });
    s.cyl(0.38, -0.2, 0.06, 0.012, 0.05, mat.stone('#cfc6b4'));
    s.cyl(0.38, -0.2, 0.048, 0.045, 0.052, mat.plain('#4f86b8', true));
    s.cyl(0.38, -0.2, 0.012, 0.05, 0.13, mat.stone('#d8d0bf'));
    s.ell(0.38, -0.2, 0.14, 0.016, 0.016, 0.02, gold ? mat.gold() : mat.plain('#bfe0f2', true));
    for (const [x, y] of [[0.36, 0.33], [-0.44, 0.33]]) { s.box(x - 0.04, y - 0.04, 0, x + 0.04, y + 0.04, 0.05, mat.stone('#a39b8c')); bush(s, x, y, 0.045); }
  }
  if (L >= 3) {
    // uitkijktoren midden op het dak met de grote gouden kroon
    const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2 - 0.02; const br = 0.1;
    const bz0 = h; const bz1 = top + 0.08;
    s.box(cx - br, cy - br, bz0, cx + br, cy + br, bz1, wallMat(wo.wall === 'stone' ? 'stone' : st.wall, wo.c || st.plaster, st, bz0, bz1));
    for (const [f, c, a] of [['y', cy + br, cx - 0.03], ['x', cx + br, cy - 0.03]]) s.win(f, c, a, a + 0.06, bz1 - 0.14, bz1 - 0.03);
    s.box(cx - br - 0.015, cy - br - 0.015, bz1, cx + br + 0.015, cy + br + 0.015, bz1 + 0.03, mat.gold());
    const cz = crown(s, cx, cy, bz1 + 0.03, 0.135);
    A.glow = [cx, cy, cz - 0.08];
    lampPost(s, -0.27, 0.46, 0.26); lampPost(s, 0.15, 0.46, 0.26);
  }
  if (!A.flag) A.flag = flagPole(s, (x0 + x1) / 2, (y0 + y1) / 2, top - 0.03, 0.3); // midden op het dak
  return A;
}

// Kathedraal: 1 stenen kerk met een pannendak, een gedrongen toren en een roosvenster; 2 zijbeuk met steunberen, leien,
// een hogere toren met spits en een traptorentje vooraan links; 3 pinakels op de steunberen, een vieringstorentje op het
// dak, een gouden band, beelden naast de poort en een gouden kruis.
function cathedral(s, st, L) {
  const x0 = -0.42; const x1 = 0.14; const y0 = -0.24; const y1 = 0.18; const h = 0.78 + L * 0.06;
  const wo = { wall: st.wall === 'timber' ? 'stone' : st.wall, c: st.wall === 'timber' ? '#d3cbb8' : null };
  const wo2 = { wall: st.wall === 'timber' ? 'stone' : st.wall, c: st.wall === 'timber' ? '#c9c0ac' : null };
  s.box(x0 - 0.05, y0 - 0.12, 0, x1 + 0.3, y1 + 0.12, 0.08, mat.stone(st.base));
  walls(s, st, x0, y0, x1, y1, 0.08, h, wo);
  if (L >= 2) { // zijbeuk met steunberen
    walls(s, st, x0 + 0.04, y1, x1 - 0.04, y1 + 0.1, 0.08, h * 0.55, wo2);
    for (let k = 0; k < 4; k++) {
      const x = x0 + 0.08 + k * 0.13;
      s.box(x - 0.02, y1 + 0.1, 0.08, x + 0.02, y1 + 0.15, h * 0.5, mat.stone('#b9b1a1'));
      if (L >= 3) { s.box(x - 0.024, y1 + 0.098, h * 0.5, x + 0.024, y1 + 0.152, h * 0.5 + 0.04, mat.stone('#a39a89')); s.cone(x, y1 + 0.125, 0.022, h * 0.5 + 0.04, h * 0.5 + 0.2, mat.stone('#a39a89')); }
      window2(s, 'y', y1 + 0.1, x + 0.03, 0.22, 0.05, 0.16); window2(s, 'y', y1, x + 0.03, h * 0.6, 0.05, 0.14);
    }
  } else for (let k = 0; k < 4; k++) window2(s, 'y', y1, x0 + 0.11 + k * 0.13, 0.3, 0.05, 0.2);
  const top = roof(s, st, x0, y0, x1, y1, h, 0.4, 'x', { level: L + 1, roofC: L >= 2 ? '#4f5866' : undefined });
  if (L >= 3) { // vieringstorentje op de nok en een gouden band
    const fx = -0.16;
    s.box(fx - 0.05, -0.08, top - 0.12, fx + 0.05, 0.02, top + 0.12, mat.stone('#d3cbb8'));
    window2(s, 'y', 0.02, fx - 0.015, top - 0.02, 0.03, 0.1);
    s.hip(fx - 0.06, -0.09, fx + 0.06, 0.03, top + 0.12, 0.34, mat.slate('#4f5866'), 0.01);
    s.cyl(fx, -0.03, 0.006, top + 0.44, top + 0.56, mat.gold());
    s.box(x0 - 0.02, y0 - 0.02, h - 0.03, x1 + 0.02, y1 + 0.02, h - 0.01, mat.gold());
  }
  // toren aan de voorkant (rechts, +x) met roosvenster en poort
  const tx0 = x1; const tx1 = x1 + 0.26; const ty0 = -0.13; const ty1 = 0.13; const th = h + 0.35 + L * 0.2;
  walls(s, st, tx0, ty0, tx1, ty1, 0.08, th, wo);
  s.win('x', tx1, -0.06, 0.06, 0.08, 0.38, mat.door('#4a2e18'));
  s.hcyl('x', 0, 0.58, 0.075, tx1 - 0.005, tx1 + 0.012, mat.glaze('#3d6fb5', tx1, 0));
  s.hcyl('x', 0, 0.58, 0.025, tx1 + 0.01, tx1 + 0.016, mat.gold());
  for (let z = 0.8; z + 0.2 < th; z += 0.32) { window2(s, 'x', tx1, -0.025, z, 0.05, 0.16); window2(s, 'y', ty1, tx0 + 0.1, z, 0.05, 0.16); }
  let peak;
  if (st.roof === 'gable' || st.roof === 'greek') {
    s.box(tx0 - 0.015, ty0 - 0.015, th, tx1 + 0.015, ty1 + 0.015, th + 0.04, mat.stone('#a39a89'));
    const sh = L <= 1 ? 0.3 : 0.55 + L * 0.14; // spits: een steile piramide (eerst een laag pannendakje)
    s.hip(tx0 + 0.01, ty0 + 0.01, tx1 - 0.01, ty1 - 0.01, th + 0.04, sh, L <= 1 ? mat.tiles(st.roofC || '#9a4630') : mat.slate('#4f5866'), 0.01);
    if (L >= 2) for (const [x, y] of [[tx0, ty0], [tx1, ty0], [tx0, ty1], [tx1, ty1]]) s.cone(x, y, 0.03, th + 0.04, th + 0.2, mat.stone('#a39a89'));
    peak = th + 0.04 + sh;
  } else peak = turretTop(s, st, (tx0 + tx1) / 2, 0, 0.14, th, 0.5 + L * 0.1);
  // kruis of piek (goud vanaf niveau 2)
  const cm = L >= 2 ? mat.gold() : mat.metal('#4d4f54');
  s.cyl((tx0 + tx1) / 2, 0, 0.008, peak - 0.02, peak + 0.14, cm);
  s.box((tx0 + tx1) / 2 - 0.04, -0.006, peak + 0.07, (tx0 + tx1) / 2 + 0.04, 0.006, peak + 0.09, cm);
  if (L >= 2) { // traptorentje vooraan links
    const m = roundM(st, 0, h + 0.2); const x = x0 + 0.0; const y = y1 + 0.11;
    s.cyl(x, y, 0.065, 0, h + 0.2, m); turretTop(s, st, x, y, 0.065, h + 0.2, 0.28);
    for (let z = 0.25; z < h; z += 0.3) s.win('y', y + 0.064, x - 0.01, x + 0.01, z, z + 0.08, mat.plain('#1d1a16'));
  }
  if (L >= 3) for (const y of [-0.1, 0.1]) { // beelden naast de poort
    s.box(tx1, y - 0.03, 0.08, tx1 + 0.05, y + 0.03, 0.14, mat.stone('#a39a89'));
    s.cap([tx1 + 0.025, y, 0.14], [tx1 + 0.025, y, 0.3], 0.02, mat.stone('#e8e2d2'));
    s.ell(tx1 + 0.025, y, 0.33, 0.02, 0.02, 0.024, mat.stone('#e8e2d2'));
    s.ell(tx1 + 0.025, y, 0.36, 0.022, 0.022, 0.006, mat.gold());
  }
  return { glow: [tx1 + 0.02, 0, 0.58] };
}

// versiering voor niveau 4 en 5: vaandels voor de deur, op niveau 5 ook een gouden piek op het dak
function dressHigh(s, st, L, type) {
  if (L < 4 || ['farm', 'quarry', 'goldmine', 'market', 'tower', 'monument', 'tc', 'mill', 'lodge', 'harbor'].includes(type)) return;
  let bx = -1e9; let by = -1e9; let bz = 0; let cx = 0; let cy = 0; let n = 0;
  for (const p of s.prims) { const b = p.bb; if (!b) continue; bx = Math.max(bx, b[3]); by = Math.max(by, b[4]); bz = Math.max(bz, b[5]); cx += (b[0] + b[3]) / 2; cy += (b[1] + b[4]) / 2; n++; }
  bx = Math.min(0.44, bx + 0.04); by = Math.min(0.44, by + 0.04);
  const c = st.trim || '#7a2b2b';
  bannerCloth(s, bx, by - 0.2, 0.24, 0.24, c, 'x');
  bannerCloth(s, bx - 0.2, by, 0.24, 0.24, c, 'y');
  if (L >= 5 && n) {
    cx /= n; cy /= n;
    s.cyl(cx, cy, 0.01, bz - 0.04, bz + 0.12, mat.gold());
    s.ell(cx, cy, bz + 0.14, 0.03, 0.03, 0.035, mat.gold());
    // gouden band rond de voet
    s.box(-0.47, -0.47, 0, 0.47, -0.455, 0.02, mat.gold()); s.box(-0.47, 0.455, 0, 0.47, 0.47, 0.02, mat.gold());
  }
}

// ---------- havenhuis (aan het water) ----------
// Het gewone havenhuis (zonder eigen uitzicht van het volk): variant = aan welke kant het water ligt; assen u en v van shore() (civkit.js).
// 1 vissershut met een roeiboot op de oever, netten te drogen; 2 stenen voet en pannen, een langere steiger met meerpalen; 3 een kade
// met een tredmolenkraan en een lantaarn; 4 een visafslag met luifel en vaandels; 5 een vuurtoren op zijn eigen rots, gouden windvaan.
function harbor(s, st, L, civ, variant = 0) {
  const h = shore(s, variant).as(civ || undefined); const g = L >= 5; const P = (u, v) => h.U(u, v); const A = {};
  ground(s, ...h.R(-0.48, -0.47, 0.44, 0.47)); if (L >= 2) { if (L >= 3) h.box(-0.48, -0.48, 0, 0.42, 0.48, 0.016, { k: 'stone', c: rgb('#b9b1a1'), row: 0.07, bw: 0.1 }); h.box(0.4, -0.5, -0.14, 0.5, 0.5, 0.036, mat.stone(st.base || '#a39b8c')); h.box(0.388, -0.505, 0.03, 0.512, 0.505, 0.047, mat.stone('#cfc8b8')); }
  // het huis achteraan, de nok naar het water
  const u0 = -0.45; const u1 = L <= 1 ? 0.0 : 0.1; const v0 = -0.44; const v1 = -0.08; const [x0, y0, x1, y1] = h.R(u0, v0, u1, v1); const vm = (v0 + v1) / 2; const H = L <= 1 ? 0.3 : L === 2 ? 0.36 : 0.42;
  if (L >= 2) s.box(x0 - 0.025, y0 - 0.025, 0, x1 + 0.025, y1 + 0.025, 0.07, mat.stone(st.base || '#a39b8c')); if (L <= 1) s.box(x0, y0, 0, x1, y1, H, mat.wood('#8a5f33')); else walls(s, st, x0, y0, x1, y1, 0.07, H);
  roof(s, st, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, H, L <= 1 ? 0.2 : 0.23, h.al, { level: L }); const z0 = L >= 2 ? 0.07 : 0; h.pane('+u', u1, vm - 0.06, vm + 0.06, z0, z0 + 0.21, mat.door(st.trim ? '#5a3a1e' : '#6b4224'), 0.016); h.pane('-u', u0, vm - 0.055, vm + 0.055, z0, z0 + 0.2, mat.door('#6b4224'), 0.016); for (const n of ['+v', '-v']) for (const u of [-0.29, -0.07]) h.pane(n, n[0] === '+' ? v1 : v0, u - 0.045, u + 0.045, H * 0.48, H * 0.48 + 0.1, 'win');
  if (L >= 2) { h.box(u1 + 0.01, vm - 0.09, z0 + 0.24, u1 + 0.1, vm + 0.09, z0 + 0.255, mat.wood('#7a5230')); for (const v of [vm - 0.08, vm + 0.08]) h.cap([u1, v, z0 + 0.16], [u1 + 0.09, v, z0 + 0.24], 0.007, mat.wood('#5a3a20')); }
  // voorkant: de roeiboot op de oever; vanaf 4 de visafslag
  if (L <= 3) { h.boat('none', 0, L === 3 ? -0.06 : 0.0, 0.25, 0.025, -0.1, 0.82, 0.02); for (const u of [-0.2, 0.16]) h.hcyl('v', u, 0.022, 0.022, 0.12, 0.38, mat.logs('#7a5129')); h.nets(-0.44, 0.04, -0.44, 0.42, 0.26); } else {
    const a0 = -0.42; const a1 = 0.12; const b0 = 0.08; const b1 = 0.4; for (const u of [a0, (a0 + a1) / 2, a1]) for (const [v, q] of [[b0, 0.38], [b1, 0.3]]) h.box(u - 0.012, v - 0.012, 0, u + 0.012, v + 0.012, q, mat.wood('#6b4523')); h.hull([[a0 - 0.03, b0 - 0.04, 0.39], [a1 + 0.03, b0 - 0.04, 0.39], [a0 - 0.03, b1 + 0.05, 0.285], [a1 + 0.03, b1 + 0.05, 0.285], [a0 - 0.03, b0 - 0.04, 0.405], [a1 + 0.03, b0 - 0.04, 0.405], [a0 - 0.03, b1 + 0.05, 0.3], [a1 + 0.03, b1 + 0.05, 0.3]], mat.cloth(st.trim || '#b8322a', '#efe6d2', h.al === 'y'));
    h.box(a0 + 0.02, 0.24, 0, a1 - 0.02, 0.37, 0.11, mat.wood('#9c6b3c')); h.box(a0, 0.225, 0.11, a1, 0.385, 0.125, mat.wood('#b98f5a')); for (let i = 0; i < 9; i++) { const [x, y] = P(a0 + 0.05 + i * 0.056, 0.27 + (i % 2) * 0.06); s.oell([x, y, 0.135], [[h.dy || 0.3, h.dx || 0.3, 0], [h.dx, -h.dy, 0], [0, 0, 1]], [0.032, 0.011, 0.01], mat.metal(['#a9b4bd', '#c4ced4', '#8fa3b0'][i % 3])); }
    for (const v of [-0.02, 0.44]) { const [x, y] = P(v < 0 ? 0.44 : 0.44, v < 0 ? -0.45 : 0.44); bannerCloth(s, x, y, 0.26, 0.26, st.trim || '#7a2b2b', h.al); }
  }
  const jl = [0, 1.12, 1.3, 1.4, 1.46, 1.38][L]; h.pier(L <= 1 ? 0.34 : 0.46, jl, { w: L >= 3 ? 0.12 : 0.1, z: 0.085, endH: 0.13, c: '#a5794b', h: L >= 3 ? 0.06 : 0.045, cap: g ? (u, v, z) => h.ell(u, v, z, 0.022, 0.022, 0.02, mat.gold()) : null });
  if (L >= 3) { // tredmolenkraan: een draaibare paal met een rad op een stenen voet, en een lantaarnpaal
    const u = 0.4; const v = L >= 4 ? -0.24 : -0.38; const m = mat.wood('#6b4523'); h.crane(u, v, 0.03, 0.62, { a: L >= 4 ? 0.3 : 0.5, r: 0.24, m }); h.hcyl('v', u - 0.02, 0.2, 0.1, v - 0.075, v - 0.03, mat.wood('#8a5f33')); h.hcyl('v', u - 0.02, 0.2, 0.078, v - 0.079, v - 0.026, mat.wood('#4a321c')); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; h.cap([u - 0.02 - Math.cos(a) * 0.09, v - 0.078, 0.2 - Math.sin(a) * 0.09], [u - 0.02 + Math.cos(a) * 0.09, v - 0.078, 0.2 + Math.sin(a) * 0.09], 0.007, mat.wood('#b98f5a')); h.cap([u - 0.02 - Math.cos(a) * 0.09, v - 0.027, 0.2 - Math.sin(a) * 0.09], [u - 0.02 + Math.cos(a) * 0.09, v - 0.027, 0.2 + Math.sin(a) * 0.09], 0.007, mat.wood('#b98f5a')); }
    if (!g) { const [x, y] = P(jl - 0.1, -0.09); s.cyl(x, y, 0.011, 0.085, 0.5, mat.metal('#34302c')); s.box(x - 0.026, y - 0.026, 0.48, x + 0.026, y + 0.026, 0.55, mat.plain('#ffd477')); s.hip(x - 0.03, y - 0.03, x + 0.03, y + 0.03, 0.55, 0.045, mat.metal('#2e2926'), 0.006); } h.coil(0.98, 0.03, 0.085, 0.9); }
  { const [x, y] = P(L >= 4 ? 0.24 : 0.26, L >= 3 ? -0.02 : -0.4); barrel(s, x, y); h.fish(0.32, 0.08, 0.014, 1); if (L >= 2) h.fish(0.31, L >= 4 ? 0.2 : 0.0, 0.014, 0.85, { k: 'wicker', c: rgb('#a98448') }); if (L >= 3) { const [a, b] = P(0.24, L >= 4 ? 0.44 : 0.42); crate(s, a, b, 0.045); } }
  h.angler(g ? 1.16 : jl - 0.13, 0.02, 0.085, g ? -1 : 1, { body: '#4f6a7a', skin: 0, hat: '#d8ae52' });
  if (g) { // vuurtoren op zijn eigen rots
    const [x, y] = P(1.57, 0); for (const [a, c, r, q] of [[0, 0, 0.24, 0.06], [0.12, 0.1, 0.12, 0.05], [-0.12, 0.1, 0.12, 0.045], [0.11, -0.12, 0.12, 0.045], [-0.1, -0.12, 0.13, 0.05]]) s.ell(x + a, y + c, -0.06, r, r * 0.92, 0.06 + q, mat.rock('#958e80')); s.cyl(x, y, 0.165, -0.1, 0.14, { ...mat.stone(st.base || '#a39b8c'), rd: 1 }); s.cyl(x, y, 0.172, 0.13, 0.155, mat.stone('#cfc8b8'));
    const w = (z) => 0.118 - ((z - 0.155) / 0.665) * 0.034; const zs = [0.155, 0.29, 0.42, 0.55, 0.69, 0.82]; for (let i = 0; i < 5; i++) s.frustum(x, y, w(zs[i]), w(zs[i + 1]), zs[i], zs[i + 1], mat.plaster(i % 2 ? '#b8322a' : '#f1ebdd', 0, 2)); h.pane('-u', 1.57 - 0.105, -0.035, 0.035, 0.155, 0.28, { k: 'door', sh: 2, c: rgb('#5a3a1e'), wc: rgb('#f1ebdd'), frame: rgb('#8a8378') }, 0.018); for (const [f, z] of [['+x', 0.45], ['+y', 0.45], ['-x', 0.6], ['-y', 0.6], ['+x', 0.72], ['+y', 0.72]]) { const X = f[1] === 'x'; pane(s, f, (X ? x : y) + (f[0] === '-' ? -1 : 1) * (w(z) - 0.008), (X ? y : x) - 0.02, (X ? y : x) + 0.02, z, z + 0.06, 'win', 0.014); }
    s.cyl(x, y, 0.128, 0.82, 0.842, mat.stone('#8a8378')); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; s.cyl(x + Math.cos(a) * 0.12, y + Math.sin(a) * 0.12, 0.005, 0.842, 0.895, mat.metal('#2e2926')); const b = ((i + 1) / 12) * Math.PI * 2; s.cap([x + Math.cos(a) * 0.12, y + Math.sin(a) * 0.12, 0.895], [x + Math.cos(b) * 0.12, y + Math.sin(b) * 0.12, 0.895], 0.0055, mat.metal('#2e2926')); } s.cyl(x, y, 0.06, 0.842, 0.99, mat.plain('#ffd98a')); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s.cyl(x + Math.cos(a) * 0.063, y + Math.sin(a) * 0.063, 0.0055, 0.842, 0.99, mat.metal('#2e2926')); }
    s.cyl(x, y, 0.085, 0.985, 1.0, mat.metal('#2e2926')); s.cone(x, y, 0.082, 1.0, 1.11, mat.metal('#7a2b22')); goldVane(s, x, y, 1.1, 0.11); A.glow = [x, y, 0.91]; }
  return A;
}

// ---------- poortgebouw (2 tegels breed, in de muur) ----------
// p = { level, ax, st }: ax = richting van de muur ('x' of 'y'), st = hoe ver de deuren open staan (0 dicht .. 4 open).
// Gebouwd in eigen assen: u langs de muur, v dwars erop (de doorgang). Elk niveau ziet er beter uit:
//   1 houten torens met een uitkijkplatform, loopbrug, plankendeuren met ijzerbeslag
//   2 + stenen voet, dakjes van planken, een overdekte loopbrug, fakkels
//   3 stenen torens met kantelen, een gemetselde boog, poortgebouw erboven, valhek
//   4 + uitkragende borstwering, vaandels en een wapenschild boven de boog, schietgaten
//   5 lichte steen, torenspitsen met goud, gouden band
export const GATE_STATES = 3; // 4 beelden: dicht, 1/3, 2/3, open
export function gateScene(p) {
  const s = new Scene();
  curEmb = EMB[p.civ] || EMB.none;
  const L = Math.max(1, Math.min(5, p.level || 1));
  const X = p.ax === 'y'; // muur langs y: u = y, v = x
  const xy = (u, v) => (X ? [v, u] : [u, v]);
  const B = (u0, v0, z0, u1, v1, z1, m) => { const [a, b] = xy(u0, v0); const [c, d] = xy(u1, v1); s.box(Math.min(a, c), Math.min(b, d), z0, Math.max(a, c), Math.max(b, d), z1, m); };
  const C = (u, v, r, z0, z1, m) => { const [x, y] = xy(u, v); s.cyl(x, y, r, z0, z1, m); };
  const K = (u, v, r, z0, z1, m) => { const [x, y] = xy(u, v); s.cone(x, y, r, z0, z1, m); };
  const E = (u, v, z, ru, rv, rz, m) => { const [x, y] = xy(u, v); const [rx, ry] = xy(ru, rv); s.ell(x, y, z, rx, ry, rz, m); };
  const Cap = (a, b, r, m) => s.cap([...xy(a[0], a[1]), a[2]], [...xy(b[0], b[1]), b[2]], r, m);
  const Hip = (u0, v0, u1, v1, z0, h, m, oh) => { const [a, b] = xy(u0, v0); const [c, d] = xy(u1, v1); s.hip(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), z0, h, m, oh); };
  const Gable = (u0, v0, u1, v1, z0, h, m, oh) => { const [a, b] = xy(u0, v0); const [c, d] = xy(u1, v1); s.gable(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), z0, h, X ? 'y' : 'x', m, oh); };
  const Win = (face, c, a0, a1, z0, z1, m) => { // face 'v' = voorkant (v = c), 'u' = zijkant (u = c)
    if ((face === 'v') !== X) s.win('y', c, a0, a1, z0, z1, m); else s.win('x', c, a0, a1, z0, z1, m);
  };
  // schuin geplaatste plank (deurvleugel): middelpunt (cu, cv), richting (du, dv), halve lengte hl, halve dikte ht
  const OBox = (cu, cv, du, dv, hl, ht, z0, z1, m) => {
    const nu = -dv; const nv = du;
    const pl = (au, av, d) => { const [nx, ny] = xy(au, av); return [nx, ny, 0, d]; };
    const dc = du * cu + dv * cv; const nc = nu * cu + nv * cv;
    const ext = hl + ht; const [x, y] = xy(cu, cv);
    s.poly([pl(du, dv, dc + hl), pl(-du, -dv, -dc + hl), pl(nu, nv, nc + ht), pl(-nu, -nv, -nc + ht), [0, 0, -1, -z0], [0, 0, 1, z1]],
      [x - ext, y - ext, z0, x + ext, y + ext, z1], m);
  };
  const open = Math.max(0, Math.min(1, (p.st || 0) / GATE_STATES));
  const ang = open * 1.35; // deuren draaien naar +v open
  const stone = L >= 3;
  const hu = stone ? 0.55 : 0.58; // halve breedte van de doorgang
  const tc = stone ? 0.8 : 0.79; // midden van een toren
  const tu = stone ? 0.24 : 0.2; const tv = stone ? 0.27 : 0.22; // halve maten van een toren
  // deurvleugels met planken, ijzeren banden en (hout) een schoorbalk
  const doorH = stone ? 0.47 : 0.55;
  const leaves = (doorC, bandC) => {
    for (const sg of [-1, 1]) {
      const hgU = sg * hu; // scharnier
      const du = -sg * Math.cos(ang); const dv = Math.sin(ang);
      const hl = hu / 2 - 0.005;
      const cu = hgU + du * hl; const cv = dv * hl;
      OBox(cu, cv, du, dv, hl, 0.022, 0.0, doorH, mat.door(doorC));
      for (const z of [0.09, doorH - 0.12]) OBox(cu + -dv * 0.026, cv + du * 0.026, du, dv, hl * 0.96, 0.006, z, z + 0.035, mat.metal(bandC));
      if (!stone) {
        const a = [hgU + du * 0.04 - dv * 0.03, dv * 0.04 + du * 0.03, 0.12]; const b = [hgU + du * (hu - 0.06) - dv * 0.03, dv * (hu - 0.06) + du * 0.03, doorH - 0.15];
        Cap(a, b, 0.016, mat.wood('#6b4224'));
      }
      // ring om open te trekken
      E(hgU + du * (hu - 0.09) - dv * 0.03, dv * (hu - 0.09) + du * 0.03, doorH * 0.5, 0.018, 0.018, 0.018, mat.metal('#3b3733'));
    }
  };
  let flagZ;
  const own = p.civ && CIV_GATES[p.civ];
  if (own) { // poort van het volk (civwalls.js); de deuren blijven dezelfde
    const G = {
      s, xy, B, C, K, E, Cap, Hip, Gable, Win, L, tc, tu, tv, hu, doorH,
      batter: (u0, v0, u1, v1, z0, z1, a, b, m) => { const [x0, y0] = xy(u0, v0); const [x1, y1] = xy(u1, v1); const [ta, tb] = X ? [b, a] : [a, b]; batter(s, Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), z0, z1, ta, tb, m); },
      dome: (u, v, r, z, h, m) => { const [x, y] = xy(u, v); dome(s, x, y, r, z, h, m); },
    };
    flagZ = own(G);
    leaves({ yamato: '#2a201a', persia: '#5a3a22', vikings: L >= 4 ? '#7c2e20' : '#5e4329', chinese: L >= 2 ? '#8e2a20' : '#5a3a22', turks: '#5e3a20', babylon: '#6a4526' }[p.civ] || '#6b4224', L >= 5 && (p.civ === 'chinese' || p.civ === 'babylon') ? '#c99a34' : '#2f2c29');
  } else if (!stone) {
    const H = (30 + 5 * L) / 39.19;
    for (const sg of [-1, 1]) {
      const u = sg * tc;
      if (L >= 2) B(u - tu - 0.03, -tv - 0.03, 0, u + tu + 0.03, tv + 0.03, 0.2, mat.stone('#a39b8c'));
      B(u - tu, -tv, L >= 2 ? 0.2 : 0, u + tu, tv, H, mat.logs('#7a5230'));
      // uitkijkplatform: vloer, paaltjes, borstwering en een dak
      B(u - tu - 0.05, -tv - 0.05, H, u + tu + 0.05, tv + 0.05, H + 0.04, mat.wood('#6b4523'));
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) Cap([u + a * (tu + 0.03), b * (tv + 0.03), H + 0.04], [u + a * (tu + 0.03), b * (tv + 0.03), H + 0.3], 0.016, mat.logs('#6b4523'));
      B(u - tu - 0.04, tv + 0.02, H + 0.04, u + tu + 0.04, tv + 0.045, H + 0.13, mat.wood('#8a5a30'));
      B(u - tu - 0.04, -tv - 0.045, H + 0.04, u + tu + 0.04, -tv - 0.02, H + 0.13, mat.wood('#8a5a30'));
      Hip(u - tu - 0.07, -tv - 0.07, u + tu + 0.07, tv + 0.07, H + 0.3, 0.24, L >= 2 ? mat.tiles('#7a4a2a') : mat.thatch(), 0.03);
      // puntige palen bovenaan de toren
      Win('v', tv, u - 0.025, u + 0.025, H * 0.55, H * 0.55 + 0.1, mat.plain('#1d1a16'));
    }
    // loopbrug over de doorgang: balken, plankenvloer, leuningen (2: overdekt)
    const zb = doorH + 0.08;
    for (const v of [-0.12, 0.12]) s.hcyl(X ? 'y' : 'x', xy(0, v)[X ? 0 : 1], zb - 0.03, 0.035, -tc, tc, mat.logs('#6b4523'));
    B(-tc + tu, -0.16, zb, tc - tu, 0.16, zb + 0.04, mat.wood('#8a5a30'));
    for (const v of [-0.15, 0.15]) {
      for (let k = -2; k <= 2; k++) Cap([k * 0.13, v, zb + 0.04], [k * 0.13, v, zb + 0.2], 0.012, mat.wood('#6b4523'));
      Cap([-tc + tu, v, zb + 0.18], [tc - tu, v, zb + 0.18], 0.012, mat.wood('#6b4523'));
    }
    if (L >= 2) {
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) Cap([a * 0.5, b * 0.15, zb + 0.04], [a * 0.5, b * 0.15, zb + 0.34], 0.014, mat.logs('#6b4523'));
      Gable(-0.56, -0.2, 0.56, 0.2, zb + 0.34, 0.16, mat.tiles('#7a4a2a'), 0.03);
      // fakkels naast de poort
      for (const sg of [-1, 1]) { Cap([sg * (hu + 0.02), tv + 0.03, 0.42], [sg * (hu + 0.02), tv + 0.1, 0.5], 0.012, mat.wood('#4a3220')); E(sg * (hu + 0.02), tv + 0.11, 0.53, 0.025, 0.025, 0.035, mat.plain('#ffb347')); }
    }
    leaves('#7a4a24', '#3b3733');
    flagZ = L >= 2 ? zb + 0.5 : zb + 0.2;
  } else {
    const Ht = (34 + 4 * L) / 39.19;
    const st = mat.stone(L >= 5 ? '#d8d0bd' : L >= 4 ? '#c2baa8' : '#b9b1a1');
    const dark = mat.stone(L >= 5 ? '#bdb4a0' : '#a39a89');
    const trim = mat.stone(L >= 5 ? '#eee6d2' : '#cfc7b5');
    const merlons = (u0, v0, u1, v1, z, m) => {
      const w = 0.06; const mh = 0.09;
      for (let a = u0; a < u1 - 0.02; a += 0.12) { B(a, v1 - 0.035, z, Math.min(u1, a + w), v1, z + mh, m); B(a, v0, z, Math.min(u1, a + w), v0 + 0.035, z + mh, m); }
      for (let a = v0 + 0.12; a < v1 - 0.1; a += 0.12) { B(u1 - 0.035, a, z, u1, Math.min(v1, a + w), z + mh, m); B(u0, a, z, u0 + 0.035, Math.min(v1, a + w), z + mh, m); }
    };
    for (const sg of [-1, 1]) {
      const u = sg * tc;
      B(u - tu - 0.03, -tv - 0.03, 0, u + tu + 0.03, tv + 0.03, 0.14, dark); // voet
      B(u - tu, -tv, 0.14, u + tu, tv, Ht, st);
      B(u - tu - 0.012, -tv - 0.012, Ht * 0.55, u + tu + 0.012, tv + 0.012, Ht * 0.55 + 0.03, trim); // lijst
      let top = Ht;
      if (L >= 4) { B(u - tu - 0.05, -tv - 0.05, Ht - 0.02, u + tu + 0.05, tv + 0.05, Ht + 0.1, dark); top = Ht + 0.1; } // uitkragende borstwering
      merlons(u - tu - (L >= 4 ? 0.05 : 0.01), -tv - (L >= 4 ? 0.05 : 0.01), u + tu + (L >= 4 ? 0.05 : 0.01), tv + (L >= 4 ? 0.05 : 0.01), top, dark);
      // schietgaten
      Win('v', tv, u - 0.018, u + 0.018, Ht * 0.3, Ht * 0.3 + 0.13, mat.plain('#1d1a16'));
      Win('v', tv, u - 0.018, u + 0.018, Ht * 0.68, Ht * 0.68 + 0.13, mat.plain('#1d1a16'));
      Win('u', u + sg * tu, -0.018, 0.018, Ht * 0.68, Ht * 0.68 + 0.13, mat.plain('#1d1a16'));
      if (L >= 5) {
        K(u, 0, Math.max(tu, tv) + 0.07, top + 0.02, top + 0.46, mat.slate('#4a5868'));
        Cap([u, 0, top + 0.44], [u, 0, top + 0.56], 0.01, mat.gold());
        E(u, 0, top + 0.58, 0.022, 0.022, 0.022, mat.gold());
      }
    }
    // poortgebouw boven de doorgang, met een gemetselde boog eronder
    const spring = 0.47; const rise = 0.2; const zb = spring + rise + 0.02;
    const Hb = Math.max(zb + 0.3, Ht * 0.8);
    const bv = 0.22;
    B(-tc + tu - 0.01, -bv, zb, tc - tu + 0.01, bv, Hb, st);
    merlons(-tc + tu, -bv, tc - tu, bv, Hb, dark);
    if (L >= 5) B(-tc + tu, -bv - 0.012, Hb - 0.06, tc - tu, bv + 0.012, Hb - 0.03, mat.gold()); // gouden band
    const arch = (u) => spring + rise * Math.sqrt(Math.max(0, 1 - (u / hu) ** 2));
    const n = 12;
    for (let k = 0; k < n; k++) {
      const a = -hu + (k / n) * 2 * hu; const b = a + (2 * hu) / n; const z = arch((a + b) / 2);
      B(a, -bv, z, b, bv, zb + 0.001, st);
      // boogstenen (lichter) aan voor- en achterkant
      for (const sgv of [-1, 1]) B(a + 0.003, sgv > 0 ? bv : -bv - 0.014, z - 0.035, b - 0.003, sgv > 0 ? bv + 0.014 : -bv, z + 0.035, trim);
    }
    B(-0.05, bv, spring + rise - 0.06, 0.05, bv + 0.022, spring + rise + 0.07, trim); // sluitsteen
    // vast houten vlak in de boog boven de deuren
    for (let k = 0; k < n; k++) { const a = -hu + (k / n) * 2 * hu; const b = a + (2 * hu) / n; const z = arch((a + b) / 2); if (z > doorH + 0.01) B(a, -0.015, doorH, b, 0.015, z, mat.door('#5e3a1e')); }
    leaves('#6b4224', '#2f2c29');
    // valhek: ijzeren rooster voor de deuren, opgetrokken als de poort open is
    const pz = open * (spring + rise - 0.04);
    const pv = 0.13;
    for (let a = -hu + 0.06; a < hu - 0.02; a += 0.1) B(a - 0.008, pv - 0.008, pz, a + 0.008, pv + 0.008, Math.min(pz + spring + rise - 0.02, zb - 0.01), mat.metal('#3a3632'));
    for (const z of [0.12, 0.3, 0.48, 0.62]) if (pz + z < zb - 0.02 && pz + z < arch(0) - 0.02) B(-hu + 0.04, pv - 0.007, pz + z, hu - 0.04, pv + 0.007, pz + z + 0.016, mat.metal('#3a3632'));
    if (L >= 4) {
      // wapenschild boven de boog en twee vaandels
      E(0, bv + 0.01, zb + 0.15, 0.09, 0.012, 0.1, mat.cloth('#2e5fa8'));
      E(0, bv + 0.02, zb + 0.15, 0.04, 0.008, 0.045, L >= 5 ? mat.gold() : mat.plain('#e0b23a'));
      for (const sg of [-1, 1]) {
        B(sg * 0.34 - 0.07, bv + 0.004, Hb - 0.36, sg * 0.34 + 0.07, bv + 0.016, Hb - 0.03, mat.banner('#b8322a', '#e0b23a', 1));
        Cap([sg * 0.34 - 0.09, bv + 0.03, Hb - 0.02], [sg * 0.34 + 0.09, bv + 0.03, Hb - 0.02], 0.008, mat.wood('#4a3220'));
      }
    }
    // fakkels naast de poort
    for (const sg of [-1, 1]) { Cap([sg * (hu + 0.04), tv + 0.02, 0.4], [sg * (hu + 0.04), tv + 0.09, 0.48], 0.012, mat.metal('#3b3733')); E(sg * (hu + 0.04), tv + 0.1, 0.51, 0.025, 0.025, 0.035, mat.plain('#ffb347')); }
    flagZ = Hb + 0.12;
  }
  s.anchors = { flag: [...xy(0, 0), flagZ] };
  return s;
}

// ---------- grote gebouwen (2x2; het monument en de kathedraal 3x3) ----------
// Het hoofdgebouw is het ontwerp van 1x1 (met al zijn details per niveau en volk), groter (k) achteraan op het erf gezet; op de
// rest van het grondvlak komt een erf dat bij het gebouw hoort (oefenterrein, schietbanen, wei, marktplein, ...).
// Achteraan = -x en -y; de kijker ziet de voorkant (+x en +y). Grondvlak van 2x2: -1..1 (het monument is ontworpen op
// 4x4, -2..2, en de kathedraal op -1..1; FIT schaalt ze naar 3x3).

// dezelfde scène, geschaald (k) en verschoven (dx, dy), ook de materialen die een plaats kennen
// Dezelfde scène, geschaald (k in het grondvlak, kz in de hoogte) en verschoven. kz != k maakt een gebouw hoger zonder
// zijn voet te veranderen (zie TALL). Ronde dingen die liggen (hcyl) of vrij in de ruimte staan (cap, rcone) blijven
// rond: enkel hun plaats volgt kz. kk/kzz = de schaal tot nu toe (voor figuren op een geschaald erf, zie figXf).
function xf(s, k, dx = 0, dy = 0, kz = k) {
  const M = (m) => {
    if (!m || typeof m !== 'object') return m;
    if (m.k === 'plaster' && (m.z0 !== undefined || m.z1 !== undefined)) return { ...m, z0: (m.z0 || 0) * kz, z1: (m.z1 ?? 1) * kz };
    if ((m.k === 'clap' || m.k === 'namako') && m.z0 !== undefined) return { ...m, z0: m.z0 * kz };
    if (m.k === 'frieze') return { ...m, z0: m.z0 * kz, z1: m.z1 * kz };
    if (m.k === 'glaze') return { ...m, cx: (m.cx || 0) * k + dx, cy: (m.cy || 0) * k + dy };
    if (m.k === 'target') return { ...m, cx: (m.cx || 0) * k + dx, cy: (m.cy || 0) * k + dy, cz: (m.cz || 0) * kz, r: (m.r || 0.1) * k };
    return m;
  };
  const P = (a) => [a[0] * k + dx, a[1] * k + dy, a[2] * kz];
  const Z = (z) => (z <= -1e8 ? z : z * kz);
  return {
    kk: (s.kk || 1) * k, kzz: (s.kzz || 1) * kz,
    lights: s.lights,
    get prims() { return s.prims; }, pt: (a) => s.pt(P(a)),
    box: (x0, y0, z0, x1, y1, z1, m) => s.box(x0 * k + dx, y0 * k + dy, z0 * kz, x1 * k + dx, y1 * k + dy, z1 * kz, M(m)),
    poly: (planes, bb, m) => s.poly(planes.map(([a, b, c, d]) => [a * kz, b * kz, c * k, kz * (k * d + a * dx + b * dy)]),
      [bb[0] * k + dx, bb[1] * k + dy, bb[2] * kz, bb[3] * k + dx, bb[4] * k + dy, bb[5] * kz], M(m)),
    gable: (x0, y0, x1, y1, z0, h, along, m, oh = 0.05) => s.gable(x0 * k + dx, y0 * k + dy, x1 * k + dx, y1 * k + dy, z0 * kz, h * kz, along, M(m), oh * k),
    hip: (x0, y0, x1, y1, z0, h, m, oh = 0.05) => s.hip(x0 * k + dx, y0 * k + dy, x1 * k + dx, y1 * k + dy, z0 * kz, h * kz, M(m), oh * k),
    hcyl: (ax, c1, cz, r, a0, a1, m) => (ax === 'x' ? s.hcyl('x', c1 * k + dy, cz * kz, r * k, a0 * k + dx, a1 * k + dx, M(m)) : s.hcyl('y', c1 * k + dx, cz * kz, r * k, a0 * k + dy, a1 * k + dy, M(m))),
    skin: (parts, m, q, o = {}) => s.skin(mapSkin(parts, P, (v) => v, k), M(m), (q ?? 0.012) * k, { ...o, clip: mapClip(o.clip, P, (v) => v), kc: (o.kc || 0.009) * k }),
    cap: (a, b, r, m) => s.cap(P(a), P(b), r * k, M(m)),
    rcone: (a, b, ra, rb, m, sc, zmin) => s.rcone(P(a), P(b), ra * k, rb * k, M(m), sc, zmin == null ? zmin : Z(zmin)),
    frustum: (cx, cy, r0, r1, z0, z1, m, sc, top) => s.frustum(cx * k + dx, cy * k + dy, r0 * k, r1 * k, z0 * kz, z1 * kz, M(m), sc, top),
    oell: (c, ax, r, m) => {
      if (kz === k) return s.oell(P(c), ax, r.map((v) => v * k), M(m));
      // niet gelijk geschaald: de assen mee uitrekken (benadering, enkel voor kleine schuine dingen)
      const A = ax.map((a) => [a[0] * k, a[1] * k, a[2] * kz]);
      return s.oell(P(c), A, r.map((v, i) => v * Math.hypot(...A[i]) / (Math.hypot(...ax[i]) || 1)), M(m));
    },
    cyl: (cx, cy, r, z0, z1, m) => s.cyl(cx * k + dx, cy * k + dy, r * k, z0 * kz, z1 * kz, M(m)),
    cone: (cx, cy, r, z0, z1, m) => s.cone(cx * k + dx, cy * k + dy, r * k, z0 * kz, z1 * kz, M(m)),
    ell: (cx, cy, cz, rx, ry, rz, m, zmin = -1e9) => s.ell(cx * k + dx, cy * k + dy, cz * kz, rx * k, ry * k, rz * kz, M(m), Z(zmin)),
    win: (face, c, a0, a1, z0, z1, m = 'win', d = 0.012) => (face === 'y'
      ? s.win('y', c * k + dy, a0 * k + dx, a1 * k + dx, z0 * kz, z1 * kz, M(m), d * k)
      : s.win('x', c * k + dx, a0 * k + dy, a1 * k + dy, z0 * kz, z1 * kz, M(m), d * k)),
  };
}
const xfPoint = (a, B) => (Array.isArray(a) ? [a[0] * B.k + B.dx, a[1] * B.k + B.dy, a[2] * (B.kz ?? B.k)] : a);
// een figuur (mens, paard, ram) op (x, y) in een geschaalde scène: altijd even groot als in het spel (k = FK), hoe het
// gebouw zelf ook geschaald is (anders werden de priesters op het voorplein van de kathedraal 1,5x te groot)
const figXf = (s, x, y, k = FK) => xf(s, k / (s.kk || 1), x, y, k / (s.kzz || 1));

// grond: aangestampt zand, kasseien of een plein van platen
const groundM = (c) => ({ k: 'dirt', c: rgb(c) });
function ground(s, x0, y0, x1, y1, c = '#c2a271') { s.box(x0, y0, 0, x1, y1, 0.01, groundM(c)); }
function paving(s, x0, y0, x1, y1, c = '#bdb4a2', z = 0.016) { s.box(x0, y0, 0, x1, y1, z, { k: 'stone', c: rgb(c), row: 0.07, bw: 0.1 }); }
// een figuur op het erf (zelfde 3D-mensen als in het spel, iets groter zodat ze even groot lijken als de lopende figuren)
const FK = 1.0; // (figXf: ware grootte in tegels; mensen en dieren worden in live() op mensenmaat gebracht, zie MAN in gaits.js)
// Mensen en dieren op een erf komen niet in het beeld van het gebouw: build() houdt bij wie waar staat (scene.actors) en het
// spel tekent ze levend op die plaats (yardlife.js: wat ze doen; town.js drawYard). kk = soort zoals in figureScene.
let actors = null;
function live(kk, bake) {
  return (s, L, mode = 'idle', f = 0) => {
    if (!actors || L.still) { const i0 = s.prims.length; bake(xf(s, MAN), L, mode, f); mark(s.prims, i0); return; }
    const o = s.pt([0, 0, 0]).slice(); const u = s.pt([1, 0, 0]); const v = s.pt([0, 0, 1]);
    actors.push({ k: kk, x: o[0], y: o[1], z: o[2], s: v[2] - o[2], d: ((Math.round(Math.atan2(u[1] - o[1], u[0] - o[0]) / (Math.PI / 4)) % 8) + 8) % 8, L, m: mode, f });
  };
}
// ezel (k = grootte) die op (x, y) aan een maalsteen in (qx, qy) trekt; h = hoogte van de trekboom. Die boom tekent het spel mee.
function donkey(s, qx, qy, h, x, y, k = 0.66) {
  liveHorse(figXf(s, x, y, k), { horse: '#5d564e', noRider: true }, 'walk', 2);
  if (actors) actors[actors.length - 1].mill = s.pt([qx, qy, h]).slice(); else s.cap([qx, qy, h], [x, y, h * 0.8], 0.01, mat.wood('#6b4523'));
}
const livePerson = live('p', figPerson); const liveHorse = live('h', figHorse); const liveCamel = live('k', figCamel); const liveSheep = live('s', figSheep);
function fig(s, x, y, L, mode = 'idle', f = 0) { livePerson(figXf(s, x, y), curCiv && !L.civ ? { civ: curCiv, ...L } : L, mode, f); }
function trainingDummy(s, x, y) {
  s.cyl(x, y, 0.012, 0, 0.36, mat.wood('#6b4523'));
  s.ell(x, y, 0.3, 0.05, 0.05, 0.08, mat.hay());
  s.box(x - 0.006, y - 0.08, 0.3, x + 0.006, y + 0.08, 0.32, mat.wood('#6b4523'));
  s.ell(x, y, 0.4, 0.035, 0.035, 0.035, mat.hay());
}
function weaponRack(s, x, y, w = 0.22) {
  s.box(x - 0.01, y - w / 2, 0, x + 0.01, y - w / 2 + 0.02, 0.32, mat.wood('#5a3a1e'));
  s.box(x - 0.01, y + w / 2 - 0.02, 0, x + 0.01, y + w / 2, 0.32, mat.wood('#5a3a1e'));
  s.box(x - 0.012, y - w / 2, 0.27, x + 0.012, y + w / 2, 0.29, mat.wood('#5a3a1e'));
  for (let k = 0; k < 4; k++) { const yy = y - w / 2 + 0.04 + k * ((w - 0.08) / 3); s.cap([x + 0.015, yy, 0.02], [x + 0.005, yy, 0.42], 0.006, mat.wood('#7a4a24')); s.cone(x + 0.005, yy, 0.01, 0.42, 0.47, mat.metal('#dfe5ec')); }
}
function target(s, x, y, gold = false, z = 0.26, r = 0.09) {
  s.box(x - 0.01, y - 0.06, 0, x + 0.01, y - 0.04, z + 0.02, mat.wood('#6b4523'));
  s.box(x - 0.01, y + 0.04, 0, x + 0.01, y + 0.06, z + 0.02, mat.wood('#6b4523'));
  s.hcyl('x', y, z, r, x - 0.015, x + 0.015, gold ? mat.gold() : { k: 'target', cy: y, cz: z, r });
  s.box(x + 0.02, y - 0.1, 0, x + 0.12, y + 0.1, 0.12, mat.hay()); // stro achter de schijf
}
function trough(s, x, y, along = 'x', stone = false) {
  const [w, d] = along === 'x' ? [0.13, 0.05] : [0.05, 0.13];
  s.box(x - w, y - d, 0, x + w, y + d, 0.08, stone ? mat.stone('#a39b8c') : mat.wood('#7a5129'));
  s.box(x - w + 0.012, y - d + 0.012, 0.066, x + w - 0.012, y + d - 0.012, 0.07, mat.plain('#4f86b8', true));
}
function stallAt(s, x, y, k, sc = 1) {
  const cols = [['#c0392b', '#efe6cf'], ['#2e7d4f', '#efe6cf'], ['#2c5fae', '#efe6cf'], ['#d9a441', '#7a2b2b']];
  for (const [dx, dy] of [[-0.13, -0.1], [0.13, -0.1], [-0.13, 0.1], [0.13, 0.1]]) s.box(x + dx * sc - 0.01, y + dy * sc - 0.01, 0, x + dx * sc + 0.01, y + dy * sc + 0.01, 0.32, mat.wood('#6b4523'));
  s.box(x - 0.13 * sc, y - 0.1 * sc, 0.12, x + 0.13 * sc, y + 0.1 * sc, 0.15, mat.wood('#8a5f33'));
  const [c1, c2] = cols[k % cols.length];
  s.gable(x - 0.14 * sc, y - 0.11 * sc, x + 0.14 * sc, y + 0.11 * sc, 0.32, 0.08, 'x', mat.cloth(c1, c2, false), 0.03);
  const goods = [['#d9483b', '#e9b93a', '#6ba33a'], ['#e8d9b0', '#c49a62', '#8a5a30'], ['#7a3a8a', '#2c5fae', '#e8e0cc'], ['#f2c230', '#d9483b', '#efe6d2']][k % 4];
  goods.forEach((c, i) => s.ell(x + (i - 1) * 0.06 * sc, y + (i === 1 ? 0.03 : -0.02) * sc, 0.17, 0.03, 0.03, 0.025, mat.plain(c)));
}
function cart(s, x, y, load = 'crates') {
  s.box(x - 0.14, y - 0.08, 0.07, x + 0.14, y + 0.08, 0.1, mat.wood('#7a5129'));
  for (const [ex, ey] of [[x - 0.14, y - 0.08], [x + 0.14, y - 0.08], [x - 0.14, y + 0.08], [x + 0.14, y + 0.08]]) s.box(ex - 0.008, ey - 0.008, 0.1, ex + 0.008, ey + 0.008, 0.16, mat.wood('#5a3a1e'));
  for (const wy of [y - 0.095, y + 0.095]) s.hcyl('y', x - 0.04, 0.065, 0.065, wy - 0.012, wy + 0.012, mat.wood('#5a3a1e'));
  s.cap([x + 0.14, y - 0.04, 0.09], [x + 0.34, y - 0.03, 0.05], 0.008, mat.wood('#6b4523'));
  s.cap([x + 0.14, y + 0.04, 0.09], [x + 0.34, y + 0.03, 0.05], 0.008, mat.wood('#6b4523'));
  if (load === 'crates') { s.box(x - 0.12, y - 0.07, 0.1, x - 0.02, y + 0.01, 0.18, mat.wood('#a8743f')); s.box(x, y - 0.06, 0.1, x + 0.11, y + 0.06, 0.2, mat.wood('#b8854a')); }
  else if (load === 'stone') { s.box(x - 0.11, y - 0.06, 0.1, x + 0.0, y + 0.06, 0.18, mat.stone('#d3cbb8')); s.box(x + 0.01, y - 0.06, 0.1, x + 0.11, y + 0.05, 0.17, mat.stone('#c9c0ab')); }
  else for (const [dx, dy, dz] of [[-0.07, -0.02, 0], [0.0, 0.02, 0], [0.07, -0.01, 0], [-0.03, 0, 0.05], [0.04, 0.01, 0.05]]) s.ell(x + dx, y + dy, 0.14 + dz, 0.04, 0.035, 0.04, mat.plain('#cdb88c'));
}
function fountain(s, x, y, r = 0.16, gold = false) {
  s.cyl(x, y, r, 0, 0.08, mat.stone('#cfc6b4'));
  s.cyl(x, y, r - 0.025, 0.06, 0.075, mat.plain('#4f86b8', true));
  s.cyl(x, y, 0.03, 0.07, 0.24, mat.stone('#d8d0bf'));
  s.cyl(x, y, 0.07, 0.22, 0.25, mat.stone('#d8d0bf'));
  s.ell(x, y, 0.29, 0.025, 0.025, 0.04, gold ? mat.gold() : mat.plain('#bfe0f2', true));
}
function statue(s, x, y, gold = false, h = 0.3) {
  s.box(x - 0.06, y - 0.06, 0, x + 0.06, y + 0.06, 0.12, mat.stone('#a39a89'));
  const m = gold ? mat.gold() : mat.stone('#ded6c5');
  s.cap([x, y, 0.14], [x, y, 0.12 + h * 0.6], 0.035, m);
  s.ell(x, y, 0.12 + h * 0.7, 0.028, 0.028, 0.032, m);
  s.cap([x, y + 0.03, 0.12 + h * 0.5], [x + 0.04, y + 0.06, 0.12 + h * 0.85], 0.012, m);
}
const { bush, palm, cypress } = plants;
function brazier(s, x, y) {
  s.cyl(x, y, 0.025, 0, 0.26, mat.metal('#3a3c40'));
  s.cyl(x, y, 0.06, 0.26, 0.31, mat.gold());
  s.ell(x, y, 0.35, 0.045, 0.045, 0.07, mat.plain('#ff9d2e', true));
}
// zuil van een zuilengang: wit pleister, bij de Chinezen rood gelakt, bij de Vikingen een houten paal
function pillarMat(st, z0, z1) {
  if (st && st.civ === 'chinese') return mat.plain('#b02a1f');
  if (st && st.civ === 'vikings') return mat.wood(st.wood);
  return mat.plaster('#f1ebde', z0, z1);
}
function columnRow(s, x0, y0, x1, y1, n, h, st) {
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t; s.cyl(x, y, 0.03, 0, h, pillarMat(st, 0, h)); s.box(x - 0.04, y - 0.04, h, x + 0.04, y + 0.04, h + 0.03, mat.plaster('#efe7d6', 0, h)); }
  s.box(Math.min(x0, x1) - 0.04, Math.min(y0, y1) - 0.04, h + 0.03, Math.max(x0, x1) + 0.04, Math.max(y0, y1) + 0.04, h + 0.07, mat.plaster('#efe7d6', 0, h));
}
// lage omheining van het erf (de voorkant, met een opening): hout, palissade of steen volgens het niveau
function yardFence(s, st, L, x0, y0, x1, y1, gapA = -0.18, gapB = 0.18) {
  const kind = L >= 5 ? 'stone' : L >= 3 ? 'palisade' : 'fence';
  const seg = (ax, ay, bx, by) => {
    if (Math.hypot(bx - ax, by - ay) < 0.05) return;
    if (kind === 'fence') { fenceLine(s, ax, ay, bx, by, 0.16); return; }
    if (kind === 'stone') { s.box(Math.min(ax, bx) - 0.025, Math.min(ay, by) - 0.025, 0, Math.max(ax, bx) + 0.025, Math.max(ay, by) + 0.025, 0.16, mat.stone(st.base)); return; }
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 0.045));
    for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n; const y = ay + ((by - ay) * k) / n; s.cyl(x, y, 0.022, 0, 0.24 + (k % 2) * 0.02, mat.logs('#7a5129')); s.cone(x, y, 0.022, 0.24 + (k % 2) * 0.02, 0.29 + (k % 2) * 0.02, mat.wood('#5a3a1e')); }
  };
  // voorkant (y = y1) met een opening in het midden, en de rechterkant (x = x1)
  seg(x0, y1, gapA, y1); seg(gapB, y1, x1, y1); seg(x1, y0, x1, y1);
  if (kind !== 'fence') for (const gx of [gapA, gapB]) { s.cyl(gx, y1, 0.035, 0, 0.36, kind === 'stone' ? mat.stone(st.base) : mat.logs('#6b4826')); s.ell(gx, y1, 0.38, 0.03, 0.03, 0.03, L >= 4 ? mat.gold() : mat.wood('#5a3a1e')); }
}
function yardBanners(s, st, L, spots) {
  if (L < 4) return;
  const c = st.trim || '#7a2b2b';
  for (const [x, y, face] of spots) bannerCloth(s, x, y, 0.3, 0.26, c, face);
}

// Kazerne: oefenterrein met strooien poppen en soldaten die oefenen; meer soldaten, een wapenrek, een schijf en
// omheining (hek → palissade → stenen muur) met elk niveau.
function barracksYard(s, st, L) {
  ground(s, -0.98, 0.26, 0.98, 0.98); ground(s, 0.28, -0.96, 0.98, 0.3);
  yardFence(s, st, L, -0.95, -0.95, 0.95, 0.95);
  const drill = [[0.05, 0.6, 0.25, 0.6], [0.05, 0.4, 0.25, 0.4], [-0.55, 0.62, -0.35, 0.62], [-0.55, 0.42, -0.35, 0.42]].slice(0, L >= 4 ? 4 : L >= 2 ? 3 : 2);
  drill.forEach(([sx, sy, dx, dy], i) => {
    trainingDummy(s, dx, dy);
    const L2 = { body: ['#7b5a3a', '#5b6b85', '#7a2b2b', '#4f5a3a'][i % 4], helmet: '#8e959f', weapon: i % 2 ? 'spear' : 'sword', armor: L >= 3, plate: L >= 5, team: st.trim || '#7a2b2b' };
    fig(s, sx, sy, L2, 'atk', [1, 5, 2, 6][i % 4]);
  });
  weaponRack(s, 0.66, -0.55);
  if (L >= 2) weaponRack(s, 0.66, -0.2);
  if (L >= 3) { target(s, 0.82, 0.55); barrel(s, 0.6, 0.1); }
  if (L >= 4) { crate(s, 0.85, -0.8, 0.05); sacks(s, -0.85, 0.85); }
  yardBanners(s, st, L, [[0.92, -0.45, 'x'], [-0.65, 0.92, 'y']]);
  return {};
}

// Schietbaan: schietlanen met schijven en boogschutters die mikken; elk niveau een laan en een schutter meer.
function rangeYard(s, st, L) {
  ground(s, -0.98, 0.24, 0.98, 0.98, '#b9a06e'); ground(s, 0.3, -0.96, 0.98, 0.3, '#b9a06e');
  const lanes = [0.82, 0.58, 0.36].slice(0, L >= 3 ? 3 : L >= 2 ? 2 : 1);
  lanes.forEach((y, i) => {
    s.box(-0.75, y - 0.11, 0.01, 0.75, y - 0.1, 0.03, mat.plain('#d8c9a0')); // lijn op de grond
    target(s, 0.85, y, L >= 5 && i === 0);
    fig(s, -0.62, y, { body: ['#4f7a3a', '#3f5a2a', '#5a6e3a'][i], hat: '#3f5a2a', weapon: 'bow', kit: L >= 4 ? 'L' : '' }, 'atk', [6, 3, 7][i]);
  });
  if (L >= 2) { target(s, 0.82, -0.5); target(s, 0.82, -0.15); }
  if (L >= 3) { s.box(-0.95, 0.2, 0, -0.75, 0.32, 0.12, mat.hay()); barrel(s, -0.85, 0.95); }
  if (L >= 4) for (const x of [-0.4, 0.2]) s.box(x - 0.012, 0.95, 0, x + 0.012, 0.97, 0.3, mat.wood('#5a3a1e'));
  yardBanners(s, st, L, [[0.95, -0.85, 'x'], [-0.9, 0.95, 'y']]);
  return {};
}

// Stal: een wei met paarden, een drinkbak en hooi; elk niveau meer paarden, op niveau 5 een ruiter.
function stableYard(s, st, L) {
  ground(s, -0.98, 0.26, 0.98, 0.98, '#9c8a5a'); ground(s, 0.28, -0.96, 0.98, 0.3, '#9c8a5a');
  const fx0 = -0.9; const fx1 = 0.92; const fy0 = 0.3; const fy1 = 0.94;
  fenceLine(s, fx0, fy1, 0.92, fy1, 0.2); fenceLine(s, fx1, -0.9, fx1, fy1, 0.2); fenceLine(s, fx0, fy0, fx0, fy1, 0.2);
  const coats = ['#7b4f2c', '#3d3530', '#c9b48a', '#8a5a3a'];
  const horses = [[-0.35, 0.62, 'idle', 0], [0.35, 0.7, 'walk', 3], [0.55, -0.35, 'idle', 0], [-0.2, 0.42, 'walk', 6]].slice(0, Math.min(4, L));
  horses.forEach(([x, y, m, f], i) => liveHorse(figXf(s, x, y), { horse: coats[i % coats.length], noRider: true }, m, f));
  trough(s, 0.7, 0.85, 'x', L >= 3);
  s.box(-0.85, 0.82, 0, -0.65, 0.92, 0.1, mat.hay()); s.box(-0.84, 0.83, 0.1, -0.68, 0.91, 0.17, mat.hay());
  if (L >= 2) s.box(0.78, -0.85, 0, 0.92, -0.65, 0.12, mat.hay());
  if (L >= 3) fig(s, 0.1, 0.9, { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hoe' }, 'idle', 0);
  if (L >= 5) liveHorse(figXf(s, -0.05, 0.6), { horse: '#efe6d6', team: st.trim || '#7a2b2b', body: '#9aa1ab', helmet: '#c9ced6', armor: true, plate: true, weapon: 'lance', civ: curCiv || undefined }, 'idle', 0);
  yardBanners(s, st, L, [[0.95, -0.95, 'x'], [-0.95, 0.96, 'y']]);
  return {};
}

// Markt: een plein met kasseien, meer kraampjes, kopers, een put (2), een kar met waren (3) en een fontein (4-5).
function marketYard(s, st, L) {
  paving(s, -0.98, 0.22, 0.98, 0.98); paving(s, 0.22, -0.98, 0.98, 0.3);
  const stalls = [[0.55, 0.72], [0.62, -0.6], [-0.15, 0.72], [0.62, -0.05]].slice(0, Math.min(4, L + 1));
  stalls.forEach(([x, y], k) => stallAt(s, x, y, k + 1, 1));
  fig(s, 0.3, 0.45, { body: '#8a5a8a', hat: '#e8d9b0' });
  if (L >= 2) fig(s, -0.4, 0.5, { body: '#2e6a6a', skin: 2 });
  if (L >= 2) { const wx = -0.7; const wy = 0.75; s.cyl(wx, wy, 0.1, 0, 0.13, mat.stone('#a39b8c')); s.cyl(wx, wy, 0.08, 0.11, 0.13, mat.plain('#3d6f9a', true)); for (const x of [wx - 0.08, wx + 0.08]) s.box(x - 0.01, wy - 0.01, 0.13, x + 0.01, wy + 0.01, 0.36, mat.wood('#5a3a1e')); s.gable(wx - 0.12, wy - 0.1, wx + 0.12, wy + 0.1, 0.36, 0.08, 'x', mat.tiles('#9a4630'), 0.01); }
  if (L >= 3) cart(s, 0.3, 0.12, 'sacks');
  if (L >= 4) fountain(s, 0.15, 0.48, 0.14, L >= 5);
  for (const [x, y] of [[0.88, 0.3], [-0.9, 0.35]]) barrel(s, x, y);
  crate(s, 0.9, -0.9, 0.05);
  if (L >= 3) lampPost(s, 0.92, 0.92);
  return {};
}

// Belegwerkplaats: een bouwplaats met een ram, hout en steen, en een hijskraan (2); op 3 nog een werker.
function workshopYard(s, st, L) {
  ground(s, -0.98, 0.24, 0.98, 0.98, '#a88e62'); ground(s, 0.3, -0.96, 0.98, 0.3, '#a88e62');
  figRam(figXf(s, 0.25, 0.62, 1.05), { team: st.trim || '#7a2b2b' }, 'idle', 0);
  logPile(s, -0.55, 0.75, 3);
  planks(s, 0.7, -0.55, 4);
  if (L >= 2) { blocks(s, 0.62, -0.1, 5); hoist(s, 0.9, -0.82, 0.9, 'crate', -1); }
  if (L >= 3) { fig(s, -0.2, 0.45, { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hammer' }, 'work', 2); cart(s, -0.55, 0.42, 'stone'); }
  yardFence(s, st, Math.min(L, 2), -0.95, -0.95, 0.95, 0.95);
  return {};
}

// Academie: een binnenplein met tuinen, een fontein (2) en een beeld met zuilen (3); geleerden in gesprek.
function academyYard(s, st, L) {
  paving(s, -0.98, 0.24, 0.98, 0.98, '#cfc5b0'); paving(s, 0.24, -0.98, 0.98, 0.3, '#cfc5b0');
  for (const [x0, y0, x1, y1] of [[-0.9, 0.7, -0.45, 0.92], [0.45, 0.7, 0.92, 0.92], [0.7, -0.9, 0.92, -0.45]]) {
    s.box(x0, y0, 0, x1, y1, 0.05, mat.stone('#a39b8c'));
    s.box(x0 + 0.02, y0 + 0.02, 0.04, x1 - 0.02, y1 - 0.02, 0.055, groundM('#5a4630'));
    for (let x = x0 + 0.08; x < x1 - 0.04; x += 0.12) for (let y = y0 + 0.08; y < y1 - 0.04; y += 0.12) bush(s, x, y, 0.05);
  }
  fig(s, 0.0, 0.55, { body: '#5b2a7a', look: 'noble' });
  fig(s, 0.35, 0.45, { body: '#2c4f7a', hat: '#e8dcc0' });
  if (L >= 2) fountain(s, 0.55, 0.1, 0.15);
  if (L >= 3) { statue(s, -0.25, 0.85, false); columnRow(s, 0.9, -0.3, 0.9, 0.45, 4, 0.42, st); }
  return {};
}

// Gildehuis: een binnenplaats vol handelswaar (kisten, zakken, vaten), een kar en een pakhuis; meer met elk niveau.
function guildYard(s, st, L) {
  paving(s, -0.98, 0.24, 0.98, 0.98, '#b9ae99'); paving(s, 0.24, -0.98, 0.98, 0.3, '#b9ae99');
  hut(s, st, 0.5, -0.9, 0.92, -0.45, 0.32, Math.max(2, L), 'y');
  cart(s, 0.35, 0.55, 'crates');
  for (const [x, y] of [[-0.7, 0.8], [-0.55, 0.8], [0.8, 0.0]]) barrel(s, x, y);
  crate(s, -0.85, 0.55, 0.06); crate(s, -0.85, 0.55, 0.05, 0.1); sacks(s, 0.7, 0.3);
  fig(s, -0.2, 0.55, { body: '#7a5a2b', hat: '#3a2a1c' });
  if (L >= 2) { hoist(s, 0.55, -0.35, 0.6, 'sack', 1); blocks(s, 0.7, 0.75, 3, '#c9b48a'); }
  if (L >= 3) fig(s, 0.65, 0.65, { body: '#2c5fae', skin: 1, carry: 'gold' });
  if (L >= 4) { crate(s, 0.85, 0.85, 0.06); lampPost(s, -0.92, 0.25); }
  yardBanners(s, st, L, [[0.95, 0.1, 'x'], [-0.4, 0.96, 'y']]);
  return {};
}

// Bouwloods: steenblokken, gezaagd hout, een grote hijskraan en een stuk muur in de steigers.
function lodgeYard(s, st, L) {
  ground(s, -0.98, 0.24, 0.98, 0.98, '#b0976a'); ground(s, 0.3, -0.96, 0.98, 0.3, '#b0976a');
  blocks(s, -0.7, 0.55, 6); blocks(s, -0.45, 0.8, 4, '#e0d6c0');
  planks(s, 0.65, -0.7, 5); logPile(s, 0.7, -0.25, 3);
  // stuk muur in de steigers
  s.box(0.0, 0.62, 0, 0.55, 0.78, 0.22 + L * 0.06, mat.stone('#d3cbb8'));
  for (const x of [-0.02, 0.27, 0.57]) for (const y of [0.58, 0.82]) s.box(x - 0.01, y - 0.01, 0, x + 0.01, y + 0.01, 0.5 + L * 0.06, mat.wood('#6b4523'));
  s.box(-0.03, 0.56, 0.28 + L * 0.06, 0.58, 0.84, 0.3 + L * 0.06, mat.wood('#8a5f33'));
  hoist(s, 0.88, 0.2, 0.95 + L * 0.1, 'crate', -1);
  fig(s, 0.2, 0.42, { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'pick' }, 'work', 3);
  if (L >= 2) { fig(s, -0.3, 0.4, { body: '#6f7f4a', weapon: 'tool', tool: 'hammer' }, 'work', 6); cart(s, 0.5, 0.25, 'stone'); }
  if (L >= 3) for (const [x, y] of [[0.92, 0.92], [-0.92, 0.3]]) bannerCloth(s, x, y, 0.3, 0.26, st.trim || '#7a2b2b', 'y');
  return {};
}

// Adelshof (2x2): een erehof voor het paleis. 1 een grindplein met een gekasseid pad naar de trap, bloemperken met lage
// hagen, buxusbollen en twee wachters bij de ingang; 2 een fontein, een stenen omheining met hekpijlers en een edelman met
// zijn paard; 3 een koets, een smeedijzeren hek met gouden punten, gouden beelden en lantaarns langs het pad.
// Het paleis zelf staat achteraan (BIG: k 1.4), zijn trap komt uit rond x = -0.38.
function courtYard(s, st, L) {
  const gold = L >= 3;
  const trim2 = st.trim2 || '#8e1520';
  const gravel = '#d8c9a2';
  ground(s, -0.98, 0.38, 0.98, 0.98, gravel); ground(s, 0.38, -0.98, 0.98, 0.4, gravel);
  const px0 = -0.58; const px1 = -0.19; // het pad van de trap naar de ingang
  paving(s, px0, 0.34, px1, 0.97, tint(st.base, 0.25));
  s.box(px0 - 0.02, 0.34, 0, px0, 0.97, 0.025, mat.stone(tint(st.stone, -0.1)));
  s.box(px1, 0.34, 0, px1 + 0.02, 0.97, 0.025, mat.stone(tint(st.stone, -0.1)));
  // bloemperken met een lage haag (parterre)
  const flowers = ['#c8453c', '#e0b23a', '#b34a9a', '#f2efe6'];
  const bed = (x0, y0, x1, y1, k) => {
    s.box(x0, y0, 0, x1, y1, 0.02, groundM('#5a4630'));
    for (const [a0, b0, a1, b1] of [[x0, y0, x1, y0 + 0.04], [x0, y1 - 0.04, x1, y1], [x0, y0, x0 + 0.04, y1], [x1 - 0.04, y0, x1, y1]]) s.box(a0, b0, 0, a1, b1, 0.075, { k: 'leaf', c: rgb('#43602f') });
    let i = 0;
    for (let x = x0 + 0.085; x < x1 - 0.05; x += 0.075) for (let y = y0 + 0.085; y < y1 - 0.05; y += 0.075, i++) s.ell(x, y, 0.035, 0.028, 0.028, 0.022, { k: 'leaf', c: rgb(i % 3 ? flowers[(k + i) % flowers.length] : '#66803c') });
  };
  const topiary = (x, y, h = 0.2) => {
    s.box(x - 0.045, y - 0.045, 0, x + 0.045, y + 0.045, 0.05, mat.stone('#a39b8c'));
    plants.bush(s, x, y, 0.055, '#3a5a2b'); s.ell(x, y, 0.05 + h * 0.4, 0.046, 0.046, h * 0.45, { k: 'leaf', c: rgb('#3d5c2d'), cut: 34 });
  };
  bed(-0.94, 0.46, -0.66, 0.88, 0);
  bed(L >= 3 ? 0.58 : 0.5, 0.5, 0.9, 0.88, 1);
  bed(0.5, -0.92, 0.9, L >= 2 ? -0.56 : -0.36, 2);
  bed(0.5, L >= 2 ? -0.04 : -0.24, 0.9, 0.32, 3);
  for (const [x, y] of [[-0.66, 0.42], [px1 + 0.08, 0.42], [0.44, 0.44], [0.44, -0.96 + 0.06]]) topiary(x, y, 0.18);
  if (L >= 2) fountain(s, 0.7, -0.3, 0.15, gold);
  // omheining: 1 een lage haag, 2 een lage stenen muur, 3 met een smeedijzeren hek met gouden punten
  const fence = (ax, ay, bx, by) => {
    const x0 = Math.min(ax, bx) - 0.025; const y0 = Math.min(ay, by) - 0.025; const x1 = Math.max(ax, bx) + 0.025; const y1 = Math.max(ay, by) + 0.025;
    if (L === 1) { s.box(x0, y0, 0, x1, y1, 0.1, { k: 'leaf', c: rgb('#43602f') }); return; }
    s.box(x0, y0, 0, x1, y1, 0.09, mat.stone(st.base));
    s.box(x0 - 0.006, y0 - 0.006, 0.09, x1 + 0.006, y1 + 0.006, 0.105, mat.stone(tint(st.stone, 0.1)));
    if (L < 3) return;
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 0.05));
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n; const y = ay + ((by - ay) * k) / n;
      s.cyl(x, y, 0.005, 0.105, 0.24, mat.metal('#2f3136'));
      s.cone(x, y, 0.009, 0.24, 0.265, mat.gold());
    }
    s.box(x0 + 0.02, y0 + 0.02, 0.205, x1 - 0.02, y1 - 0.02, 0.215, mat.metal('#2f3136'));
  };
  fence(-0.96, 0.955, px0 - 0.06, 0.955); fence(px1 + 0.06, 0.955, 0.955, 0.955); fence(0.955, -0.96, 0.955, 0.955);
  // hekpijlers bij de ingang (2: steen met een bol, 3: met een gouden vaas)
  if (L >= 2) {
    for (const x of [px0 - 0.05, px1 + 0.05]) {
      s.box(x - 0.045, 0.91, 0, x + 0.045, 1.0, 0.32, mat.stone(st.stone));
      s.box(x - 0.055, 0.9, 0.32, x + 0.055, 1.01, 0.35, mat.stone(tint(st.stone, 0.12)));
      if (gold) { s.cyl(x, 0.955, 0.02, 0.35, 0.37, mat.gold()); s.ell(x, 0.955, 0.41, 0.035, 0.035, 0.045, mat.gold()); } else s.ell(x, 0.955, 0.385, 0.035, 0.035, 0.035, mat.stone('#efe7d6'));
    }
  }
  // wachters bij de ingang
  const guard = { body: trim2, weapon: 'spear', helmet: '#b8bec6', team: trim2 };
  fig(s, px0 + 0.06, 0.86, guard); fig(s, px1 - 0.06, 0.86, guard);
  if (L === 2) { // een edelman met zijn paard
    liveHorse(figXf(s, 0.15, 0.72), { horse: '#efe6d6', noRider: true }, 'idle', 0);
    fig(s, -0.04, 0.6, { body: '#5b2a7a', look: 'noble' });
  }
  if (L >= 3) { // de koets van de edelman, gouden beelden en lantaarns langs het pad
    coach(s, 0.03, 0.7, trim2);
    liveHorse(figXf(s, 0.36, 0.7), { horse: '#efe6d6', noRider: true }, 'idle', 0);
    fig(s, -0.39, 0.56, { body: '#5b2a7a', look: 'noble' }, 'walk', 2);
    for (const y of [0.52, 0.86]) { lampPost(s, px0 - 0.035, y, 0.3); lampPost(s, px1 + 0.035, y, 0.3); }
    statue(s, 0.7, 0.18, true, 0.3); statue(s, 0.7, -0.78, true, 0.3);
  }
  return {};
}
// koets langs x (de paarden aan de +x-kant)
function coach(s, x, y, c) {
  for (const [wx, r] of [[x - 0.085, 0.06], [x + 0.09, 0.045]]) {
    for (const wy of [y - 0.09, y + 0.09]) {
      s.hcyl('y', wx, r, r, wy - 0.012, wy + 0.012, mat.wood('#4a2e18'));
      s.hcyl('y', wx, r, 0.014, wy - 0.018, wy + 0.018, mat.gold());
    }
  }
  s.box(x - 0.14, y - 0.075, 0.065, x + 0.13, y + 0.075, 0.09, mat.wood('#3a2a1c')); // onderstel
  s.box(x - 0.11, y - 0.07, 0.09, x + 0.05, y + 0.07, 0.27, mat.plain(c)); // bak
  s.win('y', y + 0.07, x - 0.075, x + 0.015, 0.16, 0.24, mat.plain('#2b2a33')); // raampje
  s.box(x - 0.04, y + 0.07, 0.1, x - 0.035, y + 0.074, 0.25, mat.gold());
  s.box(x - 0.125, y - 0.08, 0.27, x + 0.065, y + 0.08, 0.3, mat.plain('#2a1d14')); // dak
  s.box(x - 0.115, y - 0.07, 0.3, x + 0.055, y + 0.07, 0.31, mat.gold());
  crown(s, x - 0.03, y, 0.31, 0.03);
  s.box(x + 0.05, y - 0.065, 0.09, x + 0.13, y + 0.065, 0.2, mat.wood('#4a2e18')); // bok
  s.box(x + 0.05, y - 0.065, 0.2, x + 0.09, y + 0.065, 0.22, mat.plain(c));
  s.cap([x + 0.13, y, 0.1], [x + 0.36, y, 0.14], 0.007, mat.wood('#4a2e18')); // disselboom
}

// Kathedraal (3x3), ontworpen op -1..1 (build schaalt ×1,5). Een kruiskerk met de voorgevel naar +x: een middenschip met
// achteraan een ronde apsis, een dwarsschip met een roosvenster naar de kijker, twee torens aan de voorgevel en een
// vieringstoren. Rondom een voorplein, aan de zijkant een kerkhof met grafstenen en cipressen.
// 1 de kerk met lage torens en een pannendak, een kerkhof met een paar graven; 2 zijbeuk met steunberen, leien, spitsen op de
// torens, een vieringstorentje, beelden op het plein en een kerkhofmuur; 3 luchtbogen met pinakels, gouden banden en
// kruisen, een hoge vieringsspits, beelden bij de poort, een kapel op het kerkhof en een processie van priesters.
function greatCathedral(s, st, L) {
  const stoneW = st.wall === 'timber';
  const wo = { wall: stoneW ? 'stone' : st.wall, c: stoneW ? '#d3cbb8' : null };
  const wo2 = { wall: stoneW ? 'stone' : st.wall, c: stoneW ? '#c9c0ac' : null };
  const spire = st.roof === 'gable' || st.roof === 'greek';
  const gold = L >= 3;
  const cm = L >= 2 ? mat.gold() : mat.metal('#4d4f54'); // kruisen
  const trimS = '#a39a89';
  const cross = (x, y, z, k = 1) => {
    s.cyl(x, y, 0.009 * k, z - 0.02, z + 0.16 * k, cm);
    s.box(x - 0.006 * k, y - 0.045 * k, z + 0.08 * k, x + 0.006 * k, y + 0.045 * k, z + 0.1 * k, cm);
  };
  // het plein
  paving(s, -0.99, -0.99, 0.99, 0.99, tint(st.base, 0.2), 0.012);
  // maten: middenschip X0..XF (XF = voorgevel), Y0..Y1; dwarsschip T0..T1 (x) tot TY (y, naar de kijker)
  const X0 = -0.6; const XF = 0.5; const Y0 = -0.74; const Y1 = -0.16; const yc = (Y0 + Y1) / 2;
  const T0 = -0.36; const T1 = -0.04; const TY = 0.18;
  const h = 0.62 + L * 0.05;
  const aw = 0.15; const ah = h * 0.56; // zijbeuk (vanaf niveau 2)
  // voet
  s.box(X0 - 0.3, Y0 - 0.12, 0, XF + 0.06, (L >= 2 ? Y1 + aw : Y1) + 0.06, 0.06, mat.stone(st.base));
  s.box(T0 - 0.05, Y1, 0, T1 + 0.05, TY + 0.05, 0.06, mat.stone(st.base));
  // middenschip
  walls(s, st, X0, Y0, XF, Y1, 0.06, h, wo);
  const lv = L >= 2 ? 3 : 2; // pannen, daarna leien (geen nokkam: die steekt aan de voorgevel uit)
  const top = roof(s, st, X0, Y0, XF, Y1, h, 0.42, 'x', { level: lv, roofC: L >= 2 ? '#4f5866' : undefined });
  // de voorgevel loopt in steen door tot in de top van het dak (tussen de torens)
  if (spire) s.gable(XF - 0.01, Y0 - 0.02, XF + 0.085, Y1 + 0.02, h, st.roof === 'greek' ? 0.23 : 0.45, 'x', mat.stone(stoneW ? '#d3cbb8' : st.stone), 0);
  // vensters in de bovenwand (boven de zijbeuk) of in de wand zelf
  for (let x = X0 + 0.07; x < XF - 0.1; x += 0.13) {
    if (x > T0 - 0.08 && x < T1 + 0.02) continue;
    if (L >= 2) window2(s, 'y', Y1, x, ah + 0.08, 0.05, Math.max(0.08, h - ah - 0.16));
    else window2(s, 'y', Y1, x, 0.2, 0.055, 0.26);
  }
  // zijbeuk met steunberen (2), luchtbogen en pinakels (3)
  if (L >= 2) {
    walls(s, st, X0 + 0.02, Y1, XF - 0.04, Y1 + aw, 0.06, ah, wo2);
    s.gable(X0 + 0.01, Y1 - 0.02, XF - 0.03, Y1 + aw + 0.02, ah, 0.06, 'x', mat.slate('#4f5866'), 0.02);
    for (let x = X0 + 0.07; x < XF - 0.1; x += 0.13) {
      if (x > T0 - 0.08 && x < T1 + 0.02) continue;
      window2(s, 'y', Y1 + aw, x, 0.14, 0.05, ah - 0.24);
      const bx = x - 0.035; const by = Y1 + aw;
      s.box(bx - 0.022, by, 0.06, bx + 0.022, by + 0.07, ah + (L >= 3 ? 0.12 : 0.02), mat.stone(trimS));
      if (L >= 3) {
        s.cone(bx, by + 0.035, 0.03, ah + 0.12, ah + 0.3, mat.stone(trimS)); // pinakel
        s.cap([bx, by + 0.03, ah + 0.08], [bx, Y1 + 0.01, h - 0.1], 0.016, mat.stone('#b9b1a1')); // luchtboog
      }
    }
  }
  // apsis (koor) achteraan
  const ar = (Y1 - Y0) / 2 - 0.02; const az = h * 0.9;
  s.cyl(X0, yc, ar, 0.06, az, roundM(stoneW ? { ...st, wall: 'stone' } : st, 0.06, az));
  if (spire) s.cone(X0, yc, ar + 0.05, az, az + 0.28, L >= 2 ? mat.slate('#4f5866') : mat.tiles(st.roofC || '#9a4630'));
  else turretTop(s, st, X0, yc, ar, az, 0.3);
  // dwarsschip met een roosvenster en een poort naar de kijker
  walls(s, st, T0, Y0 - 0.12, T1, TY, 0.06, h, wo);
  const tcx = (T0 + T1) / 2;
  if (spire) {
    s.gable(T0 - 0.03, Y0 - 0.14, T1 + 0.03, TY + 0.05, h, 0.42, 'y', st.roof === 'greek' ? mat.tiles(st.roofC) : L >= 2 ? mat.slate('#4f5866') : mat.tiles(st.roofC || '#9a4630'), 0.04);
  } else roof(s, st, T0, Y0 - 0.12, T1, TY, h, 0.42, 'y', { level: lv });
  s.hcyl('y', tcx, h - 0.1, 0.085, TY - 0.005, TY + 0.012, mat.glaze('#3d6fb5', tcx, TY));
  s.hcyl('y', tcx, h - 0.1, 0.026, TY + 0.01, TY + 0.016, mat.gold());
  s.win('y', TY, tcx - 0.055, tcx + 0.055, 0.06, 0.3, mat.door('#4a2e18'));
  s.box(tcx - 0.075, TY, 0.3, tcx + 0.075, TY + 0.02, 0.33, mat.stone(trimS));
  for (const x of [T0 + 0.035, T1 - 0.045]) window2(s, 'y', TY, x, 0.22, 0.03, 0.24);
  // viering: 2 een torentje op de nok, 3 een hoge spits met goud
  if (L >= 2) {
    const fz = top - 0.06; const fr = L >= 3 ? 0.075 : 0.06; const fh = L >= 3 ? 0.22 : 0.14;
    s.box(tcx - fr, yc - fr, fz - 0.1, tcx + fr, yc + fr, fz + fh, mat.stone('#d3cbb8'));
    window2(s, 'y', yc + fr, tcx - 0.015, fz + 0.02, 0.03, fh - 0.06);
    window2(s, 'x', tcx + fr, yc - 0.015, fz + 0.02, 0.03, fh - 0.06);
    const sh = L >= 3 ? 0.62 : 0.32;
    if (spire) s.hip(tcx - fr - 0.01, yc - fr - 0.01, tcx + fr + 0.01, yc + fr + 0.01, fz + fh, sh, mat.slate('#4f5866'), 0.01);
    else turretTop(s, st, tcx, yc, fr, fz + fh, sh);
    cross(tcx, yc, fz + fh + (spire ? sh : 0.15), L >= 3 ? 1.2 : 1);
  }
  if (gold) for (const [a0, b0, a1, b1] of [[X0, Y0, XF, Y1], [T0, Y0 - 0.12, T1, TY]]) s.box(a0 - 0.012, b0 - 0.012, h - 0.04, a1 + 0.012, b1 + 0.012, h - 0.018, mat.gold());
  // voorgevel: poort, roosvenster en twee torens
  s.win('x', XF, yc - 0.085, yc + 0.085, 0.06, 0.42, mat.door('#4a2e18'));
  s.box(XF, yc - 0.11, 0.42, XF + 0.025, yc + 0.11, 0.46, mat.stone(trimS));
  s.gable(XF, yc - 0.12, XF + 0.04, yc + 0.12, 0.46, 0.1, 'x', mat.stone(trimS), 0);
  const rx = spire ? XF + 0.085 : XF; const rz = spire ? h + 0.13 : h - 0.06; // roosvenster (in de stenen top van de gevel)
  s.hcyl('x', yc, rz, 0.095, rx - 0.005, rx + 0.012, mat.glaze('#3d6fb5', rx, yc));
  s.hcyl('x', yc, rz, 0.028, rx + 0.01, rx + 0.016, mat.gold());
  const tw = 0.24; const th = h + 0.36 + L * 0.11;
  const towers = [[Y0 - 0.06, Y0 - 0.06 + tw], [Y1 + 0.06 - tw, Y1 + 0.06]];
  const tx0 = XF - 0.2; const tx1 = XF + 0.06;
  towers.forEach(([ty0, ty1], i) => {
    walls(s, st, tx0, ty0, tx1, ty1, 0.06, th, wo);
    const cy = (ty0 + ty1) / 2;
    for (let z = 0.16; z + 0.22 < th; z += 0.3) {
      window2(s, 'x', tx1, cy - 0.025, z, 0.05, z + 0.3 > th - 0.25 ? 0.2 : 0.16);
      if (i === 1) window2(s, 'y', ty1, (tx0 + tx1) / 2 - 0.025, z, 0.05, 0.16);
    }
    if (L >= 2) s.box(tx0 - 0.012, ty0 - 0.012, th - 0.05, tx1 + 0.012, ty1 + 0.012, th - 0.02, gold ? mat.gold() : mat.stone(trimS));
    let peak;
    if (spire) {
      s.box(tx0 - 0.015, ty0 - 0.015, th, tx1 + 0.015, ty1 + 0.015, th + 0.04, mat.stone(trimS));
      const sh = L <= 1 ? 0.22 : 0.42 + L * 0.12;
      s.hip(tx0 + 0.01, ty0 + 0.01, tx1 - 0.01, ty1 - 0.01, th + 0.04, sh, L <= 1 ? mat.tiles(st.roofC || '#9a4630') : mat.slate('#4f5866'), 0.01);
      if (L >= 2) for (const [x, y] of [[tx0, ty0], [tx1, ty0], [tx0, ty1], [tx1, ty1]]) s.cone(x, y, 0.028, th + 0.04, th + 0.22, mat.stone(trimS));
      peak = th + 0.04 + sh;
    } else peak = turretTop(s, st, (tx0 + tx1) / 2, cy, 0.13, th, 0.42 + L * 0.1);
    cross((tx0 + tx1) / 2, cy, peak - 0.01);
  });
  // trap voor de poort
  for (let k = 0; k < 3; k++) s.box(XF + 0.06 + k * 0.05, yc - 0.2 + k * 0.02, 0, XF + 0.11 + k * 0.05, yc + 0.2 - k * 0.02, 0.06 - k * 0.02, mat.stone(k % 2 ? tint(st.stone, 0.1) : st.stone));
  if (gold) for (const y of [yc - 0.13, yc + 0.13]) { // beelden naast de poort
    s.box(XF + 0.01, y - 0.03, 0.06, XF + 0.06, y + 0.03, 0.13, mat.stone(trimS));
    s.cap([XF + 0.035, y, 0.13], [XF + 0.035, y, 0.29], 0.02, mat.stone('#e8e2d2'));
    s.ell(XF + 0.035, y, 0.32, 0.02, 0.02, 0.024, mat.stone('#e8e2d2'));
    s.ell(XF + 0.035, y, 0.35, 0.022, 0.022, 0.006, mat.gold());
  }
  // voorplein (+x): lantaarns, beelden (2), vuurschalen en een processie van priesters (3)
  lampPost(s, 0.78, yc - 0.3, 0.3); lampPost(s, 0.78, yc + 0.3, 0.3);
  if (L >= 2) { statue(s, 0.9, -0.92, gold, 0.34); statue(s, 0.9, 0.12, gold, 0.34); }
  fig(s, 0.72, 0.0, { body: '#ece4d0', look: 'priest', weapon: 'staff' });
  if (L >= 3) {
    fig(s, 0.62, -0.18, { body: '#ece4d0', look: 'priest', weapon: 'staff' }, 'walk', 1);
    fig(s, 0.84, -0.12, { body: '#7a2b2b', look: 'priest', weapon: 'staff' }, 'walk', 5);
    for (const y of [-0.9, 0.06]) brazier(s, 0.72, y);
  }
  // kerkhof (+y, links van het dwarsschip): gras, grafstenen, cipressen; 2 een muurtje; 3 een kapel
  const gx0 = -0.96; const gx1 = T0 - 0.08; const gy0 = Y1 + (L >= 2 ? aw + 0.1 : 0.1); const gy1 = 0.96;
  s.box(gx0, gy0, 0, gx1, gy1, 0.018, { k: 'leaf', c: rgb('#667a42') });
  const graves = [];
  for (let x = gx0 + 0.1; x < gx1 - 0.06; x += 0.15) for (let y = gy0 + 0.1; y < gy1 - 0.06; y += 0.16) graves.push([x, y]);
  graves.forEach(([x, y], i) => {
    if (L >= 3 && x < -0.65 && y > 0.5) return; // daar staat de kapel
    if (i % (L >= 2 ? 1 : 2)) return;
    if (i % 4 === 3) { s.box(x - 0.008, y - 0.008, 0, x + 0.008, y + 0.008, 0.12, mat.stone('#b9b1a1')); s.box(x - 0.035, y - 0.008, 0.07, x + 0.035, y + 0.008, 0.088, mat.stone('#b9b1a1')); } else {
      s.box(x - 0.03, y - 0.012, 0, x + 0.03, y + 0.012, 0.075, mat.stone(i % 3 ? '#c9c2b2' : '#a8a092'));
      s.box(x - 0.03, y + 0.012, 0, x + 0.03, y + 0.1, 0.022, groundM('#6a5238'));
    }
  });
  for (const [x, y] of [[gx1 - 0.05, gy0 + 0.05], [gx0 + 0.05, gy1 - 0.08], [gx1 - 0.05, gy1 - 0.08]]) cypress(s, x, y, 0.5);
  if (L >= 2) {
    const wall = (ax, ay, bx, by) => s.box(Math.min(ax, bx) - 0.02, Math.min(ay, by) - 0.02, 0, Math.max(ax, bx) + 0.02, Math.max(ay, by) + 0.02, 0.1, mat.stone(st.base));
    wall(gx0, gy1, gx1 - 0.2, gy1); wall(gx1, gy0, gx1, gy1 - 0.25); wall(gx0, gy0, gx0, gy1);
    for (const y of [gy1 - 0.22, gy1 + 0.0]) s.box(gx1 - 0.025, y - 0.025, 0, gx1 + 0.025, y + 0.025, 0.16, mat.stone(st.stone));
  }
  if (L >= 3) { // kapelletje
    const c0 = gx0 + 0.04; const c1 = c0 + 0.24; const d0 = gy1 - 0.34; const d1 = gy1 - 0.06;
    walls(s, st, c0, d0, c1, d1, 0, 0.28, wo2);
    if (spire) s.gable(c0 - 0.02, d0 - 0.02, c1 + 0.02, d1 + 0.02, 0.28, 0.16, 'y', mat.slate('#4f5866'), 0.02);
    else roof(s, st, c0, d0, c1, d1, 0.28, 0.16, 'y', { level: 3 });
    s.win('y', d1, (c0 + c1) / 2 - 0.035, (c0 + c1) / 2 + 0.035, 0, 0.16, mat.door('#4a2e18'));
    cross((c0 + c1) / 2, d1 + 0.01, spire ? 0.44 : 0.36, 0.7);
  }
  // rechts van het dwarsschip, naar de kijker: een bank en een put onder een boom
  if (L >= 2) { fountain(s, 0.3, 0.55, 0.13, gold); }
  bush(s, 0.08, 0.86, 0.08); bush(s, 0.55, 0.86, 0.07);
  fig(s, 0.42, 0.34, { body: '#4a5a7a', hat: '#e8dcc0' }, 'walk', 3);
  return { glow: [rx + 0.02, yc, rz] };
}

// Monument (ontworpen op 4x4, getekend op 3x3): een groot plein met het monument in het midden; beelden en bloembakken (2), vijvers en een balustrade (3),
// een zuilengang en obelisken (4), vuurschalen en gouden beelden (5).
function monumentYard(s, st, L) {
  paving(s, -1.98, -1.98, 1.98, 1.98, '#d6cdb9', 0.02);
  // brede trap naar het plein aan de voorkant
  for (let k = 0; k < 3; k++) s.box(-0.5 - k * 0.04, 1.6 + k * 0.12, 0, 0.5 + k * 0.04, 1.98, 0.08 - k * 0.025, mat.stone(k % 2 ? '#e6dfcf' : '#d3cbb8'));
  const corners = [[-1.65, 1.65], [1.65, 1.65], [1.65, -1.65], [-1.65, -1.65]];
  if (L >= 2) for (const [x, y] of corners) statue(s, x, y, L >= 5, 0.42);
  if (L >= 2) for (const [x, y] of [[-1.2, 1.75], [1.2, 1.75], [1.75, 1.2], [1.75, -1.2]]) { s.box(x - 0.12, y - 0.12, 0, x + 0.12, y + 0.12, 0.1, mat.stone('#a39b8c')); bush(s, x, y, 0.1); }
  if (L >= 3) {
    for (const [x0, y0, x1, y1] of [[0.7, 1.45, 1.4, 1.85], [1.45, 0.7, 1.85, 1.4], [-1.4, 1.45, -0.7, 1.85]]) {
      s.box(x0, y0, 0, x1, y1, 0.08, mat.stone('#bdb5a6'));
      s.box(x0 + 0.03, y0 + 0.03, 0.06, x1 - 0.03, y1 - 0.03, 0.07, { k: 'water' });
    }
    for (const [ax, ay, bx, by] of [[-1.95, 1.95, -0.55, 1.95], [0.55, 1.95, 1.95, 1.95], [1.95, -1.95, 1.95, 1.95]]) {
      s.box(Math.min(ax, bx) - 0.03, Math.min(ay, by) - 0.03, 0, Math.max(ax, bx) + 0.03, Math.max(ay, by) + 0.03, 0.18, mat.plaster('#efe7d6', 0, 0.2));
    }
  }
  if (L >= 4) {
    columnRow(s, -1.55, 1.3, -1.55, -1.3, 6, 0.6, st); columnRow(s, 1.3, -1.55, -1.3, -1.55, 6, 0.6, st);
    for (const [x, y] of [[1.55, 0.0], [0.0, 1.55]]) { s.box(x - 0.07, y - 0.07, 0, x + 0.07, y + 0.07, 0.95, mat.stone('#e2cc96')); s.hip(x - 0.07, y - 0.07, x + 0.07, y + 0.07, 0.95, 0.14, mat.gold(), 0); }
  }
  if (L >= 5) for (const [x, y] of [[-0.75, 1.75], [0.75, 1.75], [1.75, 0.75], [1.75, -0.75]]) brazier(s, x, y);
  return {};
}

// ---------- Monument: per volk een eigen wereldwonder (ontworpen op 4x4, getekend op 3x3: FIT) ----------
// Elk wonder groeit per niveau: 1 het begin (voet, eerste deel), 2 groter, 3 af, 4 bijgebouwen, beelden, water en groen,
// 5 goud, vuurschalen en vaandels. Zonder volk: het oude plein met de obelisk (monument + monumentYard).
function wonderPlaza(s, st, L, c, o = {}) {
  paving(s, -1.98, -1.98, 1.98, 1.98, c, 0.02);
  const rim = mat.stone(tint(c, -0.12)); // rand rondom (gebouwen draaien: ook achteraan)
  s.box(-1.99, 1.9, 0, 1.99, 1.99, 0.05, rim); s.box(-1.99, -1.99, 0, 1.99, -1.9, 0.05, rim);
  s.box(1.9, -1.99, 0, 1.99, 1.99, 0.05, rim); s.box(-1.99, -1.99, 0, -1.9, 1.99, 0.05, rim);
  if (L >= 2 && !o.noStatues) for (const [x, y] of [[-1.72, 1.72], [1.72, 1.72], [1.72, -1.72], [-1.72, -1.72]]) statue(s, x, y, L >= 5, 0.42);
  if (L >= 5 && !o.noBraziers) for (const [x, y] of o.braziers || [[-0.9, 1.78], [0.6, 1.78], [1.78, 0.6], [1.78, -0.9]]) brazier(s, x, y);
}
const water = (s, x0, y0, x1, y1, z = 0.05, rim = '#cfc6b4') => { s.box(x0, y0, 0, x1, y1, z, mat.stone(rim)); s.box(x0 + 0.04, y0 + 0.04, z - 0.012, x1 - 0.04, y1 - 0.04, z + 0.003, { k: 'water' }); }; // water net boven de rand, anders verdwijnt het in de stenen bak

// Grieken: een tempel met een zuilengang. 1 de cella met een dak en aan beide uiteinden twee zuilen; 2 de zuilengang
// helemaal rond; 3 een beschilderde fries en een blauw fronton; 4 beelden in beide frontons, acroteria, drievoeten en
// vijvers; 5 goud. Gebouwen draaien: elke kant moet af zijn (niet enkel de twee voorkanten).
function greekWonder(s, st, L) {
  wonderPlaza(s, st, L, '#d9d2c2');
  const X0 = -1.25; const X1 = 1.0; const Y0 = -1.0; const Y1 = 0.6; const H = 0.9; const zs = 0.24;
  for (let k = 0; k < 3; k++) s.box(X0 - 0.24 + k * 0.08, Y0 - 0.24 + k * 0.08, k * 0.08, X1 + 0.24 - k * 0.08, Y1 + 0.24 - k * 0.08, (k + 1) * 0.08, mat.stone(k % 2 ? '#ece6d8' : '#dcd4c2'));
  const marble = mat.plaster('#f4f0e6', zs, zs + H);
  // cella, met een deur aan beide uiteinden
  const cx0 = X0 + 0.32; const cx1 = X1 - 0.3; const cy0 = Y0 + 0.3; const cy1 = Y1 - 0.3;
  const wallC = L >= 4 ? '#f2ede2' : '#e9e2d2';
  s.box(cx0, cy0, zs, cx1, cy1, zs + H, mat.plaster(wallC, zs, zs + H));
  const dm = mat.door(L >= 5 ? '#8a6a20' : '#5a3a1e');
  s.win('x', cx1, -0.42, -0.0, zs, zs + 0.62, dm);
  s.box(cx0 - 0.012, -0.42, zs, cx0 + 0.004, 0, zs + 0.62, dm);
  // antae: de muren steken als pilasters uit op de hoeken; langs de lange kanten wandpilasters
  const pil = mat.plaster('#f1ebde', zs, zs + H);
  for (const x of [cx0, cx1]) for (const y of [cy0, cy1]) s.box(x - 0.05, y - 0.05, zs, x + 0.05, y + 0.05, zs + H, pil);
  for (let i = 1; i < 5; i++) { const x = cx0 + ((cx1 - cx0) * i) / 5; s.box(x - 0.03, cy1, zs, x + 0.03, cy1 + 0.02, zs + H, pil); s.box(x - 0.03, cy0 - 0.02, zs, x + 0.03, cy0, zs + H, pil); }
  const col = (x, y) => {
    s.box(x - 0.075, y - 0.075, zs, x + 0.075, y + 0.075, zs + 0.04, mat.stone('#efe9dc'));
    s.cyl(x, y, 0.055, zs + 0.04, zs + H - 0.05, marble);
    s.box(x - 0.08, y - 0.08, zs + H - 0.05, x + 0.08, y + 0.08, zs + H, L >= 5 ? mat.gold() : mat.stone('#efe9dc'));
  };
  const xs = []; for (let i = 0; i < 8; i++) xs.push(X0 + 0.1 + ((X1 - X0 - 0.2) * i) / 7);
  const ys = []; for (let i = 0; i < 5; i++) ys.push(Y0 + 0.1 + ((Y1 - Y0 - 0.2) * i) / 4);
  if (L === 1) for (const x of [X1 - 0.1, X0 + 0.1]) { col(x, -0.5); col(x, 0.1); }
  if (L >= 2) { // zuilengang rondom
    for (const y of ys) { col(X1 - 0.1, y); col(X0 + 0.1, y); }
    for (const x of xs.slice(1, -1)) { col(x, Y1 - 0.1); col(x, Y0 + 0.1); }
  }
  // hoofdgestel: architraaf en fries (niveau 1: enkel over de cella en de twee portieken)
  const ey0 = L >= 2 ? Y0 : cy0 - 0.06; const ey1 = L >= 2 ? Y1 : cy1 + 0.06;
  s.box(X0, ey0, zs + H, X1, ey1, zs + H + 0.07, mat.plaster('#f1ebde', zs, zs + H + 0.3));
  s.box(X0 - 0.01, ey0 - 0.01, zs + H + 0.07, X1 + 0.01, ey1 + 0.01, zs + H + 0.15, mat.plain(L >= 3 ? st.trim || '#2e5fa8' : '#e8e1d0'));
  if (L >= 3) { // metopen: rode (op 5 gouden) vakjes in de fries, rondom
    const mm = mat.plain(L >= 5 ? '#d4a017' : '#b8402c'); const z0 = zs + H + 0.085; const z1 = zs + H + 0.135;
    for (const x of xs) { s.box(x - 0.05, ey1 + 0.005, z0, x + 0.05, ey1 + 0.015, z1, mm); s.box(x - 0.05, ey0 - 0.015, z0, x + 0.05, ey0 - 0.005, z1, mm); }
    for (const y of ys) { s.box(X1 + 0.005, y - 0.05, z0, X1 + 0.015, y + 0.05, z1, mm); s.box(X0 - 0.015, y - 0.05, z0, X0 - 0.005, y + 0.05, z1, mm); }
  }
  s.box(X0 - 0.03, ey0 - 0.03, zs + H + 0.15, X1 + 0.03, ey1 + 0.03, zs + H + 0.19, mat.plain('#f6f2e8'));
  const rz = zs + H + 0.19; const rh = L >= 2 ? 0.36 : 0.26;
  s.gable(X0, ey0, X1, ey1, rz, rh, 'x', mat.tiles(st.roofC || '#a9502f', mat.plaster('#f4f0e6', rz, rz + rh)), 0.06);
  const cy = (ey0 + ey1) / 2; const hw = (ey1 - ey0) / 2;
  if (L >= 3) { // blauw fronton (tympanon) aan beide uiteinden, net voor de gevel van het dak (die steekt 0,036 uit)
    const a = ey0 + 0.04; const b = ey1 - 0.04; const z0 = rz + 0.025; const k = rh / (hw + 0.06);
    for (const [xa, xb] of [[X1 + 0.03, X1 + 0.042], [X0 - 0.042, X0 - 0.03]]) {
      s.poly([[-1, 0, 0, -xa], [1, 0, 0, xb], [0, 0, -1, -z0], [0, k, 1, z0 + k * b], [0, -k, 1, z0 - k * a]], [xa, a, z0, xb, b, z0 + (k * (b - a)) / 2], mat.plain(st.trim || '#2e5fa8'));
    }
  }
  if (L >= 4) { // beelden in beide frontons en acroteria op de nok en de vier hoeken
    const fm = L >= 5 ? mat.gold() : mat.stone('#fbf8f0');
    for (const [x, sg] of [[X1, 1], [X0, -1]]) for (const [dy, hh] of [[-0.3, 0.1], [-0.15, 0.17], [0, 0.24], [0.15, 0.17], [0.3, 0.1]]) s.ell(x + sg * 0.06, cy + dy, rz + 0.03 + hh * 0.5, 0.025, 0.035, hh * 0.45, fm);
    for (const [ax, ay] of [[X1 + 0.05, cy], [X0 - 0.05, cy]]) s.ell(ax, ay, rz + rh + 0.08, 0.05, 0.05, 0.1, fm);
    for (const ax of [X1 + 0.04, X0 - 0.04]) for (const ay of [ey1 + 0.04, ey0 - 0.04]) s.ell(ax, ay, rz + 0.06, 0.035, 0.035, 0.07, fm);
    water(s, 1.35, -1.6, 1.85, -0.3); water(s, -1.6, 1.35, -0.3, 1.85);
    const tripod = (x, y) => { s.cyl(x, y, 0.07, 0, 0.3, mat.stone('#cfc6b4')); s.cyl(x, y, 0.1, 0.3, 0.36, L >= 5 ? mat.gold() : mat.metal('#8a7a5a')); s.ell(x, y, 0.4, 0.06, 0.06, 0.06, mat.plain('#ff9d2e', true)); };
    for (const [x, y] of [[1.4, 1.0], [1.0, 1.4], [-1.75, 0.95], [1.45, -1.75]]) tripod(x, y);
  }
  if (L >= 5) { // gouden beeld met speer en schild voor de tempel
    const gx = 1.45; const gy = 0.25;
    s.box(gx - 0.14, gy - 0.14, 0, gx + 0.14, gy + 0.14, 0.24, mat.stone('#efe9dc'));
    s.box(gx - 0.16, gy - 0.16, 0.24, gx + 0.16, gy + 0.16, 0.27, mat.gold());
    s.cap([gx, gy, 0.3], [gx, gy, 0.85], 0.07, mat.gold());
    s.ell(gx, gy, 0.95, 0.06, 0.06, 0.075, mat.gold());
    s.cone(gx, gy, 0.065, 0.98, 1.1, mat.gold());
    s.cap([gx + 0.1, gy + 0.05, 0.3], [gx + 0.1, gy + 0.05, 1.25], 0.012, mat.gold());
    s.ell(gx - 0.08, gy + 0.08, 0.6, 0.02, 0.1, 0.12, mat.gold());
  }
  return { glow: [X1 + 0.05, cy, rz + rh + 0.12] };
}

// Egyptenaren: een piramide. 1 een lage mastaba; 2 een trappenpiramide; 3 de gladde piramide met een ingang; 4 twee
// obelisken en twee sfinxen langs de toegang; 5 een gouden top, palmen, vijvers en vuurschalen.
// piramide met een vierkante voet (halve breedte B) op hoogte zb, top op zb + Hp; zc = afgeknot op die hoogte
function pyramid(s, cx, cy, B, Hp, zc, m, zb = 0) {
  const k = 1 + zb / Hp;
  const P = [[0, 0, -1, -zb], [1 / B, 0, 1 / Hp, cx / B + k], [-1 / B, 0, 1 / Hp, -cx / B + k], [0, 1 / B, 1 / Hp, cy / B + k], [0, -1 / B, 1 / Hp, -cy / B + k]];
  if (zc) P.push([0, 0, 1, zc]);
  return s.poly(P, [cx - B, cy - B, zb, cx + B, cy + B, zc || zb + Hp], m);
}
function egyptWonder(s, st, L) {
  wonderPlaza(s, st, L, '#dcc79a', { braziers: [[-0.6, 1.78], [1.78, -0.6]] });
  const cx = -0.25; const cy = -0.25; const B = 1.45;
  const lime = mat.stone('#ead9ae'); const sand = mat.stone('#d8bf8a');
  let top = 0;
  if (L === 1) { s.box(cx - B, cy - B, 0, cx + B, cy + B, 0.22, sand); s.box(cx - B + 0.3, cy - B + 0.3, 0.22, cx + B - 0.3, cy + B - 0.3, 0.42, lime); top = 0.42; }
  else if (L === 2) {
    for (let k = 0; k < 5; k++) { const b = B - k * 0.27; s.box(cx - b, cy - b, k * 0.3, cx + b, cy + b, (k + 1) * 0.3, k % 2 ? lime : sand); }
    top = 1.5;
  } else {
    const Hp = 2.1;
    pyramid(s, cx, cy, B, Hp, L >= 5 ? Hp - 0.32 : 0, mat.stone('#ecdcb2'));
    s.box(cx - B - 0.04, cy - B - 0.04, 0, cx + B + 0.04, cy + B + 0.04, 0.06, sand);
    if (L >= 5) pyramid(s, cx, cy, (B * 0.32) / Hp, 0.32, 0, mat.gold(), Hp - 0.32); // gouden top
    top = Hp;
    // ingang met een donkere deur aan de linkervoorkant
    s.win('y', cy + B * 0.55, cx - 0.1, cx + 0.1, 0.9, 1.12, mat.door('#2a2018'));
  }
  if (L >= 4) {
    for (const [x, y] of [[1.55, 0.35], [0.35, 1.55]]) {
      s.box(x - 0.11, y - 0.11, 0, x + 0.11, y + 0.11, 0.1, sand);
      s.box(x - 0.07, y - 0.07, 0.1, x + 0.07, y + 0.07, 1.3, mat.stone('#e6cf96'));
      s.hip(x - 0.07, y - 0.07, x + 0.07, y + 0.07, 1.3, 0.16, L >= 5 ? mat.gold() : mat.stone('#d8bf8a'), 0);
    }
    // twee sfinxen langs de toegang (linkervoorkant), het hoofd naar voren
    const sphinx = (x, y) => {
      const sm = mat.stone('#d9bd85');
      s.box(x - 0.2, y - 0.42, 0, x + 0.2, y + 0.38, 0.1, sand);
      s.ell(x, y - 0.12, 0.27, 0.15, 0.32, 0.15, sm); // lijf
      s.ell(x - 0.09, y + 0.24, 0.16, 0.05, 0.15, 0.06, sm); s.ell(x + 0.09, y + 0.24, 0.16, 0.05, 0.15, 0.06, sm); // voorpoten
      s.box(x - 0.11, y + 0.06, 0.3, x + 0.11, y + 0.24, 0.5, sm); // borst
      s.ell(x, y + 0.17, 0.55, 0.15, 0.11, 0.13, mat.plain(L >= 5 ? '#d4a017' : '#2f6fb5')); // hoofddoek
      for (let k = -2; k <= 2; k++) s.box(x + k * 0.05 - 0.012, y + 0.08, 0.42, x + k * 0.05 + 0.012, y + 0.27, 0.66, L >= 5 ? mat.plain('#2f6fb5') : mat.gold());
      s.ell(x, y + 0.26, 0.53, 0.07, 0.05, 0.09, sm); // gezicht
      s.box(x - 0.018, y + 0.3, 0.38, x + 0.018, y + 0.33, 0.46, sm); // baardje
    };
    sphinx(cx - 0.5, 1.45); sphinx(cx + 0.5, 1.45);
  }
  if (L >= 5) {
    palm(s, -1.75, 1.2, 0.75); palm(s, 1.2, -1.75, 0.7); palm(s, -1.2, 1.75, 0.65); palm(s, 1.75, -1.2, 0.72);
    water(s, 0.7, 1.45, 1.05, 1.9, 0.05); water(s, 1.45, 0.7, 1.9, 1.05, 0.05);
  }
  return { glow: [cx, cy, top + 0.05] };
}

// Babyloniërs: een ziggurat. 1 het eerste terras met een trap; 2 het tweede; 3 het derde en een blauw heiligdom;
// 4 hangende tuinen (groen op de terrassen, palmen) en blauwe tegelbanden met rozetten; 5 goud en een blauwe poort.
function babylonWonder(s, st, L) {
  wonderPlaza(s, st, L, '#d1b583', { noStatues: true });
  const cx = -0.25; const cy = -0.25;
  const T = [[1.45, 0.42], [1.08, 0.38], [0.74, 0.34]];
  const n = Math.min(3, L);
  let z = 0;
  for (let k = 0; k < n; k++) {
    const [b, h] = T[k];
    s.box(cx - b, cy - b, z, cx + b, cy + b, z + h, mat.brick(k % 2 ? '#c49a62' : '#b98e57'));
    // steunberen (lisenen) op elke kant
    const lis = mat.brick('#a87d48');
    for (let a = -b + 0.12; a < b - 0.05; a += 0.24) {
      s.box(cx + a - 0.035, cy + b, z, cx + a + 0.035, cy + b + 0.03, z + h, lis);
      s.box(cx + a - 0.035, cy - b - 0.03, z, cx + a + 0.035, cy - b, z + h, lis);
      s.box(cx + b, cy + a - 0.035, z, cx + b + 0.03, cy + a + 0.035, z + h, lis);
      s.box(cx - b - 0.03, cy + a - 0.035, z, cx - b, cy + a + 0.035, z + h, lis);
    }
    if (L >= 4) { // blauwe tegelband met gouden rozetten
      s.box(cx - b - 0.035, cy - b - 0.035, z + h - 0.1, cx + b + 0.035, cy + b + 0.035, z + h - 0.04, mat.glaze('#2c5fae', cx, cy));
      for (let a = -b + 0.12; a < b; a += 0.24) {
        const p = cx + a + 0.12; const q = cy + a + 0.12; const e = b + 0.04;
        s.ell(p, cy + e, z + h - 0.07, 0.025, 0.01, 0.025, mat.gold()); s.ell(p, cy - e, z + h - 0.07, 0.025, 0.01, 0.025, mat.gold());
        s.ell(cx + e, q, z + h - 0.07, 0.01, 0.025, 0.025, mat.gold()); s.ell(cx - e, q, z + h - 0.07, 0.01, 0.025, 0.025, mat.gold());
      }
      // hangende tuinen: groen langs de rand van het terras erboven, ranken over de rand
      if (k < n - 1 || k === 2) for (let a = -b + 0.08; a < b - 0.05; a += 0.16) {
        const g1 = { k: 'leaf', c: rgb((a * 10) % 2 > 1 ? '#577538' : '#4b6832') }; const g2 = { k: 'leaf', c: rgb('#577538') }; const vine = { k: 'leaf', c: rgb('#3c5a2b') };
        s.ell(cx + a, cy + b - 0.05, z + h + 0.04, 0.07, 0.05, 0.05, g1); s.ell(cx + a, cy - b + 0.05, z + h + 0.04, 0.07, 0.05, 0.05, g1);
        s.ell(cx + b - 0.05, cy + a, z + h + 0.04, 0.05, 0.07, 0.05, g2); s.ell(cx - b + 0.05, cy + a, z + h + 0.04, 0.05, 0.07, 0.05, g2);
        s.box(cx + a - 0.02, cy + b + 0.03, z + h - 0.16, cx + a + 0.02, cy + b + 0.04, z + h - 0.02, vine);
        s.box(cx + a - 0.02, cy - b - 0.04, z + h - 0.16, cx + a + 0.02, cy - b - 0.03, z + h - 0.02, vine);
        s.box(cx + b + 0.03, cy + a - 0.02, z + h - 0.16, cx + b + 0.04, cy + a + 0.02, z + h - 0.02, vine);
        s.box(cx - b - 0.04, cy + a - 0.02, z + h - 0.16, cx - b - 0.03, cy + a + 0.02, z + h - 0.02, vine);
      }
    }
    z += h;
  }
  // grote trap vooraan (linkervoorkant), tot het hoogste terras
  for (let k = 0; k < 10; k++) {
    const zz = (z * (k + 1)) / 10;
    s.box(cx - 0.18, cy + 1.45 + 0.42 - (k + 1) * (0.42 + 1.45 - 0.74) / 10, 0, cx + 0.18, cy + 1.45 + 0.42 - k * (0.42 + 1.45 - 0.74) / 10, zz, mat.brick('#d6b27a'));
  }
  if (L >= 3) { // heiligdom bovenop
    const b = 0.36; const h = 0.36;
    s.box(cx - b, cy - b, z, cx + b, cy + b, z + h, mat.glaze('#2c5fae', cx, cy));
    s.win('y', cy + b, cx - 0.08, cx + 0.08, z, z + 0.24, mat.door(L >= 5 ? '#8a6a20' : '#4a2e18'));
    const w = 0.07;
    for (let a = -b; a < b - 0.01; a += 0.12) for (const [x0, y0] of [[cx + a, cy + b - w], [cx + b - w, cy + a], [cx + a, cy - b], [cx - b, cy + a]]) s.box(x0, y0, z + h, x0 + w, y0 + w, z + h + 0.09, L >= 5 ? mat.gold() : mat.brick('#e0b23a'));
    z += h + 0.09;
  }
  if (L >= 4) { palm(s, -1.75, 1.25, 0.7); palm(s, 1.25, -1.75, 0.68); palm(s, 1.7, 1.0, 0.6); palm(s, 1.0, 1.7, 0.62); }
  if (L >= 5) { // blauwe poort met gouden dieren
    const gy = 1.75;
    for (const x of [-0.75, 0.25]) {
      s.box(x - 0.15, gy - 0.12, 0, x + 0.15, gy + 0.12, 0.75, mat.glaze('#2c5fae', x, gy));
      for (let a = x - 0.15; a < x + 0.15; a += 0.07) s.box(a, gy - 0.12, 0.75, a + 0.04, gy + 0.12, 0.83, mat.gold());
      s.ell(x, gy + 0.125, 0.45, 0.07, 0.005, 0.04, mat.gold());
    }
    s.box(-0.6, gy - 0.1, 0.55, 0.1, gy + 0.1, 0.72, mat.glaze('#2c5fae', -0.25, gy));
  }
  return { glow: [cx, cy, z + 0.02] };
}

// Yamato: een pagode. 1 twee verdiepingen op een stenen voet; 2 drie en een rode poort (torii); 3 vijf en een spits;
// 4 kersenbomen, stenen lantaarns en een vijver met karpers; 5 goud op de spits en de dakhoeken, brandende lantaarns.
function yamatoWonder(s, st, L) {
  wonderPlaza(s, st, L, '#c9c4b4', { noStatues: true, noBraziers: true });
  const cx = -0.3; const cy = -0.3;
  s.box(cx - 0.9, cy - 0.9, 0, cx + 0.9, cy + 0.9, 0.12, mat.stone('#a29d93'));
  s.box(cx - 0.8, cy - 0.8, 0.12, cx + 0.8, cy + 0.8, 0.2, mat.stone('#b5b0a5'));
  const tiers = L === 1 ? 2 : L === 2 ? 3 : 5;
  const red = mat.plain('#a8322a'); const dark = mat.slate(st.roofC || '#41464f', mat.wood('#3a2a20'));
  let z = 0.2;
  for (let k = 0; k < tiers; k++) {
    const b = 0.5 - k * 0.06; const h = k === 0 ? 0.36 : 0.28;
    s.box(cx - b, cy - b, z, cx + b, cy + b, z + h, mat.plaster('#efe9dc', z, z + h, { grid: true }));
    for (const [px, py] of [[cx + b, cy + b], [cx - b, cy + b], [cx + b, cy - b], [cx - b, cy - b]]) s.box(px - 0.03, py - 0.03, z, px + 0.03, py + 0.03, z + h, red);
    s.box(cx - b - 0.02, cy - b - 0.02, z + h - 0.04, cx + b + 0.02, cy + b + 0.02, z + h, red);
    const ro = 0.24;
    s.hip(cx - b - ro, cy - b - ro, cx + b + ro, cy + b + ro, z + h, 0.16, dark, 0.02);
    s.box(cx - b - ro, cy - b - ro, z + h - 0.025, cx + b + ro, cy + b + ro, z + h, mat.plain('#2a2a2e'));
    if (L >= 5) for (const [px, py] of [[cx + b + ro, cy + b + ro], [cx - b - ro, cy + b + ro], [cx + b + ro, cy - b - ro], [cx - b - ro, cy - b - ro]]) s.ell(px, py, z + h + 0.02, 0.03, 0.03, 0.03, mat.gold());
    if (k === 0) { s.win('y', cy + b, cx - 0.12, cx + 0.12, z, z + 0.26, mat.door('#3a2a20')); }
    z += h + 0.1;
  }
  // spits (sorin) met ringen
  const sm = L >= 5 ? mat.gold() : mat.metal('#4d4f54');
  if (L >= 3) {
    s.cyl(cx, cy, 0.03, z - 0.08, z + 0.6, sm);
    for (let k = 0; k < 6; k++) s.cyl(cx, cy, 0.075 - k * 0.006, z + 0.05 + k * 0.08, z + 0.075 + k * 0.08, sm);
    s.ell(cx, cy, z + 0.64, 0.05, 0.05, 0.06, sm);
    z += 0.7;
  }
  if (L >= 2) { // torii (rode poort) vooraan
    const ty = 1.55; const tx0 = -0.75; const tx1 = 0.15;
    for (const x of [tx0, tx1]) { s.cyl(x, ty, 0.05, 0, 0.85, red); s.cyl(x, ty, 0.065, 0, 0.1, mat.plain('#2a2a2e')); }
    s.box(tx0 - 0.08, ty - 0.04, 0.66, tx1 + 0.08, ty + 0.04, 0.72, red);
    s.box(tx0 - 0.2, ty - 0.06, 0.84, tx1 + 0.2, ty + 0.06, 0.9, mat.plain('#2a2a2e'));
    s.box(tx0 - 0.17, ty - 0.05, 0.79, tx1 + 0.17, ty + 0.05, 0.85, red);
    if (L >= 5) s.box((tx0 + tx1) / 2 - 0.06, ty + 0.045, 0.72, (tx0 + tx1) / 2 + 0.06, ty + 0.055, 0.8, mat.gold());
  }
  if (L >= 4) {
    const blossom = (x, y, r = 0.22) => plants.cherry(s, x, y, r * 4.6);
    blossom(1.3, 0.3); blossom(0.4, 1.35, 0.2); blossom(1.55, -1.2, 0.2); blossom(-1.45, 1.1, 0.18);
    const lantern = (x, y) => { s.box(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, 0.05, mat.stone('#a29d93')); s.cyl(x, y, 0.02, 0.05, 0.22, mat.stone('#a29d93')); s.box(x - 0.05, y - 0.05, 0.22, x + 0.05, y + 0.05, 0.3, L >= 5 ? mat.plain('#ffd27a', true) : mat.stone('#b5b0a5')); s.hip(x - 0.08, y - 0.08, x + 0.08, y + 0.08, 0.3, 0.07, mat.stone('#8f8a80'), 0); };
    for (const [x, y] of [[-0.95, 1.2], [0.35, 0.85], [0.85, 0.35], [1.2, -0.95]]) lantern(x, y);
    water(s, 0.75, 0.75, 1.75, 1.15, 0.04, '#8f8a80');
    for (const [x, y, c] of [[1.0, 0.9, '#ff8a2a'], [1.35, 1.0, '#f4f0e6'], [1.55, 0.88, '#ff8a2a']]) s.ell(x, y, 0.037, 0.035, 0.015, 0.006, mat.plain(c));
  }
  return { glow: [cx, cy, z] };
}

// Perzen: een paleis met een grote koepel. 1 de hal met een kleine koepel; 2 een hogere koepel en twee minaretten;
// 3 een grote turkooise koepel, een tegelpoort (iwan) en vier minaretten; 4 een tuin met een waterkanaal, fonteinen en
// cipressen; 5 een gouden koepel, gouden bollen en vuurschalen.
function persiaWonder(s, st, L) {
  wonderPlaza(s, st, L, '#e6dcc6', { noStatues: true, braziers: [[-0.9, 1.78], [1.78, -0.9]] });
  const cx = -0.35; const cy = -0.35; const b = L >= 3 ? 0.85 : 0.7; const h = 0.75;
  const marble = mat.plaster('#f3ede0', 0.1, h);
  s.box(cx - b - 0.1, cy - b - 0.1, 0, cx + b + 0.1, cy + b + 0.1, 0.1, mat.stone('#dccaa6'));
  s.box(cx - b, cy - b, 0.1, cx + b, cy + b, h, marble);
  s.box(cx - b - 0.01, cy - b - 0.01, h - 0.12, cx + b + 0.01, cy + b + 0.01, h - 0.04, mat.glaze('#1f9a9a', cx, cy));
  s.box(cx - b - 0.02, cy - b - 0.02, h, cx + b + 0.02, cy + b + 0.02, h + 0.05, mat.plain('#efe6d2'));
  if (L >= 2) s.box(cx - b - 0.01, cy - b - 0.01, 0.1, cx + b + 0.01, cy + b + 0.01, 0.18, mat.glaze('#1f6f9a', cx, cy));
  // ramen met spitsbogen
  // (zelfde blokje c - 0.012 .. c + 0.004; via s.win zodat het lichtpunt mee geschaald wordt)
  const back = (ax, c, a0, a1) => s.win(ax, c - 0.008, a0, a1, 0.3, 0.55);
  for (let a = -b + 0.15; a < b - 0.1; a += 0.28) {
    s.win('x', cx + b, cy + a, cy + a + 0.1, 0.3, 0.55); back('x', cx - b, cy + a, cy + a + 0.1);
    if (Math.abs(a) > 0.25 || L < 3) s.win('y', cy + b, cx + a, cx + a + 0.1, 0.3, 0.55);
    back('y', cy - b, cx + a, cx + a + 0.1);
  }
  // koepel op een trommel
  const dr = L === 1 ? 0.3 : L === 2 ? 0.42 : 0.55; const dz = h + 0.05 + dr * 0.45;
  s.cyl(cx, cy, dr * 1.02, h + 0.05, dz, mat.plaster('#f3ede0', h, dz));
  s.cyl(cx, cy, dr * 1.04, dz - 0.1, dz - 0.04, mat.glaze('#1f9a9a', cx, cy));
  s.ell(cx, cy, dz, dr, dr, dr * 1.2, L >= 5 ? mat.gold() : mat.glaze(st.roofC || '#2aa3a3', cx, cy), dz);
  s.cyl(cx, cy, 0.015, dz + dr * 1.18, dz + dr * 1.18 + 0.2, mat.gold());
  s.ell(cx, cy, dz + dr * 1.18 + 0.22, 0.035, 0.035, 0.035, mat.gold());
  const top = dz + dr * 1.18 + 0.26;
  if (L >= 3) { // iwan: hoge tegelpoort aan de linkervoorkant
    const iy = cy + b; const ix = cx;
    s.box(ix - 0.32, iy - 0.05, 0.1, ix + 0.32, iy + 0.08, h + 0.42, mat.plaster('#f3ede0', 0.1, h + 0.5));
    s.box(ix - 0.33, iy + 0.075, 0.1, ix + 0.33, iy + 0.09, h + 0.42, mat.glaze('#1f9a9a', ix, iy));
    s.win('y', iy + 0.09, ix - 0.17, ix + 0.17, 0.1, h + 0.18, mat.door('#1c3f5a'));
    s.box(ix - 0.35, iy - 0.06, h + 0.42, ix + 0.35, iy + 0.1, h + 0.47, L >= 5 ? mat.gold() : mat.plain('#efe6d2'));
  }
  const minaret = (x, y, hh) => {
    s.cyl(x, y, 0.08, 0, 0.12, mat.stone('#dccaa6'));
    s.cyl(x, y, 0.06, 0.12, hh, mat.plaster('#f3ede0', 0, hh));
    s.cyl(x, y, 0.065, hh * 0.45, hh * 0.5, mat.glaze('#1f9a9a', x, y));
    s.cyl(x, y, 0.095, hh - 0.04, hh, mat.plain('#efe6d2'));
    s.cyl(x, y, 0.05, hh, hh + 0.14, mat.plaster('#f3ede0', hh, hh + 0.2));
    s.ell(x, y, hh + 0.14, 0.06, 0.06, 0.08, L >= 5 ? mat.gold() : mat.glaze(st.roofC || '#2aa3a3', x, y), hh + 0.14);
    s.ell(x, y, hh + 0.24, 0.018, 0.018, 0.018, mat.gold());
  };
  if (L >= 2) { minaret(cx + b + 0.25, cy + b + 0.25, 1.55); minaret(cx - b - 0.15, cy + b + 0.25, 1.4); }
  if (L >= 3) { minaret(cx + b + 0.25, cy - b - 0.15, 1.4); minaret(cx - b - 0.15, cy - b - 0.15, 1.3); }
  if (L >= 4) { // tuin: waterkanaal naar voren met fonteintjes en cipressen
    const wy0 = cy + b + 0.12;
    water(s, cx - 0.14, wy0, cx + 0.14, 1.9, 0.06, '#dccaa6');
    for (const y of [wy0 + 0.35, wy0 + 0.85]) { s.cyl(cx, y, 0.012, 0.06, 0.18, mat.stone('#e6dcc6')); s.ell(cx, y, 0.2, 0.02, 0.02, 0.03, mat.plain('#bfe0f2', true)); }
    for (const y of [wy0 + 0.2, wy0 + 0.6, wy0 + 1.0]) { cypress(s, cx - 0.32, y, 0.55); cypress(s, cx + 0.32, y, 0.55); }
    for (const [x0, y0, x1, y1] of [[0.75, 0.75, 1.75, 1.0], [0.75, -1.6, 1.0, 0.5], [-1.88, -1.5, -1.6, 0.5], [-1.5, -1.88, 0.5, -1.6]]) { s.box(x0, y0, 0, x1, y1, 0.05, mat.stone('#cfc6b4')); for (let x = x0 + 0.08; x < x1 - 0.04; x += 0.12) for (let y = y0 + 0.08; y < y1 - 0.04; y += 0.12) s.ell(x, y, 0.08, 0.05, 0.05, 0.04, { k: 'leaf', c: rgb((x * 7 + y * 3) % 1 > 0.5 ? '#c8453c' : '#577538') }); }
  }
  return { glow: [cx, cy, top] };
}

// Chinezen: de Tempel van de Hemel, een ronde hal op een rond marmeren terras. 1 één dak op één terras; 2 twee daken,
// twee terrassen en trappen; 3 drie blauwe daken op drie terrassen met balustrades, een gouden knop; 4 een rode erepoort
// (paifang) vooraan, bronzen wierookvaten en dennen; 5 gouden banden en dakranden, vuurschalen.
function chineseWonder(s, st, L) {
  wonderPlaza(s, st, L, '#d8d3c6', { noStatues: true, braziers: [[-0.9, 1.78], [1.78, -0.9]] });
  const cx = -0.3; const cy = -0.3;
  const marble = mat.stone('#ece8de'); const red = mat.plain('#a8281e');
  const terr = L === 1 ? 1 : L === 2 ? 2 : 3;
  let z = 0; let R = 1.25;
  for (let k = 0; k < terr; k++) {
    s.cyl(cx, cy, R, z, z + 0.11, marble);
    s.cyl(cx, cy, R + 0.01, z + 0.09, z + 0.11, mat.stone('#d9d4c8'));
    if (L >= 3) for (let a = 0; a < 40; a++) { const t = (a / 40) * Math.PI * 2; s.box(cx + Math.cos(t) * (R - 0.03) - 0.014, cy + Math.sin(t) * (R - 0.03) - 0.014, z + 0.11, cx + Math.cos(t) * (R - 0.03) + 0.014, cy + Math.sin(t) * (R - 0.03) + 0.014, z + 0.17, marble); }
    z += 0.11; R -= 0.18;
  }
  if (L >= 2) for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { // trappen naar de vier windrichtingen
    for (let k = 0; k < terr * 3; k++) {
      const d0 = 1.25 + 0.1 - k * 0.06; const zz = ((k + 1) * z) / (terr * 3);
      const [ax0, ay0, ax1, ay1] = dx ? [cx + dx * (d0 - 0.06), cy - 0.14, cx + dx * d0, cy + 0.14] : [cx - 0.14, cy + dy * (d0 - 0.06), cx + 0.14, cy + dy * d0];
      s.box(Math.min(ax0, ax1), Math.min(ay0, ay1), 0, Math.max(ax0, ax1), Math.max(ay0, ay1), zz, mat.stone('#e2ddd1'));
    }
  }
  // de hal: rode zuilen rondom, rode traliewanden, daartussen beschilderde trommels en ronde blauwe daken
  const roofs = L === 1 ? 1 : L === 2 ? 2 : 3;
  const rr = [0.62, 0.5, 0.38];
  const tileC = L <= 1 ? '#4f6a4f' : '#2b4f8c';
  let zh = z;
  s.cyl(cx, cy, 0.5, zh, zh + 0.46, { k: 'plaster', c: rgb('#a8281e'), grid: true, z0: zh, z1: zh + 0.46 });
  for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2; s.cyl(cx + Math.cos(t) * 0.55, cy + Math.sin(t) * 0.55, 0.026, zh, zh + 0.46, red); }
  zh += 0.46;
  let top = zh;
  for (let k = 0; k < roofs; k++) {
    const r0 = rr[k] + 0.16; const r1 = rr[k] * 0.55; const hh = 0.2;
    s.cyl(cx, cy, rr[k] + 0.04, zh - 0.06, zh, mat.plain('#2f6f8f'));
    if (L >= 5) s.cyl(cx, cy, rr[k] + 0.045, zh - 0.025, zh - 0.01, mat.gold());
    if (k < roofs - 1) {
      s.frustum(cx, cy, r0, r1, zh, zh + hh, mat.tiles(tileC), null, true);
      s.cyl(cx, cy, r0 + 0.005, zh - 0.015, zh + 0.01, L >= 5 ? mat.gold() : red);
      zh += hh;
      const dh = 0.2;
      s.cyl(cx, cy, rr[k + 1], zh - 0.02, zh + dh, { k: 'plaster', c: rgb('#a8281e'), grid: true, z0: zh, z1: zh + dh });
      for (let a = 0; a < 12; a++) { const t = (a / 12) * Math.PI * 2 + 0.2; s.cyl(cx + Math.cos(t) * (rr[k + 1] + 0.03), cy + Math.sin(t) * (rr[k + 1] + 0.03), 0.018, zh - 0.02, zh + dh, red); }
      zh += dh;
    } else {
      s.cone(cx, cy, r0, zh, zh + 0.34, mat.tiles(tileC));
      s.cyl(cx, cy, r0 + 0.005, zh - 0.015, zh + 0.01, L >= 5 ? mat.gold() : red);
      top = zh + 0.3;
    }
  }
  if (L >= 3) { s.cyl(cx, cy, 0.02, top - 0.04, top + 0.12, mat.gold()); s.ell(cx, cy, top + 0.16, 0.06, 0.06, 0.07, mat.gold()); top += 0.22; }
  for (const [dx, dy] of [[0, 1], [1, 0]]) s.win(dx ? 'x' : 'y', (dx ? cx : cy) + 0.5, (dx ? cy : cx) - 0.1, (dx ? cy : cx) + 0.1, z, z + 0.32, mat.door('#7a1f18'));
  if (L >= 4) { // erepoort (paifang) vooraan, wierookvaten en dennen
    const py = 1.6; const pxs = [-0.95, -0.45, -0.15, 0.35];
    for (const x of pxs) { s.box(x - 0.04, py - 0.04, 0, x + 0.04, py + 0.04, x === -0.45 || x === -0.15 ? 0.78 : 0.62, red); s.box(x - 0.06, py - 0.06, 0, x + 0.06, py + 0.06, 0.06, marble); }
    s.box(-0.99, py - 0.03, 0.54, 0.39, py + 0.03, 0.6, mat.plain('#2f6f8f'));
    s.box(-0.5, py - 0.03, 0.7, -0.1, py + 0.03, 0.76, mat.plain('#2f6f8f'));
    for (const [x0, x1, zz] of [[-1.02, -0.38, 0.62], [-0.22, 0.42, 0.62], [-0.52, -0.08, 0.78]]) s.hip(x0, py - 0.07, x1, py + 0.07, zz, 0.08, mat.tiles(tileC), 0.03);
    if (L >= 5) s.box(-0.4, py + 0.035, 0.6, -0.2, py + 0.045, 0.69, mat.gold());
    const ding = (x, y) => { for (const a of [0, 2.1, 4.2]) s.cap([x + Math.cos(a) * 0.07, y + Math.sin(a) * 0.07, 0], [x + Math.cos(a) * 0.06, y + Math.sin(a) * 0.06, 0.1], 0.014, mat.metal('#6f5a3a')); s.cyl(x, y, 0.09, 0.09, 0.2, L >= 5 ? mat.gold() : mat.metal('#6f5a3a')); s.ell(x, y, 0.23, 0.05, 0.05, 0.03, mat.plain('#ff9d2e', true)); };
    ding(0.9, 0.9); ding(-1.35, 0.95);
    const pine = (x, y) => plants.pine(s, x, y, 1.05);
    for (const [x, y] of [[1.45, 0.3], [1.55, -0.6], [0.3, 1.45], [-1.6, -1.2], [1.3, 1.3]]) pine(x, y);
  }
  return { glow: [cx, cy, top] };
}

// Turken: een grote moskee zoals de Süleymaniye. 1 een vierkante hal met één loden koepel en een toren; 2 een hogere
// koepel op een trommel met raampjes, halve koepels en twee torens; 3 een waterval van koepels (halve en kleine koepels,
// hoektorentjes) en vier potloodminaretten met balkons; 4 een binnenhof met een zuilengang vol koepeltjes en een
// fontein (sadirvan); 5 gouden halve manen en banden, vuurschalen.
function turksWonder(s, st, L) {
  wonderPlaza(s, st, L, '#e2dccd', { noStatues: true, braziers: [[1.78, 1.2], [1.78, -0.9]] });
  const cx = -0.45; const cy = -0.55; const b = L >= 3 ? 0.78 : 0.64; const h = 0.7;
  s.box(cx - b - 0.08, cy - b - 0.08, 0, cx + b + 0.08, cy + b + 0.08, 0.08, mat.stone('#cfc4ad'));
  const stp = CIV_WALL.turks[Math.min(5, Math.max(3, L)) - 1];
  walls(s, { ...st, L: Math.max(3, L) }, cx - b, cy - b, cx + b, cy + b, 0.08, h, {});
  void stp;
  s.box(cx - b - 0.02, cy - b - 0.02, h, cx + b + 0.02, cy + b + 0.02, h + 0.05, mat.stone('#d8ccb2'));
  for (let a = -b + 0.14; a < b - 0.1; a += 0.26) { // twee rijen ramen rondom
    for (const zz of [0.22, 0.46]) {
      s.win('x', cx + b, cy + a, cy + a + 0.09, zz, zz + 0.14); s.win('x', cx - b - 0.012, cy + a, cy + a + 0.09, zz, zz + 0.14);
      s.win('y', cy + b, cx + a, cx + a + 0.09, zz, zz + 0.14); s.win('y', cy - b - 0.012, cx + a, cx + a + 0.09, zz, zz + 0.14);
    }
  }
  const dr = L === 1 ? 0.4 : L === 2 ? 0.5 : 0.6; const zd = h + 0.05 + (L >= 2 ? 0.2 : 0.06);
  s.cyl(cx, cy, dr * 1.02, h + 0.05, zd, mat.stone('#ece5d6'));
  if (L >= 2) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; s.box(cx + Math.cos(a) * dr - 0.016, cy + Math.sin(a) * dr - 0.016, zd - 0.16, cx + Math.cos(a) * dr + 0.016, cy + Math.sin(a) * dr + 0.016, zd - 0.04, 'win'); }
  s.ell(cx, cy, zd, dr, dr, dr * 0.85, leadM(cx, cy), zd);
  if (L >= 5) s.cyl(cx, cy, dr * 1.03, zd - 0.03, zd, mat.gold());
  let top = alem(s, cx, cy, zd + dr * 0.83, L >= 5 ? 2 : 1.6);
  if (L >= 2) for (const [dx, dy] of [[0, 1], [0, -1]]) s.ell(cx + dx * dr, cy + dy * dr * 0.95, zd - 0.08, dr * 0.62, dr * 0.62, dr * 0.55, leadM(cx, cy + dy * dr), zd - 0.08); // halve koepels
  if (L >= 3) {
    for (const [dx, dy] of [[1, 0], [-1, 0]]) s.ell(cx + dx * dr * 0.95, cy, zd - 0.12, dr * 0.42, dr * 0.42, dr * 0.38, leadM(cx + dx * dr, cy), zd - 0.12);
    for (const [x, y] of [[cx - b + 0.16, cy - b + 0.16], [cx + b - 0.16, cy - b + 0.16], [cx - b + 0.16, cy + b - 0.16], [cx + b - 0.16, cy + b - 0.16]]) {
      s.cyl(x, y, 0.13, h + 0.05, h + 0.15, mat.stone('#ece5d6'));
      s.ell(x, y, h + 0.15, 0.13, 0.13, 0.12, leadM(x, y), h + 0.15);
      alem(s, x, y, h + 0.27, 0.7);
      s.cyl(x + (x > cx ? 0.06 : -0.06) + (x > cx ? 0.1 : -0.1), y + (y > cy ? 0.16 : -0.16), 0.035, h, h + 0.22, mat.stone('#ece5d6')); // steunbeer-torentje
      s.cone(x + (x > cx ? 0.16 : -0.16), y + (y > cy ? 0.16 : -0.16), 0.045, h + 0.22, h + 0.36, leadM(x, y));
    }
  }
  s.win('y', cy + b, cx - 0.12, cx + 0.12, 0.08, 0.44, mat.door('#5a3a1e'));
  const mins = [[cx + b + 0.2, cy + b + 0.2], [cx - b - 0.2, cy + b + 0.2], [cx + b + 0.2, cy - b - 0.2], [cx - b - 0.2, cy - b - 0.2]];
  const nm = L === 1 ? 1 : L === 2 ? 2 : 4;
  for (let k = 0; k < nm; k++) { const t = ottMinaret(s, mins[k][0], mins[k][1], k < 2 && L >= 3 ? 2.0 : 1.7, L, k < 2 && L >= 3 ? 3 : 2); top = Math.max(top, t); }
  if (L >= 4) { // binnenhof met een zuilengang vol koepeltjes en een fontein in het midden
    const y0 = cy + b + 0.4; const y1 = 1.9; const x0 = cx - b; const x1 = cx + b;
    s.box(x0, y0, 0, x1, y1, 0.03, mat.stone('#ddd3bd'));
    const dome = (x, y, r) => { s.box(x - r, y - r, 0, x + r, y + r, 0.24, mat.stone('#ece5d6')); s.ell(x, y, 0.24, r * 0.92, r * 0.92, r * 0.8, leadM(x, y), 0.24); if (L >= 5) alem(s, x, y, 0.24 + r * 0.78, 0.4); };
    const n = 5; const st2 = (x1 - x0) / n;
    for (let k = 0; k < n; k++) dome(x0 + (k + 0.5) * st2, y1 - 0.12, 0.12); // achterste (voorste) rij
    for (let k = 1; k < 4; k++) { dome(x0 + 0.12, y0 + k * ((y1 - y0) / 4), 0.12); dome(x1 - 0.12, y0 + k * ((y1 - y0) / 4), 0.12); }
    const fx = cx; const fy = (y0 + y1) / 2;
    s.cyl(fx, fy, 0.2, 0, 0.06, mat.stone('#d8ccb2')); s.cyl(fx, fy, 0.17, 0.05, 0.07, { k: 'water' });
    for (let a = 0; a < 8; a++) { const t = (a / 8) * Math.PI * 2; s.cyl(fx + Math.cos(t) * 0.14, fy + Math.sin(t) * 0.14, 0.012, 0.06, 0.26, mat.stone('#f2eee6')); }
    s.ell(fx, fy, 0.26, 0.17, 0.17, 0.12, leadM(fx, fy), 0.26);
    if (L >= 5) alem(s, fx, fy, 0.38, 0.5);
    for (const [x, y] of [[1.35, 0.9], [1.4, -1.1], [-1.75, 0.6]]) cypress(s, x, y, 0.6);
  }
  return { glow: [cx, cy, top] };
}

// Vikingen: een staafkerk (zoals Borgund). 1 een kleine kapel met een spits; 2 een omgang met een lessenaarsdak en een
// tweede dak; 3 drie lagen daken met gekruiste drakenkoppen en een hoge spits; 4 runenstenen, een langschip op schragen en
// een palissade; 5 vergulde drakenkoppen en spits, vuurschalen.
function vikingsWonder(s, st, L) {
  wonderPlaza(s, st, L, '#a9a38f', { noStatues: true, braziers: [[1.78, 1.2], [1.78, -0.9]] });
  const cx = -0.3; const cy = -0.35;
  const tar = '#3e2c1c'; const plank = (c = tar) => mat.wood(c);
  const shing = { k: 'tiles', c: rgb(L >= 3 ? '#3a2d22' : '#5e4a34'), rh: 0.03, tw: 0.026, side: plank() };
  s.box(cx - 0.95, cy - 0.95, 0, cx + 0.95, cy + 0.95, 0.1, mat.stone('#8a8478'));
  if (L >= 2) { // omgang (svalgang) rondom met een laag dak
    s.box(cx - 0.82, cy - 0.82, 0.1, cx + 0.82, cy + 0.82, 0.4, plank('#5a4028'));
    for (let a = -0.7; a <= 0.71; a += 0.14) for (const [x, y] of [[a, 0.83], [0.83, a], [a, -0.83], [-0.83, a]]) s.box(cx + x - 0.03, cy + y - 0.012, 0.24, cx + x + 0.03, cy + y + 0.012, 0.36, mat.plain('#1f1712'));
    s.hip(cx - 0.86, cy - 0.86, cx + 0.86, cy + 0.86, 0.4, 0.36, shing, 0.04);
  }
  // schip met kruisvormige daken
  const b1 = L >= 2 ? 0.55 : 0.48; const z1 = L >= 2 ? 1.0 : 0.7;
  s.box(cx - b1, cy - b1, 0.1, cx + b1, cy + b1, z1, plank());
  const g1 = 0.42;
  s.gable(cx - b1, cy - b1 * 0.6, cx + b1, cy + b1 * 0.6, z1, g1, 'x', shing, 0.05);
  s.gable(cx - b1 * 0.6, cy - b1, cx + b1 * 0.6, cy + b1, z1, g1, 'y', shing, 0.05);
  if (L >= 3) { dragonGables(s, cx - b1, cy - b1 * 0.6, cx + b1, cy + b1 * 0.6, z1, g1, 'x', L); dragonGables(s, cx - b1 * 0.6, cy - b1, cx + b1 * 0.6, cy + b1, z1, g1, 'y', L); }
  s.win('y', cy + b1, cx - 0.1, cx + 0.1, 0.1, 0.46, mat.door('#2a1e14'));
  if (L >= 3) for (const x of [cx - 0.15, cx + 0.13]) s.box(x, cy + b1, 0.1, x + 0.02, cy + b1 + 0.02, 0.5, mat.wood('#6b4826')); // gesneden deurstijlen
  let z = z1 + g1 * 0.7;
  const tiers = L >= 3 ? 2 : L >= 2 ? 1 : 0;
  let b = 0.34;
  for (let k = 0; k < tiers; k++) {
    const hh = 0.3;
    s.box(cx - b, cy - b, z - 0.1, cx + b, cy + b, z + hh, plank());
    for (let a = -b + 0.08; a < b - 0.05; a += 0.1) { s.box(cx + a, cy + b, z + 0.1, cx + a + 0.04, cy + b + 0.01, z + 0.2, mat.plain('#1f1712')); s.box(cx + b, cy + a, z + 0.1, cx + b + 0.01, cy + a + 0.04, z + 0.2, mat.plain('#1f1712')); }
    s.hip(cx - b - 0.08, cy - b - 0.08, cx + b + 0.08, cy + b + 0.08, z + hh, 0.26, shing, 0.03);
    if (L >= 3 && k === 0) { dragonGables(s, cx - b, cy - b * 0.5, cx + b, cy + b * 0.5, z + hh, 0.18, 'x', L); s.gable(cx - b, cy - b * 0.5, cx + b, cy + b * 0.5, z + hh, 0.18, 'x', shing, 0.03); }
    z += hh + 0.14; b *= 0.66;
  }
  // toren met een hoge spits
  const tb = Math.max(0.12, b);
  s.box(cx - tb, cy - tb, z - 0.1, cx + tb, cy + tb, z + 0.18, plank());
  s.box(cx - tb - 0.005, cy - tb - 0.005, z + 0.04, cx + tb + 0.005, cy + tb + 0.005, z + 0.12, mat.plain('#1f1712'));
  const sh = L >= 3 ? 0.75 : L >= 2 ? 0.5 : 0.4;
  s.cone(cx, cy, tb * 1.45, z + 0.18, z + 0.18 + sh, shing);
  let top = z + 0.18 + sh;
  s.cyl(cx, cy, 0.012, top - 0.04, top + 0.12, L >= 5 ? mat.gold() : mat.metal('#3a3c40'));
  s.ell(cx, cy, top + 0.14, 0.028, 0.028, 0.03, L >= 5 ? mat.gold() : mat.metal('#4d4f54'));
  top += 0.17;
  if (L >= 4) { // runenstenen, een langschip op schragen en een stuk palissade
    const rune = (x, y, hh) => { s.poly([[-1, 0, 0.12, -(x - 0.07)], [1, 0, 0.12, x + 0.07], [0, -1, 0, -(y - 0.03)], [0, 1, 0, y + 0.03], [0, 0, -1, 0], [0, 0, 1, hh]], [x - 0.07, y - 0.03, 0, x + 0.07, y + 0.03, hh], mat.rock('#8f8a80')); s.box(x - 0.05, y + 0.029, hh * 0.3, x + 0.05, y + 0.034, hh * 0.75, mat.plain('#a8322a')); };
    rune(0.95, 0.95, 0.42); rune(-1.4, 1.05, 0.36); rune(1.3, -0.3, 0.4);
    const sx = 0.15; const sy = 1.45;
    for (const x of [-0.45, 0.0, 0.45]) { s.box(sx + x - 0.02, sy - 0.12, 0, sx + x + 0.02, sy - 0.08, 0.14, mat.wood('#5a3a1e')); s.box(sx + x - 0.02, sy + 0.08, 0, sx + x + 0.02, sy + 0.12, 0.14, mat.wood('#5a3a1e')); }
    s.ell(sx, sy, 0.22, 0.78, 0.14, 0.12, mat.wood('#6e4e30'), 0.12); // romp
    s.box(sx - 0.7, sy - 0.12, 0.2, sx + 0.7, sy + 0.12, 0.23, mat.wood('#5a3a1e'));
    for (const d of [-1, 1]) { s.cap([sx + d * 0.66, sy, 0.22], [sx + d * 0.84, sy, 0.46], 0.025, L >= 5 ? mat.gold() : mat.wood('#6e4e30')); s.ell(sx + d * 0.86, sy, 0.5, 0.04, 0.025, 0.035, L >= 5 ? mat.gold() : mat.wood('#6e4e30')); }
    const cols = ['#a8322a', '#e0c060', '#2f5a8a', '#f0ece0'];
    for (let k = 0; k < 7; k++) s.hcyl('y', sx - 0.48 + k * 0.16, 0.27, 0.06, sy + 0.12, sy + 0.135, { k: 'shield', c: rgb(cols[k % 4]), c2: rgb('#6b4a2b'), emb: k % 2 ? 13 : 0 });
    s.cyl(sx, sy, 0.018, 0.2, 0.95, mat.wood('#5a3a1e'));
    s.box(sx - 0.005, sy - 0.25, 0.45, sx + 0.005, sy + 0.25, 0.9, { k: 'cloth', c: rgb('#f0ece0'), c2: rgb('#a8322a'), vert: true, sw: 0.1 });
    for (let a = -1.9; a < -0.9; a += 0.085) { s.cyl(1.75, a, 0.035, 0, 0.42, mat.logs('#7f5530')); s.cone(1.75, a, 0.035, 0.42, 0.48, mat.wood('#9c7444')); }
  }
  return { glow: [cx, cy, top] };
}

const WONDER = { greek: greekWonder, egypt: egyptWonder, babylon: babylonWonder, yamato: yamatoWonder, persia: persiaWonder, chinese: chineseWonder, turks: turksWonder, vikings: vikingsWonder };

const BIG = {
  barracks: { k: 1.3, dx: -0.38, dy: -0.42, yard: barracksYard },
  range: { k: 1.3, dx: -0.36, dy: -0.4, yard: rangeYard },
  stable: { k: 1.3, dx: -0.38, dy: -0.44, yard: stableYard },
  market: { k: 1.25, dx: -0.42, dy: -0.42, yard: marketYard },
  workshop: { k: 1.3, dx: -0.36, dy: -0.4, yard: workshopYard },
  academy: { k: 1.3, dx: -0.38, dy: -0.42, yard: academyYard },
  guild: { k: 1.3, dx: -0.38, dy: -0.4, yard: guildYard },
  lodge: { k: 1.3, dx: -0.4, dy: -0.4, yard: lodgeYard },
  monument: { k: 1.55, dx: -0.1, dy: -0.1, yard: monumentYard },
  court: { k: 1.4, dx: -0.3, dy: -0.3, yard: courtYard },
};

// Eigen gebouwen per volk (een bestand per volk); wat er niet in staat, komt uit de code hieronder
const CIV_BUILD = { yamato: YAMATO, egypt: EGYPT, greek: GREEK, babylon: BABYLON, persia: PERSIA, vikings: VIKINGS, chinese: CHINESE, turks: TURKS };

const BUILD = { house, farm, lumber, quarry, goldmine, storage, barracks, range, stable, smithy, market, tower, workshop, monument, tc, mill, academy, guild, lodge, court, cathedral, harbor, ...XMAS_BUILD };
export const HAS_3D = new Set(Object.keys(BUILD));
const SIZE = { tc: 2, monument: 3, barracks: 2, range: 2, stable: 2, market: 2, workshop: 2, academy: 2, guild: 2, lodge: 2, court: 2, cathedral: 3 };
// ontworpen op een ander grondvlak dan het gebouw nu heeft: het monument op 4x4 (-2..2), de kathedraal op -1..1; zo
// geschaald dat ze 3x3 vullen (alles mee, ook de hoogte)
const FIT = { monument: 0.75, cathedral: 1.5 };
// Hoogte t.o.v. de mensen: de grote gebouwen (kathedraal, wereldwonder, paleis, kasteel) moeten echt boven de stad
// uittorenen. Enkel de hoogte (de voet blijft gelijk); figuren op het erf blijven even groot (figXf).
// Een mens is ±0,46 hoog (figmodels.js); een huis 0,8-1,4, de kathedraal tot ±6.
// (het monument zonder volk is een hoge obelisk: die hoeft minder)
const TALL = { cathedral: 1.4, monument: 1.75, monumentNone: 1.3, court: 1.2, tc: 1.15 };

// wie er op het erf rondloopt als het ontwerp van het volk zelf niemand zet (yardlife.js zoekt er een vrije plek voor)
const GUESTS = {
  cathedral: [[0.15, 1.25, { body: '#ece4d0', look: 'priest', weapon: 'staff' }, 'idle'], [0.45, 1.25, { body: '#4a5a7a', skin: 1 }, 'walk']],
  workshop: [[-0.2, 0.5, { body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hammer' }, 'work']],
};
// Ontwerpen waar storey.js niet zelf kan meten hoe hoog het gelijkvloers moet zijn: [a, k] = alles onder a wordt k keer zo hoog.
// Sleutel: soort, soort|volk of soort|volk|niveau
const FLOOR = {
  quarry: 'apart', goldmine: 'apart', // rotsen
  'stable|turks|2': [0.32, 1.55], // paarden in een arcade zonder deuren
  'range|babylon|4': [0.35, 1.3], 'range|babylon|5': [0.35, 1.3], // enkel een laag torendeurtje: de muren errond waren al hoog genoeg
};
const floorOf = (type, civ, L) => FLOOR[`${type}|${civ}|${L}`] || FLOOR[`${type}|${civ}`] || FLOOR[type] || null;
// stijl + kleine variatie per huis (muur- en dakkleur), zodat een straat niet eentonig is
// own = het eigen ontwerp van het volk gebruiken (civkit.js, yamato3d.js, ...); enkel in een seizoen met civLook (sprite3d.js)
export function build(type, level, civ = null, variant = 0, rot = 0, own0 = false, baked = false) {
  const base = STYLES[civ] || STYLES.none;
  const L0 = Math.max(1, level);
  const st = { ...base, civ: STYLES[civ] ? civ : 'none', L: L0, type }; // L: muren en daken kiezen er materiaal en versiering mee
  if (variant && type === 'house') { st.plaster = tint(st.plaster, variant === 1 ? -0.06 : 0.04); if (st.roofC) st.roofC = tint(st.roofC, variant === 1 ? 0.12 : -0.12); }
  const s0 = new Scene();
  curEmb = EMB[st.civ] || 1; curCiv = st.civ === 'none' ? null : st.civ;
  const L = Math.max(1, level);
  const B = BIG[type];
  const fit = FIT[type] || 1;
  const kz = fit * ((type === 'monument' && !WONDER[st.civ] ? TALL.monumentNone : TALL[type]) || 1);
  const s = fit === 1 && kz === 1 ? s0 : xf(s0, fit, 0, 0, kz);
  let anchors;
  actors = baked ? null : [];
  const own = own0 && ((CIV_BUILD[st.civ] && CIV_BUILD[st.civ][type]) || (type === 'farm' && CIV_FARMS[st.civ]));
  if (own) {
    anchors = own(s, st, L, variant) || {}; // eigen ontwerp van het volk (yamato3d.js, ...), op het hele grondvlak
  } else if (type === 'monument' && WONDER[st.civ]) {
    anchors = WONDER[st.civ](s, st, L) || {}; // het wereldwonder van het volk (ontworpen op 4x4)
  } else if (type === 'cathedral') {
    anchors = greatCathedral(s, st, L) || {};
  } else if (B) {
    // groot gebouw: het hoofdgebouw (ontwerp van 1x1) groter achteraan, daarrond het erf
    const a = (BUILD[type] || house)(xf(s, B.k, B.dx, B.dy), st, L, civ, variant) || {};
    anchors = {};
    for (const k of Object.keys(a)) anchors[k] = xfPoint(a[k], B);
    Object.assign(anchors, B.yard(s, st, L, civ, variant) || {});
  } else {
    anchors = (BUILD[type] || house)(s, st, L, civ, variant) || {};
    dressHigh(s, st, L, type);
  }
  if (fit !== 1 || kz !== 1) for (const k of Object.keys(anchors)) anchors[k] = xfPoint(anchors[k], { k: fit, kz, dx: 0, dy: 0 });
  s0.anchors = anchors;
  const z = SIZE[type] || 1; s0.size = z; s0.actors = actors || [];
  if (!type.startsWith('gift')) doors(raise(s0, floorOf(type, st.civ, L), type === 'harbor' ? 0.1 : 0)); // het gelijkvloers op mensenmaat (storey.js)
  anchors = s0.anchors;
  finishFacades(s0); // ook de gevels die je pas ziet als het gebouw gedraaid staat
  if (actors && !actors.length && GUESTS[type]) for (const [x, y, L2, m] of GUESTS[type]) fig(s0, x, y, L2, m); // een erf zonder volk
  s0.actors = actors || []; actors = null;
  s0.apron = z > 1 ? z / 2 + 0.05 : type === 'quarry' || type === 'goldmine' ? 0.55 : 0.52;
  // in een van de vier richtingen (rot = aantal kwartslagen met de klok mee, zie rotateScene)
  return rot ? rotateScene(s0, rot) : s0;
}

export const GALLERY = [
  ['huis 1', () => build('house', 1), { apron: 0.5 }],
  ['huis 2', () => build('house', 2, null, 1), { apron: 0.5 }],
  ['huis 3', () => build('house', 3), { apron: 0.52 }],
  ['kazerne', () => build('barracks', 3), { apron: 0.52 }],
  ['toren', () => build('tower', 3), { apron: 0.4 }],
  ['smidse', () => build('smithy', 3), { apron: 0.52 }],
  ['markt', () => build('market', 3), { apron: 0.52 }],
  ['stal', () => build('stable', 3), { apron: 0.52 }],
  ['goudmijn', () => build('goldmine', 3), { apron: 0.55 }],
  ['steengroeve', () => build('quarry', 3), { apron: 0.55 }],
  ['houthakker', () => build('lumber', 3), { apron: 0.52 }],
  ['opslag', () => build('storage', 3), { apron: 0.52 }],
  ['werkplaats', () => build('workshop', 2), { apron: 0.52 }],
  ['schietbaan', () => build('range', 3), { apron: 0.52 }],
  ['stadscentrum', () => build('tc', 4), { apron: 1.05, show: 1.1 }],
  ['molen', () => build('mill', 3), { apron: 0.52 }],
  ['academie', () => build('academy', 3, null, 15), { apron: 0.52 }],
  ['gildehuis', () => build('guild', 3), { apron: 0.52 }],
  ['bouwloods', () => build('lodge', 3), { apron: 0.52 }],
  ['adelshof', () => build('court', 3), { apron: 1.05 }],
  ['kathedraal', () => build('cathedral', 3), { apron: 1.55 }],
];

// losse spullen rekken niet uit als het gelijkvloers hoger wordt (storey.js)
barrel = solid(barrel); crate = solid(crate); sacks = solid(sacks); logPile = solid(logPile); blocks = solid(blocks); lampPost = solid(lampPost); rocks = solid(rocks); trainingDummy = solid(trainingDummy);
weaponRack = solid(weaponRack); target = solid(target); trough = solid(trough); cart = solid(cart); fountain = solid(fountain); statue = solid(statue); brazier = solid(brazier); fenceLine = low(fenceLine); yardFence = low(yardFence);

// een figuur die in het beeld zelf staat (geen leven op het erf), op mensenmaat
const manAt = (s, L, mode, f) => { const i0 = s.prims.length; figPerson(xf(s, MAN), L, mode, f); mark(s.prims, i0); };
// hulpfuncties voor de gebouwen per volk (civkit.js K)
setXmasKit({ person: figPerson, figXf });
setKit({
  mat, rgb, tint, xf, xfPoint, figXf, fig, ground, paving, walls, roof, door, window2, barrel, crate, sacks, logPile, planks,
  blocks, hoist, lampPost, goldVane, fenceLine, trainingDummy, weaponRack, target, trough, stallAt, cart, fountain, statue,
  brazier, water, pyramid, bannerPlate, bannerCloth, wallBanner, flagPole, crown, dressHigh, rocks,
  person: livePerson, horse: liveHorse, camel: liveCamel, sheep: liveSheep, donkey, lift: at, man: manAt, ram: solid(figRam), cnRoof, alem,
});
