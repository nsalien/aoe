// Roverskampen op de wereldkaart: ze groeien met de tijd (troepen, en sneller nog de buit), een verslagen kamp verdwijnt en
// elders duikt een nieuw kamp op, en plunderen loont tegenover wat je erin steekt (verliezen en reistijd).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { resolveBattle, slowestSpeed } from '../public/shared/battle.js';
import { CAMP, RES, UNITS, GATHER_RATE, campNow, campUnits, campLoot, campBaseDef, roverGrowth, bountyOf, unitValue } from '../public/shared/rules.js';
import { generateTerrain, campSpot, isBuildable } from '../public/shared/worldgen.js';
import { FB } from '../public/shared/fieldbattle.js';

const DAY = 86400000;
const sum = (r) => RES.reduce((a, k) => a + (r[k] || 0), 0);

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

test('roverskamp: groeit met de tijd (de buit sneller dan de troepen), tot een maximum, ook op een snellere wereld', () => {
  const t0 = 1e12;
  const fresh = campNow(3, { born: t0 }, t0);
  assert.deepEqual(fresh.units, campUnits(3), 'een nieuw kamp is een gewoon kamp');
  assert.deepEqual(fresh.res, campLoot(3));
  assert.equal(fresh.def, campBaseDef(3));
  let prev = fresh;
  for (let d = 1; d <= 10; d++) {
    const c = campNow(3, { born: t0 }, t0 + d * DAY);
    assert.ok(c.grow.loot >= c.grow.troops, `dag ${d}: de buit groeit sneller dan de troepen`);
    assert.ok(sum(c.res) >= sum(prev.res) && unitValue(c.units) >= unitValue(prev.units), 'groeit enkel aan');
    prev = c;
  }
  const old = campNow(3, { born: t0 }, t0 + 30 * DAY);
  assert.equal(old.grow.troops, CAMP.growMax);
  assert.equal(old.grow.loot, CAMP.lootMax);
  assert.equal(sum(old.res), sum(campLoot(3)) * CAMP.lootMax);
  // na 4 dagen: x1,8 troepen en x3 buit
  const d4 = campNow(3, { born: t0 }, t0 + 4 * DAY);
  assert.equal(d4.grow.troops, 1 + 4 * CAMP.grow);
  assert.equal(d4.grow.loot, 1 + 4 * CAMP.loot);
  for (const k of Object.keys(d4.units)) assert.equal(d4.units[k], Math.round(campUnits(3)[k] * d4.grow.troops));
  // speltijd: op een wereld met snelheid 10 duurt het een tiende zo lang
  assert.deepEqual(campNow(3, { born: t0 }, t0 + 0.4 * DAY, 10).units, d4.units);
  assert.deepEqual(roverGrowth(-2), { days: 0, troops: 1, loot: 1 }, 'een kamp uit de toekomst (wereld nog niet begonnen) is vers');
});

test('roverskamp: na een afgeslagen aanval vullen de rovers hun rangen aan en houden ze de uitrusting van de aanvallers', () => {
  const t0 = 1e12;
  const full = campNow(4, { born: t0 }, t0 + DAY).units;
  const left = Object.fromEntries(Object.entries(full).map(([k, n]) => [k, Math.floor(n / 4)]));
  const st = { born: t0, hurt: { at: t0 + DAY, units: left }, extra: bountyOf({ sword: 40 }) };
  const now = campNow(4, st, t0 + DAY);
  assert.deepEqual(now.units, left, 'meteen na de slag: enkel wie overbleef');
  assert.equal(now.healAt, t0 + DAY + CAMP.healHours * 3600000);
  const half = campNow(4, st, t0 + DAY + CAMP.healHours * 1800000);
  assert.ok(unitValue(half.units) > unitValue(left) && unitValue(half.units) < unitValue(full), 'halfweg hersteld');
  const healed = campNow(4, st, t0 + DAY + CAMP.healHours * 3600000);
  assert.deepEqual(healed.units, campNow(4, { born: t0 }, t0 + DAY + CAMP.healHours * 3600000).units, 'weer op volle sterkte');
  assert.equal(healed.healAt, 0);
  for (const r of RES) assert.equal(now.res[r], Math.floor(campLoot(4)[r] * now.grow.loot + st.extra[r]), 'de uitrusting komt bij de buit');
});

