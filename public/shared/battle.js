// Gevechtsberekening (gedeeld zodat de browser een simulator kan tonen).
import { UNITS, COMBAT, RES, TECHS, PRIEST, CATAPULT, INTERCEPT, ELITE, carryMult, faith, withoutNobles } from './rules.js';

const TYPES = ['inf', 'cav', 'rng'];

// bonus van een eenheid tegen één soort vijand (0 = geen); 'unique' = tegen de elite van andere volkeren
const bonusVs = (u, v) => (u.bonus ? Object.keys(u.bonus).reduce((a, t) => a + (t === v.type || (t === 'unique' && v.unique) ? u.bonus[t] : 0), 0) : 0);

// wat het onderzoek van de Academie betekent in een automatisch uitgerekende slag (zie auto bij TECHS in rules.js)
export function techMods(tech) {
  const m = { atk: { inf: 0, cav: 0, rng: 0 }, def: { inf: {}, cav: {}, rng: {} }, towers: 0, burn: { rng: 0, art: 0 }, wall: 0, rams: 1, siegeWalls: 0 };
  for (const id of Object.keys(tech || {})) {
    const a = TECHS[id] && TECHS[id].auto;
    if (!a) continue;
    for (const t of Object.keys(a.atk || {})) m.atk[t] += a.atk[t];
    for (const t of Object.keys(a.def || {})) for (const v of Object.keys(a.def[t])) m.def[t][v] = (m.def[t][v] || 0) + a.def[t][v];
    for (const t of Object.keys(a.burn || {})) m.burn[t] += a.burn[t];
    if (a.towers) m.towers += a.towers;
    if (a.wall) m.wall += a.wall;
    if (a.rams) m.rams *= a.rams;
    if (a.siegeWalls) m.siegeWalls += a.siegeWalls;
  }
  return m;
}

// Het onderzoek geldt niet voor belegeringstuig, priesters en edelmannen (zoals in de live slag).
const techFits = (u) => !u.siege && !u.support && !u.noble;
// Hoeveel sterker het onderzoek een eenheid maakt, voor aanvaller en verdediger even veel: atk = tegen iedereen (flankrit:
// ruiterij +10%), def = tegen één soort vijand (schildmuur: voetvolk +30% tegen schutters).
const techAtk = (u, tm) => (tm && techFits(u) ? tm.atk[u.type] || 0 : 0);
const techVs = (u, tm, t) => (tm && techFits(u) ? (tm.def[u.type] || {})[t] || 0 : 0);

// De aanvalskracht van een leger op zich (smidse en onderzoek), zonder te weten wie er tegenover staat.
export function attackPower(units, smithy = 0, tech = null) {
  const tm = tech ? techMods(tech) : null;
  let raw = 0;
  for (const k of Object.keys(units || {})) {
    const u = UNITS[k];
    if (u && u.atk) raw += u.atk * (units[k] || 0) * (1 + techAtk(u, tm));
  }
  return { total: raw * (1 + COMBAT.smithyBonus * smithy) };
}

// De verdediging van een leger op zich: het gemiddelde tegen voetvolk, ruiters en schutters.
export function averageDefense(units) {
  let d = 0;
  for (const k of Object.keys(units || {})) {
    const u = UNITS[k];
    if (u && u.def && !u.wallsOnly) d += (TYPES.reduce((a, t) => a + (u.def[t] || 0), 0) / TYPES.length) * (u.defMult || 1) * (units[k] || 0);
  }
  return d;
}

// Wat deze verdedigers waard zijn tegen één soort aanvaller u: elke verdediger met zijn verdediging tegen dat soort (voetvolk,
// ruiters, schutters), zijn onderzoek en zijn bonus. Stormrammen vechten niet mee. fear = hoe bang de verdedigers zijn voor de
// olifanten van de aanvaller (0..0,3; belegeringstuig niet). scare = het deel van olifanten, maal hun angst.
// Geeft { full, felt, scare }: felt = wat de aanvaller ervan voelt, want zijn eigen
// bonus (kameel tegen ruiters, speerdrager tegen ruiters: antiCav) of onderzoek (schildmuur tegen schutters) telt enkel bij
// de verdedigers voor wie die geldt.
function defenseVs(u, units, ta, td, fear = 0) {
  let full = 0; let felt = 0; let scare = 0;
  const own = 1 + techAtk(u, ta);
  for (const k of Object.keys(units || {})) {
    const v = UNITS[k]; const n = units[k] || 0;
    if (!v || !v.def || v.wallsOnly || n <= 0) continue;
    const d = n * (v.def[u.type] || 0) * (v.siege ? 1 : 1 - fear) * (1 + techVs(v, td, u.type)) * (v.defMult || 1) * (1 + bonusVs(v, u) * 0.5) * (1 + techAtk(v, td));
    full += d; scare += d * (v.fear || 0);
    felt += d / ((1 + bonusVs(u, v) + (v.type === 'cav' ? u.antiCav || 0 : 0)) * ((own + techVs(u, ta, v.type)) / own));
  }
  return { full, felt, scare };
}

