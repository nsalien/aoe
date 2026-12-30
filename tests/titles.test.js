// Titels en accounts: verdienen (slag, stad, tellers, einde van het seizoen), kiezen, en over een nieuw seizoen heen bewaren.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handle } from '../functions/lib/routes.js';
import { settleSeason, seasonWinners } from '../functions/lib/season.js';
import { titlesFromReports } from '../functions/lib/titles.js';
import { cronTick } from '../functions/lib/crontick.js';
import { wrapDb } from '../functions/lib/http.js';
import { getWorld } from '../functions/lib/game.js';
import { TITLES, SEASON_TITLES, battleTitles, stateTitles, withTitle, titlesOn, isLegend, seasonLegends, CIV_PARTS, civTitles, civDone, armyOf } from '../public/shared/titles.js';
import { newTownState } from '../public/shared/sim.js';
import { CIV_IDS, CIVS, UNITS } from '../public/shared/rules.js';
import { ICON_NAMES } from '../public/js/icons.js';

const dir = new URL('../migrations/', import.meta.url);
const files = () => readdirSync(dir).filter((n) => n.endsWith('.sql')).sort();
const DAY = 86400000;

// D1 in het geheugen; batch is een transactie, zoals bij Cloudflare
function memoryD1() {
  const raw = new DatabaseSync(':memory:');
  for (const f of files()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
    now: () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return {
    raw, prepare: (sql) => stmt(sql),
    batch: async (list) => { raw.exec('BEGIN'); try { const out = list.map((s) => s.now()); raw.exec('COMMIT'); return out; } catch (e) { raw.exec('ROLLBACK'); throw e; } },
  };
}

async function game(opts = {}) {
  const db = memoryD1(); const env = { DB: db, ADMIN_KEY: 'k' };
  const wait = [];
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k', ...(cookie ? { cookie } : {}) };
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env, waitUntil: (p) => wait.push(p) });
    const data = await res.json(); await Promise.all(wait.splice(0));
    return { status: res.status, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  const reset = (o = {}) => call('POST', '/admin/reset', { peaceHours: 0, teamSize: 2, seed: 11, bots: 0, ...opts, ...o });
  assert.equal((await reset()).status, 200);
  const sql = (q, ...v) => db.raw.prepare(q).run(...v); const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const P = {};
  const join = async (name, extra = {}) => { const r = await call('POST', '/register', { name, password: 'geheim123', civ: 'greek', ...extra }); if (r.status === 200) P[name] = r.cookie; return r; };
  const titles = (login) => JSON.parse(one('SELECT titles FROM accounts WHERE login = ?', login).titles);
  const town = (n) => one('SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n).id;
  return { db, env, call, reset, sql, one, P, join, titles, town };
}

test('titels: elke titel is volledig, uniek en past achter een naam', () => {
  const names = Object.values(TITLES).map((t) => t.name);
  assert.equal(new Set(names).size, names.length, 'geen twee titels met dezelfde naam');
  for (const [id, t] of Object.entries(TITLES)) {
    assert.match(id, /^[A-Za-z_]+$/, id); // komt in een JSON-pad in SQL
    assert.match(t.name, /^(De|Het) /, t.name);
    assert.ok(t.desc.endsWith('.') && t.desc.length > 10, id);
    assert.ok(ICON_NAMES.includes(t.icon), `${id}: icoon ${t.icon}`);
    if (!t.civ) assert.equal(!!t.stat, !!t.goal, id);
  }
  assert.equal(names.length, 100); assert.equal(SEASON_TITLES.length, 13);
  assert.ok(!names.some((n) => /Judas/.test(n)), 'verraad bestaat niet in het spel');
  const legends = Object.keys(TITLES).filter(isLegend); assert.equal(legends.length, 14); assert.ok(legends.every((id) => TITLES[id].g === 'legend'));
  assert.equal(withTitle('Mohammed', 's_play'), 'Mohammed - de Onvermoeibare');
  assert.equal(withTitle('Mohammed', 'kanonnenvoer'), 'Mohammed - het Kanonnenvoer');
  assert.equal(withTitle('Mohammed', null), 'Mohammed');
});

test('titels: wat een slag oplevert', () => {
  const base = { type: 'battle', attWins: true, A: 100, D: 50, attUnits: { spear: 30 }, attLost: { spear: 5 }, defUnits: { archer: 10 }, defLost: { archer: 10 }, loot: {}, supporters: [] };
  const T = (o, bots) => battleTitles({ ...base, ...o }, bots);
  assert.deepEqual(T({}), { att: [], def: [], help: [] });
  assert.deepEqual(T({ attLost: {} }).att, ['ongeschonden']);
  assert.deepEqual(T({ attLost: {}, defUnits: { archer: 2 }, defLost: { archer: 2 } }).att, [], 'een zo goed als lege stad telt niet');
  assert.deepEqual(T({ attLost: {} }, [false, true]).att, [], 'niet tegen een computerspeler');
  assert.deepEqual(T({ attLost: {}, betray: true }).att, [], 'niet tegen je eigen clan');
  assert.deepEqual(T({ attLost: {}, camp: true }, [false, true]).att, [], 'niet tegen rovers');
  // een heel leger kwijt zonder iemand te doden: ook tegen rovers, en een edelman telt niet mee
  const lost = { attWins: false, A: 10, D: 500, attUnits: { spear: 10, noble: 1 }, attLost: { spear: 10, noble: 1 }, defLost: {} };
  assert.deepEqual(T(lost).att, ['kanonnenvoer']); assert.deepEqual(T({ ...lost, camp: true }, [false, true]).att, ['kanonnenvoer']);
  assert.deepEqual(T({ ...lost, attUnits: { spear: 9 }, attLost: { spear: 9 } }).att, []);
  assert.deepEqual(T({ ...lost, defLost: { archer: 1 } }).att, []);
  assert.deepEqual(T(lost).help, ['bondgenoot']);
  assert.ok(T({ ...lost, attUnits: { spear: 20 }, attLost: { spear: 20 } }).def.includes('onneembaar'));
  // trouw en vazallen
  assert.deepEqual(T({ noble: { used: 1, before: 100, after: 50 } }).att, ['onruststoker']);
  assert.deepEqual(T({ noble: { before: 100, after: 100, blocked: 'x' } }).att, []);
  const v = T({ noble: { used: 1, before: 20, after: 0, conquered: true } });
  assert.deepEqual([v.att, v.def], [['onruststoker', 'leenheer'], ['geknechte']]);
  // buit, muren, relikwieën, bevrijden
  const g = T({ loot: { food: 6000, wood: 4000 }, wallLost: 4, relics: { stolen: 1 }, freed: 1 });
  assert.deepEqual([g.att, g.def], [['graaier', 'muurbreker', 'heiligschenner', 'bevrijder'], ['geplukt']]);
  // veel sterkere vijand, op een haar na, zelf bestuurd, aftocht
  assert.deepEqual(T({ defUnits: { archer: 60 }, defLost: { archer: 60 } }).att, ['reuzendoder']);
  assert.deepEqual(T({ attWins: false, A: 96, D: 100 }).att, ['pechvogel']); assert.deepEqual(T({ attWins: false, A: 90, D: 100 }).att, []);
  assert.deepEqual(T({ live: true, paper: { cmd: [true, false], attWins: false } }).att, ['strateeg']);
  assert.deepEqual(T({ live: true, paper: { cmd: [false, true], attWins: false } }).att, [], 'wie niet zelf bestuurde, krijgt niets');
  const ran = T({ live: true, attWins: false, retreat: true, paper: { cmd: [true, true], attWins: true } });
  assert.deepEqual([ran.att, ran.def, ran.help], [['haas'], [], []], 'een aftocht is geen overwinning voor de verdediger');
  // open veld en heuvelstad
  assert.deepEqual(battleTitles({ type: 'field', attWins: false, attUnits: { spear: 5 }, attLost: { spear: 5 }, defUnits: { sword: 9 }, defLost: { sword: 1 } }).def, ['onderschepper']);
  assert.deepEqual(T({ hill: true }, [false, true]).att, ['heuvelkoning']);
  assert.deepEqual(battleTitles({ type: 'scoutfield' }), { att: [], def: [], help: [] });
});

test('titels: legendarisch, vlak onder en op de grens', () => {
  const T = (o) => battleTitles({ type: 'battle', attWins: true, attUnits: { knight: 200 }, attLost: {}, defUnits: { archer: 25 }, defLost: { archer: 25 }, loot: {}, ...o });
  assert.deepEqual(T({}).att, ['ongeschonden', 'onsterfelijke']); assert.deepEqual(T({ defLost: { archer: 24 } }).att, ['ongeschonden']);
  assert.ok(T({ loot: { gold: 40000 } }).att.includes('meesterdief')); assert.ok(!T({ loot: { gold: 39999 } }).att.includes('meesterdief'));
  const D = (n, lost = {}) => T({ attWins: false, attUnits: { spear: n }, attLost: { spear: n }, defUnits: { archer: 300 }, defLost: lost }).def;
  assert.deepEqual([D(50), D(49), D(50, { archer: 1 })], [['onneembaar', 'onbreekbare'], ['onneembaar'], []]);
  assert.deepEqual(T({ attUnits: { spear: 10 }, attLost: { spear: 1 }, defUnits: { spear: 60 }, defLost: { spear: 60 } }).att, ['reuzendoder', 'godendoder']);
  // het einde van een seizoen
  assert.deepEqual(seasonLegends({ stats: { att: 10, attWon: 10, hit: 8, held: 8 }, firsts: 8, wins: 3 }), ['onoverwinnelijke', 'onaantastbare', 'allesheerser', 'dynastie']);
  assert.deepEqual(seasonLegends({ stats: { att: 10, attWon: 9, hit: 7, held: 7 }, firsts: 7, wins: 2 }), []);
  // de Levende Legende telt enkel andere, echte titels
  const s = newTownState(0, 'greek'); const ids = Object.keys(TITLES).filter((id) => id !== 'legende');
  const got = (n) => Object.fromEntries([...ids.slice(0, n), 'oud_en_weg'].map((id) => [id, { at: 1 }]));
  assert.deepEqual(stateTitles({ got: got(34), s, now: 0 }).filter(isLegend), []); assert.deepEqual(stateTitles({ got: got(35), s, now: 0 }), ['legende']);
});

test('titels: elk volk heeft er vier, en enkel wie dat volk speelt kan ze verdienen', () => {
  for (const c of CIV_IDS) {
    const ids = civTitles(c); assert.equal(ids.length, 4, c);
    const s = newTownState(0, c); const [a, b] = CIVS[c].units;
    const T = (army = {}) => stateTitles({ s, army, now: 0 }).filter((id) => TITLES[id].civ);
    assert.deepEqual(T(), []);
    // jagen: het eigen wild, geteld door sim.js
    s.terr = { ...(s.terr || {}), ex: '', camp: { down: 0 }, hunted: 24 }; assert.deepEqual(T(), []); s.terr.hunted = 25; assert.deepEqual(T(), [`v_${c}_hunt`]);
    // een leger van de eigen elite: 60 plaatsen in de bevolking, van elk volk even zwaar (olifanten tellen voor meer)
    const n = Math.ceil(30 / UNITS[a].pop); const m = Math.ceil(30 / UNITS[b].pop);
    assert.deepEqual(T({ [a]: Math.ceil(60 / UNITS[a].pop) - 1, spear: 150 }), [`v_${c}_hunt`]); assert.deepEqual(T({ [a]: n, [b]: m }), [`v_${c}_hunt`, `v_${c}_army`]);
    assert.ok(civDone('army', s, armyOf({ [a]: n }, null, undefined, { [b]: m })) >= 60, 'legers op verschillende plaatsen samen');
    s.buildings.push({ id: 99, type: 'monument', level: 3, x: 0, y: 0 }); assert.deepEqual(T(), [`v_${c}_hunt`, `v_${c}_wonder`]);
    // een slag winnen met die elite: als aanvaller, als verdediger en in het open veld
    const other = CIV_IDS.find((x) => x !== c); const army = { [a]: n, [b]: m }; const foe = { spear: 3 };
    const B = (o) => { const g = battleTitles({ type: 'battle', civs: [c, other], attWins: true, attUnits: army, attLost: { [a]: 1 }, defUnits: foe, defLost: foe, loot: {}, ...o }); return [...g.att, ...g.def].filter((id) => TITLES[id].civ); };
    const id = `v_${c}_battle`;
    assert.deepEqual(B({}), [id]); assert.deepEqual(B({ type: 'field' }), [id]);
    assert.deepEqual(B({ civs: [other, c], attWins: false, attUnits: foe, attLost: foe, defUnits: army, defLost: {} }), [id]);
    assert.deepEqual(B({ attWins: false }), [], 'verloren'); assert.deepEqual(B({ civs: [other, c] }), [], 'elite van een ander volk');
    assert.deepEqual(B({ attUnits: { ...army, sword: 400 } }), [], 'te weinig elite in het leger'); assert.deepEqual(B({ camp: true, betray: true }), []);
  }
  assert.equal(new Set(CIV_IDS.flatMap(civTitles)).size, CIV_IDS.length * CIV_PARTS.length);
});

test('titels: het nakijken bij elke peiling kost de server bijna niets', () => {
  const s = newTownState(0, 'persia'); s.terr = { ex: '', camp: { down: 0 }, hunted: 3 };
  const run = () => { const t = performance.now(); for (let i = 0; i < 200; i++) stateTitles({ s, stats: { camps: 3 }, army: { elephant: 5, spear: 40 }, now: 0 }); return (performance.now() - t) / 200; };
  const best = Math.min(...Array.from({ length: 8 }, run));
  assert.ok(best < 0.5, `${best.toFixed(3)} ms per peiling`);
});

test('titels: wat je stad en je tellers opleveren', () => {
  const s = newTownState(0, 'greek');
  const T = (o = {}) => stateTitles({ s, now: 0, ...o });
  assert.deepEqual(T(), []);
  assert.deepEqual(T({ stats: { camps: 25, vassals: 2 } }), ['roversschrik', 'overheerser']);
  assert.deepEqual(T({ stats: { camps: 25 }, got: { roversschrik: { at: 1 } } }), [], 'wat je al hebt, krijg je niet opnieuw');
  assert.deepEqual(T({ army: { spear: 150, archer: 50, noble: 3 } }), ['generaal']);
  s.boats = 4; s.buildings.push({ id: 99, type: 'monument', level: 1, x: 0, y: 0 }); s.buildings.find((b) => b.type === 'tc').level = 5;
  assert.deepEqual(T().sort(), ['admiraal', 'kroondrager', 'wonderbouwer']);
});

test('accounts: migratie 0037 maakt van elke speler een account, namen en wachtwoorden blijven', () => {
  const raw = new DatabaseSync(':memory:');
  for (const f of files().filter((x) => x < '0037')) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  for (const [id, n, bot] of [[1, 'Nicolai', 0], [2, 'Robot', 1], [5, 'Zeel The Great', 0]]) raw.prepare('INSERT INTO players (id, name, pass_hash, salt, team_id, created_at, bot) VALUES (?, ?, ?, ?, 1, 7, ?)').run(id, n, `h${id}`, `s${id}`, bot);
  raw.exec(readFileSync(new URL('0037_accounts.sql', dir), 'utf8'));
  const rows = raw.prepare('SELECT p.name, p.pass_hash AS ph, a.login, a.pass_hash AS ah, a.salt, a.title FROM players p LEFT JOIN accounts a ON a.id = p.account_id ORDER BY p.id').all().map((r) => ({ ...r }));
  assert.deepEqual(rows.map((r) => r.login), ['Nicolai', null, 'Zeel The Great']);
  assert.deepEqual([rows[0].ah, rows[0].salt, rows[0].title], ['h1', 's1', null]);
});

test('accounts: een nieuw seizoen wist de stad, niet het account; je kiest opnieuw hoe je heet', async () => {
  const g = await game();
  assert.equal((await g.join('Nicolai')).status, 200); assert.equal((await g.join('Bert')).status, 200);
  g.sql("UPDATE accounts SET titles = '{\"leenheer\":{\"at\":5}}', title = 'leenheer' WHERE login = 'Nicolai'");
  assert.equal((await g.reset()).status, 200);
  assert.equal(g.one('SELECT COUNT(*) AS c FROM players').c, 0);
  assert.equal((await g.call('GET', '/state', null, g.P.Nicolai)).status, 401);
  // aanmelden: het wachtwoord klopt, maar je speelt nog niet mee (geen sessie)
  let r = await g.call('POST', '/login', { name: 'nicolai', password: 'geheim123' });
  assert.deepEqual([r.status, r.data.join, r.data.login, r.data.name, r.data.titles, r.cookie], [200, true, 'Nicolai', 'Nicolai', 1, '']);
  assert.equal((await g.call('POST', '/login', { name: 'Nicolai', password: 'fout-fout' })).status, 401);
  // niemand anders neemt je login of naam over
  r = await g.join('Nicolai', { password: 'ietsanders' }); assert.equal(r.status, 400); assert.match(r.data.error, /al bezet/);
  r = await g.join('Cas', { playerName: 'Nicolai' }); assert.equal(r.status, 400, 'de login van een ander is geen naam in het spel');
  assert.equal(g.one("SELECT COUNT(*) AS c FROM accounts WHERE login = 'Cas'").c, 0);
  r = await g.join('Nicolai', { playerName: 'Mohammed', townName: 'INSJALLAH' }); assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(g.one('SELECT COUNT(*) AS c FROM accounts').c, 2, 'geen tweede account');
  r = await g.join('Mohammed'); assert.equal(r.status, 400, 'een naam in het spel kan geen login van een ander worden');
  r = await g.join('Nicolai', { playerName: 'Nog eens' }); assert.equal(r.status, 400); assert.match(r.data.error, /speelt al mee/);
  // aanmelden kan met de login en met de naam in het spel; de titel staat er nog, en iedereen ziet ze op de kaart
  for (const name of ['Nicolai', 'Mohammed']) { r = await g.call('POST', '/login', { name, password: 'geheim123' }); assert.ok(r.cookie && !r.data.join, name); }
  assert.equal((await g.join('Bert')).status, 200);
  const map = (await g.call('GET', '/map', null, g.P.Bert)).data.towns.find((t) => t.name === 'INSJALLAH');
  assert.equal(withTitle(map.player, map.title), 'Mohammed - de Leenheer');
  const lb = (await g.call('GET', '/leaderboard', null, g.P.Bert)).data.players;
  assert.equal(lb.find((p) => p.name === 'Mohammed').title, 'leenheer');
  assert.ok(lb.every((p) => !('account' in p) && !('id' in p) && !('stats' in p)));
  assert.ok(!JSON.stringify([map, lb]).includes('Nicolai'), 'de loginnaam blijft geheim voor anderen');
  // het volgende seizoen stelt je laatste naam voor
  await g.reset(); r = await g.call('POST', '/login', { name: 'Nicolai', password: 'geheim123' }); assert.equal(r.data.name, 'Mohammed');
});

test('accounts: wie net tijdens de update inschreef, krijgt bij het aanmelden alsnog een account', async () => {
  const g = await game(); await g.join('Anna');
  g.sql('UPDATE players SET account_id = NULL'); g.sql('DELETE FROM accounts');
  const r = await g.call('POST', '/login', { name: 'Anna', password: 'geheim123' });
  assert.ok(r.cookie); assert.equal(g.one('SELECT a.login FROM players p JOIN accounts a ON a.id = p.account_id').login, 'Anna');
});

test('titels: onderweg verdienen, en enkel een verdiende titel dragen', async () => {
  const g = await game(); await g.join('Anna'); await g.join('Bert');
  let r = await g.call('GET', '/state', null, g.P.Anna); assert.deepEqual([r.data.me.title, r.data.me.titles], [null, {}]);
  assert.equal((await g.call('POST', '/title', { id: 'roversschrik' }, g.P.Anna)).status, 400, 'nog niet verdiend');
  for (const id of ['x', "a') --", '__proto__', 'constructor']) assert.equal((await g.call('POST', '/title', { id }, g.P.Anna)).status, 400, id);
  g.sql("UPDATE players SET stats = '{\"camps\":25}' WHERE name = 'Anna'");
  r = await g.call('GET', '/state', null, g.P.Anna); assert.deepEqual(Object.keys(r.data.me.titles), ['roversschrik']);
  const at = g.titles('Anna').roversschrik.at; assert.ok(at > 0, 'bewaard'); assert.equal(r.data.me.titleSeen, 0);
  await g.call('GET', '/state', null, g.P.Anna); assert.equal(g.titles('Anna').roversschrik.at, at, 'hooguit één keer');
  r = await g.call('POST', '/title', { id: 'roversschrik' }, g.P.Anna); assert.equal(r.data.title, 'roversschrik');
  r = await g.call('GET', '/titles', null, g.P.Bert);
  assert.deepEqual(r.data.players.find((p) => p.name === 'Anna').ids, ['roversschrik']); assert.equal(r.data.prog.roversschrik, 0); assert.deepEqual(r.data.titles, {});
  assert.equal((await g.call('GET', '/map', null, g.P.Bert)).data.towns.find((t) => t.player === 'Anna').title, 'roversschrik');
  await g.call('POST', '/titles/seen', {}, g.P.Anna); assert.ok((await g.call('GET', '/state', null, g.P.Anna)).data.me.titleSeen >= at);
  r = await g.call('POST', '/title', { id: null }, g.P.Anna); assert.equal(r.data.title, null); assert.equal(g.one("SELECT title FROM accounts WHERE login = 'Anna'").title, null);
  // een versnelde testwereld: niets
  assert.ok(!titlesOn({ speed: 100 })); g.sql('UPDATE world SET speed = 100'); g.sql("UPDATE players SET stats = '{\"camps\":25}' WHERE name = 'Bert'");
  assert.deepEqual((await g.call('GET', '/state', null, g.P.Bert)).data.me.titles, {}); assert.deepEqual(g.titles('Bert'), {});
});

test('titels: een echte aanval deelt ze uit aan aanvaller, verdediger en helper', async () => {
  const g = await game({ peaceHours: 0 });
  for (const n of ['Anna', 'Bert', 'Cas', 'Dirk']) await g.join(n);
  g.sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20)");
  g.sql("UPDATE towns SET state = json_set(state, '$.units.sword', 4000) WHERE id = ?", g.town('Dirk'));
  g.sql('INSERT INTO support (player_id, from_town, host_town, units) VALUES ((SELECT id FROM players WHERE name = ?), ?, ?, ?)', 'Cas', g.town('Cas'), g.town('Dirk'), '{"spear":5}');
  const r = await g.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: g.town('Dirk'), units: { spear: 20 } }, g.P.Anna); assert.equal(r.status, 200, JSON.stringify(r.data));
  g.sql('UPDATE players SET last_seen = 0'); g.sql("UPDATE marches SET arrive_at = ? WHERE kind = 'attack'", Date.now() - 60000);
  await g.call('GET', '/state', null, g.P.Bert);
  const rep = JSON.parse(g.one("SELECT data FROM reports WHERE kind = 'attack'").data);
  assert.deepEqual([rep.attWins, rep.attLost.spear, Object.values(rep.defLost).reduce((a, v) => a + v, 0)], [false, 20, 0]);
  assert.deepEqual([Object.keys(g.titles('Anna')), Object.keys(g.titles('Dirk')), Object.keys(g.titles('Cas'))], [['kanonnenvoer'], ['onneembaar'], ['bondgenoot']]);
  // dezelfde uitkomst achteraf uit de rapporten (eenmalige opdracht voor gevechten van vóór de update)
  g.sql("UPDATE accounts SET titles = '{}'"); g.sql('UPDATE world SET start_at = start_at - 600000');
  const back = await titlesFromReports(wrapDb(g.db), await getWorld(wrapDb(g.db)));
  assert.deepEqual([back.reports, back.titles], [1, 3]);
  assert.deepEqual([Object.keys(g.titles('Anna')), Object.keys(g.titles('Dirk')), Object.keys(g.titles('Cas'))], [['kanonnenvoer'], ['onneembaar'], ['bondgenoot']]);
});

