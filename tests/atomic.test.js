// Cloudflare kan een verzoek op elk moment afbreken. Hier sneuvelt het na elke databasevraag één keer, en daarna loopt het spel gewoon verder:
// er mag nooit een soldaat of een steen bij komen of verdwijnen (functions/lib/atomic.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handle } from '../functions/lib/routes.js';
import { saveTown, loadTown } from '../functions/lib/game.js';
import { marchRow, GoneError } from '../functions/lib/atomic.js';

const dir = new URL('../migrations/', import.meta.url);
const SCHEMA = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort().map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n;\n');
const clock = Date.now; let skip = 0; Date.now = () => clock() + skip; // (vooruit tot het slot van 30 s op een afgebroken leger voorbij is)

// D1 in het geheugen; een batch is alles of niets (zoals op Cloudflare). kill = zoveel vragen lukken nog
function d1() {
  const raw = new DatabaseSync(':memory:'); raw.exec(SCHEMA);
  const st = { n: 0, kill: Infinity }; const tick = () => { if (st.n >= st.kill) throw new Error('afgebroken'); st.n++; };
  const stmt = (sql, args = []) => {
    const run = () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; };
    return { run0: run, bind: (...a) => stmt(sql, a), first: async () => { tick(); return raw.prepare(sql).get(...args) ?? null; }, all: async () => { tick(); return { results: raw.prepare(sql).all(...args) }; }, run: async () => { tick(); return run(); } };
  };
  const batch = async (list) => { tick(); raw.exec('BEGIN'); try { const out = list.map((s) => s.run0()); raw.exec('COMMIT'); return out; } catch (e) { raw.exec('ROLLBACK'); throw e; } };
  return { raw, st, prepare: (sql) => stmt(sql), batch };
}
async function world() {
  const db = d1(); const env = { DB: db, ADMIN_KEY: 'k' }; const later = [];
  const call = async (method, path, body, cookie) => {
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers: { 'content-type': 'application/json', 'x-admin-key': 'k', ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) }), env, waitUntil: (p) => later.push(p.catch(() => {})) });
    while (later.length) await later.shift();
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await call('POST', '/admin/reset', { teamSize: 2, seed: 7, bots: 0, fixedClans: true, quests: true });
  const P = {}; for (const n of ['Anna', 'Bert', 'Cees', 'Dirk']) P[n] = (await call('POST', '/register', { name: n, password: 'geheim123' })).cookie;
  const now = Date.now(); const sql = (q, ...v) => db.raw.prepare(q).run(...v); const one = (q, ...v) => db.raw.prepare(q).get(...v); const all = (q, ...v) => db.raw.prepare(q).all(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000); sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  const [a, b] = all('SELECT id FROM teams ORDER BY id').map((r) => r.id); sql("UPDATE players SET team_id = CASE WHEN name IN ('Anna', 'Dirk') THEN ? ELSE ? END", a, b);
  sql("UPDATE towns SET state = json_set(state, '$.civ', CASE id % 2 WHEN 0 THEN 'greek' ELSE 'egypt' END)"); // (het volk wordt geloot: hier altijd hetzelfde)
  // niemand werkt en er is een markt: enkel wat we zelf verplaatsen, telt
  sql(`UPDATE towns SET state = json_set(state, '$.units.sword', 40, '$.res.stone', 2000, '$.villagers', json('{"food":0,"wood":0,"stone":0,"gold":0,"idle":6}'), '$.buildings[#]', json('{"id":90,"type":"market","x":3,"y":9,"level":3}'))`);
  const town = (n) => one('SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n).id;
  return { db, call, P, sql, one, all, town };
}
const TROOPS = ['marches', 'support', 'quest_troops', 'hill_troops'];
const swords = (w) => w.all('SELECT state FROM towns').reduce((n, t) => n + (JSON.parse(t.state).units.sword || 0), 0)
  + TROOPS.reduce((n, tb) => n + w.all(`SELECT units FROM ${tb}`).reduce((a, r) => a + (JSON.parse(r.units).sword || 0), 0), 0);
const stone = (w) => Math.round(w.all('SELECT state FROM towns').reduce((n, t) => n + JSON.parse(t.state).res.stone, 0) + w.all('SELECT res FROM marches').reduce((n, r) => n + (JSON.parse(r.res).stone || 0), 0)
  + w.all("SELECT data FROM quests WHERE kind = 'site'").reduce((n, q) => n + Object.values(JSON.parse(q.data || '{}').got || {}).reduce((a, g) => a + (g.stone || 0), 0), 0));
