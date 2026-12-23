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

test('open veldslag: een leger ga je maar één keer tegemoet (na een verloren slag niet opnieuw)', async () => {
  const { call, p, town, one, sql } = await world();
  let r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { sword: 30, spear: 10 } }, p.Anna.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const A = one("SELECT * FROM marches WHERE kind = 'attack'");
  // terugroepen vóór de ontmoeting telt niet: dan mag je opnieuw sturen
  r = await call('POST', '/intercept', { march: A.id, units: { spear: 1 } }, p.Bert.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await call('POST', '/intercept', { march: A.id, units: { spear: 1 } }, p.Bert.cookie)).status, 400, 'al troepen onderweg');
  const I0 = one("SELECT id FROM marches WHERE kind = 'intercept'");
  assert.equal((await call('POST', '/march/turnback', { id: I0.id }, p.Bert.cookie)).status, 200);
  r = await call('POST', '/intercept', { march: A.id, units: { spear: 2 } }, p.Bert.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // de slag: Bert verliest, Anna trekt verder naar zijn stad
  sql('UPDATE players SET last_seen = 0');
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'intercept' AND status = 'out'", Date.now() - 600000, Date.now() - 1000);
  await call('GET', '/state', null, p.Cees.cookie);
  const after = one('SELECT * FROM marches WHERE id = ?', A.id);
  assert.equal(after.status, 'out', 'de aanvaller won en trekt verder');
  assert.equal(after.fought, 1);
  sql('UPDATE marches SET arrive_at = ? WHERE id = ?', Date.now() + 3600000, A.id); // nog lang niet aan de poort
  const seen = (await call('GET', '/state', null, p.Bert.cookie)).data.marches.find((m) => m.id === A.id);
  assert.equal(seen.fought, 1, 'de browser weet het ook (geen knop Tegemoet gaan)');
  const before = JSON.parse(one('SELECT state FROM towns WHERE id = ?', town('Bert')).state).units.spear;
  r = await call('POST', '/intercept', { march: A.id, units: { spear: 20 } }, p.Bert.cookie);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /al tegemoet/);
  assert.equal(one("SELECT COUNT(*) AS n FROM marches WHERE kind = 'intercept' AND status = 'out'").n, 0, 'geen tweede onderschepping');
  assert.equal(JSON.parse(one('SELECT state FROM towns WHERE id = ?', town('Bert')).state).units.spear, before, 'de troepen blijven thuis');
});

// ---------- verkenners tegemoet gaan ----------
import { catchScouts, catchers } from '../public/shared/battle.js';

test('verkenners vangen: elke soldaat vangt er één, priesters, edelmannen en belegeringstuig niet', () => {
  assert.equal(catchers({ spear: 3, scout: 2, rider: 1, ram: 4, catapult: 1, priest: 2, noble: 1 }), 6);
  assert.deepEqual(catchScouts(5, { spear: 5 }), { caught: 5, left: 0 }, 'evenveel: allemaal gevangen');
  assert.deepEqual(catchScouts(5, { ram: 9 }), { caught: 0, left: 5 }, 'rammen vangen niets');
  const part = catchScouts(10, { spear: 5 });
  assert.ok(part.caught > 0 && part.caught < 5 && part.caught + part.left === 10, `te weinig: een deel (${part.caught})`);
  assert.deepEqual(catchScouts(0, { spear: 5 }), { caught: 0, left: 0 });
});

