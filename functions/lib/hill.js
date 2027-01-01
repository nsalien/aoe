// Koning van de Heuvel (zie HILL in public/shared/rules.js en context.md).
//
// - Op een willekeurige plek (eender waar op land, telkens in de andere helft van de kaart dan de vorige, minstens HILL.minDist
//   van elke stad; hillSpot) verschijnt een volledig uitgebouwde stad, de heuvelstad (tabel hills), bezet door de Wachters (een bot: HILL.garrison = 400 bevolking aan soldaten,
//   groeit traag terug tot het begin van die heuvelstad, hills.bot_start). Muur, torens, smidse en onderzoek staan op het maximum, ook als een speler ze houdt.
// - Aanvallen komen hooguit om de HILL.attackGapMs aan (wachtrij: insertHillAttack, atomair in één INSERT), en elke speler heeft
//   er hooguit HILL.maxAttacks tegelijk onderweg (hillAttackLimit). Wie het laatste leger in de stad verslaat, wordt koning:
//   zijn overlevenden blijven als garnizoen (hill_troops). Clanleden sturen versterking.
// - Elke clan krijgt tijd zolang ze de stad houdt (hills.times + held_since). In totaal HILL.holdMs in één ronde = een relikwie:
//   in het monument van de koning, of een clanlid met een monument dat hij kiest (anders verdwijnt de relikwie). Dan verdwijnt
//   de heuvelstad. De volgende komt HILL.afterRelicMs (24 uur) nadat die relikwie bij haar eigenaar aankwam (afterRelic;
//   world.hill_next = HILL_WAIT tot dat moment bekend is; tot 18/12/2026: 2 of 3 per week op een willekeurig moment overdag).
//   Zo gaat het door tot een clan HILL.relics relikwieën heeft (er kunnen er dus meer bestaan).
// - Relikwieën (tabel relics) kan je verplaatsen naar een clanlid met een monument (eerst 2 uur aangekondigd, iedereen krijgt
//   een melding), en stelen door een aanval op de stad te winnen (enkel met een eigen monument). Een clan met 4 wint het spel.
//   Wie in een monument aankomt (relics.stored_at), blijft daar eerst HILL.relicStayMs (48 uur) voor ze weer verplaatst kan worden.
// - Een vazal kan de heuvelstad niet aanvallen of versterken; wordt de koning vazal, dan gaat alles naar huis en is de stad leeg:
//   wie er eerst aankomt, wordt koning zonder slag.
// - Seizoen 2 (seasonRules(world), world.opts): de eerste heuvelstad verschijnt HILL.afterMonumentMs (24 uur) nadat de eerste echte
//   speler een monument heeft (firstMonumentAt; de Heraut meldt het en de aftelling start, ook 's nachts); verplaatsen = 4 uur
//   aangekondigd (niet af te blazen), daarna 24 uur blijven.
//   Met 'Relikwieën verborgen' (hiddenRelics) ziet enkel de eigen clan waar haar relikwieën liggen; een andere clan ziet een
//   relikwie pas na een aanval of verkenning van die stad (relic_intel, noteRelicIntel) en blijft ze daar zien tot ze die stad
//   opnieuw aanvalt of verkent. Verplaatsen wordt aangekondigd zonder wie of waarheen; bij een diefstal noemt de heraut enkel
//   de clan van de dief (niet wie bestolen werd of waarheen).
import {
  HILL, HILL_TECH, healPer, UNITS, CIV_IDS, COMBAT, BUILDINGS, TC_POS, WAR, unitValue, fmtDuration, seasonRules, buffMult,
} from '../../public/shared/rules.js';
import { newTownState, bLevel, settleBuilds, GameError, unitsPop } from '../../public/shared/sim.js';
import { tileIndex } from '../../public/shared/territory.js';
import { resolveBattle, countUnits, subtractUnits, slowestSpeed, fateOf, tendWounded, pickUnits } from '../../public/shared/battle.js';
import { lazyTerrain, typeAt, isBuildable, mulberry32, clanSide } from '../../public/shared/worldgen.js';
import { guard, still, marchRow, goneRow, backRow, marchThere } from './atomic.js';
import { addReport, travelMs, armyLosses, defenderReport, lossTitle } from './game.js';
import { tally, shares } from './stats.js';
import { questSpots } from './quest.js';
import { onPaper, cmdTally } from './command.js';
import { awardBattle } from './titles.js';

const J = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };
const clean = (u) => { const o = {}; for (const k of Object.keys(u || {})) if ((u[k] || 0) > 0) o[k] = u[k]; return o; };
const addU = (a, b) => { const o = { ...(a || {}) }; for (const k of Object.keys(b || {})) o[k] = (o[k] || 0) + (b[k] || 0); return o; };

// - Seizoen 4 (seasonRules(world).relicScoreMs): een relikwie die 24 uur onafgebroken in een stad van dezelfde clan ligt, verdwijnt en
//   wordt een vast punt (scoreRelics, tabel relic_points); de eerste clan met HILL.relics punten wint. Verplaatsen kan niet meer.
//   Met twee vaste clans verschijnt de heuvelstad om beurten in de helft van elke clan (halfFor).

// ---------- de heuvelstad zelf ----------

function parseHill(r) {
  if (!r) return null;
  r.bot_units = J(r.bot_units, {});
  r.bot_start = J(r.bot_start, null) || HILL.garrison; // het begingarnizoen van deze heuvelstad
  r.times = J(r.times, {});
  return r;
}

export async function activeHill(db) {
  return parseHill(await db.prepare("SELECT * FROM hills WHERE status = 'active' ORDER BY id DESC LIMIT 1").first());
}

export async function loadHill(db, id) {
  return parseHill(await db.prepare('SELECT * FROM hills WHERE id = ?').bind(id).first());
}

// het garnizoen van de Wachters op tijdstip t (groeit traag terug, nooit boven het begin van deze heuvelstad)
export function botUnitsAt(h, t) {
  if (!h || !h.bot) return {};
  const hrs = Math.max(0, (t - h.bot_at) / 3600000);
  const begin = h.bot_start || HILL.garrison;
  const out = {};
  for (const k of Object.keys(begin)) {
    const start = begin[k];
    const n = Math.min(start, Math.floor((h.bot_units[k] || 0) + start * HILL.regrow * hrs));
    if (n > 0) out[k] = n;
  }
  return out;
}

// tijd per clan in deze ronde (met de lopende periode van wie de stad nu houdt)
export function hillTimes(h, t) {
  const out = { ...(h.times || {}) };
  if (h.holder_team && h.held_since) out[h.holder_team] = (out[h.holder_team] || 0) + Math.max(0, t - h.held_since);
  return out;
}

// wanneer de clan die de stad nu houdt aan HILL.holdMs komt (als niemand ze verjaagt)
export function hillEndAt(h) {
  if (!h || !h.holder_team || !h.held_since) return null;
  return h.held_since + HILL.holdMs - ((h.times || {})[h.holder_team] || 0);
}

// verdediging van de heuvelstad (automatische slag): alles op het maximum
export const HILL_DEF = {
  wall: HILL.level,
  towerDef: 4 * BUILDINGS.tower.defense * HILL.level,
  baseDef: COMBAT.ageDef * 5 + COMBAT.villagerDef * 100,
  smithy: HILL.level,
};

// De stad zoals ze getekend wordt en waar een live slag in gebeurt: een volledig uitgebouwde stad met één muurring
// (net buiten de bouwgrond van het Kroontijdperk), 4 poorten van 2 tegels en 4 torens. Altijd dezelfde voor een heuvel.
export function hillTown(h) {
  const s = newTownState(h.created_at, h.civ);
  s.buildings[0].level = 5;
  s.buildings.find((b) => b.type === 'wall').level = HILL.level;
  s.tech = { ...HILL_TECH };
  const occ = new Set();
  const lo = -3; const hi = 14; // bouwgrond van ring 3
  const take = (x, y, n) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) occ.add(`${x + i},${y + j}`); };
  take(TC_POS.x, TC_POS.y, 2);
  // straten: een kruis door het midden (van poort tot plein) blijft vrij
  const street = (i, j) => (i >= 4 && i <= 7) || (j >= 4 && j <= 7);
  const free = (x, y, n, gap) => {
    for (let i = -gap; i < n + gap; i++) {
      for (let j = -gap; j < n + gap; j++) {
        const a = x + i; const b = y + j;
        const inside = i >= 0 && j >= 0 && i < n && j < n;
        if (inside && (a < lo || b < lo || a > hi || b > hi || street(a, b))) return false;
        if (occ.has(`${a},${b}`)) return false;
      }
    }
    return true;
  };
  // plekken: van het midden naar buiten, vast (zelfde stad in browser en server)
  const spots = [];
  for (let y = lo; y <= hi; y++) for (let x = lo; x <= hi; x++) spots.push([x, y]);
  const c = 5.5;
  spots.sort((a, b) => (Math.abs(a[0] - c) + Math.abs(a[1] - c)) - (Math.abs(b[0] - c) + Math.abs(b[1] - c)) || a[1] - b[1] || a[0] - b[0]);
  let id = 10;
  const place = (type, level, gap) => {
    const n = BUILDINGS[type].size || 1;
    for (const [x, y] of spots) {
      if (!free(x, y, n, gap)) continue;
      take(x, y, n);
      s.buildings.push({ id: id++, type, x, y, level });
      return true;
    }
    return false;
  };
  const max = (type) => BUILDINGS[type].maxLevel;
  // torens in de hoeken (hills.towers, migratie 0032, telt niet meer: de heuvelstad heeft altijd torens)
  for (const [x, y] of [[lo, lo], [hi, lo], [lo, hi], [hi, hi]]) { take(x, y, 1); s.buildings.push({ id: id++, type: 'tower', x, y, level: HILL.level }); }
  place('monument', max('monument'), 1);
  for (const type of ['barracks', 'range', 'stable', 'market', 'academy', 'guild', 'workshop', 'lodge']) place(type, max(type), 1);
  for (const type of ['smithy', 'court', 'cathedral', 'mill', 'storage', 'storage']) place(type, max(type), 0);
  for (let i = 0; i < 12; i++) place('house', max('house'), 0);
  s.nextId = id;
  // muurring met een poort (2 tegels) in het midden van elke kant
  s.walls = []; s.gates = [];
  const W0 = lo - 1; const W1 = hi + 1;
  const gate = (i, j) => ((i === 5 || i === 6) && (j === W0 || j === W1)) || ((j === 5 || j === 6) && (i === W0 || i === W1));
  for (let i = W0; i <= W1; i++) for (const j of [W0, W1]) (gate(i, j) ? s.gates : s.walls).push(tileIndex(i, j));
  for (let j = W0 + 1; j <= W1 - 1; j++) for (const i of [W0, W1]) (gate(i, j) ? s.gates : s.walls).push(tileIndex(i, j));
  return s;
}

export const hillSeed = (h) => 90000 + h.id;

