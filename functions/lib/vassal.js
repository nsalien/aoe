// Edelmannen, trouw en vazallen.
// Elke stad heeft trouw (0-100, in towns.state.loy; ontbreekt = 100). Wint een aanvaller met levende edelmannen, dan daalt
// de trouw: de eerste edelman op een stad met volle trouw doet LOYALTY.first (-50), elke volgende nobleHit(Adelshof van de
// aanvaller) (-30, of -35 met Adelshof 3). Wie de trouw op 0 brengt, maakt de stad zijn vazal (ook als anderen het meeste deden):
//   - ze stuurt om de VASSAL.tributeMs een karavaan met schatting (VASSAL.tribute = de helft van haar productie) naar haar heer;
//   - ze kan haar heer en diens clanleden niet aanvallen (en de heer haar niet);
//   - een bot-vazal stuurt zijn heer ook versterking als die aangevallen wordt (bots.js);
//   - de heer krijgt een deel van haar punten (scoreShare).
// Vrij komen: vanzelf na VASSAL.ms (3 dagen, `until`), eerder als een clanlid van de vazal de heer verslaat (liberateByAttack),
// of als de heer of de vazal het spel verlaat. Daarna is de stad LOYALTY.shieldMs beschermd tegen edelmannen.
// (Vazallen van 3/12/2026 zonder einddatum (until = 0) kregen er een via migratie 0018: since + 3 dagen.)
import { LOYALTY, VASSAL, RES, nobleHit } from '../../public/shared/rules.js';
import { rates, isVassal, loyalty, townScore } from '../../public/shared/sim.js';
import { mutateTown, addReport, travelMs } from './game.js';
import { MARKET } from '../../public/shared/rules.js';

// waarom de edelmannen van deze aanval niets kunnen doen (of null als het wel mag)
// defScore = de punten van de verdediger vóór de slag (zoals de aanvaller ze zag; zonder: nu)
export function nobleBlock(s, t, attScore, lordCount, defScore = townScore(s)) {
  if (isVassal(s, t)) return 'Deze stad is al vazal.';
  if (s.loyShield && s.loyShield > t) return 'Deze stad is net bevrijd en nog beschermd tegen edelmannen.';
  if (defScore < attScore * LOYALTY.minScore) {
    return `Deze stad is veel kleiner dan de jouwe (${Math.round(defScore)} punten, minder dan ${Math.round(LOYALTY.minScore * 100)}% van jouw ${Math.round(attScore)}): daar doen edelmannen niets.`;
  }
  if (lordCount >= VASSAL.maxPerLord) return `Je hebt al ${VASSAL.maxPerLord} vazallen.`;
  return null;
}

// Pas de trouw aan na een gewonnen aanval (in de mutateTown van de verdediger). Geeft een samenvatting terug.
// att = { playerId, name, townId, town, score, court } (court = niveau van het Adelshof van de aanvaller)
// defScore = de punten van de stad vóór de slag: haar gesneuvelde troepen tellen nog mee (zoals op de kaart vóór de aanval)
export function applyNobles(s, t, nobles, att, lordCount, defScore) {
  if (!nobles) return null;
  const why = nobleBlock(s, t, att.score, lordCount, defScore);
  const before = Math.floor(loyalty(s));
  if (why) return { nobles, before, after: before, blocked: why };
  const hit = nobleHit(att.court);
  let v = loyalty(s);
  let first = false;
  for (let i = 0; i < nobles && v > 0; i++) {
    if (v >= LOYALTY.max) { v -= LOYALTY.first; first = true; } else v -= hit;
  }
  const after = Math.max(0, v);
  s.loy = after;
  const out = { nobles, before, after: Math.floor(after), hit, first, conquered: after < 1 }; // (de trouw herstelde intussen een fractie)
  if (out.conquered) {
    s.loy = 0;
    s.vas = { lord: att.playerId, lname: att.name, ltown: att.townId, ltname: att.town, since: t, until: t + VASSAL.ms };
  }
  return out;
}

export async function lordCount(db, playerId) {
  const r = await db.prepare('SELECT COUNT(*) AS c FROM vassals WHERE lord_player = ?').bind(playerId).first();
  return r ? r.c : 0;
}

