// Clanuitdagingen: zes rondes, elk met één buff voor de clan die ze wint (docs/uitdagingen.md; regels in QUEST en BUFFS in
// public/shared/rules.js; tabellen quests en quest_troops, migratie 0035).
//
// - De beheerder zet ze aan (world.quests = 1, planQuests). Elke ronde: planned -> open (aangekondigd en opgemeten) -> active -> done.
//   questTick (cron, of een gewoon verzoek zonder cron) zet een ronde een stap verder; na ronde 6 is world.quests = 2.
// - site   Het Koninklijke Bouwwerk: karavanen (marches kind 'trade', target_kind 'quest') vullen de teller van hun clan.
//          Onderweg kan de andere clan ze overvallen (kind 'ambush', target_kind 'march').
// - field  De Slag om de Vallei: legers (kind 'support', target_kind 'quest') wachten op het veld (quest_troops); op start_at één
//          grote open veldslag tussen twee bevelhebbers (battles.target_kind = 'valley', target_id = de ronde).
// - convoy De Koninklijke Karavaan: rijdt over de kaart; aanvallen (kind 'attack', target_kind 'quest') halen haar onderweg in
//          (chasePlan). Gesneuvelde wachters komen niet terug (data.units).
// - Wie wint, krijgt de buff in de stad van elk clanlid (s.buffs, handOut): zo rekenen advance() en de browser ze vanzelf mee.
// Een ronde wijzigen gaat altijd met versiecontrole (mutateQuest); wat erop volgt (legers terug, buffs, berichten) gebeurt daarna.
import {
  QUEST, BUFFS, RES, UNITS, ARMY_UNITS, MARKET, WAR, shipMax, buffMult, unitValue, questNeed, questGuards, nextWeekly, nextDayAt, curfewEnd, CURFEW, hourText,
  healPer, rivalEdge, seasonRules, fmtDuration,
} from '../../public/shared/rules.js';
import { bLevel, rates, settleWar, GameError } from '../../public/shared/sim.js';
import {
  resolveBattle, tendWounded, countUnits, subtractUnits, slowestSpeed, chasePlan, pickUnits, fateOf,
} from '../../public/shared/battle.js';
import { createBattle, battleOutcome, queueOrder, FB } from '../../public/shared/fieldbattle.js';
import { generateTerrain, findSpot, borderRoute } from '../../public/shared/worldgen.js';
import {
  addReport, travelMs, mutateTown, participants, sendBack, saveReplay, saveBattle, sides, peaceBlock, restCtx,
} from './game.js';
import { tally, tallyStmt, shares } from './stats.js';
import { herald } from './hill.js';
import { vassalTies } from './vassal.js';

const J = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };
const clean = (u) => { const o = {}; for (const k of Object.keys(u || {})) if ((u[k] || 0) > 0) o[k] = u[k]; return o; };
const plus = (a, b) => { const o = { ...(a || {}) }; for (const k of Object.keys(b || {})) o[k] = (o[k] || 0) + (b[k] || 0); return o; };
const sumRes = (o) => RES.reduce((a, r) => a + ((o && o[r]) || 0), 0);
const int = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : 0; };
const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const WAIT_ARRIVALS = 10 * 60000; // zo lang wacht het einde van een ronde hooguit op legers die op tijd aankwamen maar nog niet verwerkt zijn

export const questName = (q) => QUEST.kinds[q.kind].name;
export const questSeed = (q) => 60000 + (q.id % 9000); // het slagveld (fieldMap) van een karavaan of de Slag om de Vallei

const parse = (r) => { if (r) r.data = J(r.data, {}); return r; };
export const loadQuest = async (db, id) => parse(await db.prepare('SELECT * FROM quests WHERE id = ?').bind(id).first());

async function saveQuest(db, q) {
  const r = await db.prepare(
    `UPDATE quests SET status = ?, announce_at = ?, start_at = ?, end_at = ?, x = ?, y = ?, data = ?, winner_team = ?, winner_name = ?, ended_at = ?, give = ?,
       version = version + 1 WHERE id = ? AND version = ?`,
  ).bind(q.status, q.announce_at, q.start_at, q.end_at ?? null, q.x ?? null, q.y ?? null, JSON.stringify(q.data || {}), q.winner_team ?? null, q.winner_name ?? null,
    q.ended_at ?? null, q.give ? 1 : 0, q.id, q.version).run();
  if (!r.meta.changes) return false;
  q.version++;
  return true;
}
// fn past de ronde aan (false = niets bewaren); opnieuw als iemand anders net bewaarde. Geeft { q, ok }.
async function mutateQuest(db, id, fn) {
  for (let i = 0; i < 5; i++) {
    const q = await loadQuest(db, id);
    if (!q || (await fn(q)) === false) return { q, ok: false };
    if (await saveQuest(db, q)) return { q, ok: true };
  }
  throw new GameError('Het is druk bij de uitdaging, probeer opnieuw.', 409);
}

const teamRow = async (db, id) => (id ? await db.prepare('SELECT id, name, color FROM teams WHERE id = ?').bind(id).first() : null) || { id, name: 'een clan', color: '#888888' };

// ---------- aan- en uitzetten (beheer) ----------

// De rondes die nog ontbreken inplannen: na elkaar, elk op haar vaste dag en uur. De eerste ten vroegste QUEST.minMs na de start.
export async function planQuests(db, world, now) {
  const have = (await db.prepare('SELECT n, start_at FROM quests ORDER BY n').all()).results;
  let t = Math.max(now, world.start_at + QUEST.minMs, ...have.map((r) => r.start_at + 1));
  const st = [];
  QUEST.rounds.forEach((r, i) => {
    const n = i + 1;
    if (have.some((h) => h.n === n)) return;
    const K = QUEST.kinds[r.kind];
    const at = nextWeekly(Math.max(t, now + K.ahead), K.day, K.at);
    st.push(db.prepare("INSERT OR IGNORE INTO quests (n, kind, buff, status, announce_at, start_at) VALUES (?, ?, ?, 'planned', ?, ?)").bind(n, r.kind, r.buff, at - K.ahead, at));
    t = at + 1;
  });
  st.push(db.prepare('UPDATE world SET quests = ? WHERE id = 1').bind(st.length || !(await allDone(db)) ? 1 : 2));
  await db.batch(st);
  world.quests = 1;
}

// Uitzetten: wat gepland is, vervalt; een ronde die bezig is, stopt zonder winnaar (alles gaat terug). Gewonnen buffs blijven.
export async function stopQuests(db, world, now) {
  const rows = (await db.prepare("SELECT * FROM quests WHERE status IN ('open', 'active')").all()).results.map(parse);
  for (const r of rows) {
    const { q, ok } = await mutateQuest(db, r.id, (x) => (x.status === 'done' ? false : close(x, null, null, now)));
    if (ok) await afterClose(db, world, q, now, { off: true });
    await db.prepare('DELETE FROM quests WHERE id = ?').bind(r.id).run(); // later opnieuw te plannen
  }
  await db.batch([db.prepare("DELETE FROM quests WHERE status = 'planned'"), db.prepare('UPDATE world SET quests = 0 WHERE id = 1')]);
  world.quests = 0;
}

// Om te proberen: de eerstvolgende ronde meteen aankondigen, en ze begint over `min` minuten.
export async function hurryQuest(db, world, min, now) {
  const r = await db.prepare("SELECT id FROM quests WHERE status IN ('planned', 'open') ORDER BY n LIMIT 1").first();
  if (!r) throw new GameError('Er is geen ronde meer die nog moet beginnen.');
  const { q } = await mutateQuest(db, r.id, (x) => { x.announce_at = Math.min(x.announce_at, now); x.start_at = now + Math.max(0, min) * 60000; });
  return q;
}

const allDone = async (db) => !(await db.prepare("SELECT 1 AS x FROM quests WHERE status != 'done' OR give = 1 LIMIT 1").first());

// ---------- opmeten: hoe ver staat het spel? ----------

// alle troepen van spelers buiten hun stad: { speler: units }
async function awayArmies(db) {
  const out = {};
  for (const tb of ['marches', 'support', 'hill_troops', 'quest_troops']) {
    for (const r of (await db.prepare(`SELECT player_id, units FROM ${tb}`).all()).results) out[r.player_id] = plus(out[r.player_id], J(r.units, {}));
  }
  return out;
}

