// Alles of niets: wat bij elkaar hoort (een stad en het leger dat vertrekt of thuiskomt), gaat in één db.batch naar de database.
//
// Cloudflare kan een verzoek op elk moment afbreken (rekentijd op, een nieuwe versie van het spel). Ging de stad in de ene vraag en de mars
// in de volgende, dan verdween het leger dat net vertrok, of kwam een leger twee keer thuis (nagemeten op 1/1/2027, tests/atomic.test.js).
//
// Een batch is één transactie, maar een UPDATE die niets vindt (iemand anders bewaarde net) is geen fout: de rest zou gewoon doorgaan. Daarom
// krijgt elke andere opdracht van de batch een voorwaarde mee (guard). Een rij hier = { sql, args } waarvan de tekst eindigt op WHERE of AND.
// (Niet met changes(): zo werkt het overal hetzelfde, ook lokaal en in de tests.)

// voorwaarde die altijd geldt
export const ALWAYS = { sql: '1 = 1', args: [] };
export const guard = (db, row, g = ALWAYS) => db.prepare(`${row.sql} ${g.sql}`).bind(...row.args, ...g.args);
// een rij (bv. support, hills, quests) is nog zoals we ze lazen; col = de kolom die bij elke wijziging verandert
export const still = (table, id, col, v) => ({ sql: `EXISTS (SELECT 1 FROM ${table} WHERE id = ? AND ${col} = ?)`, args: [id, v] });

const alive = (u) => { const o = {}; for (const k of Object.keys(u || {})) if (u[k] > 0) o[k] = u[k]; return o; };
const some = (u) => Object.values(u || {}).some((n) => n > 0);

// ---------- legers ----------

// een nieuwe mars. from en to = { id, x, y }, tkind = 'town', 'hill', … , mode = zelf besturen of automatisch
export const marchRow = ({ player, team, kind, from, tkind = 'town', tteam = 0, to, units = {}, res = {}, at, arrive, mode = null, status = 'out' }) => ({
  sql: `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y,
       units, res, depart_at, arrive_at, pref_mode, status) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE`,
  args: [player, team, kind, from.id, from.x, from.y, tkind, to.id, tteam, to.x, to.y, JSON.stringify(alive(units)), JSON.stringify(res), at, arrive, mode, status],
});
// de mars is klaar
export const goneRow = (id) => ({ sql: 'DELETE FROM marches WHERE id = ? AND', args: [id] });
// de mars keert terug met wat overbleef (niemand en geen lading = weg), even lang als ze heen ging
export const backRow = (m, units, res, t) => (!some(units) && !(some(res) && !some(m.units)) ? goneRow(m.id) : {
  sql: "UPDATE marches SET status = 'back', units = ?, res = ?, depart_at = ?, arrive_at = ?, lock_until = 0 WHERE id = ? AND",
  args: [JSON.stringify(units), JSON.stringify(res), t, t + (m.arrive_at - m.depart_at), m.id],
});
// de mars staat er nog, heen of terug zoals we ze lazen: wie ze al verwerkte, deed dat in één keer, dus dan is er niets meer te doen
export const marchThere = (m) => ({ sql: `EXISTS (SELECT 1 FROM marches WHERE id = ? AND arrive_at = ? AND status ${m.status === 'back' ? '=' : '!='} 'back')`, args: [m.id, m.arrive_at] });

// ---------- rapporten ----------
export const reportStmt = (db, player, t, kind, title, data) => db.prepare('INSERT INTO reports (player_id, created_at, kind, title, data) VALUES (?, ?, ?, ?, ?)')
  .bind(player, t, kind, title, JSON.stringify(data));

// een rapport als rij van een batch (also.after), met de voorwaarde die guard eraan hangt
export const reportRow = (player, t, kind, title, data) => ({
  sql: 'INSERT INTO reports (player_id, created_at, kind, title, data) SELECT ?, ?, ?, ?, ? WHERE', args: [player, t, kind, title, JSON.stringify(data)],
});

// De voorwaarde van saveTown gold niet (meer): iemand anders verwerkte dit al, of het mag intussen niet meer.
export class GoneError extends Error {}