// safe: de aanvaller won, dus zijn katapulten stonden buiten bereik: ze verliezen maar CATAPULT.safe van de rest
function survivors(units, loss, safe = false) {
  const out = {};
  for (const k of Object.keys(units || {})) {
    const n = units[k] || 0;
    // taai (hopliet, onsterfelijke) of berserker (geneest: een deel van de gesneuvelden staat weer op)
    const tough = ((UNITS[k] && UNITS[k].tough) || 0) + (UNITS[k] && UNITS[k].regen ? ELITE.regenTough : 0);
    const l = safe && (k === 'catapult' || (UNITS[k] && UNITS[k].wallRange)) ? loss * CATAPULT.safe : loss; // ook de bombarde
    if (n > 0) out[k] = Math.max(0, Math.round(n * (1 - l * (1 - tough))));
  }
  return out;
}

// hoeveel 'stormrammen' een leger telt tegen muren (art = extra voor katapulten en stenenwerpers: brandende projectielen)
export const wallBreakers = (units, art = 0) => Object.keys(units || {}).reduce((a, k) => a + ((UNITS[k] && UNITS[k].walls) || 0) * (units[k] || 0) * (UNITS[k] && UNITS[k].artillery ? 1 + art : 1), 0);

// Voetvolk hakt traag op een poort (zoals in een live slag): COMBAT.footPerRam soldaten tellen als één ram, ruiters de helft,
// hooguit COMBAT.footRams (er staat maar zoveel volk tegelijk aan een poort). Schutters, verkenners, priesters, edelmannen en
// belegeringstuig niet.
export function footBreakers(units) {
  let n = 0;
  for (const k of Object.keys(units || {})) {
    const u = UNITS[k];
    if (!u || u.siege || u.ranged || u.scout || u.support || u.noble) continue;
    n += (units[k] || 0) * (u.type === 'cav' ? 0.5 : 1);
  }
  return Math.min(COMBAT.footRams, n / COMBAT.footPerRam);
}

// Wat één soort van zijn aanval overhoudt tegen zoveel niveaus muur (belegeringstuig: alles)
const wallKeep = (u, wallEff) => (u.siege || !(wallEff > 0) ? 1 : Math.max(1 - COMBAT.wallMaxPen, 1 - wallEff * (COMBAT.wallAtk[u.type] || 0)));

// Wat er van de aanval overblijft tegen een muur die het belegeringstuig niet opheft (wallEff niveaus): ruiters kunnen niets
// tegen een muur, voetvolk moet een poort openhakken, schutters schieten er nog over (COMBAT.wallAtk). 1 = geen muur.
export function wallPenalty(units, wallEff) {
  if (!(wallEff > 0)) return 1;
  let all = 0; let kept = 0;
  for (const k of Object.keys(units || {})) {
    const u = UNITS[k];
    if (!u || !u.atk) continue;
    const a = u.atk * (units[k] || 0);
    all += a;
    kept += a * wallKeep(u, wallEff);
  }
  return all > 0 ? kept / all : 1;
}

// Hoeveel muur er overblijft na het belegeringstuig (en het hakken van het voetvolk) van dit leger. td = onderzoek van de
// verdediger (techMods: ijzerbeslag), ta = van de aanvaller (brandende projectielen).
export function wallLeft(units, wall, ta = null, td = null) {
  if (!(wall > 0)) return 0;
  const rams = (wallBreakers(units, ta ? ta.siegeWalls : 0) + footBreakers(units)) * (td ? td.rams : 1);
  return Math.max(0, wall - rams / COMBAT.ramsPerWallLevel);
}

export function subtractUnits(a, b) {
  const out = {};
  for (const k of Object.keys(a || {})) out[k] = Math.max(0, (a[k] || 0) - ((b && b[k]) || 0));
  return out;
}

export const countUnits = (u) => Object.values(u || {}).reduce((a, b) => a + (b || 0), 0);