test('seizoen: de eerste per statistiek krijgt de titel (gelijk = samen, 0 = niemand, nooit een computerspeler)', () => {
  const p = (name, teamId, score, stats, bot = false) => ({ name, teamId, score, stats, bot });
  const list = [p('A', 1, 50, { att: 3, loot: 5 }), p('B', 2, 90, { att: 3 }), p('Robot', 3, 999, { att: 99, held: 4 }, true)];
  const w = seasonWinners(list, 2); const names = (id) => (w[id] || []).map((x) => x.name);
  assert.deepEqual([names('s_att'), names('s_loot'), names('s_score'), names('s_held'), names('kampioen')], [['A', 'B'], ['A'], ['B'], [], ['B']]);
  assert.ok(!('kampioen' in seasonWinners(list)));
});

test('seizoen: afsluiten deelt titels uit, bewaart de erelijst en de tellers, en maar één keer', async () => {
  const g = await game(); await g.join('Anna'); await g.join('Bert');
  g.sql('UPDATE world SET start_at = ?', Date.now() - 10 * DAY);
  g.sql("UPDATE players SET stats = '{\"play\":7200000,\"camps\":20}' WHERE name = 'Anna'"); g.sql("UPDATE players SET stats = '{\"play\":3600000,\"looted\":9}', kill_pts = 500 WHERE name = 'Bert'");
  assert.equal((await g.call('POST', '/admin/end')).status, 200);
  const A = Object.keys(g.titles('Anna')); const B = Object.keys(g.titles('Bert'));
  assert.deepEqual([A.includes('s_play'), A.includes('s_camps'), B.includes('s_looted'), B.includes('s_score'), B.includes('s_play'), A.includes('kampioen')], [true, true, true, true, false, false]);
  await Promise.all([1, 2, 3].map(() => g.call('GET', '/state', null, g.P.Anna))); await cronTick(wrapDb(g.db), Date.now());
  assert.equal(g.titles('Anna').s_play.n, 1); assert.equal(g.one('SELECT COUNT(*) AS c FROM seasons').c, 1);
  // na de afsluiting tellen de tellers niet dubbel
  assert.equal((await g.call('GET', '/titles', null, g.P.Anna)).data.prog.roversschrik, 20);
  let r = await g.call('GET', '/titles', null, g.P.Bert); assert.deepEqual(r.data.seasons[0].titles.s_play, ['Anna']);
  // het volgende seizoen: 5 kampen erbij = samen 25; de erelijst blijft
  await g.reset(); await g.join('Anna', { playerName: 'Prinses' }); await g.join('Bert');
  g.sql("UPDATE players SET stats = '{\"camps\":5}' WHERE name = 'Prinses'");
  await g.call('GET', '/state', null, g.P.Anna); assert.ok(g.titles('Anna').roversschrik);
  // de spelleider maakt meteen een nieuwe wereld zonder af te sluiten: eerst toch de titels van dit seizoen
  g.sql('UPDATE world SET start_at = ?, winner_team = NULL', Date.now() - 4 * DAY); g.sql("UPDATE players SET stats = '{\"play\":50}' WHERE name = 'Prinses'");
  assert.equal((await g.reset()).status, 200);
  assert.equal(g.one('SELECT COUNT(*) AS c FROM seasons').c, 2);
  assert.deepEqual([g.titles('Anna').s_play.n, g.titles('Anna').s_play.s.length], [2, 2]);
  assert.equal(JSON.parse(g.one("SELECT career FROM accounts WHERE login = 'Anna'").career).seasons, 2);
  assert.equal(JSON.parse(g.one("SELECT v FROM config WHERE k = 'civs:prev'").v).Anna, 'greek', 'de loting kent de speler aan zijn login');
});

