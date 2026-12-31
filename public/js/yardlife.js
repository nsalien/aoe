// Leven op het erf: wat de mensen en dieren bij een gebouw doen (schieten, oefenen, praten, werken, wandelen, grazen, rondjes
// stappen). Enkel beeld: het spel zelf weet hier niets van.
//
// Verdeling van het werk:
// - models3d.js build() zet figuren niet in het beeld van het gebouw maar in scene.actors (wie, waar, met welke uitrusting);
// - de werker (render-worker.js) kent alle vormen van het gebouw en maakt met planLife() per figuur een draaiboek: een lus van
//   stukken ('staan en praten', 'stappen langs deze punten', ...) over plekken die echt vrij zijn. render() knipt daarbij uit
//   het beeld wat vóór elke plek staat (paal, omheining, dak): dat tekent het spel weer over de figuur heen;
// - het spel (town.js drawYard) vraagt met actorAt() waar iedereen nu staat. Alles volgt uit de klok, er wordt niets bijgehouden.
//
// Alles in tegels rond het midden van het gebouw (zoals het model, na het draaien); tijden in ms. Geen Math.random: hetzelfde
// gebouw heeft altijd hetzelfde draaiboek, ook in een scherpere versie van zijn beeld.
import { CYCLE, MAN } from './gaits.js';

const H = 0.42 * MAN; // schouderhoogte van wie hier rondloopt

const OCT = Math.PI / 4;
const octOf = (dx, dy) => ((Math.round(Math.atan2(dy, dx) / OCT) % 8) + 8) % 8;
const R3 = (v) => Math.round(v * 1000) / 1000;
const DX = [1, 1, 0, -1, -1, -1, 0, 1]; const DY = [0, 1, 1, 1, 0, -1, -1, -1];

// Welke gebouwen hebben figuren op hun erf? (anders verandert hun beeld niet, en hoeft geen toestel het opnieuw te maken)
// Een test vergelijkt dit met de modellen. own = het eigen ontwerp van het volk.
const NEVER = new Set(['house', 'quarry', 'goldmine']);
const SMALL = { farm: ['chinese', 'turks', 'vikings'], lumber: ['chinese', 'turks', 'vikings'], smithy: ['chinese', 'turks', 'vikings'], tower: ['chinese'], storage: ['chinese'], harbor: ['yamato', 'egypt', 'greek', 'babylon', 'persia', 'chinese', 'turks', 'vikings'], mill: ['egypt', 'greek', 'babylon', 'chinese'],
  tc: ['chinese', 'turks', 'vikings'], monument: ['egypt', 'chinese', 'turks', 'vikings'] };
export const hasLife = (type, civ, own) => !NEVER.has(type) && !type.startsWith('gift') && /* (verzamelstukken van het kerstverhaal) */ (!SMALL[type] || (!!own && SMALL[type].includes(civ)));

const SPEED = { p: 0.34, h: 0.5, s: 0.12, k: 0.3 }; // tegels per seconde
const SHOT = 2600; const MUSKET = 4400; // van schot tot schot
const HIT = 0.86; // het schot (of de slag) valt op dit deel van een cyclus: zo begint en eindigt een reeks met neergelaten armen
const CHOP = 1366; // een slag met bijl of hamer
const TALK = 3000; // een reeks gebaren

