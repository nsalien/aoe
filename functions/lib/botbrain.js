// Het brein van een computerspeler (bot) in zijn eigen stad. Puur: werkt enkel op de stadstoestand, met
// precies dezelfde acties als een echte speler (doBuild, doUpgrade, doTrain, doAssign, ... uit sim.js), dus met
// dezelfde kosten, tijden en regels. bots.js roept dit op (ook in stappen, om gemiste tijd in te halen).
//
// Wat een bot doet, in volgorde van belang:
//   1. dorpelingen verdelen naar wat hij nodig heeft (en wat er nog in de opslag past)
//   2. naar het volgende tijdperk zodra hij genoeg dorpelingen heeft (en daarvoor sparen)
//   3. huizen, opslag en werkplekken bijbouwen
//   4. militaire gebouwen, smidse, markt, wachttorens, een muur met vier poorten
//   5. een leger trainen dat past bij zijn grootte en moeilijkheid
//   6. in het laatste tijdperk een monument (veel punten), en grond bijkopen als er geen plaats voor is
// Spaart hij (voor een tijdperk of het monument), dan geeft hij enkel uit wat hij daarboven heeft, met één bouwer vrij.
// Gebouwen komen op een vast patroon: straten door het midden (naar de poorten) en ring 1 vrij voor de muur.
import {
  RES, BUILDINGS, UNITS, AGE_UP, CIVS, WALL_TILE, GATE, TOWN_GRID, MAX_AGE, TECHS, LAND, levelAge, levelCost, costValue, landCost,
} from '../../public/shared/rules.js';
import {
  GameError, age, slots, popCap, capacity, homePop, totalVillagers, homeVillagers, bLevel, findType, canAfford,
  checkUpgrade, doBuild, doUpgrade, checkTrain, doTrain, doAssign, canPlaceAt, maxBuilds, doPlaceWalls,
  doPlaceGate, gateList, marketRate, tradeRate, doTrade, unitsPop, tooBig, townScore, checkResearch, doResearch, noblesOwned, noblesMax,
  clearedSet, occupied, wallSet, plannedWalls, isBuildable, checkBuyLot, doBuyLot, rates, wallTileCost, gateCost,
} from '../../public/shared/sim.js';
import { ringOf, ringForAge, tileIndex, T_MIN, T_MAX } from '../../public/shared/territory.js';

// moeilijkheid: army = grootte van het leger t.o.v. het aantal dorpelingen, attackHours = minstens zoveel uur
// tussen twee aanvallen, reserve = deel van het leger dat thuis blijft, edge = zoveel sterker moet hij zich voelen
// prey = zoveel speluren na een aanval van een bot laten alle bots die stad met rust (behalve een clan die samen aanvalt)
export const BOT_LEVELS = {
  1: { name: 'Makkelijk', army: 0.35, attackHours: 10, reserve: 0.5, edge: 1.5, act: 8, prey: 16, campHours: 6 },
  2: { name: 'Normaal', army: 0.6, attackHours: 6, reserve: 0.4, edge: 1.25, act: 5, prey: 9, campHours: 4 },
  3: { name: 'Sterk', army: 0.9, attackHours: 4, reserve: 0.3, edge: 1.05, act: 3, prey: 5, campHours: 3 },
};
// Sterkte van een bot t.o.v. de echte spelers. Een vaste mix (ook binnen een clan): zwakke, gemiddelde en sterke bots.
// f = doelscore als deel van de mediaan van de echte spelers, hi = (enkel sterk) minstens zoveel keer de beste speler,
// attack = wachttijd tussen aanvallen (x), edge = zoveel zekerder van de winst moet hij zijn (x)
// (dec. 2026 opgetrokken: zwak 0,7 → 0,85, gemiddeld 1 → 1,1, sterk 1,15 → 1,3 en 1,05 x de beste)
export const BOT_TIERS = {
  zwak: { name: 'zwak', f: 0.85, attack: 1.6, edge: 1.3 },
  gemiddeld: { name: 'gemiddeld', f: 1.1, attack: 1.0, edge: 1.0 },
  sterk: { name: 'sterk', f: 1.3, hi: 1.05, attack: 0.8, edge: 0.95 },
};
export const TIER_ORDER = ['zwak', 'sterk', 'gemiddeld', 'zwak', 'gemiddeld', 'sterk'];
export const tierOf = (n) => TIER_ORDER[((n % TIER_ORDER.length) + TIER_ORDER.length) % TIER_ORDER.length];
const LEVEL_SCALE = { 1: 0.8, 2: 1, 3: 1.2 };

