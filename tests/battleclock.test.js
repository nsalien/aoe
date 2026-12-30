// Een live slag beweegt vloeiend (gemeld 30/12: 'het bewoog in stoten'). Twee dingen moeten kloppen: de klok van het spel loopt gelijk met
// die van de server, ook na een trage start (api.js, syncClock), en een antwoord dat zegt wat de browser al berekende, verandert niets (battleview.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { clock, syncClock, early, get } from '../public/js/api.js';
import { BattleView, stateSum } from '../public/js/battleview.js';
import { FB, createBattle, stepTo, queueOrder } from '../public/shared/fieldbattle.js';

const copy = (o) => JSON.parse(JSON.stringify(o));
const reset = () => { clock.offset = 0; clock.known = false; };

test('de klok volgt het snelste antwoord en loopt nooit voor op de server', () => {
  reset();
  const D = 5000; // de server loopt 5 s voor op dit toestel
  syncClock(D + 100, 0, 1500); // pas 1,4 s na het antwoord verwerkt
  assert.equal(clock.offset, D - 1400);
  syncClock(D + 10050, 10000, 10080); // het volgende antwoord zet dat recht (vroeger pas vanaf 1,5 s verschil, dus nooit)
  assert.equal(clock.offset, D - 30);
  syncClock(D + 20050, 20000, 24000); // een heel traag antwoord maakt het niet slechter
  assert.equal(clock.offset, D - 30);
  syncClock(D + 30050 - 3600000, 30000, 30090); // de klok van het toestel versprong een uur
  assert.equal(clock.offset, D - 40 - 3600000);
  syncClock(undefined, 1, 2); // een antwoord zonder klok
  assert.equal(clock.offset, D - 40 - 3600000);
});

test('trage start: wat index.html al vroeg, telt vanaf de aankomst en niet vanaf het verwerken', async () => {
  reset();
  const t = Date.now(); const res = (at) => { const r = new Response(JSON.stringify({ now: at })); r.at = at + 40; return r; };
  globalThis.window = { __boot: { at: t - 2000, state: Promise.resolve(res(t - 1900)) } };
  const old = globalThis.fetch;
  try {
    await early('state', '/state');
    assert.ok(Math.abs(clock.offset + 40) < 5, `klokfout ${clock.offset}`);
    // een oude index.html uit de cache noteert de aankomst niet: het eerstvolgende antwoord zet het recht
    reset();
    window.__boot = { state: Promise.resolve(new Response(JSON.stringify({ now: Date.now() - 1200 }))) };
    await early('state', '/state');
    assert.ok(clock.offset <= -1200);
    globalThis.fetch = async () => new Response(JSON.stringify({ now: Date.now() }));
    await get('/info');
    assert.ok(clock.offset > -50, `klokfout ${clock.offset}`);
  } finally { globalThis.fetch = old; delete globalThis.window; reset(); }
});

