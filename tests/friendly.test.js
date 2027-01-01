// Vriendschappelijke slag tussen clanleden (functions/lib/friendly.js), via de echte routes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { FRIENDLY } from '../public/shared/rules.js';
import { stepTo, deployLeft, FB } from '../public/shared/fieldbattle.js';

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

// Anna & Bert in één clan, Cas & Dirk in een andere; iedereen 20 speerdragers en 10 zwaardvechters thuis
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
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 20, '$.units.sword', 10)");
  const id = (n) => one('SELECT id, team_id FROM players WHERE name = ?', n);
  const townState = (n) => one('SELECT t.state FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n).state;
  return { db, call, P, sql, one, id, townState, now };
}

const friendlyOf = (st, id) => (st.data.battles || []).find((b) => b.id === id);

test('vriendschappelijk: uitdagen, aanvaarden, live slag in de stad van de verdediger, zonder gevolgen', async () => {
  const w = await world();
  const { call, P, id, one, sql } = w;
  // enkel clanleden, geen jezelf, een geldige kant
  let r = await call('POST', '/friendly/challenge', { to: id('Cas').id, role: 'att' }, P.Anna);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /clanlid/);
  r = await call('POST', '/friendly/challenge', { to: id('Anna').id, role: 'att' }, P.Anna);
  assert.equal(r.status, 404);
  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'x' }, P.Anna);
  assert.equal(r.status, 400);

  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'att' }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const bid = r.data.battle.id;
  assert.equal(r.data.battle.status, 'invite');
  assert.equal(r.data.battle.kind, 'friendly');
  // twee keer uitdagen kan niet, ook niet in de andere richting
  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'def' }, P.Anna);
  assert.equal(r.status, 400);
  r = await call('POST', '/friendly/challenge', { to: id('Anna').id, role: 'att' }, P.Bert);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /daagde jou al uit/);

  // Bert ziet de uitdaging bij zijn peiling: hij verdedigt, nog geen keuze; Anna (uitdager) bestuurt zelf
  const stB = await call('GET', '/state', null, P.Bert);
  const inv = friendlyOf(stB, bid);
  assert.equal(inv.status, 'invite');
  assert.equal(inv.role, 'def');
  assert.equal(inv.defMode, null);
  assert.equal(inv.attMode, 'manual');
  assert.equal(inv.attName, 'Anna');
  assert.equal(inv.defName, 'Bert');
  assert.ok(inv.chooseUntil > Date.now() + FRIENDLY.inviteMs - 5000);
  // een openstaande uitdaging houdt je niet tegen (oefenslag, ontslaan)
  r = await call('POST', '/dismiss', { units: { spear: 1 } }, P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // de uitdager kan zijn eigen uitdaging niet aanvaarden; /battle/mode werkt pas na het antwoord
  r = await call('POST', '/friendly/answer', { id: bid, accept: true, mode: 'manual' }, P.Anna);
  assert.equal(r.status, 400);
  r = await call('POST', '/battle/mode', { id: bid, mode: 'manual' }, P.Bert);
  assert.equal(r.status, 400);
  // Cas (andere clan) mag er niet aan komen
  r = await call('POST', '/friendly/answer', { id: bid, accept: true, mode: 'manual' }, P.Cas);
  assert.equal(r.status, 403);

  const before = { A: w.townState('Anna'), B: w.townState('Bert') };
  r = await call('POST', '/friendly/answer', { id: bid, accept: true, mode: 'manual' }, P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // aanvaard: het slagveld (zwaar) bouwt pas de eerste peiling van de slag op, niet het antwoord zelf
  assert.equal(r.data.battle.status, 'choose');
  assert.equal(r.data.battle.state, null, 'wie aanvaardde, blijft op de server');
  assert.ok(r.data.battle.chooseUntil <= Date.now());
  assert.equal(JSON.parse(one('SELECT state FROM battles WHERE id = ?', bid).state).acc, 'def');
  // ook nu kan je niet nog eens uitdagen: de slag telt al
  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'def' }, P.Anna);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /al in een slag/);
  r = await call('GET', `/battle?id=${bid}`, null, P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const b = r.data.battle;
  assert.equal(b.status, 'live');
  assert.equal(b.role, 'def');
  assert.equal(b.defMode, 'manual');
  assert.equal(b.attMode, 'manual', 'Anna daagde uit: zij bestuurt zelf');
  const st = b.state;
  assert.deepEqual(st.wait, [true, false], 'de slag wacht op Anna (Bert zit er al)');
  assert.deepEqual(st.ai, [false, false], 'niemand krijgt de computer');
  assert.equal(st.kind, 'town');
  assert.equal(st.meta.friendly, true);
  assert.deepEqual(st.meta.attInit, { spear: 20, sword: 10 }, 'het hele leger van Anna dat thuis staat');
  assert.deepEqual(st.meta.defInit.home, { spear: 19, sword: 10 }, 'het leger van Bert van nu (één speerdrager ontslagen)');
  assert.notEqual(st.meta.att.color, st.meta.def.color, 'zelfde clan: toch verschillende kleuren');
  assert.equal(typeof st.meta.auto.attWins, 'boolean', 'wat de automatische slag gezegd had');
  // nog een uitdaging terwijl de slag loopt: nee
  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'def' }, P.Anna);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /al in een slag/);

  // Bert kijkt: de slag wacht nog op Anna; Anna opent ze: ze is er (bevel 'join' op de huidige tik)
  r = await call('GET', `/battle?id=${bid}`, null, P.Bert);
  assert.deepEqual(r.data.battle.state.wait, [true, false]);
  r = await call('GET', `/battle?id=${bid}`, null, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const joined = JSON.parse(one('SELECT state FROM battles WHERE id = ?', bid).state);
  assert.deepEqual(joined.q.filter((q) => q.o.join).map((q) => q.s), [0], 'Anna doet mee');
  r = await call('GET', `/battle?id=${bid}`, null, P.Anna);
  assert.equal(JSON.parse(one('SELECT state FROM battles WHERE id = ?', bid).state).q.filter((q) => q.o.join).length, 1, 'niet twee keer');
  stepTo(joined, joined.t + 2 * FB.tick);
  assert.equal(joined.wait, undefined, 'iedereen is er: de opstelling loopt');
  assert.equal(deployLeft(joined), FB.deployMs - 2 * FB.tick, 'de opstelling begon pas toen Anna er was');

  // de slag uitspelen (computer tegen computer) en de server laten afronden
  const s = joined;
  s.ai = [true, true]; s.ready = [true, true];
  stepTo(s, s.t0 + 20 * 60000);
  assert.notEqual(s.over, null, 'de slag is beslist');
  sql('UPDATE battles SET state = ? WHERE id = ?', JSON.stringify(s), bid);
  r = await call('GET', `/battle?id=${bid}`, null, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const res = r.data.battle.result;
  assert.equal(r.data.battle.status, 'done');
  assert.equal(res.friendly, true);
  assert.equal(res.attWins, s.over === 0);
  assert.equal(res.att, 'Anna'); assert.equal(res.def, 'Bert');
  assert.equal(res.attN, 30); assert.equal(res.defN, 29);
  assert.ok(res.pred && typeof res.pred.attWins === 'boolean');
  assert.deepEqual(res.players, { att: id('Anna').id, def: id('Bert').id });
  // niets veranderde in de steden; geen rapporten; wel een bericht in de clanchat
  assert.equal(w.townState('Anna'), before.A);
  assert.equal(w.townState('Bert'), before.B);
  assert.equal(one('SELECT COUNT(*) AS c FROM reports').c, 0);
  const chat = await call('GET', '/chat?channel=team', null, P.Bert);
  assert.match(chat.data.messages.at(-1).text, /Vriendschappelijke slag bij .*Anna \(aanvaller, 30 troepen\) tegen Bert \(29 troepen\).*Automatisch berekend/);
  const chatC = await call('GET', '/chat?channel=team', null, P.Cas);
  assert.ok(!chatC.data.messages.some((m) => /Vriendschappelijke/.test(m.text)), 'de andere clan hoort het niet');
});