// doelscore van een bot: ref = { med, hi } (scores van de echte spelers), level = niveau van de wereld (1-3)
export function botTarget(tier, ref, level) {
  const T = BOT_TIERS[tier] || BOT_TIERS.gemiddeld;
  const med = Math.max(0, ref.med || 0); const hi = Math.max(med, ref.hi || 0);
  const v = Math.max(med * T.f, hi * (T.hi || 0)) * (LEVEL_SCALE[level] || 1);
  return Math.max(30, Math.round(v));
}

// Inhalen: een bot die ver onder zijn doelscore zit, verzamelt tot (1 + f) keer zoveel (f van 0 tot 1). Zo haalt een bot
// die achterop raakte (bv. na een aanval, of omdat de echte spelers sneller groeiden) de spelers weer in.
export function catchUpBoost(score, target) {
  if (!target || score >= target * 0.85) return 0;
  return Math.min(1, (target * 0.85) / Math.max(1, score) - 1);
}
// de extra opbrengst sinds 'from' (s.t is al verder gerekend), binnen de opslag
export function catchUp(s, from, speed, f) {
  if (!(f > 0) || !(s.t > from)) return;
  const dt = (s.t - from) / 3600000;
  const r = rates(s, speed); const cap = capacity(s);
  for (const k of RES) if (s.res[k] < cap) s.res[k] = Math.min(cap, s.res[k] + (r[k] || 0) * dt * f);
}

// karakter van een bot (vast per stad): wat meer of minder leger, wat sneller of trager naar een nieuw tijdperk
export function botStyle(seed) {
  const h = (Math.imul(seed | 0, 2654435761) >>> 0) / 4294967296;
  const g = (Math.imul((seed | 0) + 7, 1597334677) >>> 0) / 4294967296;
  return { army: 0.8 + h * 0.4, age: Math.round(g * 6) - 3 };
}
export const botLevel = (n) => BOT_LEVELS[n] || BOT_LEVELS[2];

const VILL_GOAL = [0, 22, 45, 70, 100, 130]; // zoveel dorpelingen wil hij per tijdperk
const AGE_AT = { 1: 18, 2: 36, 3: 58, 4: 82 }; // met zoveel dorpelingen gaat hij naar het volgende tijdperk
// volgorde van onderzoek in de Academie (eerst wat zijn leger en zijn stad het meest helpt)
const TECH_ORDER = ['firearrows', 'shieldwall', 'pitch', 'horseshoes', 'yew', 'xbow', 'drill', 'lances', 'volley', 'ironbound', 'warcry', 'flank', 'carts', 'oxwagons'];
const ECO = { food: 'farm', wood: 'lumber', stone: 'quarry', gold: 'goldmine' };
const C = TOWN_GRID / 2; // midden van de stad (tussen tegel 5 en 6)

// ---------- plaatsing ----------
// straten: het kruis door het stadscentrum (daar liggen ook de poorten en het plein)
const street = (i, j) => i === 5 || i === 6 || j === 5 || j === 6;
// ring 1 rond het bouwvierkant blijft vrij voor de muur
const wallRing = (i, j) => ringOf(i, j) === 1;
// torens liefst op de hoeken
const TOWER_SPOTS = [[0, 0], [11, 11], [0, 11], [11, 0], [3, 0], [8, 11]];

// kandidaat-plekken binnen een rechthoek, gesorteerd: dicht bij het centrum, zonder alles dicht te bouwen (om de zoveel
// tegels een steegje vrij). Eén keer per rechthoek en grootte.
const ORDER = new Map();
function spotOrder(x0, y0, x1, y1, size) {
  const key = `${x0},${y0},${x1},${y1},${size}`;
  let list = ORDER.get(key);
  if (list) return list;
  list = [];
  for (let y = y0; y <= y1 - size; y++) {
    for (let x = x0; x <= x1 - size; x++) {
      let ok = true;
      for (let dx = 0; dx < size && ok; dx++) for (let dy = 0; dy < size && ok; dy++) if (street(x + dx, y + dy) || wallRing(x + dx, y + dy)) ok = false;
      if (ok) list.push([x, y, (x + size / 2 - C) ** 2 + (y + size / 2 - C) ** 2 + ((x + y) % 5 === 0 && size === 1 ? 6 : 0)]);
    }
  }
  list.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  if (ORDER.size > 64) ORDER.clear();
  ORDER.set(key, list);
  return list;
}

// de bouwgrond: het vierkant van zijn tijdperk en de gekochte loten
function landBox(s) {
  const k = ringForAge(age(s)); const z = LAND.size;
  let x0 = -k; let y0 = -k; let x1 = TOWN_GRID + k; let y1 = TOWN_GRID + k;
  for (const [li, lj] of (s.terr && s.terr.lots) || []) {
    x0 = Math.min(x0, li * z); y0 = Math.min(y0, lj * z); x1 = Math.max(x1, (li + 1) * z); y1 = Math.max(y1, (lj + 1) * z);
  }
  return [x0, y0, x1, y1];
}