// wat de browser nodig heeft om de stad te tekenen
export function hillView(h) {
  const s = hillTown(h);
  return {
    seed: hillSeed(h), civ: s.civ || null,
    buildings: s.buildings.filter((q) => !q.rp).map((x) => ({ id: x.id, type: x.type, x: x.x, y: x.y, level: x.level, ...(x.r ? { r: x.r } : {}) })), // ook de muur (niveau)
    walls: s.walls, gates: s.gates, cl: [], lots: [],
  };
}

// het garnizoen als groepen voor de slag: de Wachters, of één groep per speler (key = rij in hill_troops)
export async function hillGroups(db, h, t) {
  if (h.bot) return [{ key: 'bot', units: botUnitsAt(h, t), player: 0 }];
  const rows = (await db.prepare(
    'SELECT ht.id, ht.player_id, ht.from_town, ht.units, ht.v, p.name AS pname, p.bot, p.team_id FROM hill_troops ht JOIN players p ON p.id = ht.player_id WHERE ht.hill_id = ? ORDER BY ht.id',
  ).bind(h.id).all()).results;
  return rows.map((r) => ({ key: r.id, units: J(r.units, {}), player: r.player_id, fromTown: r.from_town, v: r.v, pname: r.pname, bot: r.bot, team: r.team_id }));
}

// de heuvel bijwerken met versiecontrole (fn past h aan; geeft false terug = niets bewaren)
async function saveHill(db, h, rows = []) {
  const up = db.prepare(
    `UPDATE hills SET bot = ?, bot_units = ?, bot_at = ?, holder_player = ?, holder_team = ?, held_since = ?, times = ?, last_at = ?,
       status = ?, ended_at = ?, winner_team = ?, winner_name = ?, version = version + 1 WHERE id = ? AND version = ?`,
  ).bind(h.bot ? 1 : 0, JSON.stringify(h.bot_units || {}), h.bot_at, h.holder_player ?? null, h.holder_team ?? null, h.held_since ?? null,
    JSON.stringify(h.times || {}), h.last_at || 0, h.status, h.ended_at ?? null, h.winner_team ?? null, h.winner_name ?? null, h.id, h.version);
  const out = await db.batch([...rows.map((row) => guard(db, row, still('hills', h.id, 'version', h.version))), up]);
  if (!out[out.length - 1].meta.changes) return false;
  h.version++;
  return true;
}

// also(h, result) = rijen in dezelfde opdracht (atomic.js), bv. het leger dat terugkeert
async function mutateHill(db, id, fn, also = null) {
  for (let i = 0; i < 4; i++) {
    const h = await loadHill(db, id);
    if (!h) return { h: null, result: null };
    const result = await fn(h);
    if (result === false) return { h, result: false };
    if (await saveHill(db, h, also ? also(h, result) : [])) return { h, result };
  }
  throw new GameError('Het is druk aan de heuvelstad, probeer opnieuw.', 409);
}

// de clan die de stad houdt verliest ze (of verlaat ze): haar tijd tot nu bijtellen
function closePeriod(h, t) {
  if (h.holder_team && h.held_since) h.times[h.holder_team] = (h.times[h.holder_team] || 0) + Math.max(0, t - h.held_since);
  h.holder_player = null; h.holder_team = null; h.held_since = null;
}

// ---------- berichten ----------

export async function herald(db, t, kind, text, push = false) {
  await db.prepare("INSERT INTO messages (channel, player_id, name, text, created_at) VALUES ('world', 0, 'Heraut', ?, ?)").bind(text, t).run();
  await db.prepare('INSERT INTO hill_log (at, kind, text, push) VALUES (?, ?, ?, ?)').bind(t, kind, text, push ? 1 : 0).run();
  // meldingen op de gsm: elk toestel met 'relikwieën' aan krijgt (in porties) de laatste gebeurtenis(sen)
  if (push) await db.prepare('UPDATE push_subs SET relic_at = COALESCE(relic_at, ?) WHERE n_relic = 1').bind(t).run();
}

const teamName = async (db, id) => (id ? ((await db.prepare('SELECT name FROM teams WHERE id = ?').bind(id).first()) || {}).name || 'een clan' : 'niemand');
const playerRow = (db, id) => db.prepare('SELECT p.id, p.name, p.team_id, p.bot, t.id AS town, t.name AS tname, t.x, t.y FROM players p LEFT JOIN towns t ON t.player_id = p.id WHERE p.id = ?').bind(id).first();

// Troepen uit de heuvelstad naar huis: de rij in hill_troops (id) wordt kleiner (left) of verdwijnt, en de mars vertrekt in dezelfde opdracht.
// v = de versie die we lazen (null = eender welke). false = de rij veranderde intussen: er gebeurde niets.
async function sendHome(db, world, h, row, units, t, id, { left = null, v = null } = {}) {
  const home = countUnits(units) > 0 && await db.prepare("SELECT t.id, t.x, t.y, p.team_id, json_extract(t.state, '$.buffs') AS buffs, json_extract(t.state, '$.tech') AS tech FROM towns t JOIN players p ON p.id = t.player_id WHERE t.id = ?").bind(row.fromTown ?? row.from_town).first();
  const same = v == null ? { sql: 'EXISTS (SELECT 1 FROM hill_troops WHERE id = ?)', args: [id] } : still('hill_troops', id, 'v', v);
  const ver = v == null ? '' : ' AND v = ?'; const va = v == null ? [] : [v];
  const out = await db.batch([
    ...(home ? [guard(db, marchRow({
      player: row.player ?? row.player_id, team: home.team_id, kind: 'return', from: home, tkind: 'hill', to: h, units, at: t, status: 'back',
      arrive: t + travelMs(world, h, home, (slowestSpeed(units, J(home.tech, null)) || 6) * buffMult(J(home.buffs, null), 'roads')),
    }), same)] : []),
    left && countUnits(left) > 0 ? db.prepare(`UPDATE hill_troops SET units = ?, v = v + 1 WHERE id = ?${ver}`).bind(JSON.stringify(left), id, ...va)
      : db.prepare(`DELETE FROM hill_troops WHERE id = ?${ver}`).bind(id, ...va),
  ]);
  return !!out[out.length - 1].meta.changes;
}

// troepen erbij in de heuvelstad (één rij per speler)
// en in dezelfde opdracht de mars weg (m: het leger dat aankomt, atomic.js)
async function addTroops(db, h, m, units) {
  const there = marchThere(m); const add = clean(units); const P = [h.id, m.player_id];
  if (countUnits(add) <= 0) { await guard(db, goneRow(m.id)).run(); return; }
  for (let i = 0; i < 6; i++) {
    const r = await db.prepare('SELECT id, units, v FROM hill_troops WHERE hill_id = ? AND player_id = ?').bind(...P).first();
    const now = JSON.stringify(r ? addU(J(r.units, {}), add) : add);
    const [a] = await db.batch([
      r ? db.prepare(`UPDATE hill_troops SET units = ?, v = v + 1 WHERE id = ? AND v = ? AND ${there.sql}`).bind(now, r.id, r.v, ...there.args)
        : db.prepare(`INSERT OR IGNORE INTO hill_troops (hill_id, player_id, from_town, units) SELECT ?, ?, ?, ? WHERE ${there.sql}`).bind(...P, m.from_town, now, ...there.args),
      guard(db, goneRow(m.id), { sql: 'EXISTS (SELECT 1 FROM hill_troops WHERE hill_id = ? AND player_id = ? AND units = ?)', args: [...P, now] }),
    ]);
    if (a.meta.changes) return;
  }
}

// verliezen van een speler in de heuvelstad aftrekken (met versiecontrole, opnieuw proberen bij een wijziging)
async function loseTroops(db, rowId, lost) {
  for (let i = 0; i < 5; i++) {
    const r = await db.prepare('SELECT id, units, v FROM hill_troops WHERE id = ?').bind(rowId).first();
    if (!r) return {};
    const left = clean(subtractUnits(J(r.units, {}), lost));
    const u = countUnits(left) <= 0
      ? await db.prepare('DELETE FROM hill_troops WHERE id = ? AND v = ?').bind(r.id, r.v).run()
      : await db.prepare('UPDATE hill_troops SET units = ?, v = v + 1 WHERE id = ? AND v = ?').bind(JSON.stringify(left), r.id, r.v).run();
    if (u.meta.changes) return left;
  }
  return {};
}

// Wie is koning? Heeft de koning zelf geen troepen meer in de stad, dan het clanlid met de meeste; is niemand van de clan er
// nog, dan is de stad leeg (de tijd van de clan stopt).
async function refreshHolder(db, h, t) {
  if (h.bot || !h.holder_team) return;
  const rows = (await db.prepare('SELECT ht.player_id, ht.units, p.team_id FROM hill_troops ht JOIN players p ON p.id = ht.player_id WHERE ht.hill_id = ?').bind(h.id).all()).results
    .map((r) => ({ id: r.player_id, team: r.team_id, pop: Object.entries(J(r.units, {})).reduce((a, [k, n]) => a + ((UNITS[k] && UNITS[k].pop) || 1) * n, 0) }))
    .filter((r) => r.pop > 0 && r.team === h.holder_team);
  if (rows.some((r) => r.id === h.holder_player)) return;
  if (!rows.length) { closePeriod(h, t); return; }
  rows.sort((a, b) => b.pop - a.pop || a.id - b.id);
  h.holder_player = rows[0].id;
}

// ---------- wachtrij: hooguit één aanval per HILL.attackGapMs ----------

// de vroegste aankomst vanaf 'natural' die minstens HILL.attackGapMs van elke andere aanval (en de vorige) ligt
export function slotAfter(taken, natural, gap = HILL.attackGapMs) {
  const list = taken.filter((x) => x > 0).sort((a, b) => a - b);
  let at = natural;
  for (let moved = true; moved;) {
    moved = false;
    for (const x of list) if (Math.abs(at - x) < gap) { at = x + gap; moved = true; }
  }
  return at;
}

export async function hillQueue(db, h) {
  const rows = (await db.prepare(
    "SELECT arrive_at FROM marches WHERE target_kind = 'hill' AND target_id = ? AND kind = 'attack' AND status IN ('out', 'battle')",
  ).bind(h.id).all()).results;
  return [...rows.map((r) => r.arrive_at), h.last_at || 0].filter((x) => x > 0).sort((a, b) => a - b);
}