test('vriendschappelijk: weigeren, intrekken, verlopen; de computer verdedigt; een verlaten slag wordt automatisch afgerond', async () => {
  const w = await world();
  const { call, P, id, sql, one } = w;
  // weigeren
  let r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'def' }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  let bid = r.data.battle.id;
  r = await call('POST', '/friendly/answer', { id: bid, accept: false }, P.Bert);
  assert.equal(r.status, 200);
  let st = friendlyOf(await call('GET', '/state', null, P.Anna), bid);
  assert.equal(st.status, 'done');
  assert.equal(st.result.declined, true, 'Anna ziet dat Bert weigerde');
  // intrekken
  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'def' }, P.Anna);
  bid = r.data.battle.id;
  r = await call('POST', '/friendly/answer', { id: bid, accept: false }, P.Anna);
  assert.equal(r.status, 200);
  st = friendlyOf(await call('GET', '/state', null, P.Bert), bid);
  assert.equal(st.result.withdrawn, true);
  // verlopen: de server ruimt ze op
  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'def' }, P.Anna);
  bid = r.data.battle.id;
  sql('UPDATE battles SET choose_until = ? WHERE id = ?', Date.now() - 1000, bid);
  await call('GET', '/state', null, P.Anna);
  assert.equal(one('SELECT status FROM battles WHERE id = ?', bid).status, 'done');
  assert.equal(JSON.parse(one('SELECT result FROM battles WHERE id = ?', bid).result).expired, true);

  // Anna verdedigt, Bert valt aan maar laat de computer spelen; Anna is offline: haar kant blijft van haar, de slag wacht
  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'def' }, P.Anna);
  bid = r.data.battle.id;
  sql("UPDATE players SET last_seen = ? WHERE name = 'Anna'", Date.now() - 10 * 60000);
  r = await call('POST', '/friendly/answer', { id: bid, accept: true, mode: 'auto' }, P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.battle.role, 'att');
  assert.equal(r.data.battle.attMode, 'auto');
  assert.equal(r.data.battle.defMode, 'manual', 'Anna daagde uit: ook offline blijft het haar slag');
  assert.equal(r.data.battle.status, 'choose');
  // niemand opent de slag (Bert laat de computer spelen, Anna is offline): na START_GRACE bouwt de server het slagveld zelf
  await call('GET', '/state', null, P.Cas);
  assert.equal(one('SELECT status FROM battles WHERE id = ?', bid).status, 'choose', 'nog niet in het verzoek van een ander');
  sql('UPDATE battles SET choose_until = ? WHERE id = ?', Date.now() - 21000, bid);
  await call('GET', '/state', null, P.Cas);
  const built = JSON.parse(one('SELECT state FROM battles WHERE id = ?', bid).state);
  assert.equal(one('SELECT status FROM battles WHERE id = ?', bid).status, 'live');
  assert.deepEqual(built.ai, [true, false]);
  assert.deepEqual(built.wait, [false, true]);
  // niemand kijkt (Bert liet de computer spelen): zolang de slag op Anna wacht, wordt ze niet na FB.staleMs al afgerond
  sql('UPDATE battles SET updated_at = ? WHERE id = ?', Date.now() - FB.staleMs - 1000, bid);
  await call('GET', '/state', null, P.Cas);
  assert.equal(one('SELECT status FROM battles WHERE id = ?', bid).status, 'live');
  // Bert kijkt na de wachttijd: de computer neemt de troepen van Anna over
  let row = JSON.parse(one('SELECT state FROM battles WHERE id = ?', bid).state);
  row.t0 -= FRIENDLY.waitMs; row.t -= FRIENDLY.waitMs;
  sql('UPDATE battles SET state = ? WHERE id = ?', JSON.stringify(row), bid);
  r = await call('GET', `/battle?id=${bid}`, null, P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.battle.defMode, 'auto', 'te lang gewacht: de computer leidt Anna haar troepen');
  assert.equal(r.data.battle.state.wait, undefined);
  assert.deepEqual(r.data.battle.state.ai, [true, true]);
  // Anna komt terug en neemt het bevel over
  r = await call('POST', '/battle/mode', { id: bid, mode: 'manual' }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.battle.defMode, 'manual');
  // niemand kijkt nog: de server rekent de rest automatisch uit
  sql('UPDATE battles SET updated_at = ? WHERE id = ?', Date.now() - FB.staleMs - 1000, bid);
  await call('GET', '/state', null, P.Cas);
  const done = one('SELECT status, result FROM battles WHERE id = ?', bid);
  assert.equal(done.status, 'done');
  const res = JSON.parse(done.result);
  assert.equal(res.friendly, true);
  assert.equal(res.auto, true);
  assert.equal(typeof res.attWins, 'boolean');

  // zonder soldaten thuis kan je niet aanvallen
  sql("UPDATE towns SET state = json_set(state, '$.units', json('{}')) WHERE player_id = ?", id('Anna').id);
  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'att' }, P.Anna);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /geen soldaten/);
  // verdedigen zonder leger mag wel (enkel muren, torens en dorpelingen)
  r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'def' }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
});

