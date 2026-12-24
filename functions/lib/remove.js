// Spelers die niet meer meespelen uit het spel halen (beheer: /admin/remove, of eenmalig via de cron-worker: ONE_OFF in
// relocate.js). Weg: de speler, zijn stad, zijn legers en gestationeerde troepen, rapporten, sessies, meldingen,
// uitnodigingen, privéberichten en slagen; uit replays van anderen verdwijnt enkel zijn toegang.
// Wat anderen naar zijn stad stuurden, keert om (aanvallen, verkenningen, versterking, karavanen en schatting, met hun
// lading), net als troepen die een leger van hem tegemoet gingen. Troepen van anderen in zijn stad gaan naar huis.
// Zijn vazallen zijn meteen vrij; was hij zelf vazal, dan vervalt dat. Een clan die zo leeg wordt, verdwijnt (met zijn
// chat en uitnodigingen); zitten er nog anderen in, dan blijft ze bestaan.
// Namen: de naam van de speler of van zijn stad (hoofdletters en dubbele spaties tellen niet). Enkel echte spelers, geen
// bots; een naam die op meer dan één speler past, wordt overgeslagen.
import { travelMs } from './game.js';
import { freeVassal } from './vassal.js';
import { relicsToClan, hillPlayerGone } from './hill.js';
import { questPlayerGone } from './quest.js';
import { slowestSpeed } from '../../public/shared/battle.js';

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const qs = (n) => Array(n).fill('?').join(', ');
const WHAT = { attack: 'aanval', scout: 'verkenning', support: 'versterking', trade: 'karavaan', tribute: 'schatting', intercept: 'leger' };

export async function findPlayers(db, names) {
  const rows = (await db.prepare(
    'SELECT p.id, p.name, p.team_id, p.bot, t.id AS tid, t.name AS tname, t.x, t.y FROM players p LEFT JOIN towns t ON t.player_id = p.id',
  ).all()).results;
  const found = []; const missing = []; const unclear = [];
  for (const n of names) {
    const k = norm(n);
    const hit = k ? rows.filter((r) => !r.bot && (norm(r.name) === k || norm(r.tname) === k)) : [];
    if (hit.length === 1) { if (!found.some((f) => f.id === hit[0].id)) found.push(hit[0]); } else (hit.length ? unclear : missing).push(n);
  }
  return { found, missing, unclear };
}

export async function removePlayers(db, world, names, now) {
  const { found, missing, unclear } = await findPlayers(db, names);
  const removed = [];
  for (const p of found) {
    await removeOne(db, world, p, now);
    removed.push({ id: p.id, name: p.name, town: p.tname });
  }
  // de clans waar ze in zaten: leeg = weg
  const clans = [];
  for (const id of [...new Set(found.map((p) => p.team_id))]) {
    const t = await db.prepare('SELECT id, name, (SELECT COUNT(*) FROM players WHERE team_id = teams.id) AS c FROM teams WHERE id = ?').bind(id).first();
    if (!t) continue;
    if (t.c > 0) { clans.push({ name: t.name, kept: t.c }); continue; }
    const empty = 'NOT EXISTS (SELECT 1 FROM players WHERE team_id = ?)';
    await db.batch([
      db.prepare(`DELETE FROM clan_invites WHERE team_id = ? AND ${empty}`).bind(id, id),
      db.prepare(`DELETE FROM messages WHERE channel = ? AND ${empty}`).bind(`team:${id}`, id),
      db.prepare(`DELETE FROM config WHERE k = ? AND ${empty}`).bind(`clan:${id}`, id),
      db.prepare(`DELETE FROM teams WHERE id = ? AND ${empty}`).bind(id, id),
    ]);
    clans.push({ name: t.name, removed: true });
  }
  return { removed, clans, missing, unclear };
}

