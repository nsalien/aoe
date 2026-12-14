// Rapporten delen met je clan: een kopie in de clanchat, enkel voor de clan te openen, ook de replay; via de echte routes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle, reportResult } from '../functions/lib/routes.js';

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

// Anna & Bert in één clan, Cas & Dirk in een andere; Anna heeft een rapport van een gewonnen aanval met een replay
async function world() {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json() };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 })).status, 200);
  const P = {};
  for (const n of ['Anna', 'Bert', 'Cas', 'Dirk']) {
    const headers = { 'content-type': 'application/json' };
    const res = await handle({ request: new Request('http://x/api/register', { method: 'POST', headers, body: JSON.stringify({ name: n, password: 'geheim123', civ: 'greek' }) }), env });
    assert.equal(res.status, 200);
    P[n] = (res.headers.get('set-cookie') || '').split(';')[0];
  }
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const id = (n) => one('SELECT id, team_id FROM players WHERE name = ?', n);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  const anna = id('Anna').id;
  const rp = Number(sql('INSERT INTO replays (created_at, who, data) VALUES (?, ?, ?)', now - 60000, `,${anna},`,
    JSON.stringify({ v: 1, kind: 'town', title: 'Dirkstad', attP: anna })).lastInsertRowid);
  const data = {
    type: 'battle', attWins: true, attacker: { name: 'Anna', town: 'Annastad' }, defender: { name: 'Dirk', town: 'Dirkstad' },
    attUnits: { spear: 20 }, attLost: { spear: 3 }, defUnits: { archer: 8 }, defLost: { archer: 8 }, A: 300, D: 120,
    loot: { food: 100, wood: 50, stone: 0, gold: 10 }, replay: rp,
  };
  const rid = Number(sql('INSERT INTO reports (player_id, created_at, kind, title, data) VALUES (?, ?, ?, ?, ?)', anna, now - 60000, 'attack',
    'Overwinning bij Dirkstad', JSON.stringify(data)).lastInsertRowid);
  return { call, P, sql, one, id, rid, rp, data };
}

test('rapport delen: kaartje in de clanchat, één keer per clan, enkel de eigenaar kan delen', async () => {
  const w = await world();
  const { call, P, rid } = w;
  // Bert kan het rapport van Anna niet delen (niet het zijne)
  assert.equal((await call('POST', '/report/share', { id: rid }, P.Bert)).status, 404);
  const r = await call('POST', '/report/share', { id: rid, note: '  Hij had   enkel boogschutters!  ' }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.shared, w.id('Anna').team_id);
  // nog eens delen met dezelfde clan kan niet
  const again = await call('POST', '/report/share', { id: rid }, P.Anna);
  assert.equal(again.status, 400);
  assert.match(again.data.error, /al met je clan/);
  // het rapport zelf weet dat het gedeeld is
  assert.equal((await call('GET', `/report?id=${rid}`, null, P.Anna)).data.report.shared, w.id('Anna').team_id);
  // Bert ziet een kaartje in de clanchat (zonder de hele inhoud), met de opmerking en de uitslag
  const chat = await call('GET', '/chat?channel=team', null, P.Bert);
  const m = chat.data.messages.at(-1);
  assert.equal(m.name, 'Anna');
  assert.equal(m.text, 'Rapport: Overwinning bij Dirkstad · Hij had enkel boogschutters!');
  assert.deepEqual(m.rep, { kind: 'attack', title: 'Overwinning bij Dirkstad', res: 'win', at: m.rep.at, note: 'Hij had enkel boogschutters!' });
  assert.equal(m.rep.data, undefined, 'de inhoud komt pas bij het openen');
  assert.equal(m.id, r.data.msg);
  // gewone berichten hebben geen kaartje
  await call('POST', '/chat', { channel: 'team', text: 'mooi zo' }, P.Bert);
  assert.equal((await call('GET', '/chat?channel=team', null, P.Anna)).data.messages.at(-1).rep, undefined);
  // de andere clan en de wereldchat zien niets
  assert.ok(!(await call('GET', '/chat?channel=team', null, P.Cas)).data.messages.some((x) => x.rep));
  assert.ok(!(await call('GET', '/chat?channel=world', null, P.Cas)).data.messages.some((x) => x.rep));
  // Bert telt het als een nieuw clanbericht
  const st = await call('GET', '/state?cw=0&ct=0', null, P.Bert);
  assert.match(st.data.chat.lastTeam.text, /mooi zo|Rapport/);
});

