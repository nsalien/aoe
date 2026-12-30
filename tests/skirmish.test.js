// Gevechten in je eigen gebied (skirmish.js), sinds 30/12 met echte plaatsen (gevraagd: "zorg dat je gevechten tegen barbaren of de beesten kan
// 'juken'"): schutters schieten, stappen weg terwijl ze herladen en schieten opnieuw. De vijand houdt zijn wonden tot hij vijf minuten met
// rust gelaten werd. En de server mag er nooit te veel rekentijd aan kwijt zijn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { newTownState, ensureTerritory, advance, doFieldSend, doFieldOrder, doFieldSplit, groupPos, campSize, preyLies, preyAt, foeWounds, fightsOn, fieldHot, fieldReach, syncEvery, limitFights, runFights, hearFights, GameError } from '../public/shared/sim.js';
import { UNITS, FIELD, SKIRMISH } from '../public/shared/rules.js';
import { territory, exEncode, waterAt, T_W } from '../public/shared/territory.js';
import { centerOf, maxHp, rateOf, aimOf, shootRange } from '../public/shared/skirmish.js';

const SEEN = exEncode(new Uint8Array(Math.ceil((T_W * T_W) / 8)).fill(255));
// een groep op d tegels van een dier of van het barbarenkamp (in tijdperk `age`)
function scene(units, type, { d = 5, age = 1, seed = 5, t0 = 0 } = {}) {
  const s = newTownState(t0, 'greek'); ensureTerritory(s, seed); advance(s, t0 + 1000, 1); s.terr.camp.next = 9e15; s.terr.ex = SEEN;
  s.buildings.find((b) => b.type === 'tc').level = age;
  const terr = territory(seed); const at = type === 'camp' ? terr.camp : terr.boars[0];
  s.units = { ...units }; const g = doFieldSend(s, { units: { ...units } }, null, { x: 6, y: 6 }, null, s.t);
  const l = Math.hypot(6 - at.x, 6 - at.y); const x = at.x + ((6 - at.x) / l) * d; const y = at.y + ((6 - at.y) / l) * d;
  Object.assign(g, { x0: x, y0: y, x1: x, y1: y, t0: s.t, t1: s.t, pending: false, order: null }); delete g.via;
  return { s, g, at, target: { type, id: type === 'boar' ? terr.boars[0].id : 0 } };
}
const hpOf = (g) => Object.keys(g.units).reduce((a, k) => a + Array.from({ length: g.units[k] }, (_, i) => (g.hp && g.hp[k] && g.hp[k][i] != null ? g.hp[k][i] : maxHp(k))).reduce((x, y) => x + y, 0), 0);
const step = (s, ms) => advance(s, s.t + ms, 1);
const men = (f, g) => f.a.filter((u) => u.g === g.id);