// Per speler hooguit HILL.maxAttacks aanvallen tegelijk onderweg (of in een slag) naar de heuvelstad. Geeft null als er nog
// een bij kan, anders de uitleg voor de speler. Aanvallen die er al waren voor de limiet (13/12), blijven gewoon onderweg.
export async function hillAttackLimit(db, h, playerId, now) {
  const rows = (await db.prepare(
    "SELECT arrive_at, status FROM marches WHERE player_id = ? AND target_kind = 'hill' AND target_id = ? AND kind = 'attack' AND status IN ('out', 'battle')",
  ).bind(playerId, h.id).all()).results;
  if (rows.length < HILL.maxAttacks) return null;
  const max = HILL.maxAttacks;
  const fighting = rows.some((r) => r.status === 'battle');
  const first = Math.min(...rows.map((r) => r.arrive_at));
  const when = fighting ? 'Zodra je slag daar voorbij is, kan je een nieuwe sturen.'
    : `Zodra een ervan aangekomen en uitgevochten is, kan je een nieuwe sturen (de eerste komt aan over ${fmtDuration(Math.max(0, first - now))}).`;
  return `Je hebt al ${rows.length} aanvallen onderweg naar ${h.name}. Meer dan ${max} tegelijk kan niet, zodat iedereen een plaats in de wachtrij krijgt. ${when}`;
}

// Een aanval op de heuvelstad in de wachtrij zetten. Atomair: de INSERT gebeurt enkel als er (nog altijd) geen andere aanval
// binnen 15 minuten aankomt en de speler er nog geen HILL.maxAttacks onderweg heeft; D1 voert schrijfopdrachten één voor één
// uit, dus twee verzoeken tegelijk krijgen nooit hetzelfde moment (en samen nooit meer dan de limiet). Lukt het niet (iemand
// was net sneller), dan het volgende vrije moment; zit de speler aan zijn limiet, dan een fout.
// via({ need, after }) = het leger vertrekt in dezelfde opdracht als de stad (saveTown in game.js); geeft null als de plek in de rij intussen weg
// was. Zonder via: enkel de mars (bots).
export async function insertHillAttack(db, h, v, natural, via = null) {
  const gap = HILL.attackGapMs;
  for (let i = 0; i < 8; i++) {
    const at = slotAfter(await hillQueue(db, h), natural, gap);
    const row = marchRow({ player: v.player, team: v.team, kind: 'attack', from: { id: v.town, x: v.x, y: v.y }, tkind: 'hill', tteam: h.holder_team || 0, to: h, units: v.units, at: v.now, arrive: at, mode: v.mode || null });
    const free = {
      sql: `NOT EXISTS (SELECT 1 FROM marches WHERE target_kind = 'hill' AND target_id = ? AND kind = 'attack'
                         AND status IN ('out', 'battle') AND arrive_at > ? AND arrive_at < ?)
         AND NOT EXISTS (SELECT 1 FROM hills WHERE id = ? AND last_at > ?)
         AND (SELECT COUNT(*) FROM marches WHERE player_id = ? AND target_kind = 'hill' AND target_id = ? AND kind = 'attack'
              AND status IN ('out', 'battle')) < ?`,
      args: [h.id, at - gap, at + gap, h.id, at - gap, v.player, h.id, HILL.maxAttacks],
    };
    const r = via ? await via({ need: free, after: [row] }) : await guard(db, row, free).run();
    if (r && r.meta.changes) return { id: r.meta.last_row_id, arriveAt: at };
    const full = await hillAttackLimit(db, h, v.player, v.now);
    if (full) throw new GameError(full, 409);
    h.last_at = ((await db.prepare('SELECT last_at FROM hills WHERE id = ?').bind(h.id).first()) || {}).last_at || h.last_at;
  }
  throw new GameError('Het is druk aan de heuvelstad, probeer opnieuw.', 409);
}

// ---------- verschijnen, rondes, relikwieën (elke minuut via de cron, anders bij verzoeken) ----------

// Waar komt de volgende heuvelstad? Eender waar op land (minstens HILL.minDist van elke stad, niet op een roverskamp),
// maar telkens in de andere helft van de kaart dan de vorige: links of rechts zoals je de kaart ziet (halfOf). Is daar
// geen plek, dan in de eerste helft. Willekeurig, maar vast per wereld en ronde.
export const halfOf = (x, y) => (x < y ? 0 : 1);
// Twee vaste clans (seizoen 4): de helften zijn die van de clans, zodat de heuvelstad om beurten bij elke clan in de buurt ligt.
export const halfFor = (world) => (seasonRules(world).clans ? (x, y) => clanSide(world.seed, world.size, x, y) : halfOf);

export function hillSpot(world, terrain, towns, camps, round, prevHalf = -1) {
  const size = world.size; const e = HILL.edge; const halfAt = halfFor(world);
  const pick = mulberry32(((world.seed ^ 0x6c3a) + round * 104729) >>> 0);
  const want = prevHalf === 0 || prevHalf === 1 ? 1 - prevHalf : (pick() < 0.5 ? 0 : 1);
  for (const half of [want, 1 - want]) {
    for (const minD of [HILL.minDist, 5, 4]) {
      const cands = [];
      for (let y = e; y < size - e; y++) {
        for (let x = e; x < size - e; x++) {
          if (halfAt(x, y) !== half) continue;
          if (towns.some((p) => Math.hypot(p.x - x, p.y - y) < minD)) continue;
          if (camps.some((p) => Math.hypot(p.x - x, p.y - y) < (p.d || 2.5)) || !isBuildable(typeAt(terrain, x, y))) continue;
          cands.push({ x, y, half });
        }
      }
      if (cands.length) return cands[Math.floor(pick() * cands.length)];
    }
  }
  return null;
}

// ---------- wanneer: 24 uur nadat de relikwie van de vorige ronde bij haar eigenaar aankwam ----------

const HOUR = 3600000;

// world.hill_next = HILL_WAIT: er was al een heuvelstad en de volgende wacht op haar relikwie (de heuvelstad staat er nog,
// of de relikwie is nog niet in een monument aangekomen). 0 = de eerste heuvelstad (nog) niet gepland, > 0 = het moment.
export const HILL_WAIT = -1;

// Sinds 18/12/2026 (gevraagd): een nieuwe heuvelstad verschijnt HILL.afterRelicMs (24 uur) nadat de relikwie van de vorige
// ronde in het monument van haar eigenaar aankwam. Reist ze nog, dan staat haar aankomst al vast (arrive_at). Ging ze
// verloren (niemand van de clan had een monument), dan telt het einde van die ronde. Kiest de koning nog wie ze krijgt,
// of staat de heuvelstad er nog: 0 (nog niet bekend). Zet het moment in world.hill_next zodra het bekend is.
export async function afterRelic(db, world) {
  const r = await db.prepare(
    `SELECT h.status AS hs, h.ended_at, r.status, r.arrive_at, r.stored_at FROM hills h LEFT JOIN relics r ON r.round = h.round
     WHERE h.id = (SELECT MAX(id) FROM hills)`,
  ).first();
  if (!r) return 0;
  if (r.hs === 'active' || r.status === 'choose') return 0;
  let at;
  if (!r.status) at = (r.ended_at || 0) + HILL.afterRelicMs; // verloren
  else if (r.status === 'moving' && !r.stored_at) at = r.arrive_at + HILL.afterRelicMs; // nog op weg naar haar eerste monument
  else at = (r.stored_at || r.arrive_at || r.ended_at || 0) + HILL.afterRelicMs;
  const u = await db.prepare('UPDATE world SET hill_next = ? WHERE id = 1 AND hill_next = ?').bind(at, HILL_WAIT).run();
  if (!u.meta.changes) at = ((await db.prepare('SELECT hill_next FROM world WHERE id = 1').first()) || {}).hill_next || 0;
  if (world) world.hill_next = at;
  return at === HILL_WAIT ? 0 : at;
}

// Wat de browser toont over de volgende heuvelstad (als er geen staat): next = moment (of null), monument = de eerste wacht op
// het eerste monument (seizoen 2), relic = de volgende wacht op de relikwie. Met verborgen relikwieën verschijnt het moment pas
// als de relikwie aangekomen is: anders verraadt het (aankomst + 24 uur) hoe ver ze reist, en dus naar welk monument.
export function hillNext(world, now) {
  if (world.hill_next === HILL_WAIT) return { next: null, monument: false, relic: true };
  const next = hillFirstAt(world);
  if (next && seasonRules(world).hiddenRelics && now < next - HILL.afterRelicMs) return { next: null, monument: false, relic: true };
  return { next, monument: !world.hill_next && seasonRules(world).firstOnMonument, relic: false };
}

// Wanneer de volgende heuvelstad verschijnt (zoals de browser het toont). null = nog niet bekend: in seizoen 2 wacht de eerste
// heuvelstad op het eerste monument.
export function hillFirstAt(world) {
  if (world.hill_next === HILL_WAIT) return null;
  if (world.hill_next) return world.hill_next;
  if (seasonRules(world).firstOnMonument) return null;
  return world.start_at < HILL.kickoff ? HILL.kickoff : world.start_at + HILL.firstMs;
}

// Seizoen 2: welke echte speler (geen computerspeler) heeft als eerste een monument? { at, name }: at = 0 als er al een staat
// (wanneer het klaar was, weten we niet meer), anders het einde van de vroegste bouw van een monument (kan nog in de toekomst
// liggen); null als niemand er een bouwt. In SQL (zonder elke stad in JavaScript te lezen): enkel steden waarvan de toestand
// een monument noemt, en daarin het gebouw (niveau) en zijn bouw (builds: bid, end).
export async function firstMonumentAt(db) {
  const r = await db.prepare(
    `SELECT p.name, MIN(CASE WHEN json_extract(b.value, '$.level') >= 1 THEN 0 ELSE
       (SELECT MIN(json_extract(j.value, '$.end')) FROM json_each(t.state, '$.builds') j
        WHERE json_extract(j.value, '$.bid') = json_extract(b.value, '$.id')) END) AS at
     FROM towns t JOIN players p ON p.id = t.player_id JOIN json_each(t.state, '$.buildings') b
     WHERE p.bot = 0 AND t.state LIKE '%"type":"monument"%' AND json_extract(b.value, '$.type') = 'monument'
     GROUP BY t.id HAVING at IS NOT NULL ORDER BY at LIMIT 1`,
  ).first();
  return r && r.at != null ? { at: Number(r.at), name: r.name } : null;
}

// Wacht de eerste heuvelstad nog op het eerste monument? Kijk of er intussen een is: dan begint de aftelling, en verschijnt ze
// HILL.afterMonumentMs (24 uur) later (gevraagd 22/12; van 14/12 tot dan meteen). De cron kijkt elke minuut, dus 'nu' is op een
// minuut na het moment dat het monument klaar was. Staat het moment er eenmaal, dan verandert het niet meer.
async function waitForMonument(db, world, now) {
  const first = await firstMonumentAt(db);
  if (!first || first.at > now) return 0;
  const next = now + HILL.afterMonumentMs;
  const r = await db.prepare('UPDATE world SET hill_next = ? WHERE id = 1 AND hill_next = 0').bind(next).run();
  if (!r.meta.changes) return ((await db.prepare('SELECT hill_next FROM world WHERE id = 1').first()) || {}).hill_next || 0;
  world.hill_next = next;
  await herald(db, now, 'monument', `${first.name} bouwde het eerste monument van de wereld! De eerste heuvelstad verschijnt over ${HILL.afterMonumentMs / HOUR} uur.`, true);
  return next;
}