export async function addVassal(db, townId, playerId, s, t) {
  await db.prepare(
    `INSERT OR REPLACE INTO vassals (town_id, player_id, lord_player, lord_town, since, until, next_tribute)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(townId, playerId, s.vas.lord, s.vas.ltown, t, s.vas.until || 0, s.vas.until ? Math.min(s.vas.until, t + VASSAL.tributeMs) : t + VASSAL.tributeMs).run();
}

// Banden tussen mij en een andere speler, in één vraag: rel = 'lord' (ik ben zijn heer), 'vassal' (hij is mijn heer) of null;
// lordTeam = de clan van mijn heer als ik vazal ben (die clan val ik niet aan), anders 0.
export async function vassalTies(db, me, other) {
  const rows = (await db.prepare(
    `SELECT v.player_id, v.lord_player, lp.team_id AS lord_team FROM vassals v JOIN players lp ON lp.id = v.lord_player
     WHERE v.player_id = ? OR (v.player_id = ? AND v.lord_player = ?)`,
  ).bind(me, other, me).all()).results;
  let rel = null; let lordTeam = 0;
  for (const r of rows) {
    if (r.player_id === me) { lordTeam = r.lord_team || 0; if (r.lord_player === other) rel = 'vassal'; }
    else if (r.lord_player === me) rel = 'lord';
  }
  return { rel, lordTeam };
}

// zet een vazal vrij (in de stad zelf én in de tabel)
export async function freeVassal(db, world, row, t, why) {
  const del = await db.prepare('DELETE FROM vassals WHERE town_id = ?').bind(row.town_id).run();
  if (!del.meta.changes) return false;
  const { town } = await mutateTown(db, world, row.town_id, t, (s) => {
    s.vas = null;
    delete s.loy;
    s.loyShield = t + LOYALTY.shieldMs;
  });
  const lord = await db.prepare('SELECT name FROM players WHERE id = ?').bind(row.lord_player).first();
  const lname = lord ? lord.name : '?';
  const text = {
    time: [`${town.name} is weer vrij`, `${town.name} is niet langer je vazal`],
    ransom: [`Losgeld betaald: ${town.name} is vrij`, `${town.name} kocht zich vrij`], // (vrijkopen kan niet meer)
    attack: [`${town.name} is bevrijd`, `${town.name} werd bevrijd`],
    gone: [`${town.name} is weer vrij`, `${town.name} is vrij`],
  }[why] || [`${town.name} is vrij`, `${town.name} is vrij`];
  const data = { type: 'vassal', event: 'free', why, town: town.name, lord: lname, shieldUntil: t + LOYALTY.shieldMs };
  await addReport(db, row.player_id, t, 'vassal', text[0], data);
  await addReport(db, row.lord_player, t, 'vassal', text[1], data);
  return true;
}

// Na een gewonnen aanval op de heer: zijn vazallen uit het team van de aanvaller zijn vrij.
export async function liberateByAttack(db, world, lordPlayer, attackerTeam, t) {
  const rows = (await db.prepare(
    'SELECT v.* FROM vassals v JOIN players p ON p.id = v.player_id WHERE v.lord_player = ? AND p.team_id = ?',
  ).bind(lordPlayer, attackerTeam).all()).results;
  const freed = [];
  for (const r of rows) if (await freeVassal(db, world, r, t, 'attack')) freed.push(r.town_id);
  return freed;
}

// Schatting en einde van de vazallen die aan de beurt zijn (licht: hooguit 2 per verzoek, via de index).
export async function processVassals(db, world, now, max = 2) {
  const due = (await db.prepare('SELECT * FROM vassals WHERE next_tribute <= ? ORDER BY next_tribute LIMIT ?').bind(now, max).all()).results;
  for (const v of due) {
    try {
      if (v.until && v.until <= now) { await freeVassal(db, world, v, v.until, 'time'); continue; } // na 3 dagen vanzelf vrij
      await sendTribute(db, world, v, now);
    } catch (e) {
      console.error('vassal', v.town_id, e && e.stack);
    }
  }
}

async function sendTribute(db, world, v, now) {
  const lock = await db.prepare('UPDATE vassals SET next_tribute = ? WHERE town_id = ? AND next_tribute = ?')
    .bind(v.until ? Math.min(v.until, now + VASSAL.tributeMs) : now + VASSAL.tributeMs, v.town_id, v.next_tribute).run();
  if (!lock.meta.changes) return;
  const lordTown = await db.prepare('SELECT t.id, t.x, t.y, p.team_id FROM towns t JOIN players p ON p.id = t.player_id WHERE t.id = ?').bind(v.lord_town).first();
  if (!lordTown) { await db.prepare('DELETE FROM vassals WHERE town_id = ?').bind(v.town_id).run(); return; }
  const hours = VASSAL.tributeMs / 3600000;
  const { town, result: res } = await mutateTown(db, world, v.town_id, now, (s) => {
    const r = rates(s, world.speed);
    const out = {};
    for (const k of RES) {
      const amt = Math.floor(Math.min(s.res[k], r[k] * hours * VASSAL.tribute));
      if (amt > 0) { out[k] = amt; s.res[k] -= amt; }
    }
    return out;
  });
  if (!Object.keys(res).length) return;
  const owner = await db.prepare('SELECT team_id FROM players WHERE id = ?').bind(v.player_id).first();
  const dur = travelMs(world, town, lordTown, MARKET.merchantSpeed);
  await db.prepare(
    `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y,
       units, res, depart_at, arrive_at, status) VALUES (?, ?, 'tribute', ?, ?, ?, 'town', ?, ?, ?, ?, '{}', ?, ?, ?, 'out')`,
  ).bind(v.player_id, owner ? owner.team_id : 0, v.town_id, town.x, town.y, lordTown.id, lordTown.team_id, lordTown.x, lordTown.y,
    JSON.stringify(res), now, now + dur).run();
}

// punten die een heer krijgt van zijn vazallen: { lordPlayerId: punten }
export function vassalShare(rows, scoreOf) {
  const out = {};
  for (const v of rows) out[v.lord_player] = (out[v.lord_player] || 0) + Math.round((scoreOf(v.player_id) || 0) * VASSAL.scoreShare);
  return out;
}

export { loyalty };
