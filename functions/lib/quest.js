// Clanuitdagingen: zes rondes, elk met één buff voor de clan die ze wint (docs/uitdagingen.md; regels in QUEST en BUFFS in
// public/shared/rules.js; tabellen quests en quest_troops, migratie 0035).
//
// - De beheerder zet ze aan (world.quests = 1, planQuests). Elke ronde: planned -> open (aangekondigd en opgemeten) -> active -> done.
//   questTick (cron, of een gewoon verzoek zonder cron) zet een ronde een stap verder; na ronde 6 is world.quests = 2.
// - site   Het Koninklijke Bouwwerk: karavanen (marches kind 'trade', target_kind 'quest') vullen de teller van hun clan. Niemand kan
//          ze onderweg tegenhouden, en een clan ziet enkel haar eigen teller en karavanen (questPublic): laat nergens iets doorsijpelen.
//          Een speler stuurt er hooguit één per 8 uur (siteWait), geteld vanaf het vertrek: zolang ze rijdt, staat dat in haar mars, daarna
//          in data.sent = { speler: vertrek }.
// - field  De Slag om de Vallei: legers (kind 'support', target_kind 'quest') wachten op het veld (quest_troops); op start_at één
//          grote open veldslag tussen twee bevelhebbers (battles.target_kind = 'valley', target_id = de ronde). De andere clan ziet tot dan niet
//          hoeveel troepen er staan (questPublic), ook niet aan de punten (QUEST_ARMY). De bevelhebber kiest een clan vanaf de aankondiging.
// - convoy De Koninklijke Karavaan: rijdt over de kaart; aanvallen (kind 'attack', target_kind 'quest') halen haar onderweg in
//          (chasePlan). Gesneuvelde wachters komen niet terug (data.units).
// - Wie wint, krijgt de buff in de stad van elk clanlid (s.buffs, handOut): zo rekenen advance() en de browser ze vanzelf mee.
// Een ronde wijzigen gaat altijd met versiecontrole (mutateQuest); wat erop volgt (legers terug, buffs, berichten) gebeurt daarna.
import {
  QUEST, BUFFS, RES, UNITS, MARCH_UNITS, MARKET, WAR, shipMax, siteShip, siteWait, buffMult, unitValue, questNeed, questGuards, nextWeekly, nextDayAt, healPer, seasonRules, fmtDuration,
} from '../../public/shared/rules.js';
import { bLevel, rates, settleWar, GameError } from '../../public/shared/sim.js';
import {
  resolveBattle, tendWounded, countUnits, subtractUnits, slowestSpeed, chasePlan, pickUnits, fateOf,
} from '../../public/shared/battle.js';
import { battleOutcome, queueOrder, FB } from '../../public/shared/fieldbattle.js';
import { lazyTerrain, evenSpot, borderRoute } from '../../public/shared/worldgen.js';
import {
  addReport, travelMs, mutateTown, participants, sendBack, saveReplay, saveBattle, sides, restCtx, prepBattle,
} from './game.js';
import { tally, tallyStmt, shares } from './stats.js';
import { herald } from './hill.js';
import { ALWAYS, guard, still, marchRow, goneRow, backRow, marchThere, reportStmt, GoneError } from './atomic.js';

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

