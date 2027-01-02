// Zelf besturen aanmoedigen (functions/lib/command.js): kiezen bij het vertrek of tot de aankomst (melding ±5 minuten vooraf), een slag die
// meteen begint als het leger er is, en na een zelf gevoerde slag wat de automatische berekening gegeven had.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { preChoice, kingPick, setMarchMode, cmdTally, cmdRecord } from '../functions/lib/command.js';
import { notifyDue } from '../functions/lib/push.js';
import { runOneOff } from '../functions/lib/relocate.js';
import { getWorld } from '../functions/lib/game.js';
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

test('vooraf kiezen: enkel wie online is en zelf wil besturen, maakt er een live slag van', () => {
  assert.equal(preChoice(true, 'auto', false, null), null);
  assert.equal(preChoice(true, 'auto', true, 'auto'), null, 'allebei automatisch');
  assert.equal(preChoice(true, null, true, null), null, 'niemand koos iets');
  assert.equal(preChoice(false, 'manual', false, 'manual'), null, 'wie er niet is, telt niet');
  assert.equal(preChoice(true, 'onzin', true, null), null);
  assert.deepEqual(preChoice(true, 'manual', true, null), { att: 'manual', def: 'auto' });
  assert.deepEqual(preChoice(true, 'manual', false, 'manual'), { att: 'manual', def: 'auto' }, 'de verdediger is er niet: de computer leidt zijn troepen');
  assert.deepEqual(preChoice(true, null, true, 'manual'), { att: 'auto', def: 'manual' });
  assert.equal(kingPick('manual:7', 7), 'manual'); assert.equal(kingPick('auto:7', 7), 'auto');
  assert.equal(kingPick('manual:7', 8), null, 'een andere koning'); assert.equal(kingPick(null, 7), null); assert.equal(kingPick('manual:7', null), null);
});

test('kiezen bij het vertrek: de keuze reist mee met het leger', async () => {
  const { call, one, P, march } = await world({ mode: 'manual' });
  assert.equal(one('SELECT pref_mode FROM marches WHERE id = ?', march).pref_mode, 'manual');
  const st = await call('GET', '/state', null, P.Anna);
  assert.equal(st.data.marches.find((m) => m.id === march).pref, 'manual');
  const w2 = await world({ mode: 'iets anders' });
  assert.equal(w2.one('SELECT pref_mode FROM marches WHERE id = ?', w2.march).pref_mode, null);
});

test('niemand wacht: koos je om zelf te besturen maar ben je er niet, dan vecht je leger bij aankomst meteen automatisch', async () => {
  const { call, one, P, march, arrive, bt, report } = await world({ mode: 'manual' });
  arrive(); // niemand is online
  await call('GET', '/state', null, P.Cees); // iemand anders peilt (of de cron)
  assert.equal(bt(), undefined, 'er staat geen leger te wachten');
  assert.equal(one('SELECT status FROM marches WHERE id = ?', march).status, 'back');
  const r = report('Anna');
  assert.equal(r.data.type, 'battle'); assert.equal(r.data.live, false);
  assert.ok(r.data.replay, 'er is een replay (om de slag zelf over te spelen)');
  assert.equal(r.data.paper, undefined, 'niets te vergelijken');
});

test('niemand wacht: is de aanvaller er wel, dan begint de slag op het moment van de aankomst, ook als de verdediger niets koos', async () => {
  const { call, P, arrive, bt } = await world({ mode: 'manual', on: ['Anna', 'Bert'] });
  arrive();
  const v = mine(await call('GET', '/state', null, P.Anna));
  assert.deepEqual([v.status, v.attMode, v.defMode], ['choose', 'manual', 'auto']);
  assert.ok(bt().choose_until <= Date.now(), 'geen keuzetijd meer');
  const live = (await call('GET', `/battle?id=${bt().id}`, null, P.Anna)).data.battle;
  assert.equal(live.status, 'live');
  assert.deepEqual(live.state.ai, [false, true]);
  // Bert kan zijn troepen tijdens de slag nog overnemen
  const b = await call('POST', '/battle/mode', { id: bt().id, mode: 'manual' }, P.Bert);
  assert.equal(b.data.battle.defMode, 'manual');
});

