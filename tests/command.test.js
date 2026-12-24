// Zelf besturen aanmoedigen (functions/lib/command.js): kiezen bij het vertrek, het leger dat voor de poort op zijn bevelhebber
// wacht, de keuze vooraf van de verdediger, en na een zelf gevoerde slag wat de automatische berekening gegeven had.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { preChoice, cmdTally, cmdRecord } from '../functions/lib/command.js';
import { COMMAND } from '../public/shared/rules.js';
import { FB, duelBattle, duelResult, stepTo, giveOrder } from '../public/shared/fieldbattle.js';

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

// Anna (egypt) valt Bert (greece) aan met 40 zwaardvechters; Bert heeft 25 speerdragers thuis. Het leger komt net aan.
async function world({ mode, on = [], sword = 40, spear = 25 } = {}) {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json() };
  };
  const reg = async (name, civ) => {
    const res = await handle({ request: new Request('http://x/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, password: 'geheim123', civ }) }), env });
    return (res.headers.get('set-cookie') || '').split(';')[0];
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7, bots: 0, fixedClans: false })).status, 200);
  const P = { Anna: await reg('Anna', 'egypt'), Bert: await reg('Bert', 'greece'), Cees: await reg('Cees', 'persia') };
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const now = Date.now();
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  const town = (name) => one('SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', name).id;
  sql("UPDATE towns SET state = json_set(state, '$.units.sword', ?) WHERE id = ?", sword, town('Anna'));
  if (spear) sql("UPDATE towns SET state = json_set(state, '$.units.spear', ?) WHERE id = ?", spear, town('Bert'));
  const r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { sword }, mode }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const march = one("SELECT id FROM marches WHERE kind = 'attack'").id;
  const arrive = () => {
    for (const n of ['Anna', 'Bert']) if (!on.includes(n)) sql('UPDATE players SET last_seen = 0 WHERE name = ?', n);
    sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'attack'", Date.now() - 600000, Date.now() - 1000);
  };
  const bt = () => one("SELECT * FROM battles WHERE target_kind = 'town'");
  const report = (name) => { const x = one('SELECT r.* FROM reports r JOIN players p ON p.id = r.player_id WHERE p.name = ? ORDER BY r.id DESC LIMIT 1', name); return x && { ...x, data: JSON.parse(x.data) }; };
  return { db, call, sql, one, P, town, march, arrive, bt, report };
}
const mine = (r) => r.data.battles.find((x) => x.kind === 'town');

test('vooraf kiezen: wat elke kant koos, en wie nog moet kiezen', () => {
  assert.equal(preChoice(true, 'auto', false, null), null, 'automatisch en de verdediger is er niet');
  assert.equal(preChoice(true, 'auto', true, 'auto'), null, 'allebei automatisch');
  assert.equal(preChoice(false, null, true, 'auto'), null);
  assert.deepEqual(preChoice(true, 'manual', false, 'manual'), { att: 'manual', def: null, ready: true }, 'wie er niet is, telt niet');
  assert.deepEqual(preChoice(true, 'auto', true, null), { att: 'auto', def: null, ready: false }, 'de verdediger mag nog kiezen');
  assert.deepEqual(preChoice(false, null, true, 'manual'), { att: null, def: 'manual', ready: true });
  assert.deepEqual(preChoice(true, null, true, 'manual'), { att: null, def: 'manual', ready: false });
  assert.deepEqual(preChoice(true, 'onzin', true, null), { att: null, def: null, ready: false });
});

test('kiezen bij het vertrek: de keuze reist mee met het leger', async () => {
  const { call, one, P, march } = await world({ mode: 'manual' });
  assert.equal(one('SELECT pref_mode FROM marches WHERE id = ?', march).pref_mode, 'manual');
  const st = await call('GET', '/state', null, P.Anna);
  assert.equal(st.data.marches.find((m) => m.id === march).pref, 'manual');
  const w2 = await world({ mode: 'iets anders' });
  assert.equal(w2.one('SELECT pref_mode FROM marches WHERE id = ?', w2.march).pref_mode, null);
});