// Een deel van de troepen kiezen (troepen terughalen bij een bondgenoot of uit de heuvelstad): per soort hooguit wat er is.
// want = null: alles. Onbekende soorten, negatieve of ongeldige aantallen tellen niet.
export function pickUnits(have, want) {
  const out = {};
  for (const k of Object.keys(have || {})) {
    const n = want == null ? (have[k] || 0) : Math.min(have[k] || 0, Math.max(0, Math.floor(Number(want[k]) || 0)));
    if (n > 0) out[k] = n;
  }
  return out;
}

// groups: [{ key, units }] - de eigen troepen van de verdediger en eventuele ondersteuning
// attTech / defTech: het onderzoek van aanvaller en verdediger (Academie); edge = voordeel van een oude rivaal (rivalEdge)
//
// Wie wint? Elke soort aanvaller wordt gewogen tegen de verdediging die ze echt tegenover zich krijgt (soort tegen soort):
//   deel = haar aanvalskracht / de hele verdediging tegen die soort (troepen, dorpelingen, torens en muur)
// Alle delen samen meer dan 1 = de aanvaller wint. 60% van wat de ruiters nodig hebben + 50% van wat het voetvolk nodig heeft,
// is dus genoeg. Zo maken extra troepen een leger nooit zwakker, en telt een bonus enkel tegen wie hij geldt, niet tegen torens
// en muren. Angst voor olifanten idem: enkel soldaten en ruiters zijn bang, nooit torens, muren of dorpelingen, en het geldt aan
// beide kanten (tot 22/12/2026 met gemiddelden: 20 strijdwagens verloren van een lege stad met torens, maar wonnen als er één
// boogschutter thuis was). A en D in de uitslag: A = de aanvalskracht met de bonussen, D = A / alle delen samen.
export function resolveBattle({ attUnits, attSmithy = 0, groups, defSmithy = 0, wall = 0, towerDef = 0, baseDef = 0, attTech = null, defTech = null, edge = null }) {
  const defAll = {};
  for (const g of groups) for (const k of Object.keys(g.units || {})) defAll[k] = (defAll[k] || 0) + (g.units[k] || 0);
  const ta = techMods(attTech); const td = techMods(defTech);
  // edelmannen blijven achter de linies: enkel de rest van het leger vecht (zie withoutNobles in rules.js)
  const fight = withoutNobles(attUnits);
  // priesters: geloof geeft moed (tot +15%) en neemt de angst voor olifanten weg
  const fA = faith(fight); const fD = faith(defAll);
  const attMult = (1 + COMBAT.smithyBonus * attSmithy) * (1 + PRIEST.auto * fA) * (1 + ((edge && edge[0]) || 0));
  const defMult = (1 + COMBAT.smithyBonus * defSmithy) * (1 + PRIEST.auto * fD) * (1 + ((edge && edge[1]) || 0));
  if (wall > 0 && td.wall) wall += td.wall; // kokende pek
  // wat het belegeringstuig niet opheft, maakt de verdediging sterker en de aanval zwakker (zonder rammen: veel)
  const wallEff = wallLeft(fight, wall, ta, td);
  const wallPen = wallPenalty(fight, wallEff);
  // torens: torenkruisbogen van de verdediger maken ze sterker; vuurpijlen (met schutters) en brandende projectielen (met
  // geschut) van de aanvaller zwakker, en voetvolk met schildmuur heeft er minder last van
  const has = (f) => Object.keys(fight).some((k) => (fight[k] || 0) > 0 && UNITS[k] && f(UNITS[k]));
  const burn = (has((u) => u.type === 'rng' && !u.siege) ? ta.burn.rng : 0) + (has((u) => u.artillery) ? ta.burn.art : 0);
  // de aanvallers, per soort: p = hun aanvalskracht (smidse, onderzoek, priesters, rivaal en wat de muur ervan overlaat)
  const hitters = [];
  let sum = 0; let fear = 0;
  for (const k of Object.keys(fight)) {
    const u = UNITS[k]; const n = fight[k] || 0;
    if (!u || !u.atk || n <= 0) continue;
    const p = u.atk * n * (1 + techAtk(u, ta)) * attMult * wallKeep(u, wallEff);
    hitters.push({ u, p });
    sum += p; fear += (u.fear || 0) * p;
  }
  // aanvallende olifanten: de verdedigers zijn bang volgens hun aandeel in de aanval (geloof neemt de angst weg)
  const fearD = Math.min(0.3, (sum > 0 ? fear / sum : 0) * (1 - fD));
  // de verdediging tegen één soort aanvaller, met zoveel verdediging van de troepen
  const total = (u, troops) => (troops * defMult * (1 - ELITE.pierceK * (u.pierce || 0)) // kogels door pantser (janitsaren)
    + baseDef + towerDef * Math.max(0, 1 + td.towers - burn - techVs(u, ta, 'rng')) + COMBAT.wallFlat * wallEff)
    * (1 + COMBAT.wallBonus * wallEff);
  let A = 0; let share = 0;
  for (const { u, p: p0 } of hitters) {
    const d = defenseVs(u, defAll, ta, td, fearD);
    const felt = total(u, d.felt); const full = total(u, d.full);
    // verdedigende olifanten: de aanvallers zijn bang volgens hun aandeel in de hele verdediging (één olifant achter een muur
    // met torens maakt dus geen heel leger bang)
    const fearA = u.siege || !(full > 0) ? 0 : Math.min(0.3, ((full - total(u, d.full - d.scare)) / full) * (1 - fA));
    const p = p0 * (1 - fearA);
    A += felt > 0 ? (p * full) / felt : p;
    share += felt > 0 ? p / felt : Infinity;
  }
  // geen aanvallers die kunnen slaan (enkel verkenners, edelmannen of stormrammen): de verdediging tegen voetvolk, voor het rapport
  const D = hitters.length ? A / share : total(UNITS.sword, defenseVs(UNITS.sword, defAll, null, td).full);

  const attWins = A > D;
  let attLoss;
  let defLoss;
  if (attWins) {
    attLoss = D > 0 ? Math.pow(D / A, COMBAT.lossExponent) : 0;
    defLoss = 1;
  } else {
    attLoss = 1;
    defLoss = D > 0 && A > 0 ? Math.pow(A / D, COMBAT.lossExponent) : 0;
  }
  const attLeft = survivors(attUnits, attLoss, attWins && wall > 0);
  // de edelmannen stonden achteraan: na een overwinning komen ze allemaal mee, na een nederlaag sneuvelen ze allemaal
  if (attLeft.noble != null) attLeft.noble = attWins ? attUnits.noble || 0 : 0;
  const groupsLeft = groups.map((g) => ({ key: g.key, units: survivors(g.units, defLoss) }));

  // De muur van de verliezer: wint de aanvaller, dan verliest ze levens (wallHit, % van een niveau: de bestorming + wat zijn
  // overlevende rammen en voetvolk erop beukten) en slaan zijn rammen bressen (breaches muurstukken in puin, zie breachWalls).
  // Staat er (bijna) geen muur meer, dan beschadigen veel rammen het monument.
  let wallHit = 0;
  let breaches = 0;
  let monumentDamage = 0;
  if (attWins) {
    const left = wallBreakers(attLeft, ta.siegeWalls) * td.rams;
    if (wall > 0) {
      wallHit = Math.round(Math.min(COMBAT.maxWallDamage * 100, COMBAT.wallWear + (left + footBreakers(attLeft) * td.rams) * COMBAT.ramWear));
      breaches = Math.min(COMBAT.maxBreaches, Math.floor((left + 2 + 1e-9) / 3));
    }
    if (left >= COMBAT.ramsPerMonument && wall - wallHit / 100 <= 0) monumentDamage = 1;
  }
  return {
    attWins, A: Math.round(A), D: Math.round(D), attLoss, defLoss, attLeft, groupsLeft,
    attLost: subtractUnits(attUnits, attLeft),
    groupsLost: groups.map((g, i) => ({ key: g.key, units: subtractUnits(g.units, groupsLeft[i].units) })),
    wallEff: Math.round(wallEff * 100) / 100, wallPen: Math.round(wallPen * 1000) / 1000, wallHit, breaches, monumentDamage,
  };
}