// Een speler die zijn groep stuurt: aanvallen, en zodra iedereen geschoten (of geslagen) heeft wegstappen tot ze weer klaar zijn.
function dance({ s, g, target }, { react = 250, away = 2.6, max = 200 } = {}) {
  doFieldOrder(s, g.id, null, target, s.t);
  const hp0 = hpOf(g); let run = false; let wait = 0; let orders = 1; let hits = 0; let last = hp0;
  for (let k = 0; k < max * 20; k++) {
    step(s, 50);
    const f = s.terr.fights.find((x) => x.a.length); if (!f || !s.field.includes(g)) break;
    const A = men(f, g); const now = A.reduce((a, u) => a + u.hp, 0); if (now < last) { hits++; last = now; }
    if (f.on !== 1) continue;
    const busy = A.some((u) => u.wu); const ready = A.filter((u) => !(u.cd > s.t)).length;
    if (!run && !busy && !ready) {
      if ((wait += 50) < react) continue;
      wait = 0; const c = centerOf(A); let best = null; let bs = -1e9;
      for (let q = 0; q < 16; q++) { // weg van de dichtste vijand, zonder in een hoek te raken
        const x = c.x + Math.cos(q * 0.3927) * away; const y = c.y + Math.sin(q * 0.3927) * away; if (x < -14 || y < -14 || x > 26 || y > 26 || waterAt(territory(s.terr.seed), Math.floor(x), Math.floor(y))) continue;
        const v = Math.min(...f.b.map((b) => Math.hypot(b.x - x, b.y - y))) - Math.max(0, Math.hypot(x - 6, y - 6) - 15); if (v > bs) { bs = v; best = { x, y }; }
      }
      doFieldOrder(s, g.id, best, null, s.t); orders++; run = true;
    } else if (run && ready === A.length) { doFieldOrder(s, g.id, null, target, s.t); orders++; run = false; wait = 0; }
  }
  const alive = s.field.includes(g); const log = s.terr.log.at(-1) || {};
  return { won: log.kind === 'prey' || log.kind === 'camp', lost: hp0 - (alive ? hpOf(g) : 0), hits, orders, ms: s.t };
}
// en een die enkel aanvalt en toekijkt
function stand({ s, g, target }) {
  doFieldOrder(s, g.id, null, target, s.t); const hp0 = hpOf(g);
  for (let k = 0; k < 4000 && (k < 5 || s.terr.fights.some((f) => f.a.length)); k++) step(s, 100);
  const log = s.terr.log.at(-1) || {};
  return { won: log.kind === 'prey' || log.kind === 'camp', lost: hp0 - (s.field.includes(g) ? hpOf(g) : 0) };
}

test('schieten, wegstappen en opnieuw schieten: een schutter die goed stuurt, wint waar hij stilstaand verliest', () => {
  const still = stand(scene({ archer: 1 }, 'boar')); const move = dance(scene({ archer: 1 }, 'boar'));
  assert.equal(still.won, false, 'één boogschutter die blijft staan, verliest van het dier');
  assert.equal(move.won, true, 'maar wie wegstapt terwijl hij herlaadt, wint');
  const camp = { age: 2 }; // 6 barbaren
  const a = stand(scene({ archer: 6 }, 'camp', camp)); const b = dance(scene({ archer: 6 }, 'camp', camp));
  assert.ok(b.won && b.lost < a.lost * 0.35, `kamp: ${a.lost.toFixed(0)} levens kwijt stilstaand, ${b.lost.toFixed(0)} al wegstappend`);
  // het blijft een kwestie van sturen: wie een seconde te laat reageert, wordt vaker geraakt
  const slow = dance(scene({ archer: 4 }, 'camp', { age: 3 }), { react: 1100 }); const fast = dance(scene({ archer: 4 }, 'camp', { age: 3 }), { react: 150 });
  assert.ok(fast.lost < slow.lost || (fast.won && !slow.won), `snel ${fast.lost.toFixed(0)}, traag ${slow.lost.toFixed(0)}`);
});

test('wie van dichtbij vecht, kan weglopen, maar incasseert de klap wel', () => {
  for (const units of [{ sword: 1 }, { spear: 2 }, { rider: 1 }]) {
    const r = dance(scene(units, 'boar'), { react: 0, away: 2.2 });
    assert.ok(r.hits >= 1, `${Object.keys(units)}: nooit geraakt`);
    const st = stand(scene(units, 'boar'));
    assert.ok(r.lost >= Math.min(st.lost, 14) * 0.5, `${Object.keys(units)}: wegstappen spaart te veel (${r.lost.toFixed(0)} tegen ${st.lost.toFixed(0)})`);
  }
  // dezelfde uithaal van hetzelfde dier: een schutter die op tijd wegstapt, wordt gemist, een zwaardvechter of een ruiter niet
  for (const [k, missed] of [['archer', true], ['peltast', true], ['sword', false], ['rider', false], ['spear', false]]) {
    const { s, g, target } = scene({ [k]: 1 }, 'boar', { d: 1.2 }); doFieldOrder(s, g.id, null, target, s.t); const f = s.terr.fights[0]; const hp = f.a[0].hp; const evs = [];
    for (let i = 0; i < 100 && !f.b[0].wu; i++) step(s, 100); assert.ok(f.b[0].wu, 'het dier haalt uit');
    const c = f.a[0]; const b = f.b[0]; doFieldOrder(s, g.id, { x: c.x + (c.x - b.x) * 3, y: c.y + (c.y - b.y) * 3 }, null, s.t);
    hearFights((e) => evs.push(e.e), () => step(s, SKIRMISH.foeSwing + 100));
    assert.equal(f.a[0].hp === hp, missed, k); assert.equal(evs.includes('miss'), missed, k);
  }
});