// Een browser zonder scherm (enkel het rekenwerk van BattleView) tegenover een server die 0,7 s achterloopt, met vertraging op het net.
const T0 = 1e12;
function battle() {
  return createBattle({ kind: 'camp', att: { sword: 3, archer: 3, knight: 5, janissary: 14 }, defGroups: [{ key: 'camp', units: { spear: 14, archer: 11, scout: 4 } }],
    smithyA: 3, techA: null, civA: 'turks', level: 2, campSeed: 50129, dir: { x: -0.768, y: -0.64 }, aiAtt: false, aiDef: true, now: T0 });
}
function play({ clockErr = 0, lat = 60, foe = false, overtake = false } = {}) {
  let T = T0; let sv = battle(); let rev = 1; const net = []; const log = { jump: 0, still: 0, moved: 0, full: 0, polls: 0 };
  const answer = () => { rev++; return { id: 1, rev, status: 'live', role: 'att', attMode: 'manual', defMode: 'auto', state: copy(sv) }; };
  const v = Object.assign(Object.create(BattleView.prototype), {
    o: { now: () => T + clockErr, toast() {}, post: (p, body) => ({ then: (ok) => { net.push([T + lat, () => { stepTo(sv, T - FB.delay, 10); queueOrder(sv, 0, body.ids, { x: body.x, y: body.y, charge: body.charge, ready: body.ready }, body.at, body.cid); const a = answer(); net.push([T + lat, () => ok({ battle: a })]); }]); return { catch() {} }; } }) },
    view: { setBattle() {} }, renderBars() {}, flashHint() {}, showResult() {},
    id: 1, b: null, state: null, srv: null, fixed: null, selU: new Set(), sel: new Set(), targets: new Set(), prev: new Map(), offs: new Map(), pending: [], marks: new Map(), known: new Map(), alpha: 0,
  });
  const agrees = v.agrees; v.agrees = function (ns) { const r = agrees.call(this, ns); log.polls++; if (!r) log.full++; return r; };
  const orders = { 1000: { ready: true }, 2500: { x: 3, y: 2 }, 9000: { charge: true } };
  const last = new Map();
  for (let ms = 0; ms < 16000; ms += 20) {
    T = T0 + ms;
    if (ms % 600 === 0) net.push([T + lat, () => { stepTo(sv, T - FB.delay, 10); const a = answer(); net.push([T + lat + (overtake ? 90 : 0), () => v.apply(a)]); }]);
    if (foe && ms === 6000) queueOrder(sv, 1, sv.units.filter((u) => u.s === 1).map((u) => u.id), { x: 8, y: 8 }, sv.n + 9, 'tegenstander');
    net.sort((a, b) => a[0] - b[0]);
    while (net.length && net[0][0] <= T) { net.shift()[1](); net.sort((a, b) => a[0] - b[0]); }
    if (!v.state) continue;
    v.run(v.o.now()); v.alpha = Math.max(0, Math.min(1, (v.o.now() - v.state.t) / FB.tick));
    if (orders[ms]) { v.selectAll(); v.order(orders[ms]); }
    for (const o of v.offs.values()) log.jump = Math.max(log.jump, Math.hypot(o.x, o.y));
    // de mars na het eerste bevel: iedereen loopt, dus elk beeld moet er weg afgelegd worden
    const u = v.state.units.find((x) => x.k === 'janissary'); const p = v.pos(u); const q = last.get(u.id); last.set(u.id, p);
    if (q && ms > 3500 && ms < 6000) { log.moved++; if (Math.hypot(p.x - q.x, p.y - q.y) < 0.002) log.still++; }
  }
  // op het einde precies hetzelfde als de server
  while (sv.n < v.state.n) stepTo(sv, sv.t + FB.tick, 1);
  assert.equal(stateSum(copy(sv)), stateSum(v.state), 'browser en server zien dezelfde slag');
  return log;
}

test('met een juiste klok verandert een peiling niets: geen sprongen en niets opnieuw berekend', () => {
  const r = play();
  assert.equal(r.jump, 0); assert.equal(r.still, 0); assert.ok(r.moved > 100);
  assert.equal(r.full, 1, 'enkel het eerste antwoord'); assert.ok(r.polls > 20);
});

test('zo zag het eruit met een klok die 1,3 s achterliep (daarom syncClock)', () => {
  const r = play({ clockErr: -1300 });
  assert.ok(r.jump > 0.3 && r.still > 20, JSON.stringify(r));
});

test('een antwoord dat een nieuwer antwoord inhaalt, gooit je bevel niet weg', () => {
  const r = play({ overtake: true });
  assert.equal(r.jump, 0, JSON.stringify(r));
});

test('een bevel van de tegenstander komt wel door', () => {
  const r = play({ foe: true });
  assert.ok(r.full >= 2 && r.full <= 4, JSON.stringify(r)); // het bevel zelf, daarna rekent de browser weer mee
});
