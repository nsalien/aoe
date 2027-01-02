// Een training annuleren: troepen en dorpelingen die nog in de wachtrij staan, met hun kosten terug.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { newTownState, doTrain, doCancelTrain, checkCancelTrain, trainCancelRefund, advance, homePop, capacity } from '../public/shared/sim.js';
import { UNITS, TRAIN_CANCEL } from '../public/shared/rules.js';
import { handle } from '../functions/lib/routes.js';

const town = () => {
  const s = newTownState(0, 'greek');
  s.buildings.push({ id: 90, type: 'barracks', x: 2, y: 2, level: 1 });
  s.buildings.push({ id: 91, type: 'house', x: 8, y: 2, level: 5 });
  s.res = { food: 2000, wood: 2000, stone: 0, gold: 2000 }; // onder de opslag (3000)
  return s;
};

test('annuleren: een deel of alles, de kosten komen terug, de volgende in de rij begint meteen', () => {
  const s = town();
  const t0 = s.t;
  doTrain(s, 'spear', 5, t0, 1);
  doTrain(s, 'spear', 3, t0, 1);
  const [a, b] = s.queues.barracks;
  assert.ok(a.id && b.id && a.id !== b.id, 'elke opdracht krijgt een eigen nummer');
  const pop = homePop(s);
  const res = { ...s.res };

  // 2 minder van de eerste opdracht: de troep die nu getraind wordt, blijft bezig
  let r = doCancelTrain(s, 'barracks', a.id, 0, 'spear', 2, t0);
  assert.deepEqual(r, { unit: 'spear', n: 2, refund: trainCancelRefund('spear', 2) });
  assert.equal(s.queues.barracks[0].n, 3);
  assert.equal(s.queues.barracks[0].start, t0);
  assert.equal(homePop(s), pop - 2, 'plaats in de bevolking komt vrij');
  for (const k of Object.keys(UNITS.spear.cost)) assert.equal(s.res[k], res[k] + UNITS.spear.cost[k] * 2 * TRAIN_CANCEL.refund);

  // halfweg de tweede speerdrager: de rest van de eerste opdracht annuleren
  const t1 = t0 + a.dur * 1.5;
  advance(s, t1, 1);
  assert.equal(s.units.spear, 1, 'de eerste is klaar');
  r = doCancelTrain(s, 'barracks', a.id, 0, 'spear', null, t1);
  assert.equal(r.n, 2, 'enkel wat nog moest komen');
  assert.equal(s.units.spear, 1, 'wie klaar is, blijft');
  assert.equal(s.queues.barracks.length, 1);
  assert.equal(s.queues.barracks[0].id, b.id);
  assert.equal(s.queues.barracks[0].start, t1, 'de volgende opdracht begint nu');
  advance(s, t1 + b.dur + 1, 1);
  assert.equal(s.units.spear, 2);

  // alles annuleren: de wachtrij verdwijnt
  doCancelTrain(s, 'barracks', b.id, 0, 'spear', 99, s.t);
  assert.equal(s.queues.barracks, undefined);
  assert.match(checkCancelTrain(s, 'barracks', b.id, 0, 'spear'), /al klaar/);
});

// 2/1: de verkenner werd duurder. Wie er nog een aantal aan de oude prijs in de rij had, mag er geen winst op maken.
test('annuleren na een prijswijziging: je krijgt terug wat je betaalde', () => {
  const s = town();
  s.age = 2; s.buildings.find((b) => b.type === 'tc').level = 2;
  s.buildings.push({ id: 92, type: 'stable', x: 5, y: 2, level: 1 });
  const before = { ...s.res };
  doTrain(s, 'scout', 2, s.t, 1);
  for (const r of ['food', 'gold']) assert.equal(s.res[r], before[r] - 2 * UNITS.scout.cost[r]);
  assert.equal(s.queues.stable[0].dur, UNITS.scout.time * 1000);
  doCancelTrain(s, 'stable', s.queues.stable[0].id, 0, 'scout', null, s.t);
  assert.deepEqual(s.res, before, 'een nieuwe bestelling: alles van nu terug');
  s.queues.stable = [{ id: 7, unit: 'scout', n: 3, done: 0, dur: 180000, start: s.t }]; // een bestelling van voor 2/1
  const r = doCancelTrain(s, 'stable', 7, 0, 'scout', null, s.t);
  assert.deepEqual(r.refund, { food: 210 });
  assert.equal(s.res.gold, before.gold, 'geen goud dat je nooit betaalde');
});

