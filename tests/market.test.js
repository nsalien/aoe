// Ruilen op de markt: zelf verzamelen levert altijd meer op (gevraagd voor seizoen 4)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { newTownState, rates, tradeRate, marketRate, doTrade, slots, capacity } from '../public/shared/sim.js';
import { BUILDINGS, FISH, GATHER_RATE, JOBS, MARKET, RES } from '../public/shared/rules.js';
import { handle } from '../functions/lib/routes.js';
import { visitState } from '../functions/lib/visit.js';

// een stad met een markt, en eventueel molen, gildehuis en havenhuis met bootjes
const town = (market, mill = 0, guild = 0, harbor = 0) => {
  const s = newTownState(0);
  const add = (type, level) => { if (level) s.buildings.push({ id: s.nextId++, type, x: 0, y: 0, level }); };
  add('market', market); add('mill', mill); add('guild', guild); add('harbor', harbor);
  if (harbor) s.boats = FISH.boats[harbor];
  s.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000 };
  return s;
};
// opbrengst per uur van één dorpeling met die taak
const one = (s, job) => { const c = structuredClone(s); for (const j of [...JOBS, 'idle']) c.villagers[j] = 0; c.villagers[job] = 1; return rates(c, 1); };
const maxL = (t) => BUILDINGS[t].maxLevel || 5;

test('markt: een dorpeling die iets maakt om het te ruilen, brengt altijd minder op dan een die het meteen verzamelt', () => {
  let n = 0; let best = 0;
  for (let m = 1; m <= maxL('market'); m++) for (const mill of [0, 1, maxL('mill')]) for (const guild of [0, 1, maxL('guild')]) for (const harbor of [0, 1, maxL('harbor')]) {
    const s = town(m, mill, guild, harbor);
    for (const job of JOBS) {
      if (job === 'fish' && !slots(s).fish) continue;
      const give = job === 'fish' ? 'food' : job; const made = one(s, job)[give];
      for (const get of RES) {
        if (get === give) continue;
        const viaMarket = made * tradeRate(s, give, get); const direct = one(s, get)[get];
        assert.ok(viaMarket <= direct * marketRate(s) + 1e-9, `markt ${m}, molen ${mill}, gildehuis ${guild}, haven ${harbor}: ${job} → ${get}`);
        best = Math.max(best, viaMarket / direct); n++;
      }
    }
  }
  assert.ok(n > 1000 && best < 0.9, `de beste ruil geeft ${(best * 100).toFixed(0)}% van zelf verzamelen`);
  assert.ok(marketRate(town(maxL('market'))) < 1);
});

test('markt: heen en weer ruilen kost altijd, en doTrade volgt de koers', () => {
  const s = town(5, 3, 2, 5);
  for (const a of RES) for (const b of RES) if (a !== b) assert.ok(tradeRate(s, a, b) * tradeRate(s, b, a) < 0.8, `${a} ↔ ${b}`);
  const p = town(3);
  assert.ok(Math.abs(tradeRate(p, 'food', 'gold') - (0.74 * GATHER_RATE.gold) / GATHER_RATE.food) < 1e-9);
  assert.ok(tradeRate(p, 'gold', 'food') > tradeRate(p, 'food', 'gold'), 'goud is meer waard dan voedsel');
  doTrade(p, 'food', 'gold', 1000);
  assert.equal(p.res.food, 4000); assert.equal(p.res.gold, 5000, 'boven de opslag komt er niets bij');
  p.res.gold = 0; doTrade(p, 'food', 'gold', 1000);
  assert.equal(p.res.gold, Math.floor(1000 * tradeRate(p, 'food', 'gold')));
  assert.throws(() => doTrade(town(0), 'food', 'gold', 100), /markt nodig/);
});