function rng(str) {
  let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- de vrije grond ----------
const C = 0.04; // grootte van een vakje
class Yard {
  constructor(prims, half, see, tall = H) { // tall = zo hoog is wie hier rondloopt (wat hoger hangt, telt niet)
    this.h = half; this.tall = tall; this.n = Math.round((2 * half) / C); this.see = see;
    const n = this.n; this.hard = new Uint8Array(n * n);
    for (const p of prims) {
      if (p.t === 9) continue; // een huid: haar losse delen (px) staan ook in de lijst
      const b = p.bb; const m = p.mat || {};
      const wet = m.k === 'water' || (m.k === 'plain' && m.shiny && m.c && m.c[2] > m.c[0] + 0.08 && b[2] < 0.1);
      if (!wet && (b[5] < 0.052 || b[2] > tall)) continue;
      const i0 = Math.max(0, Math.floor((b[0] + half) / C)); const i1 = Math.min(n - 1, Math.floor((b[3] + half) / C));
      const j0 = Math.max(0, Math.floor((b[1] + half) / C)); const j1 = Math.min(n - 1, Math.floor((b[4] + half) / C));
      const tiny = i1 - i0 < 2 && j1 - j0 < 2;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (tiny || wet || this.inside(p, this.c(i), this.c(j))) this.hard[j * n + i] = 1;
    }
    this.block = this.hard.slice(); this.measure(); this.D0 = this.D;
    this.vc = new Map();
  }

  c(i) { return (i + 0.5) * C - this.h; }

  // staat de vorm (ongeveer) boven dit punt, ergens tussen enkel- en schouderhoogte?
  inside(p, x, y) {
    if (p.m) return true;
    if (p.t === 1 || p.t === 2 || p.t === 8) { const r = (p.t === 8 ? Math.max(p.r0, p.r1) : p.r) + C * 0.5; return (x - p.cx) ** 2 + (y - p.cy) ** 2 <= r * r; }
    if (p.t === 5 || p.t === 7) { // staaf: enkel waar hij laag genoeg hangt
      const dx = p.b[0] - p.a[0]; const dy = p.b[1] - p.a[1]; const l = dx * dx + dy * dy; const t = l < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - p.a[0]) * dx + (y - p.a[1]) * dy) / l));
      const r = (p.t === 5 ? p.r : Math.max(p.ra, p.rb)) + C * 0.5; const z = l < 1e-6 ? Math.min(p.a[2], p.b[2]) : p.a[2] + (p.b[2] - p.a[2]) * t;
      return z - r < this.tall && (x - p.a[0] - dx * t) ** 2 + (y - p.a[1] - dy * t) ** 2 <= r * r;
    }
    if (p.t !== 0) return true;
    for (const z of [0.07, 0.2, 0.36]) {
      let ok = z >= p.bb[2] - 0.02 && z <= p.bb[5] + 0.02;
      for (let k = 0; ok && k < p.P.length; k += 4) if (p.P[k] * x + p.P[k + 1] * y + p.P[k + 2] * z > p.P[k + 3] + C * 0.6) ok = false;
      if (ok) return true;
    }
    return false;
  }

  // afstand van elk vakje tot het dichtste obstakel of de rand van het erf
  measure() {
    const n = this.n; const D = this.D = new Float32Array(n * n); const Q = Math.SQRT2;
    const at = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? 0 : D[j * n + i]);
    for (let k = 0; k < n * n; k++) D[k] = this.block[k] ? 0 : 1e6;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (D[k]) D[k] = Math.min(D[k], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + Q, at(i + 1, j - 1) + Q); }
    for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { const k = j * n + i; if (D[k]) D[k] = Math.min(D[k], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + Q, at(i - 1, j + 1) + Q); }
  }

  k(x, y) { const i = Math.floor((x + this.h) / C); const j = Math.floor((y + this.h) / C); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }

  room(x, y) { const k = this.k(x, y); return k < 0 ? 0 : (this.D[k] - 0.5) * C; }

  // iemand die blijft staan (of een baan waar pijlen vliegen): daar loopt niemand
  reserve(x, y, r, x2 = x, y2 = y) {
    const n = this.n; const L = Math.hypot(x2 - x, y2 - y) || 1; const ux = (x2 - x) / L; const uy = (y2 - y) / L;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const px = this.c(i) - x; const py = this.c(j) - y; const t = Math.max(0, Math.min(x2 === x && y2 === y ? 0 : L, px * ux + py * uy));
      if ((px - ux * t) ** 2 + (py - uy * t) ** 2 <= r * r) this.block[j * n + i] = 1;
    }
    this.measure();
  }

  // welk deel van iemand op deze plek ziet de speler? (0..1)
  vis(x, y, z = 0, tall = H) {
    const key = `${Math.round(x * 25)},${Math.round(y * 25)},${z},${tall}`; let v = this.vc.get(key);
    if (v === undefined) { v = 0; for (const q of [0.12 * MAN, 0.28 * MAN, tall]) if (this.see(x, y, z + q)) v += 1 / 3; this.vc.set(key, v); }
    return v;
  }

  // is er plaats voor iemand met straal r? ends = waar hij vertrekt en aankomt: vlak daar telt enkel wat vaststaat (die plek hield hij zelf vrij)
  free(x, y, r, ends) {
    const k = this.k(x, y); if (k < 0) return false;
    return (this.D[k] - 0.5) * C >= r || (!!ends && (this.D0[k] - 0.5) * C >= Math.min(r, 0.03) && ends.some((q) => Math.hypot(x - q[0], y - q[1]) < 0.18));
  }

  line(a, b, r, ends = null) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.ceil(L / 0.03);
    for (let q = 1; q < n; q++) if (!this.free(a[0] + ((b[0] - a[0]) * q) / n, a[1] + ((b[1] - a[1]) * q) / n, r, ends)) return false;
    return true;
  }

  // kortste weg (rechte stukken) van a naar b voor iemand met straal r; null = niet te bereiken
  path(a, b, r) {
    const n = this.n; const s = this.k(a[0], a[1]); const g = this.k(b[0], b[1]);
    if (s < 0 || g < 0) return null;
    const ok = (k) => this.free(this.c(k % n), this.c((k / n) | 0), r, [a, b]);
    const G = new Float32Array(n * n).fill(1e9); const P = new Int32Array(n * n).fill(-1); G[s] = 0;
    let open = [s];
    while (open.length) {
      const next = [];
      for (const k of open) {
        const i = k % n; const j = (k / n) | 0;
        for (let d = 0; d < 8; d++) {
          const x = i + DX[d]; const y = j + DY[d]; if (x < 0 || y < 0 || x >= n || y >= n) continue;
          const q = y * n + x; if (!ok(q)) continue;
          const c = G[k] + (d & 1 ? Math.SQRT2 : 1); if (c < G[q] - 1e-4) { G[q] = c; P[q] = k; next.push(q); }
        }
      }
      open = next;
    }
    if (P[g] < 0 && g !== s) return null;
    const pts = [b]; for (let k = P[g]; k >= 0 && k !== s; k = P[k]) pts.push([this.c(k % n), this.c((k / n) | 0)]);
    pts.push(a); pts.reverse();
    const out = [pts[0]]; // gladtrekken: zo ver mogelijk rechtdoor
    for (let i = 0; i < pts.length - 1;) { let j = pts.length - 1; while (j > i + 1 && !this.line(pts[i], pts[j], r * 0.9, [a, b])) j--; out.push(pts[j]); i = j; }
    return out;
  }

  // dichtste plek met genoeg ruimte (en zicht) bij (x, y)
  near(x, y, r, max = 0.4, seen = 0, ok = null) {
    let best = null; let bd = max;
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) {
      const px = this.c(i); const py = this.c(j); const d = Math.hypot(px - x, py - y);
      if (d < bd && (this.D[j * this.n + i] - 0.5) * C >= r && (!seen || this.vis(px, py) >= seen) && (!ok || ok(px, py))) { bd = d; best = [px, py]; }
    }
    return best;
  }

  // vrije, zichtbare plekken om heen te wandelen vanaf a, ver uit elkaar
  spots(a, count, r, rnd, min = 0.3) {
    const all = [];
    for (let j = 1; j < this.n; j += 2) for (let i = 1; i < this.n; i += 2) {
      const x = this.c(i); const y = this.c(j);
      if (this.room(x, y) < r + 0.01 || Math.hypot(x - a[0], y - a[1]) < min || this.vis(x, y) < 0.6) continue;
      all.push([x, y, rnd()]);
    }
    const got = [];
    while (got.length < count && all.length) {
      let bi = -1; let bs = 0;
      all.forEach((q, i) => {
        let d = Math.min(1.1, Math.hypot(q[0] - a[0], q[1] - a[1])); for (const g of got) d = Math.min(d, Math.hypot(q[0] - g[0], q[1] - g[1]));
        const s = d < min ? 0 : d * (0.75 + 0.5 * q[2]); if (s > bs) { bs = s; bi = i; }
      });
      if (bi < 0) break;
      const q = all.splice(bi, 1)[0];
      if (this.path(a, q, r)) got.push([q[0], q[1]]);
    }
    return got;
  }

  // waar kijkt iemand naar die hier blijft staan? Naar het dichtste ding (een kraam, een beeld), anders naar de speler
  sight(x, y) {
    let bd = 0.34; let d = 1;
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) if (this.hard[j * this.n + i]) { const dx = this.c(i) - x; const dy = this.c(j) - y; const l = Math.hypot(dx, dy); if (l < bd && l > 0.03) { bd = l; d = octOf(dx, dy); } }
    return d;
  }
}

