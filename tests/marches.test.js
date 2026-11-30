// Legers onderweg: wat de tegenstander ervan ziet, terugroepen, en wat je troepen na een open veldslag kunnen vertellen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { fieldIntel, glimpse } from '../functions/lib/game.js';
import { createBattle, giveOrder, stepTo, battleOutcome } from '../public/shared/fieldbattle.js';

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

// een wereld met Anna (aanvaller, met clanlid Dirk) en Bert (verdediger, met clanlid Cees); niemand is online
async function world() {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const later = [];
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env, waitUntil: (p) => later.push(p) });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await call('POST', '/admin/reset', { teamSize: 1, seed: 7, bots: 0 });
  const p = {};
  for (const [n, civ] of [['Anna', 'egypt'], ['Bert', 'greek'], ['Cees', 'persia'], ['Dirk', 'yamato']]) p[n] = await call('POST', '/register', { name: n, password: 'geheim123', civ });
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  sql("UPDATE players SET team_id = (SELECT team_id FROM players WHERE name = 'Anna') WHERE name = 'Dirk'");
  sql("UPDATE players SET team_id = (SELECT team_id FROM players WHERE name = 'Bert') WHERE name = 'Cees'");
  sql("UPDATE towns SET state = json_set(state, '$.units.spear', 30, '$.units.sword', 40, '$.units.ram', 2, '$.units.scout', 5, '$.units.hoplite', 6)");
  const town = (n) => one('SELECT t.id FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n).id;
  const settle = async () => { while (later.length) await later.shift(); };
  return { db, call, p, sql, one, town, settle, now };
}

test('legers onderweg: de verdediger en zijn clan zien enkel troepen, de clan van de aanvaller ziet alles', async () => {
  const { call, p, town } = await world();
  const r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { spear: 5, ram: 1 } }, p.Anna.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const view = async (n) => (await call('GET', '/state', null, p[n].cookie)).data.marches.find((m) => m.kind === 'attack');
  for (const n of ['Bert', 'Cees']) {
    const m = await view(n);
    assert.ok(m && !m.ally, `${n} ziet een vijandelijk leger`);
    assert.equal(m.units, null, `${n} ziet niet welke troepen (geen ram)`);
    assert.equal(m.res, null);
  }
  assert.deepEqual((await view('Dirk')).units, { spear: 5, ram: 1 }, 'een clanlid van de aanvaller ziet wat er gestuurd werd');
  assert.deepEqual((await view('Anna')).units, { spear: 5, ram: 1 });
});

