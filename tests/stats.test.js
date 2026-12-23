// Seizoensoverzicht: statistieken per speler (players.stats), opgeteld bij gevechten en speeltijd, aangevuld uit de rapporten
// (migratie 0023) en pas zichtbaar in /leaderboard als het spel gedaan is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { shares, tally, parseStats, PLAY_GAP } from '../functions/lib/stats.js';
import { realNow } from './clock.js';

const dir = new URL('../migrations/', import.meta.url);
const migrations = () => readdirSync(dir).filter((n) => n.endsWith('.sql')).sort();

async function rawDb() {
  const { DatabaseSync } = await import('node:sqlite');
  return new DatabaseSync(':memory:');
}

// D1-achtige database in het geheugen (node:sqlite) met alle migraties
async function memoryD1() {
  const raw = await rawDb();
  for (const f of migrations()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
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

// Anna & Bert, Cas & Dirk (twee clans), geen bots; de vrede is voorbij
async function world() {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie, extra = {}) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k', ...extra };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 })).status, 200);
  const P = {};
  for (const n of ['Anna', 'Bert', 'Cas', 'Dirk']) {
    const r = await call('POST', '/register', { name: n, password: 'geheim123', civ: 'greek' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    P[n] = r.cookie;
  }
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20, '$.units.sword', 10, '$.res.food', 3000, '$.res.wood', 3000)");
  const stats = (n) => parseStats(one('SELECT stats FROM players WHERE name = ?', n).stats);
  const town = (n) => one('SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n).id;
  return { db, call, P, sql, one, stats, town, now };
}

test('statistieken: shares verdeelt exact; tally telt op en voegt de punten in dezelfde query toe', async () => {
  assert.deepEqual(shares(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(shares(7, [0, 0]), [7, 0], 'geen troepen: alles naar de stad zelf');
  assert.deepEqual(shares(5, [3, 1]).reduce((a, v) => a + v, 0), 5);
  assert.deepEqual(shares(3, []), []);
  const db = await memoryD1();
  db.raw.prepare("INSERT INTO players (id, name, pass_hash, salt, team_id, created_at) VALUES (1, 'X', '-', '-', 1, 0)").run();
  let n = 0;
  const counted = { prepare: (q) => { n++; return db.prepare(q); } };
  await tally(counted, 1, 12.4, { att: 1, lost: 3, foo: 9, killed: 0 });
  await tally(counted, 1, 0, { att: 1, attWon: 1 });
  await tally(counted, 1, 0, {}); // niets: geen query
  await tally(counted, 0, 5, { att: 1 }); // geen speler (de Wachters): geen query
  assert.equal(n, 2);
  const row = db.raw.prepare('SELECT kill_pts, stats FROM players WHERE id = 1').get();
  assert.equal(row.kill_pts, 12);
  assert.deepEqual(JSON.parse(row.stats), { att: 2, lost: 3, attWon: 1 }, 'onbekende sleutels en nullen niet');
  assert.equal(parseStats('kapot').att, 0);
});

test('statistieken: een aanval met versterking telt bij aanvaller, verdediger en helper (en klopt met het rapport)', async () => {
  const w = await world();
  const { call, P, sql, one, stats, town } = w;
  // Cas helpt Dirk
  let r = await call('POST', '/march', { kind: 'support', targetKind: 'town', targetId: town('Dirk'), units: { spear: 8 } }, P.Cas);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'support'", Date.now() - 1000);
  await call('GET', '/state', null, P.Dirk);
  assert.equal(one('SELECT COUNT(*) AS c FROM support').c, 1);
  const pts0 = Object.fromEntries(['Anna', 'Cas', 'Dirk'].map((n) => [n, one('SELECT kill_pts FROM players WHERE name = ?', n).kill_pts]));
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Dirk'), units: { spear: 20, sword: 10 } }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql('UPDATE players SET last_seen = 0');
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'attack'", Date.now() - 120000);
  await call('GET', '/state', null, P.Bert);
  const rep = JSON.parse(one("SELECT data FROM reports WHERE kind = 'attack'").data);
  const cnt = (u) => Object.values(u || {}).reduce((a, v) => a + v, 0);
  const sum = (o) => Object.values(o || {}).reduce((a, v) => a + v, 0);
  const A = stats('Anna'); const D = stats('Dirk'); const C = stats('Cas');
  assert.equal(A.att, 1);
  assert.equal(A.attWon, rep.attWins ? 1 : 0);
  assert.equal(A.lost, cnt(rep.attLost));
  assert.equal(A.killed, cnt(rep.defLost));
  assert.equal(A.loot, sum(rep.loot));
  assert.equal(D.hit, 1);
  assert.equal(D.held, rep.attWins ? 0 : 1);
  assert.equal(D.looted, sum(rep.loot));
  assert.equal(C.hit, 0, 'een helper kreeg geen aanval binnen');
  assert.equal(D.lost + C.lost, cnt(rep.defLost), 'verliezen van de stad en de versterking samen');
  assert.equal(D.killed + C.killed, cnt(rep.attLost), 'de gesneuvelde aanvallers verdeeld');
  assert.ok(C.lost + C.killed > 0, 'de helper vocht mee');
  assert.equal(stats('Bert').att + stats('Bert').hit, 0);
  // de gevechtspunten komen er nog altijd bij (zelfde query)
  assert.ok(one("SELECT kill_pts FROM players WHERE name = 'Anna'").kill_pts >= pts0.Anna);
  assert.ok(one("SELECT kill_pts FROM players WHERE name = 'Dirk'").kill_pts + one("SELECT kill_pts FROM players WHERE name = 'Cas'").kill_pts > pts0.Dirk + pts0.Cas);
});

test('statistieken: speeltijd telt enkel de peiling van het spel als je bezig bent (act=1), uit een browser', async () => {
  const w = await world();
  const { call, P, sql, stats, one } = w;
  const B = { 'sec-fetch-mode': 'cors', 'user-agent': 'Mozilla/5.0 Chrome/140' }; // een gewone browser
  const at = (ms) => sql("UPDATE players SET play_at = ?, last_seen = ? WHERE name = 'Anna'", Date.now() - ms, Date.now() - ms);
  const anna = () => one("SELECT play_at, last_seen, odd_at, odd_n, odd_ua FROM players WHERE name = 'Anna'");
  at(70000);
  await call('GET', '/state?v=1&act=1', null, P.Anna, B);
  const p1 = stats('Anna').play;
  assert.ok(p1 >= 70000 && p1 < 75000, String(p1));
  assert.equal(anna().odd_n, 0, 'een browser wordt niet gemerkt');
  // een peiling binnen de minuut: niets geteld
  await call('GET', '/state?v=1&act=1', null, P.Anna, B);
  assert.equal(stats('Anna').play, p1);
  // lang weg: die pauze telt niet, de volgende peiling telt weer vanaf nu
  at(PLAY_GAP + 60000);
  await call('GET', '/state?v=1&act=1', null, P.Anna, B);
  assert.equal(stats('Anna').play, p1);
  assert.ok(Date.now() - anna().play_at < 5000);
  // het spel staat open maar je doet niets (of het is verborgen): geen act=1
  at(80000);
  await call('GET', '/state?v=1', null, P.Anna, B);
  assert.equal(stats('Anna').play, p1);
  assert.ok(Date.now() - anna().last_seen < 5000, 'wel online');
  // andere verzoeken tellen niet (de chat bleef in een verborgen tabblad elke minuut peilen), maar houden je online
  at(90000);
  await call('GET', '/chat?channel=world', null, P.Anna, B);
  await call('GET', '/leaderboard', null, P.Anna, B);
  assert.equal(stats('Anna').play, p1);
  assert.ok(Date.now() - anna().last_seen < 5000);
  assert.ok(Date.now() - anna().play_at >= 90000, 'het ankerpunt van de speeltijd blijft staan');
  // ... zodat de volgende echte peiling de tijd sindsdien wel telt
  await call('GET', '/state?v=1&act=1', null, P.Anna, B);
  const p2 = stats('Anna').play;
  assert.ok(p2 >= p1 + 90000 && p2 < p1 + 95000, String(p2 - p1));
  // geen browser (een script): telt niet en wordt gemerkt voor de beheerder (hooguit één keer per minuut)
  at(70000);
  await call('GET', '/state?v=1&act=1', null, P.Anna, { 'user-agent': 'python-requests/2.32' });
  await call('GET', '/state?v=1&act=1', null, P.Anna, { 'user-agent': 'python-requests/2.32' });
  assert.equal(stats('Anna').play, p2);
  assert.equal(anna().odd_n, 1);
  assert.equal(anna().odd_ua, 'python-requests/2.32');
  // een gestuurde browser (Selenium, Puppeteer: navigator.webdriver → wd=1) of headless Chrome ook
  sql("UPDATE players SET odd_at = 0 WHERE name = 'Anna'");
  at(70000);
  await call('GET', '/state?v=1&act=1&wd=1', null, P.Anna, B);
  assert.equal(stats('Anna').play, p2);
  assert.equal(anna().odd_n, 2);
  sql("UPDATE players SET odd_at = 0 WHERE name = 'Anna'");
  await call('GET', '/state?v=1', null, P.Anna, { 'sec-fetch-mode': 'cors', 'user-agent': 'Mozilla/5.0 HeadlessChrome/140' });
  assert.equal(anna().odd_n, 3);
  assert.equal(one("SELECT odd_n FROM players WHERE name = 'Bert'").odd_n, 0);
  // het spel is gedaan: geen speeltijd meer
  sql('UPDATE world SET ended_at = ?, winner_team = 1, winner_name = ?', Date.now(), 'Clan');
  at(90000);
  await call('GET', '/state?v=1&act=1', null, P.Anna, B);
  assert.equal(stats('Anna').play, p2);
});

test('statistieken: beheer toont speeltijd en verzoeken die niet uit een browser kwamen', async () => {
  const w = await world();
  const { call, P, sql } = w;
  sql("UPDATE players SET stats = json_set(stats, '$.play', 5400000) WHERE name = 'Bert'");
  await call('GET', '/state?v=1', null, P.Cas, { 'user-agent': 'curl/8.5' });
  const r = await call('GET', '/admin/status');
  assert.equal(r.status, 200);
  const by = Object.fromEntries(r.data.players.map((p) => [p.name, p]));
  assert.equal(by.Bert.play, 5400000);
  assert.equal(by.Anna.play, 0);
  assert.equal(by.Cas.odd_n, 1);
  assert.equal(by.Cas.odd_ua, 'curl/8.5');
  assert.deepEqual(by.Cas.odd_log.map((e) => e[1]), ['GET /state?v=1']);
  // acties van een script komen altijd in het logboek (een GET hooguit één keer per minuut)
  await call('GET', '/state?v=1', null, P.Cas, { 'user-agent': 'curl/8.5' });
  await call('POST', '/villagers', { food: 1 }, P.Cas, { 'user-agent': 'curl/8.5' });
  const cas = (await call('GET', '/admin/status')).data.players.find((p) => p.name === 'Cas');
  assert.deepEqual(cas.odd_log.map((e) => e[1]), ['GET /state?v=1', 'POST /villagers']);
  assert.equal(cas.odd_n, 1, 'per minuut geteld');
  assert.ok(by.Cas.odd_at > 0);
  assert.equal(by.Bert.odd_n, 0);
});

test('statistieken: /leaderboard toont ze pas als het spel gedaan is, met vanaf wanneer er geteld werd', async () => {
  const w = await world();
  const { call, P, sql } = w;
  sql("UPDATE players SET stats = '{\"att\":4,\"loot\":1200,\"play\":7200000}' WHERE name = 'Bert'");
  let r = await call('GET', '/leaderboard', null, P.Anna);
  assert.equal(r.status, 200);
  assert.equal(r.data.season, null);
  assert.ok(r.data.players.every((p) => !('stats' in p)), 'tijdens het spel geheim');
  const start = w.one('SELECT start_at FROM world').start_at;
  sql('UPDATE world SET ended_at = ?, winner_team = 1, winner_name = ?, stats_from = ?, play_from = ?', Date.now(), 'Clan', start + 86400000, start - 5);
  r = await call('GET', '/leaderboard', null, P.Anna);
  const bert = r.data.players.find((p) => p.name === 'Bert');
  assert.equal(bert.stats.att, 4);
  assert.equal(bert.stats.loot, 1200);
  assert.equal(bert.stats.play, 7200000);
  assert.equal(bert.stats.lost, 0, 'alle tellers, ook die nog 0 zijn');
  assert.equal(r.data.season.fightsFrom, start + 86400000);
  assert.equal(r.data.season.playFrom, null, 'vanaf de start = geen voetnoot');
});

test('statistieken: migratie 0023 vult het lopende seizoen aan uit de rapporten van de laatste 14 dagen', async () => {
  const raw = await rawDb();
  for (const f of migrations().filter((f) => f < '0023')) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const now = realNow(); // de migratie rekent met de klok van SQLite
  raw.prepare('INSERT INTO world (id, seed, size, start_at, prep_ms, war_ms, created_at) VALUES (1, 1, 56, ?, 0, 0, ?)').run(now - 30 * 86400000, now);
  for (const [id, n] of [[1, 'Anna'], [2, 'Bert'], [3, 'Cas']]) {
    raw.prepare("INSERT INTO players (id, name, pass_hash, salt, team_id, created_at) VALUES (?, ?, '-', '-', 1, 0)").run(id, n);
  }
  const rep = (pid, kind, ago, data) => raw.prepare('INSERT INTO reports (player_id, created_at, kind, title, data) VALUES (?, ?, ?, ?, ?)')
    .run(pid, now - ago * 86400000, kind, 'x', JSON.stringify(data));
  const def = (n) => ({ attacker: { name: '?' }, defender: { name: n } });
  // Anna plundert Bert (vazal en 2 relikwieën); Bert krijgt ook een verdedigingsrapport (telt niet dubbel)
  rep(1, 'attack', 1, { type: 'battle', attWins: true, ...def('Bert'), attLost: { spear: 4, sword: 6 }, defLost: { archer: 5 }, loot: { food: 100, wood: 100, stone: 50, gold: 50 }, noble: { conquered: true }, betray: false, relics: { stolen: 2 } });
  rep(2, 'defense', 1, { type: 'battle', attWins: true, ...def('Bert'), attLost: { spear: 4, sword: 6 }, defLost: { archer: 5 }, loot: { food: 300 } });
  // Bert valt (als verrader) Anna aan en verliest
  rep(2, 'attack', 2, { type: 'battle', attWins: false, ...def('Anna'), attLost: { spear: 20 }, defLost: { spear: 3 }, loot: { food: 0 }, noble: null, betray: true, relics: { noMonument: true } });
  // roverskamp, open veld en de Wachters van de heuvelstad
  rep(1, 'attack', 3, { type: 'battle', camp: true, attWins: true, ...def('Rovers'), attLost: { spear: 1 }, defLost: { spear: 7 }, loot: { food: 999 } });
  rep(3, 'attack', 1, { type: 'field', attWins: false, ...def('Bert'), attLost: { horse: 8 }, defLost: { spear: 2 } });
  rep(3, 'attack', 1, { type: 'battle', hill: true, attWins: false, ...def('De Wachters'), attLost: { horse: 30 }, defLost: { spear: 12 }, loot: {} });
  // te oud, of geen gevecht: telt niet
  rep(1, 'attack', 20, { type: 'battle', attWins: true, ...def('Bert'), attLost: { spear: 99 }, defLost: {}, loot: { food: 5000 } });
  rep(1, 'attack', 1, { type: 'campgone' });
  rep(1, 'scout', 1, { type: 'scout', success: true });
  raw.exec(readFileSync(new URL('0023_season_stats.sql', dir), 'utf8'));
  const st = (n) => JSON.parse(raw.prepare('SELECT stats FROM players WHERE name = ?').get(n).stats);
  assert.deepEqual(st('Anna'), { att: 1, attWon: 1, camps: 1, hit: 1, held: 1, killed: 5 + 7 + 20, loot: 300, lost: 10 + 1 + 3, relics: 2, vassals: 1 });
  assert.deepEqual(st('Bert'), { att: 1, betray: 1, hit: 1, killed: 10 + 3 + 8, looted: 300, lost: 5 + 20 + 2 });
  assert.deepEqual(st('Cas'), { att: 1, killed: 2 + 12, lost: 8 + 30 });
  const w = raw.prepare('SELECT start_at, stats_from, play_from FROM world').get();
  assert.ok(Math.abs(w.stats_from - (now - 14 * 86400000)) < 5000);
  assert.ok(Math.abs(w.play_from - now) < 5000);
  assert.equal(raw.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE name LIKE 'stats_%'").get().c, 0, 'hulptabellen opgeruimd');
  // nieuwe spelers beginnen leeg
  raw.prepare("INSERT INTO players (id, name, pass_hash, salt, team_id, created_at) VALUES (9, 'Nieuw', '-', '-', 1, 0)").run();
  assert.equal(raw.prepare('SELECT stats FROM players WHERE id = 9').get().stats, '{}');
});

test('seizoen afsluiten zonder winnaar: /admin/end stopt het spel, niemand wint, het seizoensoverzicht is zichtbaar', async () => {
  const w = await world();
  const { call, P, one } = w;
  let r = await call('POST', '/admin/end', {}, null, { 'x-admin-key': 'fout' });
  assert.notEqual(r.status, 200, 'enkel de spelleider');
  assert.equal(one('SELECT ended_at FROM world').ended_at, null);
  r = await call('POST', '/admin/end');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const wr = one('SELECT ended_at, winner_team, winner_name FROM world');
  assert.ok(wr.ended_at > 0);
  assert.equal(wr.winner_team, null);
  assert.equal(wr.winner_name, null);
  assert.match(one("SELECT text FROM messages WHERE name = 'Heraut' ORDER BY id DESC").text, /zonder winnaar/);
  assert.equal(one('SELECT kind FROM hill_log ORDER BY id DESC').kind, 'end');
  // nog eens: al afgelopen
  r = await call('POST', '/admin/end');
  assert.equal(r.status, 400);
  assert.match(r.data.error, /al afgelopen/);
  // iedereen ziet het einde (zonder naam), niemand kan nog iets doen
  const st = await call('GET', '/state?v=1', null, P.Anna);
  assert.equal(st.status, 200);
  assert.equal(st.data.world.ended.at, wr.ended_at);
  assert.equal(st.data.world.ended.name, null);
  r = await call('POST', '/train', { unit: 'spear', count: 1 }, P.Anna);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /zonder winnaar/);
  const lb = await call('GET', '/leaderboard', null, P.Anna);
  assert.equal(lb.data.season.end, wr.ended_at);
  assert.ok(lb.data.players.every((p) => p.stats), 'seizoensoverzicht');
  // het eindscherm, de balk en het kaartje noemen geen winnaar
  const UI = await import('../public/js/ui.js');
  const app = { data: { ...st.data, me: { ...st.data.me, teamId: 1 } }, map: { hill: { ended: { at: wr.ended_at, name: null } } } };
  const end = UI.endHtml(app, lb.data);
  assert.match(end, /Seizoen afgesloten/);
  assert.match(end, /geen winnaar/);
  assert.doesNotMatch(end, /null|undefined| wint!/);
  assert.match(UI.hillBarHtml(app).html, /zonder winnaar/);
  assert.match(UI.hillCardHtml(app), /Seizoen afgesloten/);
  assert.match(UI.hillBoardHtml(app, { rows: [], holdMs: 3600000, need: 4, ended: { at: wr.ended_at, name: null } }), /zonder winnaar/);
});

test('seizoen afsluiten zonder winnaar: migratie 0031 sluit de lopende wereld af (en doet niets zonder wereld of als ze al gedaan is)', async () => {
  const run = async (setup) => {
    const raw = await rawDb();
    for (const f of migrations().filter((f) => f < '0031')) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
    setup(raw);
    raw.exec(readFileSync(new URL('0031_season_end.sql', dir), 'utf8'));
    return raw;
  };
  const before = realNow() - 1000; // de migratie rekent met de klok van SQLite
  let raw = await run((d) => d.prepare('INSERT INTO world (id, seed, size, start_at, prep_ms, war_ms, created_at) VALUES (1, 1, 56, 0, 0, 0, 0)').run());
  const wr = raw.prepare('SELECT ended_at, winner_team, winner_name FROM world').get();
  assert.ok(wr.ended_at >= before && wr.ended_at <= realNow() + 1000, 'nu, in ms');
  assert.equal(wr.winner_name, null);
  assert.equal(raw.prepare("SELECT COUNT(*) AS c FROM messages WHERE name = 'Heraut'").get().c, 1);
  assert.equal(raw.prepare("SELECT COUNT(*) AS c FROM hill_log WHERE kind = 'end'").get().c, 1);
  // al gewonnen: niets verandert
  raw = await run((d) => d.prepare("INSERT INTO world (id, seed, size, start_at, prep_ms, war_ms, created_at, ended_at, winner_team, winner_name) VALUES (1, 1, 56, 0, 0, 0, 0, 5, 2, 'Clan')").run());
  assert.deepEqual({ ...raw.prepare('SELECT ended_at, winner_name FROM world').get() }, { ended_at: 5, winner_name: 'Clan' });
  assert.equal(raw.prepare('SELECT COUNT(*) AS c FROM messages').get().c, 0);
  // geen wereld (nieuwe database): niets
  raw = await run(() => {});
  assert.equal(raw.prepare('SELECT COUNT(*) AS c FROM world').get().c, 0);
  assert.equal(raw.prepare('SELECT COUNT(*) AS c FROM hill_log').get().c, 0);
});