test('ruilgeschiedenis: elke ruil met tijdstip, gegeven en gekregen; vol = verloren; hooguit MARKET.logMax', () => {
  const p = town(3);
  p.res = { food: 0, wood: 5000, stone: 5000, gold: 5000 };
  doTrade(p, 'wood', 'food', 100);
  assert.equal(p.trades, undefined, 'zonder tijdstip (bots) niets bewaard');
  p.res.food = 0.4;
  doTrade(p, 'gold', 'food', 1000, 1111);
  const got = Math.floor(1000 * tradeRate(p, 'gold', 'food'));
  assert.deepEqual(p.trades, [{ t: 1111, give: 'gold', n: 1000, get: 'food', m: got }]);
  // opslag bijna vol: enkel wat erbij past, de rest is verloren
  p.res.food = capacity(p) - 200;
  doTrade(p, 'gold', 'food', 1000, 2222);
  assert.deepEqual(p.trades[0], { t: 2222, give: 'gold', n: 1000, get: 'food', m: 200, x: got - 200 });
  // al boven de opslag (kan door buit): niets gekregen en niets afgenomen
  p.res.food = capacity(p) + 500;
  doTrade(p, 'gold', 'food', 100, 3333);
  assert.equal(p.trades[0].m, 0); assert.equal(p.res.food, capacity(p) + 500);
  // een geweigerde ruil laat geen spoor na
  assert.throws(() => doTrade(p, 'gold', 'food', 999999, 4444));
  assert.equal(p.trades.length, 3);
  for (let i = 0; i < 60; i++) doTrade(p, 'stone', 'wood', 10, 5000 + i);
  assert.equal(p.trades.length, MARKET.logMax);
  assert.equal(p.trades[0].t, 5059, 'nieuwste eerst');
});

test('ruilgeschiedenis: via /trade in je eigen stad, na te kijken in het beheer, niet voor een bezoeker', async () => {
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
  const DB = { prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; } };
  const call = async (method, path, { body, cookie, key } = {}) => {
    const headers = { 'content-type': 'application/json' };
    if (cookie) headers.cookie = cookie;
    if (key) headers['x-admin-key'] = key;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env: { DB, ADMIN_KEY: 'k' } });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { key: 'k', body: { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 } })).status, 200);
  const anna = (await call('POST', '/register', { body: { name: 'Anna De Grote', password: 'geheim123', civ: 'greek' } })).cookie;
  await call('POST', '/register', { body: { name: 'Bert', password: 'geheim123', civ: 'greek' } });
  raw.exec("UPDATE world SET start_at = start_at - 86400000");
  raw.exec("UPDATE towns SET state = json_set(json_insert(state, '$.buildings[#]', json('{\"id\":900,\"type\":\"market\",\"x\":0,\"y\":0,\"level\":3,\"rp\":1}')), '$.res.gold', 900, '$.res.food', 10)");
  const before = Date.now();
  const r = await call('POST', '/trade', { cookie: anna, body: { give: 'gold', get: 'food', amount: 500 } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const row = r.data.state.trades[0];
  assert.ok(row.t >= before && row.t <= Date.now());
  assert.deepEqual([row.give, row.n, row.get], ['gold', 500, 'food']);
  assert.ok(row.m > 0);
  assert.equal((await call('GET', '/state', { cookie: anna })).data.town.state.trades.length, 1, 'de speler ziet zijn eigen ruilen');
  assert.equal(visitState(r.data.state).trades, undefined, 'een clanlid op bezoek niet');
  // beheer: een deel van de naam volstaat; zonder sleutel niets
  const a = await call('GET', '/admin/trades?name=anna', { key: 'k' });
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.equal(a.data.players.length, 1);
  assert.equal(a.data.players[0].name, 'Anna De Grote');
  assert.deepEqual(a.data.players[0].trades, [row]);
  assert.deepEqual((await call('GET', '/admin/trades?name=bert', { key: 'k' })).data.players[0].trades, []);
  assert.equal((await call('GET', '/admin/trades?name=niemand', { key: 'k' })).status, 404);
  assert.notEqual((await call('GET', '/admin/trades?name=anna', { cookie: anna })).status, 200, 'een speler kan dit niet opvragen');
});
