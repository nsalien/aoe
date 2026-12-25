// Edelmannen blijven achter de linies (gevraagd 17/12): ze vechten niet mee, overleven elke overwinning (dan verlagen ze
// de trouw) en sneuvelen allemaal bij een nederlaag. Automatische slag, live slag (niet op het slagveld) en de echte routes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import { resolveBattle } from '../public/shared/battle.js';
import { newTownState } from '../public/shared/sim.js';
import { withoutNobles, noblesAfter, LOYALTY } from '../public/shared/rules.js';
import { createBattle, FB } from '../public/shared/fieldbattle.js';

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

const home = (units) => [{ key: 'home', units }];

test('edelmannen: helpers withoutNobles en noblesAfter', () => {
  assert.deepEqual(withoutNobles({ sword: 5, noble: 2 }), { sword: 5 });
  const u = { sword: 5 };
  assert.equal(withoutNobles(u), u, 'zonder edelmannen hetzelfde leger');
  assert.deepEqual(withoutNobles(null), {});
  assert.deepEqual(noblesAfter({ sword: 1 }, { sword: 5, noble: 3 }, true), { sword: 1, noble: 3 });
  assert.deepEqual(noblesAfter({ sword: 1 }, { sword: 5, noble: 3 }, false), { sword: 1, noble: 0 });
  assert.deepEqual(noblesAfter({ sword: 1 }, { sword: 5 }, true), { sword: 1 });
});

test('automatische slag: edelmannen vechten niet mee, overleven elke overwinning en sneuvelen bij een nederlaag', () => {
  // een nipte overwinning (vroeger: alle edelmannen dood)
  const plain = resolveBattle({ attUnits: { sword: 40 }, groups: home({ spear: 60 }) });
  const withN = resolveBattle({ attUnits: { sword: 40, noble: 3 }, groups: home({ spear: 60 }) });
  assert.equal(plain.attWins, true);
  assert.ok(plain.A < plain.D * 1.3, `nipt: ${plain.A} tegen ${plain.D}`);
  assert.equal(withN.A, plain.A, 'edelmannen tellen niet mee in de aanvalskracht');
  assert.equal(withN.D, plain.D);
  assert.equal(withN.attWins, true);
  assert.equal(withN.attLeft.noble, 3, 'alle 3 de edelmannen leven');
  assert.equal(withN.attLost.noble, 0);
  assert.equal(withN.attLeft.sword, plain.attLeft.sword, 'de rest van het leger verliest evenveel');
  assert.deepEqual(Object.keys(withN.attLeft), ['sword', 'noble'], 'zelfde volgorde als het leger');
  // nederlaag: allemaal dood
  const lost = resolveBattle({ attUnits: { sword: 20, noble: 2 }, groups: home({ spear: 60 }) });
  assert.equal(lost.attWins, false);
  assert.equal(lost.attLeft.noble, 0);
  assert.equal(lost.attLost.noble, 2);
  // enkel edelmannen: niemand vecht, dus verloren
  const alone = resolveBattle({ attUnits: { noble: 3 }, groups: home({ spear: 1 }), baseDef: 10 });
  assert.equal(alone.A, 0);
  assert.equal(alone.attWins, false);
  assert.equal(alone.attLost.noble, 3);
  // achter een muur: edelmannen veranderen niets aan de bestorming
  const w0 = resolveBattle({ attUnits: { sword: 60, ram: 2 }, groups: home({ spear: 20 }), wall: 2 });
  const w1 = resolveBattle({ attUnits: { sword: 60, ram: 2, noble: 2 }, groups: home({ spear: 20 }), wall: 2 });
  assert.equal(w1.A, w0.A); assert.equal(w1.wallEff, w0.wallEff); assert.equal(w1.attWins, w0.attWins);
  // edelmannen thuis (sinds 25/12): ze wachten ook buiten. Houdt de stad stand, dan leven ze allemaal, anders sneuvelen ze allemaal
  for (const [sword, wins] of [[60, true], [30, false], [10, false]]) {
    const groups = [{ key: 'home', units: { spear: 60, noble: 2 } }, { key: 8, units: { spear: 5, noble: 1 } }];
    const d0 = resolveBattle({ attUnits: { sword }, groups: groups.map((g) => ({ key: g.key, units: { spear: g.units.spear } })) });
    const d1 = resolveBattle({ attUnits: { sword }, groups });
    assert.equal(d1.D, d0.D, 'ze tellen niet mee in de verdediging'); assert.equal(d1.attWins, wins, `${sword}`);
    assert.deepEqual(d1.groupsLeft.map((g) => g.units.noble), wins ? [0, 0] : [2, 1]);
    assert.deepEqual(d1.groupsLeft.map((g) => g.units.spear), d0.groupsLeft.map((g) => g.units.spear));
  }
});