// De vaste uitslag van een automatisch uitgerekende slag, voor de replay (setFate in fieldbattle.js): wie wint en hoeveel er
// per soort overleven, met dezelfde sleutels als battleOutcome (aanvaller '0||soort', verdediger '1|groep|soort').
export function fateOf(b, groups) {
  const left = {};
  for (const [k, n] of Object.entries(b.attLeft || {})) left[`0||${k}`] = n;
  groups.forEach((g, i) => { for (const [k, n] of Object.entries((b.groupsLeft[i] && b.groupsLeft[i].units) || {})) left[`1|${g.key}|${k}`] = n; });
  return { win: b.attWins ? 0 : 1, left };
}

export function resolveScouting(attScouts, defScouts) {
  if (attScouts > defScouts) {
    const loss = defScouts > 0 ? Math.pow(defScouts / attScouts, COMBAT.lossExponent) : 0;
    return { success: true, left: Math.max(0, Math.round(attScouts * (1 - loss))) };
  }
  return { success: false, left: 0 };
}

// age = tijdperk van de aanvaller: hoe later, hoe meer buit je troepen meedragen (WAR.carry); zonder age het ruwe getal
export function carryCapacity(units, age = 0) {
  let c = 0;
  for (const k of Object.keys(units || {})) if (UNITS[k]) c += (UNITS[k].carry || 0) * (units[k] || 0);
  return age ? Math.round(c * carryMult(age)) : c;
}