function spotFor(s, type) {
  const size = BUILDINGS[type].size;
  if (type === 'tower') for (const [x, y] of TOWER_SPOTS) if (canPlaceAt(s, type, x, y)) return { x, y };
  // eerst één keer alle vrije tegels (canPlaceAt per plek is te duur voor een volle stad)
  const [x0, y0, x1, y1] = landBox(s);
  const W = x1 - x0;
  const free = new Uint8Array(W * (y1 - y0));
  const cl = clearedSet(s); const occ = occupied(s); const walls = wallSet(plannedWalls(s));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) free[(y - y0) * W + x - x0] = isBuildable(s, x, y, cl) && !occ.has(`${x},${y}`) && !walls.has(tileIndex(x, y)) ? 1 : 0;
  for (const [x, y] of spotOrder(x0, y0, x1, y1, size)) {
    let ok = true;
    for (let dy = 0; dy < size && ok; dy++) for (let dx = 0; dx < size && ok; dx++) if (!free[(y + dy - y0) * W + x + dx - x0]) ok = false;
    if (ok && canPlaceAt(s, type, x, y)) return { x, y };
  }
  return null;
}

// ---------- grond bijkopen (voor het monument) ----------
// Een lot (of twee naast elkaar: het tweede koopt hij later) waarna het gebouw past, zo dicht mogelijk bij het centrum.
// Past het nergens, dan koopt hij niets. Rekent met één raster van tegels (geen canPlaceAt/checkBuyLot per plek: te duur).
function buyLand(s, out, type) {
  if (!s.terr) return false;
  const lots = s.terr.lots || [];
  if (lots.length >= LAND.max || !canAfford(s.res, landCost(lots.length))) return false;
  const size = BUILDINGS[type].size; const z = LAND.size;
  const R = ringForAge(age(s)) + 3 * z;
  const lo = Math.max(T_MIN, -R); const hi = Math.min(T_MAX, TOWN_GRID + R); const W = hi - lo;
  const own = new Set(lots.map(([i, j]) => `${i},${j}`));
  const cand = [];
  for (let lj = Math.ceil(lo / z); (lj + 1) * z <= hi; lj++) for (let li = Math.ceil(lo / z); (li + 1) * z <= hi; li++) if (!own.has(`${li},${lj}`)) cand.push([li, lj]);
  // welke tegels worden bouwgrond als je hun lot koopt (zonder water en de buurt van het barbarendorp): alle loten tegelijk
  const had = s.terr.lots;
  s.terr.lots = [...lots, ...cand];
  const clAll = clearedSet(s);
  if (had) s.terr.lots = had; else delete s.terr.lots;
  const cl = clearedSet(s); const occ = occupied(s); const walls = wallSet(plannedWalls(s));
  const at = (x, y) => (y - lo) * W + (x - lo);
  const ok = (x, y) => !street(x, y) && !wallRing(x, y) && !occ.has(`${x},${y}`) && !walls.has(tileIndex(x, y));
  const bld = new Uint8Array(W * W); const free = new Uint8Array(W * W); const gets = new Uint8Array(W * W);
  for (let y = lo; y < hi; y++) {
    for (let x = lo; x < hi; x++) {
      const k = at(x, y);
      bld[k] = isBuildable(s, x, y, cl) ? 1 : 0;
      free[k] = bld[k] && ok(x, y) ? 1 : 0;
      gets[k] = !bld[k] && clAll.has(tileIndex(x, y)) && ok(x, y) ? 1 : 0;
    }
  }
  const B = (x, y) => x >= lo && y >= lo && x < hi && y < hi && bld[at(x, y)];
  const dist = (li, lj) => (li * z + z / 2 - C) ** 2 + (lj * z + z / 2 - C) ** 2;
  // kan je dit lot nu kopen (nieuwe grond, sluit aan)? De echte controle doet doBuyLot.
  const buyable = (li, lj) => {
    let fresh = false; let touch = false;
    for (let y = lj * z; y < (lj + 1) * z; y++) for (let x = li * z; x < (li + 1) * z; x++) {
      if (!bld[at(x, y)]) fresh = true;
      if (B(x + 1, y) || B(x - 1, y) || B(x, y + 1) || B(x, y - 1)) touch = true;
    }
    return fresh && touch;
  };
  // past het gebouw ergens over deze loten heen als ze erbij komen?
  const fits = (extra) => {
    const added = [];
    for (const [li, lj] of extra) for (let y = lj * z; y < (lj + 1) * z; y++) for (let x = li * z; x < (li + 1) * z; x++) if (gets[at(x, y)] && !free[at(x, y)]) { free[at(x, y)] = 1; added.push(at(x, y)); }
    let found = false;
    if (added.length) {
      const xs = extra.map(([i]) => i * z); const ys = extra.map(([, j]) => j * z);
      const x0 = Math.max(lo, Math.min(...xs) - size + 1); const x1 = Math.min(hi - size, Math.max(...xs) + z - 1);
      const y0 = Math.max(lo, Math.min(...ys) - size + 1); const y1 = Math.min(hi - size, Math.max(...ys) + z - 1);
      for (let y = y0; y <= y1 && !found; y++) {
        for (let x = x0; x <= x1 && !found; x++) {
          let all = true;
          for (let dy = 0; dy < size && all; dy++) for (let dx = 0; dx < size && all; dx++) if (!free[at(x + dx, y + dy)]) all = false;
          found = all;
        }
      }
    }
    for (const k of added) free[k] = 0;
    return found;
  };
  const inside = (li, lj) => li * z >= lo && lj * z >= lo && (li + 1) * z <= hi && (lj + 1) * z <= hi;
  const opts = [];
  for (const [li, lj] of cand) {
    if (!buyable(li, lj)) continue;
    const d = dist(li, lj);
    if (fits([[li, lj]])) { opts.push({ li, lj, d }); continue; }
    // een tweede lot erachter (verder van het centrum)
    let d2 = Infinity;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = li + di; const nj = lj + dj;
      if (own.has(`${ni},${nj}`) || !inside(ni, nj) || dist(ni, nj) <= d) continue;
      if (fits([[li, lj], [ni, nj]])) d2 = Math.min(d2, d + dist(ni, nj) + 500);
    }
    if (d2 < Infinity) opts.push({ li, lj, d: d2 });
  }
  opts.sort((x, y) => x.d - y.d);
  for (const o of opts) if (!checkBuyLot(s, o.li, o.lj)) return attempt(out, `grond ${o.li},${o.lj}`, () => doBuyLot(s, o.li, o.lj));
  return false;
}

