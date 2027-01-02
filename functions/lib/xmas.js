// Het kerstverhaal: Grimbaard en zijn kerstbarbaren hebben de Kerstman ontvoerd (docs/kerstverhaal.md; regels in XMAS in
// public/shared/rules.js; tabel xmas, migratie 0038). De beheerder zet het aan (world.xmas = 1, startXmas).
//
// Elke clan speelt haar eigen verhaal (één rij in xmas) en kan het halen; het is geen wedstrijd en een clan ziet niets van een andere.
//   trail  cadeaus rond elke stad (s.nodes met xm, een dorpeling haalt ze op); samen genoeg = het volgende hoofdstuk
//   deer   bij elke stad zit een rendier gevangen (s.xm.deer, een gevecht in je eigen gebied zoals op een wild dier)
//   camp   de schuilplaats op de wereldkaart: aanvallen (marches target_kind 'xmas', battles.target_kind 'xmas'); gesneuvelde wachters
//          komen niet terug. Wie genoeg wachters versloeg, opent zijn slot. Elk clanlid heeft er één.
//   cage   de wachters zijn weg, maar er zijn nog sloten dicht: wie nog niets opende, stuurt een paar soldaten
//   done   de Kerstman is vrij: elk clanlid krijgt een ander verzamelstuk (GIFTS, giveGift)
// Wat er in een stad gebeurt (cadeau opgehaald, rendier vrij), meldt /state (xmasReport): de stad zelf weet niets van de clan.
// Een hoofdstuk gaat enkel verder in xmasTick (cron): wie iets afrondt, zet `until` op nu. Een rij wijzigen: altijd mutate (versie).
import { XMAS, GIFT_IDS, MARCH_UNITS, UNITS, xmasNeed, questGuards, unitValue, healPer, buffMult } from '../../public/shared/rules.js';
import { startTrail, endTrail, startDeer, endDeer, deerHeld, giveGift, GameError } from '../../public/shared/sim.js';
import { resolveBattle, tendWounded, countUnits, slowestSpeed, fateOf } from '../../public/shared/battle.js';
import { lazyTerrain, findSpot } from '../../public/shared/worldgen.js';
import { addReport, travelMs, mutateTown, participants, sendBack, saveReplay } from './game.js';
import { measure, questSpots } from './quest.js';
import { herald } from './hill.js';
import { guard, still, marchRow, backRow } from './atomic.js';

const J = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };
const clean = (u) => { const o = {}; for (const k of Object.keys(u || {})) if ((u[k] || 0) > 0) o[k] = u[k]; return o; };
const int = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : 0; };
const parse = (r) => { if (r) r.data = J(r.data, {}); return r; };
const LIVE = ['trail', 'deer', 'camp', 'cage'];
export const GANG = { name: XMAS.gang, color: XMAS.color };
export const xmasSeed = (id) => 70000 + (id % 9000); // het slagveld (fieldMap)
export const xmasTitle = 'De schuilplaats van Grimbaard';

const load = async (db, id) => parse(await db.prepare('SELECT * FROM xmas WHERE id = ?').bind(id).first());
async function mutate(db, id, fn, also = null) { // also() = rijen in dezelfde opdracht (atomic.js)
  for (let i = 0; i < 5; i++) {
    const q = await load(db, id);
    if (!q || (await fn(q)) === false) return { q, ok: false };
    const up = db.prepare('UPDATE xmas SET status = ?, at = ?, until = ?, x = ?, y = ?, data = ?, version = version + 1 WHERE id = ? AND version = ?')
      .bind(q.status, q.at, q.until ?? null, q.x ?? null, q.y ?? null, JSON.stringify(q.data), q.id, q.version);
    const out = await db.batch([...(also ? also() : []).map((row) => guard(db, row, still('xmas', q.id, 'version', q.version))), up]);
    if (out[out.length - 1].meta.changes) return { q, ok: true };
  }
  throw new GameError('Het is druk bij de schuilplaats, probeer opnieuw.', 409);
}
const next = (q, status, t, ms = null) => { q.status = status; q.at = t; q.until = ms == null ? null : t + ms; };