// ---------- draaiboeken ----------
const stay = (m, t, at, d, o = {}) => ({ m, t: Math.round(t), x: R3(at[0]), y: R3(at[1]), d: ((Math.round(d) % 8) + 8) % 8, ...o });
const lenOf = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
const go = (p, v, o = {}) => ({ m: 'walk', t: Math.max(1, Math.round((lenOf(p) / v) * 1000)), p: p.flatMap((q) => [R3(q[0]), R3(q[1])]), ...o });
const total = (g) => g.reduce((a, q) => a + q.t, 0);
const back = (p) => p.slice().reverse();

const armed = (L) => !!L.weapon && !['tool', 'staff'].includes(L.weapon);
// wat is deze figuur? (volgens zijn uitrusting en de houding die het model hem gaf)
function roleOf(a, type) {
  const L = a.L; const fight = a.m === 'atk';
  if (a.k === 'h') return L.noRider ? 'horse' : 'rider';
  if (a.k === 'k') return 'camel';
  if (a.k === 's') return 'sheep';
  if (L.weapon === 'bow' && fight) return 'shoot';
  if ((armed(L) || L.look === 'samurai' || L.look === 'huskarl' || L.look === 'janissary') && fight) return 'drill';
  if (armed(L) || L.look === 'samurai' || L.look === 'huskarl' || L.look === 'janissary') return 'guard';
  if (type === 'stable') return 'groom';
  if (L.carry) return 'carry';
  if (L.weapon === 'tool') return type === 'harbor' ? 'guard' : 'work';
  if (a.m === 'work') return 'work';
  return 'folk';
}
const CLOTHES = ['#2e6a6a', '#8a5a2a', '#5a3a5a', '#3f5f4a', '#a8402c', '#4a5a7a'];

