// Procedurele wereldkaart. Volledig bepaald door de "seed", zodat de server
// niets van het terrein hoeft op te slaan: de browser genereert dezelfde kaart.
import { MAX_TEAMS, CAMP } from './rules.js';

export const T = { DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, FOREST: 4, HILL: 5, MOUNTAIN: 6 };
export const T_NAMES = ['Diepe zee', 'Ondiep water', 'Strand', 'Grasland', 'Bos', 'Heuvels', 'Bergen'];

export function mulberry32(a) {
  return function rnd() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smooth(t) { return t * t * (3 - 2 * t); }

function valueNoise(x, y, seed) {
  const xi = Math.floor(x); const yi = Math.floor(y);
  const xf = smooth(x - xi); const yf = smooth(y - yi);
  const a = hash2(xi, yi, seed); const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed); const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}

export function fbm(x, y, seed, oct) {
  let v = 0; let amp = 0.5; let f = 1; let norm = 0;
  for (let i = 0; i < oct; i++) {
    v += amp * valueNoise(x * f, y * f, seed + i * 101);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return v / norm;
}

// hoogte (e) en vochtigheid (m) op een willekeurig punt; (x, y) = midden van tegel (x, y).
// generateTerrain gebruikt precies dezelfde berekening, de kaart tekent er een vloeiend landschap mee.
export function fieldAt(seed, size, regions, x, y) {
  const dx = (x / (size - 1) - 0.5) * 2;
  const dy = (y / (size - 1) - 0.5) * 2;
  const d = Math.sqrt(dx * dx + dy * dy) / Math.SQRT2; // 0 midden .. 1 hoek
  const edge = Math.max(Math.abs(dx), Math.abs(dy));
  let e = 0.58 + (fbm(x / 8, y / 8, seed, 4) - 0.5) * 1.1;
  e -= Math.pow(Math.max(0, edge - 0.68) / 0.32, 2) * 0.45;
  // een kronkelende bergrug geeft het midden van de kaart karakter
  const ridge = 1 - Math.abs(fbm(x / 9 + 50, y / 9 + 50, seed + 3, 3) - 0.5) * 2;
  e += Math.max(0, ridge - 0.76) * 1.7 * (1 - d * 0.6);
  let m = fbm(x / 6 + 200, y / 6 + 200, seed + 17, 3);
  // startgebieden van teams zijn altijd vruchtbaar en vlak
  let near = Infinity;
  for (const r of regions) near = Math.min(near, Math.hypot(r.x - x, r.y - y));
  if (near < 7) {
    const k = 1 - near / 7;
    e = e + (0.56 - e) * Math.min(1, k * 1.6);
    m -= k * 0.25;
  }
  return [e, m];
}

export function terrainType(e, m) {
  if (e < 0.3) return T.DEEP;
  if (e < 0.37) return T.SHALLOW;
  if (e < 0.41) return T.SAND;
  if (e > 0.82) return T.MOUNTAIN;
  if (e > 0.73) return T.HILL;
  if (m > 0.55) return T.FOREST;
  return T.GRASS;
}

export function teamRegions(seed, size) {
  const regions = [];
  for (let i = 0; i < MAX_TEAMS; i++) regions.push(teamRegion(seed, size, i));
  return regions;
}

export function generateTerrain(seed, size) {
  const tiles = new Uint8Array(size * size);
  const elev = new Float32Array(size * size);
  const regions = teamRegions(seed, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [e, m] = fieldAt(seed, size, regions, x, y);
      tiles[y * size + x] = terrainType(e, m);
      elev[y * size + x] = e;
    }
  }
  return { size, tiles, elev };
}

// Hetzelfde terrein, tegel per tegel uitgerekend (en onthouden) zodra iemand ernaar kijkt. Voor de server: de hele kaart kost in een pas
// gestarte server meer dan de helft van de ±10 ms per verzoek, terwijl een plek zoeken maar enkele tegels bekijkt.
export function lazyTerrain(seed, size) {
  const regions = teamRegions(seed, size); const seen = new Map();
  return {
    size,
    at(x, y) {
      const k = y * size + x; let t = seen.get(k);
      if (t === undefined) { const [e, m] = fieldAt(seed, size, regions, x, y); t = terrainType(e, m); seen.set(k, t); }
      return t;
    },
  };
}
// de soort tegel, uit een volledige kaart (generateTerrain) of een luie (lazyTerrain)
export const typeAt = (terrain, x, y) => (terrain.at ? terrain.at(x, y) : terrain.tiles[y * terrain.size + x]);

export const isLand = (t) => t >= T.SAND && t <= T.HILL;
export const isBuildable = (t) => t === T.GRASS || t === T.FOREST || t === T.SAND || t === T.HILL;

// Volgorde waarin teamgebieden worden uitgedeeld, zodat teams ver uit elkaar starten.
const SLOT_ORDER = [0, 4, 2, 6, 1, 5, 3, 7];