test('vriendschappelijk: de slag wacht op de uitdager; niet wachten; wie nog niet kwam, wordt pas na een tijd afgerond', async () => {
  const w = await world();
  const { call, P, id, sql, one } = w;
  let r = await call('POST', '/friendly/challenge', { to: id('Bert').id, role: 'att' }, P.Anna);
  const bid = r.data.battle.id;
  r = await call('POST', '/friendly/answer', { id: bid, accept: true, mode: 'manual' }, P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await call('GET', `/battle?id=${bid}`, null, P.Bert);
  assert.deepEqual(r.data.battle.state.wait, [true, false]);
  // de opstelling staat stil zolang Anna er niet is, ook als Bert al klaar is en de opsteltijd voorbij zou zijn
  const st = JSON.parse(JSON.stringify(r.data.battle.state));
  st.ready = [false, true];
  stepTo(st, st.t0 + FB.deployMs + 20000);
  assert.equal(st.phase, 'deploy');
  assert.equal(deployLeft(st), FB.deployMs);
  // de server loopt niet achter als er een tijd niemand keek: de opstelling telt niet mee voor de grens per verzoek
  const st2 = JSON.parse(JSON.stringify(r.data.battle.state));
  stepTo(st2, st2.t0 + 60000, FB.maxTicksPerCall);
  assert.equal(st2.n, 600);

  // Cas (andere clan) en Anna (die er nog niet is) kunnen niet 'niet wachten'; Bert wel
  r = await call('POST', '/friendly/nowait', { id: bid }, P.Cas);
  assert.equal(r.status, 403);
  r = await call('POST', '/friendly/nowait', { id: bid }, P.Anna);
  assert.equal(r.status, 200);
  assert.equal(r.data.battle.attMode, 'manual', 'Bert zit er al: niets te doen');
  // wachtende slag zonder kijkers: na 60 s nog niet afgerond, na FRIENDLY.staleMs wel
  sql('UPDATE battles SET updated_at = ? WHERE id = ?', Date.now() - 60000, bid);
  await call('GET', '/state', null, P.Cas);
  assert.equal(one('SELECT status FROM battles WHERE id = ?', bid).status, 'live');
  r = await call('POST', '/friendly/nowait', { id: bid }, P.Bert);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.battle.attMode, 'auto', 'de computer leidt de troepen van Anna');
  const q = JSON.parse(one('SELECT state FROM battles WHERE id = ?', bid).state).q;
  assert.ok(q.some((x) => x.s === 0 && x.o.ai), 'bevel voor de computer op de volgende tik');
  // Anna komt toch nog: ze neemt het over
  r = await call('POST', '/battle/mode', { id: bid, mode: 'manual' }, P.Anna);
  assert.equal(r.data.battle.attMode, 'manual');
  // een slag die niet (meer) wacht: na FB.staleMs zonder kijkers automatisch afgerond
  const row = JSON.parse(one('SELECT state FROM battles WHERE id = ?', bid).state);
  stepTo(row, row.t + 5 * FB.tick);
  assert.equal(row.wait, undefined);
  sql('UPDATE battles SET state = ?, updated_at = ? WHERE id = ?', JSON.stringify(row), Date.now() - FB.staleMs - 1000, bid);
  await call('GET', '/state', null, P.Cas);
  assert.equal(one('SELECT status FROM battles WHERE id = ?', bid).status, 'done');

  // nog een slag die blijft wachten: na FRIENDLY.staleMs zonder kijkers wel afgerond
  r = await call('POST', '/friendly/challenge', { to: id('Anna').id, role: 'att' }, P.Bert);
  const bid2 = r.data.battle.id;
  r = await call('POST', '/friendly/answer', { id: bid2, accept: true, mode: 'manual' }, P.Anna);
  r = await call('GET', `/battle?id=${bid2}`, null, P.Anna);
  assert.deepEqual(r.data.battle.state.wait, [true, false], 'de slag wacht op Bert');
  sql('UPDATE battles SET updated_at = ? WHERE id = ?', Date.now() - FRIENDLY.staleMs - 1000, bid2);
  await call('GET', '/state', null, P.Cas);
  const done = one('SELECT status, result FROM battles WHERE id = ?', bid2);
  assert.equal(done.status, 'done');
  assert.equal(JSON.parse(done.result).auto, true);
});

test('live slag: een bevel voor later gaat niet naar de tegenstander, een bevel dat ingaat wel (anders verspringt zijn beeld)', async () => {
  const { publicBattle } = await import('../functions/lib/game.js'); const { FB } = await import('../public/shared/fieldbattle.js');
  const t0 = Date.now() - 5000; const n = Math.ceil(5000 / FB.tick);
  const q = [{ n: n + FB.lead, s: 0, cid: 'nu' }, { n: n + 60, s: 0, cid: 'later' }, { n: n + 60, s: 1, cid: 'eigen' }];
  const view = (role, watch) => publicBattle({ id: 1, version: 1, status: 'live', state: { t0, q, meta: {} } }, role, null, watch).state.q.map((x) => x.cid);
  assert.deepEqual(view('def'), ['nu', 'eigen']); assert.deepEqual(view('att'), ['nu', 'later']); assert.equal(q.length, 3, 'de slag zelf verandert niet');
});
