// Wegen op de wereldkaart: tussen de steden, en paden naar elk roverskamp en de heuvelstad. Legers, karavanen en relikwieën
// lopen erover (routeFor), rond water en bergen in plaats van in rechte lijn. Enkel voor het beeld: hoelang iemand onderweg is,
// waar een leger zich omkeert en waar twee legers elkaar ontmoeten, rekent de server als een deel van de weg (0..1), en dat
// deel tekenen we hier op de echte weg. Zo verandert er niets aan reistijden of regels.
import { T, hash2 } from '../shared/worldgen.js';
import { makePath, pathAt } from './motion.js';

// hoe lastig een tegel is. Ondiep water = een doorwaadbare plek, diep water enkel als er echt niets anders is.
const COST = [];
COST[T.DEEP] = 60; COST[T.SHALLOW] = 14; COST[T.SAND] = 1.4; COST[T.GRASS] = 1; COST[T.FOREST] = 1.9; COST[T.HILL] = 2.6; COST[T.MOUNTAIN] = 5;
// de wegen door het midden: een bergpas loont, anders kronkelen ze alsnog om elke bergketen heen
const PASS = COST.slice(); PASS[T.FOREST] = 1.3; PASS[T.HILL] = 1.4; PASS[T.MOUNTAIN] = 1.8;
const ON_ROAD = 0.6; const ON_TRAIL = 0.75; // zoveel keer sneller stapt men over een weg of pad: nieuwe wegen sluiten er vanzelf op aan
const NEW_ROAD = [0.7, 1]; // een kortere weg aanleggen: aansluiten op wat er al ligt (geen twee wegen naast elkaar), en helpt dat niet, dan rechtdoor
const OFF = 3; // wie van stad naar stad of kamp trekt, blijft op de weg: ernaast lopen telt zoveel keer zwaarder
const DETOUR = 1.25; // zoveel keer langer dan de kortste begaanbare weg mag de weg tussen twee steden hooguit zijn
const NEAR = 14; // zo dicht bij een stad (tegels) hoort er vanuit die stad een goed pad naar een kamp te lopen
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// hoeken afronden (Chaikin)
export function chaikin(pts, it) {
  for (let k = 0; k < it; k++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i]; const [bx, by] = pts[i + 1];
      out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

// zachte ruis 0..1 op (x, y)
function soft(x, y, seed) {
  const i = Math.floor(x); const j = Math.floor(y); const u = x - i; const v = y - j; const a = u * u * (3 - 2 * u); const b = v * v * (3 - 2 * v);
  const p = hash2(i, j, seed); const q = hash2(i + 1, j, seed); const r = hash2(i, j + 1, seed); const s = hash2(i + 1, j + 1, seed);
  return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
}

export class RoadNet {
  constructor(tiles, size) {
    const n = size * size;
    this.tiles = tiles; this.size = size;
    this.road = new Uint8Array(n); // 1 = weg, 2 = pad
    this.pen = new Float32Array(n); // om een vreemde stad of een kamp heen
    this.places = [];
    this.lines = []; // [{ pts, trail }]: wat er getekend wordt (vloeiend, in tegels; midden van tegel (x, y) = x + 0,5)
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.closed = new Uint8Array(n);
  }

  // rond steden, kampen en de heuvelstad loop je met een boog (behalve naar waar je zelf moet zijn)
  avoid(places) {
    const { size: S } = this;
    this.places.push(...places);
    for (const p of places) for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = p.x - 1; x <= p.x + 1; x++) {
      if (x >= 0 && y >= 0 && x < S && y < S) this.pen[y * S + x] = Math.max(this.pen[y * S + x], x === p.x && y === p.y ? 9 : 2.5);
    }
  }

  // goedkoopste weg over de tegels (A*): lijst tegelnummers van a naar b. Altijd in dezelfde richting gezocht: heen = terug.
  // on = wat een bestaande weg kost, off = hoeveel keer zwaarder het ernaast is, bare = doe alsof er nog geen enkele weg ligt.
  tilesFrom(a, b, cost = COST, { on = ON_ROAD, off = 1, bare = false } = {}) {
    const { size: S, tiles, road, pen, g, from, closed } = this;
    const flip = b.y * S + b.x < a.y * S + a.x; if (flip) { const q = a; a = b; b = q; }
    const s = a.y * S + a.x; const t = b.y * S + b.x;
    if (s === t) return [s];
    const near = (x, y) => (Math.abs(x - a.x) <= 1 && Math.abs(y - a.y) <= 1) || (Math.abs(x - b.x) <= 1 && Math.abs(y - b.y) <= 1);
    g.fill(Infinity); from.fill(-1); closed.fill(0);
    const hk = []; const hv = []; // hoop: sleutels en tegels
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    const pop = () => {
      const r = hv[0]; const k = hk.pop(); const v = hv.pop(); const n = hk.length;
      if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; }
      return r;
    };
    const h = (x, y) => { const p = Math.abs(x - b.x); const q = Math.abs(y - b.y); return (Math.max(p, q) + 0.41 * Math.min(p, q)) * ON_ROAD; };
    g[s] = 0; push(h(a.x, a.y), s);
    while (hk.length) {
      const i = pop();
      if (closed[i]) continue;
      closed[i] = 1;
      if (i === t) break;
      const x = i % S; const y = (i - x) / S;
      for (let q = 0; q < 8; q++) {
        const nx = x + D8[q][0]; const ny = y + D8[q][1];
        if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
        const j = ny * S + nx;
        if (closed[j]) continue;
        // niet schuin over een hoek met water
        if (q > 3 && tiles[j] > T.SHALLOW && (tiles[y * S + nx] <= T.SHALLOW || tiles[ny * S + x] <= T.SHALLOW)) continue;
        const c = (road[j] && !bare ? (road[j] === 1 ? on : Math.max(on, ON_TRAIL)) : cost[tiles[j]] * off) + (pen[j] && !near(nx, ny) ? pen[j] : 0);
        const ng = g[i] + c * (q > 3 ? 1.42 : 1);
        if (ng < g[j]) { g[j] = ng; from[j] = i; push(ng + h(nx, ny), j); }
      }
    }
    const out = [];
    for (let i = t; i >= 0; i = from[i]) { out.push(i); if (i === s) break; }
    if (!flip) out.reverse();
    return out;
  }

  // Kleine kronkels: de tegels geven kaarsrechte en schuine stukken, een echte weg slingert wat. De verschuiving hangt enkel af
  // van de plaats, dus een leger volgt precies de getekende weg. Bij steden en kampen (de eindpunten) is ze nul.
  wobble([x, y]) {
    let near = 1.4; for (const p of this.places) near = Math.min(near, Math.hypot(p.x + 0.5 - x, p.y + 0.5 - y));
    const k = 0.62 * (near / 1.4) * (near / 1.4);
    return [x + (soft(x * 0.55, y * 0.55, 11) - 0.5) * k, y + (soft(x * 0.55, y * 0.55, 12) - 0.5) * k];
  }

  curve(pts) { return chaikin(pts, 3).map((q) => this.wobble(q)); }

  center(i) { const x = i % this.size; return [x + 0.5, (i - x) / this.size + 0.5]; }

  // een weg of pad aanleggen; wat al bestaat, wordt niet nog eens getekend
  build(a, b, trail, cost = COST, opt) {
    const list = this.tilesFrom(a, b, cost, opt);
    const { road } = this; let run = [];
    const end = () => { if (run.length > 1) { const raw = chaikin(this.join(run), 3); this.lines.push({ raw, pts: raw.map((q) => this.wobble(q)), trail }); } run = []; };
    for (let k = 0; k < list.length; k++) {
      const known = road[list[k]] && (k === 0 || road[list[k - 1]]); // dit stukje ligt er al
      if (known && run.length > 1) end();
      if (known) run = [];
      run.push(list[k]);
    }
    end();
    for (const i of list) if (!road[i] || (road[i] === 2 && !trail)) road[i] = trail ? 2 : 1;
  }

  // vloeiende lijn; begint of eindigt ze op een bestaande weg, dan precies op die (afgeronde) weg
  join(run) {
    const pts = run.map((i) => this.center(i));
    for (const [k, i] of [[0, run[0]], [pts.length - 1, run[run.length - 1]]]) {
      if (!this.road[i] || this.pen[i] >= 9) continue;
      let best = null; let bd = 0.55;
      for (const l of this.lines) for (const q of l.raw) { const d = Math.hypot(q[0] - pts[k][0], q[1] - pts[k][1]); if (d < bd) { bd = d; best = q; } }
      if (best) pts[k] = best;
    }
    return pts;
  }

  // hoelang is een lijst tegels? (in tegels)
  span(list) { const S = this.size; let n = 0; for (let k = 1; k < list.length; k++) { const d = Math.abs(list[k] - list[k - 1]); n += d === 1 || d === S ? 1 : 1.42; } return n; }

  // de tegels waarover een leger van a naar b loopt: tussen twee plaatsen op de kaart over de weg, anders waar het best gaat
  walk(a, b) {
    const known = (p) => this.places.some((q) => q.x === p.x && q.y === p.y);
    return this.tilesFrom(a, b, COST, { off: known(a) && known(b) ? OFF : 1 });
  }

  // Is de weg van a naar b te lang, of loopt hij een stuk door het veld? Dan hoort er een (kortere) weg te liggen. De maat is de kortste
  // begaanbare weg: rond het water, over een bergpas.
  poor(a, b, cost = PASS) {
    const list = this.walk(a, b);
    return list.some((i) => !this.road[i]) || this.span(list) > DETOUR * this.span(this.tilesFrom(a, b, cost, { bare: true }));
  }

  // de weg van a naar b voor een leger: { pts: [{x, y}], cum, len } (motion.js pathAt). a en b = tegels (x, y).
  route(a, b) {
    const A = { x: Math.round(a.x), y: Math.round(a.y) }; const B = { x: Math.round(b.x), y: Math.round(b.y) };
    const pts = this.walk(A, B).map((i) => this.center(i));
    pts[0] = [a.x + 0.5, a.y + 0.5]; if (pts.length > 1) pts[pts.length - 1] = [b.x + 0.5, b.y + 0.5]; else pts.push([b.x + 0.5, b.y + 0.5]);
    const out = this.curve(pts); out[0] = pts[0]; out[out.length - 1] = pts[pts.length - 1];
    return makePath(out.map(([x, y]) => ({ x, y })));
  }
}

