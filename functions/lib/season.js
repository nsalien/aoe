// De eindstand van een seizoen: de ranglijst (ook /leaderboard), en bij de afsluiting de titels en de erelijst.
//
// Een seizoen wordt één keer afgerekend (settleSeason): de eerste plaats per statistiek krijgt haar titel (SEASON_TITLES), de winnende
// clan wordt Kampioen, de tellers gaan naar het account (career) en de stand naar de tabel seasons. Dat gebeurt bij het eerste verzoek of
// de eerste cron-tik nadat het spel gedaan is, en in elk geval vóór /admin/reset iets wist: zo gaat er niets meer verloren.
import { settleBuilds, townScore } from '../../public/shared/sim.js';
import { QUEST_ARMY, withQuestArmy } from './quest.js';
import { SEASON_TITLES, TITLE_RULES, seasonLegends, titlesOn } from '../../public/shared/titles.js';
import { vassalShare } from './vassal.js';
import { parseStats, STAT_KEYS } from './stats.js';
import { parseTitles } from './titles.js';
import { SEASON_MIN_MS } from './civdraw.js';

// alle spelers met hun punten (hoogste eerst) en de clans
export async function standings(db, now) {
  const rows = (await db.prepare(
    `SELECT t.id, t.state, t.name AS town, p.id AS pid, p.name, p.team_id, p.kill_pts, p.bot, p.stats, p.account_id, a.title, ${QUEST_ARMY}
     FROM towns t JOIN players p ON p.id = t.player_id LEFT JOIN accounts a ON a.id = p.account_id`,
  ).all()).results;
  const teams = (await db.prepare('SELECT id, name, color FROM teams').all()).results;
  const vrows = (await db.prepare('SELECT player_id, lord_player FROM vassals').all()).results;
  const players = rows.map((r) => {
    const s = withQuestArmy(settleBuilds(JSON.parse(r.state), now), r); // zie /map: geen volledige advance() per stad
    const build = townScore(s);
    return {
      id: r.pid, account: r.account_id, name: r.name, title: r.title || null, town: r.town, teamId: r.team_id, build, kills: r.kill_pts, score: build + r.kill_pts, bot: !!r.bot,
      botTier: r.bot && s.bot ? s.bot.tier || null : null, stats: parseStats(r.stats),
    };
  });
  // heren krijgen een deel van de punten van hun vazallen
  const byId = new Map(players.map((p) => [p.id, p]));
  const share = vassalShare(vrows, (id) => (byId.get(id) ? byId.get(id).build : 0));
  for (const p of players) {
    p.vassalPts = share[p.id] || 0; p.score += p.vassalPts;
    p.vassals = vrows.filter((v) => v.lord_player === p.id).length;
    const lord = vrows.find((v) => v.player_id === p.id);
    p.lord = lord && byId.get(lord.lord_player) ? byId.get(lord.lord_player).name : null;
  }
  players.sort((a, b) => b.score - a.score);
  return {
    players,
    teams: teams.map((tm) => ({
      ...tm,
      score: players.filter((p) => p.teamId === tm.id).reduce((a, p) => a + p.score, 0),
      members: players.filter((p) => p.teamId === tm.id).map((p) => p.name),
    })).sort((a, b) => b.score - a.score),
  };
}

// wie staat op 1 per statistiek (gelijk = samen, 0 = niemand; enkel echte spelers) → { sleutel: [spelers] }
export function seasonWinners(players, winnerTeam = null) {
  const out = {};
  const real = players.filter((p) => !p.bot);
  for (const { k, id } of SEASON_TITLES) {
    const val = (p) => (k === 'score' ? p.score : p.stats[k]) || 0;
    const top = Math.max(0, ...real.map(val));
    if (top > 0) out[id] = real.filter((p) => val(p) === top);
  }
  const won = winnerTeam ? real.filter((p) => p.teamId === winnerTeam) : [];
  if (won.length) out.kampioen = won;
  return out;
}

// Eén keer per wereld (seasons.world_key is uniek, alles in één batch: twee verzoeken tegelijk delen nooit dubbel uit). Een wereld die
// korter dan SEASON_MIN_MS liep, een versnelde testwereld of een wereld met één speler telt niet als seizoen.
export async function settleSeason(db, world, now) {
  if (!world || world.settled_at) return null;
  const end = world.ended_at || now;
  const mark = db.prepare('UPDATE world SET settled_at = ? WHERE id = 1 AND settled_at IS NULL').bind(now);
  const long = end - world.start_at >= SEASON_MIN_MS;
  const { players, teams } = long && titlesOn(world) ? await standings(db, end) : { players: [], teams: [] };
  const real = players.filter((p) => !p.bot && p.account);
  if (real.length < 2) { await mark.run(); world.settled_at = now; return { skipped: true }; }
  const won = seasonWinners(players, world.winner_team);
  const accounts = (await db.prepare('SELECT id, titles, career FROM accounts WHERE id IN (SELECT account_id FROM players)').all()).results;
  const key = String(world.created_at);
  const names = Object.fromEntries(Object.entries(won).map(([id, list]) => [id, list.map((p) => p.name)]));
  const data = {
    titles: names, teams: teams.map(({ name, color, score, members }) => ({ name, color, score, members })),
    players: players.map((p) => ({ name: p.name, account: p.account || null, town: p.town, team: (teams.find((t) => t.id === p.teamId) || {}).name || null, bot: p.bot || undefined, score: p.score, stats: p.stats })),
  };
  const st = [];
  for (const a of accounts) {
    const p = real.find((x) => x.account === a.id);
    if (!p) continue;
    const old = parseTitles(a.career); // (zelfde vorm: een JSON-object)
    const career = { seasons: (Number(old.seasons) || 0) + 1 };
    for (const k of STAT_KEYS) career[k] = (Number(old[k]) || 0) + (p.stats[k] || 0);
    st.push(db.prepare('UPDATE accounts SET career = ? WHERE id = ?').bind(JSON.stringify(career), a.id));
    const ids = Object.keys(won).filter((id) => won[id].includes(p));
    const firsts = ids.filter((id) => id !== 'kampioen').length;
    const wins = ((parseTitles(a.titles).kampioen || {}).n || 0) + (ids.includes('kampioen') ? 1 : 0);
    for (const id of seasonLegends({ stats: p.stats, firsts, wins: ids.includes('kampioen') ? wins : 0 })) { ids.push(id); (names[id] ||= []).push(p.name); }
    if (career.seasons >= TITLE_RULES.seasons && !parseTitles(a.titles).veteraan) ids.push('veteraan');
    // elke titel op zijn eigen sleutel: n = hoe vaak, s = de afgelopen seizoenen (einde), at = de laatste keer (dan is ze weer 'nieuw')
    for (const id of ids) {
      const had = parseTitles(a.titles)[id] || {};
      st.push(db.prepare(`UPDATE accounts SET titles = json_set(titles, '$.${id}', json(?)) WHERE id = ?`).bind(JSON.stringify({ at: now, n: (had.n || 0) + 1, s: [...(had.s || []), end].slice(-10) }), a.id));
    }
  }
  st.unshift(db.prepare('INSERT INTO seasons (world_key, start_at, end_at, winner, data) VALUES (?, ?, ?, ?, ?)').bind(key, world.start_at, end, world.winner_name || null, JSON.stringify(data)));
  st.push(mark);
  try { await db.batch(st); } catch (e) {
    if (!/UNIQUE/i.test(String(e && e.message))) throw e; // een ander verzoek was net eerder
  }
  world.settled_at = now;
  return { titles: names };
}
