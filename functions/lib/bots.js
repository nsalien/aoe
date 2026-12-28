// Computerspelers (bots): gewone spelers in de database (players.bot = 1) met een eigen stad, in eigen clans
// (teams met enkel bots). Er draait geen achtergrondtaak: bij gewone verzoeken van spelers komt telkens hooguit
// één bot aan de beurt (botTick). Hij haalt gemiste tijd in (in stappen, met telkens een beslissing: botbrain.js)
// en beslist daarna over zijn leger, zoals een echte speler:
//   - clanleden versterken als die aangevallen worden (en de troepen nadien terughalen)
//   - grondstoffen sturen naar clanleden die tekortkomen (karavaan via de markt)
//   - spelers aanvallen zodra hun vrede voorbij is: op een willekeurig moment als hij zich sterk voelt (groot leger thuis),
//     tegen een stad van ongeveer zijn eigen grootte (soms samen met de clan). Hij ziet enkel wat een speler ook ziet:
//     of het leger van zijn doelwit thuis is, weet hij niet (geen 'zou ik winnen?'-berekening tegen echte troepen).
//   - roverskampen plunderen
//   - Koning van de Heuvel: de heuvelstad aanvallen (alleen of met de clan in golven), versterken als de clan ze houdt,
//     relikwieën stelen (enkel met een eigen monument). Zie botHill.
import { RES, UNITS, ARMY_UNITS, MARKET, shipMax, CIV_IDS, TEAM_NAMES, TEAM_COLORS, campNow } from '../../public/shared/rules.js';
import {
  newTownState, advance, ensureTerritory, bLevel, capacity, age, townScore, loyalty,
  tradeWait, noteTrade, isVassal,
} from '../../public/shared/sim.js';
import { nobleBlock } from './vassal.js';
import { freeSlot } from './clan.js';
import { notifyAttack } from './push.js';
import { resolveBattle, slowestSpeed, countUnits } from '../../public/shared/battle.js';
import { generateTerrain, teamRegion, findSpot } from '../../public/shared/worldgen.js';
import { phaseOf, peaceEnd, peaceBlock, loadTown, saveTown, mutateTown, travelMs, ConflictError } from './game.js';
import { activeHill, hillGroups, insertHillAttack, HILL_DEF, isVassal as isVassalRow, relicIntel } from './hill.js';
import { HILL, HILL_TECH, seasonRules, LOYALTY, curfewEnd } from '../../public/shared/rules.js';
import { botEconomy, botLevel, armyValue, botStyle, savingFor, BOT_TIERS, tierOf, botTarget, catchUpBoost, catchUp } from './botbrain.js';

export const BOT_MAX = 12;
// Aanvallen op steden: enkel tegen wie ongeveer even sterk is (score t.o.v. de eigen score). Alleen tot soloMax x,
// samen met de clan (in golven) tot waveMax x; vanaf waveFrom x valt de clan altijd samen aan. De golven komen
// telkens 'step' speluren na elkaar aan (10 minuten bij snelheid 1); wie later dan 'late' uur na de eerste golf zou
// aankomen, doet niet meer mee. De andere bots van de clan krijgen 'gather' uur om aan de beurt te komen.
// campRange: bots plunderen enkel roverskampen binnen zoveel tegels van hun stad
// strong: een bot voelt zich sterk als zoveel van het leger dat hij wil hebben (s.bot.armyGoal) thuis staat; dan kiest hij
// een willekeurig moment, 'wait' = [min, max] speluren later, om aan te vallen (staat zijn leger dan niet meer thuis: niet)
export const BOT_WAR = {
  minRatio: 0.45, soloMax: 1.5, waveMax: 1.9, waveFrom: 0.8, step: 1 / 6, late: 3, gather: 0.25, campRange: 12, strong: 0.8, wait: [0.25, 2],
  botTarget: 0.35, // een andere bot als doelwit telt zoveel keer minder mee dan een echte speler
};
// toeval van de bots (tests kunnen het vastzetten met setBotRandom)
let rand = Math.random;
export function setBotRandom(f) { rand = f || Math.random; }
// de score van een stad zoals iedereen ze ziet: gebouwen, onderzoek en dorpelingen, maar niet het leger (dat kan thuis
// zijn of niet, en dat weet een bot niet)
export const seenScore = (st) => townScore({ ...st, units: {} });
// een bot voelt zich sterk: genoeg van zijn eigen leger staat thuis (enkel wat hij van zichzelf weet)
export function feelsStrong(s) {
  const goal = (s.bot && s.bot.armyGoal) || 0;
  if (goal <= 0) return false;
  let pop = 0;
  for (const [k, n] of Object.entries(armyHome(s))) if (k !== 'noble') pop += UNITS[k].pop * n;
  return pop >= BOT_WAR.strong * goal;
}
// een willekeurige keuze, naar gewicht (w)
function pickWeighted(list) {
  const total = list.reduce((a, c) => a + c.w, 0);
  if (!(total > 0)) return null;
  let x = rand() * total;
  for (const c of list) { x -= c.w; if (x <= 0) return c; }
  return list[list.length - 1];
}
// namen van computerspelers en hun steden
const BOT_NAMES = [
  ['Graaf Boudewijn', 'Ravenstein'], ['Vrouwe Machteld', 'Lindenhof'], ['Heer Gijsbrecht', 'Amstelburcht'],
  ['Hertog Jan', 'Brabantse Wacht'], ['Ridder Walewein', 'Valkenburcht'], ['Gravin Jacoba', 'Teylingen'],
  ['Heer Floris', 'Wolfsheide'], ['Vrouwe Ada', 'Rozendaal'], ['Baron Arnoud', 'Hoornburg'], ['Heer Diederik', 'IJzerhoven'],
  ['Gravin Margareta', 'Gouden Leeuw'], ['Ridder Gawein', 'Elzenburcht'], ['Heer Willem', 'Oranjewoud'], ['Vrouwe Beatrijs', 'Maasvliet'],
];