// Gemiddelden over de echte spelers: productie per uur (alles samen), wat hun markt per karavaan meekan, de waarde van hun leger,
// hun tijdperk, en hoeveel spelers een clan telt.
export async function measure(db, world, t) {
  const rows = (await db.prepare('SELECT t.state, p.id, p.team_id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.bot = 0').all()).results;
  const away = await awayArmies(db);
  const m = { prod: 0, ship: 0, army: 0, age: 0, n: 1 };
  if (!rows.length) return m;
  const teams = {};
  for (const r of rows) {
    const s = settleWar(J(r.state, {}), t);
    let army = plus(s.units, away[r.id]);
    for (const g of s.field || []) army = plus(army, g.units);
    m.prod += sumRes(rates(s, world.speed)); m.ship += shipMax(Math.max(1, bLevel(s, 'market')), s.tech, s.buffs);
    m.army += unitValue(army); m.age += bLevel(s, 'tc') || 1;
    teams[r.team_id] = (teams[r.team_id] || 0) + 1;
  }
  for (const k of ['prod', 'ship', 'army', 'age']) m[k] /= rows.length;
  m.n = rows.length / Object.keys(teams).length;
  return m;
}

// een vrije plek zo dicht mogelijk bij het midden van de kaart: voor twee vaste clans even ver van elke stad
async function middle(db, world) {
  const terrain = generateTerrain(world.seed, world.size);
  const taken = (await db.prepare("SELECT x, y FROM towns UNION ALL SELECT x, y FROM camps").all()).results;
  const h = await db.prepare("SELECT x, y FROM hills WHERE status = 'active' LIMIT 1").first();
  if (h) taken.push(h);
  return findSpot(terrain, world.size / 2, world.size / 2, taken, 2.5) || { x: Math.round(world.size / 2), y: Math.round(world.size / 2) };
}

// ---------- een ronde gaat verder ----------

const when = (t) => new Date(t).toLocaleString('nl-BE', { timeZone: 'Europe/Brussels', weekday: 'long', hour: '2-digit', minute: '2-digit' });

async function announce(db, world, q, now) {
  const m = await measure(db, world, now);
  const { ok } = await mutateQuest(db, q.id, async (x) => {
    if (x.status !== 'planned') return false;
    x.status = 'open';
    if (x.kind === 'convoy') {
      const { from, to } = borderRoute(world.seed, generateTerrain(world.seed, world.size), x.n, !!seasonRules(world).clans);
      const units = questGuards(m.army * QUEST.convoy.guards, m.age);
      const each = Math.max(200, Math.round((m.prod * QUEST.convoy.lootHours * m.n) / RES.length / 100) * 100);
      x.data = { from, to, units, start: units, kills: {}, res: Object.fromEntries(RES.map((r) => [r, each])), leg: 1 };
      Object.assign(x, from);
    } else {
      Object.assign(x, await middle(db, world));
      x.data = x.kind === 'site' ? { need: questNeed(m.prod, m.ship, m.n), got: {}, by: {}, last: {} } : { cmd: {} };
    }
    Object.assign(q, x);
    return true;
  });
  if (!ok) return;
  const b = BUFFS[q.buff]; const nm = questName(q);
  const what = q.kind === 'site' ? `Wie als eerste ${fmt(q.data.need)} van elke grondstof naar het midden van de kaart brengt, wint.`
    : q.kind === 'field' ? 'Stuur je leger naar het veld in het midden van de kaart en duid samen een bevelhebber aan. Wie de slag wint, wint de buff.'
      : 'Een karavaan met een leger rijdt over de kaart. Wie haar laatste wachters verslaat, wint.';
  await herald(db, now, 'quest', `Clanuitdaging ${q.n} van ${QUEST.rounds.length}: ${nm}! ${what} Te winnen: de buff "${b.name}" (${b.short}). Het begint ${when(q.start_at)}.`, true);
}

async function begin(db, world, q, now) {
  if (q.kind === 'field') return beginField(db, world, q, now);
  const { ok } = await mutateQuest(db, q.id, (x) => {
    if (x.status !== 'open' || x.start_at > now) return false;
    x.status = 'active';
    if (x.kind === 'site') x.end_at = nextDayAt(x.start_at, QUEST.site.endAt);
    else { x.data.dep = x.start_at; x.data.arr = x.start_at + QUEST.convoy.rideMs; x.end_at = x.data.arr; }
    return true;
  });
  if (!ok) return;
  await herald(db, now, 'quest', q.kind === 'site' ? 'Het Koninklijke Bouwwerk is begonnen: stuur je karavanen naar het midden van de kaart!'
    : `De Koninklijke Karavaan is vertrokken, met ${countUnits(q.data.units)} wachters. Haal haar in voor ze aan de overkant is!`, true);
}

// zijn er nog legers die op tijd aankwamen maar nog niet verwerkt zijn? (het einde van de ronde wacht daar even op)
const pending = async (db, q, t) => !!(await db.prepare(
  "SELECT 1 AS x FROM marches WHERE target_kind = 'quest' AND target_id = ? AND status IN ('out', 'battle') AND arrive_at <= ? LIMIT 1",
).bind(q.id, t).first());

async function run(db, world, q, now) {
  if (q.kind === 'field') return runField(db, world, q, now);
  if (!q.end_at || now < q.end_at) return;
  // (een live slag om de karavaan duurt langer dan een gewone aankomst)
  if (now < q.end_at + WAIT_ARRIVALS * (q.kind === 'convoy' ? 3 : 1) && await pending(db, q, q.end_at)) return;
  if (q.kind === 'convoy' && q.data.leg === 1) {
    // ontsnapt: de volgende dag rijdt ze terug, met de wachters die nog leven
    const dep = Math.max(nextDayAt(q.start_at, QUEST.convoy.backAt), q.end_at + 3600000);
    const { ok } = await mutateQuest(db, q.id, (x) => {
      if (x.status !== 'active' || x.data.leg !== 1) return false;
      x.data = { ...x.data, leg: 2, from: x.data.to, to: x.data.from, dep, arr: dep + QUEST.convoy.backMs };
      x.end_at = x.data.arr;
      return true;
    });
    if (ok) await herald(db, now, 'quest', `De Koninklijke Karavaan is ontsnapt, met nog ${countUnits(q.data.units)} wachters. Ze rijdt ${when(dep)} terug!`); // (geen melding op de gsm: dat is om middernacht)
    return;
  }
  // tijd voorbij: wie het verst staat (gelijk: wie daar het eerst was)
  const d = q.data; const score = {};
  if (q.kind === 'site') for (const [tm, g] of Object.entries(d.got)) score[tm] = sumRes(g);
  else for (const k of Object.values(d.kills)) score[k.t] = (score[k.t] || 0) + k.v;
  const best = Object.keys(score).filter((k) => score[k] > 0).sort((a, b) => score[b] - score[a] || ((d.last || {})[a] || 0) - ((d.last || {})[b] || 0))[0];
  await finish(db, world, q.id, best ? Number(best) : null, now);
}

// ---------- het einde van een ronde ----------

// in mutateQuest: de ronde is voorbij (team null = niemand won: de buff verdwijnt)
function close(x, team, name, t) {
  Object.assign(x, { status: 'done', winner_team: team, winner_name: team ? name : null, ended_at: t, give: team ? 1 : 0 });
  return true;
}
async function finish(db, world, id, team, t) {
  const tm = team ? await teamRow(db, team) : null;
  const { q, ok } = await mutateQuest(db, id, (x) => (x.status === 'done' ? false : close(x, team, tm && tm.name, t)));
  if (ok) await afterClose(db, world, q, t);
  return ok;
}