test('verkenners tegemoet gaan: allemaal gevangen, of een deel en de rest trekt verder (echte routes)', async () => {
  const { call, p, town, one, sql } = await world();
  const scout = async () => {
    const r = await call('POST', '/march', { kind: 'scout', targetKind: 'town', targetId: town('Bert'), units: { scout: 5 } }, p.Anna.cookie);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    return one("SELECT * FROM marches WHERE kind = 'scout'");
  };
  const meet = () => sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'intercept'", Date.now() - 600000, Date.now() - 1000);
  const reports = async (n) => (await call('GET', '/reports', null, p[n].cookie)).data.reports;
  sql('UPDATE players SET last_seen = 0');
  // 1. Bert gaat de verkenners tegemoet; rammen alleen vangen niets
  let S = await scout();
  assert.equal((await call('POST', '/intercept', { march: S.id, units: { ram: 2 } }, p.Bert.cookie)).status, 400, 'rammen vangen geen verkenners');
  assert.equal((await call('POST', '/intercept', { march: S.id, units: { spear: 1 } }, p.Anna.cookie)).status, 400, 'enkel de verdediger');
  let r = await call('POST', '/intercept', { march: S.id, units: { spear: 10, ram: 1, noble: 1 } }, p.Bert.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.meetAt < S.arrive_at, 'ontmoeting vóór de aankomst');
  assert.deepEqual(JSON.parse(one("SELECT units FROM marches WHERE kind = 'intercept'").units), { spear: 10 }, 'enkel wie kan vangen');
  const seen = (await call('GET', '/state', null, p.Anna.cookie)).data.marches.find((m) => m.kind === 'intercept');
  assert.ok(seen && !seen.ally && seen.units == null && seen.to.id === S.id, 'Anna ziet troepen haar verkenners tegemoet gaan');
  // 2. ze ontmoeten elkaar: 10 speerdragers tegen 5 verkenners = allemaal gevangen, de speerdragers keren ongedeerd terug
  sql('UPDATE players SET last_seen = 0');
  meet();
  await call('GET', '/state', null, p.Cees.cookie);
  assert.equal(one("SELECT COUNT(*) AS n FROM marches WHERE kind = 'scout'").n, 0, 'de verkenners zijn gevangen');
  const back = one("SELECT * FROM marches WHERE kind = 'intercept'");
  assert.equal(back.status, 'back'); assert.deepEqual(JSON.parse(back.units), { spear: 10 });
  const ra = (await reports('Anna')).find((x) => /onderweg gevangen/.test(x.title));
  const rb = (await reports('Bert')).find((x) => /Verkenners van Anna gevangen/.test(x.title));
  assert.ok(ra && rb, 'beide krijgen een rapport');
  const da = (await call('GET', `/report?id=${ra.id}`, null, p.Anna.cookie)).data.report.data;
  assert.equal(da.type, 'scoutfield'); assert.equal(da.caught, 5); assert.equal(da.units, undefined, 'Anna weet niet welke troepen');
  const db_ = (await call('GET', `/report?id=${rb.id}`, null, p.Bert.cookie)).data.report.data;
  assert.equal(db_.sent, 5); assert.deepEqual(db_.units, { spear: 10 });
  // 3. te weinig: 2 speerdragers vangen er een deel; de rest trekt verder en wordt in de stad door Berts 5 verkenners gevangen
  sql('DELETE FROM marches');
  sql("UPDATE towns SET state = json_set(state, '$.units.scout', 5) WHERE id = ?", town('Anna'));
  S = await scout();
  await call('POST', '/intercept', { march: S.id, units: { spear: 2 } }, p.Bert.cookie);
  sql('UPDATE players SET last_seen = 0');
  meet();
  await call('GET', '/state', null, p.Cees.cookie);
  const go = one('SELECT * FROM marches WHERE id = ?', S.id);
  const left = JSON.parse(go.units).scout;
  assert.ok(go.status === 'out' && go.fought === 1 && left > 0 && left < 5, `een deel trekt verder (${left})`);
  assert.equal(go.arrive_at, S.arrive_at, 'zelfde aankomst');
  // wie al eens opgewacht werd, ga je geen tweede keer tegemoet
  const again = await call('POST', '/intercept', { march: S.id, units: { spear: 10 } }, p.Bert.cookie);
  assert.equal(again.status, 400);
  assert.match(again.data.error, /al tegemoet/);
  sql('UPDATE marches SET arrive_at = ? WHERE id = ?', Date.now() - 500, S.id);
  await call('GET', '/state', null, p.Cees.cookie);
  assert.ok((await reports('Anna')).some((x) => /Verkenners gevangen bij/.test(x.title)), 'in de stad gevangen');
});