async function spawnHill(db, world, now) {
  const last = await db.prepare('SELECT round, x, y FROM hills ORDER BY id DESC LIMIT 1').first();
  const round = ((last && last.round) || 0) + 1;
  const terrain = lazyTerrain(world.seed, world.size);
  const towns = (await db.prepare('SELECT x, y FROM towns').all()).results;
  const camps = [...(await db.prepare('SELECT x, y FROM camps').all()).results, ...(world.quests ? await questSpots(db) : [])]; // (en niet op een bouwwerk van een clanuitdaging)
  const spot = hillSpot(world, terrain, towns, camps, round, last ? halfFor(world)(last.x, last.y) : -1);
  if (!spot) { await db.prepare('UPDATE world SET hill_next = ? WHERE id = 1').bind(now + HILL.gapMs).run(); return null; }
  const civ = CIV_IDS[(world.seed + round * 7) % CIV_IDS.length];
  const name = HILL.names[(round - 1) % HILL.names.length];
  const r = await db.prepare(
    `INSERT INTO hills (round, name, x, y, civ, status, bot, bot_units, bot_start, bot_at, times, last_at, created_at)
     SELECT ?, ?, ?, ?, ?, 'active', 1, ?, ?, ?, '{}', 0, ? WHERE NOT EXISTS (SELECT 1 FROM hills WHERE status = 'active')`,
  ).bind(round, name, spot.x, spot.y, civ, JSON.stringify(HILL.garrison), JSON.stringify(HILL.garrison), now, now).run();
  if (!r.meta.changes) return null;
  // de volgende: 24 uur nadat de relikwie van deze ronde bij haar eigenaar aankwam (afterRelic)
  await db.prepare('UPDATE world SET hill_next = ? WHERE id = 1').bind(HILL_WAIT).run();
  world.hill_next = HILL_WAIT;
  await herald(db, now, 'spawn', `${name} is verschenen op (${spot.x}, ${spot.y})! De Wachters verdedigen de stad met een enorm leger. `
    + `Wie hun laatste leger verslaat, wordt koning. Een clan die de stad in totaal 24 uur houdt, verdient een relikwie.`, true);
  return round;
}

// monumenten van een clan (en van één speler): [{ player, town, x, y, level, name, bot }]
async function clanMonuments(db, teamId, t) {
  const rows = (await db.prepare(
    'SELECT p.id AS player, p.name, p.bot, t.id AS town, t.name AS tname, t.x, t.y, t.state FROM players p JOIN towns t ON t.player_id = p.id WHERE p.team_id = ?',
  ).bind(teamId).all()).results;
  return rows.map((r) => ({ player: r.player, name: r.name, bot: r.bot, town: r.town, tname: r.tname, x: r.x, y: r.y, level: bLevel(settleBuilds(J(r.state, { buildings: [] }), t), 'monument') }))
    .filter((r) => r.level >= 1)
    .sort((a, b) => b.level - a.level || a.player - b.player);
}

export async function monumentLevel(db, townId, t) {
  const r = await db.prepare('SELECT state FROM towns WHERE id = ?').bind(townId).first();
  return r ? bLevel(settleBuilds(J(r.state, { buildings: [] }), t), 'monument') : 0;
}

// een relikwie vertrekt naar een monument (zichtbaar op de kaart)
async function sendRelic(db, world, relicId, from, to, t) {
  const dur = travelMs(world, from, to, HILL.relicSpeed);
  await db.prepare(
    `UPDATE relics SET status = 'moving', player_id = ?, to_player = ?, to_town = ?, town_id = NULL, from_x = ?, from_y = ?, to_x = ?, to_y = ?,
       depart_at = ?, arrive_at = ?, until = NULL, march_id = NULL WHERE id = ?`,
  ).bind(to.player, to.player, to.town, from.x, from.y, to.x, to.y, t, t + dur, relicId).run();
  return t + dur;
}

// einde van een ronde: de clan hield de stad HILL.holdMs (op tijdstip endAt)
async function endRound(db, world, h, endAt) {
  const team = h.holder_team; const king = h.holder_player;
  const tname = await teamName(db, team);
  h.times[team] = HILL.holdMs;
  Object.assign(h, { status: 'done', ended_at: endAt, winner_team: team, winner_name: tname, held_since: null });
  if (!(await saveHill(db, h))) return false;
  // iedereen in de stad gaat naar huis
  const groups = await hillGroups(db, { ...h, bot: 0 }, endAt);
  for (const g of groups) await sendHome(db, world, h, g, g.units, endAt, g.key);
  await db.prepare('DELETE FROM hill_troops WHERE hill_id = ?').bind(h.id).run();
  // legers die nog onderweg waren naar deze heuvelstad, keren om
  await db.prepare(`UPDATE marches SET status = 'back', arrive_at = ? + MAX(1000, MIN(?, arrive_at) - depart_at), depart_at = ?, lock_until = 0
    WHERE status = 'out' AND target_kind = 'hill' AND target_id = ?`).bind(endAt, endAt, endAt, h.id).run();
  // de volgende heuvelstad: 24 uur nadat de relikwie bij haar eigenaar aankomt (hieronder, afterRelic)
  const wrow = await db.prepare('SELECT opts FROM world WHERE id = 1').first();
  await db.prepare('UPDATE world SET hill_next = ? WHERE id = 1').bind(HILL_WAIT).run();
  if (world) world.hill_next = HILL_WAIT;
  // de relikwie
  const kp = king ? await playerRow(db, king) : null;
  const mons = await clanMonuments(db, team, endAt);
  const own = kp && mons.find((x) => x.player === kp.id);
  const ins = await db.prepare("INSERT INTO relics (round, status, player_id, from_x, from_y, created_at) VALUES (?, 'choose', ?, ?, ?, ?)")
    .bind(h.round, king, h.x, h.y, endAt).run();
  const rid = ins.meta.last_row_id;
  const { hiddenRelics: hidden, relicScoreMs } = seasonRules(world || wrow);
  let msg;
  if (own || (mons.length && (!kp || kp.bot))) {
    // de koning heeft zelf een monument (of is een computerspeler / weg): meteen op weg
    const to = own || mons[0];
    await sendRelic(db, world, rid, h, to, endAt);
    msg = hidden ? `${tname} hield ${h.name} 24 uur: de clan verdient een relikwie! Ze reist in het geheim naar een monument van de clan.`
      : `${tname} hield ${h.name} 24 uur: de clan verdient een relikwie! Ze reist naar het monument van ${to.name} in ${to.tname}.`;
  } else if (mons.length) {
    await db.prepare('UPDATE relics SET until = ? WHERE id = ?').bind(endAt + HILL.chooseMs, rid).run();
    msg = hidden ? `${tname} hield ${h.name} 24 uur: de clan verdient een relikwie! De clan kiest in welk monument ze komt.`
      : `${tname} hield ${h.name} 24 uur: de clan verdient een relikwie! ${kp ? kp.name : 'De koning'} kiest welk clanlid ze in zijn monument krijgt.`;
    if (kp) {
      await addReport(db, kp.id, endAt, 'info', 'Kies wie de relikwie krijgt', {
        type: 'info', text: `Je clan hield ${h.name} 24 uur: een relikwie! Je hebt zelf geen monument. Kies binnen het uur een clanlid met een monument (bij je relikwie in het stadsoverzicht of op de kaart). Kies je niet, dan gaat ze naar het grootste monument.`,
      });
    }
  } else {
    await db.prepare('DELETE FROM relics WHERE id = ?').bind(rid).run();
    msg = `${tname} hield ${h.name} 24 uur, maar niemand van de clan heeft een monument: de relikwie gaat verloren.`;
  }
  if (relicScoreMs && mons.length) msg += ` Ligt ze ${relicScoreMs / 3600000} uur onafgebroken in een stad van dezelfde clan, dan wordt ze een vast punt.`;
  await herald(db, endAt, 'round', msg, true);
  await afterRelic(db, world); // reist de relikwie al (of ging ze verloren), dan staat het moment van de volgende nu vast
  return true;
}

// is de ronde voorbij (24 uur gehaald)? geeft de heuvel terug, of null als ze verdween
export async function settleHill(db, world, h, t) {
  for (let i = 0; i < 3 && h && h.status === 'active'; i++) {
    const end = hillEndAt(h);
    if (end == null || end > t) return h;
    if (await endRound(db, world, h, end)) return null;
    h = await loadHill(db, h.id);
  }
  return h && h.status === 'active' ? h : null;
}

// relikwieën die aan de beurt zijn: aangekondigde verplaatsingen vertrekken, onderweg komen ze aan, de koning koos niet
async function relicsDue(db, world, now) {
  const { hiddenRelics: hidden, relicScoreMs } = seasonRules(world); // verborgen: geen heraut bij vertrek of aankomst (niemand weet waarheen)
  const rows = (await db.prepare(
    `SELECT * FROM relics WHERE (status = 'prep' AND until <= ?) OR (status = 'moving' AND arrive_at <= ?) OR (status = 'choose' AND until <= ?)
     ORDER BY id LIMIT 4`,
  ).bind(now, now, now).all()).results;
  for (const r of rows) {
    if (r.status === 'prep') {
      const from = await playerRow(db, r.player_id);
      const to = r.to_player ? await playerRow(db, r.to_player) : null;
      const ok = from && to && to.town === r.to_town && to.team_id === from.team_id && await monumentLevel(db, to.town, r.until) >= 1;
      if (!ok) {
        await db.prepare("UPDATE relics SET status = 'stored', to_player = NULL, to_town = NULL, until = NULL WHERE id = ? AND status = 'prep'").bind(r.id).run();
        if (from) await addReport(db, from.id, r.until, 'info', 'Verplaatsing van de relikwie gaat niet door', { type: 'hill', text: 'De relikwie bleef in je monument: het clanlid heeft geen monument meer of zit niet meer in je clan.' });
        continue;
      }
      const c = await db.prepare("UPDATE relics SET status = 'moving' WHERE id = ? AND status = 'prep'").bind(r.id).run();
      if (!c.meta.changes) continue;
      await sendRelic(db, world, r.id, { x: from.x, y: from.y }, { player: to.id, town: to.town, x: to.x, y: to.y }, r.until);
      if (!hidden) await herald(db, r.until, 'move', `Een relikwie vertrekt uit ${from.tname} (${from.name}) naar ${to.tname} (${to.name}).`, false);
    } else if (r.status === 'moving') {
      const to = r.to_player ? await playerRow(db, r.to_player) : null;
      if (!to || to.town !== r.to_town) {
        const d = await db.prepare("DELETE FROM relics WHERE id = ? AND status = 'moving'").bind(r.id).run();
        if (d.meta.changes) await herald(db, r.arrive_at, 'lost', 'Een relikwie ging onderweg verloren: haar nieuwe thuis bestaat niet meer.', true);
        continue;
      }
      const c = await db.prepare("UPDATE relics SET status = 'stored', town_id = ?, player_id = ?, to_player = NULL, to_town = NULL, stored_at = ? WHERE id = ? AND status = 'moving'")
        .bind(to.town, to.id, r.arrive_at, r.id).run();
      if (!c.meta.changes) continue;
      if (!hidden) await herald(db, r.arrive_at, 'arrive', `Een relikwie is aangekomen in het monument van ${to.name} (${to.tname}).`, false);
      await checkWinner(db, world, r.arrive_at);
    } else if (r.status === 'choose') {
      const king = r.player_id ? await playerRow(db, r.player_id) : null;
      const mons = king ? await clanMonuments(db, king.team_id, r.until) : [];
      if (!mons.length) {
        const d = await db.prepare("DELETE FROM relics WHERE id = ? AND status = 'choose'").bind(r.id).run();
        if (d.meta.changes) await herald(db, r.until, 'lost', 'Een relikwie ging verloren: niemand van de clan had een monument.', true);
        continue;
      }
      const c = await db.prepare("UPDATE relics SET status = 'moving' WHERE id = ? AND status = 'choose'").bind(r.id).run();
      if (!c.meta.changes) continue;
      await sendRelic(db, world, r.id, { x: r.from_x, y: r.from_y }, mons[0], r.until);
      if (!hidden) await herald(db, r.until, 'move', `De relikwie reist naar het monument van ${mons[0].name} (${mons[0].tname}).`, false);
    }
  }
  if (relicScoreMs) await scoreRelics(db, world, now, relicScoreMs);
}

