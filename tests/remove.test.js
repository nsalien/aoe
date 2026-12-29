// Spelers die niet meer meespelen uit het spel halen (remove.js), via de eenmalige opdracht en via beheer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { wrapDb } from '../functions/lib/http.js';
import { getWorld, processDue } from '../functions/lib/game.js';
import { runOneOff, ONE_OFF } from '../functions/lib/relocate.js';

// D1-achtige database in het geheugen (node:sqlite) met alle migraties
async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => {
      const r = raw.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; } };
}

// Anna & Bert in de ene clan, Cas (stad 'Johannes Paulus  II') & Dirk (stad 'Burcht van Dirk') in de andere; vrede voorbij
async function world() {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 })).status, 200);
  const P = {};
  for (const [n, townName] of [['Anna'], ['Bert'], ['Cas', 'Johannes Paulus  II'], ['Dirk']]) {
    const r = await call('POST', '/register', { name: n, password: 'geheim123', civ: 'greek', townName });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    P[n] = r.cookie;
  }
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const all = (q, ...v) => db.raw.prepare(q).all(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20, '$.units.sword', 10)");
  const id = (n) => one('SELECT p.id, p.team_id, t.id AS tid, t.x, t.y FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = ?', n);
  return { db, call, P, sql, one, all, id, now };
}

const march = (w, o) => {
  const r = w.sql(
    `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y, units, res, depart_at, arrive_at, status)
     VALUES (?, ?, ?, ?, 0, 0, ?, ?, 0, 5, 5, ?, ?, ?, ?, ?)`,
    o.p.id, o.p.team_id, o.kind, o.p.tid, o.tk || 'town', o.target, JSON.stringify(o.units || { spear: 5 }), JSON.stringify(o.res || {}),
    o.depart, o.arrive, o.status || 'out',
  );
  return Number(r.lastInsertRowid);
};