const arrive = (w) => w.sql('UPDATE marches SET depart_at = ?, arrive_at = ?', Date.now() - 60000, Date.now() - 5);
const march = (w, body, who = 'Anna') => w.call('POST', '/march', body, w.P[who]);
const support = (w) => march(w, { kind: 'support', targetKind: 'town', targetId: w.town('Dirk'), units: { sword: 10 } });
const look = (who) => (w) => w.call('GET', '/state', null, w.P[who]);

async function everyCut(prep, act, check = () => {}) {
  skip = 0; let total = Infinity;
  for (let k = -1; k < total; k++) {
    const w = await world(); await prep(w); const was = [swords(w), stone(w)];
    w.db.st.n = 0; if (k >= 0) w.db.st.kill = k;
    const r = await act(w).catch(() => null); if (k < 0) { total = w.db.st.n; assert.ok(!r || r.status === 200, JSON.stringify(r && r.data)); }
    w.db.st.kill = Infinity; skip += 40000;
    for (const n of ['Anna', 'Dirk', 'Bert']) await look(n)(w);
    assert.deepEqual([swords(w), stone(w)], was, k < 0 ? 'zonder onderbreking' : `afgebroken na ${k} vragen`);
    check(w);
  }
  skip = 0;
  return total;
}
const quiet = (fn) => async () => { const e = console.error; console.error = () => {}; try { await fn(); } finally { console.error = e; } };

test('een leger of karavaan vertrekt: samen met de stad, of helemaal niet', quiet(async () => {
  assert.ok(await everyCut(async () => {}, support) > 10);
  await everyCut(async () => {}, (w) => march(w, { kind: 'trade', targetKind: 'town', targetId: w.town('Dirk'), res: { stone: 500 } }));
}));

test('een leger komt thuis met buit, een karavaan en versterking komen aan: precies één keer', quiet(async () => {
  await everyCut(async (w) => { await support(w); w.sql("UPDATE marches SET status = 'back', res = '{\"stone\":300}'"); arrive(w); }, look('Anna'), (w) => assert.equal(w.all('SELECT id FROM marches').length, 0));
  await everyCut(async (w) => { await support(w); w.sql("UPDATE marches SET kind = 'trade', units = '{}', res = '{\"stone\":500}'"); arrive(w); }, look('Dirk'));
  await everyCut(async (w) => { await support(w); arrive(w); }, look('Dirk'), (w) => assert.equal(w.all('SELECT id FROM support').length, 1));
}));

test('versterking terughalen: weg uit de ene stad en onderweg in één keer', quiet(async () => {
  const there = async (w) => w.sql("INSERT INTO support (player_id, from_town, host_town, units) SELECT player_id, id, ?, '{\"sword\":10}' FROM towns WHERE id = ?", w.town('Dirk'), w.town('Anna'));
  await everyCut(there, (w) => w.call('POST', '/recall', { id: w.one('SELECT id FROM support').id }, w.P.Anna));
  await everyCut(there, (w) => w.call('POST', '/recall', { id: w.one('SELECT id FROM support').id, units: { sword: 4 } }, w.P.Anna));
}));

test('clanuitdagingen: lading voor het bouwwerk en troepen op het veld', quiet(async () => {
  const open = (kind, status) => async (w) => w.sql("UPDATE quests SET status = ?, x = 30, y = 30, start_at = ?, end_at = ?, data = ? WHERE kind = ?", status, Date.now() + (status === 'open' ? 2e8 : -1000), Date.now() + 3e8, JSON.stringify({ need: 9000, got: {}, by: {}, last: {}, kills: {} }), kind);
  const go = (kind, more) => (w) => march(w, { kind: kind === 'site' ? 'trade' : 'support', targetKind: 'quest', targetId: w.one('SELECT id FROM quests WHERE kind = ?', kind).id, ...more });
  await everyCut(open('site', 'active'), go('site', { res: { stone: 500 } }));
  await everyCut(async (w) => { await open('site', 'active')(w); await go('site', { res: { stone: 500 } })(w); arrive(w); }, look('Anna'));
  await everyCut(async (w) => { await open('field', 'open')(w); await go('field', { units: { sword: 10 } })(w); arrive(w); }, look('Anna'), (w) => assert.equal(w.all('SELECT id FROM quest_troops').length, 1));
}));

