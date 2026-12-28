// Het leven rond de stad en op de wereldkaart (enkel beeld, enkel in deze browser): zwermen in V-vorm, een roofvogel die op de warme lucht
// cirkelt, duiven op het plein, zwaluwen, spreeuwen in de avond, vleermuizen en vuurvliegjes 's nachts, eenden met kuikens, een reiger die vist, hazen,
// kikkers, libellen, vlinders, een kudde schapen, blaadjes in de wind; op zee meeuwen, dolfijnen en een walvis. Elk volk heeft zijn
// eigen vogels (FAUNA). Wat ze doen staat hier; tekenen: wings.js (alles wat vliegt), critters3d.js (3D), figures.js (schapen).
// Alles in tegels (gx, gy) en hoogte z (tegels), behalve waar 'px' bij staat. Rustige stad: niets hiervan (town.js slaat het over).
import * as A from './art.js';
import * as FX from './fx.js';
import * as FIG from './figures.js';
import * as S3 from './sprite3d.js';
import { isoFns } from './iso.js';
import { ZPX } from './render3d.js';
import { TILE, inTerr, ringOf, tileIndex } from '../shared/territory.js';
import { TOWN_GRID } from '../shared/rules.js';
import { CONIFERS } from './nature.js';
import { Mover } from './motion.js';
import { BIRDS, drawBird, birdShadow, drawPigeon, drawSwarm, drawButterfly, drawDragonfly, MOTHS } from './wings.js';
import { DUCK, WADER, HARE, critterV } from './critters3d.js';

const TAU = Math.PI * 2; const OCT = Math.PI / 4;
const ISO = isoFns(A.TW, A.TH); const { toWorld } = ISO;
const toGrid = (x, y) => { const g = ISO.toGrid(x, y); return { x: g.gx, y: g.gy }; };
const LOW = FX.LOW_POWER;
const rnd = (a = 1, b = null) => (b === null ? Math.random() * a : a + Math.random() * (b - a));
const pick = (L) => L[Math.floor(Math.random() * L.length)];
const smooth = (f) => { const q = f < 0 ? 0 : f > 1 ? 1 : f; return q * q * (3 - 2 * q); };
const near = (a) => { let q = a % TAU; if (q > Math.PI) q -= TAU; else if (q < -Math.PI) q += TAU; return q; }; // hoek tussen -pi en pi
// richting (radialen in tegels) van een beweging op het scherm
const screenDir = (sx, sy) => Math.atan2(sy / 32 - sx / 64, sx / 64 + sy / 32);
// richting 0-7 met wat speling (anders flikkert ze op de grens)
const oct = (a, prev) => { if (prev != null && Math.abs(near(a - prev * OCT)) < OCT * 0.5 + 0.14) return prev; return ((Math.round(a / OCT) % 8) + 8) % 8; };

// ---------- welke dieren bij welk volk ----------
const LEAF = ['#8fa64a', '#b8a848', '#a5803c'];
const COMMON = { flock: 'goose', raptor: 'eagle', soar: 1, wader: 'heron', waders: 1, ducks: ['drake', 'hen'], swans: 1, dove: ['pigeon'], hare: 0, ram: 1, coats: [0, 0, 1, 4] };
const FAUNA = {
  none: COMMON,
  greek: { ...COMMON, flock: 'swan', swans: 2, dove: ['dove', 'dove', 'pigeon'], coats: [1, 0, 1, 2] },
  egypt: { ...COMMON, flock: 'ibis', raptor: 'falcon', wader: 'ibis', waders: 2, ducks: ['casarca', 'casarca'], swans: 0, dove: ['dove', 'pigeon'], hare: 1, coats: [0, 2, 1, 2] },
  babylon: { ...COMMON, flock: 'flamingo', raptor: 'falcon', wader: 'flamingo', waders: 4, ducks: ['casarca', 'hen'], swans: 0, dove: ['pigeon', 'dove'], hare: 1, coats: [0, 2, 1, 4] },
  persia: { ...COMMON, flock: 'crane', raptor: 'falcon', wader: 'flamingo', waders: 3, ducks: ['casarca', 'drake'], swans: 1, dove: ['dove', 'pigeon'], hare: 1, coats: [1, 2, 0, 2] },
  yamato: { ...COMMON, flock: 'crane', raptor: 'kite', wader: 'crane', waders: 2, ducks: ['mandarin', 'hen'], swans: 0, coats: [1, 0, 1, 3] },
  chinese: { ...COMMON, flock: 'crane', raptor: 'kite', wader: 'crane', waders: 2, ducks: ['mandarin', 'hen'], swans: 0, coats: [1, 1, 0, 2] },
  turks: { ...COMMON, flock: 'stork', wader: 'stork', waders: 2, dove: ['pigeon', 'dove'], hare: 1, coats: [0, 1, 2, 4] },
  vikings: { ...COMMON, raptor: 'raven', soar: 2, coats: [3, 0, 2, 4] },
};
// wat er van een boom waait (nummers uit propmodels.js TREES); naaldbomen laten niets los
const PINK = ['#f7c6d6', '#fbe3ea', '#e9a3bb']; const RED = ['#c8512a', '#dd7a3a', '#a93322']; const GOLD = ['#e8c23a', '#f0d566', '#cfa02c'];
const PETALS = { 4: RED, 5: GOLD, 16: PINK, 17: PINK, 18: PINK, 20: RED, 22: PINK, 30: PINK, 35: PINK, 37: ['#f4b8cc', '#ffffff', '#e59ab4'], 39: GOLD, 41: PINK, 44: ['#c86ab0', '#dd94c8', '#a94f92'], 46: GOLD, 48: GOLD, 49: RED, 51: GOLD };
const BARE = new Set([...CONIFERS, 19, 23, 27, 28, 34, 38, 43, 47, 50, 54, 56, 59, 62, 69]);

// Een 3D-dier op (x, y) in wereldpixels. Op een gsm is links het spiegelbeeld van rechts (zoals bij de figuren). Is het beeld er nog niet,
// dan de rustige houding, en anders niets (false).
function critter(ctx, x, y, kind, pose, d, s = 1) {
  const flip = LOW && d >= 2 && d <= 4; const e = flip ? (10 - d) % 8 : d;
  const draw = () => A.prop3d(ctx, 'critter', critterV(kind, pose, e), x, y, s) || (pose ? A.prop3d(ctx, 'critter', critterV(kind, 0, e), x, y, s) : false);
  if (!flip) return draw();
  ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); const ok = draw(); ctx.restore(); return ok;
}

// ---------- vogels die voorbijvliegen (stad en wereldkaart) ----------
// S = { k: tekenschaal, zoom }, to(gx, gy) = tegel naar pixels, zpx = pixels per tegel hoogte
class Sky {
  constructor(to, inv, zpx, k) { this.to = to; this.inv = inv; this.zpx = zpx; this.k = k; this.flocks = []; this.soar = []; this.next = rnd(3000, 9000); this.nextSoar = rnd(8000, 20000); }

  // een zwerm die straks door het beeld vliegt; V = { cx, cy, w, h } in pixels, u = pixels per tegel opzij
  flock(V, kind, n) {
    const S = BIRDS[kind]; const left = Math.random() < 0.5 ? -1 : 1; const a = screenDir(left, rnd(-0.32, 0.32)); const z = rnd(2.7, 3.7); const u = this.unit;
    const g = this.inv(V.cx + rnd(-0.28, 0.28) * V.w, V.cy + rnd(-0.32, 0.26) * V.h + z * this.zpx); const D = (V.w * 0.62) / u + 3.5; const list = [];
    for (let i = 0; i < n; i++) { const r = Math.ceil(i / 2); const side = i % 2 ? 1 : -1; const w = (S.li + S.lo) * 1.9; list.push({ b: r * (w * 0.62 + 0.08), s: side * r * (w * 0.78 + 0.05), j: rnd(TAU), ph: -r * 0.75 + rnd(-0.2, 0.2), r }); }
    this.flocks.push({ kind, a, z, g, D, s: -D, v: S.v * rnd(0.92, 1.1), list, call: rnd(TAU) });
  }

  // een roofvogel (of twee raven) die in een kring boven een plek zweeft
  circle(V, kind, n, life = rnd(38000, 62000)) {
    const z = rnd(2.2, 3); const g = this.inv(V.cx + rnd(-0.22, 0.22) * V.w, V.cy + rnd(-0.2, 0.2) * V.h + z * this.zpx); const dir = Math.random() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) this.soar.push({ kind, g, z: z + i * 0.5, r: rnd(1.3, 2) + i * 0.35, th: rnd(TAU) + i * 2, dir, t: 0, life: life + i * 900, j: rnd(TAU) });
  }

  update(dt, V, F, t, on) {
    this.next -= dt; this.nextSoar -= dt;
    if (this.next <= 0 && on) { this.next = rnd(LOW ? 26000 : 17000, LOW ? 46000 : 34000); if (this.flocks.length < 2) this.flock(V, F.flock, F.flock === 'swan' ? 5 : (LOW ? 5 : 7) + Math.floor(rnd(3)) * (LOW ? 1 : 2)); }
    if (this.nextSoar <= 0 && on) { this.nextSoar = rnd(60000, 110000); if (!this.soar.length) this.circle(V, F.raptor, F.soar || 1); }
    for (const f of this.flocks) f.s += f.v * dt * 0.001;
    this.flocks = this.flocks.filter((f) => f.s < f.D + 4);
    for (const b of this.soar) b.t += dt;
    this.soar = this.soar.filter((b) => b.t < b.life);
  }

  // fn(kind, gx, gy, z, o) voor elke vogel in de lucht
  each(t, fn) {
    const o = SKYO;
    for (const f of this.flocks) {
      const S = BIRDS[f.kind]; const bend = Math.sin(f.s * 0.13 + f.call) * 0.1; const a = f.a + bend; const c = Math.cos(f.a); const q = Math.sin(f.a);
      for (const m of f.list) {
        const b = m.b + Math.sin(t * 0.0005 + m.j) * 0.09; const s = m.s + Math.sin(t * 0.0007 + m.j * 2) * 0.07 + Math.sin((f.s - m.b) * 0.13 + f.call) * 0.6; const rest = S.glide * smooth(Math.sin(t * 0.00035 + m.r * 0.35 + f.call) * 2.4 - 0.9);
        const x = f.g.x + c * (f.s - b) - q * s; const y = f.g.y + q * (f.s - b) + c * s; o.a = a; o.ph = t * 0.001 * S.hz * TAU + m.ph; o.amp = 1 - rest; o.bank = 0; o.pitch = 0; fn(f.kind, x, y, f.z + Math.sin(t * 0.0011 + m.j) * 0.05 - Math.sin(o.ph) * 0.012 * o.amp, o, m.j);
      }
    }
    for (const b of this.soar) {
      const S = BIRDS[b.kind]; const inn = Math.max(0, 1 - b.t / 6000); const out = Math.max(0, 1 - (b.life - b.t) / 6000); const far = (inn * inn + out * out) * 13; const R = b.r + far; const th = b.th + (b.dir * b.t * 0.001 * S.v * 0.8) / b.r;
      const flapT = Math.sin(t * 0.00042 + b.j) * 3 - 2.1; o.a = th + (b.dir * Math.PI) / 2 + (far > 0.1 ? b.dir * (inn ? 0.6 : -0.6) * Math.min(1, far / 4) : 0); o.ph = t * 0.001 * S.hz * TAU + b.j; o.amp = Math.max(smooth(flapT), far > 0.5 ? 0.8 : 0); o.bank = -b.dir * 0.42 * (1 - Math.min(1, far / 5)); o.pitch = 0;
      fn(b.kind, b.g.x + Math.cos(th) * R, b.g.y + Math.sin(th) * R, b.z + Math.sin(b.t * 0.0003) * 0.35, o, b.j);
    }
  }
}
const SKYO = {};