// de echte spelers van een clan (of van alle clans), met wat er in hun stad gebeurt
const players = async (db, team = null) => (await db.prepare(
  `SELECT p.id, p.name, p.team_id, t.id AS town, t.x, t.y, json_extract(t.state, '$.xm') AS xm
   FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 0 AND p.team_id > 0 ${team ? 'AND p.team_id = ?' : ''} ORDER BY p.team_id, p.id`,
).bind(...(team ? [team] : [])).all()).results.map((r) => ({ ...r, xm: J(r.xm, null) }));

// een bericht in de clanchat (met een melding, zoals elk chatbericht)
const clanSay = (db, team, t, text) => db.prepare("INSERT INTO messages (channel, player_id, name, text, created_at) VALUES (?, 0, 'Kerstelf', ?, ?)").bind(`team:${team}`, text, t).run();

// ---------- aan- en uitzetten (beheer) ----------

export async function startXmas(db, world, now, days = XMAS.days) {
  if (world.xmas === 1) return;
  const teams = [...new Set((await players(db)).map((p) => p.team_id))];
  if (!teams.length) throw new GameError('Er zijn nog geen spelers in een clan.');
  const end = now + Math.max(1, Math.min(30, days)) * 24 * 3600000;
  await db.batch([
    db.prepare('DELETE FROM xmas'),
    ...teams.map((t) => db.prepare("INSERT INTO xmas (team_id, status, at, until, data) VALUES (?, 'trail', ?, ?, ?)")
      .bind(t, now, now + XMAS.trail.maxMs, JSON.stringify({ by: {}, locks: {}, kills: {} }))),
    db.prepare('UPDATE world SET xmas = 1, xmas_end = ? WHERE id = 1').bind(end),
  ]);
  world.xmas = 1; world.xmas_end = end;
  await herald(db, now, 'xmas', `De Kerstman is ontvoerd! ${XMAS.villain} en zijn kerstbarbaren haalden zijn slee uit de lucht. Rond jullie steden liggen verloren cadeaus: zoek ze met je clan en volg het spoor.`, true);
}

// Uitzetten: alles verdwijnt uit de steden, legers keren om. Gekregen geschenken blijven.
export async function stopXmas(db, world, now) {
  await db.batch([db.prepare('DELETE FROM xmas'), db.prepare('UPDATE world SET xmas = 0, xmas_end = NULL WHERE id = 1')]);
  world.xmas = 0;
  for (const p of await players(db)) if (p.xm) await mutateTown(db, world, p.town, now, (s) => { endTrail(s); endDeer(s); delete s.xm; });
}

// Om te proberen: het hoofdstuk van elke clan is meteen voorbij (camp: de laatste wachters zijn weg)
export async function skipXmas(db, world, now) {
  for (const r of (await db.prepare(`SELECT id FROM xmas WHERE status IN (${LIVE.map(() => '?').join()})`).bind(...LIVE).all()).results) {
    await mutate(db, r.id, (q) => { if (q.status === 'camp') { q.data.units = {}; next(q, 'cage', now, XMAS.cage.waitMs); } else q.until = now; });
  }
  await xmasTick(db, world, now);
}

// ---------- een hoofdstuk verder ----------

