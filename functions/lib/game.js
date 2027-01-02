// Server-side spelmotor: laden/bewaren van steden, legers verwerken, gevechten.
import {
  advance, addResources, addUnits, bLevel, totalVillagers, protectAmount, GameError, ensureTerritory,
  towerDefense, townBaseDef, effectiveWall, newTownState, raidNow, applyRaid, raidDefense, townScore, damageWall, wreckWalls, breachTiles, settleWar,
} from '../../public/shared/sim.js';
import { applyNobles, lordCount, vassalRow, liberateByAttack, processVassals } from './vassal.js';
import { finishFriendly, expireFriendly, friendlyPresence, buildFriendly } from './friendly.js';
import { tally, tallyStmt, shares } from './stats.js';
import { awardBattle } from './titles.js';
import { preChoice, kingPick, paperOf, onPaper, cmdTally } from './command.js';
import {
  arriveHill, attackHill, carriedRow, checkWinner, stealCheck, stealRow, stealTold, relicsAt, hillGroups, hillTown, hillView, hillSeed, loadHill, hillPlayerGone, noteRelicIntel,
} from './hill.js';
import { xmasMarch, attackXmas, xmasGuards, xmasSeed, xmasSpots, GANG } from './xmas.js';
import { questSpots, questMarch, attackConvoy, convoyGuards, questSeed, buildValley, finishValley, valleyRole, valleyPresence, GUARD } from './quest.js';
import { tileIndex, territory } from '../../public/shared/territory.js';
import {
  resolveBattle, spyDuel, carryCapacity, computeLoot, countUnits, subtractUnits, fateOf, tendWounded, slowestSpeed, pickUnits, monumentHit,
} from '../../public/shared/battle.js';
import { stepTo, queueOrder, buildStart, buildStep, buildCost, BUILD, battleOutcome, serverTicks, warmUp, FB, FORMS } from '../../public/shared/fieldbattle.js';
import {
  RES, UNITS, CAMP, campNow, unitValue, CIV_IDS, WAR, bountyOf, TC_POS, WILD, REPLAY, INTERCEPT, RECALL_KINDS, HILL_TECH, FRIENDLY, eliteOf, rivalEdge, seasonRules, COMBAT, noblesAfter, healPer, buffMult,
  soldiers, spies, catcherWord,
} from '../../public/shared/rules.js';
import { lazyTerrain, campSpot } from '../../public/shared/worldgen.js';
import { photoState } from '../../public/shared/photo.js';
import { guard, still, marchRow, goneRow, backRow, marchThere, reportStmt, reportRow, GoneError } from './atomic.js';

export class ConflictError extends Error {}

// Het seizoen begint op start_at en heeft (voorlopig) geen einde: het spel gaat gewoon door; hoe en wanneer het eindigt,
// wordt later bepaald (world.war_ms wordt niet meer gebruikt). Vrede is er niet voor iedereen samen, maar per speler:
// prep_ms na zijn start (standaard 24 uur) kan niemand hem aanvallen en kan hij zelf geen spelers aanvallen.
export function worldTimes(w) {
  return { startAt: w.start_at, peaceMs: w.prep_ms };
}

// einde van de vrede van een speler (aangemeld vóór de start: vanaf de start van het seizoen). p = de rij uit players
// (created_at, peace_until: extra vrede die de beheerder gaf) of enkel created_at.
export const peaceEnd = (w, p) => {
  const row = typeof p === 'object' && p ? p : { created_at: p };
  return Math.max(Math.max(row.created_at || 0, w.start_at) + w.prep_ms, row.peace_until || 0);
};

