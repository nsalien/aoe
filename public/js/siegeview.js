// Het slagveld van een belegering: de echte stad van de verdediger (getekend door TownView, met zijn grond,
// bomen, gebouwen, muren en poorten) met daarin de troepen van beide kanten, pijlen, puin en het plein.
import * as A from './art.js';
import * as FIG from './figures.js';
import * as FX from './fx.js';
import * as S3 from './sprite3d.js';
import { TownView } from './town.js';
import { Mist } from './mist.js';
import { BattleFX, standard } from './battlefx.js';
import { gaitOf } from './motion.js';
import { onLost } from './canvasloss.js';
import { isoFns } from './iso.js';
import { UNITS } from '../shared/rules.js';
import { soldierOpts, lookOf } from './troops.js';
import { tileOf } from '../shared/territory.js';
import { FB, nav, inZone, cellOf, isRangedK, mobile, role, aliveN } from '../shared/fieldbattle.js';

const { toWorld, toGrid } = isoFns(A.TW, A.TH);
const TAU = Math.PI * 2;
const isCav = (k) => UNITS[k] && UNITS[k].type === 'cav';
const EMPTY_V = { idle: 0, food: 0, wood: 0, stone: 0, gold: 0 };
const DEAD_MS = 26000; // zo lang blijft een gevallene liggen
const LEDGE_Z = 10; // niveau 1-2: de richel achter de palen waar je op staat (walls3d.js LEDGE)

// de stad zoals TownView ze verwacht (zonder dorpelingen, soldaten of oorlogsmist)
function fakeTown(v) {
  const base = { t: 0, builds: [], queues: {}, units: {}, villagers: { ...EMPTY_V }, field: [], harvests: [], nodes: [] };
  if (v.camp) {
    return { ...base, civ: null, walls: [], gates: [],
      buildings: [{ id: 1, type: 'tc', x: -99, y: -99, level: 3, hide: true }, { id: 2, type: 'wall', x: -1, y: -1, level: 0 }],
      terr: { seed: v.seed, cl: [], lots: [], fights: [] } };
  }
  return { ...base, civ: v.civ || null, buildings: v.buildings.map((b) => ({ ...b })), walls: [...(v.walls || [])], gates: [...(v.gates || [])],
    terr: { seed: v.seed, cl: v.cl || [], lots: v.lots || [], fights: [] } };
}

// hoop puin van een gesloopte muur, poort of toren (bewaard als afbeelding): blokken en brokken die kriskras op elkaar liggen, met
// een lichte bovenkant, een zon- en een schaduwkant. De steen heeft de kleur van de muren van het volk.
const RUB = 3; const rubble = new Map();
onLost(() => rubble.clear());
const RUB_TONE = { egypt: [212, 184, 132], greek: [206, 200, 186], yamato: [176, 170, 156], babylon: [184, 146, 100], persia: [216, 203, 176], chinese: [134, 130, 126], turks: [196, 180, 152], vikings: [146, 140, 130] };
const poly = (ctx, P, col) => { ctx.fillStyle = col; ctx.beginPath(); P.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill(); };
// een blok (of balk) op de grond: middelpunt (x, y), halve lengte a, halve breedte b, hoogte h, gedraaid over an. De twee kanten
// naar de kijker krijgen licht volgens hun richting (zon van links), dan de bovenkant.
function chunk(ctx, x, y, a, b, h, an, rgb, tilt = 0) {
  const c = Math.cos(an); const s = Math.sin(an); const tone = (k) => `rgb(${rgb.map((v) => Math.min(255, v * k) | 0).join()})`;
  const Q = [[a, b], [-a, b], [-a, -b], [a, -b]].map(([u, v]) => [x + u * c - v * s, y + (u * s + v * c) * 0.5 - (u / a) * tilt]);
  for (let i = 0; i < 4; i++) {
    const p = Q[i]; const q = Q[(i + 1) % 4]; const nx = [0, -1, 0, 1][i]; const ny = [1, 0, -1, 0][i]; // buitenkant van deze zijde
    const wx = nx * c - ny * s; const wy = nx * s + ny * c; if (wy <= 0) continue; // van de kijker weg
    poly(ctx, [p, q, [q[0], q[1] - h], [p[0], p[1] - h]], tone(0.6 - wx * 0.17));
  }
  const T = Q.map(([u, v]) => [u, v - h]); poly(ctx, T, tone(1.02));
  ctx.strokeStyle = 'rgba(28,20,12,0.4)'; ctx.lineWidth = 0.35; ctx.beginPath(); T.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.stroke();
}
function paintRubble(ctx, x, y, seed, s, stone, tower, civ) {
  let r = (((Math.floor(seed) * 9301 + 49297) % 233280) + 233280) % 233280; // ook voor negatieve tegels positief
  const R = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.5); FX.puff(ctx, 'dust', 0, 0, 27 * s, 0.75, Math.floor(seed)); FX.puff(ctx, 'dark', 1, 1, 21 * s, 0.4, Math.floor(seed) + 1); ctx.restore();
  const base = RUB_TONE[civ] || [172, 164, 150]; const wood = [[138, 95, 52], [111, 74, 39], [161, 116, 63]];
  // van achter naar voor; naar het midden toe ligt het hoger
  const list = []; const n = stone ? (tower ? 46 : 30) : tower ? 26 : 17;
  for (let i = 0; i < n; i++) { const a = R() * TAU; const d = Math.sqrt(R()); list.push([x + Math.cos(a) * d * 18 * s, y + Math.sin(a) * d * 8 * s, R(), R() * Math.PI, (1 - d) * 7.5 * s, d, R()]); }
  list.sort((a, b) => a[1] - b[1]);
  for (const [px, y0, v, an, up, d, q] of list) {
    const py = y0 - up;
    if (stone && q > 0.12) {
      const big = d < 0.7 && v > 0.45; const k = (big ? 2.5 : 1.3) * Math.sqrt(s) * (0.8 + v * 0.45); const g = 0.84 + q * 0.26;
      chunk(ctx, px, py, k * 1.25, k * 0.85, k * (0.75 + q * 0.4), an, base.map((c) => c * g), (v - 0.5) * k * 0.7);
    } else { // gebroken balken (houten muur), en in steenpuin hier en daar een plank
      const l = (stone ? 4.5 : 7) * (0.7 + v * 0.6) * Math.sqrt(s);
      chunk(ctx, px, py, l, 0.95 * Math.sqrt(s), 1.5 * Math.sqrt(s), an, wood[Math.floor(v * 3)], (q - 0.5) * 3.4);
    }
  }
}

// Waar komt het bordje van een regiment? Boven zijn midden, net boven wie daar staat. Een regiment dat verspreid staat (langs de
// muur, om een hoek) heeft in het midden vaak niemand: dan bij de soldaat die er het dichtst bij staat, anders zweeft het bordje
// ergens in het veld. at = [x, y, bovenkant] van elke soldaat (schermpunten), r = hoe ver 'daar' reikt.
export function bannerSpot(at, cx, cy, r) {
  let near = at[0]; let bd = Infinity; let far = 0;
  for (const q of at) { const d = Math.hypot(q[0] - cx, (q[1] - cy) * 1.6); if (d < bd) { bd = d; near = q; } far = Math.max(far, d); }
  const x = bd > r ? near[0] : cx; const y = bd > r ? near[1] : cy;
  let top = Infinity;
  // dicht bij elkaar: boven de hele groep; verspreid: enkel boven wie vlak bij het bordje staat
  for (const q of at) if (far < r * 2.6 ? Math.abs(q[0] - x) < r * 1.2 : Math.abs(q[0] - x) < r && Math.abs(q[1] - y) < r * 1.3) top = Math.min(top, q[2]);
  return { x, y, top: top === Infinity ? near[2] : top };
}