// ---------- in en rond de stad ----------
export class Wildlife {
  constructor(town) {
    this.tw = town; this.sky = new Sky(toWorld, toGrid, ZPX, 1); this.sky.unit = 45; this.clear();
  }

  clear() {
    this.sheep = []; this.ducks = []; this.pigeons = null; this.waders = []; this.hares = []; this.moths = []; this.dragons = []; this.frogs = []; this.darts = []; this.swarm = null; this.fly = [];
    this.rings = []; this.fish = []; this.leaves = []; this.fluff = []; this.nextFish = 3000; this.gust = rnd(4000, 9000); this.petal = 0; this.nextSwarm = rnd(9000, 20000); this.open = null; this.shore = [];
  }

  // nieuwe stad (of ander volk): alles op zijn plaats. battle = slagveld: enkel vogels, vlinders en water
  reset(civ, battle) {
    this.clear(); const tw = this.tw; this.civ = civ || 'none'; const F = this.F = FAUNA[this.civ] || COMMON; this.battle = battle; const { terr } = tw;
    const spots = tw.flowerSpots || [];
    for (let i = 0, n = LOW ? 8 : 16; i < n && spots.length; i++) { const p = pick(spots); this.moths.push({ m: i % MOTHS.length, x: p.x, y: p.y, x0: p.x, y0: p.y, x1: p.x, y1: p.y, z: 0, u: 1, T: 1, rest: rnd(4000), a: rnd(TAU), j: rnd(TAU) }); }
    if (battle || !terr) return;
    // ---- de kudde: ooien, een ram, een of twee lammetjes die hun moeder volgen
    const ps = tw.pasture; const coats = LOW ? [F.coats[0], F.coats[0]] : F.coats; // (op een gsm minder soorten: elk is een reeks beelden)
    const herd = [...coats.map((coat) => ({ kind: 'ewe', coat })), ...(F.ram ? [{ kind: 'ram', coat: coats[0] }] : []), { kind: 'lamb', coat: 1, mom: 0 }, ...(LOW ? [] : [{ kind: 'lamb', coat: 1, mom: 1 }])];
    this.sheep = herd.map((q, i) => ({ ...q, gx: ps.x + rnd(-1.5, 1.5), gy: ps.y + rnd(-1.5, 1.5), st: 'graze', wait: rnd(1500, 7000), j: rnd(TAU), m: new Mover(`sheep${i}`), v: 0, look: 0 }));
    for (const q of this.sheep) if (q.kind === 'lamb') { q.gx = this.sheep[q.mom].gx + 0.3; q.gy = this.sheep[q.mom].gy + 0.2; }
    // ---- de vijver: open water (halve tegels waar rondom water is)
    const wet = (x, y) => { const i = Math.floor(x); const j = Math.floor(y); return inTerr(i, j) && terr.tiles[tileIndex(i, j)] === TILE.WATER; }; this.wet = wet;
    const pd = tw.pond; const st = [[Math.floor(pd.x), Math.floor(pd.y)]]; const seen = new Set(); const open = [];
    while (st.length && seen.size < 260) { const [i, j] = st.pop(); const k = `${i},${j}`; if (seen.has(k) || !wet(i + 0.5, j + 0.5)) continue; seen.add(k); for (const [a, b] of [[0.5, 0.5], [0, 0], [0.5, 0], [0, 0.5]]) if (this.free(i + a, j + b)) open.push({ x: i + a, y: j + b }); st.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
    this.open = open;
    if (open.length) {
      const add = (kind, o = {}) => { const p = pick(open); const q = { kind: DUCK[kind], gx: p.x, gy: p.y, a: rnd(TAU), v: 0, st: 'rest', wait: rnd(500, 4000), j: rnd(TAU), tx: p.x, ty: p.y, s: 1, ...o }; this.ducks.push(q); return q; };
      add(F.ducks[0]); const hen = add(F.ducks[1], { trail: [] }); for (let i = 0; i < (LOW ? 3 : 4); i++) this.ducks.push({ kind: DUCK.chick, gx: hen.gx - 0.1 * i, gy: hen.gy, a: hen.a, v: 0, st: 'follow', mom: hen, n: i + 1, j: rnd(TAU), s: 0.6 });
      if (!LOW && open.length > 24) add(F.ducks[0]); for (let i = 0; i < Math.min(F.swans, open.length > 14 ? 2 : 0); i++) add('swan', i ? { mate: this.ducks[this.ducks.length - 1] } : {});
      for (let i = 0; i < (LOW ? 3 : 5); i++) { const p = pick(open); this.dragons.push({ c: i, gx: p.x, gy: p.y, x1: p.x, y1: p.y, z: 0.3, z1: 0.3, a: rnd(TAU), wait: rnd(1500), j: rnd(TAU) }); }
      const L = tw.lilies || []; for (let i = 0; i < Math.min(2, L.length); i++) this.frogs.push({ on: i, u: 1, wait: rnd(3000, 12000), a: rnd(TAU) });
    }
    // ---- de oever: plekken waar een steltloper kan staan (niet aan een dijk of een gebouw)
    for (const c of tw.lakeComps || []) for (const { P: Q } of c.shore) for (let k = 0; k + 3 < Q.length; k += 24) { const l = Math.hypot(Q[k + 2], Q[k + 3]); if (l < 0.3) continue; const g = toGrid(Q[k] - Q[k + 2] * 5, Q[k + 1] - Q[k + 3] * 5); const h = toGrid(Q[k] - Q[k + 2] * 12, Q[k + 1] - Q[k + 3] * 12); this.shore.push({ x: g.x, y: g.y, a: Math.atan2(h.y - g.y, h.x - g.x) }); }
    this.addWaders();
    for (let i = 0; i < (LOW ? 1 : 2); i++) this.hares.push({ st: 'away', wait: rnd(4000, 14000) + i * 9000, m: null });
  }

  addWaders() {
    const { F, tw } = this; const n = LOW ? Math.min(2, F.waders) : F.waders; const first = this.shoreSpot(tw.pond, 7);
    for (let i = 0; i < n && first; i++) { const p = i && F.wader === 'flamingo' ? this.beside(first, i) : i ? this.shoreSpot(tw.pond, 9) || first : first; this.waders.push({ gx: p.x, gy: p.y, a: p.a, pose: 0, wait: rnd(2000, 8000), stay: rnd(50000, 120000), j: rnd(TAU), fl: null, g: i }); }
  }

  free(x, y, m = 0.32) { const w = this.wet; return w(x, y) && w(x + m, y) && w(x - m, y) && w(x, y + m) && w(x, y - m); }

  shoreSpot(c, r) { for (let k = 0; k < 14 && this.shore.length; k++) { const p = pick(this.shore); if (Math.hypot(p.x - c.x, p.y - c.y) < r && this.tw.isExplored(p.x, p.y) && !this.built(p.x, p.y, 1.2)) return p; } return null; }

  beside(p, i) { const s = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.34; const f = 0.1 + (i % 3) * 0.12; const x = p.x - Math.sin(p.a) * s + Math.cos(p.a) * f; const y = p.y + Math.cos(p.a) * s + Math.sin(p.a) * f; return this.wet(x, y) ? { x, y, a: p.a + rnd(-0.8, 0.8) } : { x: p.x - Math.sin(p.a) * s * 0.5, y: p.y + Math.cos(p.a) * s * 0.5, a: p.a + rnd(-0.6, 0.6) }; }

  built(x, y, m) { for (const b of this.tw.state.buildings) { if (b.rp || b.type === 'wall') continue; const z = b.type === 'tc' || b.type === 'monument' ? 3 : 1.2; if (x > b.x - m && y > b.y - m && x < b.x + z + m && y < b.y + z + m) return true; } return false; }

  ring(x, y, r = 6, life = 1500) { if (this.rings.length > 40) this.rings.shift(); this.rings.push({ x, y, r, life, age: 0 }); }

  // ---------- elk beeld: alles een stapje verder ----------
  // vis = zichtbaar stuk in wereldpixels, px = schermpixels per wereldpixel, light = FX.daylight()
  update(dt, t, vis, px, light) {
    const night = light.dark; this.t = t; this.px = px; this.vis = vis; const s = dt * 0.001; const V = this.V = { cx: (vis.x0 + vis.x1) / 2, cy: (vis.y0 + vis.y1) / 2, w: vis.x1 - vis.x0, h: vis.y1 - vis.y0 }; const F = this.F || COMMON;
    if (this.battle) { if (!this.sky.soar.length) this.sky.circle(V, 'raven', LOW ? 3 : 5, 1e9); this.sky.update(dt, V, F, t, false); } else this.sky.update(dt, V, F, t, night < 0.75);
    this.updateMoths(dt, s, night); this.updateLeaves(dt, s, V, night); for (const r of this.rings) r.age += dt; if (this.rings.length && this.rings[0].age > 2600) this.rings.shift();
    this.updateFish(dt); if (this.battle) return;
    this.updateSheep(dt, s, t, night); this.updateDucks(dt, s, t); this.updateWaders(dt, s, t, night); this.updateHares(dt, s, t); this.updatePigeons(dt, s, t, night);
    this.updateSmall(dt, s, night); this.updateDarts(dt, s, V, night); this.updateSwarm(dt, V, light);
  }

  updateSheep(dt, s, t, night) {
    const ps = this.tw.pasture; const H = this.sheep; if (!H.length) return;
    for (const q of H) {
      if (q.wait > 0) q.wait -= dt;
      const lamb = q.kind === 'lamb'; const mom = lamb ? H[q.mom] : null;
      if (q.st === 'walk') {
        const dx = q.tx - q.gx; const dy = q.ty - q.gy; const d = Math.hypot(dx, dy); const v = q.fast ? (lamb ? 1.15 : 0.8) : lamb ? 0.34 : 0.17;
        // elkaar niet in de weg lopen
        let px = 0; let py = 0; for (const o of H) if (o !== q) { const ex = q.gx - o.gx; const ey = q.gy - o.gy; const e = Math.hypot(ex, ey); if (e < 0.34 && e > 0.001) { px += (ex / e) * (0.34 - e) * 2.4; py += (ey / e) * (0.34 - e) * 2.4; } }
        if (d < 0.06 || q.wait <= 0) { q.st = 'graze'; q.fast = false; q.wait = lamb ? rnd(1200, 4000) : rnd(4000, 10000); } else { q.gx += (dx / d + px) * v * s; q.gy += (dy / d + py) * v * s; }
      } else if (q.wait <= 0) {
        const r = Math.random(); q.look = 0;
        if (q.st === 'lie' && night > 0.6 && r < 0.85) q.wait = rnd(8000, 20000); // 's nachts slaapt de kudde
        else if (q.st !== 'lie' && (night > 0.6 ? r < 0.7 : r < (lamb ? 0.1 : 0.09))) { q.st = 'lie'; q.wait = rnd(16000, 42000); } else if (r < 0.3 && q.st !== 'look') { q.st = 'look'; q.look = pick([0, 1, -1]); q.wait = rnd(1500, 3800); } else {
          q.st = 'walk'; q.wait = 9000;
          if (lamb) { const play = Math.random() < 0.4; const a = rnd(TAU); const R = play ? 1.3 : 0.42; q.fast = play || Math.hypot(mom.gx - q.gx, mom.gy - q.gy) > 1.1; q.tx = mom.gx + Math.cos(a) * R; q.ty = mom.gy + Math.sin(a) * R; if (play) q.wait = 1800; } else { const a = rnd(TAU); const R = rnd(0.4, 1.9); q.tx = ps.x + Math.cos(a) * R; q.ty = ps.y + Math.sin(a) * R; if (Math.hypot(q.tx - q.gx, q.ty - q.gy) > 1.3) { q.tx = q.gx + (q.tx - q.gx) * 0.45; q.ty = q.gy + (q.ty - q.gy) * 0.45; } }
        }
      } else if (lamb && q.st !== 'lie' && Math.hypot(mom.gx - q.gx, mom.gy - q.gy) > 1.4) { q.st = 'walk'; q.fast = true; q.wait = 4000; q.tx = mom.gx + 0.25; q.ty = mom.gy + 0.2; }
      q.m.step(q.gx, q.gy, t, 's', lamb ? 0.62 : 1);
    }
  }

  updateDucks(dt, s, t) {
    const D = this.ducks; const boats = this.tw.boats || [];
    for (const q of D) {
      if (q.st === 'follow') { // kuikens zwemmen in een rijtje achter hun moeder
        const T = q.mom.trail; const w = q.n * 4.2; const p = T.length ? T[Math.max(0, T.length - 1 - Math.floor(w))] : q.mom; const dx = p.x - q.gx; const dy = p.y - q.gy; const d = Math.hypot(dx, dy);
        q.v += ((d > 0.045 ? Math.min(0.55, 0.16 + d * 1.1) : 0) - q.v) * Math.min(1, dt / 220); if (d > 0.02) { q.a += near(Math.atan2(dy, dx) - q.a) * Math.min(1, dt / 160); q.gx += (dx / d) * Math.min(d, q.v * s); q.gy += (dy / d) * Math.min(d, q.v * s); }
        q.d = oct(q.a, q.d); continue;
      }
      q.wait -= dt; const swan = q.kind === DUCK.swan;
      const flee = boats.find((b) => Math.hypot(b.gx - q.gx, b.gy - q.gy) < 0.85);
      if (flee && q.st !== 'swim') q.wait = 0;
      if (q.st !== 'swim' && q.wait <= 0) {
        const next = Math.random(); if (!flee && q.st === 'rest' && next < 0.38 && q.wait <= 0) { q.st = 'dive'; q.wait = rnd(1700, 3600); const p = toWorld(q.gx, q.gy); this.ring(p.x, p.y, 7); this.ring(p.x, p.y, 4, 1100); } else {
          let best = null; for (let k = 0; k < 9; k++) { const p = pick(this.open); const e = Math.hypot(p.x - q.gx, p.y - q.gy); if (e < 0.5 || e > 4 || (flee && Math.hypot(p.x - flee.gx, p.y - flee.gy) < 1.3) || (q.mate && Math.hypot(p.x - q.mate.gx, p.y - q.mate.gy) > 1.4) || !this.lane(q.gx, q.gy, p.x, p.y)) continue; best = p; break; }
          if (best) { q.st = 'swim'; q.tx = best.x; q.ty = best.y; q.wait = 16000; } else q.wait = 1200;
        }
      }
      let want = 0;
      if (q.st === 'swim') {
        const dx = q.tx - q.gx; const dy = q.ty - q.gy; const d = Math.hypot(dx, dy); const e = near(Math.atan2(dy, dx) - q.a); q.a += Math.max(-1.7 * s, Math.min(1.7 * s, e)); want = (swan ? 0.3 : 0.26) * (flee ? 1.8 : 1) * (Math.abs(e) > 1 ? 0.35 : 1) * Math.min(1, d * 3 + 0.25);
        if (d < 0.1 || q.wait <= 0) { q.st = 'rest'; q.wait = rnd(1800, 8000); }
      }
      q.v += (want - q.v) * Math.min(1, dt / 420); const nx = q.gx + Math.cos(q.a) * q.v * s; const ny = q.gy + Math.sin(q.a) * q.v * s; if (this.free(nx, ny, 0.16)) { q.gx = nx; q.gy = ny; } else q.v *= 0.7;
      q.d = oct(q.a, q.d); if (q.trail) { const T = q.trail; const l = T[T.length - 1]; if (!l || Math.hypot(l.x - q.gx, l.y - q.gy) > 0.04) { T.push({ x: q.gx, y: q.gy }); if (T.length > 40) T.shift(); } }
    }
  }

  lane(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.3); for (let k = 1; k <= n; k++) if (!this.free(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, 0.2)) return false; return true; }

