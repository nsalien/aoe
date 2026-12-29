// Isometrische weergave van de eigen stad: gebouwen met slagschaduwen, dag en nacht,
// wandelende dorpelingen, troepen en feestelijke effecten (dieren, vogels en blaadjes: wildlife.js).
import * as A from './art.js';
import * as FX from './fx.js';
import { Camera, isoFns, hashInt } from './iso.js';
import { beastOf, BUILDINGS, TOWN_GRID, RES, BONUS, RES_NAMES, WILD, UNITS, FIELD, LAND, ARMY_UNITS, landCost, WALL_TILE, techTier, FISH, fmtDuration } from '../shared/rules.js';
import { soldierOpts, lookOf } from './troops.js';
import { wallPieces } from './wallring.js';
import {
  canPlaceAt, totalVillagers, tcDoor, isPlaced, buildRing, clearedSet, isBuildable, canChop, groupPos, groupVision,
  exploredNow, fieldRoom, homeSight, depLeft, depositInfo, depGrowth, boarAlive, deerHeld, preyLies, campAlive, campSize, raidNow, campGrowth, isVillagerGroup, checkBuyLot, checkPlaceWalls, wallSet, bLevel, wallCount, wallCap, LAYER_MSG,
  wallTileCost, wallTileTime, wallWork, wallQueue, plannedWalls, breachLeft, checkPlaceGate, gateList, gateSpan, checkMove, checkMoveWalls, shoreSide, shoreSpots, boatsReady, placeNear, canRotate,
} from '../shared/sim.js';
import { territory, ringOf, tileIndex, tileOf, exHas, T_MIN, T_MAX, T_W, TILE, inTerr } from '../shared/territory.js';
import { ICON } from './ui.js';
import * as NAT from './nature.js';
import * as FIG from './figures.js';
import { drawYard } from './yard.js';
import { planFleet, fleetNow, fleetCiv, kindOf, drawShip, shipLight } from './fleet.js';
import { SHIP } from './boats3d.js';
import { fbm } from '../shared/worldgen.js';
import { buildDress, drawProp, dressKey } from './towndress.js';
import * as S3 from './sprite3d.js';
import { SHADOW as SUN_SHADOW } from './render3d.js';
import * as GH from './groundhd.js';
import * as CL from './canvasloss.js';
import * as OC from './occlude.js';
import { drawRubblePile } from './rubble.js';
import { lakeField, lakeHD, drawWater, drawReeds, drawGlints } from './water.js';
import { Wildlife } from './wildlife.js';
import { Mist, MIST, MIST_LIGHT } from './mist.js';
import { Mover, Movers, Squad, townGrid, makePath, pathAt, gaitOf, isMounted, inGate, willPass, gateDepth } from './motion.js';
import { runFight, lastSwing, rateOf, maxHp } from '../shared/skirmish.js';

const XBARB = (i) => ({ body: i % 2 ? '#4f6a80' : '#5b6f7c', weapon: i % 3 === 2 ? 'spear' : 'sword', barb: true, xm: 1, skin: 1 + (i % 3) }); // kerstbarbaar (kerstverhaal)
const N = TOWN_GRID;
const { toWorld, toGrid } = isoFns(A.TW, A.TH);
const BAKE = FX.LOW_POWER ? 0.9 : 1.25;
// aanraakscherm (gsm, tablet): daar remt vaak de GPU, niet het rekenwerk (adaptQuality)
const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

// wilde bronnen: hoe hoog (wereldpixels boven de voet) het label met de voorraad staat, en de kleur van de balk
const DEP_TOP = { wood: 70, gold: 30, stone: 38, food: 30 };
const DEP_BAR = { wood: '#d39556', gold: '#f2c230', stone: '#cfd3da', food: '#e8705a' };
const DEP_PILL = (info) => (info.n ? 30 : 19);
// uitgezoomd (vooral op een gsm) wordt het label wat groter, zodat de cijfers leesbaar blijven
const depScale = (zoom) => Math.min(1.5, Math.max(1, 1.2 / (zoom || 1)));
const nlNum = (n) => Math.ceil(n).toLocaleString('nl-BE');

const WORK_W = 0.0046; // tempo van het werken (radialen per ms: een slag om de 1,4 s)
const SHOT_MS = 380; // zo lang is een pijl, kogel of steen onderweg in een gevecht in je gebied
const NIGHT_WIN = 6; // 's nachts: hooguit zoveel ramen gloed per tegel grondvlak (drawNightLights)
const SPRITE_H = { tc: 120, tower: 115, monument: 130, cathedral: 165, court: 95, barracks: 70, house: 60, workshop: 60, smithy: 70 };
// gereedschap per soort werk
const TOOL = { food: 'hoe', wood: 'axe', stone: 'pick', gold: 'pick' };

// hoogte (px) per gebouw en niveau voor de slagschaduw, en de halve breedte van het grondvlak
const SHADOW = {
  tc: [[0, 40, 62, 80, 86], 0.85], house: [[0, 26, 33, 44], 0.32], farm: [[0, 0, 0, 24], 0.12],
  lumber: [[0, 20, 22, 24], 0.3], quarry: [[0, 16, 18, 20], 0.3], goldmine: [[0, 22, 24, 26], 0.34],
  storage: [[0, 28, 31, 34], 0.36], barracks: [[0, 30, 35, 50], 0.4], range: [[0, 26, 29, 32], 0.3],
  stable: [[0, 26, 29, 32], 0.34], smithy: [[0, 36, 38, 40, 42, 44], 0.34], market: [[0, 12, 12, 12], 0.3],
  tower: [[0, 60, 76, 104], 0.26], workshop: [[0, 32, 36], 0.36], monument: [[0, 50, 62, 74, 86, 98], 0.8],
};

// convex omhulsel (monotone chain) voor schaduwvormen
function hull(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = []; const up = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

// Teken een figuur gespiegeld als hij naar links loopt.
function facing(ctx, x, dir, fn) {
  if (dir >= 0) { fn(); return; }
  ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0);
  fn();
  ctx.restore();
}

// ---------- het barbarendorp (één keer getekend: achterkant en voorkant van de palissade) ----------
let CAMP_SPR = null;
CL.onLost(() => { CAMP_SPR = null; });
function campSprites() {
  if (CAMP_SPR) return CAMP_SPR;
  const W = 156; const H = 124; const AY = 84; const K = 2;
  const make = (fn) => {
    const cv = document.createElement('canvas');
    cv.width = W * K; cv.height = H * K;
    const c = cv.getContext('2d');
    c.scale(K, K); c.translate(W / 2, AY);
    c.lineCap = 'round'; c.lineJoin = 'round';
    fn(c);
    return cv;
  };
  const RX = 60; const RY = 29;
  const stakes = [];
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    if (Math.abs(a - Math.PI * 0.5) < 0.26) continue; // poort vooraan
    stakes.push({ x: Math.cos(a) * RX, y: Math.sin(a) * RY, h: 15 + ((i * 7) % 5), lean: Math.cos(a) * 0.8 });
  }
  const stake = (c, st) => {
    const { x, y, h } = st;
    c.fillStyle = '#5e4027'; c.beginPath(); c.moveTo(x - 1.9, y); c.lineTo(x - 1.7 + st.lean, y - h); c.lineTo(x + st.lean * 1.1, y - h - 4.5); c.lineTo(x + 1.7 + st.lean, y - h); c.lineTo(x + 1.9, y); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x + 0.2, y - h, 1.7, h);
    c.fillStyle = 'rgba(255,220,170,0.18)'; c.fillRect(x - 1.7, y - h, 0.6, h);
    c.fillStyle = '#b89a6a'; c.fillRect(x - 2, y - h * 0.55, 4, 1);
  };
  const hut = (c, x, y, r, roof) => {
    const wh = r * 0.85;
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(x + 3, y + 1, r * 1.3, r * 0.5, 0, 0, Math.PI * 2); c.fill();
    const g = c.createLinearGradient(x - r, 0, x + r, 0);
    g.addColorStop(0, '#9a7448'); g.addColorStop(0.5, '#7a5a36'); g.addColorStop(1, '#4e3820');
    c.fillStyle = g; c.beginPath(); c.moveTo(x - r, y - wh); c.lineTo(x - r, y); c.ellipse(x, y, r, r * 0.45, 0, Math.PI, 0, true); c.lineTo(x + r, y - wh); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(40,25,10,0.45)'; c.lineWidth = 0.5;
    for (let k = -r + 2; k < r; k += 2.2) { c.beginPath(); c.moveTo(x + k, y - wh); c.lineTo(x + k, y + Math.sqrt(Math.max(0, 1 - (k / r) ** 2)) * r * 0.45); c.stroke(); }
    c.fillStyle = '#2a1a10'; c.beginPath(); c.moveTo(x - r * 0.25, y + r * 0.42); c.lineTo(x - r * 0.25, y - wh * 0.45); c.quadraticCurveTo(x, y - wh * 0.75, x + r * 0.25, y - wh * 0.45); c.lineTo(x + r * 0.25, y + r * 0.42); c.fill();
    const top = y - wh - r * 1.45;
    const rg = c.createLinearGradient(x - r, top, x + r, y - wh);
    rg.addColorStop(0, '#e3c47a'); rg.addColorStop(0.55, roof); rg.addColorStop(1, '#7a5a26');
    c.fillStyle = rg; c.beginPath(); c.moveTo(x - r * 1.2, y - wh + 1); c.lineTo(x, top); c.lineTo(x + r * 1.2, y - wh + 1); c.ellipse(x, y - wh + 1, r * 1.2, r * 0.5, 0, 0, Math.PI); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(90,60,20,0.5)'; c.lineWidth = 0.5;
    for (let k = -5; k <= 5; k++) { c.beginPath(); c.moveTo(x, top + 2); c.lineTo(x + (k / 5) * r * 1.2, y - wh + 1 + Math.sqrt(Math.max(0, 1 - (k / 5) ** 2)) * r * 0.5); c.stroke(); }
    c.fillStyle = '#3a2a18'; c.beginPath(); c.ellipse(x, top + 2.5, 1.6, 0.8, 0, 0, Math.PI * 2); c.fill();
  };
  const totem = (c, x, y) => {
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(x + 2, y + 1, 5, 2, 0, 0, Math.PI * 2); c.fill();
    const cols = ['#7a4a26', '#a8432f', '#2a2018', '#c49a3a', '#7a4a26'];
    for (let i = 0; i < 5; i++) {
      c.fillStyle = cols[i]; c.fillRect(x - 2.6, y - 6 - i * 6, 5.2, 6);
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x + 0.6, y - 6 - i * 6, 2, 6);
      c.fillStyle = '#f0e6d0'; c.fillRect(x - 1.6, y - 3.6 - i * 6, 1, 1); c.fillRect(x + 0.6, y - 3.6 - i * 6, 1, 1);
    }
    c.fillStyle = '#efe6d2'; c.beginPath(); c.arc(x, y - 33, 2.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#2a1a10'; c.fillRect(x - 1.4, y - 33.6, 1, 1); c.fillRect(x + 0.4, y - 33.6, 1, 1);
    c.strokeStyle = '#efe6d2'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(x - 2.4, y - 34); c.quadraticCurveTo(x - 6, y - 37, x - 5, y - 41); c.moveTo(x + 2.4, y - 34); c.quadraticCurveTo(x + 6, y - 37, x + 5, y - 41); c.stroke();
  };
  const rack = (c, x, y) => {
    c.strokeStyle = '#5e4027'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x - 7, y - 14); c.moveTo(x + 7, y - 2); c.lineTo(x + 7, y - 16); c.moveTo(x - 8, y - 13); c.lineTo(x + 8, y - 15); c.stroke();
    c.fillStyle = '#c9a77a'; c.beginPath(); c.moveTo(x - 5.5, y - 12.5); c.lineTo(x + 5.5, y - 14); c.quadraticCurveTo(x + 6, y - 7, x + 4.5, y - 4); c.lineTo(x - 4.5, y - 3); c.quadraticCurveTo(x - 6.4, y - 7, x - 5.5, y - 12.5); c.fill();
    c.strokeStyle = 'rgba(90,60,30,0.6)'; c.lineWidth = 0.4; c.stroke();
  };
  const bones = (c, x, y) => { c.strokeStyle = '#efe6d2'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x - 3, y); c.lineTo(x + 2, y - 1); c.moveTo(x - 1, y + 1.5); c.lineTo(x + 3, y + 2.5); c.stroke(); };
  const back = make((c) => {
    c.fillStyle = 'rgba(80,60,35,0.45)'; c.beginPath(); c.ellipse(0, 0, RX - 4, RY - 2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(60,40,20,0.35)'; c.beginPath(); c.ellipse(-4, 4, 14, 7, 0, 0, Math.PI * 2); c.fill();
    for (const [x, y] of [[-20, 14], [18, 16], [-36, 2], [40, 6]]) bones(c, x, y);
    for (const st of stakes) if (st.y < 0) stake(c, st);
    hut(c, -30, -8, 11, '#c9a24a');
    hut(c, 26, -12, 13, '#b8913e');
    hut(c, -4, -18, 9, '#d0ab55');
    totem(c, 44, -4);
    rack(c, -46, 6);
    // houtstapel bij het vuur
    for (let i = 0; i < 3; i++) { c.fillStyle = '#6b4826'; c.beginPath(); c.ellipse(10 + i * 2, 12 - i * 2.4, 6, 1.6, 0.2, 0, Math.PI * 2); c.fill(); c.fillStyle = '#d6b27a'; c.beginPath(); c.ellipse(16 + i * 2, 13 - i * 2.4, 1, 1.4, 0, 0, Math.PI * 2); c.fill(); }
  });
  const front = make((c) => {
    for (const st of stakes) if (st.y >= 0) stake(c, st);
    // schedels op palen bij de poort
    for (const x of [-15, 15]) {
      c.strokeStyle = '#5e4027'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, RY + 1); c.lineTo(x, RY - 22); c.stroke();
      c.fillStyle = '#efe6d2'; c.beginPath(); c.arc(x, RY - 24, 2.6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2a1a10'; c.fillRect(x - 1.5, RY - 24.6, 1, 1); c.fillRect(x + 0.5, RY - 24.6, 1, 1);
    }
  });
  CAMP_SPR = { back, front, w: W, h: H, ay: AY };
  return CAMP_SPR;
}

// Teken enkel het zichtbare stuk van een grote, vooraf getekende laag (veel minder pixelwerk per beeld).
function drawSub(ctx, cv, scale, ox, oy, W, H, v) {
  const x0 = Math.max(ox, v.x0); const y0 = Math.max(oy, v.y0);
  const x1 = Math.min(ox + W, v.x1); const y1 = Math.min(oy + H, v.y1);
  if (x1 <= x0 || y1 <= y0) return;
  const sx = (x0 - ox) * scale; const sy = (y0 - oy) * scale;
  const sw = Math.min(cv.width - sx, (x1 - x0) * scale); const sh = Math.min(cv.height - sy, (y1 - y0) * scale);
  if (sw <= 0 || sh <= 0) return;
  ctx.drawImage(cv, sx, sy, sw, sh, x0, y0, sw / scale, sh / scale);
}

// kleine gebouwen iets groter tekenen dan hun tegel, zodat de stad voller en gedetailleerder oogt. De getekende (2D) terugval
// van gebouwen die groter werden (1x1 → 2x2 of 3x3, monument 2x2 → 3x3) is gemaakt voor de oude grootte: die schalen we mee op.
const bScale = (b) => {
  const z = BUILDINGS[b.type].size || 1; const a = A.artSize(b.type);
  return z === 1 ? 1.12 : z === a ? 1 : (z / a) * 0.85;
};

// resolutie van getekende (2D) stukken die als afbeelding bewaard worden: scherper als je inzoomt
// Grond per volk: de bodem onder en rond de stad (licht C1, donker C0, vlekken DRY; RGB). none = het gewone groen.
// tex = textuur over de bodem, tufts/clumps/flowers = hoeveel gras en bloemen (deel van het gewone), ripple = duinribbels
// own = grasplukjes in de eigen kleuren (tuftC) in plaats van gewoon groen, wild/beds = kleuren van de wilde bloemen en de
// bloemenweitjes, tulips = tulpen in plaats van gewone bloemen, lotus = lotus in de meren in plaats van waterlelies,
// reeds = een hoge rietkraag met pluimen langs de oevers
export const GROUND_PAL = {
  none: { C0: [84, 116, 56], C1: [126, 148, 78], DRY: [166, 158, 98], OUT: [80, 106, 54], FOR: [58, 78, 40], MOSS: [88, 94, 46], SAND: [178, 166, 116], LUSH: [64, 98, 44], SUN: [174, 178, 102], COOL: [44, 74, 58], tex: 'grass', tufts: 1, tuftC: ['#3a5f26', '#6f943f', '#68893b', '#a9bf6c'], clumps: 1, flowers: 1, spots: ['rgba(200,230,120,0.13)', 'rgba(40,80,20,0.12)'], ripple: 0 },
  yamato: { C0: [70, 100, 56], C1: [98, 126, 70], DRY: [128, 142, 78], OUT: [64, 92, 52], FOR: [48, 74, 42], MOSS: [84, 98, 48], SAND: [172, 162, 122], LUSH: [56, 88, 46], SUN: [142, 160, 92], COOL: [40, 70, 58], tex: 'grass', tufts: 1, tuftC: ['#36682a', '#5e9a3e', '#5a8f3a', '#9cc866'], clumps: 1, flowers: 0.6, spots: ['rgba(170,210,110,0.12)', 'rgba(30,70,30,0.13)'], ripple: 0 },
  egypt: { C0: [192, 162, 106], C1: [214, 186, 128], DRY: [226, 204, 150], OUT: [184, 154, 100], FOR: [118, 132, 66], MOSS: [140, 140, 80], SAND: [112, 146, 64], LUSH: [200, 170, 114], SUN: [232, 212, 160], COOL: [150, 126, 96], tex: 'dirt', tufts: 0.2, tuftC: ['#8a7a3c', '#b8a860', '#a09048', '#d8c888'], clumps: 0.15, flowers: 0.05, spots: ['rgba(250,235,190,0.14)', 'rgba(120,90,50,0.1)'], ripple: 0 },
  greek: { C0: [128, 132, 76], C1: [156, 160, 94], DRY: [204, 196, 166], OUT: [118, 120, 70], FOR: [88, 104, 56], MOSS: [110, 110, 68], SAND: [200, 190, 150], LUSH: [112, 124, 64], SUN: [184, 184, 118], COOL: [80, 92, 70], tex: 'grass', tufts: 0.7, tuftC: ['#5f6a32', '#8f9850', '#7a843f', '#b8bc7c'], clumps: 0.6, flowers: 0.4, spots: ['rgba(225,220,180,0.13)', 'rgba(60,70,30,0.12)'], ripple: 0 },
  babylon: { C0: [166, 140, 88], C1: [190, 164, 108], DRY: [124, 140, 74], OUT: [156, 130, 82], FOR: [104, 120, 60], MOSS: [120, 120, 70], SAND: [118, 140, 68], LUSH: [150, 124, 78], SUN: [214, 190, 132], COOL: [120, 104, 80], tex: 'dirt', tufts: 0.3, tuftC: ['#7a7038', '#a89a58', '#8f8a44', '#c8bc78'], clumps: 0.25, flowers: 0.08, reeds: true, spots: ['rgba(230,210,160,0.13)', 'rgba(90,100,40,0.12)'], ripple: 0 },
  vikings: { C0: [78, 108, 66], C1: [116, 142, 86], DRY: [150, 150, 112], OUT: [70, 98, 62], FOR: [48, 72, 46], MOSS: [96, 104, 62], SAND: [160, 156, 132], LUSH: [60, 94, 56], SUN: [156, 172, 112], COOL: [44, 74, 66], tex: 'grass', tufts: 1.1, tuftC: ['#35602e', '#6a9448', '#5f8a42', '#a6c078'], clumps: 1.2, flowers: 1.5, spots: ['rgba(180,215,140,0.12)', 'rgba(36,70,50,0.13)'], ripple: 0 },
  // vochtig, jadegroen land met mos en vlekken gele löss, lotus in de meren
  chinese: { C0: [76, 114, 68], C1: [116, 146, 82], DRY: [178, 160, 102], OUT: [62, 98, 62], FOR: [46, 78, 48], MOSS: [92, 114, 52], SAND: [184, 166, 118], LUSH: [50, 94, 58], SUN: [160, 174, 100], COOL: [36, 72, 66], tex: 'grass', own: true, tufts: 1, tuftC: ['#2f6a3a', '#6aa050', '#558c44', '#a8c874'], clumps: 1.1, flowers: 0.8, wild: ['#ffffff', '#f2a0c0', '#e0557c', '#f7ccd8', '#f6e05a', '#ffffff', '#d23b6c'], beds: ['#e0557c', '#ffffff', '#f2a0c0', '#f6e05a', '#d23b6c', '#f7ccd8'], lotus: true, spots: ['rgba(180,220,130,0.12)', 'rgba(24,70,50,0.14)'], ripple: 0 },
  // Anatolische steppe: goudgeel gras op okeren grond, met wilde tulpen
  turks: { C0: [160, 146, 84], C1: [192, 174, 106], DRY: [206, 180, 118], OUT: [138, 126, 74], FOR: [92, 104, 56], MOSS: [124, 116, 64], SAND: [204, 184, 134], LUSH: [122, 130, 66], SUN: [216, 198, 126], COOL: [100, 96, 74], tex: 'grass', own: true, tufts: 1.1, tuftC: ['#7d7436', '#bfae62', '#a2964a', '#e0cf8a'], clumps: 0.9, flowers: 0.75, wild: ['#c8202a', '#f0b91e', '#c8202a', '#e8761e', '#ffffff', '#d8372f', '#f0b91e'], beds: ['#c8202a', '#f0b91e', '#e8761e', '#d8372f', '#f4efe6'], tulips: true, spots: ['rgba(240,222,160,0.13)', 'rgba(96,84,36,0.11)'], ripple: 0 },
  persia: { C0: [204, 176, 126], C1: [224, 200, 152], DRY: [234, 216, 180], OUT: [196, 168, 120], FOR: [128, 140, 80], MOSS: [150, 140, 90], SAND: [196, 178, 128], LUSH: [206, 176, 126], SUN: [240, 224, 182], COOL: [160, 140, 110], tex: 'dirt', tufts: 0.12, tuftC: ['#9a8a4c', '#c8b878', '#b0a060', '#e0d098'], clumps: 0.1, flowers: 0.04, spots: ['rgba(255,245,215,0.14)', 'rgba(140,110,70,0.1)'], ripple: 1 },
};

// Hoe ziet een dorpeling eruit (4 uitzichten)? Op een lichte gsm heeft elk beroep er 2: samen zie je er nog altijd 4, maar er zijn maar
// half zoveel beelden nodig (elk uitzicht x beroep = een paar honderd beelden om te maken).
const SKINS = { wood: [2, 3], stone: [1, 3], gold: [1, 3] };
const skinOf = (job) => (FX.LOW_POWER ? (SKINS[job] || [0, 1])[Math.floor(Math.random() * 2)] : Math.floor(Math.random() * 4));
const FLAG_CLOTH = OC.solid(16, 10, 0, 0.5); // het doek van een vlag (A.flag), voor de lichten 's nachts
const spriteQ = (need) => (need > 4.5 ? 6 : need > 3 ? 4 : 2.5);