// ---------- hulpjes ----------
function attempt(out, label, fn) {
  try { fn(); out.push(label); return true; } catch (e) { if (e instanceof GameError) return false; throw e; }
}

// HOLD: zoveel bouwers houdt hij vrij (tijdens het sparen: één, voor het tijdperk of het monument)
let HOLD = 0;
function builders(s) { return maxBuilds(s) - s.builds.length - HOLD; }

// fn uitvoeren met enkel wat hij boven 'keep' heeft (en één bouwer vrij): zo zit hij niet stil terwijl hij spaart
function spare(s, keep, fn) {
  const held = {};
  for (const r of RES) { held[r] = Math.min(s.res[r], keep[r] || 0); s.res[r] -= held[r]; }
  HOLD = 1;
  try { fn(); } finally {
    HOLD = 0;
    for (const r of RES) s.res[r] += held[r];
  }
}
const busy = (s, id) => s.builds.some((j) => j.bid === id);

// een nieuw gebouw neerzetten, of het laagste bestaande verbeteren (tot maxLevel)
function grow(s, t, speed, out, type, maxLevel = 3, preferNew = false) {
  if (builders(s) <= 0) return false;
  const def = BUILDINGS[type];
  const list = findType(s, type).filter((b) => !busy(s, b.id));
  const lim = Math.min(def.maxLevel, maxLevel);
  const up = list.filter((b) => b.level < lim && age(s) >= levelAge(type, b.level + 1)).sort((a, b) => a.level - b.level || a.id - b.id)[0];
  const canNew = findType(s, type).length < def.max && age(s) >= def.age;
  const tryNew = () => { const p = spotFor(s, type); return p && attempt(out, `bouw ${type}`, () => doBuild(s, type, p.x, p.y, s.t, speed)); };
  const tryUp = () => up && attempt(out, `verbeter ${type} → ${up.level + 1}`, () => doUpgrade(s, up.id, s.t, speed));
  return preferNew || !up ? (canNew && tryNew()) || tryUp() : tryUp() || (canNew && tryNew());
}

// ---------- dorpelingen verdelen ----------
function weights(s, goal) {
  const a = age(s);
  const w = a === 1 ? { food: 4, wood: 4, stone: 0.7, gold: 1 } : a === 2 ? { food: 3.5, wood: 3, stone: 1.6, gold: 2 } : { food: 2.6, wood: 3, stone: 2.2, gold: 2.4 };
  // wat zich opstapelt, krijgt minder dorpelingen en wat op is meer (anders raakt hij zonder hout en stapelt voedsel op)
  const avg = RES.reduce((x, r) => x + s.res[r], 0) / RES.length;
  for (const r of RES) w[r] *= Math.min(2.2, Math.max(0.4, Math.sqrt((avg + 800) / (s.res[r] + 800))));
  // wat voor het volgende doel ontbreekt, telt zwaar mee
  if (goal) for (const r of RES) w[r] += Math.max(0, (goal[r] || 0) - s.res[r]) / 450;
  // niets verzamelen wat toch niet meer in de opslag past
  const cap = capacity(s);
  for (const r of RES) if (s.res[r] > cap * 0.94) w[r] *= 0.12;
  return w;
}