// scene: het gebouw (gedraaid zoals het staat), see(x, y, z): ziet de speler dit punt? size = zijde van het grondvlak in tegels
// Geeft { a: draaiboeken, q: plekken waarvan render() moet uitzoeken wat ervoor staat } (of null: niemand)
export { Yard }; // (voor de tests)
export function planLife(scene, see, { type, size, seed = '' }) {
  const src = scene.actors || [];
  if (!src.length) return null;
  const half = size / 2; const Y = new Yard(scene.prims, half, see, type === 'mill' ? 0.33 * MAN : H); const rnd = rng(`${type}|${seed}`);
  const list = src.map((a, i) => ({ ...a, i, role: roleOf(a, type), seg: null, looks: [a.L] }));
  const by = (r) => list.filter((a) => a.role === r && !a.seg);
  const at = (a) => [a.x, a.y];
  const wait = (a, b) => (a + (b - a) * rnd()) * 1000;

  // ---------- schutters: elk op zijn baan, met een schijf vóór hem ----------
  const boards = scene.prims.filter((p) => p.mat && p.mat.k === 'target').map((p) => [(p.bb[0] + p.bb[3]) / 2, (p.bb[1] + p.bb[4]) / 2, (p.bb[2] + p.bb[5]) / 2]);
  const taken = new Set();
  const volley = Math.round(wait(1.5, 3));
  for (const a of by('shoot')) {
    const fx = DX[a.d]; const fy = DY[a.d]; const gun = a.L.look === 'janissary'; const cy = gun ? MUSKET : SHOT; let tg = null; let bs = 1e9;
    boards.forEach((q, i) => {
      const u = ((q[0] - a.x) * fx + (q[1] - a.y) * fy) / Math.hypot(fx, fy); const v = Math.abs((q[0] - a.x) * -fy + (q[1] - a.y) * fx) / Math.hypot(fx, fy);
      const s = v + (taken.has(i) ? 0.12 : 0); if (u > 0.4 && v < u * 0.42 && s < bs) { bs = s; tg = q; tg.i = i; }
    });
    if (tg) { taken.add(tg.i); a.tg = tg.map(R3); a.tv = see(tg[0] - fx * 0.03, tg[1] - fy * 0.03, tg[2]) ? 1 : 0; }
    const d = tg ? octOf(tg[0] - a.x, tg[1] - a.y) : a.d; const p = at(a);
    Y.reserve(a.x, a.y, 0.1);
    a.d2 = d; a.cy = cy; a.gun = gun; a.lane = tg ? [tg[0] - fx * 0.17, tg[1] - fy * 0.17] : null; a.p = p;
  }
  const spent = []; // waar iemand zijn pijlen uit de schijf haalt: ieder een eigen plek
  for (const a of by('shoot')) { // na een paar schoten kijken, en om beurten de pijlen gaan halen
    const n = a.gun ? 1 : 3; const { cy, d2: d, p } = a; const g = []; const ev = []; let fetch = null;
    if (a.lane && !a.gun) { const alone = (x, y) => spent.every((q) => Math.hypot(q[0] - x, q[1] - y) > 0.17); const f = Y.near(a.lane[0], a.lane[1], 0.05, 0.24, 0, alone); if (f) spent.push(f); fetch = f && Y.path(p, f, 0.05); if (fetch && lenOf(fetch) > 2.2) fetch = null; }
    const rounds = a.gun ? 2 : 2;
    if (a.gun) g.push(stay('idle', volley, p, d)); else g.push(stay('idle', wait(0.4, 2.6), p, d));
    for (let q = 0; q < rounds; q++) {
      const t0 = total(g); for (let k = 0; k < n; k++) ev.push(Math.round(t0 + cy * (k + HIT)));
      g.push(stay('atk', cy * n, p, d, { n })); g.push(stay('idle', a.gun ? 2600 : wait(1.2, 2.6), p, d));
    }
    if (fetch) {
      g.push(go(fetch, SPEED.p)); const e = fetch[fetch.length - 1]; const fd = octOf(a.tg[0] - e[0], a.tg[1] - e[1]);
      a.c = Math.round(total(g) + 1500); g.push(stay('talk', 2400, e, fd, { n: 1 })); g.push(go(back(fetch), SPEED.p)); g.push(stay('idle', 900, p, d));
    } else a.c = total(g);
    if (a.gun) a.sync = 1;
    a.seg = g; a.ev = ev;
  }

  // ---------- soldaten: op een strooien pop, of samen in het gelid ----------
  const dolls = scene.prims.filter((p) => p.mat && p.mat.k === 'hay' && p.bb[2] > 0.15 && p.bb[5] < 0.5 && p.bb[3] - p.bb[0] < 0.2).map((p) => [(p.bb[0] + p.bb[3]) / 2, (p.bb[1] + p.bb[4]) / 2, (p.bb[2] + p.bb[5]) / 2]);
  const squad = [];
  for (const a of by('drill')) {
    Y.reserve(a.x, a.y, 0.12); let doll = null; let bd = 0.42;
    for (const q of dolls) { const l = Math.hypot(q[0] - a.x, q[1] - a.y); if (l < bd && (q[0] - a.x) * DX[a.d] + (q[1] - a.y) * DY[a.d] > l * 0.7) { bd = l; doll = q; } }
    if (!doll) { squad.push(a); continue; }
    const cy = a.L.weapon === 'spear' ? 1250 : 1350; const g = []; const ev = []; const d = octOf(doll[0] - a.x, doll[1] - a.y);
    g.push(stay('idle', wait(0.3, 2), at(a), d));
    for (const n of [3, 2, 4]) { const t0 = total(g); for (let k = 0; k < n; k++) ev.push(Math.round(t0 + cy * (k + HIT))); g.push(stay('atk', cy * n, at(a), d, { n })); g.push(stay('idle', wait(1, 2.8), at(a), d)); }
    a.seg = g; a.ev = ev; a.hp = [R3(doll[0]), R3(doll[1]), 0.32];
  }
  for (const a of squad) { // op bevel: slaan, draaien, slaan, terug
    const cy = 1300; const g = [];
    for (const [d, n] of [[0, 3], [2, 2], [0, 2], [-2, 2]]) { g.push(stay('idle', 1100, at(a), a.d + d)); g.push(stay('atk', cy * n, at(a), a.d + d, { n })); g.push(stay('idle', 700, at(a), a.d + d)); }
    a.seg = g;
  }

  // ---------- dieren ----------
  const donkey = by('horse').filter((a) => a.mill);
  for (const a of donkey) { // ezel aan de molen: rond de maalsteen
    const [mx, my] = a.mill; let r = Math.min(0.33, Math.hypot(a.x - mx, a.y - my)); let ok = 0;
    for (; r >= 0.18 && !ok; r -= 0.01) { ok = 1; for (let k = 0; k < 24 && ok; k++) if (Y.room(mx + Math.cos(k * TAU24) * r, my + Math.sin(k * TAU24) * r) < 0.015) ok = 0; if (ok) break; }
    if (!ok) { a.seg = [stay('idle', wait(3, 5), at(a), a.d), stay('graze', wait(5, 8), at(a), a.d, { n: 1 })]; continue; } // geen plaats: hij rust
    a.beam = 1;
    const p = []; for (let k = 0; k <= 24; k++) p.push([mx + Math.cos(k * TAU24) * r, my + Math.sin(k * TAU24) * r]);
    a.seg = [go(p, 0.2)]; a.mill = [R3(mx), R3(my), a.mill[2]]; Y.reserve(mx, my, r + 0.08);
  }
  const horses = by('horse'); const riders = by('rider'); const crew = by('groom');
  for (const a of by('camel')) { Y.reserve(a.x, a.y, 0.2); a.seg = [stay('idle', 7000, at(a), a.d)]; }
  // staan ze in de open wei of in een box (onder een dak, achter een deur)?
  for (const a of horses) a.free = Y.room(a.x, a.y) > 0.07 && Y.vis(a.x, a.y) > 0.6;
  for (const a of horses) if (!a.free) { a.seg = [stay('idle', 6000 + a.i * 700, at(a), a.d)]; Y.reserve(a.x, a.y, 0.12); }
  const wild = horses.filter((a) => a.free); let ring = null; let lead = null;
  if (wild.length && type !== 'market' && type !== 'court') {
    lead = wild.find((a) => a.m === 'walk') || wild[0];
    const others = [...wild.filter((a) => a !== lead), ...riders];
    const keep = Y.block.slice();
    for (const a of others) { Y.reserve(a.x - DX[a.d] * 0.12, a.y - DY[a.d] * 0.12, 0.1, a.x + DX[a.d] * 0.14, a.y + DY[a.d] * 0.14); }
    ring = findRing(Y, 2.3); Y.block = keep; Y.measure();
    if (!ring) ring = findRing(Y, 1.7);
    if (ring) { // wie op de weg van het rondje staat, gaat ergens anders staan; is er geen plaats, dan stapt hij mee
      for (let i = 1; i < ring.p.length; i++) mark(Y, ring.p[i - 1], ring.p[i], 0.13); Y.measure();
      const join = [];
      for (const a of others) {
        const q = Y.room(a.x, a.y) >= 0.09 ? at(a) : Y.near(a.x, a.y, 0.1, 1.4, 0.6);
        if (q) { [a.x, a.y] = q; Y.reserve(a.x - DX[a.d] * 0.1, a.y - DY[a.d] * 0.1, 0.1, a.x + DX[a.d] * 0.12, a.y + DY[a.d] * 0.12); } else join.push(a);
      }
      const laps = Math.max(2, Math.min(4, Math.round(9 / ring.len))); const v = SPEED.h;
      const place = (a, sh) => { // het rondje vanaf een ander punt
        const n = ring.p.length - 1; const k = Math.round(n * sh) % n; const p = []; for (let i = 0; i <= n; i++) p.push(ring.p[(k + i) % n]);
        const d = octOf(p[1][0] - p[0][0], p[1][1] - p[0][1]); const g = []; for (let i = 0; i < laps; i++) g.push(go(p, v));
        g.push(stay('idle', 1400, p[0], d), stay('graze', 5200, p[0], d, { n: 1 }), stay('idle', 1200, p[0], d)); a.seg = g;
      };
      place(lead, 0);
      join.slice(0, ring.len > 2.1 ? 1 : 0).forEach((a) => { if (a.role === 'horse') a.looks[0] = lead.looks[0]; place(a, 0.5); });
      for (const a of join) if (!a.seg) a.gone = true;
    }
  }
  for (const a of wild) if (!a.seg && !a.gone) {
    Y.reserve(a.x, a.y, 0.12); const g = []; g.push(stay('idle', wait(1, 4), at(a), a.d));
    for (let k = 0; k < 2; k++) g.push(stay('graze', wait(5, 9), at(a), a.d, { n: 1 }), stay('idle', wait(2, 5), at(a), a.d));
    a.seg = g;
  }
  for (const a of riders) if (!a.seg && !a.gone) { Y.reserve(a.x, a.y, 0.13); a.seg = [stay('idle', 7000, at(a), a.d)]; }
  for (const a of by('sheep')) {
    const q = Y.spots(at(a), 1, 0.05, rnd, 0.12)[0]; const p = q && Y.path(at(a), q, 0.04); const g = [stay('graze', wait(4, 7), at(a), a.d), stay('idle', 2000, at(a), a.d)];
    if (p) g.push(go(p, SPEED.s), stay('graze', wait(4, 7), q, 2), go(back(p), SPEED.s)); a.seg = g;
  }

  // ---------- staljongens: in het midden van het rondje, meedraaiend met het paard; anders van dier tot dier ----------
  for (const a of crew) {
    if (ring && ring.in >= 0.2 && lead.seg && !ring.boy) { ring.boy = 1; [a.x, a.y] = [ring.x, ring.y]; a.seg = [stay('idle', total(lead.seg), at(a), a.d, { look: lead.i })]; Y.reserve(a.x, a.y, 0.1); a.pair = lead.i; } else a.role = a.L.weapon === 'tool' ? 'work' : 'folk';
  }

  // ---------- wacht ----------
  by('guard').forEach((a, k) => {
    const g = []; const p = at(a); const look = (t) => g.push(stay('idle', t, p, a.d)); Y.reserve(a.x, a.y, 0.09); let w = null;
    if (k === 0 && !(a.z > 0.05)) { const q = Y.spots(p, 1, 0.06, rnd, 0.34)[0]; w = q && Y.path(p, q, 0.05); if (w && lenOf(w) > 1.6) w = null; }
    look(wait(6, 10)); g.push(stay('idle', 1900, p, a.d + 1)); look(wait(3, 6)); g.push(stay('idle', 1900, p, a.d - 1)); look(wait(3, 5));
    if (w) { const e = w[w.length - 1]; g.push(go(w, SPEED.p)); g.push(stay('idle', 2600, e, Y.sight(e[0], e[1])), stay('idle', 1800, e, 1)); g.push(go(back(w), SPEED.p)); }
    a.seg = g;
  });

  // ---------- ambachtslui: werken, even rechtstaan, en soms iets gaan halen ----------
  for (const a of by('work')) { // staat hij zo dat je hem niet ziet (achter een ram, na het draaien achter het huis), dan een eindje verder
    if (size > 1 && Y.vis(a.x, a.y, a.z) < 0.34) { const q = Y.near(a.x, a.y, 0.08, 0.6, 0.6); if (q) { [a.x, a.y] = q; a.d = Y.sight(q[0], q[1]); } }
    // hamert hij in het ijle, dan draait hij zich naar het dichtste ding (het aambeeld, de balken)
    const l = a.d & 1 ? Math.SQRT1_2 : 1; const hits = [0.1, 0.16, 0.22, 0.28].some((u) => { const k = Y.k(a.x + DX[a.d] * l * u, a.y + DY[a.d] * l * u); return k >= 0 && Y.hard[k]; });
    if (!hits && type !== 'farm' && !(a.z > 0.05)) a.d = Y.sight(a.x, a.y);
    Y.reserve(a.x, a.y, 0.1);
  }
  for (const a of by('work')) {
    const p = at(a); const m = a.L.weapon === 'tool' ? 'work' : 'talk'; const cy = m === 'work' ? CHOP : TALK; const g = [];
    const bout = (n) => g.push(stay(m, cy * n, p, a.d, { n }), stay('idle', wait(1.2, 2.4), p, a.d));
    bout(m === 'work' ? 5 : 2); bout(m === 'work' ? 4 : 1);
    if (m === 'work' && size > 1) {
      const q = Y.spots(p, 1, 0.06, rnd, 0.4)[0]; const w = q && Y.path(p, q, 0.055);
      if (w && lenOf(w) < 1.9) {
        a.looks.push({ ...a.L, weapon: undefined, tool: undefined, carry: ['guild', 'market'].includes(type) ? 'food' : (rnd() < 0.5 ? 'wood' : 'stone') });
        g.push(go(w, SPEED.p), stay('idle', 1500, q, Y.sight(q[0], q[1])), go(back(w), SPEED.p * 0.92, { w: 1 }), stay('idle', 600, p, a.d, { w: 1 })); bout(3);
      }
    }
    a.seg = g;
  }

  // ---------- dragers: iets wegbrengen en met lege handen terug ----------
  for (const a of by('carry')) {
    const p = Y.near(a.x, a.y, 0.05, 0.3) || at(a); const q = Y.spots(p, 1, 0.06, rnd, 0.35)[0]; const w = q && Y.path(p, q, 0.055);
    if (!w) { a.role = 'folk'; continue; }
    a.looks.push({ ...a.L, carry: undefined });
    a.seg = [stay('idle', 1300, p, Y.sight(p[0], p[1])), go(w, SPEED.p * 0.9), stay('idle', 900, q, Y.sight(q[0], q[1])), stay('talk', TALK, q, Y.sight(q[0], q[1]), { n: 1, w: 1 }), go(back(w), SPEED.p, { w: 1 }), stay('talk', TALK, p, Y.sight(p[0], p[1]), { n: 1, w: 1 })];
  }

  // ---------- volk: een praatje, een ommetje, weer een praatje ----------
  const folk = by('folk');
  if (folk.length === 1 && ['market', 'guild', 'academy', 'tc', 'court', 'monument', 'cathedral'].includes(type) && !(folk[0].z > 0.05)) { // alleen is maar alleen
    const o = folk[0]; const L = { ...o.L, skin: ((o.L.skin || 0) + 1) % 4, body: CLOTHES[Math.floor(rnd() * CLOTHES.length)], weapon: undefined, look: undefined, carry: undefined };
    const b = { ...o, L, looks: [L], i: list.length, m: 'idle' }; list.push(b); folk.push(b);
  }
  const groups = []; while (folk.length > 3) groups.push(folk.splice(0, 2)); if (folk.length) groups.push(folk);
  for (const G of groups) gossip(Y, G, rnd);

  // ---------- wat staat er voor hen? ----------
  const q = []; const seenAt = new Map();
  const ask = (a, x, y) => {
    const key = `${a.k}${a.s.toFixed(1)}|${Math.round(x * 25)}|${Math.round(y * 25)}|${Math.round(a.z * 20)}`; let i = seenAt.get(key);
    if (i === undefined) { i = q.length; seenAt.set(key, i); const v = Y.vis(x, y, a.z, a.k === 'p' ? H : 0.36 * MAN) + (a.k !== 'p' ? Y.vis(x + 0.12, y - 0.12, a.z, 0.3 * MAN) + Y.vis(x - 0.12, y + 0.12, a.z, 0.3 * MAN) : 0); q.push({ x, y, z: a.z, k: a.k, s: a.s, r: a.k === 'h' && !a.L.noRider, hid: v < 0.01 }); }
    return i;
  };
  const out = [];
  for (const a of list) {
    if (a.gone || !a.seg || !a.seg.length) continue;
    for (const g of a.seg) {
      if (g.m !== 'walk') { g.q = [ask(a, g.x, g.y)]; continue; }
      g.q = []; let left = 0; const p = g.p;
      const L = lenPts(p); const n = Math.max(1, Math.round(L / STEP)); let i = 2; let seg = 0;
      for (let k = 0; k <= n; k++) { const s = (L * k) / n; while (i < p.length - 2 && seg + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) < s) { seg += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); i += 2; } const e = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) || 1; left = Math.min(1, (s - seg) / e); g.q.push(ask(a, p[i - 2] + (p[i] - p[i - 2]) * left, p[i - 1] + (p[i + 1] - p[i - 1]) * left)); }
    }
    const o = { i: a.i, k: a.k, z: R3(a.z), s: R3(a.s), L: a.looks, g: a.seg };
    if (a.tg && a.ev) { o.tg = a.tg; o.tv = a.tv; o.c = a.c; o.pr = a.gun ? 'bullet' : 'arrow'; }
    if (a.ev) o.ev = a.ev;
    if (a.hp) o.hp = a.hp;
    if (a.beam && a.mill) o.beam = a.mill;
    out.push(o);
  }
  return out.length ? { a: out, q } : null;
}
const TAU24 = Math.PI / 12;
const STEP = 0.13; // om de zoveel tegels van een wandeling uitzoeken wat ervoor staat
const lenPts = (p) => { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; };