// Na het sluiten: wie nog onderweg was, keert om; de verliezers van het bouwwerk krijgen een deel terug; de buff; de heraut.
async function afterClose(db, world, q, t, { off = false } = {}) {
  await db.prepare(
    `UPDATE marches SET status = 'back', depart_at = 2 * ? - arrive_at, arrive_at = MAX(? + 1000, 2 * ? - depart_at), lock_until = 0
     WHERE target_kind = 'quest' AND target_id = ? AND status = 'out' AND arrive_at > ?`,
  ).bind(t, t, t, q.id, t).run();
  if (q.kind === 'site') await refund(db, world, q, t, off ? 1 : QUEST.site.refund);
  if (q.kind === 'field') await troopsHome(db, world, q, t);
  if (off) return;
  const b = BUFFS[q.buff];
  await herald(db, t, 'quest', q.winner_team
    ? `${q.winner_name} wint ${questName(q)} en krijgt voorgoed de buff "${b.name}" (${b.short})!`
    : `${questName(q)} is voorbij zonder winnaar: de buff "${b.name}" verdwijnt.`, true);
  // (deed dit verzoek al veel databasevragen, dan deelt questTick de buff een minuut later uit)
  if (q.give && !(db.ctx && db.ctx.count > 24)) await handOut(db, world, q, t);
  await checkEnd(db, world);
}

async function checkEnd(db, world) {
  if (world.quests === 1 && await allDone(db)) { await db.prepare('UPDATE world SET quests = 2 WHERE id = 1').run(); world.quests = 2; }
}

// de buffs die een clan won: { ship: 1, … } (of null)
export async function teamBuffs(db, team) {
  const rows = (await db.prepare("SELECT buff FROM quests WHERE winner_team = ? AND status = 'done'").bind(team).all()).results;
  return rows.length ? Object.fromEntries(rows.map((r) => [r.buff, 1])) : null;
}
const setBuffs = (s, b) => { if (b) s.buffs = b; else delete s.buffs; };

// De buff in de stad van elk clanlid zetten. Lukt dat niet in één keer (te veel vragen, druk), dan doet questTick de rest later:
// give blijft 1 tot iedereen ze heeft.
async function handOut(db, world, q, now) {
  const b = await teamBuffs(db, q.winner_team);
  const rows = (await db.prepare('SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.team_id = ? AND json_extract(t.state, ?) IS NULL')
    .bind(q.winner_team, `$.buffs.${q.buff}`).all()).results;
  for (const r of rows) {
    if (db.ctx && db.ctx.count > 38) return;
    await mutateTown(db, world, r.id, now, (s) => setBuffs(s, b));
  }
  await db.prepare('UPDATE quests SET give = 0 WHERE id = ?').bind(q.id).run();
}
// een speler wisselde van clan: hij krijgt de buffs van zijn nieuwe clan (en verliest die van de oude)
export async function syncBuffs(db, world, playerId, team, now) {
  if (!world.quests) return;
  const t = await db.prepare('SELECT id FROM towns WHERE player_id = ?').bind(playerId).first();
  const b = await teamBuffs(db, team);
  if (t) await mutateTown(db, world, t.id, now, (s) => setBuffs(s, b));
}

// elke minuut (cron) of bij verzoeken als de cron niet draait: meestal één vraag
export async function questTick(db, world, now) {
  if (!world || world.quests !== 1 || world.ended_at) return 0;
  const rows = (await db.prepare("SELECT * FROM quests WHERE give = 1 OR (status != 'done' AND announce_at <= ?) ORDER BY n").bind(now).all()).results.map(parse);
  for (const q of rows) {
    if (q.give) { await handOut(db, world, q, now); await checkEnd(db, world); }
    if (q.status === 'planned') await announce(db, world, q, now);
    else if (q.status === 'open' && q.start_at <= now) await begin(db, world, q, now);
    else if (q.status === 'active') await run(db, world, q, now);
    if (db.ctx && db.ctx.count > 25) break;
  }
  return rows.length;
}

// ---------- legers die aankomen ----------

const lockMarch = async (db, id, now) => !!(await db.prepare('UPDATE marches SET lock_until = ? WHERE id = ? AND lock_until < ?').bind(now + 30000, id, now).run()).meta.changes;
const unpack = (m) => { m.units = J(m.units, {}); m.res = J(m.res, {}); return m; };

// Een leger of karavaan voor een uitdaging komt aan (resolveMarch in game.js). offer(m, titel) = de keuze zelf besturen of
// automatisch (maybeOfferBattle). Wie eerder aankwam, gaat eerst: de volgorde beslist wie wint.
export async function questMarch(db, world, m, now, offer) {
  const t = m.arrive_at;
  if (m.kind === 'ambush') return ambushArrive(db, world, m);
  const E = await db.prepare(
    `SELECT * FROM marches WHERE status = 'out' AND id != ? AND arrive_at < ?
     AND ((target_kind = 'quest' AND target_id = ?) OR (kind = 'ambush' AND target_id = ?)) ORDER BY arrive_at LIMIT 1`,
  ).bind(m.id, t, m.target_id, m.id).first();
  if (E && m.status === 'out') {
    const mine = await lockMarch(db, E.id, now);
    await db.prepare('UPDATE marches SET lock_until = 0 WHERE id = ?').bind(m.id).run(); // dit leger straks opnieuw
    if (mine) await (E.kind === 'ambush' ? ambushArrive(db, world, unpack(E)) : questMarch(db, world, unpack(E), now, offer));
    return null;
  }
  const q = await loadQuest(db, m.target_id);
  if (q && q.kind === 'site') return arriveSite(db, world, q, m, t);
  if (q && q.kind === 'field') return arriveField(db, world, q, m, t);
  if (q && q.kind === 'convoy') return arriveConvoy(db, world, q, m, now, offer);
  return goHome(db, m, m.units, m.res, t);
}

// terug naar huis, ook zonder soldaten (een karavaan met een lading)
async function goHome(db, m, units, res, t) {
  if (!countUnits(units) && !sumRes(res)) { await db.prepare('DELETE FROM marches WHERE id = ?').bind(m.id).run(); return null; }
  await db.prepare("UPDATE marches SET status = 'back', units = ?, res = ?, depart_at = ?, arrive_at = ?, lock_until = 0 WHERE id = ?")
    .bind(JSON.stringify(clean(units)), JSON.stringify(clean(res)), t, t + (m.arrive_at - m.depart_at), m.id).run();
  return null;
}

// Iets naar de stad van spelers sturen (terugbetaling, buit, troepen van het veld): list = [{ player, units, res }], vanaf punt `at`
// (met id = de ronde). Alles in twee vragen, ook met acht spelers (hooguit 50 per verzoek): more = opdrachten die in dezelfde batch meegaan.
async function sendHome(db, world, at, list, t, more = []) {
  const go = list.filter((x) => countUnits(x.units) || sumRes(x.res));
  const homes = go.length ? (await db.prepare(
    `SELECT p.id AS pid, t.id, t.x, t.y, p.team_id, json_extract(t.state, '$.buffs') AS buffs FROM towns t JOIN players p ON p.id = t.player_id WHERE p.id IN (${go.map(() => '?').join(', ')})`,
  ).bind(...go.map((x) => x.player)).all()).results : [];
  const st = [...more];
  for (const { player, units, res } of go) {
    const h = homes.find((x) => x.pid === player);
    if (!h) continue;
    const dur = travelMs(world, at, h, (countUnits(units) ? slowestSpeed(units) || 6 : MARKET.merchantSpeed) * buffMult(J(h.buffs, null), 'roads'));
    st.push(db.prepare(
      `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y,
         units, res, depart_at, arrive_at, status) VALUES (?, ?, ?, ?, ?, ?, 'quest', ?, 0, ?, ?, ?, ?, ?, ?, 'back')`,
    ).bind(player, h.team_id, countUnits(units) ? 'return' : 'trade', h.id, h.x, h.y, at.id, at.x, at.y, JSON.stringify(clean(units)), JSON.stringify(clean(res)), t, t + dur));
  }
  if (st.length) await db.batch(st);
}
const reportStmt = (db, player, t, kind, title, data) => db.prepare('INSERT INTO reports (player_id, created_at, kind, title, data) VALUES (?, ?, ?, ?, ?)').bind(player, t, kind, title, JSON.stringify(data));

// ---------- 1. Het Koninklijke Bouwwerk ----------