test('niemand wacht: opent de verdediger de slag eerst, dan begint ze; zolang de aanvaller er niet is, leidt de computer zijn leger', async () => {
  const { call, P, march, arrive, bt } = await world({ mode: 'manual', on: ['Anna', 'Bert'] });
  assert.equal((await call('POST', '/march/mode', { id: march, mode: 'manual' }, P.Bert)).status, 200);
  arrive();
  await call('GET', '/state', null, P.Cees);
  assert.deepEqual([bt().att_mode, bt().def_mode], ['manual', 'manual'], 'allebei leken ze online');
  const live = (await call('GET', `/battle?id=${bt().id}`, null, P.Bert)).data.battle;
  assert.equal(live.status, 'live');
  assert.deepEqual(live.state.ai, [true, false]);
  assert.deepEqual(live.state.ready, [true, false]);
  // Anna opent haar slag ook: ze neemt het bevel en mag nog opstellen
  await call('GET', `/battle?id=${bt().id}`, null, P.Anna);
  const real = Date.now;
  try {
    Date.now = () => real() + 2000;
    const v2 = (await call('GET', `/battle?id=${bt().id}`, null, P.Anna)).data.battle.state;
    assert.deepEqual(v2.ai, [false, false]);
    assert.deepEqual(v2.ready, [false, false]);
    assert.equal(v2.phase, 'deploy');
  } finally { Date.now = real; }
});

// ---------- de melding ±5 minuten vooraf ----------
// een toestel met echte sleutels; open() ontsleutelt wat er toekomt, zoals de browser (RFC 8291)
async function device(w, name) {
  const b64 = (b) => Buffer.from(b).toString('base64url');
  const H = { name: 'ECDH', namedCurve: 'P-256' };
  const kp = await crypto.subtle.generateKey(H, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)); const auth = crypto.getRandomValues(new Uint8Array(16));
  w.sql('INSERT INTO push_subs (player_id, endpoint, p256dh, auth, created_at) VALUES ((SELECT id FROM players WHERE name = ?), ?, ?, ?, 0)', name, `https://fcm.googleapis.com/fcm/send/${name}`, b64(pub), b64(auth));
  const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const enc = new TextEncoder();
  return { name, async open(body) {
    const x = new Uint8Array(body); const salt = x.slice(0, 16); const n = x[20]; const as = x.slice(21, 21 + n);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', as, H, false, []) }, kp.privateKey, 256));
    const ikm = await hkdf(auth, shared, Buffer.concat([enc.encode('WebPush: info\0'), pub, as]), 32);
    const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
    const out = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12) }, key, x.slice(21 + n)));
    return JSON.parse(new TextDecoder().decode(out.slice(0, out.lastIndexOf(2))));
  } };
}
async function pushes(devs, fn) {
  const old = globalThis.fetch; const raw = [];
  globalThis.fetch = async (u, init) => { raw.push([String(u).split('/').pop(), init.body]); return new Response('', { status: 201 }); };
  try { await fn(); } finally { globalThis.fetch = old; }
  const out = {};
  for (const [n, body] of raw) out[n] = await devs.find((d) => d.name === n).open(body);
  return out;
}

test('iedereen iets laten weten (eenmalige opdracht): in het spel voor alle spelers, en een melding op elk toestel, één keer', async () => {
  const w = await world({}); const { sql, one } = w;
  const devs = [await device(w, 'Anna'), await device(w, 'Bert')];
  sql("UPDATE push_subs SET n_chat = 0, n_now = 0 WHERE endpoint LIKE '%Bert'"); // andere soorten uit: deze melding komt toch
  const jobs = [{ key: 'test-start', tell: { title: 'Begonnen!', text: 'Veel succes.' } }];
  const db = w.db; const now = Date.now();
  const n = one('SELECT COUNT(*) AS c FROM players').c;
  let done;
  const got = await pushes(devs, async () => { done = await runOneOff(db, await getWorld(db), now, jobs); });
  assert.deepEqual(done[0].r, { players: n, push: 2 });
  for (const who of ['Anna', 'Bert']) assert.deepEqual([got[who].title, got[who].body, got[who].url], ['Begonnen!', 'Veel succes.', '/']);
  assert.equal(one("SELECT COUNT(*) AS c FROM reports WHERE title = 'Bericht van de spelleider'").c, n, 'elke speler heeft het bericht');
  assert.equal(one("SELECT text FROM messages WHERE channel = 'world' AND name = 'Spelleider'").text, 'Begonnen! Veel succes.');
  assert.deepEqual(await pushes(devs, async () => { assert.equal((await runOneOff(db, await getWorld(db), now + 600000, jobs)).length, 0); }), {}, 'nooit twee keer');
});