test('roverskamp: een nieuw kamp komt op land, ver genoeg van steden en kampen; zwakke kampen bij de zwakste steden, sterke naar het midden', () => {
  const size = 56;
  const terrain = generateTerrain(1234, size);
  const towns = [{ x: 12, y: 14, score: 900 }, { x: 40, y: 12, score: 80 }, { x: 14, y: 42, score: 1200 }, { x: 42, y: 40, score: 60 }];
  const camps = [{ x: 28, y: 28 }, { x: 20, y: 20 }];
  const hills = [{ x: 30, y: 22 }];
  const weak = towns.filter((t) => t.score < 100);
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 40; i++) {
    for (const level of [1, 2, 3, 4, 5]) {
      const p = campSpot({ terrain, size, level, towns, camps, hills, rnd });
      assert.ok(p, `niveau ${level}: een plek`);
      assert.ok(isBuildable(terrain.tiles[p.y * size + p.x]), 'op land');
      assert.ok(towns.every((t) => Math.hypot(t.x - p.x, t.y - p.y) >= CAMP.minTown), 'niet tegen een stad');
      assert.ok(camps.every((c) => Math.hypot(c.x - p.x, c.y - p.y) >= CAMP.minCamp), 'niet tegen een ander kamp');
      assert.ok(hills.every((h) => Math.hypot(h.x - p.x, h.y - p.y) >= CAMP.minHill), 'niet tegen de heuvelstad');
      if (CAMP.near[level]) {
        const [lo, hi] = CAMP.near[level];
        assert.ok(weak.some((t) => { const d = Math.hypot(t.x - p.x, t.y - p.y); return d >= lo && d <= hi; }), `niveau ${level} bij een zwakke stad (${p.x}, ${p.y})`);
      } else {
        assert.ok(towns.every((t) => Math.hypot(t.x - p.x, t.y - p.y) >= CAMP.farTown), `niveau ${level} ver van de steden`);
        assert.ok(Math.hypot(p.x - size / 2, p.y - size / 2) <= CAMP.center[level] * size / 2, `niveau ${level} dicht genoeg bij het midden`);
      }
    }
  }
  // de plekken verschillen (willekeurig)
  const spots = new Set(Array.from({ length: 20 }, () => { const p = campSpot({ terrain, size, level: 3, towns, camps, hills, rnd }); return `${p.x},${p.y}`; }));
  assert.ok(spots.size > 8, `verschillende plekken (${spots.size})`);
});