test('een schot dat je afbreekt, telt niet; herladen gaat door terwijl je loopt', () => {
  const { s, g, target } = scene({ archer: 1 }, 'boar', { d: 3.8 }); doFieldOrder(s, g.id, null, target, s.t);
  step(s, 300); const f = s.terr.fights[0]; assert.ok(f.a[0].wu, 'hij mikt');
  doFieldOrder(s, g.id, { x: g.x1 + 1, y: g.y1 }, null, s.t); assert.ok(!f.a[0].wu);
  step(s, 400); assert.ok(!f.sh && !f.hit, 'geen pijl'); assert.ok(!(f.a[0].cd > s.t), 'en hij moet niet herladen');
  doFieldOrder(s, g.id, null, target, s.t); for (let k = 0; k < 40 && !f.a[0].cd; k++) step(s, 100);
  const cd = f.a[0].cd; assert.ok(cd - s.t > 1500 && cd - s.t <= rateOf('archer') - aimOf('archer'), 'na het schot herlaadt hij');
  doFieldOrder(s, g.id, { x: g.x1 - 2, y: g.y1 }, null, s.t); step(s, 600); assert.equal(f.a[0].cd, cd, 'ook al lopend');
});

test('trek je je terug, dan houdt de vijand zijn wonden: pas na vijf minuten zonder treffer is hij weer gezond', () => {
  const { s, g, target } = scene({ archer: 3 }, 'boar'); doFieldOrder(s, g.id, null, target, s.t);
  for (let k = 0; k < 200 && !(s.terr.fights[0].b[0].hp < 50); k++) step(s, 100);
  const hp = s.terr.fights[0].b[0].hp; doFieldOrder(s, g.id, { x: 6, y: 6 }, null, s.t);
  step(s, 60000); const f = s.terr.fights[0]; const hit = f.hit;
  assert.ok(!g.fight && !f.a.length && !f.on, 'de groep is weg, het dier is thuis'); assert.ok(f.b[0].hp <= hp && f.b[0].hp > 0);
  assert.equal(fightsOn(s), false, 'dan valt er niets meer te rekenen');
  const w = foeWounds(s, 'boar', target.id); assert.ok(w.p < 0.7 && w.at === hit + SKIRMISH.healMs);
  // terug binnen de vijf minuten: het gevecht gaat verder waar het stopte
  const back = structuredClone(s); const g2 = back.field[0]; advance(back, hit + SKIRMISH.healMs - 20000, 1);
  Object.assign(g2, { x0: f.b[0].x - 4, y0: f.b[0].y, x1: f.b[0].x - 4, y1: f.b[0].y, pending: false, order: null }); delete g2.via;
  doFieldOrder(back, g2.id, null, target, back.t); assert.equal(back.terr.fights[0].b[0].hp, f.b[0].hp, 'nog altijd gewond');
  // langer weg: weer helemaal gezond
  advance(s, hit + SKIRMISH.healMs - 1, 1); assert.equal(s.terr.fights.length, 1); advance(s, hit + SKIRMISH.healMs, 1); assert.deepEqual(s.terr.fights, []); assert.equal(foeWounds(s, 'boar', target.id), null);
});