test('melding ±5 minuten vooraf: aanvaller en verdediger kiezen meteen; 1 minuut vooraf nog een seintje voor wie zelf bestuurt', async () => {
  const w = await world({ mode: 'manual', on: ['Anna', 'Bert'] });
  const { db, call, sql, one, P, march } = w;
  const devs = [await device(w, 'Anna'), await device(w, 'Bert')];
  const T = Date.now() + 20 * 60000;
  sql('UPDATE marches SET arrive_at = ?, notified = 0 WHERE id = ?', T, march);
  assert.equal(COMMAND.choiceMs, 5 * 60000);
  assert.deepEqual(await pushes(devs, () => notifyDue(db, T - 6 * 60000)), {}, 'te vroeg');
  const a = await pushes(devs, () => notifyDue(db, T - 5 * 60000));
  assert.match(a.Anna.title, /Je leger komt over \{left\} aan/); assert.match(a.Anna.body, /Je koos: zelf besturen/); assert.equal(a.Anna.choose.pref, 'manual');
  assert.match(a.Bert.title, /^Aanval op .* over \{left\}!$/); assert.match(a.Bert.body, /Zelf besturen of automatisch\? Kies je niets, dan verloopt de slag automatisch/); assert.equal(a.Bert.choose.pref, null);
  assert.equal(a.Bert.quiet, false); assert.equal(a.Bert.url, `/?march=${march}`);
  assert.deepEqual(await pushes(devs, () => notifyDue(db, T - 4 * 60000)), {}, 'niet dubbel');
  // Bert kiest met de knop in de melding: geen sessie nodig, wel de sleutel uit zijn melding
  const { id, p, key } = a.Bert.choose;
  assert.equal((await call('POST', '/march/choose', { id, p, key: a.Anna.choose.key, mode: 'manual' })).status, 403, 'de sleutel van Anna werkt niet voor Bert');
  assert.equal((await call('POST', '/march/choose', { id: id + 1, p, key, mode: 'manual' })).status, 403, 'enkel voor dit leger');
  assert.equal((await call('POST', '/march/choose', { id, p, key, mode: 'weg' })).status, 403);
  assert.equal(one('SELECT def_mode FROM marches WHERE id = ?', march).def_mode, null);
  assert.equal((await call('POST', '/march/choose', { id, p, key, mode: 'manual' })).status, 200);
  assert.equal(one('SELECT def_mode FROM marches WHERE id = ?', march).def_mode, 'manual');
  assert.equal((await call('GET', '/state', null, P.Bert)).data.marches.find((m) => m.id === march).defPref, 'manual');
  // Anna bedenkt zich: automatisch
  assert.equal((await call('POST', '/march/choose', { ...a.Anna.choose, pref: undefined, mode: 'auto' })).status, 200);
  assert.equal(one('SELECT pref_mode FROM marches WHERE id = ?', march).pref_mode, 'auto');
  // 1 minuut vooraf: Bert moet er nu zijn (met geluid), bij Anna wordt de oude melding stil bijgewerkt
  const b = await pushes(devs, () => notifyDue(db, T - 70000));
  assert.equal(b.Bert.title, 'Je slag begint over {left}!'); assert.equal(b.Bert.quiet, false); assert.match(b.Bert.body, /Ben je er niet, dan leidt de computer je troepen/);
  assert.equal(b.Anna.quiet, true); assert.match(b.Anna.body, /Je koos: automatisch/);
  assert.deepEqual(await pushes(devs, () => notifyDue(db, T - 30000)), {});
  // het leger is er: kiezen kan niet meer
  sql("UPDATE marches SET status = 'back' WHERE id = ?", march);
  assert.equal((await call('POST', '/march/choose', { id, p, key, mode: 'auto' })).status, 400);
});