export const fmtLeft = (ms) => {
  const m = Math.max(1, Math.ceil(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} u ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
};

// Een aanval of verkenning op een speler mag pas aankomen als de vrede van beide spelers voorbij is.
// Geeft de foutmelding terug, of null als het mag.
// attacker/target: de rij uit players (zie peaceEnd) of enkel created_at.
export function peaceBlock(w, attacker, target, now, arriveAt) {
  const mine = peaceEnd(w, attacker);
  const theirs = peaceEnd(w, target);
  if (arriveAt >= Math.max(mine, theirs)) return null;
  if (arriveAt < mine) {
    return `Je hebt nog vrede (nog ${fmtLeft(mine - now)}): tot dan kan je geen spelers aanvallen. Rovers mag je altijd aanvallen!`;
  }
  const extra = theirs > peaceEnd(w, typeof target === 'object' && target ? target.created_at : target);
  return `Die speler ${extra ? 'heeft' : 'is net begonnen en heeft'} nog vrede (nog ${fmtLeft(theirs - now)}). Je leger zou te vroeg aankomen.`;
}

// 'lobby' voor de start, daarna 'war' (zonder einde)
export function phaseOf(w, now) {
  return now < w.start_at ? 'lobby' : 'war';
}

export async function getWorld(db) {
  return db.prepare('SELECT * FROM world WHERE id = 1').first();
}

// Een bericht van de spelleider: in de chat van iedereen en als bericht bij elke speler (/admin/message, en 'tell' in relocate.js)
export async function leaderMessage(db, text, now) {
  const players = (await db.prepare('SELECT id FROM players').all()).results;
  await db.batch([
    db.prepare("INSERT INTO messages (channel, player_id, name, text, created_at) VALUES ('world', 0, 'Spelleider', ?, ?)").bind(text, now),
    ...players.map((p) => db.prepare('INSERT INTO reports (player_id, created_at, kind, title, data) VALUES (?, ?, ?, ?, ?)')
      .bind(p.id, now, 'info', 'Bericht van de spelleider', JSON.stringify({ type: 'info', text }))),
  ]);
  return players.length;
}

export async function loadTown(db, id) {
  const row = await db.prepare('SELECT * FROM towns WHERE id = ?').bind(id).first();
  if (!row) return null;
  row.state = JSON.parse(row.state);
  return row;
}

// wanneer het eerstvolgende bouwwerk klaar is (voor de melding 'bouwer vrij'); niet voor computerspelers
export function nextBuildAt(s) {
  if (!s || s.bot) return null;
  let m = null;
  for (const j of s.builds || []) if (m === null || j.end < m) m = j.end;
  return m;
}

// Wanneer moet de cron deze stad bekijken voor een overval van de barbaren (notifyRaids in push.js)? Het begin van de
// volgende overval (melding sturen), of het einde van de lopende (daarna de volgende inplannen). Niet voor bots.
export function raidNotice(s) {
  if (!s || s.bot || !s.terr || !s.terr.camp) return null;
  const c = s.terr.camp;
  const raid = c.raid;
  if (raid) return !raid.told ? raid.start : raid.battle ? raid.bt + WILD.raid.liveMs : raid.at;
  return c.next ?? null;
}

// also = { need, after }: wat samen met de stad bewaard moet worden, alles of niets (zie atomic.js). need = een voorwaarde { sql, args } zonder
// welke er niets gebeurt (GoneError), after = rijen die enkel doorgaan als de stad bewaard is (null = geen). Geeft per rij van after het resultaat.
export async function saveTown(db, town, also = null) {
  const state = JSON.stringify(town.state); const need = also && also.need;
  const up = db.prepare(`UPDATE towns SET state = ?, build_at = ?, raid_at = ?, version = version + 1 WHERE id = ? AND version = ?${need ? ` AND ${need.sql}` : ''}`)
    .bind(state, nextBuildAt(town.state), raidNotice(town.state), town.id, town.version, ...(need ? need.args : []));
  let out = [];
  if (!also) out = [await up.run()];
  else {
    const saved = { sql: 'EXISTS (SELECT 1 FROM towns WHERE id = ? AND version = ? AND state = ?)', args: [town.id, town.version + 1, state] };
    out = await db.batch([up, ...also.after.filter(Boolean).map((row) => guard(db, row, saved))]);
  }
  if (!out[0].meta.changes) {
    if (need && !(await db.prepare(`SELECT 1 AS ok WHERE ${need.sql}`).bind(...need.args).first())) throw new GoneError();
    throw new ConflictError();
  }
  town.version++;
  let i = 1;
  return also ? also.after.map((row) => (row ? out[i++] : null)) : [];
}

// Laad een stad, breng ze naar tijdstip t, pas fn toe en bewaar (met optimistische vergrendeling).
// fn mag enkel de state aanpassen; andere databasewijzigingen gebeuren pas na het bewaren, of in dezelfde opdracht: also(result, town) =
// { need, after } (zie saveTown). Alles wat troepen of grondstoffen verplaatst, hoort in also: anders raken ze kwijt als het verzoek afbreekt.
export async function mutateTown(db, world, id, t, fn, also = null) {
  for (let i = 0; i < 4; i++) {
    const town = await loadTown(db, id);
    if (!town) throw new GameError('Stad niet gevonden.', 404);
    ensureTerritory(town.state, town.id);
    advance(town.state, t, world.speed);
    const result = await fn(town.state, town);
    try {
      const rows = await saveTown(db, town, also && also(result, town));
      return { town, result, rows };
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
    }
  }
  throw new GameError('Het is druk, probeer opnieuw.', 409);
}

// iets dat iemand op zijn gsm moet horen (bv. een aanvaller trok zich terug): gaat na dit verzoek de deur uit (tellNews in push.js)
function tell(db, n) { if (db.ctx && db.ctx.news) db.ctx.news.push(n); }

export async function addReport(db, playerId, t, kind, title, data) {
  const r = await reportStmt(db, playerId, t, kind, title, data).run();
  if (r.meta.last_row_id % 25 === 0) await pruneReports(db, playerId, t, 1);
}
// af en toe oude rapporten opruimen om de database klein te houden
async function pruneReports(db, playerId, t, chance = 0.04) {
  if (Math.random() < chance) await db.prepare('DELETE FROM reports WHERE player_id = ? AND created_at < ?').bind(playerId, t - 14 * 86400000).run();
}

export function travelMs(world, from, to, speed) {
  const dist = Math.hypot(from.x - to.x, from.y - to.y);
  return Math.max(10000, Math.round((dist / speed) * 3600000 / world.speed));
}

function floorRes(res) {
  const o = {};
  for (const r of RES) o[r] = Math.floor(res[r] || 0);
  return o;
}

function damageBuilding(s, type, levels) {
  if (!levels) return 0;
  const b = s.buildings.find((x) => x.type === type);
  if (!b || b.level <= 0) return 0;
  const n = Math.min(levels, b.level);
  b.level -= n;
  const job = s.builds.find((j) => j.bid === b.id);
  if (job) job.to = b.level + 1;
  return n;
}

// ---------- legers verwerken ----------

// Aangekomen legers verwerken (en slagen/vazallen). budget = hooguit zoveel D1-query's; opts.max = hooguit zoveel legers
// (elk leger kost rekentijd: een stad bijrekenen); opts.mine = { player, town }: enkel legers van of naar deze speler
// (zolang de cron-worker draait, doet die de rest); opts.light = geen vazallen (doet de cron-worker) en enkel de eigen slagen,
// zonder een live slagveld op te bouwen (zie processBattles).
export async function processDue(db, world, now, budget = 30, opts = {}) {
  let processed = 0;
  const max = opts.max ?? Infinity;
  await processBattles(db, world, now, opts.light ? (opts.mine ? opts.mine.player : -1) : 0);
  const qn = () => (db.ctx ? db.ctx.count : 0);
  if (!opts.light && qn() < 12) await processVassals(db, world, now);
  const mine = opts.mine;
  for (let loop = 0; loop < 10 && processed < max; loop++) {
    if (qn() > budget) break;
    const due = await (mine
      ? db.prepare(
        `SELECT * FROM marches WHERE status IN ('out','back','battle') AND arrive_at <= ? AND lock_until < ?
         AND (player_id = ? OR (target_kind = 'town' AND target_id = ?)) ORDER BY arrive_at LIMIT 4`,
      ).bind(now, now, mine.player, mine.town)
      : db.prepare(
        `SELECT * FROM marches WHERE status IN ('out','back','battle') AND arrive_at <= ? AND lock_until < ?
         ORDER BY arrive_at LIMIT 4`,
      ).bind(now, now)).all();
    if (!due.results.length) break;
    for (const m of due.results) {
      if (qn() > budget || processed >= max) break;
      const lock = await db.prepare('UPDATE marches SET lock_until = ? WHERE id = ? AND lock_until < ?')
        .bind(now + 30000, m.id, now).run();
      if (!lock.meta.changes) continue;
      m.units = JSON.parse(m.units);
      m.res = JSON.parse(m.res);
      try {
        await resolveMarch(db, world, m, now);
        processed++;
      } catch (e) {
        console.error('march', m.id, e && e.stack);
      }
    }
  }
  return processed;
}

async function deleteMarch(db, id) {
  await db.prepare('DELETE FROM marches WHERE id = ?').bind(id).run();
}

export const sendBack = (db, m, units, res, t) => guard(db, backRow(m, units, res, t)).run();

async function resolveMarch(db, world, m, now = m.arrive_at) {
  const t = m.arrive_at;
  // troepen die een aanval tegemoet gingen, ontmoeten het leger: open veldslag
  if (m.kind === 'intercept' && m.status !== 'back') return interceptArrive(db, world, m, now);
  // troepen die dit leger tegemoet gingen en het al onderweg ontmoetten (maar dat werd nog niet verwerkt, bv. omdat enkel de
  // aanvaller peilde): eerst die ontmoeting; daarna wordt dit leger opnieuw bekeken met wat overbleef
  if (m.status === 'out' && m.kind === 'attack' && m.target_kind === 'town') {
    const I = await db.prepare("SELECT * FROM marches WHERE target_kind = 'march' AND target_id = ? AND kind = 'intercept' AND status = 'out' AND arrive_at < ?")
      .bind(m.id, m.arrive_at).first();
    if (I) {
      const lock = await db.prepare('UPDATE marches SET lock_until = ? WHERE id = ? AND lock_until < ?').bind(now + 30000, I.id, now).run();
      if (!lock.meta.changes) return; // iemand anders verwerkt de ontmoeting: dit leger later opnieuw
      await db.prepare('UPDATE marches SET lock_until = 0 WHERE id = ?').bind(m.id).run();
      I.units = JSON.parse(I.units); I.res = JSON.parse(I.res);
      await interceptArrive(db, world, I, now);
      return;
    }
  }
  // Wie eerder bij dezelfde stad aankwam, gaat eerst (aanval, versterking, verkenning, karavaan). Een speler die peilt,
  // verwerkt enkel zijn eigen legers: zonder dit kon een latere aanval vallen vóór een eerdere en bv. de relikwie meenemen
  // die de eerste won. Ook het leger van de stad zelf dat vóór deze aankomst thuis was (status 'back'): die soldaten verdedigen mee.
  // Een leger dat al verwerkt wordt (lock) of in een live slag zit, wacht niet op.
  if (m.status === 'out' && m.target_kind === 'town') {
    const E = await db.prepare(
      `SELECT * FROM marches WHERE ((target_kind = 'town' AND target_id = ? AND status = 'out') OR (status = 'back' AND from_town = ?))
       AND arrive_at < ? AND lock_until < ? AND id != ? ORDER BY arrive_at LIMIT 1`,
    ).bind(m.target_id, m.target_id, m.arrive_at, now, m.id).first();
    if (E) {
      const lock = await db.prepare('UPDATE marches SET lock_until = ? WHERE id = ? AND lock_until < ?').bind(now + 30000, E.id, now).run();
      await db.prepare('UPDATE marches SET lock_until = 0 WHERE id = ?').bind(m.id).run(); // dit leger straks opnieuw
      if (!lock.meta.changes) return;
      E.units = JSON.parse(E.units); E.res = JSON.parse(E.res);
      await resolveMarch(db, world, E, now);
      return;
    }
  }
  // clanuitdagingen (quest.js): karavanen en legers naar een uitdaging
  if (m.target_kind === 'quest' && m.status !== 'back') return questMarch(db, world, m, now, (x, title) => maybeOfferBattle(db, world, x, now, title));
  // het kerstverhaal (xmas.js): legers naar de schuilplaats
  if (m.target_kind === 'xmas' && m.status !== 'back') return xmasMarch(db, world, m, now, (x, title) => maybeOfferBattle(db, world, x, now, title));
  // de heuvelstad (Koning van de Heuvel, zie hill.js)
  if (m.target_kind === 'hill' && m.status !== 'back') return resolveHillMarch(db, world, m, now);
  // aanval en iemand is online: eerst kiezen tussen zelf besturen of automatisch
  if (m.status === 'out' && m.kind === 'attack' && await maybeOfferBattle(db, world, m, now)) return;
  // vangnet: een slag die nooit afgerond werd, wordt alsnog automatisch uitgerekend
  if (m.status === 'battle') {
    await db.prepare("UPDATE battles SET status = 'done', version = version + 1, updated_at = ? WHERE march_id = ? AND status != 'done'").bind(now, m.id).run();
    m.status = 'out';
  }
  if (m.status === 'back') {
    const home = await db.prepare('SELECT id FROM towns WHERE id = ?').bind(m.from_town).first();
    if (home) {
      try {
        // (gestolen relikwieën die het leger meebracht, gaan in het monument)
        const { rows } = await mutateTown(db, world, m.from_town, t, (s) => {
          addUnits(s, m.units);
          addResources(s, m.res);
        }, () => ({ need: marchThere(m), after: [m.kind === 'attack' ? carriedRow(m, t) : null, goneRow(m.id)] }));
        if (rows[0] && rows[0].meta.changes) await checkWinner(db, world, t);
      } catch (e) { if (!(e instanceof GoneError)) throw e; } // (een ander verzoek bracht ze al thuis)
      return;
    }
    await deleteMarch(db, m.id);
    return;
  }
  if (m.kind === 'support') return arriveSupport(db, m);
  if (m.kind === 'trade' || m.kind === 'tribute') return arriveTrade(db, world, m, t);
  if (m.target_kind === 'camp') {
    if (m.kind === 'scout') return scoutCamp(db, world, m, t);
    return attackCamp(db, world, m, t);
  }
  if (m.kind === 'scout') return scoutTown(db, world, m, t);
  return attackTown(db, world, m, t);
}

// Een leger komt aan bij de heuvelstad. Loopt er nog een slag om de stad, dan wacht het tot die gedaan is (de wachtrij houdt
// aanvallen 15 minuten uit elkaar, een slag duurt hooguit ±12 minuten).
async function resolveHillMarch(db, world, m, now) {
  const t = m.arrive_at;
  if (m.status === 'battle') {
    // vangnet: een slag die nooit afgerond werd, wordt alsnog automatisch uitgerekend
    await db.prepare("UPDATE battles SET status = 'done', version = version + 1, updated_at = ? WHERE march_id = ? AND status != 'done'").bind(now, m.id).run();
    m.status = 'out';
    return attackHill(db, world, m, t, null, await hillCtx(db, m, t));
  }
  const busy = await db.prepare("SELECT id FROM battles WHERE target_kind = 'hill' AND target_id = ? AND status != 'done' AND march_id != ? LIMIT 1").bind(m.target_id, m.id).first();
  if (busy) {
    await db.prepare('UPDATE marches SET arrive_at = MAX(arrive_at, ?), lock_until = ? WHERE id = ?').bind(now + 15000, now + 15000, m.id).run();
    return null;
  }
  const r = await arriveHill(db, world, m, now);
  if (r !== 'battle') return r;
  if (await maybeOfferBattle(db, world, m, now)) return null;
  return attackHill(db, world, m, t, null, await hillCtx(db, m, t));
}

// wat attackHill nodig heeft van game.js (aanvaller, smidse, onderzoek, replay, kleuren)
async function hillCtx(db, m, t) {
  const pc = await participants(db, m, t);
  const h = await loadHill(db, m.target_id);
  const king = h && h.holder_player ? await db.prepare('SELECT p.name, tm.color FROM players p LEFT JOIN teams tm ON tm.id = p.team_id WHERE p.id = ?').bind(h.holder_player).first() : null;
  return {
    ...pc,
    saveReplay: (rec, t, who) => saveReplay(db, rec, t, who),
    sides: sides(pc.attacker ? pc.attacker.name : '?', pc.attacker && pc.attacker.color, king ? king.name : 'De Wachters', king ? king.color : '#4a4a4a'),
  };
}

// Troepen bij een bondgenoot (rij in support) wijzigen met controle op de vorige inhoud (units = ?): zo verdubbelt of verdwijnt
// er niets als een slag, een aankomst en een terugroeping tegelijk gebeuren. fn(units) geeft de nieuwe troepen terug.
// also(have, left) = rijen die in dezelfde opdracht mee moeten (bv. de mars naar huis, zie atomic.js).
async function changeSupport(db, id, fn, also = null) {
  for (let i = 0; i < 6; i++) {
    const r = await db.prepare('SELECT units FROM support WHERE id = ?').bind(id).first();
    if (!r) return null;
    const have = JSON.parse(r.units);
    const next = fn(have);
    const left = {};
    for (const k of Object.keys(next)) if (next[k] > 0) left[k] = next[k];
    const q = countUnits(left) <= 0
      ? db.prepare('DELETE FROM support WHERE id = ? AND units = ?').bind(id, r.units)
      : db.prepare('UPDATE support SET units = ? WHERE id = ? AND units = ?').bind(JSON.stringify(left), id, r.units);
    const out = await db.batch([...(also ? also(have, left) : []).map((row) => guard(db, row, still('support', id, 'units', r.units))), q]);
    if (out[out.length - 1].meta.changes) return { have, left };
  }
  throw new GameError('Het is druk bij die stad, probeer opnieuw.', 409);
}

// verliezen in een slag aftrekken
const loseSupport = (db, id, lost) => changeSupport(db, id, (have) => subtractUnits(have, lost));

// troepen uit een rij in support halen (want = null: alles; anders per soort hooguit wat er is). Geeft { took, left } of null.
// home(took) = de mars waarmee ze naar huis gaan (marchRow), in dezelfde opdracht.
export async function takeSupport(db, id, want, home) {
  let took = null;
  const r = await changeSupport(db, id, (have) => {
    took = pickUnits(have, want);
    if (!countUnits(took)) throw new GameError('Kies welke troepen terugkeren.');
    return subtractUnits(have, took);
  }, () => [home(took)]);
  return r ? { took, left: r.left } : null;
}

async function arriveSupport(db, m) {
  const host = await db.prepare('SELECT id, name FROM towns WHERE id = ?').bind(m.target_id).first();
  if (!host) {
    await sendBack(db, m, m.units, {}, m.arrive_at);
    return;
  }
  // erbij tellen met controle op de vorige inhoud (een gelijktijdige slag of terugroeping mag niets verdubbelen of wissen), en in dezelfde
  // opdracht de mars weg: enkel als de troepen er echt bij staan
  const there = marchThere(m); let done = false;
  for (let i = 0; i < 6 && !done; i++) {
    const ex = await db.prepare('SELECT id, units FROM support WHERE player_id = ? AND host_town = ?').bind(m.player_id, m.target_id).first();
    const u = ex ? JSON.parse(ex.units) : {};
    for (const k of Object.keys(m.units)) u[k] = (u[k] || 0) + m.units[k];
    const now = JSON.stringify(u);
    const [a] = await db.batch([
      ex ? db.prepare(`UPDATE support SET units = ? WHERE id = ? AND units = ? AND ${there.sql}`).bind(now, ex.id, ex.units, ...there.args)
        : db.prepare(`INSERT INTO support (player_id, from_town, host_town, units) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM support WHERE player_id = ? AND host_town = ?) AND ${there.sql}`)
          .bind(m.player_id, m.from_town, m.target_id, now, m.player_id, m.target_id, ...there.args),
      guard(db, goneRow(m.id), { sql: 'EXISTS (SELECT 1 FROM support WHERE player_id = ? AND host_town = ? AND units = ?)', args: [m.player_id, m.target_id, now] }),
    ]);
    done = !!a.meta.changes;
  }
  if (!done) return; // (een ander verzoek verwerkte dit leger al, of het is te druk: straks opnieuw)
  const hostOwner = await db.prepare('SELECT player_id FROM towns WHERE id = ?').bind(m.target_id).first();
  const sender = await db.prepare('SELECT name FROM players WHERE id = ?').bind(m.player_id).first();
  if (hostOwner && hostOwner.player_id !== m.player_id) {
    await addReport(db, hostOwner.player_id, m.arrive_at, 'support', `Versterking van ${sender ? sender.name : '?'} aangekomen`, {
      type: 'support', from: sender ? sender.name : '?', units: m.units,
    });
  }
}

async function arriveTrade(db, world, m, t) {
  const target = await db.prepare('SELECT id, player_id, name FROM towns WHERE id = ?').bind(m.target_id).first();
  if (!target) { await deleteMarch(db, m.id); return; }
  try {
    await mutateTown(db, world, m.target_id, t, (s) => addResources(s, m.res), () => ({ need: marchThere(m), after: [goneRow(m.id)] }));
  } catch (e) { if (e instanceof GoneError) return; throw e; }
  const sender = await db.prepare('SELECT name FROM players WHERE id = ?').bind(m.player_id).first();
  const tribute = m.kind === 'tribute';
  await addReport(db, target.player_id, t, 'trade', `${tribute ? 'Schatting' : 'Karavaan'} van ${sender ? sender.name : '?'} aangekomen`, {
    type: 'trade', from: sender ? sender.name : '?', res: m.res, tribute,
  });
  if (!tribute && target.player_id !== m.player_id) await tally(db, m.player_id, 0, { gifts: sumRes(m.res) }); // titel De Gulle Gever
}

// t = het moment van de slag: wat de aanvaller intussen afwerkte (smidse, onderzoek), telt mee (settleWar)
export async function participants(db, m, t) {
  const attacker = await db.prepare(
    'SELECT p.id, p.name, p.team_id, p.bot, tm.color, tm.name AS tname, t.name AS town, t.state FROM players p JOIN towns t ON t.id = ? LEFT JOIN teams tm ON tm.id = p.team_id WHERE p.id = ?',
  ).bind(m.from_town, m.player_id).first();
  const as = attacker ? settleWar(JSON.parse(attacker.state), t) : null;
  return { attacker, smithy: as ? bLevel(as, 'smithy') : 0, tech: (as && as.tech) || null, age: as ? bLevel(as, 'tc') || 1 : 1, court: as ? bLevel(as, 'court') : 0, heal: as ? healPer(bLevel(as, 'cathedral'), as.tech) : 0, civ: (as && as.civ) || null, road: buffMult(as && as.buffs, 'roads') };
}

const sumRes = (o) => RES.reduce((a, r) => a + (o[r] || 0), 0);
const plusRes = (a, b) => { const o = {}; for (const r of RES) o[r] = (a[r] || 0) + (b[r] || 0); return o; };

// ---------- replay van een automatisch uitgerekende slag (24 uur te bekijken) ----------
// Het recept: wat createBattle nodig heeft om de slag in de browser na te spelen (computer tegen computer), plus de
// vaste uitslag (fateOf) zodat setFate de slag daar laat uitkomen. Klein (enkel het stadsbeeld, geen hele stad).
const marchDir = (m) => ({ x: (m.from_x ?? m.to_x) - m.to_x, y: (m.from_y ?? m.to_y) - m.to_y });

// bewaar het recept; geeft het id (of null: dan is er gewoon geen replay, de slag zelf gaat altijd door)
export async function saveReplay(db, rec, t, who) {
  try {
    const ids = [...new Set(who.filter((x) => x))];
    if (!ids.length) return null;
    const r = await db.prepare('INSERT INTO replays (created_at, who, data) VALUES (?, ?, ?)').bind(t, `,${ids.join(',')},`, JSON.stringify(rec)).run();
    const id = r.meta.last_row_id;
    // af en toe de replays van meer dan 24 uur geleden opruimen
    if (id % 20 === 0) await db.prepare('DELETE FROM replays WHERE created_at < ?').bind(t - REPLAY.ms).run();
    return id;
  } catch (e) {
    console.error('replay', e && e.message);
    return null;
  }
}

// via = { role, by }: een clanlid bekijkt de replay van een gedeeld rapport (al nagekeken door de route), zoals wie deelde
export async function loadReplay(db, id, playerId, now, via = null) {
  const row = await db.prepare('SELECT id, created_at, who, data FROM replays WHERE id = ?').bind(id).first();
  const own = !!row && String(row.who).includes(`,${playerId},`);
  if (!row || (!own && !via)) throw new GameError('Deze replay bestaat niet (meer).', 404);
  if (row.created_at < now - REPLAY.ms) throw new GameError('Deze replay is niet meer beschikbaar: je kan een slag tot 24 uur achteraf bekijken.', 410);
  const rec = JSON.parse(row.data);
  const base = { ...rec, id: row.id, at: row.created_at, until: row.created_at + REPLAY.ms };
  return own ? { ...base, role: rec.attP === playerId ? 'att' : 'def' } : { ...base, role: via.role, by: via.by };
}

// Verliezen per speler in de verdediging (stad of heuvelstad), voor de rapporten: groups = de legers bij het begin, lost = wat
// elk leger verloor, owners = [{ id, name }] in dezelfde volgorde. Geeft een Map speler -> { name, units, lost }.
export function armyLosses(groups, lost, owners) {
  const out = new Map();
  const add = (to, u) => { for (const k of Object.keys(u || {})) if (u[k] > 0) to[k] = (to[k] || 0) + u[k]; };
  groups.forEach((g, i) => {
    const o = owners[i];
    if (!o || !o.id) return;
    if (!out.has(o.id)) out.set(o.id, { name: o.name, units: {}, lost: {} });
    const a = out.get(o.id);
    add(a.units, g.units); add(a.lost, lost[i].units);
  });
  return out;
}

// het rapport van één verdediger: `mine` = zijn eigen leger en verliezen (away: ver van huis, als versterking of in de heuvelstad),
// `helpers` = de legers van de anderen (enkel voor de gastheer of de koning). Wie alleen in zijn eigen stad stond, heeft
// genoeg aan de gewone tabel. (mine.host = de koning: ver van huis, maar hij voerde wel het bevel.)
export function defenderReport(data, armies, playerId, { away = false, host = false } = {}) {
  const own = armies.get(playerId) || { units: {}, lost: {} };
  const helpers = host ? [...armies].filter(([id, a]) => id !== playerId && countUnits(a.units) > 0).map(([, a]) => a) : [];
  if (!away && !helpers.length) return data;
  return { ...data, mine: { units: own.units, lost: own.lost, ...(away ? { away: true } : {}), ...(away && host ? { host: true } : {}) }, ...(helpers.length ? { helpers } : {}) };
}

// kort voor in een titel: '12 van je 40 troepen verloren'
export function lossTitle(army) {
  const n = army ? countUnits(army.units) : 0;
  const l = army ? countUnits(army.lost) : 0;
  if (!l) return 'geen verliezen';
  return l >= n ? (n === 1 ? 'je enige soldaat sneuvelde' : `al je ${n} troepen gesneuveld`) : `${l} van je ${n} troepen verloren`;
}

async function attackTown(db, world, m, t, override = null) {
  const { attacker, smithy, tech, age: attAge, court, heal, civ: civA } = await participants(db, m, t);
  const lc = m.units.noble ? await lordCount(db, m.player_id) : 0;
  const def = await db.prepare(
    'SELECT t.id, t.name, t.x, t.y, t.player_id, p.name AS pname, p.bot, p.team_id, tm.color FROM towns t JOIN players p ON p.id = t.player_id LEFT JOIN teams tm ON tm.id = p.team_id WHERE t.id = ?',
  ).bind(m.target_id).first();
  if (!def) { await sendBack(db, m, m.units, {}, t); return; }
  // verraad: de aanvaller zit in dezelfde clan als de verdediger
  const betray = !!(attacker && attacker.team_id === def.team_id);
  // troepen van de aanvaller zelf die hier gestationeerd staan, vechten niet tegen hun eigen heer
  const supRows = (await db.prepare(
    'SELECT s.*, p.name AS pname, p.bot FROM support s JOIN players p ON p.id = s.player_id WHERE s.host_town = ? AND s.player_id != ?',
  ).bind(m.target_id, m.player_id).all()).results;
  for (const r of supRows) r.unitsObj = JSON.parse(r.units);
  // een monument met een relikwie erin kan niet helemaal gesloopt worden (hooguit tot niveau 1). Telt wat er op het moment
  // van de slag (t) lag, niet wat er toevallig al of nog niet verwerkt is (zie relicsAt in hill.js).
  const relicsHere = await relicsAt(db, world, def, t);
  const monument = relicsHere ? await stealCheck(db, m, t) : false; // zonder eigen monument neemt hij ze niet mee

  // De stad, het leger dat terugkeert, de versterking en de gestolen relikwieën gaan in één opdracht naar de database (also hieronder):
  // wordt het verzoek afgebroken, dan is de hele slag gebeurd of niets ervan.
  let fought;
  try { fought = await mutateTown(db, world, m.target_id, t, (s) => {
    // verkenners en spionnenvangers thuis blijven buiten de slag (en buiten het rapport: wat de aanvaller zo niet hoort, is hoeveel vangers er zijn)
    const groups = [{ key: 'home', units: soldiers(s.units) }, ...supRows.map((r) => ({ key: r.id, units: r.unitsObj }))];
    // alles wat de stad verdedigt (ook nodig als een live slag verlaten wordt en de rest automatisch verloopt)
    const ctx = {
      attSmithy: smithy, defSmithy: bLevel(s, 'smithy'), wall: effectiveWall(s), towerDef: towerDefense(s), baseDef: townBaseDef(s),
      attTech: tech, defTech: s.tech || null, edge: rivalEdge(civA, s.civ),
    };
    // (de priesters van de winnaar verzorgen daarna een deel van zijn gewonden: tendWounded)
    const care = [heal, healPer(bLevel(s, 'cathedral'), s.tech)];
    const b = tendWounded(override ? override.build(groups, ctx) : resolveBattle({ ...ctx, attUnits: m.units, groups }), care);
    const paper = onPaper(override, ctx, care); // live gevochten: wat had de automatische berekening gezegd?
    // automatisch uitgerekend: de stad zoals ze er tijdens de slag bij lag (vóór de schade), voor de replay
    const look = override ? null : { view: townView(s, m.target_id), smithyD: bLevel(s, 'smithy'), techD: s.tech || null, style: { civ: s.civ, age: bLevel(s, 'tc') }, edge: ctx.edge, heal: care };
    // torens die in de veldslag sneuvelden, verliezen een niveau (of vallen helemaal om)
    for (const id of (override && override.towersLost) || []) {
      const tw = s.buildings.find((x) => x.id === id);
      if (!tw) continue;
      tw.level -= 1;
      if (tw.level <= 0) { s.buildings = s.buildings.filter((x) => x !== tw); s.builds = s.builds.filter((j) => j.bid !== id); }
    }
    s.units = { ...b.groupsLeft[0].units, ...spies(s.units) };
    for (const k of Object.keys(s.units)) if (!s.units[k]) delete s.units[k];
    let loot = { food: 0, wood: 0, stone: 0, gold: 0 };
    let wallDamage = 0; // niveaus die de muur verloor
    let wallHit = 0; // levens (% van een niveau)
    let wallLost = 0; // muurstukken (en poorttegels) in puin
    let monumentDamage = 0;
    let bounty;
    if (b.attWins) {
      const prot = protectAmount(s);
      const avail = {};
      for (const r of RES) avail[r] = Math.max(0, s.res[r] - prot);
      loot = computeLoot(avail, carryCapacity(b.attLeft, attAge));
      for (const r of RES) s.res[r] -= loot[r];
      // de muur van de verliezer: levens (en misschien een niveau) en de muurstukken die kapot gingen (live: wat er echt viel;
      // automatisch: de bressen van de rammen aan de kant van de aanvaller)
      const wd = damageWall(s, b.wallHit || 0);
      wallDamage = wd.levels; wallHit = wd.hit;
      wallLost = wreckWalls(s, b.wallsDown || breachTiles(s, marchDir(m), b.breaches || 0));
      monumentDamage = damageBuilding(s, 'monument', relicsHere ? Math.min(b.monumentDamage, Math.max(0, bLevel(s, 'monument') - 1)) : b.monumentDamage);
      // krijgsbuit: de wapens en uitrusting van alle gesneuvelde verdedigers (ook de versterking)
      const dead = {};
      for (const g of b.groupsLost) for (const k of Object.keys(g.units)) dead[k] = (dead[k] || 0) + g.units[k];
      bounty = bountyOf(dead);
    } else {
      // de verdediger houdt het slagveld: krijgsbuit van de gesneuvelde aanvallers, meteen in zijn opslag
      bounty = bountyOf(b.attLost);
      addResources(s, bounty);
    }
    // edelmannen die de slag overleefden, verlagen de trouw
    const noble = b.attWins && attacker ? applyNobles(s, t, b.attLeft.noble || 0,
      { playerId: m.player_id, name: attacker.name, townId: m.from_town, town: attacker.town, court }, lc) : null;
    return { b, loot, wallDamage, wallHit, wallLost, monumentDamage, groups, noble, bounty, look, paper };
  }, ({ b, loot, bounty, groups, noble }, town) => {
    // wie wint, brengt de krijgsbuit mee naar huis (bovenop wat zijn troepen dragen)
    const after = [backRow(m, b.attLeft, b.attWins ? plusRes(loot, bounty) : loot, t)];
    // De aanvaller wint (en heeft nog troepen om ze te dragen): hij neemt alle relikwieën mee (enkel met een eigen monument).
    // Gewonde hoplieten/onsterfelijken (tough) of verdedigers die bleven staan toen het plein viel, houden dat niet tegen
    // (tot 11/12/2026 moesten alle troepen in de stad verslagen zijn: met 2+ taaie eenheden was een relikwie nooit te stelen).
    after.push(b.attWins && countUnits(b.attLeft) > 0 && monument ? stealRow(m, def, t) : null);
    after.push(noble && noble.conquered ? vassalRow(def.id, def.player_id, town.state, t) : null);
    // ondersteunende troepen: de verliezen (is een deel intussen teruggeroepen, dan hieronder met loseSupport)
    groups.forEach((g, i) => {
      if (!i) return;
      const left = {}; for (const [k, n] of Object.entries(b.groupsLeft[i].units)) if (n > 0) left[k] = n;
      const old = supRows[i - 1].units;
      after.push(countUnits(left) === countUnits(g.units) ? null : countUnits(left) ? { sql: 'UPDATE support SET units = ? WHERE id = ? AND units = ? AND', args: [JSON.stringify(left), g.key, old] }
        : { sql: 'DELETE FROM support WHERE id = ? AND units = ? AND', args: [g.key, old] });
    });
    return { need: marchThere(m), after };
  }); } catch (e) { if (e instanceof GoneError) return null; throw e; } // (een ander verzoek deed deze slag al)
  const { result: out, town: defTown, rows } = fought;
  const changed = (i) => (rows[i] ? rows[i].meta.changes || 0 : 0);

  const { b, loot, wallDamage, wallHit, wallLost, monumentDamage, groups, noble, bounty, look, paper } = out;
  if (noble && noble.conquered) {
    // een vazal kan niet meedoen om de heuvelstad: zijn troepen gaan naar huis (was hij koning, dan staat de stad leeg)
    await hillPlayerGone(db, world, def.player_id, t, 'vassal');
  }
  // een gewonnen aanval op een heer bevrijdt zijn vazallen uit het team van de aanvaller
  const freed = b.attWins && attacker ? await liberateByAttack(db, world, def.player_id, attacker.team_id, t) : [];
  // (ondersteunende troepen: veranderde de rij intussen, dan de verliezen aftrekken van wat er nu staat)
  for (let i = 1; i < groups.length; i++) {
    const lost = subtractUnits(groups[i].units, b.groupsLeft[i].units);
    if (countUnits(lost) > 0 && !changed(2 + i)) await loseSupport(db, groups[i].key, lost);
  }
  const relics = { n: changed(1), noMonument: b.attWins && countUnits(b.attLeft) > 0 && relicsHere && !monument ? relicsHere : 0 };
  if (relics.n) await stealTold(db, world, attacker, def, t, relics.n);
  // Relikwieën verborgen: wie aanvalt, ziet of er een relikwie ligt (ook bij een nederlaag) en zijn clan onthoudt het, tot ze
  // die stad opnieuw aanvalt of verkent. Nam hij ze mee, dan ligt er niets meer.
  const hidden = seasonRules(world).hiddenRelics;
  const attTeam = attacker ? attacker.team_id : m.team_id;
  if (hidden && attTeam && attTeam !== def.team_id) await noteRelicIntel(db, attTeam, def.id, relicsHere > 0 && !relics.n, m.player_id, t);

  // punten: waarde van gesneuvelde vijanden (WAR.killPts) + buit (WAR.lootPts); in dezelfde query de statistieken
  // (punten, rapporten en het bericht in de clanchat: samen in één opdracht, zie onderaan)
  const last = [];
  const defLostValue = b.groupsLost.reduce((a, g) => a + unitValue(g.units), 0);
  const attDead = countUnits(b.attLost);
  last.push(tallyStmt(db, m.player_id, defLostValue / WAR.killPts + sumRes(loot) / WAR.lootPts, {
    att: 1, attWon: b.attWins ? 1 : 0, lost: attDead, killed: b.groupsLost.reduce((a, g) => a + countUnits(g.units), 0),
    loot: sumRes(loot), vassals: noble && noble.conquered ? 1 : 0, betray: betray ? 1 : 0, relics: relics.n || 0,
    ...cmdTally(override, paper, 0, b.attWins, attDead),
  }));
  const attLostValue = unitValue(b.attLost);
  const groupValues = groups.map((g) => unitValue(g.units));
  const totalGroupValue = groupValues.reduce((a, v) => a + v, 0);
  const defOwners = [def.player_id, ...supRows.map((r) => r.player_id)];
  // de gesneuvelde aanvallers gaan naar elk verdedigend leger volgens zijn waarde (geen troepen: alles naar de stad zelf)
  const kills = shares(attDead, groupValues);
  // (wie de verdediging bestuurde, had het bevel over alle legers in de stad)
  const defCmd = cmdTally(override, paper, 1, !b.attWins, b.groupsLost.reduce((a, g) => a + countUnits(g.units), 0));
  for (let i = 0; i < groups.length; i++) {
    const pts = totalGroupValue > 0 ? (attLostValue / WAR.killPts) * (groupValues[i] / totalGroupValue) : i === 0 ? attLostValue / WAR.killPts : 0;
    const own = i === 0 ? { hit: 1, held: b.attWins ? 0 : 1, looted: sumRes(loot), ...defCmd } : {};
    last.push(tallyStmt(db, defOwners[i], pts, { ...own, lost: countUnits(b.groupsLost[i].units), killed: kills[i] }));
  }

  const defUnits = {};
  const defLost = {};
  for (let i = 0; i < groups.length; i++) {
    for (const k of Object.keys(groups[i].units)) defUnits[k] = (defUnits[k] || 0) + groups[i].units[k];
    for (const k of Object.keys(b.groupsLost[i].units)) defLost[k] = (defLost[k] || 0) + b.groupsLost[i].units[k];
  }
  const data = {
    type: 'battle', attWins: b.attWins, A: b.A, D: b.D, civs: [civA, defTown.state.civ || null],
    attacker: { name: attacker ? attacker.name : '?', town: attacker ? attacker.town : '?' },
    defender: { name: def.pname, town: def.name },
    attUnits: m.units, attLost: b.attLost, defUnits, defLost, loot, bounty, wallDamage, wallHit, wallLost, monumentDamage,
    ...(b.wallPen != null && b.wallPen < 1 ? { wallPen: b.wallPen } : {}), // zonder genoeg rammen: zoveel bleef er van de aanval over
    ...(b.towerCut > 0 ? { towerCut: b.towerCut } : {}), // rammen die over waren na de muur: zoveel van de torens schakelden ze uit
    supporters: supRows.map((r) => r.pname), noble, freed: freed.length, betray,
    ...(b.healed ? { healed: b.healed } : {}), // gewonden die de priesters van de winnaar verzorgden (al bij de overlevenden)
    relics: relics.n ? { stolen: relics.n } : relics.noMonument ? { noMonument: true } : null,
    ...(paper ? { paper } : {}),
    ...(hidden ? { relicSeen: relicsHere > 0 } : {}), // verborgen relikwieën: lag er een (voor het rapport van de aanvaller)
  };
  data.live = !!(override && override.live);
  const fled = !!(override && override.retreat && !b.attWins); // de aanvaller trok zich terug uit de live slag
  if (fled) { data.retreat = true; tell(db, { type: 'retreat', march: m.id, live: true }); }
  // replay (enkel als er een echte speler bij is: computer tegen computer bekijkt niemand)
  const humans = [attacker && !attacker.bot ? m.player_id : 0, def.bot ? 0 : def.player_id, ...supRows.map((r) => (r.bot ? 0 : r.player_id))];
  if (look && humans.some((x) => x)) {
    data.replay = await saveReplay(db, {
      v: 1, kind: 'town', title: def.name, attP: m.player_id,
      att: m.units, defGroups: groups.map((g) => ({ key: g.key, units: g.units })),
      smithyA: smithy, smithyD: look.smithyD, techA: tech || null, techD: look.techD, dir: marchDir(m), view: look.view, style: look.style, civA,
      edge: look.edge || null, heal: look.heal, // enkel om de slag zelf over te spelen (duelBattle in fieldbattle.js)
      side: sides(data.attacker.name, attacker && attacker.color, def.pname, def.color),
      fate: fateOf(b, groups), res: { attWins: b.attWins, attLost: b.attLost, defLost, loot, bounty: bounty || null, wallDamage, wallHit, wallLost, monumentDamage, healed: b.healed || null },
    }, t, humans);
  }
  const armies = armyLosses(groups, b.groupsLost, [{ id: def.player_id, name: def.pname }, ...supRows.map((r) => ({ id: r.player_id, name: r.pname }))]);
  const conq = noble && noble.conquered;
  const tr = betray ? 'Verraad: ' : '';
  last.push(reportStmt(db, m.player_id, t, 'attack',
    tr + (conq ? `${def.name} is nu je vazal!` : b.attWins ? `Overwinning bij ${def.name}` : fled ? `Teruggetrokken bij ${def.name}` : `Nederlaag bij ${def.name}`), data));
  last.push(reportStmt(db, def.player_id, t, 'defense',
    tr + (conq ? `${def.name} is nu vazal van ${data.attacker.name}` : b.attWins ? `${data.attacker.name} heeft ${def.name} geplunderd` : fled ? `${data.attacker.name} trok zich terug: ${def.name} hield stand` : `${def.name} hield stand tegen ${data.attacker.name}`), defenderReport(data, armies, def.player_id, { host: true })));
  // de rest van de clan hoort het in de clanchat
  if (betray) {
    last.push(db.prepare("INSERT INTO messages (channel, player_id, name, text, created_at) VALUES (?, 0, 'Clan', ?, ?)").bind(`team:${def.team_id}`,
      `Verraad! ${data.attacker.name} viel zijn bondgenoot ${def.pname} aan en ${b.attWins ? 'plunderde' : 'verloor bij'} ${def.name}. De clan kan hem buitenzetten in het Team-venster.`, t));
  }
  const notified = new Set([def.player_id, m.player_id]);
  for (const r of supRows) {
    if (notified.has(r.player_id)) continue;
    notified.add(r.player_id);
    // wie versterking stuurde, ziet meteen (ook in de titel) wat hij zelf kwijt is
    last.push(reportStmt(db, r.player_id, t, 'defense', `Versterking in ${def.name}: ${lossTitle(armies.get(r.player_id))}`, defenderReport(data, armies, r.player_id, { away: true })));
  }
  await db.batch(last.filter(Boolean));
  await pruneReports(db, m.player_id, t);
  await awardBattle(db, world, { att: m.player_id, def: def.player_id, help: supRows.map((r) => r.player_id) }, data, [!attacker || !!attacker.bot, !!def.bot], t);
  return { attWins: b.attWins, attLeft: b.attLeft, attLost: b.attLost, defLost, loot, bounty, healed: b.healed || null, replay: data.replay || null, paper };
}

// ---------- roverskampen ----------
// Een kamp groeit met de tijd (campNow in rules.js). Wie het verslaat, neemt de hele schat mee; het kamp verdwijnt en
// elders verschijnt meteen een nieuw kamp van hetzelfde niveau (spawnCamp). Een afgeslagen aanval: de rovers vullen hun
// rangen weer aan (state.hurt) en houden de uitrusting van de gesneuvelde aanvallers (state.extra, bij de buit).

const campName = (c) => `Roverskamp (niveau ${c.level})`;
// voor rapporten: hoe oud (speldagen) en hoe gegroeid het kamp was
const roverInfo = (g) => ({ days: Math.round(g.days * 10) / 10, troops: Math.round(g.troops * 100) / 100, loot: Math.round(g.loot * 100) / 100 });

// het kamp zoals het nu is (c.now = troepen, buit, verdediging en groei), of null als het er niet (meer) is
async function loadCamp(db, world, id, t) {
  const c = await db.prepare('SELECT * FROM camps WHERE id = ?').bind(id).first();
  if (!c) return null;
  c.state = JSON.parse(c.state);
  if (c.state.dead) return null;
  c.now = campNow(c.level, c.state, t, world.speed);
  return c;
}

// Nieuwe rovers slaan hun tenten op: een willekeurige plek (campSpot), zelfde niveau. Eerst het nieuwe kamp, dan pas het oude
// weg: zo krijgt het nieuwe altijd een hoger id en verwijst een oud id (in een mars of rapport) nooit naar een ander kamp.
export async function spawnCamp(db, world, level, t, oldId = 0) {
  const spot = await campPlace(db, world, level, t, oldId);
  if (!spot) return null;
  // in deze volgorde (een batch telt als één query)
  const ins = guard(db, campRow(spot, level, t));
  await db.batch(oldId ? [ins, db.prepare('DELETE FROM camps WHERE id = ?').bind(oldId)] : [ins]);
  return spot;
}
const campRow = (p, level, t) => ({ sql: 'INSERT INTO camps (x, y, level, state) SELECT ?, ?, ?, ? WHERE', args: [p.x, p.y, level, JSON.stringify({ born: t })] });
// waar komt het? { x, y, level } of null
async function campPlace(db, world, level, t, oldId) {
  const weak = !!CAMP.near[level]; // enkel zwakke kampen kijken hoe sterk de steden zijn (campSpot)
  const towns = (await db.prepare(`SELECT x, y${weak ? ', state' : ''} FROM towns`).all()).results.map((r) => {
    let score = 0;
    try { if (weak) score = townScore(JSON.parse(r.state)); } catch { /* lege of kapotte staat: telt als zwak */ }
    return { x: r.x, y: r.y, score };
  });
  // andere kampen (k = 0) en de heuvelstad (k = 1) in één query
  const near = (await db.prepare("SELECT x, y, 0 AS k FROM camps WHERE id != ? UNION ALL SELECT x, y, 1 AS k FROM hills WHERE status = 'active'")
    .bind(oldId).all()).results;
  const terrain = lazyTerrain(world.seed, world.size);
  const spot = campSpot({ terrain, size: world.size, level, towns, camps: [...near.filter((p) => !p.k), ...(world.quests ? await questSpots(db) : []), ...(world.xmas ? await xmasSpots(db) : [])], hills: near.filter((p) => p.k) });
  return spot ? { x: spot.x, y: spot.y, level } : null;
}

// legers die nog naar een verslagen kamp onderweg zijn, keren meteen om (met een rapport)
async function campGoneTurnBack(db, c, t, winner) {
  const rows = (await db.prepare("SELECT id, player_id, kind, depart_at, arrive_at FROM marches WHERE target_kind = 'camp' AND target_id = ? AND status = 'out' AND arrive_at > ?")
    .bind(c.id, t).all()).results;
  for (const A of rows) {
    const total = Math.max(1, A.arrive_at - A.depart_at);
    const f = Math.min(1, Math.max(0, (t - A.depart_at) / total));
    const r = await db.prepare("UPDATE marches SET status = 'back', depart_at = ?, arrive_at = ?, lock_until = 0 WHERE id = ? AND status = 'out'")
      .bind(t - Math.round((1 - f) * total), t + Math.max(1000, Math.round(f * total)), A.id).run();
    if (r.meta.changes) await campGoneReport(db, A.player_id, t, c, A.kind, winner, true);
  }
}

async function campGoneReport(db, playerId, t, c, kind, winner, early) {
  await addReport(db, playerId, t, kind === 'scout' ? 'scout' : 'attack', `${c ? campName(c) : 'Roverskamp'} verdwenen`, {
    type: 'campgone', winner: winner || null, early: !!early, scout: kind === 'scout',
  });
}

async function attackCamp(db, world, m, t, override = null) {
  const { attacker, smithy, tech, heal, civ: civA } = await participants(db, m, t);
  for (let i = 0; i < 4; i++) {
    const c = await loadCamp(db, world, m.target_id, t);
    if (!c) {
      // iemand anders was je voor: je leger keert ongedeerd terug
      await sendBack(db, m, m.units, {}, t);
      await campGoneReport(db, m.player_id, t, null, m.kind, null, false);
      return null;
    }
    const cn = c.now;
    const groups = [{ key: 'camp', units: { ...cn.units } }];
    // het onderzoek van de aanvaller telt ook tegen rovers (zoals in de live slag)
    const ctx = { attSmithy: smithy, baseDef: cn.def, attTech: tech };
    const b = tendWounded(override ? override.build(groups, ctx) : resolveBattle({ ...ctx, attUnits: m.units, groups }), [heal, 0]);
    const paper = onPaper(override, ctx, [heal, 0]);
    let loot = { food: 0, wood: 0, stone: 0, gold: 0 };
    let bounty = null;
    // het kamp en het leger dat terugkeert in één opdracht (atomic.js)
    const same = still('camps', c.id, 'version', c.version); let spawn = null; let res;
    if (b.attWins) {
      // de hele schat gaat mee, op de karren van de rovers; het kamp verdwijnt, en meteen komen er elders nieuwe rovers
      loot = { ...cn.res };
      bounty = bountyOf(b.groupsLost[0].units);
      spawn = await campPlace(db, world, c.level, t, c.id);
      res = await db.batch([
        guard(db, backRow(m, b.attLeft, plusRes(loot, bounty), t), same),
        ...(spawn ? [guard(db, campRow(spawn, c.level, t), same)] : []),
        db.prepare('DELETE FROM camps WHERE id = ? AND version = ?').bind(c.id, c.version),
      ]);
    } else {
      // de rovers houden stand: wie overbleef, vult de rangen weer aan; de uitrusting van de gesneuvelde aanvallers is voor hen
      const st = { ...c.state, hurt: { at: t, units: b.groupsLeft[0].units }, extra: plusRes(c.state.extra || {}, bountyOf(b.attLost)) };
      res = await db.batch([
        guard(db, backRow(m, b.attLeft, loot, t), same),
        db.prepare('UPDATE camps SET state = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(st), c.id, c.version),
      ]);
    }
    if (!res[res.length - 1].meta.changes) continue;
    await tally(db, m.player_id, unitValue(b.groupsLost[0].units) / WAR.campKillPts,
      { camps: b.attWins ? 1 : 0, lost: countUnits(b.attLost), killed: countUnits(b.groupsLost[0].units) });
    if (b.attWins) await campGoneTurnBack(db, c, t, attacker ? attacker.name : null);
    const name = campName(c);
    const replay = !override && attacker && !attacker.bot ? await saveReplay(db, {
      v: 1, kind: 'camp', title: name, attP: m.player_id, level: c.level, campSeed: 50000 + c.id,
      att: m.units, defGroups: groups.map((g) => ({ key: g.key, units: g.units })), smithyA: smithy, techA: tech || null, dir: marchDir(m), civA, heal: [heal, 0],
      view: { seed: 50000 + c.id, camp: true },
      side: { att: { name: attacker.name, color: attacker.color || '#2e6fb5' }, def: { name: 'Rovers', color: '#7a1b12' } },
      fate: fateOf(b, groups), res: { attWins: b.attWins, attLost: b.attLost, defLost: b.groupsLost[0].units, loot, bounty: bounty || null, healed: b.healed || null },
    }, t, [m.player_id]) : null;
    const data = {
      type: 'battle', camp: true, attWins: b.attWins, A: b.A, D: b.D,
      attacker: { name: attacker ? attacker.name : '?', town: attacker ? attacker.town : '?' },
      defender: { name: 'Rovers', town: name },
      attUnits: m.units, attLost: b.attLost, defUnits: groups[0].units, defLost: b.groupsLost[0].units, loot, bounty,
      wallDamage: 0, monumentDamage: 0, supporters: [], live: !!(override && override.live), replay,
      ...(b.healed ? { healed: b.healed } : {}), ...(paper ? { paper } : {}),
      // hoe oud en hoe gegroeid het kamp was, en waar de volgende rovers opdoken
      rovers: { ...roverInfo(cn.grow), spawn },
    };
    await addReport(db, m.player_id, t, 'attack', b.attWins ? `${name} verslagen` : `Nederlaag bij ${name}`, data);
    await awardBattle(db, world, { att: m.player_id }, data, [!attacker || !!attacker.bot, true], t);
    return { attWins: b.attWins, attLeft: b.attLeft, attLost: b.attLost, defLost: b.groupsLost[0].units, loot, bounty, healed: b.healed || null, replay, paper };
  }
  return null;
}

async function scoutCamp(db, world, m, t) {
  const c = await loadCamp(db, world, m.target_id, t);
  if (!c) {
    await sendBack(db, m, m.units, {}, t);
    await campGoneReport(db, m.player_id, t, null, 'scout', null, false);
    return;
  }
  // rovers hebben geen spionnenvangers: dit lukt altijd
  const name = campName(c); const n = m.units.scout || 0;
  await sendBack(db, m, { scout: n }, {}, t);
  await addReport(db, m.player_id, t, 'scout', `Verkenning van ${name}`, {
    type: 'scout', success: true, target: name, sent: n, left: n, units: c.now.units, res: floorRes(c.now.res), rovers: { ...roverInfo(c.now.grow), healAt: c.now.healAt },
  });
}

// een worp met één dobbelsteen: echt toeval (1 tot 6, allemaal even waarschijnlijk). In de tests een vaste reeks (setDice).
let roll = () => { const b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0] >= 252); return 1 + (b[0] % 6); };
const realRoll = roll;
export function setDice(f) { roll = f || realRoll; }

