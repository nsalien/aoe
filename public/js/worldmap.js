// Wereldkaart als vloeiend landschap: een fijn hoogteveld (zelfde terrein als worldgen.js) met licht,
// slagschaduw van bergen, stranden, ondiep en diep water, akkers en wegen rond de steden en dichte bossen.
// Het reliëf wordt kolom per kolom getekend ('voxel space'): van voor naar achter, zodat heuvels en bergen
// echt hoog staan zonder blokjes. Alles gebeurt één keer (bij het laden van de kaart) in een afbeelding.
// Het land loopt voorbij de rand van de kaart nog `PAD` tegels door en zakt daar vanzelf weg in zee: een eiland, geen
// afgesneden ruit. Diep water is doorzichtig: daar tekent world.js de levende oceaan (`drawOcean`) onder.
import { fieldAt, teamRegions, fbm, hash2, T } from '../shared/worldgen.js';
import * as NAT from './nature.js';
import * as A from './art.js';
import * as S3 from './sprite3d.js';
import { onLost } from './canvasloss.js';

export const WTW = 40;
export const WTH = 20;
export const TOP = 96; // ruimte bovenaan voor bergen
const BOTTOM = 10;
export const PAD = 6; // zoveel tegels zee (en kust) rond de kaart
const SEA = 0.37;
const TILE_PX = Math.hypot(WTW / 2, WTH / 2); // lengte van een tegelzijde in pixels (voor hellingen)

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

// kleuren (rgb)
const K = {
  sand: hex('#d8c793'), wet: hex('#a8936a'), sea: hex('#8f8a64'),
  grassA: hex('#587a37'), grassB: hex('#86a04f'), lush: hex('#456a2f'), dry: hex('#a8a35e'),
  forest: hex('#31481f'), forestB: hex('#46602b'),
  hill: hex('#8a8c56'), hillB: hex('#9c8d66'),
  rockA: hex('#85796a'), rockB: hex('#b0a28c'), rockC: hex('#665c50'),
  snow: hex('#f3f6f8'),
};
// water: diepte onder de zeespiegel (0..1 over DMAX) naar kleur en dekking; helemaal diep = doorzichtig (de oceaan eronder)
const DMAX = 0.26;
export const OCEAN = [27, 72, 104];
const waterLUT = (() => {
  const out = new Float32Array(257 * 4);
  const stops = [[0, [232, 240, 232], 0.8], [0.014, [206, 226, 214], 0.66], [0.03, [148, 192, 176], 0.62], [0.09, [104, 166, 164], 0.78], [0.22, [64, 130, 148], 0.9], [0.45, [40, 98, 128], 0.85], [0.8, [30, 78, 110], 0.4], [1, OCEAN, 0]];
  for (let i = 0; i <= 256; i++) {
    const t = i / 256; let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0, a0] = stops[k]; const [t1, c1, a1] = stops[k + 1]; const f = Math.min(1, (t - t0) / (t1 - t0));
    for (let q = 0; q < 3; q++) out[i * 4 + q] = c0[q] + (c1[q] - c0[q]) * f;
    out[i * 4 + 3] = a0 + (a1 - a0) * f;
  }
  return out;
})();
// streek rond een stad in de kleuren van haar volk (zoals GROUND_PAL in town.js): woestijn, droge heuvels, ...
const BIOME = {
  egypt: ['#c0a26a', '#d6ba80', 0.96], persia: ['#c8ac7c', '#dcc498', 0.94], babylon: ['#a88e5a', '#c0a66e', 0.92],
  greek: ['#82864e', '#a2a462', 0.75], yamato: ['#466838', '#647f48', 0.6], vikings: ['#4c6e46', '#70885a', 0.6],
};
for (const b of Object.values(BIOME)) { b[0] = hex(b[0]); b[1] = hex(b[1]); }

// naadloze ruis (256 x 256) voor de fijne structuur: gras, rotsen en de golven van de oceaan
function tileNoise(seed, P0, oct, ridged) {
  const N = 256; const out = new Float32Array(N * N); let amp = 0.5; let norm = 0;
  for (let o = 0, P = P0; o < oct; o++, P *= 2) {
    const lat = new Float32Array(P * P); for (let i = 0; i < lat.length; i++) lat[i] = hash2(i % P, (i / P) | 0, seed + o * 17);
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * P; const j = fy | 0; const ty = fy - j; const sy = ty * ty * (3 - 2 * ty); const j0 = j * P; const j1 = ((j + 1) % P) * P;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * P; const i = fx | 0; const tx = fx - i; const sx = tx * tx * (3 - 2 * tx); const i1 = (i + 1) % P;
        const a = lat[j0 + i] + (lat[j0 + i1] - lat[j0 + i]) * sx; const b = lat[j1 + i] + (lat[j1 + i1] - lat[j1 + i]) * sx;
        let v = a + (b - a) * sy; if (ridged) v = 1 - Math.abs(v * 2 - 1);
        out[y * N + x] += v * amp;
      }
    }
    norm += amp; amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}
let detail = null;
const details = () => (detail ||= { grass: tileNoise(3, 16, 4, false), rock: tileNoise(8, 8, 5, true) });

// lichtrichting zoals in de stad: zon links op het scherm (in tegelruimte -x), schaduw valt naar rechts
const LX = -0.62; const LY = 0.06; const LZ = 0.75;
const LN = Math.hypot(LX, LY, LZ);
const L = [LX / LN, LY / LN, LZ / LN];
const SUN_TAN = L[2] / Math.hypot(L[0], L[1]);

