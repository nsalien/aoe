// Op bezoek bij een clanlid: zijn dorp bekijken zoals het er nu uitziet (enkel kijken, er wordt niets bewaard).
//
// De browser tekent het met dezelfde stadsweergave als je eigen stad (public/js/visit.js), en heeft daarvoor de toestand van de stad
// nodig. Die geven we nooit in haar geheel: enkel wat er te zien is (KEEP, KEEP_TERR). Voorraad, bevolking en troepen staan apart in
// `info`: precies wat het Team-venster een clanlid al toont.
import { ensureTerritory, advance, publicSummary, totalVillagers, homePop, popCap } from '../../public/shared/sim.js';
import { RES } from '../../public/shared/rules.js';
import { GameError } from './http.js';
import { awayPops } from './game.js';

const KEEP = ['t', 'civ', 'buildings', 'builds', 'walls', 'gates', 'wq', 'rub', 'villagers', 'units', 'field', 'harvests', 'nodes', 'boats', 'boatJob', 'tech', 'buffs', 'xm'];
const KEEP_TERR = ['seed', 'ex', 'cl', 'lots', 'dep', 'back', 'boar', 'prey', 'fights'];

// de stad zoals een bezoeker ze ziet (s = de bijgerekende toestand)
export function visitState(s) {
  const out = {};
  for (const k of KEEP) if (s[k] !== undefined) out[k] = s[k];
  out.terr = {};
  for (const k of KEEP_TERR) if (s.terr[k] !== undefined) out.terr[k] = s.terr[k];
  // het barbarenkamp: hoe groot het is en of er nu een overval loopt, niet wanneer de volgende komt
  out.terr.camp = { ...s.terr.camp, next: null };
  return out;
}

export async function visitTown(db, world, player, id, now) {
  // de stad en de andere dorpen van de clan (om van het ene naar het andere te gaan) in één vraag; de database zet ze op naam (hier
  // sorteren met localeCompare kost de eerste keer 5 ms rekentijd)
  const r = await db.prepare(
    `SELECT t.id, t.name, t.x, t.y, t.state, p.id AS pid, p.name AS pname, p.team_id, p.last_seen, p.kill_pts, (SELECT title FROM accounts WHERE id = p.account_id) AS title,
            (SELECT json_group_array(json(o.j)) FROM (SELECT json_object('id', t2.id, 'town', t2.name, 'player', p2.name) AS j
               FROM players p2 JOIN towns t2 ON t2.player_id = p2.id WHERE p2.team_id = ? AND p2.id != ? ORDER BY p2.name COLLATE NOCASE) o) AS clan
     FROM towns t JOIN players p ON p.id = t.player_id WHERE t.id = ?`,
  ).bind(player.team_id, player.id, id).first();
  if (!r) throw new GameError('Dit dorp bestaat niet (meer).', 404);
  if (!r.team_id || r.team_id !== player.team_id) throw new GameError('Je kan enkel op bezoek bij iemand van je eigen clan.', 403);
  const away = (await awayPops(db, [r.pid]))[r.pid] || 0;
  const s = JSON.parse(r.state);
  ensureTerritory(s, r.id);
  advance(s, now, world.speed);
  const res = {};
  for (const k of RES) res[k] = Math.floor(s.res[k]);
  return {
    now,
    town: { id: r.id, name: r.name, x: r.x, y: r.y, playerId: r.pid, player: r.pname, title: r.title || null, lastSeen: r.last_seen, state: visitState(s) },
    info: {
      ...publicSummary(s), killPts: r.kill_pts, res, villagers: totalVillagers(s),
      pop: { used: homePop(s) + away, cap: popCap(s), away },
    },
    clan: JSON.parse(r.clan || '[]'),
  };
}