// Seizoen 4: een relikwie die ms onafgebroken in een stad van dezelfde clan lag (stored_at + ms), wordt een vast punt: de rij in
// relics verdwijnt en relic_points krijgt er een (hooguit één per ronde). stored_at begint opnieuw bij elke aankomst, dus ook bij
// een dief. Een aanval die vóór dat moment aankwam maar nog niet uitgevochten of verwerkt is, houdt het punt tegen: wint ze, dan
// is de relikwie gestolen; anders volgt het punt meteen daarna (met het juiste tijdstip).
async function scoreRelics(db, world, now, ms) {
  const rows = (await db.prepare(
    `SELECT r.id, r.round, r.town_id, r.stored_at, p.id AS player, p.name, p.team_id, t.name AS town, tm.name AS team
     FROM relics r JOIN towns t ON t.id = r.town_id JOIN players p ON p.id = t.player_id LEFT JOIN teams tm ON tm.id = p.team_id
     WHERE r.status = 'stored' AND r.stored_at <= ? AND NOT EXISTS (
       SELECT 1 FROM marches m WHERE m.target_kind = 'town' AND m.target_id = r.town_id AND m.kind = 'attack'
         AND m.status IN ('out', 'battle') AND m.arrive_at <= r.stored_at + ?)
     ORDER BY r.stored_at, r.id LIMIT 4`,
  ).bind(now - ms, ms).all()).results;
  for (const r of rows) {
    const at = r.stored_at + ms;
    const still = "SELECT 1 FROM relics WHERE id = ? AND status = 'stored' AND stored_at = ?";
    const [ins] = await db.batch([
      db.prepare(`INSERT OR IGNORE INTO relic_points (round, team_id, player_id, town, at) SELECT ?, ?, ?, ?, ? WHERE EXISTS (${still})`)
        .bind(r.round, r.team_id, r.player, r.town, at, r.id, r.stored_at),
      db.prepare("DELETE FROM relics WHERE id = ? AND status = 'stored' AND stored_at = ?").bind(r.id, r.stored_at),
      // andere clans zagen hier een relikwie: die is er niet meer (tenzij er nog een ligt)
      db.prepare('DELETE FROM relic_intel WHERE town_id = ? AND NOT EXISTS (SELECT 1 FROM relics WHERE town_id = ?)').bind(r.town_id, r.town_id),
    ]);
    if (!ins.meta.changes) continue;
    const n = (await db.prepare('SELECT COUNT(*) AS c FROM relic_points WHERE team_id = ?').bind(r.team_id).first()).c;
    await herald(db, at, 'point', `${r.team || 'Een clan'} hield een relikwie ${ms / 3600000} uur onafgebroken in ${r.town} (${r.name}) en verdient een vast punt! `
      + `De relikwie verdwijnt uit het spel. Stand: ${n} van ${HILL.relics}.`, true);
    if (await checkWinner(db, world, at)) return;
  }
}

// Een clan met HILL.relics relikwieën in haar monumenten wint: het spel stopt.
// (Seizoen 4: met HILL.relics vaste punten.)
export async function checkWinner(db, world, t) {
  const points = !!seasonRules(world).relicScoreMs;
  const rows = (await db.prepare(points ? 'SELECT team_id AS team, COUNT(*) AS c FROM relic_points GROUP BY team_id ORDER BY c DESC LIMIT 1'
    : `SELECT p.team_id AS team, COUNT(*) AS c FROM relics r JOIN towns t ON t.id = r.town_id JOIN players p ON p.id = t.player_id
     WHERE r.status IN ('stored', 'prep') GROUP BY p.team_id ORDER BY c DESC LIMIT 1`,
  ).all()).results;
  const top = rows[0];
  if (!top || top.c < HILL.relics) return false;
  const name = await teamName(db, top.team);
  const r = await db.prepare('UPDATE world SET ended_at = ?, winner_team = ?, winner_name = ? WHERE id = 1 AND ended_at IS NULL').bind(t, top.team, name).run();
  if (!r.meta.changes) return false;
  if (world) Object.assign(world, { ended_at: t, winner_team: top.team, winner_name: name });
  await herald(db, t, 'win', `${name} heeft ${HILL.relics} ${points ? 'relikwiepunten' : 'relikwieën'} en wint het spel! Proficiat!`, true);
  return true;
}

// De spelleider sluit het seizoen af zonder winnaar (/admin/end): het spel stopt zoals bij een winnaar, maar winner_* blijft leeg.
export const END_TEXT = 'Het seizoen is afgesloten, zonder winnaar. Bedankt om mee te spelen!';
export async function endSeason(db, world, t) {
  const r = await db.prepare('UPDATE world SET ended_at = ?, winner_team = NULL, winner_name = NULL WHERE id = 1 AND ended_at IS NULL').bind(t).run();
  if (!r.meta.changes) return false;
  if (world) Object.assign(world, { ended_at: t, winner_team: null, winner_name: null });
  await herald(db, t, 'end', END_TEXT, true);
  return true;
}

// elke minuut (cron) of bij verzoeken als de cron niet draait: licht (meestal 2-3 vragen)
export async function hillTick(db, world, now) {
  if (!world || world.ended_at || now < world.start_at) return null;
  await relicsDue(db, world, now);
  let h = await activeHill(db);
  if (h) {
    h = await settleHill(db, world, h, now);
    if (h) return h;
    // de ronde is net voorbij: de volgende heuvelstad komt pas op het moment dat endRound koos (stand van de database)
    world.hill_next = ((await db.prepare('SELECT hill_next FROM world WHERE id = 1').first()) || {}).hill_next || world.hill_next;
  }
  let next = world.hill_next || 0;
  if (next === HILL_WAIT) {
    // de volgende wacht op de relikwie van de vorige ronde (de koning kiest nog, of het moment werd nog niet gezet)
    next = await afterRelic(db, world);
    if (!next) return null;
  } else if (!next && seasonRules(world).firstOnMonument) {
    // seizoen 2: de eerste heuvelstad wacht op het eerste monument van een echte speler (en komt 24 uur daarna)
    next = await waitForMonument(db, world, now);
    if (!next) return null;
  } else if (!next) {
    next = world.start_at < HILL.kickoff ? HILL.kickoff : world.start_at + HILL.firstMs;
    await db.prepare('UPDATE world SET hill_next = ? WHERE id = 1 AND hill_next = 0').bind(next).run();
    world.hill_next = next;
  }
  if (now < next) return null;
  await spawnHill(db, world, now);
  return activeHill(db);
}

// ---------- legers die aankomen bij de heuvelstad ----------

export async function isVassal(db, playerId) {
  return !!(await db.prepare('SELECT 1 AS x FROM vassals WHERE player_id = ?').bind(playerId).first());
}

const hillName = (h) => (h ? h.name : 'De heuvelstad');

async function backHome(db, m, t, title, text) {
  await sendBackFn(db, m, m.units, {}, t);
  if (title) await addReport(db, m.player_id, t, 'info', title, { type: 'hill', text });
}

// een leger keert om naar huis
const sendBackFn = (db, m, units, res, t) => guard(db, backRow(m, units, res || {}, t)).run();

// een leger komt aan (aanval, verkenning of versterking). Geeft 'battle' terug als game.js een slag moet aanbieden/uitrekenen.
export async function arriveHill(db, world, m, now) {
  const t = m.arrive_at;
  let h = await loadHill(db, m.target_id);
  if (h && h.status === 'active') h = await settleHill(db, world, h, t);
  if (!h) return backHome(db, m, t, 'De heuvelstad is verdwenen', 'Je leger kwam aan, maar de ronde was al voorbij. Het keert terug naar huis.');
  if (m.kind === 'attack' && t > (h.last_at || 0)) {
    await db.prepare('UPDATE hills SET last_at = ? WHERE id = ? AND last_at < ?').bind(t, h.id, t).run();
    h.last_at = t;
  }
  if (m.kind === 'scout') return scoutHill(db, world, h, m, t);
  const p = await db.prepare('SELECT id, name, team_id FROM players WHERE id = ?').bind(m.player_id).first();
  if (!p) return sendBackFn(db, m, m.units, {}, t);
  if (await isVassal(db, p.id)) return backHome(db, m, t, `Terug van ${h.name}`, 'Je bent vazal: je kan de heuvelstad niet aanvallen of versterken. Je leger keert terug.');
  // van de eigen clan (of de stad is leeg): erbij als garnizoen
  if (!h.bot && (h.holder_team === p.team_id || !h.holder_team)) {
    const { result } = await mutateHill(db, h.id, async (hh) => {
      if (hh.status !== 'active' || hh.bot || (hh.holder_team && hh.holder_team !== p.team_id)) return false;
      const take = !hh.holder_team;
      if (take) { hh.holder_player = p.id; hh.holder_team = p.team_id; hh.held_since = t; }
      return take ? 'take' : 'join';
    });
    if (result === false) {
      if (m.kind !== 'attack') return backHome(db, m, t, `Terug van ${h.name}`, `${h.name} is in handen van een andere clan: je versterking keert terug.`);
      return 'battle';
    }
    await addTroops(db, h, m, m.units);
    if (result === 'take') {
      await db.prepare("UPDATE marches SET target_team = ? WHERE target_kind = 'hill' AND target_id = ? AND status = 'out'").bind(p.team_id, h.id).run();
      await herald(db, t, 'capture', `${p.name} (${await teamName(db, p.team_id)}) trok de lege ${h.name} binnen en is de nieuwe koning!`, true);
      await addReport(db, p.id, t, 'info', `Je bent koning van ${h.name}`, { type: 'hill', text: `${h.name} stond leeg: je troepen trokken zonder slag binnen. Hou de stad zo lang mogelijk voor je clan!` });
    } else {
      await addReport(db, p.id, t, 'support', `Versterking aangekomen in ${h.name}`, { type: 'support', from: p.name, units: m.units });
    }
    return null;
  }
  if (m.kind !== 'attack') return backHome(db, m, t, `Terug van ${h.name}`, `${h.name} is in handen van een andere clan: je versterking keert terug.`);
  return 'battle';
}