// Een verkenning komt aan bij een stad (docs/verkennen.md): de verkenners dobbelen één tegen één tegen de spionnenvangers die de verdediger
// thuis heeft (spyDuel). Slagen ze, dan zijn al die vangers dood en krijgt de aanvaller een rapport met een foto van de stad; anders keert niemand
// terug. De verdediger weet niets van een verkenning die onderweg is, en hoort achteraf enkel iets als hij vangers had: betrapt = met de naam van de
// aanvaller, gelukt = zonder naam. De stad, de mars en de rapporten gaan in één opdracht (atomic.js).
async function scoutTown(db, world, m, t) {
  const def = await db.prepare(
    `SELECT t.id, t.name, t.x, t.y, t.player_id, p.team_id, tm.color, a.name AS aname, a.team_id AS ateam, (SELECT json_group_array(json(units)) FROM support WHERE host_town = t.id) AS sup
     FROM towns t JOIN players p ON p.id = t.player_id LEFT JOIN teams tm ON tm.id = p.team_id LEFT JOIN players a ON a.id = ? WHERE t.id = ?`,
  ).bind(m.player_id, m.target_id).first();
  if (!def) { await sendBack(db, m, m.units, {}, t); return; }
  const support = {};
  for (const u of JSON.parse(def.sup || '[]')) for (const k of Object.keys(u)) support[k] = (support[k] || 0) + u[k];
  const sent = m.units.scout || 0; const who = def.aname || '?';
  // Relikwieën verborgen: een geslaagde verkenning ziet of er een relikwie ligt; de clan onthoudt het (zoals bij een aanval)
  const relic = seasonRules(world).hiddenRelics ? !!(await relicsAt(db, world, def, t)) : undefined;
  let out;
  try {
    out = await mutateTown(db, world, def.id, t, (s) => {
      const had = s.units.catcher || 0;
      const r = spyDuel(sent, had, roll);
      if (r.guards) s.units.catcher = r.guards; else delete s.units.catcher;
      return { ...r, had };
    }, (r, { state: s }) => {
      const levels = {};
      if (r.success) for (const b of s.buildings) if (b.level > 0) levels[b.type] = Math.max(levels[b.type] || 0, b.level);
      const base = { type: 'scout', v: 2, success: r.success, target: def.name, sent, left: r.left };
      const lost = r.had - r.guards;
      return {
        need: marchThere(m),
        after: [
          backRow(m, { scout: r.left }, {}, t),
          reportRow(m.player_id, t, 'scout', r.success ? `Verkenning van ${def.name}` : `Geen verkenner keerde terug van ${def.name}`, r.success ? {
            ...base, slain: lost, civ: s.civ || null, units: s.units, support, res: floorRes(s.res), levels, villagers: totalVillagers(s), protect: protectAmount(s),
            ...(relic !== undefined ? { relic } : {}), ...(eliteOf(s.tech) ? { elite: s.tech.elite } : {}), photo: photoState(s, def.id, def.color),
          } : base),
          !r.had ? null : reportRow(def.player_id, t, 'scout', r.success
            ? `Je ${r.had === 1 ? '' : `${r.had} `}${catcherWord(s.civ, r.had)} werd${r.had === 1 ? '' : 'en'} dood gevonden`
            : `Je ${catcherWord(s.civ, r.had)} ving${r.had === 1 ? '' : 'en'} ${sent === 1 ? 'een verkenner' : `${sent} verkenners`} van ${who}`,
          { type: 'scouted', v: 2, success: r.success, civ: s.civ || null, lost, left: r.guards, town: def.name, ...(r.success ? {} : { attacker: who, sent }) }),
        ],
      };
    });
  } catch (e) { if (e instanceof GoneError) return; throw e; } // (een ander verzoek deed deze verkenning al)
  if (!out.result.success) return;
  const team = def.ateam || m.team_id;
  if (relic !== undefined && team && def.team_id !== team) await noteRelicIntel(db, team, def.id, relic, m.player_id, t);
  // titel De Meesterspion: enkel bij een echte speler van een andere clan
  await db.prepare("UPDATE players SET stats = json_set(stats, '$.spied', IFNULL(json_extract(stats, '$.spied'), 0) + 1) WHERE id = ? AND EXISTS (SELECT 1 FROM players o WHERE o.id = ? AND o.bot = 0 AND o.team_id != players.team_id)").bind(m.player_id, def.player_id).run();
  await pruneReports(db, m.player_id, t);
}