// Loont het? Voor elk niveau en het tijdperk waarin spelers zo'n kamp aanvallen: een leger dat 1,5 keer zo groot is als nodig.
//   - een vers kamp: buit + krijgsbuit minstens 3 keer de waarde van de gesneuvelde troepen, en per plaats in je bevolking en per
//     uur onderweg (heen en terug) meer dan een dorpeling verzamelt
//   - een kamp van 4 dagen: nog veel meer (de buit groeit sneller dan de troepen)
test('roverskamp: plunderen loont tegenover je verliezen en de tijd onderweg, en meer naarmate het kamp ouder is', () => {
  const comps = {
    1: { spear: 1 }, 2: { sword: 0.5, spear: 0.2, archer: 0.3 }, 3: { knight: 0.4, sword: 0.4, archer: 0.2 },
    4: { knight: 0.5, sword: 0.3, archer: 0.2 }, 5: { knight: 0.5, sword: 0.3, archer: 0.2 },
  };
  const ages = { 1: [1, 2], 2: [2, 3], 3: [3, 4], 4: [4, 5], 5: [4, 5] };
  const dist = { 1: 7, 2: 9, 3: 13, 4: 16, 5: 20 };
  const t0 = 1e12;
  const raid = (L, a, days) => {
    const c = campNow(L, { born: t0 }, t0 + days * DAY);
    const groups = [{ key: 'camp', units: c.units }];
    let n = 1;
    const army = (m) => Object.fromEntries(Object.entries(comps[a]).map(([k, f]) => [k, Math.round(m * f)]));
    while (!resolveBattle({ attUnits: army(n), attSmithy: a - 1, baseDef: c.def, groups }).attWins) n++;
    const units = army(Math.ceil(n * 1.5));
    const b = resolveBattle({ attUnits: units, attSmithy: a - 1, baseDef: c.def, groups });
    assert.ok(b.attWins);
    const lost = unitValue(b.attLost);
    const gain = sum(c.res) + sum(bountyOf(b.groupsLost[0].units));
    const pop = Object.entries(units).reduce((s, [k, v]) => s + UNITS[k].pop * v, 0);
    const hours = (2 * dist[L]) / slowestSpeed(units);
    return { lost, gain, perPopHour: (gain - lost) / pop / hours };
  };
  for (let L = 1; L <= 5; L++) {
    for (const a of ages[L]) {
      const f = raid(L, a, 0);
      const villager = GATHER_RATE.food * (1 + 0.1 * (a - 1));
      assert.ok(f.gain >= 3 * f.lost, `niveau ${L}, tijdperk ${a}: buit ${f.gain} tegen verlies ${f.lost}`);
      assert.ok(f.perPopHour > villager, `niveau ${L}, tijdperk ${a}: ${f.perPopHour.toFixed(1)} per plaats per uur tegen een dorpeling ${villager.toFixed(1)}`);
      const g = raid(L, a, 4);
      assert.ok(g.gain / g.lost > f.gain / f.lost && g.perPopHour > f.perPopHour, `niveau ${L}, tijdperk ${a}: een ouder kamp loont meer`);
      assert.ok(g.gain >= 4 * g.lost, `niveau ${L}, tijdperk ${a}, 4 dagen: buit ${g.gain} tegen verlies ${g.lost}`);
    }
  }
  // de grootste schat past in een volle opslag van het Kroontijdperk (2 opslagplaatsen op niveau 5)
  assert.ok(campLoot(5).gold * CAMP.lootMax <= 5 * 3000 + 2 * 5 * 4000);
});