test('voor de poort: koos je om zelf te besturen maar ben je er niet, dan wacht je leger op jou', async () => {
  const { call, sql, one, P, march, arrive, bt } = await world({ mode: 'manual' });
  arrive(); // niemand is online
  await call('GET', '/state', null, P.Cees); // iemand anders peilt (of de cron)
  const b = bt();
  assert.ok(b, 'er is een slag, ze is niet automatisch uitgerekend');
  assert.equal(b.status, 'choose');
  assert.equal(b.att_mode, 'wait');
  const m = one('SELECT * FROM marches WHERE id = ?', march);
  assert.equal(m.status, 'battle');
  assert.equal(b.choose_until, m.arrive_at + COMMAND.waitMs);
  assert.ok(m.lock_until > b.choose_until + FB.maxMs, 'het vangnet komt pas ver na het wachten');
  // Bert komt online: hij ziet het leger voor zijn poort en kiest om zelf te verdedigen; de slag begint nog niet
  const v = mine(await call('GET', '/state', null, P.Bert));
  assert.equal(v.gate, true); assert.equal(v.attMode, null); assert.equal(v.role, 'def');
  const d = await call('POST', '/battle/mode', { id: b.id, mode: 'manual' }, P.Bert);
  assert.equal(d.status, 200, JSON.stringify(d.data));
  assert.equal(d.data.battle.status, 'choose');
  assert.equal(bt().choose_until, b.choose_until, 'er wordt nog altijd op Anna gewacht');
  assert.equal((await call('GET', `/battle?id=${b.id}`, null, P.Bert)).data.battle.status, 'choose');
  // Anna opent het spel en neemt het bevel: Bert koos al, dus de slag begint meteen
  assert.equal(mine(await call('GET', '/state', null, P.Anna)).gate, true);
  const a = await call('POST', '/battle/mode', { id: b.id, mode: 'manual' }, P.Anna);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.ok(a.data.battle.chooseUntil <= Date.now());
  assert.equal(a.data.battle.gate, undefined);
  const live = (await call('GET', `/battle?id=${b.id}`, null, P.Anna)).data.battle;
  assert.equal(live.status, 'live');
  assert.deepEqual([live.attMode, live.defMode], ['manual', 'manual']);
  // Bert heeft de slag nog niet open: zolang leidt de computer zijn troepen; opent hij ze, dan mag hij nog opstellen
  assert.deepEqual(live.state.ai, [false, true]);
  assert.deepEqual(live.state.ready, [false, true]);
  await call('GET', `/battle?id=${b.id}`, null, P.Bert);
  const real = Date.now;
  try {
    Date.now = () => real() + 2000;
    const v2 = (await call('GET', `/battle?id=${b.id}`, null, P.Bert)).data.battle.state;
    assert.deepEqual(v2.ai, [false, false]);
    assert.deepEqual(v2.ready, [false, false]);
    assert.equal(v2.phase, 'deploy');
  } finally { Date.now = real; }
  sql('DELETE FROM battles');
});

test('net weg toen de slag begon: het leger van de aanvaller gaat alsnog voor de poort wachten', async () => {
  const { call, sql, one, P, march, arrive, bt } = await world({ mode: 'manual', on: ['Anna', 'Bert'] });
  arrive();
  await call('GET', '/state', null, P.Cees);
  assert.equal(bt().att_mode, 'manual', 'Anna leek nog online');
  await call('POST', '/battle/mode', { id: bt().id, mode: 'manual' }, P.Bert);
  // Bert opent de slag, Anna niet: eerst even op haar browser wachten
  assert.equal((await call('GET', `/battle?id=${bt().id}`, null, P.Bert)).data.battle.status, 'choose');
  assert.equal(bt().att_mode, 'manual');
  sql('UPDATE battles SET choose_until = ?', Date.now() - 21000);
  const v = (await call('GET', `/battle?id=${bt().id}`, null, P.Bert)).data.battle;
  assert.equal(v.status, 'choose'); assert.equal(v.gate, true);
  assert.equal(bt().choose_until, one('SELECT arrive_at FROM marches WHERE id = ?', march).arrive_at + COMMAND.waitMs);
  // Anna opent de slag wel: ze begint meteen
  await call('POST', '/battle/mode', { id: bt().id, mode: 'manual' }, P.Anna);
  assert.equal((await call('GET', `/battle?id=${bt().id}`, null, P.Anna)).data.battle.status, 'live');
});

test('voor de poort: neemt de aanvaller het bevel terwijl de verdediger nog niet koos, dan krijgt die de gewone keuzetijd', async () => {
  const { call, P, arrive, bt } = await world({ mode: 'manual', on: ['Bert'] });
  arrive();
  await call('GET', '/state', null, P.Cees);
  assert.equal(bt().att_mode, 'wait');
  await call('GET', '/state', null, P.Anna);
  const a = await call('POST', '/battle/mode', { id: bt().id, mode: 'manual' }, P.Anna);
  assert.equal(a.data.battle.status, 'choose');
  const left = bt().choose_until - Date.now();
  assert.ok(left > FB.chooseMs - 5000 && left <= FB.chooseMs, `${left} ms`);
});