test('verkenners tegemoet gaan: de ontmoeting komt altijd eerst, ook als enkel de verkenner peilt', async () => {
  const { call, p, town, one, sql } = await world();
  const r = await call('POST', '/march', { kind: 'scout', targetKind: 'town', targetId: town('Bert'), units: { scout: 3 } }, p.Anna.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const S = one("SELECT * FROM marches WHERE kind = 'scout'");
  await call('POST', '/intercept', { march: S.id, units: { sword: 4 } }, p.Bert.cookie);
  sql("UPDATE towns SET state = json_set(state, '$.units.scout', 0) WHERE id = ?", town('Bert'));
  // de cron-worker draait: een verzoek van Anna verwerkt enkel haar eigen legers (niet de onderschepping van Bert)
  sql('UPDATE world SET cron_at = ?', Date.now());
  sql("UPDATE marches SET depart_at = ?, arrive_at = ? WHERE kind = 'intercept'", Date.now() - 600000, Date.now() - 2000);
  sql('UPDATE marches SET arrive_at = ? WHERE id = ?', Date.now() - 1000, S.id);
  await call('GET', '/state', null, p.Anna.cookie);
  await call('GET', '/state', null, p.Anna.cookie);
  assert.equal(one("SELECT COUNT(*) AS n FROM marches WHERE kind = 'scout'").n, 0);
  const reps = (await call('GET', '/reports', null, p.Anna.cookie)).data.reports;
  assert.ok(reps.some((x) => /onderweg gevangen/.test(x.title)), 'onderweg gevangen');
  assert.ok(!reps.some((x) => /Verkenning van/.test(x.title)), 'geen geslaagde verkenning (Bert had thuis geen verkenners)');
});

test('versterking bij een clanlid: zelf kiezen welke troepen terugkeren (alles of een deel); de rest blijft en verdedigt mee', async () => {
  const { call, p, town, one, sql } = await world();
  let r = await call('POST', '/march', { kind: 'support', targetKind: 'town', targetId: town('Dirk'), units: { spear: 10, sword: 8, hoplite: 3 } }, p.Anna.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'support'", Date.now() - 1);
  await call('GET', '/state', null, p.Cees.cookie);
  const sp = one('SELECT * FROM support');
  assert.deepEqual(JSON.parse(sp.units), { spear: 10, sword: 8, hoplite: 3 }, 'aangekomen bij Dirk');
  const st = (await call('GET', '/state', null, p.Anna.cookie)).data;
  assert.deepEqual(st.mySupport.map((x) => [x.id, x.units]), [[sp.id, { spear: 10, sword: 8, hoplite: 3 }]]);
  assert.equal((await call('POST', '/recall', { id: sp.id, units: { spear: 1 } }, p.Bert.cookie)).status, 400, 'niet de troepen van een ander');
  // een deel: 4 speerdragers en alle hoplieten; wat er niet is of ongeldig is, telt niet
  r = await call('POST', '/recall', { id: sp.id, units: { spear: 4, hoplite: 3, sword: 0, ram: 5, knight: 'x', villager: 2 } }, p.Anna.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.units, { spear: 4, hoplite: 3 });
  assert.deepEqual(JSON.parse(one('SELECT units FROM support WHERE id = ?', sp.id).units), { spear: 6, sword: 8 }, 'de rest blijft bij Dirk');
  const back = one("SELECT * FROM marches WHERE kind = 'return'");
  assert.deepEqual(JSON.parse(back.units), { spear: 4, hoplite: 3 });
  assert.equal(back.status, 'back');
  assert.equal(back.from_town, town('Anna'));
  // meer vragen dan er is: enkel wat er is
  r = await call('POST', '/recall', { id: sp.id, units: { spear: 100 } }, p.Anna.cookie);
  assert.deepEqual(r.data.units, { spear: 6 });
  assert.deepEqual(JSON.parse(one('SELECT units FROM support WHERE id = ?', sp.id).units), { sword: 8 });
  // niets gekozen: niets gebeurt
  r = await call('POST', '/recall', { id: sp.id, units: {} }, p.Anna.cookie);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Kies/);
  assert.deepEqual(JSON.parse(one('SELECT units FROM support WHERE id = ?', sp.id).units), { sword: 8 });
  // de gastheer ziet de versterking (met de stad van Anna) en stuurt een deel terug, daarna de rest (alles)
  const here = (await call('GET', '/state', null, p.Dirk.cookie)).data.supportHere;
  assert.deepEqual(here.map((x) => [x.id, x.player, x.from, x.units]), [[sp.id, 'Anna', one('SELECT name FROM towns WHERE id = ?', town('Anna')).name, { sword: 8 }]]);
  assert.ok(Number.isFinite(here[0].x) && Number.isFinite(here[0].y));
  r = await call('POST', '/recall', { id: sp.id, units: { sword: 3 } }, p.Dirk.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(JSON.parse(one('SELECT units FROM support WHERE id = ?', sp.id).units), { sword: 5 }, 'de gastheer stuurt een deel terug');
  r = await call('POST', '/recall', { id: sp.id }, p.Dirk.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(one('SELECT COUNT(*) AS n FROM support').n, 0);
  // alles weer thuis
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'return'", Date.now() - 1);
  await call('GET', '/state', null, p.Cees.cookie);
  const u = JSON.parse(one('SELECT state FROM towns WHERE id = ?', town('Anna')).state).units;
  assert.deepEqual([u.spear, u.sword, u.hoplite], [30, 40, 6], 'niets verloren, niets verdubbeld');
});

test('versterking bij een clanlid: na een gedeeltelijke terugroeping verdedigt de rest mee en verliezen gaan van wat er nog is', async () => {
  const { call, p, town, one, sql } = await world();
  let r = await call('POST', '/march', { kind: 'support', targetKind: 'town', targetId: town('Dirk'), units: { spear: 20, sword: 20 } }, p.Anna.cookie);
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'support'", Date.now() - 1);
  await call('GET', '/state', null, p.Cees.cookie);
  const sp = one('SELECT * FROM support');
  r = await call('POST', '/recall', { id: sp.id, units: { spear: 20 } }, p.Anna.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // Bert valt Dirk aan met een groot leger: Dirk en de 20 zwaardvechters van Anna verdedigen
  sql("UPDATE towns SET state = json_set(state, '$.units.sword', 200, '$.units.knight', 60) WHERE id = ?", town('Bert'));
  r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Dirk'), units: { sword: 200, knight: 60 } }, p.Bert.cookie);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sql('UPDATE players SET last_seen = 0');
  sql("UPDATE marches SET arrive_at = ? WHERE kind = 'attack'", Date.now() - 1000);
  await call('GET', '/state', null, p.Cees.cookie);
  const rep = (await call('GET', '/reports', null, p.Dirk.cookie)).data.reports.find((x) => x.kind === 'defense' || /verdedig|aanval|Aanval/i.test(x.title));
  assert.ok(rep, 'de slag is gestreden');
  const left = one('SELECT units FROM support WHERE id = ?', sp.id);
  const sword = left ? JSON.parse(left.units).sword || 0 : 0;
  assert.ok(sword < 20, 'de zwaardvechters van Anna vochten mee en verloren er');
  assert.ok(!left || !JSON.parse(left.units).spear, 'de teruggeroepen speerdragers zijn er niet meer');
});

// ---------- meldingen als een aanvaller zich terugtrekt (gevraagd 22/12/2026) ----------

// een toestel met meldingen aan voor deze speler (echte sleutels: de melding wordt echt versleuteld)
async function addDevice(sql, playerId, name) {
  const b64 = (b) => Buffer.from(b).toString('base64url');
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  sql('INSERT INTO push_subs (player_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)', playerId, `https://fcm.googleapis.com/fcm/send/${name}`,
    b64(await crypto.subtle.exportKey('raw', kp.publicKey)), b64(crypto.getRandomValues(new Uint8Array(16))), Date.now());
}
// vangt de verstuurde meldingen op: naar welke toestellen gingen ze?
async function capture(fn) {
  const old = globalThis.fetch; const to = [];
  globalThis.fetch = async (u) => { to.push(String(u).split('/').pop()); return new Response('', { status: 201 }); };
  try { await fn(); } finally { globalThis.fetch = old; }
  return to.sort();
}

test('terugtocht: wie zijn aanval afblaast, dat horen de verdediger (rapport en gsm) en zijn clan', async () => {
  const w = await world(); const { call, p, town, one, sql, settle } = w;
  const pid = (n) => one('SELECT id FROM players WHERE name = ?', n).id;
  for (const n of ['Anna', 'Bert', 'Cees', 'Dirk']) await addDevice(sql, pid(n), n);
  const march = async (kind, units) => { await call('POST', '/march', { kind, targetKind: 'town', targetId: town('Bert'), units }, p.Anna.cookie); return one("SELECT * FROM marches WHERE status = 'out' ORDER BY id DESC"); };
  await capture(settle);
  let A;
  assert.deepEqual(await capture(async () => { A = await march('attack', { sword: 10 }); await settle(); }), ['Bert', 'Cees'], 'vertrek: de verdediger en zijn clanlid');
  const seen = async (n) => (await call('GET', '/state', null, p[n].cookie)).data.marches.find((m) => m.id === A.id);
  assert.equal((await seen('Bert')).recalled, 0);
  const unseen = async () => (await call('GET', '/state', null, p.Bert.cookie)).data.unseenReports;
  const before = await unseen();
  assert.deepEqual(await capture(async () => { assert.equal((await call('POST', '/march/turnback', { id: A.id }, p.Anna.cookie)).status, 200); await settle(); }), ['Bert', 'Cees'], 'terugtocht: dezelfde mensen');
  for (const n of ['Bert', 'Cees', 'Dirk']) { const m = await seen(n); assert.equal(m.status, 'back'); assert.ok(m.recalled > 0, `${n} ziet dat het leger teruggeroepen werd`); }
  assert.equal(await unseen(), before + 1);
  const rep = one("SELECT * FROM reports WHERE player_id = ? ORDER BY id DESC", pid('Bert'));
  assert.match(rep.title, /^Anna trok zich terug: geen aanval op /);
  const d = JSON.parse(rep.data);
  assert.equal(d.type, 'retreat'); assert.equal(d.attacker, 'Anna');
  assert.ok(!('units' in d) && !/sword/.test(rep.data), 'het rapport verraadt niet welke troepen het waren');
  // een verkenning die omkeert: geen rapport en niets op de gsm (die verkenners kende hij nog niet), wel te zien op de kaart
  A = await march('scout', { scout: 2 });
  assert.deepEqual(await capture(async () => { await call('POST', '/march/turnback', { id: A.id }, p.Anna.cookie); await settle(); }), []);
  assert.equal(await unseen(), before + 1);
  assert.ok((await seen('Bert')).recalled > 0);
});

test('terugtocht uit een live slag: rapporten zeggen wie zich terugtrok, en de andere kant krijgt een melding', async () => {
  const w = await world(); const { call, p, town, one, sql, settle } = w;
  const pid = (n) => one('SELECT id FROM players WHERE name = ?', n).id;
  await addDevice(sql, pid('Bert'), 'Bert'); await addDevice(sql, pid('Anna'), 'Anna');
  await capture(async () => { await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { sword: 20 } }, p.Anna.cookie); await settle(); });
  const A = one("SELECT * FROM marches WHERE kind = 'attack'");
  sql('UPDATE marches SET depart_at = ?, arrive_at = ?, notified = 2 WHERE id = ?', Date.now() - 600000, Date.now() - 500, A.id);
  sql('UPDATE world SET cron_at = 0');
  await call('GET', '/state', null, p.Anna.cookie);
  const b = one('SELECT * FROM battles');
  assert.ok(b, 'de aanvaller is online: een slag om uit te kiezen');
  assert.equal((await call('POST', '/battle/mode', { id: b.id, mode: 'manual' }, p.Anna.cookie)).status, 200);
  sql('UPDATE battles SET choose_until = ?', Date.now() - 1); // Bert koos niet: de computer verdedigt
  let r = await call('GET', `/battle?id=${b.id}`, null, p.Anna.cookie);
  assert.equal(r.data.battle.status, 'live');
  const to = await capture(async () => {
    r = await call('POST', '/battle/order', { id: b.id, retreat: true, at: 0 }, p.Anna.cookie);
    for (let k = 0; k < 40 && r.data.battle.status !== 'done'; k++) { await new Promise((ok) => { setTimeout(ok, 120); }); r = await call('GET', `/battle?id=${b.id}`, null, p.Anna.cookie); }
    await settle();
  });
  assert.equal(r.data.battle.status, 'done');
  assert.equal(r.data.battle.result.retreat, true);
  assert.deepEqual(to, ['Bert']);
  const last = (n) => one('SELECT * FROM reports WHERE player_id = ? ORDER BY id DESC', pid(n));
  assert.match(last('Bert').title, /^Anna trok zich terug: .* hield stand$/);
  assert.match(last('Anna').title, /^Teruggetrokken bij /);
  assert.equal(JSON.parse(last('Bert').data).retreat, true);
});

// ---------- de stad zoals ze is op het moment van de slag (nagekeken 23/12) ----------
test('slag: een smidse en onderzoek van de aanvaller die tijdens de mars klaar zijn, tellen mee', async () => {
  const fight = async (during) => {
    const { call, p, sql, one, town, now } = await world();
    const H = 3600000; const anna = town('Anna');
    const s = JSON.parse(one('SELECT state FROM towns WHERE id = ?', anna).state);
    s.units = { sword: 100 };
    s.buildings.push({ id: 900, type: 'smithy', x: 0, y: 0, level: during ? 1 : 2 });
    // tijdens de mars klaar: de mars vertrok 2 uur geleden, de smidse en de strijdkreet waren een uur geleden klaar
    if (during) {
      s.builds.push({ bid: 900, type: 'smithy', to: 2, start: now - 3 * H, end: now + H });
      s.research = { id: 'warcry', start: now - 3 * H, end: now + H };
    } else s.tech = { warcry: 1 };
    sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), anna);
    assert.equal((await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units: { sword: 100 } }, p.Anna.cookie)).status, 200);
    const s2 = JSON.parse(one('SELECT state FROM towns WHERE id = ?', anna).state);
    s2.t -= 2 * H;
    for (const j of s2.builds) { j.start -= 2 * H; j.end -= 2 * H; }
    if (s2.research) { s2.research.start -= 2 * H; s2.research.end -= 2 * H; }
    sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s2), anna);
    sql('UPDATE marches SET depart_at = ?, arrive_at = ?', now - 2 * H, now - 1000);
    sql('UPDATE players SET last_seen = 0');
    await call('GET', '/state', null, p.Dirk.cookie);
    return JSON.parse(one("SELECT data FROM reports WHERE kind = 'attack' ORDER BY id DESC LIMIT 1").data);
  };
  const a = await fight(true); const b = await fight(false);
  assert.equal(b.A, Math.round(100 * 32 * 1.1 * 1.1), 'smidse 2 en strijdkreet');
  assert.equal(a.A, b.A); assert.deepEqual(a.attLost, b.attLost);
});