function assign(s, goal) {
  const sl = slots(s); const n = homeVillagers(s);
  const w = weights(s, goal);
  const alloc = { food: 0, wood: 0, stone: 0, gold: 0 };
  for (let k = 0; k < n; k++) {
    let best = null; let bv = -1;
    for (const r of RES) { if (alloc[r] >= sl[r]) continue; const v = w[r] / (alloc[r] + 1); if (v > bv) { bv = v; best = r; } }
    if (!best) break;
    alloc[best]++;
  }
  if (RES.some((r) => alloc[r] !== s.villagers[r])) doAssign(s, alloc, 'auto');
  return w;
}

// ---------- leger ----------
export function armyPlan(s) {
  const a = age(s);
  if (a === 1) return { spear: 1 };
  if (a === 2) return { spear: 0.25, sword: 0.3, archer: 0.3, rider: 0.15 };
  const p = { spear: 0.12, sword: 0.16, archer: 0.2, knight: 0.16, ram: a >= 4 ? 0.1 : 0.08 };
  for (const k of (CIVS[s.civ] || { units: [] }).units) p[k] = 0.14;
  return p;
}

// troepen (thuis + onderweg + in opleiding) per soort, in bevolking
function armyPop(s, away) {
  const out = {};
  const add = (k, n) => { if (k !== 'villager' && k !== 'noble' && UNITS[k] && !UNITS[k].spy) out[k] = (out[k] || 0) + n * UNITS[k].pop; };
  for (const [k, n] of Object.entries(s.units || {})) add(k, n);
  for (const [k, n] of Object.entries(away || {})) add(k, n);
  for (const q of Object.values(s.queues)) for (const it of q) add(it.unit, it.n - it.done);
  return out;
}

// Zoveel spionnenvangers houdt een bot thuis (volgens zijn sterkte): wie hem wil verkennen, moet er dus wat voor over hebben
const BOT_CATCHERS = { zwak: 1, gemiddeld: 3, sterk: 6 };

function trainArmy(s, t, speed, out, target, opt) {
  const guards = (s.units.catcher || 0) + Object.values(s.queues).reduce((a, q) => a + q.reduce((b, it) => b + (it.unit === 'catcher' ? it.n - it.done : 0), 0), 0);
  if (guards < (BOT_CATCHERS[s.bot && s.bot.tier] || BOT_CATCHERS.gemiddeld) && !checkTrain(s, 'catcher', 1, opt.awayPop || 0)) {
    attempt(out, 'train 1 catcher', () => doTrain(s, 'catcher', 1, s.t, speed, opt.awayPop || 0));
  }
  const plan = armyPlan(s);
  const have = armyPop(s, opt.away);
  let total = Object.values(have).reduce((a, b) => a + b, 0);
  for (let k = 0; k < 4 && total < target; k++) {
    let best = null; let bd = -Infinity;
    for (const [u, f] of Object.entries(plan)) {
      const d = f * target - (have[u] || 0);
      if (d > bd && !checkTrain(s, u, 1, opt.awayPop || 0)) { bd = d; best = u; }
    }
    if (!best) break;
    const pop = UNITS[best].pop;
    let n = Math.max(1, Math.min(5, Math.ceil(Math.max(bd, pop) / pop)));
    while (n > 1 && checkTrain(s, best, n, opt.awayPop || 0)) n--;
    if (!attempt(out, `train ${n} ${best}`, () => doTrain(s, best, n, s.t, speed, opt.awayPop || 0))) break;
    have[best] = (have[best] || 0) + n * pop; total += n * pop;
  }
}

// ---------- muur ----------
// de muurring (ring 1) met in het midden van elke zijde een poort van 2 tegels
export function wallPlan() {
  const walls = []; const gates = [];
  const N = TOWN_GRID;
  const gate = (i, j) => ((i === 5 || i === 6) && (j === -1 || j === N)) || ((j === 5 || j === 6) && (i === -1 || i === N));
  for (let j = -1; j <= N; j++) {
    for (let i = -1; i <= N; i++) {
      if (ringOf(i, j) !== 1) continue;
      (gate(i, j) ? gates : walls).push([i, j]);
    }
  }
  return { walls, gates };
}

