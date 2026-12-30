// Het eigen gebied rond een stad: bosrand, wildernis, vijver, wilde bronnen, everzwijnen en een barbarenkamp.
// Volledig bepaald door een zaadgetal (het stadsnummer), zodat server en browser exact hetzelfde zien.
// Coördinaten zijn dezelfde tegels als de stad: het basisbouwvierkant is [0, TOWN_GRID).
import { TOWN_GRID } from './rules.js';
import { hash2, fbm, mulberry32 } from './worldgen.js';

export const T_R = 17; // zoveel tegels wildernis rond het basisvierkant
export const T_MIN = -T_R;
export const T_MAX = TOWN_GRID + T_R;
export const T_W = TOWN_GRID + 2 * T_R;
export const MAX_RING = 3; // in het laatste tijdperk is het bouwvierkant 3 ringen groter
export const ringForAge = (a) => Math.max(0, Math.min(MAX_RING, a - 1));

export const TILE = { GRASS: 0, FOREST: 1, WATER: 2, SAND: 3 };

// hoeveel ringen ligt tegel (i, j) buiten het basisvierkant (0 = erin)
export function ringOf(i, j) {
  const N = TOWN_GRID;
  return Math.max(-i, i - N + 1, -j, j - N + 1, 0);
}

export const inTerr = (i, j) => i >= T_MIN && j >= T_MIN && i < T_MAX && j < T_MAX;
export const tileIndex = (i, j) => (j - T_MIN) * T_W + (i - T_MIN);
export const tileOf = (idx) => ({ i: (idx % T_W) + T_MIN, j: Math.floor(idx / T_W) + T_MIN });

const cache = new Map();