function mark(Y, a, b, r) {
  const n = Y.n; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = Y.c(i) - a[0]; const y = Y.c(j) - a[1]; const t = Math.max(0, Math.min(1, (x * (b[0] - a[0]) + y * (b[1] - a[1])) / (L * L))); if ((x - (b[0] - a[0]) * t) ** 2 + (y - (b[1] - a[1]) * t) ** 2 < r * r) Y.block[j * n + i] = 1; }
}

// het grootste rondje (rechthoek met ronde hoeken) dat vrij en te zien is; min = kleinste omtrek
function findRing(Y, min) {
  let best = null; const h = Y.h;
  for (let a = 0.24; a < h; a += 0.08) for (let b = 0.2; b < h; b += 0.08) {
    if (Math.min(a, b) < 0.2 || a > b * 2.6 || b > a * 2.6) continue;
    for (let cy = -h + b + 0.1; cy <= h - b - 0.1; cy += 0.08) for (let cx = -h + a + 0.1; cx <= h - a - 0.1; cx += 0.08) {
      if (Y.room(cx + a, cy) < 0.1 || Y.room(cx - a, cy) < 0.1 || Y.room(cx, cy + b) < 0.1 || Y.room(cx, cy - b) < 0.1) continue;
      const r = Math.min(a, b, 0.3); const p = []; let ok = true; let v = 0;
      for (const [sx, sy, q0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 4; k++) { const an = (q0 + k / 4) * Math.PI / 2; p.push([cx + sx * (a - r) + Math.cos(an) * r, cy + sy * (b - r) + Math.sin(an) * r]); }
      p.push(p[0]);
      const len = lenOf(p); if (len < min || (best && len <= best.score)) continue;
      for (let i = 1; ok && i < p.length; i++) { if (Y.room(p[i][0], p[i][1]) < 0.095 || !Y.line(p[i - 1], p[i], 0.095)) ok = false; }
      if (!ok) continue;
      for (let i = 1; i < p.length; i++) v += Y.vis(p[i][0], p[i][1], 0, 0.36); v /= p.length - 1;
      if (v < 0.55) continue;
      const score = len * v; if (!best || score > best.score) best = { score, len, p: dedupe(p), x: cx, y: cy, in: Math.min(a, b) };
    }
  }
  return best;
}
const dedupe = (p) => p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > 0.004);