// gemiste tijd inhalen in stappen (30 minuten; wie ver achter staat, grotere stappen: hij 'kijkt' dan minder vaak)
const stepFor = (behind) => (behind > 24 * 3600000 ? 90 : behind > 6 * 3600000 ? 60 : 30) * 60000;
const STEPS = 3; // hooguit zoveel stappen per beurt (CPU-limiet van de server)
const SLACK = 4 * 60000; // zo dicht bij 'nu' telt een bot als bijgewerkt

// ---------- bots aanmaken en opruimen ----------

async function createBot(db, world, now) {
  const teams = (await db.prepare(
    'SELECT t.id, t.slot, t.founder, COUNT(p.id) AS c, COALESCE(SUM(p.bot), 0) AS b FROM teams t LEFT JOIN players p ON p.team_id = t.id GROUP BY t.id ORDER BY t.slot',
  ).all()).results;
  const size = Math.max(1, world.team_size || 2);
  // een clan met enkel bots en nog plaats, anders een lege of een nieuwe clan (nooit een clan die een speler stichtte)
  let team = teams.find((t) => t.c > 0 && t.b === t.c && t.c < size) || teams.find((t) => t.c === 0 && t.founder == null);
  if (!team) {
    const slot = freeSlot(teams);
    if (slot < 0) return null;
    const ins = await db.prepare('INSERT INTO teams (slot, name, color) VALUES (?, ?, ?)').bind(slot, TEAM_NAMES[slot], TEAM_COLORS[slot]).run();
    team = { id: ins.meta.last_row_id, slot, c: 0 };
  }
  const taken = new Set((await db.prepare('SELECT name FROM players').all()).results.map((r) => r.name.toLowerCase()));
  let pick = BOT_NAMES.find(([n]) => !taken.has(n.toLowerCase()));
  for (let k = 2; !pick; k++) if (!taken.has(`heer ${k}`)) pick = [`Heer ${k}`, `Burcht ${k}`];
  // de stad in het gebied van de clan
  const terrain = generateTerrain(world.seed, world.size);
  const region = teamRegion(world.seed, world.size, team.slot);
  const used = [...(await db.prepare('SELECT x, y FROM towns').all()).results, ...(await db.prepare('SELECT x, y FROM camps').all()).results];
  const ang = (team.c / Math.max(2, size)) * Math.PI * 2 + team.slot;
  const spot = findSpot(terrain, region.x + Math.cos(ang) * 3.5, region.y + Math.sin(ang) * 3.5, used, 4)
    || findSpot(terrain, world.size / 2, world.size / 2, used, 3);
  if (!spot) return null;
  // een bot begint bij de start van het seizoen en haalt de gemiste tijd zelf in
  const civ = CIV_IDS[Math.floor(Math.random() * CIV_IDS.length)];
  const state = newTownState(world.start_at, civ);
  const n = (await db.prepare('SELECT COUNT(*) AS c FROM players WHERE bot = 1').first()).c;
  state.bot = { tier: tierOf(n), v: 2 };
  const p = await db.prepare('INSERT INTO players (name, pass_hash, salt, team_id, created_at, last_seen, bot, bot_next) VALUES (?, ?, ?, ?, ?, 0, 1, ?)')
    .bind(pick[0], '-', '-', team.id, world.start_at, now).run();
  await db.prepare('INSERT INTO towns (player_id, name, x, y, state) VALUES (?, ?, ?, ?, ?)')
    .bind(p.meta.last_row_id, pick[1], spot.x, spot.y, JSON.stringify(state)).run();
  return p.meta.last_row_id;
}

async function removeBots(db, n) {
  const rows = (await db.prepare('SELECT p.id, t.id AS tid FROM players p LEFT JOIN towns t ON t.player_id = p.id WHERE p.bot = 1 ORDER BY p.id DESC LIMIT ?').bind(n).all()).results;
  for (const r of rows) {
    await db.batch([
      db.prepare('DELETE FROM marches WHERE player_id = ?').bind(r.id),
      db.prepare('DELETE FROM support WHERE player_id = ? OR host_town = ?').bind(r.id, r.tid ?? -1),
      db.prepare('DELETE FROM reports WHERE player_id = ?').bind(r.id),
      db.prepare('DELETE FROM towns WHERE player_id = ?').bind(r.id),
      db.prepare('DELETE FROM players WHERE id = ?').bind(r.id),
    ]);
  }
}

// Referentie voor de balans: scores van de echte spelers die de laatste 3 dagen speelden (anders alle spelers;
// zonder spelers een groeicurve). med = mediaan, hi = de beste.
export async function humanRef(db, world, now) {
  const rows = (await db.prepare('SELECT t.state, p.last_seen FROM towns t JOIN players p ON p.id = t.player_id WHERE p.bot = 0').all()).results;
  const days = Math.max(0, ((now - world.start_at) / 86400000) * (world.speed || 1));
  let list = rows.filter((r) => now - r.last_seen < 3 * 86400000);
  if (!list.length) list = rows;
  const sc = list.map((r) => townScore(JSON.parse(r.state))).sort((a, b) => a - b);
  if (!sc.length) { const c = Math.round(30 + 45 * days); return { med: c, hi: c, n: 0, at: now }; }
  const m = sc.length >> 1;
  const med = sc.length % 2 ? sc[m] : (sc[m - 1] + sc[m]) / 2;
  return { med: Math.round(med), hi: sc[sc.length - 1], n: sc.length, at: now };
}