// Het gebied van een stad. De server heeft ±10 ms rekentijd per verzoek (gratis plan) en begint vaak met een lege cache: alle tegels en
// bomen samen kosten er daar al meer. Daarom wordt dat deel (`tiles`, `trees`) pas uitgerekend als iemand het vraagt. Bronnen, wild en
// het kamp zijn er altijd meteen, en voor één of enkele tegels is er tileAt(terr, i, j): exact dezelfde uitkomst, zonder de rest.
export function territory(seed) {
  let t = cache.get(seed);
  if (t) return t;
  const N = TOWN_GRID;
  const mid = N / 2;
  const rnd = mulberry32(seed * 7919 + 13);

  // vaste plekjes net buiten het grootste bouwvierkant: vijver, grondstofplekken en weide
  const spots = [[-6.6, 3.4], [3.4, -6.6], [N + 6.6, 3.4], [3.4, N + 6.6]];
  const pondSpot = spots[Math.floor(hash2(1, 2, seed) * spots.length)];
  const pond = { x: pondSpot[0], y: pondSpot[1], r: 2.4 };
  const rest = spots.filter((s) => s !== pondSpot);
  const near = {
    stone: { x: rest[0][0], y: rest[0][1] },
    gold: { x: rest[1][0], y: rest[1][1] },
    food: { x: rest[2][0], y: rest[2][1] },
  };
  const pasture = { x: N + 5.8, y: N - 2.4 };

  // wilde dingen in de wildernis
  const taken = [{ x: pond.x, y: pond.y, r: 4 }, { x: pasture.x, y: pasture.y, r: 3.5 },
    ...Object.values(near).map((p) => ({ x: p.x, y: p.y, r: 3 }))];
  const road = (x, y) => Math.abs(x - mid) < 1.2 || Math.abs(y - mid) < 1.2;
  // een meer (enkel ver van de stad): per tegel één keer berekend, en enkel als iemand ernaar vraagt (0 = nog niet, 1 = nee, 2 = ja)
  const lakeArr = new Uint8Array(T_W * T_W);
  const lake = (i, j) => {
    if (!inTerr(i, j)) return false;
    const idx = tileIndex(i, j);
    if (!lakeArr[idx]) lakeArr[idx] = ringOf(i, j) > 9 && fbm(i / 6 + 80, j / 6 + 80, seed + 9, 2) > 0.71 ? 2 : 1;
    return lakeArr[idx] === 2;
  };
  function place(rMin, rMax, space) {
    for (let k = 0; k < 400; k++) {
      const x = T_MIN + 2 + rnd() * (T_W - 4);
      const y = T_MIN + 2 + rnd() * (T_W - 4);
      const r = ringOf(Math.floor(x), Math.floor(y));
      if (r < rMin || r > rMax || road(x, y) || lake(Math.floor(x), Math.floor(y))) continue;
      // eerst een goedkope test met het vierkant eromheen (hypot >= |dx|): zelfde uitkomst, veel sneller
      if (taken.some((p) => { const r = Math.max(p.r, space); return Math.abs(p.x - x) < r && Math.abs(p.y - y) < r && Math.hypot(p.x - x, p.y - y) < r; })) continue;
      const pos = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
      taken.push({ ...pos, r: space });
      return pos;
    }
    return null;
  }
  const camp = place(11, 15, 5);
  const deposits = [];
  for (const kind of ['gold', 'stone', 'wood', 'food', 'gold', 'stone', 'wood', 'food', 'food']) {
    const p = place(7, 16, 3.5);
    if (p) deposits.push({ id: deposits.length + 1, kind, ...p });
  }
  const boars = [];
  for (let k = 0; k < 6; k++) {
    const p = place(8, 16, 3);
    if (p) boars.push({ id: k + 1, ...p });
  }

  // tegels: water, zand, bos, gras
  const clearOf = [...deposits.map((d) => ({ x: d.x, y: d.y, r: d.kind === 'wood' ? 1.6 : 1.5 })),
    ...boars.map((b) => ({ x: b.x, y: b.y, r: 1.2 })), ...(camp ? [{ x: camp.x, y: camp.y, r: 2.8 }] : [])];
  // Snelheid (server: ±10 ms CPU per verzoek): Math.hypot is traag, dus eerst een test met het vierkant eromheen
  // (hypot(dx, dy) >= max(|dx|, |dy|)). De uitkomst is exact dezelfde als vroeger.
  const nearList = Object.values(near);
  const within = (dx, dy, r) => dx < r && dx > -r && dy < r && dy > -r && Math.hypot(dx, dy) < r;
  const kind = (i, j) => {
    const cx = i + 0.5; const cy = j + 0.5;
    const ring = ringOf(i, j);
    const pdx = cx - pond.x; const pdy = (cy - pond.y) / 0.8;
    const nearPond = within(pdx, pdy, pond.r + 0.9); // binnen de vijver of zijn oever
    if (nearPond && Math.hypot(pdx, pdy) < pond.r) return TILE.WATER;
    if (lake(i, j)) return TILE.WATER;
    if (lake(i + 1, j) || lake(i - 1, j) || lake(i, j + 1) || lake(i, j - 1)) return TILE.SAND;
    if (ring === 0 || road(cx, cy)) return TILE.GRASS;
    if (nearPond) return TILE.GRASS;
    if (within(cx - pasture.x, cy - pasture.y, 2.6)) return TILE.GRASS;
    if (nearList.some((p) => within(cx - p.x, cy - p.y, 2))) return TILE.GRASS;
    if (clearOf.some((p) => within(cx - p.x, cy - p.y, p.r))) return TILE.GRASS;
    const n = Math.fround(fbm(i / 6 + 30, j / 6 + 30, seed + 5, 2));
    let p;
    if (ring <= 8) p = Math.min(0.9, 0.2 + ring * 0.12) * (0.55 + 0.45 * n * 1.4);
    else p = n > 0.56 ? 0.88 : n > 0.47 ? 0.3 : 0.05;
    return hash2(i, j, seed + 77) < p ? TILE.FOREST : TILE.GRASS;
  };
  // enkel de vraag 'is het water?' (vijver of meer), zonder bos en de rest
  const wet = (i, j) => {
    const pdx = i + 0.5 - pond.x; const pdy = (j + 0.5 - pond.y) / 0.8;
    return (within(pdx, pdy, pond.r + 0.9) && Math.hypot(pdx, pdy) < pond.r) || lake(i, j);
  };
  let land = null;
  const all = () => {
    if (land) return land;
    const tiles = new Uint8Array(T_W * T_W);
    const trees = [];
    for (let j = T_MIN; j < T_MAX; j++) {
      for (let i = T_MIN; i < T_MAX; i++) {
        const idx = tileIndex(i, j);
        tiles[idx] = kind(i, j);
        if (tiles[idx] !== TILE.FOREST) continue;
        const ox = (hash2(i, j, seed + 5) - 0.5) * 0.5; const oy = (hash2(i, j, seed + 6) - 0.5) * 0.5;
        const conif = hash2(Math.floor(i / 4), Math.floor(j / 4), seed + 8) < 0.45;
        trees.push({ idx, i, j, gx: i + 0.5 + ox, gy: j + 0.5 + oy, v: (conif ? 0 : 4) + Math.floor(hash2(i, j, seed + 9) * 4) });
      }
    }
    land = { tiles, trees };
    return land;
  };
  t = {
    seed, pond, near, pasture, camp, deposits, boars,
    get tiles() { return all().tiles; },
    get trees() { return all().trees; },
    get painted() { return !!land; }, // is het zware deel al uitgerekend? (tests/cputime.test.js)
    at: (i, j) => (land ? land.tiles[tileIndex(i, j)] : kind(i, j)),
    wet,
  };
  cache.set(seed, t);
  return t;
}