test('spelers verwijderen: stad, legers en sporen weg, legers van anderen keren om, vazal vrij, lege clan weg, één keer', async () => {
  const w = await world();
  const { sql, one, all, now } = w;
  const [A, B, C, D] = ['Anna', 'Bert', 'Cas', 'Dirk'].map(w.id);
  assert.equal(A.team_id, B.team_id);
  assert.equal(C.team_id, D.team_id);
  assert.notEqual(A.team_id, C.team_id);
  const K = C.team_id;

  // legers onderweg
  const m1 = march(w, { p: A, kind: 'attack', target: C.tid, depart: now - 60000, arrive: now + 600000 }); // aanval op Cas
  const m2 = march(w, { p: A, kind: 'tribute', target: D.tid, units: {}, res: { food: 50 }, depart: now - 30000, arrive: now + 600000 }); // schatting aan Dirk
  const m3 = march(w, { p: C, kind: 'attack', target: A.tid, depart: now - 60000, arrive: now + 600000 }); // aanval van Cas
  const m4 = march(w, { p: A, kind: 'intercept', tk: 'march', target: m3, units: { sword: 3 }, depart: now - 20000, arrive: now + 100000 }); // Cas tegemoet
  const m5 = march(w, { p: B, kind: 'attack', target: D.tid, depart: now - 900000, arrive: now - 1000, status: 'battle' }); // slag in Dirks stad
  sql(`INSERT INTO battles (march_id, att_player, def_player, target_kind, target_id, title, status, choose_until, created_at, updated_at)
       VALUES (?, ?, ?, 'town', ?, 'x', 'live', 0, ?, ?)`, m5, B.id, D.id, D.tid, now, now);
  sql(`INSERT INTO battles (march_id, att_player, def_player, target_kind, target_id, title, status, choose_until, created_at, updated_at)
       VALUES (0, ?, NULL, 'practice', 0, 'oefen', 'live', 0, ?, ?)`, C.id, now, now);
  // gestationeerde troepen: Bert bij Cas, Cas bij Anna
  sql("INSERT INTO support (player_id, from_town, host_town, units) VALUES (?, ?, ?, '{\"spear\":4}')", B.id, B.tid, C.tid);
  sql("INSERT INTO support (player_id, from_town, host_town, units) VALUES (?, ?, ?, '{\"spear\":2}')", C.id, C.tid, A.tid);
  // Anna is vazal van Dirk
  sql('INSERT INTO vassals (town_id, player_id, lord_player, lord_town, since, until, next_tribute) VALUES (?, ?, ?, ?, ?, ?, ?)', A.tid, A.id, D.id, D.tid, now - 3600000, now + 86400000, now + 3600000);
  sql("UPDATE towns SET state = json_set(state, '$.loy', 0, '$.vas', json(?)) WHERE id = ?",
    JSON.stringify({ lord: D.id, lname: 'Dirk', ltown: D.tid, ltname: 'Burcht van Dirk', since: now - 3600000, until: now + 86400000 }), A.tid);
  // sporen: berichten, uitnodigingen, rapporten, meldingen, replays, notities van de bots, clanchat
  sql("INSERT INTO dms (pair, from_id, to_id, name, text, created_at) VALUES (?, ?, ?, 'Cas', 'hallo', ?)", `${Math.min(A.id, C.id)}:${Math.max(A.id, C.id)}`, C.id, A.id, now);
  sql("INSERT INTO clan_invites (team_id, player_id, kind, by_player, created_at) VALUES (?, ?, 'invite', ?, ?)", A.team_id, C.id, A.id, now);
  sql("INSERT INTO clan_invites (team_id, player_id, kind, by_player, created_at) VALUES (?, ?, 'request', ?, ?)", K, B.id, B.id, now);
  sql("INSERT INTO reports (player_id, created_at, kind, title, data) VALUES (?, ?, 'info', 'oud', '{}')", D.id, now);
  sql("INSERT INTO push_subs (player_id, endpoint, p256dh, auth, created_at) VALUES (?, 'https://fcm.googleapis.com/x', 'p', 'a', ?)", C.id, now);
  sql("INSERT INTO replays (created_at, who, data) VALUES (?, ?, '{}'), (?, ?, '{}')", now, `,${A.id},${C.id},`, now, `,${C.id},`);
  sql("INSERT INTO config (k, v) VALUES (?, '1')", `prey:${C.tid}`);
  sql("INSERT INTO messages (channel, player_id, name, text, created_at) VALUES (?, ?, 'Cas', 'clan', ?), ('world', ?, 'Cas', 'iedereen', ?)", `team:${K}`, C.id, now, C.id, now);

  // de echte opdracht staat klaar met de namen van de gebruiker
  const real = ONE_OFF.find((j) => j.key === 'remove-gestopt-1');
  assert.deepEqual(real.remove, ['Johannes Paulus  II', 'burcht van Matthyyy']);
  assert.ok(real.until > Date.UTC(2026, 10, 29));

  const wdb = wrapDb(w.db);
  const wld = await getWorld(wdb);
  // stadsnaam met enkele spatie, naam in andere hoofdletters, en een naam die niet bestaat
  const jobs = [{ key: 'test-weg', remove: ['Johannes Paulus II', 'burcht van DIRK', 'Niemand'] }];
  const done = await runOneOff(wdb, wld, now, jobs);
  assert.equal(done.length, 1);
  const r = done[0].r;
  assert.deepEqual(r.removed.map((p) => p.name), ['Cas', 'Dirk']);
  assert.deepEqual(r.missing, ['Niemand']);
  assert.equal(r.clans.length, 1);
  assert.equal(r.clans[0].removed, true);
  assert.ok(wdb.ctx.count <= 30, `binnen de limiet van de cron-worker (${wdb.ctx.count} vragen)`);

  // spelers, steden en clan weg
  assert.deepEqual(all('SELECT name FROM players ORDER BY name').map((x) => x.name), ['Anna', 'Bert']);
  assert.equal(one('SELECT COUNT(*) AS c FROM towns').c, 2);
  assert.equal(one('SELECT COUNT(*) AS c FROM teams WHERE id = ?', K).c, 0, 'de lege clan is weg');
  assert.equal(one('SELECT COUNT(*) AS c FROM teams WHERE id = ?', A.team_id).c, 1, 'de andere clan blijft');
  // legers van anderen keren om (met hun lading), die van de verwijderde spelers zijn weg
  const m = (i) => one('SELECT * FROM marches WHERE id = ?', i);
  assert.equal(m(m1).status, 'back');
  assert.equal(m(m1).arrive_at - now, 60000, 'even lang terug als het al onderweg was');
  assert.equal(m(m2).status, 'back');
  assert.equal(m(m2).res, JSON.stringify({ food: 50 }));
  assert.equal(m(m3), undefined, "het leger van Cas is weg");
  assert.equal(m(m4).status, 'back');
  assert.equal(m(m5).status, 'back');
  assert.equal(m(m5).arrive_at - now, 900000 - 1000, 'na een slag: de hele weg terug');
  assert.equal(m(m5).lock_until, 0);
  assert.equal(one('SELECT COUNT(*) AS c FROM battles').c, 0);
  // Berts troepen bij Cas gaan naar huis; die van Cas bij Anna zijn weg
  assert.equal(one('SELECT COUNT(*) AS c FROM support').c, 0);
  const ret = one("SELECT * FROM marches WHERE kind = 'return'");
  assert.equal(ret.player_id, B.id);
  assert.equal(ret.status, 'back');
  assert.equal(ret.units, '{"spear":4}');
  assert.ok(ret.arrive_at > now);
  // Anna is vrij en beschermd
  assert.equal(one('SELECT COUNT(*) AS c FROM vassals').c, 0);
  const sA = JSON.parse(one('SELECT state FROM towns WHERE id = ?', A.tid).state);
  assert.equal(sA.vas, null);
  assert.equal(sA.loy, undefined);
  assert.ok(sA.loyShield > now);
  // geen sporen meer
  for (const [q, n] of [
    ['SELECT COUNT(*) AS c FROM dms', 0], ['SELECT COUNT(*) AS c FROM clan_invites', 0], ['SELECT COUNT(*) AS c FROM push_subs', 0],
    [`SELECT COUNT(*) AS c FROM reports WHERE player_id IN (${C.id}, ${D.id})`, 0], [`SELECT COUNT(*) AS c FROM sessions WHERE player_id IN (${C.id}, ${D.id})`, 0],
    [`SELECT COUNT(*) AS c FROM config WHERE k = 'prey:${C.tid}'`, 0], [`SELECT COUNT(*) AS c FROM messages WHERE channel = 'team:${K}'`, 0],
    ["SELECT COUNT(*) AS c FROM messages WHERE channel = 'world'", 1],
  ]) assert.equal(one(q).c, n, q);
  assert.deepEqual(all('SELECT who FROM replays ORDER BY id').map((x) => x.who), [`,${A.id},`, ',']);
  // Anna en Bert horen wat er gebeurde
  const notes = all('SELECT player_id, title, data FROM reports WHERE player_id IN (?, ?) ORDER BY id', A.id, B.id);
  assert.equal(notes.filter((x) => x.title === 'Je leger keert om').length, 4, JSON.stringify(notes.map((x) => x.title)));
  assert.ok(notes.some((x) => x.player_id === B.id && x.title === 'Je troepen keren naar huis'));
  assert.ok(notes.some((x) => x.player_id === A.id && JSON.parse(x.data).why === 'gone'), 'Anna hoort dat ze vrij is');
  assert.match(JSON.parse(notes.find((x) => x.title === 'Je leger keert om').data).text, /Cas speelt niet meer mee/);

  // het spel loopt gewoon verder: de verwijderde spelers kunnen niet meer binnen, de anderen wel
  assert.equal((await w.call('GET', '/state', null, w.P.Cas)).status, 401);
  for (const path of ['/state', '/map', '/team', '/leaderboard', '/dm/list', '/reports']) {
    const res = await w.call('GET', path, null, w.P.Anna);
    assert.equal(res.status, 200, `${path}: ${JSON.stringify(res.data)}`);
  }
  const map = await w.call('GET', '/map', null, w.P.Anna);
  assert.equal(map.data.towns.length, 2);
  assert.equal((await w.call('GET', '/info')).data.players, 2);
  // alle legers komen thuis
  const before = JSON.parse(one('SELECT state FROM towns WHERE id = ?', B.tid).state).units.spear;
  await processDue(wrapDb(w.db), wld, now + 3 * 86400000, 200);
  assert.equal(one('SELECT COUNT(*) AS c FROM marches').c, 0);
  assert.equal(JSON.parse(one('SELECT state FROM towns WHERE id = ?', B.tid).state).units.spear, before + 5 + 4, 'Bert krijgt zijn troepen terug');

  // nooit twee keer; na de datum niet meer
  assert.equal((await runOneOff(wrapDb(w.db), wld, now + 60000, jobs)).length, 0);
  assert.equal((await runOneOff(wrapDb(w.db), wld, real.until + 1, [real])).length, 0);
});

