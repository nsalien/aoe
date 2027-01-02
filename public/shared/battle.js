// Gevechtsberekening (gedeeld zodat de browser een simulator kan tonen).
import { UNITS, BUILDINGS, COMBAT, RES, TECHS, PRIEST, CATAPULT, ELITE, carryMult, faith, withoutNobles, noblesAfter, unitValue } from './rules.js';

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

// Wie verliest er het meest bij de winnaar? Zijn verliezen samen (loss, deel van de waarde van zijn leger) liggen vast; ze worden
// verdeeld volgens need[k] = hoeveel soldaten van soort k je zou nodig hebben om deze vijand alleen aan te kunnen. Ridders tegen
// boogschutters: weinig, dus ze verliezen weinig; speerdragers tegen boogschutters: veel, dus veel. Zo gaat het ook in een live slag
// (gemeten op 900 slagen: het verlies per soort volgt need bijna één op één). Hooguit COMBAT.lossSpread keer meer of minder dan
// gemiddeld, nooit meer dan alles. Wie niet in need staat (priesters, belegeringstuig, edelmannen), verliest het gemiddelde.
// Geeft per soort het deel dat sneuvelt.
export function lossSpread(units, loss, need) {
  const ks = Object.keys(need || {}).filter((k) => (units[k] || 0) > 0 && need[k] > 0 && need[k] < Infinity);
  const val = {}; let V = 0; let mean = 0;
  for (const k of ks) { val[k] = unitValue({ [k]: units[k] }); V += val[k]; mean += val[k] * need[k]; }
  const out = {};
  for (const k of Object.keys(units || {})) out[k] = loss;
  if (ks.length < 2 || !(loss > 0 && loss < 1) || !(V > 0)) return out;
  mean /= V;
  const S = COMBAT.lossSpread;
  const w = {};
  for (const k of ks) w[k] = Math.min(S, Math.max(1 / S, need[k] / mean));
  // deel = 1 - (1 - loss)^(c x w): c zo dat de verloren waarde samen gelijk blijft
  const part = (c, k) => 1 - Math.pow(1 - loss, c * w[k]);
  let lo = 1 / S; let hi = S;
  for (let i = 0; i < 40; i++) {
    const c = (lo + hi) / 2;
    if (ks.reduce((a, k) => a + val[k] * part(c, k), 0) < loss * V) lo = c; else hi = c;
  }
  for (const k of ks) out[k] = part((lo + hi) / 2, k);
  return out;
}
// Wie telt mee in die verdeling: soldaten die echt vechten.
const bleeds = (u) => u.atk > 0 && !u.siege && !u.support && !u.noble;

// parts: per soort het deel dat sneuvelt (lossSpread), of één getal voor iedereen.
// safe: de aanvaller won, dus zijn katapulten stonden buiten bereik: ze verliezen maar CATAPULT.safe van de rest
// won: dit leger won, dus zijn priesters bleven achter de troepen: ze verliezen maar PRIEST.autoLoss van de rest
function survivors(units, parts, safe = false, won = false) {
  const out = {};
  for (const k of Object.keys(units || {})) {
    const n = units[k] || 0;
    const loss = typeof parts === 'number' ? parts : parts[k];
    // taai (hopliet, onsterfelijke) of berserker (geneest: een deel van de gesneuvelden staat weer op)
    const tough = ((UNITS[k] && UNITS[k].tough) || 0) + (UNITS[k] && UNITS[k].regen ? ELITE.regenTough : 0);
    const l = safe && (k === 'catapult' || (UNITS[k] && UNITS[k].wallRange)) ? loss * CATAPULT.safe // ook de bombarde
      : won && UNITS[k] && UNITS[k].support ? loss * PRIEST.autoLoss : loss;
    if (n > 0) out[k] = Math.max(0, Math.round(n * (1 - l * (1 - tough))));
  }
  return out;
}

// hoeveel 'stormrammen' een leger telt tegen muren (art = extra voor katapulten en stenenwerpers: brandende projectielen)
export const wallBreakers = (units, art = 0) => Object.keys(units || {}).reduce((a, k) => a + ((UNITS[k] && UNITS[k].walls) || 0) * (units[k] || 0) * (UNITS[k] && UNITS[k].artillery ? 1 + art : 1), 0);

// Beschadigt de winnende aanvaller het monument? Genoeg overlevend belegeringstuig, en (bijna) geen muur meer. 1 = een niveau. Ook na een live slag
// (fieldResult in game.js). ctx = { attTech, defTech, wall }, wallHit = % dat de muur in deze slag verloor.
export function monumentHit(attLeft, ctx, wallHit) {
  const { attTech = null, defTech = null, wall = 0 } = ctx || {};
  return wallBreakers(attLeft, techMods(attTech).siegeWalls) * techMods(defTech).rams >= COMBAT.ramsPerMonument && wall - wallHit / 100 <= 0 ? 1 : 0;
}