test('barbaren: wie sneuvelt komt niet terug, en de gewonden genezen na vijf minuten', () => {
  const { s, g, target } = scene({ archer: 5 }, 'camp', { age: 3 }); const n = campSize(s); doFieldOrder(s, g.id, null, target, s.t);
  for (let k = 0; k < 400 && s.terr.fights[0].b.length > n - 2; k++) step(s, 100);
  assert.equal(campSize(s), s.terr.fights[0].b.length, 'het aantal boven het kamp klopt meteen');
  doFieldOrder(s, g.id, { x: 6, y: 6 }, null, s.t); step(s, 90000);
  const left = campSize(s); const f = s.terr.fights[0]; assert.ok(left <= n - 2 && f.b.length === left);
  advance(s, f.hit + SKIRMISH.healMs + 1, 1); assert.equal(campSize(s), left); assert.equal(foeWounds(s, 'camp'), null);
});

test('de vijand jaagt, en geeft op als je hem met rust laat', () => {
  const { s, g, at, target } = scene({ archer: 2 }, 'boar'); doFieldOrder(s, g.id, null, target, s.t);
  for (let k = 0; k < 100 && s.terr.fights[0].on !== 1; k++) step(s, 100);
  doFieldOrder(s, g.id, { x: at.x > 6 ? at.x - 16 : at.x + 16, y: at.y }, null, s.t);
  let far = 0; for (let k = 0; k < 300 && s.terr.fights[0].on === 1; k++) { const b = s.terr.fights[0].b[0]; far = Math.max(far, Math.hypot(b.x - at.x, b.y - at.y)); step(s, 100); }
  assert.ok(far > 4, `hij komt achter je aan (${far.toFixed(1)} tegels)`); assert.equal(s.terr.fights[0].on, 2, 'en keert dan om');
  step(s, 60000); const b = s.terr.fights[0].b[0]; assert.deepEqual([b.x, b.y], [b.hx, b.hy]);
});

test('het dier ligt waar het viel, en daar slacht je het', () => {
  const p = scene({ archer: 3 }, 'boar'); const r = dance(p); assert.ok(r.won); const { s, g, target } = p; const b = territory(5).boars[0];
  assert.ok(preyLies(s, b.id, s.t)); const q = preyAt(s, b); assert.ok(Math.hypot(q.x - b.x, q.y - b.y) > 1);
  doFieldOrder(s, g.id, null, { type: 'prey', id: target.id }, s.t); for (let k = 0; k < 600 && !g.work; k++) step(s, 100);
  const c = groupPos(g, s.t); assert.ok(Math.hypot(c.x - q.x, c.y - q.y) < 1);
});

test('één soldaat uit het gevecht halen: net die ene die je aanwijst; de rest vecht verder', () => {
  const { s, g, target } = scene({ sword: 5 }, 'camp', { age: 2 }); doFieldOrder(s, g.id, null, target, s.t);
  for (let k = 0; k < 300 && !men(s.terr.fights[0], g).some((u) => u.hp < 45); k++) step(s, 100);
  const f = s.terr.fights[0]; const hurt = men(f, g).sort((a, b) => a.hp - b.hp)[0];
  const ng = doFieldSplit(s, g.id, { sword: 1 }, { x: 6, y: 6 }, null, s.t, null, hurt.i);
  assert.deepEqual(men(s.terr.fights[0], ng).map((u) => u.i), [hurt.i]); assert.equal(ng.units.sword, 1); assert.equal(g.units.sword, men(s.terr.fights[0], g).length);
  assert.throws(() => doFieldSplit(s, g.id, { sword: 1 }, null, { type: 'prey', id: 99 }, s.t), GameError); assert.equal(s.field.length, 2, 'een ongeldig bevel verandert niets');
});