test('seizoen: twee verzoeken tegelijk delen nooit dubbel uit; de winnende clan wordt Kampioen', async () => {
  const g = await game({ teamSize: 1 }); await g.join('Anna'); await g.join('Bert');
  const team = g.one("SELECT team_id FROM players WHERE name = 'Bert'").team_id;
  g.sql('UPDATE world SET start_at = ?, ended_at = ?, winner_team = ?, winner_name = ?', Date.now() - 10 * DAY, Date.now(), team, 'De clan');
  g.sql('UPDATE players SET stats = \'{"play":5}\'');
  const w = await getWorld(wrapDb(g.db));
  await Promise.all([settleSeason(wrapDb(g.db), { ...w }, 1000), settleSeason(wrapDb(g.db), { ...w }, 1000)]);
  assert.deepEqual([g.titles('Anna').s_play.n, g.titles('Bert').s_play.n, g.titles('Bert').kampioen.n, g.titles('Anna').kampioen], [1, 1, 1, undefined]);
  assert.equal(g.one('SELECT COUNT(*) AS c FROM seasons').c, 1); assert.equal(g.one('SELECT winner FROM seasons').winner, 'De clan');
});

test('seizoen: een legendarische titel komt ook in de erelijst', async () => {
  const g = await game(); await g.join('Anna'); await g.join('Bert');
  g.sql('UPDATE world SET start_at = ?', Date.now() - 10 * DAY); g.sql("UPDATE players SET stats = '{\"att\":12,\"attWon\":12}' WHERE name = 'Anna'");
  await g.call('POST', '/admin/end');
  assert.equal(g.titles('Anna').onoverwinnelijke.n, 1); assert.equal(g.titles('Bert').onoverwinnelijke, undefined);
  assert.deepEqual((await g.call('GET', '/titles', null, g.P.Bert)).data.seasons[0].titles.onoverwinnelijke, ['Anna']);
});