// Twee of drie mensen die elkaar kennen: ze praten om beurten, dan gaat er een (of allebei) een ommetje maken en komt terug.
// Eén mens alleen: hij wandelt rond en blijft hier en daar kijken.
function gossip(Y, G, rnd) {
  const r = 0.055; const wait = (a, b) => (a + (b - a) * rnd()) * 1000; const v = (a) => SPEED.p * (a.L.look === 'priest' ? 0.75 : 0.92 + rnd() * 0.16);
  const cx = G.reduce((s, a) => s + a.x, 0) / G.length; const cy = G.reduce((s, a) => s + a.y, 0) / G.length;
  if (G.length === 1 || G.some((a) => a.z > 0.05)) {
    for (const a of G) {
      const p0 = a.z > 0.05 ? null : Y.near(a.x, a.y, r, 0.35); const p = p0 || [a.x, a.y]; const g = [stay('idle', wait(2, 5), p, a.d)];
      const S = p0 ? Y.spots(p, 3, r + 0.005, rnd, 0.3) : []; let c = p; const sp = v(a);
      for (const q of S) { const w = Y.path(c, q, r); if (!w) continue; g.push(go(w, sp)); g.push(stay('idle', wait(3, 6), q, Y.sight(q[0], q[1]))); c = q; }
      if (c !== p) { const w = Y.path(c, p, r); if (w) g.push(go(w, sp)); }
      if (g.length === 1) g.push(stay('idle', 2200, p, a.d + 1), stay('idle', wait(3, 5), p, a.d));
      a.seg = g;
    }
    return;
  }
  // een plek waar ze naast elkaar passen: liefst zo dat je ze allebei van opzij ziet
  let M = null; let bs = 1e9; const n = G.length;
  const u = n > 2 ? 0.12 : 0.1;
  const seats = (x, y, k) => [[[x + u, y - u], [x - u, y + u]], [[x + 0.14, y], [x - 0.14, y]], [[x, y + 0.14], [x, y - 0.14]]][k].concat(n > 2 ? [k ? (k === 1 ? [x, y - 0.19] : [x - 0.19, y]) : [x - 0.15, y - 0.15]] : []);
  for (let j = 0; j < Y.n; j++) for (let i = 0; i < Y.n; i++) for (let k = 0; k < 3; k++) {
    const x = Y.c(i); const y = Y.c(j); const S = seats(x, y, k); const d = Math.hypot(x - cx, y - cy) + k * 0.12; if (d >= bs) continue;
    if (S.every((q) => Y.room(q[0], q[1]) >= 0.045 && Y.vis(q[0], q[1]) > 0.6) && Y.line(S[0], S[1], 0.03)) { bs = d; M = { x, y, S }; }
  }
  if (!M) { for (const a of G) gossip(Y, [a], rnd); return; }
  G.sort((a, b) => (b.x - b.y) - (a.x - a.y)); // wie rechts staat, blijft rechts
  const mid = [M.S.reduce((s, q) => s + q[0], 0) / n, M.S.reduce((s, q) => s + q[1], 0) / n];
  const T = [0, 0, 0]; const turns = 3 + Math.floor(rnd() * 2);
  G.forEach((a, i) => { const p = M.S[i]; [a.x, a.y] = p; a.d = octOf(mid[0] - p[0], mid[1] - p[1]); a.seg = []; });
  for (let k = 0; k < turns; k++) { const w = k % n; const t = TALK * (rnd() < 0.4 ? 2 : 1); G.forEach((a, i) => a.seg.push(i === w ? stay('talk', t, M.S[i], a.d, { n: Math.round(t / TALK) }) : stay('idle', t, M.S[i], a.d))); }
  for (const q of M.S) Y.reserve(q[0], q[1], 0.05);
  G.forEach((a, i) => { // ieder een ommetje (de laatste blijft soms wachten)
    if (i === n - 1 && n > 2) return;
    const p = M.S[i]; const S = Y.spots(p, i ? 1 : 2, r + 0.005, rnd, 0.32); let c = p; const sp = v(a);
    if (i) a.seg.push(stay('idle', wait(2, 4), p, a.d));
    for (const q of S) { const w = Y.path(c, q, r); if (!w || lenOf(w) > 2.6) continue; a.seg.push(go(w, sp), stay('idle', wait(3, 5.5), q, Y.sight(q[0], q[1]))); c = q; }
    if (c !== p) { const w = Y.path(c, p, r); if (w) a.seg.push(go(w, sp)); else while (a.seg[a.seg.length - 1].m === 'walk' || a.seg[a.seg.length - 1].x !== R3(p[0]) || a.seg[a.seg.length - 1].y !== R3(p[1])) a.seg.pop(); } // (geen weg terug: dan gaat hij niet)
  });
  G.forEach((a, i) => { T[i] = total(a.seg); }); // iedereen even lang bezig, zodat ze elkaar elke ronde opnieuw treffen
  const end = Math.max(...T); G.forEach((a, i) => { if (end - T[i] > 0) a.seg.push(stay('idle', end - T[i] + 700, M.S[i], a.d)); else a.seg.push(stay('idle', 700, M.S[i], a.d)); });
}