// ---------- hulpfuncties voor handlers ----------

// troepen die onderweg of bij bondgenoten zijn: bevolking en edelmannen
export async function awayInfo(db, playerId) {
  let p = 0; let nobles = 0;
  const ms = (await db.prepare(`SELECT units FROM marches WHERE player_id = ?`).bind(playerId).all()).results;
  const ss = (await db.prepare(`SELECT units FROM support WHERE player_id = ?`).bind(playerId).all()).results;
  const hs = (await db.prepare('SELECT units FROM hill_troops WHERE player_id = ? UNION ALL SELECT units FROM quest_troops WHERE player_id = ?').bind(playerId, playerId).all()).results;
  for (const row of [...ms, ...ss, ...hs]) {
    const u = JSON.parse(row.units);
    for (const k of Object.keys(u)) if (UNITS[k]) p += UNITS[k].pop * (u[k] || 0);
    nobles += u.noble || 0;
  }
  return { pop: p, nobles };
}

export async function awayPop(db, playerId) {
  return (await awayInfo(db, playerId)).pop;
}

// bevolking buiten de stad voor meerdere spelers tegelijk (Team-venster): één query voor de hele clan
export async function awayPops(db, ids) {
  const out = {};
  for (const id of ids) out[id] = 0;
  if (!ids.length) return out;
  const q = ids.map(() => '?').join(',');
  const rows = (await db.prepare(`SELECT player_id, units FROM marches WHERE player_id IN (${q})
    UNION ALL SELECT player_id, units FROM support WHERE player_id IN (${q})
    UNION ALL SELECT player_id, units FROM hill_troops WHERE player_id IN (${q})
    UNION ALL SELECT player_id, units FROM quest_troops WHERE player_id IN (${q})`).bind(...ids, ...ids, ...ids, ...ids).all()).results;
  for (const row of rows) {
    const u = JSON.parse(row.units);
    for (const k of Object.keys(u)) if (UNITS[k]) out[row.player_id] = (out[row.player_id] || 0) + UNITS[k].pop * (u[k] || 0);
  }
  return out;
}

// een nieuw roverskamp (bij het maken van een wereld)
export function freshCampState(now) {
  return { born: now };
}


// ---------- veldslagen die je zelf kan besturen ----------

// 'online' = een verzoek in de laatste 150 s. players.last_seen wordt hooguit elke minuut bijgewerkt en de browser peilt
// om de 20 s: zo kan de bewaarde tijd tot ±80 s oud zijn bij iemand die gewoon kijkt. Met 90 s (vroeger) volstond één
// trage of mislukte peiling om iemand die het spel open had als afwezig te zien: zijn slag werd dan zonder vragen
// automatisch uitgerekend.
const ONLINE_MS = 150000;
export const isOnline = (row, now) => !!row && row.last_seen > now - ONLINE_MS;
// een leger dat al langer dan dit aankwam (pas laat verwerkt), vecht meteen automatisch: geen keuze meer
const LATE_MS = 90000;