test('roverskamp: verslagen = weg, de hele schat gaat mee, elders een nieuw kamp; wie nog onderweg was keert om; een afgeslagen aanval maakt het kamp rijker', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7, bots: 0 })).status, 200);
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'egypt' });
  const b = await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'greece' });
  const c = await call('POST', '/register', { name: 'Cees', password: 'geheim123', civ: 'persia' });
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const all = (q, ...v) => db.raw.prepare(q).all(...v);
  const now = Date.now();
  sql('UPDATE world SET start_at = ?', now - 6 * DAY);
  sql('UPDATE players SET created_at = ?', now - 5 * DAY);
  const tid = (name) => one('SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', name).id;
  sql("UPDATE towns SET state = json_set(state, '$.units.sword', 400, '$.units.knight', 200)");
  const before = all('SELECT id, x, y, level FROM camps');
  // een kamp van niveau 2 dat al 4 dagen niet aangevallen werd
  const camp = before.find((x) => x.level === 2);
  sql('UPDATE camps SET state = ? WHERE id = ?', JSON.stringify({ born: now - 4 * DAY }), camp.id);

  // de kaart toont het kamp met zijn ontstaan (de browser rekent de groei zelf uit)
  let map = (await call('GET', '/map', null, a.cookie)).data;
  assert.equal(map.camps.find((x) => x.id === camp.id).born, now - 4 * DAY);

  // Anna valt aan met een groot leger; Bert is ook onderweg, maar komt later aan
  let r = await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp.id, units: { knight: 200 } }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp.id, units: { sword: 50 } }, b.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql('UPDATE players SET last_seen = 0');
  const arrive = Date.now() - 1000;
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE player_id = (SELECT id FROM players WHERE name = 'Anna')", arrive - 3600000, arrive);
  // Bert vertrok een half uur voor Anna aankwam en is pas over een uur ter plaatse
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE player_id = (SELECT id FROM players WHERE name = 'Bert')", arrive - 1800000, Date.now() + 3600000);
  const bertMarch = one("SELECT id, depart_at, arrive_at FROM marches WHERE player_id = (SELECT id FROM players WHERE name = 'Bert')");
  await call('GET', '/state', null, c.cookie);

  // het kamp is weg; er is een nieuw kamp van hetzelfde niveau, ergens anders, vers (en met een hoger id)
  const after = all('SELECT id, x, y, level, state FROM camps');
  assert.equal(after.length, before.length, 'evenveel kampen als voordien');
  assert.ok(!after.some((x) => x.id === camp.id), 'het verslagen kamp is weg');
  const fresh = after.find((x) => !before.some((y) => y.id === x.id));
  assert.ok(fresh && fresh.id > Math.max(...before.map((x) => x.id)), 'een nieuw kamp, met een nieuw id');
  assert.equal(fresh.level, 2);
  assert.ok(fresh.x !== camp.x || fresh.y !== camp.y);
  assert.ok(Math.abs(JSON.parse(fresh.state).born - arrive) < 5000, 'vers: begint nu te groeien');
  assert.equal(JSON.parse(one("SELECT stats FROM players WHERE name = 'Anna'").stats).camps, 1, 'seizoensoverzicht: een roverskamp verslagen');

  // de hele schat (x3 na 4 dagen) + krijgsbuit gaat mee, ook al dragen de ridders veel minder
  const rep = JSON.parse(one("SELECT data FROM reports WHERE kind = 'attack' AND player_id = (SELECT id FROM players WHERE name = 'Anna') ORDER BY id DESC LIMIT 1").data);
  assert.equal(rep.attWins, true);
  const cn = campNow(2, { born: now - 4 * DAY }, arrive);
  assert.deepEqual(rep.loot, cn.res);
  assert.deepEqual(rep.defUnits, cn.units);
  assert.equal(rep.rovers.loot, 1 + 4 * CAMP.loot);
  assert.deepEqual(rep.rovers.spawn, { x: fresh.x, y: fresh.y, level: 2 });
  const back = one("SELECT status, res FROM marches WHERE player_id = (SELECT id FROM players WHERE name = 'Anna')");
  assert.equal(back.status, 'back');
  const carried = JSON.parse(back.res);
  for (const k of RES) assert.equal(carried[k], rep.loot[k] + rep.bounty[k]);

  // Bert was nog onderweg: hij keert meteen om, met een rapport
  const bm = one('SELECT status, arrive_at FROM marches WHERE id = ?', bertMarch.id);
  assert.equal(bm.status, 'back');
  assert.equal(bm.arrive_at, arrive + (arrive - bertMarch.depart_at), 'even lang terug als hij al onderweg was');
  const gone = JSON.parse(one("SELECT data FROM reports WHERE player_id = (SELECT id FROM players WHERE name = 'Bert') ORDER BY id DESC LIMIT 1").data);
  assert.equal(gone.type, 'campgone');
  assert.equal(gone.winner, 'Anna');

  // het oude kamp aanvallen kan niet meer; de kaart toont het niet meer
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp.id, units: { sword: 5 } }, c.cookie);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /er niet meer/);
  map = (await call('GET', '/map', null, c.cookie)).data;
  assert.ok(!map.camps.some((x) => x.id === camp.id));
  assert.ok(map.camps.some((x) => x.id === fresh.id));

  // een te klein leger: de rovers houden stand, vullen aan en houden de uitrusting van de gesneuvelden
  const strong = after.find((x) => x.level === 3);
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: strong.id, units: { sword: 10 } }, c.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql('UPDATE players SET last_seen = 0');
  const hit = Date.now() - 1000;
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE player_id = (SELECT id FROM players WHERE name = 'Cees') AND status = 'out'", hit - 3600000, hit);
  await call('GET', '/state', null, a.cookie);
  const lostRep = JSON.parse(one("SELECT data FROM reports WHERE kind = 'attack' AND player_id = (SELECT id FROM players WHERE name = 'Cees') ORDER BY id DESC LIMIT 1").data);
  assert.equal(lostRep.attWins, false);
  const st = JSON.parse(one('SELECT state FROM camps WHERE id = ?', strong.id).state);
  assert.equal(st.hurt.at, hit);
  assert.deepEqual(st.extra, { ...bountyOf({ sword: 10 }) });
  const hurtNow = campNow(3, st, hit);
  assert.ok(unitValue(hurtNow.units) < unitValue(hurtNow.full), 'verzwakt');
  assert.ok(sum(hurtNow.res) > sum(campNow(3, { born: st.born }, hit).res), 'rijker');
  map = (await call('GET', '/map', null, c.cookie)).data;
  assert.ok(map.camps.find((x) => x.id === strong.id).healAt > hit, 'de kaart toont dat het kamp nog herstelt');
  assert.ok(tid('Cees'));
});