// elke minuut (cron), of bij een verzoek als de cron niet draait. Eén vraag als er niets te doen is.
export async function xmasTick(db, world, now) {
  if (!world || world.xmas !== 1 || world.ended_at) return;
  const rows = (await db.prepare('SELECT * FROM xmas ORDER BY id').all()).results.map(parse);
  const busy = rows.filter((q) => LIVE.includes(q.status) || (q.status === 'done' && !q.data.all));
  if (!busy.length) { await db.prepare('UPDATE world SET xmas = 2 WHERE id = 1').run(); world.xmas = 2; return; }
  const all = await players(db);
  for (const r of busy) {
    if (db.ctx && db.ctx.count > 24) return; // de rest volgende keer
    const mine = all.filter((p) => p.team_id === r.team_id);
    let q = r;
    if (LIVE.includes(q.status) && q.status !== 'cage' && world.xmas_end && now >= world.xmas_end) {
      q = (await mutate(db, q.id, (x) => (LIVE.includes(x.status) ? next(x, 'lost', now) : false))).q;
      await clanSay(db, q.team_id, now, `${XMAS.villain} is met de Kerstman over de bergen verdwenen. We waren te laat…`);
    } else if (q.until && q.until <= now) q = await advanceStory(db, world, q, mine, now);
    await handOut(db, world, q, mine, now);
  }
}

async function advanceStory(db, world, r, mine, now) {
  if (r.status === 'trail') {
    const { q, ok } = await mutate(db, r.id, (x) => (x.status === 'trail' ? next(x, 'deer', now, XMAS.deer.maxMs) : false));
    if (ok) await clanSay(db, q.team_id, now, 'Het spoor is duidelijk: de barbaren sleepten de rendieren van de Kerstman mee! Bij elk van onze steden zit er een gevangen. Bevrijd het jouwe: elk vrij rendier maakt de schuilplaats zwakker.');
    return q;
  }
  if (r.status === 'deer') {
    const m = await measure(db, world, now);
    const spot = await hideout(db, world, mine);
    const { q, ok } = await mutate(db, r.id, (x) => {
      if (x.status !== 'deer') return false;
      const free = mine.filter((p) => x.data.by[p.id] && x.data.by[p.id].deer).length;
      const v = m.army * XMAS.camp.perPlayer * Math.max(1, mine.length);
      const min = XMAS.camp.min * unitValue({ spear: 1 });
      x.data.units = questGuards(Math.max(v, min) * (1 - XMAS.deer.weaker * free), m.age);
      x.data.start = { ...x.data.units }; x.data.free = free;
      Object.assign(x, spot);
      next(x, 'camp', now);
    });
    if (ok) await clanSay(db, q.team_id, now, `De rendieren wijzen de weg: de schuilplaats van ${XMAS.villain} staat op de wereldkaart! ${countUnits(q.data.units)} kerstbarbaren bewaken de kooi. Val samen aan: wie sneuvelt bij hen, komt niet terug, en elk van ons opent één slot.`);
    return q;
  }
  if (r.status === 'cage') return free(db, world, r, now);
  return r;
}

// een vrije plek op de wereldkaart, midden tussen de steden van de clan
async function hideout(db, world, mine) {
  const cx = mine.reduce((a, p) => a + p.x, 0) / Math.max(1, mine.length); const cy = mine.reduce((a, p) => a + p.y, 0) / Math.max(1, mine.length);
  const taken = (await db.prepare("SELECT x, y FROM towns UNION ALL SELECT x, y FROM camps UNION ALL SELECT x, y FROM hills WHERE status = 'active'").all()).results;
  taken.push(...await questSpots(db), ...await xmasSpots(db));
  const terrain = lazyTerrain(world.seed, world.size);
  return findSpot(terrain, cx, cy, taken, 3) || findSpot(terrain, cx, cy, taken, 2) || { x: Math.round(cx), y: Math.round(cy) };
}
// waar staat er een schuilplaats? (andere dingen op de kaart blijven ervan weg)
export const xmasSpots = async (db) => (await db.prepare("SELECT x, y FROM xmas WHERE x IS NOT NULL AND status != 'lost'").all()).results.map((q) => ({ ...q, d: 3.2 }));

// Eenmalig (ONE_OFF): de schuilplaatsen van clans die klaar zijn, van de wereldkaart halen (zonder plek tekent de browser niets, en de
// tegel komt vrij voor iets anders). De steden blijven onaangeroerd: iedereen houdt zijn geschenk, en het verhaal blijft te lezen.
export async function clearHideouts(db) {
  const r = await db.prepare("UPDATE xmas SET x = NULL, y = NULL, version = version + 1 WHERE status = 'done' AND x IS NOT NULL").run();
  return { hideouts: r.meta.changes };
}