async function arriveSite(db, world, q0, m, t) {
  const tm = await teamRow(db, m.team_id);
  let took = {}; let won = false;
  const { q } = await mutateQuest(db, q0.id, (x) => {
    took = {}; won = false;
    if (x.status !== 'active' || t > x.end_at) return false;
    const d = x.data; const got = d.got[m.team_id] || {};
    for (const r of RES) { const a = Math.min(Math.max(0, d.need - (got[r] || 0)), m.res[r] || 0); if (a > 0) { took[r] = a; got[r] = (got[r] || 0) + a; } }
    if (!sumRes(took)) return false;
    d.got[m.team_id] = got; d.last[m.team_id] = t;
    d.by[m.player_id] = { ...plus({ ...(d.by[m.player_id] || {}), t: 0 }, took), t: m.team_id };
    if (RES.every((r) => (got[r] || 0) >= d.need)) { won = true; return close(x, m.team_id, tm.name, t); }
    return true;
  });
  // wat er niet meer bij hoefde (de clan had al genoeg, of het was voorbij), en de escorte, keren terug
  await goHome(db, m, m.units, subtractUnits(m.res, took), t);
  if (won) await afterClose(db, world, q, t);
  return null;
}

// de verliezers krijgen een deel van hun lading terug (bij het uitzetten door de beheerder: iedereen alles)
async function refund(db, world, q, t, part) {
  const list = Object.entries(q.data.by || {}).filter(([, g]) => part >= 1 || g.t !== q.winner_team)
    .map(([pid, g]) => ({ player: Number(pid), units: {}, res: Object.fromEntries(RES.map((r) => [r, Math.floor((g[r] || 0) * part)])) }));
  await sendHome(db, world, q, list, t);
}

// Een overval op een karavaan naar het bouwwerk: zonder escorte neemt de overvaller ze zomaar mee, anders een (automatische)
// open slag. Wint de escorte, dan rijdt de karavaan met wie overbleef gewoon verder.
async function ambushArrive(db, world, I) {
  const t = I.arrive_at;
  const A = await db.prepare("SELECT * FROM marches WHERE id = ? AND kind = 'trade' AND target_kind = 'quest' AND status = 'out' AND arrive_at > ?").bind(I.target_id, t).first();
  if (!A) {
    await sendBack(db, I, I.units, {}, t);
    await addReport(db, I.player_id, t, 'attack', 'De karavaan was al weg', { type: 'quest', q: 'gone', text: 'De karavaan die je wilde overvallen, was niet meer onderweg. Je troepen keren ongedeerd terug.' });
    return null;
  }
  unpack(A);
  const a = await participants(db, I, t); const d = await participants(db, A, t);
  const escort = countUnits(A.units) > 0;
  const b = escort ? tendWounded(resolveBattle({
    attUnits: I.units, attSmithy: a.smithy, defSmithy: d.smithy, attTech: a.tech, defTech: d.tech, edge: rivalEdge(a.civ, d.civ), groups: [{ key: 'escort', units: A.units }],
  }), [a.heal, d.heal]) : { attWins: true, attLeft: I.units, attLost: {}, groupsLeft: [{ units: {} }], groupsLost: [{ units: {} }], A: 0, D: 0 };
  const left = clean(b.groupsLeft[0].units); const lost = clean(b.groupsLost[0].units);
  const win = b.attWins && countUnits(b.attLeft) > 0;
  if (win) {
    // de kar gaat mee met de overvallers; wie van de escorte overleefde, gaat naar huis
    const r = await db.prepare(countUnits(left)
      ? "UPDATE marches SET status = 'back', units = ?, res = '{}', depart_at = 2 * ? - arrive_at, arrive_at = 2 * ? - depart_at, lock_until = 0 WHERE id = ? AND status = 'out'"
      : "DELETE FROM marches WHERE id = ? AND status = 'out'").bind(...(countUnits(left) ? [JSON.stringify(left), t, t, A.id] : [A.id])).run();
    if (!r.meta.changes) { await sendBack(db, I, I.units, {}, t); return null; }
    await sendBack(db, I, b.attLeft, A.res, t);
  } else {
    await db.prepare('UPDATE marches SET units = ?, fought = 1 WHERE id = ?').bind(JSON.stringify(left), A.id).run();
    await sendBack(db, I, b.attLeft, {}, t);
  }
  await tally(db, I.player_id, unitValue(lost) / WAR.killPts, { lost: countUnits(b.attLost), killed: countUnits(lost) });
  await tally(db, A.player_id, unitValue(b.attLost) / WAR.killPts, { lost: countUnits(lost), killed: countUnits(b.attLost) });
  const an = a.attacker ? a.attacker.name : '?'; const dn = d.attacker ? d.attacker.name : '?';
  const data = {
    type: 'quest', q: 'ambush', attWins: win, attacker: { name: an, town: a.attacker ? a.attacker.town : '?' }, defender: { name: dn, town: d.attacker ? d.attacker.town : '?' },
    attUnits: I.units, attLost: b.attLost, defUnits: A.units, defLost: lost, loot: win ? A.res : null, civs: [a.civ, d.civ], ...(b.healed ? { healed: b.healed } : {}),
  };
  await addReport(db, I.player_id, t, 'attack', win ? `Karavaan van ${dn} geplunderd` : `Overval op de karavaan van ${dn} mislukt`, data);
  await addReport(db, A.player_id, t, 'defense', win ? `${an} plunderde je karavaan` : `Je escorte sloeg ${an} af`, data);
  return { attWins: win };
}

// ---------- 2. De Slag om de Vallei ----------

const questTroops = async (db, id) => (await db.prepare(
  `SELECT q.id, q.player_id, q.from_town, q.units, p.name, p.team_id, p.last_seen FROM quest_troops q JOIN players p ON p.id = q.player_id WHERE q.quest_id = ? ORDER BY q.id`,
).bind(id).all()).results.map((r) => ({ ...r, units: J(r.units, {}) }));

async function arriveField(db, world, q, m, t) {
  // te laat (of afgeblazen): het leger keert terug
  if (q.status !== 'open' || t > q.start_at) return sendBack(db, m, m.units, {}, t);
  for (let i = 0; i < 6; i++) {
    const r = await db.prepare('SELECT id, units, v FROM quest_troops WHERE quest_id = ? AND player_id = ?').bind(q.id, m.player_id).first();
    const u = r ? await db.prepare('UPDATE quest_troops SET units = ?, v = v + 1 WHERE id = ? AND v = ?').bind(JSON.stringify(plus(J(r.units, {}), clean(m.units))), r.id, r.v).run()
      : await db.prepare('INSERT OR IGNORE INTO quest_troops (quest_id, player_id, from_town, units) VALUES (?, ?, ?, ?)').bind(q.id, m.player_id, m.from_town, JSON.stringify(clean(m.units))).run();
    if (u.meta.changes) { await db.prepare('DELETE FROM marches WHERE id = ?').bind(m.id).run(); return null; }
  }
  throw new GameError('Het is druk op het veld, probeer opnieuw.', 409);
}

// alle troepen op het veld naar huis (de ronde is voorbij of afgeblazen)
async function troopsHome(db, world, q, t) {
  const rows = await questTroops(db, q.id);
  if (rows.length) await sendHome(db, world, q, rows.map((r) => ({ player: r.player_id, units: r.units, res: {} })), t, [db.prepare('DELETE FROM quest_troops WHERE quest_id = ?').bind(q.id)]);
}