test('seizoen: een korte wereld, een testwereld of een wereld met één speler telt niet', async () => {
  for (const [what, days, speed, names] of [['kort', 1, 1, ['Anna', 'Bert']], ['versneld', 10, 100, ['Anna', 'Bert']], ['alleen', 10, 1, ['Anna']]]) {
    const g = await game(); for (const n of names) await g.join(n);
    g.sql('UPDATE world SET start_at = ?, speed = ?', Date.now() - days * DAY, speed); g.sql("UPDATE players SET stats = '{\"play\":5}'");
    await g.call('POST', '/admin/end');
    assert.deepEqual(g.titles('Anna'), {}, what); assert.equal(g.one('SELECT COUNT(*) AS c FROM seasons').c, 0, what); assert.ok(g.one('SELECT settled_at AS t FROM world').t, what);
  }
});

test('beheer: een titel met de hand geven', async () => {
  const g = await game(); await g.join('Anna', { playerName: 'Prinses' });
  assert.equal((await g.call('POST', '/admin/title', { name: 'prinses', id: 's_play' })).data.login, 'Anna');
  assert.equal((await g.call('POST', '/admin/title', { name: 'Anna', id: 's_play' })).data.had, true);
  assert.equal((await g.call('POST', '/admin/title', { name: 'Anna', id: 'bestaat_niet' })).status, 400);
  assert.equal((await g.call('POST', '/admin/title', { name: 'Niemand', id: 's_play' })).status, 400);
  assert.deepEqual(Object.keys(g.titles('Anna')), ['s_play']);
});