async function scoutHill(db, world, h, m, t) {
  const groups = await hillGroups(db, h, t);
  const units = groups.reduce((a, g) => addU(a, g.units), {});
  const king = h.holder_player ? await playerRow(db, h.holder_player) : null;
  await sendBackFn(db, m, m.units, {}, t);
  await addReport(db, m.player_id, t, 'scout', `Verkenning van ${h.name}`, {
    type: 'scout', success: true, target: h.name, sent: m.units.scout || 0, left: m.units.scout || 0,
    units: units, support: null, res: null, levels: { wall: HILL.level, tower: HILL.level, smithy: HILL.level }, villagers: null, protect: null,
    hill: { king: king ? king.name : h.bot ? 'De Wachters' : null, defenders: groups.map((g) => ({ name: g.pname || 'De Wachters', units: g.units })) },
  });
}

// de slag om de heuvelstad (automatisch, of met override = de uitslag van een live slag)
export async function attackHill(db, world, m, t, override, ctx) {
  let h = await loadHill(db, m.target_id);
  if (h && h.status === 'active') h = await settleHill(db, world, h, t);
  if (!h) { await backHome(db, m, t, 'De heuvelstad is verdwenen', 'De ronde was al voorbij. Je leger keert terug.'); return null; }
  const { attacker, smithy, tech } = ctx;
  const groups = await hillGroups(db, h, t);
  const wasBot = !!h.bot;
  const oldKing = h.holder_player; const oldTeam = h.holder_team;
  const bg = groups.map((g) => ({ key: g.key, units: g.units }));
  const bctx = {
    attSmithy: smithy, defSmithy: HILL_DEF.smithy, wall: HILL_DEF.wall, towerDef: HILL_DEF.towerDef, baseDef: HILL_DEF.baseDef, attTech: tech, defTech: HILL_TECH,
  };
  // priesters: de aanvaller volgens zijn eigen kathedraal; in de heuvelstad is alles op zijn best, ook de verzorging (niet voor de Wachters)
  const care = [ctx.heal || 0, wasBot ? 0 : healPer(HILL.level, HILL_TECH)];
  const b = tendWounded(override ? override.build(bg, bctx) : resolveBattle({ ...bctx, attUnits: m.units, groups: bg }), care);
  const paper = onPaper(override, bctx, care);
  const attLeft = clean(b.attLeft);
  const win = b.attWins && countUnits(attLeft) > 0;
  // de heuvel bijwerken (Wachters: hun garnizoen; nieuwe koning)
  const { result: ok } = await mutateHill(db, h.id, async (hh) => {
    if (hh.status !== 'active') return false;
    if (wasBot) { hh.bot_units = clean(b.groupsLeft[0].units); hh.bot_at = t; }
    if (win) {
      if (!wasBot) closePeriod(hh, t);
      hh.bot = 0; hh.bot_units = {}; hh.holder_player = m.player_id; hh.holder_team = attacker ? attacker.team_id : m.team_id; hh.held_since = t;
    }
    return true;
    // in dezelfde opdracht: verloren = het leger keert terug; gewonnen = enkel wie overbleef, staat voor de poort (en trekt hieronder binnen;
    // wordt dit verzoek daarvoor afgebroken, dan doet de volgende beurt dat met arriveHill)
  }, () => [win ? { sql: "UPDATE marches SET units = ?, status = 'out' WHERE id = ? AND", args: [JSON.stringify(attLeft), m.id] } : backRow(m, attLeft, {}, t)]);
  if (ok === false) { await backHome(db, m, t, null, null); return null; }
  // verliezen van de spelers in de stad; wie (gevlucht) overleeft na een verloren slag, gaat naar huis
  if (!wasBot) {
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      const lost = b.groupsLost[i].units;
      const left = await loseTroops(db, g.key, lost);
      if (win && countUnits(left) > 0) await sendHome(db, world, h, g, left, t, g.key);
    }
  }
  if (win) {
    // wie nog in de stad stond (bv. versterking die tijdens een live slag aankwam), gaat naar huis
    const rest = (await db.prepare('SELECT id, player_id, from_town, units FROM hill_troops WHERE hill_id = ? AND player_id != ?').bind(h.id, m.player_id).all()).results;
    for (const r of rest) await sendHome(db, world, h, r, J(r.units, {}), t, r.id);
    await addTroops(db, h, m, attLeft);
  } else {
    // verloor de koning al zijn troepen (maar won de slag niet volledig)? dan een ander clanlid, of leeg
    if (!wasBot) await mutateHill(db, h.id, async (hh) => { if (hh.status !== 'active') return false; await refreshHolder(db, hh, t); return true; });
  }
  // punten (zoals bij een stad): de aanvaller voor de gesneuvelde verdedigers, de verdedigers voor de gesneuvelde aanvallers
  // (in dezelfde query de statistieken van het seizoen: een aanval op de heuvelstad telt als aanval, niet als 'binnengekregen')
  const defLostValue = b.groupsLost.reduce((a, g) => a + unitValue(g.units), 0);
  const attDead = countUnits(b.attLost);
  await tally(db, m.player_id, defLostValue / WAR.killPts,
    { att: 1, attWon: win ? 1 : 0, lost: attDead, killed: b.groupsLost.reduce((a, g) => a + countUnits(g.units), 0), ...cmdTally(override, paper, 0, win, attDead) });
  const attLostValue = unitValue(b.attLost);
  const gv = groups.map((g) => unitValue(g.units)); const tot = gv.reduce((a, v) => a + v, 0);
  if (!wasBot) {
    const kills = shares(attDead, gv);
    const kingCmd = cmdTally(override, paper, 1, !win, b.groupsLost.reduce((a, g) => a + countUnits(g.units), 0)); // de koning bestuurt alles
    for (let i = 0; i < groups.length; i++) {
      await tally(db, groups[i].player, tot > 0 ? (attLostValue / WAR.killPts) * (gv[i] / tot) : 0, { lost: countUnits(b.groupsLost[i].units), killed: kills[i], ...(groups[i].player === oldKing ? kingCmd : {}) });
    }
  }
  const defUnits = groups.reduce((a, g) => addU(a, g.units), {});
  const defLost = b.groupsLost.reduce((a, g) => addU(a, g.units), {});
  const kingRow = oldKing ? await playerRow(db, oldKing) : null;
  const data = {
    type: 'battle', hill: true, attWins: win, A: b.A, D: b.D,
    attacker: { name: attacker ? attacker.name : '?', town: attacker ? attacker.town : '?' },
    defender: { name: wasBot ? 'De Wachters' : kingRow ? kingRow.name : '?', town: h.name },
    attUnits: m.units, attLost: b.attLost, defUnits, defLost, loot: {}, bounty: null, wallDamage: 0, monumentDamage: 0,
    supporters: wasBot ? [] : groups.filter((g) => g.player !== oldKing).map((g) => g.pname), noble: null, freed: 0, betray: false,
    live: !!(override && override.live),
    ...(b.healed ? { healed: b.healed } : {}), ...(paper ? { paper } : {}),
  };
  const fled = !!(override && override.retreat && !win); // de aanvaller trok zich terug uit de live slag
  if (fled) data.retreat = true;
  if (!override && ctx.saveReplay) {
    const humans = [attacker && !attacker.bot ? m.player_id : 0, ...groups.map((g) => (g.bot ? 0 : g.player))];
    if (humans.some((x) => x)) {
      data.replay = await ctx.saveReplay({
        v: 1, kind: 'town', title: h.name, attP: m.player_id,
        att: m.units, defGroups: groups.map((g) => ({ key: g.key, units: g.units })),
        smithyA: smithy, smithyD: HILL_DEF.smithy, techA: tech || null, techD: HILL_TECH, dir: { x: (m.from_x ?? h.x) - h.x, y: (m.from_y ?? h.y) - h.y },
        view: hillView(h), style: { civ: h.civ, age: 5 }, side: ctx.sides, civA: ctx.civ || null, heal: care,
        fate: fateOf(b, groups.map((g) => ({ key: g.key, units: g.units }))),
        res: { attWins: win, attLost: b.attLost, defLost, loot: {}, bounty: null, wallDamage: 0, monumentDamage: 0, healed: b.healed || null },
      }, t, humans);
    }
  }
  await addReport(db, m.player_id, t, 'attack', win ? `${h.name} veroverd! Je bent koning` : fled ? `Teruggetrokken bij ${h.name}` : `Nederlaag bij ${h.name}`, data);
  const told = new Set([m.player_id]);
  if (!wasBot) {
    const armies = armyLosses(groups, b.groupsLost, groups.map((g) => ({ id: g.player, name: g.pname })));
    for (const g of groups) {
      if (!g.player || told.has(g.player)) continue;
      told.add(g.player);
      // elk ziet (ook in de titel) wat hij zelf verloor; de koning ook wat zijn clanleden verloren
      await addReport(db, g.player, t, 'defense', `${win ? `${h.name} is gevallen` : fled ? `${data.attacker.name} trok zich terug: ${h.name} hield stand` : `${h.name} hield stand tegen ${data.attacker.name}`} · ${lossTitle(armies.get(g.player))}`,
        defenderReport(data, armies, g.player, { away: true, host: g.player === oldKing }));
    }
  }
  if (win) {
    await db.prepare("UPDATE marches SET target_team = ? WHERE target_kind = 'hill' AND target_id = ? AND status = 'out'").bind(attacker ? attacker.team_id : m.team_id, h.id).run();
    const tn = await teamName(db, attacker ? attacker.team_id : m.team_id);
    await herald(db, t, 'capture', wasBot
      ? `${data.attacker.name} (${tn}) versloeg het laatste leger van de Wachters en is de eerste koning van ${h.name}!`
      : `${data.attacker.name} (${tn}) veroverde ${h.name} op ${kingRow ? kingRow.name : '?'} (${await teamName(db, oldTeam)})!`, true);
  }
  await awardBattle(db, world, { att: m.player_id, def: wasBot ? 0 : oldKing }, data, [!attacker || !!attacker.bot, wasBot || !!(kingRow && kingRow.bot)], t);
  return { attWins: win, attLeft, attLost: b.attLost, defLost, loot: {}, bounty: null, healed: b.healed || null, replay: data.replay || null, paper };
}

// ---------- spelers: troepen terughalen, vazal, clan verlaten, verwijderd ----------

