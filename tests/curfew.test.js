// Avondklok (CURFEW in rules.js): van zondag- tot en met donderdagavond vallen echte spelers elkaar niet aan tussen 21.30 u en 6 u.
// Waar een computer verdedigt (roverskamp, de Wachters, een computerspeler), kan een aanval altijd vertrekken.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { processDue, getWorld } from '../functions/lib/game.js';
import { botTick, setBotRandom } from '../functions/lib/bots.js';
import { wrapDb } from '../functions/lib/http.js';
import { newTownState, ensureTerritory } from '../public/shared/sim.js';
import { curfewEnd, curfewFor, nextCurfew, hourText, CURFEW } from '../public/shared/rules.js';

const H = 3600000;
const at = (iso) => Date.parse(iso);

test('avondklok: elke avond van de week, tot 6 uur de ochtend erna', () => {
  // week van maandag 4 januari 2027 (winter: +01:00)
  const nights = [ // [avond, de ochtend erna, avondklok?]
    ['2027-01-04', '2027-01-05', true], // maandag
    ['2027-01-05', '2027-01-06', true],
    ['2027-01-06', '2027-01-07', true],
    ['2027-01-07', '2027-01-08', true], // donderdag
    ['2027-01-08', '2027-01-09', false], // vrijdag
    ['2027-01-09', '2027-01-10', false], // zaterdag
    ['2027-01-10', '2027-01-11', true], // zondag
  ];
  for (const [eve, morn, on] of nights) {
    const end = on ? at(`${morn}T06:00:00+01:00`) : 0;
    assert.equal(curfewEnd(at(`${eve}T21:29:59+01:00`)), 0, `${eve}: net ervoor`);
    for (const t of [`${eve}T21:30:00`, `${eve}T23:59:59`, `${morn}T00:00:00`, `${morn}T05:59:59`]) assert.equal(curfewEnd(at(`${t}+01:00`)), end, t);
    assert.equal(curfewEnd(at(`${morn}T06:00:00+01:00`)), 0, `${morn}: voorbij`);
    if (on) assert.equal(nextCurfew(at(`${eve}T12:00:00+01:00`)), at(`${eve}T21:30:00+01:00`));
  }
  // vrijdag- en zaterdagavond: de volgende is pas zondagavond; tijdens de avondklok is de volgende die van morgen
  assert.equal(nextCurfew(at('2027-01-08T07:00:00+01:00')), at('2027-01-10T21:30:00+01:00'));
  assert.equal(nextCurfew(at('2027-01-04T21:30:00+01:00')), at('2027-01-05T21:30:00+01:00'));
  // zomeruur: nog altijd 21.30 u en 6 u op de klok
  assert.equal(curfewEnd(at('2027-07-05T21:29:59+02:00')), 0);
  assert.equal(curfewEnd(at('2027-07-05T21:30:00+02:00')), at('2027-07-06T06:00:00+02:00'));
  assert.equal(curfewEnd(at('2027-07-06T06:00:00+02:00')), 0);
  // het uur verspringt in de nacht van zaterdag op zondag: zondagavond klopt meteen
  assert.equal(nextCurfew(at('2027-03-27T12:00:00+01:00')), at('2027-03-28T21:30:00+02:00'));
  assert.equal(nextCurfew(at('2027-10-30T12:00:00+02:00')), at('2027-10-31T21:30:00+01:00'));
  assert.equal(`${hourText(CURFEW.from)} ${hourText(CURFEW.to)}`, '21.30 u 6.00 u');
  // enkel waar een echte speler verdedigt
  const night = at('2027-01-04T23:00:00+01:00');
  assert.equal(curfewFor(night, true), curfewEnd(night));
  assert.equal(curfewFor(night, false), 0);
});

async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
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

const before = Date.now;
let clock = 0;
test.beforeEach(() => { Date.now = () => clock; });
test.afterEach(() => { Date.now = before; setBotRandom(); });

// Anna en Bert (één clan) tegen Cas; de vrede is voorbij
async function world(start, reset = {}) {
  clock = start;
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k', ...(cookie ? { cookie } : {}) };
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 0, teamSize: 2, seed: 11, bots: 0, ...reset })).status, 200);
  const P = {};
  for (const n of ['Anna', 'Bert', 'Cas']) P[n] = (await call('POST', '/register', { name: n, password: 'geheim123', civ: 'greek' })).cookie;
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  const town = (n) => one('SELECT t.id, t.state FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
  const setUnits = (n, u) => sql("UPDATE towns SET state = json_set(state, '$.units', json(?)) WHERE id = ?", JSON.stringify(u), town(n).id);
  const units = (n) => JSON.parse(town(n).state).units;
  return { db, call, P, sql, one, town, setUnits, units };
}