  updateWaders(dt, s, t, night) {
    if (!this.waders.length && this.shore.length && (this.late = (this.late ?? 6000) - dt) <= 0) { this.late = 15000; this.addWaders(); } // de oever was nog niet verkend
    for (const q of this.waders) {
      if (q.fl) { // onderweg naar een andere oever
        const f = q.fl; f.u += dt / f.T; if (f.u >= 1) { q.gx = f.x1; q.gy = f.y1; q.a = f.a1; q.d = null; q.fl = null; q.pose = 0; q.wait = rnd(3000, 9000); q.stay = rnd(50000, 120000); const p = toWorld(q.gx, q.gy); this.ring(p.x, p.y, 7); } continue;
      }
      q.wait -= dt; q.stay -= dt; if (q.stay <= 0) { this.lift(q); continue; }
      if (q.wait > 0) continue;
      if (q.pose === 0) { if (night > 0.6) q.wait = 8000; else { q.pose = 1; q.wait = rnd(1600, 3600); } } else if (q.pose === 1) { q.pose = 2; q.wait = 340; const p = toWorld(q.gx + Math.cos(q.a) * 0.15, q.gy + Math.sin(q.a) * 0.15); this.ring(p.x, p.y, 6); this.ring(p.x, p.y, 3.5, 1000); if (Math.random() < 0.3) this.fish.push({ x: p.x, y: p.y, dx: rnd(-7, 7), u: 0, T: 620, h: 8 }); } else { q.pose = Math.random() < 0.55 ? 0 : 1; q.wait = q.pose ? rnd(1400, 3000) : rnd(4000, 12000); if (!q.pose) q.a += rnd(-0.5, 0.5); }
    }
  }

  // een steltloper vliegt op, naar een andere plek
  lift(q, c = null) {
    const g = q.g && this.F.wader === 'flamingo' ? this.waders[0] : null; const to = g && g.fl ? this.beside({ x: g.fl.x1, y: g.fl.y1, a: g.fl.a1 }, q.g) : this.shoreSpot(c || { x: q.gx, y: q.gy }, 13); q.stay = rnd(20000, 60000);
    if (!to || Math.hypot(to.x - q.gx, to.y - q.gy) < 1.5) return; const L = Math.hypot(to.x - q.gx, to.y - q.gy); q.fl = { x0: q.gx, y0: q.gy, x1: to.x, y1: to.y, a1: to.a, u: 0, T: (L / BIRDS[this.F.wader].v) * 1000 + 1500, h: 0.8 + Math.min(1.2, L * 0.16), side: rnd(-0.14, 0.14) * L }; const p = toWorld(q.gx, q.gy); this.ring(p.x, p.y, 8);
    if (!q.g && this.F.wader === 'flamingo') for (const o of this.waders) if (o !== q && !o.fl) setTimeout(() => { if (!o.fl && q.fl) this.lift(o); }, rnd(150, 900));
  }

  // een plek in het gras: geen bos, water, gebouw of muur, en al verkend
  grass(x, y) { const i = Math.floor(x); const j = Math.floor(y); if (!inTerr(i, j) || ringOf(i, j) < 1) return false; const k = this.tw.terr.tiles[tileIndex(i, j)]; return k !== TILE.WATER && k !== TILE.FOREST && k !== TILE.SAND && this.tw.isExplored(x, y) && !this.tw.walkGrid().solid(x, y); }

  updateHares(dt, s, t) {
    const V = this.V;
    for (const q of this.hares) {
      q.wait -= dt;
      if (q.st === 'away') { if (q.wait > 0 || this.px < 0.9) continue; // begin net buiten beeld, dan naar een weide in beeld
        let from = null; let to = null; for (let k = 0; k < 24 && !(from && to); k++) { const sd = Math.random() < 0.5 ? -1 : 1; const a = toGrid(V.cx + sd * (V.w / 2 + rnd(20, 60)), V.cy + rnd(-0.4, 0.4) * V.h); if (!from && this.grass(a.x, a.y)) from = a; const b = toGrid(V.cx + rnd(-0.36, 0.36) * V.w, V.cy + rnd(-0.3, 0.36) * V.h); if (!to && this.grass(b.x, b.y)) to = b; }
        if (!from || !to) { q.wait = 5000; continue; } q.gx = from.x; q.gy = from.y; q.goal = to; q.st = 'run'; q.hops = 40; q.hop = null; q.a = Math.atan2(to.y - from.y, to.x - from.x); q.life = rnd(30000, 60000); q.leave = false; continue; }
      q.life -= dt;
      if (q.st === 'sit') { if (q.life <= 0 && !q.leave) { q.leave = true; q.goal = toGrid(V.cx + (Math.random() < 0.5 ? -1 : 1) * (V.w / 2 + 160), V.cy + rnd(-0.4, 0.4) * V.h); q.hops = 60; q.st = 'run'; } else if (q.wait <= 0) { if (Math.random() < 0.6) { q.pose = q.pose === 0 ? 1 : Math.random() < 0.5 ? 0 : 2; q.wait = rnd(900, 3400); } else { q.st = 'run'; q.hops = 2 + Math.floor(rnd(5)); q.goal = { x: q.gx + rnd(-2.2, 2.2), y: q.gy + rnd(-2.2, 2.2) }; } } continue; }
      // springen
      if (!q.hop) {
        if (q.hops-- <= 0 || Math.hypot(q.goal.x - q.gx, q.goal.y - q.gy) < 0.3) { if (q.leave) { q.st = 'away'; q.wait = rnd(14000, 40000); } else { q.st = 'sit'; q.pose = 0; q.wait = rnd(900, 2600); } continue; }
        const a0 = Math.atan2(q.goal.y - q.gy, q.goal.x - q.gx) + rnd(-0.45, 0.45); const L = q.scared ? 0.46 : 0.3; let ok = null; for (const e of [0, 0.7, -0.7, 1.4, -1.4]) { const x = q.gx + Math.cos(a0 + e) * L; const y = q.gy + Math.sin(a0 + e) * L; if (q.leave ? !this.tw.walkGrid().solid(x, y) : this.grass(x, y)) { ok = [x, y, a0 + e]; break; } }
        if (!ok) { q.st = q.leave ? 'away' : 'sit'; q.pose = 0; q.wait = q.leave ? 20000 : 1500; continue; } q.hop = { x0: q.gx, y0: q.gy, x1: ok[0], y1: ok[1], u: 0 }; q.a = ok[2]; q.d = oct(q.a, q.d);
      }
      const h = q.hop; h.u += dt / (q.scared ? 190 : 290); const u = Math.min(1, h.u); q.gx = h.x0 + (h.x1 - h.x0) * u; q.gy = h.y0 + (h.y1 - h.y0) * u; q.z = Math.sin(u * Math.PI) * 0.085; q.pose = u > 0.16 && u < 0.66 ? 3 : 4; if (h.u >= 1) { q.hop = null; q.z = 0; if (q.scared) q.scared--; }
    }
  }