test('slag: troepen die vóór de aanval thuiskwamen, verdedigen mee, ook als enkel de aanvaller peilt', async () => {
  for (const early of [true, false]) {
    const { call, p, sql, one, town, now } = await world();
    const bert = town('Bert'); const H = 3600000;
    sql("UPDATE towns SET state = json_set(state, '$.units', json('{\"sword\":100}')) WHERE id = ?", town('Anna'));
    sql("UPDATE towns SET state = json_set(state, '$.units', json('{\"spear\":200}')) WHERE id = ?", bert);
    assert.equal((await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units: { sword: 100 } }, p.Anna.cookie)).status, 200);
    const camp = one('SELECT id FROM camps LIMIT 1').id;
    assert.equal((await call('POST', '/march', { kind: 'attack', targetKind: 'camp', targetId: camp, units: { spear: 200 } }, p.Bert.cookie)).status, 200);
    sql("UPDATE marches SET depart_at = ?, arrive_at = ?, pref_mode = 'auto' WHERE target_kind = 'town'", now - 2 * H, now - 1000);
    // Berts leger is 20 seconden te vroeg of een halve seconde te laat thuis
    sql("UPDATE marches SET status = 'back', depart_at = ?, arrive_at = ? WHERE target_kind = 'camp'", now - 2 * H, early ? now - 21000 : now - 500);
    sql('UPDATE players SET last_seen = 0'); sql('UPDATE world SET cron_at = ?', now); // de cron draait: Anna verwerkt enkel haar eigen legers
    for (let i = 0; i < 3; i++) await call('GET', '/state', null, p.Anna.cookie);
    const rep = JSON.parse(one("SELECT data FROM reports WHERE kind = 'attack' ORDER BY id DESC LIMIT 1").data);
    assert.deepEqual(rep.defUnits, early ? { spear: 200 } : {});
    assert.equal(rep.attWins, !early);
  }
});