// 20 uur: wie staat er op het veld? Eén clan = gewonnen zonder slag, niemand = de buff verdwijnt, anders de grote slag. Zonder vaste
// clans kunnen er meer dan twee zijn: dan vechten de twee grootste legers.
async function beginField(db, world, q, now) {
  if (now < q.start_at + WAIT_ARRIVALS && await pending(db, q, q.start_at)) return;
  const rows = await questTroops(db, q.id);
  const by = {};
  for (const r of rows) (by[r.team_id] ||= []).push(r);
  const teams = Object.keys(by).map(Number).sort((a, b) => armyValue(by[b]) - armyValue(by[a]) || a - b);
  if (teams.length < 2) { await finish(db, world, q.id, teams[0] ?? null, now); return; }
  const two = teams.slice(0, 2).sort((a, b) => a - b);
  if (q.n % 4 === 1) two.reverse(); // wie van welke kant komt, wisselt per ronde (voor de slag zelf maakt het niets uit)
  const side = await Promise.all(two.map(async (tm) => {
    const chosen = q.data.cmd && by[tm].find((r) => r.player_id === q.data.cmd[tm]);
    // geen bevelhebber aangeduid (of hij is geen clanlid meer): wie de meeste troepen stuurde
    const cmd = chosen || (q.data.cmd && q.data.cmd[tm] && await db.prepare('SELECT id AS player_id, name FROM players WHERE id = ? AND team_id = ?').bind(q.data.cmd[tm], tm).first())
      || [...by[tm]].sort((a, b) => unitValue(b.units) - unitValue(a.units) || a.player_id - b.player_id)[0];
    return { team: tm, cmd: cmd.player_id, name: cmd.name };
  }));
  const { q: act, ok } = await mutateQuest(db, q.id, (x) => {
    if (x.status !== 'open') return false;
    x.status = 'active'; x.end_at = x.start_at + FB.maxMs + FB.deployMs + QUEST.field.waitMs;
    x.data = { ...x.data, side };
    return true;
  });
  if (!ok) return;
  await db.prepare(
    `UPDATE marches SET status = 'back', depart_at = 2 * ? - arrive_at, arrive_at = MAX(? + 1000, 2 * ? - depart_at), lock_until = 0
     WHERE target_kind = 'quest' AND target_id = ? AND status = 'out'`,
  ).bind(now, now, now, q.id).run();
  await makeValley(db, act, now);
  await herald(db, now, 'quest', `De Slag om de Vallei begint! ${side[0].name} en ${side[1].name} voeren het bevel. Hun clanleden kunnen live meekijken.`, true);
}
const armyValue = (list) => list.reduce((a, r) => a + unitValue(r.units), 0);

async function makeValley(db, q, now) {
  const s = q.data.side;
  await db.prepare(
    `INSERT INTO battles (march_id, att_player, def_player, target_kind, target_id, title, status, choose_until, att_mode, def_mode, created_at, updated_at)
     SELECT 0, ?, ?, 'valley', ?, 'De Slag om de Vallei', 'choose', ?, 'manual', 'manual', ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM battles WHERE target_kind = 'valley' AND target_id = ?)`,
  ).bind(s[0].cmd, s[1].cmd, q.id, now, now, now, q.id).run();
}

// de twee legers op het veld: [aanvaller, verdediger] = { team, cmd, rows, units, smithy, tech, civ, heal }
async function valleySides(db, q, t) {
  const rows = await questTroops(db, q.id);
  return Promise.all(q.data.side.map(async (s) => {
    const mine = rows.filter((r) => r.team_id === s.team);
    // smidse, onderzoek en kathedraal van de bevelhebber (zoals versterking vecht met die van de gastheer)
    const c = await db.prepare('SELECT t.state FROM towns t WHERE t.player_id = ?').bind(s.cmd).first();
    const st = c ? settleWar(J(c.state, {}), t) : null;
    return {
      ...s, rows: mine, units: mine.reduce((a, r) => plus(a, r.units), {}), smithy: st ? bLevel(st, 'smithy') : 0, tech: (st && st.tech) || null, civ: (st && st.civ) || null,
      heal: st ? healPer(bLevel(st, 'cathedral'), st.tech) : 0, clan: await teamRow(db, s.team),
    };
  }));
}

// het slagveld (de eerste peiling, of de cron-worker als niemand ze opent; zie START_GRACE in game.js)
export async function buildValley(db, world, b, now) {
  const q = await loadQuest(db, b.target_id);
  if (!q || q.status !== 'active') { b.status = 'done'; b.result = { valley: true, late: true }; b.state = null; await saveBattle(db, b, now); return; }
  const [A, D] = await valleySides(db, q, now);
  const seed = questSeed(q);
  const mid = await db.prepare('SELECT AVG(t.x) AS x, AVG(t.y) AS y FROM towns t JOIN players p ON p.id = t.player_id WHERE p.team_id = ?').bind(A.team).first();
  const state = createBattle({
    kind: 'field', even: 1, att: A.units, defGroups: [{ key: 'all', units: D.units }], campSeed: seed, dir: { x: (mid.x ?? q.x - 1) - q.x, y: (mid.y ?? q.y) - q.y },
    smithyA: A.smithy, smithyD: D.smithy, techA: A.tech, techD: D.tech, civA: A.civ, civD: D.civ, aiAtt: b.att_mode !== 'manual', aiDef: b.def_mode !== 'manual', now, wait: [true, true],
  });
  const sd = sides(A.clan.name, A.clan.color, D.clan.name, D.clan.color);
  state.meta = {
    valley: true, attInit: A.units, defInit: { all: D.units }, style: null, level: 0, view: { seed, camp: true, field: true }, att: sd.att, def: sd.def,
    cmd: { att: A.name, def: D.name }, teams: { att: A.team, def: D.team },
  };
  b.status = 'live'; b.state = state;
  await saveBattle(db, b, now);
}

// De slag is gespeeld (of verlaten: de rest wordt automatisch uitgerekend).
export async function finishValley(db, world, b, state, now, abandoned) {
  const q = await loadQuest(db, b.target_id);
  const o = battleOutcome(state);
  let r = { attWins: o.attWins, attLeft: o.attLeft, defLeft: (o.defLeft && o.defLeft.all) || {} };
  if (q && q.status === 'active') {
    if (abandoned && state.over == null) {
      const [A, D] = await valleySides(db, q, now);
      const rr = resolveBattle({ ...restCtx({ attSmithy: A.smithy, defSmithy: D.smithy, attTech: A.tech, defTech: D.tech }, state), attUnits: r.attLeft, groups: [{ key: 'all', units: r.defLeft }] });
      r = { attWins: rr.attWins, attLeft: rr.attLeft, defLeft: rr.groupsLeft[0].units };
    }
    r = await settleValley(db, world, q, r, now, { live: !abandoned, retreat: o.retreat ? 'att' : o.dretreat ? 'def' : null });
  }
  b.status = 'done';
  b.result = { valley: true, auto: abandoned, attWins: r.attWins, attLost: r.attLost || {}, defLost: r.defLost || {}, healed: r.healed || null, loot: {}, retreat: o.retreat, dretreat: o.dretreat, buff: q ? q.buff : null };
  b.state = state;
  await saveBattle(db, b, now);
}

// Uitslag verwerken: de gesneuvelden verdelen over wie troepen stuurde (volgens hoeveel hij er van die soort had), de rest naar huis.
async function settleValley(db, world, q, r, now, info = {}) {
  const S = await valleySides(db, q, now);
  const [A, D] = S;
  const b = tendWounded({
    attWins: r.attWins, attLeft: r.attLeft, attLost: subtractUnits(A.units, r.attLeft),
    groupsLeft: [{ key: 'all', units: r.defLeft }], groupsLost: [{ key: 'all', units: subtractUnits(D.units, r.defLeft) }],
  }, [A.heal, D.heal]);
  const lost = [clean(b.attLost), clean(b.groupsLost[0].units)];
  const win = b.attWins ? A : D;
  const { q: done, ok } = await mutateQuest(db, q.id, (x) => (x.status !== 'active' ? false : close(x, win.team, win.clan.name, now)));
  const out = { attWins: b.attWins, attLost: lost[0], defLost: lost[1], healed: b.healed || null };
  if (!ok) return out;
  // (de ronde is nu gesloten: enkel dit verzoek verdeelt de troepen)
  const home = []; const st = [db.prepare('DELETE FROM quest_troops WHERE quest_id = ?').bind(q.id)];
  for (const i of [0, 1]) {
    const me = S[i]; const foe = S[1 - i];
    const mine = me.rows.map((x) => ({ ...x, lost: {} }));
    for (const k of Object.keys(lost[i])) shares(lost[i][k], mine.map((x) => x.units[k] || 0)).forEach((n, j) => { if (n) mine[j].lost[k] = n; });
    const val = mine.map((x) => unitValue(x.units)); const tot = val.reduce((a, v) => a + v, 0) || 1;
    const kills = shares(countUnits(lost[1 - i]), val);
    mine.forEach((x, j) => {
      home.push({ player: x.player_id, units: subtractUnits(x.units, x.lost), res: {} });
      st.push(tallyStmt(db, x.player_id, ((unitValue(lost[1 - i]) / WAR.killPts) * val[j]) / tot, { lost: countUnits(x.lost), killed: kills[j] }));
      st.push(reportStmt(db, x.player_id, now, 'attack', `De Slag om de Vallei ${me === win ? 'gewonnen' : 'verloren'}`, {
        type: 'quest', q: 'valley', win: me === win, clan: me.clan.name, foe: foe.clan.name, cmd: me.name, foeCmd: foe.name, buff: q.buff,
        mine: { units: x.units, lost: x.lost }, units: me.units, lost: lost[i], foeUnits: foe.units, foeLost: lost[1 - i], ...info,
        fled: info.retreat ? ((info.retreat === 'att' ? 0 : 1) === i ? 'me' : 'foe') : null,
      }));
    });
  }
  await sendHome(db, world, q, home, now, st.filter(Boolean));
  await afterClose(db, world, done, now);
  return out;
}