// Voetvolk hakt traag op een poort (zoals in een live slag): COMBAT.footPerRam soldaten tellen als één ram, ruiters de helft,
// hooguit COMBAT.footRams (er staat maar zoveel volk tegelijk aan een poort). Schutters, verkenners, spionnenvangers, priesters, edelmannen en
// belegeringstuig niet.
export function footBreakers(units) {
  let n = 0;
  for (const k of Object.keys(units || {})) {
    const u = UNITS[k];
    if (!u || u.siege || u.ranged || u.spy || u.support || u.noble) continue;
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

// Welk deel van de torens het belegeringstuig uitschakelt dat overblijft als de hele muur opgeheven is (0..COMBAT.towerMaxCut).
// wall = het muurniveau dat telt; ijzerbeslag (td.rams) geldt voor de muur, niet voor de torens. Voetvolk raakt geen torens.
export function towerCut(units, wall, towerDef, ta = null, td = null) {
  if (!(towerDef > 0)) return 0;
  const siege = wallBreakers(units, ta ? ta.siegeWalls : 0);
  const spare = Math.min(siege, siege + footBreakers(units) - (Math.max(0, wall) * COMBAT.ramsPerWallLevel) / (td ? td.rams : 1));
  return spare > 0 ? Math.min(COMBAT.towerMaxCut, (spare * COMBAT.ramTower * BUILDINGS.tower.defense) / towerDef) : 0;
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
// en muren. Wie wint, verliest vooral de soorten die het zwakst staan tegen deze vijand (lossSpread). Angst voor olifanten idem: enkel soldaten en ruiters zijn bang, nooit torens, muren of dorpelingen, en het geldt aan
// beide kanten (tot 22/12/2026 met gemiddelden: 20 strijdwagens verloren van een lege stad met torens, maar wonnen als er één
// boogschutter thuis was). A en D in de uitslag: A = de aanvalskracht met de bonussen, D = A / alle delen samen.
export function resolveBattle({ attUnits, attSmithy = 0, groups, defSmithy = 0, wall = 0, towerDef = 0, baseDef = 0, attTech = null, defTech = null, edge = null }) {
  const defAll = {};
  // edelmannen wachten buiten en verkenners en spionnenvangers doen niet mee, aan beide kanten (zie withoutNobles in rules.js)
  for (const g of groups) for (const [k, n] of Object.entries(withoutNobles(g.units))) defAll[k] = (defAll[k] || 0) + (n || 0);
  const ta = techMods(attTech); const td = techMods(defTech);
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
  // belegeringstuig dat over is na de muur, schakelt een deel van de torens uit
  const cut = towerCut(fight, wall, towerDef, ta, td);
  const towers = towerDef * (1 - cut);
  // de aanvallers, per soort: p = hun aanvalskracht (smidse, onderzoek, priesters, rivaal en wat de muur ervan overlaat)
  const hitters = [];
  let sum = 0; let fear = 0;
  for (const k of Object.keys(fight)) {
    const u = UNITS[k]; const n = fight[k] || 0;
    if (!u || !u.atk || n <= 0) continue;
    const p = u.atk * n * (1 + techAtk(u, ta)) * attMult * wallKeep(u, wallEff);
    hitters.push({ k, u, n, p });
    sum += p; fear += (u.fear || 0) * p;
  }
  // aanvallende olifanten: de verdedigers zijn bang volgens hun aandeel in de aanval (geloof neemt de angst weg)
  const fearD = Math.min(0.3, (sum > 0 ? fear / sum : 0) * (1 - fD));
  // de verdediging tegen één soort aanvaller, met zoveel verdediging van de troepen
  const total = (u, troops) => (troops * defMult * (1 - ELITE.pierceK * (u.pierce || 0)) // kogels door pantser (janitsaren)
    + baseDef + towers * Math.max(0, 1 + td.towers - burn - techVs(u, ta, 'rng')) + COMBAT.wallFlat * wallEff)
    * (1 + COMBAT.wallBonus * wallEff);
  let A = 0; let share = 0;
  const needA = {}; const needD = {}; // hoeveel er van elke soort nodig zijn om de hele vijand alleen aan te kunnen (lossSpread)
  for (const { k, u, n, p: p0 } of hitters) {
    const d = defenseVs(u, defAll, ta, td, fearD);
    const felt = total(u, d.felt); const full = total(u, d.full);
    // verdedigende olifanten: de aanvallers zijn bang volgens hun aandeel in de hele verdediging (één olifant achter een muur
    // met torens maakt dus geen heel leger bang)
    const fearA = u.siege || !(full > 0) ? 0 : Math.min(0.3, ((full - total(u, d.full - d.scare)) / full) * (1 - fA));
    const p = p0 * (1 - fearA);
    A += felt > 0 ? (p * full) / felt : p;
    share += felt > 0 ? p / felt : Infinity;
    if (bleeds(u) && felt > 0) needA[k] = (n * felt) / p;
    for (const v of Object.keys(defAll)) {
      if (!(defAll[v] > 0) || !UNITS[v] || !bleeds(UNITS[v])) continue;
      needD[v] = (needD[v] || 0) + p / (defenseVs(u, { [v]: 1 }, ta, td, fearD).felt * (1 - ELITE.pierceK * (u.pierce || 0)));
    }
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
  // de edelmannen stonden achteraan: na een overwinning leven ze allemaal, na een nederlaag sneuvelen ze allemaal; verkenners en
  // spionnenvangers leven altijd (noblesAfter)
  const attLeft = noblesAfter(survivors(attUnits, lossSpread(attUnits, attLoss, needA), attWins && wall > 0, attWins), attUnits, attWins);
  const defParts = lossSpread(defAll, defLoss, needD); // de versterking verliest per soort evenveel als de eigen troepen
  const groupsLeft = groups.map((g) => ({ key: g.key, units: noblesAfter(survivors(g.units, defParts, false, !attWins), g.units, !attWins) }));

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
    monumentDamage = monumentHit(attLeft, { attTech, defTech, wall }, wallHit);
  }
  return {
    attWins, A: Math.round(A), D: Math.round(D), attLoss, defLoss, attLeft, groupsLeft,
    attLost: subtractUnits(attUnits, attLeft),
    groupsLost: groups.map((g, i) => ({ key: g.key, units: subtractUnits(g.units, groupsLeft[i].units) })),
    wallEff: Math.round(wallEff * 100) / 100, wallPen: Math.round(wallPen * 1000) / 1000, wallHit, breaches, monumentDamage,
    towerCut: Math.round(cut * 1000) / 1000,
  };
}

// Priesters verzorgen de gewonden van wie de slag won (aanvaller of verdediger, live en automatisch): per priester die de slag
// overleeft komt een deel 'per' van de gesneuvelden terug, hooguit PRIEST.healMax priesters tellen. Iedereen behalve
// belegeringstuig en edelmannen. b = de uitslag (resolveBattle of fieldResult), per = [aanvaller, verdediger] (healPer in
// rules.js; 0 = niet). Verdedigen er meerdere legers samen, dan tellen al hun priesters samen en krijgt elk leger zijn deel.
// Geeft de uitslag met de nieuwe overlevenden en verliezen, en healed = { side, priests, pct, n, units } (of geen healed).
export function tendWounded(b, per) {
  const side = b.attWins ? 0 : 1;
  const left = side ? b.groupsLeft : [{ key: 'att', units: b.attLeft }];
  const lost = side ? b.groupsLost : [{ key: 'att', units: b.attLost }];
  const priests = Math.min(PRIEST.healMax, left.reduce((a, g) => a + ((g.units && g.units.priest) || 0), 0));
  const pct = priests * ((per && per[side]) || 0);
  if (!(pct > 0)) return b;
  const pools = [];
  lost.forEach((g, i) => {
    for (const k of Object.keys(g.units || {})) if (g.units[k] > 0 && UNITS[k] && !UNITS[k].siege && !UNITS[k].noble) pools.push({ i, k, n: g.units[k] });
  });
  const n = Math.round(pools.reduce((a, p) => a + p.n, 0) * pct);
  if (n <= 0) return b;
  // eerlijk verdeeld over de soorten: eerst de hele aantallen, wat rest naar de grootste resten
  let rest = n;
  for (const p of pools) { p.give = Math.floor(p.n * pct); p.r = p.n * pct - p.give; rest -= p.give; }
  for (const p of [...pools].sort((x, y) => y.r - x.r || x.i - y.i || (x.k < y.k ? -1 : 1))) if (rest > 0 && p.give < p.n) { p.give++; rest--; }
  const back = lost.map(() => ({})); const units = {};
  for (const p of pools) if (p.give) { back[p.i][p.k] = p.give; units[p.k] = (units[p.k] || 0) + p.give; }
  const plus = (o, a) => { const r = { ...o }; for (const k of Object.keys(a)) r[k] = (r[k] || 0) + a[k]; return r; };
  const nl = left.map((g, i) => ({ ...g, units: plus(g.units, back[i]) }));
  const ns = lost.map((g, i) => ({ ...g, units: subtractUnits(g.units, back[i]) }));
  const healed = { side, priests, pct: Math.round(pct * 1000) / 1000, n: Object.values(units).reduce((a, v) => a + v, 0), units };
  return side ? { ...b, groupsLeft: nl, groupsLost: ns, healed } : { ...b, attLeft: nl[0].units, attLost: ns[0].units, healed };
}

// 'Je priesters verzorgden 12 gewonden: ze staan er weer bij.' (name = de priesters van iemand anders; al veilig voor HTML)
export function healedText(h, name = null) {
  const one = h.priests === 1; const of = name ? ` van ${name}` : '';
  return `${name ? 'De' : 'Je'} priester${one ? '' : 's'}${of} verzorgde${one ? '' : 'n'} ${h.n} gewonde${h.n === 1 ? ': die staat' : 'n: ze staan'} er weer bij.`;
}

// De vaste uitslag van een automatisch uitgerekende slag, voor de replay (setFate in fieldbattle.js): wie wint en hoeveel er
// per soort overleven, met dezelfde sleutels als battleOutcome (aanvaller '0||soort', verdediger '1|groep|soort').
export function fateOf(b, groups) {
  const left = {};
  for (const [k, n] of Object.entries(b.attLeft || {})) left[`0||${k}`] = n;
  groups.forEach((g, i) => { for (const [k, n] of Object.entries((b.groupsLeft[i] && b.groupsLeft[i].units) || {})) left[`1|${g.key}|${k}`] = n; });
  return { win: b.attWins ? 0 : 1, left };
}

// ---------- verkennen: het dobbelduel ----------
// Verkenners tegen de spionnenvangers die de verdediger thuis heeft, zoals in Risk maar altijd één tegen één (gevraagd 2/1): allebei gooien ze
// een dobbelsteen, de hoogste wint en bij gelijk wint de vanger (de verdediger). De verliezer is dood, de winnaar blijft staan en gooit opnieuw tegen de volgende, tot
// een kant op is. roll() = een worp (1 tot 6), op de server echt toeval: niemand kan het vooraf weten.
// Geeft { success, left: verkenners over, guards: vangers over, rolls: [[verkenner, vanger], …] }.
export function spyDuel(scouts, catchers, roll) {
  let a = Math.max(0, Math.floor(scouts) || 0); let d = Math.max(0, Math.floor(catchers) || 0); const rolls = [];
  while (a > 0 && d > 0) {
    const x = roll(); const y = roll();
    rolls.push([x, y]);
    if (x > y) d--; else a--;
  }
  return { success: a > 0, left: a, guards: d, rolls };
}
// Hoe groot is de kans dat zoveel verkenners langs zoveel vangers raken? Exact uitgerekend (een verkenner wint 15 van de 36 duels).
export function spyOdds(scouts, catchers) {
  const p = 15 / 36; let row = new Array(catchers + 1).fill(0); // row[d] = kans met a verkenners tegen d vangers
  for (let a = 1; a <= scouts; a++) {
    const next = [1];
    for (let d = 1; d <= catchers; d++) next[d] = p * next[d - 1] + (1 - p) * row[d];
    row = next;
  }
  return row[catchers];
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

// Een stoet onderweg inhalen (een karavaan naar het Koninklijke Bouwwerk, de Koninklijke Karavaan): m rijdt van (fx, fy) naar
// (tx, ty) tussen dep en arr en staat daarvoor en daarna stil. Waar en wanneer haalt een groep uit stad `home` hem ten vroegste in,
// als ze nu recht naar dat punt vertrekt? Geeft { at, x, y, left (tijd die de stoet dan nog te gaan had) }, of null: niet op tijd.
export function chasePlan(m, home, speed, now, ws = 1) {
  const span = Math.max(1, m.arr - m.dep);
  const pos = (t) => { const f = Math.min(1, Math.max(0, (t - m.dep) / span)); return { x: m.fx + (m.tx - m.fx) * f, y: m.fy + (m.ty - m.fy) * f }; };
  const late = (t) => { const p = pos(t); return now + travelTime(Math.hypot(p.x - home.x, p.y - home.y), speed, ws) - t; }; // > 0: nog te vroeg
  if (!(speed > 0) || now >= m.arr) return null;
  // het eerste stuk waarin je er op tijd kan zijn (een snelle stoet kan ook eerst dichterbij komen en dan weer weglopen)
  const N = 240; let lo = now; let hi = null;
  for (let i = 1; i <= N; i++) { const t = now + ((m.arr - now) * i) / N; if (late(t) <= 0) { hi = t; break; } lo = t; }
  if (hi == null) return null;
  for (let i = 0; i < 40 && hi - lo > 500; i++) { const c = (lo + hi) / 2; if (late(c) <= 0) hi = c; else lo = c; }
  const at = Math.min(m.arr, Math.ceil(hi)); const p = pos(at); const r3 = (v) => Math.round(v * 1000) / 1000;
  return { at, x: r3(p.x), y: r3(p.y), left: m.arr - at };
}
