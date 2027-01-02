// Simulatie van één stad. Pure functies op een "state"-object (JSON), gedeeld
// tussen server en browser. De server bewaart de state; de browser gebruikt
// dezelfde code om grondstoffen en timers vloeiend te laten doortellen.
import { beastOf,
  RES, BUILDINGS, UNITS, START, TOWN_GRID, TC_POS, GATHER_RATE, TC_SLOTS, TC_POP_PER_AGE,
  XMAS, isGift, deerGuards, TC_STORAGE_PER_AGE, BASE_PROTECT, AGE_UP, MARKET, BONUS, FIELD, WILD, COMBAT, ARMY_UNITS, FIELD_UNITS, soldiers, spies, CIVS, LEGACY_CIVS, CASTLE_LEVEL, AGES,
  LAND, landCost, WALL_TILE, GATE, WALLS, DEMOLISH, DISMISS, TRAIN_CANCEL, TECHS, TECH_IDS, UPGRADES, ELITE_UP, LOYALTY, SIZE_V, grewSince,
  levelCost, levelTime, levelAge, unitTime, costValue, unitValue, JOBS, FISH, WALL_HP, healPer, buffMult, SKIRMISH,
} from './rules.js';
import {
  territory, tileAt, waterAt, ringOf, ringForAge, tileIndex, tileOf, inTerr, T_MIN, T_MAX, T_W, TILE, exHas, exDecode, exEncode, revealCircle, revealSegment,
} from './territory.js';
import { resolveBattle, computeLoot, carryCapacity, fateOf, tendWounded, healedText } from './battle.js';
import { combatants, fightTick, quickFight, tickOf, indexOf, wide, slim, fightActive, fightOrder, attacks, soldiersOf, centerOf, slotOf, maxHp, shootRange } from './skirmish.js';

export class GameError extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status; }
}

export function newTownState(t, civ = null) {
  return {
    t,
    civ: CIVS[civ] ? civ : null,
    res: { ...START.res },
    villagers: { ...START.villagers },
    rally: 'auto',
    buildings: [
      { id: 1, type: 'tc', x: TC_POS.x, y: TC_POS.y, level: 1 },
      { id: 2, type: 'wall', x: -1, y: -1, level: 0 },
    ],
    builds: [],
    queues: {},
    units: {},
    nextId: 3,
    szv: SIZE_V,
    wv: WALLS.v,
  };
}

export const age = (s) => s.buildings.find((b) => b.type === 'tc').level;
// de muur heeft geen plaats op de kaart; alle andere gebouwen wel (ook op negatieve coördinaten), behalve een gebouw dat
// opnieuw geplaatst moet worden omdat het groter werd (b.rp, zie growBuildings): dat werkt gewoon, maar staat even nergens
export const isPlaced = (b) => b.type !== 'wall' && !b.rp;
export const toPlace = (s) => s.buildings.filter((b) => b.rp);
export const findType = (s, type) => s.buildings.filter((b) => b.type === type);
export const bLevel = (s, type) => findType(s, type).reduce((m, b) => Math.max(m, b.level), 0);
// dorpelingen die even een vondst gaan oogsten, tellen nog altijd mee
export const harvesting = (s) => (s.harvests ? s.harvests.length : 0);
// dorpelingen die in je gebied rondlopen (verkennen, kappen, verzamelen)
export const fieldVillagers = (s) => (s.field || []).reduce((a, g) => a + (g.units.villager || 0), 0);
export const fieldSoldierPop = (s) => (s.field || []).reduce((a, g) => {
  let p = 0;
  for (const k of Object.keys(g.units)) if (k !== 'villager' && UNITS[k]) p += UNITS[k].pop * g.units[k];
  return a + p;
}, 0);
export const totalVillagers = (s) => JOBS.reduce((a, r) => a + (s.villagers[r] || 0), s.villagers.idle) + harvesting(s) + fieldVillagers(s);
// dorpelingen die nu thuis zijn en verdeeld kunnen worden
export const homeVillagers = (s) => totalVillagers(s) - harvesting(s) - fieldVillagers(s);

export function slots(s) {
  const out = { ...TC_SLOTS };
  for (const b of s.buildings) {
    const sl = BUILDINGS[b.type].slots;
    if (sl && b.level > 0) for (const r of Object.keys(sl)) out[r] += sl[r] * b.level;
  }
  out.fish = boatsReady(s) * FISH.crew; // vissers: zoveel per bootje
  return out;
}

// ---------- havenhuis en vissersbootjes ----------
export const maxBoats = (s) => FISH.boats[Math.min(FISH.boats.length - 1, bLevel(s, 'harbor'))] || 0;
// bootjes die kunnen uitvaren (een kleiner havenhuis na afbreken heeft minder plaats)
export const boatsReady = (s) => Math.min(s.boats || 0, maxBoats(s));
export const fishMult = (s) => 1 + FISH.levelBonus * Math.max(0, bLevel(s, 'harbor') - 1);
export function boatTime(s, speed = 1) {
  return Math.max(5000, Math.round(((FISH.boatTime * 1000) / speed) * buffMult(s.buffs, 'build'))); // Vlijtige bouwers: ook bootjes
}
export function checkBoat(s) {
  if (!bLevel(s, 'harbor')) return 'Bouw eerst een havenhuis.';
  if (s.boatJob) return 'Er wordt al een bootje gebouwd.';
  if ((s.boats || 0) >= maxBoats(s)) return maxBoats(s) >= FISH.boats[FISH.boats.length - 1] ? `Je hebt het maximum van ${maxBoats(s)} bootjes.` : 'Verbeter je havenhuis voor een bootje meer.';
  if (!canAfford(s.res, FISH.boatCost)) return 'Niet genoeg grondstoffen.';
  return null;
}
export function doBoat(s, now, speed = 1) {
  const err = checkBoat(s);
  if (err) throw new GameError(err);
  pay(s.res, FISH.boatCost);
  s.boatJob = { start: now, end: now + boatTime(s, speed) };
  return s.boatJob;
}
// een bootje is klaar: vrije dorpelingen gaan meteen aan boord
function finishBoat(s) {
  s.boats = (s.boats || 0) + 1;
  s.boatJob = null;
  const free = slots(s).fish - (s.villagers.fish || 0);
  const n = Math.max(0, Math.min(free, s.villagers.idle));
  s.villagers.fish = (s.villagers.fish || 0) + n; s.villagers.idle -= n;
}
// mag het havenhuis op tegel (i, j)? Vrij land (geen bos, geen water) naast water, niet te ver van je bouwgrond.
export function shoreTile(s, i, j, cl = null) {
  if (!s.terr || !inTerr(i, j)) return false;
  const terr = territory(s.terr.seed);
  const T = tileAt(terr, i, j);
  if (T === TILE.WATER) return false;
  const set = cl || clearedSet(s);
  if (T === TILE.FOREST && !set.has(tileIndex(i, j)) && !isBuildable(s, i, j, set)) return false;
  if (ringOf(i, j) > ringForAge(age(s)) + FISH.reach) return false;
  if (reservedTile(terr, i, j)) return false;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inTerr(i + dx, j + dy) && waterAt(terr, i + dx, j + dy));
}
// alle tegels waar het havenhuis kan staan (om ze te tonen bij het plaatsen)
export function shoreSpots(s, ignoreId = null) {
  if (!s.terr) return [];
  const R = ringForAge(age(s)) + FISH.reach;
  const cl = clearedSet(s);
  const out = [];
  for (let j = -R; j < TOWN_GRID + R; j++) for (let i = -R; i < TOWN_GRID + R; i++) if (shoreTile(s, i, j, cl) && canPlaceAt(s, 'harbor', i, j, ignoreId)) out.push([i, j]);
  return out;
}
// aan welke kant ligt het water? 0 = +x, 1 = +y, 2 = -x, 3 = -y (voor de steiger van het model)
export function shoreSide(s, i, j) {
  if (!s.terr) return 0;
  const terr = territory(s.terr.seed);
  const w = (a, b) => inTerr(a, b) && waterAt(terr, a, b);
  // de kant met het meeste open water (de steiger met zijn vuurtoren is bijna 2 tegels lang); gelijk = de kant die je het best ziet
  let best = 0; let most = 0;
  for (const [k, dx, dy] of [[0, 1, 0], [1, 0, 1], [2, -1, 0], [3, 0, -1]]) { let n = 0; while (n < 4 && w(i + dx * (n + 1), j + dy * (n + 1))) n++; if (n > most) { most = n; best = k; } }
  return best;
}

export function popCap(s) {
  let p = TC_POP_PER_AGE * age(s);
  for (const b of s.buildings) if (b.type === 'house') p += BUILDINGS.house.pop * b.level;
  return p;
}

export function capacity(s) {
  let c = TC_STORAGE_PER_AGE * age(s);
  for (const b of s.buildings) if (b.type === 'storage') c += BUILDINGS.storage.storage * b.level;
  return c;
}

export function protectAmount(s) {
  let p = BASE_PROTECT;
  for (const b of s.buildings) if (b.type === 'storage') p += BUILDINGS.storage.protect * b.level;
  // Geheime kelders (clanuitdagingen): dubbel, maar niet zolang de stad vazal is
  return isVassal(s) ? p : p * buffMult(s.buffs, 'cellar');
}

// extra productie van de molen en het gildehuis (per niveau)
export function boost(s) {
  const out = { food: 0, wood: 0, stone: 0, gold: 0 };
  for (const b of s.buildings) {
    const bo = BUILDINGS[b.type].boost;
    if (bo && b.level > 0) for (const r of Object.keys(bo)) out[r] += bo[r] * b.level;
  }
  return out;
}

export function rates(s, speed = 1) {
  const mult = (1 + 0.1 * (age(s) - 1)) * speed * buffMult(s.buffs, 'harvest'); // Rijke oogst (clanuitdagingen)
  const bo = boost(s);
  const out = {};
  for (const r of RES) out[r] = s.villagers[r] * GATHER_RATE[r] * mult * (1 + bo[r]);
  // vissers (havenhuis): sneller voedsel dan de boerderij
  if (s.villagers.fish) out.food += s.villagers.fish * FISH.rate * mult * (1 + bo.food) * fishMult(s);
  return out;
}

export function queuedPop(s) {
  let p = 0;
  for (const q of Object.values(s.queues)) for (const it of q) p += (it.n - it.done) * UNITS[it.unit].pop;
  return p;
}

export function unitsPop(units) {
  let p = 0;
  for (const k of Object.keys(units || {})) if (UNITS[k]) p += (units[k] || 0) * UNITS[k].pop;
  return p;
}

// bevolking die in de stad zelf zit (zonder troepen die onderweg of elders gestationeerd zijn)
export const homePop = (s) => totalVillagers(s) + unitsPop(s.units) + queuedPop(s) + fieldSoldierPop(s);

export function maxBuilds(s) {
  return (age(s) >= 3 ? 3 : 2) + (bLevel(s, 'lodge') > 0 ? BUILDINGS.lodge.builders : 0);
}

// bouwduur in ms voor deze stad (de bouwloods bouwt sneller, en de buff Vlijtige bouwers)
const buildFactor = (s, type) => (type === 'tc' || type === 'lodge' ? 1 : 1 - BUILDINGS.lodge.buildSpeed * bLevel(s, 'lodge')) * buffMult(s.buffs, 'build');
export function buildTime(s, type, level, speed = 1) {
  return Math.max(5000, Math.round(levelTime(type, level, speed) * buildFactor(s, type)));
}

// ---------- trouw ----------
// een vazal is vazal tot zijn einddatum (until = since + VASSAL.ms), of tot hij eerder bevrijd wordt (until = 0: geen einde)
export const isVassal = (s, t = s.t) => !!(s.vas && (!s.vas.until || s.vas.until > t));
export const loyalty = (s) => (s.loy == null ? LOYALTY.max : s.loy);
// trouw per uur: vast herstel + kathedraal en monument (BUILDINGS[type].loyalty per niveau)
export const loyaltyRegen = (s) => {
  let v = LOYALTY.regen;
  for (const b of s.buildings) if (b.level > 0 && BUILDINGS[b.type].loyalty) v += BUILDINGS[b.type].loyalty * b.level;
  return v;
};

// Traint deze stad haar leger trager? (trouw onder 100: een edelman stookte het volk op, of ze is vazal)
export const trainSlowed = (s) => loyalty(s) < LOYALTY.max;
// zoveel keer langer duurt het om deze eenheid te trainen (dorpelingen horen niet bij het leger: altijd 1)
export const trainFactor = (s, unit) => (unit !== 'villager' && trainSlowed(s) ? 1 / LOYALTY.trainSpeed : 1);

// Strenge drill (clanuitdagingen): nieuwe opdrachten voor het leger duren korter (dorpelingen niet)
export const drillFactor = (s, unit) => (unit === 'villager' ? 1 : buffMult(s.buffs, 'drill'));

// Zet de wachtrijen op het tempo van nu. Een opdracht met `dur0` (haar gewone duur) loopt vertraagd. Bij een wissel schuift
// het begin mee, zodat wat al getraind is, behouden blijft en enkel de rest trager (of weer sneller) gaat.
function syncTraining(s, t) {
  const slow = trainSlowed(s);
  for (const q of Object.values(s.queues || {})) {
    for (const it of q) {
      if (it.unit === 'villager' || slow === !!it.dur0) continue;
      const dur = slow ? Math.round(it.dur * trainFactor(s, it.unit)) : it.dur0;
      if (it.start != null && it.start < t) it.start = Math.round(t - ((t - it.start) / it.dur) * dur);
      if (slow) it.dur0 = it.dur; else delete it.dur0;
      it.dur = dur;
    }
  }
}

// wanneer is de trouw weer vol? (Infinity: ze is al vol, of ze herstelt niet)
function loyaltyFullAt(s, speed) {
  if (s.loy == null || s.loy >= LOYALTY.max || isVassal(s)) return Infinity;
  const ms = ((LOYALTY.max - s.loy) / (loyaltyRegen(s) * speed)) * 3600000;
  return Math.max(s.t + 1, Math.ceil(Math.max(s.t, s.unrest || 0) + ms));
}

function accrue(s, t, speed) {
  const dt = (t - s.t) / 3600000;
  if (dt <= 0) return;
  // de trouw herstelt vanzelf: niet zolang je vazal bent, en niet tijdens de onrust na een edelman (tot s.unrest)
  if (s.loy != null && s.loy < LOYALTY.max && !isVassal(s)) {
    const from = Math.max(s.t, s.unrest || 0);
    if (t > from) {
      s.loy = Math.min(LOYALTY.max, s.loy + loyaltyRegen(s) * ((t - from) / 3600000) * speed);
      if (s.loy >= LOYALTY.max) delete s.loy;
    }
  }
  if (s.unrest && s.unrest <= t) delete s.unrest;
  // een beschadigde muur: eerst het betaalde herstel (s.wallFix, zo snel als dat niveau bouwen), anders vanzelf (WALL_HP.regen
  // % per speluur)
  if (s.wallHp != null) {
    const L = bLevel(s, 'wall');
    let ms = t - s.t;
    if (L && s.wallFix > 0) {
      const full = buildTime(s, 'wall', L, speed); // ms voor 100%
      const work = Math.min(ms, (s.wallFix * full) / 100);
      const p = (work * 100) / full;
      s.wallHp += p; s.wallFix -= p; ms -= work;
      if (s.wallFix < 1e-6) delete s.wallFix;
    }
    s.wallHp += WALL_HP.regen * (ms / 3600000) * speed;
    if (s.wallHp >= 100 - 1e-6 || !L) { delete s.wallHp; delete s.wallFix; }
  }
  // oud puin verdwijnt
  if (s.rub && t >= s.rub.t + (WALL_HP.rubble * 3600000) / speed) delete s.rub;
  const r = rates(s, speed);
  const extra = gatherAccrue(s, dt, speed);
  const cap = capacity(s);
  for (const k of RES) {
    const v = s.res[k];
    if (v < cap) s.res[k] = Math.min(cap, v + r[k] * dt + (extra[k] || 0));
  }
  s.t = t;
}

// Waar gaat een nieuwe dorpeling werken? Eerst naar de gekozen taak (s.rally), zit die vol dan naar de eerste andere met plaats
// ('auto' = meteen die volgorde). null = nergens plaats: hij blijft zonder werk.
const AUTO_JOBS = ['fish', 'food', 'wood', 'gold', 'stone'];
export function newVillagerJob(s) {
  const sl = slots(s);
  return [s.rally, ...AUTO_JOBS].find((r) => (s.villagers[r] || 0) < (sl[r] || 0)) || null;
}
function placeVillager(s) {
  const r = newVillagerJob(s) || 'idle';
  s.villagers[r] = (s.villagers[r] || 0) + 1;
}
// waar nieuwe dorpelingen heen gaan; de verdeling van nu verandert niet
export function setRally(s, rally) {
  if (rally !== 'auto' && !JOBS.includes(rally)) throw new GameError('Onbekende taak.');
  s.rally = rally;
}

function finishBuild(s, job) {
  const b = s.buildings.find((x) => x.id === job.bid);
  if (b) b.level = job.to;
  if (b && b.type === 'wall') {
    delete s.wallHp; delete s.wallFix; // een verbeterde muur is weer helemaal heel
    if (s.wallTop && b.level >= s.wallTop) delete s.wallTop; // alles wat in een slag verloren ging, staat er weer
  }
  s.builds = s.builds.filter((x) => x !== job);
}

function finishUnit(s, key) {
  const q = s.queues[key];
  const head = q[0];
  const when = head.start + (head.done + 1) * head.dur;
  head.done++;
  if (head.unit === 'villager') placeVillager(s);
  else s.units[head.unit] = (s.units[head.unit] || 0) + 1;
  if (head.done >= head.n) {
    q.shift();
    if (q[0]) q[0].start = when;
  }
  if (!q.length) delete s.queues[key];
}

// ---------- vondsten (bonusgrondstoffen rond de stad) ----------

