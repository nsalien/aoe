// Gevechtsberekening (gedeeld zodat de browser een simulator kan tonen).
import { UNITS, COMBAT, RES, TECHS, PRIEST, CATAPULT, INTERCEPT, ELITE, carryMult, faith, withoutNobles } from './rules.js';

const TYPES = ['inf', 'cav', 'rng'];

// samenstelling van een leger: aandeel voetvolk, ruiterij, schutters en eenheden van een volk
export function composition(units) {
  const c = { inf: 0, cav: 0, rng: 0, unique: 0 };
  let n = 0;
  for (const k of Object.keys(units || {})) {
    const u = UNITS[k]; const v = units[k] || 0;
    if (!u || v <= 0) continue;
    c[u.type] += v; if (u.unique) c.unique += v; n += v;
  }
  if (n) for (const t of Object.keys(c)) c[t] /= n;
  return c;
}

// bonus van een eenheid tegen een tegenstander met deze samenstelling (0 = geen)
const bonusVs = (u, comp) => (u.bonus && comp ? Object.keys(u.bonus).reduce((a, t) => a + u.bonus[t] * (comp[t] || 0), 0) : 0);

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
// ruiterij +10%), def = tegen één soort vijand (schildmuur: voetvolk +30% tegen schutters). Dat laatste weegt als aanvaller
// mee naar de samenstelling van de verdediger (foe), als verdediger naar het aandeel van elke soort in de aanval (unitDefense).
const techAtk = (u, tm) => (tm && techFits(u) ? tm.atk[u.type] || 0 : 0);
const techVs = (u, tm, t) => (tm && techFits(u) ? (tm.def[u.type] || {})[t] || 0 : 0);

export function attackPower(units, smithy = 0, foe = null, tech = null) {
  const byType = { inf: 0, cav: 0, rng: 0 };
  const tm = tech ? techMods(tech) : null;
  let fear = 0; let pierce = 0;
  for (const k of Object.keys(units || {})) {
    const u = UNITS[k];
    if (!u || !u.atk) continue;
    let tk = 1 + techAtk(u, tm);
    if (foe) for (const t of TYPES) tk += techVs(u, tm, t) * (foe[t] || 0);
    const a = u.atk * (units[k] || 0) * (1 + bonusVs(u, foe)) * tk;
    byType[u.type] += a;
    if (u.fear) fear += u.fear * a;
    if (u.pierce) pierce += u.pierce * a;
  }
  const raw = byType.inf + byType.cav + byType.rng;
  const mult = 1 + COMBAT.smithyBonus * smithy;
  const total = raw * mult;
  return { total, byType, fear: raw ? fear / raw : 0, pierce: raw ? pierce / raw : 0 };
}

// verdediging; foe = samenstelling van de aanvaller (voor bonussen tegen dat soort vijand)
export function unitDefense(units, shares, foe = null, tm = null) {
  let d = 0;
  for (const k of Object.keys(units || {})) {
    const u = UNITS[k];
    if (!u || !u.def) continue;
    let per = 0;
    for (const t of TYPES) per += shares[t] * u.def[t] * (1 + techVs(u, tm, t));
    per *= (u.defMult || 1) * (1 + bonusVs(u, foe) * 0.5) * (1 + techAtk(u, tm));
    d += per * (units[k] || 0);
  }
  return d;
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
    kept += u.siege ? a : a * Math.max(1 - COMBAT.wallMaxPen, 1 - wallEff * (COMBAT.wallAtk[u.type] || 0));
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
export function resolveBattle({ attUnits, attSmithy = 0, groups, defSmithy = 0, wall = 0, towerDef = 0, baseDef = 0, attTech = null, defTech = null, edge = null }) {
  const defAll = {};
  for (const g of groups) for (const k of Object.keys(g.units || {})) defAll[k] = (defAll[k] || 0) + (g.units[k] || 0);
  const ta = techMods(attTech); const td = techMods(defTech);
  // edelmannen blijven achter de linies: enkel de rest van het leger vecht (zie withoutNobles in rules.js)
  const fight = withoutNobles(attUnits);
  const att = attackPower(fight, attSmithy, composition(defAll), attTech);
  // priesters: geloof geeft moed (tot +15%) en neemt de angst voor olifanten weg
  const fA = faith(fight); const fD = faith(defAll);
  const A0 = att.total * (1 + PRIEST.auto * fA) * (1 + ((edge && edge[0]) || 0));
  const shares = { inf: 1, cav: 0, rng: 0 };
  if (A0 > 0) for (const t of TYPES) shares[t] = att.byType[t] / (att.byType.inf + att.byType.cav + att.byType.rng);
  if (wall > 0 && td.wall) wall += td.wall; // kokende pek
  // torens: torenkruisbogen van de verdediger maken ze sterker; vuurpijlen (met schutters) en brandende projectielen (met
  // geschut) van de aanvaller zwakker, en voetvolk met schildmuur heeft er minder last van (naar zijn aandeel in de aanval)
  const has = (f) => Object.keys(fight).some((k) => (fight[k] || 0) > 0 && UNITS[k] && f(UNITS[k]));
  const burn = (has((u) => u.type === 'rng' && !u.siege) ? ta.burn.rng : 0) + (has((u) => u.artillery) ? ta.burn.art : 0);
  const shield = TYPES.reduce((a, t) => a + shares[t] * (ta.def[t].rng || 0), 0);
  const tDef = towerDef * Math.max(0, 1 + td.towers - burn - shield);
  // wat het belegeringstuig niet opheft, maakt de verdediging sterker en de aanval zwakker (zonder rammen: veel)
  const wallEff = wallLeft(fight, wall, ta, td);
  const wallPen = wallPenalty(fight, wallEff);
  const A = A0 * wallPen;
  const attComp = composition(fight);
  let du = 0;
  for (const g of groups) du += unitDefense(g.units, shares, attComp, td);
  du *= 1 + ((edge && edge[1]) || 0);
  du *= 1 - ELITE.pierceK * att.pierce; // kogels door pantser (janitsaren)
  const D = (du * (1 + COMBAT.smithyBonus * defSmithy) * (1 + PRIEST.auto * fD) + baseDef + tDef + COMBAT.wallFlat * wallEff)
    * (1 + COMBAT.wallBonus * wallEff) * (1 - Math.min(0.3, att.fear * (1 - fD)));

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