export function teamRegion(seed, size, slot) {
  const rot = hash2(7, 7, seed) * Math.PI * 2;
  const a = rot + (SLOT_ORDER[slot % MAX_TEAMS] / MAX_TEAMS) * Math.PI * 2;
  const R = size * 0.31;
  return { x: size / 2 + Math.cos(a) * R, y: size / 2 + Math.sin(a) * R };
}

// Twee vaste clans (seizoen 4): alle steden liggen op één cirkel rond het midden, elke clan op haar eigen helft. side = 0 of 1,
// n = zoveel plaatsen per clan. Bij 4 per clan zijn dat de 8 startgebieden hierboven, iets naar het midden van de eigen helft
// geschoven (SEAT_PULL): clanleden wonen zo dichter bij elkaar dan bij de vijand. De binnenste plaatsen eerst.
const SEAT_PULL = 0.87;
const sideAngle = (seed, side) => hash2(7, 7, seed) * Math.PI * 2 + ((MAX_TEAMS / 2 - 1) / MAX_TEAMS) * Math.PI + (side ? Math.PI : 0);
export function clanSeats(seed, size, side, n = 4) {
  const mid = sideAngle(seed, side);
  const R = size * 0.31;
  const out = [];
  for (let i = 0; i < n; i++) out.push(((i + 0.5) / n - 0.5) * Math.PI * SEAT_PULL);
  out.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  return out.map((o) => ({ x: size / 2 + Math.cos(mid + o) * R, y: size / 2 + Math.sin(mid + o) * R }));
}
// in welke helft (0 of 1) ligt dit punt, bij twee vaste clans
export function clanSide(seed, size, x, y) {
  const a = sideAngle(seed, 0);
  return (x - size / 2) * Math.cos(a) + (y - size / 2) * Math.sin(a) >= 0 ? 0 : 1;
}

// De weg van de Koninklijke Karavaan (clanuitdagingen): dwars over de kaart door het midden, precies over de grens tussen twee vaste
// clans (even ver voor beide); zonder vaste clans in een richting die per ronde n verschilt. Begin en einde op land; de rijrichting
// wisselt per ronde. Geeft { from, to } (tegels).
export function borderRoute(seed, terrain, n, clans) {
  const { size } = terrain;
  const a = (clans ? sideAngle(seed, 0) : hash2(11, n, seed) * Math.PI) + Math.PI / 2;
  const end = (dir) => {
    for (let r = size; r > 4; r -= 0.5) {
      const x = Math.round(size / 2 + Math.cos(a) * r * dir); const y = Math.round(size / 2 + Math.sin(a) * r * dir);
      if (x < 1 || y < 1 || x >= size - 1 || y >= size - 1 || !isBuildable(typeAt(terrain, x, y))) continue;
      return { x, y };
    }
    return { x: Math.round(size / 2 + 5 * dir), y: Math.round(size / 2) };
  };
  const p = end(1); const q = end(-1);
  return hash2(13, n, seed) < 0.5 ? { from: p, to: q } : { from: q, to: p };
}

// zoek in een spiraal de dichtstbijzijnde geldige plek
export function findSpot(terrain, cx, cy, taken, minDist) {
  const { size } = terrain;
  for (let r = 0; r < size; r++) {
    let best = null;
    let bestD = Infinity;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (x < 2 || y < 2 || x >= size - 2 || y >= size - 2) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (d > r || d < r - 1.5) continue;
        if (d >= bestD || taken.some((p) => Math.hypot(p.x - x, p.y - y) < (p.d || minDist))) continue;
        if (!isBuildable(typeAt(terrain, x, y))) continue;
        bestD = d; best = { x, y };
      }
    }
    if (best) return best;
  }
  return null;
}