// eenvoudige A* over de tegels, voor wegen tussen steden
function roadPath(tiles, size, a, b) {
  const cost = (t) => (t <= T.SHALLOW ? Infinity : t === T.SAND ? 1.4 : t === T.GRASS ? 1 : t === T.FOREST ? 1.9 : t === T.HILL ? 2.6 : 9);
  const n = size * size;
  const g = new Float32Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap = []; // [f, idx]
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => {
    const top = heap[0]; const last = heap.pop();
    if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1; const r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } }
    return top;
  };
  const s = a.y * size + a.x; const t = b.y * size + b.x;
  g[s] = 0; push(0, s);
  const hcost = (i) => Math.hypot((i % size) - b.x, Math.floor(i / size) - b.y);
  while (heap.length) {
    const [, i] = pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === t) break;
    const x = i % size; const y = (i - x) / size;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const j = ny * size + nx;
        const c = cost(tiles[j]) * (dx && dy ? 1.42 : 1);
        if (c === Infinity || closed[j]) continue;
        if (dx && dy && (tiles[y * size + nx] <= T.SHALLOW || tiles[ny * size + x] <= T.SHALLOW)) continue;
        const ng = g[i] + c;
        if (ng < g[j]) { g[j] = ng; from[j] = i; push(ng + hcost(j), j); }
      }
    }
  }
  if (from[t] < 0) return null;
  const path = [];
  for (let i = t; i >= 0; i = from[i]) { path.push([(i % size) + 0.5, Math.floor(i / size) + 0.5]); if (i === s) break; }
  return path.reverse();
}

function chaikin(pts, it) {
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

// Bomen van de stadsweergave, klein op de kaart: de 3D-versie zodra die klaar is (verkleind bewaard), anders de getekende.
let treeSprites = null; const small3 = new Map();
onLost(() => { treeSprites = null; small3.clear(); if (ocean) ocean.fill(null); }); // bewaarde tekeningen leeg (zie canvasloss.js)
const trees = () => (treeSprites ||= Array.from({ length: NAT.TREE_COUNT }, (_, k) => NAT.treeSprite(k)));
export const tree3 = (k) => S3.getProp('tree', k);
function tree3small(k) {
  if (small3.has(k)) return small3.get(k);
  const d = tree3(k); if (!d) return null;
  // in stappen halveren: anders wordt het gebladerte korrelig
  let src = d.cv; let w = src.width; let h = src.height;
  while (w > d.w * 1.7) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w / 2)); c.height = Math.max(1, Math.round(h / 2));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h, 0, 0, c.width, c.height);
    src = c; w = c.width; h = c.height;
  }
  const out = { small: src, w: d.w, h: d.h, ax: d.ax, ay: d.ay };
  small3.set(k, out);
  return out;
}

// ---------- de oceaan ----------
// Twee naadloze texturen: rustige lichte en donkere vlekken, en lichtjes op de golfkammen. world.js tekent ze onder de kaart;
// ze schuiven traag over elkaar, zodat het water overal leeft (één of twee vullingen per beeld).
let ocean = null;
function oceanTile(k) {
  ocean ||= [null, null];
  if (ocean[k]) return ocean[k];
  const N = 256; const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
  const c = cv.getContext('2d'); const img = c.createImageData(N, N); const d = img.data;
  if (k === 0) {
    const a = tileNoise(41, 4, 4, false);
    for (let i = 0; i < N * N; i++) { const v = (a[i] - 0.5) * 2; const f = 1 + v * 0.34; d[i * 4] = OCEAN[0] * f + Math.max(0, v) * 10; d[i * 4 + 1] = OCEAN[1] * f + Math.max(0, v) * 14; d[i * 4 + 2] = OCEAN[2] * (1 + v * 0.26); d[i * 4 + 3] = 255; }
  } else {
    // korte, licht gebogen golfkammen op willekeurige plaatsen; wat over de rand valt, komt aan de andere kant terug
    c.lineCap = 'round';
    for (let i = 0; i < 230; i++) {
      const x = hash2(i, 1, 57) * N; const y = hash2(i, 2, 57) * N; const l = 3 + hash2(i, 3, 57) ** 2 * 15; const b = 0.8 + hash2(i, 4, 57) * 1.8; const a = 0.1 + hash2(i, 5, 57) ** 2 * 0.5;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
        if (x + ox + l < -2 || x + ox - l > N + 2 || y + oy < -5 || y + oy > N + 5) continue;
        c.strokeStyle = `rgba(206,232,236,${a})`; c.lineWidth = 0.7 + a * 1.1;
        c.beginPath(); c.moveTo(x + ox - l / 2, y + oy); c.quadraticCurveTo(x + ox, y + oy - b, x + ox + l / 2, y + oy + b * 0.3); c.stroke();
      }
    }
    ocean[k] = cv; return cv;
  }
  c.putImageData(img, 0, 0);
  ocean[k] = cv;
  return cv;
}
export function drawOcean(ctx, t, x0, y0, x1, y1, low) {
  const fill = (k, sx, sy, ox, oy, a) => {
    const p = ctx.createPattern(oceanTile(k), 'repeat');
    if (p.setTransform) p.setTransform(new DOMMatrix([sx, 0, 0, sy, ox, oy]));
    ctx.globalAlpha = a; ctx.fillStyle = p; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.globalAlpha = 1;
  };
  fill(0, 3.4, 1.7, t * 0.0016, t * 0.0004, 1);
  fill(1, 1.27, 1.06, -t * 0.0035, t * 0.0012, 0.5 + 0.2 * Math.sin(t * 0.0007));
  if (!low) fill(1, 1.73, 1.39, 90 + t * 0.0028, 40 + t * 0.0009, 0.42 + 0.2 * Math.sin(t * 0.0009 + 2));
}