test('roverskamp: een live slag tegen rovers (zelf besturen) gebruikt het gegroeide kamp; wint de aanvaller, dan verdwijnt het kamp', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7, bots: 0 })).status, 200);
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'egypt' });
  const c = await call('POST', '/register', { name: 'Cees', password: 'geheim123', civ: 'persia' });
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const now = Date.now();
  sql('UPDATE world SET start_at = ?', now - 6 * DAY);
  sql('UPDATE players SET created_at = ?', now - 5 * DAY);
  sql("UPDATE towns SET state = json_set(state, '$.units.knight', 300)");
  const camp = one('SELECT id, level FROM camps WHERE level = 1 LIMIT 1');
  sql('UPDATE camps SET state = ? WHERE id = ?', JSON.stringify({ born: now - 2 * DAY }), camp.id);
  let r = await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp.id, units: { knight: 300 } }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql("UPDATE marches SET depart_at = ?, arrive_at = ?, pref_mode = 'manual'", Date.now() - 600000, Date.now() - 1000);
  await call('GET', '/state', null, a.cookie); // Anna is online en koos vooraf: zelf besturen
  const bt = one("SELECT * FROM battles WHERE target_kind = 'camp'");
  assert.ok(bt, 'Anna bestuurt zelf');
  await call('GET', `/battle?id=${bt.id}`, null, a.cookie); // de slag opent: haar peiling bouwt het slagveld op
  const live = JSON.parse(one('SELECT state FROM battles WHERE id = ?', bt.id).state);
  const grown = campNow(1, { born: now - 2 * DAY }, Date.now(), 1);
  assert.deepEqual(live.meta.defInit.camp, grown.units, 'het slagveld heeft het gegroeide kamp');
  // niemand kijkt nog: de server rekent de rest uit
  sql('UPDATE battles SET updated_at = ?', Date.now() - FB.staleMs - 1000);
  sql('UPDATE players SET last_seen = 0');
  await call('GET', '/state', null, c.cookie);
  assert.equal(one('SELECT status FROM battles WHERE id = ?', bt.id).status, 'done');
  const rep = JSON.parse(one("SELECT data FROM reports WHERE kind = 'attack' ORDER BY id DESC LIMIT 1").data);
  assert.equal(rep.attWins, true);
  assert.equal(rep.live, true);
  assert.equal(one('SELECT COUNT(*) AS n FROM camps WHERE id = ?', camp.id).n, 0, 'het kamp is weg');
  assert.ok(rep.rovers.spawn, 'elders nieuwe rovers');
  assert.ok(Math.abs(sum(rep.loot) - sum(grown.res)) <= 4, 'de hele schat');
});