// deterministisch "toeval": server en browser berekenen exact dezelfde vondsten
function bonusRand(s, k) {
  let h = (s.nodeSeed * 374761393 + s.nodeSeq * 668265263 + k * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function bonusInterval(s, speed, k) {
  const min = BONUS.minMinutes + (BONUS.maxMinutes - BONUS.minMinutes) * bonusRand(s, k);
  return Math.round((min * 60000) / speed);
}

export function ensureBonus(s, speed = 1) {
  if (s.nodes) return;
  s.nodes = [];
  s.harvests = [];
  s.nodeSeq = 0;
  s.nodeSeed = Math.abs(Math.floor(s.t)) % 1000003;
  s.nextNode = s.t + Math.round((BONUS.firstMinutes * 60000) / speed);
}

// de deur van het stadscentrum (vertrek- en aankomstpunt van dorpelingen)
export const tcDoor = () => ({ gx: TC_POS.x + 1, gy: TC_POS.y + 2.35 });

function bonusSpot(s) {
  const k = ringForAge(age(s));
  const lo = -k; const hi = TOWN_GRID + k; const mid = TOWN_GRID / 2;
  for (let tr = 0; tr < 30; tr++) {
    const side = Math.floor(bonusRand(s, 10 + tr * 3) * 4);
    const along = lo - 1.2 + bonusRand(s, 11 + tr * 3) * (hi - lo + 2.4);
    const off = 0.7 + bonusRand(s, 12 + tr * 3) * 1.1;
    if (Math.abs(along - mid) < 1.3) continue; // niet op de wegen
    let gx; let gy;
    if (side === 0) { gx = along; gy = lo - off; } else if (side === 1) { gx = hi + off; gy = along; } else if (side === 2) { gx = along; gy = hi + off; } else { gx = lo - off; gy = along; }
    if (s.nodes.some((n) => Math.hypot(n.gx - gx, n.gy - gy) < 1.4)) continue;
    return { gx: Math.round(gx * 100) / 100, gy: Math.round(gy * 100) / 100 };
  }
  return null;
}

function spawnBonus(s, t, speed) {
  if (s.nodes.filter((n) => !n.xm).length < BONUS.maxNodes) { // (cadeaus van het kerstverhaal nemen geen plaats in)
    const spot = bonusSpot(s);
    if (spot) {
      let r = bonusRand(s, 1);
      let kind = BONUS.order[BONUS.order.length - 1];
      for (let i = 0; i < BONUS.order.length; i++) { if (r < BONUS.weights[i]) { kind = BONUS.order[i]; break; } r -= BONUS.weights[i]; }
      const def = BONUS.kinds[kind];
      const amount = Math.round(def.amount * (1 + BONUS.ageBonus * (age(s) - 1)) * (0.85 + bonusRand(s, 2) * 0.3));
      s.nodes.push({ id: s.nextId++, kind, res: def.res, amount, gx: spot.gx, gy: spot.gy, at: t, claimed: false });
    }
  }
  s.nodeSeq++;
  s.nextNode = t + bonusInterval(s, speed, 3);
}

function finishHarvest(s, hv) {
  const node = s.nodes.find((n) => n.id === hv.node);
  if (node) {
    const cap = capacity(s);
    const r = node.res;
    s.res[r] = Math.max(s.res[r], Math.min(cap, s.res[r] + node.amount));
    if (node.xm && s.xm) s.xm.got = (s.xm.got || 0) + 1; // een verloren cadeau (kerstverhaal)
    s.nodes = s.nodes.filter((n) => n !== node);
  }
  s.harvests = s.harvests.filter((x) => x !== hv);
  // de dorpeling gaat terug naar zijn vorige taak
  if (hv.job !== 'idle' && (s.villagers[hv.job] || 0) < (slots(s)[hv.job] || 0)) s.villagers[hv.job] = (s.villagers[hv.job] || 0) + 1;
  else s.villagers.idle++;
}

export function harvestTime(node) {
  const d = tcDoor();
  const walk = (Math.hypot(node.gx - d.gx, node.gy - d.gy) / BONUS.walkTilesPerSec) * 1000;
  return Math.round(2 * walk + BONUS.gatherMs);
}

export function checkHarvest(s, nodeId) {
  const node = (s.nodes || []).find((n) => n.id === nodeId);
  if (!node) return 'Die vondst is er niet meer.';
  if (node.claimed) return 'Er is al een dorpeling onderweg.';
  if (harvesting(s) >= BONUS.maxHarvesters) return `Er zijn al ${BONUS.maxHarvesters} dorpelingen op pad.`;
  if (totalVillagers(s) - harvesting(s) < 1) return 'Je hebt geen dorpeling vrij.';
  return null;
}

// Stuur een dorpeling naar een vondst. job = de taak van de aangeklikte dorpeling (of leeg: zelf kiezen).
export function doHarvest(s, nodeId, job, now) {
  const err = checkHarvest(s, nodeId);
  if (err) throw new GameError(err);
  const node = s.nodes.find((n) => n.id === nodeId);
  let from = null;
  if (job === 'idle' && s.villagers.idle > 0) from = 'idle';
  else if (JOBS.includes(job) && s.villagers[job] > 0) from = job;
  else if (s.villagers.idle > 0) from = 'idle';
  else {
    from = JOBS.reduce((best, r) => ((s.villagers[r] || 0) > (best ? s.villagers[best] : 0) ? r : best), null);
  }
  if (!from) throw new GameError('Je hebt geen dorpeling vrij.');
  s.villagers[from]--;
  node.claimed = true;
  const hv = { id: s.nextId++, node: node.id, job: from, start: now, end: now + harvestTime(node) };
  s.harvests.push(hv);
  return hv;
}

// Breng de stad naar tijdstip t (ms). Verwerkt voltooide opdrachten, vondsten en oogsten in volgorde.
export function advance(s, t, speed = 1) {
  syncTraining(s, s.t); // de trouw kan net gewijzigd zijn (edelman, vazal, bevrijd)
  if (t <= s.t) return s;
  ensureBonus(s, speed);
  if (s.terr) {
    if (!s.field) s.field = [];
    const c = s.terr.camp;
    c.day = Math.round(86400000 / speed); // één speldag in ms (het kamp groeit per speldag)
    if (c.since == null) {
      // nieuwe stad: de eerste overval pas na firstHours; een oudere stad (van voor het groeiende kamp): het groeit vanaf nu
      const fresh = c.next == null && !c.raids;
      c.since = Math.max(s.t, c.down || 0);
      if (!c.raid) scheduleRaid(s, fresh ? s.t + Math.round((c.day * (WILD.raid.firstHours - WILD.raid.quietHours)) / 24) : s.t);
    }
    // bronnen die leeg raakten voor ze konden teruggroeien (tot 28/12): vanaf nu groeien ook die terug
    for (const id of Object.keys(s.terr.dep)) if (s.terr.dep[id] <= 0 && !(s.terr.back && id in s.terr.back)) sprout(s, depositById(s, Number(id)), s.t, speed);
    autoReveal(s);
  }
  for (let guard = 0; guard < 20000; guard++) {
    let next = Infinity;
    let job = null;
    let qkey = null;
    let hv = null;
    let spawn = false;
    let wild = null;
    if (s.terr) {
      wild = nextWildEvent(s, speed);
      if (wild) next = wild.t;
    }
    for (const b of s.builds) if (b.end < next) { next = b.end; job = b; wild = null; }
    for (const key of Object.keys(s.queues)) {
      const head = s.queues[key][0];
      if (!head) continue;
      const tt = head.start + (head.done + 1) * head.dur;
      if (tt < next) { next = tt; job = null; qkey = key; wild = null; }
    }
    for (const h of s.harvests) if (h.end < next) { next = h.end; job = null; qkey = null; hv = h; wild = null; }
    if (s.nextNode < next) { next = s.nextNode; job = null; qkey = null; hv = null; spawn = true; wild = null; }
    let rs = false;
    if (s.research && s.research.end < next) { next = s.research.end; job = null; qkey = null; hv = null; spawn = false; wild = null; rs = true; }
    let bj = false;
    if (s.boatJob && s.boatJob.end < next) { next = s.boatJob.end; job = null; qkey = null; hv = null; spawn = false; wild = null; rs = false; bj = true; }
    let wp = false; // het muurstuk waar de metselaars aan werken, is klaar
    if (s.wq && s.wq.at + s.wq.l[0].ms < next) { next = s.wq.at + s.wq.l[0].ms; job = null; qkey = null; hv = null; spawn = false; wild = null; rs = false; bj = false; wp = true; }
    let lf = false; // de trouw is weer vol: vanaf dan traint het leger weer op gewone snelheid
    const full = loyaltyFullAt(s, speed);
    if (full < next) { next = full; lf = true; }
    // een gevecht in je gebied: de tikken tot dan; gebeurt er iets (iemand wint, een groep is weg), dan stoppen we op dat moment
    const stop = s.terr ? runFights(s, Math.min(next, t), fightWork(s, t) > workMax) : null;
    if (stop) { accrue(s, stop.t, speed); settleFights(s, stop, speed); continue; }
    if (next > t) break;
    accrue(s, next, speed);
    if (lf) syncTraining(s, next);
    else if (wp) finishWallPiece(s);
    else if (bj) finishBoat(s);
    else if (rs) finishResearch(s);
    else if (wild) applyWildEvent(s, wild, speed);
    else if (spawn) spawnBonus(s, next, speed);
    else if (hv) finishHarvest(s, hv);
    else if (job) finishBuild(s, job);
    else finishUnit(s, qkey);
    if (s.terr) autoReveal(s);
  }
  accrue(s, t, speed);
  return s;
}

// ---------- eigen gebied: verkennen, bos kappen, wilde bronnen, wilde dieren en barbaren ----------

// De server roept dit op met het stadsnummer als zaad (de browser krijgt de state al zo).
export function ensureTerritory(s, seed) {
  if (!s.walls) {
    s.walls = [];
    const L = s.buildings.find((b) => b.type === 'wall');
    if (L && L.level > 0) {
      const k = ringForAge(age(s));
      const occ = occupied(s);
      for (let j = -k; j < TOWN_GRID + k; j++) {
        for (let i = -k; i < TOWN_GRID + k; i++) {
          if (ringOf(i, j) !== k || occ.has(`${i},${j}`)) continue;
          s.walls.push(tileIndex(i, j));
        }
      }
    }
  }
  // muren van vroeger (geen limiet, soms vijf lagen): enkel de buitenste ring blijft, de rest krijg je terug
  if ((s.wv || 0) < WALLS.v) { s.wv = WALLS.v; trimWalls(s); }
  // een volledig ommuurde stad zonder poort (van voor de poorten) krijgt er een, zodat je troepen er nog door kunnen
  if (s.walls.length && !(s.gates || []).length && wallEnclosed(s)) {
    const d = tcDoor();
    let best = null;
    for (const idx of s.walls) {
      const { i, j } = tileOf(idx);
      const span = gateSpan(s, i, j);
      if (!span || span.score < 2) continue;
      const dist = Math.hypot(i + 0.5 - d.gx, j + 0.5 - d.gy);
      if (!best || dist < best.dist) best = { span, dist };
    }
    if (best) {
      const idxs = best.span.tiles.map(([a, b]) => tileIndex(a, b));
      s.walls = s.walls.filter((x) => !idxs.includes(x)); s.gates = idxs;
    }
  }
  // poorten van vroeger (1 tegel breed) worden gratis 2 tegels breed als het naastliggende muurstuk dat toelaat
  for (const g of gateList(s)) {
    if (g.w !== 1) continue;
    const [i, j] = g.tiles[0];
    const dx = g.ax === 'x' ? 1 : 0; const dy = 1 - dx;
    const walls = new Set(s.walls);
    const isW = (a, b) => inTerr(a, b) && walls.has(tileIndex(a, b));
    for (const sgn of [1, -1]) {
      const p = [i + sgn * dx, j + sgn * dy]; const anchor = [i + 2 * sgn * dx, j + 2 * sgn * dy];
      if (!isW(p[0], p[1]) || !isW(anchor[0], anchor[1])) continue;
      const idx = tileIndex(p[0], p[1]);
      s.walls = s.walls.filter((x) => x !== idx); s.gates.push(idx);
      break;
    }
  }
  // steden van voor de volkeren krijgen een willekeurig (maar vast) volk
  if (!CIVS[s.civ]) s.civ = LEGACY_CIVS[(Math.imul(seed | 0, 2654435761) >>> 0) % LEGACY_CIVS.length];
  if (!s.field) s.field = [];
  if (s.villagers && s.villagers.fish == null) s.villagers.fish = 0; // vissers (havenhuis) bestonden vroeger niet
  // ontdekkingen in de wildernis (25/11 kort online, op vraag van de gebruiker weer weggehaald): restjes opruimen.
  // Wat al gevonden werd, blijft; relikwieën leveren niets meer op.
  if (s.relics !== undefined) delete s.relics;
  if (s.terr) {
    if (s.terr.sites) delete s.terr.sites;
    const den = (s.terr.fights || []).filter((f) => f.foe && f.foe.type === 'den').map((f) => f.id);
    if (den.length) {
      s.terr.fights = s.terr.fights.filter((f) => !den.includes(f.id));
      for (const g of s.field) if (den.includes(g.fight)) g.fight = null;
    }
    for (const g of s.field) if (g.order && g.order.type === 'site') g.order = { type: 'move' };
    // gevechten van voor 30/12 (zonder plaatsen): de groep staat naast de vijand en valt opnieuw aan
    const old = (s.terr.fights || []).filter((f) => f.v !== SKIRMISH.v);
    if (old.length) {
      s.terr.fights = s.terr.fights.filter((f) => f.v === SKIRMISH.v);
      for (const g of s.field) {
        const f = old.find((x) => x.id === g.fight); if (!f) continue;
        Object.assign(g, { fight: null, pending: true, x0: g.x1, y0: g.y1, t0: s.t, t1: s.t + 300, order: { type: f.foe.type, id: f.foe.id } });
      }
    }
  }
  if (s.terr) { growBuildings(s); return; }
  s.terr = { seed, ex: '', rv: -1, cl: [], dep: {}, boar: {}, camp: { down: 0, raids: 0, loss: 0, next: null }, log: [], lid: 0 };
  growBuildings(s);
}

// ---------- het kerstverhaal in de stad (XMAS; de clan zelf staat in functions/lib/xmas.js) ----------
// s.xm = { id (het verhaal van de clan), got (gevonden cadeaus), deer: { x, y, n (barbaren), free (moment) } }
export const deerHeld = (s) => !!(s.xm && s.xm.deer && !s.xm.deer.free);

// hoofdstuk 1: cadeaus rond de stad (een dorpeling haalt ze op, zoals een vondst)
export function startTrail(s, id, speed = 1) {
  if (s.xm && s.xm.id === id) return false;
  ensureBonus(s, speed);
  s.xm = { id, got: 0 };
  for (let k = 0; k < XMAS.trail.each; k++) {
    s.nodeSeq++;
    const spot = bonusSpot(s);
    if (spot) s.nodes.push({ id: s.nextId++, kind: 'present', res: BONUS.kinds.present.res, amount: BONUS.kinds.present.amount, gx: spot.gx, gy: spot.gy, at: s.t, claimed: false, xm: 1 });
  }
  return true;
}
// hoofdstuk voorbij: wat nog in de sneeuw ligt, verdwijnt (een dorpeling die al onderweg is, brengt het zijne nog mee)
export function endTrail(s) { if (s.nodes) s.nodes = s.nodes.filter((n) => !n.xm || n.claimed); }

// een open plek in het gebied, een eindje buiten de stad: geen water, bos of weg, en ver genoeg van het barbarenkamp en andere plekken
function deerSpot(s) {
  const terr = territory(s.terr.seed); const cl = clearedSet(s); const mid = TOWN_GRID / 2;
  const near = [...terr.boars, ...terr.deposits, ...Object.values(terr.near), terr.pasture];
  let best = null; let bestV = Infinity;
  for (let k = 0; k < 220; k++) {
    const a = k * 2.39996 + (s.terr.seed % 97); const r = 11.5 + ((k * 7) % 11) * 0.55;
    const x = Math.round((mid + Math.cos(a) * r) * 10) / 10; const y = Math.round((mid + Math.sin(a) * r) * 10) / 10;
    const i = Math.floor(x); const j = Math.floor(y);
    if (!inTerr(i, j) || ringOf(i, j) < 6 || Math.abs(x - mid) < 2 || Math.abs(y - mid) < 2) continue;
    let bad = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const T = inTerr(i + dx, j + dy) ? tileAt(terr, i + dx, j + dy) : TILE.WATER; if (T === TILE.WATER) bad += 50; else if (T === TILE.FOREST && !cl.has(tileIndex(i + dx, j + dy))) bad += 1; }
    if (cl.has(tileIndex(i, j)) || bad >= 50) continue;
    if (terr.camp && Math.hypot(terr.camp.x - x, terr.camp.y - y) < FIELD.aggro + 2.5) continue;
    for (const p of near) { const d = Math.hypot(p.x - x, p.y - y); if (d < 2.6) bad += 6; }
    if (bad < bestV) { bestV = bad; best = { x, y }; }
    if (!bad) break;
  }
  return best;
}

// hoofdstuk 2: een gevangen rendier met een handvol barbaren erbij; de plek is meteen ontdekt
export function startDeer(s, id) {
  if (!s.xm || s.xm.id !== id) s.xm = { id, got: 0 };
  if (s.xm.deer) return false;
  endTrail(s);
  const p = deerSpot(s);
  if (!p) { s.xm.deer = { x: 0, y: 0, n: 0, free: s.t }; return true; } // geen enkele plek (kan haast niet): het ontsnapte zelf
  s.xm.deer = { ...p, n: deerGuards(age(s)), free: 0 };
  withEx(s, (b) => revealSegment(b, p.x, p.y, p.x, p.y, 3.2));
  pushLog(s, s.t, 'deer', 'Verkenners vonden een gevangen rendier van de Kerstman in je gebied. Stuur soldaten om het te bevrijden!');
  return true;
}
// hoofdstuk voorbij: een rendier dat nog vastzit, is weg (wie nog aan het vechten was, staat daar gewoon)
export function endDeer(s) {
  if (!deerHeld(s)) return false;
  const ids = (s.terr.fights || []).filter((f) => f.foe.type === 'deer').map((f) => f.id);
  for (const g of [...s.field]) { if (ids.includes(g.fight)) leaveFight(s, g, s.t); if (g.order && g.order.type === 'deer') g.order = g.pending ? { type: 'move' } : null; }
  s.terr.fights = (s.terr.fights || []).filter((f) => f.foe.type !== 'deer');
  s.xm.deer = null;
  return true;
}

// het geschenk van de Kerstman: staat klaar om te plaatsen (b.rp, zoals een gebouw dat groter werd)
export function giveGift(s, type) {
  if (!isGift(type) || findType(s, type).length) return false;
  s.buildings.push({ id: s.nextId++, type, x: TC_POS.x + 3, y: TC_POS.y + 3, level: 1, rp: 1 }); // (voorstel bij het plaatsen: vóór het stadscentrum)
  return true;
}

// tegels die bouwgrond werden: gekapt bos en gekochte loten (zonder water en de buurt van het barbarendorp)
export function clearedSet(s) {
  const set = new Set(s.terr ? s.terr.cl : []);
  if (s.terr && s.terr.lots && s.terr.lots.length) {
    const terr = territory(s.terr.seed);
    for (const [li, lj] of s.terr.lots) {
      for (let j = lj * LAND.size; j < (lj + 1) * LAND.size; j++) {
        for (let i = li * LAND.size; i < (li + 1) * LAND.size; i++) {
          if (!inTerr(i, j) || waterAt(terr, i, j) || reservedTile(terr, i, j)) continue;
          set.add(tileIndex(i, j));
        }
      }
    }
  }
  return set;
}

// grond die je niet kan kopen: rond het barbarendorp en op wilde bronnen
function reservedTile(terr, i, j) {
  if (terr.camp && Math.hypot(i + 0.5 - terr.camp.x, j + 0.5 - terr.camp.y) < FIELD.aggro + 0.6) return true;
  return terr.deposits.some((d) => Math.floor(d.x) === i && Math.floor(d.y) === j);
}

// ---------- grond bijkopen ----------
export function checkBuyLot(s, li, lj) {
  if (!s.terr) return 'Je gebied is nog niet klaar.';
  if (!Number.isInteger(li) || !Number.isInteger(lj)) return 'Ongeldig stuk grond.';
  const lots = s.terr.lots || [];
  if (lots.length >= LAND.max) return `Je kan maximaal ${LAND.max} stukken grond bijkopen.`;
  if (lots.some(([a, b]) => a === li && b === lj)) return 'Dit stuk grond is al van jou.';
  const z = LAND.size;
  const x0 = li * z; const y0 = lj * z;
  if (!inTerr(x0, y0) || !inTerr(x0 + z - 1, y0 + z - 1)) return 'Dit ligt buiten je gebied.';
  const terr = territory(s.terr.seed);
  const cl = clearedSet(s);
  let fresh = 0; let touches = false; let blocked = 0;
  for (let j = y0; j < y0 + z; j++) {
    for (let i = x0; i < x0 + z; i++) {
      if (reservedTile(terr, i, j)) blocked++;
      if (!isBuildable(s, i, j, cl)) fresh++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isBuildable(s, i + dx, j + dy, cl)) touches = true;
    }
  }
  if (blocked > z) return 'Te dicht bij het barbarendorp of een wilde bron.';
  if (!fresh) return 'Hier mag je al bouwen.';
  if (!touches) return 'Een lot moet aansluiten op je bouwgrond.';
  if (!canAfford(s.res, landCost(lots.length))) return 'Niet genoeg grondstoffen.';
  return null;
}

export function doBuyLot(s, li, lj) {
  const err = checkBuyLot(s, li, lj);
  if (err) throw new GameError(err);
  const lots = s.terr.lots || (s.terr.lots = []);
  pay(s.res, landCost(lots.length));
  lots.push([li, lj]);
}

// ---------- muren, tegel per tegel (en poorten) ----------
// muur én poorten samen: een dichte poort houdt de stad even goed dicht als een muur
export const wallSet = (s) => new Set([...(s.walls || []), ...(s.gates || [])]);
export const gateSet = (s) => new Set(s.gates || []);

// Binnenkant van de stad: alle tegels die je vanaf het stadscentrum bereikt zonder door een muur of poort te gaan.
// Komt die vulling tot buiten de bouwgrond (+ marge), dan is de stad niet dicht (null).
export function insideSet(s, walls = wallSet(s)) {
  if (!walls.size) return null;
  const k = ringForAge(age(s));
  const lim = k + 6;
  const start = [TC_POS.x, TC_POS.y];
  const seen = new Set([start.join(',')]);
  const q = [start];
  while (q.length) {
    const [i, j] = q.pop();
    if (ringOf(i, j) >= lim) return null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + dx; const nj = j + dy; const key = `${ni},${nj}`;
      if (seen.has(key) || (inTerr(ni, nj) && walls.has(tileIndex(ni, nj)))) continue;
      seen.add(key); q.push([ni, nj]);
    }
  }
  return seen;
}

export const wallEnclosed = (s) => !!insideSet(s);

// ---------- hoeveel muur: één ring, geen lagen (WALLS in rules.js) ----------
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const N8 = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];
// ---------- muurstukken in aanbouw ----------
// Muur zetten kost tijd (WALL_TILE.time): de metselaars werken de stukken een voor een af, los van je bouwers.
// s.wq = { at: begin van het eerste, l: [{ t: [tegels], ms: duur, l: [niveau waaraan elke tegel betaald is], g: 1 (= een poort) }] }.
// Een stuk staat pas in s.walls / s.gates als het klaar is: tot dan telt het nergens mee in een slag. Waar het over plaats gaat
// (hoeveel muur je hebt, waar je nog kan bouwen, één ring, een poort), telt het wel al mee: gebruik daarvoor plannedWalls.
export const wallQueue = (s) => (s.wq ? s.wq.l : []);
const queuedTiles = (s) => wallQueue(s).flatMap((q) => q.t);
// de stad alsof alles wat in aanbouw is, er al staat (enkel om te lezen)
export function plannedWalls(s) {
  if (!s.wq) return s;
  const walls = new Set(s.walls || []); const gates = [...(s.gates || [])];
  for (const q of s.wq.l) for (const x of q.t) if (q.g) { walls.delete(x); gates.push(x); } else walls.add(x);
  return { ...s, walls: [...walls], gates, wq: null };
}
// het werk (muurstuk of poort) op tegel idx, of null
export const wallJobAt = (s, idx) => wallQueue(s).find((q) => q.t.includes(idx)) || null;
// wanneer elk werk klaar is: [{ q, start, end }]
export function wallWork(s) {
  let at = s.wq ? s.wq.at : 0;
  return wallQueue(s).map((q) => { const start = at; at += q.ms; return { q, start, end: at }; });
}
// zoveel ms metselen aan n muurstukken (tijdens een verbetering al die van het nieuwe niveau, zoals de prijs)
export const wallTileTime = (s, speed = 1, n = 1) => n * Math.max(200, Math.round((WALL_TILE.time[wallTileLevel(s)] * 1000 * buildFactor(s, 'wall')) / speed));

function addWallWork(s, items, now) {
  if (!items.length) return;
  if (!s.wq) s.wq = { at: now, l: [] };
  s.wq.l.push(...items);
}
// werk uit de rij halen (geannuleerd, of het wordt een poort); het volgende begint dan pas nu
function dropWallWork(s, items, now) {
  if (!s.wq || !items.length) return;
  const first = s.wq.l[0];
  s.wq.l = s.wq.l.filter((q) => !items.includes(q));
  if (!s.wq.l.length) delete s.wq;
  else if (s.wq.l[0] !== first) s.wq.at = Math.max(s.wq.at, now);
}
function finishWallPiece(s) {
  const q = s.wq.l.shift();
  s.wq.at += q.ms;
  if (!s.wq.l.length) delete s.wq;
  if (q.g) {
    s.walls = (s.walls || []).filter((x) => !q.t.includes(x));
    s.gates = [...(s.gates || []), ...q.t];
  } else s.walls = [...(s.walls || []), ...q.t];
  if (s.rub) { // het puin op die plek is weg
    const left = (x) => !q.t.includes(x);
    s.rub = { t: s.rub.t, w: s.rub.w.filter(left), g: s.rub.g.filter((g) => g.every(left)) };
    if (!s.rub.w.length && !s.rub.g.length) delete s.rub;
  }
}

// muurstukken en poorttegels samen (ook wat in aanbouw is)
export function wallCount(s) {
  const n = (s.walls || []).length + (s.gates || []).length;
  if (!s.wq) return n;
  const have = wallSet(s);
  return n + queuedTiles(s).filter((x) => !have.has(x)).length;
}

// ---------- wat muur kost (WALL_TILE in rules.js) ----------
// Prijs van één muurstuk nu: die van het niveau van je muur, en tijdens een verbetering al die van het nieuwe niveau
// (anders plaats je ze goedkoop en worden ze gratis mee verbeterd).
export function wallTileLevel(s) {
  const b = s.buildings.find((x) => x.type === 'wall');
  const job = b && s.builds.find((j) => j.bid === b.id);
  return Math.max(1, Math.min(WALL_TILE.cost.length - 1, job ? Math.max(job.to, b.level) : b ? b.level : 1));
}
export const wallTileCost = (s) => WALL_TILE.cost[wallTileLevel(s)];
const addCost = (out, cost, n = 1) => { for (const r of RES) if (cost[r] && n > 0) out[r] = (out[r] || 0) + cost[r] * n; return out; };
// De stadsmuur naar niveau `to`: haar eigen prijs + die van elk muurstuk en elke poorttegel die er staat of in aanbouw is.
// rebuild = een niveau dat in een slag verloren ging: goedkoper (WALL_HP.rebuild).
export function wallUpCost(s, to, rebuild = !!s.wallTop && to <= s.wallTop, n = wallCount(s)) {
  const out = addCost({ ...levelCost('wall', to) }, WALL_TILE.cost[Math.min(WALL_TILE.cost.length - 1, to)] || {}, n);
  if (rebuild) for (const r of Object.keys(out)) out[r] = Math.ceil(out[r] * WALL_HP.rebuild);
  return out;
}
// wat het kost om dit gebouw naar niveau `to` te brengen (enkel bij de muur hangt dat af van de stad)
export const upgradeCost = (s, b, to = b.level + 1) => (b.type === 'wall' ? wallUpCost(s, to) : levelCost(b.type, to));
// een poort: haar prijs + een muurstuk voor elke tegel die er nog niet stond (add)
export const gateCost = (s, add = 0) => addCost({ ...GATE.cost }, wallTileCost(s), add);

// 'buiten': alles wat je vanaf de rand van het gebied bereikt zonder door een tegel van block te gaan
function outsideOf(block) {
  const out = new Uint8Array(T_W * T_W); const q = [];
  for (let x = 0; x < out.length; x++) {
    const i = x % T_W; const j = (x - i) / T_W;
    if ((i === 0 || j === 0 || i === T_W - 1 || j === T_W - 1) && !block[x]) { out[x] = 1; q.push(x); }
  }
  while (q.length) {
    const x = q.pop(); const i = x % T_W; const j = (x - i) / T_W;
    for (const [dx, dy] of N4) {
      const a = i + dx; const b = j + dy;
      if (a < 0 || b < 0 || a >= T_W || b >= T_W) continue;
      const y = b * T_W + a;
      if (out[y] || block[y]) continue;
      out[y] = 1; q.push(y);
    }
  }
  return out;
}
// grenst tegel x (ook schuin) aan buiten?
function touchesOut(out, x) {
  const i = x % T_W; const j = (x - i) / T_W;
  for (const [dx, dy] of N8) {
    const a = i + dx; const b = j + dy;
    if (a < 0 || b < 0 || a >= T_W || b >= T_W || out[b * T_W + a]) return true;
  }
  return false;
}
const blockOf = (set) => { const b = new Uint8Array(T_W * T_W); for (const x of set) if (x >= 0 && x < b.length) b[x] = 1; return b; };