function buildWall(s, out, speed) {
  const L = bLevel(s, 'wall');
  if (!L) return;
  const plan = wallPlan();
  const p = plannedWalls(s); // wat al in aanbouw is, telt mee
  const have = wallSet(p);
  const missing = plan.walls.filter(([i, j]) => !have.has(tileIndex(i, j)) && canPlaceAt(s, 'house', i, j));
  // stuk voor stuk (minstens 4 tegelijk), met hooguit de helft van zijn voorraad
  const cost = wallTileCost(s);
  const n = Math.min(missing.length, WALL_TILE.maxPerOrder, ...RES.filter((r) => cost[r]).map((r) => Math.floor((s.res[r] * 0.5) / cost[r])));
  if (n >= Math.min(4, missing.length) && n > 0) attempt(out, `muur ${n}`, () => doPlaceWalls(s, missing.slice(0, n), s.t, speed));
  if (gateList(p).length >= GATE.max) return;
  for (const [i, j] of plan.gates) {
    if (wallSet(plannedWalls(s)).has(tileIndex(i, j))) continue;
    if (!canAfford(s.res, gateCost(s, 2))) return;
    attempt(out, 'poort', () => doPlaceGate(s, i, j, s.t, speed));
  }
}

// ---------- ruilen op de markt: overschot naar wat je mist voor je doel ----------
function rebalance(s, goal, out) {
  if (!goal || !marketRate(s)) return;
  const short = RES.filter((r) => (goal[r] || 0) > s.res[r]).sort((a, b) => ((goal[b] || 0) - s.res[b]) - ((goal[a] || 0) - s.res[a]))[0];
  if (!short) return;
  const rich = RES.filter((r) => r !== short && s.res[r] - (goal[r] || 0) > 400).sort((a, b) => (s.res[b] - (goal[b] || 0)) - (s.res[a] - (goal[a] || 0)))[0];
  if (!rich) return;
  const need = (goal[short] - s.res[short]) / tradeRate(s, rich, short);
  const amount = Math.floor(Math.min(need, s.res[rich] - (goal[rich] || 0) - 200, 1500) / 10) * 10;
  if (amount >= 50) attempt(out, `ruil ${amount} ${rich} → ${short}`, () => doTrade(s, rich, short, amount));
}

// zonder doel: wat zich opstapelt, ruilen voor wat het minst is (anders gaat het verloren of ligt het stil)
function dump(s, out) {
  if (!marketRate(s)) return;
  const by = RES.slice().sort((a, b) => s.res[b] - s.res[a]);
  const hi = by[0]; const lo = by[by.length - 1];
  if (s.res[hi] < Math.max(4000, capacity(s) * 0.35, 3 * (s.res[lo] + 500))) return;
  const amount = Math.floor(Math.min((s.res[hi] - s.res[lo]) / 3, 2500) / 10) * 10;
  if (amount >= 100) attempt(out, `ruil ${amount} ${hi} → ${lo}`, () => doTrade(s, hi, lo, amount));
}

// ---------- monument ----------
// is er plaats voor het monument (koopt anders grond)?
// (past het nergens, dan probeert een bot het pas na 12 speluren opnieuw: s.bot.land)
function monumentSpot(s, out) {
  if (spotFor(s, 'monument')) return true;
  if (s.bot && s.bot.land > s.t) return false;
  if (buyLand(s, out, 'monument')) return !!spotFor(s, 'monument');
  // genoeg grondstoffen, maar geen lot waarna het past
  if (s.bot && canAfford(s.res, landCost(((s.terr && s.terr.lots) || []).length))) s.bot.land = s.t + 12 * 3600000;
  return false;
}