// eigen troepen uit de heuvelstad naar huis halen: alles (want = null) of een deel (soort -> aantal, hooguit wat er is).
// De rest blijft in de stad (met versiecontrole: een slag die intussen verliezen aftrekt, gaat niet verloren).
export async function recallHill(db, world, playerId, t, want = null) {
  const h = await activeHill(db);
  if (!h) throw new GameError('Er is geen heuvelstad.');
  let row = null;
  let took = null;
  let left = null;
  for (let i = 0; i < 6 && !took; i++) {
    row = await db.prepare('SELECT id, player_id, from_town, units, v FROM hill_troops WHERE hill_id = ? AND player_id = ?').bind(h.id, playerId).first();
    if (!row) throw new GameError('Je hebt geen troepen in de heuvelstad.');
    const have = J(row.units, {});
    const pick = pickUnits(have, want);
    if (!countUnits(pick)) throw new GameError('Kies welke troepen terugkeren.');
    const rest = clean(subtractUnits(have, pick));
    if (await sendHome(db, world, h, row, pick, t, row.id, { left: rest, v: row.v })) { took = pick; left = rest; }
  }
  if (!took) throw new GameError('Het is druk aan de heuvelstad, probeer opnieuw.', 409);
  if (countUnits(left) > 0) return { ok: true, units: took, left };
  const { h: hh } = await mutateHill(db, h.id, async (x) => { if (x.status !== 'active') return false; await refreshHolder(db, x, t); return true; });
  if (hh && !hh.holder_team && h.holder_team) {
    await herald(db, t, 'empty', `${h.name} staat leeg: de laatste troepen trokken weg. Wie er eerst aankomt, wordt koning.`, true);
  }
  return { ok: true, units: took, left: {} };
}

// een speler wordt vazal (all = hij was koning: iedereen gaat naar huis en de stad staat leeg), verlaat zijn clan of stopt
export async function hillPlayerGone(db, world, playerId, t, why) {
  const h = await activeHill(db);
  if (!h) return;
  const king = h.holder_player === playerId;
  const groups = await hillGroups(db, h, t);
  const out = why === 'vassal' && king ? groups : groups.filter((g) => g.player === playerId);
  if (!out.length && !king) return;
  for (const g of out) {
    if (why === 'removed') await db.prepare('DELETE FROM hill_troops WHERE id = ?').bind(g.key).run();
    else await sendHome(db, world, h, g, g.units, t, g.key);
  }
  const { h: hh } = await mutateHill(db, h.id, async (x) => {
    if (x.status !== 'active') return false;
    if (why === 'vassal' && x.holder_player === playerId) closePeriod(x, t);
    else await refreshHolder(db, x, t);
    return true;
  });
  const pr = await playerRow(db, playerId);
  if (hh && !hh.holder_team && h.holder_team) {
    await herald(db, t, 'empty', why === 'vassal'
      ? `${pr ? pr.name : 'De koning'} werd vazal: alle troepen trekken weg uit ${h.name}. De stad staat leeg: wie er eerst aankomt, wordt koning zonder slag.`
      : `${h.name} staat leeg. Wie er eerst aankomt, wordt koning zonder slag.`, true);
  }
}

// ---------- relikwieën ----------

// relikwieën van een speler (alles wat hij bezit of dat naar hem onderweg is)
export async function playerRelics(db, playerId) {
  return (await db.prepare('SELECT * FROM relics WHERE player_id = ? OR to_player = ?').bind(playerId, playerId).all()).results;
}

// Relikwieën die op het moment t (een aanval of verkenning) in een stad lagen. De verwerking loopt niet altijd gelijk met de
// klok: de cron verwerkt relikwieën vóór de legers, en een speler die peilt, verwerkt enkel zijn eigen legers. Daarom:
// - wat vóór t vertrok of aankwam maar nog niet verwerkt is, eerst verwerken (relicsDue tot t: elk op zijn eigen tijdstip);
// - een relikwie die pas na t aankwam maar al verwerkt is (stored_at > t), lag er nog niet;
// - een relikwie die pas na t vertrok maar al onderweg is (uit deze stad, depart_at > t), lag er nog wel.
// (15/12/2026: een aanval won 98 s voor een relikwie aankwam; was ze in dezelfde cron-minuut verwerkt, dan stal ze die toch.)
const RELICS_AT = `((status IN ('stored', 'prep') AND town_id = ? AND IFNULL(stored_at, 0) <= ?)
  OR (status = 'moving' AND from_x = ? AND from_y = ? AND depart_at > ?))`;
const relicsAtArgs = (town, t) => [town.id, t, town.x, town.y, t];
export async function relicsAt(db, world, town, t) {
  await relicsDue(db, world, t);
  return (await db.prepare(`SELECT COUNT(*) AS c FROM relics WHERE ${RELICS_AT}`).bind(...relicsAtArgs(town, t)).first()).c;
}

// de aanvaller won de aanval op deze stad (defTown: id, name, x, y): alles meenemen wat er op t lag (enkel als hij zelf
// een monument heeft). Roep eerst relicsAt op (die verwerkt wat vóór t gebeurde).
// Dat gebeurt in dezelfde opdracht als de slag (attackTown): stealCheck vooraf (heeft hij een monument?), stealRow = de rij, stealTold = het nieuws.
export const stealCheck = async (db, m, t) => await monumentLevel(db, m.from_town, t) >= 1;
export const stealRow = (m, defTown, t) => ({
  sql: `UPDATE relics SET status = 'carried', march_id = ?, player_id = ?, town_id = NULL, to_player = NULL, to_town = NULL, until = NULL WHERE ${RELICS_AT} AND`,
  args: [m.id, m.player_id, ...relicsAtArgs(defTown, t)],
});
export async function stealTold(db, world, attacker, defTown, t, n) {
  // verborgen: de heraut noemt enkel de clan van de dief, niet wie bestolen werd of waar de relikwie heen gaat
  const what = n > 1 ? `${n} relikwieën` : 'een relikwie';
  await herald(db, t, 'steal', seasonRules(world).hiddenRelics
    ? `${(attacker && attacker.tname) || 'Een clan'} heeft ${what} gestolen! Een leger draagt ze weg naar een monument van de clan.`
    : `${attacker ? attacker.name : 'Iemand'} versloeg ${defTown.name} en neemt de relikwieën mee naar zijn monument!`, true);
}

// het leger met gestolen relikwieën komt thuis: ze gaan in zijn monument (samen met de troepen, zie resolveMarch)
export const carriedRow = (m, t) => ({
  sql: "UPDATE relics SET status = 'stored', town_id = ?, player_id = ?, march_id = NULL, stored_at = ? WHERE march_id = ? AND status = 'carried' AND",
  args: [m.from_town, m.player_id, t, m.id],
});

// een leger met relikwieën verdwijnt zonder thuis te komen (verwijderd): ze gaan verloren
export async function dropCarried(db, marchId, t) {
  const r = await db.prepare("DELETE FROM relics WHERE march_id = ? AND status = 'carried'").bind(marchId).run();
  if (r.meta.changes) await herald(db, t, 'lost', 'Een relikwie ging verloren.', true);
}

// een relikwie verplaatsen naar een clanlid met een monument (vertrekt na HILL.relicPrepMs; iedereen krijgt een melding).
// Enkel een relikwie die al HILL.relicStayMs in je monument ligt (de langst aanwezige gaat eerst).
export async function moveRelic(db, world, player, toPlayer, now) {
  const rules = seasonRules(world);
  if (rules.relicScoreMs) throw new GameError(`Een relikwie verplaatsen kan niet meer: hou ze ${rules.relicScoreMs / 3600000} uur onafgebroken in die stad, dan wordt ze een vast punt.`);
  const me = await playerRow(db, player.id);
  const rel = await db.prepare("SELECT id, stored_at FROM relics WHERE town_id = ? AND status = 'stored' ORDER BY COALESCE(stored_at, 0), id LIMIT 1").bind(me.town).first();
  if (!rel) throw new GameError('Er ligt geen relikwie in je monument (of ze wordt al verplaatst).');
  if (rel.stored_at && rel.stored_at + rules.relicStayMs > now) {
    throw new GameError(`Een relikwie blijft eerst ${rules.relicStayMs / 3600000} uur in het monument waar ze aankwam. Verplaatsen kan over ${fmtDuration(rel.stored_at + rules.relicStayMs - now)}.`);
  }
  const to = await playerRow(db, toPlayer);
  if (!to || to.id === me.id) throw new GameError('Kies een clanlid.');
  if (to.team_id !== me.team_id) throw new GameError('Een relikwie kan enkel naar een clanlid.');
  if (await monumentLevel(db, to.town, now) < 1) throw new GameError(`${to.name} heeft geen monument: daar kan geen relikwie in.`);
  const r = await db.prepare("UPDATE relics SET status = 'prep', to_player = ?, to_town = ?, until = ? WHERE id = ? AND status = 'stored'")
    .bind(to.id, to.town, now + rules.relicPrepMs, rel.id).run();
  if (!r.meta.changes) throw new GameError('Het is druk, probeer opnieuw.', 409);
  // verborgen: iedereen hoort dát er een relikwie verplaatst wordt, niet wie of waarheen
  await herald(db, now, 'prep', rules.hiddenRelics ? 'Een relikwie wordt verplaatst.'
    : `${me.name} bereidt zich voor om een relikwie te verplaatsen. Over ${rules.relicPrepMs / 3600000} uur vertrekt ze uit ${me.tname}.`, true);
  return { id: rel.id, departAt: now + rules.relicPrepMs };
}

// een aangekondigde verplaatsing toch niet doen (verborgen relikwieën: zonder heraut, zodat een aankondiging ook een list kan zijn)
export async function cancelRelic(db, world, player, id, now) {
  if (!seasonRules(world).relicCancel) throw new GameError('Een aangekondigde verplaatsing kan je niet meer afblazen.');
  const me = await playerRow(db, player.id);
  const r = await db.prepare("UPDATE relics SET status = 'stored', to_player = NULL, to_town = NULL, until = NULL WHERE id = ? AND town_id = ? AND status = 'prep'")
    .bind(id, me.town).run();
  if (!r.meta.changes) throw new GameError('Deze verplaatsing kan niet meer geannuleerd worden.');
  if (!seasonRules(world).hiddenRelics) await herald(db, now, 'cancel', `${me.name} verplaatst zijn relikwie toch niet.`, false);
  return { ok: true };
}

// de koning (zonder eigen monument) kiest het clanlid dat de relikwie krijgt
export async function chooseRelic(db, world, player, id, toPlayer, now) {
  const rel = await db.prepare("SELECT * FROM relics WHERE id = ? AND status = 'choose' AND player_id = ?").bind(id, player.id).first();
  if (!rel) throw new GameError('Deze relikwie wacht niet (meer) op jouw keuze.');
  const to = await playerRow(db, toPlayer);
  if (!to || to.team_id !== player.team_id) throw new GameError('Kies een clanlid.');
  if (await monumentLevel(db, to.town, now) < 1) throw new GameError(`${to.name} heeft geen monument.`);
  const c = await db.prepare("UPDATE relics SET status = 'moving' WHERE id = ? AND status = 'choose'").bind(rel.id).run();
  if (!c.meta.changes) throw new GameError('Te laat: de relikwie is al onderweg.');
  const at = await sendRelic(db, world, rel.id, { x: rel.from_x, y: rel.from_y }, { player: to.id, town: to.town, x: to.x, y: to.y }, now);
  if (!seasonRules(world).hiddenRelics) await herald(db, now, 'move', `De relikwie reist naar het monument van ${to.name} (${to.tname}).`, false);
  return { arriveAt: at };
}