// Aanval komt aan: wil iemand die online is de slag zelf besturen, dan komt er een live slag, en die begint meteen. De keuze viel
// al: bij het vertrek of in de laatste minuten (COMMAND.choiceMs: melding, venster en aftelbalk). false = meteen automatisch.
async function maybeOfferBattle(db, world, m, now, questTitle = null) {
  const att = await db.prepare('SELECT last_seen FROM players WHERE id = ?').bind(m.player_id).first();
  let defPlayer = null; let defOn = false; let title = 'Roverskamp';
  if (m.target_kind === 'town') {
    const d = await db.prepare('SELECT t.name, p.id, p.last_seen FROM towns t JOIN players p ON p.id = t.player_id WHERE t.id = ?').bind(m.target_id).first();
    if (!d) return false;
    defPlayer = d.id; defOn = isOnline(d, now); title = d.name;
  } else if (m.target_kind === 'hill') {
    const h = await loadHill(db, m.target_id);
    if (!h || h.status !== 'active') return false;
    title = h.name;
    if (h.holder_player) {
      const d = await db.prepare('SELECT id, last_seen FROM players WHERE id = ?').bind(h.holder_player).first();
      if (d) { defPlayer = d.id; defOn = isOnline(d, now); }
    }
  } else if (m.target_kind === 'quest' || m.target_kind === 'xmas') title = questTitle; // de Koninklijke Karavaan, de schuilplaats
  else {
    const c = await loadCamp(db, world, m.target_id, now);
    if (!c) return false; // het kamp is er niet meer: meteen afhandelen (het leger keert terug)
    title = campName(c);
  }
  if (now - m.arrive_at > LATE_MS) return false; // al lang aangekomen: gewoon automatisch
  const pre = preChoice(isOnline(att, now), m.pref_mode, defOn, m.target_kind === 'hill' ? kingPick(m.def_mode, defPlayer) : m.def_mode);
  if (!pre) return false;
  // De slag begint nu (choose_until = nu). Het slagveld bouwt de peiling van wie zelf bestuurt op (de browser opent de slag, zie
  // tickBattle), niet dit verzoek.
  await db.prepare(
    `INSERT INTO battles (march_id, att_player, def_player, target_kind, target_id, title, status, choose_until, att_mode, def_mode, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'choose', ?, ?, ?, ?, ?)`,
  ).bind(m.id, m.player_id, defPlayer, m.target_kind === 'quest' ? 'convoy' : m.target_kind, m.target_id, title, now, pre.att, pre.def, now, now).run();
  // het leger staat op het slagveld; lukt het afronden nooit, dan neemt processDue het later over
  await db.prepare("UPDATE marches SET status = 'battle', lock_until = ? WHERE id = ?")
    .bind(now + FB.deployMs + FB.maxMs + 600000, m.id).run();
  return true;
}

// ---------- open veldslag: een aanval onderweg tegemoet gaan ----------
// De verdediger stuurt troepen uit (kind 'intercept', target_kind 'march', target_id = de aanval) die het aanvallende leger
// onderweg ontmoeten (interceptPlan in battle.js: to_x/to_y = de plek, arrive_at = het moment). Daar volgt een slag in open
// veld, zonder muren of torens: live als iemand online is (battles.target_kind = 'field', march_id = de aanval, target_id =
// de onderschepping), anders automatisch (fieldClash). Wint de aanvaller, dan trekt hij met wat overblijft verder naar de
// stad (marches.fought = 1: hij mag nog terugkeren, /march/turnback); verliest hij, dan keren zijn overlevenden naar huis.
// De overlevenden van de verdediger gaan altijd terug naar hun stad (met de krijgsbuit als ze wonnen).
export const fieldSeed = (interceptId) => INTERCEPT.seed + (interceptId % 9000);
const routeFrac = (A, p) => {
  const L = Math.hypot(A.to_x - A.from_x, A.to_y - A.from_y) || 1;
  return Math.min(1, Math.max(0, Math.hypot(p.x - A.from_x, p.y - A.from_y) / L));
};

async function interceptArrive(db, world, I, now) {
  const t = I.arrive_at;
  const A = await db.prepare("SELECT * FROM marches WHERE id = ? AND kind = 'attack' AND status IN ('out', 'battle')").bind(I.target_id).first();
  // het leger is er niet meer (teruggekeerd, al aangekomen): de troepen keren om
  if (!A || A.target_kind !== 'town' || A.target_id !== I.from_town || A.arrive_at <= t) { await sendBack(db, I, I.units, {}, t); return; }
  A.units = JSON.parse(A.units); A.res = JSON.parse(A.res);
  if (I.status === 'out' && await maybeOfferField(db, world, A, I, now)) return;
  // vangnet: een open slag die nooit afgerond werd, wordt alsnog automatisch uitgerekend
  if (I.status === 'battle') {
    await db.prepare("UPDATE battles SET status = 'done', version = version + 1, updated_at = ? WHERE target_kind = 'field' AND target_id = ? AND status != 'done'").bind(now, I.id).run();
  }
  await fieldClash(db, world, A, I, t);
}

// wil iemand die online is zelf besturen, dan begint er meteen een live slag (zoals bij een aanval op een stad)
async function maybeOfferField(db, world, A, I, now) {
  if (now - I.arrive_at > LATE_MS) return false; // al lang voorbij: gewoon automatisch
  const att = await db.prepare('SELECT last_seen FROM players WHERE id = ?').bind(A.player_id).first();
  const def = await db.prepare('SELECT t.name, p.last_seen FROM towns t JOIN players p ON p.id = t.player_id WHERE t.id = ?').bind(I.from_town).first();
  if (!def || (!isOnline(att, now) && !isOnline(def, now))) return false;
  // vooraf gekozen (de aanvaller voor zijn aanval, de verdediger toen hij het leger tegemoet ging)
  const pre = preChoice(isOnline(att, now), A.pref_mode, isOnline(def, now), I.pref_mode);
  if (!pre) return false;
  await db.prepare(
    `INSERT INTO battles (march_id, att_player, def_player, target_kind, target_id, title, status, choose_until, att_mode, def_mode, created_at, updated_at)
     VALUES (?, ?, ?, 'field', ?, ?, 'choose', ?, ?, ?, ?, ?)`,
  ).bind(A.id, A.player_id, I.player_id, I.id, `Open veld bij ${def.name}`, now, pre.att, pre.def, now, now).run();
  // beide legers staan op het slagveld; lukt het afronden nooit, dan neemt processDue het later over
  await db.prepare("UPDATE marches SET status = 'battle', lock_until = ? WHERE id IN (?, ?)")
    .bind(now + FB.deployMs + FB.maxMs + 600000, A.id, I.id).run();
  return true;
}

// de onderschepping die bij een open slag hoort (enkel zolang ze daar nog staat)
async function loadIntercept(db, id) {
  const I = await db.prepare("SELECT * FROM marches WHERE id = ? AND kind = 'intercept' AND status = 'battle'").bind(id).first();
  if (!I) return null;
  I.units = JSON.parse(I.units); I.res = JSON.parse(I.res);
  return I;
}

// Wat de troepen die een leger tegemoet gingen erover kunnen vertellen (rapport van de verdediger): wie wint, keek rustig
// ('full'); wie verloor maar nog naar huis kon (gevlucht of teruggetrokken), zag het maar vluchtig ('partial'); van wie
// niemand terugkeerde, weet je niets ('none': geen leger in het rapport en geen replay).
export const fieldIntel = (attWins, defLeft) => (countUnits(defLeft) <= 0 ? 'none' : attWins ? 'partial' : 'full');
// een vluchtige blik: de grootste soorten ongeveer (per 5), wat minder talrijk was met '?', kleine groepjes niet gezien
export function glimpse(units) {
  const total = countUnits(units);
  const out = {};
  const kinds = Object.keys(units || {}).filter((k) => units[k] > 0).sort((a, b) => units[b] - units[a] || (a < b ? -1 : 1));
  kinds.forEach((k, i) => {
    const share = units[k] / total;
    if (i === 0 || share >= 0.25) out[k] = Math.max(5, Math.round(units[k] / 5) * 5);
    else if (share >= 0.08) out[k] = '?';
  });
  return out;
}

// De slag in open veld uitrekenen (of de uitslag van een live slag verwerken: override) en beide legers verder sturen.
async function fieldClash(db, world, A, I, t, override = null) {
  const { attacker, smithy, tech, heal, civ: civA, road } = await participants(db, A, t);
  const dt = await db.prepare(
    'SELECT t.id, t.name, t.state, p.id AS pid, p.name AS pname, p.bot, tm.color FROM towns t JOIN players p ON p.id = t.player_id LEFT JOIN teams tm ON tm.id = p.team_id WHERE t.id = ?',
  ).bind(I.from_town).first();
  const ds = dt ? settleWar(JSON.parse(dt.state), t) : null;
  const smithyD = ds ? bLevel(ds, 'smithy') : 0; const techD = (ds && ds.tech) || null;
  const groups = [{ key: 'field', units: { ...I.units } }];
  const ctx = { attSmithy: smithy, defSmithy: smithyD, attTech: tech, defTech: techD, edge: rivalEdge(civA, ds && ds.civ) };
  const care = [heal, ds ? healPer(bLevel(ds, 'cathedral'), ds.tech) : 0];
  const b = tendWounded(override ? override.build(groups, ctx) : resolveBattle({ ...ctx, attUnits: A.units, groups }), care);
  const paper = onPaper(override, ctx, care);
  const attLeft = b.attLeft; const defLeft = b.groupsLeft[0].units; const defLost = b.groupsLost[0].units;
  const from = { x: A.from_x, y: A.from_y }; const to = { x: A.to_x, y: A.to_y };
  const fm = routeFrac(A, { x: I.to_x, y: I.to_y });
  const go = b.attWins && countUnits(attLeft) > 0;
  const bounty = go ? bountyOf(defLost) : bountyOf(b.attLost);
  let arriveAt = null; let move = goneRow(A.id);
  if (go) {
    // verder naar de stad, met het tempo van wie overbleef (zonder rammen of katapulten soms sneller)
    const total = travelMs(world, from, to, slowestSpeed(attLeft, tech) * road);
    arriveAt = t + Math.max(10000, Math.round(total * (1 - fm)));
    move = { sql: "UPDATE marches SET status = 'out', units = ?, res = ?, depart_at = ?, arrive_at = ?, lock_until = 0, notified = 0, fought = 1 WHERE id = ? AND",
      args: [JSON.stringify(attLeft), JSON.stringify(plusRes(A.res || {}, bounty)), arriveAt - total, arriveAt, A.id] };
  } else if (countUnits(attLeft) > 0) {
    // terug naar huis vanaf het slagveld (de lijn op de kaart blijft dezelfde)
    const total = travelMs(world, from, to, slowestSpeed(attLeft, tech) * road);
    move = { sql: "UPDATE marches SET status = 'back', units = ?, depart_at = ?, arrive_at = ?, lock_until = 0, fought = 1 WHERE id = ? AND",
      args: [JSON.stringify(attLeft), t - Math.round((1 - fm) * total), t + Math.max(1000, Math.round(fm * total)), A.id] };
  }
  await db.batch([guard(db, move), guard(db, backRow(I, defLeft, go ? {} : bounty, t))]); // beide legers in één opdracht

  await tally(db, A.player_id, unitValue(defLost) / WAR.killPts, { lost: countUnits(b.attLost), killed: countUnits(defLost), ...cmdTally(override, paper, 0, b.attWins, countUnits(b.attLost)) });
  await tally(db, I.player_id, unitValue(b.attLost) / WAR.killPts, { lost: countUnits(defLost), killed: countUnits(b.attLost), ...cmdTally(override, paper, 1, !b.attWins, countUnits(defLost)) });
  const attName = attacker ? attacker.name : '?';
  const town = dt ? dt.name : '?';
  const data = {
    type: 'field', civs: [civA, (ds && ds.civ) || null], attWins: !!b.attWins, live: !!(override && override.live),
    attacker: { name: attName, town: attacker ? attacker.town : '?' }, defender: { name: dt ? dt.pname : '?', town },
    attUnits: A.units, attLost: b.attLost, defUnits: I.units, defLost, bounty, cont: go ? { at: arriveAt, town } : null,
    ...(b.healed ? { healed: b.healed } : {}), ...(paper ? { paper } : {}),
  };
  // wie zich uit de live slag terugtrok (de andere kant krijgt er een melding van)
  const fled = override && override.retreat && !b.attWins ? 'att' : override && override.dretreat && b.attWins ? 'def' : null;
  if (fled) { data.fled = fled; tell(db, { type: 'retreat', march: A.id, live: true, by: fled, foe: dt ? dt.pname : '?' }); }
  // wat de verdediger te weten komt (enkel wie terugkeert, kan vertellen wat er gezien werd)
  const intel = fieldIntel(b.attWins, defLeft);
  // replay van een automatisch uitgerekende open slag (de verdediger enkel als zijn troepen het volledige leger zagen)
  const humans = [attacker && !attacker.bot ? A.player_id : 0, dt && !dt.bot && intel === 'full' ? I.player_id : 0];
  if (!override && humans.some((x) => x)) {
    const seed = fieldSeed(I.id);
    data.replay = await saveReplay(db, {
      v: 1, kind: 'field', title: `Open veld bij ${town}`, attP: A.player_id, att: A.units, defGroups: groups,
      smithyA: smithy, smithyD, techA: tech || null, techD, dir: marchDir(A), campSeed: seed, view: { seed, camp: true, field: true }, civA, civD: (ds && ds.civ) || null, edge: ctx.edge || null, heal: care,
      side: sides(attName, attacker && attacker.color, dt ? dt.pname : '?', dt && dt.color),
      fate: fateOf(b, groups), res: { attWins: !!b.attWins, attLost: b.attLost, defLost, loot: {}, bounty, healed: b.healed || null },
    }, t, humans);
  }
  await addReport(db, A.player_id, t, 'attack', fled === 'def' ? `Open veldslag bij ${town}: ${dt ? dt.pname : '?'} trok zich terug` : fled ? `Open veldslag bij ${town}: je trok je terug`
    : b.attWins ? `Open veldslag gewonnen bij ${town}` : `Open veldslag verloren bij ${town}`, data);
  const dData = intel === 'full' ? data : { ...data, intel, attUnits: intel === 'partial' ? glimpse(A.units) : null, attLost: null, healed: null, replay: null, ...(paper ? { paper: { ...paper, attLost: null } } : {}) };
  if (dt) await addReport(db, I.player_id, t, 'defense', fled === 'att' ? `Open veldslag: ${attName} trok zich terug` : fled ? `Open veldslag: je trok je terug voor ${attName}`
    : b.attWins ? `Open veldslag verloren tegen ${attName}` : `Open veldslag gewonnen tegen ${attName}`, dData);
  await awardBattle(db, world, { att: A.player_id, def: I.player_id }, data, [!attacker || !!attacker.bot, !dt || !!dt.bot], t);
  return { attWins: !!b.attWins, attLost: b.attLost, defLost, loot: {}, bounty, healed: b.healed || null, replay: data.replay || null, paper };
}

// Troepen terugroepen die nog onderweg zijn (aanval, verkenning, versterking, tegemoet gaan; ook na een open slag): ze keren om
// waar ze nu staan en zijn even lang terug onderweg als ze al stapten. Karavanen en schatting niet (die dragen geen troepen).
// Een leger dat al aankwam (ook als dat nog niet verwerkt is) of in een slag staat, kan niet meer terug.
export async function turnBack(db, world, playerId, id, now) {
  const A = await db.prepare("SELECT * FROM marches WHERE id = ? AND player_id = ? AND status = 'out'").bind(id, playerId).first();
  if (!A) throw new GameError('Dit leger is niet (meer) onderweg.');
  if (!RECALL_KINDS.includes(A.kind)) throw new GameError('Een karavaan kan je niet terugroepen.');
  if (A.arrive_at <= now) throw new GameError('Dit leger is al aangekomen.');
  const f = Math.min(1, Math.max(0, (now - A.depart_at) / Math.max(1, A.arrive_at - A.depart_at)));
  const total = A.arrive_at - A.depart_at;
  const back = now + Math.max(1000, Math.round(f * total));
  const r = await db.prepare("UPDATE marches SET status = 'back', depart_at = ?, arrive_at = ?, lock_until = 0, recalled = ? WHERE id = ? AND status = 'out' AND arrive_at > ?")
    .bind(now - Math.round((1 - f) * total), back, now, A.id, now).run();
  if (!r.meta.changes) throw new GameError('Dit leger is niet (meer) onderweg.');
  // een aanval op een speler die afgeblazen wordt: hij krijgt een rapport (zonder de troepen) en een melding op zijn gsm
  if (A.kind === 'attack' && A.target_kind === 'town') {
    const q = await db.prepare(
      `SELECT t.name AS town, t.player_id AS def, d.bot, a.name AS att, f.name AS from_town FROM towns t JOIN players d ON d.id = t.player_id
       JOIN players a ON a.id = ? LEFT JOIN towns f ON f.id = ? WHERE t.id = ?`,
    ).bind(A.player_id, A.from_town, A.target_id).first();
    if (q && !q.bot) await addReport(db, q.def, now, 'defense', `${q.att} trok zich terug: geen aanval op ${q.town}`, { type: 'retreat', attacker: q.att, from: q.from_town, town: q.town, fought: !!A.fought });
    tell(db, { type: 'retreat', march: A.id });
  }
  return { arriveAt: back };
}