  // ---------- duiven op het plein ----------
  updatePigeons(dt, s, t, night) {
    let P = this.pigeons; const tw = this.tw;
    if (!P) { // waar is er plaats rond het stadscentrum?
      const grid = tw.walkGrid(); const spots = []; const mid = TOWN_GRID / 2;
      for (let k = 0; k < 45; k++) { const a = (k / 45) * TAU; const r = 2 + (k % 5) * 0.42; const x = mid + Math.cos(a) * r; const y = mid + Math.sin(a) * r; if (!grid.solid(x, y) && !grid.solid(x + 0.8, y + 0.8) && !grid.solid(x + 1.5, y + 1.5) && [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([p, q]) => !grid.solid(x + p, y + q))) spots.push({ x, y }); }
      // (niet achter een huis: dan zie je ze niet; is er nergens anders plaats, dan geen duiven)
      P = this.pigeons = { spots, c: spots.length ? pick(spots) : null, list: [], next: rnd(16000, 45000), chk: 0 }; const kinds = this.F.dove; for (let i = 0; P.c && i < (LOW ? 6 : 10); i++) P.list.push({ k: kinds[i % kinds.length], gx: P.c.x + rnd(-0.55, 0.55), gy: P.c.y + rnd(-0.55, 0.55), a: rnd(TAU), st: 'peck', wait: rnd(2500), j: rnd(TAU), u: 0 });
    }
    if (!P.list.length || night > 0.55) return; P.next -= dt; P.chk -= dt;
    let up = P.next <= 0; if (!up && P.chk <= 0) { P.chk = 260; const c = P.c; up = tw.walkers.some((w) => w.wait <= 0 && Math.hypot(w.gx - c.x, w.gy - c.y) < 0.62); }
    if (up) this.scatter();
    for (const b of P.list) {
      if (b.fl) { const f = b.fl; f.u += dt / f.T; if (f.u >= 1) { b.gx = f.x1; b.gy = f.y1; b.fl = null; b.st = 'peck'; b.wait = rnd(300, 1500); } continue; }
      b.wait -= dt;
      if (b.st === 'walk') { const v = 0.24 * s; const x = b.gx + Math.cos(b.a) * v; const y = b.gy + Math.sin(b.a) * v; if (Math.hypot(x - P.c.x, y - P.c.y) < 0.85 || Math.hypot(x - P.c.x, y - P.c.y) < Math.hypot(b.gx - P.c.x, b.gy - P.c.y)) { b.gx = x; b.gy = y; } else b.wait = 0; }
      if (b.wait <= 0) { if (b.st === 'peck') { b.st = 'walk'; b.a = Math.hypot(b.gx - P.c.x, b.gy - P.c.y) > 0.5 ? Math.atan2(P.c.y - b.gy, P.c.x - b.gx) + rnd(-0.7, 0.7) : rnd(TAU); b.wait = rnd(400, 1600); } else { b.st = 'peck'; b.wait = rnd(900, 3600); } }
    }
  }

  // de duiven vliegen op, maken een rondje boven de daken en landen ergens anders
  scatter() {
    const P = this.pigeons; if (!P || !P.c || P.list.some((b) => b.fl)) return; P.next = rnd(38000, 85000); const c0 = P.c; P.c = pick(P.spots); const turns = pick([1, 1, 2]) * pick([1, -1]); const R = rnd(1.9, 2.9); const T = Math.abs(turns) * rnd(6200, 7600) + 1800; const th = rnd(TAU);
    for (const b of P.list) b.fl = { x0: b.gx, y0: b.gy, x1: P.c.x + rnd(-0.6, 0.6), y1: P.c.y + rnd(-0.6, 0.6), u: -rnd(0.05), T: T * rnd(0.97, 1.05), R: R * rnd(0.9, 1.12), th: th + rnd(-0.16, 0.16), turns, h: rnd(1.7, 2.2), c: c0 };
  }

  // plaats van een duif in de lucht op deel u van haar vlucht
  static arc(f, u, o) { const p = u < 0 ? 0 : u; const e = smooth(p); const g = Math.sin(p * Math.PI) ** 0.8; const a = f.th + f.turns * TAU * p; o.x = f.x0 + (f.x1 - f.x0) * e + (Math.cos(a) - Math.cos(f.th)) * f.R * g; o.y = f.y0 + (f.y1 - f.y0) * e + (Math.sin(a) - Math.sin(f.th)) * f.R * g; o.z = f.h * Math.sin(p * Math.PI) ** 0.62; return o; }

  // ---------- vlinders, libellen, kikkers, vuurvliegjes ----------
  updateMoths(dt, s, night) {
    if (night > 0.3) return; const spots = this.tw.flowerSpots || []; const { vis } = this;
    for (const q of this.moths) {
      if (q.u >= 1) { q.rest -= dt; if (q.rest > 0) continue;
        let p = null; for (let k = 0; k < 12; k++) { const e = pick(spots); if (!e) break; const d = Math.hypot(e.x - q.x, (e.y - q.y) * 2); if (d > 12 && d < 190) { p = e; break; } if (!p && e.x > vis.x0 && e.x < vis.x1 && e.y > vis.y0 && e.y < vis.y1 && (q.x < vis.x0 - 60 || q.x > vis.x1 + 60 || q.y < vis.y0 - 60 || q.y > vis.y1 + 60)) p = e; }
        if (!p) { q.rest = 1500; continue; } const out = q.x < vis.x0 - 60 || q.x > vis.x1 + 60 || q.y < vis.y0 - 60 || q.y > vis.y1 + 60; q.x0 = out ? p.x + rnd(-60, 60) : q.x; q.y0 = out ? p.y + rnd(-30, 30) : q.y; q.x1 = p.x + rnd(-7, 7); q.y1 = p.y + rnd(-4, 4); const d = Math.hypot(q.x1 - q.x0, (q.y1 - q.y0) * 2); q.T = 900 + d * rnd(26, 38); q.u = 0; q.w = rnd(5, 13) * (Math.random() < 0.5 ? -1 : 1); q.rest = rnd(1600, 6500); }
      q.u += dt / q.T; const u = Math.min(1, q.u); const env = Math.sin(u * Math.PI); const w = Math.sin(u * q.T * 0.0042 + q.j) * q.w * env; const dx = q.x1 - q.x0; const dy = q.y1 - q.y0; const l = Math.hypot(dx, dy) || 1; const ox = q.x; const oy = q.y;
      q.x = q.x0 + dx * u - (dy / l) * w; q.y = q.y0 + dy * u + (dx / l) * w * 0.5; q.z = env * 10 + Math.sin(u * q.T * 0.011 + q.j) * 2.6 * env; const vx = q.x - ox; const vy = q.y - oy; if (vx * vx + vy * vy > 0.0004) q.a += near(screenDir(vx, vy) - q.a) * Math.min(1, dt / 130);
    }
  }

  updateSmall(dt, s, night) {
    const tw = this.tw;
    if (night < 0.45) for (const q of this.dragons) { // libellen: stilhangen, dan een flits naar een andere plek
      q.wait -= dt; if (q.wait <= 0) { for (let k = 0; k < 8; k++) { const p = pick(this.open); const e = Math.hypot(p.x - q.gx, p.y - q.gy); if (e > 0.3 && e < 1.9) { q.x1 = p.x + rnd(-0.3, 0.3); q.y1 = p.y + rnd(-0.3, 0.3); break; } } q.z1 = rnd(0.14, 0.5); q.wait = rnd(700, 2600); }
      const e = 1 - Math.exp(-dt / 170); const dx = q.x1 - q.gx; const dy = q.y1 - q.gy; if (Math.hypot(dx, dy) > 0.08) q.a += near(Math.atan2(dy, dx) - q.a) * Math.min(1, dt / 60); q.gx += dx * e; q.gy += dy * e; q.z += (q.z1 - q.z) * e;
    }
    for (const q of this.frogs) { // van blad naar blad, of het water in
      const L = tw.lilies; if (q.u < 1) { q.u += dt / (q.dive ? 420 : 520); if (q.u >= 1) { const p = toWorld(q.x1, q.y1); this.ring(p.x, p.y, q.dive ? 8 : 4); if (q.dive) this.ring(p.x, p.y, 5, 1000); q.wait = q.dive ? rnd(3500, 8000) : rnd(5000, 16000); } continue; }
      q.wait -= dt; if (q.wait > 0) continue; const from = L[q.on]; if (q.dive) { q.on = Math.floor(rnd(L.length)); q.dive = false; q.wait = rnd(4000, 12000); const p = toWorld(L[q.on].gx, L[q.on].gy); this.ring(p.x, p.y, 5); continue; }
      let to = -1; for (let k = 0; k < L.length; k++) { const n = (q.on + 1 + k) % L.length; if (n !== q.on && Math.hypot(L[n].gx - from.gx, L[n].gy - from.gy) < 1.5 && !this.frogs.some((o) => o !== q && o.on === n)) { to = n; break; } }
      q.x0 = from.gx; q.y0 = from.gy; q.dive = to < 0 || Math.random() < 0.3; if (q.dive) { const a = rnd(TAU); q.x1 = from.gx + Math.cos(a) * 0.4; q.y1 = from.gy + Math.sin(a) * 0.4; } else { q.x1 = L[to].gx; q.y1 = L[to].gy; q.on = to; } q.a = Math.atan2(q.y1 - q.y0, q.x1 - q.x0); q.u = 0;
    }
  }

  // zwaluwen overdag, vleermuizen 's nachts: snel en grillig, rond de vijver en het plein
  updateDarts(dt, s, V, night) {
    const kind = night > 0.62 ? 'bat' : night < 0.35 ? 'swallow' : null; const n = LOW ? 2 : 4; let D = this.darts;
    if (D.length && D[0].kind !== kind) { for (const q of D) q.out = true; D = this.darts = D.filter((q) => (q.fade = (q.fade ?? 1) - dt / 1500) > 0); if (D.length) { for (const q of D) this.dart(q, s, V); return; } }
    if (!kind) return; if (!D.length) { const g = toGrid(V.cx, V.cy); for (let i = 0; i < n; i++) D.push({ kind, gx: g.x + rnd(-9, 9), gy: g.y + rnd(-9, 9), z: rnd(0.6, 1.6), a: rnd(TAU), j: rnd(TAU), tx: g.x, ty: g.y, tz: 1, wait: 0, turn: 0 }); }
    for (const q of D) this.dart(q, s, V);
  }

  dart(q, s, V) {
    const S = BIRDS[q.kind]; q.wait -= s; const d = Math.hypot(q.tx - q.gx, q.ty - q.gy);
    if (d < 0.7 || q.wait <= 0) { const pd = this.tw.pond; const o = Math.random() < 0.4 && Math.hypot(...(({ x, y }) => [x - V.cx, y - V.cy])(toWorld(pd.x, pd.y))) < V.w * 0.7 ? { x: pd.x + rnd(-2, 2), y: pd.y + rnd(-2, 2) } : toGrid(V.cx + rnd(-0.55, 0.55) * V.w, V.cy + rnd(-0.5, 0.6) * V.h); q.tx = o.x; q.ty = o.y; q.tz = q.kind === 'bat' ? rnd(0.7, 1.7) : rnd(0.35, 2); q.wait = rnd(1.2, 4); }
    const e = near(Math.atan2(q.ty - q.gy, q.tx - q.gx) - q.a); const w = (q.kind === 'bat' ? 4.2 : 2.7) * s; const jit = Math.sin(this.t * (q.kind === 'bat' ? 0.011 : 0.0031) + q.j) * (q.kind === 'bat' ? 2.6 : 0.8) * s; const tn = Math.max(-w, Math.min(w, e)); q.a += tn + jit; q.turn += ((tn / (w || 1)) - q.turn) * Math.min(1, s * 6); q.gx += Math.cos(q.a) * S.v * s; q.gy += Math.sin(q.a) * S.v * s; q.z += (q.tz - q.z) * Math.min(1, s * 1.3);
  }

