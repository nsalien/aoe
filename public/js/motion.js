// Bewegingen van figuren: de pas volgt uit de afgelegde weg (zo glijdt niemand over de grond), wie snel gaat begint te
// lopen of te galopperen, en wie van richting verandert draait door de tussenliggende richtingen.
// Plus de weg die ze nemen: rond gebouwen in plaats van erdoor (WalkGrid). Enkel voor het beeld: de regels (wanneer een
// groep aankomt) staan in shared/sim.js en veranderen hier niet door.
import { CYCLE, RUN_AT } from './gaits.js';
import { BUILDINGS } from '../shared/rules.js';
import { T_MIN, T_MAX, T_W, TILE, tileIndex } from '../shared/territory.js';
import { gateList } from '../shared/sim.js';

const TAU = Math.PI * 2;
const OCT = Math.PI / 4;

// soort figuur (letter van figmodels.js) per eenheid: bepaalt de lengte van de pas
const KIND = {
  scout: 'h', rider: 'h', knight: 'h', yabusame: 'h', firelancer: 'h', noble: 'h', camel: 'k', chariot: 'w', elephant: 'e',
  ram: 'r', stonethrower: 'r', catapult: 'c', bombard: 'g', boar: 'a', sheep: 's',
};
export const gaitOf = (unit) => KIND[unit] || 'p';
export const isMounted = (unit) => { const k = gaitOf(unit); return k === 'h' || k === 'k' || k === 'w'; };

// een vast 'toevallig' getal (0..1) per figuur: zo stapt niemand gelijk
function rnd(id) {
  let h = 2166136261; const s = String(id);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const near8 = (a) => ((Math.round(a / OCT) % 8) + 8) % 8;

// één figuur: onthoudt waar hij was, hoe ver zijn pas is en welke kant hij opkijkt
export class Mover {
  constructor(id = 0) { this.r = rnd(id); this.ph = this.r; this.face = null; this.want = 0; this.sp = 0; this.t = null; this.moving = false; this.run = false; this.beat = 0; this.used = 0; }

  // (x, y) = plek in tegels op tijd t (ms), k = soort (gaitOf), scale = tekenschaal, face = richting als hij stilstaat,
  // still = hij zet zelf geen stap (hij wordt hooguit wat opzij geduwd): dan staat hij, ook al verschuift hij een beetje
  step(x, y, t, k = 'p', scale = 1, face = null, still = false) {
    this.beat = 0;
    if (this.t == null || t - this.t > 1200 || t < this.t) {
      this.x = x; this.y = y; this.t = t; this.ft = t; this.sp = 0; this.moving = false; this.run = false;
      if (face != null) { this.want = face; this.face = face; } else if (this.face == null) this.face = this.want;
      return this;
    }
    const dt = t - this.t;
    if (dt <= 0) return this;
    const dx = x - this.x; const dy = y - this.y; const d = Math.sqrt(dx * dx + dy * dy);
    this.x = x; this.y = y; this.t = t;
    if (d > 2.5) { this.sp = 0; this.moving = false; if (face != null) this.want = this.face = face; return this; } // versprongen
    this.sp += ((d / dt) * 1000 - this.sp) * Math.min(1, dt / 100);
    this.moving = !still && this.sp > 0.09;
    const at = RUN_AT[k];
    this.run = this.moving && (this.run ? this.sp > at * 0.82 : this.sp > at);
    if (this.moving) {
      const c = CYCLE[k] || CYCLE.p;
      const p0 = this.ph;
      this.ph += d / ((this.run ? c.run : c.walk) * scale);
      if (Math.floor(this.ph * 2) !== Math.floor(p0 * 2)) this.beat = 1; // een voet raakt de grond (stof)
      if (this.ph > 1e6) this.ph -= 1e6;
      if (d > 1e-4) {
        const a = Math.atan2(dy, dx); let q = a - this.want * OCT; q -= Math.round(q / TAU) * TAU;
        if (Math.abs(q) > OCT * 0.5 + 0.14) this.want = near8(a);
      }
    } else if (face != null) this.want = face;
    if (this.face == null) this.face = this.want;
    // draaien: één achtste tegelijk
    if (this.face !== this.want && t - this.ft > (k === 'p' ? 55 : 85)) {
      const q = (((this.want - this.face) % 8) + 8) % 8;
      this.face = (this.face + (q <= 4 ? 1 : 7)) % 8; this.ft = t;
    }
    return this;
  }

  get phase() { return (this.ph - Math.floor(this.ph)) * TAU; }

  // de opties voor figures.js
  opts(o = {}) { o.walking = this.moving; o.run = this.run; o.phase = this.phase; o.face = this.face || 0; return o; }
}

// alle figuren van een weergave, op naam
export class Movers {
  constructor() { this.m = new Map(); this.n = 0; }

  get(id) {
    let q = this.m.get(id);
    if (!q) { q = new Mover(id); this.m.set(id, q); }
    q.used = this.n;
    return q;
  }

  // na elk beeld: wie een tijd niet meer getekend werd, vergeten
  sweep() {
    this.n++;
    if (this.n % 300 === 0) for (const [k, q] of this.m) if (this.n - q.used > 300) this.m.delete(k);
  }
}

// ---------- een weg als lijst punten ----------

export function makePath(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, cum, len: cum[cum.length - 1] };
}
export function pathAt(p, d) {
  const { pts, cum } = p;
  if (d <= 0 || pts.length === 1) return { x: pts[0].x, y: pts[0].y };
  if (d >= p.len) { const e = pts[pts.length - 1]; return { x: e.x, y: e.y }; }
  let i = 1; while (cum[i] < d) i++;
  const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f };
}