// het leger dat op dit slagveld vecht (enkel zolang het daar nog staat)
async function loadMarch(db, id) {
  const m = await db.prepare("SELECT * FROM marches WHERE id = ? AND status = 'battle'").bind(id).first();
  if (!m) return null;
  m.units = JSON.parse(m.units); m.res = JSON.parse(m.res);
  return m;
}

export async function loadBattle(db, id) {
  const b = await db.prepare('SELECT * FROM battles WHERE id = ?').bind(id).first();
  if (!b) return null;
  b.state = b.state ? JSON.parse(b.state) : null;
  b.result = b.result ? JSON.parse(b.result) : null;
  return b;
}

export async function saveBattle(db, b, now) {
  const r = await db.prepare(
    'UPDATE battles SET status = ?, att_mode = ?, def_mode = ?, state = ?, result = ?, choose_until = COALESCE(?, choose_until), version = version + 1, updated_at = ? WHERE id = ? AND version = ?',
  ).bind(b.status, b.att_mode, b.def_mode, b.state ? JSON.stringify(b.state) : null, b.result ? JSON.stringify(b.result) : null, b.choose_until ?? null, now, b.id, b.version).run();
  if (!r.meta.changes) throw new GameError('Het slagveld veranderde net, probeer opnieuw.', 409);
  b.version++;
}

// Een live slagveld opbouwen is het zwaarste wat de server doet: ±4 ms, en samen 15-35 ms in een koude worker, dus in stappen (buildOn; de
// code draait er voor het eerst). Dat gebeurt dus enkel bij het opvragen van de slag zelf (/battle, tickBattle: wie zelf
// bestuurt, heeft het slagveld open; een afgebroken peiling probeert de browser vanzelf opnieuw), en pas START_GRACE later
// in de cron-worker als niemand de slag opende. Nooit meer in het verzoek van een andere speler of in een keuze-actie
// (/battle/mode): ging dat over de CPU-limiet, dan kreeg die speler 'De server is even overbelast' en bleef de slag hangen.
const START_GRACE = 20000;
const OVER_GRACE = 5000; // een besliste slag waar niemand meer naar kijkt (het spel ging net dicht): na 5 s toch de uitslag uitrekenen

// slagen die niemand opende, verlaten slagvelden en opruimen. Een vriendschappelijke slag die nog op een speler wacht
// (state.wait), krijgt FRIENDLY.staleMs: wie wacht, mag even naar een ander venster (bv. om zijn clanlid te roepen).
// me = 0: alle slagen (cron-worker); me = speler: enkel diens eigen slagen en geen live slagveld opbouwen (gewoon verzoek
// terwijl de cron-worker draait); -1: geen.
async function processBattles(db, world, now, me = 0) {
  const manualBefore = me ? -1 : now - START_GRACE;
  const due = (await db.prepare(
    `SELECT id FROM battles WHERE ((status = 'invite' AND choose_until <= ?)
     OR (status = 'choose' AND choose_until <= ? AND ((att_mode IS NOT 'manual' AND def_mode IS NOT 'manual') OR choose_until <= ?))
     OR (status = 'live' AND updated_at < ? AND (target_kind NOT IN ('friendly', 'valley') OR updated_at < ? OR json_extract(state, '$.wait') IS NULL))
     OR (status = 'live' AND updated_at < ? AND json_extract(state, '$.over') IS NOT NULL)
     OR (status = 'done' AND updated_at < ?)) AND (? = 0 OR att_player = ? OR def_player = ?) LIMIT 3`,
  ).bind(now, now, manualBefore, now - FB.staleMs, now - FRIENDLY.staleMs, now - OVER_GRACE, now - 15 * 60000, me, me, me).all()).results;
  for (const { id } of due) {
    if (db.ctx.count > 20) break;
    const b = await loadBattle(db, id);
    if (!b) continue;
    try {
      if (b.status === 'done') await db.prepare('DELETE FROM battles WHERE id = ?').bind(id).run();
      else if (b.status === 'choose') await startBattle(db, world, b, now, null, true);
      else if (b.status === 'invite') await expireFriendly(db, b, now); // vriendschappelijke uitdaging zonder antwoord
      else await finishBattle(db, world, b, now, !b.state || b.state.over == null); // (al beslist = een gewone uitslag)
    } catch (e) { console.error('battle', id, e && e.stack); }
  }
}

// Een kant die zelf bestuurt maar er bij het begin nog niet was (startBattle, by), staat onder de computer tot die speler de
// slag opent: dan neemt hij het bevel over (tijdens de opstelling mag hij zijn troepen nog plaatsen).
function takeCommand(b, role) {
  const side = role === 'att' ? 0 : 1; const st = b.state;
  if (!st || b.status !== 'live' || st.v !== FB.v || !st.ai || !st.ai[side] || (side ? b.def_mode : b.att_mode) !== 'manual') return;
  if (st.q.some((o) => o.s === side && o.o.take)) return;
  queueOrder(st, side, null, { take: true });
}

// keuzetijd voorbij of iedereen koos: live slagveld of meteen automatisch. by = de kant van de speler die de slag opent ('att' of
// 'def'; null = de cron-worker): wie zelf wil besturen maar er nog niet is, wordt zolang door de computer geleid (takeCommand).
// whole = het slagveld in één keer opbouwen (de cron-worker: daar peilt niemand).
async function startBattle(db, world, b, now, by = null, whole = false) {
  const town = !PREP_ONLY.includes(b.target_kind);
  if (town && b.att_mode !== 'manual' && b.def_mode !== 'manual') return autoBattle(db, world, b, now);
  if (!(b.state && b.state.prep)) {
    await gatherBattle(db, world, b, now, by);
    if (!whole && BUILD.load !== Infinity) return;
  }
  if (b.status === 'choose' && b.state && b.state.prep) await buildOn(db, b, now, whole);
}

// Het slagveld opbouwen gaat in stappen (buildStep in fieldbattle.js). Eerst verzamelt één verzoek de legers en de stad (gatherBattle → prepBattle:
// de slag blijft op 'choose' staan, state = { prep }), daarna doet elke peiling er een paar (buildOn), tot de slag 'live' is. Cloudflare telt de
// rekentijd per verzoek: in één keer kostte dit een pas gestarte server 17 ms (kamp) tot 35 ms (stad), nu nergens meer dan ±10 (gevraagd 30/12).
// De browser vraagt intussen snel door en toont hoe ver het staat (publicBattle: prep in %).
const PREP_ONLY = ['practice', 'raid', 'friendly', 'valley'];
export async function prepBattle(db, b, now, o, meta, by) {
  b.status = 'choose';
  b.state = { ...(b.state && b.state.acc ? { acc: b.state.acc } : {}), prep: { p: buildStart(o), meta, by } }; // (acc: zie answerFriendly)
  await saveBattle(db, b, now);
}
async function buildOn(db, b, now, whole) {
  const { p, meta, by } = b.state.prep;
  let load = 0; let done = false;
  while (!done && (whole || load < BUILD.load)) { load += buildCost(p); done = buildStep(p); }
  if (done) {
    const st = p.st; st.t0 = now; st.t = now; st.meta = meta; // de opstelling begint nu pas
    // wie bestuurt er? (de speler kan tijdens het opbouwen nog van gedacht veranderd zijn). by: enkel wie de slag opende, zit er al (takeCommand)
    const ai = (mode, side) => mode !== 'manual' || (by !== undefined && by !== side);
    st.ai = [ai(b.att_mode, 'att'), ai(b.def_mode, 'def')]; st.ready = [...st.ai];
    b.status = 'live'; b.state = st;
  }
  await saveBattle(db, b, now);
}

async function gatherBattle(db, world, b, now, by) {
  // oefenslag, overval en vriendschappelijke slag: de speler koos al (de knop maakte de slag met status 'choose')
  if (b.target_kind === 'practice') return buildPractice(db, world, b, now);
  if (b.target_kind === 'raid') return buildRaid(db, world, b, now);
  if (b.target_kind === 'friendly') return buildFriendly(db, world, b, now);
  if (b.target_kind === 'valley') return buildValley(db, world, b, now); // de Slag om de Vallei (clanuitdagingen)
  const m = await loadMarch(db, b.march_id);
  if (!m) { await db.prepare('DELETE FROM battles WHERE id = ?').bind(b.id).run(); return; }
  const att = await db.prepare('SELECT t.state FROM towns t WHERE t.id = ?').bind(m.from_town).first();
  const attS = att ? settleWar(JSON.parse(att.state), now) : null;
  const smithyA = attS ? bLevel(attS, 'smithy') : 0;
  const techA = (attS && attS.tech) || null;
  const civA = (attS && attS.civ) || null;
  let setup;
  if (b.target_kind === 'town') {
    const town = await loadTown(db, b.target_id);
    if (!town) return autoBattle(db, world, b, now);
    ensureTerritory(town.state, town.id);
    advance(town.state, now, world.speed);
    const s = town.state;
    const sup = (await db.prepare('SELECT id, units FROM support WHERE host_town = ? AND player_id != ?').bind(b.target_id, m.player_id).all()).results;
    const defGroups = [{ key: 'home', units: soldiers(s.units) }, ...sup.map((r) => ({ key: r.id, units: JSON.parse(r.units) }))];
    setup = {
      kind: 'town', att: m.units, defGroups, smithyA, smithyD: bLevel(s, 'smithy'), town: s, townId: town.id, techA, techD: s.tech || null, civA, edge: rivalEdge(civA, s.civ),
      style: { civ: s.civ, age: bLevel(s, 'tc') },
      // de stad zoals ze getekend wordt (enkel wat de browser nodig heeft)
      view: {
        seed: town.id, civ: s.civ || null,
        buildings: s.buildings.filter((q) => !q.rp).map((x) => ({ id: x.id, type: x.type, x: x.x, y: x.y, level: x.level, ...(x.r ? { r: x.r } : {}) })),
        walls: s.walls || [], gates: s.gates || [], cl: (s.terr && s.terr.cl) || [], lots: (s.terr && s.terr.lots) || [],
      },
    };
  } else if (b.target_kind === 'hill') {
    const h = await loadHill(db, b.target_id);
    if (!h || h.status !== 'active') return autoBattle(db, world, b, now);
    const s = hillTown(h);
    const defGroups = (await hillGroups(db, h, now)).map((g) => ({ key: g.key, units: { ...g.units } }));
    // het onderzoek van de heuvelstad is voor iedereen hetzelfde (alles), maar de elite-upgrade is die van de koning die verdedigt
    const king = h.holder_player ? await db.prepare("SELECT json_extract(state, '$.tech.elite') AS elite FROM towns WHERE player_id = ?").bind(h.holder_player).first() : null;
    setup = {
      kind: 'town', att: m.units, defGroups, smithyA, smithyD: 5, town: s, townId: hillSeed(h), techA, techD: king && king.elite ? { ...HILL_TECH, elite: king.elite } : HILL_TECH, civA, civD: h.civ || null,
      style: { civ: h.civ, age: 5 }, view: hillView(h),
    };
  } else if (b.target_kind === 'field') {
    const I = await loadIntercept(db, b.target_id);
    if (!I) return autoBattle(db, world, b, now);
    const dt = await db.prepare('SELECT state FROM towns WHERE id = ?').bind(I.from_town).first();
    const ds = dt ? settleWar(JSON.parse(dt.state), now) : null;
    const seed = fieldSeed(I.id);
    setup = {
      kind: 'field', att: m.units, defGroups: [{ key: 'field', units: { ...I.units } }], smithyA, smithyD: ds ? bLevel(ds, 'smithy') : 0,
      techA, techD: (ds && ds.tech) || null, edge: rivalEdge(civA, ds && ds.civ), campSeed: seed, view: { seed, camp: true, field: true }, civA, civD: (ds && ds.civ) || null,
    };
  } else if (b.target_kind === 'xmas') {
    const g = await xmasGuards(db, b.target_id);
    if (!g) return autoBattle(db, world, b, now);
    const seed = xmasSeed(g.id);
    setup = { kind: 'field', even: 2, att: m.units, defGroups: [{ key: 'guard', units: { ...g.units } }], smithyA, techA, civA, campSeed: seed, view: { seed, camp: true, field: true } };
  } else if (b.target_kind === 'convoy') {
    const g = await convoyGuards(db, b.target_id);
    if (!g) return autoBattle(db, world, b, now);
    const seed = questSeed(g.q);
    setup = { kind: 'field', even: 2, att: m.units, defGroups: [{ key: 'guard', units: { ...g.units } }], smithyA, techA, civA, campSeed: seed, view: { seed, camp: true, field: true } };
  } else {
    const c = await loadCamp(db, world, b.target_id, now);
    if (!c) return autoBattle(db, world, b, now);
    setup = { kind: 'camp', att: m.units, defGroups: [{ key: 'camp', units: { ...c.now.units } }], smithyA, techA, civA, level: c.level, campSeed: 50000 + c.id, view: { seed: 50000 + c.id, camp: true } };
  }
  // de aanvaller komt uit de richting van zijn eigen stad
  const dir = { x: (m.from_x ?? m.to_x) - m.to_x, y: (m.from_y ?? m.to_y) - m.to_y };
  // namen en kleuren voor het slagveld in de browser
  const side = (pid) => (pid ? db.prepare('SELECT p.name, tm.color FROM players p LEFT JOIN teams tm ON tm.id = p.team_id WHERE p.id = ?').bind(pid).first() : null);
  const pa = await side(b.att_player); const pd = await side(b.def_player);
  const nobody = b.target_kind === 'hill' ? ['De Wachters', '#4a4a4a'] : b.target_kind === 'convoy' ? [GUARD.name, GUARD.color] : b.target_kind === 'xmas' ? [GANG.name, GANG.color] : ['Rovers', '#7a1b12'];
  const sd = sides(pa ? pa.name : '?', pa && pa.color, pd ? pd.name : nobody[0], pd ? pd.color || '#c0392b' : nobody[1]);
  const { style, level, view, ...o } = setup;
  await prepBattle(db, b, now, { ...o, dir, now }, {
    attInit: m.units, defInit: Object.fromEntries(setup.defGroups.map((g) => [g.key, g.units])), style: style || null, level: level || 0, view, att: sd.att, def: sd.def,
  }, by);
}

// een kleur die duidelijk verschilt van c (de computer in een oefenslag, of een verrader uit dezelfde clan)
const rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const v = m ? parseInt(m[1], 16) : 0; return [v >> 16, (v >> 8) & 255, v & 255]; };
export function contrastColor(c) {
  const me3 = rgb(c);
  return ['#2e6fb5', '#c0392b', '#d4a017', '#7d3c98', '#1e8449'].map((x) => ({ x, d: rgb(x).reduce((a, v, i) => a + (v - me3[i]) ** 2, 0) })).sort((a, b) => b.d - a.d)[0].x;
}

// namen en kleuren van beide kanten op het slagveld; zelfde clan (verraad): de aanvaller krijgt een andere kleur
export function sides(attName, attColor, defName, defColor) {
  const a = attColor || '#2e6fb5'; const d = defColor || '#c0392b';
  return { att: { name: attName, color: a.toLowerCase() === d.toLowerCase() ? contrastColor(d) : a }, def: { name: defName, color: d } };
}

// ---------- oefenslag: meteen een slag van 30 tegen 30 tegen de computer, zonder gevolgen ----------
// (met 2 priesters per kant en 2 rammen en 2 katapulten bij de aanvaller, zodat je kan zien wat ze doen en ze los van
// elkaar kan sturen)
export const PRACTICE = {
  att: { sword: 10, spear: 2, archer: 7, knight: 5, ram: 2, catapult: 2, priest: 2 }, // met het thuisvoordeel (FB.home): de computer wint als aanvaller ±6 op de 10 keer
  def: { spear: 10, sword: 4, archer: 10, rider: 4, priest: 2 },
};