// elke minuut zolang de slag loopt: bestaat ze nog? (vangnet: ze ging verloren, of het afronden mislukte halverwege)
async function runField(db, world, q, now) {
  const b = await db.prepare("SELECT id, status, updated_at FROM battles WHERE target_kind = 'valley' AND target_id = ? ORDER BY id DESC LIMIT 1").bind(q.id).first();
  if (b && (b.status !== 'done' || b.updated_at > now - 60000)) return;
  if (!b && now < q.start_at + 60000) { await makeValley(db, q, now); return; }
  const [A, D] = await valleySides(db, q, now);
  const r = resolveBattle({ attSmithy: A.smithy, defSmithy: D.smithy, attTech: A.tech, defTech: D.tech, attUnits: A.units, groups: [{ key: 'all', units: D.units }] });
  await settleValley(db, world, q, { attWins: r.attWins, attLeft: r.attLeft, defLeft: r.groupsLeft[0].units }, now);
}

// welke kant van de slag hoort bij deze clan? (meekijken) null = geen van beide
export async function valleyRole(db, b, teamId) {
  const q = await loadQuest(db, b.target_id);
  const i = q && q.data.side ? q.data.side.findIndex((s) => s.team === teamId) : -1;
  return i < 0 ? null : i ? 'def' : 'att';
}

// ---------- 3. De Koninklijke Karavaan ----------

export async function convoyGuards(db, id) {
  const q = await loadQuest(db, id);
  return q && q.kind === 'convoy' && q.status === 'active' ? { q, units: q.data.units } : null;
}

async function arriveConvoy(db, world, q, m, now, offer) {
  const t = m.arrive_at;
  if (m.status === 'battle') {
    // vangnet: een slag die nooit afgerond werd, wordt alsnog automatisch uitgerekend
    await db.prepare("UPDATE battles SET status = 'done', version = version + 1, updated_at = ? WHERE march_id = ? AND status != 'done'").bind(now, m.id).run();
    m.status = 'out';
    return attackConvoy(db, world, m, t);
  }
  // vecht er al iemand met de karavaan, dan wacht dit leger tot die slag gedaan is
  const busy = await db.prepare("SELECT id FROM battles WHERE target_kind = 'convoy' AND target_id = ? AND status != 'done' AND march_id != ? LIMIT 1").bind(q.id, m.id).first();
  if (busy) { await db.prepare('UPDATE marches SET arrive_at = MAX(arrive_at, ?), lock_until = ? WHERE id = ?').bind(now + 15000, now + 15000, m.id).run(); return null; }
  if (q.status === 'active' && await offer(m, questName(q))) return null;
  return attackConvoy(db, world, m, t);
}

// Een aanval op de karavaan (automatisch, of de uitslag van een live slag: override). De wachters die sneuvelen, komen niet terug.
export async function attackConvoy(db, world, m, t, override = null) {
  const p = await participants(db, m, t);
  const team = p.attacker ? p.attacker.team_id : m.team_id;
  const tm = await teamRow(db, team);
  let b = null; let groups = null; let won = false;
  const { q, ok } = await mutateQuest(db, m.target_id, (x) => {
    if (x.status !== 'active') return false;
    groups = [{ key: 'guard', units: { ...x.data.units } }];
    const ctx = { attSmithy: p.smithy, attTech: p.tech };
    b = tendWounded(override ? override.build(groups, ctx) : resolveBattle({ ...ctx, attUnits: m.units, groups }), [p.heal, 0]);
    // gewonnen (in een live slag ook als de laatste wachters op de vlucht sloegen) = de karavaan is veroverd
    if (b.attWins) b = { ...b, groupsLeft: [{ key: 'guard', units: {} }], groupsLost: [{ key: 'guard', units: { ...x.data.units } }] };
    x.data.units = clean(b.groupsLeft[0].units);
    const v = unitValue(b.groupsLost[0].units);
    if (v > 0) x.data.kills[m.player_id] = { t: team, v: ((x.data.kills[m.player_id] || {}).v || 0) + v };
    x.data.last = { ...(x.data.last || {}), [team]: t };
    won = !countUnits(x.data.units);
    return won ? close(x, team, tm.name, t) : true;
  });
  if (!ok) {
    await sendBack(db, m, override ? override.build([{ key: 'guard', units: {} }], {}).attLeft : m.units, {}, t);
    await addReport(db, m.player_id, t, 'attack', 'De Koninklijke Karavaan was er niet meer', { type: 'quest', q: 'gone', text: 'De karavaan was al verslagen of verdwenen. Je leger keert terug.' });
    return null;
  }
  const attLeft = clean(b.attLeft); const lost = clean(b.groupsLost[0].units);
  // de laatste wachters zijn verslagen: de lading wordt verdeeld volgens wie hoeveel wachters versloeg (ook bij de andere clan)
  let mine = {};
  if (won) {
    const ids = Object.keys(q.data.kills); const w = ids.map((id) => q.data.kills[id].v);
    const parts = Object.fromEntries(ids.map((id) => [id, {}]));
    for (const r of RES) shares(q.data.res[r] || 0, w).forEach((n, i) => { parts[ids[i]][r] = n; });
    // (wie de laatste klap gaf, neemt zijn deel mee met zijn leger; de anderen krijgen een karavaan)
    if (countUnits(attLeft)) mine = parts[m.player_id];
    const others = ids.map(Number).filter((id) => id !== m.player_id);
    await sendHome(db, world, { id: q.id, x: m.to_x, y: m.to_y }, ids.map(Number).filter((id) => id !== m.player_id || !countUnits(attLeft)).map((id) => ({ player: id, units: {}, res: parts[id] })), t,
      others.map((id) => reportStmt(db, id, t, 'trade', 'Jouw deel van de Koninklijke Karavaan', { type: 'quest', q: 'share', winner: tm.name, res: parts[id] })));
  }
  await sendBack(db, m, attLeft, mine, t);
  await tally(db, m.player_id, unitValue(lost) / WAR.campKillPts, { lost: countUnits(b.attLost), killed: countUnits(lost) });
  const seed = questSeed(q); const nm = questName(q);
  const replay = !override && p.attacker && !p.attacker.bot ? await saveReplay(db, {
    v: 1, kind: 'field', convoy: true, title: nm, attP: m.player_id, att: m.units, defGroups: groups, smithyA: p.smithy, smithyD: 0, techA: p.tech || null, techD: null,
    dir: { x: m.from_x - m.to_x, y: m.from_y - m.to_y }, campSeed: seed, view: { seed, camp: true, field: true }, civA: p.civ, civD: null,
    side: { att: { name: p.attacker.name, color: p.attacker.color || '#2e6fb5' }, def: { name: GUARD.name, color: GUARD.color } },
    fate: fateOf(b, groups), res: { attWins: b.attWins, attLost: b.attLost, defLost: lost, loot: mine, bounty: null, healed: b.healed || null },
  }, t, [m.player_id]) : null;
  await addReport(db, m.player_id, t, 'attack', won ? 'De Koninklijke Karavaan verslagen!' : `Aanval op de Koninklijke Karavaan: ${countUnits(lost)} wachters verslagen`, {
    type: 'quest', q: 'convoy', attWins: won, attacker: { name: p.attacker ? p.attacker.name : '?', town: p.attacker ? p.attacker.town : '?' }, defender: { name: GUARD.name, town: nm },
    attUnits: m.units, attLost: b.attLost, defUnits: groups[0].units, defLost: lost, left: countUnits(q.data.units), loot: won ? mine : null, buff: q.buff, live: !!override, replay,
    ...(b.healed ? { healed: b.healed } : {}),
  });
  if (won) await afterClose(db, world, q, t);
  return { attWins: won, attLeft, attLost: b.attLost, defLost: lost, loot: mine, bounty: null, healed: b.healed || null, replay };
}
export const GUARD = { name: 'De Koninklijke Wacht', color: '#b8860b' };