// public/sw.js in een nagebootste service worker: wat toont hij, en wat gebeurt er als je op een knop in de melding tikt?
test('melding op de gsm: twee knoppen om te kiezen; Automatisch opent het spel niet, Zelf besturen wel', async () => {
  const on = {}; const shown = []; const opened = []; const posts = []; let ok = true;
  const self = {
    addEventListener: (k, fn) => { on[k] = fn; }, location: { origin: 'https://spel.test' },
    clients: { matchAll: async () => [], openWindow: async (u) => opened.push(u) },
    registration: { showNotification: async (title, o) => shown.push({ title, ...o }), getNotifications: async () => [] },
  };
  new Function('self', 'fetch', readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'))(self, async (u, o) => { posts.push([u, JSON.parse(o.body)]); return { ok }; });
  const run = async (k, e) => { let p; on[k]({ ...e, waitUntil: (x) => { p = x; } }); await p; };
  await run('push', { data: { json: () => ({ title: 'Aanval over {left}!', body: 'x', at: Date.now() + 300000, tag: 'march-5', url: '/?march=5', kind: 'attack', choose: { id: 5, p: 2, key: 'k', pref: null } }) } });
  const n = shown.pop();
  assert.deepEqual(n.actions.map((a) => a.title), ['Zelf besturen', 'Automatisch']);
  assert.match(n.title, /^Aanval over (5:00|4:59)!$/);
  const tap = (action) => run('notificationclick', { action, notification: { close() {}, data: n.data, tag: n.tag } });
  await tap('auto');
  assert.deepEqual(posts.pop(), ['/api/march/choose', { id: 5, p: 2, key: 'k', mode: 'auto' }]);
  assert.equal(opened.length, 0); assert.equal(shown.pop().title, 'Gekozen: automatisch');
  await tap('manual');
  assert.equal(posts.pop()[1].mode, 'manual'); assert.deepEqual(opened.splice(0), ['/?march=5']);
  await tap(''); // gewoon op de melding tikken: het spel opent (met het keuzevenster), er wordt niets gekozen
  assert.equal(posts.length, 0); assert.deepEqual(opened.splice(0), ['/?march=5']);
  ok = false; await tap('auto'); // lukt het doorgeven niet, dan kies je in het spel
  assert.deepEqual(opened.splice(0), ['/?march=5']);
  await run('push', { data: { json: () => ({ title: 'Bouwer vrij', body: '', tag: 'b', kind: 'build' }) } });
  assert.deepEqual(shown.pop().actions, []);
});

test('heuvelstad: de koning kiest vooraf voor een aanval op zijn stad; wordt iemand anders koning, dan telt die keuze niet', async () => {
  const w = await world({ mode: 'manual', on: ['Bert'] });
  const { db, call, sql, one, P, march } = w;
  const pid = (n) => one('SELECT id FROM players WHERE name = ?', n).id;
  sql("UPDATE hills SET status = 'done'");
  sql("INSERT INTO hills (id, round, name, civ, x, y, status, bot, bot_units, bot_at, holder_player, holder_team, held_since, created_at) VALUES (77, 9, 'Proefheuvel', 'persia', 20, 20, 'active', 0, '{}', 0, ?, (SELECT team_id FROM players WHERE name = 'Bert'), ?, 1)", pid('Bert'), Date.now());
  sql("UPDATE marches SET target_kind = 'hill', target_id = 77, target_team = (SELECT team_id FROM players WHERE name = 'Bert'), arrive_at = ?, notified = 0 WHERE id = ?", Date.now() + 290000, march);
  const seen = async (n) => (await call('GET', '/state', null, P[n])).data.marches.find((m) => m.id === march);
  const v = await seen('Bert');
  assert.equal(v.mine, true); assert.equal(v.defPref, null); assert.equal(v.units, null, 'zijn troepen blijven geheim');
  assert.equal((await call('POST', '/march/mode', { id: march, mode: 'manual' }, P.Cees)).status, 400);
  assert.equal((await call('POST', '/march/mode', { id: march, mode: 'manual' }, P.Bert)).status, 200);
  assert.equal(one('SELECT def_mode FROM marches WHERE id = ?', march).def_mode, `manual:${pid('Bert')}`);
  assert.equal((await seen('Bert')).defPref, 'manual');
  assert.equal((await seen('Anna')).defPref, undefined);
  const dev = [await device(w, 'Bert')];
  const m = await pushes(dev, () => notifyDue(db, Date.now()));
  assert.match(m.Bert.title, /^Aanval op Proefheuvel over/); assert.equal(m.Bert.choose.pref, 'manual');
  sql('UPDATE hills SET holder_player = ? WHERE id = 77', pid('Cees'));
  assert.equal(await setMarchMode(db, pid('Bert'), march, 'auto'), false, 'Bert is geen koning meer');
  assert.equal(kingPick(one('SELECT def_mode FROM marches WHERE id = ?', march).def_mode, pid('Cees')), null);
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
  arrive(); // Anna is er niet en koos niets: de slag begint meteen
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

test('elite-upgrade: kiezen via de server, en het rapport zegt welke meespeelde: enkel die van wie zelf bestuurde', async () => {
  const w = await world({ mode: 'manual', on: ['Anna'] });
  const { call, sql, one, P, town } = w;
  const pick = (id) => call('POST', '/research', { id }, P.Anna);
  assert.equal((await pick('camel_att')).status, 400, 'nog geen Kroontijd');
  sql(`UPDATE towns SET state = json_set(state, '$.buildings[0].level', 5, '$.buildings[#]', json('{"id":900,"type":"academy","x":0,"y":0,"level":3}'), '$.buildings[#]', json('{"id":901,"type":"smithy","x":0,"y":4,"level":5}'),
    '$.buildings[#]', json('{"id":902,"type":"storage","x":4,"y":0,"level":5}'), '$.res', json('{"food":30000,"wood":30000,"stone":30000,"gold":30000}')) WHERE id = ?`, town('Anna'));
  assert.equal((await pick('hoplite_att')).status, 400, 'van een ander volk');
  const ok = await pick('camel_att'); assert.equal(ok.status, 200, JSON.stringify(ok.data).slice(0, 200));
  assert.equal((await pick('camel_def')).status, 400, 'maar één');
  assert.equal(JSON.parse(one('SELECT state FROM towns WHERE id = ?', town('Anna')).state).research.id, 'camel_att');
  // klaar; Bert koos er ook een, maar de computer leidt zijn troepen
  sql("UPDATE towns SET state = json_set(json_set(state, '$.research', NULL), '$.tech', json('{\"elite\":\"camel_att\"}')) WHERE id = ?", town('Anna'));
  sql("UPDATE towns SET state = json_set(json_set(state, '$.tech', json('{\"elite\":\"hoplite_def\"}')), '$.units.hoplite', 5) WHERE id = ?", town('Bert'));
  sql("UPDATE marches SET units = '{\"sword\":40,\"camel\":8}' WHERE kind = 'attack'");
  w.arrive();
  await call('GET', '/state', null, P.Anna);
  const done = await fight(w); assert.ok(done);
  assert.deepEqual(done.result.paper.elite, ['camel_att', null]);
  assert.deepEqual(w.report('Anna').data.paper.elite, ['camel_att', null]);
});

test('elite-upgrade: in de heuvelstad telt die van de koning die zelf verdedigt', async () => {
  const w = await world({ mode: 'auto', on: ['Anna', 'Bert'] });
  const { call, sql, one, P, march, town } = w;
  const pid = (n) => one('SELECT id FROM players WHERE name = ?', n).id;
  sql("UPDATE towns SET state = json_set(state, '$.tech', json('{\"elite\":\"hoplite_def\"}')) WHERE id = ?", town('Bert'));
  sql("UPDATE hills SET status = 'done'");
  sql("INSERT INTO hills (id, round, name, civ, x, y, status, bot, bot_units, bot_at, holder_player, holder_team, held_since, created_at) VALUES (77, 9, 'Proefheuvel', 'persia', 20, 20, 'active', 0, '{}', 0, ?, (SELECT team_id FROM players WHERE name = 'Bert'), ?, 1)", pid('Bert'), Date.now());
  sql("INSERT INTO hill_troops (hill_id, player_id, from_town, units) VALUES (77, ?, ?, '{\"hoplite\":20}')", pid('Bert'), town('Bert'));
  sql("UPDATE marches SET target_kind = 'hill', target_id = 77, target_team = (SELECT team_id FROM players WHERE name = 'Bert'), def_mode = ?, depart_at = ?, arrive_at = ? WHERE id = ?", `manual:${pid('Bert')}`, Date.now() - 600000, Date.now() - 1000, march);
  await call('GET', '/state', null, P.Bert);
  const b = one("SELECT id FROM battles WHERE target_kind = 'hill'"); assert.ok(b, 'een live slag');
  const v = (await call('GET', `/battle?id=${b.id}`, null, P.Bert)).data.battle;
  assert.equal(v.status, 'live'); assert.deepEqual(v.state.el, [null, 'hoplite_def']); assert.equal(v.state.ai[1], false); assert.ok(v.state.tk[1].warcry, 'het onderzoek van de heuvelstad blijft volledig');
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