async function saveQuest(db, q, rows = []) {
  const up = db.prepare(
    `UPDATE quests SET status = ?, announce_at = ?, start_at = ?, end_at = ?, x = ?, y = ?, data = ?, winner_team = ?, winner_name = ?, ended_at = ?, give = ?,
       version = version + 1 WHERE id = ? AND version = ?`,
  ).bind(q.status, q.announce_at, q.start_at, q.end_at ?? null, q.x ?? null, q.y ?? null, JSON.stringify(q.data || {}), q.winner_team ?? null, q.winner_name ?? null,
    q.ended_at ?? null, q.give ? 1 : 0, q.id, q.version);
  const out = await db.batch([...rows.map((row) => guard(db, row, still('quests', q.id, 'version', q.version))), up]);
  if (!out[out.length - 1].meta.changes) return false;
  q.version++;
  return true;
}
// fn past de ronde aan (false = niets bewaren); opnieuw als iemand anders net bewaarde. Geeft { q, ok }.
// also(q) = rijen in dezelfde opdracht (atomic.js), bv. het leger dat terugkeert.
async function mutateQuest(db, id, fn, also = null) {
  for (let i = 0; i < 5; i++) {
    const q = await loadQuest(db, id);
    if (!q || (await fn(q)) === false) return { q, ok: false };
    if (await saveQuest(db, q, also ? also(q) : [])) return { q, ok: true };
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

// De troepen van een speler die naar een uitdaging zijn (op het veld, of onderweg heen of terug), als kolommen in een vraag over players p.
// De punten tellen enkel wie thuis is: op de wereldkaart en de ranglijst tellen deze dus mee (withQuestArmy), anders leest de andere clan aan
// een zakkende score af hoeveel iemand naar de Slag om de Vallei stuurde.
export const QUEST_ARMY = `(SELECT json_group_array(json(units)) FROM quest_troops WHERE player_id = p.id) AS qfield,
  (SELECT json_group_array(json(units)) FROM marches WHERE player_id = p.id AND target_kind = 'quest') AS qroad`;
export function withQuestArmy(s, row) {
  for (const u of [...J(row.qfield, []), ...J(row.qroad, [])]) s.units = plus(s.units, u);
  return s;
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

// Waar op de kaart staat er iets van een uitdaging: een bouwwerk of veld dat bezig is, en elk afgewerkt bouwwerk (dat blijft staan).
// d = zo ver blijven andere dingen ervan weg (tegels; findSpot, campSpot en hillSpot).
export async function questSpots(db, not = 0) { // not = deze ronde niet meetellen
  return (await db.prepare(
    "SELECT x, y FROM quests WHERE id != ? AND x IS NOT NULL AND ((kind != 'convoy' AND status IN ('open', 'active')) OR (kind = 'site' AND status = 'done' AND winner_team IS NOT NULL))",
  ).bind(not).all()).results.map((q) => ({ ...q, d: QUEST.spotGap }));
}

// een vrije plek dicht bij het midden van de kaart, voor beide clans zo goed als even ver (evenSpot). not = de ronde die zelf verhuist.
async function middle(db, world, not = 0) {
  const terrain = lazyTerrain(world.seed, world.size);
  const taken = (await db.prepare("SELECT t.x, t.y, p.team_id AS team FROM towns t JOIN players p ON p.id = t.player_id UNION ALL SELECT x, y, NULL FROM camps").all()).results;
  const sides = seasonRules(world).clans ? [...new Set(taken.map((r) => r.team).filter(Boolean))].map((t) => taken.filter((r) => r.team === t)) : [];
  const h = await db.prepare("SELECT x, y FROM hills WHERE status = 'active' LIMIT 1").first();
  if (h) taken.push(h);
  taken.push(...await questSpots(db, not)); // het bouwwerk van dinsdag staat er woensdagavond nog als het veld aangekondigd wordt
  return evenSpot(terrain, world.size / 2, world.size / 2, taken, 3.6, sides) || { x: Math.round(world.size / 2), y: Math.round(world.size / 2) };
}

// ---------- een ronde gaat verder ----------

const when = (t) => new Date(t).toLocaleString('nl-BE', { timeZone: 'Europe/Brussels', weekday: 'long', hour: '2-digit', minute: '2-digit' });

async function announce(db, world, q, now) {
  const m = await measure(db, world, now);
  const { ok } = await mutateQuest(db, q.id, async (x) => {
    if (x.status !== 'planned') return false;
    x.status = 'open';
    if (x.kind === 'convoy') {
      const { from, to } = borderRoute(world.seed, lazyTerrain(world.seed, world.size), x.n, !!seasonRules(world).clans);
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
  const what = q.kind === 'site' ? `Wie als eerste ${fmt(q.data.need)} van elke grondstof naar het midden van de kaart brengt, wint. Karavanen ernaartoe laden dubbel zoveel.`
    : q.kind === 'field' ? 'Stuur je leger naar het veld in het midden van de kaart en duid samen een bevelhebber aan. Wie de slag wint, wint de buff.'
      : 'Een karavaan met een leger rijdt over de kaart. Wie haar laatste wachters verslaat, wint.';
  await herald(db, now, 'quest', `Clanuitdaging ${q.n} van ${QUEST.rounds.length}: ${nm}! ${what} Te winnen: de buff "${b.name}" (${b.short}). Het begint ${when(q.start_at)}.`, true);
}

// Eenmalig (ONE_OFF in relocate.js): een bouwwerk dat al aangekondigd is maar nog niet begon, vraagt voortaan `need` van elke
// grondstof en staat op de eerlijkste plek. De heraut zegt het in de chat van iedereen, met een melding.
export async function resizeSite(db, world, { n, need }, now) {
  const q0 = parse(await db.prepare("SELECT * FROM quests WHERE n = ? AND kind = 'site'").bind(n).first());
  const ready = (x) => !!x && x.status === 'open' && x.start_at > now;
  if (!ready(q0) || q0.data.need === need) return null;
  const at = await middle(db, world, q0.id);
  const { q, ok } = await mutateQuest(db, q0.id, (x) => { if (!ready(x)) return false; x.data.need = need; Object.assign(x, at); return true; });
  if (!ok) return null;
  const moved = at.x !== q0.x || at.y !== q0.y;
  await herald(db, now, 'quest', `Clanuitdaging ${n} wordt groter! ${questName(q)} vraagt geen ${fmt(q0.data.need)} maar ${fmt(need)} van elke grondstof. Elke karavaan naar het bouwwerk mag wel dubbel zoveel laden als een gewone.${
    moved ? ' De bouwplaats verhuist ook een beetje, zodat ze voor beide clans ongeveer even ver ligt.' : ''} Het begint zoals gepland: ${when(q.start_at)}.`, true);
  return { need, from: { x: q0.x, y: q0.y }, to: at };
}

// Eenmalig (ONE_OFF in relocate.js): ronde n begint pas op `to`, en elke ronde die nog moet beginnen schuift even ver mee. Wat al
// aangekondigd is, blijft staan zoals het is (plek, hoeveelheid); de rest wordt ook later aangekondigd en dus later opgemeten.
// Een vast moment in plaats van een aantal dagen: zo schuift een opdracht die halverwege stilviel nooit twee keer.
export async function delayQuests(db, world, { n, to }, now) {
  const q = await db.prepare("SELECT kind, start_at FROM quests WHERE n = ? AND status IN ('planned', 'open') AND start_at > ?").bind(n, now).first();
  const ms = q ? to - q.start_at : 0;
  if (world.quests !== 1 || ms <= 0) return null;
  const r = await db.prepare(
    `UPDATE quests SET start_at = start_at + ?, announce_at = announce_at + (CASE status WHEN 'planned' THEN ? ELSE 0 END), version = version + 1
     WHERE n >= ? AND status IN ('planned', 'open') AND start_at > ?`,
  ).bind(ms, ms, n, now).run();
  const at = new Date(to).toLocaleString('nl-BE', { timeZone: 'Europe/Brussels', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  await herald(db, now, 'quest', `Alle clanuitdagingen beginnen ${Math.round(ms / 86400000)} dagen later, zodat iedereen wat meer tijd heeft om zich voor te bereiden. ${
    questName(q)} begint nu ${at}. De nieuwe data van alle rondes staan op het buffbord.`, true);
  return { ms, rounds: r.meta.changes };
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
  const E = await db.prepare(
    `SELECT * FROM marches WHERE status = 'out' AND id != ? AND arrive_at < ?
     AND target_kind = 'quest' AND target_id = ? ORDER BY arrive_at LIMIT 1`,
  ).bind(m.id, t, m.target_id).first();
  if (E && m.status === 'out') {
    const mine = await lockMarch(db, E.id, now);
    await db.prepare('UPDATE marches SET lock_until = 0 WHERE id = ?').bind(m.id).run(); // dit leger straks opnieuw
    if (mine) await questMarch(db, world, unpack(E), now, offer);
    return null;
  }
  const q = await loadQuest(db, m.target_id);
  if (q && q.kind === 'site') return arriveSite(db, world, q, m, t);
  if (q && q.kind === 'field') return arriveField(db, world, q, m, t);
  if (q && q.kind === 'convoy') return arriveConvoy(db, world, q, m, now, offer);
  return goHome(db, m, m.units, m.res, t);
}

// terug naar huis, ook zonder soldaten (een karavaan met een lading)
async function goHome(db, m, units, res, t) { await guard(db, backRow(m, clean(units), clean(res), t)).run(); return null; }

// Iets naar de stad van spelers sturen (terugbetaling, buit, troepen van het veld): list = [{ player, units, res }], vanaf punt `at`
// (met id = de ronde). Alles in twee vragen, ook met acht spelers: more = opdrachten die in dezelfde batch meegaan. if = enkel als dit nog zo is
// (atomic.js; de marsen gaan dan voor de opdracht die dat verandert). Geeft het resultaat van de laatste opdracht.
async function sendHome(db, world, at, list, t, more = [], { if: same = ALWAYS } = {}) {
  const go = list.filter((x) => countUnits(x.units) || sumRes(x.res));
  const homes = go.length ? (await db.prepare(
    `SELECT p.id AS pid, t.id, t.x, t.y, p.team_id, json_extract(t.state, '$.buffs') AS buffs, json_extract(t.state, '$.tech') AS tech FROM towns t JOIN players p ON p.id = t.player_id WHERE p.id IN (${go.map(() => '?').join(', ')})`,
  ).bind(...go.map((x) => x.player)).all()).results : [];
  const st = [];
  for (const { player, units, res } of go) {
    const h = homes.find((x) => x.pid === player);
    if (!h) continue;
    const dur = travelMs(world, at, h, (countUnits(units) ? slowestSpeed(units, J(h.tech, null)) || 6 : MARKET.merchantSpeed) * buffMult(J(h.buffs, null), 'roads'));
    st.push(guard(db, marchRow({ player, team: h.team_id, kind: countUnits(units) ? 'return' : 'trade', from: h, tkind: 'quest', to: at, units, res: clean(res), at: t, arrive: t + dur, status: 'back' }), same));
  }
  st.push(...more);
  return st.length ? (await db.batch(st)).pop() : null;
}

// ---------- 1. Het Koninklijke Bouwwerk ----------

async function arriveSite(db, world, q0, m, t) {
  const tm = await teamRow(db, m.team_id);
  let took = {}; let won = false;
  const { q, ok } = await mutateQuest(db, q0.id, (x) => {
    took = {}; won = false;
    if (x.status !== 'active' || t > x.end_at) return false;
    const d = x.data; const got = d.got[m.team_id] || {};
    d.sent = { ...(d.sent || {}), [m.player_id]: m.depart_at }; // vanaf hier telt de wachttijd (vóór goHome: dan is de mars weg)
    for (const r of RES) { const a = Math.min(Math.max(0, d.need - (got[r] || 0)), m.res[r] || 0); if (a > 0) { took[r] = a; got[r] = (got[r] || 0) + a; } }
    if (!sumRes(took)) return true;
    d.got[m.team_id] = got; d.last[m.team_id] = t;
    d.by[m.player_id] = { ...plus({ ...(d.by[m.player_id] || {}), t: 0 }, took), t: m.team_id };
    if (RES.every((r) => (got[r] || 0) >= d.need)) { won = true; return close(x, m.team_id, tm.name, t); }
    return true;
    // wat er niet meer bij hoefde (de clan had al genoeg), keert terug, in dezelfde opdracht
  }, () => [backRow(m, clean(m.units), clean(subtractUnits(m.res, took)), t)]);
  if (!ok) await goHome(db, m, m.units, m.res, t); // het was voorbij
  if (won) await afterClose(db, world, q, t);
  return null;
}

// de verliezers krijgen een deel van hun lading terug (bij het uitzetten door de beheerder: iedereen alles)
async function refund(db, world, q, t, part) {
  const list = Object.entries(q.data.by || {}).filter(([, g]) => part >= 1 || g.t !== q.winner_team)
    .map(([pid, g]) => ({ player: Number(pid), units: {}, res: Object.fromEntries(RES.map((r) => [r, Math.floor((g[r] || 0) * part)])) }));
  await sendHome(db, world, q, list, t);
}

// ---------- 2. De Slag om de Vallei ----------

const troopRows = (db, id) => db.prepare(
  `SELECT q.id, q.player_id, q.from_town, q.units, p.name, p.team_id, p.last_seen FROM quest_troops q JOIN players p ON p.id = q.player_id WHERE q.quest_id = ? ORDER BY q.id`,
).bind(id);
const readTroops = (rows) => rows.map((r) => ({ ...r, units: J(r.units, {}) }));
const questTroops = async (db, id) => readTroops((await troopRows(db, id).all()).results);

async function arriveField(db, world, q, m, t) {
  // te laat (of afgeblazen): het leger keert terug
  if (q.status !== 'open' || t > q.start_at) return sendBack(db, m, m.units, {}, t);
  // erbij op het veld en de mars weg, in één opdracht (atomic.js)
  const there = marchThere(m); const P = [q.id, m.player_id];
  for (let i = 0; i < 6; i++) {
    const r = await db.prepare('SELECT id, units, v FROM quest_troops WHERE quest_id = ? AND player_id = ?').bind(...P).first();
    const now = JSON.stringify(r ? plus(J(r.units, {}), clean(m.units)) : clean(m.units));
    const [u] = await db.batch([
      r ? db.prepare(`UPDATE quest_troops SET units = ?, v = v + 1 WHERE id = ? AND v = ? AND ${there.sql}`).bind(now, r.id, r.v, ...there.args)
        : db.prepare(`INSERT OR IGNORE INTO quest_troops (quest_id, player_id, from_town, units) SELECT ?, ?, ?, ? WHERE ${there.sql}`).bind(...P, m.from_town, now, ...there.args),
      guard(db, goneRow(m.id), { sql: 'EXISTS (SELECT 1 FROM quest_troops WHERE quest_id = ? AND player_id = ? AND units = ?)', args: [...P, now] }),
    ]);
    if (u.meta.changes) return null;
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
    const c = leaderOf(q, tm, by[tm], (await clanMates(db, tm).all()).results);
    return { team: tm, cmd: c.id, name: c.name };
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
// Wie leidt het leger van een clan? Wie ze aanduidde (als hij nog in de clan zit), anders wie de meeste troepen stuurde: { id, name, chosen }.
// rows = haar troepen op het veld, mates = haar spelers [{ id, name }]. null = niemand aangeduid en nog geen troepen.
const clanMates = (db, team) => db.prepare('SELECT id, name FROM players WHERE team_id = ? AND bot = 0 ORDER BY id').bind(team);
function leaderOf(q, team, rows, mates) {
  const c = mates.find((p) => p.id === ((q.data.cmd || {})[team] || 0));
  if (c) return { id: c.id, name: c.name, chosen: true };
  const top = [...rows].sort((a, b) => unitValue(b.units) - unitValue(a.units) || a.player_id - b.player_id)[0];
  return top ? { id: top.player_id, name: top.name, chosen: false } : null;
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
  const o = {
    kind: 'field', even: 1, att: A.units, defGroups: [{ key: 'all', units: D.units }], campSeed: seed, dir: { x: (mid.x ?? q.x - 1) - q.x, y: (mid.y ?? q.y) - q.y },
    smithyA: A.smithy, smithyD: D.smithy, techA: A.tech, techD: D.tech, civA: A.civ, civD: D.civ, now, wait: [true, true],
  };
  const sd = sides(A.clan.name, A.clan.color, D.clan.name, D.clan.color);
  await prepBattle(db, b, now, o, {
    valley: true, attInit: A.units, defInit: { all: D.units }, style: null, level: 0, view: { seed, camp: true, field: true }, att: sd.att, def: sd.def,
    cmd: { att: A.name, def: D.name }, teams: { att: A.team, def: D.team },
  });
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
  // de lading, verdeeld volgens wie hoeveel wachters versloeg (ook bij de andere clan): { speler: { grondstof: hoeveel } }
  const spoils = (x) => {
    const ids = Object.keys(x.data.kills); const w = ids.map((id) => x.data.kills[id].v);
    const parts = Object.fromEntries(ids.map((id) => [id, {}]));
    for (const r of RES) shares(x.data.res[r] || 0, w).forEach((n, i) => { parts[ids[i]][r] = n; });
    return parts;
  };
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
  }, (x) => [backRow(m, clean(b.attLeft), won && countUnits(clean(b.attLeft)) ? spoils(x)[m.player_id] : {}, t)]); // (in dezelfde opdracht)
  if (!ok) {
    await sendBack(db, m, override ? override.build([{ key: 'guard', units: {} }], {}).attLeft : m.units, {}, t);
    await addReport(db, m.player_id, t, 'attack', 'De Koninklijke Karavaan was er niet meer', { type: 'quest', q: 'gone', text: 'De karavaan was al verslagen of verdwenen. Je leger keert terug.' });
    return null;
  }
  const attLeft = clean(b.attLeft); const lost = clean(b.groupsLost[0].units);
  // de laatste wachters zijn verslagen: de lading wordt verdeeld
  let mine = {};
  if (won) {
    const parts = spoils(q); const ids = Object.keys(parts);
    // (wie de laatste klap gaf, neemt zijn deel mee met zijn leger; de anderen krijgen een karavaan)
    if (countUnits(attLeft)) mine = parts[m.player_id];
    const others = ids.map(Number).filter((id) => id !== m.player_id);
    await sendHome(db, world, { id: q.id, x: m.to_x, y: m.to_y }, ids.map(Number).filter((id) => id !== m.player_id || !countUnits(attLeft)).map((id) => ({ player: id, units: {}, res: parts[id] })), t,
      others.map((id) => reportStmt(db, id, t, 'trade', 'Jouw deel van de Koninklijke Karavaan', { type: 'quest', q: 'share', winner: tm.name, res: parts[id] })));
  }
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
const chosen = (body, not) => { const u = {}; for (const k of MARCH_UNITS) { if (not.includes(k)) continue; const v = int(body.units && body.units[k]); if (v > 0) u[k] = v; } return u; };
const takeUnits = (s, units) => {
  for (const k of Object.keys(units)) if ((s.units[k] || 0) < units[k]) throw new GameError(`Niet genoeg ${UNITS[k].name.toLowerCase()}s thuis.`);
  for (const k of Object.keys(units)) { s.units[k] -= units[k]; if (!s.units[k]) delete s.units[k]; }
};

const tooSoon = (ms) => new GameError(`Je stuurde al een karavaan naar het bouwwerk. Dat kan maar één keer per ${MARKET.tradeGapMs / 3600000} uur${ms > 0 ? `: de volgende kan over ${fmtDuration(ms)}` : ''}.`, 409);

// Naar een uitdaging: een karavaan (bouwwerk, zonder soldaten: niemand kan ze overvallen), een leger (veld) of een aanval (karavaan).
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
  const units = q.kind === 'site' ? {} : chosen(body, q.kind === 'field' ? QUEST.field.noUnits : ['noble']);
  const res = {};
  let to = { x: q.x, y: q.y }; let dur;
  if (q.kind === 'site') {
    const wait = siteWait((q.data.sent || {})[player.id], now);
    if (wait > 0) throw tooSoon(wait);
    for (const r of RES) { const v = int(body.res && body.res[r]); if (v > 0) res[r] = v; }
    if (!sumRes(res)) throw new GameError('Kies grondstoffen om te sturen.');
    const got = q.data.got[player.team_id] || {};
    for (const r of Object.keys(res)) if (res[r] > q.data.need - (got[r] || 0)) throw new GameError('Dat is meer dan je clan nog moet leveren.');
    dur = travelMs(world, home, to, MARKET.merchantSpeed * road);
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
  // Eén karavaan per 8 uur naar het bouwwerk, in dezelfde opdracht gecontroleerd (twee tikken tegelijk lukken niet): er rijdt er geen
  // meer, en wie intussen aankwam, vertrok lang genoeg geleden. Lukt dat niet, dan blijft alles in de stad.
  const mine = "FROM marches WHERE player_id = ? AND target_kind = 'quest' AND target_id = ? AND kind = 'trade' AND status = 'out'";
  const need = q.kind !== 'site' ? null : {
    sql: `NOT EXISTS (SELECT 1 ${mine}) AND NOT EXISTS (SELECT 1 FROM quests WHERE id = ? AND json_extract(data, ?) > ?)`,
    args: [player.id, q.id, q.id, `$.sent."${player.id}"`, now - MARKET.tradeGapMs],
  };
  try {
    await mutateTown(db, world, home.id, now, (s) => {
      if (q.kind === 'site') {
        const L = bLevel(s, 'market');
        if (!L) throw new GameError('Je hebt een markt nodig om karavanen te sturen.');
        const cap = siteShip(L, s.tech, s.buffs);
        if (sumRes(res) > cap) throw new GameError(`Je markt kan maximaal ${cap} per karavaan naar het bouwwerk sturen.`);
        for (const r of Object.keys(res)) if (s.res[r] < res[r]) throw new GameError('Niet genoeg grondstoffen.');
      }
      takeUnits(s, units);
      for (const r of Object.keys(res)) s.res[r] -= res[r];
    }, () => ({ need, after: [marchRow({ player: player.id, team: player.team_id, kind, from: home, tkind: 'quest', to: { id: q.id, ...to }, units, res, at: now, arrive: now + dur })] }));
  } catch (e) {
    if (!(e instanceof GoneError)) throw e;
    const last = await db.prepare(`SELECT MAX(depart_at) AS at ${mine}`).bind(player.id, q.id).first();
    throw tooSoon(siteWait(last && last.at, now));
  }
  return { ok: true, arriveAt: now + dur };
}

// de bevelhebber van je clan aanduiden (elk clanlid mag, vanaf de aankondiging tot de slag begint; de laatste keuze telt). De clanchat meldt het.
export async function chooseCommander({ db, player, now }, body) {
  const p = await db.prepare('SELECT id, name, team_id, bot FROM players WHERE id = ?').bind(int(body.player)).first();
  if (!p || p.team_id !== player.team_id || p.bot) throw new GameError('Kies iemand van je eigen clan.');
  let same = false;
  const { ok } = await mutateQuest(db, int(body.id), (x) => {
    if (x.kind !== 'field' || x.status !== 'open' || now >= x.start_at) return false;
    same = (x.data.cmd || {})[player.team_id] === p.id;
    if (same) return false;
    x.data.cmd = { ...(x.data.cmd || {}), [player.team_id]: p.id };
    return true;
  });
  if (same) return { ok: true, same: true };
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
    const u = await sendHome(db, world, q, [{ player: player.id, units: took, res: {} }], now, [countUnits(left) ? db.prepare('UPDATE quest_troops SET units = ?, v = v + 1 WHERE id = ? AND v = ?').bind(JSON.stringify(left), r.id, r.v)
      : db.prepare('DELETE FROM quest_troops WHERE id = ? AND v = ?').bind(r.id, r.v)], { if: still('quest_troops', r.id, 'v', r.v) });
    if (u.meta.changes) return { ok: true, units: took, left };
  }
  throw new GameError('Het is druk op het veld, probeer opnieuw.', 409);
}

// een speler wisselt van clan of verlaat het spel: zijn troepen op het veld gaan naar huis (removed: ze verdwijnen)
export async function questPlayerGone(db, world, playerId, now, removed = false) {
  const rows = (await db.prepare('SELECT t.id, t.units, t.v, q.id AS qid, q.x, q.y, q.status FROM quest_troops t JOIN quests q ON q.id = t.quest_id WHERE t.player_id = ?').bind(playerId).all()).results;
  for (const r of rows) {
    if (r.status === 'active' && !removed) continue; // de slag loopt al: die maakt hij nog mee
    const del = db.prepare('DELETE FROM quest_troops WHERE id = ? AND v = ?').bind(r.id, r.v);
    if (removed) await del.run();
    else await sendHome(db, world, { id: r.qid, x: r.x, y: r.y }, [{ player: playerId, units: J(r.units, {}), res: {} }], now, [del], { if: still('quest_troops', r.id, 'v', r.v) });
  }
}

// ---------- wat de browser te zien krijgt ----------

// Alle zes de rondes (buffbord) en de stand van wat aangekondigd of bezig is. Het veld: enkel het leger van de eigen clan, en wie het leidt
// (lead). Dat een andere clan troepen stuurde, en hoeveel, blijft geheim tot de slag begint.
// Het bouwwerk: enkel wat de eigen clan leverde (got = { grondstof: hoeveel }), niets over een andere clan. built = de afgewerkte
// bouwwerken op de kaart, met de clan die ze bouwde.
export const questRows = (db) => db.prepare('SELECT * FROM quests ORDER BY n'); // (rows: al gelezen, zie /state)
export async function questPublic(db, world, player, rows0 = null) {
  if (!world.quests) return null;
  const rows = (rows0 || (await questRows(db).all()).results).map(parse);
  const out = { on: world.quests, rounds: [], cur: [], built: [] };
  for (const q of rows) {
    out.rounds.push({ id: q.id, n: q.n, kind: q.kind, buff: q.buff, status: q.status, announceAt: q.announce_at, startAt: q.start_at, endAt: q.end_at, winner: q.winner_team ? { id: q.winner_team, name: q.winner_name } : null });
    if (q.kind === 'site' && q.status === 'done' && q.winner_team && q.x != null) out.built.push({ id: q.id, n: q.n, kind: 'site', buff: q.buff, status: 'done', x: q.x, y: q.y, team: { id: q.winner_team, name: q.winner_name }, at: q.ended_at });
    if (q.status !== 'open' && q.status !== 'active') continue;
    const d = q.data; const c = { id: q.id, n: q.n, kind: q.kind, buff: q.buff, status: q.status, startAt: q.start_at, endAt: q.end_at, x: q.x, y: q.y };
    if (q.kind === 'site') {
      c.need = d.need; c.got = (d.got && d.got[player.team_id]) || {};
      c.sentAt = (d.sent && d.sent[player.id]) || 0; // vertrek van je eigen laatste karavaan die al aankwam (wachttijd)
    } else if (q.kind === 'field') {
      const [all, mates] = await db.many([troopRows(db, q.id), clanMates(db, player.team_id)]); // (één rondreis)
      const tr = readTroops(all).filter((r) => r.team_id === player.team_id);
      c.armies = { [player.team_id]: tr.reduce((a, r) => a + countUnits(r.units), 0) };
      c.troops = tr.map((r) => ({ playerId: r.player_id, player: r.name, units: r.units }));
      c.mates = mates; c.lead = leaderOf(q, player.team_id, tr, mates);
      c.cmd = c.lead && c.lead.chosen ? c.lead.id : null;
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