// ---------- opdrachten van spelers ----------

const homeOf = async (db, id) => { const h = await db.prepare('SELECT id, x, y, state FROM towns WHERE player_id = ?').bind(id).first(); if (h) h.state = J(h.state, {}); return h; };
const chosen = (body, not) => { const u = {}; for (const k of ARMY_UNITS) { if (not.includes(k)) continue; const v = int(body.units && body.units[k]); if (v > 0) u[k] = v; } return u; };
const takeUnits = (s, units) => {
  for (const k of Object.keys(units)) if ((s.units[k] || 0) < units[k]) throw new GameError(`Niet genoeg ${UNITS[k].name.toLowerCase()}s thuis.`);
  for (const k of Object.keys(units)) { s.units[k] -= units[k]; if (!s.units[k]) delete s.units[k]; }
};

// Naar een uitdaging: een karavaan (bouwwerk, met een escorte als je wil), een leger (veld) of een aanval (karavaan).
export async function marchToQuest({ db, world, player, now }, body, kind) {
  const q = await loadQuest(db, int(body.targetId));
  if (!q || !world.quests) throw new GameError('Deze uitdaging is er niet (meer).');
  const want = { site: 'trade', field: 'support', convoy: 'attack' }[q.kind];
  if (kind !== want) throw new GameError('Dat kan je hier niet doen.');
  const home = await homeOf(db, player.id);
  const road = buffMult(home.state.buffs, 'roads'); const tech = home.state.tech || null;
  if (q.kind === 'field' ? q.status !== 'open' : q.status !== 'active') {
    throw new GameError(q.status === 'done' ? 'Deze uitdaging is al voorbij.' : q.kind === 'field' ? 'De slag is al begonnen.' : `Deze uitdaging begint pas ${when(q.start_at)}.`);
  }
  const units = chosen(body, q.kind === 'field' ? QUEST.field.noUnits : ['noble']);
  const res = {};
  let to = { x: q.x, y: q.y }; let dur;
  if (q.kind === 'site') {
    for (const r of RES) { const v = int(body.res && body.res[r]); if (v > 0) res[r] = v; }
    if (!sumRes(res)) throw new GameError('Kies grondstoffen om te sturen.');
    const got = q.data.got[player.team_id] || {};
    for (const r of Object.keys(res)) if (res[r] > q.data.need - (got[r] || 0)) throw new GameError('Dat is meer dan je clan nog moet leveren.');
    const speed = Math.min(MARKET.merchantSpeed, countUnits(units) ? slowestSpeed(units, tech) : Infinity) * road;
    dur = travelMs(world, home, to, speed);
    if (now + dur > q.end_at) throw new GameError('Te laat: je karavaan zou pas na het einde aankomen.');
  } else {
    if (!countUnits(units)) throw new GameError('Kies troepen.');
    const speed = slowestSpeed(units, tech) * road;
    if (q.kind === 'field') {
      dur = travelMs(world, home, to, speed);
      if (now + dur > q.start_at) throw new GameError(`Te laat: dit leger zou pas na het begin van de slag aankomen (het is ${fmtDuration(dur)} onderweg).`);
    } else {
      const plan = chasePlan({ fx: q.data.from.x, fy: q.data.from.y, tx: q.data.to.x, ty: q.data.to.y, dep: q.data.dep, arr: q.data.arr }, home, speed, now, world.speed);
      if (!plan) throw new GameError('Te laat: dit leger haalt de karavaan niet meer in voor ze aan de overkant is.');
      to = { x: plan.x, y: plan.y }; dur = plan.at - now;
    }
  }
  await mutateTown(db, world, home.id, now, (s) => {
    if (q.kind === 'site') {
      const L = bLevel(s, 'market');
      if (!L) throw new GameError('Je hebt een markt nodig om karavanen te sturen.');
      const cap = shipMax(L, s.tech, s.buffs);
      if (sumRes(res) > cap) throw new GameError(`Je markt kan maximaal ${cap} per karavaan sturen.`);
      for (const r of Object.keys(res)) if (s.res[r] < res[r]) throw new GameError('Niet genoeg grondstoffen.');
    }
    takeUnits(s, units);
    for (const r of Object.keys(res)) s.res[r] -= res[r];
  });
  // één karavaan tegelijk naar het bouwwerk (in dezelfde opdracht gecontroleerd: twee tikken tegelijk lukken niet)
  const one = q.kind === 'site' ? "WHERE NOT EXISTS (SELECT 1 FROM marches WHERE player_id = ? AND target_kind = 'quest' AND target_id = ? AND kind = 'trade' AND status = 'out')" : 'WHERE ? IS NOT NULL AND ? IS NOT NULL';
  const ins = await db.prepare(
    `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y, units, res, depart_at, arrive_at, status)
     SELECT ?, ?, ?, ?, ?, ?, 'quest', ?, 0, ?, ?, ?, ?, ?, ?, 'out' ${one}`,
  ).bind(player.id, player.team_id, kind, home.id, home.x, home.y, q.id, to.x, to.y, JSON.stringify(units), JSON.stringify(res), now, now + dur, player.id, q.id).run();
  if (!ins.meta.changes) {
    await mutateTown(db, world, home.id, now, (s) => { s.units = plus(s.units, units); for (const r of Object.keys(res)) s.res[r] += res[r]; });
    throw new GameError('Je hebt al een karavaan onderweg naar het bouwwerk. Zodra die aankomt, kan je de volgende sturen.', 409);
  }
  return { ok: true, arriveAt: now + dur };
}

// een vijandelijke karavaan naar het bouwwerk onderweg overvallen
export async function sendAmbush({ db, world, player, now }, body) {
  if (curfewEnd(now)) throw new GameError(`Het is avondklok: tussen ${hourText(CURFEW.from)} en ${hourText(CURFEW.to)} kan niemand een aanval sturen, ook niet op een karavaan.`);
  const m = await db.prepare(
    "SELECT m.*, p.created_at, p.peace_until FROM marches m JOIN players p ON p.id = m.player_id WHERE m.id = ? AND m.kind = 'trade' AND m.target_kind = 'quest' AND m.status = 'out'",
  ).bind(int(body.march)).first();
  if (!m || m.arrive_at <= now) throw new GameError('Deze karavaan is niet meer onderweg.');
  if (m.team_id === player.team_id) throw new GameError('Dat is een karavaan van je eigen clan.');
  const { rel, lordTeam } = await vassalTies(db, player.id, m.player_id);
  if (rel || (lordTeam && lordTeam === m.team_id)) throw new GameError('Heer en vazal overvallen elkaars karavanen niet, en een vazal ook niet die van de clan van zijn heer.');
  if (await db.prepare("SELECT 1 AS x FROM marches WHERE kind = 'ambush' AND target_id = ? AND status = 'out'").bind(m.id).first()) throw new GameError('Er zijn al troepen onderweg naar deze karavaan.');
  const units = chosen(body, ['noble', 'ram', 'catapult']);
  if (!countUnits(units)) throw new GameError('Kies troepen.');
  const home = await homeOf(db, player.id);
  const plan = chasePlan({ fx: m.from_x, fy: m.from_y, tx: m.to_x, ty: m.to_y, dep: m.depart_at, arr: m.arrive_at }, home,
    slowestSpeed(units, home.state.tech || null) * buffMult(home.state.buffs, 'roads'), now, world.speed);
  if (!plan || plan.at >= m.arrive_at) throw new GameError('Te laat: deze troepen halen de karavaan niet meer in.');
  const why = peaceBlock(world, player, m, now, plan.at);
  if (why) throw new GameError(why);
  await mutateTown(db, world, home.id, now, (s) => takeUnits(s, units));
  await db.prepare(
    `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y,
       units, res, depart_at, arrive_at, status) VALUES (?, ?, 'ambush', ?, ?, ?, 'march', ?, ?, ?, ?, ?, '{}', ?, ?, 'out')`,
  ).bind(player.id, player.team_id, home.id, home.x, home.y, m.id, m.team_id, plan.x, plan.y, JSON.stringify(units), now, plan.at).run();
  return { ok: true, meetAt: plan.at };
}