// ---------- rond gebouwen lopen ----------

// Rooster van halve tegels: midden van een tegel, randen en hoeken. Binnen een gebouw kan je niet; langs de rand wel, en
// tussen twee gebouwen die tegen elkaar staan loopt een smal steegje (duurder: enkel als er geen straat is).
const W2 = T_W * 2 + 1;
const SQ2 = Math.SQRT2;
const D8 = [[1, 0, 0.5], [-1, 0, 0.5], [0, 1, 0.5], [0, -1, 0.5], [1, 1, SQ2 / 2], [1, -1, SQ2 / 2], [-1, 1, SQ2 / 2], [-1, -1, SQ2 / 2]];
const HARD = 60000;
const GATE = 59999; // poorttegel: enkel het midden (tussen de twee torens) is open
const ROAD = 0.75;
// Poort in de maten van gateScene (models3d.js), vanaf het midden: u = langs de muur, v = dwars erop. De doorgang is 0,55
// breed aan elke kant; een figuur blijft met zijn midden binnen GATE_U. GATE_V = de voorkant van de torens.
export const GATE_U = 0.36;
export const GATE_V = 0.3;

export class WalkGrid {
  // buildings = [{ x, y, size, type }], tiles = soorten van het gebied, walls = Set tegelnummers (poorten horen er niet bij),
  // gates = [{ tiles: [[i, j], ..], ax, cx, cy }] (gateList in sim.js)
  constructor(buildings, tiles, walls, isTree, isRoad, gates = []) {
    const own = new Uint16Array(T_W * T_W); // gebouw per tegel (nummer + 1), HARD = water of muur
    const soft = new Float32Array(T_W * T_W).fill(1);
    for (let k = 0; k < own.length; k++) {
      if (tiles[k] === TILE.WATER || walls.has(k)) own[k] = HARD;
      else if (isTree && isTree(k)) soft[k] = 1.7;
      else if (isRoad && isRoad((k % T_W) + T_MIN, Math.floor(k / T_W) + T_MIN)) soft[k] = ROAD;
    }
    buildings.forEach((b, n) => {
      for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) {
        const x = b.x + i; const y = b.y + j;
        if (x < T_MIN || y < T_MIN || x >= T_MAX || y >= T_MAX) continue;
        if (b.type === 'farm') soft[tileIndex(x, y)] = 2; // door het veld lopen kan
        else own[tileIndex(x, y)] = n + 1;
      }
    });
    this.gates = gates; this.gateAt = new Map();
    for (const g of gates) for (const [i, j] of g.tiles) { own[tileIndex(i, j)] = GATE; this.gateAt.set(tileIndex(i, j), g); }
    this.own = own; this.soft = soft;
    const cost = new Float32Array(W2 * W2);
    const at = (i, j) => (i < 0 || j < 0 || i >= T_W || j >= T_W ? HARD : own[j * T_W + i]);
    for (let b = 0; b < W2; b++) {
      for (let a = 0; a < W2; a++) {
        const xs = a & 1 ? [(a - 1) / 2] : [a / 2 - 1, a / 2]; const ys = b & 1 ? [(b - 1) / 2] : [b / 2 - 1, b / 2];
        let free = 0; let hard = 0; let sum = 0; let first = 0; let same = true; let n = 0;
        for (const y of ys) for (const x of xs) {
          let v = at(x, y); n++;
          if (v === GATE) v = Math.abs(this.gateUV(this.gateAt.get(y * T_W + x), a / 2 + T_MIN, b / 2 + T_MIN)[0]) < GATE_U ? 0 : HARD;
          if (v === HARD) hard++; else if (!v) { free++; sum += soft[y * T_W + x]; }
          if (n === 1) first = v; else if (v !== first) same = false;
        }
        let c;
        if (!free && (hard === n || (same && first))) c = 0; // helemaal in een gebouw, muur of water
        else if (n === 4 && ((at(xs[0], ys[0]) === HARD && at(xs[1], ys[1]) === HARD) || (at(xs[1], ys[0]) === HARD && at(xs[0], ys[1]) === HARD))) c = 0; // schuin aansluitende muur
        else if (!free) c = hard ? 0 : 3.2; // steegje tussen twee gebouwen
        else c = (sum / free) * (free === n ? 1 : 1.35);
        cost[b * W2 + a] = c;
      }
    }
    this.cost = cost;
  }

  // plaats t.o.v. het midden van een poort: [langs de muur, dwars erop]
  gateUV(g, x, y) { return g.ax === 'x' ? [x - g.cx, y - g.cy] : [y - g.cy, x - g.cx]; }

  // staat (x, y) in een gebouw, muur, poorttoren of water? (m = marge naar binnen)
  solid(x, y, m = 0.03) {
    const i = Math.floor(x); const j = Math.floor(y);
    if (i < T_MIN || j < T_MIN || i >= T_MAX || j >= T_MAX) return true;
    const v = this.own[tileIndex(i, j)];
    if (!v) return false;
    const fx = x - i; const fy = y - j;
    if (v === GATE) {
      const [u, w] = this.gateUV(this.gateAt.get(tileIndex(i, j)), x, y);
      return Math.abs(u) > GATE_U + m && Math.abs(w) < 0.5 - m;
    }
    if (fx > m && fx < 1 - m && fy > m && fy < 1 - m) return true;
    // op de rand: enkel vast als de buur hetzelfde gebouw is
    const q = (a, b) => {
      const o = a < T_MIN || b < T_MIN || a >= T_MAX || b >= T_MAX ? HARD : this.own[tileIndex(a, b)];
      return o === GATE ? HARD : o; // naast een poort loopt de muur gewoon door
    };
    if (fx <= m && q(i - 1, j) !== v) return false;
    if (fx >= 1 - m && q(i + 1, j) !== v) return false;
    if (fy <= m && q(i, j - 1) !== v) return false;
    if (fy >= 1 - m && q(i, j + 1) !== v) return false;
    return true;
  }

  // vrije lijn van a naar b, met wat ruimte aan beide kanten
  clear(a, b) {
    const dx = b.x - a.x; const dy = b.y - a.y; const l = Math.hypot(dx, dy);
    const n = Math.ceil(l / 0.12) || 1; const px = (-dy / (l || 1)) * 0.1; const py = (dx / (l || 1)) * 0.1;
    for (let k = 0; k <= n; k++) {
      const x = a.x + (dx * k) / n; const y = a.y + (dy * k) / n;
      if (this.solid(x + px, y + py, 0) || this.solid(x - px, y - py, 0)) return false;
    }
    return true;
  }

  node(x, y) {
    const a0 = Math.round((x - T_MIN) * 2); const b0 = Math.round((y - T_MIN) * 2);
    let best = -1; let bd = Infinity;
    for (let r = 0; r <= 6 && best < 0; r++) {
      for (let b = b0 - r; b <= b0 + r; b++) for (let a = a0 - r; a <= a0 + r; a++) {
        if (Math.max(Math.abs(a - a0), Math.abs(b - b0)) !== r || a < 0 || b < 0 || a >= W2 || b >= W2 || !this.cost[b * W2 + a]) continue;
        const d = Math.hypot(a / 2 + T_MIN - x, b / 2 + T_MIN - y) + this.cost[b * W2 + a] * 0.05;
        if (d < bd) { bd = d; best = b * W2 + a; }
      }
    }
    return best;
  }

  pos(n) { const a = n % W2; return { x: a / 2 + T_MIN, y: (n - a) / W2 / 2 + T_MIN }; }

  // de dichtste vrije plek bij (x, y)
  free(x, y) {
    if (!this.solid(x, y)) return { x, y };
    const n = this.node(x, y);
    return n < 0 ? { x, y } : this.pos(n);
  }

  // route als lijst punten (met begin en einde); null als er geen weg is
  path(from, to) {
    const a = { x: from.x, y: from.y };
    const end = this.free(to.x, to.y);
    if (!this.solid(a.x, a.y) && this.clear(a, end)) return makePath([a, end]);
    const s = this.node(a.x, a.y); const g = this.node(end.x, end.y);
    if (s < 0 || g < 0) return null;
    const { cost } = this;
    if (!this.G) { this.G = new Float32Array(W2 * W2); this.C = new Int32Array(W2 * W2); this.D = new Uint8Array(W2 * W2); }
    const { G, C, D } = this; G.fill(Infinity); C.fill(-1); D.fill(0);
    const ga = g % W2; const gb = (g - ga) / W2;
    const h = (n) => { const p = Math.abs((n % W2) - ga); const q = Math.abs(((n - (n % W2)) / W2) - gb); return (Math.max(p, q) + (SQ2 - 1) * Math.min(p, q)) * 0.5 * ROAD; };
    const heap = [[h(s), s]]; G[s] = 0;
    const push = (e) => { let i = heap.push(e) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
    const pop = () => { const r = heap[0]; const l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; const x = 2 * i + 1; const y = x + 1; if (x < heap.length && heap[x][0] < heap[m][0]) m = x; if (y < heap.length && heap[y][0] < heap[m][0]) m = y; if (m === i) break; const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } } return r; };
    let ok = false;
    while (heap.length) {
      const [, n] = pop();
      if (D[n]) continue; D[n] = 1;
      if (n === g) { ok = true; break; }
      const na = n % W2; const nb = (n - na) / W2;
      for (const [da, db, l] of D8) {
        const x = na + da; const y = nb + db;
        if (x < 0 || y < 0 || x >= W2 || y >= W2) continue;
        const m = y * W2 + x; const c = cost[m];
        if (!c || D[m]) continue;
        if (da && db && this.own[Math.min(T_W - 1, (nb + y) >> 2) * T_W + Math.min(T_W - 1, (na + x) >> 2)]) continue; // schuin door een gebouw
        const q = G[n] + l * (c + cost[n]) * 0.5;
        if (q < G[m]) { G[m] = q; C[m] = n; push([q + h(m), m]); }
      }
    }
    if (!ok) return null;
    const list = []; for (let n = g; n !== -1; n = C[n]) list.push(this.pos(n));
    list.reverse();
    // de laatste stap naar het precieze punt
    list.push(end);
    // zo ver mogelijk rechtdoor, enkel de bochten blijven over
    const out = [a]; let p = a; let i = 0;
    while (i < list.length) {
      let k = i;
      for (let m = Math.min(list.length - 1, i + 24); m > i; m--) if (this.clear(p, list[m])) { k = m; break; }
      if (Math.hypot(list[k].x - p.x, list[k].y - p.y) > 0.02) { out.push(list[k]); p = list[k]; }
      i = k + 1;
    }
    if (out.length === 1) out.push(end);
    return makePath(out);
  }
}