// Hooguit zoveel muurstukken (poorten tellen mee): de tegels van je bouwgrond (vierkant van je tijdperk + gekochte loten,
// zonder gekapt bos) die aan de rand liggen, hoeken inbegrepen = één ring langs de rand. Zonder loten: WALLS.base.
const capCache = new Map();
export function wallCap(s) {
  const k = ringForAge(age(s));
  const lots = (s.terr && s.terr.lots) || [];
  if (!lots.length) return WALLS.base[Math.min(WALLS.base.length - 1, age(s))] || 4 * (TOWN_GRID + 2 * k) - 4;
  const key = `${k}|${lots.join(';')}`;
  let n = capCache.get(key);
  if (n != null) return n;
  const land = new Uint8Array(T_W * T_W);
  for (let j = -k; j < TOWN_GRID + k; j++) for (let i = -k; i < TOWN_GRID + k; i++) land[tileIndex(i, j)] = 1;
  const z = LAND.size;
  for (const [li, lj] of lots) for (let j = lj * z; j < (lj + 1) * z; j++) for (let i = li * z; i < (li + 1) * z; i++) if (inTerr(i, j)) land[tileIndex(i, j)] = 1;
  const out = outsideOf(land);
  n = 0;
  for (let x = 0; x < land.length; x++) if (land[x] && touchesOut(out, x)) n++;
  if (capCache.size > 64) capCache.clear();
  capCache.set(key, n);
  return n;
}

// Eén ring: elk muurstuk moet (ook schuin) aan de buitenkant grenzen. Geeft een muurstuk dat dat niet doet (binnen of
// tegen een andere muur), of -1.
export function innerWall(set) {
  const out = outsideOf(blockOf(set));
  for (const x of set) if (!touchesOut(out, x)) return x;
  return -1;
}
export const LAYER_MSG = 'Er mag maar één muurring rond je stad zijn: zo komt er een muur binnen of tegen een andere muur. Breek eerst de oude muur af of verplaats ze.';
const capMsg = (s, add) => {
  const cap = wallCap(s); const have = wallCount(s);
  return have >= cap
    ? `Je hebt al ${have} van de ${cap} muurstukken: genoeg voor één ring langs de rand van je bouwgrond. Een hoger tijdperk of meer grond geeft meer.`
    : `Zo heb je ${have + add} muurstukken, maar je mag er hooguit ${cap} hebben (één ring langs de rand van je bouwgrond). Er kunnen er nog ${cap - have} bij.`;
};

// Steden van voor de limiet (WALLS.v): enkel de buitenste ring blijft. Lagen erbinnen vallen weg; is die ring langer dan
// nu mag, dan eerst de overbodige hoeken, anders de volgende ring naar binnen. Een open stad houdt haar grootste stukken.
// Het niveau van de muur blijft; wat wegvalt, krijg je terug (een muurstuk aan de prijs van je niveau, een poort volledig).
// s.wcut = { n: weggehaald, k: gebleven, t, res } voor de melding. Deterministisch (server en browser).
export function trimWalls(s) {
  const before = wallCount(s);
  if (!before) return 0;
  const cap = wallCap(s);
  const all = wallSet(s);
  let set = new Set(all);
  if (set.size <= cap && innerWall(set) < 0) return 0;
  const tc = tileIndex(TC_POS.x, TC_POS.y);
  let keep = null; let last = null;
  for (let layer = 0; layer < 20 && set.size && !keep; layer++) {
    const out = outsideOf(blockOf(set));
    const outer = [...set].filter((x) => touchesOut(out, x)).sort((a, b) => a - b);
    if (out[tc]) { keep = outer.length <= cap ? outer : biggestParts(outer, cap); break; }
    if (outer.length <= cap) { keep = outer; break; }
    // de ring zonder overbodige stukken: enkel wat aan de binnenkant grenst
    const os = new Set(outer);
    const ins = new Uint8Array(T_W * T_W); const q = [tc]; ins[tc] = 1;
    while (q.length) {
      const x = q.pop(); const i = x % T_W; const j = (x - i) / T_W;
      for (const [dx, dy] of N4) {
        const a = i + dx; const b = j + dy;
        if (a < 0 || b < 0 || a >= T_W || b >= T_W) continue;
        const y = b * T_W + a;
        if (ins[y] || os.has(y)) continue;
        ins[y] = 1; q.push(y);
      }
    }
    const thin = outer.filter((x) => { const i = x % T_W; const j = (x - i) / T_W; return N4.some(([dx, dy]) => ins[(j + dy) * T_W + i + dx]); });
    if (thin.length <= cap) { keep = thin; break; }
    last = thin;
    set = new Set([...set].filter((x) => !os.has(x)));
  }
  if (!keep) keep = last ? biggestParts(last, cap) : [];
  const ks = new Set(keep);
  const oldGates = gateList(s);
  const gates = []; let gone = 0;
  for (const g of oldGates) {
    const idxs = g.tiles.map(([a, b]) => tileIndex(a, b));
    if (idxs.every((x) => ks.has(x))) gates.push(...idxs);
    else if (!idxs.some((x) => ks.has(x))) gone++;
  }
  const gs = new Set(gates);
  s.walls = keep.filter((x) => !gs.has(x));
  s.gates = gates;
  const removed = before - keep.length;
  const L = Math.max(1, bLevel(s, 'wall'));
  const res = {};
  const tile = WALL_TILE.cost[Math.min(WALL_TILE.cost.length - 1, L)] || {};
  for (const r of RES) {
    const v = (tile[r] || 0) * Math.max(0, removed - 2 * gone) + (GATE.cost[r] || 0) * gone;
    if (v > 0) res[r] = v;
  }
  addResources(s, res);
  s.wcut = { n: removed, k: keep.length, t: s.t || 1, res };
  return removed;
}

// de grootste aaneengesloten stukken muur (zo veel als mag), elk stuk van één uiteinde af
function biggestParts(tiles, cap) {
  const left = new Set(tiles); const parts = [];
  for (const x0 of tiles) {
    if (!left.has(x0)) continue;
    const part = []; const q = [x0]; left.delete(x0);
    while (q.length) {
      const x = q.shift(); part.push(x);
      const i = x % T_W; const j = (x - i) / T_W;
      for (const [dx, dy] of N8) { const y = (j + dy) * T_W + i + dx; if (left.has(y)) { left.delete(y); q.push(y); } }
    }
    parts.push(part);
  }
  parts.sort((a, b) => b.length - a.length || a[0] - b[0]);
  const out = [];
  for (const p of parts) for (const x of p) if (out.length < cap) out.push(x);
  return out;
}

// Ligt tegel (i, j) in een recht stuk muur? 'x' = de muur loopt langs x (je gaat er langs y door), 'y' = omgekeerd.
export function gateAxis(set, i, j) {
  const has = (a, b) => inTerr(a, b) && set.has(tileIndex(a, b));
  const x = has(i - 1, j) && has(i + 1, j);
  const y = has(i, j - 1) && has(i, j + 1);
  return x && !y ? 'x' : y && !x ? 'y' : null;
}

// Een poort is 2 tegels breed. gateList(s): elke poort als groep aangrenzende poorttegels (oude poorten: 1 tegel),
// met de as van de muur ('x' = de muur loopt langs x, je gaat er langs y door) en het midden (cx, cy).
export function gateList(s) {
  const gates = s.gates || [];
  if (!gates.length) return [];
  const set = new Set(gates); const seen = new Set(); const walls = wallSet(s); const out = [];
  for (const idx of [...gates].sort((a, b) => a - b)) {
    if (seen.has(idx)) continue;
    const { i, j } = tileOf(idx);
    const tiles = [[i, j]]; seen.add(idx);
    const ex = inTerr(i + 1, j) ? tileIndex(i + 1, j) : -1; const so = inTerr(i, j + 1) ? tileIndex(i, j + 1) : -1;
    if (ex >= 0 && set.has(ex) && !seen.has(ex)) { tiles.push([i + 1, j]); seen.add(ex); }
    else if (so >= 0 && set.has(so) && !seen.has(so)) { tiles.push([i, j + 1]); seen.add(so); }
    const last = tiles[tiles.length - 1];
    const ax = tiles.length === 2 ? (last[0] !== i ? 'x' : 'y') : gateAxis(walls, i, j) || 'x';
    out.push({ idx, tiles, ax, w: tiles.length, cx: (i + last[0]) / 2 + 0.5, cy: (j + last[1]) / 2 + 0.5 });
  }
  return out;
}

// Welke 2 tegels worden de poort als je op (i, j) tikt? Ze liggen in een recht stuk muur, met aan beide kanten
// een muurstuk; elk van de twee is een muurstuk of nog vrije bouwgrond (een gat in de muur). null = kan niet.
export function gateSpan(s, i, j) {
  const walls = new Set(s.walls || []); const gates = new Set(s.gates || []);
  const isW = (a, b) => inTerr(a, b) && walls.has(tileIndex(a, b));
  const any = (a, b) => inTerr(a, b) && (walls.has(tileIndex(a, b)) || gates.has(tileIndex(a, b)));
  const occ = occupied(s); const cl = clearedSet(s);
  const ok = (a, b) => inTerr(a, b) && !gates.has(tileIndex(a, b)) && (walls.has(tileIndex(a, b)) || (!occ.has(`${a},${b}`) && isBuildable(s, a, b, cl)));
  let best = null;
  for (const ax of ['x', 'y']) {
    const dx = ax === 'x' ? 1 : 0; const dy = 1 - dx;
    for (const off of [0, -1]) {
      const a = [i + off * dx, j + off * dy]; const b = [a[0] + dx, a[1] + dy];
      if (!isW(a[0] - dx, a[1] - dy) || !isW(b[0] + dx, b[1] + dy)) continue; // muur voor en na de poort
      if (!ok(a[0], a[1]) || !ok(b[0], b[1])) continue;
      if ([a, b].some(([u, v]) => any(u + dy, v + dx) || any(u - dy, v - dx))) continue; // geen hoek of kruising
      const score = (isW(a[0], a[1]) ? 1 : 0) + (isW(b[0], b[1]) ? 1 : 0) + (off === 0 ? 0.1 : 0);
      if (!best || score > best.score) best = { ax, tiles: [a, b], score };
    }
  }
  return best;
}

export function checkPlaceGate(s, i, j) {
  if (!bLevel(s, 'wall')) return 'Bouw eerst de stadsmuur.';
  if (!Number.isInteger(i) || !Number.isInteger(j) || !inTerr(i, j)) return 'Ongeldige plaats.';
  if (!isBuildable(s, i, j)) return 'Een poort kan enkel op je eigen bouwgrond.';
  const idx = tileIndex(i, j);
  const p = plannedWalls(s); // muurstukken in aanbouw tellen mee: je kan de poort al plannen terwijl de ring nog gemetseld wordt
  if ((p.gates || []).includes(idx)) return 'Hier staat al een poort.';
  if (gateList(p).length >= GATE.max) return `Je hebt al ${GATE.max} poorten.`;
  if (!(p.walls || []).includes(idx) && occupied(s).has(`${i},${j}`)) return 'Daar staat een gebouw.';
  const span = gateSpan(p, i, j);
  if (!span) return 'Een poort is 2 tegels breed en moet in een recht stuk muur staan, met aan beide kanten een muurstuk.';
  // een poort in een gat van de muur: die tegels komen erbij
  const after = wallSet(p);
  const add = span.tiles.filter(([a, b]) => !after.has(tileIndex(a, b))).length;
  if (add && wallCount(s) + add > wallCap(s)) return capMsg(s, add);
  if (!canAfford(s.res, gateCost(s, add))) return 'Niet genoeg grondstoffen.';
  if (add) {
    for (const [a, b] of span.tiles) after.add(tileIndex(a, b));
    if (innerWall(after) >= 0) return LAYER_MSG;
  }
  return null;
}

// Van twee muurstukken (of een gat van twee tegels tussen twee muurstukken) een poort maken. In een muur die er staat: meteen.
// Anders metselen de muurlieden ze (zo lang als de tegels die ze dicht), na wat al in aanbouw is.
export function doPlaceGate(s, i, j, now = s.t, speed = 1) {
  const err = checkPlaceGate(s, i, j);
  if (err) throw new GameError(err);
  const idxs = gateSpan(plannedWalls(s), i, j).tiles.map(([a, b]) => tileIndex(a, b));
  const built = new Set(s.walls || []);
  const jobs = [...new Set(idxs.map((x) => wallJobAt(s, x)).filter(Boolean))]; // muurstukken in aanbouw die nu de poort worden
  const fresh = idxs.filter((x) => !built.has(x) && !jobs.some((q) => q.t.includes(x)));
  pay(s.res, gateCost(s, fresh.length));
  const open = idxs.filter((x) => !built.has(x)).length;
  if (!open) {
    s.walls = s.walls.filter((x) => !idxs.includes(x));
    s.gates = [...(s.gates || []), ...idxs];
    return;
  }
  const L = wallTileLevel(s);
  dropWallWork(s, jobs, now);
  addWallWork(s, [{ t: idxs, ms: wallTileTime(s, speed, open), l: [...jobs.flatMap((q) => q.l), ...fresh.map(() => L)], g: 1 }], now);
}

// ---------- staat van de muur ('levens') ----------
// s.wallHp = de levens van de stadsmuur op haar huidige niveau, in % (geen veld = 100). Na een verloren verdediging zakt ze
// (damageWall); op 0% verliest de muur een niveau en begint dat niveau weer vol. Een beschadigde muur telt als een lager niveau:
// niveau - 1 + staat (een muur 3 op 50% verdedigt als 2,5). Ze herstelt vanzelf (WALL_HP.regen % per speluur, in accrue) of
// sneller voor grondstoffen: s.wallFix = hoeveel % er betaald is en nog hersteld moet worden (doRepairWall).
export const wallCond = (s) => (bLevel(s, 'wall') > 0 && s.wallHp != null ? Math.max(0, Math.min(100, s.wallHp)) : 100);
// het niveau dat telt, met de staat erbij (bv. 2,5)
export function wallLevelNow(s) {
  const L = bLevel(s, 'wall');
  return L ? Math.round((L - 1 + wallCond(s) / 100) * 100) / 100 : 0;
}

// muurwaarde in gevechten: volledig als de stad dicht is, anders maar een stukje
export function effectiveWall(s) {
  const L = wallLevelNow(s);
  if (!L || !(s.walls || []).length) return 0;
  return wallEnclosed(s) ? L : Math.round(L * 0.3 * 10) / 10;
}

// De muur verliest pct levens (% van een niveau): op 0% een niveau minder (hooguit maxLevels per slag; wat dan nog overblijft,
// laat haar op 1%). Een lopende verbetering bouwt verder naar het niveau erboven, maar duurt langer: eerst moet de schade weg
// (anders is een muur die bijna klaar was met verbeteren, meteen na de aanval weer helemaal heel). Geeft { hit, levels }.
export function damageWall(s, pct, maxLevels = COMBAT.maxWallDamage) {
  const b = s.buildings.find((x) => x.type === 'wall');
  if (!b || b.level <= 0 || !(pct > 0)) return { hit: 0, levels: 0 };
  const top = b.level;
  let hp = wallCond(s) - pct;
  let levels = 0;
  while (hp <= 0 && levels < maxLevels && b.level > 0) { b.level -= 1; levels++; hp += 100; }
  if (b.level <= 0) { delete s.wallHp; delete s.wallFix; }
  else {
    hp = Math.max(1, Math.min(100, Math.round(hp * 10) / 10));
    if (hp >= 100) { delete s.wallHp; delete s.wallFix; } else s.wallHp = hp;
    if (s.wallFix) s.wallFix = Math.min(s.wallFix, 100 - hp);
  }
  const job = s.builds.find((j) => j.bid === b.id);
  if (job) {
    const own = job.end - job.start - (job.add || 0); // haar gewone duur, zonder wat eerdere aanvallen erbij deden
    const late = Math.round((own * levelTime('wall', top) * Math.min(pct, maxLevels * 100)) / (levelTime('wall', job.to) * 100));
    job.add = (job.add || 0) + late; job.end += late;
  }
  if (levels) {
    s.wallTop = Math.max(s.wallTop || 0, top); // tot hier bouw je ze goedkoper terug (wallUpCost)
    if (job) job.to = b.level + 1;
  }
  return { hit: Math.round(pct), levels };
}

// Muurstukken die in een slag kapot gingen, liggen in puin: ze verdwijnen (herbouwen = opnieuw plaatsen, of in één keer met
// doFixBreach). Een poort gaat altijd in zijn geheel. s.rub = { t: moment, w: [muurtegels], g: [[poorttegels]] } onthoudt wat er
// stond. Geeft het aantal verdwenen tegels (muur + poort).
export function wreckWalls(s, idxs) {
  const rm = new Set((idxs || []).filter((x) => Number.isInteger(x)));
  if (!rm.size) return 0;
  const g = [];
  for (const x of gateList(s)) {
    const tl = x.tiles.map(([a, b]) => tileIndex(a, b));
    if (tl.some((y) => rm.has(y))) { g.push(tl); for (const y of tl) rm.add(y); }
  }
  const before = (s.walls || []).length + (s.gates || []).length;
  const w = (s.walls || []).filter((x) => rm.has(x));
  s.walls = (s.walls || []).filter((x) => !rm.has(x));
  if (s.gates) s.gates = s.gates.filter((x) => !rm.has(x));
  const n = before - s.walls.length - (s.gates || []).length;
  if (n) {
    const gone = new Set([...w, ...g.flat()]); const old = s.rub || { w: [], g: [] };
    s.rub = { t: s.t || 1, w: [...old.w.filter((x) => !gone.has(x)), ...w], g: [...old.g.filter((q) => !q.some((x) => gone.has(x))), ...g] };
  }
  return n;
}

// Automatische slag: de rammen sloegen n bressen in de muur aan de kant van de aanvaller (dir = vanwaar hij kwam, zoals in de
// live slag). Eén aaneengesloten stuk: het muurstuk dat het verst naar die kant ligt, en dan telkens het buurstuk dat het verst
// naar die kant ligt. Enkel gewone muurstukken (geen poorten). Geeft de tegelnummers.
export function breachTiles(s, dir, n) {
  const walls = s.walls || [];
  if (!(n > 0) || !walls.length) return [];
  const tc = s.buildings.find((b) => b.type === 'tc') || { x: TC_POS.x, y: TC_POS.y };
  const sz = (BUILDINGS.tc && BUILDINGS.tc.size) || 3;
  const cx = tc.x + sz / 2; const cy = tc.y + sz / 2;
  let dx = Number(dir && dir.x) || 0; let dy = Number(dir && dir.y) || 0;
  const dl = Math.sqrt(dx * dx + dy * dy);
  if (dl < 1e-6) { dx = 1; dy = 0; } else { dx /= dl; dy /= dl; }
  const info = walls.map((idx) => {
    const { i, j } = tileOf(idx);
    const x = i + 0.5 - cx; const y = j + 0.5 - cy;
    return { idx, i, j, along: x * dx + y * dy, side: Math.abs(-x * dy + y * dx) };
  });
  const score = (w) => w.along - 0.15 * w.side; // het verst naar de aanvaller, liefst recht voor hem
  const better = (a, b) => score(a) > score(b) + 1e-9 || (Math.abs(score(a) - score(b)) <= 1e-9 && a.idx < b.idx);
  let first = info[0];
  for (const w of info) if (better(w, first)) first = w;
  const out = [first]; const taken = new Set([first.idx]);
  while (out.length < n) {
    let next = null;
    for (const w of info) {
      if (taken.has(w.idx) || !out.some((o) => Math.abs(o.i - w.i) <= 1 && Math.abs(o.j - w.j) <= 1)) continue;
      if (!next || better(w, next)) next = w;
    }
    if (!next) break;
    out.push(next); taken.add(next.idx);
  }
  return out.map((w) => w.idx);
}

// Wat er van het puin nog opnieuw gezet kan worden: { w: [[i, j]], g: [[[i, j], [i, j]]] } (niet waar intussen iets anders staat of
// al gemetseld wordt), of null.
export function breachLeft(s) {
  if (!s.rub) return null;
  const have = wallSet(plannedWalls(s)); const occ = occupied(s); const cl = clearedSet(s);
  const at = (x) => { const { i, j } = tileOf(x); return [i, j]; };
  const free = (x) => { const [i, j] = at(x); return !have.has(x) && !occ.has(`${i},${j}`) && isBuildable(s, i, j, cl); };
  const w = s.rub.w.filter(free).map(at); const g = s.rub.g.filter((q) => q.every(free)).map((q) => q.map(at));
  return w.length || g.length ? { w, g } : null;
}
// wat de bres dichten kost en hoelang het metselen duurt
export function breachCost(s, speed = 1) {
  const b = breachLeft(s);
  if (!b) return null;
  const cost = addCost({}, wallTileCost(s), b.w.length);
  for (const q of b.g) addCost(cost, gateCost(s, q.length));
  const n = b.w.length + b.g.reduce((a, q) => a + q.length, 0);
  return { n, cost, ms: wallTileTime(s, speed, n) };
}
function fixBreach(s, now, speed) {
  const b = breachLeft(s);
  if (!b) throw new GameError('Er is geen bres om te dichten.');
  if (!canAfford(s.res, breachCost(s).cost)) throw new GameError('Niet genoeg grondstoffen.');
  if (b.w.length) doPlaceWalls(s, b.w, now, speed);
  for (const q of b.g) doPlaceGate(s, q[0][0], q[0][1], now, speed);
}
export function checkFixBreach(s) {
  // proberen op een kopie: dezelfde regels als stuk voor stuk plaatsen
  const c = { ...s, res: { ...s.res }, ...(s.wq ? { wq: { at: s.wq.at, l: [...s.wq.l] } } : {}) };
  try { fixBreach(c, s.t, 1); return null; } catch (e) { return e.message; }
}
// alle vernielde muurstukken en poorten terug in de rij, op hun oude plaats
export function doFixBreach(s, now = s.t, speed = 1) {
  const err = checkFixBreach(s);
  if (err) throw new GameError(err);
  fixBreach(s, now, speed);
}

// De muur sneller herstellen: wat er nog niet betaald is (100 - staat - s.wallFix), aan WALL_HP.cost x de prijs van het huidige
// niveau (met alle muurstukken die er staan).
const wallMiss = (s) => Math.max(0, 100 - wallCond(s) - (s.wallFix || 0));
export function wallRepairCost(s) {
  const L = bLevel(s, 'wall');
  const miss = wallMiss(s);
  if (!L || miss <= 1e-6) return null;
  const base = wallUpCost(s, L, false, (s.walls || []).length + (s.gates || []).length);
  const out = {};
  for (const r of RES) if (base[r]) out[r] = Math.max(1, Math.ceil((base[r] * WALL_HP.cost * miss) / 100));
  return out;
}
// zoveel ms metselen aan pct % van de muur: een volledig herstel duurt even lang als het huidige niveau bouwen
export const wallFixTime = (s, pct, speed = 1) => (buildTime(s, 'wall', Math.max(1, bLevel(s, 'wall')), speed) * pct) / 100;
// zoveel ms tot de muur weer heel is: het betaalde herstel, en daarna vanzelf (0 = ze is heel). all = alsof ook de rest betaald is
export function wallWholeIn(s, speed = 1, all = false) {
  const miss = 100 - wallCond(s);
  const paid = all ? miss : Math.min(miss, s.wallFix || 0);
  return wallFixTime(s, paid, speed) + ((miss - paid) / (WALL_HP.regen * speed)) * 3600000;
}

export function checkRepairWall(s) {
  if (!bLevel(s, 'wall')) return 'Je hebt geen stadsmuur.';
  const cost = wallRepairCost(s);
  if (!cost) return s.wallFix ? 'Je muur wordt al hersteld.' : 'Je muur is niet beschadigd.';
  if (!canAfford(s.res, cost)) return 'Niet genoeg grondstoffen.';
  return null;
}

export function doRepairWall(s) {
  const err = checkRepairWall(s);
  if (err) throw new GameError(err);
  pay(s.res, wallRepairCost(s));
  s.wallFix = 100 - wallCond(s);
}