export class SiegeView extends TownView {
  constructor(canvas, bv) {
    super(canvas);
    this.battleMode = true;
    this.mist = new Mist(FX.LOW_POWER, true); // rond het slagveld hangt lichte ochtendnevel
    this.bv = bv;
    this.key = null;
    this.falls = new Map(); // wie van de muur viel (fallen)
    this.fx = new BattleFX(this.particles); // rook, stof, brokstukken, pijlen in de grond (battlefx.js)
    this.cam.onClick = (sx, sy, e) => bv.click(sx, sy, e);
    this.cam.onRightClick = (sx, sy) => bv.command(sx, sy);
    this.cam.onLongPress = (sx, sy) => bv.longPress(sx, sy);
    this.cam.onHover = (sx, sy) => { this.hoverS = sx < 0 ? null : { x: sx, y: sy }; };
  }

  // een zware inslag of een instortende muur laat het beeld even schudden
  drawFrame(t, dt, ...rest) {
    this.dt = dt;
    const q = this.fx.offset(dt); const { cam } = this;
    if (!q) return super.drawFrame(t, dt, ...rest);
    const { x, y } = cam; cam.x += q.x / cam.zoom; cam.y += q.y / cam.zoom;
    try { return super.drawFrame(t, dt, ...rest); } finally { cam.x = x; cam.y = y; }
  }

  // de gewone stadsklikken doen hier niets
  click() {}
  longPress() {}
  updateCursor() {}

  setBattle(st) {
    const meta = st.meta || {};
    const v = (meta.view && (meta.view.camp || meta.view.buildings)) ? meta.view : { seed: 50000, camp: true };
    const key = `${v.seed}|${st.t0}`;
    const defColor = (meta.def && meta.def.color) || '#c0392b';
    if (this.key !== key) {
      this.key = key; this.falls = new Map(); this.zs = new Map();
      this.view = v;
      this.fake = fakeTown(v);
      this.wallsOrig = [...this.fake.walls]; this.gatesOrig = [...this.fake.gates];
      this.townKey = null;
      // roverskamp of open veld: geen stadsplein met een kruispunt, enkel de weg waarlangs de aanvaller komt (bakeGround)
      const d = st.dir || { x: -1, y: 0 }; const ax = Math.abs(d.x) >= Math.abs(d.y); const ri = ax ? (d.x > 0 ? 2 : 3) : d.y > 0 ? 0 : 1;
      this.wild = !v.camp ? null : v.field ? { roads: ax ? [2, 3] : [0, 1] } : { roads: [ri], camp: st.tents || [] };
      this.bst = st;
      this.setTown(v.seed, defColor);
      this.setState(this.fake);
      const b = st.box;
      const pts = [toWorld(b.x0, b.y0), toWorld(b.x0 + b.w, b.y0), toWorld(b.x0, b.y0 + b.h), toWorld(b.x0 + b.w, b.y0 + b.h)];
      this.cam.bounds = { x0: Math.min(...pts.map((p) => p.x)) + 60, x1: Math.max(...pts.map((p) => p.x)) - 60, y0: Math.min(...pts.map((p) => p.y)) + 40, y1: Math.max(...pts.map((p) => p.y)) - 20 };
      this.zoneKey = null; this.deadWalls = -1;
      this.focus(st);
    }
    this.team = defColor;
    this.syncDamage(st);
  }

  // bomen die het leger voor de slag kapte (open veld voor de muur), niet tekenen
  refreshTrees() {
    super.refreshTrees();
    const st = this.bst;
    if (!st || !this.visTrees) return;
    this.visTrees = this.visTrees.filter((t) => { const c = cellOf(st, t.i + 0.5, t.j + 0.5); return c < 0 || st.grid[c] === 'f'; });
    this.stumps = [];
  }

  // camera op je eigen troepen (en een beetje richting de stad). keepZoom = enkel verschuiven (knop 'Naar je troepen').
  // Begin-zoom volgens het scherm: een gsm liggend heeft maar ±250 px hoogte, daar start je verder uitgezoomd.
  focus(st, keepZoom = false) {
    const mine = st.units.filter((u) => u.s === this.bv.side && u.hp > 0 && mobile(u));
    const c = mine.length ? { x: mine.reduce((a, u) => a + u.x, 0) / mine.length, y: mine.reduce((a, u) => a + u.y, 0) / mine.length } : st.plaza;
    const f = this.bv.side === 0 ? 0.35 : 0;
    const p = toWorld(c.x + (st.plaza.x - c.x) * f, c.y + (st.plaza.y - c.y) * f);
    this.cam.resize();
    this.fitLimits(st);
    if (!keepZoom) this.cam.zoom = Math.max(this.cam.minZoom, this.cam.h < 420 ? 0.6 : this.cam.w < 700 ? 0.8 : 1.05);
    this.cam.x = p.x; this.cam.y = p.y - 20;
    this.cam.clamp();
  }

  // zo ver mag je uitzoomen: tot het hele slagveld in beeld past (op een klein scherm verder dan in de stad)
  fitZoom(st) {
    const b = st.box;
    const w = (b.w + b.h) * (A.TW / 2); const h = (b.w + b.h) * (A.TH / 2) + 60;
    return Math.min(this.cam.w / w, this.cam.h / h);
  }

  fitLimits(st) {
    if (!st || !st.box || !this.cam.w) return;
    this.cam.minZoom = Math.max(0.2, Math.min(0.38, this.fitZoom(st)));
    if (this.cam.zoom < this.cam.minZoom) this.cam.zoom = this.cam.minZoom;
  }

  // overzicht: het hele slagveld in beeld
  fitAll(st) {
    const b = st.box;
    this.cam.resize();
    this.fitLimits(st);
    const c = toWorld(b.x0 + b.w / 2, b.y0 + b.h / 2);
    this.cam.movedAt = performance.now();
    this.cam.zoom = Math.max(this.cam.minZoom, Math.min(this.cam.maxZoom, this.fitZoom(st)));
    this.cam.x = c.x; this.cam.y = c.y - 20;
    this.cam.clamp();
  }

  // gesloopte muren en torens verdwijnen uit de tekening van de stad
  syncDamage(st) {
    let dead = 0;
    for (const w of st.walls) if (w.hp <= 0) dead++;
    if (dead !== this.deadWalls) {
      this.deadWalls = dead;
      const gone = new Set(st.walls.filter((w) => w.hp <= 0).map((w) => `${w.i},${w.j}`));
      const alive = (list) => list.filter((idx) => { const p = tileOf(idx); return !gone.has(`${p.i},${p.j}`); });
      this.fake.walls = alive(this.wallsOrig); this.fake.gates = alive(this.gatesOrig);
    }
    for (const u of st.units) {
      if (u.k !== 'tower' || u.hp > 0) continue;
      const b = this.fake.buildings.find((x) => x.id === u.b);
      if (b && !b.hide) b.hide = true;
    }
  }