test('gedeeld rapport openen: enkel voor de clan, met de inhoud van het rapport', async () => {
  const w = await world();
  const { call, P, rid, data } = w;
  const { msg } = (await call('POST', '/report/share', { id: rid }, P.Anna)).data;
  const b = await call('GET', `/chat/report?id=${msg}`, null, P.Bert);
  assert.equal(b.status, 200, JSON.stringify(b.data));
  assert.equal(b.data.report.by, 'Anna');
  assert.equal(b.data.report.mine, false);
  assert.equal(b.data.report.kind, 'attack');
  assert.equal(b.data.report.title, 'Overwinning bij Dirkstad');
  assert.equal(b.data.report.note, '');
  assert.deepEqual(b.data.report.data, data);
  assert.equal((await call('GET', `/chat/report?id=${msg}`, null, P.Anna)).data.report.mine, true);
  // iemand van een andere clan kan het niet openen
  assert.equal((await call('GET', `/chat/report?id=${msg}`, null, P.Cas)).status, 404);
  // een gewoon bericht is geen rapport
  await call('POST', '/chat', { channel: 'team', text: 'hallo' }, P.Bert);
  const plain = (await call('GET', '/chat?channel=team', null, P.Bert)).data.messages.at(-1).id;
  assert.equal((await call('GET', `/chat/report?id=${plain}`, null, P.Bert)).status, 404);
  // de kopie blijft, ook als het rapport zelf opgeruimd werd
  w.sql('DELETE FROM reports WHERE id = ?', rid);
  assert.equal((await call('GET', `/chat/report?id=${msg}`, null, P.Bert)).status, 200);
});

test('replay van een gedeeld rapport: een clanlid mag ze zien (vanuit wie deelde), anderen niet', async () => {
  const w = await world();
  const { call, P, rid, rp } = w;
  // zonder gedeeld rapport: enkel Anna
  assert.equal((await call('GET', `/replay?id=${rp}`, null, P.Anna)).data.replay.role, 'att');
  assert.equal((await call('GET', `/replay?id=${rp}`, null, P.Bert)).status, 404);
  const { msg } = (await call('POST', '/report/share', { id: rid }, P.Anna)).data;
  const b = await call('GET', `/replay?id=${rp}&share=${msg}`, null, P.Bert);
  assert.equal(b.status, 200, JSON.stringify(b.data));
  assert.equal(b.data.replay.role, 'att');
  assert.equal(b.data.replay.by, 'Anna');
  assert.equal(b.data.replay.title, 'Dirkstad');
  // Anna zelf via het gedeelde rapport: gewoon haar eigen replay
  const a = await call('GET', `/replay?id=${rp}&share=${msg}`, null, P.Anna);
  assert.equal(a.data.replay.by, undefined);
  // andere clan: nee; een andere replay via dit bericht: nee
  assert.equal((await call('GET', `/replay?id=${rp}&share=${msg}`, null, P.Cas)).status, 404);
  const other = Number(w.sql('INSERT INTO replays (created_at, who, data) VALUES (?, ?, ?)', Date.now(), ',999,', '{"v":1}').lastInsertRowid);
  assert.equal((await call('GET', `/replay?id=${other}&share=${msg}`, null, P.Bert)).status, 404);
  // na 24 uur is de replay weg, ook voor de clan
  w.sql('UPDATE replays SET created_at = ? WHERE id = ?', Date.now() - 25 * 3600000, rp);
  assert.equal((await call('GET', `/replay?id=${rp}&share=${msg}`, null, P.Bert)).status, 410);
});

test('na een clanwissel: opnieuw delen met de nieuwe clan, de oude clan houdt haar kopie', async () => {
  const w = await world();
  const { call, P, rid } = w;
  const { msg } = (await call('POST', '/report/share', { id: rid }, P.Anna)).data;
  assert.equal((await call('POST', '/clan/leave', { name: 'Nieuw Huis' }, P.Anna)).status, 200);
  // Anna zit niet meer in de oude clan: het oude bericht kan ze niet meer openen, Bert wel
  assert.equal((await call('GET', `/chat/report?id=${msg}`, null, P.Anna)).status, 404);
  assert.equal((await call('GET', `/chat/report?id=${msg}`, null, P.Bert)).status, 200);
  const r = await call('POST', '/report/share', { id: rid }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.shared, w.id('Anna').team_id);
});

test('uitslag op het kaartje: vanuit wie het rapport kreeg', () => {
  assert.equal(reportResult('attack', { type: 'battle', attWins: true }), 'win');
  assert.equal(reportResult('defense', { type: 'battle', attWins: true }), 'lose');
  assert.equal(reportResult('defense', { type: 'field', attWins: false }), 'win');
  assert.equal(reportResult('scout', { type: 'scout', success: false }), 'lose');
  assert.equal(reportResult('scout', { type: 'scouted', success: false }), 'win');
  assert.equal(reportResult('scout', { type: 'scoutfield', side: 'att' }), 'lose');
  assert.equal(reportResult('trade', { type: 'trade' }), null);
});