test('avondklok: geen aanval op een speler (ook niet in de heuvelstad); al de rest kan wel', async () => {
  const eve = at('2027-01-04T21:29:00+01:00'); // maandagavond, een minuut ervoor
  const w = await world(eve);
  const { call, P, sql, one, town } = w;
  w.setUnits('Anna', { sword: 50, scout: 4 });
  w.setUnits('Cas', { sword: 80, scout: 4 });
  const camp = one('SELECT id FROM camps LIMIT 1').id;
  sql("INSERT INTO hills (id, round, name, x, y, civ, status, bot, bot_units, bot_start, bot_at, created_at) VALUES (1, 1, 'De Arendsrots', 28, 28, 'greek', 'active', 1, '{}', '{}', ?, ?)", eve, eve);
  const go = (n, body) => call('POST', '/march', body, P[n]);
  const cas = town('Cas').id;
  const casId = one("SELECT id, team_id FROM players WHERE name = 'Cas'");

  // net ervoor: dat mag nog, en dat leger komt gewoon aan
  let r = await go('Cas', { kind: 'attack', targetKind: 'town', targetId: town('Anna').id, units: { sword: 5 } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const early = one("SELECT id FROM marches WHERE kind = 'attack'").id;
  sql('UPDATE marches SET arrive_at = ? WHERE id = ?', at('2027-01-05T07:00:00+01:00'), early); // nog lang onderweg

  for (const t of ['2027-01-04T21:30:00+01:00', '2027-01-05T02:00:00+01:00', '2027-01-05T05:59:59+01:00']) {
    clock = at(t);
    sql('UPDATE hills SET bot = 0, holder_player = ?, holder_team = ?, held_since = ?', casId.id, casId.team_id, eve); // Cas is koning
    for (const target of [{ targetKind: 'town', targetId: cas }, { targetKind: 'hill', targetId: 1 }]) {
      r = await go('Anna', { kind: 'attack', ...target, units: { sword: 5 } });
      assert.equal(r.status, 400, `${t} ${target.targetKind}`);
      assert.match(r.data.error, /avondklok.*21\.30 u en 6\.00 u/);
    }
  }
  assert.equal(w.units('Anna').sword, 50, 'de troepen bleven thuis');
  assert.equal(one("SELECT COUNT(*) AS c FROM marches WHERE kind = 'attack'").c, 1);

  // roverskampen, de Wachters in de heuvelstad en een lege heuvelstad: dag en nacht
  clock = at('2027-01-05T02:00:00+01:00');
  const away = [];
  for (const [what, target, hill] of [
    ['roverskamp', { targetKind: 'camp', targetId: camp }],
    ['de Wachters', { targetKind: 'hill', targetId: 1 }, 'bot = 1, holder_player = NULL, holder_team = NULL, held_since = NULL'],
    ['lege heuvelstad', { targetKind: 'hill', targetId: 1 }, 'bot = 0, holder_player = NULL, holder_team = NULL, held_since = NULL'],
  ]) {
    if (hill) sql(`UPDATE hills SET ${hill}`);
    r = await go('Anna', { kind: 'attack', ...target, units: { sword: 5 } });
    assert.equal(r.status, 200, `${what}: ${JSON.stringify(r.data)}`);
    away.push(what);
  }
  assert.equal(w.units('Anna').sword, 50 - 5 * away.length);
  sql("DELETE FROM marches WHERE id != ?", early);
  w.setUnits('Anna', { sword: 50, scout: 4 });

  // verkennen, versterken en een aanval tegemoet gaan kan ook 's nachts
  clock = at('2027-01-04T21:31:00+01:00');
  sql('UPDATE marches SET arrive_at = ? WHERE id = ?', clock + 2 * H, early);
  for (const [path, body] of [
    ['/march', { kind: 'scout', targetKind: 'town', targetId: cas, units: { scout: 1 } }],
    ['/march', { kind: 'support', targetKind: 'town', targetId: town('Bert').id, units: { sword: 5 } }],
    ['/intercept', { march: early, units: { sword: 10 } }],
  ]) {
    r = await call('POST', path, body, P.Anna);
    assert.equal(r.status, 200, `${path} ${body.kind || ''}: ${JSON.stringify(r.data)}`);
  }
  // ook terugroepen
  r = await call('POST', '/march/turnback', { id: one("SELECT id FROM marches WHERE kind = 'intercept'").id }, P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // het leger van voor de avondklok vecht gewoon
  clock += 3 * H;
  await processDue(wrapDb(w.db), await getWorld(wrapDb(w.db)), clock, 40);
  assert.equal(one("SELECT COUNT(*) AS c FROM reports WHERE kind = 'attack'").c, 1);

  // om 6 uur kan het weer
  clock = at('2027-01-05T06:00:00+01:00');
  r = await go('Anna', { kind: 'attack', targetKind: 'town', targetId: cas, units: { sword: 5 } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
});

test('avondklok: op vrijdagavond, zaterdagavond en de ochtenden erna kan je gewoon aanvallen', async () => {
  const w = await world(at('2027-01-08T20:00:00+01:00'));
  w.setUnits('Anna', { sword: 50 });
  for (const t of ['2027-01-08T22:00:00+01:00', '2027-01-09T03:00:00+01:00', '2027-01-09T23:00:00+01:00', '2027-01-10T05:00:00+01:00']) {
    clock = at(t);
    const r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: w.town('Cas').id, units: { sword: 5 } }, w.P.Anna);
    assert.equal(r.status, 200, `${t}: ${JSON.stringify(r.data)}`);
  }
});

test('avondklok: de stad van een computerspeler kan je altijd aanvallen', async () => {
  const w = await world(at('2027-01-04T23:00:00+01:00'), { bots: 1, botLevel: 2 });
  w.setUnits('Anna', { sword: 50 });
  const bot = w.one('SELECT t.id FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 1').id;
  const r = await w.call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bot, units: { sword: 5 } }, w.P.Anna);
  assert.equal(r.status, 200, JSON.stringify(r.data));
});

test('avondklok: ook computerspelers vallen geen stad aan (een roverskamp wel), en ze beginnen niet allemaal klokslag 6 uur', async () => {
  const start = at('2027-01-04T22:00:00+01:00');
  const w = await world(start, { bots: 1, botLevel: 2 });
  const { db, sql, one } = w;
  sql('UPDATE world SET start_at = ?, bot_check = ?', start - 4 * 24 * H, start + 48 * H);
  sql('UPDATE players SET created_at = ?', start - 4 * 24 * H);
  const bot = one('SELECT p.id, t.id AS tid FROM players p JOIN towns t ON t.player_id = p.id WHERE p.bot = 1');
  const put = (tid, units, t, extra = {}) => {
    const s = newTownState(t, 'greek');
    s.buildings[0].level = 3;
    let id = 10;
    for (const [type, x, y, level] of [['house', 3, 3, 3], ['house', 4, 3, 3], ['farm', 3, 8, 3], ['lumber', 8, 3, 3], ['barracks', 8, 8, 3]]) s.buildings.push({ id: id++, type, x, y, level });
    Object.assign(s, { nextId: id, units, villagers: { idle: 0, food: 12, wood: 12, stone: 4, gold: 4 }, res: { food: 6000, wood: 6000, stone: 3000, gold: 3000 } }, extra);
    ensureTerritory(s, tid);
    sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), tid);
  };
  const attacks = (on = 'town') => one("SELECT COUNT(*) AS c FROM marches WHERE player_id = ? AND kind = 'attack' AND target_kind = ?", bot.id, on).c;
  const run = async (from, minutes) => {
    for (const n of ['Anna', 'Bert', 'Cas']) put(w.town(n).id, { spear: 20 }, from);
    put(bot.tid, { sword: 60, archer: 40 }, from, { bot: { tier: 'gemiddeld', v: 2, attAt: from - 1 } }); // zijn moment om aan te vallen is er al
    for (let m = 0; m <= minutes && !attacks(); m += 5) {
      clock = from + m * 60000;
      sql('UPDATE players SET bot_next = 0 WHERE bot = 1');
      await botTick(wrapDb(db), await getWorld(wrapDb(db)), clock);
    }
  };
  setBotRandom(() => 0); // de kortste wachttijd
  const camp = one('SELECT id FROM camps ORDER BY level LIMIT 1').id; // een klein kamp vlak naast de bot
  sql('UPDATE camps SET level = 1, x = (SELECT x + 2 FROM towns WHERE id = ?), y = (SELECT y FROM towns WHERE id = ?) WHERE id = ?', bot.tid, bot.tid, camp);
  await run(start, 120);
  assert.equal(attacks(), 0, 'geen aanval op een stad tijdens de avondklok');
  assert.ok(attacks('camp') > 0, 'een roverskamp plunderen mag wel');
  assert.equal(JSON.parse(one('SELECT state FROM towns WHERE id = ?', bot.tid).state).bot.attAt, 0, 'hij kiest erna een nieuw moment');
  await run(at('2027-01-05T06:00:00+01:00'), 60);
  assert.ok(attacks() > 0, 'na de avondklok wel');
});