// Welke steden krijgen een weg door het midden? De verste paren waarvan de rechte lijn vlak langs het midden van de kaart gaat; elke stad
// hooguit één keer, hooguit MAX_CROSS wegen.
const MAX_CROSS = 3;
export function crossPairs(towns, size) {
  const m = size / 2; const all = [];
  for (const a of towns) for (const b of towns) {
    if (a.id >= b.id) continue;
    const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy);
    if (d < size * 0.45 || Math.abs(dx * (m - a.y) - dy * (m - a.x)) / d > size * 0.14) continue;
    all.push([d, a, b]);
  }
  all.sort((p, q) => q[0] - p[0] || p[1].id - q[1].id || p[2].id - q[2].id);
  const used = new Set(); const out = [];
  for (const [, a, b] of all) if (out.length < MAX_CROSS && !used.has(a.id) && !used.has(b.id)) { used.add(a.id); used.add(b.id); out.push([a, b]); }
  return out;
}

// Het hele net, in stukjes (generator: tussen twee wegen kan het spel even verder). towns, camps = [{ id, x, y }], hill = { x, y } of null.
export function* roadNetGen({ tiles, size, towns, camps, hill = null }) {
  const net = new RoadNet(tiles, size);
  net.avoid([...towns, ...camps, ...(hill ? [hill] : [])]);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const T0 = [...towns].sort((a, b) => a.id - b.id);
  const pairs = []; for (const a of T0) for (const b of T0) if (a.id < b.id) pairs.push([dist(a, b), a, b]);
  pairs.sort((p, q) => p[0] - q[0] || p[1].id - q[1].id || p[2].id - q[2].id);
  // Eerst de wegen dwars door het midden, tussen steden die tegenover elkaar liggen: dan zoeken ze hun eigen weg over het land. Na de
  // ringweg zouden ze die gewoon volgen (een bestaande weg is goedkoper), en dan loopt iedereen naar de overkant helemaal rond.
  for (const [a, b] of crossPairs(T0, size)) { yield; net.build(a, b, false, PASS); }
  // Daarna elk paar steden, de dichtste eerst: ligt er nog geen weg, of is het een flinke omweg, dan komt er een rechtstreekse weg. Zo hangt
  // alles aan elkaar en is de weg tussen twee steden nooit veel langer dan nodig (DETOUR).
  for (const [, a, b] of pairs) for (const on of NEW_ROAD) { yield; if (!net.poor(a, b)) break; yield; net.build(a, b, false, PASS, { on }); }
  // paden: elk kamp (en de heuvelstad) naar de dichtste stad; de dichtste kampen eerst, verdere sluiten op die paden aan
  if (T0.length) {
    const ends = [...(hill ? [{ x: hill.x, y: hill.y, id: -1 }] : []), ...camps].map((c) => { const t = T0.reduce((m, q) => (dist(q, c) < dist(m, c) ? q : m)); return { c, t, d: dist(t, c) }; });
    ends.sort((p, q) => (q.c.id < 0) - (p.c.id < 0) || p.d - q.d || p.c.id - q.c.id);
    for (const { c, t } of ends) { yield; net.build(c, t, c.id >= 0); }
    // ook vanuit de andere steden in de buurt loopt er een pad zonder grote omweg
    for (const { c, t, d } of ends) for (const o of T0) {
      if (o === t || dist(o, c) > Math.max(NEAR, d * 1.2)) continue;
      yield; if (net.poor(o, c, COST)) { yield; net.build(o, c, true, COST, { on: NEW_ROAD[0] }); }
    }
  }
  // wat er nu nog een stukje door het veld loopt (een later pad gaf een nog kortere weg), wordt ook een weg
  for (const [, a, b] of pairs) { yield; if (net.walk(a, b).some((i) => !net.road[i])) net.build(a, b, false, COST, { off: OFF }); }
  return net;
}