// ---------- wat ben je kwijt als je troepen elders meevochten (gevraagd 23/12/2026) ----------

test('versterking die meevocht: haar eigenaar ziet in titel, rapport en peiling wat hij zelf verloor; de gastheer ziet het per leger', async () => {
  const { reportDetailHtml, sharedReportHtml } = await import('../public/js/ui.js');
  const w = await world(); const { call, p, town, one, sql } = w;
  const count = (u) => Object.values(u || {}).reduce((a, n) => a + n, 0);
  sql('INSERT INTO support (player_id, from_town, host_town, units) VALUES ((SELECT id FROM players WHERE name = ?), ?, ?, ?)', 'Cees', town('Cees'), town('Bert'), JSON.stringify({ sword: 30, spear: 25 }));
  const hit = async (units) => {
    const r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: town('Bert'), units }, p.Anna.cookie);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    sql('UPDATE players SET last_seen = 0');
    sql("UPDATE marches SET arrive_at = ? WHERE kind = 'attack' AND status = 'out'", Date.now() - 1000);
    await call('GET', '/state', null, p.Dirk.cookie);
  };
  const last = (n, kind) => { const r = one('SELECT * FROM reports WHERE player_id = (SELECT id FROM players WHERE name = ?) AND kind = ? ORDER BY id DESC', n, kind); return r && { ...r, data: JSON.parse(r.data) }; };
  const support = () => { const r = one('SELECT units FROM support'); return r ? JSON.parse(r.units) : {}; };

  // 1. de stad houdt stand: een deel van de versterking sneuvelt
  await hit({ sword: 40, spear: 30 });
  let cees = last('Cees', 'defense');
  assert.equal(cees.data.attWins, false);
  const m = cees.data.mine;
  assert.deepEqual(m.units, { sword: 30, spear: 25 }, 'wat er stond');
  const lost = count(m.lost);
  assert.ok(lost > 0 && lost < 55, `een deel: ${lost}`);
  for (const k of ['sword', 'spear']) assert.equal(support()[k], m.units[k] - (m.lost[k] || 0), `${k}: het rapport klopt met wat er nog staat`);
  assert.match(cees.title, new RegExp(`^Versterking in .*: ${lost} van je 55 troepen verloren$`));
  assert.ok(!cees.data.helpers, 'enkel de gastheer ziet de andere legers apart');
  let html = reportDetailHtml(cees);
  assert.match(html, /Jouw versterking in /);
  assert.ok(html.includes(`<b>${lost}</b> van je <b>55</b> troepen`));
  assert.ok(!html.includes('De muur van je stad'));
  // de gastheer: zijn eigen verliezen en die van Cees; samen de verliezen in de tabel
  const bert = last('Bert', 'defense');
  assert.deepEqual(bert.data.helpers, [{ name: 'Cees', units: m.units, lost: m.lost }]);
  assert.equal(count(bert.data.mine.lost) + lost, count(bert.data.defLost));
  assert.ok(!bert.data.mine.away);
  html = reportDetailHtml(bert);
  assert.match(html, /Jouw troepen in /);
  assert.ok(html.includes(`<b>Cees</b>: <b>${lost}</b> van 55 troepen verloren`));
  // de aanvaller ziet niet welk leger wat verloor
  const anna = last('Anna', 'attack');
  assert.ok(!anna.data.mine && !anna.data.helpers);
  assert.ok(!reportDetailHtml(anna).includes('ownloss'));
  // in de peiling: een melding tot het rapport gelezen is, enkel voor wie versterking stuurde
  let st = (await call('GET', '/state', null, p.Cees.cookie)).data;
  assert.deepEqual(st.awayFight, { id: cees.id, title: cees.title, lost: m.lost });
  assert.equal((await call('GET', '/state', null, p.Bert.cookie)).data.awayFight, null);
  await call('GET', `/report?id=${cees.id}`, null, p.Cees.cookie);
  st = (await call('GET', '/state', null, p.Cees.cookie)).data;
  assert.equal(st.awayFight, null, 'gelezen');
  // gedeeld in de clanchat: het zijn de troepen van wie deelde, niet van wie leest
  const shared = { kind: 'defense', title: cees.title, created_at: cees.created_at, data: cees.data, by: 'Cees', sharedAt: Date.now(), msg: 1 };
  assert.match(sharedReportHtml({ ...shared, mine: false }), /Versterking van Cees in /);
  assert.match(sharedReportHtml({ ...shared, mine: true }), /Jouw versterking in /);

  // 2. een groot leger: alles weg
  sql("UPDATE towns SET state = json_set(state, '$.units.knight', 400, '$.units.ram', 10) WHERE id = ?", town('Anna'));
  const before = count(support());
  await hit({ knight: 400, ram: 10 });
  cees = last('Cees', 'defense');
  assert.equal(cees.data.attWins, true);
  assert.equal(count(cees.data.mine.lost), before);
  assert.deepEqual(support(), {}, 'de versterking is weg');
  assert.match(cees.title, new RegExp(`: al je ${before} troepen gesneuveld$`));
  assert.ok(reportDetailHtml(cees).includes(`Al je <b>${before}</b> troepen zijn <b>gesneuveld</b>`));

  // 3. alleen in je eigen stad: de gewone tabel volstaat
  sql("UPDATE towns SET state = json_set(state, '$.units.sword', 5) WHERE id = ?", town('Anna'));
  await hit({ sword: 5 });
  assert.ok(!last('Bert', 'defense').data.mine, 'zonder versterking geen apart blok');
});