  // poort: open zolang er verdedigers vlakbij zijn
  gateOpenness(seg) {
    if (!this.gateOpen) this.gateOpen = new Map();
    const st = this.bv.state;
    let near = false;
    if (st) {
      for (const u of st.units) {
        if (u.s !== 1 || u.hp <= 0 || !mobile(u)) continue;
        const p = this.bv.pos(u);
        if (Math.abs(p.x - seg.cx) < 1.3 + (seg.w - 1) * 0.5 && Math.abs(p.y - seg.cy) < 1.3 + (seg.w - 1) * 0.5) { near = true; break; }
      }
    }
    const tnow = performance.now();
    const g = this.gateOpen.get(seg.idx) || { v: 0, at: tnow };
    const dt = Math.min(200, tnow - g.at);
    g.v = near ? Math.min(1, g.v + dt / 450) : Math.max(0, g.v - dt / 700);
    g.at = tnow;
    this.gateOpen.set(seg.idx, g);
    return g.v * g.v * (3 - 2 * g.v);
  }

  wallZ() {
    const L = this.bv.state ? this.bv.state.wallL || 1 : 1;
    return L >= 3 ? 16 + L * 2 : 15;
  }

  // staat deze eenheid (op dit moment, op het scherm) op de muur? (de verdediger, of een aanvaller die na een bres
  // naar boven klom)
  zOf(u, p) {
    if (!mobile(u)) return 0;
    const st = this.bv.state;
    const c = cellOf(st, p.x, p.y);
    if (c < 0) return 0;
    const nv = nav(st);
    return (u.s ? nv.p1 : nv.p0)[c] === 3 ? this.walkZ() : 0;
  }

  // hoogte van de weergang (stenen muur) of van de richel achter de palen (niveau 1-2)
  walkZ() { return (this.bv.state && this.bv.state.wallL >= 3) ? this.wallZ() : LEDGE_Z; }

  // het getekende muurstuk op een tegel (wallring.js): welke kant is buiten, staat er een toren?
  pieceAt(i, j) {
    const segs = this.wallSegments();
    if (this._pieces !== segs) { this._pieces = segs; this._pieceMap = new Map(segs.filter((q) => q.tile).map((q) => [`${q.i},${q.j}`, q])); }
    return this._pieceMap.get(`${i},${j}`) || null;
  }

  // muur- en poorttegels die nog staan (per slag en per verandering aan de muren)
  wallTiles() {
    const st = this.bv.state;
    const key = `${st.t0}|${st.nv}`;
    if (this._wt && this._wtKey === key) return this._wt;
    const m = new Map();
    for (const w of st.walls) if (w.hp > 0) m.set(`${w.i},${w.j}`, w.g ? 2 : 1);
    this._wt = m; this._wtKey = key;
    return m;
  }

  // De muur is maar 0,18 tegel breed (een weergang met kantelen langs beide kanten), maar soldaten staan in het
  // slagveld verspreid over de hele tegel. Wie op de muur staat, tekenen we daarom midden op de weergang, langs de
  // richting van de muur ('x' of 'y'). Ook gebruikt om op een soldaat te tikken.
  wallSpot(x, y) {
    const W = this.wallTiles();
    const i = Math.floor(x); const j = Math.floor(y); const cx = i + 0.5; const cy = j + 0.5;
    const ex = W.has(`${i + 1},${j}`) || W.has(`${i - 1},${j}`); const ey = W.has(`${i},${j + 1}`) || W.has(`${i},${j - 1}`);
    const ax = ex && ey ? (Math.abs(x - cx) >= Math.abs(y - cy) ? 'x' : 'y') : ey ? 'y' : 'x';
    return ax === 'x' ? { x, y: cy, ax, i, j } : { x: cx, y, ax, i, j };
  }

  // waar en hoe hoog een soldaat getekend wordt; smooth = vloeiend op- en afklimmen (enkel bij het tekenen)
  drawPos(u, p, smooth = false) {
    if (u.hp <= 0) return this.fallen(u, p) || { x: p.x, y: p.y, z: 0, ax: null, f: 0 };
    const z = smooth ? this.zSmooth(u, p) : this.zOf(u, p);
    if (z <= 0) return { x: p.x, y: p.y, z: 0, ax: null, f: 0 };
    const sp = this.wallSpot(p.x, p.y);
    const f = Math.min(1, z / this.walkZ());
    // iets naar de binnenkant (achter de borstwering, of op de richel achter de palen); wie bij een muurtoren staat, staat ernaast
    const q = this.pieceAt(sp.i, sp.j); let da = 0;
    if (q) {
      const X = sp.ax === 'x'; const out = q.o[X ? 0 : 1] || 0; const off = -out * ((this.bv.state.wallL || 1) >= 3 ? 0.035 : 0.09);
      if (X) sp.y += off; else sp.x += off;
      if (q.t) { const a = X ? p.x - sp.i - 0.5 : p.y - sp.j - 0.5; const lo = q.m[X ? 2 : 3]; const hi = q.m[X ? 0 : 1]; const sg = !lo ? 1 : !hi ? -1 : a < 0 ? -1 : 1; da = sg * (0.3 + Math.abs(a) * 0.4) - a; }
      const o = smooth && this.zs && this.zs.get(u.id);
      if (o) { const tn = performance.now(); const step = Math.min(0.2, (tn - (o.dat || tn)) / 1000) * 1.5; o.dat = tn; o.da = o.da === undefined ? da : o.da + Math.max(-step, Math.min(step, da - o.da)); da = o.da; }
      if (X) sp.x += da; else sp.y += da;
    }
    const d = { x: p.x + (sp.x - p.x) * f, y: p.y + (sp.y - p.y) * f, z, ax: sp.ax, f, i: sp.i, j: sp.j };
    if (smooth) { const o = this.zs.get(u.id); if (o) { o.px = d.x; o.py = d.y; } } // van hier valt hij als hij sneuvelt
    return d;
  }

  // Wie op de muur sneuvelt, valt eraf en blijft aan de binnenkant op de grond liggen: de weergang is te smal voor een lichaam, en
  // stort het muurstuk later in, dan zou hij in de lucht blijven hangen. null = hij stond gewoon op de grond.
  fallen(u, p) {
    let q = this.falls.get(u.id);
    if (q === undefined) {
      const o = this.zs && this.zs.get(u.id); const z0 = o && performance.now() - o.at < 1500 ? o.z : this.zOf(u, p);
      q = null;
      if (z0 > 0) {
        const st = this.bv.state; const sp = this.wallSpot(p.x, p.y); const X = sp.ax === 'x'; const w = this.pieceAt(sp.i, sp.j);
        // naar binnen: weg van de buitenkant van het muurstuk (of anders naar het plein)
        const out = (w && w.o[X ? 0 : 1]) || 0; const dir = out ? -Math.sign(out) : (X ? st.plaza.y - p.y : st.plaza.x - p.x) >= 0 ? 1 : -1;
        const c = cellOf(st, sp.i + 0.5 + (X ? 0 : dir), sp.j + 0.5 + (X ? dir : 0));
        const off = dir * (c >= 0 && st.grid[c] !== 'b' && st.grid[c] !== '~' ? 0.58 + ((u.id * 37) % 11) * 0.025 : 0.4); // tegen een gebouw: vlak naast de muur
        const x0 = o && o.px != null ? o.px : sp.x; const y0 = o && o.py != null ? o.py : sp.y;
        q = { x0, y0, z0, x1: X ? x0 : sp.i + 0.5 + off, y1: X ? sp.j + 0.5 + off : y0, front: dir > 0, d: sp.i + sp.j + 1 };
      }
      this.falls.set(u.id, q);
    }
    if (!q) return null;
    const f = Math.max(0, Math.min(1, (this.bv.clock() - this.bv.state.t0 - u.died) / 420));
    const x = q.x0 + (q.x1 - q.x0) * f; const y = q.y0 + (q.y1 - q.y0) * f;
    return { x, y, z: q.z0 * (1 - f * f), ax: null, f: 0, dep: q.front ? Math.max(x + y, q.d + 0.6) : Math.min(x + y, q.d - 0.1) };
  }