// wat ligt er op tegel (i, j) van het gebied (TILE)? Rekent enkel die tegel uit; ga je over het hele gebied, gebruik dan `tiles`.
export const tileAt = (terr, i, j) => terr.at(i, j);
export const waterAt = (terr, i, j) => terr.wet(i, j); // is het water? (nog goedkoper dan tileAt)

// ---------- ontdekte tegels (oorlogsmist) als compacte bitset ----------

const BYTES = Math.ceil((T_W * T_W) / 8);

export function exDecode(str) {
  const b = new Uint8Array(BYTES);
  if (str) {
    const bin = atob(str);
    for (let i = 0; i < Math.min(BYTES, bin.length); i++) b[i] = bin.charCodeAt(i);
  }
  return b;
}

export function exEncode(b) {
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}

export function exHas(b, i, j) {
  if (!inTerr(i, j)) return false;
  const k = tileIndex(i, j);
  return ((b[k >> 3] >> (k & 7)) & 1) === 1;
}

export function revealCircle(b, x, y, r) { revealSegment(b, x, y, x, y, r); }

// Alles binnen r van de weg van (x0, y0) naar (x1, y1), gemeten vanaf punten om de halve tegel. Dit loopt bij elke aankomst van een groep, dus
// ook bij elke peiling zolang de stad niet bewaard werd: daarom elke tegel één keer (met de punten het dichtst erbij) in plaats van een
// cirkel per punt, en wat al ontdekt is, slaan we meteen over (terug naar huis = alles).
export function revealSegment(b, x0, y0, x1, y1, r) {
  const dx = x1 - x0; const dy = y1 - y0; const len2 = dx * dx + dy * dy;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.5));
  const near = (k, tx, ty) => { const ax = tx - (x0 + (dx * k) / n); const ay = ty - (y0 + (dy * k) / n); const d = ax * ax + ay * ay - r * r; return d < -1e-6 || (d < 1e-6 && Math.hypot(ax, ay) <= r); };
  const i0 = Math.max(T_MIN, Math.floor(Math.min(x0, x1) - r)); const i1 = Math.min(T_MAX - 1, Math.ceil(Math.max(x0, x1) + r));
  const j1 = Math.min(T_MAX - 1, Math.ceil(Math.max(y0, y1) + r));
  for (let j = Math.max(T_MIN, Math.floor(Math.min(y0, y1) - r)); j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const q = tileIndex(i, j);
      if (b[q >> 3] & (1 << (q & 7))) continue;
      const tx = i + 0.5; const ty = j + 0.5;
      const k = len2 > 0 ? Math.min(n - 1, Math.max(0, Math.floor((((tx - x0) * dx + (ty - y0) * dy) / len2) * n))) : 0;
      if (near(k, tx, ty) || near(k + 1, tx, ty)) b[q >> 3] |= 1 << (q & 7);
    }
  }
}