test('troepen in de heuvelstad: elke verdediger ziet zijn eigen verliezen, de koning ook die van zijn clanleden', async () => {
  const { reportDetailHtml } = await import('../public/js/ui.js');
  const { armyLosses, defenderReport, lossTitle } = await import('../functions/lib/game.js');
  const groups = [{ units: { sword: 50 } }, { units: { spear: 20, archer: 10 } }, { units: { spear: 5 } }];
  const lost = [{ units: { sword: 10 } }, { units: { spear: 20, archer: 10 } }, { units: {} }];
  const armies = armyLosses(groups, lost, [{ id: 1, name: 'Anna' }, { id: 2, name: 'Bert' }, { id: 2, name: 'Bert' }]);
  assert.deepEqual(armies.get(2), { name: 'Bert', units: { spear: 25, archer: 10 }, lost: { spear: 20, archer: 10 } }, 'twee rijen van dezelfde speler samen');
  assert.equal(lossTitle(armies.get(1)), '10 van je 50 troepen verloren');
  assert.equal(lossTitle({ units: { spear: 3 }, lost: {} }), 'geen verliezen');
  const base = { type: 'battle', hill: true, attWins: true, A: 10, D: 5, attacker: { name: 'Cas', town: 'Casstad' }, defender: { name: 'Anna', town: 'Kroonheuvel' }, attUnits: { sword: 90 }, attLost: {}, defUnits: {}, defLost: {}, loot: {} };
  const king = defenderReport(base, armies, 1, { away: true, host: true });
  assert.equal(king.helpers.length, 1);
  const bert = defenderReport(base, armies, 2, { away: true });
  assert.ok(!bert.helpers);
  const html = (data) => reportDetailHtml({ id: 1, kind: 'defense', title: 'x', created_at: Date.now(), data });
  assert.match(html(king), /Jouw troepen in Kroonheuvel/);
  assert.match(html(king), /De andere <b>40<\/b> keerden terug naar huis/);
  assert.match(html(king), /<b>Bert<\/b>: <b>30<\/b> van 35 troepen verloren \(20 speerdrager, 10 boogschutter\)/);
  assert.match(html(bert), /<b>30<\/b> van je <b>35<\/b> troepen/);
});
