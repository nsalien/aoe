// Karavanen: naar eenzelfde speler hooguit één per 8 uur (MARKET.tradeGapMs), ook voor bots.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { newTownState, tradeWait, noteTrade, checkResearch, doResearch, advance } from '../public/shared/sim.js';
import { MARKET, TECHS, shipMax, shipMult } from '../public/shared/rules.js';
import { handle } from '../functions/lib/routes.js';

const H = 3600000;

test('karavanen: tradeWait en noteTrade (per speler, oude tijdstippen verdwijnen)', () => {
  assert.equal(MARKET.tradeGapMs, 8 * H);
  const s = newTownState(0, 'greek');
  const t0 = 1_000_000_000;
  assert.equal(tradeWait(s, 7, t0), 0, 'nog nooit iets gestuurd');
  noteTrade(s, 7, t0);
  assert.equal(tradeWait(s, 7, t0), 8 * H);
  assert.equal(tradeWait(s, 7, t0 + 3 * H), 5 * H);
  assert.equal(tradeWait(s, 8, t0 + 3 * H), 0, 'naar een andere speler mag wel');
  noteTrade(s, 8, t0 + 3 * H);
  assert.equal(tradeWait(s, 7, t0 + 8 * H), 0, 'na 8 uur weer');
  // een nieuwe karavaan ruimt wat voorbij is op: de stad blijft klein
  noteTrade(s, 9, t0 + 9 * H);
  assert.deepEqual(Object.keys(s.tradeAt).sort(), ['8', '9']);
  // JSON heen en terug (zoals in de database): sleutels worden tekst, werkt nog altijd
  const s2 = JSON.parse(JSON.stringify(s));
  assert.equal(tradeWait(s2, 9, t0 + 10 * H), 7 * H);
});

test('Academie, soort Handel: 2 onderzoeken voor grotere karavanen (+50% elk)', () => {
  assert.equal(TECHS.carts.line, 'trade');
  assert.equal(TECHS.carts.row, 1);
  assert.equal(TECHS.oxwagons.row, 2);
  assert.equal(shipMult(null), 1);
  assert.equal(shipMax(1, null), MARKET.shipPerLevel);
  assert.equal(shipMax(3, {}), 3 * MARKET.shipPerLevel);
  assert.equal(shipMax(2, { carts: 1 }), 3000);
  assert.equal(shipMax(5, { carts: 1, oxwagons: 1 }), 10000, 'beide: dubbel zoveel');
  assert.equal(shipMax(0, { carts: 1, oxwagons: 1 }), 0, 'zonder markt niets');
  // volgorde: eerst Grote karren (Academie niveau 1), dan Ossenwagens (Academie niveau 2)
  const s = newTownState(0, 'greek');
  s.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
  s.buildings.push({ id: 91, type: 'academy', x: 0, y: 0, level: 1 });
  s.buildings.push({ id: 92, type: 'storage', x: 3, y: 0, level: 5 });
  assert.match(checkResearch(s, 'oxwagons'), /niveau 2/);
  s.buildings.find((b) => b.id === 91).level = 2;
  assert.match(checkResearch(s, 'oxwagons'), /Grote karren/);
  assert.equal(checkResearch(s, 'carts'), null);
  const t0 = 1_000_000_000;
  s.t = t0;
  doResearch(s, 'carts', t0, 1);
  advance(s, s.research.end + 1, 1);
  assert.ok(s.tech.carts, 'Grote karren onderzocht');
  assert.equal(checkResearch(s, 'oxwagons'), null);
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

test('karavanen via de server: één per 8 uur naar dezelfde speler, andere bondgenoten mogen wel', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const realNow = Date.now;
  let offset = 0;
  Date.now = () => realNow() + offset;
  try {
    const call = async (method, path, body, cookie) => {
      const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
      if (cookie) headers.cookie = cookie;
      const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
      return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
    };
    await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 3, seed: 5, bots: 0 });
    const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
    await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'persian' });
    await call('POST', '/register', { name: 'Cas', password: 'geheim123', civ: 'yamato' });
    const p = Object.fromEntries(db.raw.prepare('SELECT p.id, p.name, p.team_id, t.id AS town FROM players p JOIN towns t ON t.player_id = p.id').all().map((r) => [r.name, r]));
    assert.equal(p.Anna.team_id, p.Bert.team_id, 'Anna en Bert in dezelfde clan');
    assert.equal(p.Anna.team_id, p.Cas.team_id, 'Cas ook');
    db.raw.prepare(`UPDATE towns SET state = json_set(state, '$.buildings[#]', json('{"id":90,"type":"market","x":2,"y":2,"level":1}'),
      '$.res', json('{"food":2000,"wood":2000,"stone":2000,"gold":2000}')) WHERE id = ?`).run(p.Anna.town);
    const send = (town) => call('POST', '/march', { kind: 'trade', targetKind: 'town', targetId: town, res: { wood: 100 } }, a.cookie);

    let r = await send(p.Bert.town);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    r = await send(p.Bert.town);
    assert.equal(r.status, 400, 'tweede karavaan naar Bert');
    assert.match(r.data.error, /Bert/);
    assert.match(r.data.error, /8 uur/);
    const wood = JSON.parse(db.raw.prepare('SELECT state FROM towns WHERE id = ?').get(p.Anna.town).state).res.wood;
    r = await send(p.Cas.town);
    assert.equal(r.status, 200, 'naar Cas mag wel');
    const after = JSON.parse(db.raw.prepare('SELECT state FROM towns WHERE id = ?').get(p.Anna.town).state);
    assert.ok(after.res.wood < wood, 'grondstoffen vertrokken');
    assert.ok(after.tradeAt[p.Bert.id] && after.tradeAt[p.Cas.id], 'tijdstip per ontvanger bewaard in de stad');

    // 7 uur later: nog altijd niet; na 8 uur wel
    offset = 7 * H;
    r = await send(p.Bert.town);
    assert.equal(r.status, 400);
    offset = 8 * H + 60000;
    r = await send(p.Bert.town);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    // een geweigerde karavaan kost niets
    const before = JSON.parse(db.raw.prepare('SELECT state FROM towns WHERE id = ?').get(p.Anna.town).state).res.wood;
    r = await send(p.Bert.town);
    assert.equal(r.status, 400);
    const now2 = JSON.parse(db.raw.prepare('SELECT state FROM towns WHERE id = ?').get(p.Anna.town).state).res.wood;
    assert.ok(now2 >= before, 'niets afgetrokken');
  } finally {
    Date.now = realNow;
  }
});