test('terugroepen: troepen onderweg keren om waar ze staan en komen thuis; karavanen, aangekomen legers en die van een ander niet', async () => {
  const { call, p, town, one, sql, now } = await world();
  let r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { sword: 10 } }, p.Anna.cookie);
  const A = one("SELECT * FROM marches WHERE kind = 'attack'");
  // halverwege terugroepen: even lang terug als ze al onderweg waren
  const total = A.arrive_at - A.depart_at;
  sql('UPDATE marches SET depart_at = ?, arrive_at = ? WHERE id = ?', now - total / 2, now + total / 2, A.id);
  assert.equal((await call('POST', '/march/turnback', { id: A.id }, p.Bert.cookie)).status, 400, 'niet het leger van een ander');
  r = await call('POST', '/march/turnback', { id: A.id }, p.Anna.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const back = one('SELECT * FROM marches WHERE id = ?', A.id);
  assert.equal(back.status, 'back');
  assert.ok(Math.abs(back.arrive_at - Date.now() - total / 2) < 3000, 'even lang terug als heen');
  assert.ok(Math.abs((Date.now() - back.depart_at) / (back.arrive_at - back.depart_at) - 0.5) < 0.02, 'op de kaart vertrekt het van waar het stond');
  assert.equal((await call('POST', '/march/turnback', { id: A.id }, p.Anna.cookie)).status, 400, 'al op de terugweg');
  // de verdediger ziet een leger dat terugkeert, geen aanval meer (geen rode balk)
  const seen = (await call('GET', '/state', null, p.Bert.cookie)).data.marches.find((m) => m.id === A.id);
  assert.equal(seen.status, 'back');
  // thuis: de troepen staan terug in de stad
  sql('UPDATE marches SET arrive_at = ? WHERE id = ?', Date.now() - 1, A.id);
  await call('GET', '/state', null, p.Anna.cookie);
  assert.equal(one('SELECT COUNT(*) AS n FROM marches').n, 0);
  assert.equal(JSON.parse(one('SELECT state FROM towns WHERE id = ?', town('Anna')).state).units.sword, 40, 'alle zwaardvechters terug');
  // een verkenning en versterking kan ook; een karavaan niet
  r = await call('POST', '/march', { kind: 'scout', targetKind: 'town', targetId: town('Bert'), units: { scout: 2 } }, p.Anna.cookie);
  const S = one("SELECT id FROM marches WHERE kind = 'scout'");
  assert.equal((await call('POST', '/march/turnback', { id: S.id }, p.Anna.cookie)).status, 200);
  r = await call('POST', '/march', { kind: 'support', targetKind: 'town', targetId: town('Dirk'), units: { spear: 3 } }, p.Anna.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const V = one("SELECT id FROM marches WHERE kind = 'support'");
  assert.equal((await call('POST', '/march/turnback', { id: V.id }, p.Anna.cookie)).status, 200);
  sql("INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y, units, res, depart_at, arrive_at, status) SELECT id, team_id, 'trade', ?, 0, 0, 'town', ?, team_id, 1, 1, '{}', '{\"wood\":100}', ?, ?, 'out' FROM players WHERE name = 'Anna'",
    town('Anna'), town('Dirk'), now, now + 600000);
  const T = one("SELECT id FROM marches WHERE kind = 'trade'");
  assert.match((await call('POST', '/march/turnback', { id: T.id }, p.Anna.cookie)).data.error, /karavaan/);
  // aangekomen (maar nog niet verwerkt): te laat
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { sword: 5 } }, p.Anna.cookie);
  const A2 = one("SELECT id FROM marches WHERE kind = 'attack' AND status = 'out'");
  sql('UPDATE marches SET arrive_at = ? WHERE id = ?', Date.now() - 5, A2.id);
  const late = await call('POST', '/march/turnback', { id: A2.id }, p.Anna.cookie);
  assert.equal(late.status, 400);
});

test('terugroepen: wie een leger tegemoet gaat en de aanvaller roept terug, keert ook om', async () => {
  const { call, p, town, one, sql } = await world();
  await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { sword: 10 } }, p.Anna.cookie);
  const A = one("SELECT * FROM marches WHERE kind = 'attack'");
  assert.equal((await call('POST', '/intercept', { march: A.id, units: { spear: 10 } }, p.Bert.cookie)).status, 200);
  assert.equal((await call('POST', '/march/turnback', { id: A.id }, p.Anna.cookie)).status, 200, 'de aanvaller roept terug');
  sql('UPDATE players SET last_seen = 0');
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'intercept'", Date.now() - 600000, Date.now() - 1000);
  await call('GET', '/state', null, p.Cees.cookie);
  assert.equal(one("SELECT status FROM marches WHERE kind = 'intercept'").status, 'back', 'geen slag: de troepen keren om');
  // en de verdediger kan zijn eigen troepen ook zelf terugroepen
  sql('DELETE FROM marches');
  await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { sword: 10 } }, p.Anna.cookie);
  const A2 = one("SELECT * FROM marches WHERE kind = 'attack'");
  await call('POST', '/intercept', { march: A2.id, units: { spear: 5 } }, p.Bert.cookie);
  const I = one("SELECT id FROM marches WHERE kind = 'intercept'");
  assert.equal((await call('POST', '/march/turnback', { id: I.id }, p.Bert.cookie)).status, 200);
});

test('open veldslag: wat je troepen over het vijandelijke leger kunnen vertellen (alles, een vluchtige blik of niets)', () => {
  assert.equal(fieldIntel(false, { sword: 3 }), 'full', 'gewonnen: rustig gekeken');
  assert.equal(fieldIntel(true, { sword: 3 }), 'partial', 'gevlucht of teruggetrokken');
  assert.equal(fieldIntel(true, {}), 'none', 'niemand terug');
  assert.equal(fieldIntel(false, {}), 'none');
  const g = glimpse({ sword: 40, spear: 12, archer: 3, ram: 2 });
  assert.equal(g.sword, 40, 'de grootste soort ongeveer (per 5)');
  assert.equal(g.spear, '?', 'minder talrijk: gezien, niet geteld');
  assert.equal(g.archer, undefined, 'kleine groepjes: niet gezien');
  assert.equal(g.ram, undefined);
  assert.deepEqual(glimpse({ knight: 3 }), { knight: 5 });
});