// het rooster van een stad (isPlacedB = staat het gebouw op de kaart)
export function townGrid(s, tiles, isPlacedB, isTree, isRoad) {
  const bs = s.buildings.filter((b) => b.type !== 'wall' && isPlacedB(b) && BUILDINGS[b.type]).map((b) => ({ x: b.x, y: b.y, type: b.type, size: BUILDINGS[b.type].size }));
  return new WalkGrid(bs, tiles, new Set(s.walls || []), isTree, isRoad, gateList(s));
}

// ---------- poorten ----------

// staat (x, y) in de doorgang van poort g (tussen de deuren en waar ze opendraaien)?
export function inGate(g, x, y, pad = 0) {
  const u = g.ax === 'x' ? x - g.cx : y - g.cy; const v = g.ax === 'x' ? y - g.cy : x - g.cx;
  return Math.abs(u) < 0.6 + pad && Math.abs(v) < 0.75 + pad;
}
// Gaat wie op afstand d van zijn weg `path` staat zo meteen door poort g? look = hoeveel tegels hij vooruit kijkt. Zo gaat
// een poort enkel open voor wie erdoor komt, niet voor wie er langs wandelt.
export function willPass(g, path, d, look = 1.5) {
  if (!path) return false;
  const end = Math.min(path.len, d + look);
  for (let q = d; ; q = Math.min(end, q + 0.25)) {
    const p = pathAt(path, q);
    if (inGate(g, p.x, p.y, -0.3)) return true;
    if (q >= end) return false;
  }
}
// Diepte (tekenvolgorde) van een figuur bij een poort. Het poortgebouw is één beeld: wie in de doorgang staat, hoort erachter
// tot hij voor de torens uitkomt (dan zie je hem door de open poort), en wie er langs staat ernaast.
export function gateDepth(gates, x, y, depth = x + y) {
  for (const g of gates) {
    const u = g.ax === 'x' ? x - g.cx : y - g.cy; const v = g.ax === 'x' ? y - g.cy : x - g.cx;
    if (Math.abs(u) > 1.3 || Math.abs(v) > 1.6) continue;
    const at = g.cx + g.cy + 0.2; // zoals het muurstuk in drawFrame
    return v < GATE_V ? Math.min(depth, at - 0.01 + v * 0.001) : Math.max(depth, at + 0.01 + v * 0.001);
  }
  return depth;
}