// Waar op de weg tekenen we een leger dat deel f (0..1) van zijn weg aflegde? Het vertrekt aan de rand van de stad en komt aan de
// rand van het doel aan (e0, e1 in tegels), net als zijn lijn: anders loopt het over de muren en de daken. Bij twee plaatsen vlak naast
// elkaar worden de randen smaller. Hetzelfde deel geeft altijd dezelfde plek, dus een ontmoeting onderweg blijft kloppen.
export function shownPart(len, f, e0, e1) {
  if (!(len > 0)) return f;
  const k = Math.min(1, (len * 0.6) / (e0 + e1 || 1)); const a = (e0 * k) / len; const b = 1 - (e1 * k) / len;
  return a + (b - a) * f;
}

// Waar is een leger dat deel f (0..1) van zijn weg aflegde, en welke kant stapt het op? (tegels)
export function alongRoute(R, f) {
  const d = R.len * Math.min(1, Math.max(0, f)); const p = pathAt(R, d);
  const a = pathAt(R, Math.max(0, d - 0.25)); const b = pathAt(R, Math.min(R.len, d + 0.25));
  return { x: p.x, y: p.y, dx: b.x - a.x, dy: b.y - a.y };
}
// het stuk van een weg tussen deel f0 en f1 (f1 < f0 = de andere kant op)
export function cutRoute(R, f0, f1) {
  const flip = f1 < f0; const lo = R.len * Math.max(0, Math.min(f0, f1)); const hi = R.len * Math.min(1, Math.max(f0, f1));
  const pts = [pathAt(R, lo)];
  for (let i = 0; i < R.pts.length; i++) if (R.cum[i] > lo + 1e-6 && R.cum[i] < hi - 1e-6) pts.push(R.pts[i]);
  pts.push(pathAt(R, hi));
  if (flip) pts.reverse();
  return makePath(pts);
}
// deel (0..1) van de rechte lijn a → b waar punt p op ligt; null = p ligt niet op die lijn
export function lineFrac(a, b, p, tol = 0.05) {
  const dx = b.x - a.x; const dy = b.y - a.y; const L2 = dx * dx + dy * dy; if (!L2) return null;
  const f = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2;
  if (f < -0.001 || f > 1.001) return null;
  return Math.hypot(a.x + dx * f - p.x, a.y + dy * f - p.y) <= tol ? Math.min(1, Math.max(0, f)) : null;
}