// zoveel bots als de wereld vraagt (hooguit 'max' nieuwe per keer)
export async function ensureBots(db, world, now, max = 2) {
  if (!world) return 0;
  // twee vaste clans (seizoen 4): geen computerspelers, die zouden een derde clan vormen
  const want = seasonRules(world).clans ? 0 : Math.max(0, Math.min(BOT_MAX, world.bots ?? 0));
  const have = (await db.prepare('SELECT COUNT(*) AS c FROM players WHERE bot = 1').first()).c;
  let made = 0;
  if (have < want) for (let k = 0; k < Math.min(max, want - have); k++) { if (!await createBot(db, world, now)) break; made++; }
  if (have > want) await removeBots(db, have - want);
  return made;
}

// ---------- een beurt van één bot ----------

const unitsOf = (rows) => {
  const away = {}; let pop = 0;
  for (const r of rows) {
    const u = typeof r.units === 'string' ? JSON.parse(r.units) : r.units;
    for (const [k, n] of Object.entries(u || {})) if (UNITS[k]) { away[k] = (away[k] || 0) + n; pop += UNITS[k].pop * n; }
  }
  return { away, pop };
};

// Eén bot laten handelen (als er een aan de beurt is). Geeft terug wat hij deed (voor tests), of null.
export async function botTick(db, world, now) {
  if (!world || phaseOf(world, now) !== 'war') return null;
  // af en toe nakijken of er (nog) zoveel bots zijn als gevraagd
  if (now - (world.bot_check || 0) > 10 * 60000) {
    const u = await db.prepare('UPDATE world SET bot_check = ? WHERE id = 1 AND bot_check = ?').bind(now, world.bot_check || 0).run();
    world.bot_check = now;
    if (u.meta.changes) {
      const ref = await humanRef(db, world, now);
      world.bot_ref = JSON.stringify(ref);
      await db.prepare('UPDATE world SET bot_ref = ? WHERE id = 1').bind(world.bot_ref).run();
      const made = await ensureBots(db, world, now);
      // nog bots te maken: binnen de minuut opnieuw kijken
      if (made) await db.prepare('UPDATE world SET bot_check = ? WHERE id = 1').bind(now - 9 * 60000).run();
      return { checked: true, made };
    }
  }
  const row = await db.prepare(
    'SELECT p.id, p.name, p.team_id, p.created_at, p.peace_until, p.bot_next, t.id AS tid FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 1 AND p.bot_next <= ? ORDER BY p.bot_next LIMIT 1',
  ).bind(now).first();
  if (!row) return null;
  const lock = await db.prepare('UPDATE players SET bot_next = ? WHERE id = ? AND bot_next = ?').bind(now + 45000, row.id, row.bot_next).run();
  if (!lock.meta.changes) return null;
  const town = await loadTown(db, row.tid);
  if (!town) return null;
  ensureTerritory(town.state, town.id);
  let s = town.state;
  let mem = s.bot || (s.bot = {});
  const speed = world.speed || 1;
  const L = botLevel(world.bot_level);
  const T = now;
  const pe = peaceEnd(world, row);
  const did = [];
  // sterkte (zwak, gemiddeld of sterk) en doelscore t.o.v. de echte spelers
  if (!BOT_TIERS[mem.tier]) mem.tier = tierOf((await db.prepare('SELECT COUNT(*) AS c FROM players WHERE bot = 1 AND id < ?').bind(row.id).first()).c);
  let ref = world.bot_ref ? JSON.parse(world.bot_ref) : null;
  if (!ref) { ref = await humanRef(db, world, now); world.bot_ref = JSON.stringify(ref); await db.prepare('UPDATE world SET bot_ref = ? WHERE id = 1').bind(world.bot_ref).run(); }
  const target = botTarget(mem.tier, ref, world.bot_level);
  // bots van voor de balans die veel te sterk werden: opnieuw beginnen (ze groeien dan tot hun doel)
  if (mem.v !== 2) {
    if (townScore(s) > target * 1.5) {
      const keep = { tier: mem.tier, v: 2 };
      town.state = newTownState(world.start_at, s.civ);
      ensureTerritory(town.state, town.id);
      s = town.state; mem = s.bot = keep;
      did.push('opnieuw begonnen (te sterk)');
    } else mem.v = 2;
  }
  // gemiste tijd inhalen: in stappen, met telkens een beslissing (zoals een speler die af en toe kijkt). Ligt hij boven
  // zijn doelscore, dan rust hij (bouwt niet verder) tot de echte spelers bijbenen.
  const style = botStyle(town.id);
  const nobles = mem.tier === 'sterk' && (world.bot_level || 2) >= 2;
  const grow = () => townScore(s) < target;
  // ver onder zijn doel: hij verzamelt meer (inhalen), zie catchUpBoost
  const boost = catchUpBoost(townScore(s), target);
  if (boost) did.push(`inhalen +${Math.round(boost * 100)}%`);
  for (let k = 0; k < STEPS && s.t < T - SLACK; k++) {
    const t0 = s.t;
    advance(s, Math.min(T, s.t + stepFor(T - s.t)), speed);
    catchUp(s, t0, speed, boost);
    did.push(...botEconomy(s, speed, { lvl: world.bot_level, peace: s.t < pe, awayPop: mem.awayPop || 0, away: mem.away, style, cap: target, nobles, rest: !grow() }));
  }
  const caught = s.t >= T - SLACK;
  let plan = null;
  if (caught) {
    const t0 = s.t;
    advance(s, T, speed);
    catchUp(s, t0, speed, boost);
    // wie komt eraan (aanvallen op de clan) en welke troepen zijn er niet
    const incoming = (await db.prepare(
      "SELECT id, from_town, target_id, target_team, to_x, to_y, depart_at, arrive_at FROM marches WHERE target_team = ? AND kind = 'attack' AND target_kind = 'town' AND status = 'out' AND arrive_at > ?",
    ).bind(row.team_id, now).all()).results;
    // een vazal helpt ook zijn heer
    if (isVassal(s, now)) {
      incoming.push(...(await db.prepare(
        "SELECT id, from_town, target_id, target_team, to_x, to_y, depart_at, arrive_at FROM marches WHERE target_id = ? AND kind = 'attack' AND target_kind = 'town' AND status = 'out' AND arrive_at > ?",
      ).bind(s.vas.ltown, now).all()).results);
    }
    const marchRows = (await db.prepare('SELECT units FROM marches WHERE player_id = ?').bind(row.id).all()).results;
    const support = (await db.prepare('SELECT id, host_town, units FROM support WHERE player_id = ?').bind(row.id).all()).results;
    const hillRows = (await db.prepare('SELECT units FROM hill_troops WHERE player_id = ?').bind(row.id).all()).results;
    const { away, pop } = unitsOf([...marchRows, ...support, ...hillRows]);
    mem.away = away; mem.awayPop = pop;
    const threat = incoming.some((m) => m.target_id === town.id);
    // wie hem aanvalt, mag hij een dag lang terugpakken (ook als die veel zwakker is)
    mem.foe = mem.foe || {};
    for (const m of incoming) if (m.target_id === town.id) mem.foe[m.from_town] = now + 24 * 3600000;
    for (const id of Object.keys(mem.foe)) if (now > mem.foe[id]) delete mem.foe[id];
    did.push(...botEconomy(s, speed, { lvl: world.bot_level, peace: now < pe, threat, away, awayPop: pop, style, cap: target, nobles, rest: !grow() && !threat }));
    plan = await military(db, world, row, town, now, { incoming, support, L, pe, speed, tier: BOT_TIERS[mem.tier] });
    did.push(...plan.log);
  }
  try {
    await saveTown(db, town);
  } catch (e) {
    if (!(e instanceof ConflictError)) throw e;
    // de stad veranderde intussen (bv. een aanval kwam aan): straks opnieuw
    await db.prepare('UPDATE players SET bot_next = ? WHERE id = ?').bind(now + 5000, row.id).run();
    return { bot: row.name, conflict: true };
  }
  if (plan) {
    for (const m of plan.marches) await insertMarch(db, row, town, m, now, world);
    for (const sp of plan.recalls) await recall(db, world, row, sp, now);
    const put = (k, v) => db.prepare('INSERT INTO config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, v).run();
    if (plan.clan) await put(`clan:${row.team_id}`, JSON.stringify(plan.clan));
    if (plan.prey) await put(`prey:${plan.prey.id}`, String(plan.prey.until));
  }
  // bijgewerkt: over een paar minuten weer; nog achter: meteen opnieuw aan de beurt
  const next = caught ? now + L.act * 60000 + ((row.id * 7919) % 60000) : now;
  await db.prepare('UPDATE players SET bot_next = ? WHERE id = ?').bind(next, row.id).run();
  return { bot: row.name, caught, did, marches: plan ? plan.marches.length : 0, tier: mem.tier, target, score: townScore(s) };
}

async function insertMarch(db, bot, town, m, now, world = null) {
  // aanval op de heuvelstad: via de wachtrij (hooguit één aanval per 15 minuten)
  if (m.tkind === 'hill' && m.kind === 'attack') {
    try {
      await insertHillAttack(db, m.hill, { player: bot.id, team: bot.team_id, town: town.id, x: town.x, y: town.y, units: m.units, now }, now + m.dur);
    } catch (e) {
      console.error('bot heuvel', e && e.message);
      // niet gelukt: de troepen blijven thuis
      await mutateTown(db, world || { speed: 1 }, town.id, now, (s) => { for (const [k, n] of Object.entries(m.units)) s.units[k] = (s.units[k] || 0) + n; }).catch(() => {});
    }
    return;
  }
  const ins = await db.prepare(
    `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y,
       units, res, depart_at, arrive_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'out')`,
  ).bind(bot.id, bot.team_id, m.kind, town.id, town.x, town.y, m.tkind, m.target.id, m.target.team ?? 0, m.target.x, m.target.y,
    JSON.stringify(m.units || {}), JSON.stringify(m.res || {}), now, now + m.dur).run();
  // aanval op een speler: die krijgt meteen een melding (botTick draait al op de achtergrond)
  if (m.kind === 'attack' && m.tkind === 'town' && ins.meta && ins.meta.last_row_id) {
    try { await notifyAttack(db, ins.meta.last_row_id, now); } catch (e) { console.error('notify', e && e.message); }
  }
}

// troepen bij een clanlid terughalen (zoals de knop 'terugroepen')
async function recall(db, world, bot, sp, now) {
  const host = await db.prepare('SELECT x, y FROM towns WHERE id = ?').bind(sp.host_town).first();
  const home = await db.prepare('SELECT id, x, y FROM towns WHERE player_id = ?').bind(bot.id).first();
  if (!host || !home) return;
  const units = JSON.parse(sp.units);
  const del = await db.prepare('DELETE FROM support WHERE id = ?').bind(sp.id).run();
  if (!del.meta.changes) return;
  const dur = travelMs(world, host, home, slowestSpeed(units));
  await db.prepare(
    `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y,
       units, res, depart_at, arrive_at, status) VALUES (?, ?, 'return', ?, ?, ?, 'town', ?, ?, ?, ?, ?, '{}', ?, ?, 'back')`,
  ).bind(bot.id, bot.team_id, home.id, home.x, home.y, sp.host_town, bot.team_id, host.x, host.y, sp.units, now, now + dur).run();
}

// ---------- leger en clan ----------

function armyHome(s, withSiege = true) {
  const u = {};
  for (const k of ARMY_UNITS) if ((s.units[k] || 0) > 0 && k !== 'scout' && (withSiege || !UNITS[k].siege)) u[k] = s.units[k];
  return u;
}
const part = (units, f) => { const o = {}; for (const [k, n] of Object.entries(units)) { const m = Math.floor(n * f); if (m > 0) o[k] = m; } return o; };
const scale = (units, f) => { const o = {}; for (const [k, n] of Object.entries(units || {})) o[k] = n * f; return o; };
function take(s, units) { for (const [k, n] of Object.entries(units)) { s.units[k] -= n; if (s.units[k] <= 0) delete s.units[k]; } }

async function military(db, world, bot, town, now, ctx) {
  const s = town.state; const mem = s.bot;
  const { L, speed } = ctx;
  const tier = ctx.tier || BOT_TIERS.gemiddeld;
  const H = 3600000 / speed; // één speluur in echte tijd
  const myScore = seenScore(s);
  const out = { marches: [], recalls: [], clan: null, log: [] };
  const home = { x: town.x, y: town.y };
  const onMe = ctx.incoming.filter((m) => m.target_id === town.id);
  mem.sup = mem.sup || {}; mem.hold = mem.hold || {}; mem.hit = mem.hit || {};

  // 1. een clanlid wordt aangevallen: de helft van het leger (zonder belegeringstuig) als versterking
  if (!onMe.length) {
    for (const m of ctx.incoming) {
      // al versterkt tegen deze aanval? (de database hergebruikt nummers van legers: een hulp van vóór haar vertrek was voor een ander)
      if (m.target_id === town.id || mem.sup[m.id] >= m.depart_at) continue;
      const send = part(armyHome(s, false), 0.5);
      if (armyValue(send) < 60) break;
      const dur = travelMs(world, home, { x: m.to_x, y: m.to_y }, slowestSpeed(send, s.tech));
      if (now + dur > m.arrive_at - 10000) continue; // zou te laat komen
      take(s, send);
      out.marches.push({ kind: 'support', tkind: 'town', target: { id: m.target_id, x: m.to_x, y: m.to_y, team: m.target_team ?? bot.team_id }, units: send, dur });
      mem.sup[m.id] = now;
      mem.hold[m.target_id] = Math.max(mem.hold[m.target_id] || 0, m.arrive_at + H);
      out.log.push(`versterking naar stad ${m.target_id}`);
    }
  }
  for (const id of Object.keys(mem.sup)) if (now - mem.sup[id] > 48 * H) delete mem.sup[id];
  for (const id of Object.keys(mem.hit)) if (now > mem.hit[id] + 24 * H) delete mem.hit[id];
  // 2. de dreiging is voorbij: versterking terughalen
  for (const sp of ctx.support) {
    if (ctx.incoming.some((m) => m.target_id === sp.host_town) || now < (mem.hold[sp.host_town] || 0)) continue;
    out.recalls.push(sp); delete mem.hold[sp.host_town];
    out.log.push(`versterking terug uit stad ${sp.host_town}`);
  }

  // 3. een clanlid spaart voor zijn volgende tijdperk: stuur wat hij mist en jij zelf niet nodig hebt (om de 2 speluren)
  const market = bLevel(s, 'market');
  if (market && now >= (mem.nextTrade || 0)) {
    mem.nextTrade = now + 0.5 * H;
    const allies = (await db.prepare('SELECT t.id, t.x, t.y, t.state, t.player_id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.team_id = ? AND t.id != ?')
      .bind(bot.team_id, town.id).all()).results;
    const mine = savingFor(s) || {};
    outer: for (const a of allies) {
      if (tradeWait(s, a.player_id, now) > 0) continue; // ook bots: één karavaan per 8 uur naar eenzelfde speler
      const as = JSON.parse(a.state);
      const need = savingFor(as);
      if (!need) continue;
      for (const r of RES) {
        const short = (need[r] || 0) - as.res[r];
        const spare = s.res[r] - Math.max(mine[r] || 0, 800);
        const amount = Math.floor(Math.min(short, spare, shipMax(market, s.tech), capacity(as) - as.res[r]) / 10) * 10;
        if (amount < 300) continue;
        s.res[r] -= amount;
        noteTrade(s, a.player_id, now);
        out.marches.push({ kind: 'trade', tkind: 'town', target: { id: a.id, x: a.x, y: a.y, team: bot.team_id }, res: { [r]: amount }, dur: travelMs(world, home, a, MARKET.merchantSpeed) });
        out.log.push(`karavaan ${amount} ${r} naar stad ${a.id}`);
        mem.nextTrade = now + 2 * H;
        break outer;
      }
    }
  }

  // 4. aanvallen: enkel na de eigen vrede, als hij zelf niet aangevallen wordt en het tijd is. Wordt hij aangevallen, dan
  // kiest hij daarna een nieuw moment (niet meteen terwijl het leger van zijn aanvaller nog onderweg naar huis is).
  if (now < ctx.pe || onMe.length) { mem.attAt = 0; return out; }
  const army = armyHome(s);
  delete army.noble;
  const send = part(army, 1 - L.reserve);
  for (const k of Object.keys(army)) if (UNITS[k].siege) send[k] = army[k]; // belegeringstuig gaat altijd mee
  const value = armyValue(send);
  // Koning van de Heuvel (versterken, innemen, aanvallen)
  if (await botHill(db, world, bot, town, now, { ...ctx, out, send, value, H, tier })) return out;
  if (value < 60 + 60 * age(s)) { mem.attAt = 0; return out; }
  // avondklok: ook bots vallen dan geen steden aan (roverskampen wel); 's ochtends kiezen ze elk een nieuw moment
  const night = curfewEnd(now) > 0;
  const smithy = bLevel(s, 'smithy');
  const nextAttAt = () => now + L.attackHours * tier.attack * H * (0.75 + ((now / 1000) % 50) / 100);
  const myLord = isVassal(s, now) ? s.vas.ltown : 0;
  // een vazal valt ook de clanleden van zijn heer niet aan
  const lordTeam = myLord ? ((await db.prepare('SELECT team_id FROM players WHERE id = ?').bind(s.vas.lord).first()) || {}).team_id || 0 : 0;
  const clanKey = `clan:${bot.team_id}`;
  const cr = await db.prepare('SELECT v FROM config WHERE k = ?').bind(clanKey).first();
  const clan = cr ? JSON.parse(cr.v) : null;

  // 4a. de clan valt samen aan: sluit aan als volgende golf, BOT_WAR.step na de vorige (eigen wachttijd telt niet).
  // Ook hier weet hij niet wat er in de stad staat: wie genoeg leger heeft, doet mee.
  if (!night && clan && clan.wave && Array.isArray(clan.waves) && clan.waves.length && now < clan.until && clan.t !== myLord
    && !clan.waves.some((w) => w.p === bot.id)) {
    const tr = await db.prepare('SELECT t.id, t.x, t.y, t.state, p.created_at, p.peace_until, p.team_id FROM towns t JOIN players p ON p.id = t.player_id WHERE t.id = ?')
      .bind(clan.t).first();
    if (tr && tr.team_id !== bot.team_id && !(lordTeam && tr.team_id === lordTeam)) {
      const ts = JSON.parse(tr.state);
      ensureTerritory(ts, tr.id);
      const last = clan.waves[clan.waves.length - 1].at;
      const at = Math.max(now + travelMs(world, home, tr, slowestSpeed(send, s.tech)), last + BOT_WAR.step * H);
      const ratio = seenScore(ts) / Math.max(1, myScore);
      const own = isVassal(ts, now) && ts.vas.lord === bot.id;
      if (!own && at <= clan.waves[0].at + BOT_WAR.late * H && !peaceBlock(world, bot, tr, now, at)
        && ratio <= BOT_WAR.waveMax) {
        const nv = JSON.stringify({ ...clan, waves: [...clan.waves, { p: bot.id, at, u: send }] });
        const u = await db.prepare('UPDATE config SET v = ? WHERE k = ? AND v = ?').bind(nv, clanKey, cr.v).run();
        if (u.meta.changes) {
          take(s, send);
          // vertrekt nu en loopt in een rustiger tempo, zodat hij precies op zijn beurt aankomt
          out.marches.push({ kind: 'attack', tkind: 'town', target: { id: tr.id, x: tr.x, y: tr.y, team: tr.team_id }, units: send, dur: at - now });
          mem.hit[tr.id] = now + 10 * H;
          mem.nextAtt = nextAttAt(); mem.attAt = 0;
          out.log.push(`golf ${clan.waves.length + 1} op stad ${tr.id}`);
          return out;
        }
      }
    }
  }

  // loopt er al een gezamenlijke aanval van de clan (waar hij niet bij kan), dan valt hij enkel alleen aan
  const busy = !!(clan && clan.wave && now < clan.until);
  // 4b. zelf aanvallen. Voelt hij zich sterk (genoeg van zijn leger thuis), dan kiest hij een willekeurig moment binnen
  // BOT_WAR.wait speluren; voelt hij zich intussen niet meer sterk, dan wacht hij opnieuw. Het moment hangt dus enkel af
  // van zijn eigen leger, nooit van of het leger van een ander thuis is.
  if (!night && now >= (mem.nextAtt || 0)) {
    if (!feelsStrong(s)) mem.attAt = 0;
    else if (!mem.attAt) mem.attAt = now + (BOT_WAR.wait[0] + rand() * (BOT_WAR.wait[1] - BOT_WAR.wait[0])) * H;
  } else mem.attAt = 0;
  if (mem.attAt && now >= mem.attAt) {
    mem.attAt = 0;
    // steden die net door een bot aangevallen werden, laten alle bots even met rust
    const prey = new Map((await db.prepare("SELECT k, v FROM config WHERE k LIKE 'prey:%'").all()).results.map((r) => [Number(r.k.slice(5)), Number(r.v)]));
    const rows = (await db.prepare(
      'SELECT t.id, t.x, t.y, t.state, p.created_at, p.peace_until, p.team_id, p.bot FROM towns t JOIN players p ON p.id = t.player_id WHERE p.team_id != ?',
    ).bind(bot.team_id).all()).results;
    // de legers van de andere bots in de clan (voor een gezamenlijke aanval in golven)
    const mateList = (await db.prepare('SELECT t.x, t.y, t.state FROM towns t JOIN players p ON p.id = t.player_id WHERE p.team_id = ? AND p.bot = 1 AND t.id != ?')
      .bind(bot.team_id, town.id).all()).results.map((r) => {
      const ms = JSON.parse(r.state); const a = armyHome(ms); delete a.noble;
      const u = part(a, 1 - L.reserve); for (const k of Object.keys(a)) if (UNITS[k].siege) u[k] = a[k];
      return { u, x: r.x, y: r.y, tech: ms.tech || null };
    }).filter((m) => armyValue(m.u) >= 60).sort((a, b) => armyValue(b.u) - armyValue(a.u));
    const mates = mateList.map((m) => m.u);
    // heren van clanleden: een gewonnen aanval bevrijdt die clanleden
    const lords = new Set((await db.prepare('SELECT v.lord_town FROM vassals v JOIN players p ON p.id = v.player_id WHERE p.team_id = ?')
      .bind(bot.team_id).all()).results.map((r) => r.lord_town));
    const nob = s.units.noble || 0;
    const vassalCount = nob ? (await db.prepare('SELECT COUNT(*) AS c FROM vassals WHERE lord_player = ?').bind(bot.id).first()).c : 0;
    // steden met een relikwie: met een eigen monument de moeite (wie de aanval wint, neemt ze mee). Relikwieën verborgen:
    // enkel wat de clan bij aanvallen en verkenningen zag (net als een echte speler; kan dus achterhaald zijn)
    const relicTowns = bLevel(s, 'monument') < 1 ? new Set()
      : seasonRules(world).hiddenRelics ? new Set((await relicIntel(db, bot.team_id)).map((r) => r.town_id))
        : new Set((await db.prepare("SELECT DISTINCT town_id FROM relics WHERE status IN ('stored', 'prep')").all()).results.map((r) => r.town_id));
    const cands = [];
    for (const t of rows) {
      if (t.id === myLord || (lordTeam && t.team_id === lordTeam)) continue; // zijn heer en diens clan valt een vazal niet aan
      if (now < (mem.hit[t.id] || 0)) continue;
      if (now < (prey.get(t.id) || 0)) continue;
      const dur = travelMs(world, home, t, slowestSpeed(send, s.tech));
      if (peaceBlock(world, bot, t, now, now + dur)) continue;
      const ts = JSON.parse(t.state);
      ensureTerritory(ts, t.id);
      if (isVassal(ts, now) && ts.vas.lord === bot.id) continue; // zijn eigen vazal
      // enkel tegen wie ongeveer even groot is (de score zonder leger, zoals iedereen ze ziet): niet veel kleiner (tenzij
      // die hem eerst aanviel), niet veel groter (alleen tot BOT_WAR.soloMax x zijn score, samen met de clan tot BOT_WAR.waveMax x)
      const foe = ((mem.foe || {})[t.id] || 0) > now;
      const ratio = seenScore(ts) / Math.max(1, myScore);
      if (ratio < BOT_WAR.minRatio && !foe) continue;
      if (ratio > BOT_WAR.waveMax) continue;
      const together = mates.length > 0 && !busy;
      if (ratio > BOT_WAR.soloMax && !together) continue;
      const wave = together && ratio >= BOT_WAR.waveFrom; // tegen een gelijkwaardige of grotere: samen
      // met edelmannen: liefst een stad waar ze iets kunnen doen (en waarvan de trouw al laag staat)
      const conquer = !wave && nob > 0 && ratio <= 1 && !nobleBlock(ts, now, vassalCount);
      // liefst iemand van ongeveer zijn eigen grootte, in de buurt; verder bij toeval (naar gewicht)
      const near = 1 / (1 + 1.5 * Math.abs(Math.log(Math.max(0.05, ratio))));
      const w = (near / (1 + dur / H)) * (t.bot ? BOT_WAR.botTarget : 1) * (lords.has(t.id) ? 3 : 1)
        * (conquer ? 2 + (100 - loyalty(ts)) / 25 : 1) * (relicTowns.has(t.id) ? 4 : 1) * (foe ? 3 : 1);
      cands.push({ t, dur, w, conquer, wave });
    }
    const best = pickWeighted(cands);
    if (best) {
      if (best.conquer) send.noble = Math.min(nob, LOYALTY.perAttack); // één edelman per aanval (de volgende komt met een nieuwe aanval)
      take(s, send);
      out.marches.push({ kind: 'attack', tkind: 'town', target: { id: best.t.id, x: best.t.x, y: best.t.y, team: best.t.team_id }, units: send, dur: best.dur });
      mem.hit[best.t.id] = now + (best.conquer ? 2 : 10) * H; // niet steeds dezelfde stad (behalve om ze te onderwerpen)
      mem.nextAtt = nextAttAt();
      // de eerste golf: de andere bots van de clan sluiten aan, telkens BOT_WAR.step later. Wie verder weg woont, moet
      // dat ook halen (ze komen binnen BOT_WAR.gather aan de beurt): de eerste golf loopt dan wat rustiger.
      let first = now + best.dur;
      if (best.wave) {
        for (const m of mateList) first = Math.max(first, now + travelMs(world, m, best.t, slowestSpeed(m.u, m.tech)) + (BOT_WAR.gather - BOT_WAR.step) * H);
        out.marches[out.marches.length - 1].dur = first - now;
      }
      if (!busy) out.clan = { t: best.t.id, wave: best.wave, until: best.wave ? first + BOT_WAR.late * H : now + H, waves: [{ p: bot.id, at: first, u: send }] };
      out.prey = { id: best.t.id, until: now + L.prey * H };
      out.log.push(`aanval op stad ${best.t.id}${best.conquer ? ' met edelman' : ''}${best.wave ? ' (golf 1, de clan volgt)' : ''}`);
      return out;
    }
    mem.nextAtt = now + 0.75 * H; // niemand om aan te vallen: straks opnieuw kijken
  }
  // 5. geen stad aangevallen (en hij houdt zijn leger niet klaar voor een aanval): een roverskamp plunderen (om de paar uur)
  if (!mem.attAt && now >= (mem.nextCamp || 0)) {
    mem.nextCamp = now + L.campHours * tier.attack * H;
    const camps = (await db.prepare('SELECT id, x, y, level, state FROM camps').all()).results;
    let best = null;
    for (const c of camps) {
      const cs = JSON.parse(c.state);
      if (cs.dead) continue;
      // enkel kampen in de buurt (zoals een speler): verre kampen laten ze groeien voor wie er dichtbij woont
      if (Math.hypot(c.x - home.x, c.y - home.y) > BOT_WAR.campRange) continue;
      const dur = travelMs(world, home, c, slowestSpeed(send, s.tech));
      // zoals het kamp zal zijn bij aankomst
      const cn = campNow(c.level, cs, now + dur, world.speed);
      if (!countUnits(cn.units)) continue;
      const r = resolveBattle({ attUnits: send, attSmithy: smithy, groups: [{ key: 'camp', units: scale(cn.units, L.edge * tier.edge) }], baseDef: cn.def });
      if (!r.attWins) continue;
      const score = RES.reduce((a, k) => a + cn.res[k], 0) / (1 + dur / H);
      if (!best || score > best.score) best = { c, dur, score };
    }
    if (best) {
      take(s, send);
      out.marches.push({ kind: 'attack', tkind: 'camp', target: { id: best.c.id, x: best.c.x, y: best.c.y, team: 0 }, units: send, dur: best.dur });
      out.log.push(`roverskamp ${best.c.id}`);
    }
  }
  return out;
}

// ---------- Koning van de Heuvel ----------
// Geeft true als de bot iets deed met de heuvelstad (dan geen andere aanval deze beurt).
//   - zijn clan houdt de stad: een deel van zijn leger als versterking (om de paar uur, als hij er nog niets heeft staan)
//   - de stad staat leeg: een klein leger om ze in te nemen
//   - anders: aanvallen als hij alleen wint, of als de clan samen (in golven van 15 minuten) wint; nooit zomaar zijn leger
//     opofferen. Een vazal doet niet mee.
async function botHill(db, world, bot, town, now, c) {
  const s = town.state; const mem = s.bot;
  if (now < (mem.nextHill || 0)) return false;
  const h = await activeHill(db);
  if (!h) return false;
  mem.nextHill = now + 0.5 * c.H; // niet elke beurt opnieuw kijken
  if (isVassal(s, now)) return false;
  const home = { x: town.x, y: town.y };
  const mine = !h.bot && h.holder_team === bot.team_id;
  if (!mine && !h.bot && h.holder_team && curfewEnd(now)) return false; // avondklok: geen aanval op een garnizoen van spelers
  const busy = await db.prepare("SELECT 1 AS x FROM marches WHERE player_id = ? AND target_kind = 'hill' AND status IN ('out', 'battle') LIMIT 1").bind(bot.id).first();
  if (busy) return false;
  const there = await db.prepare('SELECT units FROM hill_troops WHERE hill_id = ? AND player_id = ?').bind(h.id, bot.id).first();
  const target = { id: h.id, x: h.x, y: h.y, team: h.holder_team || 0 };
  if (mine) {
    if (there) return false;
    const send = part(armyHome(s, false), 0.4);
    if (armyValue(send) < 100) return false;
    take(s, send);
    c.out.marches.push({ kind: 'support', tkind: 'hill', target, units: send, dur: travelMs(world, home, h, slowestSpeed(send, s.tech)) });
    mem.nextHill = now + 6 * c.H;
    c.out.log.push(`versterking naar ${h.name}`);
    return true;
  }
  if (!h.bot && !h.holder_team) {
    // leeg: wie eerst aankomt, is koning
    const send = part(armyHome(s, false), 0.5);
    if (!countUnits(send)) return false;
    take(s, send);
    c.out.marches.push({ kind: 'attack', tkind: 'hill', hill: h, target, units: send, dur: travelMs(world, home, h, slowestSpeed(send, s.tech)) });
    c.out.log.push(`${h.name} innemen (leeg)`);
    return true;
  }
  if (c.value < 200) return false;
  // de verdediging van de heuvelstad (de bot 'weet' hoe sterk ze is), en de legers van zijn clan
  const groups = (await hillGroups(db, h, now)).map((g) => ({ key: g.key, units: g.units }));
  const L = c.L; const edge = L.edge * c.tier.edge;
  const sim = (waves) => {
    let def = groups.map((g) => ({ key: g.key, units: scale(g.units, edge) })); let r = null;
    for (const u of waves) {
      r = resolveBattle({ attUnits: u, attSmithy: bLevel(s, 'smithy'), groups: def, defSmithy: HILL_DEF.smithy, wall: HILL_DEF.wall,
        towerDef: HILL_DEF.towerDef, baseDef: HILL_DEF.baseDef, attTech: s.tech || null, defTech: HILL_TECH });
      if (r.attWins) return r;
      def = r.groupsLeft;
    }
    return r;
  };
  let wins = sim([c.send]).attWins;
  if (!wins) {
    const mates = (await db.prepare('SELECT t.state FROM towns t JOIN players p ON p.id = t.player_id WHERE p.team_id = ? AND p.bot = 1 AND t.id != ?')
      .bind(bot.team_id, town.id).all()).results.map((r) => {
      const ms = JSON.parse(r.state); const a = armyHome(ms); delete a.noble;
      return part(a, 1 - L.reserve);
    }).filter((u) => armyValue(u) >= 100);
    // samen in golven (de wachtrij houdt ze 15 minuten uit elkaar): wint de laatste golf?
    wins = mates.length > 0 && sim([c.send, ...mates]).attWins;
  }
  if (!wins) { mem.nextHill = now + 3 * c.H; return false; }
  take(s, c.send);
  c.out.marches.push({ kind: 'attack', tkind: 'hill', hill: h, target, units: c.send, dur: travelMs(world, home, h, slowestSpeed(c.send, s.tech)) });
  mem.nextHill = now + 8 * c.H;
  c.out.log.push(`aanval op ${h.name}`);
  return true;
}