// een ommuurd oefendorp (stenen muur, vier poorten, twee wachttorens)
function practiceTown(now, civ) {
  const s = newTownState(now, civ);
  s.buildings[0].level = 3;
  s.buildings.find((x) => x.type === 'wall').level = 3;
  let id = 10;
  for (const [type, x, y, level] of [['house', 1, 2, 2], ['house', 2, 2, 2], ['house', 9, 2, 2], ['barracks', 2, 8, 2], ['range', 9, 8, 1],
    ['farm', 8, 10, 1], ['farm', 9, 10, 1], ['market', 3, 4, 1], ['tower', 0, 0, 2], ['tower', 11, 11, 2], ['smithy', 8, 4, 1]]) s.buildings.push({ id: id++, type, x, y, level });
  s.walls = []; s.gates = [];
  const gate = (i, j) => ((i === 5 || i === 6) && (j === -1 || j === 12)) || ((j === 5 || j === 6) && (i === -1 || i === 12)); // poorten van 2 tegels
  for (let i = -1; i <= 12; i++) for (const j of [-1, 12]) (gate(i, j) ? s.gates : s.walls).push(tileIndex(i, j));
  for (let j = 0; j <= 11; j++) for (const i of [-1, 12]) (gate(i, j) ? s.gates : s.walls).push(tileIndex(i, j));
  return s;
}

// De knop maakt enkel de slag (status 'choose', keuzetijd = nu); het slagveld bouwt haar eerste peiling op (/battle,
// tickBattle → startBattle → buildPractice), net als bij een echte aanval (zie START_GRACE). Zo kost een verzoek dat over de
// CPU-limiet gaat nooit de knop zelf, en de browser probeert een afgebroken peiling vanzelf opnieuw.
export async function startPractice(db, world, player, role, now) {
  if (role !== 'att' && role !== 'def') throw new GameError('Kies aanvallen of verdedigen.');
  const busy = await db.prepare("SELECT id FROM battles WHERE (att_player = ? OR def_player = ?) AND status IN ('choose', 'live') LIMIT 1").bind(player.id, player.id).first();
  if (busy) throw new GameError('Je zit al in een slag. Rond die eerst af.');
  const me = await db.prepare('SELECT id, name FROM towns WHERE player_id = ?').bind(player.id).first();
  if (!me) throw new GameError('Je hebt nog geen stad.');
  const ins = await db.prepare(
    `INSERT INTO battles (march_id, att_player, def_player, target_kind, target_id, title, status, choose_until, att_mode, def_mode, created_at, updated_at)
     VALUES (0, ?, ?, 'practice', 0, ?, 'choose', ?, ?, ?, ?, ?)`,
  ).bind(role === 'att' ? player.id : 0, role === 'def' ? player.id : null, role === 'att' ? 'Oefendorp' : `${me.name} (oefenslag)`, now,
    role === 'att' ? 'manual' : 'auto', role === 'def' ? 'manual' : 'auto', now, now).run();
  return publicBattle(await loadBattle(db, ins.meta.last_row_id), role);
}

// het slagveld van een oefenslag (de eerste peiling, of de cron-worker als niemand ze opent)
async function buildPractice(db, world, b, now) {
  const role = b.att_player ? 'att' : 'def';
  const me = await db.prepare(
    'SELECT t.id, t.name, p.name AS pname, tm.color FROM towns t JOIN players p ON p.id = t.player_id LEFT JOIN teams tm ON tm.id = p.team_id WHERE t.player_id = ?',
  ).bind(role === 'att' ? b.att_player : b.def_player).first();
  const t = me && await loadTown(db, me.id);
  if (!t) { await db.prepare('DELETE FROM battles WHERE id = ?').bind(b.id).run(); return; }
  const myColor = me.color || '#2e6fb5';
  // vanuit een (vaste maar telkens andere) richting: die van het moment dat de speler op de knop drukte
  const ang = ((b.created_at / 1000) % 360) * (Math.PI / 180);
  const dir = { x: Math.round(Math.cos(ang) * 1000) / 1000, y: Math.round(Math.sin(ang) * 1000) / 1000 };
  let town; let seed;
  ensureTerritory(t.state, t.id);
  advance(t.state, now, world.speed);
  const myTech = t.state.tech || null; const mySmithy = bLevel(t.state, 'smithy');
  const myCiv = t.state.civ || null;
  if (role === 'att') {
    const civ = CIV_IDS[(b.att_player + Math.floor(b.created_at / 60000)) % CIV_IDS.length];
    town = practiceTown(now, civ); seed = 70000 + b.att_player;
  } else {
    town = t.state; seed = t.id;
  }
  // je eigen onderzoek en smidse doen mee (zo zie je wat ze uithalen); de computer heeft er geen
  const o = {
    kind: 'town', att: PRACTICE.att, defGroups: [{ key: 'home', units: { ...PRACTICE.def } }], town, townId: seed, dir, now,
    techA: role === 'att' ? myTech : null, techD: role === 'def' ? myTech : null,
    smithyA: role === 'att' ? mySmithy : 0, smithyD: role === 'def' ? mySmithy : 0,
    civA: role === 'att' ? myCiv : null, civD: role === 'def' ? myCiv : town.civ,
  };
  // de computer krijgt een kleur die duidelijk verschilt van de jouwe
  const foe = { name: 'Computer', color: contrastColor(myColor) }; const mine = { name: me.pname, color: myColor };
  await prepBattle(db, b, now, o, {
    practice: true, attInit: PRACTICE.att, defInit: { home: PRACTICE.def }, style: { civ: town.civ, age: bLevel(town, 'tc') }, level: 0,
    view: {
      seed, civ: town.civ || null,
      buildings: town.buildings.filter((q) => !q.rp).map((x) => ({ id: x.id, type: x.type, x: x.x, y: x.y, level: x.level, ...(x.r ? { r: x.r } : {}) })),
      walls: town.walls || [], gates: town.gates || [], cl: (town.terr && town.terr.cl) || [], lots: (town.terr && town.terr.lots) || [],
    },
    att: role === 'att' ? mine : foe, def: role === 'def' ? mine : foe,
  });
}

// ---------- overval van de barbaren: de slag zelf spelen (binnen de 15 minuten dat ze naar je dorp trekken) ----------
export const townView = (s, seed) => ({
  seed, civ: s.civ || null,
  buildings: s.buildings.filter((q) => !q.rp).map((x) => ({ id: x.id, type: x.type, x: x.x, y: x.y, level: x.level, ...(x.r ? { r: x.r } : {}) })),
  walls: s.walls || [], gates: s.gates || [], cl: (s.terr && s.terr.cl) || [], lots: (s.terr && s.terr.lots) || [],
  ...(s.wallHp != null ? { wallHp: s.wallHp } : {}), // staat van de muur (minder levens per muurstuk)
});

// Zoals de oefenslag: de knop legt enkel de keuze vast (de slag met status 'choose' en raid.battle in de stad); het slagveld
// bouwt de eerste peiling op (buildRaid).
export async function startRaid(db, world, player, now) {
  const busy = await db.prepare("SELECT id FROM battles WHERE (att_player = ? OR def_player = ?) AND status IN ('choose', 'live') LIMIT 1").bind(player.id, player.id).first();
  const me = await db.prepare('SELECT id, name FROM towns WHERE player_id = ?').bind(player.id).first();
  if (!me) throw new GameError('Je hebt nog geen stad.');
  const town = await loadTown(db, me.id);
  ensureTerritory(town.state, town.id);
  advance(town.state, now, world.speed);
  const s = town.state;
  const raid = raidNow(s);
  if (!raid) throw new GameError('Er trekken geen barbaren naar je dorp.');
  if (raid.battle) {
    const b = await loadBattle(db, raid.battle);
    if (b && b.status !== 'done') return publicBattle(b, 'def');
    throw new GameError('Je verdedigde je dorp al.');
  }
  if (busy) throw new GameError('Je zit al in een slag. Rond die eerst af.');
  if (now >= raid.at) throw new GameError('De barbaren zijn er al: het gevecht liep automatisch.');
  if (!countUnits(soldiers(s.units))) throw new GameError('Je hebt geen soldaten thuis. Je muur, torens en dorpelingen verdedigen je dorp dan automatisch.');
  const ins = await db.prepare(
    `INSERT INTO battles (march_id, att_player, def_player, target_kind, target_id, title, status, choose_until, att_mode, def_mode, created_at, updated_at)
     VALUES (0, 0, ?, 'raid', ?, ?, 'choose', ?, 'auto', 'manual', ?, ?)`,
  ).bind(player.id, town.id, me.name, now, now, now).run();
  const id = ins.meta.last_row_id;
  // de overval wacht nu op de slag (geen automatisch gevecht meer, behalve als vangnet na WILD.raid.liveMs);
  // init = je soldaten thuis op het moment dat je koos: die vechten
  Object.assign(raid, { battle: id, bt: now, init: soldiers(s.units) });
  try {
    await saveTown(db, town);
  } catch (e) {
    await db.prepare('DELETE FROM battles WHERE id = ?').bind(id).run();
    if (e instanceof ConflictError) throw new GameError('Het is druk, probeer opnieuw.', 409);
    throw e;
  }
  return publicBattle(await loadBattle(db, id), 'def');
}

// het slagveld tegen de barbaren (de eerste peiling, of de cron-worker als niemand ze opent)
async function buildRaid(db, world, b, now) {
  const town = await loadTown(db, b.target_id);
  if (town) { ensureTerritory(town.state, town.id); advance(town.state, now, world.speed); }
  const s = town && town.state;
  const raid = s && raidNow(s);
  if (!raid || raid.battle !== b.id) {
    // al automatisch afgehandeld (vangnet) of de stad is weg
    b.status = 'done';
    b.result = { raid: true, auto: true, attWins: false, attLost: {}, defLost: {}, loot: {}, late: true };
    b.state = null;
    await saveBattle(db, b, now);
    return;
  }
  const pl = await db.prepare('SELECT p.name, tm.color FROM players p LEFT JOIN teams tm ON tm.id = p.team_id WHERE p.id = ?').bind(b.def_player).first();
  // de barbaren komen uit de richting van hun kamp
  const camp = territory(s.terr.seed).camp;
  const dir = camp ? { x: camp.x - (TC_POS.x + 1), y: camp.y - (TC_POS.y + 1) } : { x: -1, y: 0 };
  const att = { barbarian: raid.n };
  const home = soldiers(raid.init || s.units);
  await prepBattle(db, b, now, {
    kind: 'town', att, defGroups: [{ key: 'home', units: home }], town: s, townId: town.id, dir, now, techD: s.tech || null, smithyD: bLevel(s, 'smithy'),
  }, {
    raid: true, attInit: att, defInit: { home }, style: { civ: s.civ, age: bLevel(s, 'tc') }, level: 0, view: townView(s, town.id),
    att: { name: 'Barbaren', color: '#6b4a2b' }, def: { name: pl ? pl.name : '?', color: (pl && pl.color) || '#2e6fb5' },
  });
}

// einde van de slag tegen de barbaren: overlevenden thuis, buit van de barbaren, logboek (zoals het automatische gevecht)
async function finishRaid(db, world, b, state, now, abandoned) {
  const o = battleOutcome(state);
  let attWins = o.attWins; let attLeft = o.attLeft; let survived = (o.defLeft && o.defLeft.home) || {};
  const init = (state.meta.defInit && state.meta.defInit.home) || {};
  let loot = {}; let applied = false; let healed = null;
  await mutateTown(db, world, b.target_id, now, (s) => {
    attWins = o.attWins; attLeft = o.attLeft; survived = (o.defLeft && o.defLeft.home) || {}; healed = null; // (mutateTown kan opnieuw proberen)
    const raid = raidNow(s);
    applied = !!(raid && raid.battle === b.id);
    if (!applied) return; // al automatisch afgehandeld (vangnet)
    if (abandoned && state.over == null) {
      // niemand keek nog: de rest van de slag automatisch, met muur, torens, dorpelingen, smidse en onderzoek (zoals raidAuto)
      const rr = resolveBattle({ ...restCtx(raidDefense(s), state), attUnits: o.attLeft, groups: [{ key: 'home', units: (o.defLeft && o.defLeft.home) || {} }] });
      attWins = rr.attWins; attLeft = rr.attLeft; survived = rr.groupsLeft[0].units;
    }
    const before = soldiers(raid.init || init);
    survived = noblesAfter(survived, before, !attWins); // edelmannen wachtten buiten
    // hield het dorp stand, dan verzorgen je priesters een deel van je gewonden
    const hb = tendWounded({ attWins, groupsLeft: [{ key: 'home', units: survived }], groupsLost: [{ key: 'home', units: subtractUnits(before, survived) }] },
      [0, healPer(bLevel(s, 'cathedral'), s.tech)]);
    survived = hb.groupsLeft[0].units; healed = hb.healed || null;
    // overlevenden van de slag + wat er intussen bij kwam (getraind) of wegging (op pad gestuurd)
    const home = {};
    for (const k of new Set([...Object.keys(s.units), ...Object.keys(before)])) {
      const cur = s.units[k] || 0;
      home[k] = Math.max(0, Math.min(cur, (survived[k] || 0) + Math.max(0, cur - (before[k] || 0))));
    }
    loot = applyRaid(s, now, attWins, attLeft, home, healed);
  });
  b.status = 'done';
  b.result = {
    raid: true, auto: abandoned, attWins, attLost: subtractUnits(state.meta.attInit, attLeft), defLost: subtractUnits(init, survived),
    healed, loot, retreat: o.retreat, late: !applied,
  };
  b.state = state;
  await saveBattle(db, b, now);
}

// eerst de slag 'claimen' (met versiecontrole), zodat ze nooit twee keer uitgerekend wordt
async function claimBattle(db, b, now) {
  b.status = 'done';
  b.result = { pending: true };
  await saveBattle(db, b, now);
}

async function autoBattle(db, world, b, now) {
  await claimBattle(db, b, now);
  const m = await loadMarch(db, b.march_id);
  let r = null;
  if (m && b.target_kind === 'field') {
    const I = await loadIntercept(db, b.target_id);
    if (I) r = await fieldClash(db, world, m, I, now);
    else await db.prepare("UPDATE marches SET status = 'out', lock_until = 0 WHERE id = ?").bind(m.id).run();
  } else if (m && b.target_kind === 'hill') {
    r = await attackHill(db, world, m, now, null, await hillCtx(db, m, now));
  } else if (m && b.target_kind === 'convoy') r = await attackConvoy(db, world, m, now);
  else if (m && b.target_kind === 'xmas') r = await attackXmas(db, world, m, now);
  else if (m) r = b.target_kind === 'town' ? await attackTown(db, world, m, now) : await attackCamp(db, world, m, now);
  b.status = 'done';
  b.result = { auto: true, attWins: !!(r && r.attWins), attLost: r ? r.attLost : {}, defLost: r ? r.defLost : {}, loot: r ? r.loot : {}, bounty: r ? r.bounty || null : null, healed: (r && r.healed) || null, replay: (r && r.replay) || null };
  b.state = null;
  await saveBattle(db, b, now);
}

// Een verlaten slag (niemand kijkt nog, of een slag van een oudere versie): de rest wordt automatisch uitgerekend met alles
// wat de verdediger nog heeft, zoals in een gewone automatische slag (ctx = de verdediging van resolveBattle: muur, torens,
// dorpelingen en tijdperk, smidse en onderzoek van beide kanten). Wat er in het live deel gebeurde, telt: met een bres is de
// muur open (30%, zoals een muur die niet rondom staat) en gesloopte torens schieten niet meer.
export function restCtx(ctx, state) {
  const c = { ...(ctx || {}) };
  if (c.wall > 0 && (state.walls || []).some((w) => w.hp <= 0)) c.wall = Math.min(c.wall, Math.round((state.wallL || c.wall) * 3) / 10);
  if (c.towerDef > 0) {
    let L0 = 0; let L1 = 0;
    for (const u of state.units || []) if (u.k === 'tower' && !u.tc) { L0 += u.L || 1; if (u.hp > 0) L1 += u.L || 1; }
    if (L0 > 0) c.towerDef = Math.round((c.towerDef * L1) / L0);
  }
  return c;
}