// ---------- in het spel: waar is iedereen nu? ----------

// één keer per beeld van een gebouw: de tijden en afstanden optellen
export function ready(plan) {
  if (plan.ok) return plan;
  for (const a of plan.a) {
    a.T = 0;
    for (const g of a.g) { g.t0 = a.T; a.T += g.t; if (g.m === 'walk') { const p = g.p; g.L = [0]; for (let i = 2; i < p.length; i += 2) g.L.push(g.L[g.L.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); } }
  }
  for (const a of plan.a) {
    // home = waar zijn lus begint; still = zo lang blijft hij daar voor hij de eerste keer vertrekt; steps = [uitrusting, 'walk', richtingen] van
    // al zijn wandelingen (yard.js: hij vertrekt pas als die beelden er zijn), acts = zelfde voor wat hij ter plaatse doet
    const k = a.g.findIndex((g) => g.m === 'walk'); const g0 = a.g[0]; a.home = g0.m === 'walk' ? [g0.p[0], g0.p[1], octOf(g0.p[2] - g0.p[0], g0.p[3] - g0.p[1])] : [g0.x, g0.y, g0.d]; a.still = k < 0 ? a.T : a.g[k].t0; a.steps = []; a.acts = [];
    const add = (list, w, m, d) => { let e = list.find((q) => q[0] === w && q[1] === m); if (!e) list.push(e = [w, m, []]); if (!e[2].includes(d)) e[2].push(d); };
    for (const g of a.g) if (g.m === 'walk') for (let i = 2; i < g.p.length; i += 2) add(a.steps, g.w || 0, 'walk', octOf(g.p[i] - g.p[i - 2], g.p[i + 1] - g.p[i - 1])); else if (g.m !== 'idle') add(a.acts, g.w || 0, g.m, g.d);
  }
  plan.by = new Map(plan.a.map((a) => [a.i, a])); plan.sig = plan.a.map((a) => `${a.k}${a.i}${a.T}${JSON.stringify(a.L)}`).join('|'); plan.ok = true;
  return plan;
}

const O = { x: 0, y: 0, d: 0, m: 'idle', f: 0, w: 0, q: -1 };
// Toestand van figuur a op tijdstip t (ms): plaats, richting (0..7), wat hij doet (idle, walk, talk, work, atk, graze), f = plaats
// in de beweging (0..1), w = welke uitrusting (a.L), q = welk uitgeknipt stuk gebouw er voor hem staat. o = object om in te vullen.
export function actorAt(a, t, o = { ...O }) {
  const u = ((t % a.T) + a.T) % a.T; let g = a.g[0];
  for (const x of a.g) { if (x.t0 > u) break; g = x; }
  const s = u - g.t0; o.m = g.m; o.w = g.w || 0; o.look = g.look;
  if (g.m === 'walk') {
    const L = g.L; const p = g.p; const D = L[L.length - 1]; const d = (D * s) / g.t; let i = 1; while (i < L.length - 1 && L[i] < d) i++;
    const x0 = p[i * 2 - 2]; const y0 = p[i * 2 - 1]; const dx = p[i * 2] - x0; const dy = p[i * 2 + 1] - y0; const e = (d - L[i - 1]) / (L[i] - L[i - 1] || 1);
    o.x = x0 + dx * e; o.y = y0 + dy * e; o.d = octOf(dx, dy); o.f = (d / ((CYCLE[a.k] || CYCLE.p).walk * a.s)) % 1;
    o.q = g.q ? g.q[Math.round((d / D) * (g.q.length - 1)) || 0] : -1;
    return o;
  }
  o.x = g.x; o.y = g.y; o.d = g.d; o.q = g.q ? g.q[0] : -1;
  if (g.m === 'atk') o.f = ((s / g.t) * g.n + 1 - HIT) % 1;
  else if (g.m === 'graze') { const q = s / 1000; const z = g.t / 1000; o.f = q < 0.7 ? (q / 0.7) * 0.25 : q > z - 0.7 ? 0.75 + ((q - z + 0.7) / 0.7) * 0.249 : 0.25 + ((q - 0.7) % 2.4) / 2.4 * 0.5; } // kop omlaag, plukken, kop omhoog
  else if (g.m === 'talk' || g.m === 'work') o.f = ((s / g.t) * g.n) % 1;
  else o.f = 0;
  return o;
}

// Pijlen van schutter a: fn(r, k) voor elk schot; r < 1 = onderweg (deel van de vlucht), r >= 1 = steekt in de schijf. Tot hij ze
// haalt (a.c). ms = duur van de vlucht.
export function arrows(a, t, ms, fn) {
  const u = ((t % a.T) + a.T) % a.T;
  a.ev.forEach((e, k) => { const age = u - e; if (age >= 0 && age < ms) fn(age / ms, k); else if (age >= ms && u < a.c) fn(1, k); });
}
// hoe lang geleden viel de laatste slag (ms)?
export function lastHit(a, t) {
  const u = ((t % a.T) + a.T) % a.T; let b = 1e9;
  for (const e of a.ev) if (u >= e && u - e < b) b = u - e;
  return b;
}
export const LAND = 260; // zo lang vliegt een pijl over een schietbaan
