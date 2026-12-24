// Live slagen en de CPU-limiet van de server (±10 ms per verzoek op het gratis plan): een live slagveld opbouwen
// (createBattle) gebeurt enkel bij het opvragen van de slag zelf (/battle) of, als niemand ze opent, later in de cron-worker;
// nooit in het verzoek van een andere speler of in de keuze zelf. En per verzoek rekent de server hooguit
// FB.maxTicksPerCall tikken van de slag (een achterstand haalt hij in stukjes in).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { FB } from '../public/shared/fieldbattle.js';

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

// Anna valt Bert aan; Cees speelt mee maar heeft er niets mee te maken
async function world() {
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
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7, bots: 0 })).status, 200);
  const P = { Anna: await reg('Anna', 'egypt'), Bert: await reg('Bert', 'greece'), Cees: await reg('Cees', 'persia') };
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const now = Date.now();
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  const town = (name) => one('SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', name).id;
  sql("UPDATE towns SET state = json_set(state, '$.units.sword', 30) WHERE id = ?", town('Anna'));
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 25) WHERE id = ?", town('Bert'));
  // Anna's aanval komt net aan; Bert is offline
  const r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { sword: 30 } }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql("UPDATE players SET last_seen = 0 WHERE name = 'Bert'");
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'attack'", now - 600000, now - 1000);
  return { db, call, sql, one, P };
}

const row = (one) => one("SELECT id, status, state, choose_until FROM battles WHERE target_kind = 'town'");

test('live slag: de keuze en de verzoeken van anderen bouwen het slagveld niet op; de peiling van de slag wel', async () => {
  const { call, sql, one, P } = await world();
  await call('GET', '/state', null, P.Anna);
  const bt = row(one);
  assert.equal(bt.status, 'choose', 'Anna is online: ze mag kiezen');
  // Anna bestuurt zelf; Bert is offline (de computer verdedigt): de keuzetijd is meteen om, maar er is nog geen slagveld
  const r = await call('POST', '/battle/mode', { id: bt.id, mode: 'manual' }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.battle.status, 'choose');
  assert.ok(r.data.battle.chooseUntil <= Date.now());
  assert.equal(row(one).state, null, 'de keuze zelf bouwt niets op');
  // de cron-worker draait: een gewoon verzoek (van Cees, of van Anna zelf) bouwt het slagveld niet op
  sql('UPDATE world SET cron_at = ?', Date.now());
  await call('GET', '/state', null, P.Cees);
  await call('GET', '/state', null, P.Anna);
  assert.equal(row(one).status, 'choose');
  // zonder cron-worker ook niet, zolang iemand de slag nog kan openen (START_GRACE)
  sql('UPDATE world SET cron_at = 0');
  await call('GET', '/state', null, P.Cees);
  assert.equal(row(one).status, 'choose');
  // de browser van Anna opent de slag: haar peiling bouwt het slagveld op
  const v = await call('GET', `/battle?id=${bt.id}`, null, P.Anna);
  assert.equal(v.status, 200, JSON.stringify(v.data));
  assert.equal(v.data.battle.status, 'live');
  assert.ok(v.data.battle.state && v.data.battle.state.grid, 'het volledige slagveld komt mee');
  assert.equal(row(one).status, 'live');
});

test('live slag: opent niemand de slag, dan bouwt de server ze later toch op (vangnet)', async () => {
  const { call, sql, one, P } = await world();
  await call('GET', '/state', null, P.Anna);
  const bt = row(one);
  await call('POST', '/battle/mode', { id: bt.id, mode: 'manual' }, P.Anna);
  assert.equal(row(one).status, 'choose');
  // 21 s later heeft niemand de slag geopend: zonder cron-worker doet het eerstvolgende verzoek het (de cron-worker net zo)
  sql('UPDATE battles SET choose_until = ? WHERE id = ?', Date.now() - 21000, bt.id);
  sql('UPDATE world SET cron_at = 0');
  await call('GET', '/state', null, P.Cees);
  // (sinds 24/12) Anna koos zelf besturen maar opende haar slag niet: haar leger wacht voor de poort (zie command.test.js)
  assert.equal(row(one).status, 'choose');
  assert.equal(one('SELECT att_mode FROM battles WHERE id = ?', bt.id).att_mode, 'wait');
  // bestuurt enkel de verdediger zelf, of is het wachten voorbij, dan bouwt de server de slag wel op
  sql("UPDATE battles SET att_mode = 'manual', choose_until = ? WHERE id = ?", Date.now() - 21000, bt.id);
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'attack'", Date.now() - 11 * 60000);
  await call('GET', '/state', null, P.Cees);
  assert.equal(row(one).status, 'live');
  assert.deepEqual(JSON.parse(row(one).state).ai, [true, true], 'niemand kijkt: de computer leidt beide legers');
});