// Verdeel de draagcapaciteit zo eerlijk mogelijk over de beschikbare grondstoffen.
export function computeLoot(available, capacity) {
  const take = { food: 0, wood: 0, stone: 0, gold: 0 };
  let left = capacity;
  let keys = RES.filter((r) => available[r] >= 1);
  while (left >= 1 && keys.length) {
    const share = left / keys.length;
    const next = [];
    for (const k of keys) {
      const can = available[k] - take[k];
      const t = Math.min(can, share);
      take[k] += t;
      left -= t;
      if (available[k] - take[k] >= 1) next.push(k);
    }
    keys = next;
  }
  for (const r of RES) take[r] = Math.floor(take[r]);
  return take;
}

// tech: onderzoek van de eigenaar (hoefijzers maken ruiterij 10% sneller)
export function slowestSpeed(units, tech = null) {
  let s = Infinity;
  const hs = !!(tech && tech.horseshoes);
  for (const k of Object.keys(units || {})) {
    if ((units[k] || 0) <= 0 || !UNITS[k]) continue;
    s = Math.min(s, UNITS[k].speed * (hs && UNITS[k].type === 'cav' && !UNITS[k].noble ? 1.1 : 1));
  }
  return s === Infinity ? 0 : s;
}

// ---------- verkenners onderweg tegemoet gaan ----------
// Kan deze soort verkenners vangen? Niet: edelman, priester en belegeringstuig (rammen, katapulten, stenenwerpers).
export const canCatch = (k) => !!UNITS[k] && !UNITS[k].siege && !INTERCEPT.noCatch.includes(k);
export function catchers(units) {
  let n = 0;
  for (const k of Object.keys(units || {})) if (canCatch(k)) n += units[k] || 0;
  return n;
}
// Elke soldaat vangt één verkenner: zijn er minstens evenveel vangers als verkenners, dan worden ze allemaal gevangen;
// anders een deel (zoals resolveScouting in de stad) en de rest trekt verder. De vangers verliezen niets (verkenners vechten niet).
export function catchScouts(scouts, units) {
  const c = catchers(units);
  if (scouts <= 0) return { caught: 0, left: 0 };
  if (c >= scouts) return { caught: scouts, left: 0 };
  const caught = Math.min(scouts, Math.round(scouts * Math.pow(c / scouts, COMBAT.lossExponent)));
  return { caught, left: scouts - caught };
}

// ---------- open veldslag: een aanval onderweg tegemoet gaan ----------
// Reistijd in ms voor een afstand (tegels) aan een snelheid (tegels per uur) bij wereldsnelheid ws (zoals travelMs op de server).
export const travelTime = (dist, speed, ws = 1) => Math.max(10000, Math.round((dist / speed) * 3600000 / ws));
// Waar en wanneer troepen uit stad 'home' (x, y) een aanval m ontmoeten die van (fx, fy) naar (tx, ty) trekt tussen dep en arr.
// speed = tempo van de traagste uit je groep. Ze lopen recht naar het leger toe; het leger loopt verder naar je stad.
// Geeft { at, x, y, left (tijd tot de aanval aankomt) }; x, y in dezelfde tegelcoördinaten als de mars.
export function interceptPlan(m, home, speed, now, ws = 1) {
  const span = Math.max(1, m.arr - m.dep);
  const f0 = Math.min(1, Math.max(0, (now - m.dep) / span));
  const px = m.fx + (m.tx - m.fx) * f0; const py = m.fy + (m.ty - m.fy) * f0;
  const left = Math.max(0, m.arr - now);
  const td = travelTime(Math.hypot(px - home.x, py - home.y), speed, ws);
  const f = left / (left + td);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { at: now + Math.round(f * td), x: r3(home.x + (px - home.x) * f), y: r3(home.y + (py - home.y) * f), left };
}