// ---------- één beslissing van de bot (op het huidige tijdstip van s) ----------
// opt: { lvl (1-3), peace (eigen vrede nog niet voorbij), threat (er komt een aanval), away (troepen elders), awayPop,
//        style, cap (doelscore), rest (boven het doel: enkel leger), nobles (edelmannen trainen) }
// Geeft de lijst met wat hij deed terug.
export function botEconomy(s, speed = 1, opt = {}) {
  const out = [];
  const L = botLevel(opt.lvl);
  const a = age(s);
  const vill = totalVillagers(s);
  const tc = s.buildings.find((b) => b.type === 'tc');
  const ageing = busy(s, tc.id);
  const style = opt.style || { army: 1, age: 0 };
  // cap = doelscore (balans met de echte spelers): niets groots (tijdperk, monument) dat hem ver boven zijn doel brengt
  const score = opt.cap ? townScore(s) : 0;
  const capOk = (pts) => !opt.cap || score + pts <= opt.cap * 1.2;
  const ageGoal = !ageing && a < MAX_AGE && capOk(costValue(AGE_UP[a + 1].cost) / 50) && vill >= AGE_AT[a] + style.age ? AGE_UP[a + 1].cost : null;
  // het monument (veel punten): enkel in het laatste tijdperk (BUILDINGS.monument.age), telkens het volgende niveau
  const mon = findType(s, 'monument')[0];
  const monL = mon ? mon.level : 0;
  let monGoal = null;
  if (!opt.rest && a >= BUILDINGS.monument.age && vill >= 60 && !(mon && busy(s, mon.id)) && monL < BUILDINGS.monument.maxLevel) {
    const c = levelCost('monument', monL + 1);
    if (capOk(costValue(c) / 50 + BUILDINGS.monument.score) && age(s) >= levelAge('monument', monL + 1) && (mon || monumentSpot(s, out))) monGoal = c;
  }
  const goal = ageGoal || monGoal;
  const goalOk = goal && canAfford(s.res, goal);
  const saving = goal && !goalOk && !opt.threat;

  // 1. dorpelingen verdelen
  const w = assign(s, goal);
  // boven zijn doelscore rust hij: niet verder bouwen, enkel zijn leger op peil houden
  if (opt.rest) {
    const target = Math.round(vill * L.army * style.army * (opt.peace ? 0.4 : 1) * (opt.threat ? 1.3 : 1));
    if (s.bot) s.bot.armyGoal = target;
    trainArmy(s, s.t, speed, out, target, opt);
    return out;
  }

  // 2. naar het volgende tijdperk, of het monument
  if (goal && goalOk) {
    if (goal === ageGoal) { if (!checkUpgrade(s, tc.id)) attempt(out, `tijdperk ${a + 1}`, () => doUpgrade(s, tc.id, s.t, speed)); }
    else if (mon) attempt(out, `verbeter monument → ${monL + 1}`, () => doUpgrade(s, mon.id, s.t, speed));
    else { const p = spotFor(s, 'monument'); if (p) attempt(out, 'bouw monument', () => doBuild(s, 'monument', p.x, p.y, s.t, speed)); }
  }
  if (goal && !goalOk) rebalance(s, goal, out);
  else if (!goal) dump(s, out);

  // 3. dorpelingen trainen
  const free = popCap(s) - homePop(s) - (opt.awayPop || 0);
  if (vill < VILL_GOAL[a] && !busy(s, tc.id) && (s.queues.tc || []).length < 2 && free > 0) {
    const n = Math.min(4, free, VILL_GOAL[a] - vill, Math.floor(s.res.food / 50));
    if (n > 0) attempt(out, `train ${n} villager`, () => doTrain(s, 'villager', n, s.t, speed, opt.awayPop || 0));
  }

  // 4. huizen (genoeg bevolkingsruimte voor dorpelingen en leger)
  if (popCap(s) - homePop(s) - (opt.awayPop || 0) < 5 + a * 2 && popCap(s) < 330) grow(s, s.t, speed, out, 'house', 5, a === 1);

  // 5. opslag: bijna vol, of het volgende tijdperk (of monumentniveau) past er niet in
  const cap = capacity(s);
  const next = goal || (a < MAX_AGE ? AGE_UP[a + 1].cost : null);
  if ((next && tooBig(s, next)) || RES.some((r) => s.res[r] > cap * 0.85)) grow(s, s.t, speed, out, 'storage', 5);

  // 6. werkplekken waar dorpelingen te weinig plaats hebben
  const sl = slots(s); const sumW = RES.reduce((x, r) => x + w[r], 0);
  const want = Math.max(vill, Math.min(VILL_GOAL[a], vill + 6));
  for (const r of RES) if ((want * w[r]) / sumW > sl[r] - 1) grow(s, s.t, speed, out, ECO[r], a);

  // 7. militaire gebouwen, smidse, markt, muur en de eerste torens (ook tijdens het sparen: een stad zonder
  // verdediging is een makkelijke prooi), en de bouwloods (een bouwer extra)
  if (vill >= 12) grow(s, s.t, speed, out, 'barracks', saving ? 1 : a);
  if (a >= 2) {
    for (const ty of ['range', 'stable', 'smithy', 'market']) if (!findType(s, ty).length) grow(s, s.t, speed, out, ty, 1);
    if (!bLevel(s, 'wall') && !busy(s, 2)) attempt(out, 'stadsmuur', () => doUpgrade(s, 2, s.t, speed));
    buildWall(s, out, speed);
    // een muur die meer dan een niveau achterloopt, gaat voor op de rest (verbeteren kost veel sinds 22/12: voor elk muurstuk)
    const wl = bLevel(s, 'wall');
    if (wl && wl < a - 1 && !busy(s, 2) && builders(s) > 0) attempt(out, `stadsmuur → ${wl + 1}`, () => doUpgrade(s, 2, s.t, speed));
    if (findType(s, 'tower').length < 2) grow(s, s.t, speed, out, 'tower', 1, true);
  }
  // (mag sinds 27/12 al in het Brons, maar bots sparen dan eerst voor het IJzer: rammen staan pas vanaf dan in armyPlan)
  if (a >= 3 && !findType(s, 'workshop').length) grow(s, s.t, speed, out, 'workshop', 1);
  if (a >= 3 && !findType(s, 'academy').length) grow(s, s.t, speed, out, 'academy', 1);
  if (a >= 4 && !findType(s, 'lodge').length) grow(s, s.t, speed, out, 'lodge', 1);
  // edelmannen (enkel sterke bots): zoveel als zijn Adelshof toelaat
  if (opt.nobles && noblesMax(s) && noblesOwned(s, (opt.away || {}).noble || 0) < noblesMax(s) && !(s.queues.court || []).length) {
    const reserve = AGE_UP[MAX_AGE].cost;
    const c = UNITS.noble.cost;
    if (RES.every((r) => s.res[r] - (c[r] || 0) >= (reserve[r] || 0) * 0.15)) attempt(out, 'train 1 noble', () => doTrain(s, 'noble', 1, s.t, speed, opt.awayPop || 0, (opt.away || {}).noble || 0));
  }

  // 8. leger (tijdens het sparen een kleiner leger)
  const target = Math.round(vill * L.army * style.army * (opt.peace ? 0.4 : 1) * (opt.threat ? 1.3 : saving && a < 3 ? 0.6 : 1));
  // onthouden (in bevolking): zo weet hij in bots.js of hij zich sterk voelt (feelsStrong)
  if (s.bot) s.bot.armyGoal = target;
  trainArmy(s, s.t, speed, out, target, opt);

  // 9. de rest: nieuwe gebouwen van elk tijdperk, onderzoek en verbeteren wat er al staat. Tijdens het sparen enkel met
  // wat hij boven zijn doel heeft, en met één bouwer vrij voor het doel.
  const more = () => {
    if (a >= 2 && !findType(s, 'mill').length) grow(s, s.t, speed, out, 'mill', 1);
    if (a >= 3 && findType(s, 'tower').length < 4) grow(s, s.t, speed, out, 'tower', 1, true);
    if (a >= 4 && !findType(s, 'guild').length) grow(s, s.t, speed, out, 'guild', 1);
    // in het laatste tijdperk zetten sterke bots eerst het Adelshof (edelmannen), daarna de kathedraal (als ze er nog geen hebben)
    const court = a >= BUILDINGS.court.age && opt.nobles && !findType(s, 'court').length;
    if (court) grow(s, s.t, speed, out, 'court', 1);
    if (a >= BUILDINGS.cathedral.age && !court && !findType(s, 'cathedral').length) grow(s, s.t, speed, out, 'cathedral', 1);
    // onderzoek in de Academie
    if (bLevel(s, 'academy') && !s.research) {
      for (const id of TECH_ORDER) {
        if (checkResearch(s, id)) continue;
        // niet zijn hele voorraad: er moet genoeg overblijven
        if (RES.every((r) => s.res[r] - (TECHS[id].cost[r] || 0) >= 300)) attempt(out, `onderzoek ${id}`, () => doResearch(s, id, s.t, speed));
        break;
      }
    }
    if (builders(s) <= 0) return;
    for (const ty of ['lodge', 'guild', 'barracks', 'range', 'stable', 'smithy', 'tower', 'farm', 'lumber', 'goldmine', 'quarry', 'house', 'market', 'workshop',
      'mill', 'academy', 'cathedral', 'court', 'storage']) {
      if (builders(s) <= 0) break;
      const lim = Math.min(BUILDINGS[ty].maxLevel, ty === 'smithy' ? a + 1 : a);
      if (findType(s, ty).some((b) => b.level < lim && age(s) >= levelAge(ty, b.level + 1))) grow(s, s.t, speed, out, ty, lim);
    }
    const wl = bLevel(s, 'wall');
    if (wl && wl < Math.min(5, a + 1) && !busy(s, 2) && builders(s) > 0) attempt(out, `stadsmuur → ${wl + 1}`, () => doUpgrade(s, 2, s.t, speed));
  };
  if (!saving) more();
  else spare(s, goal, more);
  return out;
}

// waarvoor spaart deze stad? (de kosten van het volgende tijdperk, als ze er klaar voor is) — ook voor clanleden
export function savingFor(s) {
  const a = age(s);
  const tc = s.buildings.find((b) => b.type === 'tc');
  if (a >= MAX_AGE || busy(s, tc.id) || totalVillagers(s) < AGE_AT[a] - 3) return null;
  return AGE_UP[a + 1].cost;
}

// sterkte van een leger (voor beslissingen): som van aanval en verdediging
export function armyValue(units) {
  let v = 0;
  for (const [k, n] of Object.entries(units || {})) if (UNITS[k] && k !== 'villager' && !UNITS[k].spy && k !== 'noble') v += (UNITS[k].atk || 0) * n;
  return v;
}

export { unitsPop };