test('voor de poort: komt niemand opdagen, dan verloopt de slag na het wachten automatisch', async () => {
  const { call, sql, one, P, march, arrive, bt, report } = await world({ mode: 'manual' });
  arrive();
  await call('GET', '/state', null, P.Cees);
  sql('UPDATE battles SET choose_until = ?', Date.now() - 1000);
  await call('GET', '/state', null, P.Cees);
  assert.equal(bt().status, 'done');
  const r = report('Anna');
  assert.equal(r.data.type, 'battle'); assert.equal(r.data.live, false);
  assert.ok(r.data.replay, 'er is een replay (om de slag zelf over te spelen)');
  assert.equal(r.data.paper, undefined, 'niets te vergelijken');
  assert.equal(one('SELECT status FROM marches WHERE id = ?', march).status, 'back');
});

test('voor de poort: wou enkel de verdediger zelf besturen, dan vecht hij na het wachten tegen de computer', async () => {
  const { call, sql, P, arrive, bt } = await world({ mode: 'manual' });
  arrive();
  await call('GET', '/state', null, P.Bert);
  await call('POST', '/battle/mode', { id: bt().id, mode: 'manual' }, P.Bert);
  sql('UPDATE battles SET choose_until = ?', Date.now() - 1000);
  const v = (await call('GET', `/battle?id=${bt().id}`, null, P.Bert)).data.battle;
  assert.equal(v.status, 'live');
  assert.deepEqual([v.attMode, v.defMode], ['auto', 'manual']);
  assert.deepEqual(v.state.ai, [true, false]);
  // Anna komt alsnog: ze kan het bevel overnemen
  const a = await call('POST', '/battle/mode', { id: bt().id, mode: 'manual' }, P.Anna);
  assert.equal(a.data.battle.attMode, 'manual');
});

test('zonder keuze vooraf blijft alles zoals het was: niemand online = meteen automatisch', async () => {
  for (const mode of [undefined, 'auto']) {
    const { call, P, arrive, bt, report } = await world({ mode });
    arrive();
    await call('GET', '/state', null, P.Cees);
    assert.equal(bt(), undefined);
    assert.equal(report('Anna').data.live, false);
  }
});

test('de verdediger kiest vooraf: enkel voor een aanval op zijn eigen stad', async () => {
  const { call, one, P, march, arrive } = await world({ mode: undefined, on: ['Bert'] });
  const st = (await call('GET', '/state', null, P.Bert)).data.marches.find((m) => m.id === march);
  assert.equal(st.mine, true); assert.equal(st.defPref, null); assert.equal(st.pref, null);
  assert.equal((await call('POST', '/march/mode', { id: march, mode: 'manual' }, P.Cees)).status, 400, 'Cees heeft er niets mee te maken');
  assert.equal((await call('POST', '/march/mode', { id: march, mode: 'manual' }, P.Bert)).status, 200);
  const m = one('SELECT pref_mode, def_mode FROM marches WHERE id = ?', march);
  assert.deepEqual([m.pref_mode, m.def_mode], [null, 'manual']);
  // de aanvaller ziet niet wat de verdediger koos
  assert.equal((await call('GET', '/state', null, P.Anna)).data.marches.find((x) => x.id === march).defPref, undefined);
  arrive(); // Anna is er niet en koos niets: de slag kan meteen beginnen
  const b = mine(await call('GET', '/state', null, P.Bert));
  assert.equal(b.status, 'choose'); assert.equal(b.defMode, 'manual');
  assert.ok(b.chooseUntil <= Date.now());
  assert.equal((await call('GET', `/battle?id=${b.id}`, null, P.Bert)).data.battle.status, 'live');
});

// de slag van Anna tot het einde uitvechten (stormloop), met een vooruitlopende klok
async function fight(w, { retreat = false } = {}) {
  const { call, P, bt } = w;
  const id = bt().id;
  const real = Date.now;
  try {
    let shift = 0;
    Date.now = () => real() + shift;
    assert.equal((await call('GET', `/battle?id=${id}`, null, P.Anna)).data.battle.status, 'live');
    await call('POST', '/battle/order', { id, ready: true }, P.Anna);
    for (let k = 0; k < 900; k++) {
      shift += FB.maxTicksPerCall * FB.tick;
      const v = k % 40 === 5 ? await call('POST', '/battle/order', retreat && k > 40 ? { id, retreat: true } : { id, charge: true }, P.Anna) : await call('GET', `/battle?id=${id}`, null, P.Anna);
      if (v.data.battle && v.data.battle.status === 'done') return v.data.battle;
    }
  } finally { Date.now = real; }
  return null;
}