// Zoals findSpot, maar eerlijk voor twee kanten (sides = twee lijsten met steden): van de vrije plekken die hooguit `slack` tegels
// verder van (cx, cy) liggen dan de dichtste, die waar de gemiddelde afstand tot beide kanten het minst verschilt.
export function evenSpot(terrain, cx, cy, taken, minDist, sides, slack = 1.5) {
  const near = findSpot(terrain, cx, cy, taken, minDist);
  if (!near || sides.length !== 2) return near;
  const { size } = terrain; const R = Math.hypot(near.x - cx, near.y - cy) + slack;
  const far = (list, x, y) => list.reduce((a, p) => a + Math.hypot(p.x - x, p.y - y), 0) / list.length;
  let best = near; let bestD = Infinity;
  for (let y = Math.max(2, Math.floor(cy - R)); y <= Math.min(size - 3, Math.ceil(cy + R)); y++) {
    for (let x = Math.max(2, Math.floor(cx - R)); x <= Math.min(size - 3, Math.ceil(cx + R)); x++) {
      if (Math.hypot(x - cx, y - cy) > R || !isBuildable(typeAt(terrain, x, y))) continue;
      if (taken.some((p) => Math.hypot(p.x - x, p.y - y) < (p.d || minDist))) continue;
      const d = Math.abs(far(sides[0], x, y) - far(sides[1], x, y));
      if (d < bestD - 1e-9) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

export function generateCamps(seed, size, terrain, extra) {
  const rnd = mulberry32(seed ^ 0x5eed);
  const regions = [];
  for (let s = 0; s < MAX_TEAMS; s++) regions.push(teamRegion(seed, size, s));
  const camps = [];
  const ok = (x, y) => x >= 2 && y >= 2 && x < size - 2 && y < size - 2
    && isBuildable(terrain.tiles[y * size + x])
    && !regions.some((p) => Math.hypot(p.x - x, p.y - y) < 6)
    && !camps.some((p) => Math.hypot(p.x - x, p.y - y) < 4);
  const place = (cx, cy, rMin, rMax, level) => {
    for (let i = 0; i < 300; i++) {
      const a = rnd() * Math.PI * 2;
      const r = rMin + rnd() * (rMax - rMin);
      const x = Math.round(cx + Math.cos(a) * r);
      const y = Math.round(cy + Math.sin(a) * r);
      if (ok(x, y)) { camps.push({ x, y, level }); return true; }
    }
    return false;
  };
  // rond elk startgebied: twee zwakke kampen en één iets sterker kamp
  for (const r of regions) {
    place(r.x, r.y, 6.5, 9, 1);
    place(r.x, r.y, 6.5, 9.5, 1);
    place(r.x, r.y, 9, 12, 2);
  }
  // de rest: hoe dichter bij het midden, hoe gevaarlijker
  let tries = 0;
  let added = 0;
  while (added < extra && tries < 4000) {
    tries++;
    const x = 2 + Math.floor(rnd() * (size - 4));
    const y = 2 + Math.floor(rnd() * (size - 4));
    if (!ok(x, y)) continue;
    const near = Math.min(...regions.map((p) => Math.hypot(p.x - x, p.y - y)));
    if (near < 10) continue;
    const r = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
    const level = r < 0.2 ? 5 : r < 0.36 ? 4 : 3;
    camps.push({ x, y, level });
    added++;
  }
  return camps;
}

// Waar slaan nieuwe rovers hun tenten op (nadat een kamp verslagen werd)? Een willekeurige plek op land, niet te dicht bij
// steden, andere kampen, de heuvelstad en een bouwwerk of veld van een clanuitdaging (in camps, met d = afstand). Zwakke kampen (niveau 1-2) komen bij een van de zwakste steden (rovers zoeken
// zwakke prooien: zo hebben nieuwe spelers altijd iets om te plunderen), sterke ver van de steden: hoe sterker, hoe dichter
// bij het midden. Lukt dat niet, dan eender waar het mag. towns: [{ x, y, score }], camps/hills: [{ x, y }], rnd() in [0, 1).
export function campSpot({ terrain, size, level, towns, camps, hills = [], rnd = Math.random }) {
  const half = size / 2;
  const free = (x, y) => !towns.some((p) => Math.hypot(p.x - x, p.y - y) < CAMP.minTown)
    && !camps.some((p) => Math.hypot(p.x - x, p.y - y) < (p.d || CAMP.minCamp))
    && !hills.some((p) => Math.hypot(p.x - x, p.y - y) < CAMP.minHill)
    && isBuildable(typeAt(terrain, x, y));
  const nearest = (x, y) => towns.reduce((m, p) => Math.min(m, Math.hypot(p.x - x, p.y - y)), Infinity);
  let zone;
  if (CAMP.near[level] && towns.length) {
    // de zwakste helft van de steden (minstens één)
    const weak = [...towns].sort((a, b) => (a.score || 0) - (b.score || 0)).slice(0, Math.max(1, Math.ceil(towns.length / 2)));
    const [lo, hi] = CAMP.near[level];
    zone = (x, y) => weak.some((p) => { const d = Math.hypot(p.x - x, p.y - y); return d >= lo && d <= hi; });
  } else {
    const c = CAMP.center[level] ?? 1;
    zone = (x, y) => nearest(x, y) >= CAMP.farTown && Math.hypot(x - half, y - half) <= c * half;
  }
  return pickTile(size, (x, y) => zone(x, y) && free(x, y), rnd) || pickTile(size, free, rnd);
}

// een willekeurige tegel (niet aan de rand) waarvoor ok(x, y) klopt, of null: telkens een andere tegel prikken tot er een past. Elke
// geschikte tegel heeft evenveel kans, zonder ze eerst allemaal na te kijken.
function pickTile(size, ok, rnd) {
  const w = size - 4; const left = Array.from({ length: w * w }, (_, i) => i);
  for (let n = left.length; n > 0; n--) {
    const k = Math.min(n - 1, Math.floor(rnd() * n)); const q = left[k]; left[k] = left[n - 1];
    const x = 2 + (q % w); const y = 2 + Math.floor(q / w);
    if (ok(x, y)) return { x, y };
  }
  return null;
}