  // een zwerm spreeuwen in de avondlucht: één golvende wolk van vogeltjes
  updateSwarm(dt, V, light) {
    if (this.swarm) { this.swarm.t += dt; if (this.swarm.t > this.swarm.life) { this.swarm = null; this.nextSwarm = rnd(45000, 90000); } return; }
    if (light.warm < 0.3 || light.dark > 0.72) return; this.nextSwarm -= dt; if (this.nextSwarm > 0) return; // liefst boven de velden, niet boven de daken: de hoek van het beeld die het verst van het stadscentrum ligt
    let x = V.cx; let y = V.cy; let far = -1; const mid = toWorld(TOWN_GRID / 2, TOWN_GRID / 2); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const X = V.cx + a * V.w * 0.25; const Y = V.cy + b * V.h * 0.22; const d = Math.hypot(X - mid.x, (Y - mid.y) * 1.6); if (d > far) { far = d; x = X; y = Y; } }
    this.swarm = { t: 0, life: rnd(24000, 36000), n: LOW ? 80 : 210, x, y, w: V.w, h: V.h, j: rnd(TAU), dir: Math.random() < 0.5 ? 1 : -1, R: Math.max(62, Math.min(140, V.w * 0.115)) };
  }

  // ---------- water: vissen die springen ----------
  updateFish(dt) {
    for (const f of this.fish) { f.u += dt / f.T; if (f.u >= 1) this.ring(f.x + f.dx, f.y, 6); } this.fish = this.fish.filter((f) => f.u < 1);
    this.nextFish -= dt; if (this.nextFish > 0) return; this.nextFish = rnd(2600, 8500); const { vis } = this; const C = (this.tw.lakeComps || []).filter((c) => c.glints.length && c.x1 > vis.x0 && c.x0 < vis.x1 && c.y1 > vis.y0 && c.y0 < vis.y1); if (!C.length) return;
    const G = pick(C).glints; const k = Math.floor(rnd(G.length / 4)) * 4; if (G[k] < vis.x0 || G[k] > vis.x1 || G[k + 1] < vis.y0 || G[k + 1] > vis.y1) return; this.ring(G[k], G[k + 1], 5); const n = Math.random() < 0.25 ? 2 : 1; for (let i = 0; i < n; i++) this.fish.push({ x: G[k] + i * 5, y: G[k + 1] + i * 2, dx: rnd(6, 12) * (Math.random() < 0.5 ? -1 : 1), u: -i * 0.3, T: rnd(560, 760), h: rnd(8, 13) });
  }

  // ---------- wind: blaadjes en bloesem, zaadpluisjes ----------
  updateLeaves(dt, s, V, night) {
    const L = this.leaves; const T = this.tw.visTrees || []; const cap = LOW ? 26 : 90; this.gust -= dt; this.blow = Math.max(0, (this.blow || 0) - dt / 3800); this.petal -= dt;
    const drop = (tr, wind) => { const c = PETALS[tr.kind] || LEAF; const p = tr.p || (tr.p = toWorld(tr.gx, tr.gy)); if (p.x < V.cx - V.w / 2 - 30 || p.x > V.cx + V.w / 2 || p.y < V.cy - V.h / 2 || p.y > V.cy + V.h / 2 + 40) return false; L.push({ x: p.x + rnd(-11, 11), y: p.y, z: rnd(12, 26), vx: rnd(8, 18) + wind * rnd(24, 60), vy: rnd(-4, 6), vz: rnd(-3, 5) + wind * 9, j: rnd(TAU), age: 0, col: pick(c), s: rnd(0.8, 1.35) }); return true; };
    if (this.gust <= 0) { this.gust = rnd(13000, 30000); this.blow = 1; }
    if (this.petal <= 0 && T.length && this.px > 0.75) { this.petal = this.blow > 0.1 ? (LOW ? 90 : 34) : LOW ? 900 : 420; for (let k = 0; k < 9 && L.length < cap; k++) { const tr = pick(T); if (BARE.has(tr.kind) || (!PETALS[tr.kind] && this.blow < 0.1)) continue; if (this.tw.dark && this.tw.dark[tileIndex(tr.i, tr.j)] === 1) continue; if (drop(tr, this.blow)) break; } }
    for (const q of L) { q.age += dt; if (q.z > 0) { q.vz -= 13 * s; if (q.vz < -8) q.vz = -8; q.x += (q.vx + Math.sin(q.age * 0.004 + q.j) * 9) * s; q.y += q.vy * s; q.z += (q.vz + Math.sin(q.age * 0.006 + q.j) * 5) * s; if (q.z <= 0) { q.z = 0; q.age = 0; } } }
    this.leaves = L.filter((q) => q.z > 0 || q.age < 2200);
    if (night > 0.4 || this.px < 0.8 || this.battle) { this.fluff.length = 0; return; } while (this.fluff.length < (LOW ? 5 : 14)) this.fluff.push({ x: rnd(), y: rnd(), j: rnd(TAU), s: rnd(0.7, 1.2), v: rnd(6, 13) });
    for (const q of this.fluff) { q.X ??= V.cx + (q.x - 0.5) * V.w; q.Y ??= V.cy + (q.y - 0.5) * V.h; q.X += (q.v + this.blow * 40) * s; q.Y += (Math.sin(this.t * 0.0007 + q.j) * 5 - this.blow * 4) * s; if (q.X > V.cx + V.w / 2 + 20 || q.X < V.cx - V.w / 2 - 20 || Math.abs(q.Y - V.cy) > V.h / 2 + 20) { q.X = V.cx - V.w / 2 - rnd(18); q.Y = V.cy + rnd(-0.5, 0.5) * V.h; if (Math.random() < 0.3) q.X = V.cx + rnd(-0.5, 0.5) * V.w; } }
  }

  // Tikken: wie dichtbij is, vliegt of loopt weg. (x, y) in wereldpixels
  startle(x, y) {
    const by = (gx, gy, r) => { const p = toWorld(gx, gy); return Math.hypot(p.x - x, (p.y - y) * 1.6) < r; }; const g = toGrid(x, y); const P = this.pigeons;
    if (P && P.list.some((b) => !b.fl && by(b.gx, b.gy, 26))) this.scatter();
    const w = this.waders.find((q) => !q.fl && by(q.gx, q.gy - 0.1, 26)); if (w) { const lead = this.F.wader === 'flamingo' ? this.waders[0] : w; if (!lead.fl) this.lift(lead); }
    for (const q of this.hares) if (q.st !== 'away' && by(q.gx, q.gy, 44)) { const a = Math.atan2(q.gy - g.y, q.gx - g.x) + rnd(-0.4, 0.4); q.st = 'run'; q.goal = { x: q.gx + Math.cos(a) * 4, y: q.gy + Math.sin(a) * 4 }; q.hops = 9; q.scared = 9; q.hop = null; q.z = 0; }
    if (this.sheep.some((q) => by(q.gx, q.gy, 30))) for (const q of this.sheep) { const dx = q.gx - g.x; const dy = q.gy - g.y; const d = Math.hypot(dx, dy); if (d > 1.6) continue; q.st = 'walk'; q.fast = true; q.wait = 1500; q.look = 0; q.tx = q.gx + (dx / (d || 1)) * 0.9 + rnd(-0.2, 0.2); q.ty = q.gy + (dy / (d || 1)) * 0.9 + rnd(-0.2, 0.2); const ps = this.tw.pasture; const r = Math.hypot(q.tx - ps.x, q.ty - ps.y); if (r > 2.3) { q.tx = ps.x + ((q.tx - ps.x) / r) * 2.3; q.ty = ps.y + ((q.ty - ps.y) / r) * 2.3; } }
    for (const q of this.ducks) if (q.st !== 'follow' && by(q.gx, q.gy, 24)) { q.st = 'rest'; q.wait = 0; const p = toWorld(q.gx, q.gy); this.ring(p.x, p.y, 9); }
  }

  // ---------- tekenen ----------

  on(x, y, m = 20) { const v = this.vis; return v && x > v.x0 - m && x < v.x1 + m && y > v.y0 - m && y < v.y1 + m; }

  // op het water: kringen (onder alles wat erop drijft)
  drawWater(ctx) {
    ctx.lineWidth = 0.7; for (const r of this.rings) { const u = r.age / r.life; if (u >= 1 || !this.on(r.x, r.y)) continue; for (const e of [0, 0.3]) { const q = u - e; if (q <= 0) continue; ctx.strokeStyle = `rgba(236,247,248,${(0.6 * (1 - u) * (1 - e)).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(r.x, r.y, 1.2 + r.r * q * 1.5, 0.6 + r.r * q * 0.75, 0, 0, TAU); ctx.stroke(); } }
  }

  // wat op de grond of het water staat, tussen de gebouwen en bomen (tekenvolgorde van de kaart)
  items(out, shown, calm = false) {
    if (this.battle) return; const add = (gx, gy, draw, up = 0) => { if (shown(gx, gy)) out.push({ depth: gx + gy + up, kind: 'x', draw }); }; const small = this.px > 0.7; const sees = (q) => this.tw.isExplored(q.gx, q.gy);
    for (const q of this.sheep) add(q.gx, q.gy, (c) => this.drawSheep(c, q, calm));
    if (!small || calm) return; // (rustige stad: enkel de kudde, en die staat stil)
    for (const q of this.ducks) if (sees(q)) add(q.gx, q.gy, (c) => this.drawDuck(c, q));
    for (const q of this.waders) if (!q.fl && sees(q)) add(q.gx, q.gy, (c) => this.drawWader(c, q));
    for (const q of this.hares) if (q.st !== 'away') add(q.gx, q.gy, (c) => this.drawHare(c, q));
    if (this.pigeons && this.night < 0.55) for (const b of this.pigeons.list) if (!b.fl) add(b.gx, b.gy, (c) => { const p = toWorld(b.gx, b.gy); const w = b.st === 'walk'; const k = (this.t * 0.0052 + b.j) % 1; drawPigeon(c, p.x, p.y, b.k, { a: b.a, k: 1.15, step: w ? Math.sin(this.t * 0.019 + b.j) : 0, nod: w ? Math.sin(this.t * 0.019 + b.j) : 0, peck: w ? 0 : Math.max(0, Math.sin(this.t * 0.0075 + b.j * 3)) ** 3 * (k < 2 ? 1 : 0) }); });
    if (this.night < 0.3) for (const q of this.moths) if (this.on(q.x, q.y, 6)) { const g = toGrid(q.x, q.y); out.push({ depth: g.x + g.y + 0.4, kind: 'x', draw: (c) => this.drawMoth(c, q) }); }
  }

  drawSheep(ctx, q, calm = false) {
    const p = toWorld(q.gx, q.gy); const walking = !calm && q.st === 'walk' && q.m.moving; const chew = (this.t || 0) * 0.0052 + q.j; const hop = walking && q.fast && q.kind === 'lamb' ? Math.abs(Math.sin(q.m.phase)) * 3.4 : 0; // lammetjes springen
    if (hop > 0.4) { ctx.fillStyle = 'rgba(20,35,10,0.18)'; ctx.beginPath(); ctx.ellipse(p.x + 1, p.y, 4, 1.7, 0, 0, TAU); ctx.fill(); }
    FIG.sheep(ctx, p.x, p.y - hop, { kind: q.kind, coat: q.coat, walking, lie: q.st === 'lie', graze: q.st === 'graze', look: q.st === 'look' && !LOW ? q.look : 0, phase: walking ? q.m.phase : LOW ? (Math.floor(chew / Math.PI) % 2) * (TAU / 4) : chew, face: q.m.face || 0 });
  }

  drawDuck(ctx, q) {
    const p = toWorld(q.gx, q.gy); const chick = q.st === 'follow'; const big = q.kind === DUCK.swan ? 1.7 : chick ? 0.55 : 1; const y = p.y + Math.sin(this.t * 0.0024 + q.j) * 0.35; const c = Math.cos(q.a); const n = Math.sin(q.a);
    const W = (u, v) => [p.x + ((c * u - n * v) - (n * u + c * v)) * 32, p.y + ((c * u - n * v) + (n * u + c * v)) * 16];
    if (q.v > 0.05) { // kielzog: een V van golfjes die uitdooft
      ctx.lineCap = 'round'; ctx.lineWidth = 0.6; const a = Math.min(1, q.v * 4); for (let i = 0; i < 4; i++) { const e = (i + ((this.t * 0.0016 + q.j) % 1)) / 4; ctx.strokeStyle = `rgba(238,248,248,${(0.55 * a * (1 - e)).toFixed(3)})`; ctx.beginPath(); for (const g of [-1, 1]) { const m = W(-0.05 * big - e * 0.42 * big, g * (0.03 + e * 0.13) * big); const k = W(-0.1 * big - e * 0.42 * big, g * (0.045 + e * 0.145) * big); ctx.moveTo(m[0], m[1]); ctx.lineTo(k[0], k[1]); } ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(8,38,52,0.3)'; ctx.beginPath(); ctx.ellipse(p.x + 0.4 * big, y + 0.9 * big, 4.1 * big, 1.7 * big, 0, 0, TAU); ctx.fill(); // spiegeling
    if (critter(ctx, p.x, y, q.kind, q.st === 'dive' ? 1 : 0, q.d || 0, q.s)) return;
    ctx.save(); ctx.translate(p.x, y); ctx.scale((q.d >= 2 && q.d <= 4 ? -1 : 1) * big, big); ctx.fillStyle = chick ? '#e8cf6a' : '#d8d2c4'; ctx.beginPath(); ctx.ellipse(0, -1.4, 3.7, 1.9, 0, 0, TAU); ctx.fill(); ctx.fillStyle = chick ? '#e8cf6a' : '#2f6b3a'; ctx.beginPath(); ctx.arc(2.9, -3.9, 1.35, 0, TAU); ctx.fill(); ctx.restore();
  }

  drawWader(ctx, q) {
    const p = toWorld(q.gx, q.gy); q.d = oct(q.a, q.d); ctx.fillStyle = 'rgba(8,38,52,0.28)'; ctx.beginPath(); ctx.ellipse(p.x + 0.5, p.y + 0.3, 3, 1.1, 0, 0, TAU); ctx.fill(); critter(ctx, p.x, p.y, WADER[this.F.wader], q.pose, q.d);
  }

  drawHare(ctx, q) {
    const p = toWorld(q.gx, q.gy); const z = (q.z || 0) * ZPX; ctx.fillStyle = `rgba(20,35,10,${z > 1 ? 0.17 : 0.25})`; ctx.beginPath(); ctx.ellipse(p.x + 0.9, p.y, 4 - z * 0.2, 1.6, 0, 0, TAU); ctx.fill(); critter(ctx, p.x, p.y - z, HARE + this.F.hare, q.pose || 0, q.d ?? 0);
  }

  drawMoth(ctx, q) {
    const fly = q.u < 1; if (fly) { ctx.fillStyle = 'rgba(20,34,10,0.16)'; ctx.beginPath(); ctx.ellipse(q.x + q.z * 0.6, q.y + 0.4, 2.2, 0.9, 0, 0, TAU); ctx.fill(); }
    const open = fly ? 0.12 + 1.15 * (0.5 + 0.5 * Math.sin(this.t * 0.027 + q.j)) : 0.65 + 0.7 * Math.sin(this.t * 0.0017 + q.j); // op een bloem: traag open en dicht
    drawButterfly(ctx, q.x, q.y - (fly ? q.z : 0) - 1.2, q.m, q.a, open, 1, this.px);
  }

  bird(ctx, kind, gx, gy, z, o) {
    const p = toWorld(gx, gy); const y = p.y - z * ZPX; if (this.on(p.x, y, 40)) { o.zoom = this.px; drawBird(ctx, p.x, y, kind, o); }
  }

  shadow(ctx, kind, gx, gy, z, o, a) { const p = toWorld(gx, gy); if (this.on(p.x + z * 44, p.y + z * 6, 40)) birdShadow(ctx, p.x, p.y, kind, o, z, a); }

  // alles in de lucht: eerst de schaduwen, dan de dieren
  drawAir(ctx, night) {
    this.night = night; const day = 1 - night; const { t, px } = this; const O = AIR;
    if (px > 0.5 && day > 0.1) this.sky.each(t, (k, x, y, z, o) => this.shadow(ctx, k, x, y, z, o, 0.15 * day));
    const P = this.pigeons;
    if (P && night < 0.55) for (const b of P.list) if (b.fl) { // rondvliegende duiven
      const f = b.fl; Wildlife.arc(f, f.u, O); const x = O.x; const y = O.y; const z = O.z; Wildlife.arc(f, f.u + 0.006, O); const dx = O.x - x; const dy = O.y - y; if (f.u >= 0 && dx * dx + dy * dy > 1e-8) b.a = Math.atan2(dy, dx); const e = f.u < 0.18 ? 1 : f.u > 0.86 ? 1 : 1 - 0.75 * smooth(Math.sin(f.u * 24 + b.j) * 1.6 - 0.5);
      const o = b.o || (b.o = {}); o.a = b.a; o.ph = t * 0.001 * BIRDS[b.k].hz * TAU + b.j; o.amp = e; o.bank = -f.turns * 0.3 * Math.sin(Math.max(0, f.u) * Math.PI); o.pitch = Math.max(-0.5, Math.min(0.5, (O.z - z) * 6)); o.k = 1.15; o.legs = f.u > 0.95; this.shadow(ctx, b.k, x, y, z, o, 0.2 * day); b.x = x; b.y = y; b.z = z;
    }
    for (const q of this.fish) if (q.u > 0) this.drawFish(ctx, q);
    if (px > 0.7) { for (const q of this.frogs) this.drawFrog(ctx, q); if (night < 0.45) for (const q of this.dragons) { const p = toWorld(q.gx, q.gy); if (!this.on(p.x, p.y)) continue; const z = q.z * ZPX + Math.sin(t * 0.005 + q.j) * 0.8; ctx.fillStyle = 'rgba(8,38,52,0.2)'; ctx.fillRect(p.x - 1.6, p.y - 0.3, 3.2, 0.7); drawDragonfly(ctx, p.x, p.y - z, q.c, q.a, t, 0.95); } }
    this.drawLeaves(ctx, day);
    for (const q of this.waders) if (q.fl) { // reiger, ooievaar, flamingo onderweg
      const f = q.fl; const u = smooth(f.u) * 0.75 + f.u * 0.25; const dx = f.x1 - f.x0; const dy = f.y1 - f.y0; const l = Math.hypot(dx, dy) || 1; const w = Math.sin(u * Math.PI) * f.side; const z = Math.sin(Math.min(1, f.u) * Math.PI) ** 0.7 * f.h + 0.17; const x = f.x0 + dx * u - (dy / l) * w; const y = f.y0 + dy * u + (dx / l) * w;
      O.a = Math.atan2(dy, dx) + Math.cos(u * Math.PI) * (f.side / l) * 3; O.ph = t * 0.001 * BIRDS[this.F.wader].hz * TAU * 1.25 + q.j; O.amp = f.u > 0.88 ? 0.75 : 1; O.bank = 0; O.pitch = f.u < 0.2 ? 0.25 : f.u > 0.85 ? 0.3 : 0; O.k = 1; O.legs = f.u > 0.9; this.shadow(ctx, this.F.wader, x, y, z, O, 0.18 * day); this.bird(ctx, this.F.wader, x, y, z, O); O.legs = false;
    }
    if (px > 0.6) for (const q of this.darts) { const S = BIRDS[q.kind]; O.a = q.a; O.ph = t * 0.001 * S.hz * TAU + q.j; O.amp = q.kind === 'bat' ? 1 : 0.15 + 0.85 * smooth(Math.sin(t * 0.0041 + q.j) * 2 + 0.3); O.bank = -q.turn * 0.75; O.pitch = 0; O.k = q.kind === 'bat' ? 1.1 : 1.15; O.legs = false; const g = ctx.globalAlpha; if (q.fade !== undefined) ctx.globalAlpha = Math.max(0, q.fade); this.shadow(ctx, q.kind, q.gx, q.gy, q.z, O, 0.18 * day); this.bird(ctx, q.kind, q.gx, q.gy, q.z, O); ctx.globalAlpha = g; }
    if (P && night < 0.55) for (const b of P.list) if (b.fl) this.bird(ctx, b.k, b.x, b.y, b.z + 0.03, b.o);
    if (this.swarm) this.drawStarlings(ctx);
    this.sky.each(t, (k, x, y, z, o) => { o.k = 1; o.legs = false; this.bird(ctx, k, x, y, z, o); });
  }

  drawFish(ctx, f) {
    const x = f.x + f.dx * f.u; const y = f.y - Math.sin(f.u * Math.PI) * f.h; if (!this.on(x, y)) return; const g = f.dx > 0 ? 1 : -1;
    ctx.save(); ctx.translate(x, y); ctx.scale(g, 1); ctx.rotate((f.u - 0.5) * 2); ctx.fillStyle = '#8fa3ae'; ctx.beginPath(); ctx.moveTo(3, 0.1); ctx.quadraticCurveTo(0.6, -1.7, -2.2, -0.25); ctx.lineTo(-4, -1.45); ctx.lineTo(-3.5, 0.1); ctx.lineTo(-4, 1.35); ctx.lineTo(-2.2, 0.3); ctx.quadraticCurveTo(0.6, 1.6, 3, 0.1); ctx.fill(); ctx.fillStyle = 'rgba(244,250,252,0.9)'; ctx.beginPath(); ctx.ellipse(0.1, 0.45, 2.1, 0.5, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#141a1e'; ctx.fillRect(1.6, -0.6, 0.5, 0.5); ctx.restore();
    if (f.u < 0.45) { ctx.fillStyle = 'rgba(240,249,250,0.85)'; for (let i = 0; i < 5; i++) { const e = f.u * 2.2; const a = -Math.PI / 2 + (i - 2) * 0.42; ctx.fillRect(f.x + Math.cos(a) * 7 * e, f.y + Math.sin(a) * 8 * e + 10 * e * e, 0.8, 0.8); } }
  }

  drawFrog(ctx, q) {
    if (q.dive && q.u >= 1) return; const L = this.tw.lilies; const jump = q.u < 1; const gx = jump ? q.x0 + (q.x1 - q.x0) * q.u : L[q.on].gx; const gy = jump ? q.y0 + (q.y1 - q.y0) * q.u : L[q.on].gy; const p = toWorld(gx, gy); if (!this.on(p.x, p.y)) return;
    const y = p.y - 0.9 - (jump ? Math.sin(q.u * Math.PI) * 7 : 0); const g = Math.cos(q.a) - Math.sin(q.a) >= 0 ? 1 : -1; ctx.save(); ctx.translate(p.x, y); ctx.scale(g * 0.85, 0.85); ctx.strokeStyle = '#4c7a2c'; ctx.lineCap = 'round'; ctx.lineWidth = 0.6; ctx.beginPath(); if (jump) { ctx.moveTo(-1.2, 0.2); ctx.lineTo(-3.4, 1.2); ctx.lineTo(-4.4, 0.7); ctx.moveTo(1, 0.4); ctx.lineTo(2.4, 1.1); } else { ctx.moveTo(-1.3, 0.5); ctx.lineTo(-0.3, 0.9); ctx.moveTo(1, 0.3); ctx.lineTo(1.3, 0.95); } ctx.stroke();
    ctx.fillStyle = '#6fa23a'; ctx.beginPath(); ctx.ellipse(-0.2, -0.2, 1.75, 1.05, jump ? -0.2 : -0.35, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(1.1, -0.85, 0.95, 0.75, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#d9e08a'; ctx.beginPath(); ctx.arc(1.05, -1.45, 0.42, 0, TAU); ctx.fill(); ctx.fillStyle = '#15180c'; ctx.beginPath(); ctx.arc(1.15, -1.5, 0.22, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(220,240,160,0.45)'; ctx.beginPath(); ctx.ellipse(-0.5, -0.65, 0.9, 0.3, -0.3, 0, TAU); ctx.fill(); ctx.restore();
  }

  drawLeaves(ctx, day) {
    for (const q of this.leaves) {
      const y = q.y - q.z; if (!this.on(q.x, y)) continue; const spin = q.z > 0 ? Math.sin(q.age * 0.009 + q.j) : 0.45; const a = q.z > 0 ? q.age * 0.003 + q.j : q.j; const s = q.s; const al = q.z > 0 ? 1 : Math.min(1, (2200 - q.age) / 900);
      const c = Math.cos(a) * 1.75 * s; const d = Math.sin(a) * 1.1 * s; const w = 0.95 * s * (Math.abs(spin) * 0.85 + 0.15); const nx = -Math.sin(a) * w; const ny = Math.cos(a) * w * 0.8; ctx.globalAlpha = al; ctx.fillStyle = q.col; ctx.beginPath(); ctx.moveTo(q.x - c, y - d); ctx.quadraticCurveTo(q.x + nx * 1.6, y + ny * 1.6, q.x + c, y + d); ctx.quadraticCurveTo(q.x - nx * 1.6, y - ny * 1.6, q.x - c, y - d); ctx.fill(); if (spin < 0) { ctx.fillStyle = 'rgba(40,24,8,0.22)'; ctx.fill(); }
    }
    ctx.globalAlpha = 1; if (!this.fluff.length) return; ctx.strokeStyle = `rgba(255,255,250,${(0.75 * day).toFixed(2)})`; ctx.lineWidth = 0.22; ctx.beginPath(); for (const q of this.fluff) { const r = 1.35 * q.s; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.5 + Math.sin(this.t * 0.001 + q.j) * 0.3; ctx.moveTo(q.X, q.Y); ctx.lineTo(q.X + Math.cos(a) * r, q.Y + Math.sin(a) * r); } ctx.moveTo(q.X, q.Y); ctx.lineTo(q.X - Math.sin(this.t * 0.001 + q.j) * 0.4, q.Y + 1.2 * q.s); } ctx.stroke();
  }

  // De zwerm: elke vogel draait mee in een wolk die uitrekt, knijpt en kantelt; de golven die erdoor lopen, zie je aan de vleugels
  drawStarlings(ctx) {
    const W = this.swarm; const { t } = this; const n = W.n; const u = W.t / W.life; const inn = smooth(u * 5) * smooth((1 - u) * 5); const T = W.t * 0.001; const cx = W.x + Math.sin(T * 0.33 + W.j) * W.w * 0.15 + W.dir * (1 - inn) * W.w * (u < 0.5 ? -0.85 : 0.85); const cy = W.y + Math.sin(T * 0.47 + W.j * 2) * W.h * 0.11 - (1 - inn) * W.h * 0.2;
    const st = 1.25 + 0.55 * Math.sin(T * 0.8 + W.j); const sq = 0.62 + 0.3 * Math.sin(T * 1.1 + 2); const rot = Math.sin(T * 0.41) * 0.7; const c = Math.cos(rot); const s = Math.sin(rot); const vx = Math.cos(T * 0.33 + W.j) * W.dir * 2; const list = this.sl && this.sl.length >= n * 4 ? this.sl : (this.sl = new Float32Array(n * 4));
    for (let i = 0; i < n; i++) { const a = i * 2.39996 + T * (0.55 + (i % 5) * 0.05); const r = Math.sqrt((i + 0.5) / n) * W.R * (0.8 + 0.35 * Math.sin(T * 0.9 + a * 2)); const px = Math.cos(a) * r * st; const py = Math.sin(a) * r * sq + Math.sin(px * 0.03 + T * 1.7) * W.R * 0.22; list[i * 4] = cx + px * c - py * s; list[i * 4 + 1] = cy + (px * s + py * c) * 0.72; list[i * 4 + 2] = vx * 0.25; list[i * 4 + 3] = Math.sin(t * 0.026 + i * 1.7); }
    const k = Math.max(0.55, Math.min(1.5, 0.95 / this.px)); ctx.save(); ctx.translate(70, 95); drawSwarm(ctx, list, n, k * 0.9, 'rgba(16,20,10,0.12)'); ctx.restore(); // hun schaduw op de grond
    drawSwarm(ctx, list, n, k, 'rgba(20,16,24,0.85)');
  }

  // 's nachts, na het donker maken: vuurvliegjes in het gras en rond de vijver. Ze lichten traag op en doven, een buurt samen in golven
  drawNight(ctx, night) {
    if (night < 0.5) return; const { t } = this; if (!this.fly.length) { const S = this.tw.flowerSpots || []; const pd = this.tw.pond; const pc = pd && toWorld(pd.x, pd.y); for (let i = 0, n = LOW ? 14 : 34; i < n; i++) { const p = pc && i % 3 === 0 ? { x: pc.x + rnd(-120, 120), y: pc.y + rnd(-60, 60) } : pick(S); if (p) this.fly.push({ x: p.x + rnd(-26, 26), y: p.y + rnd(-13, 13), j: rnd(TAU), v: rnd(0.7, 1.4) }); } }
    for (const q of this.fly) {
      const T = t * 0.00045 * q.v + q.j; const x = q.x + Math.sin(T * 1.3) * 22 + Math.sin(T * 3.7 + 1) * 7; const y = q.y + Math.cos(T * 1.1) * 10 - 8 + Math.sin(T * 2.9) * 5; if (!this.on(x, y)) continue; const c = (t * 0.00038 + q.x * 0.0016 + q.y * 0.002 + q.j * 0.05) % 1; const b = (c < 0.12 ? smooth(c / 0.12) : Math.max(0, 1 - (c - 0.12) / 0.5) ** 1.6) * (night - 0.4) * 1.6; if (b < 0.03) continue;
      FX.drawGlow(ctx, x, y, 9, 'rgba(190,255,110,1)', b * 0.75); FX.drawGlow(ctx, x, y, 2.6, 'rgba(245,255,190,1)', Math.min(1, b * 1.2));
    }
  }
}
const AIR = {};

// ---------- wereldkaart: meeuwen, trekvogels, een arend, dolfijnen en een walvis ----------
export class SeaLife {
  // w = WorldView; to/inv = tegels van de wereldkaart naar pixels en terug, u = pixels per tegel opzij
  constructor(w, to, inv) { this.w = w; this.to = to; this.inv = inv; this.sky = new Sky(to, inv, 24, 0.62); this.sky.unit = 28; this.gulls = []; this.pods = []; this.whale = null; this.rings = []; this.drops = []; this.nextPod = rnd(3000, 9000); this.nextWhale = rnd(12000, 26000); this.kinds = ['goose', 'crane', 'stork', 'swan']; }

  // diep genoeg om te zwemmen? (buiten de kaart is het open zee)
  sea(x, y) { const b = this.w.bakeInfo; const z = this.w.size; if (x < -4 || y < -4 || x > z + 4 || y > z + 4) return true; return b.eAt(x, y) < 0.25; }

  spot(V, m = 0.42) { for (let k = 0; k < 30; k++) { const g = this.inv(V.cx + rnd(-m, m) * V.w, V.cy + rnd(-m, m) * V.h); if (this.sea(g.x, g.y) && this.sea(g.x + 0.8, g.y) && this.sea(g.x - 0.8, g.y) && this.sea(g.x, g.y + 0.8) && this.sea(g.x, g.y - 0.8)) return g; } return null; }

  update(dt, t, v, px, night) {
    this.t = t; this.px = px; this.vis = v; const s = dt * 0.001; const V = { cx: (v.x0 + v.x1) / 2, cy: (v.y0 + v.y1) / 2, w: v.x1 - v.x0, h: v.y1 - v.y0 }; const close = px > 0.8;
    this.sky.update(dt, V, { flock: pick(this.kinds), raptor: 'eagle', soar: 1 }, t, night < 0.8 && close);
    // meeuwen: groepjes die boven de kust en de schepen zweven
    if (this.gulls.length < (LOW ? 5 : 11) && close) { const g = this.spot(V, 0.6); if (g) { const n = LOW ? 2 : 3; for (let i = 0; i < n; i++) this.gulls.push({ gx: g.x, gy: g.y, r: rnd(0.7, 1.8), th: rnd(TAU), v: rnd(0.55, 0.85) * (Math.random() < 0.5 ? -1 : 1), z: rnd(1, 2), j: rnd(TAU), ship: this.gulls.length < 3 ? 0 : 1 }); } }
    this.gulls = this.gulls.filter((q) => { const p = this.to(q.gx, q.gy); return p.x > v.x0 - 260 && p.x < v.x1 + 260 && p.y > v.y0 - 200 && p.y < v.y1 + 200; });
    const S = this.w.shipAt || []; for (const q of this.gulls) { q.th += (q.v / q.r) * s; const sh = S[q.ship]; if (sh && Math.hypot(sh.gx - q.gx, sh.gy - q.gy) < 6) { q.gx += (sh.gx - q.gx) * Math.min(1, s * 0.4); q.gy += (sh.gy - q.gy) * Math.min(1, s * 0.4); } }
    // dolfijnen: een schooltje dat om beurten uit het water springt
    this.nextPod -= dt; if (this.nextPod <= 0 && close) { this.nextPod = rnd(16000, 34000); const g = this.spot(V); if (g) { let a = null; for (let k = 0; k < 10 && a === null; k++) { const e = rnd(TAU); let ok = true; for (let d = 1; d <= 6 && ok; d++) ok = this.sea(g.x + Math.cos(e) * d, g.y + Math.sin(e) * d); if (ok) a = e; } if (a !== null) this.pods.push({ x: g.x, y: g.y, a, s: 0, n: LOW ? 3 : 4 + Math.floor(rnd(2)), D: 6.4, j: rnd(TAU), was: [] }); } }
    for (const p of this.pods) p.s += 0.62 * s; this.pods = this.pods.filter((p) => p.s < p.D);
    // een walvis: bult, spuiten, en dan de staart omhoog
    this.nextWhale -= dt; if (!this.whale && this.nextWhale <= 0 && close) { const g = this.spot(V, 0.36); this.nextWhale = rnd(45000, 90000); if (g) this.whale = { x: g.x, y: g.y, a: screenDir(Math.random() < 0.5 ? 1 : -1, rnd(-0.3, 0.3)), t: 0, blow: 0 }; }
    const W = this.whale; if (W) { W.t += dt; const nx = W.x + Math.cos(W.a) * 0.1 * s; const ny = W.y + Math.sin(W.a) * 0.1 * s; if (this.sea(nx, ny)) { W.x = nx; W.y = ny; } /* nooit tot op ondiep water */ if (W.t > 1500 && W.t < 2700 && (W.blow -= dt) <= 0) { W.blow = LOW ? 60 : 30; const p = this.to(W.x + Math.cos(W.a) * 0.2, W.y + Math.sin(W.a) * 0.2); this.drops.push({ x: p.x, y: p.y - 3, vx: rnd(-7, 7), vy: rnd(-40, -28), age: 0, life: rnd(600, 950), r: rnd(0.8, 1.7) }); } if (W.t > 9500) { this.whale = null; } else if (W.t > 9000 && !W.sunk) { W.sunk = true; const p = this.to(W.x - Math.cos(W.a) * 0.3, W.y - Math.sin(W.a) * 0.3); this.ring(p.x, p.y, 13, 2400); this.ring(p.x, p.y, 7, 1700); } }
    for (const r of this.rings) r.age += dt; this.rings = this.rings.filter((r) => r.age < r.life); for (const d of this.drops) { d.age += dt; d.vy += 52 * s; d.x += d.vx * s; d.y += d.vy * s; } this.drops = this.drops.filter((d) => d.age < d.life);
  }

  ring(x, y, r, life) { this.rings.push({ x, y, r, life, age: 0 }); }

  splash(x, y) { this.ring(x, y, 4.5, 1300); for (let i = 0; i < (LOW ? 3 : 6); i++) this.drops.push({ x, y, vx: rnd(-11, 11), vy: rnd(-20, -9), age: 0, life: rnd(300, 560), r: rnd(0.35, 0.7) }); }

  // op het water (na de kaart, voor de steden)
  drawSea(ctx) {
    if (this.px < 0.8) return; ctx.lineCap = 'round';
    for (const r of this.rings) { const u = r.age / r.life; ctx.strokeStyle = `rgba(238,248,250,${(0.65 * (1 - u)).toFixed(3)})`; ctx.lineWidth = 0.7; for (const e of [0, 0.28]) if (u > e) { ctx.beginPath(); ctx.ellipse(r.x, r.y, 1 + r.r * (u - e) * 1.6, 0.5 + r.r * (u - e) * 0.8, 0, 0, TAU); ctx.stroke(); } }
    for (const p of this.pods) for (let i = 0; i < p.n; i++) { // elke dolfijn: een sprong van 0,95 tegel, daarna even onder water
      const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3; const d = p.s - i * 0.34 - 0.1; if (d < 0 || d > p.D - 1.6) continue; const per = 1.5; const n = Math.floor(d / per); const u = ((d % per) / 0.92); const x0 = p.x + Math.cos(p.a) * n * per - Math.sin(p.a) * side; const y0 = p.y + Math.sin(p.a) * n * per + Math.cos(p.a) * side; const at = (f) => { const g = this.to(x0 + Math.cos(p.a) * f * 0.92, y0 + Math.sin(p.a) * f * 0.92); return [g.x, g.y - Math.sin(Math.max(0, Math.min(1, f)) * Math.PI) * 9.5]; };
      const k = `${i}|${n}`; if (u >= 0 && p.was[i] !== k) { p.was[i] = k; const g = at(0); this.splash(g[0], g[1]); } if (u > 0.94 && p.was[i + 20] !== k) { p.was[i + 20] = k; const g = at(1); this.splash(g[0], g[1]); } if (u <= 0.02 || u >= 0.98) continue;
      const q = at(u); const h = at(u + 0.06); this.dolphin(ctx, q[0], q[1], Math.atan2(h[1] - q[1], h[0] - q[0]), u);
    }
    if (this.whale) this.drawWhale(ctx, this.whale);
    ctx.fillStyle = 'rgba(240,249,252,0.85)'; for (const d of this.drops) { ctx.globalAlpha = Math.max(0, 1 - d.age / d.life); ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (1 + d.age / d.life), 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
  }

  dolphin(ctx, x, y, r, u) {
    const g = Math.cos(r) >= 0 ? 1 : -1; ctx.save(); ctx.translate(x, y); ctx.scale(g * 1.15, 1.15); ctx.rotate(g > 0 ? r : Math.PI - r); const b = 1.1; // lichte kromming van het lijf
    ctx.fillStyle = '#4d6675'; ctx.beginPath(); ctx.moveTo(6.4, 0.7 + b); ctx.quadraticCurveTo(5, -0.5 + b * 0.6, 3.8, -0.9 + b * 0.3); ctx.quadraticCurveTo(0.8, -2.2, -2.6, -0.9 + b * 0.3); ctx.quadraticCurveTo(-4.6, 0 + b * 0.6, -5.8, 0.5 + b * 0.8); ctx.lineTo(-7.6, -0.5 + b); ctx.lineTo(-6.9, 0.9 + b); ctx.lineTo(-7.5, 2.2 + b); ctx.lineTo(-5.6, 1.1 + b); ctx.quadraticCurveTo(-1, 2.2, 3.6, 1.4 + b * 0.4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0.9, -1.4); ctx.quadraticCurveTo(-0.4, -2.6, -1.4, -3.3); ctx.quadraticCurveTo(-1.2, -2.1, -1.2, -1.2); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#d3e0e4'; ctx.beginPath(); ctx.moveTo(5.4, 0.9 + b * 0.8); ctx.quadraticCurveTo(1.5, 0.3 + b * 0.3, -3.2, 1.0 + b * 0.4); ctx.quadraticCurveTo(0.5, 2.1, 3.6, 1.35 + b * 0.4); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#3f5563'; ctx.beginPath(); ctx.moveTo(2, 1.1); ctx.lineTo(0.4, 3); ctx.lineTo(0.6, 1.2); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(0.6, -0.95, 2.6, 0.35, 0.04, 0, TAU); ctx.fill(); ctx.fillStyle = '#10181d'; ctx.fillRect(4.1, 0.1 + b * 0.4, 0.5, 0.5); ctx.restore();
  }

  drawWhale(ctx, W) {
    const T = W.t; const p = this.to(W.x, W.y); const g = Math.cos(W.a) - Math.sin(W.a) >= 0 ? 1 : -1; const up = smooth(T / 1300) * smooth((6200 - T) / 1400); const hull = (x, y, rx, ry) => { ctx.save(); ctx.beginPath(); ctx.rect(x - rx - 2, y - 40, rx * 2 + 4, 40); ctx.clip(); const q = ctx.createLinearGradient(0, y - ry, 0, y); q.addColorStop(0, '#6d8593'); q.addColorStop(0.45, '#42576a'); q.addColorStop(1, '#22323f'); ctx.fillStyle = q; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); ctx.restore(); };
    if (up > 0.02) { // de rug: een lange lage bult met een kleine vin
      ctx.fillStyle = 'rgba(12,36,54,0.35)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 0.8, 17 * up + 3, 3.4, 0, 0, TAU); ctx.fill(); hull(p.x, p.y + 0.6, 15.5, 6.2 * up); if (up > 0.6) { ctx.fillStyle = '#2f4250'; ctx.beginPath(); ctx.moveTo(p.x - g * 6, p.y - 4.6 * up); ctx.lineTo(p.x - g * 9.4, p.y - 6.6 * up); ctx.lineTo(p.x - g * 9.6, p.y - 3.6 * up); ctx.closePath(); ctx.fill(); }
      ctx.strokeStyle = 'rgba(238,248,250,0.7)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(p.x, p.y + 0.7, 16.4, 2.7, 0, 0.08, Math.PI - 0.08); ctx.stroke();
    }
    const f = T > 6000 ? smooth((T - 6000) / 900) * smooth((9000 - T) / 1100) : 0; if (f <= 0.02) return; const x = p.x - g * 9; const y = p.y; const h = 13 * f; // de staart
    ctx.save(); ctx.beginPath(); ctx.rect(x - 16, y - 40, 32, 40.4); ctx.clip(); const q = ctx.createLinearGradient(x - 6, 0, x + 6, 0); q.addColorStop(0, '#5b7382'); q.addColorStop(1, '#263744'); ctx.fillStyle = q; ctx.beginPath(); ctx.moveTo(x - 3, y + 2); ctx.quadraticCurveTo(x - 1.2, y - h * 0.5, x - 0.9, y - h * 0.8); ctx.quadraticCurveTo(x - 5, y - h * 0.86, x - 9.6, y - h * 1.22); ctx.quadraticCurveTo(x - 3.6, y - h * 1.24, x, y - h); ctx.quadraticCurveTo(x + 3.6, y - h * 1.24, x + 9.6, y - h * 1.22); ctx.quadraticCurveTo(x + 5, y - h * 0.86, x + 0.9, y - h * 0.8); ctx.quadraticCurveTo(x + 1.2, y - h * 0.5, x + 3, y + 2); ctx.closePath(); ctx.fill(); ctx.restore(); ctx.strokeStyle = 'rgba(238,248,250,0.75)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(x, y + 0.3, 5, 1.6, 0, 0, TAU); ctx.stroke();
  }

  // in de lucht (boven alles op de kaart)
  drawAir(ctx, night) {
    if (this.px < 0.62) return; const { t, vis: v } = this; const day = 1 - night; const k0 = this.sky.k; const one = (kind, x, y, z, o, sh) => { const p = this.to(x, y); if (p.x < v.x0 - 90 || p.x > v.x1 + 40 || p.y < v.y0 - 40 || p.y - z * 24 > v.y1 + 40) return; o.k = kind === 'gull' ? 0.7 : k0; o.legs = false; o.zoom = this.px; if (sh) birdShadow(ctx, p.x, p.y, kind, o, z * 0.8, 0.17 * day); else drawBird(ctx, p.x, p.y - z * 24, kind, o); };
    const all = (sh) => { this.sky.each(t, (kind, x, y, z, o) => one(kind, x, y, z, o, sh)); if (night < 0.6) for (const q of this.gulls) { const o = GO; const d = q.v > 0 ? 1 : -1; o.a = q.th + (d * Math.PI) / 2; o.ph = t * 0.001 * BIRDS.gull.hz * TAU + q.j; o.amp = smooth(Math.sin(t * 0.0006 + q.j) * 2.2); o.bank = -d * 0.4; o.pitch = 0; one('gull', q.gx + Math.cos(q.th) * q.r, q.gy + Math.sin(q.th) * q.r, q.z + Math.sin(t * 0.0005 + q.j) * 0.3, o, sh); } };
    if (day > 0.1) all(true); all(false);
  }
}
const GO = {};