// ---------- een groep die samen stapt ----------

// plaats in de kolom: twee naast elkaar, grote dieren en geschut alleen
const ROOM = { p: 0.33, h: 0.52, k: 0.55, w: 0.72, e: 0.72, r: 0.85, c: 0.85, g: 0.8, a: 0.5, s: 0.3 };
const FAN = [[0, 0], [0.34, -0.06], [-0.06, 0.34], [0.36, 0.3], [-0.32, 0.04], [0.04, -0.34], [0.38, -0.4],
  [-0.38, 0.42], [0.7, 0.12], [0.1, 0.68], [-0.42, -0.32], [0.68, 0.46]];

export class Squad {
  constructor(id) { this.id = id; this.key = null; this.off = { x: 0, y: 0 }; this.head = null; this.trail = []; this.figs = []; this.t = 0; }

  // een andere groep sluit aan: haar figuren lopen mee vanaf waar ze nu staan
  join(other) { this.extra = [...(this.extra || []), ...other.figs]; }

  // kinds = soorten figuren, seg = { x0, y0, x1, y1, t0, t1, moving }, grid = WalkGrid of null, now = speltijd
  update(kinds, seg, now, grid) {
    const dt = Math.max(0, Math.min(200, now - this.t)); const jump = this.head && (now - this.t > 4000 || now < this.t);
    this.t = now;
    const key = seg.moving ? `${seg.t0}|${seg.x0}|${seg.y0}|${seg.x1}|${seg.y1}` : `s|${seg.x1}|${seg.y1}`;
    const at = () => {
      if (!seg.moving) return this.stand;
      this.dist = this.path.len * Math.min(1, Math.max(0, (now - seg.t0) / (seg.t1 - seg.t0)));
      return pathAt(this.path, this.dist);
    };
    if (key !== this.key || grid !== this.grid) {
      const old = this.head;
      this.key = key; this.grid = grid;
      if (seg.moving) this.path = (grid && grid.path({ x: seg.x0, y: seg.y0 }, { x: seg.x1, y: seg.y1 })) || makePath([{ x: seg.x0, y: seg.y0 }, { x: seg.x1, y: seg.y1 }]);
      else this.stand = grid ? grid.free(seg.x1, seg.y1) : { x: seg.x1, y: seg.y1 };
      const p = at();
      this.off = old && !jump ? { x: old.x - p.x, y: old.y - p.y } : { x: 0, y: 0 };
      if (Math.hypot(this.off.x, this.off.y) > 3) this.off = { x: 0, y: 0 };
    }
    const p = at();
    const ol = Math.hypot(this.off.x, this.off.y);
    if (ol > 0) { const k = Math.max(0, 1 - (dt * 0.0011) / ol); this.off.x *= k; this.off.y *= k; }
    const h = { x: p.x + this.off.x, y: p.y + this.off.y };
    const fresh = !this.head || jump || Math.hypot(h.x - this.head.x, h.y - this.head.y) > 3;
    if (fresh) { this.trail = []; this.figs = []; }
    this.head = h;
    this.moving = !!seg.moving;
    // spoor van de voorste: de anderen stappen in zijn voetsporen
    const tr = this.trail;
    if (fresh && seg.moving) {
      const d0 = this.path.len * Math.min(1, Math.max(0, (now - seg.t0) / (seg.t1 - seg.t0)));
      for (let d = Math.max(0, d0 - 4); d < d0; d += 0.1) tr.push(pathAt(this.path, d));
    }
    const lt = tr[tr.length - 1];
    if (!lt || Math.hypot(h.x - lt.x, h.y - lt.y) > 0.07) { tr.push({ x: h.x, y: h.y }); if (tr.length > 90) tr.shift(); }
    // de figuren
    if (this.extra) {
      const pool = [...this.figs, ...this.extra]; this.extra = null;
      this.figs = kinds.map((k) => { const j = pool.findIndex((f) => f.k === k); return j < 0 ? null : pool.splice(j, 1)[0]; });
    }
    while (this.figs.length > kinds.length) this.figs.pop();
    const sp = seg.moving ? Math.max(0.5, this.path.len / ((seg.t1 - seg.t0) / 1000)) : this.sp || 1; if (seg.moving) this.sp = sp;
    let lag = 0; let side = 0;
    kinds.forEach((k, i) => {
      const g = gaitOf(k); const wide = g !== 'p' && g !== 'h';
      let slot;
      if (seg.moving) {
        if (i) { if (side && !wide) side = 0; else { lag += ROOM[g] || 0.3; side = 1; } } else side = 1;
        const lane = kinds.length === 1 || wide ? 0 : side ? 0.14 : -0.14;
        slot = this.behind(lag, g === 'h' ? lane * 1.5 : lane, grid);
      } else {
        const o = FAN[i % FAN.length]; const c = g === 'p' ? 1 : 1.35;
        slot = { x: h.x + o[0] * c, y: h.y + o[1] * c };
        if (grid && grid.solid(slot.x, slot.y)) slot = grid.free(slot.x, slot.y);
      }
      let f = this.figs[i];
      if (!f || f.k !== k) { f = this.figs[i] = { k, x: slot.x, y: slot.y, m: new Mover(`${this.id}|${i}`) }; if (this.face != null) f.m.want = f.m.face = this.face; }
      const dx = slot.x - f.x; const dy = slot.y - f.y; const d = Math.hypot(dx, dy);
      if (d > 4) { f.x = slot.x; f.y = slot.y; } else if (d > 0.004) {
        // meelopen, en wie achterop raakt haalt in
        const v = (sp * (d > 0.5 ? 1.45 : d > 0.12 ? 1.15 : 1) * dt) / 1000; const q = Math.min(1, v / d); const nx = f.x + dx * q; const ny = f.y + dy * q;
        // geen hoek van een gebouw afsnijden: langs de gevel schuiven (zit hij al vast, dan mag hij eruit)
        if (!grid || !grid.solid(nx, ny, 0.06) || grid.solid(f.x, f.y, 0.06)) { f.x = nx; f.y = ny; } else {
          const w = Math.min(d, v); const sx = f.x + Math.sign(dx) * w; const sy = f.y + Math.sign(dy) * w;
          const okx = Math.abs(dx) > 0.01 && !grid.solid(sx, f.y, 0.06); const oky = Math.abs(dy) > 0.01 && !grid.solid(f.x, sy, 0.06);
          if (okx && (!oky || Math.abs(dx) > Math.abs(dy))) f.x = sx; else if (oky) f.y = sy; else { const e = grid.free(nx, ny); const l = Math.hypot(e.x - f.x, e.y - f.y) || 1; const r = Math.min(1, v / l); f.x += (e.x - f.x) * r; f.y += (e.y - f.y) * r; }
        }
      }
      f.m.step(f.x, f.y, now, g, 1);
    });
    this.face = this.figs[0] ? this.figs[0].m.want : this.face;
    return this;
  }

  // komt (een deel van) deze groep nu of zo meteen door poort g?
  passes(g) {
    if (this.figs.some((f) => inGate(g, f.x, f.y))) return true;
    if (!this.moving || !this.path || Math.hypot(this.head.x - g.cx, this.head.y - g.cy) > 4) return false;
    return willPass(g, this.path, this.dist || 0, 1.1 + (this.sp || 0.5));
  }

  // punt op het spoor, `lag` tegels achter de voorste en `lane` tegels opzij
  behind(lag, lane, grid) {
    const tr = this.trail; let x = this.head.x; let y = this.head.y; let left = lag; let ux = 0; let uy = 0;
    for (let i = tr.length - 1; i >= 0; i--) {
      const dx = tr[i].x - x; const dy = tr[i].y - y; const d = Math.hypot(dx, dy);
      if (d < 1e-6) continue;
      ux = -dx / d; uy = -dy / d;
      if (d >= left) { x += (dx / d) * left; y += (dy / d) * left; left = 0; break; }
      x = tr[i].x; y = tr[i].y; left -= d;
    }
    const p = { x: x - uy * lane, y: y + ux * lane };
    return grid && grid.solid(p.x, p.y) ? { x, y } : p;
  }
}