// mag een speler van clan wisselen? niet met relikwieën (eerst verplaatsen)
export async function relicBlock(db, playerId) {
  const n = (await db.prepare('SELECT COUNT(*) AS c FROM relics WHERE player_id = ? OR to_player = ?').bind(playerId, playerId).first()).c;
  return n ? 'Je hebt een relikwie: daarmee kan je niet van clan wisselen. Verplaats ze eerst naar een clanlid met een monument.' : null;
}

// een verrader wordt buitengezet (of een speler verwijderd): zijn relikwieën gaan naar het grootste monument van de clan
// (zonder monument gaan ze verloren)
export async function relicsToClan(db, world, playerId, teamId, t) {
  const rows = (await db.prepare('SELECT * FROM relics WHERE player_id = ? OR to_player = ?').bind(playerId, playerId).all()).results;
  if (!rows.length) return 0;
  const p = await playerRow(db, playerId);
  const mons = (await clanMonuments(db, teamId, t)).filter((x) => x.player !== playerId);
  let lost = 0;
  for (const r of rows) {
    if (mons.length && p) {
      await sendRelic(db, world, r.id, { x: p.x ?? r.from_x, y: p.y ?? r.from_y }, mons[0], t);
    } else {
      await db.prepare('DELETE FROM relics WHERE id = ?').bind(r.id).run();
      lost++;
    }
  }
  if (lost) await herald(db, t, 'lost', 'Een relikwie ging verloren.', true);
  else await herald(db, t, 'move', seasonRules(world).hiddenRelics ? 'Een relikwie wordt verplaatst.' : `De relikwie van ${p ? p.name : '?'} gaat naar het monument van ${mons[0].name}.`, false);
  return rows.length;
}

// ---------- verborgen relikwieën: wat een clan weet ----------

// Een aanval of verkenning van een clan zag in deze stad wel (seen) of geen relikwie: onthouden of vergeten. De rij blijft staan
// als de relikwie intussen verplaatst wordt: pas een nieuwe aanval of verkenning van die stad toont dat ze weg is.
export async function noteRelicIntel(db, teamId, townId, seen, playerId, t) {
  if (!teamId || !townId) return;
  if (seen) {
    await db.prepare('INSERT OR REPLACE INTO relic_intel (team_id, town_id, seen_at, player_id) VALUES (?, ?, ?, ?)').bind(teamId, townId, t, playerId || null).run();
  } else {
    await db.prepare('DELETE FROM relic_intel WHERE team_id = ? AND town_id = ?').bind(teamId, townId).run();
  }
}

// de steden waar een clan (ooit) een relikwie zag, behalve die van de clan zelf (daar weet ze het echt)
export async function relicIntel(db, teamId) {
  if (!teamId) return [];
  return (await db.prepare(
    `SELECT i.town_id, i.seen_at, pl.name AS by FROM relic_intel i JOIN towns t ON t.id = i.town_id JOIN players p ON p.id = t.player_id
     LEFT JOIN players pl ON pl.id = i.player_id WHERE i.team_id = ? AND p.team_id IS NOT ?`,
  ).bind(teamId, teamId).all()).results;
}

// ---------- wat de browser te zien krijgt ----------

// De heuvel, de wachtrij, relikwieën op de kaart (enkel dat er een is, niet hoeveel) en relikwieën onderweg. Met verborgen
// relikwieën enkel die van de eigen clan (echt) en wat de clan bij aanvallen en verkenningen zag (seen: { stad: wanneer, wie }).
export async function hillPublic(db, world, player, now) {
  const h = await activeHill(db);
  const { hiddenRelics: hidden, relicScoreMs } = seasonRules(world);
  const myTeam = player ? player.team_id : null;
  const out = { next: null, hill: null, relicTowns: [], moves: [], inGame: 0, hidden, ended: world.ended_at ? { at: world.ended_at, team: world.winner_team, name: world.winner_name } : null };
  const rel = (await db.prepare(
    `SELECT r.id, r.status, r.town_id, r.stored_at, r.from_x, r.from_y, r.to_x, r.to_y, r.depart_at, r.arrive_at, r.until, r.march_id,
            m.from_x AS mfx, m.from_y AS mfy, m.to_x AS mtx, m.to_y AS mty, m.depart_at AS mdep, m.arrive_at AS marr, po.team_id AS team
     FROM relics r LEFT JOIN marches m ON m.id = r.march_id LEFT JOIN players po ON po.id = r.player_id`,
  ).all()).results;
  out.inGame = rel.length;
  const towns = new Set();
  for (const r of rel) {
    if (hidden && !(myTeam && r.team === myTeam)) continue; // verborgen: enkel de relikwieën van de eigen clan
    if ((r.status === 'stored' || r.status === 'prep') && r.town_id) towns.add(r.town_id);
    if (r.status === 'moving') out.moves.push({ id: r.id, from: { x: r.from_x, y: r.from_y }, to: { x: r.to_x, y: r.to_y }, departAt: r.depart_at, arriveAt: r.arrive_at });
    // een leger dat relikwieën meedraagt: van de verslagen stad (to) terug naar huis (from)
    if (r.status === 'carried' && r.march_id && r.mdep != null) out.moves.push({ id: r.id, from: { x: r.mtx, y: r.mty }, to: { x: r.mfx, y: r.mfy }, departAt: r.mdep, arriveAt: r.marr, carried: true });
  }
  if (hidden) {
    out.seen = {};
    for (const i of await relicIntel(db, myTeam)) {
      if (towns.has(i.town_id)) continue;
      towns.add(i.town_id);
      out.seen[i.town_id] = { at: i.seen_at, by: i.by || null };
    }
  }
  out.relicTowns = [...towns];
  // seizoen 4: de vaste punten per clan (openbaar) en wanneer een relikwie van de eigen clan een punt wordt (per stad)
  if (relicScoreMs) {
    out.points = Object.fromEntries((await db.prepare('SELECT team_id, COUNT(*) AS c FROM relic_points GROUP BY team_id').all()).results.map((r) => [r.team_id, r.c]));
    out.scoreAt = {};
    for (const r of rel) {
      if (r.status !== 'stored' || !r.stored_at || !r.town_id || (hidden && r.team !== myTeam)) continue;
      out.scoreAt[r.town_id] = Math.min(out.scoreAt[r.town_id] || Infinity, r.stored_at + relicScoreMs);
    }
  }
  if (!h) {
    if (!world.ended_at) {
      // wanneer de volgende verschijnt; monument = de eerste wacht op het eerste monument, relic = de volgende op de relikwie
      Object.assign(out, hillNext(world, now));
    }
    return out;
  }
  const times = hillTimes(h, now);
  const teams = new Map((await db.prepare('SELECT id, name, color FROM teams').all()).results.map((x) => [x.id, x]));
  const king = h.holder_player ? await playerRow(db, h.holder_player) : null;
  const groups = await hillGroups(db, h, now);
  const mineClan = !!(player && h.holder_team && h.holder_team === player.team_id);
  out.hill = {
    id: h.id, round: h.round, name: h.name, x: h.x, y: h.y, civ: h.civ, bot: !!h.bot, createdAt: h.created_at,
    start: unitsPop(h.bot_start), // hoeveel bevolking aan soldaten de Wachters bij het begin hadden (niet hoeveel er nog zijn)
    king: king ? { id: king.id, name: king.name, teamId: king.team_id, bot: !!king.bot } : null, teamId: h.holder_team || null, since: h.held_since || null,
    endAt: hillEndAt(h), holdMs: HILL.holdMs,
    times: Object.entries(times).map(([id, ms]) => ({ teamId: Number(id), ms, name: (teams.get(Number(id)) || {}).name || '?', color: (teams.get(Number(id)) || {}).color || '#888' }))
      .sort((a, b) => b.ms - a.ms),
    queue: await hillQueue(db, h),
    // hoeveel troepen er nog in de stad zitten, weet niemand (geen aantal van de Wachters; verkennen of aanvallen geeft een
    // momentopname). Enkel de clan van de koning ziet zijn eigen garnizoen.
    garrison: mineClan ? groups.map((g) => ({ player: g.pname, playerId: g.player, units: g.units })) : null,
    mine: player ? (groups.find((g) => g.player === player.id) || {}).units || null : null,
    view: null,
  };
  return out;
}

// ranglijst: tijd per clan (deze ronde en alle rondes samen) en relikwieën per clan
export async function hillBoard(db, world, now) {
  const hills = (await db.prepare('SELECT * FROM hills ORDER BY id').all()).results.map(parseHill);
  const teams = (await db.prepare('SELECT id, name, color FROM teams').all()).results;
  const relics = (await db.prepare(
    'SELECT p.team_id AS team, COUNT(*) AS c FROM relics r JOIN players p ON p.id = r.player_id GROUP BY p.team_id',
  ).all()).results;
  const scoring = seasonRules(world).relicScoreMs;
  const points = scoring ? (await db.prepare('SELECT team_id AS team, COUNT(*) AS c FROM relic_points GROUP BY team_id').all()).results : [];
  const cur = hills.find((h) => h.status === 'active');
  const total = {}; const round = cur ? hillTimes(cur, now) : {};
  for (const h of hills) {
    const tm = h.status === 'active' ? hillTimes(h, now) : h.times;
    for (const [id, ms] of Object.entries(tm)) total[id] = (total[id] || 0) + ms;
  }
  const rows = teams.map((t) => ({
    id: t.id, name: t.name, color: t.color, round: round[t.id] || 0, total: total[t.id] || 0,
    relics: (relics.find((r) => r.team === t.id) || {}).c || 0, points: (points.find((r) => r.team === t.id) || {}).c || 0,
  })).filter((r) => r.round || r.total || r.relics || r.points)
    .sort((a, b) => b.points - a.points || b.relics - a.relics || b.round - a.round || b.total - a.total);
  return {
    rows, holdMs: HILL.holdMs, need: HILL.relics, scoreMs: scoring,
    rounds: hills.map((h) => ({ round: h.round, name: h.name, status: h.status, winner: h.winner_name || null, endedAt: h.ended_at || null })),
    current: cur ? { name: cur.name, king: cur.holder_player ? ((await playerRow(db, cur.holder_player)) || {}).name || null : null, bot: !!cur.bot } : null,
    ended: world.ended_at ? { at: world.ended_at, name: world.winner_name } : null,
  };
}