export function checkPlaceWalls(s, tiles) {
  const L = bLevel(s, 'wall');
  if (!L) return 'Bouw eerst de stadsmuur (niveau 1) via het muurpaneel.';
  if (!Array.isArray(tiles) || !tiles.length) return 'Kies waar de muur moet komen.';
  if (tiles.length > WALL_TILE.maxPerOrder) return `Maximaal ${WALL_TILE.maxPerOrder} muurstukken tegelijk.`;
  const p = plannedWalls(s);
  const cl = clearedSet(s); const occ = occupied(s); const walls = wallSet(p);
  const seen = new Set();
  for (const t of tiles) {
    const [i, j] = t;
    if (!Number.isInteger(i) || !Number.isInteger(j)) return 'Ongeldige plaats.';
    if (!isBuildable(s, i, j, cl)) return 'Muren kan je enkel op je eigen bouwgrond zetten.';
    if (occ.has(`${i},${j}`)) return 'Daar staat al een gebouw.';
    if (walls.has(tileIndex(i, j)) || seen.has(`${i},${j}`)) return 'Daar staat al een muur.';
    seen.add(`${i},${j}`);
  }
  if (wallCount(s) + tiles.length > wallCap(s)) return capMsg(s, tiles.length);
  if (!canAfford(s.res, wallTileCost(s), tiles.length)) return 'Niet genoeg grondstoffen voor zoveel muur.';
  const after = wallSet(p);
  for (const [i, j] of tiles) after.add(tileIndex(i, j));
  if (!(p.gates || []).length && insideSet(s, after)) return 'Zo is je stad helemaal dicht zonder poort. Maak eerst een poort (2 tegels breed) in een recht stuk muur.';
  if (innerWall(after) >= 0) return LAYER_MSG;
  return null;
}

// de muurstukken komen in de rij van de metselaars (s.wq)
export function doPlaceWalls(s, tiles, now = s.t, speed = 1) {
  const err = checkPlaceWalls(s, tiles);
  if (err) throw new GameError(err);
  pay(s.res, wallTileCost(s), tiles.length);
  const L = wallTileLevel(s); const ms = wallTileTime(s, speed);
  addWallWork(s, tiles.map(([i, j]) => ({ t: [tileIndex(i, j)], ms, l: [L] })), now);
}

// Muurstukken (en poorten) afbreken. Wat nog in aanbouw is, wordt geannuleerd: alles wat het kostte, komt terug.
export function doRemoveWalls(s, tiles, now = s.t) {
  const rm = new Set((tiles || []).filter((t) => Array.isArray(t) && inTerr(t[0], t[1])).map(([i, j]) => tileIndex(i, j)));
  if (!rm.size) throw new GameError('Kies welke muur weg moet.');
  const jobs = wallQueue(s).filter((q) => q.t.some((x) => rm.has(x)));
  if (jobs.length) {
    const back = {};
    for (const q of jobs) { if (q.g) addCost(back, GATE.cost); for (const L of q.l) addCost(back, WALL_TILE.cost[L]); for (const x of q.t) rm.delete(x); }
    dropWallWork(s, jobs, now);
    addRes(s, back);
  }
  // een poort gaat altijd in zijn geheel weg
  for (const g of gateList(s)) if (g.tiles.some(([a, b]) => rm.has(tileIndex(a, b)))) for (const [a, b] of g.tiles) rm.add(tileIndex(a, b));
  s.walls = (s.walls || []).filter((x) => !rm.has(x));
  if (s.gates) s.gates = s.gates.filter((x) => !rm.has(x));
}

// ---------- muren verplaatsen (gratis) ----------
// Het rechte stuk muur (met de poorten erin) door tegel (i, j): langs x of langs y, het langste dat geen poort doorsnijdt.
export function wallRun(s, i, j) {
  const set = wallSet(s);
  const has = (a, b) => inTerr(a, b) && set.has(tileIndex(a, b));
  if (!has(i, j)) return [];
  const run = (dx, dy) => {
    const out = [[i, j]];
    for (let k = 1; has(i + dx * k, j + dy * k); k++) out.push([i + dx * k, j + dy * k]);
    for (let k = 1; has(i - dx * k, j - dy * k); k++) out.unshift([i - dx * k, j - dy * k]);
    return out;
  };
  const gl = gateList(s);
  const whole = (r) => { const k = new Set(r.map(([a, b]) => tileIndex(a, b))); return gl.every((g) => { const n = g.tiles.filter(([a, b]) => k.has(tileIndex(a, b))).length; return !n || n === g.tiles.length; }); };
  const cands = [run(1, 0), run(0, 1)].filter(whole).sort((a, b) => b.length - a.length);
  return cands[0] || [[i, j]];
}

// staat een (verplaatste) poort in een recht stuk muur, met aan beide kanten een muurstuk en geen hoek ernaast?
function gateFits(walls, gates, tl) {
  const any = (a, b) => inTerr(a, b) && (walls.has(tileIndex(a, b)) || gates.has(tileIndex(a, b)));
  const isW = (a, b) => inTerr(a, b) && walls.has(tileIndex(a, b));
  if (tl.length === 1) { const all = new Set([...walls, ...gates]); return !!gateAxis(all, tl[0][0], tl[0][1]); }
  const [a, b] = tl; const dx = b[0] - a[0]; const dy = b[1] - a[1];
  if (!isW(a[0] - dx, a[1] - dy) || !isW(b[0] + dx, b[1] + dy)) return false;
  return !tl.some(([u, v]) => any(u + dy, v + dx) || any(u - dy, v - dx));
}

// Verplaats muurstukken (en poorten in hun geheel) over (dx, dy). Een poort alleen verplaatsen: de oude opening wordt muur.
// Geeft de nieuwe { walls, gates } terug, of een foutmelding.
// Niet zolang de muur beschadigd is of er nog puin ligt: verplaatsen is gratis en meteen, dus dan stond een bres in één tel weer
// dicht. Ook niet terwijl er nog muurstukken in aanbouw zijn. wallMoveBlock = waarom het nu niet kan, of null.
export function wallMoveBlock(s) {
  if (s.wq) return 'Je metselaars zijn nog bezig: verplaatsen kan als alle muurstukken klaar zijn (of annuleer ze).';
  if (wallCond(s) < 100) return 'Je muur is beschadigd: verplaatsen kan pas als ze weer helemaal heel is.';
  if (breachLeft(s)) return 'Er ligt nog puin van je muur: dicht eerst de bres (in het muurpaneel).';
  return null;
}
export function planWallMove(s, tiles, dx, dy) {
  if (!bLevel(s, 'wall')) return 'Bouw eerst de stadsmuur.';
  const block = wallMoveBlock(s);
  if (block) return block;
  if (!Array.isArray(tiles) || !tiles.length) return 'Kies welke muur je wil verplaatsen.';
  if (tiles.length > WALL_TILE.maxPerOrder) return `Maximaal ${WALL_TILE.maxPerOrder} muurstukken tegelijk.`;
  if (!Number.isInteger(dx) || !Number.isInteger(dy) || (!dx && !dy) || Math.abs(dx) > T_W || Math.abs(dy) > T_W) return 'Kies een nieuwe plek voor de muur.';
  const walls = new Set(s.walls || []); const gates = new Set(s.gates || []);
  const src = new Set();
  for (const t of tiles) {
    if (!Array.isArray(t) || !Number.isInteger(t[0]) || !Number.isInteger(t[1]) || !inTerr(t[0], t[1])) return 'Ongeldige plaats.';
    const idx = tileIndex(t[0], t[1]);
    if (!walls.has(idx) && !gates.has(idx)) return 'Daar staat geen muur.';
    if (src.has(idx)) return 'Ongeldige plaats.';
    src.add(idx);
  }
  const moved = [];
  for (const g of gateList(s)) {
    const n = g.tiles.filter(([a, b]) => src.has(tileIndex(a, b))).length;
    if (n && n < g.tiles.length) return 'Een poort verplaats je in zijn geheel.';
    if (n) moved.push(g);
  }
  const gateOnly = moved.length > 0 && [...src].every((x) => gates.has(x));
  const nw = new Set(walls); const ng = new Set(gates);
  for (const x of src) { nw.delete(x); ng.delete(x); }
  if (gateOnly) for (const x of src) nw.add(x); // de oude opening wordt muur
  const cl = clearedSet(s); const occ = occupied(s);
  for (const x of src) {
    const { i, j } = tileOf(x); const a = i + dx; const b = j + dy;
    if (!inTerr(a, b) || !isBuildable(s, a, b, cl)) return 'Muren kan je enkel op je eigen bouwgrond zetten.';
    if (occ.has(`${a},${b}`)) return 'Daar staat een gebouw.';
    const t = tileIndex(a, b);
    if (ng.has(t)) return 'Daar staat al een poort.';
    if (nw.has(t) && !gateOnly) return 'Daar staat al een muur.';
    if (gates.has(x)) { nw.delete(t); ng.add(t); } else nw.add(t);
  }
  for (const g of moved) {
    if (!gateFits(nw, ng, g.tiles.map(([i, j]) => [i + dx, j + dy]))) return 'Een poort moet in een recht stuk muur staan, met aan beide kanten een muurstuk.';
  }
  if (!ng.size && insideSet(s, nw)) return 'Zo is je stad helemaal dicht zonder poort. Maak eerst een poort (2 tegels breed) in een recht stuk muur.';
  if (innerWall(new Set([...nw, ...ng])) >= 0) return LAYER_MSG;
  return { walls: [...nw], gates: [...ng] };
}

export function checkMoveWalls(s, tiles, dx, dy) {
  const p = planWallMove(s, tiles, dx, dy);
  return typeof p === 'string' ? p : null;
}

export function doMoveWalls(s, tiles, dx, dy) {
  const p = planWallMove(s, tiles, dx, dy);
  if (typeof p === 'string') throw new GameError(p);
  s.walls = p.walls;
  s.gates = p.gates;
}

export function buildRing(s) {
  return ringForAge(age(s));
}

// mag je op tegel (i, j) bouwen? (binnen het bouwvierkant van je tijdperk, of op gekapt bos)
export function isBuildable(s, i, j, cl = null) {
  if (ringOf(i, j) <= ringForAge(age(s))) return true;
  if (!s.terr || !inTerr(i, j)) return false;
  return (cl || clearedSet(s)).has(tileIndex(i, j));
}

// staat er (nog) een boom op tegel (i, j)?
export function hasTree(s, i, j, cl = null) {
  if (!s.terr || !inTerr(i, j)) return false;
  if (tileAt(territory(s.terr.seed), i, j) !== TILE.FOREST) return false;
  return !isBuildable(s, i, j, cl);
}

// kan je deze boom omhakken om bouwgrond te winnen? (grenst aan bouwgrond, niet te ver)
export function canChop(s, i, j) {
  const cl = clearedSet(s);
  if (!hasTree(s, i, j, cl)) return false;
  if (ringOf(i, j) > ringForAge(age(s)) + FIELD.clearReach) return false;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isBuildable(s, i + dx, j + dy, cl));
}

export function groupPos(g, t) {
  if (!g.pending || t >= g.t1) return { x: g.x1, y: g.y1 };
  if (t <= g.t0) return { x: g.x0, y: g.y0 };
  const f = (t - g.t0) / (g.t1 - g.t0);
  return { x: g.x0 + (g.x1 - g.x0) * f, y: g.y0 + (g.y1 - g.y0) * f };
}
export const groupSpeed = (g) => Math.min(...Object.keys(g.units).map((k) => FIELD.speed[k] || 1));
export const groupVision = (g) => Math.max(...Object.keys(g.units).map((k) => Math.max(FIELD.vision[k] || 3, Math.min(4.5, shootRange(k) + 0.4)))); // (een schutter ziet zo ver als hij schiet)
export const isVillagerGroup = (g) => Object.keys(g.units).every((k) => k === 'villager');

function withEx(s, fn) {
  const b = exDecode(s.terr.ex);
  fn(b);
  s.terr.ex = exEncode(b);
}

// Wat je rond je eigen stad altijd ziet: je bouwgrond (vierkant van je tijdperk, gekochte loten, gekapt bos), je muren
// en poorten en alles erbinnen, met een rand van FIELD.homeSight tegels. Daarbuiten begint de oorlogsmist, dus nooit
// binnen je eigen muren. Geeft een Uint8Array per tegel (1 = zichtbaar); gedeeld en gecachet: niet aanpassen.
const SIGHT_OFF = (() => {
  const r = FIELD.homeSight; const R = Math.ceil(r); const out = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= r * r) out.push([dx, dy]);
  return out;
})();
let sightCache = null;
export function homeSight(s) {
  const k = ringForAge(age(s));
  const tr = s.terr;
  const harbors = findType(s, 'harbor');
  const key = tr ? `${k}|${tr.seed}|${tr.cl.join()}|${JSON.stringify(tr.lots || [])}|${(s.walls || []).join()}|${(s.gates || []).join()}|${harbors.map((h) => `${h.x},${h.y}`).join()}` : `${k}`;
  if (sightCache && sightCache.key === key) return sightCache.vis;
  const src = new Uint8Array(T_W * T_W);
  for (let j = T_MIN; j < T_MAX; j++) for (let i = T_MIN; i < T_MAX; i++) if (ringOf(i, j) <= k) src[tileIndex(i, j)] = 1;
  if (tr) {
    for (const idx of clearedSet(s)) src[idx] = 1;
    const walls = wallSet(s);
    for (const idx of walls) if (idx >= 0 && idx < src.length) src[idx] = 1;
    const inside = insideSet(s, walls);
    if (inside) {
      for (const p of inside) {
        const [i, j] = p.split(',').map(Number);
        if (inTerr(i, j)) src[tileIndex(i, j)] = 1;
      }
    }
  }
  const vis = new Uint8Array(T_W * T_W);
  for (let idx = 0; idx < src.length; idx++) {
    if (!src[idx]) continue;
    const i = (idx % T_W) + T_MIN; const j = Math.floor(idx / T_W) + T_MIN;
    for (const [dx, dy] of SIGHT_OFF) if (inTerr(i + dx, j + dy)) vis[tileIndex(i + dx, j + dy)] = 1;
  }
  // rond het havenhuis (dat aan de rand van je gebied kan liggen) is er ook nooit mist: een vierkant van FISH.sight tegels
  if (tr) {
    const r = FISH.sight;
    for (const h of harbors) {
      for (let j = h.y - r; j <= h.y + r; j++) for (let i = h.x - r; i <= h.x + r; i++) if (inTerr(i, j)) vis[tileIndex(i, j)] = 1;
    }
  }
  sightCache = { key, vis };
  return vis;
}

// wat is er nu ontdekt (je eigen stad en de rand errond, plus wat lopende eenheden onderweg al zagen)
export function exploredNow(s, now) {
  const b = exDecode(s.terr ? s.terr.ex : '');
  if (s.terr) {
    const hs = homeSight(s);
    for (let k = 0; k < hs.length; k++) if (hs[k]) b[k >> 3] |= 1 << (k & 7);
  }
  for (const g of s.field || []) {
    const p = groupPos(g, now);
    if (g.pending) revealSegment(b, g.x0, g.y0, p.x, p.y, groupVision(g));
    else revealCircle(b, p.x, p.y, groupVision(g));
  }
  return b;
}

// het bouwvierkant en de bosrand errond zijn altijd zichtbaar
function autoReveal(s) {
  const want = ringForAge(age(s)) + 4;
  if (s.terr.rv >= want) return;
  withEx(s, (b) => {
    for (let j = T_MIN; j < T_MAX; j++) {
      for (let i = T_MIN; i < T_MAX; i++) {
        if (ringOf(i, j) > want) continue;
        const k = tileIndex(i, j);
        b[k >> 3] |= 1 << (k & 7);
      }
    }
  });
  s.terr.rv = want;
}