test('karavanen via de server: onderzoek Handel laat meer per karavaan toe', async () => {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 4, seed: 5, bots: 0 });
  const a = await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' });
  await call('POST', '/register', { name: 'Bert', password: 'geheim123', civ: 'persian' });
  await call('POST', '/register', { name: 'Cas', password: 'geheim123', civ: 'yamato' });
  await call('POST', '/register', { name: 'Dirk', password: 'geheim123', civ: 'greek' });
  const p = Object.fromEntries(db.raw.prepare('SELECT p.id, p.name, p.team_id, t.id AS town FROM players p JOIN towns t ON t.player_id = p.id').all().map((r) => [r.name, r]));
  assert.ok(p.Anna.team_id === p.Bert.team_id && p.Anna.team_id === p.Cas.team_id && p.Anna.team_id === p.Dirk.team_id, 'één clan');
  db.raw.prepare(`UPDATE towns SET state = json_set(state, '$.buildings[#]', json('{"id":90,"type":"market","x":2,"y":2,"level":1}'),
    '$.res', json('{"food":2500,"wood":2500,"stone":2500,"gold":2500}')) WHERE id = ?`).run(p.Anna.town);
  const setTech = (tech) => db.raw.prepare(`UPDATE towns SET state = json_set(state, '$.tech', json(?)) WHERE id = ?`).run(JSON.stringify(tech), p.Anna.town);
  const send = (town, res) => call('POST', '/march', { kind: 'trade', targetKind: 'town', targetId: town, res }, a.cookie);

  let r = await send(p.Bert.town, { wood: 800, stone: 700 });
  assert.equal(r.status, 400, 'zonder onderzoek max. 1000');
  assert.match(r.data.error, /1000/);
  setTech({ carts: 1 });
  r = await send(p.Bert.town, { wood: 800, stone: 700 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await send(p.Cas.town, { wood: 1000, stone: 600 });
  assert.equal(r.status, 400, 'met Grote karren max. 1500');
  assert.match(r.data.error, /1500/);
  setTech({ carts: 1, oxwagons: 1 });
  r = await send(p.Cas.town, { wood: 1000, stone: 1000 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await send(p.Dirk.town, { food: 1100, gold: 1000 });
  assert.equal(r.status, 400, 'met beide max. 2000');
});

test('karavaan sturen: je ziet hoeveel er samen mee kan, en hoeveel er nog vrij is', async () => {
  const { sendHtml, sendSummaryHtml, cargoHtml, fmt } = await import('../public/js/ui.js'); const { shipMax } = await import('../public/shared/rules.js');
  const live = { buildings: [{ id: 1, type: 'market', level: 2, x: 0, y: 0 }, { id: 2, type: 'tc', level: 3, x: 5, y: 5 }], tech: {}, units: {}, res: { food: 12931, wood: 17636, stone: 0, gold: 18404 }, villagers: {} };
  const app = { data: { town: { x: 0, y: 0 }, world: { speed: 1 }, team: { color: '#c33' } }, now: () => Date.now(), offset: 0, live }; const target = { kind: 'town', id: 2, playerId: 9, x: 8, y: 8, name: 'Jennië' };
  const cap = shipMax(2, {}); const html = sendHtml(app, live, target, 'trade');
  assert.ok(html.indexOf(`data-cap="${cap}"`) > 0 && html.indexOf('sendCargo') < html.indexOf('data-send-res'), 'het maximum staat boven de grondstoffen');
  assert.match(html, new RegExp(`Lading <b>0</b> van <b>${fmt(cap).replace('.', '\\.')}</b>`)); assert.match(html, /geldt voor alles samen/);
  assert.equal([...html.matchAll(/data-action="sendmax"/g)].length, 4); assert.match(html, /data-r="stone" disabled/, 'niets in voorraad: knop uit');
  assert.match(cargoHtml(cap - 100, cap), /nog 100 vrij/); assert.match(cargoHtml(cap, cap), /vol/); assert.match(cargoHtml(cap + 250, cap), /250 te veel/); assert.match(cargoHtml(cap + 250, cap), /width:100\.0%/);
  assert.doesNotMatch(sendSummaryHtml(app, live, target, 'trade', {}, { food: 5 }), /Totaal/, 'het totaal staat in de lading, niet nog eens onderaan');
});