test('een groot leger geraakt niet in de knoop: iedereen die er plaats voor heeft, vecht mee', () => {
  const { s, g, target } = scene({ sword: 40 }, 'camp', { age: 5 }); doFieldOrder(s, g.id, null, target, s.t); const hit = new Set();
  for (let k = 0; k < 400 && fightsOn(s); k++) { step(s, 100); const f = s.terr.fights[0]; if (f) for (const u of f.a) if (u.at) hit.add(u.i); }
  assert.equal(s.terr.log.at(-1).kind, 'camp'); assert.ok(hit.size >= 14, `maar ${hit.size} van de 40 sloegen mee`);
});

test('niemand loopt door water of door een gesloten muur, en wie niet bij je kan, gaat naar huis', () => {
  for (const seed of [3, 7, 11, 18, 24]) {
    const p = scene({ archer: 4 }, 'camp', { age: 2, seed }); const { s } = p; dance(p, { max: 40 }); const terr = territory(seed);
    for (const f of s.terr.fights) for (const u of [...f.a, ...f.b]) assert.ok(!waterAt(terr, Math.floor(u.x), Math.floor(u.y)), `gebied ${seed}: iemand staat in het water`);
  }
});

test('browser en server rekenen hetzelfde uit: in één keer, in stukjes of na JSON, met bevelen ertussen', () => {
  let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let q = 0; q < 60; q++) {
    const type = q % 2 ? 'camp' : 'boar'; const { s, at, target } = scene([{ archer: 5 }, { archer: 4, spear: 4 }, { rider: 3, archer: 3 }, { sword: 6, priest: 1 }, { sword: 40, archer: 30 }][q % 5], type, { age: 1 + (q % 5), seed: 3 + (q % 13), d: 6.5 });
    s.res = { food: 0, wood: 0, stone: 0, gold: 0 };
    const ops = []; let t = s.t + 13; for (let k = 0; k < 14; k++) { ops.push({ t, r: rnd(), w: rnd(), x: at.x + (rnd() - 0.5) * 14, y: at.y + (rnd() - 0.5) * 14 }); t += Math.floor(200 + rnd() * 4000); }
    const run = (st, chunk) => {
      for (const o of ops) {
        for (let n = chunk ? chunk() : Infinity; st.t + n < o.t; n = chunk()) { advance(st, st.t + n, 1); if (chunk.json) st = JSON.parse(JSON.stringify(st)); }
        advance(st, o.t, 1); const g = st.field[Math.floor(o.w * st.field.length)]; if (!g) continue;
        try {
          if (o.r < 0.4) doFieldOrder(st, g.id, null, target, o.t); else if (o.r < 0.8) doFieldOrder(st, g.id, { x: o.x, y: o.y }, null, o.t);
          else if (o.r < 0.9) doFieldSplit(st, g.id, { [Object.keys(g.units)[0]]: 1 }, { x: o.x, y: o.y }, null, o.t); else doFieldOrder(st, g.id, null, { type: 'home' }, o.t);
        } catch (e) { if (!(e instanceof GameError)) throw e; }
      }
      advance(st, t + 90000, 1); return JSON.stringify([st.terr, st.field, st.units]);
    };
    const whole = run(structuredClone(s)); const bits = run(structuredClone(s), Object.assign(() => 1 + Math.floor(rnd() * 900), { json: true }));
    assert.equal(bits, whole, `gevecht ${q}`);
  }
});