// Wordt in stukjes uitgevoerd (generator: `yield` = even pauzeren), zodat de kaart op de achtergrond kan voorbereid
// worden zonder het spel te laten haperen. bakeWorld() doet alles in één keer.
export function bakeWorld(opts) {
  const g = bakeWorldGen(opts);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

export function* bakeWorldGen({ seed, size, tiles, towns, camps, scale, R }) {
  const t0 = performance.now();
  const N = (size + 2 * PAD) * R;
  const G = (u) => (u + 0.5) / R - PAD; // texel naar tegelcoördinaat
  const regions = teamRegions(seed, size);
  const E = new Float32Array(N * N);
  const M = new Float32Array(N * N);
  for (let v = 0; v < N; v++) {
    if ((v & 3) === 3) yield;
    for (let u = 0; u < N; u++) {
      const gx = G(u); const gy = G(v);
      const out = Math.max(-gx, -gy, gx - size, gy - size); // buiten de speelkaart: het land zakt weg in zee
      if (out > PAD - 0.6) continue; // open zee
      const [e, m] = fieldAt(seed, size, regions, gx - 0.5, gy - 0.5);
      E[v * N + u] = out > 0 ? e - out * 0.028 - sstep(PAD - 3.5, PAD - 0.8, out) * 0.6 : e; M[v * N + u] = m;
    }
  }
  const places = [
    ...towns.map((t) => ({ x: t.x + 0.5, y: t.y + 0.5, r0: 1.05, r1: 2.0, town: true, id: t.id })),
    ...camps.map((c) => ({ x: c.x + 0.5, y: c.y + 0.5, r0: 0.55, r1: 1.2, town: false, id: c.id })),
  ];
  // steden en kampen staan altijd op droog land
  let pk = 0;
  for (const p of places) {
    if ((++pk & 7) === 0) yield;
    const r = p.r1 * R;
    for (let v = Math.max(0, Math.floor((p.y + PAD) * R - r)); v < Math.min(N, Math.ceil((p.y + PAD) * R + r)); v++) {
      for (let u = Math.max(0, Math.floor((p.x + PAD) * R - r)); u < Math.min(N, Math.ceil((p.x + PAD) * R + r)); u++) {
        const d = Math.hypot(G(u) - p.x, G(v) - p.y);
        const w = 1 - sstep(p.r0 * 0.7, p.r1, d);
        const i = v * N + u;
        if (E[i] < 0.45) E[i] += (0.45 - E[i]) * w;
        if (p.town && E[i] > 0.7) E[i] += (0.7 - E[i]) * w;
      }
    }
  }

  // open plekken rond steden en kampen (geen bos, geen bomen)
  const CLR = new Float32Array(N * N).fill(1);
  for (const p of places) {
    if ((++pk & 7) === 0) yield;
    const r1 = p.town ? 2.9 : 1.4; const r0 = p.town ? 1.9 : 0.8;
    for (let v = Math.max(0, Math.floor((p.y + PAD - r1) * R)); v < Math.min(N, Math.ceil((p.y + PAD + r1) * R)); v++) {
      for (let u = Math.max(0, Math.floor((p.x + PAD - r1) * R)); u < Math.min(N, Math.ceil((p.x + PAD + r1) * R)); u++) {
        const d = Math.hypot(G(u) - p.x, G(v) - p.y);
        if (d < r1) CLR[v * N + u] *= sstep(r0, r1, d);
      }
    }
  }

  // hoogteveld (pixels)
  const H = new Float32Array(N * N);
  let maxH = 0;
  for (let v = 0; v < N; v++) {
    if ((v & 7) === 7) yield;
    for (let u = 0; u < N; u++) {
      const i = v * N + u; const e = E[i];
      if (e <= SEA) continue;
      const gx = G(u); const gy = G(v);
      let h = (e - SEA) * 22;
      const k = e - 0.7; if (k > 0) h += k * k * 260;
      const mw = sstep(0.74, 0.95, e);
      if (mw > 0) { const rn = 1 - Math.abs(fbm(gx * 0.85, gy * 0.85, seed + 77, 3) * 2 - 1); h += mw * rn * rn * 24; const r2 = 1 - Math.abs(fbm(gx * 2.6, gy * 2.6, seed + 79, 2) * 2 - 1); h += mw * (r2 * r2 - 0.4) * 7; }
      h += (fbm(gx * 1.7, gy * 1.7, seed + 78, 2) - 0.5) * 2.4 * sstep(SEA, 0.46, e);
      H[i] = Math.max(0, h);
      if (H[i] > maxH) maxH = H[i];
    }
  }
  // vlakke plek onder steden en kampen
  for (const p of places) {
    if ((++pk & 7) === 0) yield;
    const r = p.r1 * R;
    const cu = Math.min(N - 1, Math.floor((p.x + PAD) * R)); const cv = Math.min(N - 1, Math.floor((p.y + PAD) * R));
    const hc = Math.max(1.5, H[cv * N + cu]);
    p.h = hc;
    for (let v = Math.max(0, Math.floor((p.y + PAD) * R - r)); v < Math.min(N, Math.ceil((p.y + PAD) * R + r)); v++) {
      for (let u = Math.max(0, Math.floor((p.x + PAD) * R - r)); u < Math.min(N, Math.ceil((p.x + PAD) * R + r)); u++) {
        const d = Math.hypot(G(u) - p.x, G(v) - p.y);
        const w = 1 - sstep(p.r0, p.r1, d);
        const i = v * N + u;
        if (w > 0) H[i] = H[i] * (1 - w) + hc * w;
      }
    }
  }

  // akkers, wegen en aangestampte aarde: in tegelruimte op een hulpcanvas
  const ov = document.createElement('canvas');
  ov.width = N; ov.height = N;
  const oc = ov.getContext('2d');
  oc.scale(R, R); oc.translate(PAD, PAD);
  // akkers: een lappendeken van percelen rond elke stad
  const CROPS = ['#c4a550', '#b7964a', '#cdb468', '#87994a', '#728a42', '#8d7048', '#7a5f3e', '#a3a55c', '#b3a058'];
  const fields = [];
  for (const p of places) {
    if (!p.town) continue;
    if ((++pk & 3) === 0) yield;
    const cell = 0.5;
    for (let j = -7; j < 7; j++) {
      for (let i = -7; i < 7; i++) {
        const cx = p.x + (i + 0.5) * cell; const cy = p.y + (j + 0.5) * cell;
        const d = Math.hypot(cx - p.x, cy - p.y);
        if (d < 1.75 || d > 3.2) continue;
        if (fbm(cx * 0.62 + p.id * 3.1, cy * 0.62, seed + 4, 2) + (hash2(p.id * 31 + i, j, seed + 4) - 0.5) * 0.12 < 0.47) continue; // in groepjes, niet als losse tegels
        const iu = Math.floor((cx + PAD) * R); const iv = Math.floor((cy + PAD) * R);
        if (iu < 0 || iv < 0 || iu >= N || iv >= N) continue;
        const e = E[iv * N + iu];
        if (e < 0.425 || e > 0.7) continue;
        if (places.some((q) => !q.town && Math.hypot(q.x - cx, q.y - cy) < 1.3)) continue;
        const w = cell * (0.92 + hash2(i, j, seed + p.id) * 0.06); const h = cell * (0.92 + hash2(j, i, seed + p.id) * 0.06);
        const col = CROPS[Math.floor(hash2(p.id + i * 3, j * 5, seed + 9) * CROPS.length)];
        const f = { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, col, along: hash2(i, j, seed + 7 + p.id) < 0.5 };
        fields.push(f);
        oc.fillStyle = col; oc.globalAlpha = 0.6;
        oc.fillRect(f.x0, f.y0, w, h);
        oc.globalAlpha = 1;
      }
    }
  }
  // wegen tussen steden (elk naar de twee dichtstbijzijnde)
  const pairs = new Set();
  const roads = [];
  for (const a of towns) {
    yield; // een weg zoeken (A*) kost wat
    const near = towns.filter((b) => b !== a).sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y)).slice(0, 2);
    for (const b of near) {
      const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
      if (pairs.has(key)) continue;
      pairs.add(key);
      const path = roadPath(tiles, size, a, b);
      if (path && path.length > 2) roads.push(chaikin(path, 3));
    }
  }
  oc.lineCap = 'round'; oc.lineJoin = 'round';
  for (const [w, col] of [[0.24, 'rgba(112,94,62,0.6)'], [0.14, 'rgba(158,134,92,0.9)']]) {
    oc.strokeStyle = col; oc.lineWidth = w;
    for (const r of roads) { oc.beginPath(); oc.moveTo(r[0][0], r[0][1]); for (const q of r.slice(1)) oc.lineTo(q[0], q[1]); oc.stroke(); }
  }
  for (const p of places) {
    const rr = p.town ? 1.0 : 0.62;
    const gr = oc.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr);
    const c = p.town ? '150,128,88' : '118,98,68';
    gr.addColorStop(0, `rgba(${c},0.92)`); gr.addColorStop(0.65, `rgba(${c},0.7)`); gr.addColorStop(1, `rgba(${c},0)`);
    oc.fillStyle = gr; oc.beginPath(); oc.arc(p.x, p.y, rr, 0, Math.PI * 2); oc.fill();
  }
  yield;
  const ovd = oc.getImageData(0, 0, N, N).data;

  // kleuren en licht per texel
  const CR = new Float32Array(N * N); const CG = new Float32Array(N * N); const CB = new Float32Array(N * N);
  const FW = new Float32Array(N * N); // hoeveel bos
  const RK = new Float32Array(N * N); // hoeveel rots (voor de fijne structuur)
  // streken: hoeveel telt de kleur van welk volk mee?
  const zones = towns.map((t) => ({ x: t.x + 0.5, y: t.y + 0.5, b: BIOME[S3.lookCiv(t.civ)], civ: S3.lookCiv(t.civ) })).filter((z) => z.b);
  const c = [0, 0, 0];
  const set = (k) => { c[0] = k[0]; c[1] = k[1]; c[2] = k[2]; };
  const mixc = (k, t) => { if (t <= 0) return; if (t > 1) t = 1; c[0] += (k[0] - c[0]) * t; c[1] += (k[1] - c[1]) * t; c[2] += (k[2] - c[2]) * t; };
  const hstep = TILE_PX / R; // afstand tussen texels in pixels
  for (let v = 0; v < N; v++) {
    if ((v & 7) === 7) yield;
    for (let u = 0; u < N; u++) {
      const i = v * N + u; const e = E[i]; const h = H[i];
      const gx = G(u); const gy = G(v);
      const fine = hash2(u, v, seed + 99) - 0.5;
      // helling
      const hl = H[v * N + Math.max(0, u - 1)]; const hr = H[v * N + Math.min(N - 1, u + 1)];
      const hu = H[Math.max(0, v - 1) * N + u]; const hd = H[Math.min(N - 1, v + 1) * N + u];
      const sx = (hr - hl) / (2 * hstep); const sy = (hd - hu) / (2 * hstep);
      const slope = Math.hypot(sx, sy);
      let shadeF = 1;
      if (e < SEA - 0.05) { set(K.sea); FW[i] = 0; } else {
        const n1 = fbm(gx / 3.2, gy / 3.2, seed + 90, 3); const n2 = fbm(gx * 1.1, gy * 1.1, seed + 91, 2);
        set(K.grassA); mixc(K.grassB, (n1 - 0.32) * 2.1);
        mixc(K.dry, sstep(0.6, 0.74, n2) * 0.55);
        mixc(K.lush, sstep(0.55, 0.7, 1 - n1) * 0.5);
        for (const z of zones) {
          const dd = Math.abs(gx - z.x) + Math.abs(gy - z.y) > 12 ? 9 : Math.hypot(gx - z.x, gy - z.y) + (n1 - 0.5) * 3.4 + (n2 - 0.5) * 1.4;
          const w = (1 - sstep(3.3, 6.6, dd)) * z.b[2];
          if (w > 0) { mixc(z.b[0], w); mixc(z.b[1], w * sstep(0.4, 0.7, n2) * 0.8); }
        }
        // bos
        const m = M[i];
        let fw = sstep(0.535, 0.575, m + (n2 - 0.5) * 0.04) * (1 - sstep(0.69, 0.74, e)) * sstep(0.41, 0.44, e);
        fw *= CLR[i];
        FW[i] = fw;
        mixc(K.forest, fw * 0.85); mixc(K.forestB, fw * n2 * 0.4);
        // heuvels en bergen
        mixc(K.hill, sstep(0.7, 0.76, e) * 0.85);
        mixc(K.hillB, sstep(0.74, 0.8, e) * n2 * 0.6);
        const rockT = Math.max(sstep(0.79, 0.85, e), sstep(0.55, 1.0, slope) * sstep(0.7, 0.78, e));
        if (rockT > 0) {
          const strata = 0.5 + 0.36 * Math.sin(h * 0.9 + fbm(gx * 0.9, gy * 0.9, seed + 92, 2) * 11) + (n2 - 0.5) * 0.5;
          const rc = [K.rockA[0] + (K.rockB[0] - K.rockA[0]) * strata, K.rockA[1] + (K.rockB[1] - K.rockA[1]) * strata, K.rockA[2] + (K.rockB[2] - K.rockA[2]) * strata];
          mixc(rc, rockT);
          RK[i] = rockT;
          mixc(K.rockC, rockT * sstep(0.9, 1.6, slope) * 0.6);
        }
        const snow = sstep(33, 38, h + (n2 - 0.5) * 16 - slope * 5) * (1 - sstep(1.3, 2.1, slope));
        mixc(K.snow, snow); RK[i] *= 1 - snow * 0.75;
        // strand
        const beach = 1 - sstep(0.4, 0.425, e + (n2 - 0.5) * 0.012);
        mixc(K.sand, beach);
        mixc(K.wet, (1 - sstep(SEA - 0.002, SEA + 0.012, e)) * 0.75);
        if (e < SEA) mixc(K.sea, sstep(0, 0.04, SEA - e));
        // akkers, wegen, aarde
        const oa = ovd[i * 4 + 3] / 255;
        if (oa > 0) mixc([ovd[i * 4], ovd[i * 4 + 1], ovd[i * 4 + 2]], oa * (1 - beach * 0.6));
        // fijne korrel
        const k2 = 1 + fine * 0.05 + (n2 - 0.5) * 0.06;
        c[0] *= k2; c[1] *= k2; c[2] *= k2;
        // licht: normaal uit de helling
        const nx = -sx * 1.25; const ny = -sy * 1.25; const nl = Math.hypot(nx, ny, 1);
        const dif = (nx * L[0] + ny * L[1] + L[2]) / nl;
        shadeF = Math.min(1.34, Math.max(0.42, 1 + (dif - L[2]) * 1.65));
        if (e < SEA) shadeF = 1;
        if (snow > 0.5) shadeF = 1 + (shadeF - 1) * 0.8;
      }
      // slagschaduw van heuvels en bergen
      if (maxH > h + 2) {
        const dx = -L[0] / Math.hypot(L[0], L[1]); const dy = -L[1] / Math.hypot(L[0], L[1]);
        let occ = 0;
        const steps = Math.ceil((maxH - h) / (SUN_TAN * hstep)) + 1;
        for (let s = 1; s <= steps; s++) {
          const uu = Math.round(u - dx * s * 1); const vv = Math.round(v - dy * s * 1);
          if (uu < 0 || vv < 0 || uu >= N || vv >= N) break;
          const over = H[vv * N + uu] - (h + s * hstep * SUN_TAN);
          if (over > occ) occ = over;
        }
        if (occ > 0) shadeF *= 1 - 0.36 * sstep(0, 4, occ);
      }
      // warm zonlicht, koele schaduw
      const lo = shadeF < 1 ? (1 - shadeF) : 0; const hi = shadeF > 1 ? shadeF - 1 : 0;
      CR[i] = c[0] * (shadeF + hi * 0.12); CG[i] = c[1] * (shadeF + lo * 0.05); CB[i] = c[2] * (shadeF + lo * (RK[i] > 0.3 ? 0.13 : 0.2) - hi * 0.2);
    }
  }
  const t1 = performance.now();

  // ---- weergave: kolom per kolom, van voor naar achter ----
  const span2 = size + 2 * PAD; const Y0 = PAD * WTH + TOP; // Y0: zoveel pixels boven het punt (0, 0) van de kaart
  const W = span2 * WTW; const HH = span2 * WTH + TOP + BOTTOM;
  const ow = Math.round(W * scale); const oh = Math.round(HH * scale);
  const cv = document.createElement('canvas');
  cv.width = ow; cv.height = oh;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(ow, oh);
  const buf = new Uint32Array(img.data.buffer);
  const D = details(); yield;
  const halfW = WTW / 2; const halfH = WTH / 2;
  const ds = 0.9 / (halfH * scale);
  const lim = N - 1.0001;
  let sr = 0; let sg = 0; let sb = 0; let sh = 0; let se = 0; let sk = 0;
  const sample = (gx, gy) => {
    let fu = (gx + PAD) * R - 0.5; let fv = (gy + PAD) * R - 0.5;
    fu = fu < 0 ? 0 : fu > lim ? lim : fu; fv = fv < 0 ? 0 : fv > lim ? lim : fv;
    const iu = fu | 0; const iv = fv | 0; const ax = fu - iu; const ay = fv - iv;
    const i00 = iv * N + iu; const i10 = i00 + 1; const i01 = i00 + N; const i11 = i01 + 1;
    const w00 = (1 - ax) * (1 - ay); const w10 = ax * (1 - ay); const w01 = (1 - ax) * ay; const w11 = ax * ay;
    sh = H[i00] * w00 + H[i10] * w10 + H[i01] * w01 + H[i11] * w11;
    se = E[i00] * w00 + E[i10] * w10 + E[i01] * w01 + E[i11] * w11;
    sk = RK[i00] * w00 + RK[i10] * w10 + RK[i01] * w01 + RK[i11] * w11;
    sr = CR[i00] * w00 + CR[i10] * w10 + CR[i01] * w01 + CR[i11] * w11;
    sg = CG[i00] * w00 + CG[i10] * w10 + CG[i01] * w01 + CG[i11] * w11;
    sb = CB[i00] * w00 + CB[i10] * w10 + CB[i01] * w01 + CB[i11] * w11;
  };
  const DK = 44; // fijne structuur: zoveel punten per tegel
  const pack = (r, g, b, a) => ((a > 255 ? 255 : a) << 24) | ((b > 255 ? 255 : b < 0 ? 0 : b) << 16) | ((g > 255 ? 255 : g < 0 ? 0 : g) << 8) | (r > 255 ? 255 : r < 0 ? 0 : r);
  // kleur van het punt dat sample() net las: water over de zeebodem, of land met zijn fijne structuur
  const pixel = (gx, gy) => {
    if (se < SEA) {
      const q = Math.min(256, ((SEA - se) / DMAX) * 256) | 0;
      const a = waterLUT[q * 4 + 3]; const r = waterLUT[q * 4]; const g = waterLUT[q * 4 + 1]; const b = waterLUT[q * 4 + 2];
      if (q > 76) return pack(r, g, b, a * 255); // dieper: de oceaan schijnt erdoor
      return pack(sr + (r - sr) * a, sg + (g - sg) * a, sb + (b - sb) * a, q < 60 ? 255 : 255 + (a * 255 - 255) * ((q - 60) / 16));
    }
    const tu = ((gx + PAD) * DK) & 255; const tv = (((gy + PAD) * DK) & 255) << 8;
    const g0 = D.grass[tv | tu]; let n = (g0 - 0.5) * 0.34 + (D.grass[tv | ((tu + 1) & 255)] - g0) * 1.1;
    if (sk > 0.02) { // rots: korte richels die het licht vangen
      const r0 = D.rock[tv | tu]; const r1 = D.rock[tv | ((tu + 2) & 255)];
      n = n * (1 - sk) + ((r1 - r0) * 2.6 + (r0 - 0.55) * 0.5) * sk;
    }
    return pack(sr * (1 + n), sg * (1 + n), sb * (1 + n * 0.85), 255);
  };
  for (let px = 0; px < ow; px++) {
    if ((px & 15) === 15) yield;
    const wx = (px + 0.5) / scale - W / 2;
    const cc = wx / halfW; // gx - gy
    const ac = Math.abs(cc);
    if (ac >= span2) continue;
    const smin = ac - 2 * PAD; const smax = 2 * (size + PAD) - ac;
    let ybuf = Math.min(oh, Math.floor((smax * halfH + Y0) * scale));
    for (let s = smax; s >= smin; s -= ds) {
      const gx = (s + cc) * 0.5; const gy = (s - cc) * 0.5;
      sample(gx, gy);
      const y = Math.floor((s * halfH - sh + Y0) * scale);
      if (y < ybuf) {
        const y0 = y < 0 ? 0 : y;
        const span = ybuf - y0;
        if (span === 1 || (se < SEA && sh < 0.05)) { const c0 = pixel(gx, gy); for (let yy = y0; yy < ybuf; yy++) buf[yy * ow + px] = c0; }
        else for (let yy = y0; yy < ybuf; yy++) { const g = (yy - y0) * 0.021; buf[yy * ow + px] = pixel(gx + g, gy + g); } // steile helling: de structuur loopt door
        ybuf = y0;
        if (ybuf <= 0) break;
      }
    }
  }
  // in stroken (met pauzes): één groot putImageData kost op een trage gsm ±150 ms aan één stuk
  const STRIPS = 160;
  for (let y = 0; y < oh; y += STRIPS) { yield; ctx.putImageData(img, 0, 0, 0, y, ow, Math.min(STRIPS, oh - y)); }
  const t2 = performance.now();

  // hoogte op een punt (pixels), voor steden, legers en bomen
  const hAt = (gx, gy) => {
    let fu = (gx + PAD) * R - 0.5; let fv = (gy + PAD) * R - 0.5;
    fu = fu < 0 ? 0 : fu > lim ? lim : fu; fv = fv < 0 ? 0 : fv > lim ? lim : fv;
    const iu = fu | 0; const iv = fv | 0; const ax = fu - iu; const ay = fv - iv;
    const i00 = iv * N + iu;
    return (H[i00] * (1 - ax) + H[i00 + 1] * ax) * (1 - ay) + (H[i00 + N] * (1 - ax) + H[i00 + N + 1] * ax) * ay;
  };
  const at = (gx, gy) => Math.min(N - 1, Math.max(0, Math.floor((gy + PAD) * R))) * N + Math.min(N - 1, Math.max(0, Math.floor((gx + PAD) * R)));
  const fwAt = (gx, gy) => {
    return FW[at(gx, gy)];
  };
  const eAt = (gx, gy) => {
    return E[at(gx, gy)];
  };
  const ovA = (gx, gy) => {
    return ovd[at(gx, gy) * 4 + 3] / 255;
  };
  // staat het punt achter een heuvel (vanuit de kijker)?
  const hidden = (gx, gy, h0) => {
    const s0 = gx + gy; const c0 = gx - gy;
    for (let s = s0 + 0.15; s < s0 + 2 * (maxH + 4) / WTH; s += 0.12) {
      const x = (s + c0) / 2; const y = (s - c0) / 2;
      if (x >= size + PAD || y >= size + PAD) break;
      if (hAt(x, y) - (s - s0) * halfH > h0 + 1.5) return true;
    }
    return false;
  };

  // ---- versiering: akkers, wegen, bossen, losse bomen, rotsen ----
  ctx.setTransform(scale, 0, 0, scale, (W / 2) * scale, Y0 * scale);
  const tg = performance.now();
  const proj = (gx, gy) => { const h = hAt(gx, gy); return [(gx - gy) * halfW, (gx + gy) * halfH - h]; };
  let fi = 0;
  for (const f of fields) {
    if ((++fi & 7) === 0) yield;
    if (hidden((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, hAt((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2))) continue;
    const c00 = proj(f.x0, f.y0); const c10 = proj(f.x1, f.y0); const c11 = proj(f.x1, f.y1); const c01 = proj(f.x0, f.y1);
    ctx.beginPath(); ctx.moveTo(...c00); ctx.lineTo(...c10); ctx.lineTo(...c11); ctx.lineTo(...c01); ctx.closePath();
    const g = ctx.createLinearGradient(c00[0], c00[1], c11[0], c11[1]);
    g.addColorStop(0, A.shade(f.col, 0.06)); g.addColorStop(1, A.shade(f.col, -0.1));
    ctx.globalAlpha = 0.8; ctx.fillStyle = g; ctx.fill(); ctx.globalAlpha = 1;
    // voren
    ctx.save(); ctx.clip();
    ctx.strokeStyle = A.shade(f.col, -0.2); ctx.lineWidth = 0.45;
    ctx.beginPath();
    const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let t = 0.08; t < 1; t += 0.11) {
      const a1 = f.along ? lerp(c00, c01, t) : lerp(c00, c10, t);
      const b1 = f.along ? lerp(c10, c11, t) : lerp(c01, c11, t);
      ctx.moveTo(...a1); ctx.lineTo(...b1);
    }
    ctx.stroke();
    ctx.restore();
    // haag
    ctx.strokeStyle = 'rgba(52,72,30,0.6)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(...c00); ctx.lineTo(...c10); ctx.lineTo(...c11); ctx.lineTo(...c01); ctx.closePath(); ctx.stroke();
  }
  // wegen: scherp getekend op het reliëf, niet achter heuvels
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const r of roads) {
    yield;
    const runs = [];
    let cur = null;
    for (const [gx, gy] of r) {
      const h = hAt(gx, gy);
      if (h > 3 && hidden(gx, gy, h)) { cur = null; continue; }
      if (!cur) { cur = []; runs.push(cur); }
      cur.push(proj(gx, gy));
    }
    for (const [w, col] of [[4, 'rgba(70,58,36,0.4)'], [2.6, '#a08a62'], [1.7, '#b6a078'], [0.5, 'rgba(96,78,48,0.35)']]) {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      for (const run of runs) {
        if (run.length < 2) continue;
        ctx.beginPath(); ctx.moveTo(...run[0]); for (const q of run.slice(1)) ctx.lineTo(...q); ctx.stroke();
      }
    }
  }
  ctx.lineCap = 'butt';
  const tf = performance.now();
  const deco = [];
  const sp = 0.3;
  const kinds = new Set();
  for (let gy = sp / 2 - 3; gy < size + 3; gy += sp) {
    yield;
    for (let gx = sp / 2 - 3; gx < size + 3; gx += sp) {
      const k1 = Math.floor(gx / sp); const k2 = Math.floor(gy / sp);
      const jx = gx + (hash2(k1, k2, seed + 61) - 0.5) * sp * 0.9;
      const jy = gy + (hash2(k1, k2, seed + 62) - 0.5) * sp * 0.9;
      const e = eAt(jx, jy);
      if (e < SEA + 0.02) continue;
      if (CLR[at(jx, jy)] < 0.02) continue;
      // bomen van het volk in de streek rond zijn stad
      let own = null; let nd = 5.4 + (hash2(k1, k2, seed + 69) - 0.5) * 3;
      for (const z of zones) { const q = Math.hypot(jx - z.x, jy - z.y); if (q < nd) { nd = q; own = NAT.CIV_TREES[z.civ] || null; } }
      const LF = own ? own.leafy : NAT.LEAFY; const CO = own ? own.conifer : NAT.CONIFERS; const AU = own ? own.autumn : NAT.AUTUMN;
      if (ovA(jx, jy) > 0.25) continue;
      const r = hash2(k1, k2, seed + 63);
      const fw = fwAt(jx, jy);
      const h = hAt(jx, jy);
      if (r < fw * 0.92) {
        const conif = hash2(k1, k2, seed + 64) < 0.3 + (e - 0.5) * 2;
        const list = conif ? CO : hash2(k1, k2, seed + 66) < 0.05 ? AU : LF;
        deco.push({ gx: jx, gy: jy, h, kind: 'tree', spr: list[Math.floor(hash2(k1, k2, seed + 65) * list.length)], s: 0.36 + hash2(k2, k1, seed + 67) * 0.14 });
      } else if (e > 0.43 && e < 0.7 && r < 0.012) {
        deco.push({ gx: jx, gy: jy, h, kind: 'tree', spr: LF[Math.floor(hash2(k1, k2, seed + 65) * LF.length)], s: 0.4 + hash2(k2, k1, seed + 67) * 0.12 });
      } else if (e > 0.43 && e < 0.7 && r < 0.03) {
        deco.push({ gx: jx, gy: jy, h, kind: 'bush', s: 0.45 + r * 10 });
      } else if (e >= 0.72 && e < 0.86 && r < 0.09 && h < 34) {
        deco.push({ gx: jx, gy: jy, h, kind: 'tree', spr: CO[Math.floor(hash2(k1, k2, seed + 65) * CO.length)], s: 0.3 + hash2(k2, k1, seed + 67) * 0.12 });
      } else if (e >= 0.72 && r < 0.13) {
        deco.push({ gx: jx, gy: jy, h, kind: 'rock', s: 0.35 + hash2(k2, k1, seed + 68) * 0.4 });
      } else if (e < 0.415 && r < 0.03) {
        deco.push({ gx: jx, gy: jy, h, kind: 'rock', s: 0.3 + r * 6 });
      }
    }
  }
  deco.sort((a, b) => a.gx + a.gy - (b.gx + b.gy));
  yield;
  for (const d of deco) if (d.kind === 'tree') kinds.add(d.spr);
  const TS = trees(); const T3 = []; let missing = false;
  for (const k of kinds) { yield; T3[k] = tree3small(k); if (!T3[k]) missing = true; }
  yield;
  const vis = [];
  for (let k = 0; k < deco.length; k++) {
    if ((k & 255) === 255) yield;
    const d = deco[k];
    if (!(d.h > 3 && hidden(d.gx, d.gy, d.h))) vis.push(d);
  }
  yield;
  // eerst alle schaduwen van de bomen in één keer, dan de bomen van achter naar voor
  ctx.fillStyle = 'rgba(14,24,16,0.28)';
  ctx.beginPath();
  for (const d of vis) {
    if (d.kind !== 'tree') continue;
    const x = (d.gx - d.gy) * halfW + 5 * d.s; const y = (d.gx + d.gy) * halfH - d.h + 1;
    ctx.moveTo(x + 13 * d.s, y); ctx.ellipse(x, y, 13 * d.s, 4.5 * d.s, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  let di = 0;
  for (const d of vis) {
    if ((++di & 127) === 0) yield;
    const x = (d.gx - d.gy) * halfW; const y = (d.gx + d.gy) * halfH - d.h;
    if (d.kind === 'tree') {
      const spr = T3[d.spr] || TS[d.spr];
      ctx.drawImage(spr.small, x - spr.ax * d.s, y - spr.ay * d.s, spr.w * d.s, spr.h * d.s);
    } else if (d.kind === 'bush') A.bush(ctx, x, y, d.s);
    else A.rock(ctx, x, y, d.s);
  }
  const tt = performance.now();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // ---- voor de animatie: golven die naar de kust rollen ----
  // dieptelijnen (marching squares) als vloeiende paden, per blok van 8 x 8 tegels (enkel wat in beeld is, wordt getekend)
  const waves = [];
  const LV = [0.016, 0.034, 0.058, 0.09].map((q) => SEA - q); const CH = 8 * R;
  for (let bv = 0; bv < N - 1; bv += CH) {
    for (let bu = 0; bu < N - 1; bu += CH) {
      yield;
      const paths = LV.map(() => null); let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      for (let v = bv; v < Math.min(N - 1, bv + CH); v++) {
        for (let u = bu; u < Math.min(N - 1, bu + CH); u++) {
          const i = v * N + u; const a = E[i]; const b = E[i + 1]; const c2 = E[i + N + 1]; const d = E[i + N];
          const lo = Math.min(a, b, c2, d); const hi = Math.max(a, b, c2, d);
          if (hi < LV[3] || lo > LV[0]) continue;
          for (let q = 0; q < LV.length; q++) {
            const z = LV[q];
            if (lo > z || hi < z) continue;
            if (hash2(u >> 1, (v >> 1) + q * 977, seed + 152) < 0.14) continue; // onderbroken lijnen: natuurlijker
            const P = [];
            if ((a > z) !== (b > z)) P.push(u + (z - a) / (b - a), v);
            if ((b > z) !== (c2 > z)) P.push(u + 1, v + (z - b) / (c2 - b));
            if ((d > z) !== (c2 > z)) P.push(u + (z - d) / (c2 - d), v + 1);
            if ((a > z) !== (d > z)) P.push(u, v + (z - a) / (d - a));
            if (P.length < 4) continue;
            const X0 = (P[0] - P[1]) / R * halfW; const Q0 = (((P[0] + P[1] + 1) / R) - 2 * PAD) * halfH; const X1 = (P[2] - P[3]) / R * halfW; const Q1 = (((P[2] + P[3] + 1) / R) - 2 * PAD) * halfH;
            const path = paths[q] || (paths[q] = new Path2D());
            path.moveTo(X0, Q0); path.lineTo(X1, Q1);
            x0 = Math.min(x0, X0, X1); x1 = Math.max(x1, X0, X1); y0 = Math.min(y0, Q0, Q1); y1 = Math.max(y1, Q0, Q1);
          }
        }
      }
      if (x1 > x0) waves.push({ paths, x0, y0, x1, y1, p: Math.sin(bu / CH * 0.9) * 0.16 + Math.cos(bv / CH * 0.8) * 0.16 });
    }
  }
  const t3 = performance.now();
  return { cv, W, H: HH, ox: -W / 2, oy: -Y0, hAt, eAt, waves, kinds: [...kinds], missing, ms: [t1 - t0, t2 - t1, tg - t2, tf - tg, tt - tf, t3 - tt].map(Math.round) };
}