test('na een zelf gevoerde slag: wat de automatische berekening gegeven had, in de uitslag, het rapport en je staat van dienst', async () => {
  const w = await world({ mode: 'manual', on: ['Anna'] });
  w.arrive();
  await w.call('GET', '/state', null, w.P.Anna);
  const done = await fight(w);
  assert.ok(done, 'de slag is voorbij');
  const p = done.result.paper;
  assert.ok(p, 'de uitslag vergelijkt met de berekening');
  assert.deepEqual(p.cmd, [true, false]);
  assert.equal(p.attWins, true);
  assert.ok(p.attLost.sword > 0 && p.attLost.sword <= 40);
  const a = w.report('Anna').data; const b = w.report('Bert').data;
  assert.equal(a.live, true);
  assert.deepEqual(a.paper, p); assert.deepEqual(b.paper, p);
  // staat van dienst: enkel wie zelf het bevel voerde
  const rec = (await w.call('GET', '/state', null, w.P.Anna)).data.me.cmd;
  assert.equal(rec.n, 1); assert.equal(rec.won, 1);
  assert.equal(rec.paper, p.attLost.sword); assert.equal(rec.lost, done.result.attLost.sword || 0);
  assert.equal((await w.call('GET', '/state', null, w.P.Bert)).data.me.cmd, null);
  const lb = (await w.call('GET', '/leaderboard', null, w.P.Bert)).data.players;
  assert.deepEqual(lb.find((x) => x.name === 'Anna').cmd, rec);
  assert.equal(lb.find((x) => x.name === 'Bert').cmd, null);
  assert.equal(lb.find((x) => x.name === 'Anna').stats, undefined, 'het seizoensoverzicht blijft verborgen tot het einde');
});

test('wie de aftocht blaast, spaart op papier zijn hele leger: dat telt niet in de staat van dienst', async () => {
  const w = await world({ mode: 'manual', on: ['Anna'], sword: 40, spear: 60 });
  w.arrive();
  await w.call('GET', '/state', null, w.P.Anna);
  const done = await fight(w, { retreat: true });
  assert.ok(done && done.result.retreat, 'teruggetrokken');
  assert.ok(done.result.paper, 'de vergelijking staat er wel');
  assert.equal((await w.call('GET', '/state', null, w.P.Anna)).data.me.cmd, null);
  assert.deepEqual(cmdTally({ retreat: true }, { cmd: [true, true], attLost: {}, defLost: {} }, 1, true, 0), {});
  assert.equal(cmdRecord({ cmd: 0 }), null);
});

test('een automatische slag zelf overspelen: zelfde legers en stad, jij bestuurt jouw kant, de uitslag vergelijkt met het rapport', async () => {
  const w = await world({ mode: 'auto' });
  w.arrive();
  await w.call('GET', '/state', null, w.P.Cees);
  const id = w.report('Anna').data.replay;
  for (const [name, side] of [['Anna', 0], ['Bert', 1]]) {
    const rec = (await w.call('GET', `/replay?id=${id}`, null, w.P[name])).data.replay;
    const st = duelBattle(rec);
    assert.deepEqual(st.ai, side ? [true, false] : [false, true]);
    assert.equal(st.fate, undefined, 'er ligt niets vast');
    assert.equal(st.meta.replay, undefined);
    giveOrder(st, side, null, { ready: true });
    let t = 0; let last = -1;
    while (st.over == null && t < 900000) {
      t += FB.tick; stepTo(st, t);
      if (side === 0 && st.phase === 'battle' && Math.floor(t / 4000) !== last) { last = Math.floor(t / 4000); giveOrder(st, 0, null, { charge: true }); }
    }
    assert.notEqual(st.over, null);
    const r = duelResult(rec, st);
    assert.equal(r.attWins, st.over === 0);
    assert.ok(r.attLost.sword >= 0 && r.attLost.sword <= 40);
    assert.ok((r.defLost.spear || 0) <= 25);
  }
  assert.equal((await w.call('GET', `/replay?id=${id}`, null, w.P.Cees)).status, 404, 'enkel wie erbij was');
});