// de Kerstman is vrij: iedereen krijgt een ander geschenk (over alle clans heen, zolang er genoeg soorten zijn)
async function free(db, world, r, now) {
  const all = await players(db);
  const list = [...GIFT_IDS]; let h = (world.seed || 1) >>> 0;
  for (let i = list.length - 1; i > 0; i--) { h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) >>> 0; const j = h % (i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  const { q, ok } = await mutate(db, r.id, (x) => {
    if (x.status === 'done') return false;
    x.data.gifts = {}; x.data.given = {};
    all.forEach((p, i) => { if (p.team_id === x.team_id) { x.data.gifts[p.id] = list[i % list.length]; x.data.locks[p.id] = x.data.locks[p.id] || now; } });
    x.data.units = {};
    next(x, 'done', now);
  });
  if (!ok) return q;
  const tm = await db.prepare('SELECT name FROM teams WHERE id = ?').bind(q.team_id).first();
  await herald(db, now, 'xmas', `Hohoho! ${tm ? tm.name : 'Een clan'} heeft de Kerstman bevrijd uit de schuilplaats van ${XMAS.villain}.`, true);
  await clanSay(db, q.team_id, now, 'De kooi is open, de Kerstman is vrij! Als dank kreeg ieder van ons een eigen geschenk. Het staat klaar: zet het op een mooie plek in je stad.');
  return q;
}

// wat bij dit hoofdstuk hoort in de steden zetten (ook bij wie later bij de clan komt)
async function handOut(db, world, q, mine, now) {
  const todo = mine.filter((p) => {
    const x = p.xm && p.xm.id === q.id ? p.xm : null;
    if (q.status === 'trail') return !x;
    if (q.status === 'deer') return !x || x.deer === undefined;
    if (q.status === 'done' && !(q.data.given || {})[p.id] && q.data.gifts[p.id]) return true;
    return !!(x && x.deer && !x.deer.free);
  });
  const did = {}; let more = false;
  for (const p of todo) {
    if (db.ctx && db.ctx.count > 36) { more = true; break; }
    const { town } = await mutateTown(db, world, p.town, now, (s) => {
      if (q.status === 'trail') startTrail(s, q.id, world.speed);
      else if (q.status === 'deer') startDeer(s, q.id);
      else { endTrail(s); endDeer(s); if (q.status === 'done') giveGift(s, q.data.gifts[p.id]); }
    });
    if (q.status === 'done') did[p.id] = now;
    const x = town.state.xm;
    if (x && x.id === q.id && x.deer && x.deer.free) await xmasReport(db, q.team_id, p.id, x, now); // hij was net op tijd vrij
  }
  if (q.status !== 'done' || q.data.all) return;
  await mutate(db, q.id, (x) => { Object.assign(x.data.given, did); if (!more) x.data.all = 1; });
  for (const id of Object.keys(did)) {
    await addReport(db, int(id), now, 'trade', 'Een geschenk van de Kerstman', { type: 'xmas', q: 'gift', gift: q.data.gifts[id] });
  }
}

// Wat een speler in zijn stad deed, bij de clan optellen (bij /state: s.xm is daar net bijgerekend). Meestal niets te doen, dus geen vraag.
export async function xmasReport(db, team, playerId, xm, now, known = null) {
  if (!xm || !xm.id) return false;
  const got = xm.got || 0; const deer = xm.deer && xm.deer.free && xm.deer.n ? xm.deer.free : 0;
  if (!got && !deer) return false;
  if (known && (known.got || 0) >= got && (!deer || known.deer)) return false;
  const { q, ok } = await mutate(db, xm.id, (x) => {
    if (x.team_id !== team) return false;
    const b = x.data.by[playerId] || {};
    if ((b.got || 0) >= got && (!deer || b.deer)) return false;
    x.data.by[playerId] = { got: Math.max(b.got || 0, got), ...(deer || b.deer ? { deer: b.deer || deer } : {}) };
  });
  if (!ok) return false;
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM players WHERE team_id = ? AND bot = 0').bind(team).first()).n;
  const by = Object.values(q.data.by);
  const full = q.status === 'trail' ? by.reduce((a, b) => a + (b.got || 0), 0) >= xmasNeed(n) : q.status === 'deer' && by.filter((b) => b.deer).length >= n;
  if (full) await db.prepare('UPDATE xmas SET until = ?, version = version + 1 WHERE id = ? AND status = ?').bind(now, q.id, q.status).run();
  return true;
}

// ---------- de schuilplaats ----------

const homeOf = async (db, id) => { const h = await db.prepare('SELECT id, x, y, state FROM towns WHERE player_id = ?').bind(id).first(); if (h) h.state = J(h.state, {}); return h; };

export async function marchToXmas({ db, world, player, now }, body, kind) {
  const q = await load(db, int(body.targetId));
  if (!world.xmas || !q || q.team_id !== player.team_id) throw new GameError('Deze schuilplaats is er niet (meer).');
  if (kind !== 'attack') throw new GameError('Dat kan je hier niet doen.');
  if (q.status !== 'camp' && q.status !== 'cage') throw new GameError(q.status === 'done' ? 'De Kerstman is al vrij.' : 'De schuilplaats is nog niet gevonden.');
  const units = {};
  for (const k of MARCH_UNITS) { if (k === 'noble') continue; const v = int(body.units && body.units[k]); if (v > 0) units[k] = v; }
  if (!countUnits(units)) throw new GameError('Kies troepen.');
  if (q.status === 'cage') {
    if (q.data.locks[player.id]) throw new GameError('Jouw slot is al open. Nu de anderen nog!');
    if (countUnits(units) < XMAS.cage.crew) throw new GameError(`Stuur minstens ${XMAS.cage.crew} soldaten om je slot te openen.`);
  }
  const home = await homeOf(db, player.id);
  const dur = travelMs(world, home, q, slowestSpeed(units, home.state.tech || null) * buffMult(home.state.buffs, 'roads'));
  await mutateTown(db, world, home.id, now, (s) => {
    for (const k of Object.keys(units)) if ((s.units[k] || 0) < units[k]) throw new GameError(`Niet genoeg ${UNITS[k].name.toLowerCase()}s thuis.`);
    for (const k of Object.keys(units)) { s.units[k] -= units[k]; if (!s.units[k]) delete s.units[k]; }
  }, () => ({ after: [marchRow({ player: player.id, team: player.team_id, kind: 'attack', from: home, tkind: 'xmas', to: q, units, at: now, arrive: now + dur })] }));
  return { ok: true, arriveAt: now + dur };
}

// de wachters voor het slagveld van een live slag (game.js)
export async function xmasGuards(db, id) { const q = await load(db, id); return q && q.status === 'camp' ? { id: q.id, units: q.data.units } : null; }

// Een leger komt aan (resolveMarch in game.js). offer = zelf besturen of automatisch (maybeOfferBattle).
export async function xmasMarch(db, world, m, now, offer) {
  const t = m.arrive_at;
  if (m.status === 'battle') { // vangnet: een slag die nooit afgerond werd
    await db.prepare("UPDATE battles SET status = 'done', version = version + 1, updated_at = ? WHERE march_id = ? AND status != 'done'").bind(now, m.id).run();
    m.status = 'out';
    return attackXmas(db, world, m, t);
  }
  const busy = await db.prepare("SELECT id FROM battles WHERE target_kind = 'xmas' AND target_id = ? AND status != 'done' AND march_id != ? LIMIT 1").bind(m.target_id, m.id).first();
  if (busy) { await db.prepare('UPDATE marches SET arrive_at = MAX(arrive_at, ?), lock_until = ? WHERE id = ?').bind(now + 15000, now + 15000, m.id).run(); return null; }
  const q = await load(db, m.target_id);
  if (q && q.status === 'camp' && await offer(m, xmasTitle)) return null;
  return attackXmas(db, world, m, t);
}

const allOpen = (q, ids) => ids.every((id) => q.data.locks[id]);

// Een aanval (automatisch, of de uitslag van een live slag: override), of een ploeg die haar slot komt openen.
export async function attackXmas(db, world, m, t, override = null) {
  const p = await participants(db, m, t);
  const ids = (await db.prepare('SELECT id FROM players WHERE team_id = ? AND bot = 0').bind(m.team_id).all()).results.map((r) => r.id);
  const home = () => (override ? override.build([{ key: 'guard', units: {} }], {}).attLeft : m.units); // wie er terugkeert zonder slag
  let b = null; let groups = null; let fate = null; let mode = null; let open = false; let fallen = {}; const rescued = {};
  const { q } = await mutate(db, m.target_id, (x) => {
    mode = null; open = false;
    if (x.team_id !== m.team_id) return false;
    if (x.status === 'cage') {
      if (x.data.locks[m.player_id] || countUnits(m.units) < XMAS.cage.crew) return false;
      mode = 'lock'; open = true; x.data.locks[m.player_id] = t;
      if (allOpen(x, ids)) x.until = t;
      return true;
    }
    if (x.status !== 'camp') return false;
    mode = 'fight';
    groups = [{ key: 'guard', units: { ...x.data.units } }];
    const ctx = { attSmithy: p.smithy, attTech: p.tech };
    b = tendWounded(override ? override.build(groups, ctx) : resolveBattle({ ...ctx, attUnits: m.units, groups }), [p.heal || healPer(0), 0]);
    if (b.attWins) b = { ...b, groupsLeft: [{ key: 'guard', units: {} }], groupsLost: [{ key: 'guard', units: { ...x.data.units } }] };
    fate = fateOf(b, groups); fallen = clean(b.attLost);
    // een deel van de gesneuvelden was enkel gewond: hun makkers (en de rendieren) brengen hen naar huis
    const left = { ...b.attLeft }; const lost = {};
    for (const k of Object.keys(fallen)) { const r = Math.round(fallen[k] * XMAS.camp.back); rescued[k] = r; left[k] = (left[k] || 0) + r; lost[k] = fallen[k] - r; }
    b = { ...b, attLeft: clean(left), attLost: clean(lost) };
    x.data.units = clean(b.groupsLeft[0].units);
    const v = unitValue(b.groupsLost[0].units);
    x.data.kills[m.player_id] = (x.data.kills[m.player_id] || 0) + v;
    const won = !countUnits(x.data.units);
    if (!x.data.locks[m.player_id] && (won || x.data.kills[m.player_id] >= XMAS.camp.share * unitValue(x.data.start))) { x.data.locks[m.player_id] = t; open = true; }
    if (won) { next(x, 'cage', t, XMAS.cage.waitMs); if (allOpen(x, ids)) x.until = t; }
    return true;
  }, () => [backRow(m, mode === 'fight' ? b.attLeft : home(), {}, t)]);
  if (mode !== 'fight') {
    if (!mode) await sendBack(db, m, home(), {}, t);
    if (mode === 'lock') {
      await addReport(db, m.player_id, t, 'attack', 'Jouw slot van de kooi is open!', { type: 'xmas', q: 'lock' });
      await clanSay(db, m.team_id, t, `${p.attacker ? p.attacker.name : 'Een clanlid'} heeft een slot van de kooi geopend (${ids.filter((id) => q.data.locks[id]).length} van ${ids.length}).`);
      if (q.until <= t) await free(db, world, q, t);
    } else await addReport(db, m.player_id, t, 'attack', 'De schuilplaats is al ingenomen', { type: 'xmas', q: 'gone' });
    return null;
  }
  const lost = clean(b.groupsLost[0].units);
  // (geen gevechtspunten en geen tellers voor de titels: je verliest hier niemand, dus het telt ook niet mee voor de ranglijst)
  const seed = xmasSeed(q.id);
  const replay = !override && p.attacker && !p.attacker.bot ? await saveReplay(db, {
    v: 1, kind: 'field', xmas: true, title: xmasTitle, attP: m.player_id, att: m.units, defGroups: groups, smithyA: p.smithy, smithyD: 0, techA: p.tech || null, techD: null,
    dir: { x: m.from_x - m.to_x, y: m.from_y - m.to_y }, campSeed: seed, view: { seed, camp: true, field: true }, civA: p.civ, civD: null,
    side: { att: { name: p.attacker.name, color: p.attacker.color || '#2e6fb5' }, def: GANG },
    fate, res: { attWins: b.attWins, attLost: fallen, defLost: lost, loot: {}, bounty: null, healed: b.healed || null },
  }, t, [m.player_id]) : null;
  const won = q.status !== 'camp';
  await addReport(db, m.player_id, t, 'attack', won ? 'De schuilplaats van Grimbaard is gevallen!' : `Aanval op de schuilplaats: ${countUnits(lost)} kerstbarbaren verslagen`, {
    type: 'xmas', q: 'fight', attWins: won, attacker: { name: p.attacker ? p.attacker.name : '?', town: p.attacker ? p.attacker.town : '?' }, defender: { name: GANG.name, town: xmasTitle },
    attUnits: m.units, attLost: b.attLost, rescued: clean(rescued), defUnits: groups[0].units, defLost: lost, left: countUnits(q.data.units), open, live: !!override, replay, ...(b.healed ? { healed: b.healed } : {}),
  });
  if (won) {
    const shut = ids.filter((id) => !q.data.locks[id]).length;
    if (!shut) await free(db, world, q, t);
    else await clanSay(db, m.team_id, t, `${p.attacker ? p.attacker.name : 'Een clanlid'} versloeg de laatste kerstbarbaren! De kooi heeft nog ${shut} gesloten ${shut === 1 ? 'slot' : 'sloten'}. Wie nog niets opende: stuur minstens ${XMAS.cage.crew} soldaten.`);
  }
  return { attWins: won, attLeft: b.attLeft, attLost: b.attLost, defLost: lost, loot: {}, bounty: null, healed: b.healed || null, replay };
}

// ---------- wat de browser te zien krijgt ----------

// Enkel het verhaal van je eigen clan. xm = s.xm uit je stad (net bijgerekend).
export async function xmasPublic(db, world, player, xm, now) {
  if (!world.xmas) return null;
  let q = parse(await db.prepare('SELECT * FROM xmas WHERE team_id = ?').bind(player.team_id).first());
  if (!q) return null;
  if (LIVE.includes(q.status) && xm && xm.id === q.id && await xmasReport(db, player.team_id, player.id, xm, now, q.data.by[player.id])) q = await load(db, q.id);
  const mine = (await db.prepare('SELECT id, name FROM players WHERE team_id = ? AND bot = 0 ORDER BY id').bind(player.team_id).all()).results;
  const d = q.data; const by = d.by || {}; const start = unitValue(d.start || {});
  return {
    id: q.id, status: q.status, at: q.at, until: q.until, endAt: world.xmas_end, x: q.x, y: q.y,
    need: xmasNeed(mine.length), got: Object.values(by).reduce((a, b) => a + (b.got || 0), 0),
    units: d.units || null, start: d.start ? countUnits(d.start) : 0, free: d.free || 0, gift: (d.gifts || {})[player.id] || null,
    crew: mine.map((p) => ({ id: p.id, name: p.name, got: (by[p.id] || {}).got || 0, deer: !!(by[p.id] || {}).deer, lock: !!(d.locks || {})[p.id], part: start ? Math.min(1, ((d.kills || {})[p.id] || 0) / start) : 0 })),
  };
}