export class TownView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false }); // ondoorzichtig: elk beeld begint met een volle achtergrond (sneller samenstellen op een gsm)
    this.cam = new Camera(canvas, { zoom: window.innerWidth < 700 ? 1.1 : 1.45, minZoom: 0.38, maxZoom: 2.8 });
    const c = toWorld(N / 2, N / 2);
    this.cam.x = c.x; this.cam.y = c.y - 30;
    const l = toWorld(T_MIN + 4, T_MAX - 4); const r = toWorld(T_MAX - 4, T_MIN + 4);
    const t = toWorld(T_MIN + 4, T_MIN + 4); const b = toWorld(T_MAX - 4, T_MAX - 4);
    this.cam.bounds = { x0: l.x, x1: r.x, y0: t.y, y1: b.y };
    const wb = { x0: toWorld(T_MIN, T_MAX).x, x1: toWorld(T_MAX, T_MIN).x, y0: toWorld(T_MIN, T_MIN).y, y1: toWorld(T_MAX, T_MAX).y };
    this.worldBounds = wb;
    this.state = null;
    this.townKey = null;
    this.team = '#c0392b';
    this.placing = null;
    this.hoverTile = null;
    this.hoverW = null;
    this.selected = null;
    this.walkers = [];
    this.movers = new Movers(); // stappen en richting van losse figuren (gevechten, dieren)
    this.squads = new Map(); // groepen in het veld: hoe hun figuren lopen (motion.js)
    this.homeGuard = []; // soldaten thuis
    this.life = new Wildlife(this); // vogels, eenden, schapen, hazen, vlinders, blaadjes (wildlife.js)
    this.lifeNew = true;
    this.treeSprites = []; // getekende (2D) bomen: pas gemaakt als de 3D-boom (nog) niet klaar is, zie treeSpr()
    this.particles = new FX.Particles();
    this.clouds = new FX.Clouds({ x0: wb.x0 - 200, x1: wb.x1, y0: wb.y0 - 100, y1: wb.y1 - 200 }, FX.LOW_POWER ? 4 : 7);
    // rustige stad (knop in het scherm, per toestel): geen dorpelingen, soldaten, dieren, vlinders, eendjes, rook,
    // draaiende wieken of wapperende vlaggen. Vondsten, groepen in je gebied, gevechten en overvallen blijven gewoon.
    this.calm = false; this.yardTurns = new Map(); // gebouw -> hoe zijn figuren op het erf gedraaid staan (yard.js)
    this.prevLevels = null;
    this.fireworks = [];
    this.emitT = 0;
    this.light = FX.daylight();
    this.now = Date.now();
    this.onSelect = null;
    this.onPlace = null;
    this.onCancelPlace = null;
    this.onCelebrate = null;
    this.onHarvest = null; // (vondst, gekozen dorpeling) => void
    this.onHarvested = null; // (vondst) => void
    this.onFieldOrder = null; // ({ action, id, spec, from, to, target }) => void
    this.onSelChange = null; // (selectie | null) => void
    this.sel = null; // { type: 'walker' | 'soldier' | 'group', ... }
    this.orderMark = null;
    this.pendingFrom = null;
    this.harvestFrom = new Map();
    this.prevHarvests = null;
    this.nodeSheep = new Map();
    this.speed = 1; // spelsnelheid (main.js zet ze): voor de opbrengst van wilde bronnen
    this.resImg = {};
    for (const r of RES) { const img = new Image(); img.src = ICON[r]; this.resImg[r] = img; }
    this.mist = new Mist(FX.LOW_POWER); // nevel over wat je niet ziet en aan de rand van de kaart
    this.fogAt = 0;
    this.groundComp = null; // grond + boomschaduwen als één laag
    // bewaarde tekeningen leeg (gsm lang op de achtergrond, zie canvasloss.js): bij het volgende beeld alles opnieuw
    this.gfxLost = false;
    this.offs = [CL.onLost(() => { this.gfxLost = true; }), CL.addProbe(() => this.gfxBlank())];
    this.frameAvg = 0;
    this.frameN = 0;
    this.explored = null;
    this.visibleArr = null;
    this.treeKey = '';
    this.visTrees = [];
    this.stumps = [];
    this.cam.onClick = (sx, sy, e) => this.click(sx, sy, e, false);
    this.cam.onHover = (sx, sy) => {
      this.hoverTile = sx < 0 ? null : this.screenGrid(sx, sy);
      this.hoverW = sx < 0 ? null : this.cam.screenToWorld(sx, sy);
      if (this.moveB && !this.moveB.dragging && sx >= 0) { this.moveB.gdx = 0; this.moveB.gdy = 0; this.updateMove(sx, sy); }
      this.updateCursor();
    };
    this.cam.onLongPress = (sx, sy) => this.longPress(sx, sy);
    this.cam.onHoldDrag = (ph, sx, sy) => this.holdDrag(ph, sx, sy);
    this.cam.onGrab = (sx, sy) => this.grabMove(sx, sy);
    this.cam.onRightClick = (sx, sy) => {
      if (this.moveB) { this.cancelMove(); return; }
      if (this.placing) { if (this.onCancelPlace) this.onCancelPlace(); return; }
      if (this.sel) this.click(sx, sy, null, true);
    };
  }

  screenGrid(sx, sy) {
    const w = this.cam.screenToWorld(sx, sy);
    return toGrid(w.x, w.y);
  }

  setTown(id, color) {
    this.team = color;
    if (this.townKey === id) return;
    this.townKey = id;
    this.seed = id * 7919 + 13;
    this.terr = territory(id);
    this.prevLevels = null;
    this.treeKey = '';
    this.bakeGround();
  }

  setState(state) {
    this.state = state;
    if (this.terr && this.ground && S3.lookCiv(state && state.civ) !== this.groundCiv) { this.bakeGround(); this.dress = null; } // ander volk (of ander seizoen): andere grond
    if (state.terr && this.terr && state.terr.seed !== this.terr.seed) { this.terr = territory(state.terr.seed); this.bakeGround(); }
    this.refreshTrees();
    this.trackHarvests();
    this.syncWalkers();
    this.detectUpgrades();
    this.fogAt = 0;
    if (this.sel && (this.sel.type === 'group' || this.sel.type === 'unit') && !(state.field || []).some((g) => g.id === this.sel.id)) this.setSel(null);
    if (this.sel && this.sel.type === 'unit') {
      const g = state.field.find((x) => x.id === this.sel.id);
      if (!g.units[this.sel.kind]) this.setSel(null);
    }
    if (this.sel && (this.sel.type === 'kind' || this.sel.type === 'army')) this.refreshMultiSel();
    if (this.sel && this.sel.type === 'groups') {
      const ids = this.sel.ids.filter((id) => (state.field || []).some((g) => g.id === id));
      if (!ids.length) this.setSel(null); else this.sel.ids = ids;
    }
  }

  // ---------- selectie ----------

  setSel(sel) {
    this.sel = sel;
    if (sel) { this.selected = null; this.selWall = null; }
    if (this.onSelChange) this.onSelChange(sel);
  }

  clearSel() {
    this.setSel(null);
  }

  selGroup() {
    if (!this.sel || (this.sel.type !== 'group' && this.sel.type !== 'unit') || !this.state) return null;
    return (this.state.field || []).find((g) => g.id === this.sel.id) || null;
  }

  // kan de selectie bomen kappen of bronnen ontginnen? (enkel dorpelingen)
  selIsVillager() {
    if (!this.sel) return false;
    if (this.sel.type === 'walker' || this.sel.type === 'villagers') return true;
    if (this.sel.type === 'groups' || this.sel.type === 'kind' || this.sel.type === 'unit') return this.sel.kind === 'villager';
    if (this.sel.type === 'army') return false;
    const g = this.selGroup();
    return !!(g && isVillagerGroup(g));
  }

  // ---------- bomen (wijken bij een nieuw tijdperk of als je ze kapt) ----------

  refreshTrees() {
    const s = this.state;
    if (!s || !this.terr) return;
    const k = buildRing(s);
    const cl = s.terr ? s.terr.cl : [];
    const lc = S3.lookCiv(s.civ); // bomen van het volk (enkel in een seizoen met eigen uitzicht per volk)
    const key = `${k}|${cl.length}|${s.buildings.length}|${(s.terr && s.terr.lots || []).length}|${lc}`;
    if (key === this.treeKey) return;
    this.treeKey = key;
    const set = clearedSet(s);
    this.visTrees = this.terr.trees.filter((t) => !isBuildable(s, t.i, t.j, set));
    // boomsoort: naaldbossen en loofbossen in grote vlekken, hier en daar een herfstboom
    const sd = this.seed;
    for (const t of this.visTrees) {
      if (t.kind !== undefined && t.kindSeed === sd && t.kindCiv === lc) continue;
      const zone = fbm(t.i / 9, t.j / 9, sd + 301, 2);
      const h = hashInt(t.i, t.j, sd + 302);
      const forest = this.terr.tiles[tileIndex(t.i, t.j)] === TILE.FOREST;
      const clump = forest && hashInt(t.i, t.j, sd + 304) < 0.55;
      // elk volk zijn eigen bomen (kersen en dennen, palmen, olijven, ...): enkel het uitzicht, het bos blijft bos
      const ct = NAT.CIV_TREES[lc];
      const CL = ct ? ct.clump : NAT.CLUMP; const LF = ct ? ct.leafy : NAT.LEAFY; const CO = ct ? ct.conifer : NAT.CONIFERS; const AU = ct ? ct.autumn : NAT.AUTUMN;
      const wet = ct && ct.shore && h < 0.8 && [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => inTerr(t.i + a, t.j + b) && this.terr.tiles[tileIndex(t.i + a, t.j + b)] === TILE.WATER);
      const list = wet ? ct.shore : clump ? (zone < 0.42 ? CL.conifer : zone > 0.56 ? CL.leafy : CL.mixed)
        : h < 0.06 ? AU : zone < 0.42 ? (h < 0.8 ? CO : LF) : zone > 0.56 ? (h < 0.85 ? LF : CO) : (h < 0.5 ? LF : CO);
      t.kind = list[Math.floor(hashInt(t.j, t.i, sd + 303) * list.length)];
      t.kindSeed = sd; t.kindCiv = lc;
    }
    const mid = N / 2;
    this.forestEdge = [...this.visTrees].sort((a, b) => Math.hypot(a.gx - mid, a.gy - mid) - Math.hypot(b.gx - mid, b.gy - mid)).slice(0, 12);
    const occ = new Set();
    for (const b of s.buildings) {
      if (!isPlaced(b)) continue;
      const sz = BUILDINGS[b.type].size;
      for (let dx = 0; dx < sz; dx++) for (let dy = 0; dy < sz; dy++) occ.add(`${b.x + dx},${b.y + dy}`);
    }
    this.stumps = cl.map((idx) => tileOf(idx)).filter((p) => ringOf(p.i, p.j) > k && !occ.has(`${p.i},${p.j}`))
      .map((p) => ({ gx: p.i + 0.5, gy: p.j + 0.55 }));
  }

  trackHarvests() {
    const s = this.state;
    const hs = s.harvests || [];
    const prev = this.prevHarvests;
    const door = tcDoor();
    for (const hv of hs) {
      if (prev && prev.has(hv.id)) continue;
      const from = this.pendingFrom && this.pendingFrom.node === hv.node ? this.pendingFrom : null;
      if (from && from.walker) this.walkers = this.walkers.filter((w) => w !== from.walker);
      this.harvestFrom.set(hv.id, from ? { gx: from.gx, gy: from.gy } : { gx: door.gx, gy: door.gy });
      if (from) this.pendingFrom = null;
    }
    if (prev) {
      for (const [id, info] of prev) {
        if (hs.some((h) => h.id === id)) continue;
        this.harvestFrom.delete(id);
        if (!info.node || (s.nodes || []).some((n) => n.id === info.node.id)) continue;
        const p = toWorld(door.gx, door.gy);
        this.particles.sparkle(p.x, p.y - 10, 16);
        this.particles.text(p.x, p.y - 34, `+${info.node.amount} ${RES_NAMES[info.node.res].toLowerCase()}`);
        if (this.onHarvested) this.onHarvested(info.node);
      }
    }
    this.prevHarvests = new Map(hs.map((hv) => [hv.id, { hv, node: (s.nodes || []).find((n) => n.id === hv.node) }]));
  }

  // feest als een gebouw klaar is of een nieuw tijdperk begint
  detectUpgrades() {
    const now = new Map(this.state.buildings.map((b) => [b.id, b.level]));
    if (this.prevLevels) {
      for (const b of this.state.buildings) {
        const before = this.prevLevels.get(b.id) ?? 0;
        if (b.level <= before) continue;
        const size = BUILDINGS[b.type].size || 1;
        const c = isPlaced(b) ? toWorld(b.x + size / 2, b.y + size / 2) : toWorld(N / 2, N);
        if (b.type === 'tc') {
          this.particles.confetti(c.x, c.y - 70, 90);
          for (let i = 0; i < 7; i++) this.fireworks.push({ at: performance.now() + i * 420, x: c.x + (Math.random() - 0.5) * 220, y: c.y - 140 - Math.random() * 90 });
          this.particles.text(c.x, c.y - 120, 'Nieuw tijdperk!', '#ffe28a');
        } else {
          this.particles.sparkle(c.x, c.y - 30, 30);
          this.particles.text(c.x, c.y - 60, b.level === 1 ? 'Klaar!' : `Niveau ${b.level}!`);
        }
        if (this.onCelebrate) this.onCelebrate(b);
      }
    }
    this.prevLevels = now;
  }

  // ---------- verloren tekeningen (zie canvasloss.js) ----------

  // Is een bewaard stuk dat vol hoort te zijn nu leeg? Het midden van de grond (het plein) is altijd gekleurd, de
  // bodemkleur en de texturen overal. Niet nog eens melden zolang het opnieuw maken nog moet gebeuren.
  gfxBlank() {
    if (this.gfxLost || !this.ground) return false;
    const o = this.groundOrigin;
    const c = toWorld(T_MIN + T_W / 2, T_MIN + T_W / 2);
    const x = (c.x - o.x) * BAKE; const y = (c.y - o.y) * BAKE;
    const L = this.groundComp;
    return CL.blank(this.ground.cv, x, y) || (L && CL.blank(L.cv, x, y))
      || CL.blank(this.groundBase, 1, 1) || (this.tex && CL.blank(this.tex.grass, 1, 1));
  }

  // alles wat deze weergave als afbeelding bewaart opnieuw maken: grond (bodem, meren, texturen), aankleding, de laag met
  // boomschaduwen, scherpe grondstukken, getekende bomen, muurstukken en poorten, en de mist
  renewGfx() {
    this.gfxLost = false;
    this.tex = null;
    this.treeSprites = [];
    this.gateSprites = null;
    this.wallSprites = null;
    this.dress = null;
    this.dressState = null;
    this.groundComp = null;
    this.mist.lost();
    this.fogAt = 0;
    if (this.hdg) this.hdg.clear();
    if (this.terr) this.bakeGround();
  }

  // Deze weergave is niet meer nodig (het dorp dat je bezocht, visit.js): afmelden en het geheugen van de grote canvassen meteen
  // vrijgeven. Vooral een iPhone geeft dat anders pas veel later terug.
  dispose() {
    for (const off of this.offs) off();
    if (this.hdg) this.hdg.clear();
    const g = this.ground; const L = this.groundComp; const d = this.dress;
    for (const cv of [this.canvas, g && g.cv, this.groundBase, L && L.cv, d && d.cv]) if (cv) cv.width = cv.height = 0;
    this.state = this.ground = this.groundComp = this.groundBase = this.dress = this.dressState = null;
  }

  // ---------- grond en decor (één keer per stad) ----------

  bakeGround() {
    const sd = this.seed;
    const terr = this.terr;
    this.groundCiv = S3.lookCiv(this.state && this.state.civ); // enkel in een seizoen met eigen uitzicht per volk
    const GP = GROUND_PAL[this.groundCiv] || GROUND_PAL.none;
    const ownGrass = GP.own || GP.tex !== 'grass'; this.lotus = !!GP.lotus;
    const W = T_W * A.TW; const H = T_W * A.TH + 20;
    const origin = toWorld(T_MIN, T_MIN); // bovenste hoek
    this.groundOrigin = { x: origin.x - W / 2, y: origin.y };
    const ISO = [A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0];
    const mid = N / 2;
    // naadloze texturen (één keer per sessie)
    if (!this.tex) {
      const ts = FX.LOW_POWER ? 128 : 256;
      this.tex = { grass: NAT.groundTexture('grass', ts), forest: NAT.groundTexture('forest', ts), dirt: NAT.groundTexture('dirt', ts), water: NAT.groundTexture('water', ts) };
    }
    this.pond = terr.pond;
    this.near = terr.near;
    this.pasture = terr.pasture;
    const pd = this.pond;
    const inPond = (x, y) => Math.hypot(x - pd.x, (y - pd.y) / 0.8) < pd.r + 0.6;

    // ---------- voorbereiden (één keer per stad): alles wat de tekenfunctie nodig heeft ----------
    const lakes = [];
    for (let j = T_MIN; j < T_MAX; j++) {
      for (let i = T_MIN; i < T_MAX; i++) {
        if (terr.tiles[tileIndex(i, j)] !== TILE.WATER) continue;
        lakes.push([i + 0.5, j + 0.5]);
      }
    }
    // een weg door het water ligt op een dijk: het bewegende water (golven, rimpels) stopt aan de keien. Hoogte van het oeverveld daar:
    // 0,42 (de waterlijn) aan de voet van de dijk, en verder ervan af geen grens meer
    const dike = (gx, gy) => {
      const a = Math.abs(gx - mid); const b = Math.abs(gy - mid); const w = this.wild ? this.wild.roads : null;
      const on = (k) => !w || w.includes(k); // 0-3 = +y, -y, +x, -x
      const d = Math.min(on(gy > mid ? 0 : 1) ? a : 9, on(gx > mid ? 2 : 3) ? b : 9);
      return 0.42 + (d - 0.66) * 1.3;
    };
    const lakeImg = lakes.length ? lakeField(lakes, sd, FX.LOW_POWER ? 10 : 14, dike) : null;
    this.lakeComps = lakeImg ? lakeImg.comps : [];
    const tileAt = (i, j) => (i < T_MIN || j < T_MIN || i >= T_MAX || j >= T_MAX ? -1 : terr.tiles[tileIndex(i, j)]);
    const forestD = new Float32Array(T_W * T_W);
    for (let j = T_MIN; j < T_MAX; j++) {
      for (let i = T_MIN; i < T_MAX; i++) {
        let n = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const t = tileAt(i + di, j + dj); n += t === TILE.FOREST ? 1 : t === -1 ? 0.6 : 0; }
        forestD[tileIndex(i, j)] = n / 9;
      }
    }
    const fAt = (gx, gy) => {
      const x = Math.min(T_MAX - 1.001, Math.max(T_MIN, gx - 0.5)); const y = Math.min(T_MAX - 1.001, Math.max(T_MIN, gy - 0.5));
      const i = Math.floor(x); const j = Math.floor(y); const fx = x - i; const fy = y - j;
      const v = (a, b) => forestD[tileIndex(Math.min(T_MAX - 1, a), Math.min(T_MAX - 1, b))];
      return (v(i, j) * (1 - fx) + v(i + 1, j) * fx) * (1 - fy) + (v(i, j + 1) * (1 - fx) + v(i + 1, j + 1) * fx) * fy;
    };
    // bodemkleur: zachte overgangen (geen zichtbare tegels), donkere bosgrond, droge plekjes in de wei
    const base = document.createElement('canvas');
    {
      const RS = FX.LOW_POWER ? 3 : 4;
      const NW = T_W * RS;
      base.width = NW; base.height = NW;
      const bc = base.getContext('2d');
      const img = bc.createImageData(NW, NW);
      const px = img.data;
      const { C0, C1, DRY, OUT, FOR, MOSS, SAND, LUSH, SUN, COOL } = GP;
      const lerp = (c, d, t) => { c[0] += (d[0] - c[0]) * t; c[1] += (d[1] - c[1]) * t; c[2] += (d[2] - c[2]) * t; };
      const c = [0, 0, 0];
      // zacht glooiend land: hoogte uit ruis, belicht van linksboven (de kant die naar -i kijkt krijgt licht)
      const HN = NW + 2;
      const HG = new Float32Array(HN * HN);
      for (let v = 0; v < HN; v++) for (let u = 0; u < HN; u++) {
        const gx = T_MIN + (u - 0.5) / RS; const gy = T_MIN + (v - 0.5) / RS;
        HG[v * HN + u] = fbm(gx / 5.5, gy / 5.5, sd + 701, 3) + fbm(gx / 2, gy / 2, sd + 702, 2) * 0.3;
      }
      for (let v = 0; v < NW; v++) {
        for (let u = 0; u < NW; u++) {
          const gx = T_MIN + (u + 0.5) / RS; const gy = T_MIN + (v + 0.5) / RS;
          const n1 = fbm(gx / 7, gy / 7, sd + 11, 3); const n2 = fbm(gx / 2.3, gy / 2.3, sd + 12, 2); const n3 = fbm(gx / 4.5 + 9, gy / 4.5, sd + 13, 2);
          c[0] = C0[0]; c[1] = C0[1]; c[2] = C0[2];
          lerp(c, C1, Math.min(1, Math.max(0, (n1 - 0.3) * 2.2 + (n2 - 0.5) * 0.6)));
          if (n3 > 0.58) lerp(c, DRY, Math.min(0.5, (n3 - 0.58) * 2.4));
          const i = Math.floor(gx); const j = Math.floor(gy);
          lerp(c, OUT, Math.min(0.3, ringOf(i, j) / 45));
          const f = fAt(gx, gy);
          if (f > 0) { lerp(c, FOR, Math.min(0.78, f * 0.9)); lerp(c, MOSS, f * n2 * 0.4); }
          const t = terr.tiles[tileIndex(i, j)];
          if (t === TILE.SAND || t === TILE.WATER) lerp(c, SAND, 0.4);
          // sappige, donkerder plekken gras
          const n4 = fbm(gx / 3.1 + 20, gy / 3.1, sd + 14, 2);
          if (n4 > 0.56 && f < 0.5) lerp(c, LUSH, Math.min(0.42, (n4 - 0.56) * 2.2));
          // reliëf: helling naar het licht, iets vlakker in de stad
          const hc = HG[(v + 1) * HN + u + 1];
          const hu = (HG[(v + 1) * HN + u + 2] - HG[(v + 1) * HN + u]) * RS * 0.5;
          const hv = (HG[(v + 2) * HN + u + 1] - HG[v * HN + u + 1]) * RS * 0.5;
          const flat = Math.min(1, 0.3 + ringOf(i, j) / 7);
          const sh = Math.max(-0.2, Math.min(0.2, (hu * 1.5 - hv * 0.9) * flat)); // zon van links (-x, +y), zoals de 3D-beelden
          if (sh > 0) lerp(c, SUN, sh * 1.3); else lerp(c, COOL, -sh * 1.1);
          let lv = 1 + sh * 0.6 - (hc < 0.42 ? (0.42 - hc) * 0.3 * flat : 0);
          if (GP.ripple) lv *= 1 + 0.045 * Math.sin((gx * 0.8 + gy * 1.6) * 5.2 + fbm(gx / 3, gy / 3, sd + 715, 2) * 7) * flat; // duinribbels
          const o = (v * NW + u) * 4;
          px[o] = c[0] * lv; px[o + 1] = c[1] * lv; px[o + 2] = c[2] * lv; px[o + 3] = 255;
        }
      }
      bc.putImageData(img, 0, 0);
    }
    // Slagveld in het wild (roverskamp, open veld: siegeview.js zet this.wild): geen stadsplein en geen kruispunt, enkel de weg
    // waarlangs het leger komt (wild.roads = nummers in deze lijst). In een kamp is de aarde rond de hutten platgetrapt.
    const wild = this.wild || null;
    const allRoads = [[mid, mid, mid, T_MAX], [mid, mid, mid, T_MIN], [mid, mid, T_MAX, mid], [mid, mid, T_MIN, mid]];
    const roads = wild ? wild.roads.map((k) => allRoads[k]) : allRoads;
    const onRoad = (i, j) => (wild ? roads.some(([, , x1, y1]) => (x1 === mid ? Math.abs(i - mid) < 0.62 && (j - mid) * (y1 - mid) > -0.62 : Math.abs(j - mid) < 0.62 && (i - mid) * (x1 - mid) > -0.62))
      : Math.abs(i - mid) < 0.62 || Math.abs(j - mid) < 0.62);
    const bare = wild ? (wild.camp ? 2.3 : 0) : 3.4; // zo ver rond het midden groeit er niets
    const okGround = (i, j) => {
      const t = terr.tiles[tileIndex(Math.floor(i), Math.floor(j))];
      return t !== TILE.WATER && t !== TILE.SAND && !inPond(i, j) && Math.hypot(i - mid, j - mid) > bare && !onRoad(i, j);
    };
    const meadows = FX.LOW_POWER ? 45 : 90;
    this.flowerSpots = [];
    for (let k = 0; k < meadows; k++) {
      const ci = T_MIN + hashInt(k, 71, sd) * T_W; const cj = T_MIN + hashInt(k, 72, sd) * T_W;
      if (!okGround(ci, cj) || fAt(ci, cj) > 0.35) continue;
      if (ringOf(Math.floor(ci), Math.floor(cj)) <= 6) this.flowerSpots.push(toWorld(ci, cj));
    }
    this.lilies = [];
    for (let k = 0; k < 7; k++) {
      const a = hashInt(k, 41, sd) * Math.PI * 2; const rr = pd.r * (0.35 + hashInt(k, 42, sd) * 0.5);
      this.lilies.push({ gx: pd.x + Math.cos(a) * rr, gy: pd.y + Math.sin(a) * rr * 0.8, f: k % 3 === 0 });
    }
    // kasseien op het plein: in kringen rond het midden, met een sierring van donkere stenen
    const plaza = [];
    if (!wild) {
      const SP = 0.14;
      const PAL = [[186, 174, 148], [204, 193, 168], [170, 162, 144], [195, 181, 151], [178, 170, 158], [210, 200, 178]];
      for (let k = 0; ; k++) {
        const r = 0.16 + k * SP;
        if (r > 3.22) break;
        const n = Math.max(5, Math.round((Math.PI * 2 * r) / 0.16));
        const off = hashInt(k, 5, sd + 501) * Math.PI * 2;
        const band = k % 7 === 4 || k === 1;
        for (let q = 0; q < n; q++) {
          const id = k * 131 + q;
          const h = hashInt(id, 7, sd + 502);
          if (r > 2.45 && h < (r - 2.45) * 1.05) continue; // rafelige rand: buiten het plein zand
          const a0 = off + (q / n) * Math.PI * 2; const a1 = off + ((q + 1) / n) * Math.PI * 2;
          const ga = (a1 - a0) * 0.045; const gr = 0.011;
          const ri = Math.max(0.02, r - SP / 2 + gr); const ro = r + SP / 2 - gr;
          const jit = (u) => (hashInt(id, u, sd + 503) - 0.5) * 0.016;
          const P = [];
          let cx = 0; let cy = 0;
          [[ri, a0 + ga], [ri, a1 - ga], [ro, a1 - ga], [ro, a0 + ga]].forEach(([rr, aa], c) => {
            const w = toWorld(mid + Math.cos(aa) * rr + jit(c * 2), mid + Math.sin(aa) * rr + jit(c * 2 + 1));
            P.push(w.x, w.y); cx += w.x / 4; cy += w.y / 4;
          });
          const v = hashInt(id, 9, sd + 504);
          let col = PAL[Math.floor(hashInt(id, 11, sd + 505) * PAL.length)];
          if (band) col = v < 0.5 ? [150, 132, 112] : [166, 128, 104];
          const b = 0.92 + v * 0.14;
          plaza.push({ P, col: [col[0] * b, col[1] * b, col[2] * b], cx, cy });
        }
      }
      plaza.sort((a, b) => a.cy - b.cy);
    }
    // riet langs de oevers: rietkragen (Babylon), met hier en daar een open stuk oever, of een paar losse stengels
    this.reeds = [];
    for (const [x, y] of lakes) {
      const i = Math.floor(x); const j = Math.floor(y); const h = hashInt(i, j, sd + 111);
      const dry = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => tileAt(i + dx, j + dy) !== TILE.WATER);
      if (!dry.length) continue;
      if (GP.reeds && h < 0.72) {
        for (const [q, [dx, dy]] of dry.entries()) for (const o of [-0.28, 0.24]) {
          const r = hashInt(i * 3 + q, j * 5 + (o > 0 ? 1 : 0), sd + 112); if (r > 0.8) continue;
          const gx = x + dx * 0.6 + dy * (o + (r - 0.4) * 0.3); const gy = y + dy * 0.6 + dx * (o + (r - 0.4) * 0.3); if (Math.abs(gx - mid) < 0.85 || Math.abs(gy - mid) < 0.85) continue; // niet op de dijk van een weg
          const p = toWorld(gx, gy); this.reeds.push({ x: p.x, y: p.y, s: 0.8 + r * 0.45, h: r / 0.8, bed: true });
        }
      } else if (h < 0.55) {
        const [dx, dy] = dry[Math.floor(h * 10) % dry.length]; const p = toWorld(x + dx * 0.62, y + dy * 0.62);
        this.reeds.push({ x: p.x, y: p.y, s: 0.8 + h * 0.5, h: h / 0.55, bed: false });
      }
    }
    this.reeds.sort((a, b) => a.y - b.y);
    // korrels en grasplukjes: plaatsen één keer uitrekenen (elk stuk overloopt dan enkel een lijst)
    const grains = [[], [], []];
    {
      const n = FX.LOW_POWER ? 9000 : 22000;
      for (let k = 0; k < n; k++) {
        const i = T_MIN + hashInt(k, 61, sd) * T_W; const j = T_MIN + hashInt(k, 62, sd) * T_W;
        if (terr.tiles[tileIndex(Math.floor(i), Math.floor(j))] === TILE.WATER) continue;
        const p = toWorld(i, j);
        grains[k % 3].push(p.x, p.y);
      }
    }
    const tuftList = [];
    const tuftHD = [];
    for (let k = 0; k < (FX.LOW_POWER ? 4200 : 9500) * GP.tufts; k++) {
      const i = T_MIN + hashInt(k, 3, sd) * T_W; const j = T_MIN + hashInt(k, 4, sd) * T_W;
      if (!okGround(i, j)) continue;
      const r = hashInt(k, 5, sd);
      const p = toWorld(i, j);
      const dark = fAt(i, j) > 0.45 || r < 0.45;
      tuftList.push({ x: p.x, y: p.y, s: 0.75 + r * 0.55, col: ownGrass ? (dark ? GP.tuftC[0] : GP.tuftC[3]) + '9e' : dark ? 'rgba(40,88,22,0.62)' : 'rgba(150,200,92,0.62)', tip: r > 0.82 ? 'rgba(232,240,170,0.7)' : null });
      tuftHD.push({ x: p.x, y: p.y, s: (0.75 + r * 0.55) * 0.95, d: dark ? GP.tuftC[0] : GP.tuftC[2], l: dark ? GP.tuftC[1] : GP.tuftC[3], h: hashInt(k, 6, sd) });
    }
    // wilde bloemen in groepjes (kleur per plek) en stenen met mos, buiten de bouwgrond
    const WILD = GP.wild || ['#ffffff', '#f6e05a', '#c9a2f0', '#f2a0c0', '#9ec2f5', '#ffd27a', '#ffffff'];
    const wildFlowers = [];
    for (let k = 0; k < (FX.LOW_POWER ? 5000 : 10000) * GP.flowers; k++) {
      const i = T_MIN + hashInt(k, 731, sd) * T_W; const j = T_MIN + hashInt(k, 732, sd) * T_W;
      if (ringOf(Math.floor(i), Math.floor(j)) === 0 || !okGround(i, j) || fAt(i, j) > 0.4) continue;
      const m = fbm(i / 3.5, j / 3.5, sd + 733, 2);
      if (hashInt(k, 734, sd) > (m - 0.34) * 2.6) continue;
      const p = toWorld(i, j);
      const cl = Math.floor(fbm(i / 2.2, j / 2.2, sd + 735, 1) * 11) % WILD.length;
      wildFlowers.push({ x: p.x, y: p.y, col: WILD[cl], h: hashInt(k, 736, sd), s: 0.85 + hashInt(k, 737, sd) * 0.5 });
    }
    // extra fijne grasplukjes, enkel van dichtbij (dicht, sappig gras)
    const fineClumps = [];
    for (let k = 0; k < (FX.LOW_POWER ? 7000 : 14000) * GP.clumps; k++) {
      const i = T_MIN + hashInt(k, 751, sd) * T_W; const j = T_MIN + hashInt(k, 752, sd) * T_W;
      if (!okGround(i, j)) continue;
      const p = toWorld(i, j);
      const f = fAt(i, j); const h = hashInt(k, 753, sd);
      const pal = ownGrass ? (h < 0.5 ? [GP.tuftC[0], GP.tuftC[1]] : [GP.tuftC[2], GP.tuftC[3]])
        : f > 0.45 ? ['#2f4f22', '#587a36'] : h < 0.5 ? ['#4a712e', '#84a54e'] : h < 0.85 ? ['#5c8036', '#9db75f'] : ['#7f883c', '#c6c582'];
      fineClumps.push({ x: p.x, y: p.y, s: 0.55 + hashInt(k, 754, sd) * 0.35, d: pal[0], l: pal[1], h });
    }
    const rockList = [];
    for (let k = 0; k < (FX.LOW_POWER ? 150 : 300); k++) {
      const i = T_MIN + hashInt(k, 741, sd) * T_W; const j = T_MIN + hashInt(k, 742, sd) * T_W;
      if (ringOf(Math.floor(i), Math.floor(j)) <= 3 || !okGround(i, j)) continue;
      const p = toWorld(i, j);
      const h = hashInt(k, 743, sd);
      rockList.push({ x: p.x, y: p.y, r: 1.3 + h * h * 2.8, h: hashInt(k, 744, sd), moss: fAt(i, j) > 0.2 || h < 0.6 });
    }
    const FLOWERS = GP.beds || ['#f4e04d', '#ffffff', '#e86f9a', '#b48cf0', '#ff9f43', '#f2f2f2', '#7fb0f0'];
    const LEAVES = ['rgba(150,95,35,0.55)', 'rgba(190,130,45,0.5)', 'rgba(95,85,35,0.5)', 'rgba(120,60,30,0.45)'];

    // ---------- tekenen: g staat in wereldcoördinaten (schaal S), R = het stuk dat getekend moet worden ----------
    // S = 0: de gebakken grond op lage resolutie (zonder de fijne texturen).
    this.paintGround = (g, R, S = 0) => {
      const WM = g.getTransform();
      const vis = (x, y, m) => x > R.x0 - m && x < R.x1 + m && y > R.y0 - m && y < R.y1 + m;
      const gvis = (gx, gy, m) => { const p = toWorld(gx, gy); return vis(p.x, p.y, m); };
      // textuur over een vorm leggen; de vorm wordt in tegelruimte opgebouwd, de textuur ligt in wereldpixels
      const texture = (kind, alpha, shape) => {
        g.save();
        g.setTransform(WM); g.transform(...ISO);
        g.beginPath(); shape();
        g.setTransform(WM);
        g.globalCompositeOperation = 'overlay'; g.globalAlpha = S ? alpha * 0.7 : alpha;
        g.fillStyle = g.createPattern(this.tex[kind], 'repeat');
        g.fill('nonzero');
        if (S) for (const [pat, a] of GH.hdPatterns(g, kind, S)) { g.globalAlpha = a; g.fillStyle = pat; g.fill('nonzero'); }
        g.restore();
      };
      const ell = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
      g.save();
      g.transform(...ISO);
      g.imageSmoothingEnabled = true;
      if (S) g.imageSmoothingQuality = 'high';
      g.drawImage(base, T_MIN, T_MIN, T_W, T_W);
      g.restore();
      texture(GP.tex, GP.tex === 'grass' ? 0.62 : 0.45, () => g.rect(T_MIN, T_MIN, T_W, T_W));
      texture('forest', 0.75, () => {
        for (let j = T_MIN; j < T_MAX; j++) {
          for (let i = T_MIN; i < T_MAX; i++) {
            if (forestD[tileIndex(i, j)] < 0.45 || !gvis(i + 0.5, j + 0.5, 70)) continue;
            g.moveTo(i + 0.5 + 0.9, j + 0.5); g.arc(i + 0.5, j + 0.5, 0.9, 0, Math.PI * 2);
          }
        }
      });
      // fijne korrel in het gras (anders oogt de grond te glad)
      // per kleur één pad (duizenden korreltjes: één fill i.p.v. duizenden; ze overlappen amper)
      ['rgba(25,55,12,0.16)', 'rgba(255,255,205,0.10)', 'rgba(70,100,25,0.14)'].forEach((col, c) => {
        g.fillStyle = col;
        const L = grains[c];
        g.beginPath();
        for (let k = 0; k < L.length; k += 2) {
          const x = L[k]; const y = L[k + 1];
          if (x < R.x0 - 3 || x > R.x1 + 3 || y < R.y0 - 3 || y > R.y1 + 3) continue;
          if (S) { g.moveTo(x + 1.85, y + 0.45); g.ellipse(x + 0.9, y + 0.45, 0.95, 0.5, 0, 0, Math.PI * 2); } else g.rect(x, y, 1.8, 0.9);
        }
        g.fill();
      });
      // grote, zachte kleurvlekken voor een natuurlijke look
      for (let k = 0; k < 140; k++) {
        const i = T_MIN + hashInt(k, 21, sd) * T_W; const j = T_MIN + hashInt(k, 22, sd) * T_W;
        const p = toWorld(i, j);
        const r = 30 + hashInt(k, 23, sd) * 80;
        if (!vis(p.x, p.y, r)) continue;
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        const light = k % 2 === 0;
        gr.addColorStop(0, light ? GP.spots[0] : GP.spots[1]);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2); g.fill();
      }

      // in grid-ruimte tekenen (cirkels worden isometrische ellipsen)
      g.save();
      g.transform(...ISO);
      if (lakeImg && !S) g.drawImage(...lakeImg.img);
      if (lakeImg && S) { g.restore(); lakeHD(g, lakeImg); g.save(); g.transform(...ISO); }
      g.lineCap = 'round';
      for (const [w, col] of [[1.3, 'rgba(95,80,40,0.22)'], [0.98, '#a88a58'], [0.8, '#bfa06b'], [0.36, 'rgba(226,206,160,0.35)']]) {
        g.strokeStyle = col; g.lineWidth = w;
        for (const [x0, y0, x1, y1] of roads) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      }
      // karrensporen, licht golvend, met een grasstrookje ertussen buiten de stad
      for (const [x0, y0, x1, y1] of roads) {
        const vx = y1 - y0 ? 1 : 0; const vy = x1 - x0 ? 1 : 0;
        const len = Math.hypot(x1 - x0, y1 - y0);
        for (const [o, col, w] of [[-0.19, 'rgba(105,78,42,0.42)', 0.075], [0.19, 'rgba(105,78,42,0.42)', 0.075], [0, 'rgba(105,150,55,0.22)', 0.1]]) {
          g.strokeStyle = col; g.lineWidth = w;
          g.beginPath();
          const t0 = wild ? (wild.camp ? 1.6 : 0) : o === 0 ? 4.5 : 3.2;
          for (let t = t0; t <= len; t += 0.25) {
            const wob = (fbm(t * 0.7, o * 9 + x1 * 0.1 + y1 * 0.13, sd + 40, 2) - 0.5) * 0.12;
            const x = x0 + ((x1 - x0) / len) * t + vx * (o + wob); const y = y0 + ((y1 - y0) / len) * t + vy * (o + wob);
            if (t <= t0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.stroke();
        }
      }
      if (!wild) {
        const grad = g.createRadialGradient(mid, mid, 0.5, mid, mid, 3.3);
        grad.addColorStop(0, '#c9b088'); grad.addColorStop(0.8, '#c2a674'); grad.addColorStop(1, 'rgba(194,166,116,0)');
        g.fillStyle = grad; g.beginPath(); g.arc(mid, mid, 3.3, 0, Math.PI * 2); g.fill();
      }
      texture('dirt', 0.8, () => {
        if (wild) { for (const [x0, y0, x1, y1] of roads) g.rect(Math.min(x0, x1) - (x0 === x1 ? 0.45 : 0), Math.min(y0, y1) - (y0 === y1 ? 0.45 : 0), Math.abs(x1 - x0) || 0.9, Math.abs(y1 - y0) || 0.9); return; }
        g.rect(mid - 0.45, T_MIN, 0.9, T_W); g.rect(T_MIN, mid - 0.45, T_W, 0.9);
        g.moveTo(mid + 3.3, mid); g.arc(mid, mid, 3.3, 0, Math.PI * 2);
      });
      g.setTransform(WM); g.transform(...ISO);
      // kale plekken rond bronnen, de wei en het kamp: een paar zachte vlekken door elkaar, geen ronde schijf
      const patch = (x, y, r, col, a) => {
        for (let q = 0; q < 6; q++) {
          const an = hashInt(q, Math.round(x * 7), sd + 161) * 6.283; const ds = q ? r * 0.55 * hashInt(q, Math.round(y * 7), sd + 162) : 0; const rr = r * (q ? 0.45 + hashInt(q, Math.round(x * 3 + y), sd + 163) * 0.4 : 0.95);
          const cx = x + Math.cos(an) * ds; const cy = y + Math.sin(an) * ds;
          const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
          gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(0.5, `rgba(${col},${a * 0.6})`); gr.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill();
        }
      };
      patch(this.near.stone.x, this.near.stone.y, 1.7, '142,134,114', 0.4); patch(this.near.gold.x, this.near.gold.y, 1.7, '146,116,70', 0.4);
      patch(this.pasture.x, this.pasture.y, 2.5, '160,180,96', 0.16);
      for (const d of terr.deposits) patch(d.x, d.y, 1.5, d.kind === 'food' ? '104,120,58' : d.kind === 'wood' ? '78,74,40' : '134,122,98', d.kind === 'food' ? 0.22 : 0.34);
      if (terr.camp) patch(terr.camp.x, terr.camp.y, 3, '122,98,64', 0.5);
      if (wild && wild.camp) { // platgetrapte aarde rond het vuur en de hutten
        patch(mid, mid, 4.4, '128,102,66', 0.42); patch(mid, mid, 2, '104,80,50', 0.45);
        for (const h of wild.camp) patch(h.i + 0.5, h.j + 0.5, 1.15, '112,88,56', 0.5);
      }
      // plein: voegen (donker zand) onder de kasseien, naar de rand toe zachter
      if (!wild && gvis(mid, mid, 230)) {
        const mo = g.createRadialGradient(mid, mid, 0, mid, mid, 3.25);
        mo.addColorStop(0, 'rgba(104,92,72,0.95)'); mo.addColorStop(0.74, 'rgba(110,96,74,0.92)'); mo.addColorStop(1, 'rgba(120,102,76,0)');
        g.fillStyle = mo; g.beginPath(); g.arc(mid, mid, 3.25, 0, Math.PI * 2); g.fill();
      }
      g.restore();

      // mos en grasjes in de voegen, dan de kasseien (van achter naar voor)
      if (!wild) for (let k = 0; k < 420; k++) {
        const a = hashInt(k, 601, sd) * Math.PI * 2; const r = 0.4 + Math.sqrt(hashInt(k, 602, sd)) * 2.8;
        const p = toWorld(mid + Math.cos(a) * r, mid + Math.sin(a) * r);
        if (!vis(p.x, p.y, 3)) continue;
        g.fillStyle = k % 3 ? 'rgba(88,118,48,0.55)' : 'rgba(120,150,60,0.5)';
        ell(p.x, p.y, 1.1, 0.55);
      }
      for (const st of plaza) if (vis(st.cx, st.cy, 9)) GH.stone(g, st.P, st.col, 1, 1);
      // rafelige wegranden: plukjes zand en gras die over de rand gaan
      for (const [x0, y0, x1, y1] of roads) {
        const vx = y1 - y0 ? 1 : 0; const vy = x1 - x0 ? 1 : 0;
        const len = Math.hypot(x1 - x0, y1 - y0);
        for (let t = wild ? (wild.camp ? 1.8 : 0) : 3.4; t < len; t += 0.17) {
          for (const side of [-1, 1]) {
            const h = hashInt(Math.round(t * 10), side + x1 * 3 + y1 * 7, sd + 44);
            const off = side * (0.44 + (h - 0.5) * 0.14);
            const gx = x0 + ((x1 - x0) / len) * t + vx * off; const gy = y0 + ((y1 - y0) / len) * t + vy * off;
            const p = toWorld(gx, gy);
            if (!vis(p.x, p.y, 10)) continue;
            if (h < 0.55) { g.fillStyle = h < 0.25 ? 'rgba(168,138,88,0.75)' : 'rgba(190,160,108,0.6)'; g.beginPath(); g.ellipse(p.x, p.y, 3 + h * 5, 1.4 + h * 2, 0, 0, Math.PI * 2); g.fill(); }
            else if (h > 0.78) { if (S) GH.grassClump(g, p.x, p.y, 0.85, '#4b6e2d', '#93ab58', h); else NAT.tuft(g, p.x, p.y, 0.9, 'rgba(70,120,35,0.7)', null); }
          }
        }
      }
      // een weg door het water ligt op een dijkje: een donkere voet in het water en een rand van keien
      for (const [x0, y0, x1, y1] of roads) {
        const vx = y1 - y0 ? 1 : 0; const vy = x1 - x0 ? 1 : 0; const len = Math.hypot(x1 - x0, y1 - y0);
        for (const side of [-1, 1]) for (let t = 3.6; t < len; t += 0.15) {
          const bx = x0 + ((x1 - x0) / len) * t; const by = y0 + ((y1 - y0) / len) * t;
          if (tileAt(Math.floor(bx + vx * side * 1.02), Math.floor(by + vy * side * 1.02)) !== TILE.WATER) continue;
          const h = hashInt(Math.round(t * 20), side * 5 + x1 * 3 + y1 * 7, sd + 171); const o = side * (0.55 + (h - 0.5) * 0.12);
          const p = toWorld(bx + vx * o, by + vy * o);
          if (!vis(p.x, p.y, 12)) continue;
          g.fillStyle = 'rgba(18,34,40,0.3)'; ell(p.x, p.y + 2.4, 5.2, 2.6);
          const r = 1.7 + h * 2.1;
          if (S) GH.rock(g, p.x, p.y, r, h, h > 0.7); else NAT.pebble(g, p.x, p.y, r / 1.7, h > 0.7 ? '#868d78' : '#99938a');
        }
      }
      // grind op de aardewegen: kleine steentjes met een schaduwkant
      for (let k = 0; k < (FX.LOW_POWER ? 1600 : 3400); k++) {
        const along = T_MIN + hashInt(k, 34, sd) * T_W;
        const side = (hashInt(k, 35, sd) - 0.5) * 0.84;
        const vertical = k % 2 === 0;
        const gx = vertical ? mid + side : along; const gy = vertical ? along : mid + side;
        if (wild ? !onRoad(gx, gy) : Math.hypot(gx - mid, gy - mid) < 3.4) continue;
        const p = toWorld(gx, gy);
        if (!vis(p.x, p.y, 3)) continue;
        const r = 0.3 + hashInt(k, 36, sd) * 0.6;
        g.fillStyle = 'rgba(70,52,30,0.5)'; ell(p.x + r * 0.3, p.y + r * 0.4, r, r * 0.6);
        g.fillStyle = hashInt(k, 37, sd) < 0.5 ? 'rgba(150,136,112,0.95)' : 'rgba(208,194,164,0.95)'; ell(p.x, p.y, r * 0.85, r * 0.5);
      }
      // kiezels langs de wegen
      for (let k = 0; k < 500; k++) {
        const along = T_MIN + hashInt(k, 31, sd) * T_W;
        const side = (hashInt(k, 32, sd) - 0.5) * 0.9;
        const vertical = k % 2 === 0;
        const gx = vertical ? mid + side : along; const gy = vertical ? along : mid + side;
        if (wild ? !onRoad(gx, gy) : Math.hypot(gx - mid, gy - mid) < 3.4) continue;
        const p = toWorld(gx, gy);
        if (!vis(p.x, p.y, 3)) continue;
        if (S) { NAT.pebble(g, p.x, p.y, 0.55, hashInt(k, 33, sd) < 0.5 ? '#8f8573' : '#c9bb9c'); continue; }
        g.fillStyle = hashInt(k, 33, sd) < 0.5 ? 'rgba(140,125,100,0.8)' : 'rgba(205,190,160,0.8)';
        ell(p.x, p.y, 1.4, 0.8);
      }
      // gras, bloemenweitjes, steentjes en een rijke bosbodem
      if (S) {
        // grasplukjes met echte sprieten, wilde bloemen en stenen
        GH.grassClumps(g, fineClumps.filter((c, k) => (S >= 3 || k % 2 === 0) && vis(c.x, c.y, 6)));
        for (const r of rockList) if (vis(r.x, r.y, r.r * 1.6)) GH.rock(g, r.x, r.y, r.r, r.h, r.moss);
        GH.grassClumps(g, tuftHD.filter((c) => vis(c.x, c.y, 9)));
        (GP.tulips ? GH.tulips : GH.flowers)(g, wildFlowers.filter((f) => vis(f.x, f.y, 6)));
      } else {
        for (const r of rockList) if (vis(r.x, r.y, 4)) NAT.pebble(g, r.x, r.y, r.r / 2.2, r.moss ? '#8f9784' : '#a49e90');
        for (const t of tuftList) if (vis(t.x, t.y, 7)) NAT.tuft(g, t.x, t.y, t.s, t.col, t.tip);
        for (const f of wildFlowers) if (vis(f.x, f.y, 2)) { g.fillStyle = f.col; g.fillRect(f.x - 0.6, f.y - 1.4, 1.2, 1.2); }
      }
      for (let k = 0; k < meadows; k++) {
        const ci = T_MIN + hashInt(k, 71, sd) * T_W; const cj = T_MIN + hashInt(k, 72, sd) * T_W;
        if (!gvis(ci, cj, 80) || !okGround(ci, cj) || fAt(ci, cj) > 0.35) continue;
        const col = FLOWERS[k % FLOWERS.length]; const col2 = FLOWERS[(k + 3) % FLOWERS.length];
        const n = 6 + Math.floor(hashInt(k, 73, sd) * 12);
        const batch = [];
        for (let q = 0; q < n; q++) {
          const a = hashInt(k, 80 + q, sd) * Math.PI * 2; const d = Math.sqrt(hashInt(k, 120 + q, sd)) * 1.1;
          const i = ci + Math.cos(a) * d; const j = cj + Math.sin(a) * d;
          if (!okGround(i, j)) continue;
          const p = toWorld(i, j);
          if (!vis(p.x, p.y, 4)) continue;
          if (S) batch.push({ x: p.x, y: p.y, col: q % 4 === 0 ? col2 : col, s: 1.1, h: hashInt(k, 160 + q, sd) });
          else NAT.flower(g, p.x, p.y, q % 4 === 0 ? col2 : col);
        }
        if (S) (GP.tulips ? GH.tulips : GH.flowers)(g, batch);
      }
      for (let k = 0; k < (FX.LOW_POWER ? 160 : 300); k++) {
        const i = T_MIN + hashInt(k, 91, sd) * T_W; const j = T_MIN + hashInt(k, 92, sd) * T_W;
        const p = toWorld(i, j);
        if (!vis(p.x, p.y, 4) || !okGround(i, j)) continue;
        NAT.pebble(g, p.x, p.y, 0.45 + hashInt(k, 93, sd) * 0.6, hashInt(k, 94, sd) < 0.5 ? '#9c978b' : '#b3ad9f');
      }
      // bosbodem: gevallen blad, varens, struikjes, paddenstoelen en een omgevallen stam
      for (let j = T_MIN; j < T_MAX; j++) {
        for (let i = T_MIN; i < T_MAX; i++) {
          if (terr.tiles[tileIndex(i, j)] !== TILE.FOREST || ringOf(i, j) === 0 || onRoad(i + 0.5, j + 0.5)) continue;
          if (!gvis(i + 0.5, j + 0.5, 48)) continue;
          for (let q = 0; q < 7; q++) {
            const p = toWorld(i + hashInt(i * 7 + q, j, sd + 101), j + hashInt(i, j * 7 + q, sd + 102));
            g.fillStyle = LEAVES[q % 4]; g.beginPath(); g.ellipse(p.x, p.y, 1.4, 0.7, q, 0, Math.PI * 2); g.fill();
          }
          const r1 = hashInt(i, j, sd + 103); const r2 = hashInt(i, j, sd + 104); const r3 = hashInt(i, j, sd + 105);
          if (r1 < 0.6) {
            const p = toWorld(i + 0.2 + r2 * 0.6, j + 0.2 + r3 * 0.6);
            if (S) GH.fern(g, p.x, p.y, 0.8 + r3 * 0.5, r2 < 0.5 ? '#48682f' : '#5b7a3b', r1); else NAT.fern(g, p.x, p.y, 0.8 + r3 * 0.5, r2 < 0.5 ? '#40602c' : '#4e6e34');
          }
          if (r2 < 0.3) {
            const p = toWorld(i + 0.15 + r3 * 0.7, j + 0.6 * r1 + 0.2);
            if (S) GH.shrub(g, p.x, p.y, 0.7 + r1 * 0.5, r3 < 0.5 ? '#7c9548' : '#8ea055', '#2c4722', r2); else NAT.shrub(g, p.x, p.y, 0.7 + r1 * 0.5, r3 < 0.5 ? '#66823f' : '#728c46', '#355426');
          }
          if (r3 < 0.06) { const p = toWorld(i + 0.5, j + 0.6); NAT.mushroom(g, p.x, p.y, 1); NAT.mushroom(g, p.x + 3, p.y + 1, 0.75); }
          if (r3 > 0.975) { const p = toWorld(i + 0.5, j + 0.5); NAT.log(g, p.x, p.y, 0.9); }
        }
      }
      // waterlelies op de meertjes (het riet zit niet in de grond: dat wuift, zie drawReeds)
      for (const [x, y] of lakes) {
        if (!gvis(x, y, 60)) continue;
        const i = Math.floor(x); const j = Math.floor(y);
        const h = hashInt(i, j, sd + 111);
        const dry = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => tileAt(i + dx, j + dy) !== TILE.WATER);
        if (!dry.length && h < (GP.lotus ? 0.42 : 0.14)) {
          const p = toWorld(x + (h - 0.07) * (GP.lotus ? 1.2 : 4), y);
          if (GP.lotus) { NAT.lotus(g, p.x, p.y, 1.15, h < 0.28); continue; }
          NAT.lily(g, p.x, p.y, 1, h < 0.05);
        }
      }
    };

    // de gebakken grond (uitgezoomd)
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * BAKE); cv.height = Math.round(H * BAKE);
    const g = cv.getContext('2d');
    g.setTransform(BAKE, 0, 0, BAKE, -this.groundOrigin.x * BAKE, -this.groundOrigin.y * BAKE);
    this.paintGround(g, { x0: this.groundOrigin.x, y0: this.groundOrigin.y, x1: this.groundOrigin.x + W, y1: this.groundOrigin.y + H }, 0);
    this.ground = { cv, W, H };
    this.groundBase = base;
    this.groundComp = null;
    if (this.hdg) this.hdg.clear();

    // vaste versiering: struiken, rotsen en de grondstofplekjes vlak bij de stad
    const decor = [];
    for (let j = T_MIN; j < T_MAX; j++) {
      for (let i = T_MIN; i < T_MAX; i++) {
        if (ringOf(i, j) === 0) continue;
        if (terr.tiles[tileIndex(i, j)] !== TILE.GRASS) continue;
        if (Math.abs(i + 0.5 - mid) < 1.2 || Math.abs(j + 0.5 - mid) < 1.2 || inPond(i + 0.5, j + 0.5)) continue;
        const r = hashInt(i, j, sd + 78);
        if (r < 0.045) decor.push({ kind: hashInt(i, j, 3) < 0.6 ? 'bush' : 'rock', gx: i + 0.5, gy: j + 0.5 });
      }
    }
    for (const k of ['stone', 'gold']) {
      const d = this.near[k];
      for (let n = 0; n < 6; n++) {
        const a = (n / 6) * Math.PI * 2;
        decor.push({ kind: k, gx: d.x + Math.cos(a) * 0.7, gy: d.y + Math.sin(a) * 0.7, s: 1.3 + hashInt(n, 1, sd) * 0.6 });
      }
    }
    const f = this.near.food;
    for (let n = 0; n < 6; n++) {
      const a = (n / 6) * Math.PI * 2;
      decor.push({ kind: 'berry', gx: f.x + Math.cos(a) * 0.8, gy: f.y + Math.sin(a) * 0.8 });
    }
    this.decor = decor;

    // bloemen waar vlinders op landen: ook rond de vijver en tussen de wilde bloemen in de wei
    const pc = toWorld(pd.x, pd.y);
    for (let k = 0; k < 6; k++) this.flowerSpots.push({ x: pc.x + (k < 3 ? -1 : 1) * (pd.r * 32 + 30 + k * 6), y: pc.y + (k - 3) * 9 });
    for (let k = 0; k < wildFlowers.length; k += 23) this.flowerSpots.push({ x: wildFlowers[k].x, y: wildFlowers[k].y - 2 });
    this.lifeNew = true; // alle dieren opnieuw op hun plaats (bij het volgende beeld)
  }

  // deur van het stadscentrum (draait mee met het gebouw)
  tcDoor() {
    const tc = this.state.buildings.find((b) => b.type === 'tc');
    const [dx, dy] = [[0, 1], [-1, 0], [0, -1], [1, 0]][(tc.r || 0) & 3];
    return { gx: tc.x + 1 + dx * 1.35, gy: tc.y + 1 + dy * 1.35 };
  }

  // looprooster van de stad: rond gebouwen, water en muren (motion.js)
  walkGrid() {
    const s = this.state;
    if (this.wg && this.wg.state === s) return this.wg.grid;
    const key = `${s.terr ? s.terr.seed : 0}|${s.buildings.map((b) => (isPlaced(b) ? `${b.type}${b.x},${b.y}` : '')).join('|')}|${(s.walls || []).join()}|${(s.gates || []).join()}|${s.terr ? s.terr.cl || '' : ''}`;
    let grid = this.wg && this.wg.key === key ? this.wg.grid : null;
    if (!grid) {
      const cl = s.terr ? clearedSet(s) : null; const k = buildRing(s); const mid = N / 2;
      const tiles = this.terr ? this.terr.tiles : new Uint8Array(T_W * T_W);
      grid = townGrid(s, tiles, isPlaced, (x) => { const { i, j } = tileOf(x); return tiles[x] === TILE.FOREST && ringOf(i, j) > k && !(cl && cl.has(x)); },
        // de straten door het midden: daar loopt iedereen het liefst
        (i, j) => ringOf(i, j) <= k && (Math.abs(i + 0.5 - mid) < 0.6 || Math.abs(j + 0.5 - mid) < 0.6));
    }
    this.wg = { state: s, key, grid };
    return grid;
  }

  // waar een dorpeling gaat werken: aan de voorkant van een werkplek (gx, gy) en waar hij naar kijkt (cx, cy)
  jobTargets(job) {
    const s = this.state;
    const map = { food: 'farm', wood: 'lumber', stone: 'quarry', gold: 'goldmine' };
    const bs = s.buildings.filter((b) => b.type === map[job] && b.level > 0 && isPlaced(b));
    if (bs.length) {
      const out = [];
      for (const b of bs) {
        const z = BUILDINGS[b.type].size; const cx = b.x + z / 2; const cy = b.y + z / 2;
        if (job === 'food') for (const [u, v] of [[0.55, 0.8], [0.85, 0.6], [0.72, 0.92]]) out.push({ gx: b.x + z * u, gy: b.y + z * v, cx, cy: b.y + z });
        else for (const [u, v] of [[1, 0.35], [1, 0.75], [0.3, 1], [0.7, 1]]) out.push({ gx: b.x + (u === 1 ? z + 0.13 : z * u), gy: b.y + (v === 1 ? z + 0.13 : z * v), cx, cy });
      }
      return out;
    }
    if (job === 'wood') return (this.forestEdge || []).map((t) => ({ gx: t.gx + 0.4, gy: t.gy + 0.4, cx: t.gx, cy: t.gy }));
    const d = this.near[job];
    return [{ gx: d.x + 0.9, gy: d.y + 0.9 }, { gx: d.x - 0.3, gy: d.y + 1.1 }, { gx: d.x + 1.1, gy: d.y - 0.2 }].map((q) => ({ ...q, cx: d.x, cy: d.y }));
  }

  syncWalkers() {
    const s = this.state;
    if (!s) return;
    const total = totalVillagers(s);
    const n = Math.min(total, FX.LOW_POWER ? 24 : 40);
    const want = [];
    for (const r of [...RES, 'idle']) {
      const k = total ? Math.round((s.villagers[r] / total) * n) : 0;
      for (let i = 0; i < k; i++) want.push(r);
    }
    const byJob = {};
    // wie net op pad ging, verdwijnt als eerste uit de stad
    for (const w of [...this.walkers].sort((a, b) => (b.leaving ? 1 : 0) - (a.leaving ? 1 : 0))) (byJob[w.job] = byJob[w.job] || []).push(w);
    const next = [];
    const door = this.tcDoor();
    const first = !this.walkers.length;
    for (const job of want) {
      const pool = byJob[job];
      if (pool && pool.length) { next.push(pool.pop()); continue; }
      const id = (this.walkerId = (this.walkerId || 0) + 1);
      next.push({ id, job, gx: door.gx + (Math.random() - 0.5) * 0.6, gy: door.gy + Math.random() * 0.2, phase: 'out', wait: Math.random() * (first ? 14000 : 4000), t: Math.random() * 1500, skin: skinOf(job),
        v: 0.41 + Math.random() * 0.12, m: new Mover(`w${id}`) });
    }
    this.walkers = next;
  }

  // waar gaat deze dorpeling nu heen?
  walkerGoal(w, grid) {
    if (w.job !== 'idle') {
      if (w.phase === 'out') {
        const ts = this.jobTargets(w.job);
        const t0 = ts[Math.floor(Math.random() * ts.length)];
        if (t0) return { x: t0.gx + (Math.random() - 0.5) * 0.12, y: t0.gy + (Math.random() - 0.5) * 0.12, look: { x: t0.cx, y: t0.cy } };
      }
      const door = this.tcDoor();
      return { x: door.gx + (Math.random() - 0.5) * 0.5, y: door.gy + (Math.random() - 0.5) * 0.2 };
    }
    // vrije dorpelingen: kuieren rond het plein, en soms een praatje slaan met wie daar al staat
    if (Math.random() < 0.4) {
      const o = this.walkers.find((q) => q !== w && q.job === 'idle' && q.wait > 2500 && !q.chat);
      if (o) {
        const q = [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]][Math.floor(Math.random() * 4)];
        const p = { x: o.gx + q[0], y: o.gy + q[1] };
        if (!grid.solid(p.x, p.y)) { o.chat = 1; o.wait = Math.max(o.wait, 9000); return { ...p, look: { x: o.gx, y: o.gy }, talk: o }; }
      }
    }
    for (let k = 0; k < 8; k++) {
      const r = 1.7 + Math.random() * 2.6; const a = Math.random() * Math.PI * 2;
      const p = { x: N / 2 + Math.cos(a) * r, y: N / 2 + 0.8 + Math.sin(a) * r };
      if (!grid.solid(p.x, p.y, 0)) return p;
    }
    return { x: N / 2, y: N / 2 + 2 };
  }

  updateWalkers(dt, t) {
    if (!this.state || !this.terr) return;
    const grid = this.walkGrid();
    let budget = 3; // hooguit zoveel nieuwe routes per beeld
    for (const w of this.walkers) {
      w.t += dt;
      if (w.wait > 0) {
        w.wait -= dt;
        if (w.wait <= 0) { w.chat = 0; if (w.phase === 'work') w.phase = 'back'; }
        w.m.step(w.gx, w.gy, t, 'p', 0.9, w.look != null ? w.look : null);
        continue;
      }
      if (!w.path || w.grid !== grid) {
        if (budget-- <= 0) { w.m.step(w.gx, w.gy, t, 'p', 0.9); continue; }
        const g = w.path && w.goal ? w.goal : this.walkerGoal(w, grid);
        w.goal = g; w.grid = grid; w.d = 0; w.look = null;
        w.path = grid.path({ x: w.gx, y: w.gy }, g) || makePath([{ x: w.gx, y: w.gy }, grid.free(g.x, g.y)]);
      }
      w.d += w.v * (w.phase === 'back' && w.job !== 'idle' ? 0.9 : 1) * dt * 0.001;
      const p = pathAt(w.path, w.d);
      w.gx = p.x; w.gy = p.y;
      w.m.step(w.gx, w.gy, t, 'p', 0.9);
      if (w.d < w.path.len) continue;
      const g = w.goal; w.path = null; w.goal = null;
      if (g.look) w.look = FIG.octant(g.look.x - w.gx, g.look.y - w.gy);
      if (w.job === 'idle') {
        w.wait = 1500 + Math.random() * 5000;
        if (g.talk) { w.chat = 1; w.wait = g.talk.wait = 5000 + Math.random() * 5000; g.talk.look = FIG.octant(w.gx - g.talk.gx, w.gy - g.talk.gy); }
      } else if (w.phase === 'out') { w.phase = 'work'; w.wait = 7000 + Math.random() * 7000; } else { w.phase = 'out'; w.wait = 600 + Math.random() * 1200; }
    }
  }

  // ---------- soldaten ----------

  // soldaten thuis: elk een eigen plaats in het gelid, een paar lopen wacht (updateSoldiers)
  soldierSpots() {
    if (this.spotCache && this.spotCache.state === this.state) return this.homeGuard;
    const want = this.computeSoldierSpots();
    // wie er al stond, blijft of wandelt naar zijn nieuwe plaats; wie nieuw is, komt uit de kazerne
    const old = new Map();
    for (const q of this.homeGuard) { if (!old.has(q.kind)) old.set(q.kind, []); old.get(q.kind).push(q); }
    const first = !this.spotCache;
    const door = want.length ? want.door : null;
    const patrols = this.battleMode ? 0 : Math.min(3, Math.floor(want.filter((q) => gaitOf(q.kind) === 'p' && q.kind !== 'priest').length / 7));
    const next = [];
    let guard = 0;
    for (const q of want) {
      const pool = old.get(q.kind); let so = pool && pool.shift();
      if (!so) {
        const id = (this.guardId = (this.guardId || 0) + 1);
        so = { id, kind: q.kind, gx: first ? q.gx : door.gx, gy: first ? q.gy : door.gy, m: new Mover(`s${id}`) };
        if (first) so.m.face = so.m.want = 1;
      }
      so.hx = q.gx; so.hy = q.gy;
      so.beat = null;
      if (guard < patrols * 2 && gaitOf(q.kind) === 'p' && q.kind !== 'priest') { so.beat = guard >> 1; so.rank = guard & 1; guard++; }
      next.push(so);
    }
    this.homeGuard = next;
    this.spotCache = { state: this.state };
    return next;
  }

  // naar hun plaats wandelen, en de wacht laten rondgaan
  updateSoldiers(dt, t) {
    if (!this.terr || this.battleMode) return;
    const list = this.soldierSpots();
    if (!list.length) return;
    const grid = this.walkGrid();
    const sl = this.sel;
    if (!this.patrols) this.patrols = [];
    let budget = 2;
    for (const so of list) {
      const k = gaitOf(so.kind); const v = k === 'p' ? 0.46 : k === 'h' || k === 'w' || k === 'k' ? 0.8 : 0.4;
      const halt = sl && sl.type === 'soldier' && sl.sid === so.id;
      const P = so.beat != null ? this.patrol(so.beat, so, grid, dt, t, so.rank === 0) : null;
      let to = P ? pathAt(P.path, P.d - so.rank * 0.34) : { x: so.hx, y: so.hy };
      if (halt) to = null;
      let face = 1;
      if (to) {
        const dx = to.x - so.gx; const dy = to.y - so.gy; const d = Math.hypot(dx, dy);
        if (P && d < 1.2) { const q = Math.min(1, (v * (d > 0.1 ? 1.4 : 1.02) * dt * 0.001) / (d || 1)); so.gx += dx * q; so.gy += dy * q; so.path = null; if (P.wait > 0) face = P.look; } else if (d > 0.02) {
          // te ver om recht te lopen: een route rond de gebouwen
          if (!so.path || so.grid !== grid || so.tx !== to.x || so.ty !== to.y) {
            if (budget-- > 0) { so.path = grid.path({ x: so.gx, y: so.gy }, to) || makePath([{ x: so.gx, y: so.gy }, to]); so.pd = 0; so.grid = grid; so.tx = to.x; so.ty = to.y; }
          }
          if (so.path) {
            so.pd += v * dt * 0.001; const q = pathAt(so.path, so.pd); so.gx = q.x; so.gy = q.y;
            if (so.pd >= so.path.len) { so.path = null; if (!P) { so.gx = so.hx; so.gy = so.hy; } }
          }
        }
      }
      so.m.step(so.gx, so.gy, t, k, 1.05, face);
    }
  }

  // een wachtronde: van hoek tot hoek door de stad, met even stilstaan om rond te kijken
  patrol(n, so, grid, dt, t, lead) {
    let P = this.patrols[n];
    if (!P || P.grid !== grid) {
      const at = lead || !P ? { x: so.gx, y: so.gy } : P.path ? pathAt(P.path, P.d) : { x: so.gx, y: so.gy };
      P = this.patrols[n] = { grid, path: makePath([at, at]), d: 1, wait: 1000 + n * 2500, look: 1, leg: n * 3 };
    }
    if (!lead) return P;
    if (P.wait > 0) { P.wait -= dt; if (P.wait > 0) return P; } else P.d += 0.46 * dt * 0.001;
    if (P.d >= P.path.len) {
      if (!P.done) { P.done = true; P.wait = 1800 + Math.random() * 2600; P.look = Math.floor(Math.random() * 3); return P; }
      const r = buildRing(this.state) + N / 2 - 0.7; const mid = N / 2; const from = pathAt(P.path, P.path.len);
      const spots = [[r, 0], [r, r], [0, r], [-r * 0.6, r], [-r, 0], [-r, -r * 0.6], [0, -r], [r, -r * 0.6]];
      P.leg = (P.leg + 1 + Math.floor(Math.random() * 2)) % spots.length;
      const g = grid.free(mid + spots[P.leg][0], mid + spots[P.leg][1]);
      const path = grid.path(from, g);
      P.done = false;
      if (path && path.len < 40) { P.path = path; P.d = 0; } else P.wait = 1500;
    }
    return P;
  }

  computeSoldierSpots() {
    const s = this.state;
    const units = s.units || {};
    const order = ['elephant', 'chariot', 'camel', 'yabusame', 'firelancer', 'knight', 'rider', 'samurai', 'hoplite', 'lionguard', 'immortal', 'huskarl', 'berserker', 'janissary',
      'sword', 'spear', 'peltast', 'chukonu', 'archer', 'scout', 'priest', 'stonethrower', 'catapult', 'bombard', 'ram'];
    const total = order.reduce((a, k) => a + (units[k] || 0), 0);
    if (!total) return [];
    const show = Math.min(total, FX.LOW_POWER ? 28 : 44);
    const list = [];
    for (const k of order) {
      const c = Math.round(((units[k] || 0) / total) * show) || ((units[k] || 0) > 0 ? 1 : 0);
      for (let i = 0; i < c; i++) list.push(k);
    }
    const anchor = s.buildings.find((b) => b.type === 'barracks' && b.level > 0 && isPlaced(b)) || s.buildings.find((b) => b.type === 'tc');
    const size = BUILDINGS[anchor.type].size;
    const ax = anchor.x + size / 2; const ay = anchor.y + size / 2;
    const grid = this.walkGrid();
    const open = (x, y) => { const k = inTerr(x, y) ? tileIndex(x, y) : -1; return k >= 0 && !grid.own[k] && grid.soft[k] <= 1; };
    const free = [];
    const k = buildRing(s); const mid = N / 2;
    for (let y = -k; y < N + k; y++) for (let x = -k; x < N + k; x++) {
      if (!open(x, y)) continue;
      // liefst op een open plek (niet in een steegje) en niet op de grote straten
      let room = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open(x + dx, y + dy)) room++;
      const road = Math.abs(x + 0.5 - mid) < 0.6 || Math.abs(y + 0.5 - mid) < 0.6;
      free.push({ x, y, d: Math.hypot(x + 0.5 - ax, y + 0.5 - ay) + (y < ay ? 0.3 : 0) + (road ? 2.5 : 0) + (9 - room) * 0.45 });
    }
    free.sort((a, b) => a.d - b.d);
    const out = [];
    let ti = 0;
    for (let i = 0; i < list.length;) {
      const tile = free[ti++];
      if (!tile) break;
      // vier man in het gelid per tegel; ruiters met twee, groot geschut en olifanten alleen
      const g = gaitOf(list[i]); const per = g === 'p' ? 4 : g === 'h' || g === 'k' ? 2 : 1;
      for (let k = 0; k < per && i < list.length && (gaitOf(list[i]) === g || k === 0); k++, i++) {
        const [ox, oy] = per === 4 ? [0.29 + (k % 2) * 0.42, 0.29 + Math.floor(k / 2) * 0.42] : per === 2 ? [0.27 + k * 0.46, 0.73 - k * 0.46] : [0.5, 0.5];
        out.push({ kind: list[i], gx: tile.x + ox, gy: tile.y + oy });
      }
    }
    // hier komen nieuwe soldaten buiten
    const q = grid.free(ax, ay + size / 2 + 0.1);
    out.door = { gx: q.x, gy: q.y };
    return out;
  }

  // uitzicht van de eigen troepen (smidse en Academie), even bewaard
  troopLook() {
    const st = this.state;
    const k = `${bLevel(st, 'smithy')}|${Object.keys(st.tech || {}).join(',')}`;
    if (this._lookKey !== k) { this._lookKey = k; this._look = lookOf(bLevel(st, 'smithy'), st.tech); }
    return this._look;
  }

  // welke soorten onderzoek er klaar zijn (voor het uitzicht van de Academie)
  academyVariant() {
    const t = this.state.tech || {};
    return (techTier(t, 'inf') ? 1 : 0) | (techTier(t, 'rng') ? 2 : 0) | (techTier(t, 'cav') ? 4 : 0) | (techTier(t, 'town') ? 8 : 0);
  }

  drawSoldier(ctx, s, x, y, t) {
    const team = this.team;
    // s.face = richting (0..7, zie figures.js octant); zonder: zoals vroeger (de oproeper spiegelt zelf)
    // s.m = zijn stappen (motion.js Mover); anders s.walking, s.run en s.phase
    const o = { s: 1.05, team, phase: s.phase != null ? s.phase : t * 0.008, walking: !!s.walking, run: s.run, attack: s.attack, die: s.die, face: s.face };
    if (s.m && s.attack == null) s.m.opts(o);
    if (!o.walking && !this.calm) o.breath = t * 0.00028 + (s.id || 0) * 0.37;
    const face = o.face;
    const sl = this.sel;
    if (sl && s.id != null && ((sl.type === 'soldier' && sl.sid === s.id)
      || ((sl.type === 'soldiers' || sl.type === 'kind') && sl.kind === s.kind) || sl.type === 'army')) {
      ctx.strokeStyle = 'rgba(255,225,90,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, 9, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (s.kind === 'stonethrower') { facing(ctx, x, face == null ? 1 : FIG.sideOf(face), () => A.stoneThrower(ctx, x, y, 0.8, t, o.attack)); return; }
    if (FIG.uniqueUnit(ctx, s.kind, x, y, o)) return;
    if (s.kind === 'ram') { A.ram(ctx, x, y, 0.9, { team, walking: o.walking, phase: o.phase, attack: o.attack, die: o.die, face }); return; }
    if (s.kind === 'catapult') { A.catapult(ctx, x, y, 0.85, { team, walking: o.walking, phase: o.phase, attack: o.attack, die: o.die, face, fire: !!(this.state.tech || {}).firestones }); return; }
    if (s.kind === 'bombard') { A.bombard(ctx, x, y, 0.85, { team, walking: o.walking, phase: o.phase, attack: o.attack, die: o.die, face }); return; }
    // uitrusting volgens de smidse en het onderzoek van de Academie
    const look = soldierOpts(s.kind, this.troopLook(), this.state.civ, o.attack != null);
    if (look && look.fig === 'h') A.horseman(ctx, x, y, { ...look, team, walking: o.walking, run: o.run, phase: o.phase, attack: o.attack, die: o.die, breath: o.breath, face });
    else if (look) A.person(ctx, x, y, { ...o, ...look });
    else A.person(ctx, x, y, o);
  }

  // waar is de dorpeling die een vondst gaat halen? (heen, werken, terug met de buit)
  harvesterPos(hv, now) {
    const node = (this.state.nodes || []).find((n) => n.id === hv.node);
    if (!node) return null;
    const door = tcDoor();
    const from = this.harvestFrom.get(hv.id) || door;
    const at = { gx: node.gx + 0.38, gy: node.gy + 0.32 };
    const D = hv.end - hv.start;
    const walk = Math.max(1, (D - BONUS.gatherMs) / 2);
    const el = Math.max(0, now - hv.start);
    // rond de gebouwen, heen en terug (de tijd ligt vast, dus op een omweg stapt hij wat sneller door)
    const grid = this.walkGrid();
    if (!hv._p || hv._p.grid !== grid) {
      if (!this.harvestPaths) this.harvestPaths = new Map();
      let q = this.harvestPaths.get(hv.id);
      if (!q || q.grid !== grid) {
        const P = (a, b) => grid.path({ x: a.gx, y: a.gy }, { x: b.gx, y: b.gy }) || makePath([{ x: a.gx, y: a.gy }, { x: b.gx, y: b.gy }]);
        q = { grid, out: P(from, at), back: P(at, door), m: q ? q.m : new Mover(`h${hv.id}`) };
        this.harvestPaths.set(hv.id, q);
        if (this.harvestPaths.size > 30) this.harvestPaths.delete(this.harvestPaths.keys().next().value);
      }
      Object.defineProperty(hv, '_p', { value: q, configurable: true, enumerable: false });
    }
    const pp = hv._p; const out = (p, f, phase) => { const e = pathAt(p, p.len * f); return { gx: e.x, gy: e.y, phase, node, m: pp.m, d: p.len * f }; };
    if (el < walk) return out(pp.out, el / walk, 'out');
    if (el < walk + BONUS.gatherMs) return { ...out(pp.out, 1, 'work'), face: FIG.octant(node.gx - at.gx, node.gy - at.gy) };
    return out(pp.back, Math.min(1, (el - walk - BONUS.gatherMs) / walk), 'back');
  }

  drawHarvester(ctx, hv, pos, t, emit) {
    const p = toWorld(pos.gx, pos.gy);
    const work = pos.phase === 'work';
    A.person(ctx, p.x, p.y, {
      ...pos.m.step(pos.gx, pos.gy, t, 'p', 0.95, pos.face).opts(), ...(work ? { walking: false, working: true, phase: t * WORK_W } : {}), s: 0.95, body: '#8b6a43', hat: '#d8ae52', civ: this.state.civ,
      weapon: pos.phase === 'back' ? null : 'tool', tool: TOOL[pos.node.res], carry: pos.phase === 'back' ? pos.node.res : null,
    });
    if (work && emit) {
      const n = toWorld(pos.node.gx, pos.node.gy);
      if (pos.node.kind === 'stone' || pos.node.kind === 'gold') this.particles.sparks(n.x + 6, n.y - 8, 3);
      else this.particles.dust(n.x, n.y, 1);
    }
  }

  drawNode(ctx, n, t, emit) {
    const p = toWorld(n.gx, n.gy);
    const pulse = 0.5 + Math.sin(t * 0.004 + n.id) * 0.5;
    if (!n.claimed) {
      ctx.strokeStyle = `rgba(255,220,110,${0.35 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 17 + pulse * 3, 8.5 + pulse * 1.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(255,230,140,${0.08 + pulse * 0.08})`; ctx.fill();
    }
    let top = 30;
    if (n.kind === 'present') { // verloren cadeau (kerstverhaal)
      if (!A.prop3d(ctx, 'xpresent', n.id & 3, p.x, p.y, 1.15)) { ctx.fillStyle = '#f2f6fa'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 13, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#b3202a'; ctx.fillRect(p.x - 6, p.y - 12, 12, 11); ctx.fillStyle = '#e8c04a'; ctx.fillRect(p.x - 1.5, p.y - 13, 3, 12); }
    } else if (n.kind === 'sheep') {
      let sh = this.nodeSheep.get(n.id);
      if (!sh) { sh = { gx: n.gx, gy: n.gy, tx: null, ty: null, wait: 1e9, ph: n.id, dir: n.id % 2 ? 1 : -1 }; this.nodeSheep.set(n.id, sh); }
      this.drawSheep(ctx, sh, t);
      top = 24;
    } else if (n.kind === 'tree') {
      if (!A.prop3d(ctx, 'tree', 1, p.x - 3, p.y, 1.1)) { const spr = this.treeSpr(1); ctx.drawImage(spr.cv, p.x - 3 - spr.ax * 1.1, p.y - spr.ay * 1.1, spr.w * 1.1, spr.h * 1.1); }
      // stapeltje brandhout
      if (!A.prop3d(ctx, 'woodpile', 0, p.x + 10, p.y + 3, 1.1)) for (let i = 0; i < 3; i++) {
        const lx = p.x + 10; const ly = p.y + 3 - i * 3.2;
        ctx.strokeStyle = '#7a5129'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(lx - 6 + i, ly); ctx.lineTo(lx + 5 - i, ly - 2); ctx.stroke();
        ctx.fillStyle = '#ddb882'; ctx.beginPath(); ctx.arc(lx + 5 - i, ly - 2, 1.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.lineCap = 'butt';
      top = 62;
    } else if (n.kind === 'stone') {
      A.rock(ctx, p.x - 7, p.y + 1, 2.3);
      A.rock(ctx, p.x + 8, p.y + 2, 1.7);
      A.rock(ctx, p.x + 1, p.y + 7, 1.3);
      top = 28;
    } else {
      if (A.prop3d(ctx, 'gold', n.id % 8, p.x - 1, p.y + 3, 1.6)) A.prop3d(ctx, 'gold', (n.id + 3) % 8, p.x + 9, p.y + 5, 0.9);
      else {
        A.rock(ctx, p.x - 3, p.y + 2, 2.3);
        A.rock(ctx, p.x + 9, p.y + 4, 1.5);
        ctx.fillStyle = '#f2c230';
        for (const [dx, dy, r] of [[-7, -7, 1.9], [-1, -10, 1.5], [4, -5, 1.7], [9, 1, 1.2]]) { ctx.beginPath(); ctx.arc(p.x + dx, p.y + dy, r, 0, Math.PI * 2); ctx.fill(); }
      }
      const tw = Math.sin(t * 0.006 + n.id);
      if (tw > 0.6) {
        ctx.strokeStyle = `rgba(255,255,220,${(tw - 0.6) * 2.5})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p.x - 1, p.y - 14); ctx.lineTo(p.x - 1, p.y - 6); ctx.moveTo(p.x - 5, p.y - 10); ctx.lineTo(p.x + 3, p.y - 10); ctx.stroke();
      }
      top = 28;
    }
    if (!n.claimed) {
      // zwevend icoontje: "hier valt iets te halen"
      const by = p.y - top - 12 + Math.sin(t * 0.004 + n.id) * 2.5;
      ctx.fillStyle = 'rgba(255,250,235,0.95)';
      ctx.strokeStyle = 'rgba(120,80,20,0.8)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, by, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x - 3, by + 8); ctx.lineTo(p.x, by + 12); ctx.lineTo(p.x + 3, by + 8); ctx.fill();
      const img = n.xm ? null : this.resImg[n.res];
      if (img && img.complete) ctx.drawImage(img, p.x - 7, by - 7, 14, 14);
      if (n.xm) { ctx.fillStyle = '#c0282f'; ctx.fillRect(p.x - 5, by - 3, 10, 8); ctx.fillStyle = '#f2c230'; ctx.fillRect(p.x - 1, by - 3, 2, 8); ctx.fillRect(p.x - 6, by - 4, 12, 2); ctx.beginPath(); ctx.ellipse(p.x - 2.4, by - 5.4, 2.3, 1.4, 0.5, 0, Math.PI * 2); ctx.ellipse(p.x + 2.4, by - 5.4, 2.3, 1.4, -0.5, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  // een schaap als vondst (de kudde zelf: wildlife.js)
  drawSheep(ctx, s, t) {
    const p = toWorld(s.gx, s.gy); const c = this.calm ? 0 : t * 0.0011 + s.ph;
    FIG.sheep(ctx, p.x, p.y, { coat: s.ph % 2, graze: Math.sin(c) > -0.2, look: Math.sin(c * 1.7) > 0.5 ? 1 : 0, phase: FX.LOW_POWER ? 0 : c * 4.6, face: s.dir > 0 ? 0 : 2 });
  }

  // ---------- muur ----------

  // muurstukken uit de muurtegels: één per tegel (wallring.js), en elke poort als poortgebouw
  wallSegments() {
    const s = this.state;
    const list = s.walls || []; const gl = s.gates || []; const C = this.wallCache;
    if (!list.length && !gl.length) return [];
    if (C && C.list === list && C.gl === gl && C.n === list.length && C.g === gl.length) return C.segs;
    const key = `${list.join(',')}|${gl.join(',')}`;
    if (C && C.key === key) { C.list = list; C.gl = gl; C.n = list.length; C.g = gl.length; return C.segs; }
    const segs = wallPieces(list, gl);
    // poorten (2 tegels breed; oude poorten 1 tegel): één stuk met een toren aan elke kant
    for (const g of gateList(s)) {
      const [a, b] = [g.tiles[0], g.tiles[g.tiles.length - 1]];
      segs.push({ gateTile: true, idx: g.idx, i: a[0], j: a[1], ax: g.ax, cx: g.cx, cy: g.cy, w: g.w, x0: a[0] + 0.1, y0: a[1] + 0.1, x1: b[0] + 0.9, y1: b[1] + 0.9 });
    }
    this.wallCache = { key, segs, list, gl, n: list.length, g: gl.length };
    return segs;
  }

  // Wat er van de muur nog in aanbouw is (s.wq): per tegel het stadium van de bouwplaats en welke buren er al (of later) zijn. Het
  // eerste werk groeit, de rest ligt klaar. En het puin van een bres die nog niet gedicht wordt.
  wallSites(now) {
    const s = this.state;
    if (this.battleMode || (!s.wq && !s.rub)) return [];
    const L = bLevel(s, 'wall'); const stone = L >= 3 ? 64 : 0; const out = [];
    if (s.wq) {
      const all = wallSet(plannedWalls(s)); const has = (i, j) => inTerr(i, j) && all.has(tileIndex(i, j));
      wallWork(s).forEach(({ q, start, end }, k) => {
        const st = k ? 0 : 1 + Math.min(2, Math.max(0, Math.floor(((now - start) / (end - start)) * 3)));
        const built = q.g ? new Set(s.walls || []) : null;
        for (const x of q.t) {
          if (built && built.has(x)) continue; // hier staat nog muur tot de poort klaar is
          const { i, j } = tileOf(x); const m = (has(i + 1, j) ? 1 : 0) | (has(i, j + 1) ? 2 : 0) | (has(i - 1, j) ? 4 : 0) | (has(i, j - 1) ? 8 : 0);
          out.push({ i, j, v: stone + st * 16 + m, work: !k });
        }
      });
    }
    const b = breachLeft(s);
    if (b) for (const [i, j] of [...b.w, ...b.g.flat()]) out.push({ i, j, rubble: true, stone: !!stone });
    return out;
  }

  drawWallSite(ctx, q, t, emit) {
    const c = toWorld(q.i + 0.5, q.j + 0.5);
    if (!this.onScr(c.x - 50, c.y - 50, 100, 80)) return;
    if (q.rubble) { drawRubblePile(ctx, c.x, c.y, q.i * 31 + q.j * 17, 0.8, q.stone, false, S3.lookCiv(this.state.civ)); return; }
    if (!A.prop3d(ctx, 'wallsite', q.v, c.x, c.y)) A.scaffold(ctx, c.x, c.y, 1, ((q.v >> 4) & 3) / 4);
    if (!q.work || this.calm) return;
    // een metselaar aan het werk, naast de muur aan de kant van de kijker
    const [wx, wy] = q.v & 5 ? A.P(0.05, 0.42, 0) : A.P(0.42, 0.05, 0);
    A.person(ctx, c.x + wx, c.y + wy, { s: 0.9, body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hammer', working: true, phase: t * WORK_W * 1.2, civ: this.state.civ, face: q.v & 5 ? 6 : 4 });
    if (emit) this.particles.dust(c.x + wx, c.y + wy - 4, 2);
  }

  // Gaat er nu (of zo meteen) iemand door deze poort? Iedereen telt mee: groepen in je gebied, dorpelingen, de wacht en de
  // soldaten thuis, wie een vondst haalt, en barbaren op weg naar je stad.
  gateUser(seg, now) {
    const s = this.state;
    if (this.battleMode) return false;
    for (const g of s.field || []) if (this.squad(g, now).passes(seg)) return true;
    const raid = this.squads.get('raid');
    if (raid && raid.at === now && this.raidPath && (raid.figs.some((f) => inGate(seg, f.x, f.y)) || (raid.moving && willPass(seg, this.raidPath.p, this.raidPath.d)))) return true;
    if (this.calm) return false; // rustige stad: verder wandelt er niemand
    const near = (x, y) => Math.abs(x - seg.cx) < 3 && Math.abs(y - seg.cy) < 3;
    const passes = (x, y, path, d) => near(x, y) && (inGate(seg, x, y) || willPass(seg, path, d));
    for (const w of this.walkers) if (passes(w.gx, w.gy, w.wait > 0 ? null : w.path, w.d)) return true;
    for (const so of this.homeGuard) {
      const P = so.beat != null && this.patrols ? this.patrols[so.beat] : null;
      if (passes(so.gx, so.gy, so.path || (P && P.wait <= 0 ? P.path : null), so.path ? so.pd : P ? P.d : 0)) return true;
    }
    for (const hv of s.harvests || []) {
      const pos = this.harvesterPos(hv, now); const q = hv._p;
      if (!pos || !near(pos.gx, pos.gy)) continue;
      if (inGate(seg, pos.gx, pos.gy)) return true;
      if (pos.phase !== 'work' && willPass(seg, pos.phase === 'out' ? q.out : q.back, pos.d)) return true;
    }
    return false;
  }

  // poort: open zolang er iemand door komt (zacht open en dicht)
  gateOpenness(seg, now) {
    if (!this.gateOpen) this.gateOpen = new Map();
    const near = this.gateUser(seg, now);
    const tnow = performance.now();
    const st = this.gateOpen.get(seg.idx) || { v: 0, at: tnow };
    const dt = Math.min(200, tnow - st.at);
    st.v = near ? Math.min(1, st.v + dt / 450) : Math.max(0, st.v - dt / 700);
    st.at = tnow;
    this.gateOpen.set(seg.idx, st);
    return st.v * st.v * (3 - 2 * st.v);
  }

  // variant van het 3D-model: de Academie (afgewerkte onderzoeken), het havenhuis (aan welke kant het water ligt)
  bVariant(b) {
    if (b.type === 'academy') return this.academyVariant();
    if (b.type === 'harbor') return shoreSide(this.state, b.x, b.y);
    return null;
  }

  drawGate(ctx, seg, level) {
    // 3D-poortgebouw (models3d.js gateScene): een beeld per stand van de deuren; zolang een stand niet klaar is, de
    // dichtstbijzijnde die er al is. Nog niets: de getekende poort hieronder.
    const open3 = this.gateOpenness(seg, this.now);
    const st = Math.round(open3 * S3.GATE_STATES);
    const civ = this.state.civ || null;
    let g3 = S3.getGate(level, seg.ax, st, this.treeNeed, civ);
    for (let d = 1; !g3 && d <= S3.GATE_STATES; d++) g3 = S3.peekGate(level, seg.ax, st - d, civ) || S3.peekGate(level, seg.ax, st + d, civ);
    if (g3) {
      const w = toWorld(seg.cx, seg.cy);
      const seen = this.onScr(w.x - g3.ax, w.y - g3.ay - 20, g3.w + 16, g3.h + 20);
      if (seen) A.drawSprite(ctx, g3, w.x, w.y, 1);
      // de andere standen alvast laten maken (dan gaan de deuren vloeiend open)
      const pk = `${level}|${seg.ax}|${S3.lookCiv(civ)}`;
      if (!this.gatePre) this.gatePre = new Set();
      if (!this.gatePre.has(pk)) { this.gatePre.add(pk); for (let k = 0; k <= S3.GATE_STATES; k++) S3.getGate(level, seg.ax, k, 0, civ); }
      const a = g3.anchors && g3.anchors.flag;
      if (a && seen) A.flag(ctx, w.x + a[0], w.y + a[1], 16, this.team || '#c0392b', this.calm ? 0 : performance.now(), 0.7, A.civEmb(this.state.civ));
      return;
    }
    const stone = level >= 3;
    const cx = seg.cx; const cy = seg.cy;
    const wide = (seg.w || 1) >= 2;
    const gt = wide ? 0.84 : 0.34; const tw = wide ? 0.17 : 0.15; // afstand van het midden tot een poorttoren
    const along = seg.ax === 'x'; // muur loopt langs x: torens links en rechts, doorgang langs y
    const th = stone ? 36 + level * 3 : 30;
    const hDoor = stone ? 20 : 18;
    const wallC = stone ? (level >= 5 ? '#d3cbb8' : '#b9b1a1') : '#9a6a38';
    const capC = stone ? '#a39a89' : '#7a5129';
    const t1 = along ? { x: cx - gt, y: cy } : { x: cx, y: cy - gt };
    const t2 = along ? { x: cx + gt, y: cy } : { x: cx, y: cy + gt };
    const open = this.gateOpenness(seg, this.now);
    const tower = (c, p) => {
      A.box(c, p.x - tw, p.y - tw, p.x + tw, p.y + tw, 0, th, wallC);
      A.box(c, p.x - tw - 0.03, p.y - tw - 0.03, p.x + tw + 0.03, p.y + tw + 0.03, th, th + 4, capC);
      if (!stone) {
        const [px, py] = A.P(p.x, p.y, th + 4);
        c.fillStyle = '#b07d45'; c.beginPath(); c.moveTo(px - 6, py + 2); c.lineTo(px, py - 8); c.lineTo(px + 6, py + 2); c.closePath(); c.fill();
      }
    };
    // achterste toren eerst (verder weg in de isometrie); torens en boog als afbeelding (enkel de deuren bewegen)
    const [back, front] = t1.x + t1.y <= t2.x + t2.y ? [t1, t2] : [t2, t1];
    this.gatePart(ctx, seg, level, 'b', th + 10, (c) => tower(c, back));
    // deurvleugels: scharnier bij de torens, draaien naar binnen open
    const leaf = (hinge, toward) => {
      const L = gt - tw;
      const ang = open * 1.35;
      const dx = toward.x - hinge.x; const dy = toward.y - hinge.y; const dl = Math.hypot(dx, dy) || 1;
      const ux = dx / dl; const uy = dy / dl; // langs de muur
      const px = along ? 0 : 1; const py = along ? 1 : 0; // dwars op de muur (de doorgang)
      const ex = hinge.x + (ux * Math.cos(ang) + px * Math.sin(ang)) * L;
      const ey = hinge.y + (uy * Math.cos(ang) + py * Math.sin(ang)) * L;
      const a = A.P(hinge.x, hinge.y, 0); const b = A.P(ex, ey, 0); const c = A.P(ex, ey, hDoor); const d = A.P(hinge.x, hinge.y, hDoor);
      ctx.fillStyle = stone ? '#6b4524' : '#7a5129';
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,25,10,0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
      // ijzeren banden
      ctx.strokeStyle = '#3b3733'; ctx.lineWidth = 1.2;
      for (const f of [0.3, 0.72]) {
        const z = hDoor * f;
        const p1 = A.P(hinge.x, hinge.y, z); const p2 = A.P(ex, ey, z);
        ctx.beginPath(); ctx.moveTo(...p1); ctx.lineTo(...p2); ctx.stroke();
      }
    };
    const hinge1 = along ? { x: t1.x + tw, y: cy } : { x: cx, y: t1.y + tw };
    const hinge2 = along ? { x: t2.x - tw, y: cy } : { x: cx, y: t2.y - tw };
    leaf(hinge1, { x: cx, y: cy });
    leaf(hinge2, { x: cx, y: cy });
    // boog boven de doorgang, dan de voorste toren
    const lintel = (c) => {
      if (along) A.box(c, t1.x + tw, cy - 0.08, t2.x - tw, cy + 0.08, hDoor, hDoor + 8, wallC);
      else A.box(c, cx - 0.08, t1.y + tw, cx + 0.08, t2.y - tw, hDoor, hDoor + 8, wallC);
    };
    this.gatePart(ctx, seg, level, 'f', th + 10, (c) => { lintel(c); tower(c, front); });
    // vlag bovenop
    const top = A.P(cx, cy, hDoor + 8);
    A.flag(ctx, top[0], top[1], 16, this.team || '#c0392b', this.calm ? 0 : performance.now(), 0.7, A.civEmb(this.state.civ));
  }

  // vaste stukken van een poort (torens, boog) één keer tekenen en daarna als afbeelding hergebruiken
  gatePart(ctx, seg, level, which, top, draw) {
    const Q = spriteQ(this.treeNeed);
    if (!this.gateSprites || this.gateSprites.level !== level || this.gateSprites.q !== Q) this.gateSprites = { level, q: Q, map: new Map() };
    const key = `${seg.cx},${seg.cy},${seg.ax},${seg.w || 1},${which}`;
    let spr = this.gateSprites.map.get(key);
    if (!spr) {
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      for (const gx of [seg.cx - 1.25, seg.cx + 1.25]) {
        for (const gy of [seg.cy - 1.25, seg.cy + 1.25]) {
          for (const z of [0, top]) { const [px, py] = A.P(gx, gy, z); x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
        }
      }
      x0 = Math.floor(x0 - 3); y0 = Math.floor(y0 - 3); x1 = Math.ceil(x1 + 3); y1 = Math.ceil(y1 + 3);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round((x1 - x0) * Q)); cv.height = Math.max(1, Math.round((y1 - y0) * Q));
      const c = cv.getContext('2d');
      c.scale(Q, Q); c.translate(-x0, -y0);
      draw(c);
      spr = { cv, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      this.gateSprites.map.set(key, spr);
    }
    ctx.drawImage(spr.cv, spr.x, spr.y, spr.w, spr.h);
  }

  wallHeight(seg, level) {
    const stone = level >= 3;
    return seg.tower ? (stone ? 30 + level * 3 : 26) : (stone ? 16 + level * 2 : 15);
  }

  drawWallPiece(ctx, seg, level) {
    if (seg.gateTile) { this.drawGate(ctx, seg, Math.max(1, level)); return; }
    const c = toWorld(seg.i + 0.5, seg.j + 0.5);
    if (c.x < this.wallView.x0 || c.x > this.wallView.x1 || c.y < this.wallView.y0 || c.y > this.wallView.y1) return; // buiten beeld
    const w3 = S3.getWallTile(seg, level, this.treeNeed, this.state.civ || null);
    if (!w3) { for (const b of seg.boxes) this.drawWallBox(ctx, b, level); return; }
    if (!this.onScr(c.x - w3.ax, c.y - w3.ay - 16, w3.w + 12, w3.h + 16)) return; // (de beelden zijn wel al gevraagd)
    A.drawSprite(ctx, w3, c.x, c.y, 1);
    const a = w3.anchors && w3.anchors.flag; // een wimpel op de hoektorens (vanaf niveau 4)
    if (a) A.flag(ctx, c.x + a[0], c.y + a[1], 13, this.team || '#c0392b', this.calm ? 0 : performance.now() + seg.idx * 97, 0.6, A.civEmb(this.state.civ));
  }

  // zolang het 3D-beeld nog niet klaar is: de getekende versie, één keer tekenen en daarna als afbeelding hergebruiken
  drawWallBox(ctx, seg, level) {
    const Q = spriteQ(this.treeNeed);
    if (!this.wallSprites || this.wallSprites.level !== level || this.wallSprites.q !== Q) this.wallSprites = { level, q: Q, map: new Map() };
    const key = `${seg.x0},${seg.y0},${seg.x1},${seg.y1},${seg.tower ? 1 : 0}`;
    let spr = this.wallSprites.map.get(key);
    if (!spr) {
      const top = this.wallHeight(seg, level) + 14;
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      for (const gx of [seg.x0 - 0.05, seg.x1 + 0.05]) {
        for (const gy of [seg.y0 - 0.05, seg.y1 + 0.05]) {
          for (const z of [0, top]) { const [px, py] = A.P(gx, gy, z); x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
        }
      }
      x0 = Math.floor(x0 - 3); y0 = Math.floor(y0 - 3); x1 = Math.ceil(x1 + 3); y1 = Math.ceil(y1 + 3);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round((x1 - x0) * Q)); cv.height = Math.max(1, Math.round((y1 - y0) * Q));
      const c = cv.getContext('2d');
      c.scale(Q, Q); c.translate(-x0, -y0);
      this.drawWallPieceRaw(c, seg, level);
      spr = { cv, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      this.wallSprites.map.set(key, spr);
    }
    ctx.drawImage(spr.cv, spr.x, spr.y, spr.w, spr.h);
  }

  drawWallPieceRaw(ctx, seg, level) {
    const stone = level >= 3;
    const h = this.wallHeight(seg, level);
    if (!stone) {
      A.box(ctx, seg.x0, seg.y0, seg.x1, seg.y1, 0, h, '#9a6a38');
      if (!seg.tower) {
        const n = 4;
        for (let k = 0; k < n; k++) {
          const fx = seg.x1 - seg.x0 > 0.5 ? seg.x0 + ((k + 0.5) / n) * (seg.x1 - seg.x0) : (seg.x0 + seg.x1) / 2;
          const fy = seg.y1 - seg.y0 > 0.5 ? seg.y0 + ((k + 0.5) / n) * (seg.y1 - seg.y0) : (seg.y0 + seg.y1) / 2;
          const [px, py] = A.P(fx, fy, h);
          ctx.fillStyle = '#b07d45';
          ctx.beginPath(); ctx.moveTo(px - 3.5, py + 1.5); ctx.lineTo(px, py - 5); ctx.lineTo(px + 3.5, py + 1.5); ctx.closePath(); ctx.fill();
        }
      } else {
        A.box(ctx, seg.x0 - 0.04, seg.y0 - 0.04, seg.x1 + 0.04, seg.y1 + 0.04, h, h + 3, '#7a5129');
      }
    } else {
      A.box(ctx, seg.x0, seg.y0, seg.x1, seg.y1, 0, h, level >= 5 ? '#d3cbb8' : '#b9b1a1');
      const n = seg.tower ? 2 : 3;
      for (let k = 0; k < n; k++) {
        const t0 = k / n; const t1 = t0 + 0.5 / n;
        const lx = seg.x1 - seg.x0; const ly = seg.y1 - seg.y0;
        if (lx >= ly) A.box(ctx, seg.x0 + lx * t0, seg.y0, seg.x0 + lx * t1, seg.y1, h, h + 4, '#a39a89');
        else A.box(ctx, seg.x0, seg.y0 + ly * t0, seg.x1, seg.y0 + ly * t1, h, h + 4, '#a39a89');
      }
    }
  }

  // ---------- interactie ----------

  footprintCenter(b) {
    const size = BUILDINGS[b.type].size;
    return toWorld(b.x + size / 2, b.y + size / 2);
  }

  // het beeld dat drawBuilding voor dit gebouw tekent, met de schaal (null voor steigers)
  buildingImage(b) {
    if (b.level === 0) return null;
    const s3 = S3.get(b.type, b.level, this.state.civ, b.id, this.bVariant(b), this.treeNeed, b.r);
    if (s3) return { spr: s3, sc: 1 };
    return { spr: A.buildingSprite(b.type, b.level, this.team, this.state.civ, b.id, S3.has(b.type) ? 0 : this.treeNeed * bScale(b)), sc: bScale(b), flip: (b.r || 0) % 2 === 1 };
  }

  // raakt het punt (wereldpixels) het getekende gebouw? Kijkt naar de doorzichtigheid van het beeld rond dat punt.
  hitsBuilding(b, w) {
    const size = BUILDINGS[b.type].size;
    const c = toWorld(b.x + size / 2, b.y + size / 2);
    const im = this.buildingImage(b);
    if (!im) return Math.abs(w.x - c.x) < size * 22 && w.y < c.y + 6 && w.y > c.y - 30;
    const { spr, sc } = im;
    if (im.flip) w = { x: 2 * c.x - w.x, y: w.y }; // gespiegelde getekende versie
    const x0 = c.x - spr.ax * sc; const y0 = c.y - spr.ay * sc;
    const R = 2.5; // marge in wereldpixels: dunne torens en palen blijven raak te tikken
    if (w.x < x0 - R || w.y < y0 - R || w.x > x0 + spr.w * sc + R || w.y > y0 + spr.h * sc + R) return false;
    const cv = spr.cv; const kx = cv.width / (spr.w * sc); const ky = cv.height / (spr.h * sc);
    if (!this.pickCv) { this.pickCv = document.createElement('canvas'); this.pickCv.width = 8; this.pickCv.height = 8; this.pickCtx = this.pickCv.getContext('2d', { willReadFrequently: true }); }
    const g = this.pickCtx;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 8, 8);
    try { g.drawImage(cv, (w.x - R - x0) * kx, (w.y - R - y0) * ky, 2 * R * kx, 2 * R * ky, 0, 0, 8, 8); } catch { return true; }
    const d = g.getImageData(0, 0, 8, 8).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 165) return true; // slagschaduw op de grond (hooguit 60% dekking) telt niet
    return false;
  }

  // alle gebouwen onder dit punt, het voorste eerst (zelfde volgorde als het tekenen)
  buildingsAt(sx, sy) {
    const s = this.state;
    const w = this.cam.screenToWorld(sx, sy); const g = toGrid(w.x, w.y);
    const out = [];
    s.buildings.forEach((b, k) => {
      if (!isPlaced(b) || b.hide) return;
      const size = BUILDINGS[b.type].size;
      const foot = g.gx >= b.x && g.gx < b.x + size && g.gy >= b.y && g.gy < b.y + size;
      if (foot || this.hitsBuilding(b, w)) out.push({ b, d: b.x + b.y + size, k });
    });
    out.sort((a, b) => b.d - a.d || b.k - a.k);
    return out.map((o) => o.b);
  }

  pick(sx, sy) {
    const s = this.state;
    if (!s) return null;
    const w = this.cam.screenToWorld(sx, sy);
    const g = toGrid(w.x, w.y);
    const hits = this.buildingsAt(sx, sy);
    if (hits.length) {
      // staat het gekozen (of net nog gekozen) gebouw op deze plek, dan kiest een nieuwe tik het gebouw erachter, en zo rond.
      // 'Net nog' = zelfde plek binnen 8 s, ook als het paneel intussen dicht ging (gsm).
      const last = this.lastPick; const tnow = performance.now();
      const ref = hits.some((b) => b.id === this.selected) ? this.selected
        : last && tnow - last.t < 8000 && Math.hypot(sx - last.sx, sy - last.sy) < 24 ? last.id : null;
      const k = hits.findIndex((b) => b.id === ref);
      const b = k >= 0 ? hits[(k + 1) % hits.length] : hits[0];
      this.lastPick = { sx, sy, t: tnow, id: b.id };
      this.pickStack = hits.length > 1 ? hits.map((x) => x.id) : null;
      if (hits.length > 1 && k < 0) this.hintBehind();
      return b;
    }
    this.pickStack = null;
    // een muurtegel aanklikken = het muurpaneel
    const wall = s.buildings.find((b) => b.type === 'wall');
    if (wall && ((s.walls || []).length || (s.gates || []).length || s.wq)) {
      const set = wallSet(plannedWalls(s));
      for (const [dx, dy] of [[0, 0], [0, 0.35], [0.35, 0], [0.35, 0.35]]) {
        const i = Math.floor(g.gx + dx); const j = Math.floor(g.gy + dy);
        if (i >= T_MIN && j >= T_MIN && i < T_MAX && j < T_MAX && set.has(tileIndex(i, j))) {
          this.pickedWall = { i, j, gate: (s.gates || []).includes(tileIndex(i, j)) };
          return wall;
        }
      }
    }
    return null;
  }

  // eenmalige tip (hooguit 3 keer per toestel) wanneer er op de getikte plek meer dan één gebouw staat
  hintBehind() {
    let n = 0;
    try { n = Number(localStorage.getItem('rvdv-hint-behind')) || 0; } catch { /* geen opslag */ }
    if (n >= 3 || this.hintShown) return;
    this.hintShown = true;
    try { localStorage.setItem('rvdv-hint-behind', String(n + 1)); } catch { /* geen opslag */ }
    if (this.onNotice) this.onNotice('Hier staan meer gebouwen: tik nog eens, of kies bij "Ook op deze plek".', 'magnifier');
  }

  click(sx, sy, e, order) {
    if (!this.state) return;
    if (this.moveB) {
      // muis: klikken zet het gebouw meteen neer; aanraken: het gebouw gaat naar die plek (bevestigen met 'Zet hier')
      if (order) { this.cancelMove(); return; }
      this.moveB.gdx = 0; this.moveB.gdy = 0;
      this.updateMove(sx, sy);
      if (this.cam.lastType === 'mouse') this.dropMove();
      return;
    }
    const w = this.cam.screenToWorld(sx, sy);
    if (!this.calm && !this.battleMode) this.life.startle(w.x, w.y); // wie vlak bij je tik zit, vliegt of loopt weg
    const tnow = performance.now();
    const dbl = !order && this.lastTap && tnow - this.lastTap.t < 420 && Math.hypot(sx - this.lastTap.x, sy - this.lastTap.y) < 28;
    this.lastTap = { t: tnow, x: sx, y: sy };
    if (this.landMode) {
      const g = toGrid(w.x, w.y);
      if (this.onBuyLot) this.onBuyLot(Math.floor(g.gx / LAND.size), Math.floor(g.gy / LAND.size));
      return;
    }
    if (this.gateMode) {
      const g = toGrid(w.x, w.y);
      if (this.onGate) this.onGate(Math.floor(g.gx), Math.floor(g.gy));
      return;
    }
    if (this.wallMode) {
      const g = toGrid(w.x, w.y);
      const tile = { i: Math.floor(g.gx), j: Math.floor(g.gy) };
      if (!this.wallStart) { this.wallStart = tile; return; }
      const tiles = this.wallLine(this.wallStart, tile);
      this.wallStart = null;
      if (this.onWalls) this.onWalls(tiles, this.wallMode === 'remove');
      return;
    }
    if (this.placing) {
      const g = toGrid(w.x, w.y);
      const size = BUILDINGS[this.placing].size;
      const x = Math.floor(g.gx - (size - 1) / 2); const y = Math.floor(g.gy - (size - 1) / 2);
      if (canPlaceAt(this.state, this.placing, x, y) && this.onPlace) this.onPlace(this.placing, x, y, e && e.shiftKey, canRotate(this.placing) ? this.placeRot || 0 : 0);
      return;
    }
    // een groep in het veld kiezen
    if (!order) {
      const grp = this.pickGroup(w);
      if (grp) {
        const kind = this.groupFigureAt(grp, w);
        if (dbl) this.selectKind(kind);
        else if (Object.values(grp.units).reduce((a, b) => a + b, 0) <= 1) this.setSel({ type: 'group', id: grp.id });
        else this.setSel({ type: 'unit', id: grp.id, kind });
        return;
      }
    }
    const sel = this.sel;
    if (sel) {
      // dorpeling uit de stad + vondst = oogsten (kort uitstapje)
      if (sel.type === 'walker') {
        const node = this.pickNode(w);
        if (node) {
          const v = sel.w;
          this.pendingFrom = { node: node.id, gx: v.gx, gy: v.gy, walker: v };
          this.setSel(null);
          if (this.onHarvest) this.onHarvest(node, v);
          return;
        }
      }
      const target = this.pickTarget(w);
      if (target) { this.issue(sel, null, target); return; }
      if (!order) {
        const v = this.pickWalker(w);
        if (v) { if (dbl) this.selectAllVillagers(v); else this.setSel({ type: 'walker', w: v }); return; }
        const so = this.pickSoldier(w);
        if (so) { if (dbl) this.selectKind(so.kind, so); else this.setSel({ type: 'soldier', sid: so.id, kind: so.kind, gx: so.gx, gy: so.gy }); return; }
        const b = this.pick(sx, sy);
        if (b && b.type === 'tc' && ['group', 'unit', 'kind', 'army', 'groups'].includes(sel.type)) { this.issue(sel, null, { type: 'home' }); return; }
        if (b) { this.setSel(null); this.selected = b.id; this.selWall = b.type === 'wall' ? this.pickedWall : null; if (this.onSelect) this.onSelect(b); return; }
      }
      const g = toGrid(w.x, w.y);
      this.issue(sel, { x: g.gx, y: g.gy }, null);
      return;
    }
    const node = this.pickNode(w);
    if (node) {
      this.pendingFrom = null;
      if (this.onHarvest) this.onHarvest(node, null);
      return;
    }
    const v = this.pickWalker(w);
    if (v) { this.setSel({ type: 'walker', w: v }); return; }
    const so = this.pickSoldier(w);
    if (so) { this.setSel({ type: 'soldier', sid: so.id, kind: so.kind, gx: so.gx, gy: so.gy }); return; }
    this.pickedWall = null;
    const b = this.pick(sx, sy);
    this.selected = b ? b.id : null;
    this.selWall = b && b.type === 'wall' ? this.pickedWall : null;
    if (this.onSelect) this.onSelect(b);
  }

  // dubbelklik: alle troepen van die soort, thuis en in het veld
  selectKind(kind, at = null) {
    const s = this.state;
    const home = kind === 'villager' ? 0 : (s.units || {})[kind] || 0;
    const ids = (s.field || []).filter((g) => g.units[kind]).map((g) => g.id);
    const n = home + (s.field || []).reduce((a, g) => a + (g.units[kind] || 0), 0);
    if (!n) { this.setSel(null); return; }
    const d = tcDoor();
    this.setSel({ type: 'kind', kind, home, ids, n, gx: at ? at.gx : d.gx, gy: at ? at.gy : d.gy });
  }

  // ingedrukt houden: het hele leger (alle soldaten thuis en alle groepen soldaten in het veld)
  selectArmy() {
    const sel = this.armySel();
    this.setSel(sel);
    return !!sel;
  }

  armySel() {
    const s = this.state;
    const home = {};
    for (const k of ARMY_UNITS) if ((s.units || {})[k] > 0) home[k] = s.units[k];
    const ids = (s.field || []).filter((g) => !isVillagerGroup(g)).map((g) => g.id);
    const n = Object.values(home).reduce((a, b) => a + b, 0)
      + (s.field || []).filter((g) => ids.includes(g.id)).reduce((a, g) => a + Object.values(g.units).reduce((x, y) => x + y, 0), 0);
    return n ? { type: 'army', home, ids, n } : null;
  }

  // na een wijziging (training, sneuvelen, nieuwe groep) de selectie 'alle ...' bijwerken
  refreshMultiSel() {
    const sel = this.sel;
    const key = (x) => JSON.stringify([x.ids, x.n, x.home]);
    const before = key(sel);
    if (sel.type === 'kind') {
      const s = this.state;
      const home = sel.kind === 'villager' ? 0 : (s.units || {})[sel.kind] || 0;
      const ids = (s.field || []).filter((g) => g.units[sel.kind]).map((g) => g.id);
      const n = home + (s.field || []).reduce((a, g) => a + (g.units[sel.kind] || 0), 0);
      if (!n) { this.setSel(null); return; }
      Object.assign(sel, { home, ids, n });
    } else {
      const a = this.armySel();
      if (!a) { this.setSel(null); return; }
      Object.assign(sel, a);
    }
    if (key(sel) !== before && this.onSelChange) this.onSelChange(sel);
  }

  // ingedrukt houden = je hele leger kiezen
  longPress(sx, sy) {
    if (this.placing || this.landMode || this.wallMode || this.moveB || !this.state || this.battleMode) return false;
    if (!this.selectArmy()) return false;
    const w = this.cam.screenToWorld(sx, sy);
    this.pressMark = { x: w.x, y: w.y, at: performance.now() };
    if (navigator.vibrate) try { navigator.vibrate(30); } catch { /* geen trilfunctie */ }
    return false;
  }

  // ---------- gebouw verplaatsen (knop Verplaatsen in het gebouwpaneel) ----------
  // Het gebouw staat eerst doorschijnend op zijn eigen plek. Tik (of klik) op de nieuwe plek, of sleep het gebouw zelf;
  // met een muis zet een klik het meteen neer, op een aanraakscherm bevestig je met 'Zet hier' (dropMove).
  // Een gebouw dat opnieuw geplaatst moet worden (b.rp: het werd groter) begint op de dichtstbijzijnde vrije plek.
  startMove(b) {
    if (!b || b.type === 'tc' || b.type === 'wall') return;
    this.setSel(null);
    this.selected = b.id;
    const size = BUILDINGS[b.type].size;
    let x = b.x; let y = b.y;
    if (b.rp) { const p = placeNear(this.state, b.type, b.x, b.y, b.id); if (p) { x = p.x; y = p.y; } this.centerOnPos(x + size / 2, y + size / 2); }
    const r = b.r || 0;
    this.moveB = { id: b.id, size, x, y, r, rot: canRotate(b.type), ok: !!b.rp && !checkMove(this.state, b.id, x, y, r), same: !b.rp, rp: !!b.rp, gdx: 0, gdy: 0, sx: null, sy: null, dragging: false };
    if (this.onMoveChange) this.onMoveChange(this.moveB);
  }

  // het gebouw dat je verplaatst of neerzet een kwartslag draaien (knop Draaien of de toets R)
  rotateGhost() {
    const m = this.moveB;
    if (m && m.kind !== 'walls') {
      if (!m.rot) return false;
      m.r = (m.r + 1) & 3;
      this.checkMoveSpot(m);
      if (this.onMoveChange) this.onMoveChange(m);
      return true;
    }
    if (this.placing && canRotate(this.placing)) { this.placeRot = ((this.placeRot || 0) + 1) & 3; return true; }
    return false;
  }

  checkMoveSpot(m) {
    const b = this.state.buildings.find((q) => q.id === m.id);
    if (!b) { this.cancelMove(); return; }
    m.same = !b.rp && b.x === m.x && b.y === m.y && (m.r || 0) === (b.r || 0);
    m.ok = !m.same && !checkMove(this.state, m.id, m.x, m.y, m.r || 0);
  }

  // muurstukken (of een poort) verplaatsen: tiles = de tegels, (ai, aj) = het stuk waarop je tikte (ankerpunt)
  startWallMove(tiles, ai, aj, label) {
    if (!tiles || !tiles.length) return;
    this.setSel(null);
    this.selected = null;
    this.moveB = { kind: 'walls', tiles, ai, aj, label, size: 1, x: ai, y: aj, ok: false, same: true, gdx: 0, gdy: 0, sx: null, sy: null, dragging: false };
    if (this.onMoveChange) this.onMoveChange(this.moveB);
  }

  cancelMove() {
    if (!this.moveB) return;
    this.moveB = null;
    if (this.onMoveEnd) this.onMoveEnd();
  }

  updateMove(sx, sy) {
    const m = this.moveB;
    if (!m || !this.state) return;
    m.sx = sx; m.sy = sy;
    const w = this.cam.screenToWorld(sx + m.gdx, sy + m.gdy);
    const g = toGrid(w.x, w.y);
    const x = Math.floor(g.gx - m.size / 2 + 0.5); const y = Math.floor(g.gy - m.size / 2 + 0.5);
    const before = `${m.x},${m.y},${m.ok}`;
    m.x = x; m.y = y;
    if (m.kind === 'walls') {
      m.same = x === m.ai && y === m.aj;
      m.ok = !m.same && !checkMoveWalls(this.state, m.tiles, x - m.ai, y - m.aj);
    } else {
      this.checkMoveSpot(m);
      if (!this.moveB) return;
    }
    if (before !== `${m.x},${m.y},${m.ok}` && this.onMoveChange) this.onMoveChange(m);
  }

  // neerdrukken op het doorschijnende gebouw = het verslepen (in plaats van de kaart te verschuiven)
  grabMove(sx, sy) {
    const m = this.moveB;
    // met een muis volgt het gebouw de muis al en zet een klik het neer: niets vast te pakken
    if (!m || !this.state || this.cam.lastType === 'mouse') return false;
    const w = this.cam.screenToWorld(sx, sy);
    const g = toGrid(w.x, w.y);
    if (m.kind === 'walls') { // op een van de doorschijnende muurstukken
      const dx = m.x - m.ai; const dy = m.y - m.aj;
      const hit = m.tiles.some(([i, j]) => g.gx >= i + dx - 0.2 && g.gx < i + dx + 1.2 && g.gy >= j + dy - 0.2 && g.gy < j + dy + 1.2);
      if (!hit) return false;
      const c = toWorld(m.x + 0.5, m.y + 0.5); const sc = this.cam.worldToScreen(c.x, c.y);
      m.gdx = sc.x - sx; m.gdy = sc.y - sy;
      m.dragging = true;
      return true;
    }
    const c = toWorld(m.x + m.size / 2, m.y + m.size / 2);
    const b = this.state.buildings.find((q) => q.id === m.id);
    const h = b && b.level > 0 ? (SPRITE_H[b.type] || 55) : 30;
    const onFoot = g.gx >= m.x - 0.15 && g.gx < m.x + m.size + 0.15 && g.gy >= m.y - 0.15 && g.gy < m.y + m.size + 0.15;
    const onSprite = Math.abs(w.x - c.x) < m.size * 24 && w.y < c.y + 6 && w.y > c.y - h;
    if (!onFoot && !onSprite) return false;
    const sc = this.cam.worldToScreen(c.x, c.y);
    m.gdx = sc.x - sx; m.gdy = sc.y - sy;
    m.dragging = true;
    return true;
  }

  holdDrag(ph, sx, sy) {
    const m = this.moveB;
    if (!m) return;
    if (ph === 'move') this.updateMove(sx, sy);
    else { if (ph === 'end') this.updateMove(sx, sy); m.dragging = false; }
  }

  // neerzetten (enkel als de nieuwe plek mag); anders blijft de verplaatsstand open
  dropMove() {
    const m = this.moveB;
    if (!m) return;
    if (m.kind === 'walls') {
      if (!m.ok) {
        const why = m.same ? null : checkMoveWalls(this.state, m.tiles, m.x - m.ai, m.y - m.aj);
        if (this.onNotice) this.onNotice(why || 'Kies eerst een nieuwe plek voor de muur.');
        return;
      }
      this.moveB = null;
      if (this.onMoveWalls) this.onMoveWalls(m.tiles, m.x - m.ai, m.y - m.aj);
      if (this.onMoveEnd) this.onMoveEnd();
      return;
    }
    if (!m.ok) { if (this.onNotice) this.onNotice(m.same ? 'Kies eerst een nieuwe plek voor het gebouw.' : 'Daar kan het gebouw niet staan: kies vrije bouwgrond.'); return; }
    this.moveB = null;
    if (this.onMove) this.onMove(m.id, m.x, m.y, m.r || 0);
    if (this.onMoveEnd) this.onMoveEnd();
  }

  // tijdens het slepen: kaart mee laten schuiven aan de rand van het scherm
  moveEdgePan(dt) {
    const m = this.moveB;
    if (!m || !m.dragging || m.sx == null) return;
    const cam = this.cam; const e = 44;
    let vx = 0; let vy = 0;
    if (m.sx < e) vx = -1; else if (m.sx > cam.w - e) vx = 1;
    if (m.sy < e + 30) vy = -1; else if (m.sy > cam.h - e) vy = 1;
    if (!vx && !vy) return;
    const sp = (0.45 * dt) / cam.zoom;
    cam.x += vx * sp; cam.y += vy * sp;
    cam.clamp();
    this.updateMove(m.sx, m.sy);
  }

  // het gebouw op zijn nieuwe plek (doorschijnend), met een groene of rode voet
  drawMoveGhost(ctx, t, now) {
    const m = this.moveB;
    if (!m || !this.state) return;
    if (m.kind === 'walls') { this.drawWallGhost(ctx, m); return; }
    const b = this.state.buildings.find((q) => q.id === m.id);
    if (!b) { this.moveB = null; return; }
    const c = toWorld(m.x + m.size / 2, m.y + m.size / 2);
    const ok = m.ok || m.same;
    A.diamond(ctx, c.x, c.y, m.size * A.TW, m.size * A.TH, ok ? 'rgba(80,220,90,0.35)' : 'rgba(230,60,50,0.4)', ok ? '#5fe06a' : '#e64a3c');
    ctx.save();
    ctx.globalAlpha = ok ? 0.82 : 0.5;
    const sel = this.selected; this.selected = null;
    this.drawBuilding(ctx, { ...b, x: m.x, y: m.y, r: m.r || 0 }, null, t, now, false);
    this.selected = sel;
    ctx.restore();
  }

  // doorschijnende muurstukken op hun nieuwe plek: een blok per tegel (steen of hout volgens het muurniveau), groene of rode voet
  drawWallGhost(ctx, m) {
    const dx = m.x - m.ai; const dy = m.y - m.aj;
    const ok = m.ok || m.same;
    const wall = this.state.buildings.find((b) => b.type === 'wall');
    const stone = wall && wall.level >= 3;
    const gates = new Set(this.state.gates || []);
    const H = stone ? 20 : 17;
    const list = m.tiles.map(([i, j]) => ({ i: i + dx, j: j + dy, gate: gates.has(tileIndex(i, j)) })).sort((a, b) => a.i + a.j - (b.i + b.j));
    for (const q of list) {
      const c = toWorld(q.i + 0.5, q.j + 0.5);
      A.diamond(ctx, c.x, c.y, A.TW, A.TH, ok ? 'rgba(80,220,90,0.35)' : 'rgba(230,60,50,0.4)', ok ? '#5fe06a' : '#e64a3c');
    }
    ctx.save();
    ctx.globalAlpha = ok ? 0.8 : 0.5;
    for (const q of list) {
      const c = toWorld(q.i + 0.5, q.j + 0.5);
      const w = A.TW * 0.34; const hh = A.TH * 0.34; const h = q.gate ? H * 0.35 : H;
      const top = stone ? '#cfc7b6' : '#a87a48'; const left = stone ? '#a39b8a' : '#7f5a33'; const right = stone ? '#8a8373' : '#6b4a2a';
      ctx.fillStyle = left; ctx.beginPath(); ctx.moveTo(c.x - w, c.y); ctx.lineTo(c.x, c.y + hh); ctx.lineTo(c.x, c.y + hh - h); ctx.lineTo(c.x - w, c.y - h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = right; ctx.beginPath(); ctx.moveTo(c.x + w, c.y); ctx.lineTo(c.x, c.y + hh); ctx.lineTo(c.x, c.y + hh - h); ctx.lineTo(c.x + w, c.y - h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = top; ctx.beginPath(); ctx.moveTo(c.x, c.y - hh - h); ctx.lineTo(c.x + w, c.y - h); ctx.lineTo(c.x, c.y + hh - h); ctx.lineTo(c.x - w, c.y - h); ctx.closePath(); ctx.fill();
      if (q.gate) { ctx.strokeStyle = '#6b4224'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(c.x - w * 0.6, c.y - h - 2); ctx.lineTo(c.x + w * 0.6, c.y - h - 2); ctx.stroke(); }
    }
    ctx.restore();
  }

  // de figuren van een groep (hooguit 12) en waar ze nu lopen: in een rij langs hun route, rond gebouwen (motion.js Squad)
  squad(g, now = this.now) {
    let q = this.squads.get(g.id);
    if (!q) { q = new Squad(g.id); this.squads.set(g.id, q); }
    if (q.at === now && q.g === g) return q;
    // elke soort naar verhouding, van elke soort zeker één
    const cap = FX.LOW_POWER ? 7 : 12; const ks = Object.keys(g.units).filter((k) => g.units[k] > 0);
    const total = ks.reduce((a, k) => a + g.units[k], 0); const kinds = [];
    for (const k of ks) for (let i = total <= cap ? g.units[k] : Math.max(1, Math.round((g.units[k] / total) * cap)); i > 0; i--) kinds.push(k);
    const moving = !!g.pending && now < g.t1;
    const p = moving ? g : groupPos(g, now);
    q.update(kinds.slice(0, Math.max(cap, ks.length)), { x0: g.x0, y0: g.y0, x1: moving ? g.x1 : p.x, y1: moving ? g.y1 : p.y, t0: g.t0, t1: g.t1, moving }, now, this.walkGrid());
    q.at = now; q.g = g;
    return q;
  }

  // groep 'from' ging op in groep 'id' (doFieldJoin): haar figuren stappen gewoon naar de anderen toe
  joinSquads(id, from) {
    const a = this.squads.get(id); const b = this.squads.get(from);
    if (a && b) a.join(b);
    this.squads.delete(from);
  }

  // waar staat het eerste figuurtje van die soort in een groep?
  groupFigurePos(g, kind, now) {
    const q = this.squad(g, now);
    const f = q.figs.find((x) => x.k === kind) || q.figs[0] || q.head;
    return toWorld(f.x, f.y);
  }

  // welke soort staat er op die plek in een groep?
  groupFigureAt(g, w) {
    const q = this.squad(g);
    let best = q.figs[0] && q.figs[0].k; let bd = Infinity;
    for (const f of q.figs) {
      const p = toWorld(f.x, f.y);
      const d = Math.hypot(w.x - p.x, w.y - (p.y - 10));
      if (d < bd) { bd = d; best = f.k; }
    }
    return best;
  }

  selectAllVillagers(v) {
    const n = Math.min(40, this.state.villagers[v.job] || 0);
    if (n > 0) this.setSel({ type: 'villagers', job: v.job, n, gx: v.gx, gy: v.gy });
  }

  // rechte muurlijn tussen twee tegels (langs de langste richting)
  wallLine(a, b) {
    const out = [];
    if (Math.abs(b.i - a.i) >= Math.abs(b.j - a.j)) {
      const d = Math.sign(b.i - a.i) || 1;
      for (let i = a.i; i !== b.i + d; i += d) out.push([i, a.j]);
    } else {
      const d = Math.sign(b.j - a.j) || 1;
      for (let j = a.j; j !== b.j + d; j += d) out.push([a.i, j]);
    }
    return out.slice(0, WALL_TILE.maxPerOrder);
  }

  // een opdracht doorgeven (de server rekent het na en bewaart het)
  issue(sel, to, target) {
    if (!this.onFieldOrder) return;
    let mark = to ? { gx: to.x, gy: to.y } : this.targetPos(target);
    if (sel.type === 'group') this.onFieldOrder({ action: 'order', id: sel.id, to, target });
    else if (sel.type === 'unit') this.onFieldOrder({ action: 'split', id: sel.id, units: { [sel.kind]: 1 }, to, target });
    else if (sel.type === 'kind' || sel.type === 'army') {
      // thuis = één nieuwe groep; in het veld = elke groep (of het deel van die soort).
      // Alles in één bevel, in formatie (zoals ze nu staan) en aan het tempo van de traagste: samen aankomen.
      const s = this.state;
      const now = this.now;
      const parts = [];
      const goingHome = target && target.type === 'home';
      const door = tcDoor();
      // zit je aan het maximum aantal groepen? Dan gaan groepen die naast elkaar staan samen, zodat ook wie thuis is
      // of afgesplitst wordt mee kan (fieldRoom)
      const only = (g) => Object.keys(g.units).length === 1;
      const { joins, field } = sel.type === 'kind'
        ? fieldRoom(s, now, (f) => (!goingHome && (s.units || {})[sel.kind] > 0 ? 1 : 0) + f.filter((g) => g.units[sel.kind] && !only(g)).length, (g) => !!g.units[sel.kind] && only(g))
        : fieldRoom(s, now, () => (!goingHome && ARMY_UNITS.some((k) => (s.units || {})[k] > 0) ? 1 : 0), (g) => !isVillagerGroup(g));
      if (sel.type === 'kind') {
        const home = sel.kind === 'villager' ? 0 : (s.units || {})[sel.kind] || 0;
        if (home && !goingHome) parts.push({ op: { action: 'send', spec: { units: { [sel.kind]: home } }, from: { x: sel.gx, y: sel.gy } }, pos: { x: sel.gx, y: sel.gy }, units: { [sel.kind]: home } });
        for (const g of field) {
          if (!g.units[sel.kind]) continue;
          const op = only(g) ? { action: 'order', id: g.id } : { action: 'split', id: g.id, units: { [sel.kind]: g.units[sel.kind] } };
          parts.push({ op, pos: groupPos(g, now), units: { [sel.kind]: g.units[sel.kind] } });
        }
      } else {
        const home = {};
        for (const k of ARMY_UNITS) if ((s.units || {})[k] > 0) home[k] = s.units[k];
        if (Object.keys(home).length && !goingHome) parts.push({ op: { action: 'send', spec: { units: home } }, pos: { x: door.gx, y: door.gy }, units: home });
        for (const g of field) if (!isVillagerGroup(g)) parts.push({ op: { action: 'order', id: g.id }, pos: groupPos(g, now), units: g.units });
      }
      if (!parts.length) return;
      // formatie: dezelfde onderlinge ligging als nu, maar compact rond het doel
      const cx = parts.reduce((a, p) => a + p.pos.x, 0) / parts.length;
      const cy = parts.reduce((a, p) => a + p.pos.y, 0) / parts.length;
      const far = Math.max(0.001, ...parts.map((p) => Math.hypot(p.pos.x - cx, p.pos.y - cy)));
      const R = 0.8 + 0.3 * Math.sqrt(parts.length);
      const k = Math.min(1, R / far);
      const offs = [];
      parts.forEach((p, i) => {
        let ox = (p.pos.x - cx) * k; let oy = (p.pos.y - cy) * k;
        // staan ze (bijna) op dezelfde plek? dan een eigen plekje ernaast
        if (offs.some(([x, y]) => Math.hypot(x - ox, y - oy) < 0.5)) { ox += Math.cos(i * 2.4) * 0.6 * Math.sqrt(i); oy += Math.sin(i * 2.4) * 0.6 * Math.sqrt(i); }
        offs.push([ox, oy]);
      });
      const pace = parts.length > 1 ? Math.min(...parts.map((p) => Math.min(...Object.keys(p.units).map((u) => FIELD.speed[u] || 1)))) : null;
      const list = joins.map(([id, from]) => ({ action: 'join', id, from }));
      parts.forEach((p, i) => list.push({ ...p.op, to: to && { x: to.x + offs[i][0], y: to.y + offs[i][1] }, target, pace, keepSel: true }));
      if (this.onFieldOrders) this.onFieldOrders(list); else list.forEach((o) => this.onFieldOrder(o));
      if (sel.type === 'kind') this.selectKind(sel.kind); else this.selectArmy();
    }
    else if (sel.type === 'walker') { sel.w.leaving = true; this.onFieldOrder({ action: 'send', spec: { villager: sel.w.job }, from: { x: sel.w.gx, y: sel.w.gy }, to, target }); }
    else if (sel.type === 'soldier') this.onFieldOrder({ action: 'send', spec: { units: { [sel.kind]: 1 } }, from: { x: sel.gx, y: sel.gy }, to, target });
    else if (sel.type === 'soldiers') this.onFieldOrder({ action: 'send', spec: { units: { [sel.kind]: sel.n } }, from: { x: sel.gx, y: sel.gy }, to, target });
    else if (sel.type === 'villagers') {
      let left = sel.n; for (const w of this.walkers) if (left > 0 && w.job === sel.job) { w.leaving = true; left--; }
      this.onFieldOrder({ action: 'send', spec: { villager: sel.job, n: sel.n }, from: { x: sel.gx, y: sel.gy }, to, target });
    } else if (sel.type === 'groups') {
      // elke groep een eigen plekje rond het doel, zodat ze niet op elkaar staan
      sel.ids.forEach((id, k) => {
        const off = k === 0 ? [0, 0] : [Math.cos(k * 2.4) * 0.6 * Math.sqrt(k), Math.sin(k * 2.4) * 0.6 * Math.sqrt(k)];
        this.onFieldOrder({ action: 'order', id, to: to && { x: to.x + off[0], y: to.y + off[1] }, target });
      });
    }
    if (mark) this.orderMark = { ...mark, at: performance.now(), attack: !!(target && (target.type === 'boar' || target.type === 'camp' || target.type === 'deer')) };
  }

  targetPos(target) {
    if (!target) return null;
    const terr = this.terr;
    if (target.type === 'boar' || target.type === 'prey') { const b = terr.boars.find((x) => x.id === target.id); return b && { gx: b.x, gy: b.y }; }
    if (target.type === 'deer') { const D = this.state.xm && this.state.xm.deer; return D && { gx: D.x, gy: D.y }; }
    if (target.type === 'camp') return terr.camp && { gx: terr.camp.x, gy: terr.camp.y };
    if (target.type === 'dep') { const d = terr.deposits.find((x) => x.id === target.id); return d && { gx: d.x, gy: d.y }; }
    if (target.type === 'tree') return { gx: target.i + 0.5, gy: target.j + 0.5 };
    if (target.type === 'home') { const d = tcDoor(); return { gx: d.gx, gy: d.gy }; }
    return null;
  }

  // wat ligt er onder de muis dat je als doel kan kiezen?
  pickTarget(w) {
    const s = this.state;
    if (!s.terr) return null;
    const terr = this.terr;
    const now = this.now;
    const fighter = !this.selIsVillager();
    for (const b of fighter ? terr.boars : []) {
      if (!boarAlive(s, b.id, now) || !this.isVisible(b.x, b.y)) continue;
      const bp = this.boarPos(b); const p = toWorld(bp.x, bp.y);
      if (Math.abs(w.x - p.x) < 20 && w.y < p.y + 6 && w.y > p.y - 30) return { type: 'boar', id: b.id };
    }
    for (const b of terr.boars) { // een gedood dier: elke groep kan het slachten
      if (!preyLies(s, b.id, now) || !this.isExplored(b.x, b.y)) continue;
      const p = toWorld(b.x, b.y);
      if (Math.abs(w.x - p.x) < 20 && w.y < p.y + 12 && w.y > p.y - 34) return { type: 'prey', id: b.id };
    }
    if (fighter && deerHeld(s)) { // het gevangen rendier (kerstverhaal)
      const p = toWorld(s.xm.deer.x, s.xm.deer.y);
      if (Math.abs(w.x - p.x) < 44 && w.y < p.y + 24 && w.y > p.y - 46) return { type: 'deer' };
    }
    if (fighter && terr.camp && campAlive(s, now) && this.isExplored(terr.camp.x, terr.camp.y)) {
      const p = toWorld(terr.camp.x, terr.camp.y);
      if (Math.abs(w.x - p.x) < 68 && w.y < p.y + 30 && w.y > p.y - 52) return { type: 'camp' };
    }
    for (const d of terr.deposits) {
      if (depLeft(s, d) <= 0 || !this.isExplored(d.x, d.y)) continue;
      const p = toWorld(d.x, d.y);
      const top = d.kind === 'wood' ? 60 : 30;
      if (Math.abs(w.x - p.x) < 30 && w.y < p.y + 12 && w.y > p.y - top) return this.selIsVillager() ? { type: 'dep', id: d.id } : null;
    }
    if (this.selIsVillager()) {
      const g = toGrid(w.x, w.y + 16);
      const i = Math.floor(g.gx); const j = Math.floor(g.gy);
      if (this.isExplored(i + 0.5, j + 0.5) && canChop(s, i, j)) return { type: 'tree', i, j };
    }
    return null;
  }

  pickGroup(w) {
    let best = null; let bd = Infinity;
    for (const g of this.state.field || []) {
      const tol = Math.max(11, 15 / this.cam.zoom);
      for (const f of this.squad(g).figs) {
        const p = toWorld(f.x, f.y);
        if (!(Math.abs(w.x - p.x) < tol && w.y < p.y + 8 && w.y > p.y - 28)) continue;
        const d = Math.abs(w.x - p.x) + Math.abs(w.y - (p.y - 10));
        if (d < bd) { bd = d; best = g; }
      }
    }
    return best;
  }

  // soldaten thuis: in een rustige stad enkel zichtbaar (en aan te tikken) als je ze gekozen hebt
  showSoldiers() {
    if (!this.calm || this.battleMode) return true;
    const sl = this.sel;
    return !!sl && ['soldier', 'soldiers', 'kind', 'army'].includes(sl.type);
  }

  pickSoldier(w) {
    if (!this.showSoldiers()) return null;
    let best = null; let bd = Infinity;
    const tol = Math.max(9, 12 / this.cam.zoom);
    for (const so of this.soldierSpots()) {
      const p = toWorld(so.gx, so.gy);
      if (Math.abs(w.x - p.x) < tol && w.y < p.y + 5 && w.y > p.y - 24) {
        const d = Math.abs(w.x - p.x) + Math.abs(w.y - (p.y - 10));
        if (d < bd) { bd = d; best = so; }
      }
    }
    return best;
  }

  updateCursor() {
    let c = 'grab';
    if (this.landMode || this.wallMode) { this.canvas.style.cursor = 'crosshair'; return; }
    if (this.hoverW && this.state && !this.placing) {
      if (this.sel) c = this.pickTarget(this.hoverW) ? 'pointer' : 'crosshair';
      else if (this.pickGroup(this.hoverW) || this.pickNode(this.hoverW)) c = 'pointer';
    }
    this.canvas.style.cursor = c;
  }

  // ---------- oorlogsmist ----------

  updateFog(now) {
    const s = this.state;
    this.fogAt = now;
    if (this.battleMode || !s || !s.terr) { this.explored = null; this.visibleArr = null; this.mist.update(() => 2); return; } // enkel de rand van de kaart
    const ex = exploredNow(s, now);
    // je eigen stad (bouwgrond, muren en alles erbinnen) en een rand errond zie je altijd
    const vis = homeSight(s).slice();
    for (const g of s.field || []) {
      const p = groupPos(g, now);
      const r = groupVision(g);
      for (let j = Math.floor(p.y - r); j <= Math.ceil(p.y + r); j++) {
        for (let i = Math.floor(p.x - r); i <= Math.ceil(p.x + r); i++) {
          if (i < T_MIN || j < T_MIN || i >= T_MAX || j >= T_MAX) continue;
          if (Math.hypot(i + 0.5 - p.x, j + 0.5 - p.y) <= r) vis[tileIndex(i, j)] = 1;
        }
      }
    }
    this.explored = ex;
    this.visibleArr = vis;
    if (!this.mist.update((i, j) => { const k = tileIndex(i, j); return vis[k] ? 2 : exHas(ex, i, j) ? 1 : 0; })) return;
    // tegels die volledig in het donker liggen (ook hun buren): daar hoeven we geen bomen of decor te tekenen
    const dark = new Uint8Array(T_W * T_W);
    const seen = (i, j) => i < T_MIN || j < T_MIN || i >= T_MAX || j >= T_MAX ? false : vis[tileIndex(i, j)] === 1 || exHas(ex, i, j);
    for (let j = T_MIN; j < T_MAX; j++) {
      for (let i = T_MIN; i < T_MAX; i++) {
        let lit = false;
        for (let dj = -1; dj <= 1 && !lit; dj++) for (let di = -1; di <= 1; di++) if (seen(i + di, j + dj)) { lit = true; break; }
        if (!lit) dark[tileIndex(i, j)] = 1;
      }
    }
    this.dark = dark;
  }

  isExplored(gx, gy) {
    if (!this.explored) return true;
    return exHas(this.explored, Math.floor(gx), Math.floor(gy));
  }

  isVisible(gx, gy) {
    if (!this.visibleArr) return true;
    const i = Math.floor(gx); const j = Math.floor(gy);
    if (i < T_MIN || j < T_MIN || i >= T_MAX || j >= T_MAX) return false;
    return this.visibleArr[tileIndex(i, j)] === 1;
  }

  // De grond met alle boomschaduwen erop, als één laag. Wordt enkel opnieuw samengesteld als het bos,
  // de stand van de zon of de duisternis merkbaar verandert; per beeld is het dan één enkele kopie.
  // de aankleding opnieuw maken als er gebouwd is of de zon verder staat
  townDress(segs, wallLevel, light) {
    const s = this.state;
    const len = 0.75 + Math.min(0.7, Math.abs(light.hour - 13) / 8);
    const alpha = 0.26 * (1 - light.dark * 0.75);
    const lk = `${Math.round(len * 10)}|${Math.round(alpha * 40)}`;
    if (this.dressState !== s || this.dressLight !== lk) {
      this.dressState = s; this.dressLight = lk;
      const key = dressKey(s, `${lk}|${wallLevel}`);
      if (!this.dress || this.dress.key !== key) {
        // (ook waar nog gemetseld wordt of waar puin ligt, komt geen aankleding)
        const wallTiles = [...wallSet(plannedWalls(s)), ...(s.rub ? [...s.rub.w, ...s.rub.g.flat()] : [])].map((t) => { const q = tileOf(t); return [q.i, q.j]; });
        this.dress = buildDress({ state: s, seed: this.seed, wallTiles, shadows: (g) => this.drawShadows(g, segs, wallLevel, light, null) });
        this.dress.key = key;
      }
    }
    return this.dress;
  }

  groundLayer(light, dress = null) {
    const len = 0.75 + Math.min(0.7, Math.abs(light.hour - 13) / 8);
    const alpha = 0.26 * (1 - light.dark * 0.75);
    const key = `${this.treeKey}|${Math.round(len * 10)}|${Math.round(alpha * 40)}|${dress ? dress.key : '-'}`;
    const L = this.groundComp;
    if (L && L.key === key) return L.cv;
    const gnd = this.ground;
    const cv = L ? L.cv : document.createElement('canvas');
    if (cv.width !== gnd.cv.width || cv.height !== gnd.cv.height) { cv.width = gnd.cv.width; cv.height = gnd.cv.height; }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(gnd.cv, 0, 0);
    g.setTransform(BAKE, 0, 0, BAKE, -this.groundOrigin.x * BAKE, -this.groundOrigin.y * BAKE);
    this.paintTreeShadows(g, null, len, alpha);
    if (dress) {
      g.setTransform(BAKE, 0, 0, BAKE, -this.groundOrigin.x * BAKE, -this.groundOrigin.y * BAKE);
      g.drawImage(dress.cv, dress.x, dress.y, dress.W, dress.H);
    }
    this.groundComp = { cv, key, len, alpha };
    return cv;
  }

  // schaduwen van de bomen op de grond (R = enkel dit stuk, null = alles)
  paintTreeShadows(g, R, len, alpha) {
    if (alpha < 0.02) return;
    g.beginPath();
    const Ls = 26 * (Math.round(len * 10) / 10);
    const rx = Ls * 0.55 + 6;
    const a = Math.atan2(SUN_SHADOW[1], SUN_SHADOW[0]); // richting van de zon (zelfde als de 3D-beelden)
    const ox = Math.cos(a) * Ls * 0.54; const oy = Math.sin(a) * Ls * 0.54;
    for (const d of this.visTrees) {
      const p = toWorld(d.gx, d.gy);
      const ex = p.x + 4 + ox; const ey = p.y + 2 + oy;
      if (R && (ex < R.x0 - rx || ex > R.x1 + rx || ey < R.y0 - 8 || ey > R.y1 + 8)) continue;
      g.moveTo(ex + rx * Math.cos(a), ey + rx * Math.sin(a));
      g.ellipse(ex, ey, rx, 5, a, 0, Math.PI * 2);
    }
    g.fillStyle = `rgba(20,32,8,${Math.round(alpha * 40) / 40})`;
    g.fill('nonzero');
  }

  // Ingezoomd: de grond in scherpe stukken op schermresolutie (zie groundhd.js), over de gebakken grond heen.
  drawGroundHD(ctx, vis, dress) {
    const need = this.cam.zoom * this.cam.dpr;
    if (!GH.hdTier(need) || !this.groundComp) return;
    if (!this.hdg) this.hdg = new GH.HDGround();
    const L = this.groundComp;
    const o = this.groundOrigin;
    const bounds = { x0: o.x, y0: o.y, x1: o.x + this.ground.W, y1: o.y + this.ground.H };
    const ISO = [A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0];
    // Een nieuw stuk tekenen gebeurt aan één stuk door (op een trage gsm tientallen ms): tijdens het slepen of knijpen
    // voelt dat als haperen. Op een aanraakscherm (GH.SMALL: kleinere stukken) dus geen nieuwe stukken zolang de kaart
    // beweegt en nog 250 ms erna (dan zie je even de gebakken grond), en geen wissel van resolutie tijdens het knijpen.
    // Daarna één per beeld. Met een muis: tijdens het slepen één per 3 beelden, anders twee.
    // Net na het opstarten (eerste 1,2 s) nog geen: dan is er al genoeg te doen en de gebakken grond staat er al;
    // zolang er 3D-beelden laden ook maar af en toe één.
    const cam = this.cam;
    const moving = cam.dragging || cam.pinch;
    const pn = performance.now();
    this.hdTick = (this.hdTick || 0) + 1;
    if (!this.hdFrom) this.hdFrom = pn + 1200;
    let maxNew;
    if (pn < this.hdFrom) maxNew = 0;
    else if (GH.SMALL) maxNew = moving || pn - cam.movedAt < 250 ? 0 : S3.busy() ? (this.hdTick % 3 === 0 ? 1 : 0) : 1;
    else maxNew = moving || S3.busy() ? (this.hdTick % 3 === 0 ? 1 : 0) : 2;
    this.hdPending = this.hdg.draw(ctx, vis, need, bounds, L.key, (g, R, S) => {
      this.paintGround(g, R, S);
      this.paintTreeShadows(g, R, L.len, L.alpha);
      if (dress) dress.paint(g, R, S);
      // fijne korrel over alles (stenen, aarde, gras), enkel binnen het gebied
      const WM = g.getTransform();
      g.save();
      g.transform(...ISO); g.beginPath(); g.rect(T_MIN, T_MIN, T_W, T_W); g.setTransform(WM); g.clip();
      g.globalCompositeOperation = 'overlay';
      for (const [pat, a] of GH.hdPatterns(g, 'grain', S)) { g.globalAlpha = a; g.fillStyle = pat; g.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0); }
      g.restore();
    }, 8, maxNew, GH.SMALL && !!cam.pinch);
  }

  // ligt er in beeld ergens mist? (anders hoeft die laag niet getekend te worden)
  // Als het tekenen te traag gaat, tekenen we op een iets lagere resolutie zodat alles vlot blijft bewegen.
  // Tijdens het laden (3D-beelden, scherpe grondstukken) zegt de beeldsnelheid niets over het toestel: dan niet meten.
  // Twee resoluties (zie Camera): cam.quality terwijl de kaart beweegt en cam.qStill als ze stilstaat. Bewegen moet vlot
  // zijn (traag = minder dan ±40 beelden/s én het tekenen zelf kost veel; een gsm in energiebesparing geeft er sowieso maar
  // 30: dat is geen reden om wazig te tekenen). Stilstaand mag het trager (pas onder ±26 beelden/s zakt de resolutie):
  // dan ziet de speler details, en een scherp beeld is daar belangrijker. Gaat het vlot, dan gaat de resolutie stap per
  // stap omhoog (tot de echte pixeldichtheid van het scherm); een stap die te traag bleek, proberen we pas na een minuut opnieuw.
  adaptQuality(dt) {
    if (!(dt > 0) || dt > 250) return;
    if (this.throttled || S3.busy() || this.hdPending > 0) return; // deze beelden niet meetellen (maar ook niet opnieuw beginnen)
    const cam = this.cam;
    const now = performance.now();
    const mode = cam.moving(now) ? 'm' : 's';
    // vlak na een wissel (andere resolutie, begin of einde van een gebaar) niet meten
    if (mode !== this.qMode || cam.dpr !== this.qDpr) { this.qMode = mode; this.qDpr = cam.dpr; this.qSkip = 6; }
    if (this.qSkip > 0) { this.qSkip--; return; }
    const M = this.qStat || (this.qStat = { m: {}, s: {} });
    const st = M[mode];
    st.frame = st.frame ? st.frame * 0.94 + dt * 0.06 : dt;
    const w = this.workMs || 0;
    st.work = st.work ? st.work * 0.94 + w * 0.06 : w;
    st.n = (st.n || 0) + 1;
    st.ms = (st.ms || 0) + dt;
    if (st.n < 30 || st.ms < 2500) return;
    const reset = () => { st.n = 0; st.ms = 0; st.frame = 0; st.work = 0; };
    const key = mode === 'm' ? 'quality' : 'qStill';
    const q = cam[key];
    // traag = minder dan ±40 beelden per seconde én veel rekenwerk (of heel traag). Op een gsm (aanraakscherm) is het
    // vullen van de pixels (GPU) vaak de rem en niet het rekenwerk: daar volstaat minder dan ±33 beelden per seconde.
    const slow = mode === 'm'
      ? st.frame > Math.max(25, FX.frameMs * 1.4) && (st.work > 8 || st.frame > (TOUCH ? 30 : 40))
      : st.frame > Math.max(38, FX.frameMs * 2.2) && (st.work > 12 || st.frame > 50);
    const fail = this.qFail || (this.qFail = {});
    if (slow && q > 0.55) {
      fail[key] = { q, at: now };
      cam[key] = Math.max(0.55, Math.round((q - 0.15) * 100) / 100);
      cam.quality = Math.min(cam.quality, cam.qStill); // stilstaand nooit minder scherp dan bewegend
      reset();
    } else if (q < 1 && st.ms > (mode === 'm' ? 6000 : 3000) && st.frame < FX.frameMs * (mode === 'm' ? 1.12 : 1.6) && st.work < (mode === 'm' ? 6 : 10)) {
      const up = Math.min(1, Math.round((q + 0.15) * 100) / 100);
      const f = fail[key];
      if (!f || f.q > up + 0.01 || now - f.at > 60000) { cam[key] = up; cam.qStill = Math.max(cam.qStill, cam.quality); reset(); }
    }
  }

  // Raakt dit vak (wereldpixels) het scherm? Wat er helemaal buiten valt, tekenen we niet: de browser gooit het toch weg, maar
  // elke opdracht kost rekentijd. ruim = zoveel keer het scherm erbij aan elke kant.
  onScr(x, y, w, h, ruim = 0) {
    const S = this.scr; const mx = (S.x1 - S.x0) * ruim; const my = (S.y1 - S.y0) * ruim;
    return x < S.x1 + mx && x + w > S.x0 - mx && y < S.y1 + my && y + h > S.y0 - my;
  }

  viewRect(m = 140) {
    const a = this.cam.screenToWorld(0, 0);
    const b = this.cam.screenToWorld(this.cam.w, this.cam.h);
    return { x0: a.x - m, y0: a.y - m, x1: b.x + m, y1: b.y + m + 60 };
  }

  pickNode(w) {
    let best = null; let bd = Infinity;
    for (const n of this.state.nodes || []) {
      if (n.claimed) continue;
      const p = toWorld(n.gx, n.gy);
      const top = n.kind === 'tree' ? 62 : 30;
      const tol = Math.max(18, 14 / this.cam.zoom);
      if (Math.abs(w.x - p.x) < tol && w.y < p.y + 10 && w.y > p.y - top) {
        const d = Math.abs(w.x - p.x) + Math.abs(w.y - (p.y - top / 2));
        if (d < bd) { bd = d; best = n; }
      }
    }
    return best;
  }

  pickWalker(w) {
    if (this.calm && !this.battleMode) return null; // rustige stad: geen dorpelingen te zien
    let best = null; let bd = Infinity;
    const tol = Math.max(9, 13 / this.cam.zoom);
    for (const v of this.walkers) {
      if (!(v.wait <= 0 || v.phase === 'work' || v.job === 'idle')) continue;
      const p = toWorld(v.gx, v.gy);
      if (Math.abs(w.x - p.x) < tol && w.y < p.y + 5 && w.y > p.y - 22) {
        const d = Math.abs(w.x - p.x) + Math.abs(w.y - (p.y - 9));
        if (d < bd) { bd = d; best = v; }
      }
    }
    return best;
  }

  // ---------- tekenen ----------

  draw(t, dt, now) {
    const w0 = performance.now();
    // Liep het vorige beeld halverwege op een fout (bv. een afbeelding die onbruikbaar werd, zie canvasloss.js), dan kan de
    // tekenstand blijven hangen (een clip, doorzichtigheid, een save zonder restore): opnieuw beginnen met een schone stand.
    if (this.midFrame) CL.resetCtx(this.ctx);
    this.midFrame = true;
    this.drawFrame(t, dt, now);
    this.midFrame = false;
    this.workMs = performance.now() - w0;
  }

  drawFrame(t, dt, now) {
    const ctx = this.ctx;
    const cam = this.cam;
    cam.resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = this.mist.light ? MIST_LIGHT : MIST; // de nevel achter de kaart
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.gfxLost) this.renewGfx();
    if (!this.state || !this.ground) return;
    this.now = now;
    this.frameT = t;
    dt = Math.min(dt, 100);
    if (Math.floor(t / 1000) !== this.lightSecond) { this.lightSecond = Math.floor(t / 1000); this.light = FX.daylight(); }
    const light = this.light;
    const night = light.dark;
    const calm = this.calm && !this.battleMode;
    // gsm: tijdens een gebaar (en 300 ms erna) geen scherpere 3D-beelden laten renderen (zie S3.setHold)
    // Figuren en gebouwen altijd voor de scherpste (stilstaande) stand. Op een lichte gsm hooguit 2 beeldpunten per punt op het scherm,
    // ook als het canvas zelf fijner is (tot 3): op zo'n klein scherm zie je dat nauwelijks, en anders moest een gsm die het tekenen
    // vlot aankon álle beelden nog eens maken in een maat die twee keer zoveel geheugen en rekenwerk kost.
    S3.setNeedScale((FX.LOW_POWER ? Math.min(2, cam.stillDpr()) : cam.stillDpr()) / cam.dpr);
    if (GH.SMALL) S3.setHold(cam.dragging || !!cam.pinch || performance.now() - cam.movedAt < 300);
    const ta = calm ? 0 : t; // tijd voor sfeerbeweging (water, bomen, vlaggen): stil in een rustige stad
    if (!calm) {
      this.updateWalkers(dt, t);
      this.updateSoldiers(dt, t);
      this.clouds.update(dt);
    }
    this.particles.update(dt);
    this.adaptQuality(dt);
    if (this.moveB && this.moveB.dragging) this.moveEdgePan(dt);
    if (this.battleMode ? !this.fogAt : now - this.fogAt > ((this.state.field || []).length ? 120 : 1000) || now < this.fogAt) this.updateFog(now); // (zonder groep in het veld verandert de mist niet)
    cam.apply(ctx);
    const gnd = this.ground;
    const vis = this.viewRect(2);
    this.mist.backdrop(ctx, vis);
    const s = this.state;
    const wall = s.buildings.find((b) => b.type === 'wall');
    const wallLevel = wall ? Math.max(wall.level, (s.walls || []).length || (s.gates || []).length ? 1 : 0) : 0;
    const segs = this.wallSegments(wallLevel);
    // aankleding (straten, paadjes, tuintjes, zachte schaduwen) zit mee in de grondafbeelding; in een slag gewone schaduwen
    const dress = this.battleMode ? null : this.townDress(segs, wallLevel, light);
    drawSub(ctx, this.groundLayer(this.light, dress), BAKE, this.groundOrigin.x, this.groundOrigin.y, gnd.W, gnd.H, vis);
    this.drawGroundHD(ctx, vis, dress);
    if (this.lifeNew) { this.lifeNew = false; this.life.reset(this.groundCiv, this.battleMode); }
    if (!calm) { drawWater(ctx, this.lakeComps, t, vis, cam.zoom * cam.dpr, FX.LOW_POWER); this.life.update(dt, t, vis, cam.zoom * cam.dpr, light); this.life.night = night; }
    this.drawPond(ctx, ta);
    if (!calm) this.life.drawWater(ctx);
    drawReeds(ctx, this.reeds, ta, vis, cam.zoom * cam.dpr);

    const v = this.viewRect();
    const inView = (p) => p.x > v.x0 && p.x < v.x1 && p.y > v.y0 && p.y < v.y1;
    // figuren buiten beeld: niet tekenen, en dus ook geen (scherpe) beelden voor hen laten maken
    const f0 = this.figView = this.viewRect(24); const shown = (gx, gy) => { const x = (gx - gy) * 32; const y = (gx + gy) * 16; return x > f0.x0 && x < f0.x1 && y > f0.y0 && y < f0.y1 + 40; };
    this.treeMip = cam.zoom * cam.dpr < 0.95;
    this.treeNeed = cam.zoom * cam.dpr;
    this.scr = { x0: vis.x0, y0: vis.y0, x1: vis.x1, y1: vis.y1 - 60 }; // wat er echt te zien is (onScr); viewRect kijkt onderaan 60 verder
    this.treeImgs = []; // beelden van de bomen in dit beeld: per soort één keer opzoeken
    if (this.battleMode) this.underlay(ctx, t, now, inView); // slagveld: opstelplaats en looplijnen op de grond
    else if (this.placing || this.moveB) this.drawGrid(ctx); else this.drawBuildArea(ctx);
    if (this.landMode) this.drawLandLots(ctx);
    this.modeTip = null; // tekst bij de muis (drawModeTip)
    if (this.wallMode) this.drawWallPreview(ctx);
    if (this.gateMode) this.drawGatePreview(ctx);
    this.drawWallSel(ctx, t);
    if (!dress) this.drawShadows(ctx, segs, wallLevel, light, vis);

    const items = [];
    const gates = segs.filter((q) => q.gateTile);
    const groups = []; // groepen in het veld met hun figuren
    const nodes = s.nodes || [];
    const dark = this.dark;
    const inDark = (gx, gy) => {
      if (!dark) return false;
      const i = Math.floor(gx); const j = Math.floor(gy);
      return i >= T_MIN && j >= T_MIN && i < T_MAX && j < T_MAX && dark[tileIndex(i, j)] === 1;
    };
    for (const d of this.decor) { const p = d.p || (d.p = toWorld(d.gx, d.gy)); if (inView(p) && !inDark(d.gx, d.gy)) items.push({ depth: d.gx + d.gy, kind: 'decor', d }); }
    const chopping = new Set((s.field || []).filter((g) => g.work && g.work.type === 'chop').map((g) => `${g.work.i},${g.work.j}`));
    for (const tr of this.visTrees) {
      if (dark && dark[tileIndex(tr.i, tr.j)] === 1) continue;
      const p = tr.p || (tr.p = toWorld(tr.gx, tr.gy));
      if (!inView(p)) continue;
      if (nodes.some((n) => Math.hypot(n.gx - tr.gx, n.gy - tr.gy) < 1)) continue;
      items.push({ depth: tr.gx + tr.gy, kind: 'tree', tr, shake: chopping.has(`${tr.i},${tr.j}`) });
    }
    for (const st of this.stumps) if (inView(toWorld(st.gx, st.gy))) items.push({ depth: st.gx + st.gy - 0.3, kind: 'stump', st });
    for (const n of nodes) if (inView(toWorld(n.gx, n.gy))) items.push({ depth: n.gx + n.gy, kind: 'node', n });
    for (const hv of s.harvests || []) {
      const pos = this.harvesterPos(hv, now);
      if (pos && shown(pos.gx, pos.gy)) items.push({ depth: gateDepth(gates, pos.gx, pos.gy), kind: 'harvester', hv, pos });
    }
    for (const b of s.buildings) {
      if (!isPlaced(b) || b.hide) continue;
      const size = BUILDINGS[b.type].size;
      items.push({ depth: b.x + b.y + size, kind: 'building', b });
    }
    // een muurtegel staat precies tussen wat ervoor en wat erachter ligt (i + j + 1); een poort iets later (gateDepth in motion.js)
    this.wallView = this.viewRect(90);
    for (const seg of segs) items.push({ depth: (seg.x0 + seg.x1) / 2 + (seg.y0 + seg.y1) / 2 + (seg.tile ? 0.01 : 0.2), kind: 'wall', seg });
    for (const q of this.wallSites(now)) items.push({ depth: q.i + q.j + 1 + (q.rubble ? -0.2 : 0.01), kind: 'wallsite', q });
    if (dress) for (const p of dress.props) if (inView(toWorld(p.gx, p.gy))) items.push({ depth: p.depth, kind: 'prop', p });
    if (!calm) for (const w of this.walkers) if ((w.wait <= 0 || w.phase === 'work' || w.job === 'idle') && shown(w.gx, w.gy)) items.push({ depth: gateDepth(gates, w.gx, w.gy), kind: 'walker', w });
    if (this.showSoldiers()) for (const sol of this.soldierSpots()) if (shown(sol.gx, sol.gy)) items.push({ depth: gateDepth(gates, sol.gx, sol.gy), kind: 'soldier', sol });
    this.life.items(items, shown, calm);
    if (s.terr && !this.battleMode) {
      const terr = this.terr;
      for (const d of terr.deposits) {
        const grow = depLeft(s, d) <= 0 ? depGrowth(s, d, now) : null;
        if ((depLeft(s, d) <= 0 && !grow) || !this.isExplored(d.x, d.y) || !inView(toWorld(d.x, d.y))) continue;
        items.push({ depth: d.x + d.y, kind: 'deposit', d, grow });
      }
      const scene = this.fightScene(now);
      this.fighting = scene;
      for (const sc of scene) for (const u of sc.units) if (!u.gone) items.push({ depth: u.x + u.y, kind: 'fighter', u, sc });
      const busyBoar = new Set(scene.filter((sc) => sc.f.foe.type === 'boar').map((sc) => sc.f.foe.id));
      for (const b of terr.boars) if (preyLies(s, b.id, now) && this.isExplored(b.x, b.y)) items.push({ depth: b.x + b.y, kind: 'prey', b });
      for (const b of terr.boars) {
        if (!boarAlive(s, b.id, now) || busyBoar.has(b.id)) continue;
        const bp = this.boarPos(b);
        if (!this.isVisible(bp.x, bp.y)) continue;
        items.push({ depth: bp.x + bp.y, kind: 'boar', b, bp });
      }
      if (s.xm && s.xm.deer && s.xm.deer.n && inView(toWorld(s.xm.deer.x, s.xm.deer.y))) this.deerItems(items, s.xm.deer, scene.some((sc) => sc.f.foe.type === 'deer'), now);
      if (terr.camp && this.isExplored(terr.camp.x, terr.camp.y)) items.push({ depth: terr.camp.x + terr.camp.y, kind: 'camp' });
      this.boats = this.boatsNow().filter((bt) => this.isExplored(bt.gx, bt.gy) && shown(bt.gx, bt.gy)); for (const bt of this.boats) items.push({ depth: bt.depth, kind: 'boat', bt });
      const raid = this.raidParty(now);
      if (raid && this.isExplored(raid.x, raid.y)) for (let i = 0; i < raid.q.figs.length; i++) { const f = raid.q.figs[i]; if (shown(f.x, f.y)) items.push({ depth: gateDepth(gates, f.x, f.y), kind: 'raid', f, i }); }
      for (const g of s.field || []) {
        if (g.fight && scene.some((sc) => sc.f.id === g.fight)) continue;
        const q = this.squad(g, now);
        groups.push([g, q]);
        for (const f of q.figs) if (shown(f.x, f.y)) items.push({ depth: gateDepth(gates, f.x, f.y), kind: 'gfig', g, f, q });
      }
      this.fightEffects(scene, now);
    }
    if (this.battleMode) this.battleItems(items, now, inView); // troepen, puin en tenten op het slagveld
    items.sort((a, b) => a.depth - b.depth);

    const jobs = new Map(s.builds.map((j) => [j.bid, j]));
    this.emitT += dt;
    const emit = this.emitT > 380;
    if (emit) this.emitT = 0;
    this.drawOrderMark(ctx, t);
    this.drawPressMark(ctx);
    for (const [g, q] of groups) this.drawGroupGround(ctx, g, q, t, now);
    this.baseT = ctx.getTransform(); // voor drawTree
    for (const it of items) {
      switch (it.kind) {
        case 'decor': this.drawDecor(ctx, it.d, ta); break;
        case 'prop': drawProp(ctx, it.p); break;
        case 'tree': this.drawTree(ctx, it.tr, t, it.shake); break;
        case 'stump': this.drawStump(ctx, it.st); break;
        case 'wall': this.drawWallPiece(ctx, it.seg, wallLevel); break;
        case 'wallsite': this.drawWallSite(ctx, it.q, t, emit); break;
        case 'building':
          if (this.moveB && it.b.id === this.moveB.id) { ctx.save(); ctx.globalAlpha = 0.35; this.drawBuilding(ctx, it.b, jobs.get(it.b.id), t, now, false); ctx.restore(); } else this.drawBuilding(ctx, it.b, jobs.get(it.b.id), t, now, emit);
          break;
        case 'walker': this.drawWalker(ctx, it.w, t); break;
        case 'node': this.drawNode(ctx, it.n, t, emit); break;
        case 'harvester': this.drawHarvester(ctx, it.hv, it.pos, t, emit); break;
        case 'deposit': if (it.grow) this.drawRegrowth(ctx, it.d, it.grow); else this.drawDeposit(ctx, it.d, t); break;
        case 'boar': this.drawBoar(ctx, it.b, it.bp, t); break;
        case 'prey': this.drawPrey(ctx, it.b, t); break;
        case 'camp': this.drawCamp(ctx, t, now); break;
        case 'deer': this.drawDeer(ctx, it.D, it.busy, t, now); break;
        case 'captor': { const p = toWorld(it.x, it.y); A.person(ctx, p.x, p.y, { ...XBARB(it.i), s: 1.05, face: it.face, phase: t * 0.003 + it.i }); break; }
        case 'raid': this.drawRaid(ctx, it.f, it.i, t); break;
        case 'boat': drawShip(ctx, it.bt, ta); break;
        case 'gfig': this.drawGroupFigure(ctx, it.g, it.f, it.q, t); break;
        case 'fighter': this.drawFighter(ctx, it.u, it.sc, t, now); break;
        case 'x': it.draw(ctx); break;
        default: { const p = toWorld(it.sol.gx, it.sol.gy); this.drawSoldier(ctx, it.sol, p.x, p.y, ta); }
      }
    }
    this.drawSelXray(ctx, t);
    for (const [g, q] of groups) this.drawGroupInfo(ctx, g, q, t, now, emit);
    if (this.squads.size > groups.length + 12) for (const id of this.squads.keys()) if (id !== 'raid' && !(s.field || []).some((g) => g.id === id)) this.squads.delete(id);
    this.movers.sweep();

    // vuurwerk bij een nieuw tijdperk
    const pn = performance.now();
    this.fireworks = this.fireworks.filter((f) => { if (pn >= f.at) { this.particles.firework(f.x, f.y); return false; } return true; });
    this.particles.draw(ctx);
    if (!calm) {
      this.clouds.drawShadows(ctx, 0.12 * (1 - night));
      this.life.drawAir(ctx, night);
    }
    this.mist.draw(ctx, vis);

    // licht en donker
    if (!FX.LOW_POWER) FX.grade(ctx, this.canvas.width, this.canvas.height, light);
    FX.applyLight(ctx, this.canvas.width, this.canvas.height, light);
    cam.apply(ctx);
    if (night > 0.05) this.drawNightLights(ctx, t, night, segs, wallLevel);
    if (!calm && night > 0.4) { this.life.drawNight(ctx, night); drawGlints(ctx, this.lakeComps, t, vis, cam.zoom * cam.dpr, night * 0.8); }

    if (this.placing === 'harbor') this.drawShoreSpots(ctx, t);
    if (this.placing && this.hoverTile) this.drawGhost(ctx);
    if (this.moveB) this.drawMoveGhost(ctx, t, now);
    for (const b of s.buildings) {
      const job = jobs.get(b.id);
      if (!job || !isPlaced(b)) continue;
      const c = this.footprintCenter(b);
      this.drawProgress(ctx, c.x, c.y - (b.level === 0 ? 50 : (SPRITE_H[b.type] || 60)), job, now);
    }
    if (wall && jobs.has(wall.id)) this.drawWallProgress(ctx, jobs.get(wall.id), now);
    if (s.wq) { // het muurstuk waar de metselaars aan werken
      const w = wallWork(s)[0]; const p = w.q.t.map(tileOf); const c = toWorld(p.reduce((a, q) => a + q.i, 0) / p.length + 0.5, p.reduce((a, q) => a + q.j, 0) / p.length + 0.5);
      this.drawProgress(ctx, c.x, c.y - 42, w, now);
    }
    this.drawWorkProgress(ctx, now);
    this.drawDepositLabels(ctx, now);
    if (this.fighting && this.fighting.length) this.drawProjectiles(ctx, this.fighting, now);
    if (this.battleMode) this.overlay(ctx, t, now);
    this.drawHover(ctx);
    this.drawSelMarker(ctx, t);
    if (this.landMode) this.drawLandLabel(ctx);
    if (this.modeTip) this.drawModeTip(ctx);
  }

  // gekozen muurstuk of poort: gouden tegel op de grond
  drawWallSel(ctx, t) {
    const w = this.selWall;
    if (!w || this.selected == null) return;
    const pulse = 0.55 + Math.sin(t * 0.006) * 0.25;
    ctx.save();
    ctx.transform(A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0);
    // een poort: beide tegels
    const g = w.gate ? gateList(this.state).find((x) => x.tiles.some(([a, b]) => a === w.i && b === w.j)) : null;
    const t0 = g ? g.tiles[0] : [w.i, w.j]; const t1 = g ? g.tiles[g.tiles.length - 1] : [w.i, w.j];
    const bw = t1[0] - t0[0] + 1.16; const bh = t1[1] - t0[1] + 1.16;
    ctx.fillStyle = `rgba(255,215,90,${pulse * 0.45})`; ctx.fillRect(t0[0] - 0.08, t0[1] - 0.08, bw, bh);
    ctx.strokeStyle = `rgba(255,232,140,${pulse + 0.25})`; ctx.lineWidth = 0.07; ctx.strokeRect(t0[0] - 0.08, t0[1] - 0.08, bw, bh);
    ctx.restore();
  }

  // gouden pijl boven het gekozen gebouw of muurstuk (altijd bovenop, zodat je ziet wat je koos)
  drawSelMarker(ctx, t) {
    const s = this.state;
    let p = null; let h = 0;
    if (this.selWall && this.selected != null) {
      p = toWorld(this.selWall.i + 0.5, this.selWall.j + 0.5); h = this.selWall.gate ? 52 : 40;
    } else if (this.selected != null) {
      const b = s.buildings.find((x) => x.id === this.selected);
      if (!b || !isPlaced(b)) return;
      p = this.footprintCenter(b); h = (b.level > 0 ? (SPRITE_H[b.type] || 58) : 36) + 8;
    }
    if (!p) return;
    if (this.selWall) {
      // de tegel zelf, bovenop de muur, met een gouden rand
      const pulse = 0.65 + Math.sin(t * 0.006) * 0.25;
      ctx.save();
      ctx.shadowColor = 'rgba(255,210,80,0.9)'; ctx.shadowBlur = 6;
      A.diamond(ctx, p.x, p.y, A.TW + 6, A.TH + 3, null, `rgba(255,228,120,${pulse})`);
      ctx.lineWidth = 2.4; ctx.stroke();
      ctx.restore();
    }
    const y = p.y - h + Math.sin(t * 0.006) * 3;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
    ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = '#5a3a0c'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(p.x - 8, y - 11); ctx.lineTo(p.x + 8, y - 11); ctx.lineTo(p.x, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // poort maken: de tegel onder de muis groen (kan) of rood (kan niet)
  drawGatePreview(ctx) {
    const h = this.hoverTile;
    if (!h) return;
    const i = Math.floor(h.gx); const j = Math.floor(h.gy);
    const err = checkPlaceGate(this.state, i, j);
    const span = !err ? gateSpan(plannedWalls(this.state), i, j) : null;
    ctx.save();
    ctx.transform(A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0);
    ctx.fillStyle = err ? 'rgba(230,90,70,0.45)' : 'rgba(120,230,110,0.5)';
    for (const [a, b] of span ? span.tiles : [[i, j]]) ctx.fillRect(a + 0.06, b + 0.06, 0.88, 0.88);
    ctx.restore();
    const p = toWorld(i + 0.5, j + 0.5);
    const txt = err && !/grondstoffen/.test(err) ? 'Hier kan geen poort' : err ? 'Niet genoeg grondstoffen' : 'Poort hier maken';
    this.modeTip = { x: p.x, y: p.y - 44, txt, ok: !err };
  }

  // Tekst bij de muis tijdens het plaatsen van muren of een poort. De gekleurde tegels liggen op de grond (onder muren en
  // gebouwen), maar deze tekst komt helemaal bovenop: anders verdwijnt ze achter een poortgebouw of een toren.
  drawModeTip(ctx) {
    const { x, y, txt, ok } = this.modeTip;
    ctx.font = '700 11px Inter, sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(txt).width + 16;
    ctx.fillStyle = 'rgba(28,20,12,0.88)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y, w, 20, 8); ctx.fill();
    ctx.fillStyle = ok ? '#ffe28a' : '#ffb4a4'; ctx.fillText(txt, x, y + 14);
  }

  // ---------- wildernis tekenen ----------

  treeSpr(k) {
    return this.treeSprites[k] || (this.treeSprites[k] = NAT.treeSprite(k));
  }

  // Wind: enkel het blad beweegt, stam en takken staan vast. Het 3D-beeld 'sway' heeft twee lagen naast elkaar (links wat
  // stilstaat, rechts het losse blad); de rechterlaag helt over vanaf de onderkant van de kruin en trilt een beetje. Een vlaag
  // trekt traag over het land, dus niet elke boom beweegt even hard. Uitgezoomd zie je dat niet: dan de gewone boom.
  drawTree(ctx, tr, t, shake) {
    const p = tr.p || (tr.p = toWorld(tr.gx, tr.gy)); const k = tr.kind ?? tr.v; const need = this.treeNeed;
    let im = this.treeImgs[k];
    if (!im) { const sway = need > 1.35 ? S3.getProp('sway', k, need) : null; im = this.treeImgs[k] = { sway, d3: sway ? null : S3.getProp('tree', k, need > 1.35 ? 0 : need) }; }
    // 3D-boom (zelfde stijl als de gebouwen); de schaduw zit al in de grondlaag
    const sw = im.sway;
    if (sw) {
      const w = sw.w / 2; const cw = sw.cv.width / 2; const ch = sw.cv.height; const x = p.x - sw.ax; const y = p.y - sw.ay;
      if (!this.onScr(x - 4, y, w + 8, sw.h)) return;
      ctx.drawImage(sw.cv, 0, 0, cw, ch, x, y, w, sw.h);
      let lean = 0; let dx = 0; let dy = 0;
      if (!this.calm) {
        const q = tr.gx * 1.7 + tr.gy * 2.3;
        const gust = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.00042 - (tr.gx + tr.gy * 0.4) * 0.42)) ** 2;
        lean = (0.5 + Math.sin(t * 0.0011 + q) * 0.7 + Math.sin(t * 0.0027 + q * 1.7) * 0.35) * gust;
        dx = Math.sin(t * 0.0043 + q * 2.1) * 0.16 * gust; dy = Math.sin(t * 0.0036 + q) * 0.22 * gust;
      }
      if (shake) lean += Math.sin(t * 0.05) * 1.8; // er hakt iemand in de stam
      const top = sw.ay * 0.72; const c = lean / top; const yb = p.y - sw.ay * 0.28; // onderkant van de kruin: daar geen uitslag
      // (de stand van de kaart rechtstreeks zetten en terugzetten: er zijn veel bomen, en save/transform/restore kost meer)
      const B = this.baseT;
      ctx.setTransform(B.a, B.b, B.c - c * B.a, B.d - c * B.b, B.e + (c * yb + dx) * B.a + dy * B.c, B.f + (c * yb + dx) * B.b + dy * B.d);
      ctx.drawImage(sw.cv, cw, 0, cw, ch, x, y, w, sw.h);
      ctx.setTransform(B.a, B.b, B.c, B.d, B.e, B.f);
      return;
    }
    const d3 = im.d3;
    if (d3) { if (this.onScr(p.x - d3.ax, p.y - d3.ay, d3.w, d3.h)) ctx.drawImage(d3.cv, p.x - d3.ax, p.y - d3.ay, d3.w, d3.h); return; }
    const spr = this.treeSpr(k);
    if (this.onScr(p.x - spr.ax, p.y - spr.ay, spr.w, spr.h)) ctx.drawImage(this.treeMip ? spr.small : spr.cv, p.x - spr.ax, p.y - spr.ay, spr.w, spr.h);
  }

  drawStump(ctx, st) {
    const p = toWorld(st.gx, st.gy);
    if (A.prop3d(ctx, 'stump', Math.floor(st.gx * 7 + st.gy * 3) & 7, p.x, p.y, 0.9)) return;
    ctx.fillStyle = 'rgba(20,30,10,0.25)'; ctx.beginPath(); ctx.ellipse(p.x + 1, p.y, 6, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6b4523'; ctx.fillRect(p.x - 3.5, p.y - 4, 7, 4);
    ctx.fillStyle = '#d9b27a'; ctx.beginPath(); ctx.ellipse(p.x, p.y - 4, 3.5, 1.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a07a46'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.ellipse(p.x, p.y - 4, 1.8, 0.8, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // Een wild dier (per volk een ander, beastOf) scharrelt rond zijn plek: een paar seconden stappen, dan even stilstaan (elk zijn eigen ritme).
  // 'Looptijd' tau loopt enkel tijdens het draven (zacht vertrekken en stoppen); de plek volgt uit tau zoals vroeger uit de tijd.
  boarWalk(b) {
    const t = this.frameT || 0;
    const P = 9000 + (b.id % 5) * 1300; const W = 0.5; // een cyclus: de helft draven, de rest wroeten
    const tt = t + b.id * 2711;
    const n = Math.floor(tt / P); const q = (tt - n * P) / P;
    const e = q < W ? q / W : 1;
    const tau = (n + e * e * (3 - 2 * e)) * P * W;
    const v = q < W ? 6 * e * (1 - e) : 0; // snelheid t.o.v. gewoon draven (0 = stil)
    return { tau, moving: v > 0.35 };
  }

  boarPos(b) {
    const { tau } = this.boarWalk(b);
    return { x: b.x + Math.sin(tau * 0.00035 + b.id * 1.7) * 0.55, y: b.y + Math.cos(tau * 0.00028 + b.id) * 0.4 };
  }

  drawBoar(ctx, b, bp, t) {
    const p = toWorld(bp.x, bp.y);
    const { moving } = this.boarWalk(b);
    const mv = this.movers.get(`b${b.id}`).step(bp.x, bp.y, t, 'a', 1.3);
    FIG.beast(ctx, p.x, p.y, { look: beastOf(this.state.civ).look, s: 1.3, walking: moving && mv.moving, phase: moving && mv.moving ? mv.phase : t * 0.0016 + b.id, face: mv.face });
  }

  // een gedood dier dat nog geslacht moet worden: ligt op zijn zij, met een gouden ring en een kaartje erboven
  drawPrey(ctx, b, t) {
    const p = toWorld(b.x, b.y);
    const busy = (this.state.field || []).some((g) => g.work && g.work.type === 'cut' && g.work.id === b.id);
    if (!busy) {
      const pulse = 0.5 + Math.sin(t * 0.004 + b.id) * 0.5;
      ctx.strokeStyle = `rgba(255,220,110,${0.35 + pulse * 0.4})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 20 + pulse * 3, 10 + pulse * 1.5, 0, 0, Math.PI * 2); ctx.stroke();
    }
    FIG.beast(ctx, p.x, p.y, { look: beastOf(this.state.civ).look, s: 1.3, dead: true, face: [0, 7, 2, 3][b.id % 4] });
    if (busy) return;
    const k = depScale(this.cam.zoom); const img = this.resImg.food;
    ctx.save(); ctx.translate(p.x, p.y - 22 + Math.sin(t * 0.004) * 1.5); ctx.scale(k, k);
    ctx.font = '700 9px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const txt = `+${WILD.boar.loot.food}`; const w = Math.round(ctx.measureText(txt).width + 27);
    ctx.fillStyle = 'rgba(28,20,12,0.86)'; ctx.beginPath(); ctx.roundRect(-w / 2, -16, w, 16, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(240,200,130,0.6)'; ctx.lineWidth = 0.8; ctx.stroke();
    if (img && img.complete) ctx.drawImage(img, -w / 2 + 5, -13.5, 11, 11);
    ctx.fillStyle = '#fff3d6'; ctx.fillText(txt, -w / 2 + 19, -4.8);
    ctx.restore();
  }

  drawDeposit(ctx, d, t) {
    const w = toWorld(d.x, d.y);
    ctx.save(); ctx.translate(w.x, w.y); ctx.scale(1.25, 1.25);
    this.drawDepositInner(ctx, d, t);
    ctx.restore();
  }

  // Leeggehaald, maar het groeit terug (g = depGrowth): stronken met jonge eikjes, of struiken zonder bessen, die groter worden.
  drawRegrowth(ctx, d, g) {
    const w = toWorld(d.x, d.y);
    ctx.save(); ctx.translate(w.x, w.y); ctx.scale(1.25, 1.25);
    if (d.kind === 'wood') {
      for (const [dx, dy, sc] of [[-12, 2, 1.75], [10, 0, 1.6], [-1, 9, 1.85]]) {
        if (!A.prop3d(ctx, 'stump', (dx + 20) % 8, dx, dy, 1)) { ctx.fillStyle = '#6b4523'; ctx.fillRect(dx - 3.5, dy - 4, 7, 4); }
        A.broadleaf(ctx, dx + 7, dy + 2, sc * (0.22 + 0.6 * g.p), 0.15);
      }
    } else for (const [dx, dy] of [[-12, 0], [0, -5], [11, 1], [-4, 8], [8, 9]]) A.bush(ctx, dx, dy, 1.5 * (0.4 + 0.55 * g.p));
    ctx.restore();
  }

  drawDepositInner(ctx, d, t) {
    const p = { x: 0, y: 0 };
    if (d.kind === 'gold') {
      if (A.prop3d(ctx, 'gold', d.id % 8, p.x - 8, p.y + 2, 2.4)) { A.prop3d(ctx, 'gold', (d.id + 2) % 8, p.x + 9, p.y + 4, 1.8); A.prop3d(ctx, 'gold', (d.id + 5) % 8, p.x, p.y + 9, 1.3); } else {
        A.rock(ctx, p.x - 8, p.y + 2, 2.8); A.rock(ctx, p.x + 9, p.y + 4, 2.1); A.rock(ctx, p.x, p.y + 8, 1.6);
        ctx.fillStyle = '#f2c230';
        for (const [dx, dy, r] of [[-12, -9, 2.2], [-5, -13, 1.8], [2, -7, 2], [10, -3, 1.6], [-1, 2, 1.5], [6, -9, 1.3]]) { ctx.beginPath(); ctx.arc(p.x + dx, p.y + dy, r, 0, Math.PI * 2); ctx.fill(); }
      }
      const tw = Math.sin(t * 0.005 + d.id * 3);
      if (tw > 0.5) { ctx.fillStyle = `rgba(255,255,230,${(tw - 0.5) * 2})`; ctx.fillRect(p.x - 6, p.y - 15, 2, 2); ctx.fillRect(p.x + 3, p.y - 9, 1.6, 1.6); }
    } else if (d.kind === 'stone') {
      A.rock(ctx, p.x - 10, p.y + 1, 3.2); A.rock(ctx, p.x + 7, p.y, 2.8); A.rock(ctx, p.x - 1, p.y + 9, 2.2); A.rock(ctx, p.x + 13, p.y + 7, 1.5);
    } else if (d.kind === 'wood') {
      for (const [dx, dy, sc] of [[-12, 2, 1.75], [10, 0, 1.6], [-1, 9, 1.85]]) A.broadleaf(ctx, p.x + dx, p.y + dy, sc, 0.15);
      if (!A.prop3d(ctx, 'logs', 0, p.x + 20, p.y + 11, 0.8)) {
        ctx.strokeStyle = '#7a5129'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(p.x + 14 - i, p.y + 12 - i * 3); ctx.lineTo(p.x + 26 - i, p.y + 9 - i * 3); ctx.stroke(); }
        ctx.lineCap = 'butt';
      }
    } else {
      for (const [dx, dy] of [[-12, 0], [0, -5], [11, 1], [-4, 8], [8, 9]]) {
        if (A.prop3d(ctx, 'berry', (dx + 20) % 3, p.x + dx, p.y + dy, 0.85)) continue;
        A.bush(ctx, p.x + dx, p.y + dy, 1.6);
        ctx.fillStyle = '#d6324a';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(p.x + dx - 3 + i * 2, p.y + dy - 4 - (i % 2) * 2, 1.1, 0, Math.PI * 2); ctx.fill(); }
      }
    }
  }

  drawCamp(ctx, t, now) {
    const s = this.state;
    const c = this.terr.camp;
    const w = toWorld(c.x, c.y);
    ctx.save(); ctx.translate(w.x, w.y); ctx.scale(1.3, 1.3);
    this.drawCampInner(ctx, t, now, s);
    ctx.restore();
  }

  drawCampInner(ctx, t, now, s) {
    const p = { x: 0, y: 0 };
    const busy = (this.fighting || []).some((sc) => sc.f.foe.type === 'camp');
    if (!campAlive(s, now) && A.prop3d(ctx, 'campruin', 0, p.x, p.y)) { // platgebrand (3D): as, verkoolde palen en ingezakte hutten
      if (!this.calm) { A.smoke(ctx, p.x - 26, p.y - 12, t, 3, 0.9); A.smoke(ctx, p.x + 22, p.y - 14, t, 5, 0.7); A.smoke(ctx, p.x + 2, p.y + 4, t, 7, 0.6); }
      return;
    }
    if (!campAlive(s, now)) {
      ctx.fillStyle = 'rgba(30,25,20,0.55)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 54, 26, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.fillStyle = '#2a2018'; ctx.fillRect(p.x + Math.cos(a) * 44 - 1.5, p.y + Math.sin(a) * 20 - 5, 3, 5); }
      A.smoke(ctx, p.x, p.y - 4, t, 7, 0.8);
      return;
    }
    // dorp uit vooraf getekende lagen (achterkant en voorkant van de palissade), daartussen vuur en barbaren
    const spr = campSprites();
    // 3D (zelfde stijl als de stad) zodra beide lagen klaar zijn, anders de getekende versie
    const cm = ctx.getTransform(); const cneed = Math.hypot(cm.a, cm.b);
    const b3 = S3.getProp('campback', 0, cneed); const f3 = b3 && S3.getProp('campfront', 0, cneed);
    if (b3 && f3) ctx.drawImage(b3.cv, -b3.ax, -b3.ay, b3.w, b3.h);
    else ctx.drawImage(spr.back, -spr.w / 2, -spr.ay, spr.w, spr.h);
    A.fire(ctx, p.x - 4, p.y + 4, 1.15, t);
    A.smoke(ctx, p.x - 26, p.y - 30, t, 3, 0.7);
    A.smoke(ctx, p.x + 24, p.y - 34, t, 5, 0.7);
    A.flag(ctx, p.x + 44, p.y - 2, 32, '#1c1c1c', t, 1);
    ctx.fillStyle = '#eee'; ctx.beginPath(); ctx.arc(p.x + 51, p.y - 30, 2.2, 0, Math.PI * 2); ctx.fill();
    A.flag(ctx, p.x - 50, p.y - 4, 28, '#5a1a12', t + 700, 0.9);
    if (!busy) {
      // zoveel barbaren als er echt wonen (tot 12 figuren; het aantal staat erboven)
      const n = Math.min(12, Math.max(1, campSize(s)));
      const spots = [[-30, 8, 0], [26, 8, 2], [8, -14, 4], [-14, 16, 1], [36, -8, 3], [-40, -4, 5],
        [12, 18, 1], [-22, -12, 2], [44, 6, 4], [-48, 10, 3], [0, 4, 5], [20, -4, 0]];
      for (let i = 0; i < n; i++) {
        const [dx, dy, ph] = spots[i];
        // kijken naar het midden van het kamp
        A.person(ctx, p.x + dx, p.y + dy + Math.sin(t * 0.004 + ph) * 0.4, { s: 1.05, body: ph % 2 ? '#4f3a2a' : '#5b4636', weapon: ph === 2 || ph === 5 ? 'spear' : 'sword', barb: true, skin: 1 + (ph % 3), face: FIG.octantScreen(-dx, -dy) });
      }
    }
    if (b3 && f3) ctx.drawImage(f3.cv, -f3.ax, -f3.ay, f3.w, f3.h);
    else ctx.drawImage(spr.front, -spr.w / 2, -spr.ay, spr.w, spr.h);
    if (!busy) {
      // hoeveel barbaren wonen hier? (altijd zichtbaar, zodat je weet waar je aan begint)
      const txt = `${Math.max(1, campSize(s))} barbaren`;
      ctx.font = '700 9px Inter, sans-serif'; ctx.textAlign = 'center';
      const tw = ctx.measureText(txt).width + 18;
      ctx.fillStyle = 'rgba(60,14,8,0.82)'; ctx.beginPath(); ctx.roundRect(-tw / 2, -78, tw, 14, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(240,190,120,0.5)'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = '#ffe9c9'; ctx.fillText(txt, 4, -68);
      ctx.strokeStyle = '#ffe9c9'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-tw / 2 + 5, -74); ctx.lineTo(-tw / 2 + 11, -68); ctx.moveTo(-tw / 2 + 11, -74); ctx.lineTo(-tw / 2 + 5, -68); ctx.stroke();
    }
  }

  // ---------- het gevangen rendier (kerstverhaal, XMAS in rules.js) ----------
  // het rendier in de sneeuw, met zijn bewakers eromheen; vrij = het vliegt weg (een paar seconden) en het kampje blijft leeg
  deerItems(items, D, busy, now) {
    const gone = D.free && now - D.free > 6000;
    if (D.free && now - D.free > 60000) return; // de sneeuw smelt
    if (!gone || D.free) items.push({ depth: D.x + D.y - 0.6, kind: 'deer', D, busy });
    if (D.free || busy) return;
    for (let i = 0; i < Math.min(12, D.n); i++) {
      const a = (i / Math.min(12, D.n)) * Math.PI * 2 + 0.5; const r = 1.15 + (i % 2) * 0.28; const x = D.x + Math.cos(a) * r; const y = D.y + Math.sin(a) * r;
      items.push({ depth: x + y, kind: 'captor', x, y, i, face: FIG.octant(Math.cos(a), Math.sin(a)) });
    }
  }

  drawDeer(ctx, D, busy, t, now) {
    const p = toWorld(D.x, D.y); const el = D.free ? now - D.free : -1;
    if (D.free) {
      if (el < 6000) { const f = el / 6000; ctx.save(); ctx.globalAlpha = Math.min(1, (1 - f) * 2); A.prop3d(ctx, 'xdeer', 1, p.x + f * f * 170, p.y - Math.sin(f * Math.PI * 0.5) * 190, 1); ctx.restore(); if (Math.random() < 0.4) this.particles.sparkle(p.x + f * f * 170, p.y - 20 - Math.sin(f * Math.PI * 0.5) * 190, 2); }
      return;
    }
    if (!A.prop3d(ctx, 'xdeer', 0, p.x, p.y, 1)) { ctx.fillStyle = '#eef4fa'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 34, 17, 0, 0, Math.PI * 2); ctx.fill(); }
    const txt = busy ? 'Bevrijd het rendier!' : `${D.n} kerstbarbaren`; ctx.font = '700 9px Inter, sans-serif'; ctx.textAlign = 'center'; const tw = ctx.measureText(txt).width + 14; const y = p.y - 62 - Math.sin(t * 0.003) * 1.5;
    ctx.fillStyle = 'rgba(140,20,28,0.9)'; ctx.beginPath(); ctx.roundRect(p.x - tw / 2, y, tw, 14, 7); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.8; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillText(txt, p.x, y + 10);
  }

  // ---------- gevechten ----------

  // waar staat elk mannetje in elk gevecht, en hoeveel levens heeft het nog?
  fightScene(now) {
    const s = this.state;
    const out = [];
    for (const f of (s.terr && s.terr.fights) || []) {
      const groups = (s.field || []).filter((g) => g.fight === f.id);
      if (!groups.length) continue;
      const r = runFight(f, now, true);
      let ax = 0; let ay = 0;
      for (const g of groups) { const p = groupPos(g, now); ax += p.x; ay += p.y; }
      ax /= groups.length; ay /= groups.length;
      let fx; let fy;
      if (f.foe.type === 'boar') {
        const b = this.terr.boars.find((x) => x.id === f.foe.id);
        fx = b ? b.x : ax + 0.8; fy = b ? b.y : ay;
      } else {
        const c = f.foe.type === 'deer' ? (s.xm && s.xm.deer) || { x: ax + 1, y: ay } : this.terr.camp; const d = Math.hypot(c.x - ax, c.y - ay) || 1;
        fx = ax + ((c.x - ax) / d) * 1.1; fy = ay + ((c.y - ay) / d) * 1.1;
      }
      let ux = fx - ax; let uy = fy - ay; const dl = Math.hypot(ux, uy) || 1; ux /= dl; uy /= dl;
      if (dl < 0.7) { ax = fx - ux * 0.8; ay = fy - uy * 0.8; }
      const px = -uy; const py = ux;
      const units = [];
      // de eerste anderhalve seconde stormen beide kanten op elkaar af
      const charge = Math.max(0, 1 - (now - f.t0) / FIELD.engageMs);
      const place = (list, side, cx, cy) => list.forEach((u, i) => {
        const per = 6;
        const row = Math.floor(i / per); const col = (i % per) - Math.min(per - 1, list.length - 1 - row * per) / 2 + (row % 2) * 0.25;
        const back = side ? 1 : -1;
        const gap = row * 0.42 + charge * charge * (side ? 1.6 : 0.6);
        const x = cx + ux * back * gap + px * col * 0.44 + ((i * 37) % 7 - 3) * 0.02;
        const y = cy + uy * back * gap + py * col * 0.44 + ((i * 53) % 7 - 3) * 0.02;
        const gone = u.died != null && now - u.died > 4500;
        units.push({ side, i, xm: f.foe.type === 'deer', k: u.k, hp: u.hp, max: maxHp(u.k), died: u.died, x, y, gone, charging: charge > 0.05, ux: side ? -ux : ux, uy: side ? -uy : uy });
      });
      place(r.a, 0, ax + ux * 0.1, ay + uy * 0.1);
      place(r.b, 1, fx - ux * 0.1, fy - uy * 0.1);
      // treffers van de komende 0,4 s: daarvoor vliegen de pijlen al
      const ranged = [...f.a, ...f.b].some((u) => UNITS[u.k] && UNITS[u.k].ranged);
      const future = ranged ? runFight(f, now + 400, true).events.filter((e) => e.t > now - 50) : [];
      out.push({ f, r, units, future });
    }
    return out;
  }

  // treffers: stofjes en vonken bij wie geraakt wordt
  fightEffects(scene, now) {
    const from = this.lastFightNow || now;
    this.lastFightNow = now;
    if (now <= from) return;
    for (const sc of scene) {
      for (const e of sc.r.events) {
        if (e.t <= from || e.t > now) continue;
        const u = sc.units.find((x) => x.side !== e.side && x.i === e.target);
        if (!u) continue;
        const p = toWorld(u.x, u.y);
        if (e.kill) this.particles.dust(p.x, p.y - 4, 4); else this.particles.sparks(p.x, p.y - 10, 2);
      }
    }
  }

  drawFighter(ctx, u, sc, t, now) {
    const p = toWorld(u.x, u.y);
    const face = FIG.octant(u.ux, u.uy); // (ux, uy) = richting naar de vijand, in tegels
    const dead = u.died != null && u.died <= now;
    if (dead) {
      // gesneuveld: valt om en vervaagt
      const age = Math.min(1, (now - u.died) / 4500);
      ctx.save(); ctx.globalAlpha = 1 - Math.max(0, age - 0.6) * 2.4;
      this.drawFightFigure(ctx, u, p.x, p.y, t, { die: Math.min(1, (now - u.died) / 620), face });
      ctx.restore();
      return;
    }
    // aanvalsbeweging: fase tussen twee slagen (0 = de slag of het schot), daarvoor in de aanslag. Hij blijft op zijn plaats staan: de
    // beweging zelf toont de aanval. Een schot vertrekt SHOT_MS voor het raak is (drawProjectiles): dan laat ook de schutter los.
    const D = UNITS[u.k] || {}; const at = D.ranged ? now + SHOT_MS : now;
    const ls = lastSwing(sc.f, u.side, u.i, u.k, at);
    const atk = !u.charging && FIG.hasAttackAnim(u.k) ? FIG.attackPhase(u.k, ls == null ? null : at - ls, D.rate || 1500, rateOf(u.k)) : null;
    const m = this.movers.get(`f${sc.f.id}|${u.side}|${u.i}`).step(u.x, u.y, t, gaitOf(u.k), 1, face);
    const o = m.moving ? m.opts() : { face: m.face, walking: false, attack: atk };
    this.drawFightFigure(ctx, u, p.x, p.y, t, o);
    // levensbalk (pas na de eerste treffer, anders wordt het te druk)
    if (u.hp >= u.max) return;
    const tall = u.k === 'elephant' ? 50 : UNITS[u.k] && UNITS[u.k].type === 'cav' ? 38 : 30;
    const frac = Math.max(0, u.hp / u.max);
    const w = u.k === 'elephant' ? 20 : 12;
    ctx.fillStyle = 'rgba(20,12,6,0.7)'; ctx.fillRect(p.x - w / 2 - 1, p.y - tall - 1, w + 2, 4);
    ctx.fillStyle = frac > 0.6 ? '#62d44c' : frac > 0.3 ? '#f2c230' : '#e2452f';
    ctx.fillRect(p.x - w / 2, p.y - tall, w * frac, 2);
    if (u.side) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(p.x - w / 2, p.y - tall, w * frac, 0.7); }
  }

  // pijlen van schutters vliegen naar hun doelwit
  drawProjectiles(ctx, scene, now) {
    for (const sc of scene) {
      for (const e of sc.future) {
        const age = now - e.t + SHOT_MS;
        if (age < 0 || age > SHOT_MS) continue;
        const from = sc.units.find((x) => x.side === e.side && x.i === e.i);
        const to = sc.units.find((x) => x.side !== e.side && x.i === e.target);
        if (!from || !to || !(UNITS[from.k] && UNITS[from.k].ranged)) continue;
        const a = toWorld(from.x, from.y); const b = toWorld(to.x, to.y);
        const f = age / SHOT_MS;
        const x = a.x + (b.x - a.x) * f; const y = a.y - 14 + (b.y - a.y + 6) * f - Math.sin(f * Math.PI) * 18;
        const ang = Math.atan2((b.y - a.y + 6) - Math.cos(f * Math.PI) * 18 * Math.PI, b.x - a.x);
        // bij uitzoomen (gsm) groter, zodat je de pijlen blijft zien
        A.shot(ctx, x, y, ang, 0.85 * Math.max(1, 1 / this.cam.zoom), from.k === 'stonethrower' ? 'stone' : from.k === 'catapult' ? ((this.state.tech || {}).firestones && e.side === 0 ? 'firestone' : 'stone')
          : from.k === 'bombard' ? 'ball' : from.k === 'janissary' ? 'bullet' : 'arrow');
      }
    }
  }

  // o = beweging van de figuur (motion.js Mover.opts, of attack / die / face)
  drawFightFigure(ctx, u, x, y, t, o) {
    if (u.k === 'barbarian' && u.xm) A.person(ctx, x, y, { ...o, ...XBARB(u.i), s: 1.05 });
    else if (u.k === 'barbarian') A.person(ctx, x, y, { ...o, s: 1.05, body: u.i % 2 ? '#4f3a2a' : '#5b4636', weapon: u.i % 3 === 2 ? 'spear' : 'sword', barb: true, skin: 1 + (u.i % 3) });
    else if (u.k === 'boar') FIG.beast(ctx, x, y, { ...o, look: beastOf(this.state.civ).look, s: 1.3, dead: o.die != null && o.die > 0.4 });
    else if (u.k === 'villager') A.person(ctx, x, y, { ...o, s: 0.95, body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'axe', civ: this.state.civ });
    else this.drawSoldier(ctx, { kind: u.k, gx: u.x, gy: u.y, ...o }, x, y, t);
  }

  // barbaren op weg naar je stad: eerst verzamelen ze voor hun kamp, de laatste anderhalve minuut trekken ze naar je stad
  // (niet als je de slag zelf speelt: dan staan ze op het slagveld)
  raidParty(now) {
    const s = this.state;
    if (!s.terr || !this.terr.camp) return null;
    const raid = raidNow(s);
    if (!raid || raid.battle || now < raid.start || now >= raid.at) return null;
    const walk = Math.min(90000, raid.at - raid.start);
    const ws = raid.at - walk;
    const f = now < ws ? 0.12 : 0.12 + (0.88 * (now - ws)) / walk;
    const d = tcDoor(); const c = this.terr.camp;
    // hun weg: rond meren en gebouwen, door een poort
    const grid = this.walkGrid();
    if (!this.raidPath || this.raidPath.grid !== grid) this.raidPath = { grid, p: grid.path({ x: c.x, y: c.y }, { x: d.gx, y: d.gy }) || makePath([{ x: c.x, y: c.y }, { x: d.gx, y: d.gy }]) };
    const P = this.raidPath.p; const h = pathAt(P, P.len * f); this.raidPath.d = P.len * f;
    let q = this.squads.get('raid'); if (!q) { q = new Squad('raid'); this.squads.set('raid', q); }
    if (q.at !== now) {
      const e = pathAt(P, P.len * Math.min(1, f + 0.02)); const T = (0.02 * walk) / 0.88;
      // de voorste volgt de weg, de anderen stappen in zijn voetsporen
      q.update(Array(Math.min(8, raid.n)).fill('barbarian'), now >= ws ? { x0: h.x, y0: h.y, x1: e.x, y1: e.y, t0: now, t1: now + T, moving: true } : { x1: h.x, y1: h.y, moving: false }, now, null);
      q.at = now;
    }
    return { x: h.x, y: h.y, n: raid.n, walking: now >= ws, q };
  }

  // één barbaar op weg naar je stad (de voorste draagt het vaandel)
  drawRaid(ctx, f, i, t) {
    const p = toWorld(f.x, f.y);
    A.person(ctx, p.x, p.y, { ...f.m.opts(), s: 1, body: '#5b4636', weapon: i % 2 ? 'sword' : 'spear', barb: true, skin: 1 + (i % 3) });
    if (!i) A.flag(ctx, p.x + 4, p.y - 2, 28, '#7a1b12', t, 0.9);
  }

  // ---------- groepen in het veld ----------

  // op de grond, onder de figuren: ring van de gekozen groep en haar route
  drawGroupGround(ctx, g, sq, t, now) {
    const sl = this.sel;
    const part = sl && sl.type === 'unit' && sl.id === g.id;
    const sel = sl && (part || (sl.type === 'group' && sl.id === g.id) || ((sl.type === 'groups' || sl.type === 'army') && sl.ids.includes(g.id))
      || (sl.type === 'kind' && g.units[sl.kind]));
    if (!sel) return;
    const moving = g.pending && now < g.t1;
    const pulse = 0.6 + Math.sin(t * 0.008) * 0.3;
    const chosen = part ? sq.figs.find((f) => f.k === sl.kind) || sq.figs[0] : null;
    // een ring rond de voeten van elk figuurtje dat meegaat; bij één troep uit de groep: de anderen gestippeld
    for (const f of sq.figs) {
      const big = isMounted(f.k) || gaitOf(f.k) !== 'p'; const p = toWorld(f.x, f.y);
      const mine = part ? f === chosen : sl.type !== 'kind' || f.k === sl.kind;
      ctx.strokeStyle = mine ? `rgba(255,225,90,${pulse})` : 'rgba(255,225,90,0.35)'; ctx.lineWidth = mine ? 2 : 1;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 0.5, big ? 13 : 8, big ? 6.5 : 4, 0, 0, Math.PI * 2);
      if (mine) { ctx.fillStyle = 'rgba(255,225,90,0.16)'; ctx.fill(); }
      ctx.stroke();
    }
    if (moving && !part) {
      const pts = [];
      if (sq.path) { const d0 = sq.path.len * Math.min(1, Math.max(0, (now - g.t0) / (g.t1 - g.t0))); sq.path.pts.forEach((q, i) => { if (sq.path.cum[i] > d0) pts.push(toWorld(q.x, q.y)); }); }
      for (const q of g.via || []) pts.push(toWorld(q.x, q.y));
      if (!pts.length) return;
      const p = toWorld(sq.head.x, sq.head.y);
      ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(255,240,180,0.65)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); for (const d of pts) ctx.lineTo(d.x, d.y); ctx.stroke(); ctx.setLineDash([]);
      const d = pts[pts.length - 1];
      A.flag(ctx, d.x, d.y, 16, '#ffe28a', t, 0.6);
    }
  }

  // één figuur van een groep
  drawGroupFigure(ctx, g, f, sq, t) {
    const p = toWorld(f.x, f.y);
    const working = !!g.work && !f.m.moving;
    if (f.m.beat && f.m.run && !this.calm && (isMounted(f.k) || Math.random() < 0.3)) this.particles.dust(p.x, p.y, 1);
    if (f.k === 'villager') {
      A.person(ctx, p.x, p.y, { ...f.m.opts(), ...(working ? { walking: false, working: true, phase: t * WORK_W + f.m.r * 6.28, face: this.workFace(g, f) } : {}), s: 0.95, body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: this.groupTool(g), civ: this.state.civ });
      return;
    }
    this.drawSoldier(ctx, { kind: f.k, gx: f.x, gy: f.y, m: f.m }, p.x, p.y, t);
  }

  // waar kijkt iemand naar die in het veld werkt? (de boom, de bron of het wild)
  workFace(g, f) {
    const w = g.work; let q = null;
    if (w.type === 'chop') q = { x: w.i + 0.5, y: w.j + 0.5 };
    else if (w.type === 'cut') q = this.terr.boars.find((x) => x.id === w.id);
    else q = this.terr.deposits.find((x) => x.id === w.id);
    return q ? FIG.octant(q.x - f.x, q.y - f.y, f.m.face) : f.m.face;
  }

  // boven de figuren: pijl van de gekozen troep, levens en aantal
  drawGroupInfo(ctx, g, sq, t, now, emit) {
    const sl = this.sel; const working = !!g.work;
    if (!sq.figs.length) return;
    // midden van de figuren
    let mx = 0; let my = 0; let top = 1e9; for (const f of sq.figs) { const q = toWorld(f.x, f.y); mx += q.x / sq.figs.length; my += q.y / sq.figs.length; top = Math.min(top, q.y - (isMounted(f.k) ? 10 : 0)); }
    const p = { x: mx, y: Math.min(my, top + 14) };
    if (sl && sl.type === 'unit' && sl.id === g.id) {
      // gouden pijltje boven de gekozen troep
      const q = this.groupFigurePos(g, sl.kind, now);
      const bob = Math.sin(t * 0.008) * 1.5;
      const ty = q.y - (UNITS[sl.kind] && UNITS[sl.kind].type === 'cav' ? 49 : 43) + bob;
      ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = 'rgba(60,35,5,0.9)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(q.x - 5, ty - 7); ctx.lineTo(q.x + 5, ty - 7); ctx.lineTo(q.x, ty); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    const total = Object.values(g.units).reduce((a, b) => a + b, 0);
    if (g.hp) {
      let hp = 0; let max = 0;
      for (const k of Object.keys(g.units)) { const n = g.units[k]; const list = g.hp[k] || []; for (let i = 0; i < n; i++) { hp += list[i] != null ? list[i] : maxHp(k); max += maxHp(k); } }
      if (hp < max) {
        const frac = hp / max;
        ctx.fillStyle = 'rgba(20,12,6,0.7)'; ctx.fillRect(p.x - 10, p.y - 47, 20, 4);
        ctx.fillStyle = frac > 0.6 ? '#62d44c' : frac > 0.3 ? '#f2c230' : '#e2452f'; ctx.fillRect(p.x - 9, p.y - 46, 18 * frac, 2);
      }
    }
    if (total > sq.figs.length) {
      ctx.font = '700 10px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(30,20,10,0.8)'; ctx.beginPath(); ctx.roundRect(p.x - 12, p.y - 40, 24, 13, 6); ctx.fill();
      ctx.fillStyle = '#fff3d6'; ctx.fillText(`×${total}`, p.x, p.y - 30);
    }
    if (working && emit && !sq.moving) {
      if (g.work.type === 'chop') this.particles.dust(p.x + 8, p.y - 6, 1);
      else {
        const d = this.terr.deposits.find((x) => x.id === g.work.id);
        if (d && (d.kind === 'gold' || d.kind === 'stone')) this.particles.sparks(p.x + 6, p.y - 8, 2);
      }
    }
  }

  // welk gereedschap neemt een dorpeling in het veld mee?
  groupTool(g) {
    const w = g.work || g.order;
    if (!w) return 'axe';
    if (w.type === 'chop') return 'axe';
    if (w.type === 'gather') {
      const d = this.terr.deposits.find((x) => x.id === w.id);
      return d ? TOOL[WILD.deposits[d.kind].res] : 'axe';
    }
    return 'axe';
  }

  // gouden ring waar je ingedrukt hield (hele leger gekozen)
  drawPressMark(ctx) {
    const m = this.pressMark;
    if (!m) return;
    const age = performance.now() - m.at;
    if (age > 700) { this.pressMark = null; return; }
    const f = age / 700;
    ctx.strokeStyle = `rgba(255,220,100,${1 - f})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(m.x, m.y, 10 + f * 46, 5 + f * 23, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // doel-markering na een opdracht
  drawOrderMark(ctx, t) {
    const m = this.orderMark;
    if (!m) return;
    const age = performance.now() - m.at;
    if (age > 900) { this.orderMark = null; return; }
    const p = toWorld(m.gx, m.gy);
    const f = age / 900;
    ctx.strokeStyle = m.attack ? `rgba(230,60,40,${1 - f})` : `rgba(140,230,120,${1 - f})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, 6 + f * 14, 3 + f * 7, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // voortgang van kappen in het veld
  drawWorkProgress(ctx, now) {
    for (const g of this.state.field || []) {
      if (g.work && g.work.type === 'cut') {
        const b = this.terr.boars.find((x) => x.id === g.work.id); const q = b && toWorld(b.x, b.y);
        if (q) this.drawProgress(ctx, q.x, q.y - 30, { start: g.work.end - WILD.boar.cutMs, end: g.work.end }, now);
      }
      if (!g.work || g.work.type !== 'chop') continue;
      const p = toWorld(g.work.i + 0.5, g.work.j + 0.5);
      this.drawProgress(ctx, p.x, p.y - 52, { start: g.work.end - FIELD.chopMs, end: g.work.end }, now);
    }
  }

  // Voorraad van elke ontdekte wilde bron, altijd zichtbaar (ook op een gsm, zonder muis): icoon, 'nog / totaal' en een
  // balk die leegloopt. Verzamelen er dorpelingen, dan ook de opbrengst per uur en hoe lang het nog duurt tot ze leeg is.
  drawDepositLabels(ctx, now) {
    const s = this.state;
    if (!s.terr || this.battleMode || this.placing) return;
    const k = depScale(this.cam.zoom);
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    for (const d of this.terr.deposits) {
      if (depLeft(s, d) <= 0 || !this.isExplored(d.x, d.y)) continue;
      const info = depositInfo(s, d, this.speed, now);
      if (info.left <= 0) continue;
      const q = toWorld(d.x, d.y);
      const res = WILD.deposits[d.kind].res;
      const main = `${nlNum(info.left)} / ${nlNum(info.total)}`;
      ctx.font = '700 9px Inter, sans-serif';
      let w = ctx.measureText(main).width + 14 + 14;
      let sub = null;
      if (info.n) {
        sub = `+${nlNum(info.rate)}/u · leeg over ${fmtDuration(info.end - now)}`;
        ctx.font = '600 7.5px Inter, sans-serif';
        w = Math.max(w, ctx.measureText(sub).width + 14);
      }
      w = Math.round(w);
      const h = DEP_PILL(info);
      // getekend rond het ankerpunt boven de bron (onderkant van het label), geschaald met k
      ctx.save(); ctx.translate(q.x, q.y - DEP_TOP[d.kind]); ctx.scale(k, k);
      const p = { x: 0 };
      const x0 = -w / 2; const y0 = -h;
      ctx.fillStyle = 'rgba(28,20,12,0.86)'; ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 7); ctx.fill();
      ctx.strokeStyle = info.n ? 'rgba(160,230,120,0.7)' : 'rgba(240,200,130,0.45)'; ctx.lineWidth = 0.8; ctx.stroke();
      const img = this.resImg[res];
      if (img && img.complete) ctx.drawImage(img, x0 + 6, y0 + 3, 11, 11);
      ctx.font = '700 9px Inter, sans-serif'; ctx.textAlign = 'left';
      ctx.fillStyle = '#fff3d6'; ctx.fillText(main, x0 + 20, y0 + 11.5);
      // balk: wat er nog in zit
      const bw = w - 12; const frac = Math.min(1, info.left / info.total);
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.roundRect(x0 + 6, y0 + 14.5, bw, 2.5, 1.25); ctx.fill();
      ctx.fillStyle = DEP_BAR[d.kind]; ctx.beginPath(); ctx.roundRect(x0 + 6, y0 + 14.5, Math.max(2, bw * frac), 2.5, 1.25); ctx.fill();
      if (sub) {
        ctx.font = '600 7.5px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#bfe8a4'; ctx.fillText(sub, p.x, y0 + 26);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // naam en voorraad tonen als je over iets in de wildernis beweegt
  drawHover(ctx) {
    const w = this.hoverW;
    const s = this.state;
    if (!w || !s.terr || this.placing || this.battleMode) return;
    let label = null; let at = null; let y = null;
    for (const d of this.terr.deposits) {
      const grow = depLeft(s, d) <= 0 ? depGrowth(s, d, this.now) : null;
      if ((depLeft(s, d) <= 0 && !grow) || !this.isExplored(d.x, d.y)) continue;
      const p = toWorld(d.x, d.y);
      if (Math.abs(w.x - p.x) < 30 && w.y < p.y + 12 && w.y > p.y - 40) {
        if (grow) { label = `${WILD.deposits[d.kind].name} · groeit terug, nog ${fmtDuration(grow.at - this.now)}`; at = p; y = null; continue; }
        // de voorraad staat al in het label erboven (drawDepositLabels): hier enkel de naam, net daarboven
        label = WILD.deposits[d.kind].name; at = p;
        y = p.y - DEP_TOP[d.kind] - DEP_PILL(depositInfo(s, d, this.speed, this.now)) * depScale(this.cam.zoom) - 5;
      }
    }
    for (const b of this.terr.boars) {
      if (!boarAlive(s, b.id, this.now) || !this.isVisible(b.x, b.y)) continue;
      const bp = this.boarPos(b); const p = toWorld(bp.x, bp.y);
      if (Math.abs(w.x - p.x) < 20 && w.y < p.y + 6 && w.y > p.y - 30) { label = `${beastOf(s.civ).name} · +${WILD.boar.loot.food} voedsel`; at = p; y = null; }
    }
    for (const b of this.terr.boars) {
      if (!preyLies(s, b.id, this.now) || !this.isExplored(b.x, b.y)) continue;
      const p = toWorld(b.x, b.y);
      if (Math.abs(w.x - p.x) < 20 && w.y < p.y + 12 && w.y > p.y - 34) { label = `${beastOf(s.civ).name} · slachten: +${WILD.boar.loot.food} voedsel`; at = p; y = null; }
    }
    const c = this.terr.camp;
    if (c && this.isExplored(c.x, c.y)) {
      const p = toWorld(c.x, c.y);
      if (Math.abs(w.x - p.x) < 68 && w.y < p.y + 30 && w.y > p.y - 52) {
        const grow = campGrowth(s, this.now);
        label = campAlive(s, this.now) ? `${WILD.camp.name} · ${Math.max(1, campSize(s))} barbaren${grow > 1.04 ? ` · ${Math.round((grow - 1) * 100)}% sterker` : ''}` : `${WILD.camp.name} (verwoest)`;
        at = p; y = null;
      }
    }
    if (!label) return;
    ctx.font = '700 11px Inter, sans-serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width + 14;
    if (y == null) y = at.y - 52;
    ctx.fillStyle = 'rgba(28,20,12,0.85)'; ctx.beginPath(); ctx.roundRect(at.x - tw / 2, y - 14, tw, 18, 7); ctx.fill();
    ctx.fillStyle = '#fff3d6'; ctx.fillText(label, at.x, y - 1);
  }

  // ---------- grond kopen en muren plaatsen ----------

  landCandidates() {
    const s = this.state;
    const key = `${(s.terr.lots || []).length}|${s.terr.cl.length}|${buildRing(s)}|${Math.floor(Date.now() / 1000)}`;
    if (this.lotCache && this.lotCache.key === key) return this.lotCache.list;
    const list = [];
    for (let lj = Math.floor(T_MIN / LAND.size); lj <= Math.floor((T_MAX - 1) / LAND.size); lj++) {
      for (let li = Math.floor(T_MIN / LAND.size); li <= Math.floor((T_MAX - 1) / LAND.size); li++) {
        const err = checkBuyLot(s, li, lj);
        if (!err || /grondstoffen|maximaal/.test(err)) list.push({ li, lj, ok: !err, err });
      }
    }
    this.lotCache = { key, list };
    return list;
  }

  hoverLot() {
    if (!this.hoverTile) return null;
    const li = Math.floor(this.hoverTile.gx / LAND.size); const lj = Math.floor(this.hoverTile.gy / LAND.size);
    return this.landCandidates().find((c) => c.li === li && c.lj === lj) || null;
  }

  drawLandLots(ctx) {
    const z = LAND.size;
    const hov = this.hoverLot();
    ctx.save();
    ctx.transform(A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0);
    for (const c of this.landCandidates()) {
      const on = hov && hov.li === c.li && hov.lj === c.lj;
      ctx.fillStyle = c.ok ? (on ? 'rgba(255,215,90,0.42)' : 'rgba(255,215,90,0.16)') : 'rgba(220,80,60,0.15)';
      ctx.fillRect(c.li * z + 0.08, c.lj * z + 0.08, z - 0.16, z - 0.16);
      ctx.strokeStyle = c.ok ? 'rgba(255,230,140,0.95)' : 'rgba(230,110,90,0.8)';
      ctx.lineWidth = on ? 0.09 : 0.05; ctx.setLineDash(on ? [] : [0.3, 0.2]);
      ctx.strokeRect(c.li * z + 0.08, c.lj * z + 0.08, z - 0.16, z - 0.16);
    }
    ctx.restore();
  }

  drawLandLabel(ctx) {
    const c = this.hoverLot();
    if (!c) return;
    const p = toWorld(c.li * LAND.size + LAND.size / 2, c.lj * LAND.size + LAND.size / 2);
    const cost = landCost((this.state.terr.lots || []).length);
    const txt = c.ok ? `Kopen: ${Object.entries(cost).map(([r, v]) => `${v} ${RES_NAMES[r].toLowerCase()}`).join(', ')}` : c.err;
    ctx.font = '700 11px Inter, sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(txt).width + 16;
    ctx.fillStyle = 'rgba(28,20,12,0.88)'; ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - 12, w, 20, 8); ctx.fill();
    ctx.fillStyle = c.ok ? '#ffe28a' : '#ffb4a4'; ctx.fillText(txt, p.x, p.y + 2);
  }

  drawWallPreview(ctx) {
    const s = this.state;
    const h = this.hoverTile;
    if (!h) return;
    const end = { i: Math.floor(h.gx), j: Math.floor(h.gy) };
    const tiles = this.wallStart ? this.wallLine(this.wallStart, end) : [[end.i, end.j]];
    const remove = this.wallMode === 'remove';
    const err = remove ? null : checkPlaceWalls(s, tiles);
    const ok = !err;
    ctx.save();
    ctx.transform(A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0);
    ctx.fillStyle = remove ? 'rgba(230,90,70,0.45)' : ok ? 'rgba(120,230,110,0.45)' : 'rgba(230,90,70,0.45)';
    for (const [i, j] of tiles) ctx.fillRect(i + 0.08, j + 0.08, 0.84, 0.84);
    ctx.restore();
    if (this.wallStart) {
      const cost = wallTileCost(s);
      const p = toWorld(end.i + 0.5, end.j + 0.5);
      const have = wallCount(s); const cap = wallCap(s);
      const txt = remove ? `${tiles.length} muurstukken afbreken`
        : have + tiles.length > cap ? `${tiles.length} muurstukken · er kunnen er nog ${Math.max(0, cap - have)} bij (hooguit ${cap})`
          : err === LAYER_MSG ? 'Maar één muurring: niet binnen of tegen een andere muur'
            : `${tiles.length} muurstukken · ${Object.entries(cost).map(([r, v]) => `${v * tiles.length} ${RES_NAMES[r].toLowerCase()}`).join(', ')} · ${fmtDuration(wallTileTime(s, this.speed || 1, tiles.length))} · ${have + tiles.length}/${cap}`;
      this.modeTip = { x: p.x, y: p.y - 40, txt, ok };
    }
  }

  // Omtrek van al je bouwgrond: het bouwvierkant + gekochte loten + gekapte stukken (één stippellijn errond).
  // Berekend als de randen tussen bouwgrond en de rest, samengevoegd tot lange lijnen; bewaard tot er iets verandert.
  buildOutline() {
    const s = this.state;
    const k = buildRing(s);
    const key = `${k}|${s.terr ? s.terr.cl.length : 0}|${s.terr ? JSON.stringify(s.terr.lots || []) : ''}`;
    if (this.outline && this.outline.key === key) return this.outline;
    const cl = s.terr ? clearedSet(s) : new Set();
    const ok = (i, j) => (ringOf(i, j) <= k) || (!!s.terr && i >= T_MIN && j >= T_MIN && i < T_MAX && j < T_MAX && cl.has(tileIndex(i, j)));
    const lo = Math.min(-k, T_MIN); const hi = Math.max(N + k, T_MAX);
    const hor = new Map(); const ver = new Map(); // y -> [x...], x -> [y...]
    const extra = [];
    for (let j = lo; j < hi; j++) {
      for (let i = lo; i < hi; i++) {
        if (!ok(i, j)) continue;
        if (ringOf(i, j) > k) extra.push([i, j]);
        if (!ok(i, j - 1)) (hor.get(j) || hor.set(j, []).get(j)).push(i);
        if (!ok(i, j + 1)) (hor.get(j + 1) || hor.set(j + 1, []).get(j + 1)).push(i);
        if (!ok(i - 1, j)) (ver.get(i) || ver.set(i, []).get(i)).push(j);
        if (!ok(i + 1, j)) (ver.get(i + 1) || ver.set(i + 1, []).get(i + 1)).push(j);
      }
    }
    // aaneengesloten stukjes samenvoegen tot lange lijnen (dan lopen de stippels mooi door)
    const runs = (m, horiz) => {
      const out = [];
      for (const [c, list] of m) {
        list.sort((a, b) => a - b);
        let a = list[0]; let b = a + 1;
        for (let n = 1; n <= list.length; n++) {
          if (n < list.length && list[n] === b) { b++; continue; }
          out.push(horiz ? [a, c, b, c] : [c, a, c, b]);
          if (n < list.length) { a = list[n]; b = a + 1; }
        }
      }
      return out;
    };
    this.outline = { key, segs: [...runs(hor, true), ...runs(ver, false)], extra };
    return this.outline;
  }

  // rand van je bouwgrond zacht aanduiden
  drawBuildArea(ctx) {
    const o = this.buildOutline();
    ctx.save();
    ctx.transform(A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0);
    ctx.fillStyle = 'rgba(255,240,190,0.08)';
    for (const [i, j] of o.extra) ctx.fillRect(i, j, 1, 1);
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of o.segs) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
    // donkere schaduw + lichte stippels: goed zichtbaar op licht en donker gras
    ctx.setLineDash([0.3, 0.2]);
    ctx.strokeStyle = 'rgba(40,28,10,0.28)'; ctx.lineWidth = 0.1; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,225,0.72)'; ctx.lineWidth = 0.05; ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  drawPond(ctx, t) {
    ctx.save();
    // waterlelies
    for (const l of this.lilies) {
      const p = toWorld(l.gx, l.gy);
      (this.lotus ? NAT.lotus : NAT.lily)(ctx, p.x + Math.sin(t * 0.0005 + l.gx) * 0.6, p.y, 1.15, l.f);
    }
    ctx.restore();
  }

  drawShadows(ctx, segs, wallLevel, light, vis) {
    const s = this.state;
    const h = light.hour;
    const len = 0.75 + Math.min(0.7, Math.abs(h - 13) / 8);
    const alpha = 0.26 * (1 - light.dark * 0.75);
    if (alpha < 0.02) return;
    // zelfde richting als de schaduwen in de 3D-beelden (render3d.js SHADOW), lengte volgens het uur
    const k = len * 0.95 / 0.8; const vx = SUN_SHADOW[0] * k; const vy = SUN_SHADOW[1] * k;
    ctx.beginPath();
    const addShape = (cx, cy, half, hgt) => {
      if (hgt <= 0) return;
      const corners = [toWorld(cx - half, cy - half), toWorld(cx + half, cy - half), toWorld(cx + half, cy + half), toWorld(cx - half, cy + half)]
        .map((p) => [p.x, p.y]);
      const pts = corners.concat(corners.map(([x, y]) => [x + vx * hgt, y + vy * hgt]));
      const hl = hull(pts);
      ctx.moveTo(hl[0][0], hl[0][1]);
      for (let i = 1; i < hl.length; i++) ctx.lineTo(hl[i][0], hl[i][1]);
      ctx.closePath();
    };
    for (const b of s.buildings) {
      if (!isPlaced(b) || (b.level > 0 && S3.has(b.type))) continue;
      const def = SHADOW[b.type];
      if (!def) continue;
      const size = BUILDINGS[b.type].size;
      const lv = Math.min(b.level, def[0].length - 1);
      const hgt = b.level === 0 ? 10 : def[0][lv];
      let cx = b.x + size / 2; let cy = b.y + size / 2;
      if (b.type === 'farm') { cx = b.x + 0.18; cy = b.y + 0.18; }
      addShape(cx, cy, def[1], hgt);
    }
    for (const seg of segs.flatMap((q) => q.boxes || [q])) {
      const hgt = this.wallHeight(seg, wallLevel);
      const cx = (seg.x0 + seg.x1) / 2; const cy = (seg.y0 + seg.y1) / 2;
      const hx = (seg.x1 - seg.x0) / 2; const hy = (seg.y1 - seg.y0) / 2;
      const corners = [toWorld(cx - hx, cy - hy), toWorld(cx + hx, cy - hy), toWorld(cx + hx, cy + hy), toWorld(cx - hx, cy + hy)].map((p) => [p.x, p.y]);
      const hl = hull(corners.concat(corners.map(([x, y]) => [x + vx * hgt, y + vy * hgt])));
      ctx.moveTo(hl[0][0], hl[0][1]);
      for (let i = 1; i < hl.length; i++) ctx.lineTo(hl[i][0], hl[i][1]);
      ctx.closePath();
    }
    ctx.fillStyle = `rgba(20,32,8,${alpha})`;
    ctx.fill('nonzero');
  }

  // Wat houdt 's nachts licht tegen: elk gebouw en elk muurstuk, met zijn silhouet (occlude.js). Enkel opnieuw als er iets
  // veranderde (gebouwd, verplaatst, een beeld kwam binnen); nieuwe silhouetten hooguit ±4 ms per beeld, tot dan geldt de vorige
  // stand. null = nog niet klaar (dan nog geen licht uit de ramen: beter dan even dwars door de gebouwen).
  lightCover(segs, wallLevel) {
    const L = this.coverState || (this.coverState = { at: -1e9, sig: [], cover: null, todo: null });
    const now = performance.now();
    if (!L.todo && now - L.at < 350) return L.cover;
    L.at = now;
    const items = []; const sig = [];
    const add = (o) => { items.push(o); sig.push(o.spr, o.x, o.y, o.d, o.flip ? 1 : 0); };
    this.state.buildings.forEach((b, k) => {
      if (!isPlaced(b) || b.hide || b.level === 0 || b.type === 'wall' || (this.moveB && this.moveB.id === b.id)) return;
      const c = this.footprintCenter(b);
      const s3 = S3.get(b.type, b.level, this.state.civ, b.id, this.bVariant(b), 0, b.r);
      add({ spr: s3 || A.buildingSprite(b.type, b.level, this.team, this.state.civ, b.id), sc: s3 ? 1 : bScale(b), flip: !s3 && (b.r || 0) % 2 === 1, x: c.x, y: c.y, d: b.x + b.y + BUILDINGS[b.type].size, k });
      const fl = s3 && s3.anchors && s3.anchors.flag; // de vlag hoort niet bij het beeld (ze wappert)
      if (fl) add({ spr: FLAG_CLOTH, x: c.x + fl[0], y: c.y + fl[1] - (b.type === 'tower' ? 14 : 17), d: b.x + b.y + BUILDINGS[b.type].size, k });
    });
    const civ = this.state.civ || null;
    segs.forEach((q, k) => {
      const spr = q.gateTile ? S3.peekGate(Math.max(1, wallLevel), q.ax, 0, civ) : S3.getWallTile(q, wallLevel, 0, civ);
      if (!spr) return;
      const gx = q.gateTile ? q.cx : (q.x0 + q.x1) / 2; const gy = q.gateTile ? q.cy : (q.y0 + q.y1) / 2; const c = toWorld(gx, gy);
      add({ spr, x: c.x, y: c.y, d: (q.x0 + q.x1) / 2 + (q.y0 + q.y1) / 2 + (q.tile ? 0.01 : 0.2), k: 10000 + k });
    });
    if (!L.todo && L.cover && sig.length === L.sig.length && sig.every((v, i) => v === L.sig[i])) return L.cover;
    L.todo = null;
    for (const o of items) { if (OC.maskOf(o.spr, false)) continue; if (performance.now() - now > 4) { L.todo = true; return L.cover; } OC.maskOf(o.spr); }
    L.sig = sig; L.cover = new OC.Cover(items);
    this.winFree = new Map(); this.lampFree = null;
    return L.cover;
  }

  drawNightLights(ctx, t, night, segs, wallLevel) {
    const s = this.state;
    const cover = this.lightCover(segs, wallLevel);
    s.buildings.forEach((b, bk) => {
      if (!isPlaced(b) || b.level === 0 || b.hide || !cover) return;
      const c = this.footprintCenter(b);
      const s3 = S3.get(b.type, b.level, this.state.civ, b.id, this.bVariant(b), 0, b.r);
      const spr = s3 || A.buildingSprite(b.type, b.level, this.team, this.state.civ, b.id);
      const k = s3 ? 1 : bScale(b);
      if (!this.onScr(c.x - spr.w * k - 40, c.y - spr.ay * k - 40, 2 * spr.w * k + 80, spr.h * k + 80)) return;
      const kx = !s3 && (b.r || 0) % 2 ? -k : k; // getekende versie: gespiegeld voor een kwartslag
      // verlichte ruitjes en een kleine gloed per raam (enkel de ramen die je echt ziet); de gloed telt op, dus samen hooguit
      // zoveel als NIGHT_WIN ramen per tegel (anders werd een gevel met veel ramen, zoals het Adelshof, één gele vlek)
      const tiles = (BUILDINGS[b.type].size || 1) ** 2;
      const d = b.x + b.y + BUILDINGS[b.type].size;
      let wf = this.winFree.get(b.id); // wat zit er achter een ander gebouw of achter de muur? (één keer uitrekenen)
      if (!wf || wf.lights !== spr.lights || wf.x !== c.x || wf.y !== c.y) {
        const front = cover.front(d, bk, c.x - spr.w * k - 14, c.y - spr.ay * k - 14, c.x + spr.w * k + 14, c.y + spr.h * k + 14);
        wf = { lights: spr.lights, x: c.x, y: c.y, free: OC.windowsFree(front, spr.lights, c.x, c.y, kx, k, FX.PANES, (ux, vh, l) => (vh > 0 ? FX.glowRadius(ux, vh) : 8 * (l[2] || 1) * Math.abs(k))) };
        this.winFree.set(b.id, wf);
      }
      FX.drawWindowLights(ctx, spr.lights, c.x, c.y, kx, k, night, b.id, NIGHT_WIN * tiles, t, wf.free);
      if (b.type === 'smithy') {
        // het vuur van de smidse (op het anker van het 3D-model)
        const g = s3 && s3.anchors && s3.anchors.glow;
        const gx = c.x + (g ? g[0] : 4); const gy = c.y + (g ? g[1] : -2);
        FX.drawGlow(ctx, gx, gy, 18, FX.FIRE, night * (0.45 + Math.sin(t * 0.02) * 0.1) * cover.free(gx, gy, 18, d, bk));
      }
      if (b.type === 'tc') FX.drawGlow(ctx, c.x + 6, c.y + 24, 34, FX.WARM, night * 0.18);
      // de vuurtoren van het havenhuis: een warm licht en een bundel die traag over het water draait
      const lh = b.type === 'harbor' && s3 && s3.anchors && s3.anchors.glow;
      if (lh) { const gx = c.x + lh[0]; const gy = c.y + lh[1]; const f = cover.free(gx, gy, 20, d, bk); if (!this.calm && !this.battleMode) FX.drawBeam(ctx, gx, gy, t * 0.00042, 190, night * 0.3 * f); FX.drawGlow(ctx, gx, gy, 26, FX.WARM, night * (0.8 + Math.sin(t * 0.011) * 0.06) * f); }
    });
    if (this.dress && !this.battleMode && cover) {
      const lamps = this.dress.lamps;
      if (!this.lampFree || this.lampFree.lamps !== lamps) {
        this.lampFree = { lamps, f: lamps.map((l) => { const p = toWorld(l.gx, l.gy); return [cover.free(p.x + l.o[0], p.y + l.o[1], 16, l.gx + l.gy), cover.free(p.x + 4, p.y, 22, l.gx + l.gy)]; }) };
      }
      lamps.forEach((l, i) => {
        const p = toWorld(l.gx, l.gy); const [f0, f1] = this.lampFree.f[i];
        if (!this.onScr(p.x - 24, p.y - 40, 52, 66)) return;
        FX.drawGlow(ctx, p.x + l.o[0], p.y + l.o[1], 16, l.red ? FX.FIRE : FX.WARM, night * (0.85 + Math.sin(t * 0.004 + l.gx * 7) * 0.08) * f0);
        FX.drawGlow(ctx, p.x + 4, p.y, 22, FX.WARM, night * 0.25 * f1);
      });
    }
    for (const seg of segs) {
      if (seg.gateTile) {
        // fakkels naast de doorgang van het poortgebouw
        const along = seg.ax === 'x'; const hu = wallLevel >= 3 ? 0.59 : 0.6; const v = wallLevel >= 3 ? 0.37 : 0.33;
        for (const sg of [-1, 1]) {
          const [px, py] = A.P(seg.cx + (along ? sg * hu : v), seg.cy + (along ? v : sg * hu), 20);
          if (!this.onScr(px - 18, py - 18, 36, 36)) continue;
          FX.drawGlow(ctx, px, py, 18, FX.FIRE, night * (0.75 + Math.sin(t * 0.017 + px) * 0.15) * (cover ? cover.free(px, py, 14, (seg.x0 + seg.x1) / 2 + (seg.y0 + seg.y1) / 2 + 0.2, 10000 + segs.indexOf(seg)) : 1));
        }
        continue;
      }
      if (seg.t !== 2) continue; // fakkels aan de hoektorens (ankers van walls3d.js)
      const w3 = S3.getWallTile(seg, wallLevel, 0, s.civ || null); const an = w3 && w3.anchors;
      if (!an) continue;
      const c = toWorld(seg.i + 0.5, seg.j + 0.5); const d = seg.i + seg.j + 1.02;
      if (!this.onScr(c.x - 60, c.y - 90, 120, 120)) continue;
      for (const q of [an.torch0, an.torch1]) if (q) FX.drawGlow(ctx, c.x + q[0], c.y + q[1], 13, FX.FIRE, night * (0.55 + Math.sin(t * 0.015 + c.x + q[0]) * 0.12) * (cover ? cover.free(c.x + q[0], c.y + q[1], 15, d, 10000 + segs.indexOf(seg)) : 1));
    }
    // lantaarns en vuurkorven op de vissersboten
    if (!this.battleMode && cover) for (const bt of this.boats || []) { const l = shipLight(bt); if (l) FX.drawGlow(ctx, l[0], l[1], l[2], l[3], night * l[4] * (0.9 + Math.sin(t * 0.013 + bt.k * 2) * 0.1) * cover.free(l[0], l[1], l[2] * 0.7, bt.depth)); }
    // kampvuur van de barbaren en groepen in het veld
    if (s.terr && s.terr.camp && this.terr.camp && campAlive(s, this.now) && this.isExplored(this.terr.camp.x, this.terr.camp.y)) {
      const p = toWorld(this.terr.camp.x, this.terr.camp.y);
      FX.drawGlow(ctx, p.x - 6, p.y - 2, 46, FX.FIRE, night * (0.8 + Math.sin(t * 0.013) * 0.15));
    }
    if (deerHeld(s)) { const p = toWorld(s.xm.deer.x + 0.5, s.xm.deer.y - 0.42); FX.drawGlow(ctx, p.x, p.y - 4, 26, FX.FIRE, night * (0.75 + Math.sin(t * 0.013) * 0.15)); }
    for (const g of s.field || []) {
      const pos = this.squad(g).head; const p = toWorld(pos.x, pos.y);
      FX.drawGlow(ctx, p.x + 3, p.y - 10, 12, FX.WARM, night * 0.7);
    }
    // dorpelingen met lantaarns (in een rustige stad zijn ze er niet)
    if (!this.calm || this.battleMode) for (const w of this.walkers) {
      if (!(w.wait <= 0 || w.phase === 'work')) continue;
      const p = toWorld(w.gx, w.gy);
      if (cover && this.onScr(p.x - 5, p.y - 16, 16, 16)) FX.drawGlow(ctx, p.x + 3, p.y - 8, 8, FX.WARM, night * 0.5 * cover.free(p.x + 3, p.y - 8, 8, w.gx + w.gy));
    }
  }

  drawGrid(ctx) {
    const s = this.state;
    const k = buildRing(s);
    ctx.save();
    ctx.transform(A.TW / 2, A.TH / 2, -A.TW / 2, A.TH / 2, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.025;
    for (let i = -k; i <= N + k; i++) {
      ctx.beginPath(); ctx.moveTo(i, -k); ctx.lineTo(i, N + k); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k, i); ctx.lineTo(N + k, i); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    for (const [i, j] of this.buildOutline().extra) { ctx.fillRect(i, j, 1, 1); ctx.strokeRect(i, j, 1, 1); }
    ctx.restore();
  }

  // ---------- havenhuis: vissersboten op het water (fleet.js, modellen in boats3d.js) ----------

  // het plan (aanlegplaatsen en vaste rondes) hangt af van de plaats, het niveau (soort boot) en het volk; één keer uitrekenen
  boatsNow() {
    const s = this.state;
    if (this.battleMode || !s.terr) return [];
    const b = s.buildings.find((x) => x.type === 'harbor' && x.level > 0);
    const ready = b ? boatsReady(s) : 0;
    if (!b || !(ready || s.boatJob)) return [];
    const spec = SHIP[fleetCiv(s.civ)][kindOf(b.level)]; const key = `${b.id}|${b.x}|${b.y}|${kindOf(b.level)}|${fleetCiv(s.civ)}`;
    if (!this.fleet || this.fleet.key !== key || this.fleet.terr !== this.terr) {
      const tiles = this.terr.tiles; const isW = (i, j) => inTerr(i, j) && tiles[tileIndex(i, j)] === TILE.WATER;
      this.fleet = { key, terr: this.terr, plan: planFleet(isW, b.x, b.y, shoreSide(s, b.x, b.y), spec, b.id) };
    }
    return fleetNow(this.fleet.plan, { level: b.level, civ: s.civ, ready, building: !!s.boatJob, crewed: Math.min(ready, Math.ceil((s.villagers.fish || 0) / FISH.crew)) }, performance.now() / 1000, this.calm);
  }

  // plekken aan het water waar het havenhuis kan staan (tijdens het plaatsen)
  drawShoreSpots(ctx, t) {
    const now = performance.now();
    if (!this.shoreCache || now - this.shoreCache.at > 1500) this.shoreCache = { at: now, spots: shoreSpots(this.state) };
    const pulse = 0.55 + Math.sin(t * 0.005) * 0.25;
    for (const [i, j] of this.shoreCache.spots) {
      const c = toWorld(i + 0.5, j + 0.5);
      A.diamond(ctx, c.x, c.y, A.TW - 6, A.TH - 3, `rgba(90,170,235,${0.25 * pulse + 0.1})`, `rgba(140,210,255,${pulse})`);
    }
  }

  // bij het kiezen van het havenhuis: naar de dichtste plek aan het water kijken (als er geen in beeld is)
  showShore() {
    const spots = shoreSpots(this.state);
    if (!spots.length) return false;
    const vr = this.viewRect(-40);
    const vis = spots.some(([i, j]) => { const c = toWorld(i + 0.5, j + 0.5); return c.x > vr.x0 && c.x < vr.x1 && c.y > vr.y0 && c.y < vr.y1; });
    if (!vis) {
      const cx = this.cam.x; const cy = this.cam.y;
      let best = null; let bd = Infinity;
      for (const [i, j] of spots) { const c = toWorld(i + 0.5, j + 0.5); const d = Math.hypot(c.x - cx, c.y - cy); if (d < bd) { bd = d; best = c; } }
      this.cam.x = best.x; this.cam.y = best.y;
    }
    return true;
  }

  drawGhost(ctx) {
    const type = this.placing;
    const size = BUILDINGS[type].size;
    const g = this.hoverTile;
    const x = Math.floor(g.gx - (size - 1) / 2); const y = Math.floor(g.gy - (size - 1) / 2);
    const ok = canPlaceAt(this.state, type, x, y);
    const c = toWorld(x + size / 2, y + size / 2);
    A.diamond(ctx, c.x, c.y, size * A.TW, size * A.TH, ok ? 'rgba(80,220,90,0.35)' : 'rgba(230,60,50,0.4)', ok ? '#5fe06a' : '#e64a3c');
    // het echte gebouw (3D, in de gekozen richting) zodra het klaar is; anders de tekening (gespiegeld bij een kwartslag)
    const r = canRotate(type) ? this.placeRot || 0 : 0;
    const s3 = S3.get(type, 1, this.state.civ, 0, null, 0, r);
    if (s3) { A.drawSprite(ctx, s3, c.x, c.y, 1, ok ? 0.75 : 0.4); this.drawDoorArrow(ctx, type, x, y, r); return; }
    ctx.save();
    if (r % 2) { ctx.translate(c.x, 0); ctx.scale(-1, 1); ctx.translate(-c.x, 0); }
    A.drawSprite(ctx, A.buildingSprite(type, 1, this.team, this.state.civ), c.x, c.y, bScale({ type }), ok ? 0.7 : 0.35);
    ctx.restore();
    this.drawDoorArrow(ctx, type, x, y, r);
  }

  // pijltje op de grond aan de kant van de deur (bij het neerzetten en verplaatsen): zo zie je waar de voorkant komt
  drawDoorArrow(ctx, type, x, y, r) {
    if (!canRotate(type)) return;
    const size = BUILDINGS[type].size;
    const [dx, dy] = [[0, 1], [-1, 0], [0, -1], [1, 0]][r & 3];
    const cx = x + size / 2; const cy = y + size / 2;
    const tip = toWorld(cx + dx * (size / 2 + 0.42), cy + dy * (size / 2 + 0.42));
    const a = toWorld(cx + dx * (size / 2 + 0.1) - dy * 0.22, cy + dy * (size / 2 + 0.1) + dx * 0.22);
    const b = toWorld(cx + dx * (size / 2 + 0.1) + dy * 0.22, cy + dy * (size / 2 + 0.1) - dx * 0.22);
    ctx.save();
    ctx.fillStyle = 'rgba(255,226,120,0.95)'; ctx.strokeStyle = 'rgba(60,40,10,0.85)'; ctx.lineWidth = 1.2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawDecor(ctx, d, t) {
    const p = toWorld(d.gx, d.gy);
    if (d.kind === 'bush') A.bush(ctx, p.x, p.y, 1.2);
    else if (d.kind === 'rock') A.rock(ctx, p.x, p.y, 1.2);
    else if (d.kind === 'stone') A.rock(ctx, p.x, p.y, d.s);
    else if (d.kind === 'gold' && A.prop3d(ctx, 'gold', Math.floor(d.gx * 5 + d.gy * 3) & 7, p.x, p.y + 1.2 * d.s, d.s)) { /* 3D */ }
    else if (d.kind === 'gold') {
      A.rock(ctx, p.x, p.y, d.s);
      ctx.fillStyle = '#f2c230';
      ctx.beginPath(); ctx.arc(p.x - 2, p.y - 5 * d.s, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(p.x + 3, p.y - 3 * d.s, 1.2, 0, Math.PI * 2); ctx.fill();
      if (Math.sin(t * 0.003 + d.gx * 7) > 0.92) { ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 2.5, p.y - 6 * d.s, 1.5, 1.5); }
    } else if (d.kind === 'berry' && A.prop3d(ctx, 'berry', Math.floor(d.gx * 3 + d.gy) % 3, p.x, p.y, 0.7)) { /* 3D */
    } else if (d.kind === 'berry') {
      A.bush(ctx, p.x, p.y, 1.4);
      ctx.fillStyle = '#d6324a';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(p.x - 3 + i * 2, p.y - 4 - (i % 2) * 2, 1, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  drawWalker(ctx, w, t) {
    const p = toWorld(w.gx, w.gy);
    if (this.sel && ((this.sel.type === 'walker' && this.sel.w === w) || (this.sel.type === 'villagers' && this.sel.job === w.job))) {
      const pulse = 0.6 + Math.sin(t * 0.008) * 0.3;
      ctx.strokeStyle = `rgba(255,225,90,${pulse})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 8, 4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffe28a';
      const ay = p.y - 30 + Math.sin(t * 0.008) * 2;
      ctx.beginPath(); ctx.moveTo(p.x - 4, ay); ctx.lineTo(p.x + 4, ay); ctx.lineTo(p.x, ay + 5); ctx.closePath(); ctx.fill();
    }
    const working = w.phase === 'work' && w.wait > 0 && w.job !== 'idle';
    const idle = w.job === 'idle';
    A.person(ctx, p.x, p.y, {
      ...w.m.opts(), ...(working ? { walking: false, working: true, phase: w.t * WORK_W } : {}), s: 0.9, skin: w.skin, civ: this.state.civ,
      body: idle ? '#a08560' : ['#8b6a43', '#7a5a3a', '#6f7f4a', '#8a5a4a'][w.skin % 4], hat: idle ? null : '#d8ae52',
      weapon: idle || w.phase === 'back' ? null : 'tool', tool: TOOL[w.job], carry: w.phase === 'back' && !idle ? w.job : null,
    });
  }

  // schermvak (wereldpixels) van het getekende gebouw
  buildingRect(b) {
    const size = BUILDINGS[b.type].size;
    const c = toWorld(b.x + size / 2, b.y + size / 2);
    const im = this.buildingImage(b);
    if (!im) return { x0: c.x - size * 32, y0: c.y - 50, x1: c.x + size * 32, y1: c.y + size * 16, c };
    const { spr, sc } = im;
    return { x0: c.x - spr.ax * sc, y0: c.y - spr.ay * sc, x1: c.x - spr.ax * sc + spr.w * sc, y1: c.y - spr.ay * sc + spr.h * sc, c, im };
  }

  // het gekozen gebouw doorschijnend bovenop tekenen als een ander gebouw ervoor staat:
  // zo zie je ook een klein gebouw achter het stadscentrum (dat je niet kunt verplaatsen)
  drawSelXray(ctx, t) {
    const s = this.state;
    if (this.selected == null || this.moveB || this.battleMode) return;
    const k = s.buildings.findIndex((x) => x.id === this.selected);
    const b = s.buildings[k];
    if (!b || !isPlaced(b) || b.hide || b.type === 'wall') return;
    const size = BUILDINGS[b.type].size; const d = b.x + b.y + size;
    const r = this.buildingRect(b);
    const area = Math.max(1, (r.x1 - r.x0) * (r.y1 - r.y0));
    let cover = 0;
    s.buildings.forEach((o, j) => {
      if (o === b || !isPlaced(o) || o.hide || o.type === 'wall') return;
      const od = o.x + o.y + BUILDINGS[o.type].size;
      if (od < d || (od === d && j < k)) return; // staat erachter
      const q = this.buildingRect(o);
      const w = Math.min(r.x1, q.x1) - Math.max(r.x0, q.x0); const h = Math.min(r.y1, q.y1) - Math.max(r.y0, q.y0);
      if (w > 0 && h > 0) cover = Math.max(cover, (w * h) / area);
    });
    if (cover < 0.2) return;
    const pulse = 0.7 + Math.sin(t * 0.006) * 0.2;
    ctx.save();
    if (r.im) { ctx.globalAlpha = 0.55; A.drawSprite(ctx, r.im.spr, r.c.x, r.c.y, r.im.sc); }
    const w = (size * A.TW) / 2 + 5; const hh = (size * A.TH) / 2 + 2.5;
    ctx.globalAlpha = 1;
    ctx.shadowColor = 'rgba(255,210,80,0.9)'; ctx.shadowBlur = 8;
    ctx.strokeStyle = `rgba(255,228,120,${pulse})`; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(r.c.x - w, r.c.y); ctx.lineTo(r.c.x, r.c.y - hh); ctx.lineTo(r.c.x + w, r.c.y); ctx.lineTo(r.c.x, r.c.y + hh); ctx.closePath(); ctx.stroke();
    ctx.restore();
  }

  drawBuilding(ctx, b, job, t, now, emit) {
    const size = BUILDINGS[b.type].size;
    const c = toWorld(b.x + size / 2, b.y + size / 2);
    const sel = this.selected === b.id;
    // Meer dan een half scherm buiten beeld: niet tekenen, enkel het gewone beeld alvast laten klaarmaken (een scherp beeld van elk
    // gebouw in de stad vulde het geheugen). Dichterbij maar niet te zien: het scherpe beeld klaarzetten, verder niets.
    const near = this.onScr(c.x - 32 * size - 20, c.y - 90 - 50 * size, 64 * size + 40, 110 + 66 * size, 0.5);
    if (!near) { if (b.level > 0) S3.get(b.type, b.level, this.state.civ, b.id, this.bVariant(b), 0, b.r); return; }
    if (sel) {
      const pulse = 0.5 + Math.sin(t * 0.006) * 0.25;
      A.diamond(ctx, c.x, c.y, size * A.TW + 6, size * A.TH + 3, `rgba(255,215,90,${pulse * 0.5})`, `rgba(255,225,120,${pulse + 0.3})`);
    }
    if (b.level === 0) {
      const p = job ? Math.min(1, Math.max(0, (now - job.start) / (job.end - job.start))) : 0;
      // bouwplaats in vier stadia (3D, propmodels.js 'site'); de bouwvakker staat ernaast, met zijn gezicht naar het werk
      if (!A.prop3d(ctx, 'site', size * 10 + Math.min(3, Math.floor(p * 4)), c.x, c.y)) A.scaffold(ctx, c.x, c.y, size, p);
      const [wx, wy] = A.P(size * 0.5 + 0.02, size * 0.1, 0);
      if (!this.calm) {
        A.person(ctx, c.x + wx, c.y + wy, { s: 0.9, body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'hammer', working: true, phase: t * WORK_W * 1.2, civ: this.state.civ, face: 4 });
        if (emit) { this.particles.dust(c.x + wx - 8, c.y + wy - 2, 2); if (Math.random() < 0.5) this.particles.sparks(c.x + wx - 7, c.y + wy - 9, 3); }
      }
    } else {
      const s3 = S3.get(b.type, b.level, this.state.civ, b.id, this.bVariant(b), this.treeNeed, b.r);
      if (s3 && !this.onScr(c.x - s3.ax - 24, c.y - s3.ay - 56, s3.w + 48, s3.h + 66)) return; // (met plaats voor vlag en rook)
      if (s3) A.drawSprite(ctx, s3, c.x, c.y, 1);
      else {
        // zolang het 3D-beeld niet klaar is: de getekende versie (bij een kwartslag gespiegeld, dat lijkt er het meest op)
        const flip = (b.r || 0) % 2 === 1;
        if (flip) { ctx.save(); ctx.translate(c.x, 0); ctx.scale(-1, 1); ctx.translate(-c.x, 0); }
        A.drawSprite(ctx, A.buildingSprite(b.type, b.level, this.team, this.state.civ, b.id, S3.has(b.type) ? 0 : this.treeNeed * bScale(b)), c.x, c.y, bScale(b));
        if (flip) ctx.restore();
      }
      if (s3 && s3.life && !this.battleMode) { // mensen en dieren op het erf (enkel in beeld)
        const F = this.figView; const w = size * 32;
        if (F && c.x + w > F.x0 && c.x - w < F.x1 && c.y + w > F.y0 && c.y - w < F.y1) {
          let turns = this.yardTurns.get(b.id); if (!turns) this.yardTurns.set(b.id, turns = []);
          drawYard(ctx, c.x, c.y, s3, t, { off: b.id * 7919, turns, calm: this.calm, zoom: this.cam.zoom });
        }
      }
      if (s3) this.drawOverlay3d(ctx, b, c, t, s3); else this.drawOverlay(ctx, b, c, t);
      if (sel) {
        // voorste randen van de voet in goud, over het gebouw heen: zo zie je duidelijk wat gekozen is
        const pulse = 0.7 + Math.sin(t * 0.006) * 0.25;
        const w = (size * A.TW) / 2 + 5; const hh = (size * A.TH) / 2 + 2.5;
        ctx.save();
        ctx.shadowColor = 'rgba(255,210,80,0.9)'; ctx.shadowBlur = 8;
        ctx.strokeStyle = `rgba(255,228,120,${pulse})`; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(c.x - w, c.y); ctx.lineTo(c.x, c.y + hh); ctx.lineTo(c.x + w, c.y); ctx.stroke();
        ctx.restore();
      }
      if (job && emit && !this.calm) this.particles.dust(c.x, c.y + 6, 1);
      if (b.type === 'smithy' && emit && !this.calm && Math.random() < 0.6) {
        const [gx, gy] = A.P(0.36, 0.3, 6);
        this.particles.sparks(c.x + gx, c.y + gy, 3);
      }
    }
  }

  // vlag, rook en gloed op de ankerpunten van het 3D-model
  drawOverlay3d(ctx, b, c, t, s3) {
    const a = s3.anchors || {};
    if (a.blades) {
      // wieken van het molentje op de boerderij (draaien)
      ctx.save(); ctx.translate(c.x + a.blades[0], c.y + a.blades[1]); ctx.rotate(this.calm ? 0.4 : t * 0.0015);
      ctx.fillStyle = '#efe6cf'; ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 0.6;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#5a3a1e'; ctx.fillRect(0, -0.6, 12, 1.2);
        ctx.fillStyle = '#efe6cf'; ctx.fillRect(3, 0.6, 9, 2.6); ctx.strokeRect(3, 0.6, 9, 2.6);
      }
      ctx.fillStyle = '#4d4f54'; ctx.beginPath(); ctx.arc(0, 0, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (a.flag) A.flag(ctx, c.x + a.flag[0], c.y + a.flag[1], b.type === 'tower' ? 14 : 17, this.team, this.calm ? 0 : t + b.id * 300, 1, A.civEmb(this.state.civ));
    if (a.smoke && !this.calm && (b.type !== 'house' || b.level >= 2 || b.id % 2 === 0)) A.smoke(ctx, c.x + a.smoke[0], c.y + a.smoke[1], t, b.id);
    if (a.glow) {
      if (b.type === 'smithy' || b.type === 'tower') { // vuur van de smidse of het vuurbaken op de toren
        const fl = 0.35 + Math.sin(t * 0.02) * 0.1 + Math.sin(t * 0.047) * 0.08;
        FX.drawGlow(ctx, c.x + a.glow[0], c.y + a.glow[1], 12, FX.FIRE, fl + 0.2);
      } else {
        const k = 0.5 + 0.5 * Math.sin(t * 0.004);
        // (een klein gebouw: enkel een glinstering, anders verdwijnt het dak onder een gele vlek)
        const big = BUILDINGS[b.type].size > 1;
        FX.drawGlow(ctx, c.x + a.glow[0], c.y + a.glow[1], big ? 16 : 8, 'rgba(255,220,120,1)', (0.35 + k * 0.35) * (big ? 0.85 : 0.6));
      }
    }
  }

  drawOverlay(ctx, b, c, t) {
    const L = b.level;
    const calm = this.calm;
    const ft = calm ? 0 : t; // vlaggen wapperen niet in een rustige stad
    const k = bScale(b);
    const at = (x, y, z) => { const [px, py] = A.P(x, y, z); return [c.x + px * k, c.y + py * k]; };
    switch (b.type) {
      case 'tc': {
        const st = A.STYLES[this.state.civ];
        // de kastelen van de volkeren hebben hun eigen vlaggen; anders een vlag op het hoogste punt
        const z = st ? [0, 50, st.tcFlag || { flat: 70, crenel: 74, pagoda: 76, greek: 72, dome: 82 }[st.roof], null, null][L] : [0, 50, 78, 92, 96][L];
        const [x, y] = L === 1 ? at(0.7, 0, 46) : at(0, 0, z || 0);
        if (L === 1 || z) A.flag(ctx, x, y, 18, this.team, ft, 1, A.civEmb(this.state.civ));
        if (L === 1 && !calm) A.smoke(ctx, ...at(-0.3, 0, 46), t, b.id);
        break;
      }
      case 'barracks': { const h = 22 + L * 5; A.flag(ctx, ...at(0, 0, h), 16, this.team, ft, 1, A.civEmb(this.state.civ)); break; }
      case 'tower': { const h = 44 + L * 14 + 5 + (L >= 3 ? 16 : 0); A.flag(ctx, ...at(0, 0, h), 14, this.team, ft, 1, A.civEmb(this.state.civ)); break; }
      case 'house':
        if (calm) break;
        if (L === 2) A.smoke(ctx, ...at(0.17, -0.11, 37), t, b.id);
        if (L === 3) A.smoke(ctx, ...at(-0.195, -0.145, 48), t, b.id);
        break;
      case 'smithy': {
        const h = 18 + L * 2;
        if (!calm) A.smoke(ctx, ...at(0.13, -0.18, h + 25), t, b.id);
        const [gx, gy] = at(0.302, -0.15, 5);
        const fl = 0.35 + Math.sin(t * 0.02) * 0.1 + Math.sin(t * 0.047) * 0.08;
        ctx.fillStyle = `rgba(255,140,40,${fl})`;
        ctx.beginPath(); ctx.arc(gx, gy, 9, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'farm':
        if (L >= 3) {
          const [mx, my] = at(-0.32, -0.32, 23);
          ctx.save(); ctx.translate(mx + 4, my); ctx.rotate(calm ? 0.4 : t * 0.0015);
          ctx.fillStyle = '#efe6cf'; ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 0.6;
          for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(0, -1.5, 13, 3); ctx.strokeRect(0, -1.5, 13, 3); }
          ctx.restore();
        }
        break;
      case 'monument': {
        // glinsterende top
        const top = 12 * Math.max(1, L) + 30 + L * 6 + 12;
        const [mx, my] = at(0, 0, top);
        const a = 0.5 + 0.5 * Math.sin(t * 0.004);
        FX.drawGlow(ctx, mx, my, 16, 'rgba(255,220,120,1)', 0.35 + a * 0.35);
        break;
      }
      default:
    }
  }

  drawProgress(ctx, x, y, job, now) {
    const p = Math.min(1, Math.max(0, (now - job.start) / (job.end - job.start)));
    const w = 46;
    ctx.fillStyle = 'rgba(30,20,10,0.78)';
    ctx.beginPath(); ctx.roundRect(x - w / 2 - 2, y - 2, w + 4, 8, 4); ctx.fill();
    const gr = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    gr.addColorStop(0, '#d9a43a'); gr.addColorStop(1, '#ffe28a');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y, Math.max(3, w * p), 4, 2); ctx.fill();
    // hamertje
    ctx.save(); ctx.translate(x - w / 2 - 8, y + 2); ctx.rotate(-0.6);
    ctx.fillStyle = '#7a5129'; ctx.fillRect(-0.8, -1, 1.6, 7);
    ctx.fillStyle = '#9aa1ab'; ctx.fillRect(-3, -2.5, 6, 3);
    ctx.restore();
  }

  drawWallProgress(ctx, job, now) {
    const k = buildRing(this.state);
    const c = toWorld(N / 2, N + k + 0.6);
    this.drawProgress(ctx, c.x, c.y - 36, job, now);
  }

  centerOn(b) {
    const size = BUILDINGS[b.type].size;
    const c = toWorld(b.x + size / 2, b.y + size / 2);
    this.cam.x = c.x; this.cam.y = c.y - 30;
  }

  // de stadsmuur heeft geen eigen plaats: naar het midden van de muren (of het stadscentrum als er nog geen zijn)
  centerOnWalls() {
    const s = plannedWalls(this.state);
    const tiles = [...(s.walls || []), ...(s.gates || [])];
    if (!tiles.length) { this.centerOn(s.buildings.find((b) => b.type === 'tc')); return; }
    // een poort als die er is (die ziet men het best), anders het muurstuk dat het dichtst bij het midden ligt
    let gx = 0; let gy = 0;
    for (const n of tiles) { const { i, j } = tileOf(n); gx += i; gy += j; }
    gx /= tiles.length; gy /= tiles.length;
    let best = null; let bd = Infinity;
    for (const n of (s.gates || []).length ? s.gates : tiles) {
      const { i, j } = tileOf(n);
      const d = (i - gx) ** 2 + (j - gy) ** 2;
      if (d < bd) { bd = d; best = [i, j]; }
    }
    this.centerOnPos(best[0] + 0.5, best[1] + 0.5);
  }

  centerOnPos(gx, gy) {
    const c = toWorld(gx, gy);
    this.cam.x = c.x; this.cam.y = c.y - 20;
    this.cam.clamp();
  }
}