// Gevraagd 28/12: "Als je nu verliest, behoudt het roversdorp al zijn troepen. Die verliezen moeten ook afgetrokken worden, anders is je
// aanval voor niks geweest." De server deed dat al, maar het paneel en de voorspelling toonden altijd het volle kamp.
test('roverskamp: verlies je een aanval, dan zijn de verslagen rovers weg: op de kaart, in de voorspelling en bij de volgende aanval, tot ze hersteld zijn', async () => {
  const { roverCamp, worldPanelHtml, sendSummaryHtml, reportDetailHtml } = await import('../public/js/ui.js');
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, seed: 7, bots: 0 })).status, 200);
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'turks' });
  const c = await call('POST', '/register', { name: 'Cees', password: 'geheim123', civ: 'persia' });
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const n = (u) => Object.values(u).reduce((x, y) => x + y, 0);
  const now = Date.now();
  sql('UPDATE world SET start_at = ?', now - 6 * DAY);
  sql('UPDATE players SET created_at = ?', now - 5 * DAY);
  sql("UPDATE towns SET state = json_set(state, '$.units.sword', 400)");
  const camp = one('SELECT id, x, y, level FROM camps WHERE level = 4 LIMIT 1');
  const born = now - 2 * DAY;
  sql('UPDATE camps SET state = ? WHERE id = ?', JSON.stringify({ born }), camp.id);
  const onMap = async (cookie) => (await call('GET', '/map', null, cookie)).data.camps.find((x) => x.id === camp.id);
  assert.equal((await onMap(a.cookie)).hurt, undefined, 'een vol kamp');
  const report = () => JSON.parse(one("SELECT data FROM reports WHERE kind = 'attack' ORDER BY id DESC LIMIT 1").data);

  // 1. Anna bestuurt zelf (zoals Mohammed) en verliest
  let r = await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp.id, units: { sword: 45 } }, a.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql("UPDATE marches SET depart_at = ?, arrive_at = ?, pref_mode = 'manual'", now - 600000, Date.now() - 1000);
  await call('GET', '/state', null, a.cookie);
  const bt = one("SELECT id FROM battles WHERE target_kind = 'camp'");
  await call('GET', `/battle?id=${bt.id}`, null, a.cookie);
  sql('UPDATE battles SET updated_at = ?', Date.now() - FB.staleMs - 1000);
  sql('UPDATE players SET last_seen = 0');
  await call('GET', '/state', null, c.cookie);
  const lost = report();
  assert.equal(lost.attWins, false); assert.equal(lost.live, true);
  assert.ok(n(lost.defLost) >= 5, `ze versloeg rovers (${n(lost.defLost)})`);
  const left = Object.fromEntries(Object.keys(lost.defUnits).map((k) => [k, lost.defUnits[k] - (lost.defLost[k] || 0)]));
  assert.match(reportDetailHtml({ id: 1, kind: 'attack', title: 'x', created_at: now, data: lost }),
    new RegExp(`de ${n(lost.defLost)} die je versloeg, zijn weg</b> uit het kamp: er bleven er ${n(left)} over`));

  // 2. iedereen ziet het verzwakte kamp op de kaart, ook in de voorspelling van een nieuwe aanval
  const seen = await onMap(c.cookie);
  assert.deepEqual(seen.hurt.units, left);
  const hit = seen.hurt.at;
  const app = { now: () => hit, canAct: true, live: null, data: { world: { speed: 1 }, town: { id: 1, x: camp.x + 3, y: camp.y }, me: { peaceEnd: 0 }, marches: [] } };
  assert.deepEqual(roverCamp(app, seen).units, left);
  const html = worldPanelHtml(app, { kind: 'camp', obj: seen });
  assert.match(html, new RegExp(`nog ${n(left)} van de ${n(lost.defUnits)} rovers`));
  assert.match(html, new RegExp(`<b>${left.spear}<small> / ${lost.defUnits.spear}</small></b>`));
  const live = JSON.parse(one('SELECT state FROM towns LIMIT 1').state);
  assert.match(sendSummaryHtml(app, live, { kind: 'camp', id: camp.id, x: camp.x, y: camp.y, camp: seen }, 'attack', { sword: 1 }, {}), /nederlaag.*nog van een afgeslagen aanval/s);
  // halfweg zijn er al meer, na CAMP.healHours is het kamp weer vol
  const later = (h) => n(roverCamp(app, seen, hit + h * 3600000).units);
  assert.ok(later(CAMP.healHours / 2) > n(left) && later(CAMP.healHours / 2) < later(CAMP.healHours));
  assert.equal(roverCamp(app, seen, hit + CAMP.healHours * 3600000).healAt, 0);

  // 3. Cees valt een uur later aan (automatisch): hij treft enkel wie overbleef en wie er intussen bij kwam
  const st = JSON.parse(one('SELECT state FROM camps WHERE id = ?', camp.id).state);
  st.hurt.at -= 3600000;
  sql('UPDATE camps SET state = ? WHERE id = ?', JSON.stringify(st), camp.id);
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp.id, units: { sword: 20 } }, c.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql('UPDATE players SET last_seen = 0');
  const at = Date.now() - 1000;
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE status = 'out'", at - 3600000, at);
  await call('GET', '/state', null, a.cookie);
  const next = report();
  assert.deepEqual(next.defUnits, campNow(4, st, at).units);
  assert.ok(n(next.defUnits) < n(lost.defUnits), 'minder rovers dan bij de eerste aanval');
});