  // De borstwering (kantelen, palen) aan de kant van de kijker staat vóór de benen van wie op de muur staat: na de soldaat tekenen
  // we dat stuk van de muur er opnieuw overheen, enkel rond hem (S3.getWallTile met front). Werkt voor elke vorm van muur.
  drawParapet(ctx, d, x, y) {
    const L = this.bv.state.wallL || 1; const X = d.ax === 'x'; const a = (X ? d.x - d.i : d.y - d.j) - 0.5;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 15, y - 26, 30, 36); ctx.clip();
    for (const k of a > 0.1 ? [0, 1] : a < -0.1 ? [-1, 0] : [0]) {
      const i = d.i + (X ? k : 0); const j = d.j + (X ? 0 : k); const q = this.pieceAt(i, j); if (!q) continue;
      const spr = S3.getWallTile(q, L, this.treeNeed, this.state.civ || null, true); if (!spr) continue;
      const c = toWorld(i + 0.5, j + 0.5); A.drawSprite(ctx, spr, c.x, c.y, 1);
    }
    ctx.restore();
  }

  // hoogte op het scherm, vloeiend: wie de muur op- of afgaat, klimt zichtbaar (in plaats van te springen)
  zSmooth(u, p) {
    if (!this.zs) this.zs = new Map();
    const o = this.zs.get(u.id);
    const zt = this.zOf(u, p);
    const tnow = performance.now();
    if (!o || tnow - o.at > 500) { this.zs.set(u.id, { z: zt, at: tnow }); return zt; }
    const step = ((tnow - o.at) / 1000) * 70; // ±70 pixels per seconde naar boven of beneden
    o.z = o.z < zt ? Math.min(zt, o.z + step) : Math.max(zt, o.z - step);
    o.at = tnow;
    return o.z;
  }

  // ---------- onder de troepen: opstelplaats, plein, looplijnen ----------
  underlay(ctx, t, now, inView) {
    const bv = this.bv; const st = bv.state;
    if (!st) return;
    const bt = now - st.t0;
    this.fx.update(st, bt, this.dt || 16, (u) => {
      const p = u.k === 'tower' ? { x: u.x, y: u.y, z: 0 } : this.drawPos(u, bv.pos(u)); // op de muur: vanaf de weergang
      const a = toWorld(p.x, p.y);
      return { x: a.x, y: a.y - (u.k === 'tower' ? 70 : u.k === 'elephant' ? 44 : isCav(u.k) ? 26 : 16 + p.z) };
    }, toWorld, isRangedK);
    this.fx.ground(ctx, inView);
    const nv = nav(st);
    // opstelplaats tijdens de opstelling
    if (st.phase === 'deploy' && bv.manual) {
      const zk = `${bv.side}|${st.nv}`;
      if (this.zoneKey !== zk) {
        this.zoneKey = zk;
        this.zone = [];
        const set = new Set();
        for (let c = 0; c < nv.N; c++) if (inZone(st, nv, bv.side, c)) { this.zone.push(c); set.add(c); }
        // rand van het gebied: zijden van een zonetegel waar geen zonetegel naast ligt
        this.zoneEdge = [];
        const w = st.box.w;
        for (const c of this.zone) {
          const i = st.box.x0 + (c % w); const j = st.box.y0 + Math.floor(c / w);
          if (!set.has(c - w) || c < w) this.zoneEdge.push([i, j, i + 1, j]);
          if (!set.has(c + w)) this.zoneEdge.push([i, j + 1, i + 1, j + 1]);
          if (c % w === 0 || !set.has(c - 1)) this.zoneEdge.push([i, j, i, j + 1]);
          if ((c + 1) % w === 0 || !set.has(c + 1)) this.zoneEdge.push([i + 1, j, i + 1, j + 1]);
        }
      }
      const pulse = 0.26 + Math.sin(t * 0.004) * 0.06;
      ctx.fillStyle = bv.side ? `rgba(120,200,255,${pulse})` : `rgba(255,220,90,${pulse})`;
      ctx.beginPath();
      for (const c of this.zone) {
        const i = st.box.x0 + (c % st.box.w); const j = st.box.y0 + Math.floor(c / st.box.w);
        const a = toWorld(i, j); const b = toWorld(i + 1, j); const d = toWorld(i + 1, j + 1); const e = toWorld(i, j + 1);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(d.x, d.y); ctx.lineTo(e.x, e.y); ctx.closePath();
      }
      ctx.fill();
      ctx.strokeStyle = bv.side ? 'rgba(150,215,255,0.95)' : 'rgba(255,225,110,0.95)'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (const [i0, j0, i1, j1] of this.zoneEdge) { const a = toWorld(i0, j0); const b = toWorld(i1, j1); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
      ctx.stroke();
    }
    // het plein: wie het lang genoeg houdt, wint (niet in de Slag om de Vallei: twee gelijke legers)
    if (!st.even) {
      const P = toWorld(st.plaza.x, st.plaza.y);
      const rx = FB.capR * A.TW * 0.5 * 1.41; const ry = rx / 2;
      ctx.save();
      ctx.setLineDash([6, 6]); ctx.lineWidth = 1.6;
      ctx.strokeStyle = st.cap > 0 ? 'rgba(255,90,60,0.85)' : 'rgba(255,240,200,0.45)';
      ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      if (st.cap > 0) {
        ctx.strokeStyle = 'rgba(255,90,60,0.95)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(P.x, P.y, rx + 4, ry + 2, 0, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, st.cap / FB.capMs)); ctx.stroke();
      }
      ctx.restore();
    }
    // gekozen regimenten op weg: hun route, de plaatsen waar ze komen te staan en hun richting (zoals in Rome: Total War)
    if (bv.sel.size && st.regs) {
      ctx.save();
      for (const id of bv.sel) {
        const r = st.regs[id - 1];
        if (!r || r.st !== 'move' || r.gx == null) continue;
        const list = st.units.filter((u) => u.sq === id && u.hp > 0);
        if (!list.length) continue;
        ctx.setLineDash([4, 5]); ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(255,240,180,0.55)';
        const a = toWorld(r.x, r.y);
        ctx.beginPath(); ctx.moveTo(a.x, a.y);
        for (const q of r.path || []) { const b = toWorld(q[0], q[1]); ctx.lineTo(b.x, b.y); }
        ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(150,240,120,0.42)'; ctx.strokeStyle = 'rgba(40,90,20,0.5)'; ctx.lineWidth = 0.8;
        for (const u of list) { const h = toWorld(u.hx, u.hy); ctx.beginPath(); ctx.ellipse(h.x, h.y, 4.5, 2.2, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
        this.arrow(ctx, r.gx, r.gy, r.fx, r.fy, 1.6, 'rgba(150,240,120,0.85)');
      }
      ctx.restore();
    }
    // de lijn die je nu trekt: waar de formatie komt en waar ze naartoe kijkt
    const dg = bv.drag;
    if (dg) {
      const a = toWorld(dg.ax, dg.ay); const b = toWorld(dg.bx, dg.by);
      ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,225,110,0.9)'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      this.arrow(ctx, (dg.ax + dg.bx) / 2, (dg.ay + dg.by) / 2, dg.fx, dg.fy, 2, 'rgba(255,225,110,0.95)');
      ctx.restore();
    }
    // waar je net een bevel gaf
    const m = bv.mark;
    if (m && performance.now() - m.at < 900) {
      const f = (performance.now() - m.at) / 900;
      const p = toWorld(m.x, m.y);
      ctx.strokeStyle = m.attack ? `rgba(230,60,40,${1 - f})` : m.warn ? `rgba(255,170,40,${1 - f})` : `rgba(150,240,120,${1 - f})`;
      ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, 8 + f * 18, 4 + f * 9, 0, 0, TAU); ctx.stroke();
    }
  }

  // een pijl op de grond vanaf tegel (x, y) in richting (fx, fy)
  arrow(ctx, x, y, fx, fy, len, color) {
    const a = toWorld(x, y); const b = toWorld(x + fx * len, y + fy * len);
    const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1; const ux = dx / d; const uy = dy / d;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x - ux * 6, b.y - uy * 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - ux * 10 - uy * 6, b.y - uy * 10 + ux * 6); ctx.lineTo(b.x - ux * 10 + uy * 6, b.y - uy * 10 - ux * 6); ctx.closePath(); ctx.fill();
  }

  // ---------- de troepen tussen de gebouwen ----------
  battleItems(items, now, inView) {
    const bv = this.bv; const st = bv.state;
    if (!st) return;
    const bt = now - st.t0;
    const t = this.frameT;
    const meta = st.meta || {};
    this.colors = [(meta.att && meta.att.color) || '#2e6fb5', (meta.def && meta.def.color) || '#c0392b'];
    // puin van gesloopte muren en poorten
    for (const w of st.walls) {
      if (w.hp > 0) continue;
      items.push({ depth: w.i + w.j + 1, kind: 'x', draw: (ctx) => this.drawRubble(ctx, w.i + 0.5, w.j + 0.5, w.i * 31 + w.j, w.g ? 1.2 : 1, bt - (w.died || 0)) });
    }
    // tenten en een kampvuur bij een roverskamp
    if (st.tents && st.tents.length) { // (open veld: geen)
      st.tents.forEach((tn, k) => {
        const p = toWorld(tn.i + 0.5, tn.j + 0.5);
        items.push({ depth: tn.i + tn.j + 1, kind: 'x', draw: (ctx) => { if (!A.prop3d(ctx, 'hut', k % 3, p.x, p.y)) A.tent(ctx, p.x, p.y + 4, 2.1, '#7a1b12'); if (k % 3 === 0) A.smoke(ctx, p.x, p.y - 44, t, k + 3, 0.7); } });
      });
      const fp = toWorld(st.plaza.x, st.plaza.y);
      for (const [dx, dy, col] of [[1.3, -1.3, '#1c1c1c'], [-1.4, 1.1, '#5a1a12']]) { const q = toWorld(st.plaza.x + dx, st.plaza.y + dy); items.push({ depth: st.plaza.x + st.plaza.y + dx + dy, kind: 'x', draw: (ctx) => A.flag(ctx, q.x, q.y, 34, col, t + dx * 500, 1) }); }
      items.push({ depth: st.plaza.x + st.plaza.y - 0.5, kind: 'x', draw: (ctx) => A.fire(ctx, fp.x, fp.y, 1.6, t) });
    }
    for (const b of this.fx.fires()) { const g = toGrid(b.x, b.y); items.push({ depth: g.gx + g.gy, kind: 'x', draw: (ctx) => this.fx.drawFire(ctx, b, t) }); }
    // de vaandrig: de eerste man van elk regiment dat groot genoeg is
    const std = this.std || (this.std = new Map()); std.clear();
    if (st.regs) for (const u of st.units) if (u.hp > 0 && u.sq && !std.has(u.sq) && mobile(u)) std.set(u.sq, u.id);
    for (const u of st.units) {
      if (u.k === 'tower') {
        if (u.hp <= 0) items.push({ depth: u.x + u.y + 0.5, kind: 'x', draw: (ctx) => this.drawRubble(ctx, u.x, u.y, u.id * 7, 1.6, bt - (u.died || 0), true) });
        continue;
      }
      if (u.hp <= 0 && (u.died == null || bt - u.died > DEAD_MS)) continue;
      const p = bv.pos(u);
      if (!inView(toWorld(p.x, p.y))) continue;
      const d = this.drawPos(u, p, true);
      const w = toWorld(d.x, d.y);
      // op de muur: net na het muurstuk waarop hij staat (wie op de grond vóór de muur staat, komt er nog vóór)
      items.push({ depth: d.dep ?? d.x + d.y + (d.z ? 0.8 : 0), kind: 'x', draw: (ctx) => this.drawUnit(ctx, u, p, w, d.z, t, bt, d) });
    }
  }

  drawRubble(ctx, x, y, seed, s, age, tower = false) {
    const c = toWorld(x, y);
    const stone = (this.bv.state.wallL || 1) >= 3 || tower;
    const civ = S3.lookCiv(this.state && this.state.civ); const key = `${seed}|${stone}|${s}|${civ}`;
    let cv = rubble.get(key);
    if (!cv) {
      cv = document.createElement('canvas'); cv.width = 100 * RUB; cv.height = 60 * RUB;
      const g = cv.getContext('2d'); g.scale(RUB, RUB); paintRubble(g, 50, 36, seed, s, stone, tower, civ);
      if (rubble.size > 90) rubble.delete(rubble.keys().next().value);
      rubble.set(key, cv);
    }
    ctx.drawImage(cv, c.x - 50, c.y - 36, 100, 60);
    if (age < 5000) A.smoke(ctx, c.x, c.y - 6, this.frameT, seed, 0.9);
  }

  drawUnit(ctx, u, p, w, z, t, bt, d = null) {
    const bv = this.bv;
    const x = w.x; const y = w.y - z;
    const color = this.colors[u.s];
    // richting (8 richtingen, zie figures.js octant): waarheen hij loopt, anders naar zijn doelwit, de muur of zijn front.
    // De pas volgt uit de weg die hij aflegt (motion.js), dus niemand glijdt over de grond.
    const tg = u.tg != null ? bv.unit(u.tg) : null;
    const reg = u.sq && bv.state.regs ? bv.state.regs[u.sq - 1] : null;
    const m = this.movers.get(u.id);
    let look = m.face != null ? m.want : u.s ? 4 : 0;
    if (tg) look = FIG.octant(tg.x - u.x, tg.y - u.y, look);
    else if (reg && reg.st === 'wall' && bv.state.walls[reg.tw]) look = FIG.octant(bv.state.walls[reg.tw].i + 0.5 - u.x, bv.state.walls[reg.tw].j + 0.5 - u.y, look);
    else if (reg && Math.abs(reg.fx) + Math.abs(reg.fy) > 0.15) look = FIG.octant(reg.fx, reg.fy, look);
    if (u.hp > 0) m.step(p.x, p.y, bt, gaitOf(u.k), 1.05, look);
    const face = m.face != null ? m.face : look;
    const moving = u.hp > 0 && m.moving;
    if (u.hp <= 0) {
      const age = Math.max(0, bt - u.died); // (de klok van de browser kan een tik achterlopen op de slag)
      ctx.save(); ctx.globalAlpha = Math.min(1, (DEAD_MS - age) / 4000);
      if (u.k === 'ram' || u.k === 'stonethrower' || u.k === 'catapult' || u.k === 'bombard') this.drawWreck(ctx, x, y, u.id, age, t);
      else this.figure(ctx, u, x, y, t, { die: Math.min(1, age / 700), face: FX.LOW_POWER ? face : (face + [0, 1, 7, 2, 0][u.id % 5]) & 7 }, color); // niet iedereen valt dezelfde kant op
      ctx.restore();
      return;
    }
    if (m.beat && m.run && (!FX.LOW_POWER || Math.random() < 0.4) && !z) { this.particles.step(x, y, isCav(u.k) ? 1.25 : 0.75); if (isCav(u.k) && reg && reg.st === 'charge') this.particles.step(x, y, 1.5); }
    const cav = isCav(u.k);
    // kleur van de kant onder de voeten, ring rond selectie en doelwit. Op de muur: een smalle streep op de weergang
    // (in de richting van de muur), met een donkere schaduw van de voeten, zodat je ziet dat hij erop staat.
    const up = d && d.ax && d.f > 0.6;
    const rot = up ? (d.ax === 'x' ? 0.4636 : -0.4636) : 0; // richting van de muur op het scherm (atan(1/2))
    const ring = (rx, ry) => { ctx.beginPath(); if (up) ctx.ellipse(x, y + 0.3, rx * 1.05, Math.max(1.4, ry * 0.42), rot, 0, TAU); else ctx.ellipse(x, y + 0.5, rx, ry, 0, 0, TAU); };
    if (up) { ctx.fillStyle = 'rgba(20,12,4,0.55)'; ctx.beginPath(); ctx.ellipse(x, y + 0.4, 4.2, 1.5, rot, 0, TAU); ctx.fill(); }
    ctx.fillStyle = color; ctx.globalAlpha = up ? 0.75 : 0.38;
    ring(cav ? 10 : 7, cav ? 4.6 : 3.4); ctx.fill();
    ctx.globalAlpha = 1;
    if (bv.isSel(u)) { ctx.strokeStyle = 'rgba(255,228,90,0.95)'; ctx.lineWidth = 1.8; ring(cav ? 12 : 9, cav ? 5.6 : 4.4); ctx.stroke(); }
    if (bv.hoverU === u || bv.targets.has(u.id)) { ctx.strokeStyle = 'rgba(235,60,40,0.95)'; ctx.lineWidth = 1.8; ring(11, 5); ctx.stroke(); }
    const age = bt - (u.at ?? -1e9);
    const swing = u.at >= 0 && age >= 0 && age < 340 && !isRangedK(u.k) && !moving ? Math.sin((age / 340) * Math.PI) : 0;
    const fv = swing ? FIG.faceVec(face) : null;
    const lx = swing ? fv[0] * swing * 3 : 0; const ly = swing ? fv[1] * swing * 3 : 0;
    // aanvalsbeweging: fase in de cyclus tussen twee slagen (0 = de slag of het schot); wacht hij nog, dan in de aanslag
    let atk = null;
    if (!moving && FIG.hasAttackAnim(u.k)) {
      const tk = bv.state.tk && bv.state.tk[u.s];
      const R = ((UNITS[u.k] && UNITS[u.k].rate) || 1500) * (isRangedK(u.k) && tk && tk.volley ? 0.85 : 1);
      if (u.at != null && u.at >= 0 && age >= 0 && age < R) atk = age / R;
      else if (u.tg != null || (reg && reg.eng)) atk = FIG.attackReady(u.k);
    }
    // schilddak: de figuur houdt zijn eigen schild boven het hoofd (niet op de muur, niet op de vlucht)
    const roof = !!(reg && reg.f === 'roof' && reg.st !== 'rout' && !up && UNITS[u.k] && UNITS[u.k].shield);
    const o = m.opts(); if (atk != null) o.attack = atk; if (roof) o.roof = roof;
    if (!moving && atk == null && !roof) o.breath = t * 0.00028 + u.id * 0.37;
    // vaandrig: de vlag van zijn kant waait boven zijn hoofd (achter hem als hij naar je toe kijkt)
    const flag = this.std && this.std.get(u.sq) === u.id && reg && reg.st !== 'rout' && gaitOf(u.k) !== 'c' && gaitOf(u.k) !== 'g' && gaitOf(u.k) !== 'r' && gaitOf(u.k) !== 'e' && !(UNITS[u.k] && UNITS[u.k].support);
    if (flag) standard(ctx, x, y, color, t + u.id * 70, A.civEmb(this.sideCiv(u.s)), cav);
    this.figure(ctx, u, x + lx, y + ly, t, o, color);
    if (up && d.f >= 0.95) this.drawParapet(ctx, d, x, y);
    // levens en aantal
    const max = u.hp0 * (u.n || 1);
    const tall = u.k === 'elephant' ? 54 : cav ? 40 : u.k === 'ram' || u.k === 'stonethrower' || u.k === 'catapult' || u.k === 'bombard' ? 30 : 32;
    if (u.hp < max - 0.01) {
      const bw = u.k === 'elephant' ? 20 : 13;
      const frac = Math.max(0, u.hp / max);
      ctx.fillStyle = 'rgba(20,12,6,0.72)'; ctx.fillRect(x - bw / 2 - 1, y - tall - 1, bw + 2, 4);
      ctx.fillStyle = u.s === bv.side ? (frac > 0.6 ? '#62d44c' : frac > 0.3 ? '#f2c230' : '#e2452f') : (frac > 0.3 ? '#e2452f' : '#9b1c12');
      ctx.fillRect(x - bw / 2, y - tall, bw * frac, 2);
    }
  }

  // uitzicht van de troepen van een kant: smidse (st.ma / st.md) en onderzoek (st.tk)
  sideLook(side) {
    const st = this.bv.state;
    if (!this._looks || this._looksOf !== st.t0) {
      this._looksOf = st.t0;
      const sm = (m) => Math.round(((m || 1) - 1) / 0.05);
      this._looks = [lookOf(sm(st.ma), st.tk && st.tk[0]), lookOf(sm(st.md), st.tk && st.tk[1])];
    }
    return this._looks[side];
  }

  // volk van een kant (kledij van de soldaten); oudere slagen kennen het enkel voor de verdediger (het volk van de stad)
  sideCiv(side) {
    const cv = this.bv.state && this.bv.state.cv;
    return (cv && cv[side]) || (side === 1 ? this.state && this.state.civ : null) || undefined;
  }

  // een kapotte ram of katapult: gebroken balken, een wiel en nog even rook
  drawWreck(ctx, x, y, id, age, t) {
    let r = id * 7919 + 11; const R = () => { r = (r * 16807) % 2147483647; return (r & 0xffff) / 65536; };
    const f = Math.min(1, age / 350);
    ctx.fillStyle = 'rgba(20,12,4,0.28)'; ctx.beginPath(); ctx.ellipse(x, y, 20, 9, 0, 0, TAU); ctx.fill();
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = R() * TAU; const l = 7 + R() * 10; const px = x + (R() - 0.5) * 24 * f; const py = y - 1 + (R() - 0.5) * 9 * f - (1 - f) * 8;
      ctx.strokeStyle = '#2f1f10'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(px - Math.cos(a) * l * 0.5, py - Math.sin(a) * l * 0.25); ctx.lineTo(px + Math.cos(a) * l * 0.5, py + Math.sin(a) * l * 0.25 - R() * 3); ctx.stroke();
      ctx.strokeStyle = ['#8a5f34', '#6f4a27', '#a1743f'][i % 3]; ctx.lineWidth = 2.2; ctx.stroke();
    }
    ctx.strokeStyle = '#3a2614'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.ellipse(x + 11, y + 2, 7, 3.6, 0.2, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#94693a'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 4.5, y + 1); ctx.lineTo(x + 17.5, y + 3); ctx.moveTo(x + 11, y - 1.4); ctx.lineTo(x + 11, y + 5.4); ctx.stroke();
    if (age < 9000) A.smoke(ctx, x, y - 6, t, id, 0.9 * (1 - age / 9000));
  }

  // m = beweging van de figuur (motion.js Mover.opts: lopen, draf, fase, richting; of attack / die / roof)
  figure(ctx, u, x, y, t, m, team) {
    const k = u.k;
    const o = { s: 1.05, team, ...m };
    const moving = !!o.walking; const atk = o.attack; const { face } = o;
    if (k === 'stonethrower') {
      const flip = FIG.sideOf(face) < 0;
      if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
      A.stoneThrower(ctx, x, y, 0.8, t);
      if (flip) ctx.restore();
    } else if (k === 'catapult') A.catapult(ctx, x, y, 1.3, { team, walking: moving, phase: o.phase, attack: atk, face, fire: !!(this.bv.state.tk && this.bv.state.tk[u.s] && this.bv.state.tk[u.s].firestones) });
    else if (k === 'bombard') A.bombard(ctx, x, y, 1.3, { team, walking: moving, phase: o.phase, attack: atk, face });
    else if (k === 'barbarian') A.person(ctx, x, y, { ...o, body: u.id % 2 ? '#4f3a2a' : '#5b4636', weapon: u.id % 3 === 2 ? 'spear' : 'sword', barb: true, skin: 1 + (u.id % 3), team: null });
    else if (k === 'villager') A.person(ctx, x, y, { ...o, s: 0.95, body: '#8b6a43', hat: '#d8ae52', weapon: 'tool', tool: 'axe', civ: this.sideCiv(u.s) });
    else if (!FIG.uniqueUnit(ctx, k, x, y, o)) {
      const look = soldierOpts(k, this.sideLook(u.s), this.sideCiv(u.s));
      if (look && look.fig === 'h') A.horseman(ctx, x, y, { ...look, team, walking: moving, run: o.run, phase: o.phase, attack: atk, die: o.die, breath: o.breath, face });
      else if (look) A.person(ctx, x, y, { ...o, ...look });
      else switch (k) {
        case 'ram': {
          if (A.ram(ctx, x, y, 1.35, { team, walking: moving, phase: o.phase, attack: atk, face })) break; // 3D: vaandel in teamkleur zit erop
          // vlaggetje in de kleur van zijn kant op het dak
          const sd = FIG.sideOf(face); const fx = x - 1.35 * sd; const fy = y - 19 * 1.35;
          ctx.strokeStyle = '#3e2a18'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 9); ctx.stroke();
          ctx.fillStyle = team; ctx.beginPath(); ctx.moveTo(fx, fy - 9); ctx.lineTo(fx + 7 * sd, fy - 7); ctx.lineTo(fx, fy - 5); ctx.closePath(); ctx.fill();
          break;
        }
        default: A.person(ctx, x, y, o);
      }
    }
  }

  // ---------- bovenop: pijlen, levens van torens en muren ----------
  overlay(ctx, t, now) {
    const bv = this.bv; const st = bv.state;
    if (!st) return;
    const bt = now - st.t0;
    for (const u of st.units) {
      // torens: levensbalk
      if (u.k === 'tower' && u.hp > 0 && u.hp < u.hp0) {
        const c = toWorld(u.x, u.y);
        const frac = u.hp / u.hp0; const bw = 36;
        ctx.fillStyle = 'rgba(20,12,6,0.72)'; ctx.fillRect(c.x - bw / 2 - 1, c.y - 108, bw + 2, 5);
        ctx.fillStyle = bv.side === 1 ? '#62d44c' : '#e2452f'; ctx.fillRect(c.x - bw / 2, c.y - 107, bw * frac, 3);
        if (frac < 0.5) A.smoke(ctx, c.x + 4, c.y - 80, t, u.id, 0.8);
      }
    }
    this.fx.air(ctx, bt, this.cam.zoom);
    // kokende pek: net gegoten over wie aan de poort staat
    for (const w of st.walls) {
      if (!w.g || !w.pt || w.hp <= 0) continue;
      const age = bt - w.pt;
      if (age < 0 || age > 1400) continue;
      const c = toWorld(w.i + 0.5, w.j + 0.5); const top = c.y - this.wallZ() - 14;
      const f = age / 1400;
      ctx.fillStyle = `rgba(40,28,16,${0.75 * (1 - f)})`;
      for (let k = 0; k < 4; k++) { const dx = (k - 1.5) * 4; ctx.beginPath(); ctx.ellipse(c.x + dx, top + 6 + f * 26 + k * 2, 2.2, 3.4, 0, 0, TAU); ctx.fill(); }
      ctx.fillStyle = `rgba(255,150,50,${0.5 * (1 - f)})`; ctx.beginPath(); ctx.ellipse(c.x, c.y + 4, 16 * (0.6 + f), 6 * (0.6 + f), 0, 0, TAU); ctx.fill();
      A.smoke(ctx, c.x, top, t, w.i * 31 + w.j, 0.7);
    }
    // beschadigde muren en poorten
    for (const w of st.walls) {
      if (w.hp <= 0 || w.hp >= w.hp0) continue;
      const c = toWorld(w.i + 0.5, w.j + 0.5);
      const frac = w.hp / w.hp0; const bw = 26; const top = c.y - this.wallZ() - (w.g ? 20 : 12);
      ctx.fillStyle = 'rgba(20,12,6,0.7)'; ctx.fillRect(c.x - bw / 2 - 1, top - 1, bw + 2, 4);
      ctx.fillStyle = frac > 0.5 ? '#d9c68a' : '#e2452f'; ctx.fillRect(c.x - bw / 2, top, bw * frac, 2);
    }
    this.drawBanners(ctx, st);
    // gekozen muurstuk om aan te vallen
    if (bv.hoverWall != null && st.walls[bv.hoverWall]) {
      const w = st.walls[bv.hoverWall];
      const a = toWorld(w.i, w.j); const b = toWorld(w.i + 1, w.j); const d = toWorld(w.i + 1, w.j + 1); const e = toWorld(w.i, w.j + 1);
      ctx.strokeStyle = 'rgba(235,60,40,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(d.x, d.y); ctx.lineTo(e.x, e.y); ctx.closePath(); ctx.stroke();
    }
  }

  // een vaandel boven elk regiment: kleur van de kant, soort, aantal en levens. Gekozen = gouden rand.
  // In schermpunten getekend (altijd even groot) en bewaard in this.banners zodat je erop kan tikken.
  drawBanners(ctx, st) {
    const bv = this.bv; const cam = this.cam;
    this.banners = [];
    if (!st.regs) return;
    const groups = new Map();
    for (const u of st.units) {
      if (u.hp <= 0 || !u.sq) continue;
      let g = groups.get(u.sq);
      if (!g) { g = { n: 0, hp: 0, hp0: 0, x: 0, y: 0, c: 0, at: [] }; groups.set(u.sq, g); }
      const p = this.drawPos(u, bv.pos(u)); const w = toWorld(p.x, p.y); const sp = cam.worldToScreen(w.x, w.y - p.z);
      g.x += sp.x; g.y += sp.y; g.c++; g.at.push([sp.x, sp.y, sp.y - (isCav(u.k) ? 40 : 32) * cam.zoom]);
      g.n += aliveN(u); g.hp += u.hp; g.hp0 += u.hp0 * (u.n || 1);
    }
    ctx.save();
    ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    ctx.font = '700 11px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const bw = 34; const bh = 17;
    const items = [];
    for (const [id, g] of groups) {
      const r = st.regs[id - 1];
      if (!r) continue;
      const { x, top } = bannerSpot(g.at, g.x / g.c, g.y / g.c, 30 * Math.max(0.6, cam.zoom)); const yb = top - 6;
      if (x < -40 || x > cam.w + 40 || yb < -40 || yb > cam.h + 40) continue;
      items.push({ id, g, r, x, yb, by: yb - bh - 8 });
    }
    // vaandels die elkaar zouden bedekken, schuiven naar boven
    items.sort((a, b) => b.by - a.by || a.id - b.id);
    for (let i = 0; i < items.length; i++) {
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (let j = 0; j < i; j++) {
          const A = items[i]; const B = items[j];
          if (Math.abs(A.x - B.x) < bw + 2 && Math.abs(A.by - B.by) < bh + 6) { A.by = B.by - bh - 7; moved = true; }
        }
        if (!moved) break;
      }
    }
    for (const { id, g, r, x, yb, by } of items) {
      const mine = r.s === bv.side; const sel = bv.sel.has(id);
      // stok en vlag
      ctx.strokeStyle = 'rgba(40,25,10,0.8)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - bw / 2 + 1, by); ctx.lineTo(x - bw / 2 + 1, Math.max(by + bh, yb + 4)); ctx.stroke();
      ctx.fillStyle = this.colors[r.s]; ctx.globalAlpha = mine ? 0.95 : 0.8;
      ctx.beginPath(); ctx.roundRect(x - bw / 2 + 2, by, bw, bh, 3); ctx.fill();
      ctx.globalAlpha = 1;
      if (sel) { ctx.strokeStyle = '#ffe45a'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.roundRect(x - bw / 2 + 1, by - 1, bw + 2, bh + 2, 4); ctx.stroke(); }
      else { ctx.strokeStyle = 'rgba(20,12,6,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(x - bw / 2 + 2, by, bw, bh, 3); ctx.stroke(); }
      // vluchtend: een witte vlag
      if (r.st === 'rout') { ctx.fillStyle = 'rgba(245,245,240,0.92)'; ctx.beginPath(); ctx.roundRect(x - bw / 2 + 2, by, bw, bh, 3); ctx.fill(); ctx.fillStyle = '#5a4a3a'; }
      // soort: zwaard, boog, hoefijzer of ram
      this.glyph(ctx, UNITS[r.k] && UNITS[r.k].support ? 'sup' : role(r.k), x - bw / 2 + 10, by + bh / 2, r.st === 'rout' ? '#5a4a3a' : '#fff');
      // bij een priester: een gouden zonnetje boven de vlag (minder moedverlies, vlucht later)
      // bang voor een olifant: een rood bolletje links boven de vlag (minder verdediging, sneller moedverlies)
      if (r.fear && r.st !== 'rout') { ctx.fillStyle = '#d2412f'; ctx.strokeStyle = 'rgba(60,10,6,0.85)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(x - bw / 2 + 3, by - 1, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      if (r.bl && r.st !== 'rout') { ctx.fillStyle = '#ffe28a'; ctx.strokeStyle = 'rgba(90,60,10,0.8)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(x + bw / 2 + 1, by - 1, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = r.st === 'rout' ? '#5a4a3a' : '#fff'; ctx.fillText(String(g.n), x + 7, by + bh / 2 + 0.5);
      // levens
      const f = Math.max(0, Math.min(1, g.hp / (g.hp0 || 1)));
      ctx.fillStyle = 'rgba(20,12,6,0.75)'; ctx.fillRect(x - bw / 2 + 2, by + bh + 1, bw, 3);
      ctx.fillStyle = mine ? (f > 0.5 ? '#62d44c' : f > 0.25 ? '#f2c230' : '#e2452f') : '#e2452f';
      ctx.fillRect(x - bw / 2 + 2, by + bh + 1, bw * f, 3);
      // moed van je eigen regimenten (goud)
      if (mine) { const mo = Math.max(0, Math.min(1, (r.mo ?? 100) / 100)); ctx.fillStyle = 'rgba(20,12,6,0.75)'; ctx.fillRect(x - bw / 2 + 2, by + bh + 4, bw, 2); ctx.fillStyle = mo > 0.4 ? '#f2c95a' : '#e2452f'; ctx.fillRect(x - bw / 2 + 2, by + bh + 4, bw * mo, 2); }
      // in gevecht: twee gekruiste streepjes boven de vlag
      if (r.eng || (r.st === 'wall')) {
        ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x - 5, by - 9); ctx.lineTo(x + 5, by - 1); ctx.moveTo(x + 5, by - 9); ctx.lineTo(x - 5, by - 1); ctx.stroke();
      }
      this.banners.push({ id, s: r.s, x: x + 1, y: by, w: bw + 2, h: bh + 4 });
    }
    ctx.restore();
  }

  glyph(ctx, ro, x, y, col = '#fff') {
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    ctx.beginPath();
    if (ro === 'rng') { ctx.arc(x - 2, y, 5, -1.2, 1.2); ctx.moveTo(x - 2 + 5 * Math.cos(-1.2), y + 5 * Math.sin(-1.2)); ctx.lineTo(x - 2 + 5 * Math.cos(1.2), y + 5 * Math.sin(1.2)); }
    else if (ro === 'cav') { ctx.arc(x, y - 1, 4, Math.PI * 0.05, Math.PI * 0.95, true); }
    else if (ro === 'siege') { ctx.rect(x - 5, y - 2.5, 10, 5); }
    else if (ro === 'sup') { ctx.arc(x, y, 2.4, 0, Math.PI * 2); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; ctx.moveTo(x + Math.cos(a) * 3.6, y + Math.sin(a) * 3.6); ctx.lineTo(x + Math.cos(a) * 5.4, y + Math.sin(a) * 5.4); } }
    else { ctx.moveTo(x - 4, y + 4); ctx.lineTo(x + 4, y - 4); ctx.moveTo(x - 4, y - 1); ctx.lineTo(x - 1, y + 4); }
    ctx.stroke(); ctx.restore();
  }

  // schermpunt → tegel (ook als je op de voorkant van een muur tikt)
  screenTile(sx, sy) {
    const w = this.cam.screenToWorld(sx, sy);
    const g = toGrid(w.x, w.y);
    return { gx: g.gx, gy: g.gy, wx: w.x, wy: w.y, low: toGrid(w.x, w.y + this.wallZ()) };
  }
}

export { toWorld };
