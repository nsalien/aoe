// Het account van een speler beschermen: een rem op het raden van wachtwoorden, een wachtwoord wijzigen of (door het beheer) herstellen, en
// andere toestellen afmelden. Verlopen sessies en oude pogingen ruimt de cron-worker elk uur op (sweep).
import { GameError } from './http.js';
import { hashPassword, newSalt, safeEqual, validatePassword } from './auth.js';

// Zoveel foute pogingen mogen er per tijdvak. both = voor één account vanaf één adres, from = vanaf één adres (alle accounts samen), who = voor
// één account vanaf eender waar (ruim: anders kan iemand een ander expres buitensluiten; wie al aangemeld is, merkt er niets van).
export const TRIES = { ms: 15 * 60000, both: 8, from: 40, who: 120, admin: 8 };

const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
const ipOf = (request) => request.headers.get('cf-connecting-ip') || '-';

// de tellers voor deze poging: [[sleutel, grens], …]
async function keysOf(request, who) {
  const ip = ipOf(request);
  if (who === 'admin') return [[await hex(`beheer|${ip}`), TRIES.admin]];
  const w = String(who).toLowerCase().slice(0, 60);
  return [[await hex(`beide|${ip}|${w}`), TRIES.both], [await hex(`adres|${ip}`), TRIES.from], [await hex(`account|${w}`), TRIES.who]];
}

// Mag er nog een poging? who = de naam die iemand intikt, of 'admin'. Geeft { fail, ok }: roep fail() op na een fout wachtwoord, ok() na een juist.
export async function tries(db, request, who, now) {
  const keys = await keysOf(request, who); const q = keys.map(() => '?').join(', ');
  const rows = (await db.prepare(`SELECT k, n, at FROM login_tries WHERE k IN (${q}) AND at > ?`).bind(...keys.map(([k]) => k), now - TRIES.ms).all()).results;
  const full = rows.find((r) => r.n >= keys.find(([k]) => k === r.k)[1]);
  if (full) {
    const min = Math.max(1, Math.ceil((full.at + TRIES.ms - now) / 60000));
    throw new GameError(`Te veel foute pogingen. Probeer het over ${min} ${min === 1 ? 'minuut' : 'minuten'} opnieuw.`, 429);
  }
  return {
    fail: () => db.batch(keys.map(([k]) => db.prepare(
      'INSERT INTO login_tries (k, n, at) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN at > ?3 THEN n + 1 ELSE 1 END, at = CASE WHEN at > ?3 THEN at ELSE ?2 END',
    ).bind(k, now, now - TRIES.ms))),
    ok: async () => { if (rows.some((r) => r.k === keys[0][0])) await db.prepare('DELETE FROM login_tries WHERE k = ?').bind(keys[0][0]).run(); },
  };
}

// een nieuw wachtwoord voor een account; alle sessies van de speler vervallen, behalve die van dit toestel (keep = de gehashte sleutel)
async function setPassword(db, accountId, pw, keep = '') {
  const salt = newSalt(); const hash = await hashPassword(pw, salt);
  await db.batch([
    db.prepare('UPDATE accounts SET pass_hash = ?, salt = ? WHERE id = ?').bind(hash, salt, accountId),
    db.prepare('UPDATE players SET pass_hash = ?, salt = ? WHERE account_id = ?').bind(hash, salt, accountId),
    db.prepare('DELETE FROM sessions WHERE player_id IN (SELECT id FROM players WHERE account_id = ?) AND token != ?').bind(accountId, keep),
  ]);
}

// de speler wijzigt zelf zijn wachtwoord (old = het huidige)
export async function changePassword(db, request, player, old, pw, now) {
  const acc = player.account_id && await db.prepare('SELECT id, login, pass_hash, salt FROM accounts WHERE id = ?').bind(player.account_id).first();
  if (!acc) throw new GameError('Je hebt nog geen account: meld je één keer opnieuw aan.');
  const t = await tries(db, request, acc.login, now);
  if (!safeEqual(await hashPassword(String(old || ''), acc.salt), acc.pass_hash)) { await t.fail(); throw new GameError('Je huidige wachtwoord klopt niet.', 403); }
  validatePassword(pw);
  if (pw === old) throw new GameError('Kies een ander wachtwoord dan je huidige.');
  await setPassword(db, acc.id, pw, player._sid);
  await t.ok();
}

// enkel de andere toestellen afmelden
export async function logoutOthers(db, player) {
  const r = await db.prepare('DELETE FROM sessions WHERE player_id = ? AND token != ?').bind(player.id, player._sid || '').run();
  return r.meta.changes || 0;
}

// Beheer: een speler is zijn wachtwoord kwijt. Geeft een tijdelijk wachtwoord dat de beheerder doorgeeft (het staat nergens bewaard).
export async function resetPassword(db, name) {
  const a = await db.prepare('SELECT id, login FROM accounts WHERE login = ?1 OR id = (SELECT account_id FROM players WHERE name = ?1) ORDER BY login = ?1 DESC LIMIT 1').bind(name).first();
  if (!a) throw new GameError('Geen account met die naam gevonden.', 404);
  const ABC = 'abcdefghjkmnpqrstuvwxyz23456789'; // (zonder l, i, o, 0 en 1: makkelijk over te tikken)
  const pw = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => ABC[b % ABC.length]).join('').replace(/(.{4})(?=.)/g, '$1-');
  await setPassword(db, a.id, pw);
  return { login: a.login, password: pw };
}

// elk uur (cron): verlopen sessies en oude pogingen weg
export const sweep = (db, now) => db.batch([
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
  db.prepare('DELETE FROM login_tries WHERE at < ?').bind(now - TRIES.ms),
]);