// uitslag van het slagveld omzetten naar de vorm van resolveBattle (voor de bestaande verwerking)
function fieldResult(o, meta, groups, finish, ctx = null) {
  const attLeft = o.attLeft;
  const groupsLeft = groups.map((g) => {
    const init = meta.defInit[g.key];
    if (!init) return { key: g.key, units: { ...g.units } }; // kwam pas na de slag aan
    const left = {};
    const survived = o.defLeft[g.key] || {};
    for (const k of Object.keys(g.units)) {
      // overlevenden van de slag + wat er intussen bij kwam
      left[k] = Math.max(0, Math.min(g.units[k], (survived[k] || 0) + Math.max(0, g.units[k] - (init[k] || 0))));
    }
    return { key: g.key, units: left };
  });
  let r = { attWins: o.attWins, attLeft, groupsLeft };
  if (finish) r = finish(r);
  // de edelmannen stonden niet op het slagveld (ze wachten buiten): wint hun leger, dan leven ze, anders sneuvelen ze (wie pas na het
  // begin van de slag opgeleid werd, was er niet bij)
  const home = (g, i) => {
    const n = groups[i].units.noble || 0; const was = Math.min(n, (meta.defInit[g.key] && meta.defInit[g.key].noble) || 0);
    // (verkenners die nog bij een leger zaten, stonden er ook niet op: die leven)
    return { ...g, units: { ...g.units, ...(n > 0 ? { noble: r.attWins ? n - was : n } : {}), ...spies(groups[i].units) } };
  };
  r = { ...r, attLeft: noblesAfter(r.attLeft, meta.attInit, r.attWins), groupsLeft: r.groupsLeft.map(home) };
  // de muur van de verliezer (zoals in resolveBattle): levens voor de bestorming + per muurstuk dat de aanvaller kapotsloeg
  // (gedeeltelijk telt mee), en wat er echt viel, ligt in puin
  const wallHit = r.attWins && o.walled ? Math.round(Math.min(COMBAT.maxWallDamage * 100, COMBAT.wallWear + (o.wallWorth || 0) * COMBAT.tileWear)) : 0;
  return {
    attWins: r.attWins, A: 0, D: 0, attLeft: r.attLeft, attLost: subtractUnits(meta.attInit, r.attLeft),
    groupsLeft: r.groupsLeft, groupsLost: groups.map((g, i) => ({ key: g.key, units: subtractUnits(g.units, r.groupsLeft[i].units) })),
    wallHit, wallsDown: r.attWins ? o.wallsDown || [] : [],
    // het monument: zelfde regel als in de automatische slag (tot 1/1 raakte het live nooit beschadigd)
    monumentDamage: r.attWins ? monumentHit(r.attLeft, ctx, wallHit) : 0,
  };
}

async function finishBattle(db, world, b, now, abandoned = false) {
  const state = b.state;
  await claimBattle(db, b, now);
  if (b.target_kind === 'practice') {
    // oefenslag: enkel de uitslag tonen, niets verandert in het spel
    const o = battleOutcome(state);
    const defInit = {}; const defLeft = {};
    for (const g of Object.values(state.meta.defInit || {})) for (const [k, n] of Object.entries(g)) defInit[k] = (defInit[k] || 0) + n;
    for (const g of Object.values(o.defLeft)) for (const [k, n] of Object.entries(g)) defLeft[k] = (defLeft[k] || 0) + n;
    // de priesters van de winnaar tonen wat ze kunnen (zoals met een kathedraal op niveau 1)
    const r = tendWounded({
      attWins: o.attWins, attLeft: o.attLeft, attLost: subtractUnits(state.meta.attInit, o.attLeft),
      groupsLeft: [{ key: 'home', units: defLeft }], groupsLost: [{ key: 'home', units: subtractUnits(defInit, defLeft) }],
    }, [healPer(1), healPer(1)]);
    b.status = 'done';
    b.result = { practice: true, auto: abandoned, attWins: o.attWins, attLost: r.attLost, defLost: r.groupsLost[0].units, healed: r.healed || null, loot: {}, retreat: o.retreat };
    b.state = state;
    await saveBattle(db, b, now);
    return;
  }
  if (b.target_kind === 'raid') { await finishRaid(db, world, b, state, now, abandoned); return; }
  if (b.target_kind === 'friendly') { await finishFriendly(db, world, b, state, now, abandoned); return; }
  if (b.target_kind === 'valley') { await finishValley(db, world, b, state, now, abandoned); return; }
  const m = await loadMarch(db, b.march_id);
  const o = battleOutcome(state);
  let r = null;
  if (m) {
    m.units = state.meta.attInit;
    // verlaten slagveld: de rest van de slag wordt automatisch uitgerekend, met muren, torens, smidse en onderzoek (restCtx)
    const finish = abandoned && state.over == null ? (part, ctx) => {
      const rr = resolveBattle({ ...restCtx(ctx, state), attUnits: part.attLeft, groups: part.groupsLeft.map((g) => ({ key: g.key, units: g.units })) });
      return { attWins: rr.attWins, attLeft: rr.attLeft, groupsLeft: rr.groupsLeft };
    } : null;
    const override = { live: true, paper: paperOf(state, b, abandoned), retreat: o.retreat, dretreat: o.dretreat, towersLost: o.towersLost, build: (groups, ctx) => fieldResult(o, state.meta, groups, finish && ((part) => finish(part, ctx)), ctx) };
    if (b.target_kind === 'field') {
      const I = await loadIntercept(db, b.target_id);
      if (I) { I.units = state.meta.defInit.field || I.units; r = await fieldClash(db, world, m, I, now, override); }
      else await db.prepare("UPDATE marches SET status = 'out', lock_until = 0 WHERE id = ?").bind(m.id).run();
    } else if (b.target_kind === 'hill') {
      r = await attackHill(db, world, m, now, override, await hillCtx(db, m, now));
    } else if (b.target_kind === 'convoy') r = await attackConvoy(db, world, m, now, override);
    else if (b.target_kind === 'xmas') r = await attackXmas(db, world, m, now, override);
    else r = b.target_kind === 'town' ? await attackTown(db, world, m, now, override) : await attackCamp(db, world, m, now, override);
  }
  b.status = 'done';
  b.result = { auto: abandoned, attWins: !!(r && r.attWins), attLost: r ? r.attLost : {}, defLost: r ? r.defLost : {}, loot: r ? r.loot : {}, bounty: r ? r.bounty || null : null, healed: (r && r.healed) || null, retreat: o.retreat, dretreat: o.dretreat, ...(r && r.paper ? { paper: r.paper } : {}) };
  await saveBattle(db, b, now);
}

// slag bijwerken tot nu (in stukjes om de server niet te overbelasten)
async function tickBattle(db, world, b, now, by = null) {
  if (b.status === 'choose' && now >= b.choose_until) {
    await startBattle(db, world, b, now, by);
    return;
  }
  if (b.status !== 'live') return;
  // slag van een oudere versie: automatisch afronden
  if (!b.state || b.state.v !== FB.v) { await finishBattle(db, world, b, now, true); return; }
  // de server rekent iets achter op de klok, zodat bevelen van beide spelers op tijd binnen zijn. Viel de beslissing in deze tikken, dan
  // bewaart hij eerst enkel dat: de verliezen, buit en rapporten rekent hij uit bij de volgende peiling (de browser vraagt die meteen).
  // Samen was dat het zwaarste verzoek van de slag, en ging het over de CPU-limiet, dan was de slag al 'geclaimd' zonder uitslag.
  if (b.state.over != null) { await finishBattle(db, world, b, now); return; }
  stepTo(b.state, now - FB.delay, serverTicks(b.state, now - FB.delay));
  warmUp(b.state); // (enkel tijdens de opstelling)
  await saveBattle(db, b, now);
}

function battleRole(b, playerId) {
  if (b.att_player === playerId) return 'att';
  if (b.def_player === playerId) return 'def';
  return null;
}

export async function battleView(db, world, id, player, now, have = null) {
  const b = await loadBattle(db, id);
  if (!b) throw new GameError('Deze veldslag bestaat niet (meer).', 404);
  const role = battleRole(b, player.id);
  // de Slag om de Vallei: de clanleden van beide bevelhebbers kijken live mee (zonder bevelen). Zij zetten de slag enkel verder als
  // de bevelhebbers dat even niet doen: anders zou elke kijker om de halve seconde een rij schrijven.
  const watch = !role && b.target_kind === 'valley' ? await valleyRole(db, b, player.team_id) : null;
  if (!role && !watch) throw new GameError('Dit is niet jouw veldslag.', 403);
  if (watch && (b.status === 'done' || (b.status === 'live' && b.updated_at > now - 2500))) return publicBattle(b, watch, have, true);
  try {
    valleyPresence(b, role, now);
    friendlyPresence(b, role, now); // vriendschappelijk: wie kijkt, is er (tickBattle bewaart)
    if (role && !['friendly', 'valley', 'practice', 'raid'].includes(b.target_kind)) takeCommand(b, role);
    await tickBattle(db, world, b, now, role);
  } catch (e) {
    // iemand anders bewaarde net (de tegenstander peilde of gaf een bevel): toon gewoon de nieuwste stand
    if (e.status !== 409) throw e;
    const fresh = await loadBattle(db, id);
    if (fresh) return publicBattle(fresh, role || watch, have, !!watch);
  }
  return publicBattle(b, role || watch, have, !!watch);
}

// een wijziging aan de slag opnieuw proberen als iemand anders net bewaarde
async function retry(fn) {
  for (let k = 0; ; k++) {
    try { return await fn(); } catch (e) { if (e.status !== 409 || k >= 3) throw e; }
  }
}

// have = t0 van de slag die de browser al kent: dan zonder de vaste delen (raster, binnenkant, stadsbeeld),
// zo blijft elke peiling klein
// watch = een clanlid dat meekijkt (Slag om de Vallei): role is dan de kant van zijn clan
// rev = het hoeveelste bewaarde beeld: antwoorden kunnen elkaar onderweg inhalen, de browser neemt enkel het nieuwste
export function publicBattle(b, role, have = null, watch = false) {
  let state = b.status === 'choose' ? null : b.state; // (een vriendschappelijke slag bewaart daar zolang wie aanvaardde)
  // Een bevel van de tegenstander krijg je pas als het bijna ingaat (FB.lead tikken: nodig om bij beide spelers vloeiend te lopen), nooit een bevel
  // voor later: daaruit kon een script lezen wat hij van plan is.
  if (state && state.q && state.q.length && !watch) {
    const me = role === 'att' ? 0 : 1; const due = Math.ceil((Date.now() - state.t0) / FB.tick) + FB.lead;
    state = { ...state, q: state.q.filter((q) => q.s === me || q.n <= due) };
  }
  if (state && have != null && Number(have) === state.t0) state = { ...state, grid: undefined, ins: undefined, meta: undefined, lite: 1 };
  return {
    id: b.id, rev: b.version, title: b.title, status: b.status, role, kind: b.target_kind, chooseUntil: b.choose_until,
    attMode: b.att_mode, defMode: b.def_mode, state, result: b.result, ...(watch ? { watch: true } : {}),
    ...(b.status === 'choose' && b.state && b.state.prep ? { prep: Math.round((100 * (b.state.prep.p.n + 1)) / (b.state.prep.p.all + 1)) } : {}), // hoe ver staat het slagveld?
  };
}

export async function setBattleMode(db, world, id, playerId, mode, now, have = null) {
  return retry(() => setBattleModeOnce(db, world, id, playerId, mode, now, have));
}

async function setBattleModeOnce(db, world, id, playerId, mode, now, have) {
  const b = await loadBattle(db, id);
  if (!b) throw new GameError('Deze veldslag bestaat niet (meer).', 404);
  const role = battleRole(b, playerId);
  if (!role) throw new GameError('Dit is niet jouw veldslag.', 403);
  if (mode !== 'manual' && mode !== 'auto') throw new GameError('Kies zelf of automatisch.');
  if (b.status === 'done') return publicBattle(b, role, have);
  if (b.status === 'invite') throw new GameError('Antwoord eerst op de uitdaging.');
  if (role === 'att') b.att_mode = mode; else b.def_mode = mode;
  // tijdens de slag: de computer neemt het over (of geeft het bevel terug)
  if (b.status === 'live' && b.state && b.state.v === FB.v) {
    stepTo(b.state, now - FB.delay, serverTicks(b.state, now - FB.delay));
    queueOrder(b.state, role === 'att' ? 0 : 1, null, { ai: mode === 'auto' });
  }
  if (b.status === 'choose') {
    // wie niet (meer) online is, laat de slag automatisch verlopen
    const decided = async (pid, mode) => {
      if (!pid || mode) return true;
      return !isOnline(await db.prepare('SELECT last_seen FROM players WHERE id = ?').bind(pid).first(), now);
    };
    if (await decided(b.att_player, b.att_mode) && await decided(b.def_player, b.def_mode)) {
      // niemand bestuurt zelf: meteen automatisch uitrekenen (licht)
      if (b.att_mode !== 'manual' && b.def_mode !== 'manual') { await startBattle(db, world, b, now); return publicBattle(b, role, have); }
      // wel: de keuzetijd is voorbij; het slagveld bouwt de eerstvolgende peiling van de slag op (zwaar, zie START_GRACE).
      // Zo kost een te zwaar verzoek nooit de keuze zelf, en een afgebroken peiling probeert de browser vanzelf opnieuw.
      b.choose_until = Math.min(b.choose_until, now);
    }
  }
  await saveBattle(db, b, now);
  return publicBattle(b, role, have);
}

export async function battleOrder(db, world, id, playerId, body, now) {
  return retry(() => battleOrderOnce(db, world, id, playerId, body, now));
}

async function battleOrderOnce(db, world, id, playerId, body, now) {
  const b = await loadBattle(db, id);
  if (!b) throw new GameError('Deze veldslag bestaat niet (meer).', 404);
  const role = battleRole(b, playerId);
  if (!role) throw new GameError('Dit is niet jouw veldslag.', 403);
  if (b.status !== 'live') return publicBattle(b, role, body.have);
  if ((role === 'att' ? b.att_mode : b.def_mode) !== 'manual') throw new GameError('Je laat deze slag automatisch verlopen.');
  if (!b.state || b.state.v !== FB.v) return publicBattle(b, role, body.have);
  stepTo(b.state, now - FB.delay, serverTicks(b.state, now - FB.delay));
  const ids = Array.isArray(body.ids) ? body.ids.slice(0, 300).map(Number).filter(Number.isFinite) : null;
  const num = (v) => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
  const o = {};
  if (body.ready) o.ready = true;
  else if (body.retreat) {
    if (role !== 'att' && b.target_kind !== 'field' && b.target_kind !== 'valley') throw new GameError('Enkel de aanvaller kan zich terugtrekken.');
    o.retreat = true;
  }
  else if (body.charge) o.charge = true;
  else if (body.stop) o.stop = true;
  else if (num(body.target) != null) o.target = num(body.target);
  else if (num(body.wall) != null) o.wall = num(body.wall);
  else if (typeof body.form === 'string') { if (!Object.hasOwn(FORMS, body.form)) throw new GameError('Onbekende formatie.'); o.form = body.form; }
  else if (num(body.x) != null && num(body.y) != null) {
    o.x = num(body.x); o.y = num(body.y);
    // richting en breedte van een getrokken lijn (optioneel)
    if (num(body.fx) != null && num(body.fy) != null) { o.fx = Math.max(-1, Math.min(1, num(body.fx))); o.fy = Math.max(-1, Math.min(1, num(body.fy))); }
    if (num(body.w) != null) o.w = Math.max(0, Math.min(40, num(body.w)));
  } else throw new GameError('Ongeldig bevel.');
  const cid = typeof body.cid === 'string' ? body.cid.slice(0, 24) : null;
  // uitvoeren op de tik waarop de speler tikte (de server loopt iets achter, dus dat is meestal nog niet voorbij)
  queueOrder(b.state, role === 'att' ? 0 : 1, ids, o, num(body.at) ?? b.state.n, cid);
  await saveBattle(db, b, now); // (is de slag net beslist, dan rekent de volgende peiling de uitslag uit: zie tickBattle)
  return publicBattle(b, role, body.have);
}

// ook de Slag om de Vallei van mijn clan (watch: een clanlid voert het bevel, ik kan meekijken)
// (battleRows = de vraag, battleList = wat de browser ervan krijgt: zo gaat ze in /state samen met de andere vragen mee)
export const battleRows = (db, playerId, now, team = null) => db.prepare(
    `SELECT b.id, b.title, b.status, b.choose_until, b.att_player, b.def_player, b.att_mode, b.def_mode, b.result, b.target_kind, p.name AS att_name, d.name AS def_name, p.team_id AS att_team
     FROM battles b LEFT JOIN players p ON p.id = b.att_player LEFT JOIN players d ON d.id = b.def_player
     WHERE (b.att_player = ? OR b.def_player = ? OR (b.target_kind = 'valley' AND ? IN (p.team_id, d.team_id))) AND (b.status != 'done' OR b.updated_at > ?)`,
  ).bind(playerId, playerId, team, now - 120000);
export function battleList(rows, playerId, team = null) {
  return rows.map((b) => ({
    id: b.id, title: b.title, status: b.status, chooseUntil: b.choose_until, kind: b.target_kind,
    role: b.att_player === playerId || (b.def_player !== playerId && b.att_team === team) ? 'att' : 'def', ...(b.att_player !== playerId && b.def_player !== playerId ? { watch: true } : {}), attMode: b.att_mode, defMode: b.def_mode, attName: b.att_name, defName: b.def_name,
    result: b.status === 'done' && b.result ? JSON.parse(b.result) : null,
  }));
}