test('live slag: vooraf zelf besturen gekozen (aftelbalk) en niemand anders kiest: de slag staat klaar, de browser opent ze', async () => {
  const { call, sql, one, P } = await world();
  sql("UPDATE marches SET pref_mode = 'manual' WHERE kind = 'attack'");
  const st = await call('GET', '/state', null, P.Anna);
  const b = st.data.battles.find((x) => x.kind === 'town');
  assert.ok(b, JSON.stringify(st.data.battles));
  assert.equal(b.status, 'choose');
  assert.equal(b.attMode, 'manual');
  assert.ok(b.chooseUntil <= Date.now(), 'meteen klaar om te beginnen');
  assert.equal(row(one).state, null, 'het verwerken van het leger bouwt het slagveld niet op');
  const v = await call('GET', `/battle?id=${b.id}`, null, P.Anna);
  assert.equal(v.data.battle.status, 'live');
});

test('live slag: per verzoek hooguit FB.maxTicksPerCall tikken; een achterstand wordt in stukjes ingehaald', async () => {
  assert.ok(FB.maxTicksPerCall <= 10, 'meer tikken per verzoek gaat over de CPU-limiet van het gratis plan');
  const { call, P } = await world();
  const p = await call('POST', '/battle/practice', { role: 'att' }, P.Anna);
  assert.equal(p.status, 200, JSON.stringify(p.data));
  const id = p.data.battle.id;
  assert.equal((await call('GET', `/battle?id=${id}`, null, P.Anna)).data.battle.status, 'live', 'de eerste peiling bouwt het slagveld');
  const real = Date.now;
  try {
    // 2 minuten keek niemand: de opstelling (kost bijna niets) is voorbij, van de slag zelf hooguit maxTicksPerCall tikken
    let shift = 120000;
    Date.now = () => real() + shift;
    const a = (await call('GET', `/battle?id=${id}`, null, P.Anna)).data.battle.state;
    assert.equal(a.phase, 'battle');
    assert.ok(a.n - a.ph1 <= FB.maxTicksPerCall, `${a.n - a.ph1} tikken slag in één verzoek`);
    shift = 180000;
    const b = (await call('GET', `/battle?id=${id}`, null, P.Anna)).data.battle.state;
    assert.equal(b.n - a.n, FB.maxTicksPerCall, 'nog een achterstand: precies maxTicksPerCall tikken verder');
    assert.ok(real() + shift - FB.delay - b.t > 50000, 'de server loopt nog achter en haalt verder in bij de volgende peilingen');
  } finally {
    Date.now = real;
  }
});

test('oefenslag: de knop bouwt het slagveld niet op; de peiling van de slag wel (of later de server, als niemand ze opent)', async () => {
  const { call, sql, one, P } = await world();
  const bt = (id) => one('SELECT status, state FROM battles WHERE id = ?', id);
  const p = await call('POST', '/battle/practice', { role: 'def' }, P.Cees);
  assert.equal(p.status, 200, JSON.stringify(p.data));
  const id = p.data.battle.id;
  assert.equal(p.data.battle.kind, 'practice'); assert.equal(p.data.battle.role, 'def');
  assert.equal(p.data.battle.status, 'choose');
  assert.ok(p.data.battle.chooseUntil <= Date.now(), 'meteen klaar om te beginnen');
  assert.equal(bt(id).state, null, 'de knop zelf bouwt niets op');
  // de slag telt al: geen tweede oefenslag
  const again = await call('POST', '/battle/practice', { role: 'att' }, P.Cees);
  assert.equal(again.status, 400);
  assert.match(again.data.error, /al in een slag/);
  // de cron-worker draait: een gewoon verzoek bouwt niets
  sql('UPDATE world SET cron_at = ?', Date.now());
  await call('GET', '/state', null, P.Cees);
  assert.equal(bt(id).status, 'choose');
  // niemand opende de slag (bv. de browser werd net gesloten): na START_GRACE doet het eerstvolgende verzoek het (zonder cron)
  sql('UPDATE world SET cron_at = 0');
  sql('UPDATE battles SET choose_until = ? WHERE id = ?', Date.now() - 21000, id);
  await call('GET', '/state', null, P.Bert);
  assert.equal(bt(id).status, 'live');
  const v = await call('GET', `/battle?id=${id}`, null, P.Cees);
  assert.equal(v.status, 200, JSON.stringify(v.data));
  const st = v.data.battle.state;
  assert.ok(st.grid, 'het volledige slagveld komt mee');
  assert.equal(st.meta.practice, true);
  assert.deepEqual(st.ai, [true, false], 'de computer valt aan, Cees verdedigt zelf');
  assert.equal(st.meta.def.name, 'Cees'); assert.equal(st.meta.att.name, 'Computer');
  assert.notEqual(st.meta.att.color, st.meta.def.color);
});