async function removeOne(db, world, p, now) {
  const P = p.id;
  const T = p.tid ?? -1;
  const town = p.tname || p.name;
  // zijn vazallen zijn vrij (met de gewone bescherming daarna)
  const vas = (await db.prepare('SELECT * FROM vassals WHERE lord_player = ?').bind(P).all()).results;
  for (const v of vas) {
    try { await freeVassal(db, world, v, now, 'gone'); } catch (e) { console.error('verwijderen: vazal', v.town_id, e && e.stack); }
  }
  // Koning van de Heuvel: zijn troepen in de heuvelstad verdwijnen (was hij koning, dan een clanlid of leeg) en zijn
  // relikwieën gaan naar het grootste monument van zijn clan (zonder monument gaan ze verloren)
  try {
    await relicsToClan(db, world, P, p.team_id, now);
    await hillPlayerGone(db, world, P, now, 'removed');
    await questPlayerGone(db, world, P, now, true);
  } catch (e) { console.error('verwijderen: heuvel', e && e.stack); }
  const st = [];
  const note = (pid, title, text) => st.push(db.prepare('INSERT INTO reports (player_id, created_at, kind, title, data) VALUES (?, ?, ?, ?, ?)')
    .bind(pid, now, 'info', title, JSON.stringify({ type: 'info', text })));

  // troepen van anderen die in zijn stad gestationeerd staan, gaan naar huis
  if (p.tid != null) {
    const sup = (await db.prepare(
      `SELECT s.id, s.player_id, s.from_town, s.units, f.x AS fx, f.y AS fy, pl.team_id, pl.bot FROM support s
       JOIN towns f ON f.id = s.from_town JOIN players pl ON pl.id = s.player_id WHERE s.host_town = ? AND s.player_id != ?`,
    ).bind(T, P).all()).results;
    for (const sp of sup) {
      const dur = travelMs(world, { x: p.x, y: p.y }, { x: sp.fx, y: sp.fy }, slowestSpeed(JSON.parse(sp.units)));
      st.push(db.prepare(
        `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y,
           units, res, depart_at, arrive_at, status) VALUES (?, ?, 'return', ?, ?, ?, 'town', ?, ?, ?, ?, ?, '{}', ?, ?, 'back')`,
      ).bind(sp.player_id, sp.team_id, sp.from_town, sp.fx, sp.fy, T, sp.team_id, p.x, p.y, sp.units, now, now + dur));
      if (!sp.bot) note(sp.player_id, 'Je troepen keren naar huis', `Je troepen in ${town} keren naar huis: ${p.name} speelt niet meer mee.`);
    }
  }
  // wat anderen naar zijn stad stuurden (of zijn legers tegemoet), keert om; de lading gaat mee terug
  const turn = (await db.prepare(
    `SELECT m.id, m.player_id, m.kind, pl.bot FROM marches m LEFT JOIN players pl ON pl.id = m.player_id
     WHERE m.player_id != ? AND m.status IN ('out', 'battle')
       AND ((m.target_kind = 'town' AND m.target_id = ?) OR (m.target_kind = 'march' AND m.target_id IN (SELECT id FROM marches WHERE player_id = ?)))`,
  ).bind(P, T, P).all()).results;
  if (turn.length) {
    st.push(db.prepare(`UPDATE marches SET status = 'back', arrive_at = ? + MAX(1000, MIN(?, arrive_at) - depart_at), depart_at = ?, lock_until = 0
      WHERE id IN (${qs(turn.length)})`).bind(now, now, now, ...turn.map((m) => m.id)));
    for (const m of turn) {
      if (m.bot) continue;
      const what = m.kind === 'intercept' ? `Je leger dat ${p.name} tegemoet ging,` : `Je ${WHAT[m.kind] || 'leger'} naar ${town}`;
      note(m.player_id, 'Je leger keert om', `${what} keert om: ${p.name} speelt niet meer mee.`);
    }
  }
  // al de rest van de speler
  st.push(
    db.prepare('DELETE FROM battles WHERE att_player = ? OR def_player = ?').bind(P, P),
    db.prepare('DELETE FROM marches WHERE player_id = ?').bind(P),
    db.prepare('DELETE FROM support WHERE player_id = ? OR host_town = ?').bind(P, T),
    db.prepare('DELETE FROM vassals WHERE town_id = ? OR lord_player = ?').bind(T, P),
    db.prepare('DELETE FROM reports WHERE player_id = ?').bind(P),
    db.prepare('DELETE FROM sessions WHERE player_id = ?').bind(P),
    db.prepare('DELETE FROM push_subs WHERE player_id = ?').bind(P),
    db.prepare('DELETE FROM clan_invites WHERE player_id = ? OR by_player = ?').bind(P, P),
    db.prepare('DELETE FROM dms WHERE from_id = ? OR to_id = ?').bind(P, P),
    // replays: de anderen houden ze, hij niet (een nieuwe speler kan later hetzelfde nummer krijgen)
    db.prepare("UPDATE replays SET who = REPLACE(who, ?, ',') WHERE who LIKE ?").bind(`,${P},`, `%,${P},%`),
    db.prepare('DELETE FROM config WHERE k = ?').bind(`prey:${T}`),
    db.prepare('DELETE FROM towns WHERE player_id = ?').bind(P),
    db.prepare('DELETE FROM players WHERE id = ?').bind(P),
  );
  await db.batch(st);
}