test('annuleren: de juiste opdracht ook als de rij intussen opschoof; oude opdrachten zonder nummer; fouten', () => {
  const s = town();
  doTrain(s, 'spear', 1, s.t, 1);
  doTrain(s, 'spear', 4, s.t, 1);
  const second = s.queues.barracks[1].id;
  advance(s, s.t + s.queues.barracks[0].dur + 1, 1); // de eerste is klaar: de tweede staat nu vooraan
  doCancelTrain(s, 'barracks', second, 1, 'spear', 1, s.t);
  assert.equal(s.queues.barracks[0].n, 3, 'het nummer telt, niet de plaats');

  // een opdracht van voor de nummers: plaats in de rij + soort moeten kloppen
  s.queues.tc = [{ unit: 'villager', n: 2, done: 0, dur: 120000, start: s.t }];
  assert.match(checkCancelTrain(s, 'tc', 0, 0, 'spear'), /al klaar/);
  doCancelTrain(s, 'tc', 0, 0, 'villager', null, s.t);
  assert.equal(s.queues.tc, undefined);

  for (const key of ['__proto__', 'constructor', 'stable', 7]) assert.match(checkCancelTrain(s, key, second, 0, 'spear'), /al klaar/);
  assert.match(checkCancelTrain(s, 'barracks', 12345, 0, 'spear'), /al klaar/);
  assert.match(checkCancelTrain(s, 'barracks', second, 0, 'spear', 0), /Ongeldig/);
  assert.match(checkCancelTrain(s, 'barracks', second, 0, 'spear', 1.5), /Ongeldig/);
  assert.throws(() => doCancelTrain(s, 'barracks', second, 0, 'spear', -1, s.t), /Ongeldig/);

  // wat niet meer in de opslag past, gaat verloren
  s.res.food = capacity(s) - 10;
  doCancelTrain(s, 'barracks', second, 0, 'spear', 1, s.t);
  assert.equal(s.res.food, capacity(s));
});

async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; } };
}

test('annuleren via de server', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 3, bots: 0 });
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  let r = await call('POST', '/train', { unit: 'villager', count: 3 }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const food = r.data.state.res.food;
  const it = r.data.state.queues.tc[0];
  r = await call('POST', '/train/cancel', { key: 'tc', id: it.id, i: 0, unit: 'villager', n: 1 }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.cancel, { unit: 'villager', n: 1, refund: { food: UNITS.villager.cost.food } });
  assert.equal(r.data.state.queues.tc[0].n, 2);
  assert.ok(r.data.state.res.food >= food + UNITS.villager.cost.food);
  r = await call('POST', '/train/cancel', { key: 'tc', id: it.id, i: 0, unit: 'villager' }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.cancel.n, 2);
  assert.equal(r.data.state.queues.tc, undefined);
  r = await call('POST', '/train/cancel', { key: 'tc', id: it.id, i: 0, unit: 'villager' }, a.cookie);
  assert.equal(r.status, 400);
  r = await call('POST', '/train/cancel', { key: 'tc', id: it.id, unit: 'villager', n: 0 }, a.cookie);
  assert.equal(r.status, 400);
  r = await call('POST', '/train/cancel', { key: 'tc', id: it.id }, '');
  assert.equal(r.status, 401);
});