function wildRand(s, k) {
  let h = (s.terr.seed * 374761393 + k * 668265263 + 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function pushLog(s, t, kind, text) {
  s.terr.lid++;
  s.terr.log.push({ id: s.terr.lid, t, kind, text });
  if (s.terr.log.length > 12) s.terr.log.shift();
}

function addRes(s, res) {
  const cap = capacity(s);
  for (const r of RES) {
    const a = res[r] || 0;
    if (a > 0) s.res[r] = Math.max(s.res[r], Math.min(cap, s.res[r] + a));
  }
}

const ageMult = (s) => 1 + 0.5 * (age(s) - 1);
const scaleRes = (res, m) => Object.fromEntries(Object.entries(res).map(([k, v]) => [k, Math.round(v * m)]));
const resText = (res) => Object.entries(res).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${({ food: 'voedsel', wood: 'hout', stone: 'steen', gold: 'goud' })[k]}`).join(', ');

export function depositById(s, id) {
  return territory(s.terr.seed).deposits.find((d) => d.id === id) || null;
}
export function depLeft(s, d) {
  const v = s.terr.dep[d.id];
  return v === undefined ? WILD.deposits[d.kind].amount : v;
}
// Een lege bron: hout en voedsel groeien na een tijd terug, goud en steen niet (dan null, zodat we het niet opnieuw nakijken).
// s.terr.back[id] = { k: soort, from, at }: leeg sinds from, weer vol op at (een gebeurtenis in advance()). s.terr.bn = hoe vaak er al
// geloot werd, zodat elke keer anders is maar browser en server hetzelfde uitkomen.
function sprout(s, d, t, speed) {
  const back = s.terr.back || (s.terr.back = {});
  if (!d) return;
  const hours = WILD.deposits[d.kind].regrow;
  if (!hours) { back[d.id] = null; return; }
  s.terr.bn = (s.terr.bn || 0) + 1;
  back[d.id] = { k: d.kind, from: t, at: t + Math.round(((hours[0] + (hours[1] - hours[0]) * wildRand(s, 1000 + s.terr.bn)) * 3600000) / speed) };
}
function regrown(s, id, t) {
  const b = s.terr.back[id];
  delete s.terr.back[id];
  delete s.terr.dep[id]; // weer de volle voorraad
  pushLog(s, t, 'dep', WILD.deposits[b.k].back);
}
// groeit deze lege bron terug? { from, at, p } met p = hoe ver ze is (0..1), of null
export function depGrowth(s, d, now = s.t) {
  const b = s.terr.back && s.terr.back[d.id];
  return b ? { from: b.from, at: b.at, p: Math.max(0, Math.min(1, (now - b.from) / Math.max(1, b.at - b.from))) } : null;
}
// opbrengst per dorpeling per uur aan een wilde bron: FIELD.gatherEff keer de stad (zelfde tijdperk- en gebouwbonus)
export function gatherPerHour(s, speed) {
  const mult = (1 + 0.1 * (age(s) - 1)) * speed * FIELD.gatherEff;
  const bo = boost(s);
  return (r) => GATHER_RATE[r] * mult * (1 + bo[r]);
}
// hoeveel er in een wilde bron zat vóór iemand eraan begon
export const depTotal = (d) => WILD.deposits[d.kind].amount;
// Een bron op tijdstip now (de browser tekent tussen twee berekeningen in): voorraad, totaal, dorpelingen aan het werk,
// opbrengst per uur en wanneer ze leeg is (null als niemand verzamelt).
export function depositInfo(s, d, speed, now = s.t) {
  const n = gatherers(s).get(d.id) || 0;
  const rate = n ? gatherPerHour(s, speed)(WILD.deposits[d.kind].res) * n : 0;
  const left0 = depLeft(s, d);
  const left = Math.max(0, left0 - (rate * Math.max(0, now - s.t)) / 3600000);
  return { total: depTotal(d), left, n, rate, end: rate > 0 ? s.t + Math.ceil((left0 / rate) * 3600000) : null };
}
function gatherers(s) {
  const out = new Map();
  for (const g of s.field || []) {
    if (!g.work || g.work.type !== 'gather') continue;
    out.set(g.work.id, (out.get(g.work.id) || 0) + (g.units.villager || 0));
  }
  return out;
}
function gatherAccrue(s, dt, speed) {
  const extra = {};
  if (!s.terr || !s.field || !s.field.length) return extra;
  const per = gatherPerHour(s, speed);
  for (const [id, n] of gatherers(s)) {
    const d = depositById(s, id);
    if (!d) continue;
    const res = WILD.deposits[d.kind].res;
    const amt = Math.min(depLeft(s, d), per(res) * n * dt);
    s.terr.dep[d.id] = depLeft(s, d) - amt;
    extra[res] = (extra[res] || 0) + amt;
  }
  return extra;
}

// Het barbarenkamp rond je stad is bedoeld als vrij makkelijke buit: ongeveer evenveel soldaten als barbaren volstaat.
// Maar het groeit elke dag dat je het met rust laat (x1 bij het (her)opbouwen, tot WILD.camp.growMax), en dan worden ook
// de overvallen op je dorp groter en vaker.
const campDays = (s, t) => {
  const c = s.terr.camp;
  return c.since == null ? 0 : Math.max(0, t - c.since) / (c.day || 86400000);
};
export function campGrowth(s, t = s.t) {
  return Math.round((1 + Math.min(WILD.camp.growMax - 1, WILD.camp.growPerDay * campDays(s, t))) * 100) / 100;
}
// kans op een overval bij elke controle (om de WILD.raid.checkHours)
export function raidChance(s, t = s.t) {
  const R = WILD.raid;
  return Math.min(R.maxChance, R.chance + R.chancePerDay * campDays(s, t));
}
export const campSize = (s, t = s.t) => Math.round((2 + 2 * age(s)) * campGrowth(s, t)) - (s.terr.camp.loss || 0);
export const raidSize = (s, t = s.t) => Math.min(WILD.raid.max, Math.round((3 + age(s) * 2.5) * campGrowth(s, t)));
// de overval die nu naar je dorp trekt (of die je zelf aan het uitvechten bent)
export const raidNow = (s) => (s && s.terr && s.terr.camp.raid) || null;
export const boarAlive = (s, id, t) => (s.terr.boar[id] || 0) <= t;
// gedood maar nog niet geslacht: het ligt er tot een groep het slacht (of tot er een nieuw dier rondloopt)
export const preyLies = (s, id, t) => !!(s.terr.prey && s.terr.prey[id]) && !boarAlive(s, id, t);
// waar ligt het? (waar het viel: het kan je soldaten een heel eind achternagezeten hebben)
export const preyAt = (s, b) => { const p = s.terr.prey && s.terr.prey[b.id]; return Array.isArray(p) ? { x: p[0], y: p[1] } : { x: b.x, y: b.y }; };
export const campAlive = (s, t) => s.terr.camp.down <= t;

function nextWildEvent(s, speed) {
  let ev = null;
  const take = (t, e) => { if (!ev || t < ev.t) ev = { t, ...e }; };
  for (const g of s.field) {
    if (g.pending) {
      take(g.t1, { kind: 'arrive', g });
      const ta = aggroTime(s, g);
      if (ta != null) take(ta, { kind: 'ambush', g });
      const tn = nearTime(s, g);
      if (tn != null) take(tn, { kind: 'near', g });
    }
    if (g.work && g.work.type === 'chop') take(g.work.end, { kind: 'chopped', g });
    if (g.work && g.work.type === 'cut') take(g.work.end, { kind: 'cut', g });
  }
  for (const f of s.terr.fights || []) if (f.hit) take(f.hit + SKIRMISH.healMs, { kind: 'mend', f });
  const gs = gatherers(s);
  if (gs.size) {
    const per = gatherPerHour(s, speed);
    for (const [id, n] of gs) {
      const d = depositById(s, id);
      if (!d || !n) continue;
      const rate = per(WILD.deposits[d.kind].res) * n;
      take(s.t + Math.ceil((depLeft(s, d) / rate) * 3600000), { kind: 'depleted', id });
    }
  }
  if (s.terr.back) for (const id of Object.keys(s.terr.back)) if (s.terr.back[id]) take(s.terr.back[id].at, { kind: 'regrown', id });
  const c = s.terr.camp;
  if (c.raid) take(c.raid.battle ? c.raid.bt + WILD.raid.liveMs : c.raid.at, { kind: 'raidHit' });
  else if (c.next != null) take(c.next, { kind: 'raid' });
  return ev;
}

function applyWildEvent(s, ev, speed) {
  if (ev.kind === 'arrive') fieldArrive(s, ev.g, ev.t, speed);
  else if (ev.kind === 'ambush') engage(s, ev.g, { type: 'camp', id: 0 }, ev.t, true);
  else if (ev.kind === 'near') engage(s, ev.g, { type: ev.g.order.type, id: ev.g.order.id || 0 }, ev.t);
  else if (ev.kind === 'mend') mendFoes(s, ev.f, ev.t);
  else if (ev.kind === 'chopped') chopDone(s, ev.g, ev.t);
  else if (ev.kind === 'cut') cutDone(s, ev.g, ev.t);
  else if (ev.kind === 'depleted') depleted(s, ev.id, ev.t, speed);
  else if (ev.kind === 'regrown') regrown(s, ev.id, ev.t);
  else if (ev.kind === 'raid') raidStart(s, ev.t);
  else if (ev.kind === 'raidHit') raidAuto(s, ev.t);
}

// pace = optioneel trager tempo (tegels/s), zodat een heel leger samen aankomt
function setPath(g, from, to, t, pace = null) {
  const sp = pace ? Math.min(groupSpeed(g), Math.max(0.3, pace)) : groupSpeed(g);
  g.x0 = from.x; g.y0 = from.y; g.x1 = to.x; g.y1 = to.y;
  g.t0 = t;
  g.t1 = t + Math.max(300, Math.round((Math.hypot(to.x - from.x, to.y - from.y) / sp) * 1000));
  g.pending = true;
}

// ---------- routes in je gebied ----------
// Niemand loopt over water of door een muur; een poort is een doorgang (de deuren gaan open). Een route = A* over de
// tegels (8 richtingen, geen hoeken afsnijden langs een hindernis), daarna zo weinig mogelijk tussenstops waar je
// rechtdoor kan. Puur en deterministisch (zelfde uitkomst in browser en server); geen Math.hypot.
// b = { v: per tegel 0 = nog niet bekeken, 1 = vrij, 2 = geblokkeerd; terr }: of er water ligt, wordt per tegel pas uitgerekend als een route
// er langs komt (het hele gebied kost de server meer dan zijn ±10 ms rekentijd per verzoek).
let blockCache = null;
function blockGrid(s) {
  const key = `${s.terr.seed}|${(s.walls || []).join()}|${(s.gates || []).join()}`;
  if (blockCache && blockCache.key === key) return blockCache.b;
  const v = new Uint8Array(T_W * T_W);
  for (const w of s.walls || []) if (w >= 0 && w < v.length) v[w] = 2;
  for (const w of s.gates || []) if (w >= 0 && w < v.length) v[w] = 1;
  const b = { v, terr: territory(s.terr.seed) };
  blockCache = { key, b };
  return b;
}
function blockedAt(b, i, j) {
  if (!inTerr(i, j)) return true;
  const k = tileIndex(i, j);
  if (!b.v[k]) b.v[k] = waterAt(b.terr, i, j) ? 2 : 1;
  return b.v[k] === 2;
}

// raakt het lijnstuk een geblokkeerde tegel? (elke tegel waar het door gaat; precies door een hoek = beide buren)
// skip = tegel die mag (waar de groep nu staat, ook als daar intussen een muur kwam)
function segFree(b, x0, y0, x1, y1, skip = -1) {
  let i = Math.floor(x0); let j = Math.floor(y0);
  const ie = Math.floor(x1); const je = Math.floor(y1);
  const dx = x1 - x0; const dy = y1 - y0;
  const si = dx > 0 ? 1 : dx < 0 ? -1 : 0; const sj = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const tdx = si ? si / dx : Infinity; const tdy = sj ? sj / dy : Infinity;
  let tx = si ? ((si > 0 ? i + 1 : i) - x0) / dx : Infinity;
  let ty = sj ? ((sj > 0 ? j + 1 : j) - y0) / dy : Infinity;
  const bad = (a, c) => blockedAt(b, a, c) && !(inTerr(a, c) && tileIndex(a, c) === skip);
  for (let n = 0; n < 4 * T_W; n++) {
    if (bad(i, j)) return false;
    if (i === ie && j === je) return true;
    if (tx < ty - 1e-9) { i += si; tx += tdx; } else if (ty < tx - 1e-9) { j += sj; ty += tdy; } else {
      if (bad(i + si, j) || bad(i, j + sj)) return false;
      i += si; j += sj; tx += tdx; ty += tdy;
    }
  }
  return true;
}

// rechtdoor van a naar c, met wat ruimte opzij (niet rakelings langs een muur of de oever)
function clearLine(b, a, c, skip) {
  if (!segFree(b, a.x, a.y, c.x, c.y, skip)) return false;
  const dx = c.x - a.x; const dy = c.y - a.y; const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 0.7) return true;
  const ux = dx / len; const uy = dy / len; const px = -uy * 0.22; const py = ux * 0.22;
  const ax = a.x + ux * 0.35; const ay = a.y + uy * 0.35; const cx = c.x - ux * 0.35; const cy = c.y - uy * 0.35;
  return segFree(b, ax + px, ay + py, cx + px, cy + py, skip) && segFree(b, ax - px, ay - py, cx - px, cy - py, skip);
}

const SQ2 = 1.4142135623730951;
const DIRS8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];
function octile(i, j, gi, gj) { const a = Math.abs(i - gi); const c = Math.abs(j - gj); return Math.max(a, c) + (SQ2 - 1) * Math.min(a, c); }

// A* van tegel (si, sj) naar (gi, gj); lukt dat niet (ingesloten), dan naar de bereikbare tegel die er het dichtst bij ligt.
// Vaste werkgeheugens (typed arrays) en een eigen hoop: snel genoeg voor een heel leger in één verzoek op de server.
const AN = T_W * T_W;
const A_G = new Float64Array(AN); const A_CAME = new Int32Array(AN); const A_DONE = new Uint8Array(AN);
const H_F = new Float64Array(AN * 8); const H_H = new Float64Array(AN * 8); const H_K = new Int32Array(AN * 8);
let hn = 0;
function hLess(a, c) { return H_F[a] < H_F[c] || (H_F[a] === H_F[c] && (H_H[a] < H_H[c] || (H_H[a] === H_H[c] && H_K[a] < H_K[c]))); }
function hSwap(a, c) {
  let x = H_F[a]; H_F[a] = H_F[c]; H_F[c] = x;
  x = H_H[a]; H_H[a] = H_H[c]; H_H[c] = x;
  const y = H_K[a]; H_K[a] = H_K[c]; H_K[c] = y;
}
function hPush(f, h, k) {
  let c = hn++; H_F[c] = f; H_H[c] = h; H_K[c] = k;
  while (c > 0) { const p = (c - 1) >> 1; if (!hLess(c, p)) break; hSwap(c, p); c = p; }
}
function hPop() {
  const k = H_K[0]; hn--;
  if (hn > 0) {
    H_F[0] = H_F[hn]; H_H[0] = H_H[hn]; H_K[0] = H_K[hn];
    let c = 0;
    for (;;) { const l = 2 * c + 1; const r = l + 1; let m = c; if (l < hn && hLess(l, m)) m = l; if (r < hn && hLess(r, m)) m = r; if (m === c) break; hSwap(c, m); c = m; }
  }
  return k;
}
// ligt het doel op water of een muur: de dichtstbijzijnde vrije tegel (ringen eromheen, vaste volgorde)
function freeNear(b, gi, gj) {
  if (!blockedAt(b, gi, gj)) return [gi, gj];
  for (let r = 1; r < T_W; r++) {
    let best = null; let bd = Infinity;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r || blockedAt(b, gi + di, gj + dj)) continue;
        const d = di * di + dj * dj;
        if (d < bd) { bd = d; best = [gi + di, gj + dj]; }
      }
    }
    if (best) return best;
  }
  return [gi, gj];
}
function aStar(b, si, sj, gi0, gj0) {
  const [gi, gj] = freeNear(b, Math.max(T_MIN, Math.min(T_MAX - 1, gi0)), Math.max(T_MIN, Math.min(T_MAX - 1, gj0)));
  A_G.fill(Infinity); A_CAME.fill(-1); A_DONE.fill(0); hn = 0;
  const start = tileIndex(si, sj); const goal = tileIndex(gi, gj);
  A_G[start] = 0;
  const h0 = octile(si, sj, gi, gj);
  hPush(h0, h0, start);
  let best = start; let bestH = h0;
  while (hn > 0) {
    const k = hPop();
    if (A_DONE[k]) continue;
    A_DONE[k] = 1;
    const i = (k % T_W) + T_MIN; const j = ((k - (k % T_W)) / T_W) + T_MIN;
    const h = octile(i, j, gi, gj);
    if (h < bestH || (h === bestH && A_G[k] < A_G[best])) { best = k; bestH = h; }
    if (k === goal) break;
    for (let d = 0; d < 8; d++) {
      const D = DIRS8[d]; const di = D[0]; const dj = D[1];
      const ni = i + di; const nj = j + dj;
      if (blockedAt(b, ni, nj)) continue;
      if (di && dj && (blockedAt(b, i + di, j) || blockedAt(b, i, j + dj))) continue;
      const nk = tileIndex(ni, nj);
      const ng = A_G[k] + D[2];
      if (A_DONE[nk] || ng >= A_G[nk]) continue;
      if (hn >= H_K.length) continue; // kan niet: elke tegel komt hooguit 8 keer in de hoop
      A_G[nk] = ng; A_CAME[nk] = k;
      const nh = octile(ni, nj, gi, gj);
      hPush(ng + nh, nh, nk);
    }
  }
  const path = [];
  for (let k = best; k !== -1; k = A_CAME[k]) path.push(k);
  path.reverse();
  return { path, reached: best === tileIndex(Math.max(T_MIN, Math.min(T_MAX - 1, gi0)), Math.max(T_MIN, Math.min(T_MAX - 1, gj0))) };
}

// De route van 'from' naar 'to': een lijst tussenstops (zonder 'from'), de laatste is het eindpunt. Ligt 'to' in het water
// of is het niet te bereiken, dan eindigt de route zo dicht mogelijk erbij.
export function routeTo(s, from, to) {
  if (!s.terr) return [{ x: to.x, y: to.y }];
  return routeOn(blockGrid(s), from, to).pts;
}
// idem op een eigen rooster (zie fightGrid): { pts, ok } met ok = het doel is echt te bereiken
function routeOn(b, from, to) {
  const si = Math.floor(from.x); const sj = Math.floor(from.y);
  const skip = inTerr(si, sj) ? tileIndex(si, sj) : -1;
  if (clearLine(b, from, to, skip)) return { pts: [{ x: to.x, y: to.y }], ok: true };
  const { path, reached } = aStar(b, si, sj, Math.floor(to.x), Math.floor(to.y));
  let end = { x: to.x, y: to.y };
  if (!reached) {
    const t = tileOf(path[path.length - 1]);
    end = { x: Math.min(t.i + 0.8, Math.max(t.i + 0.2, to.x)), y: Math.min(t.j + 0.8, Math.max(t.j + 0.2, to.y)) };
  }
  // tegelmiddens van de route (zonder de begintegel), het eindpunt in plaats van het laatste midden
  const pts = path.slice(1).map((k) => { const t = tileOf(k); return { x: t.i + 0.5, y: t.j + 0.5 }; });
  if (pts.length) pts[pts.length - 1] = end; else pts.push(end);
  // zo ver mogelijk rechtdoor: enkel de bochten blijven over
  const out = [];
  let a = from; let i = 0;
  while (i < pts.length) {
    let k = i;
    for (let m = pts.length - 1; m > i; m--) if (clearLine(b, a, pts[m], a === from ? skip : -1)) { k = m; break; }
    out.push(pts[k]); a = pts[k]; i = k + 1;
  }
  return { pts: out.map((p) => ({ x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 })), ok: reached };
}

// lopen van 'from' naar 'dest' langs een route rond water en muren (door een poort naar buiten of binnen)
function travel(s, g, from, dest, t, pace = null) {
  if (pace) g.pace = pace; else delete g.pace;
  const pts = routeTo(s, from, dest);
  const first = pts.shift();
  if (pts.length) g.via = pts; else delete g.via;
  setPath(g, from, first, t, pace);
}

function goHome(s, g, t) {
  const d = tcDoor();
  g.order = { type: 'home' };
  g.work = null;
  travel(s, g, { x: g.x1, y: g.y1 }, { x: d.gx, y: d.gy }, t);
}

function disband(s, g) {
  for (const k of Object.keys(g.units)) {
    const n = g.units[k];
    if (!n) continue;
    if (k === 'villager') {
      for (let i = 0; i < n; i++) {
        if (g.job && g.job !== 'idle' && (s.villagers[g.job] || 0) < (slots(s)[g.job] || 0)) s.villagers[g.job] = (s.villagers[g.job] || 0) + 1;
        else s.villagers.idle++;
      }
    } else s.units[k] = (s.units[k] || 0) + n;
  }
  s.field = s.field.filter((x) => x !== g);
}

function fieldArrive(s, g, t, speed) {
  withEx(s, (b) => revealSegment(b, g.x0, g.y0, g.x1, g.y1, groupVision(g)));
  // tussenstop (een poort): gewoon verder naar het volgende punt, met dezelfde opdracht
  if (g.via && g.via.length) {
    const next = g.via.shift();
    if (!g.via.length) delete g.via;
    setPath(g, { x: g.x1, y: g.y1 }, next, t, g.pace || null);
    return;
  }
  g.pending = false;
  g.x0 = g.x1; g.y0 = g.y1; g.t0 = g.t1;
  const o = g.order || {};
  g.order = null;
  if (o.type === 'home') { disband(s, g); return; }
  if (o.type === 'gather') {
    const d = depositById(s, o.id);
    if (d && depLeft(s, d) > 0) g.work = { type: 'gather', id: d.id };
    else goHome(s, g, t);
    return;
  }
  if (o.type === 'chop') {
    if (canChop(s, o.i, o.j)) g.work = { type: 'chop', i: o.i, j: o.j, end: t + FIELD.chopMs };
    else goHome(s, g, t);
    return;
  }
  if (o.type === 'prey') {
    if (preyLies(s, o.id, t)) g.work = { type: 'cut', id: o.id, end: t + WILD.boar.cutMs };
    else if (isVillagerGroup(g)) goHome(s, g, t);
    return;
  }
  if (foeThere(s, o, t)) { g.order = o; engage(s, g, { type: o.type, id: o.id || 0 }, t); }
}

function chopDone(s, g, t) {
  const w = g.work;
  g.work = null;
  if (canChop(s, w.i, w.j)) {
    s.terr.cl.push(tileIndex(w.i, w.j));
    addRes(s, { wood: FIELD.chopWood });
  }
  goHome(s, g, t);
}

// het gedode dier is geslacht: voedsel erbij. Dorpelingen gaan daarna naar huis, soldaten blijven (klaar voor het volgende dier).
function cutDone(s, g, t) {
  const id = g.work.id;
  g.work = null;
  if (preyLies(s, id, t)) {
    delete s.terr.prey[id];
    addRes(s, WILD.boar.loot);
    pushLog(s, t, 'boar', `${beastOf(s.civ).name} geslacht: +${resText(WILD.boar.loot)}.`);
    // wie er nog mee bezig was, is ook klaar
    for (const o of s.field.slice()) if (o !== g && o.work && o.work.type === 'cut' && o.work.id === id) { o.work = null; if (isVillagerGroup(o)) goHome(s, o, t); }
  }
  if (isVillagerGroup(g)) goHome(s, g, t);
}

function depleted(s, id, t, speed) {
  const d = depositById(s, id);
  s.terr.dep[id] = 0;
  for (const g of [...s.field]) if (g.work && g.work.type === 'gather' && g.work.id === id) goHome(s, g, t);
  if (!d) return;
  sprout(s, d, t, speed);
  pushLog(s, t, 'dep', WILD.deposits[d.kind].gone || `${WILD.deposits[d.kind].name} is helemaal ontgonnen.`);
}

// ---------- gevechten in je gebied (mannetje per mannetje, met echte plaatsen: zie skirmish.js) ----------

const isFoe = (type) => type === 'boar' || type === 'camp' || type === 'deer';
// is de vijand van dit bevel er (nog)?
const foeThere = (s, o, t) => (o.type === 'boar' ? boarAlive(s, o.id, t) : o.type === 'camp' ? campAlive(s, t) : o.type === 'deer' && deerHeld(s));
export const fightOf = (s, type, id = 0) => (s.terr.fights || []).find((f) => f.foe.type === type && (f.foe.id || 0) === (id || 0)) || null;
// waar woont hij?
function foeHome(s, type, id) {
  const terr = territory(s.terr.seed);
  return type === 'boar' ? terr.boars.find((b) => b.id === id) || null : type === 'camp' ? terr.camp : (s.xm && s.xm.deer) || null;
}

// wanneer loopt g op haar huidige weg binnen R tegels van c? (null = niet, of ze is er al)
function reachTime(g, c, R) {
  const dx = g.x1 - g.x0; const dy = g.y1 - g.y0;
  const fx = g.x0 - c.x; const fy = g.y0 - c.y;
  const c0 = fx * fx + fy * fy - R * R;
  if (c0 <= 0) return null;
  const A = dx * dx + dy * dy;
  if (A === 0) return null;
  const B = 2 * (fx * dx + fy * dy);
  const disc = B * B - 4 * A * c0;
  if (disc < 0) return null;
  const u = (-B - Math.sqrt(disc)) / (2 * A);
  return u < 0 || u > 1 ? null : Math.round(g.t0 + (g.t1 - g.t0) * u);
}

// wanneer komt een lopende groep binnen het bereik van het barbarenkamp? (null = niet; wie erbinnen vertrekt, mag weg)
function aggroTime(s, g) {
  if (g.fight || !s.terr) return null;
  const c = territory(s.terr.seed).camp;
  const t = c ? reachTime(g, c, FIELD.aggro) : null;
  return t != null && campAlive(s, t) ? t : null;
}
// wanneer is een groep die aanvalt zo dicht bij haar doelwit dat haar soldaten elk apart gaan vechten?
function nearTime(s, g) {
  const o = g.order;
  if (g.fight || !o || !isFoe(o.type)) return null;
  const f = fightOf(s, o.type, o.id);
  if (f && f.on) return null; // de vijand is niet thuis: zie joinFights
  const h = foeHome(s, o.type, o.id);
  const t = h ? reachTime(g, h, SKIRMISH.near) : null;
  return t != null && foeThere(s, o, t) ? t : null;
}

// Waar staan de barbaren in hun kamp? [x, y, uitzicht] t.o.v. het midden, in tegels (ook het beeld gebruikt dit).
export const CAMP_SPOTS = [[-0.28, 0.93, 0], [0.85, -0.2, 2], [-0.41, -0.73, 4], [0.37, 0.93, 1], [0.41, -1.06, 3], [-0.98, 0.65, 5],
  [0.97, 0.49, 1], [-0.93, -0.04, 2], [1.14, -0.65, 4], [-0.57, 1.38, 3], [0.16, 0.16, 5], [0.24, -0.57, 0]];
// de vijand op zijn plaats thuis (een gevecht dat al bezig was, houdt wie er nog leeft, met zijn wonden)
function foeSide(s, foe, t) {
  const h = foeHome(s, foe.type, foe.id);
  const n = foe.type === 'boar' ? 1 : Math.max(1, foe.type === 'deer' ? s.xm.deer.n : campSize(s, t));
  const at = (i) => {
    if (foe.type === 'boar') return [h.x, h.y];
    const m = Math.min(12, n); const a = (i / m) * Math.PI * 2 + 0.5; const r = 1.15 + (i % 2) * 0.28 + Math.floor(i / m) * 0.45;
    const [dx, dy] = foe.type === 'camp' && i < 12 ? CAMP_SPOTS[i] : [Math.cos(a) * r, Math.sin(a) * r];
    for (const k of [1, 0.6, 0.3]) { // (een kamp kan aan een meer liggen: niemand staat in het water)
      const x = Math.round((h.x + dx * k) * 100) / 100; const y = Math.round((h.y + dy * k) * 100) / 100;
      if (inTerr(Math.floor(x), Math.floor(y)) && !waterAt(territory(s.terr.seed), Math.floor(x), Math.floor(y))) return [x, y];
    }
    return [h.x, h.y];
  };
  return combatants({ [foe.type === 'boar' ? 'boar' : 'barbarian']: n }).map((u, i) => { const [x, y] = at(i); return { i: 0, n: i + 1, ...u, x, y, hx: x, hy: y }; });
}

// Een groep begint te vechten, of sluit aan bij een gevecht tegen dezelfde vijand. ambush = ze liep te dicht bij het barbarenkamp:
// de barbaren stormen naar buiten, maar wie ergens heen moest, loopt gewoon verder (weglopen kan dus).
function engage(s, g, foe, t, ambush = false) {
  const terr = s.terr;
  if (!terr.fights) terr.fights = [];
  let f = fightOf(s, foe.type, foe.id);
  if (!f) {
    terr.fid = (terr.fid || 0) + 1;
    // (t0 en end: een browser die nog oude code draait, struikelt anders over dit gevecht)
    f = { v: SKIRMISH.v, id: terr.fid, foe, t0: t, end: t + 1e12, n: 0, on: 0, cb: t, hit: 0, a: [], b: foeSide(s, foe, t) };
    for (const u of f.b) u.i = ++f.n;
    terr.fights.push(f);
  } else if (foe.type === 'camp' && !f.on && !f.a.length) {
    // intussen groeide het kamp: de nieuwkomers erbij
    for (const u of foeSide(s, foe, t).slice(f.b.length)) f.b.push({ ...u, i: ++f.n });
  }
  f.ma = 1 + COMBAT.smithyBonus * bLevel(s, 'smithy');
  f.jt = t;
  if (ambush && f.on !== 1) { f.on = 1; f.up = t; }
  const p = groupPos(g, t);
  const to = g.pending ? (g.via && g.via.length ? g.via[g.via.length - 1] : { x: g.x1, y: g.y1 }) : null;
  if (g.pending) withEx(s, (b) => revealSegment(b, g.x0, g.y0, p.x, p.y, groupVision(g)));
  // iedereen op zijn plaats rond het midden van de groep
  const G = fightGrid(s); const list = combatants(g.units, g.hp);
  list.forEach((u, o) => {
    const [ox, oy] = slotOf(o, list.length); let x = Math.round((p.x + ox) * 1000) / 1000; let y = Math.round((p.y + oy) * 1000) / 1000;
    if (blockedAt(G.us, Math.floor(x), Math.floor(y))) { x = Math.round(p.x * 1000) / 1000; y = Math.round(p.y * 1000) / 1000; }
    f.a.push({ i: ++f.n, ...u, g: g.id, o, x, y });
  });
  g.fight = f.id; g.work = null;
  Object.assign(g, { x0: p.x, y0: p.y, x1: p.x, y1: p.y, t0: t, t1: t, pending: false, sx: p.x, sy: p.y }); delete g.via; delete g.mv; delete g.rt;
  if (attacks(g, f)) return;
  if (to) fightMove(s, g, f, to, t); else g.order = null;
}

// een groep in een gevecht loopt ergens heen (weglopen, afstand houden): iedereen naar zijn eigen plek rond (x, y)
function fightMove(s, g, f, to, t) {
  const mine = f.a.filter((u) => u.g === g.id);
  fightOrder(f, g.id);
  delete g.rt;
  const p = mine.length ? centerOf(mine) : { x: g.x1, y: g.y1 };
  g.mv = { p: routeOn(fightGrid(s).us, p, to).pts.map((q) => [q.x, q.y]), d: [to.x, to.y], n: mine.length };
  f.jt = t;
}

// Waar kan je in een gevecht lopen? us = je soldaten (niet door water, muren of gebouwen; een poort gaat open), foe = de vijand (een poort
// blijft dicht). Bewaard tot er iets verandert: of er water ligt, kost de server rekentijd (blockedAt).
let fightCache = null;
function fightGrid(s) {
  const key = `${s.terr.seed}|${(s.walls || []).join()}|${(s.gates || []).join()}|${s.buildings.map((b) => (isPlaced(b) ? `${b.type}${b.x},${b.y}` : '')).join()}`;
  if (fightCache && fightCache.key === key) return fightCache;
  const terr = territory(s.terr.seed); const v = new Uint8Array(T_W * T_W); const w = new Uint8Array(T_W * T_W);
  const put = (k, a, b) => { if (k >= 0 && k < v.length) { v[k] = a; w[k] = b; } };
  for (const b of s.buildings) {
    if (!isPlaced(b) || b.type === 'farm' || !BUILDINGS[b.type]) continue;
    const z = BUILDINGS[b.type].size;
    for (let i = 0; i < z; i++) for (let j = 0; j < z; j++) if (inTerr(b.x + i, b.y + j)) put(tileIndex(b.x + i, b.y + j), 2, 2);
  }
  for (const k of s.walls || []) put(k, 2, 2);
  for (const k of s.gates || []) put(k, 1, 2);
  fightCache = { key, us: { v, terr }, foe: { v: w, terr } };
  return fightCache;
}

// Wie toekijkt (de browser) krijgt hier elk schot, elke treffer en elke misser te horen (fn = functie die de tikken laat lopen).
let fightEar = null;
export function hearFights(ear, fn) { fightEar = ear; try { return fn(); } finally { fightEar = null; } }

// Hoeveel werk is het om de gevechten tot tijdstip t bij te rekenen (tikken x man)? De server doet er hooguit workMax in één keer.
let workMax = Infinity;
export const limitFights = (n) => { workMax = n; };
function fightWork(s, t) {
  let n = 0; for (const f of (s.terr && s.terr.fights) || []) if (fightActive(f)) n += ((f.a.length + f.b.length) * (t - s.t)) / tickOf(f);
  return n;
}
// Wordt er gevochten, of trekt er iemand ten aanval? Dan geeft een peiling de stad zoals ze bewaard is, en rekent de browser zelf verder.
export const fightsOn = (s) => !!s.terr && (s.terr.fights || []).some(fightActive);
export const fieldHot = (s) => fightsOn(s) || (!!s.terr && (s.field || []).some((g) => g.pending && g.order && isFoe(g.order.type)));
// Tot wanneer kan de server de stad in dit verzoek bijrekenen, met nog `left` werk over? { t, work }; t < to = straks verder (zie /field)
export function fieldReach(s, to, left = SKIRMISH.work) {
  const work = fightWork(s, to);
  if (work > left) return { t: s.t + Math.max(SKIRMISH.tick * 2, Math.floor(((to - s.t) * left) / work)), work: left };
  // een aanval die onderweg begint: tot daar kost het niets
  const g = work ? null : (s.field || []).filter((x) => x.pending && x.order && isFoe(x.order.type) && x.t1 + 1000 < to).sort((a, b) => a.t1 - b.t1)[0];
  return g && to - s.t > 2000 ? { t: Math.min(to, Math.max(s.t + 200, nearTime(s, g) || g.t1) + 1000), work: 0 } : { t: to, work };
}
// Om de hoeveel ms stuurt het spel een seintje tijdens een gevecht? (zo blijft het werk per verzoek klein)
export function syncEvery(s) {
  const w = fightWork(s, s.t + 1000); // werk per seconde
  return Math.max(1500, Math.min(SKIRMISH.syncMs, w ? (SKIRMISH.work * 500) / w : SKIRMISH.syncMs));
}

// Te veel bij te rekenen voor één verzoek, dus er keek al een tijd niemand (zie SKIRMISH.work): dit gevecht is op slag beslist. Wie aan het weglopen was, raakt gewoon waar hij heen wilde.
function endFight(s, f) {
  const todo = []; const ids = new Set(f.a.map((u) => u.g));
  const h = foeHome(s, f.foe.type, f.foe.id) || f.b[0]; const R = (f.foe.type === 'camp' ? FIELD.aggro : SKIRMISH.wake) + 1;
  const stays = (id) => { const g = groupById(s, id); if (!g || attacks(g, f) || !g.mv) return true; const [x, y] = g.mv.d; return (x - h.x) * (x - h.x) + (y - h.y) * (y - h.y) < R * R; };
  for (const u of f.a) if (!stays(u.g)) { const d = groupById(s, u.g).mv.d; u.x = d[0]; u.y = d[1]; }
  const t = quickFight(f, s.t, stays, (u, foe) => fallen(s, f, u, foe));
  if (!f.b.length) todo.push({ k: 'won', f });
  else {
    for (const id of ids) { const g = groupById(s, id); if (g) todo.push({ k: f.a.some((u) => u.g === id) ? 'left' : 'wiped', f, g }); }
    for (const u of f.b) { u.x = u.hx; u.y = u.hy; for (const k of ['cd', 'wu', 'tg', 'at', 'rs', 'w', 'dr', 'bk']) delete u[k]; }
    todo.push({ k: 'home', f });
  }
  return { t, todo };
}

// Laat de tikken lopen van s.t tot en met `to` (quick = in één keer afronden). Geeft { t, todo } terug zodra er op tijdstip t iets verandert dat de rest van de stad
// aangaat (een winnaar, een groep die weg is); anders null. Enkel wat er in het gevecht zelf gebeurt, staat dan al in de toestand.
export function runFights(s, to, quick = false) {
  if (!(s.terr.fights || []).length) return null;
  const live = s.terr.fights.filter(fightActive);
  if (!live.length) return null;
  if (quick) return endFight(s, live[0]);
  const T = SKIRMISH.tick; const t1 = Math.floor(to / T) * T; let t = (Math.floor(s.t / T) + 1) * T;
  if (t > t1) return null;
  const G = fightGrid(s); const todo = [];
  for (const f of live) { f.a = f.a.map(wide); f.b = f.b.map(wide); }
  const ids = new Map(); const by = new Map(live.map((f) => [f, indexOf(f)])); let last = t;
  const E = {
    todo, ev: fightEar, dt: T, index: null, // (dt en index: per gevecht)
    open: (x, y, foe) => !blockedAt(foe ? G.foe : G.us, Math.floor(x), Math.floor(y)),
    free: (x0, y0, x1, y1, foe) => segFree(foe ? G.foe : G.us, x0, y0, x1, y1),
    path: (a, b, foe) => { const r = routeOn(foe ? G.foe : G.us, a, b); return { p: r.pts.map((q) => [q.x, q.y]), ok: r.ok }; },
    group: (id) => { let g = ids.get(id); if (!g) ids.set(id, g = groupById(s, id) || { id, order: null }); return g; },
    die: (f, u, foe) => fallen(s, f, u, foe),
  };
  for (; t <= t1; t += T) {
    last = t;
    for (const f of live) {
      E.dt = tickOf(f); if (t % E.dt) continue;
      const on = f.on; E.index = by.get(f);
      fightTick(f, t, E);
      if (f.on !== on) todo.push({ k: 'mood', f }); // (wie aankomt, kijkt of de vijand thuis is: nearTime)
    }
    if (t % SKIRMISH.slow === 0) joinFights(s, live, t, todo);
    if (t % 1000 === 0) seeFights(s, live);
    if (todo.length) break;
  }
  // waar de groep nu is (voor de camera, het zicht en wat er na het gevecht komt)
  for (const f of live) {
    f.a = f.a.map((u) => slim(u, last)); f.b = f.b.map((u) => slim(u, last));
    const gs = new Map(); for (const u of f.a) { const l = gs.get(u.g); if (l) l.push(u); else gs.set(u.g, [u]); }
    for (const [id, l] of gs) { const g = groupById(s, id); if (g) { const c = centerOf(l); g.x0 = g.x1 = c.x; g.y0 = g.y1 = c.y; } }
  }
  return todo.length ? { t, todo } : null;
}

// iemand sneuvelt: hij is meteen weg uit de groep (bij het rendier is hij enkel gewond, zie painless) of uit het kamp
function fallen(s, f, u, foe) {
  if (foe) {
    f.at = [u.x, u.y];
    if (f.foe.type === 'camp') s.terr.camp.loss = (s.terr.camp.loss || 0) + 1;
    else if (f.foe.type === 'deer') s.xm.deer.n = Math.max(1, s.xm.deer.n - 1);
    return;
  }
  const L = f.lost || (f.lost = {}); const n = L[u.g] || (L[u.g] = {}); n[u.k] = (n[u.k] || 0) + 1;
  const g = groupById(s, u.g);
  if (g && !painless(f)) { g.units[u.k]--; if (g.units[u.k] <= 0) delete g.units[u.k]; }
}

// Soldaten die niets te doen hebben en een vijand op jacht dichtbij zien, vechten mee; wie een vijand aanvalt die niet meer thuis is, ook.
function joinFights(s, live, t, todo) {
  for (const f of live) {
    if (f.on !== 1) continue;
    for (const g of s.field) {
      if (g.fight || isVillagerGroup(g)) continue;
      const atk = attacks(g, f);
      if (!atk && (g.pending || g.work || g.order)) continue;
      const p = groupPos(g, t); const R = atk ? SKIRMISH.near : SKIRMISH.join;
      if (f.b.some((b) => b.hp > 0 && (b.x - p.x) * (b.x - p.x) + (b.y - p.y) * (b.y - p.y) < R * R)) todo.push({ k: 'join', f, g });
    }
  }
}

// wat ze onderweg zien, blijft ontdekt (om de seconde, en enkel als ze een eind verder zijn)
function seeFights(s, live) {
  const go = [];
  for (const f of live) {
    for (const g of s.field) {
      if (g.fight !== f.id) continue;
      const l = f.a.filter((u) => u.g === g.id); if (!l.length) continue;
      const c = centerOf(l); const x = g.sx; const y = g.sy;
      if ((c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) < 0.6) continue;
      g.sx = c.x; g.sy = c.y; go.push([x, y, c.x, c.y, groupVision(g)]);
    }
  }
  if (go.length) withEx(s, (b) => { for (const q of go) revealSegment(b, ...q); });
}

function settleFights(s, stop, speed) {
  const t = stop.t;
  for (const e of stop.todo) {
    const { f, g } = e;
    if (e.k === 'won') finishFight(s, f, t, speed);
    else if (e.k === 'home') restFight(s, f, t);
    else if (e.k === 'mood') continue;
    else if (e.k === 'join') { if (!g.fight) engage(s, g, f.foe, t); } else if (!g || g.fight !== f.id) continue;
    else if (e.k === 'wiped') wiped(s, f, g, t);
    else if (e.k === 'left') leaveFight(s, g, t);
    else if (e.k === 'arrived') {
      // aangekomen: blijven staan (en vechten met wie te dicht komt), of doen waarvoor ze kwamen
      if (!g.order || g.order.type === 'move') { g.order = null; delete g.mv; } else leaveFight(s, g, t);
    }
  }
  // niemand meer in gevecht en geen wonden om te onthouden: weg ermee
  s.terr.fights = s.terr.fights.filter((f) => fightActive(f) || f.hit);
}

// De vijand is weer thuis. Was hij niet gewond en is er niemand meer, dan is er niets te onthouden.
function restFight(s, f) {
  f.on = 0; delete f.ig; delete f.sh;
  if (!f.a.length && !f.hit) s.terr.fights = s.terr.fights.filter((x) => x !== f);
}
// vijf minuten geen treffer meer: zijn wonden zijn genezen (wie sneuvelde, blijft weg)
function mendFoes(s, f, t) {
  if (f.hit + SKIRMISH.healMs > t) return; // intussen weer geraakt
  f.hit = 0;
  for (const u of f.b) u.hp = maxHp(u.k);
  if (!fightActive(f)) s.terr.fights = s.terr.fights.filter((x) => x !== f);
}
// levens van een vijand die nu niet vecht maar nog gewond is: { p: deel van zijn levens, at: wanneer hij weer gezond is }, of null
export function foeWounds(s, type, id = 0) {
  const f = s.terr && fightOf(s, type, id);
  if (!f || !f.hit) return null;
  let hp = 0; let max = 0; for (const u of f.b) { hp += u.hp; max += maxHp(u.k); }
  return hp < max ? { p: hp / max, at: f.hit + SKIRMISH.healMs, n: f.b.filter((u) => u.hp < maxHp(u.k)).length } : null;
}

// Het kerstverhaal kost nooit soldaten (gevraagd 29/12: het mag de echte doelen van het spel niet in de weg zitten). Wie bij het rendier
// valt, is enkel gewond en heeft nog de helft van zijn levens. Tijdens zo'n gevecht blijft g.units daarom de hele groep, met de gevallenen.
const painless = (f) => f.foe.type === 'deer';
function mended(units, sv) {
  const hp = {};
  for (const k of Object.keys(units)) {
    const up = (sv && sv.hp[k]) || [];
    hp[k] = [...up, ...Array(Math.max(0, units[k] - up.length)).fill(Math.round((UNITS[k].hp || 30) / 2))];
  }
  return { units: { ...units }, hp };
}

// Een groep is klaar met dit gevecht (buiten bereik, of er valt niets meer te vechten): ze gaat verder met haar bevel, of blijft staan.
function leaveFight(s, g, t) {
  const f = (s.terr.fights || []).find((x) => x.id === g.fight);
  const mine = f ? f.a.filter((u) => u.g === g.id) : [];
  const mv = g.mv; const o = g.order;
  if (mine.length) {
    const c = centerOf(mine); const sv = soldiersOf(mine);
    f.a = f.a.filter((u) => u.g !== g.id);
    if (painless(f)) Object.assign(g, mended(g.units, sv)); else g.hp = sv.hp;
    g.x1 = c.x; g.y1 = c.y;
  }
  g.fight = null; g.x0 = g.x1; g.y0 = g.y1; g.t0 = t; g.t1 = t; g.pending = false;
  delete g.mv; delete g.rt; delete g.sx; delete g.sy;
  if (mv && o) travel(s, g, { x: g.x1, y: g.y1 }, { x: mv.d[0], y: mv.d[1] }, t); else g.order = null;
}

// een hele groep is gevallen
function wiped(s, f, g, t) {
  if (painless(f)) {
    const units = { ...g.units };
    leaveFight(s, g, t);
    Object.assign(g, mended(units, null)); goHome(s, g, t);
  } else s.field = s.field.filter((x) => x !== g);
  if (f.a.length) return; // de anderen vechten verder
  const n = f.killed || 0;
  f.killed = 0;
  if (f.foe.type === 'boar') {
    const b = beastOf(s.civ).een; const w = foeWounds(s, 'boar', f.foe.id);
    pushLog(s, t, 'boar-lost', `${b[0].toUpperCase()}${b.slice(1)} heeft je groep verslagen.${w ? ' Het dier is wel gewond: ben je binnen 5 minuten terug, dan heeft het zijn wonden nog.' : ' Stuur een sterkere groep!'}`);
  } else if (f.foe.type === 'deer') {
    pushLog(s, t, 'deer-lost', `De kerstbarbaren hielden stand (${n} gesneuveld, nog ${s.xm.deer.n} over). Je soldaten trekken zich gewond terug, je verloor niemand. Probeer het opnieuw!`);
  } else pushLog(s, t, 'camp-lost', `De barbaren hebben je groep verslagen${n ? ` (${n} barbaren gesneuveld)` : ''}.`);
}

// enkele soldaten uit een lopend gevecht een eigen bevel geven (de rest van de groep vecht verder): who = het nummer van de soldaat die
// je aanwees. Ze blijven in het gevecht. Geeft hun aantallen terug.
function splitFromFight(s, g, f, take, ng, who) {
  const need = { ...take }; const go = [];
  const grab = (u) => { if (u.g === g.id && !go.includes(u) && (need[u.k] || 0) > 0) { go.push(u); need[u.k]--; } };
  for (const u of f.a) if (u.i === who) grab(u);
  for (const u of f.a) grab(u);
  if (!go.length) throw new GameError(painless(f) ? 'Die soldaten zijn gewond.' : 'Die soldaten zijn al gesneuveld.');
  go.forEach((u, o) => { u.g = ng; u.o = o; });
  const units = soldiersOf(go).units;
  for (const k of Object.keys(units)) { g.units[k] -= units[k]; if (g.units[k] <= 0) delete g.units[k]; }
  // (bij het rendier: blijven enkel de gewonden over, dan staan die er gewoon bij)
  if (!f.a.some((u) => u.g === g.id)) {
    if (Object.keys(g.units).length) { Object.assign(g, mended(g.units, null)); g.fight = null; g.order = null; delete g.mv; } else s.field = s.field.filter((x) => x !== g);
  }
  return units;
}

// de vijand is verslagen
function finishFight(s, f, t, speed) {
  s.terr.fights = s.terr.fights.filter((x) => x !== f);
  const gs = s.field.filter((x) => x.fight === f.id);
  let healed = null; let wounded = 0;
  const lost = (g) => (f.lost && f.lost[g.id]) || {};
  const surv = new Map(gs.map((g) => [g, soldiersOf(f.a.filter((u) => u.g === g.id))]));
  if (painless(f)) for (const g of gs) wounded += Object.values(lost(g)).reduce((a, b) => a + b, 0);
  else {
    // gewonnen: de priesters die nog leven, verzorgen een deel van de gesneuvelden (tendWounded); die zijn dan nog half gewond
    const b = tendWounded({
      attWins: false, groupsLeft: gs.map((g) => ({ key: g.id, units: surv.get(g).units })), groupsLost: gs.map((g) => ({ key: g.id, units: { ...lost(g) } })),
    }, [0, healPer(bLevel(s, 'cathedral'), s.tech)]);
    healed = b.healed || null;
    if (healed) {
      gs.forEach((g, i) => {
        const have = surv.get(g).units; const units = b.groupsLeft[i].units; const c = f.a.find((u) => u.g === g.id);
        for (const k of Object.keys(units)) for (let n = have[k] || 0; n < units[k]; n++) { f.a.push({ k, g: g.id, hp: Math.round(UNITS[k].hp / 2), x: c.x, y: c.y }); g.units[k] = (g.units[k] || 0) + 1; }
      });
    }
  }
  const tended = healed ? ` ${healedText(healed)}` : '';
  s.terr.fights.push(f); // (leaveFight zoekt het gevecht op)
  for (const g of gs) leaveFight(s, g, t);
  s.terr.fights = s.terr.fights.filter((x) => x !== f);
  s.field = s.field.filter((g) => Object.keys(g.units).length); // (een groep die viel op het moment dat de laatste vijand viel)
  if (f.foe.type === 'boar') {
    s.terr.boar[f.foe.id] = t + Math.round((WILD.boar.respawnHours * 3600000) / speed);
    if (!s.terr.prey) s.terr.prey = {};
    s.terr.prey[f.foe.id] = f.at || 1; // waar het viel
    s.terr.hunted = (s.terr.hunted || 0) + 1; // titel van het volk (titles.js)
    pushLog(s, t, 'prey', `${beastOf(s.civ).name} gedood! Laat een groep ${beastOf(s.civ).het} slachten voor ${resText(WILD.boar.loot)}.${tended}`);
    return;
  }
  if (f.foe.type === 'deer') { // het gevangen rendier (kerstverhaal)
    const D = s.xm && s.xm.deer;
    if (!D || D.free) return;
    D.free = t;
    pushLog(s, t, 'deer', `Het rendier is vrij! Het vliegt weg naar de slee van de Kerstman.${wounded ? ` ${wounded} ${wounded === 1 ? 'soldaat is' : 'soldaten zijn'} gewond, maar je verloor niemand.` : ''}`);
    return;
  }
  const c = s.terr.camp;
  // een kamp dat lang kon groeien, geeft ook meer buit
  const grow = campGrowth(s, t);
  const loot = scaleRes(WILD.camp.loot, ageMult(s) * grow);
  c.down = t + Math.round((WILD.camp.respawnHours * 3600000) / speed);
  c.loss = 0;
  c.since = c.down; // het nieuwe kamp begint weer klein
  if (!c.raid) scheduleRaid(s, c.down);
  addRes(s, loot);
  pushLog(s, t, 'camp', `Barbarenkamp verwoest! Buit: ${resText(loot)}. De overvallen stoppen voorlopig.${tended}`);
}

export function towerDefense(s) {
  let d = 0;
  for (const b of findType(s, 'tower')) d += BUILDINGS.tower.defense * b.level;
  return d;
}

export function townBaseDef(s) {
  return COMBAT.ageDef * age(s) + COMBAT.villagerDef * totalVillagers(s);
}

// Wanneer komt de volgende overval? Om de checkHours een kans die groeit met het kamp (raidChance), vast uit het zaad van
// je gebied (browser en server zien hetzelfde), nooit binnen quietHours na 'from'.
function scheduleRaid(s, from) {
  const c = s.terr.camp; const R = WILD.raid; const day = c.day || 86400000;
  const step = Math.round((day * R.checkHours) / 24);
  let t = Math.max(from, c.down || 0) + Math.round((day * R.quietHours) / 24);
  c.sch = (c.sch || 0) + 1;
  for (let k = 0; k < 300; k++, t += step) if (wildRand(s, 7000 + c.sch * 300 + k) < raidChance(s, t)) break;
  c.next = t;
}

// De barbaren trekken naar je dorp. Ze komen pas na WILD.raid.warnMs (echte tijd) aan: tot dan kan je kiezen om de slag
// zelf te spelen (de server zet dan c.raid.battle), anders vallen ze automatisch aan (raidAuto).
function raidStart(s, t) {
  const c = s.terr.camp;
  c.next = null;
  if (!campAlive(s, t)) { scheduleRaid(s, t); return; }
  const n = raidSize(s, t);
  c.raid = { start: t, at: t + WILD.raid.warnMs, n };
  pushLog(s, t, 'raid-warn', `${n} barbaren trekken naar je dorp! Verdedig het zelf of laat de slag automatisch verlopen.`);
}

// wat de stad verdedigt tegen een overval: muur, torens, dorpelingen en tijdperk, smidse en onderzoek (Academie)
export function raidDefense(s) {
  return { defSmithy: bLevel(s, 'smithy'), wall: effectiveWall(s), towerDef: towerDefense(s), baseDef: townBaseDef(s), defTech: s.tech || null };
}

function raidAuto(s, t) {
  const n = s.terr.camp.raid.n;
  const groups = [{ key: 'home', units: soldiers(s.units) }]; // (verkenners en spionnenvangers doen niet mee)
  const smithy = bLevel(s, 'smithy');
  // hield het dorp stand, dan verzorgen je priesters een deel van je gewonden
  const r = tendWounded(resolveBattle({ ...raidDefense(s), attUnits: { barbarian: n }, groups }), [0, healPer(bLevel(s, 'cathedral'), s.tech)]);
  const loot = applyRaid(s, t, r.attWins, r.attLeft, { ...r.groupsLeft[0].units, ...spies(s.units) }, r.healed);
  // recept voor de replay (24 uur achteraf te bekijken in de browser, met de stad zoals ze dan is)
  const e = s.terr.log[s.terr.log.length - 1];
  if (e && e.t === t && /^raid-/.test(e.kind)) e.rp = { n, home: groups[0].units, smithy, fate: fateOf(r, groups), loot, ...(r.healed ? { healed: r.healed } : {}) };
}

// Uitslag van een overval verwerken (automatisch, of na de slag die je zelf speelde: de server roept dit dan op).
// home = de soldaten die thuis overblijven (met de verzorgde gewonden: healed, zie tendWounded). Geeft de buit van de barbaren terug.
export function applyRaid(s, t, attWins, attLeft, home, healed = null) {
  const c = s.terr.camp;
  const n = c.raid ? c.raid.n : 0;
  s.units = {};
  for (const [k, v] of Object.entries(home || {})) if (v > 0) s.units[k] = v;
  let loot = {};
  if (attWins) {
    const prot = protectAmount(s);
    const avail = {};
    for (const k of RES) avail[k] = Math.max(0, s.res[k] - prot);
    loot = computeLoot(avail, ((attLeft && attLeft.barbarian) || 0) * WILD.raid.carry);
    for (const k of RES) s.res[k] -= loot[k];
    pushLog(s, t, 'raid-lost', `${n} barbaren overvielen je stad en stalen ${resText(loot) || 'niets'}. Verwoest hun kamp of bouw je verdediging uit!`);
  } else {
    pushLog(s, t, 'raid-won', `Je stad sloeg een overval van ${n} barbaren af!${healed ? ` ${healedText(healed)}` : ''}`);
  }
  c.raids++;
  c.raid = null;
  scheduleRaid(s, t);
  return loot;
}

// ---------- acties in het veld ----------

function clampToTerr(x, y) {
  return { x: Math.min(T_MAX - 0.6, Math.max(T_MIN + 0.6, x)), y: Math.min(T_MAX - 0.6, Math.max(T_MIN + 0.6, y)) };
}

const FIELD_FULL = `Je hebt al ${FIELD.maxGroups} groepen op pad (het maximum). Stuur er een naar huis, of zet groepen naast elkaar: dan trekken ze samen verder.`;

const groupById = (s, id) => (s.field || []).find((x) => x.id === id);

// Kunnen twee groepen samen verder als één groep? Soldaten bij soldaten (dorpelingen enkel met dezelfde taak), niet in gevecht,
// dicht genoeg bij elkaar en zonder muur of water ertussen.
function canJoin(s, a, b, now, reach) {
  if (a.fight || b.fight || isVillagerGroup(a) !== isVillagerGroup(b) || (a.job || null) !== (b.job || null)) return false;
  const p = groupPos(a, now); const q = groupPos(b, now);
  return Math.hypot(p.x - q.x, p.y - q.y) <= reach && clearLine(blockGrid(s), p, q, tileIndex(Math.floor(p.x), Math.floor(p.y)));
}

// b gaat op in a (met de levens van gewonden: ontbrekende hp = gezond, zie combatants)
function mergeUnits(a, b) {
  for (const k of Object.keys(b.units)) {
    const hp = [...((a.hp && a.hp[k]) || []), ...((b.hp && b.hp[k]) || [])];
    if (hp.length) a.hp = { ...a.hp, [k]: hp };
    a.units[k] = (a.units[k] || 0) + b.units[k];
  }
}

// Groep 'from' sluit aan bij groep 'id' (die blijft bestaan, met haar plaats en opdracht).
export function doFieldJoin(s, id, from, now) {
  const a = groupById(s, id); const b = groupById(s, from);
  if (!a || !b || a === b) throw new GameError('Die groep bestaat niet meer.');
  // iets ruimer dan fieldRoom: de browser rekende een fractie eerder, en ze kunnen onderweg zijn
  if (!canJoin(s, a, b, now, FIELD.joinReach + 1)) throw new GameError('Die groepen staan te ver van elkaar.');
  if (b.pending) { const p = groupPos(b, now); withEx(s, (ex) => revealSegment(ex, b.x0, b.y0, p.x, p.y, groupVision(b))); }
  mergeUnits(a, b);
  s.field = s.field.filter((x) => x !== b);
  return a;
}

// Plaats maken als een bevel nieuwe groepen vraagt en je al (bijna) aan FIELD.maxGroups zit: welke groepen gaan samen verder?
// need(field) = hoeveel nieuwe groepen het bevel maakt, moves(g) = krijgt deze hele groep het bevel (dan mag ze nu onderweg of
// aan het werk zijn; anders enkel wie stilstaat en niets doet), keep = groep die haar nummer houdt.
// Geeft { joins: [[id, from], ...] (voor doFieldJoin, in deze volgorde), field (groepen erna), fits } terug; verandert niets aan s.
export function fieldRoom(s, now, need, moves = () => false, keep = null) {
  let field = (s.field || []).map((g) => ({ ...g, units: { ...g.units } }));
  const joins = [];
  const total = (f) => f.length + need(f);
  const free = (g) => moves(g) || (!g.pending && !g.work && !g.order);
  const kinds = (g) => Object.keys(g.units).sort().join();
  while (total(field) > FIELD.maxGroups) {
    let best = null;
    for (let i = 0; i < field.length; i++) {
      for (let j = i + 1; j < field.length; j++) {
        // wie blijft staan, houdt zijn plaats: anders zou de rest van die groep de oude weg van de andere volgen
        const swap = field[j].id === keep || (field[i].id !== keep && moves(field[i]) && !moves(field[j]));
        const [a, b] = swap ? [field[j], field[i]] : [field[i], field[j]];
        if (!free(a) || !free(b) || !canJoin(s, a, b, now, FIELD.joinReach)) continue;
        const p = groupPos(a, now); const q = groupPos(b, now);
        const d = Math.hypot(p.x - q.x, p.y - q.y) + (kinds(a) === kinds(b) ? 0 : FIELD.joinReach); // liefst dezelfde soort
        if (best && d >= best.d) continue;
        const m = { ...a, units: { ...a.units } };
        mergeUnits(m, b);
        const next = field.filter((g) => g !== b).map((g) => (g === a ? m : g));
        if (total(next) < total(field)) best = { d, next, ids: [a.id, b.id] };
      }
    }
    if (!best) break;
    field = best.next;
    joins.push(best.ids);
  }
  return { joins, field, fits: total(field) <= FIELD.maxGroups };
}

// Stuur een eenheid (of groep) vanuit de stad het veld in.
// spec = { villager: 'wood' } (een dorpeling van die taak) of { units: { spear: 3 } }
export function doFieldSend(s, spec, from, to, target, now, pace = null) {
  if (!s.terr) throw new GameError('Je gebied is nog niet klaar.');
  if (s.field.length >= FIELD.maxGroups) throw new GameError(FIELD_FULL);
  const units = {};
  let job = null;
  if (spec && spec.villager !== undefined) {
    job = spec.villager;
    if (job === 'idle' ? s.villagers.idle < 1 : !(JOBS.includes(job) && s.villagers[job] > 0)) {
      job = s.villagers.idle > 0 ? 'idle' : JOBS.reduce((b, r) => ((s.villagers[r] || 0) > (b ? s.villagers[b] : 0) ? r : b), null);
    }
    if (!job) throw new GameError('Je hebt geen dorpeling vrij.');
    const n = Math.max(1, Math.min(s.villagers[job], 40, Math.floor(Number(spec.n) || 1)));
    s.villagers[job] -= n;
    units.villager = n;
  } else {
    for (const k of FIELD_UNITS) { // (een spionnenvanger blijft thuis)
      const n = Math.floor(Number(spec && spec.units && spec.units[k]) || 0);
      if (n <= 0) continue;
      if ((s.units[k] || 0) < n) throw new GameError(`Je hebt niet genoeg ${UNITS[k].name.toLowerCase()}s thuis.`);
      units[k] = n;
    }
    if (!Object.keys(units).length) throw new GameError('Kies wie er op pad gaat.');
    for (const k of Object.keys(units)) { s.units[k] -= units[k]; if (!s.units[k]) delete s.units[k]; }
  }
  // vertrekken vanuit de stad (een plek binnen de bebouwde kom, anders aan het stadscentrum)
  const k = ringForAge(age(s));
  const door = tcDoor();
  let start = { x: door.gx, y: door.gy };
  if (from && Number.isFinite(from.x) && Number.isFinite(from.y) && ringOf(Math.floor(from.x), Math.floor(from.y)) <= k + 1) start = { x: from.x, y: from.y };
  const g = { id: s.nextId++, units, job, x0: start.x, y0: start.y, x1: start.x, y1: start.y, t0: now, t1: now, pending: false, order: null, work: null };
  s.field.push(g);
  doFieldOrder(s, g.id, to, target, now, pace);
  return g;
}

// Een deel van een groep apart een opdracht geven (bv. 1 soldaat aanklikken in een groep van 8).
// units = { soort: aantal } die meegaan; is dat de hele groep, dan krijgt gewoon de hele groep de opdracht.
// In een gevecht: who = het nummer van de soldaat die je aanwees (skirmish.js), zodat net die ene wegloopt.
export function doFieldSplit(s, id, units, to, target, now, pace = null, who = 0) {
  const g = groupById(s, id);
  if (!g) throw new GameError('Die groep bestaat niet meer.');
  const take = {};
  let all = true;
  for (const k of Object.keys(g.units)) {
    const n = Math.min(g.units[k], Math.max(0, Math.floor(Number(units && units[k]) || 0)));
    if (n > 0) take[k] = n;
    if (n < g.units[k]) all = false;
  }
  if (!Object.keys(take).length) throw new GameError('Kies wie er op pad gaat.');
  if (all) return doFieldOrder(s, id, to, target, now, pace);
  if (s.field.length >= FIELD.maxGroups) throw new GameError(FIELD_FULL);
  const f = g.fight && (s.terr.fights || []).find((x) => x.id === g.fight);
  if (f) {
    planOrder(s, { ...g, units: take }, to, target, now); // mag dat? (anders verandert er niets)
    const p = groupPos(g, now);
    const ng = { id: s.nextId, units: {}, job: null, x0: p.x, y0: p.y, x1: p.x, y1: p.y, t0: now, t1: now, pending: false, order: g.order, work: null, fight: f.id, sx: p.x, sy: p.y };
    ng.units = splitFromFight(s, g, f, take, ng.id, who);
    s.nextId++;
    s.field.push(ng);
    doFieldOrder(s, ng.id, to, target, now, pace);
    return ng;
  }
  const part = { units: take, hp: {} };
  for (const k of Object.keys(take)) {
    const list = (g.hp && g.hp[k]) || [];
    if (list.length) { part.hp[k] = list.slice(0, take[k]); g.hp[k] = list.slice(take[k]); }
    g.units[k] -= take[k];
    if (!g.units[k]) { delete g.units[k]; if (g.hp) delete g.hp[k]; }
  }
  const pos = groupPos(g, now);
  const ng = { id: s.nextId++, units: part.units, job: g.job, x0: pos.x, y0: pos.y, x1: pos.x, y1: pos.y, t0: now, t1: now, pending: false, order: null, work: null };
  if (Object.keys(part.hp || {}).length) ng.hp = part.hp;
  s.field.push(ng);
  doFieldOrder(s, ng.id, to, target, now, pace);
  return ng;
}

// Geef een groep in het veld een nieuwe opdracht: lopen, aanvallen, verzamelen, kappen of naar huis. Is ze aan het vechten, dan blijft ze
// in het gevecht tot ze echt weg is: wegstappen, schieten en weer wegstappen kan dus zonder dat het gevecht opnieuw begint.
export function doFieldOrder(s, id, to, target, now, pace = null) {
  const g = groupById(s, id);
  if (!g) throw new GameError('Die groep bestaat niet meer.');
  const { dest, order } = planOrder(s, g, to, target, now);
  const f = g.fight && (s.terr.fights || []).find((x) => x.id === g.fight);
  if (f) {
    g.order = order;
    if (!attacks(g, f)) { fightMove(s, g, f, dest, now); return g; }
    fightOrder(f, g.id); delete g.mv; delete g.rt; f.jt = now;
    return g;
  }
  g.fight = null;
  const pos = groupPos(g, now);
  // wat de groep onderweg al zag, blijft ontdekt
  if (g.pending) withEx(s, (b) => revealSegment(b, g.x0, g.y0, pos.x, pos.y, groupVision(g)));
  g.work = null;
  g.order = order;
  g.x1 = pos.x; g.y1 = pos.y; g.pending = false;
  travel(s, g, pos, dest, now, Number(pace) > 0 ? Number(pace) : null);
  // staat ze al bij haar doelwit, dan begint het meteen
  if (isFoe(order.type)) {
    const at = foesAt(s, order.type, order.id); const R = SKIRMISH.near;
    if (at.some((p) => (p.x - pos.x) * (p.x - pos.x) + (p.y - pos.y) * (p.y - pos.y) < R * R)) engage(s, g, { type: order.type, id: order.id || 0 }, now);
  }
  return g;
}

// waar is de vijand nu? (op jacht, op weg naar huis of gewoon thuis)
function foesAt(s, type, id) {
  const f = fightOf(s, type, id);
  if (f && f.on) return f.b;
  const h = foeHome(s, type, id);
  return h ? [h] : [];
}

// Wat betekent dit bevel voor groep g: { dest, order }, of een foutmelding (verandert niets).
function planOrder(s, g, to, target, now) {
  const terr = territory(s.terr.seed);
  // al ontdekt? Eerst kijken in wat bewaard is; het zicht van nu (exploredNow, duur) enkel als het daar niet in staat
  const known = (x, y) => { const i = Math.floor(x); const j = Math.floor(y); return exHas(exDecode(s.terr.ex), i, j) || exHas(exploredNow(s, now), i, j); };
  const tt = target && target.type;
  // naar de vijand toe: naar zijn plaats thuis, of als hij op jacht is naar de dichtste
  const foeDest = (type, id, x, y) => {
    const f = fightOf(s, type, id); if (!f || !f.on) return { x, y };
    const p = groupPos(g, now); let best = null; let bd = Infinity;
    for (const b of f.b) { const d = (b.x - p.x) * (b.x - p.x) + (b.y - p.y) * (b.y - p.y); if (d < bd) { bd = d; best = b; } }
    return best ? { x: best.x, y: best.y } : { x, y };
  };
  if (tt === 'home') {
    const d = tcDoor();
    return { dest: { x: d.gx, y: d.gy }, order: { type: 'home' } };
  }
  if (tt === 'boar') {
    const boar = terr.boars.find((b) => b.id === Number(target.id));
    if (!boar || !known(boar.x, boar.y)) throw new GameError(`Je hebt ${beastOf(s.civ).dat} nog niet ontdekt.`);
    checkCanFight(g);
    if (!boarAlive(s, boar.id, now)) throw new GameError(`${beastOf(s.civ).name}: dat dier is er niet meer.`);
    return { dest: foeDest('boar', boar.id, boar.x - 0.4, boar.y + 0.4), order: { type: 'boar', id: boar.id } };
  }
  if (tt === 'prey') {
    const boar = terr.boars.find((b) => b.id === Number(target.id));
    if (!boar || !preyLies(s, boar.id, now)) throw new GameError('Hier ligt geen gedood dier meer.');
    const p = preyAt(s, boar);
    return { dest: { x: p.x - 0.45, y: p.y + 0.45 }, order: { type: 'prey', id: boar.id } };
  }
  if (tt === 'deer') {
    if (!deerHeld(s)) throw new GameError('Het rendier is al vrij.');
    checkCanFight(g);
    return { dest: foeDest('deer', 0, s.xm.deer.x - 0.8, s.xm.deer.y + 0.8), order: { type: 'deer' } };
  }
  if (tt === 'camp') {
    if (!terr.camp || !known(terr.camp.x, terr.camp.y)) throw new GameError('Dat kamp heb je nog niet ontdekt.');
    checkCanFight(g);
    if (!campAlive(s, now)) throw new GameError('Het kamp ligt in puin.');
    return { dest: foeDest('camp', 0, terr.camp.x - 0.8, terr.camp.y + 0.8), order: { type: 'camp' } };
  }
  if (tt === 'dep') {
    const d = terr.deposits.find((x) => x.id === Number(target.id));
    if (!d || !known(d.x, d.y)) throw new GameError('Die bron heb je nog niet ontdekt.');
    if (!isVillagerGroup(g)) throw new GameError('Enkel dorpelingen kunnen verzamelen.');
    if (depLeft(s, d) <= 0) throw new GameError(depGrowth(s, d, now) ? 'Die bron is leeg. Ze groeit terug, nog even geduld.' : 'Die bron is uitgeput.');
    return { dest: { x: d.x + 0.5, y: d.y + 0.5 }, order: { type: 'gather', id: d.id } };
  }
  if (tt === 'tree') {
    const i = Math.floor(Number(target.i)); const j = Math.floor(Number(target.j));
    if (!isVillagerGroup(g)) throw new GameError('Enkel dorpelingen kunnen bomen kappen.');
    if (!canChop(s, i, j)) throw new GameError('Die boom kan je (nog) niet kappen: kap het bos vanaf de rand van je stad.');
    return { dest: { x: i + 0.85, y: j + 0.85 }, order: { type: 'chop', i, j } };
  }
  if (!to || !Number.isFinite(Number(to.x)) || !Number.isFinite(Number(to.y))) throw new GameError('Kies een plek.');
  return { dest: clampToTerr(Number(to.x), Number(to.y)), order: { type: 'move' } };
}

function checkCanFight(g) {
  if (isVillagerGroup(g)) throw new GameError('Dorpelingen vechten niet. Stuur soldaten.');
  if (attackPowerOf(g.units) <= 0) throw new GameError('Deze groep kan niet vechten (verkenners en stormrammen vechten niet tegen soldaten).');
}

function attackPowerOf(units) {
  let a = 0;
  for (const k of Object.keys(units)) a += (UNITS[k] && UNITS[k].atk ? UNITS[k].atk : 0) * units[k];
  return a;
}

export function canAfford(res, cost, mult = 1) {
  for (const r of RES) if ((cost[r] || 0) * mult > (res[r] || 0) + 1e-6) return false;
  return true;
}

export function pay(res, cost, mult = 1) {
  // (canAfford laat een afrondingsverschil toe: precies alles uitgeven is 0, niet -1e-13)
  for (const r of RES) { const v = (res[r] || 0) - (cost[r] || 0) * mult; res[r] = v < 0 && v > -1e-5 ? 0 : v; }
}

export function scaleCost(cost, n) {
  const o = {};
  for (const r of RES) if (cost[r]) o[r] = cost[r] * n;
  return o;
}

// ---------- plaatsing ----------

// Gebouwen die groter werden (SIZE_V en GREW_AT in rules.js). Past het grotere grondvlak nog op de oude plek, dan blijft het
// staan; anders moet de speler het opnieuw plaatsen (b.rp): het blijft gewoon werken (trainen, productie, punten), staat even
// niet op de kaart en plaatsen is gratis en meteen klaar (doMove). s.szm = wanneer dat gebeurde (voor de melding).
// Bots plaatsen zelf (placeNear).
export function growBuildings(s) {
  if ((s.szv || 1) >= SIZE_V) return;
  const grew = grewSince(s.szv || 1);
  s.szv = SIZE_V;
  const grown = s.buildings.filter((b) => grew.has(b.type)).sort((a, c) => a.id - c.id);
  if (!grown.length) return;
  for (const b of grown) b.rp = 1;
  for (const b of grown) if (canPlaceAt(s, b.type, b.x, b.y, b.id)) delete b.rp;
  s.szm = s.t || 1;
  if (s.bot) for (const b of grown) if (b.rp) { const p = placeNear(s, b.type, b.x, b.y); if (p) { b.x = p.x; b.y = p.y; delete b.rp; } }
}

// de dichtstbijzijnde plek (vanaf x0, y0) waar dit gebouw kan staan, of null
export function placeNear(s, type, x0, y0, ignoreId = null) {
  const size = BUILDINGS[type].size;
  const k = ringForAge(age(s)) + 6;
  const cand = [];
  for (let y = -k; y < TOWN_GRID + k; y++) for (let x = -k; x < TOWN_GRID + k; x++) cand.push([(x - x0) ** 2 + (y - y0) ** 2 + (x + y) * 1e-6, x, y]);
  cand.sort((a, b) => a[0] - b[0]);
  const cl = clearedSet(s); const occ = occupied(s, ignoreId); const walls = wallSet(plannedWalls(s));
  for (const [, x, y] of cand) {
    let ok = true;
    for (let dx = 0; dx < size && ok; dx++) {
      for (let dy = 0; dy < size && ok; dy++) {
        const i = x + dx; const j = y + dy;
        if (!isBuildable(s, i, j, cl) || occ.has(`${i},${j}`) || walls.has(tileIndex(i, j))) ok = false;
      }
    }
    if (ok) return { x, y };
  }
  return null;
}

export function occupied(s, ignoreId = null) {
  const grid = new Map();
  for (const b of s.buildings) {
    if (!isPlaced(b) || b.id === ignoreId) continue;
    const size = BUILDINGS[b.type].size;
    for (let dx = 0; dx < size; dx++) for (let dy = 0; dy < size; dy++) grid.set(`${b.x + dx},${b.y + dy}`, b);
  }
  return grid;
}

// ignoreId: dit gebouw telt niet mee (bij verplaatsen mag het over zijn eigen oude plek schuiven)
export function canPlaceAt(s, type, x, y, ignoreId = null) {
  const size = BUILDINGS[type].size;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  const cl = clearedSet(s);
  // het havenhuis: naast water (mag net buiten je bouwgrond, zie shoreTile); de rest op je bouwgrond
  if (BUILDINGS[type].shore) { if (!shoreTile(s, x, y, cl)) return false; } else {
    for (let dx = 0; dx < size; dx++) for (let dy = 0; dy < size; dy++) if (!isBuildable(s, x + dx, y + dy, cl)) return false;
  }
  const grid = occupied(s, ignoreId);
  for (let dx = 0; dx < size; dx++) for (let dy = 0; dy < size; dy++) if (grid.has(`${x + dx},${y + dy}`)) return false;
  if ((s.walls || []).length || s.wq) {
    const walls = wallSet(plannedWalls(s));
    for (let dx = 0; dx < size; dx++) for (let dy = 0; dy < size; dy++) if (walls.has(tileIndex(x + dx, y + dy))) return false;
  }
  return true;
}

// ---------- acties (geven een foutmelding terug of null) ----------

export const needAge = (a) => `Vereist het ${AGES[a].name}.`;

export function checkBuild(s, type) {
  const def = Object.hasOwn(BUILDINGS, type) && BUILDINGS[type]; // (hasOwn: 'constructor' is geen gebouw)
  if (!def || def.placeable === false) return 'Onbekend gebouw.';
  if (age(s) < def.age) return needAge(def.age);
  if (findType(s, type).length >= def.max) return `Je hebt al het maximum (${def.max}) van dit gebouw.`;
  if (s.builds.length >= maxBuilds(s)) return 'Al je bouwers zijn bezig.';
  if (tooBig(s, levelCost(type, 1))) return 'Je opslag is te klein hiervoor: bouw of verbeter een opslagplaats.';
  if (!canAfford(s.res, levelCost(type, 1))) return 'Niet genoeg grondstoffen.';
  return null;
}

// Richting van een gebouw: b.r = aantal kwartslagen met de klok mee (0-3; 0 = niet bewaard). De voet blijft dezelfde
// (vierkant), enkel het uitzicht draait. Muren niet, en het havenhuis ook niet: dat kijkt altijd naar het water.
export const canRotate = (type) => !!BUILDINGS[type] && type !== 'wall' && !BUILDINGS[type].shore;
export const rotOf = (b) => (b && b.r ? b.r & 3 : 0);
const validRot = (r) => Number.isInteger(r) && r >= 0 && r <= 3;

export function doBuild(s, type, x, y, now, speed, r = 0) {
  const err = checkBuild(s, type);
  if (err) throw new GameError(err);
  if (!canPlaceAt(s, type, x, y)) throw new GameError(BUILDINGS[type].shore ? 'Het havenhuis moet op vrij land naast het water staan (de vijver bij je dorp).' : 'Daar kan je niet bouwen.');
  if (!validRot(r)) throw new GameError('Ongeldige richting.');
  pay(s.res, levelCost(type, 1));
  const b = { id: s.nextId++, type, x, y, level: 0 };
  if (r && canRotate(type)) b.r = r;
  s.buildings.push(b);
  s.builds.push({ bid: b.id, to: 1, start: now, end: now + buildTime(s, type, 1, speed) });
  return b;
}

// Gebouw verplaatsen (gratis): enkel naar vrije bouwgrond. Het stadscentrum staat vast in het midden (plein en straten).
// r = nieuwe richting (weglaten = zoals het stond). Op dezelfde plek enkel draaien mag ook.
export function checkMove(s, bid, x, y, r) {
  const b = s.buildings.find((q) => q.id === bid);
  if (!b) return 'Gebouw niet gevonden.';
  if (b.type === 'tc') return 'Je stadscentrum blijft in het midden van je stad.';
  if (b.type === 'wall') return 'Muren verplaats je niet: breek ze af en zet ze opnieuw.';
  if (!Number.isInteger(x) || !Number.isInteger(y)) return 'Ongeldige plaats.';
  if (r !== undefined && !validRot(r)) return 'Ongeldige richting.';
  const turn = r !== undefined && canRotate(b.type) && r !== rotOf(b);
  if (!b.rp && b.x === x && b.y === y && !turn) return 'Het gebouw staat daar al.';
  if (!canPlaceAt(s, b.type, x, y, b.id)) return 'Daar kan het gebouw niet staan.';
  return null;
}

export function doMove(s, bid, x, y, r) {
  const err = checkMove(s, bid, x, y, r);
  if (err) throw new GameError(err);
  const b = s.buildings.find((q) => q.id === bid);
  b.x = x; b.y = y;
  if (r !== undefined && canRotate(b.type)) { if (r) b.r = r; else delete b.r; }
  delete b.rp; // opnieuw geplaatst (gratis)
  return b;
}

// Gebouw op zijn plek draaien (gratis, meteen; ook het stadscentrum en een gebouw in aanbouw)
export function checkRotate(s, bid, r) {
  const b = s.buildings.find((q) => q.id === bid);
  if (!b) return 'Gebouw niet gevonden.';
  if (!canRotate(b.type)) return b.type === 'wall' ? 'Muren draai je niet.' : 'Dit gebouw kijkt altijd naar het water.';
  if (!validRot(r)) return 'Ongeldige richting.';
  if (b.rp) return 'Plaats het gebouw eerst opnieuw (het werd groter).';
  if (rotOf(b) === r) return 'Het gebouw staat al in die richting.';
  return null;
}

export function doRotate(s, bid, r) {
  const err = checkRotate(s, bid, r);
  if (err) throw new GameError(err);
  const b = s.buildings.find((q) => q.id === bid);
  if (r) b.r = r; else delete b.r;
  return b;
}

export function checkUpgrade(s, bid) {
  const b = s.buildings.find((x) => x.id === bid);
  if (!b) return 'Gebouw niet gevonden.';
  const def = BUILDINGS[b.type];
  if (s.builds.some((j) => j.bid === bid)) return 'Er wordt al aan gewerkt.';
  if (b.rp) return 'Dit gebouw werd groter: plaats het eerst opnieuw (gratis).';
  if (b.level >= def.maxLevel) return 'Maximaal niveau bereikt.';
  const to = b.level + 1;
  if (age(s) < levelAge(b.type, to)) return needAge(levelAge(b.type, to));
  if (b.type === 'tc' && Object.keys(s.queues).includes('tc')) return 'Wacht tot de training in het stadscentrum klaar is.';
  if (s.builds.length >= maxBuilds(s)) return 'Al je bouwers zijn bezig.';
  const cost = upgradeCost(s, b, to);
  if (tooBig(s, cost)) return 'Je opslag is te klein hiervoor: bouw of verbeter een opslagplaats.';
  if (!canAfford(s.res, cost)) return 'Niet genoeg grondstoffen.';
  return null;
}

export function tooBig(s, cost) {
  const cap = capacity(s);
  return RES.some((r) => (cost[r] || 0) > cap);
}

export function doUpgrade(s, bid, now, speed) {
  const err = checkUpgrade(s, bid);
  if (err) throw new GameError(err);
  const b = s.buildings.find((x) => x.id === bid);
  const to = b.level + 1;
  pay(s.res, upgradeCost(s, b, to));
  s.builds.push({ bid, to, start: now, end: now + buildTime(s, b.type, to, speed) });
}

// ---------- afbreken ----------

export function checkDemolish(s, bid) {
  const b = s.buildings.find((x) => x.id === bid);
  if (b && isGift(b.type)) return 'Een geschenk van de Kerstman breek je niet af. Verplaatsen kan altijd.';
  if (!b) return 'Gebouw niet gevonden.';
  if (b.type === 'tc') return 'Je stadscentrum kan je niet afbreken.';
  if (b.type === 'wall') return 'Muren breek je stuk per stuk af: tik op een muurstuk.';
  if ((s.queues[b.type] || []).length) return 'Er wordt nog getraind in dit gebouw. Wacht tot dat klaar is.';
  if (b.type === 'academy' && s.research) return 'Er loopt nog een onderzoek. Wacht tot dat klaar is.';
  return null;
}

// wat je terugkrijgt: een deel van wat het gebouw kostte (een lopende bouw voor de helft)
export function demolishRefund(s, b) {
  const out = {};
  const add = (cost, f) => { for (const r of RES) if (cost[r]) out[r] = (out[r] || 0) + cost[r] * f; };
  for (let L = 1; L <= b.level; L++) add(levelCost(b.type, L), DEMOLISH.built);
  const job = s.builds.find((j) => j.bid === b.id);
  if (job) add(levelCost(b.type, job.to), DEMOLISH.job);
  for (const r of Object.keys(out)) out[r] = Math.floor(out[r]);
  return out;
}

export function doDemolish(s, bid) {
  const err = checkDemolish(s, bid);
  if (err) throw new GameError(err);
  const b = s.buildings.find((x) => x.id === bid);
  const refund = demolishRefund(s, b);
  s.buildings = s.buildings.filter((x) => x !== b);
  s.builds = s.builds.filter((j) => j.bid !== bid);
  addRes(s, refund);
  // het havenhuis weg: de bootjes ook (een lopende bouw van een bootje valt weg)
  if (b.type === 'harbor') { s.boats = 0; s.boatJob = null; }
  // werkplekken die wegvallen: die dorpelingen worden vrij
  const sl = slots(s);
  for (const r of JOBS) {
    if ((s.villagers[r] || 0) > sl[r]) { s.villagers.idle += s.villagers[r] - sl[r]; s.villagers[r] = sl[r]; }
  }
  return refund;
}

// Troepen en dorpelingen ontslaan: enkel wie thuis is (niet in je gebied, onderweg, elders of aan het oogsten).
// units = { soort: aantal } (soldaten), vill = { taak: aantal } met taak 'idle' (zonder werk) of een werkplek uit JOBS.
// Hun plaats in de bevolking komt vrij en je krijgt DISMISS.refund van hun kosten terug (zoals bij afbreken).
export const VILL_JOBS = ['idle', ...JOBS];
const villSum = (vill) => VILL_JOBS.reduce((a, k) => a + ((vill && vill[k]) || 0), 0);
export function checkDismiss(s, units, vill = null) {
  const keys = Object.keys(units || {}).filter((k) => units[k]);
  const jobs = Object.keys(vill || {}).filter((k) => vill[k]);
  if (!keys.length && !jobs.length) return 'Kies wie je wil ontslaan.';
  for (const k of keys) {
    const n = units[k];
    const u = UNITS[k];
    if (!u || u.wild || k === 'villager' || !ARMY_UNITS.includes(k)) return 'Onbekende eenheid.';
    if (!Number.isInteger(n) || n < 0) return 'Ongeldig aantal.';
    if (n > (s.units[k] || 0)) return `Zoveel ${u.name.toLowerCase()}s heb je niet thuis.`;
  }
  for (const k of jobs) {
    const n = vill[k];
    if (!VILL_JOBS.includes(k)) return 'Onbekende taak.';
    if (!Number.isInteger(n) || n < 0) return 'Ongeldig aantal.';
    if (n > (s.villagers[k] || 0)) return k === 'idle' ? 'Zoveel dorpelingen zonder werk heb je niet.' : 'Zoveel dorpelingen werken daar niet.';
  }
  if (jobs.length && totalVillagers(s) - villSum(vill) < DISMISS.minVillagers) return `Hou minstens ${DISMISS.minVillagers} dorpelingen over.`;
  return null;
}

export function dismissRefund(units, vill = null) {
  const out = {};
  const add = (u, n) => { if (u && n) for (const r of RES) if (u.cost[r]) out[r] = (out[r] || 0) + u.cost[r] * n * DISMISS.refund; };
  for (const k of Object.keys(units || {})) if (k !== 'villager') add(UNITS[k], units[k]);
  add(UNITS.villager, villSum(vill));
  for (const r of Object.keys(out)) out[r] = Math.floor(out[r]);
  return out;
}

export function doDismiss(s, units, vill = null) {
  const err = checkDismiss(s, units, vill);
  if (err) throw new GameError(err);
  const refund = dismissRefund(units, vill);
  for (const k of Object.keys(units || {})) {
    if (!units[k]) continue;
    s.units[k] = (s.units[k] || 0) - units[k];
    if (s.units[k] <= 0) delete s.units[k];
  }
  for (const k of VILL_JOBS) if (vill && vill[k]) s.villagers[k] -= vill[k];
  addRes(s, refund);
  return refund;
}

// edelmannen die je hebt: thuis, in opleiding, in je gebied en (via awayNobles) onderweg of elders
export function noblesOwned(s, awayNobles = 0) {
  let n = (s.units.noble || 0) + awayNobles;
  for (const it of s.queues.court || []) n += it.n - it.done;
  for (const g of s.field || []) n += g.units.noble || 0;
  return n;
}
export const noblesMax = (s) => { const L = bLevel(s, 'court'); return L ? BUILDINGS.court.nobles[Math.min(L, BUILDINGS.court.nobles.length) - 1] : 0; };

export function checkTrain(s, unit, n, awayPop = 0, awayNobles = 0) {
  const u = UNITS[unit];
  if (!u || u.wild || !u.building) return 'Onbekende eenheid.';
  if (u.civ && u.civ !== s.civ) return 'Dit is een eenheid van een ander volk.';
  if (!Number.isInteger(n) || n < 1 || n > 500) return 'Ongeldig aantal.';
  if (u.queue === 'castle' && bLevel(s, 'tc') < u.bl) return `Vereist een kasteel: breng je stadscentrum naar het ${AGES[CASTLE_LEVEL].name}.`;
  if (age(s) < u.age) return 'Vereist een later tijdperk.';
  if (u.tech && !techDone(s, u.tech)) return `Vereist het onderzoek ${TECHS[u.tech].name} in de Academie.`;
  const lvl = bLevel(s, u.building);
  if (lvl < u.bl) return `Vereist ${BUILDINGS[u.building].name} niveau ${u.bl}.`;
  if (unit === 'villager' && s.builds.some((j) => j.bid === 1)) return 'Het stadscentrum wordt verbeterd.';
  if ((s.queues[u.queue || u.building] || []).length >= 8) return 'De wachtrij is vol.';
  if (u.noble) {
    if ((s.queues.court || []).length) return 'Er wordt al een edelman opgeleid.';
    if (n > 1) return 'Je leidt één edelman tegelijk op.';
    if (noblesOwned(s, awayNobles) + n > noblesMax(s)) return `Je mag ${noblesMax(s)} edelman${noblesMax(s) > 1 ? 'nen' : ''} hebben: verbeter je Adelshof.`;
  }
  if (homePop(s) + awayPop + n * u.pop > popCap(s)) return 'Niet genoeg bevolkingsruimte. Bouw huizen!';
  if (!canAfford(s.res, u.cost, n)) return 'Niet genoeg grondstoffen.';
  return null;
}

export function doTrain(s, unit, n, now, speed, awayPop = 0, awayNobles = 0) {
  const err = checkTrain(s, unit, n, awayPop, awayNobles);
  if (err) throw new GameError(err);
  const u = UNITS[unit];
  pay(s.res, u.cost, n);
  const key = u.queue || u.building; // eenheden van je volk hebben een eigen wachtrij in het kasteel
  if (!s.queues[key]) s.queues[key] = [];
  const q = s.queues[key];
  const lvl = u.queue === 'castle' ? bLevel(s, 'tc') - CASTLE_LEVEL + 1 : bLevel(s, u.building);
  const dur = Math.round(unitTime(unit, lvl, speed) * drillFactor(s, unit));
  s.qid = (s.qid || 0) + 1; // nummer van de opdracht: zo annuleer je de juiste, ook als de rij intussen opschoof
  // pv: betaald aan de prijs van nu (enkel bij een eenheid die ooit een andere prijs had, zie UNITS[unit].was)
  q.push({ id: s.qid, unit, n, done: 0, dur, start: q.length ? null : now, ...(u.was ? { pv: 1 } : {}) });
  syncTraining(s, now);
}

// Een training annuleren. key = de wachtrij (gebouw, of 'castle'), id = de opdracht (oudere opdrachten zonder id: i = plaats
// in de rij en unit moet kloppen), n = hoeveel (standaard alles wat nog moet komen). Je verliest er de nog niet afgewerkte
// troepen van; wie al klaar is, blijft. De laatste in de rij gaan eerst: wie nu getraind wordt, gaat pas weg als je alles
// annuleert. Annuleer je de opdracht die bezig was, dan begint de volgende in de rij meteen. Geeft terug wat je terugkrijgt.
// it = de opdracht: wie nog aan een oude prijs betaalde (UNITS[unit].was), krijgt die terug en niet de nieuwe.
export function trainCancelRefund(unit, n, it = null) {
  const out = {};
  const u = UNITS[unit];
  const cost = u && (it && u.was && !it.pv ? u.was : u.cost);
  if (u && n > 0) for (const r of RES) if (cost[r]) out[r] = Math.floor(cost[r] * n * TRAIN_CANCEL.refund);
  return out;
}
function findQueued(s, key, id, i, unit) {
  const q = typeof key === 'string' && Object.hasOwn(s.queues, key) ? s.queues[key] : null;
  if (!q) return null;
  const idx = id ? q.findIndex((it) => it.id === id) : (q[i] && !q[i].id && q[i].unit === unit ? i : -1);
  return idx < 0 ? null : { q, idx, it: q[idx] };
}
export function checkCancelTrain(s, key, id, i, unit, n) {
  const f = findQueued(s, key, id, i, unit);
  if (!f || f.it.n - f.it.done <= 0) return 'Deze training is al klaar.';
  if (n !== undefined && n !== null && (!Number.isInteger(n) || n < 1)) return 'Ongeldig aantal.';
  return null;
}
export function doCancelTrain(s, key, id, i, unit, n, now) {
  const err = checkCancelTrain(s, key, id, i, unit, n);
  if (err) throw new GameError(err);
  const { q, idx, it } = findQueued(s, key, id, i, unit);
  const left = it.n - it.done;
  const k = n ? Math.min(n, left) : left;
  if (k < left) it.n -= k;
  else {
    q.splice(idx, 1);
    if (idx === 0 && q[0]) q[0].start = now;
    if (!q.length) delete s.queues[key];
  }
  const refund = trainCancelRefund(it.unit, k, it);
  addRes(s, refund);
  return { unit: it.unit, n: k, refund };
}

export function doAssign(s, alloc, rally) {
  const sl = slots(s);
  const total = homeVillagers(s);
  let sum = 0;
  const next = {};
  for (const r of JOBS) {
    // vissers: wie ze niet meegeeft (oudere browser, bots), houdt ze zoals ze waren
    const v = alloc[r] === undefined && r === 'fish' ? Math.min(s.villagers.fish || 0, sl.fish) : alloc[r];
    if (!Number.isInteger(v) || v < 0) throw new GameError('Ongeldige verdeling.');
    if (v > sl[r]) throw new GameError(r === 'fish' ? 'Te weinig plaats op je bootjes.' : `Te weinig werkplekken voor ${r}.`);
    next[r] = v;
    sum += v;
  }
  if (sum > total) throw new GameError('Zoveel dorpelingen heb je niet.');
  for (const r of JOBS) s.villagers[r] = next[r];
  s.villagers.idle = total - sum;
  if (rally && (rally === 'auto' || JOBS.includes(rally))) s.rally = rally;
}

// Karavanen: naar eenzelfde speler hooguit één per MARKET.tradeGapMs. s.tradeAt = { spelerId: vertrek van de laatste karavaan }.
// Geeft hoeveel ms je nog moet wachten (0 = het mag).
export function tradeWait(s, pid, now) {
  const at = s.tradeAt && s.tradeAt[pid];
  return at ? Math.max(0, at + MARKET.tradeGapMs - now) : 0;
}
// een karavaan naar speler pid vertrekt nu (oude tijdstippen gaan weg, dan blijft de stad klein)
export function noteTrade(s, pid, now) {
  const next = {};
  for (const [k, at] of Object.entries(s.tradeAt || {})) if (at + MARKET.tradeGapMs > now) next[k] = at;
  next[pid] = now;
  s.tradeAt = next;
}

export function marketRate(s) {
  const L = bLevel(s, 'market');
  return L ? MARKET.rate + MARKET.ratePerLevel * (L - 1) : 0;
}

// Wat één dorpeling per uur opbrengt in deze stad (zonder tijdperk en snelheid: die zijn voor alles gelijk), met de molen en het
// gildehuis: het minste en het meeste. Enkel bij voedsel verschillen die: een visser haalt meer dan een boer.
export function villagerYield(s) {
  const bo = boost(s); const min = {}; const max = {};
  for (const r of RES) min[r] = max[r] = GATHER_RATE[r] * (1 + bo[r]);
  if (boatsReady(s) > 0) max.food = Math.max(max.food, FISH.rate * (1 + bo.food) * fishMult(s));
  return { min, max };
}

// Hoeveel 'get' je krijgt per 'give': het deel van de handelaars (marketRate) van wat je dorpelingen er zelf in dezelfde tijd van
// gemaakt hadden. Wat je geeft, telt tegen de snelste manier om het te maken, wat je krijgt tegen de traagste: zo brengt een
// dorpeling die X maakt om het te ruilen nooit evenveel Y op als een dorpeling die meteen Y maakt.
export function tradeRate(s, give, get) {
  const y = villagerYield(s);
  return marketRate(s) * (y.min[get] / y.max[give]);
}

// now = het tijdstip voor de ruilgeschiedenis (s.trades, nieuwste eerst): { t, give, n = gegeven, get, m = gekregen, x = verloren omdat de
// opslag vol was (enkel als er iets verloren ging) }. Zonder now (de bots) wordt er niets bijgehouden.
export function doTrade(s, give, get, amount, now = 0) {
  if (!RES.includes(give) || !RES.includes(get) || give === get) throw new GameError('Ongeldige ruil.');
  const rate = tradeRate(s, give, get);
  if (!rate) throw new GameError('Je hebt een markt nodig.');
  if (!Number.isInteger(amount) || amount < 10) throw new GameError('Ruil minstens 10.');
  if (s.res[give] < amount) throw new GameError('Niet genoeg grondstoffen.');
  const made = Math.floor(amount * rate);
  const had = s.res[get];
  s.res[give] -= amount;
  s.res[get] = Math.min(Math.max(capacity(s), had), had + made);
  if (!now) return;
  const m = Math.min(made, Math.round(s.res[get] - had));
  const row = { t: now, give, n: amount, get, m };
  if (made > m) row.x = made - m;
  s.trades = [row, ...(s.trades || [])].slice(0, MARKET.logMax);
}

export function addResources(s, res) {
  // binnenkomende grondstoffen mogen de opslag niet overschrijden (wat te veel is, gaat verloren)
  const cap = capacity(s);
  for (const r of RES) {
    const add = res[r] || 0;
    if (add > 0) s.res[r] = Math.max(s.res[r], Math.min(cap, s.res[r] + add));
  }
}

export function addUnits(s, units) {
  for (const k of Object.keys(units || {})) if (units[k] > 0) s.units[k] = (s.units[k] || 0) + units[k];
}

// ---------- Academie: onderzoek ----------

export const techDone = (s, id) => !!(s.tech && s.tech[id]);

// Een elite-upgrade (UPGRADES in rules.js) kies je één keer, voor de rest van het seizoen. Ze loopt via dezelfde plek als een onderzoek
// (s.research, dus één tegelijk, en de route /research); klaar = s.tech.elite = id.
export function checkElite(s, id) {
  const U = Object.hasOwn(UPGRADES, id) && UPGRADES[id];
  if (!U) return 'Onbekende upgrade.';
  if (UNITS[U.unit].civ !== s.civ) return 'Deze upgrade is voor een ander volk.';
  const now = s.tech && s.tech.elite;
  if (now) return now === id ? 'Deze upgrade heb je al.' : `Je koos al ${UPGRADES[now] ? UPGRADES[now].name : 'een upgrade'}: één per seizoen.`;
  if (age(s) < ELITE_UP.age) return `Vereist het ${AGES[ELITE_UP.age].name}.`;
  const L = bLevel(s, 'academy');
  if (L < ELITE_UP.academy) return `Vereist Academie niveau ${ELITE_UP.academy}.`;
  if (bLevel(s, 'smithy') < ELITE_UP.smithy) return `Vereist Smidse niveau ${ELITE_UP.smithy}.`;
  if (s.research) return 'Er loopt al een onderzoek.';
  if (tooBig(s, ELITE_UP.cost)) return 'Je opslag is te klein hiervoor: bouw of verbeter een opslagplaats.';
  if (!canAfford(s.res, ELITE_UP.cost)) return 'Niet genoeg grondstoffen.';
  return null;
}

export function checkResearch(s, id) {
  if (Object.hasOwn(UPGRADES, id)) return checkElite(s, id);
  const T = Object.hasOwn(TECHS, id) && TECHS[id];
  if (!T) return 'Onbekend onderzoek.';
  if (techDone(s, id)) return 'Dit heb je al onderzocht.';
  const L = bLevel(s, 'academy');
  if (!L) return 'Bouw eerst een Academie.';
  if (s.research) return 'Er loopt al een onderzoek.';
  if (s.builds.some((j) => s.buildings.find((b) => b.id === j.bid && b.type === 'academy'))) return 'De Academie wordt verbouwd.';
  if (L < T.row) return `Vereist Academie niveau ${T.row} (${AGES[levelAge('academy', T.row)].name}).`;
  if (T.row > 1) {
    const prev = TECH_IDS.find((k) => TECHS[k].line === T.line && TECHS[k].row === T.row - 1);
    if (prev && !techDone(s, prev)) return `Onderzoek eerst ${TECHS[prev].name}.`;
  }
  if (tooBig(s, T.cost)) return 'Je opslag is te klein hiervoor: bouw of verbeter een opslagplaats.';
  if (!canAfford(s.res, T.cost)) return 'Niet genoeg grondstoffen.';
  return null;
}

// kost en duur van een onderzoek of een elite-upgrade
const studyOf = (id) => (Object.hasOwn(UPGRADES, id) ? ELITE_UP : TECHS[id]);
export const researchTime = (id, speed = 1) => Math.max(5000, Math.round((studyOf(id).time * 1000) / speed));

export function doResearch(s, id, now, speed) {
  const err = checkResearch(s, id);
  if (err) throw new GameError(err);
  pay(s.res, studyOf(id).cost);
  s.research = { id, start: now, end: now + researchTime(id, speed) };
}

function finishResearch(s) {
  if (!s.tech) s.tech = {};
  if (Object.hasOwn(UPGRADES, s.research.id)) s.tech.elite = s.research.id; else s.tech[s.research.id] = 1;
  s.research = null;
}

export function townScore(s) {
  let pts = 10;
  for (const id of Object.keys(s.tech || {})) if (TECHS[id]) pts += costValue(TECHS[id].cost) / 50; else if (id === 'elite') pts += costValue(ELITE_UP.cost) / 50;
  for (const b of s.buildings) {
    if (isGift(b.type)) continue; // een verzamelstuk is geen gebouw
    for (let L = 1; L <= b.level; L++) {
      if (b.type === 'tc') { if (L >= 2) pts += costValue(AGE_UP[L].cost) / 50; }
      else pts += costValue(levelCost(b.type, L)) / 50;
      if (BUILDINGS[b.type].score) pts += BUILDINGS[b.type].score;
    }
  }
  pts += totalVillagers(s) * 2;
  pts += unitValue(s.units) / 100;
  return Math.round(pts);
}

// Lichte versie van advance() voor overzichten van veel steden (wereldkaart, ranglijst): enkel de bouwwerken die al klaar
// zijn, toepassen. Geen productie, training of gebeurtenissen in het gebied (dat kost veel rekentijd per stad).
export function settleBuilds(s, t) {
  const done = (s.builds || []).filter((j) => j.end <= t).sort((a, b) => a.end - b.end);
  for (const j of done) finishBuild(s, j);
  return s;
}

// De stad van iemand die elders vecht, op tijdstip t: bouwwerken én onderzoek die intussen klaar zijn (smidse, Academie, Adelshof,
// tijdperk). De bewaarde stad loopt achter zolang de speler niets doet: zonder dit telde een smidse die tijdens de mars klaar was, niet.
export function settleWar(s, t) {
  settleBuilds(s, t);
  if (s.research && s.research.end <= t) finishResearch(s);
  return s;
}

export function publicSummary(s) {
  return {
    age: age(s),
    buildings: s.buildings.filter((b) => b.level > 0 && b.type !== 'wall' && !isGift(b.type)).length,
    wall: bLevel(s, 'wall'),
    monument: bLevel(s, 'monument'),
    score: townScore(s),
    loyalty: Math.floor(loyalty(s)),
    shield: s.loyShield && s.loyShield > s.t ? s.loyShield : 0,
    unrest: s.unrest || 0, // onrust: tot dan herstelt de trouw niet (de browser vergelijkt met nu)
    vassal: isVassal(s) ? { lord: s.vas.lord, lname: s.vas.lname, ltown: s.vas.ltown, until: s.vas.until } : null,
  };
}