test('rekentijd: per verzoek een begrensd stuk, en een verlaten gevecht wordt in één keer beslist', () => {
  const { s, g, target } = scene({ archer: 20, sword: 40 }, 'camp', { age: 5 }); doFieldOrder(s, g.id, null, target, s.t); step(s, 300);
  assert.ok(fightsOn(s) && fieldHot(s)); const n = (x) => x.terr.fights[0].a.length + x.terr.fights[0].b.length;
  assert.ok(syncEvery(s) >= 1500 && syncEvery(s) <= SKIRMISH.syncMs);
  const r = fieldReach(s, s.t + 60000); assert.ok(r.t < s.t + 60000 && ((r.t - s.t) / (2 * SKIRMISH.tick)) * n(s) <= SKIRMISH.work * 1.05, 'nooit meer dan één portie');
  assert.equal(fieldReach(s, s.t + 500).t, s.t + 500, 'een klein stukje kan altijd');
  // de server (met een limiet) speelt een vergeten gevecht niet tik voor tik na
  limitFights(SKIRMISH.work);
  try {
    const away = structuredClone(s); let ticks = 0; const t0 = performance.now();
    advance(away, away.t + 3600000, 1); ticks = performance.now() - t0;
    assert.equal(away.terr.log.at(-1).kind, 'camp', 'een overmacht wint ook zonder kijkers'); assert.ok(!fightsOn(away)); assert.ok(ticks < 200);
    // zelfde uitkomst als wie er wel naar keek: 2 speerdragers winnen van een dier, 1 niet
    for (const k of [1, 2, 3]) {
      const seen = scene({ spear: k }, 'boar'); const gone = structuredClone(seen.s); doFieldOrder(gone, gone.field[0].id, null, seen.target, gone.t);
      const won = stand(seen).won; advance(gone, gone.t + 3600000, 1); assert.equal(gone.terr.log.at(-1).kind === 'prey', won, `${k} speerdragers`);
    }
  } finally { limitFights(Infinity); }
});

test('een oud gevecht (van voor 30/12, zonder plaatsen) begint gewoon opnieuw', () => {
  const { s, g, at } = scene({ spear: 3 }, 'boar', { d: 0.5 });
  s.terr.fights = [{ id: 4, foe: { type: 'boar', id: 1 }, t0: s.t, a: [{ k: 'spear', hp: 45, g: g.id }], b: [{ k: 'boar', hp: 40 }], ma: 1, end: s.t + 9000 }]; s.terr.fid = 4; g.fight = 4;
  ensureTerritory(s, 5); assert.deepEqual(s.terr.fights, []); assert.equal(g.fight, null);
  step(s, 1000); assert.ok(g.fight === 5 && s.terr.fights[0].v === SKIRMISH.v); for (let k = 0; k < 600 && fightsOn(s); k++) step(s, 100);
  assert.equal(s.terr.log.at(-1).kind, 'prey'); assert.ok(at);
});

test('schutters zien wat ze raken, en elke afstand in de regels klopt', () => {
  for (const k of Object.keys(SKIRMISH.range)) assert.ok(UNITS[k].ranged, `${k} is een schutter`);
  for (const k of Object.keys(UNITS)) if (UNITS[k].ranged) assert.ok(shootRange(k) > 3, `${k} heeft een bereik`);
  assert.ok(SKIRMISH.near > Math.max(...Object.values(SKIRMISH.range)), 'ze gaan vechten voor ze kunnen schieten');
  assert.ok(SKIRMISH.speed.boar < FIELD.speed.archer * SKIRMISH.run && SKIRMISH.speed.barbarian < FIELD.speed.archer * SKIRMISH.run, 'een boogschutter loopt sneller dan wie hem achternazit');
  assert.equal(SKIRMISH.slow % SKIRMISH.tick, 0); assert.equal(SKIRMISH.healMs, 5 * 60000);
});

test('een bezoeker (met maar een deel van de stad) kan het gevecht ook volgen', async () => {
  const { visitState } = await import('../functions/lib/visit.js');
  const { s, g, target } = scene({ archer: 4 }, 'camp'); doFieldOrder(s, g.id, null, target, s.t); step(s, 1000);
  const v = JSON.parse(JSON.stringify(visitState(s))); const t = s.t + 3000; runFights(v, t); advance(s, t, 1);
  assert.deepEqual(v.terr.fights, JSON.parse(JSON.stringify(s.terr.fights)));
});