test('live slag: edelmannen staan niet op het slagveld, ook die van de verdediger niet', () => {
  const s = newTownState(0, 'greece');
  s.buildings[0].level = 3;
  const st = createBattle({
    kind: 'town', att: { sword: 12, noble: 2 }, defGroups: home({ spear: 6, noble: 1 }), town: s, townId: 7,
    dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0,
  });
  assert.equal(st.units.filter((u) => u.s === 0 && u.k === 'noble').length, 0, 'geen edelman van de aanvaller');
  assert.ok(st.units.some((u) => u.s === 0 && u.k === 'sword'));
  assert.equal(st.units.filter((u) => u.s === 1 && u.k === 'noble').length, 0, 'de edelman thuis wacht buiten');
  assert.ok(st.units.some((u) => u.s === 1 && u.k === 'spear'));
  // enkel edelmannen: niemand op het slagveld (de slag is meteen verloren)
  const st2 = createBattle({ kind: 'town', att: { noble: 2 }, defGroups: home({ spear: 6 }), town: s, townId: 7, dir: { x: -1, y: 0 }, aiAtt: true, aiDef: true, now: 0 });
  assert.equal(st2.units.filter((u) => u.s === 0).length, 0);
});

test('echte routes: nipt gewonnen = de edelman leeft en verlaagt de trouw (ook in een live slag); verloren = dood; één per aanval', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const realNow = Date.now;
  let clock = realNow();
  Date.now = () => clock;
  try {
    const call = async (method, path, body, cookie) => {
      const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
      if (cookie) headers.cookie = cookie;
      const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
      let data = null; try { data = await res.json(); } catch { data = null; }
      return { status: res.status, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
    };
    assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 1, bots: 0, seed: 11 })).status, 200);
    const reg = async (name) => (await call('POST', '/register', { name, password: 'geheim123', civ: 'greek' })).cookie;
    const A = await reg('Anna'); await reg('Bert'); const D = await reg('Dirk');
    const sql = (q, ...v) => db.raw.prepare(q).run(...v);
    const get = (q, ...v) => db.raw.prepare(q).get(...v);
    const town = (n) => get('SELECT t.id, t.state, p.id AS pid FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
    sql('UPDATE world SET start_at = ?', clock - 5 * 86400000);
    sql('UPDATE players SET created_at = ?', clock - 4 * 86400000);
    const put = (n, fn) => { const r = town(n); const s = JSON.parse(r.state); fn(s); sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), r.id); };
    put('Anna', (s) => { s.buildings[0].level = 5; s.buildings.push({ id: 90, type: 'court', x: 1, y: 1, level: 2 }); s.units = { sword: 200, noble: 3 }; });
    const bert = town('Bert').id;
    const lastRep = () => JSON.parse(get("SELECT data FROM reports WHERE player_id = ? AND kind = 'attack' ORDER BY id DESC", town('Anna').pid).data);
    const land = async () => { sql("UPDATE marches SET arrive_at = ? WHERE status IN ('out', 'back')", clock - 1); sql("UPDATE players SET last_seen = 0 WHERE name != 'Dirk'"); clock += 1000; await call('GET', '/state', null, D); };
    const attack = (units) => call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: bert, units }, A);

    // 1. automatisch, verloren: de edelman sneuvelt, de trouw blijft
    put('Bert', (s) => { s.units = { spear: 80 }; });
    clock += 120000;
    assert.equal((await attack({ sword: 10, noble: 1 })).status, 200);
    await land();
    let rep = lastRep();
    assert.equal(rep.attWins, false);
    assert.equal(rep.attLost.noble, 1);
    assert.equal(JSON.parse(town('Bert').state).loy, undefined, 'trouw blijft vol');
    await land();
    assert.equal(JSON.parse(town('Anna').state).units.noble, 2, 'Anna heeft er nog 2');

    // 2. live slag (Anna bestuurt zelf, verlaat de slag), nipt gewonnen: de edelman leeft → 100 - 50 = 50
    //    (één edelman per aanval: twee in hetzelfde leger weigert de server)
    put('Bert', (s) => { s.units = { spear: 50 }; });
    put('Anna', (s) => { s.units = { sword: 200, noble: 2 }; });
    assert.equal((await attack({ sword: 40, noble: 2 })).status, 400);
    assert.equal((await attack({ sword: 40, noble: 1 })).status, 200);
    sql("UPDATE marches SET depart_at = ?, arrive_at = ?, pref_mode = 'manual' WHERE kind = 'attack'", clock - 600000, clock - 1);
    sql("UPDATE players SET last_seen = ? WHERE name = 'Anna'", clock);
    sql("UPDATE players SET last_seen = 0 WHERE name = 'Bert'");
    await call('GET', '/state', null, A);
    const bt = get("SELECT * FROM battles WHERE target_kind = 'town'");
    assert.ok(bt, 'Anna bestuurt zelf');
    const live = (await call('GET', `/battle?id=${bt.id}`, null, A)).data.battle;
    assert.equal(live.status, 'live');
    assert.equal(live.state.units.filter((u) => u.s === 0 && u.k === 'noble').length, 0, 'geen edelman op het slagveld');
    sql('UPDATE battles SET updated_at = ?', clock - FB.staleMs - 1000);
    sql("UPDATE players SET last_seen = 0 WHERE name = 'Anna'");
    await call('GET', '/state', null, D);
    assert.equal(get('SELECT status FROM battles WHERE id = ?', bt.id).status, 'done');
    rep = lastRep();
    assert.equal(rep.live, true);
    assert.equal(rep.attWins, true, JSON.stringify(rep.attLost));
    assert.ok(rep.attLost.sword > 10, `nipt gewonnen: ${rep.attLost.sword} zwaardvechters verloren`);
    assert.equal(rep.attLost.noble, 0, 'de edelman stond achteraan');
    assert.equal(rep.noble.nobles, 1);
    assert.equal(JSON.parse(town('Bert').state).loy, 100 - LOYALTY.first);
    const back = get("SELECT units FROM marches WHERE player_id = ? AND status = 'back'", town('Anna').pid);
    assert.equal(JSON.parse(back.units).noble, 1, 'hij keert mee naar huis');

    // 3. live slag, Bert houdt stand: zijn edelmannen leven allemaal, zijn priesters (bijna) ook; wint Anna, dan zijn ze allemaal dood
    for (const [spear, sword, wins] of [[90, 30, false], [10, 90, true]]) {
      clock += 26 * 3600000; await land(); sql('DELETE FROM marches'); sql("DELETE FROM battles");
      put('Bert', (s) => { s.units = { spear, noble: 2 }; delete s.loyShield; }); put('Anna', (s) => { s.units = { sword: 200 }; });
      assert.equal((await attack({ sword })).status, 200);
      sql("UPDATE marches SET depart_at = ?, arrive_at = ?, pref_mode = 'manual' WHERE kind = 'attack'", clock - 600000, clock - 1);
      sql("UPDATE players SET last_seen = ? WHERE name = 'Anna'", clock); sql("UPDATE players SET last_seen = 0 WHERE name = 'Bert'");
      await call('GET', '/state', null, A);
      const b2 = get("SELECT id FROM battles WHERE target_kind = 'town' AND status = 'choose'").id;
      await call('GET', `/battle?id=${b2}`, null, A);
      sql('UPDATE battles SET updated_at = ? WHERE id = ?', clock - FB.staleMs - 1000, b2); sql("UPDATE players SET last_seen = 0 WHERE name = 'Anna'");
      await call('GET', '/state', null, D);
      const r2 = lastRep(); assert.equal(r2.live, true); assert.equal(r2.attWins, wins);
      assert.equal(JSON.parse(town('Bert').state).units.noble || 0, wins ? 0 : 2);
      assert.equal(r2.defLost.noble || 0, wins ? 2 : 0);
    }
  } finally {
    Date.now = realNow;
  }
});