test('een aanval: de slag gebeurt één keer, en beide kanten krijgen hun rapport (ook als het verzoek kort erna afbreekt, staan de legers juist)', quiet(async () => {
  let none = 0; let runs = 0;
  skip = 0; let total = Infinity; let want = null;
  for (let k = -1; k < total; k++) {
    const w = await world(); await march(w, { kind: 'attack', targetKind: 'town', targetId: w.town('Bert'), units: { sword: 40 } });
    w.sql("UPDATE towns SET state = json_set(state, '$.units.sword', 0, '$.units.spear', 20) WHERE id = ?", w.town('Bert')); arrive(w); w.sql('UPDATE players SET last_seen = 0');
    w.db.st.n = 0; if (k >= 0) w.db.st.kill = k;
    await look('Anna')(w).catch(() => {}); if (k < 0) total = w.db.st.n;
    w.db.st.kill = Infinity; skip += 40000; w.sql('UPDATE players SET last_seen = 0'); await look('Anna')(w);
    const m = w.one('SELECT units, status FROM marches'); const left = JSON.parse(m.units).sword; const spear = JSON.parse(w.one('SELECT state FROM towns WHERE id = ?', w.town('Bert')).state).units.spear || 0;
    want ??= [left, spear]; assert.equal(m.status, 'back'); assert.deepEqual([left, spear], want, `afgebroken na ${k} vragen: geen tweede slag`);
    runs++; if (w.one('SELECT COUNT(*) AS n FROM reports').n < 2) none++;
  }
  skip = 0;
  assert.ok(none <= 9, `${none} van de ${runs} keer zonder rapport`);
}));

test('saveTown: een voorwaarde die niet meer geldt of een stad die net veranderde: er gebeurt niets', async () => {
  const w = await world(); const id = w.town('Anna'); const t = await loadTown(w.db, id); t.state.units.sword = 1;
  const row = marchRow({ player: 1, team: 1, kind: 'attack', from: { id, x: 1, y: 1 }, to: { id: 2, x: 2, y: 2 }, units: { sword: 39, spear: 0 }, at: 1, arrive: 2 });
  await assert.rejects(saveTown(w.db, t, { need: { sql: '1 = ?', args: [2] }, after: [row] }), GoneError);
  await assert.rejects(saveTown(w.db, { ...t, version: t.version + 1 }, { after: [row] }), (e) => e.constructor.name === 'ConflictError');
  assert.equal(w.all('SELECT id FROM marches').length, 0);
  const [none, r] = await saveTown(w.db, t, { after: [null, row] });
  assert.equal(none, null); assert.ok(r.meta.last_row_id); assert.equal(w.one('SELECT units FROM marches').units, '{"sword":39}');
});

test('een verkenning: de vangers sneuvelen één keer, de verkenners keren één keer terug en elk rapport komt er één keer', quiet(async () => {
  const { setDice } = await import('../functions/lib/game.js');
  // verkenner wint, vanger wint, verkenner wint, verkenner wint: 3 van de 4 terug, alle 3 de vangers dood
  const rolls = [6, 1, 1, 1, 6, 1, 6, 1];
  const n = await everyCut(async (w) => {
    w.sql("UPDATE towns SET state = json_set(state, '$.units.scout', 4)"); w.sql("UPDATE towns SET state = json_set(state, '$.units.catcher', 3) WHERE id = ?", w.town('Bert'));
    await march(w, { kind: 'scout', targetKind: 'town', targetId: w.town('Bert'), units: { scout: 4 } }); arrive(w);
  }, (w) => { let i = 0; setDice(() => rolls[i++ % rolls.length]); return look('Anna')(w); }, (w) => {
    const u = (who) => JSON.parse(w.one('SELECT state FROM towns WHERE id = ?', w.town(who)).state).units; const m = w.all("SELECT units FROM marches WHERE kind = 'scout'");
    assert.equal(u('Bert').catcher, undefined); assert.equal((u('Anna').scout || 0) + m.reduce((a, r) => a + JSON.parse(r.units).scout, 0), 3);
    assert.equal(w.one("SELECT COUNT(*) AS n FROM reports WHERE kind = 'scout'").n, 2, 'een rapport voor elk van beiden');
  });
  setDice(null);
  assert.ok(n > 3);
}));