test('open veldslag: wie het leger tegemoet gaat, kan zich terugtrekken (de vijand trekt dan verder)', () => {
  const st = createBattle({ kind: 'field', att: { sword: 20 }, defGroups: [{ key: 'field', units: { spear: 10 } }], campSeed: 80123, dir: { x: 1, y: 0 }, aiAtt: true, aiDef: false, now: 0 });
  stepTo(st, 5000);
  giveOrder(st, 1, null, { retreat: true });
  const o = battleOutcome(st);
  assert.equal(o.attWins, true);
  assert.equal(o.dretreat, true);
  assert.equal(o.defLeft.field.spear, 10, 'wie zich terugtrekt, keert naar huis');
  // in een gewone belegering kan de verdediger dat niet
  const town = createBattle({ kind: 'camp', att: { sword: 5 }, defGroups: [{ key: 'home', units: { spear: 5 } }], campSeed: 80124, dir: { x: 1, y: 0 }, aiAtt: true, aiDef: false, now: 0 });
  giveOrder(town, 1, null, { retreat: true });
  assert.equal(town.over ?? null, null);
});

test('open veldslag (echte routes): rapport van wie tegemoet ging, zonder overlevenden of na een vlucht', async () => {
  const { call, p, town, one, sql } = await world();
  const runField = async (attUnits, defUnits) => {
    sql('DELETE FROM marches');
    sql("UPDATE towns SET state = json_set(state, '$.units.spear', 30, '$.units.sword', 40, '$.units.hoplite', 6)");
    let r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: attUnits }, p.Anna.cookie);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const A = one("SELECT * FROM marches WHERE kind = 'attack'");
    r = await call('POST', '/intercept', { march: A.id, units: defUnits }, p.Bert.cookie);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    sql('UPDATE players SET last_seen = 0');
    sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'intercept'", Date.now() - 600000, Date.now() - 1000);
    await call('GET', '/state', null, p.Cees.cookie);
    const reps = (await call('GET', '/reports', null, p.Bert.cookie)).data.reports;
    const id = reps.filter((x) => /Open veldslag/.test(x.title)).sort((a, b) => b.id - a.id)[0].id;
    return (await call('GET', `/report?id=${id}`, null, p.Bert.cookie)).data.report.data;
  };
  // 1. automatisch, niemand keert terug: niets over het leger, geen replay
  let d = await runField({ sword: 30, spear: 10 }, { spear: 2 });
  assert.equal(d.attWins, true);
  assert.equal(d.intel, 'none');
  assert.equal(d.attUnits, null); assert.equal(d.attLost, null); assert.equal(d.replay, null);
  const att = (await call('GET', '/reports', null, p.Anna.cookie)).data.reports.find((x) => /Open veldslag gewonnen/.test(x.title));
  const ad = (await call('GET', `/report?id=${att.id}`, null, p.Anna.cookie)).data.report.data;
  assert.deepEqual(ad.attUnits, { sword: 30, spear: 10 }, 'de aanvaller weet wat hij stuurde');
  assert.ok(ad.replay, 'de aanvaller kan de slag naspelen');
  assert.equal((await call('GET', `/replay?id=${ad.replay}`, null, p.Bert.cookie)).status, 404, 'de verdediger niet');
  // 2. hoplieten zijn taai: een deel ontkomt en vertelt wat het vluchtig zag
  d = await runField({ sword: 30, spear: 8 }, { hoplite: 6 });
  assert.equal(d.attWins, true);
  assert.equal(d.intel, 'partial');
  assert.equal(d.attUnits.sword, 30); assert.equal(d.attUnits.spear, '?');
  assert.equal(d.attLost, null); assert.equal(d.replay, null);
  // 3. gewonnen: het volledige rapport
  d = await runField({ spear: 3 }, { sword: 30 });
  assert.equal(d.attWins, false);
  assert.ok(!d.intel || d.intel === 'full');
  assert.deepEqual(d.attUnits, { spear: 3 });
  assert.ok(d.replay);
});