// de bevelhebber van je clan aanduiden (elk clanlid mag; de laatste keuze telt)
export async function chooseCommander({ db, player, now }, body) {
  const p = await db.prepare('SELECT id, name, team_id, bot FROM players WHERE id = ?').bind(int(body.player)).first();
  if (!p || p.team_id !== player.team_id || p.bot) throw new GameError('Kies iemand van je eigen clan.');
  const { ok } = await mutateQuest(db, int(body.id), (x) => {
    if (x.kind !== 'field' || x.status !== 'open') return false;
    x.data.cmd = { ...(x.data.cmd || {}), [player.team_id]: p.id };
    return true;
  });
  if (!ok) throw new GameError('Een bevelhebber kiezen kan enkel tussen de aankondiging en het begin van de slag.');
  await db.prepare("INSERT INTO messages (channel, player_id, name, text, created_at) VALUES (?, 0, 'Clan', ?, ?)")
    .bind(`team:${player.team_id}`, `${player.name} duidde ${p.id === player.id ? 'zichzelf' : p.name} aan als bevelhebber voor de Slag om de Vallei.`, now).run();
  return { ok: true };
}

// eigen troepen terughalen van het veld (tot de slag begint); want = null: alles
export async function recallQuest({ db, world, player, now }, want) {
  const q = parse(await db.prepare("SELECT q.* FROM quests q JOIN quest_troops t ON t.quest_id = q.id WHERE t.player_id = ? LIMIT 1").bind(player.id).first());
  if (!q) throw new GameError('Je hebt geen troepen op het veld.');
  if (q.status !== 'open' || now >= q.start_at) throw new GameError('De slag begint: je troepen kunnen niet meer weg.');
  for (let i = 0; i < 5; i++) {
    const r = await db.prepare('SELECT id, units, v FROM quest_troops WHERE quest_id = ? AND player_id = ?').bind(q.id, player.id).first();
    if (!r) break;
    const have = J(r.units, {}); const took = pickUnits(have, want);
    if (!countUnits(took)) throw new GameError('Kies welke troepen terugkeren.');
    const left = clean(subtractUnits(have, took));
    const u = countUnits(left) ? await db.prepare('UPDATE quest_troops SET units = ?, v = v + 1 WHERE id = ? AND v = ?').bind(JSON.stringify(left), r.id, r.v).run()
      : await db.prepare('DELETE FROM quest_troops WHERE id = ? AND v = ?').bind(r.id, r.v).run();
    if (u.meta.changes) { await sendHome(db, world, q, [{ player: player.id, units: took, res: {} }], now); return { ok: true, units: took, left }; }
  }
  throw new GameError('Het is druk op het veld, probeer opnieuw.', 409);
}

// een speler wisselt van clan of verlaat het spel: zijn troepen op het veld gaan naar huis (removed: ze verdwijnen)
export async function questPlayerGone(db, world, playerId, now, removed = false) {
  const rows = (await db.prepare('SELECT t.id, t.units, q.id AS qid, q.x, q.y, q.status FROM quest_troops t JOIN quests q ON q.id = t.quest_id WHERE t.player_id = ?').bind(playerId).all()).results;
  for (const r of rows) {
    if (r.status === 'active' && !removed) continue; // de slag loopt al: die maakt hij nog mee
    const d = await db.prepare('DELETE FROM quest_troops WHERE id = ?').bind(r.id).run();
    if (d.meta.changes && !removed) await sendHome(db, world, { id: r.qid, x: r.x, y: r.y }, [{ player: playerId, units: J(r.units, {}), res: {} }], now);
  }
}

// ---------- wat de browser te zien krijgt ----------

// Alle zes de rondes (buffbord) en de stand van wat aangekondigd of bezig is. Vijandelijke legers op het veld: enkel hoeveel, niet wat.
export async function questPublic(db, world, player) {
  if (!world.quests) return null;
  const rows = (await db.prepare('SELECT * FROM quests ORDER BY n').all()).results.map(parse);
  const out = { on: world.quests, rounds: [], cur: [] };
  for (const q of rows) {
    out.rounds.push({ id: q.id, n: q.n, kind: q.kind, buff: q.buff, status: q.status, announceAt: q.announce_at, startAt: q.start_at, endAt: q.end_at, winner: q.winner_team ? { id: q.winner_team, name: q.winner_name } : null });
    if (q.status !== 'open' && q.status !== 'active') continue;
    const d = q.data; const c = { id: q.id, n: q.n, kind: q.kind, buff: q.buff, status: q.status, startAt: q.start_at, endAt: q.end_at, x: q.x, y: q.y };
    if (q.kind === 'site') {
      Object.assign(c, { need: d.need, got: d.got });
      // de karavanen van de andere clans, voor op de kaart (die van je eigen clan staan bij de legers)
      c.caravans = (await db.prepare(
        `SELECT m.id, m.from_x, m.from_y, m.to_x, m.to_y, m.depart_at, m.arrive_at, m.team_id, p.name, t.name AS town, t.id AS tid FROM marches m JOIN players p ON p.id = m.player_id JOIN towns t ON t.id = m.from_town
         WHERE m.target_kind = 'quest' AND m.target_id = ? AND m.kind = 'trade' AND m.status = 'out' AND m.team_id != ?`,
      ).bind(q.id, player.team_id).all()).results.map((m) => ({
        id: m.id, player: m.name, teamId: m.team_id, from: { id: m.tid, name: m.town, x: m.from_x, y: m.from_y }, to: { x: m.to_x, y: m.to_y }, departAt: m.depart_at, arriveAt: m.arrive_at,
      }));
    } else if (q.kind === 'field') {
      const tr = await questTroops(db, q.id);
      c.armies = {};
      for (const r of tr) c.armies[r.team_id] = (c.armies[r.team_id] || 0) + countUnits(r.units);
      c.troops = tr.filter((r) => r.team_id === player.team_id).map((r) => ({ playerId: r.player_id, player: r.name, units: r.units }));
      c.cmd = (d.cmd && d.cmd[player.team_id]) || null;
      if (d.side) c.side = d.side;
    } else Object.assign(c, { from: d.from, to: d.to, dep: d.dep || null, arr: d.arr || null, leg: d.leg, units: d.units, start: countUnits(d.start), res: d.res, kills: d.kills });
    out.cur.push(c);
  }
  return out;
}

// Wacht de slag nog op een bevelhebber? (GET /battle van een bevelhebber; zoals friendlyPresence)
export function valleyPresence(b, role, now) {
  const st = b.state;
  if (b.target_kind !== 'valley' || b.status !== 'live' || !st || !st.wait || st.v !== FB.v) return;
  const side = role === 'att' ? 0 : role === 'def' ? 1 : -1;
  if (side >= 0 && st.wait[side] && !st.q.some((x) => x.s === side && x.o && x.o.join)) queueOrder(st, side, null, { join: true });
  if (now - st.t0 < QUEST.field.waitMs) return;
  for (const s of [0, 1]) {
    if (!st.wait[s] || s === side || st.q.some((x) => x.s === s && x.o && x.o.ai)) continue;
    if (s) b.def_mode = 'auto'; else b.att_mode = 'auto'; // de computer leidt zijn leger (hij kan het nog overnemen)
    queueOrder(st, s, null, { ai: true });
  }
}
