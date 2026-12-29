// Titels (public/shared/titles.js) uitdelen, bewaren en kiezen. Ze staan op het account van een speler (tabel accounts, migratie 0037):
// dat blijft bestaan als een nieuw seizoen alle spelers en steden wist. Computerspelers hebben geen account en verdienen dus niets.
import { TITLES, battleTitles, stateTitles, titlesOn } from '../../public/shared/titles.js';
import { STAT_KEYS, parseStats } from './stats.js';
import { GameError } from './http.js';

const obj = (txt) => { try { const o = JSON.parse(txt || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
export const parseTitles = obj;

// Titels toekennen: list = [{ player, ids }]. Alles in één batch; wie een titel al heeft, houdt zijn datum. In één UPDATE per titel
// (json_set op zijn eigen sleutel): twee gevechten tegelijk overschrijven elkaar dus nooit. De sleutels komen enkel uit TITLES.
export async function award(db, world, list, t) {
  if (!titlesOn(world)) return;
  const st = [];
  for (const { player, ids } of list) {
    for (const id of player ? new Set(ids) : []) {
      if (!TITLES[id]) continue;
      st.push(db.prepare(`UPDATE accounts SET titles = json_set(titles, '$.${id}', json(?)) WHERE id = (SELECT account_id FROM players WHERE id = ?) AND json_extract(titles, '$.${id}') IS NULL`)
        .bind(JSON.stringify({ at: t }), player));
    }
  }
  if (st.length) await db.batch(st);
}

// Na een gevecht: who = { att, def, help: [] } (nummers van spelers), data = het volledige rapport, bots = [aanvaller, verdediger] is een
// computer. Een fout hier mag een slag nooit tegenhouden.
export async function awardBattle(db, world, who, data, bots, t) {
  try {
    const got = battleTitles(data, bots);
    await award(db, world, [{ player: who.att, ids: got.att }, { player: who.def, ids: got.def }, ...(who.help || []).map((player) => ({ player, ids: got.help }))], t);
  } catch (e) { console.error('titels', e && e.stack); }
}

// de tellers van alle seizoenen samen: wat bewaard werd (career) + dit seizoen (zolang dat nog niet bijgeteld is)
export function careerStats(world, player) {
  const old = obj(player._career);
  const now = world.settled_at ? {} : parseStats(player.stats);
  const out = {};
  for (const k of STAT_KEYS) out[k] = (Number(old[k]) || 0) + (now[k] || 0);
  return out;
}

// Voor /state: de titels van deze speler. Kwam er onderweg een bij (stad, tellers), dan wordt die na het antwoord bewaard.
export function myTitles(ctx, state, soldiers) {
  const { world, player, now } = ctx;
  if (!player.account_id) return { title: null, titles: {}, titleSeen: 0 };
  const got = obj(player._titles);
  if (titlesOn(world) && !world.ended_at) {
    const fresh = stateTitles({ got, s: state, stats: careerStats(world, player), soldiers, now });
    if (fresh.length) {
      ctx.later((d) => award(d, world, [{ player: player.id, ids: fresh }], now));
      for (const id of fresh) got[id] = { at: now };
    }
  }
  return { title: player._title || null, titles: Object.fromEntries(Object.entries(got).map(([id, v]) => [id, v.at])), titleSeen: player._tseen || 0 };
}

// het venster Titels: wat je hebt, hoe ver je bent, wie van de spelers ze nog heeft, en de erelijst van vorige seizoenen
export async function titlesView(db, world, player) {
  const stats = careerStats(world, player);
  const prog = {};
  for (const [id, t] of Object.entries(TITLES)) if (t.stat) prog[id] = Math.min(t.goal, stats[t.stat] || 0);
  const others = (await db.prepare(
    'SELECT p.name, a.title, a.titles, tm.color FROM players p JOIN accounts a ON a.id = p.account_id LEFT JOIN teams tm ON tm.id = p.team_id ORDER BY p.name',
  ).all()).results.map((r) => ({ name: r.name, color: r.color, title: r.title, ids: Object.keys(obj(r.titles)) }));
  const seasons = (await db.prepare("SELECT id, start_at, end_at, winner, json_extract(data, '$.titles') AS titles FROM seasons ORDER BY end_at DESC LIMIT 20").all()).results
    .map((r) => ({ id: r.id, start: r.start_at, end: r.end_at, winner: r.winner, titles: obj(r.titles) }));
  return { on: titlesOn(world), title: player._title || null, titles: obj(player._titles), seen: player._tseen || 0, login: player._login || null, prog, players: others, seasons };
}

// een titel kiezen (null = geen); enkel een die je hebt
export async function chooseTitle(db, player, id) {
  if (!player.account_id) throw new GameError('Je hebt nog geen account met titels.');
  if (id == null || id === '') { await db.prepare('UPDATE accounts SET title = NULL WHERE id = ?').bind(player.account_id).run(); return null; }
  if (!Object.hasOwn(TITLES, id)) throw new GameError('Die titel bestaat niet.');
  const r = await db.prepare(`UPDATE accounts SET title = ? WHERE id = ? AND json_extract(titles, '$.${id}') IS NOT NULL`).bind(id, player.account_id).run();
  if (!r.meta.changes) throw new GameError('Die titel heb je nog niet verdiend.');
  return id;
}

export const seenTitles = (db, player, now) => db.prepare('UPDATE accounts SET title_seen = ? WHERE id = ?').bind(now, player.account_id || 0).run();

// Beheer: een titel met de hand geven (bv. van een seizoen waarvan de cijfers niet bewaard zijn). name = loginnaam of naam in het spel.
export async function giveTitle(db, name, id, now) {
  if (!Object.hasOwn(TITLES, id)) throw new GameError('Die titel bestaat niet.');
  const a = await db.prepare('SELECT id, login FROM accounts WHERE login = ?1 OR id = (SELECT account_id FROM players WHERE name = ?1) ORDER BY login = ?1 DESC LIMIT 1').bind(name).first();
  if (!a) throw new GameError('Geen account met die naam gevonden.');
  const r = await db.prepare(`UPDATE accounts SET titles = json_set(titles, '$.${id}', json(?)) WHERE id = ? AND json_extract(titles, '$.${id}') IS NULL`).bind(JSON.stringify({ at: now, n: 1 }), a.id).run();
  return { login: a.login, title: TITLES[id].name, had: !r.meta.changes };
}

// Eenmalig (ONE_OFF): de gevechten van vóór deze update alsnog nakijken, uit de rapporten van de aanvallers.
export async function titlesFromReports(db, world) {
  const ids = new Map((await db.prepare('SELECT id, name, bot FROM players').all()).results.map((p) => [p.name, p]));
  const reps = (await db.prepare(
    "SELECT player_id, created_at, data FROM reports WHERE kind = 'attack' AND created_at >= ? AND json_extract(data, '$.type') IN ('battle', 'field') AND (json_extract(data, '$.camp') IS NULL OR json_extract(data, '$.attWins') = 0) ORDER BY id LIMIT 150",
  ).bind(world.start_at).all()).results;
  const list = []; let n = 0;
  for (const r of reps) {
    const d = JSON.parse(r.data);
    const def = ids.get((d.defender || {}).name);
    const got = battleTitles(d, [false, !def || !!def.bot]);
    for (const [player, own] of [[r.player_id, got.att], [def && def.id, got.def], ...(d.supporters || []).map((s) => [(ids.get(s) || {}).id, got.help])]) {
      if (player && own.length) { list.push({ player, ids: own, t: r.created_at }); n += own.length; }
    }
  }
  for (const x of list) await award(db, world, [x], x.t);
  return { reports: reps.length, titles: n };
}