// ---------- de server ----------
async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite'); const raw = new DatabaseSync(':memory:'); const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a), first: async () => raw.prepare(sql).get(...args) ?? null, all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; } };
}

test('/field en /state: een bundel bevelen, een seintje, en een peiling die geen gevecht uitrekent', async () => {
  const { handle } = await import('../functions/lib/routes.js'); const db = await memoryD1(); const env = { DB: db, ADMIN_KEY: 'k' }; let cookie = '';
  const call = async (method, path, body) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k', cookie }; const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]; return { status: res.status, data: await res.json() };
  };
  const real = Date.now; let now = real(); Date.now = () => now;
  try {
    assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 })).status, 200);
    assert.equal((await call('POST', '/register', { name: 'Anna', password: 'geheim123', civ: 'greek' })).status, 200); db.raw.prepare('UPDATE world SET start_at = ?').run(now - 86400000);
    const id = db.raw.prepare('SELECT id FROM towns').get().id; const { s, target } = scene({ archer: 6 }, 'camp', { seed: id, age: 2, t0: now - 1000 });
    db.raw.prepare('UPDATE towns SET state = ? WHERE id = ?').run(JSON.stringify(s), id);
    const mine = structuredClone(s); const gid = s.field[0].id; const c = territory(id).camp; const p = s.field[0];
    // de browser voert ze meteen uit; de server krijgt ze 2,5 s later in één bundel
    const ops = [{ action: 'order', id: gid, target, at: now + 40 }, { action: 'order', id: gid, to: { x: p.x1 + (p.x1 - c.x) * 0.4, y: p.y1 + (p.y1 - c.y) * 0.4 }, at: now + 1310 }, { action: 'order', id: gid, target, at: now + 2222 }];
    for (const o of ops) { advance(mine, o.at, 1); doFieldOrder(mine, o.id, o.to, o.target, o.at); }
    now += 2500; let r = await call('POST', '/field', { ops });
    assert.equal(r.status, 200); assert.deepEqual([r.data.done, r.data.behind, r.data.errors], [3, false, []]);
    assert.deepEqual(r.data.state.terr.fights, JSON.parse(JSON.stringify(mine.terr.fights)), 'exact wat de browser zag');
    // een peiling geeft de bewaarde stad (de browser rekent zelf verder) en schrijft niets
    const v = () => db.raw.prepare('SELECT version FROM towns').get().version; const v0 = v(); now += 4000;
    r = await call('GET', '/state?v=1'); assert.equal(r.status, 200); assert.equal(r.data.town.state.t, ops[2].at); assert.equal(r.data.town.state.terr.fights.length, 1); assert.equal(v(), v0);
    // een seintje rekent bij en bewaart
    r = await call('POST', '/field', { ops: [{ action: 'sync', at: now }] }); advance(mine, now, 1); assert.equal(r.data.state.t, now); assert.deepEqual(r.data.state.terr.fights, JSON.parse(JSON.stringify(mine.terr.fights)));
    // lang weg: in stukken, tot het gevecht gedaan is
    now += 600000; let n = 0; do { r = await call('POST', '/field', { ops: [{ action: 'sync', at: now }] }); assert.equal(r.status, 200); n++; } while (r.data.behind && n < 30);
    assert.ok(n > 1 && n < 45, `${n} stukken`); limitFights(Infinity); advance(mine, now, 1); limitFights(SKIRMISH.work); assert.deepEqual(r.data.state.terr.log.map((e) => e.text), mine.terr.log.map((e) => e.text)); assert.deepEqual(r.data.state.field, JSON.parse(JSON.stringify(mine.field)));
    r = await call('GET', '/state?v=1'); assert.equal(r.data.town.state.t, now, 'geen gevecht meer: gewoon bijgerekend tot nu');
  } finally { Date.now = real; }
});