test('speler verwijderen via beheer: zijn clan blijft als er nog iemand in zit; onbekende naam = fout', async () => {
  const w = await world();
  const A = w.id('Anna');
  let res = await w.call('POST', '/admin/remove', { name: 'anna' });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.deepEqual(res.data.removed.map((p) => p.name), ['Anna']);
  assert.deepEqual(res.data.clans, [{ name: res.data.clans[0].name, kept: 1 }]);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM teams WHERE id = ?', A.team_id).c, 1, 'Bert houdt zijn clan');
  assert.equal(w.id('Bert').team_id, A.team_id);
  res = await w.call('POST', '/admin/remove', { name: 'Niemand' });
  assert.equal(res.status, 400);
  assert.match(res.data.error, /Niet gevonden/);
  // zonder beheersleutel gaat het niet
  const raw = await handle({ request: new Request('http://x/api/admin/remove', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"Bert"}' }), env: { DB: w.db, ADMIN_KEY: 'k' } });
  assert.notEqual(raw.status, 200);
  assert.equal(w.one('SELECT COUNT(*) AS c FROM players').c, 3);
});

test('voorraad rechtzetten (eenmalig): enkel die speler, boven de opslag mag, niet onder 0, en nooit dubbel na een onderbreking', async () => {
  const w = await world();
  const [A, B] = ['Anna', 'Bert'].map(w.id);
  w.sql("UPDATE towns SET state = json_set(state, '$.res', json('{\"food\":6000,\"wood\":300,\"stone\":300,\"gold\":100}'))");
  const res = (p) => JSON.parse(w.one('SELECT state FROM towns WHERE player_id = ?', p.id).state).res;
  const wdb = wrapDb(w.db); const wld = await getWorld(wdb);
  const jobs = [{ key: 'test-voorraad', res: { player: A.id, add: { gold: 30000, food: -5000 } } }];
  const [{ r }] = await runOneOff(wdb, wld, w.now, jobs);
  assert.equal(r.after.gold - r.before.gold, 30000); assert.equal(r.before.food - r.after.food, 5000);
  assert.equal(Math.floor(res(A).gold), r.after.gold, 'ook als dat boven de opslag is');
  assert.equal(res(B).gold, 100, 'andere spelers niets');
  // later (peiling, bouwen) blijft het staan
  assert.ok((await w.call('GET', '/state', null, w.P.Anna)).data.town.state.res.gold >= 30000);
  assert.equal((await runOneOff(wdb, wld, w.now + 60000, jobs)).length, 0, 'maar één keer');
  // onderbroken na het bewaren van de stad: opnieuw geprobeerd na 5 minuten, maar niet nog eens bijgeteld
  const gold = res(A).gold;
  w.sql("UPDATE config SET v = ? WHERE k = 'once:test-voorraad'", `busy:${w.now}`);
  const again = await runOneOff(wdb, wld, w.now + 6 * 60000, jobs);
  assert.equal(again[0].r.already, true); assert.ok(res(A).gold < gold + 1000);
  // niet onder 0
  await runOneOff(wdb, wld, w.now, [{ key: 'test-leeg', res: { player: B.id, add: { food: -1e6 } } }]);
  assert.equal(Math.floor(res(B).food), 0);
  assert.equal(w.one("SELECT COUNT(*) AS c FROM reports WHERE kind != 'info'").c, 0, 'geen bericht aan de spelers');
  assert.ok(ONE_OFF.every((j) => j.until), 'elke opdracht vervalt (spelersnummers beginnen elk seizoen opnieuw)');
});
