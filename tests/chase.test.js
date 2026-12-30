// Achtervolgen in een live slag gaat vloeiend (gevraagd 30/12: 'los ook het haperen van de ruiters op'). Een ruiter is sneller dan wie vlucht;
// stopte hij telkens als hij erbij kon, dan stond hij om de tik stil. Nu loopt hij even snel mee (keepUp in fieldbattle.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, stepTo, FB } from '../public/shared/fieldbattle.js';
import { Mover } from '../public/js/motion.js';

const make = (att, def, seed = 50129) => createBattle({ kind: 'field', att, defGroups: [{ key: 'field', units: def }], campSeed: seed, dir: { x: -1, y: 0.1 }, aiAtt: true, aiDef: true, now: 0 });
const step = (st, p) => { const x = p.x; const y = p.y; stepTo(st, st.t + FB.tick, 1); return Math.hypot(p.x - x, p.y - y); };

for (const k of ['knight', 'rider', 'camel', 'chariot', 'scout']) {
  test(`${k} achter een vluchter: elke tik een even grote stap, en hij blijft erbij`, () => {
    const st = make({ [k]: 1 }, { spear: 1, sword: 1 }); // (de zwaardvechter blijft staan: anders is de slag gewonnen zodra de speerdrager vlucht)
    while (st.phase === 'deploy') stepTo(st, st.t + FB.tick, 1);
    const u = st.units.find((x) => x.s === 0); const e = st.units.find((x) => x.k === 'spear'); const w = st.units.find((x) => x.k === 'sword');
    w.x = w.hx = 15; w.y = w.hy = 15;
    const a = st.regs[u.sq - 1]; const b = st.regs[e.sq - 1];
    // de vluchter staat vlak voor hem en loopt weg over een lange, open weg
    Object.assign(e, { hp: 1e6, hp0: 1e6 }); u.x = -5; u.y = 6; e.x = -4.3; e.y = 6; st.ai = [false, false]; a.po = 0;
    const steps = []; let far = 0;
    for (let i = 0; i < 70; i++) {
      Object.assign(a, { st: 'charge', eng: 1, tr: b.id }); Object.assign(b, { st: 'rout', mo: 0, x: e.x + 5, y: 6 });
      const d = step(st, u); if (i > 15) { steps.push(d); far = Math.max(far, Math.hypot(u.x - e.x, u.y - e.y)); }
    }
    assert.ok(Math.min(...steps) > 0.05, `nooit stil: ${steps.map((x) => x.toFixed(2)).join(' ')}`);
    assert.ok(Math.max(...steps) < Math.min(...steps) * 1.6, `gelijkmatig: ${steps.map((x) => x.toFixed(2)).join(' ')}`);
    if (k !== 'chariot') assert.ok(far <= FB.melee + 0.16, `binnen bereik (${far.toFixed(2)})`);
  });
}

test('hele slagen: ruiters stoppen en vertrekken niet meer om de tik', () => {
  let walked = 0; let stops = 0;
  for (let s = 0; s < 6; s++) {
    const st = make([{ knight: 14, rider: 8 }, { camel: 14, knight: 6 }, { rider: 20 }][s % 3], [{ spear: 14, archer: 10 }, { sword: 14, archer: 8 }][s % 2], 50100 + s);
    const v = new Map(); const at = new Map();
    while (st.over == null) {
      for (const u of st.units) at.set(u.id, [u.x, u.y]);
      stepTo(st, st.t + FB.tick, 1);
      for (const u of st.units) if (u.s === 0 && u.hp > 0) { const q = at.get(u.id); if (!v.has(u.id)) v.set(u.id, []); v.get(u.id).push(Math.hypot(u.x - q[0], u.y - q[1])); }
    }
    for (const w of v.values()) for (let i = 1; i < w.length - 2; i++) { if (w[i] > 0.04) walked++; else if (w[i - 1] > 0.04 && (w[i + 1] > 0.04 || w[i + 2] > 0.04)) stops++; }
  }
  assert.ok(walked > 5000 && stops / walked < 0.03, `${stops} haperingen op ${walked} stappen`);
});

test('wie bij een stilstaande vijand aankomt, loopt in één keer tot bij hem en blijft dan staan', () => {
  const st = make({ knight: 1 }, { spear: 1 });
  while (st.phase === 'deploy') stepTo(st, st.t + FB.tick, 1);
  const u = st.units.find((x) => x.s === 0); const e = st.units.find((x) => x.s === 1); const a = st.regs[u.sq - 1]; const b = st.regs[e.sq - 1];
  Object.assign(e, { hp: 1e6, hp0: 1e6 }); Object.assign(u, { hp: 1e6, hp0: 1e6 }); st.ai = [false, false]; u.x = 2; u.y = 6; e.x = 5; e.y = 6; e.hx = 5; e.hy = 6;
  const steps = [];
  for (let i = 0; i < 40; i++) { Object.assign(a, { st: 'charge', eng: 1, tr: b.id }); Object.assign(b, { st: 'hold', mo: 100 }); steps.push(step(st, u) > 0.04 ? 1 : 0); }
  assert.match(steps.join(''), /^1+0+$/);
});

test('wie in het gedrang opzij geduwd wordt zonder zelf te stappen, staat en kijkt naar zijn vijand (geen wissel tussen stappen en slaan)', () => {
  const run = (still) => { const m = new Mover(3); let sw = 0; let was = null; for (let i = 0; i < 120; i++) { m.step(5 + i * 0.00165 + (i % 9 < 4 ? 0.0006 : 0) * (i % 9), 5, i * 16.7, 'h', 1.05, 4, still); if (was != null && was !== m.moving) sw++; was = m.moving; } return { sw, face: m.face }; };
  assert.deepEqual(run(true), { sw: 0, face: 4 });
  assert.ok(run(false).sw > 0, 'zonder still zou hij wisselen');
});
